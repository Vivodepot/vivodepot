'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Signierstelle unter v3: zwei Schlüssel, doppelt signierter Vermerk, geschlossene Schlüsselliste (U2-ADR-486, A3, Nachtrag
   12.12.2026 zu U2-ADR-498/499)
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Die Signierstelle steht direkt unter dem Anker und signiert den Prüfvermerk selbst. Unter v3 gilt für sie:
     S1  Ihr Zertifikat ist doppelt signiert unter dem Anker-Paar und trägt in `credentialSubject` die Form der W3C Controlled
         Identifiers 1.0: `id`, `verificationMethod` mit zwei `JsonWebKey` (P-256 und ML-DSA-65), `assertionMethod` mit beiden.
     S2  Der Vermerk ist ein JWS in JSON General Serialization (RFC 7515 §7.2.1) mit genau zwei Signaturen, `ES256` und
         `ML-DSA-65`, je unter einem `kid` aus `assertionMethod`. Beide müssen gelten; die alte Form (eine rohe Signatur) gilt nicht.
     S3  Die geschlossene Liste der Schlüssel in `assertionMethod`: {OKP/Ed25519, EC/P-256 mit ES256, AKP/ML-DSA-65}, genau ein
         klassischer, in der eigenen Kette immer dazu ML-DSA-65; kein privates Feld, `kid` = Thumbprint (RFC 7638, RFC 9964 §6).
   Je Fall in Kern, Lese-App und Studio. Wegwerf-Schlüssel je Lauf mit node:crypto (OpenSSL), unabhängig vom Prüfcode der Träger;
   die Thumbprints rechnet die Probe selbst.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');
const { ladeGenerator } = require('./load-generator.js');
// Die acht Zeilen aus dem öffentlichen Proben-Helfer (byte-gleich zum Werkzeug der Signierstelle, gehalten in dessen Probe).
const H = require('./helfer/modul-signiert-einlassen.js');

const V2 = 'vivodepot-trust-authority-v2-22082026';
const ED = 'probe-anker-v3-ed25519';
const PQ = 'probe-anker-v3-ml-dsa-65';
const JETZT = '2026-12-12T12:00:00Z';
const STELLE = 'vivodepot-signierstelle';
const ART = 'vivodepot/signierstelle';
const b64u = (x) => (Buffer.isBuffer(x) ? x : Buffer.from(typeof x === 'string' ? x : JSON.stringify(x))).toString('base64url');
const kipp = (s) => { const b = Buffer.from(s, 'base64url'); b[7] ^= 1; return b.toString('base64url'); };
const sha = (s) => crypto.createHash('sha256').update(s).digest('base64url');

const ankerAlt = crypto.generateKeyPairSync('ed25519');
const ankerEd = crypto.generateKeyPairSync('ed25519');
const ankerPq = crypto.generateKeyPairSync('ml-dsa-65');
const stelleEc = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const stellePq = crypto.generateKeyPairSync('ml-dsa-65');
const stelleEd = crypto.generateKeyPairSync('ed25519');
const fremdPq = crypto.generateKeyPairSync('ml-dsa-65');
const p384 = crypto.generateKeyPairSync('ec', { namedCurve: 'P-384' });

const edJwk = (k) => { const j = k.publicKey.export({ format: 'jwk' }); return { kty: 'OKP', crv: 'Ed25519', x: j.x }; };
const ecJwk = (k) => { const j = k.publicKey.export({ format: 'jwk' }); return { kty: 'EC', crv: j.crv, x: j.x, y: j.y }; };
const pqJwk = (k) => { const j = k.publicKey.export({ format: 'jwk' }); return { kty: 'AKP', alg: 'ML-DSA-65', pub: j.pub }; };
/* Thumbprints: RFC 7638 (EC: crv, kty, x, y; OKP: crv, kty, x), RFC 9964 §6 (AKP: alg, kty, pub), lexikografisch, ohne Leerzeichen. */
const tp = (j) => j.kty === 'EC' ? sha(JSON.stringify({ crv: j.crv, kty: j.kty, x: j.x, y: j.y }))
  : j.kty === 'OKP' ? sha(JSON.stringify({ crv: j.crv, kty: j.kty, x: j.x }))
    : sha(JSON.stringify({ alg: j.alg, kty: j.kty, pub: j.pub }));

const EC = { ...ecJwk(stelleEc), alg: 'ES256' };
const PQJ = pqJwk(stellePq);
const EDJ = { ...edJwk(stelleEd), alg: 'Ed25519' };
const vmId = (j) => STELLE + '#' + tp(j);
const vm = (j, zusatz) => Object.assign({ id: vmId(j), type: 'JsonWebKey', controller: STELLE, publicKeyJwk: j }, zusatz || {});

function satz() {
  return Object.freeze([
    Object.freeze({ kid: V2, alg: 'EdDSA', jwk: { ...edJwk(ankerAlt), alg: 'EdDSA' }, gueltigAb: '2026-08-23', gueltigBis: null, nurPruefenBis: null }),
    Object.freeze({ kid: ED, alg: 'Ed25519', jwk: { ...edJwk(ankerEd), alg: 'Ed25519' }, gueltigAb: '2026-12-01', gueltigBis: null,
      nurPruefenBis: null, paar: PQ, paarPflicht: true }),
    Object.freeze({ kid: PQ, alg: 'ML-DSA-65', jwk: pqJwk(ankerPq), gueltigAb: '2026-12-01', gueltigBis: null,
      nurPruefenBis: null, paar: ED, paarPflicht: true }),
  ]);
}
function subjekt(zusatz) {
  return Object.assign({
    id: STELLE, anbieterId: STELLE, anbieterTyp: ART, anbieterName: 'Vivodepot Signierstelle',
    verificationMethod: [vm(EC), vm(PQJ)], assertionMethod: [vmId(EC), vmId(PQJ)],
  }, zusatz || {});
}
const anderesEc = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const vc = (cs) => ({
  '@context': ['https://www.w3.org/ns/credentials/v2', 'https://www.w3.org/ns/cid/v1'],
  type: ['VerifiableCredential', 'VivodepotProviderCredential'], issuer: 'did:web:vivodepot.de',
  validFrom: '2026-12-01T00:00:00Z', validUntil: '2027-12-01T00:00:00Z', credentialSubject: cs || subjekt(),
});
function sig(kopf, nutzlast, privat, verfahren) {
  const geschuetzt = b64u(kopf);
  const eingabe = Buffer.from(geschuetzt + '.' + nutzlast);
  const s = verfahren === 'ES256' ? crypto.sign('sha256', eingabe, { key: privat, dsaEncoding: 'ieee-p1363' }) : crypto.sign(null, eingabe, privat);
  return { protected: geschuetzt, signature: s.toString('base64url') };
}
/* Das Zertifikat der Signierstelle, doppelt unter dem v3-Paar. */
function zertDoppel(cs, bis) {
  const n = b64u(Object.assign(vc(cs), bis ? { validUntil: bis } : {}));
  return JSON.stringify({ payload: n, signatures: [
    sig({ alg: 'Ed25519', typ: 'vc+jwt', kid: ED }, n, ankerEd.privateKey), sig({ alg: 'ML-DSA-65', typ: 'vc+jwt', kid: PQ }, n, ankerPq.privateKey)] });
}
/* Dasselbe Zertifikat einfach unter v2, in Kompaktform. */
function zertV2Einfach(cs) {
  const s = sig({ alg: 'EdDSA', typ: 'vc+jwt', kid: V2 }, b64u(vc(cs)), ankerAlt.privateKey);
  return s.protected + '.' + b64u(vc(cs)) + '.' + s.signature;
}

const herausgeberin = edJwk(crypto.generateKeyPairSync('ed25519'));
const MODUL_SIG = b64u({ alg: 'EdDSA' }) + '.' + b64u({ modul: 'probe' }) + '.' + 'c2lnbmF0dXI';
function vermerkBytes() {
  return H.vermerkZeilen({ signierstelle: STELLE, herausgeberin: 'institution/probe', schluesselFingerabdruck: tp(herausgeberin),
    inhaltAbdruck: H.inhaltAbdruck(MODUL_SIG), regelFassung: '1', kernFassung: 'probe', ausstelltag: '2026-12-12' });
}
/* Der Vermerk als JWS JSON mit zwei Signaturen. `w` verändert genau ein Glied. */
function vermerkJws(w) {
  w = w || {};
  const n = b64u(vermerkBytes());
  const kl = sig(Object.assign({ alg: 'ES256', kid: vmId(EC) }, w.klKopf || {}), n, stelleEc.privateKey, 'ES256');
  const pq = sig(Object.assign({ alg: 'ML-DSA-65', kid: vmId(PQJ) }, w.pqKopf || {}), n, w.pqFremd ? fremdPq.privateKey : stellePq.privateKey);
  if (w.klKippen) kl.signature = kipp(kl.signature);
  if (w.pqKippen) pq.signature = kipp(pq.signature);
  const signaturen = w.signaturen ? w.signaturen(kl, pq) : [kl, pq];
  return JSON.stringify({ payload: n, signatures: signaturen });
}
const certRes = { gueltig: true, nutzlast: { credentialSubject: { anbieterId: 'institution/probe', anbieterTyp: 'institution/test', publicKeyJwk: herausgeberin } } };
function quelle(w) {
  w = w || {};
  const sv = w.sv || { jws: vermerkJws(w), zertifikatJws: w.zert || zertDoppel(w.cs) };
  return { modulSignaturJws: MODUL_SIG, signierstelleVermerk: sv };
}
const opts = () => ({ ankerSatz: satz(), jetzt: JETZT });

const TRAEGER = [['Kern', () => ladeKern().V], ['Lese-App', () => ladeLesen().V], ['Studio', () => ladeGenerator().V]];
for (const [name, laden] of TRAEGER) {
  let V = null;
  const v = () => { if (!V) V = laden(); return V; };
  const pruef = (q) => {
    assert.equal(typeof v()._signierstelleVermerkPruefen, 'function', name + ': _signierstelleVermerkPruefen ist gebunden');
    return v()._signierstelleVermerkPruefen(q, certRes, opts());
  };
  const pruefMit = (q, extra) => v()._signierstelleVermerkPruefen(q, certRes, Object.assign(opts(), extra));
  const cid = (cs, o) => {
    assert.equal(typeof v()._cidSchluesselLesen, 'function', name + ': _cidSchluesselLesen ist gebunden');
    return v()._cidSchluesselLesen(cs, o || { eigeneKette: true });
  };

  test('[Vermerk·' + name + '·Doppel·beide] Zertifikat doppelt unter v3, Vermerk mit ES256 und ML-DSA-65: angenommen', async () => {
    const r = await pruef(quelle());
    assert.equal(r.gueltig, true, r.grund);
    assert.equal(r.signierstelle, STELLE);
    const umgekehrt = await pruef(quelle({ signaturen: (a, b) => [b, a] }));
    assert.equal(umgekehrt.gueltig, true, 'Reihenfolge gleich: ' + umgekehrt.grund);
  });
  test('[Vermerk·' + name + '·Doppel·abgestreift] nur eine der beiden Signaturen: verworfen', async () => {
    for (const nur of [(a) => [a], (a, b) => [b]]) {
      const r = await pruef(quelle({ signaturen: nur }));
      assert.equal(r.gueltig, false);
      assert.equal(r.grund, 'vermerk-paar-pflicht');
    }
    const drei = await pruef(quelle({ signaturen: (a, b) => [a, b, a] }));
    assert.equal(drei.gueltig, false);
    assert.equal(drei.grund, 'vermerk-paar-pflicht');
  });
  test('[Vermerk·' + name + '·Doppel·kid fremd] ein kid, der nicht in assertionMethod steht: verworfen', async () => {
    const r = await pruef(quelle({ pqKopf: { kid: STELLE + '#fremd' } }));
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'vermerk-kid');
    const gleich = await pruef(quelle({ pqKopf: { kid: vmId(EC) } }));
    assert.equal(gleich.gueltig, false, 'zweimal derselbe kid');
  });
  test('[Vermerk·' + name + '·Doppel·Byte] ein geändertes Byte in einer der Signaturen oder ein fremder ML-DSA-Schlüssel: verworfen', async () => {
    for (const w of [{ klKippen: true }, { pqKippen: true }, { pqFremd: true }]) {
      const r = await pruef(quelle(w));
      assert.equal(r.gueltig, false, JSON.stringify(w));
      assert.equal(r.grund, 'vermerk-signatur', JSON.stringify(w));
    }
  });
  test('[Vermerk·' + name + '·Doppel·alg] ein alg im Kopf, der nicht zum Schlüssel passt: verworfen', async () => {
    const r = await pruef(quelle({ klKopf: { alg: 'EdDSA' } }));
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'vermerk-kid');
  });
  test('[Vermerk·' + name + '·Kompakt] die alte Form (Vermerk mit einer rohen Signatur): verworfen', async () => {
    const roh = vermerkBytes();
    const s = crypto.sign('sha256', roh, { key: stelleEc.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    const r = await pruef(quelle({ sv: { vermerk: roh.toString('base64url'), signatur: s, zertifikatJws: zertDoppel() } }));
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'vermerk-form');
  });
  test('[Signierstelle·' + name + '·v2 einfach] Zertifikat der Signierstelle mit nur einer Signatur: verworfen', async () => {
    const r = await pruef(quelle({ zert: zertV2Einfach() }));
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'signierstelle-zertifikat');
  });
  test('[Signierstelle·' + name + '·ohne ML-DSA] Zertifikat der Signierstelle nur mit dem klassischen Schlüssel: verworfen', async () => {
    const r = await pruef(quelle({ cs: subjekt({ verificationMethod: [vm(EC)], assertionMethod: [vmId(EC)] }) }));
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'signierstelle-zertifikat');
  });

  test('[Signierstelle·' + name + '·ankerJwk] ein einzeln eingeschobener Schlüssel trägt das Zertifikat der Signierstelle nicht', async () => {
    const s = sig({ alg: 'EdDSA', typ: 'vc+jwt' }, b64u(vc()), ankerAlt.privateKey);
    const kompakt = s.protected + '.' + b64u(vc()) + '.' + s.signature;
    const r = await pruefMit(quelle({ zert: kompakt }), { ankerJwk: { ...edJwk(ankerAlt), alg: 'EdDSA' } });
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'signierstelle-zertifikat');
  });
  test('[Signierstelle·' + name + '·Widerruf] steht einer der beiden Schlüssel in der Sperrliste, gilt der Vermerk nicht', async () => {
    for (const j of [EC, PQJ]) {
      const r = await pruefMit(quelle(), { widerrufsListe: [tp(j)] });
      assert.equal(r.gueltig, false, j.kty);
      assert.equal(r.grund, 'signierstelle-zertifikat', j.kty);
      assert.equal(r.verlust.widerrufen, true, j.kty);
    }
    const fremd = await pruefMit(quelle(), { widerrufsListe: [tp(ecJwk(anderesEc))] });
    assert.equal(fremd.gueltig, true, 'Gegenprobe: ein anderer Schlüssel in der Liste: ' + fremd.grund);
  });
  test('[Signierstelle·' + name + '·Erneuerung] abgelaufen: ein mitgeliefertes Zertifikat mit denselben Schlüsseln springt ein, mit anderen nicht', async () => {
    const alt = zertDoppel(undefined, '2026-12-05T00:00:00Z');
    const ohne = await pruefMit(quelle({ zert: alt }));
    assert.equal(ohne.gueltig, false);
    assert.equal(ohne.verlust.abgelaufen, true);
    const gleich = await pruefMit(quelle({ zert: alt }), { signierstelleZertifikate: [zertDoppel()] });
    assert.equal(gleich.gueltig, true, gleich.grund);
    const andereSchluessel = subjekt({ verificationMethod: [vm({ ...ecJwk(anderesEc), alg: 'ES256' }), vm(PQJ)],
      assertionMethod: [vmId({ ...ecJwk(anderesEc), alg: 'ES256' }), vmId(PQJ)] });
    const anders = await pruefMit(quelle({ zert: alt }), { signierstelleZertifikate: [zertDoppel(andereSchluessel)] });
    assert.equal(anders.gueltig, false, 'andere Schlüssel springen nicht ein');
    const widerrufen = await pruefMit(quelle({ zert: alt }), { signierstelleZertifikate: [zertDoppel()], widerrufsListe: [tp(PQJ)] });
    assert.equal(widerrufen.gueltig, false, 'ein Widerruf schlägt die Erneuerung');
  });

  test('[B2·' + name + '·P-256] P-256 mit ES256 und ML-DSA-65 angenommen, Ed25519 mit ML-DSA-65 ebenso', async () => {
    const a = await cid(subjekt());
    assert.equal(a.ok, true, a.grund);
    assert.equal(a.klassisch.id, vmId(EC));
    assert.equal(a.pq.id, vmId(PQJ));
    const b = await cid(subjekt({ verificationMethod: [vm(EDJ), vm(PQJ)], assertionMethod: [vmId(EDJ), vmId(PQJ)] }));
    assert.equal(b.ok, true, b.grund);
    const fremd = await cid(subjekt({ verificationMethod: [vm(EC)], assertionMethod: [vmId(EC)] }), { eigeneKette: false });
    assert.equal(fremd.ok, true, 'eine fremde Stelle ohne ML-DSA bleibt anschließbar: ' + fremd.grund);
    assert.equal(fremd.pq, null);
  });
  test('[B2·' + name + '·abgelehnt] privates Feld, zwei klassische, P-384, Multikey, falscher kid, ohne ML-DSA in der eigenen Kette', async () => {
    const privat = { ...EC, d: stelleEc.privateKey.export({ format: 'jwk' }).d };
    const P384 = { ...ecJwk(p384), alg: 'ES384' };
    const faelle = [
      ['P-256 mit d', subjekt({ verificationMethod: [vm(privat), vm(PQJ)], assertionMethod: [vmId(EC), vmId(PQJ)] }), 'cid-privat'],
      ['ML-DSA mit priv', subjekt({ verificationMethod: [vm(EC), vm({ ...PQJ, priv: 'eA' })], assertionMethod: [vmId(EC), vmId(PQJ)] }), 'cid-privat'],
      ['zwei klassisch', subjekt({ verificationMethod: [vm(EC), vm(EDJ), vm(PQJ)], assertionMethod: [vmId(EC), vmId(EDJ), vmId(PQJ)] }), 'cid-klassisch-anzahl'],
      ['P-384', subjekt({ verificationMethod: [vm(P384), vm(PQJ)], assertionMethod: [vmId(P384), vmId(PQJ)] }), 'cid-schluessel'],
      ['P-256 ohne ES256', subjekt({ verificationMethod: [vm({ ...EC, alg: 'ES384' }), vm(PQJ)], assertionMethod: [vmId(EC), vmId(PQJ)] }), 'cid-schluessel'],
      ['Multikey', subjekt({ verificationMethod: [vm(EC, { type: 'Multikey' }), vm(PQJ)] }), 'cid-typ'],
      ['kid falsch', subjekt({ verificationMethod: [vm(EC, { id: STELLE + '#falsch' }), vm(PQJ)], assertionMethod: [STELLE + '#falsch', vmId(PQJ)] }), 'cid-kid'],
      ['controller fremd', subjekt({ verificationMethod: [vm(EC, { controller: 'andere-stelle' }), vm(PQJ)] }), 'cid-form'],
      ['ohne ML-DSA', subjekt({ verificationMethod: [vm(EC)], assertionMethod: [vmId(EC)] }), 'cid-pq-fehlt'],
      ['zwei ML-DSA', subjekt({ verificationMethod: [vm(EC), vm(PQJ), vm(pqJwk(fremdPq))], assertionMethod: [vmId(EC), vmId(PQJ), vmId(pqJwk(fremdPq))] }), 'cid-pq-anzahl'],
      ['assertionMethod ohne Eintrag', subjekt({ assertionMethod: [vmId(EC), STELLE + '#gibt-es-nicht'] }), 'cid-form'],
    ];
    for (const [fall, cs, grund] of faelle) {
      const r = await cid(cs);
      assert.equal(r.ok, false, fall);
      assert.equal(r.grund, grund, fall);
    }
  });
}

/* ── Feste Proben-Seeds gelten in keinem Träger (12.12.2026) ───────────────────────────────────────────────────────────────
   Die Proben-Hilfe (tests/helfer/signierstelle-v3.js) leitet Anker-Paar und Signierstelle aus festen, öffentlichen Seeds ab, damit
   ein Unterprozess prüft, was ein anderer gebaut hat. Wer die Seeds kennt, kann damit zeichnen. Darum gilt: Der eingebaute Anker-Satz
   kennt keinen dieser Schlüssel, und ein damit gebautes Bündel ist ohne Test-opts nicht vertraut. Positivkontrolle jeweils mit
   `ankerSatz` aus der Proben-Hilfe. */
const SV3 = require('./helfer/signierstelle-v3.js');
const fs = require('node:fs');
const path = require('node:path');

test('[Seed-Anker·Text] Kern und Lese-App enthalten keinen öffentlichen Schlüssel aus den Proben-Seeds', () => {
  const s = SV3.stelle();
  const werte = [...SV3.ANKER_SATZ.map((e) => e.jwk.x || e.jwk.pub), s.ecJwk.x, s.ecJwk.y, s.pqJwk.pub];
  for (const datei of ['vivodepot.html', 'vivodepot-lesen.html']) {
    const t = fs.readFileSync(path.join(__dirname, '..', datei), 'utf8');
    for (const w of werte) assert.equal(t.includes(w), false, datei + ' nennt einen Proben-Schlüssel: ' + w.slice(0, 12));
    for (const kid of [SV3.ANKER_ED, SV3.ANKER_PQ]) assert.equal(t.includes(kid), false, datei + ' nennt den Proben-kid ' + kid);
  }
});

for (const [name, laden] of TRAEGER) {
  test('[Seed-Anker·' + name + '] das Zertifikat der Proben-Signierstelle gilt unter dem eingebauten Anker-Satz nicht', async () => {
    const V = laden();
    const zert = SV3.zertifikat({ kennung: 'vivodepot-signierstelle' });
    const ohne = await V.verifiziereProviderCredential(zert, { jetzt: JETZT });
    assert.notEqual(ohne && ohne.gueltig, true, name + ': eingebauter Anker-Satz nimmt das Seed-Zertifikat an');
    const mit = await V.verifiziereProviderCredential(zert, { jetzt: JETZT, ankerSatz: SV3.ANKER_SATZ });
    assert.equal(mit && mit.gueltig, true, name + ': Positivkontrolle mit dem Proben-Anker-Satz');
  });
}

test('[Seed-Anker·Kern·Einlass] ein Bündel der Proben-Signierstelle ist ohne Test-opts nicht vertraut', async () => {
  const { V } = ladeKern();
  const b = await H.signiertesBuendel(V, { modulTyp: 'blattformat', moduleVersion: 1, herkunft: 'probe', format: 'letter' });
  const ohneOpts = await V.modulEinlassenGeprueft(b.text, V.leeresDepot(), {});
  assert.equal(ohneOpts.angenommen, false, 'ohne Test-opts angenommen');
  const ohneSatz = Object.assign({}, b.opts); delete ohneSatz.ankerSatz;
  const r = await V.modulEinlassenGeprueft(b.text, V.leeresDepot(), ohneSatz);
  assert.equal(r.angenommen, false, 'ohne Proben-Anker-Satz angenommen');
  assert.equal(r.grund, 'signierstelle-zertifikat');
  const kontrolle = await V.modulEinlassenGeprueft(b.text, V.leeresDepot(), b.opts);
  assert.equal(kontrolle.angenommen, true, 'Positivkontrolle: ' + kontrolle.grund);
});
