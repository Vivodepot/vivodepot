'use strict';
/* Finding SECHS-WOERTER-QR-NUR-WIE-GETIPPT (27.12.2026). The file for recipients opens with the six words in any spelling, the QR code opened only with
   the one it was made with: the right words with spaces or a capital letter were "wrong". Checked on the way of the person, through the form. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

async function code(password) {
  const { V } = ladeKern();
  await V.depotAnlegen('Inhaberin-Probe-2026!');
  V.akteurSelbstErklaeren('Hedwig Beispiel');
  V.sektorFeldSetzen('identity', 'givenName', 'MARKER-QR');
  await V.empfaengerkreisSetzen({ name: 'Nachbarin', bausteine: ['bereich:identity'] });
  return { V, payload: (await V.empfaengerQrPayloadBauen(V.empfaengerkreiseListe()[0], password)).payloadB64 };
}
const opens = async (L, payload, typed) => {
  try { return JSON.stringify((await L._openRecipientQr(payload, typed)).inhalt).includes('MARKER-QR'); }
  catch (e) { assert.equal(e.name, 'OperationError', 'a wrong password says so, nothing else'); return false; }
};

test('[QR·Spelling] six suggested words open the code in every spelling that opens the file', async () => {
  const L = ladeLesen().V, { V } = ladeKern(), suggested = V.passwortVorschlag();
  assert.equal(V.pwWoerterKanon(suggested), suggested, 'control: the suggestion is the plain spelling');
  const { payload } = await code(suggested), list = suggested.split('-');
  const capital = (w) => w[0].toUpperCase() + w.slice(1);
  for (const typed of [suggested, capital(suggested), list.map(capital).join(' '), list.join(' '), list.join('  '), list.join(' - '), ' ' + suggested + ' ']) {
    assert.equal(await opens(L, payload, typed), true, JSON.stringify(typed.replace(/[a-z]+/gi, 'x')));
  }
  assert.equal(await opens(L, payload, [...list.slice(0, 5), list[0]].join('-')), false, 'one wrong word stays closed');
  assert.equal(await opens(L, payload, ''), false, 'nothing typed stays closed');
});

test('[QR·Spelling] a password of its own opens as typed; a code of an unknown version is not taken for a wrong password', async () => {
  const L = ladeLesen().V, own = 'Müllers Garten-Haus 2026';
  const { payload } = await code(own);
  assert.equal(await opens(L, payload, own.normalize('NFD')), true);
  assert.equal(await opens(L, payload, own.toLowerCase()), false);
  const other = Buffer.from(JSON.stringify({ v: 9 })).toString('base64url');
  await assert.rejects(() => L._openRecipientQr(other, own), /qr-fassung-unbekannt/);
});

test('[QR·Spelling·Way] the form of the reading app uses the opening with all spellings', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const calls = source.split('\n').filter((l) => /_empfaengerQrEntschluesseln\(/.test(l) && !/^async function/.test(l));
  assert.equal(calls.length, 1, 'only one place calls the opening with one spelling: ' + calls.join(' | '));
});

test('[QR·Spelling·Red proof] with the spelling as typed only, the right words with spaces stay closed', async () => {
  const html = require('../tools/lib/lese-fertigen.js').leseGefertigtLesen(null, { pflicht: true }), rule = 'for (const spelling of _empfaengerPasswortFormenLesen(password)) {';
  assert.equal(html.split(rule).length, 2, 'the rule stands in the reading app exactly once');
  const L = ladeLesen({ html: html.replace(rule, 'for (const spelling of [password]) {') }).V, suggested = ladeKern().V.passwortVorschlag(), { payload } = await code(suggested);
  assert.equal(await opens(L, payload, suggested), true, 'control: the plain spelling opens');
  assert.equal(await opens(L, payload, suggested.split('-').join(' ')), false);
});
