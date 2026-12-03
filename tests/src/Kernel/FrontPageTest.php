<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Page;
use Drupal\canvas\Entity\StagedConfigUpdate;
use Drupal\canvas_metatag\FrontPage;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\language\Entity\ConfigurableLanguage;
use Drupal\path_alias\Entity\PathAlias;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\content_translation\Traits\ContentTranslationTestTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpFoundation\Request;

// cspell:ignore koti
/**
 * Tests which entity is the front page, per language, now and when staged.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(FrontPage::class)]
#[Group('canvas_metatag')]
final class FrontPageTest extends CanvasKernelTestBase {

  use ContentTranslationTestTrait;
  use SeoFixtureTrait;

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'node',
    'field',
    'language',
    'content_translation',
    'canvas_metatag',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->setUpSite();
    $this->installConfig(['language']);
    ConfigurableLanguage::createFromLangcode('fi')->save();
    ConfigurableLanguage::createFromLangcode('sv')->save();
    $this->enableContentTranslation(Page::ENTITY_TYPE_ID, Page::ENTITY_TYPE_ID);
    $this->container->get('kernel')->rebuildContainer();
  }

  /**
   * The map follows the setting, its aliases and its overrides.
   */
  public function testEntities(): void {
    $five = $this->createPage(['title' => 'Home', 'path' => []]);
    $five->addTranslation('fi', ['title' => 'Koti', 'status' => TRUE])->save();
    $nine = $this->createPage(['title' => 'Etusivu', 'path' => []]);
    // Each alias in one language.
    PathAlias::create(['path' => '/page/' . $five->id(), 'alias' => '/home', 'langcode' => 'en'])->save();
    PathAlias::create(['path' => '/page/' . $five->id(), 'alias' => '/koti', 'langcode' => 'fi'])->save();
    $page = static fn (Page $page): array => ['entity_type' => 'canvas_page', 'id' => (string) $page->id()];
    $map = function (string $front): array {
      $this->config('system.site')->set('page.front', $front)->save();
      $this->nextRequest();
      return array_map(static fn (array $one): array => array_intersect_key($one, array_flip(['entity_type', 'id'])), $this->frontPage()->entities());
    };

    // A system path: every language.
    $system = '/page/' . $five->id();
    self::assertSame(['en' => $page($five), 'fi' => $page($five), 'sv' => $page($five)], $map($system));
    self::assertFalse($this->frontPage()->byAlias());
    $five = Page::load($five->id());
    self::assertTrue($this->frontPage()->isFront($five->getTranslation('fi')));

    // An alias in one language only: the other roots open nothing.
    self::assertSame(['en' => $page($five)], $map('/home'));
    self::assertTrue($this->frontPage()->byAlias());
    self::assertFalse($this->frontPage()->isFront(Page::load($five->id())->getTranslation('fi')));
    self::assertFalse($this->frontPage()->opens('fi'));
    // A language-neutral alias counts in every language.
    PathAlias::create(['path' => '/page/' . $five->id(), 'alias' => '/start', 'langcode' => 'und'])->save();
    self::assertSame(['en' => $page($five), 'fi' => $page($five), 'sv' => $page($five)], $map('/start'));

    // One alias, a page per language.
    PathAlias::create(['path' => '/page/' . $nine->id(), 'alias' => '/home', 'langcode' => 'fi'])->save();
    self::assertSame(['en' => $page($five), 'fi' => $page($nine)], $map('/home'));

    // A query is not part of the page.
    self::assertSame(['en' => $page($five), 'fi' => $page($nine)], $map('/home?ref=start'));

    // A front page that is no entity's: a custom route opens, a missing
    // page does not.
    self::assertSame([], $map('/user/login'));
    self::assertTrue($this->frontPage()->opens('en'));
    self::assertSame([], $map('/no-such-page'));
    self::assertFalse($this->frontPage()->opens('en'));

    // A language's override of the setting.
    $this->container->get('language_manager')->getLanguageConfigOverride('sv', 'system.site')->set('page.front', '/page/' . $nine->id())->save();
    // As the next request reads it.
    $this->container->get('config.factory')->clearStaticCache();
    self::assertSame(['en' => $page($five), 'fi' => $page($five), 'sv' => $page($nine)], $map($system));
  }

  /**
   * What Canvas stages for its next publish is read, never emitted.
   */
  public function testStaged(): void {
    $five = $this->createPage(['title' => 'Home', 'path' => ['alias' => '/home']]);
    $nine = $this->createPage(['title' => 'Welcome', 'path' => ['alias' => '/welcome']]);
    $this->config('system.site')->set('page.front', '/page/' . $five->id())->save();
    self::assertSame('current', $this->frontPage()->state($five));
    self::assertNull($this->frontPage()->state($nine));
    StagedConfigUpdate::createFromClientSide([
      'id' => FrontPage::STAGED,
      'label' => 'Update the front page',
      'target' => 'system.site',
      'actions' => [['name' => 'simpleConfigUpdate', 'input' => ['page.front' => '/welcome']]],
    ])->save();
    self::assertSame('/welcome', $this->frontPage()->staged());
    self::assertSame('leaving', $this->frontPage()->state($five));
    self::assertSame('staged', $this->frontPage()->state($nine));
    // Public output reads the current setting only.
    self::assertTrue($this->frontPage()->isFront($five));
    self::assertFalse($this->frontPage()->isFront($nine));
    // Canvas stages the stored setting: a language's override of it stays,
    // so that language's front page stays too.
    $nine->addTranslation('sv', ['title' => 'Välkommen', 'status' => TRUE])->save();
    $this->container->get('language_manager')->getLanguageConfigOverride('sv', 'system.site')->set('page.front', '/page/' . $nine->id())->save();
    $this->container->get('config.factory')->clearStaticCache();
    $this->nextRequest();
    self::assertSame('current', $this->frontPage()->state(Page::load($nine->id())->getTranslation('sv')));
    self::assertSame('staged', $this->frontPage()->state(Page::load($nine->id())));
    self::assertSame('leaving', $this->frontPage()->state(Page::load($five->id())));
    // An override that equals the stored setting is an override too: that
    // language's front page stays where it is.
    $five->addTranslation('sv', ['title' => 'Hem', 'status' => TRUE])->save();
    $this->container->get('language_manager')->getLanguageConfigOverride('sv', 'system.site')->set('page.front', '/page/' . $five->id())->save();
    $this->container->get('config.factory')->clearStaticCache();
    $this->nextRequest();
    self::assertSame('current', $this->frontPage()->state(Page::load($five->id())->getTranslation('sv')));
    self::assertNull($this->frontPage()->state(Page::load($nine->id())->getTranslation('sv')));
    self::assertSame('leaving', $this->frontPage()->state(Page::load($five->id())));
    self::assertSame('staged', $this->frontPage()->state(Page::load($nine->id())));
  }

  /**
   * What the decision depends on.
   */
  public function testCacheability(): void {
    $five = $this->createPage(['title' => 'Home', 'path' => []]);
    PathAlias::create(['path' => '/page/' . $five->id(), 'alias' => '/home', 'langcode' => 'en'])->save();
    $tags = function (string $front): array {
      $this->config('system.site')->set('page.front', $front)->save();
      $this->nextRequest();
      $cacheability = new CacheableMetadata();
      $this->frontPage()->addCacheableDependency($cacheability);
      return $cacheability->getCacheTags();
    };
    // The alias's moves only while the setting holds one.
    self::assertSame(['config:system.site', 'config:language.negotiation'], $tags('/page/' . $five->id()));
    self::assertSame(['config:system.site', 'route_match', 'config:language.negotiation'], $tags('/home'));
    // A setting that names no alias yet: creating it moves the front page.
    self::assertSame(['config:system.site', 'route_match', 'config:language.negotiation'], $tags('/start'));
  }

  /**
   * Starts a new request: the map is kept per request.
   */
  private function nextRequest(): void {
    $stack = $this->container->get('request_stack');
    $request = Request::create('/');
    $request->setSession($stack->getCurrentRequest()->getSession());
    $stack->push($request);
  }

  /**
   * The service of the current container.
   */
  private function frontPage(): FrontPage {
    return $this->container->get(FrontPage::class);
  }

}
