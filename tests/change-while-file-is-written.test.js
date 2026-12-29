'use strict';
/* change-while-file-is-written.test.js — finding EINGABE-WAEHREND-DATEISCHREIBEN-GILT-ALS-GESICHERT (2026-12-27)
   A file holds what was in the depot when it was serialized. A change entered after that and before the file is closed is not in it. The core
   nevertheless set the number of unsaved changes to zero: the header called the file current, the automatic writing left the change out and
   closing gave no warning. Where the file is the only place the depot is kept, the change was gone. All data invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const CORE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const PASSWORD = 'probe-passwort-lang-123';
const NEW_PASSWORD = 'probe-passwort-neu-789';
const SUB_PASSWORD = 'probe-passwort-sub-456';
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/* A picker whose files keep what was written. The first close() after hold() waits until it is released: a change made then is entered while
   the file is written. */
function files() {
  const handles = [];
  let gate = null;
  const showSaveFilePicker = async (o) => {
    const h = { name: (o && o.suggestedName) || 'depot-probe.vivodepot', content: null, writes: 0,
      getFile: async () => ({ size: h.content == null ? 0 : h.content.length, text: async () => h.content || '' }),
      createWritable: async () => { const parts = []; return { write: async (b) => { parts.push(typeof b === 'string' ? b : await b.text()); },
        close: async () => { const g = gate; gate = null; if (g) { g.reached(); await g.released; } h.content = parts.join(''); h.writes++; } }; } };
    handles.push(h);
    return h;
  };
  const hold = () => {
    const g = {};
    const reached = new Promise((r) => { g.reached = r; });
    g.released = new Promise((r) => { g.release = r; });
    gate = g;
    return { reached, release: g.release };
  };
  return { handles, hold, options: { showSaveFilePicker, Blob } };
}

const change = (V, value) => V.sektorFeldSetzen('identity', 'telephone', value);   // counts one change itself

/* `core` is empty for the core of the repository, or names a copy of it for the red proof. */
async function start(core, options) {
  const { V } = ladeKern({ ...options, ...core });
  await V.depotAnlegen(PASSWORD);
  V.akteurSelbstErklaeren('Person A');
  return V;
}

async function fileOnly(core, options) {
  const V = await start(core, options);
  assert.equal(V.internerSpeicherModus(), false, 'control: the file is the only place this depot is kept');
  change(V, '0301 000000');
  return V;
}

async function read(text, password) {
  const { V } = ladeKern();
  await V.depotLaden(V.umschlagEntpacken(JSON.parse(V.magicStrippen(text).json)), password);
  return V.getData().sektoren.identity.telephone;
}

/* Runs `then` in the middle of the next encryption, before its result is there. */
function duringNextEncryption(then) {
  const subtle = webcrypto.subtle, original = subtle.encrypt;
  subtle.encrypt = function (...args) { subtle.encrypt = original; then(); return original.apply(subtle, args); };
  return () => { subtle.encrypt = original; };
}

/* What is wrong when one change is not in what was written. Empty = right. */
function notCounted(V) {
  const found = [];
  if (V._ungespeicherteAnzahl() !== 1) found.push('unsaved changes: ' + V._ungespeicherteAnzahl());
  if (V.schliessenWarnungNoetig() !== true) found.push('closing does not warn');
  return found;
}

test('[File·Control] without a change in between the file is current and closing gives no warning', async () => {
  const f = files();
  const V = await fileOnly({}, f.options);
  assert.equal(await V.depotInDateiSichern(), 'datei');
  assert.equal(V._ungespeicherteAnzahl(), 0);
  assert.equal(V.schliessenWarnungNoetig(), false);
  assert.equal(V.saveStatusModell().zustand, 'als-datei');
});

async function whileFileIsWritten(core) {
  const f = files();
  const V = await fileOnly(core, f.options);
  const held = f.hold();
  const saving = V.depotInDateiSichern();
  await held.reached;
  change(V, '0301 999999');
  held.release();
  assert.equal(await saving, 'datei');
  assert.equal(await read(f.handles[0].content, PASSWORD), '0301 000000', 'control: the file does not hold the change');
  const found = notCounted(V);
  if (V.saveStatusModell().zustand !== 'ungespeichert') found.push('header: ' + V.saveStatusModell().zustand);
  if (V.getData().sicherungsStand.aenderungenDanach !== 1) found.push('the backup reminder does not count it');
  if (found.length) return found;
  for (let i = 0; i < 100 && f.handles[0].writes < 2; i++) await pause(200);
  for (let i = 0; i < 50 && V._ungespeicherteAnzahl() > 0; i++) await pause(100);
  if (await read(f.handles[0].content, PASSWORD) !== '0301 999999') found.push('the automatic writing leaves the change out');
  if (V._ungespeicherteAnzahl() !== 0 || V.schliessenWarnungNoetig()) found.push('still unsaved after the automatic writing');
  await pause(V.AUTO_DATEI_SCHREIBEN_ENTPRELLUNG_MS + 1000);
  if (f.handles[0].writes !== 2) found.push('it does not rest: ' + f.handles[0].writes + ' writes');
  return found;
}
test('[File·Change while writing] the change stays unsaved, closing warns, and the next automatic write takes it along', async () => {
  assert.deepEqual(await whileFileIsWritten({}), []);
});

async function afterSaveOnDevice(core) {
  const f = files();
  const V = await fileOnly(core, f.options);
  change(V, '0301 111111'); change(V, '0301 222222');
  const held = f.hold();
  const writing = V.depotHerunterladen();
  await held.reached;
  V.markiereGespeichert();
  change(V, '0301 999999');
  held.release();
  assert.equal(await writing, 'datei');
  return notCounted(V);
}
test('[File·Save on the device in between] a change after it is counted although the number was at zero', async () => {
  assert.deepEqual(await afterSaveOnDevice({}), []);
});

async function whileDownloadIsBuilt(core) {
  const V = await fileOnly(core, { Blob });
  const stop = duringNextEncryption(() => change(V, '0301 999999'));
  try { assert.equal(await V.depotHerunterladen(), 'download'); } finally { stop(); }
  assert.equal(V.saveStatusModell().zustand, 'unbestaetigt', 'control: the question is open');
  V.bestaetigeDateiAngekommen();
  return notCounted(V);
}
test('[File·Download] "yes, it arrived" is about the changes that were in the download', async () => {
  assert.deepEqual(await whileDownloadIsBuilt({}), []);
});

async function whileDeviceIsWritten(core) {
  const V = await start(core, { indexedDB: createIdbMock(), location: HOSTED });
  assert.equal(V.internerSpeicherModus(), true, 'control');
  await V.depotInternSichern({ still: true });
  assert.equal(V._ungespeicherteAnzahl(), 0, 'control: everything is saved');
  const stop = duringNextEncryption(() => change(V, '0301 999999'));
  let open;
  try { assert.equal(await V.depotInternSichern({ still: true }), 'intern'); open = V._ungespeicherteAnzahl(); } finally { stop(); }
  if (open !== 1) return ['unsaved changes: ' + open];
  for (let i = 0; i < 50 && V._ungespeicherteAnzahl() > 0; i++) await pause(100);
  return V._ungespeicherteAnzahl() === 0 ? [] : ['its own save on the device leaves the change out'];
}
test('[Device·Change while writing] a change entered while the device is written is not called saved', async () => {
  assert.deepEqual(await whileDeviceIsWritten({}), []);
});

async function whileSubDepotIsSealed(core) {
  const f = files();
  const V = await start(core, f.options);
  const main = V.getData();
  const entry = await V.subDepotAnlegen({ bezeichnung: 'Depot Lena', inhaberin: 'Lena', verwaltungsTyp: 'verwaltet' }, SUB_PASSWORD);
  await V.subDepotVertrauenOeffnen(entry.depotUUID, SUB_PASSWORD);
  V.subKontextBetreten(entry.depotUUID);
  change(V, '0301 000000');
  const stop = duringNextEncryption(() => change(V, '0301 999999'));
  try { assert.equal(await V.depotInDateiSichern({ ohneToast: true }), 'datei'); } finally { stop(); }
  const found = notCounted(V);
  if (main.sicherungsStand.aenderungenDanach !== 1) found.push('the backup reminder does not count it');
  return found;
}
test('[Sub-depot] a change entered while the sub-depot is sealed stays unsaved', async () => {
  assert.deepEqual(await whileSubDepotIsSealed({}), []);
});

async function whileOwnFileIsWritten(core) {
  const f = files();
  const V = await start(core, f.options);
  const { depotUUID } = await V.subDepotAnlegen({ bezeichnung: 'Depot Lena', inhaberin: 'Lena', verwaltungsTyp: 'verwaltet' }, SUB_PASSWORD);
  const entry = () => V.ankerDaten().verwalteteDepots.find((x) => x.depotUUID === depotUUID);
  const edit = async (value) => {
    await V.subDepotVertrauenOeffnen(depotUUID, SUB_PASSWORD);
    V.subKontextBetreten(depotUUID);
    V.sektorFeldSetzen('identity', 'telephone', value);
    await V.subKontextVerlassen();
  };
  assert.equal(await V.kindDateiEinrichten(depotUUID, 'datei'), 'geschrieben');
  assert.equal(V.kindDateiVeraltet(entry()), false, 'control: just written');
  await edit('0301 000000');
  const held = f.hold();
  const writing = V.kindDateiAktualisieren(depotUUID);
  await held.reached;
  await edit('0301 999999');
  held.release();
  assert.equal(await writing, 'geschrieben');
  assert.equal(await read(f.handles[0].content, SUB_PASSWORD), '0301 000000', 'control: the file holds the earlier state');
  return V.kindDateiVeraltet(entry()) ? [] : ['its own file counts as current'];
}
test('[Sub-depot·Own file] a file of its own does not count as current when the sub-depot was sealed anew while it was written', async () => {
  assert.deepEqual(await whileOwnFileIsWritten({}), []);
});

async function whilePasswordIsChanged(core) {
  const f = files();
  const V = await fileOnly(core, f.options);
  const held = f.hold();
  const changing = V.passwortWechselDurchfuehren(PASSWORD, NEW_PASSWORD);
  await held.reached;
  change(V, '0301 999999');
  held.release();
  await changing;
  assert.equal(await read(f.handles[0].content, NEW_PASSWORD), '0301 000000', 'control: the file does not hold the change');
  return notCounted(V);
}
test('[Password] a change entered while the depot is written under the new password stays unsaved', async () => {
  assert.deepEqual(await whilePasswordIsChanged({}), []);
});

/* Red proof: a core that takes every change for written, and one that looks at the envelope only after the file is written. */
test('[File·Rot-Beweis] a core that does not ask what came after the start of the writing falls through in every case', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'change-while-written-'));
  try {
    const copy = (name, now, then) => {
      assert.equal(CORE.split(now).length, 2, 'the place stands once in the core: ' + now);
      const file = path.join(folder, name + '.html');
      fs.writeFileSync(file, CORE.replace(now, () => then));
      return { htmlPfad: file, backen: true };
    };
    const everythingWritten = copy('count', 'return Math.max(0, _changeCount - mark);', 'return 0;');
    for (const violations of [whileFileIsWritten, afterSaveOnDevice, whileDownloadIsBuilt, whileDeviceIsWritten, whileSubDepotIsSealed, whilePasswordIsChanged]) {
      assert.notDeepEqual(await violations(everythingWritten), [], violations.name);
    }
    assert.notDeepEqual(await whileOwnFileIsWritten(copy('stand', 'e.kindDatei.stand = written;', 'e.kindDatei.stand = kindDateiStand(e.umschlag);')), []);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

/* The class: who calls a depot saved has to say which changes were written. Only where the depot was just opened from the file is there none
   to miss. A new call without the count is a finding. */
const JUST_OPENED = ['konfliktWaehleDatei', 'cryptoOverlayOeffnen'];
function callsWithoutCount(source) {
  const found = [];
  let inside = '';
  for (const line of source.split('\n')) {
    const head = /^\s*(?:async )?function (\w+)/.exec(line);
    if (head) { inside = head[1]; if (/^markiere/.test(inside)) continue; }
    const code = line.replace(/\/\/.*$/, '');
    if (/^\s*(?:\/?\*|\/\/)/.test(line)) continue;
    if (/\b(?:markiereGespeichert|markiereAlsDateiGesichert|markiereDateiSicherungUnbestaetigt)\(/.test(code) && !/\b(?:mark|_writtenChangeCount)\)/.test(code)) found.push(inside);
  }
  return found;
}

test('[File·Class] every place that calls the depot saved names the changes that were written', () => {
  const found = callsWithoutCount(CORE);
  assert.deepEqual(found.filter((name) => !JUST_OPENED.includes(name)), []);
  assert.deepEqual(found, JUST_OPENED, 'each exception still stands in the core, once');
  assert.deepEqual(callsWithoutCount('async function save() {\n  await write();\n  markiereGespeichert();\n}'), ['save'], 'a call without the count is found');
});

module.exports = { PROBEN: [
  { fuer: '[File·Change while writing] the change stays unsaved, closing warns, and the next automatic write takes it along', diskriminante: whileFileIsWritten },
  { fuer: '[File·Class] every place that calls the depot saved names the changes that were written', diskriminante: callsWithoutCount },
] };
