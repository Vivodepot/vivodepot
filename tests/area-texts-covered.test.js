'use strict';
// SPDX-License-Identifier: EUPL-1.2
/* An app that would not recognise its own area texts goes to nobody (tools/lib/area-texts-covered.js). The probe does not require the
   present state to be covered: between two trains it may lack an entry, and the probe of the record itself watches the train head. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const C = require('../tools/lib/area-texts-covered.js');
const P = require('./produkt-html-erzeugen.js');

const SLUG = require('../tools/lib/vier-produkte.js').PRODUKTE[0].slug;

test('[Area texts·App] the built app recognises its own areas; Rot-Beweis: with a list that holds only a foreign text it recognises none', async () => {
  const file = P.produktHtml(SLUG);
  const { V } = P.kernAus(file);
  const open = await C.uncoveredAreas(V);
  const all = [...new Set(C.definitionsIn(V.getData()).map(([id]) => id))].sort();
  assert.ok(open.length < all.length, 'recognised areas: ' + (all.length - open.length));
  const text = fs.readFileSync(file, 'utf8');
  // One foreign entry instead of none: a build with some lists filled and one empty is refused while loading (tools/lib/ab-werk-listen.js).
  const foreign = text.replace(/(const BEREICHSTEXTE_AUSGELIEFERT_KERN = new Set\(\[\n)[\s\S]*?(\n\]\);\n)/, (_, a, b) => a + '  "sha256:' + '0'.repeat(64) + '",' + b);
  assert.notEqual(foreign, text, 'precondition: the list was there');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'area-texts-covered-'));
  try {
    const f = path.join(dir, 'vivodepot.html'); fs.writeFileSync(f, foreign);
    assert.deepEqual(await C.uncoveredAreas(P.kernAus(f).V), all);
    assert.throws(() => C.stopUnlessAppCovered(f, 'Build'), /^Error: Build: the app would not recognise its own area texts.*vivodepot\.html /s, 'the whole way, in its own process');
    assert.throws(() => C.stopUnlessAppCovered(path.join(dir, 'missing.html'), 'Build'), /not measured: missing\.html does not exist/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Area texts·Unclear] what cannot be measured stops: no definition, no check, no result, a failing process', async () => {
  const app = (more) => ({ depotAnlegen: async () => {}, getData: () => ({}), _bereichsDefinitionenPruefen: async () => {}, _bereichsDefinitionAusgeliefert: () => true, ...more });
  await assert.rejects(() => C.uncoveredAreas(app()), /wrote no area definition/);
  await assert.rejects(() => C.uncoveredAreas(app({ _bereichsDefinitionAusgeliefert: undefined })), /does not expose its check/);
  assert.throws(() => C.stopUnlessStateCovered('Build', () => ''), /Build: not measured/);
  assert.throws(() => C.stopUnlessStateCovered('Build', () => { throw new Error('ended'); }), /Build: ended/);
  assert.doesNotThrow(() => C.stopUnlessStateCovered('Build', () => 'covered: 4 app(s)\n'));
});

test('[Area texts·Ways] packing a module app and building a demo ask before they write', () => {
  const findings = [];
  require('../tools/modul-app-packen.js').coverageFinding(findings, () => { throw new Error('Area texts: x'); });
  assert.deepEqual(findings, ['Area texts: x']);
  const mainOf = (file) => { const s = fs.readFileSync(path.join(__dirname, '..', 'tools', file), 'utf8'); return s.slice(s.indexOf('function main(')); };
  const pack = mainOf('modul-app-packen.js');
  assert.equal(pack.split('coverageFinding(funde);').length - 1, 2, 'one app and all apps');
  assert.ok(pack.indexOf('coverageFinding(funde);') < pack.indexOf('packeAlle(') && pack.lastIndexOf('coverageFinding(funde);') < pack.indexOf('packeEinzeln('));
  const demo = mainOf('demo-bauen.js');
  assert.ok(demo.indexOf('stopUnlessAppCovered(produkt') > 0 && demo.indexOf('stopUnlessAppCovered(produkt') < demo.indexOf('demoBauen('));
});
