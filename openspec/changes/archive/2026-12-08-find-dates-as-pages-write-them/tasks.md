# Tasks

Work through these in order. Run PHPUnit one class at a time, and Playwright
one spec at a time with one worker. Never run Playwright and a browser session
together. Every step on the farm site ends with the demo site as it was: no draft
left, no setting changed.

## 1. Find the date however the page writes it

- [x] 1.1 Replace `dateForms()` in `extension/src/checks.ts` with
  `dateOnPage(value, text, locales)`, exported and pure, as design D1
  describes.
  - It matches whole tokens of the normalized text, with the forms of the
    D1 table: a later day before the month, a connector word, an optional
    year (but never another year, also after a connector), year first, and
    digits in either order.
  - A month that follows a day does not start a month-first date, and a
    month-first day followed by am or pm is a time.
  - Month names come from `formatToParts` with `calendar: 'gregory'` and
    `numberingSystem: 'latn'`, are `normal()`ised, kept when they contain a
    letter, and dropped when two months share them. English adds "sept".
    Connector words are the letters-only literal parts of the long style.
  - Names and connectors are cached per locale, the compiled expression per
    day and locales, in the module scope.
  - The time is never compared.

  Verify with a `checks.test.ts` table test that replaces "finds dates four
  ways", for a start of `2027-02-12T18:00:00+02:00` with locales
  `['en']` unless a row names others:
  - These must be found: every writing on the "finds" list in design D1,
    including "12/02/2027", "2/12/2027", "12–14 February 2027",
    "12-14 Feb 2027", "February 12–14, 2027", "February 12, 18:00",
    "12 de febrero de 2027" (`es`), "12 de fevereiro de 2027" (`pt`), and
    "Sept 12, 2027" for `2027-09-12`; "12th of February 2027", "the 12th
    of February", "2027-02-12T18:00"; a number before a month-first date
    with its year ("Tickets $15 · February 12, 2027", "Volume 3 …",
    "Doors 19:00 · …"), "Jan 30 – Feb 12" and "February 5, February 12 and
    February 19, 2027".
  - These must not be found: "Friday 12 February 2027" for the 2nd,
    "22 February 2027", "12 February 2026", "12 de febrero de 2026"
    (`es`), "12 March 2027", "Ref 112 Feb 2027", "12 tháng 3, 2027" (`vi`),
    "12–14 February 2027" for the 13th, "Fri 12 February · 18:00" and
    "February 12, 18:00" for the 18th, "Friday 12 February · 1 pm" for the
    1st, "13/02/2027" for 2 March, "12th of February 2026" and "Tickets
    $15 · February 12, 2026"; another year after a range end, a list, a
    month or a time: "February 12–14, 2026", "Feb 12 - 14, 2026",
    "February 12 and 19, 2026", "Feb 12 & 13 2026", "February 12 – March 3,
    2026", "February 12, 6 pm, 2026" and "12 February, 18:00, 2026".
  - "Doors 19:00 · February 12" is found: "00" is not a day.
  - "February 12–14, 2027", "Tickets $15 · February 12–14, 2027" and "Jan
    30 – Feb 14, 2027" are found for the 14th, and "the 20th of May 2027"
    (`en-GB`) for 20 May 2027, but not "the 20th of May 2026".
  - Assertions pin the accepted looseness: "Page 12, February issue"
    passes, "12/02/2027" passes for 2 December, "Room 3, 12 February
    2027" for the 3rd, and "Fri 12 Feb 26" for 2027. One pins the known
    gap: "Doors 18:30 · February 12" is not found.
  - The table passes `normal()`ised text, as `checks()` does.
  - One assertion that `fa` and `th` among the locales still find
    "12 February 2027".
- [x] 1.2 Pass the locales: `dateLocale(input.ui)` first, then
  `input.langcode`, the keys of `input.languageNames` and `en`, with
  duplicates removed. Use `dateOnPage()` for a date detail and for a date
  field inside a composition.

  Verify with `checks.test.ts`:
  - `setDateLocale('en')` and langcode `en` (an English site with no
    country): an Event whose page shows "Friday 12 February 2027,
    18.00–20.30" gets no `schema-not-on-page:startDate`.
  - `setDateLocale('en-FI')` and langcode `en` (the reported finding's
    locale): the same page gets no issue either.
  - With `languageNames` holding `fi`, "perjantai 12. helmikuuta 2027" is
    found. Without `fi` it is not.
  - A composed name "Title · Starts" whose page shows "Fri 12 February ·
    18:00" gets no issue for the name.

  Reset the date locale in `finally`.
- [x] 1.3 Read `time` elements. `PageFacts.times?: string[]` holds the
  `datetime` attributes of the `time` elements inside the `<main>` that
  `readFacts()` takes its text from (else the body), at most 50. A date counts
  as found when `dateOnPage()` finds it, or when one attribute names the same
  day, as design D2 describes:
  - only attributes matching the D2 pattern are read: a date, optionally a
    `T` or a space and `hh:mm`, optional seconds and fraction, and an
    optional `Z` or `±hh:mm` / `±hhmm`; everything else is ignored;
  - a date-only attribute, or one with no offset, is compared as written;
  - a date and time with an offset is moved to the value's offset;
  - when the value has no offset, it is moved to the site's time zone
    (`input.site.timezone`); with none known, the attribute's day is taken
    as written.

  Verify with:
  - `host.test.ts`: `time` elements inside `<main>` are read and one outside
    it is not; the list is capped at 50; there is no `datetime` attribute
    and no `<main>`.
  - `checks.test.ts`:
    - `2027-02-12T16:00:00Z` and `2027-02-12T16:00:00+00:00` are found for
      `2027-02-12T18:00:00+02:00`, and so is `2027-02-12 16:00Z`;
    - `2027-02-11T23:30:00Z` is found for a `+02:00` value on the 12th and
      not for a `-05:00` value;
    - `2027-02-12` is found for a date-only value;
    - in `Europe/Helsinki`, `2027-07-30T22:30:00Z` is found for a start
      typed as `2027-07-31T01:30` and for `2027-07-31`, and not for
      `2027-07-30T01:30`;
    - `PT2H` and `2027-02` are ignored;
    - a time element naming another day is not found;
    - the text "2027年2月12日" with a matching `time` is found, and without
      one it is not (the known gap).
  - A row in ARCHITECTURE.md §11 (task 4.2).

- [x] 1.4 Playwright for the date, in `schema.spec.ts` (coupled project).
  The test site is English with no country.
  1. On the Checks page, set its heading through Canvas's component form
     (`selectComponent()` on the heading, as `page.spec.ts` does for
     Pricing) to "Friday 19 June 2027, 19.00–21.30".
  2. `writeDraft()` an Event starting `2027-06-19T19:00`. Before the
     heading changes, the stage's line says "Couldn't find the date June
     19, 2027 on this page"; after, the stage's line and Checks have no
     "Couldn't find the date".
  3. Move the start to `2027-06-09T19:00`. Checks and the stage's line list
     "Couldn't find the date June 9, 2027 on this page" to improve, and the
     Starts field shows the same words.
  4. Restore the heading and the draft.

  Verify with `pw.sh <log> --project=coupled schema.spec.ts`.

## 2. One way of writing a date

- [x] 2.1 "Couldn't find the date …" names the day it looked for, with no
  time: `dateWords(value.slice(0, 10), input.ui)`. A date field of a
  composition is named `‹tag› (‹dateWords of its day›)`.

  Verify with `checks.test.ts`:
  - `setDateLocale('en')`: "Couldn't find the date May 12, 2027 on this
    page" for `2027-05-12T18:00`, and the field's inline issue carries the
    same message;
  - `setDateLocale('en-GB')`: "Couldn't find Starts (12 May 2027) on this
    page" for a composed name;
  - `readback.test.ts`: the read-back of the same start is "May 12, 2027,
    18:00" under `en`;
  - `setDateLocale('en-GB')`: an Event at `2027-02-02` whose page shows
    "Friday 12 February 2027" gets "Couldn't find the date 2 February 2027
    on this page" to improve.
- [x] 2.2 `dateLocale(ui)` in `readback.ts` becomes `serverDates ?? ui`: no
  `en-GB` special case.
  - Update `readback.test.ts` "writes dates one way, as the fields do" to
    set the locale it means (`en-GB` for "19 June 2027, 19:00").
  - Its "Nothing usable" case now expects "June 19, 2027".
  - Update every `checks.test.ts` expectation that relied on the fallback
    to set `setDateLocale()` explicitly, and reset it in `finally`.

  Verify with `npm run verify`.
- [x] 2.3 `Controls.tsx` `dayName()` names a special day in
  `dateLocale('en')` with a short month and the Gregorian calendar, one
  line, as design D3 says. No prop is added.

  Verify with:
  - a vitest for `dayName` (exported for the test, or through the
    component's existing test), giving "Dec 24, 2026" under
    `setDateLocale('en')`, "24 Dec 2026" under `setDateLocale('en-GB')`
    and the year 2026 under `setDateLocale('th-TH')`;
  - Playwright `schema-kinds.spec.ts`, its special-day steps (line 281
    today), expecting the test site's words. The test site has no country,
    so these are "Dec 24, 2026 status" and "Dec 24, 2026".
- [x] 2.4 A special day already listed says so (design D8): under the add
  row, "‹dayName› is already listed.", describing the date input, 6 px
  under it as any field's guidance, while "Add a special day" stays
  disabled.

  Verify with Playwright `schema-kinds.spec.ts`, after the special day is
  added: the same date again leaves the button disabled, and the input's
  description is "Dec 24, 2026 is already listed.".
- [x] 2.5 A date retyped keeps its time (design D8). One hook,
  `useDayInput()` in `Field.tsx`, holds the stop date's uncontrolled date
  input; Starts' `DateInput` in `SchemaTab.tsx` uses it too. A year under
  1000 (the year being typed) is not stored, and on blur the input shows
  the stored date again.

  Verify with Playwright `schema.spec.ts` (the date test of 1.4): typing
  "06062027" into Starts with the keys gives `2027-06-06`, its time box
  keeps 19:00, and the draft stores `2027-06-06T19:00`. `tags.spec.ts`
  (the stop date) and `host-contract.spec.ts` (a typed date) stay green.

## 3. Phones wrap the description, and the module's own text fits

Section 3 is committed on its own (task 6.3), so it can be reviewed or
reverted apart from the date work.

- [x] 3.1 `LIMITS.description.phone` in `extension/src/model.ts` becomes
  `{ px: 340, lines: 3 }`. Nothing else in `meter()` or `truncate()`
  changes.

  Verify with `model.test.ts`. "meter states" drops "70 characters: over
  the phone limit of 680 px" and instead pins, with the 10 px fake:
  - 70 characters fit on both;
  - a description wider than 920 px but within three wrapped 340 px lines
    is `long` with `where: 'desktop'`;
  - one past both is `where: 'both'`.

  `checks.test.ts`'s `description-long` cases (about 150 characters, which
  is 1500 px with the fake) must still list the row.
- [x] 3.2 `previewText()` cuts at the shorter of the desktop and the phone
  cut, as design D5 says, for both kinds. When the text cannot be measured
  it keeps its character cut.

  Verify with `model.test.ts`:
  - `previewText('description', …)` keeps a 90-character description whole;
  - a description between one desktop line and three phone lines ends with
    `meter()`'s `after` words and "…";
  - a title between 580 px and 2 × 340 px ends with "…" where `meter()`
    says.

  Update any preview test that pinned the phone-only cut of a title.
- [x] 3.3 The description field's meter follows Checks for derived text
  (design D6). `descriptionMeter(view, text, measurer)` in `model.ts` gives
  `meter()` no measurer while `derivedDescription()` of the view holds (the
  call `description-long` makes in `checks.ts`), at page and template scope
  alike, so the focused field shows its count only. `SearchTab.tsx` calls
  it for the description at both scopes.

  Verify with `model.test.ts`, through `view()`: a derived 158-character
  description is `unmeasured` with 158 characters at page scope and at
  template scope; typed (live on a page, an edit on a template), the same
  text is `long`. The field shows a count only, and never "May be cut off
  after", for an `unmeasured` meter (`Field.tsx`); the Search view has no
  render test harness, so the helper's test is the proof.
- [x] 3.4 `LONG_ROOM` becomes 145 in `src/Values.php` and
  `extension/src/values.ts`.

  Verify with:
  - `values.test.ts` line 514's bound becomes 145;
  - PHPUnit `ValuesTest` (its "Free delivery." case), with its bound set to
    145 if it pins one;
  - `SchemaGraphTest` if it pins the composed length;
  - PHPUnit `ValuesTest::testComposedDescriptionFitsTheRoom()`:
    `Values::LONG_ROOM` is 145, and a 900-character body plus " Free
    delivery." composed with it ends with " Free delivery." within 145
    characters.
- [x] 3.5 The shipped search prompt
  (`modules/canvas_metatag_ai/config/install/ai.ai_prompt.canvas_metatag_search__default.yml`)
  asks for "description: 120 to 145 characters". A new
  `modules/canvas_metatag_ai/canvas_metatag_ai.post_update.php` holds
  `canvas_metatag_ai_post_update_search_prompt_length()`: it reads the
  shipped prompt from that file, derives the previous text by putting
  "120 to 155" back, and sets the shipped text on the
  `canvas_metatag_search__default` prompt only when its prompt equals the
  previous text exactly. It returns one plain sentence saying which
  happened.

  Verify with:
  - unit `ShippedConfigTest`, with a new assertion that the shipped
    search prompt holds "120 to 145 characters";
  - a kernel test (in `PromptsTest`, or a new `PromptUpdateTest`): the
    previous text is replaced, an edited prompt is kept, and a missing
    prompt does not fail;
  - kernel `PromptsTest`, which stays green;
  - phpcs on the yml and the post-update file.
- [x] 3.6 Playwright, in `page.spec.ts` (coupled project), on the Pricing
  page:
  - Type the 110-character pour-over description from the spec scenario.
    On focus the field says "Fits in results". The search preview shows the
    whole text, with no "…". Checks has no "Shorten the description".
  - Type a 180-character description. The field says "May be cut off
    after", the preview ends with the same last words and "…", and Checks
    lists "Shorten the description" as good to know.
  - Restore the page's description, so the later specs start as before.

  Verify with
  `pw.sh <log> --project=coupled page.spec.ts` and `npx tsc --noEmit` in
  `tests/e2e`.

## 4. Docs

- [x] 4.1 README, where Checks are described (the structured-data part
  near "text that is not on the page"). Add one short paragraph: a date is
  found however the page writes it, including a range, digits in either
  order and a `time` element; the time of day is not compared; a date not
  found is named in the site's date words; the limits are a page in a
  script without spaces, Korean, and digits other than 0–9, unless the
  page uses `time`, and a date shown outside the page's main region.

  Where the README speaks of description length, say that the desktop
  line is the limit, that phones wrap, and that the description the module
  writes is not measured as the editor's.

  Verify that the paragraphs name only what the code does, and run the
  cspell job's word list.
- [x] 4.2 ARCHITECTURE.md:
  - §7 "Search features and the report": "dates four ways" becomes "dates
    as the same day in any common writing, or a `time` element
    (`dateOnPage()`)".
  - §11 JavaScript table: the preview iframe row also names the `datetime`
    of `time` elements in `<main>`.
  - §18: the known gaps of design Risks: no-space scripts, Korean,
    non-ASCII digits, `<main>` only, and the editor's own timezone for a
    date printed without a `time` element.
  - The section that describes the dialog's length guidance, if one
    exists, names the three phone lines, the preview's shorter cut and the
    145-character composed room.

  Verify by reading the docs against the code.
- [x] 4.3 The demo recipe needs no change. Confirm it:
  - `recipes/canvas_metatag_demo/recipe.yml` and the base recipe's comment
    give `en-gb` for the copy's spelling, its dates' words and `og:locale`,
    never for Checks;
  - `recipes/canvas_metatag_demo/README.md` says the same;
  - no content was written to suit the date check.

  If any line says the language is there to make Checks pass, reword it to
  the real reason. Verify with a grep of `recipes/` for "check" near
  "date" or "British".

## 5. On the farm site (the demo), one browser session

Read only: no setting is changed on the demo.

- [x] 5.1 Run `drush.sh cr`. Then open the Brew guide template in the real
  dialog, previewing Cone pour-over:
  - Checks has no "Shorten the description".
  - The description field, focused, says "Fits in results".
  - The search preview shows the whole text, ending "Clear, sweet and
    quick.", with no "…".

  Take a screenshot of each. Close the dialog without changing anything,
  and leave no draft.
- [x] 5.2 Open the Event template, previewing Latte art evening. Checks
  and the stage's line have no "Couldn't find the date". Take a screenshot.
  Leave no draft. (The no-country case is proven by task 1.4 on the test
  site and the en-FI case by task 1.2; switching the demo's language
  would not reproduce it, because its nodes are en-gb.)

  If `drush.sh` exits 99, stop and report: never retry with plain drush or
  mysql.
- [x] 5.3 The demo video recorder `scripts/demo-video/record.mjs` still
  matches the UI.
  1. Grep it for every text this change alters: "Shorten the description",
     "Couldn't find the date", "May be cut off", a special day's name, and
     the search preview's description cut. None is expected.
  2. Run `node scripts/demo-video/record.mjs --dry --only=S06,S08` with
     `DEMO_BASE_URL` set to the farm site and `DEMO_DRUSH` set to its
     `drush.sh` wrapper. S06 waits for "Nothing to fix" in Checks,
     and S08 composes an event's title and shows its search preview.
  3. Read its dry screenshots, and confirm from its log that it restored
     the site and left no draft.

  Do not run this alongside Playwright.

## 6. Integration

- [x] 6.1 Run, in this order:
  - `npm run verify` in `extension`: tsc, vitest, forbidden patterns, and
    the build to `dist`. The bundle budget is raised only if needed, with
    its note.
  - `npx tsc --noEmit` in `tests/e2e`.
  - PHPUnit `ValuesTest`, `ShippedConfigTest`, the prompt post-update
    kernel test, then `PromptsTest`.
  - phpcs.
  - `openspec validate find-dates-as-pages-write-them --strict`, then
    `openspec validate --all --strict`.
  - `drush.sh updb -y` (the post-update runs only where the AI submodule
    is enabled) and `drush.sh cr` on the farm site.
- [x] 6.2 Run Playwright one project at a time:
  - `coupled` (it holds `schema.spec.ts` and `page.spec.ts`, so the
    whole project shows that the new steps leave the later specs as they
    were);
  - `schema-kinds`.

  Record the pass counts here.

  Implementation run (not yet the gate's):
  - `coupled`, `schema.spec.ts` alone: 19 passed (the new date test among
    them). `page.spec.ts` alone: 20 passed (the new description test among
    them).
  - `coupled`, whole project: 81 passed, 1 failed, 4 did not run. The
    failure was Canvas's "Error loading extensions" while opening the SEO
    launcher on the Checks page (page.spec.ts "Checks lists what is
    wrong"), before any dialog code ran; the same test passed in the
    page.spec.ts run above. To run again at the gate.
  - `schema-kinds`: "a venue without a country" fails on its own, as it has
    since the address check became one issue per address (a4c3de5): it
    expects "Couldn't find “Riverside Hall”, “Mill Road 4” and “Tampere”"
    and the dialog says "Couldn't find “Riverside Hall” and the venue's
    address". The four tests after it, the special day among them: 4
    passed.

  After review round 1 (not yet the gate's): `coupled` `schema.spec.ts`
  and `tags.spec.ts`: 28 passed; `page.spec.ts`: 20 passed;
  `schema-kinds` without "a venue without a country" (which fails as
  above): 9 passed, the 5 of `host-contract` among them.

  After review round 2 (not yet the gate's): `coupled` `schema.spec.ts`
  and `tags.spec.ts`: 28 passed; `schema-kinds` without "a venue without
  a country": 9 passed, then the opening hours test alone (with its new
  6 px check): 6 passed, `host-contract` among them.

  Gate:
  - `host-contract` and `coupled`: 80 passed, 1 failed, 5 did not run.
    The failure was page.spec.ts's Reset test, which opened Pricing with
    the 181-character description of the test before it still saved: that
    test checked Canvas's field after its restore but left before Canvas
    saved it. It now waits for the save that carries the restored text.
    `page.spec.ts` again: 20 passed (with `host-contract`).
  - `schema-kinds`: "a venue without a country" held two expectations from
    before the address was looked for once (a4c3de5). They now say what
    the specs say: "Couldn't find “Riverside Hall” and the venue's address
    on this page.", and, once it has a country, "Reads as: Riverside Hall,
    Mill Road 4, Tampere, Finland". 10 passed, `host-contract` among them.
- [x] 6.3 The gate commits sections 1–2 and section 3 as two commits, the
  date work first, with their docs and dist in each. It stages this
  change's paths by name: never `openspec/changes/one-place-for-page-seo/`
  or `recipes/`, which this change does not touch. `SearchTab.tsx` holds
  hunks of both (2.5's `StopInput`, 3.3's meter), as `checks.ts` does.

## 7. Handoff

- [x] 7.1 The handoff asks the product owner to check one real phone search
  result of the demo's Cone pour-over page (or any page with a description
  of about 110 characters) and count the description's lines.
  - Three or more: nothing changes.
  - Two: `LIMITS.description.phone` becomes `{ px: 340, lines: 2 }`. The
    pour-over summary is then flagged on phones, rightly, and the "A
    description of ordinary length" and "A description that wraps on
    phones" scenarios change to a shorter example.

  The farm box has no phone; this is the one check it cannot make.
