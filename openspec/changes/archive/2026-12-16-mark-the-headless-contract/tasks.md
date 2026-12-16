# Tasks

Run PHPUnit one class at a time, with its own SQLite file, and run the slow
`HeadlessHeadTest` in the background, waiting on it rather than sleeping.
Run Playwright with `pw.sh`, one project at a time, never beside a browser
session. site-4 holds the demo site. Run Drush on it only through the
brief's wrapper, which checks the database first, and stop if it exits 99.
Leave site-4 with no Canvas draft and no test edit. This change has no
visible UI, so there is no screenshot. Its browser-free proof is the curl
comparison in 6.1. package-for-drupal-org has untracked `extension/dist`, so
run `npm ci && npm run build` in extension/ before any Playwright run.

## 1. Confirm the ground

- [x] 1.1 Re-confirm the references in design.md "Where the plan and the code differ", with the code as it is after report-head-failures and the other alpha1 changes before this one, which have landed. Proof:
  - `git grep -n 'body->breadcrumb' src` prints only `src/Controller/HeadlessContentController.php`, inside the `$key === 'head'` loop;
  - `git grep -n "\['breadcrumb'\]" tests/src/Kernel/HeadlessHeadTest.php` lists the assertions 2.2 rewrites, plus the two `graph(...)['breadcrumb']` lookups (about :822 and :865), which read the `BreadcrumbList` node in the graph and stay as they are;
  - `grep -c "_auth: \['cookie'\]" canvas_metatag.routing.yml` prints `8`.
- [x] 1.2 Record the "before" bodies for 6.1, as an anonymous visitor, into the scratchpad (not the repo), for `/shop/guji-natural-ethiopia`, `/node/5` and `/user/login` through `http://site-4.ddev.site/canvas/content-api?requestUri=…`. Note the entity behind `/shop/guji-natural-ethiopia` (its cache tag, for 6.1). Proof: the first two answer the keys `content, head, breadcrumb, route, context`, and `/user/login` answers `content, head, route, context`.

## 2. Tests first (design D1, D3, D5)

- [x] 2.1 The schema's tests (design D5). Validate with `JsonSchema\Validator`, calling `$validator->validate($data, $schema, Constraint::CHECK_MODE_STRICT)` so the declared draft-07 dialect is the one used, and print its errors on failure.
  - `tests/src/Unit/HeadlessSchemaTest.php`, reading only `docs/headless.schema.json`: a minimal valid body (four head keys, one JSON-LD script, `canvasMetatag` with `contract` 1 and one crumb) is valid. Negative controls: the same body with `contract` 2, with a fifth key in `head`, without `script` in `head`, with a crumb without `url`, or without `canvasMetatag` is invalid. Positive controls: with an extra member in `canvasMetatag`, or with a second entry in `head.script`, it is valid.
  - `tests/src/Kernel/HeadlessHeadTest.php`: one small helper, `assertContract()`, that validates a body with `HeadlessSchemaTest::errors()` (public static, so the schema path and the check mode are in one place). `testPublishedPage` calls it on the owned top-level page's body, `testBreadcrumb` on the `/shop/lamps` body, and `testDrafts` on the full-view preview of the template-rendered node. None makes a new request.
- [x] 2.2 In `HeadlessHeadTest`, every assertion on the bare member reads `canvasMetatag` instead:
  - `testAddressesOnUnreachableHost`: the two `/pricing/plans` assertions read `['canvasMetatag']['breadcrumb']`;
  - `testPublishedPage`: the key list is `content, head, canvasMetatag, route, context`, and `canvasMetatag` is exactly `['contract' => 1, 'breadcrumb' => []]`. The `/fr/tarifs` body it already fetches (about :547) is kept in a variable, and its `canvasMetatag['contract']` is 1. In the failure case, only the comment at about :574 and the `assertStringNotContainsString` at about :577 change: the body has no `"canvasMetatag":`. Its old `"breadcrumb":` check goes: the module never touches that body, and nothing depends on Canvas lacking a member of that name any more. The `$before`/`$after` cut (between `,"head":` and the last `,"route":`) names neither member and stays unchanged;
  - `testBreadcrumb` and `testLastCrumb`: the crumbs are read from `canvasMetatag.breadcrumb`, `contract` is 1 on `/shop/lamps` (through the schema's `enum: [1]` in `assertContract()`, with no separate assertion), the `/shop/lamps` body has no top-level `breadcrumb`, and `/user/login` has no `canvasMetatag` (its old `breadcrumb` check goes, as in the failure case);
  - `testDrafts`: the page preview's response carries `canvasMetatag` with `contract` 1, the node's full-view preview keeps the contract (`assertContract()`), and next to the `teaser` line (about :646) the teaser response has no `canvasMetatag`.
- [x] 2.3 Run `HeadlessSchemaTest`, then `HeadlessHeadTest`, before any code change. Proof: they fail on the missing schema file or the missing member, and nothing else fails.

## 3. The member and the schema (design D1, D5)

- [x] 3.1 `src/Controller/HeadlessContentController.php`: the splice adds `canvasMetatag` as an object with `contract` 1 and the resolver's `breadcrumb`, and the comment above the loop ("followed by the page's breadcrumb trail… Canvas answers no member of that name") names the new member and says its presence marks the head as the module's, pointing at `docs/headless.schema.json` (design D1). There is no second comment inside the loop. Nothing else in the class changes.
- [x] 3.2 `docs/headless.schema.json`, as design D5 describes it: draft-07, a `title` and a `description` in plain words, no `$id`; `required` on the top level, `head`, `canvasMetatag`, a script entry and a crumb; `additionalProperties: false` only on `head`; no `maxItems` and no fixed script `type`. Proof: `python3 -m json.tool docs/headless.schema.json` exits 0, and `grep -c additionalProperties docs/headless.schema.json` prints 1.
- [x] 3.3 `src/Resolver.php`: the comment at the `breadcrumb` key of the result and the docblock of `crumbs()` say "the content API's `canvasMetatag.breadcrumb`". Comments only. Proof: in `git diff -U0 src/Resolver.php`, every `+` and `-` line (other than the file headers) is a `//` or ` *` comment line.
- [x] 3.4 Run `HeadlessSchemaTest`, then `HeadlessHeadTest`. Proof: OK, every test passing.
- [x] 3.5 Run `InstallTest` and `CoupledHeadTest`, one at a time. Proof: OK. The coupled head and the install without canvas_headless are unchanged.

## 4. The example, the docs and the e2e tests (design D6, D7)

- [x] 4.1 `examples/headless-next/canvas-head.tsx`: import `type Page`, and export `CanvasMetatag` and `CanvasMetatagPage` as in design D7. Copy the file into the README quote between `<!-- canvas-head.tsx -->` and `<!-- /canvas-head.tsx -->`. Proof: `cd examples/headless-next && npx tsc --noEmit` exits 0 (run `npm ci --ignore-scripts` there first if `node_modules` is missing).
- [x] 4.2 README "Headless delivery":
  - the trail paragraph and the JSON example describe `canvasMetatag` as a whole;
  - a "Contract (version 1)" part replaces "The member is there only where the module gives the head…", with every point of design D6, in plain words, including that new rows in `head.meta`, `head.link` and `head.script` keep the number;
  - it links `docs/headless.schema.json` and the example's types.

  Proof: `grep -n 'Contract (version 1)\|canvasMetatag\|cookie' README.md` shows the new part, `grep -n '"canvasMetatag": {' README.md` finds the new example, and `grep -n '^"breadcrumb": \[' README.md` (the old example's bare member, at column 0) finds nothing.
- [x] 4.3 ARCHITECTURE.md:
  - the §11 row for the response JSON (the collision note) names `canvasMetatag`;
  - the §12 pseudocode line reads `body.canvasMetatag = {contract: 1, breadcrumb}   (right after head)`;
  - the test table row for `HeadlessHeadTest` reads "the content API head and its `canvasMetatag` member", and a row for `HeadlessSchemaTest` reads "the headless schema's controls".

  Proof: `git grep -n 'top-level .breadcrumb.\|body.breadcrumb' ARCHITECTURE.md` finds nothing.
- [x] 4.4 `tests/e2e/headless.spec.ts`, "the content API carries the breadcrumb trail for the frontend to draw":
  - the key list is `content, head, canvasMetatag, route, context`;
  - `canvasMetatag.contract` is 1, and the crumbs are read from `canvasMetatag.breadcrumb`;
  - the top-level page's `canvasMetatag.breadcrumb` is `[]`.

  Proof: `cd tests/e2e && npx tsc --noEmit` exits 0, and `pw.sh mark-headless --project=headless` passes.
- [x] 4.5 `openspec/decisions.md`: item 23, at the end, after keep-hand-added-json-ld-literal-and-apart's 22. It says: "mark-the-headless-contract (owner decision 12, 2026-12-13): the module's member in the headless content API is `canvasMetatag: {contract: 1, breadcrumb}`, right after `head`; its presence means the module gave the head; no response header; no transition for the bare member. Supersedes item 18's member name." Item 18 gains one closing sentence: "Its member name is superseded by item 23." Change no other item. Proof: `git diff openspec/decisions.md` shows only the new item and that sentence, and it names no vendor.
- [x] 4.6 Run `pw.sh mark-headless-frontend --project=headless-frontend`. Proof: it passes, including the test that compares the README quote with `canvas-head.tsx`.

## 5. Static checks

- [x] 5.1 phpcs over the module, with the brief's command. Proof: no errors.
- [x] 5.2 `cd extension && npm run verify`. Proof: it passes, unchanged (this change touches no extension file).
- [x] 5.3 `openspec validate mark-the-headless-contract --strict`, then `openspec validate --all --strict`. Proof: both valid.
- [x] 5.4 cspell over the new prose, because CI's cspell job may not fail (`_CSPELL_ALLOW_FAILURE: '0'`). Run `npx --yes cspell@8 lint --no-progress README.md docs/headless.schema.json examples/headless-next/canvas-head.tsx src/Controller/HeadlessContentController.php tests/src/Unit/HeadlessSchemaTest.php`, and the same run on the files as they were before the change. Proof: every word flagged only after the change is either reworded or a real term added to `.cspell-project-words.txt`. CI's cspell job stays the final check.

## 6. On site-4

- [x] 6.1 The live content API, as an anonymous visitor. Both page caches still hold the old bodies, so first invalidate the two owned entities' tags through the Drush wrapper: `drush.sh cache:tags node:5,<the guji page's tag from 1.2>`. Rebuild all caches only if a body is still stale after that. Then fetch the three URLs from 1.2 again. Proof:
  - the two owned bodies answer `content, head, canvasMetatag, route, context`, with `contract` 1 and the same crumbs as before;
  - each owned body equals its "before" body once `"breadcrumb":X` is rewritten as `"canvasMetatag":{"contract":1,"breadcrumb":X}`, checked with a script diff that prints nothing;
  - `/user/login` is byte for byte the same as before.
- [x] 6.2 Leave site-4 clean. Proof: `/canvas/api/v0/auto-saves/pending`, fetched as admin, is empty, and `git status` shows only this change's files plus the untracked `openspec/changes/ready-the-first-release/`, a sibling change that is expected and excluded from this change's commit.

## 7. Gate

- [x] 7.1 Ship: the PR body (not a gate step: handed to Ship in the gate's handoff) says:
  - frontends reading the top-level `breadcrumb` must now read `canvasMetatag.breadcrumb`;
  - after updating, a development site must rebuild Drupal's caches (`drush cr`, or `drush deploy`) and revalidate its frontend's cached pages, because no update hook flushes the old bodies; until then a frontend can read `canvasMetatag?.breadcrumb ?? []`;
  - which jobs ran locally: the PHPUnit classes, the two Playwright projects, tsc in `examples/headless-next` and `tests/e2e`, phpcs, cspell and `npm run verify`;
  - that PLAN.md's `HeadlessHeadTest::testContractMember` was replaced on purpose: its assertions live in `testPublishedPage`, `testBreadcrumb` and `testDrafts`, and the schema's controls in `tests/src/Unit/HeadlessSchemaTest.php` (design.md "Review decisions").
- [x] 7.2 Archive with `openspec archive mark-the-headless-contract -y`. Proof: `openspec validate --all --strict` is valid afterwards, and `grep -n 'and the .breadcrumb. member\|carry a .breadcrumb. member' openspec/specs/headless-head/spec.md` finds nothing.
- [x] 7.3 Commit only this change's paths, never `openspec/changes/ready-the-first-release/`: the eight modified files (`ARCHITECTURE.md`, `README.md`, `examples/headless-next/canvas-head.tsx`, `openspec/decisions.md`, `src/Controller/HeadlessContentController.php`, `src/Resolver.php`, `tests/e2e/headless.spec.ts`, `tests/src/Kernel/HeadlessHeadTest.php`), `docs/`, `tests/src/Unit/HeadlessSchemaTest.php`, and what 7.2 writes (`openspec/specs/headless-head/spec.md` and this change's folder under `openspec/changes/archive/`). Proof: `git show --stat HEAD` lists no `ready-the-first-release` path.
