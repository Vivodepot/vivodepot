'use strict';
/* EP7 (U2-ADR-112): die Erhebung der Texte ohne STRINGS-Bezug liest die Literale einer Zeile der Reihe nach.
   Anlass: Air-Lauf am Zugkopf 29.11.2026 rot an [Eigenschaft EP7]. In
   `ui.toast(importPlanAbweisungText(m.plan), 'fehler'); if (typeof ohneDaten === 'function') ohneDaten();`
   paarte die Suche das schließende Anführungszeichen von 'fehler' mit dem öffnenden von 'function' und meldete den Code
   dazwischen als Meldung an die Bürgerin. Rot-Beweis: gegen die alte Erhebung liefert die erste Probe den Fund
   „); if (typeof ohneDaten ===“ (nachgefahren 29.11.2026). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { erheben } = require('../tools/eigenschaften-z7-erheben.js');

test('[EP7·Literale·Rot-Beweis] Code zwischen zwei kurzen Literalen ist kein Text', () => {
  const zeile = "  if (m.ungueltig) { ui.toast(importPlanAbweisungText(m.plan), 'fehler'); if (typeof ohneDaten === 'function') ohneDaten(); return; }";
  assert.deepEqual(erheben(zeile), []);
});

test('[EP7·Literale·Gegenprobe] eine echte Meldung nach einem kurzen Literal wird weiter gefunden', () => {
  const zeile = "  ui.toast(x, 'warn'); toast('Die Datei konnte nicht gelesen werden');";
  const funde = erheben(zeile);
  assert.equal(funde.length, 1);
  assert.equal(funde[0].text, 'Die Datei konnte nicht gelesen werden');
  assert.equal(funde[0].klasse, 'meldung');
});

/* Der Bedienfluss am echten Bestand (U2-ADR-112): Meldungen und zugängliche Namen in Kern und Lese-App und in den Quelldateien,
   die der Bau in sie einsetzt. Beschriftungen aus Felddefinitionen fallen nach der ADR nicht darunter und zählen hier nicht. */
const fs = require('node:fs');
const path = require('node:path');
const REPO = path.join(__dirname, '..');
const BEDIENFLUSS = new Set(['meldung', 'zugaenglicher-name']);
function verstoesse(text) {
  return erheben(text).filter((f) => BEDIENFLUSS.has(f.klasse));
}
// Kopplung nach Muster (d): `probe.fuer` heisst exakt wie die pruefung:-Zeile in U2-ADR-112, `diskriminante` IST die Funktion.
const KOPPLUNG = { PROBEN: [
  { fuer: '[EP7·Bestand] keine Meldung und kein zugänglicher Name in Kern, Lese-App und ihren Quelldateien steht außerhalb von STRINGS', diskriminante: verstoesse },
] };
void KOPPLUNG;
const quelldateien = () => ['vivodepot.html', 'vivodepot-lesen.html'].concat(['checks', 'crypto', 'formats', 'migrations', 'outputs', 'transfers']
  .flatMap((ordner) => fs.readdirSync(path.join(REPO, ordner)).filter((d) => d.endsWith('.js')).map((d) => ordner + '/' + d)));

test('[EP7·Bestand] keine Meldung und kein zugänglicher Name in Kern, Lese-App und ihren Quelldateien steht außerhalb von STRINGS', () => {
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.ok(erheben(kern).length > 0, 'die Erhebung findet am Kern überhaupt Texte, sonst wäre die Null kein Ergebnis');
  const funde = quelldateien().flatMap((d) => verstoesse(fs.readFileSync(path.join(REPO, d), 'utf8')).map((f) => d + ':' + f.zeile + ' „' + f.text + '“'));
  assert.deepEqual(funde, []);
});

test('[EP7·Bestand·Rot-Beweis] eine Meldung oder ein zugänglicher Name, in den echten Kern gesetzt, wird gefunden', () => {
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  for (const zeile of ["  toast('Die Datei konnte nicht gelesen werden');", '  <button aria-label="Diese Seite bitte schließen"></button>']) {
    assert.equal(verstoesse(kern + '\n' + zeile).length, 1, zeile);
  }
});
