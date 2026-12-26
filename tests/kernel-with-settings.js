'use strict';
/* A kernel whose rows of `format-angaben` a test has changed (U2-ADR-146): what the module says is data, so a probe can take a row away or put
   another one in and see that the kernel guesses nothing. `change` gets the rows of the assembled kernel; the result is `V` of that kernel. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

function kernelWithRegion(name, change, options) {
  const { html, V } = ladeKern({ zusatzBindungen: [name] });
  const start = '/* ' + name + ':BEGIN */', end = '/* ' + name + ':END */';
  const modules = JSON.parse(JSON.stringify(V.__zusatz[name]));
  change(modules);
  const i = html.indexOf(start), j = html.indexOf(end);
  if (!(i > 0 && j > i)) throw new Error('kernelWithRegion: the region is missing: ' + name);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-settings-'));
  try {
    const file = path.join(folder, 'vivodepot.html');
    fs.writeFileSync(file, html.slice(0, i) + start + '\nconst ' + name + ' = ' + JSON.stringify(modules).replace(/</g, '\\u003c') + ';\n' + html.slice(j));
    return ladeKern(Object.assign({}, options, { htmlPfad: file })).V;
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
const kernelWithSettings = (change, options) => kernelWithRegion('AB_WERK_FORMAT_ZUORDNUNGEN',
  (modules) => change(modules.find((m) => m.zuordnung === 'format-angaben').zeilen), options);
/* A kernel whose format modules (exports and imports) a test has changed; `change` gets the list of the modules. */
const kernelWithFormats = (change, options) => kernelWithRegion('AB_WERK_FORMAT_EINTRAEGE', change, options);
module.exports = { kernelWithRegion, kernelWithSettings, kernelWithFormats };
