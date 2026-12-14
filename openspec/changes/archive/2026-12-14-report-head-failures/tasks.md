# Tasks

Run PHPUnit one class at a time, with SQLite and a database file of its own.
Run long classes in the background and wait for them; never sleep. Run
Playwright one spec at a time with one worker, never next to a browser
session. site-4 runs the demo site. Every step must leave it as the demo,
with no draft and no test edit. Run Drush on it only through the task
brief's wrapper, which checks the database first. If the wrapper exits 99,
stop and report. This change touches no extension code, so `extension/dist`
is not rebuilt.

## 1. Confirm the ground

- [x] 1.1 Re-confirm every reference in design.md "Plan vs code" against the branch this lands on:
  - `grep -n "this->head()" src/Hook/CanvasMetatagHooks.php` prints four lines: `pageAttachments`, `pageAttachmentsAlter`, `entityViewAlter`, `preprocessHtml`.
  - `head()`'s `catch (\Throwable $e)` returns `NULL`.
  - `metatagsAlter()` blanks on `owns()` alone.
  - `HeadlessContentController::get()`'s catch only logs.
  - On site-4's codebase, `grep -n "metatag_attachments" web/modules/contrib/metatag/src/Hook/OutputHooks.php` shows `pageAttachments()` reusing the static that `entityViewAlter()` fills.

  If a line moved, update the references in design.md before writing code. If the behaviour differs, stop and revise the design.

## 2. Failing tests first (design D1-D8)

- [x] 2.1 `tests/src/Kernel/PerRequestKillSwitch.php` (new, final): extends core's `KillSwitch` with a `reset()` that sets `$kill` back to `FALSE`. In `SeoFixtureTrait::allowPageCaches()`, set it as the class of `page_cache_kill_switch` when that service is defined. In `PerRequestPageCache::handle()`, on a main request, call `reset()` on `\Drupal::service('page_cache_kill_switch')` when it is a `PerRequestKillSwitch`, next to the existing cache ID reset. Update both doc comments (design Risks: kernel tests send every request through one container, and core's kill switch never resets). Verify by running `CoupledHeadTest` and `HeadlessHeadTest` on today's code: they pass unchanged.
- [x] 2.2 `tests/modules/canvas_metatag_head_test/src/Hook/HeadHooks.php`: the state `canvas_metatag_head_test` takes `throw`, an `entity_type:id` key such as `canvas_page:1`. When `$context['entity']` matches it, `headAlter()` stores the current request's path in the state `canvas_metatag_head_test_path` and throws `\RuntimeException('Head test failure.')`. Update the class's doc comment. Verify by reading it. The tests below use it.
- [x] 2.3 `tests/src/Kernel/CoupledHeadTest.php`: move the failure tail of `testPage()` (the timezone override and its asserts) into a new `testFailureIsLoudAndUncached()`. With both page caches on, `system.performance:cache.page.max_age` 3600 and the timezone forced to `Nowhere/Land`:
  - two anonymous GETs of `/pricing` both give `X-Drupal-Cache: UNCACHEABLE (response policy)` (this core's word for a page cache miss it did not store), `X-Drupal-Dynamic-Cache: UNCACHEABLE (poor cacheability)` and `Cache-Control: must-revalidate, no-cache, private`;
  - each request logs exactly one `canvas_metatag` record;
  - the head is core's title only.

  Then unset the override without invalidating any tag:
  - the next GET carries `og:title` and exactly one `rel="canonical"`;
  - the GET after it is `X-Drupal-Cache: HIT` with `Cache-Control` naming `max-age=3600`.

  Run the same sequence for a template-rendered node, which proves D4: one canonical after recovery. After the first failing GET, also assert that `\Drupal::service(HeadFailures::class)->requirements()` holds `canvas_metatag_head_failures`. Run the class: the new test fails on today's code (the second GET is a HIT, and the log has more than one record per request).
- [x] 2.4 `tests/src/Kernel/MetatagCoexistenceTest.php`, a new `testResolverFailureKeepsMetatag()` (enable `canvas_metatag_head_test`):
  - Metatag's global defaults set a description, "From the Metatag module" (the class's constant), and so do both pages' own Metatag values: Canvas gives a page's Metatag values its own description, which would otherwise win. The head test switch makes "Pricing" throw, and a second page, "About", builds.
  - `/pricing` carries `<meta name="description" content="From the Metatag module"`. `/about` carries the module's description and none of Metatag's tags.
  - Clear the switch, with no cache cleared: `/pricing` carries the module's head and no "From the Metatag module".
  - Also request `/pricing` with the entity build already in the render cache from a successful request (D4's edge). The page is uncached, and nothing throws.
  - Re-entry (design D3): give a Metatag default for a tag that passes into the module's head (`Resolver::metatagMayPass()`, such as `abstract`) a token that reads Metatag's values of the same page: `[canvas_page:metatags:description]`, Metatag's token of the page's `metatags` field, which the test checks is in the token tree. `/about` then renders with the module's head, without Metatag's description, and logs nothing. Without the pending guard in `metatagsAlter()` the token expands itself until PHP's stack runs out, which Metatag's layer logs (checked once by removing the guard; design D3).

  Run the class: the test fails on today's code, because Metatag is blanked on "Pricing".
- [x] 2.5 `tests/src/Kernel/HeadlessHeadTest.php`, a new `testFailureIsNotCached()`, with the page cache on and `cache.page.max_age` 3600:
  - Force the timezone failure. Two content API requests for `/pricing` both give `X-Drupal-Dynamic-Cache: UNCACHEABLE (poor cacheability)` and `Cache-Control: must-revalidate, no-cache, private`, and both carry `X-Drupal-Cache: UNCACHEABLE (request policy)` (Canvas keeps the content API out of the internal page cache: design "Plan vs code" item 7). Each has `head` equal to `['title' => 'Pricing']`, and each logs exactly one error.
  - Unset the override, with no cache cleared: the next response carries the module's head, and the one after it is a dynamic page cache HIT with `Cache-Control` naming `max-age=3600`.
  - After the failing requests, with the override unset, `HeadFailures::requirements()` holds the "SEO for pages" row with the value "Missing on 1 page" and a description naming "Pricing".
  - With the head test switch on "Pricing" (`canvas_metatag_head_test`, in the class's modules), a content API request for `/pricing` stores `/pricing`, not `/canvas/content-api`, as the path it saw. This pins design D5's premise that the request the decorator handles carries the page's path. With `HeadFailuresTest`'s `NULL`-entity case it proves head-output "A failure before the page is known" in two parts (design, Review decisions).
  - A new `testFailureWithMetatag()`: Metatag installed with a global `og_title`, the head test switch on "Pricing". One content API request gives `head` equal to `['title' => 'Pricing']` and logs exactly one error (design D3: the coupled adapter leaves content API requests to the decorator).

  Keep `testPublishedPage()`'s byte-identity assertions as they are. Run the class: the new test fails on today's code.
- [x] 2.6 `tests/src/Kernel/HeadFailuresTest.php` (new), `testStatusRow()`, driving `HeadFailures` directly with a clock the test sets (a `TimeInterface` registered as `datetime.time` in `register()`):
  - No record gives no `canvas_metatag_head_failures` row.
  - One `record()` for "Pricing" gives an Error titled "SEO for pages" with the value "Missing on 1 page". Its description is the exact sentence of design D7, naming "Pricing", and does not contain the exception's message.
  - "About" makes it "Missing on 2 pages", with "About" named as the latest.
  - "Pricing" again 20 seconds later leaves the stored entry unchanged (compare the raw key-value value). 61 seconds later, it updates `last`.
  - A `record()` with a `NULL` entity, while a request for `/menu` is pushed onto the request stack, names "/menu". A path of 300 characters is cut to 255.
  - 100 distinct pages, recorded with a `NULL` entity and 100 distinct request paths pushed onto the request stack (no entities created), give "Missing on 100 or more pages". The description is still the exact sentence of D7.
  - `\Drupal::moduleHandler()->invokeAll('rebuild')` removes the row, and "Pricing" recorded again brings it back as "Missing on 1 page". (`drupal_flush_all_caches()` would rebuild the container under the test.)
  - A record, then the clock moved 7 days and one second ahead, gives no row.
  - A `HeadFailures` built with a key-value factory whose store throws: `record()` returns without throwing, the kill switch is triggered, and both the head's error and the storage error are logged (design D5: `record()` throws nothing of its own).

  Run the class: it fails until task 3.1 exists.

## 3. Build (design D1-D8)

- [x] 3.1 `src/HeadFailures.php` (final, `@internal`), registered in `canvas_metatag.services.yml` as `Drupal\canvas_metatag\HeadFailures: {}` (autowired):
  - `record(\Throwable $e, ?EntityInterface $entity)` triggers `page_cache_kill_switch`, logs with `Error::logException()` on `canvas_metatag`, and updates the entry under the D5 write rule inside its own `try`/`catch`, which logs and returns. It throws nothing of its own;
  - `requirements()` returns the D7 row or `[]`;
  - `clear()`.

  Verify with `HeadFailuresTest` (task 2.6) passing.
- [x] 3.2 `src/Hook/CanvasMetatagHooks.php`:
  - The constructor takes `HeadFailures` as an `#[AutowireServiceClosure]`, next to `Vocabulary` and `ShareHooks` (design D7).
  - `head()` keeps its outcome per request, with "pending" while it resolves (D2), and calls `record()` on its first failure, with the route entity. A private `failed()` answers for this request.
  - `pageAttachments()`: on `failed()`, merge max-age 0 into the attachments (D1). Keep the content template list tag on a node.
  - `entityViewAlter()`: for the route entity on `failed()`, merge max-age 0 into the build's `#cache` (D4).
  - `metatagsAlter()`: for the route entity, blank only when `head()` returns a head; while it is pending, and for every other entity, `owns()` as today (D3). The route entity is a new private `routeEntity()`, which `head()` also uses. It gives none when the current request's `_controller` is `CanvasContentController::get` (a content API request, D3).
  - `runtimeRequirements()`: `$requirements += ($this->headFailures)()->requirements();`.
  - A new `#[Hook('rebuild')]` method calls `clear()` (D6).

  Update the doc comments of `head()` and `metatagsAlter()`. From this step until 3.4, site-4's compiled container is stale and its pages fail; nothing else requests it. Verify that tasks 2.3 and 2.4 pass.
- [x] 3.3 `src/Controller/HeadlessContentController.php`: inject `HeadFailures`. The catch calls `record()` with the entity when one is known, else `NULL`. It then merges max-age 0 into the response's cacheability and returns it (D8). The comment in the catch says the response is not cached. Verify that task 2.5 passes.
- [x] 3.4 Rebuild site-4's container once: `drush.sh cr` through the task brief's wrapper. If it exits 99, stop and report. The rebuild also runs the new `rebuild` hook, which clears an entry that does not exist yet. Verify that `curl -s -o /dev/null -w '%{http_code}'` of the demo home page, `/page/2`, prints 200 and the body carries `og:title`.

## 4. Docs

- [x] 4.1 ARCHITECTURE.md:
  - §8: the last paragraph says the failure is logged once per request, the page is not cached (max-age 0 and the kill switch), Metatag stays on that page, and the status report row counts it.
  - §10: the bullet "If `owns()` throws there, Metatag stays the fallback" also covers the route head that failed, asked through `head()`, independent of hook order.
  - §12: the pseudo-code's `catch Throwable` line becomes "record (log, kill switch, count), max-age 0, return Canvas's response body untouched".
  - §10: a content API request has no coupled route entity, so ownership alone decides there (D3).
  - §11: the `ContentTemplate::loadForEntity` row's failures are caught, logged, not cached and counted.
  - §13: a row "a head that failed to build | max-age 0 on the attachments, the entity build or the response, and the page cache kill switch | `CanvasMetatagHooks::pageAttachments()`, `entityViewAlter()`, `HeadlessContentController`; the kill switch in `HeadFailures::record()`".
  - §17: the test table names the four new tests and `PerRequestKillSwitch`.
  - §19: a line for `src/HeadFailures.php`.

  Verify by reading each against the code.
- [x] 4.2 README.md, the paragraph "If building the head fails": the page is served with core's head and Metatag's, it is not cached while it fails, and the status report shows "SEO for pages" until a cache rebuild or a week without a failure. The headless section says that a failed content API response keeps Canvas's own head, is not cached and counts under "SEO for pages". Verify by reading it against D3, D6, D7 and D8. Run cspell if it flags new words.

## 5. Verify

- [x] 5.1 PHPUnit, one class at a time: `CoupledHeadTest`, `MetatagCoexistenceTest`, `HeadlessHeadTest`, `HeadFailuresTest`, `StatusReportTest`, `HeadAlterTest`, `IdentityLinkTest` (it uses the changed page cache helpers) and `InstallTest`. Each passes. Then run the whole `tests/src/Kernel` directory once, in the background, because `head()` now serves every coupled head test. It passes with no new skips.

  Status: the eight classes pass, each on its own (the PHP notice about the invalid timezone in `CoupledHeadTest` and `HeadlessHeadTest` comes from the failure those tests force). Every other class of `tests/src/Kernel` passes too, run one class at a time, and so does `ShareRouteFunctionalTest`. The one incomplete test, in `SourcesTest`, is the existing pin that Canvas no longer offers; this change adds no skip.
- [x] 5.2 The task brief's phpcs command reports 0 errors. `openspec validate report-head-failures --strict` and `openspec validate --all --strict` pass.
- [x] 5.3 Playwright `coupled` project, `page.spec.ts`, through `pw.sh`, as a regression check of the success path. It passes.
- [x] 5.4 Curl check on site-4 (design Risks):
  - Record the baseline: `curl -sD -` of the demo home page, `/page/2`, twice. The second is `X-Drupal-Cache: HIT`, and the body has `og:title`.
  - Invalidate only the page's tag through the wrapper (`cache:tag canvas_page:2`), before the override, so Drush does not run with the invalid timezone. Nothing requests `/page/2` until the curls below.
  - Note the mode of site-4's `web/sites/default/settings.php` (`stat -f %Lp`), back it up, make it writable if it is not, and append `$config['system.date']['timezone']['default'] = 'Nowhere/Land';`.
  - Two curls: both `X-Drupal-Cache: UNCACHEABLE (response policy)` and `X-Drupal-Dynamic-Cache: UNCACHEABLE (poor cacheability)`, no `og:title`, and the core `<title>`.
- [x] 5.5 Status report check on site-4, as admin, while the override is still in place. Log in with curl and a cookie jar through a one-time login link from the wrapper (`uli`), taken before the override goes in. `/admin/reports/status` shows "SEO for pages" under "Errors found", with "Missing on 1 page" and a description naming the home page. This run had no browser, so no screenshot was taken; one for the PR is taken with the browser, with the same override steps.
- [x] 5.6 Restore the backed-up `settings.php` and its noted mode. Confirm with `cmp` that it is byte for byte the same, and with `stat` that the mode matches. Then, with no cache cleared:
  - the next curl of `/page/2` carries `og:title` and one canonical;
  - the curl after it is a HIT;
  - its `<head>` matches the baseline's from 5.4.

  Remove the test entry through the wrapper (`php:eval` deleting `canvas_metatag` / `head_failures` from `keyvalue.expirable`), and confirm the status report no longer shows the row. Check that `/canvas/api/v0/auto-saves/pending` is empty as admin. Delete the cookie jar, the login link and the backup.
