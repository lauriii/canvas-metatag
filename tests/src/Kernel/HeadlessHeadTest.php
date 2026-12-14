<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\AutoSave\AutoSaveManager;
use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas\Entity\JavaScriptComponent;
use Drupal\canvas\Entity\Page;
use Drupal\canvas_headless\Controller\CanvasContentController;
use Drupal\canvas_headless\Grant\PreviewAssertionGrant;
use Drupal\canvas_headless\PreviewAssertionFactory;
use Drupal\canvas_headless\PreviewLanguageRedirectResponse;
use Drupal\canvas_headless\StackMiddleware\CanvasContentApiRequest;
use Drupal\canvas_metatag\Controller\HeadlessContentController;
use Drupal\canvas_metatag\HeadFailures;
use Drupal\canvas_metatag\Resolver;
use Drupal\canvas_metatag\Values;
use Drupal\Core\Breadcrumb\Breadcrumb;
use Drupal\Core\Breadcrumb\ChainBreadcrumbBuilderInterface;
use Drupal\Core\Link;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\consumers\Entity\Consumer;
use Drupal\Core\Cache\Cache;
use Drupal\Core\Cache\CacheableJsonResponse;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Extension\ModuleInstallerInterface;
use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\Core\Routing\RouteMatch;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\Session\AccountProxyInterface;
use Drupal\Core\Session\AnonymousUserSession;
use Drupal\Core\Session\PermissionCheckerInterface;
use Drupal\language\Entity\ConfigurableLanguage;
use Drupal\metatag\Entity\MetatagDefaults;
use Drupal\node\Entity\Node;
use Drupal\path_alias\Entity\PathAlias;
use Drupal\simple_oauth\Authentication\TokenAuthUser;
use Drupal\simple_oauth\Entity\Oauth2Scope;
use Drupal\simple_oauth\Entity\Oauth2Token;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\content_translation\Traits\ContentTranslationTestTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use Drupal\user\UserInterface;
use Drupal\views\Entity\View;
use Drupal\Tests\canvas_metatag\Traits\PolicyNamesTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Psr\Log\AbstractLogger;
use Symfony\Bridge\PsrHttpMessage\HttpMessageFactoryInterface;
use Symfony\Component\HttpFoundation\ParameterBag;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\ControllerEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Routing\Route;

// cspell:ignore ddev Tarifs tarifs
/**
 * Tests the head in the content API of canvas_headless.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(HeadlessContentController::class)]
#[Group('canvas_metatag')]
final class HeadlessHeadTest extends CanvasKernelTestBase {

  use PolicyNamesTrait;
  use ContentTranslationTestTrait;
  use GenerateComponentConfigTrait;
  use RequestTrait;
  use SeoFixtureTrait;
  use ShareTestTrait;
  use UserCreationTrait;

  private const FRONTEND = 'https://www.example.com';

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_test_sdc',
    'node',
    'field',
    'language',
    'content_translation',
    'serialization',
    'page_cache',
    'dynamic_page_cache',
    'canvas_metatag',
    // Makes the head of the page its state names throw; nothing otherwise.
    'canvas_metatag_head_test',
  ];

  /**
   * An editor whose preview token reads drafts.
   */
  private UserInterface $editor;

  /**
   * The consumer the preview tokens belong to.
   */
  private Consumer $consumer;

  /**
   * Collects what every logger channel receives.
   *
   * @var \Psr\Log\AbstractLogger&object{records: list<string>}
   */
  private AbstractLogger $log;

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $modules = ['consumers', 'simple_oauth', 'custom_elements', 'canvas_headless'];
    if (array_diff($modules, array_keys($this->container->get('extension.list.module')->getList()))) {
      self::markTestSkipped('canvas_headless or one of its dependencies is not in the codebase.');
    }
    $this->enableModules($modules);
    $this->setUpSite();
    $this->installEntitySchema('consumer');
    $this->installEntitySchema('oauth2_token');
    $this->installConfig(['language', 'simple_oauth', 'canvas_headless']);
    ConfigurableLanguage::createFromLangcode('fr')->save();
    $this->enableContentTranslation(Page::ENTITY_TYPE_ID, Page::ENTITY_TYPE_ID);
    $this->config('canvas_headless.settings')->set('frontends', [['url' => self::FRONTEND, 'components' => []]])->save();
    // The language path processor exists only on a multilingual site.
    $this->container->get('kernel')->rebuildContainer();
    $this->generateComponentConfig();

    // A component of the frontend, without props: it renders as `{}`.
    JavaScriptComponent::create([
      'machineName' => 'canvas_headless_test',
      'name' => 'Canvas Headless test',
      'status' => TRUE,
      'type' => 'external',
      'props' => [],
      'required' => [],
      'slots' => [],
      'dataDependencies' => [],
    ])->save();
    $this->consumer = Consumer::create([
      'client_id' => PreviewAssertionFactory::CLIENT_ID,
      'label' => 'Canvas Headless preview',
      'confidential' => FALSE,
      'is_default' => FALSE,
      'third_party' => FALSE,
      'grant_types' => ['canvas_headless_preview_assertion'],
      'access_token_expiration' => 900,
    ]);
    $this->consumer->save();
    $this->editor = $this->createUser(['access content', 'view media']);
    $this->container->get('logger.factory')->addLogger($this->log = new class() extends AbstractLogger {

      /**
       * Every record, as "channel: message".
       *
       * @var list<string>
       */
      public array $records = [];

      /**
       * {@inheritdoc}
       */
      public function log($level, string|\Stringable $message, array $context = []): void {
        $this->records[] = $context['channel'] . ': ' . strtr((string) $message, array_filter($context, is_scalar(...)));
      }

    });
  }

  /**
   * {@inheritdoc}
   */
  public function register(ContainerBuilder $container): void {
    parent::register($container);
    self::allowPageCaches($container);
    self::spyOnRenderer($container);
  }

  /**
   * The content API carries the coupled head's share images.
   *
   * Headless-head "The content API carries the same share images".
   */
  public function testShareImages(): void {
    $page = $this->createPage([
      'title' => 'Services',
      'description' => '',
      'components' => [
        ['uuid' => '2c6e91ae-23ac-433d-9bb8-687144464b34', 'component_id' => 'js.canvas_headless_test', 'inputs' => []],
      ],
    ]);
    $page->addTranslation('fr', ['title' => 'Services', 'status' => TRUE, 'path' => ['alias' => '/fr-services']])->save();
    $rows = static fn (array $head): array => array_values(array_filter(
      $head['meta'],
      static fn (array $row): bool => str_starts_with($row['property'] ?? '', 'og:image') || str_starts_with($row['property'] ?? '', 'og:locale') || ($row['name'] ?? '') === 'twitter:card',
    ));
    $head = self::decodeResponse($this->content('/pricing'))['head'];
    // The coupled adapter emits what the resolver gives.
    $coupled = $this->resolver()->resolve(Page::load($page->id()))['head'];
    self::assertSame($rows($coupled), $rows($head));
    $meta = self::meta($head);
    self::assertSame(['en_US', 'fr_FR', 'image/png', '1200', '630', 'Services, Example'], [
      $meta['og:locale'],
      $meta['og:locale:alternate'],
      $meta['og:image:type'],
      $meta['og:image:width'],
      $meta['og:image:height'],
      $meta['og:image:alt'],
    ]);
    // On Drupal's own address, where the card is made.
    self::assertMatchesRegularExpression('#^http://localhost/canvas-metatag/share/en/canvas_page/\d+/[0-9a-f]{16}\.png$#', $meta['og:image']);
    self::assertSame([], ShareRendererSpy::$drawn);
    $card = $this->fetch($meta['og:image']);
    self::assertSame(200, $card->getStatusCode());
    self::assertSame('image/png', $card->headers->get('Content-Type'));
    self::assertSame('Services', ShareRendererSpy::$drawn[0][1]['title']);

    // Fetched at an address visitors' apps can't reach, the images are
    // addressed there too: remembered for the administrators' checks, and
    // forgotten once the frontend uses a public one. Only where trusted host
    // patterns checked the host: elsewhere anyone may send any Host.
    $state = $this->container->get('state');
    $internal = self::meta(self::decodeResponse($this->content('/pricing', drupal: 'http://cms:8080'))['head']);
    self::assertStringStartsWith('http://cms:8080/canvas-metatag/share/', $internal['og:image']);
    self::assertNull($state->get('canvas_metatag.share_host'));
    Request::setTrustedHosts(['^cms$', '^cms\\.example\\.com$', '^localhost$']);
    try {
      $this->content('/pricing', drupal: 'http://cms:8081');
      self::assertSame('http://cms:8081', $state->get('canvas_metatag.share_host'));
      $this->content('/pricing', drupal: 'https://cms.example.com');
      self::assertNull($state->get('canvas_metatag.share_host'));
      // A public host, but http while visitors use https.
      $this->content('/pricing', drupal: 'http://cms.example.com');
      self::assertSame('http://cms.example.com', $state->get('canvas_metatag.share_host'));
      // A production site is not excused by fetching through localhost: the
      // site's public origin decides whether this is a development copy.
      $this->setSetting('canvas_metatag_public_base', 'https://www.example.com');
      $this->content('/pricing', drupal: 'http://localhost:8080');
      self::assertSame('http://localhost:8080', $state->get('canvas_metatag.share_host'));
    }
    finally {
      $this->setSetting('canvas_metatag_public_base', NULL);
      Request::setTrustedHosts([]);
    }
    $state->delete('canvas_metatag.share_host');

    // The owned front page carries the coupled head's site icons.
    $this->container->get('theme_installer')->install(['stark']);
    $this->config('system.theme')->set('default', 'stark')->save();
    $this->config('system.site')->set('page.front', '/pricing')->save();
    $icons = static fn (array $links): array => array_values(array_filter(
      $links,
      static fn (array $link): bool => in_array($link['rel'], ['icon', 'apple-touch-icon'], TRUE),
    ));
    $front = $icons(self::decodeResponse($this->content('/pricing', drupal: 'http://localhost'))['head']['link']);
    self::assertSame(['icon', 'icon', 'apple-touch-icon'], array_column($front, 'rel'));
    self::assertSame($icons($this->resolver()->resolve(Page::load($page->id()))['head']['link']), $front);

    // A preview token: the draft's image is never at a public address.
    $this->disableModules(['page_cache']);
    $draft = Page::load($page->id());
    $draft->set('title', 'Draft services');
    $this->container->get(AutoSaveManager::class)->saveEntity($draft);
    $this->setCurrentAccount($this->tokenAccount(TRUE));
    $image = self::meta(self::decodeResponse($this->content('/pricing'))['head'])['og:image'];
    self::assertStringStartsWith('http://localhost/canvas-metatag/api/share-preview?', $image);
    self::assertStringNotContainsString('/canvas-metatag/share/', $image);
  }

  /**
   * A hand-added value stored before validation never costs the other tags.
   */
  public function testBadCustomValue(): void {
    $this->createPage([
      'canvas_metatag' => Values::encode([
        'robots' => ['noindex' => TRUE],
        'schema' => ['custom' => '[{"@type":"Thing","@id":"#ok","name":"Kept"},{"@type":"Rating","@id":"#r","ratingValue":1e400}]'],
      ]),
      'components' => [
        ['uuid' => '2c6e91ae-23ac-433d-9bb8-687144464b34', 'component_id' => 'js.canvas_headless_test', 'inputs' => []],
      ],
    ]);
    $head = self::decodeResponse($this->content('/pricing'))['head'];
    self::assertSame('Pricing | Example', $head['title']);
    self::assertSame('Plans and prices for Example.', self::meta($head)['description']);
    self::assertStringStartsWith('noindex', self::meta($head)['robots']);
    self::assertSame('canonical', $head['link'][0]['rel']);
    self::assertNotContains('Rating', array_column($head['script'][0]['textContent']['@graph'], '@type'));
    // Only the refused item is left out.
    self::assertContains('Kept', array_column($head['script'][0]['textContent']['@graph'], 'name'));
  }

  /**
   * A frontend no visitor reaches: no addresses in production, per host.
   */
  public function testAddressesOnUnreachableHost(): void {
    $hero = $this->createImage('Pricing hero', ['alt' => 'Pricing table']);
    $page = $this->createPage([
      'image' => $hero->id(),
      'components' => [
        ['uuid' => '2c6e91ae-23ac-433d-9bb8-687144464b34', 'component_id' => 'js.canvas_headless_test', 'inputs' => []],
      ],
    ]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']]);
    $page->save();
    $this->config('canvas_headless.settings')->set('frontends', [['url' => 'http://localhost:3000', 'components' => []]])->save();

    // A development frontend in production: no canonical, og:url, hreflang
    // or script; the title, description and image stay.
    $response = $this->content('/pricing', drupal: 'https://cms.example.com');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Dynamic-Cache'));
    $production = self::decodeResponse($response)['head'];
    self::assertSame([], $production['link']);
    self::assertSame([], $production['script']);
    self::assertArrayNotHasKey('og:url', self::meta($production));
    self::assertSame('Pricing | Example', $production['title']);
    self::assertSame('Plans and prices for Example.', self::meta($production)['description']);
    self::assertStringStartsWith('https://cms.example.com/', self::meta($production)['og:image']);
    self::assertContains('url.site', $response->getCacheableMetadata()->getCacheContexts());

    // A development site: the local frontend is its address.
    $development = self::decodeResponse($this->content('/pricing', drupal: 'https://cms.example.test'))['head'];
    self::assertSame(['rel' => 'canonical', 'href' => 'http://localhost:3000/pricing'], $development['link'][0]);
    self::assertCount(4, $development['link']);
    self::assertSame('http://localhost:3000/pricing', self::meta($development)['og:url']);
    self::assertCount(1, $development['script']);

    // Each Drupal host keeps its own head in the dynamic page cache (Canvas
    // keeps its content API out of the internal page cache).
    $cached = $this->content('/pricing', drupal: 'https://cms.example.com');
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Dynamic-Cache'));
    self::assertSame($production, self::decodeResponse($cached)['head']);
    $cached = $this->content('/pricing', drupal: 'https://cms.example.test');
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Dynamic-Cache'));
    self::assertSame($development, self::decodeResponse($cached)['head']);

    // Drupal on an internal name is production-like, as a private address
    // would be: only a development host keeps a local frontend's addresses.
    $internal = self::decodeResponse($this->content('/pricing', drupal: 'https://cms.internal'))['head'];
    self::assertSame([], $internal['link']);
    self::assertSame([], $internal['script']);

    // Plain http on a public host is reported, never left out.
    $frontend = ['url' => 'http://www.example.com', 'components' => []];
    $this->config('canvas_headless.settings')->set('frontends', [$frontend])->save();
    $plain = self::decodeResponse($this->content('/pricing', drupal: 'https://cms.example.com'))['head'];
    self::assertSame(['rel' => 'canonical', 'href' => 'http://www.example.com/pricing'], $plain['link'][0]);
    self::assertCount(1, $plain['script']);

    // A name under .local, or under a known local development suffix,
    // reaches no visitor.
    foreach (['https://mysite.local', 'https://front.ddev.site'] as $url) {
      $this->config('canvas_headless.settings')->set('frontends', [['url' => $url, 'components' => []]])->save();
      self::assertSame([], self::decodeResponse($this->content('/pricing', drupal: 'https://cms.example.com'))['head']['link'], $url);
    }

    // Canvas refuses a frontend in another spelling of an address (its form
    // and config schema too; stored past them here), so pages use the
    // request's.
    foreach (['http://127.1:3000', 'http://[::ffff:127.0.0.1]:3000'] as $url) {
      $settings = ['frontends' => [['url' => $url, 'components' => []]]] + $this->config('canvas_headless.settings')->get();
      $this->container->get('config.storage')->write('canvas_headless.settings', $settings);
      $this->container->get('config.factory')->reset('canvas_headless.settings');
      Cache::invalidateTags(['config:canvas_headless.settings']);
      $head = self::decodeResponse($this->content('/pricing', drupal: 'https://cms.example.com'))['head'];
      self::assertSame(['rel' => 'canonical', 'href' => 'https://cms.example.com/pricing'], $head['link'][0], $url);
    }

    // The setting takes any spelling of a loopback address, and leaves out
    // the addresses as for localhost. A setting changes with a cache
    // rebuild.
    foreach (['http://127.1:3000', 'http://[::ffff:127.0.0.1]:3000', 'http://0177.0.0.1:3000'] as $base) {
      $this->setSetting('canvas_metatag_public_base', $base);
      foreach (Cache::getBins() as $bin) {
        $bin->deleteAll();
      }
      $head = self::decodeResponse($this->content('/pricing', drupal: 'https://cms.example.com'))['head'];
      self::assertSame([], $head['link'], $base);
      self::assertSame([], $head['script'], $base);
      $head = self::decodeResponse($this->content('/pricing', drupal: 'https://cms.example.test'))['head'];
      self::assertSame(['rel' => 'canonical', 'href' => "$base/pricing"], $head['link'][0], $base);
    }

    // A page under another: no crumbs without an address, the frontend's
    // where it has one.
    $this->createPage(['title' => 'Plans', 'path' => ['alias' => '/pricing/plans']]);
    self::assertSame([], self::decodeResponse($this->content('/pricing/plans', drupal: 'https://cms.example.com'))['breadcrumb']);
    self::assertSame([
      ['name' => 'Home', 'url' => 'http://0177.0.0.1:3000/'],
      ['name' => 'Pricing', 'url' => 'http://0177.0.0.1:3000/pricing'],
    ], self::decodeResponse($this->content('/pricing/plans', drupal: 'https://cms.example.test'))['breadcrumb']);
  }

  /**
   * The front page's head is one head, whatever address asked for it.
   *
   * Front-page "Every consumer gets the same answer"; head-output "A paged
   * listing keeps its page in the canonical", through the content API.
   */
  public function testFrontPage(): void {
    View::create([
      'id' => 'news',
      'label' => 'News',
      'base_table' => 'node_field_data',
      'base_field' => 'nid',
      'display' => [
        'default' => [
          'id' => 'default',
          'display_plugin' => 'default',
          'display_title' => 'Default',
          'position' => 0,
          'display_options' => [
            'access' => ['type' => 'none', 'options' => []],
            'pager' => ['type' => 'mini', 'options' => ['items_per_page' => 10]],
          ],
        ],
        'block_1' => [
          'id' => 'block_1',
          'display_plugin' => 'block',
          'display_title' => 'Paged',
          'position' => 1,
          'display_options' => [],
        ],
      ],
    ])->save();
    $this->generateComponentConfig();
    $home = $this->createPage([
      'title' => 'Home',
      'path' => [],
      'components' => [
        self::placed('cccccccc-0000-4000-8000-000000000001', 'block.views_block.news-block_1', [
          'label' => '',
          'label_display' => '0',
          'views_label' => '',
          'items_per_page' => 10,
        ]),
      ],
    ]);
    $home->addTranslation('fr', ['title' => 'Accueil', 'status' => TRUE])->save();
    PathAlias::create(['path' => '/page/' . $home->id(), 'alias' => '/home', 'langcode' => 'en'])->save();
    PathAlias::create(['path' => '/page/' . $home->id(), 'alias' => '/accueil', 'langcode' => 'fr'])->save();
    $this->config('system.site')->set('page.front', '/home')->save();
    $head = fn (string $path): array => self::decodeResponse($this->content($path))['head'];

    $root = $head('/');
    self::assertSame($root, $head('/home'));
    self::assertSame(self::FRONTEND . '/', $root['link'][0]['href']);
    // The setting misses the French translation: its own address, never /fr.
    self::assertSame(self::FRONTEND . '/fr/accueil', $head('/fr/accueil')['link'][0]['href']);
    // The listing's page, normalised, and nothing else of the query.
    self::assertSame(self::FRONTEND . '/?page=2', $head('/?page=2&utm_source=x')['link'][0]['href']);
    self::assertSame(self::FRONTEND . '/', $head('/?page=0')['link'][0]['href']);

    // Without a description of its own, the site's describes the front
    // page, and no other (head-output "The front page falls back to the
    // site's description").
    $this->createPage(['title' => 'About', 'description' => '', 'path' => ['alias' => '/about']]);
    Page::load($home->id())->set('description', '')->save();
    $described = static fn (array $head): array => array_column(array_filter($head['meta'], static fn (array $row): bool => isset($row['name'])), 'content', 'name');
    $this->config('system.site')->set('slogan', 'Human expertise for AI-made work')->save();
    self::assertArrayNotHasKey('description', $described($head('/')));
    $this->config('canvas_metatag.site')->set('identity.description', 'Human expertise that amplifies what your AI agents can do.')->save();
    self::assertSame('Human expertise that amplifies what your AI agents can do.', $described($head('/'))['description'] ?? NULL);
    self::assertArrayNotHasKey('description', $described($head('/about')));
  }

  /**
   * A published page: our head on the frontend base, cached, invalidated.
   */
  public function testPublishedPage(): void {
    $hero = $this->createImage('Pricing hero', ['alt' => 'Pricing table']);
    $page = $this->createPage([
      'image' => $hero->id(),
      'canvas_metatag' => Values::encode(['canonical' => '/plans', 'schema' => ['type' => 'Article']]),
      'components' => [
        ['uuid' => '2c6e91ae-23ac-433d-9bb8-687144464b34', 'component_id' => 'js.canvas_headless_test', 'inputs' => []],
      ],
    ]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']]);
    $page->save();

    $response = $this->content('/pricing');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Dynamic-Cache'));
    $data = self::decodeResponse($response);
    // The page's breadcrumb trail follows the head: none for a top-level
    // page.
    self::assertSame(['content', 'head', 'breadcrumb', 'route', 'context'], array_keys($data));
    self::assertSame([], $data['breadcrumb']);
    $head = $data['head'];
    // Exactly what the resolver says, and only the four keys of the API.
    $expected = $this->resolver()->resolve(Page::load($page->id()))['head'];
    self::assertSame(json_decode((string) json_encode($expected), TRUE), $head);
    self::assertSame(['title', 'meta', 'link', 'script'], array_keys($head));
    self::assertSame('Pricing | Example', $head['title']);
    self::assertSame('Plans and prices for Example.', self::meta($head)['description']);
    self::assertSame(self::PUBLISHED, self::meta($head)['article:published_time']);
    // The canonical, og:url, hreflang and every @id are on the frontend;
    // the image stays on the Drupal origin, where the files are.
    self::assertSame([
      ['rel' => 'canonical', 'href' => self::FRONTEND . '/plans'],
      ['rel' => 'alternate', 'hreflang' => 'en', 'href' => self::FRONTEND . '/pricing'],
      ['rel' => 'alternate', 'hreflang' => 'fr', 'href' => self::FRONTEND . '/fr/tarifs'],
      ['rel' => 'alternate', 'hreflang' => 'x-default', 'href' => self::FRONTEND . '/pricing'],
    ], $head['link']);
    self::assertSame(self::FRONTEND . '/plans', self::meta($head)['og:url']);
    // The page's own image, as its share version made by Drupal.
    self::assertMatchesRegularExpression('#^http://localhost/canvas-metatag/share/en/canvas_page/\d+/[0-9a-f]{16}\.jpg$#', self::meta($head)['og:image']);
    // The script is the graph as an object, never a string of HTML.
    self::assertSame(['type', 'textContent'], array_keys($head['script'][0]));
    self::assertSame('https://schema.org', $head['script'][0]['textContent']['@context']);
    $ids = array_column($head['script'][0]['textContent']['@graph'], '@id');
    self::assertSame([
      self::FRONTEND . '/#identity',
      self::FRONTEND . '/#website',
      self::FRONTEND . '/pricing#webpage',
      self::FRONTEND . '/pricing#primaryimage',
      self::FRONTEND . '/pricing#primary',
    ], $ids);
    self::assertInstanceOf(CacheableJsonResponse::class, $response);
    foreach ([
      'config:canvas_metatag.site',
      'config:canvas_headless.settings',
      'config:user.role.anonymous',
      'media:' . $hero->id(),
    ] as $tag) {
      self::assertContains($tag, $response->getCacheableMetadata()->getCacheTags());
    }
    self::assertNotContains(AutoSaveManager::CACHE_TAG, $response->getCacheableMetadata()->getCacheTags());

    // The second request is served from the dynamic page cache with our
    // head, and a dependency of ours invalidates it.
    $cached = $this->content('/pricing');
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Dynamic-Cache'));
    self::assertSame($response->getContent(), $cached->getContent());
    $this->config('canvas_metatag.site')->set('identity.name', 'Example Ltd')->save();
    $response = $this->content('/pricing');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Dynamic-Cache'));
    self::assertSame('Pricing | Example Ltd', self::decodeResponse($response)['head']['title']);
    // The translation Canvas rendered.
    $french = self::decodeResponse($this->content('/fr/tarifs'))['head'];
    self::assertSame('Tarifs | Example Ltd', $french['title']);
    self::assertSame(self::FRONTEND . '/fr/tarifs', $french['link'][0]['href']);

    // The Drupal-origin copy of the page declares the frontend copy
    // canonical.
    $html = (string) $this->request(Request::create('/pricing'))->getContent();
    self::assertSame(1, substr_count($html, 'rel="canonical"'));
    self::assertStringContainsString('<link rel="canonical" href="' . self::FRONTEND . '/plans" />', $html);

    // A resolver that throws costs the head of ours, never the page: the
    // answer is Canvas's own, and the failure is logged. An invalid site
    // timezone, forced past validation, is what makes it throw here.
    $with = (string) $response->getContent();
    self::assertSame([], $this->errors());
    $GLOBALS['config']['system.date']['timezone']['default'] = 'Nowhere/Land';
    $this->container->get('config.factory')->clearStaticCache();
    Cache::invalidateTags(['canvas_page:' . $page->id()]);
    $response = $this->content('/pricing');
    self::assertSame('UNCACHEABLE (poor cacheability)', $response->headers->get('X-Drupal-Dynamic-Cache'));
    $without = (string) $response->getContent();
    self::assertSame(['title' => 'Pricing'], self::decodeResponse($response)['head']);
    self::assertCount(1, $this->errors());
    self::assertStringStartsWith('canvas_metatag: ', $this->errors()[0]);
    unset($GLOBALS['config']['system.date']);
    $this->container->get('config.factory')->clearStaticCache();

    // Everything but `head` and the `breadcrumb` after it is byte for byte
    // what Canvas answers without us, including the `{}` of a component
    // without props.
    self::assertStringNotContainsString('"breadcrumb":', $without);
    $before = static fn (string $json): string => (string) strstr($json, ',"head":', TRUE);
    $after = static fn (string $json): string => substr($json, (int) strrpos($json, ',"route":'));
    self::assertNotSame('', $before($without));
    self::assertSame($before($without), $before($with));
    self::assertSame($after($without), $after($with));
    // This Canvas version gives every component a `canvasUuid` prop, so a
    // component without props no longer renders as `{}`. The identity above
    // is what keeps an empty object an object: the adapter decodes the
    // response to objects, never to arrays.
    self::assertStringContainsString('"props":{"canvasUuid":"2c6e91ae-23ac-433d-9bb8-687144464b34"}', $before($with));
  }

  /**
   * A head that fails is not cached, and counts; the next one is ours again.
   *
   * Headless-head "A failure keeps Canvas's head"; design D1, D5, D8. Canvas
   * keeps every content API response out of the internal page cache, so the
   * caches that would keep it are the dynamic page cache and, through
   * Cache-Control, browsers and proxies.
   */
  public function testFailureIsNotCached(): void {
    $this->config('system.performance')->set('cache.page.max_age', 3600)->save();
    $page = $this->createPage();
    // An invalid site timezone, forced past validation, makes the resolver
    // throw.
    $GLOBALS['config']['system.date']['timezone']['default'] = 'Nowhere/Land';
    $this->container->get('config.factory')->clearStaticCache();
    foreach ([1, 2] as $visit) {
      $before = count($this->errors());
      $response = $this->content('/pricing');
      self::assertSame('UNCACHEABLE (request policy)', $response->headers->get('X-Drupal-Cache'), (string) $visit);
      self::assertSame('UNCACHEABLE (poor cacheability)', $response->headers->get('X-Drupal-Dynamic-Cache'), (string) $visit);
      self::assertSame('must-revalidate, no-cache, private', $response->headers->get('Cache-Control'), (string) $visit);
      self::assertSame(['title' => 'Pricing'], self::decodeResponse($response)['head']);
      self::assertCount($before + 1, $this->errors(), (string) $visit);
    }

    // The cause goes away, and no cache is cleared. The two requests counted
    // one page, named by its label (headless-head "The failure MUST count").
    unset($GLOBALS['config']['system.date']);
    $this->container->get('config.factory')->clearStaticCache();
    $row = \Drupal::service(HeadFailures::class)->requirements()['canvas_metatag_head_failures'];
    self::assertSame('Missing on 1 page', (string) $row['value']);
    self::assertStringContainsString('"Pricing"', (string) $row['description']);
    $response = $this->content('/pricing');
    self::assertSame('Pricing | Example', self::decodeResponse($response)['head']['title']);
    self::assertSame('MISS', $response->headers->get('X-Drupal-Dynamic-Cache'));
    $cached = $this->content('/pricing');
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Dynamic-Cache'));
    self::assertStringContainsString('max-age=3600', (string) $cached->headers->get('Cache-Control'));

    // The request the adapter handles is the requested page's, not the
    // content API's (design D5).
    \Drupal::state()->set('canvas_metatag_head_test', ['throw' => 'canvas_page:' . $page->id()]);
    Cache::invalidateTags(['canvas_page:' . $page->id()]);
    self::assertSame(['title' => 'Pricing'], self::decodeResponse($this->content('/pricing'))['head']);
    self::assertSame('/pricing', \Drupal::state()->get('canvas_metatag_head_test_path'));
  }

  /**
   * With Metatag installed, a failing head still keeps Canvas's own head.
   *
   * Headless-head "A failure keeps Canvas's head": the content API request
   * routes to the page's canonical route, but the coupled adapter leaves it
   * to the decorator, so the failure is logged once and Metatag stays
   * silenced (design D3).
   */
  public function testFailureWithMetatag(): void {
    if (!$this->container->get('extension.list.module')->exists('metatag')) {
      self::markTestSkipped('The metatag module is not in the codebase.');
    }
    $this->disableModules(['page_cache']);
    $page = $this->createPage();
    $this->container->get(ModuleInstallerInterface::class)->install(['metatag', 'metatag_open_graph']);
    // The install rebuilt the container, and its logger factory.
    $this->container->get('logger.factory')->addLogger($this->log);
    $defaults = MetatagDefaults::load('global');
    self::assertInstanceOf(MetatagDefaults::class, $defaults);
    $defaults->set('tags', ['og_title' => 'Metatag share title'] + $defaults->get('tags'))->save();
    drupal_static_reset();
    \Drupal::state()->set('canvas_metatag_head_test', ['throw' => 'canvas_page:' . $page->id()]);
    $response = $this->content('/pricing');
    self::assertSame(['title' => 'Pricing'], self::decodeResponse($response)['head']);
    self::assertCount(1, $this->errors());
    self::assertStringStartsWith('canvas_metatag: ', $this->errors()[0]);
  }

  /**
   * Drafts are read for a preview token, and for nothing else.
   */
  public function testDrafts(): void {
    // A real preview request carries a bearer token, which keeps it out of
    // the page cache. Here the account is set directly, so that cache goes.
    $this->disableModules(['page_cache']);
    $auto_save = $this->container->get(AutoSaveManager::class);
    $page = $this->createPage();
    $draft = clone $page;
    $draft->set('title', 'Draft title')->set('canvas_metatag', '{"robots":{"noindex":true},"title":{"text":"Draft words"}}');
    $auto_save->saveEntity($draft);

    $this->createField('field_byline', 'string', 'Byline');
    $template = $this->createTemplate(TRUE, ['title_end' => ['text' => 'Blog']]);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Hello',
      'uid' => $this->author->id(),
      'field_byline' => 'Grace Hopper',
    ]);
    $node->save();
    $template_draft = clone $template;
    $template_draft->setThirdPartySetting('canvas_metatag', 'values', [
      'title' => [
        'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_byline␞␟value', 'sourceType' => 'entity-field'],
      ],
    ]);
    $auto_save->saveEntity($template_draft);
    $node_path = '/node/' . $node->id();

    // An anonymous request and a token without the preview scope get what
    // is published.
    foreach ([new AnonymousUserSession(), $this->tokenAccount(FALSE)] as $account) {
      $this->setCurrentAccount($account);
      $head = self::decodeResponse($this->content('/pricing'))['head'];
      self::assertSame('Pricing | Example', $head['title']);
      self::assertSame('max-image-preview:large', self::meta($head)['robots']);
      self::assertSame('Hello | Blog', self::decodeResponse($this->content($node_path))['head']['title']);
    }

    // A preview token gets the page draft and the template draft.
    $this->setCurrentAccount($this->tokenAccount(TRUE));
    $response = $this->content('/pricing');
    $head = self::decodeResponse($response)['head'];
    self::assertSame('Draft words | Example', $head['title']);
    self::assertSame('noindex, max-image-preview:large', self::meta($head)['robots']);
    self::assertSame(['title', 'meta', 'link', 'script'], array_keys($head));
    self::assertSame(self::FRONTEND . '/pricing', $head['link'][0]['href']);
    self::assertInstanceOf(CacheableJsonResponse::class, $response);
    self::assertContains(AutoSaveManager::CACHE_TAG, $response->getCacheableMetadata()->getCacheTags());
    self::assertSame('Grace Hopper | Example', self::decodeResponse($this->content($node_path))['head']['title']);
    // The head is the full view's: a preview of another view mode keeps
    // Canvas's own.
    $view_mode = CanvasContentApiRequest::PREVIEW_VIEW_MODE_QUERY;
    self::assertSame('Grace Hopper | Example', self::decodeResponse($this->content($node_path, [$view_mode => 'full']))['head']['title']);
    self::assertSame(['title' => 'Hello'], self::decodeResponse($this->content($node_path, [$view_mode => 'teaser']))['head']);
    // Unless the frontend asks for the published state.
    $exclude = [CanvasContentApiRequest::EXCLUDE_AUTO_SAVE_QUERY => 'true'];
    self::assertSame('Pricing | Example', self::decodeResponse($this->content('/pricing', $exclude))['head']['title']);
    self::assertSame('Hello | Blog', self::decodeResponse($this->content($node_path, $exclude))['head']['title']);

    // A template that was never published renders only in a preview, and
    // only there is the head ours.
    $template->setStatus(FALSE)->save();
    $unpublished = clone $template;
    $unpublished->setThirdPartySetting('canvas_metatag', 'values', ['title_end' => ['text' => 'Never published']]);
    $auto_save->saveEntity($unpublished);
    self::assertSame('Hello | Never published', self::decodeResponse($this->content($node_path))['head']['title']);
    $this->setCurrentAccount(new AnonymousUserSession());
    self::assertSame(['title' => 'Hello'], self::decodeResponse($this->content($node_path))['head']);
    ContentTemplate::load('node.article.full')?->setStatus(TRUE)->save();

    // An anonymous request never reads a draft, even when the route option
    // that selects drafts is forced on.
    $this->container->get('event_dispatcher')->addListener(KernelEvents::CONTROLLER, static function (ControllerEvent $event): void {
      $route = $event->getRequest()->attributes->get('_route_object');
      if ($route instanceof Route) {
        $route->setOption('_canvas_use_template_draft', TRUE);
      }
    }, 1000);
    // Nothing may come from a cache of the requests above.
    Cache::invalidateTags(['canvas_page:' . $page->id(), 'node:' . $node->id()]);
    self::assertSame('Pricing | Example', self::decodeResponse($this->content('/pricing'))['head']['title']);
    self::assertSame('Hello | Blog', self::decodeResponse($this->content($node_path))['head']['title']);
    self::assertSame([], $this->errors());
  }

  /**
   * A composed title: the content API's is the coupled head's.
   */
  public function testComposedTitle(): void {
    $this->createField('field_byline', 'string', 'Byline');
    $byline = ['expression' => 'ℹ︎␜entity:node:article␝field_byline␞␟value', 'sourceType' => 'entity-field'];
    $this->createTemplate(TRUE, [
      'title' => [
        'parts' => [['fact' => 'title'], ['text' => ' by '], ['source' => $byline]],
      ],
    ]);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Hello',
      'uid' => $this->author->id(),
      'field_byline' => 'Grace & Ada',
      'status' => 1,
    ]);
    $node->save();
    $head = self::decodeResponse($this->content('/node/' . $node->id()))['head'];
    self::assertSame('Hello by Grace & Ada | Example', $head['title']);
    self::assertSame($this->resolver()->resolve(Node::load($node->id()))['head']['title'], $head['title']);
    // An item without the field leaves out the words that go with it.
    $node->set('field_byline', NULL)->save();
    self::assertSame('Hello | Example', self::decodeResponse($this->content('/node/' . $node->id()))['head']['title']);
  }

  /**
   * The new rows reach the content API's head as plain rows.
   *
   * Verification codes, AI use, other tags and a stop date, in the coupled
   * order; a draft's row only its preview.
   *
   * Headless-head "Added tags reach the headless head as plain rows";
   * head-output "Verification codes are on every owned page".
   */
  public function testVerification(): void {
    $this->disableModules(['page_cache']);
    $this->config('canvas_metatag.site')
      ->set('identity.verification', [['name' => self::verificationName(), 'code' => 'abc123']])
      ->set('values', [
        'robots' => ['max_image_preview' => 'large', 'ai_training' => 'deny'],
        'tags' => [
          ['element' => 'meta', 'attr' => 'name', 'key' => 'dcterms.rights', 'value' => ['text' => '© Example Co']],
          [
            'element' => 'link',
            'attr' => 'rel',
            'key' => 'alternate',
            'type' => 'application/rss+xml',
            'value' => ['text' => '/journal/feed.xml'],
          ],
        ],
      ])
      ->save();
    $page = $this->createPage(['canvas_metatag' => json_encode(['expires' => ['text' => '2027-03-12']])]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']])->save();
    $head = self::decodeResponse($this->content('/pricing'))['head'];
    self::assertSame(['title', 'meta', 'link', 'script'], array_keys($head));
    self::assertSame([
      ['name' => self::verificationName(), 'content' => 'abc123'],
      ['name' => 'dcterms.rights', 'content' => '© Example Co'],
    ], array_slice($head['meta'], -2));
    self::assertContains(['name' => self::aiUseCrawler(), 'content' => 'ai-training:disallow'], $head['meta']);
    self::assertStringEndsWith('unavailable_after:2027-03-12T23:59:59+02:00', self::meta($head)['robots']);
    // After the hreflang links, on the frontend's base.
    self::assertSame(['canonical', 'alternate', 'alternate', 'alternate', 'alternate'], array_column($head['link'], 'rel'));
    self::assertSame([
      'rel' => 'alternate',
      'type' => 'application/rss+xml',
      'href' => self::FRONTEND . '/journal/feed.xml',
    ], end($head['link']));
    // The same rows the coupled head is built from.
    self::assertSame($this->resolver()->resolve(Page::load($page->id()))['head']['meta'], $head['meta']);

    // A draft's row: in its preview only.
    $draft = clone Page::load($page->id());
    $draft->set('canvas_metatag', json_encode([
      'tags' => [['element' => 'meta', 'attr' => 'name', 'key' => 'rating', 'value' => ['text' => 'general']]],
    ]));
    $this->container->get(AutoSaveManager::class)->saveEntity($draft);
    self::assertArrayNotHasKey('rating', self::meta(self::decodeResponse($this->content('/pricing'))['head']));
    $this->setCurrentAccount($this->tokenAccount(TRUE));
    self::assertSame('general', self::meta(self::decodeResponse($this->content('/pricing'))['head'])['rating']);
  }

  /**
   * A module's rows reach `head` too.
   *
   * Head-output "A module adds a manifest link": the content API gives the
   * head resolve() builds.
   */
  public function testAddedRows(): void {
    $this->disableModules(['page_cache']);
    $manifest = ['rel' => 'manifest', 'href' => 'https://example.com/manifest.webmanifest'];
    \Drupal::state()->set('canvas_metatag_head_test', ['link' => [$manifest]]);
    $this->createPage();
    $head = self::decodeResponse($this->content('/pricing'))['head'];
    self::assertSame($manifest, end($head['link']));
  }

  /**
   * The Metatag module's tags reach `head` as plain rows, next to a module's.
   *
   * Headless-head "Metatag installed".
   */
  public function testMetatagRows(): void {
    if (!$this->container->get('extension.list.module')->exists('metatag')) {
      self::markTestSkipped('The metatag module is not in the codebase.');
    }
    $this->disableModules(['page_cache']);
    $manifest = ['rel' => 'manifest', 'href' => 'https://example.com/manifest.webmanifest'];
    \Drupal::state()->set('canvas_metatag_head_test', ['link' => [$manifest]]);
    $this->createPage();
    $this->container->get(ModuleInstallerInterface::class)->install(['metatag', 'metatag_mobile', 'metatag_open_graph']);
    $defaults = MetatagDefaults::load('global');
    self::assertInstanceOf(MetatagDefaults::class, $defaults);
    $defaults->set('tags', [
      'theme_color' => '#0F8A7E',
      'og_title' => 'Metatag share title',
      'og_image' => 'https://metatag.example.com/og.png',
    ] + $defaults->get('tags'))->save();
    drupal_static_reset();
    $head = self::decodeResponse($this->content('/pricing'))['head'];
    self::assertSame(['#0F8A7E'], array_column(array_filter($head['meta'], static fn (array $row): bool => ($row['name'] ?? '') === 'theme-color'), 'content'));
    $text = (string) json_encode($head);
    self::assertStringNotContainsString('Metatag share title', $text);
    self::assertStringNotContainsString('metatag.example.com', $text);
    self::assertSame($manifest, end($head['link']));
  }

  /**
   * The content API carries the page's trail, in its graph and as crumbs.
   */
  public function testBreadcrumb(): void {
    // No breadcrumb placed: the frontend draws its own.
    $this->createPage(['title' => 'Shop', 'path' => ['alias' => '/shop']]);
    $page = $this->createPage(['title' => 'Lamps', 'path' => ['alias' => '/shop/lamps']]);
    $data = self::decodeResponse($this->content('/shop/lamps'));
    $head = $data['head'];
    // The same trail as the coupled page, on the frontend.
    $expected = $this->resolver()->resolve(Page::load($page->id()))['head'];
    self::assertSame(json_decode((string) json_encode($expected), TRUE), $head);
    $list = self::graph($head)['breadcrumb'];
    self::assertSame([
      '@type' => 'BreadcrumbList',
      '@id' => self::FRONTEND . '/shop/lamps#breadcrumb',
      'itemListElement' => [
        ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => self::FRONTEND . '/'],
        ['@type' => 'ListItem', 'position' => 2, 'name' => 'Shop', 'item' => self::FRONTEND . '/shop'],
      ],
    ], $list);
    // Its crumbs, for the frontend to draw: the same names and addresses.
    self::assertSame([
      ['name' => 'Home', 'url' => self::FRONTEND . '/'],
      ['name' => 'Shop', 'url' => self::FRONTEND . '/shop'],
    ], $data['breadcrumb']);
    self::assertSame(array_map(static fn (array $item): array => ['name' => $item['name'], 'url' => $item['item']], $list['itemListElement']), $data['breadcrumb']);
    // A top-level page has none.
    self::assertSame([], self::decodeResponse($this->content('/shop'))['breadcrumb']);
    // A route that keeps Canvas's head gets no member.
    self::assertArrayNotHasKey('breadcrumb', self::decodeResponse($this->content('/user/login')));
  }

  /**
   * A last crumb without an address reaches the frontend as null.
   */
  public function testLastCrumb(): void {
    $this->createPage(['title' => 'Oak desk lamp', 'path' => ['alias' => '/shop/oak']]);
    // A contributed builder that does not link the page itself.
    $builder = $this->createMock(ChainBreadcrumbBuilderInterface::class);
    $builder->method('build')->willReturn((new Breadcrumb())->setLinks([
      Link::createFromRoute('Home', '<front>'),
      Link::createFromRoute('Oak desk lamp', '<none>'),
    ]));
    $this->container->set('breadcrumb', $builder);
    $this->container->set(Resolver::class, NULL);
    $this->container->set(CanvasContentController::class, NULL);
    $data = self::decodeResponse($this->content('/shop/oak'));
    self::assertSame([
      ['name' => 'Home', 'url' => self::FRONTEND . '/'],
      ['name' => 'Oak desk lamp', 'url' => NULL],
    ], $data['breadcrumb']);
    self::assertSame([
      ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => self::FRONTEND . '/'],
      ['@type' => 'ListItem', 'position' => 2, 'name' => 'Oak desk lamp'],
    ], self::graph($data['head'])['breadcrumb']['itemListElement']);
  }

  /**
   * Everything that is not a canonical route of an owned entity is Canvas's.
   */
  public function testOtherRoutesAreUntouched(): void {
    $this->createTemplate(TRUE, ['title_end' => ['text' => 'Blog']]);
    $node = Node::create(['type' => 'article', 'title' => 'Hello', 'uid' => $this->author->id()]);
    $node->save();
    $page = $this->createPage();
    $other = $this->createPage(['title' => 'Other', 'path' => ['alias' => '/other']]);

    // A route without an entity, and an error.
    $login = self::decodeResponse($this->content('/user/login'));
    self::assertSame(['title' => 'Log in'], $login['head']);
    $response = $this->content('/no-such-page', status: 404);
    self::assertStringNotContainsString('og:site_name', (string) $response->getContent());

    // Entity preview, revision and latest-version routes carry an unsaved or
    // a non-default entity. Called the way the router calls the controller.
    $controller = $this->container->get(CanvasContentController::class);
    self::assertInstanceOf(HeadlessContentController::class, $controller);
    $request = Request::create('/canvas/content-api');
    $request->attributes->set(CanvasContentApiRequest::REQUESTED_URI_ATTRIBUTE, '/requested');
    $this->container->get(RequestStack::class)->push($request);
    $call = static function (RouteMatch $match) use ($controller, $request): array {
      return self::decodeResponse($controller->get($request, $match));
    };
    $match = static function (string $route_name, string $path, array $parameters): RouteMatch {
      $raw = array_map(static fn (mixed $value): string => $value instanceof EntityInterface ? (string) $value->id() : (string) $value, $parameters);
      return new RouteMatch($route_name, new Route($path), $parameters, $raw);
    };
    $unsaved = Node::create(['type' => 'article', 'title' => 'Not saved yet', 'uid' => $this->author->id()]);
    $unsaved->in_preview = TRUE;
    $routes = [
      'entity.node.preview' => [
        '/node/preview/{node_preview}/{view_mode_id}',
        ['node_preview' => $unsaved, 'view_mode_id' => 'full'],
        'Not saved yet',
      ],
      'entity.node.revision' => [
        '/node/{node}/revisions/{node_revision}/view',
        ['node' => $node, 'node_revision' => $node],
        'Hello',
      ],
      'entity.node.latest_version' => ['/node/{node}/latest', ['node' => $node], 'Hello'],
    ];
    foreach ($routes as $route_name => [$path, $parameters, $title]) {
      self::assertSame(['title' => $title], $call($match($route_name, $path, $parameters))['head'], $route_name);
    }
    // The same call on the canonical route is ours.
    self::assertSame('Hello | Blog', $call($match('entity.node.canonical', '/node/{node}', ['node' => $node]))['head']['title']);
    $canonical = $match('entity.canvas_page.canonical', '/page/{canvas_page}', ['canvas_page' => $page]);
    self::assertSame('Pricing | Example', $call($canonical)['head']['title']);

    // When the entity Canvas rendered is not the one the route names, the
    // head stays Canvas's. This route match names another page from its
    // second read on: the first read is the inner controller's.
    $changing = new class($canonical->getRouteName(), $canonical->getRouteObject(), ['canvas_page' => $page], ['canvas_page' => (string) $page->id()]) extends RouteMatch {

      /**
       * What every read after the first one answers with.
       *
       * @var array<string, mixed>
       */
      public array $later = [];

      /**
       * {@inheritdoc}
       */
      public function getParameters() {
        $parameters = parent::getParameters();
        $this->parameters = new ParameterBag($this->later);
        return $parameters;
      }

    };
    $changing->later = ['canvas_page' => $other];
    $data = $call($changing);
    self::assertSame(['title' => 'Pricing'], $data['head']);
    self::assertSame((string) $page->id(), $data['route']['entity']['id']);
    $this->container->get(RequestStack::class)->pop();
    self::assertSame([], $this->errors());

    // The status report is silent while canvas_headless resolves our
    // controller, and says so the moment it does not.
    $requirements = static fn (): array => \Drupal::moduleHandler()->invoke('canvas_metatag', 'runtime_requirements');
    self::assertArrayNotHasKey('canvas_metatag_headless', $requirements());
    $this->container->set(CanvasContentController::class, new \stdClass());
    self::assertSame(RequirementSeverity::Error, $requirements()['canvas_metatag_headless']['severity'] ?? NULL);
  }

  /**
   * What was logged as an error of ours or of PHP.
   *
   * @return list<string>
   *   The records, as "channel: message".
   */
  private function errors(): array {
    return array_values(array_filter($this->log->records, static fn (string $record): bool => (bool) preg_match('/^(canvas_metatag|php): /', $record)));
  }

  /**
   * Requests the content API for a path of the site.
   *
   * @param string $path
   *   The site-relative path the frontend routes.
   * @param array<string, string> $query
   *   Further query parameters of the content API.
   * @param int $status
   *   The expected status.
   * @param string $drupal
   *   The scheme and host Drupal is reached at, if not the test's own.
   */
  private function content(string $path, array $query = [], int $status = 200, string $drupal = ''): Response {
    try {
      $response = $this->request(Request::create($drupal . '/canvas/content-api?' . http_build_query(['requestUri' => $path] + $query)));
      // A preview on a multilingual site is first sent to its language.
      if ($response instanceof PreviewLanguageRedirectResponse) {
        $response = $this->request(Request::create($response->getTargetUrl()));
      }
    }
    catch (HttpExceptionInterface $e) {
      self::assertSame($status, $e->getStatusCode(), $path . ': ' . $e->getMessage());
      return new Response('', $e->getStatusCode());
    }
    self::assertSame($status, $response->getStatusCode(), $path);
    return $response;
  }

  /**
   * Creates a user-bound OAuth account, optionally with the preview scope.
   */
  private function tokenAccount(bool $preview): TokenAuthUser {
    // A token's permissions are those of its scopes. Without the preview
    // scope, the token of a frontend that reads published content.
    if (!$preview && Oauth2Scope::load('content') === NULL) {
      Oauth2Scope::create([
        'id' => 'content',
        'name' => 'content',
        'description' => 'Reads published content.',
        'grant_types' => ['client_credentials' => ['status' => TRUE, 'description' => '']],
        'umbrella' => FALSE,
        'granularity_id' => 'permission',
        'granularity_configuration' => ['permission' => 'access content'],
      ])->save();
    }
    $token = Oauth2Token::create([
      'bundle' => 'access_token',
      'auth_user_id' => $this->editor->id(),
      'client' => $this->consumer->id(),
      'scopes' => [['scope_id' => $preview ? PreviewAssertionGrant::SCOPE : 'content']],
      'value' => $this->randomMachineName(),
    ]);
    return new TokenAuthUser(
      $this->container->get(PermissionCheckerInterface::class),
      $token,
      $this->container->get(HttpMessageFactoryInterface::class),
      $this->container->get(RequestStack::class),
    );
  }

  /**
   * Sets the account that content rendering and access checks run for.
   */
  private function setCurrentAccount(AccountInterface $account): void {
    $this->container->get(AccountProxyInterface::class)->setAccount($account);
  }

}
