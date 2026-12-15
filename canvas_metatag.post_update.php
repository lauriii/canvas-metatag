<?php

/**
 * @file
 * Post update functions for Canvas Metatag.
 */

declare(strict_types=1);

/**
 * Implements hook_removed_post_updates().
 */
function canvas_metatag_removed_post_updates(): array {
  return [
    'canvas_metatag_post_update_values_as_parts' => '1.0.0-alpha1',
    'canvas_metatag_post_update_event_organizer' => '1.0.0-alpha1',
    'canvas_metatag_post_update_country_codes' => '1.0.0-alpha1',
    'canvas_metatag_post_update_own_jsonld_as_written' => '1.0.0-alpha1',
    'canvas_metatag_post_update_reserve_breadcrumb' => '1.0.0-alpha1',
    'canvas_metatag_post_update_page_text' => '1.0.0-alpha1',
    'canvas_metatag_post_update_share_fallback' => '1.0.0-alpha1',
    'canvas_metatag_post_update_front_page' => '1.0.0-alpha1',
  ];
}
