# Proposal

## Why

When the module cannot build the head of a page it owns, the page loses its
whole SEO head without anyone noticing, and that page stays cached. This is
the realistic failure after a Canvas update: nothing crashes, so nothing
tells anyone. The review ranked it fourth of its top ten (REPORT item 4,
finding `silent-head-loss-cached`), and it is why Canvas coupling is rated
high (finding `canvas-internals-coupling`). In the code today:

- `CanvasMetatagHooks::head()` catches any `Throwable` from `owns()` or
  `resolve()`, logs it and returns `NULL`
  (`src/Hook/CanvasMetatagHooks.php:550-576`, catch at `:572-575`). Nothing
  remembers that it failed. Up to four hooks call `head()` in one request
  (`pageAttachments`, `pageAttachmentsAlter`, `entityViewAlter`,
  `preprocessHtml`), so a failing request resolves and logs up to four times.
- `pageAttachments()` treats `NULL` as "not ours" (`:164-175`). It adds no
  cacheability on a Canvas page and only the content template list tag on a
  node. So the page cache and the dynamic page cache keep the head-less copy
  until some entity or config tag happens to be invalidated.
- `entityViewAlter()` (`:231-242`) leaves core's canonical and shortlink in
  the render-cached entity build when the head fails. Once the head works
  again, a render cache hit puts core's canonical next to the module's.
- `metatagsAlter()` (`:264-280`) blanks every Metatag tag whenever `owns()`
  succeeds, so the page gets neither the module's tags nor Metatag's. The
  head-output spec already promises the opposite ("serve the page with
  core's head (and the Metatag module's, when installed)").
- The headless decorator's catch (`src/Controller/HeadlessContentController.php:117-121`)
  logs and returns Canvas's response, which both page caches then store.
- `runtimeRequirements()` (`:426-464`) reports the vocabulary, the headless
  decorator, share images and public addresses. It never reports a head
  that failed.

The owner settled the caching question in the review's decision 15: never
cache a page while its head fails (max-age 0 plus the page cache kill
switch). This change is a 1.0 blocker and lands in alpha1.

## What changes

- **A failing page is never cached.** On a failure the coupled adapter
  gives the page's attachments max-age 0. It gives the same to the owned
  entity's build, so the render cache does not keep core's links either.
  It also triggers core's page cache kill switch, which keeps the page cache
  and the dynamic page cache from storing the page and makes core send it as
  not cacheable to browsers and proxies. The headless adapter does the same
  for its response. The first request after the cause goes away carries the
  module's head again, with no cache clear.
- **One attempt and one log line per request.** `head()` remembers its
  outcome for the request (head, not ours, or failed), so the hooks that
  ask again neither resolve again nor log again. Recording a failure throws
  nothing of its own, so it cannot break the page it protects.
- **Metatag stays the fallback on the failing page.** `metatagsAlter()`
  silences Metatag for the entity the coupled route shows only when that
  route's head was built. It asks `head()` for it, so the answer does not
  depend on which hook runs first. Elsewhere (Metatag's computed field,
  tokens, revision routes, the headless head builder) ownership alone
  decides, as today.
- **The status report says so.** A new error row, "SEO for pages", shows
  while heads fail: how many pages (up to 100), since when, and the latest
  page and time. It says that those pages are served without the module's
  tags and are not cached, and where the error is logged. A cache rebuild
  clears the row, and so does a week with no new failure. A small service,
  `HeadFailures`, does the logging, the kill switch and the counting for
  both adapters. It writes storage at most once a minute, plus once for each
  page not yet counted.
- **Specs:** head-output modifies "A failure costs the head, never the page",
  and adds "The Metatag module is the fallback where the head fails", "The
  status report says when page heads could not be built" and "The head
  failure report clears itself". headless-head modifies "A failure keeps
  Canvas's head".
- **Docs:** ARCHITECTURE §8 (the failure paragraph), §10 (the fallback),
  §12 (the decorator's catch), §13 (cacheability), §17 and §19. README, the
  failure paragraph.

## Out of scope

- The editor beacon (a POST from the dialog reporting a broken host
  contract). It is deferred past 1.0. The weekly Canvas-dev Playwright run
  (watch-canvas-contracts) is the early warning for the JavaScript side.
- Retries, email or other alerts.
- Restoring the Metatag module's tags in a headless response whose head
  failed. Canvas builds its head, with Metatag's tags already silenced,
  before the module's adapter runs (design D3).
- Failures outside the visitor's head: the dialog's `GET /state`, share
  image routes and the AI submodule keep their own error handling.
- Clearing the row when a page builds again (design D6).
- Moving the headless adapter to an event subscriber.
  close-known-limitations (alpha2) does that, and it calls the same
  `HeadFailures::record()`.
- The `canvasMetatag` member of the headless response
  (mark-the-headless-contract). A failed response carries none. That change
  says so in its own requirement.
- No v1 non-goal is reopened.

## Impact

- **Capabilities:** head-output (one modified requirement, three added) and
  headless-head (one modified).
- **New file:** `src/HeadFailures.php`, registered in
  `canvas_metatag.services.yml`.
- **Code:** `src/Hook/CanvasMetatagHooks.php` (`head()`, `pageAttachments()`,
  `entityViewAlter()`, `metatagsAlter()`, `runtimeRequirements()`, a new
  `rebuild` hook), `src/Controller/HeadlessContentController.php` (its catch
  and constructor).
- **Tests:** `tests/src/Kernel/PerRequestKillSwitch.php` (new, a kill
  switch that resets for each request, set by `SeoFixtureTrait::allowPageCaches()`
  and reset by `PerRequestPageCache`), `tests/src/Kernel/CoupledHeadTest.php`
  (`testFailureIsLoudAndUncached`, which takes over the failure tail of
  `testPage`), `MetatagCoexistenceTest.php` (`testResolverFailureKeepsMetatag`),
  `HeadlessHeadTest.php` (`testFailureIsNotCached`), `HeadFailuresTest.php`
  (new, `testStatusRow`: its own class, because `StatusReportTest` skips
  whole when canvas_headless is missing and this row covers coupled pages
  too, as package-for-drupal-org's `DialogBuildTest` does for its row), and
  the test module
  `tests/modules/canvas_metatag_head_test` (a switch that makes one page's
  head throw).
- **Docs:** ARCHITECTURE.md, README.md.
- **Extension:** none. The dialog and `extension/dist` do not change.
- **Canvas internals:** none added. The kill switch, expirable key-value
  storage and `hook_rebuild` are core APIs.
- **Existing installs:** a cache rebuild (`drush updb` or `drush cr`) picks
  up the new service and constructor arguments. No update hook is needed,
  because nothing is stored until a head fails.
- **Storage:** one expirable key-value entry (collection `canvas_metatag`,
  key `head_failures`). It exists only after a failure and expires 7 days
  after the last one. No config, schema or update hook.
- **Performance:** none while heads build. While a head fails, every request
  for that page is built in full. That is the point of the change, and the
  row tells the administrator.
- **Order:** alpha1, step 2. It has no dependencies. mark-the-headless-contract
  rebases onto it: both edit `HeadlessContentController`, but on different
  lines.
