"use strict";
/**
 * What Varimargo draws on every page: the dashed text area with its draggable
 * lines, the value in each margin, and the page number beside the page.
 */
(() => {
  const { MM, SIDES, OPPOSITE, LABELS, msg, mmText, sameMargins } = varimargo.core;
  const { settings } = varimargo;
  const { view } = varimargo.pagination;

  /** Distance of the tip from the pointer, and from the edge of the page, in px. */
  const TIP_GAP = 14;
  const TIP_EDGE = 4;

  /** Smaller movements of the pointer are a click, not a drag. */
  const DRAG_PX = 2;

  /** Settles when no margin is being dragged. */
  let drag = Promise.resolve();
  const dragEnd = () => drag;

  const element = (className) => Object.assign(document.createElement("div"), { className });

  /** Text area and the four values, each in the middle of its margin. */
  function place(overlay, m, active = []) {
    const box = overlay.querySelector(".pm-box");
    for (const side of SIDES) box.style[side] = `${m[side] * MM}px`;
    const middleX = `calc(${m.left * MM}px + (100% - ${(m.left + m.right) * MM}px) / 2)`;
    const middleY = `calc(${m.top * MM}px + (100% - ${(m.top + m.bottom) * MM}px) / 2)`;
    const half = (side) => (m[side] * MM) / 2;
    const at = {
      top: [middleX, `${half("top")}px`],
      bottom: [middleX, `calc(100% - ${half("bottom")}px)`],
      left: [`${half("left")}px`, middleY],
      right: [`calc(100% - ${half("right")}px)`, middleY],
    };
    for (const side of SIDES) {
      const value = overlay.querySelector(`.pm-value-${side}`);
      value.textContent = mmText(m[side]);
      [value.style.left, value.style.top] = at[side];
      value.classList.toggle("pm-active", active.includes(side));
    }
  }

  /**
   * Show the tip next to the pointer. It flips to the other side near the
   * right or bottom edge, because the overlay clips.
   */
  function showTip(tip, text, x, y, page) {
    tip.textContent = text;
    tip.style.display = "block";
    const beside = (pos, size, room) => (pos + TIP_GAP + size < room - TIP_EDGE
      ? pos + TIP_GAP : Math.max(TIP_EDGE, pos - TIP_GAP - size));
    tip.style.left = `${beside(x, tip.offsetWidth, page.width)}px`;
    tip.style.top = `${beside(y, tip.offsetHeight, page.height)}px`;
  }

  /**
   * Drag one margin of page n. Coupled sides move together; Shift inverts the
   * coupling, also when pressed or released during the drag. Esc cancels.
   * @param {PointerEvent} ev
   * @param {number} n
   * @param {Side} side
   * @param {HTMLElement} overlay
   */
  function startDrag(ev, n, side, overlay) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    select(n);
    const handle = /** @type {HTMLElement} */ (ev.currentTarget);
    const tip = /** @type {HTMLElement} */ (overlay.querySelector(".pm-tip"));
    const opposite = OPPOSITE[side];
    const listening = new AbortController();
    const { signal } = listening;
    drag = new Promise((resolve) => { signal.addEventListener("abort", () => resolve()); });
    const start = settings.marginsOf(n);
    let margins = start;
    let moved = false;
    let last = { clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey };
    // The line follows the pointer from where it was taken hold of.
    const inward = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] }[side];
    const travel = (e) => (e.clientX - ev.clientX) * inward[0] + (e.clientY - ev.clientY) * inward[1];
    handle.setPointerCapture(ev.pointerId);
    overlay.classList.add("pm-dragging");

    const move = ({ clientX, clientY, shiftKey }) => {
      last = { clientX, clientY, shiftKey };
      moved ||= Math.abs(travel(last)) > DRAG_PX;
      if (!moved) return;
      const coupled = settings.linked(side) !== shiftKey;
      const page = overlay.getBoundingClientRect();
      margins = settings.withMargin(start, side, start[side] + travel(last) / MM, coupled);
      place(overlay, margins, coupled ? [side, opposite] : [side]);
      const label = coupled ? `${LABELS[side]} = ${LABELS[opposite]}` : LABELS[side];
      showTip(tip, `${label}: ${mmText(margins[side])}`, clientX - page.left, clientY - page.top, page);
      varimargo.toolbar.showValues(margins);
    };
    const finish = (commit) => {
      listening.abort();
      overlay.classList.remove("pm-dragging");
      tip.style.display = "none";
      if (commit && !sameMargins(margins, start)) {
        settings.commitMargins(n, start, margins);
      } else {
        place(overlay, start);
        varimargo.toolbar.showValues(start);
      }
    };
    const key = (e) => {
      if (e.key === "Escape" && e.type === "keydown") { e.stopPropagation(); finish(false); }
      else if (e.key === "Shift") move({ ...last, shiftKey: e.type === "keydown" });
    };
    handle.addEventListener("pointermove", move, { signal });
    handle.addEventListener("pointerup", (e) => { move(e); finish(true); }, { signal });
    handle.addEventListener("pointercancel", () => finish(false), { signal });
    window.addEventListener("keydown", key, { capture: true, signal });
    window.addEventListener("keyup", key, { capture: true, signal });
  }

  /** Page number beside the page, like a marginal note in a book. */
  function folio(n) {
    const label = element("pm-pagelabel");
    label.dataset.page = String(n);
    const own = settings.hasOwnMargins(n) ? `<em>${msg("ownMargins")}</em>` : "";
    label.innerHTML = `<b>${n}</b><small>${msg("folioPage")}</small>${own}`;
    return label;
  }

  /** A margin line to drag; a double click puts that side back to the default. */
  function marginLine(n, side, overlay) {
    const line = element(`pm-handle pm-${side}`);
    line.title = msg("handleTitle", LABELS[side]) + (settings.individual() ? msg("handleTitleDbl") : "");
    line.addEventListener("pointerdown", (ev) => startDrag(ev, n, side, overlay));
    line.addEventListener("dblclick", () => {
      if (settings.individual()) settings.setPageMargins(n, { ...settings.marginsOf(n), [side]: settings.state.defaults[side] });
    });
    return line;
  }

  /**
   * Draw the overlay of one page.
   * @param {Element} page page element of Paged.js
   * @param {number} n page number, from 1
   */
  function add(page, n) {
    const overlay = element("pm-overlay");
    overlay.dataset.page = String(n);
    overlay.classList.toggle("pm-custom", settings.hasOwnMargins(n));
    const box = element("pm-box");
    box.append(...SIDES.map((side) => marginLine(n, side, overlay)));
    overlay.append(box, ...SIDES.map((side) => element(`pm-value pm-value-${side}`)), element("pm-tip"));
    place(overlay, settings.marginsOf(n));
    overlay.addEventListener("pointerdown", () => select(n));
    page.append(folio(n), overlay);
    varimargo.skip.draw(page, n);
    markSelected();
  }

  function markSelected() {
    const marked = /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".pm-overlay, .pm-pagelabel"));
    for (const el of marked) el.classList.toggle("pm-selected", el.dataset.page === String(view.selected));
  }

  /** Select page n; the proof sheet shows its margins. */
  function select(n) {
    varimargo.toolbar.commitField(); // a value being typed belongs to the old page
    view.selected = n;
    markSelected();
    varimargo.toolbar.update();
  }

  /**
   * The page number stands left of the page if it fits there, else above it. A
   * fixed breakpoint cannot know: the room depends on window, paper size and
   * orientation. Measured in the side position, switched without a paint.
   */
  function placeFolios() {
    const { classList } = document.documentElement;
    classList.remove("pm-folio-top");
    const labels = document.querySelectorAll(".pm-root:not(.pm-rendering) .pm-pagelabel");
    classList.toggle("pm-folio-top", [...labels].some((label) => label.getBoundingClientRect().left < 4));
  }

  varimargo.overlay = { add, placeFolios, dragEnd };
})();
