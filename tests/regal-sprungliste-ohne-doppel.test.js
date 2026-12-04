'use strict';
/* Regal und Sprungliste ohne Doppel (Entscheid 02.12.2026). Unter dem Regal eines Bereichs steht eine Sprungliste für die
   Sektionen, die keine Regal-Karte tragen (nichtInstrumentSprunglisteHTML). Die Karten der Logikmodule fehlten in der Menge
   der abgedeckten Sektionen; der Erbschein-Vorbereitungsauszug stand darum in „Vorsorge & Recht“ zweimal: als Karte im Regal
   und noch einmal in der Sprungliste.
   - [Ohne Doppel] Keine Sektion des Bereichs steht zugleich als Karte im Regal und in der Sprungliste.
   - [Rot-Beweis] Der Kern mit der alten Zeile (nur eingebaute Module abgedeckt) zeigt das Doppel; die Prüfung meldet es. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const BINDUNGEN = ['vorsorgeRegalHTML', 'nichtInstrumentSprunglisteHTML'];
const NEU = 'const abgedeckt = new Set(VORSORGE_MODULE.concat(logikModuleAlsKarten()).filter(m => m && m.sektor === sektorId).map(m => m.id));';
const ALT = 'const abgedeckt = new Set(VORSORGE_MODULE.filter(m => m.sektor === sektorId).map(m => m.id));';

async function doppel(opts) {
  const { V } = ladeKern({ ...opts, zusatzBindungen: BINDUNGEN });
  await V.depotAnlegen('regal-sprungliste-pw-2026');
  const regal = V.__zusatz.vorsorgeRegalHTML('advanceCare');
  const liste = V.__zusatz.nichtInstrumentSprunglisteHTML('advanceCare');
  const karten = [...regal.matchAll(/data-modul-karte="([^"]+)"/g)].map((m) => m[1]);
  const spruenge = new Set([...liste.matchAll(/href="#sek-([^"]+)"/g)].map((m) => m[1]));
  assert.ok(karten.includes('erbschein-vorbereitung'), 'Vorbedingung: der Erbschein-Auszug steht als Karte im Regal');
  return karten.filter((id) => spruenge.has(id));
}

test('[Regal·Sprungliste·Ohne Doppel] keine Sektion steht als Regal-Karte und noch einmal in der Sprungliste', async () => {
  assert.deepEqual(await doppel({}), []);
});

test('[Regal·Sprungliste·Rot-Beweis] mit der alten Zeile steht der Erbschein-Auszug doppelt, die Prüfung meldet es', async () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(NEU).length - 1, 1, 'die Zeile steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regal-sprungliste-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, kern.replace(NEU, ALT));
    assert.deepEqual(await doppel({ htmlPfad: kopie, backen: true }), ['erbschein-vorbereitung']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
