'use strict';
/* Probe — IPS einlesen ohne Verlust (Lücke IPS-IMPORT-RESSOURCEN-VERWORFEN, 07.12.2026).
   Das Einlesen eines IPS las nur Allergien, Medikamente und Diagnosen; Procedure, Immunization, Observation und DiagnosticReport
   standen in der Liste „nicht gelesen“. Jetzt geht jede Ressource, für die das IPS-Modul ein Ziel nennt (zuordnung.ressourcen), in ihr Feld;
   derselbe Eintrag dient der Ausgabe. Kein Feld, kein Code, keine Sektion steht dafür im Kern.
   Belegt:
     • [Rein·Procedure] je Procedure eine Zeile in der Liste der Eingriffe, Jahr aus performedDateTime oder performedPeriod.start;
     • [Rein·Immunization] je Immunization eine Zeile der Impfliste mit Impfstoff, Datum und Dosis;
     • [Rein·Vital] Körpergröße und Gewicht als Zahl in der Einheit des Felds (m → cm), nie geraten;
     • [Rein·Lebensstil] Rauchen aus dem SNOMED-Wert über die Codetabelle des Moduls; ein Code außerhalb der Tabelle bleibt draußen;
     • [Rein·Ergebnisse] / [Rein·Bericht] Laborwerte und Befundbericht bleiben am Original (U2-ADR-050 E3): byte-gleich in der Mappe, in der
       Dokumentansicht sichtbar, als „am Original“ gemeldet (nicht unter „verworfen“), in kein Feld umgeschrieben;
     • [Kein Überschreiben] ein Feld mit anderem Wert wird Abweichung im Plan und bleibt ohne Wahl der Person unverändert;
     • [Nie doppelt] dasselbe Bündel zweimal eingelesen legt keine Zeile zweimal an;
     • [Rundweg] eingelesen → fhirIpsBundle: jede Art wieder enthalten, Messwerte als valueQuantity mit UCUM-Code;
     • [Ausgabe·Impfliste] je Zeile eine Immunization, ohne Datum mit dataAbsentReason;
     • [Kein Kernwissen] Arten, Codes und Elemente der Tabelle stehen nur im Modul (Rot-Beweis: gepflanzter Code).
   Rot-Beweis des Ganzen: auf u2-kanon 292e55bf4 sind alle Proben rot.
   Bündel: tests/fixtures/ips-einlesen/vier-ressourcen.json, frei erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const BUENDEL = fs.readFileSync(path.join(__dirname, 'fixtures', 'ips-einlesen', 'vier-ressourcen.json'), 'utf8');
const JETZT = '2026-12-07T12:00:00Z';

async function frisch() {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
const liste = (k, feldId) => (k.V.feldRohwert('health', feldId) || []).map((z) => {
  const o = {}; for (const [a, b] of Object.entries(z)) if (a !== 'id' && !a.startsWith('_')) o[a] = b; return o;
});
const einlesen = (k, text, opt) => { const plan = k.V.importPlan('fhir-ips', text || BUENDEL); k.V.importAnwenden(plan, opt); return plan; };
const lesen = (k, text) => k.V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(text);   // was der Einleser meldet: verworfene und amOriginal
const verworfeneArten = (roh) => (roh.verworfene || []).map((v) => v.name);
const ressourcen = (b, typ) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === typ);
const loinc = (r) => ((r.code && r.code.coding) || []).map((c) => c.code);

test('[Rein·Procedure] je Procedure eine Zeile der Eingriffe, mit Jahr', async () => {
  const k = await frisch();
  einlesen(k);
  assert.deepEqual(liste(k, 'operationsProcedures'), [{ procedure: 'Appendektomie', year: '2009' }, { procedure: 'Knie-Arthroskopie', year: '2021' }]);
  assert.ok(!verworfeneArten(lesen(k, BUENDEL)).some((n) => /Procedure/.test(n)), JSON.stringify(lesen(k, BUENDEL).verworfene));
});

/* Die Dosis steht im Bündel an dem Elementpfad, den das IPS-Modul nennt, das die Anwendung lädt (vorlageAufloesen): im Kanon
   protocolApplied.0.doseNumberPositiveInt, wie im Bündel ohnehin; im öffentlichen Zuschnitt der Pfad des erfundenen Gegenstücks
   (vom Gegenstück-Erzeuger). So prüft die Probe in jeder Fassung, dass die Dosis über die Tabelle des Moduls ankommt
   (15.12.2026: über den Weg der Anwendung lesen, kein nur-privat). */
function dosisPfad() {
  const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
  const repo = path.join(__dirname, '..');
  const modul = JSON.parse(fs.readFileSync(vorlageAufloesen(repo, path.join(repo, 'tools', 'ips-begleittext-modul.json')), 'utf8'));   // zuschnitt-privat: öffentlich löst vorlageAufloesen auf das neutrale Modul des Testprodukts auf
  const zeile = modul.zuordnung.ressourcen.find((r) => r.feld === 'vaccinations');
  const pfad = zeile && zeile.unterfelder && zeile.unterfelder.doseNumber && [].concat(zeile.unterfelder.doseNumber.element || [])[0];
  assert.ok(typeof pfad === 'string' && pfad, 'das Modul nennt einen Elementpfad für die Dosis');
  return pfad;
}
function setzen(o, pfad, wert) {
  const teile = pfad.split('.');
  let x = o;
  teile.forEach((t, i) => {
    if (i === teile.length - 1) { x[t] = wert; return; }
    if (x[t] === undefined || x[t] === null) x[t] = /^\d+$/.test(teile[i + 1]) ? [] : {};
    x = x[t];
  });
}
function buendelMitDosis(dosis) {
  const b = JSON.parse(BUENDEL);
  const imm = ressourcen(b, 'Immunization').find((r) => r.vaccineCode && r.vaccineCode.text === 'Tetanus-Diphtherie');
  delete imm.protocolApplied;
  if (dosis !== undefined) setzen(imm, dosisPfad(), dosis);
  return JSON.stringify(b);
}

test('[Rein·Immunization] je Immunization eine Zeile der Impfliste mit Impfstoff, Datum und Dosis', async () => {
  const text = buendelMitDosis(3);
  const k = await frisch();
  einlesen(k, text);
  assert.deepEqual(liste(k, 'vaccinations'), [
    { vaccine: 'Tetanus-Diphtherie', date: '2023-03-10', doseNumber: '3' },
    { vaccine: 'COVID-19 mRNA vaccine', date: '2024-10-02' }]);
  assert.ok(!verworfeneArten(lesen(k, text)).some((n) => /Immunization/.test(n)), JSON.stringify(lesen(k, text).verworfene));
  // Gegenprobe: ohne Dosis im Bündel keine Dosis in der Zeile; die Dosis kommt aus dem Pfad des Moduls, nicht aus der Probe.
  const ohne = await frisch();
  einlesen(ohne, buendelMitDosis(undefined));
  assert.deepEqual(liste(ohne, 'vaccinations')[0], { vaccine: 'Tetanus-Diphtherie', date: '2023-03-10' });
});

test('[Rein·Vital] Größe in cm und Gewicht in kg als Zahl', async () => {
  const k = await frisch();
  einlesen(k);
  assert.equal(k.V.feldRohwert('health', 'heightCm'), '176');
  assert.equal(k.V.feldRohwert('health', 'bodyWeightKg'), '72.5');
});

test('[Rein·Lebensstil] Rauchen über die Codetabelle; ein fremder Code bleibt draußen', async () => {
  const k = await frisch();
  einlesen(k);
  assert.equal(k.V.feldRohwert('health', 'smoking'), 'ex');
  const k2 = await frisch();
  const b = JSON.parse(BUENDEL);
  b.entry.find((e) => e.resource.resourceType === 'Observation' && loinc(e.resource).includes('72166-2')).resource.valueCodeableConcept = { coding: [{ system: 'http://snomed.info/sct', code: '77176002' }] };
  einlesen(k2, JSON.stringify(b));
  assert.ok(!k2.V.feldRohwert('health', 'smoking'), 'Raucher ohne Angabe der Menge ist keine der vier Auswahlen: nicht geraten');
  // Die nicht übernommene Observation bleibt benannt: am Original, neben den zwei Laborwerten.
  const roh = lesen(k2, JSON.stringify(b));
  assert.ok((roh.amOriginal || []).some((v) => v.name === 'Observation' && v.anzahl === 3), JSON.stringify(roh.amOriginal));
});

// Laborwerte und Befundbericht bekommen kein Feld (U2-ADR-050 E3): sie bleiben am Original, das beim Einlesen unverändert in der Mappe liegt.
const istLabor = (r) => r.resourceType === 'Observation' && (r.category || []).some((c) => (c.coding || []).some((x) => x.code === 'laboratory'));
test('[Rein·Ergebnisse] Laborwerte bleiben am Original: byte-gleich in der Mappe, in der Ansicht sichtbar, in kein Feld umgeschrieben', async () => {
  const k = await frisch();
  const id = k.V.importAutoritativDokument(BUENDEL);
  assert.ok(id, 'das IPS ist ein erkanntes Dokument und liegt als Original in der Mappe');
  const text = k.V._autoritativKlartext(k.V.mappeEintrag(id));
  assert.equal(text, BUENDEL, 'byte-gleich');
  const ansicht = k.V.documentViewHTML(text);
  for (const w of ['Hämoglobin', '13.1', 'Kreatinin', '0.9']) assert.ok(ansicht.includes(w), 'die Ansicht zeigt ' + w);
  const plan = einlesen(k);
  const roh = lesen(k, BUENDEL);
  assert.ok((roh.amOriginal || []).some((v) => v.name === 'Observation' && v.anzahl === 2), JSON.stringify(roh.amOriginal));
  assert.ok(!(roh.verworfene || []).some((v) => v.name === 'Observation'), 'nicht in „verworfen“: ' + JSON.stringify(roh.verworfene));
  const feldtext = JSON.stringify(plan.zeilen || []) + JSON.stringify(plan.listen || []);   // alles, was der Plan in Felder schreibt
  for (const w of ['13.1', 'Hämoglobin', 'Kreatinin']) assert.ok(!feldtext.includes(w), 'kein Laborwert in einem Feld: ' + w);
  assert.equal(ressourcen(JSON.parse(BUENDEL), 'Observation').filter(istLabor).length, 2, 'Vorbedingung: zwei Laborwerte im Bündel');
});

test('[Rein·Bericht] der Befundbericht bleibt am Original und erscheint in der Ansicht mit Beurteilung', async () => {
  const k = await frisch();
  const text = k.V._autoritativKlartext(k.V.mappeEintrag(k.V.importAutoritativDokument(BUENDEL)));
  const ansicht = k.V.documentViewHTML(text);
  assert.ok(ansicht.includes('Laborbefund') && ansicht.includes('Werte im Normbereich.'), 'Bezeichnung und Beurteilung sichtbar');
  const roh = lesen(k, BUENDEL);
  assert.ok((roh.amOriginal || []).some((v) => v.name === 'DiagnosticReport' && v.anzahl === 1), JSON.stringify(roh.amOriginal));
  assert.ok(!(roh.verworfene || []).some((v) => v.name === 'DiagnosticReport'), 'nicht in „verworfen“: ' + JSON.stringify(roh.verworfene));
  // Ohne erkanntes Dokument liegt nichts in der Mappe: dann heißt es weiter „nicht gelesen“, nie „am Original“.
  const ohneProfil = JSON.parse(BUENDEL); delete ohneProfil.meta;
  const roh2 = lesen(k, JSON.stringify(ohneProfil));
  assert.ok((roh2.verworfene || []).some((v) => v.name === 'DiagnosticReport' && v.grund === 'ressource-nicht-gelesen'), JSON.stringify(roh2.verworfene));
  assert.deepEqual(roh2.amOriginal, []);
});

test('[Kein Überschreiben] ein abweichender Wert wird Abweichung im Plan und bleibt ohne Wahl unverändert', async () => {
  const k = await frisch();
  k.V.sektorFeldSetzen('health', 'heightCm', '170');
  const plan = einlesen(k);
  const z = plan.zeilen.find((x) => x.feldId === 'heightCm');
  assert.equal(z && z.status, 'konflikt');
  assert.equal(k.V.feldRohwert('health', 'heightCm'), '170');
});

test('[Nie doppelt] dasselbe Bündel zweimal eingelesen legt keine Zeile zweimal an', async () => {
  const k = await frisch();
  einlesen(k); einlesen(k);
  assert.equal(liste(k, 'operationsProcedures').length, 2);
  assert.equal(liste(k, 'vaccinations').length, 2);
});

test('[Rundweg] eingelesen und wieder ausgegeben: jede Art enthalten, Messwerte maschinenlesbar', async () => {
  const k = await frisch();
  einlesen(k);
  const b = JSON.parse(JSON.stringify(k.V.fhirIpsBundle(JETZT, { sensibel: true })));
  assert.deepEqual(ressourcen(b, 'Procedure').map((r) => r.code.text).sort(), ['Appendektomie', 'Knie-Arthroskopie']);
  assert.deepEqual(ressourcen(b, 'Immunization').map((r) => r.occurrenceDateTime).sort(), ['2023-03-10', '2024-10-02']);
  const groesse = ressourcen(b, 'Observation').find((r) => loinc(r).includes('8302-2'));
  assert.deepEqual(groesse && groesse.valueQuantity, { value: 176, unit: 'cm', system: 'http://unitsofmeasure.org', code: 'cm' });
  const gewicht = ressourcen(b, 'Observation').find((r) => loinc(r).includes('29463-7'));
  assert.deepEqual(gewicht && gewicht.valueQuantity, { value: 72.5, unit: 'kg', system: 'http://unitsofmeasure.org', code: 'kg' });
  const rauchen = ressourcen(b, 'Observation').find((r) => loinc(r).includes('72166-2'));
  assert.equal(rauchen && rauchen.valueCodeableConcept.coding[0].code, '8517006');
});

test('[Ausgabe·Impfliste] je Zeile eine Immunization, ohne Datum mit dataAbsentReason', async () => {
  const k = await frisch();
  for (const z of [{ vaccine: 'Influenza', date: '2025-10-01' }, { vaccine: 'FSME' }]) k.V.listenEintragHinzufuegen('health', 'vaccinations', z);
  const b = JSON.parse(JSON.stringify(k.V.fhirIpsBundle(JETZT, { sensibel: true })));
  const imm = ressourcen(b, 'Immunization');
  assert.deepEqual(imm.map((r) => r.vaccineCode.text), ['Influenza', 'FSME']);
  assert.equal(imm[0].occurrenceDateTime, '2025-10-01');
  assert.ok(imm[1]._occurrenceDateTime && imm[1]._occurrenceDateTime.extension, 'ohne Datum: Pflichtelement als unbekannt vermerkt');
});

// Kein IPS-Wissen im Kern an den neuen Stellen: Ressourcenarten, Codes, Systeme und Elemente der Tabelle stehen nur im Modul.
const UEBERSETZER = ['readTables', 'rowOf', 'partValue', 'tableSections', 'tableRow', 'setAt'];   // the first three: formats/fhir-reader.js, the others: formats/fhir-ips.js
function funktion(kern, name) {
  const a = kern.indexOf('\nfunction ' + name + '(');
  return a < 0 ? null : kern.slice(a, kern.indexOf('\n}\n', a) + 2);
}
function kernWissen(kern, modul) {
  const namen = new Set();
  for (const r of modul.zuordnung.ressourcen) {
    for (const w of [r.ressource, r.code, r.system, r.feld, r.profil, r.sektion]) if (typeof w === 'string' && w) namen.add(w);
    for (const u of Object.values(r.unterfelder || {})) for (const w of [].concat(u.element || [])) namen.add(w);
    for (const c of Object.values(r.werte || {})) namen.add(c);
  }
  const raus = [];
  for (const f of UEBERSETZER) {
    const roh = funktion(kern, f);
    if (!roh) { raus.push(f + ' fehlt'); continue; }
    const code = roh.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const n of namen) if (code.includes("'" + n + "'") || code.includes('"' + n + '"')) raus.push(f + ': ' + n);
  }
  return raus;
}
test('[Kein Kernwissen] die Tabelle steht im Modul; Leser und Schreiber nennen keinen ihrer Namen', () => {
  const kern = ['formats/fhir-reader.js', 'formats/fhir-ips.js'].map((n) => fs.readFileSync(path.join(__dirname, '..', n), 'utf8')).join('\n').replace(/\n {2}(?=function |\}\n)/g, '\n');
  // Das Modul über den Weg der Anwendung (vorlageAufloesen): so trägt die Probe auch im öffentlichen Zuschnitt.
  const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
  const repo = path.join(__dirname, '..');
  const modul = JSON.parse(fs.readFileSync(vorlageAufloesen(repo, path.join(repo, 'tools', 'ips-begleittext-modul.json')), 'utf8'));   // zuschnitt-privat: öffentlich löst vorlageAufloesen auf das neutrale Modul des Testprodukts auf
  assert.ok(Array.isArray(modul.zuordnung.ressourcen) && modul.zuordnung.ressourcen.length, 'das Modul trägt zuordnung.ressourcen');
  assert.deepEqual(kernWissen(kern, modul), []);
  // Rot-Beweis: ein eingeschleuster Code im Leser fällt auf.
  const gepflanzt = kern.replace('\nfunction readTables(', "\nfunction readTables(x = '8302-2', ");
  assert.ok(kernWissen(gepflanzt, modul).some((v) => v.includes('8302-2')));
});
