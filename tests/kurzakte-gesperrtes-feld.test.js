'use strict';
/* The patient summary without release of the sensitive details: what a locked field holds must not change the file. Every field of every area is locked on its own
   and filled with different contents, everything else is released; the two files must be the same. The same fields unlocked show that they reach the summary. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { wurzelIstOeffentlich } = require('../tools/lib/wurzel-kopfzeile.js');

const NOW = new Date('2026-12-01T10:00:00Z');
const copy = (x) => JSON.parse(JSON.stringify(x));
const { V } = ladeKern({ zusatzBindungen: ['MENSCHEN_REGISTER_FELD'] });
const FIELDS = V.bereicheAlle().flatMap((b) => (b.sektionen || []).flatMap((s) => (s.felder || []).map((f) => ({ area: b.id, f }))));
const PERSON_FIELDS = V.__zusatz.MENSCHEN_REGISTER_FELD.unterFelder.filter((u) => u.id !== 'nichtMitgeben');
const CODED = new Set(['chronicConditionsDiagnoses', 'medicationOngoing', 'allergiesMedicationFoodOther']);
const options = (f) => (f.optionen || []).map((o) => (o && typeof o === 'object' ? o.wert : o)).filter((w) => w != null && w !== '');

function contents(f) {
  if (CODED.has(f.id)) return [[{ text: 'Marke A' }], [{ text: 'Marke B' }]];
  const o = options(f);
  if (f.typ === 'datum') return ['1961-04-17', '1962-05-18'];
  if (f.typ === 'checkbox') return [true, false];
  if (f.typ === 'auswahl') return o.includes('ja') ? ['ja', ...o.filter((x) => x !== 'ja')] : o;
  if (f.typ === 'mehrfachauswahl') return [[o[0]], [o[1] || 'x']];
  if (f.typ === 'ref') return [{ ref: 'p1' }, { ref: 'p2' }];
  if (f.typ === 'refMehrfach') return [[{ ref: 'p1' }], [{ ref: 'p2' }]];
  return ['Marke A ' + f.id, 'Marke B ' + f.id];
}
const instrumentsOf = (f) => options((f.unterFelder || []).find((u) => u.id === 'instrument') || {});
function depot() {
  const d = { menschen: ['p1', 'p2'].map((id) => ({ id, name: 'Name ' + id, givenName: 'Vor ' + id, familyName: 'Nach ' + id, tel: '030 ' + id, email: id + '@example.org', beziehung: 'Freund ' + id })), sektoren: {}, sensibelFelder: {}, mappe: [] };
  for (const { area, f } of FIELDS) {
    const held = d.sektoren[area] = d.sektoren[area] || {}, free = d.sensibelFelder[area] = d.sensibelFelder[area] || {};
    free[f.id] = false;
    if (f.typ !== 'liste') { held[f.id] = contents(f)[0]; continue; }
    const kinds = instrumentsOf(f);
    held[f.id] = (kinds.length ? kinds : [null]).map((kind, i) => ({ id: 'r' + i, ...Object.fromEntries((f.unterFelder || []).map((u) => [u.id, contents(u)[0]])), ...(kind ? { instrument: kind } : {}) }));
    for (const u of f.unterFelder || []) for (const kind of ['*', ...kinds]) free['liste:' + f.id + ':' + kind + ':' + u.id] = false;
  }
  return d;
}
/* The file without what every run makes anew: the identifiers, numbered in order. */
function written(d) {
  V.setData(copy(d));
  const seen = new Map();
  return JSON.stringify(V.fhirIpsBundle(NOW, { sensibel: false, sprache: 'de' })).replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (x) => { if (!seen.has(x)) seen.set(x, 'U' + seen.size); return seen.get(x); });
}
/* One way in: `set` fills the field, `lock` holds it back. */
function ways(base) {
  const out = [];
  for (const { area, f } of FIELDS) {
    const lock = (d) => { d.sensibelFelder[area][f.id] = true; };
    if (f.typ !== 'liste') { out.push({ name: area + '.' + f.id, values: contents(f), set: (d, x) => { d.sektoren[area][f.id] = x; }, locks: [lock] }); continue; }
    base.sektoren[area][f.id].forEach((row, i) => {
      for (const u of (f.unterFelder || []).filter((x) => x.id !== 'instrument')) {
        const key = 'liste:' + f.id + ':' + (row.instrument || '*') + ':' + u.id;
        out.push({ name: area + '.' + f.id + '[' + (row.instrument || '') + '].' + u.id, values: contents(u), set: (d, x) => { d.sektoren[area][f.id][i][u.id] = x; },
          locks: [lock, (d) => { d.sensibelFelder[area][key] = true; }] });
      }
    });
  }
  return out;
}
const differs = (way, base, lock) => new Set(way.values.map((x) => { const d = copy(base); way.set(d, x); if (lock) lock(d); return written(d); })).size > 1;

test('[Kurzakte·Gesperrt] kein Feld geht gesperrt in die Kurzakte: jedes Feld einzeln, mit jedem Inhalt', () => {
  const base = depot(), reach = ways(base).filter((w) => w.values.length > 1 && differs(w, base));
  const names = reach.map((w) => w.name);
  for (const n of ['identity.birthDate', 'identity.maritalStatus', 'people.spouseOrCivilPartner', 'health.allergiesMedicationFoodOther', 'health.vaccinations[].vaccine',
    // The invented sentence of the public counterpart has no place for the storage location; there the persons show that the row is written.
    'advanceCare.provisionInstruments[enduring-power-of-attorney].' + (wurzelIstOeffentlich(path.join(__dirname, '..')) ? 'authorizedPersons' : 'storageLocation')]) assert.ok(names.includes(n), n + ' steht freigegeben in der Kurzakte (Positivkontrolle)');
  assert.deepEqual(reach.filter((w) => w.locks.some((lock) => differs(w, base, lock))).map((w) => w.name), []);
});

test('[Kurzakte·Gesperrt] eine Vertretung trägt kein Kontaktfeld, das sensibel ist, und keines einer privaten Person', () => {
  const base = depot(), seen = [];
  for (const u of PERSON_FIELDS.filter((x) => x.id !== 'name')) {   // the name goes with the field that names the person
    const way = { values: u.typ === 'datum' ? ['1970-01-01', '1971-02-02'] : (options(u).length > 1 ? options(u) : ['Marke A', 'Marke B']), set: (d, x) => { d.menschen[0][u.id] = x; } };
    const before = u.sensibel;
    try {
      u.sensibel = false;
      if (!differs(way, base)) continue;
      seen.push(u.id);
      assert.equal(differs(way, base, (d) => { d.menschen[0].nichtMitgeben = true; }), false, u.id + ' einer privaten Person');
      u.sensibel = true;
      assert.equal(differs(way, base), false, u.id + ' ist sensibel');
    } finally { u.sensibel = before; }
  }
  assert.ok(seen.includes('tel') && seen.includes('email'), 'Positivkontrolle: ' + seen.join());
});
