'use strict';
/* Probe IPS-SECTION-TEXT-NUR-UEBERSCHRIFT (Befund MITTEL, 11.11.2026).
   Im IPS-Bündel trägt `Composition.section.text` heute nur die Überschrift des Abschnitts. Die Einträge stehen allein in
   den Narrativen der Ressourcen. Eine Anzeige, die ein FHIR-Dokument nach „Document Presentation“ (FHIR R4, Composition,
   Abschnitt Document Presentation) aus den Abschnittstexten aufbaut, zeigt dann eine Überschrift ohne Medikamente.
   Der HL7-Validator meldet das nicht. Darum diese Probe.

   Verlangt wird: Der Text eines gefüllten Abschnitts nennt jeden Eintrag in Kurzform, also mit dem Namen, den die
   Narrative der Ressource trägt. Für die Medikation gilt seit dem Befund L1 (Bau 10.11.2026, ersetzt die Regel vom 09.11.):
   Die Dosis jeder Herkunft steht wie in der Narrative einmal im Abschnittstext und an ihrem Element `MedicationStatement.dosage`. Ein leerer Abschnitt behält seinen
   Leer-Satz. Geprüft wird der geparste Abschnittstext (XHTML ohne Tags), kein Wort im Volltext des Bündels. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const JETZT = new Date('2026-11-11T10:00:00Z');
const DOSIS = '1-0-1 nach dem Essen';

async function depotMitEintraegen() {
  const { V } = ladeKern();
  await V.depotAnlegen('ips-section-text-pw');
  V.akteurSelbstErklaeren('B');
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Ibuprofen 400', dosis: DOSIS }, { text: 'Ramipril 5' }]);
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Penicillin' }]);
  V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'Asthma' }]);
  return V;
}

const klartext = (div) => String(div || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

// Je gefülltem Abschnitt: die Namen der Einträge (aus ihrer eigenen Narrative), die der Abschnittstext nicht nennt.
function fehlendeEintraege(bundle) {
  const nachUrl = new Map(bundle.entry.map((e) => [e.fullUrl, e.resource]));
  const comp = bundle.entry.find((e) => e.resource.resourceType === 'Composition').resource;
  const fehlt = [];
  for (const s of comp.section || []) {
    if (!s.entry || !s.entry.length) continue;
    const text = klartext(s.text && s.text.div);
    for (const r of s.entry) {
      const res = nachUrl.get(r.reference);
      const name = klartext(res && res.text && res.text.div);
      if (name && !text.includes(name)) fehlt.push(s.title + ': ' + name);
    }
  }
  return fehlt;
}

function abschnitt(bundle, titel) {
  return bundle.entry.find((e) => e.resource.resourceType === 'Composition').resource.section.find((s) => s.title === titel);
}

test('[IPS-Sektion·Einträge] der Text jedes gefüllten Abschnitts nennt seine Einträge in Kurzform', async () => {
  const V = await depotMitEintraegen();
  const b = V.fhirIpsBundle(JETZT, { sensibel: true });
  assert.ok(abschnitt(b, 'Medication List').entry.length === 2, 'Vorbedingung: zwei Medikamente im Abschnitt');
  assert.deepEqual(fehlendeEintraege(b), []);
});

test('[IPS-Sektion·Dosis] der Medikationsabschnitt nennt die Dosis einmal, wie die Narrative; sie steht weiter in dosage', async () => {
  const V = await depotMitEintraegen();
  const b = V.fhirIpsBundle(JETZT, { sensibel: true });
  const med = abschnitt(b, 'Medication List');
  assert.equal(klartext(med.text.div).split(DOSIS).length - 1, 1, 'die Dosis genau einmal im Abschnittstext');
  const ms = b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'MedicationStatement');
  assert.ok(ms.some((r) => r.dosage && r.dosage[0].text === DOSIS), 'die Dosis steht weiter in MedicationStatement.dosage');
  assert.ok(ms.every((r) => !String(r.medicationCodeableConcept.text).includes(DOSIS)), 'der Name trägt keine Dosis');
});
test('[IPS-Sektion·Leer] ein leerer Abschnitt behält seinen Leer-Satz', async () => {
  const V = await depotMitEintraegen();
  const b = V.fhirIpsBundle(JETZT, { sensibel: true });
  const geraete = abschnitt(b, 'Medical Devices');
  assert.ok(geraete.emptyReason, 'Vorbedingung: Geräte sind leer');
  assert.equal(klartext(geraete.text.div), geraete.emptyReason.text);
});

test('[IPS-Sektion·Rot-Beweis] die Prüfung fällt auf einen Abschnitt nur mit Überschrift und lässt die Kurzform durch', () => {
  const div = (t) => ({ status: 'generated', div: '<div xmlns="http://www.w3.org/1999/xhtml">' + t + '</div>' });
  const bau = (abschnittText) => ({ entry: [
    { fullUrl: 'urn:uuid:c', resource: { resourceType: 'Composition', section: [{ title: 'Medication List', text: div(abschnittText), entry: [{ reference: 'urn:uuid:m' }] }] } },
    { fullUrl: 'urn:uuid:m', resource: { resourceType: 'MedicationStatement', text: div('Ibuprofen 400') } },
  ] });
  assert.deepEqual(fehlendeEintraege(bau('Medication List')), ['Medication List: Ibuprofen 400']);
  assert.deepEqual(fehlendeEintraege(bau('Medication List<ul><li>Ibuprofen 400</li></ul>')), []);
});
