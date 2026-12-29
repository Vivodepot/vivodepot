'use strict';
/* new-person-stays-with-its-row.test.js — finding NEUE-PERSON-VERSCHWINDET (2026-12-27)
   A person created in the open row of one list was deleted when an empty row of another list in the same area was left: both shared one list of
   new people. The entry was saved, name and phone number were gone. Real functions of the core; only the screen parts are stand-ins. All data invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const NAMES = ['_refSubPickerVerdrahten', '_listeInlineUebernehmen', '_eintragModalAbbruchRollback'];
const PASSWORD = 'probe-passwort-lang-123';
const PHONE = '0221555001';

async function start(load = ladeKern) {
  const k = load({ produkt: 'privat-de', zusatzBindungen: NAMES });
  await k.V.depotAnlegen(PASSWORD);
  k.V.akteurSelbstErklaeren('Ida Inhaberin');
  k.V.listenEintragHinzufuegen('health', 'specialistDoctors', { specialty: 'Bestand' });
  k.open = [];                                                   // the choices on the screen, each with the selector it answers to
  k.document.querySelectorAll = (s) => k.open.filter((el) => s.split(', ').includes(el.kind));
  return k;
}
function row(values, sel, ref) {
  return {
    contains: (el) => !!sel && el === sel,
    querySelector(s) {
      let m = /^\[data-eintrag-edit="([^"]+)"\]$/.exec(s);
      if (m) return { value: values[m[1]] || '', checked: false };
      m = /^\[data-eintrag-edit-ref="([^"]+)"\]$/.exec(s);
      return m && sel && m[1] === ref ? sel : null;
    },
    querySelectorAll: (s) => (sel && s === '[data-eintrag-edit-ref]' ? [sel] : []),
  };
}
/* The row for a doctor with a person created in it, through the real wiring of the picker. */
function doctorRow(k) {
  const { V } = k;
  const field = V.feldDefFuer('health', 'specialistDoctors');
  const parent = { appendChild() {}, querySelector: () => null };
  const sel = { kind: 'select', value: '', getAttribute: () => 'specialistDoctor', closest: () => parent, querySelector: () => null, appendChild() {}, focus() {} };
  const box = row({ specialty: 'Kardiologie' }, sel, 'specialistDoctor');
  const parts = {};
  const part = (s) => (parts[s] = parts[s] || { value: '', focus() {} });
  const before = k.document.createElement;
  k.document.createElement = () => ({ setAttribute() {}, querySelector: part, remove() {} });
  try {
    V.__zusatz._refSubPickerVerdrahten(field, box, 'eintrag-');
    sel.value = '__neu__'; sel.onchange();
    part('[data-neu-name]').value = 'Dr. Neu'; part('[data-neu-tel]').value = PHONE;
    part('[data-neu-anlegen]').onclick();
  } finally { k.document.createElement = before; }
  k.open.push(sel);
  return { field, box, sel, id: sel.value };
}
const exists = (V, id) => V.getData().menschen.some((m) => m.id === id);
const leaveEmptyVaccination = (V) => V.__zusatz._listeInlineUebernehmen('health', V.feldDefFuer('health', 'vaccinations'), row({}));

test('[NewPerson·Row] an empty row of another list is left: person and phone number are still in the reopened file', async () => {
  const k = await start(); const { V } = k;
  const doctor = doctorRow(k);
  assert.ok(exists(V, doctor.id));
  assert.equal(leaveEmptyVaccination(V), false);
  assert.ok(exists(V, doctor.id), 'the person is still there');
  assert.equal(V.__zusatz._listeInlineUebernehmen('health', doctor.field, doctor.box), true);
  const file = await V.depotLaden(await V.depotSerialisieren(), PASSWORD);
  assert.equal(file.sektoren.health.specialistDoctors.slice(-1)[0].specialistDoctor.ref, doctor.id);
  const person = file.menschen.find((m) => m.id === doctor.id);
  assert.ok(person && JSON.stringify(person).includes(PHONE));
});

test('[NewPerson·Cancel] cancelling her own row still takes the person back, also after an entry in another list was saved', async () => {
  for (const between of [false, true]) {
    const k = await start(); const { V } = k;
    const doctor = doctorRow(k);
    if (between) {
      const field = V.feldDefFuer('health', 'vaccinations');
      const first = field.unterFelder.find((u) => u.typ === 'text');
      assert.equal(V.__zusatz._listeInlineUebernehmen('health', field, row({ [first.id]: 'Probe' })), true);
    }
    V.__zusatz._eintragModalAbbruchRollback('specialistDoctors', doctor.box);
    assert.equal(exists(V, doctor.id), false, 'between: ' + between);
  }
});

test('[NewPerson·Chosen elsewhere] a new person already chosen in another open row is not taken back', async () => {
  for (const kind of ['select', 'input[data-edit-refm]']) {      // a single choice and the hidden field of a choice of several people
    const k = await start(); const { V } = k;
    const doctor = doctorRow(k);
    k.open.push({ kind, value: doctor.id });
    V.__zusatz._eintragModalAbbruchRollback('specialistDoctors', doctor.box);
    assert.ok(exists(V, doctor.id), kind);
  }
});

test('[NewPerson·Chosen elsewhere·Red proof] without a look at the open choices, the person chosen in another row is gone', async () => {
  const changed = (o) => changedCore(' && !_chosenInAnOpenEntry(id, own)', '', (c) => ladeKern({ ...o, ...c }));
  const k = await start(changed), doctor = doctorRow(k);
  k.open.push({ kind: 'select', value: doctor.id });
  k.V.__zusatz._eintragModalAbbruchRollback('specialistDoctors', doctor.box);
  assert.equal(exists(k.V, doctor.id), false);
});
