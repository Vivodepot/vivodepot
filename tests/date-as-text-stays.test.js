'use strict';
/* A date the app cannot read stays as text (27.12.2026, finding IMPORT-DATUM, HIGH). A field for an expiry or a beginning keeps its date in
   data.feldGueltigkeit. What was no day of the calendar counted as empty there: the preview showed "14.05.2031", after the import the field was
   empty, and a date that stood there before was gone as well. Every way of writing goes through the same setter. Red on the state before the fix. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const DAY = '2027-01-10', TEXTS = ['14.05.2031', '2031-05', '2031-13-45', 'unlimited'];
const copy = (o) => JSON.parse(JSON.stringify(o));
async function depot(load = ladeKern) {
  const k = load({ zusatzBindungen: ['feldHatMarke', 'feldRohwert', 'feldGueltigkeitLesen', 'feldGueltigkeitSetzen'], kennungsPruefungAus: true });
  await k.V.depotAnlegen('date-as-text-2026!');
  k.V.akteurSelbstErklaeren('Test');
  const of = (mark) => k.V.bereicheAlle().flatMap((b) => k.V.bereichFelder(b.id).map((f) => [b.id, f.id])).find(([a, f]) => k.V.__zusatz.feldHatMarke(a, f, mark));
  return { V: k.V, Z: k.V.__zusatz, of };
}
const fields = (d) => ['laeuftAb', 'giltAb'].map((m) => d.of(m)).filter(Boolean);

test('[Date·Text] the import of a depot keeps a date it cannot read, in an empty field and where the person takes the value of the file', async () => {
  const count = fields(await depot()).length;
  assert.ok(count >= 1, 'precondition: there is a field with an expiry or a beginning');
  for (let i = 0; i < count; i++) for (const text of TEXTS) for (const [before, options, after] of [[null, {}, text], [DAY, { alleKonflikte: true }, text], [DAY, {}, DAY]]) {
    const d = await depot(), [area, field] = fields(d)[i];
    if (before) d.V.sektorFeldSetzen(area, field, before);
    const source = copy(d.V.getData());
    source.feldGueltigkeit = {};
    source.sektoren[area] = Object.assign({}, source.sektoren[area], { [field]: text });
    const plan = d.V.importPlan('json', JSON.stringify({ _typ: 'vivodepot-klartext-export', depot: source }));
    assert.ok(plan.zeilen.some((z) => z.feldId === field), 'precondition: the preview shows the line');
    d.V.importAnwenden(plan, options);
    assert.equal(d.Z.feldRohwert(area, field), after, JSON.stringify([field, text, before, options]));
  }
});

test('[Date·Text] one value stands in one place: text replaces the day, the day replaces the text, empty clears both', async () => {
  const d = await depot();
  for (const [area, field] of fields(d)) {
    const inArea = () => ((d.V.getData().sektoren || {})[area] || {})[field];
    for (const text of TEXTS) {
      d.V.sektorFeldSetzen(area, field, DAY);
      assert.equal(inArea(), undefined, 'a day does not stand in the area');
      d.V.sektorFeldSetzen(area, field, text);
      assert.deepEqual([d.Z.feldRohwert(area, field), d.Z.feldGueltigkeitLesen(area, field)], [text, null]);
      const again = d.V.depotNormalisieren(copy(d.V.getData()));
      assert.equal(d.Z.feldRohwert(area, field, null, again), text, 'the same after opening the depot again');
      d.V.sektorFeldSetzen(area, field, DAY);
      assert.deepEqual([d.Z.feldRohwert(area, field), inArea()], [DAY, undefined]);
      d.V.sektorFeldSetzen(area, field, text);
      d.V.sektorFeldSetzen(area, field, '');
      assert.ok(!d.Z.feldRohwert(area, field), 'the person can clear it');
    }
  }
});

test('[Date·Text] the other end of the period stays', async () => {
  const d = await depot(), [area, field] = d.of('laeuftAb');
  d.Z.feldGueltigkeitSetzen(area, field, '2020-02-01', DAY);
  d.V.sektorFeldSetzen(area, field, 'unlimited');
  assert.equal(d.Z.feldRohwert(area, field), 'unlimited');
  assert.equal((d.Z.feldGueltigkeitLesen(area, field) || {}).von, '2020-02-01');
});

/* Every place where one of these fields stands: the exports, the document with everything, the dates to check. With the text instead of a day nothing
   may break, and the text never stands where a receiver expects a date. */
test('[Date·Text] outputs and reminders work with the text and never give it out as a date', async () => {
  const text = '14.05.2031', { V, Z } = await depot(), marked = [], outputs = {};
  for (const b of V.bereicheAlle()) for (const f of V.bereichFelder(b.id)) if (['laeuftAb', 'giltAb'].some((m) => Z.feldHatMarke(b.id, f.id, m))) marked.push([b.id, f]);
  assert.ok(marked.length >= 2, 'precondition: the fields of the move are found');
  for (const value of [DAY, text]) {
    for (const [area, f] of marked) V.sektorFeldSetzen(area, f.id, value);
    const run = async (name, make) => {
      let out; try { out = String(await make()); } catch (e) { out = 'ERROR ' + e.message; }
      (outputs[name] = outputs[name] || []).push(out);
    };
    for (const def of V.formatListe('export')) await run(def.id, () => V.formatExportInhalt(def, { sensibel: true }));
    await run('document', () => JSON.stringify(V.vollDepotModell({ sensibel: true })));
    await run('dates to check', () => JSON.stringify(V.prueftermineAlle(new Date('2026-12-27T09:00:00Z'))));
  }
  const found = [], count = (s, re) => (s.match(re) || []).length;
  for (const [name, [day, asText]] of Object.entries(outputs)) {
    for (const re of [/^ERROR.*/, /Invalid Date/g, /\bNaN\b/g, /undefined/g]) if (count(asText, re) > count(day, re)) found.push(name + ': ' + re + ' ' + asText.slice(0, 120));
    let tree = null; try { tree = JSON.parse(asText); } catch (_) { /* no JSON */ }
    (function walk(x, key) {
      if (x && typeof x === 'object') return Object.entries(x).forEach(([k, v]) => walk(v, Array.isArray(x) ? key : k));
      if (typeof x === 'string' && x.includes(text) && /date|datum|period|^(start|end|bis|von|exp|expires)$|until/i.test(key || '')) found.push(name + ': ' + key + ' = ' + x.slice(0, 80));
      return undefined;
    })(tree, '');
    if (/^(DTSTART|DTEND|DUE|BDAY|REV)[^\n]*14\.05\.2031/m.test(asText)) found.push(name + ': a line with a date');
  }
  assert.deepEqual(found, []);
  assert.ok(outputs.document[1].includes(text), 'the person sees the text in the document with everything');
});

test('[Date·Text·Red proof] counted as empty, the text is gone and the former day with it', async () => {
  const changed = (o) => changedCore('text = !isDay && _wertGiltAlsBefuellt(wert);', 'text = false;', (c) => ladeKern({ ...o, ...c }));
  const d = await depot(changed), [area, field] = fields(d)[0];
  d.V.sektorFeldSetzen(area, field, DAY);
  d.V.sektorFeldSetzen(area, field, TEXTS[0]);
  assert.ok(!d.Z.feldRohwert(area, field));
});
