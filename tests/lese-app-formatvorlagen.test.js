'use strict';
/* ═════════════════════════════════════════════════════════════════
   Lese-App · Formatvorlagen aus VD-FORMATE (30.11.2026, komplettes Design für v1075)
   ─────────────────────────────────────────────────────────────────
   Wie das Studio: die Lese-App bäckt den Block VD-FORMATE mit derselben Funktion (formateErzeugen) in die Region
   LESEN-FORMATE (tools/lesen-formate-backen.js), trägt .vd-formate am body und gibt jedem Element an einer Stelle
   die Klasse seiner Elementart im Markup (Anschluss nach Inventur v3, Bau Div).
     L1  die Region ist genau das, was der Erzeuger aus Definition und Modul bäckt
     L2  der body trägt die Wurzelklasse
     L3  jede Stelle einer Elementart trägt ihre Klasse im Markup (Knöpfe, Überschriften, Kopfleiste, Hinweisbox, Beschriftung)
   ROT-BEWEIS: eine von Hand veränderte Region weicht vom Erzeuger ab.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const { mitLeseStil } = require('../tools/lib/lese-fertigen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { LESEN_PATH } = require('./load-lesen.js');
const B = require('../tools/lesen-formate-backen.js');

const HTML = mitLeseStil(fs.readFileSync(LESEN_PATH, 'utf8'));

test('[Lesen·Formate·L1] die Region LESEN-FORMATE ist der gebackene Block VD-FORMATE', () => {
  const r = B.regionLesen(HTML);
  assert.ok(r, 'keine Region LESEN-FORMATE');
  assert.equal(r, B.regionErzeugen());
  assert.match(r, /\.vd-formate \.vd-feld \{/);
});

test('[Lesen·Formate·L1·Rot-Beweis] eine von Hand veränderte Region weicht ab', () => {
  const r = B.regionLesen(HTML);
  const kaputt = HTML.replace(r, r.replace('.vd-formate .vd-feld {', '.vd-formate .vd-feld { color: red;'));
  assert.notEqual(B.regionLesen(kaputt), B.regionErzeugen());
});

test('[Lesen·Formate·L2] Wurzelklasse am body', () => {
  assert.match(HTML, /<body class="vd-formate">/);
});

test('[Lesen·Formate·L3] jede Stelle einer Elementart trägt ihre Klasse .vd-*', () => {
  const code = HTML.split('\n').filter((z) => !/^\s*(\/\/|\/\*|\*)/.test(z)).join('\n');
  const ohne = (re, klasse) => (code.match(re) || []).filter((k) => k.indexOf(klasse) < 0);
  assert.deepEqual(ohne(/class="btn[^"]*"/g, 'vd-knopf--'), [], 'Knopf ohne Elementart');
  assert.deepEqual(ohne(/class="hinweis-box[^"]*"/g, 'vd-hinweisbox'), [], 'Hinweisbox ohne Elementart');
  assert.deepEqual(ohne(/class="feld-label[^"]*"/g, 'vd-beschriftung'), [], 'Beschriftung ohne Elementart');
  assert.deepEqual(ohne(/<header class="topbar[^"]*"/g, 'vd-kopfleiste'), [], 'Kopfleiste ohne Elementart');
  assert.deepEqual(code.match(/<h[123]>/g) || [], [], 'Überschrift ohne Elementart');
});
