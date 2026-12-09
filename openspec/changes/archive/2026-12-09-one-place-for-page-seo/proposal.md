# Proposal

## Why

The 5-minute demo video was recorded on the demo site, and the product owner
asked to "address all feedback" from the friction it found. One finding:

> TWO SEO SCREENS IN THE EDITOR. On a Canvas page, Canvas's own "SEO settings"
> section in the Page data panel sits beside the module's SEO dialog; Canvas
> opens that section again after every publish (the recorder folds it before
> every shot: foldPageSeo in record.mjs).

The section offers two of the dialog's values a second time:

- **Meta description.** It is the same value the dialog's Description field
  edits. The dialog hands it to Canvas, which saves it with its Page data.
  One value, two inputs: the dialog even labels it "Also in Page data".
- **Image.** It is Canvas's `image` field. The module reads it as the page's
  default share image, and the dialog's Social image overrides it. Two inputs
  set what a link to the page shows.

Canvas renders the section with `'#open' => TRUE` and builds Page data again
after every publish, so a fold the editor makes is lost. The recorder had to
fold it before every shot.

This is a module bug. The module took over the page's head and the editing
of these values, hid Metatag's inputs and Canvas's search preview, but kept
Canvas's two inputs on purpose. head-output says "Canvas's description and
image inputs MUST stay", and `MetatagCoexistenceTest` asserts it. Canvas
re-opening the section is Canvas's behaviour, but it only shows because the
module leaves the section full.

The lead's binding product decision: when canvas_metatag is installed there
MUST be one place to edit each SEO value. Canvas's section offers no input the
dialog owns. Whatever else it holds stays where it is. The section says in
one plain line that SEO is in the SEO dialog, with a control that opens it.

## What Changes

For an editor who may edit SEO settings (`edit canvas metatag`):

- **Description:** Canvas's description input is no longer shown in Page
  data. It stays in Canvas's form, hidden, so Canvas keeps saving the
  description the dialog hands over, exactly as today.
- **Image:** Canvas's image input is hidden, like the description, while
  the page has no image of its own (a reference to deleted media counts as
  none, and the page's next save drops it, as it does for anyone). On a page
  that already has one (set before the module, or by someone without the
  permission), it shows, described as "Shared when no image is chosen in
  SEO.", so it can still be removed. Nothing stored is lost or rewritten.
- **The section becomes one line** that cannot be folded: "Search and
  sharing settings for this page are in SEO." with an "Open SEO" button,
  styled like Canvas's "Edit template", that opens the SEO dialog. If Canvas
  does not open it, the button and the line go, the section says SEO is under
  Extensions, and the description input comes back.
- **The dialog stops pointing at Page data** for the description: no "Also
  in Page data" label, and its screen reader description says "Saved and
  translated with the page." The reason shown when Page data holds another
  language says Canvas is editing that language and how to switch.

For anyone else (Canvas editors without the permission, whose SEO writes the
dialog refuses) Page data stays as Canvas builds it, with the search preview
hidden as today: they keep the only inputs they can reach.

Also: the demo recorder loses `foldPageSeo()`, the docs say where page SEO is
edited, and a draft upstream request asks Canvas for supported ways to do
this.

## Not needed, and why

- **Head output does not change.** The same description field and the same
  image chain feed the head, so search results and link previews are as
  before. No update hook, no content migration.
- **Canvas re-opening the section after a publish** needs no fix of its own:
  a one-line container has nothing to fold. The upstream draft asks Canvas
  to keep a section's fold across refetches for everyone else.
- **The dialog's other Page data words stay true:**
  - Social's "From the Image field" and "the Image field's image…" speak
    only when the page has an image of its own, and Page data then still
    shows that input.
  - The Checks' "Rename the page in Page data" is about the title, which
    stays in Page data.
- **Node edit forms and content templates:** neither has Canvas's SEO
  section. `formNodeFormAlter()` already hides Metatag's widget only.
- **The demo recipe** has no workaround for this. It sets no Canvas image,
  and none of its steps folds anything. The workaround lives only in the
  recorder and its README.

## Out of scope

- Moving the URL alias or page template into the dialog: Canvas's own, not
  values the dialog edits.
- Any change for users without `edit canvas metatag`.
- No README non-goal is reopened.

## Decisions this relies on

- The lead's binding product decision (above): one place per SEO value, the
  rest stays, one line with a control that opens the dialog.
- Product owner: "address all feedback"; "immaculate"; strong zero-config
  defaults; plain words; least code that works.
- Engineering ethos (openspec/config.yaml): every Canvas internal used gets
  a row in ARCHITECTURE.md §11 and a test that fails when Canvas changes it.

## Sequencing with make-value-sources-clear

That queued change MODIFIES the same seo-dialog requirement ("A page's
description is Canvas's own field") and plans the words "Also changes Page
data's description." Its scenario "A page without an image" names "Page
data › Image" for an empty Image field, which Page data no longer shows to an
SEO editor. Whichever change archives second overwrites the other's text.
So this change archives first, and its task 1.1 merges this change's
requirement text and scenarios into make-value-sources-clear's copy, which
replaces the whole requirement when it archives. If
make-value-sources-clear archives first, this change's seo-dialog delta is
rebased onto the archived text before its own archive (task 7.4).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `page-seo`: Page data offers no input for a value the dialog edits, and
  points to the dialog in one line.
- `head-output`: the scenario that kept Canvas's description and image
  inputs no longer says so.
- `seo-dialog`: a page's Description field no longer points at Page data as
  another place to edit it.

## Impact

- `src/Hook/CanvasMetatagHooks.php` (`formCanvasPageFormAlter()`), a new
  `canvas_metatag.libraries.yml`, `js/open-seo.js` (the button's Drupal
  behavior) and `css/open-seo.css` (the line and the button).
- `extension/src/components/SearchTab.tsx` (three strings) and the built
  `extension/dist`.
- Tests: new kernel `PageDataFormTest`; `MetatagCoexistenceTest` loses the
  two assertions that kept the inputs; Playwright `page.spec.ts`,
  `host-contract.spec.ts` and `access.spec.ts`.
- `scripts/demo-video/record.mjs` and its README; `README.md` (including
  that no role gets the permission on install); `ARCHITECTURE.md` §3, §10,
  §11 (the page form rows, the JavaScript table, an upstream ask).
- `openspec/changes/make-value-sources-clear` (two requirements and their
  scenarios, task 1.1).
- Sites: an SEO editor no longer sees the description and an empty image in
  Page data. A site that shows Canvas page images somewhere else (a View of
  pages) gets no image for a page without one from SEO editors (design,
  risks).
