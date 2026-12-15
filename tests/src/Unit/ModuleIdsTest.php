<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\canvas_metatag\SchemaGraph;
use Drupal\canvas_metatag\Values;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;

/**
 * Tests the one list of ids the module emits, and the short ids.
 */
#[CoversClass(SchemaGraph::class)]
#[CoversClass(Values::class)]
#[Group('canvas_metatag')]
final class ModuleIdsTest extends UnitTestCase {

  /**
   * Every id a fixture graph's module nodes carry is on the list.
   */
  public function testEveryFixtureIdIsListed(): void {
    $files = glob(dirname(__DIR__, 3) . '/tests/fixtures/graphs/*.json');
    self::assertNotEmpty($files);
    foreach ($files as $file) {
      $fixture = json_decode((string) file_get_contents($file), TRUE, 64, JSON_THROW_ON_ERROR);
      $anchors = ['home' => $fixture['ctx']['home'], 'url' => $fixture['ctx']['url']];
      array_walk_recursive($fixture['graph'], static function (mixed $value, int|string $key) use ($anchors, $file): void {
        if ($key !== '@id' || !str_starts_with((string) $value, $anchors['home'])) {
          return;
        }
        // An id of another page of this site is that page's own.
        [$address, $name] = explode('#', (string) $value, 2) + [1 => ''];
        $anchor = SchemaGraph::MODULE_IDS[$name] ?? (str_starts_with($name, SchemaGraph::COMPONENT_PREFIX) ? 'url' : NULL);
        self::assertNotNull($anchor, basename($file) . ": $value");
        if ($anchor === 'home') {
          self::assertSame($anchors['home'], $address . '', basename($file) . ": $value");
        }
      });
    }
  }

  /**
   * A short id of the site's own items points at it from any page.
   */
  public function testShortIdsResolve(): void {
    $result = SchemaGraph::build([
      'home' => 'https://www.example.com/',
      'url' => 'https://www.example.com/about',
      'identity' => ['kind' => 'organization', 'name' => 'Example', 'same_as' => []],
    ], ['custom' => '{"@type": "Review", "@id": "#review", "author": {"@id": "#identity"}, "about": {"@id": "#local"}}'], static fn (): mixed => NULL);
    $review = end($result['graph']['@graph']);
    self::assertSame(['@id' => 'https://www.example.com/#identity'], $review['author']);
    self::assertSame(['@id' => 'https://www.example.com/about#local'], $review['about']);
    self::assertSame('https://www.example.com/about#review', $review['@id']);

    // Ids the module does not emit are the page's own, like any other.
    $custom = '[{"@type": "MerchantReturnPolicy", "@id": "#return-policy", "name": "Returns"},'
      . '{"@type": "Offer", "@id": "#offer", "hasMerchantReturnPolicy": {"@id": "#return-policy"}},'
      . '{"@type": "Organization", "@id": "#group", "name": "Example Group"}]';
    [$values, $errors] = Values::clean(['schema' => ['custom' => $custom]], 'page', static fn (): bool => TRUE);
    self::assertSame([], $errors);
    $graph = SchemaGraph::build([
      'home' => 'https://www.example.com/',
      'url' => 'https://www.example.com/shipping',
      'identity' => ['kind' => 'organization', 'name' => 'Example', 'same_as' => []],
    ], $values['schema'], static fn (): mixed => NULL)['graph']['@graph'];
    $byId = array_column($graph, NULL, '@id');
    self::assertSame('Returns', $byId['https://www.example.com/shipping#return-policy']['name']);
    self::assertSame(['@id' => 'https://www.example.com/shipping#return-policy'], $byId['https://www.example.com/shipping#offer']['hasMerchantReturnPolicy']);
    self::assertSame('Example Group', $byId['https://www.example.com/shipping#group']['name']);
  }

  /**
   * Every id on the list is one the module emits.
   */
  public function testEveryListedIdIsEmitted(): void {
    $image = ['url' => 'https://cms.example.com/hello.jpg', 'width' => 1200, 'height' => 630, 'alt' => 'A hand'];
    $graph = SchemaGraph::build([
      'home' => 'https://www.example.com/',
      'url' => 'https://www.example.com/blog/hello',
      'title' => 'Hello',
      'identity' => ['kind' => 'organization', 'name' => 'Example', 'same_as' => []],
      'logo' => ['url' => 'https://cms.example.com/logo.png', 'width' => 10, 'height' => 10],
      'image' => $image,
      'facts' => ['title' => 'Hello'],
      'breadcrumb' => [
        ['name' => 'Home', 'url' => 'https://www.example.com/'],
        ['name' => 'Hello', 'url' => ''],
      ],
    ], ['type' => 'Article'], static fn (array $value, string $kind): mixed => match (TRUE) {
      $kind === 'image' => $image,
      ($value['fact'] ?? NULL) === 'title' => 'Hello',
      default => NULL,
    })['graph']['@graph'];
    $names = array_map(static fn (string $id): string => substr($id, strpos($id, '#') + 1), array_column($graph, '@id'));
    $listed = array_keys(SchemaGraph::MODULE_IDS);
    sort($listed);
    sort($names);
    self::assertSame($listed, $names);
  }

  /**
   * Items stored with the module's ids are output apart from its own nodes.
   */
  public function testStoredReservedIds(): void {
    $ctx = [
      'home' => 'https://www.example.com/',
      'url' => 'https://www.example.com/about',
      'identity' => ['kind' => 'organization', 'name' => 'Example', 'same_as' => []],
      'breadcrumb' => [
        ['name' => 'Home', 'url' => 'https://www.example.com/'],
        ['name' => 'About', 'url' => ''],
      ],
    ];
    $stored = '[{"@id":"#identity","@type":"Organization","name":"Acme Logistics"},'
      . '{"@type":"Review","author":{"@id":"#identity"}},'
      . '{"@id":"#breadcrumb","@type":"BreadcrumbList","name":"Mine"},'
      . '{"@type":"Thing","subjectOf":{"@id":"#breadcrumb"}}]';
    // Read as the resolver reads a page.
    $schema = Values::clean(['schema' => ['custom' => $stored]], 'page', NULL)[0]['schema'];
    $graph = SchemaGraph::build($ctx, $schema, static fn (): mixed => NULL)['graph']['@graph'];
    $own = SchemaGraph::build($ctx, [], static fn (): mixed => NULL)['graph']['@graph'];
    $byId = static fn (array $graph): array => array_column($graph, NULL, '@id');

    // The module's identity and trail are as they are without the items.
    foreach (['https://www.example.com/#identity', 'https://www.example.com/about#breadcrumb'] as $id) {
      self::assertSame($byId($own)[$id], $byId($graph)[$id], $id);
    }
    self::assertSame('Acme Logistics', $byId($graph)['https://www.example.com/about#identity-2']['name']);
    self::assertSame('Mine', $byId($graph)['https://www.example.com/about#breadcrumb-2']['name']);
    $types = array_column($graph, NULL, '@type');
    self::assertSame(['@id' => 'https://www.example.com/about#identity-2'], $types['Review']['author']);
    self::assertSame(['@id' => 'https://www.example.com/about#breadcrumb-2'], $types['Thing']['subjectOf']);
  }

  /**
   * A hand-added item never takes one of the list's ids, nor another's.
   */
  public function testRefused(): void {
    self::assertSame(
      '“#webpage” is made by this page. Use Add details, or give the item another @id.',
      Values::clean(['schema' => ['custom' => '{"@type": "Thing", "@id": "#webpage"}']], 'page', static fn (): bool => TRUE)[1]['schema.custom'],
    );
    self::assertSame(
      '“#acme” is used by two items. Give the second another @id.',
      Values::clean(['schema' => ['custom' => '[{"@type": "Organization", "@id": "#acme"}, {"@type": "Organization", "@id": "#acme"}]']], 'page', static fn (): bool => TRUE)[1]['schema.custom'],
    );
    foreach (array_keys(SchemaGraph::MODULE_IDS) as $name) {
      self::assertTrue(Values::reserved("#$name"), $name);
    }
    // The breadcrumb trail's, on the page.
    self::assertSame('url', SchemaGraph::MODULE_IDS['breadcrumb']);
    self::assertTrue(Values::reserved('#c-0f9b'));
    self::assertFalse(Values::reserved('#identity-2'));
    // Ids the module does not emit are free.
    self::assertFalse(Values::reserved('#return-policy'));
    self::assertFalse(Values::reserved('#group'));
  }

}
