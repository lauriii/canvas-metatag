<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Component;
use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas\Entity\Page;
use Drupal\canvas\Entity\PageRegion;
use Drupal\canvas\Plugin\Canvas\ComponentSource\Marker;
use Drupal\canvas_metatag\Hook\PublisherHooks;
use Drupal\canvas_metatag\Publisher;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\Logger\RfcLogLevel;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Psr\Log\AbstractLogger;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Profiles and email that follow the footer on the front page.
 *
 * Site-seo "Profiles and email can follow the site's components"; head-output
 * "A linked identity invalidates heads only when it changes".
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(Publisher::class)]
#[CoversClass(PublisherHooks::class)]
#[Group('canvas_metatag')]
final class IdentityLinkTest extends CanvasKernelTestBase {

  use GenerateComponentConfigTrait;
  use RequestTrait;
  use SeoFixtureTrait;
  use UserCreationTrait;

  /**
   * The footer instance on the front page.
   */
  private const FOOTER = 'f0f0f0f0-0000-4000-8000-000000000001';

  /**
   * The hero instance on the front page.
   */
  private const HERO = 'f0f0f0f0-0000-4000-8000-000000000002';

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_test_sdc',
    'canvas_metatag_footer_test',
    'node',
    'field',
    'link',
    'page_cache',
    'dynamic_page_cache',
    'canvas_metatag',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->setUpSite();
    $this->installSchema('user', ['users_data']);
    $this->generateComponentConfig();
  }

  /**
   * {@inheritdoc}
   */
  public function register(ContainerBuilder $container): void {
    parent::register($container);
    self::allowPageCaches($container);
  }

  /**
   * Two hosts of the profile list: the test names none itself.
   *
   * @return list<string>
   *   Profile addresses on the first two listed hosts.
   */
  private static function profiles(): array {
    $hosts = json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/data/profile-hosts.json'), TRUE)['hosts'];
    return ["https://{$hosts[0]}/humanify", "https://www.{$hosts[1]}/humanify"];
  }

  /**
   * The footer: four links, an email link and a copyright line.
   */
  private static function footer(string $first, string $third = 'https://partner-agency.example.net/', string $fourth = 'internal:/privacy'): array {
    $link = static fn (string $uri): array => ['uri' => $uri, 'options' => []];
    return self::placed(self::FOOTER, 'sdc.canvas_metatag_footer_test.footer', [
      'first' => $link($first),
      'second' => $link(self::profiles()[1]),
      'third' => $link($third),
      'fourth' => $link($fourth),
      'email' => $link('mailto:hello@example.com'),
      'copyright' => '© 2025–2026 Humanify Example Ventures Inc.',
    ]);
  }

  /**
   * Profiles that follow some link props of one component.
   */
  private static function follows(string $source, string $uuid, string ...$props): array {
    $link = static fn (string $prop): array => ['source' => $source, 'uuid' => $uuid, 'prop' => $prop];
    return ['links' => array_map($link, $props)];
  }

  /**
   * A footer component that links one address, in its first link.
   */
  private static function button(string $uuid, string $url): array {
    return self::placed($uuid, 'sdc.canvas_metatag_footer_test.footer', ['first' => ['uri' => $url, 'options' => []]]);
  }

  /**
   * The front page's tree: a hero heading and the footer.
   */
  private static function tree(string $hero, string $first): array {
    return [
      self::placed(self::HERO, 'sdc.canvas_test_sdc.heading', ['text' => $hero, 'element' => 'h1']),
      self::footer($first),
    ];
  }

  /**
   * The footer's links: two ticked, a partner unticked, the site's absent.
   *
   * Site-seo "Footer links" and "The legal name is proposed, never applied".
   */
  public function testFooterLinks(): void {
    self::assertInstanceOf(Component::class, Component::load('sdc.canvas_metatag_footer_test.footer'));
    [$one, $two] = self::profiles();
    $home = $this->createPage([
      'title' => 'Home',
      'path' => ['alias' => '/home'],
      'components' => self::tree('Welcome', $one),
    ]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    $publisher = $this->container->get(Publisher::class);
    $footer = $publisher->components('en');
    self::assertCount(1, $footer);
    self::assertSame('front_page', $footer[0]['source']);
    self::assertSame([self::FOOTER, 'Footer'], [$footer[0]['uuid'], $footer[0]['label']]);
    $link = static fn (string $prop, string $url, bool $profile, bool $offered, ?string $email = NULL): array => [
      'prop' => $prop,
      'url' => $url,
      'profile' => $profile,
      'offered' => $offered,
      'email' => $email,
    ];
    self::assertSame([
      $link('first', $one, TRUE, TRUE),
      $link('second', $two, TRUE, TRUE),
      $link('third', 'https://partner-agency.example.net/', FALSE, TRUE),
      $link('email', 'mailto:hello@example.com', FALSE, FALSE, 'hello@example.com'),
    ], $footer[0]['links']);
    // Proposed, never stored.
    self::assertSame('Humanify Example Ventures Inc.', $footer[0]['legal']);
    self::assertSame('', $this->config('canvas_metatag.site')->get('identity.legal_name') ?? '');
    // The dialog gets them for administrators only.
    $state = fn (): array => json_decode((string) $this->get('/canvas-metatag/api/state')->getContent(), TRUE, 512, JSON_THROW_ON_ERROR);
    $this->setUpCurrentUser(permissions: ['access content', 'edit canvas metatag']);
    self::assertSame([], $state()['publisher']);
    $this->setUpCurrentUser(permissions: ['access content', 'edit canvas metatag', 'administer canvas metatag']);
    self::assertSame($footer, $state()['publisher']);

    // Linked: only the ticked links are the publisher's profiles; the email
    // is the mailto: link's address.
    $this->config('canvas_metatag.site')->set('identity.links', [
      'same_as' => self::follows('front_page', self::FOOTER, 'first', 'second'),
      'email' => ['source' => 'front_page', 'uuid' => self::FOOTER, 'prop' => 'email'],
    ])->set('identity.same_as', ['https://typed.example.org/old'])->save();
    // An editor who may not change Site reads the followed links as they
    // ship, and nothing else to choose from.
    $this->setUpCurrentUser(permissions: ['access content', 'edit canvas metatag']);
    self::assertSame([
      ['links' => [$footer[0]['links'][0], $footer[0]['links'][1], $footer[0]['links'][3]], 'legal' => NULL] + $footer[0],
    ], $state()['publisher']);
    $pricing = $this->createPage();
    $identity = self::graph($this->resolver()->resolve($pricing)['head'])['identity'];
    self::assertSame([$one, $two], $identity['sameAs']);
    self::assertSame('hello@example.com', $identity['email']);

    // What ships is the same whichever host computes it: seen from a
    // partner's host (a domain alias, say), the menu there does not offer
    // the partner's link, yet a hand-ticked partner still ships.
    $links = [
      'same_as' => self::follows('front_page', self::FOOTER, 'first', 'third') + ['hosts' => ['partner-agency.example.net']],
    ];
    $stack = $this->container->get('request_stack');
    $stack->push(Request::create('https://partner-agency.example.net/'));
    self::assertNotContains('third', array_column($publisher->components('en')[0]['links'], 'prop'));
    self::assertSame([$one, 'https://partner-agency.example.net/'], $publisher->linked($links, 'en', new CacheableMetadata())['same_as']);
    $stack->pop();

    // A front page visitors may not view gives nothing: its links never
    // reach a head.
    Page::load($home->id())->setUnpublished()->save();
    self::assertSame([], $publisher->components('en'));
    $identity = self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0];
    self::assertArrayNotHasKey('sameAs', $identity);
    self::assertArrayNotHasKey('email', $identity);
  }

  /**
   * The derived values are cached under one tag, invalidated on change only.
   *
   * Head-output "A front page edit that does not touch the footer" and "A
   * footer profile changes"; site-seo "A footer edit".
   */
  public function testInvalidation(): void {
    [$one] = self::profiles();
    $home = $this->createPage([
      'title' => 'Home',
      'path' => ['alias' => '/home'],
      'components' => self::tree('Welcome', $one),
    ]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    $this->config('canvas_metatag.site')->set('identity.links', [
      'same_as' => self::follows('front_page', self::FOOTER, 'first', 'second'),
    ])->save();
    $this->createPage();
    $same_as = fn (): array => self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0]['sameAs'] ?? [];
    self::assertSame(self::profiles(), $same_as());
    self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'));
    // The head carries the identity's tag, never the front page's.
    $tags = $this->resolver()->resolve(Page::load(2))['cacheability']->getCacheTags();
    self::assertContains(Publisher::TAG, $tags);
    self::assertNotContains('canvas_page:' . $home->id(), $tags);

    // A new hero: /pricing stays cached.
    Page::load($home->id())->set('components', self::tree('Welcome to the studio', $one))->save();
    self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'));
    // After a cache rebuild empties the derived values, a save that changes
    // no followed link still leaves it cached: no head was built from a
    // value that was not kept.
    $this->container->get('cache.default')->deleteAll();
    Page::load($home->id())->set('components', self::tree('Welcome, again', $one))->save();
    self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'));

    // A footer profile changes: /pricing is built again, with the new link.
    $moved = str_replace('/humanify', '/humanify-studio', $one);
    Page::load($home->id())->set('components', self::tree('Welcome to the studio', $moved))->save();
    $response = $this->get('/pricing');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    self::assertSame($moved, $same_as()[0]);

    // A ticked link moved to a partner's site is never a profile: it
    // leaves sameAs, and /pricing is built again.
    Page::load($home->id())->set('components', self::tree('Welcome to the studio', 'https://partner-agency.example.net/team'))->save();
    $response = $this->get('/pricing');
    self::assertSame('MISS', $response->headers->get('X-Drupal-Cache'));
    self::assertSame([self::profiles()[1]], $same_as());
  }

  /**
   * The footer in the page's chrome: the same cache, refreshed on its save.
   *
   * Site-seo "Profiles and email can follow the site's components" (a page
   * region or variant); head-output "A linked identity invalidates heads
   * only when it changes".
   */
  public function testRegionLinks(): void {
    [$one, $two] = self::profiles();
    $hosts = json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/data/profile-hosts.json'), TRUE)['hosts'];
    // A network's own home page, and a link on the site's own host.
    $network = "https://www.{$hosts[0]}";
    $own = 'http://localhost/contact';
    $home = $this->createPage([
      'title' => 'Home',
      'path' => ['alias' => '/home'],
      'components' => [self::placed(self::HERO, 'sdc.canvas_test_sdc.heading', ['text' => 'Welcome', 'element' => 'h1'])],
    ]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    $variant = $this->createChrome([self::footer($one, $network, $own)]);
    $chrome = fn (string $first, string $fourth): array => [
      self::footer($first, $network, $fourth),
      self::placed('cccccccc-0000-4000-8000-000000000001', Marker::PAGE_CONTENT_COMPONENT_ID),
    ];

    $footer = $this->container->get(Publisher::class)->components('en');
    self::assertCount(1, $footer);
    self::assertSame(['region', self::FOOTER], [$footer[0]['source'], $footer[0]['uuid']]);
    // A network's home page is the network, never the publisher, and a
    // link on the site's own host is nobody's profile: neither is offered.
    self::assertSame(['first' => TRUE, 'second' => TRUE, 'email' => FALSE], array_column($footer[0]['links'], 'profile', 'prop'));

    $this->config('canvas_metatag.site')->set('identity.links', [
      'same_as' => self::follows('region', self::FOOTER, 'first', 'second'),
    ])->save();
    $this->createPage();
    $same_as = fn (): array => self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0]['sameAs'] ?? [];
    self::assertSame([$one, $two], $same_as());
    self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'));
    // Every page renders in its chrome, so a chrome save rebuilds pages
    // anyway: what is proven here is that the identity's tag, which heads
    // elsewhere (headless) depend on, moves only when a followed link does.
    $checksum = fn (): int|string => $this->container->get('cache_tags.invalidator.checksum')->getCurrentChecksum([Publisher::TAG]);
    $before = $checksum();

    // A variant save that changes no followed link: the tag stays.
    $variant->setComponentTree($chrome($one, 'http://localhost/imprint'))->save();
    self::assertSame($before, $checksum());

    // A followed link changes in the variant: the tag moves, and heads
    // carry the new link.
    $moved = str_replace('/humanify', '/humanify-studio', $one);
    $variant->setComponentTree($chrome($moved, 'http://localhost/imprint'))->save();
    self::assertNotSame($before, $checksum());
    self::assertSame([$moved, $two], $same_as());

    // The default theme's page regions, without a variant. The region is
    // set up before the switch, so the switch alone changes what the
    // footer gives: the tag moves with no region or variant save.
    $this->container->get('theme_installer')->install(['stark']);
    $region = PageRegion::create([
      'theme' => 'stark',
      'region' => 'sidebar_first',
      'component_tree' => [self::footer($one, $network, $own)],
    ]);
    $region->save();
    $before = $checksum();
    $this->config('system.theme')->set('default', 'stark')->save();
    $this->config('canvas.settings')->set('default_page_variant', NULL)->save();
    self::assertNotSame($before, $checksum());
    self::assertSame('region', $this->container->get(Publisher::class)->components('en')[0]['source']);
    self::assertSame([$one, $two], $same_as());
    // A region save refreshes the value too.
    $before = $checksum();
    $region->setComponentTree([self::footer($one, $network, 'http://localhost/imprint')])->save();
    self::assertSame($before, $checksum());
    $region->setComponentTree([self::footer($moved, $network, $own)])->save();
    self::assertNotSame($before, $checksum());
    self::assertSame([$moved, $two], $same_as());
  }

  /**
   * Profiles that follow one link in each of two components.
   *
   * Site-seo "A profile in each of two components"; head-output "A linked
   * identity invalidates heads only when it changes", per followed link.
   */
  public function testSeparateComponents(): void {
    [$one, $two] = self::profiles();
    $first = 'f0f0f0f0-0000-4000-8000-000000000011';
    $second = 'f0f0f0f0-0000-4000-8000-000000000012';
    $partner = 'f0f0f0f0-0000-4000-8000-000000000013';
    $home = $this->createPage([
      'title' => 'Home',
      'path' => ['alias' => '/home'],
      'components' => [self::placed(self::HERO, 'sdc.canvas_test_sdc.heading', ['text' => 'Welcome', 'element' => 'h1'])],
    ]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    // One component per profile, and a partner's, in a page variant.
    $chrome = fn (string $second_url, string $partner_url = 'https://partner-agency.example.net/'): array => [
      self::button($first, $one),
      self::button($second, $second_url),
      self::button($partner, $partner_url),
      self::placed('cccccccc-0000-4000-8000-000000000001', Marker::PAGE_CONTENT_COMPONENT_ID),
    ];
    $variant = $this->createChrome();
    $variant->setComponentTree($chrome($two))->save();
    $publisher = $this->container->get(Publisher::class);
    self::assertSame([[$first, 'first'], [$second, 'first'], [$partner, 'first']], array_map(
      static fn (array $component): array => [$component['uuid'], ...array_column($component['links'], 'prop')],
      $publisher->components('en'),
    ));

    // Both followed: every page names both.
    $this->config('canvas_metatag.site')->set('identity.links', [
      'same_as' => [
        'links' => [
          ['source' => 'region', 'uuid' => $first, 'prop' => 'first'],
          ['source' => 'region', 'uuid' => $second, 'prop' => 'first'],
        ],
      ],
    ])->save();
    $this->createPage();
    $same_as = fn (): array => self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0]['sameAs'] ?? [];
    self::assertSame([$one, $two], $same_as());
    self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'));
    // Every page renders in its chrome, so a chrome save rebuilds pages
    // anyway: the identity's tag, which heads elsewhere (headless) depend
    // on, is what moves only when a followed link does.
    $checksum = fn (): int|string => $this->container->get('cache_tags.invalidator.checksum')->getCurrentChecksum([Publisher::TAG]);
    $before = $checksum();

    // A save that changes neither followed link (only the partner's): the
    // tag stays.
    $variant->setComponentTree($chrome($two, 'https://partner-agency.example.net/work'))->save();
    self::assertSame($before, $checksum());

    // One of them changes: the tag moves, and /pricing is built again with
    // the new link beside the other.
    $moved = str_replace('/humanify', '/humanify-studio', $two);
    $variant->setComponentTree($chrome($moved))->save();
    self::assertNotSame($before, $checksum());
    self::assertSame('MISS', $this->get('/pricing')->headers->get('X-Drupal-Cache'));
    self::assertSame([$one, $moved], $same_as());

    // Both buttons link one profile, written two ways: one address ships,
    // the first copy's, as the dialog ticks it once.
    $variant->setComponentTree($chrome('http://WWW.' . strtoupper(parse_url($one, PHP_URL_HOST)) . '/humanify/'))->save();
    self::assertSame([$one], $same_as());
    // A path in other capitals is another handle on some networks: both ship.
    $capitals = str_replace('/humanify', '/Humanify', $one);
    $variant->setComponentTree($chrome($capitals))->save();
    self::assertSame([$one, $capitals], $same_as());
  }

  /**
   * Profiles stored in the earlier shape, before the database updates run.
   *
   * Site-seo "A stored link from before": two props of one component, from
   * stored configuration or an import, still ship both links.
   */
  public function testEarlierShape(): void {
    [$one, $two] = self::profiles();
    $home = $this->createPage([
      'title' => 'Home',
      'path' => ['alias' => '/home'],
      'components' => self::tree('Welcome', $one),
    ]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    // Written as an import of an earlier export writes it: no update run.
    $storage = $this->container->get('config.storage');
    $data = $storage->read('canvas_metatag.site');
    $data['identity']['links']['same_as'] = [
      'source' => 'front_page',
      'uuid' => self::FOOTER,
      'props' => ['first', 'second'],
    ];
    $storage->write('canvas_metatag.site', $data);
    $this->container->get('config.factory')->reset('canvas_metatag.site');
    $logger = new class() extends AbstractLogger {

      /**
       * Warnings and worse.
       *
       * @var list<string>
       */
      public array $logged = [];

      /**
       * {@inheritdoc}
       */
      public function log($level, string|\Stringable $message, array $context = []): void {
        if ($level <= RfcLogLevel::WARNING) {
          $this->logged[] = strtr((string) $message, array_map('strval', array_filter($context, 'is_scalar')));
        }
      }

    };
    $this->container->get('logger.factory')->addLogger($logger);

    $this->createPage();
    $same_as = fn (): array => self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0]['sameAs'] ?? [];
    self::assertSame([$one, $two], $same_as());
    // A front page save reads the followed links again, as they are stored.
    $moved = str_replace('/humanify', '/humanify-studio', $one);
    Page::load($home->id())->set('components', self::tree('Welcome', $moved))->save();
    self::assertSame([$moved, $two], $same_as());
    self::assertSame([], $logger->logged);
  }

  /**
   * A node front page: the footer is in the content template it renders with.
   *
   * Head-output "A linked identity invalidates heads only when it changes"
   * (the content template a node front page renders with).
   */
  public function testTemplateLinks(): void {
    [$one, $two] = self::profiles();
    $template = ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [self::footer($one)],
      'status' => TRUE,
    ]);
    $template->save();
    $home = Node::create(['type' => 'article', 'title' => 'Home', 'uid' => $this->author->id(), 'status' => 1]);
    $home->save();
    $this->config('system.site')->set('page.front', '/node/' . $home->id())->save();
    $publisher = $this->container->get(Publisher::class);
    self::assertTrue($publisher->isFront($home));
    $footer = $publisher->components('en');
    self::assertSame(['front_page', self::FOOTER], [$footer[0]['source'], $footer[0]['uuid']]);

    $this->config('canvas_metatag.site')->set('identity.links', [
      'same_as' => self::follows('front_page', self::FOOTER, 'first', 'second'),
    ])->save();
    $this->createPage();
    $same_as = fn (): array => self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0]['sameAs'] ?? [];
    self::assertSame([$one, $two], $same_as());
    $checksum = fn (): int|string => $this->container->get('cache_tags.invalidator.checksum')->getCurrentChecksum([Publisher::TAG]);
    $before = $checksum();

    // A template save that changes no followed link: the tag stays.
    $template->setComponentTree([self::footer($one, 'https://partner-agency.example.net/', 'internal:/imprint')])->save();
    self::assertSame($before, $checksum());

    // A followed link changes in the template: the tag moves, and heads
    // carry the new link.
    $moved = str_replace('/humanify', '/humanify-studio', $one);
    $template->setComponentTree([self::footer($moved)])->save();
    self::assertNotSame($before, $checksum());
    self::assertSame([$moved, $two], $same_as());
  }

  /**
   * A link the footer follows from another entity: its save refreshes it.
   *
   * Head-output "A linked identity invalidates heads only when it changes":
   * a referenced entity's save or unpublishing reads the values again.
   */
  public function testReferencedLinks(): void {
    [$one, $two] = self::profiles();
    NodeType::create(['type' => 'person', 'name' => 'Person'])->save();
    FieldStorageConfig::create([
      'field_name' => 'field_site',
      'entity_type' => 'node',
      'type' => 'link',
    ])->save();
    FieldConfig::create([
      'field_name' => 'field_site',
      'entity_type' => 'node',
      'bundle' => 'person',
      'label' => 'Site',
    ])->save();
    FieldStorageConfig::create([
      'field_name' => 'field_writer',
      'entity_type' => 'node',
      'type' => 'entity_reference',
      'settings' => ['target_type' => 'node'],
    ])->save();
    FieldConfig::create([
      'field_name' => 'field_writer',
      'entity_type' => 'node',
      'bundle' => 'article',
      'label' => 'Writer',
      'settings' => ['handler' => 'default:node', 'handler_settings' => ['target_bundles' => ['person' => 'person']]],
    ])->save();
    $person = Node::create([
      'type' => 'person',
      'title' => 'Ada',
      'uid' => $this->author->id(),
      'status' => 1,
      'field_site' => ['uri' => $one],
    ]);
    $person->save();
    // The footer's first link is the writer's site.
    ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [
        self::placed(self::FOOTER, 'sdc.canvas_metatag_footer_test.footer', [
          'first' => [
            'sourceType' => 'entity-field',
            'expression' => 'ℹ︎␜entity:node:article␝field_writer␞␟entity␜␜entity:node:person␝field_site␞␟uri',
          ],
          'second' => ['uri' => $two, 'options' => []],
        ]),
      ],
      'status' => TRUE,
    ])->save();
    $home = Node::create([
      'type' => 'article',
      'title' => 'Home',
      'uid' => $this->author->id(),
      'status' => 1,
      'field_writer' => $person->id(),
    ]);
    $home->save();
    $this->config('system.site')->set('page.front', '/node/' . $home->id())->save();
    $this->config('canvas_metatag.site')->set('identity.links', [
      'same_as' => self::follows('front_page', self::FOOTER, 'first', 'second'),
    ])->save();
    $this->createPage();
    $same_as = fn (): array => self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0]['sameAs'] ?? [];
    self::assertSame([$one, $two], $same_as());
    $checksum = fn (): int|string => $this->container->get('cache_tags.invalidator.checksum')->getCurrentChecksum([Publisher::TAG]);

    // The writer's site moves: the tag moves, and heads carry the new link.
    $before = $checksum();
    $moved = str_replace('/humanify', '/humanify-studio', $one);
    Node::load($person->id())->set('field_site', ['uri' => $moved])->save();
    self::assertNotSame($before, $checksum());
    self::assertSame([$moved, $two], $same_as());

    // Unpublished, visitors may not see it: it leaves sameAs.
    $before = $checksum();
    Node::load($person->id())->setUnpublished()->save();
    self::assertNotSame($before, $checksum());
    self::assertSame([$two], $same_as());
  }

  /**
   * Requests a path as an anonymous visitor.
   */
  private function get(string $path): Response {
    // A request starts without the entities an earlier one loaded.
    $this->container->get('entity.memory_cache')->deleteAll();
    $response = $this->request(Request::create($path));
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), $path);
    return $response;
  }

  /**
   * A copyright line names the legal name after the years.
   */
  public function testLegalName(): void {
    self::assertSame('Humanify Example Ventures Inc.', Publisher::legalName('&copy; 2025-2026 Humanify Example Ventures Inc.'));
    self::assertSame('Example Oy', Publisher::legalName('© 2026 Example Oy. All rights reserved.'));
    self::assertSame('Example Ltd.', Publisher::legalName('Copyright (c) 2019–present Example Ltd.'));
    self::assertSame('Example Oy', Publisher::legalName('Copyright 2026 Example Oy'));
    self::assertNull(Publisher::legalName('Made with care in Tampere'));
    self::assertNull(Publisher::legalName('© 2026'));
    // Years alone name nobody: never a piece of the range.
    self::assertNull(Publisher::legalName('© 2025–2026'));
    self::assertNull(Publisher::legalName('Copyright © 2025 - present'));
    self::assertNull(Publisher::legalName('Copyright 2025 - present'));
    // The full stop of a company form before "All rights reserved" stays.
    self::assertSame('Acme Inc.', Publisher::legalName('©2026 Acme Inc. All rights reserved.'));
    self::assertSame('Acme', Publisher::legalName('© 2026 Acme, all rights reserved'));
    // Only a line that starts with the sign, and only to its first sentence.
    self::assertNull(Publisher::legalName('We respect copyright law and fair use.'));
    self::assertSame('Example Oy', Publisher::legalName('© 2026 Example Oy. Made with care in Tampere.'));
    self::assertSame('Example Inc.', Publisher::legalName('<p>Made with care.</p><p>© 2026 Example Inc. Made in Tampere.</p>'));
    self::assertNull(Publisher::legalName('Copyright law is older than any of us.'));
  }

}
