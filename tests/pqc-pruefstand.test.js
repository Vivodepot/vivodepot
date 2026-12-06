'use strict';
/* tools/pqc-pruefstand.js: rechnet richtig, meldet jede Abweichung und überspringt nichts (U2-ADR-486, Punkt 6). */
const test = require('node:test');
const { after } = test;
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const WERKZEUG = path.join(__dirname, '..', 'tools', 'pqc-pruefstand.js');
const FIXTURES = path.join(__dirname, '..', 'tools', 'pqc-pruefstand-fixtures');

const lauf = (...a) => spawnSync(process.execPath, [WERKZEUG, ...a], { encoding: 'utf8' });
const angelegt = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pqc-pruefstand-')); angelegt.push(d); return d; };
after(() => { for (const d of angelegt) fs.rmSync(d, { recursive: true, force: true }); });
const lesen = (n) => JSON.parse(fs.readFileSync(path.join(FIXTURES, n), 'utf8'));
const kipp = (hex) => (hex[0] === '0' ? '1' : '0') + hex.slice(1);

function ordnerMit(name, v) {
  const d = tmp();
  fs.writeFileSync(path.join(d, name), JSON.stringify(v));
  return d;
}

/* Stellt die Schnittstelle von @noble/post-quantum über node:crypto nach, ohne die Bibliothek zu laden. */
function ersatzBibliothek(fehler, mitHashes) {
  const d = tmp();
  if (mitHashes) {
    const h = path.join(d, 'node_modules', '@noble', 'hashes');
    fs.mkdirSync(h, { recursive: true });
    fs.writeFileSync(path.join(h, 'package.json'), '{"type":"module"}');
    fs.writeFileSync(path.join(h, 'sha2.js'), "import crypto from 'node:crypto';\nexport const sha256=(m)=>crypto.createHash('sha256').update(m).digest();\n");
    fs.writeFileSync(path.join(h, 'sha3.js'), 'export {};\n');
    fs.writeFileSync(path.join(d, 'utils.js'), 'export const getMessagePrehash=(h,m,c)=>Buffer.concat([Buffer.from([1,c.length]),Buffer.from(c),Buffer.from(h(m))]);\n');
  }
  fs.writeFileSync(path.join(d, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(d, 'hybrid.js'), "import './ml-kem.js';\n");
  fs.writeFileSync(path.join(d, 'ml-kem.js'), `import crypto from 'node:crypto';
const t='ml-kem-768';
export const ml_kem768={
 keygen(s){const k=crypto.createPrivateKey({key:Buffer.from(s),format:'raw-seed',asymmetricKeyType:t});
  const p=crypto.createPublicKey(k).export({format:'raw-public'});${fehler === 'ek' ? 'p[0]^=1;' : ''}return {publicKey:p,secretKey:s};},
 decapsulate(c,s){return crypto.decapsulate(crypto.createPrivateKey({key:Buffer.from(s),format:'raw-seed',asymmetricKeyType:t}),c);},
 encapsulate(ek,m){const h=(a,b)=>crypto.createHash('shake256',{outputLength:32}).update(Buffer.concat([Buffer.from(a),Buffer.from(b)])).digest();
  const c=h(ek,m);${fehler === 'c' ? 'c[0]^=1;' : ''}return {cipherText:c,sharedSecret:h(m,ek)};},
};\n`);
  fs.writeFileSync(path.join(d, 'ml-dsa.js'), `import crypto from 'node:crypto';
const t='ml-dsa-65';
export const ml_dsa65={
 keygen(s){const k=crypto.createPrivateKey({key:Buffer.from(s),format:'raw-seed',asymmetricKeyType:t});
  return {publicKey:crypto.createPublicKey(k).export({format:'raw-public'}),secretKey:s};},
 verify(sig,m,p,o){const key=crypto.createPublicKey({key:Buffer.from(p),format:'raw-public',asymmetricKeyType:t});
  return crypto.verify(null,m,{key,context:o&&o.context},sig);},
 internal:{verify(sig,m,p,o){return ersatz(Buffer.from(o&&o.externalMu?'mu':'m'),m).equals(Buffer.from(sig));}},
};
const ersatz=(a,b)=>crypto.createHash('sha256').update(Buffer.concat([a,Buffer.from(b)])).digest();\n`);
  return d;
}

test('[pqc-pruefstand] ohne Argument: alle Fixtures gerechnet, keine Abweichung', () => {
  const r = lauf();
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /pqc-pruefstand: 0 Abweichungen von 9 Fällen \(Umsetzung: node:crypto\)/);
  for (const z of ['ML-KEM-768 keyGen', 'ML-KEM-768 decap', 'ML-DSA-65 keyGen', 'ML-DSA-65 sigVer']) assert.ok(r.stdout.includes(z), z);
});

test('[pqc-pruefstand·Rot-Beweis] ein gekipptes Bit im erwarteten ek wird gemeldet', () => {
  const v = lesen('ml-kem-768-keygen.json');
  v.testGroups[0].tests[1].ek = kipp(v.testGroups[0].tests[1].ek);
  const r = lauf('--vektoren', ordnerMit('a.json', v));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /ABWEICHUNG .*Fall 2: weicht ab/);
});

test('[pqc-pruefstand·Rot-Beweis] ein gekipptes Bit im gemeinsamen Schlüssel wird gemeldet', () => {
  const v = lesen('ml-kem-768-decap.json');
  v.testGroups[0].tests[0].k = kipp(v.testGroups[0].tests[0].k);
  const r = lauf('--vektoren', ordnerMit('a.json', v));
  assert.strictEqual(r.status, 1, r.stdout);
});

test('[pqc-pruefstand·Rot-Beweis] eine gefälschte Signatur, die als gültig erwartet ist, wird gemeldet', () => {
  const v = lesen('ml-dsa-65-sigver.json');
  v.testGroups[0].tests[0].signature = kipp(v.testGroups[0].tests[0].signature);
  const r = lauf('--vektoren', ordnerMit('a.json', v));
  assert.strictEqual(r.status, 1, r.stdout);
});

test('[pqc-pruefstand] die falsche Signatur der Fixture gilt als abzulehnen', () => {
  const f = lesen('ml-dsa-65-sigver.json').testGroups[0].tests.find((t) => t.testPassed === false);
  assert.ok(f, 'Fall mit testPassed false fehlt');
});

test('[pqc-pruefstand] ein leerer Ordner ist kein Erfolg', () => {
  const r = lauf('--vektoren', tmp());
  assert.strictEqual(r.status, 1, r.stdout);
});

test('[pqc-pruefstand] ein unbekanntes Verfahren wird nicht übersprungen', () => {
  const r = lauf('--vektoren', ordnerMit('a.json', { mode: 'keyGen', testGroups: [{ tgId: 1, parameterSet: 'ML-XYZ', tests: [{ tcId: 1 }] }] }));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /nicht-rechenbar/);
});

test('[pqc-pruefstand] node:crypto meldet einen Fall mit erweitertem dk als nicht rechenbar', () => {
  const r = lauf('--vektoren', ordnerMit('a.json', { mode: 'decap', testGroups: [{ tgId: 1, parameterSet: 'ML-KEM-768', tests: [{ tcId: 1, dk: 'aa', c: 'bb', k: 'cc' }] }] }));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /nicht-rechenbar/);
});

test('[pqc-pruefstand] eine HashML-DSA-Gruppe wird nicht als gerechnet gezählt', () => {
  const v = lesen('ml-dsa-65-sigver.json');
  v.testGroups[0].preHash = 'preHash';
  const r = lauf('--vektoren', ordnerMit('a.json', v));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /nicht-rechenbar/);
});

test('[pqc-pruefstand] --bibliothek rechnet über die Schnittstelle der Bibliothek und misst die Größe', () => {
  const r = lauf('--bibliothek', ersatzBibliothek());
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Umsetzung: @noble\/post-quantum/);
  const m = r.stdout.match(/Größe: (\d+) Bytes in (\d+) Dateien/);
  assert.ok(m && Number(m[1]) > 0 && Number(m[2]) === 3, r.stdout);
});

test('[pqc-pruefstand·Rot-Beweis] eine Bibliothek, die falsch rechnet, fällt durch', () => {
  const r = lauf('--bibliothek', ersatzBibliothek('ek'));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /ML-KEM-768 keyGen/);
});

test('[pqc-pruefstand] Fixtures sind eigene, und Kern und Lese-App laden weder Werkzeug noch einen KEM der Bibliothek (ml_kem)', () => {
  for (const n of FIXTURE_NAMEN) {
    assert.match(lesen(n).herkunft, /Keine fremden Vektoren/, n);
  }
  for (const f of ['vivodepot.html', 'vivodepot-lesen.html']) {
    const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!t.includes('pqc-pruefstand') && !t.includes('ml_kem'), f);
  }
});

/* Einkapseln mit festem m (ACVP encapDecap, function encapsulation). Die Ersatzbibliothek rechnet c und k als SHAKE256
   über ek und m; das prüft den Weg des Werkzeugs, nicht ML-KEM selbst. */
const shake = (a, b) => require('node:crypto').createHash('shake256', { outputLength: 32 }).update(Buffer.concat([Buffer.from(a, 'hex'), Buffer.from(b, 'hex')])).digest('hex');
function einkapselVektor() {
  const ek = 'ab'.repeat(16); const m = 'cd'.repeat(32);
  return { algorithm: 'ML-KEM', mode: 'encapDecap', testGroups: [{ tgId: 1, parameterSet: 'ML-KEM-768', function: 'encapsulation',
    tests: [{ tcId: 1, ek, m, c: shake(ek, m), k: shake(m, ek) }] }] };
}

test('[pqc-pruefstand] Einkapseln mit festem m: die Bibliothek rechnet c und k', () => {
  const r = lauf('--bibliothek', ersatzBibliothek(), '--vektoren', ordnerMit('a.json', einkapselVektor()));
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ML-KEM-768 encapDecap encapsulation: 1 gerechnet, 0 Abweichungen/);
});

test('[pqc-pruefstand·Rot-Beweis] Einkapseln: ein gekipptes Bit im erwarteten k oder im gerechneten c wird gemeldet', () => {
  const v = einkapselVektor();
  v.testGroups[0].tests[0].k = kipp(v.testGroups[0].tests[0].k);
  const r1 = lauf('--bibliothek', ersatzBibliothek(), '--vektoren', ordnerMit('a.json', v));
  assert.strictEqual(r1.status, 1, r1.stdout);
  assert.match(r1.stdout, /encapsulation .*Fall 1: weicht ab/);
  const r2 = lauf('--bibliothek', ersatzBibliothek('c'), '--vektoren', ordnerMit('a.json', einkapselVektor()));
  assert.strictEqual(r2.status, 1, r2.stdout);
});

test('[pqc-pruefstand] Einkapseln ohne Bibliothek ist nicht rechenbar und zählt als Abweichung', () => {
  const r = lauf('--vektoren', ordnerMit('a.json', einkapselVektor()));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /encapsulation .*nicht-rechenbar/);
});

/* ACVP encapsulationKeyCheck: ein ek mit Koeffizienten ≥ q (alle Bytes 0xff) ist abzulehnen (FIPS 203 §7.2). */
function ekPruefVektor() {
  const gut = lesen('ml-kem-768-keygen.json').testGroups[0].tests[0].ek;
  return { algorithm: 'ML-KEM', mode: 'encapDecap', testGroups: [{ tgId: 1, parameterSet: 'ML-KEM-768', function: 'encapsulationKeyCheck',
    tests: [{ tcId: 1, ek: gut, testPassed: true }, { tcId: 2, ek: 'ff'.repeat(1152) + gut.slice(2304), testPassed: false }] }] };
}

test('[pqc-pruefstand] Schlüsselprüfung ek: gültiges ek angenommen, ek mit Koeffizienten ≥ q abgelehnt', () => {
  const r = lauf('--vektoren', ordnerMit('a.json', ekPruefVektor()));
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ML-KEM-768 encapDecap encapsulationKeyCheck: 2 gerechnet, 0 Abweichungen/);
});

test('[pqc-pruefstand·Rot-Beweis] Schlüsselprüfung ek: ein vertauschtes Erwartungsurteil wird gemeldet', () => {
  const v = ekPruefVektor();
  v.testGroups[0].tests[1].testPassed = true;
  const r = lauf('--vektoren', ordnerMit('a.json', v));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /encapsulationKeyCheck .*Fall 2: weicht ab/);
});

/* Der Testschlüssel für ML-DSA entsteht nur unter --fixtures-schreiben, aus einem Etikett zur Laufzeit. Keine Fixture trägt
   privates Material, und signiert wird nur in fixturesSchreiben (Registerzeile im Signier-Eingangsregister, selbst-gebaut). */
const PRIVAT_FELDER = ['seed', 'sk', 'dk', 'd', 'z'];
/* Die Liste muss dem Ordner genau gleichen; eine neue Fixture kommt mit Namen dazu (mit Klassenzeile der Vorprüfung). */
const FIXTURE_NAMEN = ['ml-dsa-65-keygen.json', 'ml-dsa-65-sigver.json', 'ml-kem-768-decap.json', 'ml-kem-768-keygen.json'];
const fixtureLuecken = (ordner) => {
  const da = fs.readdirSync(ordner).sort();
  return { fremd: da.filter((n) => !FIXTURE_NAMEN.includes(n)), fehlt: FIXTURE_NAMEN.filter((n) => !da.includes(n)) };
};
function privatInFixture(v) {
  const aus = [];
  for (const g of v.testGroups || []) for (const t of g.tests || []) for (const f of PRIVAT_FELDER) if (t[f] !== undefined) aus.push(`${t.tcId}:${f}`);
  return aus;
}
function signierStellenAusserhalb(quelle) {
  const a = quelle.indexOf('function fixturesSchreiben(');
  const b = quelle.indexOf('\nasync function haupt(');
  const innen = a >= 0 && b > a ? quelle.slice(a, b) : '';
  /* Jeder Signierweg zählt: crypto.sign, sign/signSync einer Bibliothek, createSign. */
  const zaehlen = (t) => (t.match(/\b(?:sign|signSync|createSign)\s*\(/g) || []).length;
  return zaehlen(quelle) - zaehlen(innen);
}

test('[pqc-pruefstand·Testschlüssel] keine Fixture trägt privates Material, signiert wird nur in fixturesSchreiben', () => {
  assert.deepStrictEqual(fixtureLuecken(FIXTURES), { fremd: [], fehlt: [] });
  for (const n of FIXTURE_NAMEN) assert.deepStrictEqual(privatInFixture(lesen(n)), [], n);
  assert.strictEqual(signierStellenAusserhalb(fs.readFileSync(WERKZEUG, 'utf8')), 0);
});

test('[pqc-pruefstand·Testschlüssel·Rot-Beweis] eine Saat in der Fixture und ein Signieren außerhalb werden erkannt', () => {
  const v = lesen('ml-dsa-65-keygen.json');
  v.testGroups[0].tests[0].seed = '00';
  assert.deepStrictEqual(privatInFixture(v), ['1:seed']);
  const w = fs.readFileSync(WERKZEUG, 'utf8');
  for (const z of ['const x = crypto.sign(null, a, b);', 'const x = v(dsa, p).sign(m, sk);', 'const x = crypto.createSign(\'sha256\');']) {
    assert.strictEqual(signierStellenAusserhalb(`${w}\n${z}\n`), 1, z);
  }
  const d = tmp();
  for (const n of FIXTURE_NAMEN) fs.copyFileSync(path.join(FIXTURES, n), path.join(d, n));
  fs.writeFileSync(path.join(d, 'ml-dsa-65-zusatz.json'), '{}');
  assert.deepStrictEqual(fixtureLuecken(d).fremd, ['ml-dsa-65-zusatz.json']);
});

/* Pflichtfelder: Ein fehlendes Feld darf nicht als leere Bytes gerechnet werden. Sonst stimmte ein Fall mit testPassed false
   still überein, und „0 Abweichungen“ wäre für die abzulehnenden Fälle leer. */
function pflichtVektoren() {
  const sig = lesen('ml-dsa-65-sigver.json').testGroups[0].tests[0];
  const ek = lesen('ml-kem-768-keygen.json').testGroups[0].tests[0].ek;
  const ohne = (o, f) => { const k = { ...o }; delete k[f]; return k; };
  return [
    ['a.json', { algorithm: 'ML-KEM', mode: 'encapDecap', testGroups: [{ tgId: 1, parameterSet: 'ML-KEM-768', function: 'encapsulationKeyCheck',
      tests: [{ tcId: 1, testPassed: false }, { tcId: 2, ek }] }] }],
    ['b.json', { algorithm: 'ML-DSA', mode: 'sigVer', testGroups: [{ tgId: 1, parameterSet: 'ML-DSA-65',
      tests: [{ ...ohne(sig, 'message'), tcId: 3, testPassed: false }, { ...ohne(sig, 'testPassed'), tcId: 4 }] }] }],
  ];
}
function pflichtOrdner() {
  const d = tmp();
  for (const [n, v] of pflichtVektoren()) fs.writeFileSync(path.join(d, n), JSON.stringify(v));
  return d;
}

test('[pqc-pruefstand] ein fehlendes Pflichtfeld oder Urteil ist nicht rechenbar, auch bei testPassed false', () => {
  const r = lauf('--vektoren', pflichtOrdner());
  assert.strictEqual(r.status, 1, r.stdout);
  for (const f of [1, 2, 3, 4]) assert.match(r.stdout, new RegExp(`Fall ${f}: nicht-rechenbar`));
});

test('[pqc-pruefstand·Rot-Beweis] ohne Pflichtfeld-Prüfung stimmen die Fälle mit fehlendem Feld still überein', () => {
  const quelle = fs.readFileSync(WERKZEUG, 'utf8');
  const ohne = quelle
    .replace(/const pflicht = \(\.\.\.namen\) => \{[^\n]*\};/, 'const pflicht = () => {};')
    .replace(/const urteil = \(\) => \{[^\n]*\};/, 'const urteil = () => t.testPassed === true;');
  assert.notStrictEqual(ohne, quelle);
  const d = tmp();
  const kopie = path.join(d, 'pqc-pruefstand.js');
  fs.writeFileSync(kopie, ohne);
  const v = pflichtVektoren().map(([n, x]) => [n, { ...x, testGroups: x.testGroups.map((g) => ({ ...g, tests: g.tests.filter((t) => t.testPassed === false) })) }]);
  const o = tmp();
  for (const [n, x] of v) fs.writeFileSync(path.join(o, n), JSON.stringify(x));
  const r = spawnSync(process.execPath, [kopie, '--vektoren', o], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /0 Abweichungen von 2 Fällen/);
});

/* ML-DSA sigVer über alle ACVP-Gruppen. Die Ersatzbibliothek rechnet die interne Schnittstelle als SHA-256 über eine Marke
   (m oder mu) und die Eingabe, HashML-DSA über M' aus 0x01, Kontextlänge, Kontext und Hash der Nachricht; das prüft den Weg des Werkzeugs, nicht ML-DSA selbst. */
const sha = (...teile) => require('node:crypto').createHash('sha256').update(Buffer.concat(teile.map((x) => Buffer.from(x)))).digest('hex');
function sigVerGruppen() {
  const pk = 'ee'.repeat(8);
  return { algorithm: 'ML-DSA', mode: 'sigVer', testGroups: [
    { tgId: 1, parameterSet: 'ML-DSA-65', signatureInterface: 'internal', preHash: 'none', externalMu: false, tests: [
      { tcId: 1, pk, message: 'aa', signature: sha('m', Buffer.from('aa', 'hex')), testPassed: true },
      { tcId: 2, pk, message: 'aa', signature: sha('mu', Buffer.from('aa', 'hex')), testPassed: false }] },
    { tgId: 2, parameterSet: 'ML-DSA-65', signatureInterface: 'internal', preHash: 'none', externalMu: true, tests: [
      { tcId: 3, pk, mu: 'bb', signature: sha('mu', Buffer.from('bb', 'hex')), testPassed: true }] },
    { tgId: 3, parameterSet: 'ML-DSA-65', signatureInterface: 'external', preHash: 'preHash', externalMu: false, tests: [
      { tcId: 4, pk, message: 'cc', context: '01', hashAlg: 'SHA2-256', signature: sha('m', Buffer.from([1, 1, 1]), sha(Buffer.from('cc', 'hex')).match(/../g).map((x) => parseInt(x, 16))), testPassed: true }] },
  ] };
}

test('[pqc-pruefstand] sigVer: die Bibliothek rechnet interne Schnittstelle, externes μ und HashML-DSA', () => {
  const r = lauf('--bibliothek', ersatzBibliothek(null, true), '--vektoren', ordnerMit('a.json', sigVerGruppen()));
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ML-DSA-65 sigVer: 4 gerechnet, 0 Abweichungen/);
});

test('[pqc-pruefstand·Rot-Beweis] sigVer: ein gekipptes Byte in der Signatur, ein falsches externalMu und ein vertauschtes Urteil werden gemeldet', () => {
  const v1 = sigVerGruppen();
  v1.testGroups[2].tests[0].signature = kipp(v1.testGroups[2].tests[0].signature);
  const r1 = lauf('--bibliothek', ersatzBibliothek(null, true), '--vektoren', ordnerMit('a.json', v1));
  assert.strictEqual(r1.status, 1, r1.stdout);
  assert.match(r1.stdout, /Gruppe 3 Fall 4: weicht ab/);
  const v2 = sigVerGruppen();
  v2.testGroups[1].externalMu = false;
  v2.testGroups[1].tests[0].message = 'bb';
  const r2 = lauf('--bibliothek', ersatzBibliothek(null, true), '--vektoren', ordnerMit('a.json', v2));
  assert.strictEqual(r2.status, 1, r2.stdout);
  assert.match(r2.stdout, /Gruppe 2 Fall 3: weicht ab/);
  const v3 = sigVerGruppen();
  v3.testGroups[0].tests[1].testPassed = true;
  const r3 = lauf('--bibliothek', ersatzBibliothek(null, true), '--vektoren', ordnerMit('a.json', v3));
  assert.strictEqual(r3.status, 1, r3.stdout);
  assert.match(r3.stdout, /Gruppe 1 Fall 2: weicht ab/);
});

test('[pqc-pruefstand] sigVer: HashML-DSA ohne passende Hashfunktion und eine unbekannte Gruppenart sind nicht rechenbar', () => {
  const v1 = sigVerGruppen();
  v1.testGroups[2].tests[0].hashAlg = 'SHA2-999';
  const r1 = lauf('--bibliothek', ersatzBibliothek(null, true), '--vektoren', ordnerMit('a.json', v1));
  assert.strictEqual(r1.status, 1, r1.stdout);
  assert.match(r1.stdout, /Gruppe 3 Fall 4: nicht-rechenbar/);
  const r2 = lauf('--bibliothek', ersatzBibliothek(), '--vektoren', ordnerMit('a.json', sigVerGruppen()));
  assert.strictEqual(r2.status, 1, r2.stdout);
  assert.match(r2.stdout, /Gruppe 3 Fall 4: nicht-rechenbar/);
  const v3 = sigVerGruppen();
  v3.testGroups[0].preHash = 'pure';
  const r3 = lauf('--bibliothek', ersatzBibliothek(null, true), '--vektoren', ordnerMit('a.json', v3));
  assert.strictEqual(r3.status, 1, r3.stdout);
  assert.match(r3.stdout, /Gruppe 1 Fall 1: nicht-rechenbar/);
});

test('[pqc-pruefstand] sigVer: node:crypto meldet die interne Schnittstelle als nicht rechenbar', () => {
  const r = lauf('--vektoren', ordnerMit('a.json', sigVerGruppen()));
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /Gruppe 1 Fall 1: nicht-rechenbar/);
  assert.match(r.stdout, /Gruppe 2 Fall 3: nicht-rechenbar/);
});

test('[pqc-pruefstand·Rot-Beweis] sigVer: ein fehlendes Pflichtfeld ist nicht rechenbar, auch bei testPassed false', () => {
  const faelle = [
    [1, (v) => { delete v.testGroups[1].tests[0].mu; v.testGroups[1].tests[0].testPassed = false; }, 'Gruppe 2 Fall 3'],
    [2, (v) => { delete v.testGroups[0].tests[1].message; }, 'Gruppe 1 Fall 2'],
    [3, (v) => { delete v.testGroups[0].tests[1].pk; }, 'Gruppe 1 Fall 2'],
    [4, (v) => { delete v.testGroups[2].tests[0].hashAlg; v.testGroups[2].tests[0].testPassed = false; }, 'Gruppe 3 Fall 4'],
    [5, (v) => { delete v.testGroups[0].tests[1].testPassed; }, 'Gruppe 1 Fall 2'],
  ];
  for (const [n, aendern, stelle] of faelle) {
    const v = sigVerGruppen();
    aendern(v);
    const r = lauf('--bibliothek', ersatzBibliothek(null, true), '--vektoren', ordnerMit('a.json', v));
    assert.strictEqual(r.status, 1, `${n}: ${r.stdout}`);
    assert.ok(r.stdout.includes(`${stelle}: nicht-rechenbar`), `${n}: ${r.stdout}`);
  }
});
