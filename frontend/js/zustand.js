// Der eine, gemeinsame Filterzustand.
// Karte, Kennzahlen, Diagramme und Tabelle lesen alle diesen Zustand und
// werden bei jeder Änderung benachrichtigt.

const LISTEN = ['jahr', 'monat', 'wochentag', 'kategorie', 'art', 'typ', 'licht', 'strassenzustand', 'land', 'beteiligt'];

const ausgangszustand = () => ({
    jahr: [],
    monat: [],
    wochentag: [],
    stunde_von: 0,
    stunde_bis: 23,
    kategorie: [],
    art: [],
    typ: [],
    licht: [],
    strassenzustand: [],
    land: [],
    beteiligt: [],
});

let filter = ausgangszustand();
/** Sichtbarer Kartenausschnitt { west, ost, sued, nord }; gilt wie ein Filter für alle Ansichten */
let ausschnitt = {};
const abonnenten = new Set();
let benachrichtigungGeplant = false;

/** Mehrere Änderungen im selben Ablauf lösen nur EINE Aktualisierung aus. */
function benachrichtigen() {
    if (benachrichtigungGeplant) return;
    benachrichtigungGeplant = true;
    queueMicrotask(() => {
        benachrichtigungGeplant = false;
        const kopie = holeFilter();
        abonnenten.forEach((fn) => fn(kopie));
    });
}

export function holeFilter() {
    return structuredClone(filter);
}

export function abonnieren(fn) {
    abonnenten.add(fn);
}

/** Setzt einzelne Filter, z. B. setzeFilter({ jahr: [2022] }) */
export function setzeFilter(aenderung) {
    filter = { ...filter, ...structuredClone(aenderung) };
    benachrichtigen();
}

/** Wird von der Karte nach jedem Verschieben oder Zoomen aufgerufen */
export function setzeAusschnitt(neu) {
    if (JSON.stringify(neu) === JSON.stringify(ausschnitt)) return;
    ausschnitt = neu;
    benachrichtigen();
}

/** Fügt einen Wert einer Liste hinzu bzw. entfernt ihn */
export function umschalten(name, wert) {
    const liste = filter[name];
    const neu = liste.includes(wert) ? liste.filter((w) => w !== wert) : [...liste, wert];
    setzeFilter({ [name]: neu.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)) });
}

export function zuruecksetzen() {
    filter = ausgangszustand();
    benachrichtigen();
}

export function stundeIstGefiltert(f = filter) {
    return f.stunde_von !== 0 || f.stunde_bis !== 23;
}

export function istLeer(f = filter) {
    return LISTEN.every((name) => f[name].length === 0) && !stundeIstGefiltert(f);
}

/** Übersetzt Filter und Kartenausschnitt in Query-Parameter für das Backend */
export function alsParameter(f = filter) {
    const params = { ...ausschnitt };
    for (const name of LISTEN) {
        if (f[name].length > 0) params[name] = f[name].join(',');
    }
    if (stundeIstGefiltert(f)) {
        params.stunde_von = f.stunde_von;
        params.stunde_bis = f.stunde_bis;
    }
    return params;
}
