'use strict';
/* The dialog for two versions of one depot asks for a choice, and each answer names the version it takes (finding FASSUNGEN-WAHL-OHNE-SEITE,
   27.12.2026). Before, a tick stood in front of both contents and nothing said that it takes the file; without a tick the content of the file was gone.
   A real conflict has no answer beforehand (U2-ADR-165): the dialog does not close until the person has chosen. Where a rule decides (emptied loses
   against changed), its answer is shown and can be changed. All details are invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const PW = 'wahl-nennt-die-seite-pw';
const COPY = (x) => JSON.parse(JSON.stringify(x));
const AREA = 'identity', FIELD = 'email', KEY = AREA + '/' + FIELD;

async function common() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Anna');
  V.sektorFeldSetzen(AREA, FIELD, 'anfang@beispiel.example');
  V.institutionHinzufuegen({ name: 'Praxis Beispiel', tel: '030 0' });
  return COPY(await V.depotSerialisieren());
}
async function version(state, write, load = ladeKern) {
  const k = load({ zusatzBindungen: ['flowFassungenDialog'] });
  await k.V.depotLaden(COPY(state), PW);
  k.V.inhaberAkteurEtablieren();
  write(k.V);
  return k;
}
/* The dialog as a person uses it: every question with its text and its answers; `answer(question)` returns the value chosen, undefined leaves it. */
async function asked(file, device, load) {
  const state = await common(), alt = await version(state, file), neu = await version(state, device, load), { V } = neu, { STRINGS } = V;
  const compared = V.fassungenVergleichen(COPY(alt.V.getData()), V.getData());
  let modal = null, taken = null, closed = 0;
  const toasts = [];
  V.ui.modal = (m) => { modal = m; };
  V.ui.toast = (t) => { toasts.push(t); };
  V.__zusatz.flowFassungenDialog(compared, (w) => { taken = w; }, { altLabel: STRINGS.fassungenDateiLabel, neuLabel: STRINGS.fassungenGeraetLabel, fileFirst: true });
  const plain = (h) => h.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').trim();
  const questions = (modal.koerperHTML.match(/<li>[\s\S]*?<\/li>/g) || []).map((line) => ({
    line, key: (/data-[ef]="([^"]*)"/.exec(line) || [])[1], text: plain(line.replace(/<select[\s\S]*<\/select>/, '')),
    answers: [...line.matchAll(/<option value="([^"]*)"( selected="")?>([^<]*)<\/option>/g)].map(([, value, on, label]) => ({ value, on: !!on, label })),
  }));
  const press = (answer) => {
    const boxes = questions.filter((q) => q.answers.length).map((q) => ({ value: answer(q) || (q.answers.find((a) => a.on) || q.answers[0]).value, getAttribute: () => q.key, focus() {} }));
    neu.document.getElementById('modal-inhalt').querySelectorAll = (what) => (what === '.f-offen' ? boxes : []);
    modal.onPrimaer(() => { closed++; });
    return { taken, closed, toasts };
  };
  return { V, STRINGS, compared, questions, press, of: (key) => questions.find((q) => q.key.startsWith(key)) };
}
const mail = (value) => (V) => V.sektorFeldSetzen(AREA, FIELD, value);

test('[Versions·Choice] both changed one field: both contents stand there, each answer names its version, none is chosen', async () => {
  const { STRINGS, of } = await asked(mail('datei@beispiel.example'), mail('geraet@beispiel.example')), q = of(KEY);
  assert.match(q.text, /datei@beispiel\.example.*geraet@beispiel\.example/);
  assert.deepEqual(q.answers, [{ value: '', on: false, label: STRINGS.auswahlPlatzhalter }, { value: 'alt', on: false, label: STRINGS.fassungenDateiLabel },
    { value: 'neu', on: false, label: STRINGS.fassungenGeraetLabel }]);
  assert.doesNotMatch(q.line, /type="checkbox"/);
});

test('[Versions·Choice] without an answer the dialog stays open and nothing is merged; with one, that version stands in the depot', async () => {
  for (const [value, wanted] of [['', null], ['alt', 'datei@beispiel.example'], ['neu', 'geraet@beispiel.example']]) {
    const { V, STRINGS, compared, press } = await asked(mail('datei@beispiel.example'), mail('geraet@beispiel.example'));
    const { taken, closed, toasts } = press(() => value);
    if (!wanted) { assert.deepEqual([taken, closed, toasts], [null, 0, [STRINGS.feldFehlerAuswahl]]); continue; }
    assert.equal(closed, 1);
    V.fassungenZusammenfuehren(compared, taken);
    assert.equal(V.getData().sektoren[AREA][FIELD], wanted);
  }
});

test('[Versions·Choice·Rule] emptied on one side, changed on the other: the changed content is chosen beforehand, visibly, and the person can turn it round', async () => {
  for (const [file, device, preset, turned] of [['', 'geraet@beispiel.example', 'neu', 'alt'], ['datei@beispiel.example', '', 'alt', 'neu']]) {
    const { of, press } = await asked(mail(file), mail(device));
    assert.deepEqual(of(KEY).answers.filter((a) => a.on).map((a) => a.value), [preset]);
    assert.equal(press(() => undefined).taken[KEY], preset);
    assert.equal(press(() => turned).taken[KEY], turned);
  }
});

test('[Versions·Choice·Entry] an entry that both versions changed: the same choice, nothing beforehand', async () => {
  const tel = (value) => (V) => { V.getData().institutionen[0].name = 'Praxis ' + value; };
  const { STRINGS, of, press } = await asked(tel('Datei'), tel('Gerät')), q = of('e:institutionen/');
  assert.match(q.text, /Praxis Datei.*Praxis Gerät/);
  assert.deepEqual(q.answers.map((a) => [a.value, a.on, a.label]), [['', false, STRINGS.auswahlPlatzhalter], ['alt', false, STRINGS.fassungenDateiLabel], ['neu', false, STRINGS.fassungenGeraetLabel]]);
  assert.equal(press(() => '').closed, 0);
  assert.equal(press(() => 'alt').taken[q.key], 'alt');
});

test('[Versions·Choice·Only here] an entry of one version only keeps its tick, and the words say what it does', async () => {
  const { STRINGS, of } = await asked(() => {}, (V) => { V.getData().institutionen.push({ id: 'i-neu', name: 'Nur hier' }); }), q = of('e:institutionen/i-neu');
  assert.match(q.line, /type="checkbox" class="f-eintrag"[^>]* checked>/);
  assert.ok(q.text.includes('Nur hier') && q.text.includes(STRINGS.fassungenEintragBehalten), q.text);
});

test('[Versions·Choice·Namesake] two people of the same name, one in each version: each line says what sets the person apart', async () => {
  const kim = (id, birthDate) => (V) => { V.getData().menschen.push({ id, name: 'Kim Muster', birthDate }); };
  const { questions } = await asked(kim('m-file', '1961-04-03'), kim('m-device', '1988-11-20'));
  const lines = questions.filter((q) => q.text.includes('Kim Muster'));
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map((q) => ['03.04.1961', '20.11.1988'].filter((d) => q.text.includes(d))).sort(), [['03.04.1961'], ['20.11.1988']]);
});

test('[Versions·Choice·Namesake] the other one is already in both versions: the new line still says it; without a namesake nothing is added', async () => {
  const add = (id, name, birthDate) => (V) => { V.getData().menschen.push({ id, name, birthDate }); };
  const { questions } = await asked(add('m-one', 'Kim Muster', '1961-04-03'), (W) => { add('m-one', 'Kim Muster', '1961-04-03')(W); add('m-two', 'Kim Muster', '1988-11-20')(W); add('m-three', 'Alex Beispiel', '1970-02-01')(W); });
  const line = (name) => questions.filter((q) => q.text.includes(name)).map((q) => q.text);
  assert.ok(line('Kim Muster').some((t) => t.includes('20.11.1988')), line('Kim Muster').join('|'));
  assert.ok(line('Alex Beispiel').every((t) => !t.includes('01.02.1970')));
  assert.equal(line('Alex Beispiel').length, 1);
});

test('[Versions·Choice·Red proof] without the empty answer in front, the dialog closes with a version that nobody chose', async () => {
  const changed = (o) => changedCore("'<option value=\"\">' + escapeHTML(STRINGS.auswahlPlatzhalter)", "'<option value=\"alt\">' + escapeHTML(altLabel)", (c) => ladeKern({ ...o, ...c }));
  const { press } = await asked(mail('datei@beispiel.example'), mail('geraet@beispiel.example'), changed), { taken, closed } = press(() => undefined);
  assert.deepEqual([closed, taken[KEY]], [1, 'alt']);
});
