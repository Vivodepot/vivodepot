'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   ISiK-Dokumente und KBV-PKA gehen als Datei UND als PDF hinaus (Regel der Produktverantwortung 10.11.2026 und 14.11.2026, für alle
   Ausgabewege am 27.11.2026: Maschine und PDF, Import und Export). Vorher schrieben beide Wege nur die FHIR-Datei.
   Gefahren: (1) die Wahl nach dem ISiK-Export führt kein PDF, (2) das PDF trägt etwas anderes als die Datei, (3) das PDF des
   KBV-PKA-Wegs fehlt oder trägt nicht sein Bündel.
   Gefahren werden die Wege mit dem eingebetteten jsPDF des Produkts (tests/ausgabe-fang.js); gelesen wird der erste Anhang des PDF
   (tools/pdf-anhang-datenfassung-lesen.js) und der Text (poppler). Das PDF baut documentLinesModel (U2-ADR-412): bei ISiK aus der
   Patientenkurzakte, die als Dokument im Bündel liegt, bei KBV-PKA aus dem Bündel selbst. Der Anhang ist in beiden Fällen das
   Bündel der Datei. Die KDL-Texte und die Personen sind erfunden.
   ROT-BEWEIS: ohne `pdfAusgeben` im ISiK-Weg ist der zweite Knopf der Wahl „Link senden“; ohne documentPdfOutput im KBV-PKA-Weg
   entsteht je Bündel nur die Datei.
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isik-pdf-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist rot, keine Auslassung.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const SCAN = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\nScan\n%%EOF').toString('base64');
function kdl(V) {
  const [cv, cp] = [V.termSource('kdl').codes.kdlVollmacht, V.termSource('kdl').codes.kdlPatienteneigen];
  return new Uint8Array(Buffer.from(JSON.stringify({
    resourceType: 'CodeSystem', url: V.termSource('kdl').system, version: V.termSource('kdl').fassungen[0], status: 'active',
    concept: [{ code: 'XX', display: 'Erfundene Oberklasse', concept: [{ code: cv, display: 'Erfundene Klasse V' }, { code: cp, display: 'Erfundene Klasse P' }] }],
  }), 'utf8'));
}

async function isikDepot() {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('isik-pdf-probe-2026!');
  V.akteurSelbstErklaeren('Maria Mustermann');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'MARKE-Asthma' }]);
  const mappeId = V.mappeEintragHinzufuegen({ beschriftung: 'Vollmacht', dateiname: 'v.pdf', mime: 'application/pdf', groesse: 30, bereich: 'advanceCare', inhalt: SCAN });
  const doc = V.dokumentAnlegen({ typ: 'enduring-power-of-attorney', sektorId: 'advanceCare', name: 'Vorsorgevollmacht', gueltigAb: '2025-03-01' });
  V.dokumentSetzen(doc.id, 'mappeRef', { ref: mappeId });
  const r = await V.loadTerms('kdl', 'kdl.json', kdl(V));
  assert.equal(r.ok, true, 'Vorbedingung: die erfundene KDL ist eingelesen');
  assert.deepEqual(V.formatBundleReasons('isik'), [], 'Vorbedingung: das Tor ist offen');
  return { k, V, mappeId };
}

const ipsAusIsik = (bundle) => {
  const dr = bundle.entry.map((e) => e.resource).find((x) => x.resourceType === 'DocumentReference'
    && x.content[0].attachment.contentType === 'application/fhir+json');
  return JSON.parse(Buffer.from(dr.content[0].attachment.data, 'base64').toString('utf8'));
};

test('[ISiK · PDF] ohne Wahl gehen Datei und PDF hinaus; der Anhang ist das ISiK-Bündel, der Text die Patientenkurzakte darin', async () => {
  const { k, V, mappeId } = await isikDepot();
  assert.equal(V.flowFormatBundleExport('isik', { sensibel: true, urschriftBestaetigt: mappeId }), 'datei');
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'Datei und PDF: ' + k.gefangen.map((g) => g.name).join(', '));
  const iJson = k.gefangen.findIndex((g) => /\.json$/.test(g.name)), iPdf = k.gefangen.findIndex((g) => /\.pdf$/.test(g.name));
  assert.ok(iJson >= 0 && iPdf >= 0, 'beide Dateien: ' + k.gefangen.map((g) => g.name).join(', '));
  assert.match(k.gefangen[iPdf].name, /_ISiK_Dokumente_\d{4}-\d{2}-\d{2}\.pdf$/);
  assert.equal(k.gefangen[iPdf].name.replace(/\.pdf$/, ''), k.gefangen[iJson].name.replace(/\.json$/, ''), 'PDF und Datei tragen denselben Namen');
  const json = JSON.parse((await k.bytes(iJson)).toString('utf8'));
  const pdf = await k.bytes(iPdf);
  assert.deepEqual(JSON.parse(datenfassungAusPdfLesen(pdf)), json, 'der Anhang ist das ISiK-Bündel der Datei');
  const text = pdfText(pdf).replace(/\s+/g, ' ');
  assert.ok(text.includes('MARKE-Asthma'), 'die Angabe der Patientenkurzakte steht im PDF');
  assert.ok(text.includes('Maria Mustermann'), 'die Person steht im Kopf');
  assert.equal(ipsAusIsik(json).resourceType, 'Bundle', 'Vorbedingung: die Patientenkurzakte liegt als Dokument im Bündel');
});

/* Der Klickweg (Befund ISIK-PKA-KLICKWEG-OHNE-DATEI, 27.11.2026): die Übersicht reicht ihre Wahl als Markierung der Felder weiter,
   nie als `sensibel: true`. Entscheidung „Freigabe mit Häkchen in Gruppen“ (17.11.2026:
   angehakt geht mit, Sensibles nie vorausgewählt). Die Wahl geht als `vorab` durch dieselbe Stelle wie „Herausgeben“ (Austausch, 11.11.2026).
   ROT-BEWEIS am Kopf: mit allen Häkchen öffnete sich keine Wahl, es kam „Ohne Freigabe der sensiblen Angaben entsteht keine Datei“. */
async function klickweg(auswahl) {
  const ctx = await isikDepot();
  const { V } = ctx;
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  const m = V.exportUebersichtModell('health');
  const angeboten = m.enthalten.concat(m.zurueckgehalten);
  assert.ok(angeboten.some((e) => e.feld === 'insuranceNumber' && m.zurueckgehalten.includes(e)),
    'die Versichertennummer steht in der Übersicht und ist nicht vorausgewählt (sensibel)');
  V.flowFormatBundleExport('isik', undefined, { gewaehlt: new Set(angeboten.filter(auswahl).map((e) => e.sektor + '/' + e.feld)) });
  // Die Datei der Vollmacht trägt das Kennzeichen nicht: einmal bestätigen, dass sie die unterschriebene ist.
  const frage = () => modale.find((x) => x.primaerLabel === V.STRINGS.isikUrschriftJa);
  for (let i = 0; i < 100 && !frage(); i++) await tick(10);
  if (frage()) frage().onPrimaer(() => {});
  const istWahl = (x) => x.primaerLabel === V.STRINGS.herunterladenKnopf;
  for (let i = 0; i < 150 && !modale.some(istWahl); i++) await tick(10);
  return Object.assign(ctx, { modale, wahl: modale.find(istWahl) });
}
const beschreibe = (modale) => modale.map((x) => x.titel + ' [' + x.primaerLabel + '] ' + String(x.koerperHTML).replace(/<[^>]+>/g, ' ').slice(0, 120)).join(' | ');

test('[ISiK · Klickweg] mit allen Häkchen: die Wahl führt „Als PDF“, „Link senden“ als Zweitweg; Datei und PDF kommen heraus', async () => {
  const { k, V, modale, wahl } = await klickweg(() => true);
  assert.ok(wahl, 'die Wahl des Ausgabewegs öffnet sich: ' + beschreibe(modale));
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'der zweite Knopf ist das PDF, nicht ' + (wahl.zweitAktion && wahl.zweitAktion.label));
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ bleibt als Zweitweg');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'die Datei kommt über den Klickweg heraus');
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'das PDF kommt über den Klickweg heraus');
  const json = (await k.bytes(0)).toString('utf8');
  assert.ok(json.includes(require('../tools/isik-validieren.js').kvnr('A', '12345678')), 'die angehakte Versichertennummer steht in der Datei');
  assert.ok(Buffer.from(ipsAusIsik(JSON.parse(json)) ? JSON.stringify(ipsAusIsik(JSON.parse(json))) : '').includes('MARKE-Asthma'), 'die angehakte Diagnose steht in der Kurzakte');
  assert.ok(pdfText(await k.bytes(1)).includes('MARKE-Asthma'), 'und im PDF');
});

test('[ISiK · Klickweg] ohne Häkchen an den sensiblen Angaben: keine Datei, kein PDF, keine Wahl (also kein Link) — der Grund steht da', async () => {
  const { k, V, modale, wahl } = await klickweg((e) => !e.schemaSensibel && !e.nutzerMarkiert);
  assert.equal(wahl, undefined, 'ohne Freigabe öffnet sich keine Wahl: weder Datei noch PDF noch Link');
  await tick(200);
  assert.equal(k.gefangen.length, 0, 'keine Datei: ' + k.gefangen.map((g) => g.name).join(', '));
  assert.ok(modale.some((x) => String(x.koerperHTML).includes(V.STRINGS.isikGrund_sensibel_nicht_freigegeben)), 'der Grund wird gesagt: ' + beschreibe(modale));
});

test('[ISiK · Klickweg] die Versichertennummer angehakt, die Diagnose nicht: die Diagnose fehlt in Datei, PDF und Link', async () => {
  const { k, V, modale, wahl } = await klickweg((e) => e.feld !== 'chronicConditionsDiagnoses');
  assert.ok(wahl, 'mit dem Pflichtfeld öffnet sich die Wahl: ' + beschreibe(modale));
  wahl.onPrimaer(() => {});
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2);
  const iJson = k.gefangen.findIndex((g) => /\.json$/.test(g.name)), iPdf = k.gefangen.findIndex((g) => /\.pdf$/.test(g.name));
  const json = (await k.bytes(iJson)).toString('utf8');
  assert.ok(!JSON.stringify(ipsAusIsik(JSON.parse(json))).includes('MARKE-Asthma'), 'die nicht angehakte Diagnose fehlt in der Datei');
  assert.ok(!pdfText(await k.bytes(iPdf)).includes('MARKE-Asthma'), 'und im PDF');
  // Der Link trägt dieselbe Datei (derselbe Blob, einmal gebaut): kein eigener Bau, der die Wahl übergehen könnte.
  assert.match(V.flowFormatBundleExport.toString(), /_herausgabeDreiWege\(\{[^}]*\bblob\b/, 'der Link sendet den Blob der Datei (über den Helfer der drei Wege)');
  assert.match(require('../tools/lib/format-code.js').resolveFormatCalls(V._herausgabeDreiWege.toString(), fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8')), /flowLinkSenden\(\(o\) => _calledFormat\('keyedLink', 'from-file'\)\(blob,/, 'der Helfer verschlüsselt genau diesen Blob');
});

test('[KBV-PKA · PDF] je Bündel die Datei und ihr PDF; das PDF trägt das Bündel als Anhang', async () => {
  const k = ladeMitAusgabe();
  const V = k.V;
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  assert.equal(V.flowDocumentSeriesExport('kbv-pka', { sensibel: true }), 'datei');
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'Datei und PDF: ' + k.gefangen.map((g) => g.name).join(', '));
  const [d, p] = k.gefangen;
  assert.match(d.name, /_KBV_PKA_Vorsorgevollmacht_\d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(p.name, d.name.replace(/\.json$/, '.pdf'), 'das PDF folgt seiner Datei, gleicher Name');
  const json = JSON.parse((await k.bytes(0)).toString('utf8'));
  const pdf = await k.bytes(1);
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.deepEqual(JSON.parse(datenfassungAusPdfLesen(pdf)), json, 'der Anhang ist das KBV-PKA-Bündel der Datei');
  assert.ok(pdfText(pdf).replace(/\s+/g, ' ').includes('Anna Mustermann'), 'die bevollmächtigte Person steht im PDF');
});

test('[Name·zurückgehalten·ISiK] mit ausdrücklicher Freigabe nennt die Autorin den vollen Namen', async () => {
  const { V, mappeId } = await isikDepot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const r = V.formatBundle('isik', undefined, { sensibel: true, urschriftBestaetigt: mappeId });
  assert.ok(r.bundle, JSON.stringify(r.gruende));
  assert.match(JSON.stringify(r.bundle), /"display":"Maria Mustermann"/);
});
