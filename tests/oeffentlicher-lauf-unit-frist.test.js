'use strict';
/* Probe zu tools/lib/kind-mit-frist.js und zum unit-Teil von tools/oeffentlicher-lauf-beleg.js (13.12.2026): Im öffentlichen Probelauf
   stand `npm test` dreimal bis zur Job-Frist stumm und ohne Urteil. Jetzt geht die Ausgabe sofort weiter, und eine Zeitgrenze vor der
   Job-Frist beendet die ganze Prozessgruppe mit einem Grund, den das Urteil nennt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = path.join(__dirname, '..');
const WACHE = path.join(REPO, 'tools', 'lib', 'kind-mit-frist.js');
const KF = require(WACHE);
const L = require(path.join(REPO, 'tools', 'oeffentlicher-lauf-beleg.js'));

function ordner() { return fs.mkdtempSync(path.join(os.tmpdir(), 'unit-frist-')); }
function lebt(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

test('[Öffentlicher Lauf·Unit-Frist] die Frist liegt vor der Job-Frist von 120 Min und weit über einem grünen Lauf', () => {
  assert.equal(L.UNIT_FRIST_S, 5400);
  assert.ok(L.UNIT_FRIST_S < 120 * 60 - 15 * 60, 'Luft für Klonen, Zuschnitt, npm ci und Browser vor dem unit-Teil');
  assert.equal(L.unitFristMs({}), 5400 * 1000);
  assert.equal(L.unitFristMs({ VD_OEFFENTLICH_UNIT_FRIST_S: '60' }), 60000);
  assert.equal(L.unitFristMs({ VD_OEFFENTLICH_UNIT_FRIST_S: '0' }), 5400 * 1000, 'ohne gültige Zahl gilt die Vorgabe');
});

test('[Öffentlicher Lauf·Unit-Frist] ein hängender Lauf endet an der Frist mit Grund, die ganze Gruppe ist beendet', () => {
  const o = ordner();
  try {
    const pidDatei = path.join(o, 'enkel.pid');
    // Das Kind startet einen Enkel, der ewig läuft, gibt eine Zeile aus und hängt dann selbst.
    const kind = `const { spawn } = require('node:child_process');
      const e = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
      require('node:fs').writeFileSync(${JSON.stringify(pidDatei)}, String(e.pid));
      console.log('fertig: tests/fertig.test.js'); setInterval(() => {}, 1000);`;
    const start = Date.now();
    const r = spawnSync(process.execPath, [WACHE, '1500', path.join(o, 'aus'), path.join(o, 'err'), process.execPath, '-e', kind], { encoding: 'utf8' });
    assert.equal(r.status, KF.EXIT_ZEITGRENZE, r.stderr);
    assert.ok(Date.now() - start < 15000, 'endet bald nach der Frist');
    assert.match(r.stdout, /fertig: tests\/fertig\.test\.js/, 'die Ausgabe ging während des Laufs weiter, nicht erst am Ende');
    assert.match(r.stderr, /\[kind-mit-frist\] ZEITGRENZE: lief länger als 2 s, Prozessgruppe beendet, kein Urteil — letzte Ausgabe: fertig: tests\/fertig\.test\.js/);
    assert.match(fs.readFileSync(path.join(o, 'aus'), 'utf8'), /fertig\.test\.js/, 'die Ausgabe liegt auch in der Datei');
    assert.match(fs.readFileSync(path.join(o, 'err'), 'utf8'), /ZEITGRENZE/);
    const enkel = Number(fs.readFileSync(pidDatei, 'utf8'));
    assert.equal(lebt(enkel), false, 'der Enkel wurde mit der Gruppe beendet');
  } finally { fs.rmSync(o, { recursive: true, force: true }); }
});

test('[Öffentlicher Lauf·Unit-Frist·Rot-Beweis] ein Lauf innerhalb der Frist behält seinen Exit-Code und bekommt keinen Grund', () => {
  const o = ordner();
  try {
    for (const code of [0, 3]) {
      const r = spawnSync(process.execPath, [WACHE, '20000', path.join(o, 'aus'), path.join(o, 'err'), process.execPath, '-e', `console.log('ok'); process.exit(${code})`], { encoding: 'utf8' });
      assert.equal(r.status, code, r.stderr);
      assert.doesNotMatch(r.stderr, /ZEITGRENZE/);
      assert.equal(fs.readFileSync(path.join(o, 'aus'), 'utf8'), 'ok\n');
    }
  } finally { fs.rmSync(o, { recursive: true, force: true }); }
});

test('[Öffentlicher Lauf·Unit-Frist] mitFrist meldet die Zeitgrenze als Abbruch, und das Urteil nennt sie', () => {
  const r = L.mitFrist(process.execPath, ['-e', "console.log('läuft noch: tests/haengt.test.js'); setInterval(() => {}, 1000)"], { cwd: REPO, env: process.env }, 1200);
  assert.equal(r.status, KF.EXIT_ZEITGRENZE);
  assert.equal(r.zeitgrenze, true);
  assert.match(r.abbruch, /^npm test lief länger als 1 s, Prozessgruppe beendet, kein Urteil — letzte Ausgabe: läuft noch: tests\/haengt\.test\.js/);
  // Zeigte die Ausgabe bis zur Frist schon eine rote Probe, nennt das Urteil trotzdem zuerst die Zeitgrenze.
  const beleg = { baum: 'b', unit: { exit: r.status, rot: ['[x] rot vor der Frist'], zeitgrenze: true, abbruch: r.abbruch }, e2e: { exit: 0, rot: [] } };
  const u = L.laufBelegPruefen(beleg, { baum: 'b' });
  assert.equal(u.ok, false);
  assert.match(u.grund, /brach ab.*npm test lief länger als 1 s/, 'die Zeitgrenze geht der roten Probe im Urteil vor');
  const z = L.teileZusammenfuehren([{ ...beleg, e2e: undefined, teil: 'unit' }, { baum: 'b', teil: 'e2e', e2e: { exit: 0, rot: [] } }]);
  assert.ok(!z.fehler, z.fehler);
  assert.match(L.laufBelegPruefen(z.beleg, { baum: 'b' }).grund, /npm test lief länger als 1 s/);
});

test('[Öffentlicher Lauf·Unit-Frist·Rot-Beweis] ohne Zeitgrenze bleibt das Urteil wie bisher', () => {
  const r = L.mitFrist(process.execPath, ['-e', "console.log('ok')"], { cwd: REPO, env: process.env }, 20000);
  assert.equal(r.status, 0);
  assert.equal(r.zeitgrenze, undefined);
  assert.equal(r.stdout, 'ok\n');
  assert.equal(L.laufBelegPruefen({ baum: 'b', unit: { exit: 0, rot: [] }, e2e: { exit: 0, rot: [] } }, { baum: 'b' }).ok, true);
  assert.match(L.laufBelegPruefen({ baum: 'b', unit: { exit: 1, rot: ['x'] }, e2e: { exit: 0, rot: [] } }, { baum: 'b' }).grund, /ist rot: x/);
});

/* Lauf 49145497667 (v1085, 13.12.2026): npm test stand zwei Stunden ohne Ausgabe, am Jobende beendete der Runner zwei verwaiste
   node-Prozesse. Ein Prozess, der npm test überlebt und die geerbte Ausgabe offen hält, hielt den alten spawnSync mit
   eingefangener Ausgabe bis zur Jobfrist auf: der wartet auf das Ende der Leitung, nicht auf das Ende von npm test. */
function waisenBefehl(sekunden) {
  return ['-e', `const k = require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, ${sekunden * 1000})'],`
    + ` { detached: true, stdio: ['ignore', 'inherit', 'inherit'] }); k.unref(); console.log('fertig ' + k.pid); process.exit(0);`];
}
const waisePid = (aus) => Number((/fertig (\d+)/.exec(aus) || [])[1]);

test('[Öffentlicher Lauf·Unit-Frist·Waise] ein Waise mit offener Ausgabe hält das Urteil nicht auf', () => {
  const t0 = Date.now();
  const r = L.mitFrist(process.execPath, waisenBefehl(30), { cwd: REPO, env: process.env }, 60000);
  try {
    assert.equal(r.status, 0, 'das Urteil ist der Exit von npm test');
    assert.equal(r.zeitgrenze, undefined);
    assert.ok(Date.now() - t0 < 10000, 'zurück, sobald npm test endet: ' + (Date.now() - t0) + ' ms');
    assert.match(r.stdout, /fertig \d+/);
  } finally { const p = waisePid(r.stdout); if (p && lebt(p)) process.kill(p, 'SIGKILL'); }
});

test('[Öffentlicher Lauf·Unit-Frist·Waise·Rot-Beweis] der frühere Weg wartet auf den Waisen', () => {
  const r = spawnSync(process.execPath, waisenBefehl(30), { cwd: REPO, encoding: 'utf8', timeout: 3000 });
  try {
    assert.equal(r.error && r.error.code, 'ETIMEDOUT', 'spawnSync mit eingefangener Ausgabe kehrt erst zurück, wenn die Leitung zu ist');
  } finally { const p = waisePid(r.stdout || ''); if (p && lebt(p)) process.kill(p, 'SIGKILL'); }
});
