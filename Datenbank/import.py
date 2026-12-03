"""
Unfallatlas-Dashboard – Import der Unfallorte-CSV-Dateien
==========================================================

Liest alle CSV-Dateien aus ../Datengrundlagen ein und schreibt sie in die
Datenbank, die mit create_tables.sql angelegt wurde.

Voraussetzung:
    pip install pymysql

Aufruf:
    python Datenbank/import.py

Verbindungsdaten lassen sich über Umgebungsvariablen überschreiben:
    DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS

Ablauf
  1. Alle Tabellen leeren (der Import ist damit beliebig wiederholbar).
  2. Lookup-Tabellen und Bundesländer befüllen.
  3. Jede CSV-Datei einlesen, Spaltennamen vereinheitlichen, Werte prüfen
     und blockweise in die Tabelle `unfall` schreiben (eine Transaktion je Datei).
  4. Kreise und Gemeinden werden aus den Schlüsseln der Datensätze abgeleitet
     und automatisch angelegt.
  5. Ungültige Zeilen werden übersprungen und in import.log protokolliert.

Fachliche Grundlage
  Die Klartexte und Kodierungen stammen aus „Verkehrsunfälle – Grundbegriffe
  der Verkehrsunfallstatistik“ (Destatis, 2022) und der Datensatzbeschreibung
  des Unfallatlas. Wichtige Punkte daraus:

  - Unfallkategorie: Der Unfallatlas enthält nur Unfälle mit Personenschaden,
    also die Kategorien 1–3 (Getötete, Schwerverletzte, Leichtverletzte).
    Maßgeblich ist jeweils die schwerste Unfallfolge. Die Sachschadens-
    kategorien 4–6 kommen in den Daten nicht vor und werden abgelehnt.
  - Unfallart: Die Grundbegriffe nummerieren die Unfallarten von 1 bis 10,
    wobei 10 = „Unfall anderer Art“. In den CSV-Dateien ist diese Unfallart
    mit 0 kodiert. Der Import bildet 0 auf 10 ab, damit die gespeicherten
    Schlüssel der amtlichen Nummerierung entsprechen.
  - Unfalltyp: 1–7 laut Grundbegriffen (Konfliktsituation vor dem Unfall).
  - Beteiligte Verkehrsarten (Ist*-Spalten) fassen die Schlüsselnummern der
    „Arten der Verkehrsbeteiligung“ zusammen:
      IstKrad     = Kraftrad (Schlüssel 01–15)
      IstPKW      = Personenkraftwagen (21, 22)
      IstGkfz     = Güterkraftfahrzeug (40–52, 54–58)
      IstRad      = Fahrrad inkl. Pedelec (71, 72)
      IstFuss     = Fußgänger (81, 84)
      IstSonstige = alle übrigen (z. B. Busse, Straßenbahn, landwirtschaftliche
                    Zugmaschinen, übrige Kfz)
  - Erfassungsumfang: Es sind nur polizeilich aufgenommene Unfälle enthalten;
    Unfälle, an denen ausschließlich Fußgänger beteiligt sind, gehören nicht
    zur Statistik.
"""

from __future__ import annotations

import csv
import os
import re
import sys
import time
from datetime import datetime
from pathlib import Path

try:
    import pymysql
except ImportError:
    sys.exit("PyMySQL fehlt. Bitte installieren mit:  pip install pymysql")

# ---------------------------------------------------------------------------
# Konfiguration
# ---------------------------------------------------------------------------

BATCH_SIZE = 5000

CONFIG = {
    "host": os.environ.get("DB_HOST", "127.0.0.1"),
    "port": int(os.environ.get("DB_PORT", "3306")),
    "database": os.environ.get("DB_NAME", "unfallatlas"),
    "user": os.environ.get("DB_USER", "root"),
    "password": os.environ.get("DB_PASS", ""),
}

SKRIPT_ORDNER = Path(__file__).resolve().parent
DATEN_ORDNER = SKRIPT_ORDNER.parent / "Datengrundlagen"
LOG_DATEI = SKRIPT_ORDNER / "import.log"

# ---------------------------------------------------------------------------
# Lookup-Daten
# ---------------------------------------------------------------------------

BUNDESLAENDER = {
    1: "Schleswig-Holstein",
    2: "Hamburg",
    3: "Niedersachsen",
    4: "Bremen",
    5: "Nordrhein-Westfalen",
    6: "Hessen",
    7: "Rheinland-Pfalz",
    8: "Baden-Württemberg",
    9: "Bayern",
    10: "Saarland",
    11: "Berlin",
    12: "Brandenburg",
    13: "Mecklenburg-Vorpommern",
    14: "Sachsen",
    15: "Sachsen-Anhalt",
    16: "Thüringen",
}

# Grundbegriffe, „Einteilung der Unfallkategorien“ (nur Unfälle mit Personenschaden)
UNFALLKATEGORIEN = {
    1: "Unfall mit Getöteten",
    2: "Unfall mit Schwerverletzten",
    3: "Unfall mit Leichtverletzten",
}

# Grundbegriffe, „Unfallart“ (1–10; CSV-Code 0 wird auf 10 abgebildet)
UNFALLARTEN = {
    1: "Zusammenstoß mit anderem Fahrzeug, das anfährt, anhält oder im ruhenden Verkehr steht",
    2: "Zusammenstoß mit anderem Fahrzeug, das vorausfährt oder wartet",
    3: "Zusammenstoß mit anderem Fahrzeug, das seitlich in gleicher Richtung fährt",
    4: "Zusammenstoß mit anderem Fahrzeug, das entgegenkommt",
    5: "Zusammenstoß mit anderem Fahrzeug, das einbiegt oder kreuzt",
    6: "Zusammenstoß zwischen Fahrzeug und Fußgänger",
    7: "Aufprall auf ein Hindernis auf der Fahrbahn",
    8: "Abkommen von der Fahrbahn nach rechts",
    9: "Abkommen von der Fahrbahn nach links",
    10: "Unfall anderer Art",
}

# Grundbegriffe, „Unfalltyp“
UNFALLTYPEN = {
    1: "Fahrunfall",
    2: "Abbiege-Unfall",
    3: "Einbiegen/Kreuzen-Unfall",
    4: "Überschreiten-Unfall",
    5: "Unfall durch ruhenden Verkehr",
    6: "Unfall im Längsverkehr",
    7: "Sonstiger Unfall",
}

# Datensatzbeschreibung Unfallatlas
LICHTVERHAELTNISSE = {0: "Tageslicht", 1: "Dämmerung", 2: "Dunkelheit"}
STRASSENZUSTAENDE = {0: "trocken", 1: "nass/feucht/schlüpfrig", 2: "winterglatt"}

# UWOCHENTAG: 1 = Sonntag … 7 = Samstag; sortierung: Montag = 1 … Sonntag = 7
WOCHENTAGE = {
    1: ("Sonntag", 7),
    2: ("Montag", 1),
    3: ("Dienstag", 2),
    4: ("Mittwoch", 3),
    5: ("Donnerstag", 4),
    6: ("Freitag", 5),
    7: ("Samstag", 6),
}

# ---------------------------------------------------------------------------
# Spaltenzuordnung: Die Jahrgänge verwenden unterschiedliche Spaltennamen.
# Jeder einheitliche Name wird auf alle bekannten Varianten abgebildet.
# ---------------------------------------------------------------------------

SPALTEN = {
    "objectid": ["OBJECTID", "OBJECTID_1"],
    "uident": ["UIDENTSTLA", "UIDENTSTLAE"],
    "land": ["ULAND"],
    "regbez": ["UREGBEZ"],
    "kreis": ["UKREIS"],
    "gemeinde": ["UGEMEINDE"],
    "jahr": ["UJAHR"],
    "monat": ["UMONAT"],
    "stunde": ["USTUNDE"],
    "wochentag": ["UWOCHENTAG"],
    "kategorie": ["UKATEGORIE"],
    "art": ["UART"],
    "typ": ["UTYP1"],
    "licht": ["ULICHTVERH", "LICHT"],
    "strassenzustand": ["STRZUSTAND", "USTRZUSTAND", "IstStrasse", "IstStrassenzustand"],
    "rad": ["IstRad"],
    "pkw": ["IstPKW"],
    "fuss": ["IstFuss"],
    "krad": ["IstKrad"],
    "gkfz": ["IstGkfz"],
    "sonstige": ["IstSonstige", "IstSonstig"],
    "long": ["XGCSWGS84"],
    "lat": ["YGCSWGS84"],
}

# Spalten, die fehlen dürfen (werden dann als NULL gespeichert)
OPTIONALE_SPALTEN = {"uident", "gkfz"}

UNFALL_SPALTEN = [
    "quelle_id", "quelle_objectid", "unfallkennung_landesamt", "gemeinde_key",
    "jahr", "monat", "stunde", "wochentag_id", "kategorie_id", "art_id", "typ_id",
    "licht_id", "strassenzustand_id", "ist_rad", "ist_pkw", "ist_fuss", "ist_krad",
    "ist_gkfz", "ist_sonstige", "long", "lat",
]

# Backticks um alle Spaltennamen: `long` ist in MySQL/MariaDB ein reserviertes Wort.
INSERT_UNFALL = "INSERT INTO unfall ({}) VALUES ({})".format(
    ", ".join(f"`{s}`" for s in UNFALL_SPALTEN),
    ", ".join(["%s"] * len(UNFALL_SPALTEN)),
)

# ---------------------------------------------------------------------------
# Hilfsfunktionen
# ---------------------------------------------------------------------------


class UngueltigerWert(ValueError):
    """Ein Wert einer CSV-Zeile ist ungültig; die Zeile wird übersprungen."""


class Protokoll:
    def __init__(self, pfad: Path):
        self.datei = open(pfad, "w", encoding="utf-8")

    def ausgabe(self, text: str) -> None:
        zeile = f"[{datetime.now():%H:%M:%S}] {text}"
        print(zeile, flush=True)
        self.datei.write(zeile + "\n")

    def detail(self, text: str) -> None:
        self.datei.write(text + "\n")

    def schliessen(self) -> None:
        self.datei.close()


def ganzzahl(wert: str | None, feld: str, minimum: int, maximum: int) -> int:
    """Wandelt einen Zahlencode in int um; führende Nullen sind erlaubt."""
    wert = (wert or "").strip()
    if not wert.isdigit():
        raise UngueltigerWert(f"{feld}: ungültiger Wert '{wert}'")
    zahl = int(wert)
    if not minimum <= zahl <= maximum:
        raise UngueltigerWert(f"{feld}: {zahl} liegt außerhalb von {minimum}–{maximum}")
    return zahl


def dezimal(wert: str | None, feld: str, minimum: float, maximum: float) -> float:
    """Dezimalzahl mit Komma (z. B. "10,609031240000036") in float umwandeln."""
    wert = (wert or "").strip().replace(",", ".")
    try:
        zahl = round(float(wert), 6)
    except ValueError:
        raise UngueltigerWert(f"{feld}: ungültiger Wert '{wert}'") from None
    if not minimum <= zahl <= maximum:
        raise UngueltigerWert(f"{feld}: {zahl} liegt außerhalb von {minimum}–{maximum}")
    return zahl


def spalten_index(kopf: list[str], datei: str) -> dict[str, int | None]:
    """Ermittelt zu jedem einheitlichen Spaltennamen den Index in der Kopfzeile."""
    kopf = [s.replace("﻿", "").strip() for s in kopf]
    index: dict[str, int | None] = {}
    for name, varianten in SPALTEN.items():
        treffer = [v for v in varianten if v in kopf]
        if len(treffer) > 1:
            raise RuntimeError(f"{datei}: Spalte '{name}' ist mehrfach vorhanden ({', '.join(treffer)})")
        if treffer:
            index[name] = kopf.index(treffer[0])
        elif name in OPTIONALE_SPALTEN:
            index[name] = None
        else:
            raise RuntimeError(f"{datei}: Pflichtspalte '{name}' fehlt (erwartet: {' / '.join(varianten)})")
    return index


def datensatz(zeile: list[str], idx: dict[str, int | None], quelle_id: int, berichtsjahr: int) -> tuple:
    """Prüft eine CSV-Zeile und übersetzt sie in einen Datensatz für `unfall`."""

    def wert(name: str) -> str | None:
        i = idx[name]
        if i is None:
            return None
        return zeile[i] if i < len(zeile) else ""

    land = ganzzahl(wert("land"), "ULAND", 1, 16)
    regbez = ganzzahl(wert("regbez"), "UREGBEZ", 0, 9)
    kreis = ganzzahl(wert("kreis"), "UKREIS", 0, 99)
    gemeinde = ganzzahl(wert("gemeinde"), "UGEMEINDE", 0, 999)

    jahr = ganzzahl(wert("jahr"), "UJAHR", 2000, 2100)
    if jahr != berichtsjahr:
        raise UngueltigerWert(f"UJAHR: {jahr} passt nicht zum Berichtsjahr {berichtsjahr} der Datei")

    art = ganzzahl(wert("art"), "UART", 0, 9)
    if art == 0:
        art = 10  # „Unfall anderer Art“ laut Grundbegriffen

    gkfz = wert("gkfz")
    uident = (wert("uident") or "").strip() or None

    return (
        quelle_id,
        ganzzahl(wert("objectid"), "OBJECTID", 0, 2**32 - 1),
        uident,
        f"{land:02d}{regbez:01d}{kreis:02d}{gemeinde:03d}",
        jahr,
        ganzzahl(wert("monat"), "UMONAT", 1, 12),
        ganzzahl(wert("stunde"), "USTUNDE", 0, 23),
        ganzzahl(wert("wochentag"), "UWOCHENTAG", 1, 7),
        ganzzahl(wert("kategorie"), "UKATEGORIE", 1, 3),
        art,
        ganzzahl(wert("typ"), "UTYP1", 1, 7),
        ganzzahl(wert("licht"), "Lichtverhältnis", 0, 2),
        ganzzahl(wert("strassenzustand"), "Straßenzustand", 0, 2),
        ganzzahl(wert("rad"), "IstRad", 0, 1),
        ganzzahl(wert("pkw"), "IstPKW", 0, 1),
        ganzzahl(wert("fuss"), "IstFuss", 0, 1),
        ganzzahl(wert("krad"), "IstKrad", 0, 1),
        None if gkfz is None else ganzzahl(gkfz, "IstGkfz", 0, 1),
        ganzzahl(wert("sonstige"), "IstSonstige", 0, 1),
        dezimal(wert("long"), "XGCSWGS84", 5.5, 15.5),
        dezimal(wert("lat"), "YGCSWGS84", 47.0, 55.5),
    )


# ---------------------------------------------------------------------------
# Importschritte
# ---------------------------------------------------------------------------


def tabellen_leeren(cur) -> None:
    cur.execute("SET FOREIGN_KEY_CHECKS = 0")
    for tabelle in ("unfall", "datenquelle", "gemeinde", "kreis", "bundesland", "unfallkategorie",
                    "unfallart", "unfalltyp", "lichtverhaeltnis", "strassenzustand", "wochentag"):
        cur.execute(f"TRUNCATE TABLE {tabelle}")
    cur.execute("SET FOREIGN_KEY_CHECKS = 1")


def lookups_befuellen(cur) -> None:
    for tabelle, eintraege in (
        ("unfallkategorie", UNFALLKATEGORIEN),
        ("unfallart", UNFALLARTEN),
        ("unfalltyp", UNFALLTYPEN),
        ("lichtverhaeltnis", LICHTVERHAELTNISSE),
        ("strassenzustand", STRASSENZUSTAENDE),
    ):
        cur.executemany(f"INSERT INTO {tabelle} (id, bezeichnung) VALUES (%s, %s)", list(eintraege.items()))
    cur.executemany(
        "INSERT INTO wochentag (id, bezeichnung, sortierung) VALUES (%s, %s, %s)",
        [(i, name, sort) for i, (name, sort) in WOCHENTAGE.items()],
    )
    cur.executemany("INSERT INTO bundesland (land_id, name) VALUES (%s, %s)", list(BUNDESLAENDER.items()))


def datei_importieren(conn, pfad: Path, bekannte_gemeinden: set[str], log: Protokoll) -> tuple[int, int]:
    """Importiert eine CSV-Datei in einer Transaktion. Liefert (importiert, übersprungen)."""
    datei = pfad.name
    treffer = re.search(r"(20\d{2})", datei)
    if not treffer:
        raise RuntimeError(f"{datei}: Berichtsjahr lässt sich nicht aus dem Dateinamen ermitteln.")
    berichtsjahr = int(treffer.group(1))

    with open(pfad, encoding="utf-8-sig", newline="") as fh:
        leser = csv.reader(fh, delimiter=";")
        kopf = next(leser, None)
        if kopf is None:
            raise RuntimeError(f"{datei}: Datei ist leer.")
        idx = spalten_index(kopf, datei)

        fehlend = [name for name, i in idx.items() if i is None]
        log.ausgabe(f"{datei} (Berichtsjahr {berichtsjahr})"
                    + (f" – fehlende Spalten als NULL: {', '.join(fehlend)}" if fehlend else ""))

        importiert = uebersprungen = 0
        try:
            with conn.cursor() as cur:
                cur.execute("INSERT INTO datenquelle (dateiname, berichtsjahr, anzahl_zeilen) VALUES (%s, %s, 0)",
                            (datei, berichtsjahr))
                quelle_id = cur.lastrowid

                block: list[tuple] = []
                for zeilen_nr, zeile in enumerate(leser, start=2):
                    if not zeile:
                        continue  # Leerzeile
                    try:
                        ds = datensatz(zeile, idx, quelle_id, berichtsjahr)
                    except UngueltigerWert as fehler:
                        uebersprungen += 1
                        log.detail(f"  übersprungen: {datei} Zeile {zeilen_nr} – {fehler}")
                        continue

                    gemeinde_key = ds[3]
                    if gemeinde_key not in bekannte_gemeinden:
                        kreis_key = gemeinde_key[:5]
                        cur.execute("INSERT IGNORE INTO kreis (kreis_key, land_id, regierungsbezirk) VALUES (%s, %s, %s)",
                                    (kreis_key, int(gemeinde_key[:2]), int(gemeinde_key[2])))
                        cur.execute("INSERT IGNORE INTO gemeinde (gemeinde_key, kreis_key) VALUES (%s, %s)",
                                    (gemeinde_key, kreis_key))
                        bekannte_gemeinden.add(gemeinde_key)

                    block.append(ds)
                    if len(block) == BATCH_SIZE:
                        cur.executemany(INSERT_UNFALL, block)
                        importiert += len(block)
                        block.clear()
                        if importiert % 50000 == 0:
                            print(f"    … {importiert} Zeilen", flush=True)

                if block:
                    cur.executemany(INSERT_UNFALL, block)
                    importiert += len(block)

                cur.execute("UPDATE datenquelle SET anzahl_zeilen = %s WHERE quelle_id = %s", (importiert, quelle_id))
            conn.commit()
        except Exception:
            conn.rollback()
            raise

    log.ausgabe(f"  importiert: {importiert}, übersprungen: {uebersprungen}")
    return importiert, uebersprungen


def main() -> int:
    log = Protokoll(LOG_DATEI)
    start = time.perf_counter()
    try:
        if not DATEN_ORDNER.is_dir():
            raise RuntimeError(f"Ordner {DATEN_ORDNER} wurde nicht gefunden.")
        dateien = sorted(DATEN_ORDNER.glob("*.csv"))
        if not dateien:
            raise RuntimeError(f"Keine CSV-Dateien in {DATEN_ORDNER} gefunden.")

        conn = pymysql.connect(charset="utf8mb4", autocommit=False, **CONFIG)
        log.ausgabe(f"Verbunden mit {CONFIG['database']} auf {CONFIG['host']}:{CONFIG['port']}")

        try:
            with conn.cursor() as cur:
                tabellen_leeren(cur)
                log.ausgabe("Alle Tabellen geleert")
                lookups_befuellen(cur)
            conn.commit()
            log.ausgabe("Lookup-Tabellen und Bundesländer befüllt")

            bekannte_gemeinden: set[str] = set()
            summe_importiert = summe_uebersprungen = 0
            for pfad in dateien:
                importiert, uebersprungen = datei_importieren(conn, pfad, bekannte_gemeinden, log)
                summe_importiert += importiert
                summe_uebersprungen += uebersprungen
        finally:
            conn.close()

        dauer = time.perf_counter() - start
        log.ausgabe(f"Fertig: {summe_importiert} Unfälle aus {len(dateien)} Dateien, "
                    f"{summe_uebersprungen} Zeilen übersprungen, {len(bekannte_gemeinden)} Gemeinden, "
                    f"Dauer {dauer:.1f} s")
        if summe_uebersprungen:
            log.ausgabe(f"Details zu übersprungenen Zeilen: {LOG_DATEI}")
        return 0
    except Exception as fehler:  # verständliche Meldung statt Traceback
        log.ausgabe(f"FEHLER: {fehler}")
        return 1
    finally:
        log.schliessen()


if __name__ == "__main__":
    sys.exit(main())
