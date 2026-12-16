<?php

/**
 * @file
 * Hooks provided by the Canvas Metatag module.
 *
 * Stable surface: what a release keeps working within a major version.
 * - The two hooks below, hook_canvas_metatag_capabilities_alter() and
 *   hook_canvas_metatag_head_alter(), with their arguments and context keys.
 * - The content API's `head` and `breadcrumb` members, as docs/developers.md
 *   ("Headless delivery") describes them.
 * - The configuration `canvas_metatag.site` and the content template
 *   third-party setting `canvas_metatag`, as the configuration schema
 *   describes them.
 * - The settings.php key `canvas_metatag_public_base`.
 * - The permissions `edit canvas metatag`, `administer canvas metatag` and
 *   `use canvas metatag ai`.
 * - The drush command `canvas-metatag:vocabulary`.
 * - The route `canvas_metatag.settings`.
 *
 * Within a major version these only gain optional parts. Removals and
 * renames wait for the next major version. Stored data, in configuration or
 * in a page's field, changes only through an update hook that CHANGELOG.md
 * names.
 *
 * Everything else is not an API and may change in any release: every PHP
 * class and service (all are marked @internal), the SEO dialog's
 * `/canvas-metatag/api/*` routes, share image paths, `data/*.json`, scripts,
 * CSS classes and `data-*` attributes. Nor is the JSON stored in a page's
 * `canvas_metatag` field: code that needs a page's values reads its head,
 * through the hooks or the content API.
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
 * SEO dialog's Output all show the result. Rows a module adds show in the
 * dialog's Output as "Added by" and the module's name.
 *
 * What the module keeps:
 * - Rows the hook adds or changes skip the other tags policy, and are not
 *   checked against the keys the module sets: a second `robots` row with
 *   `noindex` hides the page from search as surely as the dialog's switch
 *   does, and only Output shows it. Add rows the module does not set.
 * - A text `title` replaces the module's title.
 * - Changes to `script` are undone: the structured data has its own path.
 *
 * What it leaves out:
 * - A row that is not a plain element is left out and logged once per
 *   request under `canvas_metatag`: a row that is not a list of attributes,
 *   an attribute whose value is not text, an attribute name that does not
 *   start with a lowercase letter or holds anything but lowercase letters,
 *   `:` and `-`, a name starting with `on`, a `meta` row with no `name` or
 *   `property`, or a `link` row with no `rel`.
 * - A `meta` row with an empty `content` and a `link` row without an absolute
 *   http(s) `href` are left out without a log entry, as the module's own
 *   empty rows are. So is the whole of a `meta` or `link` that is not a list.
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
