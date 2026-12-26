'use strict';
/* ════════════════════════════════════════════════════════════════════════
   office-register.js — which office has which identifier, for the tools that issue certificates (U2-ADR-366, addendum 2026-12-24)
   ────────────────────────────────────────────────────────────────────────
   Two offices with the same identifier could not be told apart in a depot. So a tool issues only with the register: an identifier
   that another office carries is refused, a new key of the same office needs the explicit confirmation, and the certificate then
   names the earlier keys. The rule itself stands once, in the issuer (assignOfficeId in vivodepot-vc-issuer.html); here is only
   the file: read, lock, write.

   THE ORDER. The register is written BEFORE the certificate. If a run breaks off in between, an identifier is taken without a
   certificate; the same office with the same key simply issues again. The other way round a certificate would exist that no
   register knows. The lock (`<file>.sperre`, lock-file.js) lies around the whole of both.

   A register that is missing is an error, not an empty one: a mistyped path would otherwise switch the check off without a word.
   Only `neu: true` (--office-register-new) creates it.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { atomarErsetzen } = require('./atomar-anlegen.js');
const { jsonLesen, unterSperre } = require('./lock-file.js');

const WAS = 'das Verzeichnis der Institutionen';

/* Runs `ausstellen(earlierKeys)` for `stamm` ({ anbieterId, anbieterName, publicKeyJwk }) under the lock. `ausstellen` signs and
   gives back the function that writes the certificate, or null when nothing was signed; the register is written in between.
   Throws with the reason when the identifier is refused. */
async function withOfficeRegister(ISSUER, { registerPath, neu, keyChange }, stamm, ausstellen) {
  if (!registerPath) throw new Error('--office-register <datei.json> fehlt: Ohne Verzeichnis der Institutionen wird kein Zertifikat ausgestellt.');
  const datei = path.resolve(registerPath);
  return unterSperre(datei, async () => {
    if (!fs.existsSync(datei) && neu !== true) throw new Error(WAS + ' gibt es nicht: ' + datei + ' (ein neues legt --office-register-new an)');
    const verzeichnis = fs.existsSync(datei) ? jsonLesen(datei, WAS) : ISSUER.officeRegisterNew();
    const vergabe = await ISSUER.assignOfficeId(verzeichnis, stamm, keyChange === true);
    if (!vergabe.ok) throw Object.assign(new Error(vergabe.grund + (keyChange === true ? '' : ' (in diesem Werkzeug: --key-change)')), { officeIdTaken: true });
    const schreiben = await ausstellen(vergabe.earlierKeys);
    if (typeof schreiben !== 'function') return false;
    atomarErsetzen(datei, JSON.stringify(vergabe.verzeichnis, null, 2) + '\n');
    schreiben();
    return true;
  });
}

/* The three options of the command line; takes them out of `argv`. */
function registerFromArgv(argv) {
  const schalter = (name) => { const i = argv.indexOf(name); if (i < 0) return false; argv.splice(i, 1); return true; };
  const i = argv.indexOf('--office-register');
  const registerPath = i < 0 ? undefined : argv.splice(i, 2)[1];
  return { registerPath, registerNew: schalter('--office-register-new'), keyChange: schalter('--key-change') };
}

module.exports = { withOfficeRegister, registerFromArgv };
