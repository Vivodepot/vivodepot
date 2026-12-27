'use strict';
/* K5 Geräte-Import (U2-ADR-530 Nr. 8): die Messwerte nach außen, als FHIR R4 Observation, als PDF und als Link mit QR-Code.
   Gegenstand: ein Depot mit den Werten aus dem erfundenen Export (tools/geraete-export-synthetisch.js) über das Modul
   dem Format-Modul ab Werk für Apple Health; die Ausgabe setzt das Format-Modul tools/fhir-messwerte-ausgabe-modul.json zusammen (ab Werk).
   [Messwerte·FHIR]     je Messwert eine Observation mit Code und Einheit aus dem Register (UCUM), Zeitraum oder Zeitpunkt, Patient
   [Messwerte·FHIR·Vitalwerte] Codes der Vitalwerte tragen Kategorie und Profil vital-signs, andere keine Kategorie; Blutdruck mit zwei Komponenten
   [Messwerte·PDF]      je Code ein Abschnitt mit der Überschrift aus dem Modul, alle Werte, eine Zeile zur Herkunft; leer: kein PDF
   [Messwerte·Drei Wege] das Format steht in der Registry mit eigenem PDF; damit öffnet die Oberfläche Datei, PDF und Link mit QR-Code
   [Messwerte·Form]     das zweite Fenster des Bereichs zählt und nennt, was die Datei trägt; leer: die Form steht nicht zur Wahl
   Rot-Beweis: ein Kern, der die Komponenten weglässt, fiele in [Messwerte·FHIR·Vitalwerte]. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const G = require(path.join(__dirname, '..', 'tools', 'geraete-export-synthetisch.js'));

const MODUL = JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(path.join(__dirname, '..'), path.join(__dirname, '..', 'tools', 'geraete-apple-health-modul.json')), 'utf8')); // zuschnitt-privat: öffentlich das erfundene Gegenstück
const KERN = path.join(__dirname, '..', 'vivodepot.html');

async function depotMitWerten(V) {
  await V.depotAnlegen('Messwerte-Ausgabe-2026!');
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Erika', familyName: 'Muster', birthDate: '1970-01-01' });
  d.formatModule = [MODUL];
  V.setData(d);
  const { zip } = G.appleExportZip({ tage: 3, seed: 2 });
  const kanal = V.messreiheKanaele()[0];
  const r = await V.messreiheLesen(kanal, new Uint8Array(zip), { importiert: '2026-12-05T10:00:00Z', datei: { name: 'export.zip' } });
  assert.equal(r.grund, null);
  const a = V.messwerteAufnehmen(r.eintraege);
  assert.equal(a.neu, r.eintraege.length);
  return V.messwerteListe();
}
function kernMit(alt, neu) {
  const html = fs.readFileSync(KERN, 'utf8');
  assert.equal(html.split(alt).length, 2, 'die Stelle steht genau einmal im Kern: ' + alt.slice(0, 60));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messwerte-ausgabe-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, html.replace(alt, neu));
  try { return ladeKern({ htmlPfad: datei, backen: true }).V; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const observations = (b) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'Observation');
function vitalwertePruefen(V, liste) {
  const obs = observations(V.messwerteAusgabe({}));
  const bd = obs.filter((o) => o.code.coding[0].code === '85354-9');
  assert.ok(bd.length > 0, 'Blutdruck kommt vor');
  for (const o of bd) assert.deepEqual(o.component.map((c) => c.code.coding[0].code), ['8480-6', '8462-4'], 'Blutdruck mit systolisch und diastolisch');
  for (const o of obs) {
    // Die Vitalwerte nach FHIR R4 unter den Codes des Moduls; Ruhepuls, Schritte und Schlaf stehen nicht in dieser Liste.
    const vital = ['8867-4', '2708-6', '9279-1', '29463-7', '8302-2', '8310-5', '85354-9'].includes(o.code.coding[0].code);
    assert.equal(!!o.category, vital, 'Kategorie nur bei Vitalwerten: ' + o.code.coding[0].code);
    if (vital) {
      assert.equal(o.category[0].coding[0].code, 'vital-signs');
      assert.deepEqual(o.meta.profile, ['http://hl7.org/fhir/StructureDefinition/vitalsigns']);
    }
  }
  assert.equal(obs.length, liste.length);
}

test('[Messwerte·FHIR] je Messwert eine Observation mit Code und Einheit aus dem Register, Zeitraum oder Zeitpunkt und Patient', async () => {
  const { V } = ladeKern();
  const liste = await depotMitWerten(V);
  const b = V.messwerteAusgabe({ jetzt: new Date('2026-12-05T12:00:00Z') });
  assert.equal(b.resourceType, 'Bundle');
  assert.equal(b.type, 'collection');
  assert.equal(b.timestamp, '2026-12-05T12:00:00.000Z');
  const patient = b.entry[0].resource;
  assert.equal(patient.resourceType, 'Patient');
  assert.equal(patient.birthDate, '1970-01-01');
  assert.ok(!('address' in patient), 'keine Anschrift');
  const obs = observations(b);
  assert.equal(obs.length, liste.length);
  obs.forEach((o, i) => {
    const m = liste[i];
    assert.equal(o.status, 'final');
    assert.deepEqual(o.code.coding[0], { system: m.code.system, code: m.code.code });
    assert.equal(o.subject.reference, b.entry[0].fullUrl);
    if (m.beginn === m.ende) assert.equal(o.effectiveDateTime, m.beginn);
    else assert.deepEqual(o.effectivePeriod, { start: m.beginn, end: m.ende });
    const q = o.valueQuantity || o.component[0].valueQuantity;
    assert.equal(q.system, 'http://unitsofmeasure.org');
    assert.equal(q.code, m.einheit);
    if (o.valueQuantity) assert.equal(o.valueQuantity.value, m.wert);
  });
  const tag = obs.find((o) => o.code.coding[0].code === '41950-7');
  assert.ok(tag.effectivePeriod.start.endsWith('T00:00:00+00:00') && tag.effectivePeriod.end.endsWith('T23:59:59+00:00'), 'ein Tageswert ist der Kalendertag');
});

test('[Messwerte·FHIR·Vitalwerte] Vitalwerte mit Kategorie und Profil, andere ohne Kategorie, Blutdruck mit zwei Komponenten', async () => {
  const { V } = ladeKern();
  vitalwertePruefen(V, await depotMitWerten(V));
});

test('[Messwerte·FHIR·Vitalwerte·Rot-Beweis] ein Kern ohne Komponenten fiele in der Probe oben', async () => {
  const V = kernMit("    if (Array.isArray(m.komponenten)) w.komponenten = m.komponenten.map(", "    if (false) w.komponenten = m.komponenten.map(");
  const liste = await depotMitWerten(V);
  assert.throws(() => vitalwertePruefen(V, liste));
});

test('[Messwerte·PDF] je Code ein Abschnitt mit der Überschrift aus dem Modul, alle Werte, eine Zeile zur Herkunft; leer: kein PDF', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('Messwerte-Leer-2026!');
  assert.equal(V._messwertePdfModell('health'), null, 'ohne Messwerte kein PDF');
  const W = ladeKern().V;
  const liste = await depotMitWerten(W);
  const m = W._messwertePdfModell('health');
  const sek = m.bereiche[0].sektionen;
  assert.equal(sek.reduce((n, s) => n + s.zeilen.length, 0), liste.length, 'jeder Wert steht im PDF');
  const titel = sek.map((s) => s.titel);
  // Die Überschrift kommt aus dem Textmodul des Format-Moduls (Sprache der Anzeige), sonst aus dem label im Modul. Gelesen über
  // vorlageAufloesen: im öffentlichen Zuschnitt tritt das erfundene Gegenstück ein.
  const TEXT_DE = JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(path.join(__dirname, '..'), path.join(__dirname, '..', 'tools', 'geraete-apple-health-textsatz-de-modul.json')), 'utf8')).texte;   // zuschnitt-privat: gelesen über vorlageAufloesen
  const ueberschrift = (loinc) => { const i = MODUL.messreihe.findIndex((r) => r.code && r.code.code === loinc); assert.ok(i >= 0, loinc); return TEXT_DE['formatmodul:' + MODUL.format + '#' + i + '.label'] || MODUL.messreihe[i].label; };
  const [herz, schritte, blutdruck] = ['8867-4', '41950-7', '85354-9'].map(ueberschrift);
  for (const t of [herz, schritte, blutdruck]) assert.ok(titel.includes(t), 'Überschrift aus dem Modul: ' + t);
  assert.ok(m.untertitel.includes('export.zip'), 'die Herkunft nennt die Datei');
  const bd = sek.find((s) => s.titel === blutdruck).zeilen[0].wert;
  assert.match(bd, /^\d+(\.\d+)?\/\d+(\.\d+)? mm\[Hg\]$/);
});

test('[Messwerte·Drei Wege] das Format steht in der Registry mit eigenem PDF und dem Maschinenformat FHIR', async () => {
  const { V } = ladeKern();
  const def = V.EXPORT_FORMAT_BY_ID['fhir-messwerte'];
  assert.ok(def, 'das Format steht in der Registry');
  assert.equal(def.mime, 'application/fhir+json');
  assert.equal(typeof def.pdf, 'function', 'ein eigenes PDF: der Weg PDF steht in der Wahl');
  assert.equal(def.nurExport, true);
  await depotMitWerten(V);
  assert.equal(def.toastLeerFn(), false);
  assert.equal(def.baue({}).resourceType, 'Bundle');
});

test('[Messwerte·Beschriftung] das Ausgabe-Modul ab Werk trägt seine Beschriftung in der Sprache der Anzeige; ein eigener Text bleibt', () => {
  const AUSGABE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'fhir-messwerte-ausgabe-modul.json'), 'utf8'));
  const beschriftung = (V, m) => { const g = V.formatModulPruefen(m); assert.equal(g.gueltig, true, String(g.grund)); return g.kanal.label; };
  // Seit 14.12.2026 steht die Beschriftung im Textmodul des Format-Moduls (je Sprache), nicht mehr im gemeinsamen Sprachmodul.
  const EN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'fhir-messwerte-ausgabe-textsatz-en-modul.json'), 'utf8')).texte['formatmodul:' + AUSGABE.format + '.label'];
  assert.ok(EN && EN !== AUSGABE.label, 'die englische Fassung hat einen eigenen Text');
  assert.equal(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8')).texte['formatmodul:' + AUSGABE.format + '.label'], undefined, 'nicht im gemeinsamen Sprachmodul');
  assert.equal(beschriftung(ladeKern().V, AUSGABE), AUSGABE.label);
  const en = ladeKern({ produkt: 'privat-en' }).V;
  assert.equal(beschriftung(en, AUSGABE), EN, 'Englisch aus dem Textsatz');
  assert.equal(beschriftung(en, Object.assign({}, AUSGABE, { label: 'Eigene Fassung' })), 'Eigene Fassung', 'ein eigener Text des Depots bleibt');
});

/* The second window of an area (flowHerausgabeUebergabe): a form that reads its own register names what its file carries, not the details that are
   ticked for the area; with nothing in the register the form is not offered. */
function handOverWindow(V) {
  const windows = [], real = V.ui.modal;
  V.ui.modal = (o) => { windows.push(o); return () => {}; };
  try { V.flowHerausgeben('health'); windows[0].onPrimaer(() => {}); } finally { V.ui.modal = real; }
  return String(windows[1].koerperHTML);
}
const oneDetail = (V) => { V.betreteApp(); V.sektorFeldSetzen('health', 'bloodType', 'A+'); V.sensibelFeldSetzen('health', 'bloodType', false); };
function assertCountsWhatTheFileCarries(V) {
  const choice = { gewaehlt: new Set(['health/bloodType']) }, carried = V.herausgabeFormTraegt('health', 'fhir-messwerte', choice);
  const headings = V._messwertePdfModell('health').bereiche[0].sektionen.map((s) => s.titel);
  assert.deepEqual([...carried].sort(), [...headings].sort(), 'the form names the measurements of its file and nothing else');
  assert.equal(new Set(V.messwerteAusgabe({}).entry.map((e) => e.resource).filter((r) => r.resourceType === 'Observation').map((r) => r.code.coding[0].code)).size, carried.length, 'as many as the file has codes');
  const shown = handOverWindow(V).split('data-h-traegt="fhir-messwerte"')[1].match(/class="einst-abschnitt-status">(\d+)\D+(\d+)/);
  assert.deepEqual([Number(shown[1]), Number(shown[2])], [headings.length, headings.length], 'the count is the count of the file');
}

test('[Messwerte·Form] the form counts and names what its file carries, not the details ticked for the area', async () => {
  const { V } = ladeKern();
  await depotMitWerten(V);
  oneDetail(V);
  assertCountsWhatTheFileCarries(V);
});

test('[Messwerte·Form·Leer] without measurements the form is not offered; the other forms stay', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('Messwerte-Leer-2026!');
  oneDetail(V);
  const offered = () => V._herausgabeFormen('health').map((f) => f.id);
  assert.ok(!offered().includes('fhir-messwerte'), 'nothing in the register, no form: ' + offered().join(', '));
  assert.ok(!handOverWindow(V).includes('data-h-form="fhir-messwerte"'), 'and no button in the window');
  assert.ok(offered().includes('pdf') && offered().length > 1, 'the other forms stay: ' + offered().join(', '));
});
