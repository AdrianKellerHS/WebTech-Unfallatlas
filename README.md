# Unfallatlas – Dashboard zur Analyse von Verkehrsunfällen

Datenbankgestützte Webanwendung, mit der räumliche und inhaltliche Muster in den
Unfallortdaten des Unfallatlas (2016–2022, ca. 1,55 Mio. Unfälle) interaktiv
untersucht werden können: Karte, Kennzahlen, Diagramme und Tabelle beruhen auf
einem gemeinsamen, kombinierbaren Filter.

## Ordnerstruktur

```
Projektaufgabe/
├── backend/               PHP-Backend (HTTP-Schnittstelle, JSON)
│   ├── config.php         Datenbankverbindung und Grenzwerte
│   ├── lib/               gemeinsame Funktionen: DB, Fehler, Filter, Beschriftung
│   └── api/               Endpunkte (siehe unten)
├── frontend/              HTML, CSS, JavaScript (ES-Module, kein Framework)
│   ├── index.html
│   ├── css/style.css
│   └── js/                main, zustand, api, filter, karte, diagramme, tabelle, …
├── Datenbank/             create_tables.sql, import.py, ER-Diagramm.drawio
├── Datengrundlagen/       CSV-Dateien des Unfallatlas, Grundbegriffe (PDF)
├── router.php             Router für den PHP-Entwicklungsserver
├── BIBLIOTHEKEN.md        Begründung der Karten- und Diagrammbibliothek
└── README.md              diese Startanleitung
```

## Voraussetzungen

- **XAMPP** mit MariaDB/MySQL und PHP 8.1 oder neuer (getestet: MariaDB 10.4.32, PHP 8.2.12)
- **Python 3** mit dem Paket **PyMySQL** (nur für den einmaligen Import)
- aktueller Desktop-Browser (Chrome, Firefox, Edge) mit Internetverbindung
  (Hintergrundkarte von OpenStreetMap, Bibliotheken per CDN)

## Einrichtung

### 1. MySQL-Puffer vergrößern (einmalig, wichtig für die Ladezeiten)

XAMPP stellt MySQL standardmäßig nur 16 MB Arbeitsspeicher als Puffer zur
Verfügung. Die Unfalltabelle belegt mit Indizes rund 380 MB; Abfragen dauern
damit teils über 10 Sekunden. In `C:\xampp\mysql\bin\my.ini` daher setzen:

```ini
innodb_buffer_pool_size=512M
```

Danach MySQL im XAMPP Control Panel neu starten.

### 2. Datenbank anlegen

MySQL im XAMPP Control Panel starten, dann im Projektordner:

```powershell
Get-Content Datenbank\create_tables.sql | C:\xampp\mysql\bin\mysql.exe -u root
```

Das Skript legt die Datenbank `unfallatlas` mit allen Tabellen an (vorhandene Tabellen werden ersetzt).

### 3. Unfalldaten importieren

```powershell
pip install pymysql
python Datenbank\import.py
```

Der Import liest alle CSV-Dateien aus `Datengrundlagen/`, vereinheitlicht die
je Jahrgang unterschiedlichen Spaltennamen, prüft jeden Wert und schreibt das
Protokoll nach `Datenbank/import.log`. Dauer: ca. 10 Minuten.
Details zur Kodierung stehen im Kopf von `import.py`.

### 4. Konfiguration (optional)

Die Verbindungsdaten stehen in `backend/config.php` (Standard: `root` ohne
Passwort auf `127.0.0.1:3306`, Datenbank `unfallatlas`). Sie lassen sich auch
über die Umgebungsvariablen `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` und
`DB_PASS` setzen – das gilt für Backend und Importskript gleichermaßen.

### 5. Anwendung starten

Im Projektordner den PHP-Entwicklungsserver starten:

```powershell
C:\xampp\php\php.exe -S localhost:8000 router.php
```

Dann im Browser öffnen: <http://localhost:8000/>

Der Router liefert nur `frontend/` und `backend/api/` aus. Konfiguration,
Bibliotheksdateien, Datenbankskripte und CSV-Dateien sind über HTTP nicht erreichbar.

## HTTP-Schnittstelle

Alle Endpunkte antworten mit JSON. Fehler kommen als `{"fehler": "…"}` mit
passendem HTTP-Status (400 bei ungültigen Eingaben, 404, 503 bei Datenbankproblemen).

| Endpunkt | Zweck |
|---|---|
| `GET backend/api/meta.php` | Kodierungen mit Klartext, Jahre, Abdeckung der Bundesländer je Jahr |
| `GET backend/api/statistik.php?<Filter>` | Kennzahlen sowie Verteilung nach Jahr, Stunde, Unfalltyp |
| `GET backend/api/punkte.php?zoom&<Filter>` | Unfallorte im Kartenausschnitt: bis 500 einzeln, darüber zu Gruppen zusammengefasst (Ausschnitt ist hier Pflicht) |
| `GET backend/api/unfaelle.php?seite&groesse&sortierung&richtung&<Filter>` | Tabellenseite, beschriftet |
| `GET backend/api/unfall.php?id=…` | alle Details eines Unfalls |

**Filterparameter** (alle optional, Listen kommagetrennt): `jahr`, `monat`,
`wochentag` (1 = Sonntag … 7 = Samstag), `stunde_von`, `stunde_bis`,
`kategorie` (1–3), `art` (1–10), `typ` (1–7), `licht` (0–2),
`strassenzustand` (0–2), `land` (1–16),
`beteiligt` (`rad`, `pkw`, `fuss`, `krad`, `gkfz`, `sonstige`),
`west`, `ost`, `sued`, `nord` (Kartenausschnitt in Grad, nur alle vier gemeinsam).

Verschiedene Filter werden mit UND verknüpft, mehrere Werte eines Filters mit
ODER. Ausnahme `beteiligt`: Alle gewählten Verkehrsarten müssen beteiligt sein.
Alle Endpunkte nutzen dieselbe Filterklasse (`backend/lib/filter.php`), damit
alle Ansichten jederzeit auf demselben Filterzustand beruhen. Der sichtbare
Kartenausschnitt gehört dazu: Nach dem Verschieben oder Zoomen laden Karte,
Kennzahlen, Diagramme und Liste neu.

## Bekannte Einschränkungen

- **Unvollständige Länderabdeckung:** 2016 liefern nur 8 Bundesländer Daten,
  erst ab 2020 alle 16. Jahresvergleiche ohne Länderfilter sind verzerrt; die
  Anwendung weist darauf hin.
- **Güterkraftfahrzeuge 2017:** Die Beteiligung wurde 2017 nicht erhoben
  (`NULL`). Beim Filter „Güterkraftfahrzeug“ fehlen daher Unfälle aus 2017.
- **Nur Unfälle mit Personenschaden:** Der Unfallatlas enthält keine reinen Sachschadensunfälle.
- **Kartenpunkte:** Bis 500 Unfälle im Ausschnitt werden einzeln gezeigt, darüber
  fasst ein Raster sie zu großen Punkten zusammen (Grenze: `karte_max_punkte`
  in `backend/config.php`). Das Raster richtet sich nicht nach Orts- oder Landesgrenzen.
- **Entwicklungsserver:** Der PHP-Entwicklungsserver bearbeitet Anfragen
  nacheinander. Für die Demonstration genügt das; für den Betrieb wäre Apache besser geeignet.
