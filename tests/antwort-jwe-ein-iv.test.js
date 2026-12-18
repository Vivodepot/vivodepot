'use strict';
/* Antwort-JWE: genau eine Verschlüsselung je IV (14.12.2026, Kryptogutachten v1070 K-13 / freier Umfang K7)
   _jweVersiegeln suchte die Polsterlänge, indem es bis zu 14 Fassungen mit demselben CEK und demselben IV verschlüsselte und eine
   davon zurückgab. AES-GCM verlangt einen IV je Verschlüsselung unter einem Schlüssel (NIST SP 800-38D §8). Ausnutzbar war das nicht:
   Der CEK gilt nur für diese eine Antwort, und nur ein Chiffrat verlässt die Funktion. Die Bedingung bleibt trotzdem verletzt.
   Jetzt wird die Polsterlänge aus den Längen berechnet (GCM-Chiffrat = Klartextlänge, base64url ohne Auffüllung) und genau einmal
   verschlüsselt. Das Format bleibt gleich; das Lesen ändert sich nicht. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

async function empfangsPaar() {
  const kp = await webcrypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return await webcrypto.subtle.exportKey('jwk', kp.publicKey);
}

/* Zählt jede AES-GCM-Verschlüsselung und ihren IV, solange `f` läuft. Der Kern ruft webcrypto erst beim Aufruf auf
   (tests/load-kern.js reicht webcrypto durch), darum genügt es, die Methode am echten subtle zu ersetzen. */
async function gcmZaehlen(f) {
  const s = webcrypto.subtle;
  const echt = s.encrypt;
  const ivs = [];
  s.encrypt = function (alg, ...rest) {
    if (alg && String(alg.name).toUpperCase() === 'AES-GCM') ivs.push(Buffer.from(alg.iv).toString('hex'));
    return echt.call(s, alg, ...rest);
  };
  try { return { ergebnis: await f(), ivs }; } finally { s.encrypt = echt; }
}

const KENNUNG = 'a4WHfFYRmMRfrMf88oNP-Q';

test('[Antwort·JWE·Ein-IV] Schlüsselpaar: je Antwort genau eine AES-GCM-Verschlüsselung', async () => {
  const V = ladeKern().V;
  const pub = await empfangsPaar();
  for (const n of [10, 300, 1700, 4200]) {
    const { ivs } = await gcmZaehlen(() => V.antwortJweSchluessel('x'.repeat(n), pub, { kennung: KENNUNG }));
    assert.equal(ivs.length, 1, n + ' Zeichen: ' + ivs.length + ' Verschlüsselungen');
  }
});

test('[Antwort·JWE·Ein-IV] Einmalpasswort: je Antwort genau eine AES-GCM-Verschlüsselung', async () => {
  const V = ladeKern().V;
  const { ivs } = await gcmZaehlen(() => V.antwortJwePasswort('x'.repeat(900), 'probe-einmal-passwort-16', { kennung: KENNUNG }));
  assert.equal(ivs.length, 1, ivs.length + ' Verschlüsselungen');
});

test('[Antwort·JWE·Ein-IV] die berechnete Länge trifft die Stufe wie vorher: höchstens ein Zeichen darunter', async () => {
  const K = ladeKern().V;
  const pub = await empfangsPaar();
  const stufen = ladeLesen().V.ANTWORT_JWE_STUFEN;
  const stufe = (l) => stufen.find((x) => x >= l) || Math.ceil(l / 4096) * 4096;
  for (let n = 1; n <= 5000; n += 97) {
    const t = await K.antwortJweSchluessel('y'.repeat(n), pub, { kennung: KENNUNG });
    const s = stufe(t.length);
    assert.ok(s - t.length <= 1, n + ' Zeichen Klartext → ' + t.length + ', Stufe ' + s);
    const kopf = JSON.parse(Buffer.from(t.split('.')[0], 'base64url').toString('utf8'));
    assert.ok(kopf.pad === undefined || /^\.*$/.test(kopf.pad), 'pad nur aus Punkten');
  }
});

test('[Antwort·JWE·Ein-IV·Rot-Beweis] verschlüsselt der Kern je Kandidat wie vor dem 14.12.2026, zählt die Probe mehr als eine', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const STELLE = '    const l = laenge(k);';
  assert.equal(KERN.split(STELLE).length, 2, 'Vorbedingung: die Längenrechnung steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'k13-rot-'));
  const p = path.join(dir, 'kern.html');
  try {
    fs.writeFileSync(p, KERN.replace(STELLE, STELLE + " await crypto.subtle.encrypt({ name: 'AES-GCM', iv: new Uint8Array(12), additionalData: new TextEncoder().encode(k), tagLength: 128 }, cekKey, klar);"));
    const V = ladeKern({ htmlPfad: p }).V;
    const pub = await empfangsPaar();
    const { ivs } = await gcmZaehlen(() => V.antwortJweSchluessel('x'.repeat(300), pub, { kennung: KENNUNG }));
    assert.ok(ivs.length > 1, 'genau die Lücke: mehrere Verschlüsselungen je Antwort (' + ivs.length + ')');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
