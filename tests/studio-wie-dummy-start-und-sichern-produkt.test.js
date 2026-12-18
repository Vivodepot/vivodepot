'use strict';
/* Wie Dummy 4: die Beispiel-Kacheln des Produktmoduls nennen ihre Felder wie der Dummy.
   Prüft den Wortlaut der Studio-Produktmodule (zurückgehalten, ZURUECK_INHALTE) und läuft darum nur privat
   (tests/helfer/nur-privat.js, Grund VORLAGEN). Das erfundene Gegenstück steht in der öffentlichen Probe daneben und liest
   tests/fixtures/studio-module/ über den Modulweg der Anwendung. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);
const assert = require('node:assert/strict');

/* Der Text einer Beispielkachel, so wie das Studio sie aus dem Produktmodul baut (beispielKachelText im gefertigten Studio). */
let _gen = null;
function kachelText(id) {
  if (!_gen) _gen = require('./load-generator.js').ladeGenerator(require('./helfer/studio-produkt-module.js').produkt());
  const k = id.replace(/^bsp-/, '');
  return _gen.V.BEISPIEL_TEMPLATES[k] ? _gen.sandbox.beispielKachelText(k) : null;
}


/* Der Wortlaut des Produktmoduls wie im Dummy; läuft nur, wo das Produktmodul liegt (tests/helfer/nur-privat.js, Grund VORLAGEN). */
test('[Wie Dummy · 4 · Produkt] die Beispiel-Kacheln des Produktmoduls nennen ihre Felder wie der Dummy', () => {
  assert.equal(kachelText('bsp-bibliothek'), 'Name, Geburtsdatum, Anschrift, Nachweis für die Ermäßigung');
  assert.equal(kachelText('bsp-verein'), 'Name, Anschrift, E-Mail, Bankverbindung');
  assert.equal(kachelText('bsp-praxis'), 'Name, Geburtsdatum, Krankenversicherung, Medikamente');
  // Rot-Beweis: mit den erfundenen Modulen nennt die Kachel andere Felder; die Probe fiele.
  const fx = require('./load-generator.js').ladeGenerator(require('./helfer/studio-fixture-module.js').FX);
  assert.notEqual(fx.sandbox.beispielKachelText('bibliothek'), 'Name, Geburtsdatum, Anschrift, Nachweis für die Ermäßigung');
});
