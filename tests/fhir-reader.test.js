'use strict';
/* Reading FHIR (formats/fhir-reader.js, U2-ADR-146, addendum 2026-12-23): the file names no field of the depot, the kernel decides what is already
   there and what stays with an original, and nothing of a file is lost without a name. Every bundle here is invented.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');

const ROOT = path.join(__dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'formats', 'fhir-reader.js'), 'utf8');
const BUILT = mitBibliothekenLesen(path.join(ROOT, 'vivodepot.html'));
const PROFILE = 'http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips';
const bundle = (resources, more) => JSON.stringify({ resourceType: 'Bundle', type: 'document', ...more, entry: resources.map((resource) => ({ resource })) });
const plain = (value) => JSON.parse(JSON.stringify(value));
const read = (V, text) => plain(V.importFormatFuerId('fhir-ips').parse(text));

async function mutated(from, to, use) {
  assert.equal(BUILT.split(from).length, 2, 'stands exactly once in the built kernel: ' + from);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fhir-reader-'));
  try {
    const file = path.join(folder, 'kernel.html');
    fs.writeFileSync(file, BUILT.replace(from, () => to));
    await use(ladeKern({ htmlPfad: file, backen: true }).V);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}

test('[FHIR reader·Names] the file names no field and no area of the mapping', () => {
  const { V } = ladeKern();
  const names = [...new Set(V.formatZuordnung('fhir-ips').flatMap((row) => [row.feld, row.sektor]))];
  assert.ok(names.length > 5 && names.includes('medicationOngoing'), 'precondition: the mapping names fields');
  const named = (text) => names.filter((name) => text.includes("'" + name + "'"));
  assert.deepEqual(named(SOURCE), []);
  assert.deepEqual(named(SOURCE + "\nconst x = 'medicationOngoing';"), ['medicationOngoing'], 'red proof');
});

const BORN = (day) => bundle([{ resourceType: 'Patient', name: [{ family: 'Beispiel', given: ['Erika'] }], birthDate: day }]);
const born = (V, day) => read(V, BORN(day)).felder.filter((f) => f.feldId === 'birthDate').map((f) => f.wert);
test('[FHIR reader·Date] the date of birth follows the rules of its field: a full day, not in the future, not before the limit of the field', () => {
  const { V } = ladeKern();
  assert.deepEqual(['1980-02-03', ' 1980-02-03 '].map((day) => born(V, day)), [['1980-02-03'], ['1980-02-03']]);
  for (const day of ['1980', '1980-02', '1980-02-30', '1899-12-31', '2999-01-01', 'gestern', '']) assert.deepEqual(born(V, day), [], day);
});
test('[FHIR reader·Date·Red proof] without the field a year alone and a day in the future would be taken', () => mutated(
  'kernel.calendarDate(String(value).trim(), place.field, place.area)', 'kernel.calendarDate(String(value).trim())',
  (V) => { assert.deepEqual([born(V, '1980'), born(V, '2999-01-01')], [['1980'], ['2999-01-01']]); }));

const ROW = { resourceType: 'Procedure', status: 'completed', code: { text: 'Beispiel-Eingriff' }, performedDateTime: '2020-05-06' };
const reimport = async (V) => {
  await V.depotAnlegen('probe-passwort-1');
  V.akteurSelbstErklaeren('Erika');
  V.importAnwenden(V.importPlan('fhir-ips', bundle([ROW])), { alle: true });
  return read(V, bundle([ROW, ROW]));
};
test('[FHIR reader·Present rows] a row that the depot has comes no second time, and its resource still counts as read', async () => {
  const again = await reimport(ladeKern().V);
  assert.deepEqual([again.angenommen, again.listen, again.verworfene], [false, [], []]);
  const other = read(ladeKern().V, bundle([ROW, ROW]));
  assert.equal(other.listen[0].eintraege.length, 1, 'twice in the file is one row');
  assert.equal('onlyNew' in other.listen[0], false, 'the mark does not leave the kernel');
});
test('[FHIR reader·Present rows·Red proof] without the check the row comes a second time', () => mutated('_keptWithOriginal(_onlyNewRows(_formatProposalClean(run())), text)',
  '_keptWithOriginal(_formatProposalClean(run()), text)', async (V) => { assert.equal((await reimport(V)).listen[0].eintraege.length, 2); }));

const UNKNOWN = { resourceType: 'DiagnosticReport', code: { text: 'x' } };
test('[FHIR reader·Original] what has no place is kept with a known original, otherwise it is named as not read', () => {
  const { V } = ladeKern();
  const kept = read(V, bundle([UNKNOWN, UNKNOWN], { meta: { profile: [PROFILE] } }));
  assert.deepEqual([kept.verworfene, kept.amOriginal], [[], [{ name: 'DiagnosticReport', anzahl: 2 }]]);
  const lost = read(V, bundle([UNKNOWN]));
  assert.deepEqual([lost.verworfene, lost.amOriginal], [[{ name: 'DiagnosticReport', grund: 'ressource-nicht-gelesen', anzahl: 1 }], []]);
});
test('[FHIR reader·Original·Red proof] without the decision of the kernel a kept document would be reported as lost', () => mutated(
  'text) === null) return found;\n  const noPlace', 'text) !== undefined) return found;\n  const noPlace', (V) => {
    assert.equal(read(V, bundle([UNKNOWN], { meta: { profile: [PROFILE] } })).verworfene.length, 1);
  }));

const NAMED = [{ resourceType: 'AllergyIntolerance', code: { text: 'Beispiel' }, verificationStatus: { coding: [{ code: 'entered-in-error' }] } }];
test('[FHIR reader·Dosage] every dosage arrives, weekdays and medication on demand too', () => {
  const { V } = ladeKern();
  const dosage = [{ text: 'montags und donnerstags 1 Tablette' }, { text: 'bei Bedarf, höchstens 3 am Tag', patientInstruction: 'mit Wasser' }];
  const found = read(V, bundle([{ resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Beispielol' }, dosage }, ...NAMED]));
  assert.deepEqual(found.felder[0].wert, [{ text: 'Beispielol', dosis: 'montags und donnerstags 1 Tablette · bei Bedarf, höchstens 3 am Tag', instruction: 'mit Wasser' }]);
  assert.deepEqual(found.verworfeneFelder.map((x) => [x.name, x.grund]), [['Beispiel', 'als-irrtum-erfasst']]);
});
test('[FHIR reader·Dosage·Red proof] reading the first dosage only loses the second', () => mutated('const dosages = objects(r && r.dosage);',
  'const dosages = objects(r && r.dosage).slice(0, 1);', (V) => {
    const found = read(V, bundle([{ resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'A' }, dosage: [{ text: 'a' }, { text: 'b' }] }]));
    assert.equal(found.felder[0].wert[0].dosis, 'a');
  }));

test('[FHIR reader·Resources] a deep file is read, and a name like __proto__ stays a plain key', () => {
  const { V } = ladeKern();
  const reader = V.FORMAT_LESER['fhir-ressourcen@1'].lies;
  const deep = reader('{"entry":[{"resource":{"resourceType":"Basic","a":' + '{"a":'.repeat(3000) + '1' + '}'.repeat(3000) + '}}]}');
  assert.equal(deep.ressourcen[0].resourceType, 'Basic');
  const [resource] = reader('{"entry":[{"resource":{"resourceType":"Basic","r":{"reference":"#a"},"contained":[{"id":"a","__proto__":{"seen":1}}]}}]}').ressourcen;
  const target = resource.r['#ziel'];
  assert.ok(Object.prototype.hasOwnProperty.call(target, '__proto__'));
  assert.equal(target.seen, undefined, 'the prototype is untouched');
});

test('[FHIR reader·Entry] one medication for the PDF is the same line as after an import, and a broken resource gives nothing', () => {
  const { V } = ladeKern();
  const resource = { resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Beispielol' }, dosage: [{ text: '1-0-1' }] };
  const entry = V._formatFunction('document.entry');
  assert.deepEqual(plain(entry(resource, 'fhir-ips')), read(V, bundle([resource])).felder[0].wert[0]);
  assert.equal(entry(null, 'fhir-ips'), null);
});

/* "No known ..." (finding FHIR-IMPORT-KEINE-BEKANNT-ALS-EINTRAG): the codes are those of IPS 2.0 (SNOMED CT) and of IPS 1.1.0. */
const NONE_FIELDS = ['allergiesMedicationFoodOther', 'medicationOngoing', 'chronicConditionsDiagnoses', 'operationsProcedures', 'implantsProsthesesPacemakers'];
const OLD_CODES = 'http://hl7.org/fhir/uv/ips/CodeSystem/absent-unknown-uv-ips';
const NO_ALLERGY = { resourceType: 'AllergyIntolerance', code: { coding: [{ system: 'http://snomed.info/sct', code: '716186003', display: 'No known allergy (situation)' }] } };
const oldCode = (resourceType, element, code) => ({ resourceType, [element]: { coding: [{ system: OLD_CODES, code, display: code }] } });
async function open() {
  const { V } = ladeKern();
  await V.depotAnlegen('probe-passwort-1');
  V.akteurSelbstErklaeren('Erika');
  return V;
}
const rowsOf = (plan) => plain(plan.zeilen.concat(plan.listen)).map((z) => [z.feldId, z.none === true, z.status]);
const stated = (V) => NONE_FIELDS.filter((field) => V.ausdruecklichKeineGesetzt('health', field));
const refused = (plan) => plain(plan.verworfeneFelder).map((v) => v.name);
function notStated(V) { return NONE_FIELDS.filter((field) => !stated(V).includes(field)); }
test('[FHIR reader·None] what our own output says of all five fields comes back as the same statement, and no entry arises', async () => {
  const from = await open();
  for (const field of NONE_FIELDS) from.ausdruecklichKeineSetzen('health', field, true);
  const file = JSON.stringify(from.fhirIpsBundle(undefined, { sensibel: true }));
  const V = await open(), plan = V.importPlan('fhir-ips', file), before = plain(V.getData().sektoren.health || {});
  assert.deepEqual(rowsOf(plan).filter((z) => NONE_FIELDS.includes(z[0])).sort(), NONE_FIELDS.map((field) => [field, true, 'neu']).sort());
  assert.ok(plan.zeilen.filter((z) => z.none).every((z) => z.neuText && z.label), 'the preview has words for each of them');
  assert.ok(!plain(V.importFormatFuerId('fhir-ips').parse(file)).verworfene.some((v) => /Device/.test(v.name)), 'the device and its use count as read');
  assert.deepEqual(stated(V), [], 'before the person takes it over nothing is set');
  V.importAnwenden(plan, {});
  assert.deepEqual(notStated(V), []);
  for (const field of NONE_FIELDS) assert.deepEqual(plain(V.getData().sektoren.health || {})[field], before[field], field);
  assert.ok(rowsOf(V.importPlan('fhir-ips', file)).filter((z) => z[1]).every((z) => z[2] === 'gleich'), 'a second time it is already there');
});
test('[FHIR reader·None] the codes of IPS 1.1.0 say the same, and "no information" is neither an entry nor "none"', async () => {
  const V = await open();
  const known = [oldCode('AllergyIntolerance', 'code', 'no-known-allergies'), { ...oldCode('MedicationStatement', 'medicationCodeableConcept', 'no-known-medications'), status: 'unknown' },
    oldCode('Condition', 'code', 'no-known-problems'), oldCode('Procedure', 'code', 'no-known-procedures'), oldCode('Device', 'type', 'no-known-devices')];
  assert.deepEqual(rowsOf(V.importPlan('fhir-ips', bundle(known))), NONE_FIELDS.map((field) => [field, true, 'neu']));
  const info = [oldCode('AllergyIntolerance', 'code', 'no-allergy-info'), oldCode('MedicationStatement', 'medicationCodeableConcept', 'no-medication-info'),
    oldCode('Condition', 'code', 'no-problem-info'), oldCode('Procedure', 'code', 'no-procedure-info'), oldCode('Immunization', 'vaccineCode', 'no-immunization-info')];
  const plan = V.importPlan('fhir-ips', bundle(info));
  assert.deepEqual([rowsOf(plan), refused(plan).length], [[], 5], 'each of them is named');
  // A part of the statement ("no known food allergy") is not the whole: it stays the text of the source.
  const part = V.importPlan('fhir-ips', bundle([oldCode('AllergyIntolerance', 'code', 'no-known-food-allergies')]));
  assert.deepEqual(rowsOf(part), [['allergiesMedicationFoodOther', false, 'neu']]);
});
test('[FHIR reader·None] an entry counts more than the statement: in the file, in the depot, and made since the preview', async () => {
  const PEANUT = { resourceType: 'AllergyIntolerance', code: { text: 'Beispiel-Allergie' } }, UNREADABLE = { resourceType: 'AllergyIntolerance', code: {} };
  const V = await open();
  const both = V.importPlan('fhir-ips', bundle([NO_ALLERGY, PEANUT]));
  assert.deepEqual([rowsOf(both), plain(both.zeilen[0].neuWert).map((e) => e.text), refused(both).length], [[['allergiesMedicationFoodOther', false, 'neu']], ['Beispiel-Allergie'], 1]);
  assert.deepEqual(rowsOf(V.importPlan('fhir-ips', bundle([NO_ALLERGY, UNREADABLE]))), [], 'an allergy without a readable name is one too');
  const refuted = { ...NO_ALLERGY,
    verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-verification', code: 'refuted' }] } };
  const revoked = V.importPlan('fhir-ips', bundle([refuted]));
  assert.deepEqual([rowsOf(revoked), refused(revoked)], [[], ['No known allergy (situation)']], 'a refuted statement says nothing');
  const early = V.importPlan('fhir-ips', bundle([NO_ALLERGY]));
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Eigene Angabe' }]);
  V.importAnwenden(early, { alleKonflikte: true });
  const late = V.importPlan('fhir-ips', bundle([NO_ALLERGY]));
  V.importAnwenden(late, { alleKonflikte: true });
  assert.deepEqual([stated(V), rowsOf(late), refused(late).length], [[], [], 1]);
  assert.deepEqual(plain(V.getData().sektoren.health.allergiesMedicationFoodOther).map((e) => e.text), ['Eigene Angabe']);
});
test('[FHIR reader·None] the device that wrote the document is no contradiction, a device in use is one', async () => {
  const V = await open(), none = { ...oldCode('Device', 'type', 'no-known-devices'), id: 'a' };
  const use = (id) => ({ resourceType: 'DeviceUseStatement', status: 'active', device: { reference: 'Device/' + id } });
  const software = { resourceType: 'Device', id: 'b', type: { text: 'Beispiel-Software' } };
  const field = 'implantsProsthesesPacemakers';
  assert.deepEqual(rowsOf(V.importPlan('fhir-ips', bundle([none, use('a'), software]))), [[field, true, 'neu']]);
  assert.deepEqual(rowsOf(V.importPlan('fhir-ips', bundle([none, use('a'), software, use('b')]))).filter((z) => z[1]), [], 'the device in use counts, not the statement');
});
test('[FHIR reader·None·Red proof] without the step the statement becomes an allergy', () => mutated('for (const row of list(context.reading.none)) {', 'for (const row of []) {', (V) => {
  assert.deepEqual(read(V, bundle([NO_ALLERGY])).felder[0].wert.map((e) => e.text), ['No known allergy (situation)']);
}));

/* A build of the product privat-de with one format module changed. */
function build(name, change) {
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const VP = require('../tools/lib/vier-produkte.js');
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'fhir-reader-build-'));
  try {
    const files = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).slice();
    const at = files.findIndex((file) => path.basename(file) === name);
    assert.ok(at >= 0, 'precondition: the recipe has the module');
    const module = JSON.parse(fs.readFileSync(files[at], 'utf8'));
    change(module);
    files[at] = path.join(target, name);
    fs.writeFileSync(files[at], JSON.stringify(module));
    konfektionieren({ ziel: target, slug: 'probe', modulauswahl: [], mitTestflaeche: true, unsignierteModulDateien: files,
      vorDepotKonfigurationInhaltFn: (list) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(list) + ';\n' });
    return 'built';
  } finally { fs.rmSync(target, { recursive: true, force: true }); }
}
test('[FHIR reader·Build] a recipe whose modules lack what the reader asks for is not built, instead of losing the import without a word', () => {
  const ips = 'fhir-ips-format-modul.json', settings = 'zuordnung-format-angaben-modul.json', isik = 'isik-format-modul.json';
  assert.equal(build(ips, () => {}), 'built', 'red proof: the recipe as it is builds');
  // The module as release v1110 carried it: the name of the reader without statements.
  assert.throws(() => build(ips, (m) => { m.import.parse = { wandler: 'fhir-ips.parse@1' }; }), /lack statements that their reader needs, not built: fhir-ips: format, fhir-ips: mapping/);
  assert.throws(() => build(isik, (m) => { m.import.parse = { wandler: 'isik.parse@1' }; }), /not built: isik: profile, isik: summaryFormat/);
  assert.throws(() => build(isik, (m) => { m.import.parse.mit.summaryFormat = 'no-such-format'; }), /isik: summaryFormat no-such-format/);
  for (const key of ['person', 'entries', 'gender', 'medication']) {
    assert.throws(() => build(settings, (m) => { delete m.zeilen['fhir-ips'].reading[key]; }), new RegExp('fhir-ips: reading\\.' + key), key);
  }
  // A reading that the reader does not know would leave out the value of the person without a word.
  const reader = fs.readFileSync(path.join(__dirname, '..', 'formats', 'fhir-reader.js'), 'utf8');
  const used = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'format-module', settings), 'utf8')).zeilen['fhir-ips'].reading.person.map((p) => p.as);
  assert.deepEqual([...new Set(used)].filter((as) => !new RegExp('^    ' + as + ': \\(', 'm').test(reader)), [], 'precondition: the reader has every reading in use');
  assert.throws(() => build(settings, (m) => { m.zeilen['fhir-ips'].reading.person[0].as = 'txt'; }), /fhir-ips: reading\.person Patient\.[\w.]+ as txt/);
  assert.throws(() => build(settings, (m) => { delete m.zeilen['fhir-ips'].reading.person[0].as; }), /fhir-ips: reading\.person Patient\.[\w.]+ as undefined/);
  assert.throws(() => build('zuordnung-fhir-ips-modul.json', (m) => { m.zeilen = m.zeilen.filter((r) => r.ziel !== 'Condition.code'); }), /fhir-ips: mapping Condition\.code/);
});

module.exports = { PROBEN: [
  { fuer: '[FHIR reader·None] what our own output says of all five fields comes back as the same statement, and no entry arises', diskriminante: notStated },
] };
