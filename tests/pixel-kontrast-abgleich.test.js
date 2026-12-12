'use strict';
/* pixel-kontrast-abgleich.test.js — die Ausnahmeliste der Pixel-Kontrast-Probe (U2-ADR-473 W6, 05.10.2026)
   Hält den Abgleich in tools/lib/pixel-kontrast.js: nur konkrete Einträge (Befund, Sicht, Element, Text), ein neuer Fund ist rot, ein Eintrag
   ohne Verstoß ebenso (Entfall), und die Liste steht im Zähler-Register. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PK = require('../tools/lib/pixel-kontrast.js');

const REPO = path.join(__dirname, '..');
const GL = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'e2e', 'fixtures', 'pixel-kontrast-grundlinie.json'), 'utf8'));
const alsFund = (b) => ({ ansicht: b.sicht, ort: b.ort, text: b.text, k: b.gemessen });

test('[Pixel-Kontrast·Ausnahmen] jeder Eintrag ist konkret und an einen Befund gebunden', () => {
  assert.ok(Array.isArray(GL.bekannt), 'die Liste ist da; leer ist der Zielzustand (seit 07.10.2026: Salbei mit Glas ab Werk, keine Ausnahme)');
  for (const b of GL.bekannt) {
    assert.match(b.befund, /^[A-Z0-9-]+$/, JSON.stringify(b));
    assert.match(b.sicht, /^(start|notfall|subdepot:[a-z]+|toast:[a-z]+)\/(tag|nacht|hochkontrast)$/, JSON.stringify(b));
    assert.ok(b.ort && !/[*?]/.test(b.ort) && b.text && b.text.length > 3, JSON.stringify(b));
  }
});

test('[Pixel-Kontrast·Ausnahmen] die bekannten Funde gleichen genau ab', () => {
  assert.deepEqual(PK.abgleichen(GL.bekannt.map(alsFund), GL.bekannt), { neu: [], luft: [] });
});

test('[Pixel-Kontrast·Ausnahmen·Rot-Beweis] ein neuer Fund ist rot, und ein Eintrag ohne Verstoß ebenso (Entfall)', () => {
  // Ein erfundener Eintrag vorn, damit die Probe auch bei leerer Liste etwas zu entfallen hat.
  const liste = [{ befund: 'PROBE-ENTFALL', sicht: 'start/tag', ort: '.probe-alt', text: 'Früher zu hell', gemessen: 3.9 }].concat(GL.bekannt);
  const funde = liste.slice(1).map(alsFund).concat([{ ansicht: 'start/tag', ort: '.probe', text: 'Neu und zu hell', k: 3.1 }]);
  const r = PK.abgleichen(funde, liste);
  assert.deepEqual(r.neu.map((f) => f.text), ['Neu und zu hell']);
  assert.deepEqual(r.luft, [liste[0]]);
});

