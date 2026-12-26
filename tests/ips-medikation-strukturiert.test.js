'use strict';
/* ips-medikation-strukturiert.test.js — die Medikamentenliste geht strukturiert ins IPS und kommt zurück (FHIR R4 4.0.1, IPS 1.1.0)
   ─────────────────────────────────────────────────────────────────
   Stärke (Schema 108), Darreichungsform, Wirkstoffe und Zeitraum (Schema 99) gingen bisher nicht hinaus.
   Belegt:
     • [Str·a] die Stärke der Person steht im Text des Medikaments („Name Stärke“) und im Narrative; die Anzeige eines Codes bleibt sein Begriff;
     • [Str·b] Darreichungsform und Wirkstoffe tragen eine eigene Medication (Medication-uv-ips, form und ingredient als Text), das
       MedicationStatement verweist darauf; eine Wirkstoff-Stärke steht nur im Narrative (keine Ratio aus Text);
     • [Str·c] ein Zeitraum als FHIR-Datum geht als effectivePeriod hinaus; ohne Datum steht data-absent-reason, nie der Zeitpunkt der Ausgabe (Schema 109);
     • [Str·d] Rückweg: Darreichungsform, Wirkstoffe und Zeitraum kommen zurück an den Chip;
     • [Str·e] ein Medikament ohne diese Felder geht hinaus wie bisher (kein neues Element, keine Medication);
     • [Str·Rot-Beweis] ohne die Medication-Weiche fällt [Str·b]. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-10-01T12:00:00Z';
const KERN = path.join(__dirname, '..', 'vivodepot.html');
const MED_PROFIL = 'http://hl7.org/fhir/uv/ips/StructureDefinition/Medication-uv-ips';
const klar = (w) => JSON.parse(JSON.stringify(w));

async function mit(chips, optionen) {
  const k = ladeKern(optionen);
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', chips);
  return k;
}
const bundle = (k) => klar(k.V.fhirIpsBundle(JETZT, { sensibel: true }));
const ressourcen = (b, typ) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === typ);
const verwiesen = (b, r) => b.entry.find((e) => e.fullUrl === r.medicationReference.reference).resource;

// Erfunden: Namen und Angaben stammen aus keinem echten Plan.
const GETIPPT = { text: 'Beispielol', name: 'Beispielol', strength: '5 mg', dosis: 'morgens' };
const AUS_PLAN = { text: 'Musterol 10 mg', name: 'Musterol 10 mg', doseForm: 'Tablette', ingredients: [{ substance: 'Musterwirkstoff', strength: '10 mg' }], dosis: '1-0-0' };

test('[Str·a] die Stärke steht im Text des Medikaments und im Narrative', async () => {
  const b = bundle(await mit([GETIPPT]));
  const [r] = ressourcen(b, 'MedicationStatement');
  assert.equal(r.medicationCodeableConcept.text, 'Beispielol 5 mg');
  assert.match(r.text.div, /Beispielol 5 mg · morgens/);
  assert.deepEqual(r.dosage, [{ text: 'morgens' }]);
  assert.equal(ressourcen(b, 'Medication').length, 0, 'ohne Darreichungsform und Wirkstoffe keine Medication');
});

test('[Str·b] Darreichungsform und Wirkstoffe tragen eine eigene Medication', async () => {
  const b = bundle(await mit([AUS_PLAN]));
  const [r] = ressourcen(b, 'MedicationStatement');
  assert.equal('medicationCodeableConcept' in r, false);
  const m = verwiesen(b, r);
  assert.equal(m.resourceType, 'Medication');
  assert.deepEqual(m.meta.profile, [MED_PROFIL]);
  assert.equal(m.code.text, 'Musterol 10 mg');
  assert.deepEqual(m.form, { text: 'Tablette' });
  assert.deepEqual(m.ingredient, [{ itemCodeableConcept: { text: 'Musterwirkstoff' } }], 'keine strength-Ratio aus Text');
  assert.match(m.text.div, /Musterwirkstoff 10 mg/, 'die Wirkstoff-Stärke steht im Narrative');
  const reihenfolge = b.entry.map((e) => e.resource.resourceType);
  assert.ok(reihenfolge.indexOf('Medication') < reihenfolge.indexOf('MedicationStatement'), 'die Medication steht vor ihrem Verweis');
});

test('[Str·c] Zeitraum als effectivePeriod, nur als FHIR-Datum', async () => {
  const b = bundle(await mit([{ ...GETIPPT, startDate: '2026-03-01', endDate: '2026-12' }, { text: 'Zweitol', name: 'Zweitol', startDate: 'seit März' }]));
  const [r1, r2] = ressourcen(b, 'MedicationStatement');
  assert.deepEqual(r1.effectivePeriod, { start: '2026-03-01', end: '2026-12' });
  assert.equal('effectiveDateTime' in r1, false);
  assert.equal('effectiveDateTime' in r2, false, 'kein Datum: der Zeitpunkt der Ausgabe ist kein Beginn');
  assert.deepEqual(r2._effectiveDateTime, { extension: [{ url: 'http://hl7.org/fhir/StructureDefinition/data-absent-reason', valueCode: 'unknown' }] });
  assert.equal('effectivePeriod' in r2, false);
});

test('[Str·d] Rückweg: Darreichungsform, Wirkstoffe und Zeitraum kommen zurück', async () => {
  const k = await mit([{ ...AUS_PLAN, startDate: '2026-03-01' }]);
  const zurueck = klar(k.V._fhirIpsFelder(bundle(k)).find((x) => x.feldId === 'medicationOngoing').wert);
  assert.equal(zurueck.length, 1);
  assert.equal(zurueck[0].doseForm, 'Tablette');
  assert.deepEqual(zurueck[0].ingredients, [{ substance: 'Musterwirkstoff' }]);
  assert.equal(zurueck[0].startDate, '2026-03-01');
  assert.equal(zurueck[0].dosis, '1-0-0');
  const fremd = klar(k.V._fhirIpsFelder({ resourceType: 'Bundle', entry: [{ resource: { resourceType: 'MedicationStatement',
    medicationCodeableConcept: { text: 'Mittel' }, effectivePeriod: { start: 'gestern' } } }] }).find((x) => x.feldId === 'medicationOngoing').wert);
  assert.equal('startDate' in fremd[0], false, 'kein FHIR-Datum: kein Feld');
});

test('[Str·e] ohne die Felder wie bisher', async () => {
  const b = bundle(await mit([{ text: 'Ramipril' }]));
  const [r] = ressourcen(b, 'MedicationStatement');
  assert.deepEqual(Object.keys(r).filter((x) => /^_?(medication|effective)/.test(x)), ['_effectiveDateTime', 'medicationCodeableConcept']);
  assert.equal(r.medicationCodeableConcept.text, 'Ramipril');
  assert.equal(ressourcen(b, 'Medication').length, 0);
});

test('[Str·Rot-Beweis] ohne die Medication-Weiche fehlt die Medication', async () => {
  const quelle = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(KERN);   // mit dem Schreiber formats/fhir-ips.js
  const stelle = 'if (form || parts.length) {';
  assert.equal(quelle.split(stelle).length, 2, 'die Weiche steht genau einmal im Schreiber');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-med-str-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(stelle, 'if (false) {'));
    const b = bundle(await mit([AUS_PLAN], { htmlPfad: kopie, backen: true }));
    assert.equal(ressourcen(b, 'Medication').length, 0);
    assert.ok('medicationCodeableConcept' in ressourcen(b, 'MedicationStatement')[0], '[Str·b] fiele durch');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
