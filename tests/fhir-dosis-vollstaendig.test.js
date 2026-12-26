'use strict';
/* Probe — der Import aus FHIR (Patientenkurzakte und Format-Module) und die Dokument-Ansicht lassen nichts weg, was die Einnahme bestimmt.
   Alle Angaben sind erfunden.
     • Häufigkeit, Wochentag, Tageszeit, „bei Bedarf“, Menge, Höchstmenge und Anwendung stehen in der Dosis, auch ohne Text der Quelle und
       auch neben ihm. Was der Text schon nennt, steht nicht doppelt.
     • Jedes Element einer Dosierung (FHIR R4), einzeln gesetzt, steht im Ergebnis; Unbekanntes wörtlich.
     • Jede weitere Dosierung steht da, und zwei Verordnungen desselben Mittels bleiben zwei Einträge.
   Rot-Beweis: am Kern vor der Berichtigung ist jede Probe dieser Datei rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const TEXTE = {
  dosisBedarf: 'nach Bedarf', dosisHaeufigkeit: '{n} mal pro {einheit}', dosisHaeufigkeitMehrere: '{n} mal in {m} {einheit}', dosisHoechstens: 'maximal {menge}',
  dosisDauer: 'über {menge}', dosisZeitEinzahl: 'd=Tag|wk=Woche|min=Minute', dosisZeitMehrzahl: 'd=Tagen|wk=Wochen',
  dosisZeitDauerMehrzahl: 'd=Tage|wk=Wochen|min=Minuten', dosisWann: 'MORN=früh|AC=vor dem Essen',
};
// Eigene Wörter in den Tabellen: die Probe hängt nicht an einer Fassung des Textsatz-Moduls.
async function kern(texte) {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  for (const satz of Object.values(V._TEXTSATZ_MODUL_REGISTRY.de)) for (const [k, t] of Object.entries(TEXTE)) satz['strings:' + k + '.text'] = texte === false ? '' : t;
  return V;
}
const med = (dosage) => ({ resourceType: 'MedicationStatement', status: 'active', medicationCodeableConcept: { text: 'Mittel A' }, dosage });
const chip = (V, dosage) => V._formatFunction('document.entry')(med(dosage), 'fhir-ips');
// Die Zeile der Dokument-Ansicht zu einer Verordnung.
const ansicht = (V, r) => V._calledFormat('document', 'read')(JSON.stringify({ resourceType: 'Bundle', type: 'document', entry: [
  { resource: { resourceType: 'Composition', section: [{ title: 'Medikamente', entry: [{ reference: 'MedicationRequest/a' }] }] } },
  { resource: { resourceType: 'MedicationRequest', id: 'a', medicationCodeableConcept: { text: 'Mittel A' }, ...r } }] })).sections[0].rows[0].read;

test('[FHIR·Dosis] Menge, Häufigkeit, Tag, Tageszeit und Bedarf stehen in Worten da, ohne und neben dem Text', async () => {
  const V = await kern();
  const dosis = (d) => chip(V, [d]).dosis;
  const woche = { repeat: { frequency: 1, period: 1, periodUnit: 'wk', dayOfWeek: ['wed'] } };
  assert.equal(dosis({ timing: woche, doseAndRate: [{ doseQuantity: { value: 10, unit: 'mg' } }] }), '10 mg, 1 mal pro Woche, Mittwoch');
  assert.equal(dosis({ text: '1 Tablette', timing: woche }), '1 Tablette (1 mal pro Woche, Mittwoch)');
  assert.equal(dosis({ text: '1 Tablette täglich', timing: woche }), '1 Tablette täglich (1 mal pro Woche, Mittwoch)', 'ein Widerspruch steht mit beiden Seiten da');
  assert.equal(dosis({ text: '1 Tablette am Mittwoch, 1 mal pro Woche.', timing: woche }), '1 Tablette am Mittwoch, 1 mal pro Woche.', 'nichts doppelt');
  assert.equal(dosis({ text: '110 mg', doseAndRate: [{ doseQuantity: { value: 10, unit: 'mg' } }] }), '110 mg (10 mg)', 'eine Zahl im Text ist keine andere Zahl');
  assert.equal(dosis({ text: '1 Hub', asNeededBoolean: true, maxDosePerPeriod: { numerator: { value: 3, unit: 'Hübe' }, denominator: { value: 1, code: 'd' } } }), '1 Hub (nach Bedarf, maximal 3 Hübe / Tag)');
  assert.equal(dosis({ text: '1 Hub', asNeededBoolean: false }), '1 Hub');
  assert.equal(dosis({ asNeededCodeableConcept: { text: 'Kopfschmerz' }, timing: { repeat: { frequency: 1, frequencyMax: 2, period: 3, periodUnit: 'd', when: ['MORN', 'AC'], offset: 30, boundsDuration: { value: 10, unit: 'days', code: 'd' } } } }),
    '1–2 mal in 3 Tagen, 30 Minuten früh, 30 Minuten vor dem Essen, über 10 Tage, nach Bedarf: Kopfschmerz');
  assert.equal(dosis({ timing: { repeat: { boundsDuration: { value: 1, code: 'wk' }, duration: 30, durationUnit: 'min' } } }), 'über 1 Woche, duration=30, durationUnit=min', 'Dauer der Behandlung und Dauer einer Gabe');
  assert.equal(dosis({ timing: { repeat: { frequencyMax: 3, period: 1, periodUnit: 'd' } } }), 'maximal 3 mal pro Tag', 'eine Höchstzahl ist keine feste Zahl');
  assert.equal(dosis({ timing: { repeat: { frequency: 1, periodMax: 5, periodUnit: 'd' } } }), 'frequency=1, periodMax=5, periodUnit=d', 'ein Höchstabstand ist kein fester Abstand');
  assert.equal(dosis({ timing: { repeat: { timeOfDay: ['08:00:00', '20:30:00'] } } }), '08:00, 20:30');
});

test('[FHIR·Alle Dosierungen] jede Dosierung steht da, im Eintrag, in der lesbaren Ausgabe und in der Dokument-Ansicht', async () => {
  const V = await kern();
  const zwei = [{ text: 'morgens 1' }, { asNeededBoolean: true, doseAndRate: [{ doseQuantity: { value: 2, unit: 'Stück' } }] }];
  const c = chip(V, zwei);
  assert.equal(c.dosis, 'morgens 1 · 2 Stück, nach Bedarf');
  assert.ok(V.feldWertText(V.feldDefFuer('health', 'medicationOngoing'), [c], {}).includes(c.dosis));
  const zeile = ansicht(V, { status: 'active', dosageInstruction: zwei.concat({ text: 'abends 1', patientInstruction: 'mit Wasser' }) });
  assert.equal(zeile.dosage, 'morgens 1 · 2 Stück, nach Bedarf · abends 1 (mit Wasser)');
  assert.match(ansicht(V, { doNotPerform: true }).dosage, /doNotPerform=true/);
});

test('[FHIR·Elemente] jedes Element einer Dosierung, einzeln gesetzt, steht im Ergebnis, mit und ohne Wörter im Textsatz', async () => {
  const w = 'Zeichen Q', cc = { text: w }, q = { value: 7, unit: w }, spanne = { low: { value: 7, unit: w }, high: { value: 8, unit: w } };
  const verhaeltnis = { numerator: q, denominator: { value: 1, unit: 'Zeit' } };
  const rep = (x) => ({ timing: { repeat: x } });
  const faelle = [
    [{ text: w }, w], [{ additionalInstruction: [cc] }, w], [{ additionalInstruction: [{ text: 'a' }, cc] }, w], [{ additionalInstruction: [{ coding: [{ code: w }] }] }, w],
    [{ timing: { event: ['2026-12-24'] } }, '24.12.2026'], [{ timing: { code: cc } }, w], [{ timing: { code: { coding: [{ code: 'BID' }] } } }, 'BID'],
    [rep({ boundsDuration: q }), '7 ' + w], [rep({ boundsRange: spanne }), '7–8 ' + w], [rep({ boundsPeriod: { start: '2026-12-01', end: '2026-12-10' } }), '01.12.2026 – 10.12.2026'],
    [rep({ count: 7 }), 'count=7'], [rep({ countMax: 7 }), 'countMax=7'], [rep({ duration: 7 }), 'duration=7'], [rep({ durationMax: 7 }), 'durationMax=7'], [rep({ durationUnit: 'h' }), 'durationUnit=h'],
    [rep({ frequency: 7 }), 'frequency=7'], [rep({ frequencyMax: 7 }), 'frequencyMax=7'], [rep({ period: 7 }), 'period=7'], [rep({ periodMax: 7 }), 'periodMax=7'], [rep({ periodUnit: 'wk' }), 'periodUnit=wk'],
    [rep({ frequency: 7, period: 5, periodMax: 6, periodUnit: 'd' }), '5–6'], [rep({ frequency: 2, period: 1, periodUnit: 'mo' }), 'mo'],
    [rep({ dayOfWeek: ['sun'] }), 'Sonntag'], [rep({ dayOfWeek: ['x'] }), 'dayOfWeek=x'], [rep({ timeOfDay: ['07:15:00'] }), '07:15'],
    [rep({ when: ['NIGHT'] }), 'NIGHT'], [rep({ offset: 7 }), 'offset=7'], [rep({ when: ['AC'], offset: 7 }), '7 '], [rep({ neu: w }), w], [{ timing: { neu: w } }, w],
    [{ asNeededCodeableConcept: cc }, w], [{ asNeededBoolean: true }, 'nach Bedarf|asNeeded'], [{ site: cc }, w], [{ route: cc }, w], [{ method: cc }, w],
    [{ doseAndRate: [{ type: cc }] }, w], [{ doseAndRate: [{ doseRange: spanne }] }, '7–8 ' + w], [{ doseAndRate: [{ doseQuantity: q }] }, '7 ' + w], [{ doseAndRate: [{ rateRatio: verhaeltnis }] }, '7 ' + w + ' / Zeit'],
    [{ doseAndRate: [{ rateRange: spanne }] }, '7–8'], [{ doseAndRate: [{ rateQuantity: q }] }, '7 ' + w], [{ doseAndRate: [{ doseQuantity: { value: 1, unit: 'a' } }, { doseQuantity: q }] }, '7 ' + w],
    [{ doseAndRate: [{ doseQuantity: { unit: w } }] }, w], [{ doseAndRate: [{ doseQuantity: { value: 7, comparator: '<', unit: w } }] }, '< 7'], [{ doseAndRate: [{ neu: w }] }, w],
    [{ maxDosePerPeriod: verhaeltnis }, '7 ' + w], [{ maxDosePerAdministration: q }, '7 ' + w], [{ maxDosePerLifetime: q }, '7 ' + w],
    [{ extension: [{ url: 'https://beispiel.example/hinweis', valueString: w }] }, 'hinweis'], [{ modifierExtension: [{ url: 'https://beispiel.example/x', valueString: w }] }, w], [{ neu: { tief: [w] } }, w],
  ];
  for (const mit of [true, false]) {
    const V = await kern(mit);
    for (const [d, soll] of faelle) {
      const alles = JSON.stringify(chip(V, [d]));
      assert.ok(soll.split('|').some((t) => alles.includes(t)), JSON.stringify(d) + ' fällt weg: ' + alles);
    }
    assert.match(JSON.stringify(chip(V, [{ patientInstruction: w }])), /Zeichen Q/);
  }
});

test('[FHIR·Format-Modul] die Lesart der Module liefert die ganze Dosierung, zwei Verordnungen desselben Mittels bleiben zwei Einträge', async () => {
  const V = await kern();
  const v = (id, dosageInstruction) => ({ resource: { resourceType: 'MedicationRequest', id, status: 'active', medicationCodeableConcept: { text: 'Mittel A' }, dosageInstruction } });
  const lies = (entry) => V.FORMAT_LESER['fhir-ressourcen@1'].lies(JSON.stringify({ resourceType: 'Bundle', type: 'searchset', entry }));
  const o = lies([v('a', [{ text: '1 Tablette', timing: { repeat: { frequency: 1, period: 1, periodUnit: 'wk' } } }, { text: 'abends 2' }]), v('b', [{ text: '2 Tabletten' }]), v('c'), v('d', [{ text: '2 Tabletten' }])]);
  assert.equal(o.ressourcen[0].dosageInstruction[0].text, '1 Tablette (1 mal pro Woche) · abends 2');
  const zuordnung = { feld: 'medicationOngoing', ziel: 'ressourcen', chips: { wenn: [{ pfad: 'medicationCodeableConcept', istObjekt: true }],
    angaben: { text: [['medicationCodeableConcept', 'text']], dosis: [['dosageInstruction', 'text']] } } };
  assert.deepEqual(Array.from(V._formatChipsEinlesen('health', zuordnung, o).chips, (c) => c.dosis), ['1 Tablette (1 mal pro Woche) · abends 2', '2 Tabletten']);
  const umgekehrt = lies([v('c'), v('b', [{ text: '2 Tabletten' }])]);
  assert.deepEqual(Array.from(V._formatChipsEinlesen('health', zuordnung, umgekehrt).chips, (c) => c.dosis), ['2 Tabletten'], 'die Dosis kommt zum Eintrag ohne Dosis dazu');
});

test('[FHIR·Sprache] die Dosis steht in der Sprache des Depots; kennt kein Satz den Text, steht die Angabe wörtlich da, nie die Kennung', async () => {
  const V = await kern();
  const d = [{ asNeededBoolean: true, timing: { repeat: { frequency: 2, period: 1, periodUnit: 'd', when: ['MORN'] } } }];
  V._TEXTSATZ_MODUL_REGISTRY.fr = { '': { 'strings:dosisBedarf.text': 'si besoin', 'strings:dosisHaeufigkeit.text': '{n} fois par {einheit}', 'strings:dosisZeitEinzahl.text': 'd=jour', 'strings:dosisWann.text': 'MORN=le matin' } };
  V.getData().textsprache = 'fr';
  assert.equal(V.textsatzSpracheAktiv(), 'fr');
  assert.equal(chip(V, d).dosis, '2 fois par jour, le matin, si besoin');
  V._TEXTSATZ_MODUL_REGISTRY.xx = { '': {} };
  V.getData().textsprache = 'xx';
  const ohne = JSON.stringify(chip(V, d));
  assert.doesNotMatch(ohne, /strings:/, 'keine Kennung in der Dosis: ' + ohne);
  assert.match(ohne, /2/);
});
