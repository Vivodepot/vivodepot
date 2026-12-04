'use strict';
/* Zeichen ohne Token (29.11.2026): die Zeichen der Gestaltungsdefinition (Herkunftszeichen, Paket-Zeichen) sind eine Farbfläche unter
   einer Maske. Das Token liefert erst das Erscheinungsbild; im Gerüst und im Rückfall fehlt es. Stünde die Farbfläche als
   background-color da, bliebe ohne Token ein gefülltes Quadrat. Darum hängt die Farbfläche am Token: background-image nennt Farbe und
   Token in EINER Deklaration; fehlt das Token, ist die Deklaration ungültig und die Fläche leer (CSS Custom Properties, „invalid at
   computed-value time“). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const ZEICHEN = [['.herkunft-zeichen', '--zeichen-herkunft-eingelesen'], ['.zeichen-vorlage', '--zeichen-herkunft-vorlage']];

function schutzStil(src) {
  const a = src.indexOf('<style id="schutz-stil">');
  return src.slice(a, src.indexOf('</style>', a));
}
function regel(stil, klasse) {
  const i = stil.indexOf('\n' + klasse + ' {');
  assert.ok(i >= 0, 'Regel ' + klasse + ' im geschützten Stil');
  return stil.slice(i, stil.indexOf('}', i) + 1);
}
/* Füllt die Regel ohne Token ein Quadrat? → Liste der Gründe, leer = nein. */
function fuelltOhneToken(r, token) {
  const gruende = [];
  const deklarationen = r.slice(r.indexOf('{') + 1, r.lastIndexOf('}')).split(';').map((d) => d.trim()).filter(Boolean);
  for (const d of deklarationen) {
    const [name, ...rest] = d.split(':');
    const wert = rest.join(':');
    const farbe = /currentColor|#[0-9a-f]{3,8}\b|rgb|hsl|oklch|black|white/i.test(wert) && !/^\s*transparent\b/.test(wert);
    if (!farbe) continue;
    if (/^(background|background-color|background-image)$/.test(name.trim()) && !wert.includes('var(' + token + ')')) gruende.push(d);
  }
  if (!deklarationen.some((d) => /^background-image\s*:/.test(d) && d.includes('var(' + token + ')') && d.includes('currentColor'))) {
    gruende.push('keine Farbfläche, die am Token hängt');
  }
  return gruende;
}

test('[Zeichen·ohne Token] die Farbfläche beider Zeichen hängt am Token, ohne Token bleibt kein gefülltes Quadrat', () => {
  const stil = schutzStil(ladeKern().src);
  for (const [klasse, token] of ZEICHEN) {
    const r = regel(stil, klasse);
    assert.deepEqual(fuelltOhneToken(r, token), [], klasse + ': ' + r);
    assert.match(r, /mask: var\(/, klasse + ' bleibt eine Maske');
  }
});

test('[Zeichen·ohne Token·Rot-Beweis] die frühere Form mit background-color: currentColor fiele auf', () => {
  const stil = schutzStil(ladeKern().src);
  for (const [klasse, token] of ZEICHEN) {
    const r = regel(stil, klasse);
    const alt = r.replace(/background-color: transparent !important;\s*background-image: [^;]+;/, 'background-color: currentColor !important;');
    assert.notEqual(alt, r);
    assert.ok(fuelltOhneToken(alt, token).length > 0, klasse + ': die alte Form wäre grün geblieben');
    const fremd = r.replace('var(' + token + ') !important;\n', 'var(--anderes-token) !important;\n').replace(', var(' + token + ') !important', ', var(--anderes-token) !important');
    assert.ok(fuelltOhneToken(fremd, token).length > 0, klasse + ': eine Fläche an einem fremden Token fiele auf');
  }
});
