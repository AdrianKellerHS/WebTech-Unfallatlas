// Zugriff auf die HTTP-Schnittstelle des Backends (asynchron per fetch)

import { API_BASIS } from './config.js';

/** Fehler mit einer verständlichen Meldung für die Oberfläche */
export class ApiFehler extends Error {}

/**
 * Ruft einen Endpunkt auf und liefert die JSON-Antwort.
 * @param {string} endpunkt z. B. 'statistik.php'
 * @param {Record<string, string|number>} params Query-Parameter
 * @param {AbortSignal} [signal] zum Abbrechen veralteter Anfragen
 */
export async function holeJson(endpunkt, params = {}, signal) {
    const url = new URL(API_BASIS + endpunkt, window.location.origin);
    for (const [name, wert] of Object.entries(params)) {
        if (wert !== '' && wert !== null && wert !== undefined) {
            url.searchParams.set(name, wert);
        }
    }

    let antwort;
    try {
        antwort = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    } catch (e) {
        if (e.name === 'AbortError') throw e;
        throw new ApiFehler('Der Server ist nicht erreichbar. Bitte prüfen, ob das Backend läuft.');
    }

    let daten;
    try {
        daten = await antwort.json();
    } catch {
        throw new ApiFehler(`Unerwartete Antwort vom Server (HTTP ${antwort.status}).`);
    }
    if (!antwort.ok) {
        throw new ApiFehler(daten?.fehler ?? `Anfrage fehlgeschlagen (HTTP ${antwort.status}).`);
    }
    return daten;
}

/**
 * Hilfsklasse für Ansichten, die bei jeder Filteränderung neu laden:
 * bricht die vorherige, noch laufende Anfrage ab, damit nie veraltete
 * Ergebnisse eine neuere Auswahl überschreiben.
 */
export class Lader {
    #controller = null;

    async laden(endpunkt, params) {
        this.#controller?.abort();
        this.#controller = new AbortController();
        return holeJson(endpunkt, params, this.#controller.signal);
    }
}

export const istAbbruch = (e) => e?.name === 'AbortError';
