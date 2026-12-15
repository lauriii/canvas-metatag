# Proposal

## Why

The deep review before the first release found three problems with
hand-added JSON-LD ("Code › Add your own JSON-LD" and "Output › Add
details"). The product owner settled them on 2026-12-13: the editor stays
custom and in core, and the untyped names go.

1. **A second brace language.** compose-values-from-fields removed
   `{title}`-style names from typed values: they were untyped, and a typo
   did nothing without a word. Hand-added JSON-LD still fills nine of them
   anywhere in a text: `{title}`, `{description}`, `{site}`, `{sep}`,
   `{url}`, `{author}`, `{published}`, `{modified}` and `{image}`
   (`Values::FILLED` at src/Values.php:78, `Values::fillFacts()` at :883,
   called from `SchemaGraph::preparer()` at src/SchemaGraph.php:2043). Any
   other brace text stays as written. So `{title}` is filled and `{Title}`
   is not, and nothing says which is which. The README says "braces are
   text". No part of the dialog ever offered these names, and the README
   never documented them. The sheet's list sentences fill them too
   (extension/src/custom/CustomSheet.tsx:542-547), so the dialog repeats
   the rule. (Review findings: second-brace-language.)
2. **The editor can't be frozen.** The hand-added sheet is 5,529 lines
   outside tests, in extension/src/custom/. All of it ships in the bundle
   that every opening of the dialog loads. Six core files import from it:
   App.tsx, api.ts, model.ts, checks.ts, components/Output.tsx and
   components/SiteTab.tsx. There is no line where the editor stops. The
   owner keeps it as it is for 1.0: custom, in core, with no new features.
   A freeze needs that line. (hand-added-jsonld-editor,
   structured-data-surface-too-big.)
3. **The bundle has 1 KB of room, and its history is a comment.** The
   budget in extension/check-patterns.mjs:76 is `297490 + 3 * 1024`. The
   current build leaves 1,014 bytes of it. Eight raises are recorded as
   prose in one 30-line comment, and CSS has no budget at all. Four exports
   are dead or used only by tests: `BracesIcon` (components/ui.tsx:199),
   `settleList` (ui.tsx:310), `dirOf` (model.ts:646) and `countIssues`
   (checks.ts:247). ChecksSheet.tsx:240 repeats `countIssues`'s rule.
   (dead-ts-exports, build-ratchet-and-generated-files.)

## What Changes

- **Braces in hand-added text are text.** `Values::FILLED` and
  `Values::fillFacts()` go. `SchemaGraph::preparer()` gives back a plain
  string unchanged, and the `facts` context that existed only for it goes
  too (src/Resolver.php:1102-1103). Whole-value `{field.‹name›}` and
  `{media.‹uuid›}` names fill exactly as they do today. The same rule holds
  for added details, which pass through the same preparer. The sheet's list
  sentences read values as the output gives them: only a whole field or
  media name, by the server's own patterns, reads as what fills it. The
  sheet's "use the full address." advice stops exempting every value that
  starts with `{`, an exemption only `{url}` and `{image}` needed, so a
  stored `"url": "{url}"` is flagged instead of going out silently. A
  value holding a field or media name keeps its own advice, and a value
  the page gives instead keeps only its "comes from the page" note.
- **One cause, one problem.** With `{url}` and `{image}` now flagged, a few
  places said the same thing twice. Each is a fix the freeze allows (design
  D2): in added details, advice on a value the page gives instead is left
  out, the entries of a list included. Above a list of several items, a
  problem names its item ("#b · image: use the full address.", or
  "Item 3 · …" for an item with no `@id`), so it no longer reads as the
  list's own. The server's "Use a full address" check skips an address
  that holds a field or media name, which Checks already lists as "This
  name is only filled when it is the whole value.", and a sheet row no
  longer also says "The same name on every ‹type›" for it. A problem that
  a row shows under its box is no longer also listed above the form after
  a switch from JSON.
- **The editor gets its own chunk.** App.tsx loads `CustomSheet` with a
  dynamic import the first time either sheet opens, the way Value.tsx loads
  the composer. A slow load shows the sheet's header, named as its opener
  names it, with Back focused and "Loading…". A failed load says "This
  sheet couldn't load. Reload the editor.", as the composer does.
- **Nothing outside custom/ imports custom/.** The few helpers core uses
  move into core files: the JSON read and set helpers go to a new
  `extension/src/json.ts`, the draft store to `extension/src/drafts.ts`,
  the detail and shape words to `features.ts`, the empty-fill words to
  `checks.ts`, and two types to `types.ts`. The TypeScript copy of the
  module's ids (`MODULE_IDS` in custom/validate.ts) is deleted. Reserved
  ids come from the state's `module_ids`, which the server already sends
  and which becomes a required member of the state's type.
  check-patterns.mjs enforces the line: no file outside custom/ imports
  from it, and main.js reaches the sheet only through one dynamic import.
- **Budgets in one file.** A new `extension/budget.json` holds the main,
  composer, hand-added sheet and CSS budgets in gzipped bytes, with a dated
  history that replaces the comment. check-patterns.mjs reads it. The main
  budget goes down by what the sheet took out, and the CSS gets a budget
  for the first time. Nothing in the CSS is trimmed.
- **Dead exports go.** `BracesIcon`, `settleList` and `dirOf` (with its
  test) are deleted. ChecksSheet.tsx uses `countIssues()`.
- **The decisions are recorded.** A new decisions.md item records four
  things. No form or editor library is used, and the survey's sizes are
  given. The JSON tab stays a native text box. The editor is frozen for
  1.0, and the item says what would reopen it. The untyped names are
  removed. The README says that braces in hand-added text are text.
  ARCHITECTURE.md §7 and §19 follow the code.

## Impact

- **Output.** A site whose hand-added JSON-LD or added details use one of
  the nine names now outputs it as written. Example: a search action's
  `{url}?q={search_term_string}` must now be written with the full
  address. No release has shipped, and no part of the dialog offered the
  names, so the only sites affected are development sites. The PR body
  says so, and says that such a site needs a `drush cr` after updating:
  there is no update hook, so cached heads keep the old text until then.
  Every other page's head is byte-identical (tasks 1.2 and 9.6).
  Typed values, compositions and whole-value field and media names don't
  change.
- **Storage and updates.** Nothing changes. There is no update hook and no
  config change, and stored text stays as written.
- **Dialog.** Once the sheet is open, the visible changes are: the address
  advice on a value such as `{url}`; no address advice on a value the page
  gives instead; a problem above a list of several items prefixed with its
  item ("#b · …"); and the fixes of "One cause, one problem" above. Every
  sheet's title moves 4 px right, so a focused Back's ring stays clear of
  it (design D6). Opening the dialog downloads less: the editor's code is
  fetched the first time one of its sheets is opened.
- **Specs.** structured-data: "Custom nodes can point at the module's
  nodes, never replace them" is modified, and "Braces in hand-added text
  are text" is added. seo-dialog: "Hand-added items are listed as
  sentences" and "Problems name the line, the path and the fix" are
  modified, and "The JSON-LD sheets load when first opened" and "A JSON-LD
  sheet that can't load says so" are added. seo-checks: "Hand-added links
  that can't fill are listed" is modified.
- **Files.** src/Values.php, src/SchemaGraph.php, src/Resolver.php;
  extension/src/{App.tsx, api.ts, model.ts, checks.ts, features.ts,
  types.ts, json.ts, drafts.ts, styles.css}; extension/src/components/{Output,
  SiteTab, ChecksSheet, ui}.tsx; extension/src/custom/*;
  extension/check-patterns.mjs; extension/budget.json; README.md;
  ARCHITECTURE.md; openspec/decisions.md; tests (listed in tasks.md).
- **Dependencies.** None added and none removed.

## Out of scope

- Any new feature in the editor, including a code editor library for the
  JSON tab (decisions.md records when that could reopen).
- Any change to `{field.x}` or `{media.uuid}` output, the server's
  refusals, or the 32 KB limit.
- Splitting Radix Themes' stylesheet. This change only measures the CSS
  and gives it a budget.
- An independent structured-data validator in CI
  (check-verdicts-against-validators).
- No README non-goal is reopened.

## Decisions this relies on

- Owner, 2026-12-13, decision 2: keep the JSON-LD editor, in core. Remove
  the untyped names, load the editor as its own chunk, and record the "no
  library" decision. No new editor features before 1.0.
- Owner, 2026-12-13, decision 11: remove the untyped `{title}`/`{url}`
  names, because no UI ever offered them.
- decisions.md item 17: "No composition inside hand-added JSON-LD;
  whole-value names only". This change finishes that rule.
- decisions.md item 11: Form and JSON over one stored text, kept as
  written. Unchanged.

## Sequencing

This change builds on package-for-drupal-org. After that change,
extension/dist is no longer committed, index.html has moved to src/, and
check-patterns.mjs has been edited. This change rebases onto it, edits the
budget part of check-patterns.mjs and adds one RULES entry. Its banner on every output
(package-for-drupal-org D9) is part of what this change measures.
close-deferred-proposals lands earlier and frees `return-policy` and `group`
in custom/validate.ts's `MODULE_IDS`; this change then deletes that list, and
the server's `module_ids` no longer hold the two either.
suggest-profiles-instead-of-following lands just before this one and edits
SiteTab.tsx, model.ts and checks.ts, so this change's import moves start from
its result. ready-the-first-release cuts the README later, and it must carry
this change's README sentence over. decisions.md items go in build order:
close-deferred-proposals 19, package-for-drupal-org 20,
suggest-profiles-instead-of-following 21, this change 22,
mark-the-headless-contract 23, ready-the-first-release 24. Never renumber.

Opened on its own against main. The change was built on the stack above, but
it merges onto main without any of them. On main extension/dist is still
committed, so the commit carries the rebuilt dist (the sheet's own chunk
among it) and index.html's new `?v=`. `SchemaGraph::MODULE_IDS` on main still
holds `return-policy` and `group`, so the vitest list in data.test-helper.ts
(`MODULE_ID_ANCHORS`) holds them too, and the vitest and PHPUnit cases that
free them stay with close-deferred-proposals. decisions.md gets item 22
alone; items 19-21 come with their own changes.
