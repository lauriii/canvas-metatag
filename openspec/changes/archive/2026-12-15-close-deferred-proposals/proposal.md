# Proposal

## Why

The deep review of 2026-12-13 ruled on the open proposals, and the owner
approved its plan the same day (the plan's decision 18: delete the folders,
record each in decisions.md with its commit and a reopen condition; kill
the return policy change and free its ids). Four proposals were cut or
deferred, but their folders are still in `openspec/changes/`, and an open
folder keeps steering other work:

- `close-known-limitations` says it lands "last, after
  `serve-each-frontend-its-own-addresses`", a change that is not coming
  before 1.0.
- `make-value-sources-clear` task 9.1 plans source UI for
  `link-groups-and-pick-pages` and `derive-structured-data-from-components`;
  `add-structured-data-diff-and-overview` task 3.2 plans rows for component
  mappings; `make-the-module-agent-ready` lists the `component_mapping`
  entity as coverage.
- Two shipped specs promise a page picker "until the page picker ships
  (`link-groups-and-pick-pages`)", and the README says "a later release
  replaces both rules with addresses per frontend".
- The code reserves two ids for the killed change. `SchemaGraph::MODULE_IDS`
  lists `return-policy` and `group` (src/SchemaGraph.php:24-34), though the
  graph builder never emits either (its `$ids`, src/SchemaGraph.php:773-781).
  The structured-data spec says the list holds "the ids it emits". An editor
  who hand-adds a return policy as `#return-policy` is refused at save, and a
  reference to it is sent to `{home}#return-policy`, a node no graph has, so
  it is removed.

The findings this answers: kill-variants-returns, kill-derive-from-components,
defer-multi-frontend, merge-template-setup, freeze-overlapping-proposals,
scope-creep and checks-breadth (their verifier notes are taken into account
in design.md).

## What Changes

- **Closed, folders deleted** (each recorded in decisions.md item 19 with its
  commit and a reopen condition):
  - `describe-product-variants-and-returns`: killed.
  - `derive-structured-data-from-components`: deferred past 1.0. If it comes
    back for video, it comes through `set-up-types-from-templates`.
  - `serve-each-frontend-its-own-addresses`: deferred until `canvas_headless`
    can name the frontend on a content request, or a site asks for it.
  - `link-groups-and-pick-pages`: split. Its unbuilt "Link all parts to" for
    a reference with separate address fields, and the missing-part fix
    (tasks 1.1-1.3), go to `set-up-types-from-templates` as tasks; that
    change's reshape writes their spec as a change to the shipped "An
    address group links to an Address field in one step". Its two link-menu
    defects (tasks 4.3-4.4) go to `make-value-sources-clear` task 3.1. The
    page picker, readings, decimals one hop away and the reference-kind
    filter are deferred.
- **Deferred from `test-in-every-engine-and-language`**, recorded in item 19:
  the Firefox and WebKit matrix, the CI tiers, the scripted screen-reader
  checklist and the language-domain suite. The folder stays for
  `test-a-multilingual-site` to reshape. Until then a note at the top of its
  proposal says which parts are deferred.
- **Two freezes for 1.0**, in item 19: no new Checks rule without a
  `seo-checks` spec change, and no new schema kind except through
  `set-up-types-from-templates`.
- **`#return-policy` and `#group` are freed.** They leave
  `SchemaGraph::MODULE_IDS` and the dialog's copy of it. A hand-added item
  may take either, and either resolves on the page's own address like any
  other `#name`. The `c-` prefix stays reserved (design D4).
- **Specs stop naming the closed change.** The page picker is no longer
  promised on a Canvas page: a page pick stays refused there.
- **README:**
  - The short-id sentence loses `#return-policy`.
  - The promise of addresses per frontend goes.
  - A new paragraph under "Headless delivery" says a preview deployment
    must send `noindex` itself.
- **ARCHITECTURE.md**: the list of module ids loses the two.
- **Pointers removed** from `make-value-sources-clear` (task 9.1 and its
  design table), `add-structured-data-diff-and-overview` (proposal and task
  3.2), `make-the-module-agent-ready` (proposal :142),
  `set-up-types-from-templates` (proposal :49) and four code comments.
  One test name drops "Yet".
- decisions.md items 7, 10 and 14 are marked "Superseded by item 19".

## Out of scope

- Editing `close-known-limitations`. Its reshape (alpha2) drops "land last"
  and its G4 and G7 ownership.
- Reshaping `test-in-every-engine-and-language`, `make-value-sources-clear`
  or `set-up-types-from-templates` beyond the moved tasks and removed
  pointers. Each has its own reshape change.
- Implementing any deferred work, posting upstream requests, or drafting new
  ones. The frontend-identity requests stay in the deleted folder's
  design.md, readable at its commit.
- The refusal "This comes from a field or a component." on Canvas pages
  (design, open question).
- No README non-goal is reopened. Decisions items 3 and 7 had reopened
  repeating structured data for set-up components; with the components
  change deferred, that reopening lapses and the non-goal reads as written.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `structured-data`:
  - "Short ids point at the site's own items" drops `#return-policy`.
  - "What each page has of its own is linked on a template" stops promising
    the page picker.
- `seo-dialog`: "A reference to another page is linked on a template" stops
  promising the page picker.

## Impact

- **Code:** `src/SchemaGraph.php` (two list entries),
  `extension/src/custom/validate.ts` (the same two), a comment in
  `extension/src/components/SchemaTab.tsx`, and the rebuilt
  `extension/dist` while it is still committed. Tests:
  `tests/src/Unit/ModuleIdsTest.php` (with a guard that every listed id is
  emitted), `tests/src/Kernel/ApiTest.php`,
  `extension/src/custom/paste-review.test.ts` and
  `extension/src/custom/validate.test.ts`, plus comments in
  `tests/src/Unit/ValuesTest.php` (and one test name),
  `tests/src/Kernel/RefTargetsTest.php` and
  `tests/src/Unit/CoverageContractTest.php`.
- **Docs:** README.md, ARCHITECTURE.md and openspec/decisions.md.
- **OpenSpec:** four folders deleted. Small edits in five open changes.
- **Output:** unchanged for every page whose hand-added JSON-LD uses neither
  id. A stored hand-added item with `#return-policy` was read as
  `#return-policy-2`; it is now output under its own id, on the page's
  address. A stored `#group` item was left out; it is now output. No stored
  value on the test site uses either id (task 1.2). No release exists, so
  no update is written.
- **Storage, permissions, routes:** none.
- **Order:** alpha1 change 4. It stands on main alone: it needs no other
  alpha1 change, and the post-updates already on main are left as they are
  (design D4). It lands before `keep-hand-added-json-ld-literal-and-apart`,
  which deletes the dialog's copy of the id list, if that change has not
  landed yet, and it edits the README before `ready-the-first-release`
  splits it. It takes decisions.md item 19; the later alpha1 changes take
  20 to 24 in build order.
