"""Demo web page for the store images: a fictional baking blog in German and
English. Usage: site.py <dir> (writes <dir>/de.html and <dir>/en.html)."""
import sys
from pathlib import Path

OUT = Path(sys.argv[1])

LOAF = """<svg viewBox="0 0 640 300" role="img" aria-label="{alt}">
  <defs><linearGradient id="crust" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a45"/><stop offset="1" stop-color="#8a5223"/></linearGradient></defs>
  <rect width="640" height="300" fill="#f3ead9"/>
  <ellipse cx="320" cy="250" rx="250" ry="22" fill="#e2d3b7"/>
  <path d="M90 230 C 90 110, 550 110, 550 230 Z" fill="url(#crust)"/>
  <path d="M170 170 q 50 -40 110 -10 M260 150 q 60 -36 120 -4 M350 160 q 55 -30 100 6" stroke="#f3d9a8" stroke-width="9" fill="none" stroke-linecap="round"/>
  <g fill="#7a8a4a"><ellipse cx="560" cy="80" rx="16" ry="40" transform="rotate(25 560 80)"/><ellipse cx="590" cy="110" rx="12" ry="32" transform="rotate(55 590 110)"/></g>
</svg>"""

T = {
"de": dict(
  site="Krume &amp; Kruste", nav=["Rezepte", "Grundlagen", "Werkzeug", "Über uns"],
  kicker="Grundlagen · 12 Minuten Lesezeit", title="Sauerteig für Anfänger",
  lede="Ein Laib aus Mehl, Wasser und Salz, mehr braucht es nicht. Wer Geduld mitbringt, bekommt eine Kruste, die knistert, und eine Krume, die nach Getreide schmeckt.",
  alt="Ein Laib Sauerteigbrot", caption="Der fertige Laib: dunkle Kruste, offene Krume.",
  h_starter="Der Ansatz", starter=[
   "Ein Sauerteig beginnt mit einem Ansatz: Roggenmehl und Wasser zu gleichen Teilen, in einem Glas mit lose aufgelegtem Deckel. Hefen und Milchsäurebakterien aus Mehl und Luft siedeln sich darin an. In den ersten Tagen riecht er streng, dann zunehmend mild und säuerlich, nach Joghurt und Apfel.",
   "Füttern Sie den Ansatz jeden Tag zur gleichen Zeit. Nehmen Sie dazu die Hälfte heraus und geben Sie frisches Mehl und Wasser dazu. Nach fünf bis sieben Tagen verdoppelt er sich innerhalb weniger Stunden nach dem Füttern. Dann ist er bereit.",
   "Bewahren Sie den Ansatz danach im Kühlschrank auf. Einmal pro Woche gefüttert, hält er jahrelang. Viele Bäckereien backen mit Ansätzen, die älter sind als ihre Mitarbeiter."],
  h_ing="Zutaten für einen Laib", ing_head=["Zutat", "Menge", "Anteil"],
  ing=[["Weizenmehl Type 1050", "450 g", "90 %"], ["Roggenvollkornmehl", "50 g", "10 %"], ["Wasser, 28 °C", "360 g", "72 %"], ["Aktiver Ansatz", "100 g", "20 %"], ["Salz", "10 g", "2 %"]],
  quote="„Zeit ist die wichtigste Zutat. Sie steht nur in keinem Rezept.“",
  h_steps="Schritt für Schritt", steps=[
   ("Autolyse", "Mehl und 330 g Wasser verrühren, bis kein trockenes Mehl mehr zu sehen ist. Eine Stunde abgedeckt ruhen lassen. Das Mehl quillt, der Kleber beginnt sich von selbst zu bilden, und der Teig wird später glatter."),
   ("Ansatz und Salz", "Ansatz zugeben und mit nassen Händen einarbeiten. Nach zwanzig Minuten das Salz mit dem restlichen Wasser zugeben. Der Teig reißt zunächst, wird dann aber wieder geschmeidig."),
   ("Dehnen und Falten", "In den nächsten zwei Stunden alle dreißig Minuten den Teig an einer Seite greifen, nach oben ziehen und über die Mitte falten. Schüssel drehen, wiederholen. Vier Runden genügen."),
   ("Stockgare", "Den Teig bei Raumtemperatur gehen lassen, bis er um etwa die Hälfte gewachsen ist und Blasen an der Oberfläche zeigt. Je nach Wärme dauert das vier bis sechs Stunden."),
   ("Formen", "Teig auf die unbemehlte Arbeitsfläche stürzen, rund vorformen und zwanzig Minuten entspannen lassen. Dann straff zu einem länglichen Laib formen und mit der Naht nach oben in ein bemehltes Gärkörbchen legen."),
   ("Kalte Gare", "Das Körbchen abdecken und über Nacht in den Kühlschrank stellen. Die Kälte bremst die Hefe, die Bakterien arbeiten weiter: Das Brot bekommt mehr Aroma und lässt sich morgens leichter einschneiden."),
   ("Backen", "Ofen mit einem gusseisernen Topf eine Stunde auf 250 °C vorheizen. Laib auf Backpapier stürzen, einschneiden, in den Topf setzen. Zwanzig Minuten mit Deckel, dann fünfundzwanzig Minuten ohne Deckel bei 230 °C backen."),
   ("Abkühlen", "Das Brot auf einem Gitter mindestens zwei Stunden auskühlen lassen. Im Inneren gart es noch nach; wer zu früh anschneidet, findet eine klebrige Krume.")],
  h_faults="Wenn es nicht klappt", faults=[
   ("Flacher Laib", "Meist war die Stockgare zu lang oder der Ansatz zu schwach. Füttern Sie ihn zweimal am Tag, bis er sich zuverlässig verdoppelt."),
   ("Dichte Krume", "Zu kurze Gare oder zu wenig Wasser. Erhöhen Sie das Wasser in kleinen Schritten von 72 auf 75 Prozent."),
   ("Blasse Kruste", "Der Topf war nicht heiß genug. Heizen Sie länger vor und backen Sie die letzten Minuten bei offener Ofentür nach.")],
  outro="Notieren Sie Temperaturen und Zeiten. Nach drei, vier Laiben kennen Sie Ihren Ansatz und Ihren Ofen und brauchen kein Rezept mehr.",
  footer="© Krume &amp; Kruste · Ein erfundenes Backblog für die Bilder von Varimargo"),
"en": dict(
  site="Crumb &amp; Crust", nav=["Recipes", "Basics", "Tools", "About"],
  kicker="Basics · 12 minute read", title="Sourdough for Beginners",
  lede="A loaf of flour, water and salt, nothing more. Bring patience and you get a crust that crackles and a crumb that tastes of grain.",
  alt="A loaf of sourdough bread", caption="The finished loaf: dark crust, open crumb.",
  h_starter="The starter", starter=[
   "Sourdough begins with a starter: rye flour and water in equal parts, in a jar with a loose lid. Yeasts and lactic acid bacteria from the flour and the air settle in it. For the first days it smells sharp, then milder and sour, of yoghurt and apple.",
   "Feed the starter every day at the same time. Take out half and add fresh flour and water. After five to seven days it doubles within a few hours of feeding. Then it is ready.",
   "From then on keep the starter in the fridge. Fed once a week, it lasts for years. Many bakeries bake with starters older than their staff."],
  h_ing="Ingredients for one loaf", ing_head=["Ingredient", "Amount", "Share"],
  ing=[["Bread flour", "450 g", "90%"], ["Whole rye flour", "50 g", "10%"], ["Water, 28 °C", "360 g", "72%"], ["Active starter", "100 g", "20%"], ["Salt", "10 g", "2%"]],
  quote="“Time is the most important ingredient. It just isn’t in any recipe.”",
  h_steps="Step by step", steps=[
   ("Autolyse", "Mix the flour with 330 g of the water until no dry flour is left. Cover and rest for an hour. The flour hydrates, gluten starts to form on its own, and the dough will be smoother later."),
   ("Starter and salt", "Add the starter and work it in with wet hands. After twenty minutes add the salt with the remaining water. The dough tears at first, then turns supple again."),
   ("Stretch and fold", "Over the next two hours, every thirty minutes grab one side of the dough, pull it up and fold it over the middle. Turn the bowl, repeat. Four rounds are enough."),
   ("Bulk fermentation", "Let the dough rise at room temperature until it has grown by about half and shows bubbles on the surface. Depending on the warmth this takes four to six hours."),
   ("Shaping", "Tip the dough onto an unfloured counter, pre-shape it into a round and let it relax for twenty minutes. Then shape a tight oval loaf and place it seam up in a floured proofing basket."),
   ("Cold proof", "Cover the basket and put it in the fridge overnight. The cold slows the yeast while the bacteria keep working: the bread gains flavour and is easier to score in the morning."),
   ("Baking", "Preheat the oven with a cast-iron pot to 250 °C for an hour. Turn the loaf out onto baking paper, score it and set it in the pot. Bake twenty minutes covered, then twenty-five minutes uncovered at 230 °C."),
   ("Cooling", "Let the bread cool on a rack for at least two hours. It keeps baking inside; cut it too early and the crumb is gummy.")],
  h_faults="When it goes wrong", faults=[
   ("Flat loaf", "Usually the bulk fermentation ran too long or the starter was weak. Feed it twice a day until it doubles reliably."),
   ("Dense crumb", "Too short a proof or too little water. Raise the water in small steps from 72 to 75 percent."),
   ("Pale crust", "The pot was not hot enough. Preheat longer and bake the last minutes with the oven door ajar.")],
  outro="Write down temperatures and times. After three or four loaves you know your starter and your oven, and you no longer need a recipe.",
  footer="© Crumb &amp; Crust · A fictional baking blog for Varimargo's images"),
}

CSS = """
:root { --ink: #2a211a; --muted: #7a6a5a; --accent: #9c4a1a; --paper: #fffdf8; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.6 Georgia, 'Times New Roman', serif; }
header.site { display: flex; align-items: center; justify-content: space-between; padding: 18px 40px; border-bottom: 1px solid #e8dcc8; font-family: system-ui, sans-serif; }
header.site b { font: italic 700 22px/1 Georgia, serif; color: var(--accent); }
header.site nav a { margin-left: 22px; color: var(--muted); text-decoration: none; font-size: 15px; }
main { max-width: 760px; margin: 0 auto; padding: 40px 24px 80px; }
.kicker { font: 600 13px/1 system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
h1 { font-size: 46px; line-height: 1.1; margin: 12px 0 14px; letter-spacing: -.01em; }
.lede { font-size: 21px; line-height: 1.5; color: #4a3d31; margin: 0 0 26px; }
figure { margin: 26px 0; } figure svg { width: 100%; height: auto; display: block; border-radius: 6px; }
figcaption { font: 13px/1.4 system-ui, sans-serif; color: var(--muted); margin-top: 8px; }
h2 { font-size: 27px; margin: 34px 0 10px; color: var(--accent); break-after: avoid; }
h3 { font-size: 19px; margin: 18px 0 4px; break-after: avoid; }
table { width: 100%; border-collapse: collapse; margin: 14px 0 6px; font: 15px/1.4 system-ui, sans-serif; }
th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #eadfcd; } th { color: var(--muted); font-weight: 600; }
td:nth-child(n+2), th:nth-child(n+2) { text-align: right; font-variant-numeric: tabular-nums; }
blockquote { margin: 28px 0; padding: 4px 0 4px 22px; border-left: 4px solid var(--accent); font: italic 24px/1.4 Georgia, serif; color: #5b3a22; }
ol.steps { padding-left: 0; list-style: none; counter-reset: s; } ol.steps li { counter-increment: s; position: relative; padding-left: 46px; margin: 0 0 14px; }
ol.steps li::before { content: counter(s); position: absolute; left: 0; top: 2px; width: 30px; height: 30px; border-radius: 50%; background: #f1e3cd; color: var(--accent); font: 700 15px/30px system-ui, sans-serif; text-align: center; }
ol.steps b { display: block; }
footer { border-top: 1px solid #e8dcc8; padding: 20px 40px; font: 13px system-ui, sans-serif; color: var(--muted); text-align: center; }
@media print { header.site nav { display: none; } }
"""


def page(lang, t):
    p = lambda xs: "".join(f"<p>{x}</p>" for x in xs)
    rows = "".join(f"<tr>{''.join(f'<td>{c}</td>' for c in r)}</tr>" for r in t["ing"])
    steps = "".join(f"<li><b>{h}</b>{x}</li>" for h, x in t["steps"])
    faults = "".join(f"<h3>{h}</h3><p>{x}</p>" for h, x in t["faults"])
    nav = "".join(f'<a href="#">{n}</a>' for n in t["nav"])
    return f"""<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><title>{t['title']} · {t['site']}</title><style>{CSS}</style></head>
<body><header class="site"><b>{t['site']}</b><nav>{nav}</nav></header>
<main><div class="kicker">{t['kicker']}</div><h1>{t['title']}</h1><p class="lede">{t['lede']}</p>
<figure>{LOAF.format(alt=t['alt'])}<figcaption>{t['caption']}</figcaption></figure>
<h2>{t['h_starter']}</h2>{p(t['starter'])}
<h2>{t['h_ing']}</h2><table><thead><tr>{''.join(f'<th>{h}</th>' for h in t['ing_head'])}</tr></thead><tbody>{rows}</tbody></table>
<blockquote>{t['quote']}</blockquote>
<h2>{t['h_steps']}</h2><ol class="steps">{steps}</ol>
<h2>{t['h_faults']}</h2>{faults}<p>{t['outro']}</p></main>
<footer>{t['footer']}</footer></body></html>"""


OUT.mkdir(parents=True, exist_ok=True)
for lang, t in T.items():
    (OUT / f"{lang}.html").write_text(page(lang, t), encoding="utf-8")
