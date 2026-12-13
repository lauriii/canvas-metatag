# Proposal

## Why

On a content type's template, the title ending's menu offers long text as an
ending. On "Every Event" it lists the event's Description (a formatted text
field) at the top, with Description › Summary, Venue › About the venue and
Performers › Biography further down. A paragraph of body text is never a
sensible ending for a title. The deep review recorded this as the finding
`unfiltered-link-menus` ("Link and title-ending menus offer every field"). Its
verifier narrowed the claim: the other link menus do filter, and the gap is
specific to the ending's menu.

The cause is in two places.

- **The dialog.** `Ending` builds its entries with
  `entriesFor('title_end', 'text', 'template', lookup, target!.label)` and
  keeps everything not disabled (`extension/src/components/Value.tsx:1502-1504`).
  `entriesFor()` marks an entry `long` only for a place that composes as a
  title (`form === 'line'`, `extension/src/values.ts:780` and `:806`). The
  ending never composes, so no entry is ever `long`, and nothing turns long
  text into "Too long for a title" (`values.ts:655`, `:904-905`). "Add a
  field to Title" folds the same fields away with that reason. The ending's
  menu offers them.
- **The server.** A template write checks a whole field link at the ending
  as the `text` kind (`src/Values.php:1722-1730`, called from `:260`). A
  formatted text row has the kinds `text` and `html`, so the link is
  accepted. The fact case accepts every text fact as a template's ending
  (`Values.php:1714`), the Description fact included. The head then reads
  the ending in the `text` form (`Values.php:970-971`), which gives up to
  160 characters of the body's opening sentences (`Sources.php:1481`,
  `Values::excerpt()` at `Values.php:1504-1506`), or of the Description
  fact. `Values::title()` keeps the ending whole and shortens the page's own
  words to make room (`Values.php:1541-1550`), so the page's title is the
  part that gets squeezed out.

## What Changes

- **The ending's menu keeps long text out.** At template scope, a formatted
  text field and its summary wait in the menu's last row with "Too long for
  a title", the same reason "Add a field to Title" gives. They can't be
  picked. A filter still finds them, with that reason, so an editor looking
  for Description learns why it isn't offered. Every other entry is
  unchanged: the same text fields in the same order, with dates, numbers,
  images and addresses left out as today. The menu offers no facts at
  template scope, as today.
- **The server refuses long text as the ending.** A template write that
  links the title ending to a formatted text field or its summary is
  refused with "Choose a field from the list.", and one that sets it to the
  Description fact with "Choose a value from the list." Nothing is stored. A
  whole link of long text in any other place is unchanged. The title's main
  part, the description and the social texts still take one whole, as the
  value-links and dynamic-values specs say they do.
- **ARCHITECTURE.md** says that the ending takes no long text either.

## Out of scope

- **Ranking menus by fit** (short text first, summaries before bodies, one
  order across menus) is make-value-sources-clear's (PLAN change 26). The
  ending's own row is name-sources-on-every-field-kind's (change 27).
- **Plain long text as the ending: a known gap, not closed here.** A
  `string_long` field (such as Summary on the demo Event) stays offered, as
  it is in "Add a field to Title", because "long" means formatted text
  everywhere in the module (design D3). The two places read it differently,
  though. As a part of the title it is fitted into the title's room. As the
  ending it is read whole in the `text` form, with no excerpt (that applies
  only to `html` rows), and cut only at 255 characters. A plain long text
  over about 250 characters leaves the main part empty, so the title is that
  text alone. The root fix is to cap the ending's share of the title in
  `Values::title()`, so that an ending never leaves the main part less than
  a minimum room. That fixes every source, typed text and the site's ending
  included, and changes head output for every site, so it needs its own
  head-output case. Follow-up: name-sources-on-every-field-kind (change 27),
  which owns the ending's row, carries it when it is re-cut (Sequencing).

  The gap shows in the menu's words too. On the demo's "Every Event", the
  filter "summ" offers Summary (plain long text) first and, right below it,
  greys out Description › Summary with "Too long for a title", though on
  that event both hold the same sentence. "Long" there means formatted text,
  not length. The reason stays as it is: it is the one "Add a field to
  Title" already gives for the same rows, and a reason that names formatted
  text would be wrong for the Description fact, which the same reason
  covers there. Change 27 takes this exact example with the gap, so that
  its re-wording or re-ranking of the ending's rows and the ending's cap in
  `Values::title()` settle it together.
- **Long text linked whole as the title's main part, the social title or a
  title-like detail.** The specs allow it today ("Alone, it MUST give what a
  link to it gives today"), and the head cuts it to an excerpt. Changing
  that needs its own case (design D4).
- **Configuration imports and recipes** that store a long ending. Writes
  through the dialog's API are the only place that checks sources against a
  type (`ValueConstraint` checks shape only). validate-seo-config (change 15)
  covers imports.
- **An ending already linked to long text stays until an editor changes
  it** (design D5), a long field and the Description fact alike: only a
  write refuses them, so the head reads them as before. The draft-writes
  rule "A write is validated as a whole" carries a value sent back exactly
  as stored, so the dialog saves such an ending again without an error, and
  the head keeps it. The ending's menu opens on its last row, where the
  current entry says "Too long for a title". No update hook, no read-side
  fallback: no release has shipped, and the dev site holds no ending at
  all.
- No README non-goal is reopened. No owner decision is needed.

## Sequencing

- make-value-sources-clear (queued, to be re-cut as change 26) MODIFIES the
  value-links requirement "The title ending has its own menu". This change
  leaves that requirement as it is and ADDS its own, "The title ending's
  menu keeps long text out", so the two never overwrite each other. (At the
  gate, a MODIFIED version of that requirement made the queued change's delta
  drop the new scenarios, and grew both requirements past the validator's
  500 characters; the rule moved into requirements of its own.) When that
  change is re-cut, its menu must still keep long text in the last row with
  "Too long for a title". This change does not edit its folder.
- name-sources-on-every-field-kind (change 27, not yet cut) takes the
  plain-long-text gap above. Its proposal, when it is cut, names it in scope
  or says why not. The PR for this change says so.
- No other alpha1 change (report-head-failures, squash-pre-release-updates,
  close-deferred-proposals, package-for-drupal-org,
  suggest-profiles-instead-of-following,
  keep-hand-added-json-ld-literal-and-apart, mark-the-headless-contract,
  ready-the-first-release) touches these requirements or these lines of
  code.
- This change lands first in alpha1, so CHANGELOG.md does not exist yet:
  ready-the-first-release (last in alpha1) writes this change's line from
  this proposal. `extension/dist` is still committed here
  (package-for-drupal-org, fifth, untracks it), so the rebuilt dist is part
  of this change's diff.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `value-links`: the title ending's menu keeps long text in its last row,
  with "Too long for a title" (an added requirement).
- `dynamic-values`: a write that sets the title ending to long text (a
  formatted text field, its summary or the Description fact) is refused (an
  added requirement).

## Impact

- `extension/src/values.ts`: a new `endingEntries()` of a few lines, next
  to `entriesIn()`: the ending's entries at template scope, with long text
  marked "Too long for a title". `entriesFor()` and `entriesIn()` are
  unchanged.
- `extension/src/components/Value.tsx`: `Ending` takes its entries from
  `endingEntries()`, its menu rows carry `disabled`, and its last row is
  headed "Can't be linked here", as in the link menu.
- `extension/src/values.test.ts`: one new case.
- `src/Values.php`: `value()`'s source case also checks a whole link at
  `title_end` in the `line` form (one match arm), and its fact case refuses
  the Description fact at `title_end` on write (one condition).
- `tests/src/Unit/ValuesTest.php`: a long source in `accepts()`, two refused
  cases and three accepted ones.
- `tests/src/Kernel/ComposeTest.php`: an ending linked to a text field is
  accepted and one linked to long text is refused, and the title and the
  description newly linked whole to long text are accepted, through the real
  `accepts`; a stored long ending, a field or the Description fact, sent
  back unchanged is carried.
- `extension/src/components/LinkMenu.tsx`: `showActive()`'s peek nudge
  measures from below the rows pinned at the top, so a level opened from
  the keys never scrolls its first row under Back. The ending's last row is
  the first six-row level opened that way that showed it.
- `tests/e2e/template-complex.spec.ts` (project `complex`): the ending's
  menu on "Every Event".
- `ARCHITECTURE.md`, Compositions: one sentence.
- No storage, schema, route, permission, dependency or Canvas internal
  changes.
