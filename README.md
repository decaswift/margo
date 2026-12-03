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

## Grenzen

- **Keine Live-Ansicht des Umbruchs während des Ziehens:** Während man zieht, bewegt sich nur der Satzspiegel. Der Text bricht erst beim Loslassen um. Das dauert je nach Länge der Seite etwa eine bis einige Sekunden (Wikipedia-Artikel mit 24 Seiten: 2,4 s).
- **Nur echte Webseiten:** Chromes PDF-Betrachter, `chrome://`-Seiten und der Chrome Web Store lassen keine Erweiterung zu. Für fertige PDF-Dateien taugt das Werkzeug nicht.
- **Andere Darstellung als in Chromes eigenem Druck:** Paged.js setzt die Seite selbst, das Ergebnis kann vom Druck ohne Erweiterung abweichen. Typische Ursachen:
  - Selektoren wie `body > main`, weil der Inhalt in den Seiten-Containern von Paged.js steckt
  - `position: fixed`; Paged.js wiederholt solche Elemente auf jeder Seite, wie Chrome beim Drucken
  - Inhalte, die erst beim Scrollen nachladen. Vorher einmal ganz nach unten scrollen.
- **Kein Shadow DOM:** Was eine Seite in Web Components (Shadow DOM) zeichnet, fehlt im Schnappschuss.
- **Stylesheets hinter einer Anmeldung:** Fremde Stylesheets lädt Margo ohne Cookies; liegen sie hinter einer Anmeldung, fehlen sie.

## Lizenz

Copyright (C) 2026 DecaSwift UG (haftungsbeschränkt). Margo steht unter der GNU General Public License, Version 3 (SPDX: `GPL-3.0-only`, Text in [LICENSE](LICENSE)). Mitgeliefert und unter eigener Lizenz: Paged.js 0.4.3 (MIT, `vendor/PAGEDJS-LICENSE.md`, Quelltext im npm-Paket `pagedjs`), EB Garamond und IBM Plex Sans (SIL Open Font License, `fonts/OFL-*.txt`).

## Entwickeln

Aufbau, Tests und Werkzeuge: [ENTWICKLUNG.md](ENTWICKLUNG.md).
