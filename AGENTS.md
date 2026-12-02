# AGENTS.md

Margo: Chrome extension (Manifest V3) that re-paginates a web page with Paged.js and lets the user drag the print margins of every page separately. Read [README.md](README.md) first (German).

- Language: code and comments English, documentation German.
- Test every change with `tests/run.sh` (Docker; on the gang-hub `DOCKER_CONTEXT=rootless tests/run.sh`). It builds the package, loads it unpacked into Chromium (Playwright image) and must end with `all passed`. Extend `tests/test_editor.py` and `tests/site/` for new behaviour.
- `vendor/paged.min.js` is the minified Paged.js 0.4.3 build unchanged (MIT, `vendor/PAGEDJS-LICENSE.md`; global `PagedModule`). Work around its bugs in `src/editor.js` (see the patches at the top) instead of editing the vendored file, so an update stays a plain copy. Class names are minified: find handlers by what their methods do, not by name.
- Permissions stay minimal for the Chrome Web Store: `activeTab`, `scripting`, `storage`; host access only as `optional_host_permissions`, requested from `src/permission.html` on a user click. Do not add `host_permissions` or broad `web_accessible_resources` (fonts go through the service worker).
- The store package is built by `tools/package.py` from an allowlist; a new file the extension loads must match it. Tests run against the unpacked package.
- Page builders need fixes on the snapshot (`markUnsplittableWrappers` in `src/editor.js`): Paged.js cannot split flex or grid items and repeats bottom padding on every page. Reproduce such problems with a saved copy of the page (Chrome: Save page as, complete) served over http in the Playwright image, measure how full each page is, then add a minimal case to `tests/site/builder.html`.
- UI texts live in `_locales/{de,en}/messages.json` only (German and English, `default_locale` en); in `src/` use `msg(key, ...subs)` (editor) or `chrome.i18n.getMessage` (extension pages), never a literal. Add every new key to both files with the same `$n` substitutions; `tools/package.py` refuses mismatches and unused keys. Escape messages used in attributes with `attr()`.
- Margins belong to page numbers (`@page :nth(n)`), not to content; keep that model unless the user decides otherwise.
- Commits as Sören Gasch, without a `Co-Authored-By` line.
