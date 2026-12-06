#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════
   pqc-pruefstand.js — prüft eine ML-KEM- und ML-DSA-Umsetzung gegen Testvektoren (U2-ADR-486, Punkt 6).

   Prüfmittel, kein Bestandteil des Kerns: Weder `vivodepot.html` noch die Lese-App laden dieses Werkzeug oder eine
   Bibliothek daraus. Es beantwortet vor einem Einbau zwei Fragen: Rechnet die Bibliothek nach FIPS 203 und FIPS 204
   richtig, und wie groß würde sie?

   Aufruf:
     node tools/pqc-pruefstand.js
        gegen die eigenen Fixtures in tools/pqc-pruefstand-fixtures/, gerechnet mit node:crypto
     node tools/pqc-pruefstand.js --vektoren <ordner>
        gegen JSON-Dateien im Aufbau der NIST-ACVP-Vektoren (internalProjection.json), auch in Unterordnern
     node tools/pqc-pruefstand.js --bibliothek <paketordner> [--vektoren <ordner>]
        rechnet mit @noble/post-quantum aus <paketordner> und misst die Größe der geladenen Quelltexte;
        nur damit ist das Einkapseln mit festem m (ACVP encapDecap, encapsulation) rechenbar
     node tools/pqc-pruefstand.js --fixtures-schreiben
        erzeugt die Fixtures mit node:crypto neu

   ML-DSA sigVer rechnet alle ACVP-Gruppen: rein (pure), HashML-DSA (preHash, FIPS 204 §5.4, Hash aus hashAlg), die interne
   Schnittstelle (Verify_internal über M') und externes μ. node:crypto rechnet nur rein und extern; die übrigen Gruppen sind
   dort nicht rechenbar. Mit --bibliothek kommen die Hashfunktionen für HashML-DSA aus @noble/hashes neben dem Paket; M' bildet
   getMessagePrehash der Bibliothek (FIPS 204 Algorithmus 5).

   Exit 0 nur, wenn mindestens ein Fall gerechnet wurde und keiner abweicht. Ein Fall, den die gewählte Umsetzung nicht
   rechnen kann, zählt als Abweichung und wird nicht übersprungen.

   Die Fixtures stammen aus OpenSSL über node:crypto und tragen keine fremden Vektoren. Mit --bibliothek vergleichen sie
   zwei unabhängige Umsetzungen. Ohne --bibliothek prüfen sie das Werkzeug selbst.
   ═══════════════════════════════════════════════════════════ */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const FIXTURES = path.join(__dirname, 'pqc-pruefstand-fixtures');
const KEM = new Set(['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024']);
const DSA = new Set(['ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87']);
const NICHT_RECHENBAR = 'nicht-rechenbar';
/* Länge des Chiffrats je Parametersatz (FIPS 203, Tabelle 3), für die Schlüsselprüfung über das Entkapseln. */
const KEM_CT = { 'ML-KEM-512': 768, 'ML-KEM-768': 1088, 'ML-KEM-1024': 1568 };

const bytes = (hex) => Buffer.from(String(hex || ''), 'hex');
const hexGleich = (a, b) => Buffer.from(a).equals(bytes(b));
const ableiten = (s, n) => crypto.createHash('shake256', { outputLength: n }).update(`vd-pqc-fixture:${s}`).digest();
/* Die Saat von ML-KEM: aus den ACVP-Feldern d und z, in den eigenen Fixtures zur Laufzeit aus einem Etikett. */
function kemSaat(t) {
  if (t.saat) return Buffer.concat([ableiten(`${t.saat}-d`, 32), ableiten(`${t.saat}-z`, 32)]);
  return t.d && t.z ? Buffer.concat([bytes(t.d), bytes(t.z)]) : null;
}

function umsetzungNode() {
  const typ = (p) => p.toLowerCase();
  const privat = (p, seed) => crypto.createPrivateKey({ key: seed, format: 'raw-seed', asymmetricKeyType: typ(p) });
  const oeffentlich = (k) => crypto.createPublicKey(k).export({ format: 'raw-public' });
  return {
    name: 'node:crypto',
    kemSchluessel(p, seed) { return { ek: oeffentlich(privat(p, seed)) }; },
    kemOeffnen(p, f) {
      if (!f.seed) throw new Error(NICHT_RECHENBAR);
      return crypto.decapsulate(privat(p, f.seed), f.c);
    },
    kemSchluesselPruefen(p, art, f) {
      if (art !== 'ek') throw new Error(NICHT_RECHENBAR);
      try { crypto.createPublicKey({ key: f.ek, format: 'raw-public', asymmetricKeyType: typ(p) }); return true; } catch { return false; }
    },
    dsaSchluessel(p, seed) { return { pk: oeffentlich(privat(p, seed)) }; },
    dsaPruefen(p, f) {
      if (f.schnittstelle !== 'external' || f.vorab) throw new Error(NICHT_RECHENBAR);
      const key = crypto.createPublicKey({ key: f.pk, format: 'raw-public', asymmetricKeyType: typ(p) });
      return crypto.verify(null, f.message, { key, context: f.context }, f.signature);
    },
  };
}

/* Hashfunktionen für HashML-DSA nach dem ACVP-Feld hashAlg. SHAKE mit fester Länge nach FIPS 204 §5.4.1: SHAKE128 256 Bit,
   SHAKE256 512 Bit. Fehlt @noble/hashes neben dem Paket, bleibt die Liste leer und HashML-DSA ist nicht rechenbar. */
const HASH_NAMEN = {
  'SHA2-224': ['sha2', 'sha224'], 'SHA2-256': ['sha2', 'sha256'], 'SHA2-384': ['sha2', 'sha384'], 'SHA2-512': ['sha2', 'sha512'],
  'SHA2-512/224': ['sha2', 'sha512_224'], 'SHA2-512/256': ['sha2', 'sha512_256'],
  'SHA3-224': ['sha3', 'sha3_224'], 'SHA3-256': ['sha3', 'sha3_256'], 'SHA3-384': ['sha3', 'sha3_384'], 'SHA3-512': ['sha3', 'sha3_512'],
  'SHAKE-128': ['sha3', 'shake128_32'], 'SHAKE-256': ['sha3', 'shake256_64'],
};
async function nobleHashes(ordner) {
  const wurzel = path.resolve(ordner);
  const orte = [path.join(wurzel, 'node_modules', '@noble', 'hashes'), path.join(wurzel, '..', 'hashes')];
  const ort = orte.find((k) => fs.existsSync(path.join(k, 'sha2.js')));
  if (!ort) return {};
  const mod = { sha2: await import(pathToFileURL(path.join(ort, 'sha2.js')).href), sha3: await import(pathToFileURL(path.join(ort, 'sha3.js')).href) };
  const aus = {};
  for (const [acvp, [m, n]] of Object.entries(HASH_NAMEN)) if (mod[m][n]) aus[acvp] = mod[m][n];
  return aus;
}

async function umsetzungNoble(ordner) {
  const laden = (d) => import(pathToFileURL(path.join(path.resolve(ordner), d)).href);
  const [kem, dsa] = await Promise.all([laden('ml-kem.js'), laden('ml-dsa.js')]);
  const hashes = await nobleHashes(ordner);
  const utils = fs.existsSync(path.join(path.resolve(ordner), 'utils.js')) ? await laden('utils.js') : {};
  const name = (p) => p.toLowerCase().replace('-', '_').replace('-', '');
  const v = (m, p) => { const o = m[name(p)]; if (!o) throw new Error(NICHT_RECHENBAR); return o; };
  return {
    name: '@noble/post-quantum',
    kemSchluessel(p, seed) { const k = v(kem, p).keygen(seed); return { ek: k.publicKey, dk: k.secretKey }; },
    kemOeffnen(p, f) {
      const dk = f.seed ? v(kem, p).keygen(f.seed).secretKey : f.dk;
      if (!dk || !dk.length) throw new Error(NICHT_RECHENBAR);
      return v(kem, p).decapsulate(f.c, dk);
    },
    /* Die Bibliothek hat keine eigene Prüffunktion; sie prüft beim Einkapseln den Modulus von ek (FIPS 203 §7.2) und beim
       Entkapseln den Hash in dk (§7.3). Wirft sie, gilt der Schlüssel als abgelehnt. */
    kemSchluesselPruefen(p, art, f) {
      try {
        if (art === 'ek') v(kem, p).encapsulate(f.ek);
        else v(kem, p).decapsulate(new Uint8Array(KEM_CT[p]), f.dk);
        return true;
      } catch (e) { if (e.message === NICHT_RECHENBAR) throw e; return false; }
    },
    kemEinkapseln(p, ek, m) { const r = v(kem, p).encapsulate(ek, m); return { c: r.cipherText, k: r.sharedSecret }; },
    dsaSchluessel(p, seed) { const k = v(dsa, p).keygen(seed); return { pk: k.publicKey, sk: k.secretKey }; },
    dsaPruefen(p, f) {
      const o = v(dsa, p);
      if (f.schnittstelle === 'internal') {
        return o.internal.verify(f.signature, f.externalMu ? f.mu : f.message, f.pk, { externalMu: f.externalMu });
      }
      const opts = f.context.length ? { context: f.context } : undefined;
      if (f.vorab) {
        /* HashML-DSA über M' nach FIPS 204 Algorithmus 5 (getMessagePrehash der Bibliothek) und Verify_internal. Nicht über
           prehash(): Das lehnt Hashes ab, die schwächer sind als die Stufe des Parametersatzes, ACVP erwartet dort Annahme. */
        const h = hashes[f.hashAlg];
        if (!h || !utils.getMessagePrehash) throw new Error(NICHT_RECHENBAR);
        return o.internal.verify(f.signature, utils.getMessagePrehash(h, f.message, f.context), f.pk);
      }
      return o.verify(f.signature, f.message, f.pk, opts);
    },
  };
}

/* Ein Fall: true bei Übereinstimmung. `g` ist die Gruppe, ACVP führt manche Felder dort statt am Fall. */
function fallRechnen(u, mode, p, g, t) {
  const fld = (n) => (t[n] !== undefined ? t[n] : g[n]);
  /* Pflichtfelder je Fall: Ein fehlendes Feld gäbe leere Bytes, und ein Fall mit testPassed false stimmte dann still überein.
     Fehlt eines, ist der Fall nicht rechenbar und zählt als Abweichung. */
  const pflicht = (...namen) => { if (namen.some((n) => fld(n) === undefined || fld(n) === null)) throw new Error(NICHT_RECHENBAR); };
  const urteil = () => { if (typeof t.testPassed !== 'boolean') throw new Error(NICHT_RECHENBAR); return t.testPassed; };
  if (KEM.has(p) && mode === 'keyGen') {
    const seed = kemSaat(t);
    if (!seed) throw new Error(NICHT_RECHENBAR);
    pflicht('ek');
    const r = u.kemSchluessel(p, seed);
    return hexGleich(r.ek, t.ek) && (r.dk === undefined || t.dk === undefined || hexGleich(r.dk, t.dk));
  }
  if (KEM.has(p) && (mode === 'decap' || (mode === 'encapDecap' && g.function === 'decapsulation'))) {
    pflicht('c', 'k');
    const seed = kemSaat(t);
    if (!seed) pflicht('dk');
    return hexGleich(u.kemOeffnen(p, { seed, dk: bytes(fld('dk')), c: bytes(t.c) }), t.k);
  }
  if (KEM.has(p) && mode === 'encapDecap' && g.function === 'encapsulation') {
    /* Das Einkapseln braucht ein festes m. node:crypto nimmt keines an; dann ist der Fall nicht rechenbar und zählt als
       Abweichung. Trägt der Fall dk, wird zusätzlich die Rückrichtung geprüft. */
    if (!u.kemEinkapseln) throw new Error(NICHT_RECHENBAR);
    pflicht('ek', 'm', 'c', 'k');
    const r = u.kemEinkapseln(p, bytes(fld('ek')), bytes(t.m));
    const hin = hexGleich(r.c, t.c) && hexGleich(r.k, t.k);
    return hin && (fld('dk') === undefined || hexGleich(u.kemOeffnen(p, { seed: null, dk: bytes(fld('dk')), c: bytes(t.c) }), t.k));
  }
  if (KEM.has(p) && mode === 'encapDecap' && /^(encapsulation|decapsulation)KeyCheck$/.test(g.function || '')) {
    if (!u.kemSchluesselPruefen) throw new Error(NICHT_RECHENBAR);
    const art = g.function.startsWith('encapsulation') ? 'ek' : 'dk';
    pflicht(art);
    const erwartet = urteil();
    return u.kemSchluesselPruefen(p, art, { ek: bytes(fld('ek')), dk: bytes(fld('dk')) }) === erwartet;
  }
  if (DSA.has(p) && mode === 'keyGen') {
    /* ACVP trägt seed; die eigenen Fixtures tragen nur ein Etikett, der Testschlüssel entsteht zur Laufzeit. */
    const seed = t.saat ? ableiten(t.saat, 32) : bytes(t.seed);
    if (!seed.length) throw new Error(NICHT_RECHENBAR);
    pflicht('pk');
    const r = u.dsaSchluessel(p, seed);
    return hexGleich(r.pk, t.pk) && (r.sk === undefined || t.sk === undefined || hexGleich(r.sk, t.sk));
  }
  if (DSA.has(p) && mode === 'sigVer') {
    /* Gruppenart nach ACVP: signatureInterface external oder internal, preHash pure, preHash oder none, externalMu. */
    const schnittstelle = g.signatureInterface || 'external';
    const art = g.preHash || 'pure';
    if (!['external', 'internal'].includes(schnittstelle) || !['pure', 'preHash', 'none'].includes(art)) throw new Error(NICHT_RECHENBAR);
    if ((schnittstelle === 'internal') !== (art === 'none')) throw new Error(NICHT_RECHENBAR);
    const externalMu = g.externalMu === true;
    if (externalMu && schnittstelle !== 'internal') throw new Error(NICHT_RECHENBAR);
    /* Pflichtfelder je Gruppenart (das Muster oben: fehlt eines, ist der Fall nicht rechenbar). */
    pflicht('pk', 'signature', externalMu ? 'mu' : 'message', ...(art === 'preHash' ? ['hashAlg'] : []));
    const erwartet = urteil();
    let gut;
    try {
      gut = u.dsaPruefen(p, {
        pk: bytes(fld('pk')), message: bytes(fld('message')), mu: bytes(fld('mu')), signature: bytes(fld('signature')), context: bytes(fld('context')),
        schnittstelle, externalMu, vorab: art === 'preHash', hashAlg: fld('hashAlg'),
      }) === true;
    } catch (e) {
      if (e.message === NICHT_RECHENBAR) throw e;
      gut = false;
    }
    return gut === erwartet;
  }
  throw new Error(NICHT_RECHENBAR);
}

function jsonDateien(ordner) {
  const aus = [];
  for (const e of fs.readdirSync(ordner, { withFileTypes: true })) {
    const p = path.join(ordner, e.name);
    if (e.isDirectory()) aus.push(...jsonDateien(p));
    else if (e.name.endsWith('.json') && !/^(prompt|registration|validation|expectedResults)\.json$/.test(e.name)) aus.push(p);
  }
  return aus.sort();
}

function pruefen(u, ordner) {
  const zeilen = new Map();
  const abweichungen = [];
  let faelle = 0;
  for (const datei of jsonDateien(ordner)) {
    const v = JSON.parse(fs.readFileSync(datei, 'utf8'));
    const mode = v.mode || '';
    for (const g of v.testGroups || []) {
      for (const t of g.tests || []) {
        faelle++;
        const schluessel = `${g.parameterSet} ${mode}${g.function ? ' ' + g.function : ''}`;
        const z = zeilen.get(schluessel) || { faelle: 0, abw: 0 };
        z.faelle++;
        let urteil;
        try { urteil = fallRechnen(u, mode, g.parameterSet, g, t) ? null : 'weicht ab'; } catch (e) {
          urteil = e.message === NICHT_RECHENBAR ? NICHT_RECHENBAR : `Fehler: ${e.message}`;
        }
        if (urteil) {
          z.abw++;
          abweichungen.push(`${path.basename(datei)} ${schluessel} Gruppe ${g.tgId} Fall ${t.tcId}: ${urteil}`);
        }
        zeilen.set(schluessel, z);
      }
    }
  }
  return { faelle, abweichungen, zeilen };
}

/* Summe der Quelltexte, die ein Einbau mitbrächte: von den Einstiegen über relative Importe und @noble/-Pakete.
   Obergrenze ohne Verkleinern und ohne Tree-Shaking. */
function groesseMessen(ordner, einstiege) {
  const wurzel = path.resolve(ordner);
  const gesehen = new Set();
  const paketDatei = (spez) => {
    const m = spez.match(/^@noble\/([^/]+)\/(.+)$/);
    if (!m) return null;
    const orte = [path.join(wurzel, 'node_modules', '@noble', m[1], m[2]), path.join(wurzel, '..', m[1], m[2])];
    return orte.find((k) => fs.existsSync(k)) || null;
  };
  const gehen = (f) => {
    if (gesehen.has(f) || !fs.existsSync(f)) return;
    gesehen.add(f);
    const t = fs.readFileSync(f, 'utf8');
    for (const m of t.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      const s = m[1];
      if (s.startsWith('.')) gehen(path.resolve(path.dirname(f), s));
      else { const k = paketDatei(s); if (k) gehen(k); }
    }
  };
  for (const e of einstiege) gehen(path.join(wurzel, e));
  let summe = 0;
  for (const f of gesehen) summe += fs.statSync(f).size;
  return { dateien: gesehen.size, bytes: summe };
}

function fixturesSchreiben(ziel) {
  const h = (b) => Buffer.from(b).toString('hex');
  const u = umsetzungNode();
  fs.mkdirSync(ziel, { recursive: true });
  const schreiben = (name, algorithm, mode, parameterSet, tests) => fs.writeFileSync(path.join(ziel, name), `${JSON.stringify({
    herkunft: 'Eigene Fixture, erzeugt mit OpenSSL über node:crypto (tools/pqc-pruefstand.js --fixtures-schreiben). Keine fremden Vektoren.',
    algorithm, mode, testGroups: [{ tgId: 1, parameterSet, tests }],
  }, null, 1)}\n`);
  const keygen = [1, 2].map((i) => {
    const f = { tcId: i, saat: `kem-${i}` };
    return Object.assign(f, { ek: h(u.kemSchluessel('ML-KEM-768', kemSaat(f)).ek) });
  });
  schreiben('ml-kem-768-keygen.json', 'ML-KEM', 'keyGen', 'ML-KEM-768', keygen);
  schreiben('ml-kem-768-decap.json', 'ML-KEM', 'decap', 'ML-KEM-768', keygen.map((f) => {
    const k = crypto.createPrivateKey({ key: kemSaat(f), format: 'raw-seed', asymmetricKeyType: 'ml-kem-768' });
    const e = crypto.encapsulate(crypto.createPublicKey(k));
    return { tcId: f.tcId, saat: f.saat, c: h(e.ciphertext), k: h(e.sharedKey) };
  }));
  const dsa = [1, 2].map((i) => {
    const saat = `dsa-${i}`;
    return { tcId: i, saat, pk: h(u.dsaSchluessel('ML-DSA-65', ableiten(saat, 32)).pk) };
  });
  schreiben('ml-dsa-65-keygen.json', 'ML-DSA', 'keyGen', 'ML-DSA-65', dsa);
  const gezeichnet = dsa.map((f) => {
    const k = crypto.createPrivateKey({ key: ableiten(f.saat, 32), format: 'raw-seed', asymmetricKeyType: 'ml-dsa-65' });
    const message = ableiten(`nachricht-${f.tcId}`, 48); const context = ableiten(`kontext-${f.tcId}`, 16);
    return { tcId: f.tcId, pk: f.pk, message: h(message), context: h(context), signature: h(crypto.sign(null, message, { key: k, context })), testPassed: true };
  });
  const falsch = Object.assign({}, gezeichnet[0], { tcId: 3, testPassed: false });
  falsch.signature = (falsch.signature[0] === '0' ? '1' : '0') + falsch.signature.slice(1);
  schreiben('ml-dsa-65-sigver.json', 'ML-DSA', 'sigVer', 'ML-DSA-65', [...gezeichnet, falsch]);
}

async function haupt(argv) {
  const wert = (n) => { const i = argv.indexOf(n); return i < 0 ? null : argv[i + 1]; };
  if (argv.includes('--fixtures-schreiben')) {
    fixturesSchreiben(FIXTURES);
    console.log(`pqc-pruefstand: Fixtures geschrieben nach ${path.relative(process.cwd(), FIXTURES)}`);
    return 0;
  }
  const bibliothek = wert('--bibliothek');
  const ordner = wert('--vektoren') || FIXTURES;
  const u = bibliothek ? await umsetzungNoble(bibliothek) : umsetzungNode();
  const { faelle, abweichungen, zeilen } = pruefen(u, ordner);
  for (const [k, z] of zeilen) console.log(`${k}: ${z.faelle} gerechnet, ${z.abw} Abweichungen`);
  for (const a of abweichungen.slice(0, 40)) console.log(`ABWEICHUNG ${a}`);
  if (bibliothek) {
    const g = groesseMessen(bibliothek, ['ml-kem.js', 'ml-dsa.js', 'hybrid.js']);
    console.log(`Größe: ${g.bytes} Bytes in ${g.dateien} Dateien (ohne Verkleinern, Obergrenze)`);
  }
  console.log(`pqc-pruefstand: ${abweichungen.length} Abweichungen von ${faelle} Fällen (Umsetzung: ${u.name})`);
  return faelle > 0 && abweichungen.length === 0 ? 0 : 1;
}

if (require.main === module) {
  haupt(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(`pqc-pruefstand: ${e.message}`); process.exitCode = 2; });
}

module.exports = { haupt, pruefen, fallRechnen, umsetzungNode, umsetzungNoble, groesseMessen };
