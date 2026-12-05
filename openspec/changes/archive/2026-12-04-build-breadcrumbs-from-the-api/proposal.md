# Proposal

## Why

The product owner asked: "can we not make things like breadcrumb more solid
by not relying on the block being rendered but by having a direct call to
the APIs to get the data?", and approved this plan ("do it", "implement it").

The trail already comes from Drupal's breadcrumb builder
(`read-page-components`, design 6): the module asks the builder for the
entity's own path and language, as an anonymous visitor. But it describes
the trail only when Drupal's breadcrumb block
(`block.system_breadcrumb_block`) is found in the page's Canvas tree or in
its Canvas page regions. That gate misses:

- **Headless sites.** The frontend draws its own trail, so no Canvas
  breadcrumb component renders and the page gets no `BreadcrumbList`.
- **Core Block layout.** A breadcrumb placed through Block layout is not in
  any Canvas tree the module reads.
- **Every other breadcrumb component.** A code component or an SDC that
  draws a trail is not the block the gate looks for.

Search engines' breadcrumb documentation describes the trail as "the page's
position in the site hierarchy" and never requires a visible trail: its
JSON-LD examples have an empty body. Only the general structured data
guidelines say "Don't mark up content that is not visible", a rule for all
structured data, and the trail the builder gives is the page's real place in
the site, which is what a visible trail on the page would show. This change
reverses the alternative `read-page-components` rejected ("always emit the
trail": "it would describe something visitors do not see").

## What Changes

- **Every eligible page describes its trail.** The graph carries a
  `BreadcrumbList` from Drupal's breadcrumb builder whenever the trail has
  at least two crumbs and the page is not the front page, whatever renders
  on the page. No breadcrumb detection is left: no wider detection and no
  new setting.
- **The headless response carries the crumbs.** The content API response
  for owned content gains one member, `breadcrumb`: the same crumbs as the
  `BreadcrumbList`, each a name and an absolute address on the public base
  (built as the head's other addresses are; null for a last crumb without
  one). It is an empty list where the page has no trail, and absent where
  the response is Canvas's own. A frontend draws its visible trail from it,
  so its markup and the structured data match by construction. `head` keeps
  exactly its four keys.
- **The dialog follows.** Its Schema view and search result preview show the
  trail for every eligible page. The Schema view's proof stops saying the
  trail is what "visitors see on the published page"; it says where the
  trail comes from and that it changes when the page moves.
- **The head stops reading the page's chrome.** The chrome (page variant or
  page regions) was read only to find the breadcrumb block: paged listings
  skip it, a Canvas page's text and image come from its own tree, and the
  site's identity reads its footer itself. So the head no longer reads it,
  no longer carries its cache tags, and the dialog no longer says that what
  it shows "includes unpublished changes" to it (`chrome_drafts` goes).
  `Sources::tree()` reads the chrome only when asked (`chrome: TRUE`, for
  the identity's links), and never its drafts.
- **Hand-added trails follow.** A trail pasted by hand is judged as before,
  also without an `@id` (by its place in the graph); its names are not
  looked for on the page (a trail need not show). One beside the page's own
  trail is not needed: Checks asks to remove it, with a one-click fix, the
  Schema view shows no line for it, and the hand-added JSON-LD sheet reads it
  "Not needed" with "Remove this trail".
- **Failure handling stays as it is.** A builder that throws costs the trail
  only: it is logged, and the dialog's site builders get one row, "This
  page's breadcrumb trail couldn't be read". Because the trail no longer
  depends on the component tree, a tree that cannot be read no longer costs
  the trail either. A trail the builder gives with a max-age is left out
  ("This page's breadcrumb trail is left out"), as a component value that
  would make the head expire is: the trail is now on every page's head.
- **Docs.** README's Breadcrumbs section and known limitations, and
  ARCHITECTURE.md's breadcrumb section, its headless section and its §11
  contract row for the block component, which goes away.

Out of scope:

- Choosing or changing the builder. The trail is whatever Drupal's
  breadcrumb manager gives for the page's own path, as before (path-based in
  core, or a contributed builder such as Easy Breadcrumb).
- A visible trail. The module draws nothing on the page; a coupled site
  places a breadcrumb component as it likes, a headless frontend draws
  `breadcrumb`.
- Per-frontend addresses. The crumbs are on the one public base every other
  address uses today; `serve-each-frontend-its-own-addresses` moves them all
  together.

No v1 non-goal is reopened. The product decision is recorded as
decisions.md item 18; it supersedes item 3's "breadcrumb structured data,
only where a breadcrumb block shows". The change relies on item 2 (no
search engine or platform named in UI copy) and item 18.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `structured-data`: "A breadcrumb trail is described where it shows"
  becomes "Every page describes its place in the site": the trail no longer
  depends on a rendered breadcrumb; a trail that expires is left out, and a
  parent that access hid rebuilds the head when it is published.
- `headless-head`: the content API response carries the crumbs as
  `breadcrumb` beside `head`; "The rest of the response is untouched" names
  that one added member.
- `seo-checks`: "The page's own breadcrumb trail is not a Check" no longer
  reads as if the trail were shown, and says how a builder that fails, or a
  trail left out because it expires, is reported; skipped rows lose "around
  the page"; a hand-added trail's names are not looked for on the page; a
  trail added by hand beside the page's own is a row to remove it (added).
- `search-features`: "Breadcrumbs are a search feature" states that the
  module's own trail, on every eligible page, always meets the rule; a
  hand-added trail without an `@id` is judged and worded as one with it,
  and one without a named item as one of one item.
- `seo-dialog`: "The search result preview" shows the page's own trail on a
  page that places no breadcrumb component.
- `page-components`: "What renders is what is read" no longer reads the
  chrome for the head; "Previews read drafts" drops the chrome's drafts.

## Impact

- `src/Resolver.php`: `trail()` builds the trail without looking at the
  instances and reads only the page's own parts (not the chrome); the
  `BREADCRUMB` constant and `chrome_drafts` go; `resolve()` returns the
  crumbs, only with the `BreadcrumbList` that ships.
- `src/Sources.php`: `tree()` reads the chrome only with `chrome: TRUE`
  (`Publisher`), as published; `PageContent` reads the page's own tree.
- `src/Controller/HeadlessContentController.php`: adds `breadcrumb`.
- `src/SchemaGraph.php`: a verdict on a top-level item without an `@id`
  carries its place in `@graph` (`at`).
- `extension/src/components/SchemaTab.tsx` and `extension/src/checks.ts`:
  the proof's sentence and the failed-builder row; `extension/dist`
  rebuilt.
- Tests: `ResolverTest`, `CoupledHeadTest`, `HeadlessHeadTest`, the
  extension's `checks.test.ts`, the e2e fixture page that placed a
  breadcrumb block only to get a trail, and `schema.spec.ts`.
- Cost: the builder now runs on every non-front page head build, not only on
  pages with a breadcrumb block. It ran under the agreed component budget
  before (page-components "Reading components stays within its budget"
  already counts it); the head is cached with the builder's tags, so the
  cost is per cache miss. A trail with a max-age is left out rather than
  making every head expire.
