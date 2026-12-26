'use strict';
/* The built product with other sheet descriptions or one changed place in the core, for the probes of the flowing PDF sheets
   (tests/pdf-flow-sheet.test.js, tests/pdf-long-entries.test.js). */
const { after } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('../load-kern.js');
const { testProduktText } = require('../produkt-test-backen.js');
const { kernMitBibliotheken } = require('../../tools/lib/bibliotheken-einsetzen.js');
const { gefuelltLesen } = require('../../tools/lib/ab-werk-listen.js');
const VP = require('../../tools/lib/vier-produkte.js');
const SOURCE = kernMitBibliotheken(gefuelltLesen(path.join(__dirname, '..', '..', 'vivodepot.html')));
const PRODUCT = VP.PRODUKTE.find((p) => p.slug === 'privat-de');
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const copy = (o) => JSON.parse(JSON.stringify(o));
const SHEETS = Object.fromEntries(VP.INHALT_MODUL_PFADE.map(read).filter((m) => m.inhalt.startsWith('sheet-')).map((m) => [m.inhalt.slice(6), m]));
const folders = [];
after(() => { for (const d of folders) fs.rmSync(d, { recursive: true, force: true }); });

const BINDINGS = ['drawFlowSheet', 'SHEET_MIN_PT', 'drawCardSheet', '_SHEETS'];
const REGION = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
let built = null;
// The built product with other sheet descriptions in place, as if they had not come through the build. `null` takes one out.
function load(sheets = {}, opts = {}) {
  built = built || testProduktText(SOURCE, { slug: PRODUCT.slug });
  let text = built.replace(REGION, (_, a, list, e) => a + JSON.stringify(JSON.parse(list).flatMap((m) => {
    const id = m.inhalt.startsWith('sheet-') ? m.inhalt.slice(6) : '';
    return !(id in sheets) ? [m] : sheets[id] ? [Object.assign({}, m, { eintraege: { blocks: sheets[id] } })] : [];
  })) + e);
  if (opts.change) text = opts.change(text);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-sheet-'));
  folders.push(folder);
  fs.writeFileSync(path.join(folder, 'vivodepot.html'), text);
  return ladeKern({ htmlPfad: path.join(folder, 'vivodepot.html'), zusatzBindungen: BINDINGS, ...opts.load }).V;
}
const META = { anlass: 'Anlass', generierer: 'Erika', datum: '23.12.2026', person: 'Maria Person', zurueckgehaltenAnzahl: 2, segments: ['Quelle des Dokuments'] };
const row = (label, wert, more) => Object.assign({ label, wert }, more);
module.exports = { SOURCE, PRODUCT, REGION, read, copy, SHEETS, load, META, row };
