'use strict';
/* AN-15 (03.12.2026, MITTEL): Die Stärke eines Medikaments (Chip-Schlüssel strength, Schema 108) stand in PDF und QR (chipAusgabeZeile),
   am Bildschirm aber nicht: codeChipInhaltHTML setzte nur Name und Dosis zusammen. Das Blatt „Vor einem Arzttermin“ zeigte darum
   „Ramipril · 1-0-0“ statt „Ramipril 5 mg · 1-0-0“.
   - [Stärke·Bildschirm] jeder Teil der Ausgabezeile (Name, Stärke, Dosis) steht auch in der Bildschirmzeile, im Chip und im Feldwert.
   - [Stärke·Rot-Beweis] eine Bildschirmzeile ohne Stärke fällt durch dieselbe Prüfung. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const CHIP = { text: 'Ramipril', name: 'Ramipril', strength: '5 mg', dosis: '1-0-0' };

/* Die Prüfung: welche Teile der Ausgabezeile (PDF, QR) fehlen in einer Bildschirmzeile. Die Teile sind „Name Stärke“ und die weiteren
   Abschnitte der Ausgabezeile; geprüft wird der sichtbare Text der Bildschirmzeile. */
function fehltAmBildschirm(bildschirmHTML, ausgabeZeile) {
  const text = String(bildschirmHTML).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');
  return String(ausgabeZeile).split(' · ').map((t) => t.trim()).filter((t) => t && !text.includes(t));
}

test('[Stärke·Bildschirm] die Stärke steht am Bildschirm wie in PDF und QR', () => {
  const { V } = ladeKern();
  const feld = V.feldDefFuer('health', 'medicationOngoing');
  assert.ok(feld && feld.codeListe, 'Vorbedingung: Dauermedikation ist ein Feld mit Codeliste');
  const zeile = V.feldWertText(feld, [CHIP]);   // die Zeile für PDF und QR (chipAusgabeZeile)
  assert.match(zeile, /Ramipril 5 mg/, 'Vorbedingung: die Ausgabezeile trägt die Stärke');
  assert.deepEqual(fehltAmBildschirm(V.codeChipInhaltHTML(null, CHIP, []), zeile), [], 'Chip');
  assert.deepEqual(fehltAmBildschirm(V.feldWertHTML(feld, [CHIP]), zeile), [], 'Feldwert');
  // Steht die Stärke schon als eigener Abschnitt im Text, erscheint sie nicht doppelt.
  const alt = { text: 'Ramipril · 5 mg', strength: '5 mg' };
  assert.equal(V.codeChipInhaltHTML(null, alt, []).split('5 mg').length - 1, 1);
});

test('[Stärke·Rot-Beweis] eine Bildschirmzeile ohne Stärke fällt durch dieselbe Prüfung', () => {
  assert.deepEqual(fehltAmBildschirm('Ramipril · 1-0-0', 'Ramipril 5 mg · 1-0-0'), ['Ramipril 5 mg']);
  assert.deepEqual(fehltAmBildschirm('Ramipril 5 mg · 1-0-0', 'Ramipril 5 mg · 1-0-0'), []);
});
