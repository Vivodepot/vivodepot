'use strict';
/* Reminders to check a document (2026-12-23): the module `document-reminders` names the intervals in months and their texts; the core names none.
   1. Both places show what the module names, with the same markup as before.
   2. An interval more in the module appears without a change to the core (proof of red: the shipped module does not have it).
   3. A gap stops the build.
   Gegenprobe: the case "Build". */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');

const REPO = path.join(__dirname, '..');
const CORE = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const MODULE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'inhalt-module', 'document-reminders-inhalt-modul.json'), 'utf8'));
const copy = (x) => JSON.parse(JSON.stringify(x));
const REGION = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/)([^]*?)(\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;

function withModule(t, change) {
  const { html } = ladeKern();
  const m = REGION.exec(html);
  assert.ok(m, 'the region of the content modules');
  const all = JSON.parse(m[2].slice(m[2].indexOf('['), m[2].lastIndexOf(']') + 1));
  change(all.find((x) => x.inhalt === 'document-reminders').eintraege);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'document-reminders-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'vivodepot.html');
  const head = m[2].slice(0, m[2].indexOf('[')), tail = m[2].slice(m[2].lastIndexOf(']') + 1);
  fs.writeFileSync(file, html.replace(REGION, () => m[1] + head + JSON.stringify(all).replace(/<(?=\/|!--)/g, '\\u003c') + tail + m[3]));
  return ladeKern({ htmlPfad: file }).V;
}
const chips = (V) => [...V.dokumentErinnernHTML('data-x="1"').matchAll(/data-dok-hinzu-monate="(\d+)">([^<]*)</g)].map((x) => [Number(x[1]), x[2]]);
const options = (V, n) => [...V._dokumentRhythmusOptionenHTML(n).matchAll(/<option value="(\d+)"( selected)?>([^<]*)</g)].map((x) => [Number(x[1]), !!x[2], x[3]]);

test('[document-reminders] both places show the intervals of the module with their texts, as before', () => {
  const { V } = ladeKern(), S = V.STRINGS;
  assert.deepEqual(chips(V), [[12, S.dokHinzuJahre1], [36, S.dokHinzuJahre3], [120, S.dokHinzuJahre10]]);
  assert.deepEqual(options(V, 24), [[0, false, S.erinnerungIntervallKein], [6, false, S.erinnerungIntervall6], [12, false, S.erinnerungIntervall12],
    [24, true, S.erinnerungIntervall24], [36, false, S.erinnerungIntervall36]]);
  assert.ok(chips(V).every((c) => c[1]) && options(V, 0).every((o) => o[2]), 'every text is there');
});

test('[document-reminders] an interval more in the module appears in the app', (t) => {
  const V = withModule(t, (e) => { e.chips.push({ months: 60, text: 'erinnerungIntervall36' }); });
  assert.deepEqual(chips(V).map((c) => c[0]), [12, 36, 120, 60]);
  assert.deepEqual(chips(ladeKern().V).map((c) => c[0]), [12, 36, 120], 'proof of red: without it the choice is the shipped one');
});

test('[document-reminders·Build] every gap stops the build; the shipped module passes', () => {
  const check = (m) => P._documentRemindersCheck(CORE, m ? [m] : [], 'vivodepot.html');
  assert.doesNotThrow(() => check(MODULE));
  assert.throws(() => check(null), /nicht gebaut: chips, list$/);
  for (const [change, name] of [[(e) => { delete e.chips; }, 'chips'], [(e) => { e.list = []; }, 'list'], [(e) => { e.chips[0].months = '12'; }, 'chips'],
    [(e) => { e.chips[1].months = 12; }, 'chips'], [(e) => { delete e.list[2].text; }, 'list']]) {
    const m = copy(MODULE);
    change(m.eintraege);
    assert.throws(() => check(m), (x) => x.message.endsWith('nicht gebaut: ' + name), name);
  }
});
