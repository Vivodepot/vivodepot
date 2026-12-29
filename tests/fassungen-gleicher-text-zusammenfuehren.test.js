'use strict';
/* Merging two versions of one depot: both changed the same field and the two contents read the same, but differ (finding
   ZUSAMMENFUEHREN-GLEICHER-TEXT-ANDERER-INHALT, 26.12.2026, HOCH). The content of the other version was dropped without a question. Now the codes of
   both stay without a question (every case: codes-united-without-question.test.js), and for another person of the same name the dialog asks, nothing is
   chosen beforehand, and the difference stands there in words, never as a code (decision of 07.10.2026). Measured at fields of the catalogue. All details are invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const PW = 'gleicher-text-pw';
const COPY = (x) => JSON.parse(JSON.stringify(x));
// The code is in no list, so the text is what the person reads, whatever the code says.
const chip = (code, more) => Object.assign({ text: 'Prüfstoff' }, code ? { code: { system: 'urn:pruef-system', code } } : {}, more);

async function common() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Anna');
  return COPY(await V.depotSerialisieren());
}
// `value` is written on the way of the app, so each version has a chain of its own since the fork.
async function version(state, [area, field], value, persons, load = ladeKern) {
  const k = load({ zusatzBindungen: ['flowFassungenDialog'] }), { V } = k;
  await V.depotLaden(COPY(state), PW);
  V.inhaberAkteurEtablieren();
  for (const p of persons || []) V.getData().menschen.push(p);
  V.sektorFeldSetzen(area, field, value);
  return k;
}
function compared(alt, neu, [area, field], options) {
  const { V } = neu, v = V.fassungenVergleichen(COPY(alt.V.getData()), V.getData());
  let html = '', confirm = null;
  V.ui.modal = (m) => { html = m.koerperHTML; confirm = m; };
  V.__zusatz.flowFassungenDialog(v, () => {}, options);
  const line = (html.match(/<li>[\s\S]*?<\/li>/g) || []).find((l) => l.includes('data-e="' + area + '/' + field + '"')) || '';
  return { v, row: v.konflikte.find((z) => z.sektorId === area && z.feldId === field), line, text: line.replace(/<select[\s\S]*<\/select>/, '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').trim(), confirm };
}
const CODED = ['health', 'allergiesMedicationFoodOther'], REF = ['people', 'spouseOrCivilPartner'], KIM = (id, more) => Object.assign({ id, name: 'Kim Muster' }, more), TEXT = ['identity', 'email'];

test('[Same text] another code, a code on one side only, one more code: no question in either direction, and every code of both stays', async () => {
  const state = await common(), [area, field] = CODED, more = { weitereCodes: [{ system: 'urn:pruef-weitere', code: 'Q-7' }] };
  for (const [a, b] of [[chip('P-1'), chip('P-2')], [chip('P-2'), chip()], [chip('P-2', more), chip('P-2')]]) {
    for (const [x, y] of [[a, b], [b, a]]) {
      const alt = await version(state, CODED, [x]), neu = await version(state, CODED, [y]), { v, row, line } = compared(alt, neu, CODED);
      assert.deepEqual([row, line], [undefined, ''], JSON.stringify([x, y]));
      neu.V.fassungenZusammenfuehren(v, {});
      const kept = COPY(neu.V.getData().sektoren[area][field]), codes = (e) => [e.code, ...(e.weitereCodes || [])].filter(Boolean).map((c) => c.code);
      assert.equal(kept.length, 1);
      assert.deepEqual(codes(kept[0]).sort(), [...new Set([...codes(x), ...codes(y)])].sort());
    }
  }
});
test('[Same text·side] the text stands on both sides, the addition on the side of the file, whichever side that is', async () => {
  const state = await common(), alt = await version(state, REF, { ref: 'p1' }, [KIM('p1')]), neu = await version(state, REF, { ref: 'p2' }, [KIM('p2')]);
  const { STRINGS } = neu.V, addition = new RegExp('Kim Muster["“] \\(' + STRINGS.importOtherPerson + '\\)');
  const second = compared(alt, neu, REF).text;
  assert.ok(second.endsWith('(' + STRINGS.importOtherPerson + ')') && second.lastIndexOf(STRINGS.fassungenDateiLabel) > second.indexOf('Kim Muster'), second);
  const { text } = compared(alt, neu, REF, { altLabel: STRINGS.fassungenDateiLabel, neuLabel: STRINGS.fassungenGeraetLabel, fileFirst: true });
  const [file, device] = text.split(' · ');
  assert.match(file, addition);
  assert.match(device, /Kim Muster["“]$/);
});
test('[Same text·person] another person of the same name: the detail that tells them apart stands on its side', async () => {
  const state = await common();
  const alt = await version(state, REF, { ref: 'p1' }, [KIM('p1', { birthDate: '1961-04-03' })]), neu = await version(state, REF, { ref: 'p2' }, [KIM('p2', { birthDate: '1988-11-20' })]);
  const { row, text } = compared(alt, neu, REF);
  assert.ok(row);
  assert.match(text, /Kim Muster["“] \(Geburtsdatum: 03\.04\.1961\).*Kim Muster["“] \(Geburtsdatum: 20\.11\.1988\)/);
});
test('[Same text·same content] the same content, written on both devices: no question', async () => {
  for (const [place, value, persons] of [[CODED, [chip('P-2')]], [TEXT, 'kim@beispiel.example'], [REF, { ref: 'p1' }, [{ id: 'p1', name: 'Kim Muster' }]]]) {
    const state = await common();
    const { v } = compared(await version(state, place, value, persons), await version(state, place, COPY(value), persons), place);
    assert.deepEqual(v.konflikte.map((z) => z.feldId), []);
  }
});

test('[Same text·Red proof] compared by the text only, another person of the same name is not asked', async () => {
  const changed = (o) => changedCore('&& !_namesAnother(neuWert, altWert) && !_namesAnother(altWert, neuWert)) {', ') {', (c) => ladeKern({ ...o, ...c }));
  const state = await common(), alt = await version(state, REF, { ref: 'p1' }, [KIM('p1')]), neu = await version(state, REF, { ref: 'p2' }, [KIM('p2')], changed);
  assert.equal(compared(alt, neu, REF).row, undefined);
});
