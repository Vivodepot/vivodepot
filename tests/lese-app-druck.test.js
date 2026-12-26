'use strict';
/* ═════════════════════════════════════════════════════════════════
   Lese-App · die geöffnete Datei wieder ausgeben (U2-ADR-535, Entscheidung vom 18.12.2026).
   Die Lese-App gibt die eingelesene Datei Byte für Byte aus: als Datei, als PDF mit der Datei als Anhang (/Source) und als QR-Serie.
   Welche Wege es gibt, sagt ein geprüftes Format-Modul aus dem Vor-Depot-Bündel (schreiber lese-ausgabe@1); ohne Modul keiner.
   Geprüft:
     (a) der Datei-Weg gibt dieselben Bytes aus (sha256 gleich), über den einen Download-Pfad;
     (b) das PDF trägt die Datei byte-gleich als Anhang /Source, und die Lese-App liest es wieder ein;
     (c) die QR-Serie setzt sich zur Datei zusammen, eine zu große oder binäre Datei bekommt den Hinweis;
     (d) ohne geprüftes Modul kein Weg: unsigniert, falsche Signatur, fremder Schreiber, fremder Weg;
     (e) entladen(), Abbrechen und Eingänge ohne Datei verwerfen die Bytes; ein eingelesenes PDF gibt seinen Anhang weiter;
     Auflagen der Krypto-Durchsicht (18.12.2026): K1 eine Quelle mit dem Druck, K2 keine Marker im Blatt und in den Metadaten,
     K3 offenes Schloss und kein PDF-Passwort, K6 kein Krypto-Aufruf im Ausgabeweg;
     (f) Rot-Beweis: ein Weg, der das Depot im Speicher ausgibt, lässt die Probe anschlagen.
   Das Bündel baut die Kette wie tests/lese-app-vor-depot-sprachmodul.test.js (Test-Anker, kein Schlüsselmaterial).
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');

const HTML = mitBibliothekenLesen(LESEN_PATH);
const ANKER_PRIV = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE', x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60', key_ops: ['sign'], ext: true,
});
const OPTS = Object.freeze({ ankerJwk: Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: ANKER_PRIV.x }), jetzt: '2026-09-16T12:00:00Z' });

const AUSGABE = Object.freeze({ modulTyp: 'format', format: 'lese-app-ausgabe', moduleVersion: 1, richtung: 'export',
  schreiber: 'lese-ausgabe@1', label: 'Probe', sprache: 'de', wege: ['datei', 'pdf', 'qr'] });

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
async function buendel(inhalt, opt) {
  const { V } = ladeKern({ blank: true });
  const signieren = async (nutzlast, jwk) => V._signJWS(nutzlast, await V._jwsImportSignKey(jwk), {});
  const zw = await paar(); const blatt = await paar(); const fremd = await paar();
  return {
    ausstellerZertifikatJws: await signieren(zert('vivodepot-ausgabestelle', V.AUSGABESTELLE_ANBIETERTYP, zw.pub), ANKER_PRIV),
    providerCredentialJws: await signieren(zert('vivodepot', 'vivodepot/anbieter', blatt.pub), zw.priv),
    modulSignaturJws: await signieren(inhalt || AUSGABE, (opt && opt.falscherSchluessel) ? fremd.priv : blatt.priv),
  };
}

/* Die Lese-App mit jsPDF (wie tests/lese-antwort-pdf.test.js); Downloads werden festgehalten statt ausgeführt. */
function lesenMitAusgabe() {
  const g = ladeLesen();
  const m = HTML.indexOf('@vd-lib name="jspdf"');
  const auf = HTML.indexOf('>', HTML.indexOf('<script', m)) + 1;
  const fenster = { atob: (b) => Buffer.from(b, 'base64').toString('binary'), btoa: (t) => Buffer.from(t, 'binary').toString('base64'),
    TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, console, navigator: { userAgent: 'node' }, document: undefined };
  fenster.window = fenster; fenster.self = fenster; fenster.globalThis = fenster;
  vm.runInNewContext(HTML.slice(auf, HTML.indexOf('</script>', auf)), fenster);
  const sb = g.sandbox;
  sb.window.jspdf = fenster.jspdf;
  sb.Blob = Blob;
  const gespeichert = [];
  // Die Frage nach dem Einbetten hat ihre Stelle nur auf dem Antwort-Blatt; in der Ansicht eines Depots gibt es sie nicht.
  const altGet = g.document.getElementById;
  g.document.getElementById = (id) => (id === 'antwort-pdf-frage' ? null : altGet(id));
  // Die QR-Bibliothek (wie tests/lese-antwort-qr.test.js): der Lader führt nur die beiden Hauptblöcke aus.
  const q = HTML.indexOf('@vd-lib name="qrcode-generator"');
  const qa = HTML.indexOf('>', HTML.indexOf('<script', q)) + 1;
  vm.runInContext(HTML.slice(qa, HTML.indexOf('</script>', qa)), sb);
  const altCreate = g.document.createElement;
  g.document.createElement = (t) => { const e = altCreate(t); if (t === 'a') e.click = () => gespeichert.push(e.download); return e; };
  vm.runInContext('globalThis.__blobs = []; URL.createObjectURL = (b) => { __blobs.push(b); return "blob:x"; }; URL.revokeObjectURL = () => {};', sb);
  const blobs = () => vm.runInContext('__blobs', sb);
  return { V: g.V, g, sb, gespeichert, blobs };
}
const sha = (b) => crypto.createHash('sha256').update(Buffer.from(b)).digest('hex');
// Eine Datei, wie sie ankommt: Text mit Umlauten und einem Zeichen außerhalb der BMP, damit „byte-gleich“ etwas prüft.
const DATEI = new TextEncoder().encode(JSON.stringify({ dateiTyp: 'probe', text: 'Grüße — Ünïcödé 𝄞', n: [1, 2, 3] }, null, 2) + '\n');

test('[Lese-App·Ausgabe·Modul] ohne geprüftes Modul gibt es keinen Weg', async () => {
  const { V } = ladeLesen({ ohneSaat: true });
  assert.deepEqual([...await V.vorDepotAusgabePruefenLesen([], OPTS)], [], 'ohne Bündel');
  V.geoeffneteDateiSetzen(DATEI, 'a.json', 'application/json');
  assert.equal(V.ausgabeMoeglich(), false);
  assert.equal(V.ausgabeKnoepfeHTML(), '');
  assert.deepEqual([...await V.vorDepotAusgabePruefenLesen([await buendel(null, { falscherSchluessel: true })], OPTS)], [], 'falsche Signatur');
  const unsigniert = { providerCredentialJws: 'x.y.z', modulSignaturJws: 'x.y.z' };
  assert.deepEqual([...await V.vorDepotAusgabePruefenLesen([unsigniert], OPTS)], [], 'unsigniert');
  assert.deepEqual([...await V.vorDepotAusgabePruefenLesen([await buendel(Object.assign({}, AUSGABE, { schreiber: 'json@1' }))], OPTS)], [], 'fremder Schreiber');
  assert.deepEqual([...await V.vorDepotAusgabePruefenLesen([await buendel(Object.assign({}, AUSGABE, { wege: ['datei', 'mail'] }))], OPTS)], [], 'fremder Weg');
  assert.equal(V.leseAusgabeModulPruefen(Object.assign({}, AUSGABE, { richtung: 'import' })), null, 'Eingabe ist keine Ausgabe');
  // Mit geprüftem Modul: genau seine Wege, in fester Reihenfolge, als Knöpfe.
  assert.deepEqual([...await V.vorDepotAusgabePruefenLesen([await buendel(Object.assign({}, AUSGABE, { wege: ['qr', 'datei'] }))], OPTS)], ['datei', 'qr']);
  assert.equal(V.ausgabeMoeglich(), true);
  const html = V.ausgabeKnoepfeHTML();
  assert.match(html, /id="btn-ausgabe-datei"[^>]*>Datei sichern</);
  assert.match(html, /id="btn-ausgabe-qr"[^>]*>QR-Codes</);
  assert.doesNotMatch(html, /btn-ausgabe-pdf/);
});

test('[Lese-App·Ausgabe] der Datei-Weg gibt dieselben Bytes aus', async () => {
  const { V, gespeichert, blobs } = lesenMitAusgabe();
  await V.vorDepotAusgabePruefenLesen([await buendel()], OPTS);
  V.geoeffneteDateiSetzen(DATEI, 'Depot Lena (Kopie).vivodepot', '');
  await V.geoeffneteDateiAusgeben('datei');
  assert.deepEqual(gespeichert, ['Depot-Lena-Kopie-.vivodepot']);
  const raus = new Uint8Array(await blobs()[0].arrayBuffer());
  assert.equal(sha(raus), sha(DATEI), 'Byte für Byte dieselbe Datei');
  assert.equal(blobs()[0].type, 'application/octet-stream');
  // Ein Weg, den das Modul nicht nennt, gibt nichts aus.
  await V.vorDepotAusgabePruefenLesen([await buendel(Object.assign({}, AUSGABE, { wege: ['qr'] }))], OPTS);
  await V.geoeffneteDateiAusgeben('datei');
  assert.equal(gespeichert.length, 1);
});

test('[Lese-App·Ausgabe] das PDF trägt die Datei byte-gleich als Anhang und wird wieder eingelesen', async () => {
  const { V, sb, gespeichert, blobs } = lesenMitAusgabe();
  await V.vorDepotAusgabePruefenLesen([await buendel()], OPTS);
  V.geoeffneteDateiSetzen(DATEI, 'antwort.json', 'application/json');
  const modell = V.ausgabePdfModell(V._geoeffneteDatei);
  assert.equal(modell.anhaenge.length, 1);
  assert.equal(modell.anhaenge[0].beziehung, 'quelle');
  // Ohne Frage-Stelle im Dokument fällt die Frage weg und der Anhang bleibt (wie in tests/lese-antwort-pdf.test.js).
  await V.geoeffneteDateiAusgeben('pdf', 'primaer');
  assert.deepEqual(gespeichert, ['antwort.pdf']);
  const pdf = new Uint8Array(await blobs()[0].arrayBuffer());
  assert.equal(Buffer.from(pdf.slice(0, 5)).toString('latin1'), '%PDF-');
  const anh = await vm.runInContext('pdfAnhaengeLesen', sb)(pdf);
  assert.equal(anh.length, 1);
  assert.equal(anh[0].beziehung, 'Source');
  assert.equal(sha(anh[0].bytes), sha(DATEI), 'der Anhang ist die Datei, Byte für Byte');
});

test('[Lese-App·Ausgabe] die QR-Serie setzt sich zur Datei zusammen, eine zu große Datei bekommt den Hinweis', async () => {
  const { V } = lesenMitAusgabe();
  V.geoeffneteDateiSetzen(DATEI, 'a.json', 'application/json');
  const m = V.ausgabeQrModell(V._geoeffneteDatei);
  assert.equal(m.zuGross, false);
  const zusammen = m.teile.map((t) => t.rahmen.split('|').slice(3).join('|')).join('');
  assert.equal(sha(new TextEncoder().encode(zusammen)), sha(DATEI), 'die Teile ergeben die Datei');
  assert.match(m.teile[0].unterschrift, /Teil 1 von 1/);
  const gross = new TextEncoder().encode('x'.repeat(600 * 12 + 1));
  assert.equal(V.ausgabeQrModell({ bytes: gross }).zuGross, true, 'mehr als zwölf Teile');
  assert.equal(V.ausgabeQrModell({ bytes: new Uint8Array([0xff, 0xfe, 0x00]) }).zuGross, true, 'kein Text');
});

test('[Lese-App·Ausgabe] entladen, Abbrechen und ein Eingang ohne Datei verwerfen die gehaltenen Bytes', () => {
  const { V, sb } = lesenMitAusgabe();
  V.geoeffneteDateiSetzen(DATEI, 'a.json', 'application/json');
  V.entladen();
  assert.equal(V._geoeffneteDatei, null, 'entladen');
  const w = HTML.indexOf('function renderWelcome(');
  assert.match(HTML.slice(w, w + 200), /geoeffneteDateiSetzen\(null\)/, 'Abbrechen oder Zurück führt über renderWelcome, das die Bytes verwirft');
  V.geoeffneteDateiSetzen(DATEI, 'a.json', 'application/json');
  vm.runInContext('verarbeiteQrText("kein Inhalt", null, () => {}, null)', sb);
  assert.equal(V._geoeffneteDatei, null, 'ein Eingang ohne Datei (QR, Einfügen) hat keinen Datei-Weg');
  assert.equal(V.ausgabeMoeglich(), false);
  // Neue Dateiwahl: das Nullen steht vor dem Lesen, auch wenn die neue Datei zu groß ist.
  const a = HTML.indexOf('function onDateiGewaehlt(');
  const r = HTML.slice(a, HTML.indexOf('\n}', a));
  assert.ok(r.indexOf('geoeffneteDateiSetzen(null)') >= 0 && r.indexOf('geoeffneteDateiSetzen(null)') < r.indexOf('EINGANG_DATEI_MAX_BYTES'));
  assert.match(HTML.slice(HTML.indexOf('function renderEmpfaengerQrPasswort('), HTML.indexOf('function renderEmpfaengerQrPasswort(') + 200), /geoeffneteDateiSetzen\(null\)/);
});

test('[Lese-App·Ausgabe] ein eingelesenes PDF gibt seinen Anhang ins PDF, kein PDF im PDF', async () => {
  const { V, sb, gespeichert, blobs } = lesenMitAusgabe();
  await V.vorDepotAusgabePruefenLesen([await buendel()], OPTS);
  const pdfEin = new Uint8Array(vm.runInContext('readerSheetPdf', sb)({ titel: 'ein', abschnitte: [],
    anhaenge: [{ inhalt: DATEI, dateiname: 'a.json', beziehung: 'quelle', mime: 'application/json' }] }));
  V.geoeffneteDateiSetzen(pdfEin, 'ein.pdf', 'application/pdf', { bytes: DATEI, name: 'a.json' });
  await V.geoeffneteDateiAusgeben('datei');
  assert.equal(sha(new Uint8Array(await blobs()[0].arrayBuffer())), sha(pdfEin), 'der Datei-Weg gibt das eingelesene PDF aus');
  await V.geoeffneteDateiAusgeben('pdf', 'primaer');
  assert.deepEqual(gespeichert, ['ein.pdf', 'a.pdf']);
  const anh = await vm.runInContext('pdfAnhaengeLesen', sb)(new Uint8Array(await blobs()[1].arrayBuffer()));
  assert.equal(anh.length, 1);
  assert.equal(sha(anh[0].bytes), sha(DATEI), 'der geöffnete Anhang, nicht das PDF');
  assert.notEqual(Buffer.from(anh[0].bytes.slice(0, 5)).toString('latin1'), '%PDF-');
  // Der Lese-Weg reicht den geöffneten Anhang weiter.
  const a = HTML.indexOf('function onDateiGewaehlt(');
  assert.match(HTML.slice(a, HTML.indexOf('\n}', a)), /geoeffneteDateiSetzen\(bytes, datei\.name, datei\.type, erster \?/);
});

/* Die Ströme eines PDF, entpackt wo möglich: Text der Seiten, Metadaten (XMP), Anhang. */
function pdfText(bytes) {
  const zlib = require('node:zlib');
  const roh = Buffer.from(bytes).toString('latin1');
  let alles = roh;
  const re = /stream\r?\n/g; let m;
  while ((m = re.exec(roh))) {
    const ende = roh.indexOf('endstream', m.index);
    try { alles += '\n' + zlib.inflateSync(Buffer.from(roh.slice(m.index + m[0].length, ende), 'latin1')).toString('latin1'); } catch (e) { /* nicht gepackt */ }
  }
  return alles;
}
async function depotGeoeffnet(passwort) {
  const { V: K } = ladeKern();
  await K.depotAnlegen(passwort);
  const d = K.getData();
  d.sektoren.identity = { givenName: 'Maria', familyName: 'Mustermann' };
  // Ein sensibles Feld: verborgen in der Ansicht, also auch im Druck und im Blatt (K1).
  d.sektoren.health = { allergiesMedicationFoodOther: 'SENSIBEL-MARKER-76' };
  K.setData(d);
  const umschlag = await K.depotSerialisieren();
  const umschlagBytes = new TextEncoder().encode(typeof umschlag === 'string' ? umschlag : JSON.stringify(umschlag));
  const l = lesenMitAusgabe();
  const obj = await l.V.leseDepotUmschlag(umschlag, passwort);
  Object.assign(obj, { depotUUID: 'UUID-MARKER-71', ortHinweis: 'ORT-MARKER-72', angehoerigenCache: 'CACHE-MARKER-73', salt: 'SALZ-MARKER-74', kennung: 'KENNUNG-MARKER-75' });
  l.V.setData(obj);
  l.V.geoeffneteDateiSetzen(umschlagBytes, 'Depot.vivodepot', '');
  await l.V.vorDepotAusgabePruefenLesen([await buendel()], OPTS);
  return Object.assign(l, { umschlagBytes });
}

test('[Lese-App·Ausgabe·Klartext] das Blatt kommt aus der Quelle des Drucks und zeigt nicht mehr', async () => {
  const l = await depotGeoeffnet('pw-klartext-1');
  const druck = vm.runInContext('druckBereiche()', l.sb);
  assert.ok(druck.length > 0);
  const blatt = l.V.ausgabePdfModell(l.V._geoeffneteDatei).abschnitte;
  const satz = vm.runInContext('_antwortSaetzeOhneMarkup', l.sb);
  assert.deepEqual(blatt.slice(0, druck.length).map((a) => [a.titel, a.text]), druck.map((b) => [b.name, satz(b.html).join('\n')]));
  assert.equal(blatt.length, druck.length + 1, 'dazu nur die Zeile zum Anhang');
  // Eine Quelle: Druck und Blatt nehmen die Bereiche aus druckBereiche; das Blatt ruft sektorHTML nicht selbst, der Druck nur mit der
  // Kennung aus druckBereiche (dieselbe Senke wie bisher, sektorHTML maskiert selbst).
  const rumpf = (fn) => { const a = HTML.indexOf('function ' + fn + '('); return HTML.slice(a, HTML.indexOf('\n}', a)); };
  for (const fn of ['drucken', 'ausgabePdfModell']) {
    assert.match(rumpf(fn), /druckBereiche\(\)/, fn);
    assert.doesNotMatch(rumpf(fn), /bereicheSichtbarLesen\(/, fn);
  }
  assert.doesNotMatch(rumpf('ausgabePdfModell'), /sektorHTML\(/);
  assert.deepEqual(rumpf('drucken').match(/sektorHTML\([^)]*\)/g), ['sektorHTML(b.id)']);
});

test('[Lese-App·Ausgabe·Klartext] Passwort und Kennungen stehen weder im Blatt noch in den Metadaten', async () => {
  const PW = 'PASSWORT-MARKER-70';
  const l = await depotGeoeffnet(PW);
  await l.V.geoeffneteDateiAusgeben('pdf', 'primaer');
  const pdf = new Uint8Array(await l.blobs()[0].arrayBuffer());
  const text = pdfText(pdf);
  /* Das Blatt zeichnet die Lese-App aus ausgabePdfModell; mit eingebetteter Schrift stehen die Zeichen als Glyphen im PDF, darum
     prüft die Probe beides: das Modell, aus dem die Seite gezeichnet wird, und die Bytes samt entpackten Strömen und Metadaten (XMP). */
  const modell = JSON.stringify(Object.assign({}, l.V.ausgabePdfModell(l.V._geoeffneteDatei), { anhaenge: null }));
  assert.match(modell, /Mustermann/, 'Vorbedingung: das Blatt trägt die Angaben im Klartext');
  assert.match(text, /<x:xmpmeta|\/Info|\/Producer/, 'Vorbedingung: die Metadaten sind im geprüften Text');
  for (const marker of [PW, 'UUID-MARKER-71', 'ORT-MARKER-72', 'CACHE-MARKER-73', 'SALZ-MARKER-74', 'KENNUNG-MARKER-75', 'SENSIBEL-MARKER-76']) {
    assert.ok(!modell.includes(marker), 'nicht im Blatt: ' + marker);
    assert.ok(!text.includes(marker), 'nicht im PDF: ' + marker);
  }
  assert.match(text, /\/Title \((?:\\376\\377|þÿ)?[^)]*\)/);
  assert.doesNotMatch(text, /\/Title \([^)]*Depot/, 'der Titel ist neutral, nicht der Dateiname');
  assert.doesNotMatch(text, /\/Encrypt\b/, 'kein PDF-Passwort');
});

test('[Lese-App·Ausgabe·Klartext] offenes Schloss und der Satz am Knopf', async () => {
  const { V, g } = lesenMitAusgabe();
  await V.vorDepotAusgabePruefenLesen([await buendel()], OPTS);
  V.geoeffneteDateiSetzen(DATEI, 'a.json', 'application/json');
  const html = V.ausgabeKnoepfeHTML();
  const knopf = /<button[^>]*id="btn-ausgabe-pdf"[^>]*>[\s\S]*?<\/button>/.exec(html)[0];
  assert.match(knopf, /title="[^"]*Das PDF ist nicht verschlüsselt\. Wer es hat, kann alles darin lesen\."/);
  assert.match(knopf, /<svg[^>]*aria-hidden="true"><rect[^>]*\/><path d="M8 11V7a4 4 0 0 1 7\.5-2"\/><\/svg>/, 'offenes Schloss');
  assert.doesNotMatch(html.replace(knopf, ''), /<svg/, 'nur der PDF-Weg trägt das Schloss');
  assert.match(HTML, /p\.id = 'ausgabe-pdf-hinweis'; p\.textContent = STRINGS\.antwortPdfUnverschluesselt;/, 'der Satz steht sichtbar über der Ansicht');
  void g;
});

test('[Lese-App·Ausgabe] im Ausgabeweg steht kein Krypto-Aufruf', () => {
  const VERBOTEN = /crypto\.subtle|VdCrypto|[Uu]mschlag|jwe|JWE|verschl|signier|_signJWS|_verifyJWS/;
  for (const fn of ['geoeffneteDateiAusgeben', '_leseAusgaben', 'ausgabePdfModell', 'ausgabeQrModell', '_ausgabeQrZeigen', '_dateiHerunterladen', 'geoeffneteDateiSetzen', 'druckBereiche']) {
    const a = HTML.search(new RegExp('\\n(?:async )?function ' + fn + '\\('));
    assert.ok(a > 0, fn);
    const r = HTML.slice(a, HTML.indexOf('\n}', a + 1));
    assert.doesNotMatch(r, VERBOTEN, fn);
  }
  // Rot-Beweis: ein Weg, der neu verschlüsselte, fiele auf.
  assert.match("const z = await VdCrypto.verschluesseln(d.bytes);", VERBOTEN);
});

test('[Lese-App·Ausgabe·Rot-Beweis] ein Weg, der das Depot im Speicher ausgibt, fiele auf', () => {
  const a = HTML.indexOf('function _leseAusgaben(');
  assert.ok(a > 0);
  const rumpf = HTML.slice(a, HTML.indexOf('\n}', a));
  assert.doesNotMatch(rumpf, /\bdata\b/);
  const kopie = rumpf.replace('new Blob([d.bytes]', 'new Blob([JSON.stringify(data)]');
  assert.notEqual(kopie, rumpf);
  assert.match(kopie, /\bdata\b/, 'die Prüfung in T-A-03 (tests/lese-app.test.js) schlüge an');
  assert.match(kopie, /JSON\.stringify\(\s*data\b/, 'und die Prüfung „ein geöffnetes DEPOT wird nirgends serialisiert“ ebenso');
});
