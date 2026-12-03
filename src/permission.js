// Embedded by the editor when stylesheets of other servers cannot be read.
// Chrome grants optional host permissions only after a click in an extension
// page, so the button lives here, in an extension frame inside the editor.
// A web page can embed this frame too. It therefore takes nothing from its
// address or from the page: the service worker knows the servers for this tab
// and tells the editor about the answer.
const msg = document.getElementById("msg");
const allow = /** @type {HTMLButtonElement} */ (document.getElementById("allow"));
const msgText = (key) => chrome.i18n.getMessage(key);
document.documentElement.lang = chrome.i18n.getUILanguage();
document.title = "Varimargo: " + msgText("permAllow");
allow.textContent = msgText("permAllow");

// Asked before the click: Chrome wants the request right after it.
const offered = chrome.runtime.sendMessage({ type: "offered-access" }).then(({ origins }) => {
  allow.disabled = !origins?.length;
  return origins;
});

allow.addEventListener("click", async () => {
  let granted = false;
  try {
    granted = await chrome.permissions.request({ origins: await offered });
  } catch (err) {
    console.error("varimargo:", err);
  }
  msg.textContent = msgText(granted ? "permGranted" : "permDenied");
  allow.hidden = granted;
  if (granted) await chrome.runtime.sendMessage({ type: "access-granted" });
});
