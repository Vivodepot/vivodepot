'use strict';
/* Merging two versions of one depot: the access of a circle of recipients (finding KREIS-ZUGANG-ZUSAMMENFUEHREN, 26.12.2026, HOCH).
   An access that was removed on one device, or whose password was replaced, came back from the older version. Opened is the file written after the
   merge, with the password of the access, as the recipient would. Both orders of opening. `alt` is the other version, `neu` the target. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const PW = 'kreis-zugang-pw';
const P1 = 'Zugang-Erstes-Wolke-Kiesel-2026!', P2 = 'Zugang-Zweites-Wolke-Kiesel-2026!', P3 = 'Zugang-Drittes-Wolke-Kiesel-2026!';
const COPY = (x) => JSON.parse(JSON.stringify(x));
const circle = (V) => V.getData().empfaengerkreise.find((k) => k.id === 'k-1');
const setUp = (pw, until) => (V) => V.empfaengerkreisFachEinrichten(circle(V), pw, undefined, until);
const remove = (V) => V.empfaengerkreisFachEntfernen('k-1');

async function common(prepare) {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Anna');
  V.sektorFeldSetzen('identity', 'telephone', '0301 000000');
  V.getData().empfaengerkreise.push({ id: 'k-1', name: 'Tochter', bausteine: ['notfall'], ausnahmen: [], stand: '2026-12-01T00:00:00.000Z', letzteAusgabe: null });
  if (prepare) await prepare(V);
  return COPY(await V.depotSerialisieren());
}
async function version(state, change, load = ladeKern) {
  const { V } = load();
  await V.depotLaden(COPY(state), PW);
  V.inhaberAkteurEtablieren();
  if (change) await change(V);
  return V;
}
async function opens(V, pw) {
  const written = COPY(await V.depotSerialisierenV4());
  const { V: R } = ladeKern();
  try { await R.depotLaden(written, pw); return true; } catch (_) { return false; }
}
function merge(alt, neu, choice) {
  const v = neu.fassungenVergleichen(COPY(alt.getData()), neu.getData());
  const w = {};
  for (const z of v.eintraege) if (choice && z.art === 'frage') w[z.key] = choice;
  neu.fassungenZusammenfuehren(v, w);
  return v;
}
const hint = (V, names) => V.STRINGS.fassungenKreisZugangHinweis.replace('{namen}', names);
const ORDERS = { 'A into B': (a, b) => [a, b], 'B into A': (a, b) => [b, a] };

for (const [order, pair] of Object.entries(ORDERS)) {
  test('[Access·removed·' + order + '] removed in one version: it stays removed, without a question, and the notice names the circle', async () => {
    const state = await common(setUp(P1));
    const [alt, neu] = pair(await version(state, remove), await version(state));
    const v = merge(alt, neu);
    assert.equal(v.eintraege.filter((z) => z.art === 'frage').length, 0);
    assert.equal(await opens(neu, P1), false, 'the password of the removed access opens the file written afterwards');
    assert.ok(await opens(neu, PW), 'precondition: the file itself opens');
    assert.equal(neu._mergeAccessText(v), hint(neu, 'Tochter'));
  });
  test('[Access·replaced·' + order + '] password replaced in one version: the new one opens, the old one does not', async () => {
    const state = await common(setUp(P1, '2027-01-31'));
    const [alt, neu] = pair(await version(state), await version(state, setUp(P2, '2027-06-30')));
    const v = merge(alt, neu);
    assert.ok(await opens(neu, P2));
    assert.equal(await opens(neu, P1), false);
    assert.equal(circle(neu).giltBis, '2027-06-30', 'the date belongs to the access it was set with');
    assert.equal(neu._mergeAccessText(v), hint(neu, 'Tochter'));
  });
  test('[Access·new·' + order + '] set up in one version only, the other never had one: it opens', async () => {
    const state = await common();
    const [alt, neu] = pair(await version(state), await version(state, setUp(P1)));
    merge(alt, neu);
    assert.ok(await opens(neu, P1));
  });
  test('[Access·undecided·' + order + '] two accesses without a later one: the target keeps its own, never a mixture; one with a time wins over one without', async () => {
    const state = await common(setUp(P1));
    for (const [prepare, winner] of [[(x, y) => { x.fachSeit = y.fachSeit; }, null], [(x) => { delete x.fachSeit; }, P3]]) {
      const x = await version(state, setUp(P2)), y = await version(state, setUp(P3));
      prepare(circle(x), circle(y));
      const [alt, neu] = pair(x, y), expected = winner || (neu === x ? P2 : P3);
      const v = merge(alt, neu);
      for (const p of [P2, P3]) assert.equal(await opens(neu, p), p === expected, p);
      assert.equal(neu._mergeAccessText(v), hint(neu, 'Tochter'));
    }
  });
  for (const choice of ['alt', 'neu']) {
    test('[Access·choice·' + order + '·' + choice + '] the question about the circle never brings a removed access back', async () => {
      const state = await common(setUp(P1));
      const [alt, neu] = pair(await version(state, remove), await version(state, (V) => { circle(V).bausteine = ['notfall', 'pflege']; }));
      const wanted = COPY((choice === 'alt' ? circle(alt) : circle(neu)).bausteine);
      const v = merge(alt, neu, choice);
      assert.equal(v.eintraege.filter((z) => z.art === 'frage').length, 1, 'precondition: the parts of the circle are asked');
      assert.deepEqual([...circle(neu).bausteine], [...wanted], 'the choice holds for the rest of the circle');
      assert.equal(await opens(neu, P1), false);
    });
  }
}
test('[Access·scope] an access for the emergency representation of a spouse never opens more than health, whichever circle is chosen', async () => {
  const state = await common((V) => { circle(V).bausteine = []; });
  const spouse = async (V) => { circle(V).bausteine = ['bereich:health']; await V.empfaengerkreisFachEinrichten(circle(V), P1, undefined, undefined, 'ehegattennotvertretung'); };
  const wide = (V) => { circle(V).bausteine = ['bereich:health', 'notfall']; };
  for (const pair of Object.values(ORDERS)) for (const choice of ['alt', 'neu']) {
    const [alt, neu] = pair(await version(state, spouse), await version(state, wide));
    merge(alt, neu, choice);
    assert.equal(circle(neu).vertretung, 'ehegattennotvertretung');
    assert.deepEqual([...circle(neu).bausteine], ['bereich:health']);
  }
});
test('[Access·same] the same access in two versions loaded apart: no difference, no notice; it still opens', async () => {
  const state = await common(setUp(P1));
  const alt = await version(state), neu = await version(state);
  const v = merge(alt, neu);
  assert.deepEqual(v.eintraege.map((z) => z.key), []);
  assert.equal(neu.fassungenHabenAbweichung(v), false);
  assert.equal(neu._mergeAccessText(v), '');
  assert.ok(await opens(neu, P1));
});
test('[Access·notice] without a question it stands as a message that stays, also if nothing was taken over; with a question in the dialog', async () => {
  for (const [question, removedIn] of [[false, 'neu'], [false, 'alt'], [true, 'neu']]) {
    const state = await common(setUp(P1));
    const alt = await version(state, async (V) => { if (removedIn === 'alt') await remove(V); if (question) V.sektorFeldSetzen('identity', 'email', 'datei@example.org'); });
    const neu = await version(state, async (V) => { if (removedIn === 'neu') await remove(V); if (question) V.sektorFeldSetzen('identity', 'email', 'geraet@example.org'); });
    const toasts = [], dialogs = [], text = hint(neu, 'Tochter');
    neu.ui.toast = (t, art, button) => { toasts.push({ text: String(t), button }); };
    neu.ui.modal = (m) => { dialogs.push(m.koerperHTML); };
    neu._fassungenNachOeffnenPruefen(COPY(alt.getData()), neu._aktuelleDepotUUID());
    for (let i = 0; i < 100 && !toasts.some((t) => t.text === text) && !dialogs.length; i++) await new Promise((r) => setTimeout(r, 20));
    if (question) assert.ok(dialogs.length === 1 && dialogs[0].includes(neu.escapeHTML(text)), 'the dialog says it');
    else {
      const m = toasts.find((t) => t.text === text);
      assert.ok(m, 'the message says it: ' + JSON.stringify(toasts.map((t) => t.text)));
      assert.equal(m.button.bleibt, true);
    }
  }
});

test('[Access·removed·Red proof] united like any other list, the removed access comes back', async () => {
  const changed = (o) => changedCore('vereint: (a, b) => _circlesUnited(a, b) }', "vereint: (a, b) => _listenVereinen(a, b, ['ausnahmen', 'bereichOhne']) }", (c) => ladeKern({ ...o, ...c }));
  const state = await common(setUp(P1)), opened = [];
  for (const pair of Object.values(ORDERS)) {
    const [alt, neu] = pair(await version(state, remove, changed), await version(state, null, changed));
    merge(alt, neu);
    opened.push(await opens(neu, P1));
  }
  assert.ok(opened.includes(true), 'in at least one order of opening');
});
