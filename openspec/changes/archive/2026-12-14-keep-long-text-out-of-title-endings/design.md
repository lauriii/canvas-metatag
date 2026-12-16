# Design

## Context

See proposal.md for the finding and its cause. The bar is the least code
that works: the dialog and the server should agree on one rule, and that
rule should be the one "Add a field to Title" already follows.

Facts checked in the code before writing this. Line numbers are at the base
commit, "Tidy what the review left open (#23)".

- `Ending` (`extension/src/components/Value.tsx:1445`) builds its entries at
  `:1502-1504` and filters out every disabled entry and every fact. Its menu
  rows (`:1508-1516`) set no `disabled`, so a disabled entry would still be
  pickable if it got through.
- `entriesFor()` (`extension/src/values.ts:736`) marks `long` only when
  `form === 'line'` (`:780` for the Description fact, `:806` for a field).
  Passing a `form` also changes three other things. The facts become
  `TEXT_FACTS` (`:754`). A row that gives words counts as the place's kind,
  so a date or a number fits (`:789`). Item notes are dropped (`:822`).
- `rowOf(lookup, value)` (`values.ts:407`) gives a stored source's row, with
  its `long` flag. `TOO_LONG = 'Too long for a title'` (`:655`).
  `entriesIn(entries, 'add' | 'replace')` turns `long` into `TOO_LONG` for a
  part of a composition (`:904-905`). `levelOf()` puts every disabled entry
  in the fold, the menu's last row (`:1083`). `foldLabel()` names it
  (`:1086-1097`). LinkMenu shows a row's `disabled` in place of its second
  line and makes it unpickable (`LinkMenu.tsx:181`, `:623`).
- "Long" is formatted text: a row with `html`, which is a `processed` or
  `summary_processed` expression (`src/Sources.php:705-740`). The server
  sends it to the dialog as `long` (`src/Resolver.php:490-491`), and
  `Sources::fits()` leaves it out of the `line` form (`Sources.php:321-327`).
  The Description fact is long text too: `Values::parts()` refuses it in a
  title-like composition (`Values.php:1784`), and value-links "In text,
  dates and numbers fit" says "long text (a field or the Description fact)".
- `Values::value()`'s source case (`src/Values.php:1722-1730`) checks a
  whole link with `$accepts($item, $composes ? 'words' : $kind, $path)`. The
  ending never composes (`Values::composes()`), so it is checked as `text`.
  A composition's parts at a title-like place are checked as `line`
  (`:1778-1785`). Its fact case (`:1714`) lets a template's ending be any
  text fact, the Description fact included.
- The template write's `accepts` (`src/Controller/ApiController.php:787-788`)
  also lets through a source already stored at that place, but only while
  the type can no longer read it in words.
- When `Values::clean()` refuses a value, `putDraft()` (`ApiController.php:852`)
  runs `carry()` (`:980-1037`), which keeps any refused value sent back
  exactly as the draft or the stored entity holds it. draft-writes "A write
  is validated as a whole" requires that.
- On the dev site's demo Event, the rows with `html` are Description,
  Description › Summary, Venue › About the café (and its Summary) and Hosts
  › Biography (and its Summary). Summary (`string_long`) is plain text with
  lines, and Starts is `date` only. No template there stores a `title_end`
  (checked with an entity API read through the wrapper).
- In the test fixture (`tests/src/Fixture/ComplexContent.php:115-150`), the
  Event's Description, Venue's About the venue and Person's Biography are
  all `text_with_summary`, so the ending's fold on "Every Event" holds six
  entries: each body and its Summary.

## Decisions

### D1. The ending marks long text in its own entries

A small `endingEntries()` in `values.ts`, next to `entriesIn()`, gives the
ending's entries at template scope:

```ts
/**
 * The title ending's entries on a template: the type's text fields. The
 * ending is title-like but never composes, so long text waits in the last
 * row with its reason; nothing else that does not fit is offered.
 */
export const endingEntries = (lookup: Lookup, label: string): Entry[] =>
  entriesFor('title_end', 'text', 'template', lookup, label)
    .filter((one) => 'source' in one.value && !one.disabled)
    .map((one) => (rowOf(lookup, one.value)?.long ? { ...one, disabled: TOO_LONG } : one));
```

`Ending` calls it in place of its own `entriesFor(…).filter(…)`.
`entriesFor()` and `entriesIn()` do not change. It lives in `values.ts`
rather than inline in `Ending` so that vitest can test it without rendering
the dialog.

Rejected: **pass `form: 'line'` to `entriesFor()`**, as PLAN.md proposes.
The ending is not a composition, and the form does more than mark long
text. Starts (a date) and Ticket price (a number) would become pickable
endings. The server checks the ending as `text` and would refuse them on
save, and the head reads the ending in the `text` form
(`Values.php:970-971`), where a date field gives nothing. The menu would
offer endings that fail.

Rejected: **mark `long` in `entriesFor()` at the path `title_end` and run
the result through `entriesIn(…, 'add')`**, this change's first draft. It
puts a one-place special case in a generic function, and `'add'` means
adding a part to a composition, which the ending never is.

Rejected: **a new `entriesFor()` parameter.** It would be one more argument
on a function that already takes nine, for one place.

### D2. Long text waits in the last row with its reason

`endingEntries()` keeps the field entries that fit, then gives each long
one `TOO_LONG` (`entriesFor()` never sets that reason itself without a
`form`). `Ending`'s menu rows carry `disabled: entry.disabled`, so
LinkMenu shows "Too long for a title" and the row can't be picked. Its
LinkMenu also takes the link menu's `levelTitle`, so the opened last row is
headed "Can't be linked here" (`Value.tsx`, the link menu's own LinkMenu);
without it the heading would be the level's key, `#fold`. With
nothing typed, the long entries leave their levels (Venue, Performers) for
the fold, which every link menu has. With all of them text, `foldLabel()`
names it "‹n› fields that can't be linked here". A filter finds them after
the entries that fit, with their reason.

- Rejected: **leave them out entirely**, as the menu does with dates and
  images. An editor looking for Description would find nothing and no
  reason. "Add a field to Title" already teaches the fold and its words.
- Rejected: **fold every entry that does not fit** (dates, numbers, images,
  hidden fields) with its reason, as the title's link menu does. That widens
  this change into what each menu shows, which is make-value-sources-clear's
  and name-sources-on-every-field-kind's job. value-links says the ending
  offers "the type's text fields". Long text is text, so folding it with a
  reason stays inside that sentence.

### D3. "Long" means formatted text and the Description fact, as everywhere else

The rule uses the `long` flag the server already sends: a formatted text
field and its summary. On the server the Description fact counts too, as it
does in a title-like composition. The ending's menu offers no facts at
template scope, so the dialog needs nothing for it. Plain long text
(`string_long`, such as Summary on the demo Event) stays offered, as it is
in "Add a field to Title" and as `Sources::fits('line')` allows.

That leaves a known gap, recorded in proposal.md (Out of scope) with its
follow-up: as the ending, plain long text is read whole, not fitted, so a
very long one still crowds out the page's title. The root fix is a cap on
the ending's share in `Values::title()`, which changes head output for
every source and needs its own case. The reason's words show the same gap:
the filter "summ" offers Summary and greys out Description › Summary as
"Too long for a title", though on the demo event both hold one sentence.
The reason stays the one "Add a field to Title" gives; a reason naming
formatted text would be wrong for the Description fact, which it also
covers there. Change 27 takes the example with the gap.

- Rejected: **by the previewed item's length.** The menu offers the same
  fields for every item of the type. A short body on one event says nothing
  about the next.
- Rejected: **also by field type `string_long`.** The ending would then
  differ from the title's own composer, and the type alone does not say a
  field is long (a short note is `string_long` too). The ending's cap is the
  fix that covers it without a second definition of long text.

### D4. The server checks only the ending, in both forms

`Values::value()`'s source case gains one arm after the kind check:

```php
$accepts !== NULL && !$accepts($item, $composes ? 'words' : $kind, $path) => self::FIELD,
// The ending is title-like but never composes: no long text either.
$path === 'title_end' && $accepts !== NULL && !$accepts($item, 'line', $path) => self::FIELD,
```

The `text` check keeps dates and numbers out, as today. The `line` check
keeps formatted text out, as it does for a part of a title. The refusal is
the one every unoffered field gets, "Choose a field from the list.", and it
lands on the Title field, which shows `title_end`'s errors
(`Value.tsx:1720`, `also={['title_end']}`).

The fact case's condition on the ending gains the Description fact, on
write only:

```php
&& ($path !== 'title_end' || ($scope === 'template' && ($item !== 'description' || $accepts === NULL)) || $item === 'site');
```

It is refused with the fact case's own message, "Choose a value from the
list.", as any fact that does not fit a place. `$accepts === NULL` is read
mode, which the head (`Resolver.php:232`), `putDraft()`'s stored values and
`carry()` use: there a stored Description-fact ending is read as before, as
a stored long field link is (the source case checks `line` only when
`$accepts` is given). Without it, read mode would drop such an ending: the
head would fall back to the site's ending, and the next dialog save would
lose it instead of carrying it (D5).

- Rejected: **check whole links "at `titleLike()` paths as `line`"**, as
  PLAN.md words it. Read literally, that is wrong about the code in two
  ways. `Values::titleLike()` is true for every path not ending in
  `description`, so it covers dates, images and addresses, and the `line`
  form would refuse an image link. Narrowed to places that compose, it
  would refuse a whole link of long text as the title's main part, the
  social title or a title-like detail. dynamic-values "A long text in a
  composition gets the room left" allows that ("Alone, it MUST give what a
  link to it gives today"), and the head reads it as an excerpt cut to the
  title's room. The ending is the one place where long text goes in whole
  and pushes the page's own words out (proposal, Why). Changing the other
  places is a separate decision.
- Rejected: **read the ending in the `line` form and check only `line`.**
  That would make dates and numbers valid endings, which widens the ending
  instead of fixing it.

### D5. An ending already linked to long text stays until it is changed

No update hook, no fallback in the head, no new exemption in `accepts`. A
template that already holds such an ending keeps it, a field link and the
Description fact alike: read mode checks neither (D4).
The head output of such a template does not change. Its next write through
the dialog sends `title_end` back unchanged; `Values::clean()` refuses it,
and `carry()` keeps it, because it is sent back exactly as stored. The write
succeeds with no error, and the head keeps the body in every title until an
editor picks another ending. draft-writes "A write is validated as a whole"
requires that carry, so that the other fields stay savable and an Undo can
go back to what is stored. A different long source, or the stored one moved
elsewhere, is refused.

The only visible sign is the menu: it opens on its fold (`startOf()` finds
the current entry there), where the current ending says "Too long for a
title". That is accepted before the first release. No release has shipped,
and the dev site holds no ending at all, so the case exists only on a
development site.

PLAN.md's risk note says such a site "loses it silently". That is wrong
about the code: nothing drops the value. The real outcome is that it keeps
it silently.

`ApiController::broken()` (`:906-956`) deliberately does not flag a stored
long ending. Its comment says it reads values "as saving reads them", and
for the ending saving now also checks `line`; but its reason `kind` would
tell the editor the field "no longer gives text", which is wrong for a body
that still gives text.

- Rejected: **refuse it even when sent back unchanged.** That breaks the
  draft-writes rule above, and every other field on the template would stay
  unsavable until the ending changes.
- Rejected: **treat it as broken in the head or in `broken()`.** That is new
  reading code, with new words, for a state no release has.
  validate-seo-config (change 15) checks imported configuration.

### D6. Where the tests go

- **vitest** (`values.test.ts`, the existing "the menu of a place that
  composes" fixture): `endingEntries()` gives Body `TOO_LONG`, and
  `levelOf()` puts it in the fold. Starts is not in the result (a date is no
  ending), which is the guard against D1's first rejected alternative.
  Performers › Title fits.
- **PHPUnit unit** (`ValuesTest`): a long source in `accepts()` that fits
  `text` and `words` but not `line`. It is refused as the ending, and so is
  the Description fact. The long source is still accepted whole as the title
  and as the description, and the Author fact as a template's ending.
- **PHPUnit kernel** (`ComposeTest`, the complex Event fixture with a real
  vocabulary), through the real `accepts` closure with its stored-source
  exemption and reference hop:
  - in `testState()`, an ending linked to Performers › Title is accepted,
    and then one linked to Description is refused with 422 while the draft
    keeps the Performers ending; then the title and the description, newly
    linked whole to Description, are accepted;
  - in `testStoredSourceAsPart()`, a stored ending linked to Description is
    carried when sent back unchanged, and a different long source is
    refused.
- **Playwright**: `template-complex.spec.ts` (project `complex`), not
  `template.spec.ts` as PLAN.md lists. The Article fixture has no formatted
  text field: `CanvasMetatagTestSetup::createContent()` gives it Summary
  (`string_long`), Byline and Hero image. The Event fixture's Description is
  `text_with_summary` (`tests/src/Fixture/ComplexContent.php:135`).

## Risks

- **Bundle budget.** The change adds a few dozen bytes to the core chunk.
  `check-patterns.mjs` fails if it crosses the budget.
- **The fold's words.** "‹n› fields that can't be linked here" is the
  existing label for a fold of text entries. It is plain enough, and each
  row says why. Changing fold labels is change 26's.
- **A stored long ending is kept silently** (D5). Only a development site
  can hold one.

## Review decisions

From the review of this change's first draft.

- **Read mode dropped a stored Description-fact ending** (second review).
  Accepted, the code rule rather than the wording: the fact is refused on
  write only (D4), so the head, `carry()` and Legacy read it as before, as
  they read a stored long field link. ValuesTest's case keeps it in read
  mode, and ComposeTest carries it when sent back unchanged.
- **The keyboard-opened fold hid its first row** (second review). The
  link menu's peek nudge measured from the list's top, not from under the
  pinned Back row, and scrolled the active first row under it. Fixed in
  `LinkMenu.showActive()`: the guard measures from below the pinned rows
  (the list's `scroll-padding-top`, which the pinned steps and Back set).
  The e2e test opens the fold with End and Enter and checks the first row
  sits below Back.
- **D5 was wrong about carry.** Accepted. D5 and the proposal now say a
  stored long ending is carried, not refused, and ComposeTest pins it.
  `broken()` is left as it is, said in D5.
- **The Description fact as the ending.** Accepted. The fact case refuses
  it at `title_end`, with a unit case and a THEN line in the dynamic-values
  delta.
- **Plain long text still crowds out the title.** Accepted in part. It is
  recorded in proposal.md as a known gap with its root fix and a named
  follow-up (change 27). The cap in `Values::title()` is not built here: it
  changes head output for every site, the site's own ending included, and
  needs its own head-output requirement and snapshots. That is more than
  alpha1's "S" for this finding, and lock-outputs-before-splitting (change
  10) should be in place first.
- **The kernel test proved nothing through the real `accepts`.** Accepted.
  `testState()` now PUTs the Performers ending before the refused write.
- **The e2e check could not fail at the top level.** Accepted. The test
  opens the Venue level and counts the six entries of the fold.
- **The spec citation in D4.** Accepted: it cites dynamic-values "A long
  text in a composition gets the room left".
- **`Ending` at `:1444`.** Accepted: `:1445`.
- **The `titleLike()` doc edit.** Accepted: dropped.
- **A simpler home for the dialog change.** Accepted, with one difference.
  The mapping the review proposed is used, but in a small
  exported `endingEntries()` in `values.ts` rather than inline in `Ending`,
  so that the vitest case tests the code that ships instead of leaving it to
  the e2e test alone.
- **`broken()`'s comment.** Accepted as a sentence in D5; the comment is not
  changed, since `broken()` reads composing places exactly as saving does
  and the ending is the one deliberate exception.

From the third review, of the built change.

- **`endingEntries()` marked before it filtered.** Accepted: it filters,
  then marks (D1), since `entriesFor()` never sets `TOO_LONG` itself.
- **No test kept another text fact as a template's ending.** Accepted:
  ValuesTest accepts the Author fact there, the new condition's other side.
- **The accepted half of "Long text as the title ending" was unit-only.**
  Accepted: `testState()` PUTs the title and the description newly linked
  whole to Description, through the real `accepts`.
- **Tasks 4.2 and 4.3 had evidence older than the final code.** Accepted:
  both were redone on the final build, and the pending auto-saves checked
  as admin.
- **"Too long for a title" next to the same words, offered.** Recorded, not
  re-worded (D3): proposal.md's Out of scope gives the exact example, and
  change 27 takes it with the plain-long-text gap.
- **Box-specific detail in the change's text.** Accepted: it says "the dev
  site" and gives paths, not hosts.
