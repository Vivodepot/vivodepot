'use strict';
/* The certificates of the publishers of the official templates come from the content module `official-template-certificates` (U2-ADR-040, addendum
   23.12.2026). The anchor, the list of withdrawn keys and the check stay in the core. Held here: the certificates are the same as before the move, the
   core trusts none of them unchecked, and no product is built in which a template would silently lose its certificate.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, webcrypto } = require('node:crypto');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');

const REPO = path.join(__dirname, '..');
const NAME = 'official-template-certificates';
const MODULE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'inhalt-module', NAME + '-inhalt-modul.json'), 'utf8'));
const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
// Any compact JWS in the text, whatever name it stands under.
const signedTexts = (text) => [...text.matchAll(/eyJ[\w-]{20,}\.[\w-]{20,}\.[\w-]{20,}/g)].map((m) => m[0]);

test('[Template certificates] the certificates are the ones that stood in the core, character by character', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(MODULE.eintraege).map(([k, v]) => [k, createHash('sha256').update(v).digest('hex')])), {
    bmj: 'e20bd2a7f8ec0c459479cb5461c25f1e49381dfb87bf7878848fa8c36b8dc1ec',
    bzga: 'f7490c8f3490ec79d90fb3313c8610f698b3f87e48ad614a5e08f1ded7ecafa7',
  }, 'a new ceremony changes these values on purpose, together with the list of withdrawn keys');
});

test('[Template certificates] the core carries no certificate itself; red proof with the old line', () => {
  const core = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.deepEqual(signedTexts(core), []);
  assert.equal(signedTexts("const X = Object.freeze({ bmj: '" + MODULE.eintraege.bmj + "' });").length, 1);
});

test('[Template certificates] a certificate that the anchor of the core did not sign counts for nothing, although it is built in', async () => {
  const { V } = ladeKern();
  // Measured at the certificates: the templates themselves are not part of every edition.
  const names = Object.keys(MODULE.eintraege), valid = (K) => Promise.all(names.map(async (n) => (await K.verifiziereProviderCredential(K.STANDARD_VORLAGEN_CERTS[n])).gueltig));
  assert.deepEqual(await valid(V), names.map(() => true), 'precondition: the core accepts the genuine certificates');
  // The same content, signed by somebody else: exactly what a module that wants to vouch for itself would bring.
  const pair = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const key = await V._jwsImportSignKey(await webcrypto.subtle.exportKey('jwk', pair.privateKey)), forged = {};
  for (const [k, v] of Object.entries(MODULE.eintraege)) forged[k] = await V._signJWS(JSON.parse(Buffer.from(v.split('.')[1], 'base64url').toString('utf8')), key, {});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'template-certificates-'));
  try {
    const text = testProduktText(KERN, { slug: 'privat-de' }), genuine = JSON.stringify(MODULE.eintraege);
    assert.ok(text.includes(genuine), 'precondition: the module is built in');
    const file = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(file, text.replace(genuine, () => JSON.stringify(forged)));
    const other = ladeKern({ htmlPfad: file }).V;
    assert.deepEqual(other.STANDARD_VORLAGEN_CERTS.bmj, forged.bmj, 'precondition: the core reads the module');
    assert.deepEqual(await valid(other), names.map(() => false));
    await other._basisVorlagenBootPromise;
    assert.equal(other._gepruefteBasisVorlagen.size + other._veralteteBasisVorlagen.size, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Template certificates·Build] no product without the module, with a broken certificate or with a template that has none', () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js');
  const core = "const STANDARD_VORLAGEN_CERTS = inhaltAusModul('" + NAME + "', 'objekt');";
  const template = { modulTyp: 'standardVorlage', standardVorlagen: { probe: { behoerde: 'bmj', templateJws: 'a.b.c' } } };
  const build = (modules, templates = [template]) => () => P._modulAngabenPruefen(core, modules, 'probe.html', modules.concat(templates));
  const withCerts = (eintraege) => Object.assign({}, MODULE, { eintraege });
  assert.doesNotThrow(build([MODULE]));
  assert.doesNotThrow(build([withCerts({ vivodepot: MODULE.eintraege.bmj })]), 'the one certificate serves every template');
  assert.throws(build([]), /official-template-certificates: module/);
  assert.throws(build([MODULE, MODULE]), /more than one module/);
  assert.throws(build([withCerts({ bmj: 'no signature' })]), /official-template-certificates: bmj/);
  assert.throws(build([withCerts({ bzga: MODULE.eintraege.bzga })]), /no certificate for probe/);
  assert.throws(build([withCerts({ bzga: MODULE.eintraege.bzga })], [Object.assign({}, template, { standardVorlagen: { probe: { behoerde: 'constructor', templateJws: 'a.b.c' } } })]), /no certificate for probe/);
});
