# Proposal

## Why

Sites store places in Address fields (the contributed Address module). Today
no part of such a field is offered in the link menu, on the type or through a
reference, so a place, an event's venue and a job's workplace cannot use it:
a site builder links five separate fields by hand at best, and a site that
only has an Address field cannot describe its places at all. The cause is
upstream: Canvas matches a plain text prop only to field properties that
carry its own string semantics constraint, which it adds to core's string
fields only, so the Address field's parts never match. The module already
reads decimal fields itself for the same kind of reason.

## What Changes

- **The parts of an Address field are offered** in the link menu of a
  template, as text values labelled after the field: "Address › Street
  address", "Address › Street address line 2", "Address › Postal code",
  "Address › City", "Address › Region" and "Address › Country". The module
  builds these rows itself, as it does for decimals, and detects the field by
  its type id `address`, with no dependency on the Address module.
- **One reference hop**, as Canvas offers other fields: an event's "Venue ›
  Address › City", a job's "Location › Address › Country".
- **One step for the whole address:** the link menu of any part of an
  address group (a place's Address, an event's venue, a job's workplace)
  offers "Link all parts to ‹Address›", which links street, postal code,
  city, region and country to their counterparts in one write, with Undo;
  for the field the address already follows by default, "Follow ‹Address›
  again" clears the parts instead. A group whose parts all follow one
  Address field reads as linked to it.
- **A strong default:** on a template whose type has exactly one Address
  field of its own, every address part nobody set follows its counterpart
  in that field, the way a place's name follows the title. A place, an
  event or a job posting set up on such a type has its address with no
  setting at all. The default never mixes two addresses: a field of several
  values gives none, and neither does a group with a part linked through a
  reference.
- **Read like every other link:** as an anonymous visitor, with
  cacheability, in the item's language, with the existing empty and partial
  handling. Search-feature verdicts judge a linked or defaulted address as
  they judge a typed one: they read the same graph.
- **Upstream note** for Canvas (contrib string properties lack its string
  semantics constraint), a draft in this change, never posted.
- `drupal/address` in `require-dev`, so the kernel tests run in CI; those
  tests skip themselves with a clear message when it is absent.

## Out of scope

- Joining "Street address line 2" into the street address, and the address
  parts the shape has no place for (dependent locality, sorting code,
  organization, names): line 2 is offered on its own and can be composed
  into the street address by hand (design D3).
- Linking a group to a reference whose target keeps its address in separate
  fields, and the "Link to ‹Reference› › ‹Field›" guidance:
  `link-groups-and-pick-pages` 1.1 to 1.3 keep those; this change delivers
  their Address field case.
- The publisher's address (site settings) and Canvas pages: pages link no
  fields, so the default holds on templates only (design D5).
- Canvas's own component prop linking: the same gap is Canvas's to fix
  (the upstream note).

No README non-goal is reopened.

## Decisions this relies on

- Product owner, 13 Nov 2026: "just do it all and make sure quality is
  high"; "experience needs to be clean even though we're making this more
  powerful". The whole address is a row in a menu that already exists and a
  default that needs no setting: nothing is added to a view at rest.
- Decision 1 (link-values-to-fields, full plan): field links are Canvas
  entity-field sources, contained in `Sources`. The new rows are stored in
  Canvas's own expression grammar and evaluated by Canvas.
- Decision 2: neutral wording, no vendor or platform names, in UI copy and
  in the upstream note.
- Decision 9: no paid AI provider. Suggestions are offered on Canvas pages
  only, so the AI submodule sees nothing new (design D8).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dynamic-values`: Address fields are offered part by part, on the type
  and one reference away, and read as every linked value is.
- `structured-data`: an address group follows the type's one Address field
  by default on a template.
- `value-links`: an address group links to an Address field in one step and
  reads as linked to it; a choice detail also fits an Address field's
  country.
- `search-features`: a place's verdict judges a linked address as a typed
  one.

## Impact

- `src/Sources.php` (address rows, `addressDefault()`, `gone()` for a field
  removed behind a reference), `src/SchemaGraph.php` (`types()` takes a
  type's address default), `src/Resolver.php` (head and referenced pages),
  `src/Controller/ApiController.php` (the registry a template's dialog gets,
  the field a broken link names).
- `extension/src/values.ts` (Address fields from the rows, the whole-address
  values, `draftRegistry()`, `isolate()`, `defaultNameOf()`),
  `components/Value.tsx` (pinned menu rows), `components/LinkMenu.tsx` (the
  row a menu opens on), `components/SchemaTab.tsx` (Detail, group box, line
  and sheet), `App.tsx` (the draft's registry), `controls.ts`
  (`countryName()`, the venue's full line), `readback.ts` (`factSource()`),
  `checks.ts` (the default an address part matches; one issue per address
  that lost its field), `styles.css`, `types.ts`; `extension/check-patterns.mjs`
  (the bundle budget); the built `extension/dist` and `extension/index.html`.
- Tests: kernel `AddressFieldsTest`, unit `SchemaGraphTest`, vitest
  `values.test.ts`, `readback.test.ts`, `checks.test.ts`, Playwright
  `schema-address.spec.ts` in schema-templates, `schema-job.spec.ts` (its second test opens the workplace page's menu whether the first saved its last pick or not; a
  linked reference's tag is said "Linked to …") (`tests/e2e/fixture.ts`,
  `playwright.config.ts`, `constants.ts`); the complex fixture adds
  `field_address` to Venue when the Address module is enabled
  (`tests/src/Fixture/ComplexContent.php`), and the test site enables it and
  adds a venue with no address (`tests/src/TestSite/CanvasMetatagTestSetup.php`).
- `composer.json` (`require-dev`), README, ARCHITECTURE.md, `.cspell-project-words.txt`.
