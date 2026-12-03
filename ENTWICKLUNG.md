# Varimargo entwickeln

Aufbau, Werkzeuge und Gründe für Entscheidungen. Die Bedienung erklärt das [Handbuch](manual/de/README.md), Regeln für KI-Agenten stehen in [AGENTS.md](AGENTS.md).

## Wie es funktioniert

| Datei | Aufgabe |
|---|---|
| `src/background.js` | Service Worker: startet den Editor, lädt fremde Stylesheets, verwaltet Zugriffe, löscht alles |
| `src/permission.html`, `.js` | Knopf „Zugriff erlauben“ als Rahmen der Erweiterung |
| `src/editor/core.js` | gemeinsamer Namensraum `varimargo`, Konstanten, Texte und Zahlen |
| `src/editor/settings.js` | Einstellungen je Adresse und alle Regeln für Ränder |
| `src/editor/fonts.js`, `look.js` | Schriften; Gestaltung und Markup der Oberfläche |
| `src/editor/consent.js` | Zustimmung vor der ersten Nutzung |
| `src/editor/paged-patches.js` | Paged.js und die Korrekturen daran |
| `src/editor/snapshot.js`, `styles.js` | Inhalt und Stylesheets der Seite |
| `src/editor/pagination.js` | Seitenumbruch |
| `src/editor/overlay.js` | Ränder, Werte und Seitenzahlen auf den Seiten, Ziehen |
| `src/editor/toolbar.js` | Leiste und Prüfbogen |
| `src/editor/main.js` | Start |

Es sind klassische Skripte, keine ES-Module: Module müssten für Webseiten abrufbar sein, und dann könnte jede Seite Varimargo erkennen. Jede Datei erklärt in ihrem Kopf, was sie tut und warum; Parameter und Typen stehen als JSDoc an den Funktionen und werden geprüft.

- **Webseiten gelten als feindlich.** Ihre Skripte laufen weiter. Varimargos Bedienelemente stecken deshalb in geschlossenen Shadow Roots, der Editor läuft in der isolierten Welt der Erweiterung, und der Service Worker glaubt der Seite nichts (Server für Zugriffe, Art der geladenen Dateien).
- **Inkognito:** nichts speichern, fremde Stylesheets nicht in den Cache legen, keine bleibenden Zugriffe anbieten.
- **Texte:** Alle Texte der Oberfläche, die Beschreibung und der Tooltip des Symbols stehen in `_locales/de/messages.json` und `_locales/en/messages.json` (Chromes `chrome.i18n`, `default_locale` ist `en`). Der Editor holt sie mit `msg(schlüssel, …)`; `$1`, `$2` sind Einsetzungen. Wo ein Text HTML enthält (`hint`, `titlePage`), steht das in der englischen Datei unter `description`. Einzahl und Mehrzahl sind eigene Schlüssel (`statusPagesOne`, `statusPages`). `tools/package.py` bricht ab, wenn den Sprachen Schlüssel fehlen, die Einsetzungen nicht übereinstimmen, ein im Code genannter Schlüssel fehlt oder einer unbenutzt ist.
- **Berechtigungen:** nur `activeTab`, `scripting` und `storage`. Der Klick auf das Symbol gibt Varimargo Zugriff auf diesen einen Tab; Zugriff auf alle Adressen verlangt die Erweiterung nicht. Das optionale Recht (`optional_host_permissions`) nennt zwar `<all_urls>`, gefragt wird aber nur nach einzelnen Servern; ob der Store deswegen länger prüft, ist offen.
- `src/background.js` (Service Worker): Der Klick auf das Symbol spielt `vendor/paged.min.js` (Paged.js 0.4.3 minimiert, 503 statt 921 KB) und die Dateien des Editors (`src/editor/`) in den Tab ein. Der Service Worker liefert dem Editor die Schriften und lädt Stylesheets fremder Herkunft, die die Seite selbst nicht lesen darf, ohne Cookies (`credentials: "omit"`).
- **Stylesheets anderer Server:** Erlaubt ihr Server das (CORS), liest der Editor sie selbst. Sonst holt sie der Service Worker, aber nur mit Zugriff auf diesen Server (`optional_host_permissions`). Fehlt er, zeigt die Leiste einen Hinweis mit den Servern und dem Knopf „Zugriff erlauben“. Der Knopf steckt in einer Seite der Erweiterung (`src/permission.html`) als iframe, weil Chrome optionale Rechte nur nach einem Klick in einer eigenen Seite vergibt. Auch eine Webseite kann diesen iframe einbetten; er nimmt deshalb nichts aus seiner Adresse oder von der Seite an. Der Service Worker merkt sich je Tab, nach welchen Servern gefragt werden darf, und lässt nur einzelne Server zu (kein `<all_urls>`). Er gibt außerdem nur Antworten mit dem Typ `text/css` heraus, weil die Seite die Adresse bestimmt. Nach dem Erlauben lädt der Editor die Stylesheets und bricht neu um; ohne druckt Varimargo ohne diese Gestaltung. Das Recht gilt für den Server dauerhaft und lässt sich in `chrome://extensions` wieder entziehen.
- Der **Editor** macht beim Start einen Schnappschuss der Seite (`snapshot.js`, `styles.js`):
  - Inhalt von `<body>` ohne Skripte, dazu der aktuelle Stand von Formularfeldern; Canvas wird zum Bild.
  - alle Stylesheets in Dokumentreihenfolge, `@import` aufgelöst.

  Danach ersetzt der Editor die Seite durch die Vorschau.
- **Bei jedem Umbruch:**
  - Der Editor wertet die `@media`-Regeln aus, wie Chrome es beim Drucken täte: Medientyp `print`, Breite des Satzspiegels. Er prüft das in einem unsichtbaren iframe in dieser Größe. Paged.js würde sonst alle `@media`-Regeln außer `print` verwerfen, und Seiten mit `min-width`-Regeln kämen in ihrer Handy-Ansicht.
  - Er hängt `@page { size; margin }` an, bei „Jede Seite einzeln“ dazu je Seite `@page :nth(n) { margin }`.
  - Er lässt Paged.js in einen unsichtbaren Container umbrechen und tauscht ihn erst danach gegen die alte Vorschau. So springt nichts. Vorher meldet er die Größenbeobachter der alten Seiten ab; die neuen Stile verändern auch die alten Seiten, und deren Nachumbruch scheiterte sonst an Inhalt, den es nicht mehr gibt.
- **Seitenbaukästen** (Elementor, JetEngine u. a.) brauchen Anpassungen an der Kopie, sonst hält Paged.js lange Texte als einen Block zusammen und lässt Seiten halb leer. Gefunden am 02.12.2026 an einer Stellenanzeige:
  - Ein Element einer Flexbox oder eines Grids verschiebt Paged.js nur als Ganzes, teilen kann es dieses Element nicht. Ist ein Element höher als 150 px und hat der Container nur dieses eine Element oder ordnet er seine Elemente untereinander an (spaltenweise Flexbox), wird der Container ein normaler Block; `gap` und Zentrierung bleiben als Abstände erhalten. Kürzere Container (Kopfzeilen, Menüs) behalten ihr Layout.
  - Den unteren Innenabstand eines Containers (dort 225 px) rechnet Paged.js auf jeder Seite mit, über die der Container reicht. Ab 24 px wird er deshalb zu einem leeren Block am Ende des Containers.
  - Elemente mit `position: fixed` setzt Paged.js ohne Bezugsrahmen auf jede Seite, sie landen in der linken oberen Ecke. Varimargo lässt sie weg oder setzt sie (Haken „Fixierte Elemente“) in den Satzspiegel jeder Seite.
- **Zwei Fehler in Paged.js 0.4.3** umgeht `paged-patches.js`, ohne `vendor/paged.min.js` zu ändern (die Klassen tragen dort andere Namen, der Editor erkennt sie am Inhalt ihrer Methoden):
  - Selektoren wie `tr:nth-of-type(2n+1)` löschte Paged.js doppelt und brach ab.
  - Verschachteltes `@media` in CSS-Nesting ließ Paged.js abstürzen.

## Grenzen

- **Keine Live-Ansicht des Umbruchs während des Ziehens:** Während man zieht, bewegt sich nur der Satzspiegel. Der Text bricht erst beim Loslassen um. Das dauert je nach Länge der Seite etwa eine bis einige Sekunden (Wikipedia-Artikel mit 24 Seiten: 2,4 s).
- **Nur echte Webseiten:** Chromes PDF-Betrachter, `chrome://`-Seiten und der Chrome Web Store lassen keine Erweiterung zu. Für fertige PDF-Dateien taugt das Werkzeug nicht.
- **Andere Darstellung als in Chromes eigenem Druck:** Paged.js setzt die Seite selbst, das Ergebnis kann vom Druck ohne Erweiterung abweichen. Typische Ursachen:
  - Selektoren wie `body > main`, weil der Inhalt in den Seiten-Containern von Paged.js steckt
  - `position: fixed`; Paged.js wiederholt solche Elemente auf jeder Seite, wie Chrome beim Drucken
  - Inhalte, die erst beim Scrollen nachladen. Vorher einmal ganz nach unten scrollen.
- **Kein Shadow DOM:** Was eine Seite in Web Components (Shadow DOM) zeichnet, fehlt im Schnappschuss.
- **Stylesheets hinter einer Anmeldung:** Fremde Stylesheets lädt Varimargo ohne Cookies; liegen sie hinter einer Anmeldung, fehlen sie.

## Typografie

**IBM Plex Sans**, wo Varimargo selbst spricht: Schriftzug, Bedienung, Überschriften, Dialoge, Schlagzeilen im Store. **EB Garamond**, wo es um die gedruckte Seite geht: Seitenzahlen, Werte in Millimetern, Lesetext und Randnotizen im Handbuch. So steht das sachliche Werkzeug neben der Buchgestaltung. Die Paarung stammt vom 02.12.2026, die Aufteilung vom 03.12.2026, als das gefaltete Icon kam.

- Beide Schriften liegen als woff2 in `fonts/` (Latin und Latin-Ext, zusammen etwa 370 KB), mit ihren Lizenzen (SIL Open Font License, `fonts/OFL-*.txt`).
- Varimargo lädt sie mit der FontFace-Schnittstelle und meldet sie unter eigenen Namen an („Varimargo Garamond“, „Varimargo Plex“). So kann weder die Content-Security-Policy einer Seite sie blockieren noch eine Schrift der Seite sie überdecken. Die Bytes holt der Editor beim Service Worker; die Dateien sind nicht `web_accessible`, eine Seite kann also nicht an ihnen erkennen, dass Varimargo installiert ist. Fehlen sie, greifen Georgia und die Systemschrift.
- Überall Versal- und Tabellenziffern, damit Werte beim Ändern stehen bleiben.

## Name

Varimargo (*vari* + lateinisch *margo*, der Rand) hieß bis 03.12.2026 Margo. Der neue Name stimmt mit der Domain `varimargo.com` überein. Geschrieben wird er in einem Wort mit großem V und kleinem m, auch im Schriftzug: So deckt er sich mit der Domain und lässt sich normal beugen. Verglichen wurden auch variMargo, Vari Margo und VariMargo. Ein großes M springt im kursiven Schriftzug heraus und betont „Margo“, das andere Produkte schon benutzen. Geprüft wurden das US-Markenregister (nur gleiche Schreibweise, kein Treffer), die Websuche und der Chrome Web Store; die Register der EU und Deutschlands nicht.

## Icon

Ein Blatt in Prozess-Magenta (`#e4007c`, CMYK 0/100/0/0) mit einem gefalteten V aus zwei Flächen und einem rosa Eselsohr mit Schatten. Chrome zeigt dasselbe Icon in hellen und dunklen Leisten. Das mittlere Rosa (`#ff8ac4`) ist der eine Ton, der sich von Weiß, vom Dunkel der Leiste und vom Magenta des Blatts abhebt; ein dunkles Eselsohr verschwand in dunklen Leisten (Kontrast 1,2), ein weißes in hellen. Gewählt am 03.12.2026 aus 15 Formen und 12 Eselsohren.

- Quelle: `icons/varimargo.svg`, für 16 px eine eigene Fassung mit größerer Ecke und ohne Schatten (`icons/varimargo-16.svg`), der dort nur verschwimmt.
- PNG in 16, 32, 48 und 128 px erzeugt `icons/render.sh` (Docker, Playwright-Image); auf dem gang-hub `DOCKER_CONTEXT=rootless icons/render.sh`.
- Gewählt aus mehreren Runden: Bei der Suche nach ähnlichen Icons unter rund 300.000 Erweiterungen des Stores war ein helles M (der Anfangsbuchstabe des früheren Namens Margo) auf einer Farbfläche in Blau, Violett und Schwarz häufig, in Magenta selten und nur bei Erweiterungen mit wenigen Nutzern.

## Entwickeln und testen

Code und Kommentare auf Englisch, Doku auf Deutsch.

```bash
tools/check.sh      # statische Analyse: ESLint, Typen, ruff, shellcheck (Docker)
```

`tools/check.sh` muss ohne Meldung enden. Es prüft mit ESLint (samt SonarJS) auf Fehler und zu komplizierte Funktionen, mit TypeScript die Typen aus den JSDoc-Kommentaren, mit ruff die Python-Skripte und mit shellcheck die Shell-Skripte. Die Versionen und Regeln stehen in `tools/lint/`. Beides läuft nur lokal, nicht auf GitHub (Entscheidung 03.12.2026).

Danach der Test im Browser:

```bash
tests/run.sh        # braucht Docker; auf dem gang-hub: DOCKER_CONTEXT=rootless tests/run.sh
```

Der Test baut zuerst das Paket (wie für den Store) und lädt dessen entpackten Inhalt, nicht den Arbeitsordner; fehlt dem Paket eine Datei, fällt das hier auf. Nur die Testkopie (`tools/package.py --test-build`) bekommt Zugriff auf `http://localhost/*`, weil ein Test nicht auf das Symbol klicken kann, und offene Shadow Roots, damit Playwright die Bedienelemente erreicht. Er läuft im Playwright-Image `mcr.microsoft.com/playwright/python:v1.57.0-noble` mit Chromium, öffnet `tests/site/fixture.html` und startet den Editor über dieselbe Funktion wie der Klick auf das Symbol. Stylesheets fremder Herkunft kommen von `127.0.0.1`: Port 8001 mit CORS (muss ohne Rückfrage gelten), Port 8002 ohne (muss den Hinweis „Zugriff erlauben“ zeigen). Danach:

- zieht er den oberen Rand von Seite 2 um 40 mm und prüft den Umbruch, die Leiste und das gespeicherte Ergebnis nach dem Neuladen;
- öffnet er `tests/site/builder.html` (Aufbau wie ein Seitenbaukasten) und prüft, dass die Seiten gefüllt sind, der Text im Flex-Container umbricht, die Kopfzeile ihr Layout behält und der fixierte Knopf nur mit Haken erscheint, dann einmal je Seite unten links;
- zieht er mit Shift (gedrückt nach der Maustaste) und ohne, wechselt zu „Alle Seiten gleich“, zieht dort an Seite 3 und prüft alle Seiten, wechselt zurück zu „Jede Seite einzeln“ und prüft, dass die Einzelwerte wieder gelten;
- koppelt er links und rechts, tippt links einen Wert und prüft, dass rechts mitgeht, und prüft, dass die eingepackten Schriften geladen sind und eine Seite sie nicht abrufen kann;
- läuft er auf Deutsch (Chromes Sprache `de-DE`) und prüft danach in einem zweiten Browser mit `en-US` die englischen Texte, das englische Zahlenformat und dass weder ein deutsches Wort noch ein roher Schlüssel stehen bleibt (Bild `editor-en.png`);
- druckt er per `page.pdf()` und vergleicht Seitenzahl, Format und die Lage der ersten Zeile.

Bildschirmfotos landen in `tests/out/` (`editor.png`, `fixed.png` im Modus „Alle Seiten gleich“).

## Paket für den Chrome Web Store

```bash
tools/package.py                       # dist/varimargo-<version>.zip aus der Version in manifest.json
tools/package.py --set-version 0.2.0   # Version vorher in manifest.json setzen
```

Ins Paket kommt nur, was die Liste in `tools/package.py` erlaubt (Manifest, `LICENSE`, `_locales/`, `src/`, `vendor/paged.min.js` mit Lizenz, Schriften mit Lizenzen, Icons); jede Datei, die Manifest oder Service Worker nennen, muss darin sein. Stand 0.1.0: 33 Dateien, rund 515 KB. Die Datei lädt man im Developer Dashboard des Stores hoch; jede neue Fassung braucht eine höhere Version.

Beschreibungen in beiden Sprachen, Begründungen der Berechtigungen und die übrigen Angaben für das Dashboard stehen in [store/listing.md](store/listing.md).

## Store-Bilder

`store/images/de/` und `store/images/en/` enthalten je fünf Screenshots (1280 × 800) und die kleine Werbekachel (440 × 280) als JPEG, wie der Store sie verlangt (ohne Transparenz). Gewählt am 03.12.2026 aus zwei Runden mit 34 Entwürfen, in dieser Reihenfolge:

1. **Fächer:** drei echte Druckseiten mit ihren Rändern, „Jede Seite ihr eigener Rand.“
2. **Lupe** auf den Hinweis beim Ziehen, „Millimetergenau ziehen.“
3. **Duoton** mit farbiger Lupe auf den Prüfbogen, „Werte tippen, Ränder koppeln.“
4. **Lupe** auf den Umschalter, „Oder alle Seiten gleich.“
5. **Fächer:** „Drucken oder als PDF sichern.“

Die Kachel ist ein Verlauf von Magenta nach Dunkelmagenta mit der Wortmarke und „Druckränder je Seite“. Die erste Aussage steht vorn, weil der Store das erste Bild am größten zeigt; „Hell und dunkel“ fiel heraus, weil ein Fächer weißer Druckseiten die dunkle Oberfläche nicht zeigt.

Die Bilder sind keine Montagen aus Entwürfen: `store/build.sh` (Docker, auf dem gang-hub mit `DOCKER_CONTEXT=rootless`) baut das Paket, öffnet eine erfundene Backblog-Seite (`store/site.py`, „Krume & Kruste“ / „Crumb & Crust“) in Chromium, startet Varimargo und nimmt den Editor auf (`store/capture.py`, dabei auch die Lage von Hinweis, Prüfbogen und Umschalter). `store/compose.py` setzt daraus die Bilder mit den Texten beider Sprachen, `store/render.py` rendert sie. Nach einer Änderung der Oberfläche reicht ein neuer Lauf; die Ergebnisse gehören ins Repo, Zwischenstände (`store/out/`) nicht.

## Datenschutzerklärung

`docs/datenschutz.html` und `docs/privacy.html` sind die Datenschutzerklärung auf Deutsch und Englisch, `docs/index.html` verweist auf beide. Sie sollen über GitHub Pages unter `https://varimargo.com/datenschutz.html` und `…/privacy.html` erscheinen (in den Einstellungen des Repos: Pages, „Deploy from a branch“, `main`, Ordner `/docs`; die eigene Domain steht in `docs/CNAME`); die englische Adresse kommt ins Developer Dashboard des Stores. Die Seiten laden nichts von fremden Servern: Schriften und Icon liegen in `docs/`.

Ändert sich, was Varimargo liest, speichert, lädt oder an Berechtigungen braucht, ändern sich beide Seiten im selben Branch, samt Datum unter der Überschrift.

## Handbuch

`manual/de/README.md` und `manual/en/README.md` sind das Handbuch. GitHub zeigt sie beim Öffnen des Ordners direkt an, und aus denselben Dateien entstehen die PDFs `docs/varimargo-handbuch.pdf` und `docs/varimargo-manual.pdf`.

```bash
manual/build.sh          # Bilder aus der verpackten Erweiterung und beide PDFs (Docker)
manual/build.sh --text   # nur die PDFs, wenn sich nur der Text geändert hat
```

- **Ablauf:** `capture.py` nimmt die Bilder im echten Editor auf, Pandoc liest das Markdown (`filter.lua`), Typst setzt es (`manual.typ`). Ein Ersatz für eine fehlende Schrift bricht den Bau ab.
- **Hinweise** stehen im Markdown als `> [!NOTE]`, `> [!TIP]` oder `> [!IMPORTANT]`. GitHub zeigt sie als Kasten, das PDF als Randnotiz. Kurz halten: Der Rand fasst etwa sechs Zeilen.
- **Namen von Bedienelementen** sind fett (im PDF in der Schrift der Oberfläche), Tasten in `<kbd>`.
- **Satz:** A4, EB Garamond mit Mediävalziffern, breiter Außenrand mit Seitenzahl und Randnotizen wie in Varimargo selbst. Das Titelblatt zeigt seine eigenen Ränder in Millimetern. Nach größeren Textänderungen die Seiten ansehen: Die Bildgrößen sind so gewählt, dass Kapitel gut umbrechen.
