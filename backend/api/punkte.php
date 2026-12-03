<?php
/**
 * GET api/punkte.php?west=..&sued=..&ost=..&nord=..&<Filter>
 *
 * Unfallorte im aktuellen Kartenausschnitt. Liegen mehr Unfälle im Ausschnitt
 * als konfiguriert (karte_max_punkte), werden keine Punkte geliefert, sondern
 * nur deren Anzahl – das Frontend fordert dann zum Hineinzoomen oder Filtern auf.
 *
 * Antwort: { anzahl, zu_viele, max_punkte, punkte: [[id, lat, long, kategorie], ...] }
 * (kompakte Arrays statt Objekte, weil es tausende Punkte sein können)
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/api.php';
require_once __DIR__ . '/../lib/filter.php';

api_ausfuehren(function (): array {
    $filter = UnfallFilter::ausAnfrage($_GET);

    $west = param_float($_GET, 'west', -180, 180, 'Kartenausschnitt West');
    $ost  = param_float($_GET, 'ost',  -180, 180, 'Kartenausschnitt Ost');
    $sued = param_float($_GET, 'sued', -90,  90,  'Kartenausschnitt Süd');
    $nord = param_float($_GET, 'nord', -90,  90,  'Kartenausschnitt Nord');
    if ($west >= $ost || $sued >= $nord) {
        throw new ApiFehler('Ungültiger Kartenausschnitt.');
    }

    // `long` ist in MySQL ein reserviertes Wort und muss in Backticks stehen.
    [$where, $params] = $filter->where(
        'u',
        ['u.lat BETWEEN ? AND ?', 'u.`long` BETWEEN ? AND ?'],
        [$sued, $nord, $west, $ost]
    );

    $max = (int) konfiguration()['karte_max_punkte'];
    $stmt = db()->prepare(
        "SELECT u.unfall_id, u.lat, u.`long`, u.kategorie_id FROM unfall u $where LIMIT " . ($max + 1)
    );
    $stmt->execute($params);
    $zeilen = $stmt->fetchAll(PDO::FETCH_NUM);

    if (count($zeilen) > $max) {
        $zaehlen = db()->prepare("SELECT COUNT(*) FROM unfall u $where");
        $zaehlen->execute($params);
        return [
            'anzahl'     => (int) $zaehlen->fetchColumn(),
            'zu_viele'   => true,
            'max_punkte' => $max,
            'punkte'     => [],
        ];
    }

    return [
        'anzahl'     => count($zeilen),
        'zu_viele'   => false,
        'max_punkte' => $max,
        'punkte'     => array_map(
            fn(array $z) => [(int) $z[0], (float) $z[1], (float) $z[2], (int) $z[3]],
            $zeilen
        ),
    ];
});
