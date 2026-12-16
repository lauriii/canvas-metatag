# Proposal

## Why

The module has never been released. `git tag` is empty, info.yml and
composer.json carry no version, and drupal.org has no release history for
`canvas_metatag`. Even so, it ships nine updates written for formats that only
development copies ever stored:

- `canvas_metatag.post_update.php` (572 lines) has eight:
  - `values_as_parts` (:33)
  - `event_organizer` (:264)
  - `country_codes` (:287)
  - `own_jsonld_as_written` (:391)
  - `reserve_breadcrumb` (:407)
  - `page_text` (:530)
  - `share_fallback` (:546)
  - `front_page` (:570)
- `modules/canvas_metatag_ai/canvas_metatag_ai.post_update.php` (35 lines)
  has `search_prompt_length` (:19).
- `src/Legacy.php` (337 lines) is the brace converter. Its docblock says it is
  "Used only by canvas_metatag_post_update_values_as_parts()".
- Their tests are `tests/src/Unit/LegacyTest.php` (347),
  `tests/src/Kernel/PostUpdateTest.php` (606),
  `tests/src/Kernel/ShareUpdateTest.php` (177),
  `PageTextTest::testPostUpdate` and
  `PromptsTest::testSearchPromptLengthUpdate`.

All of this is about 2,100 lines of code and tests that no real site will
ever run. It also costs more than its size:

- **The `drush deploy` trap.** Three of the updates rewrite exported
  configuration: `values_as_parts` (site settings and templates),
  `event_organizer` and `country_codes` (templates). README's Deployment
  section never says to export configuration after `drush updb`. A standard
  pipeline therefore imports the old YAML straight back. Brace text then
  renders literally, because Legacy has no read-time path.
- **Canvas internals used for nothing.** `values_as_parts` alone depends on
  `getAllAutoSaveList(FALSE, TRUE)`, `AUTO_SAVE_CONFLICT_KEY`,
  `resolveConflict()` and the raw auto-save store's `owner` and `updated`
  keys. That is a whole row of ARCHITECTURE §11, and PostUpdateTest sits in
  the `canvas_metatag_canvas_contract` group, which CI runs against Canvas
  1.x-dev.
- **A strict mode in `Sources`.** `vocabulary()` and `sourceFor()` take a
  `$strict` flag that only the update passes
  (canvas_metatag.post_update.php:221).

The squash is REPORT item 6a, a 1.0 blocker (PLAN.md §1). It closes the
findings pre-1.0-migrations, prerelease-post-updates and the update half of
post-update-vs-config-import. The README "Updating" section that the last of
these also asks for belongs to ready-the-first-release.

## What changes

- **Delete the updates.** `src/Legacy.php`, the nine update functions and
  their private helpers, `LegacyTest`, `PostUpdateTest`, `ShareUpdateTest`,
  `PageTextTest::testPostUpdate` and `PromptsTest::testSearchPromptLengthUpdate`
  all go.
- **Say what was removed (owner decision 21).**
  `canvas_metatag.post_update.php` keeps one function,
  `canvas_metatag_removed_post_updates()`, which lists the eight names.
  `canvas_metatag_ai.post_update.php` keeps
  `canvas_metatag_ai_removed_post_updates()` with its one name. Each name maps
  to `1.0.0-alpha1`. A fresh install records them as run. On a development
  copy that missed one, core's update requirements report an error naming
  the module and the missing update: update.php refuses to continue, and
  drush reports it and asks whether to continue (with `-y` it carries on).
  Brace text is no longer left behind without a word.
- **Drop the strict mode.** The `$strict` parameter of
  `Sources::vocabulary()` and `Sources::sourceFor()` goes, along with its
  callers' positional `FALSE` and the strict assertion in
  `SourcesTest::testSuggesterFailure`. `sourceFor()` stays, test-only until
  make-the-module-agent-ready builds field handles on it (design D5).
- **Keep the read-time tolerances.** `Values::renameReserved()`,
  `Values::legacy()`, the `share_fallback` default for configuration without
  that key, and keeping a stored "RMB" currency when it is read all stay. Only
  their comments stop mentioning an update (design D4).
- **Keep one non-update test.** `ShareUpdateTest::testNotTranslatable` covers
  site-seo "The identity holds the sharing choices", not an update. It moves
  to `ShareRouteTest`.
- **New tests for the removed lists.** `InstallTest::testRemovedUpdates` and
  `PromptsTest::testRemovedUpdates` pin each module's full list at
  1.0.0-alpha1 and check that installing records the removed updates as
  run. `ModuleIdsTest::testStoredReservedIds` takes over the one graph-level
  proof PostUpdateTest held: items stored with `#identity` or `#breadcrumb`
  are output apart from the module's own nodes.
- **Spec deltas:**
  - dynamic-values: REMOVED "Values stored in the earlier form are converted
    by an update" and "A conversion logs what it loses and keeps drafts";
    MODIFIED "A field link is stored as a Canvas field source", whose
    scenario "Links made before sources" described the same update and now
    says that core reports a copy that missed it.
  - site-seo: REMOVED "Upgraded sites keep their site image".
  - structured-data: MODIFIED "The module's ids are reserved" (no update; its
    two update scenarios keep their names and now describe read mode,
    because OpenSpec refuses to drop a scenario in a MODIFIED block) and
    "Stored custom nodes never take the module's ids" (no "update's rename",
    and it now says what read mode does: a stored `#identity` item is read
    as `#identity-2`, not left out). The read-time rename stays (design D6).
  - ai-suggestions: REMOVED "The shipped search prompt fits one desktop
    line", ADDED "The shipped search prompt asks for one desktop line"
    (the shipped prompt only, without the update scenarios).
  - seo-checks: MODIFIED "Sharing problems are reported to site
    administrators". Its scenario's precondition "an upgraded site" named the
    removed update.
  - project-health: ADDED "Updates start at the first release".
- **Docs:**
  - README Deployment loses its five release-note bullets ("When updating
    from an earlier version", "Composed values (release note)", "Going back to
    a release before composed values", "Share images (release note)", "The
    home page (release note)"). It gains one sentence: a copy installed from
    the development branch that missed one of its updates can't be updated
    (update.php refuses; `drush updb` reports the missing update as an
    error, and with `-y` carries on regardless) and must be reinstalled.
  - ARCHITECTURE loses the §4 conversion paragraph and every mention of a
    post_update in §5, §7 and §11. §11 also loses the
    `getAllAutoSaveList(FALSE, TRUE)` row; `getAllAutoSaveList(FALSE, FALSE)`
    moves into the AutoSaveManager row, because uninstall still uses it. §17
    loses the LegacyTest/PostUpdateTest row and ShareUpdateTest.
- **Process rule.** One rule goes in `openspec/config.yaml`. After the first
  tag, a change to a stored format ships an update with an update-path test.
  An update that rewrites configuration also says in the CHANGELOG to export
  and commit configuration after `drush updb`.

## Impact

- **Code:** canvas_metatag.post_update.php,
  modules/canvas_metatag_ai/canvas_metatag_ai.post_update.php, src/Legacy.php
  (deleted), src/Sources.php, src/Resolver.php (one call), src/Values.php,
  src/SchemaGraph.php and config/schema/canvas_metatag.schema.yml (comments
  only).
- **Tests:**
  - Deleted: tests/src/Unit/LegacyTest.php,
    tests/src/Kernel/PostUpdateTest.php and
    tests/src/Kernel/ShareUpdateTest.php.
  - Edited: tests/src/Kernel/{PageTextTest,SourcesTest,ShareRouteTest,InstallTest,ComplexTemplateTest}.php,
    tests/src/Unit/ValuesTest.php (one read-mode assertion),
    tests/src/Unit/ModuleIdsTest.php (new testStoredReservedIds),
    modules/canvas_metatag_ai/tests/src/Kernel/PromptsTest.php and a comment
    in tests/e2e/site.spec.ts.
  - BoundaryTest needs no edit (design D3).
- **Docs:** README.md (Deployment and one structured-data sentence),
  ARCHITECTURE.md, openspec/config.yaml.
- **Behaviour:**
  - A fresh install behaves exactly as before.
  - site-4 has already run all eight module updates (its
    `post_update.existing_updates` lists them; the AI submodule is off), so
    its heads stay byte-identical.
  - On a development copy that skipped an update, update.php refuses and
    `drush updb` reports the missing update as an error. It has to be
    reinstalled.
- **Size:** at least 1,900 lines removed outside openspec/.
- **Breaking:** only for development copies, which were never supported.

### Out of scope

- close-known-limitations: its tasks 1.10, 2.9 and 3.7 add empty post-updates
  proven by `PostUpdateTest`, and its design names PostUpdateTest. Its own
  reshape (alpha2) edits those lines. This change does not touch that folder.
- The README "Updating" section and the CHANGELOG belong to
  ready-the-first-release.
- `SchemaGraph::MODULE_IDS` and the README and spec text that list
  `return-policy` and `group` belong to close-deferred-proposals.
- The `{title}` names in ARCHITECTURE §7 belong to
  keep-hand-added-json-ld-literal-and-apart.
- decisions.md stays as it is: item 17's "a post-update renames old
  collisions" is history, and items 19 to 24 belong to the later alpha1
  changes (close-deferred-proposals 19 through ready-the-first-release 24).
- Linked fields as template config dependencies, and status rows for missing
  logo media. REPORT item 6 (b) and (c) go to
  keep-field-links-across-canvas-updates.
- Reinstalling site-4. This change proves itself by comparing heads before
  and after (design D8).
- Non-goals: none is reopened.
