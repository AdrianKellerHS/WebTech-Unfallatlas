<?php
/**
 * Router für den PHP-Entwicklungsserver.
 *
 * Start (im Projektordner):
 *     C:\xampp\php\php.exe -S localhost:8000 router.php
 *
 * Ausgeliefert werden nur das Frontend (/frontend/) und die API (/backend/api/).
 * Konfiguration, Bibliotheken, Datenbankskripte und CSV-Dateien sind über HTTP
 * nicht erreichbar – das Frontend greift so nachweislich nur über die API zu.
 */

$pfad = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '/');

if ($pfad === '/' || $pfad === '/frontend') {
    header('Location: /frontend/');
    return true;
}

if (str_contains($pfad, '..')) {
    http_response_code(400);
    return true;
}

if (str_starts_with($pfad, '/frontend/') || preg_match('#^/backend/api/[a-z]+\.php$#', $pfad)) {
    return false; // Datei normal ausliefern bzw. PHP-Skript ausführen
}

http_response_code(404);
header('Content-Type: text/plain; charset=utf-8');
echo 'Nicht gefunden';
return true;
