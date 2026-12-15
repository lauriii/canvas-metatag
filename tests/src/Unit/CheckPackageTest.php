<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversNothing;
use PHPUnit\Framework\Attributes\Group;
use Symfony\Component\Filesystem\Filesystem;
use Symfony\Component\Process\Process;
use Symfony\Component\Yaml\Yaml;

// cspell:ignore gpgsign
/**
 * What a release holds: scripts/check-package.sh and the CI jobs that run it.
 *
 * Each case commits a few files, with the module's .gitattributes, to a
 * throwaway repository and runs the script there (project-health "A release
 * holds only the module", "The package check finds a partial package", "The
 * repository keeps no large files", "The dialog is built for each release,
 * never committed" and "CI jobs use the template's stages").
 */
#[CoversNothing]
#[Group('canvas_metatag')]
final class CheckPackageTest extends UnitTestCase {

  /**
   * The files every release needs, and two that a release leaves out.
   */
  private const MODULE = [
    'extension/src/index.html' => '',
    'extension/package.json' => '{}',
    'extension/package-lock.json' => '{}',
    'examples/headless-next/canvas-head.tsx' => '',
    'openspec/specs/one/spec.md' => '',
  ];

  /**
   * The built dialog, as a release commit tracks it.
   */
  private const BUILD = [
    'extension/dist/index.html' => '',
    'extension/dist/main.js' => '',
    'extension/dist/main.css' => '',
    'extension/dist/THIRD-PARTY-NOTICES.txt' => '',
  ];

  /**
   * The throwaway repositories, removed after each test.
   *
   * @var list<string>
   */
  private array $repositories = [];

  /**
   * {@inheritdoc}
   */
  protected function tearDown(): void {
    (new Filesystem())->remove($this->repositories);
    parent::tearDown();
  }

  /**
   * A branch commit without the build passes, and asks for no built file.
   */
  public function testBranchCommit(): void {
    [$code, $output] = $this->check();
    self::assertSame(0, $code, $output);
    self::assertMatchesRegularExpression('/^check-package: HEAD holds 4 files, \d+ bytes with the build \(limit 9437184\)\.$/', trim($output));
  }

  /**
   * Each path the release leaves out is named when the archive holds it.
   */
  public function testArchive(): void {
    [$code, $output] = $this->check(['.gitattributes' => '']);
    self::assertSame(1, $code);
    self::assertStringStartsWith("In the archive, but left out of a release (.gitattributes):\n", $output);
    self::assertStringContainsString("\nopenspec/specs/one/spec.md\n", $output);
    self::assertStringContainsString("\nexamples/headless-next/canvas-head.tsx\n", $output);

    $attributes = file_get_contents(dirname(__DIR__, 3) . '/.gitattributes');
    self::assertStringContainsString("/examples export-ignore\n", $attributes);
    [$code, $output] = $this->check(['.gitattributes' => str_replace("/examples export-ignore\n", '', $attributes)]);
    self::assertSame(1, $code);
    self::assertSame("In the archive, but left out of a release (.gitattributes):\nexamples/\nexamples/headless-next/\nexamples/headless-next/canvas-head.tsx", trim($output));
  }

  /**
   * A screenshot under openspec/ and a large fixture are named.
   */
  public function testLargeFiles(): void {
    [$code, $output] = $this->check([
      'openspec/changes/some-change/after.png' => 'png',
      'tests/fixtures/large.json' => str_repeat('x', 2 * 1048576),
    ]);
    self::assertSame(1, $code);
    self::assertStringContainsString("pr-screenshots branch):\nopenspec/changes/some-change/after.png", $output);
    self::assertStringContainsString("(1,048,576 bytes):\ntests/fixtures/large.json (2097152 bytes)", $output);
  }

  /**
   * A branch commit never tracks the build; a release commit holds all of it.
   */
  public function testBuild(): void {
    [$code, $output] = $this->check(['extension/dist/index.html' => '']);
    self::assertSame(1, $code);
    self::assertStringContainsString("release commit holds (git rm -r --cached extension/dist):\nextension/dist/index.html", $output);

    $partial = self::BUILD;
    unset($partial['extension/dist/THIRD-PARTY-NOTICES.txt']);
    [$code, $output] = $this->check($partial, ['--release']);
    self::assertSame(1, $code);
    self::assertSame('Missing from the archive: extension/dist/THIRD-PARTY-NOTICES.txt', trim($output));

    [$code, $output] = $this->check(self::BUILD, ['--release']);
    self::assertSame(0, $code, $output);
  }

  /**
   * The size counts the build on disk when the commit tracks none.
   */
  public function testSize(): void {
    [$code, $output] = $this->check(built: ['extension/dist/main.js' => str_repeat('x', 9437184)]);
    self::assertSame(1, $code);
    self::assertMatchesRegularExpression('/^The archive with the build is \d+ bytes, over the limit of 9437184\.$/', trim($output));
  }

  /**
   * Every job uses a stage of the template; only a v tag releases.
   */
  public function testCiJobs(): void {
    $ci = Yaml::parseFile(dirname(__DIR__, 3) . '/.gitlab-ci.yml', Yaml::PARSE_CUSTOM_TAGS);
    foreach ($ci as $name => $job) {
      if (!in_array($name, ['include', 'variables'], TRUE) && !str_starts_with($name, '.')) {
        self::assertContains($job['stage'] ?? 'test', ['build', 'validate', 'test'], $name);
      }
    }
    self::assertContains('sh scripts/check-package.sh', $ci['repo-hygiene']['script']);
    self::assertContains('sh scripts/check-package.sh --release', $ci['release']['script']);
    self::assertCount(1, $ci['release']['rules']);
    self::assertSame(['if'], array_keys($ci['release']['rules'][0]));
    self::assertStringStartsWith('$CI_COMMIT_TAG =~ ', $ci['release']['rules'][0]['if']);
    [, $pattern] = explode(' =~ ', $ci['release']['rules'][0]['if']);
    // The tag pushed without the v starts no second release.
    foreach (['v1.0.0-alpha1', 'v1.2.3', 'v1.0.0-rc2'] as $tag) {
      self::assertSame(1, preg_match($pattern, $tag), $tag);
    }
    foreach (['1.0.0-alpha1', 'v1.0.0-dev', 'v1.x'] as $tag) {
      self::assertSame(0, preg_match($pattern, $tag), $tag);
    }

    // A pushed tag never moves: no -f on the tag, no --force on the push.
    $script = $ci['release']['script'];
    self::assertContains('git tag "$VERSION"', $script);
    self::assertContains('git push origin "refs/tags/$VERSION"', $script);
    $published = preg_grep('/^git (tag|push)\b/', $script);
    self::assertCount(2, $published);
    self::assertSame([], preg_grep('/\s(-f|--force)\b/', $published));
    // The build runs every package's code: never with the token. The remote
    // gets the token after it.
    $build = array_keys(preg_grep('/npm ci/', $script));
    $remote = array_keys(preg_grep('/git remote set-url/', $script));
    self::assertCount(1, $build);
    self::assertCount(1, $remote);
    self::assertStringStartsWith('(unset GITLAB_CI_RELEASE_TOKEN; ', $script[$build[0]]);
    self::assertStringContainsString('npm ci --ignore-scripts', $script[$build[0]]);
    self::assertGreaterThan($build[0], $remote[0]);

    // Merge requests test the frontend job's build; nothing compares a build
    // with committed files.
    self::assertContains('frontend', $ci['playwright']['needs']);
    self::assertContains('frontend', $ci['repo-hygiene']['needs']);
    self::assertArrayNotHasKey('build-assets', $ci);
  }

  /**
   * Commits the module's files to a new repository and checks HEAD.
   *
   * @param array<string, string> $files
   *   Files to commit besides MODULE and the module's .gitattributes, by path.
   * @param list<string> $arguments
   *   The script's arguments.
   * @param array<string, string> $built
   *   Files written after the commit, untracked, by path.
   *
   * @return array{int, string}
   *   The exit code, and what the script printed.
   */
  private function check(array $files = [], array $arguments = [], array $built = []): array {
    $repository = $this->repositories[] = sys_get_temp_dir() . '/check-package-' . bin2hex(random_bytes(6));
    $filesystem = new Filesystem();
    $files += ['.gitattributes' => file_get_contents(dirname(__DIR__, 3) . '/.gitattributes')] + self::MODULE;
    foreach ($files as $path => $text) {
      $filesystem->dumpFile("$repository/$path", $text);
    }
    $git = ['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false'];
    foreach ([['init', '-q'], ['add', '-A'], ['commit', '-qm', 'Test']] as $command) {
      (new Process([...$git, ...$command], $repository))->mustRun();
    }
    foreach ($built as $path => $text) {
      $filesystem->dumpFile("$repository/$path", $text);
    }
    $process = new Process(['sh', dirname(__DIR__, 3) . '/scripts/check-package.sh', ...$arguments], $repository);
    $process->run();
    return [$process->getExitCode(), $process->getOutput() . $process->getErrorOutput()];
  }

}
