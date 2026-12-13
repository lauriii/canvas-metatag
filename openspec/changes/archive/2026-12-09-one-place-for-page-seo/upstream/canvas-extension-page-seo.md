# Canvas: let an extension own a page's SEO inputs

**Draft — not posted.** For the Canvas issue queue on drupal.org. Before
posting, search the queue for existing issues about opening an extension from
code and about the "SEO settings" section, and link the open issue about the
media library in a closed section. A person posts it. No agent does.
ARCHITECTURE.md lists it as `UPSTREAM(canvas)` ask 13.

What the module does once this lands:

- (a) `js/open-seo.js` opens the dialog through the supported call, in place
  of the two store actions `dialog/setDialogOpen` and
  `extensions/setActiveExtension`, the check of the store state after them
  and the extension entry the page form writes on the button. The
  ARCHITECTURE.md §11 rows for them go.
- (b) `formCanvasPageFormAlter()` loses its hide-and-line code (design D2 to
  D4) and `css/open-seo.css`: the module declares it in `canvas_metatag.canvas_extension.yml`, and
  Canvas shows its own link. `PageDataFormTest` then asserts Canvas's
  behaviour.
- (c) Nothing in the module changes. Other sites stop seeing the section
  re-open after each publish.
- (d) `js/open-seo.js` no longer moves focus back to "Open SEO" when the
  dialog closes; its §11 row goes.
- The Canvas version constraint is raised in the same release.

```markdown
Title: Let an extension open itself from editor code, and own a page's SEO inputs

Description:

<h3 id="overview">Overview</h3>

A Canvas extension can edit a page's SEO, for example the meta description and the share image. Canvas's Page data panel still shows its own "SEO settings" section with "Meta description" and "Image". Editors then have two places to edit one value. Canvas also renders the section with <code>'#open' =&gt; TRUE</code> (see the <code>@todo</code> in <code>CanvasPageForm::form()</code>) and builds Page data again after every publish, so the section opens again each time.

An extension can remove the inputs with a form alter of <code>canvas_page_form</code>, but it cannot point editors to itself in a supported way. The only way to open an extension from code is to dispatch Canvas's internal actions <code>dialog/setDialogOpen</code> and <code>extensions/setActiveExtension</code> to <code>drupalSettings.canvas.store</code>, as <code>ExtensionButton</code> does.

<h3 id="proposed-resolution">Proposed resolution</h3>

<ol>
<li>A supported way to open an extension from editor code: an <code>openExtension(id)</code> on the store API Canvas exposes for extensions, or a <code>canvas:extension:open</code> window event with the extension's id.</li>
<li>A way for an extension to declare that it provides a page's SEO, for example <code>provides: [page_seo]</code> in its <code>*.canvas_extension.yml</code>. Canvas then leaves the description and image inputs out of Page data (keeping both in the form, hidden, so values set elsewhere still save and a reference to deleted media is still cleared before a publish) and shows one line linking to the extension.</li>
<li>Drop <code>'#open' =&gt; TRUE</code> on the "SEO settings" section once the media library works in a closed section, or keep a section's fold when Page data is fetched again.</li>
<li>When the extension dialog closes, return focus to whatever opened it (WCAG 2.4.3), and let Escape close it once the context menu stops using Escape (the <code>@todo</code> in <code>DraggableDialogWrapper</code>, issue 3506657). Today focus lands on the document body, so a keyboard user starts again from the top of the editor, from the Extensions panel too.</li>
</ol>

<h3 id="steps">Steps to reproduce</h3>

<ol>
<li>Install Canvas and an extension that edits the page description.</li>
<li>Open a page in the editor. Page data shows "SEO settings", open, with "Meta description".</li>
<li>Fold the section and publish the page. The section is open again.</li>
</ol>
```
