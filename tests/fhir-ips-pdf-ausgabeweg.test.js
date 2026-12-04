'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Der FHIR-Export der Gesundheit (Patient Summary, FHIR IPS) geht auf allen drei Wegen hinaus: Datei, PDF und Link (der Link ist
   der QR-Weg). Regel der Produktverantwortung 10.11.2026 und 14.11.2026: Maschine, PDF, QR. Vorher bot die Wahl nach der
   Sprachwahl nur „Herunterladen“ und „Link senden“; ein PDF fehlte.
   Gefahren: (1) die Wahl führt kein PDF, (2) das PDF trägt etwas anderes als die Datei, (3) das PDF trägt das Bündel nicht mit.
   Der Weg wird wirklich gefahren, mit dem eingebetteten jsPDF des Produkts (tests/ausgabe-fang.js): Übersicht → Sprachwahl →
   Wahl → „Als PDF“ und „Herunterladen“. Gelesen wird das PDF mit poppler (Text) und mit tools/pdf-anhang-datenfassung-lesen.js
   (der erste Anhang); der Anhang muss das Bündel der Datei sein. Das Modell des PDF ist ipsPdfModell (U2-ADR-412); seine eigenen Proben
   (tests/ips-pdf-zwilling.test.js u. a.) prüfen Abschnitte, Herkunft und Sprache.
   ROT-BEWEIS: ohne `pdfAusgeben` im Aufruf von flowGesundheitFhirExport ist der zweite Knopf der Wahl „Link senden“, kein PDF.
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');
const { haekchenZeilen, haekchenBox, umschalten } = require('./helfer/haekchen-box.js');

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fhir-pdf-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist rot, keine Auslassung.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** Fährt Übersicht → Sprachwahl → Wahl. → { k, V, wahl } */
async function bisZurWahl(sprache) {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('fhir-pdf-pw-2026');
  V.akteurSelbstErklaeren('T');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'MARKE-Asthma' }]);
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  const letztes = () => modale[modale.length - 1];
  const echt = k.document.getElementById.bind(k.document);
  const sprachFeld = { value: sprache };
  let box = null;
  k.document.getElementById = (id) => {
    if (id === 'ips-exportsprache') return sprachFeld;
    if (id !== 'modal-inhalt' || !modale.length) return echt(id);
    box = haekchenBox(letztes().koerperHTML);
    return box;
  };
  const warteAufModal = async (n) => { for (let i = 0; i < 300 && modale.length < n; i++) await tick(10); return modale.length >= n; };
  V.flowGesundheitFhirExport();
  assert.equal(modale.length, 1, 'die Übersicht öffnet sich');
  // Die Diagnose ist sensibel und darum zunächst zurückgehalten: sie wird in der Übersicht gewählt (wie die Person es täte).
  for (let i = 0; i < 50; i++) {
    const z = haekchenZeilen(letztes().koerperHTML).find((x) => x.feld === 'chronicConditionsDiagnoses' && x.gehalten);
    if (!z) break;
    umschalten(box || k.document.getElementById('modal-inhalt'), 'data-feld', z.feld, z.gehalten);
  }
  const fertig = letztes().onPrimaer(() => {});                   // „Herausgeben“
  if (V.ipsExportSprachen().length > 1) {
    assert.ok(await warteAufModal(2), 'die Sprachwahl öffnet sich');
    letztes().onPrimaer(() => {});
  }
  const n = modale.length + 1;
  assert.ok(await warteAufModal(n), 'danach die Wahl des Ausgabewegs');
  await fertig;
  return { k, V, wahl: letztes() };
}

test('[FHIR IPS · PDF] die Wahl nach dem FHIR-Export führt „Als PDF“; „Link senden“ bleibt als Zweitweg', async () => {
  const { V, wahl } = await bisZurWahl('de');
  assert.equal(wahl.primaerLabel, V.STRINGS.herunterladenKnopf);
  assert.ok(wahl.zweitAktion, 'die Wahl hat einen zweiten Knopf');
  assert.equal(wahl.zweitAktion.label, V.STRINGS.antwortPdfKnopf, 'der zweite Knopf ist das PDF, nicht ' + wahl.zweitAktion.label);
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ bleibt als Zweitweg');
  assert.match(wahl.koerperHTML, /id="ausgabe-pdf-hinweis"/, 'der Satz zur Verschlüsselung steht an der Wahl');
});

test('[FHIR IPS · PDF] das PDF zeigt die Angaben des Bündels und trägt das Bündel selbst als ersten Anhang', async () => {
  for (const sprache of ['de', 'en']) {
    const { k, V, wahl } = await bisZurWahl(sprache);
    if (!wahl.zweitAktion || wahl.zweitAktion.label !== V.STRINGS.antwortPdfKnopf) assert.fail('die Wahl führt kein PDF (' + sprache + ')');
    wahl.zweitAktion.handler(() => {});                           // „Als PDF“
    assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben (' + sprache + ')');
    wahl.onPrimaer(() => {});                                     // „Herunterladen“: dieselbe Auswahl als Datei
    assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei wurde ausgegeben (' + sprache + ')');
    const pdf = await k.bytes(0), json = await k.bytes(1);
    assert.match(k.gefangen[0].name, /_Gesundheit_IPS\.pdf$/, 'Dateiname des PDF: ' + k.gefangen[0].name);
    assert.match(k.gefangen[1].name, /_Gesundheit_IPS\.json$/);
    assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
    const anhang = datenfassungAusPdfLesen(pdf);
    assert.deepEqual(JSON.parse(anhang), JSON.parse(json.toString('utf8')), 'der Anhang ist das Bündel der Datei (' + sprache + ')');
    const text = pdfText(pdf).replace(/\s+/g, ' ');
    assert.ok(text.includes('MARKE-Asthma'), 'der Wert aus dem Bündel steht im PDF (' + sprache + ')');
    assert.ok(text.includes('Maria Mustermann'), 'die Person des Bündels steht im Kopf (' + sprache + ')');
  }
});

/* Anlass mit Standard FHIR IPS („Vor einem Arzttermin“): auch dort ist der Anhang des PDF das Standard-Bündel des Wegs, nicht das
   Anzeigemodell (27.11.2026). Rot-Beweis: vorher hing das Modell des Anlass-PDF an (ein Objekt mit `bereiche`, kein Bundle). */
test('[Anlass IPS · PDF] das PDF des Arzttermins trägt das IPS-Bündel der Datei als ersten Anhang', async () => {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('fhir-pdf-anlass-pw');
  V.akteurSelbstErklaeren('T');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.situationFeldSetzen('arzt', 'arzt_anliegen', 'MARKE-Herzstolpern');
  V.flowAnlassExport('arzt', {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'Datei und PDF des Anlasses');
  const iJson = k.gefangen.findIndex((g) => /\.json$/.test(g.name)), iPdf = k.gefangen.findIndex((g) => /\.pdf$/.test(g.name));
  assert.ok(iJson >= 0 && iPdf >= 0, 'beide Dateien: ' + k.gefangen.map((g) => g.name).join(', '));
  const json = JSON.parse((await k.bytes(iJson)).toString('utf8'));
  assert.equal(json.resourceType, 'Bundle', 'Vorbedingung: der Anlass gibt FHIR IPS aus');
  const anhang = JSON.parse(datenfassungAusPdfLesen(await k.bytes(iPdf)));
  assert.equal(anhang.resourceType, 'Bundle', 'der Anhang ist ein FHIR-Bündel, nicht das Anzeigemodell');
  assert.deepEqual(anhang, json, 'der Anhang ist das Bündel der Datei');
});
