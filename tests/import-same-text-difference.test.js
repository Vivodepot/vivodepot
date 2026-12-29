'use strict';
/* The preview of an import shows a question whose two sides read the same: another person of the same name. Where the difference can be said in words, it
   stands behind the text of its side; otherwise the text stands on both sides, with an addition on the side of the file. Another code behind the same
   text is no question (codes-united-without-question.test.js). No code and no identifier appears on the screen (decision of 07.10.2026), and nothing is chosen beforehand. All details are invented.
   Which closing quotation mark stands there is the matter of the language module (kernel-details-from-modules.test.js); both are accepted here. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');
const { ohneZufallsKennungen } = require('./ohne-zufallskennungen.js');
const k = ladeKern(), { V } = k;

const AREA = 'housing', FIELD = 'tpl_pruefangabe';
const depot = (form, value, persons) => V.depotNormalisieren({
  schemaVersion: 113,
  sektoren: { identity: { givenName: 'Erika', familyName: 'Muster' }, [AREA]: { [FIELD]: value } },
  menschen: persons || [],
  feldDefinitionen: [Object.assign({ sektorId: AREA, feldId: FIELD, label: 'Prüfangabe' }, form)],
});
function preview(present, file, { V, document } = k) {
  V.setData(present);
  V.akteurSelbstErklaeren('Tester');
  const plan = V.importPlan('json', JSON.stringify(file));
  const row = plan.zeilen.find((z) => z.feldId === FIELD);
  V.flowImportVorschau(plan);
  const html = document.getElementById('modal-inhalt').innerHTML;
  const line = (html.match(/<li><label class="export-uebersicht-zeile"><input type="checkbox" class="i-konflikt"[\s\S]*?<\/li>/g) || []).find((l) => l.includes('Prüfangabe')) || '';
  return { row, line, text: line.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').trim() };
}
const REF = { typ: 'ref' }, MANY = { typ: 'refMehrfach' };
const SENTENCE = '(' + V.STRINGS.importOtherPerson + ')';
const kim = (id, more) => Object.assign({ id, name: 'Kim Muster' }, more);
const both = (a, b, form, one, two) => preview(depot(form || REF, one || { ref: 'p1' }, [a]), depot(form || REF, two || { ref: 'p2' }, [b]));

test('Another person of the same name: the detail that differs stands behind the name, on the side that has it', () => {
  const two = both(kim('p1', { birthDate: '1961-04-03' }), kim('p2', { birthDate: '1988-11-20' }));
  assert.equal(two.row.status, 'konflikt');
  assert.match(two.text, /Kim Muster[“"] \(Geburtsdatum: 03\.04\.1961\).*Kim Muster[“"] \(Geburtsdatum: 20\.11\.1988\)/);
  const one = both(kim('p1', { birthDate: '1961-04-03' }), kim('p2'));
  assert.match(one.text, /\(Geburtsdatum: 03\.04\.1961\).*Kim Muster[“"]$/);
  assert.ok(!two.text.includes(SENTENCE) && !one.text.includes(SENTENCE));
});
test('A sensitive detail is named only if no other one tells the persons apart', () => {
  const sensitive = V.MENSCHEN_REGISTER_FELD.unterFelder.find((u) => u.sensibel && u.optionen && u.optionen.length > 1);
  const [a, b] = sensitive.optionen.map((o) => o.wert);
  const beside = both(kim('p1', { [sensitive.id]: a, tel: '030 1' }), kim('p2', { [sensitive.id]: b, tel: '030 2' }));
  assert.ok(beside.text.includes('030 1') && !beside.text.includes(sensitive.label), beside.text);
  assert.ok(both(kim('p1', { [sensitive.id]: a }), kim('p2', { [sensitive.id]: b })).text.includes(sensitive.label));
});
test('Several persons: the detail names the person it belongs to', () => {
  const { text } = both(kim('p1', { tel: '030 1' }), kim('p2', { tel: '030 2' }), MANY, [{ override: 'Ada' }, { ref: 'p1' }], [{ override: 'Ada' }, { ref: 'p2' }]);
  assert.match(text, /\(Kim Muster, Telefon: 030 1\).*\(Kim Muster, Telefon: 030 2\)/);
});
test('Nothing to tell the persons apart: the name stands on both sides, the side of the file says that another person is meant, no identifier', () => {
  const { row, line, text } = both(kim('p1'), kim('p2'));
  assert.equal(row.status, 'konflikt');
  assert.equal(text.split(row.altText).length - 1, 2, text);
  assert.ok(text.endsWith(SENTENCE), text);
  assert.doesNotMatch(text, /\bp[12]\b/);
  assert.doesNotMatch(line, /\schecked/);
});
test('A withheld part of the name of the holder stays out of the difference as it stays out of the name', () => {
  const persons = [{ id: 'p1', name: 'Erika Muster', givenName: 'Erika', familyName: 'Muster' }, { id: 'p2', name: 'Erika', givenName: 'Erika' }];
  const present = Object.assign(depot(REF, { ref: 'p1' }, persons), { inhaberPersonId: 'p1' });
  V.setData(present);
  V.akteurSelbstErklaeren('Tester');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const { row, text } = preview(V.getData(), depot(REF, { ref: 'p2' }, persons));
  assert.deepEqual([row.status, row.altText, row.neuText], ['konflikt', 'Erika', 'Erika'], 'precondition: both sides read the same');
  assert.ok(!text.includes('Muster'), text);
  assert.ok(text.endsWith(SENTENCE), text);
});
test('Texts that differ stand there as before, without an addition', () => {
  const { text } = preview(depot({ typ: 'text' }, 'Alt'), depot({ typ: 'text' }, 'Neu'));
  assert.match(text, /„Alt[“"] .*„Neu[“"]$/);
});
test('A person whom only the file knows is named in the preview; the reference that is taken over stays as it is', () => {
  const present = depot(REF, { ref: 'p1' }, [kim('p1')]), file = depot(REF, { ref: 'p9' }, [{ id: 'p9', name: 'Ada Beispiel' }]);
  const { row, text } = preview(present, file);
  assert.deepEqual([row.neuText, row.neuWert], ['Ada Beispiel', { ref: 'p9' }]);
  assert.ok(text.includes('Ada Beispiel'));
});

test('[Red proof] without the comparison of the two persons, nothing says what tells them apart', () => {
  const changed = (o) => changedCore('const difference = _personDifference(present, incoming, persons);', 'const difference = null;', (c) => ladeKern({ ...o, ...c }));
  const at = (id, birthDate) => depot(REF, { ref: id }, [kim(id, { birthDate })]), { text } = preview(at('p1', '1961-04-03'), at('p2', '1988-11-20'), changed());
  assert.deepEqual(['Kim Muster', '1961', '1988'].map((x) => ohneZufallsKennungen(text).includes(x)), [true, false, false], text);
});
