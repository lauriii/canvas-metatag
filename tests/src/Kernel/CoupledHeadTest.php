<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas\Entity\Page;
use Drupal\canvas_metatag\HeadFailures;
use Drupal\canvas_metatag\Hook\CanvasMetatagHooks;
use Drupal\canvas_metatag\Resolver;
use Drupal\canvas_metatag\Values;
use Drupal\Core\Cache\Cache;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\Extension\ModuleInstallerInterface;
use Drupal\language\Entity\ConfigurableLanguage;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\content_translation\Traits\ContentTranslationTestTrait;
use Drupal\user\Entity\Role;
use Drupal\views\Entity\View;
use Masterminds\HTML5;
use Drupal\Tests\canvas_metatag\Traits\PolicyNamesTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Psr\Log\AbstractLogger;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

// cspell:ignore Tarifs tarifs rels
/**
 * Tests the head of the HTML an anonymous visitor gets, with both page caches.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(CanvasMetatagHooks::class)]
#[CoversClass(Resolver::class)]
#[Group('canvas_metatag')]
final class CoupledHeadTest extends CanvasKernelTestBase {

  use PolicyNamesTrait;
  use ContentTranslationTestTrait;
  use GenerateComponentConfigTrait;
  use RequestTrait;
  use SeoFixtureTrait;
  use ShareTestTrait;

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
    'page_cache',
    'dynamic_page_cache',
    'canvas_metatag',
    // Adds the rows its state names (testRepeatedRows()); nothing otherwise.
    'canvas_metatag_head_test',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->setUpSite();
    $this->installSchema('user', ['users_data']);
    $this->installConfig(['language', 'views']);
    ConfigurableLanguage::createFromLangcode('fr')->save();
    $this->enableContentTranslation(Page::ENTITY_TYPE_ID, Page::ENTITY_TYPE_ID);
    // The language path processor exists only on a multilingual site.
    $this->container->get('kernel')->rebuildContainer();
    $this->generateComponentConfig();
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
   * The share rows of a page with a photo and of one without, in order.
   *
   * Head-output "The head has fixed rows in a fixed order".
   */
  public function testShareRows(): void {
    $photo = $this->createImage('Lakeside photo', ['width' => 1600, 'height' => 900, 'alt' => 'The lake at dusk']);
    $page = $this->createPage(['image' => $photo->id()]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']])->save();
    $head = self::readHead($this->get('/pricing'));
    $url = $this->resolver()->shareUrl(Page::load($page->id()), new CacheableMetadata());
    self::assertSame([
      ['name' => 'description', 'content' => 'Plans and prices for Example.'],
      ['name' => 'robots', 'content' => 'max-image-preview:large'],
      ['property' => 'og:type', 'content' => 'website'],
      ['property' => 'og:site_name', 'content' => 'Example'],
      ['property' => 'og:locale', 'content' => 'en_US'],
      ['property' => 'og:locale:alternate', 'content' => 'fr_FR'],
      ['property' => 'og:title', 'content' => 'Pricing'],
      ['property' => 'og:description', 'content' => 'Plans and prices for Example.'],
      ['property' => 'og:url', 'content' => 'http://localhost/pricing'],
      ['property' => 'og:image', 'content' => $url],
      ['property' => 'og:image:type', 'content' => 'image/jpeg'],
      ['property' => 'og:image:width', 'content' => '1200'],
      ['property' => 'og:image:height', 'content' => '630'],
      ['property' => 'og:image:alt', 'content' => 'The lake at dusk'],
      ['name' => 'twitter:card', 'content' => 'summary_large_image'],
    ], $head['meta']);
    self::assertMatchesRegularExpression('#^http://localhost/canvas-metatag/share/en/canvas_page/\d+/[0-9a-f]{16}\.jpg$#', self::meta($head)['og:image']);

    // A fresh install's page without an image: the card's rows.
    $this->createPage(['title' => 'Services', 'description' => '', 'path' => ['alias' => '/services']]);
    $meta = self::meta(self::readHead($this->get('/services')));
    self::assertSame([
      'robots',
      'og:type',
      'og:site_name',
      'og:locale',
      'og:title',
      'og:url',
      'og:image',
      'og:image:type',
      'og:image:width',
      'og:image:height',
      'og:image:alt',
      'twitter:card',
    ], array_keys($meta));
    self::assertSame(['image/png', '1200', '630', 'Services, Example', 'summary_large_image'], [
      $meta['og:image:type'],
      $meta['og:image:width'],
      $meta['og:image:height'],
      $meta['og:image:alt'],
      $meta['twitter:card'],
    ]);
  }

  /**
   * Sharing inputs invalidate a cached page; delivery draws nothing.
   *
   * Head-output "Sharing inputs invalidate the head"; design D15.
   */
  public function testShareCacheability(): void {
    // Public files on disk: a theme logo is read by its real path.
    $public = sys_get_temp_dir() . '/canvas-metatag-public-' . bin2hex(random_bytes(4));
    mkdir($public);
    $this->setSetting('file_public_path', $public);
    $this->container->get('theme_installer')->install(['stark', 'olivero']);
    $this->config('system.theme')->set('default', 'stark')->save();
    // Saved before, as the Appearance form does: creating a configuration
    // object invalidates no tag.
    $this->config('stark.settings')->set('logo.use_default', TRUE)->save();
    $this->createPage(['title' => 'Services', 'path' => ['alias' => '/services']]);
    NodeType::create(['type' => 'event', 'name' => 'Event'])->save();
    $template = ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'event',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [],
      'status' => TRUE,
    ]);
    $template->save();
    $node = Node::create(['type' => 'event', 'title' => 'Midsummer', 'uid' => $this->author->id()]);
    $node->save();
    $image = fn (string $path): string => self::meta(self::readHead($this->get($path)))['og:image'] ?? '';

    $changes = [
      // Without a logo of the site's own, the theme's.
      'the theme\'s logo' => function (): void {
        imagepng(imagecreatetruecolor(64, 64), 'public://theme-logo.png');
        $this->config('stark.settings')->set('logo.use_default', FALSE)->set('logo.path', 'public://theme-logo.png')->save();
      },
      'the logo' => function (): void {
        $this->config('canvas_metatag.site')->set('identity.logo', $this->createImage('Logo')->uuid())->save();
      },
      'a replaced logo' => function (): void {
        $this->config('canvas_metatag.site')->set('identity.logo', $this->createImage('Other logo')->uuid())->save();
      },
      // Its file replaced, as a new upload to the same media item is.
      'the logo\'s file' => function (): void {
        $uuid = $this->config('canvas_metatag.site')->get('identity.logo');
        $media = current($this->container->get('entity_type.manager')->getStorage('media')->loadByProperties(['uuid' => $uuid]));
        $file = $media->get('field_media_image')->entity;
        $file->setChangedTime($file->getChangedTime() + 60)->save();
      },
      'the default theme' => function (): void {
        $this->config('system.theme')->set('default', 'olivero')->save();
      },
      'the colour' => function (): void {
        $this->config('canvas_metatag.site')->set('identity.colour', '#0F8A7E')->save();
      },
      'what pages without an image share' => function (): void {
        $this->config('canvas_metatag.site')->set('identity.share_fallback', 'none')->save();
      },
    ];
    foreach (['/services', '/node/' . $node->id()] as $path) {
      $before = $image($path);
      self::assertNotSame('', $before, $path);
      self::assertSame('HIT', $this->get($path)->headers->get('X-Drupal-Cache'), $path);
    }
    foreach ($changes as $label => $change) {
      $before = $image('/services');
      self::assertSame('HIT', $this->get('/services')->headers->get('X-Drupal-Cache'), $label);
      $change();
      $response = $this->get('/services');
      self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'), $label);
      // A core theme has no logo of its own: the same card.
      if ($label !== 'the default theme') {
        self::assertNotSame($before, self::meta(self::readHead($response))['og:image'] ?? '', $label);
      }
    }
    $this->config('canvas_metatag.site')->set('identity.share_fallback', 'card')->save();
    // The bundle's name: the node's page is built again.
    $path = '/node/' . $node->id();
    $this->get($path);
    self::assertSame('HIT', $this->get($path)->headers->get('X-Drupal-Cache'));
    NodeType::load('event')->set('name', 'Concert')->save();
    self::assertSame('MISS', $this->get($path)->headers->get('X-Drupal-Cache'));

    // No page delivery drew anything; the card address draws it, once.
    self::assertSame([], ShareRendererSpy::$drawn);
    self::assertSame(200, $this->fetch($image('/services'))->getStatusCode());
    self::assertCount(1, ShareRendererSpy::$drawn);
    $this->container->get('file_system')->deleteRecursive($public);
  }

  /**
   * The owned front page carries the site icons, in place of core's.
   *
   * Head-output "The owned front page carries the site icon".
   */
  public function testFrontPageIcons(): void {
    $this->container->get('theme_installer')->install(['stark']);
    $this->config('system.theme')->set('default', 'stark')->save();
    $this->createPage(['title' => 'Home', 'path' => ['alias' => '/home']]);
    $this->createPage(['title' => 'Services', 'path' => ['alias' => '/services']]);
    $this->config('system.site')->set('page.front', '/home')->save();
    // The icon links of a page, with their attributes, in document order.
    $icons = static function (Response $response): array {
      $links = [];
      foreach ((new HTML5())->loadHTML((string) $response->getContent())->getElementsByTagName('link') as $link) {
        if (in_array($link->getAttribute('rel'), ['icon', 'apple-touch-icon'], TRUE)) {
          $attributes = [];
          foreach ($link->attributes as $attribute) {
            $attributes[$attribute->name] = $attribute->value;
          }
          $links[] = $attributes;
        }
      }
      return $links;
    };

    $front = $icons($this->get('/'));
    self::assertSame(['icon', 'icon', 'apple-touch-icon'], array_column($front, 'rel'));
    self::assertSame(['32x32', '192x192', '180x180'], array_column($front, 'sizes'));
    foreach ($front as $link) {
      self::assertMatchesRegularExpression('#^http://localhost/canvas-metatag/share/icon/(32|192|180)/[0-9a-f]{16}\.png$#', $link['href']);
    }
    // Through index.php: the same addresses, without the script name.
    $this->container->get('entity.memory_cache')->deleteAll();
    $through = $this->request(Request::create('/index.php', 'GET', [], [], [], [
      'SCRIPT_NAME' => '/index.php',
      'SCRIPT_FILENAME' => DRUPAL_ROOT . '/index.php',
    ]));
    self::assertSame(array_column($front, 'href'), array_column($icons($through), 'href'));
    // Another page keeps core's favicon and gets none of the module's.
    self::assertSame([['rel' => 'icon', 'href' => '/core/misc/favicon.ico', 'type' => 'image/vnd.microsoft.icon']], $icons($this->get('/services')));
    // A theme with its own favicon keeps it, also on the front page: the
    // cached front page is built again (head-output "Sharing inputs
    // invalidate the head").
    self::assertSame('HIT', $this->get('/')->headers->get('X-Drupal-Cache'));
    $type = 'image/vnd.microsoft.icon';
    $favicon = ['use_default' => FALSE, 'path' => 'core/themes/olivero/favicon.ico', 'mimetype' => $type];
    $this->config('stark.settings')->set('favicon', $favicon)->save();
    // Theme settings are kept for the rest of a request: the next request
    // reads them again.
    $this->container->get('cache.memory')->deleteAll();
    $response = $this->get('/');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    self::assertSame([['rel' => 'icon', 'href' => '/core/themes/olivero/favicon.ico', 'type' => $type]], $icons($response));
  }

  /**
   * A Canvas page: one of each tag, every row, cached and invalidated.
   */
  public function testPage(): void {
    $hero = $this->createImage('Pricing hero', ['alt' => 'Pricing "table"']);
    $hostile = 'Plans </script><script>alert(1)</script> & <b>prices</b>';
    $page = $this->createPage([
      'title' => 'I <3 "Canvas" & more',
      'description' => $hostile,
      'image' => $hero->id(),
      'canvas_metatag' => Values::encode(['schema' => ['type' => 'Article']]),
    ]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']]);
    $page->save();

    $response = $this->get('/pricing');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    $head = self::readHead($response);
    $expected = $this->resolver()->resolve(Page::load($page->id()))['head'];
    // Exactly one of each, and what the resolver says.
    self::assertSame(['I <3 "Canvas" & more | Example'], $head['titles']);
    self::assertSame($expected['title'], $head['titles'][0]);
    self::assertSame($expected['meta'], $head['meta']);
    self::assertSame($expected['link'], $head['links']);
    self::assertSame([$expected['script'][0]['textContent']], $head['json_ld']);
    // Every row of the head, in order.
    self::assertSame([
      'description',
      'robots',
      'og:type',
      'og:site_name',
      'og:locale',
      'og:locale:alternate',
      'og:title',
      'og:description',
      'og:url',
      'og:image',
      'og:image:type',
      'og:image:width',
      'og:image:height',
      'og:image:alt',
      'article:published_time',
      'article:modified_time',
      'twitter:card',
    ], array_keys(self::meta($head)));
    self::assertSame($hostile, self::meta($head)['description']);
    self::assertSame('Pricing "table"', self::meta($head)['og:image:alt']);
    self::assertSame('max-image-preview:large', self::meta($head)['robots']);
    self::assertSame($hostile, self::graph(['script' => $expected['script']])['webpage']['description']);
    // One canonical, no shortlink, and only our hreflang links: those of
    // content_translation are gone, and no Link header was sent.
    self::assertSame([
      ['rel' => 'canonical', 'href' => 'http://localhost/pricing'],
      ['rel' => 'alternate', 'hreflang' => 'en', 'href' => 'http://localhost/pricing'],
      ['rel' => 'alternate', 'hreflang' => 'fr', 'href' => 'http://localhost/fr/tarifs'],
      ['rel' => 'alternate', 'hreflang' => 'x-default', 'href' => 'http://localhost/pricing'],
    ], $head['links']);
    self::assertFalse($response->headers->has('Link'));
    // The script cannot be left from inside: one script, and no markup of
    // the description became an element.
    self::assertSame(0, $head['injected']);

    // The second request is served from the page cache, byte for byte.
    $cached = $this->get('/pricing');
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Cache'));
    self::assertSame($response->getContent(), $cached->getContent());

    // The translation has its own head and the same alternates.
    $head = self::readHead($this->get('/fr/tarifs'));
    self::assertSame(['Tarifs | Example'], $head['titles']);
    self::assertSame('http://localhost/fr/tarifs', $head['links'][0]['href']);
    self::assertSame(['canonical', 'alternate', 'alternate', 'alternate'], array_column($head['links'], 'rel'));

    // Everything the head depends on invalidates the cached page.
    $changes = [
      'site settings' => function (): void {
        $this->config('canvas_metatag.site')->set('values.title_end', ['text' => 'Shop'])->save();
      },
      'the page' => static function () use ($page): void {
        Page::load($page->id())?->set('title', 'Prices')->save();
      },
      'the image media' => static function () use ($hero): void {
        $item = $hero->get('field_media_image')->first()?->getValue();
        $hero->set('field_media_image', ['alt' => 'New alt'] + $item)->save();
      },
      'the site name' => function (): void {
        $this->config('system.site')->set('name', 'Example Ltd')->save();
      },
      'the anonymous role' => function (): void {
        Role::load('anonymous')?->revokePermission('view media')->save();
        $this->forgetAccess();
      },
    ];
    $seen = [];
    foreach ($changes as $label => $change) {
      self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'), $label);
      $change();
      $response = $this->get('/pricing');
      self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'), $label);
      $head = self::readHead($response);
      $seen[$label] = [$head['titles'][0], self::meta($head)['og:site_name'], self::meta($head)['og:image:alt'] ?? NULL];
    }
    self::assertSame([
      'site settings' => ['I <3 "Canvas" & more | Shop', 'Example', 'Pricing "table"'],
      'the page' => ['Prices | Shop', 'Example', 'Pricing "table"'],
      'the image media' => ['Prices | Shop', 'Example', 'New alt'],
      'the site name' => ['Prices | Shop', 'Example Ltd', 'New alt'],
      // Visitors may no longer see media: the card made from the title.
      'the anonymous role' => ['Prices | Shop', 'Example Ltd', 'Prices, Example Ltd'],
    ], $seen);
    self::assertMatchesRegularExpression('#^http://localhost/canvas-metatag/share/en/canvas_page/\d+/[0-9a-f]{16}\.png$#', self::meta($head)['og:image']);
  }

  /**
   * A head that fails costs the head, never the page, and is never cached.
   *
   * Head-output "A failure costs the head, never the page" and "The status
   * report says when page heads could not be built": one log line per
   * request, no page cache, no dynamic page cache, no proxy; the first
   * request after the cause goes away carries the head, with one canonical,
   * for a Canvas page and for a template-rendered node (design D4: the
   * entity build kept none of core's links).
   */
  public function testFailureIsLoudAndUncached(): void {
    $this->config('system.performance')->set('cache.page.max_age', 3600)->save();
    $this->createPage();
    $this->createTemplate(TRUE);
    $node = Node::create(['type' => 'article', 'title' => 'Hello', 'uid' => $this->author->id()]);
    $node->save();
    $this->container->get('logger.factory')->addLogger($log = new class() extends AbstractLogger {

      /**
       * How many records the canvas_metatag channel received.
       */
      public int $count = 0;

      /**
       * {@inheritdoc}
       */
      public function log($level, string|\Stringable $message, array $context = []): void {
        if (($context['channel'] ?? '') === 'canvas_metatag') {
          $this->count++;
        }
      }

    });

    foreach (['/pricing' => 'Pricing | Example', '/node/' . $node->id() => 'Hello | Example'] as $path => $title) {
      // An invalid site timezone, forced past validation, makes the resolver
      // throw.
      $GLOBALS['config']['system.date']['timezone']['default'] = 'Nowhere/Land';
      $this->container->get('config.factory')->clearStaticCache();
      foreach ([1, 2] as $visit) {
        $before = $log->count;
        $response = $this->get($path);
        self::assertSame('UNCACHEABLE (response policy)', $response->headers->get('X-Drupal-Cache'), "$path $visit");
        self::assertSame('UNCACHEABLE (poor cacheability)', $response->headers->get('X-Drupal-Dynamic-Cache'), "$path $visit");
        self::assertSame('must-revalidate, no-cache, private', $response->headers->get('Cache-Control'), "$path $visit");
        self::assertSame(1, $log->count - $before, "$path $visit");
        $head = self::readHead($response);
        self::assertSame([$title], $head['titles'], $path);
        self::assertSame([], $head['meta'], $path);
        self::assertSame([], $head['json_ld'], $path);
        self::assertArrayHasKey('canvas_metatag_head_failures', $this->container->get(HeadFailures::class)->requirements());
      }

      // The cause goes away, and no cache is cleared.
      unset($GLOBALS['config']['system.date']);
      $this->container->get('config.factory')->clearStaticCache();
      $head = self::readHead($this->get($path));
      self::assertArrayHasKey('og:title', self::meta($head), $path);
      self::assertSame(['canonical'], self::coreLinks($head), $path);
      $cached = $this->get($path);
      self::assertSame('HIT', $cached->headers->get('X-Drupal-Cache'), $path);
      self::assertStringContainsString('max-age=3600', (string) $cached->headers->get('Cache-Control'), $path);
    }
  }

  /**
   * A template-rendered node is ours; other routes are left as they were.
   */
  public function testNodeAndOtherRoutes(): void {
    $this->createField('field_summary', 'string_long', 'Summary');
    $this->createField('field_byline', 'string', 'Byline');
    $this->createField('field_hero', 'entity_reference', 'Hero image', ['target_type' => 'media'], [
      'handler' => 'default:media',
      'handler_settings' => ['target_bundles' => ['image' => 'image']],
    ]);
    $hero = $this->createImage('Article hero', ['alt' => 'A waving hand']);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Hello',
      'uid' => $this->author->id(),
      'created' => strtotime(self::CREATED),
      'changed' => strtotime(self::CHANGED),
      'field_summary' => 'A first post.',
      'field_byline' => 'Grace Hopper',
      'field_hero' => $hero->id(),
    ]);
    $node->save();
    $path = '/node/' . $node->id();
    // A template that is not enabled does not render the article: the head
    // is core's, with its canonical and shortlink.
    $template = $this->createTemplate(FALSE, [
      'description' => [
        'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_summary␞␟value', 'sourceType' => 'entity-field'],
      ],
      'schema' => [
        'props' => [
          'author_name' => [
            'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_byline␞␟value', 'sourceType' => 'entity-field'],
          ],
        ],
        'type' => 'BlogPosting',
      ],
      'social' => [
        'image' => [
          'source' => [
            'expression' => 'ℹ︎␜entity:node:article␝field_hero␞␟entity␜␜entity:media:image␝field_media_image␞␟{src↝entity␜␜entity:file␝uri␞␟value,alt↠alt,width↠width,height↠height}',
            'sourceType' => 'entity-field',
          ],
        ],
      ],
      'title_end' => ['text' => 'Blog'],
    ]);
    $head = self::readHead($this->get($path));
    self::assertSame(['Hello | Example'], $head['titles']);
    self::assertSame(['canonical', 'shortlink'], self::coreLinks($head));
    self::assertSame([], $head['meta']);
    self::assertSame([], $head['json_ld']);

    // Enabling the template invalidates that page, and the head is ours:
    // every value comes from the article's own fields.
    $template->setStatus(TRUE)->save();
    $response = $this->get($path);
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    $head = self::readHead($response);
    $expected = $this->resolver()->resolve(Node::load($node->id()))['head'];
    $url = 'http://localhost' . $path;
    self::assertSame(['Hello | Blog'], $head['titles']);
    self::assertSame($expected['meta'], $head['meta']);
    self::assertSame([
      'description' => 'A first post.',
      'robots' => 'max-image-preview:large',
      'og:type' => 'article',
      'og:site_name' => 'Example',
      'og:locale' => 'en_US',
      'og:title' => 'Hello',
      'og:description' => 'A first post.',
      'og:url' => $url,
      'og:image' => $this->sharedPhoto($node, $hero, FALSE),
      'og:image:type' => 'image/jpeg',
      'og:image:width' => '1200',
      'og:image:height' => '630',
      'og:image:alt' => 'A waving hand',
      'article:published_time' => self::PUBLISHED,
      'article:modified_time' => self::MODIFIED,
      'twitter:card' => 'summary_large_image',
    ], self::meta($head));
    self::assertSame([['rel' => 'canonical', 'href' => $url]], $head['links']);
    self::assertSame([$expected['script'][0]['textContent']], $head['json_ld']);
    $graph = self::graph(['script' => [['textContent' => $head['json_ld'][0]]]]);
    self::assertSame(['identity', 'website', 'webpage', 'primaryimage', 'primary'], array_keys($graph));
    self::assertSame('BlogPosting', $graph['primary']['@type']);
    self::assertSame('Grace Hopper', $graph['primary']['author']['name']);
    self::assertSame('Hello', $graph['primary']['headline']);
    // The page's own image, referenced by its @id.
    self::assertSame(['@id' => $graph['primaryimage']['@id']], $graph['primary']['image']);
    self::assertSame($this->imageOf($hero)['url'], $graph['primaryimage']['url']);
    self::assertStringContainsString('Template heading', (string) $response->getContent());
    $cached = $this->get($path);
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Cache'));
    self::assertSame($response->getContent(), $cached->getContent());

    // Saving the template and saving the node invalidate.
    $template = ContentTemplate::load('node.article.full');
    $template?->setThirdPartySetting('canvas_metatag', 'values', [
      'title' => [
        'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_byline␞␟value', 'sourceType' => 'entity-field'],
      ],
    ])->save();
    $response = $this->get($path);
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    self::assertSame(['Grace Hopper | Example'], self::readHead($response)['titles']);
    Node::load($node->id())?->set('field_byline', 'Ada Lovelace')->save();
    self::assertSame(['Ada Lovelace | Example'], self::readHead($this->get($path))['titles']);

    // The form's order decides which image is the page image: moving a
    // field on the form invalidates the page.
    $this->createField('field_photo', 'entity_reference', 'Photo', ['target_type' => 'media'], [
      'handler' => 'default:media',
      'handler_settings' => ['target_bundles' => ['image' => 'image']],
    ]);
    $photo = $this->createImage('Article photo', ['alt' => 'A portrait']);
    // Loaded again: the cached article predates the field.
    $this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($node->id())
      ?->set('field_photo', $photo->id())->save();
    self::assertSame($this->sharedPhoto($node, $hero, FALSE), self::meta(self::readHead($this->get($path)))['og:image']);
    self::assertSame('HIT', $this->get($path)->headers->get('X-Drupal-Cache'));
    $this->container->get('entity_display.repository')->getFormDisplay('node', 'article')
      ->setComponent('field_photo', ['weight' => 1])
      ->setComponent('field_hero', ['weight' => 2])
      ->save();
    $response = $this->get($path);
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    self::assertSame($this->sharedPhoto($node, $photo, FALSE), self::meta(self::readHead($response))['og:image']);
    // Moving the field on the existing form invalidates it again.
    self::assertSame('HIT', $this->get($path)->headers->get('X-Drupal-Cache'));
    $this->container->get('entity_display.repository')->getFormDisplay('node', 'article')
      ->setComponent('field_photo', ['weight' => 3])
      ->save();
    $response = $this->get($path);
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    self::assertSame($this->sharedPhoto($node, $hero, FALSE), self::meta(self::readHead($response))['og:image']);

    // A node without a template and a Views route that lists the article:
    // what they answer with the module is what they answer without it.
    // Without the author line, whose "Member for" changes while the test
    // runs.
    NodeType::create(['type' => 'note', 'name' => 'Note', 'display_submitted' => FALSE])->save();
    $note = Node::create(['type' => 'note', 'title' => 'A note', 'uid' => $this->author->id()]);
    $note->save();
    View::create([
      'id' => 'listing',
      'label' => 'Listing',
      'base_table' => 'node_field_data',
      'base_field' => 'nid',
      'display' => [
        'default' => [
          'id' => 'default',
          'display_plugin' => 'default',
          'display_title' => 'Default',
          'position' => 0,
          'display_options' => [
            'title' => 'Listing',
            'access' => ['type' => 'none', 'options' => []],
            'row' => ['type' => 'entity:node', 'options' => ['view_mode' => 'full']],
          ],
        ],
        'page_1' => [
          'id' => 'page_1',
          'display_plugin' => 'page',
          'display_title' => 'Page',
          'position' => 1,
          'display_options' => ['path' => 'listing'],
        ],
      ],
    ])->save();
    $this->container->get('router.builder')->rebuild();
    $paths = ['/node/' . $note->id(), '/listing'];
    $with = [];
    foreach ($paths as $other) {
      $response = $this->get($other);
      $with[$other] = self::stable($response);
      $head = self::readHead($response);
      self::assertSame([], $head['meta'], $other);
      self::assertSame([], $head['json_ld'], $other);
      self::assertCount(1, $head['titles'], $other);
    }
    self::assertStringContainsString('Template heading', $with['/listing']);
    self::assertSame(['canonical', 'shortlink'], self::coreLinks(self::readHead($this->get($paths[0]))));

    $this->container->get(ModuleInstallerInterface::class)->uninstall(['canvas_metatag']);
    foreach ($paths as $other) {
      $response = $this->get($other);
      self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'), $other);
      self::assertSame($with[$other], self::stable($response), $other);
    }
    // And the head of the article is core's again.
    $head = self::readHead($this->get($path));
    self::assertSame(['canonical', 'shortlink'], self::coreLinks($head));
    self::assertSame(['Hello | Example'], $head['titles']);
    self::assertSame([], $head['meta']);
  }

  /**
   * A public base no visitor reaches: no addresses in production, per host.
   */
  public function testAddressesOnUnreachableHost(): void {
    $hero = $this->createImage('Pricing hero', ['alt' => 'Pricing table']);
    $page = $this->createPage(['image' => $hero->id()]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']]);
    $page->save();
    $this->setSetting('canvas_metatag_public_base', 'http://localhost:3000');

    // Drupal on a production-like host: the page has no address.
    $response = $this->get('https://cms.example.com/pricing');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    $production = self::readHead($response);
    self::assertSame([], $production['links']);
    self::assertSame([], $production['json_ld']);
    self::assertArrayNotHasKey('og:url', self::meta($production));
    self::assertSame(['Pricing | Example'], $production['titles']);
    self::assertSame('Plans and prices for Example.', self::meta($production)['description']);
    self::assertStringStartsWith('https://cms.example.com/', self::meta($production)['og:image']);

    // On a development host the same base is the normal local setup.
    $development = self::readHead($this->get('https://cms.example.test/pricing'));
    self::assertSame('http://localhost:3000/pricing', $development['links'][0]['href']);
    self::assertSame(['canonical', 'alternate', 'alternate', 'alternate'], array_column($development['links'], 'rel'));
    self::assertSame('http://localhost:3000/pricing', self::meta($development)['og:url']);
    self::assertCount(1, $development['json_ld']);

    // Each host keeps its own head in the page cache.
    $cached = $this->get('https://cms.example.com/pricing');
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Cache'));
    self::assertSame([], self::readHead($cached)['links']);
    $cached = $this->get('https://cms.example.test/pricing');
    self::assertSame('HIT', $cached->headers->get('X-Drupal-Cache'));
    self::assertSame($development['links'], self::readHead($cached)['links']);
    self::assertContains('url.site', $this->resolver()->resolve(Page::load($page->id()))['cacheability']->getCacheContexts());

    // The dialog's report says so where they are left out, so that Checks
    // can say why.
    $stack = $this->container->get('request_stack');
    foreach (['https://cms.example.com' => TRUE, 'https://cms.example.test' => FALSE] as $drupal => $left_out) {
      $stack->push(Request::create("$drupal/pricing"));
      self::assertSame($left_out, $this->resolver()->resolve(Page::load($page->id()))['schema']['unaddressed'] ?? FALSE, $drupal);
      $stack->pop();
    }
  }

  /**
   * A hostile job description reaches the head as filtered HTML.
   *
   * One script element, which decodes to the graph: markup in the field
   * never ends the element or adds another.
   */
  public function testHostileJobDescription(): void {
    $this->createField('field_job', 'text_long', 'Job description');
    $hostile = '<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">apply</a><ul><li>Design</li></ul></script><script>alert(2)</script>';
    $node = Node::create([
      'type' => 'article',
      'title' => 'Designer',
      'uid' => $this->author->id(),
      'field_job' => ['value' => $hostile, 'format' => 'plain_text'],
    ]);
    $node->save();
    $this->createTemplate(TRUE, [
      'schema' => [
        'type' => 'JobPosting',
        'props' => [
          'description' => [
            'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_job␞␟value', 'sourceType' => 'entity-field'],
          ],
          'hiringOrganization' => ['fact' => 'identity'],
          'work' => ['text' => 'remote'],
        ],
      ],
    ]);
    $response = $this->get('/node/' . $node->id());
    $content = (string) $response->getContent();
    self::assertSame(1, substr_count($content, '<script type="application/ld+json">'));
    self::assertStringNotContainsString('alert(', $content);
    $head = self::readHead($response);
    self::assertCount(1, $head['json_ld']);
    $graph = self::graph(['script' => [['textContent' => $head['json_ld'][0]]]]);
    self::assertSame('JobPosting', $graph['primary']['@type']);
    self::assertSame('<p>Hi</p>apply<ul><li>Design</li></ul>', $graph['primary']['description']);
  }

  /**
   * A job description keeps its email, phone and web links.
   *
   * Any other link, a site path or a fragment, becomes its words: the head
   * never holds a link with no address.
   */
  public function testJobDescriptionLinks(): void {
    $this->createField('field_job', 'text_long', 'Job description');
    $node = Node::create([
      'type' => 'article',
      'title' => 'Barista',
      'uid' => $this->author->id(),
      'field_job' => [
        'value' => '<p>Write to <a href="mailto:jobs@example.com">jobs@example.com</a>, <a href="tel:+358401234567">call us</a> or <a href="https://www.example.com/apply">apply online</a>.</p><p>See <a href="/careers">careers</a> and <a href="#pay">pay</a>.</p>',
        'format' => 'plain_text',
      ],
    ]);
    $node->save();
    $this->createTemplate(TRUE, [
      'schema' => [
        'type' => 'JobPosting',
        'props' => [
          'description' => [
            'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_job␞␟value', 'sourceType' => 'entity-field'],
          ],
          'hiringOrganization' => ['fact' => 'identity'],
          'work' => ['text' => 'remote'],
        ],
      ],
    ]);
    $response = $this->get('/node/' . $node->id());
    self::assertSame(1, substr_count((string) $response->getContent(), '<script type="application/ld+json">'));
    $head = self::readHead($response);
    self::assertCount(1, $head['json_ld']);
    $graph = self::graph(['script' => [['textContent' => $head['json_ld'][0]]]]);
    self::assertSame(
      '<p>Write to <a href="mailto:jobs@example.com">jobs@example.com</a>, <a href="tel:+358401234567">call us</a> or <a href="https://www.example.com/apply">apply online</a>.</p><p>See careers and pay.</p>',
      $graph['primary']['description'],
    );
  }

  /**
   * A hand-added value stored before validation never costs the other tags.
   *
   * A number that cannot be written out ("1e400") was storable before; read
   * mode now leaves that JSON-LD out, and the head keeps everything else.
   */
  public function testRobotsSurviveBadCustomValue(): void {
    $page = $this->createPage([
      'canvas_metatag' => Values::encode([
        'robots' => ['noindex' => TRUE],
        'schema' => ['custom' => '[{"@type":"Thing","@id":"#ok","name":"Kept"},{"@type":"Rating","@id":"#r","ratingValue":1e400}]'],
      ]),
    ]);
    $head = self::readHead($this->get('/pricing'));
    self::assertSame(['Pricing | Example'], $head['titles']);
    self::assertSame('Plans and prices for Example.', self::meta($head)['description']);
    self::assertSame('noindex, max-image-preview:large', self::meta($head)['robots']);
    self::assertSame('canonical', $head['links'][0]['rel']);
    self::assertCount(1, $head['json_ld']);
    self::assertNotContains('Rating', array_column($head['json_ld'][0]['@graph'], '@type'));
    // Only the refused item is left out.
    self::assertContains('Kept', array_column($head['json_ld'][0]['@graph'], 'name'));
    self::assertNotNull(Page::load($page->id()));
  }

  /**
   * Rows that share a name are all emitted, in order, with no Link header.
   *
   * Head-output "Repeated tags are all emitted".
   */
  public function testRepeatedRows(): void {
    $this->createPage();
    \Drupal::state()->set('canvas_metatag_head_test', [
      'meta' => [['name' => 'example:one', 'content' => 'First'], ['name' => 'example:one', 'content' => 'Second']],
      'link' => [['rel' => 'manifest', 'href' => 'https://example.com/manifest.webmanifest']],
    ]);
    $response = $this->get('/pricing');
    $rows = self::headRows($response);
    self::assertSame([['name' => 'example:one', 'content' => 'First'], ['name' => 'example:one', 'content' => 'Second']], array_slice($rows['meta'], -2));
    self::assertSame(['rel' => 'manifest', 'href' => 'https://example.com/manifest.webmanifest'], end($rows['link']));
    self::assertNull($response->headers->get('Link'));
    // The fixed rows are as before.
    self::assertSame(['description', 'robots'], array_column(array_slice($rows['meta'], 0, 2), 'name'));
  }

  /**
   * Each new kind of row where it belongs in the head.
   *
   * AI use, the new robots directives, the stop date, verification codes
   * and other tags.
   *
   * Head-output "The head has fixed rows in a fixed order" (every kind of
   * row), "AI use is one tag per directive", "The stop date is emitted with
   * its offset"; other-tags "A meta row on the site" and "A feed path".
   */
  public function testAddedRows(): void {
    $row = static fn (string $key, string $content): array => [
      'element' => 'meta',
      'attr' => 'name',
      'key' => $key,
      'value' => ['text' => $content],
    ];
    $this->config('canvas_metatag.site')
      ->set('values', [
        'robots' => ['max_image_preview' => 'large', 'max_video_preview' => 0, 'ai_training' => 'deny'],
        'tags' => [
          $row('dcterms.rights', '© Example Co'),
          [
            'element' => 'link',
            'attr' => 'rel',
            'key' => 'me',
            'value' => ['text' => 'https://social.example.com/@example'],
          ],
        ],
      ])
      ->set('identity.verification', [
        ['name' => self::verificationName(), 'code' => 'first-owner'],
        ['name' => self::verificationName(), 'code' => 'second-owner'],
      ])
      ->save();
    $values = [
      'robots' => ['noimageindex' => TRUE, 'ai_answers' => 'own'],
      'expires' => ['text' => '2027-03-12'],
      'tags' => [
        $row('rating', 'general'),
        [
          'element' => 'link',
          'attr' => 'rel',
          'key' => 'alternate',
          'type' => 'application/rss+xml',
          'value' => ['text' => '/journal/feed.xml'],
        ],
      ],
    ];
    $this->createPage(['canvas_metatag' => json_encode($values)]);
    $rows = self::headRows($this->get('/pricing'));
    $key = static fn (array $row): string => $row['name'] ?? $row['property'];
    $names = array_map($key, $rows['meta']);
    self::assertSame(['description', 'robots', self::aiUseCrawler(), self::aiUseCrawler(), 'og:type'], array_slice($names, 0, 5));
    self::assertSame([
      'twitter:card',
      self::verificationName(),
      self::verificationName(),
      'dcterms.rights',
      'rating',
    ], array_slice($names, -5));
    $meta = array_slice($rows['meta'], 1, 3);
    self::assertSame([
      [
        'name' => 'robots',
        'content' => 'max-image-preview:large, max-video-preview:0, noimageindex, unavailable_after:2027-03-12T23:59:59+02:00',
      ],
      ['name' => self::aiUseCrawler(), 'content' => 'ai-grounding:disallowextended'],
      ['name' => self::aiUseCrawler(), 'content' => 'ai-training:disallow'],
    ], $meta);
    self::assertSame(['first-owner', 'second-owner', '© Example Co', 'general'], array_column(array_slice($rows['meta'], -4), 'content'));
    // A web page has no article times.
    self::assertNotContains('article:expiration_time', $names);
    self::assertSame([
      ['rel' => 'canonical', 'href' => 'http://localhost/pricing'],
      ['rel' => 'me', 'href' => 'https://social.example.com/@example'],
      ['rel' => 'alternate', 'type' => 'application/rss+xml', 'href' => 'http://localhost/journal/feed.xml'],
    ], $rows['link']);
  }

  /**
   * Verification codes are on owned routes only.
   *
   * A Views front page keeps its head.
   *
   * Head-output "Verification codes are on every owned page".
   */
  public function testVerification(): void {
    $this->createPage();
    View::create([
      'id' => 'home',
      'label' => 'Home',
      'base_table' => 'node_field_data',
      'base_field' => 'nid',
      'display' => [
        'default' => [
          'id' => 'default',
          'display_plugin' => 'default',
          'display_title' => 'Default',
          'position' => 0,
          'display_options' => ['title' => 'Home', 'access' => ['type' => 'none', 'options' => []]],
        ],
        'page_1' => [
          'id' => 'page_1',
          'display_plugin' => 'page',
          'display_title' => 'Page',
          'position' => 1,
          'display_options' => ['path' => 'home'],
        ],
      ],
    ])->save();
    $this->container->get('router.builder')->rebuild();
    $this->config('system.site')->set('page.front', '/home')->save();
    $before = self::headRows($this->get('/'));
    $this->config('canvas_metatag.site')->set('identity.verification', [
      ['name' => self::verificationName(1), 'code' => '0123456789ABCDEF'],
    ])->save();
    self::assertContains(['name' => self::verificationName(1), 'content' => '0123456789ABCDEF'], self::headRows($this->get('/pricing'))['meta']);
    self::assertSame($before, self::headRows($this->get('/')));
    self::assertNotContains(self::verificationName(1), array_column($before['meta'], 'name'));
  }

  /**
   * The breadcrumb trail with none placed, next to a broken component.
   *
   * The broken one costs the head nothing, and the head stays cached for
   * every visitor. (An instance whose version is gone makes Canvas fail the
   * whole page, so the reader's own `error` path is proved on the resolver:
   * ResolverTest::testUnreadableComponents.)
   */
  public function testComponents(): void {
    $this->createPage(['title' => 'Shop', 'path' => ['alias' => '/shop']]);
    $page = $this->createPage([
      'title' => 'Lamps',
      'path' => ['alias' => '/shop/lamps'],
      'components' => [
        self::placed('99999999-0000-4000-8000-000000000006', 'sdc.canvas_test_sdc.props-no-slots', ['heading' => 'Broken']),
      ],
    ]);
    // Required inputs it lost: Canvas renders it as broken.
    $this->storeInstance($page, '99999999-0000-4000-8000-000000000006', ['inputs' => '{}']);

    $response = $this->get('/shop/lamps');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    $head = self::readHead($response);
    self::assertSame(['Lamps | Example'], $head['titles']);
    self::assertSame('Plans and prices for Example.', self::meta($head)['description']);
    $graph = array_column($head['json_ld'][0]['@graph'], NULL, '@type');
    self::assertSame([
      ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => 'http://localhost/'],
      ['@type' => 'ListItem', 'position' => 2, 'name' => 'Shop', 'item' => 'http://localhost/shop'],
    ], $graph['BreadcrumbList']['itemListElement']);
    self::assertSame(['@id' => 'http://localhost/shop/lamps#breadcrumb'], $graph['WebPage']['breadcrumb']);
    self::assertSame('HIT', $this->get('/shop/lamps')->headers->get('X-Drupal-Cache'));
    // The trail is the page's place in the site: no breadcrumb is placed
    // above, and a page that places one gets the same one trail.
    $this->createChrome([self::breadcrumb()]);
    $nodes = self::readHead($this->get('/shop/lamps'))['json_ld'][0]['@graph'];
    self::assertCount(1, array_keys(array_column($nodes, '@type'), 'BreadcrumbList'));
    self::assertSame(['Home', 'Shop'], array_column(array_column($nodes, NULL, '@type')['BreadcrumbList']['itemListElement'], 'name'));
    // A top-level page: none.
    self::assertNotContains('BreadcrumbList', array_column(self::readHead($this->get('/shop'))['json_ld'][0]['@graph'], '@type'));
  }

  /**
   * The canonical and shortlink relations of a parsed head, sorted.
   *
   * @return list<string>
   *   The `rel` values; core's own head has one of each.
   */
  private static function coreLinks(array $head): array {
    $rels = array_values(array_diff(array_column($head['links'], 'rel'), ['alternate']));
    sort($rels);
    return $rels;
  }

  /**
   * The HTML of a response without what differs on every render.
   *
   * Views gives each rendered view a random DOM id.
   */
  private static function stable(Response $response): string {
    return (string) preg_replace('/js-view-dom-id-[0-9a-f]+/', 'js-view-dom-id-', (string) $response->getContent());
  }

  /**
   * The front page's addresses: no script name, the alias and prefixes.
   *
   * Head-output "No address carries the script name", "Every dependency
   * invalidates the head" (the front page alias moves, the default language
   * loses its prefix).
   */
  public function testFrontPageAddresses(): void {
    $five = $this->createPage(['title' => 'Home', 'path' => ['alias' => '/home']]);
    $nine = $this->createPage(['title' => 'Pumps for breweries', 'path' => ['alias' => '/pumps']]);
    $about = $this->createPage(['title' => 'About', 'path' => ['alias' => '/about']]);
    $about->addTranslation('fr', ['title' => 'À propos', 'status' => TRUE, 'path' => ['alias' => '/a-propos']])->save();
    $this->config('system.site')->set('page.front', '/home')->save();
    $addresses = static function (Response $response): array {
      $head = self::readHead($response);
      $graph = array_column($head['json_ld'][0]['@graph'] ?? [], '@id');
      return [
        'canonical' => array_values(array_filter($head['links'], static fn (array $link): bool => $link['rel'] === 'canonical'))[0]['href'] ?? '',
        'og:url' => self::meta($head)['og:url'] ?? '',
        'ids' => $graph,
        'hreflang' => array_column(array_filter($head['links'], static fn (array $link): bool => $link['rel'] === 'alternate'), 'href', 'hreflang'),
        'og:image' => self::meta($head)['og:image'] ?? '',
      ];
    };

    // Through index.php, with the public base from the request and from
    // the setting: the same addresses as without it.
    foreach ([NULL, 'https://www.example.com'] as $base) {
      // A setting takes a cache rebuild.
      $this->setSetting('canvas_metatag_public_base', $base);
      Cache::invalidateTags(['rendered']);
      $root = $base ?? 'http://localhost';
      foreach (['/' => '/', '/index.php' => '/', '/about' => '/about', '/index.php/about' => '/about'] as $path => $own) {
        $found = $addresses($this->getThrough($path));
        self::assertSame($root . $own, $found['canonical'], $path);
        self::assertSame($root . $own, $found['og:url'], $path);
        self::assertContains($root . $own . '#webpage', $found['ids'], $path);
        self::assertStringContainsString('/canvas-metatag/share/', $found['og:image'], $path);
        self::assertStringNotContainsString('index.php', (string) json_encode($found), $path);
      }
      // The translated page's hreflang links are the same for both forms.
      $hreflang = $addresses($this->getThrough('/about'))['hreflang'];
      self::assertSame(['en' => $root . '/about', 'fr' => $root . '/fr/a-propos', 'x-default' => $root . '/about'], $hreflang);
      self::assertSame($hreflang, $addresses($this->getThrough('/index.php/about'))['hreflang']);
      // A cached /about is right for both forms of the request.
      self::assertSame($root . '/about', $addresses($this->getThrough('/about'))['canonical']);
      self::assertSame($root . '/about', $addresses($this->getThrough('/index.php/about'))['canonical']);
    }
    $this->setSetting('canvas_metatag_public_base', NULL);
    Cache::invalidateTags(['rendered']);

    // Two addresses of the home page, one head (front-page "Every consumer
    // gets the same answer").
    self::assertSame(self::readHead($this->get('/')), self::readHead($this->get('/home')));

    // The alias the setting names moves from page 5 to page 9 in the alias
    // list, without saving either page.
    self::assertSame('http://localhost/', $addresses($this->get('/page/' . $five->id()))['canonical']);
    $aliases = $this->container->get('entity_type.manager')->getStorage('path_alias');
    $home = current($aliases->loadByProperties(['alias' => '/home']));
    $home->setPath('/page/' . $nine->id())->save();
    self::assertSame('http://localhost/page/' . $five->id(), $addresses($this->get('/page/' . $five->id()))['canonical']);
    $front = $this->get('/');
    self::assertSame('http://localhost/', $addresses($front)['canonical']);
    self::assertStringContainsString('<title>Pumps for breweries | Example</title>', (string) $front->getContent());
    // The alias's moves count only while the setting holds an alias.
    $tags = fn (): array => $this->resolver()->resolve(Page::load($nine->id()))['cacheability']->getCacheTags();
    self::assertContains('route_match', $tags());
    $this->config('system.site')->set('page.front', '/page/' . $nine->id())->save();
    $this->container->get('request_stack')->push(Request::create('/'));
    self::assertNotContains('route_match', $tags());
    self::assertContains('config:language.negotiation', $tags());
    $this->container->get('request_stack')->pop();

    // The default language gains, then loses, its prefix.
    $negotiation = $this->config('language.negotiation');
    $negotiation->set('url.prefixes.en', 'en')->save();
    $alternates = static fn (Response $response): array => array_column(array_filter(self::readHead($response)['links'], static fn (array $link): bool => $link['rel'] === 'alternate'), 'href', 'hreflang');
    self::assertSame('http://localhost/en/about', $alternates($this->get('/fr/a-propos'))['en']);
    $negotiation->set('url.prefixes.en', '')->save();
    self::assertSame('http://localhost/about', $alternates($this->get('/fr/a-propos'))['en']);
  }

  /**
   * A page whose tree holds a paged listing keeps its page in the canonical.
   *
   * Head-output "A paged listing keeps its page in the canonical"; the
   * Canvas internal it reads (the Views block component id and the Views
   * pager option) is pinned here.
   */
  public function testPagedListing(): void {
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
            'pager' => ['type' => 'full', 'options' => ['items_per_page' => 10]],
          ],
        ],
        'block_1' => [
          'id' => 'block_1',
          'display_plugin' => 'block',
          'display_title' => 'Paged',
          'position' => 1,
          'display_options' => [],
        ],
        'block_2' => [
          'id' => 'block_2',
          'display_plugin' => 'block',
          'display_title' => 'Latest',
          'position' => 2,
          'display_options' => [
            'defaults' => ['pager' => FALSE],
            'pager' => ['type' => 'some', 'options' => ['items_per_page' => 5]],
          ],
        ],
      ],
    ])->save();
    $this->generateComponentConfig();
    $block = static fn (string $display): array => self::placed('cccccccc-0000-4000-8000-00000000000' . substr($display, -1), "block.views_block.news-$display", [
      'label' => '',
      'label_display' => '0',
      'views_label' => '',
      'items_per_page' => 10,
    ]);
    $news = $this->createPage(['title' => 'News', 'path' => ['alias' => '/news'], 'components' => [$block('block_1')]]);
    $this->createPage(['title' => 'Latest', 'path' => ['alias' => '/latest'], 'components' => [$block('block_2')]]);
    $about = $this->createPage(['title' => 'About', 'path' => ['alias' => '/about']]);
    $this->config('system.site')->set('page.front', '/page/' . $news->id())->save();
    $canonical = fn (string $path): string => array_values(array_filter(self::readHead($this->get($path))['links'], static fn (array $link): bool => $link['rel'] === 'canonical'))[0]['href'];

    self::assertSame('http://localhost/?page=2', $canonical('/?page=2&utm_source=x'));
    self::assertSame('http://localhost/', $canonical('/?page=0'));
    self::assertSame('http://localhost/', $canonical('/?page=0,0'));
    self::assertSame('http://localhost/?page=0,2', $canonical('/?page=0,2'));
    self::assertSame('http://localhost/?page=2', $canonical('/?page=2,0'));
    self::assertSame('http://localhost/', $canonical('/?page=abc'));
    // Its alias is the front page's: the canonical is the root's.
    self::assertSame('http://localhost/?page=1', $canonical('/news?page=1'));
    // No pager, or a listing without one: the page's own address.
    self::assertSame('http://localhost/about', $canonical('/about?page=7'));
    self::assertSame('http://localhost/latest', $canonical('/latest?page=1'));

    // Cached per page, by every cache: the paged page varies by its page,
    // and only it (the page cache below keys by the whole address anyway).
    $contexts = function (Page $page): array {
      $this->container->get('request_stack')->push(Request::create('/?page=2'));
      try {
        return $this->resolver()->resolve(Page::load($page->id()))['cacheability']->getCacheContexts();
      }
      finally {
        $this->container->get('request_stack')->pop();
      }
    };
    self::assertContains('url.query_args:page', $contexts($news));
    self::assertNotContains('url.query_args:page', $contexts($about));
    // Each second request is a hit with its own canonical.
    foreach (['/?page=1' => 'http://localhost/?page=1', '/?page=2' => 'http://localhost/?page=2'] as $path => $expected) {
      $this->get($path);
      $response = $this->get($path);
      self::assertSame('HIT', $response->headers->get('X-Drupal-Cache'), $path);
      self::assertSame($expected, array_values(array_filter(self::readHead($response)['links'], static fn (array $link): bool => $link['rel'] === 'canonical'))[0]['href'], $path);
      self::assertSame($expected, self::meta(self::readHead($response))['og:url'], $path);
    }

    // A node whose Full template holds the paged listing keeps its page too.
    ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [$block('block_1')],
      'status' => TRUE,
    ])->save();
    $node = Node::create(['type' => 'article', 'title' => 'Archive', 'uid' => $this->author->id()]);
    $node->save();
    $head = self::readHead($this->get('/node/' . $node->id() . '?page=3'));
    self::assertSame('http://localhost/node/' . $node->id() . '?page=3', array_values(array_filter($head['links'], static fn (array $link): bool => $link['rel'] === 'canonical'))[0]['href']);
    self::assertSame('http://localhost/node/' . $node->id() . '?page=3', self::meta($head)['og:url']);
    // An out-of-range number makes no address of its own.
    self::assertSame('http://localhost/node/' . $node->id(), $canonical('/node/' . $node->id() . '?page=99999999999999999999999'));
  }

  /**
   * Requests a path as an anonymous visitor, through index.php if it says so.
   */
  private function getThrough(string $path): Response {
    $this->container->get('entity.memory_cache')->deleteAll();
    $server = str_starts_with($path, '/index.php') ? [
      'SCRIPT_NAME' => '/index.php',
      'SCRIPT_FILENAME' => DRUPAL_ROOT . '/index.php',
    ] : [];
    $response = $this->request(Request::create($path, 'GET', [], [], [], $server));
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), $path);
    return $response;
  }

  /**
   * Requests a path as an anonymous visitor.
   */
  private function get(string $path): Response {
    // A request starts without the entities an earlier one loaded, and so
    // without the referenced entities they hold.
    $this->container->get('entity.memory_cache')->deleteAll();
    $response = $this->request(Request::create($path));
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), $path);
    return $response;
  }

}
