// Kennzahlen-Leiste

import { zahl, prozent } from './hilfen.js';

/**
 * @param {HTMLElement} element
 * @param {{anzahl:number, mit_getoeteten:number, mit_schwerverletzten:number, bei_dunkelheit:number}|null} k
 */
export function kennzahlenAnzeigen(element, k) {
    const leer = !k;
    const n = k?.anzahl ?? 0;
    const karten = [
        {
            klasse: '',
            titel: 'Ausgewählte Unfälle',
            wert: leer ? '–' : zahl(n),
            zusatz: 'mit Personenschaden',
        },
        {
            klasse: 'kennzahl--getoetet',
            titel: 'Unfälle mit Getöteten',
            wert: leer ? '–' : zahl(k.mit_getoeteten),
            zusatz: leer ? '' : `${prozent(k.mit_getoeteten, n)} der Auswahl`,
        },
        {
            klasse: 'kennzahl--schwer',
            titel: 'Anteil schwerer Unfälle',
            wert: leer ? '–' : prozent(k.mit_getoeteten + k.mit_schwerverletzten, n),
            zusatz: leer ? '' : `${zahl(k.mit_getoeteten + k.mit_schwerverletzten)} mit Getöteten oder Schwerverletzten`,
        },
        {
            klasse: 'kennzahl--dunkel',
            titel: 'Anteil bei Dunkelheit',
            wert: leer ? '–' : prozent(k.bei_dunkelheit, n),
            zusatz: leer ? '' : `${zahl(k.bei_dunkelheit)} Unfälle`,
        },
    ];

    element.innerHTML = karten.map((c) => `
        <div class="kennzahl ${c.klasse}">
            <div class="kennzahl__titel">${c.titel}</div>
            <div class="kennzahl__wert">${c.wert}</div>
            <div class="kennzahl__zusatz">${c.zusatz}</div>
        </div>`).join('');
}
