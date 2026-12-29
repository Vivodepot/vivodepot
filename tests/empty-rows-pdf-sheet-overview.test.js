'use strict';
/* Red proofs for rows from which every detail is held back, one per place that shortens them: the PDF of an area, the sheet for a situation, the overview before
   sending. The green side of all three is the class probe in empty-rows-record-and-circle.test.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { gepflanzterKern, leereZeilenLauf } = require('./helfer/output-subfields.js');

test('[Leere Zeile · PDF und Blatt · Rot-Beweis] ohne die Kürzung stand auf jedem Bereichs-PDF und auf dem Blatt die Bezeichnung mit leerem Inhalt', async () => {
  const pdf = await leereZeilenLauf(() => gepflanzterKern('leereZeilePdf')), blatt = await leereZeilenLauf(() => gepflanzterKern('leereZeileBlatt'));
  assert.equal(pdf.anders.length, pdf.listen);
  assert.ok(pdf.anders.every((x) => x.endsWith(': Bereich')));
  assert.ok(blatt.anders.length > 0 && blatt.anders.every((x) => x.endsWith(': Blatt')));
});
test('[Leere Zeile · Übersicht · Rot-Beweis] vorher stand jede solche Liste vor dem Senden unter dem, was mitgeht', async () => {
  const { anders, listen } = await leereZeilenLauf(() => gepflanzterKern('leereZeileUebersicht'));
  assert.equal(anders.length, listen);
  assert.ok(anders.every((x) => x.endsWith(': Übersicht')));
});
