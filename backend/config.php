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

    // Höchstzahl an Einzelpunkten, die die Karte für einen Ausschnitt lädt.
    // Liegen mehr Unfälle im Ausschnitt, fordert das Frontend zum Hineinzoomen auf.
    'karte_max_punkte' => 8000,

    // Seitengröße der Ergebnistabelle
    'tabelle_seitengroesse_standard' => 25,
    'tabelle_seitengroesse_max'      => 100,
];
