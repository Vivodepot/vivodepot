'use strict';
/* Die zwei Stellen, die das Register der Messwerte nach dem Code durchsehen (das PDF der Messwerte, _messwertePdfModell, und die
   Wiedererkennung beim Aufnehmen, messwerteAufnehmen), prüfen den Code mit _messwertCode — dasselbe Prädikat, mit dem das Register
   einen Eintrag aufnimmt (_messwertBereinigt). Jeder Messwert, den das Register hält, kommt an beiden Stellen durch; keiner fällt still
   heraus (Klassenprobe in tests/studio-option-ohne-code.test.js: Code-Werte nicht nach dem Code filtern).
   [Messwerte·Code·Durch]   jeder aufgenommene Messwert steht im PDF und wird beim zweiten Import wiedererkannt
   [Messwerte·Code·Durch·Rot-Beweis] ein Kern mit einem strengeren Prädikat verliert Werte im PDF und legt sie doppelt an */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const G = require(path.join(__dirname, '..', 'tools', 'geraete-export-synthetisch.js'));

const MODUL = JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(path.join(__dirname, '..'), path.join(__dirname, '..', 'tools', 'geraete-apple-health-modul.json')), 'utf8')); // zuschnitt-privat: öffentlich das erfundene Gegenstück
const KERN = path.join(__dirname, '..', 'vivodepot.html');

function kernMit(ersetzen) {
  let html = fs.readFileSync(KERN, 'utf8');
  for (const [alt, neu] of ersetzen) {
    assert.equal(html.split(alt).length, 2, 'die Stelle steht genau einmal im Kern: ' + alt.slice(0, 60));
    html = html.replace(alt, neu);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messwerte-code-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, html);
  try { return ladeKern({ htmlPfad: datei, backen: true }).V; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function beideStellen(V) {
  await V.depotAnlegen('Messwerte-Code-2026!');
  const d = V.getData();
  d.formatModule = [MODUL];
  V.setData(d);
  const { zip } = G.appleExportZip({ tage: 2, seed: 3 });
  const lesen = () => V.messreiheLesen(V.messreiheKanaele()[0], new Uint8Array(zip), { importiert: '2026-12-05T10:00:00Z', datei: { name: 'export.zip' } });
  const a = V.messwerteAufnehmen((await lesen()).eintraege);
  const bestand = V.messwerteListe().length;
  const pdf = V._messwertePdfModell('health');
  const imPdf = pdf ? pdf.bereiche[0].sektionen.reduce((n, s) => n + s.zeilen.length, 0) : 0;
  const b = V.messwerteAufnehmen((await lesen()).eintraege);
  return { neu: a.neu, bestand, imPdf, zweitNeu: b.neu, zweitDa: b.schonDa, nachher: V.messwerteListe().length };
}

test('[Messwerte·Code·Durch] jeder aufgenommene Messwert steht im PDF und wird beim zweiten Import wiedererkannt', async () => {
  const r = await beideStellen(ladeKern().V);
  assert.ok(r.neu > 0 && r.bestand === r.neu, 'Vorbedingung: Werte im Register');
  assert.equal(r.imPdf, r.bestand, 'jeder Messwert des Registers steht im PDF');
  assert.deepEqual([r.zweitNeu, r.zweitDa, r.nachher], [0, r.bestand, r.bestand], 'derselbe Import noch einmal: alles wiedererkannt');
});

test('[Messwerte·Code·Durch·Rot-Beweis] ein Kern mit einem strengeren Prädikat verliert Werte im PDF und legt sie doppelt an', async () => {
  const streng = "(m) => m && _messwertCode(m.code) && m.art === 'tag')";
  const V = kernMit([
    ["messwerteListe().filter((m) => m && _messwertCode(m.code))", 'messwerteListe().filter(' + streng],
    // Seit dem Doppel-Fix (09.12.2026) führt messwerteAufnehmen die bekannten Werte als Map Schlüssel → Stelle; dasselbe Prädikat.
    ["ziel.messwerte.forEach((e, i) => { if (e && _messwertCode(e.code)) bekannt", "ziel.messwerte.forEach((e, i) => { if (e && _messwertCode(e.code) && e.art === 'tag') bekannt"],
  ]);
  const r = await beideStellen(V);
  assert.ok(r.imPdf < r.bestand, 'Einzelwerte fehlen im PDF — die Probe oben fiele');
  assert.ok(r.zweitNeu > 0, 'Einzelwerte kommen doppelt — die Probe oben fiele');
});
