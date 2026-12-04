// The printed manual. Same text as on GitHub (manual/<lang>/README.md), set as
// a book page: a wide outer margin holds page number, chapter number and notes,
// as Varimargo does on screen. Built by manual/build.sh.
#let lang = sys.inputs.lang
#let version = sys.inputs.version
#let date = sys.inputs.date
#let t = (
  de: (title: "Handbuch", tagline: "Druckränder je Seite", contents: "Inhalt", page: "Seite",
    colophon: [Varimargo #version, Stand #date. #sym.copyright 2026 DecaSwift UG (haftungsbeschränkt), Kiel. Varimargo ist freie Software (GPL-3.0).]),
  en: (title: "Manual", tagline: "Print margins per page", contents: "Contents", page: "Page",
    colophon: [Varimargo #version, as of #date. #sym.copyright 2026 DecaSwift UG (haftungsbeschränkt), Kiel. Varimargo is free software (GPL-3.0).]),
).at(lang)

#let magenta = rgb("#e4007c")
#let accent = rgb("#c4006a")
#let ink = rgb("#1d1b20")
#let muted = rgb("#6f6a77")
#let hair = rgb("#dcd8e1")
#let serif = "EB Garamond 12"
#let small = "EB Garamond 08" // cut for small sizes
#let sans = "IBM Plex Sans"

#set document(title: "Varimargo: " + t.title, author: "DecaSwift UG (haftungsbeschränkt)")
#set text(font: serif, size: 11.6pt, fill: ink, lang: lang, region: if lang == "de" { "DE" } else { "GB" },
  number-type: "old-style", hyphenate: true, features: (locl: 0), // its German capitals have umlaut dots that touch the letter
  costs: (widow: 300%, orphan: 300%, runt: 200%))
#set par(justify: true, leading: 0.66em, spacing: 1.1em)
#show enum: set block(below: 1.25em)

#show "Varimargo": set text(hyphenate: false)

// ---------- cover: a sheet with its own margins ----------
#let m = (top: 118mm, side: 26mm, bottom: 34mm)
#let value(body) = text(font: sans, size: 8pt, weight: "medium", fill: white, number-type: "lining")[— #h(2pt) #body mm #h(2pt) —]
#page(paper: "a4", margin: 0pt, fill: magenta)[
  #place(top + left, dx: m.side, dy: m.top,
    rect(width: 210mm - 2 * m.side, height: 297mm - m.top - m.bottom, stroke: (paint: white.transparentize(25%), thickness: 0.7pt, dash: "dashed")))
  #place(top + center, dy: m.top / 2 - 4pt, value[118])
  #place(bottom + center, dy: -m.bottom / 2 + 4pt, value[34])
  #place(left + horizon, dx: m.side / 2 - 22pt, dy: 42mm, rotate(-90deg, value[26]))
  #place(right + horizon, dx: -m.side / 2 + 22pt, dy: 42mm, rotate(90deg, value[26]))
  #place(top + left, dx: m.side + 12mm, dy: m.top + 15mm, text(font: sans, fill: white, size: 66pt, weight: "semibold", tracking: -0.03em)[Varimargo])
  #place(top + left, dx: m.side + 13mm, dy: m.top + 46mm, text(font: sans, fill: white, size: 22pt)[#t.title])
  #place(bottom + left, dx: m.side + 13mm, dy: -m.bottom - 12mm,
    text(font: sans, fill: white, size: 8.4pt, weight: "semibold", tracking: 0.18em, upper(t.tagline)))
]

// ---------- pages ----------
#let outer = 62mm
#let gap = 9mm
#let beside(dy: 0pt, body) = place(top + left, dx: -outer + 20mm, dy: dy, box(width: outer - 20mm - gap, body))
#let folio = context {
  set align(right)
  set par(leading: 0.3em)
  text(size: 34pt, fill: rgb("#8f8a97"), number-type: "lining")[#counter(page).get().first()]
  linebreak()
  text(font: sans, size: 6.4pt, weight: "semibold", tracking: 0.16em, fill: muted, upper(t.page))
}
#set page(paper: "a4", margin: (left: outer, right: 24mm, top: 31mm, bottom: 30mm),
  background: place(top + left, dx: 20mm, dy: 29mm, box(width: outer - 20mm - gap, folio)))

#set heading(numbering: "1")
#show heading.where(level: 1): it => block(above: 2.5em, below: 0.9em, sticky: true, breakable: false)[
  #set par(justify: false)
  #text(font: sans, size: 19pt, weight: "semibold", tracking: -0.02em, hyphenate: false)[#it.body]
]
#show heading.where(level: 2): it => block(above: 1.7em, below: 0.7em, sticky: true,
  text(font: sans, size: 10.8pt, weight: "semibold", fill: accent, it.body))

// Names of controls look like the controls.
#show strong: it => text(font: sans, size: 0.83em, weight: "semibold", number-type: "lining", it.body)
#show raw: it => text(font: sans, size: 0.83em, number-type: "lining", it.text)
#show link: it => text(fill: accent, it)
#let kbd(body) = box(stroke: 0.6pt + muted, radius: 2pt, inset: (x: 3.4pt), outset: (y: 2.4pt), text(font: sans, size: 0.74em, weight: "medium", body))

#set enum(numbering: n => text(fill: accent, style: "italic", size: 1.12em)[#n], indent: 0pt, body-indent: 0.75em, spacing: 0.72em)

#set table(stroke: none, inset: (x: 0pt, y: 5.2pt), column-gutter: 7mm)
#show table: set par(justify: false)
#show table.cell: set align(left)
#show table.cell.where(y: 0): it => text(font: sans, size: 0.72em, weight: "semibold", fill: muted, tracking: 0.04em, it)
#set table.hline(stroke: 0.6pt + hair)
#show figure.where(kind: table): it => block(width: 100%, above: 1.2em, below: 1.4em, align(left, it.body))

// A note ends level with the paragraph before it, but stays below the folio.
#let margin-note(kind, body) = context {
  let note = box(width: outer - 20mm - gap)[
    #set par(justify: false, leading: 0.5em)
    #set text(font: small, size: 9.6pt, style: "italic", ligatures: false, hyphenate: false, fill: if kind == "important" { accent } else { muted })
    #set align(right)
    #body
  ]
  let y = here().position().y
  place(left, dx: -outer + 20mm, dy: calc.max(-measure(note).height - 1.15em.to-absolute(), 49mm - y), note)
}

// Pictures: the window reaches into the margin, details stay small.
#let picture(name, caption) = {
  let width = (overview: 100% + outer - 20mm, drag: 100%, skip: 100%, sheet: 60mm, access: 60mm).at(name)
  let img = box(radius: 2.5pt, clip: true, stroke: 0.5pt + hair, image("images/" + lang + "/" + name + ".jpg", width: 100%))
  let words = text(font: small, size: 9.6pt, style: "italic", fill: muted, hyphenate: false, ligatures: false, caption)
  set par(justify: false)
  block(above: 1.5em, below: 1.6em, breakable: false,
    if name in ("sheet", "access") { grid(columns: (width, 1fr), column-gutter: 5mm, align: bottom, img, words) }
    else { move(dx: if name == "overview" { -outer + 20mm } else { 0pt }, block(width: width)[#img #v(-0.3em) #words]) })
}

// ---------- contents ----------
#[
  #set par(justify: false)
  #v(6mm)
  #text(font: sans, size: 19pt, weight: "semibold", tracking: -0.02em)[#t.contents]
  #v(5mm)
  #context for h in query(heading.where(level: 1)) {
    let n = counter(page).at(h.location()).first()
    link(h.location(), text(fill: ink, block(below: 0.85em, grid(columns: (11mm, 1fr), text(fill: accent, style: "italic", size: 14pt)[#n], text(size: 14pt, h.body)))))
  }
  #place(bottom + left, text(font: small, size: 9.2pt, fill: muted, t.colophon))
]
#pagebreak()

// BODY
