'use strict';
/* Die Studio-Produktmodule für die Proben, die ihren Wortlaut prüfen (<probe>-produkt.test.js, nur privat).
   Gelesen über den Weg der Anwendung für zurückgehaltene Vorlagen (tools/lib/vorlage-aufloesen.js): im Kanon der Ordner tools/,
   im öffentlichen Zuschnitt der Ordner der erfundenen Gegenstücke. So lässt sich je Probe messen, welche Module sie
   braucht (Kategorie VORLAGEN in tests/helfer/nur-privat.js). */
const path = require('node:path');
const { vorlageAufloesen } = require('../../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..', '..');
const DATEIEN = ['studio-inhalt-modul.json', 'studio-beispiele-de-modul.json', 'studio-beispiele-en-modul.json', 'rechtsraum-de-studio-modul.json'];

function produktOrdner() {
  const ordner = [...new Set(DATEIEN.map((d) => path.dirname(vorlageAufloesen(REPO, path.join(REPO, 'tools', d)))))];
  if (ordner.length !== 1) throw new Error('Studio-Produktmodule liegen nicht in einem Ordner: ' + ordner.join(', '));
  return ordner[0];
}
/* Optionen für ladeGenerator / studioGefertigtLesen, wie FX in tests/helfer/studio-fixture-module.js. */
function produkt() { return { modulOrdner: produktOrdner() }; }
function produktModule() { return require('../../tools/lib/studio-fertigen.js').moduleLesen(produktOrdner()); }

module.exports = { produkt, produktModule, produktOrdner, DATEIEN };
