<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag_head_test\Hook;

use Drupal\Core\Hook\Attribute\Hook;

/**
 * Changes the head as the state "canvas_metatag_head_test" says.
 *
 * `meta` and `link`: rows appended to those lists; `script`: an entry
 * appended to the scripts; `tag`: a cache tag added to the head; `throw`: an
 * `entity_type:id` key, such as `canvas_page:1`, whose head throws. Before it
 * throws, the path of the request it saw goes in the state
 * "canvas_metatag_head_test_path".
 */
final class HeadHooks {

  /**
   * Implements hook_canvas_metatag_head_alter().
   */
  #[Hook('canvas_metatag_head_alter')]
  public function headAlter(array &$head, array $context): void {
    $change = \Drupal::state()->get('canvas_metatag_head_test', []);
    $entity = $context['entity'];
    if (isset($change['throw']) && $change['throw'] === $entity->getEntityTypeId() . ':' . $entity->id()) {
      \Drupal::state()->set('canvas_metatag_head_test_path', \Drupal::request()->getPathInfo());
      throw new \RuntimeException('Head test failure.');
    }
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
