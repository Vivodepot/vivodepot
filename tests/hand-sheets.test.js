'use strict';
/* Sheets to fill in by hand (2026-12-23, decision 2026-12-19 "everything out of the core"): the password sheet, the code sheet and the places
   that offer them come from the content module `hand-sheets`. The core draws blank lines and never writes a password or a code.
   Held here: the core names no sheet · the build stops when an answer is missing · at runtime a missing answer means no offer, and the
   surrounding dialog keeps working · a second, invented module changes sheets and places without a change of the core.
   Gegenprobe: the cases without the module and with a missing text. */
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
const MODULE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'inhalt-module', 'hand-sheets-inhalt-modul.json'), 'utf8'));
const REGION = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const BINDINGS = ['ui', 'openHandSheet', 'offerHandSheet', '_whcCodeDialogVerdrahten', 'anlegenCodeSchritt', 'whcCodeZeigen'];
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hand-sheets-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));
const copy = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
// A built product whose `hand-sheets` module is changed, removed (null) or left alone.
function productWith(change) {
  const text = testProduktText(CORE).replace(REGION, (_, a, old, e) => {
    const all = JSON.parse(old).filter((m) => m.inhalt !== 'hand-sheets');
    const m = change(copy(MODULE));
    return a + JSON.stringify(m ? all.concat(m) : all) + e;
  });
  const file = path.join(folder, 'core-' + (++n) + '.html');
  fs.writeFileSync(file, text);
  return ladeKern({ htmlPfad: file, zusatzBindungen: BINDINGS }).V;
}
function dialogs(V) {
  const seen = [];
  V.__zusatz.ui.modal = (m) => { seen.push(m); };
  return seen;
}
const check = (module, text) => P._handSheetsCheck(text || CORE, [module], 'vivodepot.html');

test('[hand-sheets] the core names no sheet, no field and no text of one', () => {
  assert.doesNotMatch(CORE, /notfallblatt(Anbieten|HTML|Oeffnen)|codeblattHTML|_nfbLinie/);
  const keys = new Set();
  const walk = (o) => { for (const [k, v] of Object.entries(o)) { if (v && typeof v === 'object') walk(v); else if (k !== 'sheet' && k !== 'style') keys.add(v); } };
  walk(MODULE.eintraege);
  assert.ok(keys.size > 20, 'the module names the texts');
  // whcNichtZumPasswort and its text also stand in the dialog that shows the code; nfbSpaeter labels "later" in other dialogs.
  const alsoElsewhere = ['whcNichtZumPasswort', 'whcNichtZumPasswortText', 'nfbSpaeter'];
  assert.deepEqual([...keys].filter((k) => new RegExp('\\bSTRINGS\\.' + k + '\\b').test(CORE)).sort(), alsoElsewhere.sort());
});

test('[hand-sheets·keys] every text key exists in German and English', () => {
  const used = [];
  const walk = (o) => { for (const [k, v] of Object.entries(o)) { if (v && typeof v === 'object') walk(v); else if (k !== 'sheet' && k !== 'style') used.push(v); } };
  walk(MODULE.eintraege);
  for (const language of ['de', 'en']) {
    const texts = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-' + language + '-modul.json'), 'utf8')).texte;
    for (const k of used) assert.ok(texts['strings:' + k + '.text'], language + ': ' + k);
  }
});

test('[hand-sheets] the build stops when the module leaves an answer out, and accepts a deliberate "none"', () => {
  assert.doesNotThrow(() => check(MODULE));
  const cases = [
    ['places.settings-password', (m) => { delete m.eintraege.places['settings-password']; }],
    ['places.access-secured', (m) => { delete m.eintraege.places['access-secured'].text; }],
    ['places.create-password', (m) => { m.eintraege.places['create-password'].sheet = 'unknown'; }],
    ['sheets.password', (m) => { m.eintraege.sheets.password.lines = []; }],
    ['sheets.password', (m) => { delete m.eintraege.sheets.password.note; }],
    ['sheets.recovery-code', (m) => { delete m.eintraege.sheets['recovery-code'].lines[0].label; }],
  ];
  for (const [fault, change] of cases) {
    const m = copy(MODULE); change(m);
    assert.throws(() => check(m), (e) => e.message.includes('nicht gebaut') && e.message.includes(fault), fault);
  }
  const none = copy(MODULE); none.eintraege.places['settings-password'] = null;
  assert.doesNotThrow(() => check(none));
  // Every place the core asks for is read from its text: a new question without an answer is found.
  assert.throws(() => check(MODULE, CORE + "\nhandSheetAt('new-place');"), /places\.new-place/);
});

test('[hand-sheets] the product build runs this check on the finished text', () => {
  const source = fs.readFileSync(path.join(REPO, 'tools', 'lib', 'produkt-text-erzeugen.js'), 'utf8');
  assert.match(source, /function _modulAngabenPruefen\([\s\S]*?\n  _handSheetsCheck\(text, module, datei\);\n(  (?:if \(hasFormatRegion\) )?_[^\n]*\n)*\}/);
});

test('[hand-sheets] without the module nothing is offered, and the ways around the sheets keep working', async () => {
  const V = productWith(() => null);
  assert.equal(V.handSheetHTML('password') + V.handSheetHTML('recovery-code'), '');
  assert.equal(V.handSheetAt('settings-password'), null);
  await V.depotAnlegen('Hand-Sheets-2026!');
  const settings = V.einstellungenHTML();
  assert.ok(settings.includes('id="einst-pw-wechseln"') && !settings.includes('id="einst-pw-blatt"') && !settings.includes('id="einst-whc-blatt"'));
  const seen = dialogs(V);
  V.offerHandSheet('access-secured');
  assert.equal(seen.length, 0, 'no offer without a sheet');
  V.passwortWechselAbschlussZeigen();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].primaerLabel, V.STRINGS.pwWechselFertigOk, 'the dialog after the change of password still closes');
  assert.equal(seen[0].zweitAktion, undefined);
  let closed = 0;
  seen[0].onPrimaer(() => { closed++; });
  assert.equal(closed, 1);
});

test('[hand-sheets] a sheet with a missing text is not offered at all: never a sheet with a gap', () => {
  const V = productWith((m) => { m.eintraege.sheets.password.lines[0].label = 'Mein Passwort lautet 1234'; return m; });
  assert.equal(V.handSheetHTML('password'), '', 'free text is no key of the language module');
  assert.equal(V.handSheetAt('create-password'), null);
  assert.notEqual(V.handSheetHTML('recovery-code'), '', 'the other sheet is untouched');
});

/* The sheets with a line that is not blank or with an input field. An empty list means: nothing the person typed or got reaches a sheet. */
function sheetsWithValue(V) {
  return Object.keys(MODULE.eintraege.sheets).filter((id) => {
    const html = V.handSheetHTML(id);
    return (html.match(/<p class="nfb-linie">&nbsp;<\/p>/g) || []).length !== MODULE.eintraege.sheets[id].lines.length || /<input|<textarea/.test(html);
  });
}
test('[hand-sheets] a password or a code never reaches a sheet: the only argument is the name of a sheet', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('Hand-Sheets-2026!');
  const code = V.whcCodeErzeugen();
  assert.equal(V.handSheetHTML('Hand-Sheets-2026!') + V.handSheetHTML(code) + V.handSheetHTML('__proto__') + V.handSheetHTML('constructor'), '');
  assert.deepEqual(sheetsWithValue(V), [], 'every line is blank, and there is no field to type into');
});

test('[Negativprobe][hand-sheets] a core that prints a value into the line, or offers a field, is seen by the count', () => {
  assert.deepEqual(sheetsWithValue(ladeKern().V), [], 'precondition: the shipped core prints nothing');
  const leaking = CORE.replace("'<p class=\"nfb-linie\">&nbsp;</p></section>'", "'<p class=\"nfb-linie\">' + escapeHTML(id) + '</p></section>'");
  assert.notEqual(leaking, CORE);
  const file = path.join(folder, 'leaking.html');
  fs.writeFileSync(file, testProduktText(leaking));
  assert.deepEqual(sheetsWithValue(ladeKern({ htmlPfad: file }).V), Object.keys(MODULE.eintraege.sheets));
  const typing = CORE.replace("'<p class=\"nfb-linie\">&nbsp;</p></section>'", "'<p class=\"nfb-linie\">&nbsp;</p><input></section>'");
  assert.notEqual(typing, CORE);
  const second = path.join(folder, 'typing.html');
  fs.writeFileSync(second, testProduktText(typing));
  assert.deepEqual(sheetsWithValue(ladeKern({ htmlPfad: second }).V), Object.keys(MODULE.eintraege.sheets));
});

test('[hand-sheets] an invented module changes the sheets and the places without a change of the core', () => {
  const V = productWith((m) => {
    m.eintraege.sheets.handover = { title: 'whcBlattTitel', note: 'nfbHandschriftHinweis', lines: [{ label: 'nfbFeldDatum' }, { label: 'nfbFeldOrt' }], sections: [], screenHint: 'nfbToolbarHinweis', print: 'nfbDruckenKnopf' };
    m.eintraege.places['settings-password'] = { sheet: 'handover', button: 'whcBlattKnopf' };
    m.eintraege.places['access-secured'] = null;
    return m;
  });
  assert.deepEqual([V.handSheetAt('settings-password').sheet, V.handSheetAt('settings-password').button], ['handover', V.STRINGS.whcBlattKnopf]);
  const html = V.handSheetHTML('handover');
  assert.equal((html.match(/nfb-feld/g) || []).length, 2);
  assert.ok(!html.includes(V.STRINGS.nfbFeldPasswort));
  const seen = dialogs(V);
  V.offerHandSheet('access-secured');
  assert.equal(seen.length, 0);
});

module.exports = { PROBEN: [
  { fuer: '[hand-sheets] a password or a code never reaches a sheet: the only argument is the name of a sheet', diskriminante: sheetsWithValue },
] };
