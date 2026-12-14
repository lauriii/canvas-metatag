# Design

## Context

proposal.md lists the code as it stands. The review's plan (PLAN §5 change 2)
is the starting point. Its decision 15 is settled: a page whose head failed
is never cached. Every file and line below was checked against the worktree
before this was written. Where the plan's reading of the code was wrong,
the decision follows the code and says so in **Plan vs code**.

The aim is the least code that is still right. That means a small service
with one public write method, a few lines in each adapter, one status row
and one hook. Cacheability, escaping and the "the page never breaks" rule
are not loosened anywhere.

## Plan vs code

1. **Metatag's order.** The plan says the fallback "relies on metatag's
   page_attachments running after this module's", with a test to pin that
   order. That is not where Metatag decides. On a coupled route, Metatag's
   `entity_view_alter` (`metatag/src/Hook/OutputHooks.php:124-140`, through
   `_metatag_remove_duplicate_entity_tags()` in `metatag.module`) computes
   the route's tags with `metatag_get_tags_from_route()`. That calls
   `hook_metatags_alter` and keeps the result in
   `drupal_static('metatag_attachments')`. Its `page_attachments`
   (`OutputHooks.php:66-80`) only reuses that result. So the decision is made
   during the main content render, before any `page_attachments`
   implementation runs. In the headless path, Canvas's head builder invokes
   the alter (`canvas_headless/src/CanvasContentHeadBuilder.php:54-55`)
   inside the inner controller, before the decorator resolves anything. Hook
   order cannot give the fallback. D3 makes it independent of order.
2. **Where the per-request memo lives.** The plan puts it in
   `HeadFailures`. The repetition is in `CanvasMetatagHooks::head()`, which
   four hooks call (`pageAttachments` `:164`, `pageAttachmentsAlter` `:215`,
   `entityViewAlter` `:235`, `preprocessHtml` `:252`). The headless decorator
   runs once per request. So the memo goes in `head()` (D2), and
   `HeadFailures` keeps no per-request state.
3. **The render cache.** The plan does not mention `entityViewAlter()`
   (`:231-242`). It removes core's canonical and shortlink from the
   render-cached entity build only when `head()` succeeds. Without D4, a
   failure leaves those links in the render cache, and after recovery the
   page carries two canonicals until the entity is saved.
4. **"Count".** The plan's row shows a count, but its summary is written at
   most once a minute. A count of requests would then be wrong, and it would
   say little anyway. The row counts distinct pages instead (D5).
5. **Line numbers.** `head()` is `:550-576` (REPORT says `:557-576`).
   `pageAttachments()` starts at `:162`, with the early return at `:164-175`.
   `metatagsAlter()` is `:264-280`, as the plan says. `runtimeRequirements()`
   is `:426-464`. The
   decorator's catch is `HeadlessContentController.php:117-121`. The plan's
   key `canvas_metatag:head_failures` becomes collection `canvas_metatag`,
   key `head_failures`, which is how the key-value API names things.
6. **The row's test class.** The plan names
   `StatusReportTest::testHeadFailures`. `StatusReportTest::setUp()` skips
   the whole class when canvas_headless or one of its dependencies is
   missing, and this row covers coupled pages too. The test is its own
   class, `HeadFailuresTest::testStatusRow`, as package-for-drupal-org does
   for its "SEO dialog" row (`DialogBuildTest`).
7. **The content API and the internal page cache.** Canvas keeps every
   content API response out of the internal page cache: its service
   provider (`canvas_headless/src/CanvasHeadlessServiceProvider.php`) adds
   `DisallowCanvasContentApiRequests` to the page cache middleware's own
   request policy, and leaves the shared one, so `Cache-Control` stays
   public. So every headless response carries `X-Drupal-Cache:
   UNCACHEABLE (request policy)`, and "a page cache hit" cannot hold for
   it. The caches that would keep a failed headless response are the
   dynamic page cache and, through `Cache-Control`, browsers and proxies. The headless-head delta and task
   2.5 say so; D1 holds as written.

## Decisions

### D1. Keeping a failing page out of every cache: max-age 0 and the kill switch

On a failure the adapter does both of these:

- It merges max-age 0 into what it contributes: the page attachments, and
  the owned entity's build (D4) for the coupled head; the response's
  cacheability for the headless one.
- It triggers `page_cache_kill_switch`. `HeadFailures::record()` does this,
  so neither adapter can forget it.

Both are needed:

- Core's page cache ignores max-age. Only a response policy stops it, and
  the kill switch is that policy.
- The kill switch is also a `dynamic_page_cache_response_policy` and part of
  `page_cache_response_policy`. `FinishResponseSubscriber`
  (`core/lib/Drupal/Core/EventSubscriber/FinishResponseSubscriber.php:160-175`)
  reads the latter and then sends `Cache-Control: must-revalidate, no-cache,
  private`. That is what keeps a CDN or reverse proxy from storing the page.
  A response's max-age never reaches `Cache-Control`, which comes from
  `system.performance`.
- Max-age 0 is the honest cacheability of what was built. It is what stops
  the render cache of the entity build (D4) and any other cache that wraps
  the response. With it, the dynamic page cache reports `UNCACHEABLE (poor
  cacheability)`.

Rejected:

- **max-age 0 alone.** The page cache stores the page anyway, and proxies
  are told it is cacheable.
- **The kill switch alone.** The entity's render cache keeps core's links
  (D4), and the response claims a cacheability it does not have.
- **A short max-age (60 s).** Decision 15 says never. The page cache would
  ignore it anyway.

### D2. One attempt per request: `head()` remembers its outcome

`head()` keeps its outcome for the current request: the head, "not ours" or
"failed". It is tied to the request object, as `Resolver::resolve()` ties
its kept results to it (`src/Resolver.php:946-952`). A failure is recorded once, at the
first attempt, so a failing request resolves once and logs once. The
`NULL` the hooks see stays "no head of ours". A second private method,
`failed()`, answers "did this request's head fail", for `pageAttachments()`
and `entityViewAlter()`. This also keeps a request consistent: a transient
error can no longer yield attachments from one attempt and a title from
another.

Before it resolves, `head()` stores the outcome "pending". A call that
re-enters `head()` while it resolves gets `NULL` and does not resolve again
(D3 says how that can happen). `failed()` is false while pending. The outcome
is replaced by the head, "not ours" or "failed" when the first call returns
or throws.

Rejected:

- **The memo in `HeadFailures`** (the plan). Only `head()` repeats. A
  service-level memo would need the entity as its key and a reset between
  requests, for no second caller.
- **Memoising failures in `Resolver`.** The dialog's `GET /state` uses the
  same resolver and should answer each call afresh. Failure handling
  belongs to the adapters that serve visitors.

### D3. Metatag's fallback: `metatagsAlter()` asks for the route's head

For an entity that is the coupled route's own entity (same entity type, id
and language as the `entity.canvas_page.canonical` or
`entity.node.canonical` parameter), `metatagsAlter()` silences Metatag only
when `head()` returns a head. A failed or unowned head leaves Metatag's tags
as they are. For every other entity it keeps asking `owns()`, as today, and
a throwing `owns()` still leaves Metatag alone.

A content API request is not a coupled route. Canvas's middleware routes it
to the page's own canonical route, and `CanvasContentRouteEnhancer` swaps
that route's `_controller` for canvas_headless's content controller. So
`routeEntity()`, which `head()`, `entityViewAlter()` and `metatagsAlter()`
share, gives no entity when the current request's `_controller` is
`CanvasContentController::get`. There the alter asks `owns()`, as it did
before this change, and the decorator alone builds, records and logs the
head. Without that check the alter would build the coupled head inside
Canvas's head builder: a second error for one failure, Metatag's tags in the
failed headless response, and a published head resolved during every draft
preview. `HeadlessHeadTest::testFailureWithMetatag` pins it.

The route head would be resolved in that request anyway, and the result is
kept (D2 and the resolver's own memo), so this costs nothing extra. It does
not depend on hook order (Plan vs code, item 1). Resolving during the main
content render is not new: `entityViewAlter()` already calls `head()` there.

While the route head is pending (D2), `metatagsAlter()` asks `owns()` for
the route entity, as it does today. That is the re-entrant case.
`Resolver::metatagTags()` does not invoke `hook_metatags_alter` itself, but
it runs Metatag's token replacement. A Metatag default whose token reads
Metatag's own values of the page invokes the alter for the same route
entity while `head()` is still resolving: `[node:metatag:*]` through the
computed field (`MetatagEntityFieldItemList.php:54-59`), or
`[canvas_page:metatags:description]` through Metatag's token of its field
(`TokenHooks::tokens()`, type `metatag`). Without the pending outcome, that
alter would not see the page as owned, Metatag's values would not be
blanked, and the token would expand itself until PHP's stack runs out
(Metatag's layer then logs "Maximum call stack size ... reached" and is
left out). `MetatagCoexistenceTest::testResolverFailureKeepsMetatag` uses
the `metatags` token; removing the guard makes it fail that way.

Rejected:

- **Rely on hook order** (the plan). Metatag decides in `entity_view_alter`,
  before `page_attachments`.
- **Resolve the head in every `metatags_alter` call.** Metatag's computed
  field (`MetatagEntityFieldItemList.php:40-62`) invokes the alter for every
  entity that JSON:API or REST normalizes. A collection of 50 owned nodes
  would build 50 heads where today it checks ownership 50 times.
- **Restore Metatag in the headless response.** Canvas's head builder has
  already run the alter, with Metatag silenced, when the decorator learns
  that the head failed. Getting Metatag's tags back would need a second call
  into `CanvasContentHeadBuilder`, a new Canvas internal, or a head attempt
  inside the alter on content API routes, which means detecting those routes
  through more Canvas internals. The headless failure keeps Canvas's own
  head (headless-head "A failure keeps Canvas's head"). It is not cached,
  and it is counted.

### D4. The entity's render cache: `entityViewAlter()` marks the build uncacheable

When the build belongs to the route entity and `failed()` is true,
`entityViewAlter()` merges max-age 0 into `$build['#cache']`. Core's canonical
and shortlink stay in that build, which is correct while the module gives no
head, and they are never stored. The first request after recovery renders the
build again and removes them, so the page carries one canonical.

Rejected:

- **Removing core's links even on failure.** The page would have no
  canonical at all.
- **Invalidating the entity's tags on recovery.** That needs a record of
  which pages failed and a hook that notices recovery. D1 and D4 make
  invalidation unnecessary.

Remaining edge: when the entity build is a render cache hit from before the
failure, and the failure then happens only in `pageAttachments()`, the cached
build has core's links already removed. That page then has neither core's
canonical nor the module's, though Metatag's applies when it is installed.
It is uncached, and it is right again on the first request after recovery.
Accepted.

### D5. What is recorded: `HeadFailures`, expirable key-value, distinct pages

`src/HeadFailures.php` (final, autowired) has three public methods:

- `record(\Throwable $e, ?EntityInterface $entity): void` triggers the
  kill switch, then logs the exception with `Error::logException()` on the
  `canvas_metatag` channel, then updates the summary. It throws nothing of
  its own: it runs inside the adapters' catch blocks, and an exception from
  it would break the page. A logger that throws is not caught, as nowhere
  else in Drupal. The label and the storage update are wrapped in their own
  `try`/`catch`, which logs what it caught and returns. Those are the steps
  that can fail for the same reason the head did, or because storage is
  down. The kill switch and the first log line come first, so a page whose
  count fails is still uncached and logged.
- `$entity` is `NULL` when the failure came before an entity was known (the
  headless decorator's early checks). The page is then the current request's
  path, cut to 255 characters. On the content API, the current request is
  the one Canvas's middleware (`CanvasContentApiRequest`) rewrote to the
  requested page, with `Request::duplicate()` and that page's
  `REQUEST_URI`. Its path is therefore the page's, such as `/pricing`, and
  not `/canvas/content-api`. Should Canvas stop rewriting the request, the
  row would name `/canvas/content-api`. The count would then be too low, but
  the row would still show.
- `requirements(): array` returns the status row or `[]`, in the same shape
  as `ShareHooks::requirements()`, which `runtimeRequirements()` merges in
  with `+=`.
- `clear()` deletes the entry (D6).

The summary is `keyvalue.expirable`, collection `canvas_metatag`, key
`head_failures`:

```
{since: int, last: int, written: int, page: string, pages: list<string>}
```

`page` is the latest page's label (or the path). `pages` holds
`entity_type:id:langcode` keys (or the path), capped at 100. Each
translation counts as a page: one page that fails in two languages shows as
"Missing on 2 pages". They are separate pages to visitors and search
engines, and a translation can fail on its own data.
`record()` reads the entry once. It writes it back, with a 7-day expiry,
only when this page is not in `pages` yet (and the cap is not reached) or
when `written` is over 60 seconds old. So storage is written at most once a
minute, plus once for each new page: on a site where every page fails, 100
writes and then one a minute. `last` and `page` are therefore right to the
minute. Concurrent requests may overwrite each other's update. That loses at
most a page from the count, which is acceptable for a diagnostic and not
worth a lock.

Rejected:

- **State.** Its values are cached together in `cache.bootstrap`, so each
  write invalidates that cache for every request. It never expires.
- **A cache bin.** A cache rebuild would clear it for free, but Redis or
  Memcache may evict it under memory pressure. Then the report would vanish
  while pages still fail.
- **Counting requests.** It is wrong under the throttle, and "3 pages" tells
  an administrator more than "412 requests": one page with bad data, or
  every page after an update.
- **Logging only.** That is today's behaviour, and it is the finding.

### D6. When the row goes away: a cache rebuild, or 7 days without a failure

A new `#[Hook('rebuild')]` in `CanvasMetatagHooks` calls `clear()`. The key
also expires 7 days after the last write. A successful head does not clear
the row.

This works because of D1. A page that still fails is never cached, so the
first visit after a rebuild records it again and the row comes back. A
rebuild is also what usually follows the fix (a deploy, a module update).

Rejected:

- **Clear on the next successful head.** It would need a storage read on
  every head build, on every owned page's cache miss, to learn whether
  something needs clearing.
- **A "dismiss" control.** It needs a form, a route and access. The rebuild
  already exists.

### D7. The row's words and severity

- Key: `canvas_metatag_head_failures`.
- Title: "SEO for pages", next to the existing "SEO for headless content",
  "SEO public addresses" and "SEO share images".
- Severity: Error.
- Value, plural-aware: "Missing on 1 page", "Missing on @count pages", and
  at the cap "Missing on 100 or more pages".
- Description, with times in the site's short date format: "Since @since,
  the search and sharing tags of these pages could not be built, most
  recently on "@page" at @last. Those pages are served without this
  module's tags and are not cached until their tags build again. The error
  is logged under canvas_metatag. A cache rebuild clears this message; a
  page that still fails brings it back on its next visit."

The description leaves the count to the value, which sits next to it. So it
has one form for 1 page, for many and at the cap, and needs no plural of
its own. It does not mention Metatag. Metatag stays on a coupled page that
fails, but not in a headless response (D3), and the sentence has to be true
for both.

`DateFormatterInterface` is injected for the two times.

`CanvasMetatagHooks` gets `HeadFailures` through
`#[AutowireServiceClosure]`, like `Vocabulary` and `ShareHooks`. The class
is built for every page, and `HeadFailures` is needed only on a failure, the
status report or a rebuild. `HeadlessContentController` takes it directly:
it is built only for content API requests.

Rejected:

- **Warning.** A page served without its head is exactly what the module
  exists to prevent, and it costs caching too.
- **"SEO head"** (the plan's title). It is accurate, but it is jargon on a
  page that site builders read.
- **Showing the exception's message.** It may hold SQL or paths. The log
  has it, behind its own permission.

### D8. Headless: anything that throws in the decorator counts

The decorator's catch calls `HeadFailures::record()` with the entity when it
is known, else `NULL` (the request path then names the page, D5). It then
merges max-age 0 into the
response's cacheability and returns Canvas's body unchanged. That includes
failures before ownership was decided, such as `CanvasContentRoute::resolve()`
after a Canvas change. That case is the one most worth reporting.

Rejected:

- **Counting only after `owns()` succeeded.** A Canvas change that breaks
  the decorator's early steps would then be silent again, which is the
  finding.

The cost is that while such a failure lasts, content API responses for
content the module does not own are uncached too, and counted. The row does
not say so: its words stay short, and the log names the cause.

Draft previews (a request with a preview token) count too. A draft is
always that page, so it adds no page that the published version would not
add, and a failing draft usually means the published page fails after the
next publish. Such responses are never cached anyway.

## Risks / Trade-offs

- **A lasting failure makes every affected page uncached.** That can be
  every owned page after an incompatible Canvas update. It is the price of
  decision 15. The Error row, and the log line on every request, keep it
  from lasting unnoticed.
- **A failing `owns()` affects more than owned pages.** `head()` records
  when `owns()` itself throws, before it is known whether the page is
  owned. After a Canvas change that breaks `owns()`, every canonical node
  and Canvas page is uncached and counted, including node types the module
  would not own. The same holds for headless failures before ownership
  (D8). This is the failure most worth seeing, and the Error row is what
  makes it visible.
- **Headless keeps no Metatag fallback** (D3). Such a response carries
  Canvas's own head, which for owned content is the title only. It is
  uncached and counted.
- **A render-cached build from before the failure** has no canonical while
  the failure lasts (D4). It is uncached and corrects itself.
- **The key-value entry outlives an uninstall** by up to 7 days. Expiry and
  cron's garbage collection remove it. No uninstall hook is added for it.
- **Concurrent writes may undercount** pages (D5). Accepted for a
  diagnostic.
- **The status report check needs a temporary failure on site-4.** The tasks
  use a `system.date` timezone override in site-4's `settings.php`, as the
  kernel tests do. PHP warns about the invalid timezone while it is set, so
  the page's cache tag is invalidated through Drush before the override goes
  in. The file is backed up with its mode and restored byte for byte, and
  the test entry in key-value is removed afterwards.
- **Kernel tests send every request through one container.** Core's kill
  switch never resets once triggered, so after the first failing request
  both page caches would refuse every later request in the test, and the
  recovery assertions ("the next request is a hit") would fail on a correct
  implementation. The tests use `PerRequestKillSwitch`, a test subclass with
  a `reset()`, which `SeoFixtureTrait::allowPageCaches()` sets as the class
  of `page_cache_kill_switch` and `PerRequestPageCache::handle()` resets at
  the start of each main request. This is the same workaround the tests
  already use for the page cache's cache ID.
- **Existing installs need a cache rebuild.** `CanvasMetatagHooks` and
  `HeadlessContentController` gain a constructor argument, and a service and
  a hook are added. Until the container is rebuilt, the old compiled
  container fails to build those classes. `drush updb` or `drush cr` does it;
  no update hook is needed because nothing is stored.
- **Shared code:**
  - mark-the-headless-contract edits the decorator's splice; this change
    edits its catch and constructor. That change rebases onto this one.
  - close-known-limitations (alpha2) replaces the decorator with a response
    subscriber, which calls `HeadFailures::record()` the same way.
  - `runtimeRequirements()` gains one independent row (PLAN §9 hot spots).

## Review decisions

Two reviews of this change were applied. Most findings were taken up above.
These were not, or only in part:

| Finding | Decision | Why |
|---|---|---|
| A headless failure before the entity is known names `/canvas/content-api`, so read the page from the `requestUri` query value | Rejected; the path stays, cut to 255 characters | Its premise does not hold. Canvas's middleware hands the kernel a copy of the request, made with `Request::duplicate()` and the requested page's `REQUEST_URI`, so the path the decorator sees is already the page's (`/pricing`). Reading `requestUri` would add a dependency on a Canvas query name for nothing. Task 2.5 pins the premise, and D5 says what happens if Canvas changes. |
| Build the description with `formatPlural` and reuse the cap wording | Fixed differently | The description no longer states the count ("these pages"). The value next to it already does, in the right plural and at the cap. That gives one sentence instead of three. |
| Skip the count for draft previews, or say they count | They count (D8) | A draft is always that page, so it adds no page that the published version would not add. Its failure predicts the published page's. |
| Add a translated page to the status report test | Not added | D5 states that each translation counts, and the key is built from `langcode` with no branch to test. The status report test installs no language module, and adding one for this would cost more than it shows. |
| Inject `HeadFailures` lazily | Taken in `CanvasMetatagHooks` only | `HeadlessContentController` is built only for content API requests, where the cost is one small object. |
| On a content API request the coupled `metatagsAlter()` branch built the head inside Canvas's head builder: two errors per failure, and Metatag's title in the failed response | Fixed as the spec says (D3) | `routeEntity()` gives none when canvas_headless's content controller answers the request, so ownership alone decides there, as before. `testFailureWithMetatag` pins one error and Canvas's own head with Metatag installed. Keeping Metatag in a failed headless response was the other option; it would need a guard against recording twice and a rewritten spec, D3, D7 and docs. |
| `record()` "never throws", though its first log call is unguarded | Comment narrowed (D5) | A guard around the first log line would have to log what it caught through the same logger. Every catch block in Drupal trusts its logger the same way. |
| No test sends a failure through the decorator before the entity is known (`$entity ?? NULL`) | Accepted; proven in two parts | Only Canvas's static `CanvasContentRoute::resolve()` runs before the entity is known, and a test cannot make it throw without a double of the route match that fails on its second read. `HeadFailuresTest` proves that `record(…, NULL)` names the request's path; `testFailureIsNotCached()` proves that the decorator's request path is the page's (`/pricing`). |
| "Recording the failure fails too" is tested on the service, not through a request | Accepted | `HeadFailuresTest` builds `HeadFailures` with a store that throws and checks the kill switch and both log lines. `record()` returns normally in that case, and both adapters go on exactly as after any failure, so a request would add nothing `testFailureIsLoudAndUncached()` and `testFailureIsNotCached()` do not already show. |
