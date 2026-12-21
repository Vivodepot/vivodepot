'use strict';
/* Die aktive Zeile in Navigation und Abschnittsliste nach dem Designhandbuch (U2-ADR-525, Nachtrag 19.12.2026): die Elementart
   abschnitt-zeile-aktiv trägt Fläche --white, Schrift --ink und den Ring --schatten-ring wie der aktive Eintrag der Seitenleiste; der eigene Schatten
   --schatten-linie-aktiv (Innenlinie links) steht nicht mehr in der Definition und nicht im gebackenen Block VD-FORMATE.
   Gelesen wird die Definition über den Erzeuger (definitionLaden) und der Block, den er backt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const GD = require('../tools/gestaltung-definition.js');

const ALT = '--schatten-linie-aktiv';

function definitionPruefen(def) {
  const f = [];
  const art = ((def.vorlagen || {}).elemente || []).find((e) => e.art === 'abschnitt-zeile-aktiv');
  if (!art) f.push('Elementart abschnitt-zeile-aktiv fehlt');
  else {
    const soll = { background: 'var(--white)', color: 'var(--ink)', 'box-shadow': 'var(--schatten-ring)' };
    for (const [k, v] of Object.entries(soll)) if ((art.regeln || {})[k] !== v) f.push('abschnitt-zeile-aktiv: ' + k + ' ist ' + (art.regeln || {})[k]);
  }
  const ring = Object.values(def.grundwerte || {}).flatMap((g) => (Array.isArray(g) ? g : [])).find((e) => e && e.token === '--schatten-ring');
  if (!ring) f.push('--schatten-ring fehlt in Schicht 1');
  if (JSON.stringify(def).includes(ALT)) f.push(ALT + ' steht noch in der Definition');
  return f;
}

function formatePruefen(css) {
  const f = [];
  const m = /\.vd-abschnitt-zeile\[aria-current="true"\] \{([^}]*)\}/.exec(css);
  if (!m) f.push('Regel .vd-abschnitt-zeile[aria-current] fehlt in VD-FORMATE');
  else {
    if (!/box-shadow: var\(--schatten-ring\);/.test(m[1])) f.push('VD-FORMATE: aktive Zeile ohne --schatten-ring');
    if (!/background: var\(--white\);/.test(m[1])) f.push('VD-FORMATE: aktive Zeile ohne Fläche --white');
    if (!/color: var\(--ink\);/.test(m[1])) f.push('VD-FORMATE: aktive Zeile ohne Schrift --ink');
  }
  if (css.includes(ALT)) f.push(ALT + ' steht noch in VD-FORMATE');
  return f;
}

test('[Aktive Zeile·Definition] abschnitt-zeile-aktiv trägt Fläche, Schrift und --schatten-ring, --schatten-linie-aktiv ist gestrichen', () => {
  const def = GD.definitionLaden();
  assert.deepEqual(GD.definitionPruefen(def), []);
  assert.deepEqual(definitionPruefen(def), []);
});

test('[Aktive Zeile·VD-FORMATE] der gebackene Block zeichnet die aktive Zeile weiß mit dem Ring', () => {
  assert.deepEqual(formatePruefen(fs.readFileSync(GD.FORMATE, 'utf8')), []);
});

test('[Aktive Zeile·Rot-Beweis] die Innenlinie links in Definition oder Block fiele auf', () => {
  const def = JSON.parse(JSON.stringify(GD.definitionLaden()));
  const art = def.vorlagen.elemente.find((e) => e.art === 'abschnitt-zeile-aktiv');
  art.regeln['box-shadow'] = 'var(' + ALT + ')';
  assert.ok(definitionPruefen(def).length >= 2, 'alte Regel und alter Name fallen auf');
  const css = fs.readFileSync(GD.FORMATE, 'utf8').replace(/(\.vd-abschnitt-zeile\[aria-current="true"\] \{[^}]*)var\(--schatten-ring\)/, '$1var(' + ALT + ')');
  assert.ok(formatePruefen(css).length >= 2, 'VD-FORMATE mit Innenlinie fällt auf');
  const ohne = JSON.parse(JSON.stringify(GD.definitionLaden()));
  const a2 = ohne.vorlagen.elemente.find((e) => e.art === 'abschnitt-zeile-aktiv');
  delete a2.regeln.background; delete a2.regeln.color;
  assert.equal(definitionPruefen(ohne).length, 2, 'fehlende Fläche und Schrift fallen in der Definition auf');
  const css2 = fs.readFileSync(GD.FORMATE, 'utf8').replace(/(\.vd-abschnitt-zeile\[aria-current="true"\] \{) background: var\(--white\); color: var\(--ink\);/, '$1');
  assert.equal(formatePruefen(css2).length, 2, 'fehlende Fläche und Schrift fallen in VD-FORMATE auf');
});
