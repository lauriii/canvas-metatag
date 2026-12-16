# Design

## Context

PLAN.md §5 change 9 lists ten things to do before the alpha1 tag. Each is
small. Together they decide what a site builder sees first: the README, a
"Configure" link, and what the module promises to keep stable. The owner's
decisions 8, 9 and 10 (PLAN.md, owner block) settle the configure page, the
name and the write gate. The rest follows PLAN.md §2 as recommended.

This change lands last in alpha1. squash-pre-release-updates,
package-for-drupal-org, mark-the-headless-contract and close-deferred-proposals
all edit the README before it. The README cut is therefore done on top of
them, and its line map (tasks.md 2.1) is taken after they land.

### Where the plan and the code differ

I re-checked every reference in PLAN.md §5 change 9 and in the findings it
lists. Where they differ, this change follows the code:

- **`php:` is redundant.** Drupal 11.3 itself requires PHP 8.3
  (`core/lib/Drupal.php:117`, `MINIMUM_PHP = '8.3.0'`, and core's composer.json
  `"php": ">=8.3.0"`). `core_version_requirement: ^11.3` already refuses
  anything older. `php: 8.3` in the info file and `"php": ">=8.3"` in
  composer.json would add nothing (D10).
- **The hosting requirement is already in the README.** README.md:11-21
  states PHP 8.3, GD with FreeType, and public files on the server's own disk
  for share images. The cut keeps that text in Requirements. It adds no new
  requirement.
- **The AI route change is not silent.** ARCHITECTURE §15 (:1616-1619) and
  the class's docblock describe it. What is missing is a line a site builder
  reads. Its effect is also smaller than the finding says. The AI module's
  delete route asks for `manage ai prompts` (ai 1.5.2,
  `ai.routing.yml:179-187`). `AiPrompt` has no access handler of its own, so
  the default handler grants delete through the same permission. Adding
  `_entity_access: ai_prompt.delete` changes the result only for prompts a
  module forbids deleting, which today means the submodule's three defaults.
  The docs say exactly that (D7).
- **"Trusted" is not a contradiction, but the hook docs are incomplete.**
  The sentence at `canvas_metatag.api.php:46` means that hook rows are not
  checked against the keys the module sets. It does not mean the rows skip
  the structural check. But the docs never say that a string `title` from the
  hook replaces the module's (`src/Resolver.php:2814`). The word "trusted"
  also invites the reading the finding took. The finding's other claims are
  wrong: `as`, `media`, `hreflang` and `sizes` pass `Resolver::structure()`
  (:2845-2862), and the title is kept. D8 rewrites the paragraph.
- **No test pins the field access.** PLAN names
  `SeoAccessTest::testApiWritesNeedPermission`, but no `SeoAccessTest`
  exists, and no kernel test asserts the existing `view` restriction either
  (`grep -rn "get('canvas_metatag')->access" tests/src` finds nothing). The
  new `SeoAccessTest` pins both. `PageDraftTest::testPublish` (:251-279)
  already pins that a publisher without the SEO permission can publish a
  changed SEO value, and it must stay green.
- **The deep link needs a Canvas page and the edit permission.** PLAN says
  `?seo=site` opens Site "via js/open-seo.js and App.tsx". `js/open-seo.js`
  reaches the editor only as a library of Canvas's Page data form
  (`CanvasMetatagHooks::formCanvasPageFormAlter()`, :377), which exists on a
  Canvas page's editor and is altered only for a user with
  `edit canvas metatag` (:340). Canvas's editor document itself is a fixed
  `HtmlResponse` (`CanvasController::__invoke()`) that runs no page
  attachment hooks. So the button can open the dialog by itself only on a
  Canvas page, for a user who holds both SEO permissions. D2 gives the
  fallback.
- **README tests and comments.** PLAN's file list misses the files that read
  or cite the README's headless text:
  - `tests/e2e/headless-frontend.spec.ts:200-205` compares the README quote
    with `examples/headless-next/canvas-head.tsx` byte for byte;
  - `tests/e2e/headless.spec.ts:167` ("Copied from the README's 'Scripting the
    dialog'");
  - `tests/e2e/playwright.config.ts:54`, `.gitlab-ci.yml:213` and
    `examples/headless-next/package.json:6`;
  - ARCHITECTURE.md:6, :958, :1399 and :1798, and :1543 only if the cache
    rebuild sentence for `canvas_metatag_public_base` ends up in
    `docs/developers.md` alone. :1211 (README:61-63, which stays in "What the
    module takes over") and :1818 ("What it does not do", which stays) are
    still true and are left alone;
  - headless-head "A frontend on the SDK's metadata adapter can render the
    whole head" (`openspec/specs/headless-head/spec.md:218-256`), which says
    "The README".

  Each one follows the text to its new file. The requirement is removed and
  added again under the name "The developer guide's recipe renders the whole
  head", with the same text and scenarios. `openspec validate` refuses a
  MODIFIED block that renames a scenario, and one scenario is named "The
  README and the file differ".
- **`docs/` does not exist yet.** mark-the-headless-contract creates it with
  `docs/headless.schema.json`. This change adds two Markdown files beside it.
  If that change has not landed, this one creates the folder.
- **Confirmed as the plan says:**
  - `canvas_metatag_install()` indexes inline whatever `$is_syncing` says
    (`canvas_metatag.install:31-37`); only the Metatag message checks it
    (:38).
  - `entityFieldAccess()` returns neutral for every operation but `view`
    (`src/Hook/CanvasMetatagHooks.php:448-455`). The base field's comment
    (:99-103) and README.md:591-597 say why: Canvas refuses to publish a
    changed field the publisher may not edit
    (`ApiAutoSaveController.php:839-869` in Canvas 1.x-dev).
  - `canvas_metatag.info.yml` has no `configure:`, and no admin route exists.
  - README.md is 1,179 lines, with no quick start, no Updating section and
    no CHANGELOG.

## Decisions

### D1. The configure page is a short page that opens Canvas, not a form

- **Address and route:** `/admin/config/search/seo`, route
  `canvas_metatag.settings`, `_permission: 'administer canvas metatag'`,
  `_title: 'SEO for Canvas'`.
- **Where it is listed:** `canvas_metatag.links.menu.yml` puts it under
  `system.admin_config_search` (Configuration › Search and metadata), with
  the description "Site identity, titles, sharing and search settings for
  Canvas pages and content templates." The info file gets `configure: canvas_metatag.settings`, so Extend
  shows "Configure".
- **Content:** `src/Controller/SiteSettingsController.php` returns a render
  array of up to three elements:
  - one paragraph: "Site settings for search and sharing are edited in
    Canvas's SEO dialog and apply to every Canvas page and to content shown
    through a Canvas content template as soon as they are saved.";
  - when the link is "Open Canvas", the line "Find SEO under Extensions (the
    puzzle-piece icon) in the editor's left sidebar." before it, so it is
    read before the editor opens on its welcome screen. Canvas's left
    sidebar shows icons only, with each name on hover, so the line names
    the icon. This is the sentence Page data already uses when its button
    fails, so the module says it one way. With no link,
    the line "Editing them needs access to Canvas." instead: the directions
    would lead where the user cannot go;
  - one link styled as a primary button (D2), when the user may follow one.
- **Cacheability:** nothing hand-listed. The controller gathers it from what
  the decision reads: `FrontPage::addCacheableDependency()` (the front page
  setting, `route_match` while it is set by alias, language negotiation),
  `user.permissions` (the `edit canvas metatag` check),
  and each `Url::access()` result the controller asked for (D2), which
  carries the entity's and the user's own cacheability.

Later changes hang off this route: migrate-from-metatag adds its "Import
from Metatag" section, and translate-site-and-template-text sets
`base_route_name: canvas_metatag.settings` for config_translation's tab.

Rejected:
- **A Drupal form for `canvas_metatag.site`.** Decision 8 says no. It would
  be a second place to edit each value, and it would have to repeat every
  rule `Values::clean()` and the dialog apply.
- **A read-only summary of the site settings on the page.** "Never say the
  same thing twice on one screen", and the dialog already shows them with
  their previews. It would also be one more thing to translate.
- **A path under `/admin/config/search/canvas-metatag`.** Decision 8 names
  `/seo`. Site builders search for "SEO", not for the module's machine name.

### D2. The button opens the front page in Canvas, or Canvas itself

The controller looks at one page: the default language's front page from
`FrontPage::entities()`, whatever language the configure page is shown in.
It counts only when it is a `canvas_page`. Canvas boots only at an address
without a language prefix: its router's basename is the base URL and
Canvas's internal path (`ui/src/main.tsx`), and its language switcher moves
between translations with `?language=`, never by prefix. A front page set by
its system path is found in every language, so picking the content
language's entry would send every Finnish administrator to
`/fi/canvas/editor/...`, which Canvas cannot open.

Access is asked of the links themselves, never re-implemented. The controller
builds each `Url` and calls `$url->access($account, TRUE)`, so Canvas's own
route requirements decide: `canvas.boot.entity` asks for authentication,
component tree edit access and `update` on the page, and `canvas.boot.empty`
asks for `_canvas_ui_access` (`canvas.routing.yml`). Each result is added as
a cacheable dependency (D1).

- **The deep link,** when there is such a page, the user has
  `edit canvas metatag` (without it, Page data has no "Open SEO" button to
  open the dialog with) and `canvas.boot.entity` for that page is accessible:
  the button is "Open site settings in Canvas". It links to that route with
  the query `seo=site` and the default language as its `language` option.
  Without the option, the address would take the prefix of the language the
  configure page is shown in. D3 opens the dialog on Site there.
- **Otherwise, when `canvas.boot.empty` is accessible:** the button is "Open
  Canvas". It links to `/canvas`, and the fallback line before it says where
  SEO is.
  With no page open, the dialog shows only Site settings (seo-dialog "What
  the dialog edits follows the editor's route").
- **Otherwise:** no link. The page shows the paragraph and "Editing them
  needs access to Canvas." An administrator of SEO settings who may not open
  Canvas at all is not sent to a 403, nor told to look in a sidebar they
  cannot open.

Rejected:
- **Fall back to the Canvas page that changed last.** That adds a query and
  an access loop for a case the `/canvas` link already serves in one click
  more, and the editor would open a page the administrator did not ask for.
- **Always link to `/canvas`.** On every site, the administrator would then
  have to find Extensions and SEO by themselves. The deep link costs about
  ten lines in `js/open-seo.js` and the dialog.
- **Testing `update` access and the permissions by hand.** It missed
  Canvas's component tree edit access and `_canvas_ui_access`, so some users
  would have been sent to a 403. `Url::access()` is shorter and exact, and
  stays exact when Canvas changes its routes' requirements.
- **The front page in the content language** (this design's first draft).
  Canvas cannot boot at the prefixed address that gives, as above.
- **Open a templated node front page in Canvas.** Its editor has no Page
  data form, so nothing would open the dialog there.

### D3. `?seo=site` opens the dialog once per editor load, on Site

Only `js/open-seo.js` reads the address. The dialog never does: Canvas's
`ExtensionDialog` returns `null` when the dialog closes, so the SEO frame is
unmounted and built again on every open. A dialog that read `seo=site` from
the editor's address would open on Site every time it was reopened in that
editor load, including when the administrator then pressed "Open SEO" to
edit the page. So the address is read once, and "site" is handed to the
dialog once.

- **`js/open-seo.js`.** A module-level flag is set when the editor's
  `location.search` has `seo=site`, the load is a `navigate` (not a reload
  or a move back) and `document.referrer` is this site's configure page
  (same origin, a path ending in `/admin/config/search/seo`, so also with a
  language prefix). The configure page's button carries
  `referrerpolicy="same-origin"`, so a stricter site policy still sends it.
  The first time the behavior attaches to an "Open SEO" button while the
  flag is set, it clears the flag and calls the same `open(button)` the
  button uses: the same two store actions, each checked.
  - Before those actions it sets a one-shot marker on the editor window,
    `window.canvasMetatagOpensOn = 'site'`, because the dialog's frame
    starts loading as soon as the store opens it, and the dialog must find
    the marker when it starts. When `open(button)` fails, the marker is
    deleted again.
  - When it succeeds, it removes `seo` from the editor's address with
    `history.replaceState(history.state, '', …)`, as Canvas's own
    `ExtensionPage.tsx` does for its sub-paths. Canvas needs the query only
    until Page data has loaded (§11), and the router's state is kept as it
    was. The router still holds the query and puts it back when a component
    is selected (see the second review below), so the address alone does not
    decide: a reload keeps its referrer but is not a `navigate`, and an
    address copied into a new tab or bookmarked has no referrer.
  - When it fails, the section shows its "Find SEO under Extensions" line,
    as a failed press does, but focus is not moved. Nobody pressed anything,
    so the description input does not take focus.
  - A Page data form built again after a publish does not open the dialog
    again, because the flag is per editor load.
- **The dialog.** `extension/src/host.ts` is the only file that reads the
  editor window. It gains `opensOn(): 'site' | null`, which reads the marker
  from the editor window and deletes it, inside try/catch. It does not parse
  the address. `App.tsx` passes it to `initialState()`. In `model.ts`, the
  first `loaded` picks `'site'` instead of `'target'` when the state was
  opened on Site, and clears the field, with or without a target. Later
  loads keep today's rule. One field in `State` and one ternary. Every later
  open in the same editor load finds no
  marker and shows the target first, as today.
- **This holds whether or not Canvas unmounts the frame.** If a later Canvas
  keeps the frame mounted, the dialog keeps the scope it shows, as it does
  for any other move. No §11 row is needed for the unmount.
- **ARCHITECTURE §11** gets a row for the new Canvas dependency: Canvas keeps
  the query of the editor's address until Page data has loaded. The proof is
  a new `host-contract.spec.ts` assertion. If Canvas drops the query, the
  dialog does not open by itself and the administrator is left in the editor
  with the "Open SEO" button in Page data. Nothing breaks.

Rejected:
- **Reading `seo=site` from the editor's address in the dialog** (this
  design's first draft). The frame is built again on every open, and the
  address keeps the query, so Site would come first on every open.
- **A library added to Canvas's editor with `hook_library_info_alter()`**
  (`canvas/canvas-ui`). That would put the module's script on every editor
  load, for every user, to serve one admin link. It would also add another
  Canvas library name to §11.
- **Handing "site" over in `sessionStorage`** from a click handler on the
  configure page. That is state that outlives the editor load, with its own
  clean-up. It is the fallback only if task 1.3 shows that Canvas drops the
  query (see Risks).
- **Keeping the query in the address.** Removing it is one call, made the
  way Canvas makes it, and an address copied right after arriving is then
  clean. The referrer check, not the address, is what keeps a reload or a
  copied address from opening the dialog on Site again.

### D4. JSON:API and REST writes need `edit canvas metatag`; nothing else changes

`entityFieldAccess()` keeps its `view` branch. For `edit` on `canvas_page`'s
`canvas_metatag` field:

```php
$route = $this->routeMatch->getRouteObject();
$api = $route !== NULL && ($route->getDefault('_is_jsonapi') || $route->getDefault('_rest_resource_config') !== NULL);
return $api
  ? AccessResult::forbiddenIf(!$account->hasPermission('edit canvas metatag'))->cachePerPermissions()->addCacheContexts(['route.name'])
  : AccessResult::neutral()->addCacheContexts(['route.name']);
```

- **How the routes are recognised.** JSON:API flags every route it builds
  with the default `_is_jsonapi` (`Routes::JSON_API_ROUTE_FLAG_KEY`, core
  `jsonapi/src/Routing/Routes.php:41`, :132). Core REST gives every resource
  route the default `_rest_resource_config` (`ResourceRoutes.php`). Both are
  core's public routing data, not Canvas internals, so no §11 row is needed.
- **Which writes are checked.** Both modules check field edit access only for
  fields in the request body: JSON:API on POST (`EntityResource.php:272`) and
  PATCH (:1221), REST in `checkEditFieldAccess()` and on PATCH (:303). A PATCH
  that changes only the title is untouched.
- **Which permission.** Only `edit canvas metatag`, as on the dialog's page
  write route. The administrative permission does not replace it there either
  (seo-access "Editing a page or template needs the edit permission and
  update access").
- **What stays open.** Canvas's publish
  (`ApiAutoSaveController.php:839`), the dialog's own writes, entity API
  code, drush and migrations. `PageDraftTest::testPublish` stays the proof
  for publish.

Rejected:
- **Forbid `edit` everywhere without the permission.** Canvas would then
  refuse to publish a page whose SEO value an SEO editor changed, whenever a
  publisher without the permission presses Publish. That is the reason the
  field was left open.
- **Allow `edit` only on Canvas's routes.** That would gate GraphQL and other
  contrib APIs too, but only by depending on Canvas route names, a new §11
  row, for writes the decision did not ask about. Such modules check their
  own access. The docs name the field for anyone who builds one.
- **Per-group permissions** (canonical, robots, hand-added JSON-LD). Not
  doing (PLAN.md §8).

### D5. Installing during a configuration import only queues the indexing

```php
$next = 0;
for ($batch = 0; !$is_syncing && $batch < 20 && $next !== NULL; $batch++) {
  $next = \Drupal::service(PageText::class)->indexFrom($next);
}
```

The `createItem($next)` that follows is unchanged. During an import it
queues page id 0, and `PageTextIndex` works through every page on cron, 25
per item, each item queueing the next. That is the path sites over 500 pages
already take. `Cache::invalidateTags(['rendered'])` stays: invalidation is
cheap, and without it the alter that removes core's canonical and shortlink
never runs on cached pages.

Until cron runs, a page's derived description may still be text another
page also offers. The install comment already says so, and it is no worse
than today on a large site.

Rejected:
- **Always queue, also outside an import.** A small site installing from the
  UI would then get descriptions that repeat a shared newsletter paragraph
  until cron runs. The inline batch exists for that case.
- **A batch in a post_update.** No release exists, and an update that runs
  once does not cover the next install.

### D6. The README keeps at most 250 lines, and the rest moves word for word

**README.md**, in this order:
1. The title and an intro that opens with D9's sentence.
2. Requirements, as today, hosting needs included.
3. Quick start (new): install with Composer and Drush, grant "Edit SEO
   settings in Canvas" to the editor roles, set
   `$settings['canvas_metatag_public_base']` in each environment's
   settings.php, enable a Full content template for each node type the module
   should own, then open the configure page or SEO in Canvas.
4. What the module takes over, with the Metatag paragraph and the editing
   paragraph, as today.
5. Permissions, with the write rule rewritten for D4.
6. Updating (new): `composer update`, `drush updb`, then `drush cex` and
   commit before deploying, because `drush deploy` imports the repository's
   YAML after the updates. Read the CHANGELOG for each release. Rebuild caches
   after changing `canvas_metatag_public_base`. Plus the sentence
   squash-pre-release-updates leaves in Deployment for development copies
   that missed one of its updates, moved here.
7. What it does not do, as today.
8. Licences, as package-for-drupal-org writes it.
9. More documentation (new): one line each for `docs/editors.md`,
   `docs/developers.md`, ARCHITECTURE.md and CHANGELOG.md.

**docs/editors.md** ("Using Canvas Metatag", for site builders and editors):
the home page, structured data, the three scopes (address fields and the
publisher), sharing (how made images are served), advanced tags (with its
hook sentence), translations, AI suggestions and known limitations.

**docs/developers.md** ("Canvas Metatag for developers"): headless delivery
with both recipes and "Contract (version 1)", Hooks (a pointer to
`canvas_metatag.api.php` and its Stable surface), deployment, Other modules
(D7), scripting the dialog and development.

Each moved section keeps its heading level relative to its file and its
text, byte for byte apart from links. Links between the three files are made
relative, and anchors are rewritten. The README refers to its own sections
in quoted plain text (`see "Sharing"`, `see "Address fields"`,
`see "Headless delivery"`, `see "The three scopes"`). Where the section named
now lives in another file, the quote becomes a relative link to it; where it
is in the same file, it stays as it is. "As today" means as the README reads
when this change rebases, after its alpha1 siblings.

The sentence package-for-drupal-org writes into "Development" (a release is
made by pushing a `v` tag, which CI builds and tags without the `v`) moves
with Development to `docs/developers.md`, and gains a link to RELEASING.md,
which has the steps. It is not deleted: a developer reading Development
should still learn how a release is cut.

The proof is a line map (tasks.md 2.1). A throwaway script takes every
non-blank line of the README at the base commit and looks for it in
README.md, `docs/editors.md` or `docs/developers.md`. The only lines it may
report missing are those listed under "Rewritten" in the task: the intro,
the Permissions write paragraph, the Deployment sentence that moves to
Updating, the release sentence that gains its RELEASING.md link, the quoted
section references turned into links, and the link lines.

Rejected:
- **One `docs/guide.md`.** The two readers want different things: what a
  value does, versus how the head and the stored data behave.
- **Rewriting while moving.** It would hide lost text inside a diff no one
  can review. Rewording is for later changes, one section at a time.
- **Moving "What it does not do" out of the README.** People evaluating the
  module read it first, and `openspec/config.yaml` and decisions.md item 3
  point at "README non-goals".

### D7. "Other modules" says what this module does, and nothing it cannot prove

The section in `docs/developers.md` has one short paragraph per module. Each
states only what this module does or does not do, which the code proves, and
the companion module's role by name. It makes no claim about that module's
internals:

- **Simple XML Sitemap.** This module writes no sitemap and tells no sitemap
  module which pages the SEO dialog hides from search or points elsewhere
  with a canonical. Exclude such pages in the sitemap module's own settings.
  Proof: `grep -rni sitemap src` is empty.
- **Pathauto.** The canonical, `og:url` and hreflang use the page's current
  address, alias included, so a new alias changes them with the next
  render. The front page should be set by the page's permanent address
  (`/page/5`): with an alias there, a pattern that changes the alias stops
  the home page from opening, and Checks say so before it is published. That
  paragraph moves to `docs/editors.md`, and this section links it.
- **Redirect.** This module redirects nothing. A changed alias leaves the old
  address to whatever the site does with it; the canonical names the new one.
- **RobotsTxt.** Crawler rules and an AI-training opt-out for every crawler
  belong in `robots.txt`. This module never writes it, and offers only the
  page-level AI use choices. A module such as RobotsTxt edits the file in the
  admin UI.
- **The AI module** (the submodule's route change). `canvas_metatag_ai` adds
  `_entity_access: ai_prompt.delete` to `entity.ai_prompt.delete_form`, so
  the delete form also asks for the prompt's delete access. For a prompt no
  module protects, that is the same permission the route already asks for.
  The submodule's three default prompts can no longer be deleted by URL. The
  change goes once the AI module checks this itself (the draft in
  `upstream/drupal-ai-prompt-delete-access.md`).

Rejected:
- **A Checks row or status row when a sitemap module lists a hidden page.**
  Not doing (PLAN.md §8). tell-sitemaps-what-is-hidden comes after 1.0.
- **Testing coexistence on site-4.** None of these modules except Pathauto
  is installed there, and installing modules on the demo site is out of
  bounds for this run. The section makes no claim that needs one.

### D8. Every class is `@internal`; the stable surface is written in one place

- **`@internal`** goes in the class docblock of every class, interface,
  trait and enum under `src/` and `modules/canvas_metatag_ai/src/`.
  `tests/src/Unit/InternalTest.php` is one loop over those files. It fails
  once, naming every file whose class docblock lacks the tag. It failed
  before task 5.6 on the 21 classes without the tag. Once every class has
  it, the tree proves nothing, so a second test holds the negative control
  in two lines of code: the check finds the tag in a docblock that has it
  and not in one that does not, past an attribute.
- **`canvas_metatag.api.php` gets a "Stable surface" section** in the file
  docblock:
  - the two hooks, `hook_canvas_metatag_capabilities_alter()` and
    `hook_canvas_metatag_head_alter()`, with their arguments and context keys;
  - the content API's `head` and `breadcrumb` members, as
    `docs/developers.md` ("Headless delivery") describes them (on main
    alone; see "Standing alone on main");
  - the configuration `canvas_metatag.site` and the content template
    third-party setting `canvas_metatag`, as the config schema describes them;
  - the `settings.php` key `canvas_metatag_public_base`;
  - the permission machine names `edit canvas metatag`,
    `administer canvas metatag` and `use canvas metatag ai`;
  - the drush command `canvas-metatag:vocabulary`;
  - the route `canvas_metatag.settings`.

  The promise: within a major release, these only gain optional parts.
  Removals and renames wait for the next major. Stored data, in
  configuration or in the field, changes only through an update hook, and
  the CHANGELOG says so.

  Not an API, and free to change in any release: every PHP class and
  service, the dialog's `/canvas-metatag/api/*`, share-image paths,
  `data/*.json`, scripts, CSS classes and `data-*` attributes. The JSON
  stored in the `canvas_metatag` field is not an API either: code that wants
  a page's values reads the head (the hooks or the content API), not the
  field.
- **The head_alter paragraph** replaces "The hook is trusted code. Unlike
  other tags…" with what happens, as `Resolver::alter()`, `structure()` and
  `emitted()` do it:
  - rows the hook adds or changes skip the other tags policy, so a second
    `robots` row works as surely as the dialog's switch, and Output shows it;
  - a string `title` replaces the module's;
  - `script` is restored;
  - rows that are not plain elements (a row that is not a list of
    attributes, an attribute that is not a string, an attribute name that
    does not start with a lowercase letter or holds anything but lowercase
    letters, `:` and `-`, a name starting with `on`, a `meta` with no `name`
    or `property`, a `link` with no `rel`) are left out, and logged once per
    request under `canvas_metatag`;
  - `meta` rows with an empty `content` and `link` rows without an absolute
    http(s) `href` are left out without a log entry, as the module's own
    empty rows are, and so is the whole of a `meta` or `link` that is not a
    list.

  The current text (`canvas_metatag.api.php:39-42`) lumps both kinds under
  "logged"; the rewrite separates them. ARCHITECTURE.md:936 gets the same
  correction, one sentence.

Rejected:
- **Value objects such as `MetaRow` and `LinkRow`** (the finding's second
  option). That is new API before 1.0, for a hook with no known users.
  let-modules-extend-the-head-and-graph can decide after 1.0.
- **`@internal` only on the big classes.** The rule is "hooks only", and a
  test can hold "every class" without a list to maintain.
- **A planted-file negative control, as in `BoundaryTest`.** That test
  parses imports, where a fixture proves the parser. This one checks a
  docblock tag, and two inline strings prove it as well as a file would.
- **"A change comes with an update hook or a CHANGELOG entry."** That allowed
  a breaking change within a major as long as the CHANGELOG mentioned it,
  which is not stable.

### D9. The name stays; the first line says what it replaces

Decision 9 keeps `canvas_metatag`. The README's first line becomes:

> Search, sharing and structured data for Drupal Canvas. It replaces the
> Metatag module on Canvas pages and on content shown through a Canvas
> content template.

RELEASING.md carries the same sentence as the drupal.org project page
summary. The owner's words add "and imports from it". That clause is added,
to both, by the change that ships the Metatag import (migrate-from-metatag,
not yet proposed), in the PR that ships it. alpha1 cannot import, and the
first line must not promise what the release does not do. Because that
change does not exist yet, decisions.md records the clause (D12), so the
reminder lives in the repository and not only in the plan.

### D10. No `php:` line

See "Where the plan and the code differ". The README says "on PHP 8.3 or
later" in Requirements, which is Drupal 11.3's own floor. If the module ever needs more
than core does, that change adds the key.

### D11. CHANGELOG.md and RELEASING.md

- **CHANGELOG.md** uses one heading per release, newest first, with plain
  bullets. It starts with "## Unreleased". RELEASING.md renames that heading
  to the version and date at the tag. The first entry says it is the first
  release. It then lists, one bullet per alpha1 change, what a development
  copy sees change. The list is taken from those changes' proposals once they
  have landed: for example, the headless `breadcrumb` is now
  `canvasMetatag.breadcrumb`, `{title}` in hand-added JSON-LD is text, and
  profiles are suggested and no longer followed. It ends with the
  reinstall sentence for development copies that missed an update.
- **The rule that keeps it current lives in the repository.** PLAN.md is a
  scratch file outside it, so `openspec/config.yaml` gets one more bullet
  under `rules.tasks`, beside squash-pre-release-updates' update rule:

  > A change that alters output, stored values, permissions or anything in
  > the stable surface (`canvas_metatag.api.php`) adds a line to
  > CHANGELOG.md under "Unreleased", and a task names it.
- **RELEASING.md** is a checklist for the person who tags, in order:
  1. every CI job green on the commit, and the Canvas floor and 1.x-dev jobs
     once watch-canvas-contracts adds them;
  2. `openspec validate --all --strict`; then read `openspec list`: every
     change still open is one the person tagging chooses to leave for a
     later release;
  3. CHANGELOG's Unreleased renamed to the version and date;
  4. push the `v`-prefixed tag; package-for-drupal-org's release job builds
     the dialog and pushes the plain tag drupal.org releases from;
  5. create the drupal.org release from that tag, with the CHANGELOG entry
     as notes;
  6. check the tarball: no `openspec/`, the built `extension/dist/` with
     `THIRD-PARTY-NOTICES.txt`, and at most 9 MB;
  7. after the first tag, the update rule in `openspec/config.yaml` applies.

  It names no credentials and no person.

Rejected:
- **Release notes in the README.** That is what squash-pre-release-updates
  just removed.

### D12. decisions.md gets one item

One item at the end, item 24. The alpha1 changes append theirs in build
order: close-deferred-proposals 19, package-for-drupal-org 20,
suggest-profiles-instead-of-following 21,
keep-hand-added-json-ld-literal-and-apart 22, mark-the-headless-contract 23,
this change 24. It says:

- the module keeps the name `canvas_metatag` (owner decision 9, D9). Its
  first line says it replaces Metatag on Canvas pages; the change that ships
  the Metatag import adds "and imports from it" to that line, in the README
  and in RELEASING.md's project page summary;
- one configure page, which opens Canvas and never edits values itself
  (owner decision 8, D1);
- JSON:API and REST writes to the stored field need `edit canvas metatag`,
  and Canvas's publish stays open (owner decision 10, D4);
- every PHP class is internal, and the public PHP surface is the hooks
  (the review plan's decision 24, D8);
- AI use stays a page-level tag. The module writes no `robots.txt` and no
  `llms.txt`. Reopen `robots.txt` choices when the owner asks for site-wide
  crawler choices in the dialog. Reopen `llms.txt` when a major search or
  answer engine documents reading it. (Finding
  `ai-crawler-controls-misaimed`.)

## Risks

- **Canvas may drop `?seo=site`, or not build Page data at boot.** The deep
  link then lands in the editor without the dialog open. Task 1.3 checks both
  on site-4 before any code is written. If either fails, D3 switches to its
  `sessionStorage` fallback, set by a click handler on the configure page's
  button, and design.md says so before the code changes.
- **Other changes edit the README.** The line map is taken from the README
  as it stands after the alpha1 siblings. Open changes after alpha1 still
  name README sections this change moves: close-known-limitations ("Known
  limitations"), test-in-every-engine-and-language ("Known limitations" and
  "Development") and make-the-module-agent-ready ("Deployment"), among
  others. Only mark-the-headless-contract names the
  developer guide. Task 2.7 adds the new file to each task that names a
  moved section, so their builders edit the right file.
- **Sibling deltas to the same requirements.** package-for-drupal-org
  modifies other seo-dialog requirements, and squash-pre-release-updates
  modifies other site-seo and dynamic-values requirements. If any of them
  comes to modify "Switching between the target and Site", "Each route has
  its own access" or "The stored overrides are not public", this delta is
  rebased onto its text before archive.
- **A site that wrote the field through JSON:API on purpose** now gets 403
  for users without the permission. No release has shipped, and the CHANGELOG
  says so.

## Review decisions

A review of this change (2026-12-13) found one design bug and sixteen smaller
gaps. Each is applied above. Where the fix differs from the one suggested,
the reason is here.

- **The deep link reopened Site on every open** (D3). Applied as suggested:
  `js/open-seo.js` hands "site" over once, through a marker on the editor
  window, and the dialog no longer reads the address. Tests: host.test.ts
  reads the marker once, and site.spec.ts closes the dialog, presses "Open
  SEO" and finds "This page".
- **Hand-written link access** (D2). Applied: `Url::access()` on both links,
  with a third outcome, no link, for a user who may not open Canvas.
- **Hand-picked cache tags** (D1). Applied with the first of the two
  suggestions: the cacheability is gathered from `FrontPage`, the
  permissions and the access results (the content language context went
  with the second review's D2 fix). `max-age 0` was not taken. The
  parts already exist and cost three lines, and naming what the page depends
  on keeps it right if the page later shows more.
- **"Left out and logged"** (D8, project-health). Applied: the two kinds of
  dropped rows are told apart.
- **No test for "Canvas does not open the dialog"** (site-seo). Applied: a
  Playwright case in host-contract.spec.ts (task 6.3). The focus clause stays
  in the spec, because it is the one thing the arrival path does differently
  from a press.
- **Quoted section references** (D6), **the ARCHITECTURE pointer list**
  ("Where the plan and the code differ"), **the release sentence in
  Development** (D6), **cspell** (task 7.5), **the stable surface wording**
  (D8), **the CHANGELOG rule and the import clause** (D11, D12), **the Risks
  sentence about other changes** (Risks, task 2.7), **the permission
  description and test comment** (task 5.2), **4.1's proof**, **the
  multilingual fallback** (D2, replaced in the second review) and **InternalTest's planted file** (D8):
  applied as suggested.
- **The asset query string in the byte-for-byte proof** (tasks 1.4, 8.1).
  Applied, by comparing only what the module emits: the `<title>`, the
  `meta` and `link` rows and the `ld+json` script. Normalising query strings
  and aggregate hashes was not taken: every other line is the theme's, this
  change does not touch it, and the normalising would be one more pattern to
  get right.
- **"No open change marked for this milestone"** (D11). Neither suggestion
  was taken as written. A `Milestone:` line in every proposal is a new
  process rule for one checklist step, and "no change the Unreleased entry
  depends on" cannot be checked either, since the CHANGELOG lists only what
  landed. Step 2 now asks the person tagging to read `openspec list` and
  choose, which is what the step meant.

A second review (2026-12-16) found one design bug and sixteen smaller gaps.
Each is applied above unless said here.

- **The deep link in another language** (D2). Applied as suggested: the
  default language's front page, linked with the default language, and
  SettingsPageTest requests `/fi/admin/config/search/seo` with the front
  page set by its system path. Against the first controller that case gets
  `/fi/canvas/...` and fails.
- **The query stayed in the editor's address** (D3). Applied, with one more
  line than suggested. `history.replaceState()` alone was checked on site-4
  and is not enough: Canvas's router never sees it, and selecting a
  component puts `?seo=site` back into the address (`useComponentSelection`
  navigates with the router's own `search`). So the flag is also never set
  on a reload. Telling the router instead, with a synthetic `popstate`, was
  not taken: Canvas's `SavingOverlay` blocks navigations while saving, and a
  blocked navigation of delta 0 makes React Router call `history.go(0)`,
  which reloads the editor. That left a copied address open (third review).
- **Directions to a place the user cannot reach** (D1, D2): the no-link case
  says "Editing them needs access to Canvas." instead. **The direction after
  the button**: it now comes before it. **Two sentences in the intro**: one
  now. **The menu description**: it names sharing and content templates.
- **InternalTest's lasting negative control** (D8), **what head_alter leaves
  out** (D8, project-health), **the REST scenario's "nothing stored"**
  (seo-access: narrowed to field edit access, which REST checks before it
  saves), **the View in the site-seo scenario**, **phpcs (7.2)**, **5.8's
  proof**, **the re-wrapped doc lines**, **developers.md's intro** and
  **Quick start step 5**: applied as suggested.
- **"and imports from it"** (D9) and **no `php:` line** (D10) stay as
  designed. Task 9.1 now puts both before the owner in the PR body, as
  departures from the plan's words.

A third review (2026-12-16) found two bugs and ten smaller gaps. Each is
applied above unless said here.

- **A copied editor address opened the dialog on Site again** (D3). An
  address copied after a component selection still held the query, and in a
  new tab it loads as a `navigate`. The flag now also needs the configure
  page as the referrer, the configure page's button keeps its referrer under
  a stricter site policy, and `host-contract.spec.ts` opens that address
  with no referrer. The synthetic `popstate` was suggested again and turned
  down again, for the reason in the second review.
- **`opensOnSite` outlived its first load** (D3). After the start screen, the
  next page opened on Site. The first `loaded` now clears it, and
  `model.test.ts` moves through the start screen.
- **The marker's order** (D3) now says what the code does: set before the
  store actions, deleted when they fail.
- **Extensions is an icon** (D1): the line names the puzzle-piece icon.
- **The README's PHP line**, **the Permissions section** (the configure page
  and its button, and the publisher sentence as a reason) and **two
  paragraphs left unwrapped** (the seo-dialog delta, ARCHITECTURE §8):
  applied as suggested.
- **Extend's rendered "Configure" link** is not tested in a kernel test,
  which would need the whole modules page. Task 8.2's `configure-link.png`
  is the proof, named so in the PR body.
- **Canvas's narrow-window notice** at 200 % zoom also covers the editor the
  configure page opens; the dialog opens over it. That is Canvas's own
  guard, recorded in ARCHITECTURE §18, with no change here.
- **The two departures** (D9, D10): task 9.1 puts them at the top of the PR
  body, and task 9.3 waits for the owner's sign-off.

At the gate (2026-12-16), the first archive left `openspec validate --all
--strict` failing: the three modified requirements were each over 500
characters of text, and the two open changes that modify seo-access "Each
route has its own access" no longer matched it. The archive was undone and
the deltas cut differently, with no change in what they require: the
configure page's access, the API write gate and the dialog opened on Site
are requirements of their own, "Each route has its own access" is left as
it is, and "Switching between the target and Site" gains a one-clause
exception.

## Standing alone on main

This change was built on top of the other alpha1 changes, then ported to
stand alone on `main`, so that its pull request can merge before or after
them. On `main` alone it differs from the text above as follows; each
sibling adds its own part when it lands.

- **README.md.** No "built SEO dialog" requirement and no Licences section
  (package-for-drupal-org adds both; `main` commits `extension/dist/`). The
  head-failure paragraph is `main`'s (report-head-failures rewrites it).
  Updating has no reinstall sentence for development copies that missed an
  update (squash-pre-release-updates writes it).
- **docs/developers.md.** "Headless delivery" describes the `breadcrumb`
  member as `main` has it, with no "Contract (version 1)" part
  (mark-the-headless-contract), no paragraph on preview deployments
  (close-deferred-proposals) and none on a content API head that failed
  (report-head-failures). "Deployment" keeps
  `main`'s release notes for earlier versions, and its quoted reference to
  "The three scopes" becomes a link to `docs/editors.md`. "Development"
  keeps `main`'s text (the build is committed) and gains one line linking
  RELEASING.md, in place of the release sentence package-for-drupal-org
  writes.
- **CHANGELOG.md** lists this change's three lines and the one alpha1
  change already on `main` (keep-long-text-out-of-title-endings). The other
  alpha1 changes add theirs under the `openspec/config.yaml` rule when they
  land.
- **RELEASING.md** has six steps: the committed build is checked by CI's
  `build-assets` job, the tag is pushed as the version itself (no `v`
  prefix, no release job), and the archive is checked for the built
  `extension/dist/`. The steps on export-ignore, the notices file and the
  update rule wait for package-for-drupal-org and squash-pre-release-updates.
- **openspec/config.yaml.** The CHANGELOG rule is the last bullet of
  `rules.tasks`; the update rule beside it comes with
  squash-pre-release-updates.
- **The stable surface** in `canvas_metatag.api.php`, and project-health
  "The stable surface is written down", name the content API's `head` and
  `breadcrumb` members as `docs/developers.md` describes them, not the
  `canvasMetatag` member and its schema. The project-health capability is
  created by this change, with only its three requirements.
- **decisions.md** item 24 keeps its number; items 19 to 23 come with the
  siblings.
- **`.cspell-project-words.txt`** gains `openspec`, which RELEASING.md uses
  (package-for-drupal-org adds the same word).
- **`@internal`** is also added to `src/Hook/PublisherHooks.php`, which
  suggest-profiles-instead-of-following deletes but `main` still has.
- **Open changes.** The four proposals close-deferred-proposals closes are
  still open on `main`, so their README tasks get the same "(now in
  `docs/…`)" note as the others (tasks.md 2.7).
