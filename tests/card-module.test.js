'use strict';
/* The card for an emergency from the module `card` (U2-ADR-077, addendum 2026-12-23): key of the saved choice, texts, names of the files, id of the record.
   Held here: core and reader name none of it · the build stops at every gap and at any other key for the saved choice · without the module nothing
   switched off can appear and the card says that it is incomplete · an invented module changes texts and file names without a change of the core.
   Persons and numbers are invented.
   Gegenprobe: the cases "Build" and "Strict". */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');

const REPO = path.join(__dirname, '..');
const CORE = mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'));
const READER = mitBibliothekenLesen(path.join(REPO, 'vivodepot-lesen.html'));
const read = (...p) => JSON.parse(fs.readFileSync(path.join(REPO, 'tools', ...p), 'utf8'));
const MODULE = read('inhalt-module', 'card-inhalt-modul.json');
const REGION = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const BINDINGS = ['CARD_COMPLETE', 'CARD_STORE', 'cardMeta', '_cardIncompleteText', '_cardFileName', 'switchCardField', 'cardChoice', 'shortenForCard'];
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'card-module-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));
const copy = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
function productWith(change) {
  const text = testProduktText(CORE).replace(REGION, (_, a, old, e) => {
    const m = change(copy(MODULE));
    return a + JSON.stringify(JSON.parse(old).filter((x) => x.inhalt !== 'card').concat(m || [])) + e;
  });
  const file = path.join(folder, 'core-' + (++n) + '.html');
  fs.writeFileSync(file, text);
  return ladeKern({ htmlPfad: file, zusatzBindungen: BINDINGS }).V;
}
async function filled(V) {
  await V.depotAnlegen('card-module-2026!');
  const d = V.getData();
  d.sektoren.identity = { givenName: 'Anna', familyName: 'Muster' };
  d.menschen = [{ id: 'p1', name: 'Berta Beispiel', tel: '030 1234' }];
  d.sektoren.health = { bloodType: 'A+', chronicConditionsDiagnoses: [{ text: 'DIAGNOSE', code: '' }], emergencyContacts: [{ ref: 'p1' }] };
  return V;
}
const check = (modules, text) => P._cardCheck(text || CORE, modules, 'vivodepot.html');

test('[card] core and reader name neither the key of the saved choice nor a text of the card', () => {
  const e = MODULE.eintraege;
  for (const text of [CORE, READER]) {
    assert.ok(!text.includes("'" + e.store + "'") && !text.includes('.' + e.store + '.') && !text.includes(e.store + ':'));
    for (const k of Object.values(e.texts)) if (k !== 'notfallCacheLeer') assert.ok(!text.includes('STRINGS.' + k), k);
  }
  for (const k of Object.values(e.files)) assert.ok(!CORE.includes("'" + k + "'"), k);
  for (const file of ['textsatz-de-modul.json', 'textsatz-en-modul.json']) {
    const texts = read(file).texte;
    for (const k of Object.values(e.texts).concat(Object.values(e.files))) assert.ok(texts['strings:' + k + '.text'], file + ': ' + k);
  }
});

test('[card·Build] every gap, a second module and any other key for the saved choice stop the build', () => {
  assert.doesNotThrow(() => check([MODULE]));
  assert.throws(() => check([]), /nicht gebaut: .*Modul/);
  assert.throws(() => check([MODULE, MODULE]), /nicht gebaut: .*mehrfach/);
  const without = (f) => { const m = copy(MODULE); f(m.eintraege); return [m]; };
  assert.throws(() => check(without((e) => { e.store = 'other'; })), /nicht gebaut: store$/);
  assert.throws(() => check(without((e) => { delete e.recordId; })), /nicht gebaut: recordId$/);
  assert.throws(() => check(without((e) => { delete e.role; })), /nicht gebaut: role$/);
  for (const [k, w] of Object.entries(MODULE.eintraege.ways)) for (const part of Object.keys(w)) assert.throws(() => check(without((e) => { delete e.ways[k][part]; })), new RegExp('nicht gebaut: ways\\.' + k + '\\.' + part + '$'));
  for (const k of Object.keys(MODULE.eintraege.files)) assert.throws(() => check(without((e) => { delete e.files[k]; })), new RegExp('nicht gebaut: files\\.' + k + '$'));
  const asked = new Set([...CORE.matchAll(/_cardText\('([A-Za-z]+)'\)/g)].map((m) => m[1]));
  assert.ok(asked.size > 10);
  for (const k of ['asOf', 'noNumber', 'notEntered', 'footerNote']) assert.ok(asked.has(k), 'the drawn card asks for ' + k);   // heading and caption: `sheet.parts`, tests/pdf-flow-sheet.test.js
  for (const k of asked) assert.throws(() => check(without((e) => { e.texts[k] = ''; })), new RegExp('nicht gebaut: texts\\.' + k + '$'), k);
  assert.doesNotThrow(() => check([], 'a core that does not ask for the card'), 'an earlier core builds as before');
  const source = fs.readFileSync(path.join(REPO, 'tools', 'lib', 'produkt-text-erzeugen.js'), 'utf8');
  assert.match(source, /function _modulAngabenPruefen\([\s\S]*?\n  _cardCheck\(text, module, datei\);\n(  (?:if \(hasFormatRegion\) )?_[^\n]*\n)*\}/);
});

test('[card·Build] the reader is not built without the module or with a gap in a text it shows', () => {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const files = modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de')).map((d) => ({ basisname: path.basename(d), roh: JSON.parse(fs.readFileSync(d, 'utf8')) }));
  const all = require('../tools/lib/lese-fertigen.js').mitEigenenModulen(files);
  const others = all.filter((m) => m.roh.inhalt !== 'card');
  const build = (roh) => P.leseTextErzeugen(READER, { unsignierteModule: others.concat(roh ? [{ basisname: 'card-inhalt-modul.json', roh }] : []) });
  assert.doesNotThrow(() => build(MODULE));
  assert.throws(() => build(null), /card/);
  const gap = copy(MODULE); gap.eintraege.texts.moreInFile = '';
  assert.throws(() => build(gap), /nicht gebaut: texts\.moreInFile$/);
});

test('[card·Choice] the choice is saved under the same key as before, and what is switched off stays off', async () => {
  const V = await filled(productWith((m) => m));
  assert.equal(V.__zusatz.CARD_COMPLETE, true);
  assert.ok(V.cardModel().some((z) => z.feld === 'chronicConditionsDiagnoses'));
  const id = read('inhalt-module', 'card-switches-inhalt-modul.json').eintraege.find((s) => s.felder.includes('chronicConditionsDiagnoses')).id;
  await V.__zusatz.switchCardField(id, false);
  assert.equal(V.getData().notfallKarte.auswahl[id], false);
  assert.ok(!V.cardModel().some((z) => z.feld === 'chronicConditionsDiagnoses'));
  const file = copy(await V.depotSerialisierenV4());
  const W = productWith((m) => m);
  await W.depotLaden(file, 'card-module-2026!');
  assert.ok(!W.cardModel().some((z) => z.feld === 'chronicConditionsDiagnoses'), 'after loading');
});

test('[card·Strict] without the module the choice cannot be read: no detail, no contact, and the card says that it is incomplete', async () => {
  const V = await filled(productWith(() => null));
  V.getData().notfallKarte = { auswahl: { contacts: false } };
  assert.equal(V.__zusatz.CARD_COMPLETE, false);
  assert.equal(V.cardModel().length, 0);
  assert.equal(V.cardContactsQrText(), '');
  assert.ok(V.__zusatz._cardIncompleteText().trim(), 'a sentence stands there');
  assert.equal(V.__zusatz.cardMeta().name, 'Anna Muster');
  const file = copy(await V.depotSerialisierenV4());
  const W = productWith((m) => m);
  await W.depotLaden(file, 'card-module-2026!');
  assert.deepEqual(copy(W.getData().notfallKarte.auswahl), { contacts: false }, 'the choice is kept for the complete product');
});

test('[card·Strict] a module that does not name the key of the saved choice shows nothing either', async () => {
  const V = await filled(productWith((m) => { delete m.eintraege.store; return m; }));
  V.getData().notfallKarte = { auswahl: { contacts: false } };
  assert.equal(V.__zusatz.CARD_COMPLETE, false);
  assert.equal(V.cardModel().length, 0);
  assert.equal(V.cardContactsQrText(), '');
});

test('[card·Strict] without the key of the saved choice the plain export withholds it all the same', async () => {
  for (const change of [(m) => m, (m) => { delete m.eintraege.store; return m; }]) {
    const V = await filled(productWith(change));
    V.getData().notfallKarte = { auswahl: { contacts: false } };
    const out = V.vollExportJSON();
    assert.deepEqual(copy(out.depot.notfallKarte), {});
    assert.equal(out._zurueckgehalten.notfallKarte, 1, 'counted as withheld');
    assert.ok(Object.keys(out.depot.sektoren).length > 0, 'the areas still go out by their own rules');
    assert.deepEqual(copy(V.vollExportJSON({ sensibel: true }).depot.notfallKarte.auswahl), { contacts: false }, 'a move takes it along');
  }
});

test('[card·Second module] an invented module changes texts and file names without a change of the core', async () => {
  const V = productWith((m) => { m.eintraege.texts.moreInFile = 'schliessen'; m.eintraege.files.card = 'dateinameNotfallIPS'; return m; });
  const plain = productWith((m) => m);
  assert.equal(V.__zusatz._cardFileName('card'), plain.__zusatz._cardFileName('record'));
  assert.notEqual(V.__zusatz.shortenForCard('eins zwei drei vier', 10), plain.__zusatz.shortenForCard('eins zwei drei vier', 10));
});
