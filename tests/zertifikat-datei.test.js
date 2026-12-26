'use strict';
/* tools/lib/zertifikat-datei.js — ein Zertifikat aus certJws, proof.jws oder providerCredentialJws (16.09.2026).
   Frei erfundene JWS-Formen, keine Signatur: der Leser prüft nicht, er findet nur das Feld. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeIssuer } = require('./load-issuer.js');
const { zertifikatJwsAusDatei, FELDER, schluesseldateiOeffnen, schluesseldateiSatz, SCHLUESSELDATEI_SAETZE } = require('../tools/lib/zertifikat-datei.js');

const JWS = 'eyJhbGciOiJFZERTQSJ9.eyJ4IjoxfQ.c2lnbmF0dXI';
const ANDERE = 'eyJhbGciOiJFZERTQSJ9.eyJ4IjoyfQ.c2lnbmF0dXI';

test('[Zertifikatsdatei] alle drei Formen der Erzeuger liefern dieselbe JWS und nennen ihr Feld', () => {
  assert.deepEqual(FELDER, ['certJws', 'id', 'proof.jws', 'providerCredentialJws']);
  assert.deepEqual(zertifikatJwsAusDatei({ certJws: JWS }), { jws: JWS, feld: 'certJws' });
  assert.deepEqual(zertifikatJwsAusDatei({ issuer: 'did:web:vivodepot.de', credentialSubject: {}, proof: { type: 'JsonWebSignature2020', jws: JWS } }), { jws: JWS, feld: 'proof.jws' });
  assert.deepEqual(zertifikatJwsAusDatei({ providerCredentialJws: JWS, templateJws: ANDERE }), { jws: JWS, feld: 'providerCredentialJws' });
  assert.equal(zertifikatJwsAusDatei({ certJws: JWS, ausstellerZertifikatJws: ANDERE }).jws, JWS, 'das Kunden-Bündel: certJws, nicht das Aussteller-Zertifikat daneben');
  assert.equal(zertifikatJwsAusDatei({ certJws: JWS, providerCredentialJws: JWS }).jws, JWS, 'gleiche JWS in zwei Feldern ist eindeutig');
});

test('[Zertifikatsdatei·Rot-Beweis] keine JWS, eine kaputte JWS oder zwei verschiedene Zertifikate — benannter Abbruch', () => {
  assert.throws(() => zertifikatJwsAusDatei({ anbieterId: 'x' }), /kein Zertifikat: erwartet eine JWS in „certJws", „id"[^]*„proof\.jws"[^]*„providerCredentialJws"/);
  assert.throws(() => zertifikatJwsAusDatei({ proof: { jws: 'nur.zwei' } }), /gefunden, aber keine JWS: proof\.jws/);
  assert.throws(() => zertifikatJwsAusDatei({ certJws: 'a.b.c d' }), /kein Zertifikat/);
  assert.throws(() => zertifikatJwsAusDatei(null), /kein JSON-Objekt/);
  assert.throws(() => zertifikatJwsAusDatei({ certJws: JWS, proof: { jws: ANDERE } }), /verschiedene Zertifikate in certJws und proof\.jws/);
});

/* Die Hüllenschicht .vdkey wirft nur Kennungen; den Satz bildet die Kommandozeile hier. Erfundener Schlüssel. */
const TRAEGER = ['vivodepot-lesen.html', 'vivodepot-studio.html', 'vivodepot-vc-issuer.html', 'vivodepot-schluessel-teilen.html'];
function wuerfeDerHuelle(text) {
  const raus = [];
  for (const name of ['schuetzeSchluesselJwk', 'entschluesseleSchluesselJwk']) {
    const von = text.indexOf('async function ' + name + '(');
    if (von < 0) continue;
    for (const m of text.slice(von, text.indexOf('\n}\n', von)).matchAll(/new Error\('([^']*)'/g)) raus.push(m[1]);
  }
  return raus;
}
const ohneSatz = (wuerfe) => wuerfe.filter((w) => !Object.prototype.hasOwnProperty.call(SCHLUESSELDATEI_SAETZE, w.split(':')[0]));

test('[Schlüsseldatei·Kennung] jeder Wurf der Hüllenschicht ist in jedem Träger eine Kennung mit Satz für die Kommandozeile', () => {
  for (const d of TRAEGER) {
    const wuerfe = wuerfeDerHuelle(fs.readFileSync(path.join(__dirname, '..', d), 'utf8'));
    assert.ok(wuerfe.length >= 1, d + ': die Hüllenschicht wurde nicht gefunden');
    assert.deepEqual(ohneSatz(wuerfe), [], d);
  }
  assert.deepEqual(ohneSatz(wuerfeDerHuelle("async function schuetzeSchluesselJwk(a) {\n  throw new Error('Passphrase fehlt.');\n}\n")), ['Passphrase fehlt.'],
    'Rot-Beweis: ein Satz in der Hüllenschicht fällt auf');
});

test('[Schlüsseldatei·Satz] die Kommandozeile öffnet die Datei und nennt sonst den Grund im Satz, nie die Kennung', async () => {
  const { V } = ladeIssuer();
  const jwk = { kty: 'OKP', crv: 'Ed25519', x: 'erfunden', d: 'erfunden-geheim' };
  const huelle = JSON.parse(JSON.stringify(await V.schuetzeSchluesselJwk(jwk, 'eine-erfundene-Passphrase')));
  assert.equal((await schluesseldateiOeffnen(V, huelle, 'eine-erfundene-Passphrase')).d, jwk.d);
  const faelle = [
    [huelle, 'falsch', 'Falsche Passphrase oder beschädigte Datei.'],
    [Object.assign({}, huelle, { vivodepotProtectedKey: 2 }), 'x', 'Diese .vdkey-Datei trägt Fassung 2 — diese Anwendung kennt nur Fassung 1.'],
    [jwk, 'x', 'Das ist keine geschützte Vivodepot-Schlüsseldatei (.vdkey).'],
  ];
  for (const [datei, pw, satz] of faelle) await assert.rejects(() => schluesseldateiOeffnen(V, datei, pw), (e) => e.message === satz && !e.message.includes(jwk.d));
  assert.equal(schluesseldateiSatz(new Error('ein fremder Grund: mit Doppelpunkt')), 'ein fremder Grund: mit Doppelpunkt');
});
