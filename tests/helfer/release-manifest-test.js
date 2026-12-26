'use strict';
/* Testhelfer Release-Manifest (19.12.2026, tools/lib/release-manifest.js) — KEIN ECHTES SCHLÜSSELMATERIAL.
   Je Aufruf frisch erzeugt: ein Testanker (Ed25519) und eine eigene Ausgabestelle (P-256, rolle „rezept"), mit der Kennung der echten Kette
   Anker → Ausgabestelle. `testManifest` signiert ein Manifest über die genannten Kerne und Modul-Fingerabdrücke und gibt, was in
   den Platz einer Datei gehört, dazu den Anker für die Prüfung (opts.ankerJwk in Kern, Lese-App und Studio). */
const { ladeIssuer, webcrypto } = require('../load-issuer.js');
const RM = require('../../tools/lib/release-manifest-werkzeug.js');

async function _paar(algo) {
  const kp = await webcrypto.subtle.generateKey(algo, true, ['sign', 'verify']);
  const pub = await webcrypto.subtle.exportKey('jwk', kp.publicKey);
  const priv = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
  return algo.name === 'Ed25519'
    ? { pub: { kty: 'OKP', crv: 'Ed25519', x: pub.x }, priv }
    : { pub: { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y }, priv };
}

/* Anker → Ausgabestelle. Gibt { anker, stelle, zertifikatJws }. */
async function testKette({ bis = '2030-12-01T00:00:00Z', cs = {} } = {}) {
  const V = ladeIssuer().V;
  const anker = await _paar({ name: 'Ed25519' });
  const stelle = await _paar({ name: 'ECDSA', namedCurve: 'P-256' });
  const credentialSubject = { anbieterId: 'vivodepot/ausgabestelle-rezept', anbieterTyp: V.AUSGABESTELLE_ANBIETERTYP, rolle: 'rezept', publicKeyJwk: stelle.pub, ...cs };
  const zertifikatJws = await V._signJWS({ issuer: 'did:web:vivodepot.de', issuanceDate: '2026-08-23T00:00:00Z', expirationDate: bis, credentialSubject },
    await V._jwsImportSignKey(anker.priv), {});
  return { anker, stelle, zertifikatJws };
}

/* Ein Signierer wie der Hardware-Helfer (eine Liste, eine Bestätigung), aber in Software; zählt die Aufrufe. */
function testSignierer(stelle) {
  const V = ladeIssuer().V;
  const s = {
    kennung: 'test-signierer', aufrufe: [],
    oeffentlich: async () => stelle.pub,
    signieren: async ({ eintraege }) => {
      s.aufrufe.push(eintraege.map((e) => e.name));
      const key = await V._jwsImportSignKey(stelle.priv);
      const aus = [];
      for (const e of eintraege) {
        const sig = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(e.eingabe, 'utf8'));
        aus.push(Buffer.from(sig).toString('base64url'));
      }
      return aus;
    },
  };
  return s;
}

/* Ein signiertes Manifest. `kerne` je sha256 (Vorgabe: erfundene), `module` die Fingerabdrücke. */
async function testManifest({ module, kerne = { kern: 'a'.repeat(64), lesen: 'b'.repeat(64), studio: 'c'.repeat(64) },
  standzahl = '9', buildDatum = '2026-12-19', kette = null } = {}) {
  const k = kette || await testKette();
  const nutzlast = RM.manifestNutzlast({ standzahl, kerne, module, buildDatum });
  const eingabe = RM.signierEingabe(nutzlast);
  const [sig] = await testSignierer(k.stelle).signieren({ eintraege: [{ name: 'manifest', eingabe }] });
  return { manifestJws: eingabe + '.' + sig, zertifikatJws: k.zertifikatJws, ankerJwk: k.anker.pub, nutzlast, kette: k };
}

module.exports = { testKette, testSignierer, testManifest };
