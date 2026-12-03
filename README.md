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
   Beim allerersten Mal fragt Margo, ob du einverstanden bist, dass es die Seite liest und Ränder speichert (Vorgabe des Chrome Web Store).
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
   - Der Knopf „–“ klappt den Prüfbogen ein, etwa in schmalen Fenstern. Passt die Seitenzahl nicht neben die Seite (schmales Fenster, breites Papier, Querformat), steht sie darüber; Margo misst das nach jedem Umbruch und beim Ändern der Fenstergröße.
6. **Drucken …** öffnet Chromes Druckdialog. Dort einstellen:
   - Ränder **„Standard“** (die Ränder stecken schon in den Seiten)
   - Skalierung **100 %**
   - „Hintergrundgrafiken“ nach Wunsch

   Ziel „Als PDF speichern“ ergibt ein PDF.
7. **Schließen** lädt die Seite neu, wie sie vorher war.

Die Einstellungen werden samt Modus und Kopplung je Adresse gespeichert (`chrome.storage.local`). Beim nächsten Aufruf derselben Seite sind sie wieder da. In Inkognito-Fenstern speichert Margo nichts. „Alles löschen, was Margo gespeichert hat“ unten im Prüfbogen entfernt die Einstellungen aller Adressen, die Zustimmung und erteilte Zugriffe auf andere Server (zweiter Klick bestätigt).

**Sprache:** Margo spricht die Sprache von Chromes Oberfläche, Deutsch oder Englisch; jede andere bekommt Englisch. Zahlen schreibt es nach derselben Sprache (17,5 mm bzw. 17.5 mm).

**Ränder gehören zur Seitennummer, nicht zum Inhalt.** Hat Seite 5 eigene Ränder und rückt durch eine Änderung auf Seite 2 anderer Text auf Seite 5, behält Seite 5 ihre Ränder. Am besten von vorn nach hinten arbeiten.

## Typografie

EB Garamond für Marke, Seitenzahlen und die Werte im Prüfbogen, IBM Plex Sans für Bedienung und Beschriftungen: Buchgestaltung und Messwerkzeug, also das, was Margo tut. Gewählt am 02.12.2026 aus zehn Paarungen mit gleichem Aufbau.

- Beide Schriften liegen als woff2 in `fonts/` (Latin und Latin-Ext, zusammen etwa 370 KB), mit ihren Lizenzen (SIL Open Font License, `fonts/OFL-*.txt`).
- Margo lädt sie mit der FontFace-Schnittstelle und meldet sie unter eigenen Namen an („Margo Garamond“, „Margo Plex“). So kann weder die Content-Security-Policy einer Seite sie blockieren noch eine Schrift der Seite sie überdecken. Die Bytes holt der Editor beim Service Worker; die Dateien sind nicht `web_accessible`, eine Seite kann also nicht an ihnen erkennen, dass Margo installiert ist. Fehlen sie, greifen Georgia und die Systemschrift.
- Überall Versal- und Tabellenziffern, damit Werte beim Ändern stehen bleiben.

## Wie es funktioniert

- **Texte:** Alle Texte der Oberfläche, die Beschreibung und der Tooltip des Symbols stehen in `_locales/de/messages.json` und `_locales/en/messages.json` (Chromes `chrome.i18n`, `default_locale` ist `en`). Der Editor holt sie mit `msg(schlüssel, …)`; `$1`, `$2` sind Einsetzungen. Wo ein Text HTML enthält (`hint`, `titlePage`), steht das in der englischen Datei unter `description`. Einzahl und Mehrzahl sind eigene Schlüssel (`statusPagesOne`, `statusPages`). `tools/package.py` bricht ab, wenn den Sprachen Schlüssel fehlen, die Einsetzungen nicht übereinstimmen, ein im Code genannter Schlüssel fehlt oder einer unbenutzt ist.
- **Berechtigungen:** nur `activeTab`, `scripting` und `storage`. Der Klick auf das Symbol gibt Margo Zugriff auf diesen einen Tab; Zugriff auf alle Adressen verlangt die Erweiterung nicht. Das optionale Recht (`optional_host_permissions`) nennt zwar `<all_urls>`, gefragt wird aber nur nach einzelnen Servern; ob der Store deswegen länger prüft, ist offen.
- `src/background.js` (Service Worker): Der Klick auf das Symbol spielt `vendor/paged.min.js` (Paged.js 0.4.3 minimiert, 503 statt 921 KB) und `src/editor.js` in den Tab ein. Der Service Worker liefert dem Editor die Schriften und lädt Stylesheets fremder Herkunft, die die Seite selbst nicht lesen darf, ohne Cookies (`credentials: "omit"`).
- **Stylesheets anderer Server:** Erlaubt ihr Server das (CORS), liest der Editor sie selbst. Sonst holt sie der Service Worker, aber nur mit Zugriff auf diesen Server (`optional_host_permissions`). Fehlt er, zeigt die Leiste einen Hinweis mit den Servern und dem Knopf „Zugriff erlauben“. Der Knopf steckt in einer Seite der Erweiterung (`src/permission.html`) als iframe, weil Chrome optionale Rechte nur nach einem Klick in einer eigenen Seite vergibt. Auch eine Webseite kann diesen iframe einbetten; er nimmt deshalb nichts aus seiner Adresse oder von der Seite an. Der Service Worker merkt sich je Tab, nach welchen Servern gefragt werden darf, und lässt nur einzelne Server zu (kein `<all_urls>`). Er gibt außerdem nur Antworten mit dem Typ `text/css` heraus, weil die Seite die Adresse bestimmt. Nach dem Erlauben lädt der Editor die Stylesheets und bricht neu um; ohne druckt Margo ohne diese Gestaltung. Das Recht gilt für den Server dauerhaft und lässt sich in `chrome://extensions` wieder entziehen.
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
- **Zwei Fehler in Paged.js 0.4.3** umgeht `editor.js`, ohne `vendor/paged.min.js` zu ändern (die Klassen tragen dort andere Namen, der Editor erkennt sie am Inhalt ihrer Methoden):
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

Der Test baut zuerst das Paket (wie für den Store) und lädt dessen entpackten Inhalt, nicht den Arbeitsordner; fehlt dem Paket eine Datei, fällt das hier auf. Nur die Testkopie bekommt Zugriff auf `http://localhost/*`, weil ein Test nicht auf das Symbol klicken kann. Er läuft im Playwright-Image `mcr.microsoft.com/playwright/python:v1.57.0-noble` mit Chromium, öffnet `tests/site/fixture.html` und startet den Editor über dieselbe Funktion wie der Klick auf das Symbol. Stylesheets fremder Herkunft kommen von `127.0.0.1`: Port 8001 mit CORS (muss ohne Rückfrage gelten), Port 8002 ohne (muss den Hinweis „Zugriff erlauben“ zeigen). Danach:

- zieht er den oberen Rand von Seite 2 um 40 mm und prüft den Umbruch, die Leiste und das gespeicherte Ergebnis nach dem Neuladen;
- öffnet er `tests/site/builder.html` (Aufbau wie ein Seitenbaukasten) und prüft, dass die Seiten gefüllt sind, der Text im Flex-Container umbricht, die Kopfzeile ihr Layout behält und der fixierte Knopf nur mit Haken erscheint, dann einmal je Seite unten links;
- zieht er mit Shift (gedrückt nach der Maustaste) und ohne, wechselt zu „Alle Seiten gleich“, zieht dort an Seite 3 und prüft alle Seiten, wechselt zurück zu „Jede Seite einzeln“ und prüft, dass die Einzelwerte wieder gelten;
- koppelt er links und rechts, tippt links einen Wert und prüft, dass rechts mitgeht, und prüft, dass die eingepackten Schriften geladen sind und eine Seite sie nicht abrufen kann;
- läuft er auf Deutsch (Chromes Sprache `de-DE`) und prüft danach in einem zweiten Browser mit `en-US` die englischen Texte, das englische Zahlenformat und dass weder ein deutsches Wort noch ein roher Schlüssel stehen bleibt (Bild `editor-en.png`);
- druckt er per `page.pdf()` und vergleicht Seitenzahl, Format und die Lage der ersten Zeile.

Bildschirmfotos landen in `tests/out/` (`editor.png`, `fixed.png` im Modus „Alle Seiten gleich“).

## Paket für den Chrome Web Store

```bash
tools/package.py                       # dist/margo-<version>.zip aus der Version in manifest.json
tools/package.py --set-version 0.2.0   # Version vorher in manifest.json setzen
```

Ins Paket kommt nur, was die Liste in `tools/package.py` erlaubt (Manifest, `LICENSE`, `_locales/`, `src/`, `vendor/paged.min.js` mit Lizenz, Schriften mit Lizenzen, Icons); jede Datei, die Manifest oder Service Worker nennen, muss darin sein. Stand 0.1.0: 22 Dateien, 502 KB. Die Datei lädt man im Developer Dashboard des Stores hoch; jede neue Fassung braucht eine höhere Version.

Beschreibungen in beiden Sprachen, Begründungen der Berechtigungen und die übrigen Angaben für das Dashboard stehen in [store/listing.md](store/listing.md).

## Store-Bilder

`store/images/de/` und `store/images/en/` enthalten je fünf Screenshots (1280 × 800) und die kleine Werbekachel (440 × 280) als JPEG, wie der Store sie verlangt (ohne Transparenz). Gewählt am 03.12.2026 aus zwei Runden mit 34 Entwürfen, in dieser Reihenfolge:

1. **Fächer:** drei echte Druckseiten mit ihren Rändern, „Jede Seite ihr eigener Rand.“
2. **Lupe** auf den Hinweis beim Ziehen, „Millimetergenau ziehen.“
3. **Duoton** mit farbiger Lupe auf den Prüfbogen, „Werte tippen, Ränder koppeln.“
4. **Lupe** auf den Umschalter, „Oder alle Seiten gleich.“
5. **Fächer:** „Drucken oder als PDF sichern.“

Die Kachel ist ein Verlauf von Magenta nach Dunkelmagenta mit der Wortmarke und „Druckränder je Seite“. Die erste Aussage steht vorn, weil der Store das erste Bild am größten zeigt; „Hell und dunkel“ fiel heraus, weil ein Fächer weißer Druckseiten die dunkle Oberfläche nicht zeigt.

Die Bilder sind keine Montagen aus Entwürfen: `store/build.sh` (Docker, auf dem gang-hub mit `DOCKER_CONTEXT=rootless`) baut das Paket, öffnet eine erfundene Backblog-Seite (`store/site.py`, „Krume & Kruste“ / „Crumb & Crust“) in Chromium, startet Margo und nimmt den Editor auf (`store/capture.py`, dabei auch die Lage von Hinweis, Prüfbogen und Umschalter). `store/compose.py` setzt daraus die Bilder mit den Texten beider Sprachen, `store/render.py` rendert sie. Nach einer Änderung der Oberfläche reicht ein neuer Lauf; die Ergebnisse gehören ins Repo, Zwischenstände (`store/out/`) nicht.

## Datenschutzerklärung

`docs/datenschutz.html` und `docs/privacy.html` sind die Datenschutzerklärung auf Deutsch und Englisch, `docs/index.html` verweist auf beide. Sie sollen über GitHub Pages unter `https://decaswift.github.io/margo/datenschutz.html` und `…/privacy.html` erscheinen (in den Einstellungen des Repos: Pages, „Deploy from a branch“, `main`, Ordner `/docs`); die englische Adresse kommt ins Developer Dashboard des Stores. Die Seiten laden nichts von fremden Servern: Schriften und Icon liegen in `docs/`.

Ändert sich, was Margo liest, speichert, lädt oder an Berechtigungen braucht, ändern sich beide Seiten im selben Branch, samt Datum unter der Überschrift.

## Lizenz

Copyright (C) 2026 DecaSwift UG (haftungsbeschränkt). Margo steht unter der GNU General Public License, Version 3 (SPDX: `GPL-3.0-only`, Text in [LICENSE](LICENSE)). Mitgeliefert und unter eigener Lizenz: Paged.js 0.4.3 (MIT, `vendor/PAGEDJS-LICENSE.md`, Quelltext im npm-Paket `pagedjs`), EB Garamond und IBM Plex Sans (SIL Open Font License, `fonts/OFL-*.txt`).
