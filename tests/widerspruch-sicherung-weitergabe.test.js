'use strict';
/* Der eigene Widerspruch der Person in Sicherung, Umzug und Weitergabe (30.11.2026). `eigeneWidersprueche` ist eine eigene Angabe der
   Person. Die Sicherung und ihre Wiederherstellung tragen sie vollständig, ebenso der Umzug (`vollExportJSON({ sensibel: true })`).
   Zurückgehalten wird sie nur in der Weitergabe an Dritte (`vollExportJSON()` ohne Freigabe), wie die Delegationsgeschichte.
   Rot-Beweis: eine Kern-Kopie ohne die Einordnung gibt den Widerspruch auch in der Weitergabe an Dritte heraus. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'widerspruch-sicherung-2026';
const LISTE = [{ id: 'w-1', erklaertAm: '2026-11-30T10:00:00.000Z', gegenstand: 'Weitergabe an die Schule' }];

async function depot(ladeOpt) {
  const k = ladeKern(ladeOpt);
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Person');
  k.V.getData().eigeneWidersprueche = JSON.parse(JSON.stringify(LISTE));
  return k;
}
const weitergabe = (V, opt) => { const r = V.vollExportJSON(opt); return (typeof r === 'string' ? JSON.parse(r) : r).depot; };

test('[Widerspruch·Sicherung] Sicherung und Wiederherstellung tragen den Widerspruch vollständig', async () => {
  const { V } = await depot();
  const sicherung = await V.depotSerialisieren(PW);
  const { V: V2 } = ladeKern();
  const wieder = await V2.depotLaden(sicherung, PW);
  assert.deepEqual(wieder.eigeneWidersprueche, LISTE);
});

test('[Widerspruch·Umzug] der Umzug mit Freigabe trägt ihn vollständig, die Weitergabe an Dritte hält ihn zurück', async () => {
  const { V } = await depot();
  assert.deepEqual(weitergabe(V, { sensibel: true }).eigeneWidersprueche, LISTE, 'Umzug');
  const dritte = weitergabe(V).eigeneWidersprueche;
  assert.ok(!dritte || (Array.isArray(dritte) && dritte.length === 0), 'Weitergabe an Dritte: zurückgehalten');
});

test('[Widerspruch·Weitergabe·Rot-Beweis] ohne die Einordnung ginge der Widerspruch an Dritte', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const zeile = "  'eigeneWidersprueche',\n";
  assert.equal(quelle.split(zeile).length, 2, 'Vorbedingung: die Einordnung steht einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-widerspruch-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, quelle.replace(zeile, ''));
    const { V } = await depot({ htmlPfad: kopie, backen: true });
    assert.deepEqual(weitergabe(V).eigeneWidersprueche, LISTE);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
