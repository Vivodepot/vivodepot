'use strict';
/* Erfundene, öffentliche Studio-Module für die Proben (tests/fixtures/studio-module/).
   Die Proben laden sie über denselben Weg wie die Anwendung: studioFertigen mit modulOrdner (tests/load-generator.js, Option
   modulOrdner). So tragen sie im Kanon, im öffentlichen Zuschnitt und in jedem Rezept, unabhängig von den Produktmodulen.
   Die Module zeigen zugleich, wie ein Studio-Modul andockt: Inhalt (sprachfrei), Beispiele je Sprache, Rechtsraum. */
const path = require('node:path');
const { moduleLesen } = require('../../tools/lib/studio-fertigen.js');

const ORDNER = path.join(__dirname, '..', 'fixtures', 'studio-module');
/** Optionen für ladeGenerator: das Studio mit den erfundenen Modulen. */
const FX = Object.freeze({ modulOrdner: ORDNER });
/** Die erfundenen Module, wie der Fertigungsschritt sie liest ({ inhalt, beispiele, rechtsraeume }). */
function fixtureModule() { return moduleLesen(ORDNER); }

module.exports = { ORDNER, FX, fixtureModule };
