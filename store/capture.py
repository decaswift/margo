"""Screenshots of the Varimargo editor on the demo page, run in the Playwright image
by store/build.sh. Usage: capture.py <out dir>.

For each language: the editor at 1280x800 (device scale 2) in three states,
the key elements' positions in CSS px (<lang>_<state>.json) and the first
three print pages without the editor's marks (<lang>_p<n>.png)."""
import json
import os
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
W, H = 1280, 800
# Page 2 with a deeper top margin, page 3 narrower: the margins the images talk about.
STATE = {
    "size": "A4", "landscape": False, "mode": "individual", "printFixed": False,
    "defaults": {"top": 15, "right": 15, "bottom": 15, "left": 15},
    "pages": {"2": {"top": 42, "right": 15, "bottom": 15, "left": 15},
              "3": {"top": 15, "right": 28, "bottom": 20, "left": 28}},
    "link": {"tb": False, "lr": True},
}
RECTS = {"tip": '.pm-overlay[data-page="2"] .pm-tip', "selbox": "#sel-inputs", "seg": ".seg"}
RENDERED = """() => /^\\d+ (Seiten?|pages?)($|[,;])/.test(
    document.querySelector('[data-varimargo-ui=toolbar]')?.shadowRoot.getElementById('status')?.textContent ?? '')"""


def rects(page, path):
    out = {}
    for key, sel in RECTS.items():
        loc = page.locator(sel)
        if loc.count() and loc.first.is_visible():
            b = loc.first.bounding_box()
            out[key] = [round(b["x"]), round(b["y"]), round(b["width"]), round(b["height"])]
    with open(path, "w") as fh:
        json.dump(out, fh)


def scroll_to_page(page, n, y):
    page.evaluate("""([n, y]) => { const p = document.querySelectorAll('.pm-root .pagedjs_page')[n - 1];
        window.scrollTo(0, p.getBoundingClientRect().top + scrollY - y); }""", [n, y])
    time.sleep(0.5)


def shot(page, pre, name):
    page.screenshot(path=f"{pre}_{name}.png")
    rects(page, f"{pre}_{name}.json")


def capture(p, lang):
    url = f"http://localhost:8000/{lang}.html"
    loc = {"de": "de-DE", "en": "en-US"}[lang]
    env = dict(os.environ, LANGUAGE=lang, LANG=loc.replace("-", "_") + ".UTF-8")
    pre = f"{OUT}/{lang}"
    with tempfile.TemporaryDirectory() as profile:
        ctx = p.chromium.launch_persistent_context(
            profile, channel="chromium", headless=True, locale=loc, env=env, color_scheme="light",
            viewport={"width": W, "height": H}, device_scale_factor=2,
            args=["--disable-extensions-except=/ext", "--load-extension=/ext", f"--lang={loc}"])
        page = ctx.new_page()
        page.goto(url)
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
        sw.evaluate("""async ([url, state]) => { await chrome.storage.local.set({ consent: true, ['varimargo:' + url]: state });
            const [t] = await chrome.tabs.query({ url }); await startEditor(t.id); }""", [url, STATE])
        page.wait_for_function(RENDERED, timeout=60000)

        # Page 2 selected: end of page 1, start of page 2, the proof sheet.
        page.locator('.pm-overlay[data-page="2"]').click(position={"x": 400, "y": 700})
        scroll_to_page(page, 2, int(H * .45))
        page.mouse.move(5, H - 10)
        shot(page, pre, "main")

        # Dragging the top margin of page 2, the tip shows the value.
        scroll_to_page(page, 2, int(H * .375))
        h = page.locator('.pm-overlay[data-page="2"] .pm-top').bounding_box()
        x, y = h["x"] + h["width"] * 0.42, h["y"] + h["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        for i in range(1, 9):
            page.mouse.move(x, y + 18 * 96 / 25.4 * i / 8)
        time.sleep(0.3)
        shot(page, pre, "drag")
        page.keyboard.press("Escape")
        page.mouse.up()
        page.wait_for_function(RENDERED, timeout=60000)

        # Print pages: no toolbar, no margin marks, no folios.
        style = page.add_style_tag(content="[data-varimargo-ui=toolbar], .pm-overlay, .pm-pagelabel { display: none !important; }")
        for n in (1, 2, 3):
            el = page.locator(".pm-root .pagedjs_page").nth(n - 1)
            el.scroll_into_view_if_needed()
            el.screenshot(path=f"{pre}_p{n}.png")
        style.evaluate("e => e.remove()")

        # Mode "all pages alike".
        page.locator("label:has(#mode-fixed)").click()
        page.wait_for_function(RENDERED, timeout=60000)
        scroll_to_page(page, 2, int(H * .45))
        page.mouse.move(5, H - 10)
        shot(page, pre, "fixed")
        ctx.close()


os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    for lang in ("de", "en"):
        capture(p, lang)
        print("captured", lang, flush=True)
