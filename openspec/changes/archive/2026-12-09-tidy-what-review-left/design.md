# Design

## Context

See proposal.md for the four findings and where each was found. Each one is
small and has its own cause, so each decision below stands alone. The rule
for all of them is the least code that works, with nothing loosened that a
spec does not ask for.

## Decisions

### D1. A one-line box sizes its tag to its words

Today (`extension/src/styles.css`):

```css
.seo-linked-leaf { flex: 0 0 auto; min-width: 0; max-width: calc(100% - 20px); }
.seo-linked-box[data-inline] .seo-linked-tag { flex: 0 0 auto; max-width: 40%; }
```

The leaf's percentage resolves against the tag. In a stacked box the tag
stretches to the box's width, and the 20 px is the room for the icon and
the gaps beside a leaf that would otherwise take all of it. That is what
read-address-fields wanted, and it stays. In a one-line box the tag's width
is its content's (it is a flex item with `flex-basis: auto`), so the leaf's
`max-width` always ends 20 px short of its own text, whatever room the box
has. That cut gives "D…".

The fix is one rule and one value, for one-line boxes only (the path is
already hidden there):

```css
.seo-linked-box[data-inline] .seo-linked-tag { flex: 0 0 auto; max-width: 60%; }
.seo-linked-box[data-inline] .seo-linked-leaf { flex-shrink: 1; max-width: none; }
```

- The leaf is then as wide as its words, and the tag is too. The tag keeps
  `flex: 0 0 auto`, so it is never squeezed by a long value, and the value
  (`flex: 1 1 auto; min-width: 0`) is what is cut at its end, as today.
- The tag's cap moves from two fifths of the box to three: the value always
  keeps two fifths, a floor under the value in place of the cap the brief
  found too tight. It stays a `max-width` on a tag that never shrinks,
  rather than a `min-width` on the value with a tag that may: flex shrinks
  items in proportion to their width, so a long value would then take a
  share of the tag and cut even "Default".
- A tag wider than three fifths of the box is capped there. Its leaf
  shrinks inside it, so it is cut at its end with the ellipsis
  `.seo-linked-tag > span` already gives, beside its link icon. The whole
  tag stays in its `title` and in the box's description (`boxSaid()`).
- A one-line box's tag is "Default" or a field's label: "Default · from
  ‹field›" belongs to Description and Image, whose boxes are stacked.
- Measured on the demo site at 200 % zoom (a 234 px frame): the search
  Title's main part wraps below its ending and gives its tag about 116 px
  of room at its default, 102 px once linked. The narrowest one-line boxes
  are "Stop showing after" and Other tags' Content and Address, 190 px
  wide, with 85 px of room. "Default" is about 42 px at 12 px weight 500;
  a linked label needs 16 px more for its icon and gap. So every label of
  one word fits everywhere: "Tickets" needs 58 px, "Summary" 71 px, and
  so do "Link text" (66), "Site name" (74), "Listing line" (79) and
  "Ticket price" (84). Cut in Other tags at 200 % zoom, as R1 accepts:
  "Last updated" (92), "Page address" (95), "Date as shown" (101) and
  "First published" (102), whole in the Title box. A German or Finnish
  word up to about 69 px of text ("Tiivistelmä", 79 with its icon) fits
  in the narrowest box; "Zusammenfassung" (126) is cut in every box at
  200 % zoom, and whole at 420 px.

The `[data-inline]` boxes, each covered by the proof (task 1.2): the
search Title's main part (`Value.tsx` `TitleField`), the social Title, "Stop
showing after" and Other tags' Content and Address (`oneLine`). The last
three are boxes only when linked or when a row exists, so the proof links
them first. make-value-sources-clear will replace every box. Until then
they must be right.

### D2. Dates: weekdays inside a range, and a time is one word

**(a) A weekday before a range's second day.** `wordsOf(locale)` also
collects the locale's weekday names, from `Intl.DateTimeFormat(locale,
{ weekday: 'long' })` and `'short'` over seven days, `normal()`ised. It keeps
the names that are letters and spaces (`/^[\p{L} ]+$/u`, the test it already
applies to connectors), so Portuguese "sexta-feira", which `normal()` makes
"sexta feira", stays. A name that is also a month word stays too (Spanish
and Italian "mar"): a weekday is read only directly before a later day
number, where it cannot be the month. `either()` escapes each as a literal. `dateOnPage()`'s `later`
(the optional second day of a day-first range) may then start with one
weekday name:

```
(?: (?:‹weekday›) )?0?‹day+1…31›‹ordinal›
```

Only a weekday may stand there. It is not any word, so "Room 12, floor 13
February 2027" still does not count for the 12th. "Room 12, Saturday 13
February 2027" now does: a number may already stand before a day-first date
as the start of a range ("Room 3, 12 February 2027"), and a weekday before
its second day is what this change allows. It joins the accepted looseness.
The range's first day needs nothing new, because a form is anchored at the
day and a weekday before it is just a word before.

The day-first digit form takes the same `later`:
`0?${day}${later} 0?${month} (?:${year}|yy)`. A range in digits, common in
Finnish and German ("12.–13.2.2027", "pe 12.–la 13.2.2027"), then counts for
its first day, as one in words does. Its last day already counted. "Room 3,
12.2.2027" counts for the 3rd, as "Room 3, 12 February 2027" does.

Covered by vitest: "Friday 12 – Saturday 13 February 2027", "Fri 12 – Sat 13
Feb 2027", "Friday 12th – Saturday 13th February 2027", "perjantai 12. –
lauantai 13. helmikuuta 2027" (fi), "Freitag, 12. – Samstag, 13. Februar
2027" (de), "vendredi 12 – samedi 13 février 2027" (fr) and "viernes 12 –
sábado 13 de febrero de 2027" (es), "sexta-feira, 12 – sábado, 13 de
fevereiro de 2027" (pt), "lun. 12 – mar. 13 de feb. de 2027" (es), "lun 12 –
mar 13 feb 2027" (it), "12.–13.2.2027" and "pe 12.–la 13.2.2027" (fi) for
the 12th, and "quinta-feira, 11 – sexta-feira, 12 de fevereiro de 2027" (pt)
for the 11th, whose two-word weekday stands before the second day. Each
stays missed for the 14th, and for the 12th in 2026.

**(b) A time's digits are never a day.** The cause is that `normal()` turns
"18:30" into two numbers. The fix is a normaliser for dates only, used where
`checks()` builds `dateShown` and by the tests:

```ts
/** normal(), with a time of day as one word ("18:30" → "18h30"): its digits are never a day. */
export const normalDates = (text: string) =>
  normal(text.replace(/(?<![\p{L}\p{N}.])(\d{1,2})[:.]([0-5]\d)(?!\.?\d|\.\s\d\d)/gu, '$1h$2'));
```

- It looks like French "18h30", which the check already reads as one word
  that is no day.
- `[:.]` covers "18:30" and the Nordic and German "18.30". The negative
  lookahead keeps "12.02.2027" a date (a dot and a digit follow), and so is
  the lookbehind on its "02.20". It also keeps "12.11. 2027" and "12.11.
  27" dates (a dot, a space and a year of four or two digits follow), while
  "Doors 18.30." stays a time. The lookahead applies to "18:30" as well:
  "18:30. 2027" stays "18 30 2027", as before this change, which a page
  hardly writes.
  "12.2.2027" has one digit after its first dot, so it is no time.
- After a letter it is left alone. "2027-02-12T18:00" stays as it is, and
  the ISO form keeps matching "12t18".
- `onThePage()` and every other text comparison keep `normal(facts.text)`:
  only dates read times.

It is not named `dateWords`: `readback.ts` already exports a `dateWords()`
that writes a date for messages, and `checks.ts` imports it.

Results, from a prototype of (a) and (b) run against the current function
(a scratch copy, not committed). "Doors 18:30 · March 12, 2027", "18:30
March 2027", "Doors 18:30 March 13", "March 18:30, 2027", "Sat 18:30 · March"
and "13 March 18:30 2027" no longer count for the 30th of March. "Thu 18:30
March 2027" no longer counts for the 18th, and "klo 18.30, 12. maaliskuuta
2027" (fi) does not count for the 30th. "Doors 18:30, 30 March" and "18.30
30.3.2027" still count for the 30th. "Doors 18:30 · February 12" now counts
for the 12th, because its "30" was what blocked the month-first form. So the
known gap closes, its vitest assertion flips, and ARCHITECTURE.md §18 drops
it. Every case in the existing found, missed and accepted-looseness lists
keeps its result.

Also accepted: a day and a month written with dots and no year ("1.12.")
now read as a time. The digit forms need a year, so the check never read it
as a date. Nothing is lost.

The prototype was run again after review, with the weekday filter, the
digit range and the tightened lookahead, on every case this design names
and on the existing found, missed and accepted lists. Only the known gap's
result changes. "Doors 18:30 · 31 March 2027" still counts for the 31st,
and "12.11. 2027" and "12.11. 27" for 12 November, as today.

### D3. phpcs: one newline at the end, and where it comes from

The 15 files lose their last, blank line. The file contents are otherwise
unchanged, so the recipe applies exactly as before.

Where the line comes from was checked while writing this design. On the
demo site, `drush config:get canvas.page_variant.halla_site > file` (read
only) writes a file that ends in `\n\n`. Drush prints the YAML, which
already ends in a newline, and then adds one more. Drupal's own file storage
(`drush config:export`) writes one. So the recipe README's "When Mercury or
Canvas changes" gains one sentence. To take a template or the page template
from a site, export it with `drush config:export` and copy the file, leaving
out `uuid` and `_core`. A file saved from `drush config:get` ends in a blank
line, which phpcs rejects, and CI allows no phpcs errors. The refresh steps
there edit `component_version` values in place, which keeps each file's
ending.

Rejected: a `.gitattributes` or an editorconfig rule. The repository has
neither, and phpcs in CI already fails on the blank line. The README is
where the refresh steps are.

### D4. Publishing the change on screen

`publishShown(page)` replaces `publishAll()` in `tests/e2e/fixture.ts` and
in `scripts/demo-video/record.mjs`. The recorder is plain JavaScript and
cannot import the fixture, so it keeps its own copy, as today.

1. The entity on screen comes from the editor's URL, matched by its prefix:
   `/canvas/editor/canvas_page/(\d+)(?:/|$)` is `canvas_page` `{id}`, and
   `/canvas/template/node/([^/]+)/full(?:/|$)` is `content_template`
   `node.{bundle}.full`. So a selected component (`…/component/{id}`) and
   a template with no preview id (`/canvas/template/node/venue/full`) read
   the same. Any other URL throws.
2. Wait as today until the trigger counts every change the server holds
   (`/canvas/api/v0/auto-saves/pending`, entries `data` or bare). Also wait
   until those changes hold one entry with that `entity_type` and
   `entity_id` (compared as `String()`: a page's id can come as a number),
   and take its `label`.
3. Open the panel as today. In the group whose "Select all changes in
   ‹group›" names the entity type ("Pages", "Content templates";
   `getGroupLabel()` in Canvas's review utils), tick the one row whose
   checkbox is "Select change ‹label›". If none or more than one row has
   that label, throw: the helper never guesses. Canvas starts the panel with
   nothing selected after each navigation (`useState([])` in
   `PublishReview.tsx`), but the selection survives closing and reopening
   it within one page load. So before ticking, expect the publish button to
   read "No items selected", and throw otherwise.
4. Expect "Publish 1 selected" and press it. Then wait until the pending
   changes no longer hold the entity and still hold every other pointer
   they held before. "All changes published!" shows only when nothing is
   left, so it is no longer the signal.

The recorder logs the label it published and how many changes it left
waiting. On a demo site that is 0.

Changing the fixture: the finding's condition holds (the proposal says
why). Every current caller has exactly one page or template on screen, and
each test publishes only its own work (task 6.1 rereads each one). So the
tests should keep passing, and a test can no longer publish an earlier
test's leftover edit.

### D5. The recorder still matches the UI

There is no mode that runs the scenes without a browser. `--only=S05,S06,S08`
would run the publishing scenes alone, but the scenes before them set up
what they show, so `--dry` (no video, quarter-length pauses, a screenshot at
every caption) with all scenes is the dry run of the scene logic. The recorder snapshots the site settings,
every content template and every Canvas page, restores them and clears
drafts at the end, and says so in its log. It runs on the demo site alone
on the box: no Playwright, no other browser, and the database checked first
by the Drush wrapper the recorder is given (`DEMO_DRUSH`), which stops on
exit 99. It publishes for real on the product owner's preview site, so a
failed restore stops the task: the snapshot stays in `‹out›/snapshot.json`,
and once the database is back the next run restores from it first ("snapshot:
kept the one from an earlier run"). The shots are checked for the changes' UI: Page data's one
line, the Checks scene ending at "Nothing to fix" with no profile row, and
the Title box's whole "Default" tag in the Events scene.

## Risks / Trade-offs

- **R1. A long field label is cut at three fifths of the line.** The whole
  label is in the tooltip and the description, and make-value-sources-clear
  will lay out every box anew. At 200 % zoom that is a label of two words
  or more in the narrowest boxes ("Page address" in an Other tags row), or
  one long word ("Zusammenfassung"). The value beside it keeps two fifths
  of the line, so a long label never leaves the value only an ellipsis.
  Giving the tag more than three fifths would leave the value a few
  letters.
- **R2. `normalDates()` reads every `d:dd` or `d.dd` not followed by a dot
  and a digit as a time.** A score "3:12" or a price "€12.30" is then no
  day, so it can only remove a false match. It can also unblock a
  month-first date that a number used to hide, as "Doors 18:30 · February
  12" shows. That is correct: those digits were never a day.
- **R3. `publishShown()` relies on Canvas's review panel labels.** A Canvas
  change to "Select change ‹label›" or to the group labels fails it loudly
  in every publishing test, just as a change to "Select all changes" does
  today. It never publishes the wrong change.
- **R4. Weekday names from `Intl`** are as complete as the browser's locale
  data, like the month names already are.

## Review decisions

From the critique of this change, applied:

- The demo-site scenarios now promise only what the recorder does. It still
  deletes every draft of a page, template or page template before and after
  a recording. What it leaves waiting is a draft it never clears (a content
  item, a region, the brand kit), and another page's draft only during the
  scene.
- Weekday names are kept when they are letters and spaces, so Portuguese
  "sexta-feira" counts (D2 a).
- `normalDates()`'s lookahead keeps "12.11. 2027" a date (D2 b), and,
  after the review of the implementation, "12.11. 27" too.
- Day-first ranges in digits ("12.–13.2.2027") reuse `later` (D2 a), rather
  than staying a recorded gap: one token closes the same bug in its digit
  form.
- "Room 12, Saturday 13 February 2027" and "Room 3, 12.2.2027" join the
  accepted looseness.
- D1 first shipped the one leaf rule and kept the tag's two-fifths cap.
  The review of the implementation then measured "Summ…" and "Tick…" at
  200 % zoom, against the brief's "a short tag word is never cut". Of its
  two ways out (a floor under the value, or the product owner's sign-off on
  the cut), the floor was chosen: the brief is the product owner's word,
  and the floor is one value. The cap is now three fifths, so the value
  keeps two (D1). No field is relabelled for the proof: "Page address" in
  an Other tags row is already wider than three fifths at 200 % zoom, so it
  is the long label, and the Title linked to Summary is the one-word label
  that must stay whole. The proof's threshold is the cap itself, measured
  on the box's content width.
- The proof links "Stop showing after" and an Other tags row before it
  measures, and resets them.
- `publishShown()` matches the editor URL by prefix and compares ids as
  strings, and checks "No items selected" before it ticks.
- The phpcs gate is 0 errors and no new warnings outside `openspec/`.
- The page test discards About's draft after it asserts.
- D5 names `--only` and what to do when a restore fails.

Rejected: none.
