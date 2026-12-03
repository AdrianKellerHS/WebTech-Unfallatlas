<?php
/**
 * Gemeinsame SQL-Bausteine für Tabelle und Detailansicht:
 * verbindet einen Unfall mit allen Lookup-Tabellen, damit das Frontend
 * verständlich beschriftete Werte statt Codes erhält.
 */

declare(strict_types=1);

require_once __DIR__ . '/filter.php';

const UNFALL_BESCHRIFTET_SPALTEN = "
    u.unfall_id AS id, u.jahr, u.monat, u.stunde,
    w.bezeichnung AS wochentag,
    b.name AS bundesland, u.gemeinde_key,
    u.kategorie_id, k.bezeichnung AS kategorie,
    a.bezeichnung AS unfallart,
    t.bezeichnung AS unfalltyp,
    l.bezeichnung AS lichtverhaeltnis,
    s.bezeichnung AS strassenzustand,
    u.ist_rad, u.ist_pkw, u.ist_fuss, u.ist_krad, u.ist_gkfz, u.ist_sonstige,
    u.lat, u.`long`";

const UNFALL_BESCHRIFTET_JOINS = "
    JOIN wochentag w        ON w.id = u.wochentag_id
    JOIN gemeinde g         ON g.gemeinde_key = u.gemeinde_key
    JOIN kreis kr           ON kr.kreis_key = g.kreis_key
    JOIN bundesland b       ON b.land_id = kr.land_id
    JOIN unfallkategorie k  ON k.id = u.kategorie_id
    JOIN unfallart a        ON a.id = u.art_id
    JOIN unfalltyp t        ON t.id = u.typ_id
    JOIN lichtverhaeltnis l ON l.id = u.licht_id
    JOIN strassenzustand s  ON s.id = u.strassenzustand_id";

/** Bereitet eine Ergebniszeile für JSON auf (Beteiligte als Liste, Koordinaten als Zahl). */
function unfall_aufbereiten(array $z): array
{
    $beteiligte = [];
    foreach (UnfallFilter::BETEILIGUNGEN as $schluessel => $b) {
        if ((int) $z[$b['spalte']] === 1) {
            $beteiligte[] = $b['bezeichnung'];
        }
    }
    $gkfzErhoben = $z['ist_gkfz'] !== null;

    foreach (UnfallFilter::BETEILIGUNGEN as $b) {
        unset($z[$b['spalte']]);
    }
    $z['beteiligte'] = $beteiligte;
    $z['gkfz_erhoben'] = $gkfzErhoben;
    $z['lat'] = (float) $z['lat'];
    $z['long'] = (float) $z['long'];
    return $z;
}
