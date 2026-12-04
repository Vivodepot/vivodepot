'use strict';
/* Bereichsgerüst Z04 (U2-ADR-517), Freigabe der Kreise beim Auflösen von `assets` — in beide Richtungen neutral.
   1. Ein Kreis mit `bereich:assets` sieht danach genau die Stellen, an die seine Werte zogen, nichts sonst aus Wohnen, Finanzen
      oder Bildung. Der Feld-Umzug hängt für einen aufgelösten Bereich keinen ganzen Zielbereich an.
   2. Ein Kreis mit `bereich:housing` (bzw. finance, education) sah die Werte aus `assets` vorher nicht und sieht sie danach nicht.
   3. Der Baustein bleibt im Kreis und trägt seinen bisherigen Namen.
   Rot-Beweis: eine Kern-Kopie mit der Anhänge-Regel (naives Umhängen des ganzen Bereichs) und ohne die Gegenrichtung gibt die
   fremden bzw. die umgezogenen Felder frei. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');

// Der Sensibel-Filter der Bereichsbausteine ist hier nicht Gegenstand: die zwei sensiblen Felder sind von der Halterin
// freigegeben (`sensibelFelder … false`), die Marke zieht mit um. Die fremden Werte sind Felder ohne Tor und ohne Marke.
const ASSETS = Object.freeze({ homeSize: '74', monthlyCommitments: 'Ratenkredit monatlich', yourOwnIncomeNetMonthly: '2310,00' });
const ZIELE = Object.freeze(['housing.homeSize', 'finance.monthlyCommitments', 'education.netMonthlyIncome']);
const FREMD = Object.freeze({ housing: { ownedOrRented: 'eigentum' }, finance: { taxSoftware: 'Elster' }, education: { school: 'Lessing-Gymnasium' } });

function depot() {
  return {
    schemaVersion: 94,
    sektoren: Object.assign({ assets: JSON.parse(JSON.stringify(ASSETS)), identity: { givenName: 'Erna' } }, JSON.parse(JSON.stringify(FREMD))),
    sensibelFelder: { assets: { monthlyCommitments: false, yourOwnIncomeNetMonthly: false } },
    empfaengerkreise: [
      { id: 'k-assets', name: 'Steuer', bausteine: ['bereich:assets'], ausnahmen: [] },
      { id: 'k-housing', name: 'Vermieter', bausteine: ['bereich:housing'], ausnahmen: [] },
      { id: 'k-finance', name: 'Bank', bausteine: ['bereich:finance'], ausnahmen: [] },
      { id: 'k-education', name: 'Schule', bausteine: ['bereich:education'], ausnahmen: [] },
      { id: 'k-beide', name: 'Beide', bausteine: ['bereich:housing', 'bereich:assets'], ausnahmen: [] },
    ],
  };
}
// Ohne identity: den Namen der Halterin trägt jede Datei, gleich welcher Kreis.
const adressen = (subset) => Object.entries(subset.sektoren || {}).filter(([b]) => b !== 'identity').flatMap(([b, w]) => Object.keys(w).map((f) => b + '.' + f)).sort();

function sichten(V) {
  const d = depot();
  V.depotNormalisieren(d);
  const kreis = (id) => d.empfaengerkreise.find((k) => k.id === id);
  const sicht = {};
  for (const k of d.empfaengerkreise) sicht[k.id] = adressen(V.empfaengerZuschnittModell(kreis(k.id), d));
  return { d, sicht };
}

test('[Z04·Kreis] bereich:assets sieht genau die Zielstellen seiner Werte, keinen fremden Wert der Zielbereiche', () => {
  const { V } = ladeKern();
  const { d, sicht } = sichten(V);
  assert.deepEqual(sicht['k-assets'], [...ZIELE].sort());
  assert.deepEqual(d.empfaengerkreise.find((k) => k.id === 'k-assets').bausteine, ['bereich:assets'], 'kein Zielbereich angehängt');
});

test('[Z04·Kreis] ein Kreis des Zielbereichs sieht nach dem Umzug, was er vorher sah — nicht mehr', () => {
  const { V } = ladeKern();
  const { sicht } = sichten(V);
  assert.deepEqual(sicht['k-housing'], ['housing.ownedOrRented']);
  assert.deepEqual(sicht['k-finance'], ['finance.taxSoftware']);
  assert.deepEqual(sicht['k-education'], ['education.school']);
  assert.deepEqual(sicht['k-beide'], ['education.netMonthlyIncome', 'finance.monthlyCommitments', 'housing.homeSize', 'housing.ownedOrRented']);
});

test('[Z04·Kreis] der Umzug ist idempotent, ein später angelegter Kreis des Zielbereichs sieht alles im Bereich', () => {
  const { V } = ladeKern();
  const { d } = sichten(V);
  const vorher = JSON.stringify(d.empfaengerkreise);
  V.depotNormalisieren(d);
  assert.equal(JSON.stringify(d.empfaengerkreise), vorher, 'ein zweiter Lauf ändert keinen Kreis');
  const neu = { id: 'k-neu', name: 'Neu', bausteine: ['bereich:housing'], ausnahmen: [] };
  assert.deepEqual(adressen(V.empfaengerZuschnittModell(neu, d)), ['housing.homeSize', 'housing.ownedOrRented']);
});

test('[Z04·Kreis] der aufgelöste Baustein trägt seinen bisherigen Namen und steht in keinem neuen Kreis', () => {
  const { V } = ladeKern();
  const b = V.empfaengerBausteineAlle().find((x) => x.id === 'bereich:assets');
  assert.ok(b && b.aufgeloest, 'der Baustein bleibt, als aufgelöst markiert');
  assert.equal(b.label, 'Vermögen und Einkommen');
  assert.ok(!V.bereicheAlle().some((x) => x.id === 'assets'), 'kein Bereich assets');
});

test('[Z04·Kreis·Rot-Beweis] naives Umhängen gibt fremde Felder frei, ohne Gegenrichtung sieht der Zielkreis die Werte', () => {
  const src = fs.readFileSync(KERN, 'utf8');
  const NAIV = (s) => s.replace("const aufgeloest = BEREICHE_AUFGELOEST.indexOf(vb) >= 0;", 'const aufgeloest = false;')
    .replace("Array.isArray(b) && b.includes('bereich:' + nb) && quelle !== undefined && !gleich", 'false');
  assert.notEqual(NAIV(NAIV(src)), src, 'Vorbedingung: beide Regeln stehen im Kern');
  assert.equal(NAIV(src).split('const aufgeloest = false;').length, 2);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-z04-kreis-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, NAIV(src));
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    const { sicht } = sichten(V);
    assert.ok(sicht['k-assets'].includes('housing.ownedOrRented'), 'naiv: der assets-Kreis sieht Eigentum oder Miete');
    assert.ok(sicht['k-housing'].includes('housing.homeSize'), 'naiv: der Wohnen-Kreis sieht die umgezogene Wohnfläche');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
