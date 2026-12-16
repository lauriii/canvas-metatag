<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversNothing;
use PHPUnit\Framework\Attributes\Group;

/**
 * Every PHP class is internal: the module's PHP surface is its hooks.
 *
 * Project-health "Every PHP class is internal". testCheck() is the negative
 * control: the check tells a docblock without the tag from one with it.
 */
#[CoversNothing]
#[Group('canvas_metatag')]
final class InternalTest extends UnitTestCase {

  /**
   * Each file under src/ declares a class marked @internal.
   */
  public function testEveryClassIsInternal(): void {
    $root = dirname(__DIR__, 3);
    $files = [];
    foreach (["$root/src", "$root/modules/canvas_metatag_ai/src"] as $dir) {
      foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS)) as $file) {
        if ($file->getExtension() === 'php') {
          $files[] = $file->getPathname();
        }
      }
    }
    self::assertContains("$root/src/Resolver.php", $files);
    $unmarked = array_filter($files, static fn (string $file): bool => !self::internal((string) file_get_contents($file)));
    sort($unmarked);
    self::assertSame([], array_map(static fn (string $file): string => substr($file, strlen($root) + 1), $unmarked));
  }

  /**
   * The check can fail: a docblock without the tag is found as such.
   */
  public function testCheck(): void {
    self::assertTrue(self::internal("<?php\n/**\n * Doc.\n *\n * @internal\n */\n#[A(['x'])]\nfinal class X {}"));
    self::assertFalse(self::internal("<?php\n/**\n * Doc.\n */\n#[A(['x'])]\nfinal class X {}"));
  }

  /**
   * Whether the file's class, interface, trait or enum is marked @internal.
   *
   * Its docblock is the last one before the declaration, past attributes
   * and modifiers.
   */
  private static function internal(string $code): bool {
    $doc = NULL;
    $depth = 0;
    foreach (\PhpToken::tokenize($code) as $token) {
      if ($depth > 0) {
        $depth += match ($token->text) {
          '[' => 1,
          ']' => -1,
          default => 0,
        };
        continue;
      }
      if ($token->is(T_ATTRIBUTE)) {
        $depth = 1;
      }
      elseif ($token->is(T_DOC_COMMENT)) {
        $doc = $token->text;
      }
      elseif ($token->is([T_CLASS, T_INTERFACE, T_TRAIT, T_ENUM])) {
        return $doc !== NULL && preg_match('/^\s*\*\s*@internal\b/m', $doc) === 1;
      }
      elseif (!$token->is([T_WHITESPACE, T_COMMENT, T_FINAL, T_ABSTRACT, T_READONLY])) {
        $doc = NULL;
      }
    }
    return FALSE;
  }

}
