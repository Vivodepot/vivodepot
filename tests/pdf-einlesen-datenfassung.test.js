'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Einlesen aus PDF über die eingebettete Datenfassung (Launch-Posten v1075)
   ────────────────────────────────────────────────────────────────────────
   Regel: Maschinenformat und PDF, beim Einlesen wie beim Herausgeben. Eine PDF, die eine Datei in einem Einlese-Format als
   Anhang trägt, liest der Kern über denselben Weg ein wie die Datei selbst (Erkennung über IMPORT_FORMATE, dieselbe Prüfung,
   dieselbe Vorschau). Die PDF selbst bleibt als Dokument liegen; sie wird nicht stiller Verlust des Eingangs. Trägt sie keinen
   lesbaren Anhang, bleibt es beim Ablegen wie bisher, mit einem Satz dazu. Mehr als ein passender Anhang: ein Satz, kein
   stilles Weglassen. Die Lese-App liest einen Anhang, den sie als Datei lesen würde, über ihren bestehenden Weg.
   Gehalten wird:
   · [·IPS] eine PDF mit eingebettetem IPS-Bündel zeigt dieselbe Vorschau wie die JSON-Datei, und nach „Übernehmen“ stehen
     dieselben Angaben im Depot und die PDF liegt in „Meine Dokumente“;
   · [·formatId] der Knopf eines Formats nimmt nur einen Anhang dieses Formats; sonst bleibt es beim Ablegen;
   · [·Ohne Anhang] eine PDF ohne lesbaren Anhang führt zum Ablegen wie bisher, mit dem Satz dazu;
   · [·Mehrere] zwei passende Anhänge: der erste wird gelesen, ein Satz sagt, dass weitere nicht eingelesen sind;
   · [·Signiert] ein verfälschtes Anbieter-Zertifikat im Anhang wird abgewiesen wie dieselbe Datei; nichts wird abgelegt;
   · [·Lese-App] ein Antwort-Umschlag (JWE) als Anhang öffnet wie die Datei; eine PDF ohne Anhang ergibt den Fehlersatz;
   · [·Eine Stelle] beide Kern-Einlesewege rufen dieselbe Funktion vor dem Ablegen; nur sie ruft den Anhang-Leser fürs Einlesen.
   ROT-BEWEIS: am Zugkopf ac04cb20d fehlt _pdfEingangAufloesen; jede PDF endet im Ablege-Dialog ([·IPS], [·formatId], [·Mehrere],
   [·Lese-App], [·Eine Stelle] rot).
   Das doc bildet jsPDFs Ereignis-Schnittstelle nach (Muster: tests/pdf-anhaenge-lesen.test.js).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const WURZEL = path.join(__dirname, '..');
const PW = 'pdf-einlesen-pw-2026';
const IPS_TEXT = fs.readFileSync(path.join(__dirname, 'fixtures', 'eigenprobe-ips.json'), 'utf8');

function attrappenDoc() {
  const abos = {};
  let naechsteId = 10;
  const zeilen = [];
  return {
    zeilen,
    internal: {
      events: { subscribe: (name, fn) => { (abos[name] = abos[name] || []).push(fn); } },
      newObject: () => { const id = naechsteId++; zeilen.push(id + ' 0 obj'); return id; },
      out: (z) => zeilen.push(z),
    },
    ausloesen: (name) => (abos[name] || []).forEach((fn) => fn()),
  };
}
// Eine vollständige PDF mit den Anhängen, gebaut mit der Einbettung des Kerns.
function kernPdf(V, anhaenge) {
  const doc = attrappenDoc();
  for (const a of anhaenge) V._pdfAnhangEinbetten(doc, a.inhalt, a.dateiname, a.beziehung || 'Data', null, a.mime || null);
  doc.zeilen.push('%PDF-1.7', '2 0 obj', '<< /Type /Pages /Kids [] /Count 0 >>', 'endobj');
  const kopf = doc.zeilen.splice(0);
  doc.ausloesen('putAdditionalObjects');
  const objekte = doc.zeilen.splice(0);
  doc.ausloesen('putCatalog');
  const katalog = doc.zeilen.splice(0);
  const text = [...kopf, ...objekte, '1 0 obj', '<<', '/Type /Catalog', '/Pages 2 0 R', ...katalog, '>>', 'endobj',
    'trailer', '<< /Size 40 /Root 1 0 R >>', 'startxref', '0', '%%EOF', ''].join('\n');
  return new Uint8Array(Buffer.from(text, 'latin1'));
}
const LEERE_PDF = new Uint8Array(Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1'));
function datei(name, bytes, type) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(Buffer.from(String(bytes), 'utf8'));
  return { name, type: type || '', size: u8.length, arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length) };
}
async function frischMitDepot(opts) {
  const k = ladeKern(opts);
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  k.V.betreteApp();
  const toasts = [];
  const echt = k.V.ui.toast;
  k.V.ui.toast = (text, art, ...rest) => { toasts.push({ text: String(text), art }); return echt.call(k.V.ui, text, art, ...rest); };
  return { ...k, toasts };
}
const modal = (document) => document.getElementById('modal-inhalt').innerHTML;
async function autoEinlesen(V, document, d, sektorId) {
  V.flowImportAuto(sektorId);
  document.getElementById('i-datei-auto').files = [d];
  await document.getElementById('m-ok').onclick();
}
async function knopfEinlesen(V, document, formatId, d) {
  V.flowImportDatei(formatId);
  document.getElementById('i-datei').files = [d];
  await document.getElementById('m-ok').onclick();
}
// Die Vorschau ohne den Dateinamen (die eine Stelle, an der sich JSON- und PDF-Weg unterscheiden dürfen).
const ohneName = (html, name) => html.split(name).join('§DATEI§');
const sektoren = (V) => JSON.stringify(V.getData().sektoren || null);
// Ein IPS aus dem eigenen Ausgang des Kerns (fhirIpsBundle), mit Angaben, die die Vorschau zeigt.
async function eigenesIps() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tester');
  V.sektorFeldSetzen('identity', 'givenName', 'Mira');
  V.sektorFeldSetzen('identity', 'familyName', 'Hollenbeck');
  V.sektorFeldSetzen('identity', 'birthDate', '1980-02-03');
  return JSON.stringify(V.fhirIpsBundle(new Date('2026-11-27T10:00:00Z'), {}));
}

// Ein Mappe-Eintrag ohne das, was je Ablage neu entsteht (Kennung, Tag).
const eintragKern = (e) => { const { id, hinzugefuegtAm, importDatum, ...rest } = e || {}; return rest; };

test('[PDF-Einlesen·IPS] Knopf „Gesundheit (FHIR)“: eine PDF mit IPS-Bündel zeigt dieselbe Vorschau wie die JSON, übernimmt dieselben Angaben und bleibt als Dokument liegen', async () => {
  const IPS = await eigenesIps();
  const a = await frischMitDepot();
  await knopfEinlesen(a.V, a.document, 'fhir-ips', datei('kurzakte.json', IPS, 'application/json'));
  const vorschauJson = ohneName(modal(a.document), 'kurzakte.json');
  assert.ok(!vorschauJson.includes(a.V.STRINGS.importPdfAblegenKnopf) && vorschauJson.length > 0, 'die JSON führt in die Vorschau');
  await a.document.getElementById('m-ok').onclick();
  const angabenJson = sektoren(a.V);
  assert.match(angabenJson, /Hollenbeck/, 'die JSON bringt Angaben');

  const b = await frischMitDepot();
  const pdf = kernPdf(b.V, [{ inhalt: IPS, dateiname: 'kurzakte.json', mime: 'application/fhir+json' }]);
  const mappeVorher = (b.V.getData().mappe || []).length;
  await knopfEinlesen(b.V, b.document, 'fhir-ips', datei('kurzakte.pdf', pdf, 'application/pdf'));
  const zusatz = ' ' + b.V.escapeHTML(b.V.STRINGS.importPdfWirdAbgelegt);
  const vorschauMitZusatz = ohneName(modal(b.document), 'kurzakte.pdf');
  assert.ok(vorschauMitZusatz.includes(zusatz), 'die Vorschau sagt, dass das PDF zusätzlich als Dokument abgelegt wird');
  assert.ok(!vorschauJson.includes(b.V.escapeHTML(b.V.STRINGS.importPdfWirdAbgelegt)), 'bei der JSON-Datei steht der Satz nicht');
  const vorschauPdf = vorschauMitZusatz.replace(zusatz, '');
  assert.ok(!vorschauPdf.includes(b.V.STRINGS.importPdfAblegenKnopf), 'kein Ablege-Dialog, die Daten werden gelesen');
  assert.equal(vorschauPdf, vorschauJson, 'sonst dieselbe Vorschau wie bei der JSON-Datei');
  assert.equal((b.V.getData().mappe || []).length, mappeVorher, 'vor dem Übernehmen wird nichts abgelegt');
  await b.document.getElementById('m-ok').onclick();
  assert.equal(sektoren(b.V), angabenJson, 'dieselben Angaben im Depot');
  const mappe = b.V.getData().mappe || [];
  assert.equal(mappe.length, mappeVorher + 1, 'die PDF liegt zusätzlich als Dokument');
  const neu = mappe[mappe.length - 1];
  assert.equal(neu.mime, 'application/pdf');
  assert.equal(neu.dateiname, 'kurzakte.pdf');
  assert.equal(neu.bereich, 'health', 'im Bereich des Formats');
  assert.equal(Buffer.from(String(neu.inhalt).split(',')[1], 'base64').compare(Buffer.from(pdf)), 0, 'die PDF liegt byte-gleich');
});

test('[PDF-Einlesen·IPS] Automatisch erkennen: ein profiliertes IPS im Anhang geht wie die Datei als Original in die Mappe, die PDF daneben', async () => {
  const a = await frischMitDepot();
  const vorA = (a.V.getData().mappe || []).length;
  await autoEinlesen(a.V, a.document, datei('kurzakte.json', IPS_TEXT, 'application/json'), 'health');
  const neuA = (a.V.getData().mappe || []).slice(vorA);
  assert.equal(neuA.length, 1, 'die Datei legt ihr Original ab');

  const b = await frischMitDepot();
  const vorB = (b.V.getData().mappe || []).length;
  const pdf = kernPdf(b.V, [{ inhalt: IPS_TEXT, dateiname: 'kurzakte.json', mime: 'application/fhir+json' }]);
  await autoEinlesen(b.V, b.document, datei('kurzakte.pdf', pdf, 'application/pdf'), 'health');
  const neuB = (b.V.getData().mappe || []).slice(vorB);
  assert.equal(neuB.length, 2, 'das Original aus dem Anhang und die PDF');
  assert.deepEqual(eintragKern(neuB[0]), eintragKern(neuA[0]), 'das Original ist dasselbe wie aus der Datei');
  assert.equal(neuB[1].mime, 'application/pdf');
  assert.equal(neuB[1].dateiname, 'kurzakte.pdf');
  for (const k of [a, b]) await k.V._internAutoSpeichernAbschluss();   // die Rückmeldung kommt erst nach dem stillen Sichern
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(a.toasts.some((t) => t.art === 'ok'), 'Vorbedingung: die Datei meldet das Ablegen');
  assert.deepEqual(b.toasts.filter((t) => t.art === 'ok').map((t) => t.text).slice(0, 1), a.toasts.filter((t) => t.art === 'ok').map((t) => t.text).slice(0, 1), 'dieselbe Rückmeldung wie bei der Datei');
});

test('[PDF-Einlesen·formatId] der Knopf eines Formats nimmt nur einen Anhang dieses Formats', async () => {
  const IPS = await eigenesIps();
  const a = await frischMitDepot();
  const pdf = kernPdf(a.V, [{ inhalt: IPS, dateiname: 'kurzakte.json' }]);
  await knopfEinlesen(a.V, a.document, 'fhir-ips', datei('kurzakte.pdf', pdf, 'application/pdf'));
  assert.ok(!modal(a.document).includes(a.V.STRINGS.importPdfAblegenKnopf), 'fhir-ips: die Daten werden gelesen');
  const b = await frischMitDepot();
  await knopfEinlesen(b.V, b.document, 'camt053', datei('kurzakte.pdf', kernPdf(b.V, [{ inhalt: IPS_TEXT, dateiname: 'kurzakte.json' }]), 'application/pdf'));
  assert.ok(modal(b.document).includes(b.V.STRINGS.importPdfAblegenKnopf), 'camt053: der Anhang passt nicht, die PDF wird abgelegt');
});

test('[PDF-Einlesen·Ohne Anhang] eine PDF ohne lesbaren Anhang wird abgelegt wie bisher, mit dem Satz dazu', async () => {
  for (const [name, bytes] of [['leer.pdf', LEERE_PDF], ['modell.pdf', null]]) {
    const k = await frischMitDepot();
    const pdf = bytes || kernPdf(k.V, [{ inhalt: JSON.stringify({ art: 'anzeige', zeilen: [] }), dateiname: 'modell.json' }]);
    await autoEinlesen(k.V, k.document, datei(name, pdf, 'application/pdf'), 'health');
    const m = modal(k.document);
    assert.ok(m.includes(k.V.STRINGS.importPdfAblegenKnopf), name + ': die Ablage wird angeboten');
    assert.match(k.V.STRINGS.importPdfAblegenHinweis, /keine Daten/, 'der Satz sagt, dass die PDF keine lesbaren Daten trägt');
    assert.ok(m.includes(k.V.escapeHTML(k.V.STRINGS.importPdfAblegenHinweis)), name + ': der Satz steht im Dialog');
    assert.ok(m.includes(k.V.escapeHTML(k.V.STRINGS.importPdfOhneDatenTitel)), name + ': der Titel sagt, dass keine Daten gefunden wurden');
  }
});

test('[PDF-Einlesen·Mehrere] zwei passende Anhänge: der erste wird gelesen, ein Satz sagt das', async () => {
  const k = await frischMitDepot();
  const IPS = await eigenesIps();
  const pdf = kernPdf(k.V, [
    { inhalt: IPS, dateiname: 'a-kurzakte.json' },
    { inhalt: IPS, dateiname: 'b-kurzakte.json' },
  ]);
  await knopfEinlesen(k.V, k.document, 'fhir-ips', datei('zwei.pdf', pdf, 'application/pdf'));
  assert.ok(!modal(k.document).includes(k.V.STRINGS.importPdfAblegenKnopf), 'die Daten werden gelesen');
  const satz = k.V.STRINGS.importPdfWeitereAnhaenge;
  assert.ok(typeof satz === 'string' && satz.length > 10, 'der Satz steht im Textsatz');
  assert.ok(k.toasts.some((t) => t.text === satz), 'die Oberfläche sagt, dass weitere Anhänge nicht eingelesen sind');
});

test('[PDF-Einlesen·Signiert] ein verfälschtes Anbieter-Zertifikat im Anhang wird abgewiesen wie die Datei', async () => {
  const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jws = b64u({ alg: 'ES256', typ: 'JWT' }) + '.' + b64u({ type: ['VerifiableCredential', 'VivodepotProviderCredential'], credentialSubject: { felder: [] } }) + '.' + Buffer.from('falsch').toString('base64url');
  const a = await frischMitDepot();
  await autoEinlesen(a.V, a.document, datei('anbieter.jws', jws), null);
  const fehlerDatei = a.toasts.filter((t) => t.art === 'fehler').map((t) => t.text);
  assert.ok(fehlerDatei.length >= 1, 'die Datei wird abgewiesen');
  const b = await frischMitDepot();
  const sektorenVorher = sektoren(b.V);
  await autoEinlesen(b.V, b.document, datei('anbieter.pdf', kernPdf(b.V, [{ inhalt: jws, dateiname: 'anbieter.jws', mime: 'application/jose' }]), 'application/pdf'), null);
  assert.deepEqual(b.toasts.filter((t) => t.art === 'fehler').map((t) => t.text), fehlerDatei, 'derselbe Fehler wie bei der Datei');
  await pdfTrotzdemAblegen(b, 'anbieter.pdf');
  assert.equal(sektoren(b.V), sektorenVorher, 'keine Angabe gelangt ins Depot');
});

// Nach einer Abweisung bleibt die PDF der Person: der Ablage-Dialog steht da, und mit ihm liegt sie danach bei den Dokumenten.
async function pdfTrotzdemAblegen(k, name) {
  await new Promise((r) => setTimeout(r, 0));
  const m = modal(k.document);
  assert.ok(m.includes(k.V.STRINGS.importPdfAblegenKnopf), name + ': die PDF wird zum Ablegen angeboten');
  assert.ok(m.includes(k.V.escapeHTML(k.V.STRINGS.importPdfAblegenHinweis)), name + ': mit dem Satz');
  const vorher = (k.V.getData().mappe || []).length;
  await k.document.getElementById('m-ok').onclick();
  await k.document.getElementById('m-ok').onclick();
  const mappe = k.V.getData().mappe || [];
  assert.equal(mappe.length, vorher + 1, name + ': die PDF liegt bei den Dokumenten');
  assert.equal(mappe[mappe.length - 1].mime, 'application/pdf');
}

test('[PDF-Einlesen·Beschädigt] ein beschädigter Anhang: kein Absturz, eine Meldung, keine Angabe im Depot, die PDF wird abgelegt', async () => {
  const faelle = [
    ['kaputt-erkannt.pdf', '{"resourceType":"Bundle","type":"collection","entry":[{"resource":', 'erkannt, aber kein gültiges JSON'],
    ['kaputt-fremd.pdf', '<?xml version="1.0"?><nicht-geschlossen', 'kein Format erkennt ihn'],
  ];
  for (const [name, inhalt, art] of faelle) {
    for (const weg of ['auto', 'knopf']) {
      const k = await frischMitDepot();
      const vorher = sektoren(k.V);
      const d = datei(name, kernPdf(k.V, [{ inhalt, dateiname: 'anhang.json' }]), 'application/pdf');
      if (weg === 'auto') await autoEinlesen(k.V, k.document, d, 'health'); else await knopfEinlesen(k.V, k.document, 'fhir-ips', d);
      if (art.startsWith('erkannt')) assert.ok(k.toasts.some((t) => t.art === 'fehler' || t.art === 'info'), name + ' (' + weg + '): eine Meldung sagt, warum nichts eingelesen wurde');
      await pdfTrotzdemAblegen(k, name + ' (' + weg + ')');
      assert.equal(sektoren(k.V), vorher, name + ' (' + weg + '): keine Angabe gelangt ins Depot');
    }
  }
});

test('[PDF-Einlesen·Zu groß] ein Anhang über der Größengrenze wird nicht gelesen; die PDF wird abgelegt', async () => {
  const IPS = await eigenesIps();
  const k = await frischMitDepot({ zusatzBindungen: ['_pdfEingangAufloesen'] });
  const pdf = kernPdf(k.V, [{ inhalt: IPS, dateiname: 'kurzakte.json' }]);
  const offen = await k.V.__zusatz._pdfEingangAufloesen(pdf, { sektorId: 'health' });
  assert.ok(offen.treffer, 'Gegenprobe: mit der vollen Grenze wird der Anhang gelesen');
  const zu = await k.V.__zusatz._pdfEingangAufloesen(pdf, { sektorId: 'health', grenzen: { bytes: 64 } });
  assert.equal(zu.treffer, null, 'über der Grenze: kein Treffer, nichts wird gelesen');
  // Über die Oberfläche endet ein Eingang ohne Treffer im Ablegen (derselbe Zweig wie [·Ohne Anhang]).
  const vorher = sektoren(k.V);
  await autoEinlesen(k.V, k.document, datei('leer.pdf', LEERE_PDF, 'application/pdf'), 'health');
  await pdfTrotzdemAblegen(k, 'ohne Treffer');
  assert.equal(sektoren(k.V), vorher, 'keine Angabe gelangt ins Depot');
});

test('[PDF-Einlesen·Lese-App] ein Anhang, den die Lese-App als Datei liest, geht denselben Weg; ohne Anhang der Fehlersatz', () => {
  const src = fs.readFileSync(path.join(WURZEL, 'vivodepot-lesen.html'), 'utf8');
  const m = src.match(/function onDateiGewaehlt\(ev\) \{[\s\S]*?\n\}\n/);
  assert.ok(m, 'onDateiGewaehlt steht da');
  const rumpf = m[0];
  assert.match(src, /el\('datei-input'\)\.accept \+= '[^']*application\/pdf'/, 'der Dateiwähler nimmt PDF an');
  assert.match(rumpf, /_istPdfBytes\(/, 'PDF wird an den ersten Bytes erkannt');
  assert.match(rumpf, /pdfAnhaengeLesen\(/, 'der Anhang-Leser wird gerufen');
  assert.match(rumpf, /_leseDateiText\(/, 'die Datei geht durch _leseDateiText');
  assert.match(rumpf, /_leseDateiArt\(/, 'der Anhang wird mit derselben Erkennung geprüft');
  assert.match(src, /function _leseDateiText\(text\) \{\n  const art = _leseDateiArt\(text\);/, 'Datei und Anhang teilen _leseDateiArt');
  assert.match(rumpf, /renderFehler\(STRINGS\.pdfOhneLesbarenAnhang\)/, 'ohne Anhang der eigene Fehlersatz');
  // Die Sätze der Lese-App stehen in ihren zwei Sprachmodulen.
  const leseSatz = (sprache, k) => JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', 'lese-textsatz-' + sprache + '-modul.json'), 'utf8')).texte[k];
  assert.ok(leseSatz('de', 'pdfOhneLesbarenAnhang'), 'DE-Satz');
  assert.match(rumpf, /_leseHinweisZeigen\(STRINGS\.importPdfWeitereAnhaenge\)/, 'mehrere passende Anhänge: derselbe Satz wie im Kern');
  assert.equal(leseSatz('de', 'importPdfWeitereAnhaenge'), 'Weitere Anhänge des PDF wurden nicht importiert.', 'Lese-App-Satz gleich dem Kern-Satz (Kennung strings:importPdfWeitereAnhaenge.text)');
  const de = JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', 'textsatz-de-modul.json'), 'utf8')).texte['strings:importPdfWeitereAnhaenge.text'];
  assert.equal(de, 'Weitere Anhänge des PDF wurden nicht importiert.', 'dieselbe Textquelle: das deutsche Sprachmodul trägt denselben Satz');
  assert.ok(leseSatz('en', 'pdfOhneLesbarenAnhang'), 'EN-Satz');
});

test('[PDF-Einlesen·Eine Stelle] beide Kern-Einlesewege rufen dieselbe Funktion vor dem Ablegen', () => {
  const src = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  const rumpf = (kopf) => { const a = src.indexOf(kopf); assert.ok(a >= 0, kopf + ' fehlt'); return src.slice(a, src.indexOf('\n}\n', a)); };
  for (const kopf of ['async function importAutoDatei(', 'function flowImportDatei(']) {
    const r = rumpf(kopf);
    assert.ok(r.includes('await _pdfEinlesenOderAblegen('), kopf + ': ruft den PDF-Eingang');
    assert.ok(!r.includes('_pdfAblegenAnbieten('), kopf + ': legt nicht selbst ab, das tut der Eingang erst ohne Datenfassung');
  }
  // Zwei Aufrufer, benannt: der Eingang liest die Daten; das Nachtragen (22.12.2026) vergleicht nur Bytes und übernimmt nichts.
  assert.equal(src.split('await pdfAnhaengeLesen(').length - 1, 2, 'kein weiterer Aufrufer des Anhang-Lesers im Kern');
  assert.match(rumpf('async function _pdfEingangAufloesen('), /pdfAnhaengeLesen\(/, 'fürs Einlesen ruft ihn der Eingang');
  const nachtragen = rumpf('async function _pdfNebenOriginalFinden(');
  assert.match(nachtragen, /pdfAnhaengeLesen\(/, 'der zweite Aufrufer ist das Nachtragen der Markierung');
  assert.ok(!/importPlan\(|importFormatErkennen\(|TextDecoder/.test(nachtragen), 'es liest keine Daten ein');
  const ein = rumpf('async function _pdfEinlesenOderAblegen(');
  assert.ok(ein.indexOf('_pdfEingangAufloesen(') < ein.indexOf('_pdfAblegenAnbieten('), 'erst die Datenfassung, dann das Ablegen');
});
