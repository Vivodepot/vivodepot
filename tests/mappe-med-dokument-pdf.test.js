'use strict';
/* MASCHINE, PDF, QR AM EINGELESENEN DOKUMENT (29.11.2026, Befund xShare). Ein in die Mappe eingelesenes medizinisches Dokument
   (eu-hdr, eu-lab, IPS) gibt es auch als PDF: das Template des Typs (MED_DOK_TYPEN.pdf) nennt die Kurzform, die Darstellung folgt
   FHIR R4 Document Presentation, am PDF hängt das Original unverändert. Maschine
   (Herunterladen) und QR (SHL) bestehen schon.
   Die Darstellung liest dieselben Quellen wie die Ansicht (fhirDokumentPdfModell): Narrative der Composition und der Abschnitte,
   Messwerte, dazu Aussteller, verwahrende Stelle und Datum aus dem Dokument.
   Rot-Beweis: am Zugkopf vor diesem Stück gibt es flowMappeMedDokumentPdf und fhirDokumentPdfModell nicht. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

const REPO = path.join(__dirname, '..');
const ENTLASSBRIEF = path.join(REPO, 'tools', 'vorfuehrung', 'patientin', 'entlassbrief.json');
const LABOR = path.join(REPO, 'tools', 'vorfuehrung', 'patientin', 'laborbefund-hba1c.json');

async function mitDokument(datei) {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('mappe-dokument-pdf-pw-2026');
  V.akteurSelbstErklaeren('T');
  const text = fs.readFileSync(datei, 'utf8');
  const id = V.importAutoritativDokument(text);
  assert.ok(id, 'das Dokument liegt in der Mappe');
  return { k, V, id, text };
}

test('[Mappe·PDF] der eingelesene Entlassbrief der Vorführ-Person geht als PDF hinaus, das Original hängt unverändert daran', async () => {
  const { k, V, id, text } = await mitDokument(ENTLASSBRIEF);
  assert.equal(typeof V.flowMappeMedDokumentPdf, 'function', 'der Weg „Als PDF“ am Mappe-Eintrag');
  await V.flowMappeMedDokumentPdf(id);
  await warteAufDateien(k, 1, 8000);
  const namen = k.gefangen.map((g) => g.name);
  assert.equal(namen.length, 1, 'genau eine Datei: ' + namen.join(', '));
  assert.match(namen[0], /_Entlassbrief_.*\.pdf$/);
  const pdf = await k.bytes(0);
  assert.equal(pdf.slice(0, 5).toString('latin1'), '%PDF-');
  /* Der Anhang trägt genau die Bytes des abgelegten Originals (Befund 30.11.2026: der Anhang war das neu serialisierte Bündel, ohne den
     Zeilenumbruch am Ende). Rot-Beweis: am Zugkopf 04444a1b9 fehlt das letzte Byte. */
  const original = fs.readFileSync(ENTLASSBRIEF);
  assert.equal(original[original.length - 1], 0x0a, 'das Original endet mit einem Zeilenumbruch');
  const anhang = Buffer.from(datenfassungAusPdfLesen(pdf), 'utf8');
  assert.equal(anhang.length, original.length, 'der Anhang ist so lang wie das Original');
  assert.ok(anhang.equals(original), 'der Anhang ist byte-gleich zum Original');
  assert.equal(datenfassungAusPdfLesen(pdf), text, 'der Anhang ist das Original');
});

test('[Mappe·PDF·Darstellung] das PDF trägt, was die Ansicht trägt: Aufenthalt, Kode, Aussteller, Datum in der Schreibweise der Sprache', async () => {
  const { V, id, text } = await mitDokument(ENTLASSBRIEF);
  const bundle = JSON.parse(text);
  const comp = bundle.entry.map((e) => e.resource).find((r) => r.resourceType === 'Composition');
  const m = V.fhirDokumentPdfModell(bundle, { titel: 'Entlassbrief', kurzform: 'eu-hdr', eingelesenAm: V.mappeEintrag(id).hinzugefuegtAm });
  const alle = m.bereiche.flatMap((b) => b.sektionen.flatMap((s) => s.zeilen));
  const werte = alle.map((z) => z.wert);
  // (1) die Narrative der Composition, Satz für Satz, wie die Ansicht sie zeigt
  assert.ok(werte.includes('Stationär vom 03.08.2026 bis 09.08.2026, Diabetologie, Zimmer 12.'), 'der Aufenthalt steht im PDF');
  assert.ok(werte.some((w) => /^Beispiel-Entlassbrief für Helga Mustermann/.test(w)), 'der erste Satz der Composition steht im PDF');
  // (2) die Narrative des Abschnitts mit Kode, nicht nur der Text des Eintrags
  assert.ok(werte.includes('E11.91 Diabetes mellitus, Typ 2: Ohne Komplikationen: Als entgleist bezeichnet'), 'der Kode steht im PDF');
  for (const s of comp.section) assert.ok(m.bereiche.some((b) => b.titel === s.title), 'Abschnitt ' + s.title);
  // (3) Aussteller und Datum aus dem Dokument selbst, eingelesen am; kein „Erstellt von <Inhaberin>“ im Fuß
  assert.deepEqual(alle.find((z) => z.label === V.STRINGS.mappePdfAussteller).wert, 'Beispielklinik Nord, Diabetologie');
  assert.equal(alle.find((z) => z.label === V.STRINGS.mappePdfDokumentDatum).wert, '09.08.2026');
  assert.ok(werte.some((w) => /^eingelesen am /.test(w)), 'eingelesen am');
  assert.equal(m.fremdesDokument, true, 'der Fuß nennt keine Erstellerin');
  // (4) Geburtsdatum nach der Datumsregel der Sprache, nicht ISO
  assert.equal(m.untertitel, 'Helga Mustermann · 23.10.1961');
  assert.equal(m.titel, 'Entlassbrief');
});

test('[Mappe·PDF·Messwerte] der Laborbefund trägt im PDF die Messwerte wie die Ansicht (eine Quelle für beide)', async () => {
  const { V, text } = await mitDokument(LABOR);
  const bundle = JSON.parse(text);
  const m = V.fhirDokumentPdfModell(bundle, { titel: 'Laborbefund', kurzform: 'eu-lab' });
  const mess = m.bereiche.find((b) => b.titel === V.STRINGS.fhirMesswerteTitel);
  assert.ok(mess, 'Messwerte');
  assert.equal(mess.sektionen[0].zeilen[0].spalten[0], 'HbA1c');
  assert.match(mess.sektionen[0].zeilen[0].spalten[1], /^9[.,]1 %/);
  assert.match(m.titelZusatz, /Laborbefund HbA1c \(eu-lab\)/);
  assert.ok(V._fhirDokumentAnsichtHTML(text).includes('HbA1c'), 'die Ansicht zeigt denselben Wert');
});

test('[Mappe·PDF·Template] jeder Typ der Tabelle mit pdf hat Kurzform; ohne Template kein Knopf und kein Weg', async () => {
  const { V, id } = await mitDokument(LABOR);
  for (const d of V.MED_DOK_TYPEN) assert.ok(d.pdf && typeof d.pdf.kurzform === 'string' && d.pdf.kurzform, 'Template für ' + d.typ);
  assert.ok(V.mappeMedDokumentPdfTemplate(V.mappeEintrag(id)), 'der Laborbefund hat ein Template');
  assert.equal(V.mappeMedDokumentPdfTemplate({ autoritativ: true, gepruefteIG: 'unbekannt#0' }), null, 'ohne Template: kein Knopf');
  assert.equal(await V.flowMappeMedDokumentPdf('gibt-es-nicht'), 'kein-template');
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.match(src, /data-mappe-pdf="/, 'der Knopf am Mappe-Eintrag');
  assert.match(src, /querySelector\('\[data-mappe-pdf\]'\)[^\n]*flowMappeMedDokumentPdf\(id\)/, 'der Knopf ruft den Weg');
});
