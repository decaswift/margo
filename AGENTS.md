# AGENTS.md

Margo: Chrome extension (Manifest V3) that re-paginates a web page with Paged.js and lets the user drag the print margins of every page separately. Read [README.md](README.md) first (German).

- Language: code and comments English, documentation German.
- Test every change with `tests/run.sh` (Docker; on the gang-hub `DOCKER_CONTEXT=rootless tests/run.sh`). It loads the unpacked extension into Chromium (Playwright image) and must end with `all passed`. Extend `tests/test_editor.py` and `tests/site/` for new behaviour.
- `vendor/paged.js` is Paged.js 0.4.3 unchanged (MIT, `vendor/PAGEDJS-LICENSE.md`). Work around its bugs in `src/editor.js` (see the patches at the top) instead of editing the vendored file, so an update stays a plain copy.
- Page builders need fixes on the snapshot (`markUnsplittableWrappers` in `src/editor.js`): Paged.js cannot split flex or grid items and repeats bottom padding on every page. Reproduce such problems with a saved copy of the page (Chrome: Save page as, complete) served over http in the Playwright image, measure how full each page is, then add a minimal case to `tests/site/builder.html`.
- Margins belong to page numbers (`@page :nth(n)`), not to content; keep that model unless the user decides otherwise.
- Commits as Sören Gasch, without a `Co-Authored-By` line.
