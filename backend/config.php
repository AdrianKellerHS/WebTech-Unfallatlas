<?php
/**
 * Konfiguration des Backends.
 * Alle Werte lassen sich über Umgebungsvariablen überschreiben.
 */
return [
    'db' => [
        'host' => getenv('DB_HOST') ?: '127.0.0.1',
        'port' => getenv('DB_PORT') ?: '3306',
        'name' => getenv('DB_NAME') ?: 'unfallatlas',
        'user' => getenv('DB_USER') ?: 'root',
        'pass' => getenv('DB_PASS') !== false ? (string) getenv('DB_PASS') : '',
    ],

    // Bis zu dieser Anzahl zeigt die Karte jeden Unfall einzeln.
    // Liegen mehr im Ausschnitt, werden sie zu großen Punkten zusammengefasst.
    'karte_max_punkte' => 500,

    // Seitengröße der Ergebnistabelle
    'tabelle_seitengroesse_standard' => 25,
    'tabelle_seitengroesse_max'      => 100,
];
