// Filterleiste (links) und Anzeige der aktiven Filter (oben)

import { KATEGORIE_FARBEN } from './config.js';
import { MONATE, html, stundenbereichText } from './hilfen.js';
import { holeFilter, setzeFilter, umschalten, stundeIstGefiltert } from './zustand.js';

let meta = null;
let container = null;

/** Optionen je Filter: { wert, text, kurz?, farbe? } */
function optionen() {
    const aus = (liste) => liste.map((e) => ({ wert: e.id, text: e.bezeichnung }));
    return {
        jahr: meta.jahre.map((j) => ({ wert: j, text: String(j) })),
        monat: MONATE.map((m, i) => ({ wert: i + 1, text: m, kurz: m.slice(0, 3) })),
        wochentag: meta.wochentage.map((w) => ({ wert: w.id, text: w.bezeichnung, kurz: w.bezeichnung.slice(0, 2) })),
        kategorie: meta.kategorien.map((k) => ({ wert: k.id, text: k.bezeichnung, farbe: KATEGORIE_FARBEN[k.id] })),
        art: aus(meta.arten),
        typ: aus(meta.typen),
        beteiligt: aus(meta.beteiligungen),
        licht: aus(meta.lichtverhaeltnisse),
        strassenzustand: aus(meta.strassenzustaende),
        land: aus(meta.bundeslaender),
    };
}

/** Bezeichnungen der Filter für die Chips */
const NAMEN = {
    jahr: 'Jahr', monat: 'Monat', wochentag: 'Wochentag', kategorie: 'Kategorie', art: 'Unfallart',
    typ: 'Unfalltyp', beteiligt: 'Beteiligt', licht: 'Licht', strassenzustand: 'Straße', land: 'Land',
};

// ---------------------------------------------------------------------------
// Aufbau der Filterleiste
// ---------------------------------------------------------------------------

function umschalterGruppe(name, liste) {
    return `<div class="umschalter" role="group">${liste.map((o) => `
        <button type="button" class="umschalter__knopf" data-filter="${name}" data-wert="${o.wert}"
                aria-pressed="false" title="${html(o.text)}">${html(o.kurz ?? o.text)}</button>`).join('')}
    </div>`;
}

function auswahlliste(name, liste, zweispaltig = false) {
    return `<div class="auswahlliste${zweispaltig ? ' auswahlliste--zweispaltig' : ''}">${liste.map((o) => `
        <label>
            <input type="checkbox" data-filter="${name}" data-wert="${o.wert}">
            ${o.farbe ? `<span class="farbpunkt" style="background:${o.farbe}"></span>` : ''}
            <span>${html(o.text)}</span>
        </label>`).join('')}
    </div>`;
}

function stundenauswahl() {
    const opt = (ende) => Array.from({ length: 24 }, (_, h) =>
        `<option value="${h}">${String(h).padStart(2, '0')}:${ende}</option>`).join('');
    return `<div class="stundenwahl">
        <label for="stunde-von">von</label>
        <select id="stunde-von">${opt('00')}</select>
        <label for="stunde-bis">bis</label>
        <select id="stunde-bis">${opt('59')}</select>
        <span>Uhr</span>
    </div>`;
}

/** Zahlenwerte als Zahl, Schlüssel wie „rad“ als Text */
const wertAus = (el) => (isNaN(Number(el.dataset.wert)) ? el.dataset.wert : Number(el.dataset.wert));

export function filterAufbauen(element, metadaten) {
    meta = metadaten;
    container = element;
    const o = optionen();

    container.innerHTML = `
        <fieldset class="filter__gruppe">
            <legend>Zeit</legend>
            <p class="filter__unterzeile">Jahr</p>${umschalterGruppe('jahr', o.jahr)}
            <p class="filter__unterzeile">Monat</p>${umschalterGruppe('monat', o.monat)}
            <p class="filter__unterzeile">Wochentag</p>${umschalterGruppe('wochentag', o.wochentag)}
            <p class="filter__unterzeile">Uhrzeit</p>${stundenauswahl()}
        </fieldset>
        <fieldset class="filter__gruppe">
            <legend>Unfallkategorie (schwerste Unfallfolge)</legend>
            ${auswahlliste('kategorie', o.kategorie)}
        </fieldset>
        <fieldset class="filter__gruppe">
            <legend>Beteiligte Verkehrsart</legend>
            ${auswahlliste('beteiligt', o.beteiligt, true)}
            <p class="filter__erklaerung">Bei mehreren Angaben werden Unfälle gezeigt, an denen <strong>alle</strong> gewählten Verkehrsarten beteiligt waren.</p>
        </fieldset>
        <fieldset class="filter__gruppe">
            <legend>Unfalltyp (Konfliktsituation)</legend>
            ${auswahlliste('typ', o.typ)}
        </fieldset>
        <fieldset class="filter__gruppe">
            <legend>Unfallart (Art des Zusammenstoßes)</legend>
            ${auswahlliste('art', o.art)}
        </fieldset>
        <fieldset class="filter__gruppe">
            <legend>Lichtverhältnisse</legend>
            ${auswahlliste('licht', o.licht)}
        </fieldset>
        <fieldset class="filter__gruppe">
            <legend>Straßenzustand</legend>
            ${auswahlliste('strassenzustand', o.strassenzustand)}
        </fieldset>
        <fieldset class="filter__gruppe">
            <legend>Bundesland</legend>
            ${auswahlliste('land', o.land, true)}
        </fieldset>`;

    // Ereignisse: ein Wert wird umgeschaltet
    container.addEventListener('click', (e) => {
        const knopf = e.target.closest('button[data-filter]');
        if (knopf) umschalten(knopf.dataset.filter, wertAus(knopf));
    });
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

/** Bringt alle Bedienelemente auf den Stand des Filterzustands */
export function filterAbgleichen(f) {
    if (!container) return;
    container.querySelectorAll('[data-filter]').forEach((el) => {
        const liste = f[el.dataset.filter].map(String);
        const aktiv = liste.includes(el.dataset.wert);
        if (el.tagName === 'INPUT') el.checked = aktiv;
        else el.setAttribute('aria-pressed', String(aktiv));
    });
    container.querySelector('#stunde-von').value = f.stunde_von;
    container.querySelector('#stunde-bis').value = f.stunde_bis;
}

// ---------------------------------------------------------------------------
// Aktive Filter als entfernbare Chips
// ---------------------------------------------------------------------------

export function aktiveFilterAnzeigen(liste, f) {
    const o = optionen();
    const chips = [];

    for (const name of Object.keys(NAMEN)) {
        for (const wert of f[name]) {
            const opt = o[name].find((x) => x.wert === wert);
            chips.push({
                text: `${NAMEN[name]}: ${opt ? opt.text : wert}`,
                entfernen: () => umschalten(name, wert),
            });
        }
    }
    if (stundeIstGefiltert(f)) {
        chips.push({
            text: `Uhrzeit: ${stundenbereichText(f.stunde_von, f.stunde_bis)}`,
            entfernen: () => setzeFilter({ stunde_von: 0, stunde_bis: 23 }),
        });
    }

    liste.replaceChildren();
    if (chips.length === 0) {
        const leer = document.createElement('li');
        leer.className = 'aktive-filter__leer';
        leer.textContent = 'keine – es werden alle Unfälle berücksichtigt';
        liste.append(leer);
        return;
    }
    for (const chip of chips) {
        const li = document.createElement('li');
        li.className = 'chip';
        const text = document.createElement('span');
        text.textContent = chip.text;
        const knopf = document.createElement('button');
        knopf.type = 'button';
        knopf.textContent = '×';
        knopf.title = 'Filter entfernen';
        knopf.setAttribute('aria-label', `Filter „${chip.text}“ entfernen`);
        knopf.addEventListener('click', chip.entfernen);
        li.append(text, knopf);
        liste.append(li);
    }
}
