'use strict';
/* csp-bauen-ende.test.js — tools/csp-bauen.js beendet sich ohne Zeitgrenze von selbst (05.12.2026).
   Direkt gerufen blieb es nach „unverändert“ in process.exit stehen (V8, nodejs/node#62393); jetzt startet es sich über
   tools/lib/ohne-sparkplug.js mit --no-sparkplug neu. Die Probe ruft es so, wie ein Aufrufer ohne Schalter es ruft, mehrfach; die Frist hier ist nur der
   Fallschirm der Probe, nicht des Werkzeugs. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const WERKZEUG = path.join(__dirname, '..', 'tools', 'csp-bauen.js');
// Startet sich das Skript ohne --no-sparkplug über den gemeinsamen Helfer neu, bevor es etwas anderes lädt?
const AUFRUF = "require('./lib/ohne-sparkplug.js').neuStarten(module, __filename);";
function startetMitSchalterNeu(quelle) {
  const neu = quelle.indexOf(AUFRUF);
  const andere = quelle.split('\n').findIndex((z) => /require\('\.\/lib\//.test(z) && !z.includes('ohne-sparkplug'));
  const zeileNeu = neu < 0 ? -1 : quelle.slice(0, neu).split('\n').length - 1;
  return zeileNeu >= 0 && andere >= 0 && zeileNeu < andere;
}

test('[CSP-Bauen·Ende] direkt ohne Schalter gerufen endet csp-bauen von selbst mit rc 0, im Kind mit --no-sparkplug; Rot-Beweis: ohne Neustart erkannt', () => {
  const quelle = fs.readFileSync(WERKZEUG, 'utf8');
  assert.ok(startetMitSchalterNeu(quelle), 'csp-bauen startet sich vor dem ersten Laden mit --no-sparkplug neu');
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [WERKZEUG, '--check'], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.signal, null, 'kein Abbruch durch die Frist der Probe (Lauf ' + (i + 1) + ', ' + (Date.now() - t0) + ' ms)');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /\[csp-bauen\] grün/);
  }
  // Rot-Beweis: dieselbe Quelle ohne den Aufruf, und mit dem Aufruf erst nach dem Laden, fällt auf.
  const ohne = quelle.replace(AUFRUF + '\n', '');
  assert.notEqual(ohne, quelle);
  assert.equal(startetMitSchalterNeu(ohne), false);
  assert.equal(startetMitSchalterNeu(ohne.replace('module.exports', AUFRUF + '\nmodule.exports')), false, 'zu spät eingesetzt');
  const H = require('../tools/lib/ohne-sparkplug.js');
  assert.deepEqual(H.mitSchalter(H.mitSchalter(['x.js'])), [H.SCHALTER, 'x.js'], 'nie doppelt');
});
