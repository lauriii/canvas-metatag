<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Page;
use Drupal\canvas_metatag\HeadFailures;
use Drupal\Component\Datetime\TimeInterface;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\Core\KeyValueStore\KeyValueExpirableFactoryInterface;
use Drupal\Core\KeyValueStore\KeyValueStoreExpirableInterface;
use Drupal\Core\PageCache\ResponsePolicy\KillSwitch;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Psr\Log\AbstractLogger;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tests the status report row "SEO for pages" and what feeds it.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(HeadFailures::class)]
#[Group('canvas_metatag')]
final class HeadFailuresTest extends CanvasKernelTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_metatag',
  ];

  /**
   * The site's clock, which the test moves.
   *
   * @var \Drupal\Component\Datetime\TimeInterface&object{now: int}
   */
  private TimeInterface $clock;

  /**
   * {@inheritdoc}
   */
  public function register(ContainerBuilder $container): void {
    parent::register($container);
    $this->clock ??= new class() implements TimeInterface {

      /**
       * The time it is, for the request and now.
       */
      public int $now = 1767225600;

      /**
       * {@inheritdoc}
       */
      public function getRequestTime() {
        return $this->now;
      }

      /**
       * {@inheritdoc}
       */
      public function getRequestMicroTime() {
        return (float) $this->now;
      }

      /**
       * {@inheritdoc}
       */
      public function getCurrentTime() {
        return $this->now;
      }

      /**
       * {@inheritdoc}
       */
      public function getCurrentMicroTime() {
        return (float) $this->now;
      }

    };
    $container->set('datetime.time', $this->clock);
    $container->getDefinition('datetime.time')->setSynthetic(TRUE);
  }

  /**
   * The row: its words, its count, its throttle, and when it goes away.
   *
   * Head-output "The status report says when page heads could not be
   * built" and "The head failure report clears itself"; design D5-D7.
   */
  public function testStatusRow(): void {
    $failures = $this->container->get(HeadFailures::class);
    $row = static fn (): ?array => $failures->requirements()['canvas_metatag_head_failures'] ?? NULL;
    $stored = fn (): mixed => $this->container->get('keyvalue.expirable')->get('canvas_metatag')->get('head_failures');
    $date = fn (int $time): string => $this->container->get('date.formatter')->format($time, 'short');
    $sentence = static fn (string $page, int $since, int $last): string => sprintf(
      'Since %s, the search and sharing tags of these pages could not be built, most recently on "%s" at %s. Those pages are served without this module\'s tags and are not cached until their tags build again. The error is logged under canvas_metatag. A cache rebuild clears this message; a page that still fails brings it back on its next visit.',
      $date($since),
      $page,
      $date($last),
    );
    $at = function (string $path) use ($failures): void {
      $stack = $this->container->get('request_stack');
      $stack->push(Request::create($path));
      $failures->record(new \RuntimeException('Head failed.'), NULL);
      $stack->pop();
    };
    $error = new \RuntimeException('SELECT secret FROM somewhere');
    $pricing = Page::create(['id' => 1, 'title' => 'Pricing']);
    $about = Page::create(['id' => 2, 'title' => 'About']);
    $start = $this->clock->now;

    self::assertNull($row());

    $failures->record($error, $pricing);
    $first = $row();
    self::assertNotNull($first);
    self::assertSame('SEO for pages', (string) $first['title']);
    self::assertSame(RequirementSeverity::Error, $first['severity']);
    self::assertSame('Missing on 1 page', (string) $first['value']);
    self::assertSame($sentence('Pricing', $start, $start), (string) $first['description']);
    self::assertStringNotContainsString('secret', (string) $first['description']);

    $this->clock->now += 5;
    $failures->record($error, $about);
    self::assertSame('Missing on 2 pages', (string) $row()['value']);
    self::assertSame($sentence('About', $start, $start + 5), (string) $row()['description']);

    // The same page within a minute writes nothing; after it, the time.
    $before = $stored();
    $this->clock->now += 20;
    $failures->record($error, $pricing);
    self::assertSame($before, $stored());
    $this->clock->now += 41;
    $failures->record($error, $pricing);
    self::assertSame($start + 66, $stored()['last']);
    self::assertSame('Missing on 2 pages', (string) $row()['value']);
    self::assertSame($sentence('Pricing', $start, $start + 66), (string) $row()['description']);

    // Before the page is known, the request's path names it, cut to 255.
    $at('/menu');
    self::assertSame('Missing on 3 pages', (string) $row()['value']);
    self::assertSame($sentence('/menu', $start, $start + 66), (string) $row()['description']);
    $long = '/' . str_repeat('a', 299);
    $at($long);
    self::assertSame(substr($long, 0, 255), $stored()['page']);

    // At most 100 pages are counted.
    foreach (range(1, 100) as $n) {
      $at("/page-$n");
    }
    self::assertCount(100, $stored()['pages']);
    self::assertSame('Missing on 100 or more pages', (string) $row()['value']);
    self::assertSame($sentence('/page-96', $start, $start + 66), (string) $row()['description']);

    // A cache rebuild clears the row.
    \Drupal::moduleHandler()->invokeAll('rebuild');
    self::assertNull($row());

    // A page that still fails brings it back, counted afresh; so do 7 days
    // without a failure.
    $failures->record($error, $pricing);
    self::assertSame('Missing on 1 page', (string) $row()['value']);
    $this->clock->now += 7 * 86400 + 1;
    self::assertNull($row());

    // Storage that fails costs the count, never the page: the page is still
    // uncached, and both errors are logged.
    $this->container->get('logger.factory')->addLogger($log = new class() extends AbstractLogger {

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
    $store = $this->createMock(KeyValueStoreExpirableInterface::class);
    $store->method('get')->willThrowException(new \RuntimeException('Storage is down.'));
    $factory = $this->createMock(KeyValueExpirableFactoryInterface::class);
    $factory->method('get')->willReturn($store);
    $kill_switch = new KillSwitch();
    (new HeadFailures(
      $kill_switch,
      $this->container->get('logger.factory'),
      $factory,
      $this->clock,
      $this->container->get('request_stack'),
      $this->container->get('date.formatter'),
    ))->record(new \RuntimeException('Head failed.'), $pricing);
    self::assertSame(KillSwitch::DENY, $kill_switch->check(new Response(), new Request()));
    self::assertCount(2, $log->records);
    self::assertStringContainsString('Head failed.', $log->records[0]);
    self::assertStringContainsString('Storage is down.', $log->records[1]);
  }

}
