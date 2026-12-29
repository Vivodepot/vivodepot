'use strict';
/* Notfall-Sicht nach dem Designhandbuch (19.12.2026):
   - der Verweis „zur Eingabe“ an jeder Notfall-Zeile ist ein Knopf und hat dessen Trefferfläche: --treffer-knopf
     (am Rechner mit Maus wie im Dummy, am Handy und mit dem Finger --treffer = 44 px). Vorher stand er fest auf 32 px.
   - die Gruppen der Notfall-Sicht tragen keinen Rahmen; sie trennen sich über ihre weiße Fläche vom Seitengrund.
   Rot gegen den alten Stand: min-height/height 32px und border: 1px solid var(--line-feiner …). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const SCHUTZ = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/grundstil/grundstil-modul.json'), 'utf8')).schutz;
const GRUNDLAGE = fs.readFileSync(path.join(REPO, 'tools/erscheinung/stil/grundlage.css'), 'utf8');

const schutzStil = () => SCHUTZ.replace(/\/\*[\s\S]*?\*\//g, '');
function regel(selektor, stil = schutzStil()) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\#]/g, '\\$&');
  const m = new RegExp('(^|[}\\s])' + esc + '\\s*\\{([^{}]*)\\}').exec(stil);
  assert.ok(m, 'Regel fehlt: ' + selektor);
  return m[2];
}
const wert = (r, eig) => { const m = new RegExp('(?:^|[;\\s])' + eig + '\\s*:\\s*([^;]+?)\\s*(?:!important)?\\s*(?:;|$)').exec(r); return m ? m[1].trim() : null; };

const TREFFER = 'max(32px, var(--treffer-knopf, 44px))';   // die Untergrenze hält, auch wenn ein Erscheinungsbild das Token kleiner setzt

test('[Notfall·Treffer] der Verweis zur Eingabe misst wie ein Knopf: --treffer-knopf mit Untergrenze', () => {
  const r = regel('.quick-frame .quick-edit');
  for (const eig of ['min-height', 'min-width', 'height']) {
    assert.equal(wert(r, eig), TREFFER, eig + ' kommt aus dem Token der Trefferfläche und fällt nie unter 32 px');
  }
});

test('[Notfall·Treffer] das Token wächst am Handy und mit dem Finger auf 44 px', () => {
  assert.match(GRUNDLAGE, /--treffer:\s*44px/, '--treffer ist 44 px');
  assert.match(GRUNDLAGE, /--treffer-knopf:\s*34px/, 'am Rechner mit Maus 34 px wie im Dummy');
  assert.match(GRUNDLAGE, /@media \(max-width: 767px\), \(pointer: coarse\)\s*\{\s*:root\s*\{[^}]*--treffer-knopf:\s*var\(--treffer\)/,
    'schmal oder mit dem Finger gilt --treffer');
});

test('[Notfall·Fläche] die Notfall-Gruppe trennt sich über die Fläche, ohne Rahmen', () => {
  const r = regel('.quick-group');
  assert.match(wert(r, 'border') || '', /^(0|none)$/, 'kein Rahmen um die Gruppe');
  assert.equal(wert(r, 'background'), 'var(--white)', 'die Gruppe hat ihre eigene Fläche');
  assert.equal(wert(regel('html.high-contrast .quick-group'), 'border'), '1px solid var(--line)', 'hoher Kontrast: Gruppe und Grund sind gleich weiß, der Rahmen trennt');
});

test('[Rot-Beweis] die Regeln des Stands davor tragen 32 px und einen Rahmen', () => {
  const alt = '.quick-frame .quick-edit { min-height: 32px; height: 32px; } .quick-group { border: 1px solid var(--line-feiner); }';
  assert.notEqual(wert(regel('.quick-frame .quick-edit', alt), 'min-height'), TREFFER);
  assert.notEqual(wert(regel('.quick-frame .quick-edit', '.quick-frame .quick-edit { min-height: var(--treffer-knopf); }'), 'min-height'), TREFFER, 'ohne Untergrenze');
  assert.throws(() => regel('html.high-contrast .quick-group', alt), /Regel fehlt/, 'ohne Rahmen im hohen Kontrast');
  assert.doesNotMatch(wert(regel('.quick-group', alt), 'border'), /^(0|none)$/);
});
