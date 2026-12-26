'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Einkommen und Belastungen im Finanz-Credential (01.12.2026)
   ───────────────────────────────────────────────────────────────────────────
   Mit der Auflösung des Bereichs „Vermögen“ kamen fünf Felder nach Finanzen. Ausgabe: SD-JWT VC (IETF OAuth Working Group,
   SD-JWT-based Verifiable Digital Credentials), Typ urn:vivodepot:finanzen, je Feld ein selektiv offenbarbarer Claim.
   Alle fünf sind sensibel und gehen nur mit Zustimmung hinaus; die Arten der Einnahmen als Optionswerte, nie als Beschriftung.

   Die Proben:
     - je Feld: ein gefüllter Wert steht mit Zustimmung als Claim in der Ausgabe und ist offenbarbar (_sd_felder)
     - ohne Zustimmung steht keiner der fünf in der Ausgabe
     - die Arten der Einnahmen kommen beim Einlesen als dieselben Optionswerte zurück
     - ROT-BEWEIS: fehlt die Zeile im Mapping, fehlt der Claim
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const FAELLE = [
  { feld: 'additionalTypesOfIncome', ziel: 'additional_income_types', wert: ['wohngeld', 'kindergeld'] },
  { feld: 'incomeOfOtherPeopleInThe', ziel: 'household_other_income', wert: '850' },
  { feld: 'monthlyCommitments', ziel: 'monthly_commitments', wert: 'Kredit für das Auto, monatlich' },
  { feld: 'maintenanceObligations', ziel: 'maintenance_obligations', wert: 'Unterhalt für ein Kind' },
  { feld: 'formerNetMonthlyIncome', ziel: 'former_net_monthly_income', wert: '2400' },
];

async function depotGefuellt() {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  for (const f of FAELLE) V.sektorFeldSetzen('finance', f.feld, f.wert);
  return V;
}
const klar = (w) => JSON.parse(JSON.stringify(w));

for (const f of FAELLE) {
  test('[VC·Finanzen·' + f.feld + '] ein gefüllter Wert steht mit Zustimmung als Claim ' + f.ziel + ' in der Ausgabe', async () => {
    const V = await depotGefuellt();
    const vc = V.sdJwtVcFinanzen({ sensibel: true });
    assert.deepEqual(klar(vc.claims[f.ziel]), f.wert);
    assert.ok(vc._sd_felder.includes(f.ziel), f.ziel + ' ist selektiv offenbarbar');
  });
}

test('[VC·Finanzen·Zustimmung] ohne Zustimmung steht keines der fünf sensiblen Felder in der Ausgabe', async () => {
  const V = await depotGefuellt();
  const vc = V.sdJwtVcFinanzen({});
  for (const f of FAELLE) assert.equal(vc.claims[f.ziel], undefined, f.ziel);
});

test('[VC·Finanzen·Optionswert] die Arten der Einnahmen gehen als Optionswerte hinaus, nie als Beschriftung', async () => {
  const V = await depotGefuellt();
  const w = V.sdJwtVcFinanzen({ sensibel: true }).claims.additional_income_types;
  assert.ok(Array.isArray(w) && w.every((x) => /^[a-z]+$/.test(x)), JSON.stringify(w));
  const zeile = V.formatZuordnung('vc-finanzen').find((m) => m.feld === 'additionalTypesOfIncome');
  assert.deepEqual(zeile.rueck(w), ['wohngeld', 'kindergeld'], 'beim Einlesen dieselben Optionswerte');
});

test('[VC·Finanzen·Rot-Beweis] ohne die Zeile im Mapping fehlt der Claim', async () => {
  const V = await depotGefuellt();
  for (const f of FAELLE) {
    const ohne = V.formatZuordnung('vc-finanzen').filter((m) => m.feld !== f.feld);
    const claims = V.baueAusMapping('finance', ohne, { sensibel: true });
    assert.equal(claims[f.ziel], undefined, f.ziel + ' fehlt ohne Zeile');
    const mit = V.baueAusMapping('finance', V.formatZuordnung('vc-finanzen'), { sensibel: true });
    assert.notEqual(mit[f.ziel], undefined, f.ziel + ' steht mit Zeile');
  }
});
