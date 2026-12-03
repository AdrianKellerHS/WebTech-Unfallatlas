// Einstieg: lädt die Stammdaten, baut alle Ansichten auf und verbindet sie
// mit dem gemeinsamen Filterzustand.

import { holeJson, Lader, istAbbruch } from './api.js';
import { abonnieren, alsParameter, holeFilter, zuruecksetzen } from './zustand.js';
import { filterAufbauen, filterAbgleichen, aktiveFilterAnzeigen } from './filter.js';
import { kennzahlenAnzeigen } from './kennzahlen.js';
import { diagrammeAufbauen, diagrammeAktualisieren } from './diagramme.js';
import { karteAufbauen, karteAktualisieren, karteZuruecksetzen } from './karte.js';
import { tabelleAufbauen, tabelleAktualisieren, tabelleGesamtSetzen } from './tabelle.js';
import { html, zahl, panelLaedt, panelFehler, panelLeer } from './hilfen.js';

const el = {
    trefferzahl: document.getElementById('trefferzahl'),
    zuruecksetzen: document.getElementById('zuruecksetzen'),
    aktiveFilter: document.getElementById('aktive-filter'),
    filter: document.getElementById('filter'),
    kennzahlen: document.getElementById('kennzahlen'),
    hinweise: document.getElementById('hinweise'),
    globaleMeldung: document.getElementById('globale-meldung'),
    karte: document.getElementById('karte'),
    diagrammPanels: document.querySelectorAll('.panel--diagramm'),
};

let meta = null;
const statistikLader = new Lader();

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

    abonnieren(allesAktualisieren);
    allesAktualisieren(holeFilter());
}

/** Eine Filteränderung wirkt auf ALLE Ansichten – mit denselben Parametern. */
function allesAktualisieren(filter) {
    const parameter = alsParameter(filter);

    filterAbgleichen(filter);
    aktiveFilterAnzeigen(el.aktiveFilter, filter);
    hinweiseAnzeigen(filter);

    statistikLaden(parameter);
    karteAktualisieren(parameter);
    tabelleAktualisieren(parameter);
}

async function statistikLaden(parameter) {
    el.trefferzahl.textContent = '…';
    panelLaedt(el.kennzahlen, true);
    el.diagrammPanels.forEach((p) => panelLaedt(p, true));

    try {
        const statistik = await statistikLader.laden('statistik.php', parameter);
        const anzahl = statistik.kennzahlen.anzahl;

        el.trefferzahl.textContent = zahl(anzahl);
        kennzahlenAnzeigen(el.kennzahlen, statistik.kennzahlen);
        diagrammeAktualisieren(statistik);
        tabelleGesamtSetzen(anzahl);
        el.diagrammPanels.forEach((p) => {
            panelFehler(p, null);
            panelLeer(p, anzahl === 0);
            p.querySelector('.diagramm').hidden = anzahl === 0;
        });
        el.globaleMeldung.hidden = true;
    } catch (e) {
        if (istAbbruch(e)) return;
        el.trefferzahl.textContent = '–';
        kennzahlenAnzeigen(el.kennzahlen, null);
        el.diagrammPanels.forEach((p) => {
            panelFehler(p, `Die Daten konnten nicht geladen werden: ${e.message}`);
            panelLeer(p, false);
            p.querySelector('.diagramm').hidden = true; // keine veralteten Balken stehen lassen
        });
        zeigeGlobalenFehler(e.message);
    }

    panelLaedt(el.kennzahlen, false);
    el.diagrammPanels.forEach((p) => panelLaedt(p, false));
}

/** Fachliche Hinweise, die für die Deutung der Ergebnisse wichtig sind */
function hinweiseAnzeigen(filter) {
    const hinweise = [];

    // Nicht alle Bundesländer sind in allen Jahren enthalten
    const jahre = filter.jahr.length > 0 ? filter.jahr : meta.jahre;
    const unvollstaendig = meta.abdeckung.filter((a) => jahre.includes(a.jahr) && a.fehlende_laender.length > 0);
    if (unvollstaendig.length > 0) {
        const liste = unvollstaendig
            .map((a) => `<li><strong>${a.jahr}:</strong> ${a.fehlende_laender.map(html).join(', ')}</li>`)
            .join('');
        hinweise.push(`<details><summary>Nicht alle Bundesländer liefern für jedes Jahr Daten –
            Vergleiche zwischen Jahren sind dadurch verzerrt. Details anzeigen</summary>
            Es fehlen:<ul>${liste}</ul></details>`);
    }

    // Güterkraftfahrzeuge wurden 2017 nicht erhoben
    if (filter.beteiligt.includes('gkfz') && jahre.includes(2017)) {
        hinweise.push('Die Beteiligung von Güterkraftfahrzeugen ist für 2017 nicht erhoben. Unfälle aus 2017 sind bei diesem Filter daher nicht enthalten.');
    }

    el.hinweise.innerHTML = hinweise
        .map((h) => `<div class="meldung meldung--hinweis" role="note">${h}</div>`)
        .join('');
}

function zeigeGlobalenFehler(meldung) {
    el.globaleMeldung.textContent = meldung;
    el.globaleMeldung.hidden = false;
}

start();
