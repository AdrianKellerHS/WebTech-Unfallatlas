<?php
/**
 * Der gemeinsame Filterzustand aller Ansichten.
 *
 * Karte, Kennzahlen, Diagramme und Tabelle schicken dieselben Filterparameter.
 * Diese Klasse prüft sie und übersetzt sie in eine WHERE-Bedingung mit
 * Platzhaltern. Damit beruhen alle Ansichten nachweislich auf demselben Filter.
 *
 * Verknüpfung:
 *   - verschiedene Filter werden mit UND verknüpft,
 *   - mehrere Werte innerhalb eines Filters mit ODER (z. B. Jahr 2021 oder 2022),
 *   - Ausnahme Beteiligung: Alle gewählten Verkehrsarten müssen beteiligt sein (UND).
 *
 * Query-Parameter (alle optional, Listen kommagetrennt):
 *   jahr, monat, wochentag, stunde_von, stunde_bis, kategorie, art, typ,
 *   licht, strassenzustand, land, beteiligt (rad,pkw,fuss,krad,gkfz,sonstige),
 *   west, ost, sued, nord (Kartenausschnitt in WGS 84, nur gemeinsam)
 */

declare(strict_types=1);

require_once __DIR__ . '/api.php';

final class UnfallFilter
{
    /** Beteiligungs-Schlüssel => Spalte und Bezeichnung */
    public const BETEILIGUNGEN = [
        'rad'      => ['spalte' => 'ist_rad',      'bezeichnung' => 'Fahrrad'],
        'pkw'      => ['spalte' => 'ist_pkw',      'bezeichnung' => 'Pkw'],
        'fuss'     => ['spalte' => 'ist_fuss',     'bezeichnung' => 'Fußverkehr'],
        'krad'     => ['spalte' => 'ist_krad',     'bezeichnung' => 'Kraftrad'],
        'gkfz'     => ['spalte' => 'ist_gkfz',     'bezeichnung' => 'Güterkraftfahrzeug'],
        'sonstige' => ['spalte' => 'ist_sonstige', 'bezeichnung' => 'Sonstige'],
    ];

    /** Listenfilter: Parameter => [Spalte, Minimum, Maximum, Bezeichnung] */
    private const LISTEN = [
        'jahr'            => ['jahr',               2000, 2100, 'Jahr'],
        'monat'           => ['monat',              1,    12,   'Monat'],
        'wochentag'       => ['wochentag_id',       1,    7,    'Wochentag'],
        'kategorie'       => ['kategorie_id',       1,    3,    'Unfallkategorie'],
        'art'             => ['art_id',             1,    10,   'Unfallart'],
        'typ'             => ['typ_id',             1,    7,    'Unfalltyp'],
        'licht'           => ['licht_id',           0,    2,    'Lichtverhältnisse'],
        'strassenzustand' => ['strassenzustand_id', 0,    2,    'Straßenzustand'],
        'land'            => [null,                 1,    16,   'Bundesland'],
    ];

    /** @var array<string, int[]> */
    private array $listen = [];
    private int $stundeVon = 0;
    private int $stundeBis = 23;
    /** @var string[] */
    private array $beteiligt = [];
    /** @var float[]|null Kartenausschnitt [Süd, Nord, West, Ost]; null = ganz Deutschland */
    private ?array $ausschnitt = null;

    public static function ausAnfrage(array $q): self
    {
        $f = new self();
        foreach (self::LISTEN as $param => [, $min, $max, $bezeichnung]) {
            $f->listen[$param] = param_liste($q, $param, $min, $max, $bezeichnung);
        }

        $f->stundeVon = param_int($q, 'stunde_von', 0, 23, 0, 'Stunde von');
        $f->stundeBis = param_int($q, 'stunde_bis', 0, 23, 23, 'Stunde bis');
        if ($f->stundeVon > $f->stundeBis) {
            throw new ApiFehler('Ungültiger Zeitraum: „Stunde von“ darf nicht größer als „Stunde bis“ sein.');
        }

        if (isset($q['beteiligt']) && $q['beteiligt'] !== '') {
            if (!is_string($q['beteiligt'])) {
                throw new ApiFehler('Ungültiger Wert für „Beteiligung“.');
            }
            foreach (explode(',', $q['beteiligt']) as $schluessel) {
                $schluessel = trim($schluessel);
                if (!isset(self::BETEILIGUNGEN[$schluessel])) {
                    $erlaubt = implode(', ', array_keys(self::BETEILIGUNGEN));
                    throw new ApiFehler("Ungültiger Wert für „Beteiligung“: „{$schluessel}“ (erlaubt: {$erlaubt}).");
                }
                $f->beteiligt[$schluessel] = $schluessel;
            }
            $f->beteiligt = array_values($f->beteiligt);
        }

        // Kartenausschnitt: Sobald eine Grenze angegeben ist, sind alle vier Pflicht
        if (isset($q['west']) || isset($q['ost']) || isset($q['sued']) || isset($q['nord'])) {
            $west = param_float($q, 'west', -180, 180, 'Kartenausschnitt West');
            $ost  = param_float($q, 'ost',  -180, 180, 'Kartenausschnitt Ost');
            $sued = param_float($q, 'sued', -90,  90,  'Kartenausschnitt Süd');
            $nord = param_float($q, 'nord', -90,  90,  'Kartenausschnitt Nord');
            if ($west >= $ost || $sued >= $nord) {
                throw new ApiFehler('Ungültiger Kartenausschnitt.');
            }
            $f->ausschnitt = [$sued, $nord, $west, $ost];
        }
        return $f;
    }

    public function hatAusschnitt(): bool
    {
        return $this->ausschnitt !== null;
    }

    /**
     * Liefert die Bedingungen und Parameter für die Tabelle `unfall` mit dem Alias $a.
     * @return array{0: string[], 1: array}
     */
    public function bedingungen(string $a = 'u'): array
    {
        $bed = [];
        $params = [];

        foreach (self::LISTEN as $param => [$spalte]) {
            $werte = $this->listen[$param];
            if ($werte === [] || $spalte === null) {
                continue;
            }
            $bed[] = "$a.$spalte IN (" . implode(',', array_fill(0, count($werte), '?')) . ')';
            array_push($params, ...$werte);
        }

        // Bundesland: Die ersten beiden Stellen des Gemeindeschlüssels (nutzt den Index)
        if ($this->listen['land'] !== []) {
            $oder = [];
            foreach ($this->listen['land'] as $land) {
                $oder[] = "$a.gemeinde_key LIKE ?";
                $params[] = sprintf('%02d%%', $land);
            }
            $bed[] = '(' . implode(' OR ', $oder) . ')';
        }

        if ($this->stundeVon > 0 || $this->stundeBis < 23) {
            $bed[] = "$a.stunde BETWEEN ? AND ?";
            $params[] = $this->stundeVon;
            $params[] = $this->stundeBis;
        }

        // Alle gewählten Verkehrsarten müssen beteiligt sein.
        // ist_gkfz ist 2017 NULL (nicht erhoben) und erfüllt die Bedingung dann nicht.
        foreach ($this->beteiligt as $schluessel) {
            $bed[] = "$a." . self::BETEILIGUNGEN[$schluessel]['spalte'] . ' = 1';
        }

        // `long` ist in MySQL ein reserviertes Wort und muss in Backticks stehen.
        if ($this->ausschnitt !== null) {
            $bed[] = "$a.lat BETWEEN ? AND ?";
            $bed[] = "$a.`long` BETWEEN ? AND ?";
            array_push($params, ...$this->ausschnitt);
        }

        return [$bed, $params];
    }

    /** Fertige WHERE-Klausel mit ihren Parametern. */
    public function where(string $a = 'u'): array
    {
        [$bed, $params] = $this->bedingungen($a);
        return [$bed === [] ? '' : 'WHERE ' . implode(' AND ', $bed), $params];
    }
}
