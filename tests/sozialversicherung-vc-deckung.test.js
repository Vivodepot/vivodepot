'use strict';
/* SD-JWT VC Sozialversicherung: Jede Angabe des Bereichs steht im Nachweis oder ist hier benannt ausgenommen.
   Die Listen kamen mit U2-ADR-161 aus der Abbildung heraus, weil sie auf feste Einzelfelder nicht passten. Ein SD-JWT VC trägt
   Arrays, also gehen sie als Liste hinaus und zurück. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const WURZEL = path.join(__dirname, '..');
const KATALOG = require('../tools/lib/feldkatalog-voll.js').feldkatalogVoll(WURZEL);   // voller Katalog (18.12.2026)
const AUSGENOMMEN = Object.freeze({});

async function frisch() {
  const k = ladeKern();
  await k.V.depotAnlegen('Test-Passwort-fuer-die-Probe-1');
  k.V.akteurSelbstErklaeren('Inhaberin');
  return k;
}
function kennungenDesBereichs() {
  return KATALOG.felder.filter((f) => f.bereich === 'socialInsurance' && f.kennung.indexOf('/') < 0)
    .map((f) => f.kennung.slice('socialInsurance.'.length));
}
function ohneDeckung(mapping) {
  const gedeckt = new Set(mapping.map((m) => m.feld));
  return kennungenDesBereichs().filter((id) => !gedeckt.has(id) && !Object.prototype.hasOwnProperty.call(AUSGENOMMEN, id));
}
async function listenDepot() {
  const { V } = await frisch();
  V.listenEintragHinzufuegen('socialInsurance', 'pensionInsuranceNumbers', { system: 'DE', pensionInsuranceNumber: '12150860K001' });
  V.listenEintragHinzufuegen('socialInsurance', 'pensionInsuranceNumbers', { system: 'AT', pensionInsuranceNumber: '1234150860' });
  V.listenEintragHinzufuegen('socialInsurance', 'longTermCareFundNumbers', { system: 'DE', longTermCareFundNumber: 'P99' });
  V.listenEintragHinzufuegen('socialInsurance', 'severeDisabilityCards', { system: 'DE', storageLocation: 'Geldbörse', validUntil: '2030-01-31' });
  return V;
}

test('[SV-VC·Deckung] jede Kennung des Bereichs steht in der Abbildung oder ist benannt ausgenommen', () => {
  const { V } = ladeKern();
  assert.deepEqual(ohneDeckung(V.formatZuordnung('vc-sozialversicherung')), []);
});

test('[SV-VC·Deckung·Rot-Beweis] eine gestrichene Zeile der Abbildung wird genannt', () => {
  const { V } = ladeKern();
  const ohne = V.formatZuordnung('vc-sozialversicherung').filter((m) => m.feld !== 'careLevel');
  assert.deepEqual(ohneDeckung(ohne), ['careLevel']);
});

test('[SV-VC·Listen] die drei Listen gehen als Arrays hinaus und ohne Verlust zurück', async () => {
  const V = await listenDepot();
  const { claims } = V.sdJwtVcSozialversicherung({ sensibel: true });
  assert.deepEqual(JSON.parse(JSON.stringify(claims.pension_insurance_numbers)), [
    { system: 'DE', number: '12150860K001' }, { system: 'AT', number: '1234150860' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(claims.care_insurance_numbers)), [{ system: 'DE', number: 'P99' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(claims.severe_disability_cards)),
    [{ system: 'DE', storage_location: 'Geldbörse', valid_until: '2030-01-31' }]);
  const zurueck = V._ausMappingZurueck('socialInsurance', V.formatZuordnung('vc-sozialversicherung'), claims);
  const je = Object.fromEntries(zurueck.map((e) => [e.feldId, JSON.parse(JSON.stringify(e.wert))]));
  assert.deepEqual(je.pensionInsuranceNumbers, [
    { system: 'DE', pensionInsuranceNumber: '12150860K001' }, { system: 'AT', pensionInsuranceNumber: '1234150860' }]);
  assert.deepEqual(je.longTermCareFundNumbers, [{ system: 'DE', longTermCareFundNumber: 'P99' }]);
  assert.deepEqual(je.severeDisabilityCards, [{ system: 'DE', storageLocation: 'Geldbörse', validUntil: '2030-01-31' }]);
  assert.ok(zurueck.every((e) => !e.verloren), 'kein Eintrag geht verloren');
});

test('[SV-VC·Listen] die Nachweise für eine Ermäßigung gehen mit Zweck und Gültigkeit hinaus und zurück, die Datei bleibt draußen', async () => {
  const { V } = await frisch();
  V.listenEintragHinzufuegen('socialInsurance', 'reducedRateProofs', { reductionPurpose: 'Sozialpass', reductionValidUntil: '2027-06-30', document: { ref: 'mappe-id-1' } });
  const { claims } = V.sdJwtVcSozialversicherung({ sensibel: true });
  assert.deepEqual(JSON.parse(JSON.stringify(claims.reduced_rate_proofs)), [{ purpose: 'Sozialpass', valid_until: '2027-06-30' }]);
  const zurueck = V._ausMappingZurueck('socialInsurance', V.formatZuordnung('vc-sozialversicherung'), claims);
  const je = Object.fromEntries(zurueck.map((e) => [e.feldId, JSON.parse(JSON.stringify(e.wert))]));
  assert.deepEqual(je.reducedRateProofs, [{ reductionPurpose: 'Sozialpass', reductionValidUntil: '2027-06-30' }]);
  assert.equal(V.sdJwtVcSozialversicherung({ sensibel: false }).claims.reduced_rate_proofs, undefined, 'ohne Freigabe nicht');
});

test('[SV-VC·Listen] ohne Freigabe der sensiblen Angaben geht keine Liste hinaus', async () => {
  const V = await listenDepot();
  const { claims } = V.sdJwtVcSozialversicherung({ sensibel: false });
  for (const z of ['pension_insurance_numbers', 'care_insurance_numbers', 'severe_disability_cards']) assert.equal(claims[z], undefined, z);
});

test('[SV-VC·Listen] eine Zeile nur mit dem Land entfällt, die Sd-Liste nennt nur Enthaltenes', async () => {
  const { V } = await frisch();
  V.listenEintragHinzufuegen('socialInsurance', 'pensionInsuranceNumbers', { system: 'DE' });
  const vc = V.sdJwtVcSozialversicherung({ sensibel: true });
  assert.equal(vc.claims.pension_insurance_numbers, undefined);
  assert.equal(vc._sd_felder.indexOf('pension_insurance_numbers'), -1);
});

test('[SV-VC·Listen·Rot-Beweis] ein fremder Schlüssel in einer eingelesenen Zeile kommt nicht ins Depot', () => {
  const { V } = ladeKern();
  const fremd = JSON.parse('{"pension_insurance_numbers":[{"system":"DE","number":"1","__proto__":{"x":1},"anders":"y"},"kein Objekt"]}');
  const [e] = V._ausMappingZurueck('socialInsurance', V.formatZuordnung('vc-sozialversicherung'), fremd);
  assert.deepEqual(JSON.parse(JSON.stringify(e.wert)), [{ system: 'DE', pensionInsuranceNumber: '1' }]);
});

test('[SV-VC·Hinweis] der Datensatz behauptet nicht, unsigniert zu sein', () => {
  const { V } = ladeKern();
  assert.doesNotMatch(V.sdJwtVcSozialversicherung({ sensibel: true })._hinweis, /nicht signiert/);
});

test('[SV-VC·Hinweis] der _hinweis erreicht die kompakte Datei nicht, die signierte Nutzlast trägt nur die festen Schlüssel', async () => {
  // Eigenes Depot mit den drei Listen statt des Referenzdepots: das bleibt im öffentlichen Zuschnitt verborgen.
  const V = await listenDepot();
  const text = await V.formatExportInhalt(V.EXPORT_FORMAT_BY_ID['sd-jwt-vc-sozialversicherung'], { sensibel: true });
  const teile = String(text).split('~');
  const [kopf, nutzlast, signatur] = teile[0].split('.');
  assert.ok(kopf && nutzlast && signatur, 'kompakte, signierte Form');
  const n = JSON.parse(Buffer.from(nutzlast, 'base64url').toString('utf8'));
  assert.deepEqual(Object.keys(n).sort(), ['_sd', '_sd_alg', 'cnf', 'iat', 'iss', 'vct']);
  const offen = teile.slice(1).filter(Boolean).map((d) => JSON.parse(Buffer.from(d, 'base64url').toString('utf8'))[1]);
  assert.ok(offen.length > 0, 'die Datei trägt Offenlegungen');
  assert.equal(offen.indexOf('_hinweis'), -1);
  assert.doesNotMatch(text, /Selbst zusammengestellter/);
  const roh = V.sdJwtVcSozialversicherung({ sensibel: true });
  assert.ok(roh._hinweis, 'der Baustein trägt den Hinweis, die Serialisierung lässt ihn weg');
});
