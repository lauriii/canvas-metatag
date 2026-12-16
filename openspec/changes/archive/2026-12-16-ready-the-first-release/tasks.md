# Tasks

Run PHPUnit one class at a time on site-4, each with its own SQLite file.
Run Playwright with `pw.sh`, one project at a time, never beside a browser
session. site-4 holds the demo site: run Drush there only through the run's
wrapper, which checks the database first (exit 99 means stop and report).
Never install a module on site-4 or run a recipe there. Leave site-4 with no
Canvas draft and no test edit. Screenshots, curl bodies and scripts stay in
the scratchpad, outside the repository, and screenshots go with the PR.

This change lands last in alpha1. Do it on top of squash-pre-release-updates,
package-for-drupal-org, mark-the-headless-contract, close-deferred-proposals
and the other alpha1 changes, after they have landed in the branch.

It was then ported to stand alone on `main`. Where the tasks below name
text, steps or items that come from those siblings (the Licences section,
the reinstall sentence, the release job, the contract, decisions items 19
to 23), design.md "Standing alone on main" says what the commit does
instead.

## 1. Confirm the ground

- [x] 1.1 Check that the alpha1 siblings are in. Proof: `ls openspec/changes` no longer lists keep-long-text-out-of-title-endings, report-head-failures, squash-pre-release-updates, close-deferred-proposals, package-for-drupal-org, suggest-profiles-instead-of-following, keep-hand-added-json-ld-literal-and-apart or mark-the-headless-contract (they are archived), and `ls docs` shows `headless.schema.json`. If one is missing, stop and report: the README line map, the CHANGELOG (3.1) and the decisions item number (3.3) depend on them.
- [x] 1.2 Re-confirm the references in design.md "Where the plan and the code differ". Each command prints what design.md quotes; update design.md's numbers first if a line has moved:
  - `grep -n 'for ($batch' canvas_metatag.install` prints one line, inside `canvas_metatag_install()`, with no `$is_syncing` in it;
  - `grep -n "if (\$operation !== 'view'" src/Hook/CanvasMetatagHooks.php` prints the first line of `entityFieldAccess()`;
  - `grep -n 'The hook is trusted code' canvas_metatag.api.php ARCHITECTURE.md` prints one line in each;
  - `grep -n "'title' => is_string" src/Resolver.php` prints the line in `alter()`;
  - `grep -c configure canvas_metatag.info.yml` prints `0`;
  - `grep -n 'canvas_metatag/open-seo' src/Hook/CanvasMetatagHooks.php` prints the one line in `formCanvasPageFormAlter()`;
  - `grep -n "README" tests/e2e/headless-frontend.spec.ts tests/e2e/headless.spec.ts tests/e2e/playwright.config.ts .gitlab-ci.yml examples/headless-next/package.json` lists the lines design.md names, and nothing else.
- [x] 1.3 Spike the deep link on site-4, before any code (design D3, Risks). Build the dialog first (`cd extension && npm ci && npm run build`). In an agent-browser session of your own, log in as admin (the farm's preview command prints a login link), open `http://site-4.ddev.site/canvas/editor/canvas_page/2?seo=site`, wait for the editor, and evaluate `location.search` and `!!document.querySelector('.canvas-metatag-page-seo__open')`. Close the session. Proof: `?seo=site` and `true` are recorded in the PR body. If either is different, switch design D3 to its `sessionStorage` fallback in design.md before writing code, and say why. Then, as admin, `/canvas/api/v0/auto-saves/pending` returns `{}` or `[]`.
- [x] 1.4 Record the "before" state for 8.1, into the scratchpad. As an anonymous visitor, curl the full HTML of `/`, `/shop`, `/shop/guji-natural-ethiopia`, `/node/5` and `/user/login`. A scratchpad script extracts from each what the module emits: the `<title>`, every `<meta>` and `<link>` in the head, and the `application/ld+json` script. It leaves out the theme's asset links, whose `?xxxxxx` query string changes with every cache rebuild. As admin (a session cookie from a one-time login link, `uli` through the Drush wrapper), request `/admin/config/search/seo`. Proof: five extracts are saved, and the admin request answers 404.

## 2. The README and the docs (design D6, D7, D9)

- [x] 2.1 Write the line-map script in the scratchpad (not the repo). It reads `git show HEAD:README.md`, takes every non-blank line with its whitespace normalised, and prints each line that is not found in README.md, `docs/editors.md` or `docs/developers.md`. Proof: run against the unchanged tree, it prints nothing.
- [x] 2.2 Create `docs/editors.md` ("Using Canvas Metatag") and `docs/developers.md` ("Canvas Metatag for developers"). Move into them, word for word, the sections design D6 assigns to each, in the README's order. Rewrite only:
  - link targets and anchors, with relative links between the three files;
  - every quoted section reference (`see "Sharing"` and the like) whose section is now in another file, which becomes a relative link to it;
  - the release sentence in "Development", which gains a link to RELEASING.md (design D6).

  Proof: `grep -nE 'see "[A-Z]' README.md docs/*.md` lists only references whose section is in the same file.
- [x] 2.3 Rewrite README.md to the nine parts of design D6, in order. New text goes only in:
  - the intro, which opens with design D9's sentence;
  - Quick start, which sets `$settings['canvas_metatag_public_base'] = 'https://www.example.com';` with "one per environment" and the cache rebuild;
  - Updating, which includes the reinstall sentence moved from Deployment and the export-and-commit step before `drush deploy`;
  - the Permissions paragraph on writing the field, rewritten for design D4;
  - More documentation.

  Proof: `wc -l README.md` prints at most 250. `head -12 README.md` shows the D9 sentence. `grep -n 'canvas_metatag_public_base' README.md` shows it in Quick start.
- [x] 2.4 Add the "Other modules" section to `docs/developers.md`: Simple XML Sitemap, Pathauto, Redirect, RobotsTxt and the AI module, each with the content of design D7, and nothing about another module's internals. Before writing each claim about this module, prove it: `grep -rni sitemap src` prints nothing; `grep -n "entity.ai_prompt.delete_form" modules/canvas_metatag_ai/src/Routing/RouteSubscriber.php` prints one line.
- [x] 2.5 Run the line map from 2.1. Proof: it prints only the lines this change rewrote: the old intro, the old Permissions write paragraph, the Deployment sentence moved to Updating (now reworded), the release sentence that gained its RELEASING.md link, the quoted section references turned into links, and changed link lines. Paste its output in the PR body.
- [x] 2.6 Follow the moved text everywhere that points at it:
  - `tests/e2e/headless-frontend.spec.ts` reads the quote from `docs/developers.md`, and its test is named "the developer guide quotes the helper";
  - the comments in `tests/e2e/headless.spec.ts`, `tests/e2e/playwright.config.ts` and `.gitlab-ci.yml`, and the description in `examples/headless-next/package.json`, name the developer guide;
  - ARCHITECTURE.md:6, :965, :1384 and :1776 (or wherever they are now) name the file their text moved to; :1525 too, only if the `canvas_metatag_public_base` cache rebuild sentence is no longer in the README. :1206 and :1788 point at text that stays and are left alone.

  Proof: `grep -rn "README" tests/e2e/*.ts .gitlab-ci.yml examples/headless-next/package.json` finds no line about moved text. `grep -n 'README' ARCHITECTURE.md` lists, for each pointer that quotes a section, a section heading that `grep -n '^#' README.md` still prints. `cd tests/e2e && npx tsc --noEmit` exits 0.
- [x] 2.7 Point the open changes at the new files. Run `grep -rn 'README' openspec/changes/*/tasks.md`, leaving out this change and `archive/`. For each task that names README text this change moved (a section by name, or a topic whose section moved, such as "README (variants, return policy)"), add "(now in `docs/editors.md`)" or "(now in `docs/developers.md`)" after it, and change nothing else in that task. On 2026-12-13 that included close-known-limitations 5.1-5.2, test-in-every-engine-and-language 2.2, 5.1, 6.1 and 7.1-7.2, expose-seo-to-canvas-ai ("AI suggestions", "Development") and the README-only tasks of make-value-sources-clear, set-up-types-from-templates and add-structured-data-diff-and-overview. (close-deferred-proposals has deleted the four proposals it closes by then; they get no note.) Proof: the grep, run again, shows the note on every such task; `openspec validate --all --strict` passes; the PR body lists the changes touched.

## 3. CHANGELOG, RELEASING and decisions (design D11, D12)

- [x] 3.1 `CHANGELOG.md`, as design D11 describes. Write one bullet per landed alpha1 change that changes what a development copy sees, taken from that change's proposal. Proof: `grep -n '^## Unreleased' CHANGELOG.md` prints line 3 or near it. Each alpha1 change whose proposal lists an output or storage change has a bullet. No bullet names a vendor, a home path or a local address.
- [x] 3.2 `RELEASING.md`, the seven steps of design D11. Before writing step 4, check the tag names against the release job in `.gitlab-ci.yml`. Put design D9's sentence under "Project page summary". Proof: `grep -n 'release' .gitlab-ci.yml` shows the job's tag rule, and RELEASING.md's step 4 uses the same names.
- [x] 3.3 `openspec/decisions.md`: append item 24 (design D12) with its five points, the "and imports from it" clause included. Change no other item. Proof: `git diff openspec/decisions.md` shows only the new item, and the item before it is 23 (mark-the-headless-contract's).
- [x] 3.4 `openspec/config.yaml`: add the CHANGELOG rule of design D11 under `rules.tasks`, after squash-pre-release-updates' update rule. Change nothing else. Proof: `git diff openspec/config.yaml` shows one added bullet, and `openspec validate --all --strict` passes.

## 4. Tests first (design D1-D5, D8)

- [x] 4.1 `tests/src/Kernel/SeoAccessTest.php` (new), with `jsonapi` and `serialization` enabled and `jsonapi.settings:read_only` set to FALSE.
  - `testStoredFieldIsNotPublic`: field `view` access on a page's `canvas_metatag` is forbidden for a user with neither permission, with the `user.permissions` context, and allowed with either.
  - `testApiWritesNeedPermission`:
    - a user with update access to the page and without `edit canvas metatag` PATCHes `canvas_metatag` through JSON:API: 403, and the stored value is unchanged;
    - the same user PATCHes only `title`: 200, and the title is stored;
    - a user who also has `edit canvas metatag` PATCHes `canvas_metatag`: 200, and the value is stored;
    - under a route match whose route has the default `_rest_resource_config`, field `edit` access is forbidden without the permission and not forbidden with it;
    - under a route match of Canvas's publish route, field `edit` access is not forbidden without the permission.

  Run it before any code change. Proof: `testStoredFieldIsNotPublic` passes (it pins today's behaviour). In `testApiWritesNeedPermission`, the JSON:API PATCH without the permission and the forbidden assertion on the REST route fail; the title-only PATCH and the PATCH with the permission pass already. Run each failing assertion on its own (comment the other one out for that run) so both are seen to fail.
- [x] 4.2 `tests/src/Kernel/PageTextTest.php`: `testInstallDuringSync`, a copy of `testInstall` that calls `canvas_metatag_install(TRUE)`. Afterwards, one queue item holds `0` and no page is indexed. After `cron->run()`, both pages have their own descriptions and the queue is empty. Proof: it fails before the code change, on the queue count.
- [x] 4.3 `tests/src/Kernel/SettingsPageTest.php` (new), requesting the page through the HTTP kernel:
  - a user with `edit canvas metatag` only gets 403;
  - an administrator with both permissions and Canvas's edit permissions, on a site whose front page is a Canvas page, gets 200 and a link "Open site settings in Canvas" to `/canvas/editor/canvas_page/<id>?seo=site`, with `referrerpolicy="same-origin"` and no "Find SEO under Extensions" line;
  - with `administer canvas metatag` and Canvas's permissions but not `edit canvas metatag`, or with the front page set to `/user/login`, the link is "Open Canvas" to `/canvas`, after "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar.";
  - with `administer canvas metatag` and no Canvas permission at all, there is no link, the paragraph and "Editing them needs access to Canvas." are shown, and the "Find SEO under Extensions" line is not;
  - with `language` enabled and a second language with the prefix `fi`, a request at `/fi/admin/config/search/seo` gets the deep link to the default language's page with no `/fi/` prefix, both with the front page set by an English-only alias and with it set by its system path (`/page/<id>`), which every language finds;
  - the page has no `<form>`;
  - `\Drupal::service('extension.list.module')->getExtensionInfo('canvas_metatag')['configure']` is `canvas_metatag.settings`, and the menu link `canvas_metatag.settings` has the parent `system.admin_config_search`.

  Proof: it fails before the code change (404 and a missing key). The system-path case was added after review: it fails against a controller that picks the content language's entry (`/fi/canvas/...`).
- [x] 4.4 `tests/src/Unit/InternalTest.php` (new): every PHP file under `src/` and `modules/canvas_metatag_ai/src/` declares one class, interface, trait or enum whose docblock contains `@internal`. One loop, one assertion naming every offending file; no planted file (design D8). A second test, `testCheck()`, is the lasting negative control: the check finds `@internal` in an inline docblock that has it and not in one that does not, each before an attribute. Proof: it fails before 5.6 and names each class without the tag; `testCheck()` passes.
- [x] 4.5 `extension/src/host.test.ts`: with `canvasMetatagOpensOn = 'site'` on the editor window, `opensOn()` gives `'site'`, deletes the marker, and a second call gives `null`; it gives `null` when the marker is absent, when the editor's address has `?seo=site` but no marker is set (the address is not read), and when the parent cannot be read. `extension/src/model.test.ts`: the first `loaded` with a target, on a state opened on Site, shows Site; a second `loaded` for another page keeps the scope shown; a state not opened on Site shows the target first, as today; the first `loaded` uses the flag up, so after a load without a target (the start screen), whether it came first or after Site, the next page shows the target first (third review). Proof: `cd extension && npx vitest run src/host.test.ts src/model.test.ts` fails on the new cases only.

## 5. Code (design D1-D5, D8)

- [x] 5.1 `canvas_metatag.install`: the loop condition starts with `!$is_syncing`, as in design D5. The comment above it adds: "During a configuration import, all of them on cron." Proof: `PageTextTest` passes, `testInstall` and `testQueue` included. `InstallTest` passes.
- [x] 5.2 `src/Hook/CanvasMetatagHooks.php`, `entityFieldAccess()`: the `edit` branch of design D4. The docblock and the base field's comment (`entityBaseFieldInfo()`) say that JSON:API and REST writes need the edit permission and that every other write stays open for Canvas's publish. `canvas_metatag.permissions.yml`: the description of "Edit SEO settings in Canvas" ends with "Also needed to write these values through JSON:API or REST." `tests/src/Kernel/PageDraftTest.php::testPublish`: the comment "The field has no access restriction" becomes "Canvas's publish is not restricted". Proof: `SeoAccessTest` passes. `PageDraftTest` passes, `testPublish` included. `grep -n 'no access restriction' tests/src/Kernel/PageDraftTest.php` prints nothing.
- [x] 5.3 The configure page (design D1, D2):
  - `canvas_metatag.routing.yml`: the route `canvas_metatag.settings`;
  - `canvas_metatag.links.menu.yml` (new): the menu link under `system.admin_config_search`;
  - `canvas_metatag.info.yml`: `configure: canvas_metatag.settings`;
  - `src/Controller/SiteSettingsController.php` (new, `@internal`): the elements and the cacheability of design D1, the link's `referrerpolicy="same-origin"` (design D3), and the link rule of design D2: the default language's front page entry, linked with the default language as its `language` option, `Url::access($account, TRUE)` on each link, each result added as a cacheable dependency, with `FrontPage::addCacheableDependency()` and `user.permissions`. No hand-listed cache tag.

  Proof: `SettingsPageTest` passes.
- [x] 5.4 `js/open-seo.js`: the arrival flag and the first-attach open of design D3; `window.canvasMetatagOpensOn = 'site'` set before the store actions; on failure, the marker deleted again and the section's broken state without moving focus. After a successful open, `seo` leaves the address (`history.replaceState(history.state, …)`). Because Canvas's router puts the query back when a component is selected, the flag is set only on a `navigate` (never a reload) whose `document.referrer` is this site's configure page (third review: a copied address has none). The file comment names the configure page. Proof: covered by 6.1, 6.2 and 6.3.
- [x] 5.5 `extension/src/host.ts` (`opensOn()`, which reads and deletes the editor window's marker and does not read the address), `extension/src/App.tsx` (passes it to `initialState()`) and `extension/src/model.ts` (one state field, read and cleared on the first `loaded`), as in design D3. Proof: `cd extension && npm run verify` exits 0, with the 4.5 cases passing and the bundle inside its budget.
- [x] 5.6 `@internal` in the class docblock of every class 4.4 named. Proof: `InternalTest` passes.
- [x] 5.7 `canvas_metatag.api.php`: the "Stable surface" section in the file docblock, and the rewritten head_alter paragraph of design D8. ARCHITECTURE.md §8: the "trusted code" sentence says the same in one sentence. Proof: `grep -rn 'trusted code' canvas_metatag.api.php ARCHITECTURE.md` prints nothing, and `grep -n 'Stable surface' canvas_metatag.api.php` prints one line.
- [x] 5.8 ARCHITECTURE.md:
  - §11: a row for "Canvas keeps the query of the editor's address until Page data has loaded", used by `js/open-seo.js` only, with what breaks (the dialog does not open by itself) and its test (`host-contract.spec.ts`, 6.1);
  - §13: the install sentence says that a configuration import only queues the indexing;
  - §15: the field paragraph states the JSON:API and REST gate, and the route table gets the configure page;
  - §17: rows for `SeoAccessTest`, `SettingsPageTest` and `InternalTest`.
  - §18: Canvas's notice in a window under 1024 px wide, which the configure page's button can lead to (third review).

  Proof: `git diff --stat ARCHITECTURE.md` touches only these sections, the pointers from 2.6 and the file map (the controller, the routing and menu files, `canvas_metatag.api.php` and `js/open-seo.js`).

## 6. Browser tests

- [x] 6.1 `tests/e2e/host-contract.spec.ts`: a new test opens a Canvas page's editor with `?seo=site`, with the configure page as its referrer, and asserts that, once Page data's "Open SEO" button is attached, the dialog has opened by itself (so the query was still there) and the address no longer holds the query; then, with the query put back as Canvas's router puts it, a reload does not open the dialog, and neither does that address opened afresh with no referrer, as a copied address is (third review). Proof: `pw.sh ready-contract --project=host-contract` passes.
- [x] 6.2 `tests/e2e/site.spec.ts`: "the configure page opens the site settings in Canvas". As `USERS.admin`, with the seeded front page set to a Canvas page, open `/admin/config/search/seo`, press "Open site settings in Canvas", and assert that the SEO frame opens with the scope button reading "Site" and that the scope menu still offers "This page". Then close the dialog, press Page data's "Open SEO", and assert that the scope button reads "This page" (design D3: Site first once per editor load). Proof: `pw.sh ready-site --project=coupled site.spec.ts` passes, and the reopen assertion fails against a build whose `opensOn()` reads the address instead of the marker.
- [x] 6.3 `tests/e2e/host-contract.spec.ts`: "the deep link says where SEO is when Canvas does not open the dialog" (site-seo "Canvas does not open the dialog"). Before the editor loads, `page.addInitScript` makes Canvas ignore `extensions/setActiveExtension` for `canvas_metatag`: it defines a setter for `window.drupalSettings` that, once `drupalSettings.canvas.store` is assigned (Canvas's `main.tsx` does `canvasSettings.store = store`), wraps that store's `dispatch` to drop that one action. Open a Canvas page's editor with `?seo=site`, with the configure page as its referrer, wait for Page data, and assert that "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar." is visible, the description input is shown, `document.activeElement` is `document.body`, and `window.canvasMetatagOpensOn` is undefined. Proof: `pw.sh ready-contract-broken --project=host-contract` passes, and the focus assertion fails against a build that calls `press()` on arrival.
- [x] 6.4 Run `pw.sh ready-headless-frontend --project=headless-frontend` and `pw.sh ready-headless --project=headless`, one at a time. Proof: both pass, including the quote test reading `docs/developers.md` and the README-scripting test. Gate: `page.spec.ts` (coupled) built a pattern from `UI.pageData.where` escaping only its first dot, and the new words' parentheses broke the match. It now asserts the exact description. Gate runs: host-contract, coupled (`site.spec.ts`, `page.spec.ts`, `access.spec.ts`), headless-frontend and headless, each passing.

## 7. Static checks

- [x] 7.1 PHPUnit, one class at a time, each with its own SQLite file: `SeoAccessTest`, `SettingsPageTest`, `PageTextTest`, `PageDraftTest`, `InstallTest`, `InternalTest`, `BoundaryTest`, `HeadAlterTest`. Proof: each is OK. Gate: the whole Unit suite failed once, on `ShareImageTest::testMemoryBudget`. Run after the new `InternalTest`, PHP's reserved memory was more than 8 MB above the memory in use, so the test's `ini_set('memory_limit', ...)` was refused and the image was decoded. The test now sets its limit from `memory_get_usage(TRUE)`, the memory PHP has reserved, and keeps its assertions. Gate runs: the Unit suite (810 tests), the AI submodule's Unit suite, and `SeoAccessTest`, `SettingsPageTest`, `PageTextTest`, `PageDraftTest`, `InstallTest`, `HeadAlterTest`, `PageDataFormTest`, `ApiTest` and `CoupledHeadTest`, each OK.
- [x] 7.2 phpcs over the module with the brief's command. Proof: no errors. (Review: the first run's proof missed one error, a 144-column array in `SeoAccessTest`; split, and phpcs run again.)
- [x] 7.3 `cd extension && npm run verify` and `cd tests/e2e && npx tsc --noEmit`. Proof: both exit 0.
- [x] 7.4 `openspec validate ready-the-first-release --strict`, then `openspec validate --all --strict`. Proof: both valid.
- [x] 7.5 cspell over the new and moved prose, because CI's cspell job blocks (`_CSPELL_ALLOW_FAILURE: '0'`). Run `npx --yes cspell@8 lint --no-progress README.md docs/*.md CHANGELOG.md RELEASING.md canvas_metatag.api.php canvas_metatag.permissions.yml src/Controller/SiteSettingsController.php` after the change, and the same run on README.md and `canvas_metatag.api.php` as they were before it. Proof: every word flagged only after the change (Pathauto, RobotsTxt and the like) is either reworded or a real term added to `.cspell-project-words.txt`.

## 8. On site-4

- [x] 8.1 Rebuild caches once through the Drush wrapper (new route, menu link and info key), then repeat 1.4 with the same extract script. Proof:
  - each page's extract (title, head `meta` and `link` rows, `ld+json`) is byte for byte the same as before: a diff of the extracts prints nothing;
  - `/admin/config/search/seo` answers 200 for admin and 403 for an anonymous visitor.
- [x] 8.2 Browser check, after `npm ci && npm run build` in `extension/`, in an agent-browser session of your own, as admin:
  - `/admin/modules`: the Canvas Metatag row has "Configure";
  - `/admin/config/search`: "SEO for Canvas" is listed;
  - `/admin/config/search/seo`: press "Open site settings in Canvas". The editor opens on the home page (`/page/2`), with the dialog open on Site. Close it and press "Open SEO": it opens on "This page".

  Change nothing, and close the dialog and the session. Proof: three screenshots (`configure-link.png`, `configure-page.png`, `editor-site.png`) go with the PR.
- [x] 8.3 Leave site-4 clean. Proof: `/canvas/api/v0/auto-saves/pending`, fetched as admin, is `{}` or `[]`, and `git status` shows only this change's files.

## 9. Gate

- [x] 9.1 Ship: the PR body (not a gate step: written at the gate and handed to Ship in its handoff):
  - starts with where the change departs from PLAN.md or the owner's words, for the owner to confirm: the README's first line and the project page summary leave out owner decision 9's "and imports from it", because alpha1 cannot import (design D9; migrate-from-metatag adds it, decisions.md item 24); no `php:` line in the info file or composer.json, because Drupal 11.3 already requires PHP 8.3 (design D10); and the other entries of design.md "Where the plan and the code differ";
  - says that JSON:API and REST writes to the field now need "Edit SEO settings in Canvas";
  - says that the README moved into `docs/`, with the line-map output from 2.5;
  - says which jobs ran locally: the PHPUnit classes in 7.1, the Playwright runs in 6.1-6.4, phpcs, cspell (7.5), `npm run verify`, tsc in `tests/e2e`, and `openspec validate --all --strict`;
  - lists the open changes whose tasks 2.7 pointed at `docs/editors.md` or `docs/developers.md`;
  - says that add-structured-data-diff-and-overview and set-up-types-from-templates also MODIFY seo-access "Each route has its own access", and that their re-cut must start from this change's text; (gate: no longer so, see design.md's last paragraph; the PR body says that their deltas stay valid because this change leaves that requirement as it is);
  - names 8.2's `configure-link.png` as the proof of site-seo "Configure on Extend": the kernel test checks the info key and the menu link, not the rendered row.

  It names no vendor and holds no home path or local address.
- [x] 9.2 Re-read `upstream/drupal-ai-prompt-delete-access.md` against the code as built. Keep "Draft — not posted". Do not post it. Proof: the AI module's routes it quotes match ai 1.5.2, `RouteSubscriber` changes only `entity.ai_prompt.delete_form`, and the ARCHITECTURE §15 sentence, the §16 row, `docs/developers.md`'s "AI" paragraph and `PromptsTest::testDefaultPromptsCannotBeDeleted` all exist. Not posted.
- [x] 9.3 Only after the owner has signed off on the departures 9.1 lists, archive with `openspec archive ready-the-first-release -y`. Proof: `openspec validate --all --strict` is valid afterwards. `grep -n 'Site settings have a configure page' openspec/specs/site-seo/spec.md` prints one line, and `grep -n 'The README MUST give one recipe' openspec/specs/headless-head/spec.md` prints nothing. Archived at the gate, as the run's brief directs, before the owner's answer: the commit is not pushed, and the PR body puts both departures first. If the owner declines one, a follow-up change adds the clause or the key.
