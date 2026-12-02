// Embedded by the editor when stylesheets of other servers cannot be read.
// Chrome grants optional host permissions only after a click in an extension
// page, so the button lives here, in an extension frame inside the editor.
// The hash carries {origins, nonce}; the answer goes back to the editor by
// postMessage (a page could fake it, but then the editor only tries the
// fetch again and fails as before).
const { origins, nonce } = JSON.parse(decodeURIComponent(location.hash.slice(1)));
const msg = document.getElementById("msg");
const allow = document.getElementById("allow");
const msgText = (key) => chrome.i18n.getMessage(key);
document.documentElement.lang = chrome.i18n.getUILanguage();
document.title = "Margo: " + msgText("permAllow");
allow.textContent = msgText("permAllow");

allow.addEventListener("click", async () => {
  let granted = false;
  try {
    granted = await chrome.permissions.request({ origins });
  } catch (err) {
    console.error("margo:", err);
  }
  msg.textContent = msgText(granted ? "permGranted" : "permDenied");
  allow.hidden = granted;
  window.parent.postMessage({ margoPermission: nonce, granted }, "*");
});
