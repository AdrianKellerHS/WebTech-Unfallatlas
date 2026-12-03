// Tabellarische Ergebnisansicht (seitenweise, sortierbar)

import { KATEGORIE_FARBEN } from './config.js';
import { Lader, istAbbruch } from './api.js';
import { MONATE, html, zahl, panelLaedt, panelFehler, panelLeer } from './hilfen.js';
import { zuUnfallSpringen } from './karte.js';

const SPALTEN = [
    { titel: 'Datum', sortierung: 'datum' },
    { titel: 'Wochentag' },
    { titel: 'Uhrzeit', sortierung: 'stunde' },
    { titel: 'Bundesland', sortierung: 'land' },
    { titel: 'Kategorie', sortierung: 'kategorie' },
    { titel: 'Unfalltyp' },
    { titel: 'Unfallart' },
    { titel: 'Licht' },
    { titel: 'Beteiligte' },
];

const lader = new Lader();
const zustand = { seite: 1, groesse: 25, sortierung: 'datum', richtung: 'desc', gesamt: null, hatMehr: false };
let filterParameter = {};
let panel, kopf, inhalt, seiteInfo, zurueck, weiter;

export function tabelleAufbauen() {
    panel = document.getElementById('panel-tabelle');
    kopf = document.getElementById('tabelle-kopf');
    inhalt = document.getElementById('tabelle-inhalt');
    seiteInfo = document.getElementById('seite-info');
    zurueck = document.getElementById('seite-zurueck');
    weiter = document.getElementById('seite-weiter');

    kopfZeichnen();

    kopf.addEventListener('click', (e) => {
        const knopf = e.target.closest('button[data-sortierung]');
        if (!knopf) return;
        const s = knopf.dataset.sortierung;
        zustand.richtung = zustand.sortierung === s && zustand.richtung === 'desc' ? 'asc' : 'desc';
        zustand.sortierung = s;
        zustand.seite = 1;
        kopfZeichnen();
        laden();
    });

    zurueck.addEventListener('click', () => { zustand.seite--; laden(); });
    weiter.addEventListener('click', () => { zustand.seite++; laden(); });

    const springen = (zeile) => zuUnfallSpringen(Number(zeile.dataset.id), Number(zeile.dataset.lat), Number(zeile.dataset.lng));
    inhalt.addEventListener('click', (e) => {
        const zeile = e.target.closest('tr[data-id]');
        if (zeile) springen(zeile);
    });
    inhalt.addEventListener('keydown', (e) => {
        const zeile = e.target.closest('tr[data-id]');
        if (zeile && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            springen(zeile);
        }
    });
}

function kopfZeichnen() {
    kopf.innerHTML = '<tr>' + SPALTEN.map((s) => {
        if (!s.sortierung) return `<th scope="col">${s.titel}</th>`;
        const aktiv = zustand.sortierung === s.sortierung;
        const pfeil = aktiv ? (zustand.richtung === 'desc' ? ' ▼' : ' ▲') : '';
        const aria = aktiv ? (zustand.richtung === 'desc' ? 'descending' : 'ascending') : 'none';
        return `<th scope="col" aria-sort="${aria}"><button type="button" data-sortierung="${s.sortierung}"
                    title="Nach ${s.titel} sortieren">${s.titel}${pfeil}</button></th>`;
    }).join('') + '</tr>';
}

/** Bei jeder Filteränderung: zurück auf Seite 1 */
export function tabelleAktualisieren(parameter) {
    filterParameter = parameter;
    zustand.seite = 1;
    zustand.gesamt = null;
    laden();
}

/** Gesamtzahl kommt aus statistik.php (gleicher Filter) */
export function tabelleGesamtSetzen(gesamt) {
    zustand.gesamt = gesamt;
    blaetternAktualisieren();
}

async function laden() {
    panelLaedt(panel, true);
    try {
        const antwort = await lader.laden('unfaelle.php', {
            ...filterParameter,
            seite: zustand.seite,
            groesse: zustand.groesse,
            sortierung: zustand.sortierung,
            richtung: zustand.richtung,
        });
        panelFehler(panel, null);
        zustand.hatMehr = antwort.hat_mehr;
        zeilenZeichnen(antwort.zeilen);
    } catch (e) {
        if (istAbbruch(e)) return;
        inhalt.replaceChildren();
        zustand.hatMehr = false;
        panelLeer(panel, false);
        panelFehler(panel, `Die Tabelle konnte nicht geladen werden: ${e.message}`);
    }
    blaetternAktualisieren();
    panelLaedt(panel, false);
}

function zeilenZeichnen(zeilen) {
    panelLeer(panel, zeilen.length === 0);
    inhalt.innerHTML = zeilen.map((u) => `
        <tr data-id="${u.id}" data-lat="${u.lat}" data-lng="${u.long}" tabindex="0"
            title="Unfall auf der Karte zeigen">
            <td>${MONATE[u.monat - 1]} ${u.jahr}</td>
            <td>${html(u.wochentag)}</td>
            <td>${String(u.stunde).padStart(2, '0')} Uhr</td>
            <td>${html(u.bundesland)}</td>
            <td><span class="kategorie-marke"><span class="farbpunkt" style="background:${KATEGORIE_FARBEN[u.kategorie_id]}"></span>${html(u.kategorie.replace('Unfall mit ', ''))}</span></td>
            <td>${html(u.unfalltyp)}</td>
            <td>${html(u.unfallart)}</td>
            <td>${html(u.lichtverhaeltnis)}</td>
            <td>${html(u.beteiligte.join(', ') || '–')}</td>
        </tr>`).join('');
}

function blaetternAktualisieren() {
    const seiten = zustand.gesamt !== null ? Math.max(1, Math.ceil(zustand.gesamt / zustand.groesse)) : null;
    seiteInfo.textContent = seiten !== null
        ? `Seite ${zahl(zustand.seite)} von ${zahl(seiten)}`
        : `Seite ${zahl(zustand.seite)}`;
    zurueck.disabled = zustand.seite <= 1;
    weiter.disabled = !zustand.hatMehr;
}
