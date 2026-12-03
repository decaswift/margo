"use strict";
/**
 * Starts the editor: take the page's content and styles, replace the page by
 * Margo's interface, lay out the pages. "Close" reloads the page, so nothing
 * has to be restored.
 */
(() => {
  async function start() {
    try {
      await margo.fonts.load();
      if (!(await margo.consent.given())) {
        window.__margo = false; // the next click on the icon starts over
        return;
      }
      await margo.settings.load();
      margo.pagination.setContent(margo.snapshot.take());
      await margo.styles.collect();
      margo.styles.removeOriginals();
      margo.toolbar.build();
      margo.settings.events.changed = margo.pagination.refresh;
      await margo.toolbar.offerAccess();
      await margo.pagination.refresh();
    } catch (err) {
      console.error("margo:", err);
      margo.toolbar.setStatus(margo.core.msg("error", err.message));
    }
  }

  // Not the last expression of the file: executeScript would wait for the
  // promise, that is until the user has answered the consent dialog.
  start();
})();
