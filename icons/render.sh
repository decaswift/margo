#!/usr/bin/env bash
# Renders icons/varimargo.svg to icon-32/48/128.png and icons/varimargo-16.svg (a
# heavier cut for the smallest size) to icon-16.png with Chromium in the
# Playwright image (transparent background). Needs Docker; on the gang-hub
# DOCKER_CONTEXT=rootless icons/render.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
image="${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright/python:v1.57.0-noble}"
docker run --rm --ipc=host -v "$here:/icons" "$image" bash -c '
  pip install -q --break-system-packages playwright==1.57.0 >/dev/null 2>&1
  python3 - <<EOF
from playwright.sync_api import sync_playwright
import os
svg = open("/icons/varimargo.svg").read()
small = open("/icons/varimargo-16.svg").read() if os.path.exists("/icons/varimargo-16.svg") else svg
with sync_playwright() as p:
    b = p.chromium.launch()
    for size in (16, 32, 48, 128):
        pg = b.new_page(viewport={"width": size, "height": size})
        pg.set_content("<style>html,body{margin:0;background:transparent}svg{display:block;width:%dpx;height:%dpx}</style>%s" % (size, size, small if size == 16 else svg))
        pg.screenshot(path="/icons/icon-%d.png" % size, omit_background=True)
        pg.close()
print("rendered")
EOF'
