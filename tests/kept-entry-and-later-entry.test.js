'use strict';
/* An entry kept from a removed extension and a later one in the same field (27.12.2026, finding GERETTETE-ANGABE-VERDRAENGT-NEUERE, HIGH). When an extension goes,
   what the person entered stays in the file (U2-ADR-168). Entered again and removed again, the earlier entry won and the later one was gone, without a word.
   Now nothing entered is lost, and an extension that comes back brings the entries along at once. Red on the state before the fix. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');

const AREA = 'keptEntryArea';
const MODULE = {
  modulTyp: 'bereich', sprache: 'de', moduleVersion: 1, herkunft: 'kept-entry', anbieterId: 'test/kept',
  bereiche: { [AREA]: { id: AREA, label: 'Kanzlei Probe', icon: 'folder', sektionen: [
    { id: 'head', felder: [{ id: 'chamber', typ: 'text', label: 'Kammer' }, { id: 'place', typ: 'text', label: 'Aktenort' }] } ] } },
};
const values = (d) => ((d.sektoren || {})[AREA] || {});
const note = (d) => String(((d.sektoren || {}).identity || {}).furtherDetails || '');

async function depot(load = ladeKern) {
  const { V } = load();
  await V.depotAnlegen('kept-entry-2026!');
  V.akteurSelbstErklaeren('Test');
  await dock(V);
  return V;
}
async function dock(V) {
  const r = await einlassenSigniert(V, JSON.stringify(MODULE));
  assert.equal(r.angenommen, true, 'precondition: the extension is taken: ' + r.grund);
  V._moduleEinlassWirken(r);
}
const remove = (V) => assert.equal(V.erweiterungEntfernen('bereich', V.eingelasseneModule().find((m) => m.typ === 'bereich').kennung, null), 1);

test('[Kept entry] an extension that comes back brings the entries along at once', async () => {
  const V = await depot();
  V.sektorFeldSetzen(AREA, 'chamber', 'OLD');
  remove(V);
  await dock(V);
  assert.equal(values(V.getData()).chamber, 'OLD');
  assert.equal(V.bereicheVerwaisteAlle().length, 0);
});

test('[Kept entry] an earlier and a later entry in one field are both there: the later one with the extension, the earlier one in the note', async () => {
  const V = await depot(), d = V.getData();
  V.sektorFeldSetzen(AREA, 'chamber', 'NEW');
  V.sektorFeldSetzen(AREA, 'place', '');
  d.bereicheVerwaist = { [AREA]: { chamber: 'OLD', place: 'Cellar' } };   // as an earlier version left it
  d.bereicheVerwaistIdentitaet = { [AREA]: { label: 'Kanzlei Probe', felder: { chamber: 'Kammer', place: 'Aktenort' } } };
  remove(V);
  const now = V.getData();
  assert.deepEqual({ ...now.bereicheVerwaist[AREA] }, { chamber: 'NEW', place: 'Cellar' }, 'an empty field takes nothing away');
  assert.match(note(now), /Kammer: OLD$/);
  assert.equal(((now.sensibelFelder || {}).identity || {}).furtherDetails, true, 'the note is sensitive');
});

test('[Kept entry] the same entry twice adds nothing to the note, and what the person removes from it does not come back', async () => {
  const V = await depot();
  V.sektorFeldSetzen(AREA, 'chamber', 'SAME');
  V.getData().bereicheVerwaist = { [AREA]: { chamber: 'SAME' } };
  remove(V);
  assert.equal(note(V.getData()), '');
  const again = V.depotNormalisieren(JSON.parse(JSON.stringify(V.getData())));
  assert.equal(note(again), '');
  assert.equal(again.bereicheVerwaist[AREA].chamber, 'SAME');
});

test('[Kept entry·Red proof] with the earlier entry in front, the later one is gone', async () => {
  const changed = (o) => changedCore('ziel.bereicheVerwaist[id] = Object.assign({}, former, later);', 'ziel.bereicheVerwaist[id] = Object.assign({}, later, former);', (c) => ladeKern({ ...o, ...c }));
  const V = await depot(changed);
  V.sektorFeldSetzen(AREA, 'chamber', 'NEW');
  V.getData().bereicheVerwaist = { [AREA]: { chamber: 'OLD' } };
  remove(V);
  assert.equal(V.getData().bereicheVerwaist[AREA].chamber, 'OLD');
});
