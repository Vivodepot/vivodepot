'use strict';
/* Prüfmodul „Studio-Ausgaben“ (07.12.2026; Paar mit FHIR-Prüfer Schritt 5): die Kernregeln aus hl7.fhir.r4.core
   für Questionnaire, QuestionnaireResponse, CodeSystem und Bundle collection, gebaut von tools/ig-regelauszug-bauen.js mit
   `--ohne-profil`. Gehalten wird: das Modul trägt nur r4.core unter CC0-1.0, je Art einen Eintrag ohne Profil und die Regeln des
   Snapshots; das Rezept jedes Produkts schaltet es ein; der Prüfer des Kerns findet damit Abweichungen in den echten Ausgaben des
   Studios und keine, wo die Ausgabe der Kerndefinition folgt.
   Bis die allgemeine Kern-Regel „Eintrag ohne Profil nach Wurzeltyp“ steht (nach 3a und 11), erklärt die Probe die Kern-URL
   als Profil; danach prüft sie die Ausgaben ohne Profil.
   Rot-Beweis: ein Questionnaire ohne status hat die Abweichung Questionnaire.status min. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern } = require('./load-kern.js');
const { ladeGenerator } = require('./load-generator.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');

const REPO = path.join(__dirname, '..');
const DATEI = path.join(REPO, 'tools', 'pruefmodul-studio-ausgaben.json');
const MODUL = JSON.parse(fs.readFileSync(DATEI, 'utf8'));
const U = 'http://hl7.org/fhir/StructureDefinition/';
const ARTEN = ['Questionnaire', 'QuestionnaireResponse', 'CodeSystem', 'Bundle'];

test('[Prüfmodul·Studio-Ausgaben] Kopf, Quelle und Lizenz: nur hl7.fhir.r4.core#4.0.1 unter CC0-1.0', () => {
  assert.equal(MODUL.modulTyp, 'pruefmodul');
  assert.equal(MODUL.kennung, 'fhir-studio-ausgaben');
  assert.equal(MODUL.art, 'fhir-struktur@1');
  assert.deepEqual(MODUL.pakete.map((p) => [p.paket, p.lizenz]), [['hl7.fhir.r4.core#4.0.1', 'CC0-1.0']]);
  assert.match(MODUL.pakete[0].sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(MODUL.dokumente.map((d) => [d.wurzeltyp, d.type || null, d.ohneProfil, d.bundle]),
    ARTEN.map((a) => [a, a === 'Bundle' ? 'collection' : null, true, U + a]));
  for (const a of ARTEN) assert.ok(MODUL.profile[U + a + '|hl7.fhir.r4.core#4.0.1'].r.length > 10, a);
});

test('[Prüfmodul·Studio-Ausgaben] jedes Produkt schaltet das Modul ein', () => {
  for (const p of PRODUKTE) assert.ok(modulDateienFuer(p).includes(DATEI), p.slug);
});

function pruefe(r) {
  const { V } = ladeKern();
  const text = JSON.stringify(Object.assign({}, r, { meta: { profile: [U + r.resourceType] } }));
  return JSON.parse(JSON.stringify(V._igStrukturPruefen(text, MODUL, [MODUL])));
}
const abw = (b) => b.fehler.map((f) => f.pfad + ' ' + f.regel).sort();

test('[Prüfmodul·Studio-Ausgaben] die echten Ausgaben des Studios folgen der Kerndefinition', () => {
  const { sandbox } = ladeGenerator();
  const lauf = (s) => JSON.parse(JSON.stringify(vm.runInContext(s, sandbox)));
  const q = lauf("vorlageQuestionnaire({ anbieter: { anbieterName: 'Beispiel' }, felder: [{ kennung: 'a', label: 'A', typ: 'text', pflicht: true }] }, null, false)");
  const cs = lauf("modulCodeSystem({ modulTyp: 'institutionsArt', moduleVersion: 1, sprache: 'de', arten: { bank: 'Bank' } })");
  const qr = lauf("antwortQuestionnaireResponse({ felder: [{ kennung: 'a' }] }, { vollstaendig: true, vorgang: 'v1', felder: [{ label: 'A', wert: 'x' }], fehlend: [] })");
  const bundle = lauf('_questionnaireDatei([' + JSON.stringify(q) + ',' + JSON.stringify(q) + '])');
  for (const r of [q, cs, qr, bundle]) {
    const b = pruefe(r);
    assert.equal(b.aussage, true, r.resourceType);
    assert.equal(b.ig, 'hl7.fhir.r4.core');
    assert.deepEqual(abw(b), [], r.resourceType);
  }
});

test('[Prüfmodul·Studio-Ausgaben·Rot-Beweis] fehlende Pflichtangaben fallen auf', () => {
  assert.deepEqual(abw(pruefe({ resourceType: 'Questionnaire' })), ['Questionnaire.status min']);
  assert.deepEqual(abw(pruefe({ resourceType: 'CodeSystem' })), ['CodeSystem.content min', 'CodeSystem.status min']);
  assert.deepEqual(abw(pruefe({ resourceType: 'QuestionnaireResponse' })), ['QuestionnaireResponse.status min']);
  assert.deepEqual(abw(pruefe({ resourceType: 'Bundle' })), ['Bundle.type min']);
});
