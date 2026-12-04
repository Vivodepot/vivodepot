'use strict';
/* Bereichsgerüst Z04 (01.11.2026): der Bereich `assets` („Vermögen und Einkommen“) wird aufgelöst, seine elf Felder ziehen in die
   Bereiche, in denen ihr Thema steht. Diese Probe hält die eine Bedingung, an der die Auflösung hängt: kein Verlust. Ein Depot von
   heute (Schema 94) mit allen elf Feldern gefüllt geht durch depotNormalisieren; danach steht jeder Wert unverändert an seinem
   Zielort, der Zielort ist ein sichtbares Feld eines eingebauten Bereichs, und `assets` ist kein eingebauter Bereich mehr.
   Der Fall des zusammengeführten Einkommens (Ziel education.netMonthlyIncome schon gefüllt, anderer Wert) verliert ebenfalls nichts:
   beide Werte stehen danach in einem sichtbaren Bereich, nicht nur in bereicheVerwaist.

   Rot war die Probe bis zum Bau (kein Zielfeld, kein Umzug). Die Zieltabelle ist die Entscheidung zu Z04; ändert sie ein Ziel,
   ändert sich nur ZIEL. Die erste Probe hält ZIEL vollständig, solange assets noch definiert ist: kommt ein Feld zu assets hinzu,
   ohne Ziel, fällt sie.
   Zusammenführung des Einkommens: Ziel leer → der Wert zieht dorthin; Ziel gleich → die Quelle entfällt; Ziel anders gefüllt →
   das Ziel bleibt, der alte Wert steht in finance.formerNetMonthlyIncome (nur mit Wert sichtbar). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const ZIEL = Object.freeze({
  livingSituation:          { bereich: 'housing',   feld: 'livingSituation' },
  homeSize:                 { bereich: 'housing',   feld: 'homeSize' },
  numberOfPeopleInTheHome:  { bereich: 'housing',   feld: 'numberOfPeopleInTheHome' },
  housingCostsTotal:        { bereich: 'housing',   feld: 'housingCostsTotal' },
  housingCostsOwnShare:     { bereich: 'housing',   feld: 'housingCostsOwnShare' },
  housingCostsBorneAlone:   { bereich: 'housing',   feld: 'housingCostsBorneAlone' },
  additionalTypesOfIncome:  { bereich: 'finance',   feld: 'additionalTypesOfIncome' },
  incomeOfOtherPeopleInThe: { bereich: 'finance',   feld: 'incomeOfOtherPeopleInThe' },
  monthlyCommitments:       { bereich: 'finance',   feld: 'monthlyCommitments' },
  maintenanceObligations:   { bereich: 'finance',   feld: 'maintenanceObligations' },
  yourOwnIncomeNetMonthly:  { bereich: 'education', feld: 'netMonthlyIncome' },
});

const WERTE = Object.freeze({
  livingSituation: 'mit_angehoerigen',
  homeSize: '74',
  numberOfPeopleInTheHome: '3',
  housingCostsTotal: '1140,00',
  housingCostsOwnShare: '570,00',
  housingCostsBorneAlone: '0',
  additionalTypesOfIncome: ['wohngeld', 'kindergeld'],
  incomeOfOtherPeopleInThe: '1830,50',
  monthlyCommitments: 'Haftpflicht, Ratenkredit, Fahrtkosten',
  maintenanceObligations: 'Unterhalt für Tochter Lea, monatlich',
  yourOwnIncomeNetMonthly: '2310,00',
});

function altDepot(extra) {
  return {
    schemaVersion: 94,
    sektoren: Object.assign({ assets: JSON.parse(JSON.stringify(WERTE)), identity: { givenName: 'Erna' } }, extra || {}),
    sensibelFelder: { assets: { housingCostsTotal: true, yourOwnIncomeNetMonthly: true } },
  };
}

function feldDefiniert(V, bereichId, feldId) {
  const b = V.bereicheAlle().find((x) => x.id === bereichId);
  return !!b && (b.sektionen || []).some((s) => (s.felder || []).some((f) => f.id === feldId));
}

test('[Z04·Vorbedingung] die Zieltabelle deckt genau die Felder von assets', () => {
  const { V } = ladeKern();
  const assets = V.bereicheAlle().find((b) => b.id === 'assets');
  if (!assets) return;   // nach dem Bau gibt es assets nicht mehr; dann hält die Probe unten die Tabelle
  const felder = (assets.sektionen || []).flatMap((s) => (s.felder || []).map((f) => f.id)).sort();
  assert.deepEqual(felder, Object.keys(ZIEL).sort(), 'jedes Feld von assets braucht ein Ziel, jedes Ziel ein Feld');
  assert.deepEqual(Object.keys(WERTE).sort(), Object.keys(ZIEL).sort());
});

test('[Z04] kein Verlust beim Auflösen von assets: jeder Wert steht danach unverändert an seinem sichtbaren Zielort', () => {
    const { V } = ladeKern();
    assert.ok(!V.BEREICH_IDS_EINGEBAUT.includes('assets'), 'assets ist kein eingebauter Bereich mehr');
    const d = altDepot();
    V.depotNormalisieren(d);
    for (const [quelle, ziel] of Object.entries(ZIEL)) {
      assert.ok(feldDefiniert(V, ziel.bereich, ziel.feld), quelle + ': Zielfeld ' + ziel.bereich + '.' + ziel.feld + ' ist definiert');
      assert.deepEqual((d.sektoren[ziel.bereich] || {})[ziel.feld], WERTE[quelle], quelle + ' → ' + ziel.bereich + '.' + ziel.feld);
    }
    assert.ok(!d.sektoren.assets || Object.keys(d.sektoren.assets).length === 0, 'in assets bleibt nichts zurück');
    assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist.assets), 'nichts landet unsichtbar in bereicheVerwaist');
    assert.equal(d.sensibelFelder.housing.housingCostsTotal, true, 'die Sensibel-Marke zieht mit');
    assert.equal(d.sektoren.identity.givenName, 'Erna', 'der Rest bleibt');
  });

test('[Z04] kein Verlust bei zwei Einkommen: ist das Netto-Einkommen in Bildung schon anders gefüllt, bleibt das Ziel und der alte Wert steht in formerNetMonthlyIncome', () => {
  const { V } = ladeKern();
  assert.ok(!V.BEREICH_IDS_EINGEBAUT.includes('assets'), 'assets ist kein eingebauter Bereich mehr — sonst stünde der Wert trivial dort');
  assert.ok(feldDefiniert(V, 'finance', 'formerNetMonthlyIncome'), 'das Ausweichfeld ist definiert');
  const d = altDepot({ education: { netMonthlyIncome: '2400,00' } });
  V.depotNormalisieren(d);
  assert.equal(d.sektoren.education.netMonthlyIncome, '2400,00', 'der vorhandene Wert wird nicht überschrieben');
  assert.equal(d.sektoren.finance.formerNetMonthlyIncome, '2310,00', 'der alte Wert zieht an die Ausweichstelle');
  assert.ok(!(d.sektoren.assets && 'yourOwnIncomeNetMonthly' in d.sektoren.assets), 'die Quelle ist leer');
  assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist.assets), 'nichts landet unsichtbar in bereicheVerwaist');
  assert.equal(d.sensibelFelder.finance.formerNetMonthlyIncome, true, 'die Sensibel-Marke zieht mit');
  const d2 = JSON.parse(JSON.stringify(d)); V.depotNormalisieren(d2);
  assert.deepEqual(d2.sektoren, d.sektoren, 'ein zweiter Durchlauf ändert nichts');
});

test('[Z04] gleiches Netto-Einkommen in Bildung: die Quelle entfällt, es entsteht kein formerNetMonthlyIncome', () => {
  const { V } = ladeKern();
  const d = altDepot({ education: { netMonthlyIncome: '2310,00' } });
  V.depotNormalisieren(d);
  assert.equal(d.sektoren.education.netMonthlyIncome, '2310,00');
  assert.ok(!('formerNetMonthlyIncome' in (d.sektoren.finance || {})), 'kein Ausweichwert bei gleichem Wert');
  assert.ok(!(d.sektoren.assets && 'yourOwnIncomeNetMonthly' in d.sektoren.assets), 'die Quelle entfällt');
  assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist.assets), 'nichts landet unsichtbar in bereicheVerwaist');
});

test('[Z04] das Ausweichfeld erscheint nur mit Wert', () => {
  const { V } = ladeKern();
  const def = V.bereicheAlle().find((b) => b.id === 'finance').sektionen.flatMap((x) => x.felder).find((x) => x.id === 'formerNetMonthlyIncome');
  assert.ok(def, 'Feld definiert');
  assert.equal(V.feldSichtbar(def, {}), false, 'ohne Wert unsichtbar');
  assert.equal(V.feldSichtbar(def, { formerNetMonthlyIncome: '2310,00' }), true, 'mit Wert sichtbar');
});

/* Lese-App: Sie öffnet dieselbe alte Datei und zieht beim Lesen auf demselben Weg um (U2-ADR-517, Punkt 5). */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');
const LESEN = path.join(__dirname, '..', 'vivodepot-lesen.html');
const KERN = path.join(__dirname, '..', 'vivodepot.html');

function zielePruefen(d, wo) {
  for (const [quelle, ziel] of Object.entries(ZIEL)) {
    assert.deepEqual((d.sektoren[ziel.bereich] || {})[ziel.feld], WERTE[quelle], wo + ': ' + quelle + ' → ' + ziel.bereich + '.' + ziel.feld);
  }
}

test('[Z04·Lese-App] die alte Datei: jeder der elf Werte steht beim Lesen an seinem Zielort', () => {
  const { V } = ladeLesen();
  const d = V._foldVollmachtenLesen(altDepot());
  zielePruefen(d, 'Lese-App');
  assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist.assets), 'nichts landet unsichtbar in bereicheVerwaist');
});

test('[Z04·Lese-App] zwei verschiedene Einkommen: das Ziel bleibt, der alte Wert steht an der Ausweichstelle', () => {
  const { V } = ladeLesen();
  const d = V._foldVollmachtenLesen(altDepot({ education: { netMonthlyIncome: '2400,00' } }));
  assert.equal(d.sektoren.education.netMonthlyIncome, '2400,00');
  assert.equal(d.sektoren.finance.formerNetMonthlyIncome, '2310,00');
  assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist.assets), 'nichts landet unsichtbar in bereicheVerwaist');
});

test('[Z04·Lese-App] der Umzugsblock steht byte-gleich in Kern und Lese-App', () => {
  const block = (src) => src.slice(src.indexOf('const FELD_UMZUEGE = Object.freeze(['), src.indexOf('\n]);', src.indexOf('const FELD_UMZUEGE = Object.freeze([')) + 4);
  const k = block(fs.readFileSync(KERN, 'utf8'));
  assert.ok(k.includes("von: 'assets."), 'Vorbedingung: der Block im Kern trägt die assets-Umzüge');
  assert.equal(block(fs.readFileSync(LESEN, 'utf8')), k);
});

/* Rot-Beweis: eine Kopie von Kern und Lese-App ohne die elf assets-Umzüge verliert die Werte. Sie stehen dann nicht am Zielort. */
const OHNE_ASSETS = (src) => src.split('\n').filter((z) => !/^\s*Object\.freeze\(\{ von: 'assets\./.test(z)).join('\n');

test('[Z04·Rot-Beweis] ohne die assets-Umzüge stehen die Werte nach dem Normalisieren nicht am Zielort (Kern und Lese-App)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-z04-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    const src = fs.readFileSync(KERN, 'utf8');
    assert.equal(src.split('\n').length - OHNE_ASSETS(src).split('\n').length, 11, 'Vorbedingung: genau elf Umzüge gestrichen');
    fs.writeFileSync(kopie, OHNE_ASSETS(src));
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    const d = altDepot();
    V.depotNormalisieren(d);
    assert.throws(() => zielePruefen(d, 'Kern-Kopie'), 'die Kern-Kopie verliert die Werte am Zielort');
    const l = ladeLesen({ html: OHNE_ASSETS(fs.readFileSync(LESEN, 'utf8')) });
    assert.throws(() => zielePruefen(l.V._foldVollmachtenLesen(altDepot()), 'Lese-Kopie'), 'die Lese-Kopie verliert die Werte am Zielort');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* Schema 107 (30.11.2026, U2-ADR-517): ein Depot der Stufe 106 mit assets-Werten wird auf 107 gehoben, die Werte stehen danach am
   Zielort. Mit 107 öffnet ein älterer Kern die Datei nur lesend und schreibt den alten Bereich nicht zurück. */
test('[Z04·Schema 107] ein Depot der Stufe 106 wird auf 107 gehoben, die assets-Werte stehen am Zielort', () => {
  const { V } = ladeKern();
  assert.ok(V.SCHEMA_VERSION_AKTUELL >= 107, 'Stufe 107 ist im Kern');
  const d = Object.assign(altDepot(), { schemaVersion: 106 });
  V.depotNormalisieren(d);
  assert.equal(d.schemaVersion, V.SCHEMA_VERSION_AKTUELL, 'über 107 hinaus bis zur aktuellen Stufe gehoben');
  for (const [quelle, ziel] of Object.entries(ZIEL)) {
    assert.deepEqual((d.sektoren[ziel.bereich] || {})[ziel.feld], WERTE[quelle], quelle + ' → ' + ziel.bereich + '.' + ziel.feld);
  }
  assert.ok(!d.sektoren.assets || Object.keys(d.sektoren.assets).length === 0, 'in assets bleibt nichts zurück');
});
