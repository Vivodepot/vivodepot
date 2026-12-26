'use strict';
/* Acting for another person (23.12.2026, module acting-person). Held here: the stored word stands in the module only; every kind of
   representation has its own footer; a new kind works through the module alone; a recipe with a gap is not built.
   Gegenprobe: the cases "strenge Seite" and "Bau". */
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
const moduleOf = (k) => JSON.parse(read('tools/inhalt-module/' + k + '-inhalt-modul.json'));
const BAKED = /\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = (.*);\n\/\* AB_WERK_INHALT_QUELLEN:END \*\//;
const BINDINGS = ['_actingText', 'actsForOther', 'pdfFussText', '_pdfFussAngaben'];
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

test('[Acting] das gespeicherte Wort steht im Modul, nicht in Kern und Lese-App, der Zugriff läuft über actsForOther', () => {
  for (const [name, text] of [['Kern', KERNEL], ['Lese-App', READER]]) {
    assert.doesNotMatch(text, /unter-vollmacht|ACTING_FOR_OTHER/, name);
    assert.ok(text.split('actsForOther(').length > 2, name);
  }
});

test('[Acting·strenge Seite] ohne das Wort im Modul gilt kein Eintrag als eigener, und niemand wird als Vertretung eingetragen', () => {
  const entry = { akteur: 'p2', eigenschaft: 'unter-vollmacht' };
  const V = productWith((l) => l);
  assert.equal(V.__zusatz.actsForOther(entry), true);
  for (const e of [{ eigenschaft: 'selbst' }, { eigenschaft: 'erfunden' }, {}, null]) assert.equal(V.__zusatz.actsForOther(e), false);
  const act = (eigenschaft) => ({ personId: 'p2', eigenschaft, vollmachtsGrundlage: 'vorsorge' });
  assert.equal(V.setzeSitzungsAkteur(act('unter-vollmacht')).vollmachtsGrundlage, 'vorsorge');
  const gap = productWith(edit('acting-person', (a) => { delete a.storedValue; }));
  assert.equal(gap.__zusatz.actsForOther(entry), true);
  assert.equal(gap.__zusatz.actsForOther({ eigenschaft: 'selbst' }), false);
  for (const word of ['unter-vollmacht', undefined, '']) assert.throws(() => gap.setzeSitzungsAkteur(act(word)), /akteur-eigenschaft-unbekannt/, String(word));
});

test('[Acting] jede Art der Vertretung hat ihren Satz, eine unbekannte Art bekommt den neutralen', () => {
  const V = productWith((l) => l), Z = V.__zusatz, T = V.STRINGS;
  const footer = (kind) => Z.pdfFussText({ generierer: 'Anna', forOther: true, inhaber: 'Maria', vertretungsArt: kind });
  for (const [kind, satz] of [['vollmacht', T.pdfFussErstelltUnterVollmacht], ['gesetzlich', T.pdfFussErstelltGesetzlich], ['ohne', T.pdfFussErstelltInVertretung], [null, T.pdfFussErstelltInVertretung], ['erfunden', T.pdfFussErstelltInVertretung]]) {
    assert.ok(satz);
    assert.ok(footer(kind).includes(satz.replace('{name}', 'Anna').replace('{inhaber}', 'Maria')), String(kind));
  }
  assert.equal(Z._pdfFussAngaben({ generierer: 'Anna', forOther: true, inhaber: 'Maria' }).unterVollmachtFuer, 'Maria', 'der Schlüssel der Datenfassung bleibt');
  const other = productWith(edit('acting-person', (a) => { a.footer.kapitaen = { satz: 'delExportOhne' }; })).__zusatz;
  assert.equal(other._actingText('footer', 'kapitaen'), T.delExportOhne, 'eine neue Art wirkt allein durch das Modul');
});

test('[Acting·Bau] ein Rezept mit einer Lücke wird nicht gebaut', () => {
  const { _modulAngabenPruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  const check = (change) => {
    const m = moduleOf('acting-person');
    change(m.eintraege);
    return () => _modulAngabenPruefen("inhaltAusModul('acting-person', 'objekt')", [m], 'probe');
  };
  assert.doesNotThrow(check(() => {}));
  assert.throws(check((a) => { delete a.footer.ohne; }), /acting-person.*footer\.ohne.*nicht gebaut/);
  assert.throws(check((a) => { a.storedValue = 'unter-volmacht'; }), /acting-person.*storedValue/, 'ein anderes Wort machte alte Einträge zu eigenen');
  assert.throws(check((a) => { a.mode = 'anker'; }), /acting-person.*mode/, 'the own depot keeps its mode');
  for (const part of ['storedValue', 'dataField', 'mode', 'modeLabel', 'mark', 'pill']) assert.throws(check((a) => { delete a[part]; }), new RegExp('acting-person.*' + part));
});
