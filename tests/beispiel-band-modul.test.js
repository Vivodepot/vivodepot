'use strict';
/* beispiel-band-modul.test.js — die Form des Bands, das im erfundenen Beispiel unter der Kopfleiste steht (Designhandbuch 14.12.2026:
   keine Rahmen um Abschnitte, eine Marke statt eines Hinweises). Geprüft wird nur das gebaute Erscheinungsbild-Modul. Marke und
   Kurzsatz kommen mit dem Kern-Teil, der das Band baut; bis dahin zeigt die Anwendung den bisherigen Hinweis mit vollem Satz. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const STIL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'), 'utf8')).stil.dummy;

function pruefeBand(STIL) {
  const regel = (sel) => { const m = STIL.match(new RegExp('(?:^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}')); return m ? m[1] : null; };
  const band = regel('.beispiel-band');
  assert.ok(band, 'die Regel des Bands steht im Erscheinungsbild-Modul');
  assert.match(band, /grid-column: 1 \/ 3;/, 'über die ganze Breite unter der Kopfleiste');
  assert.match(band, /background: var\(--salbei-light\);/, 'Fläche Salbei');
  assert.doesNotMatch(band, /border/, 'kein Rahmen');
  assert.doesNotMatch(band, /:\s*-?\d+(\.\d+)?px/, 'nur Token, keine freien Zahlen');
  assert.match(STIL, /\n#app\.an\.mit-beispiel-band \{ grid-template-rows: var\(--mass-kopfleiste\) auto 1fr; \}/, 'eigene Zeile am Schreibtisch');
  assert.match(STIL, /@media \(max-width: 767px\) \{[^@]*#app\.an\.mit-beispiel-band \{ grid-template-rows: auto auto 1fr; \}/, 'eigene Zeile am Handy');
  assert.match(STIL, /@media \(max-width: 767px\) \{[^@]*\.beispiel-band-text \{ position: absolute;[^}]*clip-path: inset\(50%\)/, 'am Handy bleibt der Kurzsatz für Vorleseprogramme, sichtbar sind Marke und Knopf');
}

test('[Beispiel·Band·Form] Fläche statt Rahmen, eigene Zeile im Raster, am Handy eine Zeile aus Marke und Knopf', () => {
  pruefeBand(STIL);
});

test('[Beispiel·Band·Rot-Beleg] ein Rahmen am Band und eine fehlende Zeile im Raster werden gefunden', () => {
  assert.throws(() => pruefeBand(STIL.replace('background: var(--salbei-light);', 'background: var(--salbei-light); border: 1px solid var(--ink);')), /Rahmen|border|kein Rahmen/i);
  assert.throws(() => pruefeBand(STIL.replace('grid-template-rows: var(--mass-kopfleiste) auto 1fr;', 'grid-template-rows: var(--mass-kopfleiste) 1fr;')), /eigene Zeile am Schreibtisch/);
});
