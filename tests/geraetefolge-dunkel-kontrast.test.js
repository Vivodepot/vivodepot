'use strict';
/* Geräte-Folge: Nacht und Kontrast folgen dem Gerät, bis die Person in der Sitzung selbst schaltet.
   Statisch aus vivodepot.html gelesen, in einer vm-Sandbox mit gestubbtem matchMedia ausgeführt.
   Rot-Beweis: am Kern ohne den Block (Stand 6ac8b5be1) fehlt er, und die Fälle zu Nacht und Kontrast schlagen an. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');

function bau() {
  const kopf = KERN.indexOf('function toggleHtmlKlasse(');
  const von = KERN.indexOf('/* Geräte-Folge, Anfang');
  const bis = KERN.indexOf('/* Geräte-Folge, Ende */');
  assert.ok(kopf > 0 && von > kopf && bis > von, 'Block Geräte-Folge fehlt im Kern');
  const code = KERN.slice(kopf, bis) + '\nthis.__api = { geraeteFolgeStarten, geraeteFolgeAnwenden, toggleHtmlKlasse };';
  const klassen = new Set(); let spiegel = 0;
  const mqs = {};
  const sandbox = {
    document: { documentElement: { classList: {
      toggle: (k, an) => { const neu = an === undefined ? !klassen.has(k) : !!an; if (neu) klassen.add(k); else klassen.delete(k); return neu; },
      contains: (k) => klassen.has(k) } } },
    window: { matchMedia: (q) => (mqs[q] = mqs[q] || { matches: false, hoerer: [], addEventListener(t, f) { this.hoerer.push(f); } }) },
    a11ySchalterSpiegeln: () => { spiegel++; },
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const geraet = (q, an) => { const m = sandbox.window.matchMedia(q); m.matches = an; m.hoerer.forEach((f) => f()); };
  return { api: sandbox.__api, klassen, geraet, spiegel: () => spiegel, sandbox };
}
const DUNKEL = '(prefers-color-scheme:dark)', KONTRAST = '(prefers-contrast:more)';

test('[Geräte-Folge] Gerät dunkel setzt dark-mode beim Start, Gerät Kontrast setzt high-contrast', () => {
  const a = bau(); a.sandbox.window.matchMedia(DUNKEL).matches = true; a.api.geraeteFolgeStarten();
  assert.ok(a.klassen.has('dark-mode')); assert.ok(!a.klassen.has('high-contrast'));
  const b = bau(); b.sandbox.window.matchMedia(KONTRAST).matches = true; b.api.geraeteFolgeStarten();
  assert.ok(b.klassen.has('high-contrast')); assert.ok(!b.klassen.has('dark-mode'));
  assert.ok(a.spiegel() >= 1, 'a11ySchalterSpiegeln nach dem Setzen');
});

test('[Geräte-Folge] ein Gerätewechsel wird nachgezogen', () => {
  const a = bau(); a.api.geraeteFolgeStarten();
  assert.ok(!a.klassen.has('dark-mode'));
  a.geraet(DUNKEL, true); assert.ok(a.klassen.has('dark-mode'));
  a.geraet(KONTRAST, true); assert.ok(a.klassen.has('high-contrast'));
  a.geraet(DUNKEL, false); assert.ok(!a.klassen.has('dark-mode'));
});

test('[Geräte-Folge] die eigene Wahl gewinnt in der Sitzung', () => {
  const a = bau(); a.sandbox.window.matchMedia(DUNKEL).matches = true; a.api.geraeteFolgeStarten();
  a.api.toggleHtmlKlasse('dark-mode');           // Person schaltet Nacht aus
  assert.ok(!a.klassen.has('dark-mode'));
  a.geraet(KONTRAST, true); a.geraet(DUNKEL, true);
  assert.ok(!a.klassen.has('dark-mode') && !a.klassen.has('high-contrast'), 'Gerätewechsel ändert nichts mehr');
});

test('[Geräte-Folge] kein Speicher über die Sitzung, keine Farbe', () => {
  const block = KERN.slice(KERN.indexOf('/* Geräte-Folge, Anfang'), KERN.indexOf('/* Geräte-Folge, Ende */'));
  assert.doesNotMatch(block, /localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b|rgb\(|\.style\./);
});
