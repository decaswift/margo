#!/usr/bin/env bash
# Builds the Chrome Web Store images in store/images/<lang>/ from real
# screenshots of the packaged extension on a demo page (store/site.py).
# Needs Docker; on the gang-hub: DOCKER_CONTEXT=rootless store/build.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"
image="${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright/python:v1.57.0-noble}"
out="$here/out"
rm -rf "$out"
mkdir -p "$out"
python3 "$here/site.py" "$out/site"
python3 "$repo/tools/package.py" --dist "$out/dist" --test-build "$out/ext" >/dev/null
docker run --rm --ipc=host \
  -v "$out/ext:/ext:ro" -v "$repo:/repo:ro" -v "$out:/out" \
  "$image" bash -c '
    set -e
    pip install -q --break-system-packages playwright==1.57.0 >/dev/null 2>&1
    (cd /out/site && python3 -m http.server 8000 >/dev/null 2>&1 &)
    sleep 1
    python3 /repo/store/capture.py /out/raw
    python3 /repo/store/compose.py /out/raw /out/html
    python3 /repo/store/render.py /out/html /out/images
  '
rm -rf "$here/images"
cp -r "$out/images" "$here/images"
echo "store images in $here/images"
