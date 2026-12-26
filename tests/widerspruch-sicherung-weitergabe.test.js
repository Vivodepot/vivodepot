'use strict';
/* Der eigene Widerspruch der Person in Sicherung, Umzug und Weitergabe (30.11.2026). `eigeneWidersprueche` ist eine eigene Angabe der
   Person. Die Sicherung und ihre Wiederherstellung tragen sie vollständig, ebenso der Umzug (`vollExportJSON({ sensibel: true })`).
   Zurückgehalten wird sie nur in der Weitergabe an Dritte (`vollExportJSON()` ohne Freigabe), wie die Delegationsgeschichte.
   Two things hold it back: its place in the list, and the rule that a key in no list does not go out. Rot-Beweis: ohne die Einordnung hält die Regel
   ihn noch zurück; ohne beide gibt die Kern-Kopie ihn heraus, und als Struktur eingeordnet trotz der Regel auch. */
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
  const regel = '...Object.keys(kopie).filter((s) => !eingeordnet.has(s))';
  assert.equal(quelle.split(regel).length, 2, 'Vorbedingung: die Regel für nicht eingeordnete Schlüssel steht einmal im Kern');
  const struktur = 'const VOLLEXPORT_STRUKTURELL_SCHLUESSEL = Object.freeze([\n';
  assert.equal(quelle.split(struktur).length, 2, 'Vorbedingung: die Liste der Struktur steht einmal im Kern');
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    const anDritte = async (text) => {
      fs.writeFileSync(kopie, text);
      const { V } = await depot({ htmlPfad: kopie, backen: true });
      return weitergabe(V).eigeneWidersprueche;
    };
    const ohneEinordnung = quelle.replace(zeile, '');
    assert.deepEqual(await anDritte(ohneEinordnung), [], 'ohne die Einordnung hält die Regel für nicht eingeordnete Schlüssel');
    assert.deepEqual(await anDritte(quelle.replace(regel, '')), [], 'ohne die Regel hält die Einordnung');
    assert.deepEqual(await anDritte(ohneEinordnung.replace(regel, '')), LISTE, 'ohne beide ginge er hinaus');
    assert.deepEqual(await anDritte(ohneEinordnung.replace(struktur, struktur + zeile)), LISTE, 'als Struktur eingeordnet ginge er hinaus');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
