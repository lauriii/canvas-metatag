# Design

## Context

`read-page-components` (design 6) made the trail come from Drupal's
breadcrumb builder: `Resolver::breadcrumb()` asks the `breadcrumb` service
(the chain the breadcrumb block uses) for the entity's canonical route, with
the request context's path set to the entity's own path, as an anonymous
visitor, in the entity's language, and keeps only tags and max-age. It is
asked only when `Sources::instances()` finds `block.system_breadcrumb_block`
in the page's Canvas tree or in its Canvas page regions, and the page is not
the front page. See proposal.md for what that gate misses.

The builder never needed the block: it reads the route match and the request
context the module sets. The gate was only the module's reading of "describe
what visitors see", recorded as the rejected alternative "always emit the
trail".

## Goals / Non-Goals

**Goals:**

- One trail per page, the same in coupled HTML, the headless head and the
  dialog, whatever renders on the page.
- A headless frontend can draw its visible trail from the module, so the
  markup and the structured data match by construction.
- No new setting, no detection, no new Canvas internal.

**Non-Goals:**

- Changing how the trail is built (route, path, account, language, crumbs
  kept): `breadcrumb()` is unchanged.
- Drawing a trail. The module still draws nothing on the page.

## Decisions

### 1. The trail is the page's place in the site, not a visible component

Search engines' breadcrumb documentation describes the trail as "the page's
position in the site hierarchy" and never requires a visible trail: its
JSON-LD examples have an empty body. Only the general structured data
guidelines say "Don't mark up content that is not visible", and that rule
covers all structured data alike. The trail the builder gives for the page's
own path is the page's real place in the site, the same one any breadcrumb
on the site shows; it is not invented content.

So the gate goes: `Resolver::trail()` asks `breadcrumb()` for every page
that is not the front page, without looking at the instances. This reverses
the alternative `read-page-components` rejected ("always emit the trail":
"it would describe something visitors do not see").

*Alternatives:*

- *Widen the detection* (Block layout, every component whose id or props say
  "breadcrumb", a list in settings). Rejected: never complete (a code
  component may draw a trail under any name), and blind on headless sites,
  where nothing Drupal renders draws it.
- *A setting "Describe the trail on every page"*. Rejected: a choice with
  one right answer for nearly every site, and one more thing to explain.

### 2. Coupled and headless sites

On a coupled site the trail is in the HTML head of every eligible page,
whether a breadcrumb renders in a Canvas region, through Block layout, in a
component of the site's own, or nowhere.

On a headless site the content API's `head.script` carries the same
`BreadcrumbList`. The content API response also carries the crumbs as their
own member, so a frontend need not dig them out of the JSON-LD:

```json
{
  "content": {},
  "head": {"title": "", "meta": [], "link": [], "script": []},
  "breadcrumb": [
    {"name": "Home", "url": "https://www.example.com/"},
    {"name": "Shop", "url": "https://www.example.com/shop"}
  ],
  "route": {},
  "context": {}
}
```

- **Where:** a member of the response, right after `head`, not a key inside
  `head`. `head` is "the filtered Unhead-compatible document head" the SDK
  types as exactly `title`, `meta`, `link` and `script`, and frontends hand
  it to head libraries wholesale (`toNextMetadata(head)` in the README's
  recipe); a fifth key would reach them. The SDK's `fetchPage()` passes the
  response's members through, so `page.breadcrumb` reaches the frontend
  unchanged. Placed after `head`, everything before `head` and from `route`
  on stays Canvas's bytes, as headless-head promises.
- **Shape:** `{name, url}` per crumb, `url` null for a last crumb without an
  address. The same crumbs as the `BreadcrumbList`, from the same
  `breadcrumb()` result: its `url` is `publicUrl()`'s, on the public base,
  as the canonical and every `@id` are (a language on its own domain keeps
  its host). A frontend renders `<a href={url}>` as it renders any other
  link of its own site.
- **When:** only where the module gives the head (owned content, full view,
  canonical route, no failure). An empty list where the page has no trail,
  so a frontend can tell "no trail" from "not the module's" (absent). A page
  whose public base no visitor reaches carries no addresses
  (`Resolver::addressed()`), so its list is empty too.
- **Only with the list that ships:** where the graph cannot be encoded and
  `head.script` is left out, `breadcrumb` is empty too, so a frontend never
  draws crumbs the structured data lacks. A crumb a contributed builder
  links to another site keeps its own address, in both.
- **Canvas's trail:** Canvas's response already has
  `context.page.breadcrumbs`, built for whoever asks, with Drupal's paths.
  For an editor it lists parents visitors cannot see; it is not the trail
  search engines read. `breadcrumb` is: built as an anonymous visitor, on
  the public base, equal to the `BreadcrumbList`. The README says to draw
  `breadcrumb`.
- **No guard for a Canvas member of that name:** Canvas has no top-level
  `breadcrumb` today. A guard that left one alone would be untested code for
  a case that does not exist; the §11 contract row names the member, and
  `HeadlessHeadTest::testPublishedPage` (key list) and `testBreadcrumb` (the
  crumbs equal the `BreadcrumbList`) fail if Canvas adds one.

`resolve()` returns the list as `breadcrumb`, so the controller reads it the
way it reads `head`, and a test compares it with the graph's
`BreadcrumbList`.

*Alternatives:* a key in `head` (rejected above); only the JSON-LD (it works,
but every frontend would parse `@graph` for the node whose `@id` ends in
`#breadcrumb`, and depend on the graph's shape);
the home crumb's `home` flag in the API (left out: the search preview's
concern, and `url` already says it).

### 3. The dialog

`Resolver::report()` reads `resolve()`'s schema report, so the Schema view
lists the module's "Breadcrumb" line, and the search result preview shows
the host and the crumbs (`trail_home` drops "Home"), for every eligible page,
with no change to how either reads the graph. The proof of the module's own
line said "as visitors see it on the published page", which is no longer
promised: below the feature's "Where the page sits in your site…" it now
says "It changes when the page moves. Search engines decide whether to show
it." ("the article" in both, in a template's view; reworded in 7.5, in
review round 2, where the longer sentence overflowed the proof at 420 px,
and in round 3, where it repeated the line above it).

The dialog's draft save is a PUT, and its answer carries the draft's head so
the previews follow at once. A path-based builder matches each parent's route
by the request context's method, so under a PUT it found none and the save's
head had no trail: the search preview's address fell back to the path until
the read-back. `breadcrumb()` sets the context's method to GET while it
builds, as it sets the path, and puts it back.

### 4. Failure handling stays as it is

A builder that throws costs the trail only: it is logged ("The breadcrumb
trail of canvas_page 7 could not be read"), and the report's `skipped_parts`
gets one part. There is no instance to name any more, so the part is
`{uuid: '', component: 'breadcrumb', label: '', reason: 'error'}` and
Checks words it "This page's breadcrumb trail couldn't be read" (site
builders only, as every skipped part). `breadcrumb` is never a component id
(they are `{source}.{name}`), so it cannot be mistaken for one.

The trail is built apart from the component tree: a tree that cannot be read
(`Sources::tree()` throws) no longer costs the trail, which never depended
on it. `Sources::instances()` stays for its other consumers: paged listings,
a Canvas page's heading, text and image (`PageContent`) and the skipped
parts.

### 5. Cost and cacheability

- **Cost.** The builder now runs on every head build of a page that is not
  the front page, not only where a breadcrumb block was placed. A builder
  run is what a breadcrumb block costs on every uncached page view already;
  the path-based builder does one alias lookup and one access check per
  parent path. It already ran inside the agreed component budget
  (page-components "Reading components stays within its budget": 20
  instances "with the breadcrumb trail"), and `ComponentBudgetTest` keeps
  measuring it.
- **Cacheability.** Only the builder's tags are kept; its contexts
  (`url.path.parent`, `url.path.is_front`, `user.permissions`) are dropped,
  as the trail is built for the entity's own path as an anonymous visitor,
  so the head never varies by user or path beyond the entity. The head is
  cached with the entity's tags, the parents' tags the builder adds, and the
  path alias tags, so a renamed or unpublished parent rebuilds it. The
  chrome's tags are no longer on the head (decision 6).
- **A trail that expires.** The trail now reaches every page's head, coupled
  and headless, where before only pages that placed a breadcrumb block got
  the builder's max-age (and the block bubbled it anyway). A contributed
  builder with a max-age would make every head expire, against
  page-components' "Component values never make the head uncacheable". So
  the trail follows that rule: with a max-age that is not permanent it is
  left out and reported as a skipped part `{uuid: '', component:
  'breadcrumb', reason: 'cacheability'}` ("This page's breadcrumb trail is
  left out", for site builders). Core's builders give none.
- **A parent access hid.** Canvas's page access result for an unpublished
  page drops the page's cache tag (an `orIf()` of two neutral results), so
  a trail built without that parent did not depend on it: publishing it left
  every child's trail, and the content API's `breadcrumb`, stale. So each
  parent address of the page's alias is looked up
  (`AliasManager::getPathByAlias()`, in the page's language): one that is
  an entity's alias adds that entity's own tag (`canvas_page:N`, `node:N`),
  so publishing it rebuilds the trail. A parent address with no alias (the
  `/node` of `/node/5`, `/page`, a prefix no page has, as pattern-based
  aliases make) adds nothing, so no other page's save rebuilds those heads.
  A first version counted crumbs against the path's parents and added the
  `node` and `canvas_page` list tags: every unaliased page and every alias
  under a prefix without a page got them, so any save rebuilt most heads.
  ARCHITECTURE §11 asks Canvas to keep the tag (ask 12).

### 6. The head no longer reads the chrome

The chrome (the page variant, else the legacy page regions) was read by the
head for one thing: finding the breadcrumb block. Paged listings skip it,
`PageContent` reads the page's own tree, and `Publisher` reads the footer
the identity follows on its own, under its own cache tag. Reading it anyway
cost an access-checked read of its instances on every head build, put its
cache tags on every head (a chrome save rebuilt every head with no change to
it), listed "around the page" rows for values nothing reads, and made the
dialog say a page "Includes unpublished changes" to the chrome while the head
was identical.

So `Sources::tree()` adds the chrome only with `chrome: TRUE` (`Publisher`),
as published: no consumer reads its drafts. `Resolver::trail()` reads the
page's own parts; `chrome_drafts`, its footer status and Output's `live`
condition go, with the "around the page" owner wording in Checks.
page-components' "What renders is what is read" and "Previews read drafts"
change with it (spec delta in this change).

### 7. Hand-added trails beside the page's own

The module now ships a trail on every page below the top level, so a page
that kept a hand-added `BreadcrumbList` (the old gate gave none) ships two.
That is the state every site that pasted a trail lands in after upgrading,
so the dialog says one thing about it everywhere: the trail added by hand
is not needed.

- Checks lists one row to improve per such trail, "Remove the breadcrumb
  trail added by hand" (several are named by their crumbs, so each row and
  its buttons are told apart), its detail "This page already describes its
  trail, from where it sits in your site.", with the fix "Remove it"
  (`removeHand()`, with Undo) and Show leading to the hand-added JSON-LD.
  What the trail would need is not asked: completing it is not the advice.
- The Schema view shows no line for it (`stageVerdicts()` drops it), so it
  never reads "Can show" beside a row that asks to remove it.
- The hand-added JSON-LD sheet reads it "Not needed: the page already
  describes its trail" (the client-only verdict `not_needed`, amber), and
  its form offers "Remove this trail", the sheet's own Remove item.

A trail's names are no text to look for on the page (decision 1): the
visible-content check skips a hand-added `BreadcrumbList`, and a trail alone
gives the Schema view no "The facts you set match the page." line. A trail
pasted without an `@id` has no node in its verdict: `SchemaGraph::features()`
adds the item's place in `@graph` (`at`) to a verdict on a top-level item
without one, and the proof and Checks read that item, so two pasted trails
each show their own crumbs. (Round 1 found it as the first id-less item of
the feature's types, which showed the first trail's crumbs for the second.)
A hand-added trail without a named item reads "Needs named items" and is
asked for as one of one item is.

The headless `breadcrumb` member stays the page's own trail only: a
frontend that draws it draws what the page's own `BreadcrumbList` says. A
hand-added trail is not in it, and Canvas's `context.page.breadcrumbs` may
differ (it is built for whoever asks); README says so.

## Risks / Trade-offs

- [A site whose trail is wrong now ships it on every page] → The trail is
  what Drupal's own breadcrumb shows for the path; a wrong trail is a site
  structure problem visible in the dialog's Schema view and search preview,
  where it was before only on pages with a breadcrumb.
- [Structured data guidelines say "don't mark up content that is not
  visible"] → The trail describes the page's position, which search engines'
  breadcrumb documentation frames independent of visible markup; a headless
  frontend can now draw exactly the same trail from `breadcrumb`.
- [A contributed builder that is slow or fails] → It runs per cache miss,
  and a failure costs the trail only (decision 4).
- [Canvas adds its own top-level `breadcrumb` member] → The module's
  replaces it; the §11 row and `HeadlessHeadTest::testPublishedPage` and
  `testBreadcrumb` make the clash visible.

- [A draft's trail follows its unsaved alias, its ids do not] → The
  preview of an unpublished page whose alias is not saved yet builds its
  trail from the new alias (as the dialog's address line does), while its
  `@id`s and the canonical placeholder keep the saved alias until it is
  published. Accepted: the ids are what ships today; the trail is what the
  page will get.
- [The search preview draws only the page's own trail] → A top-level page
  with a trail added by hand shows its path in the preview's address, not
  the hand-added crumbs: whether a result uses them is the search engine's
  call, and `breadcrumb` (headless) is the page's own trail too.

## Migration Plan

No data changes and no update hook. Deploy, then clear caches: heads cached
before the release lack the trail until they are rebuilt (`drush cr`, or as
entries expire). Rollback restores the gate; heads rebuilt meanwhile keep
their trail until rebuilt again.
