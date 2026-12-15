# Design

## Context

Source: PLAN.md §5 change 3 and owner decision 21 ("Declare the deleted
updates with `hook_removed_post_updates`: yes"). Findings:
pre-1.0-migrations, prerelease-post-updates and post-update-vs-config-import,
read with their verifier notes.

I re-checked every reference against the worktree on 2026-12-13:

- Function lines: `canvas_metatag.post_update.php` defines its eight updates
  at :33, :264, :287, :391, :407, :530, :546 and :570, and its private
  helpers at :193, :244, :326, :431 and :496.
  `canvas_metatag_ai.post_update.php` defines one update at :19.
- `src/Legacy.php` is only named by the post_update and LegacyTest. Every
  `Values` method that Legacy or the post_update call has other callers in
  src/: `decode`, `encode`, `fold`, `composes`, `compose`, `titleLike`,
  `cleanIdentity`, `renameReserved`, `written` and `CUSTOM_RAW_MAX`.
- `Sources::sourceFor()` loses its only production caller,
  `_canvas_metatag_post_update_fields()` (canvas_metatag.post_update.php:221).
  After the deletion only tests call it: SourcesTest (:213, :306, :490-496),
  ComplexTemplateTest (:186, :298, :340) and ComposeTest (:194). It stays,
  test-only until make-the-module-agent-ready (D5). Nothing else in src/
  becomes dead.
- `resolveConflict()` and `AUTO_SAVE_CONFLICT_KEY` are only used by the
  post_update. `getAllAutoSaveList(FALSE, FALSE)` is still used by
  `canvas_metatag_uninstall()` (canvas_metatag.install:87), as the verifier
  noted.
- `Sources::vocabulary()` (src/Sources.php:187) and `sourceFor()` (:446)
  take `$strict`. Only the post_update passes `TRUE` (:221), and only
  `SourcesTest::testSuggesterFailure` asserts it (SourcesTest.php:222-224).
  Four callers pass a positional `FALSE` to reach `$cacheability`:
  Sources.php:291, :502 and :656, and Resolver.php:1452.
- Comments and docs outside the deleted files also name the updates:
  README.md:250 (`drush updatedb` storing `#breadcrumb-2`),
  config/schema/canvas_metatag.schema.yml:294 ("until its update runs") and
  tests/e2e/site.spec.ts:208-209 (it cites site-seo "Upgraded sites keep
  their site image"). Sources.php:142 ("while updates run, every bin is an
  update backend") is still true and stays.
- site-4's `post_update.existing_updates` lists all eight module updates, and
  canvas_metatag_ai is not enabled there. I read this with
  `drush.sh php:eval`; nothing was written.

The plan is wrong about the code in five places. I followed the code:

1. **BoundaryTest needs no edit.** The plan says to update it. It asserts that
   `canvas_metatag.post_update.php` is among the files it scans
   (BoundaryTest.php:34). Core requires `hook_removed_post_updates()` to live
   in that file, so the file stays and the test stays green unchanged (D3).
2. **Two more requirements describe the updates.** The plan's deltas miss
   dynamic-values "A conversion logs what it loses and keeps drafts", which is
   about the same update as "Values stored in the earlier form are converted
   by an update". They also miss ai-suggestions "The shipped search prompt
   fits one desktop line", whose second half and two scenarios describe the
   AI update the plan deletes. Wording in structured-data "Stored custom
   nodes never take the module's ids" ("the update's rename") and in
   seo-checks ("an upgraded site") also points at removed updates (D6).
   The plan's acceptance grep would also catch the new tests' update names
   (task 5.1 allows them).
3. **ShareUpdateTest holds one test that isn't about an update.**
   `testNotTranslatable` (ShareUpdateTest.php:110) covers site-seo "The
   identity holds the sharing choices". It moves instead of going (D7).
4. **More tests call the removed functions.**
   `PromptsTest::testSearchPromptLengthUpdate` (PromptsTest.php:112) and the
   strict assertion in `SourcesTest::testSuggesterFailure` would fail once the
   functions go (D7).
5. **site-4 is not reinstalled.** The plan's proof reinstalls site-4. This
   run's rules forbid that. Heads are compared before and after instead
   (D8).

## Decisions

### D1. Delete the conversions; don't keep them as read-time code

No released format exists: drupal.org has no release history for the
project, and `git tag` is empty. The converters serve development copies
only, so they go, with their tests.

Rejected:

- **Move Legacy to read time, so that re-imported old YAML reads the same.**
  The finding's "better" option. It would keep 337 lines plus their tests
  forever, for a format no release ever wrote, and it would make braces mean
  something again, against dynamic-values "braces are text".
- **Keep the updates until 1.1.** A first release would then carry
  internal-store coupling, a contract-group test and the `drush deploy` trap,
  all for nobody.

### D2. List every removed update with `hook_removed_post_updates()`, at version 1.0.0-alpha1

`canvas_metatag_removed_post_updates()` returns the eight names, and
`canvas_metatag_ai_removed_post_updates()` returns its one name. Each maps to
`'1.0.0-alpha1'`, the first tag (PLAN.md §4). Core then works like this:

- **Fresh install.** It registers the listed names as run
  (`UpdateRegistry::onConfigSave()`), so nothing is pending.
- **A site missing one.** Core's update-phase requirements report "Missing
  updates for: Canvas Metatag" as an error. The report says "Update to a
  version prior to 1.0.0-alpha1 first (missing updates: …)". update.php
  refuses to continue. drush logs the error and asks "Requirements check
  reports errors. Do you wish to continue?", so `drush updb -y` (and
  `drush deploy -y`) carries on regardless: the error is loud, not a
  block.
- **A function still defined.** If a listed function is still defined, core
  throws `RemovedPostUpdateNameException`, so a half-done deletion can't
  pass.

No version before 1.0.0-alpha1 exists, so the honest remedy for such a site
is to reinstall. README Deployment says so in one sentence.

Rejected:

- **No list.** A development copy that never ran `values_as_parts` would
  update cleanly and show brace text as literal text, with no message.
- **A version string such as "the development branch".** Core prints it as
  a version, and drupal.org tooling expects one.

### D3. Keep both `.post_update.php` files, holding only the removed lists

Core reads `hook_removed_post_updates()` only from `MODULE.post_update.php`,
and only as a procedural function (module.api.php). The files stay, each with
its `@file` block and one function documented "Implements
hook_removed_post_updates()." The private helpers (`_canvas_metatag_post_update_*`)
and every `use` line go.

Since the file stays, BoundaryTest's `assertContains(…/canvas_metatag.post_update.php)`
still holds, and the planted-file case in `testCatchesAnImport` still applies.

### D4. Keep the read-time tolerances; reword their comments only

These read stored values from before a rule. They are not updates. They also
cover configuration imported from an older export, which an update never
could:

- **Hand-added JSON-LD with a taken id.** `Values::renameReserved()` and
  `Values::legacy()` rename an id stored before ids were reserved
  (structured-data "Stored custom nodes never take the module's ids").
- **Missing `share_fallback`.** `Values::cleanIdentity()`'s default, for
  configuration without that key (src/Values.php:342-346).
- **A currency stored before the list.** It is kept so that it is reported
  as dropped (structured-data "A code stored before the list").

They stay. Only comments that mention an update change:

- src/Values.php:342-345 ("until its update runs").
- src/Values.php:2704 ("renamed as the update does").
- src/SchemaGraph.php:39-40 ("read mode and its post-update rename it").
- src/Sources.php:184-186 (the `@throws` for `$strict`).
- config/schema/canvas_metatag.schema.yml:294 ("until its update runs")
  becomes "Absent in configuration from before the choice."

The `share_fallback` default is then described only in site-seo's REMOVED
Migration note, and `ValuesTest` (:969-973) still tests it. The
`requiredKey: false` on `colour` and `share_fallback` exists only for
configuration from before the choice. Whether these keys become required,
and the default goes, is validate-seo-config's call (alpha2): it owns what
configuration the module accepts. This change keeps behaviour as it is.

Rejected:

- **Delete them too.** That changes what pages output on read, which is out
  of this change's scope. The share default would switch an image site to a
  card.

### D5. Remove `$strict` from Sources outright

The new signatures are `vocabulary(string $bundle, ?CacheableMetadata
$cacheability = NULL)` and `sourceFor(string $bundle, string $field, string
$kind)`. Along with that:

- The cache check becomes `if ($cached !== FALSE)`.
- The catch block's `if ($strict) { throw $e; }` goes.
- The four positional `FALSE` arguments go.

`sourceFor()` itself stays. It is the one place that turns a field name and
a kind into one source. ComplexTemplateTest's values-per-node table builds
about 40 links through it, and make-the-module-agent-ready's field handles
start from it (its design.md:21 and :287). Until then it is test-only, and
its docblock says what it does and why it stays, without claiming a link to
the dialog's menu, which orders its entries differently
(extension/src/values.ts `tree()`): "The best source of a field for a
kind. One on the host first, then the referenced item's name, then any
other hop; for `words` and `line`, text before a date before a number. Tests
build links through it." The
comments that call it "the source a field gave before sources"
(ComplexTemplateTest.php:181-182, SourcesTest.php:488-489) say the same.

Rejected:

- **Keep the parameter, unused.** That is dead flexibility, and a reader
  would look for its caller.
- **Delete `sourceFor()` as well.** It would save about 35 lines in src/,
  but ComplexTemplateTest's table would then need about 40 Canvas expression
  literals, or a copy of the ranking in the test. Either costs more lines
  and ties the tests closer to Canvas's expression format.

### D6. Spec deltas: remove what only an update did; reword what named one

- **dynamic-values: REMOVED** "Values stored in the earlier form are
  converted by an update" and "A conversion logs what it loses and keeps
  drafts". Nothing converts or logs any more. **MODIFIED** "A field link is
  stored as a Canvas field source": its scenario "Links made before sources"
  described `values_as_parts` converting whole `{field.NAME}` values. It keeps
  its name and now says that core reports a copy that missed the update, as
  project-health "Updates start at the first release" does. The sentence on
  a future Canvas deprecation stays: it is the rule for after the first tag.
- **site-seo: REMOVED** "Upgraded sites keep their site image". A new site
  gets `share_fallback: card` from config/install, as site-seo "The identity
  holds the sharing choices" already says. The read-time default for
  configuration without the key is left to validate-seo-config (D4).
- **structured-data: MODIFIED** "The module's ids are reserved". It drops
  the update sentence and points at the read-time requirement instead.
  OpenSpec 2.0's validator refuses a MODIFIED block that drops a scenario
  the current spec has, so its two update scenarios keep their names and now
  describe read mode:
  - "An id stored before the rule": the page is viewed, the item is output as
    `#identity-2`, the review points at it, and the stored text is not
    rewritten (`ValuesTest::testReadRenamesLegacyIds`).
  - "Text with nothing to rename": the page is viewed, and the stored text
    stays byte for byte as written (`ValuesTest::testCustomStoredAsWritten`,
    with one read-mode assertion added, D7).
- **structured-data: MODIFIED** "Stored custom nodes never take the module's
  ids". It drops "and the update's rename". While the block is open, it also
  says what read mode really does, which the current text gets wrong: it says
  an item with any of the module's ids is left out, and its first scenario
  says a stored `#identity` item is left out. `Values::renameReserved()` and
  `ValuesTest::testReadRenamesLegacyIds` (ValuesTest.php:705-718) leave out
  only an item with one of the page's ids (it was the page's own node) and
  the second of two. A site id such as `#identity`, a `#c-…` id and
  `#breadcrumb` were the item itself, so they are read under a new id with
  their references (`#identity-2`, `#item-c-…`, `#breadcrumb-2`).
  ARCHITECTURE.md:890-897 already says so. With the stored-text rename gone,
  read mode is the only behaviour left, so the spec now matches it. The
  first scenario is rewritten to match `testReadRenamesLegacyIds`; the
  breadcrumb scenario is unchanged.
- **ai-suggestions: REMOVED** "The shipped search prompt fits one desktop
  line", **ADDED** "The shipped search prompt asks for one desktop line". The
  new requirement keeps the first sentence and the "A new install" scenario
  (`ShippedConfigTest`). The two update scenarios had no update left to
  describe, and "An edited prompt on update" had no test at all. Nothing
  links to the old name, and it is already the last requirement in the spec
  (openspec/specs/ai-suggestions/spec.md:796), so the new one takes the same
  place.
- **seo-checks: MODIFIED** "Sharing problems are reported to site
  administrators". "WHEN an upgraded site shares its site image" becomes "a
  site that chose Use this image". The behaviour is the same, but the old
  precondition named a path that no longer exists.
- **project-health: ADDED** "Updates start at the first release". It covers
  only the observable half of decision 21: each module lists its removed
  updates at 1.0.0-alpha1, and a fresh install has nothing pending. A site
  missing a removed update gets an error from core's update check, which
  reads that list (update.php refuses; drush asks); the requirement names this as the list's effect, not as
  something the module does (D7). The process rule stays in
  openspec/config.yaml alone (D10). project-health is the capability PLAN.md
  §5 names. This change archives first (alpha1 step 3), so it creates the
  capability; package-for-drupal-org (step 5) and ready-the-first-release
  (step 9) only ADD to it and carry no Purpose. The capability is new here,
  so this delta carries a `## Purpose`. Without one, archive writes the
  placeholder "TBD - created by archiving change …", which `validate
  --strict` reports. The Purpose is:

  > How Canvas Metatag is updated, packaged and checked as a project: update
  > policy, release packaging and supported Canvas versions.

Rejected:

- **REMOVE the whole "The module's ids are reserved".** Its save refusals
  are live behaviour.
- **REMOVED plus ADDED for the structured-data requirements.**
  structured-data's first requirement links to "The module's ids are
  reserved" by name (spec.md:36).
- **MODIFIED for the prompt requirement, keeping the update scenarios with
  new text.** They would be scenarios with nothing behind them. Saying
  "an update MUST NOT change a search prompt" would also forbid the right
  way to refresh a still-unchanged shipped prompt in a later release, which
  D10's rule allows.
- **Leave the seo-checks wording.** A scenario whose precondition can't
  happen any more reads as untested.

### D7. Tests: delete the update tests, move the one that isn't, and prove the lists

Deleted:

- tests/src/Unit/LegacyTest.php
- tests/src/Kernel/PostUpdateTest.php (it leaves the contract group with it)
- tests/src/Kernel/ShareUpdateTest.php
- `PageTextTest::testPostUpdate`
- `PromptsTest::testSearchPromptLengthUpdate`

Edited, `SourcesTest::testSuggesterFailure`:

- Its last three lines go: the comment, `expectExceptionMessage()` and the
  strict `sourceFor()` call.
- `$display->expects(self::exactly(2))` becomes `self::once()`. The second
  call came only from the strict `sourceFor()`; every other call reads the
  kept failure.
- The docblock (:179) becomes "When Canvas cannot suggest: links read as
  broken until the next try." The comment at :184 becomes "Asked once, then
  the failure is kept." The comment at :193 becomes "A memory bin that keeps
  nothing: the failure is kept in the persistent bin." The bin stays an
  `UpdateBackend`, which still proves that.

Edited, `ValuesTest::testCustomStoredAsWritten`: one assertion that read mode
(`Values::clean(…, 'page', NULL)`) returns a compact text with no reserved id
byte for byte. It proves structured-data "Text with nothing to rename".

Moved: `testNotTranslatable` goes to `ShareRouteTest`. That class already
installs canvas_metatag with its config schema, and it needs no update file.

New:

- **`InstallTest::testRemovedUpdates`.** It tests what this module owns.
  After `install(['canvas_metatag'])`:
  - `update.post_update_registry`'s `getRemovedPostUpdates('canvas_metatag')`
    is exactly the eight names, each at `'1.0.0-alpha1'`, so a name dropped
    by accident fails it;
  - every one of them is in `keyvalue('post_update')->get('existing_updates')`.

  It does not assert that nothing is pending: neither post_update file
  defines an update function, so that assertion could never fail. The
  recorded list is also the state of a site that ran every removed update,
  so this test covers project-health "A site that ran every removed update"
  too.

  It does not test core's refusal of a site missing one. Core builds "Missing
  updates for: …" from exactly this list and the record of run updates
  (SystemRequirementsHooks), and its own tests cover that. Invoking the
  system update requirements would run every system check in a kernel test,
  and nothing in this module could break it. The specs say so: their THEN
  clauses hold the module to the list, and name core's check as its effect.
- **`PromptsTest::testRemovedUpdates`.** The same for canvas_metatag_ai, with
  `canvas_metatag_ai_post_update_search_prompt_length`. It asserts no prompt
  text: "A new install" stays with `ShippedConfigTest`.
- **`ModuleIdsTest::testStoredReservedIds`.** It reads a stored value holding
  `#identity` and `#breadcrumb` items, each with a reference, as the resolver
  does (`Values::clean(…, 'page', NULL)`), and builds the graph with a
  breadcrumb trail. The module's `#identity` and `#breadcrumb` nodes are the
  same as in the graph without the items. The items are output as
  `#identity-2` and `#breadcrumb-2`, and the references point at them. The
  deleted `PostUpdateTest::testOwnJsonLdAsWritten` was the only graph-level
  proof of this.

The new tests name only the removed update functions, not core's
requirement keys, so task 5.1's grep finds the nine listed names and these
tests' copies of them.

The rewritten structured-data scenarios are covered as follows:

- **"An id stored before the rule"** and **"A stored item that takes the
  identity's id".** `ValuesTest::testReadRenamesLegacyIds`, unchanged, for
  what read mode returns, and `ModuleIdsTest::testStoredReservedIds` for the
  graph: the module's identity unchanged, the item and its review on
  `#identity-2`.
- **"A stored item that takes the breadcrumb's id".**
  `ValuesTest::testBreadcrumbIdReserved`, unchanged, and
  `ModuleIdsTest::testStoredReservedIds`: the page's own trail keeps
  `#breadcrumb`.
- **"Text with nothing to rename".** The read-mode assertion added to
  `testCustomStoredAsWritten`. No code is left that rewrites stored JSON-LD
  (task 5.1).

Rejected:

- **One test for both modules.** InstallTest doesn't install the AI module
  and its dependencies, and PromptsTest already does.
- **A functional update-path test with a database dump.** This run's rules
  forbid dumps on the shared box, and the kernel test reaches the same core
  code.

### D8. Prove "nothing changes" on site-4 by comparing heads, not by reinstalling

site-4 holds the demo data, and this run's rules forbid reinstalling it.
site-4 has already run all eight updates, so the squash must leave every head
byte-identical.

Before and after the code change:

1. Invalidate the `rendered` tag through the wrapper, so each capture is
   rendered by the code on disk and not read back from a cache.
2. Fetch seven pages as an anonymous visitor: `/`, `/privacy`,
   `/visit/kallio`, `/events/latte-art-evening`,
   `/shop/guji-natural-ethiopia`, `/journal/why-we-roast-lighter-in-winter`
   and `/careers`. Between them they cover a Canvas page, the front page, a
   place, an event, a product, an article and a job listing.
3. Keep each head's `<title>`, `<meta>`, JSON-LD and every `<link>` except
   stylesheets. Asset query strings change on any cache rebuild and aren't
   this module's.

The captures are written to the scratchpad, never to the repository.
`drush updatedb:status` must say no updates are required, both before and
after.

This is a one-time, manual proof of this change, not a requirement: the
project-health scenario "A site that ran every removed update" holds only
what a test shows (every removed update recorded as run), and the
byte-identical heads stay here.

Rejected:

- **Reinstall and compare.** Forbidden here, and a fresh install never ran
  the updates anyway, so it would prove less.
- **`drush cr`.** Invalidating `rendered` is enough to re-render the head,
  and it is lighter on the 320 MiB database.

### D9. Docs: remove release notes for releases that never happened

- **README Deployment.** The five release-note bullets go (listed in
  proposal.md). The behaviour they describe as current is already in "The
  three scopes" (README.md:314-324 for compositions) and in Sharing. One
  sentence takes their place: "A copy installed from the development branch
  that missed one of its updates can't be updated: update.php refuses, and
  `drush updb` reports the missing update as an error (with `-y` it carries
  on regardless). Reinstall it." A copy that ran every removed
  update, such as site-4, updates cleanly (project-health "A site that ran
  every removed update"), so the sentence names only the copies core
  refuses. ready-the-first-release later moves it into its Updating section.
- **README structured data (:249-250).** "one stored before keeps its output
  as `#breadcrumb-2` (`drush updatedb` stores the new name)" becomes "One
  stored before is read as `#breadcrumb-2`. Nothing rewrites its stored text
  on its own; the next save from the dialog stores it under the new id." No
  update rewrites stored text any more; the dialog loads read-mode values,
  so an editor's save does.
- **tests/e2e/site.spec.ts:208-210.** The comment "As an upgraded site with
  a default image has it (site-seo "Upgraded sites keep their site image")"
  becomes "As saved (site-seo "The identity holds the sharing choices")". The
  steps stay: they check the saved choice, not an update.
- **ARCHITECTURE:**
  - §4: delete the `values_as_parts` paragraph (:283-288).
  - §5: in the Sources entry, delete "; with `$strict` (the post_update) it
    throws, so that the update fails and can run again" (:343-344).
  - §7: delete the sentence on `canvas_metatag_post_update_event_organizer()`
    (:665-668) and the clause on `canvas_metatag_post_update_country_codes()`
    (:670-672). In the reserved-ids paragraph (:890-898), "when read
    (`Values::renameReserved()`) and by
    `canvas_metatag_post_update_own_jsonld_as_written`, which also writes
    stored text out…" becomes "when read (`Values::renameReserved()`);
    reading never rewrites the stored text, but the dialog loads the renamed,
    re-encoded text, so its next save stores that", and "as
    `canvas_metatag_post_update_reserve_breadcrumb` stores it" goes. The id
    list in the same paragraph stays for close-deferred-proposals.
  - §11:
    - delete the `getAllAutoSaveList(FALSE, TRUE)` row (:1281);
    - add `getAllAutoSaveList(FALSE, FALSE)` to the AutoSaveManager row
      (:1261), with `canvas_metatag.install` (uninstall) already in its
      "Where used";
    - delete "; the post_update stops instead" from the PropSourceSuggester
      row (:1278).
  - §17: delete the `LegacyTest`, `PostUpdateTest` row (:1744). In the share
    row (:1767), delete `ShareUpdateTest` and "the upgrade". Add "removed
    updates recorded on install" to the `InstallTest` row (:1757) and to the
    row that holds `PromptsTest` (:1758). The words avoid `post_update`, so
    task 4.2's grep still holds.
- **decisions.md is not edited.** Items are a dated record. Item 17's
  "a post-update renames old collisions" describes what was decided then.

### D10. The process rule lives in openspec/config.yaml

It goes under `rules.tasks`, which every later change's tasks are checked
against:

> Until the first tag, a stored-format change ships no update. After it,
> every change to stored values or configuration ships a
> hook_post_update_NAME (hook_update_N for a schema change) with a kernel
> test that runs it on the old form. An update that rewrites configuration
> says in CHANGELOG.md to export and commit configuration after `drush updb`,
> because `drush deploy` imports the repository's YAML over it. A removed
> update is listed in hook_removed_post_updates().

Rejected:

- **A project-health requirement for the process.** Specs describe
  behaviour a site builder can observe. The process belongs in the config
  rules, and only there: project-health's requirement no longer opens with
  "MUST NOT ship an update for a stored form that no release wrote".

## Risks

- **A development copy has to reinstall.** If it never ran
  `values_as_parts`, it would show brace text as literal text. D2 makes
  update.php refuse and `drush updb` report an error instead; `drush updb -y`
  still carries on after the error, so the copy is warned, not blocked. The runtime status report doesn't show
  missing removed updates (core checks them in the update phase only), so a
  copy that never runs `updb` notices only through its pages. No supported
  site is in that state.
- **Merge order.** Sibling alpha1 changes edit README (ready-the-first-release),
  ARCHITECTURE §7 (keep-hand-added-json-ld-literal-and-apart,
  close-deferred-proposals) and src/Sources.php (later,
  keep-field-links-across-canvas-updates). The edits here are line-local, so a
  rebase resolves them by hand.
- **This change creates project-health.** It archives third in alpha1,
  before package-for-drupal-org (fifth) and ready-the-first-release (last),
  which only add requirements to the spec this change creates. Their deltas
  carry no `## Purpose`, so this change's Purpose stands. Task 6.1 checks
  the archived Purpose.

## Review decisions

A review of this change on 2026-12-13 raised eleven points. Applied:

1. project-health had no `## Purpose`, so archive would write the
   placeholder and `validate --all --strict` would fail at the gate. Added,
   with a task step (D6, 6.1).
2. `SourcesTest::testSuggesterFailure` expects `getFormDisplay` twice, and
   the second call came from the strict call this change deletes. Now
   `once()`, with the docblock and two comments reworded (D7, 3.4).
3. README.md:250, schema.yml:294 and site.spec.ts:208-210 named updates.
   Added to D4/D9, and the 1.1 grep is widened to find them.
4. The Context claimed nothing in src/ becomes dead, but `sourceFor()` loses
   its only production caller. Corrected. The method stays (D5).
5. Task 5.1's proof contradicted the new tests. The tests now name only the
   two update functions, and 5.1 allows them.
6. The prompt requirement is REMOVED and ADDED instead of MODIFIED, with no
   "an update MUST NOT change a search prompt" rule (D6).
7. "Stored custom nodes never take the module's ids" now says what read
   mode does, and "Text with nothing to rename" is about viewing a page,
   proven by one added read-mode assertion (D6, D7).
8. project-health's requirement lost its process sentence (D10).
9. The `share_fallback` default is noted in D4 as validate-seo-config's call.
10. InstallTest's "refused" half now asserts what core reads
    (`getRemovedPostUpdates()` against the stored list) and names the calls
    (D7).
11. ARCHITECTURE §17's InstallTest and PromptsTest rows mention the new
    tests, worded without `post_update` (D9, 4.2).

Rejected or taken another way:

- **Delete `sourceFor()`.** Kept instead, as test-only until
  make-the-module-agent-ready. Replacing it would put about 40 Canvas
  expression literals, or a copy of its ranking, into ComplexTemplateTest,
  which is more code and more coupling than the 35 lines it saves (D5).
- **A site-seo scenario for configuration without `share_fallback`.** Not
  added. It would MODIFY a fourth requirement to pin a tolerance that
  validate-seo-config (alpha2) may remove. The D4 note was the review's own
  alternative.
- **Assert core's requirement key or title in the tests.** Not done. The
  registry assertion tests the part this module owns without running every
  system check, and it keeps the requirement key out of the tests, so the
  5.1 grep needs no exception for it.
