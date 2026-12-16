<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Extension\CanvasExtensionPluginManager;
use Drupal\canvas_metatag\Hook\CanvasMetatagHooks;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * The SEO dialog is offered only when it is built.
 *
 * Seo-dialog "A copy without the built dialog says so" and "Editors always
 * get the current build". The parameter canvas_metatag.dialog points the
 * module at a stand-in file, so the test needs no build and leaves the real
 * one alone.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(CanvasMetatagHooks::class)]
#[Group('canvas_metatag')]
final class DialogBuildTest extends CanvasKernelTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_metatag',
  ];

  /**
   * {@inheritdoc}
   */
  public function register(ContainerBuilder $container): void {
    parent::register($container);
    // Every checkout has the page's template; no checkout has the missing
    // file. Each test method boots a kernel of its own.
    $container->setParameter('canvas_metatag.dialog', $this->name() === 'testUnbuilt' ? 'extension/dist/missing.html' : 'extension/src/index.html');
  }

  /**
   * A built dialog is offered, with its version, and the report is quiet.
   */
  public function testBuilt(): void {
    $extension = $this->container->get(CanvasExtensionPluginManager::class)->getDefinition('canvas_metatag', FALSE);
    self::assertNotNull($extension);
    $version = substr(hash_file('xxh64', dirname(__DIR__, 3) . '/extension/src/index.html'), 0, 8);
    self::assertStringEndsWith('extension/dist/index.html?v=' . $version, $extension->getUrl());
    self::assertArrayNotHasKey('canvas_metatag_dialog', $this->report());
  }

  /**
   * Without the build, no dialog is offered, and the report says why.
   */
  public function testUnbuilt(): void {
    self::assertNull($this->container->get(CanvasExtensionPluginManager::class)->getDefinition('canvas_metatag', FALSE));
    $row = $this->report()['canvas_metatag_dialog'];
    self::assertSame('SEO dialog', (string) $row['title']);
    self::assertSame('Not built', (string) $row['value']);
    self::assertSame(RequirementSeverity::Error, $row['severity']);
    self::assertSame('This copy of the module has no built SEO dialog, or it was built after the caches were last cleared, so Canvas does not offer it. Install a tagged release (not a -dev release) of the module, or run npm ci and npm run build in its extension folder, then clear the caches.', (string) $row['description']);
  }

  /**
   * Built after Canvas cached its list, the row stays until the caches clear.
   *
   * Once they are cleared, the state is testBuilt's.
   */
  public function testBuiltBeforeCachesCleared(): void {
    $extensions = $this->container->get(CanvasExtensionPluginManager::class);
    $extensions->clearCachedDefinitions();
    // The list Canvas cached while the build was missing.
    $this->container->get('cache.discovery')->set('canvas_extension_plugins', []);
    self::assertFalse($extensions->hasDefinition('canvas_metatag'));
    self::assertSame('Not built', (string) $this->report()['canvas_metatag_dialog']['value']);
  }

  /**
   * The module's rows of the status report.
   *
   * Its own hook, as system.manager collects it: core's rows need tables a
   * kernel test does not install.
   */
  private function report(): array {
    return $this->container->get('module_handler')->invoke('canvas_metatag', 'runtime_requirements');
  }

}
