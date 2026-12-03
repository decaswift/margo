// Margo editor. background.js injects it after vendor/paged.min.js (global
// `PagedModule`). It snapshots the page, paginates the snapshot with Paged.js and
// draws a draggable margin box on every page. Releasing a handle stores the
// margins for that page number as `@page :nth(n)` and paginates again, so the
// text reflows across the following pages. Printing uses Chrome's own dialog.
(() => {
  "use strict";
  if (window.__margo) return;
  window.__margo = true;

  const MM = 96 / 25.4; // CSS px per millimetre
  const SIZES = {
    A4: [210, 297], A5: [148, 210], A3: [297, 420],
    Letter: [215.9, 279.4], Legal: [215.9, 355.6],
  };
  const SIDES = ["top", "right", "bottom", "left"];
  const hasExtensionApi = typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
  // UI texts come from _locales/<lang>/messages.json in Chrome's UI language
  // (English unless a translation exists). Without the extension API (no
  // messages) the key itself shows, which keeps a broken lookup visible.
  const msg = (key, ...subs) => (hasExtensionApi && chrome.i18n.getMessage(key, subs.map(String))) || key;
  const LANG = hasExtensionApi ? chrome.i18n.getUILanguage() : navigator.language;
  const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const LABELS = { top: msg("sideTop"), right: msg("sideRight"), bottom: msg("sideBottom"), left: msg("sideLeft") };
  const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" };
  const MIN_CONTENT_MM = 20;
  const STORE_KEY = "margo:" + location.origin + location.pathname + location.search;
  const UI_ATTR = "data-margo-ui";

  const initialState = () => ({
    size: "A4",
    landscape: false,
    // "individual": every page has its own margins (`pages`);
    // "fixed": all pages use `defaults`, `pages` is kept but not applied.
    mode: "individual",
    printFixed: false, // print elements with position: fixed (on every page)
    defaults: { top: 15, right: 15, bottom: 15, left: 15 },
    pages: {}, // page number -> {top, right, bottom, left} in mm
    // Coupled opposite margins: changing one sets the other (Shift inverts).
    link: { tb: false, lr: false },
  });
  const state = initialState();
  let selected = 1;
  let styles = []; // [{href, text}] of the page's CSS, document order
  let contentHtml = ""; // snapshot of <body>
  let root = null; // container of the current pagination
  let renderNodes = []; // <style> elements Paged.js added for `root`
  let previewer = null; // Paged.js run that produced `root`
  let measured = []; // per page: margins in mm as rendered
  let rendering = false;
  let pending = false;
  const ui = {};

  const round = (v) => Math.round(v * 2) / 2;
  const sameMargins = (a, b) => SIDES.every((s) => a[s] === b[s]);

  // vendor/paged.min.js exposes `PagedModule`, the full build `Paged`. The
  // minified build also shortens class names, so the patches below find the
  // handlers by their methods and fields, which keep their names.
  const Paged = globalThis.PagedModule ?? globalThis.Paged;

  // Paged.js 0.4.3 bug: the handlers for `:nth-of-type` and for `+` both
  // remove the rule they rewrite, so a selector like `tr:nth-of-type(2n+1)`
  // is removed twice and csstree throws "item doesn't belong to list",
  // aborting the whole pagination. The rule is already removed by then and
  // both rewrites stay registered, so the second failure can be ignored.
  for (const Handler of Paged.registeredHandlers) {
    const onRule = Handler.prototype.onRule;
    if (!onRule || onRule.margoPatched) continue;
    Handler.prototype.onRule = function (...args) {
      try {
        return onRule.apply(this, args);
      } catch (err) {
        if (!/doesn't belong to list/.test(err?.message)) throw err;
      }
    };
    Handler.prototype.onRule.margoPatched = true;
  }
  // Nested `@media` inside a style rule (CSS nesting) has no parsed prelude;
  // PrintMedia then crashes on `undefined.includes`. Keep such rules.
  for (const Handler of Paged.registeredHandlers) {
    const getMediaName = Handler.prototype.getMediaName;
    if (!getMediaName || getMediaName.margoPatched) continue;
    Handler.prototype.getMediaName = function (node) {
      return getMediaName.call(this, node) ?? ["all"];
    };
    Handler.prototype.getMediaName.margoPatched = true;
  }
  // Paged.js puts a copy of every `position: fixed` element (cookie, chat or
  // accessibility buttons) into the grid of each page box without a
  // containing block, so they pile up in the top left corner. Leave them out
  // unless wanted; then place them in the content area of each page, like
  // Chrome's own print, which positions them relative to the printable area.
  for (const Handler of Paged.registeredHandlers) {
    const layout = Handler.prototype.afterPageLayout;
    if (!layout || layout.margoPatched || !String(layout).includes("fixedElements")) continue;
    Handler.prototype.afterPageLayout = function (pageElement) {
      if (!state.printFixed) return;
      const area = pageElement.querySelector(".pagedjs_area");
      for (const el of this.fixedElements) area.insertAdjacentElement("afterbegin", el.cloneNode(true));
    };
    Handler.prototype.afterPageLayout.margoPatched = true;
  }

  // ---------- snapshot of the page ----------

  // Paged.js moves a flex or grid item to the next page as a whole; it can
  // break between items of a column flexbox, but never inside an item. Page
  // builders (Elementor, JetEngine) wrap whole texts in such items, so a long
  // text jumps to the next page as one block and leaves the page half empty.
  // Where the flexbox or grid adds no layout of its own, it becomes a block
  // in the copy (inline style, so the page's CSS cannot undo it):
  //  - a flexbox or grid whose single item is taller than TALL_ITEM_PX;
  //  - a column flexbox with an item taller than TALL_ITEM_PX; its gap
  //    becomes a top margin and align-items is kept with auto margins.
  // Shorter items fit on a page anyway and keep their layout.
  const TALL_ITEM_PX = 150;
  // A container's bottom padding belongs after its last line only (Chrome
  // prints it there), but Paged.js keeps it below the content on every page
  // the container spans, so a section with 225px padding leaves a quarter of
  // each page empty. A larger bottom padding becomes an empty block at the
  // end of the container, which Paged.js places like any content.
  const SPACER_MIN_PX = 24;

  function markUnsplittableWrappers(live, copy) {
    const liveAll = [...live.querySelectorAll("*")];
    const copyAll = [...copy.querySelectorAll("*")];
    const index = new Map(liveAll.map((el, i) => [el, i]));
    const converted = new Set();
    liveAll.forEach((el, i) => {
      const cs = getComputedStyle(el);
      const flex = cs.display === "flex";
      if (!flex && cs.display !== "grid") return;
      const items = [...el.children].filter((k) => {
        const c = getComputedStyle(k);
        return c.display !== "none" && c.position !== "absolute" && c.position !== "fixed";
      });
      const column = flex && cs.flexDirection === "column" && cs.flexWrap === "nowrap";
      // Short items fit on a page anyway; leave their layout alone.
      const tall = items.some((k) => k.getBoundingClientRect().height > TALL_ITEM_PX);
      if (!tall || (items.length !== 1 && !column)) return;
      const target = copyAll[i];
      if (!target) return;
      converted.add(el);
      target.setAttribute("data-margo-block", "");
      target.style.setProperty("display", "block", "important");
      if (!column) return;
      const gap = parseFloat(cs.rowGap) || 0;
      items.forEach((item, n) => {
        const copyItem = copyAll[index.get(item)];
        if (!copyItem) return;
        if (n > 0 && gap) copyItem.style.setProperty("margin-top", `${gap}px`);
        if (["center", "end", "flex-end"].includes(cs.alignItems) && getComputedStyle(item).alignSelf === "auto") {
          copyItem.style.setProperty("width", "fit-content");
          copyItem.style.setProperty("margin-left", cs.alignItems === "center" ? "auto" : "auto");
          copyItem.style.setProperty("margin-right", cs.alignItems === "center" ? "auto" : "0");
        }
      });
    });
    liveAll.forEach((el, i) => {
      const cs = getComputedStyle(el);
      const padding = parseFloat(cs.paddingBottom) || 0;
      if (padding < SPACER_MIN_PX || !(cs.display === "block" || converted.has(el))) return;
      const target = copyAll[i];
      if (!target) return;
      target.style.setProperty("padding-bottom", "0", "important");
      const spacer = document.createElement("div");
      spacer.setAttribute("data-margo-spacer", "");
      spacer.style.cssText = `display:block;height:${padding}px;margin:0;padding:0;border:0`;
      target.appendChild(spacer);
    });
  }

  function snapshotBody() {
    const clone = document.body.cloneNode(true);
    markUnsplittableWrappers(document.body, clone);
    // Carry over live state that cloneNode does not copy.
    const live = document.body.querySelectorAll("input, textarea, select, canvas");
    const copies = clone.querySelectorAll("input, textarea, select, canvas");
    live.forEach((el, i) => {
      const copy = copies[i];
      if (!copy) return;
      if (el instanceof HTMLCanvasElement) {
        try {
          const img = document.createElement("img");
          img.src = el.toDataURL();
          img.className = el.className;
          img.style.width = el.offsetWidth + "px";
          img.style.height = el.offsetHeight + "px";
          copy.replaceWith(img);
        } catch { /* tainted canvas: keep it empty */ }
      } else if (el instanceof HTMLTextAreaElement) {
        copy.textContent = el.value;
      } else if (el instanceof HTMLSelectElement) {
        [...copy.options].forEach((o, j) => o.toggleAttribute("selected", Boolean(el.options[j]?.selected)));
      } else if (el.type === "checkbox" || el.type === "radio") {
        copy.toggleAttribute("checked", el.checked);
      } else if (el.type !== "file" && el.type !== "password") {
        copy.setAttribute("value", el.value);
      }
    });
    // Styles go through Paged.js separately; scripts must not run again.
    clone.querySelectorAll("script, noscript, style, link[rel~='stylesheet']").forEach((n) => n.remove());
    clone.querySelectorAll("img[loading='lazy']").forEach((img) => { img.loading = "eager"; });
    return clone.innerHTML;
  }

  function wrapMedia(text, medias) {
    return medias.reduceRight((t, m) => `@media ${m} {\n${t}\n}`, text);
  }

  // Text of a stylesheet the page may not read itself: null if the user's
  // permission for its server might help, "" if nothing will.
  async function fetchCss(url) {
    if (!hasExtensionApi) return "";
    const res = await chrome.runtime.sendMessage({ type: "fetch-css", url });
    if (res.error) console.info("margo: stylesheet not readable", url, res.error);
    return res.text ?? (res.needsAccess ? null : "");
  }

  async function readSheet(sheet, href, medias) {
    let rules = null;
    try { rules = sheet.cssRules; } catch { /* cross-origin without CORS */ }
    if (!rules) {
      // Unreadable for now: kept as a placeholder, filled once the user
      // allows Margo to read that server (see askPermission).
      const text = await fetchCss(href);
      return [{ href, medias, text: text == null ? null : wrapMedia(text, medias) }];
    }
    const out = [];
    let text = "";
    for (const rule of rules) {
      if (rule instanceof CSSImportRule) {
        if (!rule.styleSheet) continue;
        const inner = rule.media.mediaText ? [...medias, rule.media.mediaText] : medias;
        out.push(...await readSheet(rule.styleSheet, rule.styleSheet.href || new URL(rule.href, href).href, inner));
      } else {
        text += rule.cssText + "\n";
      }
    }
    out.push({ href, text: wrapMedia(text, medias) });
    return out;
  }

  async function collectStyles() {
    const out = [];
    for (const el of document.querySelectorAll("link[rel~='stylesheet'], style")) {
      if (el.disabled || el.sheet?.disabled) continue;
      if (el.tagName === "LINK" && /\balternate\b/i.test(el.rel)) continue;
      const media = el.media && el.media.trim() !== "all" ? [el.media] : [];
      const href = el.tagName === "LINK" ? el.href : document.baseURI;
      if (el.sheet) out.push(...await readSheet(el.sheet, href, media));
      else if (el.tagName === "STYLE") out.push({ href, text: wrapMedia(el.textContent, media) });
    }
    for (const sheet of document.adoptedStyleSheets ?? []) {
      out.push(...await readSheet(sheet, document.baseURI, []));
    }
    return out;
  }

  // ---------- stylesheets of other servers ----------
  // Margo asks for no host permissions up front. A stylesheet of another
  // server that neither the page (no `crossorigin`) nor the service worker
  // (no CORS header) may read needs the user's permission for that server;
  // the editor offers it in the proof sheet and fills the gap afterwards.

  const blockedSheets = () => styles.filter((s) => s.text == null);

  async function askPermission() {
    const box = ui.$("perm");
    const { origins = [] } = await chrome.runtime.sendMessage({ type: "offer-access", urls: blockedSheets().map((s) => s.href) });
    box.hidden = origins.length === 0;
    if (!origins.length) return;
    ui.$("perm-hosts").textContent = origins.map((o) => new URL(o.slice(0, -2)).host).join(", ");
    ui.$("perm-frame").src = chrome.runtime.getURL("src/permission.html");
  }

  // The service worker reports that the user allowed the offered servers.
  async function loadBlockedSheets() {
    for (const s of blockedSheets()) {
      const text = await fetchCss(s.href);
      if (text != null) s.text = wrapMedia(text, s.medias);
    }
    ui.$("perm").hidden = blockedSheets().length === 0;
    scheduleRender();
  }

  function removeOriginalStyles() {
    document.querySelectorAll("link[rel~='stylesheet'], style").forEach((n) => n.remove());
    try { document.adoptedStyleSheets = []; } catch { /* not settable here */ }
  }

  // ---------- @media as Chrome applies it when printing ----------
  // Paged.js keeps `@media print` but drops every other @media, including
  // width queries, so responsive pages would come out in their mobile
  // layout. Instead, evaluate each query for media type print at the width
  // of the page's content box and pass only the rules that apply.

  let mediaFrame = null;

  function mediaWindow(widthPx, heightPx) {
    if (!mediaFrame) {
      mediaFrame = document.createElement("iframe");
      mediaFrame.setAttribute(UI_ATTR, "media");
      mediaFrame.style.cssText = "position:fixed;left:-100000px;top:0;border:0;visibility:hidden;";
      document.documentElement.appendChild(mediaFrame);
    }
    mediaFrame.style.width = widthPx + "px";
    mediaFrame.style.height = heightPx + "px";
    void mediaFrame.offsetWidth; // apply the size before matchMedia
    return mediaFrame.contentWindow;
  }

  function queryApplies(query, win) {
    let q = query.trim().toLowerCase();
    let negate = false;
    if (q.startsWith("not ")) { negate = true; q = q.slice(4).trim(); }
    else if (q.startsWith("only ")) q = q.slice(5).trim();
    let typeOk = true;
    const type = q.match(/^[a-z-]+/);
    if (type && !q.startsWith("(")) {
      typeOk = type[0] === "all" || type[0] === "print";
      q = q.slice(type[0].length).trim().replace(/^and\s+/, "");
    }
    const result = typeOk && (q === "" || win.matchMedia(q).matches);
    return negate ? !result : result;
  }

  function flattenRules(rules, win) {
    let out = "";
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule) {
        const list = [...rule.media];
        if (!list.length || list.some((q) => queryApplies(q, win))) out += flattenRules(rule.cssRules, win);
      } else if (rule instanceof CSSImportRule) {
        continue; // imported sheets are collected separately
      } else if (!(rule instanceof CSSStyleRule) && rule.cssRules?.length) {
        // grouping rules (@supports, @layer, @container, ...) may hold @media
        const text = rule.cssText;
        out += `${text.slice(0, text.indexOf("{"))}{\n${flattenRules(rule.cssRules, win)}}\n`;
      } else {
        out += rule.cssText + "\n";
      }
    }
    return out;
  }

  function printStyles() {
    const [w, h] = pageSizeMm();
    const d = state.defaults;
    const win = mediaWindow((w - d.left - d.right) * MM, (h - d.top - d.bottom) * MM);
    return styles.filter((s) => s.text != null).map(({ href, text }) => {
      const sheet = new CSSStyleSheet({ baseURL: href });
      sheet.replaceSync(text);
      return { [href]: flattenRules(sheet.cssRules, win) };
    });
  }

  // ---------- state ----------

  async function loadState() {
    if (!hasExtensionApi) return;
    const stored = (await chrome.storage.local.get(STORE_KEY))[STORE_KEY];
    if (stored) Object.assign(state, stored);
  }

  // Incognito windows share the extension's storage with normal ones, so a
  // write would leave the page's address on the device. Read, never write.
  const store = (items) => {
    if (hasExtensionApi && !chrome.extension.inIncognitoContext) return chrome.storage.local.set(items);
  };
  function saveState() {
    store({ [STORE_KEY]: state });
  }

  function pageSizeMm() {
    const [w, h] = SIZES[state.size] ?? SIZES.A4;
    return state.landscape ? [h, w] : [w, h];
  }

  const marginDecl = (m) => `margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;`;

  function marginCss() {
    const [w, h] = pageSizeMm();
    let css = `@page { size: ${w}mm ${h}mm; ${marginDecl(state.defaults)} }\n`;
    if (state.mode === "individual") {
      for (const [n, m] of Object.entries(state.pages)) css += `@page :nth(${n}) { ${marginDecl(m)} }\n`;
    }
    return css;
  }

  const individual = () => state.mode === "individual";
  const hasOwnMargins = (n) => individual() && n in state.pages;

  const linked = (side) => (side === "top" || side === "bottom" ? state.link.tb : state.link.lr);

  // Margins of page n changed from `before` to `after` (drag or input).
  function commitMargins(n, before, after) {
    if (sameMargins(before, after)) return; // e.g. the change event again on blur
    if (individual()) { setPageMargins(n, after); return; }
    const defaults = { ...state.defaults };
    for (const side of SIDES) if (after[side] !== before[side]) defaults[side] = after[side];
    state.defaults = defaults;
    saveState();
    scheduleRender();
  }

  function setPageMargins(n, m) {
    if (sameMargins(m, state.defaults)) delete state.pages[n];
    else state.pages[n] = { ...m };
    saveState();
    scheduleRender();
  }

  // ---------- pagination ----------

  function scheduleRender() {
    if (rendering) { pending = true; return; }
    render().catch((err) => {
      console.error("margo:", err);
      setStatus(msg("errorPaginate", err.message));
    });
  }

  function pageElements(container = root) {
    return container ? [...container.querySelectorAll(".pagedjs_page")] : [];
  }

  function captureAnchor() {
    const top = ui.bar.offsetHeight;
    for (const [index, p] of pageElements().entries()) {
      const r = p.getBoundingClientRect();
      if (r.bottom > top) return { index, offset: r.top };
    }
    return null;
  }

  async function render() {
    rendering = true;
    pending = false;
    setStatus(msg("statusPaginating"));
    const anchor = captureAnchor();
    // The pages of the last run watch their size and re-flow on change. The
    // styles of the new run resize them too, and their re-flow then fails on
    // content that is gone ("reading 'getAttribute'"). Stop watching.
    previewer?.chunker.pages.forEach((p) => p.removeListeners());

    // Paginate into a hidden container so the old pages stay visible.
    const next = document.createElement("div");
    next.className = "pm-root pm-rendering";
    document.body.appendChild(next);
    const headBefore = new Set(document.head.children);
    const template = document.createElement("template");
    template.innerHTML = contentHtml;

    const run = new Paged.Previewer();
    run.on("page", (page) => setStatus(msg("statusPaginatingPage", page.position + 1)));
    try {
      await run.preview(
        template.content,
        [...printStyles(), { [location.href]: marginCss() }],
        next,
      );
    } catch (err) {
      next.remove();
      document.head.querySelectorAll("style").forEach((n) => { if (!headBefore.has(n)) n.remove(); });
      rendering = false;
      throw err;
    }

    renderNodes.forEach((n) => n.remove());
    renderNodes = [...document.head.children].filter((n) => !headBefore.has(n));
    root?.remove();
    root = next;
    previewer = run;
    root.classList.remove("pm-rendering");

    const pages = pageElements();
    selected = Math.min(selected, pages.length);
    measured = pages.map(measurePage);
    pages.forEach((p, i) => addOverlay(p, i + 1));
    placeFolios();
    if (anchor && pages.length) {
      const p = pages[Math.min(anchor.index, pages.length - 1)];
      window.scrollBy(0, p.getBoundingClientRect().top - anchor.offset);
    }
    updateToolbar();
    const custom = Object.keys(state.pages).length;
    const count = (one, many, n) => (n === 1 ? msg(one) : msg(many, n));
    setStatus(count("statusPagesOne", "statusPages", pages.length) + (!custom ? "" : individual()
      ? count("statusCustomOne", "statusCustom", custom)
      : count("statusRestingOne", "statusResting", custom)));
    rendering = false;
    if (pending) scheduleRender();
  }

  // The folio stands left of the page if it fits there, else above it. A
  // fixed breakpoint cannot know: the room depends on window, paper size and
  // orientation. Measured in the side position, switched without a paint.
  function placeFolios() {
    const html = document.documentElement;
    html.classList.remove("pm-folio-top");
    const labels = document.querySelectorAll(".pm-root:not(.pm-rendering) .pm-pagelabel");
    html.classList.toggle("pm-folio-top", [...labels].some((l) => l.getBoundingClientRect().left < 4));
  }

  function measurePage(pageEl) {
    const p = pageEl.getBoundingClientRect();
    const a = pageEl.querySelector(".pagedjs_area").getBoundingClientRect();
    return {
      top: round((a.top - p.top) / MM),
      right: round((p.right - a.right) / MM),
      bottom: round((p.bottom - a.bottom) / MM),
      left: round((a.left - p.left) / MM),
    };
  }

  // ---------- margin handles on the pages ----------

  function addOverlay(pageEl, n) {
    const overlay = document.createElement("div");
    overlay.className = "pm-overlay";
    overlay.dataset.page = String(n);
    overlay.classList.toggle("pm-selected", n === selected);
    overlay.classList.toggle("pm-custom", hasOwnMargins(n));

    const box = document.createElement("div");
    box.className = "pm-box";
    overlay.appendChild(box);

    // Folio left of the page, like a marginal note in a book.
    const label = document.createElement("div");
    label.className = "pm-pagelabel";
    label.dataset.page = String(n);
    label.classList.toggle("pm-selected", n === selected);
    label.innerHTML = `<b>${n}</b><small>${msg("folioPage")}</small>` + (hasOwnMargins(n) ? `<em>${msg("ownMargins")}</em>` : "");
    pageEl.appendChild(label);

    // The margin values, written into each margin of the page.
    for (const side of SIDES) {
      const value = document.createElement("div");
      value.className = `pm-value pm-value-${side}`;
      overlay.appendChild(value);
    }

    const tip = document.createElement("div");
    tip.className = "pm-tip";
    overlay.appendChild(tip);

    const margins = { ...measured[n - 1] };
    placeMargins(overlay, margins);
    for (const side of SIDES) {
      const handle = document.createElement("div");
      handle.className = `pm-handle pm-${side}`;
      handle.title = msg("handleTitle", LABELS[side]) + (individual() ? msg("handleTitleDbl") : "");
      handle.addEventListener("pointerdown", (ev) => startDrag(ev, n, side, overlay, margins));
      handle.addEventListener("dblclick", () => {
        if (individual()) setPageMargins(n, { ...margins, [side]: state.defaults[side] });
      });
      box.appendChild(handle);
    }
    overlay.addEventListener("pointerdown", () => selectPage(n));
    pageEl.appendChild(overlay);
  }

  const mmText = (v) => `${v.toLocaleString(LANG)} mm`;

  // Content box and the four values in the middle of their margins.
  function placeMargins(overlay, m, active) {
    const box = overlay.querySelector(".pm-box");
    box.style.top = m.top * MM + "px";
    box.style.right = m.right * MM + "px";
    box.style.bottom = m.bottom * MM + "px";
    box.style.left = m.left * MM + "px";
    const at = {
      top: [`calc(${(m.left * MM)}px + (100% - ${(m.left + m.right) * MM}px) / 2)`, `${(m.top * MM) / 2}px`],
      bottom: [`calc(${(m.left * MM)}px + (100% - ${(m.left + m.right) * MM}px) / 2)`, `calc(100% - ${(m.bottom * MM) / 2}px)`],
      left: [`${(m.left * MM) / 2}px`, `calc(${(m.top * MM)}px + (100% - ${(m.top + m.bottom) * MM}px) / 2)`],
      right: [`calc(100% - ${(m.right * MM) / 2}px)`, `calc(${(m.top * MM)}px + (100% - ${(m.top + m.bottom) * MM}px) / 2)`],
    };
    for (const side of SIDES) {
      const el = overlay.querySelector(`.pm-value-${side}`);
      el.textContent = mmText(m[side]);
      el.style.left = at[side][0];
      el.style.top = at[side][1];
      el.classList.toggle("pm-active", Boolean(active && active.includes(side)));
    }
  }

  function startDrag(ev, n, side, overlay, start) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    selectPage(n);
    const handle = ev.currentTarget;
    const tip = overlay.querySelector(".pm-tip");
    const opposite = OPPOSITE[side];
    const m = { ...start };
    let last = { clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey };
    handle.setPointerCapture(ev.pointerId);
    overlay.classList.add("pm-dragging");

    // Coupled sides move together; Shift inverts the coupling for this drag.
    const update = (e) => {
      last = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey };
      const sym = linked(side) !== e.shiftKey;
      const r = overlay.getBoundingClientRect();
      const raw = {
        top: e.clientY - r.top, bottom: r.bottom - e.clientY,
        left: e.clientX - r.left, right: r.right - e.clientX,
      }[side] / MM;
      const span = (side === "top" || side === "bottom" ? r.height : r.width) / MM;
      const max = sym ? (span - MIN_CONTENT_MM) / 2 : span - start[opposite] - MIN_CONTENT_MM;
      m[side] = Math.max(0, Math.min(round(raw), Math.floor(max * 2) / 2));
      m[opposite] = sym ? m[side] : start[opposite];
      placeMargins(overlay, m, sym ? [side, opposite] : [side]);
      const value = mmText(m[side]);
      tip.textContent = sym ? `${LABELS[side]} = ${LABELS[opposite]}: ${value}` : `${LABELS[side]}: ${value}`;
      tip.style.display = "block";
      // Keep the tip inside the page (the overlay clips): flip it to the
      // other side of the pointer near the right or bottom edge.
      const px = e.clientX - r.left, py = e.clientY - r.top;
      const fitsRight = px + 14 + tip.offsetWidth < r.width - 4;
      const fitsBelow = py + 14 + tip.offsetHeight < r.height - 4;
      tip.style.left = (fitsRight ? px + 14 : Math.max(4, px - 14 - tip.offsetWidth)) + "px";
      tip.style.top = (fitsBelow ? py + 14 : Math.max(4, py - 14 - tip.offsetHeight)) + "px";
      showSelectedValues(m);
    };
    const finish = (commit) => {
      handle.removeEventListener("pointermove", update);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
      overlay.classList.remove("pm-dragging");
      tip.style.display = "none";
      if (commit && !sameMargins(m, start)) commitMargins(n, start, m);
      else { placeMargins(overlay, start); showSelectedValues(start); }
    };
    const up = (e) => { update(e); finish(true); };
    const cancel = () => finish(false);
    const key = (e) => {
      if (e.key === "Escape" && e.type === "keydown") { e.stopPropagation(); finish(false); }
      else if (e.key === "Shift") update({ ...last, shiftKey: e.type === "keydown" });
    };
    handle.addEventListener("pointermove", update);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
  }

  function selectPage(n) {
    selected = n;
    for (const o of document.querySelectorAll(".pm-overlay, .pm-pagelabel")) {
      o.classList.toggle("pm-selected", o.dataset.page === String(n));
    }
    updateToolbar();
  }

  // ---------- typography ----------
  // EB Garamond (brand, folios, values) and IBM Plex Sans (controls), shipped
  // with the extension (SIL OFL, fonts/). The service worker reads them (they
  // are not web accessible, so pages cannot detect Margo by them) and they
  // become FontFaces from bytes, so a page's Content-Security-Policy for fonts
  // cannot block them. The family names are Margo's own and cannot clash with
  // the page's fonts.
  const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
  const LATIN_EXT = "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";
  const FONT_FACES = [
    ["Margo Garamond", "fonts/ebgaramond-normal-latin.woff2", "normal", "400 800", LATIN],
    ["Margo Garamond", "fonts/ebgaramond-normal-latin-ext.woff2", "normal", "400 800", LATIN_EXT],
    ["Margo Garamond", "fonts/ebgaramond-italic-latin.woff2", "italic", "400 800", LATIN],
    ["Margo Garamond", "fonts/ebgaramond-italic-latin-ext.woff2", "italic", "400 800", LATIN_EXT],
    ["Margo Plex", "fonts/ibmplexsans-normal-latin.woff2", "normal", "400 600", LATIN],
    ["Margo Plex", "fonts/ibmplexsans-normal-latin-ext.woff2", "normal", "400 600", LATIN_EXT],
  ];
  const SERIF = `"Margo Garamond", "EB Garamond", Garamond, Georgia, serif`;
  const SANS = `"Margo Plex", "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif`;

  async function loadFonts() {
    if (!hasExtensionApi) return;
    const load = FONT_FACES.map(async ([family, file, style, weight, unicodeRange]) => {
      try {
        const res = await chrome.runtime.sendMessage({ type: "font", file });
        if (res?.error) throw new Error(res.error);
        const bytes = Uint8Array.from(atob(res.data), (c) => c.charCodeAt(0)).buffer;
        const face = new FontFace(family, bytes, { style, weight, unicodeRange });
        document.fonts.add(await face.load());
      } catch (err) {
        console.warn("margo: font not loaded", file, err);
      }
    });
    // Never hold the editor back for long: fallbacks are fine.
    await Promise.race([Promise.all(load), new Promise((ok) => setTimeout(ok, 1500))]);
  }

  // ---------- look: "Marginalie" ----------

  const ACCENT = "#e4007c"; // Margo's process magenta
  const EDITOR_CSS = `
:root {
  --margo-canvas: #d9d7dd; --margo-ink: #1d1b20; --margo-muted: #6f6a77; --margo-folio: #8f8a97;
  --margo-accent-text: #d4006f; --margo-sel-tint: rgba(228,0,124,.045);
}
@media (prefers-color-scheme: dark) {
  :root { --margo-canvas: #1b1a1e; --margo-ink: #eeedf1; --margo-muted: #a39fab; --margo-folio: #77727f;
    --margo-accent-text: #ff4aa5; --margo-sel-tint: rgba(228,0,124,.06); }
}
@media screen {
  html, body {
    margin: 0 !important; padding: 0 !important; background: var(--margo-canvas) !important;
    width: auto !important; min-width: 0 !important; max-width: none !important;
    height: auto !important; overflow: auto !important;
  }
  .pm-root { padding: calc(var(--pm-bar, 68px) + 36px) var(--pm-card, 400px) 72px 0; }
  .pm-root .pagedjs_pages { display: flex; flex-direction: column; align-items: center; gap: 48px; }
  .pm-root .pagedjs_page { background: #fff; position: relative; flex: none;
    box-shadow: 0 1px 2px rgba(0,0,0,.15), 0 18px 40px -18px rgba(0,0,0,.45); }
  .pm-root.pm-rendering { position: absolute; top: 0; left: 0; right: 0; visibility: hidden; pointer-events: none; }
}
.pm-root .pagedjs_area { position: relative; }
.pm-overlay { position: absolute; inset: 0; z-index: 2147483000; overflow: hidden; cursor: pointer; }
.pm-overlay.pm-selected { cursor: default; box-shadow: inset 0 0 0 2px ${ACCENT}; }
.pm-overlay.pm-selected::before { content: ""; position: absolute; inset: 0; background: var(--margo-sel-tint); pointer-events: none; }
.pm-box { position: absolute; outline: 1px dashed rgba(29,27,32,.3); pointer-events: none; }
.pm-custom .pm-box { outline: 1px dashed rgba(228,0,124,.8); }
.pm-handle { position: absolute; pointer-events: auto; touch-action: none; }
.pm-handle::after { content: ""; position: absolute; background: ${ACCENT}; opacity: 0; transition: opacity .12s; }
.pm-handle:hover::after, .pm-dragging .pm-handle::after { opacity: .9; }
.pm-top, .pm-bottom { left: 0; right: 0; height: 13px; cursor: ns-resize; }
.pm-top { top: -7px; } .pm-bottom { bottom: -7px; }
.pm-left, .pm-right { top: 0; bottom: 0; width: 13px; cursor: ew-resize; }
.pm-left { left: -7px; } .pm-right { right: -7px; }
.pm-top::after, .pm-bottom::after { left: 0; right: 0; top: 5px; height: 3px; border-radius: 2px; }
.pm-left::after, .pm-right::after { top: 0; bottom: 0; left: 5px; width: 3px; border-radius: 2px; }
/* margin values: small Plex figures between hairlines, magenta where the page deviates */
.pm-value { position: absolute; transform: translate(-50%, -50%); pointer-events: none; white-space: nowrap;
  display: flex; align-items: center; gap: 6px; padding: 2px 4px; border-radius: 3px;
  font: 500 10.5px/1 ${SANS}; font-variant-numeric: tabular-nums lining-nums; letter-spacing: .02em; color: #6c6774; }
.pm-value::before, .pm-value::after { content: ""; width: 10px; height: 1px; background: currentColor; opacity: .5; }
.pm-value-left { transform: translate(-50%, -50%) rotate(-90deg); }
.pm-value-right { transform: translate(-50%, -50%) rotate(90deg); }
.pm-custom .pm-value { color: ${ACCENT}; }
.pm-value.pm-active { color: #fff; background: ${ACCENT}; }
/* folio: the page number left of the page, level with its top edge */
.pm-pagelabel { position: absolute; top: 2px; right: calc(100% + 22px); display: flex; flex-direction: column; align-items: flex-end;
  pointer-events: none; text-align: right; font: 12px/1 ${SANS}; }
.pm-pagelabel b { font: 400 72px/.82 ${SERIF}; font-variant-numeric: lining-nums tabular-nums; color: var(--margo-folio); }
.pm-pagelabel.pm-selected b { color: var(--margo-accent-text); font-weight: 500; }
.pm-pagelabel small { font: 600 10px/1 ${SANS}; letter-spacing: .16em; text-transform: uppercase; color: var(--margo-muted); margin-top: 10px; }
.pm-pagelabel em { font: italic 500 15px/1.15 ${SERIF}; color: var(--margo-accent-text); margin-top: 7px; max-width: 76px; }
@media screen {
  /* no room beside the page (placeFolios): the folio sits above it */
  .pm-folio-top .pm-root .pagedjs_pages { gap: 64px; }
  .pm-folio-top .pm-pagelabel { top: auto; right: auto; left: 0; bottom: calc(100% + 8px); flex-direction: row; align-items: baseline; gap: 8px; }
  .pm-folio-top .pm-pagelabel small { margin-top: 0; order: -1; }
  .pm-folio-top .pm-pagelabel b { font-size: 24px; }
  .pm-folio-top .pm-pagelabel em { margin-top: 0; max-width: none; white-space: nowrap; }
}
.pm-tip { display: none; position: absolute; padding: 6px 10px; border-radius: 6px; background: #1d1b20; color: #fff;
  font: 500 12px/1 ${SANS}; font-variant-numeric: tabular-nums; pointer-events: none; white-space: nowrap; box-shadow: 0 6px 18px rgba(0,0,0,.3); }
@media print { [${UI_ATTR}], .pm-overlay, .pm-pagelabel { display: none !important; } }
`;

  const LOGO = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path fill="#e4007c" d="M6.3 2.5h8.2l5 5v12.2a1.8 1.8 0 0 1-1.8 1.8H6.3a1.8 1.8 0 0 1-1.8-1.8V4.3a1.8 1.8 0 0 1 1.8-1.8z"/>
    <path fill="#fff" stroke="#8d004d" stroke-width=".9" stroke-linejoin="round" d="M14.5 2.5v3.2a1.8 1.8 0 0 0 1.8 1.8h3.2z"/>
    <path fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" d="M7.7 17.2V10.8M7.7 12.95a2.15 2.15 0 0 1 4.3 0V17.2M12 12.95a2.15 2.15 0 0 1 4.3 0V17.2"/></svg>`;

  // A box model: four margin fields around a miniature page, two chain
  // buttons in the middle couple opposite margins.
  const BOX_HTML = (prefix) => `
    <div class="mini" aria-hidden="true"></div>
    ${SIDES.map((side) => `<label class="num num-${side}"><span class="sr">${msg("sideInMm", LABELS[side])}</span><input type="number" min="0" step="0.5" id="${prefix}-${side}"><i>mm</i></label>`).join("")}
    <button class="chain chain-tb" data-link="tb" title="${attr(msg("chainTb"))}" aria-label="${attr(msg("chainTb"))}">⇅</button>
    <button class="chain chain-lr" data-link="lr" title="${attr(msg("chainLr"))}" aria-label="${attr(msg("chainLr"))}">⇄</button>`;

  const TOOLBAR_HTML = `
<style>
  :host { all: initial; }
  [hidden] { display: none !important; }
  .ui {
    --accent: #e4007c; --accent-text: #d4006f; --accent-ink: #fff; --focus: rgba(228,0,124,.22);
    --bar: #fbfafc; --card: #ffffff; --ink: #1d1b20; --muted: #6f6a77; --line: #dcd8e1; --field: #ffffff;
    --soft: #f1eff3; --mini: #f6f4f7; --mini-lines: #efecf1; --primary-ink: #fff; --shadow: 0 1px 2px rgba(0,0,0,.08), 0 24px 60px -20px rgba(0,0,0,.35);
    --serif: ${SERIF}; --sans: ${SANS};
    color: var(--ink); font: 13.5px/1.35 var(--sans); -webkit-font-smoothing: antialiased;
  }
  @media (prefers-color-scheme: dark) {
    .ui { --accent-text: #ff4aa5; --bar: #232127; --card: #26242a; --ink: #eeedf1; --muted: #a39fab; --line: #38353e; --field: #1e1c22;
      --soft: #2f2c34; --mini: #2e2b33; --mini-lines: #38343f; --shadow: 0 30px 60px -20px rgba(0,0,0,.7); }
  }
  button, input, select { font: inherit; color: inherit; }
  button { cursor: pointer; }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  /* top bar */
  .bar { position: fixed; top: 0; left: 0; right: 0; z-index: 2147483647; height: 64px; box-sizing: border-box;
    background: var(--bar); border-bottom: 1px solid var(--line); display: flex; align-items: center; gap: 22px; padding: 0 22px; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand b { font: italic 600 29px/1 var(--serif); color: var(--accent-text); letter-spacing: -.005em; }
  .brand span { font: 600 10px/1 var(--sans); letter-spacing: .16em; text-transform: uppercase; color: var(--muted); padding-top: 4px; }
  .seg { display: flex; background: var(--soft); border-radius: 999px; padding: 4px; }
  .seg label { position: relative; padding: 9px 15px; border-radius: 999px; color: var(--muted); font-weight: 600; font-size: 13px; cursor: pointer; white-space: nowrap; }
  .seg input { position: absolute; opacity: 0; pointer-events: none; }
  .seg label:has(input:checked) { background: var(--ink); color: var(--card); }
  .seg label:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
  .end { margin-left: auto; display: flex; align-items: center; gap: 16px; }
  .info { text-align: right; font-size: 12.5px; color: var(--muted); line-height: 1.35; font-variant-numeric: tabular-nums; }
  .info b { color: var(--ink); font-weight: 600; }
  .primary { border: 0; background: var(--accent); color: var(--accent-ink); font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 999px;
    box-shadow: 0 8px 18px -8px rgba(228,0,124,.75); white-space: nowrap; }
  .primary:hover { filter: brightness(1.06); }
  .ghost { border: 0; background: transparent; color: var(--muted); font-weight: 500; padding: 8px 6px; }
  .ghost:hover { color: var(--ink); }

  /* the proof sheet */
  .card { position: fixed; z-index: 2147483646; top: 82px; right: 24px; width: 344px; max-height: calc(100vh - 106px); overflow: auto;
    box-sizing: border-box; background: var(--card); border-radius: 18px; box-shadow: var(--shadow); padding: 22px 22px 18px; }
  .card.collapsed .body { display: none; }
  .head { display: grid; grid-template-columns: 1fr auto; align-items: start; gap: 4px 8px; }
  .head h2 { margin: 0; font: 600 32px/1 var(--serif); font-variant-numeric: lining-nums tabular-nums; }
  .head h2 span { font: 500 14px/1 var(--sans); color: var(--muted); margin-left: 2px; }
  .tag { grid-column: 1; display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-size: 12px; color: var(--accent-text); }
  .tag::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
  .tag.std { color: var(--muted); } .tag.std::before { background: var(--line); }
  .fold { grid-column: 2; grid-row: 1; border: 0; background: var(--soft); color: var(--muted); width: 30px; height: 30px; border-radius: 50%; font-size: 13px; }
  .notice { margin: 16px 0 0; padding: 12px 14px 8px; border-radius: 12px; background: var(--soft); border-left: 3px solid var(--accent); }
  .notice p { margin: 0 0 6px; font-size: 12.5px; line-height: 1.45; }
  .notice b { font-weight: 600; overflow-wrap: anywhere; }
  .notice iframe { display: block; width: 100%; height: 48px; border: 0; background: transparent; }
  .box { position: relative; height: 236px; margin: 18px 0 8px; }
  .box .mini { position: absolute; left: 50%; top: 46px; width: 112px; height: 144px; transform: translateX(-50%); background: var(--mini); border: 1px solid var(--line); border-radius: 3px; }
  .box .mini::after { content: ""; position: absolute; left: 12px; right: 10px; top: 17px; bottom: 13px; border: 1.5px dashed var(--accent); border-radius: 2px;
    background: repeating-linear-gradient(var(--card) 0 4px, var(--mini-lines) 4px 7px); }
  .num { position: absolute; display: flex; align-items: baseline; gap: 2px; border: 1px solid var(--line); border-radius: 10px; background: var(--field); padding: 5px 8px 5px 6px; }
  .num:focus-within { border-color: var(--accent); box-shadow: 0 0 0 4px var(--focus); }
  .num input { width: 52px; border: 0; background: transparent; text-align: right; font: 500 25px/1 var(--serif); font-variant-numeric: lining-nums tabular-nums; padding: 0; -moz-appearance: textfield; }
  .num input:focus { outline: none; }
  .num input::-webkit-outer-spin-button, .num input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .num i { font-style: normal; font-size: 11px; color: var(--muted); }
  .num-top { left: 50%; top: 0; transform: translateX(-50%); }
  .num-bottom { left: 50%; bottom: 0; transform: translateX(-50%); }
  .num-left { left: 0; top: 50%; transform: translateY(-50%); }
  .num-right { right: 0; top: 50%; transform: translateY(-50%); }
  .chain { position: absolute; left: 50%; width: 28px; height: 28px; margin-left: -14px; border-radius: 50%; border: 1px solid var(--line); background: var(--field); color: var(--muted); font-size: 13px; font-weight: 700; line-height: 1; padding: 0; }
  .chain-tb { top: calc(50% - 32px); } .chain-lr { top: calc(50% + 4px); }
  .chain[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); box-shadow: 0 4px 10px -3px rgba(228,0,124,.6); }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 11px 0; border-top: 1px solid var(--line); font-weight: 500; }
  .row em { font-style: normal; color: var(--muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }
  .switch { cursor: pointer; }
  .switch input { appearance: none; -webkit-appearance: none; flex: none; width: 32px; height: 18px; border-radius: 999px; background: var(--line); position: relative; margin: 0; cursor: pointer; transition: background .15s; }
  .switch input::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: left .15s; }
  .switch input:checked { background: var(--accent); }
  .switch input:checked::after { left: 16px; }
  .btns { display: flex; gap: 8px; margin-top: 12px; }
  .btns button { flex: 1; border: 0; border-radius: 10px; padding: 11px 0; font-weight: 600; font-size: 13px; background: var(--soft); }
  .btns button.dark { background: var(--ink); color: var(--card); }
  .btns button:disabled { opacity: .45; cursor: default; }
  .sec { margin-top: 18px; }
  .sec > summary, .sec > h3 { list-style: none; display: flex; justify-content: space-between; align-items: baseline; margin: 0; padding: 12px 0 0; border-top: 1px solid var(--line); cursor: pointer;
    font: 600 10.5px/1 var(--sans); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
  .sec > summary::-webkit-details-marker { display: none; }
  .sec > summary em { font: 500 12.5px/1 var(--sans); letter-spacing: 0; text-transform: none; font-style: normal; color: var(--ink); }
  .sec > summary em::after { content: " ▾"; color: var(--muted); }
  .sec[open] > summary em::after { content: " ▴"; }
  .main-def > summary { display: none; }
  .plain { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0 0; }
  select { border: 1px solid var(--line); border-radius: 8px; background: var(--field); padding: 6px 8px; }
  .link { display: block; border: 0; background: none; padding: 10px 0 0; text-align: left; color: var(--accent-text); font-weight: 500; }
  .hint { margin: 16px 0 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
  kbd { font: 600 11px/1 var(--sans); border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 1px 4px; color: var(--ink); }
  @media (max-width: 1180px) { .card { width: 312px; } }
</style>
<div class="ui">
  <header class="bar">
    <div class="brand">${LOGO}<b>Margo</b><span>${msg("tagline")}</span></div>
    <div class="seg" role="radiogroup" aria-label="${attr(msg("modeGroup"))}">
      <label><input type="radio" name="mode" value="fixed" id="mode-fixed">${msg("modeFixed")}</label>
      <label><input type="radio" name="mode" value="individual" id="mode-individual">${msg("modeIndividual")}</label>
    </div>
    <div class="end">
      <div class="info"><b id="status"></b><br><span id="paper"></span></div>
      <button class="primary" id="print" title="${attr(msg("printTitle"))}">${msg("print")}</button>
      <button class="ghost" id="close" title="${attr(msg("closeTitle"))}">${msg("close")}</button>
    </div>
  </header>
  <aside class="card" id="card" aria-label="${attr(msg("proofSheet"))}">
    <div class="head"><h2 id="sel-title"></h2><button class="fold" id="card-toggle" title="${attr(msg("foldTitle"))}" aria-expanded="true">–</button><div class="tag" id="sel-tag"></div></div>
    <div class="body">
      <div class="notice" id="perm" hidden>
        <p>${msg("permNotice", '<b id="perm-hosts"></b>')}</p>
        <iframe id="perm-frame" title="${attr(msg("permFrameTitle"))}"></iframe>
      </div>
      <div class="box" id="sel-inputs">${BOX_HTML("sel")}</div>
      <details class="sec" id="defaults"><summary>${msg("defaultsAll")} <em id="def-sum"></em></summary>
        <div class="box" id="def-inputs">${BOX_HTML("def")}</div></details>
      <label class="row switch">${msg("linkTb")}<input type="checkbox" id="link-tb"></label>
      <label class="row switch">${msg("linkLr")}<input type="checkbox" id="link-lr"></label>
      <div class="btns" id="page-btns"><button id="sel-reset" title="${attr(msg("resetTitle"))}">${msg("reset")}</button><button class="dark" id="sel-follow" title="${attr(msg("followTitle"))}">${msg("follow")}</button></div>
      <div class="sec"><h3>${msg("paperSection")}</h3>
        <div class="plain"><span>${msg("size")}</span><select id="size" aria-label="${attr(msg("sizeLabel"))}"></select></div>
        <label class="plain switch">${msg("landscape")}<input type="checkbox" id="landscape"></label>
        <label class="plain switch" title="${attr(msg("printFixedTitle"))}">${msg("printFixed")}<input type="checkbox" id="print-fixed"></label>
        <button class="link" id="all-reset">${msg("resetAll")}</button>
        <button class="link" id="forget">${msg("forgetAll")}</button>
      </div>
      <p class="hint">${msg("hint")}</p>
    </div>
  </aside>
</div>`;

  function wireBox(prefix, onChange) {
    const inputs = {};
    for (const side of SIDES) {
      const input = ui.$(`${prefix}-${side}`);
      input.addEventListener("change", () => onChange(side, input));
      inputs[side] = input;
    }
    return inputs;
  }

  // Apply a typed value with the coupling: a coupled opposite side follows.
  function withLink(m, side, v) {
    const next = { ...m, [side]: v };
    if (linked(side)) next[OPPOSITE[side]] = v;
    return next;
  }

  function buildUi() {
    const style = document.createElement("style");
    style.setAttribute(UI_ATTR, "style");
    style.textContent = EDITOR_CSS;
    document.head.appendChild(style);

    document.body.replaceChildren();
    ui.host = document.createElement("div");
    ui.host.setAttribute(UI_ATTR, "toolbar");
    const shadow = ui.host.attachShadow({ mode: "open" });
    shadow.innerHTML = TOOLBAR_HTML;
    document.documentElement.appendChild(ui.host);
    const $ = (id) => shadow.getElementById(id);
    ui.$ = $;

    ui.sel = wireBox("sel", (side, input) => {
      const v = Number(input.value);
      const m = { ...(measured[selected - 1] ?? state.defaults) };
      if (!Number.isFinite(v) || v < 0) { input.value = m[side]; return; }
      commitMargins(selected, m, withLink(m, side, round(v)));
    });
    ui.def = wireBox("def", (side, input) => {
      const v = Number(input.value);
      if (!Number.isFinite(v) || v < 0) { input.value = state.defaults[side]; return; }
      const next = withLink(state.defaults, side, round(v));
      if (sameMargins(next, state.defaults)) return;
      state.defaults = next;
      saveState();
      scheduleRender();
    });

    const setLink = (key, on) => { state.link = { ...state.link, [key]: on }; saveState(); updateToolbar(); };
    $("link-tb").addEventListener("change", (e) => setLink("tb", e.target.checked));
    $("link-lr").addEventListener("change", (e) => setLink("lr", e.target.checked));
    for (const b of shadow.querySelectorAll(".chain")) b.addEventListener("click", () => setLink(b.dataset.link, !state.link[b.dataset.link]));

    for (const name of Object.keys(SIZES)) $("size").add(new Option(name, name));
    $("size").addEventListener("change", (e) => { state.size = e.target.value; saveState(); scheduleRender(); });
    $("landscape").addEventListener("change", (e) => { state.landscape = e.target.checked; saveState(); scheduleRender(); });
    $("print-fixed").addEventListener("change", (e) => { state.printFixed = e.target.checked; saveState(); scheduleRender(); });
    $("sel-reset").addEventListener("click", () => {
      delete state.pages[selected];
      saveState();
      scheduleRender();
    });
    $("sel-follow").addEventListener("click", () => {
      const m = { ...(measured[selected - 1] ?? state.defaults) };
      for (let n = selected; n <= measured.length; n++) state.pages[n] = { ...m };
      for (const k of Object.keys(state.pages)) if (Number(k) > measured.length) delete state.pages[k];
      saveState();
      scheduleRender();
    });
    $("all-reset").addEventListener("click", () => {
      state.pages = {};
      saveState();
      scheduleRender();
    });
    // Two clicks, and only real ones: a script of the page could press it too.
    const forget = $("forget");
    let armed = false;
    const disarm = () => { armed = false; forget.textContent = msg("forgetAll"); };
    forget.addEventListener("blur", disarm);
    forget.addEventListener("click", async (e) => {
      if (!e.isTrusted) return;
      if (!armed) {
        armed = true;
        forget.textContent = msg("forgetConfirm");
        return;
      }
      await chrome.runtime.sendMessage({ type: "forget-everything" });
      Object.assign(state, initialState());
      armed = false;
      forget.textContent = msg("forgetDone");
      scheduleRender();
    });
    for (const mode of ["fixed", "individual"]) {
      $(`mode-${mode}`).addEventListener("change", () => {
        state.mode = mode;
        saveState();
        scheduleRender();
      });
    }
    $("card-toggle").addEventListener("click", () => {
      const collapsed = $("card").classList.toggle("collapsed");
      $("card-toggle").textContent = collapsed ? "+" : "–";
      $("card-toggle").setAttribute("aria-expanded", String(!collapsed));
    });
    $("print").addEventListener("click", () => window.print());
    $("close").addEventListener("click", () => location.reload());

    window.addEventListener("resize", placeFolios);
    const bar = ui.bar = shadow.querySelector(".bar");
    const card = $("card");
    new ResizeObserver(() => {
      document.documentElement.style.setProperty("--pm-bar", bar.offsetHeight + "px");
      document.documentElement.style.setProperty("--pm-card", card.offsetWidth + 48 + "px");
      placeFolios();
    }).observe(card);
  }

  function showSelectedValues(m) {
    for (const side of SIDES) ui.sel[side].value = m[side];
    if (!individual()) for (const side of SIDES) ui.def[side].value = m[side];
  }

  const roundAll = (m) => SIDES.every((s) => m[s] === m.top) ? msg("allRound", mmText(m.top)) : SIDES.map((s) => m[s].toLocaleString(LANG)).join(" · ") + " mm";

  function updateToolbar() {
    const custom = hasOwnMargins(selected);
    const title = ui.$("sel-title");
    const tag = ui.$("sel-tag");
    if (individual()) {
      title.innerHTML = msg("titlePage", selected, measured.length);
      tag.textContent = custom ? msg("ownMargins") : msg("defaultMargins");
      tag.classList.toggle("std", !custom);
    } else {
      title.innerHTML = msg("titleAll", measured.length);
      tag.textContent = msg("oneMarginAll");
      tag.classList.add("std");
    }
    // In "Alle Seiten gleich" the default margins are the only margins.
    ui.$("sel-inputs").hidden = !individual();
    ui.$("page-btns").hidden = !individual();
    const defaults = ui.$("defaults");
    defaults.classList.toggle("main-def", !individual());
    if (!individual()) defaults.open = true;
    ui.$("def-sum").textContent = roundAll(state.defaults);
    showSelectedValues(measured[selected - 1] ?? state.defaults);
    for (const side of SIDES) ui.def[side].value = state.defaults[side];
    ui.$("sel-reset").disabled = !custom;
    ui.$(`mode-${state.mode}`).checked = true;
    for (const key of ["tb", "lr"]) {
      ui.$(`link-${key}`).checked = state.link[key];
      for (const b of ui.host.shadowRoot.querySelectorAll(`.chain-${key}`)) b.setAttribute("aria-pressed", String(state.link[key]));
    }
    ui.$("size").value = state.size;
    ui.$("landscape").checked = state.landscape;
    ui.$("print-fixed").checked = state.printFixed;
    ui.$("paper").textContent = `${state.size} ${msg(state.landscape ? "landscapeShort" : "portrait")}`;
  }

  function setStatus(text) {
    if (ui.$) ui.$("status").textContent = text;
  }

  // ---------- consent before the first use ----------
  // The Chrome Web Store wants users to agree in the product's own interface
  // before it handles their data, even if nothing leaves the device.

  const CONSENT_HTML = `
<style>
  dialog { width: min(440px, calc(100vw - 32px)); box-sizing: border-box; border: 0; border-radius: 18px; padding: 26px 28px 22px;
    background: #fff; color: #1d1b20; font: 15px/1.5 ${SANS}; box-shadow: 0 30px 80px -20px rgba(0,0,0,.5); }
  dialog::backdrop { background: rgba(29,27,32,.45); }
  h2 { margin: 0 0 10px; font: 600 30px/1.1 ${SERIF}; }
  p { margin: 0 0 14px; }
  a { color: #c4006a; }
  div { display: flex; gap: 10px; justify-content: flex-end; margin-top: 20px; }
  button { font: 600 14px/1 ${SANS}; border: 0; border-radius: 999px; padding: 12px 20px; cursor: pointer; background: #f1eff3; color: inherit; }
  #accept { background: #e4007c; color: #fff; }
  :focus-visible { outline: 2px solid #e4007c; outline-offset: 2px; }
  @media (prefers-color-scheme: dark) {
    dialog { background: #26242a; color: #eeedf1; } a { color: #ff4aa5; } button { background: #38353e; }
  }
</style>
<dialog aria-labelledby="title">
  <h2 id="title">${msg("consentTitle")}</h2>
  <p>${msg("consentText")}</p>
  <a href="${attr(msg("privacyUrl"))}" target="_blank" rel="noopener">${msg("consentPrivacy")}</a>
  <div><button type="button" id="cancel">${msg("consentCancel")}</button><button type="button" id="accept" autofocus>${msg("consentAccept")}</button></div>
</dialog>`;

  async function hasConsent() {
    if (!hasExtensionApi || (await chrome.storage.local.get("consent")).consent) return true;
    const host = document.createElement("div");
    host.setAttribute(UI_ATTR, "consent");
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = CONSENT_HTML;
    document.documentElement.appendChild(host);
    const dialog = shadow.querySelector("dialog");
    dialog.showModal();
    const accepted = await new Promise((resolve) => {
      // isTrusted: only the user can agree, not a script of the page.
      shadow.getElementById("accept").addEventListener("click", (e) => { if (e.isTrusted) resolve(true); });
      shadow.getElementById("cancel").addEventListener("click", () => resolve(false));
      dialog.addEventListener("cancel", () => resolve(false)); // Esc
    });
    host.remove();
    if (accepted) await store({ consent: true });
    return accepted;
  }

  async function init() {
    await loadFonts();
    if (!(await hasConsent())) {
      window.__margo = false; // the next click on the icon starts over
      return;
    }
    await loadState();
    contentHtml = snapshotBody();
    styles = await collectStyles();
    removeOriginalStyles();
    buildUi();
    if (hasExtensionApi) {
      chrome.runtime.onMessage.addListener((m) => { if (m?.type === "access-granted") loadBlockedSheets(); });
      await askPermission();
    }
    await render();
  }

  init().catch((err) => {
    console.error("margo:", err);
    setStatus(msg("error", err.message));
  });
})();
