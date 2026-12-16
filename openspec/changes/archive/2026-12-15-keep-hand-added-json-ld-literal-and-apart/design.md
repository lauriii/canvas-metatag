# Design

## Context

proposal.md says what is wrong and what the owner decided. This file has one
decision per question. Every file:line below was checked again in the
worktree before it was written down. Where the mitigation plan's reading of
the code was wrong or incomplete, the code wins, and the section "Where the
plan and the code differ" at the end lists each case.

Re-confirmed at build (task 1.1), on the tree after
suggest-profiles-instead-of-following. These lines moved; every other
reference holds as written:
- src/Values.php: `fillFacts()`'s doc block is :837-848 and its body
  :849-851 (`FILLED` is still :78).
- src/SchemaGraph.php: `build()`'s `facts` doc is :719; the preparer's doc
  block's "fixed names" is :1982 and its `@param $ctx` line :1993; the
  preparer starts at :2011, `$facts` is read at :2012 and in the `use` list
  at :2015, and `Values::fillFacts($v, $facts)` is :2041.
- extension/check-patterns.mjs: the budget comment is :47-76 and
  `const BUDGET` is :77.
- extension/src/components/SiteTab.tsx: the `detailLabel` import is :13.
- extension/src/checks.ts: `countIssues` is :243.
  extension/src/components/ChecksSheet.tsx: the repeated filter is :242.
- extension/src/types.ts: `module_ids` is :751.
- extension/src/custom/problems.ts: the `!/^\{/` exemption is :218.
- extension/src/App.tsx: `SheetHost` is :1617, the `CustomSheet` render
  :1678, and the Checks input is built at :905-950.

## Decisions

### D1. The nine names go, with nothing to replace them

`Values::FILLED` (src/Values.php:78) and `Values::fillFacts()` (doc block
:872-882, body :883-885) are deleted. In `SchemaGraph::preparer()`
(src/SchemaGraph.php:2012-2079), the string branch ends `return $v;` where
it now returns `Values::fillFacts($v, $facts)` (:2043). `$facts` goes from
the closure's `use` list (:2017) and from the doc block (:1984-1986, "the
fixed names anywhere in a text", and the `@param $ctx` line at :1995, "home,
url, facts and `fill`"). It also goes from `build()`'s context doc (:721),
and from the context Resolver builds (src/Resolver.php:1102-1103).
`facts` exists only for this fill: `grep -n "'facts'" src` finds no other
reader of the graph's context. The ApiController `facts` at :285 is the
dialog state's, which is something else.

The same preparer prepares added details. So "Output › Add details" becomes
literal too, and nothing else needs to change for it.

Rejected:
- **Keep the names and document them.** They are untyped, they fail without
  a word on a typo (`{Title}`), and they contradict "braces are text" and
  decisions.md item 17. The owner chose removal (decision 11).
- **Warn in the sheet when one is typed.** That adds a check to an editor
  that is being frozen (D4), for names that no UI offered and no document
  named. The output, the JSON tab and Output's read-back all show the
  braces as written, so nothing is hidden. (Narrowing the address advice's
  old exemption for `{url}` and `{image}` is a different thing: see D2.)
- **Turn them into whole-value names (`{fact.title}`).** That needs a new
  typed menu. The module's own nodes already carry the page's title,
  address, image and dates. A hand-added item points at them with
  `{"@id": "#webpage"}` or `#primary`, and on a template a field fills a
  whole value with `{field.‹name›}`.

### D2. The sheet's sentences read values as the output does

`sentence()` (extension/src/custom/project.ts:263) reads each value through
the `fill` that CustomSheet passes it (CustomSheet.tsx:542-547). That fill
replaces any `{word}` with the dialog's fact of that name (`{sep}` with the
separator), and any `{field.…}` anywhere in a text with the previewed item's
value. So it is a second copy of `fillFacts`, and it also fills mixed text
that the output keeps literal. After this change, `fill` becomes a pure
`wholeName(value, fields)` in custom/Row.tsx, beside `linkOf()` (:110),
which already holds the server's field pattern
(`^\{field\.[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)?\}$`, SchemaGraph.php:2027).
Row.tsx also gains `mediaOf()` with the server's media pattern (a UUID,
SchemaGraph.php:2019). `wholeName` replaces a value only when the server
would fill it: a whole field name reads as the previewed item's value, and a
whole media name reads as nothing, so `sentence()` skips it, as today. Any
other text reads as written, including `{field.a.b.c}` or `{field.Byline}`,
which the server outputs literally. This matches the output, and it matches
the sheet's own amber advice "This name is only filled when it is the whole
value." (custom/problems.ts:233-234). vitest reaches `wholeName` through
Row.tsx, as row.test.ts already reaches `linkOf`.

The sheet's address advice follows the same line. problems.ts:217-221 skips
"use the full address." for any value that starts with `{`
(`!/^\{/.test(value)`). That exemption existed for `{url}` and `{image}`,
which were filled. After this change a stored `"url": "{url}"` goes out as a
broken address, so the exemption narrows to values that hold a field or
media name. A whole one is filled; one inside other text already gets
"This name is only filled when it is the whole value.", and one cause gets
one problem. In added details, advice on a value the page gives instead is
not shown: "comes from the page, so it isn't changed here." already says
the value is not used, and following the advice would change nothing. A
clash on a value covers each entry of its list too (`"sameAs":
["facebook.com/acme"]` against the site's profiles); a clash on an object
covers only its own place, since its other details are added. This is not a
new check (D1 turns those down). It removes an exemption that only the
removed names needed, so it is a bug fix the freeze (D4) allows.

Flagging `{url}` and `{image}` made some advice say one thing twice, so the
same rule, one cause gets one problem, is applied where they meet. These
are wording and bug fixes the freeze allows, and no new check:
- Above a list of several items, a problem the rows don't show names its
  item: "#b · image: use the full address.", by the `@id` its row shows, or
  "Item ‹n›" when the item has none. Without it, a problem of one item
  reads as the list's. The rule is a pure `namedProblems()` in
  custom/sheet.ts beside `withoutClashed()`, the clash rule above, so
  custom-sheet.test.ts pins both.
- The server's `relative` rule (SchemaGraph::rules()), shown in Checks and
  on a list row as "Use a full address for …", skips an address that holds
  a field or media name, as problems.ts does: Checks' "This name is only
  filled when it is the whole value." (hand-inside) is the cause to fix.
- A row's "The same ‹name› on every ‹type›. Link it to a field instead."
  (Row.tsx) skips a value that holds a field or media name: "Link it"
  would replace the whole text, and the whole-value advice already
  applies.
- The whole-value advice reads "this name is only filled …" after "path: ",
  as every other message does; a row still starts it with a capital.
- Form lists a problem above the form only when no row shows it. The rows
  were read in the sheet's own layout effect, before a tab's panel drew
  them, so after a switch from JSON a problem could show twice. A
  MutationObserver on the sheet reads them again when rows mount.

One repeat is kept for the wording pass after 1.0
(translate-every-dialog-word): a hand-added `"url": "{url}"` gets the
sheet's "#a · url: use the full address." above the list and Checks' "Use a
full address for “{url}”" on its row. They are two checks with their own
words, the sheet's and the server report's, both older than this change;
merging them changes Checks' wording, which that pass owns. The PR body
says so.

Rejected: **change only the fixed-name branch.** That would keep a list
sentence of `By {field.field_byline}` reading "By Mia Virtanen", while the
page outputs the braces. The sentence exists to say what the page outputs.
**A looser pattern** (`[\w.]+`, `[\w-]+`) would read `{field.a.b.c}` as
filled while the page outputs it as written, the mismatch this decision
removes.

### D3. No update hook and no migration

There has been no release. Stored text is never rewritten (decisions.md
item 11, "stored as written"). A name in stored text can't be mapped to
anything inside hand-added JSON-LD (D1). So a development site that used
one sees the braces in its output, the PR body says so, and the editor
shows them where they are. Task 1.2 checks the demo site on site-4 before
and after.

Drupal invalidates nothing when code changes, and this change adds no
update hook, so the page cache and the dynamic page cache keep serving the
old filled heads until the caches are rebuilt. The after-picture (task 9.6)
therefore runs one `cr` before it fetches, and checks that each first fetch
was a cache miss. The PR body tells development sites to run `drush cr`
after updating.

Rejected: **a post_update that rewrites the names to their values.** A value
frozen at update time is wrong the next time the title changes. A rewrite
also breaks "stored as written", and squash-pre-release-updates is removing
pre-release updates, not adding them.

### D4. The editor stays custom and in core, frozen for 1.0

The owner decided this on 2026-12-13 (decision 2): no form or editor
library, no optional module, and no new features before 1.0. The reasons,
from the review's survey (sizes are gzipped):

| Candidate | Why not |
|---|---|
| react-jsonschema-form 6.11, about 131 KB | It owns the form data as an object, so an edit rewrites the whole text, and byte-preserving edits (seo-dialog "Your own JSON-LD is a form or JSON over one text") break. There is no usable schema.org JSON Schema, and a Recipe would render 148 fields. |
| JSON Forms 3.9, about 84 KB | Same object model. Its UI schema would repeat what data/search-features.json already says. |
| uniforms 4.0 | Same object model, and no React 19. |
| schema.org JSON Schemas (community set) | Unmaintained since 2022. schema.org's open ranges mean such a schema validates almost nothing. |
| schema-dts 2.1 | Types only, with no runtime. Nothing to reuse in the browser. |
| CodeMirror 6 for the JSON tab, about 91-121 KB | Plausible: lint, undo, search, and Tab is not captured by default. But it is a contenteditable, not the native text box the spec asks for, and it would replace only about 120-150 lines. Reopen after 1.0 only (below). |
| Canvas's own CodeMirror | Not reachable. The dialog is its own frame, Canvas's import map exposes no editor, and Canvas has no JSON language. |
| codemirror-json-schema, about 293-312 KB | It needs a schema that doesn't exist, it loses the plain-language messages, and it pulls in markdown rendering. |
| Monaco | It captures Tab, needs workers, and is hundreds of KB. |
| jsonld.js, about 35 KB | The module accepts only the schema.org context, so there is nothing to expand. |
| Schema.org Blueprints, Schema.org Metatag (drupal.org) | Admin forms with tokens. There is no editor to reuse. |

Most of the 5,529 lines are product logic that no library has. They group
details by what a search feature needs. They steer types, and they give
plain-language problems that match the server's refusals. They offer typed
`{field.x}` and `{media.uuid}` link menus and `@id` linking, clean up
pastes, and keep drafts. Every form library breaks byte preservation. The
JSON tab stays a native textarea (custom/JsonView.tsx).

What the freeze means for 1.0: extension/src/custom/, src/Vocabulary.php
and the vocabulary command take bug, accessibility and wording fixes only.
A new feature, steering rule, check or vocabulary use needs a new
decisions.md item first. The freeze reopens after 1.0 for either of two
things:
- a CodeMirror 6 JSON tab as its own lazy chunk (about 95-125 KB of
  budget), after a pass with two screen readers and a seo-dialog spec
  change;
- a code editor that Canvas shares with extensions, if Canvas offers one.

Rejected:
- **Move the form and the vocabulary to `canvas_metatag_jsonld_form`.** The
  owner dropped that change (move-the-json-ld-form-to-its-own-module). Its
  own chunk (D6) gives the same bundle saving without a second module, a
  capability hook or moved specs.
- **Replace the editor with a bare JSON box.** It loses the typed field
  links, which no textarea can make discoverable. The owner kept the editor.

### D5. Where the editor stops: nothing outside custom/ imports it

Core uses these imports from custom/ today. Each one moves to the core file
it belongs with, and custom/ then imports it from there:

| Core file:line | Imports | Goes to |
|---|---|---|
| model.ts:10 | `set`, `value` from custom/doc.ts | new `extension/src/json.ts`: `Path`, the parse options, `tree()`, `value()` and `set()`, unchanged. doc.ts imports them from `../json` and keeps everything else. |
| model.ts:11 | `MODULE_IDS` from custom/validate.ts | Deleted (D7). `leaveOut()` (model.ts:401) takes the reserved ids as a parameter. `ChecksInput` gains `moduleIds`, which App.tsx:910 fills from `server.module_ids`, and checks.ts:2454-2458 passes it on. |
| checks.ts:32 | `emptyWords`, `linkedField`, `shapeNeed` from custom/sheet.ts | `linkedField` and `emptyWords` go to checks.ts, which already holds Checks' other words that the sheet reuses (`leftOutText`, `verdictText`). `shapeNeed`, `describeShape` and their `itemTypes` go to features.ts. `itemTypes` is private today (sheet.ts:81), and `itemTypeOf()` (sheet.ts:100-103, "Describe it here") stays in sheet.ts and still uses it, so features.ts exports `itemTypes` and sheet.ts imports it from `../features`. |
| components/SiteTab.tsx:12 | `detailLabel` from custom/project.ts | features.ts, with `words` and `GENERIC`, which it needs. project.ts imports them back. |
| App.tsx:32 | `draftKey`, `readDraft` from custom/drafts.ts | The whole file (87 lines) and its test move to `extension/src/drafts.ts`. Core needs only the key and the read, but the store is one unit: one prefix, one expiry and one sweep. |
| App.tsx:31, components/Output.tsx:10 | `CustomSheet`; type `CustomNode` | `CustomNode` goes to types.ts. `CustomSheet` is reached only through App.tsx's dynamic import (D6). |
| api.ts:1 | type `Vocabulary` | `Vocabulary`, `VocabType` and `VocabProperty` go to types.ts with the other payloads. custom/vocab.ts imports them back. |

features.ts was chosen because it is already "the verdicts of hand-added
items" and holds the search-feature words. A new module would hold four
small functions.

Type-only imports are moved too, although the bundler erases them. The
rule "nothing outside custom/ imports custom/" then needs no exception,
and a frozen folder has one way in.

check-patterns.mjs holds the line with one `RULES` entry and no file
allowed: a static import, a bare import or an `import()` of any path into
custom/ fails, except `import('./custom/CustomSheet')` itself. App.tsx is
not exempt, so a static `import { pretty } from './custom/doc'` there fails
too; allowing App.tsx whole would let it pull a helper into the opening
chunks unnoticed. A second `import()` of the sheet elsewhere is the chunk
rule's to fail (task 5.2): the sheet must be reached by exactly one
`import()`.

Rejected:
- **Keep the helpers in custom/ and allow these imports.** A static import
  pulls the module, and whatever it imports, into the main bundle. Measured
  today, sheet.ts imports clean.ts, doc.ts, project.ts and vocab.ts. The
  line would leak again on the next edit.
- **A shared/ folder.** It would be one more place for the same words. The
  core files above already own these meanings.

### D6. The sheet loads on first open, like the composer

App.tsx gets the loader that Value.tsx:81-97 uses for the composer,
copied as it is: a module-level promise, created on first use, that forgets
a failed fetch. `SheetHost` (App.tsx:1676-1679) renders the loaded
`CustomSheet` with the same props and key as today. Until the module is
there:
- Up to 150 ms nothing new is drawn, as with the whole view's loading state
  (design-system.md §6), so a quick load shows the sheet once and moves
  focus once.
- After 150 ms a `Sheet` shows the header with Back, and is given
  `focusBack`, so Back takes focus and Escape and Tab behave as on any sheet
  (Header.tsx:493-498 moves focus only when given `focusBack` or
  `focusTitle`; without one, focus would stay on the opener behind the
  sheet). Its body is a `role="status"` that says "Loading…".
- Its title is the name the opener gave the sheet (`sheet.from`), or
  "Add your own JSON-LD" for the own sheet and "Add details" for a node when
  the opener gave none. Output's openers pass exactly the loaded sheet's
  title (Output.tsx:241-243 builds "Add details to …" "named as the sheet
  is", and :382 passes "Add your own JSON-LD"), so on those paths the title
  does not change when the sheet loads. Only a Checks fix that opens a
  node's details (App.tsx:982) gives no name; on a load slower than 150 ms
  that title gains the node's name when the sheet arrives.
- On failure the body says "This sheet couldn't load. Reload the editor.",
  the composer's advice (Value.tsx:101) in this sheet's words. There is no
  retry button. Back and Escape close the sheet as any sheet does, and the
  rest of the dialog keeps working. Back is named and goes where the loaded
  sheet's would (CustomSheet.tsx `close()`): opened from Output, "Back to
  Output", on the opener, with the scope set back to the page for the
  site's organization; while Site has unsaved changes, "Back to Site
  settings", to Site; opened from "What this page is", back there;
  otherwise it closes the sheet. The status arrives empty and gets its
  words 100 ms later, since a live region that arrives holding its text is
  not read, and a load that fails at once would otherwise be silent. Because the loader forgets a failure,
  opening the sheet again does call `import()` again, but nothing promises
  that a browser fetches a failed module again, so the words never offer it.
- Every sheet's title (`.seo-sheet-header h2`) gets a 4 px left margin, an
  accessibility fix: Back's focus ring reaches 4 px out and, on this sheet
  where Back takes focus at once, covered the title's first letter. Any
  sheet's Back can hold focus, so the rule is not limited to this one.

Rejected:
- **"Try again".** The composer, which this copies, says "Reload the
  editor." and its test (compose.spec.ts:1171-1194) proves only the failure
  state. Browsers have kept a failed module fetch in the document's module
  map, so a second `import()` of the same URL may reject without a request;
  a retry that might do nothing is a promise the spec can't keep in every
  engine. It would also give one failure two phrasings, against
  design-system §7's one word per idea. Dropping it is less code.
- **`React.lazy` with `Suspense`.** It needs a class error boundary for the
  failed state, which is more code than the 15-line loader it replaces.
- **Fetch the chunk when Output opens, or when the dialog is idle.** Most
  openings never touch hand-added JSON-LD. Fetching it anyway puts the
  bytes back on every opening's network, and the budget would then measure
  nothing.
- **One shared loader helper for the composer and the sheet.** There are
  two callers of 15 lines each, and the composer would be touched with no
  change in what it does.

### D7. Reserved ids come from the server only

`SchemaGraph::MODULE_IDS` is the one list. The state route already sends it
as `module_ids` (src/Controller/ApiController.php:264), and the sheet
already passes `Object.keys(server.module_ids ?? {})` everywhere it mints or
checks an id (CustomSheet.tsx:287, :571, :582, :622, :675). The TypeScript
copy (custom/validate.ts:34) is deleted. `ids` becomes a required parameter
of `check()`, `reserved()` (validate.ts), `mint()` and `clean()`'s context
(clean.ts). PasteReview.tsx:112 builds its pattern from `server.module_ids`.
The vitest cases pass the ids from one constant in data.test-helper.ts.
That copy is test input, so it can't change what ships.

`module_ids` becomes required in `StatePayload` (types.ts:757), typed
`Record<string, 'home' | 'url'>`, and every `server.module_ids ?? {}` and
`server.module_ids?.` drops its fallback. With the TypeScript list gone, a
missing member would otherwise mean "no reserved ids" without a word:
`mint()` could hand out `#primary`, and `leaveOut()` would stop protecting
`#identity`. The server always sends it (ApiController.php:264), and tsc
then finds every caller and every test fixture that lacks it.

Rejected: **keep the copy with a test that compares it to PHP.** That is
more code than the copy, and it guards something no shipped code would
read any more.

### D8. Budgets live in extension/budget.json

```json
{
  "note": "Gzipped bytes at level 9. Raise a budget on purpose, in the change that needs it, with a history line.",
  "budgets": {
    "main": { "what": "main.js and the chunks it imports", "bytes": 0 },
    "composer": { "what": "the composer's chunk and the chunks it imports that the opening doesn't", "bytes": 46080 },
    "custom": { "what": "the hand-added JSON-LD sheet's chunk and the chunks it imports that the opening doesn't", "bytes": 0 },
    "css": { "what": "main.css", "bytes": 0 }
  },
  "history": [
    { "date": "YYYY-MM-DD", "change": "‹change id›", "budget": "main", "bytes": 0, "why": "‹one line›" }
  ]
}
```

- **main** is set to what the build measures after the move, plus 3 KB. The
  3 KB is the per-change grant that the comment at check-patterns.mjs:47-75
  already describes.
- **custom** and **css** are set to what is measured, plus 1 KB. The editor
  is frozen (D4), so the custom budget leaves room for fixes only. The CSS
  is measured and held, not trimmed (lighten-dialog-loading, after 1.0).
- **composer** keeps its 45 KB (design D10 of compose-values-from-fields).
- **history** carries the eight raises from the comment, one entry each.
  Each entry's date is its change's archive folder date, and its words are
  shortened from the comment. This change adds four lines: main lowered,
  custom and css added, composer carried over.

check-patterns.mjs reads the file and checks each budget. A budget whose
name matches no measurement, or a measurement with no budget, fails, so a
typo can't pass a budget unchecked. A lazy chunk is
found by its `import("./‹Name›-….js")` in main.js or in a chunk that main.js
imports, because the bundler may move App's code into a shared chunk. A
lazy chunk's size counts the chunks it imports that main.js does not. The
last line prints all four measurements against their budgets.

Rejected:
- **Keep the comment.** It is prose that nothing can check, and every
  stacked branch conflicts on it.
- **CSS as a printed figure only.** A number that nothing checks is the
  same as the comment.

### D9. Dead exports go, and Checks' count rule is called

`BracesIcon` (components/ui.tsx:199-214) and `settleList` (ui.tsx:310-…)
have no caller. `dirOf` (model.ts:646-650) is called only by its test
(model.test.ts:620-627). All three are deleted. `countIssues`
(checks.ts:247) is Checks' rule for which issues count ("The issues that
count"), and ChecksSheet.tsx:240 writes the same filter again only to
compare its length with 0. ChecksSheet calls `countIssues(issues) === 0`
there instead, so the rule lives in one place and its tests stay. The
header's pill (Header.tsx:378-379) counts fix and improve with its own
filters; that is a different count, and this change leaves it alone.

### D10. Where this is written down

- decisions.md: one new item at the end, item 22. The alpha1 changes append
  theirs in build order: close-deferred-proposals 19, package-for-drupal-org
  20, suggest-profiles-instead-of-following 21,
  keep-hand-added-json-ld-literal-and-apart 22, mark-the-headless-contract 23,
  ready-the-first-release 24. None is ever renumbered. The item records D1, D4
  and the reopen conditions.
- README.md, the "Add details" paragraph: "Other brace text, such as
  `{title}`, is output as written."
- ARCHITECTURE.md §7: the preparer sentence loses "fixed names (`{title}` …)
  are filled anywhere in a text (`Values::fillFacts()`)" (:901-902). §17's
  test table (:1762) credits `extension/src/custom/*.test.ts` with the draft
  store and the JSON set and value tests; those move to the core row,
  which names drafts.test.ts and json.test.ts. §19's file map gains
  `extension/src/custom/` (the hand-added sheet: its own chunk, nothing
  outside it imports it, frozen for 1.0) and `extension/budget.json`.

## Where the plan and the code differ

- The plan says to REMOVE the requirement "The fixed names". It is a
  scenario of "Custom nodes can point at the module's nodes, never replace
  them" (structured-data spec, about :351-354), and a MODIFIED block can't
  drop a scenario. So the delta modifies that requirement: "The fixed
  names" keeps its name and now says each name is emitted as written, and
  "A search action" keeps the braces.
- The plan misses the TypeScript copy of the fill in CustomSheet.tsx:542-547
  (D2). It also misses the `facts` context in src/Resolver.php:1102-1103 and
  its doc at src/SchemaGraph.php:721, which exist only for `fillFacts`.
- The plan moves doc.ts's `lineOf` and `pathAt` to core. They were there for
  the core JSON box of the dropped submodule change, and no core file uses
  them, so they stay in custom/.
- The plan doesn't list App.tsx:32's import of custom/drafts.ts. Without
  moving the draft store, App.tsx would still import custom/ statically
  (D5).
- The imports in api.ts:1 and Output.tsx:10 are type-only. They are moved
  anyway (D5).
- Added details pass through the same preparer, so they change too. The
  plan names only hand-added items.
- The bundle budget is at check-patterns.mjs:76, which matches the plan.
  The review's verifier note said :78.
- Every other reference was confirmed as the plan states it: Values.php:78
  and :883, SchemaGraph.php:2043, ui.tsx:199 and :310, model.ts:646,
  checks.ts:247, the six core importers, and the 5,529 lines.

## Risks

- **A development site used a name.** Its output shows braces. Task 1.2
  diffs the demo site's heads before and after, and the PR body names what
  changed.
- **A chunk removed by a module update while the dialog stays open.** The
  sheet says "This sheet couldn't load. Reload the editor.", and the editor
  has to be reloaded, as with the composer.
- **A development site's cache.** Until `drush cr`, its heads keep the old
  filled text (D3). The PR body says so.

## Review decisions

A critique of this change (2026-12-13) was applied: the SchemaGraphTest
helper keeps its `$facts` parameter (task 2.2), the after-picture rebuilds
the cache once (D3, task 9.6), the address advice narrows its exemption
(D2), `wholeName` uses the server's patterns (D2), the loading sheet takes
`focusBack` and the opener's name (D6), `module_ids` is required (D7), the
custom/ rule lets only the sheet's `import()` through (D5, narrowed in
review), and `itemTypes` is exported (D5).
The spec wording, the doc places, the test cleanups, translations in the
pictures and the decision number follow it too. Points taken differently or
not taken:

- **Spike "Try again" first, and keep it if Chromium fetches again.** No
  spike: "Try again" is dropped outright (D6). A Chromium spike would not
  settle Firefox or WebKit, where editors open the same dialog (the
  composer's spec already runs in both), and the fallback the critique
  names is less code and one phrasing whatever a spike shows.
- **Title the loading sheet exactly as the loaded one, by moving the title
  rule into core.** Not taken. The rule needs the node's name, which comes
  from `moduleLabel()` and the parsed module node (CustomSheet.tsx:53 and
  :111-124): about 30 lines of the frozen sheet. The critique's other
  option, the opener's own label, is taken. It matches on every Output
  path. The one gap, a Checks fix (App.tsx:982) on a load slower than
  150 ms, is accepted and named in D6.
- **Prove the after-picture with 2.4's kernel case.** Taken in part. The
  kernel case proves the braces. site-4 can't hold a test edit, so the
  after-picture proves the rebuild by its cache-miss headers instead (task
  9.6).
- **Header.tsx's pill.** Left alone, as the critique advised (D9).
- **The first open of the sheet waits for one request.** On the farm site
  it is one small file from the same host. The loading state covers a slow
  network.
