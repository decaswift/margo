"use strict";
/**
 * Pages the user leaves out of the print. Such a page folds into a strip that
 * names it and brings it back; beside it, its number is struck through. The
 * text does not reflow: the page is only missing on paper.
 *
 * Button and strip sit in shadow roots of their own, so the page's CSS cannot
 * change them.
 */
(() => {
  const { SHADOW, msg, attr } = varimargo.core;
  const { settings } = varimargo;
  const { view, done } = varimargo.pagination;

  /** Text on the strip: longer headings end in an ellipsis anyway. */
  const MAX_TITLE = 120;

  const FOLD_MS = 320;

  /** What the page is about: its first heading, else how its text begins. */
  function titleOf(page, n) {
    const content = page.querySelector(".pagedjs_page_content");
    const texts = [...content.querySelectorAll("h1, h2, h3, h4, h5, h6"), content].map((el) => el.innerText.trim());
    const title = texts.find(Boolean)?.replace(/\s+/g, " ").slice(0, MAX_TITLE);
    return title || `${msg("folioPage")} ${n}`; // e.g. a page with only an image
  }

  /** An element with one button in a closed shadow root. */
  function control(className, html, onClick) {
    const host = Object.assign(document.createElement("div"), { className });
    const shadow = host.attachShadow(/** @type {ShadowRootInit} */ (SHADOW));
    shadow.innerHTML = html;
    const button = shadow.querySelector("button");
    button.addEventListener("click", onClick);
    return { host, shadow, button };
  }

  /** Leave page n out or print it again, and keep the keyboard focus there. */
  function toggle(page, n) {
    const before = page.offsetHeight;
    settings.setSkipped(n, !settings.isSkipped(n));
    const button = draw(page, n);
    button.focus({ preventScroll: true });
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      page.animate([{ height: `${before}px` }, { height: `${page.offsetHeight}px` }],
        { duration: FOLD_MS, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    varimargo.toolbar.update();
    done().then(() => varimargo.toolbar.setStatus(varimargo.toolbar.summary(view.pageCount)));
  }

  /**
   * Show page n as printed or left out. The page number must be there already.
   * @param {HTMLElement} page page element of Paged.js
   * @param {number} n page number, from 1
   * @returns {HTMLButtonElement} the button that changes it
   */
  function draw(page, n) {
    const skipped = settings.isSkipped(n);
    const label = page.querySelector(".pm-pagelabel");
    page.querySelectorAll(".pm-skip, .pm-strip").forEach((el) => el.remove());
    const title = skipped ? titleOf(page, n) : "";
    page.classList.toggle("pm-skipped", skipped);
    const html = skipped ? varimargo.look.STRIP_HTML : varimargo.look.skipHtml(attr(msg("skipPage", n)));
    const { host, shadow, button } = control(skipped ? "pm-strip" : "pm-skip", html, () => toggle(page, n));
    if (skipped) shadow.querySelector("b").textContent = title;
    (skipped ? page : label).append(host);
    // The struck number brings the page back too: for the mouse, the keyboard has the strip.
    const number = label.querySelector("b");
    number.onclick = skipped ? () => toggle(page, n) : null;
    number.title = skipped ? msg("printAfterAll") : "";
    return button;
  }

  varimargo.skip = { draw };
})();
