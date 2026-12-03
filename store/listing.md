# Eintrag im Chrome Web Store

Alles, was das [Developer Dashboard](https://chrome.google.com/webstore/devconsole) abfragt, zum Kopieren. Grundlage: die Seiten [Listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), [Privacy](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) und die [FAQ zu Nutzerdaten](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), gelesen am 03.12.2026. Ändert sich Varimargo, ändert sich diese Datei mit.

Name und Kurzbeschreibung kommen aus dem Paket (`extName`, `extDescription` in `_locales/`), nicht aus dem Dashboard.

## Store listing

| Feld | Wert |
|---|---|
| Category | die Kategorie für Werkzeuge (`Tools`, wenn es sie so gibt) |
| Language | English; Deutsch als zweite Sprache oben im Auswahlfeld |
| Screenshots | `store/images/en/screenshot-1.jpg` bis `-5.jpg`, für Deutsch die aus `store/images/de/` |
| Small promo tile | `store/images/en/promo-tile.jpg` (lässt sich nicht übersetzen, deshalb die englische) |
| Homepage URL | `https://github.com/decaswift/varimargo` |
| Support URL | `https://github.com/decaswift/varimargo/issues` |
| Mature content | nein |

### Beschreibung, English

```text
Varimargo lets you drag the print margins of every page separately.

Chrome's print dialog knows one set of margins for the whole document. Varimargo lays the web page out as print pages first. Then you drag the top, bottom, left or right margin of any page, and the text reflows onto the following pages as soon as you let go.

HOW IT WORKS
1. Open the page you want to print and click the Varimargo icon.
2. Drag the dashed lines on a page, or type the values in millimetres.
3. Click "Print …" and use Chrome's own print dialog, on paper or as a PDF.

WHAT ELSE IT DOES
• Couple opposite margins so that they change together.
• Apply one page's margins to all following pages.
• Switch to one set of margins for all pages and back.
• A3, A4, A5, Letter and Legal, portrait or landscape.
• Remembers your margins for each page you have edited.

WHAT IT DOES NOT DO
Varimargo works on web pages, not on PDF files. It lays pages out itself, so the result can differ from Chrome's own print.

PRIVACY
Everything happens in your browser. Varimargo has no account, no analytics and no ads, and sends neither page content nor settings to anyone.

Varimargo is open source (GPL-3.0): https://github.com/decaswift/varimargo
```

### Beschreibung, Deutsch

```text
Mit Varimargo ziehst du die Druckränder jeder Seite einzeln.

Chromes Druckdialog kennt nur einen Satz Ränder für das ganze Dokument. Varimargo setzt die Webseite zuerst in Druckseiten. Dann ziehst du den oberen, unteren, linken oder rechten Rand einer Seite, und beim Loslassen fließt der Text auf die folgenden Seiten weiter.

SO GEHT ES
1. Öffne die Seite, die du drucken willst, und klicke auf das Varimargo-Symbol.
2. Ziehe die gestrichelten Linien einer Seite oder tippe die Werte in Millimetern.
3. Klicke auf „Drucken …“ und nutze Chromes eigenen Druckdialog, auf Papier oder als PDF.

WAS VARIMARGO NOCH KANN
• Gegenüberliegende Ränder koppeln, damit sie sich gemeinsam ändern.
• Die Ränder einer Seite für alle folgenden übernehmen.
• Auf einen Satz Ränder für alle Seiten umschalten und wieder zurück.
• A3, A4, A5, Letter und Legal, hoch oder quer.
• Sich deine Ränder für jede bearbeitete Seite merken.

WAS VARIMARGO NICHT KANN
Varimargo arbeitet mit Webseiten, nicht mit PDF-Dateien. Es setzt die Seiten selbst, das Ergebnis kann also von Chromes eigenem Druck abweichen.

DATENSCHUTZ
Alles geschieht in deinem Browser. Varimargo hat keine Konten, keine Statistik und keine Werbung und schickt weder Seiteninhalte noch Einstellungen an andere.

Varimargo ist Open Source (GPL-3.0): https://github.com/decaswift/varimargo
```

## Privacy practices

**Single purpose description**

```text
Varimargo lets the user set the print margins of each page of a web page separately and then print it.
```

**Permission justification**

| Permission | Text |
|---|---|
| activeTab | `Gives Varimargo access to the tab in which the user clicks its icon, so that it can lay out that page for printing. Varimargo does nothing in other tabs.` |
| scripting | `Loads the margin editor into that tab after the click. All scripts are part of the package.` |
| storage | `Keeps the user's margin settings on the device, so that they are there again the next time the same page is printed.` |
| Host permission (optional, `<all_urls>`) | `Not granted at installation. Some pages keep their stylesheets on another server that does not allow them to be read. Without them the printout lacks colours and fonts. Varimargo then names that server and asks for access to it alone, after a click by the user. The pattern is broad only because any server can be the one; Varimargo never requests all websites. It reads text/css responses only, without cookies.` |

**Remote code:** „No, I am not using remote code“. Paged.js und die Schriften liegen im Paket.

**Data usage:** Google zählt auch, was nur auf dem Gerät verarbeitet oder gespeichert wird. Anzukreuzen sind deshalb die Arten für **Inhalte von Websites** (Varimargo liest die Seite, um sie zu setzen) und für den **Webverlauf** (die Adresse der Seite ist der Schlüssel der gespeicherten Ränder). Die genauen Bezeichnungen stehen nur im Dashboard. Die drei Zusicherungen darunter (kein Verkauf, keine fremden Zwecke, keine Kreditwürdigkeit) treffen zu.

**Privacy policy URL:** `https://varimargo.com/privacy.html` (erst eintragen, wenn GitHub Pages eingeschaltet ist und die Seite lädt)

## Konto und Händlerangaben

- Einmalige Anmeldegebühr und Bestätigung in zwei Schritten für das Google-Konto.
- Trader oder Non-Trader muss jeder selbst angeben. Ein Trader nennt Name, Anschrift und eine **Telefonnummer**; alles steht öffentlich unten im Eintrag, die Nummer wird per SMS bestätigt. Vorher festlegen, welche Nummer der Firma das sein soll.

## Vor jedem Hochladen

1. `tests/run.sh` endet mit `all passed`.
2. `tools/package.py --set-version <höher>`, dann `dist/varimargo-<version>.zip` hochladen.
3. Hat sich die Oberfläche geändert: `store/build.sh`, neue Bilder hochladen.
4. Hat sich geändert, was Varimargo liest, speichert oder lädt: diese Datei und beide Datenschutzseiten anpassen.
