// Interaktive Karte mit Leaflet (global als window.L geladen)
//
// Nach jedem Verschieben oder Zoomen meldet die Karte ihren Ausschnitt an den
// gemeinsamen Zustand (zustand.js). Dadurch laden alle Ansichten neu, auch die
// Karte selbst. Wenige Unfälle erscheinen einzeln, viele fasst das Backend zu
// Gruppen zusammen, die hier als große Punkte mit Anzahl gezeichnet werden.

import { DEUTSCHLAND, KARTE_START, KARTE_ZOOM_UNFALL, KATEGORIE_FARBEN, KARTE_VERZOEGERUNG } from './config.js';
import { Lader, holeJson, istAbbruch } from './api.js';
import { detailsHtml, gruppeHtml } from './details.js';
import { html, zahl, panelLaedt, panelFehler, wenigBewegung } from './hilfen.js';
import { setzeAusschnitt } from './zustand.js';

let karte;
let punkteEbene;
let panel;
let overlay;
let letzterFilter = '';
let gruppiert = false; // zeigt die Karte gerade große Punkte?
let verzoegerung = null;
const lader = new Lader();

export function karteAufbauen(element, metadaten) {
    panel = element.closest('.panel');
    overlay = document.getElementById('karte-overlay');

    karte = L.map(element, { preferCanvas: true, minZoom: 5, maxZoom: 18 })
        .setView(KARTE_START.zentrum, KARTE_START.zoom);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
    }).addTo(karte);

    punkteEbene = L.layerGroup().addTo(karte);

    // Legende
    const legende = L.control({ position: 'bottomright' });
    legende.onAdd = () => {
        const div = L.DomUtil.create('div', 'legende');
        div.innerHTML = metadaten.kategorien
            .map((k) => `<div><span style="background:${KATEGORIE_FARBEN[k.id]}"></span>${html(k.bezeichnung)}</div>`)
            .join('');
        return div;
    };
    legende.addTo(karte);

    document.getElementById('ganz-deutschland').addEventListener('click', () => {
        karte.closePopup();
        karte.fitBounds(DEUTSCHLAND);
    });

    // Größe folgt dem Seitenlayout (Fensterbreite, ein-/ausgeblendete Filter)
    new ResizeObserver(() => karte.invalidateSize()).observe(element);

    karte.on('moveend', () => {
        clearTimeout(verzoegerung);
        verzoegerung = setTimeout(ausschnittMelden, KARTE_VERZOEGERUNG);
    });
    ausschnittMelden();
}

/** Teilt allen Ansichten mit, welcher Bereich gerade zu sehen ist */
function ausschnittMelden() {
    const b = karte.getBounds();
    setzeAusschnitt({
        west: b.getWest().toFixed(5),
        ost: b.getEast().toFixed(5),
        sued: b.getSouth().toFixed(5),
        nord: b.getNorth().toFixed(5),
    });
}

export function karteZuruecksetzen() {
    karte.closePopup();
    karte.setView(KARTE_START.zentrum, KARTE_START.zoom);
}

/** Wird bei jedem neuen Filter oder Kartenausschnitt aufgerufen */
export async function karteAktualisieren(parameter) {
    // Bei neuem Filter das Popup schließen: Der gezeigte Unfall passt evtl. nicht mehr dazu.
    // Beim bloßen Verschieben der Karte bleibt es offen.
    const { west, ost, sued, nord, ...filter } = parameter;
    if (JSON.stringify(filter) !== letzterFilter) karte.closePopup();
    letzterFilter = JSON.stringify(filter);

    panelLaedt(panel, true);
    try {
        const antwort = await lader.laden('punkte.php', { ...parameter, zoom: karte.getZoom() });
        panelFehler(panel, null);
        zeichnen(antwort);
    } catch (e) {
        if (istAbbruch(e)) return; // neuere Anfrage läuft bereits
        punkteEbene.clearLayers();
        overlay.hidden = true;
        panelFehler(panel, 'Die Unfallorte konnten nicht geladen werden.');
    }
    panelLaedt(panel, false);
}

function zeichnen({ anzahl, punkte, gruppen }) {
    punkteEbene.clearLayers();
    overlay.hidden = anzahl > 0;
    gruppiert = gruppen.length > 0;

    // Schwere Unfälle zuletzt zeichnen, damit sie oben liegen
    punkte.sort((a, b) => b[3] - a[3]);
    for (const [id, lat, lng, kategorie] of punkte) punktZeichnen(id, lat, lng, kategorie);

    const groesste = Math.max(...gruppen.map((g) => g.anzahl));
    for (const g of gruppen) {
        if (g.anzahl === 1) punktZeichnen(g.id, g.lat, g.long, g.kategorie);
        else gruppeZeichnen(g, groesste);
    }
}

/** Ein einzelner Unfall: kleiner Punkt in der Farbe der Unfallschwere */
function punktZeichnen(id, lat, lng, kategorie) {
    L.circleMarker([lat, lng], {
        radius: kategorie === 1 ? 7 : 5,
        color: '#fff',
        weight: 0.8,
        fillColor: KATEGORIE_FARBEN[kategorie],
        fillOpacity: 0.9,
    })
        .on('click', () => detailsZeigen(id, [lat, lng]))
        .addTo(punkteEbene);
}

/** Mehrere Unfälle: großer Punkt mit Anzahl. Die Fläche wächst mit der Anzahl (daher die Wurzel). */
function gruppeZeichnen(gruppe, groesste) {
    const text = zahl(gruppe.anzahl);
    const platzFuerText = 10 + text.length * 6;
    const groesse = Math.round(Math.max(24, platzFuerText, 58 * Math.sqrt(gruppe.anzahl / groesste)));

    L.marker([gruppe.lat, gruppe.long], {
        icon: L.divIcon({ className: 'gruppe', html: text, iconSize: [groesse, groesse] }),
        title: `${text} Unfälle`,
        zIndexOffset: -10 * groesse, // kleine Kreise liegen über großen und bleiben lesbar
    })
        .on('click', () => gruppeZeigen(gruppe))
        .addTo(punkteEbene);
}

/** Popup mit den Zahlen einer Gruppe und einem Knopf zum Heranzoomen */
function gruppeZeigen(gruppe) {
    const position = [gruppe.lat, gruppe.long];
    const inhalt = document.createElement('div');
    inhalt.innerHTML = gruppeHtml(gruppe);
    const popup = L.popup({ maxWidth: 340 }).setLatLng(position).setContent(inhalt).openOn(karte);

    inhalt.querySelector('button').addEventListener('click', () => karte.setView(position, karte.getZoom() + 2));
    karte.once('zoomstart', () => karte.closePopup(popup)); // nach dem Zoomen gibt es andere Gruppen
}

/** Popup mit den Details eines Unfalls öffnen (auch aus der Tabelle aufgerufen) */
export async function detailsZeigen(id, position) {
    const popup = L.popup({ maxWidth: 340 })
        .setLatLng(position)
        .setContent('<p>Details werden geladen …</p>')
        .openOn(karte);
    try {
        const unfall = await holeJson('unfall.php', { id });
        popup.setContent(detailsHtml(unfall));
    } catch (e) {
        popup.setContent(`<p class="panel__fehler">${html(e.message)}</p>`);
    }
}

/** Zu einem Unfall springen und seine Details zeigen (Klick in der Tabelle) */
export function zuUnfallSpringen(id, lat, lng) {
    const ruhig = wenigBewegung();
    panel.scrollIntoView({ behavior: ruhig ? 'auto' : 'smooth', block: 'start' });

    // Einzelpunkte sind schon sichtbar: Ausschnitt (und damit die Tabelle) möglichst nicht verändern
    if (!gruppiert) {
        detailsZeigen(id, [lat, lng]);
        return;
    }
    karte.once('moveend', () => detailsZeigen(id, [lat, lng]));
    karte.flyTo([lat, lng], Math.max(karte.getZoom(), KARTE_ZOOM_UNFALL), { duration: 0.8, animate: !ruhig });
}
