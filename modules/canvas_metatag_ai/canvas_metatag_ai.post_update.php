<?php

/**
 * @file
 * Post update functions for Canvas Metatag AI.
 */

declare(strict_types=1);

use Drupal\Component\Serialization\Yaml;
use Drupal\ai\Entity\AiPrompt;

/**
 * Asks an unchanged search result prompt for descriptions of one line.
 *
 * The shipped prompt now asks for 120 to 145 characters, which fit one
 * desktop result line. A prompt the site has edited is left as it is.
 */
function canvas_metatag_ai_post_update_search_prompt_length(): string {
  $file = __DIR__ . '/config/install/ai.ai_prompt.canvas_metatag_search__default.yml';
  $shipped = Yaml::decode((string) file_get_contents($file))['prompt'];
  $previous = str_replace('120 to 145 characters', '120 to 155 characters', $shipped);
  $prompt = AiPrompt::load('canvas_metatag_search__default');
  if (!$prompt) {
    return 'There is no search result prompt to update.';
  }
  if ($prompt->get('prompt') === $shipped) {
    return 'The search result prompt already asks for descriptions of 120 to 145 characters.';
  }
  if ($prompt->get('prompt') !== $previous) {
    return 'The search result prompt was changed on this site, so it is left as it is.';
  }
  $prompt->set('prompt', $shipped)->save();
  return 'The search result prompt now asks for descriptions of 120 to 145 characters.';
}
