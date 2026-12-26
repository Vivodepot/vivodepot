'use strict';
/* The view to read quickly from the module `quick-view` (U2-ADR-059, addendum 2026-12-23): mode, texts, groups and their order, where a change begins.
   Held here: core and reader name none of it · the build stops at every gap and at a mode of the core · the view is read only and every other view leaves
   it by the one way, which never opens a depot · without the module it still opens and closes, shows every row and says it is incomplete · an
   invented module changes groups and order without a change of the core, and no row gets lost. Persons and numbers are invented.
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
const MODULE = read('inhalt-module', 'quick-view-inhalt-modul.json');
const REGION = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const BINDINGS = ['QUICK_VIEW_MODE', 'openQuickView', 'leaveQuickView', 'leaveQuickViewIfOpen', 'quickViewOpen'];
const OPENERS = ['oeffneSektor', 'oeffneErledigen', 'oeffneMappe', 'oeffnePrueftermine', 'oeffneDokumente', 'oeffneAuszuege', 'oeffneUeberHinweise', 'oeffneSuchtreffer', 'oeffneEinlesen', 'oeffneSubKonzept'];
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'quick-view-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));
const copy = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
function productWith(change) {
  const text = testProduktText(CORE).replace(REGION, (_, a, old, e) => {
    const m = change(copy(MODULE));
    return a + JSON.stringify(JSON.parse(old).filter((x) => x.inhalt !== 'quick-view').concat(m || [])) + e;
  });
  const file = path.join(folder, 'core-' + (++n) + '.html');
  fs.writeFileSync(file, text);
  return ladeKern({ htmlPfad: file, zusatzBindungen: BINDINGS.concat(OPENERS) });
}
async function opened(k) {
  const V = k.V, Z = V.__zusatz;
  await V.depotAnlegen('quick-view-2026!');
  V.akteurSelbstErklaeren('Testerin');
  V.betreteApp();
  const d = V.getData();
  d.sektoren.identity = { givenName: 'Anna', familyName: 'Muster', birthDate: '1950-01-02' };
  d.menschen = [{ id: 'p1', name: 'Berta Beispiel', tel: '030 1234' }];
  d.sektoren.health = { bloodType: 'A+', chronicConditionsDiagnoses: [{ text: 'DIAGNOSE', code: '' }], emergencyContacts: [{ ref: 'p1' }] };
  Z.openQuickView();
  return { V, Z, html: () => k.document.getElementById('content').innerHTML };
}
const groupsOf = (html) => [...html.matchAll(/data-quick-group="([^"]*)"/g)].map((m) => m[1]);
// Every row of the card has its place in the list below the card (name and date of birth stand in its head).
function missing(V, html) {
  const list = html.slice(html.indexOf('class="quick-all"'));
  return V.cardModel().filter((z) => z.sektor !== 'identity').filter((z) => !(z.kontakte && z.kontakte.length ? z.kontakte.every((k) => list.includes(k.name) && list.includes(k.tel)) : list.includes('data-quick-field="' + z.feld + '"'))).map((z) => z.feld);
}
const check = (modules, text) => P._quickViewCheck(text || CORE, modules, 'vivodepot.html');

test('[quick-view] core and reader name no mode, no group and no text of the view', () => {
  const e = MODULE.eintraege;
  for (const text of [CORE, READER]) {
    assert.doesNotMatch(text, /_setzeIntern\('(?!anker|vollmacht)[a-z]|aktuell\(\) === '(?!anker|vollmacht)[a-z]/);
    for (const k of e.groups.map((g) => g.title)) assert.ok(!text.includes(k), k);
  }
  for (const k of Object.values(e.texts)) assert.ok(!CORE.includes('STRINGS.' + k), k);
  assert.ok(!CORE.includes("'" + e.operationsRole + "'"));
  assert.match(READER, /const head = _quickText\('readerQrHead'\);\n  if \(!head \|\| zeilen\[0\]\.trim\(\) !== head\) return null;/, 'without its first line no card is recognised');
  for (const file of ['textsatz-de-modul.json', 'textsatz-en-modul.json']) {
    const texts = read(file).texte;
    for (const [name, k] of Object.entries(e.texts)) if (!name.startsWith('reader')) assert.ok(texts['strings:' + k + '.text'], file + ': ' + k);
    for (const g of e.groups) assert.ok(texts['strings:' + g.title + '.text'], file + ': ' + g.title);
  }
});

test('[quick-view·Build] every gap, a second module and a mode of the core stop the build', () => {
  assert.doesNotThrow(() => check([MODULE]));
  assert.doesNotThrow(() => check([MODULE], READER));
  assert.throws(() => check([]), /nicht gebaut: .*Modul/);
  assert.throws(() => check([MODULE, MODULE]), /nicht gebaut: .*mehrfach/);
  const without = (f) => { const m = copy(MODULE); f(m.eintraege); return [m]; };
  for (const mode of ['anker', '']) assert.throws(() => check(without((e) => { e.mode = mode; })), /nicht gebaut: mode$/);
  const acting = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'inhalt-module', 'acting-person-inhalt-modul.json'), 'utf8'));
  assert.doesNotThrow(() => check([MODULE, acting]));
  assert.throws(() => check(without((e) => { e.mode = acting.eintraege.mode; }).concat(acting)), /nicht gebaut: mode$/, 'one name for two modes');
  for (const k of ['colour', 'station', 'operationsRole', 'head', 'changeAt', 'omit', 'cardGroups']) assert.throws(() => check(without((e) => { delete e[k]; })), new RegExp('nicht gebaut: ' + k + '$'));
  assert.throws(() => check(without((e) => { e.groups.reverse(); })), /groups\.calls/, 'the people to call come first');
  assert.throws(() => check(without((e) => { e.groups.pop(); })), /groups\.rest/);
  assert.throws(() => check(without((e) => { delete e.groups[1].title; })), /groups\.akut/);
  const asked = new Set([...CORE.matchAll(/_quickText\('([A-Za-z]+)'\)/g)].map((m) => m[1]));
  assert.ok(asked.size > 12);
  for (const k of asked) assert.throws(() => check(without((e) => { e.texts[k] = ''; })), new RegExp('nicht gebaut: texts\\.' + k + '$'), k);
  for (const k of ['readerTitle', 'readerAsOf', 'readerEmpty']) assert.throws(() => P._quickViewCheck(READER, without((e) => { delete e.texts[k]; }), 'x'), new RegExp('texts\\.' + k + '$'), k);
  assert.doesNotThrow(() => check([], 'a core that does not ask for the view'));
  const source = fs.readFileSync(path.join(REPO, 'tools', 'lib', 'produkt-text-erzeugen.js'), 'utf8');
  assert.match(source, /function _modulAngabenPruefen\([\s\S]*?\n  _quickViewCheck\(text, module, datei\);\n(  (?:if \(hasFormatRegion\) )?_[^\n]*\n)*\}/);
  assert.match(source, /function leseTextErzeugen\([\s\S]*?\n  _quickViewCheck\(leseText,/);
});

test('[quick-view·Way out] read only; every other view leaves it by the one way, and leaving opens no depot', async () => {
  const k = productWith((m) => m), { V, Z, html } = await opened(k);
  assert.equal(V.Modus.aktuell(), MODULE.eintraege.mode);
  assert.equal(V.Modus.darfBearbeiten(), false);
  for (const name of OPENERS) {
    Z.openQuickView();
    assert.ok(html().includes('n-schliessen'), name + ': precondition');
    Z[name](name === 'oeffneSektor' ? 'identity' : name === 'oeffneSuchtreffer' ? 'Anna' : undefined);
    assert.equal(V.Modus.aktuell(), 'anker', name);
    assert.ok(!html().includes('n-schliessen'), name);
  }
  assert.match(CORE, /\nfunction leaveQuickViewIfOpen\(\) \{ if \(quickViewOpen\(\)\) leaveQuickView\(\); \}\n/);
  assert.match(CORE, /\nfunction leaveQuickView\(\) \{\n  Modus\._setzeIntern\('anker'\);\n\}\n/, 'it changes the mode and nothing else');
});

test('[quick-view·Way out] a locked application stays locked: leaving brings back no data', async () => {
  const k = productWith((m) => m), { V, Z } = await opened(k);
  const locked = ladeKern({ zusatzBindungen: BINDINGS });
  assert.equal(locked.V.getData(), null, 'precondition: no depot is open');
  try { locked.V.__zusatz.leaveQuickView(); locked.V.__zusatz.leaveQuickViewIfOpen(); } catch (_) { /* nothing to draw without a depot */ }
  assert.equal(locked.V.getData(), null);
  Z.leaveQuickViewIfOpen();
  assert.equal(V.Modus.aktuell(), 'anker');
});

test('[quick-view·Strict] without the module it opens, shows every row, says that it is incomplete and closes', async () => {
  const k = productWith(() => null), { V, Z, html } = await opened(k);
  assert.equal(Z.quickViewOpen(), true);
  assert.equal(V.Modus.darfBearbeiten(), false);
  assert.deepEqual(missing(V, html()), []);
  assert.ok(html().includes('Berta Beispiel') && html().includes('href="tel:0301234"'));
  assert.ok(html().includes(V.escapeHTML ? V.escapeHTML(V.STRINGS.notfallKarteUnvollstaendig) : V.STRINGS.notfallKarteUnvollstaendig));
  k.document.getElementById('n-schliessen').onclick();
  assert.equal(V.Modus.aktuell(), 'anker');
});

test('[quick-view·Second module] an invented module changes groups and order without a change of the core, and no row gets lost', async () => {
  const usual = await opened(productWith((m) => m));
  assert.deepEqual(groupsOf(usual.html()).slice(0, 2), ['anrufen', 'akut']);
  assert.deepEqual(missing(usual.V, usual.html()), []);
  const other = await opened(productWith((m) => { m.eintraege.mode = 'schnell'; m.eintraege.groups[1].key = 'gesund'; m.eintraege.groups[1].order = [{}, { role: 'bloodType' }, { group: 'kritisch' }]; return m; }));
  assert.equal(other.V.Modus.aktuell(), 'schnell');
  assert.deepEqual(groupsOf(other.html()).slice(0, 2), ['anrufen', 'gesund']);
  assert.deepEqual(missing(other.V, other.html()), []);
  // A module whose groups do not take a row: the row stands at the end instead of missing.
  const gap = await opened(productWith((m) => { m.eintraege.groups = [m.eintraege.groups[0]]; return m; }));
  assert.deepEqual(missing(gap.V, gap.html()), []);
  assert.deepEqual(groupsOf(gap.html()), ['anrufen', 'rest']);
});
