'use strict';
/* MYHEALTH-EU-LAB-NICHT-ERKANNT: Ein Laborbericht nach MyHealth@EU wird als autoritatives Original erkannt, verwahrt und byte-gleich gehalten.
   Das Dokument ist hier erfunden, kein Fremdmaterial. Das Profil steht im Ratschen-Eintrag, gemessen am 14.10.2026 am Leitfaden.
   Rot-Beweis: Ohne den Eintrag in der Typ-Tabelle fällt die Probe, gemessen am Kern vor dem Bau und mit gebrochenem Muster. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const MYHEALTH_LAB = 'http://fhir.ehdsi.eu/laboratory/StructureDefinition/Bundle-lab-myhealtheu';
const dokument = (profil) => JSON.stringify({
  resourceType: 'Bundle', type: 'document', meta: { profile: [profil] },
  timestamp: '2026-05-20T09:00:00Z',
  entry: [{ resource: { resourceType: 'Composition', title: 'Erfundener Bericht' } }, { resource: { resourceType: 'Organization', name: 'Erfundenes Labor Ü' } }],
});

test('[MYHEALTH-EU-LAB-NICHT-ERKANNT] ein Laborbericht nach MyHealth@EU wird erkannt und byte-gleich verwahrt', async () => {
  const { V } = ladeKern();
  assert.equal(V._autoritativesMedDokumentTyp(dokument('http://hl7.eu/fhir/laboratory/StructureDefinition/Bundle-eu-lab')), 'lab', 'Kontrolle: das HL7-Europe-Profil');
  const text = dokument(MYHEALTH_LAB);
  assert.ok(V._autoritativesMedDokumentTyp(text), 'das MyHealth@EU-Profil wird nicht erkannt');
  await V.depotAnlegen('pw');
  const e = V.mappeEintrag(V.importAutoritativDokument(text));
  assert.equal(e.autoritativ, true);
  // Kein Prüfmodul führt MyHealth@EU als Dokument: die Kennung ist der Paketname ohne Fassung (Neuschnitt FHIR-Prüfer, Schritt 0).
  assert.equal(e.gepruefteIG, 'myhealth.eu.fhir.laboratory');
  assert.equal(e.aussteller, 'Erfundenes Labor Ü');
  assert.equal(Buffer.from(String(e.inhalt).split(',')[1], 'base64').toString('utf8'), text, 'nicht byte-gleich');
  assert.equal(((V.getData().sektoren || {}).health || {}).laborwerte, undefined, 'nicht geflacht');
});
