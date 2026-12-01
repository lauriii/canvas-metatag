<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Traits;

use Drupal\canvas_metatag\Values;

/**
 * Protocol names that services read, from the tag policy.
 *
 * Tests name them through the policy (data/head-tag-policy.json), so that
 * the names live in that one data file.
 */
trait PolicyNamesTrait {

  /**
   * A verification name of the policy, by its position.
   */
  protected static function verificationName(int $at = 0): string {
    return Values::tagPolicy()['verification'][$at];
  }

  /**
   * The Metatag module's plugin id for a verification name.
   */
  protected static function metatagPlugin(string $name): string {
    return str_replace(['-', '.', ':'], '_', $name);
  }

  /**
   * The crawler AI use is emitted for.
   */
  protected static function aiUseCrawler(): string {
    return Values::tagPolicy()['ai_use_crawler'];
  }

  /**
   * A crawler name a row may not have, other than the AI use one.
   */
  protected static function searchCrawler(): string {
    return Values::tagPolicy()['crawlers'][0];
  }

}
