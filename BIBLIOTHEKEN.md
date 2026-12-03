# Verwendete Bibliotheken und Begründung

Die Anwendung kommt ohne Frontend-Framework aus (kein React, Angular, Vue).
Oberfläche, Zustandsverwaltung, Datenabruf und Interaktion sind in reinem
JavaScript (ES-Module) geschrieben. Nur für die Karte und die Diagramme werden
zwei spezialisierte Bibliotheken eingesetzt, wie es die Aufgabenstellung erlaubt.

| Bibliothek | Version | Zweck | Einbindung |
|---|---|---|---|
| [Leaflet](https://leafletjs.com/) | 1.9.4 | Interaktive Karte | CDN unpkg.com, mit Integritätsprüfung (SRI) |
| [Chart.js](https://www.chartjs.org/) | 4.4.7 | Diagramme | CDN jsdelivr.net |

Beide Bibliotheken stehen unter der MIT-Lizenz. Die Hintergrundkarte stammt von
OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL); die Namensnennung ist in der Karte eingeblendet.

## Leaflet – Kartenbibliothek

**Wofür:** Darstellung der Unfallorte als Punkte auf einer interaktiven Karte
(verschieben, zoomen), Popup mit den Details eines Unfalls, Legende.

**Warum Leaflet:**

- **Schlank und auf genau diesen Zweck zugeschnitten.** Leaflet ist mit rund
  40 KB eine der kleinsten verbreiteten Kartenbibliotheken. Alles, was das
  Dashboard braucht – Kachelkarte, Punkte, Popups, Ereignisse beim
  Verschieben – ist ohne Zusatzmodule enthalten.
- **Arbeitet direkt mit WGS 84.** Die Koordinaten im Datensatz (`XGCSWGS84`,
  `YGCSWGS84`) können ohne Umrechnung verwendet werden.
- **Canvas-Darstellung für viele Punkte.** Mit `preferCanvas: true` werden die
  Unfallpunkte auf eine einzige Zeichenfläche gemalt statt als tausende
  einzelne SVG-Elemente. So bleiben bis zu 8.000 Punkte im Ausschnitt flüssig.
- **Ereignis `moveend`.** Nach jeder Kartenbewegung lädt das Frontend nur die
  Unfälle im sichtbaren Ausschnitt nach (Bounding Box an `api/punkte.php`).
- **Kein API-Schlüssel nötig.** OpenStreetMap-Kacheln sind frei nutzbar, die
  Anwendung ist damit ohne Registrierung demonstrierbar.
- **Gut dokumentiert und in der Lehre verbreitet.**

**Verworfene Alternativen:**

- *OpenLayers:* deutlich mächtiger (Projektionen, OGC-Dienste), für reine
  Punktdarstellung aber unnötig groß und komplexer in der Bedienung.
- *Mapbox GL JS / MapLibre GL:* Vektorkarten mit WebGL, benötigen eigene
  Kartenstile bzw. bei Mapbox einen API-Schlüssel. Für die Aufgabe überdimensioniert.
- *Google Maps:* API-Schlüssel und Nutzungsbedingungen, nicht frei.

## Chart.js – Diagrammbibliothek

**Wofür:** die drei Balkendiagramme „Unfälle nach Jahr“, „nach Uhrzeit“ und
„nach Unfalltyp“.

**Warum Chart.js:**

- **Fertige, gut lesbare Diagrammtypen.** Balkendiagramme (senkrecht und
  waagerecht), Achsen, Tooltips und Animationen sind eingebaut. Es muss nur
  festgelegt werden, welche Daten angezeigt werden.
- **Einfache Interaktion.** Über `onClick` liefert Chart.js den angeklickten
  Balken. Damit ist die geforderte direkte Interaktion umgesetzt: Ein Klick auf
  einen Balken setzt den passenden Filter, und Karte, Tabelle und Kennzahlen
  aktualisieren sich.
- **Daten austauschen ohne Neuaufbau.** Bei jeder Filteränderung werden nur die
  Werte und Farben ersetzt (`chart.update()`), die Diagramme bleiben bestehen.
- **Canvas-basiert und schnell**, responsiv bei unterschiedlichen Fensterbreiten.
- **Deutsche Zahlenformate** lassen sich über eigene Formatierungsfunktionen
  (`Intl.NumberFormat('de-DE')`) für Achsen und Tooltips einbinden.

**Verworfene Alternativen:**

- *D3.js:* sehr flexibel, aber eine Low-Level-Bibliothek. Achsen, Tooltips und
  Interaktion müssten selbst programmiert werden – viel Aufwand für Standarddiagramme.
- *Apache ECharts / Highcharts:* sehr umfangreich; Highcharts ist zudem für
  viele Einsatzzwecke lizenzpflichtig.
- *Plotly.js:* mehrere MB groß, für drei Balkendiagramme unverhältnismäßig.

## Hinweis zur Einbindung

Beide Bibliotheken werden über ein CDN geladen. Für die Demonstration ist daher
eine Internetverbindung nötig. Das gilt ohnehin, weil die Hintergrundkarte von
OpenStreetMap geladen wird. Fehlen die Bibliotheken, zeigt die Anwendung eine
verständliche Fehlermeldung statt einer leeren Seite.
