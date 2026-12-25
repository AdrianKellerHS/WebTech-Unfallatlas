// Diagramme mit Chart.js (global als window.Chart geladen)
//
// Direkte Interaktion: Ein Klick auf einen Balken setzt bzw. entfernt den
// passenden Filter. Dadurch aktualisieren sich Karte, Tabelle, Kennzahlen
// und die anderen Diagramme.

import { zahl, prozent, stundeText, wenigBewegung } from './hilfen.js';
import { holeFilter, setzeFilter, umschalten, stundeIstGefiltert } from './zustand.js';

const FARBE = '#0071ec';
const FARBE_NICHT_AUSGEWAEHLT = '#b9d6f7';

const diagramme = {};
let meta = null;

function balkendiagramm(canvas, { horizontal = false, beiKlick, tooltipTitel, achsenText }) {
    return new Chart(canvas, {
        type: 'bar',
        data: { labels: [], datasets: [{ data: [], backgroundColor: [], borderRadius: 4, maxBarThickness: 56 }] },
        options: {
            indexAxis: horizontal ? 'y' : 'x',
            responsive: true,
            maintainAspectRatio: false,
            // Tooltip auch neben oder über einem Balken zeigen (wichtig bei kleinen Werten)
            interaction: { mode: 'index', intersect: false, axis: horizontal ? 'y' : 'x' },
            animation: { duration: wenigBewegung() ? 0 : 250 },
            plugins: {
                legend: { display: false },
                tooltip: {
                    displayColors: false,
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
                    ticks: { callback: (v) => zahl(v), maxTicksLimit: 4, maxRotation: 0 },
                    grid: { color: '#ececee' },
                    border: { display: false },
                },
                [horizontal ? 'y' : 'x']: {
                    grid: { display: false },
                    ticks: { autoSkip: false, maxRotation: 0, ...(achsenText && { callback: achsenText }) },
                },
            },
            // Die Achse sagt, zu welchem Balken die Klickposition gehört
            onClick: (e, _elemente, diagramm) => {
                const index = horizontal
                    ? diagramm.scales.y.getValueForPixel(e.y)
                    : diagramm.scales.x.getValueForPixel(e.x);
                if (index >= 0 && index < diagramm.data.labels.length) beiKlick(index);
            },
        },
    });
}

export function diagrammeAufbauen(metadaten) {
    meta = metadaten;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 13;
    Chart.defaults.color = '#6e6e73';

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
        achsenText: (h) => (h % 3 === 0 ? `${h} Uhr` : ''),
    });

    diagramme.typ = balkendiagramm(document.getElementById('diagramm-typ'), {
        horizontal: true,
        beiKlick: (i) => umschalten('typ', meta.typen[i].id),
        tooltipTitel: (i) => meta.typen[i].bezeichnung,
    });

    // Umschalter: immer nur ein Diagramm zeigen
    document.getElementById('diagramm-wahl').addEventListener('click', (e) => {
        const gewaehlt = e.target.closest('button')?.dataset.diagramm;
        if (!gewaehlt) return;
        for (const name of Object.keys(diagramme)) {
            document.getElementById(`ansicht-${name}`).classList.toggle('sichtbar', name === gewaehlt);
            document.querySelector(`[data-diagramm="${name}"]`).setAttribute('aria-pressed', String(name === gewaehlt));
        }
    });
}

/** Farben: ausgewählte Balken kräftig, übrige hell – solange ein Filter aktiv ist */
function farben(anzahl, istAusgewaehlt, filterAktiv) {
    return Array.from({ length: anzahl }, (_, i) =>
        !filterAktiv || istAusgewaehlt(i) ? FARBE : FARBE_NICHT_AUSGEWAEHLT);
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
