# Proposal

## Why

With `canvas_headless`, the module changes the Canvas content API response
for content it owns. It replaces `head` and splices a bare top-level
`breadcrumb` member in after it (`src/Controller/HeadlessContentController.php:103-113`).
Nothing in the response names the module or a version:

- A frontend can tell that the module gave the head only because
  `breadcrumb` is there. Where the module keeps Canvas's own head (a route
  without an entity, content it does not own, a preview of another view
  mode, a failure), the member is simply missing.
- `breadcrumb` is a generic name at the top level of a response Canvas owns.
  If Canvas ever answers a member of that name, the two collide. ARCHITECTURE
  §11 already lists that as a dependency (`ARCHITECTURE.md:1293`).
- There is no machine-readable description of what the module adds, and the
  example helper (`examples/headless-next/canvas-head.tsx`) has no type for
  it. The SDK's `Page` type does not name it either, although `fetchPage()`
  passes it through.
- The README documents the member's shape and when it is there
  (`README.md:682-706`), but not as a contract: it never says what may change
  without notice, what never will, or that the dialog's
  `/canvas-metatag/api/*` routes are not a headless surface.

No release exists yet (`git tag` is empty), so renaming the member costs
nothing now and breaks frontends after alpha1. The owner settled the shape in
the review's decision 12: the namespaced member
`canvasMetatag: {contract: 1, breadcrumb}`, and no response header. Finding
`headless-contract-unversioned` (low, partly confirmed).

## What changes

- **The member is namespaced and versioned.** Where the module gives the
  head, the response carries `canvasMetatag` right after `head`:
  `{"contract": 1, "breadcrumb": [...]}`. The trail moves into it unchanged.
  The bare top-level `breadcrumb` goes, with no transition period.
- **Its presence is the signal.** Where the response keeps Canvas's own head,
  it carries no `canvasMetatag` (and no `breadcrumb`). The rest of the
  response stays Canvas's, byte for byte.
- **The contract is written down.**
  - `docs/headless.schema.json`: a JSON Schema (draft-07) of what contract 1
    promises: `head` with exactly `title`, `meta`, `link` and `script`, and
    the `canvasMetatag` member. The kernel tests validate real responses
    against it, and a unit test holds its negative and positive controls.
  - `examples/headless-next/canvas-head.tsx` exports a `CanvasMetatag` type
    and a `CanvasMetatagPage` type (`Page` plus the optional member), and the
    README's quote of that file follows.
  - The README's "Headless delivery" section gets a "Contract (version 1)"
    part: what contract 1 promises, what changes the number and what does
    not, that a response without `canvasMetatag` is Canvas's own, and that
    `/canvas-metatag/api/*` answers only a logged-in browser session and is
    not part of the contract.
- ARCHITECTURE §11 (the collision row) and §12 (the adapter's pseudocode and
  the test table) follow the new member. Comments in `src/Resolver.php` that
  name the content API's `breadcrumb` follow too.

## Out of scope

- A response header such as `X-Canvas-Metatag` (decision 12). The SDK's
  `fetchPage()` returns the parsed body only, so a header would not reach the
  app.
- Moving the adapter to an event subscriber. close-known-limitations (alpha2)
  replaces `HeadlessContentController` and carries the member over.
- What happens to a response whose head failed: the "A failure keeps
  Canvas's head" requirement owns it (report-head-failures, alpha1, adds the
  caching of that response). This change only says that such a response
  carries no `canvasMetatag`.
- Drawing the trail in the example. Drawing it is the frontend's design. The
  example only types the member.
- An npm package for the type, or a versioned contract for the dialog's own
  JSON API.
- No v1 non-goal is reopened.

## Impact

- **Capabilities:** headless-head. Three requirements are modified (the
  response around the head, pages without addresses, the breadcrumb trail).
  Four are added: the marker member, the schema, the example's type and the
  documented contract.
- **Code:** `src/Controller/HeadlessContentController.php` (the splice, a
  few lines); comments in `src/Resolver.php`.
- **New files:** `docs/headless.schema.json`.
- **Tests:** `tests/src/Kernel/HeadlessHeadTest.php` (schema validation of
  the bodies its existing tests already fetch, and every existing assertion
  on the bare member), a new `tests/src/Unit/HeadlessSchemaTest.php` (the
  schema's controls, without a kernel), `tests/e2e/headless.spec.ts`. The
  README quote check in `tests/e2e/headless-frontend.spec.ts` keeps the
  README and the example file equal.
- **Docs:** README.md, ARCHITECTURE.md, examples/headless-next/canvas-head.tsx,
  and openspec/decisions.md (a new item for decision 12, which supersedes
  item 18's member name).
- **Frontends:** a frontend that reads the top-level `breadcrumb` today must
  read `canvasMetatag.breadcrumb`. No release has shipped the bare member, so
  only development sites are affected. The PR body says so, and says that a
  development site must rebuild Drupal's caches and revalidate its
  frontend's cached pages after updating, because no update hook flushes
  the old bodies.
- **Order:** alpha1. It stands alone on main: report-head-failures edits
  the same controller's catch block, not the lines this change touches, so
  either can land first. Before ready-the-first-release, which moves the README's
  headless text into the developer guide and must keep the new section.
  ready-the-first-release's "Stable surface" section in
  `canvas_metatag.api.php` must name the `canvasMetatag` member and
  `docs/headless.schema.json` as the module's one stable headless contract.
  Decision 12 says this change must land before the alpha1 tag.
- **Storage:** none. No update hook.
