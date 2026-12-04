"""Pictures for the manual: real screenshots of the packaged extension on the
demo page (store/site.py), run in the Playwright image by manual/build.sh.
Usage: capture.py <out dir> (writes <out dir>/<lang>/*.jpg)."""
import os
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1])
STATE = {
    "mode": "individual",
    "pages": {"2": {"top": 42, "right": 15, "bottom": 15, "left": 15}},
    "link": {"tb": False, "lr": True},
}
# A server for the notice "allow access". The browser resolves the name to the
# local test server, which sends no CORS header.
CDN = "http://cdn.example.com/blocked.css"
RENDERED = """() => /^\\d+ (Seiten?|pages?)($|[,;])/.test(
    document.querySelector('[data-varimargo-ui=toolbar]')?.shadowRoot.getElementById('status')?.textContent ?? '')"""


def start(ctx, page, url):
    page.goto(url)
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    worker.evaluate("""async ([url, state]) => { await chrome.storage.local.set({ consent: true, ['varimargo:' + url]: state });
        const [tab] = await chrome.tabs.query({ url }); await startEditor(tab.id); }""", [url, STATE])
    page.wait_for_function(RENDERED, timeout=60000)


def scroll_to_page(page, n, y):
    page.evaluate("""([n, y]) => { const p = document.querySelectorAll('.pm-root .pagedjs_page')[n - 1];
        window.scrollTo(0, p.getBoundingClientRect().top + scrollY - y); }""", [n, y])
    page.wait_for_timeout(400)


def capture(p, lang):
    url = f"http://localhost:8000/{lang}.html"
    locale = {"de": "de-DE", "en": "en-US"}[lang]
    env = dict(os.environ, LANGUAGE=lang, LANG=locale.replace("-", "_") + ".UTF-8")
    out = OUT / lang
    out.mkdir(parents=True, exist_ok=True)

    def shot(name, **where):
        page.mouse.move(5, 700)
        page.screenshot(path=out / f"{name}.jpg", type="jpeg", quality=86, **where)

    with tempfile.TemporaryDirectory() as profile:
        ctx = p.chromium.launch_persistent_context(
            profile, channel="chromium", headless=True, locale=locale, env=env, color_scheme="light",
            viewport={"width": 1440, "height": 770}, device_scale_factor=2,
            args=["--disable-extensions-except=/ext", "--load-extension=/ext", f"--lang={locale}",
                  "--host-resolver-rules=MAP cdn.example.com:80 127.0.0.1:8002"])
        page = ctx.new_page()
        start(ctx, page, url)
        page.locator('.pm-overlay[data-page="2"]').click(position={"x": 400, "y": 700})
        scroll_to_page(page, 2, 330)
        shot("overview")

        # Dragging: the region around the line, with the tip.
        scroll_to_page(page, 2, 160)
        line = page.locator('.pm-overlay[data-page="2"] .pm-top').bounding_box()
        x, y = line["x"] + line["width"] * .42, line["y"] + line["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x, y + 40, steps=8)
        page.wait_for_timeout(300)
        sheet = page.locator('.pm-overlay[data-page="2"]').bounding_box()
        page.screenshot(path=out / "drag.jpg", type="jpeg", quality=86,
                        clip={"x": sheet["x"] - 20, "y": sheet["y"] - 20, "width": sheet["width"] + 40, "height": 440})
        page.keyboard.press("Escape")
        page.mouse.up()

        # A page left out, between its neighbours. The mouse rests on nothing.
        page.locator('.pm-pagelabel[data-page="2"] .pm-skip button').click()
        page.wait_for_timeout(500)
        scroll_to_page(page, 2, 210)
        strip = page.locator(".pm-strip").bounding_box()
        shot("skip", clip={"x": strip["x"] - 110, "y": strip["y"] - 30, "width": strip["width"] + 130, "height": 300})
        page.locator(".pm-strip button").click()
        page.wait_for_timeout(500)

        # The proof sheet in full length, with the page's canvas around it.
        page.set_viewport_size({"width": 1440, "height": 1300})
        page.wait_for_timeout(300)
        card = page.locator("#card").bounding_box()
        end = page.locator("label:has(#link-lr)").bounding_box()["y"]  # cut at the line between two rows
        shot("sheet", clip={"x": card["x"] - 16, "y": card["y"] - 14, "width": card["width"] + 32, "height": end - card["y"] + 14})

        # The notice for stylesheets of another server.
        page.goto(url)
        page.evaluate("""(href) => new Promise((done) => { const l = document.createElement('link'); l.rel = 'stylesheet';
            l.href = href; l.onload = l.onerror = done; document.head.append(l); })""", CDN)
        ctx.service_workers[0].evaluate("async (url) => { const [tab] = await chrome.tabs.query({ url }); await startEditor(tab.id); }", url)
        page.wait_for_function(RENDERED, timeout=60000)
        page.frame_locator("#perm-frame").locator("#allow:enabled").wait_for(timeout=10000)
        page.wait_for_timeout(800)  # the frame paints later than the page
        card = page.locator("#card").bounding_box()
        notice = page.locator("#perm").bounding_box()
        shot("access", clip={"x": card["x"] - 16, "y": card["y"] - 14, "width": card["width"] + 32,
                             "height": notice["y"] + notice["height"] - card["y"] + 34})
        ctx.close()


with sync_playwright() as playwright:
    for language in ("de", "en"):
        capture(playwright, language)
        print("captured", language, flush=True)
