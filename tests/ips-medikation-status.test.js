'use strict';
/* MEDIKATIONSLISTE: STAND EINES MEDIKAMENTS (08.12.2026). Ein Medikament kann wie Diagnose und Allergie Unterangaben tragen: Stand (status, die
   Werte nach FHIR R4 medication-statement-status aus dem Modul) und Grund des Absetzens (statusReason, Text). Das Template erklärt sie (chipAngaben an medicationOngoing), das
   Ausgabemodul der IPS übersetzt sie (zuordnung.felder.medicationOngoing).
   Standard: HL7 FHIR R4 4.0.1 MedicationStatement.status (1..1, required an medication-statement-status), statusReason (0..*, CodeableConcept).
   Gemessen am Paket hl7.fhir.uv.ips#2.0.0 (StructureDefinition-MedicationStatement-uv-ips, 08.12.2026): status 1..1, Bindung required an
   http://hl7.org/fhir/ValueSet/medication-statement-status|4.0.1, nicht enger gefasst; statusReason 0..*, Bindung example. [Med·Bindung] prüft
   die Werte des Moduls gegen die Codes dieses ValueSet.
   Gehalten:
   [Med·Ende]     ein Medikament mit Enddatum vor dem Tag der Ausgabe geht nicht als active hinaus, sondern als completed; mit Enddatum in der
                  Zukunft oder ohne Enddatum als active (Vorgabe nach Datum aus dem Modul, nicht im Kern).
   [Med·Abgesetzt] ausdrücklich abgesetzt geht als stopped mit statusReason[0].text hinaus; die Wahl der Person geht der Vorgabe nach Datum vor.
   [Med·PDF]      das PDF trägt denselben Stand mit Beschriftung und den Grund.
   [Med·Rundweg]  der eigene Export kommt mit demselben Stand zurück; ein Stand, den der Export ohnehin gäbe (active, completed nach Datum), wird
                  nicht gesetzt.
   [Med·Setzen]   nur erklärte Werte, ein Text ohne Steuerzeichen und höchstens 200 Zeichen.
   [Med·Altbestand] ein Depot aus Schema 111 (Stand aus dem Einlesen-Wagen vom 16.12.2026, Stempel ohne aenderung) wird auf 112 gehoben,
                  ohne einen Wert oder Stempel zu ändern; geschrieben trägt es denselben Stand und je Eintrag seine Herkunft (CREATE, Zeit des
                  Stempels), eingelesen kommt derselbe Stand zurück. Rot gegen den Kern ohne Herkunft je Änderung (keine Provenance mit der Zeit
                  des Stempels) und gegen einen Rückweg, der den gelesenen Stand verwirft.
   Rot-Beweis: gegen den Kern vor diesem Bau (fester status 'active', keine Unterangaben an medicationOngoing) sind [Med·Ende], [Med·Abgesetzt],
   [Med·PDF] und [Med·Rundweg] rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const JETZT = new Date('2026-12-08T12:00:00Z');
const FELD = ['health', 'medicationOngoing'];
const klar = (w) => JSON.parse(JSON.stringify(w));
const ressourcen = (b, typ) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === typ);
const ZUSATZ = { zusatzBindungen: ['_pdfListenEintraegeAnhaengen', '_feldDef'] };

async function frisch(opts) {
  const k = ladeKern(opts);
  await k.V.depotAnlegen('med-status-pw-2026');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
function exportMit(k, chips) {
  k.V.sektorFeldSetzen(...FELD, klar(chips));
  return k.V.fhirIpsBundle(JETZT, { sensibel: true });
}
const medNach = (b, name) => ressourcen(b, 'MedicationStatement').find((r) => r.medicationCodeableConcept && r.medicationCodeableConcept.text === name);

test('[Med·Ende] Enddatum vorbei → completed; Enddatum offen oder in der Zukunft → active', async () => {
  const k = await frisch();
  const b = exportMit(k, [
    { text: 'Altol', name: 'Altol', endDate: '2025-03-01' },
    { text: 'Jahrol', name: 'Jahrol', endDate: '2025' },
    { text: 'Laufol', name: 'Laufol', startDate: '2024-01-01' },
    { text: 'Zukunftol', name: 'Zukunftol', endDate: '2027-01-31' },
  ]);
  assert.equal(medNach(b, 'Altol').status, 'completed', 'ein Enddatum in der Vergangenheit geht als active hinaus');
  assert.equal(medNach(b, 'Jahrol').status, 'completed', 'ein Jahr als Enddatum, das vorbei ist');
  assert.equal(medNach(b, 'Laufol').status, 'active');
  assert.equal(medNach(b, 'Zukunftol').status, 'active');
  assert.equal(medNach(b, 'Altol').effectivePeriod.end, '2025-03-01', 'der Zeitraum bleibt');
});

test('[Med·Abgesetzt] ausdrücklich abgesetzt → stopped mit Grund; die Wahl geht der Vorgabe nach Datum vor', async () => {
  const k = await frisch();
  const b = exportMit(k, [
    { text: 'Absetzol', name: 'Absetzol', status: 'stopped', statusReason: 'Nebenwirkung' },
    { text: 'Weiterol', name: 'Weiterol', status: 'active', endDate: '2025-01-01' },
    { text: 'Fertigol', name: 'Fertigol', status: 'completed' },
  ]);
  const ab = medNach(b, 'Absetzol');
  assert.equal(ab.status, 'stopped');
  assert.deepEqual(klar(ab.statusReason), [{ text: 'Nebenwirkung' }]);
  assert.equal(medNach(b, 'Weiterol').status, 'active', 'die Wahl der Person gilt vor dem Datum');
  assert.equal(medNach(b, 'Fertigol').status, 'completed');
  assert.equal(medNach(b, 'Fertigol').statusReason, undefined);
});

test('[Med·PDF] das PDF trägt Stand und Grund mit Beschriftung', async () => {
  const k = await frisch(ZUSATZ);
  const feld = k.V.__zusatz._feldDef(...FELD);
  const zeile = k.V.__zusatz._pdfListenEintraegeAnhaengen({ label: 'x', wert: 'y' }, feld, [
    { text: 'Absetzol', name: 'Absetzol', status: 'stopped', statusReason: 'Nebenwirkung' },
    { text: 'Laufol', name: 'Laufol' },
  ], { sektorId: 'health' });
  assert.deepEqual(klar(zeile.eintraege), [
    [{ label: 'Medikament', text: 'Absetzol' }, { label: 'Stand', text: 'abgesetzt' }, { label: 'Grund des Absetzens', text: 'Nebenwirkung' }],
    [{ label: 'Medikament', text: 'Laufol' }],
  ]);
});

test('[Med·Rundweg] der eigene Export kommt mit demselben Stand zurück; die Vorgabe wird nicht gesetzt', async () => {
  const k = await frisch();
  const b = klar(exportMit(k, [
    { text: 'Absetzol', name: 'Absetzol', status: 'stopped', statusReason: 'Nebenwirkung' },
    { text: 'Altol', name: 'Altol', endDate: '2025-03-01' },
    { text: 'Laufol', name: 'Laufol' },
  ]));
  const chips = k.V._fhirIpsFelder(b).find((f) => f.feldId === 'medicationOngoing').wert;
  const nach = (t) => chips.find((c) => c.text === t);
  assert.equal(nach('Absetzol').status, 'stopped');
  assert.equal(nach('Absetzol').statusReason, 'Nebenwirkung');
  assert.equal('status' in nach('Altol'), false, 'completed nach Datum ist keine Wahl der Person');
  assert.equal(nach('Altol').endDate, '2025-03-01');
  assert.equal('status' in nach('Laufol'), false, 'active ist die Vorgabe');
});

test('[Med·Setzen] nur erklärte Werte; der Grund ist eine Zeile ohne Steuerzeichen, höchstens 200 Zeichen', async () => {
  const k = await frisch();
  const defs = k.V.chipAngabenDef(...FELD);
  assert.deepEqual(defs.map((a) => [a.id, a.typ]), [['status', 'auswahl'], ['statusReason', 'text']]);
  const c = k.V.chipMitUnterangaben({ text: 'X' }, defs, { status: 'pausiert', statusReason: 'a\nb' });
  assert.deepEqual(klar(c), { text: 'X' }, 'fremde Auswahl und Steuerzeichen werden nicht gesetzt');
  assert.deepEqual(klar(k.V.chipMitUnterangaben({ text: 'X' }, defs, { statusReason: 'x'.repeat(201) })), { text: 'X' });
  const d = k.V.chipMitUnterangaben({ text: 'X' }, defs, { status: 'stopped', statusReason: ' Nebenwirkung ' });
  assert.deepEqual(klar(d), { text: 'X', status: 'stopped', statusReason: 'Nebenwirkung' });
  assert.equal(k.V.chipUnterangabenAnzeige(d, defs), 'abgesetzt · Grund des Absetzens Nebenwirkung');
});

test('[Med·Bindung] die Stand-Werte des Moduls liegen in FHIR R4 medication-statement-status', async () => {
  // Codes des ValueSet http://hl7.org/fhir/ValueSet/medication-statement-status|4.0.1 (an MedicationStatement.status required gebunden,
  // im Profil MedicationStatement-uv-ips 2.0.0 nicht enger gefasst, gemessen 08.12.2026). Das Modul liest der Kern über seinen eigenen Weg.
  const k = await frisch({ zusatzBindungen: ['AB_WERK_IPS_BEGLEITTEXT'] });
  const werte = k.V.__zusatz.AB_WERK_IPS_BEGLEITTEXT.zuordnung.felder.medicationOngoing.status.werte;
  const R4 = ['active', 'completed', 'entered-in-error', 'intended', 'stopped', 'on-hold', 'unknown', 'not-taken'];
  assert.ok(Object.keys(werte).length > 0);
  for (const code of Object.values(werte)) assert.ok(R4.includes(code), code);
});

test('[Med·Altbestand] ein Depot aus 111 behält Stand und Herkunft beim Öffnen, Schreiben und Einlesen', async () => {
  const k = await frisch();
  const ZEIT = '2026-11-02T09:30:00.000Z';
  const chips = [
    { id: 'm1', text: 'Pausol', name: 'Pausol', status: 'on-hold', endDate: '2020-01-01' },
    { id: 'm2', text: 'Altol', name: 'Altol', endDate: '2020-01-01' },
  ];
  const stempel = chips.map((c) => ({ akteur: 'Tester', eigenschaft: 'selbst', zeitpunkt: ZEIT, eintragId: c.id, listenAenderung: 'neu' }));
  const d = klar(k.V.getData());
  d.schemaVersion = 111;
  d.sektoren.health = Object.assign({}, d.sektoren.health, { medicationOngoing: klar(chips) });
  d.urheberschaft = Object.assign({}, d.urheberschaft, { health: { medicationOngoing: klar(stempel) } });
  k.V.depotNormalisieren(d);
  assert.ok(d.schemaVersion >= 112);
  assert.deepEqual(klar(d.sektoren.health.medicationOngoing), chips, 'die Stufe ändert keinen Wert');
  assert.deepEqual(klar(d.urheberschaft.health.medicationOngoing), stempel, 'die Stufe ändert keinen Stempel');
  k.V.setData(d);
  const b = klar(k.V.fhirIpsBundle(JETZT, { sensibel: true }));
  assert.equal(medNach(b, 'Pausol').status, 'on-hold', 'der gewählte Stand geht der Vorgabe nach Datum vor');
  assert.equal(medNach(b, 'Altol').status, 'completed');
  for (const name of ['Pausol', 'Altol']) {
    const url = b.entry.find((e) => e.resource === medNach(b, name)).fullUrl;
    const prov = ressourcen(b, 'Provenance').filter((p) => p.target.some((t) => t.reference === url) && p.recorded === ZEIT);
    assert.equal(prov.length, 1, name + ': eine Provenance mit der Zeit des Stempels');
    assert.equal(prov[0].activity.coding[0].code, 'CREATE', name);
  }
  const zurueck = k.V._fhirIpsFelder(b).find((f) => f.feldId === 'medicationOngoing').wert;
  assert.equal(zurueck.find((c) => c.text === 'Pausol').status, 'on-hold', 'eingelesen kommt derselbe Stand zurück');
  assert.equal('status' in zurueck.find((c) => c.text === 'Altol'), false, 'completed nach Datum bleibt Vorgabe');
});
