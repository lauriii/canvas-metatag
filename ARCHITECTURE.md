# Canvas Metatag: architecture

How the module is wired. The code is the source of truth; this document
explains its shape so that a maintainer does not have to rebuild it from a
dozen files. Every statement here was checked against the code as it is. The
README says what the module does for site builders; this says how.

## 1. The big picture

Canvas Metatag is a Canvas extension of `type: canvas`: a React app that Canvas
opens in a modal dialog, in a same-origin iframe, from
`extension/dist/index.html`, which the build writes from the template
`extension/src/index.html`. The build is not committed: a release carries it
(section 17), and without it Canvas is not offered the dialog and the status
report says so. The app talks to a small JSON API of this module. Every
head the module emits, in Drupal's own HTML, in the canvas_headless content
API and in the dialog's previews, comes from one PHP class, `Resolver`.

```
 CANVAS EDITOR (parent window, Canvas's React app and Redux store)
 ================================================================
   Page data form, layout saves, "Review changes", preview iframe
        ^  reads store, dispatches 4 private actions, reads preview DOM
        |  (host.ts is the only file that touches the parent window)
 SEO DIALOG IFRAME  extension/src  (React, Radix Themes)
 ================================================================
   App.tsx (reducer + effects)   model.ts (rules, mirror of Values)
   components/*Tab.tsx           api.ts (fetch, CSRF, error codes)
        |  JSON, same origin, cookie session, X-CSRF-Token on writes
        v
 DRUPAL  src/
 ================================================================
   ApiController   GET  /canvas-metatag/api/state
                   PUT  /canvas-metatag/api/draft/canvas_page/{id}
                   PUT  /canvas-metatag/api/draft/content_template/{id}
                   PUT  /canvas-metatag/api/site
                   GET  /canvas-metatag/api/media
                   GET  /canvas-metatag/api/share-preview, share-sample
   ShareController GET  /canvas-metatag/share/...  (made images, section 8)
        |  writes                       |  reads
        v                               v
   Canvas AutoSaveManager       Resolver::resolve()  <-- Values (rules)
   (page + template drafts)            |              <-- SchemaGraph
   canvas_metatag.site config          |                  (JSON-LD)
                     +-----------------+-----------------+
                     v                 v                 v
           CanvasMetatagHooks  HeadlessContentController  GET /state
           (coupled HTML head) (canvas_headless JSON)     ("resolved")
```

One producer, three consumers. `Resolver::resolve()` returns
`head{title, meta, link, script}`, the effective social image, a report on the
structured data, where each added row comes from (`sources`), the Metatag
module's tags (`metatag`), and the cacheability of all of it. Its last step
invokes `hook_canvas_metatag_head_alter()` (`Resolver::alter()`, through
`invokeAllWith()` so each new row is recorded as `module:<name>`), restores
`head.script`, and checks every row's structure again, so a module's rows
reach all three consumers alike. The coupled hooks and the
headless decorator copy `head` as it is. `GET /state` returns the same array
without the cacheability, so the dialog's Output view and previews show what a
visitor gets.

`Values` (validation, cascade, text outputs) and `SchemaGraph` (type registry,
literal checks, `@graph` assembly) are static and pure. The text rules of
`Values` exist a second time in TypeScript (`extension/src/model.ts`) so that
the dialog can preview without a round trip. `tests/fixtures/text-cases.json`
pins both implementations to the same cases.

## 2. Ownership: which heads are ours

`Resolver::owns($entity, $draft)`:

- a `canvas_page` is always owned;
- a node is owned when `ContentTemplate::loadForEntity($node, 'full')` exists
  and is enabled. With `$draft` (editor previews) an existing disabled
  template counts too, which is how Canvas previews a template that was never
  published;
- nothing else is owned.

Where the module emits a head:

| Adapter | Routes | Entity |
|---|---|---|
| Coupled | `entity.canvas_page.canonical`, `entity.node.canonical` | the route parameter (already the negotiated translation), stored, never a draft |
| Headless | canvas_headless content API, `CanvasContentRoute::isPreview` false, status 200, view mode `full` | `route.entity` of the response, its draft only for a preview token (section 12) |
| Dialog | `GET /state` | the page or its draft; the template's preview node |

Every other route keeps core's head and the Metatag module's, untouched. The
exception is Metatag on owned entities: section 10.

### The front page

`FrontPage` decides which entity is the front page, once per request and per
language, for every consumer: both heads, the dialog's state, the checks and
Site. For each configurable language it reads `system.site:page.front` with
that language's configuration override, drops the query, reads it as an alias
in that language or a language-neutral one, else as a system path, and
matches it with the router without an access check and without the request's
own alias processing. Only an entity's canonical route counts: a listing or a
custom route as the front page is no entity's, and no owned head changes
(README non-goals). A translation is the front page only where its entity is
the one found for its own language (a language-neutral translation: the
default language's): then `Resolver::url()` gives it the
public base with its language prefix, and elsewhere its own address, so a
canonical never names a root that does not open. `isFront()` is what the
graph's `about`, the site icons, Metatag's front page defaults (merged as
Metatag merges them on its front page: front over global, without the type's
or bundle's), the vague-name title (`Values::texts()`) and the
separate-front-pages hreflang cluster read.

`state()` also reads Canvas's staged "Set as homepage" (section 11) to tell
the dialog `current`, `staged` or `leaving`; public output reads the current
setting only.

## 3. The three scopes

| Scope | Stored in | Written by | Goes live |
|---|---|---|---|
| Page | base field `canvas_metatag` on `canvas_page` (`string_long`, translatable, revisionable), sparse JSON | `PUT /draft/canvas_page/{id}` into the page's Canvas draft | when the page is published in Canvas |
| Template ("Every Article") | third-party setting `canvas_metatag.values` on the node type's `full` `ContentTemplate` | `PUT /draft/content_template/{id}` into the template's Canvas draft | when the template is published in Canvas (which also enables it) |
| Site | config object `canvas_metatag.site` (`identity` + `values`) | `PUT /site` | immediately; last save wins |

Allowed keys per scope (`Values::KEYS`):

| Key | Page | Template | Site |
|---|---|---|---|
| `title` (main part) | yes | yes | no: each page's own title |
| `title_end` (ending) | yes | yes | yes |
| `description` | no: Canvas's own Page data field, its input hidden there for SEO editors | yes | no |
| `canonical` | yes | no | no |
| `social{title,description,image}` | yes | yes | no |
| `robots{...}` (AI use included) | yes | yes | yes |
| `expires` (the stop date) | yes, typed | yes, typed or linked | no |
| `tags` (other tags) | yes, typed | yes, typed, linked or composed | yes, typed, no `off` |
| `schema{type,props,custom,skip,main}` | yes | yes | no |
| `schema.extend` | `#primary`, `#webpage` | `#primary`, `#webpage` | `#identity` |

A page's description is Canvas's own `description` field. The dialog edits it
by dispatching into the editor's Page data form (section 9), so it is saved,
reviewed and published by Canvas like any other Page data change. For an
editor with `edit canvas metatag`, Page data keeps that input in its form but
hidden (`hidden="hidden"` on its wrapper), so the dialog is the one place to
edit it and Canvas still saves what the dialog hands over (section 10).

Page and template values live in Canvas drafts, so they show in "Review
changes", are discarded there, and publish with the rest of the draft. The
module never saves a page or a template itself (section 9).

Site identity (`kind` organization or person, `name`, `separator`, `logo` and
`default_image` media UUIDs, `same_as` profile URLs, `verification` codes) is
site-only and has no draft.

## 4. Data model

The shape is the same in all three places, minus the keys a scope does not
allow: JSON text in the page field, a config mapping for the template and the
site (typed in `config/schema/canvas_metatag.schema.yml`). Empty values are
pruned and map keys sorted (`Values::canon()`), so an empty override is no
value at all (`Values::encode()` returns NULL), and Canvas's draft hash does
not change when nothing changed.

```json
{
  "canonical": "/plans",
  "robots": { "max_snippet": -1, "noindex": true },
  "schema": {
    "custom": "{\"@type\":\"FAQPage\",\"mainEntity\":[...]}",
    "props": { "offers_price": { "text": "25" }, "offers_priceCurrency": { "text": "EUR" } },
    "type": "Product"
  },
  "social": { "image": { "media": "<media uuid>" } },
  "title": { "text": "Plans and prices" },
  "title_end": { "text": "" }
}
```

- Every value (title, title ending, description, social title, description
  and image, each `schema.props` entry) is a map with exactly one key
  (section 5): `{"text": ...}`, `{"fact": ...}`, `{"media": uuid}`,
  `{"source": {"expression", "sourceType"}}` or, at template scope where the
  place composes, `{"parts": [...]}`: typed text, facts that read as words
  and sources, in order (section 5). `{"text": ""}` is stored only as
  `title_end`, where it means "No ending". Lengths of typed text: title 255,
  description 1000, social title 255, social description 1000, a schema
  property 2000.
- `canonical` is a path on the public base (one leading slash, RFC 3986
  characters plus non-ASCII letters) or an absolute http(s) URL with a host
  and no credentials; never a fragment.
- `robots`: booleans `noindex`, `nofollow`, `nosnippet`, `noimageindex`;
  integers `max_snippet` (-1 to 1000) and `max_video_preview` (-1 to 3600, 0
  a still image); `max_image_preview` one of none, standard, large; AI use
  `ai_answers` (allow, own, deny) and `ai_training` (allow, deny). AI use
  lives in the robots map so that it merges per directive and follows a
  translation's inherited robots, although it is emitted as its own tags.
- `expires`: a value of kind date, typed `YYYY-MM-DD` or `YYYY-MM-DDTHH:MM`
  (site time zone; "Enter a date." otherwise), or at template scope a date
  fact or a date field source; the dialog's menu offers date fields only.
  It never composes.
- `tags`: up to 20 rows, at most 10 per key, and up to 20 keys turned off
  besides (a key turned off is not a row). A row is `{element: meta, attr:
  name|property, key, value}` or `{element: link, attr: rel, key, type?,
  value}`, or the same identity with `off: true` (page and template). `value`
  is a value: typed text everywhere; at template scope also a link, and for a
  meta row's content a composition (title-like: `Values::composes()` is true
  for `tags.N.value`). A row's identity is `meta:<key>` (name and property
  alike) or `link:<rel>[:<type>]`, keys compared without case. Rules:
  `Values::tagProblem()` (shape, key `[A-Za-z][A-Za-z0-9:._-]{0,63}`, keys
  the module sets with the control that sets them, denied keys with a
  reason, verification names and keys ending in a `verification_suffixes`
  entry at Site only, relations `me`, `author`, `license`, feed `alternate`) and
  `Values::tagValueProblem()` (script, data and file schemes after
  `scheme()`'s clean-up; an address absolute http(s) or a path from `/`,
  `Values::PATH`, the canonical's characters plus a fragment). The dialog
  mirrors both in `tags.ts`, and `tests/fixtures/text-cases.json` ("tags")
  holds the typed cases both sides run.
  They read `data/head-tag-policy.json` (`Values::tagPolicy()`), over a
  floor in code that the file cannot lift (`Values::TAG_FLOOR`: the
  elements and link relations; the row's attributes and `scheme()` are code).
- `identity.verification`: up to ten `{name, code}`; the name one of the
  policy's verification names, the code 1 to 128 of `[A-Za-z0-9_.=-]`. A name
  may repeat; a name and code pair is kept once.
- The publisher (`Values::cleanPublisher()`): `site_name` and `legal_name`
  at most 255 characters, `description` at most 500, plain text; `email` an
  address of at most 254; `telephone` 4 to 30 of digits, spaces, `+().-/`
  with at least four digits; `address` `{street, postal_code, locality,
  region, country}`, each at most 255, the country an ISO 3166-1 code, and
  any part needs the country and a country needs a street or a city;
  `opening_hours` in the grammar `SchemaGraph::hours()` reads ("Mo-Fr
  09:00-17:00; Sa 10:00-14:00", ranges in order, never overlapping);
  `subtype` `Organization` or one of `Values::businessKinds()`; `links`
  `{same_as: {source: region|front_page, uuid, props ≤ 10, hosts? ≤ 10},
  email: {source, uuid, prop}}`, props of `[A-Za-z0-9_]` and hosts as
  lower-case host names. All are the same in every language (typed
  `string`, never translatable).
- `schema.type` is a key of `data/schema-types.json` (read mode keeps a type
  the registry no longer has, so the dialog can say so; output is a web
  page); `schema.props` are that type's property keys; `schema.custom` is
  custom JSON-LD text, stored as written (section 7); `schema.skip` lists
  the `@id`s, as written, of hand-added items left out until they are on
  the page (cleaned against the custom JSON-LD on every read and write);
  `schema.extend` holds details added to the module's own nodes, as written,
  by short id; `schema.main` is the `@id` of the hand-added item a plain web
  page is mainly about.
- `canvas_metatag.site:currency` is an ISO 4217 code (`data/currencies.json`)
  or empty: the currency of every price that names none.

`Values::clean($input, $scope, $accepts, $inheritedType)` is the one
validator. `$accepts($source, $kind)` says whether a field link is offered
(`Sources::accepts()` for a template, never for a page or the site).

- Write mode (`$accepts` given) reports every problem as
  `dotted.path => sentence`; the API answers 422 with that map. A value with
  two keys, a fact a place does not offer, or a link the menu does not offer
  is refused. A stored link whose field is gone is kept as it is, so the other
  values stay savable.
- Read mode (`$accepts` NULL) drops what is invalid silently and keeps links,
  which output reads later (a link that reads nothing gives the default).
  Everything stored is cleaned again in read mode when it is read, so a value
  that bypassed the API (config import, JSON:API, custom code) still comes out
  safe.
- Scope rules: a page may link only `title_end` (to Site name),
  `social.image` (to Image) and schema details that are not text; the site
  may link only `title_end` to Site name. A template may link every value.
- Control, C1 and bidi override characters are stripped; typed text is never
  trimmed, scanned or rewritten otherwise. Braces in typed text are text.

The registry `data/schema-types.json` describes eleven types (`WebPage`,
`AboutPage`, `ContactPage`, `CollectionPage`, `Article`, `BlogPosting`,
`NewsArticle`, `Event`, `Product`, `Service`, `ProfilePage`). Six are kinds
the editor chooses ("What this page is": `kind` with its label, its name in
a sentence, what it can earn, what it is not for, an icon and an order); the
rest are variants of one (`variant_of`, chosen under `variants`: "Kind of
article"). An entry has a label, a `page_type`, optionally a `primary_type`,
`og_type`, `refs` to our own nodes (a ref may be conditional: `if` a gate
detail has a value, `unless` a detail is set), `nested` types, `main` (the
details shown before More details), `slots` and `say` (the read-back's
sentences, section 7), and `props` with `key`, `kind` (text, url, date,
number, enum, currency, image), `default` (a value, usually
`{"fact": ...}`), `level` (required: the main node is withheld without it),
`options`, `option_labels`, `pattern` and `emit: false` (a gate: stored,
never in the graph, such as "Bought on this page"). One level of `extends`;
a variant never inherits its base's kind.
`SchemaGraph::validLiteral()` is the only check of a literal against its
property; the cleaner, the graph builder and the AI submodule all call it.

## 5. Dynamic values (facts and links)

A value is typed text, a fact, a chosen image or a link to a field. Typed
text is never scanned: `{site}` typed into a title is the six characters.

| Fact | Value | Kind |
|---|---|---|
| `title` (Title) | the entity label | text |
| `description` (Description) | page: Canvas's description field; node: the first `text_with_summary` field's summary, else the first plain or formatted text field named for a description (`Values::isNamedFor()`, `data/value-words.json`) that has text and the visitor may view, else that summary field's text cut at 160 | text |
| `site` (Site name) | identity name, else `system.site:name` | text |
| `url` (Page address) | the entity's own public URL | address |
| `author` (Author) | owner's label (`view label` access) | text |
| `published`, `modified` (First published, Last updated) | `created`, `changed` as ISO 8601 in the site timezone | date |
| `image` (Image) | page: its `image` media; node: the first image field that resolves | image |

`Resolver::facts()` lists them with their labels, kinds and, for a node,
which field Description and Image come from. Which facts a place offers is
`Values::FACTS` and the registry's kinds.

A link (templates only) is a Canvas entity-field prop source,
`{"expression": "ℹ︎␜entity:node:article␝field_summary␞␟value", "sourceType":
"entity-field"}`, stored as Canvas stores it in a component input.
`src/Sources.php` is the only file that calls Canvas's prop source code
(`BoundaryTest` enforces it):

- `vocabulary($bundle)`: what Canvas's `PropSourceSuggester` offers for a
  synthetic component with one prop per kind (text, address, date, number,
  image), labelled by Canvas's `Labeler`, in the order of the bundle's form.
  Adapters, the title, created, changed and owner fields, the module's own
  field, comment fields, any path through an account, file URIs, Canvas's
  computed addresses (`␞␟url`: a reference's URL, a link's resolved URL,
  which keep the value and access of the first account that read them; a
  link is read through its `uri`) and image objects other than the standard
  one are left out. A reference's own name (its `title` or `name`) is marked
  `names`: a filter for the reference finds it first. Formatted text is read as
  stored (`value`, `summary`), never as `processed`; a text list gives its
  stored key (its label is shown); a decimal, which Canvas never matches, is
  added as the module's own `decimal` row, read as its stored digits. The
  parts of a field of type `address` (Canvas never matches them either: the
  Address item's `string` properties lack its `StringSemantics` constraint)
  are the module's own rows too, on the type and through one
  `entity_reference` field to each bundle it lists (never through an
  account): line 1, line 2, postal code, locality, administrative area and
  country code, labelled "‹Field› › Street address" and so on and marked
  `address` with the address shape's part they fill (`line2` fills none),
  built with Canvas's `FieldPropExpression` and `ReferenceFieldPropExpression`
  and evaluated by Canvas like any other row. No class of the Address module
  is used. The standard image object is rewritten to read the
  file's URI. Cached per bundle and language with `entity_field_info`,
  `config:media_type_list` and the form display's tag, and for the rest of
  the request in `cache.memory` with the same tags (typed as any backend:
  while updates run, every bin is an update backend that keeps nothing). A
  build that throws is logged once and gives no rows for five minutes, and a
  head built meanwhile is cached only until the next try.
- `evaluate($source, $host, $kind, $cacheability)`: `[status, value]` with
  status `ok`, `empty`, `hidden` (Canvas denied `view` access on a hop) or
  `broken` (not offered any more, another kind, another bundle, malformed,
  or anything Canvas throws). Never an exception.
- Account rule: when anonymous visitors may view the host, the link is read
  as anonymous (account switcher) and only tags and max-age are kept, plus
  `config:user.role.anonymous`; so a published head never varies by user.
  Otherwise (an unpublished preview node) it is read as the current user with
  full cacheability.
- A multi-value field gives its first non-empty item. Dates become ISO 8601 in
  the site timezone (a date-only value stays a date); formatted text becomes
  sentences and, for a description, an excerpt of at most 160 code points
  (`Values::excerpt()`).

`Resolver::link()` finishes a value: an address on the public base, an image
through its file (public files only). `Resolver::sourceRows()` gives the
dialog every row with the previewed node's value and status.

Formatted text is reduced to plain text in `Values::fromHtml()`: the content
of `script`, `style` and `template` elements is removed first (also when the
element is not closed), then tags. The end of each heading, list item,
definition, table row and caption, and the start of each list and heading, is
marked before tags go; after entities are decoded a mark becomes a full stop,
unless it follows a sentence or clause mark (Latin, CJK in full- and
half-width forms, Arabic, Urdu or Devanagari; closing quotes and brackets
after it included) or nothing, so "Made to last", a nested list and a table
read as sentences, not as one run-on line.

The dialog shows a link or a default as a box that names its source and the
previewed value; the link button and the box open a menu of the type's fields
(levels for references) and the facts, grouped as "Automatic" (`LinkMenu.tsx`,
`Value.tsx`, `entriesFor()` in `values.ts`). Each group is a `role="group"`
named by its heading. A fact that reads a field says "from ‹via›" beside its
label; at template scope Description and Image without a `via` (the resolver
sets it from the type's form, with or without an item) are listed last in
their group, disabled ("No post has one"), and a Default box that follows one
says the same; with an empty filter the fields the server marks `named`
(`Values::isNamedFor()`, the resolver's rule) come first; a menu that links
the whole value leaves out the default the place follows (`withoutDefault()`),
while adding or replacing a part of a composition offers it. A chip of a fact
is named by its label and says "from ‹via›" in its tooltip and the composer's
description (`chipTitle()`, `compositionSaid()`); the Default box's words come
from `boxTag()` and `boxSaid()` alone.

### Compositions

`Values::composes($prop, $path, $scope)` says where a value may be a
composition: at template scope the title's main part, the description, the
social texts, and a structured data detail the registry marks `compose`
(`RegistryConsistencyTest` allows it only on free text). `Values::titleLike()`
splits those places: title-like (at most two items of a field, no long text)
and description-like. The title ending never composes, but it
takes no long text either (no formatted text and no Description fact): its
menu folds long text away and a write refuses it (`Values::value()`); one
already stored, a field or the fact, is still read, and carried until it is
changed.

- **Storage.** `{"parts": [...]}`, folded to canonical form by
  `Values::fold()` (adjacent text merged, whitespace trimmed before the
  first field and after the last, kept between them; one field alone is that
  link, text alone typed text), so every value stored before is already
  canonical. `Values::canon()` and `model.ts prune()` leave a part list as
  folded. The config schema types `canvas_metatag.value_part`, and the
  `CanvasMetatagValue` constraint (`src/Plugin/Validation/Constraint`) refuses
  a malformed shape wherever the template is validated (Canvas, recipes,
  validation tools): one key per value and part, no empty list, at most
  `Values::MAX_PARTS` fields and facts. Whether the bundle offers a source is
  checked on write only (`Values::clean()` with `accepts`).
- **The `words` form.** A place that composes reads fields as words for
  people: `Sources` takes the forms `words` and `line` (a title-like part:
  no formatted text), fitting a row that gives text, a date or a number.
  `Sources::evaluate()` in words returns every item visitors may see as
  machine values (a field of several values is read item by item, a delta in
  the expression, so one hidden item never hides the rest; a text list's
  label is read with the configuration language of the host, or of the page
  that names it) and how to read
  them; `Words` (Resolver side, the only formatter) gives dates in the long
  style of the item's locale (its language with its region, else the site's
  default country) through `intl`, decimals to their scale, and joins items
  with the locale's list separator from ICU data, two and a plural "and ‹n›
  more" where title-like. `Resolver::sourceRows()` sends those words as each
  row's `text` (`line` when it differs, `part` for a long text), and the
  dialog never formats them; the state's `date_locale` (`Words::locale()`
  for the item) is the locale the dialog writes its own dates in, so a date
  reads one way everywhere.
- **Joining.** `Values::compose()` (and `compose()` in `values.ts`, pinned by
  the compositions of `tests/fixtures/text-cases.json`) keeps a field or fact
  with its words: the lead-in with the first unless it ends in label
  punctuation, a run between two with the one after it except a closing mark
  at its start, which goes with the one before, a run that goes with the field
  after it only once one before was kept (and the closing mark of an opening
  mark left out with it), and never a trailing run of separators. It returns segments: `Values::texts()` keeps them for the
  title's main part, so a cut drops whole fields before words. A long text in
  a description-like composition gets the room the rest leaves of 145
  characters, one desktop result line (`Values::LONG_ROOM`,
  `Values::sentences()`).
- **One reader.** `Resolver::read()` reads every value shape for an entity,
  memoised by entity, field and form; `resolve()` uses it with the host's
  facts and `target()` with the referenced page's own. `Sources::reading()`
  asks anonymous access to each host once while a head is built.
- **Writes.** `ApiController::putTemplate()` accepts a source already stored
  in the same value, at any position, so the words around a deleted field
  stay editable; `carry()` compares canonical forms. `broken()` reports a
  composition's parts by `path.parts.N`.

No Canvas API is used beyond those listed in section 11: a composition is the
module's own list of the source shape Canvas already stores
(`BoundaryTest`).

## 6. Inheritance and output

### Layers

`Resolver::layers($entity, $draft)` returns four cleaned layers:

- `site`: `canvas_metatag.site:values`, read with config overrides;
- `identity`: `canvas_metatag.site:identity`;
- `target`: the page field, or the node's `full` template setting (its Canvas
  draft when `$draft`);
- `from_default`: for a page translation that is not the default one, the
  default translation's `robots`, `social.image` and `schema.type`. The
  translation's own `schema.props` are cleaned against that inherited type.

`Values::cascade()` then takes `title_end` from the target, else the site,
merges `robots` per directive (target wins, AI use included), and takes
everything else from the target only. There is no site-wide title,
description, social text or stop date by design.

Other tags layer per key in `Values::cascadeTags()`: the Metatag module's
(`Resolver::metatagTags()`), the site's, the target's. For each identity the
nearest layer that mentions it wins with all its rows; `off` removes it.
Each layer keeps its order. A page translation inherits no rows and no stop
date (`from_default` carries robots, the type and the image only).

### Text outputs (`Values::texts()`)

```
title_main         = title value                -> else Title fact
title_end          = title_end value            -> else Site name fact
                     ({text: ""}: no ending)
title              = title_main + " " + separator + " " + title_end
                     (either part alone when the other is empty)
description        = description value          -> else Description fact
social_title       = social.title value         -> else title_main
social_description = social.description value   -> else description
```

Over 255 characters the title's main part is cut at a word and the ending
stays whole.

Each is cut by `Values::cut()`: `Values::plain()` removes controls,
collapses whitespace, trims and cuts to the limit in code points, never inside
an extended grapheme cluster (an emoji sequence, a flag, a letter with its
marks is left out whole; PCRE `\X`, `Intl.Segmenter` in `model.ts`). A cut
inside a word then backs up to the last space when that space is within the
last tenth of the limit, and the title's separator check removes a separator
the cut left at the end. Structured data values, URLs and the site name get
`plain()` only. A node's `{description}` cut from its text (160 code points,
at a word) drops a split cluster the same way (`Values::whole()`). The output
is plain text; the consumer escapes it.

### Other outputs

- Canonical: the override (a path is put on the public base), else the
  entity's own URL (`Resolver::url()`).
- Robots: fixed directive names in a fixed order (`noindex`, `nofollow`,
  `nosnippet`, `max-snippet`, `max-image-preview`, `max-video-preview`,
  `noimageindex`, `unavailable_after`); free text never reaches it.
  `max-snippet` is left out under `nosnippet`. The stop date
  (`Resolver::stopDate()`): a date alone is 23:59:59 that day, every value
  ISO 8601 with the site zone's offset; it is also `article:expiration_time`
  for articles. No max-age: the head's text does not change over time.
- AI use: one meta tag per directive that is not Allowed, named for the
  policy's `ai_use_crawler`, answers before training (`Values::AI_USE`).
- Verification codes: one meta tag each, in stored order, on every owned
  route.
- Image chain: `social.image` (a chosen image, the Image fact or a link),
  then the Image fact, then the site default image. Each must resolve for the
  anonymous visitor, else the next is tried. The result carries `source`:
  override, entity or site.
- Hreflang: one alternate per published translation plus `x-default` (the
  default translation), only when there are two or more.
- `og:type` is the registry's `og_type` (`article` for the Article family),
  else `website`; `article:*` times only for those.

## 7. JSON-LD `@graph`

`SchemaGraph::build()` emits one `{"@context": "https://schema.org",
"@graph": [...]}`. `{home}` is the public base plus `/`; `{url}` is the
entity's own public URL, never the canonical override, so a page's identity
does not move when its canonical does.

| Node | `@id` | When |
|---|---|---|
| Organization, a kind of local business, or Person | `{home}#identity` | always |
| ImageObject (logo) | `{home}#logo` | the identity's logo resolves, else the default theme's own logo (never core's) |
| WebSite | `{home}#website` | always |
| WebPage (or the type's `page_type`) | `{url}#webpage` | always |
| ImageObject (page image) | `{url}#primaryimage` | an image resolved |
| primary node (Article, Event, Product, ...) | `{url}#primary` | the type has a `primary_type` and every required property resolved |
| BreadcrumbList | `{url}#breadcrumb` | the page is not the front page and its trail has two crumbs or more, whatever renders on it (below) |

The identity and the website carry the identity's other names as
`alternateName`, in their order, on every owned page, each without the name
it carries itself (the website's own name may be one of the organization's
other names). The front page's page
node (section 2, "The front page") is `about` the identity; no other is.

The publisher (describe-the-publisher): the identity's `subtype` makes it an
`Organization` or one of `Values::businessKinds()` (the registry's kinds of
place without the venue); a local business alone carries
`openingHoursSpecification` (`SchemaGraph::hours()` grammar). The identity
carries its `description` when set, a person's too; an organization also
carries `legalName`, `email`, `telephone`, `slogan` (Drupal's, in the page's
language) and `address` (`SchemaGraph::addressNode()`: a street or a city,
and a country), a person none of these. The website's `name` is
`identity.site_name`, else the identity's name, and the Site name fact
follows it. Profiles and email may follow a component's links (`Publisher`,
section 13). Only the owned front page falls back to the identity
description (`Resolver::siteDescription()`, cut as a derived one), and the
site card's line falls back to its first clause (`ShareCard::siteLine()`),
both only in the default language: the description is written in it. Page
features (a page's `local-business`) never judge the identity; its own
features (`node` in the rules) judge it as any kind of what it is, so a store
publisher earns **Logo** as an organization and **Business details**, and
never judge a place a page is about (no "not shown here" beside its
**Local business**). A job
workplace at the publisher's address (`{fact: identity}` on a `ref` with
`inline`) is an inline `Place` with that address, never the identity's `@id`;
a profile page about a person publisher is the identity (`Resolver::target()`
`publisher`).

These ids never change after release: other pages and search engines refer to
them. The page node points at the primary node through `mainEntity` only when
it ships. When a required property is missing the primary node is withheld.
Building reports, with the graph: `withheld` (`missing`, `dropped`: required
values that gave nothing or did not fit, and the node as it would have been),
`dropped` (every value that did not fit its kind, with what it gave),
`sources` (each value's branch: `set`, `default`, `site`), `gates`,
`unknown_type`, and `nodes` (every node with its origin `site`, `page`,
`main` or `hand`, its place in `@graph`, or why it was left out:
`withheld`, `skip`, `reserved`, `duplicate`). Nothing is silent.

### Value shapes: groups, lists, references

`data/schema-types.json` describes each type's properties with a few value
shapes instead of one kind per schema.org shape. `SchemaGraph::types()`
expands them at load; the client receives the expanded registry.

- **Shapes and groups.** `$shapes` (address, venue, who, geo, pay, tickets,
  nutrition) list their parts in a fixed order and what they `require`
  (each entry a list of parts of which one must be set). A type's group
  entry (`group`, `use`, `label`, `level`, `ref`) becomes one property per
  part, keyed by path as before (`location_address_postalCode`), plus the
  group's reference (`location`) when it has one; the type lists the group
  under `groups` and each nested node's type under `nested`. A group is
  emitted only when its requirements resolve; otherwise it is reported under
  `incomplete` and the verdicts judge the node with the group as it is
  (`judged`), so a verdict names the part it misses. A required group left
  out withholds the main node. A group's name part is labelled by the group
  outside it ("Venue") and by its own label inside it (`short`).
- **An address's default.** On a template whose type has exactly one Address
  field of its own, holding one address, `Sources::addressDefault()` gives
  its parts' links by the address shape's part (none while a stored part of
  the group reads through a reference, by its row or, once the field is gone, by its expression: one address never mixes two items;
  the dialog mirrors that with `draftRegistry()`), and `SchemaGraph::types($address)` makes each the
  `default` of every address-shape part that has none: a place's, a venue's
  and a workplace's alike, so a part set by hand wins alone. `build()` takes
  it from `ctx.address` (`Resolver::head()`), `Resolver::target()` reads a
  referenced node with its own bundle's, and the state route sends a
  template's registry with it, so the dialog's Default boxes, group lines
  and checks need nothing else. A head with an address group carries
  `entity_field_info`; the head reads the default only for a
  type with an address group, `target()` only for a place's own address, and
  `types($address)` builds each default's registry once. Wherever a stored
  value gives nothing, `target()` reads the default, as `build()` does. The
  dialog's "Link all parts to ‹Field›" (`addressFields()`,
  `addressSteps()` in `values.ts`, pinned rows from `wholes` in
  `Value.tsx`, the menu opened at its top level, on the step for a part
  nobody set) writes the five part links in one apply, or, for the field the
  parts follow by default, clears them ("Follow ‹Field› again"); a place's Address box whose parts all read one field's
  counterparts, linked or by default, shows that field's tag
  (`linkedAddress()`; "Default · Address" while none is set). Checks judge
  a part linked to the field part it follows by default as they judge the
  default: not against the page's text; any other address is looked for once, by its street or city. A field removed behind a reference
  reads `missing`, named "‹Reference› › ‹machine name›" (`Sources::gone()`).
- **Scopes.** A type or a property lists the scopes where it is **not**
  offered, with a reason (`component`: only a component mapping could fill
  it; `policy`). `SchemaGraph::offered()` is read by `Values::clean()`
  (refused with "This comes from a field or a component."), by `build()`
  (ignored), and by the dialog (not shown). `CoverageContractTest` and
  `coverage.test.ts` fail when an offered property has no way in that is not
  custom JSON-LD.
- **Lists.** A `list` property takes every item of a linked multi-value field
  (`Sources::evaluate(..., TRUE)`), in field order, without empty items, up
  to its `max`; one formatted text gives its list items, else its paragraphs
  (`Values::items()`), one plain text its lines. Lists of references, URLs,
  images and codes drop repeats; lists of text keep them. A typed value is
  several codes on a code list (`FI,SE`), one value on a URL, image or
  reference list, and refused on a text list. A list of one is emitted as
  its item. `join` makes several values one text; `item` wraps each
  (`HowToStep` when there are several, `Country`).
- **References.** A `ref` value is the publisher (`{fact: identity}`), a
  reference field on a template, or a name (`{text}`). Only as many targets
  as the property emits (`max`) are read; the rest are counted as over the
  cap, never read. `Resolver::target()` reads each
  target's own SEO values and fields, never its rendered page and never its
  references: its label, public URL, the kind it is described as (a
  restaurant is a local business, a place and an organization:
  `SchemaGraph::ancestors()`), its address when it has one, and, for a
  course, whether it has a summary. An accepted target is emitted as
  `{@id, @type, name, url, address}`; any other gives only its name, which a
  group keeps beside its own parts, and is reported under `refs_inline`; a
  target visitors may not see, in the host's language, is never named
  (`Resolver::target()` checks the translation and gives NULL, once per
  target; `dropped_items`, reason `hidden`). A kind of place linked to a field counts only when it is a
  listed kind. Its cache tags join the head; a target no template describes
  yet joins it with its bundle's template, or the template list, so that
  describing it later rebuilds the head. A list group with one target that
  gives only a name (a workplace page described otherwise) keeps its own
  parts beside it, as a venue does. On a Canvas page an organizer or a
  recipe's author nobody set is the publisher (`page_default`), reported
  under `defaults`; "Someone else" not named yet is stored as `{text: ''}`
  on the reference (kept by `Values::canon()` and the client's `prune()`, as
  "No ending" is), so the default stops and nothing is emitted. A required
  group nothing was set for withholds the main node; one set but incomplete
  is left out and reported, so an event that shipped with only a street
  keeps its Event.
- **Enum emission.** `emit` is `url` (`https://schema.org/X`, the default),
  `code` (`FULL_TIME`, `FI`), `type` (the main node's `@type`: a kind of
  place) or `false` (a gate).
- **Durations, hours, pay.** A duration is a whole number of its `unit`; a
  linked one keeps the unit its field counts in beside the source
  (`{source, unit}`); emitted as ISO 8601, at most 30 days
  (`SchemaGraph::DURATION_MAX`, also in `controls.ts`). `pair` emits prep and cook time
  together or neither (`unpaired`). Opening hours are one week in a small
  grammar shared with the dialog (`SchemaGraph::hours()`, `controls.ts`,
  `tests/fixtures/hours.json`); weekly days with the same times share a node,
  a dated entry is its own, dates that have passed are left out (the head is
  then cached until the day ends). Pay with one amount is a `value`; From
  above To is left out (`pay_order`).
- **The job description** is the only text kept as markup:
  `SchemaGraph::filterHtml()` keeps `p ul ol li br strong em` and `a` with an
  absolute http(s), `mailto:` or `tel:` `href`; any other `a`, a site path
  included, is unwrapped to its words with its close tag. A link ends the
  one open before it, as a browser reads it, and a kept link left open is
  closed at the end. It removes the content of script, style
  and template elements, and escapes every other `<` in the same pass as the
  tags, so removing a tag never forges one. It cuts at 20,000 characters;
  then every `<` that does not start one of the tags it rebuilt is escaped,
  so a tag the cut splits stays text. Markup with no words is left out. It
  is linked only
  (`link_only`), never typed or proposed by AI; job postings are offered on
  templates only. Where the work is (`work`: on site, fully remote, on site
  or remote) is a gate: remote gives `jobLocationType` `TELECOMMUTE`, and it
  gates the workplace and the applicant countries (a group's `when` holds
  for each part). A one-of requirement names the alternative an answer has
  not ruled out (`SchemaGraph::asked()`).
- **Each page's own** (`per_item`): a closing date, performers, a venue page
  and a workplace page are linked only on templates
  (`SchemaGraph::typable($prop, $scope)`), never typed once for every page.
- **A country** is a code; a linked one in lower case is upper-cased, and a
  name stored before countries were codes is kept when read, so the report
  lists it as dropped.
- **A list page** (`CollectionPage` with `items`, templates only) is the page
  node's `mainEntity`: an `ItemList` of the public pages a reference field
  holds, in order. The course list feature counts the linked courses that
  are complete (`items` in the report; `features()` reads it).

Commerce: a price billed every month or year (`billing`, a gate) is also
emitted as `offers.priceSpecification` (a `UnitPriceSpecification` with the
`billingDuration` and the unit code `MON` or `ANN`); a product's offer has
the identity as `seller` only when "Bought on this page" (`sold_here`) is
yes; a price's currency defaults to the site currency (never an offer with
no price). An image a main node takes
by default is the one chosen to share the page, else the page's own, never
the site default.

### The page's components and its breadcrumb trail

`Sources::tree($entity, $draft)` gives the component trees that render on
the entity's page, as Canvas builds them: a Canvas page's own tree (owner
`page`); a node's template tree with the node's content in each exposed slot,
merged by Canvas's own `ContentTemplate::getMergedComponentTree()` (owners
`template` and `item`; a slot field visitors may not view keeps the template's
default, decided by the account rule as values are), its valid draft in
previews; a disabled template is read in its own preview only, as Canvas
renders it nowhere else. Nothing in the head comes from the page's chrome,
so the head never reads it and never carries its cache tags: only
`tree(chrome: TRUE)` adds it, the page variant `PageVariantResolver`
resolves, else the default theme's legacy page regions (owner `region`), as
published, for `Publisher` (the site's identity links follow a footer
there). A draft of the chrome changes nothing the dialog shows.
`Sources::instances()` lists what renders: each instance with its component,
its owner and the version it was placed with; a personalization case other
than the one Canvas renders for a visitor in no segment (its `segments` hold
`default`) is reported (`personalized`)
and what is inside it left out with it, and an instance whose component or
version cannot be loaded is reported and logged (`error`), what is inside it
left out with it. A failure of the whole reading (Canvas cannot build the
tree) is caught in `Resolver::trail()`: the head is built without component
values and reports one `error` with an empty uuid and component; a
breadcrumb builder that fails costs the trail only, reported as one `error`
with an empty uuid and the component `breadcrumb` (never a component id,
which is `{source}.{name}`). The trail does not read the tree, so a tree
that cannot be read keeps it. What was
left out is the report's `skipped_parts` ({uuid, component, label, owner,
reason, prop?, version?}); the dialog lists all but `personalized` under Good
to know, for site builders only, one row per component, reason and prop with
how many copies.

`Sources::props($instance, $kinds, $page)` reads chosen props of one
instance against the prop definitions of its own version
(`Component::getSettings($version)`): a prop that version lacks is
`prop-missing` (with the prop and version) and gives nothing. Each value is
evaluated by the account rule of linked values (`read()`: anonymous when
anonymous visitors may view the page), whatever its source: a static input is
evaluated as Canvas builds its source from the definition. An image is read
through its file with the same expression rewrite as a linked image (never
`src_with_alternate_widths`), formatted text as stored; a value visitors may
not see is `access`. The instance's own cacheability is collected apart: on
a page anonymous visitors may view, a value that varies by `user` or
`session` (the contexts `read()` records apart before it drops them, as an
anonymous reading keeps tags and max-age only) or a max-age that is not
permanent leaves the whole instance out (`cacheability`) and adds nothing to
the head; a page they may not view is read as the user who asks, whose head
it is, and keeps its values with their cacheability. A throw costs that
instance only (`error`, logged). `Resolver::parts()` makes addresses
absolute on the public base and images public files with their size
(`uriImage()`). `Sources::usage()` counts the content items (default
revisions, each once) and templates that place a component. The head reads
the instance list (for a paged listing, the skipped parts, and through
`PageContent` for a Canvas page's heading, text and first image); values are
read through `props()` by their consumers.

The breadcrumb trail is the page's place in the site, described on every
page that is not the front page, whatever renders on it (a breadcrumb in
Canvas, one placed through Block layout, a component of the site's own, a
headless frontend's, or none): `Resolver::trail()` asks
`Resolver::breadcrumb()`, apart from reading the tree. It asks Drupal's
breadcrumb builder (`breadcrumb`, the breadcrumb block's own) for the
entity's canonical route,
with the request context's path set to the entity's own path (the path of
its generated address only, since a language served on its own domain is
linked with its host; a path-based trail follows its aliases; a draft's own
alias, not saved yet, as the dialog's address line shows it, compared
decoded and set encoded), with the request context's method GET (the
dialog's draft save is a PUT, and a path-based builder matches the parents'
routes by method) and as an anonymous visitor. When the
request is in another language than the entity, a request for the entity's
own address, with the current session (session-based negotiation reads it),
is pushed and the language manager renegotiated, with the translation's and
the config overrides' language, so aliases, titles and "Home" are the
entity's; what was changed is restored after the call, also when it fails.
Only tags and max-age are kept. Each crumb has a name and an absolute
address on the public base in the entity's language; only the last may have
none. A trail of fewer than two crumbs (a top-level page's "Home") gives no
list: it says nothing about where the page sits. `SchemaGraph` emits the
`BreadcrumbList` (origin `page`; Output names it by its crumbs) and the page
node's `breadcrumb`; `resolve()` returns the same crumbs as `breadcrumb`
({name, url}, `url` null for a last crumb without one; empty on a page
without an address, `addressed()`, and where the graph could not be encoded:
the crumbs go only with the `BreadcrumbList` that ships), which the headless
response carries (§12). The search preview shows the crumbs after the host in
the result's address line, each isolated (`<bdi>`), less the first when the
builder linked it to the front page (the report's `trail_home`). The
`breadcrumb` search feature needs two named items (`rules[].min` on
`itemListElement.name`, mirrored in `features.ts`), which only a hand-added
trail can miss; the module's own trail is judged in the Schema view only,
never as a Checks row, since nothing in the dialog sets it. Its proof says
it is built from where the page sits in the site, not that visitors see it:
search engines' breadcrumb documentation describes the trail as the page's
position in the site hierarchy and requires no visible trail
(`build-breadcrumbs-from-the-api`, which reversed `read-page-components`'
"only where a breadcrumb renders"). For the same reason the names of a
hand-added `BreadcrumbList` are never looked for on the page (so a trail
alone gives the Schema view no "match the page" line, `nothingCompared()`).
One beside the page's own trail is not needed (`model.ts` `secondTrail()`):
the Schema view shows no line for it, Checks asks to remove it
(`hand-trail`, "Remove it" through `removeHand()`, with Undo) and never what
it would need, and the hand-added JSON-LD sheet reads it "Not needed" (the
client-only verdict `not_needed`) with "Remove this trail". A verdict on an
item without an `@id` has no node: `SchemaGraph::features()` gives a
top-level one its place in `@graph` (`at`), which the proof (`judged()`) and
Checks read, so two pasted trails each show their own crumbs. The search
preview finds the module's trail by its report node (origin `page`,
`ownTrail()`), not by its address, so a draft's unsaved alias never drops it
back to the path; its loading skeleton shows the host alone, never path
segments the trail would replace.

### Search features and the report (dialog only)

`data/search-features.json` lists each search feature the module knows
(live or retired, the types it applies to, `required`, `complete`,
`recommended` and rule paths, `not_for` misfits, `where` it shows, at most
two `confirm` guidelines, documented `names`, the source address) and the
date it was `reviewed`. `SchemaGraph::features($graph, $ctx)` evaluates it on
the built graph, following `{"@id"}` references inside it (the withheld main
node is judged as it would ship): one verdict per feature and node, `ready`,
`complete`, `needs` (with what is missing and what sets it), `unanswered`,
`not_fit` (with a reason), `not_here`, `retired`, or `none`.
`SchemaGraph::rules()` checks the hand-added items over the merged graph: a
second identity, a reference to an item of this site that is not there, a
review or rating of the site's own organization (not an employer rating, not
another company), an address that is not a full one.

Delivery and report are two functions: `Resolver::resolve()` builds the head
for every consumer; `Resolver::report()` calls it and adds `features` and
`rules`. Only `ApiController::state()` calls `report()`, so a visitor's
request never computes them (`DeliveryPathTest`). The dialog reads the
graph back (`extension/src/readback.ts`: the first `say` variant whose slots
all resolve, values formatted with `Intl` in the dialog's language, a fact
list when a sentence has no translation) and compares it with the page
(`checks.ts`: text, prices next to a currency with their period, dates as
the same day in any common writing, or a `time` element (`dateOnPage()`,
`timeOnPage()`), images by file, ratings; never codes).

Registry and rules strings are translated on the server:
`scripts/registry-strings.php` writes `src/RegistryStrings.php`, one literal
`TranslatableMarkup` per string (context `canvas_metatag:schema`), and a CI
job fails when it is stale. `/state` carries `registry` and
`search_features` in the dialog's language; a type's `say` is `null` when one
of its sentences has no translation in locale storage. A CI job warns when
the rules were reviewed more than 120 days ago.

Property keys with underscores are paths (`location_address_streetAddress` is
`location > address > streetAddress`), typed by `nested`. Enums become
`https://schema.org/<Value>`; a date-time without an offset gets the site
timezone's offset; ImageObjects leave out unmeasured (0) dimensions.

Custom JSON-LD (`schema.custom`) and added details (`schema.extend`, by
`#primary`, `#webpage` or, at Site scope, `#identity`) are checked by
`Values::checkCustom()` on every read and write, and the dialog's
`extension/src/custom/validate.ts` runs the same fixtures
(`tests/fixtures/custom/`): valid JSON, at most 64 KB as written and 32 KB for
all of a page's texts together counted minified, 1 to 10 objects each with an
`@type` of one to four types, depth at most 8, no `null`, no number that
cannot be written out, only `@type`, `@id` and (top level) a schema.org
`@context` starting with `@`, an `@id` that is http(s) or `#name`, no string
starting with `javascript:` or `vbscript:`, or with `data:` or `file:` followed
by more text, and a re-encode probe with the output's flags. A refusal keeps
its sentence in `errors` and adds `error_paths` ({item, path}). A hand-added
item never takes an id of `SchemaGraph::MODULE_IDS` (`identity`, `logo`,
`website` on `{home}`; `webpage`, `primaryimage`, `primary`, `breadcrumb` and
the prefix `c-` on `{url}`), and two never share one; values stored before
that rule are renamed `‹id›-2` when read (`Values::renameReserved()`); reading
never rewrites the stored text, but the dialog loads the renamed, re-encoded
text, so its next save stores that. A page id other than the ones the module
took later (`SchemaGraph::LATER_IDS`: `breadcrumb`) was the module's own node,
so its renamed item stays left out (`skip`); a hand-added `#breadcrumb` was
output before, so `#breadcrumb-2` keeps its output and references. The text is
stored as written, never re-encoded.

On output (`SchemaGraph::preparer()`), `#name` ids are put on `{url}` except
the short ids of the site's own items, which point at `{home}`; fixed names
(`{title}` …) are filled anywhere in a text (`Values::fillFacts()`); a whole
value `{field.‹name›}` or `{field.‹name›.‹name›}` is filled through `Sources`
for the item being output (`Resolver::fill()`: dates in the site's zone with
their offset, a number only where the name expects one, an absolute address
only where the name expects one, text cut at 5,000 characters at a word; filled
text that starts with a refused scheme is broken, as typed text would be
refused), and `{media.‹uuid›}` with the file's public address; a
fill that gives nothing leaves out the value, an object left with only its
type, id and rating bounds, an emptied list, and an item left with only its
type and id, each reported in `empty`. A nested reference to one of ours
becomes a bare `{"@id": ...}`, or is removed and reported when that node is
not in the graph. Added details merge into our nodes per leaf
(`SchemaGraph::merge()`): objects at any depth, list selectors `offers[*]` and
`offers[name=X]`, `@type` only added to; a value we emit wins and is reported
in `clashes` with its path. `schema.main` makes one hand-added item the plain
web page's `mainEntity`. A graph over 256 KB keeps only our own nodes
(`over`); a graph that cannot be encoded leaves the head without its script
and keeps every other tag (`Resolver::script()`, `unencodable`).

## 8. The emitted head

| Row | Coupled HTML | Headless `head` |
|---|---|---|
| title | `head_title` in `preprocess_html` | `head.title` |
| `description`, `robots`, `twitter:card` | `<meta name>` via `html_head` | `head.meta[]` |
| `og:type`, `og:site_name`, `og:locale` (+ `:alternate`), `og:title`, `og:description`, `og:url`, `og:image` (+ `:type`, `:width`, `:height`, `:alt`), `article:published_time`, `article:modified_time` | `<meta property>` | `head.meta[]` |
| AI use (after robots), verification codes (after the card hint), other meta rows: the Metatag module's, the site's, the target's | `<meta name>` or `<meta property>` | `head.meta[]` |
| canonical, hreflang alternates, the owned front page's icons, other link rows | `<link>` via `html_head` (not `html_head_link`, so no Link headers) | `head.link[]` |
| JSON-LD | one `<script type="application/ld+json">` | `head.script[0]` with `textContent` as an object |

`pageAttachments()` keys each `html_head` item by its list and position
(`canvas_metatag:meta:7`, `canvas_metatag:link:2`): core keeps one item per
key, and rows may share a name (two codes for one service, `article:tag`).
Then `hook_canvas_metatag_head_alter()` runs (section 1), and after it the
structural check (`Resolver::structure()`: meta and link only, string
attributes named with lowercase letters, `:` and `-`, none starting with
`on`, a name, property or relation) and the empty and address rules below,
for every row. A row that fails the structure is logged once per request.
`resolved.sources` names, per list and position, where each added row comes
from: `site`, `target`, `verification`, `ai_use`, `metatag` or
`module:<name>`; `resolved.modules` gives each such module's name, from the
module list, for Output's "Added by". The hook is trusted code: the other
tags policy does not apply to its rows, and its cacheability is merged as
given (`canvas_metatag.api.php`). The Metatag layer is read without the row
caps: Metatag lists its sharing tags first.

The card hint is `summary_large_image` from an effective image of 600 × 157
px (`Resolver::LARGE_CARD`), else `summary`; the dialog's link preview draws a
large card by the same rule (`LARGE_CARD` and `smallCard()` in `model.ts`,
whose numbers also word the reason in its About this preview tip and, through
`largeCardNeeds()`, the size Checks ask for), so the card the head asks for
is the card the editor sees.

Rows with an empty value are omitted; a link whose `href` is not an absolute
http(s) URL is dropped. The coupled adapter also removes core's canonical and
shortlink (`entity_view_alter`) and content_translation's hreflang links
(`page_attachments_alter`) on owned routes, so each exists exactly once.

Escaping: meta and link attributes go through the render system. The JSON-LD
script is the one place this module declares markup safe: it is
`json_encode()` with `JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS |
JSON_HEX_QUOT` (`CanvasMetatagHooks::JSON_FLAGS`), so no text can end the
script element. The headless `head` is JSON; the frontend serializes it
(README, "Headless delivery").

A failure while building the coupled head is caught in
`CanvasMetatagHooks::head()`, which keeps its outcome for the request, so it
is built and logged once however many hooks ask. `HeadFailures::record()` logs
it to the `canvas_metatag` channel, triggers core's page cache kill switch and
counts the page; the attachments and the route entity's build get max-age 0.
So the page is served with core's head (and Metatag's, if installed) and is
cached by neither page cache, the render cache of its entity build, a browser
nor a proxy; the first request after the cause goes away carries the module's
head, with one canonical, and no cache needs clearing. The headless decorator
records and uncaches its response the same way, and keeps Canvas's own head,
without Metatag's (sections 10 and 12). The status report row "SEO for pages"
counts the distinct pages (up to 100) in expirable key-value storage
(collection `canvas_metatag`, key `head_failures`), written at most once a
minute plus once per new page; a cache rebuild (`hook_rebuild`) or 7 days
without a failure clears it. Recording throws nothing of its own. The head may
be lost; the page never is.

### Share images

The image chain (head-output "The social image follows a chain") ends in
`Resolver::share()`: a share version of a chosen or found file, an original
file sent as it is (a chosen image under 200 × 200, or a site that cannot
make images), a card, or nothing. The site's choice for pages without one is
`identity.share_fallback` (`card`, `image`, `none`). The head only computes
addresses; nothing is decoded or drawn at delivery. The one file read is the
EXIF header of a page's own JPEG (`ShareRenderer::upright()`), so its size is
the upright one.

- **`CardInput`** (`Resolver::share()`'s `card`): what a card draws, as plain
  values: layout, the `og:title` as emitted, the small line (`ShareLabel`, from
  the kind registry and the `Words` date), the direction, the langcode and the
  brand (`Resolver::brand()`: Site name, the logo by file URI and changed
  time, else the default theme's own logo by path and modification time, the
  colour, `ShareRenderer::VERSION`), all read from the entity and from
  configuration in the entity's language, never from the request.
  `Resolver::hash()` is the first 16 hex digits of sha256 over its JSON. A
  photo's input (`photoInput()`) is its file id, changed time, the chosen flag
  and the version; an icon's is the brand in the default language.
- **Routes** (`ShareController`): `canvas_metatag.share.entity`
  `/canvas-metatag/share/{langcode}/{entity_type}/{id}/{hash}.png` (the card)
  or `.jpg` (the share version of the entity's own photo: never an address by
  file id), `.share.site` `/canvas-metatag/share/site/{hash}.jpg` (the site
  image's share version, one for every page and language that shares it,
  hashed from `photoInput()` of its file: the site's image is no entity's,
  and an entity's address of it redirects there) and `.share.icon`
  `/canvas-metatag/share/icon/{size}/{hash}.png`, outside the files path, so no web server rule is involved. The route
  requirements check every parameter before anything loads, and the
  controller matches the name case-sensitively (the router does not; its 404
  and 302 answers are plain text, which core's active-link filter skips); the controller checks ownership and
  anonymous view access (404 otherwise), sets the configuration override
  language to the path's langcode, rebuilds the input and renders only when
  its hash is the requested one. Otherwise it answers an uncached 302 (the
  routes' `no_cache` option: core's page cache would keep a redirect for
  good) to the current address, never a lasting 301 (an edit and its undo
  would loop in a shared cache).
- **Storage** (`ShareStore`): under `public://canvas-metatag/share-{secret}/`
  (`ShareStore::dir()`, 16 characters of an HMAC of the hash salt) at the
  route's own path, one folder per entity and language, the site image's
  (`site/`) or an icon size. No
  address under the files path can be worked out or is linked, so a card is
  only ever served by the route, with its `noindex`, on any web server. A
  render writes `{name}.{random}.tmp` and renames it, then deletes the
  folder's other files: renders are deterministic, so no lock. Served as a
  `BinaryFileResponse` with `public, max-age=31536000, s-maxage=86400,
  immutable` (no tags a purger reads, so proxies keep it a day at most);
  cards add `X-Robots-Tag: noindex`. A failure is logged, remembered for
  five minutes in `cache.default` and answered 404 `no-cache`. The marker is
  the draw's start time before drawing: a request that finds one under a
  minute old draws too (same bytes), an older one is a draw whose process
  died (a fatal), so it counts as failed; a `.tmp` left by a dead request
  goes after a minute. `ShareHooks` deletes an entity's folders on delete, translation
  delete, unpublish and loss of anonymous view access (not a forward draft),
  that file's photo versions when a media item is unpublished or deleted or
  a file deleted, everything on a save of the anonymous role, and
  checks GD with FreeType, a local public stream and a test card for the
  status report. Access lost without a save it sees deletes the folder at
  the route's next 404; `ShareConfigSubscriber` deletes every stored card
  when pages without an image stop sharing cards.
- **Renderers**: `ShareCard` (page card, site card, icons, colour and marks),
  `ShareImage` (the 1200 × 630 JPEG of a page's own image), `ShareLayout`
  (title steps and line breaks) and `ShareText` (cleaning, font coverage,
  Arabic forms, right-to-left order) are static GD code with the fonts in
  `fonts/`; `ShareRenderer` is the service that wraps them. The look and its
  measured rules are the change's `reference/` folder; four cards the module
  rendered are committed in `tests/fixtures/share-cards/` with their
  `layout.json`.
- **Previews**: `GET /canvas-metatag/api/share-preview` draws a page's or a
  template preview's draft in memory, with the state route's checks, and
  `GET /canvas-metatag/api/share-sample` draws Site › Sharing's samples from
  the identity being edited. Neither writes a file: the preview answers
  `private, max-age=3600` (its `v` hashes what is drawn), the sample
  `no-store`; a
  draft head (`resolve(draft: TRUE)`) points at the preview, so no public
  address is computed from draft values. A page read as a draft without a
  draft of its own (an editor's preview of a page with no unsaved changes) shares
  what is live, at its public address, as Output shows it.
- **A Canvas page's own content**: `PageContent::read()` gives its first
  heading (the Title fact of a placeholder-named page), its text candidates
  and its component images, through the one component reader ("The page's
  components and its breadcrumb trail"): the page's own tree from
  `Sources::tree()`, what renders from `Sources::instances()` (a personalized
  part gives its default case, what link previews and crawlers get), walked
  in render order, and the text and image props of code components read by
  `Sources::props()` (a block gives nothing; a switch is read through).
  `Resolver::componentImage()` takes the first image visitors may see that
  is large enough (`uriImage()`). The result is kept per page object for the
  request and its tree. `PageText` keeps a key-value index per
  language of which published pages offer which text, and invalidates its tag
  only when a text moves between one page and several.

## 9. Writing into Canvas drafts

### Why the module never saves the page or template

Page and template SEO must publish together with the layout, appear in
"Review changes", and be discarded with it. Saving the entity directly would
publish it immediately and also conflict with the open editor. So the value is
written into the same Canvas auto-save entry the editor writes, under the
editor's own client id, and Canvas's publish stores it like any other field or
third-party setting.

### The editor client id

Canvas's conflict rule is per client: every editor tab has a
`clientInstanceId`, and each auto-save entry remembers the client that wrote it
and a hash. The dialog reads, through `host.ts`:

- `publishReview.clientInstanceId`,
- `publishReview.autoSavesHash[<layout URL>]`: the entry map
  (`{autoSaveStartingPoint, hash}` per auto-save key) for this page
  (`canvas/api/v0/layout/canvas_page/{id}`) or template
  (`canvas/api/v0/layout-content-template/node.{bundle}.full/{previewId}`),
- the langcode, from the page's auto-save key `canvas_page:{id}:{langcode}`.

No token, no write: without both, the target scope is read-only. Right after
a load (another page, or another node in a template's preview) the editor has
not stored the new draft yet: for up to 2 s that state is not shown, the
fields stay as they were and a change typed meanwhile waits for the token.
Stored later than that, the change is kept (the footer says it is not stored)
and goes out once the token is there. A change left in session storage is
restored or offered only for a writable target; a load that came before the
token looks at it again once the token is there. Another node in the same
template's preview keeps the view, its values and any change typed while the
node loads (phase `refreshing`), instead of the loading placeholder.

### The write procedure

```
 dialog (model.ts saveDraft)                 server (ApiController)
 ---------------------------                 ----------------------
 edit -> sessionStorage (sync) -> 400 ms timer
 whenIdle(): canvasLayoutRequestInProgress
             is empty
 PUT draft {values, langcode, ------------>  Values::clean (write mode)
   client_instance_id, auto_saves}           422 -> refused paths; a value
                                               equal to the stored one is
                                               carried forward instead
                                             validateAutoSaves([entity],
                                               only this target's entry,
                                               editor client id) -> 409
                                             read draft (bypass cache), or
                                               clone the stored entity
                                             set field / 3rd-party setting
                                             saveEntity(target, client id)
               <-------------------------    {values} (canonical echo); a
                                               page's answer adds `resolved`,
                                               the draft's head as /state
                                               gives it
 drawn: the previews show `resolved` (the
   values stay unconfirmed)
 quiet(250): no layout request for 250 ms
 GET /state  ------------------------------>  pageContext / templateContext
 canon(state.target.values) == echo?
   no  -> an editor save overwrote ours: retry (max 5)
   yes -> confirmed; newer edits waiting? go again
```

Details that matter:

- The link preview must follow a typed title within a second of the last
  keystroke (share-images). The 400 ms timer and the 250 ms quiet wait leave
  no room for the read-back as well, so a page's write answers with the
  draft's head and the previews show it at once; only the read-back confirms
  the values. A template's write does not: the node it is previewed with is
  the dialog's, not the write's.
- `validateAutoSaves()` is Canvas's own `AutoSaveValidateTrait` (`@internal`).
  With the same client id only the starting point must match; with another
  client id the hash must match too. The trait reads `$this->autoSaveManager`,
  so the controller property must have exactly that name.
- The server reads the draft with `bypass_cache` and writes immediately after.
  Nothing slow may run between the read and the write.
- Canvas's next layout save (`ApiLayoutController::post()`) starts from the
  auto-saved entity and converts only the fields in its form. The
  `canvas_metatag` field has no form display, so it is carried forward, and so
  is the template's third-party setting.
- A value sent back exactly as the draft (or the stored entity) holds it is
  carried forward although it no longer passes (`ApiController::carry()`):
  read mode keeps it, and every other field must stay savable. Site saves do
  the same against the stored site values.
- A page translation's details (`schema.props`) belong to the type it
  inherits from the default translation's draft. While that type differs from
  the published one, `putPage()` writes the translation's details of the
  published type along, unseen and never echoed, so that taking the type
  change back loses none of them.
- A 422 that names new paths is not counted as an attempt: those fields are
  marked refused (the footer says "other changes saved") and the PUT is resent
  with the refused paths at their last confirmed value. A refused field never
  deletes a saved one.
- Writing the stored value back makes Canvas drop the draft (Canvas compares
  hashes), which is how ↺ on the only change returns a page to "no changes".
- The description of a page goes another way: on blur, `host.setDescription()`
  dispatches `formState/setFieldValue`, `layoutModel/setUpdatePreview` and
  `pageData/updatePageDataExternally`, and Canvas saves it with its own Page
  data.

### Never losing typed text

`App.tsx` mirrors every edit synchronously to `sessionStorage` under
`canvas_metatag:pending:<auto-save key>` (`uid`, the server values it was made
against, and the changes). On open, `openPending()` decides: drop (already
saved), restore (same user, same base values) or offer (anything else; the
dialog asks). When the editor moves to another page, and on `pagehide` while
a write is in flight, the waiting change is flushed once with `keepalive`
(otherwise `pagehide` and `blur` start a normal save). Only that flush uses
`keepalive`, because it caps the body at 64 KiB. After a confirmed write,
`refreshPending()` invalidates Canvas's pending-changes query so "Review
changes" updates at once.

### Conflicts and races

| Situation | Result |
|---|---|
| Canvas layout POST in flight when the dialog wants to write | `whenIdle()` waits for `canvasLayoutRequestInProgress` to empty (or the `canvasLayoutRequestComplete` event) |
| Canvas POST lands between our read and write, same client id | not detectable on the server; the read-back after `quiet(250)` sees the difference and retries, up to 5 times, then reports `failed` |
| Another tab or user (other client id) wrote the draft | `validateAutoSaves` -> 409 `conflict`; the dialog shows the conflict strip and offers to reload the editor |
| The editor itself got a 409 (`queryError.latestError.status`) | the dialog goes read-only (`conflict`) |
| Editor store unreadable (Canvas changed shape) | read-only (`store`); site settings still save |
| Two people saving site settings | last save wins, no detection (by design) |

The remaining lost-update window is a Canvas POST under the same client id
that lands inside our read-to-write on the server. The client narrows it; only
an upstream API could close it (section 11).

## 10. Coexistence with the Metatag module

- `hook_metatags_alter` (ordered last) blanks every Metatag tag for an owned
  entity: every key kept with an empty value, because Metatag's token
  replacement fails on an empty list and empty tags output nothing. One hook
  silences all of Metatag's output paths, including its headless head builder.
  Ownership here is entity-based, not route-based, so Metatag is also silent
  on the revision, latest-version and preview routes of an owned node, where
  this module emits nothing either (documented in the README).
- If `owns()` throws there, Metatag stays the fallback. So it does on the
  entity a Canvas page or node page shows when its head failed: for that
  entity (same type, id and language) the alter asks `head()`, whose outcome
  is kept for the request, so the answer does not depend on which hook runs
  first (Metatag decides in its `entity_view_alter`, before any
  `page_attachments`). While that head is being built, Metatag's tokens may
  ask for the same entity (a default that reads its values); ownership
  answers then, so its values stay blank and the tokens find nothing to
  expand. A content API request is not such a page: its route is the page's
  canonical route, but canvas_headless's controller answers it, so
  `routeEntity()` gives none, ownership alone decides there, and a failed
  headless head keeps Canvas's own head without Metatag (section 12).
- The Metatag widget is hidden in Canvas's Page data form and in the node form
  of an owned node; Canvas's own search preview (`seo_settings.serp_preview`)
  is hidden, because it cannot know the title's ending.
- Page data points to the dialog (`formCanvasPageFormAlter()`), for an editor
  with `edit canvas metatag` only: Canvas's "SEO settings" section becomes a
  container that cannot fold, with one line and "Open SEO" (`js/open-seo.js`,
  `css/open-seo.css`). The description input stays in the form, hidden; so
  does the image input while the page has no image of its own
  (`->entity === NULL`, as in the share image chain; a reference to deleted
  media is then dropped by the next save). Otherwise the image input shows,
  with the description "Shared when no image is chosen in SEO.", and keeps
  showing through the media library's rebuilds (form state
  `canvas_metatag_image`), so that its removal is saved. Everyone else, and
  everyone while Canvas lists no `canvas_metatag` extension, keeps Canvas's
  section and inputs.
- Metatag's other tags pass through as the outermost layer of other tags
  (section 6), read by `Resolver::metatagTags()` for an owned entity:
  `tagsFromEntityWithDefaults()` (the entity's own Metatag values over its
  global, entity type and bundle defaults), less the tags whose output name
  (`sortedTags()`) the policy refuses as any meta or link row, then
  `generateRawElements()` in a render context, so the bubbled token metadata
  is caught: an owned tag's tokens are never replaced. Neither invokes
  `hook_metatags_alter`, so the blanking above stays. Only `meta` elements of
  exactly a name or property and content, and `link` elements of a relation,
  an address and a type, become rows; each passes the policy in the
  `metatag` scope (a verification name passes; keys the module sets,
  sharing keys and denied keys do not), and a verification name the site has
  its own code for is left out. A `user` or `user.*` cache context, or any
  exception, drops the whole layer and is logged once per request; the head
  never varies by visitor. Cacheability: the `metatag_defaults` list tag and
  the bubbled metadata. The manager is injected as `@?metatag.manager`.
- The dialog's state carries the layer's rows (`resolved.metatag`) for the
  Other tags sheet, and, for administrators, the image of Metatag's global
  defaults and its media item (`metatag_image`) for the Checks row that
  offers it as the site's image.
- Installing next to Metatag says which values are no longer used, and that
  its other tags stay and can be turned off.
- Without Metatag none of this runs: the hook is never invoked, the manager
  is NULL and the form alters are `isset()`-guarded.

## 11. Canvas internals this module depends on

Canvas has no public API yet for reading the editor's state, writing into its
drafts, or altering the headless head. Every dependency is listed here. When
Canvas is updated, run the tests in the last column; the Playwright project
`host-contract` runs first precisely so that a Canvas change fails once and
loudly.

### PHP

| Dependency | Where used | If Canvas changes it | Caught by |
|---|---|---|---|
| `Controller\AutoSaveValidateTrait::validateAutoSaves()` (`@internal`), property name `autoSaveManager` | `ApiController::putDraft()` | both draft PUTs fail (500); the dialog reports a network error | `PageDraftTest::testConflictRule`, `testWriteUnderAnotherIdConflictsTheEditor` |
| `AutoSaveManager::getAutoSaveEntity()`, `getAutoSaveEntityForPreview()`, `saveEntity($entity, $clientId)`, `getAllAutoSaveList(FALSE, FALSE)`, static `getAutoSaveKey()`; `AutoSaveEntity` props `entity`, `clientId`, `hash`, `isEmpty()` | `ApiController`, `Resolver::layers()`, `HeadlessContentController`, `canvas_metatag.install` | draft writes, draft previews, uninstall cleanup | `PageDraftTest`, `TemplateDraftTest`, `HeadlessHeadTest::testDrafts`, `InstallTest::testUninstallAndReinstall` |
| The key-value store `AUTO_SAVE_STORE` and its entry key `label`, read for one template's draft (`UPSTREAM(canvas)`: no per-entry getter) | `ApiController::templateContext()` (`canvas_label`) | a template draft's status names the type, not Canvas's label | `TemplateDraftTest::testWriteThenEditorSaves` |
| Auto-save key format `canvas_page:{id}:{langcode}`, `content_template:{id}` | server via `getAutoSaveKey()`; client re-derives it in `host.ts` | the client finds no entry and goes read-only | `host-contract.spec.ts` (first test), `host.test.ts` |
| Layout save starts from the auto-saved entity and converts only form fields (`ApiLayoutController::post()`, `ClientDataToEntityConverter`) | the whole draft transport | an editor save would erase the dialog's value | `PageDraftTest::testWriteThenEditorSave`, `testUnchangedLayoutRoundTripCreatesNoDraft`, `TemplateDraftTest::testWriteThenEditorSaves`, `page.spec.ts` |
| Publish stores the field / third-party setting and enables the template (`ApiAutoSaveController`) | going live | values would not publish | `PageDraftTest::testPublish`, `TemplateDraftTest::testPublish`, `page.spec.ts`, `template.spec.ts` |
| A draft of a never-published translation is kept under its own key and added on publish | `ApiController::translation()`, `Resolver::layers()`, install | that translation's SEO cannot be opened | `PageDraftTest::testDraftOfAnUnpublishedTranslation` |
| Publishing a draft-only translation copies only the fields that differ from the stored default translation (`ApiAutoSaveController::applyAutoSaveTranslationSnapshots()`); its auto-save entry still exists during the save | `CanvasMetatagHooks::pagePresave()` restores a value equal to the default's | a new translation whose value equals the default's is published without it again (once Canvas compares against nothing, the hook finds nothing to do and can go) | `PageDraftTest::testPublishingNewTranslationEqualToDefault` |
| An entity's translation drafts are published and discarded together, from the default translation's entry (`includeSiblingTranslationAutoSaves()`, `getTranslationGroupAutoSaves()`) | `putPage()` keeping a translation's details of the published type | a translation published alone, while the default's type change is a draft, would keep details the dialog cannot show (no loss) | `PageDraftTest::testTranslationKeepsDetailsOfThePublishedType` |
| `onCanvasConfigEntitySave()` drops a template draft when the stored template changes | `canvas_metatag_uninstall()` writes drafts back | uninstall loses or keeps template drafts | `InstallTest::testUninstallAndReinstall` |
| `Entity\ContentTemplate::loadForEntity($entity, 'full')`, `getTargetEntityTypeId()`, `getMode()`, `getTargetBundle()`; config name `canvas.content_template.*.*.*` (schema) | `Resolver::owns()/layers()`, hooks, `ApiController`, config schema | node ownership; failures are caught, logged, not cached and counted (head lost, page served) | `ResolverTest::testOwnershipAndLayers`, `CoupledHeadTest::testNodeAndOtherRoutes` |
| `Entity\Page`: base fields `description`, `image`, `created`, `changed`, owner; route `entity.canvas_page.canonical` | `Resolver::facts()`, hooks | facts and the coupled head | `ResolverTest::testFacts`, `CoupledHeadTest::testPage` |
| The label Canvas gives a new page, `ApiContentControllers::defaultTitle()`: "Untitled @singular_entity_type_label" with the type's singular label, translated | `PageContent::placeholders()`: such a page's Title fact is its first heading | a placeholder-named page shares as "Untitled page" | `CanvasPlaceholderTest` (contract group) |
| A page's own tree in its `components` field, read through `Sources::tree()`/`instances()`/`props()` (rows below); a heading component named `…heading` (`-heading` or `_heading`), a `title`, `heading` or `headline` prop of a top-level instance, a component's `source` `js` or `sdc` | `PageContent::read()`: a Canvas page's first heading, its own text and first component image | the page has no derived title, description or component image | `ResolverTest::testPlaceholderTitle`, `testShareChain`, `PageTextTest` (`testPersonalizedContent`) |
| Stored shape `{expression, sourceType: 'entity-field'}` and the expression grammar | template values and their drafts | a stored link reads nothing (broken, each node its default) | `SourcesTest::testEvaluate` (round trip per field type), the `phpunit (canvas dev)` CI job |
| `PropSource::parse()`, `EntityFieldPropSource::evaluate($host, FALSE)`, `EvaluationResult` | `Sources::evaluate()` | links read nothing | `SourcesTest::testEvaluate` |
| The expression grammar's field-item delta (`␝field␞0␟…`): one item of a field of several values; a hop through a multi-value reference fails as a whole when one target is denied | `Sources::words()` reads such a field item by item, so a hidden item is left out and the rest kept | in words a field of several values gives nothing, or every item is hidden | `ComposeTest::testComposedHead` (a hidden performer), `testCacheability` |
| Evaluator behavior: `view` access per hop for the current user, `CacheableAccessDeniedHttpException`; other exceptions | statuses hidden and broken | caught as broken (`\Throwable`) | `SourcesTest::testEvaluate` (statuses) |
| `PropSourceSuggester::suggest()` with a synthetic `ComponentMetadata`; its matches kept in `cache.static` for the request | `Sources::vocabulary()` | no fields to link (logged once, kept five minutes, empty menu) | `SourcesTest::testVocabulary`, `testSuggesterFailure` |
| `FieldPropExpression` and `ReferenceFieldPropExpression` built by the module for the parts of an Address field (which the suggester never offers: no `StringSemantics` on contributed `string` properties), and their string form | `Sources::addressRows()` | address rows vanish or read nothing | `AddressFieldsTest::testVocabulary` (fails when Canvas starts offering them, so the rows go), `testRead`, `testLinkedEvent` |
| `PropSourceSuggester`'s constructor parameter `entityDisplayRepository`, and properties named as its parameters | `SourcesTest::testSuggesterFailure` only | that test cannot build its failing suggester | the test itself |
| `Labeler::label()`, `Labeler::flatten()` and its separators | row labels and paths | labels change | `SourcesTest::testVocabulary` (paths) |
| The suggester matches a multi-value formatted text field to an array of HTML strings (`htmls`), and a multi-value field to the shape of its items for a single prop; it offers no array of image objects (a media gallery is linked by its first image only, never as a list) and no `office_hours` or `daterange` fields on the farm site (opening hours are typed) | list rows (`many`), recipe steps | lists give their first item only, or steps vanish from the menu | `SourcesTest::testVocabulary`, `testEvaluate` (list mode), `RefTargetsTest::testTemplates` |
| A reference field's items are read directly (`$items->referencedEntities` through each item's `entity`), with `view` access for an anonymous visitor per target | `Sources::targets()` | references read nothing | `SourcesTest::testEvaluate` (ref kind), `RefTargetsTest` |
| JSON schema ref `json-schema-definitions://canvas.module/image` and the standard image object expression | image rows and their file rewrite | image rows vanish | `SourcesTest::testVocabulary` (the rewrite byte for byte), `SourcesTest::testEvaluate` (a media image) |
| Page form `canvas_page_form`: `seo_settings.serp_preview`, `metatags` | `formCanvasPageFormAlter()` | the alter does nothing (guarded) | `MetatagCoexistenceTest` |
| Page form `canvas_page_form`: the `seo_settings` details (its `#group`, weight and `#tree` kept when it becomes a container), its `description` and `image` wrappers (`#attributes`) and `image.widget` (`#description`, the media widget's fieldset); Canvas leaves inaccessible fields out of `entity_form_fields` and its programmed submit, so both inputs stay accessible; the media library's Remove rebuilds the form, with the form state, from an entity without the image | `formCanvasPageFormAlter()` | the part Canvas renamed stays as Canvas builds it (guarded) | `PageDataFormTest` |
| Canvas renders Page data's HTML as React elements and passes a `div`'s attributes on with the value `getAttribute()` reads; `hidden="hidden"` keeps the description's and the empty image's wrappers hidden (React drops an empty `hidden`) | `formCanvasPageFormAlter()` | the inputs show in Page data again | `page.spec.ts` (`toBeHidden()`, no "Meta description" textbox or Image group) |
| `CanvasExtensionPluginManager` (service of that class) and the `canvas_metatag` definition's `id()`, `label()`, `getDescription()`, `getIcon()`, `getUrl()`, `getType()`, `getApiVersion()`, written as the keys of the extension list (`ApiExtensionControllers::normalize()`) | `formCanvasPageFormAlter()` ("Open SEO") | without the definition Page data stays as Canvas builds it; another entry shape is refused by the click's check | `PageDataFormTest::testSeoEditor`, `testWithoutExtension`, `host-contract.spec.ts` "Open SEO" |
| Route option `_canvas_use_template_draft`, set by `CanvasContentController::get()` | `HeadlessContentController` | drafts not shown in headless previews (fails closed to published) | `HeadlessHeadTest::testDrafts` |
| `canvas_headless\Controller\CanvasContentController` (final) reached through `CanvasContentRouteEnhancer`'s `_controller` string and the class resolver | `canvas_metatag.services.yml` decorator | headless heads silently lose our tags (and Metatag's); the status report shows an error | `HeadlessHeadTest` (incl. the runtime requirement), `InstallTest::testContainerBuildsWithoutHeadless` |
| `CanvasContentRoute::resolve()` (`entity`, `isPreview`, `viewMode`), `PreviewTokenInspector::hasPreviewScope()`, `CanvasContentApiRequest` query constants | decorator | caught; Canvas's head is kept | `HeadlessHeadTest` |
| Response JSON `head`, `route.entity.{entityType,id,langcode}`; no top-level `breadcrumb` member of Canvas's own (the module adds one after `head`; Canvas's trail is `context.page.breadcrumbs`) | decorator | caught; Canvas's head is kept. A top-level `breadcrumb` Canvas adds clashes with the module's: the key list and crumbs `testPublishedPage` and `testBreadcrumb` assert fail | `HeadlessHeadTest::testPublishedPage`, `testBreadcrumb`, `testLastCrumb`, `headless.spec.ts` |
| `FrontendUrl::fromConfig()`, `canvas_headless.settings:frontends.0.url` | `Resolver::origin()` | public base falls back to the request host | `ResolverTest::testFrontendBase` |
| `hook_canvas_extension_info_alter`, extension `type: canvas`, `api_version: 1.0` | `canvasExtensionInfoAlter()`, `canvas_metatag.canvas_extension.yml` | the dialog does not open, or a stale build is served | `DialogBuildTest`, every Playwright spec |
| `ContentTemplate::getExposedSlots()` keyed by the `component_tree` field that backs each slot; `getMergedComponentTree($entity, $cacheability)` (Canvas 1.x after 1.13.0): a field the entity lacks or the viewer may not `view` keeps the template's default, an empty field too, else the field's own tree (root rows) replaces the slot's default, a slot emptied on purpose by its one `marker.empty_slot` row (read as the node's own instance, no value); its access check runs as the current user, switched to an anonymous visitor on a public page. On releases without it, one guarded branch (`ponytail:`, deleted when composer.json requires the first release that has it): `getComponentTree($entity)`, `ComponentTreeItemList::injectSubTreeItemList()`, `ComponentTreeLoader::load()` | `Sources::tree()` | a slot's content is missed or read from the wrong field, an item's own instances are wrong, or the tree cannot be built (the head is built without component values, one `error`) | `SourcesTreeTest::testTree`, `testExposedSlots` (also: no deprecation raised), `ResolverTest::testUnreadableComponents` |
| `ComponentTreeItem::getComponentVersion()`, `getInputs()`, `getParentUuid()`; `Component::getSettings($version)` and its `prop_field_definitions` (`field_type`, `expression`, `field_storage_settings`, `field_instance_settings`, `cardinality`) | `Sources::instances()`, `props()` | instances are `error`, or props are read against the wrong version | `SourcesTreeTest::testVersions`, `testErrors`, `ResolverTest::testUnreadableComponents` |
| `PropSource::parse()` of a whole stored input (static or entity-field), `evaluate($host, FALSE)` and its `EvaluationResult` cacheability | `Sources::props()` | values read nothing (`broken`) | `SourcesTreeTest::testValues`, `testGuards` |
| The image prop's expression on a media reference, ending in `{src↠src_with_alternate_widths,alt↠alt,width↠width,height↠height}` | `Sources::props()` (rewritten to the file's URI, as a linked image is) | images give nothing | `SourcesTreeTest::testValues` |
| `hook_ENTITY_TYPE_update()` (through `hook_entity_insert/update/delete`) for the front page entity, `page_region`, `page_variant` and `content_template`, and `ConfigEvents::SAVE` for `system.theme` and `canvas.settings` (which chrome renders): a Canvas publish saves the entity; a link prop is a `link` field type whose `url` property gives the address (`mailto:` included) | `PublisherHooks::save()`, `Publisher::onConfigSave()` → `Publisher::refresh()`; `Publisher::components()` | linked profiles and email go stale until the next save, or read nothing | `IdentityLinkTest::testInvalidation` (a hero edit keeps `/pricing` cached; a footer link edit invalidates it), `IdentityLinkTest::testRegionLinks` (a page variant and a page region save, and a default theme switch alone: the tag moves only when a followed link does), `IdentityLinkTest::testTemplateLinks` (a node front page's content template save), `IdentityLinkTest::testFooterLinks` |
| `ComponentSourceWithSwitchCasesInterface::isCase()` and a case's input `segments` holding `default`, the case `Personalization::isNegotiatedCase()` renders for a visitor in no segment (highly experimental) | `Sources::instances()` | without the input every case is left out (fails closed) | `SourcesTreeTest::testGuards` |
| `PageVariantResolver::resolve($entity, $template)`, `PageVariant::getComponentTree()`, `canvas.settings:default_page_variant`, legacy `PageRegion::loadForTheme()` (the site's identity links only); the template's auto-save in previews (`AutoSaveManager::getAutoSaveEntity()`) | `Sources::tree()` | the footer's links are not seen, or a template preview misses its draft | `SourcesTreeTest::testTree`, `testChrome`, `IdentityLinkTest::testRegionLinks` |
| The `component_tree` field type's `component_id` column | `Sources::usage()` | usage counts nothing | `SourcesTreeTest::testUsage` |
| The staged configuration update `canvas_set_homepage` (`StagedConfigUpdate`, loaded through its storage, which reads the auto-save store; its first `simpleConfigUpdate` action's `input['page.front']`), as Canvas's `HomePageHelper` reads it; it updates the stored setting only, so a language's override of `page.front` stays after the publish | `FrontPage::staged()`, `next()`, `state()` | the dialog never says "Becomes the home page"; public output is unaffected | `FrontPageTest::testStaged`, `ApiTest::testHomePage`, `ResolverTest::testFrontPage` |
| A Views block's component id `block.views_block.{view}-{display}` in a page's or a template's tree, and the Views display option `pager.type` (`full` or `mini`), else the default display's | `Resolver::paged()` | a paged listing's canonical folds its page away again (as before) | `CoupledHeadTest::testPagedListing`, `HeadlessHeadTest::testFrontPage` |

Proved by contract tests only on Canvas 1.x: components in an item's own
slots (the farm site's templates expose none) and an instance on a version
that is gone (Canvas fails the page and will not open it in the editor).
Both read as the scenarios say in `SourcesTreeTest` and `ResolverTest`; the
dialog's `/state` listed the broken instance as `error` with a complete head.

### The Metatag module (optional)

Not Canvas, but the same rule: each public method used has a row and a test
that fails if Metatag changes it.

| Dependency | Where used | If Metatag changes it | Caught by |
|---|---|---|---|
| `MetatagManagerInterface::tagsFromEntityWithDefaults()` | `Resolver::metatagTags()` | Metatag's tags are dropped and logged; the head is built without them | `MetatagCoexistenceTest::testPassThrough`, `testFailureKeepsHead` |
| `MetatagManagerInterface::generateRawElements()` (render arrays of `#tag` and `#attributes`; tokens bubble into the render context) | `Resolver::metatagTags()` | the same; a new element shape is left out | `MetatagCoexistenceTest::testPassThrough` (sharing keys included), `testUserContextDropsLayer` |
| `MetatagManagerInterface::sortedTags()` (tag definitions by id, each with its output `name`) | `Resolver::metatagTags()` | the same; a tag without a definition is generated and judged by its rows | `MetatagCoexistenceTest::testOwnedTagsNotRead`, `testPassThrough` |
| `MetatagManagerInterface::tagsFromEntity()` and the `metatag_defaults` config entities `global`, `front`, `{type}`, `{type}__{bundle}` (`tags`, `status()`), merged on the owned front page as Metatag merges them there: the entity's own tags, then enabled `front`, then `global`, without the type's or bundle's; elsewhere as `tagsFromEntityWithDefaults()` | `Resolver::metatagDefaults()` | the front page's Metatag tags follow another order, or none | `MetatagCoexistenceTest::testFrontDefaults` |

### JavaScript (`extension/src/host.ts` and `js/open-seo.js`)

`extension/src/host.ts` holds every editor dependency of the dialog:
`check-patterns.mjs` (part of `npm run verify`) refuses `.parent` in any other
source file. Every read is in try/catch and degrades to read-only, never to a
guessed write. `js/open-seo.js` runs in the editor's own document, behind
"Open SEO" in Page data; it only opens the dialog, and the rows after the
first table below are its.

| Dependency | If Canvas changes it | Caught by |
|---|---|---|
| `parent.drupalSettings.canvas.store` (Redux store Canvas exposes for extensions) | read-only; site settings still work | `host-contract.spec.ts` "exposes every path", `access.spec.ts` "editor cannot be read" |
| State paths `ui.currentRoute.pathname`, `pageDataOwner`, `pageData.present['title[0][value]', 'description[0][value]', 'path[0][alias]', 'langcode[0][value]' (only with a language selector), 'path[0][langcode]']`, `publishReview.clientInstanceId`, `publishReview.autoSavesHash`, `queryError.latestError.status` | wrong context, no token (read-only), no conflict signal; without the form's language, another translation's Page data could lend its title and alias | `host-contract.spec.ts` "exposes every path" |
| State path `configuration.homepagePath`, which "Set as homepage" changes without a round trip (action `configuration/setHomepagePath`), before it stores the staged update; and `contentApi.mutations`, whose `setStagedConfig` entry is `fulfilled` once the update is stored (the state is read again then, when `canvas_set_homepage` is saved) | the dialog says "Becomes the home page" only after the next round trip | `host-contract.spec.ts` "exposes every path", "Canvas's Set as homepage makes the dialog follow the staged homepage" (Canvas's own Pages menu), `host.test.ts` "subscribe()" |
| Layout URL keys of `autoSavesHash` (mirror `replaceEntityParamsInUrl`) | no token: read-only | same |
| Action types `formState/setFieldValue` (form `page_data_form`), `layoutModel/setUpdatePreview`, `pageData/updatePageDataExternally`, `pendingChangesApi/invalidateTags` | description not handed over; review list refreshes on Canvas's own poll | `host-contract.spec.ts` "store actions", `page.spec.ts` description test |
| `drupalSettings.canvas.canvasLayoutRequestInProgress`, `canvasLayoutRequestComplete` event | the write may race an editor save (read-back still retries) | `host-contract.spec.ts` "signal idle", `page.spec.ts` rapid edits |
| Preview iframe `iframe[data-canvas-preview="true"][data-canvas-swap-active="true"]`, same-origin document, `<main>` and the `datetime` of the `time` elements in it | Checks and AI lose page facts | `host-contract.spec.ts` "exposes every path" |
| `canvas:data:subscribe:previewHtml` bridge message (supported API) | facts not refreshed | `host-contract.spec.ts` |
| Editor routes `/editor/canvas_page/{id}`, `/template/{type}/{bundle}/{mode}/{id}`, and `/template/node/{bundle}/full` for a type without content (mirror `extractEntityParams`) | wrong or no context | `host.test.ts`, `host-contract.spec.ts` |
| Dialog frame behavior (named, sized, survives editor navigation until a side-menu click) | layout or lifecycle | `host-contract.spec.ts` "dialog frame" |
| The frame's nearest scrolling ancestor inside `[role="dialog"]` is the dialog's scroll container; Canvas sizes it and the frame to `calc(100vh - 300px)`; the panel has a `max-height` and a bottom padding (`host.fitFrame()`) | the frame keeps Canvas's height (no worse than before) | `host-contract.spec.ts` "dialog frame", `host.test.ts` |
| The dialog panel opens a fifth of the window from the top by a `translate()`, leaving `top` free (`host.fitFrame()` moves a dialog opened in a taller window up with `top`) | the dialog stays where it opened; the frame keeps the room below it | `host-contract.spec.ts` "dialog frame" (panel top at 420 px) |
| Closing the dialog removes the iframe without unmounting the extension's React tree (`host.fitFrame()` undoes itself on the frame's `pagehide`) | none: React's cleanup also undoes it | `host.test.ts` "is undone when the frame goes away" |

`js/open-seo.js` (a Drupal behavior, `once()` per button):

| Dependency | If Canvas changes it | Caught by |
|---|---|---|
| `drupalSettings.canvas.store` in the editor's document, set before Page data renders | the click's check fails: the section says SEO is under Extensions and the description input shows again | `host-contract.spec.ts` "Open SEO", `page.spec.ts` "When Canvas does not open the dialog" |
| Action types `extensions/setActiveExtension` (payload: the extension list entry) and `dialog/setDialogOpen` (payload `extension`), as `ExtensionButton` dispatches them; the script dispatches the extension first and checks after each, so a renamed first action never sets the dialog flag | the same (Redux ignores an unknown action) | `host-contract.spec.ts` "Open SEO" |
| State paths `extensions.activeExtension.id` and `dialog.extension` | the same | `host-contract.spec.ts` "Open SEO" |
| The editor cancels Space on keydown (its pan key, `EditorFrame.tsx`), so a button in Page data gets no click from Space; the script opens on Space's keyup | none: the native click then opens too, and a second open changes nothing | `page.spec.ts` "Page data has one line" (Space) |
| Page data is built again after a publish, and `Drupal.attachBehaviors` runs on the new form | "Open SEO" does nothing after a publish | `page.spec.ts` "a publish keeps the one line" |
| Canvas loads the `#attached` libraries of Page data into the editor's document (`processResponseAssets()`) | "Open SEO" is unstyled and does nothing, and the description input stays hidden: the fallback lives in that same script | `page.spec.ts` "Page data has one line" (the dialog opens; the button's computed background and cursor) |
| The editor's Radix tokens (`--gray-a3`, `--gray-a4`, `--gray-11`, `--gray-12`, `--blue-10`, `--space-2`, `--space-3`, `--space-6`, `--radius-3`, `--font-size-1`, `--line-height-1`) and its button reset (`base.css`: `button { all: unset }`), which `css/open-seo.css` outdoes by specificity | the line and the button look wrong (risk R7 of one-place-for-page-seo) | `page.spec.ts` "Page data has one line" (computed background, cursor, width and outline style; its screenshot checked by eye) |
| `extensions/setActiveExtension` empties `extensions.subscriptions`, and the dialog's frame, not reloaded, subscribes only once; so the script dispatches nothing while `dialog.extension` is true on `canvas_metatag` | a second press would stop the dialog's checks from following the page | `page.spec.ts` "Page data has one line" (`previewHtml` still subscribed) |
| Closing the dialog sets `dialog.extension` to false and leaves focus on the document body; the script then moves it back to the button, unless something else has it | focus stays where Canvas leaves it | `page.spec.ts` "Page data has one line" (closed with ×) |

### UPSTREAM(canvas) asks

1. A head alter hook in the canvas_headless head builder, with the rendered
   entity and the response cacheability. It replaces `HeadlessContentController`
   (which decodes and re-encodes every owned response) with a few lines, and
   removes the controller-resolution dependency. Marked in the decorator.
2. A public extension API for: the current entity and langcode, the editor's
   client id and auto-save entry, an "editor idle" signal, and setting a Page
   data field. It replaces the private store reads and action dispatches.
3. A server-side way for a module to write a field into an entity's auto-save
   entry atomically with Canvas's own layout save (or a per-field merge). It
   closes the same-client lost-update window and replaces the read-back loop.
4. `AutoSaveValidateTrait` as a public service, so the conflict rule is not
   `@internal` (Canvas's own `@todo` already points that way).
5. `@drupal-canvas/headless-next`'s `toNextMetadata()` should map `og:image:*`
   and `article:*`, set an empty description and no alternates when the head
   has no description or canonical (else the framework keeps the layout's),
   pass every other `head.meta` and `head.link` entry through as it is
   (verification codes, AI use, other tags, a feed link with its `type`),
   and the package should export a JSON-LD component for `head.script`. It
   replaces the README's recipe for that adapter and its helper,
   `examples/headless-next/canvas-head.tsx`; `headless-frontend.spec.ts` fails
   on the first Canvas release whose adapter keeps those rows.
6. A viewport-aware height and position for the extension dialog: Canvas
   leaves the frame 300 px less than the window and keeps the dialog where it
   opened, so a dialog opened at 900 px tall and then made 350 px tall has a
   92 px frame (48 px of view). It replaces `host.fitFrame()`, which moves the
   dialog up and gives it a 202 px frame there.
7. Publishing a translation that exists only as a draft should compare its
   fields against nothing, not against the default translation. It replaces
   `CanvasMetatagHooks::pagePresave()`.
8. An `AutoSaveManager` getter for one entry's list data (its `label`), as
   `getAllAutoSaveList()` gives it for every draft on the site. It replaces
   the read of `AUTO_SAVE_STORE` in `ApiController::templateContext()`
   (`canvas_label`), marked there.
9. A way for modules to add a short detail to a pending change in "Review
   changes" ("SEO: Description"). It replaces the template's draft status
   "Draft · listed under Unpublished changes as “‹label›”" with "Draft · goes
   live when you publish the template". Drafted in
   `openspec/changes/archive/2026-11-23-complete-the-headless-frontend/upstream/canvas-review-change-details.md`.
10. The editor's routes keeping the language prefix. Canvas redirects
    `/fr/canvas/…` to the same path without it, so the editor runs in the
    default language and `drupalSettings.path.pathPrefix` is empty: the
    dialog follows the editor's language only through the user's preferred
    language. Nothing is replaced; `host.basePath()`, marked there, already
    sends the prefix Canvas would keep.
11. String properties of contributed field types (the Address item's
    `locality`, `postal_code` and the rest) carry no `StringSemantics`
    constraint, so Canvas never matches them to a plain `string` prop.
    Drafted in
    `openspec/changes/read-address-fields/upstream/canvas-string-semantics.md`;
    it replaces the module's address rows in `Sources::build()`.
12. `PageAccessControlHandler` should keep the page's cacheability on a
    `view` result for an unpublished page (its `orIf()` of two neutral
    results drops it), and the content API's `CodeComponentDataProvider::
    getCanvasDataBreadcrumbsV0()` should accept a crumb on another site and
    a breadcrumb builder that throws (both answer 500 today, and so does the
    template preview for a builder that throws). The first replaces the
    parents' tags `Resolver::breadcrumb()` reads from their aliases; the second
    needs no change here.
13. A supported way to open an extension from editor code, a way for an
    extension to declare that it provides a page's SEO (Canvas then leaves
    the description and image inputs out of Page data and links to the
    extension), and Page data keeping a section's fold across refetches.
    Drafted in
    `openspec/changes/one-place-for-page-seo/upstream/canvas-extension-page-seo.md`;
    the first replaces `js/open-seo.js`'s two actions and its check, the
    second the hide-and-line code of `formCanvasPageFormAlter()` and
    `css/open-seo.css`. The same draft asks Canvas to return focus to
    whatever opened the extension dialog, and to close it on Escape (which
    `DraggableDialogWrapper` cancels for now); the first replaces the
    script's focus return.

## 12. Headless delivery

`HeadlessContentController` decorates the canvas_headless content controller
service (`decorates:` with `decoration_on_invalid: ignore`, so without
canvas_headless the service simply does not exist). The decorated class is
final, so the decorator is a sibling with the same `get()` method.

Why a decorator: canvas_headless builds `head` in its own head builder, has no
alter hook, and drops canonical links. A decorator is the only place that sees
the finished response with the rendered entity and its cacheability, without
patching Canvas.

```
 get($request, $route_match)
   response = inner->get()                      (Canvas renders, as always)
   try
     fail closed unless: 200, CanvasContentRoute resolves, not isPreview,
       body has head + route.entity, entity not new, type and id match
     view mode (preview may ask for another) must be "full"
     draft = preview scope on the token AND route option
             _canvas_use_template_draft === TRUE
     draft: entity = getAutoSaveEntityForPreview(), + its cacheability
     entity = the translation route.entity.langcode names
     owns(entity, draft)? else return response untouched
     body.head = resolve(entity, draft).head    (replaced wholesale)
     body.breadcrumb = resolve().breadcrumb     (right after head)
     response += resolver cacheability
   catch Throwable: record (log, kill switch, count; the entity if known,
     else the request's path, which Canvas's middleware set to the page's),
     max-age 0, return Canvas's response body untouched
```

The inner controller has already checked view access (on the draft entity for
a preview) and added the `oauth2_scopes` and API query cache contexts. The
token check is repeated so that a published response can never read a draft.

Public base (`Resolver::origin()`), used for canonical, `og:url`, hreflang,
`{url}` and every `@id`:

1. `$settings['canvas_metatag_public_base']` (absolute http(s), no query or
   fragment), source `settings`;
2. else the first canvas_headless frontend URL, source `frontend`;
3. else the request's scheme, host and base path, source `request`.

Image URLs always stay on Drupal, where the files are.
`hook_runtime_requirements` reports an error when canvas_headless is enabled
but the class resolver no longer returns this decorator.

A base from the setting or a frontend on a host no visitor reaches
(`Values::isPublicHost()`, headless-head "Hosts no visitor reaches")
gives pages no address while Drupal's own host is not a development host
(`Values::isDevelopmentHost()`): `Resolver::addressed()` leaves out
the canonical, `og:url`, hreflang and the JSON-LD script, coupled and headless
alike. The status report row "SEO public addresses"
(`CanvasMetatagHooks::publicAddresses()`) says why and how to fix it, and
warns of a plain http base; it is absent while both hosts are development
hosts.

## 13. Cacheability

Everything `resolve()` reads is added to the `CacheableMetadata` it returns;
both adapters merge it into the response. No `user` or `user.permissions`
context is ever added, because every access check runs for the anonymous
account; both page caches stay effective, except while a head fails (the row
"a head that failed to build").

| Depends on | Cache metadata | Added in |
|---|---|---|
| the entity (and the stored default translation of a draft-only translation) | its tags | `resolve()`, `layers()` |
| the content language | context `languages:language_content` | `resolve()` |
| site settings, with overrides | `config:canvas_metatag.site` | `site()` |
| site name, front page, timezone | `config:system.site`, `config:system.date` | `facts()`, `url()` |
| the alias the front page setting names, while it holds one or leads nowhere (an alias deleted and created again) | `route_match` (core invalidates it on every alias save, so only then) | `FrontPage::addCacheableDependency()`, through `url()` |
| URL language negotiation (prefixes, domains), where the language module is on | `config:language.negotiation` | the same |
| a paged listing's page, on a page or template whose tree has one | context `url.query_args:page`; the view's config tag | `resolve()`, `paged()` |
| the other front pages of a per-language cluster | their entity tags | `alternates()` |
| node field definitions, media type sources, the order of the form | `entity_field_info`, `config:media_type_list`, the bundle's default form display (its list tag while it does not exist: creating it invalidates only that) | `facts()`, `formFields()`, `Sources::vocabulary()` |
| a link's value | the tags and max-age of what Canvas read, `config:user.role.anonymous` (all of it, with contexts, for a node anonymous may not view) | `Sources::evaluate()` |
| the template | its tags; without one the `content_template` list tag | `layers()`; coupled node pages that are not owned also get the list tag (`pageAttachments()`) |
| a head that failed to build | max-age 0 on the attachments, the entity build or the response, and the page cache kill switch | `CanvasMetatagHooks::pageAttachments()`, `entityViewAlter()`, `HeadlessContentController`; the kill switch in `HeadFailures::record()` |
| a draft (previews only) | the auto-save entry (`canvas__auto_save`) | `layers()`, decorator |
| media, files, referenced labels | their tags | `mediaImage()`, `usable()`, `label()` |
| image URLs (built on the request host) | context `url.site` | `usable()` |
| anonymous access results | their tags and max-age, `config:user.role.anonymous` | `allowed()` |
| public base | `config:canvas_headless.settings` unless the setting is used; `url.site` when it is the request, or on a host no visitor reaches | `origin()`, `addressed()` |
| a component's values | what was read, by the account rule; on a page anonymous visitors may view, an instance that would add a `user` or `session` context or a max-age is left out instead | `Sources::props()` |
| the breadcrumb trail | its tags only: built as an anonymous visitor for the entity's own path, so not its `url.path.*` and `user.*` contexts; a trail with a max-age is left out (skipped part `breadcrumb`, `cacheability`), as a component value would be; for each parent address that is an entity's alias, that entity's own tag (access may have hid it); a parent address with no alias adds nothing | `Resolver::breadcrumb()` |
| share images: the default theme and its settings (logo, favicon), the logo media and file, the bundle (its name is the small line), a page's own text | `config:system.theme`, `config:<theme>.settings`, their tags, the bundle's config, the `PageText` tag of each candidate | `brand()`, `card()`, `icons()`, `PageText::description()` |
| the identity's logo while it has none: the default theme's own | `config:system.theme`, `config:system.theme.global`, `config:<theme>.settings` | `Resolver::logo()` |
| profiles and email that follow a component on the front page or a page region | `canvas_metatag:identity` only, never the front page's or a region's tags: the values are kept per language in `cache.default` under that tag, recomputed on a save of the front page, a page region, a page variant or the content template a node front page renders with, and on a switch of the default theme or the default page variant, and the tag is invalidated only when they changed | `Publisher::linked()`, `refresh()` |

The `settings.php` public base carries no tag: changing it needs a cache
rebuild (README). Install invalidates `rendered`, because core's canonical and
shortlink are removed in an alter that does not run on a render cache hit.
Canvas keys node render caches with and without Canvas and tags them with the
template, so that alter is safe. All API routes are `no_cache`.
`Resolver` keeps results per entity object, per request and per draft flag
in a `WeakMap` (a stored page and its draft share id and revision, so a string
key would mix them).

Reading components costs (farm site, `/pricing`, 24 instances, every prop of
the 21 that have props, through `Resolver::parts()`; measured 2026-11-24):
about 95 ms in a cold process (115 ms right after a cache rebuild) and 4 ms
warm. The dialog's `GET /state` for that page took 122 ms cold and 27-31 ms
warm in all, with the instance list read. The product owner's budget
(decisions, item 7) is +10 ms warm at delivery and +300 ms cold on `/state`
for 20 mapped components; `ComponentBudgetTest` holds the warm one, with the
breadcrumb trail of a page two levels down (on a CI runner a run over the
budget is reported incomplete rather than failed); the cold one is this
recorded measurement.

A parent that access hid: Canvas's page access result for an unpublished
page does not carry the page's cache tag (`UPSTREAM(canvas)` ask 12), so the
path-based builder's trail cannot say which parent it left out. So each
parent address of the page's alias is looked up: one that is an entity's
alias adds that entity's own tag, and publishing that parent rebuilds the
head (`ResolverTest::testBreadcrumb`). A parent address with no alias
(`/node` of `/node/5`, a prefix no page has) adds nothing: no other page's
save rebuilds those heads. A page created later at a parent address shows
in the trail once the child's caches are invalidated, as with core's
breadcrumb block, and a visible breadcrumb block keeps a hidden parent's gap
until then.

## 14. Translations

- The page field is translatable; settings are per translation.
  `hook_canvas_page_translation_create` empties it on a new translation, and
  `hook_canvas_page_duplicate` drops the canonical in every translation.
- A non-default translation inherits `robots`, `social.image` and
  `schema.type` from the default one (`from_default`), never its texts or
  canonical. The details of the inherited type are the translation's own.
- The dialog edits the translation the editor edits: the langcode comes from
  the editor's auto-save key. `ApiController::translation()` accepts a
  translation that exists only as a Canvas draft (state `published: false`),
  for users with update access.
- A translation that exists only as a draft is published with its own value,
  also when it equals the default translation's (`pagePresave()`, section 11).
- Hreflang lists published translations only, with `x-default` on the
  translation in the site's default language, else the original. Separate
  front pages per language (one alias, an entity per language) list each
  other's published front pages instead of their own translations.
- A translation is the front page only in a language whose setting finds it
  (`FrontPage`): with an alias in one language only, the other translations
  keep their own addresses.
- Site and template values and the identity name are config, the same in
  every language (non-goal).

## 15. Security model

API routes (all `no_cache`, all `_auth: ['cookie']`, so a bearer token cannot
skip the CSRF check):

| Route | Requirements |
|---|---|
| `GET state` | `edit canvas metatag` or `administer canvas metatag`; view access on the page / template / preview node, checked in the controller; draft data only with update access |
| `PUT draft/canvas_page` | `edit canvas metatag`, `canvas_page.update`, CSRF header; update access on the named translation again |
| `PUT draft/content_template` | `edit canvas metatag`, `content_template.update`, CSRF header; must be a node `full` template, loaded override-free |
| `PUT site` | `administer canvas metatag` (restricted), CSRF header |
| `GET media` | either permission; published image media, per-item view access, public files only |
| `GET share-preview`, `GET share-sample` | either permission; the preview as `GET state` (view, plus update for a draft); the sample's identity members cleaned as a save cleans them; the preview `private, max-age=3600`, the sample `no-store`; no file written |
| `POST ai/suggest` (submodule) | `use canvas metatag ai` and `edit canvas metatag`, CSRF header, flood 30 per 5 minutes per user |

The submodule's prompts are edited in the AI module's Prompt Library, under
its restricted `manage ai prompts` permission. What a prompt says cannot
weaken the fence or the answer shape (section 16), and the status report entry
links to the AI module's own admin pages, which keep their own access. The
three default prompts cannot be deleted: `AiHooks` forbids `delete` on them,
and the submodule's route subscriber adds `_entity_access: ai_prompt.delete`
to the Prompt Library's delete form, which otherwise checks only the
permission.

- The made-image routes (section 8) are open to everyone: parameters are
  checked by the route before anything is loaded, the entity must be owned
  and viewable by an anonymous visitor, and an image is drawn only for the
  current hash, from the entity and configuration, never from the request
  (a forged `Host` writes nothing). Inputs are bounded: logos over 4096 px a
  side and photos over 24 megapixels, or too large for the memory left, are
  skipped, an SVG is only read for
  its colour, a theme logo must lie inside the theme's folder or public
  files, and the module fetches no address.
- Input: `Values::clean()` in write mode is the gate; bodies over 128 KiB are
  refused. Output: everything is cleaned again in read mode, every fact and
  link of a published node is read as anonymous, attributes are escaped by the
  render system, JSON-LD is hex-escaped.
- The stored field is the dialog's working data: `hook_entity_field_access`
  denies `view` of `canvas_metatag` without one of the two permissions (for
  JSON:API and similar). Edit access stays open, because Canvas refuses to
  publish a changed field the publisher cannot edit, and anything stored is
  cleaned before output.
- The canonical and other tags' links may point at any site: the edit
  permission's description says so.
- Other tags store rows, never markup: elements `meta` and `link`, the
  attributes `name`, `property`, `content`, `rel`, `href` and `type` only,
  never `http-equiv`, `charset` or `itemprop`, no script, data or file
  address (rows have no other attribute, and `Values::scheme()` refuses
  those addresses; the policy file cannot change either). A paste
  is parsed in the dialog only (`paste.ts`, `DOMParser` into an inert
  document, the one file `check-patterns.mjs` allows it in); the server
  never receives the pasted text and checks the rows again. Rows a module
  adds are checked for their structure (section 8).
- Frontend: no `innerHTML`, no `dangerouslySetInnerHTML`, no `window.open`,
  no submit handlers (enforced by `check-patterns.mjs`); bridge messages are
  accepted only from the parent window; the page's template,
  `extension/src/index.html`, loads nothing from another origin.

## 16. The AI submodule

`modules/canvas_metatag_ai` adds suggestions; it stores nothing of its own
besides the three prompts it installs.

- `AiHooks` implements `hook_canvas_metatag_capabilities_alter`: users with
  `use canvas metatag ai` get `capabilities.ai = {available, reason}` in the
  state (`no_provider`, `not_usable`, `no_prompt`, in that order); others get
  NULL and learn nothing about the provider. It also implements
  `hook_runtime_requirements`: one entry, "SEO suggestions (Canvas Metatag
  AI)", OK with the provider and model and a link to the AI settings, or a
  warning with the reason and a link to the AI settings (also for a default
  whose provider module is gone), the providers page, the Prompt Library (a
  prompt by its own label, else its shipped one, and the machine name
  "default" for one that is gone) or, when a prompt type is gone, the
  uninstall page. Neither calls the provider's service. The prompt types are
  `canvas_metatag_<kind>` for each of `Assistant::KINDS`. On every prompt of
  its three types, `hook_ai_prompt_presave` adds an enforced dependency on the
  submodule (a prompt saved in the Prompt Library depends on nothing, and
  would outlive an uninstall and block a reinstall);
  `hook_ai_prompt_access` keeps the default prompts from being deleted.
- `AiController::suggest()` checks and caps the request (fields, count 1 to 5,
  hint 200, current values 2000, page text 12000 characters, langcode must be
  a site language, no mix of search and social fields), applies flood control,
  and maps exceptions to stable error codes. Each failure after the request
  check and the flood limit is logged once on `canvas_metatag_ai` with the
  code, task, prompt kind and exception class, also when it happens before
  the provider call, which the AI module does not log; refused requests are
  not logged. The provider's message is not logged: the AI module logs it on
  its own channel, and it may quote the prompt. Prompts, page text and
  answers are never logged by this module. The `blocked` message names no
  next step: the dialog's `aiError()` adds the one that fits (other Refine
  text, or a site administrator) and offers Try again only where asking again
  can help.
- `Assistant` uses the default provider for structured chat, else chat, with
  the AI module's site-wide request timeout. Prompts: three prompt types and
  their `<type>__default` prompts in `config/install` (`canvas_metatag_search`,
  `canvas_metatag_social`, `canvas_metatag_schema`, enforced dependency on the
  submodule). `Assistant::system()` reads `ai.ai_prompt.<type>__default` from
  configuration without overrides (an entity load fails once its type is
  gone; a translation would make the instructions depend on who asks), fills
  `{language}`, `{count}`, `{types}`, `{properties}`, also spelled
  `{{ name }}` as the Prompt Library's editor inserts them, with one `strtr()`
  pass from server values only, does not replace tokens, and appends `FENCE`,
  for a title request `ENDING` (the ending is added after the title and counts
  toward its length), and `SHAPE`, which a site builder cannot edit. The user
  message says the title ending ("Title ending: none, the title has no
  ending" for none). A request whose prompt is
  missing or blank is `not_configured`; the dialog offers no suggestion while
  any of the three is.
  Text requests use the social prompt when every field is a social one
  (`Assistant::isSocial()`, shared with the mixed-field check), else the
  search prompt; calls are tagged `canvas_metatag_ai` and
  `canvas_metatag_ai_<kind>`.
- The system prompt holds nothing from the request. The page text goes into
  the user message between `<page_content>` tags; `inline()` folds
  compatibility forms and strips any delimiter tag, repeatedly.
- Guardrails: the AI module attaches the site's global guardrail sets to every
  call. After `chat()` and before anything is decoded, `Assistant::stopped()`
  sums the scores of every `StopResult`, before and after generation, and
  compares the sum with the lowest stop threshold of the attached sets, as the
  AI module's automators do. Reaching it is `blocked`; a stop's message, which
  replaces the answer, is never decoded or shown. A stop below it lets the
  answer through.
- Answer reading, each kept because the alternative was shown to fail: the
  hostname filter is bypassed with `HostnameFilterDto(fullTrust: TRUE)` (the
  default re-serializes the answer as HTML: `&amp;`, added closing tags); a
  plain `json_decode()` runs before the AI module's `PromptJsonDecoder`, which
  only tries text that starts like `{"` or holds a code fence; the structured
  output schema is passed as an array (the `StructuredOutputSchema` object
  makes the AI module 1.5 call its own deprecated method); capability flags
  are not trusted. Answers are checked against the requested shape (braces are
  kept: a used suggestion is typed text, never scanned), values reduced to
  plain text, text suggestions
  with a URL dropped, and schema properties checked with
  `SchemaGraph::validLiteral()`. A schema value is marked unverified unless
  the page text contains it (dates never verify).
- The dialog shows suggestions for review only; an applied suggestion is saved
  like typed text and validated again on save.

### AI module APIs relied on

No Canvas internal comes from the submodule. These AI module (1.5) APIs do;
each row names the test that fails when it changes.

| API | Used for | Pinned by |
|---|---|---|
| `AiProviderPluginManager::getDefaultProviderForOperationType()`, operation ids `chat_with_structured_response`, `chat` | provider resolution | `AssistantTest::testProviderResolutionOrder` |
| Config `ai.ai_prompt.<type>__default`, key `prompt`; entity types `ai_prompt_type`, `ai_prompt` | prompts | `ShippedConfigTest`, `AssistantTest::testPrompts`, `PromptsTest` |
| Route `entity.ai_prompt.delete_form` (parameter `ai_prompt`) | delete guard | `PromptsTest::testDefaultPromptsCannotBeDeleted` |
| `InputInterface::getAllGuardrailResults()`, `getGuardrailSets()`, `AiGuardrailSetInterface::getStopThreshold()`, `StopResult::getScore()`; `ai.settings:global_guardrails` | blocked | `AssistantTest::testGuardrailStopIsBlocked` |
| `ChatInput::setChatStructuredJsonSchema(array)` | structured output | `AssistantTest::testNoDeprecations` |
| `HostnameFilterDto(fullTrust:)`, `ai.prompt_json_decode` | answer reading | `AssistantTest::testSuggestText`, `testJsonDecoderFallback`, `testBareJsonWithSpaces` |
| `ai.settings:request_timeout` | timeout | `AssistantTest::testSiteTimeoutApplies` |
| Exception classes `AiSetupFailureException`, `AiAccessDeniedException`, `AiMissingFeatureException`, `AiOperationTypeMissingException`, `AiBrokenOutputException`, `AiUnsafePromptException`, `AiRateLimitException`, `AiQuotaException` | error codes | `AiControllerTest::testErrorCodes` |
| Routes `ai.settings_form`, `ai.admin_providers`, `entity.ai_prompt.collection`, `system.modules_uninstall` | status report links | `RequirementsTest` |

## 17. Testing

| Suite | Proves | Run |
|---|---|---|
| `tests/src/Unit/ValuesTest`, `SchemaGraphTest` | validation (refused and accepted cases), encoding, cascade, text outputs, separators; registry, kinds, ids, withheld nodes, commerce (billing, the seller, the site currency), left-out items, custom JSON-LD, encoder safety; the shared fixtures `tests/fixtures/text-cases.json` and `graphs/*.json` | PHPUnit |
| `SchemaGraphReportTest`, `SearchFeaturesTest`, `SearchFeaturesFileTest`, `RegistryConsistencyTest`, `DeliveryPathTest` | the report (unknown type, dropped values, nodes and origins), the rules of hand-added items; one passing and one failing graph per search feature; the rules file's sources and dates; that the registry and the rules agree; that only the dialog's state reaches the verdicts | PHPUnit (unit) |
| `ResolverTest` | ownership, layers, facts and access, the form's order, linked values (empty, hidden, deleted field, formatted text), the head, cacheability and drafts, the public base | PHPUnit (kernel) |
| `SourcesTest` (group `canvas_metatag_canvas_contract`) | the Canvas contract of `src/Sources.php`: vocabulary, exclusions, labels, the image rewrite, a round trip and value per field type, every status and the account rule, `accepts()` | PHPUnit (kernel); also against Canvas 1.x-dev in CI |
| `BoundaryTest` | only `src/Sources.php` uses Canvas's prop source code | PHPUnit (unit) |
| `PageDraftTest`, `TemplateDraftTest` | the draft transport against real Canvas: editor saves carry our value, the conflict rule, publish, translations (incl. draft-only, the details of a published type, a new translation equal to the default), refusals, duplicate | PHPUnit (kernel) |
| `CoupledHeadTest` | the HTML head an anonymous visitor gets, with both page caches; non-owned routes untouched; a failing build serves core's head, logs once per request, is never cached and recovers with one canonical (`testFailureIsLoudAndUncached`) | PHPUnit (kernel) |
| `HeadlessHeadTest` | the content API head and its `breadcrumb`, preview drafts, routes left alone, the runtime requirement; a failing head not cached and counted, the request the decorator handles carrying the page's path (`testFailureIsNotCached`), and with Metatag installed logged once and kept Canvas's own (`testFailureWithMetatag`) | PHPUnit (kernel) |
| `MetatagCoexistenceTest` | Metatag silent where the head is ours, widgets hidden, and the fallback on a page whose head failed (`testResolverFailureKeepsMetatag`); its other tags passed through once, its sharing and header-like tags left out, the site's code winning, a per-user default or a failure dropping the layer, its defaults invalidating cached pages | PHPUnit (kernel) |
| `HeadFailuresTest` | the status report row "SEO for pages": words, count, cap, the once-a-minute write, the path before the page is known, cleared by a rebuild and after 7 days, storage that fails | PHPUnit (kernel) |
| `PageDataFormTest` | Canvas's Page data for an SEO editor: one line and "Open SEO" with the extension list entry, the description hidden and still saved, the image input in sight only while the page has an image and through its removal, a reference to deleted media dropped; unchanged without the permission or on a copy never built | PHPUnit (kernel) |
| `TagPolicyTest`, `HeadAlterTest` | the tag policy file and the floor it cannot lift; `hook_canvas_metatag_head_alter()` (rows in every consumer, attribution, the structural check and its log, scripts restored, cacheability) | PHPUnit (unit, kernel; `tests/modules/canvas_metatag_head_test`, which also makes one page's head throw) |
| `DialogBuildTest`, `extension/scripts/notices.test.ts`, `version-assets.test.ts` (vitest) | the dialog offered only when built, with its version, else the status row "SEO dialog: Not built", which stays until Canvas lists the extension; the notices per package folder, a licence file and not a folder, the MIT text from the author, the licence allowlist, the banner, the metafile required and deleted; the page's two versioned addresses, and a template the build cannot version refused | PHPUnit (kernel), `npm run verify` |
| `CheckPackageTest` | `scripts/check-package.sh` on throwaway repositories (left-out paths, among them `examples/`, images and large files, a build tracked on a branch, a partial release build, the size); `.gitlab-ci.yml`'s stages, the release job's tag rule, a tag never forced, the build without the token, and `playwright` on the `frontend` build with no `build-assets` | PHPUnit (unit) |
| `extension/src/tags.test.ts`, `paste.test.ts` (vitest) | the dialog's side of the tag policy, AI use, the stop date, the Advanced summary, Output's source words; a paste's verdicts and the Services input | `npm run verify` |
| Playwright `tags.spec.ts` (`coupled`) | Advanced's new rows to the published head, site AI use and a page's override, Services, Other tags (a site row turned off on a page, paste, refusals with Show), keyboard and axe on the sheet, 200 % zoom, a type's stop date menu and rows | |
| `ApiTest` | route requirements, state (facts, separator, sources, broken links, the report's verdicts and rules; incl. a template without a node to preview), site (stored links ignored, the currency, what a save changes elsewhere), the registry in the dialog's language, media, writes follow shown values, refused links | PHPUnit (kernel) |
| `RegistryTest`, `CoverageContractTest`, `PopulateEveryTypeTest`, `NormaliseTest` | every registry attribute has its reader, shapes and groups are consistent; every property offered on a scope has a way in that is not custom JSON-LD, every required fact is offered with its type, a fixture per offered type and scope; each fixture in `tests/fixtures/graphs/<type>[.<case>].<scope>.json` builds its graph, report and verdicts with no custom JSON-LD and only accepted values; one formatted text's list items | PHPUnit (unit) |
| `RefTargetsTest` | every type end to end on the complex fixture: venues described as places, events pointing at them and at profiles, hidden references never named, jobs (filtered description, workplace address, pay from a decimal, a closed job), recipes (ingredients and steps from multi-value fields), Canvas pages typing values and picking a venue page, a course list | PHPUnit (kernel) |
| `ComplexContentTest`, `ComplexTemplateTest` | the complex content fixture (`tests/src/Fixture/ComplexContent.php`) and template scope on it: field discovery in form order, values per node (headings, list items and table rows as sentences), heads and structured data (a square logo's small card), hidden references published and deleted (coupled and headless), drafts, headless | PHPUnit (kernel) |
| `InstallTest` | install, uninstall (drafts written back), reinstall, container without canvas_headless, removed updates recorded on install | PHPUnit (kernel) |
| `AiControllerTest`, `AssistantTest`, `RequirementsTest`, `PromptsTest` | access, caps, mixed fields, flood, error codes, the failure record, nothing written; provider resolution, prompts from the Prompt Library with the fixed tail, routing and tags, missing prompts, guardrail stops, answer reading, timeout, output cleaning; the status report entry; install, uninstall and reinstall with prompts added in the Prompt Library, default prompts that cannot be deleted, removed updates recorded on install | PHPUnit (kernel, submodule) |
| `ShippedConfigTest` (submodule) | the shipped prompt types, prompts and permission text | PHPUnit (unit) |
| `SourcesTreeTest` (`canvas_metatag_canvas_contract`), `ComponentBudgetTest` | what renders on a page (template, an item's own slots, each from its own field, a page, the template's draft in previews, its chrome only when asked for (a variant or legacy regions, as published), no disabled template), versions, values by the account rule, images through their file, personalization, a component that throws, a per-user value, usage; 20 instances read warm within the budget | PHPUnit (kernel) |
| `ExtendMergeTest`, `ModuleIdsTest`, `CustomFillTest`, `VocabularyTest`, `VocabularyRouteTest` | added details merged per leaf with clashes and selectors, the hand-added main thing; the module id list and short ids, every listed id is one the builder emits, items stored with its ids output apart from its own nodes; whole-value fills and what an empty one leaves out; the trimmed schema.org vocabulary, its command, route and status line; `ValuesTest::testSharedFixtures` and `SearchFeaturesTest::testSharedFixtures` run `tests/fixtures/custom/` and `tests/fixtures/features/` | PHPUnit (unit, kernel) |
| `extension/src/custom/*.test.ts`, `features.test.ts` (vitest) | the same red set as the server, one text edited by Form without moving other bytes (a property test), paste clean-up, problems with their line, path and fix, the same verdicts as the server; the sheet's pure parts: Back's names and tab memory, type search and its steering, rows (numbers while typed, zone offsets, positions), the reference menu and moving an item to its own, the item list, the caret line, the vocabulary | `npm run verify` |
| `tests/e2e/custom-form.spec.ts` | an employer rating built with the keyboard only, Form ⇄ JSON with no byte change, the sheet's levels and Back to Output, Undo of a removal, a paste in Form; axe at 600 and 350 px tall and in a narrow frame | Playwright (`coupled`) |
| `scripts/vocabulary-lint.php` (CI `vocabulary-lint`) | every type and name in the registry, the rules file (its `expects` too) and the graph fixtures is schema.org's, on the pinned release | CI |
| `extension/src/*.test.ts` (vitest) | model rules mirror PHP (same fixtures), the write loop, pending storage, checks (verdict rows, parity with the page, hand-added items, what a node left out), the read-back, kinds, API client, host adapter parsing; `coverage.test.ts` (every offered detail has a control), `controls.test.ts` (controls by shape, durations, the hours grammar, pickers, group lines) | `npm run verify` |
| `FontsTest`, `ShareTextTest`, `ShareLayoutTest`, `ShareCardTest`, `ShareImageTest`, `ShareLabelTest` | the bundled fonts and their coverage files; cleaning, Arabic forms, right-to-left order; title steps, breaks and cuts, and `testReferenceLayouts` against `tests/fixtures/share-cards/layout.json`; colour, contrast and marks; photo treatments and encoding; the small line. Drawing tests require `imagettftext` | PHPUnit (unit) |
| `CardInputTest`, `ShareRouteTest`, `ShareRouteFunctionalTest`, `SharePreviewTest`, `ShareRequirementsTest`, `PageTextTest`, `CanvasPlaceholderTest` | what changes a card's address; the routes (404s, redirects, a forged host, one render, failures), deletion; through the front controller; draft previews and samples; the status report; a page's own text and its index; Canvas's placeholder label (contract group) | PHPUnit (kernel, functional) |
| Playwright `host-contract` | every Canvas internal of section 11 in the real editor | runs first |
| `PerRequestPageCache`, `PerRequestKillSwitch` (kernel helpers) | not tests: the page cache's cache ID and core's kill switch start each request of a kernel test afresh, as in production (`SeoFixtureTrait::allowPageCaches()`) | |
| Playwright `coupled` (`page`, `template`, `site`, `access`, `schema`) |
 the dialog in the real editor end to end: inheritance, draft saves surviving editor saves, closing mid-edit, publish to head, Output catching up, templates linked to fields, title endings, site settings, read-only and conflict states, keyboard, axe scan, 200 % zoom, windows 350 and 420 px tall | |
| `IdentityLinkTest`, `PublisherTest`, `extension/src/publisher.test.ts` | the publisher (describe-the-publisher): a footer's links read as visitors see the front page (two ticked, a partner unticked, a page of the site and `mailto:` never profiles, the email from `mailto:`, the legal name from the copyright line), linked values on every head under one tag, a hero edit keeping `/pricing` cached and a footer link edit invalidating it, the footer in a page variant or region, or in a node front page's content template, a ticked link moved to a partner dropped (`tests/modules/canvas_metatag_footer_test`); which links are offered and ticked, a network's own home page and an address by number never (`PublisherTest`); the sentence, the verdict lines, the follow menu's ticks and the drift | PHPUnit (kernel, unit), `npm run verify` |
| Playwright `publisher` | Site's sentence and lines, ticks and "Follow 2 links", the email link, "Use it" for the legal name, "Save and apply" to every page's head, a store's address and hours, a place's "Same as ‹Site›", the drift row's fix; its seed puts a footer on the home page (`CANVAS_METATAG_E2E_PUBLISHER`) | |
| Playwright `headless`, `ai` | content API heads and preview tokens; suggestions with a test provider, an edited prompt, and a site guardrail that blocks | |
| Playwright `complex` | template scope on the complex fixture: type fields and their values, levels and hidden references, link menus in windows 350 and 420 px tall, by keyboard and to assistive technology, previews that follow the editor (at the view's top, without a message or a status change), Checks against a long title, an unpublished preview node and its information button (click, hover then click, click elsewhere), a square small card for a square logo, a header whose Checks text gives way to a long type name, a type without content, text direction | |

Commands are in the README ("Development"). Kernel tests use Canvas's
`phpunit.xml.dist`. The Playwright suite installs a seeded sandbox per spec
file with `tests/src/TestSite/CanvasMetatagTestSetup.php`; its environment
variables are listed at the top of `tests/e2e/fixture.ts`. CI
(`.gitlab-ci.yml`) runs the drupal.org template jobs (PHPUnit, PHPCS, PHPStan,
cspell) plus `frontend` (`npm ci && npm run verify`, whose build of
`extension/dist` is an artifact for the jobs after it), `repo-hygiene`
(`scripts/check-package.sh`: what a release of the commit would hold),
`playwright` (all projects, one worker, on the `frontend` build), and
`phpunit (canvas dev)` (the `canvas_metatag_canvas_contract` group against
`drupal/canvas:1.x-dev`). `release` runs only for a `v` tag: it builds the
dialog, commits the build on top and pushes the tag without the `v`, which
drupal.org releases from; it builds without the release token and without
install scripts, and gives the remote the token only to push the tag.
PHPUnit needs no build: the two tests that read the extension
(`DialogBuildTest`, `PageDataFormTest`) point the parameter
`canvas_metatag.dialog` at the template.

## 18. Known limitations and non-goals

Non-goals are listed in the README ("What it does not do"). Known
limitations of the implementation:

- Same-client lost-update window (section 9): narrowed by the client, not
  closed. Site settings are last save wins.
- The headless head depends on controller resolution, and the decorator
  decodes and re-encodes each uncached owned response.
- Metatag is silent on revision, latest-version and preview routes of owned
  nodes, where this module emits nothing.
- The Image fact by media UUID uses the media's default translation, so a
  translated alt text is not used (`ponytail:` in `Resolver::image()`).
- With language domains and a headless frontend, URLs stay on the Drupal
  domain; nothing maps a language to a frontend host.
- Only files in the `public` scheme are emitted; a remote wrapper serving
  public files is treated as missing.
- The breadcrumb trail is the builder's, not what a theme's preprocess makes
  of it. A parent page's new
  alias reaches the trail when the page's head is rebuilt, as for core's
  block.
- Custom JSON-LD is decoded as arrays on output, so an empty object or an
  object with only numeric keys is emitted as a list.
- A content type's Full template with no content to preview is read-only in
  the dialog: without a preview node Canvas keeps no draft entry to write
  under (section 9). It needs a Canvas write path for templates without a
  preview entity.
- The dialog's words follow the editor's language only through the user's
  preferred language: Canvas redirects a language-prefixed editor route to
  the route without its prefix (`UPSTREAM(canvas)` ask 10), so a language
  set by the address never reaches the dialog.
- `host.fitFrame()` follows the editor's window, not a drag of the dialog: a
  dialog dragged down keeps the height it had, and a resize keeps the drag
  (the panel's place is measured once, at open). In a window 350 px tall the
  view below the dialog's header is 158 px: the dialog stays below the
  editor's top bar.
- A link menu opened in a window 350 px tall, or at 200 % zoom, can run past
  the visible part of Canvas's dialog: the frame is taller than the dialog's
  scroll area, and the menu fits itself to the frame. Fitting it to what is
  visible needs the host to tell the frame its visible area (`UPSTREAM(canvas)`
  ask 6); scrolling the editor's page from the frame is ruled out.
  `test-in-every-engine-and-language` task 4.5 tracks it.
- `templateContext()` reads the template's values itself (override-free)
  while `Resolver::layers()` reads them with overrides, so under a config
  override of a template's setting the dialog's values and its preview can
  differ.
- One confirmed save makes a full `GET /state` (the whole resolver, the AI
  status, and `getAutoSaveEntityForPreview()` reads the site's auto-save list).
  Fine at today's sizes.
- The settings-file public base needs a cache rebuild when changed.
- Dialog: one offer of an unsaved change at a time.
- Links: outside text that composes, a text list gives its stored key, not its
  label, and a multi-value field gives its first item (in text that composes,
  a list gives its label and a multi-value field every item visitors may
  see); a reference is read only when visitors may view it (else each node
  uses its default); an unpublished preview node is read with the editor's
  access; a multi-value media field (a gallery) is not offered as an image,
  the Image fact covers it; a multi-value formatted text field is not offered.
- Not exercised in a browser: a multilingual site, screen readers, Firefox and
  Safari.
- The date check (`dateOnPage()`) reads words split by spaces: a page in a
  script with no spaces ("2027年2月12日") is one word, Korean "2월 12일" carries
  its suffix, and digits other than 0–9 are not read as digits. A `time`
  element covers all three. Text and `time` elements are read from `<main>`
  only, so a date shown only outside it is missed. The preview renders in the
  editor's own timezone, so a template that prints a date through a filter,
  with no `time` element, can show another day than the value has in the
  site's timezone. In Spanish and Italian a short weekday is also a month
  word ("mar"), so a day number before it reads as that month: "lun. 12 –
  mar. 13 de feb. de 2027" also counts for 12 March.
- Length guidance is an estimate (`LIMITS` in `model.ts`): a description is
  measured against one desktop line of 920 px and three phone lines of 340 px,
  the preview cuts at the shorter of the two, and `14px sans-serif` resolves
  per operating system.

## 19. Where to change what

```
canvas_metatag.routing.yml        the API routes, the made-image routes,
                                  and their access
canvas_metatag.services.yml       Resolver; the headless decorator; the
                                  built dialog's page (canvas_metatag.dialog)
canvas_metatag.install            install (cache, the page text index),
                                  uninstall (drafts)
config/schema/*.yml               stored shape of site and template values
data/schema-types.json            structured data types and properties
data/locales.json                 og:locale territories
data/head-tag-policy.json         other tags' rules: keys the module sets
                                  and their controls, denied keys and
                                  reasons, verification names, crawlers
                                  (the AI use one), relations, feeds,
                                  sentences (the floor: Values::TAG_FLOOR)
canvas_metatag.api.php            hook_canvas_metatag_head_alter() and the
                                  capabilities alter
fonts/                            bundled fonts, licence files, coverage
                                  (fonts/build.sh regenerates them)
src/Values.php                    validation, cascade, text outputs
                                  (change model.ts and the fixtures too)
src/SchemaGraph.php               registry, literal checks, @graph, @ids
src/Sources.php                   EVERY Canvas prop source dependency (PHP)
src/Resolver.php                  ownership, layers, facts, links, images,
                                  public base, URLs, the head, cacheability
src/Controller/ApiController.php  state, draft writes, site, media,
                                  share preview and sample
src/Controller/ShareController.php  made images: rebuild, render, serve
src/Share*.php                    card, photo, layout, text, label,
                                  renderer service, storage
src/Hook/ShareHooks.php           stored images deleted; status report
src/PageContent.php, PageText.php a Canvas page's heading, text, image
src/Controller/
  HeadlessContentController.php   the canvas_headless adapter
src/Hook/CanvasMetatagHooks.php   coupled head, field, Metatag, forms,
                                  field access, status report, extension
src/HeadFailures.php              heads that failed: log, kill switch,
                                  the "SEO for pages" row
extension/src/host.ts             EVERY editor dependency of the dialog (JS)
extension/src/index.html          the dialog's page; the build writes it into
                                  extension/dist/ with its assets' hashes
extension/dist/                   the build: untracked, made by
                                  npm run build, with THIRD-PARTY-NOTICES.txt
                                  (extension/scripts/notices.ts) and the
                                  page (extension/scripts/version-assets.ts)
scripts/check-package.sh          what a release holds (CI's repo-hygiene)
js/open-seo.js, css/open-seo.css  "Open SEO" in Page data: opens the dialog
                                  (canvas_metatag.libraries.yml)
extension/src/api.ts              HTTP client, CSRF, error codes
extension/src/model.ts            state, reducer, write loop, pending
                                  storage, PHP mirror, previews, footer
extension/src/checks.ts           the Checks tab's rules
extension/src/App.tsx             lifecycle: load, follow the editor,
                                  save timer, flush, session storage
extension/src/components/         one file per tab and shared fields
modules/canvas_metatag_ai/        suggestions; prompts in config/install
                                  (Prompt Library), fixed tail in
                                  Assistant.php
tests/fixtures/                   cases shared by PHP and TypeScript
tests/e2e/host-contract.spec.ts   update first when Canvas changes
```

- New fact: `Values::FACTS`, `Resolver::facts()`, the config schema's
  choice; the dialog picks it up from the state.
- New structured data type or property: `data/schema-types.json` and a
  fixture in `tests/fixtures/graphs/`. The AI prompt follows the registry
  (text and date properties, unless a property says `"ai": false`).
- New stored key: `Values::KEYS` and its cleaner, the config schema,
  `model.ts`, `text-cases.json`.
- A key other tags must refuse, or one the dialog now sets: an entry in
  `data/head-tag-policy.json` (a reason id with its sentence, or the control
  that sets it); the dialog reads the same file from its state. New robots
  directives: `Values::robots()`, the order in `Resolver::head()`, the
  schema, `Robots` in `types.ts` and the Advanced row.
- A Canvas upgrade: run `host-contract` and `SourcesTest`, then `PageDraftTest`,
  `TemplateDraftTest`, `HeadlessHeadTest`, `InstallTest`; walk the table in
  section 11.
