'use strict';
/* Finding ANFRAGE-GEPRUEFT-WIRD-GEGLAUBT (27.12.2026, HOCH). Whether a request counts as checked was read from the stored entry. An imported file could
   bring the mark along, with a key of its own for the answer, and a certificate that ran out or was withdrawn after receipt changed nothing: the step
   before an unchecked answer was missing. Now it is computed when the request is shown and again when it is answered (U2-ADR-152 no. 7), and a checked
   request is answered from its signed text. All keys are made in the run; all details are invented. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');

const DAY = 864e5;
const world = { withdrawn: [], anchor: {}, sent: [], ahead: 0, check: null, released: null };
globalThis.__requestWorld = world;
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + world.ahead); } static now() { return Date.now() + world.ahead; } }
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString();
const copy = (o) => JSON.parse(JSON.stringify(o));
const open = (j) => (j.kty === 'EC' ? { kty: j.kty, crv: j.crv, x: j.x, y: j.y } : { kty: j.kty, crv: j.crv, alg: 'Ed25519', x: j.x });
async function pair(alg, use) {
  const k = await webcrypto.subtle.generateKey(alg, true, use);
  return { pub: open(await webcrypto.subtle.exportKey('jwk', k.publicKey)), priv: await webcrypto.subtle.exportKey('jwk', k.privateKey) };
}
const signer = () => pair({ name: 'Ed25519' }, ['sign', 'verify']);
const receiver = () => pair({ name: 'ECDH', namedCurve: 'P-256' }, ['deriveBits']);

/* A copy of the core with an anchor and a withdrawal list made here. The overview releases at once, and the way out ends after encryption. */
const files = {};
let dir = null;
after(() => { if (dir) fs.rmSync(dir, { recursive: true, force: true }); });
function core(rule = '', instead = '') {
  if (!files[rule]) {
    const W = '(new Function("return globalThis")()).__requestWorld';
    let html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
    const swap = (a, b) => { assert.equal(html.split(a).length, 2, 'control: exactly once: ' + a); html = html.replace(a, () => b); };
    swap('const WIDERRUFS_LISTE = Object.freeze([]);', 'const WIDERRUFS_LISTE = ' + W + '.withdrawn;');
    swap("alg: 'EdDSA', jwk: TRUST_AUTHORITY_PUBLIC_JWK,\n    gueltigAb: '2026-08-23'", "alg: 'EdDSA', jwk: " + W + ".anchor,\n    gueltigAb: '2026-08-23'");
    swap('function flowExportUebersicht(opt) {', 'function flowExportUebersicht(opt) { return ' + W + '.released = opt.aufFortfahren({ sensibel: true });');
    swap('  renderContent(true);\n  _anfrageAnzeigePruefen(id);', '  renderContent(true);\n  ' + W + '.check = _anfrageAnzeigePruefen(id);');
    swap('function _ausgabeWegWaehlen(titel, dateiname, herunterladen, linkSenden, qrZeigen, pdfAusgeben, nebenweg, abgebrochen, senden) {',
      'function _ausgabeWegWaehlen(titel, dateiname, herunterladen, linkSenden, qrZeigen, pdfAusgeben, nebenweg, abgebrochen, senden) { ' + W + '.done(); return;');
    swap('async function antwortJweSchluessel(klartext, empfaengerJwk, meta) {', 'async function antwortJweSchluessel(klartext, empfaengerJwk, meta) { ' + W + '.sent.push(empfaengerJwk);');
    if (rule) swap(rule, instead);
    dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'vd-request-checked-'));
    files[rule] = path.join(dir, 'vivodepot-' + Object.keys(files).length + '.html');
    fs.writeFileSync(files[rule], html);
  }
  return ladeKern({ htmlPfad: files[rule], backen: true, Date: Clock });
}
async function depot(...change) {
  const k = core(...change);
  await k.V.depotAnlegen('anfrage-probe-pw-2026');
  k.V.akteurSelbstErklaeren('Hedwig Brandt');
  k.V.sektorFeldSetzen('identity', 'givenName', 'Hedwig');
  return k;
}
let keys = null;
async function setUp() {
  world.withdrawn.length = 0; world.ahead = 0;
  if (!keys) { keys = { anchor: await signer(), office: await signer(), answer: await receiver(), foreign: await receiver() }; Object.assign(world.anchor, keys.anchor.pub); }
  return keys;
}
async function received(k, { certDays = 60, untilDays = 90 } = {}) {
  const V = k.V, request = { modulTyp: 'anfrage', anfrageVersion: 1, format: 'vivodepot-anfrage@1', von: 'Pflegeheim Sonnenhof', anbieterId: 'heim/sonnenhof',
    zweck: 'Aufnahme', grundlage: 'Heimvertrag', vorgang: 'AUF-1', gestelltAm: inDays(0).slice(0, 10), gueltigBis: inDays(untilDays).slice(0, 10),
    felder: [{ kennung: 'identity.givenName', zweck: 'Anrede', pflicht: true }], antwort: { art: 'schluesselpaar', publicKeyJwk: keys.answer.pub } };
  const certificate = { issuanceDate: inDays(-30), expirationDate: inDays(certDays), credentialSubject: { anbieterId: 'heim/sonnenhof',
    anbieterName: 'Pflegeheim Sonnenhof', anbieterTyp: 'institution/pflege', publicKeyJwk: keys.office.pub } };
  const envelope = { format: 'vivodepot-anfrage@1', anfrage: request, zertifikat: await V._signJWS(certificate, await V._jwsImportSignKey(keys.anchor.priv), {}),
    anfrageJws: await V._signJWS(request, await V._jwsImportSignKey(keys.office.priv), {}) };
  const r = V.anfrageMerken(copy(envelope), await V.anfrageSignaturPruefen(copy(envelope)));
  assert.equal(r.ok, true, 'control: the request is kept');
  return r.eintrag;
}
/* What the person sees and what a click on "answer" does: the step, or the key the answer goes to. Waits for the work itself, never for a span of time:
   on a slow machine a fixed wait would show "nothing sent" for an answer that was still being encrypted. */
async function answer(k, entry) {
  const { V, document } = k, steps = [];
  V.ui.modal = (o) => { steps.push(String(o.koerperHTML)); return () => {}; };
  V.oeffneAnfrage(entry.id);
  await world.check;
  V.renderAnfrage();
  const html = document.getElementById('content').innerHTML;
  world.sent.length = 0; world.released = null;
  const done = new Promise((r) => { world.done = r; });
  await V.flowAnfrageAntworten(entry);
  const step = steps.some((s) => s.includes('id="anfrage-bestaetigt"'));
  if (world.released && await world.released) await done;
  return { shown: (/data-anfrage-geprueft="(.)"/.exec(html) || [])[1], title: html, step, to: world.sent.map((j) => (j.x === keys.answer.pub.x ? 'office' : 'foreign')) };
}
const pick = ({ shown, step, to }) => ({ shown, step, to });

test('[Request·Checked·Control] a valid request is shown as checked, has no step and is answered to the office', async () => {
  await setUp();
  const k = await depot();
  assert.deepEqual(pick(await answer(k, await received(k))), { shown: '1', step: false, to: ['office'] });
});

test('[Request·Checked] a certificate that ran out or was withdrawn after receipt brings the step', async () => {
  await setUp();
  const late = await depot(), old = await received(late, { certDays: 10 });
  world.ahead = 20 * DAY;
  assert.deepEqual(pick(await answer(late, old)), { shown: '0', step: true, to: [] }, 'ran out');
  await setUp();
  const gone = await depot(), entry = await received(gone);
  world.withdrawn.push(await gone.V._jwkThumbprint(keys.office.pub));
  assert.deepEqual(pick(await answer(gone, entry)), { shown: '0', step: true, to: [] }, 'withdrawn');
});

test('[Request·Checked·Import] an imported file cannot bring the mark along: a step, or the signed key and the certified name', async () => {
  await setUp();
  for (const envelope of [false, true]) {
    const from = await depot(), entry = await received(from);
    if (!envelope) entry.umschlag = null;
    entry.anfrage.antwort.publicKeyJwk = keys.foreign.pub;
    entry.von = 'Finanzamt Musterstadt';
    const k = await depot();
    k.V.importAnwenden(k.V.importPlan('json', JSON.stringify(from.V.getData())), {});
    const there = (k.V.getData().anfragen || [])[0];
    assert.ok(there && there.geprueft === true, 'control: the file brings the mark');
    const list = k.V.anfragenOrtModell().eintraege[0];
    assert.equal(list.geprueft, false, 'the list does not take the mark over');
    const r = await answer(k, there);
    assert.deepEqual(pick(r), envelope ? { shown: '1', step: false, to: ['office'] } : { shown: '0', step: true, to: [] }, 'with envelope: ' + envelope);
    if (envelope) assert.ok(r.title.includes('Pflegeheim Sonnenhof') && !r.title.includes('Finanzamt Musterstadt'), 'the name comes from the certificate');
  }
});

test('[Request·Checked·Expired] a request that ran out while it was shown is not answered', async () => {
  await setUp();
  const k = await depot(), entry = await received(k, { untilDays: 5 });
  world.ahead = 20 * DAY;
  const r = await answer(k, entry);
  assert.deepEqual([r.step, r.to], [false, []]);
});

test('[Request·Checked·Red proof] with the mark of the stored entry, a withdrawn certificate is still shown as checked and answered without a step', async () => {
  await setUp();
  const k = await depot('function _requestNow(entry) { return entry ? Object.assign({}, entry, _REQUEST_NOW.get(entry) || { geprueft: false }) : entry; }',
    'function _requestNow(entry) { return entry; }'), entry = await received(k);
  world.withdrawn.push(await k.V._jwkThumbprint(keys.office.pub));
  const { shown, step } = await answer(k, entry);
  assert.deepEqual([shown, step], ['1', false]);
});
