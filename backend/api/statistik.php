<?php
/**
 * GET api/statistik.php?<Filter>
 *
 * Kennzahlen und Verteilungen für die Diagramme – alles aus EINER Abfrage
 * über die gefilterten Unfälle. Die Datenbank gruppiert nach Jahr, Stunde und
 * Unfalltyp; PHP summiert daraus Kennzahlen und die einzelnen Verteilungen.
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/api.php';
require_once __DIR__ . '/../lib/filter.php';

api_ausfuehren(function (): array {
    $filter = UnfallFilter::ausAnfrage($_GET);
    [$where, $params] = $filter->where('u');

    $stmt = db()->prepare(
        "SELECT u.jahr, u.stunde, u.typ_id,
                COUNT(*)                  AS anzahl,
                SUM(u.kategorie_id = 1)   AS getoetet,
                SUM(u.kategorie_id = 2)   AS schwer,
                SUM(u.licht_id = 2)       AS dunkel
           FROM unfall u
           $where
          GROUP BY u.jahr, u.stunde, u.typ_id"
    );
    $stmt->execute($params);

    $kennzahlen = ['anzahl' => 0, 'mit_getoeteten' => 0, 'mit_schwerverletzten' => 0, 'bei_dunkelheit' => 0];
    $nachJahr = [];
    $nachStunde = array_fill(0, 24, 0);
    $nachTyp = [];

    foreach ($stmt as $z) {
        $n = (int) $z['anzahl'];
        $kennzahlen['anzahl']               += $n;
        $kennzahlen['mit_getoeteten']       += (int) $z['getoetet'];
        $kennzahlen['mit_schwerverletzten'] += (int) $z['schwer'];
        $kennzahlen['bei_dunkelheit']       += (int) $z['dunkel'];
        $nachJahr[$z['jahr']] = ($nachJahr[$z['jahr']] ?? 0) + $n;
        $nachStunde[$z['stunde']] += $n;
        $nachTyp[$z['typ_id']] = ($nachTyp[$z['typ_id']] ?? 0) + $n;
    }
    ksort($nachJahr);
    ksort($nachTyp);

    $alsListe = fn(array $werte, string $schluessel): array => array_map(
        fn($k, $v) => [$schluessel => $k, 'anzahl' => $v],
        array_keys($werte),
        array_values($werte)
    );

    return [
        'kennzahlen'  => $kennzahlen,
        'nach_jahr'   => $alsListe($nachJahr, 'jahr'),
        'nach_stunde' => $alsListe($nachStunde, 'stunde'),
        'nach_typ'    => $alsListe($nachTyp, 'typ'),
    ];
});
