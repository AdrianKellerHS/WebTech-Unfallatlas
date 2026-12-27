// Filterleiste (links) und Anzeige der aktiven Filter (oben)

import { KATEGORIE_FARBEN } from './config.js';
import { MONATE, html } from './hilfen.js';
import { holeFilter, setzeFilter, umschalten, stundeIstGefiltert } from './zustand.js';

let meta = null;
let container = null;

/** Bezeichnungen der Filter; die Reihenfolge gilt auch für die Filterleiste */
const NAMEN = {
    jahr: 'Jahr',
    monat: 'Monat',
    wochentag: 'Wochentag',
    kategorie: 'Unfallschwere',
    beteiligt: 'Beteiligte',
    licht: 'Licht',
    strassenzustand: 'Straßenzustand',
    typ: 'Unfalltyp',
    art: 'Unfallart',
    land: 'Bundesland',
};

/** Kurze Erklärungen, wo der Name allein nicht reicht */
const ERKLAERUNGEN = {
    beteiligt: 'Bei mehreren müssen alle beteiligt sein.',
    typ: 'Situation, die zum Unfall führte',
    art: 'Art des Zusammenstoßes',
};

/** Optionen je Filter: { wert, text, farbe? } */
function optionen() {
    const aus = (liste) => liste.map((e) => ({ wert: e.id, text: e.bezeichnung }));
    return {
        jahr: meta.jahre.map((j) => ({ wert: j, text: String(j) })),
        monat: MONATE.map((m, i) => ({ wert: i + 1, text: m })),
        wochentag: aus(meta.wochentage),
        kategorie: meta.kategorien.map((k) => ({ wert: k.id, text: k.bezeichnung, farbe: KATEGORIE_FARBEN[k.id] })),
        beteiligt: aus(meta.beteiligungen),
        licht: aus(meta.lichtverhaeltnisse),
        strassenzustand: aus(meta.strassenzustaende),
        typ: aus(meta.typen),
        art: aus(meta.arten),
        land: aus(meta.bundeslaender),
    };
}

// ---------------------------------------------------------------------------
// Aufbau der Filterleiste
// ---------------------------------------------------------------------------

/** Eine Zeile „Name … aktueller Wert“, die beim Anklicken die Auswahl aufklappt.
 *  Durch das gleiche name-Attribut ist immer nur eine Zeile geöffnet. */
function zeile(name, titel, inhalt) {
    return `<details class="filter__zeile" name="filter">
        <summary>${titel}<span class="filter__wert" data-wert-von="${name}">Alle</span></summary>
        <div class="filter__auswahl">${inhalt}</div>
    </details>`;
}

function auswahlliste(name, liste) {
    const erklaerung = ERKLAERUNGEN[name] ? `<p class="leise">${ERKLAERUNGEN[name]}</p>` : '';
    return erklaerung + liste.map((o) => `
        <label>
            <input type="checkbox" data-filter="${name}" data-wert="${o.wert}">
            ${o.farbe ? `<span class="farbpunkt" style="background:${o.farbe}"></span>` : ''}
            <span>${html(o.text)}</span>
        </label>`).join('');
}

function stundenauswahl() {
    const opt = (ende) => Array.from({ length: 24 }, (_, h) =>
        `<option value="${h}">${String(h).padStart(2, '0')}:${ende}</option>`).join('');
    return `<div class="stundenwahl">
        <label for="stunde-von">von</label>
        <select id="stunde-von">${opt('00')}</select>
        <label for="stunde-bis">bis</label>
        <select id="stunde-bis">${opt('59')}</select>
    </div>`;
}

/** Zahlenwerte als Zahl, Schlüssel wie „rad“ als Text */
const wertAus = (el) => (isNaN(Number(el.dataset.wert)) ? el.dataset.wert : Number(el.dataset.wert));

export function filterAufbauen(element, metadaten) {
    meta = metadaten;
    container = element;
    const o = optionen();

    const liste = (name) => zeile(name, NAMEN[name], auswahlliste(name, o[name]));

    container.innerHTML = `
        <h2>Filter</h2>
        ${liste('jahr')}
        ${liste('monat')}
        ${liste('wochentag')}
        ${zeile('stunde', 'Uhrzeit', stundenauswahl())}
        ${liste('kategorie')}
        ${liste('beteiligt')}
        <details class="filter__weitere">
            <summary>Weitere Filter</summary>
            ${liste('licht')}
            ${liste('strassenzustand')}
            ${liste('typ')}
            ${liste('art')}
            ${liste('land')}
        </details>`;

    // Ereignisse: ein Wert wird umgeschaltet
    container.addEventListener('change', (e) => {
        const box = e.target.closest('input[data-filter]');
        if (box) umschalten(box.dataset.filter, wertAus(box));
    });

    // Uhrzeit: „von“ darf nicht nach „bis“ liegen – die jeweils andere Grenze wird mitgezogen
    const von = container.querySelector('#stunde-von');
    const bis = container.querySelector('#stunde-bis');
    von.addEventListener('change', () => {
        const v = Number(von.value);
        setzeFilter({ stunde_von: v, stunde_bis: Math.max(v, Number(bis.value)) });
    });
    bis.addEventListener('change', () => {
        const b = Number(bis.value);
        setzeFilter({ stunde_bis: b, stunde_von: Math.min(b, Number(von.value)) });
    });

    filterAbgleichen(holeFilter());
}

/** Aktueller Wert eines Filters als Text, z. B. „2021, 2022“ oder „5 gewählt“; null = nicht gefiltert */
function wertText(name, f, o) {
    if (name === 'stunde') {
        return stundeIstGefiltert(f) ? `${f.stunde_von}–${f.stunde_bis + 1} Uhr` : null;
    }
    if (f[name].length === 0) return null;
    if (f[name].length > 2) return `${f[name].length} gewählt`;
    return f[name].map((wert) => o[name].find((x) => x.wert === wert).text).join(', ');
}

/** Bringt alle Bedienelemente auf den Stand des Filterzustands */
export function filterAbgleichen(f) {
    if (!container) return;
    const o = optionen();

    container.querySelectorAll('input[data-filter]').forEach((box) => {
        box.checked = f[box.dataset.filter].includes(wertAus(box));
    });
    container.querySelector('#stunde-von').value = f.stunde_von;
    container.querySelector('#stunde-bis').value = f.stunde_bis;

    // Rechts in jeder Zeile steht der aktuelle Wert
    container.querySelectorAll('[data-wert-von]').forEach((el) => {
        const text = wertText(el.dataset.wertVon, f, o);
        el.textContent = text ?? 'Alle';
        el.classList.toggle('aktiv', text !== null);
    });
}

// ---------------------------------------------------------------------------
// Aktive Filter als entfernbare Chips
// ---------------------------------------------------------------------------

export function aktiveFilterAnzeigen(liste, f) {
    const o = optionen();
    liste.replaceChildren();

    for (const [name, titel] of Object.entries({ ...NAMEN, stunde: 'Uhrzeit' })) {
        const wert = wertText(name, f, o);
        if (wert === null) continue;

        const chip = document.createElement('li');
        chip.className = 'chip';
        chip.textContent = `${titel}: ${wert}`;

        const knopf = document.createElement('button');
        knopf.type = 'button';
        knopf.textContent = '×';
        knopf.setAttribute('aria-label', `Filter „${titel}“ entfernen`);
        knopf.addEventListener('click', () => {
            setzeFilter(name === 'stunde' ? { stunde_von: 0, stunde_bis: 23 } : { [name]: [] });
        });

        chip.append(knopf);
        liste.append(chip);
    }
}
