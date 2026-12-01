<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Page;
use Drupal\canvas_metatag\Hook\CanvasMetatagHooks;
use Drupal\canvas_metatag\Resolver;
use Drupal\Core\Cache\Cache;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Psr\Log\AbstractLogger;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tests hook_canvas_metatag_head_alter() and the rows that repeat.
 *
 * Head-output "Modules can change the head in code", "Repeated tags are all
 * emitted" and "Empty rows and unusable links are left out".
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(Resolver::class)]
#[CoversClass(CanvasMetatagHooks::class)]
#[Group('canvas_metatag')]
final class HeadAlterTest extends CanvasKernelTestBase {

  use GenerateComponentConfigTrait;
  use RequestTrait;
  use SeoFixtureTrait;

  private const MANIFEST = ['rel' => 'manifest', 'href' => 'https://example.com/manifest.webmanifest'];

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
  protected function setUp(): void {
    parent::setUp();
    $this->setUpSite();
    $this->generateComponentConfig();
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
  }

  /**
   * {@inheritdoc}
   */
  public function register(ContainerBuilder $container): void {
    parent::register($container);
    self::allowPageCaches($container);
  }

  /**
   * A module's rows reach the HTML and the sources, and are checked again.
   */
  public function testHeadAlter(): void {
    $page = $this->createPage();
    \Drupal::state()->set('canvas_metatag_head_test', [
      'meta' => [
        ['name' => 'example:one', 'content' => 'First'],
        ['name' => 'example:one', 'content' => 'Second'],
        ['name' => 'example:event', 'content' => 'x', 'onload' => 'alert(1)'],
        ['name' => 'example:empty', 'content' => ''],
        ['name' => 'example:number', 'content' => 7],
      ],
      'link' => [self::MANIFEST, ['rel' => 'alternate', 'type' => 'application/rss+xml', 'href' => '/feed.xml']],
      'script' => ['type' => 'text/javascript', 'textContent' => 'alert(1)'],
      'tag' => 'canvas_metatag_head_test:rows',
    ]);

    $resolved = $this->resolver()->resolve(Page::load($page->id()));
    $head = $resolved['head'];
    self::assertSame(['title', 'meta', 'link', 'script'], array_keys($head));
    // Repeated names are all kept, in order, after the module's own rows.
    $added = array_slice($head['meta'], -2);
    self::assertSame([['name' => 'example:one', 'content' => 'First'], ['name' => 'example:one', 'content' => 'Second']], $added);
    self::assertSame(self::MANIFEST, end($head['link']));
    self::assertNotContains('example:event', array_column($head['meta'], 'name'));
    self::assertNotContains('example:empty', array_column($head['meta'], 'name'));
    self::assertNotContains('example:number', array_column($head['meta'], 'name'));
    self::assertNotContains('/feed.xml', array_column($head['link'], 'href'));
    // Only the module's JSON-LD.
    self::assertCount(1, $head['script']);
    self::assertSame('application/ld+json', $head['script'][0]['type']);
    // Each added row says which module added it, at its position.
    $meta = count($head['meta']);
    self::assertSame([
      ['list' => 'meta', 'index' => $meta - 2, 'source' => 'module:canvas_metatag_head_test'],
      ['list' => 'meta', 'index' => $meta - 1, 'source' => 'module:canvas_metatag_head_test'],
      ['list' => 'link', 'index' => count($head['link']) - 1, 'source' => 'module:canvas_metatag_head_test'],
    ], $resolved['sources']);
    // The structure is logged, once; the empty row and the path are not.
    self::assertCount(1, $this->log->records);
    self::assertStringContainsString('the attribute "onload"', $this->log->records[0]);
    self::assertStringContainsString('the attribute "content" with a value that is not text', $this->log->records[0]);
    self::assertContains('canvas_metatag_head_test:rows', $resolved['cacheability']->getCacheTags());

    // The coupled HTML: both rows of one name, the manifest link in
    // html_head (no Link header), no script but the JSON-LD.
    $response = $this->get('/pricing');
    $rows = self::headRows($response);
    self::assertSame(['First', 'Second'], array_column(array_filter($rows['meta'], static fn (array $row): bool => ($row['name'] ?? '') === 'example:one'), 'content'));
    self::assertContains(self::MANIFEST, $rows['link']);
    self::assertStringNotContainsString('manifest', (string) $response->headers->get('Link'));
    self::assertStringNotContainsString('alert(1)', (string) $response->getContent());

    // The hook's cacheability reaches the page cache.
    \Drupal::state()->set('canvas_metatag_head_test', [
      'link' => [['rel' => 'manifest', 'href' => 'https://example.com/other.webmanifest']],
      'tag' => 'canvas_metatag_head_test:rows',
    ]);
    self::assertContains(self::MANIFEST, self::headRows($this->get('/pricing'))['link']);
    Cache::invalidateTags(['canvas_metatag_head_test:rows']);
    self::assertContains(['rel' => 'manifest', 'href' => 'https://example.com/other.webmanifest'], self::headRows($this->get('/pricing'))['link']);
  }

  /**
   * Requests a path as an anonymous visitor.
   */
  private function get(string $path): Response {
    $this->container->get('entity.memory_cache')->deleteAll();
    $response = $this->request(Request::create($path));
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), $path);
    return $response;
  }

}
