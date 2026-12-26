'use strict';
/* The signs of the boxes on a printed declaration come from the format module (format-angaben, `pdf.boxes`: empty, check, cross). The crossed box
   marks the chosen answer, also in front of a chosen yes. A sign that is missing, doubled, longer or swapped stops the build; a damaged product
   prints no sheet with boxes and says so, and sheets without boxes (emergency card) still print.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');

const CORE_PATH = path.join(__dirname, '..', 'vivodepot.html');
const CORE = fs.readFileSync(CORE_PATH, 'utf8');
const isTable = (m) => m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben';
const RECIPE = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
const BOXES = RECIPE.find((m) => isTable(m.roh)).roh.zeilen.pdf.boxes;
const { empty, check, cross } = BOXES;
const DAMAGED = {
  'no table': undefined, 'no signs': {}, 'a list': [empty, check, cross],
  'empty missing': { check, cross }, 'check missing': { empty, cross }, 'cross missing': { empty, check }, 'cross without a sign': { empty, check, cross: '' },
  'empty doubled': { empty, check, cross: empty }, 'cross doubled': { empty, check: cross, cross },
  'check and cross swapped': { empty, check: cross, cross: check }, 'empty and cross swapped': { empty: cross, check, cross: empty },
  'more than one sign': { empty, check, cross: cross + cross }, 'another sign': { empty, check, cross: 'X' }, 'one more': { ...BOXES, no: 'N' },
};
const withBoxes = (table, boxes) => {
  const pdf = { ...table.zeilen.pdf, boxes };
  if (boxes === undefined) delete pdf.boxes;
  return { ...table, zeilen: { ...table.zeilen, pdf } };
};

const REGION = /(\/\* AB_WERK_FORMAT_ZUORDNUNGEN:BEGIN \*\/\nconst AB_WERK_FORMAT_ZUORDNUNGEN = )(.*)(;\n\/\* AB_WERK_FORMAT_ZUORDNUNGEN:END \*\/)/;
const BIND = ['pdfBoxes', '_pdfBoxesFrom', 'PDF_BOXES_EXPECTED', 'dokumentOeffnen', 'flowDokumentDateiSichern', 'flowDokumentInMappeAblegen', 'drawCardSheet', 'cardModel', 'cardMeta', 'ui'];
let BAKED = null;
const baked = () => BAKED || (BAKED = ladeKern().html);
// A baked product whose modules were changed afterwards; the expectation in the core stays.
function product(change, more = (t) => t) {
  const text = more(baked().replace(REGION, (_, a, list, e) => a + JSON.stringify(change(JSON.parse(list))) + e));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-boxes-'));
  try {
    const file = path.join(dir, 'vivodepot.html'); fs.writeFileSync(file, text);
    return ladeKern({ htmlPfad: file, zusatzBindungen: BIND, jspdf: { jsPDF: function () { return sheet().doc; } } }).V;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const damaged = (boxes) => product((list) => list.map((m) => (isTable(m) ? withBoxes(m, boxes) : m)));

// Records text and the lines of the boxes; measures like a font with fixed widths.
function sheet() {
  const log = { text: [], lines: 0, frames: 0 };
  const known = {
    internal: { scaleFactor: 1, pageSize: { getWidth: () => 595, getHeight: () => 842 }, getCurrentPageInfo: () => ({ pageNumber: 1 }) },
    getFontSize: () => 10, getLineHeightFactor: () => 1.15, getNumberOfPages: () => 1, getTextWidth: (t) => String(t).length * 5, getLineWidth: () => 1,
    getTextColor: () => '#000000', getDrawColor: () => '#000000', getFont: () => ({ fontName: 'Inter', fontStyle: 'normal' }), getFontList: () => ({ Inter: ['normal', 'bold'] }),
    splitTextToSize: (t) => String(t).split('\n'),
  };
  const doc = new Proxy(known, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k !== 'string' || k.startsWith('_') || k === 'then') return undefined;
      if (k === 'text') return (s) => { log.text.push(...[].concat(s).map(String)); return doc; };
      if (k === 'line') return () => { log.lines++; return doc; };
      if (k === 'rect') return () => { log.frames++; return doc; };
      return () => doc;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return { doc, log };
}
async function depot(V, answer) {
  await V.depotAnlegen('boxes-from-module-2026');
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  for (const [k, v] of [['givenName', 'Gertrud'], ['familyName', 'Beispiel'], ['birthDate', '1950-05-01']]) V.sektorFeldSetzen('identity', k, v);
  const ref = V.personHinzufuegen({ name: 'Anna Beispiel', beziehung: 'kind' });
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', Object.assign(
    { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref }] }, answer ? { healthCareGeneralDecision: answer } : {}));
  return V.getData().sektoren.advanceCare.provisionInstruments[0].id;
}
function says(V) { const said = []; V.__zusatz.ui.toast = (t) => { said.push(t); }; return said; }
function drawn(V, id) {
  const { doc, log } = sheet();
  V._pdfSchriftPruefungInstallieren(doc);
  V.drawDocumentSheet(doc, 'vorsorgevollmacht', id);
  return { gaps: V._pdfSchriftLueckenBuendeln(doc), log };
}
function card(V) {
  const { doc, log } = sheet();
  V._pdfSchriftPruefungInstallieren(doc);
  V.__zusatz.drawCardSheet(doc, V.__zusatz.cardModel(), V.__zusatz.cardMeta(), null);
  return { gaps: V._pdfSchriftLueckenBuendeln(doc), log };
}
const pair = (V, answer) => V.MODUL_BLOCK_HANDLER.auswahlPaar({ feldId: 'a', text: 'T' }, { texte: { answers: { ja: 'ja', nein: 'nein' } }, d: answer ? { a: answer } : {} });

test('[Boxes] the core holds no sign of a box and no code of one; the product takes all three from the module', () => {
  assert.equal(/[\u2610-\u2612]|\\u261[0-2]|0x261[0-2]/i.test(CORE), false);
  assert.match(CORE, /\nconst PDF_BOXES_EXPECTED = null;\n/);
  const V = product((list) => list);
  assert.deepEqual({ ...V.__zusatz.pdfBoxes().signs }, BOXES);
  assert.deepEqual({ ...V.__zusatz.pdfBoxes().kinds }, { [empty]: 'empty', [check]: 'check', [cross]: 'cross' });
});

test('[Boxes · control] a chosen yes, a chosen no and no choice stand on the sheet as before; the cross marks the chosen answer', async () => {
  const V = product((list) => list);
  assert.deepEqual(pair(V, 'ja'), ['T  \u2612 ja  \u2610 nein']);
  assert.deepEqual(pair(V, 'nein'), ['T  \u2610 ja  \u2612 nein']);
  assert.deepEqual(pair(V, null), []);
  const id = await depot(V, 'ja'), yes = drawn(V, id);
  assert.deepEqual(yes.gaps, []);
  assert.ok(yes.log.frames >= 2 && yes.log.text.every((t) => !/[\u2610-\u2612]/.test(t)), 'the boxes are drawn, not written');
});

test('[Boxes · build] a sign that is missing, doubled, longer or swapped is not built; the right ones are', () => {
  const build = (boxes, core = CORE) => P._pdfBoxesIntoText(core, RECIPE.map((m) => (isTable(m.roh) ? { roh: withBoxes(m.roh, boxes) } : m)), 'probe');
  const built = build(BOXES);
  assert.match(built, /\nconst PDF_BOXES_EXPECTED = \{"anzahl":3,"pruefsumme":\d+\};\n/);
  assert.equal(build(BOXES, built), built, 'a second run changes nothing');
  for (const [name, boxes] of Object.entries(DAMAGED)) assert.throws(() => build(boxes), /signs of the boxes.*not built/, name);
  assert.throws(() => P._pdfBoxesIntoText(CORE, RECIPE.concat(RECIPE.filter((m) => isTable(m.roh))), 'probe'), /2 times in the recipe, not built/);
  assert.throws(() => build(BOXES, CORE.replace('const PDF_BOXES_EXPECTED = null;', 'const PDF_BOXES_EXPECTED = {"anzahl":3,"pruefsumme":1};')), /already expects other boxes/);
  // The whole way of the build asks.
  const whole = RECIPE.map((m) => (isTable(m.roh) ? { ...m, roh: withBoxes(m.roh, DAMAGED['empty and cross swapped']) } : m));
  assert.throws(() => P.produktTextErzeugen(listenFuellen(mitBibliothekenLesen(CORE_PATH)),
    { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: whole }), /signs of the boxes/);
});

test('[Boxes · start] every damaged set is no set at all, also with a wrong expectation', () => {
  const { _pdfBoxesFrom: read, PDF_BOXES_EXPECTED: expected } = product((list) => list).__zusatz;
  assert.equal(read(BOXES, expected).valid, true);
  for (const [name, boxes] of Object.entries(DAMAGED)) {
    const r = read(boxes, expected);
    assert.deepEqual([r.valid, Object.keys(r.signs).length, Object.keys(r.kinds).length], [false, 0, 0], name);
  }
  for (const e of [null, {}, { anzahl: 3 }, { anzahl: 3, pruefsumme: expected.pruefsumme + 1 }]) assert.equal(read(BOXES, e).valid, false);
});

for (const name of ['cross missing', 'cross doubled', 'check and cross swapped', 'empty and cross swapped', 'more than one sign']) {
  test('[Boxes · start] ' + name + ': no sheet with boxes and a message; the document without boxes and the emergency card print', async () => {
    const V = damaged(DAMAGED[name]), Z = V.__zusatz, said = says(V), sentence = V.STRINGS.exportGesamtPdfFehlt;
    assert.ok(sentence, 'precondition: the sentence stands in the language module');
    const id = await depot(V, 'ja');
    assert.throws(() => pair(V, 'ja'), (e) => e.vdNoBoxes === true);
    assert.throws(() => pair(V, 'nein'), (e) => e.vdNoBoxes === true);
    assert.equal(Z.dokumentOeffnen('vorsorgevollmacht', id), 'no-boxes');
    assert.equal(await Z.flowDokumentDateiSichern('vorsorgevollmacht', id), 'no-boxes');
    assert.equal(await Z.flowDokumentInMappeAblegen('vorsorgevollmacht', id), null);
    assert.deepEqual(said, [sentence, sentence, sentence]);
    const c = card(V);
    assert.deepEqual(c.gaps, []); assert.ok(c.log.text.length > 3, 'the card is drawn');
    V.getData().sektoren.advanceCare.provisionInstruments[0].healthCareGeneralDecision = '';
    const plain = drawn(V, id);
    assert.deepEqual(plain.gaps, []); assert.ok(plain.log.text.length > 10, 'the document without boxes is drawn');
  });
}

test('[Boxes · start] the table of another module in front of the own one gives no boxes; a sign in the wording is reported, never replaced', () => {
  const V = product((list) => [withBoxes(list.find(isTable), DAMAGED['empty and cross swapped'])].concat(list));
  assert.equal(V.__zusatz.pdfBoxes().valid, false);
  const { doc, log } = sheet();
  V._pdfSchriftPruefungInstallieren(doc);
  doc.text(cross + ' Punkt', 10, 10);
  assert.deepEqual(JSON.parse(JSON.stringify(V._pdfSchriftLueckenBuendeln(doc))).map((g) => g.zeichen), [[cross]]);
  assert.equal(log.frames, 0);
});

test('[Boxes · red proof] without the comparison a swapped pair turns the declaration around, and this probe sees it', () => {
  const swapped = DAMAGED['empty and cross swapped'];
  const text = Object.keys(swapped).sort().map((k) => k + '=' + swapped[k]).join('\n');
  const expect = '{"anzahl":3,"pruefsumme":' + require('node:zlib').crc32(text) + '}';
  const V = product((list) => list.map((m) => (isTable(m) ? withBoxes(m, swapped) : m)),
    (t) => t.replace(/\nconst PDF_BOXES_EXPECTED = [^\n]*;\n/, () => '\nconst PDF_BOXES_EXPECTED = ' + expect + ';\n'));
  assert.deepEqual(pair(V, 'ja'), ['T  \u2610 ja  \u2612 nein']);
});
