// Interaktive Karte mit Leaflet (global als window.L geladen)
//
// Geladen werden nur die Unfälle im sichtbaren Ausschnitt. Liegen dort mehr
// als das Backend erlaubt, wird stattdessen ein Hinweis zum Hineinzoomen
// bzw. Filtern angezeigt. Ein Klick auf einen Punkt lädt die Details.

import { KARTE_START, KARTE_ZOOM_UNFALL, KATEGORIE_FARBEN, KARTE_VERZOEGERUNG } from './config.js';
import { Lader, holeJson, istAbbruch } from './api.js';
import { detailsHtml } from './details.js';
import { html, zahl, panelLaedt, panelFehler } from './hilfen.js';

let karte;
let punkteEbene;
let panel;
let info;
let overlay;
let aktuelleParameter = {};
let verzoegerung = null;
const lader = new Lader();

export function karteAufbauen(element, metadaten) {
    panel = element.closest('.panel');
    info = document.getElementById('karte-info');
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
        div.innerHTML = '<strong>Unfallkategorie</strong>' + metadaten.kategorien
            .map((k) => `<div><span style="background:${KATEGORIE_FARBEN[k.id]}"></span>${html(k.bezeichnung)}</div>`)
            .join('');
        return div;
    };
    legende.addTo(karte);

    karte.on('moveend', () => {
        clearTimeout(verzoegerung);
        verzoegerung = setTimeout(punkteLaden, KARTE_VERZOEGERUNG);
    });
}

/** Wird bei jeder Filteränderung aufgerufen */
export function karteAktualisieren(parameter) {
    aktuelleParameter = parameter;
    clearTimeout(verzoegerung);
    punkteLaden();
}

export function karteZuruecksetzen() {
    karte.closePopup();
    karte.setView(KARTE_START.zentrum, KARTE_START.zoom);
}

async function punkteLaden() {
    const b = karte.getBounds();
    const params = {
        ...aktuelleParameter,
        west: b.getWest().toFixed(5),
        ost: b.getEast().toFixed(5),
        sued: b.getSouth().toFixed(5),
        nord: b.getNorth().toFixed(5),
    };

    panelLaedt(panel, true);
    info.textContent = 'Lade Unfallorte …';
    try {
        const antwort = await lader.laden('punkte.php', params);
        panelFehler(panel, null);
        punkteZeichnen(antwort);
    } catch (e) {
        if (istAbbruch(e)) return; // neuere Anfrage läuft bereits
        punkteEbene.clearLayers();
        overlay.hidden = true;
        info.textContent = '';
        panelFehler(panel, `Die Unfallorte konnten nicht geladen werden: ${e.message}`);
    }
    panelLaedt(panel, false);
}

function punkteZeichnen({ anzahl, zu_viele, max_punkte, punkte }) {
    punkteEbene.clearLayers();

    if (zu_viele) {
        overlay.innerHTML = `Im Kartenausschnitt liegen <strong>${zahl(anzahl)}</strong> Unfälle.<br>
            Einzelne Unfallorte werden erst bei höchstens ${zahl(max_punkte)} Treffern im Ausschnitt angezeigt –
            bitte hineinzoomen oder die Filter einschränken.`;
        overlay.hidden = false;
        info.textContent = `${zahl(anzahl)} Unfälle im Ausschnitt (nicht einzeln dargestellt)`;
        return;
    }
    if (anzahl === 0) {
        overlay.textContent = 'Im Kartenausschnitt gibt es keine Unfälle für die aktuelle Auswahl.';
        overlay.hidden = false;
        info.textContent = '0 Unfälle im Ausschnitt';
        return;
    }

    overlay.hidden = true;
    info.textContent = `${zahl(anzahl)} Unfälle im Ausschnitt`;

    // Schwere Unfälle zuletzt zeichnen, damit sie oben liegen
    punkte.sort((a, b) => b[3] - a[3]);
    for (const [id, lat, lng, kategorie] of punkte) {
        L.circleMarker([lat, lng], {
            radius: kategorie === 1 ? 7 : 5,
            color: '#333',
            weight: 0.6,
            fillColor: KATEGORIE_FARBEN[kategorie],
            fillOpacity: 0.85,
        })
            .on('click', () => detailsZeigen(id, [lat, lng]))
            .addTo(punkteEbene);
    }
}

/** Popup mit den Details eines Unfalls öffnen (auch aus der Tabelle aufgerufen) */
export async function detailsZeigen(id, position) {
    const popup = L.popup({ maxWidth: 360 })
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
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    karte.once('moveend', () => detailsZeigen(id, [lat, lng]));
    karte.flyTo([lat, lng], Math.max(karte.getZoom(), KARTE_ZOOM_UNFALL), { duration: 0.8 });
}
