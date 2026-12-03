"use strict";
/**
 * Paged.js 0.4.3 and the patches Varimargo needs. The vendored file stays as
 * published, so an update is a plain copy.
 *
 * The minified build shortens class names, so the handlers to patch are found
 * by their methods and fields, which keep their names. All patches replace
 * methods on the prototypes; each is marked and applied once.
 */
(() => {
  /** The minified build exposes `PagedModule`. */
  const Paged = globalThis.PagedModule;

  /**
   * Replace a method on every registered handler that has it.
   * @param {string} name
   * @param {(original: Function) => Function|null} wrap returns the new method, or null to leave this one alone
   */
  function patch(name, wrap) {
    for (const { prototype } of Paged.registeredHandlers) {
      const original = prototype[name];
      const replacement = original && !original.varimargoPatched && wrap(original);
      if (replacement) prototype[name] = Object.assign(replacement, { varimargoPatched: true });
    }
  }

  // Bug: the handlers for `:nth-of-type` and for `+` both remove the rule they
  // rewrite, so a selector like `tr:nth-of-type(2n+1)` is removed twice and
  // csstree throws, aborting the whole pagination. The rule is already gone by
  // then and both rewrites stay registered: ignore the second failure.
  patch("onRule", (original) => function onRule(...args) {
    try {
      return original.apply(this, args);
    } catch (err) {
      if (!/doesn't belong to list/.test(err?.message)) throw err;
      return undefined;
    }
  });

  // Bug: nested `@media` inside a style rule (CSS nesting) has no parsed
  // prelude and crashes on `undefined.includes`. Keep such rules.
  patch("getMediaName", (original) => function getMediaName(node) {
    return original.call(this, node) ?? ["all"];
  });

  // Paged.js copies every `position: fixed` element (cookie, chat or
  // accessibility buttons) into each page box without a containing block, so
  // they pile up in the top left corner. Leave them out unless wanted; then
  // place them in the content area, as Chrome's own print does.
  patch("afterPageLayout", (original) => (!String(original).includes("fixedElements") ? null : function afterPageLayout(page) {
    if (!varimargo.settings.state.printFixed) return;
    const area = page.querySelector(".pagedjs_area");
    for (const el of this.fixedElements) area.insertAdjacentElement("afterbegin", el.cloneNode(true));
  }));

  varimargo.Paged = Paged;
})();
