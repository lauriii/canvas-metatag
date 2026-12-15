<?php

/**
 * @file
 * Post update functions for Canvas Metatag AI.
 */

declare(strict_types=1);

/**
 * Implements hook_removed_post_updates().
 */
function canvas_metatag_ai_removed_post_updates(): array {
  return [
    'canvas_metatag_ai_post_update_search_prompt_length' => '1.0.0-alpha1',
  ];
}
