'use strict';
/* A register of offices of its own for a call that issues certificates (tools/lib/office-register.js): `...freshOfficeRegister()` in its
   options. Each call gets a new one; a test about the register itself names its own file. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let ordner = null, n = 0;
function freshOfficeRegister() {
  if (!ordner) {
    ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'office-register-'));
    process.on('exit', () => { try { fs.rmSync(ordner, { recursive: true, force: true }); } catch (_) { /* already gone */ } });
  }
  return { registerPath: path.join(ordner, 'stellen-' + (++n) + '.json'), registerNew: true };
}
module.exports = { freshOfficeRegister };
