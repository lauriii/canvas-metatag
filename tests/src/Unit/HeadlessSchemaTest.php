<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\Tests\UnitTestCase;
use JsonSchema\Constraints\Constraint;
use JsonSchema\Validator;
use PHPUnit\Framework\Attributes\CoversNothing;
use PHPUnit\Framework\Attributes\Group;

/**
 * Tests what the headless schema accepts and refuses.
 */
#[CoversNothing]
#[Group('canvas_metatag')]
final class HeadlessSchemaTest extends UnitTestCase {

  /**
   * A minimal content API body that carries the module's head.
   */
  private const BODY = '{
    "content": [],
    "head": {
      "title": "Lamps | Example",
      "meta": [{"name": "description", "content": "Lamps for every desk."}],
      "link": [{"rel": "canonical", "href": "https://www.example.com/shop/lamps"}],
      "script": [{"type": "application/ld+json", "textContent": {"@context": "https://schema.org"}}]
    },
    "canvasMetatag": {"contract": 1, "breadcrumb": [{"name": "Home", "url": "https://www.example.com/"}]},
    "route": {},
    "context": {}
  }';

  /**
   * The schema refuses a broken promise and allows an addition.
   */
  public function testControls(): void {
    self::assertSame([], self::errors(json_decode(self::BODY)));
    $refused = [
      'contract 2' => static fn (object $body) => $body->canvasMetatag->contract = 2,
      'a fifth key in head' => static fn (object $body) => $body->head->style = [],
      'no script in head' => static function (object $body): void {
        unset($body->head->script);
      },
      'a crumb without url' => static function (object $body): void {
        unset($body->canvasMetatag->breadcrumb[0]->url);
      },
      'no canvasMetatag' => static function (object $body): void {
        unset($body->canvasMetatag);
      },
    ];
    foreach ($refused as $case => $change) {
      $body = json_decode(self::BODY);
      $change($body);
      self::assertNotSame([], self::errors($body), $case);
    }
    $allowed = [
      'a member in canvasMetatag' => static fn (object $body) => $body->canvasMetatag->trail = 'later',
      'a second script' => static fn (object $body) => $body->head->script[] = $body->head->script[0],
    ];
    foreach ($allowed as $case => $change) {
      $body = json_decode(self::BODY);
      $change($body);
      self::assertSame([], self::errors($body), $case);
    }
  }

  /**
   * Validates a body against the schema, in the dialect it declares.
   *
   * The kernel test checks real responses with it too.
   *
   * @return list<array<string, mixed>>
   *   The errors, none for a valid body.
   */
  public static function errors(object $body): array {
    $schema = json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/docs/headless.schema.json'));
    $validator = new Validator();
    $validator->validate($body, $schema, Constraint::CHECK_MODE_STRICT);
    return $validator->getErrors();
  }

}
