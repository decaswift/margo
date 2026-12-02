#!/usr/bin/env bash
# Runs tests/test_editor.py in the Playwright image (Chromium with extension
# support). Needs Docker; screenshots land in tests/out/.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"
image="${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright/python:v1.57.0-noble}"
mkdir -p "$here/out"
docker run --rm --ipc=host \
  -v "$repo:/ext:ro" -v "$here/out:/out" \
  "$image" bash -c '
    set -e
    pip install -q --break-system-packages playwright==1.57.0 pypdf==6.1.1 >/dev/null 2>&1
    (cd /ext/tests/site && python3 -m http.server 8000 >/dev/null 2>&1 &)
    (cd /ext/tests/remote && python3 -m http.server 8001 >/dev/null 2>&1 &)
    sleep 1
    python3 /ext/tests/test_editor.py
  '
