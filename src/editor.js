// Margo editor. background.js injects it after vendor/paged.js (global
// `Paged`). It snapshots the page, paginates the snapshot with Paged.js and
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
  const LABELS = { top: "Oben", right: "Rechts", bottom: "Unten", left: "Links" };
  const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" };
  const MIN_CONTENT_MM = 20;
  const STORE_KEY = "margo:" + location.origin + location.pathname + location.search;
  const UI_ATTR = "data-margo-ui";
  const hasExtensionApi = typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);

  const state = {
    size: "A4",
    landscape: false,
    // "individual": every page has its own margins (`pages`);
    // "fixed": all pages use `defaults`, `pages` is kept but not applied.
    mode: "individual",
    printFixed: false, // print elements with position: fixed (on every page)
    defaults: { top: 15, right: 15, bottom: 15, left: 15 },
    pages: {}, // page number -> {top, right, bottom, left} in mm
  };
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
    if (Handler.name !== "PositionFixed" || Handler.prototype.afterPageLayout.margoPatched) continue;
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

  async function fetchCss(url) {
    try {
      if (hasExtensionApi) {
        const res = await chrome.runtime.sendMessage({ type: "fetch-css", url });
        if (res?.error) throw new Error(res.error);
        return res.text;
      }
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (err) {
      console.warn("margo: stylesheet not readable", url, err);
      return null;
    }
  }

  async function readSheet(sheet, href, medias) {
    let rules = null;
    try { rules = sheet.cssRules; } catch { /* cross-origin without CORS */ }
    if (!rules) {
      const text = await fetchCss(href);
      return text == null ? [] : [{ href, text: wrapMedia(text, medias) }];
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
    return styles.map(({ href, text }) => {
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

  function saveState() {
    if (hasExtensionApi) chrome.storage.local.set({ [STORE_KEY]: state });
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

  // Margins of page n changed from `before` to `after` (drag or input).
  function commitMargins(n, before, after) {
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
      setStatus("Fehler beim Umbruch: " + err.message);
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
    setStatus("Umbruch läuft …");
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
    run.on("page", (page) => setStatus(`Umbruch läuft … Seite ${page.position + 1}`));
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
    if (anchor && pages.length) {
      const p = pages[Math.min(anchor.index, pages.length - 1)];
      window.scrollBy(0, p.getBoundingClientRect().top - anchor.offset);
    }
    updateToolbar();
    const custom = Object.keys(state.pages).length;
    setStatus(`${pages.length} Seiten` + (!custom ? "" : individual()
      ? `, ${custom} mit eigenen Rändern`
      : `; eigene Ränder von ${custom} ${custom === 1 ? "Seite" : "Seiten"} ruhen`));
    rendering = false;
    if (pending) scheduleRender();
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

    const label = document.createElement("div");
    label.className = "pm-pagelabel";
    label.innerHTML = `<b>${n}</b><small>Seite</small>` + (hasOwnMargins(n) ? `<span>eigene Ränder</span>` : "");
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
      handle.title = `${LABELS[side]}: ziehen, mit Shift symmetrisch` +
        (individual() ? "; Doppelklick setzt den Standard" : "");
      handle.addEventListener("pointerdown", (ev) => startDrag(ev, n, side, overlay, margins));
      handle.addEventListener("dblclick", () => {
        if (individual()) setPageMargins(n, { ...margins, [side]: state.defaults[side] });
      });
      box.appendChild(handle);
    }
    overlay.addEventListener("pointerdown", () => selectPage(n));
    pageEl.appendChild(overlay);
  }

  const mmText = (v) => `${v.toLocaleString("de-DE")} mm`;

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

    // With Shift held, the opposite margin follows (symmetric change).
    const update = (e) => {
      last = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey };
      const r = overlay.getBoundingClientRect();
      const raw = {
        top: e.clientY - r.top, bottom: r.bottom - e.clientY,
        left: e.clientX - r.left, right: r.right - e.clientX,
      }[side] / MM;
      const span = (side === "top" || side === "bottom" ? r.height : r.width) / MM;
      const max = e.shiftKey ? (span - MIN_CONTENT_MM) / 2 : span - start[opposite] - MIN_CONTENT_MM;
      m[side] = Math.max(0, Math.min(round(raw), Math.floor(max * 2) / 2));
      m[opposite] = e.shiftKey ? m[side] : start[opposite];
      placeMargins(overlay, m, e.shiftKey ? [side, opposite] : [side]);
      const value = mmText(m[side]);
      tip.textContent = e.shiftKey ? `${LABELS[side]} = ${LABELS[opposite]}: ${value}` : `${LABELS[side]}: ${value}`;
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
    for (const o of document.querySelectorAll(".pm-overlay")) {
      o.classList.toggle("pm-selected", o.dataset.page === String(n));
    }
    updateToolbar();
  }

  // ---------- toolbar ----------

  const ACCENT = "#e4007c"; // Margo's process magenta
  const EDITOR_CSS = `
@media screen {
  html, body {
    margin: 0 !important; padding: 0 !important; background: #3c3f44 !important;
    width: auto !important; min-width: 0 !important; max-width: none !important;
    height: auto !important; overflow: auto !important;
  }
  .pm-root { padding: calc(var(--pm-bar, 110px) + 40px) 0 64px; }
  .pm-root .pagedjs_pages { display: flex; flex-direction: column; align-items: center; gap: 44px; }
  .pm-root .pagedjs_page { background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.35), 0 8px 28px rgba(0,0,0,.35); position: relative; flex: none; }
  .pm-root.pm-rendering { position: absolute; top: 0; left: 0; right: 0; visibility: hidden; pointer-events: none; }
}
.pm-root .pagedjs_area { position: relative; }
.pm-overlay { position: absolute; inset: 0; z-index: 2147483000; overflow: hidden; cursor: pointer; }
.pm-overlay.pm-selected { cursor: default; box-shadow: inset 0 0 0 2px ${ACCENT}; }
.pm-box { position: absolute; outline: 1px dashed rgba(60,72,88,.55); pointer-events: none;
  box-shadow: 0 0 0 4000px rgba(60,72,88,.04); }
.pm-selected .pm-box { box-shadow: 0 0 0 4000px rgba(228,0,124,.05); }
.pm-custom .pm-box { outline: 1px dashed ${ACCENT}; }
.pm-handle { position: absolute; pointer-events: auto; touch-action: none; }
.pm-handle::after { content: ""; position: absolute; background: ${ACCENT}; opacity: 0; transition: opacity .12s; }
.pm-handle:hover::after, .pm-dragging .pm-handle::after { opacity: .9; }
.pm-top, .pm-bottom { left: 0; right: 0; height: 13px; cursor: ns-resize; }
.pm-top { top: -7px; } .pm-bottom { bottom: -7px; }
.pm-left, .pm-right { top: 0; bottom: 0; width: 13px; cursor: ew-resize; }
.pm-left { left: -7px; } .pm-right { right: -7px; }
.pm-top::after, .pm-bottom::after { left: 0; right: 0; top: 5px; height: 3px; border-radius: 2px; }
.pm-left::after, .pm-right::after { top: 0; bottom: 0; left: 5px; width: 3px; border-radius: 2px; }
.pm-value { position: absolute; transform: translate(-50%, -50%); pointer-events: none; white-space: nowrap;
  font: 600 10.5px/1 system-ui, -apple-system, "Segoe UI", sans-serif; font-variant-numeric: tabular-nums;
  color: #4a5566; background: rgba(255,255,255,.92); border: 1px solid rgba(60,72,88,.18);
  padding: 3px 6px; border-radius: 999px; letter-spacing: .01em; }
.pm-value-left { transform: translate(-50%, -50%) rotate(-90deg); }
.pm-value-right { transform: translate(-50%, -50%) rotate(90deg); }
.pm-custom .pm-value { color: ${ACCENT}; border-color: rgba(228,0,124,.35); }
.pm-value.pm-active { color: #fff; background: ${ACCENT}; border-color: ${ACCENT}; }
/* Page number left of the page, level with its top edge: it cannot be
   mistaken for a caption of the gap between two pages. */
.pm-pagelabel { position: absolute; top: 0; right: calc(100% + 18px); display: flex; flex-direction: column;
  align-items: flex-end; gap: 5px; pointer-events: none; text-align: right;
  font: 12px/1 system-ui, -apple-system, "Segoe UI", sans-serif; }
.pm-pagelabel b { font-size: 34px; font-weight: 700; color: #fff; line-height: .9; font-variant-numeric: tabular-nums; }
.pm-pagelabel small { font-size: 11px; font-weight: 600; color: #aeb4bc; letter-spacing: .08em; text-transform: uppercase; }
.pm-pagelabel span { margin-top: 4px; color: #fff; background: ${ACCENT}; padding: 3px 7px; border-radius: 999px; font-size: 11px; white-space: nowrap; }
@media screen and (max-width: 1000px) {
  /* no room beside the page: back above it, close to its top edge */
  .pm-root .pagedjs_pages { gap: 64px; }
  .pm-pagelabel { top: auto; right: auto; left: 0; bottom: calc(100% + 8px); flex-direction: row; align-items: baseline; gap: 6px; }
  .pm-pagelabel b { font-size: 18px; }
  .pm-pagelabel small { order: -1; }
  .pm-pagelabel span { margin-top: 0; }
}
.pm-tip { display: none; position: absolute; padding: 5px 9px; border-radius: 6px; background: #1f2328; color: #fff;
  font: 600 12px/1 system-ui, -apple-system, "Segoe UI", sans-serif; pointer-events: none; white-space: nowrap;
  box-shadow: 0 4px 14px rgba(0,0,0,.3); }
@media print { [${UI_ATTR}], .pm-overlay, .pm-pagelabel { display: none !important; } }
`;

  const LOGO = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="#e4007c" d="M6.3 2.5h8.2l5 5v12.2a1.8 1.8 0 0 1-1.8 1.8H6.3a1.8 1.8 0 0 1-1.8-1.8V4.3a1.8 1.8 0 0 1 1.8-1.8z"/>
    <path fill="#fff" stroke="#8d004d" stroke-width=".9" stroke-linejoin="round" d="M14.5 2.5v3.2a1.8 1.8 0 0 0 1.8 1.8h3.2z"/>
    <path fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" d="M7.7 17.2V10.8M7.7 12.95a2.15 2.15 0 0 1 4.3 0V17.2M12 12.95a2.15 2.15 0 0 1 4.3 0V17.2"/></svg>`;

  const TOOLBAR_HTML = `
<style>
  :host { all: initial; }
  [hidden] { display: none !important; }
  .bar {
    --accent: #e4007c; --accent-ink: #ffffff; --bg: #ffffff; --bg2: #f4f5f7; --fg: #1f2328; --muted: #646d78;
    --line: #dfe2e6; --field: #ffffff; --chip: #fde7f2; --chip-fg: #b0005f;
    position: fixed; top: 0; left: 0; right: 0; z-index: 2147483647; color: var(--fg); background: var(--bg);
    font: 13px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    box-shadow: 0 1px 0 var(--line), 0 6px 20px rgba(0,0,0,.18);
  }
  @media (prefers-color-scheme: dark) {
    .bar { --bg: #202326; --bg2: #2a2e33; --fg: #e8eaed; --muted: #9aa3ad; --line: #3a3f45; --field: #17191c;
      --chip: #4a1030; --chip-fg: #ff8cc6; }
  }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 9px 16px; }
  .row.sub { background: var(--bg2); border-top: 1px solid var(--line); padding-block: 7px; font-size: 12px; }
  .brand { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; font-size: 15px; letter-spacing: .01em; padding-right: 6px; }
  .sep { width: 1px; align-self: stretch; background: var(--line); }
  .seg { display: inline-flex; padding: 2px; border-radius: 9px; background: var(--bg2); border: 1px solid var(--line); }
  .seg input { position: absolute; opacity: 0; pointer-events: none; }
  .seg label { padding: 5px 12px; border-radius: 7px; cursor: pointer; color: var(--muted); font-weight: 600; }
  .seg input:checked + span { color: var(--fg); }
  .seg label:has(input:checked) { background: var(--bg); color: var(--fg); box-shadow: 0 1px 2px rgba(0,0,0,.15); }
  .seg input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 4px; }
  .grp { display: inline-flex; align-items: center; gap: 6px; }
  .page-chip { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; white-space: nowrap; }
  .page-chip.custom::after { content: "eigene Ränder"; font-size: 11px; font-weight: 600; color: var(--chip-fg); background: var(--chip); padding: 2px 7px; border-radius: 999px; }
  .lbl { color: var(--muted); font-weight: 600; font-size: 12px; white-space: nowrap; }
  .fields { display: inline-flex; align-items: center; gap: 4px; }
  .field { display: inline-flex; align-items: center; border: 1px solid var(--line); border-radius: 7px; background: var(--field); height: 28px; overflow: hidden; }
  .field:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(228,0,124,.18); }
  .field .glyph { width: 22px; text-align: center; color: var(--muted); font-size: 12px; }
  .field input { width: 3.2em; border: 0; background: transparent; color: var(--fg); font: inherit; font-variant-numeric: tabular-nums; text-align: right; padding: 0 6px 0 0; height: 100%; -moz-appearance: textfield; }
  .field input:focus { outline: none; }
  .field input::-webkit-outer-spin-button, .field input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .unit { color: var(--muted); font-size: 12px; }
  .sub .field { height: 24px; }
  button, select { font: inherit; color: var(--fg); background: var(--bg); border: 1px solid var(--line); border-radius: 7px; height: 28px; padding: 0 11px; cursor: pointer; }
  .sub button, .sub select { height: 24px; }
  button:hover:not(:disabled), select:hover { border-color: #b9bec5; }
  button:disabled { opacity: .45; cursor: default; }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  button.ghost { border-color: transparent; background: transparent; color: var(--muted); }
  button.ghost:hover:not(:disabled) { background: var(--bg2); border-color: transparent; color: var(--fg); }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; padding: 0 16px; }
  button.primary:hover { filter: brightness(1.06); border-color: var(--accent); }
  .switch { display: inline-flex; align-items: center; gap: 7px; cursor: pointer; white-space: nowrap; }
  .switch input { appearance: none; -webkit-appearance: none; width: 28px; height: 16px; border-radius: 999px; background: var(--line); position: relative; margin: 0; cursor: pointer; transition: background .15s; }
  .switch input::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: left .15s; }
  .switch input:checked { background: var(--accent); }
  .switch input:checked::after { left: 14px; }
  .switch input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .end { margin-left: auto; display: inline-flex; align-items: center; gap: 10px; }
  .status { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .hint { color: var(--muted); white-space: nowrap; cursor: help; }
  kbd { font: 600 11px/1 system-ui, sans-serif; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 1px 4px; background: var(--bg); color: var(--fg); }
</style>
<div class="bar">
  <div class="row">
    <span class="brand">${LOGO}Margo</span>
    <span class="seg" role="radiogroup" aria-label="Modus" title="Fixed: ein Rand für alle Seiten, wie Chromes Druckdialog. Individual: jede Seite einzeln; die Einzelwerte bleiben beim Wechsel zu Fixed erhalten.">
      <label><input type="radio" name="mode" value="fixed" id="mode-fixed"><span>Fixed</span></label>
      <label><input type="radio" name="mode" value="individual" id="mode-individual"><span>Individual</span></label>
    </span>
    <span class="sep"></span>
    <span class="page-chip" id="sel-title"></span>
    <span class="fields" id="sel-inputs"></span>
    <button class="ghost" id="sel-reset" title="Eigene Ränder dieser Seite entfernen">Standard</button>
    <button class="ghost" id="sel-follow" title="Ränder dieser Seite für alle folgenden übernehmen">Ab hier für alle</button>
    <span class="end">
      <button class="primary" id="print">Drucken …</button>
      <button class="ghost" id="close" title="Margo schließen und die Seite neu laden">Schließen</button>
    </span>
  </div>
  <div class="row sub">
    <span class="lbl">Alle Seiten</span>
    <span class="fields" id="def-inputs"></span>
    <span class="sep"></span>
    <select id="size" title="Papierformat"></select>
    <label class="switch"><input type="checkbox" id="landscape">Quer</label>
    <label class="switch" title="Elemente mit position: fixed, z. B. Cookie-, Chat- oder Barrierefreiheits-Knöpfe, auf jeder Seite mitdrucken"><input type="checkbox" id="print-fixed">Fixierte Elemente</label>
    <button class="ghost" id="all-reset">Eigene Ränder löschen</button>
    <span class="end">
      <span class="hint" title="Gestrichelte Linien auf der Seite ziehen. Shift beim Ziehen: gegenüberliegender Rand gleich. Esc bricht ab, Doppelklick auf eine Linie setzt den Standard. Im Druckdialog: Ränder „Standard“, Skalierung 100 %."><kbd>Shift</kbd> symmetrisch · <kbd>Esc</kbd> abbrechen</span>
      <span class="sep"></span>
      <span class="status" id="status"></span>
    </span>
  </div>
</div>`;

  const GLYPHS = { top: "↑", right: "→", bottom: "↓", left: "←" };

  function numberInputs(container, prefix, onChange) {
    const inputs = {};
    for (const side of SIDES) {
      const label = document.createElement("label");
      label.className = "field";
      label.title = LABELS[side];
      const glyph = document.createElement("span");
      glyph.className = "glyph";
      glyph.textContent = GLYPHS[side];
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.step = "0.5";
      input.id = `${prefix}-${side}`;
      input.setAttribute("aria-label", `${LABELS[side]} in mm`);
      input.addEventListener("change", () => onChange(side, input));
      label.append(glyph, input);
      container.appendChild(label);
      inputs[side] = input;
    }
    const unit = document.createElement("span");
    unit.className = "unit";
    unit.textContent = "mm";
    container.appendChild(unit);
    return inputs;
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

    ui.sel = numberInputs($("sel-inputs"), "sel", (side, input) => {
      const v = Number(input.value);
      const m = { ...(measured[selected - 1] ?? state.defaults) };
      if (!Number.isFinite(v) || v < 0) { input.value = m[side]; return; }
      commitMargins(selected, m, { ...m, [side]: round(v) });
    });
    ui.def = numberInputs($("def-inputs"), "def", (side, input) => {
      const v = Number(input.value);
      if (!Number.isFinite(v) || v < 0) { input.value = state.defaults[side]; return; }
      state.defaults = { ...state.defaults, [side]: round(v) };
      saveState();
      scheduleRender();
    });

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
    for (const mode of ["fixed", "individual"]) {
      $(`mode-${mode}`).addEventListener("change", () => {
        state.mode = mode;
        saveState();
        scheduleRender();
      });
    }
    $("print").addEventListener("click", () => window.print());
    $("close").addEventListener("click", () => location.reload());

    const bar = ui.bar = shadow.querySelector(".bar");
    new ResizeObserver(() => {
      document.documentElement.style.setProperty("--pm-bar", bar.offsetHeight + "px");
    }).observe(bar);
  }

  function showSelectedValues(m) {
    for (const side of SIDES) ui.sel[side].value = m[side];
  }

  function updateToolbar() {
    const custom = hasOwnMargins(selected);
    const title = ui.$("sel-title");
    title.textContent = `Seite ${selected} von ${measured.length}`;
    title.classList.toggle("custom", custom);
    showSelectedValues(measured[selected - 1] ?? state.defaults);
    ui.$("sel-reset").disabled = !custom;
    // In Fixed mode the second row ("Alle Seiten") is the only place for values.
    for (const id of ["sel-title", "sel-inputs", "sel-reset", "sel-follow"]) ui.$(id).hidden = !individual();
    ui.$(`mode-${state.mode}`).checked = true;
    for (const side of SIDES) ui.def[side].value = state.defaults[side];
    ui.$("size").value = state.size;
    ui.$("landscape").checked = state.landscape;
    ui.$("print-fixed").checked = state.printFixed;
  }

  function setStatus(text) {
    if (ui.$) ui.$("status").textContent = text;
  }

  async function init() {
    await loadState();
    contentHtml = snapshotBody();
    styles = await collectStyles();
    removeOriginalStyles();
    buildUi();
    await render();
  }

  init().catch((err) => {
    console.error("margo:", err);
    setStatus("Fehler: " + err.message);
  });
})();
