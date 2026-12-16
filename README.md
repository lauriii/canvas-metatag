<img src="assets/icon.svg" width="64" height="64" alt="">

# Canvas Metatag

Search, sharing and structured data for Drupal Canvas. It replaces the
Metatag module on Canvas pages and on content shown through a Canvas
content template.

The module adds an **SEO** dialog to the Canvas editor, where the page is
edited, and renders the result: title, description, robots, canonical,
hreflang, Open Graph, a card hint and one JSON-LD `@graph`. It works for
pages Drupal renders itself and for sites that deliver through
`canvas_headless`.

## Requirements

- Drupal core 11.3 or later, on PHP 8.3 or later.
- [Drupal Canvas](https://www.drupal.org/project/canvas). The module is
  developed and tested against Canvas 1.x-dev. Earlier releases are untested.

To make share images (see [Sharing](docs/editors.md#sharing)): PHP's GD
extension with FreeType, and public files on the server's own disk. Without
them, pages share their original images, and the status report's "SEO share
images" row says why.

Optional, each detected when present: `canvas_headless` (headless delivery),
`content_translation` (hreflang), the `ai` module 1.5 or later (suggestions,
through the `canvas_metatag_ai` submodule), the Metatag module (see below) and
the Address module's fields (see
[Address fields](docs/editors.md#address-fields)).

The dialog reads the editor's state and writes into the editor's drafts. Canvas
has no public API for either yet, so the module depends on Canvas internals.
`tests/e2e/host-contract.spec.ts` checks every one of them against the real
editor and is the test that fails when Canvas changes. How the module is built,
and the full list of those internals with the test that pins each, is in
[ARCHITECTURE.md](ARCHITECTURE.md).

## Quick start

1. Add the module and enable it:

   ```bash
   composer require drupal/canvas_metatag
   drush en canvas_metatag
   ```

2. Grant "Edit SEO settings in Canvas" to the roles that edit pages (see
   "Permissions").
3. Set the public address in each environment's `settings.php`, one per
   environment, so that a configuration import cannot move it:

   ```php
   $settings['canvas_metatag_public_base'] = 'https://www.example.com';
   ```

   Rebuild caches after changing it. Site › Identity shows the address in
   use and where it comes from.
4. In Canvas, enable a **Full content** template for each content type the
   module should take over.
5. Fill in the site's settings: Configuration › Search and metadata ›
   **SEO for Canvas** takes you to them in the Canvas editor.

## What the module takes over

Enabling the module takes over `<head>` for

- every Canvas page, and
- every node shown through an enabled **Full content** content template.

On those pages there is exactly one title, one canonical link, one set of
hreflang links and one JSON-LD script. Core's own canonical and shortlink links
and the hreflang links of Content Translation are removed there. Every other
route (Views, error pages, nodes without an enabled Full template) is left
exactly as it was.

If the Metatag module is installed, its title, description, robots and social
values are no longer used on the pages above, and its fields are hidden in
Canvas's Page data form and in the edit form of a node whose type has an
enabled Full template. Its other tags (a verification code, a theme colour,
Dublin Core) are read from the page's or node's Metatag values and defaults
and pass through as the outermost layer of other tags (see
[Advanced tags](docs/editors.md#advanced-tags)): they reach the coupled head
and the headless head once, and a page or content type can turn each one
off. Its sharing tags (`og:image*`,
`og:title`, `og:description`, `og:locale*`, the card network's image, title,
description and card keys, `image_src`) are left out, so the module's made
images are the only shared image. A default that names the current user (a
`[current-user:…]` token) drops all of Metatag's tags and is logged: the
head never varies by visitor. It keeps working everywhere else. For such a
page or node Metatag stays silent on every route,
including the revision, latest-version and preview routes of a node, where this
module emits no head either: those show the title only. Canvas's own search
preview in Page data is hidden too, because it cannot know the title's ending;
the dialog has its own.

A page's SEO is edited in one place, the SEO dialog. For an editor with "Edit
SEO settings in Canvas", Canvas's Page data shows one line in place of its
"SEO settings" section, "Search and sharing settings for this page are in
SEO.", and an "Open SEO" button that opens the dialog. Canvas's description
input is hidden there: the dialog's Description is that same field, saved
with Page data. Canvas's image input is hidden too while the page has no
image of its own. A page that already has one (set before the module, or by
an editor without the permission) keeps the input, described as "Shared when
no image is chosen in SEO.", until the image is removed; nothing stored is
changed. If Canvas stops opening the dialog from the button, the section says
SEO is under Extensions and the description input shows again. Editors
without the permission keep Canvas's section and its inputs, the only ones
they can reach. A site that shows pages' Canvas images elsewhere (a View of
pages, for example) gets an image for a page without one only from those
editors: SEO editors set the share image in the dialog.

If building the head fails (an invalid site timezone, an incompatible Canvas
version), the page is served with core's head and the error is logged under
`canvas_metatag`.

## Permissions

- **Edit SEO settings in Canvas**: use the dialog for pages and content
  templates. Each page or template also needs Canvas's own edit access. The
  canonical address and the links of other tags may point at any site, and
  search engines and social networks then follow them: grant this to people
  you trust with the page's address.
- **Administer SEO site settings**: change Site settings. Changes apply to the
  whole site at once. It also opens Configuration › Search and metadata ›
  SEO for Canvas, whose button into Canvas also needs "Edit SEO settings in
  Canvas" and Canvas's own edit access.
- **Use AI suggestions for SEO** (submodule): ask for suggestions. Needs "Edit
  SEO settings in Canvas" as well. Each request sends the page's text,
  including unpublished drafts, to the AI provider.

Canvas shows the SEO button to every editor; without the first permission the
dialog says so. No role gets "Edit SEO settings in Canvas" on install: until a
site builder grants it, only administrators edit SEO, and other editors keep
Canvas's own "SEO settings" section in Page data.

The API accepts browser sessions only (no bearer tokens). The permissions gate
the dialog and its API. Reading the stored field (for example through JSON:API)
needs one of the first two permissions; visitors get the rendered head.
Writing it through JSON:API or core REST needs "Edit SEO settings in Canvas":
a request that sets it without the permission is refused, and one that leaves
it out is not affected. No other write is restricted, so that a publisher
without the permission can still publish a page whose SEO an editor changed
(Canvas refuses to publish a changed field the publisher cannot edit, so
gating every write would block them). Anything else that may edit a page
(custom code, a migration) can set the field, and whatever it stores is
cleaned again before it is rendered.

## Updating

1. Read [CHANGELOG.md](CHANGELOG.md) for each release since yours.
2. `composer update drupal/canvas_metatag`, then `drush updb`.
3. `drush cex`, and commit the exported configuration before you deploy:
   `drush deploy` imports the repository's configuration after the updates,
   over whatever an update changed.

## What it does not do

XML sitemaps, redirects, `robots.txt` or `llms.txt`; keyword or readability
scoring, or any score; bulk editing; overrides for a single node (a node uses
its content type's settings); import of Metatag data; search console
integrations; head output on routes it does not own; repeating structured
data typed line by line,
such as FAQs (lists come
only from multi-value fields and one text's list items; add your own JSON-LD
for the rest); robots rules for single crawlers, except the two AI use
choices for the one search engine that reads them from a page, and
AI-training opt-outs for every crawler (those belong in `robots.txt`); HTTP
headers, scripts, styles or any raw head markup (other tags are plain meta
and link rows); an image upload interface or image styles (the
module makes only its own share images: cards, 1200 × 630 versions of a page's
own image and the front page's icons); icons on other pages or a web app
manifest (a module can add one with `hook_canvas_metatag_head_alter()`); a
site-wide
default description or social text; a UI for translating template or site
values; editing a translation's own SEO text where the Canvas editor cannot
open that translation; a frontend npm package; dark mode. Site settings are not
locked while someone edits them: the last save wins.

## More documentation

- [Using Canvas Metatag](docs/editors.md): the home page, structured data,
  the three scopes, sharing, advanced tags, translations, AI suggestions and
  known limitations.
- [Canvas Metatag for developers](docs/developers.md): headless delivery,
  hooks, scripting the dialog, deployment, other modules and development.
- [ARCHITECTURE.md](ARCHITECTURE.md): how the module is built.
- [CHANGELOG.md](CHANGELOG.md): what each release changed.
