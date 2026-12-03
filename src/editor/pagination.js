"use strict";
/**
 * Lays the snapshot out as print pages with Paged.js, again after every
 * change. A run happens in a hidden container and replaces the old pages only
 * when it is finished, so nothing flickers or jumps.
 */
(() => {
  const { MM, msg, round } = margo.core;

  /**
   * What the rest of the editor needs to know about the current pages.
   * @type {{selected: number, measured: Margins[]}} selected page number, and
   *   per page the margins as laid out
   */
  const view = { selected: 1, measured: [] };

  let contentHtml = "";
  /** @type {HTMLElement|null} container of the current pages */
  let root = null;
  /** The Paged.js run that produced `root`, and the <style>s it added. */
  let previewer = null;
  let runStyles = [];
  let running = false;
  let again = false;

  const pageElements = () => [...(root?.querySelectorAll(".pagedjs_page") ?? [])];

  /** The first page in sight and where it is, to keep it there. */
  function scrollAnchor() {
    const pages = pageElements().map((page) => page.getBoundingClientRect());
    const index = pages.findIndex((rect) => rect.bottom > margo.toolbar.height());
    return index < 0 ? null : { index, offset: pages[index].top };
  }

  function restoreScroll(anchor, pages) {
    if (!anchor || !pages.length) return;
    const page = pages[Math.min(anchor.index, pages.length - 1)];
    window.scrollBy(0, page.getBoundingClientRect().top - anchor.offset);
  }

  /** @returns {Margins} distance of the text area from the edges of the page */
  function measure(page) {
    const p = page.getBoundingClientRect();
    const a = page.querySelector(".pagedjs_area").getBoundingClientRect();
    return {
      top: round((a.top - p.top) / MM),
      right: round((p.right - a.right) / MM),
      bottom: round((p.bottom - a.bottom) / MM),
      left: round((a.left - p.left) / MM),
    };
  }

  /** One run of Paged.js over the whole content. */
  async function paginate() {
    const anchor = scrollAnchor();
    // The old pages watch their size and reflow on change. The styles of the
    // new run resize them too, and that reflow then fails on content that is
    // gone ("reading 'getAttribute'"). Stop watching.
    previewer?.chunker.pages.forEach((page) => page.removeListeners());

    const next = document.createElement("div");
    next.className = "pm-root pm-rendering";
    document.body.appendChild(next);
    const template = document.createElement("template");
    template.innerHTML = contentHtml;
    const before = new Set(document.head.children);
    const added = () => [...document.head.children].filter((el) => !before.has(el));

    const run = new margo.Paged.Previewer();
    run.on("page", (page) => margo.toolbar.setStatus(msg("statusPaginatingPage", page.position + 1)));
    try {
      const styles = [...margo.styles.forPrint(), { [location.href]: margo.settings.pageCss() }];
      await run.preview(template.content, styles, next);
    } catch (err) {
      next.remove();
      added().forEach((el) => el.remove());
      throw err;
    }

    runStyles.forEach((el) => el.remove());
    runStyles = added();
    root?.remove();
    root = next;
    previewer = run;
    root.classList.remove("pm-rendering");

    const pages = pageElements();
    view.selected = Math.min(view.selected, pages.length);
    view.measured = pages.map(measure);
    pages.forEach((page, i) => margo.overlay.add(page, i + 1));
    margo.overlay.placeFolios();
    restoreScroll(anchor, pages);
    margo.toolbar.update();
    margo.toolbar.setStatus(margo.toolbar.summary(pages.length));
  }

  /**
   * Lay out the pages again. Changes during a run lead to one more run after
   * it, however many there were. Failures show in the toolbar.
   */
  async function refresh() {
    again = true;
    if (running) return;
    running = true;
    while (again) {
      again = false;
      margo.toolbar.setStatus(msg("statusPaginating"));
      try {
        await paginate();
      } catch (err) {
        console.error("margo:", err);
        margo.toolbar.setStatus(msg("errorPaginate", err.message));
      }
    }
    running = false;
  }

  /** @param {string} html the content, from snapshot.js */
  const setContent = (html) => { contentHtml = html; };

  margo.pagination = { view, setContent, refresh };
})();
