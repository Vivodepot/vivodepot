'use strict';
/* Die Deckkraft der Dialogfläche (Glas) ist ein Token des Erscheinungsbild-Moduls, kein fester Wert in App oder Studio:
   Profil „Salbei mit Glas“ führt --dialog-deckkraft in der Basis, App-Dialog und Studio-Dialog lesen es mit var(). Ein
   fest eingetragener rgba(255,255,255,.nn) in einer der beiden Dialogflächen ist rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
/* Stil des Ab-Werk-Moduls über stilVon (Kernstil, sobald das Modul keinen stil mehr trägt); ohne stilVon gilt modul.stil. */
const stilVon = require('../tools/erscheinungsbild-modul.js').stilVon || ((m) => m.stil);
const REPO = path.join(__dirname, '..');
const modul = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/erscheinungsbild-dummy-modul.json'), 'utf8'));
const studio = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');

const liestToken = (text, regel) => { const m = text.match(regel); return !!m && /var\(--dialog-deckkraft\)/.test(m[1]); };
test('das Modul trägt --dialog-deckkraft als Zahl zwischen 0 und 1', () => {
  const w = Number(modul.basis['--dialog-deckkraft']);
  assert.ok(w > 0 && w <= 1, 'Wert: ' + modul.basis['--dialog-deckkraft']);
});
test('die Dialogfläche der App im Modul liest das Token, kein fester Wert', () => {
  assert.ok(liestToken(stilVon(modul)['salbei-glas'], /#modal-rueck \.modal \{ background: ([^;]+);/), 'App-Dialog');
});
/* Das Studio bäckt seine Dialogfläche aus dem Ab-Werk-Modul (tools/studio-erscheinung-backen.js). Ist sie durchscheinend, liest sie
   das Token; ein fest eingetragenes rgba(255,255,255,.nn) ist rot, eine deckende Fläche aus einem Token (var(--white)) nicht. */
const studioDialog = (text) => { const m = text.match(/^dialog\.dlg \{[^}]*?background: ([^;]+);/m); return m ? m[1] : null; };
/* K-S2 (19.12.2026): das Glas des Studios steht im Studio-Modul ab Werk (Stil-Teil studio-glas, tools/erscheinung/erscheinungsbild-studio-modul.json),
   nicht mehr im Studio; das Studio selbst setzt keine Dialogfläche mit Wert. */
const studioModul = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/erscheinungsbild-studio-modul.json'), 'utf8'));
test('die Dialogfläche des Studios liest das Token oder ist deckend aus einem Token, kein fester Wert', () => {
  const w = studioDialog(studioModul.stil['studio-glas']);
  assert.ok(w, 'keine gebackene Dialogregel im Studio-Modul');
  assert.ok(/var\(--dialog-deckkraft\)/.test(w) || /^var\(--[a-z-]+\)$/.test(w), 'Studio-Dialog: ' + w);
  assert.ok(studioModul.basis['--dialog-deckkraft'] !== undefined || !/var\(--dialog-deckkraft\)/.test(w), 'das Modul bringt --dialog-deckkraft');
  assert.equal(studioDialog(studio), null, 'das Studio selbst trägt keine gebackene Dialogregel');
});

test('[Rot-Beweis] eine fest eingetragene Deckkraft in einer Dialogfläche fällt', () => {
  assert.equal(liestToken('#modal-rueck .modal { background: rgba(255,255,255,.72); }', /#modal-rueck \.modal \{ background: ([^;]+);/), false);
  assert.equal(liestToken('dialog.dlg { background: rgba(255,255,255,.72); }', /^dialog\.dlg \{ background: ([^;]+);/m), false);
  assert.equal(liestToken('', /^dialog\.dlg \{ background: ([^;]+);/m), false, 'eine fehlende Regel ist kein Grün');
});
