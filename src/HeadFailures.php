<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag;

use Drupal\Component\Datetime\TimeInterface;
use Drupal\Core\Datetime\DateFormatterInterface;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\Core\KeyValueStore\KeyValueExpirableFactoryInterface;
use Drupal\Core\Logger\LoggerChannelFactoryInterface;
use Drupal\Core\PageCache\ResponsePolicy\KillSwitch;
use Drupal\Core\StringTranslation\PluralTranslatableMarkup;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\Core\Utility\Error;
use Symfony\Component\HttpFoundation\RequestStack;

/**
 * Heads that could not be built: logged, never cached, counted.
 *
 * Both adapters call record() from their catch, so a page that lost its head
 * is never cached by the page caches, nor by a browser or a proxy, and the
 * status report says so (head-output "The status report says when page heads
 * could not be built"). The count is of distinct pages, and the entry is
 * written at most once a minute, plus once for each page not yet counted. A
 * cache rebuild clears it; so do 7 days without a new failure.
 *
 * @internal
 */
final class HeadFailures {

  /**
   * Where the summary is kept, in expirable key-value storage.
   */
  private const COLLECTION = 'canvas_metatag';

  private const KEY = 'head_failures';

  /**
   * How many pages are counted.
   */
  private const CAP = 100;

  public function __construct(
    private readonly KillSwitch $killSwitch,
    private readonly LoggerChannelFactoryInterface $loggerFactory,
    private readonly KeyValueExpirableFactoryInterface $keyValue,
    private readonly TimeInterface $time,
    private readonly RequestStack $requestStack,
    private readonly DateFormatterInterface $dateFormatter,
  ) {}

  /**
   * Records that the head of a page could not be built.
   *
   * Throws nothing of its own: it runs in the adapters' catch blocks, and the
   * page must still be served. The label and the storage are guarded; a
   * logger that throws is not, as anywhere in Drupal. The page is uncached
   * and logged before anything that can fail for the same reason, or because
   * storage is down.
   *
   * @param \Throwable $e
   *   Why the head could not be built.
   * @param \Drupal\Core\Entity\EntityInterface|null $entity
   *   The page, or NULL when it was not known yet: the current request's
   *   path then names it.
   */
  public function record(\Throwable $e, ?EntityInterface $entity): void {
    $this->killSwitch->trigger();
    $logger = $this->loggerFactory->get('canvas_metatag');
    Error::logException($logger, $e);
    try {
      if ($entity === NULL) {
        $key = $label = mb_substr((string) $this->requestStack->getCurrentRequest()?->getPathInfo(), 0, 255);
      }
      else {
        $key = $entity->getEntityTypeId() . ':' . $entity->id() . ':' . $entity->language()->getId();
        $label = (string) ($entity->label() ?? $key);
      }
      $now = $this->time->getRequestTime();
      $store = $this->keyValue->get(self::COLLECTION);
      $entry = $store->get(self::KEY) ?? ['since' => $now, 'written' => 0, 'pages' => []];
      $new = !in_array($key, $entry['pages'], TRUE) && count($entry['pages']) < self::CAP;
      if (!$new && $now - $entry['written'] <= 60) {
        return;
      }
      if ($new) {
        $entry['pages'][] = $key;
      }
      $store->setWithExpire(self::KEY, ['last' => $now, 'written' => $now, 'page' => $label] + $entry, 7 * 86400);
    }
    catch (\Throwable $storage) {
      Error::logException($logger, $storage);
    }
  }

  /**
   * The status report row "SEO for pages", while heads fail.
   *
   * @return array<string, array>
   *   The row, keyed canvas_metatag_head_failures, or none.
   */
  public function requirements(): array {
    $entry = $this->keyValue->get(self::COLLECTION)->get(self::KEY);
    if (!is_array($entry)) {
      return [];
    }
    $count = count($entry['pages']);
    return [
      'canvas_metatag_head_failures' => [
        'title' => new TranslatableMarkup('SEO for pages'),
        'value' => $count >= self::CAP
          ? new TranslatableMarkup('Missing on @count or more pages', ['@count' => self::CAP])
          : new PluralTranslatableMarkup($count, 'Missing on 1 page', 'Missing on @count pages'),
        'description' => new TranslatableMarkup('Since @since, the search and sharing tags of these pages could not be built, most recently on "@page" at @last. Those pages are served without this module\'s tags and are not cached until their tags build again. The error is logged under canvas_metatag. A cache rebuild clears this message; a page that still fails brings it back on its next visit.', [
          '@since' => $this->dateFormatter->format($entry['since'], 'short'),
          '@page' => $entry['page'],
          '@last' => $this->dateFormatter->format($entry['last'], 'short'),
        ]),
        'severity' => RequirementSeverity::Error,
      ],
    ];
  }

  /**
   * Forgets every recorded failure.
   */
  public function clear(): void {
    $this->keyValue->get(self::COLLECTION)->delete(self::KEY);
  }

}
