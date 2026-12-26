'use strict';
/* Befund IMPORT-VORSORGE-ZEILE-ANDERE-PERSON-FAELLT-WEG (23.12.2026, HOCH, Datenverlust). Eine eingelesene Zeile der Vorsorge-Liste, die sich
   in irgendeiner Angabe von der vorhandenen unterscheidet, bleibt als eigene Zeile erhalten; dieselbe Zeile entsteht nicht zweimal.
   Geprüft über jede Spalte der Liste, gelesen aus dem Katalog, nicht aus einer Liste hier. Alle Angaben sind erfunden.
   Rot-Beweis: am Stand davor verglich der Kern Verweise als „[object Object]“; jede Spalte mit einer Person, einer Institution oder einem
   Dokument fiel weg, ebenso eine Vollmacht, die weniger Personen nennt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const B = 'advanceCare', L = 'provisionInstruments', META = { instrument: 'will', dateOfLastChange: '2026-01-02', storageLocation: 'Schublade' };
const kopie = (x) => JSON.parse(JSON.stringify(x));

async function depot(zusatz = ['bereichDatensatz', 'feldDefFuer', '_instrumentZeileGleich']) {
  const { V } = ladeKern({ zusatzBindungen: zusatz });
  await V.depotAnlegen('zeilenvergleich-2026');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  return V;
}
const zeilen = (V) => (V.getData().sektoren[B] || {})[L] || [];
function einlesen(V, text) { V.importAnwenden(V.kernAPI.importVorschau(V.importFormatErkennen(text, B), text), { alleKonflikte: true }); }
// Dieselbe Datei, mit einer geänderten Zeile: so käme sie aus einer anderen Fassung derselben Datei.
function datei(V, aendern) {
  const ds = kopie(V.__zusatz.bereichDatensatz(B, {}));
  const f = ds.felder.find((x) => x.feld === L);
  aendern(f.roh[0], ds);
  return JSON.stringify(ds);
}
const spalten = (V) => V.__zusatz.feldDefFuer(B, L).unterFelder.filter((u) => u.typ !== 'hinweis' && u.id !== 'instrument');
const paar = (V, u) => {
  if (u.typ === 'ref' || u.typ === 'refMehrfach') {
    if ((u.entitaet || 'person') !== 'person') return null;   // Institution und Dokument: eigener Fall unten
    const a = { ref: V.personHinzufuegen({ name: 'Anton Erster' }) }, b = { override: 'Berta Andere' };
    return u.typ === 'ref' ? [a, b] : [[a], [b]];
  }
  if (u.typ === 'datum') return ['2026-01-02', '2026-03-04'];
  if (u.typ === 'mehrfachauswahl') return [[u.optionen[0].wert], [u.optionen[1].wert]];
  if (u.typ === 'auswahl') { const o = u.optionen || []; return o.length > 1 ? [o[0].wert, o[1].wert] : ['a', 'b']; }
  return ['erster Text', 'anderer Text'];
};

test('[Import·Vorsorge-Zeile] jede Spalte: eine andere Angabe bleibt als eigene Zeile, dieselbe Zeile entsteht nicht zweimal', async () => {
  const V = await depot();
  const verloren = [], doppelt = [];
  let personen = 0;
  for (const u of spalten(V)) {
    const p = paar(V, u);
    if (!p) continue;
    if (u.typ.startsWith('ref')) personen++;
    const r = Object.assign({ id: 'z1' }, META, { [u.id]: p[0] });
    if (V.__zusatz._instrumentZeileGleich(r, Object.assign({}, META, { [u.id]: p[1] }))) verloren.push(u.id);
    if (!V.__zusatz._instrumentZeileGleich(r, Object.assign({}, META, { [u.id]: kopie(p[0]) }))) doppelt.push(u.id);
  }
  assert.deepEqual(verloren, [], 'diese Spalten fielen beim Importieren still weg');
  assert.deepEqual(doppelt, [], 'diese Spalten ergäben eine zweite gleiche Zeile');
  assert.ok(personen >= 10, 'Kontrolle: die Liste trägt Personenspalten');
});
test('[Import·Vorsorge-Zeile] über den Importweg: andere Person kommt an, dieselbe Datei zweimal ergibt eine Zeile', async () => {
  for (const [feld, art] of [['proposedPerson', 'custodianship-declaration'], ['alternatePerson', 'custodianship-declaration'], ['whoShouldNotBeAppointed', 'custodianship-declaration']]) {
    const V = await depot(), id = V.personHinzufuegen({ name: 'Anton Erster' });
    V.listenEintragHinzufuegen(B, L, { instrument: art, dateOfLastChange: '2026-01-02', [feld]: { ref: id } });
    const gleich = datei(V, () => {}), anders = datei(V, (z) => { z[feld] = { override: 'Berta Andere' }; });
    einlesen(V, gleich); einlesen(V, gleich);
    assert.equal(zeilen(V).length, 1, feld + ': dieselbe Datei');
    einlesen(V, anders);
    assert.equal(zeilen(V).length, 2, feld + ': andere Person');
    assert.ok(JSON.stringify(zeilen(V)[1]).includes('Berta Andere'));
    assert.equal(zeilen(V)[0][feld].ref, id, 'die vorhandene Zeile bleibt, wie sie ist');
    einlesen(V, anders);
    assert.equal(zeilen(V).length, 2, feld + ': die andere Datei ein zweites Mal');
  }
});
test('[Import·Vorsorge-Zeile] Institution und Dokument: ein anderer Verweis ist eine andere Zeile, derselbe nicht', async () => {
  const V = await depot();
  for (const feld of ['depositedBy', 'attachedDocument']) {
    const r = Object.assign({}, META, { [feld]: { ref: 'eins' } });
    assert.equal(V.__zusatz._instrumentZeileGleich(r, Object.assign({}, META, { [feld]: { ref: 'zwei' } })), false, feld);
    assert.equal(V.__zusatz._instrumentZeileGleich(r, Object.assign({}, META, { [feld]: { ref: 'eins' } })), true, feld);
  }
});
test('[Import·Vorsorge-Zeile] zwei gleichnamige Personen des Depots sind zwei Personen, ein Name aus der Datei trifft beide', async () => {
  const V = await depot();
  const a = V.personHinzufuegen({ name: 'Anton Erster' }), b = V.personHinzufuegen({ name: 'Anton Erster' });
  const gleich = V.__zusatz._instrumentZeileGleich, z = (v) => Object.assign({}, META, { proposedPerson: v });
  assert.equal(gleich(z({ ref: a }), z({ ref: b })), false);
  assert.equal(gleich(z({ ref: a }), z({ override: 'Anton Erster' })), true);
});
test('[Import·Vorsorge-Zeile] eine Vollmacht mit weniger Personen ist eine andere Zeile; ein KBV-Bündel nennt je Person eine Zeile und legt keine an', async () => {
  const V = await depot();
  const a = V.personHinzufuegen({ name: 'Anton Erster' }), b = V.personHinzufuegen({ name: 'Berta Andere' });
  V.listenEintragHinzufuegen(B, L, { instrument: 'enduring-power-of-attorney', dateOfLastChange: '2026-01-02', authorizedPersons: [{ ref: a }, { ref: b }] });
  einlesen(V, datei(V, () => {}));
  assert.equal(zeilen(V).length, 1);
  const zeile = { instrument: 'enduring-power-of-attorney', dateOfLastChange: '2026-01-02', authorizedPersons: [{ override: 'Anton Erster' }] };
  const plan = (marke) => ({ felder: [], listen: [{ sektorId: B, feldId: L, eintraege: [Object.assign({}, zeile, { _gleicheZeile: marke })] }] });
  V.importAnwenden(plan('je-person'), { alleKonflikte: true });
  assert.equal(zeilen(V).length, 1, 'KBV: dieselbe Vollmacht, eine ihrer Personen');
  einlesen(V, datei(V, (z) => { z.authorizedPersons = z.authorizedPersons.slice(0, 1); }));
  assert.equal(zeilen(V).length, 2, 'Datensatz: nur noch eine Person bevollmächtigt');
  for (const z of zeilen(V)) assert.ok(!('_gleicheZeile' in z), 'die Marke erreicht die Daten nie');
});
test('[Import·Vorsorge-Zeile] nennt nur die Datei eine Person, ist es eine andere Zeile; was die eigene Datei zurückhält, ergibt keine zweite', async () => {
  const V = await depot(), id = V.personHinzufuegen({ name: 'Anton Erster', nichtMitgeben: true });
  const gleich = V.__zusatz._instrumentZeileGleich, mit = (v) => Object.assign({}, META, v);
  for (const u of spalten(V).filter((x) => x.typ === 'ref' && (x.entitaet || 'person') === 'person')) {
    assert.equal(gleich(mit({}), mit({ [u.id]: { override: 'Berta Andere' } })), false, u.id + ': im Depot leer');
    assert.equal(gleich(mit({ [u.id]: { ref: id } }), mit({ [u.id]: null })), false, u.id + ': in der Datei ausdrücklich leer');
    assert.equal(gleich(mit({ [u.id]: { ref: id } }), mit({ [u.id]: { override: 'Privat' } })), true, u.id + ': die eigene Datei nennt „Privat“');
  }
  assert.equal(gleich(mit({ personalNotesOnThis: 'nur hier' }), mit({})), true, 'die Datei nennt die zurückgehaltene Angabe nicht');
});
