# Proposal

## Why

Two notes in the demo video's Checks were wrong, and the product owner asked
for all of the video's feedback to be addressed.

**The date check depends on how the date is written.** The finding:

> The event page shows "Friday 12 February 2027, 18.00–20.30". With the
> site language English (default, en), Checks / the Schema tab warned
> "Couldn't find the date 12 February 2027, 18:00 on this page" — a false
> warning. It went away only when the demo recipe set the site's default
> language to en-gb.

An earlier review found the date messages written in mixed styles too: the
read-back sentence said "12 May 2027, 18:00" while the match line, the field
hint and Checks said "Couldn't find the date May 12, 2027 on this page".

The research reproduced the warning word for word through the real
`checks()`. The cause is `dateForms()` in `extension/src/checks.ts`. It
builds four fixed strings in the item's bare language: for `en` those are the
long, medium and short US styles ("February 12, 2027", "Feb 12, 2027",
"2/12/27") and the ISO date. It then looks for one of them as a substring of
the page's text. That has three flaws:

- **Too strict.** It misses a day-first date, an ordinal ("12th"), a
  weekday in front, a range, a year-less card line, the site's country and
  any other language. A fresh English Drupal site falls into this case:
  core's own default medium format, "Fri, 12 Feb 2027 - 18:00", is not
  found.
- **Too loose.** Because it matches substrings, a start of 2 February 2027
  counts as found on a page that only says "12 February 2027".
- **Two formatters.** The message is written by `dateWords()` in the
  locale of the server's words (`date_locale`: the item's language with the
  site's country), and it adds a time that is never compared. The matcher
  uses the bare language instead. Before the state arrives, `dateLocale()`
  falls back to British English for `en` while the server says US. Special
  days in opening hours are always written in British English. That gives
  three or four date styles in one dialog.

**"Shorten the description" stayed.** On the demo, the Cone pour-over brew
guide kept "Shorten the description · May be cut off after
“…Clear, sweet and”" after its description had been trimmed. The note was
neither stale nor measuring the wrong text:

- It measured the item's own 110-character Summary, the text the page
  serves, in pixels, as designed.
- The limit is the bug. `LIMITS.description` in `extension/src/model.ts`
  treats a phone result as one line of 680 px. That is about 108 characters
  of English, stricter than desktop's 920 px, and so it is the real limit
  for every description.
- The summary is 686 px wide and misses by 6 px. Four of the demo's 18
  summaries are flagged.
- The module flags its own text. A composed description is cut to 155
  characters, and the AI prompt asks for 120 to 155: both run past one
  desktop line (about 145 characters), so the module's own composition and
  its own suggestions are told to shorten themselves. The field also says
  "May be cut off" for the description the module writes from the page,
  which Checks already exempts.
- No search engine documents a phone line count. The only primary statement
  is that a snippet is truncated "as needed, typically to fit the device
  width". The module already models phones for the title as several wrapped
  lines (2 × 340 px), but not for the description.

## What Changes

- **A date is found however the page writes it.** One pure function,
  `dateOnPage()`, replaces `dateForms()`. On the page's normalized text it
  looks for the target day as whole words only:
  - the month in words before or after the day, with or without a weekday,
    an ordinal, a connector word such as Spanish "de", or the year, but
    never next to another year;
  - either end of a range ("12–14 February 2027", "February 12–14, 2027");
  - the year first;
  - digits, in either order.

  Month names and connector words come from `Intl` for the date locale, the
  item's language, the site's languages and English. The time of day is
  never compared, and another day, month or year never counts, also when a
  time follows the month ("Fri 12 February · 18:00" does not name the
  18th). It is used for a date detail and for a date field inside a
  composition.
- **`<time datetime>` counts.** The dialog also reads the `datetime`
  attributes of `time` elements in the preview's `<main>` (`PageFacts.times`).
  A date counts as found when one of them names the same day. This needs no
  language, and it is what core's date formatters print.
- **One formatter for every date the dialog writes.**
  - "Couldn't find the date …" names the day it looked for, without a time.
    That holds in Checks, under the field and on the stage's line.
  - A date field of a composition is named the same way.
  - `dateLocale()` falls back to the dialog's language, as the server does
    on a site with no country. It no longer falls back to British English.
  - Special days in opening hours are named in the date locale, and a day
    already listed says so.
- **A date retyped keeps its time.** Starts, like the stop date, keeps the
  stored date and its time while a date is half typed with the keys.
- **Phones wrap the description.** `LIMITS.description.phone` becomes three
  lines of 340 px, the phone width the title already uses. Desktop's one line
  of 920 px, about 145 characters, becomes the limit that counts. It feeds
  the Checks row "Shorten the description", the field's "May be cut off
  after" guidance, the search preview's cut and the length shown beside an
  AI suggestion.
- **The preview cuts where the field says.** The search preview shows the
  shorter of the desktop and the phone cut, so it never shows whole a title
  or description the field says may be cut off.
- **The module's own descriptions fit one desktop line.**
  - A composed description's room becomes 145 characters (`LONG_ROOM`).
  - The description the module writes from the page shows its length only
    in the field, as Checks already leaves it alone.
  - The shipped AI prompt asks for 120 to 145 characters. Sites whose
    prompt is still the shipped one get the new text on update; an edited
    prompt is left alone.

## Not needed

- **The demo's language.** Once the fix is in, the demo no longer needs
  `en-gb` for Checks to pass. The demo keeps `en-gb` anyway: that is its
  copy's spelling and its `og:locale`. Its recipe comments and README
  already give that reason. Nothing in the recipe changes, and no demo
  content changes.
- **The pour-over summary.** It is a good 110-character description and
  stays as it is. The note was not caused by stale data, by measuring the
  template's composition instead of the item, or by a wrong unit. It was
  the phone geometry alone.
- **Checking the time of day.** Pages write times in too many ways ("18.00",
  "6 pm", ranges, "klo", "Uhr"), so comparing them would bring back false
  warnings. The event guidelines also ask only that the event's start date
  be described accurately.
- **A date-parsing library.** It is too much code for one question: is
  this day on the page?

## Out of scope

- A component value that is a date (`schema-component-not-on-page`). The
  server does not produce `report.from_components` yet. When
  `derive-structured-data-from-components` produces it, a date-valued
  component should go through `dateOnPage()` too. That is noted for that
  change, and its deltas are not edited here.
- Naming the font family for measuring. A named family would make results
  the same on every operating system, but it did not cause this finding,
  where the editor's sans-serif had the usual widths. It is better weighed by
  `test-in-every-engine-and-language`.
- At template scope, "Shorten the description" for a description that is
  the item's own Summary. The row asks the template to shorten text that the
  template cannot change. With the new limit this is rare, so it is left
  for a later wording change.
- The derived Description's 160 characters. It is also the social
  description and a link target, and several specs and a queued change pin
  it. Nothing in the dialog flags it once the field follows Checks (design
  D6, Review decisions).

No README non-goal is reopened.

## Decisions this relies on

- Product owner: "address all feedback" from the demo video. The quality
  bar is "immaculate", with strong zero-config defaults, plain words and the
  least code that works.
- Decision 2: neutral wording. No vendor is named in the specs, the UI or
  the docs.
- `make-the-module-agent-ready` design §11 classes rules that read the
  preview or measure rendered text as `editor` rules. `schema-not-on-page`
  and `description-long` keep their ids and severities and stay in the
  dialog. The matcher is one exported pure function, so a shared fixture
  can pin it later.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `seo-checks`:
  - a date is found however the page writes it;
  - a date that is not found is named as the dialog writes every date,
    without its time;
  - a description of ordinary length is not flagged for phones.
- `seo-dialog`:
  - length guidance wraps a description over several phone lines;
  - the description the module writes shows its length only;
  - the search preview cuts where the field says;
  - special days are named in the item's date locale, and a day already
    listed says so;
  - a date retyped keeps its time.
- `dynamic-values`: a long text in a composition gets about 145 characters
  in all.
- `ai-suggestions`: the shipped search prompt asks for a description that
  fits one desktop line, and an unchanged prompt is updated.

## Impact

- `extension/src/checks.ts`: `dateOnPage()` replaces `dateForms()`, and the
  date detail, the composed date field and their messages use it.
- `extension/src/host.ts`: `readFacts()` reads `times`, and `PageFacts`
  gets `times`.
- `extension/src/readback.ts`: the `dateLocale()` fallback.
- `extension/src/components/Controls.tsx`: `dayName()`, and a special day
  already listed.
- `extension/src/components/Field.tsx`: `useDayInput()`, used by
  `SchemaTab.tsx`'s `DateInput` and `SearchTab.tsx`'s stop date.
- `extension/src/model.ts`: `LIMITS.description.phone`, `previewText()`
  and `descriptionMeter()`.
- `extension/src/components/SearchTab.tsx`: the description's meter for
  derived text.
- `extension/src/values.ts` and `src/Values.php`: `LONG_ROOM`.
- The built `extension/dist`.
- `modules/canvas_metatag_ai/config/install/ai.ai_prompt.canvas_metatag_search__default.yml`
  and a new `modules/canvas_metatag_ai/canvas_metatag_ai.post_update.php`.
- Tests:
  - vitest: `checks.test.ts`, `readback.test.ts`, `model.test.ts`,
    `host.test.ts`, `values.test.ts` and `Controls.test.tsx`;
  - Playwright: `schema.spec.ts` (also a date retyped), `page.spec.ts` and
    `schema-kinds.spec.ts` (a special day's name, and a day already listed);
  - PHPUnit: `ShippedConfigTest`, `ValuesTest`, and a kernel test for the
    prompt post-update.
- README (Checks), ARCHITECTURE.md:
  - §7, the comparison with the page;
  - §11, the preview's `<main>` and its `time` elements;
  - §18, the known limits of the date check.
- Head output: a composed description can be a few characters shorter. No
  change to the server's date words, the stored values or the demo recipe.
