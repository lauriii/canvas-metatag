<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag;

use Drupal\canvas\Entity\Component;
use Drupal\Core\Cache\Cache;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Cache\CacheBackendInterface;
use Drupal\Core\Cache\CacheTagsInvalidatorInterface;
use Drupal\Core\Config\ConfigCrudEvent;
use Drupal\Core\Config\ConfigEvents;
use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Language\LanguageManagerInterface;
use Drupal\Core\Session\AnonymousUserSession;
use Drupal\Core\Site\Settings;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\RequestStack;

/**
 * Identity values that follow the site's own components.
 *
 * Profiles may follow link props of any components that render with the
 * front page, and email one: in a page region, or on the front page itself
 * (site-seo "Profiles and email can follow the site's components"). What
 * they give is kept per language under one cache tag, which is invalidated
 * only when a save changes it: heads depend on that tag, never on the front
 * page (head-output "A linked identity invalidates heads only when it
 * changes").
 *
 * @internal
 */
final class Publisher implements EventSubscriberInterface {

  /**
   * The tag heads with linked identity values carry.
   */
  public const TAG = 'canvas_metatag:identity';

  /**
   * The cache entry of the cache tags the linked values were read from.
   */
  private const DEPENDS = 'canvas_metatag:publisher:depends';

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
    private readonly CacheTagsInvalidatorInterface $invalidator,
    #[Autowire(service: 'cache.default')]
    private readonly CacheBackendInterface $cache,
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
   * @return list<array{source: 'region'|'front_page', uuid: string, label: string, links: list<array{prop: string, url: string, profile: bool, offered: bool, email: ?string}>, legal: ?string}>
   *   Each component with a link or a copyright line: its links, whether
   *   each is offered as a profile and ticked by default, the address of a
   *   mailto: link, and the legal name its copyright line names.
   */
  public function components(string $langcode): array {
    return $this->read($langcode, $this->siteHosts(TRUE), new CacheableMetadata());
  }

  /**
   * The components that render with the front page, against some hosts.
   *
   * @param string $langcode
   *   The language to read the front page in.
   * @param list<string> $hosts
   *   The site's hosts (siteHosts()).
   * @param \Drupal\Core\Cache\CacheableMetadata $cacheability
   *   Gets what the components and their links were read from.
   *
   * @return list<array>
   *   As components() gives them.
   */
  private function read(string $langcode, array $hosts, CacheableMetadata $cacheability): array {
    $entity = $this->front($langcode);
    if ($entity === NULL) {
      return [];
    }
    try {
      [$instances] = $this->sources->instances($this->sources->tree($entity, FALSE, $cacheability, chrome: TRUE));
    }
    catch (\Throwable) {
      return [];
    }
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
          $offered = self::offered($value, $hosts);
          $email = str_starts_with(strtolower($value), 'mailto:') ? self::email($value) : NULL;
          if ($offered || $email !== NULL) {
            $links[] = [
              'prop' => (string) $prop,
              'url' => $value,
              'profile' => $offered && self::isProfile($value),
              'offered' => $offered,
              'email' => $email,
            ];
          }
          continue;
        }
        $legal ??= self::legalName($value);
      }
      if ($links !== [] || $legal !== NULL) {
        $found[] = [
          'source' => $instance['owner'] === 'region' ? 'region' : 'front_page',
          'uuid' => $instance['uuid'],
          'label' => $instance['label'],
          'links' => $links,
          'legal' => $legal,
        ];
      }
    }
    return $found;
  }

  /**
   * The components as an editor who may not change Site reads them.
   *
   * Only the components the identity follows, each with only the links it
   * follows and no legal name: enough to read a followed value as it ships,
   * nothing to choose from.
   *
   * @param list<array> $components
   *   As components() gives them.
   * @param array $links
   *   The identity's links (Values::cleanIdentity()).
   *
   * @return list<array>
   *   The followed components, as components() gives them.
   */
  public static function followed(array $components, array $links): array {
    $out = [];
    $followed = [...$links['same_as']['links'] ?? [], ...isset($links['email']) ? [$links['email']] : []];
    foreach ($components as $component) {
      $props = [];
      $follows = FALSE;
      foreach ($followed as $link) {
        if ($link['source'] === $component['source'] && $link['uuid'] === $component['uuid']) {
          $follows = TRUE;
          $props[] = $link['prop'];
        }
      }
      if ($follows) {
        $out[] = [
          'links' => array_values(array_filter($component['links'], fn (array $one): bool => in_array($one['prop'], $props, TRUE))),
          'legal' => NULL,
        ] + $component;
      }
    }
    return $out;
  }

  /**
   * What linked identity values give in a language.
   *
   * @param array{same_as?: array{links: list<array{source: string, uuid: string, prop: string}>, hosts?: list<string>}, email?: array{source: string, uuid: string, prop: string}} $links
   *   The identity's links (Values::cleanIdentity()).
   * @param string $langcode
   *   The page's language.
   * @param \Drupal\Core\Cache\CacheableMetadata $cacheability
   *   Gets the tag: the value, not the front page.
   *
   * @return array{same_as?: list<string>, email?: string}
   *   Each linked member, empty when its component or link is gone.
   */
  public function linked(array $links, string $langcode, CacheableMetadata $cacheability): array {
    if ($links === []) {
      return [];
    }
    $cacheability->addCacheTags([self::TAG]);
    $key = $this->key($links, $langcode);
    $hit = $this->cache->get($key);
    if ($hit !== FALSE) {
      return $hit->data;
    }
    $read = new CacheableMetadata();
    $data = $this->compute($links, $langcode, $read);
    $this->cache->set($key, $data, Cache::PERMANENT, [self::TAG]);
    $kept = $this->cache->get(self::DEPENDS);
    $this->cache->set(self::DEPENDS, Cache::mergeTags($kept ? $kept->data : [], $read->getCacheTags()), Cache::PERMANENT);
    return $data;
  }

  /**
   * After a save of something that renders with the front page.
   *
   * Recomputes the linked values in every language and invalidates the tag
   * only when one of them changed. A value that was not kept (after a cache
   * rebuild) is stored without invalidating: no head was built from it.
   */
  public function refresh(): void {
    $links = $this->links();
    if ($links === []) {
      return;
    }
    $fresh = [];
    $changed = FALSE;
    $read = new CacheableMetadata();
    foreach (array_keys($this->languageManager->getLanguages()) as $langcode) {
      $key = $this->key($links, (string) $langcode);
      $fresh[$key] = $this->compute($links, (string) $langcode, $read);
      $kept = $this->cache->get($key);
      $changed = $changed || ($kept !== FALSE && $kept->data !== $fresh[$key]);
    }
    if ($changed) {
      $this->invalidator->invalidateTags([self::TAG]);
    }
    foreach ($fresh as $key => $data) {
      $this->cache->set($key, $data, Cache::PERMANENT, [self::TAG]);
    }
    $this->cache->set(self::DEPENDS, $read->getCacheTags(), Cache::PERMANENT);
  }

  /**
   * Whether the linked values were read from an entity.
   *
   * A link a component follows from another entity (a referenced one): its
   * save or unpublishing may change what the values give.
   */
  public function readFrom(EntityInterface $entity): bool {
    $kept = $this->cache->get(self::DEPENDS);
    return $kept !== FALSE && array_intersect($entity->getCacheTagsToInvalidate(), $kept->data) !== [];
  }

  /**
   * {@inheritdoc}
   */
  public static function getSubscribedEvents(): array {
    return [ConfigEvents::SAVE => 'onConfigSave'];
  }

  /**
   * After a switch of what chrome the front page renders with.
   *
   * The default theme picks the page regions, Canvas's settings the page
   * variant: a switch may change what a region-sourced link gives.
   */
  public function onConfigSave(ConfigCrudEvent $event): void {
    if (in_array($event->getConfig()->getName(), ['system.theme', 'canvas.settings'], TRUE) && $this->links() !== []) {
      $this->refresh();
    }
  }

  /**
   * The identity's links; none while nothing follows a component.
   *
   * Cleaned as a page reads them: a link in the earlier shape, from an
   * import or a recipe, is read as the links it names, and a malformed one
   * is dropped.
   */
  public function links(): array {
    $links = $this->configFactory->get('canvas_metatag.site')->get('identity.links');
    return is_array($links) && $links !== [] ? Values::cleanIdentity(['links' => $links])[0]['links'] : [];
  }

  /**
   * Whether an entity renders as the front page in some language.
   */
  public function isFront(ContentEntityInterface $entity): bool {
    foreach ($this->frontPage->entities() as $front) {
      if ($front['entity_type'] === $entity->getEntityTypeId() && $front['id'] === (string) $entity->id()) {
        return TRUE;
      }
    }
    return FALSE;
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
   * The site's hosts: its public base, its frontends, its language domains.
   *
   * @param bool $asked
   *   With the host asked: the dialog's menu never offers a link to the
   *   address it is opened on. The cached values are read without it, so
   *   they are the same whichever host (or drush) computes them.
   *
   * @return list<string>
   *   Hosts.
   */
  private function siteHosts(bool $asked): array {
    $hosts = $asked ? [(string) $this->requestStack->getCurrentRequest()?->getHost()] : [];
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
   * The cache key of the linked values in a language.
   */
  private function key(array $links, string $langcode): string {
    $front = (string) json_encode([$links, $this->frontPage->entities()]);
    return 'canvas_metatag:publisher:' . $langcode . ':' . hash('xxh64', $front);
  }

  /**
   * Whether a ticked link is still one of the publisher's profiles.
   *
   * A profile, or a link on a host the administrator ticked by hand. A
   * ticked link that moved to any other host (a partner's site) is never
   * the publisher's.
   *
   * @param array{url: string, profile: bool} $link
   *   A link of components().
   * @param list<string> $hosts
   *   The hosts ticked by hand (identity.links.same_as.hosts).
   */
  public static function ships(array $link, array $hosts): bool {
    return $link['profile'] || in_array(self::host((string) parse_url($link['url'], PHP_URL_HOST)), array_map(self::host(...), $hosts), TRUE);
  }

  /**
   * A host as it is compared: lower case, ASCII (punycode), no brackets.
   *
   * The dialog stores a hand-ticked host as the browser reads it, in
   * punycode; a link may be written in Unicode.
   */
  public static function host(string $host): string {
    $host = strtolower(trim($host, '[].'));
    if (preg_match('/[^\x00-\x7f]/', $host) && function_exists('idn_to_ascii')) {
      $host = strtolower((string) (idn_to_ascii($host, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46) ?: $host));
    }
    return $host;
  }

  /**
   * Reads the linked values from the components.
   *
   * @return array{same_as?: list<string>, email?: string}
   *   As linked() gives them.
   */
  private function compute(array $links, string $langcode, CacheableMetadata $read): array {
    $by = [];
    foreach ($this->read($langcode, $this->siteHosts(FALSE), $read) as $component) {
      $by[$component['source'] . ':' . $component['uuid']] = array_column($component['links'], NULL, 'prop');
    }
    $out = [];
    if (isset($links['same_as'])) {
      // One URL per profile address, as the dialog compares them (its
      // comparable()): without the scheme, a leading "www." or a trailing
      // slash, the host in lower case and the path as written.
      $out['same_as'] = [];
      foreach ($links['same_as']['links'] as $link) {
        $found = $by[$link['source'] . ':' . $link['uuid']][$link['prop']] ?? [];
        if (!empty($found['offered']) && self::ships($found, $links['same_as']['hosts'] ?? [])) {
          $bare = (string) preg_replace('#^[a-z][a-z0-9+.-]*://#i', '', trim($found['url']));
          $cut = strcspn($bare, '/?#');
          $key = rtrim((string) preg_replace('/^www\./', '', mb_strtolower(substr($bare, 0, $cut))) . substr($bare, $cut), '/');
          $out['same_as'][$key] ??= $found['url'];
        }
      }
      $out['same_as'] = array_values($out['same_as']);
    }
    if (isset($links['email'])) {
      $found = $by[$links['email']['source'] . ':' . $links['email']['uuid']][$links['email']['prop']] ?? [];
      $out['email'] = $found['email'] ?? '';
    }
    return $out;
  }

}
