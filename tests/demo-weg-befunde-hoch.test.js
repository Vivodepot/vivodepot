'use strict';
/* Demo-Weg, Review-Befunde HOCH (12.11.2026): S1, S3 (D3 ist ein eigener Wagen). Statische Proben auf die handgeschriebenen Quellen.
   ROT-BEWEIS (von Hand nachgerechnet, nichts gelaufen): vor dem Fix steht
   sd-rechtsform in <details class="fs-mehr"> ohne aria-required (S1) und sagt der Satz nichts vom Ziehen, die Palette steht
   unter der Vorschau mit 190 px Liste (S3). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const W = path.join(__dirname, '..');
const lies = (rel) => fs.readFileSync(path.join(W, rel), 'utf8');
const { studioLesefassung } = require('./studio-lesefassung.js');   // Wortlaut-Proben lesen die Texte aus dem Studio-Textsatz an ihrer Stelle
const STUDIO = lies('vivodepot-studio.html');
const MIT_ZEILEN = studioLesefassung(STUDIO);   // die Zeilen der Rechtsangaben setzt der Bau aus dem Registermodul ein
const tag = (html, id) => { const m = html.match(new RegExp('<input [^>]*id="' + id + '"[^>]*>')); assert.ok(m, 'kein Feld ' + id); return m[0]; };

test('[DEMO-S1] die Rechtsform steht im Einreichen-Dialog dort, wo sie verlangt wird: sichtbar, als erforderlich gekennzeichnet', () => {
  const dlg = MIT_ZEILEN.slice(MIT_ZEILEN.indexOf('id="sd-name"'), MIT_ZEILEN.indexOf('class="fs-mehr"'));
  assert.ok(dlg.includes('id="sd-rechtsform"'), 'sd-rechtsform liegt noch unter „Weitere Angaben (freiwillig)“');
  assert.match(tag(MIT_ZEILEN, 'sd-rechtsform'), /aria-required="true"/);
  assert.match(MIT_ZEILEN, /<label for="sd-rechtsform" class="muss"/, 'Beschriftung ohne Stern');
  assert.doesNotMatch(MIT_ZEILEN, /Rechtsform \(freiwillig\)/);
});

/* Seit S-1 trägt das Gitter genau die id für die Telefon-Reiter (aria-controls); ein anderes Attribut ist nicht vorgesehen. */
const ERSTE_SPALTE = /<div class="bau-gitter"(?: id="bau-gitter")?>\s*<aside class="palette" id="palette"/;
test('[DEMO-S3 · Rot-Beweis] ein anderes Attribut am Gitter oder ein Element vor der Bausteinliste fällt auf', () => {
  assert.doesNotMatch(STUDIO.replace('<div class="bau-gitter" id="bau-gitter">', '<div class="bau-gitter" style="display:block">'), ERSTE_SPALTE);
  assert.doesNotMatch(STUDIO.replace('<div class="bau-gitter" id="bau-gitter">', '<div class="bau-gitter" id="bau-gitter"><p>x</p>'), ERSTE_SPALTE);
});
test('[DEMO-S3] Arbeitsfläche: die Bausteinliste steht als erste Spalte neben der Vorlage, ihre Liste ist nicht auf unter 190 px begrenzt, der Satz nennt das Ziehen (DE und EN)', () => {
  assert.match(STUDIO, ERSTE_SPALTE, 'die Bausteinliste steht nicht als erste Spalte der Arbeitsfläche');
  const gelesen = studioLesefassung(STUDIO);   // mit der Gestaltung aus dem Studio-Modul
  assert.match(gelesen, /\.bau-gitter \{ display: grid; grid-template-columns: 290px minmax\(0, 1fr\) 320px;/);
  const h = gelesen.match(/#pal-liste \{[^}]*max-height: (\d+)px/);
  assert.ok(!h || Number(h[1]) >= 190, 'Bausteinliste zu niedrig: nur wenige Bausteine sichtbar');
  assert.match(gelesen, /data-en="Add with \+ or drag into the template\.">Mit \+ hinzufügen oder in die Vorlage ziehen\./);   // seit S-3: Vorlage statt Vorschau
});
