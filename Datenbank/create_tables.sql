-- =====================================================================
-- Unfallatlas-Dashboard – Datenbankschema
-- Zielsystem: MySQL 8 / MariaDB 10.6+
-- Entspricht dem ER-Diagramm in ER-Diagramm.drawio
-- =====================================================================

CREATE DATABASE IF NOT EXISTS unfallatlas
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE unfallatlas;

-- Bestehende Tabellen entfernen (Reihenfolge wegen Fremdschlüsseln)
DROP TABLE IF EXISTS unfall;
DROP TABLE IF EXISTS datenquelle;
DROP TABLE IF EXISTS gemeinde;
DROP TABLE IF EXISTS kreis;
DROP TABLE IF EXISTS bundesland;
DROP TABLE IF EXISTS unfallkategorie;
DROP TABLE IF EXISTS unfallart;
DROP TABLE IF EXISTS unfalltyp;
DROP TABLE IF EXISTS lichtverhaeltnis;
DROP TABLE IF EXISTS strassenzustand;
DROP TABLE IF EXISTS wochentag;

-- ---------------------------------------------------------------------
-- Ortshierarchie: Bundesland -> Kreis -> Gemeinde
-- ---------------------------------------------------------------------

CREATE TABLE bundesland (
  land_id          TINYINT UNSIGNED NOT NULL,          -- ULAND (1..16)
  name             VARCHAR(40)      NOT NULL,
  PRIMARY KEY (land_id)
) ENGINE=InnoDB;

CREATE TABLE kreis (
  kreis_key        CHAR(5)          NOT NULL,          -- ULAND(2) + UREGBEZ(1) + UKREIS(2)
  land_id          TINYINT UNSIGNED NOT NULL,
  regierungsbezirk TINYINT UNSIGNED NOT NULL,          -- UREGBEZ (0 = kein Regierungsbezirk)
  name             VARCHAR(100)     NULL,              -- optional, z. B. aus dem Destatis-Gemeindeverzeichnis
  PRIMARY KEY (kreis_key),
  CONSTRAINT fk_kreis_bundesland
    FOREIGN KEY (land_id) REFERENCES bundesland (land_id)
) ENGINE=InnoDB;

CREATE TABLE gemeinde (
  gemeinde_key     CHAR(8)          NOT NULL,          -- kreis_key + UGEMEINDE(3) = amtlicher Gemeindeschlüssel
  kreis_key        CHAR(5)          NOT NULL,
  name             VARCHAR(100)     NULL,
  PRIMARY KEY (gemeinde_key),
  CONSTRAINT fk_gemeinde_kreis
    FOREIGN KEY (kreis_key) REFERENCES kreis (kreis_key)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Lookup-Tabellen (Kodierungen laut Unfallatlas-Dokumentation)
-- ---------------------------------------------------------------------

CREATE TABLE unfallkategorie (                         -- UKATEGORIE
  id               TINYINT UNSIGNED NOT NULL,
  bezeichnung      VARCHAR(60)      NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE unfallart (                               -- UART
  id               TINYINT UNSIGNED NOT NULL,
  bezeichnung      VARCHAR(120)     NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE unfalltyp (                               -- UTYP1
  id               TINYINT UNSIGNED NOT NULL,
  bezeichnung      VARCHAR(60)      NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE lichtverhaeltnis (                        -- ULICHTVERH / LICHT
  id               TINYINT UNSIGNED NOT NULL,
  bezeichnung      VARCHAR(30)      NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE strassenzustand (                         -- IstStrasse / STRZUSTAND / USTRZUSTAND / IstStrassenzustand
  id               TINYINT UNSIGNED NOT NULL,
  bezeichnung      VARCHAR(60)      NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE wochentag (                               -- UWOCHENTAG (1 = Sonntag … 7 = Samstag)
  id               TINYINT UNSIGNED NOT NULL,
  bezeichnung      VARCHAR(12)      NOT NULL,
  sortierung       TINYINT UNSIGNED NOT NULL,          -- Montag = 1 … Sonntag = 7 für Diagramme
  PRIMARY KEY (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Import-Metadaten: eine Zeile je eingelesener CSV-Datei
-- ---------------------------------------------------------------------

CREATE TABLE datenquelle (
  quelle_id        SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  dateiname        VARCHAR(100)      NOT NULL,
  berichtsjahr     SMALLINT UNSIGNED NOT NULL,
  anzahl_zeilen    INT UNSIGNED      NOT NULL,
  importiert_am    DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (quelle_id),
  UNIQUE KEY uq_datenquelle_dateiname (dateiname)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Faktentabelle: ein Datensatz je Unfall
-- ---------------------------------------------------------------------

CREATE TABLE unfall (
  unfall_id               INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  quelle_id               SMALLINT UNSIGNED NOT NULL,
  quelle_objectid         INT UNSIGNED      NOT NULL,  -- OBJECTID / OBJECTID_1 der CSV
  unfallkennung_landesamt VARCHAR(20)       NULL,      -- UIDENTSTLA(E), nur 2017 und 2020–2022
  gemeinde_key            CHAR(8)           NOT NULL,
  jahr                    SMALLINT UNSIGNED NOT NULL,
  monat                   TINYINT UNSIGNED  NOT NULL,
  stunde                  TINYINT UNSIGNED  NOT NULL,
  wochentag_id            TINYINT UNSIGNED  NOT NULL,
  kategorie_id            TINYINT UNSIGNED  NOT NULL,
  art_id                  TINYINT UNSIGNED  NOT NULL,
  typ_id                  TINYINT UNSIGNED  NOT NULL,
  licht_id                TINYINT UNSIGNED  NOT NULL,
  strassenzustand_id      TINYINT UNSIGNED  NOT NULL,
  ist_rad                 BOOLEAN           NOT NULL,
  ist_pkw                 BOOLEAN           NOT NULL,
  ist_fuss                BOOLEAN           NOT NULL,
  ist_krad                BOOLEAN           NOT NULL,
  ist_gkfz                BOOLEAN           NULL,      -- 2017 nicht erhoben
  ist_sonstige            BOOLEAN           NOT NULL,
  `long`                  DECIMAL(9,6)      NOT NULL,  -- XGCSWGS84 (`long` ist reserviert, daher Backticks)
  lat                     DECIMAL(9,6)      NOT NULL,  -- YGCSWGS84
  PRIMARY KEY (unfall_id),
  UNIQUE KEY uq_unfall_quelle (quelle_id, quelle_objectid),
  KEY idx_unfall_zeit      (jahr, monat),
  KEY idx_unfall_kategorie (kategorie_id, jahr),
  KEY idx_unfall_geo       (lat, `long`),
  KEY idx_unfall_gemeinde  (gemeinde_key),
  CONSTRAINT chk_unfall_monat  CHECK (monat BETWEEN 1 AND 12),
  CONSTRAINT chk_unfall_stunde CHECK (stunde BETWEEN 0 AND 23),
  CONSTRAINT chk_unfall_long   CHECK (`long` BETWEEN 5.5 AND 15.5),
  CONSTRAINT chk_unfall_lat    CHECK (lat BETWEEN 47.0 AND 55.5),
  CONSTRAINT fk_unfall_quelle          FOREIGN KEY (quelle_id)          REFERENCES datenquelle (quelle_id),
  CONSTRAINT fk_unfall_gemeinde        FOREIGN KEY (gemeinde_key)       REFERENCES gemeinde (gemeinde_key),
  CONSTRAINT fk_unfall_wochentag       FOREIGN KEY (wochentag_id)       REFERENCES wochentag (id),
  CONSTRAINT fk_unfall_kategorie       FOREIGN KEY (kategorie_id)       REFERENCES unfallkategorie (id),
  CONSTRAINT fk_unfall_art             FOREIGN KEY (art_id)             REFERENCES unfallart (id),
  CONSTRAINT fk_unfall_typ             FOREIGN KEY (typ_id)             REFERENCES unfalltyp (id),
  CONSTRAINT fk_unfall_licht           FOREIGN KEY (licht_id)           REFERENCES lichtverhaeltnis (id),
  CONSTRAINT fk_unfall_strassenzustand FOREIGN KEY (strassenzustand_id) REFERENCES strassenzustand (id)
) ENGINE=InnoDB;
