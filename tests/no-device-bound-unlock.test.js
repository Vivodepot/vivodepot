'use strict';
/* U2-ADR-491: no unlock path through WebAuthn. The delivered code never calls navigator.credentials.
   Measured on the source files a product is built from: the applications in the repository root, their code folders and the
   service workers. Comments count as well, so a disabled call cannot stay behind. This holds until an ADR allows a
   device-bound path; then this probe changes together with that ADR. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const CODE = /\.(?:js|mjs|html)$/;
// Never delivered to a person's browser: tooling, probes and documentation; `_arbeitsbaeume` holds other work trees with their own probes.
const NOT_DELIVERED = new Set(['node_modules', '_arbeitsbaeume', 'tests', 'tools', 'docs', 'scripts', 'hooks', 'examples']);
const FORMS = [
  /\bnavigator\s*(?:\?\.|\.)\s*credentials\b/,
  /\bnavigator\s*(?:\?\.)?\s*\[\s*['"`]credentials['"`]\s*\]/,
  /\{[^{}]*\bcredentials\b[^{}]*\}\s*=\s*(?:(?:window|self|globalThis)\s*\.\s*)?navigator\b/,
  /\bPublicKeyCredential\b/,
];

const callsIn = (text) => FORMS.filter((form) => form.test(text)).map(String);

function deliveredFiles(dir = REPO, depth = 0) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || (depth === 0 && NOT_DELIVERED.has(entry.name))) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...deliveredFiles(full, depth + 1));
    else if (entry.isFile() && CODE.test(entry.name) && !(depth === 0 && /^playwright\.config/.test(entry.name))) found.push(path.relative(REPO, full).split(path.sep).join('/'));
  }
  return found;
}

test('[Unlock·WebAuthn] no delivered file calls navigator.credentials', () => {
  const files = deliveredFiles();
  for (const f of ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html', 'sw.js']) assert.ok(files.includes(f), f + ' is measured');
  for (const d of ['crypto/', 'formats/', 'transfers/']) assert.ok(files.some((f) => f.startsWith(d)), d + ' is measured');
  const hits = files.flatMap((f) => callsIn(fs.readFileSync(path.join(REPO, f), 'utf8')).map((form) => f + ': ' + form));
  assert.deepEqual(hits, [], 'U2-ADR-491 rules out an unlock path bound to a device');
});

test('[Unlock·WebAuthn·Rot-Beweis] each way of writing the call is found in the real application, similar words are not', () => {
  const app = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const planted = [
    'await navigator.credentials.get({ publicKey: o });',
    'await window.navigator?.credentials?.create(o);',
    "navigator['credentials'].get(o);",
    'const { credentials } = navigator;',
    'if (window.PublicKeyCredential) weiter();',
  ];
  for (const line of planted) assert.equal(callsIn(app + '\n<script>' + line + '</script>').length, 1, line);
  for (const line of ["fetch(u, { credentials: 'omit' });", 'const credentials = await listCredentials(wallet);', 'navigator.clipboard.writeText(t);']) {
    assert.deepEqual(callsIn(line), [], line);
  }
});
