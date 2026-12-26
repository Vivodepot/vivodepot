'use strict';
/* Die Module der Notfallkarte und des Zuschnitts (card-*, 23.12.2026) haben einen eigenen Weg in Kern und Lese-App: die Region
   AB_WERK_CARD. Was hineinkommt, steht hier fest: die Moduldateien unter diesen Pfaden, nie das, was ein Rezept oder eine
   Auswahl mitbringt. produktTextErzeugen und leseTextErzeugen vergleichen jedes eingesetzte Modul damit und bauen nicht, wenn eines
   abweicht, fehlt, leer oder doppelt ist. Ein anderes Modul (etwa für einen anderen Rechtsraum) braucht darum einen Eintrag hier.
   Probe: tests/notfall-karte-module.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const REPO = path.join(__dirname, '..', '..');
const NOTFALL_KARTE_KENNUNGEN = Object.freeze(['fields', 'switches', 'default', 'recipient-sheet', 'relatives-view', 'places'].map((k) => 'card-' + k));
const NOTFALL_KARTE_PFADE = Object.freeze(NOTFALL_KARTE_KENNUNGEN.map((k) => path.join(REPO, 'tools', 'inhalt-module', k + '-inhalt-modul.json')));
function notfallKarteModuleLesen() { return NOTFALL_KARTE_PFADE.map((p) => JSON.parse(fs.readFileSync(p, 'utf8'))); }
module.exports = { NOTFALL_KARTE_KENNUNGEN, NOTFALL_KARTE_PFADE, notfallKarteModuleLesen };
