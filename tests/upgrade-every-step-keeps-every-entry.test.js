'use strict';
/* No step of the raising loses an entry. The cases are not written down: they come from the register of the steps (module altbestand-stufen). For each
   step every place that it names carries an entry of its own, once in the usual form and once in each unexpected one, also where the target is already
   filled with something else. Afterwards each entry stands at a place that the data model knows, or in the note of the person. A step of a new kind
   without a line in PLACES makes this red. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const BINDINGS = { zusatzBindungen: ['situationsFeldDefFuer', '_ALTBESTAND_STUFEN', '_UPGRADE_STEPS'] };
const copy = (o) => JSON.parse(JSON.stringify(o));
const beside = (field) => [field, field + '_frueher'];

/* What a step names: `fields` of its area, the parts of the rows of a `list`, a field of another area (`other`), or the fields of a situation. */
const PLACES = {
  codeToText: (s) => ({ fields: s.fields }),
  referenceToList: (s) => ({ fields: [s.field] }),
  referencesToRows: (s) => ({ fields: s.fields, list: s.list, parts: [s.as, s.blank] }),
  fieldsToRows: (s) => ({ fields: s.rows.flatMap(Object.values), list: s.list, parts: [...new Set(s.rows.flatMap(Object.keys))] }),
  textsToRow: (s) => ({ fields: Object.values(s.fields), list: s.list, parts: Object.keys(s.fields) }),
  textToRow: (s) => ({ fields: [s.field] }),
  valueToRows: (s) => ({ fields: [s.field] }),
  valueToChip: (s) => ({ fields: s.fields }),
  splitContact: (s) => ({ fields: [s.field, s.mail], list: s.list, parts: [s.field, s.mail] }),
  renameRowParts: (s) => ({ fields: [s.text], list: s.list, parts: s.parts.flat().concat(s.as) }),
  textToInstitution: (s) => (s.list ? { fields: [], list: s.list, parts: [s.field] } : { fields: [s.field] }),
  moveToEmptyField: (s) => ({ fields: [s.from, s.to] }),
  textToOptions: (s) => ({ fields: [s.field] }),
  noDateAside: (s) => ({ fields: s.fields.flatMap(beside) }),
  textAside: (s) => ({ fields: beside(s.field) }),
  textToChoice: (s) => ({ fields: beside(s.field) }),
  emptyTexts: (s) => ({ fields: s.fields }),
  situationTextAside: (s) => ({ fields: beside(s.field).concat(s.then || []), situation: s.situationId }),
  mergeSameNumber: (s) => ({ fields: [s.field], other: [s.toArea, s.toField] }),
  endToBeginning: () => ({ fields: [] }),   // a date of the validity, no entry of an area
  // Not a step of the register: the texts that became a choice in stage 55 (`kataloge`).
  catalogue: (s) => ({ fields: beside(s.feldId), situation: s.situationId }),
};
const FORMS = {
  text: (t) => t, number: (t, i) => 471000 + i, object: (t) => ({ name: t }), list: (t) => [t],
  coded: (t) => ({ system: 'urn:x', code: 'c1', anzeigeName: t }), person: (t) => ({ ref: '', override: t }),
};

function stepsOf(V) {
  const register = V.__zusatz._ALTBESTAND_STUFEN;
  const { bereiche, situationen } = register.kataloge;
  return Object.entries(register.stufen).flatMap(([stage, steps]) => steps.map((s) => ({ stage: Number(stage), ...s })))
    .concat(bereiche.map((s) => ({ stage: 55, step: 'catalogue', area: s.sektorId, feldId: s.feldId })), situationen.map((s) => ({ stage: 55, step: 'catalogue', ...s })));
}
// The text at the places that the data model knows; a content under an unknown key is seen by nobody.
function knownText(V, d) {
  const out = [JSON.stringify(d.menschen || []), JSON.stringify(d.institutionen || [])];
  for (const [area, fields] of Object.entries(d.sektoren || {})) for (const [id, value] of Object.entries(fields || {})) {
    const def = V.feldDefFuer(area, id);
    if (!def) continue;
    if (!Array.isArray(def.unterFelder) || !Array.isArray(value)) { out.push(JSON.stringify(value)); continue; }
    const known = new Set(def.unterFelder.map((u) => u.id));
    for (const row of value) for (const k of Object.keys(row || {})) if (known.has(k)) out.push(JSON.stringify(row[k]));
  }
  for (const [id, fields] of Object.entries(d.situationen || {})) for (const [f, value] of Object.entries(fields || {})) {
    if (V.__zusatz.situationsFeldDefFuer(id, f)) out.push(JSON.stringify(value));
  }
  return out.join('\n');
}

/* The cases of one step: all places in one form, and each place alone in an unexpected one; where the step knows a list, without it, with a row and with a text in its place. */
function casesOf(s) {
  const p = PLACES[s.step](s);
  const places = p.fields.map((f) => ({ f })).concat((p.parts || []).map((part) => ({ part })), p.other ? [{ other: p.other }] : []);
  const picks = Object.keys(FORMS).map((form) => [form, () => form])
    .concat(places.flatMap((one) => Object.keys(FORMS).slice(1).map((form) => [JSON.stringify(one) + ' ' + form, (x) => (x === one ? form : 'text')])));
  return (p.list ? ['none', 'rows', 'text'] : ['none']).flatMap((mode) => picks.map(([name, pick]) => {
    const area = {}, depot = { schemaVersion: s.stage - 1, sektoren: {}, menschen: [], verwalteteDepots: [] }, entries = [];
    places.forEach((x, i) => {
      if (x.part && mode !== 'rows') return;
      const form = pick(x), text = 'Entry' + (i + 1) + 'end', value = FORMS[form](text, i + 1);
      entries.push(form === 'number' ? String(value) : text);
      if (x.f) area[x.f] = value;
      else if (x.other) depot.sektoren[x.other[0]] = { [x.other[1]]: value };
      else (area[p.list] = area[p.list] || [{ id: 'r1' }])[0][x.part] = value;
    });
    if (mode === 'text') { area[p.list] = 'Listend'; entries.push('Listend'); }
    if (p.situation) depot.situationen = { [p.situation]: area };
    else depot.sektoren[s.area] = { ...area, ...depot.sektoren[s.area] };
    return { name: 'stage ' + s.stage + ', ' + s.step + ', ' + (s.area || s.situationId) + ', list: ' + mode + ', ' + name, depot, entries };
  }));
}
function violations(V, steps) {
  const found = [];
  for (const c of steps.flatMap(casesOf)) {
    const once = V.depotNormalisieren(copy(c.depot)), text = knownText(V, once);
    const missing = c.entries.filter((e) => !text.includes(e));
    if (missing.length) found.push(c.name + ': ' + missing.join(', '));
    if (JSON.stringify(V.depotNormalisieren(copy(once))) !== JSON.stringify(copy(once))) found.push(c.name + ': raising twice is not raising once');
  }
  return found;
}

test('[Every step] each kind of step that the app knows has its places here', () => {
  const { V } = ladeKern(BINDINGS);
  assert.deepEqual(Object.keys(V.__zusatz._UPGRADE_STEPS).filter((k) => !PLACES[k]), [], 'a new kind of step names its places in PLACES');
  assert.deepEqual(stepsOf(V).filter((s) => !PLACES[s.step]).map((s) => s.step), []);
});
test('[Every step] a filled target, a different content and an unexpected form: every entry stands at a place that the person sees', () => {
  const { V } = ladeKern(BINDINGS), steps = stepsOf(V);
  assert.ok(steps.length > 30, 'the register is read: ' + steps.length);
  assert.deepEqual(violations(V, steps), []);
});
test('[Every step·Rot-Beweis] a second text that replaces the first one, or single fields that stay beside their list, are found', () => {
  const { html } = ladeKern();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'every-step-'));
  try {
    for (const [now, then, stage] of [
      ['if (_upgradeEmpty(holder[beside])) holder[beside] = text;', 'if (holder) holder[beside] = text;', 57],
      ['if (Array.isArray(area[s.list])) { _upgradeBesideList(depot, s, former, definition); return; }', 'if (Array.isArray(area[s.list])) return;', 35]]) {
      assert.equal(html.split(now).length, 2, 'the place stands once in the core');
      const file = path.join(folder, 'vivodepot.html');
      fs.writeFileSync(file, html.replace(now, () => then));
      const { V } = ladeKern({ ...BINDINGS, htmlPfad: file });
      assert.ok(violations(V, stepsOf(V).filter((s) => s.stage === stage)).length > 0, 'stage ' + stage);
    }
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

module.exports = { PROBEN: [
  { fuer: '[Every step] a filled target, a different content and an unexpected form: every entry stands at a place that the person sees', diskriminante: violations },
] };
