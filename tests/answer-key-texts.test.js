'use strict';
/* The texts from which the signing keys of the person are derived (crypto/answer-key.js, U2-ADR-501 sections B and C, U2-ADR-502 item 9). One changed
   character gives another key: the depot then no longer recognises the answers that the person sent earlier. Held here:
   - every text of the file word by word, and that the kernel itself carries none of them;
   - the keys of a fixed seed in both domains, worked out a second time with node:crypto;
   - two answers that the kernel wrote before the texts moved (2026-12-23) still count as the person's own;
   - without the file no key comes into being;
   - red proofs: one changed character, and the old answers are foreign.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');

const ROOT = path.join(__dirname, '..');
const FILE = fs.readFileSync(path.join(ROOT, 'crypto', 'answer-key.js'), 'utf8');
const KERNEL = path.join(ROOT, 'vivodepot.html');
const NAMES = { zusatzBindungen: ['ANSWER_KEY_FUNCTIONS', 'eigeneAntwortPruefen'] };
const SEED = Buffer.from(Array.from({ length: 32 }, (_, i) => i));
const depot = () => ({ antwortSeed: { form: 1, wert: SEED.toString('base64url') } });

const CHECKED = 'signiert:anbieter:0014:heim/sonnenhof';
/* Written on 2026-12-23 by the kernel that still carried the texts itself (seed above, invented request and person). */
const OLD_ANSWERS = Object.freeze({
  checked: 'eyJhbGciOiJFZERTQSIsInR5cCI6InZpdm9kZXBvdC1hbnR3b3J0K2p3dCIsImtpZCI6IjdiLU9qOHRuOThCRmNiNGFkMDJBRVB4UzRpTjlGaTh0UGRiWDZHQWV1VG8iLCJqd2siOnsia3R5IjoiT0tQIiwiY3J2IjoiRWQyNTUxOSIsIngiOiJ0SWxJMUF3TnM0MXN0MUx4M2U1azFlM3czLWxwcHVZVXo2UDRfVUZXVFJrIn19.eyJ2b3JnYW5nIjoiVi0xIiwiZmVsZGVyIjp7ImlkZW50aXR5LmdpdmVuTmFtZSI6IkVyaWthIn0sImlhdCI6MTc5MzYyMDgwMCwiYXVkIjoic2lnbmllcnQ6YW5iaWV0ZXI6MDAxNDpoZWltL3Nvbm5lbmhvZiIsImFuZnJhZ2VBYmRydWNrIjoiLWpnZzVnVVVZYVp6SnlSdVdzdVhGRzJkWDBpdXhucTBEczlaMkpWNkdaQSJ9.8CkQ4sjXlAyvlclT2FtA6tm44O_SQ7fzaLDJojcB_EG0ZgKXhs9WnaH4ODbLf9ima59IPa1N-DBDM8XZjJtNCw',
  unchecked: 'eyJhbGciOiJFZERTQSIsInR5cCI6InZpdm9kZXBvdC1hbnR3b3J0K2p3dCIsImtpZCI6InNMZDA0Y3NvVWd0UTJxMS1hZTZ3U3BONlJuc1BuOG5WQnFCQlQtMEpqc2ciLCJqd2siOnsia3R5IjoiT0tQIiwiY3J2IjoiRWQyNTUxOSIsIngiOiJrMDl0N0pkM19OZzdwcjl4aDhiRVVBZ0dCUE00dldDb093aXRTTmctRFU0In19.eyJ2b3JnYW5nIjoiVi0xIiwiZmVsZGVyIjp7ImlkZW50aXR5LmdpdmVuTmFtZSI6IkVyaWthIn0sImlhdCI6MTc5MzYyMDgwMCwiYXVkIjoidW5zaWduaWVydDowMDE0OmhlaW0vc29ubmVuaG9mIiwiYW5mcmFnZUFiZHJ1Y2siOiItamdnNWdVVVlhWnpKeVJ1V3N1WEZHMmRYMGl1eG5xMERzOVoySlY2R1pBIn0.bo6Ly8F9gMnOOvZ68wISXB0GUMqgJxV0-SwpNTMPa25QPZGnksNnngxo_GS_7IKjf6MCTUip-qER3EHL6vYtCQ',
});

const wordsOf = (source) => [...source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/'([^'\n]*)'/g)].map((m) => m[1]);
function publicKeyFrom(info) {
  const seed = Buffer.from(nodeCrypto.hkdfSync('sha256', SEED, Buffer.alloc(0), info, 32));
  const pk8 = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]);
  return nodeCrypto.createPublicKey(nodeCrypto.createPrivateKey({ key: pk8, format: 'der', type: 'pkcs8' })).export({ format: 'jwk' }).x;
}
const infoFor = (domain, identifier) => Buffer.concat([Buffer.from('vivodepot/antwort-schluessel/v1\0' + domain + '\0'),
  Buffer.from([0, Buffer.byteLength(identifier)]), Buffer.from(identifier)]);
/* The kernel with a changed answer-key.js already put in. */
async function withChange(from, to, run) {
  const text = mitBibliothekenLesen(KERNEL);
  assert.equal(text.split(from).length, 2, 'precondition: exactly once: ' + from);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-answer-key-'));
  try {
    const p = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(p, text.replace(from, () => to));
    await run(ladeKern({ htmlPfad: p, ...NAMES }).V);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Answer key·Texts] every text that goes into a derivation stands word by word; the kernel carries none of them', () => {
  assert.match(FILE, /\n  const INFO_PREFIX = 'vivodepot\/antwort-schluessel\/v1';\n/);
  assert.match(FILE, /\n  const DOMAINS = Object\.freeze\(\['antwort', 'sdjwt-halter'\]\);\n/);
  assert.match(FILE, /const dom = domain === undefined \? 'antwort' : domain;/);
  assert.match(FILE, /keyFromSeed\(derived, 'vivodepot-' \+ dom \+ '-selbstprobe-1\/' \+ identifier, 'antwort-schluessel'\)/);
  assert.match(FILE, /keyFromSeed\(seed, 'vivodepot-sdjwt-ausgabe-selbstprobe-1\/', 'sdjwt-ausgabe'\)/);
  assert.match(FILE, /const PKCS8_PREFIX = Object\.freeze\(\[0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20\]\);/);
  const kernel = wordsOf(fs.readFileSync(KERNEL, 'utf8'));
  for (const word of ['vivodepot/antwort-schluessel/v1', 'sdjwt-halter', 'vivodepot-sdjwt-ausgabe-selbstprobe-1/']) {
    assert.ok(wordsOf(FILE).includes(word), word);
    assert.ok(!kernel.includes(word), 'not in the kernel: ' + word);
  }
});

test('[Answer key·Keys] a fixed seed gives the same key in both domains as before, worked out a second time with node:crypto', async () => {
  const { V } = ladeKern(NAMES);
  const F = V.__zusatz.ANSWER_KEY_FUNCTIONS;
  for (const [domain, x] of [['antwort', 'tIlI1AwNs41st1Lx3e5k1e3w3-lppuYUz6P4_UFWTRk'], ['sdjwt-halter', 'BCpgX-oeXdYBCuO5Ir3tTJ27GOJZj6xnQc7xuQM-M68']]) {
    const info = infoFor(domain, CHECKED);
    assert.equal(Buffer.from(F.derivationInfo(domain, CHECKED)).toString('hex'), info.toString('hex'), domain);
    assert.equal(publicKeyFrom(info), x, domain + ': node:crypto');
    const key = await V.antwortSchluesselJeStelle(CHECKED, depot(), domain);
    assert.equal(key.jwk.x, x, domain);
    assert.equal(key.schluessel.extractable, false);
  }
  assert.equal((await V.antwortSchluesselJeStelle(CHECKED, depot())).jwk.x, publicKeyFrom(infoFor('antwort', CHECKED)), 'without a word the domain is `antwort`');
  assert.throws(() => F.derivationInfo('other', CHECKED), /antwort-schluessel:domaene/);
});

test('[Answer key·Old answers] answers of the earlier kernel still count as own, for a checked place and for an unchecked one', async () => {
  const { eigeneAntwortPruefen } = ladeKern(NAMES).V.__zusatz;
  for (const [kind, jws] of Object.entries(OLD_ANSWERS)) {
    const r = await eigeneAntwortPruefen(jws, depot());
    assert.equal(r.eigen, true, kind + ': ' + r.grund);
    assert.equal(r.nutzlast.felder['identity.givenName'], 'Erika', kind);
  }
  const foreign = depot(); foreign.antwortSeed.wert = Buffer.alloc(32, 9).toString('base64url');
  assert.equal((await eigeneAntwortPruefen(OLD_ANSWERS.checked, foreign)).eigen, false, 'another depot does not claim them');
});

test('[Answer key·Seed] the seed is asked only when the info stands, and it is overwritten, also after a failure', async () => {
  const F = ladeKern(NAMES).V.__zusatz.ANSWER_KEY_FUNCTIONS;
  let asked = 0; const seed = new Uint8Array(SEED);
  await assert.rejects(F.placeKey(() => { asked++; return seed; }, 'heim/sonnenhof'), /antwort-schluessel:kennung/);
  assert.equal(asked, 0, 'no seed comes into being for a refused identifier');
  await F.placeKey(() => { asked++; return seed; }, CHECKED);
  assert.equal(asked, 1);
  assert.ok(seed.every((b) => b === 0));
  const short = new Uint8Array(31).fill(5);
  await assert.rejects(F.outputKey(() => short), /sdjwt-ausgabe:seed/);
  assert.ok(short.every((b) => b === 0));
});

test('[Answer key·Red proof] one changed character, or no file at all: the old answers are not own, and nothing is signed', async () => {
  const count = async (V) => (await Promise.all(Object.values(OLD_ANSWERS).map((jws) => V.__zusatz.eigeneAntwortPruefen(jws, depot())))).filter((r) => r.eigen).length;
  await withChange("const INFO_PREFIX = 'vivodepot/antwort-schluessel/v1';", "const INFO_PREFIX = 'vivodepot/antwort-schluessel/v2';", async (V) => assert.equal(await count(V), 0));
  await withChange("const dom = domain === undefined ? 'antwort' : domain;", "const dom = domain === undefined ? 'sdjwt-halter' : domain;", async (V) => assert.equal(await count(V), 0));
  await withChange('const ANSWER_KEY = source_answer_key();', 'const ANSWER_KEY = null, NOT_USED_ANSWER_KEY = source_answer_key();', async (V) => {
    assert.equal(await count(V), 0);
    await assert.rejects(V.antwortSignieren({ felder: {} }, { anbieterId: 'heim/sonnenhof' }, null, { ziel: depot() }));
  });
});
