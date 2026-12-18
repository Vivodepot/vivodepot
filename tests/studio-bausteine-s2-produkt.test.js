'use strict';
/* Studio S-2, Bausteine: die sechs Gruppen (N21) und die freiwilligen Bausteine (N56) des Produktmoduls.
   Prüft den Wortlaut der Studio-Produktmodule (zurückgehalten, ZURUECK_INHALTE) und läuft darum nur privat
   (tests/helfer/nur-privat.js, Grund VORLAGEN). Das erfundene Gegenstück steht in der öffentlichen Probe daneben und liest
   tests/fixtures/studio-module/ über den Modulweg der Anwendung. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);
const assert = require('node:assert/strict');
const { ladeGenerator } = require('./load-generator.js');
const { produkt } = require('./helfer/studio-produkt-module.js');   // Produktmodule über den Weg der Anwendung (vorlageAufloesen)

const nativ = (x) => JSON.parse(JSON.stringify(x));
const KAT = (V, k) => V.FELDKATALOG.findIndex((e) => e.kennung === k);

/* Liefert je Gruppe die Zahl der Einträge und die Einträge, die keiner der sechs Gruppen über ihren Bereich zugeordnet sind. */
function gruppenMessen(V) {
  const ids = nativ(V.STUDIO_GRUPPEN).map((g) => g.id);
  const zahl = {}; ids.forEach((i) => { zahl[i] = 0; });
  const ohneBereich = [];
  const bereiche = new Set(nativ(V.STUDIO_GRUPPEN).flatMap((g) => g.bereiche));
  V.paletteEintraege().forEach((e) => {
    const g = V.studioGruppeVon(e);
    assert.ok(ids.includes(g), 'unbekannte Gruppe ' + g + ' für ' + e.kennung);
    zahl[g] += 1;
    if (!bereiche.has(e.bereich)) ohneBereich.push(e.kennung);
  });
  return { zahl, ohneBereich };
}

test('[S-2 · N21 · Produkt] sechs Gruppen wie im Dummy', () => {
  const { V } = ladeGenerator(produkt());
  assert.deepEqual(nativ(V.STUDIO_GRUPPEN).map((g) => V.T(g.t)), ['Zur Person', 'Erreichbarkeit', 'Nachweise und Dokumente', 'Gesundheit', 'Zahlung', 'Eigene Felder']);
  assert.deepEqual(gruppenMessen(V).ohneBereich, [], 'Bereiche ohne Gruppe');
});
test('[S-2 · N56 · Produkt] freiwillig im Produktmodul nur E-Mail, Telefon, Allergien, Foto', () => {
  const { V } = ladeGenerator(produkt());
  const pf = (k) => nativ(V.feldAusKatalog(KAT(V, k))).pflicht;
  for (const k of ['identity.email', 'identity.telephone', 'health.allergiesMedicationFoodOther', 'identity.profilePhotoCoverPage']) assert.equal(pf(k), false, k);
  assert.equal(pf('health.healthInsurance'), true);
  // Rot-Beweis: ohne freiwillige Kennungen im Produktmodul wäre die E-Mail Pflicht.
  const html = require('../tools/lib/studio-fertigen.js').studioGefertigtLesen(null, produkt());
  const ohne = html.replace(/"freiwilligeKennungen":\[[^\]]*\]/, '"freiwilligeKennungen":[]');
  assert.notEqual(ohne, html);
  const W = ladeGenerator({ ...produkt(), html: ohne }).V;
  assert.equal(nativ(W.feldAusKatalog(KAT(W, 'identity.email'))).pflicht, true);
});
