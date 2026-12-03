"use strict";
/**
 * Varimargo's typefaces: EB Garamond (brand, page numbers, values) and IBM Plex
 * Sans (controls), shipped with the extension (SIL OFL, fonts/).
 *
 * The service worker reads the files and passes their bytes on. They are not
 * web accessible, so pages cannot detect Varimargo by them, and a page's
 * Content-Security-Policy for fonts cannot block a FontFace made from bytes.
 * The family names are Varimargo's own and cannot clash with the page's fonts.
 */
(() => {
  const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
  const LATIN_EXT = "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";
  const FONT_FACES = [
    ["Varimargo Garamond", "fonts/ebgaramond-normal-latin.woff2", "normal", "400 800", LATIN],
    ["Varimargo Garamond", "fonts/ebgaramond-normal-latin-ext.woff2", "normal", "400 800", LATIN_EXT],
    ["Varimargo Garamond", "fonts/ebgaramond-italic-latin.woff2", "italic", "400 800", LATIN],
    ["Varimargo Garamond", "fonts/ebgaramond-italic-latin-ext.woff2", "italic", "400 800", LATIN_EXT],
    ["Varimargo Plex", "fonts/ibmplexsans-normal-latin.woff2", "normal", "400 600", LATIN],
    ["Varimargo Plex", "fonts/ibmplexsans-normal-latin-ext.woff2", "normal", "400 600", LATIN_EXT],
  ];
  const SERIF = `"Varimargo Garamond", "EB Garamond", Garamond, Georgia, serif`;
  const SANS = `"Varimargo Plex", "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif`;


  /** The editor starts after this time even if fonts are still missing. */
  const TIMEOUT_MS = 1500;

  /**
   * Load one face and add it to the document. A missing font is no reason to
   * stop: the fallbacks in SERIF and SANS take over.
   * @param {string[]} face entry of FONT_FACES
   */
  async function loadFace([family, file, style, weight, unicodeRange]) {
    try {
      const res = await chrome.runtime.sendMessage({ type: "font", file });
      if (res.error) throw new Error(res.error);
      const bytes = Uint8Array.from(atob(res.data), (c) => c.charCodeAt(0)).buffer;
      const font = new FontFace(family, bytes, { style, weight, unicodeRange });
      document.fonts.add(await font.load());
    } catch (err) {
      console.warn("varimargo: font not loaded", file, err);
    }
  }

  /** Load all faces, but never wait longer than TIMEOUT_MS. */
  async function load() {
    const timeout = new Promise((resolve) => { setTimeout(resolve, TIMEOUT_MS); });
    await Promise.race([Promise.all(FONT_FACES.map(loadFace)), timeout]);
  }

  varimargo.fonts = { SERIF, SANS, load };
})();
