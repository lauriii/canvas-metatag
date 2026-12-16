<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag;

use Drupal\canvas\Entity\StagedConfigUpdate;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Extension\ModuleHandlerInterface;
use Drupal\Core\Language\LanguageManagerInterface;
use Drupal\Core\Path\CurrentPathStack;
use Drupal\language\ConfigurableLanguageManagerInterface;
use Drupal\path_alias\AliasManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\ParameterBag;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\Routing\Matcher\RequestMatcherInterface;

/**
 * Which entity is the site's front page, in each language.
 *
 * One decision for every consumer (the coupled and headless heads, the
 * dialog's state, the checks and Site), by entity and language, whatever
 * route the request is on (design D1). A front page that is not an entity's
 * page (a listing, a custom route) is no entity's.
 *
 * @internal
 */
final class FrontPage {

  /**
   * Canvas's staged "Set as homepage" (a Canvas internal, ARCHITECTURE §11).
   */
  public const STAGED = 'canvas_set_homepage';

  /**
   * The settings, maps and alias answer read for a request, by request.
   *
   * Per request: an alias moved since is read again on the next one.
   *
   * @var \WeakMap<object, array<string, mixed>>
   */
  private \WeakMap $maps;

  public function __construct(
    private readonly ConfigFactoryInterface $configFactory,
    private readonly LanguageManagerInterface $languageManager,
    private readonly AliasManagerInterface $aliasManager,
    #[Autowire(service: 'router.no_access_checks')]
    private readonly RequestMatcherInterface $router,
    private readonly EntityTypeManagerInterface $entityTypeManager,
    private readonly ModuleHandlerInterface $moduleHandler,
    private readonly RequestStack $requestStack,
    private readonly CurrentPathStack $currentPath,
  ) {
    $this->maps = new \WeakMap();
  }

  /**
   * The front page setting in each language, with its overrides.
   *
   * @return array<string, string>
   *   By langcode.
   */
  public function settings(): array {
    return $this->memo('settings', function (): array {
      $settings = [];
      $manager = $this->languageManager;
      foreach (array_keys($manager->getLanguages()) as $langcode) {
        $read = fn (): string => (string) $this->configFactory->get('system.site')->get('page.front');
        if (!$manager instanceof ConfigurableLanguageManagerInterface) {
          $settings[$langcode] = $read();
          continue;
        }
        $previous = $manager->getConfigOverrideLanguage();
        $manager->setConfigOverrideLanguage($manager->getLanguage($langcode));
        try {
          $settings[$langcode] = $read();
        }
        finally {
          $manager->setConfigOverrideLanguage($previous);
        }
      }
      return $settings;
    });
  }

  /**
   * A value kept for the rest of the request.
   *
   * Keyed by the stored setting too: a setting saved during the request (a
   * published staged homepage) is read again.
   */
  private function memo(string $key, callable $compute): mixed {
    $request = $this->requestStack->getCurrentRequest() ?? $this;
    $key .= "\0" . $this->configFactory->get('system.site')->getOriginal('page.front', FALSE);
    $kept = $this->maps[$request] ?? [];
    if (!array_key_exists($key, $kept)) {
      $kept[$key] = $compute();
      $this->maps[$request] = $kept;
    }
    return $kept[$key];
  }

  /**
   * The front page in each language, by entity.
   *
   * @param array<string, string>|null $settings
   *   The setting by langcode; NULL: the current ones (settings()).
   *
   * @return array<string, array{entity_type: string, id: string, path: string, alias: bool}>
   *   By langcode; a language whose front page is no entity's is absent.
   *   `path` is the system path the setting leads to, `alias` whether the
   *   setting holds an alias of it.
   */
  public function entities(?array $settings = NULL): array {
    $settings ??= $this->settings();
    return $this->memo('entities' . json_encode($settings), function () use ($settings): array {
      $map = [];
      foreach ($settings as $langcode => $setting) {
        $found = $this->find($setting, (string) $langcode);
        if ($found !== NULL) {
          $map[$langcode] = $found;
        }
      }
      return $map;
    });
  }

  /**
   * The entity one setting leads to in a language, or NULL.
   *
   * @return array{entity_type: string, id: string, path: string, alias: bool}|null
   *   As entities() gives each.
   */
  private function find(string $setting, string $langcode): ?array {
    $route = $this->route($setting, $langcode);
    if ($route === NULL || !preg_match('/^entity\.([a-z0-9_]+)\.canonical$/', $route['name'], $match) || !is_scalar($route['parameters'][$match[1]] ?? NULL)) {
      return NULL;
    }
    return [
      'entity_type' => $match[1],
      'id' => (string) $route['parameters'][$match[1]],
      'path' => $route['path'],
      'alias' => $route['alias'],
    ];
  }

  /**
   * Whether the language's root opens a page: the setting leads to a route.
   */
  public function opens(string $langcode): bool {
    return $this->route($this->settings()[$langcode] ?? '', $langcode) !== NULL;
  }

  /**
   * The route a setting leads to in a language, or NULL.
   *
   * The setting's path without its query, read as an alias in that language
   * or a language-neutral one, else as a system path; matched without an
   * access check (the head is built for anonymous visitors, checked then)
   * and without the request's own alias processing, which is in the
   * request's language.
   *
   * @return array{name: string, parameters: array<string, mixed>, path: string, alias: bool}|null
   *   The route name, its raw parameters, the system path and whether the
   *   setting held an alias of it.
   */
  private function route(string $setting, string $langcode): ?array {
    $path = strtok($setting, '?#');
    if (!is_string($path) || !str_starts_with($path, '/')) {
      return NULL;
    }
    $system = $this->aliasManager->getPathByAlias($path, $langcode);
    $request = Request::create($system);
    try {
      $found = $this->router->matchRequest($request);
    }
    catch (\Exception) {
      return NULL;
    }
    // The router reads an alias in the request's language too: a path that
    // only that language's alias leads anywhere leads nowhere here.
    if ($this->currentPath->getPath($request) !== $system) {
      return NULL;
    }
    $raw = $found['_raw_variables'] ?? NULL;
    return [
      'name' => (string) ($found['_route'] ?? ''),
      'parameters' => $raw instanceof ParameterBag ? $raw->all() : [],
      'path' => $system,
      'alias' => $system !== $path,
    ];
  }

  /**
   * Whether the setting holds an alias in some language.
   *
   * Then moving that alias moves the front page.
   */
  public function byAlias(): bool {
    return $this->memo('alias', function (): bool {
      foreach ($this->settings() as $langcode => $setting) {
        $path = strtok($setting, '?#');
        if (is_string($path) && str_starts_with($path, '/') && $this->aliasManager->getPathByAlias($path, (string) $langcode) !== $path) {
          return TRUE;
        }
      }
      return FALSE;
    });
  }

  /**
   * Whether a translation is the front page in its own language.
   *
   * A language-neutral translation (not specified, not applicable) is
   * served in the default language: that language's front page decides.
   *
   * @param \Drupal\Core\Entity\ContentEntityInterface $translation
   *   The translation.
   * @param array<string, array>|null $map
   *   A map from entities(); NULL: the current one.
   */
  public function isFront(ContentEntityInterface $translation, ?array $map = NULL): bool {
    $map ??= $this->entities();
    $language = $translation->language();
    $front = $map[$language->isLocked() ? $this->languageManager->getDefaultLanguage()->getId() : $language->getId()] ?? NULL;
    return $front !== NULL
      && $front['entity_type'] === $translation->getEntityTypeId()
      && $front['id'] === (string) $translation->id();
  }

  /**
   * The front page setting Canvas stages for its next publish, or NULL.
   *
   * UPSTREAM(canvas): read from Canvas's staged configuration update, as its
   * HomePageHelper does; Canvas has no API that tells "is" from "will be".
   */
  public function staged(): ?string {
    if (!$this->entityTypeManager->hasDefinition(StagedConfigUpdate::ENTITY_TYPE_ID)) {
      return NULL;
    }
    $update = $this->entityTypeManager->getStorage(StagedConfigUpdate::ENTITY_TYPE_ID)->load(self::STAGED);
    if (!$update instanceof StagedConfigUpdate) {
      return NULL;
    }
    foreach ($update->getActions() as $action) {
      if (is_string($action['input']['page.front'] ?? NULL)) {
        return $action['input']['page.front'];
      }
    }
    return NULL;
  }

  /**
   * The front page in each language once Canvas publishes, or NULL.
   *
   * NULL while nothing is staged. Canvas stages the stored setting: a
   * language's override of it stays, also one that equals it.
   *
   * @return array<string, array>|null
   *   As entities() gives it.
   */
  public function next(): ?array {
    $staged = $this->staged();
    if ($staged === NULL) {
      return NULL;
    }
    $base = (string) $this->configFactory->get('system.site')->getOriginal('page.front', FALSE);
    $manager = $this->languageManager;
    $settings = $this->settings();
    foreach ($settings as $langcode => $setting) {
      $own = $manager instanceof ConfigurableLanguageManagerInterface
        && $manager->getLanguageConfigOverride((string) $langcode, 'system.site')->get('page.front') !== NULL;
      if (!$own && $setting === $base) {
        $settings[$langcode] = $staged;
      }
    }
    return $this->entities($settings);
  }

  /**
   * Whether a translation is, becomes or stops being the front page.
   *
   * @return 'current'|'staged'|'leaving'|null
   *   `staged`: it becomes the front page when Canvas publishes; `leaving`:
   *   it stops being it then. A language that overrides the setting keeps
   *   its override after the publish.
   */
  public function state(ContentEntityInterface $translation): ?string {
    $now = $this->isFront($translation);
    $map = $this->next();
    if ($map === NULL) {
      return $now ? 'current' : NULL;
    }
    $next = $this->isFront($translation, $map);
    return match (TRUE) {
      $now && $next => 'current',
      $now => 'leaving',
      $next => 'staged',
      default => NULL,
    };
  }

  /**
   * Adds what the decision depends on (design D5).
   *
   * The front page setting; the alias it names while it holds one, or
   * may name one again (a setting that leads nowhere: an alias deleted to
   * be created again); core invalidates `route_match` on every alias save.
   * URL language negotiation (prefixes, domains) where languages are
   * negotiated.
   */
  public function addCacheableDependency(CacheableMetadata $cacheability): void {
    $cacheability->addCacheTags(['config:system.site']);
    if ($this->byAlias() || $this->memo('unrouted', fn (): bool => (bool) array_filter(array_keys($this->settings()), fn ($langcode): bool => !$this->opens((string) $langcode)))) {
      $cacheability->addCacheTags(['route_match']);
    }
    if ($this->moduleHandler->moduleExists('language')) {
      $cacheability->addCacheTags(['config:language.negotiation']);
    }
  }

}
