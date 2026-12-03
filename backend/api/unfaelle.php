<?php
/**
 * GET api/unfaelle.php?seite=1&groesse=25&sortierung=datum&richtung=desc&<Filter>
 *
 * Seitenweise Ergebnistabelle der gefilterten Unfälle mit Klartext-Beschriftung.
 * Die Gesamtzahl der Treffer liefert statistik.php (gleicher Filter).
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/api.php';
require_once __DIR__ . '/../lib/filter.php';
require_once __DIR__ . '/../lib/beschriftung.php';

/** Erlaubte Sortierungen (Whitelist – nie Benutzereingaben direkt ins SQL) */
const SORTIERUNGEN = [
    'datum'     => ['u.jahr', 'u.monat'],
    'stunde'    => ['u.stunde'],
    'kategorie' => ['u.kategorie_id'],
    'land'      => ['u.gemeinde_key'],
];

api_ausfuehren(function (): array {
    $filter = UnfallFilter::ausAnfrage($_GET);
    $k = konfiguration();

    $seite   = param_int($_GET, 'seite', 1, 1_000_000, 1, 'Seite');
    $groesse = param_int($_GET, 'groesse', 1, $k['tabelle_seitengroesse_max'], $k['tabelle_seitengroesse_standard'], 'Seitengröße');

    $sortierung = $_GET['sortierung'] ?? 'datum';
    if (!is_string($sortierung) || !isset(SORTIERUNGEN[$sortierung])) {
        throw new ApiFehler('Ungültige Sortierung. Erlaubt: ' . implode(', ', array_keys(SORTIERUNGEN)) . '.');
    }
    $richtung = $_GET['richtung'] ?? 'desc';
    if (!in_array($richtung, ['asc', 'desc'], true)) {
        throw new ApiFehler('Ungültige Sortierrichtung. Erlaubt: asc, desc.');
    }
    $spalten = array_merge(SORTIERUNGEN[$sortierung], ['u.unfall_id']);
    $orderBy = implode(', ', array_map(fn($s) => "$s $richtung", $spalten));
    $orderByAussen = str_replace('u.', 'x.', $orderBy);

    [$where, $params] = $filter->where('u');

    // Ein Datensatz mehr als nötig: daran erkennt man, ob es eine weitere Seite gibt.
    // Beide Werte sind oben als Ganzzahl geprüft und dürfen daher direkt ins SQL.
    $limit  = $groesse + 1;
    $offset = ($seite - 1) * $groesse;

    // Erst die IDs der Seite bestimmen (schnell über die Indizes), dann beschriften.
    // STRAIGHT_JOIN erzwingt diese Reihenfolge; sonst beginnt MariaDB teils bei den
    // kleinen Lookup-Tabellen und verknüpft zuerst alle Unfälle (mehrere Sekunden).
    $sql = "SELECT STRAIGHT_JOIN " . UNFALL_BESCHRIFTET_SPALTEN . "
              FROM (SELECT u.unfall_id, u.jahr, u.monat, u.stunde, u.kategorie_id, u.gemeinde_key
                      FROM unfall u $where
                     ORDER BY $orderBy
                     LIMIT $limit OFFSET $offset) x
              JOIN unfall u ON u.unfall_id = x.unfall_id
              " . UNFALL_BESCHRIFTET_JOINS . "
             ORDER BY $orderByAussen";

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $zeilen = $stmt->fetchAll();

    $hatMehr = count($zeilen) > $groesse;
    $zeilen = array_slice($zeilen, 0, $groesse);

    return [
        'seite'      => $seite,
        'groesse'    => $groesse,
        'hat_mehr'   => $hatMehr,
        'sortierung' => $sortierung,
        'richtung'   => $richtung,
        'zeilen'     => array_map('unfall_aufbereiten', $zeilen),
    ];
});
