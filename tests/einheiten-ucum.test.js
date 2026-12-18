'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Einheiten aus der UCUM-Tabelle als Prüfmodul (13.12.2026)
   Die Tabelle liegt unverändert unter tools/ucum/ (Lizenz 1.2, Abschnitt 3a verbietet jede Änderung); tools/ucum-pruefmodul-bauen.js
   trägt sie als Text in ein Prüfmodul der Art einheiten@1. Der Kern trägt keine Einheit, nur den Leser (einheitPruefen).
   Ohne Modul sagt er „nicht-geprueft“, nie „gueltig“. Ein Format-Modul mit einer unbekannten Einheit wird beim
   Einlass abgewiesen (messreihe-einheit), sobald das Produkt das Prüfmodul trägt.
   Rot-Beweis: ein verändertes Byte der Tabelle lässt den Bau scheitern; ohne Modul ist keine Einheit „gueltig“.
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const U = require('../tools/ucum-pruefmodul-bauen.js');
// Das Apple-Health-Modul über den Weg der Anwendung (vorlageAufloesen).
const appleModul = () => JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(path.join(__dirname, '..'), path.join(__dirname, '..', 'tools', 'geraete-apple-health-modul.json')), 'utf8')); // zuschnitt-privat: öffentlich das erfundene Gegenstück

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const MODUL = JSON.parse(fs.readFileSync(U.MODUL, 'utf8'));
const SYSTEM = 'http://unitsofmeasure.org';
const REGION = /(\/\* AB_WERK_PRUEFMODUL_QUELLEN:BEGIN \*\/\n)[\s\S]*?(\/\* AB_WERK_PRUEFMODUL_QUELLEN:END \*\/)/;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function kernMitModulen(t, module) {
  assert.match(KERN, REGION, 'Vorbedingung: die Region steht im Kern');
  const text = KERN.replace(REGION, (_, a, e) => a + 'const AB_WERK_PRUEFMODUL_QUELLEN = ' + JSON.stringify(module) + ';\n' + e);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'einheiten-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, text);
  delete require.cache[require.resolve('./load-kern.js')];
  return require('./load-kern.js').ladeKern({ htmlPfad: pfad }).V;
}

test('[Einheiten·Tabelle] Datei und Modul tragen die Tabelle byte-gleich, mit Fassung, Prüfsumme und Lizenzhinweis', () => {
  assert.equal(sha(fs.readFileSync(U.TABELLE)), U.SHA256);
  assert.equal(sha(Buffer.from(MODUL.tabelle, 'utf8')), U.SHA256);
  assert.equal(MODUL.quelle.sha256, U.SHA256);
  assert.equal(MODUL.quelle.fassung, '2.3');
  assert.equal(MODUL.art, 'einheiten@1');
  assert.equal(MODUL.lizenz.fassung, '1.2');
  assert.match(MODUL.lizenz.hinweis, /^Copyright © Regenstrief Institute, Inc\. All rights reserved\./);
  assert.match(MODUL.lizenz.hinweis, /https:\/\/unitsofmeasure\.org\/license/);
  assert.match(MODUL.lizenz.hinweis, /WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND/);
  assert.deepEqual(JSON.parse(JSON.stringify(U.bauen())), MODUL, 'tools/ucum-einheiten-pruefmodul.json entspricht dem Bau');
  for (const f of ['THIRD_PARTY_LICENSES', 'NOTICE.md']) assert.ok(fs.readFileSync(path.join(REPO, f), 'utf8').includes('https://unitsofmeasure.org/license'), f + ' nennt die Lizenz');
  assert.ok(fs.existsSync(path.join(REPO, 'tools', 'ucum', 'LICENSE.md')), 'Lizenztext liegt neben der Tabelle');
});

test('[Einheiten·Rot-Beweis] ein verändertes Byte der Tabelle lässt den Bau scheitern', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ucum-rot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const roh = fs.readFileSync(U.TABELLE);
  const kopie = Buffer.from(roh); kopie[roh.length - 2] = kopie[roh.length - 2] === 0x20 ? 0x21 : 0x20;
  fs.writeFileSync(path.join(dir, 'ucum-essence.xml'), kopie);
  assert.throws(() => U.bauen(path.join(dir, 'ucum-essence.xml')), /sha256/);
});

test('[Einheiten·Kern] der Kern trägt keine Einheitentabelle, nur den Leser', () => {
  assert.equal((KERN.match(/ucum-essence/g) || []).length, 0);
  assert.ok(!/<base-unit\s/.test(KERN), 'keine Grundeinheit der Tabelle im Kern');
});

test('[Einheiten·Prüfen] Einheiten des Apple-Moduls gültig, erfundene abgewiesen, nach der Tabelle', (t) => {
  const V = kernMitModulen(t, [MODUL]);
  const apple = appleModul();
  const einheiten = [...new Set(apple.messreihe.map((r) => r.einheit))];
  assert.ok(einheiten.length >= 8, 'Positivkontrolle: das Apple-Modul nennt seine Einheiten');
  for (const e of einheiten) assert.equal(V.einheitPruefen(e, SYSTEM).aussage, 'gueltig', e);
  for (const e of ['mm[Hg]', 'mg/dL', '10*3/uL', 'kg/m2', '[iU]/L', 'kg{total}']) assert.equal(V.einheitPruefen(e, SYSTEM).aussage, 'gueltig', e);
  for (const e of ['xyz', 'mg//L', 'kgg', '']) assert.equal(V.einheitPruefen(e, SYSTEM).aussage, 'unbekannt', JSON.stringify(e));
  assert.equal(V.einheitPruefen('kg', 'http://example.org/andere').aussage, 'nicht-geprueft', 'anderes System');
  // Leerzeichen am Rand des Systems umgehen die Prüfung nicht.
  assert.equal(V.einheitPruefen('xyz', ' ' + SYSTEM + ' ').aussage, 'unbekannt');
  assert.equal(V.einheitPruefen('kg', SYSTEM + '\n').aussage, 'gueltig');
});

test('[Einheiten·ohne Modul] ohne Prüfmodul ist keine Einheit gültig, das Format-Modul bleibt einlassbar', (t) => {
  const V = kernMitModulen(t, []);
  assert.equal(V.einheitPruefen('kg', SYSTEM).aussage, 'nicht-geprueft');
  const apple = appleModul();
  apple.messreihe[0].einheit = 'xyz';
  assert.equal(V.formatModulPruefen(apple).gueltig, true, 'ohne Prüfmodul keine Abweisung');
});

test('[Einheiten·Einlass] ein Format-Modul mit unbekannter Einheit wird abgewiesen, das Apple-Modul ab Werk nicht', (t) => {
  const V = kernMitModulen(t, [MODUL]);
  const apple = appleModul();
  assert.equal(V.formatModulPruefen(apple).gueltig, true);
  apple.messreihe[0].einheit = 'xyz';
  const r = V.formatModulPruefen(apple);
  assert.equal(r.gueltig, false);
  assert.equal(r.grund, 'messreihe-einheit');
  apple.einheitSystem = '  ' + SYSTEM + ' ';
  // Ein System mit Leerzeichen am Rand ist schon keine gültige Adresse: das Modul wird abgewiesen, nie ungeprüft eingelassen.
  assert.equal(V.formatModulPruefen(apple).gueltig, false, 'System mit Leerzeichen am Rand: abgewiesen');
});

test('[Einheiten·Einlass·Ab Werk] ein Modul der Art einheiten@1 über den Einlassweg ersetzt die Tabelle ab Werk nicht', (t) => {
  const V = kernMitModulen(t, [MODUL]);
  // Erfundene Tabelle, die „xyz“ als Einheit nennt und „kg“ nicht kennt.
  const fremd = { modulTyp: 'pruefmodul', kennung: 'ucum-einheiten', art: 'einheiten@1', system: SYSTEM, fassung: 1,
    tabelle: '<root><base-unit Code="xyz" CODE="XYZ" dim="L"><name>x</name></base-unit></root>' };
  const d = { _vorfuehrung: false };
  const r = V.modulEinlassen(JSON.stringify(fremd), d);
  assert.equal(r.angenommen, false, 'kein Einlassweg nimmt ein Prüfmodul an');
  assert.equal(V.pruefmoduleDerArt('einheiten@1').length, 1, 'nur das Modul ab Werk');
  assert.equal(V.einheitPruefen('xyz', SYSTEM).aussage, 'unbekannt');
  assert.equal(V.einheitPruefen('kg', SYSTEM).aussage, 'gueltig');
});

test('[Einheiten·Rezept] jedes Produkt schaltet das Prüfmodul ein', () => {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  assert.ok(PRODUKTE.length >= 1);
  for (const p of PRODUKTE) assert.ok(modulDateienFuer(p).some((f) => f.endsWith(path.join('tools', 'ucum-einheiten-pruefmodul.json'))), p.slug);
});
