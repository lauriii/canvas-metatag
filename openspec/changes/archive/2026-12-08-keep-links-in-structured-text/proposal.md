# Proposal

## Why

The demo video's review found this on the demo site's barista job posting
(`/careers/barista-halla-kallio`):

> JOB POSTING DESCRIPTION LOSES LINKS. The JobPosting JSON-LD description
> ends "…to `<a>jobs@halla-coffee.example</a>`." The body field has
> `<a href="mailto:jobs@halla-coffee.example">`; the module's JobPosting
> description sanitiser keeps the `<a>` and drops href, emitting an anchor
> that links nowhere.

It is a module bug, reproduced on the farm site. The body is valid and the
visible page links the address correctly; only the structured data breaks
it. `SchemaGraph::filterHtml()` keeps an `a` element and drops its `href`
unless the address is absolute http(s), so `mailto:`, `tel:`, site paths,
protocol-relative links, fragments and `javascript:` all become an `a` that
links nowhere. The archived design (populate-every-schema-type §8), the
structured-data spec and the tests pinned that output as correct.

Why it matters: search engine guidelines for job postings ask for the full
description of the job in HTML, a complete representation of it that
matches the visible page, and accept an email address or phone number as
the way to apply. An "email Sanna" or "call us" link that loses its address
loses the only route to apply for any consumer that reads the markup, and an
empty `a` is markup that no visible page has.

The same flaw was looked for in every other place that reads HTML. It lives
in one place only: the job description is the only value kept as markup
(the only registry prop with `"html": true`). Every other intake (text
facts read from formatted fields, items, the publisher's legal name, the
vocabulary, the dialog's plain-text reading) turns markup into plain text by
design: the words of a link stay, its address is not markup, and no empty
anchor is made. Custom JSON-LD is kept as typed and never sanitised. None of
these changes.

## What Changes

- **Safe links keep their address.** A job description keeps an `a` with
  its `href` when the address is an absolute http(s) address (as today), a
  `mailto:` address with a recipient or a `tel:` number.
- **Every other link is unwrapped to its words.** Site paths (`/careers`),
  `javascript:`, protocol-relative (`//host`), fragment-only, relative
  paths, other schemes and an `a` with no `href` keep their text and lose
  the element, with its matching close tag. The module never emits an `a`
  with no address, and never an address it built itself.
- **A link ends the one open before it**, as a browser reads it, so the
  description links only the words the page links and never nests links. A
  kept link the body never closes is closed at the description's end.
- **A `<` that starts no tag is escaped in the same pass**, so removing a tag
  never forges one (`<<span>a href=…>`).
- **The escape after the cut no longer lets a bare `<a>` through**, since
  none is made.
- **Markup with no words is no description.** `<p><a href="/careers">
  </a></p>` or `<p></p>` leaves the description out, as an empty field does,
  instead of emitting `<p> </p>`.
- The "A hostile job description" scenario says "exactly one JSON-LD script
  element" (the page may hold other scripts).
- Docs: README's job description line and ARCHITECTURE.md's job description
  paragraph name the addresses that are kept.

On the demo site, the barista and production roaster job postings'
descriptions then carry `<a href="mailto:jobs@halla-coffee.example">` with
no content change.

## What the finding turned out not to need

- **"Search engines accept HTML links in JobPosting description."** The
  primary source does not say so. It names `p`, `ul` and `li` as the tags
  its feature recognizes, says other tags are safe to include, and says
  nothing about links. Links are tolerated, not used by that feature. The
  reason to keep them is the other half of the guidelines: the description
  is the complete job as the page shows it, and an email or phone number is
  an accepted way to apply. This is why the fix keeps safe links rather than
  unwrapping every link.
- **No other sanitiser has the flaw** (see Why). No change to `Values`,
  `Publisher`, `Vocabulary` or the extension.
- **No demo recipe workaround exists or is needed.** The demo content's
  mailto links are correct as written, and its job bodies hold no site-path
  links; recipes/canvas_metatag_demo and its README stay as they are.
- **No dialog change.** The dialog reads a job description as plain text;
  the demo video recorder's steps are untouched. Its reading puts a space
  where each tag was ("jobs@halla-coffee.example ."), which was so before
  this change; the queued `read-job-descriptions-as-the-head-does` aligns it
  with the head's reading (design.md, Hand-off).

## Out of scope

- **Making site paths absolute** (`/careers` as
  `https://www.example.com/careers`). They become their words, as today's
  bare `<a>` already lost their address. Doing it right needs the module's
  one page-address builder, which the queued
  `serve-each-frontend-its-own-addresses` introduces (per frontend, language
  address and trailing slash), and Drupal's rendering of the link: the
  description is read as stored in the field, not as its text format renders
  it, so a format that rewrites links on render (an entity-link filter
  storing `/node/6` and showing the alias) would yield an address the page
  does not show. Hand-off: that change's address audit should list
  "site-path links in a job description" as a call site (design.md,
  Hand-off).
- Keeping more of Drupal's safe link schemes (`ftp:`, `irc:`, `webcal:` and
  the like): none is a way to apply or read about a job.
- Rich-text props of components as job descriptions: handed off by the
  archived populate-every-schema-type design (D5 in its hand-off table) to
  whichever change derives structured data from components; that work goes
  through `filterHtml()` and gains this fix as it is.

No README non-goal is reopened.

## Decisions this relies on

- Product owner: "address all feedback" from the demo video; quality bar
  "immaculate", strong zero-config defaults, plain words, least code that
  works.
- Decision 2: neutral wording; no vendor or platform is named in the spec,
  docs or code comments.
- The project's ethos (openspec/config.yaml): never trim validation at
  trust boundaries or escaping. `filterHtml()` stays the job description's
  trust boundary; the kept schemes are ones that run nothing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `structured-data`: "A job description keeps only basic markup" keeps
  `mailto:` and `tel:` links and unwraps any other link instead of emitting
  an `a` with no address, keeps a `<` that starts no tag as text, and leaves
  out a description with no words; its hostile scenario counts JSON-LD
  script elements.

## Impact

- `src/SchemaGraph.php`: `filterHtml()` (the href rule, the unwrap, the
  escape of a lone `<`, the escape after the cut; its signature does not
  change), and its one caller, which leaves out markup with no words.
- Tests: unit `SchemaGraphTest::testJobDescriptionFilteredHtml` and a new
  `SchemaGraphTest::testJobDescriptionWithNoWordsIsLeftOut`; the golden
  graph fixture `tests/fixtures/graphs/JobPosting.template.json` (read by
  `PopulateEveryTypeTest`); kernel `CoupledHeadTest::testHostileJobDescription`
  and a new `CoupledHeadTest::testJobDescriptionLinks`.
- README.md, ARCHITECTURE.md.
- No extension, data, config, recipe or recorder change; no update hook.
- A new queued change folder, `read-job-descriptions-as-the-head-does`,
  records the dialog follow-up; it is not built here.
