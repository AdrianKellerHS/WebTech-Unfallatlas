<?php
/**
 * GET api/unfall.php?id=123
 *
 * Alle Detailinformationen zu einem Unfall, verständlich beschriftet.
 * Wird beim Klick auf einen Punkt der Karte oder eine Tabellenzeile geladen.
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/api.php';
require_once __DIR__ . '/../lib/beschriftung.php';

api_ausfuehren(function (): array {
    $id = param_int($_GET, 'id', 1, PHP_INT_MAX, null, 'Unfall-ID');
    if ($id === null) {
        throw new ApiFehler('Es wurde keine Unfall-ID angegeben.');
    }

    $stmt = db()->prepare(
        'SELECT ' . UNFALL_BESCHRIFTET_SPALTEN . ',
                kr.kreis_key, kr.regierungsbezirk,
                u.unfallkennung_landesamt, u.quelle_objectid, d.dateiname AS quelle_datei
           FROM unfall u ' . UNFALL_BESCHRIFTET_JOINS . '
           JOIN datenquelle d ON d.quelle_id = u.quelle_id
          WHERE u.unfall_id = ?'
    );
    $stmt->execute([$id]);
    $zeile = $stmt->fetch();
    if ($zeile === false) {
        throw new ApiFehler("Der Unfall mit der ID {$id} wurde nicht gefunden.", 404);
    }
    return unfall_aufbereiten($zeile);
});
