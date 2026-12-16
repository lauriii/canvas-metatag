<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag\Controller;

use Drupal\canvas_metatag\FrontPage;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\DependencyInjection\AutowireTrait;
use Drupal\Core\DependencyInjection\ContainerInjectionInterface;
use Drupal\Core\Language\LanguageManagerInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\Core\Url;

/**
 * The configure page: where site settings are edited, and a way there.
 *
 * The SEO dialog in Canvas is the one place to edit them, so the page edits
 * nothing (site-seo "Site settings have a configure page"). Its button opens
 * the front page in Canvas with `?seo=site`, which js/open-seo.js reads to
 * open the dialog on Site; else Canvas itself; else nothing. Canvas's own
 * route access decides which.
 *
 * @internal
 */
final class SiteSettingsController implements ContainerInjectionInterface {

  use AutowireTrait;

  public function __construct(
    private readonly FrontPage $frontPage,
    private readonly LanguageManagerInterface $languageManager,
    private readonly AccountInterface $currentUser,
  ) {}

  /**
   * Builds the page.
   */
  public function __invoke(): array {
    $cacheability = (new CacheableMetadata())->addCacheContexts(['user.permissions']);
    $this->frontPage->addCacheableDependency($cacheability);
    $build = [
      '#type' => 'container',
      '#attributes' => ['class' => ['canvas-metatag-settings']],
      'intro' => [
        '#type' => 'html_tag',
        '#tag' => 'p',
        '#value' => new TranslatableMarkup("Site settings for search and sharing are edited in Canvas's SEO dialog and apply to every Canvas page and to content shown through a Canvas content template as soon as they are saved."),
      ],
    ];

    // The default language's front page, at its address without a language
    // prefix: Canvas boots only there and switches language in the editor.
    // Without "Edit SEO settings in Canvas", Page data has no "Open SEO" to
    // open the dialog with.
    $default = $this->languageManager->getDefaultLanguage();
    $entry = $this->frontPage->entities()[$default->getId()] ?? NULL;
    $links = [];
    if ($entry !== NULL && $entry['entity_type'] === 'canvas_page' && $this->currentUser->hasPermission('edit canvas metatag')) {
      $links[] = [
        new TranslatableMarkup('Open site settings in Canvas'),
        Url::fromRoute('canvas.boot.entity', ['entity_type' => 'canvas_page', 'entity' => $entry['id']], [
          'query' => ['seo' => 'site'],
          'language' => $default,
        ]),
        NULL,
      ];
    }
    // Where SEO is, unless the dialog opens by itself: in the words Page
    // data uses when its button fails. Read before the button is followed.
    $links[] = [
      new TranslatableMarkup('Open Canvas'),
      Url::fromRoute('canvas.boot.empty'),
      new TranslatableMarkup("Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar."),
    ];
    $note = new TranslatableMarkup('Editing them needs access to Canvas.');
    $button = NULL;
    foreach ($links as [$title, $url, $where]) {
      $access = $url->access($this->currentUser, TRUE);
      $cacheability->addCacheableDependency($access);
      if ($access->isAllowed()) {
        $note = $where;
        $button = [
          '#type' => 'link',
          '#title' => $title,
          '#url' => $url,
          // js/open-seo.js opens the dialog only for an editor reached from
          // this page, told by the referrer, which this keeps under a
          // stricter site policy.
          '#attributes' => ['class' => ['button', 'button--primary'], 'referrerpolicy' => 'same-origin'],
        ];
        break;
      }
    }
    if ($note !== NULL) {
      $build['where'] = ['#type' => 'html_tag', '#tag' => 'p', '#value' => $note];
    }
    if ($button !== NULL) {
      $build['link'] = $button;
    }
    $cacheability->applyTo($build);
    return $build;
  }

}
