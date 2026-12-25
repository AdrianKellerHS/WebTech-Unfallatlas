// Kennzahlen über der Karte

import { zahl, prozent } from './hilfen.js';

/**
 * @param {HTMLElement} element
 * @param {{anzahl:number, mit_getoeteten:number, mit_schwerverletzten:number}|null} k null = keine Daten
 */
export function kennzahlenAnzeigen(element, k) {
    const anteil = (n) => (k && k.anzahl > 0 ? ` (${prozent(n, k.anzahl)})` : '');
    const werte = [
        [k?.anzahl, 'Unfälle im Kartenausschnitt'],
        [k?.mit_getoeteten, `mit Getöteten${anteil(k?.mit_getoeteten)}`],
        [k?.mit_schwerverletzten, `mit Schwerverletzten${anteil(k?.mit_schwerverletzten)}`],
    ];

    element.innerHTML = werte.map(([wert, text]) => `
        <p class="kennzahl">
            <strong>${k ? zahl(wert) : '–'}</strong>
            <span>${text}</span>
        </p>`).join('');
}
