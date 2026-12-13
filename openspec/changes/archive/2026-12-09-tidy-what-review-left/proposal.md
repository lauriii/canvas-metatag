# Proposal

## Why

The product owner asked to "address all feedback" from the demo recording.
Stacked changes did most of that (keep-links-in-structured-text,
find-dates-as-pages-write-them, one-place-for-page-seo). Their reviews left
four findings open that this change closes. Each one was reproduced or found
in the code before this proposal was written. A fifth finding, keyboard focus
after the Profiles follow menu, belongs to follow-every-profile-link, which is not
merged, and stays with it.

The demo site and its recorder were later taken out of the module, so
this change's demo parts (the recipe config, the recorder and the
`demo-site` spec) did not land with it.

1. **A "D…" tag.** In the SEO dialog on the Event template of the demo site,
   the Title box at rest shows its "Default" tag cut to "D…" beside "Latte
   art evening". The recording shows it. The cause is in
   `extension/src/styles.css`. Since read-address-fields, `.seo-linked-leaf`
   has `flex: 0 0 auto; max-width: calc(100% - 20px)`. The 20 px leaves room
   for the link icon in a stacked box, where the tag is as wide as the box.
   In a one-line box (`[data-inline]`) the tag is only as wide as its own
   words, so the leaf is always 20 px narrower than its text. A linked tag
   loses 4 px, because its icon and gap take 16 px of the 20. Every one-line
   box has this problem: the search Title, the social Title, "Stop showing
   after" and Other tags' Content and Address. The value-links spec already
   asks for this ("the box MUST show the whole tag 'Default' and cut only
   the title"), but no test measured it.
2. **Two date matcher edge cases** (`dateOnPage()` in
   `extension/src/checks.ts`), both reproduced through the real function:
   - (a) "Friday 12 – Saturday 13 February 2027" does not count for the
     12th. A day-first range allows only a space between its two days, so a
     weekday there breaks it. Finnish, German, French, Spanish and Portuguese
     ranges written the same way miss as well, and so does a range in digits
     ("12.–13.2.2027"), which has no second day at all.
   - (b) A false pass. `normal()` turns "18:30" into "18 30", and "30" then
     reads as a day. "Doors 18:30 · March 12, 2027" counts for the 30th of
     March, and so do "18:30 March 2027" and "March 18:30, 2027". The same
     reading hides the 12th in "Doors 18:30 · February 12", which
     ARCHITECTURE.md §18 lists as a known gap.
3. **phpcs errors.** phpcs reports 15 errors module-wide, and CI does not
   allow them (`_PHPCS_ALLOW_FAILURE: '0'`). Each is a blank last line in a
   demo recipe config file: the 14 `canvas.content_template.node.*.yml`
   files and `canvas.page_variant.halla_site.yml` each end in two newlines.
   No script in the repository writes these files. The recipe README's
   refresh steps edit them by hand. The extra line comes from saving
   `drush config:get` output to a file: on the demo site that output ends in
   a blank line. Nothing documents against it.
4. **The recorder publishes every draft.** `publishAll()` in
   `scripts/demo-video/record.mjs` presses "Select all changes" in Canvas's
   review panel. A draft the scene did not make is published with the scene's
   change. The recorder clears drafts of pages, templates and the page
   template before it records, but not drafts of content items, regions or
   the brand kit. Its snapshot does not cover those either, so publishing one
   cannot be undone. `tests/e2e/fixture.ts` `publishAll()` does the same. The
   tests' sandboxes do hold unrelated drafts: a sandbox lives for a whole
   spec file, most tests leave their edits unpublished, and the fixture's
   own comment says "A change left by an earlier test can make the count
   look ready". A later test's publish then publishes those edits too.

   Reading the recorder against the changes found nothing else stale:
   `foldPageSeo()` is gone, and `openPage()` already waits for Page data's
   one line.

## What Changes

- **One-line boxes keep their tag whole.** A tag up to three fifths of the
  line shows whole, and a long value is what gives way, down to the two
  fifths it always keeps. Today's cap is two fifths, which cuts "Summary"
  and "Tickets" at 200 % zoom. A wider tag, such as a label of two words in
  a narrow box at 200 % zoom, is still cut at its end, with the whole tag
  in the box's tooltip and description. Stacked boxes are unchanged.
- **Dates.** A day-first range may have a weekday before its second day
  ("Friday 12 – Saturday 13 February 2027"), in every locale the check
  reads, and a day-first range in digits counts for its first day too
  ("12.–13.2.2027"). A time's hours and minutes ("18:30", "18.30") are never
  a day. Nothing else is loosened. The known gap "Doors 18:30 · February 12" closes
  and leaves ARCHITECTURE.md §18.
- **phpcs reports 0 errors.** The 15 files lose their blank last line. The
  recipe README says how to export a template without bringing the line
  back.
- **Publishing selects one change.** The recorder and the e2e fixture
  publish only the change of the page or template on screen: its row in the
  review panel, never "Select all changes". Any other draft keeps waiting
  for review while the scene or test runs. The recorder still clears the
  drafts of pages, templates and the page template before and after a
  recording, as today. Both helpers are renamed `publishShown()`. A `--dry`
  run of every scene on the demo site shows that the recorder still matches
  the UI.

## Not needed, and why

- **No change to head output, stored values or Canvas integration.** Every
  finding is in the dialog's layout, a client-side check, committed YAML whitespace or test tooling.
- **No new dependency, no update hook, no new Canvas internal.** The review
  panel's labels ("Select change ‹label›", "Select all changes in ‹group›")
  are test tooling's reliance, like "Select all changes" today. They are not
  module code, so ARCHITECTURE.md §11 gains no row.
- **The phpcs warnings** were not part of the finding. This change adds none
  outside `openspec/`: its own specs' long lines are warnings, as every
  change's are.

## Out of scope

- The queued changes in `openspec/changes`: none is implemented, and none is
  broken. make-value-sources-clear removes the value-links requirement this
  change modifies (see Sequencing).
- Keyboard focus after an unchanged Follow in Site › Profiles. Review found it
  in follow-every-profile-link, which the product owner chose not to merge
  now, and its test builds on that change's follow menu; the fix goes with
  that change.
- Other date writings the finding did not name, such as "12 and 13 February"
  or month-first ranges with weekdays. A loosening needs its own case.
- Labels wider than three fifths of a one-line box: they stay cut at their
  end. Any more of the line would leave the value a few letters. A new
  layout for them is make-value-sources-clear's, which replaces every
  box.
- No README non-goal is reopened.

## Decisions this relies on

- Product owner: "address all feedback"; "immaculate"; least code that works.
- The value-links spec's existing scenario "A long title at rest" (the whole
  tag "Default") is the bar for finding 1.
- The demo-site spec: a recording "MUST leave no Canvas draft behind". This
  change narrows that to what the recorder clears (drafts of pages,
  templates and the page template), which is what it does, and adds that it
  publishes nothing it did not make.

## Sequencing with make-value-sources-clear

That queued change REMOVES the value-links requirement "A box keeps one
layout per kind of field", which this change MODIFIES. This change archives
first: the removal then removes the modified text, and its replacement
("The source control fits narrow fields") makes its own layout rules. If
make-value-sources-clear archives first, this change drops its value-links
delta before archiving, and task 6.5 checks that the replacement keeps a
short source whole. No other queued change touches the requirements changed
here.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `value-links`: a one-line box keeps a tag of up to three fifths of the line
  whole.
- `seo-checks`: a day-first range may have weekdays or be written in
  digits, and a time's digits are never a day.
- `demo-site`: the recorder publishes only the change of the page or
  template a scene shows.

## Impact

- `extension/src/styles.css` (one rule for the leaf of a one-line box) and
  the built `extension/dist`.
- `extension/src/checks.ts` (`wordsOf()` gains weekday names,
  `dateOnPage()`'s ranges, a `normalDates()` normaliser used for dates only)
  and `checks.test.ts`.
- `recipes/canvas_metatag_demo/config/*.yml` (15 files, one blank line each)
  and `recipes/canvas_metatag_demo/README.md`.
- `scripts/demo-video/record.mjs` and its README.
- `tests/e2e/fixture.ts` (`publishShown()`) and its 11 callers in
  `compose`, `page`, `schema-address`, `template-complex`, `tags` and
  `template` specs. New Playwright steps go in `template-complex.spec.ts`
  and `page.spec.ts`.
  The long-event test in `template-complex.spec.ts`, which failed on the
  base branch, reads a sub-field's whole label in the link menu ("Description
  › Summary", not its path alone).
- `ARCHITECTURE.md` §18 (the date gap goes) and `README.md` (the date
  paragraph).
