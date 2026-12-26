'use strict';
/* crypto/credential-time.js (U2-ADR-146, addendum 2026-12-23): from when until when a signed credential is valid. The rules stood in the kernel, the
   reader, the studio and the issuer; now all four take the same file. The probes of the rules through the applications are zertifikat-ende-unlesbar,
   provider-vc-anker-validfrom and nachweis-gueltigkeit; here stand the table of the file itself and what happens without it. Throw-away keys.
   Rot-Beweis: the checks named "red proof". */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');
const { functionsOf } = require('../tools/lib/source-files.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const ISSUER = require('../tools/lib/issuer-fertigen.js');
const { istOeffentlich } = require('./helfer/nur-privat.js');

const ROOT = path.join(__dirname, '..');
const FILE = 'crypto/credential-time.js';
const SOURCE = fs.readFileSync(path.join(ROOT, FILE), 'utf8');
const TIME = functionsOf(FILE, SOURCE);
const NOW = Date.parse('2026-06-01T12:00:00Z'), MINUTE = 60 * 1000;
const FILLED = 'const CREDENTIAL_TIME = source_credential_time();', EMPTY = 'const CREDENTIAL_TIME = null;';

const FOLDERS = [];
after(() => { for (const d of FOLDERS) fs.rmSync(d, { recursive: true, force: true }); });
const plain = (x) => JSON.parse(JSON.stringify(x));

test('[Credential·Time] end and beginning: what counts first, what cannot be read, leeway only at the beginning', () => {
  const check = (payload, leeway = 5 * MINUTE) => { const r = TIME.check(payload, NOW, leeway); return r && (r.expired ? 'expired ' : 'early ') + r.value; };
  const seconds = NOW / 1000;
  for (const [payload, expected] of [
    [{}, null], [{ expirationDate: null, validUntil: undefined, exp: null }, null],
    [{ expirationDate: '2027-01-01', validUntil: '2020-01-01', exp: 1 }, null], [{ validUntil: '2027-01-01', exp: 1 }, null],
    [{ validUntil: '2026-06-01T11:59:59Z' }, 'expired 2026-06-01T11:59:59Z'], [{ exp: seconds - 1 }, 'expired ' + (seconds - 1)], [{ exp: seconds }, null],
    [{ expirationDate: '' }, 'expired '], [{ validUntil: 'never' }, 'expired never'], [{ exp: String(seconds + 9) }, 'expired ' + (seconds + 9)], [{ validUntil: 5 }, 'expired 5'],
    [{ validFrom: '2026-06-01T12:04:00Z' }, null], [{ validFrom: '2026-06-01T12:06:00Z' }, 'early 2026-06-01T12:06:00Z'], [{ nbf: seconds + 600 }, 'early ' + (seconds + 600)],
    [{ validFrom: 'soon' }, 'early soon'], [{ nbf: 'soon' }, 'early soon'], [{ issuanceDate: '2030-01-01' }, null],
    [{ validFrom: '2030-01-01', validUntil: '2020-01-01' }, 'expired 2020-01-01'],
  ]) assert.equal(check(payload), expected, JSON.stringify(payload));
  assert.equal(check({ validFrom: '2026-06-01T12:04:00Z' }, 0), 'early 2026-06-01T12:04:00Z', 'without leeway the beginning is exact');
});

test('[Credential·Time] end, beginning, issue and period of a payload; a missing payload names none', () => {
  assert.equal(TIME.endDate({ validUntil: 'a', exp: 1 }), 'a');
  assert.equal(TIME.endDate({ exp: 1 }), null);
  assert.equal(TIME.end({ exp: 2 }), 2000);
  assert.deepEqual([TIME.endDate(null), TIME.end(null), TIME.start(null), TIME.end({}), TIME.start({})], [null, null, null, null, null]);
  assert.equal(TIME.start({ issuanceDate: 'b', nbf: 3 }), 'b');
  assert.equal(TIME.start({ nbf: 0 }), 0);
  assert.equal(TIME.startOfCheck({ issuanceDate: '2026-01-01', nbf: 3 }), 3000, 'the issuance date is no beginning');
  assert.ok(Number.isNaN(TIME.startOfCheck({})) && Number.isNaN(TIME.startOfCheck(null)));
  assert.equal(TIME.issued({ iat: 0 }), '1970-01-01T00:00:00.000Z');
  assert.equal(TIME.issued({}), null);
  assert.deepEqual(plain(TIME.period({ validFrom: '1. Mai', issued: '2024-05-01', exp: 0 })), { from: '2024-05-01', until: '1970-01-01T00:00:00.000Z' });
  assert.deepEqual(plain(TIME.period({ validUntil: 'nie' })), { from: null, until: null });
  assert.equal(JSON.stringify(TIME.write('a', 'b')), '{"validFrom":"a","validUntil":"b"}', 'a new credential carries the names of 2.0 in this order');
});

test('[Credential·Time] the four applications carry the same file and the same check of a signature', () => {
  const block = (html) => /\/\/ >>> VIVODEPOT-JWS-BLOCK BEGIN[\s\S]*?VIVODEPOT-JWS-BLOCK END <<</.exec(html)[0];
  const built = [...['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html'].map((f) => mitBibliothekenLesen(path.join(ROOT, f))), ISSUER.issuerGefertigtLesen(path.join(ROOT, 'vivodepot-vc-issuer.html'))];
  for (const html of built) {
    assert.ok(html.includes(SOURCE.trimEnd() + '\n' + FILLED), 'the file stands in the built application');
    assert.equal(block(html), block(built[0]));
    assert.match(block(html), /if \(!CREDENTIAL_TIME\) \{ r\.grund = /);
  }
  // In the public repository the issuer is built without its modules; the source files are there and must stand in it.
  assert.deepEqual(ISSUER.fertigMaengel(built[3]).filter((m) => !istOeffentlich() || m.startsWith('die Quelldatei ')), []);
  assert.ok(ISSUER.fertigMaengel(built[3].replace(FILLED, EMPTY)).includes('die Quelldatei ' + FILE + ' fehlt') === false, 'only an empty place counts as missing');
  assert.ok(ISSUER.fertigMaengel(fs.readFileSync(path.join(ROOT, 'vivodepot-vc-issuer.html'), 'utf8')).includes('die Quelldatei ' + FILE + ' fehlt'));
});

test('[Credential·Time·Red proof] without the file no signature counts as valid, in the kernel and in the reader', async () => {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const jwk = async (key) => Object.assign(await webcrypto.subtle.exportKey('jwk', key), { alg: 'EdDSA', key_ops: undefined, ext: undefined });
  const [priv, pub] = [await jwk(kp.privateKey), await jwk(kp.publicKey)];
  const without = (html) => { assert.equal(html.split(FILLED).length, 2, 'precondition: the place stands once'); return html.replace(FILLED, EMPTY).replace('SOURCE-FILE:BEGIN ' + FILE, 'taken out: ' + FILE); };
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'credential-time-')); FOLDERS.push(folder);
  const kernelPath = path.join(folder, 'vivodepot.html');
  fs.writeFileSync(kernelPath, without(ladeKern().html));
  const verdict = async (V, payload) => {
    const jws = await V._signJWS(payload, await V._jwsImportSignKey(priv), {});
    return V._verifyJWS(jws, await V._jwsImportVerifyKey(pub), { jetzt: NOW });
  };
  for (const [name, whole, bare] of [['kernel', ladeKern().V, ladeKern({ htmlPfad: kernelPath }).V],
    ['reader', ladeLesen({ ohneSaat: true }).V, ladeLesen({ html: without(mitBibliothekenLesen(path.join(ROOT, 'vivodepot-lesen.html'))) }).V]]) {
    for (const payload of [{ sub: 'x' }, { validUntil: '2030-01-01' }]) {
      assert.equal((await verdict(whole, payload)).gueltig, true, name + ': precondition');
      const r = await verdict(bare, payload);
      assert.deepEqual([r.gueltig, r.grund], [false, 'jws-pruef-fehler:credential-time'], name);
    }
  }
});
