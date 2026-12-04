'use strict';
/* Nach dem Schließen und nach dem Hintergrund-Wipe steht kein Klartext mehr in #content.
   Die Proben fahren die echten Wege des Kerns. Der Klartext wird gepflanzt, weil das DOM-Gerüst der Proben nicht rendert: Gemessen wird, ob der
   Weg #content räumt. Mit echtem Rendern: tests/e2e/schliessen-raeumt-klartext.spec.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');
const { pruefen, ohneKommentare } = require('../tools/dom-raeumen-pruefen.js');

const PW = 'raeumen-probe-pw-1!';
const KLARTEXT = '<p>Maria Beispiel, Pflegegrad 3</p>';

async function gespeichertesDepot() {
  const k = ladeKern({ indexedDB: createIdbMock(), location: { protocol: 'https:', href: 'https://example.test/' } });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Maria Beispiel');
  await k.V.depotInternSichern();
  k.document.getElementById('content').innerHTML = KLARTEXT;
  return k;
}

test('[Wipe] nach dem Hintergrund-Wipe enthält #content keinen Klartext', async () => {
  const { V, document } = await gespeichertesDepot();
  V._hintergrundWipeVielleicht();
  assert.equal(document.getElementById('content').innerHTML, '');
});

test('[Schließen] nach „Trotzdem schließen“ enthält #content keinen Klartext', async () => {
  const { V, document } = await gespeichertesDepot();
  V.flowTrotzdemSchliessen();
  assert.equal(document.getElementById('content').innerHTML, '', 'die Schluss-Sicht ersetzt nur das Overlay');
});

test('[Wächter·Bestand] jeder Aufrufer im Kern räumt das Dokument oder steht mit Grund auf der Liste', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const { ausnahmen } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'dom-raeumen-ausnahmen.json'), 'utf8'));
  const r = pruefen(kern, ausnahmen);
  assert.deepEqual(r.verstoesse, []);
  assert.ok(r.aufrufe >= 4, 'die Lesung findet die Aufrufer');
});

const KOPF = 'function _depotSpeicherZuruecksetzen() {\n  data = null;\n}\n';

test('[Wächter·Rot-Beweis] ein Aufrufer ohne Räumen wird genannt, mit Funktionsname', () => {
  const r = pruefen(KOPF + 'function neuerWeg() {\n  _depotSpeicherZuruecksetzen();\n  weiter();\n}\n', {});
  assert.equal(r.verstoesse.length, 1);
  assert.match(r.verstoesse[0], /neuerWeg/);
});

test('[Wächter·Rot-Beweis] Räumen vor dem Zurücksetzen oder in der nächsten Funktion zählt nicht', () => {
  const davor = pruefen(KOPF + 'function a() {\n  _eingangsschirmDomAufraeumen();\n  _depotSpeicherZuruecksetzen();\n}\n', {});
  assert.equal(davor.verstoesse.length, 1);
  const naechste = pruefen(KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n}\nfunction b() {\n  _eingangsschirmDomAufraeumen();\n}\n', {});
  assert.equal(naechste.verstoesse.length, 1);
});

test('[Wächter·Rot-Beweis] Räumen nur im Kommentar zählt nicht, ein Aufruf nur im Kommentar auch nicht', () => {
  const nurKommentar = pruefen(KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n  // _eingangsschirmDomAufraeumen();\n}\n', {});
  assert.equal(nurKommentar.verstoesse.length, 1);
  const block = pruefen(KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n  _eingangsschirmDomAufraeumen();\n}\n/* function b() {\n  _depotSpeicherZuruecksetzen();\n} */\n', {});
  assert.deepEqual(block.verstoesse, []);
  assert.equal(block.aufrufe, 1);
});

test('[Wächter·Rot-Beweis] eine Ausnahme gilt nur für ihre Funktion, eine unbenutzte wird genannt, ohne Aufruf ist rot', () => {
  const quelle = KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n}\n';
  assert.deepEqual(pruefen(quelle, { a: 'Grund' }).verstoesse, []);
  assert.match(pruefen(quelle, { a: 'Grund', b: 'Grund' }).verstoesse[0], /ohne Bedarf: b/);
  assert.match(pruefen(KOPF, {}).verstoesse[0], /kein Aufruf/);
});

test('[Wächter·Lesung] eine URL in einer Zeile beendet die Zeile nicht als Kommentar', () => {
  assert.equal(ohneKommentare("const u = 'https://example.test'; f();").join(''), "const u = 'https://example.test'; f();");
});
