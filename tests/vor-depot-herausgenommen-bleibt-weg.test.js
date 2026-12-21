'use strict';
/* Herausgenommen bleibt weg, auch auf dem Weg vor dem Depot (19.12.2026, Befund VORDEPOT-RUECKWEG, HOCH, Datenverlust-Klasse).
   Ein Modul, das vor dem Depot angedockt ist (vorDepotKonfigurationAnwenden), schreibt _vorDepotModulInsDepotUebernehmen bei jedem
   depotSerialisieren wieder ins Depot. Nimmt die Person es heraus (erweiterungEntfernen), kam es beim nächsten Speichern still
   zurück, ebenso nach dem nächsten Start. Die Herausnahme gilt erst, wenn sie im Depot steht und dieser Weg sie achtet.
   Rot-Beweis: ohne den Vermerk im Depot bettet der Weg das Modul wieder ein. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { vermerkAnhaengen, SIGNIERSTELLE_OPTS } = require('./helfer/modul-signiert-einlassen.js');

const SENTINEL_PRIVATE_JWK = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  key_ops: ['sign'], ext: true,
});
const SENTINEL_PUBLIC_JWK = Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: SENTINEL_PRIVATE_JWK.x });
const OPTS = Object.freeze(Object.assign({ ankerJwk: SENTINEL_PUBLIC_JWK, jetzt: '2026-12-19T09:00:00Z' }, SIGNIERSTELLE_OPTS));
const PW = 'rueckweg-pw-1!';

const BEREICH_ID = 'probeRueckwegBereich';
const BEREICH_MODUL = {
  modulTyp: 'bereich', sprache: 'de', moduleVersion: 1, herkunft: 'probe-rueckweg', anbieterId: 'probe/rueckweg',
  bereiche: { [BEREICH_ID]: { id: BEREICH_ID, label: 'Rückweg Probe', icon: 'folder', sektionen: [
    { id: 'kopf', felder: [{ id: 'notiz', typ: 'text', label: 'Notiz' }] },
  ] } },
};

async function signiertesBuendel(V, modul) {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pubJwk = await webcrypto.subtle.exportKey('jwk', kp.publicKey);
  const privJwk = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
  const cert = {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2027-12-31T00:00:00Z',
    credentialSubject: { anbieterId: 'institution/rueckweg-probe', anbieterTyp: 'institution/test', anbieterName: 'Test-Anbieter', publicKeyJwk: pubJwk },
  };
  const providerCredentialJws = await V._signJWS(cert, await V._jwsImportSignKey(SENTINEL_PRIVATE_JWK), {});
  const modulSignaturJws = await V._signJWS(modul, await V._jwsImportSignKey(privJwk), {});
  return vermerkAnhaengen(V, { providerCredentialJws, modulSignaturJws }, SENTINEL_PRIVATE_JWK);
}

// Ein Depot, angelegt mit einem vor dem Depot angedockten Bereichsmodul; gibt Kern und Bündel zurück.
async function depotMitVorDepotModul() {
  const { V } = ladeKern();
  const buendel = await signiertesBuendel(V, BEREICH_MODUL);
  await V.vorDepotKonfigurationAnwenden([buendel], null, OPTS);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Rückweg Tester');
  assert.equal(V.getData().bereichsModule.length, 1, 'Vorbedingung: das vor dem Depot angedockte Modul steht im Depot');
  return { V, buendel };
}
const kennungVon = (V) => V.eingelasseneModule().find((m) => m.typ === 'bereich').kennung;

test('[Rückweg·Speichern] ein herausgenommenes Modul bleibt nach zweimaligem Speichern weg', async () => {
  const { V } = await depotMitVorDepotModul();
  assert.equal(V.erweiterungEntfernen('bereich', kennungVon(V), null), 1);
  await V.depotSerialisieren();
  await V.depotSerialisieren();
  assert.equal(V.getData().bereichsModule.length, 0, 'der Weg vor dem Depot darf das herausgenommene Modul nicht wieder einbetten');
});

test('[Rückweg·Neustart] nach dem nächsten Start mit derselben Konfiguration bleibt es weg', async () => {
  const { V, buendel } = await depotMitVorDepotModul();
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  const umschlag = await V.depotSerialisieren();
  const { V: frisch } = ladeKern();
  await frisch.vorDepotKonfigurationAnwenden([buendel], null, OPTS);   // dasselbe Produkt startet wieder mit demselben Modul
  await frisch.depotLaden(umschlag, PW, OPTS);
  await frisch.depotSerialisieren();
  assert.equal((frisch.getData().bereichsModule || []).length, 0, 'die Herausnahme steht im Depot und gilt nach dem Neustart');
});

test('[Rückweg·Andere bleiben] nur das herausgenommene Modul fehlt; ein neues Depot erbt es weiter', async () => {
  const { V } = await depotMitVorDepotModul();
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  await V.depotSerialisieren();
  await V.depotAnlegen('zweites-depot-pw-1!');   // ein anderes Depot: die Herausnahme gilt nur für das erste
  assert.equal(V.getData().bereichsModule.length, 1, 'ein neues Depot erbt das Modul wie bisher');
});

test('[Rückweg·Wieder einlesen] liest die Person das Modul selbst wieder ein, gilt die Herausnahme nicht mehr', async () => {
  const { V, buendel } = await depotMitVorDepotModul();
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  const r = await V.modulEinlassenGeprueft(JSON.stringify(buendel), V.getData(), OPTS);
  assert.equal(r.angenommen, true, r.grund);
  await V.depotSerialisieren();
  assert.equal(V.getData().bereichsModule.length, 1, 'das bewusst wieder eingelesene Modul bleibt');
  const nochmal = V.erweiterungEntfernen('bereich', kennungVon(V), null);
  assert.equal(nochmal, 1);
  await V.depotSerialisieren();
  assert.equal(V.getData().bereichsModule.length, 0, 'ein zweites Herausnehmen wirkt wieder');
});

test('[Rückweg·Rot-Beweis] ohne den Vermerk im Depot bettet der Weg vor dem Depot das Modul wieder ein', async () => {
  const { V } = await depotMitVorDepotModul();
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  V.getData().herausgenommeneModule = [];
  await V.depotSerialisieren();
  assert.equal(V.getData().bereichsModule.length, 1, 'der alte Stand: das Modul kam beim Speichern still zurück');
});

/* DIE KLASSE: jeder Einbettweg vor dem Depot liest den Vermerk. Jede Schleife über Module in _vorDepotModulInsDepotUebernehmen
   (heute textsatz und EINLASS_REGISTER, damit jedes Register) prüft _istHerausgenommen. Ein neuer Einbettweg ohne diese Prüfung
   ist rot. Offen und benannt: die Vorlagen-Zertifikate des Wegs vor dem Depot haben noch keinen Entfernen-Weg; ihr Ausschluss kommt
   mit dem Löschweg für Vorlagen, der diese Zeile streicht. */
const OFFEN_OHNE_ENTFERNEN_WEG = Object.freeze(['_vorDepotVorlagenZertifikatePlan']);
const fs = require('node:fs');
const path = require('node:path');
function einbettSchleifen(kern) {
  const a = kern.indexOf('function _vorDepotModulInsDepotUebernehmen(');
  assert.ok(a > 0, 'Vorbedingung: der Weg vor dem Depot steht im Kern');
  const rumpf = kern.slice(a, kern.indexOf('\nfunction ', a + 10));
  const schleifen = [...rumpf.matchAll(/for \(const (\w+) of ([^)]+)\) \{\n([^\n]*)/g)]
    .filter(([, , quelle]) => !/EINLASS_REGISTER/.test(quelle) && !OFFEN_OHNE_ENTFERNEN_WEG.includes(quelle.trim()));
  return schleifen.map(([, v, quelle, erste]) => ({ quelle: quelle.trim(), geprueft: erste.includes('_istHerausgenommen(') && erste.includes(v + ')') }));
}

test('[Rückweg·Klasse] jede Modul-Schleife des Wegs vor dem Depot prüft _istHerausgenommen', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const s = einbettSchleifen(kern);
  assert.ok(s.length >= 2, 'Vorbedingung: textsatz und Register-Schleife gefunden: ' + JSON.stringify(s));
  assert.deepEqual(s.filter((x) => !x.geprueft), [], 'Einbettweg ohne Prüfung der Herausnahme');
  const a = kern.indexOf('function _vorDepotModulInsDepotUebernehmen(');
  const rumpf = kern.slice(a, kern.indexOf('\nfunction ', a + 10));
  for (const q of OFFEN_OHNE_ENTFERNEN_WEG) assert.ok(rumpf.includes('of ' + q + ')'), 'benannte offene Schleife gibt es nicht mehr, Zeile streichen: ' + q);
});

test('[Rückweg·Klasse·Rot-Beweis] eine Schleife ohne die Prüfung ist rot', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const ohne = kern.replace(/if \(_istHerausgenommen\(ziel, reg\.typ, reg\.kennung\(m\)\)\) continue;/, 'void 0;');
  assert.notEqual(ohne, kern, 'Vorbedingung: Prüfung gefunden');
  assert.ok(einbettSchleifen(ohne).some((x) => !x.geprueft));
});
