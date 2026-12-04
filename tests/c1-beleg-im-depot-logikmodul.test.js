'use strict';
/* ════════════════════════════════════════════════════════════════════════
   C1 — "Der Beleg bleibt im Depot" (Auftrag, 06.09.2026)
   ────────────────────────────────────────────────────────────────────────
   GEMESSEN (Befund `lese-app-liest-statt-prueft-2026-09-06.md`, §6):
   `modulEinlassenGeprueft` verifizierte die Kette und reichte danach nur
   `tv.nutzlast` an `modulEinlassen` weiter — das JWS-Bündel selbst blieb auf
   der Strecke. Ein Empfänger konnte ein eingelassenes `logikModul` mit dem,
   was in der Datei stand, nicht nachprüfen.

   GEBAUT: dasselbe Muster wie `importierteVorlagen` (`_plan.beleg`,
   vivodepot.html — Vorbild, nicht neu erfunden). `beleg` gehört in DIESELBE
   erzwungene Gruppe wie `ungeprueft`/`anbieterIdGeprueft`/`pruefstufe`: ein
   Modul, das selbst ein `beleg`-Feld mitbringt, behauptet einen
   Prüfgegenstand, den niemand geprüft hat — erzwungen auf `null`, nur der
   EINE geprüfte Zweig in `modulEinlassen` darf ihn setzen, und nur mit dem
   Bündel DIESES Einlasses.

   Reine Kern-Prüfung, kein Schlüsselmaterial (Wegwerf-Sentinel-Anker,
   Wegwerf-Anbieter-Schlüssel — dasselbe Muster wie
   tests/modul-einlassen-geprueft.test.js).
   ════════════════════════════════════════════════════════════════════════ */
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern, webcrypto } = require('./load-kern.js');

const SENTINEL_PRIVATE_JWK = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  key_ops: ['sign'], ext: true,
});
const SENTINEL_PUBLIC_JWK = Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: SENTINEL_PRIVATE_JWK.x });
const JETZT = '2026-08-23T12:00:00Z';
/* Einlass nur signiert (29.11.2026): das Bündel trägt den Vermerk der Proben-Signierstelle, deren Zertifikat derselbe Wegwerf-Anker
   zeichnet (tests/helfer/modul-signiert-einlassen.js). */
const { vermerkAnhaengen, SIGNIERSTELLE_OPTS } = require('./helfer/modul-signiert-einlassen');
async function mitVermerk(V, bundleText) {
  const b = JSON.parse(bundleText);
  await vermerkAnhaengen(V, b, SENTINEL_PRIVATE_JWK);
  return JSON.stringify(b);
}

async function wegwerfKeypair() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pubJwk: await webcrypto.subtle.exportKey('jwk', kp.publicKey), privJwk: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}

function anbieterCertRohling(anbieterId, publicKeyJwk) {
  return {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2027-01-01T00:00:00Z',
    credentialSubject: { anbieterId, anbieterTyp: 'institution/test', anbieterName: 'Test-Anbieter', publicKeyJwk },
  };
}

async function signieren(V, payload, privJwk) {
  const key = await V._jwsImportSignKey(privJwk);
  return V._signJWS(payload, key, {});
}

function logikModulFixture(ueberschreibung) {
  return Object.assign({
    modulTyp: 'logikModul',
    id: 'test-logik-modul',
    titel: 'Test-Logik-Modul',
    sektor: 'advanceCare',
    herkunft: 'test-anbieter',
    datenSchema: { x: { typ: 'feld', sektor: 'identity', feld: 'maritalStatus' } },
    abschnitte: [{ titel: 'Abschnitt', bloecke: [
      { typ: 'frageAntwortOderLuecke', feldId: 'x', frage: 'Frage?', luecke: '— nicht erfasst —' },
    ] }],
    dokAusgabe: { h1: 'Test-Dokument', unterschrift: false, unterschriftErsatzHinweis: 'Ersatzhinweis.' },
  }, ueberschreibung || {});
}

test('[C1] ein signiertes logikModul trägt seinen Beleg mit ins Depot', async () => {
  const { V } = ladeKern();
  const anbieter = await wegwerfKeypair();
  const providerCredentialJws = await signieren(V, anbieterCertRohling('institution/test-anbieter', anbieter.pubJwk), SENTINEL_PRIVATE_JWK);
  const modulSignaturJws = await signieren(V, logikModulFixture(), anbieter.privJwk);
  const bundle = JSON.stringify({ providerCredentialJws, modulSignaturJws });

  const d = V.leeresDepot();
  const r = await V.modulEinlassenGeprueft(await mitVermerk(V, bundle), d, Object.assign({ ankerJwk: SENTINEL_PUBLIC_JWK, jetzt: JETZT }, SIGNIERSTELLE_OPTS));

  assert.equal(r.angenommen, true, 'signiertes logikModul wird angenommen: ' + r.grund);
  const eintrag = d.logikModule[0];
  assert.ok(eintrag.beleg, 'der Beleg reist mit — nicht mehr nur die Nutzlast');
  assert.equal(eintrag.beleg.providerCredentialJws, providerCredentialJws, 'genau DAS Zertifikat dieses Einlasses');
  assert.equal(eintrag.beleg.modulSignaturJws, modulSignaturJws, 'genau DIE Modul-Signatur dieses Einlasses');
  assert.ok(Object.isFrozen(eintrag.beleg), 'eingefroren wie _plan.beleg bei importierteVorlagen — kein nachträgliches Verändern');
});

/* Seit 29.11.2026 (Einlass nur geprüft) weist der Knopf ein unsigniertes Modul ab; die drei Fälle unten messen das und, mit
   simulierter geprüfter Herkunft ohne Beleg (drittes Argument), dass eine Selbstauskunft `beleg` trotzdem nicht überlebt. */
const OHNE_BELEG = 'probe/c1-beleg';
test('[C1·Rot-Beweis b] eine Selbstauskunft `beleg` im Modul-Inhalt überlebt den Einlass nicht', () => {
  const { V } = ladeKern();
  const d = V.leeresDepot();
  const roh = JSON.stringify(logikModulFixture({
    beleg: { providerCredentialJws: 'erfunden', modulSignaturJws: 'erfunden' },
  }));
  assert.equal(V.modulEinlassen(roh, d).grund, 'nur-signiert-erlaubt', 'unsigniert: abgewiesen');
  assert.equal((d.logikModule || []).length, 0);
  const r = V.modulEinlassen(roh, d, OHNE_BELEG);

  assert.equal(r.angenommen, true, 'das Modul wird angenommen — nur die Behauptung fällt');
  assert.equal(d.logikModule[0].beleg, null,
    'ein selbst behaupteter Beleg überlebt nicht — dieselbe erzwungene Gruppe wie anbieterIdGeprueft/pruefstufe');
  assert.equal(V.modulBelegGeprueft(d.logikModule[0]), null, 'ohne echten Beleg gilt nichts als nachgeprüft');
});

test('[C1·Rot-Beweis b] `beleg` erscheint auch dann NICHT, wenn das Modul zusätzlich `ungeprueft: false` behauptet', async () => {
  const { V } = ladeKern();
  const d = V.leeresDepot();
  const roh = JSON.stringify(logikModulFixture({
    ungeprueft: false,
    beleg: { providerCredentialJws: 'erfunden', modulSignaturJws: 'erfunden' },
  }));
  assert.equal(V.modulEinlassen(roh, d).grund, 'nur-signiert-erlaubt', 'unsigniert: abgewiesen, auch mit `ungeprueft: false`');
  V.modulEinlassen(roh, d, OHNE_BELEG);

  assert.equal(d.logikModule[0].beleg, null);
  assert.equal(V.modulBelegGeprueft(d.logikModule[0]), null, '`ungeprueft: false` OHNE echten Beleg macht nichts nachgeprüft');
});

test('[C1] ein Modul ohne jede Beleg-Angabe wird unsigniert abgewiesen; mit geprüfter Herkunft ohne Beleg trägt es keinen', () => {
  const { V } = ladeKern();
  const d = V.leeresDepot();
  assert.equal(V.modulEinlassen(JSON.stringify(logikModulFixture()), d).grund, 'nur-signiert-erlaubt');
  const r = V.modulEinlassen(JSON.stringify(logikModulFixture()), d, OHNE_BELEG);

  assert.equal(r.angenommen, true, r.grund || '');
  assert.equal(d.logikModule[0].beleg, null);
  assert.equal(V.modulBelegGeprueft(d.logikModule[0]), null);
});

test('[C1] `beleg` ist Teil der Allowlist — kein "unbekannter Schlüssel" bei einem echten Einlass', async () => {
  const { V } = ladeKern();
  const anbieter = await wegwerfKeypair();
  const providerCredentialJws = await signieren(V, anbieterCertRohling('institution/test-anbieter', anbieter.pubJwk), SENTINEL_PRIVATE_JWK);
  const modulSignaturJws = await signieren(V, logikModulFixture(), anbieter.privJwk);
  const bundle = JSON.stringify({ providerCredentialJws, modulSignaturJws });

  const d = V.leeresDepot();
  const r = await V.modulEinlassenGeprueft(await mitVermerk(V, bundle), d, Object.assign({ ankerJwk: SENTINEL_PUBLIC_JWK, jetzt: JETZT }, SIGNIERSTELLE_OPTS));

  assert.equal(r.angenommen, true);
  assert.deepEqual(r.verworfene, [], 'kein verworfener Schlüssel — beleg ist in LOGIK_MODUL_SCHLUESSEL erwartet');
});
