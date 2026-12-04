# Design

## Context

See proposal.md for why. `Sources::vocabulary()` lists what Canvas's
`PropSourceSuggester` offers for a synthetic component with one prop per
kind, then adds the module's own rows for decimals, which Canvas never
matches. Canvas's `EntityFieldPropSourceMatcher` matches a plain
`type: string` prop only to a field property whose constraints include its
`StringSemantics` (from `JsonSchemaType::toDataTypeShapeRequirements()`);
Canvas adds that constraint only to core's string fields
(`StringItemOverride` and its siblings). The Address field's properties are
plain `string` data definitions, so none of them is suggested, on the type
or through a reference. Canvas *evaluates* any field property expression,
whatever its constraints: `ℹ︎␜entity:node:venue␝field_address␞␟locality` and
`ℹ︎␜entity:node:event␝field_venue␞␟entity␜␜entity:node:venue␝field_address␞␟locality`
both read through `PropSource::parse()->evaluate()` (checked on the farm
site before this design).

The schema registry expands the `address` shape into five parts per address
group: a place's `address_*`, an event's `location_address_*`, a job's
`jobLocation_address_*` (nested under the venue shape, `part` names the
nested group). Defaults are static per property (`default`, usually a fact)
and read by `SchemaGraph::build()`, `Resolver::target()` and the dialog,
which receives the expanded registry in the state route.

## Goals / Non-Goals

**Goals:** the Address field's parts as ordinary rows of the vocabulary, so
that every reader, writer and check that knows links handles them with no
special case; one write for the whole group; a zero-config default.

**Non-Goals:** a new stored value shape; formatting addresses (the Address
module's formatters, the country's address format); reading subdivision
names for codes.

## Decisions

### D1. The module's own rows, in Canvas's grammar

`Sources::build()` adds, after the decimal rows, one row per part of every
field of type `address` on the bundle, and one per part of every Address
field of each bundle an `entity_reference` field of the bundle lists in its
`target_bundles` (Canvas follows references the same way: listed bundles,
one hop). Expressions are built with Canvas's own `FieldPropExpression` and
`ReferenceFieldPropExpression`, so they are stored as Canvas stores any
entity-field source and evaluated by Canvas. References to accounts are
left out by the existing exclusions (`LEFT_OUT`, paths through `uid`), and
so are references from left-out fields.

| Address property | Row label | `address` part |
|---|---|---|
| `address_line1` | Street address | `streetAddress` |
| `address_line2` | Street address line 2 | `line2` |
| `postal_code` | Postal code | `postalCode` |
| `locality` | City | `addressLocality` |
| `administrative_area` | Region | `addressRegion` |
| `country_code` | Country | `addressCountry` |

The path is `[field label, part label]` (`[reference label, field label,
part label]` through a hop), so the menu shows "Address › City" at the top
and "Address › City" in the Venue level. Rows are `kinds: [text]`, carry
`address` (the part) and are cached with the vocabulary (`entity_field_info`
covers a field added or removed). The type id `address` is a string: no
class or service of the Address module is used, and a site without it gets
no rows. A Canvas release that starts suggesting these properties itself
gives the same expression for the same row: Canvas's row is kept, with its
label, and marked with `address` all the same (`($rows[$key] ?? [...]) +
['address' => $part]`), so the default and the whole-address step never
depend on Canvas's silence; `AddressFieldsTest::testVocabulary` fails then
(the label is Canvas's), so that the module's rows are removed, as the
decimal test does.

Alternative: adding Canvas's `StringSemantics` constraint to the Address
item's properties with `hook_field_info_alter()` / a property definition
alter. Rejected: it changes another module's data definitions site-wide
for every consumer of Canvas, not only this module's menus, and it would
also change what Canvas offers component props, which this module must not
decide.

### D2. The group link is five part links

"Link all parts to ‹Field›" writes one source per part into
`schema.props` in one `apply` (one draft write, one Undo). No new stored
shape: config schema, `Values::clean()`, `ApiController::broken()`,
headless, AI and the output all already know part links. A removed field
reads as `missing` on each part (D1 rows vanish, `Sources::problem()` says
so) and the other values stay savable, as for any link. Through a reference
that is still there, `Sources::gone()` names the referenced bundle's field
("Venue › field_address", the reference's label first), never the reference
as an error. Checks list the parts of one address that lost the same field
as one issue, "Link the address again", on the first part: its menu links
the whole address again.

The dialog recognises a linked group (`linkedAddress()` in `values.ts`):
every part the group shows is a source, and all of them are the
counterparts in one Address field (grouped by the expression without its
last property). Line 2 is not a part of the group, so it never stops a
group from reading as linked.

Alternative: one stored `{source}` on the group key pointing at the field.
Rejected: a new value shape for the cleaner, the config schema, the
constraint, the reader and the client, for no output difference.

### D3. Line 2 is offered, not joined

The street part is line 1. Joining line 2 would make the street a
composition (`Address › Street address`, ", ", `… line 2`), which then shows
as a composer with two chips in every address and a "Words and fields"
default box: noise for the many sites that never fill line 2. Line 2 is a
row of its own; a site that uses it composes it into Street address once.
The README says so, and what follows: such a group no longer reads as
linked to the field, and "Link all parts to ‹Field›" would put line 1 alone
back in Street address (Undo restores the composition).

### D4. Region codes are emitted as stored

The Address module stores a subdivision code where the country has
predefined subdivisions (`CA`), else the typed name. schema.org's
`addressRegion` takes either, and the published examples use codes. The
module emits what is stored, as it does for every text value. No
subdivision repository is read.

### D5. The default: a type's one Address field, templates only, per part

`Sources::addressDefault($bundle, $cacheability, $set)` gives
`{part: {source}}` for the five group parts when the bundle has exactly one
Address field of its own (not through a hop) and that field holds one
address; else `[]`. A field of several values gives none: each part would
read its own item and mix addresses. Nor does a group one of whose stored
parts (`$set`, or a field of a composition) reads through a reference: the
venue's street beside the event's own city would be one address made of
two. The dialog applies the same rule to the registry it receives
(`draftRegistry()` in `values.ts`, through the state it shows), so the
boxes, the line, Checks and the read-back never show a default the head
does not use. `SchemaGraph::types($address)` returns the
registry with that value as the `default` of every address-shape part that
has none (the static registry is untouched when `$address` is empty). It is
used by:

- `SchemaGraph::build()`, through `ctx.address` set by `Resolver::head()`
  for a node, asked only when the effective type has an address group: any
  other head never builds the bundle's vocabulary for it, nor takes the
  short max-age of a vocabulary Canvas could not list;
- `Resolver::target()`, with the referenced node's own bundle, so that an
  event at a venue described with no settings gets the venue's address. As
  `build()` does, it reads the default wherever a stored value gives
  nothing (a city linked to a field a venue has empty), so the venue's own
  head and an event's agree. It asks for the default only when the type has
  an address, and `types($address)` builds each default's registry once;
- the state route, for a template: the dialog receives the registry with the
  defaults, so the Default box ("Default · Address › City"), the group's
  line, Checks and the read-back need no new logic.

Per part, like every static default: a part set by hand wins alone, the
others keep following. Every address group gets it (a place, a venue, a
workplace): an event type with its own Address field is where the event is.
A venue page reference that resolves to a described place still replaces
the group's parts (`SchemaGraph::group()`), so the default never competes
with it. `Resolver::target()` asks for the referenced page's default only
when its type has a place's own address group (`groups['address']`): it
reads no event's location or job's workplace, so an event or a job behind
a reference never builds its bundle's vocabulary for nothing. A link
through a reference withholds the default by its expression too
(`␞␟entity␜␜`), so a venue's street whose field was deleted never lets the
event's own Address field fill the rest of that address. An Address field
of several values is `many` on its rows, also behind a reference of one
value (its storage cardinality is read in `addressRows()`): the link menu
then says "First of N", and the dialog offers no whole address from it
(`addressFields()`). Two Address fields: no guess. Canvas pages link no fields
(`Values::clean()` page scope), so there is no page-scope default.

### D6. The one-step row in the link menu

`Value.tsx`'s menu gets `wholes` (`LinkOptions`): pinned rows at the top
of the empty filter, in link mode, built by the schema `Detail` for an
address part on a template from `addressFields(lookup)`. A row is left out
when its field is what the group already links or, with nothing set, what
it follows by default (D5): picking it would change nothing. Its second
line is what the field holds for the previewed item, read as the group's
line reads it ("Mannerheimintie 13e, 00100 Helsinki, Finland"), as every
row's second line is its value; its label wraps, so the field it names is
never cut. Its run writes all parts, focuses the part's box (scrolled clear
of the bar), announces "Street address, postal code, city, region and
country linked to ‹Field›." and the bar says "Linked to ‹Field›" with Undo:
short enough for the bar's one line in a short frame. For the field every
part follows by default the row is "Follow ‹Field› again": it clears the
group's parts instead of storing copies of the default, which would look
linked (blue) and then offer "Back to default" for the same output; the bar
says "All parts follow ‹Field›". No control is added at rest. Where it has
such rows, the menu opens at its top level, where they are: a part linked
through a reference ("Venue › Street address") would otherwise open in the
Venue level, and the step would be out of reach of Home. For a part nobody
set it opens on the first of them (`lead`), so Enter takes the whole
address; Home and the arrows work as before.

A place's `GroupField` shows the tag of `linkedAddress()` over what each
part reads, stored or by default: "Address" (said "Linked to Address")
when linked, "Default · Address" in gray while no part is set, the way its
parts' boxes say it. A field named as its group ("Address" under the label
"Address", the Address module's default) is "Address field", said "Linked
to the Address field". The spoken words sit outside the label's own
`dir="auto"` span, so a right-to-left field label keeps its direction. A venue's nested address shows no tag on the venue's
box, which also holds the venue's name: its parts' boxes say their links.
The sheet offers "Back to default" instead of "Unlink all" when every part
is set to the default it follows; clearing parts that then follow a field
says "‹Group› back to its default", never "Unlinked ‹Group›" over boxes that
still read the field. The sheet's "Reads as" reads a venue by its name and
whole address (`groupLine(…, full)`), so the step that adds the street never
seems to drop it; the box keeps "Name, City". `useLine()` reads a part's default as
well as its stored value, also where a stored link gives nothing (as
`SchemaGraph::build()` does), so a group that follows its field reads its
address at rest, each part isolated (`<bdi>`, `isolate()` and
`isolatedPieces()` in `values.ts`, which drop isolation marks of a part's
own) so one part's direction never turns the others. The address keeps one
neutral order for every country, the postal code before the city: it is a
summary of the parts, not the postal form, and the output has no order. A part linked to the field part it follows by default and empty for the
previewed item (a region in Finland) says so in its box with no note under
it; what the address misses is said once, for the group. A part linked to
another field that gives nothing says what is used instead: "This venue has
no City, so its Address › City is used." A part that follows a field's part
is described as its tag shows it: "Follows the default: Address › City". The stage names a
part's origin by the report's source: a stored link's field, or the field
its default reads ("from Address › City") when the link gave nothing.

Checks judge a part linked to the very field part it follows by default
(`sameValue(stored, default)`) as they judge that default: not against the
page's text (the default never is). So the recommended step never raises
the count, and the stage and the sheet never disagree about it. Any other
set part, another field, another part of the field or a field through a
reference (an event's venue, which has no default of its own to match), is
judged with its address, once: an address is on the page when its street
or its city is, as the head reads them, so "Couldn't find the venue's
address on this page" is one issue, on the street, only when the street or
the city is set that way and neither is found. A postal code, a region or
a country alone is never looked for: an event page rarely prints a venue's
postal code, and following the guidance's own step ("Link all parts to
Venue › Address") must never earn new warnings.

Review round 3 keeps the experience calm as the address gains power:

- The sheet says the field once. When every part reads one Address field
  (`useAddressRead()`), a line under "Reads as" says "Follows the Address
  field", "Linked to the Address field" or, for a venue, "Its address is
  linked to Venue › Address", and each part's box tag names the part alone
  (`shortTag`: "Default", "City"); its description keeps the whole path, and
  a broken link keeps its whole tag. Mixed parts name their fields as before.
- The group's tag line is as wide as the box (`.seo-group-words` flexes),
  so a short reading ("Empty for this venue") never cuts "Default · Address
  field". A tag's "›" is spaced by margins, not spaces, so a path cut short
  ends flush at it; menu rows give way the same way, path first
  ("Add… › Street address line 2"), except the pinned rows, which wrap.
- The guidance's "Add ‹part›" on a template opens the part's link menu on
  the whole-address step when it would lead there (`useLeadsToWhole()`, the
  sheet's `link`), and Checks' "Link another field" for a part in a group
  opens the same way (`goTo(…, { link })`). The filter finds the pinned rows
  by their words; a field it also finds stays first for Enter.
- A menu with pinned steps that has no room for two entries below them on
  either side of its field takes the frame, as in a short frame, without its
  key hints (`data-frame`).
- `useLine()` reads a part as its box does (`partText()`: a date fact in a
  street that composes is the date's words), so only a link that gives
  nothing falls back to the default (`partReading()`). A venue page linked
  to the group whose place the head built from that page is read from that
  place (`pagePlace()`, `placePart()`), never from the own details used only
  where the page has none, and the stage says the venue's address comes
  "from ‹Venue page›" (`ReadFact.page`).
- "Choose an option for every ‹Type›" on a choice with a list (a country
  over its default) opens the list at once, its filter focused.

### D7. A country from an Address field fills the Country choice

`entriesFor()` lets a row with `address: addressCountry` fill an address's
Country choice, as a list field fills a choice (its stored value is a code;
a value not among the options stays disabled "Not one of the options"),
whatever the previewed item holds; any other choice keeps it disabled. The
menu row reads the country by name, through the same `countryName()` the
Country box and the group's line use ("Finland");
the output keeps the code (D4). A Country that follows the field by default
can still be chosen by hand: its list keeps the field in choose mode while
it is open. The server already
accepts any text source for an enum; `SchemaGraph::value()` validates the
code at output, upper-casing a linked one.

### D8. Headless and AI

Headless reads the same `Resolver` head: the content API carries the same
PostalAddress. The AI submodule offers suggestions on Canvas pages only and
never on templates (ai-suggestions), and links are template values: it sees
nothing new. Its registry (`SchemaGraph::types()` without an address) is
unchanged.

### D9. Tests without a hard dependency

`drupal/address` goes to `require-dev`. Kernel `AddressFieldsTest` enables
it in `setUp()` after checking `extension.list.module` and skips with
"The Address module (drupal/address) is not available: composer require
--dev drupal/address" otherwise. The complex fixture adds `field_address`
to Venue only when the Address module is enabled, so the other kernel tests
and the farm site behave as before. The e2e test site enables `address`
when it exists, and the Playwright spec skips when the state says the
Venue type has no Address field.

### D10. Upstream note

`upstream/canvas-string-semantics.md`, a draft never posted: string
properties of contributed field types lack `StringSemantics`, so Canvas
never matches them to plain string props; proposed fix: treat a `string`
property without the constraint as prose (or add it in
`FieldTypeOverride` for any `string` data type), with a test on a
contributed field type. What the module deletes once it lands: its address
rows in `Sources::build()` (the `addressDefault()` and the dialog stay).

## Risks / Trade-offs

- [Canvas changes its expression grammar] → the rows use Canvas's own
  expression classes, and the module's update path for stored sources covers
  them as any link; `AddressFieldsTest::testVocabulary` pins the
  expressions.
- [A site hides Address parts with field overrides] → a hidden part is
  never filled, so it reads empty and the part gives its default; the menu
  still lists it. Accepted: fewer rules, same output.
- [The registry sent to the dialog differs per bundle] → it is built per
  state request already; `RegistryConsistencyTest` and the AI read the
  static registry.
- [Line 2 left out of the default street] → documented; composable by hand.
