# Tasks

Run PHPUnit one class or suite at a time with its own SQLite file. Run long
suites in the background and wait with Monitor, never with sleep. Run Drush on
site-4 only through the task brief's wrapper (`drush.sh`). If it exits 99, the
database container is down: stop and report. Never reinstall site-4 or run a
recipe. Captures go to the scratchpad, never to the repository. There is no
browser step: nothing in the dialog changes.

## 1. Baseline

- [x] 1.1 Re-confirm the references in design.md "Context" against the branch
  as it stands, after keep-long-text-out-of-title-endings and
  report-head-failures, which land first. Run
  `git grep -n 'Legacy::\|canvas_metatag_post_update_\|canvas_metatag_ai_post_update_\|\$strict\|sourceFor' -- src modules tests canvas_metatag.post_update.php`
  and
  `git grep -n 'post_update\|post-update\|Legacy\|updatedb\|drush updb\|its update\|[Tt]he update\|[Aa]n update\|[Uu]pgraded' -- README.md ARCHITECTURE.md config src tests`.
  Every hit must be one that design.md D3-D9 names, or one of these that
  stay: BoundaryTest.php:34 and :45 (the file stays, D3),
  `ValuesTest::testReadRenamesLegacyIds` (read time, D4),
  ValuesTest.php:1208 ("without an update"), Sources.php:142 and
  ARCHITECTURE.md:341 ("while updates run", still true),
  ARCHITECTURE.md:1338 (Canvas's own state update) and
  RegistryStrings.php:275 ("an updated date"). If a hit is not named, add it
  to design.md before going on.
- [x] 1.2 Capture the "before" state on site-4 (design D8):
  - `drush.sh updatedb:status` says no database updates are required.
  - `drush.sh php:eval` invalidates the `rendered` cache tag.
  - Fetch the seven pages of D8 anonymously and keep each head's `<title>`,
    `<meta>`, JSON-LD and non-stylesheet `<link>` lines in
    `‹scratchpad›/heads/before/‹slug›.txt`.
  - Proof: seven non-empty files, each with a `<title>` and at least one
    `application/ld+json` line.

## 2. Tests first

- [x] 2.1 Add `tests/src/Kernel/InstallTest.php` `testRemovedUpdates` (design
  D7): `update.post_update_registry`'s
  `getRemovedPostUpdates('canvas_metatag')` is exactly the eight names at
  `'1.0.0-alpha1'`, and all of them are in `keyvalue('post_update')`'s
  `existing_updates`. (A `getPendingUpdateFunctions()` check was dropped in
  review: with no update function defined, it could never fail.) It must
  fail now, because
  `canvas_metatag_removed_post_updates()` does not exist yet. Proof: the
  class run reports that one failure.
- [x] 2.2 In `modules/canvas_metatag_ai/tests/src/Kernel/PromptsTest.php`,
  replace `testSearchPromptLengthUpdate` with `testRemovedUpdates` for
  `canvas_metatag_ai_post_update_search_prompt_length` (design D7): the
  list is exactly that name at `'1.0.0-alpha1'`, and it is recorded as run.
  It asserts no prompt text. It must fail now. Proof: the class run reports
  that one failure.
- [x] 2.3 Move `ShareUpdateTest::testNotTranslatable` to
  `tests/src/Kernel/ShareRouteTest.php` unchanged, docblock included. Proof:
  `ShareRouteTest` passes with one more test.
- [x] 2.4 In `tests/src/Unit/ValuesTest.php` `testCustomStoredAsWritten`, add
  one assertion: read mode (`Values::clean(…, 'page', NULL)`) returns a
  compact hand-added text with no reserved id byte for byte (structured-data
  "Text with nothing to rename"). Proof: `ValuesTest` passes. If the new
  assertion fails, stop and report: read mode would be rewriting text.
- [x] 2.5 Add `tests/src/Unit/ModuleIdsTest.php` `testStoredReservedIds`
  (design D7): a stored value with `#identity` and `#breadcrumb` items, each
  with a reference, read as the resolver reads it and built into a graph
  with a breadcrumb trail. The module's `#identity` and `#breadcrumb` nodes
  equal those of the graph without the items, the items are output as
  `#identity-2` and `#breadcrumb-2`, and the references point at them
  (structured-data "A stored item that takes the identity's id" and "… the
  breadcrumb's id"). Proof: `ModuleIdsTest` passes, and fails when the test
  skips read mode.

## 3. Delete the updates

- [x] 3.1 `canvas_metatag.post_update.php`:
  - Delete the eight updates, the five `_canvas_metatag_post_update_*`
    helpers and every `use` line.
  - Add `canvas_metatag_removed_post_updates()` ("Implements
    hook_removed_post_updates()."). It returns the eight names, each mapped to
    `'1.0.0-alpha1'`, in the file's order.
  - Proof: `InstallTest` passes (2.1 included), and `php -l` reports no
    syntax errors.
- [x] 3.2 `modules/canvas_metatag_ai/canvas_metatag_ai.post_update.php`: the
  same, with `canvas_metatag_ai_removed_post_updates()` returning
  `['canvas_metatag_ai_post_update_search_prompt_length' => '1.0.0-alpha1']`.
  Proof: `PromptsTest` passes (2.2 included), and `ShippedConfigTest` passes
  (ai-suggestions "The shipped search prompt asks for one desktop line", "A
  new install").
- [x] 3.3 `git rm` these four files:
  - `src/Legacy.php`
  - `tests/src/Unit/LegacyTest.php`
  - `tests/src/Kernel/PostUpdateTest.php`
  - `tests/src/Kernel/ShareUpdateTest.php`

  Delete `PageTextTest::testPostUpdate` and any import it alone used.

  Proof: `PageTextTest` passes, and
  `git grep -n 'canvas_metatag_canvas_contract' -- tests` no longer lists
  PostUpdateTest.
- [x] 3.4 `src/Sources.php` and the tests of its strict mode (design D5, D7):
  - Remove `$strict` from `vocabulary()` and `sourceFor()`, with their
    docblocks and the `@throws`. Drop the positional `FALSE` at
    Sources.php:291, :502 and :656 and Resolver.php:1452.
  - `sourceFor()`'s docblock becomes "The best source of a field for a
    kind", with its ranking and "Tests build links through it." (design D5).
    Reword the comments at ComplexTemplateTest.php:181-182 and
    SourcesTest.php:488-489 the same way.
  - In `tests/src/Kernel/SourcesTest.php` `testSuggesterFailure`: delete the
    last comment, the `expectExceptionMessage()` call and the strict
    `sourceFor()` call; change `self::exactly(2)` to `self::once()`; reword
    the docblock (:179) and the comments at :184 and :193 as design D7 says.
    The memory bin stays an `UpdateBackend`.
  - Proof: `SourcesTest`, `ResolverTest`, `ComplexTemplateTest` and
    `ComposeTest` pass.
- [x] 3.5 Reword the comments of design D4: src/Values.php:342-345 and
  :2704, src/SchemaGraph.php:39-40 and
  config/schema/canvas_metatag.schema.yml:294. No code changes. Proof:
  `git diff -U0 src/Values.php src/SchemaGraph.php config/schema` shows only
  comment lines.

## 4. Docs and the process rule

- [x] 4.1 README.md:
  - Deployment: remove the five release-note bullets (proposal.md) and add
    the one sentence of design D9.
  - Structured data (:249-250): replace the `drush updatedb` parenthesis as
    design D9 says.
  - Proof: `git grep -n 'release note\|earlier version\|before composed values\|updatedb' -- README.md`
    prints nothing. A reader also finds compositions and the sharing
    fallback still described under "The three scopes" and "Sharing".
- [x] 4.2 ARCHITECTURE.md §4, §5, §7, §11 and §17, as design D9 lists,
  including "removed updates recorded on install" in the `InstallTest` row
  and the row that holds `PromptsTest`. Proof:
  `git grep -n 'post_update\|post-update\|Legacy\|PostUpdateTest\|ShareUpdateTest\|LegacyTest' -- ARCHITECTURE.md`
  prints nothing. The AutoSaveManager row of §11 names
  `getAllAutoSaveList(FALSE, FALSE)`, and the two §17 rows name the removed
  updates.
- [x] 4.3 Reword the comment at tests/e2e/site.spec.ts:208-210 as design D9
  says. No step changes. Proof: `npx tsc --noEmit` in tests/e2e passes, and
  `git grep -n 'Upgraded' -- tests/e2e` prints nothing.
- [x] 4.4 Add the rule of design D10 to `openspec/config.yaml` under
  `rules.tasks`. Proof: `openspec validate --all --strict` passes.

## 5. Verify

- [x] 5.1 Run `git grep -n 'Legacy::\|canvas_metatag_post_update_\|canvas_metatag_ai_post_update_' -- . ':!openspec'`.
  It must print only the nine keys inside the two `*_removed_post_updates()`
  functions, plus the same eight names in InstallTest.php and
  `canvas_metatag_ai_post_update_search_prompt_length` in PromptsTest.php.
  No test names core's `*_post_update_removed` requirement key.
- [x] 5.2 PHPUnit, one run at a time:
  - the Unit suite (`tests/src/Unit`), including
    `ValuesTest::testReadRenamesLegacyIds` and `testBreadcrumbIdReserved`,
    unchanged, `testCustomStoredAsWritten` with its new assertion and
    `ModuleIdsTest::testStoredReservedIds` (structured-data "An id stored before the rule", "Text with nothing to
    rename" and the two "Stored custom nodes" scenarios);
  - the classes touched: `InstallTest`, `PageTextTest`, `SourcesTest`,
    `ShareRouteTest`, `ResolverTest`, `ComplexTemplateTest`, `ComposeTest`,
    `BoundaryTest` (unchanged, design D3) and the submodule's `PromptsTest`
    and `ShippedConfigTest`;
  - then the whole Kernel suite (`tests/src/Kernel`) in the background.

  Proof: every run reports OK, with no errors or failures.
- [x] 5.3 Run phpcs with the brief's command. Proof: 0 errors.
- [x] 5.4 Measure size against the branch base:
  `git diff --shortstat ‹base› -- . ':!openspec'`. Proof: deletions minus
  insertions is at least 1,900.
- [x] 5.5 Check site-4 "after" (design D8). Check that `ddev-site-4-db` is
  running. Then:
  - `drush.sh updatedb:status` says no database updates are required.
  - `drush.sh php:eval` printing
    `count(\Drupal::service('update.post_update_registry')->getPendingUpdateFunctions())`
    gives 0.
  - Invalidate `rendered` again and capture the seven heads into
    `‹scratchpad›/heads/after/`.
  - Proof: `diff -r heads/before heads/after` prints nothing, and
    `/canvas/api/v0/auto-saves/pending` as admin is empty.
- [x] 5.6 Run `openspec validate squash-pre-release-updates --strict` and
  `openspec validate --all --strict`. Proof: both pass.

## 6. Gate

- [x] 6.1 At the gate, `openspec archive squash-pre-release-updates -y`.
  Proof:
  - archive prints no Purpose warning, and
    `openspec/specs/project-health/spec.md` has this change's Purpose (not
    "TBD - created by archiving change") and holds "Updates start at the
    first release";
  - ai-suggestions holds "The shipped search prompt asks for one desktop
    line" and no longer holds "fits one desktop line";
  - dynamic-values and site-seo no longer hold the removed requirements;
  - `openspec validate --all --strict` passes.

  The PR body says which CI jobs ran locally (PHPUnit unit and kernel,
  phpcs, the e2e type-check). It also says that a development copy that
  missed one of the removed updates must be reinstalled.
