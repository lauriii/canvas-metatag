# Tasks

PHPUnit one class at a time; Playwright one spec at a time, one worker, never
beside a browser session. site-4 runs the demo site and must end every step as
the demo, with no draft or test edit left behind.

## 1. Specs of the queued change

- [x] 1.1 Amend `openspec/changes/make-value-sources-clear` as design D8 says. Its MODIFIED copy replaces the whole requirement when it archives, so merge, do not only reword:
  - in `specs/seo-dialog/spec.md`, replace its copy of "A page's description is Canvas's own field" with D8's merged text (this change's "the only input an SEO editor has while Page data points to the dialog" and "MUST NOT name Page data as another place to edit it", with its own "in every language" and "no source control"; it is 496 characters as built); rename the scenario "Shared with Page data" to "One place for the description" with D8's wording, including the screen reader description "Saved and translated with the page."; keep "Typing a description" and "A template's description";
  - the requirement "A default that gives nothing names what is used": state the exception for a Canvas page's Image field in the requirement text, and its scenario "A page without an image" reads `Site image`;
  - re-read "The link preview" and every other scenario naming "Page data › Image", and confirm each speaks only of a page that has an image;
  - the same words in its `tasks.md` 4.12 and 4.13, `design.md` §20, `reference/reference.md` (P1, S2) and `reference/prototype.html`.

  Keep each requirement text under 500 characters. Verify with `openspec validate make-value-sources-clear --strict`, `openspec validate one-place-for-page-seo --strict` and `openspec validate --all --strict`. Then `grep -rn "Also changes Page data" openspec/changes` finds nothing, and `grep -rn "Saved and translated with the page" openspec/changes` finds the same words in both changes.

## 2. Page data form

- [x] 2.1 `CanvasMetatagHooks::formCanvasPageFormAlter()` takes the form state. For a user with `edit canvas metatag` (design D1, D6), it:
  - sets `#attributes['hidden'] = 'hidden'` (a non-empty string, design D2) on the `seo_settings.description` wrapper;
  - sets `hidden="hidden"` on the `seo_settings.image` wrapper, keeping it accessible, while `$entity->get('image')->entity === NULL` on the form's first build, kept through its rebuilds (form state `canvas_metatag_image`), else sets `seo_settings.image.widget` `#description` "Shared when no image is chosen in SEO." (D3);
  - turns `seo_settings` into a container with the class `canvas-metatag-page-seo`, holding `line`, the "Open SEO" button with `data-canvas-metatag-extension` (the `canvas_metatag` definition from `CanvasExtensionPluginManager`, as the keys of Canvas's extension list) and `where`, with the `canvas_metatag/open-seo` library attached; without the definition, it changes nothing (D4, D5).

  Without the permission it does only what it does today. Every key is guarded.

  Verify with a new kernel test, `PageDataFormTest` (no Metatag needed), asserting the rendered HTML as well as the render array:
  - `testSeoEditor`, on a page without an image: the container, the line, the button with its entry (`id` `canvas_metatag`, a `url`) and the library; the description and image wrappers render `hidden="hidden"` and stay accessible; `entity_form_fields` from `/canvas/api/v0/layout/canvas_page/{id}` holds `description[0][value]`;
  - `testOwnImage`: the image shows and its rendered fieldset shows "Shared when no image is chosen in SEO."; still shown when the form is rebuilt from an entity that lost the image (the media library's Remove); hidden once the page's image is removed and saved;
  - `testDeletedImage`: an image reference to deleted media is hidden, and the page's next auto-save drops it, so the draft validates;
  - `testWithoutExtension`: with the `canvas_metatag` definition removed (`hook_canvas_extension_info_alter()` in the test), Page data is Canvas's `details` with both inputs in sight;
  - `testWithoutPermission`: a `details` "SEO settings" with both inputs accessible and in sight (the page has no image), no line, `serp_preview` hidden;
  - `testDeletedImage` also asserts that the auto-save through the layout API stores the new `description[0][value]` for the SEO editor (review round 2 folded `testDescriptionSaved` into it).
- [x] 2.2 `MetatagCoexistenceTest::testCoexistence` keeps its Metatag and search preview assertions, for an editor with and one without `edit canvas metatag`, and loses the two that kept Canvas's inputs (now in `PageDataFormTest`). Verify by running the class.
- [x] 2.3 `canvas_metatag.libraries.yml`, `js/open-seo.js` and `css/open-seo.css`, design D4 and D5:
  - the behavior binds the button once, on click and on Space's keyup; nothing when the state says the dialog is already open on `canvas_metatag` (review round 2); `setActiveExtension` with the button's entry, checked on `extensions.activeExtension.id`, then `setDialogOpen`, checked on `dialog.extension`; on failure, `is-broken` on the container, `hidden` removed from the description wrapper, focus on its textarea;
  - the stylesheet: the line (`text-wrap: pretty`), the button like Canvas's "Edit template" with a `--blue-10` `:focus-visible` outline, `--space-3` above a field that follows, and with `is-broken` `where` in place of the line and the button, all under `.canvas-metatag-page-seo` and with Radix tokens only.

  Verify with Playwright 4.1 and 4.2, and `node --check js/open-seo.js`.
- [x] 2.4 phpcs clean on the changed PHP and YAML (the command in the task brief). Its 15 errors in `recipes/canvas_metatag_demo/config` (a trailing blank line, in the committed files) are not this change's: they stay out of its diff.

## 3. The dialog's words

- [x] 3.1 `extension/src/components/SearchTab.tsx`, design D7: no source text for a typed page description; `aria-description` "Saved and translated with the page."; the reason shown when Page data holds another language becomes "Canvas is editing another language's version of this page. Switch the editor to this language to change it." Verify with Playwright 4.1 (the field's text and its accessible description) and `npm run verify`. No test shows the new foreign-language reason: the e2e site cannot put Canvas's Page data in another language than the dialog's (opening the editor under `/fi/` gives both the English version), and the dialog's components have no render tests. When the reason shows is covered by `model.test.ts` (`foreignForm()`); the words were checked by reading `SearchTab.tsx` (tsc, vitest, forbidden patterns, the committed `extension/dist` rebuilt).

## 4. End-to-end tests

- [x] 4.1 `tests/e2e/page.spec.ts`:
  - About (no image): no visible description or image input in Page data, and the description textarea is not in the accessibility tree; the line; "Open SEO" opens the dialog by mouse, and by Tab and Enter, and by Space, with a visible focus ring; an axe scan of the whole Page data form finds nothing; a screenshot of the section is checked by eye in the editor's theme (Canvas's editor is light only; the button looks like "Edit template", the line like help text);
  - Pricing (its own image), last in the file: the Image input with "Shared when no image is chosen in SEO.", `--space-3` below the button; Remove keeps the input in sight and Canvas saves the change; after a publish Page data shows no image input;
  - the existing description tests keep `canvasDescription` (the textarea, now hidden: `toHaveValue` still reads it) and add `toBeHidden()` once (risk R1);
  - a new test: a description handed over in the dialog, then the title edited in Page data, then a reload; both held (R2);
  - after a publish the line is back, no "SEO settings" section is expanded or folded, and "Open SEO" still opens the dialog (R3);
  - "When Canvas does not open the dialog": `drupalSettings.canvas.store.dispatch` stubbed to do nothing, then "Open SEO" pressed; the button and the line are hidden, "Find SEO under Extensions" shows, the description textarea is visible and focused;
  - the Description field never says "Also in Page data", and its accessible description is "Saved and translated with the page.".

  Verify with `pw.sh` on the page project.
- [x] 4.2 `tests/e2e/host-contract.spec.ts`: "Open SEO opens the dialog through Canvas's actions" asserts:
  - the button's `data-canvas-metatag-extension` equals the `canvas_metatag` entry of Canvas's extension list (`/canvas/api/v0/extensions`), with a `url`;
  - the two dispatches open the dialog on the module's frame;
  - the state paths `dialog.extension` and `extensions.activeExtension.id` read `true` and `canvas_metatag`.

  It fails if Canvas renames either action, either state path or a key of the entry. Verify with `pw.sh` on its project.
- [x] 4.3 `tests/e2e/access.spec.ts`, "without the permission…": Page data shows Canvas's "SEO settings" with its description and image inputs and no line. Verify with `pw.sh` on its project.
- [x] 4.4 `cd tests/e2e && npx tsc --noEmit`.

## 5. The recorder and the demo

- [x] 5.1 `scripts/demo-video/record.mjs`: delete `foldPageSeo()` and its two calls. `openPage()` waits for the line ("Search and sharing settings for this page are in SEO.") in place of the "SEO settings" button. Verify with `node --check`. Then do a `--dry` run of the page scenes on site-4, alone on the box, and check its shots: Page data shows the line and no SEO section, and the site is restored with no draft left (the recorder's own log says so).
- [x] 5.2 `scripts/demo-video/README.md`: drop the sentence about folding the section, and say that Page data shows one line pointing to SEO. Verify by reading it against the script.
- [x] 5.3 The demo recipe (`recipes/canvas_metatag_demo/README.md` and its config) needs no change: it sets no Canvas image and folds nothing. Verify with `grep -rn -i "seo settings\|fold" recipes` (nothing about the section).

## 6. Docs

- [x] 6.1 README.md:
  - the Metatag paragraph (Canvas's search preview hidden) gains where page SEO is edited: an SEO editor's Page data shows one line and "Open SEO", and no description or empty image input; others keep Canvas's inputs;
  - a page's own Canvas image stays until removed;
  - the Permissions section: no role gets "Edit SEO settings in Canvas" on install, so until it is granted, editors keep Canvas's "SEO settings" section and the dialog says SEO is not available;
  - if Canvas stops opening the dialog from the button, the description input comes back in Page data (risk R4);
  - risk R5 for sites that show page images elsewhere.

  Verify the README names only what the code does.
- [x] 6.2 ARCHITECTURE.md:
  - §3: the description row and its paragraph name the hidden Canvas input;
  - §10: the Page data bullet;
  - §11: the page form row (`seo_settings` container, `description` wrapper, `image` `#access` and `image.widget` `#description`; caught by `PageDataFormTest`);
  - §11: a row for Canvas passing a `div`'s attributes, `hidden` among them, into React (caught by the `toBeHidden()` check in `page.spec.ts`);
  - §11's JavaScript heading and rows for `js/open-seo.js`: the extension list entry's keys from `CanvasExtensionPluginManager`, the two action types, `dialog.extension` and `extensions.activeExtension`; caught by `host-contract.spec.ts`;
  - an UPSTREAM(canvas) ask under the next free number at build time, pointing to `upstream/canvas-extension-page-seo.md` by file name;
  - the file map gains `js/open-seo.js` and `css/open-seo.css`.

  Verify that each new Canvas internal has a row and a test.
- [x] 6.3 Re-read `upstream/canvas-extension-page-seo.md` against the code as built. Correct names, keep "Draft — not posted", name no vendor. Do not post it.

## 7. Verify and hand over

- [x] 7.1 Run `PageDataFormTest`, `MetatagCoexistenceTest`, `ApiTest` and `PageDraftTest`, one at a time.
- [x] 7.2 Browser check on site-4, Home (`/canvas/editor/canvas_page/2`) and one page without a description: Page data shows the line and a styled "Open SEO", and no description or image input; "Open SEO" opens the SEO dialog on that page; nothing is edited ("No changes" when closed). Take screenshots for the PR: Page data, and the dialog opened from it.
- [x] 7.3 Publishing hygiene: no vendor name, home path, scratch path or real identifier in the diff.
- [x] 7.4 Before archiving: if make-value-sources-clear archived first, rebase this change's seo-dialog delta onto the archived requirement text, keeping its other words. Then run `openspec validate --all --strict`. (It had not archived: this change archives first, and its delta stands as written. `openspec validate --all --strict` passed.)

## 8. Review of the build, round 2

- [x] 8.1 `js/open-seo.js` (design D5 steps 0, 3 and 4): returns at once while the dialog is open on `canvas_metatag`; after an open, moves focus back to the button when the dialog closes, unless something else has focus; on failure, names the `where` line (`id` `canvas-metatag-page-seo-where`, set in `formCanvasPageFormAlter()`) in the description's `aria-describedby`. Verify with `node --check`, `PageDataFormTest` and Playwright `page.spec.ts` "Page data has one line" (Open SEO pressed with the dialog open keeps `previewHtml` subscribed; closed with ×, the button has focus; Enter and Space open the dialog on About) and "When Canvas does not open the dialog" (the textarea's accessible description).
- [x] 8.2 Tests: `testWithoutPermission` asserts the empty image input is in sight; `testOwnImage` asserts the image's description after the rebuild; `testDescriptionSaved` folded into `testDeletedImage`; `page.spec.ts` asserts the image's description after Remove and drops the redundant `toBeHidden()`. Verify by running `PageDataFormTest` and `page.spec.ts`.
- [x] 8.3 Artifacts and docs: the page-seo requirement names the fallback (under 500 characters) and its scenarios name the focus return, the second press and the fallback's screen reader description; D5, D8, R5, the round-1 "Untested words" bullet and a round-2 review section in design.md; the proposal's and README's image wording; ARCHITECTURE.md §11 rows for Canvas loading Page data's `#attached` libraries, the editor's Radix tokens and button reset, the subscriptions reset and the focus on close, and ask 13 gains focus return and Escape (as does the upstream draft); the demo README names every page without a description. Verify with `openspec validate one-place-for-page-seo --strict` and `openspec validate --all --strict`.
