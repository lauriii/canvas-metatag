<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag_head_test\Hook;

use Drupal\Core\Hook\Attribute\Hook;

/**
 * Changes the head as the state "canvas_metatag_head_test" says.
 *
 * `meta` and `link`: rows appended to those lists; `script`: an entry
 * appended to the scripts; `tag`: a cache tag added to the head.
 */
final class HeadHooks {

  /**
   * Implements hook_canvas_metatag_head_alter().
   */
  #[Hook('canvas_metatag_head_alter')]
  public function headAlter(array &$head, array $context): void {
    $change = \Drupal::state()->get('canvas_metatag_head_test', []);
    foreach (['meta', 'link'] as $list) {
      foreach ($change[$list] ?? [] as $row) {
        $head[$list][] = $row;
      }
    }
    if (isset($change['script'])) {
      $head['script'][] = $change['script'];
    }
    if (isset($change['tag'])) {
      $context['cacheability']->addCacheTags([$change['tag']]);
    }
  }

}
