<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag;

use Drupal\canvas\Entity\Component;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Language\LanguageManagerInterface;
use Drupal\Core\Session\AnonymousUserSession;
use Drupal\Core\Site\Settings;
use Symfony\Component\HttpFoundation\RequestStack;

/**
 * What the site's own components link, read for Site's suggestions.
 *
 * The components that render with the front page, as anonymous visitors see
 * it: in a page region or variant, or on the front page itself. Site
 * suggests their profile pages and mailto: address once, and proposes the
 * legal name a copyright line names; nothing is stored until an
 * administrator saves Site, and nothing follows them (site-seo "Site
 * suggests profiles from the site's own links").
 *
 * @internal
 */
final class Publisher {

  /**
   * Field types whose props are links.
   */
  private const LINKS = ['link'];

  /**
   * Field types whose props may hold a copyright line.
   */
  private const TEXTS = ['string', 'string_long', 'text', 'text_long', 'text_with_summary'];

  public function __construct(
    private readonly Sources $sources,
    private readonly FrontPage $frontPage,
    private readonly EntityTypeManagerInterface $entityTypeManager,
    private readonly LanguageManagerInterface $languageManager,
    private readonly ConfigFactoryInterface $configFactory,
    private readonly RequestStack $requestStack,
  ) {}

  /**
   * The components that render with the front page, with their links.
   *
   * Read as visitors see the published front page, in tree order: its own
   * components, then the page regions.
   *
   * @param string $langcode
   *   The language to read the front page in.
   *
   * @return list<array{source: 'region'|'front_page', links: list<array{url: string, profile: bool, email: ?string}>, legal: ?string}>
   *   Each component with a profile page, a mailto: link or a copyright
   *   line: its profile pages and mailto: links (with the address), and the
   *   legal name its copyright line names.
   */
  public function components(string $langcode): array {
    $entity = $this->front($langcode);
    if ($entity === NULL) {
      return [];
    }
    $cacheability = new CacheableMetadata();
    try {
      [$instances] = $this->sources->instances($this->sources->tree($entity, FALSE, $cacheability, chrome: TRUE));
    }
    catch (\Throwable) {
      return [];
    }
    $hosts = $this->siteHosts();
    $found = [];
    foreach ($instances as $instance) {
      $component = Component::load($instance['component']);
      if (!$component instanceof Component) {
        continue;
      }
      try {
        $definitions = $component->getSettings($instance['version'])['prop_field_definitions'] ?? [];
      }
      catch (\Throwable) {
        continue;
      }
      $kinds = [];
      foreach ($definitions as $prop => $definition) {
        if (in_array($definition['field_type'] ?? '', [...self::LINKS, ...self::TEXTS], TRUE)) {
          $kinds[$prop] = 'text';
        }
      }
      if ($kinds === []) {
        continue;
      }
      [$values] = $this->sources->props($instance, $kinds, $entity, $cacheability);
      $links = [];
      $legal = NULL;
      foreach ($values as $prop => [$status, $value]) {
        if ($status !== 'ok' || !is_string($value)) {
          continue;
        }
        if (in_array($definitions[$prop]['field_type'], self::LINKS, TRUE)) {
          $profile = self::offered($value, $hosts) && self::isProfile($value);
          $email = str_starts_with(strtolower($value), 'mailto:') ? self::email($value) : NULL;
          if ($profile || $email !== NULL) {
            $links[] = ['url' => $value, 'profile' => $profile, 'email' => $email];
          }
          continue;
        }
        $legal ??= self::legalName($value);
      }
      if ($links !== [] || $legal !== NULL) {
        $found[] = [
          'source' => $instance['owner'] === 'region' ? 'region' : 'front_page',
          'links' => $links,
          'legal' => $legal,
        ];
      }
    }
    return $found;
  }

  /**
   * The legal name a copyright line names, or NULL.
   *
   * "© 2025–2026 Humanify Example Ventures Inc." names "Humanify Example
   * Ventures Inc.": the words after the sign and the years, up to the first
   * sentence end, without "All rights reserved". Only a line that starts
   * with the sign is one ("Copyright" needs a sign or a year after it), and
   * a name is at most eight words. A full stop that ends a company form
   * stays.
   */
  public static function legalName(string $text): ?string {
    $text = (string) preg_replace('#<br\s*/?>|</(?:p|div|li|h[1-6])>#i', "\n", $text);
    $text = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    // The years are taken whole: a line with nothing after them names
    // nobody, never "–2026".
    $years = '(?>\s*\d{4}(?:\s*[–—-]\s*(?:\d{4}|present))?)';
    $sign = "(?:©|\\(c\\))(?>$years?)";
    $word = "copyright\\s*(?:©|\\(c\\))?$years";
    foreach (preg_split('/\R/u', $text) ?: [] as $line) {
      $line = trim((string) preg_replace('/\s+/u', ' ', $line));
      if (!preg_match("/^(?:copyright\s*$sign|$sign|$word)\s*,?\s*(.+)$/iu", $line, $match)) {
        continue;
      }
      // The full stop of "Inc. All rights reserved" is the company form's.
      $name = rtrim((string) preg_replace('/\s*all rights reserved.*$/iu', '', $match[1]), ' ,;');
      // To the first sentence end: "Example Oy. Made with care" names
      // Example Oy.
      $name = preg_split('/(?<=[.!?])\s+/u', $name, 2)[0];
      if (!preg_match('/\b(?:Inc|Ltd|Corp|Co|Bros|Pty|Pte|Plc|Llc|S\.A|N\.V|B\.V)\.$/iu', $name)) {
        $name = rtrim($name, '.!? ');
      }
      if ($name !== '' && !preg_match('/^(?:\d+|[–—-].*|present)$/iu', $name) && count(explode(' ', $name)) <= 8 && mb_strlen($name) <= 255) {
        return $name;
      }
    }
    return NULL;
  }

  /**
   * Whether a link may be one of the publisher's profiles at all.
   *
   * An absolute http(s) address on a host that is not the site's own, nor
   * on another registrable domain of the site. A path, a link on the site,
   * a mailto: link and a network's own home page (a theme's placeholder
   * icon) never are.
   *
   * @param string $url
   *   The link's address.
   * @param list<string> $hosts
   *   The site's hosts.
   */
  public static function offered(string $url, array $hosts): bool {
    $host = (string) parse_url($url, PHP_URL_HOST);
    // An address by number is nobody's profile.
    if (!Values::isHttpUrl($url) || str_starts_with($host, '[') || filter_var($host, FILTER_VALIDATE_IP) !== FALSE) {
      return FALSE;
    }
    if (self::isProfileHost($url) && !self::isProfile($url)) {
      return FALSE;
    }
    $domain = self::domain($host);
    foreach ($hosts as $own) {
      if (self::domain($own) === $domain) {
        return FALSE;
      }
    }
    return TRUE;
  }

  /**
   * Whether a link is a profile: a page on a host of profiles.
   *
   * A network's own home page (a host without a path) is the network, never
   * the publisher.
   */
  public static function isProfile(string $url): bool {
    return self::isProfileHost($url) && trim((string) parse_url($url, PHP_URL_PATH), '/') !== '';
  }

  /**
   * Whether a link is on a host of profiles or knowledge bases.
   *
   * Its host or a parent of it is listed in data/profile-hosts.json.
   */
  public static function isProfileHost(string $url): bool {
    static $listed;
    $listed ??= array_flip(json_decode((string) file_get_contents(dirname(__DIR__) . '/data/profile-hosts.json'), TRUE, 4, JSON_THROW_ON_ERROR)['hosts']);
    $labels = explode('.', strtolower((string) parse_url($url, PHP_URL_HOST)));
    while (count($labels) >= 2) {
      if (isset($listed[implode('.', $labels)])) {
        return TRUE;
      }
      array_shift($labels);
    }
    return FALSE;
  }

  /**
   * A host's registrable domain, read simply.
   *
   * Its last two labels; three under a country's common second level
   * ("example.co.uk"), never under a short name ("www.abc.fi" is abc.fi).
   */
  private static function domain(string $host): string {
    $labels = explode('.', self::host($host));
    $count = count($labels);
    $second = ['co', 'com', 'net', 'org', 'ac', 'gov', 'edu', 'ne', 'or', 'go', 'gob'];
    $take = $count >= 3 && strlen($labels[$count - 1]) === 2 && in_array($labels[$count - 2], $second, TRUE) ? 3 : 2;
    return implode('.', array_slice($labels, -$take));
  }

  /**
   * The address of a mailto: link, or NULL.
   */
  private static function email(string $url): ?string {
    $address = rawurldecode(explode('?', substr($url, 7), 2)[0]);
    return filter_var($address, FILTER_VALIDATE_EMAIL) !== FALSE ? $address : NULL;
  }

  /**
   * The site's hosts: the one asked, its base, frontends, language domains.
   *
   * @return list<string>
   *   Hosts.
   */
  private function siteHosts(): array {
    $hosts = [(string) $this->requestStack->getCurrentRequest()?->getHost()];
    $frontends = array_column((array) $this->configFactory->get('canvas_headless.settings')->get('frontends'), 'url');
    foreach ([Settings::get('canvas_metatag_public_base'), ...$frontends] as $base) {
      if (is_string($base) && $base !== '') {
        $hosts[] = (string) parse_url($base, PHP_URL_HOST);
      }
    }
    foreach ((array) $this->configFactory->get('language.negotiation')->get('url.domains') as $domain) {
      $hosts[] = (string) parse_url('http://' . $domain, PHP_URL_HOST);
    }
    return array_values(array_unique(array_filter($hosts)));
  }

  /**
   * The front page in a language, or in the default language, or NULL.
   *
   * NULL too while anonymous visitors may not view it.
   */
  private function front(string $langcode): ?ContentEntityInterface {
    $map = $this->frontPage->entities();
    $front = $map[$langcode] ?? $map[$this->languageManager->getDefaultLanguage()->getId()] ?? NULL;
    if ($front === NULL || !$this->entityTypeManager->hasDefinition($front['entity_type'])) {
      return NULL;
    }
    $entity = $this->entityTypeManager->getStorage($front['entity_type'])->load($front['id']);
    if (!$entity instanceof ContentEntityInterface) {
      return NULL;
    }
    $entity = $entity->hasTranslation($langcode) ? $entity->getTranslation($langcode) : $entity;
    // Read as visitors see it: a front page they may not view gives nothing.
    // A Canvas draft shares its entity's UUID, and so the access cache entry.
    $this->entityTypeManager->getAccessControlHandler($entity->getEntityTypeId())->resetCache();
    return $entity->access('view', new AnonymousUserSession()) ? $entity : NULL;
  }

  /**
   * A host as it is compared: lower case, ASCII (punycode), no brackets.
   *
   * How a link's host and the site's hosts are compared: either may be
   * written in Unicode.
   */
  private static function host(string $host): string {
    $host = strtolower(trim($host, '[].'));
    if (preg_match('/[^\x00-\x7f]/', $host) && function_exists('idn_to_ascii')) {
      $host = strtolower((string) (idn_to_ascii($host, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46) ?: $host));
    }
    return $host;
  }

}
