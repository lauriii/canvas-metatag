# Design

## Context

Canvas builds the Page data panel from a server-side entity form,
`CanvasPageForm`. Its `form()` moves the `description` and `image` base fields
into a `seo_settings` details element (`'#open' => TRUE`, weight -10, grouped
under `advanced`) and adds a search preview (`serp_preview`). The URL alias
and the page template sit outside that section. The form is built from the
editor's unsaved draft of the page, in that draft's language
(`EntityFormController`).

The editor renders the form's HTML as React elements (`PageDataForm.tsx`,
through hyperscriptify). Its attribute map (`propsify`) passes each attribute
on with the value `getAttribute()` reads. It honours `#access` and `#type`,
loads `#attached` libraries (`processResponseAssets()`) and runs
`Drupal.attachBehaviors` on the form (`useDrupalBehaviors`). After a publish
it invalidates the form, fetches it again and remounts it under a new key
(`fulfilledTimeStamp`), so a fold is lost. Canvas's own stylesheet resets
every button (`base.css`: `button { all: unset; }`), so markup added to this
panel gets no styling of its own: Canvas styles its "Edit template" shortcut
there with its own CSS (`a.canvas-page-template-edit`).

The module's `formCanvasPageFormAlter()` hides Metatag's widget and
`seo_settings.serp_preview`, and leaves the description and the image.

How the two values relate to the module:

- **Description.** A page has no description of its own in the module.
  `Values::KEYS` refuses one, and page-seo says it is Canvas's field. The
  dialog edits that field. On blur it dispatches `formState/setFieldValue`
  (form `page_data_form`), `layoutModel/setUpdatePreview` and
  `pageData/updatePageDataExternally`. Canvas then syncs the value into its
  form state (`useRespondToPageDataStoreUpdates`) and saves it with Page
  data. Canvas fills `entity_form_fields` from accessible form values only,
  and submits them as a programmed form that checks access. So the element
  must stay accessible, or Canvas drops the value the dialog hands over. It
  is per translation, like the image.
- **Image.** Canvas's `image` field is the page's Image fact
  (`Resolver.php`, the share image chain, which treats a reference to
  deleted media as no image: `->entity === NULL`). The dialog's Social image
  overrides it. With the module installed nothing else in Canvas reads it:
  its only other use, a Metatag default token, is blanked. The dialog cannot
  clear a stored Canvas image, so an image hidden for good could never be
  removed.
- **Users without `edit canvas metatag`.** The dialog refuses their writes
  (seo-access). Page data is the only place they can edit the description.
  No role gets the permission on install, so on a fresh site only
  administrators are SEO editors until a site builder grants it.

The demo has descriptions on 9 of its 12 pages and a Canvas image on none.
The e2e test site has a Canvas image on Pricing and Checks, and none on About.

## Goals / Non-Goals

**Goals:** one input per SEO value for an editor who may edit SEO; nothing
stored lost or orphaned; one plain line in Page data with a control that
opens the dialog; nothing taken from anyone who cannot reach the dialog;
the least code, through mechanisms Canvas supports where it has them.

**Non-Goals:** changing head output; moving Canvas's title, alias or page
template; changing Page data for users without the permission; migrating
content.

## Decisions

### D1. Where: the page form alter the module already has

`formCanvasPageFormAlter()` (a `hook_form_FORM_ID_alter`, Drupal's supported
form API) does it all. It runs only when the current user has
`edit canvas metatag`. Without it, the alter does what it does today. It needs
the form state for the entity, so it takes `FormStateInterface $form_state`.
Every key it touches is guarded with `isset()`. If Canvas renames one, the
alter leaves that part as Canvas builds it, and `PageDataFormTest` fails.

Rejected:

- **Form display config** (`setDisplayConfigurable('form', TRUE)` and
  hiding the widget). It removes the field from the form, so the description
  cannot be saved. `CanvasPageForm::form()` also reads `$form['image']` and
  `$form['description']` unconditionally, and it would change a site's
  config on install.
- **CSS that hides Canvas's inputs.** No supported hook. It leaves the
  controls in the accessibility tree and breaks on any Canvas class change.
  (The module's own CSS in D4 styles only the module's own markup.)

### D2. The description: Canvas's own input, kept and hidden

The alter sets the HTML `hidden` attribute on the description field's
wrapper, the widget container `seo_settings.description`, as a non-empty
string: `$element['#attributes']['hidden'] = 'hidden'`, which renders
`hidden="hidden"`. A `TRUE` would render a bare `hidden`, which
`getAttribute()` reads back as `""`, and React 18 drops a falsy `hidden`, so
the input would stay visible while a render-array test still passed. The
textarea stays the same element, with the same name and the same `#access`.
Canvas registers it, syncs it and submits it exactly as today, so the
dialog's handover is unchanged. `hidden` removes it from view and from the
accessibility tree. Canvas's stark theme has no container template, so the
wrapper is the system container's plain `div`, and Canvas passes a div's
attributes into React: an ARCHITECTURE.md §11 row, caught by Playwright's
`toBeHidden()` and an accessibility-tree check (task 4.1).

Rejected:

- **`#access` FALSE.** Canvas leaves inaccessible fields out of
  `entity_form_fields` and its programmed submit, so the handed-over
  description would be dropped.
- **`#type` `hidden` on the textarea** (the research's first idea). Canvas
  renders a hidden input through another component, with its value fixed
  from the server unless it carries `data-track-hidden-value`. That is a
  different path from the one the handover was built and tested on. An
  editor's later Page data edit could send the stale server value back.
- **Not rendering it** (`#printed`). Canvas builds its form state from the
  rendered fields, so a later edit in Page data could drop the description.

### D3. The image: hidden only while the page has none

The image input stays in the form and stays accessible, like the
description. While the page has no image, the alter sets `hidden="hidden"`
on its wrapper (`seo_settings.image`), as D2 does for the description. "No
image" is `$entity->get('image')->entity === NULL`, as in the Resolver: a
reference to deleted media counts as none, because the media widget would
show "No media items are selected" with nothing to remove. While the page
has an image, the input shows, and the widget's fieldset
(`seo_settings.image.widget`, where the media widget prints a description)
gets `#description` "Shared when no image is chosen in SEO." It can be
removed with Canvas's own media widget. Once removed, the input is out of
sight the next time Page data is built.

Why accessible, not `#access` FALSE (review round 1):

- **Removing an image.** The media library's Remove is an AJAX rebuild of
  the form, and the rebuilt form's entity no longer has the image. An
  inaccessible input would vanish at that moment, leave Canvas's
  `entity_form_fields`, and Canvas would save no change: the image came back
  on reload. So the first build records in the form state
  (`canvas_metatag_image`) whether the input shows, and the rebuilds keep
  that. The input stays in sight while the image is removed, and Canvas
  saves the removal.
- **A reference to deleted media.** Canvas's publish validation refuses it
  ("The referenced entity … does not exist"). A hidden, accessible widget
  submits an empty value with the page's next save, as it does for an
  editor who sees it, so the reference is dropped and the page publishes.
  An inaccessible one kept the reference, and an SEO editor could not
  publish the page.

The check reads the form's entity, which is the editor's draft in its
language, so it follows the translation being edited.

On a fresh site and on the demo, no page has one, so an SEO editor never sees
it. On an existing site nothing is orphaned or rewritten, except that a
reference to deleted media is dropped by the page's next save, as Canvas
already does for an editor who sees the input.

Rejected:

- **Always hiding it.** A legacy image could then never be removed.
- **An update hook copying Canvas images into the dialog's Social image.**
  It rewrites content and drafts for a UI problem.
- **The dialog writing Canvas's image, as it does the description.** The
  media widget's state lives in an AJAX form cache, which is far more fragile
  than a text field.

### D4. The section becomes one line

`seo_settings` changes from a `details` to a `container` with the class
`canvas-metatag-page-seo`. It keeps its `#group`, weight and `#tree`, so its
place in Page data and the fields' names do not move. A container cannot be
folded, so there is nothing for Canvas to re-open after a publish. Canvas's
`'#open' => TRUE` exists so that the media widget's AJAX works in a section
that is open, and a container always is.

Its first children, in order (`html_tag` elements, translatable strings):

- `line`, a paragraph: "Search and sharing settings for this page are in
  SEO."
- `open`, a `button` (`type="button"`, the class
  `canvas-metatag-page-seo__open`, and `data-canvas-metatag-extension`
  holding the extension's list entry, D5): "Open SEO".
- `where`, a paragraph (the class `canvas-metatag-page-seo__where`): "Find
  SEO under Extensions, in the editor's left sidebar." It shows only when
  the button cannot open the dialog (D5).

The line names the dialog as Canvas's Extensions panel names it ("SEO",
from `canvas_metatag.canvas_extension.yml`). It names no image: on a page
with its own image, the only words about that input are its own
description (D3).

A small stylesheet, `css/open-seo.css` in the same library, styles only this
markup, under `.canvas-metatag-page-seo`, with the editor's Radix tokens:

- the line: no margin, `--font-size-1`, `--gray-11`, so it reads like the
  panel's other help text, and `text-wrap: pretty`, so no word is left
  alone on its last line;
- a field that follows the button (a page's own image, or the description
  when the button fails): `--space-3` above it, as Canvas spaces its fields;
- the button: the look of Canvas's "Edit template" shortcut
  (`--gray-a3` background, `--gray-a4` on hover, `--radius-3`,
  `--font-size-1`, weight 500, full width, `--space-6` high), a pointer
  cursor, and a `:focus-visible` outline, which `all: unset` would
  otherwise remove. It is `--blue-10`, as in the dialog (design-system.md):
  Canvas's `--focus-8` is 2.3:1 on white, short of 3:1;
- `where`: `display: none`, unless the container has `is-broken`, which
  also hides the button and the line (the line would contradict the
  description input then shown below it).

The selectors (one class and an element) beat Canvas's `button` reset by
specificity.

Rejected:

- **Keeping a `details` with the line in it.** Canvas still re-opens it
  after a publish, and the editor sees a section that holds one sentence.
- **No module CSS.** Canvas resets every button, so an unstyled button reads
  as plain text with no focus ring (WCAG 2.4.7), and a bare paragraph gets
  the browser's 16 px and margins.
- **Hiding the button on the server until a behavior shows it** (the
  `hidden` attribute). Canvas's `all: unset` beats the browser's `[hidden]`
  rule, so it would always show; and a check at attach time cannot tell
  whether Canvas will open the dialog (D5).
- **`#type` `item` for the line.** Whether Canvas maps it to a styled
  component is another internal; the stylesheet is needed for the button
  anyway.

### D5. "Open SEO" opens the dialog through Canvas's own actions

A new library, `canvas_metatag/open-seo` (`js/open-seo.js` and
`css/open-seo.css`, depending on `core/drupal`, `core/once` and
`core/drupalSettings`), is attached to the container. Its Drupal behavior
binds a click handler once per button, and a keyup handler for Space: the
editor cancels Space on keydown (its pan key, in `EditorFrame.tsx`), so no
button in Page data gets the click Space would give it. If Canvas stops
cancelling it, both handlers run, and the second open changes nothing. On
click:

0. If Canvas's state already says the dialog is open on `canvas_metatag`,
   it does nothing more. `setActiveExtension` empties
   `extensions.subscriptions`, and the dialog's frame, which keeps its
   element and `src`, does not reload and subscribe again, so a second press
   would stop the dialog's checks from following the page. The dialog is
   non-modal: Page data stays usable beside it. This also makes Space's
   keyup and a native click one open.
1. It reads the extension entry from the button's
   `data-canvas-metatag-extension` and dispatches
   `{type: 'extensions/setActiveExtension', payload: entry}` to
   `drupalSettings.canvas.store`, then
   `{type: 'dialog/setDialogOpen', payload: 'extension'}`. Those are the two
   actions Canvas's own Extensions button dispatches (`ExtensionButton.tsx`).
   The extension dialog is mounted for the whole editor, so it opens on the
   page being edited.
2. It checks after each that Canvas did it:
   `getState().extensions.activeExtension.id` is `canvas_metatag`, then
   `getState().dialog.extension` is true. Redux ignores an action type it
   does not know, so a renamed action would otherwise leave a button that
   does nothing. The extension goes first, so that a renamed
   `setActiveExtension` stops before the dialog flag is set, which could
   reopen whichever extension was active before.
3. If not (no store, a renamed action or state key), it adds `is-broken` to
   the container, which hides the button and the line and shows `where`; removes
   `hidden` from the description's wrapper, so the editor keeps a working
   description input; and moves focus to that textarea, with the `where`
   line (`id` `canvas-metatag-page-seo-where`) added to its
   `aria-describedby`, so a screen reader says why it appeared. This lasts
   until Page data is built again.
4. After an open, it subscribes to the store until `dialog.extension` goes
   false, then, once the dialog has gone, moves focus back to the button if
   it is still in the document and nothing else has focus. Canvas leaves
   focus on the document body when its extension dialog closes (from the
   Extensions panel too), and this button is an SEO editor's main way in
   (WCAG 2.4.3). Escape does not close the dialog: Canvas cancels it
   (`DraggableDialogWrapper`). Both are in the upstream ask (D9).

The entry comes from PHP: the alter reads the `canvas_metatag` definition
from Canvas's `CanvasExtensionPluginManager` and writes the same keys
Canvas's extension list gives (`id`, `name`, `description`, `icon`, `url`,
`type`, `api_version`) as JSON. No request is made, so there is no network
failure, and no relative URL to resolve under a subdirectory or a language
prefix. If the definition is missing, Canvas lists no SEO extension, so
there is no dialog to point to: the alter returns before it changes
anything, and Page data stays as Canvas builds it, as for an editor without
the permission (review round 1).

A remount after a publish renders a new button, and `attachBehaviors` runs
again, so `once()` binds the new one.

These are Canvas internals: the store is exposed for extensions, the two
action types, the two state paths and the list entry's keys are not a
published API. Each gets a row in ARCHITECTURE.md §11 and a contract test in
`host-contract.spec.ts`, which also asserts that the button's entry equals
the `canvas_metatag` entry of Canvas's `/canvas/api/v0/extensions`. It is the
second file that touches the editor's store, so §11's "JavaScript" heading
names both files.

Rejected:

- **Fetching the extension list on click** (the first plan). A relative
  path breaks under a subdirectory or a language prefix, and the fetch adds
  a failure state.
- **Checking the store at attach time and showing the button only then.**
  The store is always set before Page data renders (`main.tsx`), so the
  check never trips, and it cannot see a renamed action.
- **Clicking Canvas's Extensions panel buttons from script.** It depends on
  the panel's DOM and whether it is open.
- **A link.** No route opens the dialog.
- **A message to the extension.** The dialog's frame is not loaded until it
  opens, so `host.ts` cannot help here.

### D6. Who sees what

| User | Description | Image | Section |
|---|---|---|---|
| `edit canvas metatag` | hidden, still saved | hidden while there is none, still saved; shown with its description while set | the line and "Open SEO" |
| without it | Canvas's input | Canvas's input | Canvas's "SEO settings", search preview hidden |

`administer canvas metatag` alone does not count: it does not let anyone
edit a page's SEO (seo-access).

### D7. The dialog's words

At page scope, `SearchTab.tsx`:

- The typed description's source "Also in Page data" goes. With one input,
  there is no other place to name. An empty description still names what it
  falls back to (`descriptionSource()`), as today.
- The textarea's `aria-description` "The same field as Page data. Translated
  with the page." becomes "Saved and translated with the page."
- The reason shown when Page data holds another language, "Page data shows
  another language's version now, so this description can't be changed
  here.", names an input an SEO editor no longer sees and does not say what
  to do. It becomes "Canvas is editing another language's version of this
  page. Switch the editor to this language to change it."

`imageNote()` and the Social "From the Image field" words stay. They speak
only when the page has an image of its own, which Page data then shows (D3).

### D8. The specs, and make-value-sources-clear

- `page-seo` ADDS "Page data points to the SEO dialog". That is where a
  page's values and their editing live.
- `head-output` MODIFIES "Inputs that no longer render are hidden": its
  scenario drops "Canvas's description and image inputs MUST stay".
- `seo-dialog` MODIFIES "A page's description is Canvas's own field": no
  label pointing at Page data, plus a scenario for one place.

make-value-sources-clear MODIFIES the same seo-dialog requirement, and its
"A page without an image" scenario names "Page data › Image" for an empty
Image field. This change archives first, and make-value-sources-clear's
MODIFIED copy then replaces the whole requirement. So task 1.1 merges this
change's text into that copy, not just its wording:

- Its "A page's description is Canvas's own field" becomes (496
  characters, as built after review round 1): "At page scope, in every
  language, the Description field MUST be Canvas's Page data description,
  the only input an SEO editor has while Page data points to the dialog. It
  MUST show no source control and MUST NOT name Page data as another place
  to edit it. While it has focus, the previews MUST follow it and nothing
  MUST be sent. On blur, or Ctrl/Cmd+Enter, the text MUST be handed to
  Canvas once, which saves it with Page data. When Canvas cannot take it,
  the field MUST return to Canvas's value."
  Its scenario "Shared with Page data" becomes "One place for the
  description": WHEN an editor with `edit canvas metatag` focuses a page's
  description, THEN the field MUST show no source control and no words
  naming Page data, and its screen reader description MUST be "Saved and
  translated with the page." "Typing a description" and "A template's
  description" stay.
- "A default that gives nothing names what is used" states the exception in
  the requirement: "A field whose default reads a field that is empty for
  the previewed item MUST keep that field in its source control, except a
  Canvas page's Image field, which Page data offers only while it holds an
  image. Its read-out MUST start with the state in words and say what is
  used instead." Its only scenario, "A page without an image", reads
  `Site image` with "Empty for this page, so the site image is used." in
  place of "Page data › Image". This matches its "The link preview"
  requirement, which names "Page data › Image" only "when the page has
  one", else `Title card`, `Site image` or "No image"; task 1.1 re-reads
  that requirement and the other scenarios naming "Page data › Image" to
  confirm each speaks only of a page that has one.

"Page data › Image" as an example of a field path stays: it is right on a
page that has its own image.

### D9. An upstream ask (draft, never posted)

`upstream/canvas-extension-page-seo.md` asks Canvas for:

- (a) a supported way to open an extension from editor code;
- (b) a way for an extension to declare that it provides a page's SEO, so
  Canvas leaves the description and image out of Page data and shows its own
  link to the extension;
- (c) dropping `'#open' => TRUE` once its media library issue lands, or
  keeping a section's fold across form refetches.

(a) replaces D5's two dispatches and its check. (b) replaces D2 to D4.
ARCHITECTURE.md's list of asks gets it under the next free number when this
change is built (other queued changes add asks too), and the change refers
to it by the draft's file name.

### D10. The recorder and the docs

`record.mjs` loses `foldPageSeo()` and its two calls. `openPage()` waits for
the line ("Search and sharing settings for this page are in SEO.") in place
of the "SEO settings" button. Its README drops the sentence about folding.
README and ARCHITECTURE say where page SEO is edited and for whom. README
also says that no role gets `edit canvas metatag` on install, so editors
without it keep Canvas's "SEO settings" section and the dialog tells them
SEO is not available.

## Zero-config result on a fresh Mercury-style site

Install Canvas with a Mercury-style theme, then the module, and set nothing.
An administrator (the only SEO editor until the permission is granted) opens
a new page's Page data:

- Title, URL alias and the folded Page template section, as Canvas builds
  them.
- In place of "SEO settings": "Search and sharing settings for this page
  are in SEO." and an "Open SEO" button styled like Canvas's "Edit
  template".
- No description input and no image input.

"Open SEO" opens the dialog on that page, where the description, the share
image and the rest are edited. A publish leaves Page data as it was, with
nothing re-opened. The head is the module's zero-config head, unchanged:
a description made from the page's text, and a share card made from its title
or its first image.

An editor without the permission sees Canvas's "SEO settings" section, as
today, and the dialog says SEO is not available.

## Risks / Trade-offs

- **R1. React drops a valueless `hidden`** (Canvas passes `getAttribute()`
  values to React 18, which drops `hidden=""`) → the alter writes
  `hidden="hidden"` (D2); the kernel test asserts the rendered attribute,
  and Playwright asserts the textarea is hidden and out of the
  accessibility tree. A §11 row records the dependency on Canvas passing a
  div's attributes into React.
- **R2. The handover breaks with the input hidden** → the description tests
  in `page.spec.ts` run unchanged against the hidden textarea, and a new test
  hands a description over, edits the title in Page data, reloads and
  expects both.
- **R3. A re-render drops the module's class or binding** → a Playwright test
  presses "Open SEO" after a publish.
- **R4. Canvas changes the two action types, the two state paths, the
  extension entry's keys or the store** → contract test and §11 rows. At
  run time the click's check catches it: the button goes, the line says
  where SEO is, and the description input shows again, so an SEO editor is
  never left without one. Upstream ask (a) removes it. The dialog's own
  store writes are a separate contract, already in §11.
- **R5. A site shows Canvas page images elsewhere** (a View of pages) → an
  SEO editor can no longer add one in Page data to a page without an image
  (removing a page's own image leaves the media library's "Add media" in
  sight until Page data is built again: accepted, no code to block it).
  Editors without the permission still can. The README says so. Upstream ask (b) would make it
  Canvas's call.
- **R6. Two changes MODIFY one requirement** → D8, task 1.1, and
  `openspec validate --all --strict` before and after each archive.
- **R7. The button looks wrong in a later Canvas** (tokens renamed) → task
  4.1's visual check and axe scan of Page data.
- **R8. Canvas stops cancelling Space** → the native click and the keyup
  handler both open the dialog; the second changes nothing.

## Review decisions

Critique of 2026-12-07, every finding applied:

- **Description wrapper** (major): `hidden="hidden"`, R1 rewritten to the
  real cause, a §11 row, an accessibility-tree assertion (D2).
- **Button styling and hiding** (major): a stylesheet in the library, the
  button styled like "Edit template" with a focus ring, hidden by class
  only on failure; axe scan and visual check in 4.1 (D4).
- **The "only where it works" check** (major): replaced by a check after
  the dispatch; the scenario reworded; tested by stubbing `dispatch` (D5,
  task 4.1).
- **All risk on one contract** (minor): the failed check shows the
  description input again (D5 step 3, R4).
- **make-value-sources-clear merge** (minor): task 1.1 merges the full
  requirement and scenarios, states the image exception in the requirement,
  and uses "MUST NOT name Page data as another place to edit it" (D8).
- **Image check and description placement** (minor): `->entity === NULL`
  and the widget's fieldset; rendered text asserted (D3, task 2.1).
- **Requirement text vs scenarios** (minor): reworded as suggested.
- **Relative extension URL** (minor): the entry comes from PHP in a data
  attribute; no fetch (D5).
- **Line wording** (nit): "Search and sharing settings for this page are in
  SEO."; "under Extensions" only in the failure text; the image is named
  only by its own description (D4).
- **Foreign-translation reason** (nit): reworded to say what to do (D7).
- **Upstream ask number** (nit): chosen when built, referred to by file
  name (D9, task 6.2).
- **Zero-config note**: README says no role gets the permission on install
  (D10, task 6.1).

Review of the build, round 1 (2026-12-09), every major and minor applied:

- **Removing a page's own image** (major): the image input stays accessible
  and keeps showing through the media library's rebuilds (form state), so
  the removal is saved (D3); an e2e test removes and publishes it.
- **A reference to deleted media** (major): hidden, not inaccessible, so the
  next save drops it and the page publishes (D3); a kernel test.
- **No extension definition** (minor): Page data is left as Canvas builds
  it; the server-side `is-broken` is gone (D5); a kernel test.
- **Space** (minor): a keyup handler (D5, R8).
- **Spacing under the button** (minor), the failure state's words and
  spacing, a lone last word, the focus ring's contrast (nits) (D4).
- **Requirement text** (minor): "MUST add no input of its own"; the
  seo-dialog requirement and its merged copy say "while Page data points to
  the dialog".
- **Untested words** (minor): the Metatag widget without the permission
  gets a test (`MetatagCoexistenceTest`). The foreign reason does not: the
  e2e site cannot put Page data in another language than the dialog's, and
  the dialog's components have no render tests, so only when it shows is
  covered (`foreignForm()` in `model.test.ts`, task 3.1).

Review of the build, round 2 (2026-12-09), every major and minor applied:

- **"Open SEO" while the dialog is open** (major): the script does nothing
  when Canvas's state says the dialog is open on SEO, so the dialog keeps
  its subscriptions (D5 step 0); an e2e step presses it with the dialog open
  and finds `previewHtml` still subscribed. A §11 row.
- **Focus after closing** (minor): back on "Open SEO" (D5 step 4); an e2e
  step closes the dialog with × and expects it focused. A §11 row; the
  upstream ask gains focus return and Escape.
- **The image without the permission** (minor): `testWithoutPermission`
  asserts the empty image input is in sight.
- **Requirement text vs its fallback scenario** (minor): the requirement
  names the fallback; 480 characters.
- **§11 rows** (minor): Canvas loading Page data's `#attached` libraries, and
  the editor's Radix tokens and button reset (R7).
- **This bullet's claim** (minor): reworded above.
- Nits: the fallback's textarea names the `where` line in its
  `aria-describedby`; R5, the README and the proposal say an SEO editor
  cannot add an image to a page without one (after Remove, the media
  library's "Add media" stays in sight for the form's life: accepted);
  `testDescriptionSaved` folded into `testDeletedImage`; a redundant e2e
  assertion dropped; the image's description asserted after the media
  library's rebuild (kernel and e2e); Enter and Space checked to open the
  dialog on the page; D8 and task 1.1 quote the requirement as built; the
  demo README names every page without a description.
- **The node form's Metatag widget** (nit, not this change's): no test
  builds a node form, and `formNodeFormAlter()` looks for a field named
  `metatags`, Canvas's name for its pages' Metatag field, while a site
  names its node field as it likes. Left as a known gap outside this change, for a
  change of its own.
