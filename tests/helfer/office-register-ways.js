'use strict';
/* The course that every way of issuing goes through with the register of offices (U2-ADR-366, addendum 2026-12-24): tests/provider-id-duplicate.test.js.
   `ways(I)` gets the loaded issuer. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { webcrypto } = require('../load-kern.js');

// The test anchor of the suite (sentinel), never the anchor of the product.
const SENTINEL = Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60', key_ops: ['sign'], ext: true });
const paar = async () => {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
};

function ways(I) {
  const ANGABEN = Object.freeze({ rechtsform: 'GmbH', adresse: { strasse: 'Musterstraße 1', plz: '12345', ort: 'Musterstadt', land: 'Deutschland' },
    kontakt: { name: 'Erika Muster', funktion: 'Leitung', email: 'erika@beispiel.test', telefon: '+49 30 1234567' } });
  const PRUEFUNG = Object.freeze({ methode: 'registerauszug', geprueftAm: '2026-11-07', geprueftVon: 'Probe', belegHash: 'e'.repeat(64) });
  const cs = (datei) => JSON.parse(Buffer.from(JSON.parse(fs.readFileSync(datei, 'utf8')).certJws.split('.')[1], 'base64url').toString('utf8')).credentialSubject;
  async function still(fn) {
    const alt = [console.log, console.error, process.exitCode], zeilen = [];
    console.log = () => {}; console.error = (t) => zeilen.push(String(t));
    try { return { ok: await fn(), meldung: zeilen.join('\n') }; } finally { [console.log, console.error, process.exitCode] = alt; }
  }
  /* One way = a function that issues for a public key file. The same course for all: first office yes, second office no and no file, new key only with the
     confirmation, and then the certificate names the earlier key. */
  async function gangJeWeg(dir, ausstellen) {
    const a = await paar(), b = await paar();
    const datei = (n) => path.join(dir, n);
    fs.writeFileSync(datei('a.json'), JSON.stringify(a.pub)); fs.writeFileSync(datei('b.json'), JSON.stringify(b.pub));
    const registerPath = datei('stellen.json');
    const ohne = await still(() => ausstellen({ pub: datei('a.json'), aus: datei('0.json') }));
    assert.deepEqual([ohne.ok, fs.existsSync(datei('0.json'))], [false, false], 'no register, no certificate');
    const fehlt = await still(() => ausstellen({ pub: datei('a.json'), aus: datei('0.json'), registerPath }));
    assert.deepEqual([fehlt.ok, fs.existsSync(registerPath)], [false, false], 'a missing register is not created silently');
    const eins = await still(() => ausstellen({ pub: datei('a.json'), aus: datei('1.json'), registerPath, registerNew: true }));
    assert.equal(eins.ok, true, eins.meldung);
    const zwei = await still(() => ausstellen({ pub: datei('b.json'), aus: datei('2.json'), registerPath }));
    assert.deepEqual([zwei.ok, fs.existsSync(datei('2.json'))], [false, false], 'the identifier is taken');
    assert.match(zwei.meldung, /bereits an .* vergeben|office-id-taken/);
    assert.equal((await still(() => ausstellen({ pub: datei('a.json'), aus: datei('3.json'), registerPath }))).ok, true, 'renewal');
    assert.equal(cs(datei('3.json')).earlierKeys, undefined);
    const wechsel = await still(() => ausstellen({ pub: datei('b.json'), aus: datei('4.json'), registerPath, keyChange: true }));
    assert.equal(wechsel.ok, true, wechsel.meldung);
    assert.deepEqual(cs(datei('4.json')).earlierKeys, [await I.jwkThumbprintRfc7638(a.pub)]);
    assert.equal(fs.existsSync(registerPath + '.sperre'), false);
  }
  const imOrdner = async (fn) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anbieterkennung-')); try { await fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); } };
  async function ausgabestelle(dir) {
    const p = await paar(), f = { ausgabeSchluesselVdkeyPfad: path.join(dir, 'aus.vdkey'), ausstellerZertifikatPfad: path.join(dir, 'aus-zert.json'), passphrase: 'wegwerf-test-passphrase' };
    fs.writeFileSync(f.ausgabeSchluesselVdkeyPfad, JSON.stringify(await I.schuetzeSchluesselJwk(p.priv, f.passphrase)));
    const vc = I.baueProviderVC({ issuer: 'did:web:vivodepot.de', anbieterId: 'vivodepot/ausgabestelle-test', anbieterName: 'Test', anbieterTyp: 'vivodepot/ausgabestelle', publicKeyJwk: p.pub });
    fs.writeFileSync(f.ausstellerZertifikatPfad, JSON.stringify({ certJws: await I.stelleProviderCredentialAus(vc, await I._jwsImportSignKey(SENTINEL)) }));
    return f;
  }
  return { ANGABEN, PRUEFUNG, still, gangJeWeg, imOrdner, ausgabestelle };
}
module.exports = { ways };
