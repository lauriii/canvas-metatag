<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\canvas_metatag\Values;
use Drupal\Tests\canvas_metatag\Traits\PolicyNamesTrait;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;

/**
 * Tests the tag policy file and the floor it cannot lift.
 */
#[CoversClass(Values::class)]
#[Group('canvas_metatag')]
final class TagPolicyTest extends UnitTestCase {

  use PolicyNamesTrait;

  /**
   * The file loads, and every id it uses has its sentence or control.
   */
  public function testFile(): void {
    $file = json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/data/head-tag-policy.json'), TRUE, 16, JSON_THROW_ON_ERROR);
    $policy = Values::tagPolicy();
    foreach ($policy['denied'] as $key => $reason) {
      self::assertArrayHasKey($reason, $policy['reasons'], $key);
      self::assertSame($key, strtolower($key), 'keys are lower case');
    }
    foreach ([...array_values($policy['owned']), ...array_values($policy['owned_prefixes'])] as $control) {
      self::assertArrayHasKey($control, $policy['controls']);
      self::assertNotSame('', $policy['controls'][$control]['where']);
      self::assertArrayHasKey('field', $policy['controls'][$control]);
    }
    self::assertContains($policy['ai_use_crawler'], $file['crawlers']);
    self::assertSame(array_values(array_unique($policy['verification'])), $policy['verification']);
    self::assertSame([], array_diff($file['verification_more'], $file['verification']));
    self::assertSame([], array_intersect($policy['verification'], array_keys($policy['denied'])));
    foreach ([
      'key',
      'owned',
      'site_only',
      'relation',
      'language_link',
      'scheme',
      'content',
      'address',
      'rows',
      'offs',
      'per_key',
      'script',
      'element',
      'attribute',
      'nothing',
      'too_long',
      'already',
      'added',
    ] as $message) {
      self::assertNotEmpty($policy['messages'][$message] ?? NULL, $message);
    }
    // Sentences end with a full stop; the verdict words of the paste list
    // do not.
    foreach ($policy['reasons'] as $sentence) {
      self::assertStringEndsWith('.', $sentence);
    }
    self::assertSame(['application/rss+xml', 'application/atom+xml', 'application/feed+json'], array_keys($policy['feeds']));
  }

  /**
   * The floor holds whatever a policy file says.
   */
  public function testFloor(): void {
    // The floor Values applies to the file it reads.
    $lax = (new \ReflectionMethod(Values::class, 'floor'))->invoke(NULL, [
      'elements' => ['meta', 'link', 'base', 'script'],
      'relations' => ['me', 'stylesheet', 'preload'],
      'crawlers' => [],
      'ai_use_crawler' => 'ai-crawler',
    ]);
    // A file can narrow the relations, never widen them or the elements.
    self::assertSame(['me'], $lax['relations']);
    self::assertSame(['meta', 'link'], $lax['elements']);
    // The AI use crawler is never a row, also when the file forgets it.
    self::assertSame(['ai-crawler'], $lax['crawlers']);

    // Attributes and schemes are refused by code: a row has no other
    // attribute, and scheme() reads no file.
    $row = static fn (array $row): ?string => Values::tagProblem($row, 'page')['message'] ?? NULL;
    self::assertSame('Only meta and link tags can be added.', $row(['element' => 'base', 'attr' => 'rel', 'key' => 'x']));
    self::assertSame('This value is not valid.', $row(['element' => 'meta', 'attr' => 'http-equiv', 'key' => 'refresh']));
    self::assertSame('This value is not valid.', $row(['element' => 'meta', 'attr' => 'charset', 'key' => 'utf-8']));
    self::assertSame('This value is not valid.', $row(['element' => 'meta', 'attr' => 'itemprop', 'key' => 'name']));
    $value = static function (string $element, string $text): array {
      $row = $element === 'meta'
        ? ['element' => 'meta', 'attr' => 'name', 'key' => 'al:web:url']
        : ['element' => 'link', 'attr' => 'rel', 'key' => 'author'];
      return Values::clean(['tags' => [$row + ['value' => ['text' => $text]]]], 'page', static fn (): bool => FALSE)[1];
    };
    self::assertSame(['tags.0.value' => 'Addresses starting with vbscript: are not allowed.'], $value('meta', ' VBScript:msgbox'));
    self::assertSame(['tags.0.value' => 'Addresses starting with file: are not allowed.'], $value('link', 'file:///etc/passwd'));
    self::assertSame([], $value('meta', 'example://open'));
  }

  /**
   * The Metatag module's tags pass the policy, verification names included.
   */
  public function testMetatagScope(): void {
    $meta = static fn (string $key): array => ['element' => 'meta', 'attr' => 'name', 'key' => $key];
    self::assertNull(Values::tagProblem($meta(self::verificationName()), 'metatag'));
    self::assertNull(Values::tagProblem($meta('theme-color'), 'metatag'));
    self::assertSame('og:image:url is set in Social › Image.', Values::tagProblem([
      'attr' => 'property',
      'key' => 'og:image:url',
    ] + $meta(''), 'metatag')['message']);
    self::assertSame('social_image', Values::tagProblem($meta('twitter:image'), 'metatag')['control']);
    self::assertSame('social_title', Values::tagProblem($meta('twitter:title'), 'metatag')['control']);
    self::assertSame('Only profile, author, license and feed links can be added.', Values::tagProblem([
      'element' => 'link',
      'attr' => 'rel',
      'key' => 'image_src',
    ], 'metatag')['message']);

    // No cap: Metatag lists its sharing tags first, and the tags that pass
    // come after them (head-output "Metatag's other tags are the outermost
    // layer").
    $rows = [];
    for ($i = 0; $i < 22; $i++) {
      $rows[] = [
        'element' => 'meta',
        'attr' => 'property',
        'key' => 'og:image:url',
        'value' => ['text' => "https://cms.example.com/$i.png"],
      ];
    }
    for ($i = 0; $i < 11; $i++) {
      $rows[] = ['value' => ['text' => "$i"]] + $meta('rating');
    }
    $rows[] = ['value' => ['text' => '#0F8A7E']] + $meta('theme-color');
    $read = Values::readTags($rows, 'metatag');
    self::assertCount(12, $read);
    self::assertSame('theme-color', $read[11]['key']);
    // A scope's own rows stay capped.
    self::assertCount(11, Values::readTags(array_slice($rows, 22), 'site'), 'ten rating tags and the theme colour');
  }

}
