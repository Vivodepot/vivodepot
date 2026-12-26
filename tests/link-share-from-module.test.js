'use strict';
/* Sharing and receiving a link: names, messages, texts and file names come from the format module `format-angaben` (rows `link-share` and
   `credential-handover`), not from the core (23.12.2026). The rules stay in the core: only a health document, only an original, size,
   checked address, window and origin. A missing row therefore never opens a way, and another module works without a change of the core.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');

const KERN = mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));
const ANGABEN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'format-module', 'zuordnung-format-angaben-modul.json'), 'utf8'));
const NAMEN = ['_linkShare', '_linkText', '_handover', 'pickupErrorText', 'handoverFormat', 'formatListe'];
const row = (name) => { let r = null; JSON.stringify(ANGABEN, (k, v) => { if (k === name && v && typeof v === 'object') r = v; return v; }); return r; };
/* The core of a product whose row was changed; `change` gets a copy and returns the new row, or nothing to take it out. */
function productWith(name, change, use) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'link-share-'));
  try {
    const text = testProduktText(KERN, { slug: 'privat-de' }), old = JSON.stringify(name) + ':' + JSON.stringify(row(name));
    assert.ok(text.includes(old), 'precondition: the row is built in: ' + name);
    const changed = change(JSON.parse(JSON.stringify(row(name))));
    const file = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(file, text.replace(old, () => JSON.stringify(name) + ':' + JSON.stringify(changed || {})));
    return use(ladeKern({ htmlPfad: file, zusatzBindungen: NAMEN }).V);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/* One pickup with a window of the test: what the core posts, and to which origin. */
async function pickup(V, readyType) {
  const posted = [], heard = [];
  const w = { postMessage: (m, origin) => posted.push({ m, origin }) };
  let end = null;
  const p = V.linkPickup({ url: 'https://share.vivodepot.de/holen.php?t=' + 'a'.repeat(48), flag: 'U' }, {
    oeffnen: () => w, uhr: (f) => { end = f; return 1; }, uhrAus: () => {},
    ziel: { addEventListener: (_, f) => heard.push(f), removeEventListener: () => {} },
  }).then(() => 'received', (e) => e.message);
  await null;
  for (const f of heard) f({ source: w, origin: V.PICKUP_HERKUNFT, data: { fassung: 1, typ: readyType } });
  if (end) end();
  return { posted, result: await p };
}

/* The pickups of a product without the row that posted something, or ended other than by the time limit. */
function wronglyAnswered(runs) {
  return runs.filter((r) => r.posted.length || r.result !== 'link-frist').map((r) => JSON.stringify(r));
}

test('[Link·Module] the built product posts the request with the names of its module', async () => {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  const { posted, result } = await pickup(V, row('link-share').messages.ready);
  assert.deepEqual(posted.map((x) => [x.m.typ, x.origin]), [[row('link-share').messages.fetch, V.PICKUP_HERKUNFT]]);
  assert.equal(result, 'link-frist');
});

test('[Link·Module·Red proof] without the row nothing is posted, also not for a message without a type', async () => {
  for (const change of [() => null, (r) => { delete r.messages; return r; }]) {
    const runs = await productWith('link-share', change, async (V) => [await pickup(V, 'vd-shl-bereit'), await pickup(V, undefined)]);
    assert.deepEqual(wronglyAnswered(runs), []);
  }
  // the finder itself: the built product answers, so the same request is found there
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  assert.equal(wronglyAnswered([await pickup(V, row('link-share').messages.ready)]).length, 1);
});

test('[Link·Module·Red proof] the rules do not hang on the row: without it a link still needs an original with a health document', async () => {
  await productWith('link-share', () => null, async (V) => {
    await assert.rejects(() => V.documentLinkParts('unknown'), (e) => e.code === 'link-nicht-autoritativ' || /link-nicht-autoritativ/.test(String(e.code) + e.message));
    await assert.rejects(() => V.linkUploadBlocked('a.b.c.d.e'), (e) => /link-upload-nur-ablage-seite/.test(String(e.code) + e.message));
  });
});

test('[Link·Module] another module works without a change of the core: its own messages and texts', async () => {
  await productWith('link-share', (r) => { r.messages = { ready: 'probe-ready', fetch: 'probe-fetch', fetched: 'probe-fetched' }; r.errors.leer = 'shlEmpfangFehler_unlesbar'; return r; }, async (V) => {
    const { posted } = await pickup(V, 'probe-ready');
    assert.deepEqual(posted.map((x) => x.m.typ), ['probe-fetch']);
    assert.deepEqual((await pickup(V, 'vd-shl-bereit')).posted, [], 'the names of the other module do not count');
    assert.equal(V.__zusatz.pickupErrorText('leer'), V.__zusatz.pickupErrorText('unlesbar'));
  });
});

test('[Handover·Module·Red proof] without the marker no format is a handover; with the row there is one', () => {
  const formats = (V) => V.__zusatz.formatListe('export').map((f) => V.__zusatz.handoverFormat(f.sektor)).filter(Boolean).length;
  assert.ok(formats(ladeKern({ zusatzBindungen: NAMEN }).V) > 0);
  productWith('credential-handover', (r) => { delete r.marker; return r; }, (V) => assert.equal(formats(V), 0));
});

test('[Handover·Module·build] the endings of the file come from the row; without one of them no product is built', () => {
  assert.deepEqual(row('credential-handover').endings, { signed: 'sd-jwt', unsigned: 'jwt' }, 'the endings of the files from before');
  const P = require('../tools/lib/produkt-text-erzeugen.js'), VP = require('../tools/lib/vier-produkte.js');
  const build = (change) => {
    const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
    change(module.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen['credential-handover']);
    return P.produktTextErzeugen(require('../tools/lib/ab-werk-listen.js').listenFuellen(KERN), { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
  };
  assert.doesNotThrow(() => build(() => {}));
  for (const f of [(r) => { delete r.endings; }, (r) => { r.endings.signed = ''; }, (r) => { delete r.endings.unsigned; }]) assert.throws(() => build(f), /endings incomplete/);
});

module.exports = { PROBEN: [
  { fuer: '[Link·Module·Red proof] without the row nothing is posted, also not for a message without a type', diskriminante: wronglyAnswered },
] };
