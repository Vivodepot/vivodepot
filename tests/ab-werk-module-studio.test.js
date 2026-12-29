'use strict';
/* K-A1 (19.12.2026): abWerkModule(modulTyp) in Kern, Lese-App und Studio.
   - Ohne Release-Manifest (vor E2) liefern Kern und Lese-App genau die Module, deren Fingerabdruck auf der eingefrorenen Liste steht,
     und kein anderes; ein um ein Feld verändertes Listenmodul fällt heraus (Rot-Beweis).
   - Das Studio trägt keine Fingerabdruck-Liste (Listen eingefroren 17.12.2026, keine Modul-Liste im Kern 19.12.2026): ab Werk ist dort
     nur, was das geprüfte Manifest des eigenen Platzes nennt; ohne Manifest bleibt die Liste leer, auch für ein Listenmodul.
   - Die geteilten Funktionen sind in Lese-App und Studio wortgleich; abWerkBereit unterscheidet sich nur in der einen Zeile ohne Liste. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');

const LESEN_HTML = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(LESEN_PATH);
const STUDIO_HTML = fs.readFileSync(GEN_PATH, 'utf8');

const ANKER_PRIV = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  key_ops: ['sign'], ext: true,
});
const OPTS = Object.freeze({ ankerJwk: Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: ANKER_PRIV.x }), jetzt: '2026-12-19T12:00:00Z' });
// Ein Modul, dessen Fingerabdruck auf keiner Liste steht (erfundene Sprache und Texte).
const MODUL = Object.freeze({ modulTyp: 'textsatz', kennung: 'probe-rezeptmodul', sprache: 'hu', moduleVersion: 3, texte: { 'identity.givenName.label': 'Keresztnév' } });
// Ein Modul, dessen Fingerabdruck die eingefrorene Liste von Kern und Lese-App trägt: die Wizards. Ein Modul mit geändertem Text
// (seit 26.12.2026 der Erbschein-Auszug) steht nicht mehr darauf und gilt nur über das gezeichnete Manifest.
const LISTENMODUL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'buergermodul-wizards-ab-werk.json'), 'utf8'));

async function paar() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}
function zert(anbieterId, anbieterTyp, publicKeyJwk) {
  return {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2027-06-01T00:00:00Z',
    credentialSubject: { anbieterId, anbieterTyp, anbieterName: anbieterId, rolle: 'rezept', publicKeyJwk },
  };
}
const signieren = async (V, nutzlast, jwk, typ) => V._signJWS(nutzlast, await V._jwsImportSignKey(jwk), typ ? { typ } : {});
async function manifest(S, module, typ) {
  const k = await paar();
  const zertifikatJws = await signieren(S, zert('vivodepot/ausgabestelle-rezept', S.AUSGABESTELLE_ANBIETERTYP, k.pub), ANKER_PRIV);
  const fps = [];
  for (const m of module) fps.push(await S._modulRezeptFingerabdruck(m));
  const nutzlast = { typ: 'vivodepot-release-manifest', version: 1, fassung: 'v1096', kerne: { kern: 'a'.repeat(64), lesen: 'b'.repeat(64), studio: 'c'.repeat(64) },
    module: fps, erstellt: '2026-11-20T00:00:00Z' };
  return { manifestJws: await signieren(S, nutzlast, k.priv, typ === undefined ? 'vivodepot-manifest+jws' : typ), zertifikatJws };
}
const nurKennungen = (l) => Array.from(l, (m) => m.kennung || m.modulTyp);   // Array.from: die Liste kommt aus dem Kontext der App

test('[K-A1·Liste] die Probe steht auf einem Listenmodul: sein Fingerabdruck steht in Kern und Lese-App, das Probemodul nicht', async () => {
  const S = ladeKern().V;
  const fp = await S._modulRezeptFingerabdruck(LISTENMODUL);
  assert.match(fp, /^[0-9a-f]{64}$/);
  assert.ok(LESEN_HTML.includes(fp), 'Lese-App-Liste trägt das Listenmodul');
  assert.ok(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(__dirname, '..', 'vivodepot.html')).includes(fp), 'Kern-Liste trägt das Listenmodul');
  assert.ok(!LESEN_HTML.includes(await S._modulRezeptFingerabdruck(MODUL)), 'das Probemodul steht auf keiner Liste');
});

for (const [app, laden] of [['Kern', () => ladeKern().V], ['Lese-App', () => ladeLesen().V]]) {
  test('[K-A1·Liste] ' + app + ': ohne Manifest liefert abWerkModule genau die Listenmodule, kein anderes; Rot-Beweis ein Feld verändert', async () => {
    const V = laden();
    const typ = LISTENMODUL.modulTyp;
    const quelle = [Object.assign({}, MODUL, { modulTyp: typ }), JSON.parse(JSON.stringify(LISTENMODUL))];
    assert.equal(await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: null, abWerkModulQuelle: quelle })), true);
    const l = V.abWerkModule(typ);
    assert.equal(l.length, 1, 'genau das Listenmodul');
    assert.deepEqual(JSON.parse(JSON.stringify(l[0])), LISTENMODUL);
    assert.ok(Object.isFrozen(l[0]), 'eingefroren');
    const veraendert = Object.assign(JSON.parse(JSON.stringify(LISTENMODUL)), { probeFeld: 1 });
    await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: null, abWerkModulQuelle: [veraendert] }));
    assert.equal(V.abWerkModule(typ).length, 0, 'Rot-Beweis: ein Feld mehr, anderer Fingerabdruck, nicht ab Werk');
  });
}

test('[K-A1·Studio] abWerkModule im Studio: nur über das geprüfte Manifest, eingefroren und sortiert; ohne Manifest leer, auch für ein Listenmodul', async () => {
  const S = ladeKern().V;
  const V = ladeGenerator().V;
  assert.equal(typeof V.abWerkModule, 'function');
  assert.equal(V.abWerkModule('textsatz').length, 0, 'vor abWerkBereit leer');
  const zweites = Object.assign({}, MODUL, { kennung: 'a-probe-rezeptmodul' });
  const fremd = Object.assign({}, MODUL, { kennung: 'nicht-im-manifest' });
  const eintrag = await manifest(S, [MODUL, zweites]);
  assert.equal(await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: eintrag, abWerkModulQuelle: [MODUL, fremd, zweites] })), true);
  const l = V.abWerkModule('textsatz');
  assert.deepEqual(nurKennungen(l), ['a-probe-rezeptmodul', 'probe-rezeptmodul'], 'nur die Module im Manifest, sortiert nach kennung');
  assert.ok(Object.isFrozen(l[0]) && Object.isFrozen(l[0].texte), 'tief eingefroren');
  l.pop();
  assert.equal(V.abWerkModule('textsatz').length, 2, 'die Rückgabe ist eine Kopie der Liste');
  await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: await manifest(S, [MODUL], 'vc+jwt'), abWerkModulQuelle: [MODUL] }));
  assert.equal(V.abWerkModule('textsatz').length, 0, 'Rot-Beweis: Manifest mit fremdem typ → nichts');
  await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: null, abWerkModulQuelle: [JSON.parse(JSON.stringify(LISTENMODUL))] }));
  assert.equal(V.abWerkModule(LISTENMODUL.modulTyp).length, 0, 'ohne Manifest nichts: das Studio trägt keine Liste');
});

test('[K-A1·Studio] genau ein leerer Platz für Manifest und Module, keine Fingerabdruck-Liste im Studio', () => {
  for (const id of ['vd-release-manifest', 'vd-ab-werk-module']) {
    const re = new RegExp('<script type="application/json" id="' + id + '"></script>', 'g');
    assert.equal((STUDIO_HTML.match(re) || []).length, 1, id);
  }
  assert.ok(!/REZEPT_FINGERABDRUECKE/.test(STUDIO_HTML), 'keine Liste im Studio');
});

/* Gleichlauf: was das Studio von der Lese-App übernimmt, bleibt wortgleich. */
function stueck(html, anfang) {
  const i = html.indexOf(anfang);
  assert.ok(i >= 0, 'fehlt: ' + anfang);
  if (/^(const|let) /.test(anfang)) return html.slice(i, html.indexOf('\n', i));
  return html.slice(i, html.indexOf('\n}\n', i) + 2);
}
const GLEICH = ['const _EINLASS_META_FELDER', 'async function _modulRezeptFingerabdruck(', 'const FINGERABDRUCK_KENNUNG', 'function _fingerabdruckHexGueltig(',
  'const RELEASE_MANIFEST_ZEICHNERIN_REZEPTE', 'const RELEASE_MANIFEST_ZEICHNERINNEN', 'const RELEASE_MANIFEST_JWS_TYP', 'const RELEASE_MANIFEST_NUTZLAST_TYP', 'const RELEASE_MANIFEST_ZEICHNERIN_TYP',
  'const RELEASE_MANIFEST_PLATZ_ID', 'const RELEASE_MANIFEST_ROLLE', 'const RELEASE_MANIFEST_OHNE_ROLLE', 'async function _releaseManifestRolleGilt(', 'function _releaseManifestEintrag(', 'function _releaseManifestEigenerPlatz(', 'function _fingerabdruckOhneKennung(',
  'async function _releaseManifestPruefen(', 'function _tiefEingefroren(', 'const ABWERK_MODULE_PLATZ_ID', 'function _abWerkModulQuelle(',
  'function abWerkModule(', 'function _kanonischJSON('];
test('[K-A1·Gleichlauf] Lese-App und Studio: die geteilten Stücke sind wortgleich, abWerkBereit unterscheidet sich nur um den Listenweg', () => {
  for (const a of GLEICH) assert.equal(stueck(STUDIO_HTML, a), stueck(LESEN_HTML, a), a);
  const lesen = stueck(LESEN_HTML, 'async function abWerkBereit(').split('\n');
  const studio = stueck(STUDIO_HTML, 'async function abWerkBereit(').split('\n');
  assert.equal(studio.length, lesen.length);
  const anders = lesen.map((z, i) => [z, studio[i]]).filter(([x, y]) => x !== y);
  assert.equal(anders.length, 1, 'genau eine Zeile anders');
  assert.match(anders[0][0], /REZEPT_FINGERABDRUECKE_LESEN/);
  assert.match(anders[0][1], /^\s*if \(!\(eigen && eigen\.has\(fp\)\)\) continue;/);
});
