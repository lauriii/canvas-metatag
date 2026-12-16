<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Page;
use Drupal\canvas_metatag\Controller\SiteSettingsController;
use Drupal\language\Entity\ConfigurableLanguage;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * The configure page: where site settings are edited, and a way there.
 *
 * Site-seo "Site settings have a configure page" and "The configure page
 * opens the site settings in Canvas"; seo-access "The configure page needs
 * the administrative permission".
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(SiteSettingsController::class)]
#[Group('canvas_metatag')]
final class SettingsPageTest extends CanvasKernelTestBase {

  use RequestTrait;
  use UserCreationTrait;

  private const WHERE = "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar.";
  private const SAYS = "Site settings for search and sharing are edited in Canvas's SEO dialog";
  private const NO_CANVAS = 'Editing them needs access to Canvas.';

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'language',
    'canvas_metatag',
  ];

  /**
   * The front page, a Canvas page.
   */
  private Page $home;

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('path_alias');
    $this->installEntitySchema(Page::ENTITY_TYPE_ID);
    $this->installConfig(['system', 'language', 'canvas_metatag']);
    // Burn uid 1, which bypasses access checks.
    $this->createUser();
    $this->home = Page::create(['title' => 'Home', 'status' => TRUE, 'path' => ['alias' => '/home']]);
    $this->home->save();
    $this->config('system.site')->set('page.front', '/home')->save();
  }

  /**
   * Who gets which way to the site settings.
   */
  public function testLinks(): void {
    $canvas = [Page::EDIT_PERMISSION];
    $seo = ['edit canvas metatag', 'administer canvas metatag'];
    $deep = '/canvas/editor/canvas_page/' . $this->home->id() . '?seo=site';

    try {
      $this->open(['edit canvas metatag', ...$canvas]);
      self::fail('The edit permission alone opens the configure page.');
    }
    catch (AccessDeniedHttpException) {
      // Drupal answers 403.
    }

    $response = $this->open([...$seo, ...$canvas]);
    self::assertSame(Response::HTTP_OK, $response->getStatusCode());
    self::assertSame(['Open site settings in Canvas' => $deep], $this->links());
    // js/open-seo.js reads the referrer: kept under a stricter site policy.
    self::assertCount(1, $this->cssSelect('.canvas-metatag-settings a[referrerpolicy="same-origin"]'));
    $this->assertText(self::SAYS);
    $this->assertNoText(self::WHERE);
    $this->assertNoText(self::NO_CANVAS);
    self::assertStringNotContainsString('<form', (string) $response->getContent());

    // Page data has no "Open SEO" for a user without the edit permission.
    // Where SEO is comes before the button, so it is read before leaving.
    $this->open(['administer canvas metatag', ...$canvas]);
    self::assertSame(['Open Canvas' => '/canvas'], $this->links());
    self::assertCount(1, $this->cssSelect('.canvas-metatag-settings p:nth-child(2) + a'));
    $this->assertText(self::WHERE);
    $this->assertNoText(self::NO_CANVAS);

    $this->config('system.site')->set('page.front', '/user/login')->save();
    $this->open([...$seo, ...$canvas]);
    self::assertSame(['Open Canvas' => '/canvas'], $this->links());
    $this->assertText(self::WHERE);

    // No link to an address the user may not open, and no directions to it.
    $this->open(['administer canvas metatag']);
    self::assertSame([], $this->links());
    $this->assertText(self::SAYS);
    $this->assertText(self::NO_CANVAS);
    $this->assertNoText(self::WHERE);
  }

  /**
   * In any language, the link opens the default language's front page.
   *
   * Canvas boots only at addresses without a language prefix, and switches
   * language in the editor.
   */
  public function testLanguages(): void {
    ConfigurableLanguage::createFromLangcode('fi')->save();
    $this->config('language.types')->set('negotiation.language_interface.enabled', ['language-url' => -8])->save();
    $this->config('language.negotiation')->set('url.prefixes', ['en' => '', 'fi' => 'fi'])->save();
    $this->container->get('kernel')->rebuildContainer();
    $deep = ['Open site settings in Canvas' => '/canvas/editor/canvas_page/' . $this->home->id() . '?seo=site'];
    $permissions = ['edit canvas metatag', 'administer canvas metatag', Page::EDIT_PERMISSION];

    // The alias "/home" is English only: in Finnish the setting finds no page.
    $this->open($permissions, '/fi/admin/config/search/seo');
    self::assertCount(1, $this->cssSelect('html[lang="fi"]'));
    self::assertSame($deep, $this->links());

    // A system path finds the page in every language.
    $this->config('system.site')->set('page.front', '/page/' . $this->home->id())->save();
    $this->open($permissions, '/fi/admin/config/search/seo');
    self::assertCount(1, $this->cssSelect('html[lang="fi"]'));
    self::assertSame($deep, $this->links());
  }

  /**
   * Extend's "Configure" and Configuration › Search and metadata.
   */
  public function testListed(): void {
    self::assertSame('canvas_metatag.settings', $this->container->get('extension.list.module')->getExtensionInfo('canvas_metatag')['configure']);
    $link = $this->container->get('plugin.manager.menu.link')->getDefinition('canvas_metatag.settings');
    self::assertSame('system.admin_config_search', $link['parent']);
    self::assertSame('canvas_metatag.settings', $link['route_name']);
    self::assertSame('SEO for Canvas', (string) $link['title']);
  }

  /**
   * Requests the configure page as a new user with these permissions.
   */
  private function open(array $permissions, string $path = '/admin/config/search/seo'): Response {
    $this->setCurrentUser($this->createUser($permissions));
    return $this->request(Request::create($path));
  }

  /**
   * The links in the page's main content, by text.
   *
   * @return array<string, string>
   *   Each link's address, by its text.
   */
  private function links(): array {
    $links = [];
    foreach ($this->cssSelect('.canvas-metatag-settings a') as $link) {
      $links[trim((string) $link)] = (string) $link['href'];
    }
    return $links;
  }

}
