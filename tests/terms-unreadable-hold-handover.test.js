'use strict';
/* A condition for handovers that is stored but cannot be read holds every handover (2026-12-24, FESTLEGUNG-UNLESBAR-OEFFNET-SPERRE).
   Before, "not readable" counted as "not set": the handover went out, the settings said "none set", and schema step 82 removed the entry.
   All data is invented.
   - [Gate]      both doors every handover goes through (tests/ausgabewege-einordnung.test.js holds that each one calls a door): nothing goes out until the
                 person decides, for three damaged forms, stored at schema 81 and at the schema of today.
   - [Decision]  choose again, lift, cancel: none of them lets the waiting handover out; after lifting, the next one goes through.
   - [Settings]  short state, hint and button name it; the button lifts it.
   - [Log]       an agreement that cannot be read is named in the log.
   - [Kept]      opening and saving leave both entries as they are.
   - [Counter]   nothing stored: straight through as before. Readable: the dialog of the agreement, not this one.
   - [Red proof] a kernel that takes "not readable" for "not set" lets the handover out. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const HTML = path.join(__dirname, '..', 'vivodepot.html');
const PW = 'Probe-Passwort-2026!';
const clone = (x) => JSON.parse(JSON.stringify(x));
const tick = () => new Promise((r) => setTimeout(r, 20));

async function vault(opts) {
  const { V, document } = ladeKern(Object.assign({ zusatzBindungen: ['_termsLift'] }, opts));
  await V.depotAnlegen(PW);
  const windows = [], out = [];
  V.ui.modal = (o) => { windows.push(o); return () => {}; };
  V.ui.toast = () => {};
  // Both doors, as a handover calls them.
  const send = () => {
    V.mitVereinbarung('probe', () => { out.push('mitVereinbarung'); });
    Promise.resolve(V.vereinbarungFreigabeHolen('probe')).then((free) => { if (free !== false) out.push('vereinbarungFreigabeHolen'); });
  };
  return { V, document, windows, out, send, stored: () => V.getData().bedingungFestlegung };
}
async function readable() {
  const { V } = await vault();
  await V.bedingungFestlegen('SD-BASE', 'PDC-AI');
  return clone(V.getData().bedingungFestlegung);
}
const DAMAGED = {
  'a text instead of an object': () => 'SD-BASE',
  'the preferred condition is damaged': (f) => Object.assign(f, { bevorzugt: Object.assign(f.bevorzugt, { pruefsumme: 'x' }) }),
  'only the fallback is damaged': (f) => Object.assign(f, { ausweich: { kennung: 'PDC-AI' } }),
};
async function damaged(form, schema, opts) {
  const k = await vault(opts), value = DAMAGED[form](await readable()), d = k.V.getData();
  if (schema) {   // through the steps from schema 81 on
    const old = { schemaVersion: schema, sektoren: {}, bedingungFestlegung: clone(value) };
    k.V.depotNormalisieren(old);
    assert.ok(old.schemaVersion > schema, 'precondition: the steps ran');
    assert.deepEqual(old.bedingungFestlegung, value, 'the steps leave what is stored');
    d.bedingungFestlegung = old.bedingungFestlegung;
  } else d.bedingungFestlegung = clone(value);
  return Object.assign(k, { value });
}

for (const form of Object.keys(DAMAGED)) for (const schema of [81, 0]) {
  test('[Terms unreadable·Gate] ' + form + ', ' + (schema ? 'stored at schema ' + schema : 'schema of today') + ': nothing goes out', async () => {
    const { V, windows, out, send, stored, value } = await damaged(form, schema);
    send(); await tick();
    assert.deepEqual(out, []);
    assert.deepEqual(windows.map((w) => w.titel), [V.STRINGS.termsUnreadableTitle, V.STRINGS.termsUnreadableTitle]);
    assert.ok(windows[0].koerperHTML.includes(V.escapeHTML(V.STRINGS.termsUnreadableText)));
    assert.deepEqual(stored(), value);
  });
}

test('[Terms unreadable·Gate] without a dialog nothing goes out', async () => {
  const { V, out, send } = await damaged('a text instead of an object', 0);
  delete V.ui.modal;
  send(); await tick();
  assert.deepEqual(out, []);
});

test('[Terms unreadable·Decision] cancel and choose again: the waiting handover does not go out, the entry stays', async () => {
  const { V, windows, out, send, stored, value } = await damaged('the preferred condition is damaged', 0);
  send(); await tick();
  windows[0].onAbbrechen(); windows[1].onAbbrechen(); await tick();
  assert.deepEqual(out, []);
  windows.length = 0; send(); await tick();
  let closed = 0;
  windows[0].onPrimaer(() => { closed++; }); await tick();
  assert.equal(closed, 1);
  const settings = windows[windows.length - 1];
  assert.equal(settings.titel, V.STRINGS.einstTitel, 'the way leads to the settings');
  assert.match(String(settings.koerperHTML), /data-einst-key="bedingung" open/, 'with the section open');
  assert.deepEqual(out, []);
  assert.deepEqual(stored(), value);
});

test('[Terms unreadable·Decision] lift: the waiting handover does not go out, the next one does', async () => {
  const { windows, out, send, stored } = await damaged('only the fallback is damaged', 0);
  send(); await tick();
  await windows[0].zweitAktion.handler(() => {}); await tick();
  assert.equal(stored(), undefined);
  assert.deepEqual(out, []);
  send(); await tick();
  assert.deepEqual(out, ['mitVereinbarung', 'vereinbarungFreigabeHolen']);
});

test('[Terms unreadable·Settings] state, hint and button; the button lifts, choosing anew stores a readable one', async () => {
  const { V, stored } = await damaged('the preferred condition is damaged', 0), html = V.bedingungAbschnittHTML(), S = V.STRINGS;
  assert.equal(html.match(/class="einst-abschnitt-status">([^<]*)</)[1], V.escapeHTML(S.termsUnreadableState));
  assert.ok(html.includes(V.escapeHTML(S.termsUnreadableHint)));
  assert.match(html, new RegExp('<button[^>]*data-sc="bedingung"[^>]*>' + S.termsLift + '<'));
  await V.bedingungFestlegen('SD-BASE');
  assert.equal(stored().bevorzugt.kennung, 'SD-BASE');
  assert.ok(!V.bedingungAbschnittHTML().includes('data-sc='), 'readable: no button');
  V.getData().bedingungFestlegung = 'x';
  await V.__zusatz._termsLift();
  assert.equal(stored(), undefined);
  assert.ok(!V.bedingungAbschnittHTML().includes('data-sc='), 'nothing stored: no button');
});

test('[Terms unreadable·Log] an agreement that cannot be read is named and stays through the steps', async () => {
  const { V } = await vault(), entry = { kennung: 'e1', empfaenger: 'Probestelle', zeitpunkt: '2026-09-16T10:00:00.000Z', vereinbarung: { status: 'angenommen' } };
  assert.equal(V.vereinbarungStatusText(entry), V.STRINGS.agreementUnreadable);
  assert.equal(V.vereinbarungStatusText({ kennung: 'e2' }), null, 'without an agreement nothing is said');
  const old = { schemaVersion: 81, sektoren: {}, uebergabeProtokoll: [clone(entry)] };
  V.depotNormalisieren(old);
  assert.deepEqual(old.uebergabeProtokoll.find((e) => e.kennung === 'e1').vereinbarung, entry.vereinbarung);
});

test('[Terms unreadable·Counter] nothing stored goes straight through; a readable condition opens its own dialog', async () => {
  const none = await vault();
  for (const empty of [undefined, null]) {
    none.out.length = 0; none.V.getData().bedingungFestlegung = empty;
    none.send(); await tick();
    assert.deepEqual(none.out, ['mitVereinbarung', 'vereinbarungFreigabeHolen']);
  }
  assert.equal(none.windows.length, 0);
  assert.ok(!none.V.bedingungAbschnittHTML().includes(none.V.escapeHTML(none.V.STRINGS.termsUnreadableHint)));
  const set = await vault();
  await set.V.bedingungFestlegen('SD-BASE');
  set.send(); await tick();
  assert.deepEqual(set.out, []);
  assert.equal(set.windows[0].titel, set.V.STRINGS.vereinbarungTitel);
});

test('[Terms unreadable·Rot-Beweis] a kernel that takes "not readable" for "not set" lets the handover out', async (t) => {
  const from = 'unreadable: stored != null && !terms }', source = fs.readFileSync(HTML, 'utf8');
  assert.equal(source.split(from).length, 2, 'exactly once: ' + from);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terms-unreadable-kernel-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const htmlPfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(htmlPfad, source.replace(from, () => 'unreadable: false }'));
  const { out, send } = await damaged('the preferred condition is damaged', 0, { htmlPfad, backen: true });
  send(); await tick();
  assert.deepEqual(out, ['mitVereinbarung', 'vereinbarungFreigabeHolen']);
});
