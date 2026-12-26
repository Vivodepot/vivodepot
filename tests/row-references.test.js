'use strict';
/* References to a row of a list (23.12.2026, module row-references). Held here: a second, invented kind of reference works through the module
   alone; a reference without a condition offers nothing and keeps what is stored; a recipe with a gap is not built. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const KERNEL = read('vivodepot.html');
const READER = read('vivodepot-lesen.html');
const STUDIO = read('vivodepot-studio.html');
const moduleOf = (k) => JSON.parse(read('tools/inhalt-module/' + k + '-inhalt-modul.json'));
const BAKED = /\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = (.*);\n\/\* AB_WERK_INHALT_QUELLEN:END \*\//;
const BINDINGS = ['rowReferenceOptions', 'entitaetAnzeige', 'feldInputHTML', '_TEMPLATE_ENTITAET_BEKANNT'];
const BANK = 'bank-power-of-attorney', POA = 'enduring-power-of-attorney';
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function productWith(change) {
  const text = testProduktText(KERNEL, { slug: 'privat-de' });
  const m = BAKED.exec(text);
  assert.ok(m, 'der Produktbau setzt den Steckplatz');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acting-'));
  dirs.push(dir);
  const p = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(p, text.replace(BAKED, (z) => z.replace(m[1], () => JSON.stringify(change(JSON.parse(m[1]))))));
  return ladeKern({ htmlPfad: p, zusatzBindungen: BINDINGS }).V;
}
const edit = (name, fn) => (list) => list.map((m) => {
  if (m.inhalt !== name) return m;
  const c = JSON.parse(JSON.stringify(m));
  fn(c.eintraege);
  return c;
});
const withRows = (V) => {
  V.setData({ menschen: [], sektoren: { advanceCare: { provisionInstruments: [
    { id: 'b1', instrument: POA, typeOfPowerOfAttorney: 'bank', authorizedPersons: [{ ref: '', override: 'Bettina Bank' }], storageLocation: 'Ordner' },
    { id: 'v1', instrument: POA, typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: '', override: 'Vera Vorsorge' }] },
    { id: 'w1', instrument: 'will', storageLocation: 'Notariat' }] } } });
};

test('[RowReference] eine Bankvollmacht wird angeboten, die Vorsorgevollmacht nicht', () => {
  const V = productWith((l) => l);
  withRows(V);
  assert.deepEqual(V.__zusatz.rowReferenceOptions(BANK).map((o) => o.id + ':' + o.name), ['b1:Bettina Bank · Ordner']);
  assert.equal(V.__zusatz.entitaetAnzeige({ ref: 'v1' }, BANK), '', 'eine andere Art ist keine Bankvollmacht');
});

test('[RowReference] eine zweite, erfundene Art des Verweises wirkt allein durch das Modul', () => {
  const V = productWith((l) => l.concat([{ modulTyp: 'inhalt', inhalt: 'row-references', moduleVersion: 1, eintraege: { 'xx-will': { area: 'advanceCare', list: 'provisionInstruments',
    where: { instrument: 'will' }, persons: 'authorizedPersons', details: ['storageLocation'], fallback: { satz: 'grundlageLabelBank' }, empty: { satz: 'bankvollmachtKeine' } } } }]));
  withRows(V);
  const Z = V.__zusatz;
  assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
  assert.ok(Z._TEMPLATE_ENTITAET_BEKANNT.includes('xx-will'));
  assert.equal(Z.entitaetAnzeige({ ref: 'w1' }, 'xx-will', true), 'Notariat');
  assert.match(Z.feldInputHTML({ id: 'f', typ: 'ref', entitaet: 'xx-will', label: 'L' }, { ref: 'w1' }), /data-entitaet="xx-will"[\s\S]*value="w1" selected>Notariat/);
  assert.match(Z.feldInputHTML({ id: 'f', typ: 'refMehrfach', entitaet: 'xx-will', label: 'L' }, []), /data-entitaet="xx-will"[\s\S]*value="w1"/);
});

test('[RowReference·strenge Seite] ohne Bedingung oder ohne das Modul wird keine Zeile angeboten, ein gespeicherter Verweis bleibt stehen', () => {
  for (const change of [edit('row-references', (r) => { delete r[BANK].where; }), edit('row-references', (r) => { r[BANK].where = {}; }), edit('row-references', (r) => { r[BANK].list = 'erfunden'; })]) {
    const V = productWith(change);
    withRows(V);
    assert.deepEqual(V.__zusatz.rowReferenceOptions(BANK), []);
    assert.match(V.__zusatz.feldInputHTML({ id: 'f', typ: 'refMehrfach', entitaet: BANK, label: 'L' }, [{ ref: 'b1' }]), /value="b1" checked/);
  }
});

test('[RowReference·Bau] ein Rezept mit einer Lücke wird nicht gebaut', () => {
  const { _modulAngabenPruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  const check = (change) => {
    const m = moduleOf('row-references');
    change(m.eintraege);
    return () => _modulAngabenPruefen("inhaltAusModul('row-references', 'objekt')", [m], 'probe');
  };
  assert.doesNotThrow(check(() => {}));
  assert.throws(check((r) => { r[BANK].where = {}; }), /row-references.*bank-power-of-attorney.*nicht gebaut/);
  assert.throws(check((r) => { delete r[BANK].fallback; }), /row-references.*bank-power-of-attorney/);
});

test('[RowReference] Kern, Lese-App und Studio nennen die Bankvollmacht nicht mehr als feste Art', () => {
  const OLD = /[bB]ankvollmacht(Records|Label|Anzeige|Vorschlag|HTML)|bank-power-of-attorney/;
  for (const [name, text] of [['Kern', KERNEL], ['Lese-App', READER], ['Studio', STUDIO]]) assert.doesNotMatch(text, OLD, name);
  assert.match('_bankvollmacht' + 'Label', OLD, 'Positivkontrolle');
});
