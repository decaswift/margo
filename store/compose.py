"""Store images as HTML pages, rendered by render.py. Usage: compose.py <raw dir> <html dir>.

Five screenshots (1280x800) and the small promo tile (440x280) per language,
chosen on 03.12.2026 (ENTWICKLUNG.md, "Store-Bilder"):
  1 fan:  three print pages with their margins
  2 lens: the tip while dragging
  3 duotone with a colour lens: the proof sheet
  4 lens: the switch "all pages alike"
  5 fan:  print or save as PDF
"""
import json
import sys
from pathlib import Path

RAW, HTML = Path(sys.argv[1]), Path(sys.argv[2])
M, MD, INK = "#e4007c", "#8d004d", "#1d1b20"

TEXT = {
    "de": {
        "brand": "Varimargo",
        "tag": "Druckränder je Seite",
        "pages": ("Jede Seite ihr eigener Rand.", "Varimargo setzt die Webseite in Druckseiten. Die Ränder jeder Seite ziehst du einzeln, der Text fließt mit."),
        "drag": ("Millimetergenau ziehen.", "Der Hinweis zeigt den Wert, beim Loslassen bricht der Text neu um."),
        "sheet": ("Werte tippen, Ränder koppeln.", "Der Prüfbogen zeigt die Ränder der gewählten Seite. Oben und unten oder links und rechts gehen auf Wunsch gemeinsam."),
        "fixed": ("Oder alle Seiten gleich.", "Ein Satz Ränder für das ganze Dokument. Die Einzelwerte ruhen, bis du zurückschaltest."),
        "print": ("Drucken oder als PDF sichern.", "Chromes eigener Druckdialog übernimmt die Seiten, wie du sie gesetzt hast."),
        "t_all": "15 mm rundum", "t_top": "oben 42 mm", "t_side": "seitlich 28 mm", "t_pdf": "PDF · A4 · eigene Ränder je Seite",
    },
    "en": {
        "brand": "Varimargo",
        "tag": "Print margins per page",
        "pages": ("Every page its own margins.", "Varimargo sets the web page as print pages. Drag the margins of each page separately, and the text flows along."),
        "drag": ("Drag to the millimetre.", "The tip shows the value; let go and the text reflows."),
        "sheet": ("Type values, couple margins.", "The proof sheet shows the margins of the selected page. Top and bottom, or left and right, can move together."),
        "fixed": ("Or all pages alike.", "One set of margins for the whole document. The values per page rest until you switch back."),
        "print": ("Print or save as PDF.", "Chrome's own print dialog takes the pages exactly as you set them."),
        "t_all": "15 mm all round", "t_top": "top 42 mm", "t_side": "sides 28 mm", "t_pdf": "PDF · A4 · margins per page",
    },
}

FONTS = """
@font-face { font-family: G; src: url(file:///repo/fonts/ebgaramond-normal-latin.woff2); font-weight: 400 800; }
@font-face { font-family: G; src: url(file:///repo/fonts/ebgaramond-italic-latin.woff2); font-style: italic; font-weight: 400 800; }
@font-face { font-family: P; src: url(file:///repo/fonts/ibmplexsans-normal-latin.woff2); font-weight: 400 600; }
@font-face { font-family: P; src: url(file:///repo/fonts/ibmplexsans-normal-latin-ext.woff2); font-weight: 400 600; unicode-range: U+0100-024F; }
"""
# The icon with the colours inverted (white sheet, magenta m), for magenta grounds.
LOGO_W = f"""<svg viewBox="0 0 24 24" class="logo"><path fill="#fff" d="M6.3 2.5h8.2l5 5v12.2a1.8 1.8 0 0 1-1.8 1.8H6.3a1.8 1.8 0 0 1-1.8-1.8V4.3a1.8 1.8 0 0 1 1.8-1.8z"/><path fill="{M}" stroke="{MD}" stroke-width=".9" stroke-linejoin="round" d="M14.5 2.5v3.2a1.8 1.8 0 0 0 1.8 1.8h3.2z"/><path fill="none" stroke="{M}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M8.2 10.9L12 17.2L15.8 10.9"/></svg>"""

BASE = f"""{FONTS}
* {{ box-sizing: border-box; margin: 0; }}
html, body {{ width: var(--w); height: var(--h); overflow: hidden; }}
body {{ position: relative; font: 18px/1.4 P, sans-serif; color: {INK}; background: #fff; }}
img.cover {{ width: 100%; height: 100%; object-fit: cover; object-position: top left; display: block; }}
.brand {{ display: flex; align-items: center; gap: 10px; color: #fff; font: 600 13px/1 P; letter-spacing: .2em; text-transform: uppercase; }}
.brand .logo {{ width: 26px; height: 26px; }}
.cap h1 {{ margin-top: 22px; font: italic 500 54px/1.02 G; color: #fff; text-wrap: balance; }}
.cap p {{ margin-top: 18px; font-size: 19px; line-height: 1.45; color: #fff; opacity: .92; }}
"""


def write(name, w, h, css, body, lang):
    (HTML / f"{name}.html").write_text(
        f'<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><style>:root{{--w:{w}px;--h:{h}px}}{BASE}{css}</style></head><body>{body}</body></html>',
        encoding="utf-8")


def raw(name):
    return f"file://{(RAW / name).resolve()}"


def rect(lang, state, key):
    return json.loads((RAW / f"{lang}_{state}.json").read_text())[key]


def caption(t, key):
    title, sub = t[key]
    return f'<div class="cap"><div class="brand">{LOGO_W}<span>{t["brand"]}</span></div><h1>{title}</h1><p>{sub}</p></div>'


def lens_css(img, fx, fy, lx, ly, z, d, border):
    """A round magnifier at (lx, ly) showing the screenshot around (fx, fy) at zoom z."""
    return (f".lens {{ position: absolute; left: {lx - d / 2}px; top: {ly - d / 2}px; width: {d}px; height: {d}px; border-radius: 50%; border: {border}; "
            f"box-shadow: 0 0 0 12px rgba(228,0,124,.22), 0 30px 80px rgba(0,0,0,.6); "
            f"background: url({img}) no-repeat {-(fx * z - d / 2):.0f}px {-(fy * z - d / 2):.0f}px / {1280 * z}px {800 * z}px; }}")


def lens(name, lang, state, key, msg, lx, ly, cap_x, cap_y, z=2.0, d=380, cap_w=430):
    """Style 'Lupe': the dimmed editor, a lens on one control, the message beside it."""
    t = TEXT[lang]
    x, y, w, h = rect(lang, state, key)
    fx, fy = x + w / 2, y + h / 2
    img = raw(f"{lang}_{state}.png")
    conn = ""
    dist = ((lx - fx) ** 2 + (ly - fy) ** 2) ** .5
    if dist > d / 2 + 10:  # lens away from the control: outline it and draw a line
        ex, ey = lx - (lx - fx) * (d / 2) / dist, ly - (ly - fy) * (d / 2) / dist
        conn = (f'<svg class="conn" viewBox="0 0 1280 800"><rect x="{x - 8}" y="{y - 8}" width="{w + 16}" height="{h + 16}" rx="{(h + 16) / 2:.0f}" fill="none" stroke="{M}" stroke-width="4"/>'
                f'<path d="M{fx} {fy} L{ex:.0f} {ey:.0f}" stroke="{M}" stroke-width="4"/></svg>')
    css = f"""
    .bg {{ position: absolute; inset: 0; filter: brightness(.42) saturate(.6); }}
    .shade {{ position: absolute; inset: 0; background: radial-gradient(ellipse 60% 80% at {cap_x + cap_w / 2}px {cap_y + 120}px, rgba(20,8,16,.7), transparent 70%); }}
    .conn {{ position: absolute; inset: 0; }} .cap {{ position: absolute; left: {cap_x}px; top: {cap_y}px; width: {cap_w}px; }}
    {lens_css(img, fx, fy, lx, ly, z, d, f"6px solid {M}")}"""
    body = f'<div class="bg"><img class="cover" src="{img}"></div><div class="shade"></div>{conn}<div class="lens"></div>{caption(t, msg)}'
    write(name, 1280, 800, css, body, lang)


def duo_lens(name, lang, state, key, msg, lx, ly, z=2.0, d=360):
    """Style 'Duoton': the editor in magenta duotone, one control in colour under a lens."""
    t = TEXT[lang]
    x, y, w, h = rect(lang, state, key)
    img = raw(f"{lang}_{state}.png")
    css = f"""
    .bg {{ position: absolute; inset: 0; filter: grayscale(1) contrast(1.1); }} .tint {{ position: absolute; inset: 0; background: {M}; mix-blend-mode: multiply; }}
    .tint2 {{ position: absolute; inset: 0; background: linear-gradient(90deg, rgba(141,0,77,.94) 0 40%, rgba(141,0,77,.15) 72%); }}
    .cap {{ position: absolute; left: 72px; top: 200px; width: 450px; }} .cap h1 {{ font-size: 62px; }}
    {lens_css(img, x + w / 2, y + h / 2, lx, ly, z, d, "5px solid #fff").replace("0 0 0 12px rgba(228,0,124,.22), ", "")}"""
    body = f'<div class="bg"><img class="cover" src="{img}"></div><div class="tint"></div><div class="tint2"></div><div class="lens"></div>{caption(t, msg)}'
    write(name, 1280, 800, css, body, lang)


def fan(name, lang, msg, tags):
    """Style 'Fächer': three real print pages fanned out on magenta, labelled."""
    t = TEXT[lang]
    pos = [(470, 120, -7), (680, 80, -1), (890, 130, 6)]
    pages = "".join(f'<div class="p" style="left:{x}px;top:{y}px;transform:rotate({r}deg);z-index:{2 if n == 2 else 1}"><img src="{raw(f"{lang}_p{n}.png")}"></div>'
                    for n, (x, y, r) in enumerate(pos, 1))
    labels = "".join(f'<div class="tag" style="left:{x}px;top:{y}px">{t[k]}</div>' for k, x, y in tags)
    css = f"""
    body {{ background: {M}; }} .cap {{ position: absolute; left: 64px; top: 250px; width: 360px; }} .cap h1 {{ font-size: 56px; }}
    .p {{ position: absolute; width: 330px; box-shadow: 0 30px 60px -20px rgba(60,0,30,.7); }} .p img {{ width: 100%; display: block; }}
    .tag {{ position: absolute; z-index: 3; background: {INK}; color: #fff; font: 600 15px/1 P; padding: 8px 12px; border-radius: 6px; }}"""
    write(name, 1280, 800, css, caption(t, msg) + pages + labels, lang)


def tile(name, lang):
    """Small promo tile 'Verlauf' (no. 16 of the first round)."""
    t = TEXT[lang]
    css = f"""
    body {{ background: linear-gradient(135deg, {M}, {MD}); }} .o {{ position: absolute; border: 1.5px solid rgba(255,255,255,.28); border-radius: 3px; width: 120px; height: 170px; }}
    .w {{ position: absolute; left: 36px; top: 98px; font: 600 60px/1 P; letter-spacing: -.03em; color: #fff; }}
    .caps {{ position: absolute; left: 40px; top: 180px; color: #fff; opacity: .85; font: 600 13px/1 P; letter-spacing: .18em; text-transform: uppercase; }}"""
    body = (f'<div class="o" style="left:280px;top:40px;transform:rotate(8deg)"></div><div class="o" style="left:330px;top:70px;transform:rotate(-6deg)"></div>'
            f'<div class="w">Varimargo</div><div class="caps">{t["tag"]}</div>')
    write(name, 440, 280, css, body, lang)


HTML.mkdir(parents=True, exist_ok=True)
for lang in TEXT:
    fan(f"{lang}_1", lang, "pages", [("t_all", 500, 610), ("t_top", 790, 105), ("t_side", 1110, 430)])
    lens(f"{lang}_2", lang, "drag", "tip", "drag", 450, 420, 760, 170)
    duo_lens(f"{lang}_3", lang, "main", "selbox", "sheet", 1010, 330, z=1.45, d=420)
    lens(f"{lang}_4", lang, "fixed", "seg", "fixed", 470, 340, 780, 260, z=1.3, d=400)
    fan(f"{lang}_5", lang, "print", [("t_pdf", 760, 640)])
    tile(f"{lang}_tile", lang)
