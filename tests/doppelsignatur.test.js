'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Doppelte Signatur: klassisch UND ML-DSA-65 müssen gelten (U2-ADR-486, A3)
   ────────────────────────────────────────────────────────────────────────────
   Ein Zertifikat als JWS JSON (RFC 7515 §7.2.1) mit zwei Signaturen unter einem Anker-Paar gilt nur, wenn beide gelten. Unter
   einem kid mit paarPflicht gilt nie eine einzelne Signatur, auch nicht in Kompaktform (Schutz gegen das Abstreifen der
   ML-DSA-Signatur). Geprüft in Kern, Lese-App und Studio über verifiziereProviderCredential, den Weg des Produkts.
   Dazu:
     - der Rückfall auf die eingebettete @noble/post-quantum, wenn der Browser ML-DSA nicht kann;
     - nach außen geht nur verify: kein Code außerhalb des eingebetteten Blocks erreicht sign oder keygen der Bibliothek;
     - Rot-Beweise: „eine reicht“ statt „beide“, paarPflicht aus, ein geändertes Byte in einer Kopie der Prüfregel.
   Wegwerf-Schlüssel je Lauf, erzeugt und signiert mit node:crypto (OpenSSL), unabhängig vom Prüfcode der Träger.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');
const { ladeGenerator } = require('./load-generator.js');
const P = require('../tools/krypto-block-propagation-pruefen.js');

const REPO = path.join(__dirname, '..');
const TRAEGER = ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html'];
const TEXT = Object.fromEntries(TRAEGER.map((d) => [d, require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(REPO, d))]));
const V2 = 'vivodepot-trust-authority-v2-22082026';
const ED = 'probe-anker-v3-ed25519';
const PQ = 'probe-anker-v3-ml-dsa-65';
const JETZT = '2026-12-05T12:00:00Z';
const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const kipp = (s) => { const b = Buffer.from(s, 'base64url'); b[7] ^= 1; return b.toString('base64url'); };

const edAlt = crypto.generateKeyPairSync('ed25519');
const edNeu = crypto.generateKeyPairSync('ed25519');
const pq = crypto.generateKeyPairSync('ml-dsa-65');
const edJwk = (k) => { const j = k.publicKey.export({ format: 'jwk' }); return { kty: j.kty, crv: j.crv, x: j.x }; };
const PQ_JWK = (() => { const j = pq.publicKey.export({ format: 'jwk' }); return { kty: j.kty, alg: j.alg, pub: j.pub }; })();

function satz(zusatzEd, zusatzPq) {
  return Object.freeze([
    Object.freeze({ kid: V2, alg: 'EdDSA', jwk: { ...edJwk(edAlt), alg: 'EdDSA' }, gueltigAb: '2026-08-23', gueltigBis: null, nurPruefenBis: null }),
    Object.freeze(Object.assign({ kid: ED, alg: 'Ed25519', jwk: { ...edJwk(edNeu), alg: 'Ed25519' }, gueltigAb: '2026-12-01', gueltigBis: null,
      nurPruefenBis: null, paar: PQ, paarPflicht: true }, zusatzEd || {})),
    Object.freeze(Object.assign({ kid: PQ, alg: 'ML-DSA-65', jwk: PQ_JWK, gueltigAb: '2026-12-01', gueltigBis: null,
      nurPruefenBis: null, paar: ED, paarPflicht: true }, zusatzPq || {})),
  ]);
}
const vc = (zusatz) => Object.assign({
  '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
  issuer: 'did:web:vivodepot.de', issuanceDate: '2026-12-02T00:00:00Z', expirationDate: '2030-01-01T00:00:00Z',
  credentialSubject: { anbieterId: 'probe-anbieter', anbieterTyp: 'institution', anbieterName: 'Probe' },
}, zusatz || {});

/* Eine Signatur nach RFC 7515: über ASCII(protected '.' payload). */
function signatur(kopf, nutzlast, privat) {
  const geschuetzt = b64u(kopf);
  return { protected: geschuetzt, signature: crypto.sign(null, Buffer.from(geschuetzt + '.' + nutzlast), privat).toString('base64url') };
}
function doppel(o) {
  o = o || {};
  const nutzlast = b64u(o.vc || vc());
  const ed = signatur(Object.assign({ alg: 'Ed25519', typ: 'vc+jwt', kid: ED }, o.edKopf || {}), nutzlast, edNeu.privateKey);
  const pqS = signatur(Object.assign({ alg: 'ML-DSA-65', typ: 'vc+jwt', kid: PQ }, o.pqKopf || {}), nutzlast, pq.privateKey);
  if (o.edKippen) ed.signature = kipp(ed.signature);
  if (o.pqKippen) pqS.signature = kipp(pqS.signature);
  let signaturen = [ed, pqS];
  if (o.signaturen) signaturen = o.signaturen(ed, pqS);
  return { text: JSON.stringify({ payload: o.nutzlast || nutzlast, signatures: signaturen }), ed, pq: pqS, nutzlast };
}
const pruef = (V, text, zusatz) => V.verifiziereProviderCredential(text, Object.assign({ ankerSatz: satz(), jetzt: JETZT }, zusatz || {}));

/* Die Regeln als Prüfungen, die je Träger laufen und in den Rot-Beweisen an einem veränderten Träger fallen müssen. */
const REGELN = {
  async beideGueltig(V) {
    const r = await pruef(V, doppel().text);
    assert.equal(r.gueltig, true, r.grund);
    assert.equal(r.doppelt, true);
    assert.equal(r.ankerKid, ED);
    assert.equal(r.ankerKidPq, PQ);
    const umgekehrt = await pruef(V, doppel({ signaturen: (a, b) => [b, a] }).text);
    assert.equal(umgekehrt.gueltig, true, 'Reihenfolge der Signaturen ist gleich: ' + umgekehrt.grund);
  },
  async nurKlassisch(V) {
    const r = await pruef(V, doppel({ pqKippen: true }).text);
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'doppel-mldsa-ungueltig');
  },
  async nurMlDsa(V) {
    const r = await pruef(V, doppel({ edKippen: true }).text);
    assert.equal(r.gueltig, false);
  },
  async abgestreift(V) {
    const d = doppel();
    const kompakt = d.ed.protected + '.' + d.nutzlast + '.' + d.ed.signature;
    const r = await pruef(V, kompakt);
    assert.equal(r.gueltig, false);
    assert.equal(r.grund, 'anker-paar-pflicht');
    for (const nur of [(a) => [a], (a, b) => [b]]) {
      const e = await pruef(V, doppel({ signaturen: nur }).text);
      assert.equal(e.gueltig, false);
      assert.equal(e.grund, 'doppel-anzahl');
    }
  },
};

const TRAEGER_V = [['Kern', () => ladeKern().V], ['Lese-App', () => ladeLesen().V], ['Studio', () => ladeGenerator().V]];
for (const [name, laden] of TRAEGER_V) {
  let V = null;
  const v = () => { if (!V) V = laden(); return V; };

  test('[Doppel·' + name + '·beide gültig] beide Signaturen gültig: angenommen, in jeder Reihenfolge', () => REGELN.beideGueltig(v()));
  test('[Doppel·' + name + '·nur klassisch] ein geändertes Byte der ML-DSA-Signatur: abgelehnt', () => REGELN.nurKlassisch(v()));
  test('[Doppel·' + name + '·nur ML-DSA] ein geändertes Byte der Ed25519-Signatur: abgelehnt', () => REGELN.nurMlDsa(v()));
  test('[Doppel·' + name + '·abgestreift] Kompaktform unter einem Paar-kid oder nur eine Signatur: abgelehnt', () => REGELN.abgestreift(v()));

  test('[Doppel·' + name + '·Form] dritte Signatur, kid doppelt, ungeschützter Kopf, crit, ohne kid, geänderte Nutzlast: abgelehnt', async () => {
    const faelle = [
      [doppel({ signaturen: (a, b) => [a, b, a] }).text, 'doppel-anzahl'],
      [doppel({ pqKopf: { kid: ED } }).text, 'doppel-kid-doppelt'],
      [doppel({ signaturen: (a, b) => [a, { ...b, header: { kid: PQ } }] }).text, 'doppel-kopf-ungeschuetzt'],
      [doppel({ pqKopf: { crit: ['b64'], b64: false } }).text, 'doppel-crit-unbekannt'],
      [doppel({ edKopf: { kid: undefined } }).text, 'doppel-kid-fehlt'],
      [doppel({ nutzlast: b64u(vc({ anbieterName: 'Andere' })) }).text, null],
      [JSON.stringify({ payload: b64u(vc()), signatures: [], weiteres: 1 }), 'doppel-form'],
      ['{kein json', 'doppel-json-unlesbar'],
    ];
    for (const [text, grund] of faelle) {
      const r = await pruef(v(), text);
      assert.equal(r.gueltig, false, text.slice(0, 80));
      if (grund) assert.equal(r.grund, grund, text.slice(0, 80));
    }
  });

  test('[Doppel·' + name + '·alg-Kopf] ein alg im Kopf, der nicht der des Ankers ist: abgelehnt vor jeder Signaturprüfung', async () => {
    assert.equal((await pruef(v(), doppel({ edKopf: { alg: 'EdDSA' } }).text)).grund, 'anker-alg');
    assert.equal((await pruef(v(), doppel({ pqKopf: { alg: 'ML-DSA-87' } }).text)).grund, 'anker-alg');
  });

  test('[Doppel·' + name + '·Widerruf] je Anker: Widerruf, nurPruefenBis und gueltigBis lassen das Zertifikat fallen', async () => {
    for (const kid of [ED, PQ]) {
      const r = await pruef(v(), doppel().text, { ankerWiderrufen: [kid] });
      assert.equal(r.gueltig, false); assert.equal(r.grund, 'anker-widerrufen'); assert.equal(r.widerrufen, true);
    }
    const bis = { nurPruefenBis: '2026-12-03' };
    assert.equal((await pruef(v(), doppel().text, { ankerSatz: satz(null, bis) })).grund, 'anker-nur-pruefend-abgelaufen');
    assert.equal((await pruef(v(), doppel().text, { ankerSatz: satz(bis, null) })).grund, 'anker-nur-pruefend-abgelaufen');
    const ende = { gueltigBis: '2026-12-01' };
    assert.equal((await pruef(v(), doppel().text, { ankerSatz: satz(null, ende) })).grund, 'anker-nach-ende-ausgestellt');
    assert.equal((await pruef(v(), doppel().text, { ankerSatz: satz(ende, null) })).grund, 'anker-nach-ende-ausgestellt');
    assert.equal((await pruef(v(), doppel().text, { ankerSatz: satz(null, { gueltigBis: '2026-12-31' }) })).gueltig, true);
  });

  test('[Doppel·' + name + '·Paar] zwei Anker, die einander nicht als Paar nennen, oder zwei klassische: abgelehnt', async () => {
    assert.equal((await pruef(v(), doppel().text, { ankerSatz: satz(null, { paar: 'anderer' }) })).grund, 'doppel-kein-paar');
    const zweiKlassisch = satz(null, { alg: 'Ed25519', jwk: { ...edJwk(edNeu), alg: 'Ed25519' } });
    const t = doppel({ pqKopf: { alg: 'Ed25519' }, signaturen: (a) => [a, { ...signatur({ alg: 'Ed25519', typ: 'vc+jwt', kid: PQ }, b64u(vc()), edNeu.privateKey) }] }).text;
    assert.equal((await pruef(v(), t, { ankerSatz: zweiKlassisch })).grund, 'doppel-kein-paar');
  });

  test('[Doppel·' + name + '·Schlüsselform] der ML-DSA-Anker nur als AKP/ML-DSA-65 ohne privaten Teil (RFC 9964)', async () => {
    for (const jwk of [{ ...PQ_JWK, priv: 'AAAA' }, { ...PQ_JWK, kty: 'OKP' }, { ...PQ_JWK, alg: 'ML-DSA-44' }, { kty: 'AKP', alg: 'ML-DSA-65' }]) {
      const r = await pruef(v(), doppel().text, { ankerSatz: satz(null, { jwk }) });
      assert.equal(r.gueltig, false, JSON.stringify(Object.keys(jwk)));
      assert.equal(r.grund, 'doppel-mldsa-ungueltig');
    }
  });

  test('[Doppel·' + name + '·Ablauf] abgelaufen gilt nur bei gültiger ML-DSA-Signatur; eine gefälschte meldet kein „abgelaufen“', async () => {
    const alt = vc({ expirationDate: '2026-12-04T00:00:00Z' });
    const echt = await pruef(v(), doppel({ vc: alt }).text);
    assert.equal(echt.gueltig, false); assert.equal(echt.abgelaufen, true);
    const falsch = await pruef(v(), doppel({ vc: alt, pqKippen: true }).text);
    assert.equal(falsch.gueltig, false); assert.equal(falsch.abgelaufen, false); assert.equal(falsch.vorGueltigkeit, false);
  });

  test('[Doppel·' + name + '·Ablauf·beide Gründe] klassisch abgelaufen + ML-DSA ungültig: beide Gründe sichtbar, „abgelaufen“ zählt nicht als echt', async () => {
    const falsch = await pruef(v(), doppel({ vc: vc({ expirationDate: '2026-12-04T00:00:00Z' }), pqKippen: true }).text);
    assert.equal(falsch.gueltig, false);
    assert.equal(falsch.gruende.length, 2, JSON.stringify(falsch.gruende));
    assert.equal(falsch.gruende[0], 'doppel-mldsa-ungueltig');
    assert.match(falsch.gruende[1], /^jws-abgelaufen:2026-12-04/);
    assert.match(falsch.grund, /^doppel-mldsa-ungueltig,jws-abgelaufen:2026-12-04/);
    assert.equal(falsch.klassischAbgelaufen, true);
    assert.equal(falsch.abgelaufen, false, 'die Wege für echte, abgelaufene Zertifikate sehen kein „abgelaufen“');
    const spaet = await pruef(v(), doppel({ vc: vc({ validFrom: '2099-01-01T00:00:00Z' }), pqKippen: true }).text);
    assert.match(spaet.grund, /^doppel-mldsa-ungueltig,jws-noch-nicht-gueltig:/);
    assert.equal(spaet.klassischVorGueltigkeit, true); assert.equal(spaet.vorGueltigkeit, false);
    const nurPq = await pruef(v(), doppel({ pqKippen: true }).text);
    assert.equal(nurPq.grund, 'doppel-mldsa-ungueltig', 'gilt die klassische Hälfte, bleibt der Grund wie bisher');
    assert.equal(JSON.stringify(nurPq.gruende), '["doppel-mldsa-ungueltig"]');   // Array aus dem vm-Kontext der Träger
  });

  test('[Doppel·' + name + '·Bestand] ein v2-Zertifikat in Kompaktform gilt weiter, solange v2 gilt', async () => {
    const kopf = b64u({ alg: 'EdDSA', typ: 'vc+jwt', kid: V2 });
    const nutzlast = b64u(vc());
    const kompakt = kopf + '.' + nutzlast + '.' + crypto.sign(null, Buffer.from(kopf + '.' + nutzlast), edAlt.privateKey).toString('base64url');
    const r = await pruef(v(), kompakt);
    assert.equal(r.gueltig, true, r.grund); assert.equal(r.ankerKid, V2);
  });
}

/* ── Rückfall: ohne ML-DSA in WebCrypto prüft die eingebettete Bibliothek ───────────────────────────────────────── */
const BLOCK_TAG = '<script type="module" id="noble_mldsa65_VivodepotInline">';
function blockGrenzen(html) {
  const a = html.indexOf(BLOCK_TAG);
  if (a < 0) return null;
  const s = a + BLOCK_TAG.length;
  const e = html.indexOf('</script>', s);
  return { a, s, e, ende: e + '</script>'.length };
}
const quelle = (html, name) => { const m = new RegExp('^(async )?function ' + name + '\\(', 'm').exec(html); return html.slice(m.index, html.indexOf('\n}\n', m.index) + 2); };

function rueckfallKontext(html, mitBibliothek) {
  const ohneMlDsa = { subtle: { importKey: async () => { throw new Error('NotSupportedError'); }, verify: async () => { throw new Error('nicht erreicht'); } } };
  // Eigene Bauformen des Kontexts (Uint8Array, Object): die Bibliothek prüft Argumente auf ihre eigenen Typen.
  const ctx = vm.createContext({ crypto: ohneMlDsa, atob });
  if (mitBibliothek) { const g = blockGrenzen(html); vm.runInContext('(function () {' + html.slice(g.s, g.e) + '})();', ctx); }
  vm.runInContext(quelle(html, '_jwsB64uToBytes') + quelle(html, '_mlDsaVerifizieren'), ctx);
  return ctx;
}
test('[Doppel·Rückfall] ohne ML-DSA in WebCrypto prüft die eingebettete Bibliothek je Träger; ohne beide wird abgebrochen', async () => {
  const msg = Buffer.from('geschuetzt.nutzlast');
  const sig = crypto.sign(null, msg, pq.privateKey);
  const falsch = Buffer.from(sig); falsch[100] ^= 1;
  for (const d of TRAEGER) {
    const ctx = rueckfallKontext(TEXT[d], true);
    const U8 = vm.runInContext('Uint8Array', ctx);
    const jwk = vm.runInContext('(' + JSON.stringify(PQ_JWK) + ')', ctx);
    const f = (s) => vm.runInContext('_mlDsaVerifizieren', ctx)(jwk, U8.from(s), U8.from(msg));
    assert.equal(await f(sig), true, d);
    assert.equal(await f(falsch), false, d);
    const ohne = rueckfallKontext(TEXT[d], false);
    const U8o = vm.runInContext('Uint8Array', ohne);
    await assert.rejects(vm.runInContext('_mlDsaVerifizieren', ohne)(jwk, U8o.from(sig), U8o.from(msg)), /ml-dsa-nicht-verfuegbar/, d);
  }
});

/* ── Nach außen geht nur verify (Bedingung zum Wort für die Grundlinie sign, 05.12.2026) ─────────────────────────
   Der Block ist ein Modul-Skript: seine Bindungen (__vdpq_N, ml_dsa65 mit sign und keygen) sind nicht global. Er setzt genau
   eine globale Eigenschaft, vdNobleMlDsa65, eingefroren, nur mit verify. Außerhalb des Blocks nennt kein Code eine Bindung der
   Bibliothek, und vdNobleMlDsa65 steht genau einmal, im Rückfall von _mlDsaVerifizieren. */
async function nurVerifyBefunde(html) {
  const f = [];
  const g = blockGrenzen(html);
  if (!g) return ['Block fehlt'];
  if (html.indexOf(BLOCK_TAG, g.ende) >= 0) f.push('Block steht mehr als einmal');
  const aussen = html.slice(0, g.a) + html.slice(g.ende);
  if (/__vdpq_|\bml_dsa(44|65|87)\b|_crystals|\bkeygen\b/.test(aussen)) f.push('außerhalb des Blocks wird eine Bindung der Bibliothek genannt');
  const nennungen = aussen.match(/vdNobleMlDsa65/g) || [];
  if (nennungen.length !== 1 || !aussen.includes('const noble = globalThis.vdNobleMlDsa65;')) f.push('vdNobleMlDsa65 außerhalb nicht genau einmal im Rückfall');
  const ctx = vm.createContext({});
  const vorher = new Set(Object.getOwnPropertyNames(vm.runInContext('globalThis', ctx)));
  vm.runInContext('(function () {' + html.slice(g.s, g.e) + '})();', ctx);
  const neu = Object.getOwnPropertyNames(vm.runInContext('globalThis', ctx)).filter((n) => !vorher.has(n));
  if (JSON.stringify(neu) !== '["vdNobleMlDsa65"]') f.push('neue globale Eigenschaften: ' + neu.join(', '));
  const d = vm.runInContext("Object.getOwnPropertyDescriptor(globalThis, 'vdNobleMlDsa65')", ctx);
  if (!d || d.writable !== false || d.configurable !== false) f.push('vdNobleMlDsa65 ist überschreibbar');
  else {
    if (JSON.stringify(Object.getOwnPropertyNames(d.value)) !== '["verify"]') f.push('nach außen mehr als verify: ' + Object.getOwnPropertyNames(d.value).join(', '));
    if (!Object.isFrozen(d.value)) f.push('vdNobleMlDsa65 ist nicht eingefroren');
  }
  return f;
}
test('[Doppel·nur verify] je Träger: außerhalb des Blocks erreicht kein Code sign oder keygen der Bibliothek', async () => {
  for (const d of TRAEGER) assert.deepEqual(await nurVerifyBefunde(TEXT[d]), [], d);
});
test('[Doppel·nur verify·Rot-Beweis] sign nach außen, eine Bindung außerhalb, ein globales Leck, ein zweiter Zugriff: rot', async () => {
  const k = TEXT['vivodepot.html'];
  const g = blockGrenzen(k);
  const block = k.slice(g.s, g.e);
  const n = /__vdpq_(\d+)\.ml_dsa65\.verify/.exec(block)[1];
  const mitSign = block.replace('verify: (sig, msg, pub) => __vdpq_' + n + '.ml_dsa65.verify(sig, msg, pub) }',
    'verify: (sig, msg, pub) => __vdpq_' + n + '.ml_dsa65.verify(sig, msg, pub), sign: __vdpq_' + n + '.ml_dsa65.sign }');
  assert.notEqual(mitSign, block, 'Vorbedingung: Ersetzung greift');
  const faelle = {
    'sign nach außen': k.slice(0, g.s) + mitSign + k.slice(g.e),
    'Bindung außerhalb': k.replace('<script type="module" id="noble_ed25519_VivodepotInline">', '<script>window.x = __vdpq_' + n + ';</script>\n$&'),
    'globales Leck': k.slice(0, g.s) + block + 'globalThis.leck = __vdpq_' + n + ';\n' + k.slice(g.e),
    'zweiter Zugriff': k.replace('const noble = globalThis.vdNobleMlDsa65;', 'const noble = globalThis.vdNobleMlDsa65; const zweit = globalThis.vdNobleMlDsa65;'),
  };
  for (const [name, text] of Object.entries(faelle)) {
    assert.notEqual(text, k, 'Vorbedingung: ' + name);
    assert.notDeepEqual(await nurVerifyBefunde(text), [], name);
  }
});

/* ── Rot-Beweise der Regeln: am veränderten Träger fallen die Proben ───────────────────────────────────────────── */
function lesenMit(alt, neu) {
  const t = TEXT['vivodepot-lesen.html'];
  assert.equal(t.split(alt).length, 2, 'Vorbedingung: genau eine Stelle — ' + alt);
  return ladeLesen({ html: t.replace(alt, () => neu) }).V;
}
test('[Doppel·Rot-Beweis] „eine reicht“ statt „beide“: nur klassisch und nur ML-DSA fallen', async () => {
  const V = lesenMit('res.gueltig = beide.every((g) => g);', 'res.gueltig = beide.some((g) => g);');
  await assert.rejects(REGELN.nurKlassisch(V));
  await assert.rejects(REGELN.nurMlDsa(V));
  await REGELN.beideGueltig(V);
});
test('[Doppel·Rot-Beweis] paarPflicht aus: abgestreift fällt', async () => {
  const V = lesenMit("  if (wahl.eintrag.paarPflicht) return { gueltig: false, grund: 'anker-paar-pflicht', header, nutzlast: null };\n", '');
  await assert.rejects(REGELN.abgestreift(V));
});
test('[Doppel·Rot-Beweis] ein geändertes Byte in einer Kopie der Prüfregel macht pruefeHuelle rot', () => {
  const SEITEN = [...TRAEGER, 'vivodepot-vc-issuer.html', 'vivodepot-schluessel-teilen.html'];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doppelsignatur-'));
  try {
    fs.copyFileSync(path.join(REPO, P.PORT_VERBATIM), path.join(dir, P.PORT_VERBATIM));
    for (const s of SEITEN) fs.copyFileSync(path.join(REPO, s), path.join(dir, s));
    assert.deepEqual(P.pruefeHuelle(dir).fehler, [], 'Positivkontrolle: die unveränderte Kopie ist grün');
    const studio = path.join(dir, 'vivodepot-studio.html');
    const t = fs.readFileSync(studio, 'utf8');
    const alt = "if (j.signaturen.length !== 2) { r.grund = 'doppel-anzahl'; return r; }";
    assert.equal(t.split(alt).length, 2, 'Vorbedingung: genau eine Stelle');
    fs.writeFileSync(studio, t.replace(alt, "if (j.signaturen.length !== 3) { r.grund = 'doppel-anzahl'; return r; }"));
    const fehler = P.pruefeHuelle(dir).fehler;
    assert.ok(fehler.some((x) => x.includes('verifiziereDoppelsignatur')), fehler.join('\n'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
