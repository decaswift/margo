"use strict";
/**
 * The editor's namespace, constants and small helpers.
 *
 * The editor consists of classic scripts, not ES modules: a content script
 * could import modules only if they were web accessible, and then any page
 * could detect Varimargo by them. Every file adds one object to `varimargo`, which
 * lives in the extension's isolated world and is invisible to the page. The
 * order is in background.js (EDITOR_FILES); core.js comes first, main.js last.
 *
 * @typedef {"top"|"right"|"bottom"|"left"} Side
 * @typedef {{top: number, right: number, bottom: number, left: number}} Margins in mm
 */
globalThis.varimargo = {};
(() => {
  /** CSS pixels per millimetre (96 px are one inch). */
  const MM = 96 / 25.4;

  /** Paper sizes in mm, portrait: [width, height]. */
  const SIZES = {
    A4: [210, 297], A5: [148, 210], A3: [297, 420],
    Letter: [215.9, 279.4], Legal: [215.9, 355.6],
  };

  /** @type {Side[]} */
  const SIDES = ["top", "right", "bottom", "left"];
  /** @type {Record<Side, Side>} */
  const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" };

  /** Margins always leave at least this much room for text, in both directions. */
  const MIN_CONTENT_MM = 20;

  /**
   * Closed: scripts of the page cannot reach Varimargo's controls, and so cannot
   * trick the user into pressing them. Test builds use "open" (package.py).
   */
  const SHADOW = { mode: "closed" };

  /** Marks every element Varimargo itself adds to the document. */
  const UI_ATTR = "data-varimargo-ui";

  /**
   * Text of the interface in Chrome's language (_locales/<lang>/messages.json,
   * English unless a translation exists). A missing text shows its key.
   * @param {string} key
   * @param {...(string|number)} subs replace $1, $2, ... in the text
   */
  const msg = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

  /** Escape a text for use inside a double-quoted HTML attribute. */
  const attr = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  const LABELS = { top: msg("sideTop"), right: msg("sideRight"), bottom: msg("sideBottom"), left: msg("sideLeft") };

  const LANG = chrome.i18n.getUILanguage();
  /** A number the way Chrome's language writes it: 17,5 or 17.5. */
  const number = (value) => value.toLocaleString(LANG);
  const mmText = (value) => `${number(value)} mm`;

  /** Margins move in steps of half a millimetre. */
  const round = (mm) => Math.round(mm * 2) / 2;

  /** @param {Margins} a @param {Margins} b */
  const sameMargins = (a, b) => SIDES.every((side) => a[side] === b[side]);

  varimargo.core = { MM, SIZES, SIDES, OPPOSITE, MIN_CONTENT_MM, SHADOW, UI_ATTR, LABELS, msg, attr, number, mmText, round, sameMargins };
})();
