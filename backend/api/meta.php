<?php
/**
 * GET api/meta.php
 *
 * Stammdaten für den Aufbau der Filter und die Beschriftung aller Ansichten:
 * Kodierungen mit Klartext, vorhandene Jahre und die Abdeckung der
 * Bundesländer je Jahr.
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/api.php';
require_once __DIR__ . '/../lib/filter.php';

api_ausfuehren(function (): array {
    $pdo = db();
    $liste = fn(string $sql): array => $pdo->query($sql)->fetchAll();

    $bundeslaender = $liste('SELECT land_id AS id, name AS bezeichnung FROM bundesland ORDER BY name');
    $namen = array_column($bundeslaender, 'bezeichnung', 'id');

    // Welche Bundesländer sind in welchem Jahr enthalten?
    $abdeckung = [];
    $zeilen = $pdo->query(
        'SELECT jahr, CAST(LEFT(gemeinde_key, 2) AS UNSIGNED) AS land, COUNT(*) AS anzahl
           FROM unfall GROUP BY jahr, land ORDER BY jahr, land'
    )->fetchAll();
    foreach ($zeilen as $z) {
        $abdeckung[$z['jahr']] ??= ['jahr' => $z['jahr'], 'anzahl' => 0, 'laender' => []];
        $abdeckung[$z['jahr']]['anzahl'] += $z['anzahl'];
        $abdeckung[$z['jahr']]['laender'][] = $z['land'];
    }
    foreach ($abdeckung as &$jahr) {
        $jahr['fehlende_laender'] = array_values(array_map(
            fn($id) => $namen[$id],
            array_diff(array_keys($namen), $jahr['laender'])
        ));
    }
    unset($jahr);

    $beteiligungen = [];
    foreach (UnfallFilter::BETEILIGUNGEN as $id => $b) {
        $beteiligungen[] = ['id' => $id, 'bezeichnung' => $b['bezeichnung']];
    }

    return [
        'jahre'            => array_keys($abdeckung),
        'abdeckung'        => array_values($abdeckung),
        'kategorien'       => $liste('SELECT id, bezeichnung FROM unfallkategorie ORDER BY id'),
        'arten'            => $liste('SELECT id, bezeichnung FROM unfallart ORDER BY id'),
        'typen'            => $liste('SELECT id, bezeichnung FROM unfalltyp ORDER BY id'),
        'lichtverhaeltnisse' => $liste('SELECT id, bezeichnung FROM lichtverhaeltnis ORDER BY id'),
        'strassenzustaende'  => $liste('SELECT id, bezeichnung FROM strassenzustand ORDER BY id'),
        'wochentage'       => $liste('SELECT id, bezeichnung, sortierung FROM wochentag ORDER BY sortierung'),
        'bundeslaender'    => $bundeslaender,
        'beteiligungen'    => $beteiligungen,
        'karte_max_punkte' => konfiguration()['karte_max_punkte'],
    ];
});
