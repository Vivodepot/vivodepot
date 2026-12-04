'use strict';
/* toast-nacht-kontrast.test.js — Befund TOAST-NACHT-KONTRAST (HOCH, 06.10.2026)
   Nachts lagen die Toasts „OK“ und „Fehler“ bei 2,40 bzw. 2,85:1: die Schrift kam aus --white, das nachts selbst dunkel wird. Die Probe liest
   die Regel aus dem Ab-Werk-Modul „dummy“ (stil: grundlage und, für die Nacht, die Nachtregel der späteren stil-Teile, im Modul aus
   stil['salbei-glas']) und rechnet die Schrift gegen die Fläche je Ebene. Die Klasse hält die Pixel-Probe
   (tests/e2e/pixel-kontrast.spec.js, Toast-Messpunkt je Art und Modus). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../tools/erscheinung/erscheinungsbild-dummy-modul.json');
/* Stil des Ab-Werk-Moduls über stilVon (Kernstil, sobald das Modul keinen stil mehr trägt); ohne stilVon gilt modul.stil. */
const stilVon = require('../tools/erscheinungsbild-modul.js').stilVon || ((m) => m.stil);
// WCAG-Kontrast zweier #rrggbb-Farben (relative Leuchtdichte, sRGB).
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const leucht = (h) => { const r = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]); };
const kontrast = (a, b) => { const x = leucht(a), y = leucht(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const EBENEN = ['basis', 'dunkel', 'hochkontrast'];
function wert(ebene, name) {
  const t = Object.assign({}, M.basis, ebene === 'basis' ? {} : M[ebene]);
  let v = t[name];
  for (let i = 0; i < 8 && /^var\(/.test(v || ''); i++) v = t[v.slice(4, -1).trim()];
  return v;
}
/* Grundregel aus stil.grundlage; in der Ebene „dunkel“ überschreiben die Nachtregeln der späteren stil-Teile
   (Selektor mit html.dark-mode:not(.high-contrast), endet auf .toast.<art>) Schrift und Fläche, wie im Browser. */
function regel(art, ebene = 'basis', stil = stilVon(M)) {
  const m = new RegExp('\\.toast\\.' + art + '\\s*\\{([^}]*)\\}').exec(stil.grundlage);
  assert.ok(m, 'Regel .toast.' + art + ' fehlt im Modul');
  const farbe = /(?:^|;)\s*color:\s*var\((--[a-z0-9-]+)\)/.exec(m[1]); const flaeche = /background:\s*var\((--[a-z0-9-]+)\)/.exec(m[1]);
  const r = { schrift: farbe ? farbe[1] : null, flaeche: flaeche[1] };
  if (ebene !== 'dunkel') return r;
  for (const [teil, css] of Object.entries(stil)) {
    if (teil === 'grundlage') continue;
    for (const n of String(css).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!n[1].split(',').some((sel) => /html\.dark-mode:not\(\.high-contrast\)/.test(sel) && new RegExp('\\.toast\\.' + art + '\\s*$').test(sel.trim()))) continue;
      const c = /(?:^|;)\s*color:\s*var\((--[a-z0-9-]+)\)/.exec(n[2]); const b = /background:\s*var\((--[a-z0-9-]+)\)/.exec(n[2]);
      if (c) r.schrift = c[1];
      if (b) r.flaeche = b[1];
    }
  }
  return r;
}

test('[Toast·Nacht] „OK“ und „Fehler“ halten 4,5:1 in Tag, Nacht und Hochkontrast', () => {
  for (const art of ['ok', 'fehler']) {
    assert.ok(regel(art).schrift, '.toast.' + art + ' setzt eine eigene Schriftfarbe');
    for (const e of EBENEN) {
      const r = regel(art, e);
      const k = kontrast(wert(e, r.schrift), wert(e, r.flaeche));
      assert.ok(k >= 4.5, art + '/' + e + ': ' + k.toFixed(2) + ':1');
    }
  }
});

test('[Toast·Nacht·Rot-Beweis] mit --white als Schrift fiele die Nacht durch (2,40 bzw. 2,85:1)', () => {
  // Mit den Werten von „dummy“ hält --white auf --success nachts 11,23:1 (--white nachts #1e2023, --success #d4d7d1) und taugt nicht
  // mehr als Gegenwert. Gegenwert für „OK“: ohne die Nachtregel der späteren stil-Teile bliebe nachts --auf-akzent auf --success
  // (#e9ede7 auf #d4d7d1 = 1,23:1). „Fehler“: --white auf --error nachts (#1e2023 auf #a33a2a = 2,49:1).
  const ohneNacht = regel('ok', 'dunkel', { grundlage: stilVon(M).grundlage });
  assert.ok(kontrast(wert('dunkel', ohneNacht.schrift), wert('dunkel', ohneNacht.flaeche)) < 4.5, 'ohne Nachtregel: ' + ohneNacht.schrift);
  assert.notEqual(regel('ok', 'dunkel').schrift, ohneNacht.schrift, 'die Nachtregel wird gelesen');
  assert.ok(kontrast(wert('dunkel', '--white'), wert('dunkel', '--error')) < 4.5);
});
