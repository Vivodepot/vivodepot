'use strict';
/* The protection of a value travels with the value (27.12.2026, finding IMPORT-SCHUTZMARKE-BLEIBT-ZURUECK, HIGH). A whole depot goes into one in
   use that already holds a mark of its own: all marks of the file stayed behind, and a value the person had marked as sensitive arrived without
   that protection and went out with the next export and into every circle. The other way round, a depot in use without any mark took all marks of
   the file, releases included, and lost the protection of values that stood here before. Red on the state before the fix. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const VALUE = 'KEPT-BACK-VALUE';
const copy = (o) => JSON.parse(JSON.stringify(o));
async function depot(load = ladeKern) {
  const k = load({ zusatzBindungen: ['feldSensibelUeberschreibung', '_BEREICH_ORTE'], kennungsPruefungAus: true });
  await k.V.depotAnlegen('protection-travels-2026!');
  k.V.akteurSelbstErklaeren('Test');
  return Object.assign(k, { Z: k.V.__zusatz, mark: (a, f) => k.V.__zusatz.feldSensibelUeberschreibung(a, f) });
}
const change = (V, fn) => { const d = V.getData(); fn(d); V.setData(d); };
const file = (d) => JSON.stringify({ _typ: 'vivodepot-klartext-export', depot: d });
const take = (V, d, options) => V.importAnwenden(V.importPlan('json', file(d)), options || {});
const all = (V) => V.bereicheAlle().flatMap((b) => V.bereichFelder(b.id).map((f) => [b.id, f]));
// Not from the area of the person: a circle carries the name in any case, it says whose depot it is.
const plain = (V) => all(V).filter(([a, f]) => a !== 'identity' && f.typ === 'text' && !f.sensibel).slice(0, 2);
const guarded = (V) => all(V).find(([, f]) => f.typ === 'text' && f.sensibel === true);
const circleOf = (V, area) => JSON.stringify(V.empfaengerZuschnittModell({ id: 'k', name: 'Circle', bausteine: ['bereich:' + area] }));
const exported = (V) => JSON.stringify(V.vollExportJSON({ sensibel: false }).depot.sektoren);
const ownMark = (V, other) => change(V, (d) => { d.sensibelFelder = { [other[0]]: { [other[1].id]: true } }; });

for (const inUse of [false, true]) {
  test('[Import·Protection] a marked value stays marked and out of circle and export, ' + (inUse ? 'in a depot with a mark of its own' : 'in a fresh depot (control)'), async () => {
    const a = await depot(), [[area, field], other] = plain(a.V);
    a.V.sektorFeldSetzen(area, field.id, VALUE);
    assert.match(circleOf(a.V, area), /KEPT-BACK-VALUE/, 'precondition: without a mark the circle gets it');
    assert.match(exported(a.V), /KEPT-BACK-VALUE/, 'precondition: without a mark the export carries it');
    const source = copy(a.V.getData());
    source.sensibelFelder = { [area]: { [field.id]: true } };
    const b = await depot();
    if (inUse) ownMark(b.V, other);
    take(b.V, source);
    assert.equal(b.V.getData().sektoren[area][field.id], VALUE, 'precondition: the value arrived');
    assert.equal(b.mark(area, field.id), true);
    assert.doesNotMatch(circleOf(b.V, area), /KEPT-BACK-VALUE/);
    assert.doesNotMatch(exported(b.V), /KEPT-BACK-VALUE/);
    if (inUse) assert.equal(b.mark(other[0], other[1].id), true, 'the own mark stays');
  });
}

test('[Import·Protection] a differing value: the mark comes only if the person takes the value', async () => {
  for (const [options, expected] of [[{}, undefined], [{ alleKonflikte: true }, true]]) {
    const { V, mark } = await depot(), [[area, field], other] = plain(V);
    ownMark(V, other);
    V.sektorFeldSetzen(area, field.id, 'own value');
    const source = copy(V.getData());
    source.sektoren[area][field.id] = VALUE;
    source.sensibelFelder = { [area]: { [field.id]: true } };
    take(V, source, options);
    assert.equal(mark(area, field.id), expected, JSON.stringify(options));
  }
});

test('[Import·Protection] the same value: the mark comes, but an own release stays', async () => {
  for (const own of [undefined, false]) {
    const { V, mark } = await depot(), [[area, field], other] = plain(V);
    V.sektorFeldSetzen(area, field.id, VALUE);
    ownMark(V, other);
    if (own === false) V.sensibelFeldSetzen(area, field.id, false);
    const source = copy(V.getData());
    source.sensibelFelder = { [area]: { [field.id]: true } };
    take(V, source);
    assert.equal(mark(area, field.id), own === false ? false : true);
  }
});

test('[Import·Protection] a detail of a list row, a field of a sheet and a docked field keep their marks', async () => {
  const { V, mark } = await depot(), [, other] = plain(V);
  const [area, list] = all(V).find(([, f]) => f.typ === 'liste' && (f.unterFelder || []).some((u) => u.typ === 'text' && !u.sensibel));
  const part = list.unterFelder.find((u) => u.typ === 'text' && !u.sensibel), key = 'liste:' + list.id + ':*:' + part.id;
  const source = copy(V.getData());
  source.sektoren[area] = { [list.id]: [{ id: 'row-1', [part.id]: VALUE }] };
  source.feldDefinitionen = (source.feldDefinitionen || []).concat([{ sektorId: other[0], feldId: 'tpl_docked', typ: 'text', label: 'Docked' }]);
  source.sektoren[other[0]] = Object.assign({}, source.sektoren[other[0]], { tpl_docked: 'docked value' });
  source.situationen = { pflegeheim: { ph_wohnung: 'sheet value' } };
  source.sensibelFelder = { [area]: { [key]: true }, [other[0]]: Object.assign({ tpl_docked: true }, area === other[0] ? { [key]: true } : {}), 'sit:pflegeheim': { ph_wohnung: true } };
  ownMark(V, other);
  take(V, source);
  assert.match(JSON.stringify(V.getData().sektoren[area][list.id]), /KEPT-BACK-VALUE/, 'precondition: the row arrived');
  assert.equal(V.getData().sektoren[other[0]].tpl_docked, 'docked value', 'precondition: the docked value arrived');
  assert.equal(V.getData().situationen.pflegeheim.ph_wohnung, 'sheet value', 'precondition: the sheet arrived');
  assert.deepEqual([mark(area, key), mark(other[0], 'tpl_docked'), mark('sit:pflegeheim', 'ph_wohnung')], [true, true, true]);
});

test('[Import·Protection] a release never lifts the protection of a value that stood in a depot in use', async () => {
  for (const withMark of [true, false]) {
    const { V, mark } = await depot(), [area, field] = guarded(V);
    const source = copy(V.getData());
    source.sensibelFelder = { [area]: { [field.id]: false } };
    if (withMark) ownMark(V, plain(V)[0]);
    V.sektorFeldSetzen(area, field.id, 'own value');
    take(V, source);
    assert.equal(V.getData().sektoren[area][field.id], 'own value', 'precondition: the own value stays');
    assert.notEqual(mark(area, field.id), false);
  }
});

test('[Import·Protection] a new depot with name and date of birth takes the releases of the backup, one with only a circle does not', async () => {
  for (const what of ['name', 'circle']) {
    const { V, Z, mark } = await depot(), [area, field] = guarded(V), at = Z._BEREICH_ORTE;
    const source = copy(V.getData());
    source.sektoren[area] = Object.assign({}, source.sektoren[area], { [field.id]: VALUE });
    source.sensibelFelder = { [area]: { [field.id]: false } };
    if (what === 'name') {
      V.sektorFeldSetzen(at.person, at.vorname, 'Test');
      V.sektorFeldSetzen(at.person, at.geburtsdatum, '1980-01-01');
    } else await V.empfaengerkreisSetzen({ name: 'Circle', bausteine: ['bereich:' + area] });
    take(V, source);
    assert.equal(V.getData().sektoren[area][field.id], VALUE, 'precondition: the value arrived');
    assert.equal(mark(area, field.id), what === 'name' ? false : undefined, what);
  }
});

test('[Import·Protection] the code of a value travels with the value', async () => {
  const { V } = await depot(), [[area, field]] = plain(V);
  const source = copy(V.getData());
  source.sektoren[area] = { [field.id]: VALUE };
  source.codes = { [area]: { [field.id]: { system: 'urn:test', code: '1' } } };
  take(V, source);
  assert.deepEqual(copy(V.getData().codes[area][field.id]), { system: 'urn:test', code: '1' });
});

test('[Import·Protection] a replaced value does not keep the code of the value before it, a kept one does', async () => {
  const own = { system: 'urn:test', code: 'own' }, other = { system: 'urn:test', code: 'other' };
  for (const [options, code, expected] of [[{ alleKonflikte: true }, undefined, null], [{ alleKonflikte: true }, other, other], [{}, other, own]]) {
    const { V } = await depot(), [[area, field]] = plain(V);
    V.sektorFeldSetzen(area, field.id, 'own value');
    change(V, (d) => { d.codes = { [area]: { [field.id]: own } }; });
    const source = copy(V.getData());
    source.sektoren[area][field.id] = VALUE;
    source.codes = code ? { [area]: { [field.id]: code } } : {};
    take(V, source, options);
    assert.equal(V.getData().sektoren[area][field.id], options.alleKonflikte ? VALUE : 'own value', 'precondition: taken or kept');
    assert.deepEqual(copy(V.getData().codes[area][field.id]), expected, JSON.stringify([options, code]));
  }
});

// The way that occurs today without a mark set by hand: the import of a file of the earlier app marks the note itself.
test('[Import·Protection] the note an import has marked keeps its mark in a depot in use', async () => {
  const a = await depot(), at = ['identity', 'furtherDetails'], text = 'KEPT-BACK-NOTE';
  a.V.importAnwenden(a.V.importPlan('vivodepot-beta', JSON.stringify({ nachname: 'Test', palliativ_wunsch: text })), {});
  assert.equal(a.mark(...at), true, 'precondition: the import marked the note');
  const b = await depot();
  ownMark(b.V, plain(b.V)[1]);
  take(b.V, copy(a.V.getData()));
  assert.match(b.V.getData().sektoren[at[0]][at[1]], /KEPT-BACK-NOTE/, 'precondition: the note arrived');
  assert.equal(b.mark(...at), true);
  assert.doesNotMatch(exported(b.V), /KEPT-BACK-NOTE/);
});

test('[Import·Protection·Red proof] without the marks of the file, the value arrives and goes out with the export', async () => {
  const changed = (o) => changedCore('sensibelFeldSetzen(a, f, mark); changed = true;', 'changed = true;', (c) => ladeKern({ ...o, ...c }));
  const { V, mark } = await depot(changed), [[area, field], other] = plain(V), source = copy(V.getData());
  source.sektoren[area] = Object.assign({}, source.sektoren[area], { [field.id]: VALUE });
  source.sensibelFelder = { [area]: { [field.id]: true } };
  ownMark(V, other);
  take(V, source);
  assert.equal(mark(area, field.id), undefined);
  assert.match(exported(V), /KEPT-BACK-VALUE/);
});
