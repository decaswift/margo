"""Markdown -> Typst -> PDF for one language. Usage: pdf.py <manual dir> <lang> <version> <out.pdf>"""
import shutil
import sys
import tempfile
from datetime import date
from pathlib import Path

import pymupdf
import pypandoc
import typst

root, lang, version, out = Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
body = pypandoc.convert_file(str(root / lang / "README.md"), "typst", format="gfm+alerts+implicit_figures",
                             extra_args=[f"--lua-filter={root / 'filter.lua'}", "--wrap=none"])
body = body.replace("align(center)[#table(", "align(left)[#table(")
template = (root / "manual.typ").read_text(encoding="utf-8").replace("// BODY", body)
work = Path(tempfile.mkdtemp())
shutil.copytree(root / "images", work / "images")
main = work / "manual.typ"
main.write_text(template, encoding="utf-8")
today = date.today()
months = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]
stamp = f"{today.day}. {months[today.month - 1]} {today.year}" if lang == "de" else f"{today.day} {today:%B %Y}"
typst.compile(str(main), output=out, font_paths=["/fonts", "/usr/share/fonts"], ignore_system_fonts=True,
              sys_inputs={"lang": lang, "version": version, "date": stamp})

# Typst replaces a missing font silently; a book in the wrong typeface is an error.
fonts = {font[3].split("+")[-1] for page in pymupdf.open(out) for font in page.get_fonts()}
foreign = sorted(name for name in fonts if not name.startswith(("EBGaramond", "IBMPlexSans")))
if foreign:
    sys.exit(f"unexpected fonts in {out}: {foreign}")
print(out)
