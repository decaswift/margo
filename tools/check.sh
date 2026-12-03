#!/usr/bin/env bash
# Static analysis of the whole repo: ESLint and the TypeScript compiler (types
# from the JSDoc comments) for the extension, ruff and shellcheck for the
# tools. Needs Docker and the package registries, not Node or Python packages
# on the host; on the gang-hub: DOCKER_CONTEXT=rootless tools/check.sh
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"

docker run --rm -v "$repo:/repo:ro" node:24-bookworm-slim bash -c '
  set -e
  mkdir /work && cd /work
  cp /repo/tools/lint/* . && cp -r /repo/src .
  npm install --silent --no-audit --no-fund >/dev/null 2>&1
  npx eslint --max-warnings 0 src
  echo "eslint: ok"
  npx tsc -p .
  echo "types: ok"
'
docker run --rm -v "$repo:/repo:ro" python:3.13-slim bash -c '
  set -e
  pip install -q --disable-pip-version-check --root-user-action=ignore ruff==0.14.0 shellcheck-py==0.11.0.1
  cd /repo
  ruff check --no-cache --config tools/lint/ruff.toml tests tools store manual
  shellcheck tests/run.sh store/build.sh manual/build.sh tools/check.sh icons/render.sh
  echo "shellcheck: ok"
'
