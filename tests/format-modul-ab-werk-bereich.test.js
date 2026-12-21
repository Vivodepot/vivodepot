'use strict';
/* Ausgabe-Module ab Werk auf dem Register `bereich` (18.12.2026): Ein Format-Modul der Region AB_WERK_FORMATMODUL_QUELLEN, dessen Teil
   `ausgabe` auf dem Register `bereich` steht, ist ein Exportweg seines Bereichs. Das gilt für jedes solche Modul, nicht für ein bestimmtes.
   Geprüft mit dem Testmodul tests/fixtures/ausgabe-bereich-pruefmodul.json (kein Produktinhalt), in die Region gesetzt:
   [Ab Werk·Bereich·Exportweg]  das Modul steht in der Liste der Exportformate, mit seinem Bereich, und baut eine Datei
   [Ab Werk·Bereich·Grenzen]    ein anderes Register oder die Richtung Import machen daraus keinen Exportweg
   [Ab Werk·Bereich·Rot-Beweis] ohne die Regel (nur Module mit `zuordnung`) fehlt der Exportweg */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { testProduktText } = require('./produkt-test-backen.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const REGION = /(\/\* AB_WERK_FORMATMODUL_QUELLEN:BEGIN \*\/\n)[\s\S]*?(\/\* AB_WERK_FORMATMODUL_QUELLEN:END \*\/)/;
const MODUL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ausgabe-bereich-pruefmodul.json'), 'utf8'));
const kopie = (x) => JSON.parse(JSON.stringify(x));
const REGEL = "&& (Array.isArray(m.zuordnung) || (richtung === 'export' && m.ausgabe && typeof m.ausgabe === 'object' && m.ausgabe.register === 'bereich')));";

function kern(t, module, mutation) {
  // Gebacken wird zuerst: ohne Produkt-Rezept hat der Kern keinen Bereich, und der Backschritt füllt die Region selbst.
  const gebacken = testProduktText(KERN, { slug: 'privat-de' });
  assert.ok(REGION.test(gebacken), 'die Region AB_WERK_FORMATMODUL_QUELLEN steht im Kern');
  let text = gebacken.replace(REGION, (_, a, e) => a + 'const AB_WERK_FORMATMODUL_QUELLEN = Object.freeze(' + JSON.stringify(module) + ');\n' + e);
  if (mutation) { assert.equal(text.split(mutation[0]).length, 2, 'die Mutation trifft genau eine Stelle'); text = text.replace(mutation[0], mutation[1]); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ab-werk-bereich-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, text);
  delete require.cache[require.resolve('./load-kern.js')];
  return require('./load-kern.js').ladeKern({ htmlPfad: pfad }).V;
}

async function depot(V) {
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Prüfung');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [V.chipAusEingabe('snomedAllergen', 'Penicillin'), { text: 'Hausstaub' }]);
  V.listenEintragHinzufuegen('health', 'operationsProcedures', { procedure: 'Blinddarm', year: '1990' });
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
}

test('[Ab Werk·Bereich·Exportweg] ein Ausgabe-Modul ab Werk auf dem Register bereich ist ein Exportformat seines Bereichs', async (t) => {
  const V = kern(t, [MODUL]);
  await depot(V);
  const def = V.alleExportFormate().find((f) => f.id === MODUL.format);
  assert.ok(def, 'das Modul steht in der Liste der Exportformate');
  assert.equal(def.kategorie, 'sektor');
  assert.equal(def.sektor, MODUL.ausgabe.bereich);
  assert.equal(def.mime, MODUL.mime);
  assert.ok(def.baue({ sensibel: true }), 'der Exportweg baut eine Datei');
});

test('[Ab Werk·Bereich·Grenzen] anderes Register oder Richtung Import ergeben keinen Exportweg', async (t) => {
  const anderesRegister = kopie(MODUL); anderesRegister.ausgabe.register = 'messreihe';
  const einlesen = kopie(MODUL); einlesen.richtung = 'import';
  const V = kern(t, [anderesRegister, einlesen]);
  await depot(V);
  assert.equal(V.alleExportFormate().some((f) => f.id === MODUL.format), false);
});

test('[Ab Werk·Bereich·Rot-Beweis] ohne die Regel fehlt der Exportweg', async (t) => {
  const V = kern(t, [MODUL], [REGEL, '&& Array.isArray(m.zuordnung));']);
  await depot(V);
  assert.equal(V.alleExportFormate().some((f) => f.id === MODUL.format), false, 'die Probe misst die Regel');
});
