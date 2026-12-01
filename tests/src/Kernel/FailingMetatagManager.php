<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas_metatag\Resolver;
use Drupal\Core\Render\BubbleableMetadata;
use Drupal\metatag\MetatagManager;

/**
 * The Metatag module's manager, failing while the state says so.
 *
 * MetatagCoexistenceTest::testFailureKeepsHead() sets the state
 * "canvas_metatag_test.metatag_fails".
 */
final class FailingMetatagManager extends MetatagManager {

  /**
   * {@inheritdoc}
   */
  public function generateRawElements(array $tags, $entity = NULL, ?BubbleableMetadata $cache = NULL): array {
    // Only for the SEO head: the Metatag module's own output (blanked for an
    // owned page) runs as before.
    $ours = in_array(Resolver::class, array_column(debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 12), 'class'), TRUE);
    if ($ours && \Drupal::state()->get('canvas_metatag_test.metatag_fails')) {
      throw new \LogicException('The Metatag module failed.');
    }
    return parent::generateRawElements($tags, $entity, $cache);
  }

}
