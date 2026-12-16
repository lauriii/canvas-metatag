# Design

## Context

The headless adapter is `HeadlessContentController`, a sibling of
canvas_headless's final `CanvasContentController` that decorates its service.
After the fail-closed checks and `owns()`, it does this
(`src/Controller/HeadlessContentController.php:103-115`):

```php
$data->head = $resolved['head'];
$body = new \stdClass();
foreach ($data as $key => $member) {
  $body->{$key} = $member;
  if ($key === 'head') {
    $body->breadcrumb = $resolved['breadcrumb'];
  }
}
$response->setData($body);
```

Every other path returns Canvas's response unchanged, so a bare `breadcrumb`
is today's only sign that the module gave the head. Measured on site-4:
`/canvas/content-api?requestUri=/shop/guji-natural-ethiopia` answers the keys
`content, head, breadcrumb, route, context`, with two crumbs, and
`?requestUri=/user/login` answers `content, head, route, context`.

The owner's decision 12 fixes the shape: `canvasMetatag: {contract: 1,
breadcrumb}` and no response header. The decisions below cover what that
leaves open.

### Where the plan and the code differ

I re-checked every reference in PLAN.md §5 change 8 against the code. Where
they differ, this change follows the code:

- PLAN's file list misses several places that name the bare member:
  - `tests/e2e/headless.spec.ts:47-63`, which asserts the key list and the
    crumbs;
  - ARCHITECTURE.md: the §11 collision row (:1293), the §12 pseudocode
    (:1462) and the test table (:1747);
  - two comments in `src/Resolver.php` (:1271-1273 and the docblock at
    :1387);
  - the README's quote of `canvas-head.tsx` (`README.md:807-863`). It must
    change with the file, because `headless-frontend.spec.ts:202-204`
    compares the two byte for byte;
  - `openspec/decisions.md` item 18, which says the content API "carries
    the same crumbs as `breadcrumb`". Decision 12 is a durable product
    decision, so it gets its own item, which supersedes item 18's member
    name (task 4.5).
- "tsc on the example" is already a CI step (`.gitlab-ci.yml:218-219`,
  `npm ci` then `npx tsc --noEmit` in `examples/headless-next`). This change
  only has to keep it green.
- `docs/` does not exist yet, so this change creates it. ready-the-first-release
  adds `docs/editors.md` and `docs/developers.md` there later. The file names
  do not overlap.
- The finding suggested `owned: true` and a `version` key. Neither is in
  decision 12. D2 and D3 give the reasons.
- The finding says the example "has no type for `breadcrumb`". Its verifier
  calls that moot, because the example never reads the trail. Both are right.
  The plan still asks for the type, because the SDK's `Page` type hides the
  member from every app, not just this example (D7).
- Three headless-head requirements name the bare member, in their text and
  in six scenarios (`openspec/specs/headless-head/spec.md`: "The rest of
  the response is untouched", "Page addresses on a host no visitor reaches
  are left out" and "The content API carries the page's breadcrumb
  trail"). The per-frontend addresses proposal also named it in its
  headless-head and public-addresses deltas. This change leaves that
  folder alone: close-deferred-proposals (alpha1) closes that proposal and
  deletes its folder, so those deltas go with it. Until then, and whenever
  it is reopened, it rebases its deltas onto this one.

## Decisions

### D1. The member is `canvasMetatag`, a top-level object right after `head`

The trail moves into it unchanged. The response's key order becomes
`content, head, canvasMetatag, route, context`. The adapter's splice changes
in one place, and the comment above the loop names the member and says
that its presence marks the head as the module's
(docs/headless.schema.json):

```php
if ($key === 'head') {
  $body->canvasMetatag = (object) ['contract' => 1, 'breadcrumb' => $resolved['breadcrumb']];
}
```

`breadcrumb` stays a PHP list, so an empty trail is still encoded as `[]`.
The member is an object, so it is always encoded as `{...}`.

Rejected:
- **Keep the bare `breadcrumb`, and add a marker next to it.** That leaves
  two generic names at the top level of a response that Canvas owns.
- **`canvas_metatag` (snake case).** Every member of Canvas's response is
  camel case (`managedByCanvas`, `negotiatedLanguage`, `textContent`).
- **Inside `head`.** `head` is the SDK's `PageHead`, with exactly four keys
  (headless-head "The content API carries the module's head"). Adapters pass
  it whole to head managers, which may render or reject an unknown key.
- **At the end of the response.** "Right after `head`" keeps today's
  byte-identity rule ("The rest of the response is untouched") a one-word
  edit. A frontend never depends on key order: the position is an internal
  rule of the spec, not one of contract 1's promises, and the README tells
  frontends to read members by name. JSON Schema cannot express order
  either, so the README and the schema describe the same contract, and a
  later adapter (close-known-limitations) may place the member elsewhere
  without a new number.

### D2. The version is an integer `contract`, starting at 1

`contract` is a whole number. It changes only when a release breaks what
contract 1 promises:

- the keys of `head`;
- the keys and meaning of `canvasMetatag` and its crumbs;
- when the member is present.

A new optional member, in `canvasMetatag`, in a crumb or in a `head` row,
does not change it. New rows in `head.meta`, `head.link` and `head.script`
do not change it either. The README gives this rule (D6), and the schema
follows it (D5).

Rejected:
- **`version`.** It reads as the module's release number, which changes every
  release and says nothing about compatibility.
- **The module's release string, or a semver string.** A frontend needs
  exactly one question answered: "is this the shape I was written for?" An
  integer equality check answers it.
- **No number, only the namespace.** It is free to add now and costly to add
  after the first frontend depends on the member's absence of one.

### D3. The member is present exactly where the module gave the head

It is present on every response where the module replaced `head`:
- published content and draft previews;
- a page without addresses, where the trail is `[]`.

It is absent on every response where the module kept Canvas's own head:
- routes without an entity, errors, and entity preview, revision and
  latest-version routes;
- another entity, another view mode, and content the module does not own;
- a failure inside the adapter.

So the member's presence is the "owned" signal. A separate `owned: true`
would only ever be `true` and is not added.

The failure case gets its own scenario in the new requirement, because a
frontend must be able to rely on it. That scenario only says that such a
response carries no member. "A failure keeps Canvas's head" owns that
response (and report-head-failures how it is cached), so this change does
not modify that requirement.

### D4. No response header

Decision 12. A header is also the wrong channel for the frontends that use
the SDK: `fetchPage()` in `@drupal-canvas/headless` (0.11.0) returns
`response.json()` spread into an object, and never exposes the headers. A
body member travels with the body through both page caches and every SDK
adapter. A header and a body that could disagree would need a rule for which
one wins.

### D5. `docs/headless.schema.json`: JSON Schema draft-07, strict only where a change would break

It describes a content API response that carries the module's head:
- `required: ["head", "canvasMetatag"]`, with Canvas's other members allowed;
- `head`: `required: ["title", "meta", "link", "script"]` and
  `additionalProperties: false`, so it has exactly those four keys: a
  missing or a fifth key would break the contract (D2). `title` is a string;
  `meta`, an array of objects; `link`, an array of objects that include
  `rel` and `href`, both strings; the rows' other attribute values are not
  checked; `script`,
  an array of objects with `required: ["type", "textContent"]`, `type` a
  string and `textContent` an object. Rows allow additional properties, and
  `script` has no `maxItems` and no fixed `type`, because D2 lets a release
  add rows, scripts among them, without a new number;
- `canvasMetatag`: `required: ["contract", "breadcrumb"]`; `contract` with
  `enum: [1]`, and `breadcrumb`, an array of crumbs with
  `required: ["name", "url"]`, `name` a string and `url` a string or null.
  The member and its crumbs allow additional properties, because D2 allows
  additions without a new number. A frontend that validates against a copy
  of this schema keeps working after an addition.

So `additionalProperties: false` appears once, on `head`. The file uses only
`type`, `properties`, `required`, `additionalProperties`, `items` and
`enum`, which every common validator reads.
`docs/` ships in the release archive (package-for-drupal-org export-ignores
`/examples` and `/tests/e2e`, not `/docs`). So the schema reaches
integrators who install from drupal.org, while the example does not.

The tests validate with `JsonSchema\Validator`. Canvas already requires
that library (its composer.json asks for `^6.8.0`, which reads draft-07;
site-4 has 6.8.2). So this adds no dependency, and the module's
composer.json does not change. They pass `Constraint::CHECK_MODE_STRICT`:
version 6.8 reads the schema's `$schema` dialect only in strict mode, and
otherwise checks with its legacy draft-04 constraints. Strict mode makes
draft-07, the dialect the file declares, the one the tests use. The file
uses only keywords that read the same in draft-04, so no test tells the two
modes apart; the flag matters once the schema uses a draft-07 keyword, and
the spec leaves it to the tests.

Where the tests sit:
- `HeadlessHeadTest` validates the bodies that `testPublishedPage` (an
  owned top-level page), `testBreadcrumb` (`/shop/lamps`, two crumbs) and
  `testDrafts` (the full-view preview of a node shown through its template)
  already fetch, through one small helper that calls the unit test's
  validator, so the schema path and the check mode live in one place. It
  makes no new request, because each method there costs a full kernel setup
  in its own process. The schema's `enum: [1]` checks `contract` on those
  bodies.
- A unit test, `tests/src/Unit/HeadlessSchemaTest.php`, holds the controls:
  a minimal valid body is valid; with `contract` 2, a fifth key in `head`,
  no `script` in `head`, a crumb without `url`, or no `canvasMetatag` it is
  invalid; with an extra member in `canvasMetatag`, or a second entry in
  `head.script`, it is valid. It reads
  only the schema file, so it needs no kernel.

Rejected:
- **A schema of the whole response.** Canvas owns `content`, `route` and
  `context`. Describing them would copy Canvas's contract into this module.
- **`additionalProperties: false` everywhere.** A pinned copy of the schema
  would then reject an addition that D2 says is compatible.
- **The schema only in the README, as prose or a code block.** It would not
  be machine-readable, and no test would check it.
- **A URL `$id`.** It needs a stable public address for the file, and
  there is none before the drupal.org project exists. The file leaves `$id`
  out rather than inventing one.

### D6. The README's "Headless delivery" section gets "Contract (version 1)"

The section replaces the paragraph at `README.md:705-706` ("The member is
there only where the module gives the head…") and states, in plain words:

- **What contract 1 promises:**
  - `head` has exactly `title`, `meta`, `link` and `script`;
  - `canvasMetatag` has `contract` and `breadcrumb` (members are read by
    name; their order is not promised, D1);
  - everything else is Canvas's own, byte for byte.
- **A response without `canvasMetatag` carries Canvas's own head.** This
  covers routes the module does not change, content it does not own, and a
  failure.
- **What changes the number and what does not.** This is D2's list.
- **What is not part of the contract:**
  - `/canvas-metatag/api/*` answers only a logged-in browser session
    (`_auth: ['cookie']` on all 8 routes in `canvas_metatag.routing.yml`, and
    on the AI submodule's `/canvas-metatag/api/ai/suggest`). It is the
    dialog's API and may change in any release.
  - The share images and icons under `/canvas-metatag/share/` (the icon
    route is `/canvas-metatag/share/icon/{size}/{name}`) are public, but
    frontends take them from `head`. Their paths may change.
- **Where the schema and the type live**, with links to
  `docs/headless.schema.json` and the example file.

The controller's comment points at `docs/headless.schema.json`, not at this
README section, because the section moves (below) and the schema file does
not.

The JSON example at `README.md:698-703` becomes the member as a whole.

ready-the-first-release (after this change in alpha1) moves the README's
headless text to `docs/developers.md`. Its heading map keeps this section.
The spec says "the headless documentation" so that it holds after the move.
ready-the-first-release also marks every src class `@internal` and adds a
"Stable surface" section to `canvas_metatag.api.php`. That section must name
the `canvasMetatag` member and `docs/headless.schema.json` as the module's
one stable headless contract (the proposal's Order line asks for it).

Rejected:
- **A separate CONTRACT.md.** That would be one more file to keep in step,
  next to the README section that already describes the member.

### D7. The example exports the member's type

`examples/headless-next/canvas-head.tsx` gains:

```ts
import { serializeJsonForHtml, type Page, type PageHead } from '@drupal-canvas/headless';

/**
 * What canvas_metatag adds beside `head` (contract 1, docs/headless.schema.json).
 * A page without it carries Canvas's own head.
 */
export interface CanvasMetatag {
  contract: 1;
  /** The page's trail, for the frontend to draw; empty when it has none. */
  breadcrumb: { name: string; url: string | null }[];
}

/** A page from fetchPage(), with the member the SDK's `Page` type omits. */
export type CanvasMetatagPage = Page & { canvasMetatag?: CanvasMetatag };
```

`Page` is exported by `@drupal-canvas/headless` 0.11.0, the pinned version.
The README quote of the file changes with it. `headless-frontend.spec.ts`
fails if the two differ.

Rejected:
- **A `breadcrumb()` helper or a trail component in the example.** Drawing
  the trail is the app's design. The example's job is the head.
- **Generating the type from the schema.** The type is two fields. The
  kernel test pins the schema, and `headless.spec.ts` checks the live member
  against what the type says.

### D8. No transition period for the bare member

No release exists, so nothing outside development sites reads `breadcrumb`.
Sending both for a while would make the duplicate part of the first
contract. The PR body names the change for anyone with a development
frontend.

## Risks

- **report-head-failures edits the same controller** (its catch block).
  Neither change touches the other's lines, so either can land first.
- **close-known-limitations (alpha2) deletes the controller** and must carry
  the member over (PLAN change 11 says so). `HeadlessHeadTest` requests
  through the kernel, not through the class, and validates against the
  schema, so it keeps the subscriber honest.
- **The TypeScript type can drift from the schema.** Both are small, and the
  README section names both. `headless.spec.ts` asserts the live member's
  keys and the value of `contract`.
- **A development site keeps the old bodies after a code pull.** No update
  hook runs, so both page caches and a frontend's own fetch or ISR cache
  hold top-level `breadcrumb` until they are cleared. The PR body tells the
  owner of such a site to rebuild Drupal's caches (`drush cr` or
  `drush deploy`) and revalidate the frontend's pages, and that a frontend
  can read `canvasMetatag?.breadcrumb ?? []` meanwhile.

## Review decisions

A review of this change raised thirteen points. All are applied; where it
offered a choice, this records which.

- **`head.script` rules (D2 against D5).** The schema pinned `script` to one
  entry, with exactly `type` (fixed to `application/ld+json`) and
  `textContent`, while D2 lets a release add rows without a new number.
  Applied the least-code option: the schema drops `maxItems`, the fixed
  `type` and `additionalProperties: false` on the entry, and keeps
  `required: ["type", "textContent"]`. D2 now names `head.script` among the
  rows that may grow. Rejected the other option, making the number and
  shape of `script` entries part of the contract: a second script (a
  separate graph, say) is an addition a frontend that passes `head` to a
  head manager handles without change, so it should not break a pinned
  schema.
- **Where the controls live.** `testContractMember` is gone. Its owned-page,
  two-crumb and `/user/login` assertions were already in `testPublishedPage`
  and `testBreadcrumb` once 2.2 rewrites them, and its teaser assertion
  joins `testDrafts`. The schema's controls moved to a unit test (D5), the
  cheaper of the two places the review offered, because they read only the
  schema file.
- **The header-name assertion is dropped.** Nothing adds a header, and the
  requirement's "MUST NOT add a response header" stands without a test of
  an absence.
- **The multilingual check** is one assertion on the `/fr/tarifs` body that
  `testPublishedPage` already fetches, not a new request.
- **cspell.** A local run over the changed files is added (task 5.4); CI's
  cspell job, which may not fail, stays the final check.
- **site-4 caches.** Task 6.1 invalidates the two owned entities' cache tags
  instead of rebuilding every cache, with a rebuild only as a fallback.

A second review raised eleven points, all applied:
- The schema scenario named an owned node with two crumbs, which no test
  checked. `testDrafts` now validates the node preview it already fetches,
  and the scenario names the three bodies the tests check.
- `testBreadcrumb` drops its `contract` assertion, which the schema's
  `enum: [1]` already makes.
- The kernel helper calls the unit test's `errors()`, so the validator is
  set up once.
- The requirement no longer says which dialect the tests use. No test could
  tell draft-04 from draft-07 on this schema; D5 keeps the reason for the
  flag.
- D5 now says what the schema checks in `meta` and `link` rows; the stale
  line references name requirements; the controller has one comment; the
  example's doc comment on `CanvasMetatagPage` says the SDK's `Page` leaves
  the member out; the README's contract part says where the example is
  quoted, since a release leaves `examples/` out; ARCHITECTURE §7 names
  `canvasMetatag.breadcrumb`.

A third review raised seven points:
- **Key order.** README's contract no longer promises that `canvasMetatag`
  comes right after `head` (D1). The position stays in the spec's owned-page
  scenario and in "The rest of the response is untouched", which the tests
  check; the ADDED requirement's sentence no longer names it.
- **Canvas's shape.** The three assertions that Canvas's own bodies (after a
  failure, the teaser preview, `/user/login`) carry no `breadcrumb` are gone:
  the module never touches those bodies, and since the rename nothing
  depends on Canvas lacking that member. `testBreadcrumb` keeps the one on
  the owned `/shop/lamps` body, which covers "MUST NOT add a top-level
  `breadcrumb` member".
- ARCHITECTURE §11's response row drops the note on Canvas's own trail and
  reads plainly.
- Task 6.2 names the sibling ready-the-first-release folder as expected and
  excluded, and the gate stages only this change's paths.
- PLAN.md's `testContractMember` is replaced by the spread described above;
  task 7.1 has the PR body say so.
- The README's contract part links the in-page quote of `canvas-head.tsx`,
  not the file, which a release leaves out.
- D6 names the icons beside share images, as the README does.
