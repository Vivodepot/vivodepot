'use strict';
/* Nach einem Wurf der Migration steht jedes Modul der Datei wieder zur Wahl (14.12.2026, Kryptogutachten v1070 V-06,
   Befund V06-MIGRATIONSWURF-MODULE-UNMARKIERT, HOCH)
   Wirft depotNormalisieren beim Öffnen, holt _migrationVersuchen den Stand davor als JSON-Kopie zurück. Die Modul-Objekte sind
   damit neue Objekte, und die Markierung „nicht gewählt“ (_DEPOT_NICHT_GEWAEHLT, ein WeakSet über die alten Objekte) galt für
   sie nicht mehr. depotLaden markierte nur nach einer gelungenen Migration neu. So wirkten ungeprüfte Module der Datei
   (Register, Branding-CSS) ohne Wahl, und EINLASS_NUR_GEPRUEFT war umgangen. Der Sub-Weg markiert nach dem Wurf schon neu
   (subKontextBetreten); jetzt tut es auch depotLaden. Den Wurf erzeugt tests/import-a6-helfer.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const A6 = require('./import-a6-helfer.js');

const PW = 'zz-probe-V06-Passwort-2026!';
const SLOTS = ['brandingModule', 'stellensatzModule', 'rechtsraumModule'];
const fremd = (slot) => ({ name: 'zz-fremd-' + slot, version: '1.0.0', zzProbe: true });

async function oeffnen({ mitWurf = true, aendern = null } = {}) {
  const S = ladeKern().V;
  await S.depotAnlegen(PW);
  const d = S.getData();
  for (const slot of SLOTS) d[slot] = (Array.isArray(d[slot]) ? d[slot] : []).concat([fremd(slot)]);
  if (mitWurf) d.zzProbeMigrationWurf = true;
  const umschlag = await S.depotSerialisieren();
  const { V } = A6.kernMitWurf(aendern);
  await V.depotLaden(umschlag, PW);
  return V;
}
function ungewaehlteFremde(V) {
  const d = V.getData();
  const fremde = [];
  for (const slot of SLOTS) for (const m of (d[slot] || [])) if (m && m.zzProbe) fremde.push([slot, m]);
  return { fremde, offen: fremde.filter(([slot, m]) => !V._depotModulNichtGewaehlt(slot, m)).map(([slot]) => slot) };
}

test('[V06·Migrationswurf] nach dem Wurf steht jedes fremde Modul der Datei zur Wahl', async () => {
  const V = await oeffnen();
  assert.equal(V.migrationFehlerErgebnis().ok, false, 'Vorbedingung: die Migration hat geworfen');
  const { fremde, offen } = ungewaehlteFremde(V);
  assert.equal(fremde.length, SLOTS.length, 'Vorbedingung: die fremden Module sind im Depot');
  assert.deepEqual(offen, [], 'kein ungeprüftes Modul ist ohne Wahl wirksam');
});

test('[V06·Migrationswurf·Gegenprobe] ohne Wurf stehen die fremden Module ebenso zur Wahl', async () => {
  const V = await oeffnen({ mitWurf: false });
  assert.equal(V.migrationFehlerErgebnis(), null);
  assert.deepEqual(ungewaehlteFremde(V).offen, []);
});

test('[V06·Migrationswurf·Rot-Beweis] ohne das Neu-Markieren nach dem Wurf wären sie ohne Wahl wirksam', async () => {
  const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const STELLE = '    if (!_mig.ok) { _ankerMigrationFehler = _mig; _depotModuleNichtGewaehltMarkieren(data); }\n';
  assert.equal(KERN.split(STELLE).length, 2, 'Vorbedingung: die Stelle steht genau einmal im Kern');
  const ohneMarkieren = (q) => q.replace(STELLE, '    if (!_mig.ok) _ankerMigrationFehler = _mig;\n');
  const V = await oeffnen({ aendern: ohneMarkieren });
  assert.deepEqual(ungewaehlteFremde(V).offen, SLOTS);
});

/* Nachtrag: _modulFingerabdruck zählte einen eigenen Schlüssel „__proto__“ nicht mit (Object.assign und `raus[k] =` setzen dabei den
   Prototyp). Ein nachgeprüftes Modul behielte so seinen Beleg, auch wenn danach ein solcher Schlüssel dazukommt. */
test('[V06·Fingerabdruck] ein eigener Schlüssel „__proto__“ ändert den Abdruck, ein normales Modul behält ihn', () => {
  const { V } = ladeKern();
  const m = JSON.parse('{"name":"zz","version":"1.0.0","werte":{"a":1}}');
  const mitProto = JSON.parse('{"name":"zz","version":"1.0.0","werte":{"a":1},"__proto__":{"x":1}}');
  const tiefProto = JSON.parse('{"name":"zz","version":"1.0.0","werte":{"a":1,"__proto__":{"x":1}}}');
  assert.equal(V._modulFingerabdruck(m), '{"name":"zz","version":"1.0.0","werte":{"a":1}}', 'die Form für normale Module bleibt gleich');
  assert.notEqual(V._modulFingerabdruck(mitProto), V._modulFingerabdruck(m));
  assert.notEqual(V._modulFingerabdruck(tiefProto), V._modulFingerabdruck(m));
});
