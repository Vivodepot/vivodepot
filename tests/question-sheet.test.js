'use strict';
/* Questions on entries and the sheet for one conversation (U2-ADR-523, addendum 2026-12-23): target fields, default details per kind of recipient, texts,
   way and name of the file come from the content module `question-sheet`; the file in the standard from the row `question-sheet` of format-angaben.
   Held here: the core names no target and no text · the build stops when an answer is missing · without the module no question is taken and those in the
   depot stay · a second, invented module changes targets and defaults without a change of the core. Persons, places and numbers are invented.
   Gegenprobe: the cases "Build" and "Runtime". */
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
const read = (...p) => JSON.parse(fs.readFileSync(path.join(REPO, 'tools', ...p), 'utf8'));
const MODULE = read('inhalt-module', 'question-sheet-inhalt-modul.json');
const FORMAT = read('format-module', 'zuordnung-format-angaben-modul.json');
const REGION = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'question-sheet-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));
const copy = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
function productWith(change) {
  const text = testProduktText(CORE).replace(REGION, (_, a, old, e) => {
    const all = JSON.parse(old).filter((m) => m.inhalt !== 'question-sheet');
    const m = change(copy(MODULE));
    return a + JSON.stringify(m ? all.concat(m) : all) + e;
  });
  const file = path.join(folder, 'core-' + (++n) + '.html');
  fs.writeFileSync(file, text);
  return ladeKern({ htmlPfad: file, zusatzBindungen: ['frageZeileHTML'] }).V;
}
const check = (m, f, text) => P._questionSheetCheck(text || CORE, [m, f || FORMAT].filter(Boolean), 'vivodepot.html');
async function depot(V) {
  await V.depotAnlegen('question-sheet-2026!');
  V.akteurSelbstErklaeren('Testerin');
  return { bank: V.institutionHinzufuegen({ name: 'Beispielbank Nord', art: 'bank' }), pharmacy: V.institutionHinzufuegen({ name: 'Beispiel-Apotheke', art: 'apotheke' }) };
}

test('[question-sheet] the core names no target, no default and no text of the sheet', () => {
  assert.doesNotMatch(CORE, /[gG]espraechsblatt|GESPRAECHSBLATT|FRAGEN_ZIELFELDER/);
  const e = MODULE.eintraege;
  assert.ok(Object.keys(e.texts).length >= 9);
  // The label of the question field also stands in the dialog of the questions.
  for (const k of Object.values(e.texts).filter((x) => x !== 'fragenFeldFrage')) assert.ok(!CORE.includes('STRINGS.' + k), k);
  for (const file of ['textsatz-de-modul.json', 'textsatz-en-modul.json']) {
    const texts = read(file).texte;
    for (const k of Object.values(e.texts).concat(e.fileName)) assert.ok(texts['strings:' + k + '.text'], file + ': ' + k);
  }
});

test('[question-sheet·Build] every gap stops the build; the shipped modules pass', () => {
  assert.doesNotThrow(() => check(MODULE));
  assert.throws(() => check(null), /nicht gebaut: .*targets/);
  assert.throws(() => check(MODULE, { modulTyp: 'formatZuordnung', zuordnung: 'format-angaben', zeilen: {} }), /question-sheet\.filled, .*question-sheet\.sheet/);
  const gaps = [[(e) => { e.targets = []; }, 'targets'], [(e) => { e.targets = ['finance']; }, 'targets'], [(e) => { e.fieldsByRecipient.apotheke = []; }, 'fieldsByRecipient.apotheke'],
    [(e) => { delete e.way; }, 'way'], [(e) => { e.fileName = ''; }, 'fileName']].concat(Object.keys(MODULE.eintraege.texts).map((k) => [(e) => { delete e.texts[k]; }, 'texts.' + k]));
  for (const [change, name] of gaps) {
    const m = copy(MODULE);
    change(m.eintraege);
    assert.throws(() => check(m), (x) => x.message.endsWith('nicht gebaut: ' + name), name);
  }
  for (const k of ['mime', 'own', 'sheet', 'filled']) {
    const f = copy(FORMAT);
    delete f.zeilen['question-sheet'][k];
    assert.throws(() => check(MODULE, f), (x) => x.message.endsWith('question-sheet.' + k), k);
  }
  // Proof of red: a text the core newly asks for is missing in the module.
  assert.throws(() => check(MODULE, FORMAT, CORE + "\n_questionSheetText('brandNew');"), /texts\.brandNew/);
});

test('[question-sheet·Runtime] without the module no field takes a question; questions already in the depot stay', async () => {
  const V = productWith(() => null);
  const { bank } = await depot(V);
  assert.deepEqual([...V.QUESTION_TARGETS], []);
  V.getData().fragen = [{ id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Bleibt stehen?', an: { ref: bank }, gestellt: '2026-11-06' }];
  assert.equal(V.__zusatz.frageZeileHTML('health', 'medicationOngoing'), '');
  assert.throws(() => V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts' }, frage: 'x', an: { ref: bank }, gestellt: '2026-11-06' }), /ziel-unzulaessig/);
  assert.equal(V.getData().fragen.length, 1);
});

test('[question-sheet·Module] an invented module changes targets and defaults without a change of the core', async () => {
  const V = productWith((m) => { m.eintraege.targets = ['health.allergies']; m.eintraege.fieldsByRecipient = { bank: ['health.allergies'] }; return m; });
  const { bank, pharmacy } = await depot(V);
  assert.match(V.__zusatz.frageZeileHTML('health', 'allergies'), /data-fragen-feld="allergies"/);
  assert.equal(V.__zusatz.frageZeileHTML('finance', 'accounts'), '');
  assert.deepEqual([...V.questionSheetFields(bank)], ['health.allergies']);
  assert.deepEqual([...V.questionSheetFields(pharmacy)], [], 'the kind of recipient counts only as the module names it');
});

test('[question-sheet·Withheld] what the person has not released is counted, never named: neither in the file nor in the filled sheet', async () => {
  const { V } = ladeKern();
  const { pharmacy } = await depot(V);
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Beispielmittel 100 mg', code: '' }]);
  const closed = V.questionSheetModel({ ref: pharmacy }, null, {});
  assert.equal(closed.withheld, 1);
  for (const x of [closed, V.questionSheetDocument(closed), V.questionSheetEmbedded(closed)]) assert.ok(!JSON.stringify(x).includes('Beispielmittel'));
  const open = V.questionSheetModel({ ref: pharmacy }, null, { sensibel: true });
  assert.ok(JSON.stringify(V.questionSheetEmbedded(open)).includes('Beispielmittel'), 'proof of red: released, it is there');
});
