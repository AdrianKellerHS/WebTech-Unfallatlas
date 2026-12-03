<?php
/**
 * Gemeinsame Grundlage aller API-Endpunkte:
 * Datenbankverbindung, JSON-Antworten, Fehlerbehandlung und Parameterprüfung.
 */

declare(strict_types=1);

ini_set('display_errors', '0'); // Fehler nie als HTML in die JSON-Antwort schreiben

/** Fehler, die als verständliche Meldung an das Frontend gehen. */
final class ApiFehler extends RuntimeException
{
    public function __construct(string $meldung, public readonly int $status = 400)
    {
        parent::__construct($meldung);
    }
}

function konfiguration(): array
{
    static $konfiguration = null;
    return $konfiguration ??= require __DIR__ . '/../config.php';
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = konfiguration()['db'];
        $pdo = new PDO(
            "mysql:host={$c['host']};port={$c['port']};dbname={$c['name']};charset=utf8mb4",
            $c['user'],
            $c['pass'],
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false, // echte Prepared Statements, Zahlen bleiben Zahlen
            ]
        );
    }
    return $pdo;
}

/**
 * Führt einen Endpunkt aus und sendet das Ergebnis als JSON.
 * Jeder Fehler wird in eine JSON-Antwort {"fehler": "..."} mit passendem Statuscode übersetzt.
 */
function api_ausfuehren(callable $handler): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');

    try {
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
            throw new ApiFehler('Es sind nur GET-Anfragen erlaubt.', 405);
        }
        $daten = $handler();
        echo json_encode($daten, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    } catch (ApiFehler $e) {
        fehler_senden($e->getMessage(), $e->status);
    } catch (PDOException $e) {
        error_log('[unfallatlas] Datenbankfehler: ' . $e->getMessage());
        fehler_senden('Die Datenbank ist nicht erreichbar oder die Abfrage ist fehlgeschlagen. Bitte prüfen, ob MySQL läuft.', 503);
    } catch (Throwable $e) {
        error_log('[unfallatlas] Interner Fehler: ' . $e->getMessage());
        fehler_senden('Interner Serverfehler. Bitte später erneut versuchen.', 500);
    }
}

function fehler_senden(string $meldung, int $status): void
{
    http_response_code($status);
    echo json_encode(['fehler' => $meldung], JSON_UNESCAPED_UNICODE);
}

// ---------------------------------------------------------------------------
// Parameterprüfung
// ---------------------------------------------------------------------------

/** Liest eine Ganzzahl aus den Query-Parametern; fehlt sie, gilt $standard. */
function param_int(array $q, string $name, int $min, int $max, ?int $standard, string $bezeichnung): ?int
{
    if (!isset($q[$name]) || $q[$name] === '') {
        return $standard;
    }
    $wert = $q[$name];
    if (!is_string($wert) || !preg_match('/^-?\d+$/', $wert)) {
        throw new ApiFehler("Ungültiger Wert für „{$bezeichnung}“: Es wird eine ganze Zahl erwartet.");
    }
    $zahl = (int) $wert;
    if ($zahl < $min || $zahl > $max) {
        throw new ApiFehler("Ungültiger Wert für „{$bezeichnung}“: {$zahl} (erlaubt: {$min} bis {$max}).");
    }
    return $zahl;
}

/** Liest eine Pflicht-Dezimalzahl (Koordinaten des Kartenausschnitts). */
function param_float(array $q, string $name, float $min, float $max, string $bezeichnung): float
{
    $wert = $q[$name] ?? null;
    if (!is_string($wert) || !is_numeric($wert)) {
        throw new ApiFehler("Fehlender oder ungültiger Wert für „{$bezeichnung}“.");
    }
    // Leaflet liefert bei weit herausgezoomter Karte Werte außerhalb des Wertebereichs -> begrenzen
    return max($min, min($max, (float) $wert));
}

/**
 * Liest eine kommagetrennte Liste von Ganzzahlen, z. B. "2021,2022".
 * Leere oder fehlende Liste = keine Einschränkung.
 */
function param_liste(array $q, string $name, int $min, int $max, string $bezeichnung): array
{
    if (!isset($q[$name]) || $q[$name] === '') {
        return [];
    }
    if (!is_string($q[$name])) {
        throw new ApiFehler("Ungültiger Wert für „{$bezeichnung}“.");
    }
    $werte = [];
    foreach (explode(',', $q[$name]) as $teil) {
        $teil = trim($teil);
        if (!preg_match('/^\d+$/', $teil) || (int) $teil < $min || (int) $teil > $max) {
            throw new ApiFehler("Ungültiger Wert für „{$bezeichnung}“: „{$teil}“ (erlaubt: {$min} bis {$max}).");
        }
        $werte[(int) $teil] = true;
    }
    $werte = array_keys($werte);
    sort($werte);
    return $werte;
}
