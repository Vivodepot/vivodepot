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
