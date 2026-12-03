#!/usr/bin/env bash
# Builds the manual from manual/<lang>/README.md: pictures from the packaged
# extension (manual/images/) and the PDFs in docs/ (served by GitHub Pages).
# Needs Docker; on the gang-hub: DOCKER_CONTEXT=rootless manual/build.sh
#   manual/build.sh --text   only the PDFs, keep the pictures
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"
playwright="${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright/python:v1.57.0-noble}"
out="$here/out"
rm -rf "$out"
mkdir -p "$out"

if [ "${1:-}" != "--text" ]; then
  python3 "$repo/store/site.py" "$out/site"
  python3 "$repo/tools/package.py" --dist "$out/dist" --test-build "$out/ext" >/dev/null
  docker run --rm --ipc=host -v "$out:/out" -v "$out/ext:/ext:ro" -v "$repo:/repo:ro" "$playwright" bash -c '
    set -e
    pip install -q --break-system-packages playwright==1.57.0 >/dev/null 2>&1
    (cd /out/site && python3 -m http.server 8000 >/dev/null 2>&1 &)
    (cd /repo/tests/blocked && python3 -m http.server 8002 >/dev/null 2>&1 &)
    sleep 1
    python3 /repo/manual/capture.py /out/images
  '
  rm -rf "$here/images"
  cp -r "$out/images" "$here/images"
fi

version="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$repo/manifest.json")"
docker build -q -t varimargo-manual "$here" >/dev/null
docker run --rm -v "$out:/out" -v "$repo:/repo:ro" varimargo-manual bash -c '
  set -e
  mkdir /fonts
  python3 /repo/manual/fonts.py /repo/fonts/ibmplexsans-normal-latin.woff2 /fonts
  python3 /repo/manual/pdf.py /repo/manual de "$0" /out/varimargo-manual.de.pdf
  python3 /repo/manual/pdf.py /repo/manual en "$0" /out/varimargo-manual.pdf
' "$version"
cp "$out"/varimargo-*.pdf "$repo/docs/"
echo "manual $version in docs/varimargo-manual.de.pdf and docs/varimargo-manual.pdf"
