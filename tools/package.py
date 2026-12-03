#!/usr/bin/env python3
"""Build the Chrome Web Store package: dist/varimargo-<version>.zip.

Only what the extension needs goes in (allowlist below); every file the
manifest or the service worker names must exist, and nothing outside the
allowlist may slip in. Standard library only.

  tools/package.py                      build from manifest.json's version
  tools/package.py --set-version 0.2.0  write the version to manifest.json first
  tools/package.py --unpacked DIR       also extract the package to DIR
  tools/package.py --test-build DIR     the same, prepared for automated browsers:
                                        may run on localhost without a click on the
                                        icon, and its shadow roots are open
"""
import argparse
import fnmatch
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INCLUDE = [
    "manifest.json",
    "LICENSE",
    "_locales/*/messages.json",
    "src/*.js",
    "src/*.html",
    "vendor/paged.min.js",
    "vendor/PAGEDJS-LICENSE.md",
    "fonts/*.woff2",
    "fonts/OFL-*.txt",
    "icons/icon-*.png",
]
VERSION = re.compile(r"^\d+(\.\d+){0,3}$")


def files():
    out = []
    for path in sorted(p for p in ROOT.rglob("*") if p.is_file() and ".git" not in p.parts):
        rel = path.relative_to(ROOT).as_posix()
        if any(fnmatch.fnmatchcase(rel, pat) for pat in INCLUDE):
            out.append(rel)
    return out


def referenced(manifest):
    """Paths the manifest and the service worker load."""
    refs = set(manifest.get("icons", {}).values())
    refs |= set(manifest.get("action", {}).get("default_icon", {}).values())
    refs.add(manifest["background"]["service_worker"])
    if manifest.get("default_locale"):
        refs.add(f"_locales/{manifest['default_locale']}/messages.json")
    for war in manifest.get("web_accessible_resources", []):
        refs |= {r for r in war["resources"] if "*" not in r}
    background = (ROOT / manifest["background"]["service_worker"]).read_text()
    refs |= set(re.findall(r'"((?:src|vendor)/[^"]+)"', background))
    return refs


def check_messages(manifest):
    """Every locale has the same keys with the same $n substitutions, every
    key the code or the manifest names exists, and no key is unused."""
    default = manifest.get("default_locale")
    locales = {p.parent.name: json.loads(p.read_text(encoding="utf-8"))
               for p in sorted((ROOT / "_locales").glob("*/messages.json"))}
    if default not in locales:
        return [f"default_locale {default!r} has no _locales/{default}/messages.json"]
    errors = []
    base = locales[default]
    subs = lambda m: sorted(set(re.findall(r"\$(\d)", m["message"])))
    for lang, msgs in locales.items():
        if set(msgs) != set(base):
            errors.append(f"{lang}: keys differ from {default}: {sorted(set(msgs) ^ set(base))}")
        for key in set(msgs) & set(base):
            if subs(msgs[key]) != subs(base[key]):
                errors.append(f"{lang}: {key} uses {subs(msgs[key])}, {default} {subs(base[key])}")
    code = "\n".join(p.read_text(encoding="utf-8") for p in sorted((ROOT / "src").rglob("*.js")))
    named = set(re.findall(r"__MSG_(\w+)__", json.dumps(manifest)))
    named |= set(re.findall(r"\bmsg(?:Text)?\(\s*\"(\w+)\"", code))
    errors += [f"message {k!r} used but missing" for k in sorted(named - set(base))]
    literals = set(re.findall(r'"(\w+)"', code)) | named
    errors += [f"message {k!r} never used" for k in sorted(set(base) - literals)]
    return errors


def prepare_for_tests(ext):
    path = ext / "manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8"))
    manifest["host_permissions"] = ["http://localhost/*"]
    path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    path = ext / "src/editor/core.js"
    code = path.read_text(encoding="utf-8")
    if code.count('mode: "closed"') != 1:
        sys.exit("shadow roots are not closed in src/editor/core.js")
    path.write_text(code.replace('mode: "closed"', 'mode: "open"'), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--set-version")
    ap.add_argument("--unpacked")
    ap.add_argument("--test-build")
    ap.add_argument("--dist", default=str(ROOT / "dist"))
    args = ap.parse_args()

    manifest_path = ROOT / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    if args.set_version:
        if not VERSION.match(args.set_version):
            sys.exit(f"version must be 1 to 4 numbers separated by dots: {args.set_version}")
        manifest["version"] = args.set_version
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    version = manifest["version"]

    problems = check_messages(manifest)
    if problems:
        sys.exit("messages: " + "; ".join(problems))

    included = files()
    missing = sorted(r for r in referenced(manifest) if r not in included)
    if missing:
        sys.exit(f"referenced but not packaged: {missing}")

    dist = Path(args.dist)
    dist.mkdir(parents=True, exist_ok=True)
    target = dist / f"varimargo-{version}.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in included:
            zf.write(ROOT / rel, rel)
    size = target.stat().st_size
    print(f"{target} ({len(included)} files, {size / 1024:.0f} KB)")

    if args.unpacked or args.test_build:
        out = Path(args.unpacked or args.test_build)
        if out.exists():
            shutil.rmtree(out)
        with zipfile.ZipFile(target) as zf:
            zf.extractall(out)
        if args.test_build:
            prepare_for_tests(out)
        print(f"unpacked to {out}")


if __name__ == "__main__":
    main()
