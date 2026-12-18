'use strict';
/* Studio nach dem Vorgabe-Dummy, Zeilen N10/N11: die Kacheltitel des Produktmoduls aus Sicht der Stelle.
   Prüft den Wortlaut der Studio-Produktmodule (zurückgehalten, ZURUECK_INHALTE) und läuft darum nur privat
   (tests/helfer/nur-privat.js, Grund VORLAGEN). Das erfundene Gegenstück steht in der öffentlichen Probe daneben und liest
   tests/fixtures/studio-module/ über den Modulweg der Anwendung. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);
const assert = require('node:assert/strict');

const DUMMY_TITEL = (bsp) => ({ N10: (bsp.verein || {}).kachelTitel === 'Aufnahme in einen Verein', N11: (bsp.praxis || {}).kachelTitel === 'Anmeldung in einer Praxis' });
test('[Studio·Dummy·Produkt] N10/N11 die Kacheltitel des Produktmoduls wie im Dummy; ein alter Titel wird rot', () => {
  const produkt = ((require('./helfer/studio-produkt-module.js').produktModule().beispiele.de) || {}).vorlagen || {};
  assert.deepEqual(DUMMY_TITEL(produkt), { N10: true, N11: true });
  // Rot-Beweis: ein alter Kacheltitel fällt auf.
  const alt = Object.assign({}, produkt, { praxis: Object.assign({}, produkt.praxis, { kachelTitel: 'Anamnese-Bogen' }) });
  assert.equal(DUMMY_TITEL(alt).N11, false);
});
