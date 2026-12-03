// Diagramme mit Chart.js (global als window.Chart geladen)
//
// Direkte Interaktion: Ein Klick auf einen Balken setzt bzw. entfernt den
// passenden Filter. Dadurch aktualisieren sich Karte, Tabelle, Kennzahlen
// und die anderen Diagramme.

import { zahl, prozent, stundeText } from './hilfen.js';
import { holeFilter, setzeFilter, umschalten, stundeIstGefiltert } from './zustand.js';

const FARBE = '#1d5fa8';
const FARBE_AUSGEWAEHLT = '#0b3a6e';
const FARBE_NICHT_AUSGEWAEHLT = '#a9c3e0';

const diagramme = {};
let meta = null;

function balkendiagramm(canvas, { horizontal = false, beiKlick, tooltipTitel }) {
    return new Chart(canvas, {
        type: 'bar',
        data: { labels: [], datasets: [{ data: [], backgroundColor: [], borderRadius: 3 }] },
        options: {
            indexAxis: horizontal ? 'y' : 'x',
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 250 },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => tooltipTitel(items[0].dataIndex),
                        label: (item) => {
                            const summe = item.dataset.data.reduce((a, b) => a + b, 0);
                            return `${zahl(item.raw)} Unfälle (${prozent(item.raw, summe)})`;
                        },
                    },
                },
            },
            scales: {
                [horizontal ? 'x' : 'y']: {
                    beginAtZero: true,
                    ticks: { callback: (v) => zahl(v) },
                },
                [horizontal ? 'y' : 'x']: { grid: { display: false } },
            },
            onClick: (_e, elemente) => {
                if (elemente.length > 0) beiKlick(elemente[0].index);
            },
            onHover: (e, elemente) => {
                e.native.target.style.cursor = elemente.length > 0 ? 'pointer' : 'default';
            },
        },
    });
}

export function diagrammeAufbauen(metadaten) {
    meta = metadaten;

    diagramme.jahr = balkendiagramm(document.getElementById('diagramm-jahr'), {
        beiKlick: (i) => umschalten('jahr', meta.jahre[i]),
        tooltipTitel: (i) => `Jahr ${meta.jahre[i]}`,
    });

    diagramme.stunde = balkendiagramm(document.getElementById('diagramm-stunde'), {
        // Klick auf eine Stunde filtert genau diese Stunde, erneuter Klick hebt den Filter auf
        beiKlick: (h) => {
            const f = holeFilter();
            const nurDiese = f.stunde_von === h && f.stunde_bis === h;
            setzeFilter(nurDiese ? { stunde_von: 0, stunde_bis: 23 } : { stunde_von: h, stunde_bis: h });
        },
        tooltipTitel: (h) => stundeText(h),
    });

    diagramme.typ = balkendiagramm(document.getElementById('diagramm-typ'), {
        horizontal: true,
        beiKlick: (i) => umschalten('typ', meta.typen[i].id),
        tooltipTitel: (i) => meta.typen[i].bezeichnung,
    });
}

/** Farben: ausgewählte Balken dunkel, übrige hell – solange ein Filter aktiv ist */
function farben(anzahl, istAusgewaehlt, filterAktiv) {
    return Array.from({ length: anzahl }, (_, i) =>
        !filterAktiv ? FARBE : istAusgewaehlt(i) ? FARBE_AUSGEWAEHLT : FARBE_NICHT_AUSGEWAEHLT);
}

function setzeDaten(diagramm, labels, werte, hintergrund) {
    diagramm.data.labels = labels;
    diagramm.data.datasets[0].data = werte;
    diagramm.data.datasets[0].backgroundColor = hintergrund;
    diagramm.update();
}

/** Aktualisiert alle Diagramme mit den Verteilungen aus statistik.php */
export function diagrammeAktualisieren(statistik) {
    const f = holeFilter();

    // Jahr: alle Jahre anzeigen, auch wenn sie durch Filter 0 Unfälle haben
    const proJahr = new Map(statistik.nach_jahr.map((e) => [e.jahr, e.anzahl]));
    setzeDaten(
        diagramme.jahr,
        meta.jahre.map(String),
        meta.jahre.map((j) => proJahr.get(j) ?? 0),
        farben(meta.jahre.length, (i) => f.jahr.includes(meta.jahre[i]), f.jahr.length > 0),
    );

    setzeDaten(
        diagramme.stunde,
        statistik.nach_stunde.map((e) => String(e.stunde)),
        statistik.nach_stunde.map((e) => e.anzahl),
        farben(24, (h) => h >= f.stunde_von && h <= f.stunde_bis, stundeIstGefiltert(f)),
    );

    const proTyp = new Map(statistik.nach_typ.map((e) => [e.typ, e.anzahl]));
    setzeDaten(
        diagramme.typ,
        meta.typen.map((t) => t.bezeichnung),
        meta.typen.map((t) => proTyp.get(t.id) ?? 0),
        farben(meta.typen.length, (i) => f.typ.includes(meta.typen[i].id), f.typ.length > 0),
    );
}
