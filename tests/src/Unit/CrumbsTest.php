<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\canvas_metatag\Resolver;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;

/**
 * The crumbs a frontend draws go only with the BreadcrumbList that ships.
 *
 * Headless-head "The content API carries the page's breadcrumb trail",
 * scenarios "A last crumb without an address" and "Structured data left
 * out". Stored values that would leave the graph out are refused when read
 * (Values::clean()), so the left-out case is proven here, at its one rule.
 */
#[CoversClass(Resolver::class)]
#[Group('canvas_metatag')]
final class CrumbsTest extends UnitTestCase {

  /**
   * Names and addresses as built; none without the graph.
   */
  public function testCrumbs(): void {
    $trail = [
      ['name' => 'Home', 'url' => 'https://www.example.com/', 'home' => TRUE],
      ['name' => 'Partner', 'url' => 'https://partner.example.com/lamps', 'home' => FALSE],
      ['name' => 'Oak desk lamp', 'url' => '', 'home' => FALSE],
    ];
    self::assertSame([
      ['name' => 'Home', 'url' => 'https://www.example.com/'],
      // A crumb to another site keeps its address.
      ['name' => 'Partner', 'url' => 'https://partner.example.com/lamps'],
      ['name' => 'Oak desk lamp', 'url' => NULL],
    ], Resolver::crumbs($trail, TRUE));
    // The graph left out (no address, or it could not be encoded): none.
    self::assertSame([], Resolver::crumbs($trail, FALSE));
    // No trail: none.
    self::assertSame([], Resolver::crumbs(NULL, TRUE));
  }

}
