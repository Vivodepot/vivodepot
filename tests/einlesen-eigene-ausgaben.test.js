'use strict';
/* Eigene Ausgaben zurück (30.11.2026, Einbettung Leseseite). Was Vivodepot selbst in eine PDF einbettet, liest es über die
   Format-Registry wieder ein: die signierte Antwort an eine Stelle, den Widerruf einer Herausgabe (DPV-JSON-LD) und die Bedingung
   einer Vereinbarung. Gehalten wird:
     (a) je Format: der Erkenner nimmt die Datei, der Eintrag legt sie unverändert in den Dokumenten ab (eigenes Dokument);
     (b) die Antwort nur mit eigener Signatur: der Schlüssel kommt aus dem offenen Depot, nicht aus dem Kopf. Eine veränderte
         Nutzlast, ein fremdes Depot und ein fremder Schlüssel mit der eigenen Kennung im Kopf werden abgewiesen, nichts wird abgelegt;
     (c) Rot-Beweis: ohne die drei Registry-Einträge bleibt jede dieser Dateien unerkannt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { formatModuleLesen } = require('../tools/lib/format-module-lesen.js');

const PW = 'eigene-ausgaben-probe-lang-genug-2026';
const NAMEN = ['antwortSignieren', 'eigeneAntwortPruefen', 'uebergabeWiderrufDatensatz', '_jwsB64uFromBytes'];
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

async function depot(V) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  return V;
}
function anfrage(extra) {
  return Object.assign({
    modulTyp: 'anfrage', anfrageVersion: 1, von: 'Verein Beispiel', anbieterId: 'verein/beispiel', zweck: 'Mitgliedschaft', grundlage: 'Satzung',
    vorgang: 'V-1', gestelltAm: '2026-11-30', gueltigBis: '2099-12-31',
    felder: [{ kennung: 'identity.givenName', zweck: 'Anrede', pflicht: true }], antwort: { art: 'datei' },
  }, extra || {});
}
const DATENSATZ = { anfrage: { vorgang: 'V-1' }, sektoren: { identity: { givenName: 'Erika' } } };
const signieren = (V) => V.__zusatz.antwortSignieren(DATENSATZ, anfrage(), null, { jetzt: '2026-11-30T12:00:00Z' });

function widerruf(V) {
  return JSON.stringify(V.__zusatz.uebergabeWiderrufDatensatz({ kennung: 'w-1' }, { kennung: 'w-1', widerrufZeitpunkt: '2026-11-30T12:00:00Z',
    empfaenger: 'Verein Beispiel', urspruenglicherZweck: 'Mitgliedschaft', urspruenglicherZeitpunkt: '2026-11-01T12:00:00Z' }));
}
const BEDINGUNG = JSON.stringify({ art: 'vivodepot-vereinbarung-bedingung', version: 1, agreementId: 'abc-1', status: 'angenommen',
  bedingung: { kennung: 'k1', quelle: 'q', pruefsumme: 'sha256-x' } });

async function einlesen(V, text) {
  const id = V.importFormatErkennen(text, null);
  const def = V.formatListe('import').find((f) => f.id === id);
  assert.ok(def && typeof def.einlesen === 'function', 'erkannt als Eintrag mit eigenem Weg: ' + id);
  let nach = 0, ohne = 0;
  const vorher = (V.getData().mappe || []).length;
  await def.einlesen({ formatId: id, text, rohBytes: null, opts: null, nachEinlesen: () => { nach++; }, ohneDaten: () => { ohne++; } });
  const mappe = V.getData().mappe || [];
  return { id, nach, ohne, neu: mappe.slice(vorher) };
}
function inhalt(eintrag) {
  return Buffer.from(eintrag.inhalt.slice(eintrag.inhalt.indexOf(',') + 1), 'base64').toString('utf8');
}

test('[Eigene Ausgaben·Antwort] die eigene signierte Antwort wird erkannt, geprüft und unverändert abgelegt', async () => {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  await depot(V);
  const jws = await signieren(V);
  assert.equal((await V.__zusatz.eigeneAntwortPruefen(jws)).eigen, true);
  const r = await einlesen(V, jws);
  assert.equal(r.id, 'vivodepot-antwort-eigen');
  assert.deepEqual([r.nach, r.ohne, r.neu.length], [1, 0, 1]);
  assert.equal(r.neu[0].erzeugtVonVivodepot, true, 'eigenes Dokument');
  assert.equal(r.neu[0].mime, 'application/jose');
  assert.equal(inhalt(r.neu[0]), jws, 'byte-gleich');
  assert.match(r.neu[0].beschriftung, /verein\/beispiel/);
});

test('[Eigene Ausgaben·Antwort·Rot-Beweis] veränderte Nutzlast, fremdes Depot, fremder Schlüssel mit eigener Kennung: abgewiesen', async () => {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  await depot(V);
  const jws = await signieren(V);
  const [k, n, s] = jws.split('.');
  const nutzlast = JSON.parse(Buffer.from(n, 'base64url').toString('utf8'));
  const veraendert = [k, b64u(Object.assign({}, nutzlast, { sektoren: { identity: { givenName: 'Mallory' } } })), s].join('.');
  assert.equal((await V.__zusatz.eigeneAntwortPruefen(veraendert)).grund, 'signatur');

  // Ein fremder Schlüssel, der sich mit dem eigenen kid ausgibt: geprüft wird gegen den eigenen Schlüssel, nicht gegen den im Kopf.
  const paar = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const fremdJwk = await webcrypto.subtle.exportKey('jwk', paar.publicKey);
  const kopf = Object.assign({}, JSON.parse(Buffer.from(k, 'base64url').toString('utf8')), { jwk: { kty: 'OKP', crv: 'Ed25519', x: fremdJwk.x } });
  const eingabe = b64u(kopf) + '.' + n;
  const sig = Buffer.from(await webcrypto.subtle.sign('Ed25519', paar.privateKey, Buffer.from(eingabe))).toString('base64url');
  assert.equal((await V.__zusatz.eigeneAntwortPruefen(eingabe + '.' + sig)).grund, 'signatur');

  const anderes = ladeKern({ zusatzBindungen: NAMEN }).V;
  await depot(anderes);
  assert.equal((await anderes.__zusatz.eigeneAntwortPruefen(jws)).grund, 'fremd', 'ein anderes Depot leitet einen anderen Schlüssel ab');

  for (const t of [veraendert, eingabe + '.' + sig]) {
    const r = await einlesen(V, t);
    assert.deepEqual([r.nach, r.ohne, r.neu.length], [0, 1, 0], 'nichts abgelegt');
  }
});

test('[Eigene Ausgaben·Widerruf] der eigene Widerruf (DPV) wird erkannt und unverändert abgelegt', async () => {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  await depot(V);
  const t = widerruf(V);
  const r = await einlesen(V, t);
  assert.equal(r.id, 'vivodepot-widerruf-eigen');
  assert.deepEqual([r.nach, r.ohne, r.neu.length], [1, 0, 1]);
  assert.equal(r.neu[0].erzeugtVonVivodepot, true);
  assert.equal(r.neu[0].mime, 'application/ld+json');
  assert.equal(inhalt(r.neu[0]), t);
  assert.match(r.neu[0].beschriftung, /Verein Beispiel/);
});

/* Der Datensatz, wie ihn die Fassung v1.0.1110 schrieb (mit deren Funktion erzeugt, Angaben erfunden). Der Schreiber steht seit 24.12.2026 in
   formats/dpv-consent.js: er schreibt Zeichen für Zeichen dasselbe, und eine alte Datei wird weiter erkannt und unverändert abgelegt. */
const WIDERRUF_V1110 = '{"@context":{"dpv":"https://w3id.org/dpv#","dct":"http://purl.org/dc/terms/"},"@id":"urn:uuid:w-1","@type":"dpv:ConsentRecord","dct:conformsTo":{"@id":"https://w3id.org/dpv/guides/consent-27560"},"dct:identifier":"w-1","dct:modified":"2026-11-30T12:00:00Z","dpv:hasDataSubject":{"@type":"dpv:DataSubject"},"dpv:hasRecipient":{"@type":"dpv:Recipient","dct:title":"Verein Beispiel"},"dpv:hasPurpose":{"@type":"dpv:Purpose","dct:description":"Mitgliedschaft"},"dpv:hasConsentStatus":[{"@type":"dpv:ConsentGiven","dct:date":"2026-11-01T12:00:00Z"},{"@type":"dpv:ConsentWithdrawn","dct:date":"2026-11-30T12:00:00Z"}],"dpv:hasPersonalData":{"@type":"dpv:PersonalData","dct:description":"Kopie der Satzung"}}';
test('[Eigene Ausgaben·Widerruf·v1110] der Datensatz bleibt zeichengleich, und eine Datei aus v1.0.1110 wird weiter gelesen', async () => {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  await depot(V);
  const angaben = { kennung: 'w-1', widerrufZeitpunkt: '2026-11-30T12:00:00Z', empfaenger: 'Verein Beispiel', urspruenglicherZweck: 'Mitgliedschaft', urspruenglicherZeitpunkt: '2026-11-01T12:00:00Z' };
  const schreib = (eintrag) => JSON.stringify(V.__zusatz.uebergabeWiderrufDatensatz(eintrag, angaben));
  assert.equal(schreib({ kennung: 'w-1', umfang: 'Kopie der Satzung' }), WIDERRUF_V1110);
  const ohneUmfang = JSON.parse(WIDERRUF_V1110);
  delete ohneUmfang['dpv:hasPersonalData'];
  assert.equal(schreib({ kennung: 'w-1' }), JSON.stringify(ohneUmfang), 'ein Eintrag ohne Umfang trägt ihn nicht');
  const r = await einlesen(V, WIDERRUF_V1110);
  assert.equal(r.id, 'vivodepot-widerruf-eigen');
  assert.equal(inhalt(r.neu[0]), WIDERRUF_V1110);
  assert.match(r.neu[0].dateiname, /\.jsonld$/);
  // Rot-Beweis: ein anderer Leitfaden oder ein anderer Typ ist kein eigener Widerruf.
  for (const [von, zu] of [['consent-27560', 'consent-anders'], ['dpv:ConsentRecord', 'dpv:Notice']]) assert.notEqual(V.importFormatErkennen(WIDERRUF_V1110.replace(von, zu), null), 'vivodepot-widerruf-eigen', zu);
});

test('[Eigene Ausgaben·Bedingung] die Bedingung einer Vereinbarung wird erkannt und unverändert abgelegt', async () => {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  await depot(V);
  const r = await einlesen(V, BEDINGUNG);
  assert.equal(r.id, 'vivodepot-vereinbarung-bedingung');
  assert.deepEqual([r.nach, r.ohne, r.neu.length], [1, 0, 1]);
  assert.equal(r.neu[0].erzeugtVonVivodepot, true);
  assert.equal(inhalt(r.neu[0]), BEDINGUNG);
});

test('[Negativprobe] [Eigene Ausgaben·Rot-Beweis] ohne die drei Registry-Einträge bleiben die Dateien unerkannt', async () => {
  // Seit 22.12.2026 stehen auch die eigenen Formate in Format-Modulen; die Gegenprobe nimmt die drei Module aus dem gebackenen Produkt.
  const drei = ['vivodepot-antwort-eigen', 'vivodepot-widerruf-eigen', 'vivodepot-vereinbarung-bedingung'];
  const text = ladeKern().html;
  const module = formatModuleLesen(text);
  const rest = module.filter((m) => !drei.includes(m.format));
  assert.equal(module.length - rest.length, 3, 'Vorbedingung: das Produkt trägt die drei Module');
  const tmp = path.join(os.tmpdir(), 'eigene-ausgaben-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, text.replace(/(\/\* AB_WERK_FORMAT_EINTRAEGE:BEGIN \*\/\n)[\s\S]*?(\/\* AB_WERK_FORMAT_EINTRAEGE:END \*\/)/,
    (_, a, e) => a + 'const AB_WERK_FORMAT_EINTRAEGE = ' + JSON.stringify(rest) + ';\n' + e));
  try {
    const { V } = ladeKern({ htmlPfad: tmp, zusatzBindungen: NAMEN });
    await depot(V);
    const jws = await signieren(V);
    for (const t of [jws, widerruf(V), BEDINGUNG]) {
      const id = V.importFormatErkennen(t, null);
      assert.ok(!['vivodepot-antwort-eigen', 'vivodepot-widerruf-eigen', 'vivodepot-vereinbarung-bedingung'].includes(id), String(id));
      const def = id && V.formatListe('import').find((f) => f.id === id);
      assert.ok(!def || typeof def.einlesen !== 'function', 'kein eigener Weg: ' + id);
    }
  } finally {
    fs.rmSync(tmp, { force: true });
  }
});
