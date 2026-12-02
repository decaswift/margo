# Margo: Druckränder je Seite in Chrome

Margo (lateinisch *margo*, der Rand) ist eine Chrome-Erweiterung, mit der man beim Drucken einer Webseite die Ränder **jeder Seite einzeln** mit der Maus zieht. Der Text bricht dabei neu um: Mehr Rand oben auf Seite 2 schiebt Inhalt auf Seite 3. Gedruckt wird danach über Chromes eigenen Druckdialog, auf Papier oder als PDF.

Chrome selbst kennt nur Ränder für das ganze Dokument („Benutzerdefiniert“ im Druckdialog); CSS könnte Seiten einzeln ansprechen (`@page :nth(3)`), Chrome unterstützt das aber nicht. Die Erweiterung umbricht die Seite deshalb selbst mit [Paged.js](https://pagedjs.org) 0.4.3 (MIT, `vendor/`), das `:nth()` beherrscht, und zeigt das Ergebnis als Seitenvorschau.

## Installieren

1. Repo klonen: `git clone git@github.com:decaswift/margo.git`.
2. In Chrome `chrome://extensions` öffnen und rechts oben den **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** und den Ordner des Repos wählen.
4. Das Puzzle-Symbol in der Leiste öffnen und „Margo“ anheften.

Nach einem `git pull` auf `chrome://extensions` bei der Erweiterung auf ↻ klicken.

## Benutzen

Die Oberfläche heißt intern „Marginalie“: oben eine schlanke Leiste, rechts ein Prüfbogen, links neben jeder Seite ihre Nummer wie eine Randnotiz im Buch. Hell und dunkel richten sich nach der Systemeinstellung.

1. Die Seite öffnen, die gedruckt werden soll, und auf das Symbol der Erweiterung klicken.
2. Die Seite wird umbrochen; rechts oben steht, wie viele Seiten es sind. Jede Seite zeigt ihren Satzspiegel gestrichelt und in jedem Rand dessen Wert in mm. Werte, die vom Standard abweichen, sind magenta; beim Ziehen sind die gerade geänderten Werte magenta hinterlegt.
3. **Ränder gelten für** (Umschalter oben):
   - **Jede Seite einzeln:** Jede Seite hat ihre eigenen Ränder. Das ist der Standard.
   - **Alle Seiten gleich:** Ein Satz Ränder für alle Seiten, wie in Chromes Druckdialog. Die Einzelwerte bleiben gespeichert, wirken aber nicht; oben steht, wie viele ruhen. Zurück auf „Jede Seite einzeln“ gelten sie wieder.
4. **Ziehen:** Die gestrichelte Linie oben, unten, links oder rechts einer Seite verschieben. Ein Hinweis zeigt den Wert in mm, beim Loslassen wird neu umbrochen. Esc bricht ab, ein Doppelklick auf eine Linie setzt sie auf den Standard zurück.
5. **Prüfbogen** (rechts): Ein Klick auf eine Seite wählt sie aus. Der Prüfbogen zeigt ihre Ränder als Kastenmodell: vier Felder um eine kleine Seite, jedes Feld dort, wo sein Rand ist. Werte lassen sich dort tippen.
   - **Koppeln:** „Oben und unten gleich“ und „Links und rechts gleich“ (auch die beiden Kettenknöpfe in der kleinen Seite) verbinden gegenüberliegende Ränder; wer einen ändert, ändert den anderen mit. **Shift** beim Ziehen kehrt die Kopplung für diesen Zug um: ungekoppelt zieht Shift die Gegenseite mit, gekoppelt bleibt sie stehen. Entscheidend ist, ob Shift beim Loslassen gedrückt ist.
   - „Zurücksetzen“ nimmt die eigenen Ränder der Seite zurück, „Ab hier übernehmen“ gibt allen folgenden Seiten dieselben Ränder.
   - „Standard für alle Seiten“ klappt die Standardränder auf. Bei „Alle Seiten gleich“ sind sie das einzige Kastenmodell.
   - „Papier und Druck“: Format (A4, A5, A3, Letter, Legal), Querformat, „Fixierte Knöpfe der Website mitdrucken“ und „Eigene Ränder aller Seiten löschen“. Knöpfe und Leisten mit `position: fixed` (Cookie-, Chat- oder Barrierefreiheits-Knöpfe) lässt Margo sonst beim Drucken weg; mit dem Schalter stehen sie wie in Chromes eigenem Druck auf jeder Seite.
   - Der Knopf „–“ klappt den Prüfbogen ein, etwa in schmalen Fenstern. Unter 1180 px Fensterbreite steht die Seitenzahl über statt neben der Seite.
6. **Drucken …** öffnet Chromes Druckdialog. Dort einstellen:
   - Ränder **„Standard“** (die Ränder stecken schon in den Seiten)
   - Skalierung **100 %**
   - „Hintergrundgrafiken“ nach Wunsch

   Ziel „Als PDF speichern“ ergibt ein PDF.
7. **Schließen** lädt die Seite neu, wie sie vorher war.

Die Einstellungen werden samt Modus und Kopplung je Adresse gespeichert (`chrome.storage.local`). Beim nächsten Aufruf derselben Seite sind sie wieder da.

**Ränder gehören zur Seitennummer, nicht zum Inhalt.** Hat Seite 5 eigene Ränder und rückt durch eine Änderung auf Seite 2 anderer Text auf Seite 5, behält Seite 5 ihre Ränder. Am besten von vorn nach hinten arbeiten.

## Typografie

EB Garamond für Marke, Seitenzahlen und die Werte im Prüfbogen, IBM Plex Sans für Bedienung und Beschriftungen: Buchgestaltung und Messwerkzeug, also das, was Margo tut. Gewählt am 02.12.2026 aus zehn Paarungen mit gleichem Aufbau.

- Beide Schriften liegen als woff2 in `fonts/` (Latin und Latin-Ext, zusammen etwa 370 KB), mit ihren Lizenzen (SIL Open Font License, `fonts/OFL-*.txt`).
- Margo lädt sie mit der FontFace-Schnittstelle aus den eigenen Dateien und meldet sie unter eigenen Namen an („Margo Garamond“, „Margo Plex“). So kann weder die Content-Security-Policy einer Seite sie blockieren noch eine Schrift der Seite sie überdecken. Fehlen sie, greifen Georgia und die Systemschrift.
- Überall Versal- und Tabellenziffern, damit Werte beim Ändern stehen bleiben.

## Wie es funktioniert

- `src/background.js` (Service Worker): Der Klick auf das Symbol spielt `vendor/paged.js` und `src/editor.js` in den Tab ein. Der Service Worker lädt außerdem Stylesheets fremder Herkunft, die die Seite selbst nicht lesen darf (CORS). Dafür braucht die Erweiterung Zugriff auf alle Adressen (`host_permissions`).
- `src/editor.js` macht beim Start einen Schnappschuss der Seite:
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
  - Elemente mit `position: fixed` setzt Paged.js ohne Bezugsrahmen auf jede Seite, sie landen in der linken oberen Ecke. Margo lässt sie weg oder setzt sie (Haken „Fixierte Elemente“) in den Satzspiegel jeder Seite.
- **Zwei Fehler in Paged.js 0.4.3** umgeht `editor.js`, ohne `vendor/paged.js` zu ändern:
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
- **Anmeldung beim Laden von Stylesheets:** Der Service Worker schickt die Cookies der Seite mit (`credentials: "include"`).

## Icon

Ein Blatt in Prozess-Magenta (`#e4007c`, CMYK 0/100/0/0) mit weißem m und weißem Eselsohr, das eine dunklere Kontur (`#8d004d`) hat. Ohne Kontur verschwand die Ecke in Chromes heller Leiste. Chrome zeigt ein Icon für hell und dunkel; dieses trägt in beiden und auf den 16 meistgenutzten Themes des Stores (geprüft am 02.12.2026).

- Quelle: `icons/margo.svg`, für 16 px eine eigene Fassung mit größerer Ecke und kräftigeren Strichen (`icons/margo-16.svg`), sonst wird die Ecke dort zu einem Fleck.
- PNG in 16, 32, 48 und 128 px erzeugt `icons/render.sh` (Docker, Playwright-Image); auf dem gang-hub `DOCKER_CONTEXT=rootless icons/render.sh`.
- Gewählt aus mehreren Runden: Bei der Suche nach ähnlichen Icons unter rund 300.000 Erweiterungen des Stores war ein helles M auf einer Farbfläche in Blau, Violett und Schwarz häufig, in Magenta selten und nur bei Erweiterungen mit wenigen Nutzern.

## Entwickeln und testen

Code und Kommentare auf Englisch, Doku auf Deutsch.

```bash
tests/run.sh        # braucht Docker; auf dem gang-hub: DOCKER_CONTEXT=rootless tests/run.sh
```

Der Test läuft im Playwright-Image `mcr.microsoft.com/playwright/python:v1.57.0-noble` mit Chromium. Er lädt die Erweiterung, öffnet `tests/site/fixture.html` (dazu ein zweiter Server für ein Stylesheet fremder Herkunft) und startet den Editor über dieselbe Funktion wie der Klick auf das Symbol. Danach:

- zieht er den oberen Rand von Seite 2 um 40 mm und prüft den Umbruch, die Leiste und das gespeicherte Ergebnis nach dem Neuladen;
- öffnet er `tests/site/builder.html` (Aufbau wie ein Seitenbaukasten) und prüft, dass die Seiten gefüllt sind, der Text im Flex-Container umbricht, die Kopfzeile ihr Layout behält und der fixierte Knopf nur mit Haken erscheint, dann einmal je Seite unten links;
- zieht er mit Shift (gedrückt nach der Maustaste) und ohne, wechselt zu „Alle Seiten gleich“, zieht dort an Seite 3 und prüft alle Seiten, wechselt zurück zu „Jede Seite einzeln“ und prüft, dass die Einzelwerte wieder gelten;
- koppelt er links und rechts, tippt links einen Wert und prüft, dass rechts mitgeht, und prüft, dass die eingepackten Schriften geladen sind;
- druckt er per `page.pdf()` und vergleicht Seitenzahl, Format und die Lage der ersten Zeile.

Bildschirmfotos landen in `tests/out/` (`editor.png`, `fixed.png` im Modus „Alle Seiten gleich“).
