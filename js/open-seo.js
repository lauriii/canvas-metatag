/**
 * @file
 * "Open SEO" in Canvas's Page data opens the SEO dialog.
 *
 * It dispatches what Canvas's own Extensions button dispatches, checking
 * after each that Canvas did it. When it did not (Canvas renamed an action or
 * a state key), the section says where SEO is and shows Canvas's description
 * input again, until Page data is built again. ARCHITECTURE.md §11.
 */
((Drupal, once, drupalSettings) => {
  /**
   * Opens the dialog; true when Canvas's state says it is open on SEO.
   *
   * The extension goes first: if Canvas ignores it, no dialog is opened on
   * whichever extension was active before.
   */
  function open(button) {
    try {
      const { store } = drupalSettings.canvas;
      const { dialog, extensions } = store.getState();
      // Already open: setting the extension again would empty the dialog's
      // subscriptions, and its frame, which does not reload, would not renew
      // them, so its checks would stop following the page.
      if (
        dialog.extension === true &&
        extensions.activeExtension?.id === 'canvas_metatag'
      ) {
        return true;
      }
      const entry = JSON.parse(button.dataset.canvasMetatagExtension);
      store.dispatch({ type: 'extensions/setActiveExtension', payload: entry });
      if (store.getState().extensions.activeExtension.id !== 'canvas_metatag') {
        return false;
      }
      store.dispatch({ type: 'dialog/setDialogOpen', payload: 'extension' });
      if (store.getState().dialog.extension !== true) {
        return false;
      }
      // Canvas leaves focus nowhere when the dialog closes: back to the
      // button, unless the editor has moved it on (Layers, say).
      const unsubscribe = store.subscribe(() => {
        if (store.getState().dialog.extension) {
          return;
        }
        unsubscribe();
        setTimeout(() => {
          const focused = document.activeElement;
          if (button.isConnected && (!focused || focused === document.body)) {
            button.focus();
          }
        });
      });
      return true;
    } catch {
      return false;
    }
  }

  function press(button) {
    if (open(button)) {
      return;
    }
    const section = button.closest('.canvas-metatag-page-seo');
    section.classList.add('is-broken');
    const description = section.querySelector(
      'textarea[name="description[0][value]"]',
    );
    if (description) {
      description.closest('[hidden]')?.removeAttribute('hidden');
      // Says why the input appeared, besides what it said before.
      const describedBy = description.getAttribute('aria-describedby');
      description.setAttribute(
        'aria-describedby',
        `canvas-metatag-page-seo-where ${describedBy ?? ''}`.trim(),
      );
      description.focus();
    }
  }

  Drupal.behaviors.canvasMetatagOpenSeo = {
    attach(context) {
      once(
        'canvas-metatag-open-seo',
        '.canvas-metatag-page-seo__open',
        context,
      ).forEach((button) => {
        button.addEventListener('click', () => press(button));
        // The editor cancels Space (its pan key), so the button never gets
        // the click Space would give it. A second press changes nothing.
        button.addEventListener('keyup', (event) => {
          if (event.key === ' ') {
            press(button);
          }
        });
      });
    },
  };
})(Drupal, once, drupalSettings);
