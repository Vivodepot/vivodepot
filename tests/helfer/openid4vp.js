'use strict';
/* crypto/openid4vp.js for probes (U2-ADR-501, 502): the functions of a loaded kernel under short names, the text of the file, and a kernel with one line
   of the file changed, for probes that must turn red. The file on the disk stays as it is. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const FILE = 'crypto/openid4vp.js';
const TEXT = fs.readFileSync(path.join(__dirname, '..', '..', FILE), 'utf8');
const CODE = TEXT.replace(/\/\*[\s\S]*?\*\//g, '');
const BINDINGS = ['PLACE_REQUEST_FUNCTIONS', '_PRESENTATION_OFFER'];

/* `extra` = V.__zusatz of a kernel loaded with BINDINGS. */
function functionsOf(extra) {
  const f = extra.PLACE_REQUEST_FUNCTIONS;
  return {
    checkRequest: f['openid4vp.check-request'], buildPresentation: f['openid4vp.build-presentation'], encryptResponse: f['openid4vp.encrypt-response'],
    bindClientId: f['openid4vp.bind-client-id'], requestReasons: f['openid4vp.request-reasons'](), presentationReasons: f['openid4vp.presentation-reasons'](),
    responseReasons: f['openid4vp.response-reasons'](), registrationMostSeconds: f['openid4vp.registration-most-seconds'](), offer: extra._PRESENTATION_OFFER,
  };
}

/* A built kernel whose copy of the file has `after` in place of `before`; `before` must stand once in the file and once in the kernel's copy of it. */
function weakenedKernel(before, after, purpose) {
  assert.equal(TEXT.split(before).length, 2, 'precondition (' + purpose + '): the line stands once');
  const html = require('../load-kern.js').ladeKern().html;
  const inKernel = TEXT.trimEnd();
  assert.equal(html.split(inKernel).length, 2, 'precondition: the kernel carries the file once');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-openid4vp-red-'));
  const p = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(p, html.replace(inKernel, () => inKernel.replace(before, () => after)));
  return { p, away: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

module.exports = { FILE, TEXT, CODE, BINDINGS, functionsOf, weakenedKernel };
