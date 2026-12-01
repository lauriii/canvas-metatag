<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\canvas_metatag\Controller\ApiController;
use Drupal\canvas_metatag\Values;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;

/**
 * Tests how a refused row sent back as stored is carried.
 *
 * Write mode leaves a refused row out of its list, so a row's sent index is
 * not its index there: rows are carried by what they are, in sent order.
 */
#[CoversClass(ApiController::class)]
#[Group('canvas_metatag')]
final class ApiCarryTest extends UnitTestCase {

  /**
   * A carried middle row keeps its place; the rows after it keep theirs.
   */
  public function testMiddleRow(): void {
    $row = static fn (string $key, array $value): array => [
      'element' => 'meta',
      'attr' => 'name',
      'key' => $key,
      'value' => $value,
    ];
    $gone = ['source' => ['expression' => 'ℹ︎␜entity:node:article␝field_gone␞␟value', 'sourceType' => 'entity-field']];
    $sent = [
      'tags' => [
        $row('citation_title', ['text' => 'First']),
        $row('fediverse:creator', $gone),
        $row('dcterms.rights', ['text' => 'Third']),
      ],
    ];
    // What write mode made of it: the middle row refused, the list compacted.
    $refused = ['tags.1.value' => 'Choose a field from the list.'];
    [$clean, $errors] = Values::clean($sent, 'template', static fn (array $source): bool => !str_contains($source['expression'], 'field_gone'));
    self::assertSame($refused, $errors);
    self::assertCount(2, $clean['tags']);

    $stored = Values::clean($sent, 'template', NULL)[0];
    [$carried, $left] = self::carry($sent, $clean, $errors, $stored);
    self::assertSame([], $left);
    self::assertSame(['citation_title', 'fediverse:creator', 'dcterms.rights'], array_column($carried['tags'], 'key'));
    self::assertSame($stored['tags'], $carried['tags']);

    // A refused row the stored values do not have keeps its error, and the
    // others are not shifted onto it.
    $other = $sent;
    $other['tags'][1] = $row('citation_author', $gone);
    [, $errors] = Values::clean($other, 'template', static fn (array $source): bool => !str_contains($source['expression'], 'field_gone'));
    [, $left] = self::carry($other, $clean, $errors, $stored);
    self::assertSame($refused, $left);
  }

  /**
   * Calls the controller's carry().
   */
  private static function carry(array $sent, array $clean, array $errors, array $current): array {
    $method = new \ReflectionMethod(ApiController::class, 'carry');
    return $method->invoke(NULL, $sent, $clean, $errors, $current, 'template');
  }

}
