'use strict';
/* DIE MELDUNG NACH DEM ABLEGEN NENNT DIE ART DES DOKUMENTS (Befund 30.11.2026). Beim Ablegen eines Entlassbriefs meldete die App
   „Laborbefund abgelegt“: die medizinischen Typen (Module der Art dokumenttyp@1) tragen kein eigenes `fertig`, und der Rückfall war ein fester Satz.
   Jetzt trägt das Sprachmodul den Satz mit {art}, der Kern setzt die Bezeichnung des Typs ein (flowImportAutoritativ).
   Rot-Beweis: am Zugkopf vor diesem Stück meldet der Entlassbrief „Laborbefund abgelegt (Original, unverändert).“ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');

const PATIENTIN = path.join(__dirname, '..', 'tools', 'vorfuehrung', 'patientin');

async function meldungBeimAblegen(datei) {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('meldung-dokumentart-pw-2026');
  V.akteurSelbstErklaeren('T');
  const meldungen = [];
  V.ui.toast = (text, art) => meldungen.push({ text: String(text), art });
  const id = V.flowImportAutoritativ(null, fs.readFileSync(path.join(PATIENTIN, datei), 'utf8'));
  assert.ok(id, datei + ' liegt in der Mappe');
  await V._internAutoSpeichernAbschluss();   // die Meldung kommt erst nach dem stillen Sichern
  await new Promise((r) => setTimeout(r, 0));
  return { V, ok: meldungen.filter((m) => m.art === 'ok').map((m) => m.text) };
}

test('[Ablegen·Meldung] ein Entlassbrief meldet „Entlassbrief abgelegt“, ein Laborbefund „Laborbefund abgelegt“', async () => {
  const brief = await meldungBeimAblegen('entlassbrief.json');
  assert.deepEqual(brief.ok, [String(brief.V.STRINGS.importAutoritativFertig).replace('{art}', brief.V.STRINGS.importHdrBeschriftung)]);
  assert.match(brief.ok[0], /^Entlassbrief abgelegt/);
  assert.ok(!brief.ok[0].includes('Laborbefund'), 'kein „Laborbefund“ beim Entlassbrief');
  const labor = await meldungBeimAblegen('laborbefund-hba1c.json');
  assert.match(labor.ok[0], /^Laborbefund abgelegt/);
});

test('[Ablegen·Meldung·Quelle] jeder medizinische Typ bekommt seinen Satz aus dem Modul, kein Satz bleibt mit {art} stehen', async () => {
  const { V } = await meldungBeimAblegen('laborbefund-hba1c.json');
  assert.match(String(V.STRINGS.importAutoritativFertig), /\{art\}/, 'der Satz im Sprachmodul trägt {art}');
  for (const d of V.MED_DOK_TYPEN) {
    const satz = String(V.STRINGS.importAutoritativFertig).replace('{art}', d.label);
    assert.ok(satz.startsWith(d.label) && !satz.includes('{'), d.typ + ': ' + satz);
  }
});
