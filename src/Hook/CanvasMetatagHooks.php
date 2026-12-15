<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag\Hook;

use Drupal\canvas\AutoSave\AutoSaveManager;
use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas\Extension\CanvasExtensionInterface;
use Drupal\canvas\Extension\CanvasExtensionPluginManager;
use Drupal\canvas_headless\Controller\CanvasContentController;
use Drupal\canvas_metatag\Controller\HeadlessContentController;
use Drupal\canvas_metatag\HeadFailures;
use Drupal\canvas_metatag\Resolver;
use Drupal\canvas_metatag\Values;
use Drupal\canvas_metatag\Vocabulary;
use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\DependencyInjection\ClassResolverInterface;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Entity\EntityTypeInterface;
use Drupal\Core\Entity\EntityFormInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Extension\ModuleHandlerInterface;
use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\Core\Field\BaseFieldDefinition;
use Drupal\Core\Field\FieldDefinitionInterface;
use Drupal\Core\Field\FieldItemListInterface;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Core\Hook\Order\Order;
use Drupal\Core\Logger\LoggerChannelFactoryInterface;
use Drupal\Core\Render\Markup;
use Drupal\Core\Routing\RouteMatchInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\Site\Settings;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\Core\Utility\Error;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\DependencyInjection\Attribute\AutowireServiceClosure;
use Symfony\Component\HttpFoundation\RequestStack;

/**
 * Hook implementations for Canvas Metatag.
 */
final class CanvasMetatagHooks {

  /**
   * The one encoding of JSON-LD that is printed into HTML.
   *
   * Hex escaping keeps any text from ending the script element or starting a
   * comment in it.
   */
  public const JSON_FLAGS = Values::OUTPUT_FLAGS;

  /**
   * What head() found for the request it last answered.
   *
   * The head, or "none" (not ours), "failed" or, while it is being built,
   * "pending".
   *
   * @var array{0: ?\Symfony\Component\HttpFoundation\Request, 1: array|string}|null
   */
  private ?array $outcome = NULL;

  public function __construct(
    private readonly Resolver $resolver,
    private readonly RouteMatchInterface $routeMatch,
    private readonly EntityTypeManagerInterface $entityTypeManager,
    private readonly LoggerChannelFactoryInterface $loggerFactory,
    private readonly ModuleHandlerInterface $moduleHandler,
    private readonly ClassResolverInterface $classResolver,
    private readonly AutoSaveManager $autoSaveManager,
    private readonly RequestStack $requestStack,
    private readonly AccountInterface $currentUser,
    private readonly CanvasExtensionPluginManager $extensions,
    // Only the status report reads it: built when it does, never for a page.
    #[AutowireServiceClosure(Vocabulary::class)]
    private readonly \Closure $vocabulary,
    #[AutowireServiceClosure(ShareHooks::class)]
    private readonly \Closure $share,
    // Only a failure, the status report and a cache rebuild use it.
    #[AutowireServiceClosure(HeadFailures::class)]
    private readonly \Closure $headFailures,
    // The built dialog's page, relative to the module.
    #[Autowire(param: 'canvas_metatag.dialog')]
    private readonly string $dialogPath,
  ) {}

  /**
   * Implements hook_entity_base_field_info().
   */
  #[Hook('entity_base_field_info')]
  public function entityBaseFieldInfo(EntityTypeInterface $entity_type): array {
    if ($entity_type->id() !== 'canvas_page') {
      return [];
    }
    // No display options: the editor never re-posts a field that is not in the
    // entity form, so a value we put into the draft is carried forward. No
    // default value: a draft written before install must not gain one. No
    // preSave() rewriting and no field access restriction: Canvas refuses to
    // publish a page whose changed field the publisher cannot edit.
    return [
      'canvas_metatag' => BaseFieldDefinition::create('string_long')
        ->setLabel(new TranslatableMarkup('SEO overrides'))
        ->setDescription(new TranslatableMarkup('Sparse JSON written by the SEO dialog.'))
        ->setRevisionable(TRUE)
        ->setTranslatable(TRUE),
    ];
  }

  /**
   * Implements hook_ENTITY_TYPE_translation_create() for canvas_page.
   *
   * Core copies every translatable field into a new translation. Without this
   * it would start with the source language's title and social text, its
   * noindex and its canonical.
   */
  #[Hook('canvas_page_translation_create')]
  public function translationCreate(ContentEntityInterface $translation): void {
    $translation->set('canvas_metatag', NULL);
  }

  /**
   * Implements hook_ENTITY_TYPE_presave() for canvas_page.
   *
   * Canvas publishes a translation that exists only as a draft by copying the
   * fields that differ from the stored default translation, so a value equal
   * to the default one's stays empty (translationCreate() empties it). Its
   * draft, which Canvas deletes only after this save, holds the value.
   *
   * UPSTREAM(canvas): compare a new translation against nothing (ask 7).
   * Then this finds nothing to restore and can be deleted.
   */
  #[Hook('canvas_page_presave')]
  public function pagePresave(ContentEntityInterface $page): void {
    $default = $page->getOriginal()?->getUntranslated()->get('canvas_metatag')->value;
    if ($default === NULL || $default === '') {
      return;
    }
    foreach (array_keys($page->getTranslationLanguages(FALSE)) as $langcode) {
      $translation = $page->getTranslation($langcode);
      if (!$translation->isNewTranslation() || !$translation->get('canvas_metatag')->isEmpty()) {
        continue;
      }
      $draft = $this->autoSaveManager->getAutoSaveEntity($translation, TRUE)->entity;
      if ($draft instanceof ContentEntityInterface && $draft->get('canvas_metatag')->value === $default) {
        $translation->set('canvas_metatag', $default);
      }
    }
  }

  /**
   * Implements hook_ENTITY_TYPE_duplicate() for canvas_page.
   *
   * A duplicated page must not point search engines back at its original.
   */
  #[Hook('canvas_page_duplicate')]
  public function duplicate(EntityInterface $duplicate, EntityInterface $entity): void {
    if (!$duplicate instanceof ContentEntityInterface) {
      return;
    }
    foreach (array_keys($duplicate->getTranslationLanguages()) as $langcode) {
      $translation = $duplicate->getTranslation($langcode);
      $values = Values::decode($translation->get('canvas_metatag')->value);
      if (isset($values['canonical'])) {
        unset($values['canonical']);
        $translation->set('canvas_metatag', Values::encode($values));
      }
    }
  }

  /**
   * Implements hook_page_attachments().
   *
   * The coupled adapter: the head of an owned route entity.
   */
  #[Hook('page_attachments')]
  public function pageAttachments(array &$attachments): void {
    $head = $this->head();
    if ($head === NULL) {
      if ($this->routeMatch->getRouteName() === 'entity.node.canonical') {
        // Enabling a content template later must invalidate this page.
        $attachments['#cache']['tags'] = [
          ...$attachments['#cache']['tags'] ?? [],
          ...$this->entityTypeManager->getDefinition(ContentTemplate::ENTITY_TYPE_ID)->getListCacheTags(),
        ];
      }
      if ($this->failed()) {
        // Never cached while it fails (HeadFailures::record() keeps the page
        // caches, browsers and proxies off it too).
        $attachments['#cache']['max-age'] = 0;
      }
      return;
    }
    $resolved = $head['resolved'];
    // Tag and attribute names are ours and the values are plain text; the
    // render system escapes them. Links go to html_head, not html_head_link,
    // so that no Link headers are sent.
    // Core keeps one element per key: each row is keyed by its list and
    // position, so rows that share a name (two codes for one service) are
    // all emitted, in order.
    foreach (['meta', 'link'] as $list) {
      foreach ($resolved['head'][$list] as $index => $row) {
        $attachments['#attached']['html_head'][] = [
          ['#tag' => $list, '#attributes' => $row],
          "canvas_metatag:$list:$index",
        ];
      }
    }
    if ($head['json_ld'] !== NULL) {
      $attachments['#attached']['html_head'][] = [
        [
          '#tag' => 'script',
          '#attributes' => ['type' => 'application/ld+json'],
          // The only markup this module declares safe: the encoder's output.
          '#value' => Markup::create($head['json_ld']),
        ],
        'canvas_metatag:jsonld',
      ];
    }
    CacheableMetadata::createFromRenderArray($attachments)
      ->addCacheableDependency($resolved['cacheability'])
      ->applyTo($attachments);
  }

  /**
   * Implements hook_page_attachments_alter().
   *
   * The hreflang links of content_translation point at the Drupal origin and
   * have no x-default; ours replace them. Where the head carries the site
   * icons, they replace core's default favicon.
   */
  #[Hook('page_attachments_alter')]
  public function pageAttachmentsAlter(array &$attachments): void {
    $head = isset($attachments['#attached']['html_head_link']) ? $this->head() : NULL;
    if ($head !== NULL) {
      $icons = in_array('icon', array_column($head['resolved']['head']['link'], 'rel'), TRUE);
      $attachments['#attached']['html_head_link'] = array_values(array_filter(
        $attachments['#attached']['html_head_link'],
        static fn (array $link): bool => !isset($link[0]['hreflang']) && !($icons && ($link[0]['rel'] ?? NULL) === 'icon'),
      ));
    }
  }

  /**
   * Implements hook_entity_view_alter().
   *
   * Core's entity view controller adds a canonical link and a shortlink. They
   * stay while the head fails, in a build that is then never render cached,
   * so the first build after it works again has one canonical.
   */
  #[Hook('entity_view_alter')]
  public function entityViewAlter(array &$build, EntityInterface $entity): void {
    if (!isset($build['#attached']['html_head_link']) || !$this->isRouteEntity($entity)) {
      return;
    }
    if ($this->head() !== NULL) {
      $build['#attached']['html_head_link'] = array_values(array_filter(
        $build['#attached']['html_head_link'],
        static fn (array $link): bool => !in_array($link[0]['rel'] ?? NULL, ['canonical', 'shortlink'], TRUE),
      ));
    }
    elseif ($this->failed()) {
      $build['#cache']['max-age'] = 0;
    }
  }

  /**
   * Implements hook_preprocess_HOOK() for html.
   *
   * The html_head attachment cannot set the title. Everything the title
   * depends on was bubbled by pageAttachments().
   */
  #[Hook('preprocess_html')]
  public function preprocessHtml(array &$variables): void {
    $head = $this->head();
    if ($head !== NULL) {
      $variables['head_title'] = ['title' => $head['resolved']['head']['title']];
    }
  }

  /**
   * Implements hook_metatags_alter().
   *
   * One hook silences every output path of the Metatag module for an entity
   * whose head is ours, including the headless head builder. The entity a
   * Canvas page or node page shows as HTML is ours only when its head was
   * built: where it failed, Metatag stays the fallback, whichever hook asks
   * first. A content API response has no such fallback (routeEntity()).
   * While that head is being built, Metatag's tokens may ask for the same
   * entity (a default whose token reads Metatag's values of the page):
   * ownership answers then, so the tokens find nothing to expand.
   */
  #[Hook('metatags_alter', order: Order::Last)]
  public function metatagsAlter(array &$metatags, array &$context): void {
    $entity = $context['entity'] ?? NULL;
    if (!$entity instanceof EntityInterface) {
      return;
    }
    if ($this->isRouteEntity($entity) && $this->kept() !== 'pending') {
      $owned = $this->head() !== NULL;
    }
    else {
      try {
        $owned = $this->resolver->owns($entity);
      }
      catch (\Throwable $e) {
        // Metatag stays the fallback when ownership cannot be decided.
        Error::logException($this->loggerFactory->get('canvas_metatag'), $e);
        return;
      }
    }
    if ($owned) {
      // Every tag kept, with no value: an empty tag outputs nothing, and the
      // Metatag module's token replacement fails on an empty list.
      $metatags = array_fill_keys(array_keys($metatags), '');
    }
  }

  /**
   * Implements hook_form_FORM_ID_alter() for canvas_page_form.
   */
  #[Hook('form_canvas_page_form_alter')]
  public function formCanvasPageFormAlter(array &$form, FormStateInterface $form_state): void {
    // The Metatag widget's title input would edit a value that no longer
    // renders.
    if (isset($form['metatags'])) {
      $form['metatags']['#access'] = FALSE;
    }
    // Canvas's own search preview cannot know the title pattern.
    if (isset($form['seo_settings']['serp_preview'])) {
      $form['seo_settings']['serp_preview']['#access'] = FALSE;
    }
    CacheableMetadata::createFromRenderArray($form)->addCacheContexts(['user.permissions'])->applyTo($form);
    $form_object = $form_state->getFormObject();
    // Who cannot edit SEO keeps Canvas's inputs: the dialog refuses them.
    if (!isset($form['seo_settings']) || !$form_object instanceof EntityFormInterface || !$this->currentUser->hasPermission('edit canvas metatag')) {
      return;
    }
    // One place for each value: the SEO dialog (page-seo "Page data points to
    // the SEO dialog"). Without the dialog, nothing points to it.
    $extension = $this->extensions->getDefinition('canvas_metatag', FALSE);
    CacheableMetadata::createFromRenderArray($form)->addCacheableDependency($this->extensions)->applyTo($form);
    if (!$extension instanceof CanvasExtensionInterface) {
      return;
    }
    $section = &$form['seo_settings'];
    // The dialog hands its description to this input, which Canvas saves with
    // Page data: kept in the form, out of sight. A non-empty value: Canvas
    // passes the attribute's text to React, which drops an empty `hidden`.
    if (isset($section['description'])) {
      $section['description']['#attributes']['hidden'] = 'hidden';
    }
    // The dialog's Social image overrides this one. Kept in the form, so that
    // a removal is saved and a reference to deleted media is dropped by the
    // next save. Shown while the page has an image, so that it can still be
    // removed, and through the media library's rebuilds once it was: the
    // rebuilt entity no longer has the image it removes.
    if (isset($section['image'])) {
      $entity = $form_object->getEntity();
      $shown = $form_state->get('canvas_metatag_image') ?? ($entity instanceof ContentEntityInterface && $entity->hasField('image') && $entity->get('image')->entity !== NULL);
      $form_state->set('canvas_metatag_image', $shown);
      if (!$shown) {
        $section['image']['#attributes']['hidden'] = 'hidden';
      }
      elseif (isset($section['image']['widget'])) {
        $section['image']['widget']['#description'] = new TranslatableMarkup('Shared when no image is chosen in SEO.');
      }
    }
    // One line, which cannot be folded, so nothing re-opens after a publish.
    $section['#type'] = 'container';
    unset($section['#title'], $section['#open']);
    $section['#attributes']['class'][] = 'canvas-metatag-page-seo';
    $section['#attached']['library'][] = 'canvas_metatag/open-seo';
    $section['line'] = [
      '#type' => 'html_tag',
      '#tag' => 'p',
      '#value' => new TranslatableMarkup('Search and sharing settings for this page are in SEO.'),
      '#weight' => -30,
    ];
    // What Canvas's own Extensions button opens the dialog with: its entry in
    // the extension list (ApiExtensionControllers::normalize()).
    $section['open'] = [
      '#type' => 'html_tag',
      '#tag' => 'button',
      '#value' => new TranslatableMarkup('Open SEO'),
      '#attributes' => [
        'type' => 'button',
        'class' => ['canvas-metatag-page-seo__open'],
        'data-canvas-metatag-extension' => (string) json_encode([
          'id' => $extension->id(),
          'name' => $extension->label(),
          'description' => $extension->getDescription(),
          'icon' => $extension->getIcon(),
          'url' => $extension->getUrl(),
          'type' => $extension->getType()->value,
          'api_version' => $extension->getApiVersion(),
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
      ],
      '#weight' => -29,
    ];
    // Said only when the button cannot open the dialog (js/open-seo.js).
    $section['where'] = [
      '#type' => 'html_tag',
      '#tag' => 'p',
      '#value' => new TranslatableMarkup("Find SEO under Extensions, in the editor's left sidebar."),
      // The description input names it when it shows again.
      '#attributes' => [
        'id' => 'canvas-metatag-page-seo-where',
        'class' => ['canvas-metatag-page-seo__where'],
      ],
      '#weight' => -28,
    ];
  }

  /**
   * Implements hook_form_BASE_FORM_ID_alter() for node_form.
   *
   * On a node whose head is ours the Metatag widget would edit values that
   * no longer render.
   */
  #[Hook('form_node_form_alter')]
  public function formNodeFormAlter(array &$form, FormStateInterface $form_state): void {
    $form_object = $form_state->getFormObject();
    if (!isset($form['metatags']) || !$form_object instanceof EntityFormInterface) {
      return;
    }
    try {
      $form['metatags']['#access'] = !$this->resolver->owns($form_object->getEntity());
    }
    catch (\Throwable $e) {
      Error::logException($this->loggerFactory->get('canvas_metatag'), $e);
    }
  }

  /**
   * Implements hook_entity_field_access().
   *
   * The stored overrides are the dialog's working data: schema details the
   * head withholds, media it does not show, the custom JSON-LD source. What
   * visitors get is the head. Edit access stays open: Canvas refuses to
   * publish a page whose changed field the publisher cannot edit.
   */
  #[Hook('entity_field_access')]
  public function entityFieldAccess(string $operation, FieldDefinitionInterface $field_definition, AccountInterface $account, ?FieldItemListInterface $items = NULL): AccessResultInterface {
    if ($operation !== 'view' || $field_definition->getName() !== 'canvas_metatag' || $field_definition->getTargetEntityTypeId() !== 'canvas_page') {
      return AccessResult::neutral();
    }
    return AccessResult::forbiddenIf(
      !$account->hasPermission('edit canvas metatag') && !$account->hasPermission('administer canvas metatag'),
    )->cachePerPermissions();
  }

  /**
   * Implements hook_runtime_requirements().
   *
   * Which schema.org release the hand-added JSON-LD form reads. The headless
   * head is ours only while the controller canvas_headless
   * resolves is our decorator, and nothing else would tell that it stopped
   * being: the controller resolver makes this same call. Whether visitors
   * can use the public base (publicAddresses()), whether the site makes
   * share images (ShareHooks::requirements()), and whether page heads could
   * not be built (HeadFailures::requirements()). And whether Canvas offers
   * the built SEO dialog: a git checkout or a -dev release has none until it
   * is built, and the extension list it is offered in is cached.
   */
  #[Hook('runtime_requirements')]
  public function runtimeRequirements(): array {
    // The schema.org vocabulary of the hand-added JSON-LD form: optional.
    $installed = ($this->vocabulary)()->installed();
    $requirements = [
      'canvas_metatag_vocabulary' => [
        'title' => new TranslatableMarkup('Schema.org vocabulary for SEO'),
        'value' => $installed === NULL ? new TranslatableMarkup('Not downloaded') : new TranslatableMarkup('Release @release', ['@release' => $installed['release']]),
        'description' => match (TRUE) {
          $installed === NULL => new TranslatableMarkup('The form of "Add your own JSON-LD" offers the types search features read. To offer every schema.org type, run drush canvas-metatag:vocabulary.'),
          version_compare($installed['release'], Vocabulary::RELEASE, '<') => new TranslatableMarkup('The module is tested with release @pinned. Run drush canvas-metatag:vocabulary to update.', ['@pinned' => Vocabulary::RELEASE]),
          default => new TranslatableMarkup("Schema.org's definitions are CC BY-SA 3.0."),
        },
        'severity' => RequirementSeverity::Info,
      ],
    ];
    // Canvas's list is cached: a build made since still needs a cache clear.
    if ($this->dialog() === NULL || !$this->extensions->hasDefinition('canvas_metatag')) {
      $requirements['canvas_metatag_dialog'] = [
        'title' => new TranslatableMarkup('SEO dialog'),
        'value' => new TranslatableMarkup('Not built'),
        'description' => new TranslatableMarkup('This copy of the module has no built SEO dialog, or it was built after the caches were last cleared, so Canvas does not offer it. Install a tagged release (not a -dev release) of the module, or run @install and @build in its extension folder, then clear the caches.', [
          '@install' => 'npm ci',
          '@build' => 'npm run build',
        ]),
        'severity' => RequirementSeverity::Error,
      ];
    }
    if ($this->moduleHandler->moduleExists('canvas_headless')) {
      try {
        $ours = $this->classResolver->getInstanceFromDefinition(CanvasContentController::class) instanceof HeadlessContentController;
      }
      catch (\Throwable) {
        $ours = FALSE;
      }
      if (!$ours) {
        $requirements['canvas_metatag_headless'] = [
          'title' => new TranslatableMarkup('SEO for headless content'),
          'value' => new TranslatableMarkup('Not in use'),
          'description' => new TranslatableMarkup('The content API no longer runs through the SEO module, so headless responses carry neither its head tags nor those of the Metatag module. Update the SEO module for this Canvas version.'),
          'severity' => RequirementSeverity::Error,
        ];
      }
    }
    $requirements += ($this->share)()->requirements();
    $requirements += ($this->headFailures)()->requirements();
    $addresses = $this->publicAddresses();
    if ($addresses !== NULL) {
      $requirements['canvas_metatag_public_base'] = ['title' => new TranslatableMarkup('SEO public addresses')] + $addresses;
    }
    return $requirements;
  }

  /**
   * The status of the public base, when visitors cannot use it.
   *
   * A setting that is not an absolute address, or a base from the setting or
   * a frontend that is plain http or on a host no visitor reaches, is an
   * error, a warning while Drupal's own host is a
   * development host, and fine when the base is a development host too: a
   * local frontend is the normal local setup. A base from the request that
   * is plain http on a public host is a warning on a production-like host.
   *
   * @return array{value: string, description: \Drupal\Core\StringTranslation\TranslatableMarkup, severity: \Drupal\Core\Extension\Requirement\RequirementSeverity}|null
   *   The row without its title, or NULL for none.
   */
  private function publicAddresses(): ?array {
    $base = $this->resolver->origin(new CacheableMetadata());
    $host = (string) parse_url($base['url'], PHP_URL_HOST);
    $plain = strtolower((string) parse_url($base['url'], PHP_URL_SCHEME)) === 'http';
    $public = Values::isPublicHost($host);
    $development = Values::isDevelopmentHost((string) $this->requestStack->getCurrentRequest()?->getHost());
    $args = ['@address' => $base['url']];
    // A setting that is not an absolute address is ignored: said first, as
    // it is the fix the other rows would name. An empty string is how an
    // environment leaves it unset.
    $setting = Settings::get('canvas_metatag_public_base');
    if ($setting !== NULL && $setting !== '' && $base['source'] !== 'settings') {
      return [
        'value' => $base['url'],
        'description' => new TranslatableMarkup('canvas_metatag_public_base in settings.php is "@setting", which is not an absolute http or https address without a query or fragment, so pages use @address. Set it to the public https address for this environment, such as https://www.example.com.', $args + ['@setting' => is_scalar($setting) ? (string) $setting : get_debug_type($setting)]),
        'severity' => $development ? RequirementSeverity::Warning : RequirementSeverity::Error,
      ];
    }
    if ($base['source'] === 'request') {
      if (!$plain || !$public || $development) {
        return NULL;
      }
      $description = new TranslatableMarkup("Pages say their address is @address. If visitors use https, set Drupal's reverse proxy settings.", $args);
      return ['value' => $base['url'], 'description' => $description, 'severity' => RequirementSeverity::Warning];
    }
    if ($development && Values::isDevelopmentHost($host)) {
      return NULL;
    }
    if (!$public) {
      $description = $development
        ? new TranslatableMarkup('Pages tell visitors and search engines to use @address, which is not public. Set canvas_metatag_public_base in settings.php to the public address for this environment.', $args)
        : new TranslatableMarkup('Pages carry no address, because @address is not public. Set canvas_metatag_public_base in settings.php to the public address for this environment.', $args);
    }
    elseif ($plain) {
      $description = new TranslatableMarkup('Pages tell visitors and search engines to use @address, which is not https. Set canvas_metatag_public_base in settings.php to the public address for this environment.', $args);
    }
    else {
      return NULL;
    }
    return [
      'value' => $base['url'],
      'description' => $description,
      'severity' => $development ? RequirementSeverity::Warning : RequirementSeverity::Error,
    ];
  }

  /**
   * Implements hook_rebuild().
   *
   * A rebuild usually follows the fix. A page that still fails is not cached,
   * so its next visit counts it again.
   */
  #[Hook('rebuild')]
  public function rebuild(): void {
    ($this->headFailures)()->clear();
  }

  /**
   * Implements hook_canvas_extension_info_alter().
   *
   * Static files are cached for a year, and the built index.html carries the
   * hashes of the built assets, so its own hash is the version of the
   * extension. Without the build, Canvas is not offered a dialog that would
   * not load: the status report says why (runtimeRequirements()).
   */
  #[Hook('canvas_extension_info_alter')]
  public function canvasExtensionInfoAlter(array &$definitions): void {
    $dialog = $this->dialog();
    if ($dialog === NULL) {
      unset($definitions['canvas_metatag']);
    }
    elseif (isset($definitions['canvas_metatag']['url'])) {
      $definitions['canvas_metatag']['url'] .= '?v=' . substr((string) hash_file('xxh64', $dialog), 0, 8);
    }
  }

  /**
   * The built dialog's page, or NULL when this copy was never built.
   */
  private function dialog(): ?string {
    $file = dirname(__DIR__, 2) . '/' . $this->dialogPath;
    return is_file($file) ? $file : NULL;
  }

  /**
   * The head of the current route, when it is ours.
   *
   * Only canonical routes; the route entity is already the negotiated
   * translation. Editor preview routes are left alone. Built once for the
   * request, which every hook then shares: a failure resolves and logs once.
   * A failure costs the page its SEO head, never the page: it is recorded
   * (HeadFailures::record(): logged, uncached, counted), and the route keeps
   * core's head and the Metatag module's.
   *
   * @return array{entity: \Drupal\Core\Entity\ContentEntityInterface, resolved: array, json_ld: string}|null
   *   The entity, what the resolver made of it and the encoded JSON-LD.
   */
  private function head(): ?array {
    $entity = $this->routeEntity();
    if ($entity === NULL) {
      return NULL;
    }
    $kept = $this->kept();
    if ($kept === NULL) {
      $request = $this->requestStack->getCurrentRequest();
      $this->outcome = [$request, 'pending'];
      try {
        $kept = 'none';
        if ($this->resolver->owns($entity)) {
          $resolved = $this->resolver->resolve($entity);
          $kept = [
            'entity' => $entity,
            'resolved' => $resolved,
            // Left out by the resolver when it cannot be written out.
            'json_ld' => isset($resolved['head']['script'][0]) ? json_encode($resolved['head']['script'][0]['textContent'], self::JSON_FLAGS) : NULL,
          ];
        }
        $this->outcome = [$request, $kept];
      }
      catch (\Throwable $e) {
        $this->outcome = [$request, 'failed'];
        ($this->headFailures)()->record($e, $entity);
      }
    }
    return is_array($kept) ? $kept : NULL;
  }

  /**
   * Whether the head of the current route failed in this request.
   */
  private function failed(): bool {
    return $this->kept() === 'failed';
  }

  /**
   * What head() found for the current request, if it was asked.
   *
   * @return array|string|null
   *   The head, "none", "failed" or "pending"; NULL when not asked yet.
   */
  private function kept(): array|string|null {
    $request = $this->requestStack->getCurrentRequest();
    return $request !== NULL && $this->outcome !== NULL && $this->outcome[0] === $request ? $this->outcome[1] : NULL;
  }

  /**
   * The entity the current Canvas page or node page shows.
   *
   * None on a content API request: its route is the page's own, but
   * canvas_headless's controller answers it, and our decorator builds that
   * head (HeadlessContentController).
   */
  private function routeEntity(): ?ContentEntityInterface {
    if ($this->requestStack->getCurrentRequest()?->attributes->get('_controller') === CanvasContentController::class . '::get') {
      return NULL;
    }
    $entity = match ($this->routeMatch->getRouteName()) {
      'entity.canvas_page.canonical' => $this->routeMatch->getParameter('canvas_page'),
      'entity.node.canonical' => $this->routeMatch->getParameter('node'),
      default => NULL,
    };
    return $entity instanceof ContentEntityInterface ? $entity : NULL;
  }

  /**
   * Whether an entity is the one the current route shows, in its language.
   */
  private function isRouteEntity(EntityInterface $entity): bool {
    $shown = $this->routeEntity();
    return $shown !== NULL
      && $shown->getEntityTypeId() === $entity->getEntityTypeId()
      && $shown->id() === $entity->id()
      && $shown->language()->getId() === $entity->language()->getId();
  }

}
