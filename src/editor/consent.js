"use strict";
/**
 * Consent before the first use. The Chrome Web Store wants users to agree in
 * the product's own interface before it handles their data, even if nothing
 * leaves the device. Until then Varimargo reads nothing from the page.
 */
(() => {
  const { SHADOW, UI_ATTR } = varimargo.core;

  /**
   * Show the dialog and wait for the answer.
   * @returns {Promise<boolean>} true if the user agreed
   */
  async function ask() {
    const host = document.createElement("div");
    host.setAttribute(UI_ATTR, "consent");
    const shadow = host.attachShadow(/** @type {ShadowRootInit} */ (SHADOW));
    shadow.innerHTML = varimargo.look.CONSENT_HTML;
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
    return accepted;
  }

  /** True if the user has agreed, now or earlier. */
  async function given() {
    if ((await chrome.storage.local.get("consent")).consent) return true;
    const accepted = await ask();
    if (accepted) await varimargo.settings.store({ consent: true });
    return accepted;
  }

  varimargo.consent = { given };
})();
