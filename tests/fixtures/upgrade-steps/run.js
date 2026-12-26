'use strict';
/* Runs the upgrade chain of a given kernel text over cases.js, with fixed ids and a fixed time, and returns the results.
   Used by the comparison with the chain as it was before 24.12.2026. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { ladeKern } = require('../../load-kern.js');

const NOW = Date.UTC(2026, 11, 24, 12);
class FixedDate extends Date { constructor(...given) { super(...(given.length ? given : [NOW])); } static now() { return NOW; } }
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('not exactly once: ' + from.slice(0, 80)); return text.replace(from, () => to); };
/* `text`: a built product. Its module table stays changeable (`table`), so that a comparison can turn single rows. */
function chain(text, options) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-steps-'));
  try {
    const file = path.join(folder, 'vivodepot.html');
    fs.writeFileSync(file, once(text, 'function uuidV4() {\n', "function uuidV4() {\n  uuidV4.count = (uuidV4.count || 0) + 1; return 'id-' + uuidV4.count;\n"));
    const { V } = ladeKern({ ...options, htmlPfad: file, Date: FixedDate, kennungsPruefungAus: true, zusatzBindungen: ['_ALTBESTAND_STUFEN', '_altbestandVollstaendig', '_upgradeSteps', '_UPGRADE_STEPS', 'uuidV4'] });
    const run = (depot) => {
      const d = JSON.parse(JSON.stringify(depot));
      V.__zusatz.uuidV4.count = 0;
      let stopped = false;
      const error = console.error; console.error = () => {};
      try { V.depotNormalisieren(d); } catch (_) { stopped = true; } finally { console.error = error; }
      return (stopped ? 'stopped ' : 'done ') + JSON.stringify(d);
    };
    return { V, run, table: V.__zusatz._ALTBESTAND_STUFEN, extra: V.__zusatz };
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
/* The same product without what the stages write into: 'areas' takes every area module out and the statement which part of a row
   names its kind, 'lists' every field that holds rows or several values. */
const AREAS = /(\/\* AB_WERK_BEREICH_QUELLEN:BEGIN \*\/\nconst AB_WERK_BEREICH_QUELLEN = )(.*)(;\n)/;
const each = (object, change) => Object.fromEntries(Object.entries(object).map(([k, v]) => [k, change(v)]));
const WITHOUT = {
  areas: () => [],
  lists: (modules) => modules.map((m) => ({ ...m, bereiche: each(m.bereiche, (b) => ({ ...b, sektionen: (b.sektionen || []).map((s) => ({ ...s, felder: (s.felder || []).filter((f) => !f.unterfelder && !/liste|mehrfach/i.test(f.typ)) })) })) })),
};
function without(text, what) {
  const changed = text.replace(AREAS, (_, a, modules, c) => a + JSON.stringify(WITHOUT[what](JSON.parse(modules))).replace(/</g, '\\u003c') + c);
  if (changed === text) throw new Error('no area modules found');
  return what === 'areas' ? changed.replace(/,?"instrumentTypUnterfeld":"instrument"/g, '') : changed;
}
const short = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 10);
module.exports = { chain, short, once, without };
