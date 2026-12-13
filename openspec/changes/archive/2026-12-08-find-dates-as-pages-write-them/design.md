# Design

## Context

See proposal.md for why. How it works today:

- **Text compared with the page.** The dialog reads the preview's visible
  text (`host.readFacts()`, the `innerText` of `<main>`, capped at 20,000
  characters). `normal()` lowers its case and turns every run of
  non-letters and non-digits into one space. `onThePage(value)` is then
  `text.includes(normal(value))`.
- **A date.** A date detail (`item.kind === 'date'`), or a date field
  inside a composition, is found when one of `dateForms(value, langcode)`
  is in that text. The message is
  `Couldn't find the date ${dateWords(value, ui)}`.
- **How dates are written.** `dateWords()` writes every other date in the
  dialog in `dateLocale(ui)`. That is the server's `date_locale` once the
  state has said it: `Words::locale()`, the item's language with its own
  region, else the site's country. PHP's ICU and the browser's `Intl` agree
  on the result for en, en_FI, en_GB and fi_FI.
- **The two exceptions.** `dateLocale()` falls back to `en-GB` for `en`,
  and `Controls.tsx` names special days with a fixed `en-GB`.
- **Lengths.** `meter()`, `previewText()` and `truncate()` read
  `LIMITS[kind]`, which gives one font and a pixel width and line count each
  for desktop and phone. `truncate()` already wraps over lines: the title's
  phone limit is 2 × 340 px. `meter()` reports the shorter of the two cuts;
  `previewText()` shows the phone cut only.
- **The module's own description lengths.** The Description fact, written
  from the page's text, is cut at whole sentences within 160 characters
  (`Values::sentences(…, 160)`). A long part of a composed description gets
  the room the rest leaves of 155 (`LONG_ROOM`, in `Values.php` and
  `values.ts`). The shipped search prompt asks for 120 to 155 characters.
  Checks exempts the derived Description from "Shorten the description";
  the field's meter does not.

## Goals / Non-Goals

**Goals:**

- A date is found when the page shows that day, however it is written, with
  no setting on any site.
- A date is not found when the page shows another day.
- One way of writing a date everywhere in the dialog.
- A description of ordinary length is never flagged, while a description
  past one desktop line still is.
- What the module writes or cuts for a description by itself is never
  flagged by the module, and the field, Checks and the preview give one
  answer.

**Non-Goals:**

- Comparing times.
- Parsing every calendar or script.
- A server port of either check.
- Changing the server's date words or any stored value.

## Decisions

### D1. Look for the day, as whole words: `dateOnPage()`

`dateOnPage(value: string, text: string, locales: string[]): boolean`
replaces `dateForms()` in `checks.ts`. It is exported and pure, about 50
lines.

It takes the day `value` names from its first ten characters. That is the
wall-clock day of a date and time, which is the day its page shows. On the
already-normalized text it tests one regular expression, anchored to whole
tokens (`(?:^| )…(?= |$)`), with these forms (D is the day, M the month in
words, C an optional connector word, Y the year):

| Form | Example on the page (normalized) |
|---|---|
| D, optional later day, C, M, optional year | `friday 12 february 2027 18 00 20 30`, `12th feb`, `12 14 february 2027`, `12 de febrero de 2027` |
| M, D, C, Y | `tickets 15 february 12 2027` |
| M, D, no other year (M not after a day) | `february 12th 2027 at 6pm`, `february 12 18 00` |
| M, any day, D, C, Y | `february 12 14 2027` (the end of a range) |
| Y, C, M, C, D | `2027 február 12` |
| Y, month digits, D, optional time | `2027 02 12`, `2027 02 12t18 00` (ISO) |
| D, month digits, year | `12 02 2027`, `12 2 27` |
| month digits, D, year | `2 12 2027` |

The form rules:

- **Day.** `0?D` with an optional ordinal ending (`st|nd|rd|th|er`).
  Whole-token matching keeps "2" from being found inside "12", "22" or
  "112".
- **Day-first range.** One later day (D+1 to 31, listed) may stand between
  the day and the month: "12–14 February 2027" counts for the 12th. The
  13th is not on that page and does not count. The end of a month-first
  range ("February 12–14, 2027") counts only with the year after it, so a
  time after the day ("February 12, 18:00") never names the 18th.
- **Optional year.** A day and month with no year are enough, because
  event lines on cards often leave the year out. A different four-digit
  year within the next few words is not, also after a range end, a list,
  a time or a connector ("February 12–14, 2026", "February 12, 6 pm,
  2026"): `(?!(?: \S+){0,3}(?: C)? (?!YYYY(?: |$))\d{4}(?: |$))`. Two
  digits after a month in words are not read as a year, because "12
  February 18:00" is written the same way.
- **A month that follows a day belongs to it.** A month-first day with no
  year after it does not count at a month that has a day, and optionally a
  connector, just before it, unless that day has a month of its own:
  `(?<!(?<!(?:^| )ANY)(?:^| )DAY(?:ord)?(?: C)? )M D`, where ANY is any
  month name of the locales and DAY a day number, 1 to 31, so the "00" of
  "Doors 19:00 · February 12" is not a day. On "Fri 12 February · 18:00" the 18 is a time,
  not the 18th. "Tickets $15 · February 12, 2027" (a year follows), "Jan 30
  – Feb 12" and "February 5, February 12" (the number has its own month)
  still count. A month-first day followed by `am` or `pm` is a time too:
  "February · 1 pm" does not name the 1st.
- **Month words.** For each of `locales`, the month part of
  `Intl.DateTimeFormat(locale, { month, day?, calendar: 'gregory',
  numberingSystem: 'latn', timeZone: 'UTC' }).formatToParts()`, long and
  short, standalone and with a day, passed through `normal()`. A name is
  kept only when it contains a letter, and dropped when two months of the
  locale share it. Digits are kept, so Vietnamese "tháng 2" stays
  apart from "tháng 3". English locales add "sept", which `Intl` does not
  give for `en`.
- **Connector words.** The letters-only literal parts of the same locale's
  `dateStyle: 'long'` parts, after `normal()`: "de" for Spanish and
  Portuguese, "del" for Catalan, none for Finnish, German or French.
  English adds "of", which `Intl` never writes: "the 12th of February
  2027". One may stand between day, month and year.
- **Numeric order.** Either order counts: day then month, or month then
  day. No locale order is read. A false pass needs the transposed date
  printed on the same page; a false warning on every day-first site with
  no country would not be rare.
- **The locales**, duplicates removed:
  - `dateLocale(ui)`;
  - the item's `langcode`;
  - the site's languages (`input.languageNames` keys);
  - `en`.

  A locale `Intl` refuses adds nothing.
- **Built once.** Month names and connectors are cached per locale, and the
  compiled expression per day and locales key, in the module scope.
  `checks()` runs on every keystroke; the cache keeps it to one regex test
  per date, on the text `checks()` has normalized once.
- **The time is never looked for.**

A prototype of these rules finds these writings of 12 February 2027:

- "18.00" and "18:00", "6–8:30 pm", "February 12, 6:00 PM";
- en-dash and hyphen ranges, day first or month first;
- a weekday first; day–month and month–day; "12th", "the 12th of
  February"; "Feb. 12";
- a number before a month-first date with its year ("Tickets $15 ·
  February 12, 2027", "Volume 3", "Doors 19:00"), "Jan 30 – Feb 12", and a
  list, "February 5, February 12 and February 19, 2027";
- non-breaking spaces;
- "12.2.2027", "12/02/2027" and "2/12/2027", on any site;
- ISO, also with its time ("2027-02-12T18:00"), and "2027 Feb 12";
- the year-less card line;
- Finnish, German, French, Hungarian, Dutch, Polish, Russian, Vietnamese,
  Spanish and Portuguese ("12 de febrero de 2027") and Catalan;
- with `fa` or `th` among the locales, the English writing still.

It rejects these:

- the 2nd and the 22nd;
- the 13th on "12–14 February 2027";
- the 18th on "Fri 12 February · 18:00" and on "February 12, 18:00";
- the 1st on "Friday 12 February · 1 pm";
- another year, also "12 de febrero de 2026" and "12th of February 2026";
- another month, also "12 tháng 3" for February;
- "112 Feb";
- "13/02/2027" for 2 March.

Alternatives:

- **(A) Pass `date_locale` to `dateForms()`.** A one-line fix for the
  demo. Rejected: a site with no country stays US-only, so core's own
  default format is still missed, and the substring false pass stays.
- **(B) More fixed strings**: every style times English, British, the
  item's language and ordinals. Rejected: the list grows combinatorially and
  still matches substrings.
- **(C) A date-parsing library.** Rejected: a dependency and far more code
  than the question needs.
- **(D) Compare the time too.** Rejected. Pages write times in many ways
  ("18.00", "6 pm", "klo 18", "18 Uhr", ranges), and each one missed would
  be a false warning. Structured-data guidance asks only that the start date
  be described accurately, and that the markup be "a true representation of
  the page content", with no format rule.

### D2. A `time` element counts, in the value's own offset

`readFacts()` adds `times: string[]`, the `datetime` attributes of `time`
elements inside the same `<main>` the text comes from, at most 50.
`PageFacts.times` is optional, so an older host or a test that leaves it
out still works.

An attribute is read only when it matches
`^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$`.
Everything else valid in HTML (a month "2027-02", a year, a week, a
duration "PT2H", a time alone) is ignored.

A date counts as found when `dateOnPage()` finds it in the text, or when one
attribute names the same day:

- An attribute with a date only, or a date and time with no offset, is
  compared as written.
- An attribute with a time and an offset (`Z`, `+00:00`, `+0000`) is
  moved to the value's own offset before its day is taken. Core's date
  field formatter prints `Z`; its timestamp formatter prints an RFC 3339
  offset. `2027-02-12T16:00:00Z` is therefore 12 February for a value at
  `+02:00`.
- When the value has no offset, the attribute is moved to the site's time
  zone (`site.timezone` in the state), where the head prints a typed start:
  `2027-07-30T22:30:00Z` is 31 July for a start typed as 31 July 01:30 on a
  site in Helsinki. With no time zone known, the attribute's day is taken
  as written.

WHATWG HTML defines the attribute as "a machine-readable form of those
contents", so it is the visible date in a form that needs no language.

Alternative: read only text. Rejected. The attribute costs about fifteen
lines. It covers the cases words cannot:

- a script with no spaces between words (CJK);
- a calendar or digits `Intl` writes differently;
- a writing the forms in D1 miss.

### D3. One formatter: `dateWords()` in `dateLocale()`

- **"Couldn't find the date …"** names the day that was looked for:
  `dateWords(value.slice(0, 10), ui)`. On a British or Finnish-English site
  that reads "12 February 2027". On an English site with no country it
  reads "February 12, 2027". These are the same day words the read-back
  sentence uses before its ", 18:00". The message no longer adds a time,
  which was never checked.
- **A composed date field.** Its missing part is named
  `‹tag› (dateWords(raw day))`. The server's words already agree, and using
  the same call makes that certain.
- **`dateLocale(ui)`** becomes `serverDates ?? ui`. Without a server
  locale, English is US, as the server's `Words::locale()` says on a site
  with no country. The `en-GB` special case goes.
- **`Controls.tsx` `dayName()`** names a special day with
  `toLocaleDateString(dateLocale('en'), { day: 'numeric', month: 'short',
  year: 'numeric', calendar: 'gregory', numberingSystem: 'latn' })`, one
  line, with the Gregorian year `dateWords()` writes. The opening hours sheet only opens once
  the state has arrived, when `dateLocale()` is the server's locale
  whatever its argument, as `dayWords()` in `tags.ts` already relies on. No
  prop is passed down. It keeps the sheet's short month, in the item's
  locale: "Dec 24, 2026" with no country, "24 Dec 2026" on a British site.
  The day's status select is named after it, so a Playwright selector that
  names "24 Dec 2026 status" follows the test site's locale.

This is the "one way of writing a date in the dialog" that `dynamic-values`
already requires, extended to Checks, the match line and the opening hours
sheet. No requirement of `dynamic-values` about dates changes.
`make-value-sources-clear` modifies "Fields read as words in text", so this
change adds its own requirements and leaves that one alone.

### D4. A phone result wraps the description: three lines of 340 px

`LIMITS.description.phone` becomes `{ px: 340, lines: 3 }`: the phone
width the title already uses, at the description's 14 px, wrapped as
`truncate()` already wraps the title. The phone limit is then about 160
characters of English. Desktop's one line of 920 px, about 145 characters,
becomes the limit that counts.

The demo's four flagged summaries all fit under it. With the dialog's own
`meter()` and the widths of a common system sans-serif, the Cone pour-over
summary is 686 px on one line and fits on three.

Alternatives:

- **(B) Desktop only.** Rejected: `meter()` reads a phone row, so this
  needs an optional row (more code) or a phone row copied from desktop
  (misleading data). The preview, which is phone-sized, would also lose its
  geometry.
- **(C) A wider single phone line (760 px).** Rejected: another unsourced
  number, and still below the module's own AI budget.
- **(E) Lower the derived and AI budgets to about 105 characters.**
  Rejected: zero-config descriptions would get thinner to meet a limit with
  no source.
- **Two phone lines.** If a real phone result turns out to show two lines,
  the same edit becomes `lines: 2`. See Risks and task 7.1.

### D5. The preview cuts where the field says

`previewText()` shows the shorter of the desktop and the phone cut, the
same cut `meter()` names in "May be cut off after …". Today it shows the
phone cut only. With desktop now binding for descriptions (and already
binding for titles: 580 px against 2 × 340 px), a 150-character
description would read "May be cut off after …" in the field and appear
whole in the preview. One question, one answer: the preview ends with the
field's last words and "…", wrapped over the phone width as before.

This is one change in `previewText()`, for both kinds. It modifies "The
search result preview", which said "cut where a result on a phone cuts
them".

The description the module writes is the one exception to the field (D6):
its field shows its length only, while the preview still cuts it where a
result may. The preview answers what a result shows; the field and Checks
answer whether the editor should shorten it, and the editor did not write
it.

Alternative: label the preview as the phone result. Rejected: a caption
does not stop the two answers disagreeing, and adds words.

### D6. The module's own descriptions fit, with one number

The desktop line, about 145 characters of English, is the one number for
what the module writes or cuts for search:

- **The composed room.** `LONG_ROOM` becomes 145, in `Values.php` and
  `values.ts`. A long part of a composed description is then cut so that
  the whole fits the desktop line, and the module's own composition is not
  told to shorten itself. `LONG_FLOOR` stays 70.
- **The derived Description in the field.** The field's meter follows the
  exemption Checks already has. While the description is the one the module
  writes from the page's own text (`derivedDescription()` of the shown
  view, the call `description-long` makes, at page and template scope
  alike), the focused field shows its character count only, as for text
  that cannot be measured: never "May be cut off after" and never "Fits in
  results". `descriptionMeter()` passes `meter()` no measurer then. On a
  page, typing reaches the view on each keystroke (`state.live`), so the
  first letter typed makes the text the editor's. The source line already
  says where the text comes from.
- **The shipped AI prompt** asks for "120 to 145 characters". A
  `canvas_metatag_ai` post-update replaces the default search prompt's text
  with the shipped one only while it still equals the previously shipped
  text (the new text with "120 to 155"). A prompt a site has edited is the
  site's, and is left alone.

The derived Description keeps its 160 (see Review decisions): it is also
the social description and a link target, several requirements and a
queued change pin it, and with the field following Checks nothing in the dialog
flags it.

### D7. Where the rules live

Both rules read the preview or measure rendered text, so they stay `editor`
rules (`make-the-module-agent-ready` §11). Their ids `schema-not-on-page:*`
and `description-long`, their severities (improve, good to know) and their
`where` do not change. `dateOnPage()` is exported and pure, so a shared
fixture can pin it if a server port ever comes.

### D8. Typing a date: two fixes from the review

- **A date retyped keeps its time.** Starts' date input was controlled: a
  date typed with the keys passes through invalid values, which the
  browser reads as empty, so the start, and its time with it, were cleared
  ("Needs a start date" flickered). The stop date already solved this with
  an uncontrolled input. That code becomes one hook, `useDayInput()` in
  `Field.tsx`, which both inputs use: the stored date stays while the
  date is half typed, and a whole date is stored with the same time. Only
  an empty date clears it. A year under 1000 is not stored: the year being
  typed passes through 0002, 0020 and 0202. On blur the input shows the
  stored date again, whether it was left half typed or the date changed
  while it had focus.
- **A special day already listed says so.** "Add a special day" stayed
  disabled with no reason. Under the add row, "‹day› is already listed."
  describes the date input, in the special day's own words (D3).

Not changed: a special day set to Open has 32 px less than a weekday row,
taken by its remove button, so its "+" wraps under its times and its
status sits lower. Lining it up needs the row's layout redesigned at the
sheet's width, which is out of this change's scope.

## Zero-config result

Take a fresh English site (`en`, no default country) with Canvas, a
Mercury-style theme and an Event template whose Starts follows a date field.

- **Before.** A page printing core's default medium format, "Fri, 12 Feb
  2027 - 18:00", got "Couldn't find the date February 12, 2027, 18:00 on
  this page". A page whose component printed "Friday 12 February 2027,
  18.00–20.30" got the same warning. Core's datetime formatter, which wraps
  the date in `<time datetime="…Z">`, was missed too.
- **After.** All three are found, with no setting, and so are day-first
  ranges and "12/02/2027". A page that shows no such day gets "Couldn't
  find the date February 12, 2027 on this page", the same words the
  read-back sentence and the Starts box use.
- **Descriptions.** A typed description of up to about 145 characters is
  never flagged. The description the module writes is never flagged, in
  Checks or in the field. A composed one fits the desktop line. The search
  preview and the field agree on where a description may be cut.

The demo (en-gb, country FI) behaves the same. It no longer depends on its
language for either result.

## Risks / Trade-offs

- **Known looseness.** A day and month with no year, beside unrelated
  words, pass: "Page 12, February issue". So does a number before a later
  day: "Room 3, 12 February" for the 3rd. This is the price of finding the
  year-less card lines and day-first ranges events commonly use. It is a
  good-to-know improvement check, not a fix. Two digits after a month in
  words are read as a time, never a year: "Fri 12 Feb 26" counts for 2027.
- **Digits in either order.** "12/02/2027" also counts for 2 December.
  That needs the transposed date on the same page; the alternative, a false
  warning on every day-first page of a site with no country, is common.
- **Known gaps**, listed in ARCHITECTURE.md §18 and the README:
  - a page in a script with no spaces ("2027年2月12日") is one token after
    `normal()`;
  - Korean "2월 12일": the day carries its suffix;
  - digits other than ASCII (Arabic-Indic, Persian, Devanagari) are not
    read as digits;
  - text and `time` elements are read from `<main>` only, so a date only in
    a header or hero region outside it is missed;
  - the preview renders in the editor's own timezone (Drupal user
    timezones), so a template that prints a date through a filter, with no
    `time` element, can show another day than the value in the site's
    timezone. Core's formatters print `time`, which D2 reads;
  - a time with minutes that could be a day ("18:30") before a month-first
    date with no year: "Doors 18:30 · February 12" reads the 30 as the day
    the month belongs to, so the 12th is not found.

  A `time` element covers the first three.
- **A weekday that is wrong** ("Thursday 12 February 2027") still passes.
  Only the day, month and year are compared.
- **The phone line count is an estimate**, as the old 680 px line was. No
  primary source gives one, and the farm box has no phone. Task 7.1 asks
  the product owner to check one phone result of the demo's Cone pour-over
  page. If it shows only two lines, the edit is `lines: 2`: about 105
  characters, so the pour-over summary would be flagged again, rightly this
  time, and the "wraps on phones" scenarios would change with it. Nothing
  else in this change depends on the number.
- **Measuring font.** `14px sans-serif` resolves per operating system.
  The common desktop sans-serifs share their widths, while a wider default
  sans gives more notes. This is unchanged here (see proposal, Out of
  scope).
- **Shorter composed descriptions.** Pages cached before the update keep
  their longer composed description until caches are rebuilt, as after any
  change of output: `drush cr`, or `drush updb` where the AI submodule's
  update runs.
- **Bundle size.** The matcher replaces `dateForms()`, and the `time` read
  is a few lines. The bundle budget in `check-patterns.mjs` is raised only
  if verify says so, with its note.

## Review decisions

A critique of the first draft was applied as follows.

- **Day-first ranges** (major): applied. One later day may stand before the
  month; the 13th on "12–14 February" does not count. Month-first range
  ends count with the year after them.
- **Spanish and Portuguese "de"** (major): applied, with the connector
  words read from each locale's long format.
- **Demo language switch in 5.2** (major): applied. It could not reproduce
  the finding (the demo's nodes are en-gb and `Words::locale()` reads the
  item's language) and risked the review preview. The English-with-no-
  country case is the Playwright test site (task 1.4), and en-FI is a
  vitest (task 1.2).
- **One number for descriptions** (major): applied to the composed room,
  the field's meter and the AI prompt (D6), with a post-update for
  unchanged prompts. **Rejected in part:** the derived Description keeps
  its 160 characters. It is the Description fact, also used for social
  text and as a link target; `dynamic-values` (four places), `head-output`
  and `value-links`, and the queued `make-value-sources-clear` delta pin
  160. Lowering it would edit three capabilities and a queued change for a
  text nothing in the dialog flags once the field follows Checks.
- **Preview and field disagree** (minor): applied (D5), for both kinds,
  since the title had the same disagreement.
- **Numeric order** (minor): applied. Either order counts; the locale order
  detection is gone.
- **A time after the month** (minor): applied, by a different mechanism.
  The suggested rule, refusing a day followed by a two-digit token, would
  refuse the 12th on "February 12, 18:00", a common writing. Instead, a
  month that follows a day does not start a month-first date, and a day
  followed by am or pm is a time. Both cases in the finding are rejected.
- **CJK, Persian, Thai, digits** (minor): applied. Names are `normal()`ised
  parts that contain a letter, dropped when two months share them, read
  with `calendar: 'gregory', numberingSystem: 'latn'`. Non-ASCII digits and
  Korean are listed as known gaps rather than mapped: mapping every Unicode
  digit block is code for sites the `time` element already covers.
- **Split the description fix into its own change** (minor): **rejected
  for this step**, which may write only this change's folder; dropping
  section 3 here would leave the reported "Shorten the description" with no
  change at all. Section 3, D4 to D6 and their deltas are self-contained,
  so a later step may move them to a change such as
  `wrap-descriptions-on-phones` without editing the rest. Until then, task
  6.3 commits section 3 on its own, so it can be reviewed and reverted
  alone.
- **Unrecorded phone check** (minor): applied as task 7.1, a handoff note
  with the `lines: 2` fallback and what it changes. The 110-character
  scenario stays as written: it is the reported case, and 7.1 says how it
  would change.
- **`datetime` parsing** (nit): applied (D2).
- **Formatters per run** (nit): applied, a module-scope cache (D1).
- **"Sept"** (nit): applied.
- **`ui` prop chain for `dayName`** (nit): applied, one line with
  `dateLocale('en')` (D3).
- **Limits not listed** (nit): applied, `<main>` only and the editor's
  timezone are in the known gaps and §18.

A review of the implementation (round 1) was applied as follows.

- **A number before a month-first date** (major): applied. The guard of
  "a month that follows a day" applies only to a month-first day with no
  year after it, and not when that number has a month of its own (D1).
- **English "of"** (minor): applied, as an English connector (D1).
- **The field's meter** (minor): applied. One helper,
  `descriptionMeter()`, decides at both scopes with `derivedDescription()`
  and passes `meter()` no measurer; its test goes through `view()`.
- **The composed room in PHP** (minor): applied, a `ValuesTest` case.
- **Accepted looseness in the spec** (minor): applied, as scenarios;
  "either end of a range" replaces "the start of a range".
- **The date retyped and the duplicate special day** (minor, nit): applied
  (D8). **The special day's row alignment** (nit): not applied (D8).
- **ISO with a time**, **text normalized twice**, **145 against 147**
  (nits): applied.

A review of the implementation (round 2) was applied as follows.

- **Another year after a range end, a list or a time** (major, twice):
  applied. The no-year guard looks a few words ahead, for any different
  four-digit year, in the day-first and the month-first form (D1).
- **The "00" of a time before a card's line** (minor): applied, a day
  number only. A time ending in ":30" stays a known gap (Risks).
- **The special day's calendar** (minor): applied, Gregorian and Latin
  digits (D3).
- **A two-digit year after a month in words** (minor): accepted as
  looseness, in the spec and Risks. Refusing it would refuse "12 February
  18:00".
- **A time element and a start with no offset** (minor): applied, read in
  the site's time zone (D2).
- **The preview cuts the module's description** (minor): the preview shows
  what a result shows; the requirement says so, with a scenario (D5).
- **"Already listed" sits apart from its input** (minor): applied, 6 px
  under the add row.
- **The stage's line in Playwright** (minor, nit): applied, with a positive
  control.
- **Post-update wording, blur restore, the year typed, `dateWords()`
  years under 100, docs wording** (nits): applied.
- **A special day rendered under en-GB** (nit): unit-proven; the row and
  the select both read `dayName()`.
- **Emptying a typed description while focused** (nit): not applied. It
  predates this change: the live text replaces the description the server
  resolved, and the module's text returns on blur. Showing it while focused
  needs the last derived text kept across resolutions.
