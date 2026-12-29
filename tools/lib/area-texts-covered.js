#!/usr/bin/env node
'use strict';
// SPDX-License-Identifier: EUPL-1.2
/* Does an app recognise the area definitions it writes itself? (25.12.2026)
   On creation an app writes its area definitions into the file. On opening it measures them against its own lists of delivered structures
   and texts. A state whose lists lack one of its own texts must not reach anyone: the file it writes would count its own areas as unknown.
   The lists are recorded once per train, after the last change. In between, a state may lack an entry; whoever builds something for
   others from such a state stops here.
   The judgement is the app's own: create a depot, copy what it wrote, let the app check the copy as it does when opening a file.
   What cannot be measured counts as not covered.

   node tools/lib/area-texts-covered.js --state             every product of this working tree
   node tools/lib/area-texts-covered.js --app <html file>   one built app */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const PASSWORD = 'probe-area-texts-covered';

function definitionsIn(depot) {
  const written = (depot && depot.abWerkMitschrift) || {};
  const out = [];
  for (const m of (Array.isArray(written.bereich) ? written.bereich : [])) for (const [id, def] of Object.entries((m && m.bereiche) || {})) out.push([id, def]);
  for (const [id, def] of Object.entries((written.bereichsErsatz && written.bereichsErsatz.neu) || {})) out.push([id, def]);
  return out;
}
/** The ids of the areas the app would not recognise in its own file. Throws when nothing can be measured. */
async function uncoveredAreas(V) {
  if (typeof V._bereichsDefinitionenPruefen !== 'function' || typeof V._bereichsDefinitionAusgeliefert !== 'function') throw new Error('not measured: this app does not expose its check');
  await V.depotAnlegen(PASSWORD);
  const copy = JSON.parse(JSON.stringify({ abWerkMitschrift: (V.getData() || {}).abWerkMitschrift || {} }));   // a copy: what the app has just written counts as recognised by origin
  const all = definitionsIn(copy);
  if (!all.length) throw new Error('not measured: the app wrote no area definition');
  await V._bereichsDefinitionenPruefen(copy, true);
  return [...new Set(all.filter(([, def]) => !V._bereichsDefinitionAusgeliefert(def)).map(([id]) => id))].sort();
}

const run = (args) => execFileSync(process.execPath, [__filename, ...args], { env: require('./ohne-git-umgebung.js').ohneGitUmgebung(), encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] });
/** Throws unless every measured app is covered; any failure of the measurement throws too. */
function stopUnlessCovered(args, what, measure = run) {
  let out;
  try { out = String(measure(args)); } catch (e) { throw new Error(what + ': ' + (String((e && e.stderr) || (e && e.message) || e).trim() || 'not measured')); }
  if (!/^covered: \d+ app/m.test(out)) throw new Error(what + ': not measured');
}
const stopUnlessStateCovered = (what, measure) => stopUnlessCovered(['--state'], what, measure);
const stopUnlessAppCovered = (file, what, measure) => stopUnlessCovered(['--app', path.resolve(file)], what, measure);

async function main(argv) {
  const P = require('../../tests/produkt-html-erzeugen.js');
  const file = argv[0] === '--app' ? argv[1] : null;
  if (!file && argv[0] !== '--state') throw new Error('usage: --state | --app <html file>');
  const apps = file ? [[path.basename(file), file]] : require('./vier-produkte.js').PRODUKTE.map((p) => [p.slug, P.produktHtml(p.slug)]);
  if (!apps.length) throw new Error('not measured: no product to build');
  const open = [];
  for (const [name, html] of apps) {
    if (!fs.existsSync(html)) throw new Error('not measured: ' + name + ' does not exist');
    for (const id of await uncoveredAreas(P.kernAus(html).V)) open.push(name + ' ' + id);
  }
  if (open.length) throw new Error('the app would not recognise its own area texts, record them first (once per train): ' + open.join(', '));
  console.log('covered: ' + apps.length + ' app(s)');
}
if (require.main === module) main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
module.exports = { definitionsIn, uncoveredAreas, stopUnlessCovered, stopUnlessStateCovered, stopUnlessAppCovered };
