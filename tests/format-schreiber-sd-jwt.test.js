'use strict';
/* ═════════════════════════════════════════════════════════════════
   sd-jwt@1 als Schreibart für Formatmodule (09.12.2026, Nachtrag zu U2-ADR-074 und U2-ADR-257)
   ─────────────────────────────────────────────────────────────────
   Gehalten wird:
   · Ein Ausgabe-Modul mit `schreiber: 'sd-jwt@1'` und `vct` ergibt einen Kanal, der das Credential-Objekt { vct, claims } baut
     (`kompakt`); die kompakte Form schreibt formatAusgabeErzeugen beim Speichern, wie bei den eingebauten Credential-Exporten.
   · Eine Liste geht als EIN Claim hinaus, hinter denselben Toren wie jede Listenzuordnung (sensibles Unterfeld nur mit Zustimmung).
   · Rundweg: die Datei besteht die eigene Bindungsprüfung (sdJwtOffenlegungenGebunden) und kommt über sdJwtKompaktLesen mit
     denselben Claims zurück; jeder Digest in `_sd` ist SHA-256 der Offenlegung (gegen node:crypto gerechnet, nicht gegen den Kern).
   · Ein `vct` außerhalb des eigenen Namensraums bekommt an einem selbst angedockten Modul keinen Kanal.
   · Beim Andocken abgewiesen: ohne `vct`, Umschlag, Anhang, vorbehaltener Claim-Name (auch vct#integrity, aud, jti), `_sd` oder `...`
     in irgendeinem Pfadteil, ein Ziel als Stufenliste statt Text, `vct` an einem anderen Schreiber.
   ROT-BEWEIS: eine vertauschte Offenlegung fällt in der Bindungsprüfung; ohne `kompakt` stünde JSON statt der kompakten Form in der
   Datei (Gegenprobe über formatSerialisieren); ohne Zustimmung fehlt die IBAN, mit ihr steht sie da.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { sourceText } = require('./helfer/source-functions.js');

const KONTEN = [
  { id: 'k1', accountType: 'Girokonto', iban: 'DE02120300000000202051', note: 'Gehalt' },
  { id: 'k2', accountType: 'Tagesgeld', iban: 'DE02500105170137075030' },
];
const MODUL = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'konten-sd-jwt-probe', richtung: 'export',
  sektor: 'finance', label: 'Konten Probe', schreiber: 'sd-jwt@1', vct: 'urn:vivodepot:konten-probe',
  zuordnung: [{ liste: 'accounts', ziel: 'accounts', zeile: { account_type: 'accountType', iban: 'iban' } }] };

async function kern(module) {
  const { V } = ladeKern();
  await V.depotAnlegen('sd-jwt-schreiber-pw-2026');
  const d = V.getData();
  d.sektoren.finance = Object.assign({}, d.sektoren.finance, { accounts: KONTEN });
  d.formatModule = (Array.isArray(d.formatModule) ? d.formatModule : []).concat(module);
  V.setData(d);
  return V;
}
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const nutzlast = (kompakt) => JSON.parse(Buffer.from(kompakt.split('~')[0].split('.')[1], 'base64url').toString('utf8'));

test('[sd-jwt@1·Kanal] ein Modul mit vct ergibt einen kompakten Kanal; die Liste geht als ein Claim, die IBAN nur mit Zustimmung', async () => {
  const V = await kern([MODUL]);
  const k = V.exportFormatFuerId('konten-sd-jwt-probe');
  assert.ok(k, 'Kanal entsteht');
  assert.equal(k.kompakt, true);
  assert.equal(k.mime, 'application/dc+sd-jwt');
  assert.equal(k.endung, 'sd-jwt');
  const ohne = k.baue({});
  assert.equal(ohne.vct, 'urn:vivodepot:konten-probe', 'der Typ kommt aus dem Modul');
  assert.deepEqual(ohne.claims, { accounts: [{ account_type: 'Girokonto' }, { account_type: 'Tagesgeld' }] }, 'ohne Zustimmung keine IBAN');
  const mit = k.baue({ sensibel: true });
  assert.deepEqual(mit.claims.accounts, [{ account_type: 'Girokonto', iban: 'DE02120300000000202051' },
    { account_type: 'Tagesgeld', iban: 'DE02500105170137075030' }], 'Rot-Beweis: mit Zustimmung steht die IBAN da');
});

test('[sd-jwt@1·Rundweg] die kompakte Form besteht die eigene Bindungsprüfung und kommt mit denselben Claims zurück', async () => {
  const V = await kern([MODUL]);
  const k = V.exportFormatFuerId('konten-sd-jwt-probe');
  const roh = k.baue({ sensibel: true });
  const aus = await V.formatAusgabeErzeugen(k, roh);
  assert.match(aus.inhalt, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*~/, 'kompakte Form, kein JSON');
  assert.ok(aus.endung === 'sd-jwt' || aus.endung === 'jwt');
  const p = nutzlast(aus.inhalt);
  assert.equal(p.vct, 'urn:vivodepot:konten-probe');
  assert.equal(p._sd_alg, 'sha-256');
  const offen = aus.inhalt.split('~').slice(1).filter(Boolean);
  assert.equal(offen.length, 1, 'eine Offenlegung für den einen Claim, keine je Element');
  for (const d of offen) assert.ok(p._sd.includes(b64u(nodeCrypto.createHash('sha256').update(d).digest())), 'Digest = SHA-256 der Offenlegung');
  const gebunden = await V.sdJwtOffenlegungenGebunden(aus.inhalt);
  assert.equal(gebunden.gebunden, true, JSON.stringify(gebunden));
  const zurueck = V.sdJwtKompaktLesen(aus.inhalt);
  assert.equal(zurueck.vct, 'urn:vivodepot:konten-probe');
  assert.deepEqual(zurueck.claims, roh.claims);
});

test('[sd-jwt@1·Rot-Beweis] eine fremde Offenlegung fällt in der Bindungsprüfung; ohne kompakt stünde JSON in der Datei', async () => {
  const V = await kern([MODUL]);
  const k = V.exportFormatFuerId('konten-sd-jwt-probe');
  const roh = k.baue({});
  const aus = await V.formatAusgabeErzeugen(k, roh);
  const fremd = Buffer.from(JSON.stringify(['c2FsejEyMzQ1Njc4OTAxMg', 'accounts', [{ account_type: 'Depot' }]])).toString('base64url');
  const teile = aus.inhalt.split('~');
  const vertauscht = [teile[0], fremd, ''].join('~');
  const g = await V.sdJwtOffenlegungenGebunden(vertauscht);
  assert.equal(g.gebunden, false, 'eine nicht gebundene Offenlegung wird abgewiesen');
  assert.deepEqual(JSON.parse(V.formatSerialisieren(roh)), JSON.parse(JSON.stringify(roh)), 'Gegenprobe: der JSON-Weg schriebe JSON, keine kompakte Form');
});

test('[sd-jwt@1·Tor] ein fremder vct bekommt an einem selbst angedockten Modul keinen Kanal; der eigene schon', async () => {
  const fremd = Object.assign({}, MODUL, { format: 'konten-fremd-probe', vct: 'urn:eudi:pid:1' });
  const V = await kern([MODUL, fremd]);
  assert.equal(V.formatModulPruefen(fremd).gueltig, true, 'die Form trägt');
  assert.equal(V.exportFormatFuerId('konten-fremd-probe'), undefined, 'ohne verifizierte Signatur kein Kanal für einen fremden Typ');
  assert.ok(V.exportFormatFuerId('konten-sd-jwt-probe'), 'Gegenprobe: der eigene Namensraum trägt');
});

test('[sd-jwt@1·Andocken] abgewiesen: ohne vct, Umschlag, Anhang, vorbehaltener Claim, vct an json@1', () => {
  const { V } = ladeKern();
  const grund = (m) => V.formatModulPruefen(m).grund;
  const ohneVct = Object.assign({}, MODUL); delete ohneVct.vct;
  assert.equal(grund(ohneVct), 'schreiber-sdjwt-vct');
  assert.equal(grund(Object.assign({}, MODUL, { quelle: 'Dokument' })), 'schreiber-sdjwt-umschlag');
  assert.equal(grund(Object.assign({}, MODUL, { zuordnung: [{ feld: 'accounts', ziel: 'a' }, { anhang: 'bescheid', ziel: 'b' }] })), 'schreiber-sdjwt-zuordnung');
  for (const ziel of ['iss', 'vct.x', '_sd', 'cnf', 'vct#integrity', 'aud', 'jti', 'adresse._sd', ['liste', '...'], ['a', '_sd', 'b'], ['liste', 'eintrag']]) {
    assert.equal(grund(Object.assign({}, MODUL, { zuordnung: [{ feld: 'accounts', ziel }] })), 'schreiber-sdjwt-ziel', JSON.stringify(ziel));
  }
  // Rot-Beweis der Tiefenregel: dieselben Pfade ohne den vorbehaltenen Teil tragen; `_sd_alg` und `iss` in der Tiefe sind gewöhnliche Namen.
  for (const ziel of ['adresse.sd', 'liste.eintrag', 'adresse._sd_alg', 'konto.iss']) {
    assert.equal(V.formatModulPruefen(Object.assign({}, MODUL, { zuordnung: [{ feld: 'accounts', ziel }] })).gueltig, true, JSON.stringify(ziel));
  }
  assert.equal(grund(Object.assign({}, MODUL, { schreiber: 'json@1' })), 'vct-ohne-sd-jwt');
  assert.equal(grund(Object.assign({}, MODUL, { vct: 'kein uri' })), 'vct');
  assert.equal(V.formatModulPruefen(MODUL).gueltig, true, 'Gegenprobe: das Modul selbst trägt');
});

// Das Salz einer Offenlegung (25.12.2026): Bis v1116 schrieb die Quelldatei ohne Zufallsquelle ein Salz aus sechzehn Nullbytes. Im Produkt war das
// nicht erreichbar. Mit bekanntem Salz ließe sich ein zurückgehaltener Wert aus seinem Digest erraten.
const RUECKFALL = '(webCrypto.getRandomValues ? webCrypto.getRandomValues(new Uint8Array(16)) : new Uint8Array(16))';
function schreiber(webCrypto, text = sourceText('crypto/sd-jwt.js')) {
  const text64 = (s) => Buffer.from(s, 'utf8').toString('base64url');
  return new Function(text + '\nreturn source_sd_jwt();')().connect({ webCrypto, Utf8Encoder: TextEncoder, Json: JSON, base64urlFromBytes: b64u,
    base64urlFromText: text64, keyForOutput: () => null })['sd-jwt.serialize'];
}
const salze = (aus) => aus.disclosures.map((d) => JSON.parse(Buffer.from(d, 'base64url').toString('utf8'))[0]);
const OHNE_ZUFALL = { subtle: nodeCrypto.webcrypto.subtle };
const ANGABEN = { claims: { a: 'gleich', b: 'gleich' } };

test('[sd-jwt@1·Salz] je Offenlegung ein eigenes Salz aus 16 Bytes; ohne Zufallsquelle entsteht keine Datei', async () => {
  const s = salze(await schreiber(nodeCrypto.webcrypto)(ANGABEN));
  assert.deepEqual(s.map((x) => Buffer.from(x, 'base64url').length), [16, 16]);
  assert.notEqual(s[0], s[1]);
  await assert.rejects(schreiber(OHNE_ZUFALL)(ANGABEN), /getRandomValues/);
});

test('[sd-jwt@1·Salz·Rot-Beweis] mit dem früheren Rückfall entstünde ohne Zufallsquelle ein Salz aus Nullbytes', async () => {
  const text = sourceText('crypto/sd-jwt.js'), stelle = 'webCrypto.getRandomValues(new Uint8Array(16))';
  assert.equal(text.split(stelle).length, 2, 'Vorbedingung: das Salz entsteht an einer Stelle');
  const s = salze(await schreiber(OHNE_ZUFALL, text.replace(stelle, () => RUECKFALL))(ANGABEN));
  assert.deepEqual(s, Array(2).fill(b64u(Buffer.alloc(16))));
});
