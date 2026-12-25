// Verständlich beschriftete Detailansicht eines Unfalls (für das Karten-Popup)

import { KATEGORIE_FARBEN } from './config.js';
import { MONATE, html, prozent, stundeText, zahl } from './hilfen.js';

export function detailsHtml(u) {
    const beteiligte = u.beteiligte.length > 0 ? u.beteiligte.join(', ') : 'keine Angabe';
    const zeilen = [
        ['Unfallart', html(u.unfallart)],
        ['Unfalltyp', html(u.unfalltyp)],
        ['Beteiligte', html(beteiligte) + (u.gkfz_erhoben ? '' : '<br><small>(Güterkraftfahrzeuge in diesem Jahr nicht erhoben)</small>')],
        ['Lichtverhältnisse', html(u.lichtverhaeltnis)],
        ['Straßenzustand', html(u.strassenzustand)],
        ['Bundesland', html(u.bundesland)],
    ];
    return `
        <h3 class="details-titel"><span class="farbpunkt" style="background:${KATEGORIE_FARBEN[u.kategorie_id]}"></span>${html(u.kategorie)}</h3>
        <p class="details-zeit">${html(u.wochentag)} im ${MONATE[u.monat - 1]} ${u.jahr}, ${stundeText(u.stunde)}</p>
        <dl class="details">${zeilen.map(([t, w]) => `<dt>${t}</dt><dd>${w}</dd>`).join('')}</dl>`;
}

/** Zahlen einer Gruppe zusammengefasster Unfälle */
export function gruppeHtml(g) {
    const leicht = g.anzahl - g.getoetet - g.schwer;
    const zeile = (kategorie, text, anzahl) => `
        <dt><span class="farbpunkt" style="background:${KATEGORIE_FARBEN[kategorie]}"></span>${text}</dt>
        <dd>${zahl(anzahl)} (${prozent(anzahl, g.anzahl)})</dd>`;
    return `
        <h3 class="details-titel">${zahl(g.anzahl)} Unfälle in diesem Gebiet</h3>
        <dl class="details details--gruppe">
            ${zeile(1, 'mit Getöteten', g.getoetet)}
            ${zeile(2, 'mit Schwerverletzten', g.schwer)}
            ${zeile(3, 'mit Leichtverletzten', leicht)}
        </dl>
        <button type="button" class="knopf knopf--blau">Hier heranzoomen</button>`;
}
