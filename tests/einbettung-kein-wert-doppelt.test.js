'use strict';
/* Kein Wert doppelt (Einbettung, 30.11.2026, Bedingung der Gegenlesung vor der Auslieferung). Das PDF der Vorsorge trägt die
   Datenfassung und das KBV-PKA-Bündel; wer es einliest, wer es zweimal einliest oder wer es in ein Depot liest, das die Vollmacht
   schon hat, bekommt die Vollmacht genau einmal als Zeile. Die Rundweg-Probe (einbettung-rueckweg-isik-kbv-pka) liest nur in ein
   leeres Depot; hier das gefüllte und das zweimalige Einlesen. Personen und Nummern sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const JETZT = '2026-10-02T12:00:00Z';
const VM = 'enduring-power-of-attorney';

async function quelle() {
  const { V } = ladeKern();
  await vorsorgeDepotAnlegen(V);
  // Was das KBV-PKA-Tor verlangt (wie die Rundweg-Probe): Versichertennummer, Geschlecht, Ablageort der Vollmacht.
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  return V;
}
async function leer() {
  const { V } = ladeKern();
  await V.depotAnlegen('kein-wert-doppelt-2026!');
  V.akteurSelbstErklaeren('Erika Beispiel');
  return V;
}
const vollmachten = (V) => (((V.getData().sektoren.advanceCare || {}).provisionInstruments) || []).filter((z) => z.instrument === VM);
const personen = (V) => vollmachten(V).flatMap((z) => (z.authorizedPersons || []).map((p) => V.personName(p))).sort();
function einlesen(V, bundles) {
  for (const b of bundles) V.importAnwenden(V.kernAPI.importVorschau('kbv-pka', JSON.stringify(b)), { alleKonflikte: true });
}

test('[Doppelt·PKA·zweimal] dasselbe Bündel zweimal eingelesen: die Vollmacht steht einmal da, jede Person einmal', async () => {
  const A = await quelle();
  const bundles = A.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles;
  assert.ok(bundles.length > 0, 'Positivkontrolle: das Tor ist offen');
  const B = await leer();
  einlesen(B, bundles);
  const einmal = { zeilen: vollmachten(B).length, personen: personen(B) };
  assert.ok(einmal.zeilen >= 1, 'Vorbedingung: die Vollmacht kommt an');
  einlesen(B, bundles);
  assert.equal(vollmachten(B).length, einmal.zeilen, 'zweites Einlesen legt keine zweite Vollmacht-Zeile an');
  assert.deepEqual(personen(B), einmal.personen, 'keine bevollmächtigte Person doppelt');
});

test('[Doppelt·PKA·gefüllt] das Bündel in das Depot, aus dem es stammt: keine zweite Vollmacht-Zeile', async () => {
  const A = await quelle();
  const vorher = { zeilen: vollmachten(A).length, personen: personen(A) };
  assert.ok(vorher.zeilen >= 1, 'Vorbedingung: die Quelle trägt eine Vollmacht');
  const bundles = A.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles;
  assert.ok(bundles.length > 0, 'Positivkontrolle: das Tor ist offen');
  einlesen(A, bundles);
  assert.equal(vollmachten(A).length, vorher.zeilen, 'die vorhandene Vollmacht bekommt keinen Zwilling');
  assert.deepEqual(personen(A), vorher.personen, 'keine bevollmächtigte Person doppelt');
});
