// Kleine Hilfsfunktionen für mehrere Module

const zahlFormat = new Intl.NumberFormat('de-DE');
const prozentFormat = new Intl.NumberFormat('de-DE', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const zahl = (n) => zahlFormat.format(n);
export const prozent = (anteil, gesamt) => (gesamt > 0 ? prozentFormat.format(anteil / gesamt) : '–');

export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
    'August', 'September', 'Oktober', 'November', 'Dezember'];

const zweistellig = (h) => String(h).padStart(2, '0');
export const stundeText = (h) => `${zweistellig(h)}:00–${zweistellig(h)}:59 Uhr`;

/** Hat die Person im Betriebssystem reduzierte Bewegung eingestellt? */
export const wenigBewegung = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Text sicher für innerHTML aufbereiten */
export function html(text) {
    return String(text ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

/**
 * Zustände eines Panels: lädt / Fehler / leer.
 * Erwartet im Panel die Elemente .panel__fehler und optional .panel__leer.
 */
export function panelLaedt(panel, laedt) {
    panel.classList.toggle('laedt', laedt);
    panel.setAttribute('aria-busy', String(laedt));
}

export function panelFehler(panel, meldung) {
    const el = panel.querySelector('.panel__fehler');
    if (!el) return;
    el.textContent = meldung ?? '';
    el.hidden = !meldung;
}

export function panelLeer(panel, leer) {
    const el = panel.querySelector('.panel__leer');
    if (el) el.hidden = !leer;
}
