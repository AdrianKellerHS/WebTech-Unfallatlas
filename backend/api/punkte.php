<?php
/**
 * GET api/punkte.php?west=..&sued=..&ost=..&nord=..&zoom=..&<Filter>
 *
 * Unfallorte im aktuellen Kartenausschnitt:
 *   - Bis karte_max_punkte Unfälle: jeder Unfall einzeln (punkte).
 *   - Darüber: zusammengefasst nach einem Raster (gruppen), damit die Karte
 *     übersichtlich und schnell bleibt.
 *
 * Antwort: { anzahl, punkte: [[id, lat, long, kategorie], ...],
 *            gruppen: [{ anzahl, lat, long, getoetet, schwer, id, kategorie }, ...] }
 * (Punkte als kompakte Arrays statt Objekte, weil es viele sein können)
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/api.php';
require_once __DIR__ . '/../lib/filter.php';

/** Kantenlänge einer Rasterzelle auf dem Bildschirm in Pixeln */
const ZELLE_PIXEL = 80;

api_ausfuehren(function (): array {
    $filter = UnfallFilter::ausAnfrage($_GET);
    $zoom = param_int($_GET, 'zoom', 0, 20, 13, 'Zoomstufe');

    if (!$filter->hatAusschnitt()) {
        throw new ApiFehler('Es wurde kein Kartenausschnitt angegeben.');
    }
    [$where, $params] = $filter->where('u');

    // Einen Unfall mehr als erlaubt abfragen: daran erkennt man, ob es zu viele sind
    $max = (int) konfiguration()['karte_max_punkte'];
    $stmt = db()->prepare(
        "SELECT u.unfall_id, u.lat, u.`long`, u.kategorie_id FROM unfall u $where LIMIT " . ($max + 1)
    );
    $stmt->execute($params);
    $zeilen = $stmt->fetchAll(PDO::FETCH_NUM);

    if (count($zeilen) > $max) {
        $gruppen = gruppen_laden($where, $params, $zoom);
        return [
            'anzahl'  => array_sum(array_column($gruppen, 'anzahl')),
            'punkte'  => [],
            'gruppen' => $gruppen,
        ];
    }

    return [
        'anzahl'  => count($zeilen),
        'punkte'  => array_map(
            fn(array $z) => [(int) $z[0], (float) $z[1], (float) $z[2], (int) $z[3]],
            $zeilen
        ),
        'gruppen' => [],
    ];
});

/**
 * Legt ein Raster über die Karte und fasst alle Unfälle einer Zelle zusammen.
 * Der große Punkt sitzt am Durchschnitt der Koordinaten, also dort, wo sich
 * die Unfälle der Zelle häufen.
 */
function gruppen_laden(string $where, array $params, int $zoom): array
{
    // Bei Zoomstufe z ist die Welt 256 * 2^z Pixel breit und umfasst 360 Längengrade.
    $breite = 360 / (256 * 2 ** $zoom) * ZELLE_PIXEL;
    // Breitengrade sind auf der Karte in Deutschland um cos(51°) = 0,63 gestaucht:
    // Mit diesem Faktor sind die Zellen auf dem Bildschirm ungefähr quadratisch.
    $hoehe = $breite * cos(deg2rad(51));

    $stmt = db()->prepare(
        "SELECT COUNT(*)                          AS anzahl,
                AVG(u.lat)                        AS lat,
                AVG(u.`long`)                     AS `long`,
                SUM(u.kategorie_id = 1)           AS getoetet,
                SUM(u.kategorie_id = 2)           AS schwer,
                MIN(u.unfall_id)                  AS id,
                MIN(u.kategorie_id)               AS kategorie
           FROM unfall u
           $where
          GROUP BY FLOOR(u.lat / ?), FLOOR(u.`long` / ?)"
    );
    $stmt->execute([...$params, $hoehe, $breite]);

    return array_map(fn(array $z) => [
        'anzahl'    => (int) $z['anzahl'],
        'lat'       => round((float) $z['lat'], 5),
        'long'      => round((float) $z['long'], 5),
        'getoetet'  => (int) $z['getoetet'],
        'schwer'    => (int) $z['schwer'],
        // nur bei Gruppen mit genau einem Unfall von Bedeutung (wird als Einzelpunkt gezeigt)
        'id'        => (int) $z['id'],
        'kategorie' => (int) $z['kategorie'],
    ], $stmt->fetchAll());
}
