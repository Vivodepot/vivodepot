'use strict';
/* ═════════════════════════════════════════════════════════════════
   Medikationsliste einlesen über ein Format-Modul (M6, 17.12.2026)
   ─────────────────────────────────────────────────────────────────
   Eine Medikationsliste kommt als FHIR-Bündel ohne Composition (etwa ein searchset). Der Kern liest es mit der Lesart
   fhir-ressourcen@1 und legt je ausgewählter Ressource einen Chip im Feld des Moduls an (Zuordnung `chips`). Welche
   Ressourcen, welche Profile und welche Elemente das sind, steht allein im Modul; der Kern kennt keinen davon.
   Zusicherungen:
     · das Modul erkennt sein Bündel an der Basis eines Profils (`enthaelt`) und geht dem allgemeinen FHIR-Weg vor;
     · je Verschreibung, Abgabe und eingetragenem Medikament ein Chip mit Name, PZN, Dosis, Beginn und Status; das
       Medikament hinter einem Verweis (Bündel und contained) wird mitgelesen;
     · eine Ressource ohne Profil des Moduls wird kein Chip; ein Status außerhalb der Optionen des Templates bleibt draußen;
     · ein zweites Modul mit anderen Profilen und Elementnamen wirkt mit demselben Kern (Prüffrage des Grundkonzepts);
     · Rot-Beweise: ein Chip-Schlüssel, den es nicht gibt, oder eine Zuordnung auf ein Feld ohne Codeliste verwirft die Zuordnung.
   Leitfaden, Profile, Code-System und Daten sind erfunden.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const BASIS = 'https://leitfaden.example/fhir/medikation';
const PROFIL = (n) => BASIS + '/StructureDefinition/' + n + '|1.0';
const PZN = 'urn:probe:arzneimittelnummer';

const BUENDEL = JSON.stringify({
  resourceType: 'Bundle', type: 'searchset',
  entry: [
    { fullUrl: 'https://server.example/Medication/m1', resource: {
      resourceType: 'Medication', id: 'm1', meta: { profile: [PROFIL('arzneimittel')] },
      code: { coding: [{ system: PZN, code: '01234567' }], text: 'Probezol 20 mg Tabletten' } } },
    { fullUrl: 'https://server.example/MedicationRequest/v1', resource: {
      resourceType: 'MedicationRequest', id: 'v1', meta: { profile: [PROFIL('verschreibung')] }, status: 'active',
      medicationReference: { reference: 'Medication/m1' },
      authoredOn: '2026-11-02',
      dosageInstruction: [{ text: '1-0-1' }] } },
    { fullUrl: 'https://server.example/MedicationDispense/a1', resource: {
      resourceType: 'MedicationDispense', id: 'a1', meta: { profile: [PROFIL('abgabe')] }, status: 'completed',
      contained: [{ resourceType: 'Medication', id: 'c1', code: { coding: [{ system: PZN, code: '07654321' }], text: 'Beispielin Salbe' } }],
      medicationReference: { reference: '#c1' },
      whenHandedOver: '2026-12-01',
      dosageInstruction: [{ text: 'dünn auftragen' }] } },
    { fullUrl: 'https://server.example/MedicationStatement/s1', resource: {
      resourceType: 'MedicationStatement', id: 's1', meta: { profile: [PROFIL('einnahme')] }, status: 'unbekannt-im-template',
      medicationCodeableConcept: { text: 'Musterkraut Tee' },
      dosage: [{ text: 'abends eine Tasse' }] } },
    { fullUrl: 'https://server.example/MedicationStatement/fremd', resource: {
      resourceType: 'MedicationStatement', id: 'fremd', meta: { profile: ['https://anderer.example/StructureDefinition/x'] },
      medicationCodeableConcept: { text: 'Fremdes Profil' } } },
  ],
});

const MED = (pfad) => [['medicationReference', '#ziel', 'code'].concat(pfad), ['medicationCodeableConcept'].concat(pfad)];
const MODUL = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-medikationsliste', richtung: 'import', leser: 'fhir-ressourcen@1',
  sektor: 'health', label: 'Probe-Medikationsliste', akzeptiert: '.json,application/fhir+json',
  erkennen: [{ pfad: '#profilBasen', enthaelt: BASIS }],
  zuordnung: [{
    feld: 'medicationOngoing', ziel: 'ressourcen',
    chips: {
      wenn: [{ pfad: '#profilBasen', enthaelt: BASIS }, { pfad: 'medicationReference', istObjekt: true }],
      angaben: {
        text: MED(['text']),
        name: MED(['text']),
        pzn: MED(['coding', '?system=' + PZN, 'code']),
        dosis: [['dosageInstruction', 'text'], ['dosage', 'text']],
        startDate: ['authoredOn', 'whenHandedOver'],
        status: ['status'],
      },
    },
  }, {
    feld: 'medicationOngoing', ziel: 'ressourcen',
    chips: {
      wenn: [{ pfad: '#profilBasen', enthaelt: BASIS }, { pfad: 'medicationCodeableConcept', istObjekt: true }],
      angaben: { text: MED(['text']), dosis: [['dosage', 'text']], status: ['status'] },
    },
  }],
});

async function kern(module) {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.getData().formatModule = module;
  return k;
}
const chipsAus = (plan) => {
  const f = (plan.felder || []).filter((x) => x.sektorId === 'health' && x.feldId === 'medicationOngoing');
  assert.ok(f.length <= 1, 'ein Feld, ein Eintrag im Plan');
  return [].concat(...f.map((x) => x.wert));
};

test('[M6·Lesart] fhir-ressourcen@1 liest jedes Bündel als Ressourcen mit Profilbasen und aufgelösten Verweisen', async () => {
  const { V } = await kern([]);
  const o = V.FORMAT_LESER['fhir-ressourcen@1'].lies(BUENDEL);
  assert.equal(o['#typ'], 'searchset');
  assert.ok(o['#profilBasen'].includes(BASIS));
  assert.equal(o.ressourcen.length, 5);
  const v = o.ressourcen.find((r) => r.id === 'v1');
  assert.equal(v.medicationReference['#ziel'].code.text, 'Probezol 20 mg Tabletten', 'Verweis im Bündel nicht aufgelöst');
  const a = o.ressourcen.find((r) => r.id === 'a1');
  assert.equal(a.medicationReference['#ziel'].code.text, 'Beispielin Salbe', 'Verweis in contained nicht aufgelöst');
  assert.equal(V.FORMAT_LESER['fhir-ressourcen@1'].lies('{"resourceType":"Patient"}'), null, 'ohne entry ist es kein Bündel');
});

test('[M6·Erkennen] das Modul erkennt sein Bündel und geht dem allgemeinen FHIR-Weg vor', async () => {
  const { V } = await kern([MODUL]);
  assert.equal(V.importFormatErkennen(BUENDEL, 'health'), 'probe-medikationsliste');
  const ohne = JSON.parse(BUENDEL);
  ohne.entry = ohne.entry.filter((e) => e.resource.id === 'fremd');
  assert.notEqual(V.importFormatErkennen(JSON.stringify(ohne), 'health'), 'probe-medikationsliste', 'erkennt ein Bündel ohne Profil des Moduls');
});

test('[M6·Chips] je Verschreibung, Abgabe und Eintrag ein Chip mit Name, PZN, Dosis, Beginn und Status', async () => {
  const { V } = await kern([MODUL]);
  const plan = V.importFormatFuerId('probe-medikationsliste').parse(BUENDEL);
  const chips = chipsAus(plan);
  assert.deepEqual(chips.map((c) => c.text).sort(), ['Beispielin Salbe', 'Musterkraut Tee', 'Probezol 20 mg Tabletten']);
  const p = chips.find((c) => c.text === 'Probezol 20 mg Tabletten');
  assert.equal(p.pzn, '01234567', '[M6·pzn]');
  assert.equal(p.dosis, '1-0-1');
  assert.equal(p.startDate, '2026-11-02');
  assert.equal(p.status, 'active');
  const s = chips.find((c) => c.text === 'Beispielin Salbe');
  assert.equal(s.pzn, '07654321');
  assert.equal(s.startDate, '2026-12-01');
  assert.equal(s.status, 'completed');
  const t = chips.find((c) => c.text === 'Musterkraut Tee');
  assert.equal(t.dosis, 'abends eine Tasse');
  assert.equal(t.status, undefined, 'ein Status außerhalb der Optionen des Templates geht hinein');
  assert.ok(!chips.some((c) => c.text === 'Fremdes Profil'), 'eine Ressource ohne Profil des Moduls wurde ein Chip');
});

test('[M6·Grundkonzept] ein zweites Modul mit anderen Profilen und Elementen wirkt mit demselben Kern', async () => {
  const BASIS2 = 'https://zweiter.example/ig';
  const zweites = JSON.stringify({ resourceType: 'Bundle', type: 'collection', entry: [{ resource: {
    resourceType: 'Probe', meta: { profile: [BASIS2 + '/StructureDefinition/eintrag'] }, wirkstoff: { name: 'Zweitamin' }, menge: '2 Hübe' } }] });
  const MODUL2 = Object.assign({}, MODUL, { format: 'probe-zweite-liste', erkennen: [{ pfad: '#profilBasen', enthaelt: BASIS2 }],
    zuordnung: [{ feld: 'medicationOngoing', ziel: 'ressourcen', chips: { angaben: { text: ['wirkstoff.name'], dosis: ['menge'] } } }] });
  const { V } = await kern([MODUL, MODUL2]);
  assert.equal(V.importFormatErkennen(zweites, 'health'), 'probe-zweite-liste');
  const chips = chipsAus(V.importFormatFuerId('probe-zweite-liste').parse(zweites));
  assert.deepEqual(chips.map((c) => [c.text, c.dosis]), [['Zweitamin', '2 Hübe']]);
});

test('[M6·Einlass] ein unbekannter Chip-Schlüssel oder ein Feld ohne Codeliste verwirft die Zuordnung', async () => {
  const { V } = await kern([]);
  const mit = (z) => Object.assign({}, MODUL, { zuordnung: [z] });
  const gut = V.formatModulPruefen(MODUL);
  assert.equal(gut.gueltig, true, JSON.stringify(gut.verworfene));
  const falscherSchluessel = V.formatModulPruefen(mit({ feld: 'medicationOngoing', ziel: 'ressourcen', chips: { angaben: { text: ['a'], dosisX: ['b'] } } }));
  assert.ok(falscherSchluessel.verworfene.some((v) => v.grund === 'zuordnung-chips'), 'unbekannter Chip-Schlüssel nicht verworfen');
  const ohneCodeliste = V.formatModulPruefen(mit({ feld: 'ongoingTreatmentNext', ziel: 'ressourcen', chips: { angaben: { text: ['a'] } } }));
  assert.ok(ohneCodeliste.verworfene.some((v) => v.grund === 'zuordnung-chips'), 'Feld ohne Codeliste nicht verworfen');
  const ausgabe = V.formatModulPruefen(Object.assign({}, MODUL, { richtung: 'export' }));
  assert.ok(!ausgabe.gueltig || ausgabe.verworfene.some((v) => v.grund === 'nur-einlesen'), 'Chipzuordnung in einer Ausgabe nicht verworfen');
});

test('[M6·Rundweg] die eingelesenen Angaben stehen der Ausgabe eines Moduls unter `angaben` zur Verfügung', async () => {
  const { V } = await kern([MODUL]);
  const chips = chipsAus(V.importFormatFuerId('probe-medikationsliste').parse(BUENDEL));
  V.getData().sektoren.health = Object.assign({}, V.getData().sektoren.health, { medicationOngoing: chips });
  const k = V.bereichAusgabeKontext('health', { sensibel: true });
  const p = k.felder.medicationOngoing.find((c) => c.text === 'Probezol 20 mg Tabletten');
  assert.ok(p, 'Chip fehlt in der Ausgabe');
  assert.deepEqual(p.angaben, { name: 'Probezol 20 mg Tabletten', dosis: '1-0-1', pzn: '01234567', startDate: '2026-11-02', status: 'active' });
});

const fs = require('node:fs');
const path = require('node:path');
function funktion(src, name) {
  const a = src.indexOf('\nfunction ' + name + '(');
  assert.ok(a >= 0, 'Funktion steht im Kern: ' + name);
  return src.slice(a, src.indexOf('\n}\n', a) + 2);
}
const ohneKommentare = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
test('[M6·Kern ohne Inhalte] der Einleseweg nennt keinen Ressourcentyp, kein Element eines Profils und kein Code-System', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const namen = ['Medication', 'MedicationRequest', 'MedicationDispense', 'MedicationStatement', 'dosage', 'dosageInstruction',
    'authoredOn', 'whenHandedOver', 'medicationReference', 'medicationCodeableConcept', 'StructureDefinition', 'coding', 'system'];
  const datei = fs.readFileSync(path.join(__dirname, '..', 'formats', 'fhir-reader.js'), 'utf8').replace(/\n {2}/g, '\n');
  for (const n of ['profileBase', 'readResources']) assert.deepEqual(namen.filter((w) => new RegExp('\\b' + w + '\\b').test(ohneKommentare(funktion(datei, n)))), [], n + ' trägt einen Namen des Standards');
  for (const n of ['_formatChipzuordnungKopie', '_formatChipVergleichKopie',
    '_formatChipPfadLesen', '_formatChipVergleich', '_formatChipsEinlesen']) {
    const roh = ohneKommentare(funktion(src, n));
    assert.deepEqual(namen.filter((w) => new RegExp('\\b' + w + '\\b').test(roh)), [], n + ' trägt einen Namen des Standards');
  }
  // Rot-Beweis: ein gepflanzter Name fällt auf.
  assert.ok(new RegExp('\\bdosageInstruction\\b').test(ohneKommentare('function x() { return r.dosageInstruction; }')));
});
