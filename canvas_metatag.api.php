<?php

/**
 * @file
 * Hooks provided by the Canvas Metatag module.
 */

declare(strict_types=1);

/**
 * @addtogroup hooks
 * @{
 */

/**
 * Alters the optional capabilities the SEO dialog is told about.
 *
 * The result is the `capabilities` member of the dialog's state. Its only
 * member is `ai`: NULL when suggestions are not offered to the current user,
 * else a map with `available` (bool) and `reason` (NULL, 'no_provider',
 * 'not_usable' or 'no_prompt').
 *
 * @param array<string, mixed> $capabilities
 *   The capabilities; `ai` is NULL when this hook is invoked.
 */
function hook_canvas_metatag_capabilities_alter(array &$capabilities): void {
  if (\Drupal::currentUser()->hasPermission('use canvas metatag ai')) {
    $capabilities['ai'] = ['available' => TRUE, 'reason' => NULL];
  }
}

/**
 * Alters the head of a Canvas page or a template-rendered node.
 *
 * Invoked once per head, after the module has built it and before any
 * consumer gets it: the coupled HTML head, the canvas_headless `head` and the
 * SEO dialog's Output all show the result. The other tags policy does not
 * apply to these rows, but each must still be a plain element: `meta` rows
 * with a `name` or `property` and a non-empty `content`, `link` rows with a
 * `rel` and an absolute http(s) `href`, every attribute a string, its name
 * of lowercase letters, `:` and `-`, never starting with `on`. Other rows are
 * left out (and logged under `canvas_metatag`). Changes to `script` are
 * undone: the structured data has its own path. Rows a module adds show in
 * the dialog's Output as "Added by" and the module's name.
 *
 * The hook is trusted code. Unlike other tags, its rows are not checked
 * against the keys the module sets: a second `robots` row with `noindex`
 * hides the page from search as surely as the dialog's switch does, without
 * the dialog showing it anywhere but Output. Add rows the module does not
 * set.
 *
 * Add to `$context['cacheability']` whatever a row depends on. Never make a
 * row depend on the current user (a `user` cache context): the hook's
 * cacheability is merged as given, so the whole head, and the page around it,
 * would then vary by visitor.
 *
 * @param array $head
 *   The head: `title` (string), `meta` and `link` (lists of attribute maps)
 *   and `script`.
 * @param array $context
 *   The entity and more. `entity`: the Canvas page or node (in its
 *   language); `draft`: whether it is an editor's preview of a draft;
 *   `cacheability`: the \Drupal\Core\Cache\CacheableMetadata of the head.
 */
function hook_canvas_metatag_head_alter(array &$head, array $context): void {
  $head['link'][] = ['rel' => 'manifest', 'href' => 'https://example.com/manifest.webmanifest'];
  $context['cacheability']->addCacheTags(['config:system.site']);
}

/**
 * @} End of "addtogroup hooks".
 */
