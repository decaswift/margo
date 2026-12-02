// Service worker: starts the editor in the active tab (activeTab: the click
// on the toolbar icon grants access to that tab), fetches stylesheets of
// other servers the page itself may not read, and hands the editor its fonts.

async function startEditor(tabId) {
  const [{ result: running }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => Boolean(window.__margo),
  });
  if (running) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["vendor/paged.min.js", "src/editor.js"],
  });
}

chrome.action.onClicked.addListener((tab) => {
  startEditor(tab.id).catch((err) => console.error("margo:", err));
});

// The editor's fonts, read here and handed over as base64: the content
// script could fetch them only if they were web accessible, and then every
// web page could fetch them too and so detect Margo.
const FONT_FILE = /^fonts\/[a-z0-9-]+\.woff2$/;
async function fontData(file) {
  if (!FONT_FILE.test(file)) throw new Error("not a font: " + file);
  const bytes = new Uint8Array(await (await fetch(chrome.runtime.getURL(file))).arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (msg?.type === "font") {
    fontData(msg.file).then((data) => sendResponse({ data }), (err) => sendResponse({ error: String(err) }));
    return true;
  }
  if (msg?.type !== "fetch-css") return false;
  // Without a host permission this is a CORS request and succeeds only where
  // the server allows it; with the user's permission for that server, always.
  fetch(msg.url, { credentials: "omit" })
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((text) => sendResponse({ text }))
    .catch((err) => sendResponse({ error: String(err) }));
  return true; // answer asynchronously
});
