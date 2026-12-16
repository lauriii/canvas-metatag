# Proposal

## Why

This is the last change before the alpha1 tag. The module works, but a site
builder who installs it from drupal.org meets these gaps first (checked
against the code on 2026-12-13; design.md "Where the plan and the code
differ" has the details):

- **No way in from Drupal's admin.** `canvas_metatag.info.yml` has no
  `configure:` key and `canvas_metatag.routing.yml` has no admin page. Site
  settings can be changed only from inside the Canvas editor, through the SEO
  dialog's Site scope. Extend has no "Configure" link, and Configuration ›
  Search and metadata does not list the module. Finding
  `site-settings-only-in-editor` (medium, partly confirmed).
- **The README is 1,115 lines and has no quick start.** Editor prose
  (keyboard behaviour, verdict wording) sits beside the headless recipe and
  the deployment rules. Nothing tells a new site to set
  `canvas_metatag_public_base` per environment before going live. There is no
  "Updating" section, no CHANGELOG, and release notes for releases that never
  happened sit in "Deployment" (squash-pre-release-updates removes those).
  Findings `docs-audience`, `doc-surface`, `public-base-trap` and the docs half
  of `post-update-vs-config-import`.
- **Nothing says how the module works with Simple XML Sitemap, Pathauto,
  Redirect or RobotsTxt.** These are the modules Drupal sites pair with an SEO
  module. `grep -ni 'sitemap\|pathauto\|robotstxt\|robots\.txt' README.md`
  finds only the non-goal list (:1012, :1021) and one sentence saying
  `robots.txt` is not written (:537). No module is named. Findings
  `no-sitemap-pairing`, `sitemap-redirect-coexistence`,
  `sitemap-and-path-modules` and `ai-crawler-controls-misaimed`.
- **Installing during a configuration import indexes pages inline.**
  `canvas_metatag_install()` indexes up to 500 Canvas pages in the install
  request whether or not `$is_syncing` is set (`canvas_metatag.install:31-37`).
  On a `drush deploy` that enables the module, that work runs inside the
  import. Finding `install-work` (low).
- **The stored field can be written through JSON:API and REST without the SEO
  permission.** `entityFieldAccess()` restricts `view` only
  (`src/Hook/CanvasMetatagHooks.php:406-415`). A user with update access to a
  Canvas page but without `edit canvas metatag` can set its canonical, noindex
  or hand-added JSON-LD through a writable JSON:API or a REST resource. The
  edit permission's own description warns that these values can point at
  another site. Finding `field-edit-access-open` (low). Owner decision 10:
  gate those writes, and keep Canvas's own publish open.
- **The PHP surface has no stated boundary.** 21 of the 37 classes under
  `src/` and `modules/canvas_metatag_ai/src/` have no `@internal` in their
  class docblock (among them `Resolver`, `Values`, `SchemaGraph`,
  `ApiController` and every hook class), so after 1.0 every public method
  looks like an API. `hook_canvas_metatag_head_alter()` is called "trusted
  code" (`canvas_metatag.api.php:46`), next to a list of rows the module
  drops. Finding `hook-trust-contradiction` (low, partly
  confirmed).
- **The AI submodule's route change is not in the README.** It adds an entity
  access check to the AI module's prompt delete form, for every prompt on the
  site (`modules/canvas_metatag_ai/src/Routing/RouteSubscriber.php:21-23`).
  ARCHITECTURE §15 mentions it, but nothing a site builder reads does, and the
  fix belongs upstream. Finding `ai-submodule-route-alter` (low).
- **There is no release checklist.** No tag exists (`git tag` is empty), and
  nothing says what must be checked before one.

The owner settled the open questions on 2026-12-13 (PLAN.md, owner block):
decision 8, one configure page at `/admin/config/search/seo` that opens the
site settings in Canvas; decision 9, keep the name `canvas_metatag`, and say
on the project page and in the README's first line that it replaces Metatag
on Canvas pages; decision 10, gate JSON:API and REST writes to the stored
field behind `edit canvas metatag`.

## What changes

- **A configure page.** `/admin/config/search/seo` (route
  `canvas_metatag.settings`, permission `administer canvas metatag`) is listed
  under Configuration › Search and metadata as "SEO for Canvas", and it is the
  module's "Configure" link on Extend. It says in one sentence where site
  settings are edited and has one button, "Open site settings in Canvas". The
  button opens the Canvas editor on the default language's front page, when
  that is a Canvas page the user may open there, with `?seo=site` in the
  address. The page's "Open SEO" script then opens the dialog by itself,
  when the editor came from the configure page, takes the query out of the
  address, and the dialog shows Site first, once per editor load. Without
  such a page, the button is "Open Canvas", after the words the editor's
  Page data already uses: "Find SEO under Extensions (the puzzle-piece icon)
  in the editor's left sidebar." A user who may not open Canvas gets no link
  and "Editing them needs access to Canvas." Canvas's own route access
  decides which link is shown. There is no second form for site settings.
- **JSON:API and REST writes need the edit permission.** Field edit access to
  a page's `canvas_metatag` field is forbidden on JSON:API and core REST
  routes without `edit canvas metatag`. Every other write is left alone, so a
  publisher without the SEO permission can still publish a page whose SEO
  value changed in its draft.
- **Installing during a configuration import only queues indexing.** With
  `$is_syncing`, install indexes nothing inline. It queues one item, and cron
  indexes every page, as it already does for sites over 500 pages.
- **The README becomes a short guide.** It keeps at most 250 lines: what the
  module is (its first line says it replaces Metatag on Canvas pages),
  Requirements with the hosting needs, a Quick start that sets
  `canvas_metatag_public_base` per environment, what the module takes over and
  how it coexists with Metatag, Permissions, Updating, what it does not do,
  Licences and links to the rest. Everything else moves word for word to two
  new files:
  - `docs/editors.md`: the scopes, the home page, structured data, sharing,
    advanced tags, translations, AI suggestions and known limitations;
  - `docs/developers.md`: headless delivery (with the recipe and the contract
    from mark-the-headless-contract), the hooks, deployment, scripting the
    dialog and development, plus a new "Other modules" section covering Simple
    XML Sitemap, Pathauto, Redirect, RobotsTxt and the AI submodule's route
    change.
- **CHANGELOG.md and RELEASING.md.** The CHANGELOG starts with an
  "Unreleased" entry that becomes 1.0.0-alpha1 at the tag. It lists what a
  development copy sees change in the alpha1 changes. A rule in
  `openspec/config.yaml` has every later change that alters output, storage,
  permissions or the stable surface add its line there. RELEASING.md is the
  owner's checklist for a tag.
- **One stated PHP surface.** Every class under `src/` and
  `modules/canvas_metatag_ai/src/` carries `@internal`, and a unit test keeps
  it that way. `canvas_metatag.api.php` gains a "Stable surface" section: the
  two hooks, plus the non-PHP contracts a release keeps, which within a major
  version only gain optional parts. Its head_alter text says exactly what the
  module keeps, what it drops with a log entry and what it drops without one,
  and no longer calls the hook "trusted".
- **The AI route change is documented**, and a drupal/ai issue is drafted in
  `upstream/drupal-ai-prompt-delete-access.md`. Draft — not posted.
- **decisions.md gets one item**, numbered when this lands: the name stays,
  one configure page, gated API writes, every class internal, and AI use stays
  a page tag with no robots.txt or llms.txt writing, with a reopen condition.

## Capabilities

- **site-seo**: ADDED "Site settings have a configure page" and "The
  configure page opens the site settings in Canvas".
- **seo-access**: ADDED "The configure page needs the administrative
  permission" and "Writing the stored overrides through an API needs the edit
  permission" (the write gate); MODIFIED "The stored overrides are not
  public" (other writes stay open).
- **seo-dialog**: ADDED "The configure page opens the dialog on Site" (Site
  first when the configure page opened the dialog, once per editor load);
  MODIFIED "Switching between the target and Site" (its exception).
- **dynamic-values**: ADDED "Pages saved before the module are indexed for
  their own text".
- **headless-head**: "A frontend on the SDK's metadata adapter can render the
  whole head" is REMOVED and ADDED again as "The developer guide's recipe
  renders the whole head", with the same text and scenarios apart from where
  the recipe lives. A MODIFIED block must keep every scenario name, and one of
  them names the README.
- **project-health**: ADDED "Every PHP class is internal", "The stable
  surface is written down" and "The head alter says what it keeps".

## Impact

- **New files:** `src/Controller/SiteSettingsController.php`,
  `canvas_metatag.links.menu.yml`, `docs/editors.md`, `docs/developers.md`,
  `CHANGELOG.md`, `RELEASING.md`, `tests/src/Kernel/SeoAccessTest.php`,
  `tests/src/Kernel/SettingsPageTest.php`, `tests/src/Unit/InternalTest.php`.
- **Changed code:** `canvas_metatag.info.yml` (`configure:`),
  `canvas_metatag.routing.yml` (one route), `canvas_metatag.permissions.yml`
  (one sentence on the edit permission), `canvas_metatag.install`,
  `src/Hook/CanvasMetatagHooks.php` (`entityFieldAccess()`), `js/open-seo.js`,
  `extension/src/host.ts`, `extension/src/model.ts`, `extension/src/App.tsx`,
  and an `@internal` line in every class docblock that lacks one (21 today,
  fewer once the other alpha1 changes delete classes).
- **Changed docs:** README.md, ARCHITECTURE.md (§8 hook wording, §11 one
  row, §13 install sentence, §15 field access and the route table, §17 tests,
  and four or five README pointers that now name the docs files),
  `canvas_metatag.api.php`, `openspec/decisions.md`, `openspec/config.yaml`
  (the CHANGELOG rule), and a "(now in docs/…)" note on the tasks of open
  changes that name moved README sections.
- **Changed tests:** `tests/src/Kernel/PageTextTest.php`
  (`testInstallDuringSync`), the comment in `PageDraftTest::testPublish`,
  `extension/src/host.test.ts`,
  `extension/src/model.test.ts`, `tests/e2e/site.spec.ts`,
  `tests/e2e/host-contract.spec.ts`, and the README path in
  `tests/e2e/headless-frontend.spec.ts`. Comments that point at README
  sections in `tests/e2e/headless.spec.ts`, `tests/e2e/playwright.config.ts`,
  `.gitlab-ci.yml` and `examples/headless-next/package.json` change too.
- **Behaviour on site-4:** page heads do not change. What the module emits
  on every page curled before and after (title, meta and link rows,
  structured data) is byte for byte the same.
- **Storage:** none. No update hook (there is no release yet).
- **Order:** built last of alpha1, on top of squash-pre-release-updates,
  package-for-drupal-org, mark-the-headless-contract and
  close-deferred-proposals, then ported to stand alone on `main`: it no
  longer depends on them. What it leaves to each of them (the Updating
  reinstall sentence, the Licences section, the release job, the contract)
  is in design.md "Standing alone on main".
- **Later deltas on the same requirement:** the open changes
  add-structured-data-diff-and-overview and set-up-types-from-templates
  MODIFY seo-access "Each route has its own access". This change leaves that
  requirement as it is and states the configure page's access in a
  requirement of its own, so their deltas stay valid.

## Out of scope

- A second Drupal form for site settings, or a summary of them on the
  configure page (decision 8). The dialog stays the one place.
- Per-group permissions for canonical, robots and hand-added JSON-LD (finding
  `field-edit-access-open`'s second idea). Not doing.
- Head output on routes the module does not own (decisions.md item 4 stays
  closed).
- Trimming ARCHITECTURE.md (lock-outputs-before-splitting). This change only
  rewords the hook sentence and fixes pointers.
- The README "Status" line and the Canvas floor in composer.json
  (watch-canvas-contracts).
- The import from Metatag and its section on the configure page
  (import-metatag-values, now migrate-from-metatag). The README's first line
  says "and imports from it" only once that import ships (design D9).
- Making the module work with Simple XML Sitemap (tell-sitemaps-what-is-hidden,
  after 1.0). This change only documents how the two work side by side today.
- Relative `href` values in head_alter rows (let-modules-extend-the-head-and-graph).
- `php:` in the info files and `"php"` in composer.json. Drupal 11.3 already
  requires PHP 8.3 (design D10).
- No README non-goal is reopened. The two that the owner's decisions 1 and 3
  plan to reopen (Metatag import, overrides for a single node) stay listed
  until the changes that ship them edit the list.
