"use strict";
/**
 * The user's settings for this web page and the rules for margins.
 *
 * Margins belong to page numbers, not to content: "page 2 has 42 mm at the
 * top" stays true when the text reflows. A page uses its entry in `pages`,
 * else `rest` if it is far enough back, else `defaults`. The settings are
 * stored per address (without fragment).
 *
 * @typedef {object} Settings
 * @property {string} size key of core.SIZES
 * @property {boolean} landscape
 * @property {"individual"|"fixed"} mode "individual": every page has its own
 *   margins (`pages`); "fixed": all pages use `defaults`, and `pages` is kept
 *   but not applied
 * @property {boolean} printFixed print elements with position: fixed
 * @property {Margins} defaults
 * @property {Record<number, Margins>} pages page number -> own margins
 * @property {{from: number, margins: Margins}|null} rest margins of page `from`
 *   and all pages after it, however many there are ("Apply from here on")
 * @property {number[]} skipped numbers of the pages not to print
 * @property {{tb: boolean, lr: boolean}} link coupled opposite margins
 */
(() => {
  const { SIZES, SIDES, OPPOSITE, MIN_CONTENT_MM, round, sameMargins } = varimargo.core;
  const KEY = "varimargo:" + location.origin + location.pathname + location.search;

  /** @returns {Settings} */
  const initial = () => ({
    size: "A4",
    landscape: false,
    mode: "individual",
    printFixed: false,
    defaults: { top: 15, right: 15, bottom: 15, left: 15 },
    pages: {},
    rest: null,
    skipped: [],
    link: { tb: false, lr: false },
  });
  const state = initial();

  /** Called after every change that moves text; main.js sets it. */
  const events = { changed: () => {} };

  // ---------- storage ----------

  /** False after "Delete everything": the consent is gone until the next start. */
  let mayStore = true;

  /**
   * Write to the extension's storage, except in incognito windows: they share
   * it with normal ones, and a write would leave the page's address behind.
   */
  async function store(items) {
    if (mayStore && !chrome.extension.inIncognitoContext) await chrome.storage.local.set(items);
  }

  async function load() {
    const stored = (await chrome.storage.local.get(KEY))[KEY];
    if (stored) Object.assign(state, stored);
  }

  const save = () => store({ [KEY]: state });

  /** Change settings, store them and lay out the pages again. */
  function update(changes) {
    Object.assign(state, changes);
    save();
    events.changed();
  }

  /** Couple or uncouple opposite margins ("tb" or "lr"). Moves no text. */
  function setLink(axis, on) {
    state.link = { ...state.link, [axis]: on };
    save();
  }

  const isSkipped = (n) => state.skipped.includes(n);

  /** Leave page n out of the print, or print it again. Moves no text. */
  function setSkipped(n, on) {
    state.skipped = on ? [...state.skipped, n] : state.skipped.filter((k) => k !== n);
    save();
  }

  /** Back to the initial settings; the service worker deletes what is stored. */
  async function forgetEverything() {
    mayStore = false;
    const res = await chrome.runtime.sendMessage({ type: "forget-everything" });
    if (res.error) throw new Error(res.error);
    Object.assign(state, initial());
    events.changed();
  }

  // ---------- margins ----------

  const isVertical = (side) => side === "top" || side === "bottom";
  const individual = () => state.mode === "individual";
  const linked = (side) => (isVertical(side) ? state.link.tb : state.link.lr);

  /** @returns {[number, number]} width and height in mm as printed */
  function pageSize() {
    const [w, h] = SIZES[state.size] ?? SIZES.A4;
    return state.landscape ? [h, w] : [w, h];
  }

  /** Room for two opposite margins together. */
  const roomFor = (side) => pageSize()[isVertical(side) ? 1 : 0] - MIN_CONTENT_MM;

  /**
   * `margins` with one side set to `value`, kept within the page. The one rule
   * for dragging and typing.
   * @param {Margins} margins
   * @param {Side} side
   * @param {number} value in mm
   * @param {boolean} coupled the opposite side gets the same value
   * @returns {Margins}
   */
  function withMargin(margins, side, value, coupled) {
    const opposite = OPPOSITE[side];
    const max = coupled ? roomFor(side) / 2 : roomFor(side) - margins[opposite];
    const mm = Math.max(0, Math.min(round(value), Math.floor(max * 2) / 2));
    return { ...margins, [side]: mm, ...(coupled && { [opposite]: mm }) };
  }

  /**
   * Margins that fit the current paper. Stored ones may not after a change to
   * smaller paper; both sides then shrink in proportion.
   * @param {Margins} margins
   * @returns {Margins}
   */
  function fit(margins) {
    const out = { ...margins };
    for (const side of SIDES) {
      const sum = margins[side] + margins[OPPOSITE[side]];
      if (sum > roomFor(side)) out[side] = Math.floor((margins[side] / sum) * roomFor(side) * 2) / 2;
    }
    return out;
  }

  /** What page n uses unless it has an entry of its own. */
  const inherited = (n) => (state.rest && n >= state.rest.from ? state.rest.margins : state.defaults);
  const individualMargins = (n) => state.pages[n] ?? inherited(n);

  /** The margins of page n as they apply now. @returns {Margins} */
  const marginsOf = (n) => fit(individual() ? individualMargins(n) : state.defaults);

  /** Does page n differ from the defaults (also while "fixed" ignores it)? */
  const differs = (n) => !sameMargins(individualMargins(n), state.defaults);
  const hasOwnMargins = (n) => individual() && differs(n);

  /** Give page n its own margins; equal to what it inherits means: none of its own. */
  function setPageMargins(n, margins) {
    const pages = { ...state.pages };
    if (sameMargins(margins, inherited(n))) delete pages[n];
    else pages[n] = { ...margins };
    update({ pages });
  }

  /**
   * The user changed the margins of page n. In "fixed" mode the changed sides
   * go to the defaults, that is to every page.
   * @param {number} n
   * @param {Margins} before
   * @param {Margins} after
   */
  function commitMargins(n, before, after) {
    if (sameMargins(before, after)) return; // e.g. the change event again on blur
    if (individual()) { setPageMargins(n, after); return; }
    const changed = SIDES.filter((side) => after[side] !== before[side]);
    update({ defaults: { ...state.defaults, ...Object.fromEntries(changed.map((side) => [side, after[side]])) } });
  }

  /** Give page n and all pages after it the same margins. */
  function applyFrom(n, margins) {
    const pages = Object.fromEntries(Object.entries(state.pages).filter(([k]) => Number(k) < n));
    update({ pages, rest: { from: n, margins: { ...margins } } });
  }

  const resetPage = (n) => setPageMargins(n, state.defaults);
  const resetAllPages = () => update({ pages: {}, rest: null });

  /** The margins as @page rules, which Paged.js understands per page number. */
  function pageCss() {
    const [w, h] = pageSize();
    const declare = (margins) => {
      const m = fit(margins);
      return `margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;`;
    };
    // Every page without a rule of its own gets the last margins. With `rest`
    // those are its margins, and the pages before it need a rule each.
    const { rest, pages, defaults } = state;
    const open = individual() && rest;
    let css = `@page { size: ${w}mm ${h}mm; ${declare(open ? rest.margins : defaults)} }\n`;
    if (!individual()) return css;
    const numbers = new Set(Object.keys(pages).map(Number));
    for (let n = 1; open && n < rest.from; n++) numbers.add(n);
    for (const n of numbers) css += `@page :nth(${n}) { ${declare(individualMargins(n))} }\n`;
    return css;
  }

  varimargo.settings = {
    state, events, load, store, update, setLink, isSkipped, setSkipped, forgetEverything,
    individual, marginsOf, differs, hasOwnMargins, linked, pageSize, withMargin, fit,
    setPageMargins, commitMargins, applyFrom, resetPage, resetAllPages, pageCss,
  };
})();
