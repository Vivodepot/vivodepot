'use strict';
/* What a circle receives comes from the depot that is asked for, not from the one that is open (finding FACH-LIEST-SITUATIONEN-AUS-FALSCHEM-DEPOT,
   27.12.2026, HOCH). Saving writes the compartments of every depot in the file. For the details of situations the open depot was read, so saving in
   another depot took them out of the compartment of the main one without a word, and the part carried details of the other person. All details are invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const circle = (part) => ({ id: 'k', name: 'Kreis', bausteine: [part], ausnahmen: [], freigaben: [] });
const COPY = (x) => JSON.parse(JSON.stringify(x));
/* The sheets of the product name details of situations in a wide part only. A narrow part with the same details comes with a sheet of the depot. */
const NARROW = 'eng';
function dockNarrowSheet(V, places) {
  const d = V.getData();
  d.angehoerigenVorlagenModule = [{ modulTyp: 'angehoerigenVorlage', moduleVersion: 1, herkunft: 'probe', sprache: 'de', situationen: { [NARROW]: {
    titel: 'Blatt', icon: 'users', baustein: { id: NARROW, label: 'Kreis', weit: false }, bloecke: [{ id: 'b', titel: 'B', eintraege: places }] } } }];
  V._angehoerigenVorlagenAusDepotAnmelden(d);
}
/* Two depots with a text of their own in every detail of a situation, and every part of a circle that names such details. */
async function twoDepots(load = ladeKern) {
  const { V } = load();
  await V.depotAnlegen('fach-situationen-pw');
  dockNarrowSheet(V, V.empfaengerBausteineAlle().filter((b) => b.weit).flatMap((b) => V.empfaengerBausteinTripel(b.id))
    .filter((e) => e.quelle.startsWith('sit:')).slice(0, 5).map((e) => ({ quelle: e.quelle, feld: e.feld })));
  const open = V.getData(), asked = COPY(open);
  const parts = V.empfaengerBausteineAlle().map((b) => ({ id: b.id, wide: !!b.weit,
    places: V.empfaengerBausteinTripel(b.id).filter((e) => e.quelle.startsWith('sit:')).map((e) => [e.quelle.slice(4), e.feld]) })).filter((p) => p.places.length);
  const fill = (d, mark) => { d.situationen = {}; for (const [s, f] of parts.flatMap((p) => p.places)) (d.situationen[s] || (d.situationen[s] = {}))[f] = mark + f; };
  fill(open, 'OFFEN-'); fill(asked, 'GEFRAGT-');
  /* Marks every detail in one depot as protected (true) or released (false), whatever its definition says. */
  const protect = (d, on) => { d.sensibelFelder = {}; for (const [s, f] of parts.flatMap((p) => p.places)) (d.sensibelFelder['sit:' + s] || (d.sensibelFelder['sit:' + s] = {}))[f] = on; };
  protect(open, false); protect(asked, false);
  return { V, open, asked, parts, protect };
}
const marks = (part) => [...JSON.stringify(part.situationen).matchAll(/(OFFEN|GEFRAGT)-/g)].map((m) => m[1]);

test('[Circle·Situations] the part of another depot carries its details, never those of the open one', async () => {
  const { V, open, asked, parts } = await twoDepots();
  assert.ok(parts.some((p) => p.wide) && parts.some((p) => !p.wide), 'wide and narrow parts name details of situations');
  for (const p of parts) {
    const usual = marks(V.empfaengerZuschnittModell(circle(p.id))), other = marks(V.empfaengerZuschnittModell(circle(p.id), asked));
    assert.ok(usual.length > 0 && usual.every((m) => m === 'OFFEN'), p.id + ': the open depot itself');
    assert.deepEqual(other, usual.map(() => 'GEFRAGT'), p.id);
  }
  open.situationen = {};
  for (const p of parts) {
    assert.ok(marks(V.empfaengerZuschnittModell(circle(p.id), asked)).length > 0, p.id + ': also when the open depot has none');
    assert.deepEqual(marks(V.empfaengerZuschnittModell(circle(p.id))), [], p.id);
  }
});

test('[Circle·Situations·Protection] in a narrow part the mark of the depot that is asked for holds, not the one of the open depot', async () => {
  const { V, open, asked, parts, protect } = await twoDepots();
  assert.ok(parts.some((p) => p.id === NARROW && !p.wide && p.places.length > 1), 'precondition: the narrow part names details of situations');
  for (const p of parts.filter((x) => !x.wide)) {
    const count = () => marks(V.empfaengerZuschnittModell(circle(p.id), asked)).length;
    protect(open, true); protect(asked, false);
    assert.ok(count() > 0, p.id + ': protected only in the open depot');
    protect(open, false); protect(asked, true);
    assert.equal(count(), 0, p.id + ': protected in the depot that is asked for');
  }
});

test('[Circle·Situations·Red proof] read from the open depot, the part of another depot carries details of the open one', async () => {
  const changed = (o) => changedCore("crossRefFeldUndRoh('sit:' + sitId, feld, quelle)", "crossRefFeldUndRoh('sit:' + sitId, feld)", (c) => ladeKern({ ...o, ...c }));
  const { V, asked, parts } = await twoDepots(changed);
  assert.ok(parts.some((p) => marks(V.empfaengerZuschnittModell(circle(p.id), asked)).includes('OFFEN')));
});
