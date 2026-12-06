#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════
   pqc-hybrid-pruefstand.js — prüft den hybriden KEM MLKEM768-P256 (HPKE-KEM 0x0050) und das HPKE-Gerüst darum
   gegen Testvektoren (U2-ADR-486, Punkt 4 und 6).

   Prüfmittel, kein Bestandteil des Kerns: Weder `vivodepot.html` noch die Lese-App laden dieses Werkzeug oder eine
   Bibliothek daraus. Es erzeugt keinen Umschlag und kein JOSE-`alg`.

   Grundlagen (Fassungen, auf die draft-ietf-hpke-pq-05 verweist):
   - draft-ietf-hpke-pq-05, „Hybrid KEMs“: DeriveKeyPair(ikm) = KEM.DeriveKeyPair(SHAKE256.LabeledDerive(ikm, "DeriveKeyPair", "", 32)),
     suite_id "KEM" || 0x0050.
   - draft-irtf-cfrg-hybrid-kems-12, §5.1 und §5.5 (CG-Rahmen, C2PRI-Kombinierer), Anhang A (deterministisches Einkapseln).
   - draft-irtf-cfrg-concrete-hybrid-kems-03, §3.1.1 (P-256, RandomScalar mit Verwerfen), §3.2.1 (ML-KEM-768), §4.1 (MLKEM768-P256:
     PRG SHAKE256, KDF SHA3-256, Label "MLKEM768-P256").
   - draft-ietf-hpke-hpke-03, §4.4 (LabeledDerive, LabeledExtract, LabeledExpand), §5.1 (Schlüsselplan ein- und zweistufig), §5.2 und
     §5.3 (Seal, Export). Mode Base.

   Aufruf:
     node tools/pqc-hybrid-pruefstand.js
        gegen die eigene Fixture in tools/pqc-hybrid-pruefstand-fixtures/, gerechnet mit node:crypto
     node tools/pqc-hybrid-pruefstand.js --hybrid-vektoren <test-vectors.json>
        gegen die JSON-Testvektoren des Entwurfs (github.com/hpkewg/hpke-pq, Tag draft-ietf-hpke-pq-05); gerechnet werden die
        Vektoren mit kem_id 80, die übrigen KEMs sind nicht Gegenstand und werden nur gezählt
     node tools/pqc-hybrid-pruefstand.js --bibliothek <paketordner> [--hybrid-vektoren <datei>]
        rechnet den KEM mit @noble/post-quantum (hybrid.js, ml_kem768_p256) aus <paketordner>; nur damit ist das Einkapseln
        mit festem ikmE rechenbar, weil node:crypto beim ML-KEM-Einkapseln kein festes m annimmt
     node tools/pqc-hybrid-pruefstand.js --fixtures-schreiben
        erzeugt die eigene Fixture mit node:crypto neu

   Exit 0 nur, wenn mindestens ein Fall gerechnet wurde und keiner abweicht. Ein Fall, den die gewählte Umsetzung nicht
   rechnen kann, und ein fehlendes Pflichtfeld zählen als Abweichung und werden nicht übersprungen.

   Die eigene Fixture trägt ein Etikett statt ikmR und kein privates Material; der Testschlüssel entsteht zur Laufzeit.
   Schlüsselplan, Verschlüsselung und Export rechnet immer node:crypto; --bibliothek ersetzt nur den KEM.
   ═══════════════════════════════════════════════════════════ */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const FIXTURES = path.join(__dirname, 'pqc-hybrid-pruefstand-fixtures');
const NICHT_RECHENBAR = 'nicht-rechenbar';
const KEM_ID = 0x0050;

/* MLKEM768-P256 (concrete-hybrid-kems-03 §3.1.1, §3.2.1, §4.1). */
const HYBRID = {
  label: Buffer.from('MLKEM768-P256'),
  nSeedPq: 64, nSeedT: 128, nScalar: 32, nElem: 65, nEkPq: 1184, nCtPq: 1088, nRandomPq: 32,
  ordnung: BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
};
/* KDF- und AEAD-Kennungen (hpke-hpke-03 Tabelle 3 und 5, hpke-pq-05 Tabelle „Single-Stage KDF IDs“). */
const KDF = {
  0x0001: { zweistufig: true, hash: 'sha256', nh: 32 },
  0x0002: { zweistufig: true, hash: 'sha384', nh: 48 },
  0x0003: { zweistufig: true, hash: 'sha512', nh: 64 },
  0x0010: { zweistufig: false, xof: 'shake128', nh: 32 },
  0x0011: { zweistufig: false, xof: 'shake256', nh: 64 },
};
const AEAD = {
  0x0001: { name: 'aes-128-gcm', nk: 16 },
  0x0002: { name: 'aes-256-gcm', nk: 32 },
  0x0003: { name: 'chacha20-poly1305', nk: 32 },
};
const NN = 12;
const NT = 16;

const bytes = (hex) => Buffer.from(String(hex), 'hex');
const hex = (b) => Buffer.from(b).toString('hex');
const i2osp = (n, l) => { const b = Buffer.alloc(l); let x = BigInt(n); for (let i = l - 1; i >= 0; i--) { b[i] = Number(x & 0xffn); x >>= 8n; } return b; };
const laengeVor = (x) => Buffer.concat([i2osp(x.length, 2), x]);
const xof = (art, daten, l) => crypto.createHash(art, { outputLength: l }).update(daten).digest();
const ableiten = (s, n) => xof('shake256', Buffer.from(`vd-pqc-fixture:${s}`), n);

/* hpke-hpke-03 §4.4. */
function labeledDerive(art, suiteId, ikm, label, kontext, l) {
  return xof(art, Buffer.concat([ikm, Buffer.from('HPKE-v1'), suiteId, laengeVor(Buffer.from(label)), i2osp(l, 2), kontext]), l);
}
function labeledExtract(hash, suiteId, salt, label, ikm) {
  /* HKDF-Extract (RFC 5869 §2.2): ein leeres salt ist HashLen Nullbytes; HMAC füllt einen leeren Schlüssel genauso auf. */
  return crypto.createHmac(hash, salt).update(Buffer.concat([Buffer.from('HPKE-v1'), suiteId, Buffer.from(label), ikm])).digest();
}
function labeledExpand(hash, suiteId, prk, label, info, l) {
  return expand(hash, prk, Buffer.concat([i2osp(l, 2), Buffer.from('HPKE-v1'), suiteId, Buffer.from(label), info]), l);
}
/* HKDF-Expand nach RFC 5869 §2.3: hkdfSync rechnet immer Extract mit, darum hier ausgeschrieben. */
function expand(hash, prk, info, l) {
  const teile = [];
  let t = Buffer.alloc(0);
  for (let i = 1; Buffer.concat(teile).length < l; i++) {
    t = crypto.createHmac(hash, prk).update(Buffer.concat([t, info, Buffer.from([i])])).digest();
    teile.push(t);
  }
  return Buffer.concat(teile).subarray(0, l);
}

/* hpke-pq-05: SHAKE256.LabeledDerive mit suite_id "KEM" || kem_id, unabhängig von der KDF der Suite. */
const KEM_SUITE = Buffer.concat([Buffer.from('KEM'), i2osp(KEM_ID, 2)]);
function saatAusIkm(ikm) { return labeledDerive('shake256', KEM_SUITE, ikm, 'DeriveKeyPair', Buffer.alloc(0), 32); }

/* concrete-hybrid-kems-03 §3.1.1: RandomScalar mit Verwerfen. */
function randomScalar(saat) {
  for (let s = 0; s + HYBRID.nScalar <= saat.length; s += HYBRID.nScalar) {
    const teil = saat.subarray(s, s + HYBRID.nScalar);
    const k = BigInt('0x' + hex(teil));
    if (k !== 0n && k < HYBRID.ordnung) return Buffer.from(teil);
  }
  throw new Error('RandomScalar: Verwerfen erschöpft');
}

/* Umsetzung mit node:crypto: CG-Rahmen (hybrid-kems-12 §5.1.1, §5.5), C2PRI-Kombinierer mit SHA3-256. */
function umsetzungNode() {
  const mlkem = (saat) => crypto.createPrivateKey({ key: saat, format: 'raw-seed', asymmetricKeyType: 'ml-kem-768' });
  const ecdh = (skalar) => { const e = crypto.createECDH('prime256v1'); e.setPrivateKey(skalar); return e; };
  const ausdehnen = (seed) => {
    const voll = xof('shake256', seed, HYBRID.nSeedPq + HYBRID.nSeedT);
    const dkPq = mlkem(voll.subarray(0, HYBRID.nSeedPq));
    const ekPq = crypto.createPublicKey(dkPq).export({ format: 'raw-public' });
    const dkT = randomScalar(voll.subarray(HYBRID.nSeedPq));
    return { dkPq, ekPq, dkT, ekT: ecdh(dkT).getPublicKey(null, 'uncompressed') };
  };
  const kombinieren = (ssPq, ssT, ctT, ekT) => crypto.createHash('sha3-256').update(Buffer.concat([ssPq, ssT, ctT, ekT, HYBRID.label])).digest();
  return {
    name: 'node:crypto',
    schluessel(seed) { const k = ausdehnen(seed); return Buffer.concat([k.ekPq, k.ekT]); },
    entkapseln(seed, ct) {
      if (ct.length !== HYBRID.nCtPq + HYBRID.nElem) throw new Error('Chiffrat hat die falsche Länge');
      const k = ausdehnen(seed);
      const ctPq = ct.subarray(0, HYBRID.nCtPq);
      const ctT = ct.subarray(HYBRID.nCtPq);
      const ssPq = crypto.decapsulate(k.dkPq, ctPq);
      const ssT = ecdh(k.dkT).computeSecret(ctT);
      return kombinieren(ssPq, ssT, ctT, k.ekT);
    },
    /* node:crypto nimmt beim ML-KEM-Einkapseln kein festes m an. */
    einkapselnFest() { throw new Error(NICHT_RECHENBAR); },
    einkapselnZufall(ek) {
      const ekPq = ek.subarray(0, HYBRID.nEkPq);
      const ekT = ek.subarray(HYBRID.nEkPq);
      const pq = crypto.encapsulate(crypto.createPublicKey({ key: ekPq, format: 'raw-public', asymmetricKeyType: 'ml-kem-768' }));
      const e = ecdh(randomScalar(crypto.randomBytes(HYBRID.nSeedT)));
      const ctT = e.getPublicKey(null, 'uncompressed');
      const ssT = e.computeSecret(ekT);
      return { ct: Buffer.concat([pq.ciphertext, ctT]), ss: kombinieren(pq.sharedKey, ssT, ctT, ekT) };
    },
  };
}

/* Umsetzung mit @noble/post-quantum (hybrid.js, ml_kem768_p256): eine zweite, unabhängige Umsetzung des KEM. */
async function umsetzungNoble(ordner) {
  const m = await import(pathToFileURL(path.join(path.resolve(ordner), 'hybrid.js')).href);
  const kem = m.ml_kem768_p256;
  if (!kem) throw new Error('hybrid.js exportiert kein ml_kem768_p256');
  return {
    name: '@noble/post-quantum',
    schluessel(seed) { return Buffer.from(kem.keygen(new Uint8Array(seed)).publicKey); },
    entkapseln(seed, ct) { return Buffer.from(kem.decapsulate(new Uint8Array(ct), new Uint8Array(seed))); },
    einkapselnFest(ek, zufall) {
      const r = kem.encapsulate(new Uint8Array(ek), new Uint8Array(zufall));
      return { ct: Buffer.from(r.cipherText), ss: Buffer.from(r.sharedSecret) };
    },
  };
}

/* hpke-hpke-03 §5.1 bis §5.3, Mode Base (0x00), ohne PSK. */
function kontext(v, ss) {
  const kdf = KDF[v.kdf_id];
  const aead = AEAD[v.aead_id];
  if (!kdf || !aead) throw new Error(NICHT_RECHENBAR);
  const suite = Buffer.concat([Buffer.from('HPKE'), i2osp(v.kem_id, 2), i2osp(v.kdf_id, 2), i2osp(v.aead_id, 2)]);
  const info = bytes(v.info);
  const modus = i2osp(0, 1);
  let key; let nonce; let exp;
  if (kdf.zweistufig) {
    const pskIdHash = labeledExtract(kdf.hash, suite, Buffer.alloc(0), 'psk_id_hash', Buffer.alloc(0));
    const infoHash = labeledExtract(kdf.hash, suite, Buffer.alloc(0), 'info_hash', info);
    const ksk = Buffer.concat([modus, pskIdHash, infoHash]);
    const secret = labeledExtract(kdf.hash, suite, ss, 'secret', Buffer.alloc(0));
    key = labeledExpand(kdf.hash, suite, secret, 'key', ksk, aead.nk);
    nonce = labeledExpand(kdf.hash, suite, secret, 'base_nonce', ksk, NN);
    exp = labeledExpand(kdf.hash, suite, secret, 'exp', ksk, kdf.nh);
  } else {
    const secrets = Buffer.concat([laengeVor(Buffer.alloc(0)), laengeVor(ss)]);
    const ctx = Buffer.concat([modus, laengeVor(Buffer.alloc(0)), laengeVor(info)]);
    const s = labeledDerive(kdf.xof, suite, secrets, 'secret', ctx, aead.nk + NN + kdf.nh);
    key = s.subarray(0, aead.nk); nonce = s.subarray(aead.nk, aead.nk + NN); exp = s.subarray(aead.nk + NN);
  }
  return {
    key, nonce, exp,
    seal(n, aad, pt) {
      const c = crypto.createCipheriv(aead.name, key, n, { authTagLength: NT });
      c.setAAD(aad);
      return Buffer.concat([c.update(pt), c.final(), c.getAuthTag()]);
    },
    exportieren(ctx, l) {
      return kdf.zweistufig ? labeledExpand(kdf.hash, suite, exp, 'sec', ctx, l) : labeledDerive(kdf.xof, suite, exp, 'sec', ctx, l);
    },
  };
}

/* Folgenummer aus der Nonce: nonce = base_nonce XOR I2OSP(seq, Nn). Die Nonce muss diese Form haben. */
function folgenummer(basis, n) {
  const x = Buffer.from(n.map((b, i) => b ^ basis[i]));
  if (x.subarray(0, NN - 6).some((b) => b !== 0)) return null;
  return Number(BigInt('0x' + hex(x)));
}

/* Ein Vektor: liefert eine Liste von Fällen { name, urteil } mit urteil null (stimmt), 'weicht ab', NICHT_RECHENBAR oder Fehler. */
function vektorRechnen(u, v) {
  const faelle = [];
  const fall = (name, f) => {
    let urteil;
    try { urteil = f() ? null : 'weicht ab'; } catch (e) { urteil = e.message === NICHT_RECHENBAR ? NICHT_RECHENBAR : `Fehler: ${e.message}`; }
    faelle.push({ name, urteil });
  };
  /* Pflichtfelder: Ein fehlendes Feld gäbe leere Bytes und einen stillen Treffer; es zählt als Abweichung. Ein fremder
     Vektor trägt ikmR, dann sind skRm und ikmE Pflicht; die eigene Fixture trägt ein Etikett und kein privates Material. */
  const fremd = v.etikett === undefined;
  const pflicht = ['mode', 'kem_id', 'kdf_id', 'aead_id', 'info', 'pkRm', 'enc', 'shared_secret', 'key', 'base_nonce', 'exporter_secret', 'encryptions', 'exports']
    .concat(fremd ? ['ikmR', 'skRm', 'ikmE'] : []);
  const fehlt = pflicht.filter((n) => v[n] === undefined || v[n] === null);
  if (fehlt.length || !Array.isArray(v.encryptions) || !v.encryptions.length || !Array.isArray(v.exports) || !v.exports.length) {
    faelle.push({ name: 'Pflichtfelder', urteil: `${NICHT_RECHENBAR} (fehlt: ${fehlt.join(', ') || 'encryptions/exports leer'})` });
    return faelle;
  }
  if (v.mode !== 0) { faelle.push({ name: 'mode', urteil: NICHT_RECHENBAR }); return faelle; }
  const seed = fremd ? saatAusIkm(bytes(v.ikmR)) : saatAusIkm(ableiten(v.etikett, 32));
  if (fremd) fall('DeriveKeyPair skRm', () => seed.equals(bytes(v.skRm)));
  fall('DeriveKeyPair pkRm', () => u.schluessel(seed).equals(bytes(v.pkRm)));
  fall('Decap shared_secret', () => u.entkapseln(seed, bytes(v.enc)).equals(bytes(v.shared_secret)));
  if (fremd) {
    fall('EncapDerand enc und shared_secret', () => {
      const r = u.einkapselnFest(bytes(v.pkRm), bytes(v.ikmE));
      return r.ct.equals(bytes(v.enc)) && r.ss.equals(bytes(v.shared_secret));
    });
  }
  let k = null;
  fall('Schlüsselplan key, base_nonce, exporter_secret', () => {
    k = kontext(v, bytes(v.shared_secret));
    return k.key.equals(bytes(v.key)) && k.nonce.equals(bytes(v.base_nonce)) && k.exp.equals(bytes(v.exporter_secret));
  });
  v.encryptions.forEach((e, i) => fall(`Seal ${i}`, () => {
    if (!k) throw new Error(NICHT_RECHENBAR);
    if ([e.nonce, e.aad, e.pt, e.ct].some((x) => typeof x !== 'string')) throw new Error(NICHT_RECHENBAR);
    if (folgenummer(k.nonce, bytes(e.nonce)) === null) return false;
    return k.seal(bytes(e.nonce), bytes(e.aad), bytes(e.pt)).equals(bytes(e.ct));
  }));
  v.exports.forEach((e, i) => fall(`Export ${i}`, () => {
    if (!k) throw new Error(NICHT_RECHENBAR);
    if (typeof e.exporter_context !== 'string' || !Number.isInteger(e.L) || typeof e.exported_value !== 'string') throw new Error(NICHT_RECHENBAR);
    return k.exportieren(bytes(e.exporter_context), e.L).equals(bytes(e.exported_value));
  }));
  return faelle;
}

function vektorenLaden(datei) {
  const j = JSON.parse(fs.readFileSync(datei, 'utf8'));
  return Array.isArray(j) ? j : j.vektoren;
}

function pruefen(u, vektoren) {
  const zeilen = [];
  const abweichungen = [];
  let faelle = 0;
  let andere = 0;
  for (const v of vektoren || []) {
    if (v.kem_id !== KEM_ID) { andere++; continue; }
    const schluessel = `${v.kem_id}/${v.kdf_id}/${v.aead_id}`;
    const fs_ = vektorRechnen(u, v);
    faelle += fs_.length;
    const abw = fs_.filter((f) => f.urteil);
    for (const f of abw) abweichungen.push(`${schluessel} ${f.name}: ${f.urteil}`);
    zeilen.push({ schluessel, faelle: fs_.length, abw: abw.length });
  }
  return { faelle, abweichungen, zeilen, andere };
}

function fixturesSchreiben(ziel) {
  const u = umsetzungNode();
  fs.mkdirSync(ziel, { recursive: true });
  const vektoren = [[0x0001, 0x0001], [0x0010, 0x0002]].map(([kdf, aead], i) => {
    const etikett = `hybrid-${i + 1}`;
    const seed = saatAusIkm(ableiten(etikett, 32));
    const pk = u.schluessel(seed);
    const e = u.einkapselnZufall(pk);
    const v = { mode: 0, kem_id: KEM_ID, kdf_id: kdf, aead_id: aead, etikett, info: hex(ableiten(`info-${i}`, 20)), pkRm: hex(pk), enc: hex(e.ct), shared_secret: hex(e.ss) };
    const k = kontext(v, e.ss);
    Object.assign(v, { key: hex(k.key), base_nonce: hex(k.nonce), exporter_secret: hex(k.exp) });
    v.encryptions = [0, 1, 2].map((seq) => {
      const n = Buffer.from(k.nonce.map((b, j) => b ^ i2osp(seq, NN)[j]));
      const aad = ableiten(`aad-${i}-${seq}`, 8); const pt = ableiten(`pt-${i}-${seq}`, 29);
      return { aad: hex(aad), ct: hex(k.seal(n, aad, pt)), nonce: hex(n), pt: hex(pt) };
    });
    v.exports = [0, 1].map((j) => { const c = ableiten(`exp-${i}-${j}`, j * 4); return { exporter_context: hex(c), L: 32, exported_value: hex(k.exportieren(c, 32)) }; });
    return v;
  });
  fs.writeFileSync(path.join(ziel, 'hybrid-mlkem768-p256.json'), `${JSON.stringify({
    herkunft: 'Eigene Fixture, erzeugt mit node:crypto (tools/pqc-hybrid-pruefstand.js --fixtures-schreiben). Keine fremden Vektoren, kein privates Material: ikmR entsteht zur Laufzeit aus dem Etikett.',
    vektoren,
  }, null, 1)}\n`);
}

async function haupt(argv) {
  const wert = (n) => { const i = argv.indexOf(n); return i < 0 ? null : argv[i + 1]; };
  if (argv.includes('--fixtures-schreiben')) {
    fixturesSchreiben(FIXTURES);
    console.log(`pqc-hybrid-pruefstand: Fixture geschrieben nach ${path.relative(process.cwd(), FIXTURES)}`);
    return 0;
  }
  const bibliothek = wert('--bibliothek');
  const datei = wert('--hybrid-vektoren') || path.join(FIXTURES, 'hybrid-mlkem768-p256.json');
  const u = bibliothek ? await umsetzungNoble(bibliothek) : umsetzungNode();
  const { faelle, abweichungen, zeilen, andere } = pruefen(u, vektorenLaden(datei));
  for (const z of zeilen) console.log(`${z.schluessel}: ${z.faelle} gerechnet, ${z.abw} Abweichungen`);
  if (andere) console.log(`andere KEMs (nicht Gegenstand): ${andere} Vektoren`);
  for (const a of abweichungen.slice(0, 40)) console.log(`ABWEICHUNG ${a}`);
  console.log(`pqc-hybrid-pruefstand: ${abweichungen.length} Abweichungen von ${faelle} Fällen (KEM: ${u.name})`);
  return faelle > 0 && abweichungen.length === 0 ? 0 : 1;
}

if (require.main === module) {
  haupt(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(`pqc-hybrid-pruefstand: ${e.message}`); process.exitCode = 2; });
}

module.exports = { haupt, pruefen, vektorRechnen, umsetzungNode, umsetzungNoble, saatAusIkm, randomScalar, NICHT_RECHENBAR };
