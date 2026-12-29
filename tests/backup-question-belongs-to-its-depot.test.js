'use strict';
/* backup-question-belongs-to-its-depot.test.js — finding FALSCHES-DEPOT-GILT-ALS-GESICHERT (2026-12-27)
   After a download the header asks whether the file arrived. The question outlived the depot it was about: after closing A and opening B in the
   same tab, "yes" marked B as backed up, although the file held A, and the reminder for B stayed silent. With a sub-depot open, the answer
   was written into the sub-depot instead of the main one. All data invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');
const { createIdbMock } = require('./idb-mock.js');

const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const PASSWORD = 'probe-passwort-lang-123';
const SUB_PASSWORD = 'probe-passwort-sub-456';
const NO_COPY = 'noch keine';

async function start(name, more = {}, load = ladeKern) {
  const { V } = load({ indexedDB: createIdbMock(), location: HOSTED, zusatzBindungen: ['sicherungskopieStandSatz'], ...more });
  await V.depotAnlegen(PASSWORD);
  V.akteurSelbstErklaeren(name);
  return V;
}

test('[Backup·Next depot] the question and the date of the download end with the depot they are about', async () => {
  const V = await start('Person A');
  V.markiereDateiSicherungUnbestaetigt();
  assert.equal(V.saveStatusModell().zustand, 'unbestaetigt', 'control: the question is open for A');
  assert.notEqual(V.__zusatz.sicherungskopieStandSatz(NO_COPY), NO_COPY, 'control: A names its download');
  V._depotSpeicherZuruecksetzen();
  await V.depotAnlegen(PASSWORD);
  V.akteurSelbstErklaeren('Person B');
  assert.notEqual(V.saveStatusModell().zustand, 'unbestaetigt');
  assert.equal(V.__zusatz.sicherungskopieStandSatz(NO_COPY), NO_COPY, 'no download of A is named in B');
});

test('[Backup·Sub-depot] "yes, it arrived" with a sub-depot open is written into the main depot, not into the sub-depot', async () => {
  const V = await start('Verwalterin');
  const main = V.getData();
  const entry = await V.subDepotAnlegen({ bezeichnung: 'Depot Lena', inhaberin: 'Lena', verwaltungsTyp: 'verwaltet' }, SUB_PASSWORD);
  await V.subDepotVertrauenOeffnen(entry.depotUUID, SUB_PASSWORD);
  V.subKontextBetreten(entry.depotUUID);
  assert.equal(V.imSubKontext(), true);
  V.markiereDateiSicherungUnbestaetigt();
  V.bestaetigeDateiAngekommen();
  assert.ok(main.sicherungsStand && main.sicherungsStand.letzteDateiIso, 'the main depot knows its copy');
  assert.ok(!(V.getData().sicherungsStand && V.getData().sicherungsStand.letzteDateiIso), 'the sub-depot does not claim one');
});

/* A file whose close() waits until it is released: only this way does the writing really end after the change of depot. */
function heldFile() {
  const gate = {};
  const reached = new Promise((r) => { gate.reached = r; });
  const released = new Promise((r) => { gate.release = r; });
  const handle = { name: 'depot-probe.vivodepot', createWritable: async () => ({ write: async () => {}, close: async () => { gate.reached(); await released; } }) };
  return { reached, release: gate.release, options: { showSaveFilePicker: async () => handle, Blob } };
}

test('[Backup·Still writing] a file that is finished after the change of depot says nothing about the next one', async () => {
  const same = heldFile();
  const V1 = await start('Person A', same.options);
  const first = V1.depotHerunterladen();
  await same.reached; same.release();
  assert.equal(await first, 'datei');
  assert.ok(V1.getData().sicherungsStand && V1.getData().sicherungsStand.letzteDateiIso, 'control: without a change A knows its copy');

  const held = heldFile();
  const V2 = await start('Person A', held.options);
  const writing = V2.depotHerunterladen();
  await held.reached;
  V2._depotSpeicherZuruecksetzen();
  await V2.depotAnlegen(PASSWORD);
  V2.akteurSelbstErklaeren('Person B');
  const before = V2.saveStatusModell().zustand;
  held.release();
  assert.equal(await writing, null, 'no caller hears of a finished backup');
  assert.ok(!(V2.getData().sicherungsStand && V2.getData().sicherungsStand.letzteDateiIso), 'B claims no copy');
  assert.equal(V2.saveStatusModell().zustand, before, 'the state shown for B stays as it was');
});

test('[Backup·Whole way] the save button of A ends after the change: the changes in B stay unsaved, no message', async () => {
  const held = heldFile();
  const V = await start('Person A', held.options);
  const saving = V.depotInDateiSichern();
  await held.reached;
  V._depotSpeicherZuruecksetzen();
  await V.depotAnlegen(PASSWORD);
  V.akteurSelbstErklaeren('Person B');
  V.sektorFeldSetzen('identity', 'telephone', '0301 000000');
  V.markiereUngespeichert();
  const open = V._ungespeicherteAnzahl();
  const messages = [];
  V.ui.toast = (text) => { messages.push(text); };
  V.ui.modal = (dialog) => { messages.push(dialog && dialog.titel); };
  held.release();
  await saving;
  assert.ok(open > 0, 'control: B has unsaved changes');
  assert.equal(V._ungespeicherteAnzahl(), open);
  assert.deepEqual(messages, []);
});

async function placeOfB(load) {
  const writes = [0, 0];
  let asked = 0;
  const gate = {};
  const reached = new Promise((r) => { gate.reached = r; });
  const released = new Promise((r) => { gate.release = r; });
  const showSaveFilePicker = async () => {
    const n = asked++;
    if (n === 0) { gate.reached(); await released; }
    return { name: 'depot-' + n + '.vivodepot', createWritable: async () => ({ write: async () => { writes[n]++; }, close: async () => {} }) };
  };
  const V = await start('Person A', { showSaveFilePicker, Blob }, load);
  const writing = V.depotHerunterladen();
  await reached;
  V._depotSpeicherZuruecksetzen();
  await V.depotAnlegen(PASSWORD);
  V.akteurSelbstErklaeren('Person B');
  gate.release();
  await writing;
  assert.deepEqual(writes, [1, 0], 'control: the file of A was written');
  assert.equal(await V.depotHerunterladen(), 'datei');
  return { asked, writes };
}
test('[Backup·Place] a place chosen for A after the change does not become the place of B', async () => {
  const { asked, writes } = await placeOfB();
  assert.equal(asked, 2, 'B asks for its own place');
  assert.deepEqual(writes, [1, 1], 'the file of A is not touched again');
});
test('[Backup·Place·Red proof] kept without a look at the open depot, the place of A becomes the place of B, and B is written over the file of A', async () => {
  const changed = (o) => changedCore('const stillOpen = () => aktuelleDepotUUID === target.depotUUID;', 'const stillOpen = () => true;', (c) => ladeKern({ ...o, ...c }));
  assert.deepEqual(await placeOfB(changed), { asked: 1, writes: [2, 0] });
});

for (const fails of [false, true]) {
  test('[Backup·Password·' + (fails ? 'fails' : 'ends') + '] a change of password for A, over only after the change of depot, leaves B under its own', async () => {
    const gate = {};
    const reached = new Promise((r) => { gate.reached = r; });
    const released = new Promise((r) => { gate.release = r; });
    const close = async () => { gate.reached(); await released; if (fails) throw new Error('disk full'); };
    const handle = { name: 'depot-probe.vivodepot', createWritable: async () => ({ write: async () => {}, close }) };
    const k = ladeKern({ indexedDB: createIdbMock(), location: HOSTED, showSaveFilePicker: async () => handle, Blob });
    const { V } = k;
    await V.depotAnlegen(PASSWORD);
    V.akteurSelbstErklaeren('Person A');
    const change = V.passwortWechselDurchfuehren(PASSWORD, 'probe-passwort-neu-789').then((e) => e, (e) => e);
    await reached;
    V._depotSpeicherZuruecksetzen();
    await V.depotAnlegen(SUB_PASSWORD);
    V.akteurSelbstErklaeren('Person B');
    if (fails) k.document.createElement = () => { throw new Error('no download either'); };
    gate.release();
    const result = await change;
    if (fails) assert.ok(result instanceof Error || /download/.test(String(result && result.message)), 'control: the writing for A failed: ' + result);
    else assert.equal(result, null, 'the change is not reported as done');
    const again = await V.depotLaden(await V.depotSerialisieren(), SUB_PASSWORD);
    assert.ok(JSON.stringify(again).includes('Person B'), 'B opens with its own password');
  });
}

test('[Backup·Password·Locked] A is locked while the new key is derived: no session is open afterwards', async () => {
  let V = null, first = null, locked = 0;
  // The first derivation checks the present password; the one with another salt makes the new key.
  const pbkdf2Beobachten = (alg) => {
    if (!V || alg.name !== 'PBKDF2') return;
    const salt = Buffer.from(alg.salt).toString('hex');
    if (first === null) first = salt;
    else if (salt !== first && !locked) { locked++; V._depotSpeicherZuruecksetzen(); }
  };
  const opened = await start('Person A', { pbkdf2Beobachten });
  V = opened;
  const result = await V.passwortWechselDurchfuehren(PASSWORD, 'probe-passwort-neu-789').then((e) => e, (e) => e);
  assert.equal(locked, 1, 'control: locked in the derivation of the new key');
  assert.equal(result, null);
  assert.equal(V.VdCrypto.sitzungOffen(), false);
});
