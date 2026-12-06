'use strict';
/* tools/pqc-hybrid-pruefstand.js: rechnet MLKEM768-P256 und das HPKE-Gerüst, meldet jede Abweichung und überspringt nichts
   (U2-ADR-486, Punkt 4 und 6). Die Testvektoren des Entwurfs liegen nicht im Repo; die Probe läuft gegen die eigene Fixture. */
const test = require('node:test');
const { after } = test;
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const WERKZEUG = path.join(__dirname, '..', 'tools', 'pqc-hybrid-pruefstand.js');
const FIXTURES = path.join(__dirname, '..', 'tools', 'pqc-hybrid-pruefstand-fixtures');
const W = require(WERKZEUG);

const lauf = (...a) => spawnSync(process.execPath, [WERKZEUG, ...a], { encoding: 'utf8' });
const angelegt = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pqc-hybrid-')); angelegt.push(d); return d; };
after(() => { for (const d of angelegt) fs.rmSync(d, { recursive: true, force: true }); });
const fixture = () => JSON.parse(fs.readFileSync(path.join(FIXTURES, 'hybrid-mlkem768-p256.json'), 'utf8'));
const kipp = (hex) => (hex[0] === '0' ? '1' : '0') + hex.slice(1);
const datei = (v) => { const f = path.join(tmp(), 'v.json'); fs.writeFileSync(f, JSON.stringify(v)); return f; };
const ableiten = (s, n) => require('node:crypto').createHash('shake256', { outputLength: n }).update(`vd-pqc-fixture:${s}`).digest();

/* Ein Vektor in der Form des Entwurfs (ikmR, skRm, ikmE), gebaut aus der eigenen Fixture. ikmE ist ein Platzhalter:
   node:crypto kann damit nicht einkapseln, die Ersatzbibliothek gibt enc und shared_secret dazu zurück. */
const IKME = 'ee'.repeat(160);
function fremderVektor() {
  const v = fixture().vektoren[0];
  const ikmR = ableiten(v.etikett, 32);
  const w = { ...v, ikmR: ikmR.toString('hex'), skRm: W.saatAusIkm(ikmR).toString('hex'), ikmE: IKME };
  delete w.etikett;
  return w;
}

/* Stellt die Schnittstelle von @noble/post-quantum (hybrid.js, ml_kem768_p256) über das Werkzeug selbst nach, ohne die
   Bibliothek zu laden. Einkapseln mit festem Zufall gibt enc und shared_secret des Vektors zurück. */
function ersatzBibliothek(v, fehler) {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(d, 'hybrid.js'), `import { createRequire } from 'node:module';
const W = createRequire(import.meta.url)(${JSON.stringify(WERKZEUG)});
const u = W.umsetzungNode();
const enc = Buffer.from('${v.enc}', 'hex'); const ss = Buffer.from('${v.shared_secret}', 'hex');
export const ml_kem768_p256 = {
 keygen(s) { return { publicKey: u.schluessel(Buffer.from(s)), secretKey: s }; },
 decapsulate(c, s) { const k = u.entkapseln(Buffer.from(s), Buffer.from(c));${fehler === 'ss' ? ' k[0] ^= 1;' : ''} return k; },
 encapsulate(pk, r) { if (Buffer.from(r).toString('hex') !== '${IKME}') throw new Error('anderer Zufall');
  const c = Buffer.from(enc);${fehler === 'enc' ? ' c[0] ^= 1;' : ''} return { cipherText: c, sharedSecret: ss }; },
};\n`);
  return d;
}

test('[pqc-hybrid-pruefstand] ohne Argument: die eigene Fixture ist ganz gerechnet, keine Abweichung', () => {
  const r = lauf();
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /80\/1\/1: \d+ gerechnet, 0 Abweichungen/);
  assert.match(r.stdout, /80\/16\/2: \d+ gerechnet, 0 Abweichungen/);
});

test('[pqc-hybrid-pruefstand·Rot-Beweis] ein gekipptes Bit im enc lässt das Entkapseln abweichen', () => {
  const f = fixture();
  f.vektoren[0].enc = kipp(f.vektoren[0].enc);
  const r = lauf('--hybrid-vektoren', datei(f));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /ABWEICHUNG 80\/1\/1 Decap shared_secret: weicht ab/);
});

test('[pqc-hybrid-pruefstand·Rot-Beweis] ein gekipptes Bit in einem ct, im key oder in einem Export wird gemeldet', () => {
  for (const [feld, muster] of [['ct', /Seal 1: weicht ab/], ['key', /Schlüsselplan .*: weicht ab/], ['exp', /Export 0: weicht ab/]]) {
    const f = fixture();
    const v = f.vektoren[1];
    if (feld === 'ct') v.encryptions[1].ct = kipp(v.encryptions[1].ct);
    if (feld === 'key') v.key = kipp(v.key);
    if (feld === 'exp') v.exports[0].exported_value = kipp(v.exports[0].exported_value);
    const r = lauf('--hybrid-vektoren', datei(f));
    assert.strictEqual(r.status, 1, feld);
    assert.match(r.stdout, muster, feld);
  }
});

test('[pqc-hybrid-pruefstand] node:crypto meldet das Einkapseln mit festem ikmE als nicht rechenbar, sonst stimmt alles', () => {
  const r = lauf('--hybrid-vektoren', datei([fremderVektor()]));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.deepStrictEqual(r.stdout.split('\n').filter((z) => z.startsWith('ABWEICHUNG')),
    ['ABWEICHUNG 80/1/1 EncapDerand enc und shared_secret: nicht-rechenbar']);
  assert.match(r.stdout, /^80\/1\/1: \d+ gerechnet, 1 Abweichungen$/m);
});

test('[pqc-hybrid-pruefstand] --bibliothek rechnet den KEM über die Schnittstelle der Bibliothek, auch mit festem ikmE', () => {
  const v = fremderVektor();
  const r = lauf('--bibliothek', ersatzBibliothek(v), '--hybrid-vektoren', datei([v]));
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /KEM: @noble\/post-quantum/);
});

test('[pqc-hybrid-pruefstand·Rot-Beweis] eine Bibliothek, die falsch einkapselt oder entkapselt, fällt durch', () => {
  const v = fremderVektor();
  for (const [fehler, muster] of [['enc', /EncapDerand .*: weicht ab/], ['ss', /Decap shared_secret: weicht ab/]]) {
    const r = lauf('--bibliothek', ersatzBibliothek(v, fehler), '--hybrid-vektoren', datei([v]));
    assert.strictEqual(r.status, 1, fehler);
    assert.match(r.stdout, muster, fehler);
  }
});

test('[pqc-hybrid-pruefstand·Rot-Beweis] ein fehlendes Pflichtfeld ist nicht rechenbar und zählt als Abweichung', () => {
  const ohne = (o, f) => { const k = { ...o }; delete k[f]; return k; };
  for (const [v, feld] of [[ohne(fremderVektor(), 'ikmE'), 'ikmE'], [ohne(fixture().vektoren[0], 'info'), 'info'],
    [{ ...fixture().vektoren[0], exports: [] }, 'encryptions/exports leer']]) {
    const r = lauf('--hybrid-vektoren', datei([v]));
    assert.strictEqual(r.status, 1, feld);
    assert.match(r.stdout, new RegExp(`Pflichtfelder: nicht-rechenbar \\(fehlt: ${feld.replace('/', '\\/')}\\)`), feld);
  }
});

test('[pqc-hybrid-pruefstand] ohne Vektor mit kem_id 80 ist kein Erfolg; andere KEMs werden nur gezählt', () => {
  const r = lauf('--hybrid-vektoren', datei([{ ...fixture().vektoren[0], kem_id: 0x0041 }]));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /andere KEMs \(nicht Gegenstand\): 1 Vektoren/);
  assert.match(r.stdout, /0 Abweichungen von 0 Fällen/);
});

test('[pqc-hybrid-pruefstand] RandomScalar verwirft 0 und Werte ab der Gruppenordnung (concrete-hybrid-kems-03 §3.1.1)', () => {
  const null32 = Buffer.alloc(32);
  const gross = Buffer.alloc(32, 0xff);
  const eins = Buffer.concat([Buffer.alloc(31), Buffer.from([1])]);
  assert.deepStrictEqual(W.randomScalar(Buffer.concat([null32, gross, eins, gross])), eins);
  assert.throws(() => W.randomScalar(Buffer.concat([null32, gross, gross, gross])), /Verwerfen erschöpft/);
});

/* Die Fixture trägt ein Etikett statt ikmR und kein privates Material. Kern und Lese-App laden weder das Werkzeug noch einen
   KEM aus der Bibliothek ('ml_kem'); den Paketnamen dürfen sie tragen, weil der ML-DSA-Teil eingebettet wird. */
const PRIVAT_FELDER = ['ikmR', 'skRm', 'ikmE', 'seed', 'sk'];
const privatInFixture = (f) => f.vektoren.flatMap((v, i) => PRIVAT_FELDER.filter((n) => v[n] !== undefined).map((n) => `${i}:${n}`));

test('[pqc-hybrid-pruefstand·Testschlüssel] die Fixture ist eigen und trägt kein privates Material', () => {
  assert.deepStrictEqual(fs.readdirSync(FIXTURES), ['hybrid-mlkem768-p256.json']);
  const f = fixture();
  assert.match(f.herkunft, /Keine fremden Vektoren/);
  assert.deepStrictEqual(privatInFixture(f), []);
  for (const n of ['vivodepot.html', 'vivodepot-lesen.html']) {
    const t = fs.readFileSync(path.join(__dirname, '..', n), 'utf8');
    assert.ok(!t.includes('pqc-hybrid-pruefstand') && !t.includes('ml_kem'), n);
  }
});

test('[pqc-hybrid-pruefstand·Testschlüssel·Rot-Beweis] ein skRm oder ikmR in der Fixture wird erkannt', () => {
  const f = fixture();
  f.vektoren[1].skRm = '00';
  f.vektoren[0].ikmR = '00';
  assert.deepStrictEqual(privatInFixture(f), ['0:ikmR', '1:skRm']);
});

/* Die Kern-Prüfung dieser Probe und der Probe tests/pqc-pruefstand.test.js, aus dem Quelltext gelesen und auf Beispieltexte
   angewandt: ein KEM im Kern fällt durch, ein eingebettetes ML-DSA mit Paketnamen im Kommentar nicht. */
function kernPruefungen() {
  return ['pqc-hybrid-pruefstand.test.js', 'pqc-pruefstand.test.js'].map((n) => {
    const q = fs.readFileSync(path.join(__dirname, n), 'utf8');
    const m = q.match(/assert\.ok\((!t\.includes\('pqc-[a-z-]+'\) && !t\.includes\('[^']+'\)), [nf]\);/);
    assert.ok(m, n);
    return [n, new Function('t', `return ${m[1]};`)];
  });
}

test('[pqc-hybrid-pruefstand·Kern·Rot-Beweis] ml_kem im Kern macht beide Proben rot, eingebettetes ML-DSA nicht', () => {
  const pruefungen = kernPruefungen();
  assert.strictEqual(pruefungen.length, 2);
  for (const [n, ok] of pruefungen) {
    assert.strictEqual(ok('<script>const k = ml_kem768.encapsulate(ek);</script>'), false, n);
    assert.strictEqual(ok('<script>/* aus @noble/post-quantum */ const s = ml_dsa65.verify(sig, msg, pk);</script>'), true, n);
    assert.strictEqual(ok(`<script>/* tools/${n.replace('.test.js', '.js')} */</script>`), false, n);
  }
});
