'use strict';
/* The name of an institution survives the way of a record from one depot into another (finding INSTITUTION-NAME-GEHT-BEIM-EINLESEN-VERLOREN,
   2026-12-27, HIGH, data loss class).
   A record carries a reference as { ref } with the identifier of the depot it comes from, and the name in its block `institutionen`.
   The reader resolves people that way since 2026-11-30 (tests/einlesen-datensatz-pdf-fall.test.js), institutions it passes through: the
   other depot then holds a reference that leads nowhere, shows no name, and the preview says nothing.
   Checked are all fields of the catalogue that refer to an institution, found by their definition, not by a list kept here.
   Every name is invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const NAMES = ['_datensatzAusEintraegen', 'bereicheAlle', 'bereichFelder', 'institutionName'];
const refersToInstitution = (f) => !!f && (f.typ === 'ref' || f.typ === 'refMehrfach') && f.entitaet === 'institution';

async function depot(opts) {
  const { V } = ladeKern(Object.assign({ zusatzBindungen: NAMES }, opts || {}));
  await V.depotAnlegen('institution-names-2026!');
  V.akteurSelbstErklaeren('Erika Beispiel');
  return V;
}
/* Every field of the catalogue that refers to an institution: { area, field, sub } with sub null outside a list. */
function places(V) {
  const X = V.__zusatz;
  return X.bereicheAlle().flatMap((b) => X.bereichFelder(b).flatMap((f) => (refersToInstitution(f) ? [{ area: b.id, field: f.id, sub: null, many: f.typ === 'refMehrfach' }] : [])
    .concat((f.unterFelder || []).filter(refersToInstitution).map((u) => ({ area: b.id, field: f.id, sub: u.id, many: u.typ === 'refMehrfach', row: shownWith(f.unterFelder, u.id) })))));
}
/* What a row has to hold for this subfield to be shown, and so to stand in a record: its condition in the catalogue, and the condition of that field. */
function shownWith(subs, id, content = {}) {
  const { feld, wert } = ((subs || []).find((u) => u.id === id) || {}).sichtbarWenn || {};
  return !feld || feld in content ? content : shownWith(subs, feld, { ...content, [feld]: [].concat(wert)[0] });
}
const nameAt = (i) => 'Beispielstelle ' + (i + 1);
/* A depot with one institution of its own per place, and the text of the record made from it. */
async function source() {
  const V = await depot();
  const all = places(V);
  const d = V.getData();
  all.forEach((p, i) => {
    const ref = { ref: V.institutionHinzufuegen({ name: nameAt(i), art: 'sonstiges' }), override: '' };
    const area = d.sektoren[p.area] || (d.sektoren[p.area] = {});
    const value = p.many ? [ref] : ref;
    if (!p.sub) { area[p.field] = value; return; }
    const rows = area[p.field] || (area[p.field] = []);
    rows.push({ id: 'row-' + i, ...p.row, [p.sub]: value });
  });
  const entries = [...new Set(all.map((p) => p.area + '.' + p.field))].map((k) => {
    const [area, field] = k.split('.');
    return { block: '', quelle: area, feld: field, abgeleitet: false, kennung: k };
  });
  const record = V.__zusatz._datensatzAusEintraegen(entries, { id: 'probe', titel: 'Probe' }, { sensibel: true });
  return { V, all, record };
}
function readInto(V, record) {
  const text = JSON.stringify(record);
  const plan = V.kernAPI.importVorschau(V.importFormatErkennen(text), text);
  V.importAnwenden(plan, { alleKonflikte: true });
  return plan;
}
function nameIn(V, p, i) {
  const area = V.getData().sektoren[p.area] || {};
  let content = area[p.field];
  if (p.sub) { const rows = Array.isArray(content) ? content : []; content = (rows.find((r) => r && r.id === 'row-' + i) || rows[0] || {})[p.sub]; }
  if (Array.isArray(content)) content = content[0];
  return V.__zusatz.institutionName(content);
}
/* The places whose reference the record really carries; what an output holds back is not a matter of the reader. */
const carried = (all, record) => all.map((p, i) => ({ p, i })).filter(({ p }) => (record.felder || []).some((f) => f.bereich === p.area && f.feld === p.field
  && (p.sub ? (Array.isArray(f.roh) && f.roh.some((r) => r && r[p.sub])) : f.roh)));

test('[Record institutions·Control] the record carries the references and the names of the institutions', async () => {
  const { all, record } = await source();
  const there = carried(all, record).map(({ p }) => p.area + '.' + p.field);
  assert.deepEqual(all.map((p) => p.area + '.' + p.field).filter((k) => !there.includes(k)), [], 'every place of the catalogue is in the record');
  const names = (record.institutionen || []).map((x) => x.name);
  for (const { i } of carried(all, record)) assert.ok(names.includes(nameAt(i)), nameAt(i) + ' stands in the block institutionen');
});

test('[Record institutions·Name] each institution arrives in another depot with its name', async () => {
  const { all, record } = await source();
  const B = await depot();
  readInto(B, record);
  const lost = carried(all, record).filter(({ p, i }) => nameIn(B, p, i) !== nameAt(i)).map(({ p }) => p.area + '.' + p.field + (p.sub ? '/' + p.sub : ''));
  assert.deepEqual(lost, [], 'fields without the name of their institution');
});

test('[Record institutions·Unknown] an institution without a name in the file is named in the preview', async () => {
  const { all, record } = await source();
  delete record.institutionen;
  const B = await depot();
  const plan = readInto(B, record);
  const told = (plan.verworfeneFelder || []).map((v) => v.name);
  const silent = carried(all, record).map(({ p }) => (record.felder.find((f) => f.bereich === p.area && f.feld === p.field) || {}).label).filter((l) => !told.includes(l));
  assert.deepEqual(silent, [], 'fields whose institution is missing without a word');
  const outsideLists = carried(all, record).filter(({ p }) => !p.sub);
  assert.ok(outsideLists.length, 'precondition');
  for (const { p } of outsideLists) {
    const { label } = record.felder.find((f) => f.bereich === p.area && f.feld === p.field);
    assert.equal(told.filter((l) => l === label).length, 1, label + ' is named once');
  }
});

test('[Record institutions·Empty] a reference without identifier and name falls away, and the preview does not name it as missing', async () => {
  const { all, record } = await source();
  const at = carried(all, record);
  for (const { p } of at) {
    const f = record.felder.find((x) => x.bereich === p.area && x.feld === p.field);
    const empty = p.many ? [{ ref: '', override: '' }] : { ref: '', override: '' };
    if (p.sub) f.roh.forEach((r) => { if (r[p.sub]) r[p.sub] = empty; }); else f.roh = empty;
  }
  const plan = readInto(await depot(), record);
  assert.deepEqual((plan.verworfeneFelder || []).filter((v) => v.grund === 'verweis-ohne-angaben').map((v) => v.name), []);
});

test('[Record institutions·Own depot] read into the depot it comes from, each reference stays and no institution is added', async () => {
  const { V, all, record } = await source();
  const before = V.getData().institutionen.length;
  readInto(V, record);
  assert.equal(V.getData().institutionen.length, before);
  for (const { p, i } of carried(all, record)) assert.equal(nameIn(V, p, i), nameAt(i), p.area + '.' + p.field);
});

test('[Record institutions·Red proof] a reader that does not read the block institutionen loses every name', async (t) => {
  const core = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const reads = 'institutions: _recordInstitutionNames(ds)';
  assert.equal(core.split(reads).length, 2, 'the place exists exactly once');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'institution-names-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(file, core.replace(reads, 'institutions: new Map()'));
  const { all, record } = await source();
  const B = await depot({ htmlPfad: file, backen: true });
  readInto(B, record);
  for (const { p, i } of carried(all, record)) assert.notEqual(nameIn(B, p, i), nameAt(i), p.area + '.' + p.field);
});
