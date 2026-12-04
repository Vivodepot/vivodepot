'use strict';
/* Die Register tragen die Formatvorlagen aus der einen Quelle (tools/erscheinung/vd-formate.css): formateZeilen() liest sie
   unverändert, die Register-Erzeuger setzen sie beim Bau in ihr Stilblatt; die Wurzel .vd-formate sitzt am body. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const F = require('../tools/formate-einbacken.js');

test('[Formate·Einbacken] die Region ist die Quelle Zeichen für Zeichen, zwischen den Marken', () => {
  const quelle = fs.readFileSync(F.QUELLE, 'utf8').replace(/\n+$/, '');
  assert.equal(F.regionErzeugen(), F.BEGIN + '\n' + quelle + '\n' + F.ENDE + '\n');
});

test('[Formate·Einbacken] die Register bauen die Region und die Wurzel in ihre Seite', () => {
  const region = F.regionErzeugen().trim();
  const baustein = require('../tools/bausteinregister-bauen.js').bauen().html;
  assert.ok(baustein.includes(region), 'Bausteinregister trägt die Region');
  assert.match(baustein, /<body class="vd-formate">/);
  // Das Feldregister prüft dasselbe in seiner eigenen Probe [Feldregister·Formate].
});

test('[Formate·Einbacken·Rot-Beweis] eine geänderte Quelle ändert die Region, nichts backt dazwischen', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-formate-'));
  try {
    const q = path.join(tmp, 'vd-formate.css');
    fs.writeFileSync(q, fs.readFileSync(F.QUELLE, 'utf8') + '.vd-probe-marke { color: red; }\n');
    assert.notEqual(F.regionErzeugen(q), F.regionErzeugen());
    assert.ok(F.formateZeilen(q).includes('.vd-probe-marke { color: red; }'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
