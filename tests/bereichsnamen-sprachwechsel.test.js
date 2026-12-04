'use strict';
/* BEREICHSNAMEN-SPRACHWECHSEL (28.11.2026, Befund MITTEL, entschieden: U2-ADR-331). Beobachtet war: nach dem Einlassen eines
   englischen Sprachmoduls blieben die Namen der eingebauten Bereiche deutsch. Gemessen: das Modul war nicht signiert, und die
   Beschriftung eines eingebauten Bereichs setzt nur ein beim Öffnen nachgeprüftes Modul (_eingebauteBereichsBeschriftungVerwerfen,
   Schutz-Wagen S1/S2). Diese Probe hält beide Seiten: mit einem gegen den Test-Anker signierten Modul zeigen Bereichsliste
   (Seitenleiste), Knopfreihe der Mappe und mappeBereichLabel den neuen Namen, beim Öffnen wie beim Wechsel zur Laufzeit; ein
   unsigniertes Modul ersetzt die Namen nicht. Aufbau des signierten Moduls wie tests/depotladen-sprachwechsel-ohne-eigenes-modul.test.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern, webcrypto } = require('./load-kern.js');
// Seit 29.11.2026 (Einlass nur geprüft) gehört der Vermerk der Proben-Signierstelle dazu (tests/helfer/modul-signiert-einlassen.js).
const { vermerkAnhaengen, SIGNIERSTELLE_OPTS } = require('./helfer/modul-signiert-einlassen.js');

const SENTINEL_PRIVATE_JWK = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  key_ops: ['sign'], ext: true,
});
const SENTINEL_PUBLIC_JWK = Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: SENTINEL_PRIVATE_JWK.x });
const OPTS = Object.freeze({ ankerJwk: SENTINEL_PUBLIC_JWK, jetzt: '2026-09-01T09:00:00Z', ...SIGNIERSTELLE_OPTS });
const PW = 'bereichsnamen-sprachwechsel-1!';
const NAMEN = Object.freeze({ 'identity.label': 'Személyazonosság', 'health.label': 'Egészség', 'finance.label': 'Pénzügyek' });

async function wegwerfKeypair() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pubJwk: await webcrypto.subtle.exportKey('jwk', kp.publicKey), privJwk: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}
async function signieren(V, payload, privJwk) { return V._signJWS(payload, await V._jwsImportSignKey(privJwk), {}); }
async function signiertesBuendel(V, modul) {
  const anbieter = await wegwerfKeypair();
  const cert = {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2027-01-01T00:00:00Z',
    credentialSubject: { anbieterId: 'institution/bereichsnamen-probe', anbieterTyp: 'institution/test', anbieterName: 'Test-Anbieter', publicKeyJwk: anbieter.pubJwk },
  };
  return vermerkAnhaengen(V, { providerCredentialJws: await signieren(V, cert, SENTINEL_PRIVATE_JWK), modulSignaturJws: await signieren(V, modul, anbieter.privJwk) }, SENTINEL_PRIVATE_JWK);
}

async function geoeffnetMitModul() {
  const bauer = ladeKern().V;
  await bauer.depotAnlegen(PW);
  bauer.akteurSelbstErklaeren('Bauerin');
  const vorher = Object.fromEntries(bauer.bereicheAlle().map((s) => [s.id, s.label]));
  const modul = { modulTyp: 'textsatz', moduleVersion: 1, sprache: 'hu', herkunft: 'bereichsnamen-probe', texte: { ...NAMEN } };
  const r = await bauer.modulEinlassenGeprueft(JSON.stringify(await signiertesBuendel(bauer, modul)), null, OPTS);
  assert.equal(r.angenommen, true, 'Vorbedingung: Modul angenommen — ' + JSON.stringify(r));
  bauer._moduleEinlassWirken(r);
  const umschlag = await bauer.depotSerialisieren();
  const leser = ladeKern().V;
  await leser.depotLaden(umschlag, PW, OPTS);
  leser.depotModuleWaehlen(leser.nichtGewaehlteDepotModule().map((g) => g.modul));
  assert.equal(leser.textsatzSpracheAktiv(), 'hu', 'Vorbedingung: die aktive Sprache ist die des Moduls');
  return { V: leser, vorher };
}

test('[Bereichsnamen·Sprachwechsel] Bereichsliste, Knopfreihe der Mappe und mappeBereichLabel zeigen den Namen der aktiven Sprache', async () => {
  const { V, vorher } = await geoeffnetMitModul();
  const soll = NAMEN['identity.label'];
  assert.notEqual(vorher.identity, soll, 'Vorbedingung: vorher stand ein anderer Name');
  assert.equal(V.bereicheAlle().find((s) => s.id === 'identity').label, soll, 'Bereichsliste');
  assert.equal(V.mappeBereichLabel('identity'), soll, 'mappeBereichLabel');
  assert.ok(V.mappeBereichKnopfreiheHTML('identity').includes('>' + soll + '<'), 'Knopfreihe der Mappe');
});

test('[Bereichsnamen·Klasse] jeder eingebaute Bereich, dessen Name das Modul trägt, zeigt ihn in der Bereichsliste', async () => {
  const { V } = await geoeffnetMitModul();
  const offen = [];
  for (const [kennung, soll] of Object.entries(NAMEN)) {
    const id = kennung.slice(0, -'.label'.length);
    const s = V.bereicheAlle().find((b) => b.id === id);
    if (s && s.label !== soll) offen.push(id + ': „' + s.label + '“ statt „' + soll + '“');
  }
  assert.deepEqual(offen, []);
});

test('[Bereichsnamen·Laufzeit] Wechsel zur Laufzeit in derselben Sitzung mit einem nachgeprüften Modul', async () => {
  const V = ladeKern().V;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Bauerin');
  V.betreteApp && V.betreteApp();
  const modul = { modulTyp: 'textsatz', moduleVersion: 1, sprache: 'hu', herkunft: 'bereichsnamen-probe', texte: { ...NAMEN } };
  const r = await V.modulEinlassenGeprueft(JSON.stringify(await signiertesBuendel(V, modul)), null, OPTS);
  assert.equal(r.angenommen, true);
  V._moduleEinlassWirken(r);
  V.getData().textsprache = 'hu';
  V._textsatzModuleAusDepotAnmelden(V.getData());
  V.textsatzNeuAnwenden();
  assert.equal(V.mappeBereichLabel('identity'), NAMEN['identity.label']);
  assert.equal(V.bereicheAlle().find((s) => s.id === 'identity').label, NAMEN['identity.label']);
});

test('[Bereichsnamen·Sperre·Gegenprobe] ein unsigniertes Modul ersetzt die Namen der eingebauten Bereiche nicht', async () => {
  const V = ladeKern().V;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Bauerin');
  V.betreteApp && V.betreteApp();
  const vorher = V.bereicheAlle().find((s) => s.id === 'identity').label;
  const modul = { modulTyp: 'textsatz', moduleVersion: 1, sprache: 'hu', herkunft: 'bereichsnamen-probe-unsigniert', texte: { ...NAMEN } };
  // Seit 29.11.2026 (Einlass nur geprüft) weist schon der Einlass ein unsigniertes Modul ab; die Namen bleiben erst recht.
  const r = V.modulEinlassen(JSON.stringify(modul));
  assert.equal(r.angenommen, false, 'ein unsigniertes Modul wurde eingelassen — ' + JSON.stringify(r));
  assert.equal(r.grund, 'nur-signiert-erlaubt');
  /* Ein Depot, das vor dem 29.11.2026 ein unsigniertes Modul aufgenommen hat, trägt es weiter in textsatzModule. Auch dann setzt
     es den Namen eines eingebauten Bereichs nicht; diese Sperre wirkt beim Anmelden und Lesen, nicht im Einlass. */
  const d = V.getData();
  d.textsatzModule = (Array.isArray(d.textsatzModule) ? d.textsatzModule : []).concat([{ ...modul, ungeprueft: true }]);
  d.textsprache = 'hu';
  V._textsatzModuleAusDepotAnmelden(d);
  V.textsatzNeuAnwenden();
  assert.equal(V.textsatzSpracheAktiv(), 'hu', 'Vorbedingung: die Sprache des Moduls ist aktiv');
  assert.equal(V.textLesen('identity.label'), null, 'das unsignierte Modul hat den Namen eines eingebauten Bereichs gesetzt');
  assert.notEqual(V.bereicheAlle().find((s) => s.id === 'identity').label, NAMEN['identity.label']);
  assert.equal(V.bereicheAlle().find((s) => s.id === 'identity').label, vorher);
});
