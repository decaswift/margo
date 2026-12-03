"""Render the HTML pages of compose.py to the store's sizes. Usage: render.py <html dir> <out dir>.

Writes <out>/<lang>/screenshot-<n>.jpg (1280x800) and promo-tile.jpg (440x280):
JPEG, since the store takes no transparency and Chromium's PNG has an alpha channel."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HTML, OUT = Path(sys.argv[1]), Path(sys.argv[2])
with sync_playwright() as p:
    browser = p.chromium.launch()
    for page_file in sorted(HTML.glob("*.html")):
        lang, what = page_file.stem.split("_", 1)
        size = (440, 280) if what == "tile" else (1280, 800)
        target = OUT / lang / ("promo-tile.jpg" if what == "tile" else f"screenshot-{what}.jpg")
        target.parent.mkdir(parents=True, exist_ok=True)
        page = browser.new_page(viewport={"width": size[0], "height": size[1]}, device_scale_factor=1)
        page.goto(page_file.resolve().as_uri())
        page.evaluate("document.fonts.ready")
        page.wait_for_load_state("networkidle")
        page.screenshot(path=str(target), type="jpeg", quality=95)
        page.close()
        print(target.relative_to(OUT))
    browser.close()
