'use strict';
/* Finding KREIS-PDF-NENNT-AUSDRUECKLICH-KEINE (27.12.2026, HOCH). The sheet for a circle was drawn from its part, but "explicitly none", end dates and
   the names of files were looked up in the open depot: a circle with one area read what stands in the others. The file did not carry them, not even
   for the areas the circle does get. Now both come from the part. All details are invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const circle = (parts, more) => ({ id: 'k', name: 'Verein', bausteine: parts, ausnahmen: [], freigaben: [], ...more });
const german = (iso) => iso.split('-').reverse().join('.');
/* A depot with a date of its own at every end date and at every "explicitly none" of the areas. */
async function filled(load = ladeKern) {
  const { V, __zusatz } = load({ zusatzBindungen: ['KEINE_ANGABE_FELDER', 'feldHatMarke'] }), extra = __zusatz || V;
  await V.depotAnlegen('kreis-blatt-pw-2026');
  V.akteurSelbstErklaeren('Hilde Beispiel');
  V.sektorFeldSetzen('identity', 'givenName', 'Hilde');
  const d = V.getData(), places = [];
  d.feldGueltigkeit = {}; d.ausdruecklichKeine = {}; d.sensibelFelder = {};
  const day = () => { const t = new Date(Date.UTC(2041, 0, 1 + places.length)); return t.toISOString().slice(0, 10); };
  const add = (kind, area, field) => { const date = day(); places.push({ kind, area, field, date }); return date; };
  for (const s of V.SEKTOREN) for (const f of (s.sektionen || []).flatMap((x) => x.felder || [])) {
    if (!extra.feldHatMarke(s.id, f.id, 'laeuftAb')) continue;
    (d.feldGueltigkeit[s.id] || (d.feldGueltigkeit[s.id] = {}))[f.id] = { bis: add('end', s.id, f.id) };
  }
  for (const key of Object.keys(extra.KEINE_ANGABE_FELDER)) {
    const [area, field] = key.split('.');
    if (d.sektoren[area]) delete d.sektoren[area][field];
    (d.ausdruecklichKeine[area] || (d.ausdruecklichKeine[area] = {}))[field] = { datum: add('none', area, field) + 'T10:00:00.000Z' };
  }
  for (const p of places) (d.sensibelFelder[p.area] || (d.sensibelFelder[p.area] = {}))[p.field] = false;   // released, whatever the definition says
  return { V, d, places };
}
const reads = (V, c, p) => {
  const both = V.empfaengerPdfModell(c), sheet = JSON.stringify(both.modell), file = JSON.stringify(both.zuschnitt);
  return { sheet: sheet.includes(p.date) || sheet.includes(german(p.date)), file: file.includes(p.date) };
};

test('[Circle·Sheet·Class] in every area part the sheet says exactly what the file carries, and nothing of another area', async () => {
  const { V, places } = await filled();
  assert.ok(places.some((p) => p.kind === 'end') && places.some((p) => p.kind === 'none'), 'control: there are both kinds');
  const seen = { end: 0, none: 0 };
  for (const area of ['identity', ...new Set(places.map((p) => p.area))]) for (const p of places) {
    const r = reads(V, circle(['bereich:' + area]), p);
    assert.equal(r.sheet, r.file, area + ' ' + p.area + '.' + p.field + ': sheet and file say the same');
    if (p.area !== area) assert.equal(r.file, false, area + ' does not get ' + p.area + '.' + p.field);
    else if (r.file) seen[p.kind]++;
  }
  assert.ok(seen.end > 0 && seen.none > 0, 'the area itself carries them: ' + JSON.stringify(seen));
});

test('[Circle·Sheet] what is left out, taken back or protected is in neither; a wide part carries all but what is left out', async () => {
  const { V, d, places } = await filled(), wide = V.empfaengerBausteineAlle().find((b) => b.weit).id;
  for (const kind of ['end', 'none']) {
    const p = places.find((x) => x.kind === kind && reads(V, circle(['bereich:' + x.area]), x).file);
    const part = ['bereich:' + p.area], out = { ausnahmen: [p.area + '.' + p.field] };
    assert.deepEqual(reads(V, circle(part, out), p), { sheet: false, file: false }, kind + ': left out');
    assert.deepEqual(reads(V, circle([wide]), p), { sheet: true, file: true }, kind + ': wide');
    assert.deepEqual(reads(V, circle([wide], out), p), { sheet: false, file: false }, kind + ': wide, left out');
    d.sensibelFelder[p.area][p.field] = true;
    assert.deepEqual(reads(V, circle(part), p), { sheet: false, file: false }, kind + ': taken back');
    d.sensibelFelder[p.area][p.field] = false;
  }
});

test('[Circle·Sheet·File] the name of a file that the part does not carry is not on the sheet', async () => {
  const { V, d } = await filled();
  const file = (id, name, sensibel) => ({ id, beschriftung: name, bereich: 'identity', mime: 'image/png', inhalt: 'data:image/png;base64,AA==', sensibel });
  d.mappe = [file('m1', 'ANGABE-GESCHUETZT', true), file('m2', 'ANGABE-OFFEN', false)];
  const sheet = (ref) => { d.sektoren.identity.profilePhotoCoverPage = { ref }; return JSON.stringify(V.empfaengerPdfModell(circle(['bereich:identity'])).modell); };
  assert.ok(sheet('m2').includes('ANGABE-OFFEN'), 'control: a file that goes along is named');
  assert.ok(!sheet('m1').includes('ANGABE-GESCHUETZT'));
});

test('[Circle·Sheet·Names] a field that is left out leaves neither its date nor its name in the file, and the register stays outside', async () => {
  const { V, places } = await filled();
  const file = (c) => V.empfaengerPdfModell(c).zuschnitt;
  const fields = (z) => ['sektoren', 'ausdruecklichKeine', 'feldGueltigkeit'].flatMap((k) => Object.entries(z[k] || {}).flatMap(([a, f]) => Object.keys(f || {}).map((x) => a + '.' + x)));
  let carried = 0;
  for (const p of places) {
    const name = p.area + '.' + p.field, part = ['bereich:' + p.area], whole = file(circle(part)), without = file(circle(part, { ausnahmen: [name] }));
    if (fields(whole).includes(name)) carried++;
    for (const z of [whole, without]) assert.equal(z.feldGueltigkeit, undefined, name + ': the register stays outside');
    assert.ok(!fields(without).includes(name), name + ' is named');
    assert.ok(!JSON.stringify(without).includes(p.date), name + ': its date is there');
    // The name of the person stands in every part: it is the heading of the sheet.
    assert.deepEqual(fields(whole).filter((x) => !x.startsWith(p.area + '.') && x !== 'identity.givenName'), [], name + ': a field of another area is named');
  }
  assert.ok(carried > 0, 'control: without the exception the field is there');
});

test('[Circle·Sheet·Red proof] looked up in the open depot, the sheet says explicitly none for a field that is left out and not in the file', async () => {
  const changed = (o) => changedCore('function _shownDepot() { return _drawnDepot || data; }', 'function _shownDepot() { return data; }', (c) => ladeKern({ ...o, ...c }));
  const { V, places } = await filled(changed), left = (p) => reads(V, circle(['bereich:' + p.area], { ausnahmen: [p.area + '.' + p.field] }), p);
  const found = places.filter((p) => p.kind === 'none' && reads(V, circle(['bereich:' + p.area]), p).file).map(left);
  assert.ok(found.length > 0, 'control: there are such fields');
  assert.ok(found.every((r) => !r.file) && found.some((r) => r.sheet));
});
