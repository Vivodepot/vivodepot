'use strict';
/* ═════════════════════════════════════════════════════════════════
   Sprachmodule der Lese-App vor dem Entschlüsseln (30.10.2026, Entscheid A/B/C zu Wagen 5).
   A: Die Lese-App liest das Vor-Depot-Bündel auf dem Ladeweg des Kerns (window.__vorDepotKonfiguration, eingebacken).
   B: Geprüft wird mit dem vorhandenen Prüfstoff der Proben (Test-Anker wie in tests/sprachmodul-zusicherungen-lese-app.test.js),
      kein neues Schlüsselmaterial; die Kette baut das Kern-Werkzeug, verifiziert wird in der Lese-App.
   Angeboten wird eine Sprache nur, wenn ihr Bündel die Kette besteht: Zertifikat, Modulsignatur, modulTyp textsatz, Prüfstufe
   intern. Erscheinen nicht: ein unsigniertes Modul, eines mit falscher Signatur, eines mit fremdem modulTyp, eines unter fremder
   Ausgabestelle. Der Satz gilt nur ohne offene Datei.
   ROT-BEWEIS (30.10.2026, Kanon 61b292406 ohne diesen Wagen): vorDepotTextsatzPruefenLesen fehlt dort, jede Probe hier fällt;
   in der Probe „[Rot-Beweis]“ unten erscheint das unsignierte Modul, sobald die Kette aus der Funktion genommen ist.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const ANKER_PRIV = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE', x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60', key_ops: ['sign'], ext: true,
});
const OPTS = Object.freeze({ ankerJwk: Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: ANKER_PRIV.x }), jetzt: '2026-09-16T12:00:00Z' });
const SATZ = 'strings:spracheUmschalter.text';

function modul(extra) {
  return Object.assign({ modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1, texte: { [SATZ]: 'Langue' }, regeln: { sprachkennung: 'fr-FR' } }, extra || {});
}
async function paar() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}
function zert(anbieterId, anbieterTyp, publicKeyJwk) {
  return {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2027-01-01T00:00:00Z',
    credentialSubject: { anbieterId, anbieterTyp, anbieterName: anbieterId, publicKeyJwk },
  };
}
/* Ein Vor-Depot-Bündel {ausstellerZertifikatJws, providerCredentialJws, modulSignaturJws}, wie der Kern es liest. */
async function buendel(stelle, inhalt, opt) {
  const { V } = ladeKern({ blank: true });
  const signieren = async (nutzlast, jwk) => V._signJWS(nutzlast, await V._jwsImportSignKey(jwk), {});
  const zw = await paar(); const blatt = await paar(); const fremd = await paar();
  const [zwId, zwTyp, blattId, blattTyp] = {
    intern: ['vivodepot-ausgabestelle', V.AUSGABESTELLE_ANBIETERTYP, 'vivodepot', 'vivodepot/anbieter'],
    herausgeber: ['fremde-ausgabestelle', V.AUSGABESTELLE_ANBIETERTYP, 'uebersetzer-fr', 'institution/test'],
  }[stelle];
  return {
    ausstellerZertifikatJws: await signieren(zert(zwId, zwTyp, zw.pub), ANKER_PRIV),
    providerCredentialJws: await signieren(zert(blattId, blattTyp, blatt.pub), zw.priv),
    modulSignaturJws: await signieren(inhalt || modul(), (opt && opt.falscherSchluessel) ? fremd.priv : blatt.priv),
  };
}

test('[Vor-Entschlüsseln·Lese-App·FR] ein intern signiertes Modul aus dem Vor-Depot-Bündel erscheint im Angebot und spricht', async () => {
  const { V } = ladeLesen({ ohneSaat: true });
  assert.deepEqual([...await V.vorDepotTextsatzPruefenLesen([await buendel('intern')], OPTS)], ['fr']);
  const html = V.sprachUmschalterHTML();
  assert.match(html, /id="sprache-de"[^>]*>Deutsch</);
  assert.match(html, /id="sprache-en"[^>]*>English</);
  assert.match(html, /id="sprache-fr" lang="fr"[^>]*>Français</);
  V.setVorSprache('fr');
  assert.equal(V.vorSpracheAktiv(), 'fr');
  assert.equal(V.STRINGS.spracheUmschalter, 'Langue');
  assert.equal(V.textsatzRegeln().sprachkennung, 'fr-FR');
});

test('[Vor-Entschlüsseln·Lese-App·FR] das eingebackene Bündel (window.__vorDepotKonfiguration) ist der Ladeweg, auch als JSON-Text', async () => {
  const { V, sandbox } = ladeLesen({ ohneSaat: true });
  assert.deepEqual([...await V.vorDepotTextsatzPruefenLesen(undefined, OPTS)], [], 'ohne Bündel: kein Angebot');
  sandbox.window.__vorDepotKonfiguration = [JSON.stringify(await buendel('intern'))];
  assert.equal(V._vorDepotBuendelLesen().length, 1);
  assert.deepEqual([...await V.vorDepotTextsatzPruefenLesen(undefined, OPTS)], ['fr']);
  sandbox.window.__vorDepotKonfiguration = { kein: 'Array' };
  assert.deepEqual([...V._vorDepotBuendelLesen()], []);
});

test('[Vor-Entschlüsseln·Lese-App·FR] erscheinen nicht: unsigniert, falsche Signatur, fremder modulTyp, fremde Ausgabestelle', async () => {
  const faelle = {
    unsigniert: modul(),
    'falsche Signatur': await buendel('intern', null, { falscherSchluessel: true }),
    'fremder modulTyp': await buendel('intern', modul({ modulTyp: 'branding' })),
    'fremde Ausgabestelle': await buendel('herausgeber'),
    'Zertifikat vertauscht': Object.assign(await buendel('intern'), { ausstellerZertifikatJws: (await buendel('herausgeber')).ausstellerZertifikatJws }),
  };
  for (const [name, b] of Object.entries(faelle)) {
    const { V } = ladeLesen({ ohneSaat: true });
    assert.deepEqual([...await V.vorDepotTextsatzPruefenLesen([b], OPTS)], [], name + ': kein Angebot');
    assert.doesNotMatch(V.sprachUmschalterHTML(), /sprache-fr|Français/, name);
    V.setVorSprache('fr');
    assert.ok(['de', 'en'].includes(V.vorSpracheAktiv()), name + ': gewählt bleibt eine eigene Sprache');
  }
  // Ein kaputtes Bündel verwirft nur sich selbst.
  const { V } = ladeLesen({ ohneSaat: true });
  assert.deepEqual([...await V.vorDepotTextsatzPruefenLesen([faelle.unsigniert, '{kaputt', await buendel('intern')], OPTS)], ['fr']);
});

test('[Vor-Entschlüsseln·Lese-App·FR] der Satz gilt nur ohne offene Datei; Zusicherungssätze nimmt er vor dem Entschlüsseln nicht', async () => {
  const { V } = ladeLesen({ ohneSaat: true });
  const zusicherung = 'strings:klartextHinweis.text';
  await V.vorDepotTextsatzPruefenLesen([await buendel('intern', modul({ texte: { [SATZ]: 'Langue', [zusicherung]: 'Ce fichier n’est pas chiffré.' } }))], OPTS);
  V.setVorSprache('fr');
  assert.equal(V.textLesen(SATZ), 'Langue');
  assert.equal(V.textLesen(zusicherung), null, 'der Zusicherungssatz kommt nicht aus dem Vor-Depot-Modul');
  V.setData({ schemaVersion: 75, menschen: [], textsatzModule: [], textsprache: 'fr' });
  assert.equal(V.textLesen(SATZ), null, 'mit offener Datei gilt deren Sprache, nicht das Vor-Depot-Modul');
});

test('[Vor-Entschlüsseln·Lese-App·FR·Rot-Beweis] ohne die Kette erschiene das unsignierte Modul', async () => {
  const roh = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  // Seit U2-ADR-535 (18.12.2026) steht die Kette im gemeinsamen Helfer _vorDepotBuendelKettePruefen; ersetzt wird ihr Aufruf samt Prüfstufe.
  const a = roh.indexOf('      const tv = await _vorDepotBuendelKettePruefen(roh, opts);\n      if (!tv.gueltig || tv.nutzlast.modulTyp !== \'textsatz\') continue;');
  const e = roh.indexOf('      const sprache = tv.nutzlast.sprache;');
  assert.ok(a > 0 && e > a, 'Vorbedingung: die Kette steht in vorDepotTextsatzPruefenLesen');
  const ohneKette = roh.slice(0, a) + '      const tv = { nutzlast: typeof roh === \'string\' ? JSON.parse(roh) : roh };\n' + roh.slice(e);
  const { V } = ladeLesen({ ohneSaat: true, html: ohneKette });
  assert.deepEqual([...await V.vorDepotTextsatzPruefenLesen([modul()], OPTS)], ['fr'], 'Rot-Beweis: ohne Kette steht das unsignierte Modul im Angebot');
});
