// Zentrale Einstellungen des Frontends

/** Basisadresse der HTTP-Schnittstelle des Backends */
export const API_BASIS = '/backend/api/';

/** Startansicht der Karte: Mainz (Ausschnitt mit überschaubarer Punktzahl) */
export const KARTE_START = { zentrum: [49.9929, 8.2473], zoom: 13 };

/** Zoomstufe beim Springen zu einem Unfall aus der Tabelle */
export const KARTE_ZOOM_UNFALL = 16;

/** Farben der Unfallkategorien (gleich in Karte, Legende, Tabelle) */
export const KATEGORIE_FARBEN = {
    1: '#b2182b', // Getötete
    2: '#ef8a3c', // Schwerverletzte
    3: '#e8c547', // Leichtverletzte
};

/** Wartezeit, bevor nach einer Kartenbewegung neu geladen wird (ms) */
export const KARTE_VERZOEGERUNG = 300;
