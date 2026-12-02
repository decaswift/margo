// Service worker: starts the editor in the active tab and fetches
// cross-origin stylesheets the page itself may not read (CORS).

async function startEditor(tabId) {
  const [{ result: running }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => Boolean(window.__pageMargins),
  });
  if (running) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["vendor/paged.js", "src/editor.js"],
  });
}

chrome.action.onClicked.addListener((tab) => {
  startEditor(tab.id).catch((err) => console.error("page-margins:", err));
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "fetch-css") return false;
  fetch(msg.url, { credentials: "include" })
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((text) => sendResponse({ text }))
    .catch((err) => sendResponse({ error: String(err) }));
  return true; // answer asynchronously
});
