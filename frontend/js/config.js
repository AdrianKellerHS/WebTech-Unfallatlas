// Zentrale Einstellungen des Frontends

/** Basisadresse der HTTP-Schnittstelle des Backends */
export const API_BASIS = '/backend/api/';

/** Startansicht der Karte: Mainz (Ausschnitt mit überschaubarer Punktzahl) */
export const KARTE_START = { zentrum: [49.9929, 8.2473], zoom: 13 };

/** Grenzen für den Knopf „Ganz Deutschland“: [Südwest, Nordost] */
export const DEUTSCHLAND = [[47.27, 5.87], [55.06, 15.04]];

/** Zoomstufe beim Springen zu einem Unfall aus der Tabelle */
export const KARTE_ZOOM_UNFALL = 16;

/** Farben der Unfallkategorien: je schwerer, desto dunkler (gleich in allen Ansichten) */
export const KATEGORIE_FARBEN = {
    1: '#4a0d2b', // Getötete
    2: '#d6402b', // Schwerverletzte
    3: '#f0a830', // Leichtverletzte
};

/** Wartezeit, bevor nach einer Kartenbewegung neu geladen wird (ms) */
export const KARTE_VERZOEGERUNG = 300;
