// Verständlich beschriftete Detailansicht eines Unfalls (für das Karten-Popup)

import { KATEGORIE_FARBEN } from './config.js';
import { MONATE, html, stundeText } from './hilfen.js';

export function detailsHtml(u) {
    const beteiligte = u.beteiligte.length > 0 ? u.beteiligte.join(', ') : 'keine Angabe';
    const zeilen = [
        ['Zeitpunkt', `${MONATE[u.monat - 1]} ${u.jahr}, ${u.wochentag}`],
        ['Uhrzeit', stundeText(u.stunde)],
        ['Unfallkategorie', `<span class="kategorie-marke"><span class="farbpunkt" style="background:${KATEGORIE_FARBEN[u.kategorie_id]}"></span>${html(u.kategorie)}</span>`],
        ['Unfallart', html(u.unfallart)],
        ['Unfalltyp', html(u.unfalltyp)],
        ['Beteiligte', html(beteiligte) + (u.gkfz_erhoben ? '' : '<br><small>(Güterkraftfahrzeuge in diesem Jahr nicht erhoben)</small>')],
        ['Lichtverhältnisse', html(u.lichtverhaeltnis)],
        ['Straßenzustand', html(u.strassenzustand)],
        ['Bundesland', html(u.bundesland)],
        ['Gemeindeschlüssel', html(u.gemeinde_key)],
        ['Koordinaten', `${u.lat.toFixed(5)}, ${u.long.toFixed(5)}`],
        ['Datenquelle', `${html(u.quelle_datei)}, Objekt ${html(u.quelle_objectid)}`],
    ];
    return `
        <h3 class="details-titel">Unfall Nr. ${html(u.id)}</h3>
        <dl class="details">${zeilen.map(([t, w]) => `<dt>${t}</dt><dd>${w}</dd>`).join('')}</dl>`;
}
