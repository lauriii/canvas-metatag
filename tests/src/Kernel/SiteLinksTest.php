<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Component;
use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas\Entity\Page;
use Drupal\canvas\Entity\PageRegion;
use Drupal\canvas\Plugin\Canvas\ComponentSource\Marker;
use Drupal\canvas_metatag\Publisher;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\language\Entity\ConfigurableLanguage;
use Drupal\node\Entity\Node;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\content_translation\Traits\ContentTranslationTestTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * What the site's own components link, read for Site's suggestions.
 *
 * Site-seo "Site suggests profiles from the site's own links", "Site suggests
 * an email from the site's own links", "Saved profiles and email never
 * follow the site's links" and "The legal name is proposed, never applied".
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(Publisher::class)]
#[Group('canvas_metatag')]
final class SiteLinksTest extends CanvasKernelTestBase {

  use ContentTranslationTestTrait;
  use GenerateComponentConfigTrait;
  use RequestTrait;
  use SeoFixtureTrait;
  use UserCreationTrait;

  /**
   * The footer instance.
   */
  private const FOOTER = 'f0f0f0f0-0000-4000-8000-000000000001';

  /**
   * The hero instance on the front page.
   */
  private const HERO = 'f0f0f0f0-0000-4000-8000-000000000002';

  /**
   * A second footer instance: a footer of separate buttons.
   */
  private const BUTTON = 'f0f0f0f0-0000-4000-8000-000000000003';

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
   * Profile addresses on hosts of the profile list: the test names none.
   *
   * @return list<string>
   *   A profile on each of the first three listed hosts.
   */
  private static function profiles(): array {
    $hosts = json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/data/profile-hosts.json'), TRUE)['hosts'];
    return ["https://{$hosts[0]}/humanify", "https://www.{$hosts[1]}/humanify", "https://{$hosts[2]}/humanify-fi"];
  }

  /**
   * The footer: four links, an email link and a copyright line.
   */
  private static function footer(string $first, string $third = 'https://partner-agency.example.net/', string $fourth = 'internal:/privacy', string $uuid = self::FOOTER, ?string $second = NULL): array {
    $link = static fn (string $uri): array => ['uri' => $uri, 'options' => []];
    return self::placed($uuid, 'sdc.canvas_metatag_footer_test.footer', [
      'first' => $link($first),
      'second' => $link($second ?? self::profiles()[1]),
      'third' => $link($third),
      'fourth' => $link($fourth),
      'email' => $link('mailto:hello@example.com'),
      'copyright' => '© 2025–2026 Humanify Example Ventures Inc.',
    ]);
  }

  /**
   * A front page with a hero heading and the footer.
   */
  private function createHome(string $first): Page {
    $home = $this->createPage([
      'title' => 'Home',
      'path' => ['alias' => '/home'],
      'components' => [
        self::placed(self::HERO, 'sdc.canvas_test_sdc.heading', ['text' => 'Welcome', 'element' => 'h1']),
        self::footer($first),
      ],
    ]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    return $home;
  }

  /**
   * What is suggested from the footer: its profiles, email and legal name.
   *
   * Site-seo "What is never suggested", "An unpublished front page" and
   * "The legal name is proposed, never applied".
   */
  public function testFooterLinks(): void {
    self::assertInstanceOf(Component::class, Component::load('sdc.canvas_metatag_footer_test.footer'));
    [$one, $two] = self::profiles();
    $home = $this->createHome($one);
    $publisher = $this->container->get(Publisher::class);
    // The partner agency and /privacy are absent: only profile pages and
    // mailto: links are read.
    self::assertSame([
      [
        'source' => 'front_page',
        'links' => [
          ['url' => $one, 'profile' => TRUE, 'email' => NULL],
          ['url' => $two, 'profile' => TRUE, 'email' => NULL],
          ['url' => 'mailto:hello@example.com', 'profile' => FALSE, 'email' => 'hello@example.com'],
        ],
        // Proposed, never stored.
        'legal' => 'Humanify Example Ventures Inc.',
      ],
    ], $publisher->components('en'));
    self::assertSame('', $this->config('canvas_metatag.site')->get('identity.legal_name'));

    // A front page visitors may not view gives nothing.
    Page::load($home->id())->setUnpublished()->save();
    self::assertSame([], $publisher->components('en'));
  }

  /**
   * A footer of two buttons in a page region: both profiles are read.
   *
   * Site-seo "Two buttons on every page" and "An unpublished front page".
   */
  public function testTwoComponents(): void {
    [$one, $two] = self::profiles();
    $home = $this->createPage([
      'title' => 'Home',
      'path' => ['alias' => '/home'],
      'components' => [self::placed(self::HERO, 'sdc.canvas_test_sdc.heading', ['text' => 'Welcome', 'element' => 'h1'])],
    ]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    // Each button links one profile, and nothing else of its own.
    $this->createChrome([
      self::footer($one, 'internal:/visit', 'internal:/privacy', self::FOOTER, 'internal:/shop'),
      self::footer($two, 'internal:/visit', 'internal:/privacy', self::BUTTON, 'internal:/shop'),
    ]);
    $components = $this->container->get(Publisher::class)->components('en');
    self::assertSame(['region', 'region'], array_column($components, 'source'));
    self::assertSame([$one, $two], array_map(static fn (array $component): string => $component['links'][0]['url'], $components));
    self::assertSame([TRUE, TRUE], array_map(static fn (array $component): bool => $component['links'][0]['profile'], $components));

    // A front page visitors may not view gives nothing, from its regions
    // either.
    Page::load($home->id())->setUnpublished()->save();
    self::assertSame([], $this->container->get(Publisher::class)->components('en'));
  }

  /**
   * The page's chrome: a page variant, or the default theme's regions.
   *
   * Site-seo "What is never suggested" and "The site's own short domain".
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
    $this->createChrome([self::footer($one, $network, $own)]);
    $publisher = $this->container->get(Publisher::class);
    $footer = $publisher->components('en');
    self::assertCount(1, $footer);
    self::assertSame('region', $footer[0]['source']);
    // A network's home page is the network, never the publisher, and a
    // link on the site's own host is nobody's profile: neither is read.
    self::assertSame([$one, $two, 'mailto:hello@example.com'], array_column($footer[0]['links'], 'url'));
    // A site on a subdomain of a listed host: that host's pages are the
    // site's own, never its profiles.
    $this->setSetting('canvas_metatag_public_base', "https://sub.{$hosts[0]}");
    self::assertSame([$two, 'mailto:hello@example.com'], array_column($publisher->components('en')[0]['links'], 'url'));
    $this->setSetting('canvas_metatag_public_base', NULL);

    // The default theme's page regions, without a variant.
    $this->container->get('theme_installer')->install(['stark']);
    PageRegion::create([
      'theme' => 'stark',
      'region' => 'sidebar_first',
      'component_tree' => [self::footer($two, $network, $own)],
    ])->save();
    $this->config('system.theme')->set('default', 'stark')->save();
    $this->config('canvas.settings')->set('default_page_variant', NULL)->save();
    $footer = $publisher->components('en');
    self::assertSame('region', $footer[0]['source']);
    self::assertSame([$two, $two, 'mailto:hello@example.com'], array_column($footer[0]['links'], 'url'));
  }

  /**
   * A node front page: the footer is in the content template it renders with.
   */
  public function testTemplateLinks(): void {
    [$one, $two] = self::profiles();
    ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [self::footer($one)],
      'status' => TRUE,
    ])->save();
    $home = Node::create(['type' => 'article', 'title' => 'Home', 'uid' => $this->author->id(), 'status' => 1]);
    $home->save();
    $this->config('system.site')->set('page.front', '/node/' . $home->id())->save();
    $footer = $this->container->get(Publisher::class)->components('en');
    self::assertSame('front_page', $footer[0]['source']);
    self::assertSame([$one, $two], array_column(array_filter($footer[0]['links'], static fn (array $link): bool => $link['profile']), 'url'));
  }

  /**
   * The dialog's state: the site's links for administrators only.
   *
   * Site-seo "An editor without site permission" and "A translated footer".
   */
  public function testState(): void {
    [$one, , $finnish] = self::profiles();
    $home = $this->createHome($one);
    $state = fn (string $query = ''): array => json_decode((string) $this->get('/canvas-metatag/api/state' . $query)->getContent(), TRUE, 512, JSON_THROW_ON_ERROR);
    $this->setUpCurrentUser(permissions: ['access content', 'edit canvas metatag']);
    self::assertSame([], $state()['publisher']);
    $this->setUpCurrentUser(permissions: ['access content', 'edit canvas metatag', 'administer canvas metatag']);
    $components = $this->container->get(Publisher::class)->components('en');
    self::assertSame($components, $state()['publisher']);

    // The front page's Finnish footer links another profile: the identity
    // is one for every language, read in the site's default language.
    $this->enableModules(['language', 'content_translation']);
    $this->installConfig(['language']);
    ConfigurableLanguage::createFromLangcode('fi')->save();
    $this->enableContentTranslation(Page::ENTITY_TYPE_ID, Page::ENTITY_TYPE_ID);
    Page::load($home->id())->addTranslation('fi', [
      'title' => 'Koti',
      'status' => TRUE,
      'components' => [self::footer($finnish)],
    ])->save();
    self::assertContains($finnish, array_column($this->container->get(Publisher::class)->components('fi')[0]['links'], 'url'));
    // The dialog open on the Finnish front page reads the default language.
    $read = $state('?entity_type=canvas_page&id=' . $home->id() . '&langcode=fi')['publisher'];
    self::assertSame($components, $read);
    self::assertStringNotContainsString($finnish, (string) json_encode($read));
  }

  /**
   * Typed profiles and email ship as typed, whatever the site links.
   *
   * Site-seo "Saved profiles and email never follow the site's links": "A
   * footer on the home page" and "A footer in a page region or variant".
   */
  public function testTypedProfilesStay(): void {
    [$one, $two] = self::profiles();
    $typed = ['https://typed.example.org/humanify', $two];
    $this->config('canvas_metatag.site')
      ->set('identity.same_as', $typed)
      ->set('identity.email', 'typed@example.com')
      ->save();
    // Beside them, a follow of the footer as an earlier build stored it,
    // which put the footer's links ahead of the typed ones.
    $this->storeFollow();
    $home = $this->createHome($one);
    $pricing = $this->createPage();
    $identity = fn (): array => self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0];
    self::assertSame($typed, $identity()['sameAs']);
    self::assertSame('typed@example.com', $identity()['email']);
    self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'));
    // The head depends on the site settings, never on the front page.
    $tags = $this->resolver()->resolve($pricing)['cacheability']->getCacheTags();
    self::assertContains('config:canvas_metatag.site', $tags);
    self::assertNotContains('canvas_metatag:identity', $tags);
    self::assertNotContains('canvas_page:' . $home->id(), $tags);

    // A footer on the home page: a profile link edited and published.
    $moved = str_replace('/humanify', '/humanify-studio', $one);
    Page::load($home->id())->set('components', [self::footer($moved)])->save();
    self::assertSame('HIT', $this->get('/pricing')->headers->get('X-Drupal-Cache'));
    self::assertSame($typed, $identity()['sameAs']);

    // A footer in a page variant: its save rebuilds every page it renders
    // with, whatever the identity does, so only the value is asserted.
    $variant = $this->createChrome([self::footer($one)]);
    $variant->setComponentTree([
      self::footer($moved),
      self::placed('cccccccc-0000-4000-8000-000000000001', Marker::PAGE_CONTENT_COMPONENT_ID),
    ])->save();
    self::assertSame($typed, $identity()['sameAs']);
    self::assertSame('typed@example.com', $identity()['email']);
    self::assertNotContains('canvas_metatag:identity', $this->resolver()->resolve($pricing)['cacheability']->getCacheTags());
  }

  /**
   * A follow stored by an earlier build ships nothing and is dropped.
   *
   * Site-seo "Settings from an earlier build".
   */
  public function testStaleLinksIgnored(): void {
    [$one] = self::profiles();
    $this->createHome($one);
    $this->createPage();
    $this->storeFollow();

    $identity = self::readHead($this->get('/pricing'))['json_ld'][0]['@graph'][0];
    self::assertArrayNotHasKey('sameAs', $identity);
    self::assertArrayNotHasKey('email', $identity);

    $this->setUpCurrentUser(permissions: ['access content', 'edit canvas metatag', 'administer canvas metatag']);
    $state = json_decode((string) $this->get('/canvas-metatag/api/state')->getContent(), TRUE, 512, JSON_THROW_ON_ERROR);
    self::assertArrayNotHasKey('links', $state['site']['identity']);

    // The next Site save drops it.
    $response = $this->request(Request::create('/canvas-metatag/api/site', 'PUT', content: (string) json_encode([
      'identity' => (object) $state['site']['identity'],
      'values' => (object) $state['site']['values'],
    ])));
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), (string) $response->getContent());
    self::assertArrayNotHasKey('links', $this->config('canvas_metatag.site')->getRawData()['identity']);
  }

  /**
   * Stores a follow of the footer's links, as an earlier build did.
   *
   * Written past the schema checker, which no longer knows `identity.links`.
   */
  private function storeFollow(): void {
    $storage = $this->container->get('config.storage');
    $data = $storage->read('canvas_metatag.site');
    $data['identity']['links'] = [
      'same_as' => ['source' => 'front_page', 'uuid' => self::FOOTER, 'props' => ['first', 'second']],
      'email' => ['source' => 'front_page', 'uuid' => self::FOOTER, 'prop' => 'email'],
    ];
    $storage->write('canvas_metatag.site', $data);
    $this->container->get('config.factory')->reset('canvas_metatag.site');
    self::assertIsArray($this->config('canvas_metatag.site')->get('identity.links'));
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

  /**
   * Requests a path as the current user.
   */
  private function get(string $path): Response {
    // A request starts without the entities an earlier one loaded.
    $this->container->get('entity.memory_cache')->deleteAll();
    $response = $this->request(Request::create($path));
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), $path);
    return $response;
  }

}
