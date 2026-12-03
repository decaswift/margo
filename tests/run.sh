#!/usr/bin/env bash
# Builds the store package (tools/package.py), unpacks it and runs
# tests/test_editor.py against it in the Playwright image (Chromium with
# extension support). Needs Docker; screenshots land in tests/out/.
#
# The test copy alone gets a host permission for http://localhost/*: tests
# cannot click the toolbar icon, which is what grants activeTab in real use.
# Stylesheets "of other servers" come from 127.0.0.1, which stays foreign:
#   :8001 with CORS (must load without asking), :8002 without (must ask).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"
image="${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright/python:v1.57.0-noble}"
mkdir -p "$here/out"
python3 "$repo/tools/package.py" --dist "$here/out/dist" --unpacked "$here/out/ext" >/dev/null
python3 - "$here/out/ext/manifest.json" <<'EOF'
import json, sys
p = sys.argv[1]
m = json.load(open(p))
m["host_permissions"] = ["http://localhost/*"]
json.dump(m, open(p, "w"), indent=2)
EOF
docker run --rm --ipc=host \
  -v "$here/out/ext:/ext:ro" -v "$repo:/repo:ro" -v "$here/out:/out" \
  "$image" bash -c '
    set -e
    pip install -q --break-system-packages playwright==1.57.0 pypdf==6.1.1 >/dev/null 2>&1
    (cd /repo/tests/site && python3 -m http.server 8000 >/dev/null 2>&1 &)
    (cd /repo/tests/remote && python3 /repo/tests/cors_server.py 8001 &)
    (cd /repo/tests/blocked && python3 -m http.server 8002 >/dev/null 2>&1 &)
    sleep 1
    python3 -u /repo/tests/test_editor.py
  '
