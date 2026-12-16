<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Page;
use Drupal\canvas_metatag\Hook\CanvasMetatagHooks;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Extension\ModuleInstallerInterface;
use Drupal\metatag\Entity\MetatagDefaults;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\canvas_metatag\Traits\PolicyNamesTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Psr\Log\AbstractLogger;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tests that the Metatag module is silent where the head is ours.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(CanvasMetatagHooks::class)]
#[Group('canvas_metatag')]
final class MetatagCoexistenceTest extends CanvasKernelTestBase {

  use GenerateComponentConfigTrait;
  use PolicyNamesTrait;
  use RequestTrait;
  use SeoFixtureTrait;
  use UserCreationTrait;

  private const FROM_METATAG = 'From the Metatag module';

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_test_sdc',
    'node',
    'field',
    'page_cache',
    'dynamic_page_cache',
    'canvas_metatag',
    // Makes the head of the page its state names throw; nothing otherwise.
    'canvas_metatag_head_test',
  ];

  /**
   * What the canvas_metatag channel received.
   *
   * @var \Psr\Log\AbstractLogger&object{records: list<string>}
   */
  private AbstractLogger $log;

  /**
   * {@inheritdoc}
   */
  public function register(ContainerBuilder $container): void {
    parent::register($container);
    self::allowPageCaches($container);
    if ($container->hasDefinition('metatag.manager')) {
      $container->getDefinition('metatag.manager')->setClass(FailingMetatagManager::class);
    }
  }

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    if (!$this->container->get('extension.list.module')->exists('metatag')) {
      self::markTestSkipped('The metatag module is not in the codebase.');
    }
    $this->container->get('logger.factory')->addLogger($this->log = new class() extends AbstractLogger {

      /**
       * Every record of the canvas_metatag channel.
       *
       * @var list<string>
       */
      public array $records = [];

      /**
       * {@inheritdoc}
       */
      public function log($level, string|\Stringable $message, array $context = []): void {
        if (($context['channel'] ?? '') === 'canvas_metatag') {
          $this->records[] = strtr((string) $message, array_filter($context, is_scalar(...)));
        }
      }

    });
    $this->setUpSite();
    $this->generateComponentConfig();
    // Installed, not merely enabled: Canvas gives its pages a field of the
    // Metatag module, and the module ships the defaults it renders.
    $this->container->get(ModuleInstallerInterface::class)->install(['metatag']);
    // The node defaults have a description of their own, which wins over the
    // global one on nodes.
    foreach (['global', 'node'] as $id) {
      $defaults = MetatagDefaults::load($id);
      self::assertInstanceOf(MetatagDefaults::class, $defaults);
      $defaults->set('tags', ['description' => self::FROM_METATAG] + $defaults->get('tags'))->save();
    }
  }

  /**
   * Each tag once on what is ours; Metatag's output on what is not.
   */
  public function testCoexistence(): void {
    // The page carries values of the Metatag module, as a page edited before
    // this module was installed does.
    $page = $this->createPage([
      'metatags' => (string) json_encode([
        'title' => 'Metatag title',
        'description' => self::FROM_METATAG,
        'canonical_url' => 'https://metatag.example.com/x',
      ]),
    ]);
    $this->createTemplate(TRUE);
    $article = Node::create(['type' => 'article', 'title' => 'Hello']);
    $article->save();
    NodeType::create(['type' => 'note', 'name' => 'Note'])->save();
    $note = Node::create(['type' => 'note', 'title' => 'A note']);
    $note->save();

    foreach (['/pricing' => 'Pricing | Example', '/node/' . $article->id() => 'Hello | Example'] as $path => $title) {
      $html = $this->html($path);
      self::assertSame(1, substr_count($html, '<title>'), $path);
      self::assertStringContainsString("<title>$title</title>", $html, $path);
      self::assertSame(1, substr_count($html, 'rel="canonical"'), $path);
      self::assertStringContainsString('<link rel="canonical" href="http://localhost' . $path . '"', $html, $path);
      self::assertSame(1, substr_count($html, 'name="robots"'), $path);
      self::assertSame(1, substr_count($html, 'property="og:title"'), $path);
      self::assertSame(1, substr_count($html, 'application/ld+json'), $path);
      self::assertLessThanOrEqual(1, substr_count($html, 'name="description"'), $path);
      // Nothing of the Metatag module: not its values, not its own tags.
      self::assertStringNotContainsString(self::FROM_METATAG, $html, $path);
      self::assertStringNotContainsString('metatag.example.com', $html, $path);
      self::assertStringNotContainsString('rel="shortlink"', $html, $path);
      self::assertStringNotContainsString('name="title"', $html, $path);
    }
    self::assertStringContainsString('<meta name="description" content="Plans and prices for Example." />', $this->html('/pricing'));

    // A node we do not own keeps what the Metatag module gives it.
    $html = $this->html('/node/' . $note->id());
    self::assertStringContainsString('<meta name="description" content="' . self::FROM_METATAG . '" />', $html);
    self::assertStringNotContainsString('application/ld+json', $html);
    self::assertStringNotContainsString('property="og:title"', $html);

    // Its computed field and its tokens are empty for what is ours.
    $token = $this->container->get('token');
    $replace = static fn (ContentEntityInterface $entity): string => (string) $token->replace('[metatag:description]', [], [
      'entity' => $entity,
      'clear' => TRUE,
    ]);
    foreach ([Page::load($page->id()), Node::load($article->id())] as $owned) {
      self::assertInstanceOf(ContentEntityInterface::class, $owned);
      self::assertSame([], $owned->get('metatag')->getValue(), $owned->getEntityTypeId());
      self::assertSame('', $replace($owned), $owned->getEntityTypeId());
    }
    $note = Node::load($note->id());
    self::assertInstanceOf(ContentEntityInterface::class, $note);
    self::assertNotSame([], $note->get('metatag')->getValue());
    self::assertSame(self::FROM_METATAG, $replace($note));

    // The Page data form: no input of the Metatag module, whose title would
    // edit a value that no longer renders, and no built-in search preview.
    // Which of Canvas's own inputs stay is PageDataFormTest's.
    $this->setUpCurrentUser(permissions: ['access content', 'view media', Page::EDIT_PERMISSION, 'edit canvas metatag']);
    $form = $this->container->get('entity.form_builder')->getForm(Page::load($page->id()));
    self::assertFalse($form['metatags']['#access']);
    self::assertFalse($form['metatags']['widget'][0]['basic']['title']['#access']);
    self::assertFalse($form['seo_settings']['serp_preview']['#access']);
    $layout = self::decodeResponse($this->request(Request::create('/canvas/api/v0/layout/canvas_page/' . $page->id())));
    $names = array_keys($layout['entity_form_fields']);
    self::assertSame([], array_values(array_filter($names, static fn (string $name): bool => str_starts_with($name, 'metatags'))));
    self::assertContains('description[0][value]', $names);

    // The same for an editor who may not edit SEO settings.
    $this->setUpCurrentUser(permissions: ['access content', 'view media', Page::EDIT_PERMISSION]);
    $form = $this->container->get('entity.form_builder')->getForm(Page::load($page->id()));
    self::assertFalse($form['metatags']['#access']);
    self::assertFalse($form['seo_settings']['serp_preview']['#access']);
  }

  /**
   * Metatag's other tags pass through once, as the outermost layer.
   *
   * Head-output "Metatag's other tags are the outermost layer" and
   * "Metatag's sharing tags are left out"; headless-head reads the same
   * head (resolve()).
   */
  public function testPassThrough(): void {
    $code = self::verificationName();
    $this->setGlobalDefaults([
      self::metatagPlugin($code) => 'from-metatag',
      'theme_color' => '#0F8A7E',
      'og_image' => 'https://metatag.example.com/og.png',
      'og_image_url' => 'https://metatag.example.com/og-url.png',
      'og_title' => 'Metatag share title',
      'twitter_cards_image' => 'https://metatag.example.com/card.png',
      'twitter_cards_title' => 'Metatag card title',
      'image_src' => 'https://metatag.example.com/src.png',
      'refresh' => '5',
    ]);
    $page = $this->createPage();
    $off = ['tags' => [['element' => 'meta', 'attr' => 'name', 'key' => 'theme-color', 'off' => TRUE]]];
    $other = $this->createPage([
      'title' => 'Plans',
      'path' => ['alias' => '/plans'],
      'canvas_metatag' => json_encode($off),
    ]);

    $html = $this->html('/pricing');
    $rows = self::headRows(new Response($html));
    // Once each: Metatag's own output stays silent.
    self::assertSame(1, substr_count($html, 'name="' . $code . '"'));
    self::assertSame(1, substr_count($html, 'name="theme-color"'));
    self::assertContains(['name' => $code, 'content' => 'from-metatag'], $rows['meta']);
    self::assertContains(['name' => 'theme-color', 'content' => '#0F8A7E'], $rows['meta']);
    // Its sharing tags and its header-like tags are not.
    self::assertStringNotContainsString('metatag.example.com', $html);
    self::assertStringNotContainsString('Metatag share title', $html);
    self::assertStringNotContainsString('Metatag card title', $html);
    self::assertStringNotContainsString('http-equiv="refresh"', $html);
    self::assertStringNotContainsString('rel="image_src"', $html);
    // The same rows in the head every consumer copies, after the module's.
    $resolved = $this->resolver()->resolve(Page::load($page->id()));
    $meta = $resolved['head']['meta'];
    self::assertSame([$code, 'theme-color'], array_column(array_slice($meta, -2), 'name'));
    self::assertSame([
      ['list' => 'meta', 'index' => count($meta) - 2, 'source' => 'metatag'],
      ['list' => 'meta', 'index' => count($meta) - 1, 'source' => 'metatag'],
    ], $resolved['sources']);
    self::assertSame([$code, 'theme-color'], array_column($resolved['metatag'], 'key'));
    self::assertNotContains('image_src', array_column($resolved['head']['link'], 'rel'));

    // Turned off on one page: that page only.
    self::assertStringNotContainsString('name="theme-color"', $this->html('/plans'));
    self::assertStringContainsString('name="' . $code . '"', $this->html('/plans'));
    self::assertNotNull($other->id());
  }

  /**
   * Many sharing defaults never push the tags that pass out of the head.
   *
   * Metatag lists its tags by group, sharing tags before verification and
   * mobile tags: no cap may cut the list before the owned keys are left out.
   */
  public function testManyDefaults(): void {
    $code = self::verificationName();
    $this->setGlobalDefaults([]);
    $tags = [];
    foreach (array_keys($this->container->get('plugin.manager.metatag.tag')->getDefinitions()) as $id) {
      if (preg_match('/^(og_image|og_title|og_description|twitter_cards_(title|description|image))/', $id)) {
        $tags[$id] = 'https://metatag.example.com/' . $id;
      }
    }
    self::assertGreaterThanOrEqual(12, count($tags));
    // Each image key three times over: more than 20 owned rows first.
    foreach (['og_image', 'og_image_url', 'og_image_secure_url'] as $id) {
      $tags[$id] = implode(',', array_map(static fn (int $n): string => "https://metatag.example.com/$id-$n.png", range(1, 4)));
    }
    $this->setGlobalDefaults($tags + [self::metatagPlugin($code) => 'from-metatag', 'theme_color' => '#0F8A7E']);
    $page = $this->createPage();

    $rows = self::headRows(new Response($this->html('/pricing')))['meta'];
    self::assertContains(['name' => $code, 'content' => 'from-metatag'], $rows);
    self::assertContains(['name' => 'theme-color', 'content' => '#0F8A7E'], $rows);
    self::assertSame([$code, 'theme-color'], array_column($this->resolver()->resolve(Page::load($page->id()))['metatag'], 'key'));
  }

  /**
   * Metatag's default image, offered to administrators as the site's image.
   *
   * Seo-checks "A Metatag default image is offered as the site's image":
   * the state gives its address and the media item that holds its file.
   */
  public function testDefaultImage(): void {
    $this->createPage();
    $media = $this->createImage('Share card');
    $url = $this->imageOf($media)['url'];
    $editor = ['access content', 'view media', Page::EDIT_PERMISSION, 'edit canvas metatag'];
    $state = function () use ($editor): ?array {
      $this->setUpCurrentUser(permissions: [...$editor, 'administer canvas metatag']);
      return self::decodeResponse($this->request(Request::create('/canvas-metatag/api/state?entity_type=canvas_page&id=1')))['metatag_image'];
    };

    $this->setGlobalDefaults(['og_image' => $url]);
    self::assertSame(['url' => $url, 'media' => $media->uuid()], $state());
    // A token is no address yet.
    $this->setGlobalDefaults(['og_image' => '[node:field_image:entity:url]']);
    self::assertNull($state());
    // An address that is no file of a media item.
    $this->setGlobalDefaults(['og_image' => 'https://cdn.example.com/og.png']);
    self::assertSame(['url' => 'https://cdn.example.com/og.png', 'media' => NULL], $state());
    // The same path on another host is not this site's file.
    $elsewhere = preg_replace('#^(https?://)[^/]+#', '$1other.example.com', $url);
    $this->setGlobalDefaults(['og_image' => $elsewhere]);
    self::assertSame(['url' => $elsewhere, 'media' => NULL], $state());
    // The path alone is this site's file.
    $path = (string) parse_url($url, PHP_URL_PATH);
    $this->setGlobalDefaults(['og_image' => $path]);
    self::assertSame(['url' => $path, 'media' => $media->uuid()], $state());
    // An unpublished media item is not offered.
    $media->setUnpublished()->save();
    $this->forgetAccess();
    $this->setGlobalDefaults(['og_image' => $url]);
    self::assertSame(['url' => $url, 'media' => NULL], $state());
    // Editors are not told.
    $this->setUpCurrentUser(permissions: $editor);
    self::assertNull(self::decodeResponse($this->request(Request::create('/canvas-metatag/api/state?entity_type=canvas_page&id=1')))['metatag_image']);
  }

  /**
   * The site's code for a verification name wins over Metatag's.
   */
  public function testSiteCodeWins(): void {
    $code = self::verificationName();
    $this->setGlobalDefaults([self::metatagPlugin($code) => 'from-metatag']);
    $this->config('canvas_metatag.site')->set('identity.verification', [
      ['name' => $code, 'code' => 'from-the-site'],
    ])->save();
    $page = $this->createPage();
    $rows = array_values(array_filter(self::headRows(new Response($this->html('/pricing')))['meta'], static fn (array $row): bool => ($row['name'] ?? '') === $code));
    self::assertSame([['name' => $code, 'content' => 'from-the-site']], $rows);
    // The sheet still lists Metatag's, so that it can say the site replaced
    // it; Output names no Metatag row.
    $resolved = $this->resolver()->resolve(Page::load($page->id()));
    self::assertSame([$code], array_column($resolved['metatag'], 'key'));
    self::assertNotContains('metatag', array_column($resolved['sources'], 'source'));
  }

  /**
   * A per-visitor default drops Metatag's layer, never the head's caching.
   */
  public function testUserContextDropsLayer(): void {
    $this->setGlobalDefaults(['theme_color' => '#0F8A7E', 'keywords' => '[current-user:display-name]']);
    $this->createPage();
    $first = $this->request(Request::create('/pricing'));
    self::assertStringNotContainsString('name="theme-color"', (string) $first->getContent());
    self::assertStringNotContainsString('name="keywords"', (string) $first->getContent());
    self::assertStringContainsString('name="robots"', (string) $first->getContent());
    self::assertCount(1, $this->log->records);
    self::assertStringContainsString('depends on the visitor (user)', $this->log->records[0]);
    drupal_static_reset();
    self::assertSame('HIT', $this->request(Request::create('/pricing'))->headers->get('X-Drupal-Cache'));
  }

  /**
   * Metatag's tags that cannot pass are never generated.
   *
   * A visitor's token in its title (a key this module sets) is never
   * replaced, so it keeps the layer and logs nothing.
   */
  public function testOwnedTagsNotRead(): void {
    $this->setGlobalDefaults(['theme_color' => '#0F8A7E', 'title' => '[current-user:display-name] | [site:name]']);
    $this->createPage();
    self::assertStringContainsString('content="#0F8A7E"', $this->html('/pricing'));
    self::assertSame([], $this->log->records);
  }

  /**
   * A failure to read Metatag's tags costs those tags, never the head.
   */
  public function testFailureKeepsHead(): void {
    $this->setGlobalDefaults(['theme_color' => '#0F8A7E']);
    $this->createPage();
    \Drupal::state()->set('canvas_metatag_test.metatag_fails', TRUE);
    $html = $this->html('/pricing');
    self::assertStringNotContainsString('name="theme-color"', $html);
    self::assertStringContainsString('<title>Pricing | Example</title>', $html);
    self::assertStringContainsString('name="robots"', $html);
    self::assertCount(1, $this->log->records);
    self::assertStringContainsString('The tags of the Metatag module were left out', $this->log->records[0]);
  }

  /**
   * Metatag stays the fallback on a page whose head fails, and only there.
   *
   * Head-output "The Metatag module stays silent where the head is ours": "A
   * page whose head fails" and "The failing page recovers". Design D3, D4.
   */
  public function testResolverFailureKeepsMetatag(): void {
    // Canvas gives a page's Metatag values its own description: both pages
    // carry a Metatag value of their own, so that Metatag's output shows.
    $metatags = (string) json_encode(['description' => self::FROM_METATAG]);
    $pricing = $this->createPage(['metatags' => $metatags]);
    $this->createPage([
      'title' => 'About',
      'description' => 'Who we are.',
      'path' => ['alias' => '/about'],
      'metatags' => $metatags,
    ]);
    $from = '<meta name="description" content="' . self::FROM_METATAG . '" />';
    // Installing Metatag rebuilt the container, and its logger factory.
    $this->container->get('logger.factory')->addLogger($this->log);
    $state = \Drupal::state();
    $state->set('canvas_metatag_head_test', ['throw' => 'canvas_page:' . $pricing->id()]);

    $html = $this->html('/pricing');
    self::assertStringContainsString($from, $html);
    self::assertStringNotContainsString('property="og:title"', $html);
    self::assertStringNotContainsString('application/ld+json', $html);
    self::assertCount(1, $this->log->records);
    $html = $this->html('/about');
    self::assertStringContainsString('<meta name="description" content="Who we are." />', $html);
    self::assertStringContainsString('property="og:title"', $html);
    self::assertStringNotContainsString(self::FROM_METATAG, $html);
    self::assertSame(1, substr_count($html, 'rel="canonical"'));

    // The cause goes away, and no cache is cleared.
    $state->delete('canvas_metatag_head_test');
    $html = $this->html('/pricing');
    self::assertStringContainsString('<meta name="description" content="Plans and prices for Example." />', $html);
    self::assertStringNotContainsString(self::FROM_METATAG, $html);
    self::assertSame('HIT', $this->request(Request::create('/pricing'))->headers->get('X-Drupal-Cache'));

    // The page's entity build is in the render cache from that success; only
    // the two page caches are emptied. The page is served, and not cached.
    $state->set('canvas_metatag_head_test', ['throw' => 'canvas_page:' . $pricing->id()]);
    \Drupal::cache('page')->deleteAll();
    \Drupal::cache('dynamic_page_cache')->deleteAll();
    foreach ([1, 2] as $visit) {
      drupal_static_reset();
      $response = $this->request(Request::create('/pricing'));
      self::assertSame(200, $response->getStatusCode(), (string) $visit);
      self::assertSame('UNCACHEABLE (response policy)', $response->headers->get('X-Drupal-Cache'), (string) $visit);
      self::assertSame('UNCACHEABLE (poor cacheability)', $response->headers->get('X-Drupal-Dynamic-Cache'), (string) $visit);
      self::assertStringContainsString($from, (string) $response->getContent());
    }
    $state->delete('canvas_metatag_head_test');

    // Re-entry (design D3): a default that passes into the head reads
    // Metatag's own value for the same page while that head is built. The
    // pending outcome keeps head() from building it again.
    self::assertArrayHasKey('metatags', $this->container->get('token')->getInfo()['tokens']['canvas_page']);
    $this->setGlobalDefaults(['abstract' => '[canvas_page:metatags:description]']);
    $this->log->records = [];
    $html = $this->html('/about');
    self::assertStringContainsString('<meta name="description" content="Who we are." />', $html);
    self::assertStringContainsString('property="og:title"', $html);
    // The token read Metatag's values for an owned page: none.
    self::assertStringNotContainsString(self::FROM_METATAG, $html);
    self::assertSame([], $this->log->records);
  }

  /**
   * Metatag's front page defaults count on the owned front page only.
   *
   * Head-output "Metatag's front page defaults count on the front page".
   */
  public function testFrontDefaults(): void {
    $code = self::verificationName();
    $this->setGlobalDefaults([]);
    $front = MetatagDefaults::load('front');
    self::assertInstanceOf(MetatagDefaults::class, $front);
    $front->set('tags', [self::metatagPlugin($code) => 'front-code'])->save();
    // As the module merges them on its front page, the type's defaults are
    // not used there; every other page of the type gets them.
    $type = MetatagDefaults::load('canvas_page') ?? MetatagDefaults::create(['id' => 'canvas_page', 'label' => 'Page']);
    $type->set('tags', [self::metatagPlugin($code) => 'type-code'])->set('status', TRUE)->save();
    $home = $this->createPage(['title' => 'Home', 'path' => ['alias' => '/home']]);
    $about = $this->createPage(['title' => 'About', 'path' => ['alias' => '/about']]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    $codes = fn (Page $page): array => array_column(array_filter($this->resolver()->resolve($page)['head']['meta'], static fn (array $row): bool => ($row['name'] ?? '') === $code), 'content');

    // Coupled, and in the head the content API sends.
    self::assertStringContainsString('<meta name="' . $code . '" content="front-code" />', $this->html('/'));
    self::assertSame(['front-code'], $codes(Page::load($home->id())));
    self::assertStringNotContainsString('front-code', $this->html('/about'));
    self::assertSame(['type-code'], $codes(Page::load($about->id())));

    // Editing the front page defaults makes the cached front page stale.
    $cid = 'http://localhost/:';
    self::assertNotFalse(\Drupal::cache('page')->get($cid));
    $front->set('tags', [self::metatagPlugin($code) => 'new-code'])->save();
    self::assertFalse(\Drupal::cache('page')->get($cid));
    drupal_static_reset();
    $this->container->get('request_stack')->push(Request::create('/'));
    self::assertSame(['new-code'], $codes(Page::load($home->id())));
    $this->container->get('request_stack')->pop();
  }

  /**
   * A change to Metatag's defaults reaches a cached owned page.
   */
  public function testDefaultsInvalidate(): void {
    $this->setGlobalDefaults(['theme_color' => '#0F8A7E']);
    $this->createPage();
    self::assertStringContainsString('content="#0F8A7E"', $this->html('/pricing'));
    self::assertSame('HIT', $this->request(Request::create('/pricing'))->headers->get('X-Drupal-Cache'));
    // The cached page depends on Metatag's defaults: a save makes it stale.
    // (The kernel harness's page cache middleware keeps serving its own
    // copy, so staleness is read from the cache bin; the head itself is
    // rebuilt with the new value.)
    $cid = 'http://localhost/pricing:';
    $cached = \Drupal::cache('page')->get($cid);
    self::assertNotFalse($cached);
    self::assertContains('config:metatag_defaults_list', $cached->tags);
    $this->setGlobalDefaults(['theme_color' => '#112233']);
    self::assertFalse(\Drupal::cache('page')->get($cid));
    $page = Page::load(1);
    self::assertInstanceOf(Page::class, $page);
    $meta = array_column($this->resolver()->resolve($page)['head']['meta'], 'content', 'name');
    self::assertSame('#112233', $meta['theme-color']);
  }

  /**
   * Sets tags of Metatag's global defaults, with the submodules they need.
   */
  private function setGlobalDefaults(array $tags): void {
    $this->container->get(ModuleInstallerInterface::class)->install([
      'metatag_verification',
      'metatag_mobile',
      'metatag_open_graph',
      'metatag_twitter_cards',
    ]);
    $defaults = MetatagDefaults::load('global');
    self::assertInstanceOf(MetatagDefaults::class, $defaults);
    $defaults->set('tags', $tags + $defaults->get('tags'))->save();
    // The installs rebuilt the container, and its logger factory.
    $this->container->get('logger.factory')->addLogger($this->log);
  }

  /**
   * The HTML an anonymous visitor gets for a path.
   *
   * The Metatag module keeps the tags of the page in a static variable, which
   * lives as long as the request in production and as long as the test here.
   */
  private function html(string $path): string {
    drupal_static_reset();
    return (string) $this->request(Request::create($path))->getContent();
  }

}
