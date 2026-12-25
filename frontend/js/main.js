// Einstieg: lädt die Stammdaten, baut alle Ansichten auf und verbindet sie
// mit dem gemeinsamen Filterzustand.

import { holeJson, Lader, istAbbruch } from './api.js';
import { abonnieren, alsParameter, istLeer, zuruecksetzen } from './zustand.js';
import { filterAufbauen, filterAbgleichen, aktiveFilterAnzeigen } from './filter.js';
import { kennzahlenAnzeigen } from './kennzahlen.js';
import { diagrammeAufbauen, diagrammeAktualisieren } from './diagramme.js';
import { karteAufbauen, karteAktualisieren, karteZuruecksetzen } from './karte.js';
import { tabelleAufbauen, tabelleAktualisieren, tabelleGesamtSetzen } from './tabelle.js';
import { html, panelLaedt, panelFehler, panelLeer } from './hilfen.js';

const el = {
    zuruecksetzen: document.getElementById('zuruecksetzen'),
    filterUmschalten: document.getElementById('filter-umschalten'),
    aktiveFilter: document.getElementById('aktive-filter'),
    filter: document.getElementById('filter'),
    kennzahlen: document.getElementById('kennzahlen'),
    hinweisGkfz: document.getElementById('hinweis-gkfz'),
    hinweisLaender: document.getElementById('hinweis-laender'),
    globaleMeldung: document.getElementById('globale-meldung'),
    karte: document.getElementById('karte'),
    diagrammPanel: document.getElementById('panel-diagramm'),
    diagramme: document.getElementById('diagramme'),
};

let meta = null;
const statistikLader = new Lader();

/** Auf schmalen Bildschirmen ist die Filterleiste eingeklappt */
el.filterUmschalten.addEventListener('click', () => {
    const offen = el.filter.classList.toggle('filter--offen');
    el.filterUmschalten.setAttribute('aria-expanded', String(offen));
    if (offen) window.scrollTo({ top: 0 });
});

async function start() {
    if (!window.L || !window.Chart) {
        zeigeGlobalenFehler('Die Karten- oder Diagrammbibliothek konnte nicht geladen werden. Bitte die Internetverbindung prüfen und die Seite neu laden.');
        return;
    }

    try {
        meta = await holeJson('meta.php');
    } catch (e) {
        el.filter.innerHTML = '';
        zeigeGlobalenFehler(`Die Anwendung konnte nicht gestartet werden: ${e.message}`);
        return;
    }

    filterAufbauen(el.filter, meta);
    kennzahlenAnzeigen(el.kennzahlen, null);
    diagrammeAufbauen(meta);
    karteAufbauen(el.karte, meta);
    tabelleAufbauen();

    el.zuruecksetzen.addEventListener('click', () => {
        zuruecksetzen();
        karteZuruecksetzen();
    });

    // Die Karte hat beim Aufbau bereits ihren Ausschnitt gemeldet; das löst die erste Aktualisierung aus
    abonnieren(allesAktualisieren);
}

/** Neuer Filter oder neuer Kartenausschnitt: ALLE Ansichten laden mit denselben Parametern. */
function allesAktualisieren(filter) {
    const parameter = alsParameter(filter);

    filterAbgleichen(filter);
    aktiveFilterAnzeigen(el.aktiveFilter, filter);
    hinweiseAnzeigen(filter);
    el.zuruecksetzen.classList.toggle('knopf--blau', !istLeer(filter)); // hervorheben, sobald gefiltert wird

    statistikLaden(parameter);
    karteAktualisieren(parameter);
    tabelleAktualisieren(parameter);
}

async function statistikLaden(parameter) {
    panelLaedt(el.kennzahlen, true);
    panelLaedt(el.diagrammPanel, true);

    try {
        const statistik = await statistikLader.laden('statistik.php', parameter);
        const anzahl = statistik.kennzahlen.anzahl;

        kennzahlenAnzeigen(el.kennzahlen, statistik.kennzahlen);
        diagrammeAktualisieren(statistik);
        tabelleGesamtSetzen(anzahl);
        panelFehler(el.diagrammPanel, null);
        panelLeer(el.diagrammPanel, anzahl === 0);
        el.diagramme.hidden = anzahl === 0;
        el.globaleMeldung.hidden = true;
    } catch (e) {
        if (istAbbruch(e)) return;
        kennzahlenAnzeigen(el.kennzahlen, null);
        panelFehler(el.diagrammPanel, 'Das Diagramm konnte nicht geladen werden.');
        panelLeer(el.diagrammPanel, false);
        el.diagramme.hidden = true; // keine veralteten Balken stehen lassen
        zeigeGlobalenFehler(e.message);
    }

    panelLaedt(el.kennzahlen, false);
    panelLaedt(el.diagrammPanel, false);
}

/** Fachliche Hinweise, die für die Deutung der Ergebnisse wichtig sind */
function hinweiseAnzeigen(filter) {
    const jahre = filter.jahr.length > 0 ? filter.jahr : meta.jahre;

    // Güterkraftfahrzeuge wurden 2017 nicht erhoben
    el.hinweisGkfz.hidden = !(filter.beteiligt.includes('gkfz') && jahre.includes(2017));

    // Nicht alle Bundesländer sind in allen Jahren enthalten
    const unvollstaendig = meta.abdeckung.filter((a) => jahre.includes(a.jahr) && a.fehlende_laender.length > 0);
    el.hinweisLaender.innerHTML = unvollstaendig.length === 0 ? '' : `
        <details>
            <summary>In manchen Jahren fehlen Daten einzelner Bundesländer</summary>
            <ul>${unvollstaendig.map((a) => `<li>${a.jahr}: ${a.fehlende_laender.map(html).join(', ')}</li>`).join('')}</ul>
        </details>`;
}

function zeigeGlobalenFehler(meldung) {
    el.globaleMeldung.textContent = meldung;
    el.globaleMeldung.hidden = false;
}

start();
