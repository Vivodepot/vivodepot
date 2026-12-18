'use strict';
/* Proben-Hilfe: die Signierstelle unter v3 (U2-ADR-486, A3, Nachtrag S vom 12.12.2026), als Attrappe in diesem Prozess.
   - ein Proben-Anker-Paar (Ed25519 + ML-DSA-65) mit paarPflicht, über `opts.ankerSatz` an den Kern; der Produktiv-Anker-Satz kennt es nicht;
   - die Schlüssel der Signierstelle: P-256 (wie die Secure Enclave) und ML-DSA-65;
   - Anker und Signierstelle entstehen aus festen, öffentlichen Proben-Seeds: jeder Prozess hat dieselben Schlüssel, so prüft ein
     Unterprozess oder ein späterer Lauf, was ein anderer gebaut hat (wie früher der feste Sentinel-Anker). Kein Produktiv-Anker-Satz
     kennt sie;
   - ihr Zertifikat: VC 2.0, `credentialSubject` in der Form der W3C Controlled Identifiers 1.0, doppelt signiert unter dem Paar;
   - der Vermerk: JWS JSON General Serialization (RFC 7515 §7.2.1) mit genau zwei Signaturen, ES256 und ML-DSA-65.
   Nur node:crypto (OpenSSL), unabhängig vom Prüfcode der Träger. Nur für tests/ und die Werkzeuge, die Proben-Bündel bauen. */
const crypto = require('node:crypto');

const ANKER_ED = 'probe-anker-v3-ed25519';
const ANKER_PQ = 'probe-anker-v3-ml-dsa-65';
const b64u = (x) => (Buffer.isBuffer(x) ? x : Buffer.from(typeof x === 'string' ? x : JSON.stringify(x))).toString('base64url');
const sha = (s) => crypto.createHash('sha256').update(s).digest('base64url');

/* Feste Proben-Seeds (SHA-256 eines Namens): Ed25519 und ML-DSA-65 als PKCS#8 nur mit Seed (RFC 8410, FIPS 204 mit
   draft-ietf-lamps-dilithium-certificates), P-256 über den Skalar. */
const probenSeed = (name) => crypto.createHash('sha256').update('vivodepot-proben-seed:' + name).digest();
const ausPkcs8 = (kopf, seed) => {
  const privateKey = crypto.createPrivateKey({ key: Buffer.concat([Buffer.from(kopf, 'hex'), seed]), format: 'der', type: 'pkcs8' });
  return { privateKey, publicKey: crypto.createPublicKey(privateKey) };
};
const edAusSeed = (name) => ausPkcs8('302e020100300506032b657004220420', probenSeed(name));
const pqAusSeed = (name) => ausPkcs8('3034020100300b06096086480165030403120422802' + '0', probenSeed(name));
function ecAusSeed(name) {
  const d = probenSeed(name);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(d);
  const q = ecdh.getPublicKey();
  const privateKey = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: d.toString('base64url'),
    x: q.subarray(1, 33).toString('base64url'), y: q.subarray(33).toString('base64url') } });
  return { privateKey, publicKey: crypto.createPublicKey(privateKey) };
}
const ankerEd = edAusSeed(ANKER_ED);
const ankerPq = pqAusSeed(ANKER_PQ);
const edJwk = (k) => { const j = k.publicKey.export({ format: 'jwk' }); return { kty: 'OKP', crv: 'Ed25519', x: j.x }; };
const ecJwk = (k) => { const j = k.publicKey.export({ format: 'jwk' }); return { kty: 'EC', crv: 'P-256', x: j.x, y: j.y, alg: 'ES256' }; };
const pqJwk = (k) => { const j = k.publicKey.export({ format: 'jwk' }); return { kty: 'AKP', alg: 'ML-DSA-65', pub: j.pub }; };

/* Der Anker-Satz der Proben: nur das v3-Paar. Gültig ab 01.01.2026, damit jeder feste Zeitpunkt der Proben darin liegt. */
const ANKER_SATZ = Object.freeze([
  Object.freeze({ kid: ANKER_ED, alg: 'Ed25519', jwk: Object.freeze({ ...edJwk(ankerEd), alg: 'Ed25519' }), gueltigAb: '2026-01-01',
    gueltigBis: null, nurPruefenBis: null, paar: ANKER_PQ, paarPflicht: true }),
  Object.freeze({ kid: ANKER_PQ, alg: 'ML-DSA-65', jwk: Object.freeze(pqJwk(ankerPq)), gueltigAb: '2026-01-01',
    gueltigBis: null, nurPruefenBis: null, paar: ANKER_ED, paarPflicht: true }),
]);

/* Thumbprint: RFC 7638 (EC: crv, kty, x, y), RFC 9964 §6 (AKP: alg, kty, pub). */
const thumbprint = (j) => (j.kty === 'AKP' ? sha(JSON.stringify({ alg: j.alg, kty: j.kty, pub: j.pub }))
  : j.kty === 'EC' ? sha(JSON.stringify({ crv: j.crv, kty: j.kty, x: j.x, y: j.y })) : sha(JSON.stringify({ crv: j.crv, kty: j.kty, x: j.x })));

function schluesselpaar() {
  const ec = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pq = crypto.generateKeyPairSync('ml-dsa-65');
  return { ec, pq, ecJwk: ecJwk(ec), pqJwk: pqJwk(pq) };
}
let _stelle = null;
/* Die Schlüssel der Proben-Signierstelle, aus festen Seeds: in jedem Prozess dieselben. */
function stelle() {
  if (!_stelle) {
    const ec = ecAusSeed('probe-signierstelle-v3-p256'), pq = pqAusSeed('probe-signierstelle-v3-ml-dsa-65');
    _stelle = { ec, pq, ecJwk: ecJwk(ec), pqJwk: pqJwk(pq) };
  }
  return _stelle;
}

function cidSubjekt(kennung, art, s, zusatz) {
  const vm = (j) => ({ id: kennung + '#' + thumbprint(j), type: 'JsonWebKey', controller: kennung, publicKeyJwk: j });
  return Object.assign({
    id: kennung, anbieterId: kennung, anbieterTyp: art, anbieterName: 'Signierstelle (Probe)',
    verificationMethod: [vm(s.ecJwk), vm(s.pqJwk)], assertionMethod: [kennung + '#' + thumbprint(s.ecJwk), kennung + '#' + thumbprint(s.pqJwk)],
  }, zusatz || {});
}
function signatur(kopf, nutzlast, privat, es256) {
  const geschuetzt = b64u(kopf);
  const eingabe = Buffer.from(geschuetzt + '.' + nutzlast);
  const s = es256 ? crypto.sign('sha256', eingabe, { key: privat, dsaEncoding: 'ieee-p1363' }) : crypto.sign(null, eingabe, privat);
  return { protected: geschuetzt, signature: s.toString('base64url') };
}
/* Das Zertifikat der Signierstelle, doppelt unter dem Proben-Paar. wahl: kennung, art, bis, schluessel (ein anderes Paar),
   fremderAnker (ein anderes Ed25519/ML-DSA-65-Paar zeichnet unter denselben kid: steht also nicht unter dem Anker). */
function zertifikat(wahl) {
  const w = wahl || {};
  const s = w.schluessel || stelle();
  const ed = w.fremderAnker ? crypto.generateKeyPairSync('ed25519') : ankerEd;
  const pq = w.fremderAnker ? crypto.generateKeyPairSync('ml-dsa-65') : ankerPq;
  const vc = {
    '@context': ['https://www.w3.org/ns/credentials/v2', 'https://www.w3.org/ns/cid/v1'],
    type: ['VerifiableCredential', 'VivodepotProviderCredential'], issuer: 'did:web:vivodepot.de',
    validFrom: '2026-01-01T00:00:00Z', validUntil: w.bis || '2099-01-01T00:00:00Z',
    credentialSubject: cidSubjekt(w.kennung || 'vivodepot-signierstelle', w.art || 'vivodepot/signierstelle', s),
  };
  const n = b64u(vc);
  return JSON.stringify({ payload: n, signatures: [
    signatur({ alg: 'Ed25519', typ: 'vc+jwt', kid: ANKER_ED }, n, ed.privateKey),
    signatur({ alg: 'ML-DSA-65', typ: 'vc+jwt', kid: ANKER_PQ }, n, pq.privateKey)] });
}
/* Der Vermerk über `bytes` (die acht Zeilen) als JWS JSON mit zwei Signaturen. wahl: kennung, schluessel, verdorben (ein Byte der
   ES256-Signatur). */
function vermerkJws(bytes, wahl) {
  const w = wahl || {};
  const s = w.schluessel || stelle();
  const kennung = w.kennung || 'vivodepot-signierstelle';
  // nutzlastAendern: die base64url-Nutzlast VOR dem Zeichnen ändern, damit beide Signaturen über genau diesen Text gelten und allein
  // die Formprüfung greift.
  const n = w.nutzlastAendern ? w.nutzlastAendern(b64u(Buffer.from(bytes))) : b64u(Buffer.from(bytes));
  const kl = signatur({ alg: 'ES256', kid: kennung + '#' + thumbprint(s.ecJwk) }, n, s.ec.privateKey, true);
  const pq = signatur({ alg: 'ML-DSA-65', kid: kennung + '#' + thumbprint(s.pqJwk) }, n, s.pq.privateKey);
  if (w.verdorben) { const b = Buffer.from(kl.signature, 'base64url'); b[10] ^= 1; kl.signature = b.toString('base64url'); }
  return JSON.stringify({ payload: n, signatures: [kl, pq] });
}
/* Die acht Zeilen aus einem Vermerk lesen (für Proben, die eine Zeile prüfen). */
function vermerkZeilen(jws) { return Buffer.from(JSON.parse(jws).payload, 'base64url').toString('utf8').split('\n'); }

module.exports = { ANKER_SATZ, ANKER_ED, ANKER_PQ, stelle, schluesselpaar, thumbprint, cidSubjekt, zertifikat, vermerkJws, vermerkZeilen };
