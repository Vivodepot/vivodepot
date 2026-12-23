'use strict';
/* knopfbreite-handbuch.test.js — Knöpfe der Knopfleiste eines Dialogs nach dem Designhandbuch (Elementart knopf-haupt: Innenabstand
   und Mindesthöhe, keine Breite). Im Dialog „Notfalldaten exportieren“ (fünf Wege: Nebenweg, Abbrechen, Als QR zeigen, Als PDF,
   Herunterladen) schrumpften die Knöpfe bei 1440 px in der Flex-Zeile bis auf die Mindestbreite: „Abbrechen“ und „Herunterladen“
   ragten aus dem Knopf, „Als QR zeigen“ und „Als PDF“ brachen um. Der Dialog ist auch am Rechner schmal, darum bricht die Leiste
   auf jeder Breite um, nicht nur unter 460 px.
   Geprüft wird der Stilsatz „dummy“ im gebauten Erscheinungsbild-Modul (.stil.dummy) und der Dialog im Kern.
   Rot-Beweis: ohne die Regeln schlägt die Prüfung an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const modul = JSON.parse(fs.readFileSync(path.join(wurzel, 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'), 'utf8'));
const stil = String((modul.stil || {}).dummy || '');

function regeln(css, selektor) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|[\\s},])' + esc + '\\s*\\{([^}]*)\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[2]);
}

function pruefe(css) {
  assert.ok(regeln(css, '.modal-aktionen').some((r) => /flex-wrap:\s*wrap/.test(r)),
    'die Knopfleiste eines Dialogs bricht nicht auf jeder Breite um');
  const knopf = regeln(css, '.modal-aktionen > .btn');
  assert.ok(knopf.some((r) => /flex:\s*0 0 auto/.test(r)), 'ein Knopf der Leiste schrumpft unter seine Beschriftung');
  assert.ok(knopf.some((r) => /width:\s*auto/.test(r)), 'ein Knopf der Leiste hat eine feste Breite');
  assert.ok(knopf.some((r) => /min-width:\s*var\(--ziel\)/.test(r)), 'die Mindestbreite kommt nicht aus dem Token --ziel');
  assert.ok(knopf.some((r) => /white-space:\s*nowrap/.test(r)), 'die Beschriftung eines Knopfs bricht um');
  assert.ok(knopf.some((r) => /max-width:\s*100%/.test(r)), 'ein Knopf der Leiste darf über die Breite des Dialogs hinausragen');
  for (const r of knopf) assert.doesNotMatch(r, /(^|[;\s])(max-width|width):\s*(?!100%)\d/, 'eine feste Breite oder Höchstbreite in Zahlen');
  assert.match(css, /@media \(max-width: 767px\) \{\s*\.modal-aktionen > \.btn \{\s*white-space: normal;\s*\}\s*\}/,
    'am Handy (375 px) bricht ein Knopf, der die volle Breite erreicht, in sich um, statt überzustehen');
}

test('[Knopfbreite·Handbuch] der Stilsatz dummy im Modul: Knöpfe wachsen mit dem Text, Mindestbreite aus Token, kein Umbruch', () => {
  assert.ok(stil.length > 0, 'Vorbedingung: das Modul trägt den Stilsatz dummy');
  pruefe(stil);
  assert.doesNotMatch(stil.slice(stil.indexOf('Knopfbreite nach dem Designhandbuch')), /^\.modal-aktionen[^{]*\{[^}]*!important/m,
    'die Regel braucht kein !important');
});

test('[Knopfbreite·Handbuch] der Exportdialog der Notfalldaten setzt seine Wege als .btn in die Knopfleiste', () => {
  const kern = fs.readFileSync(path.join(wurzel, 'vivodepot.html'), 'utf8');
  assert.match(kern, /_ausgabeWegWaehlen\(STRINGS\.notfallAusgabeTitel,/, 'Vorbedingung: der Dialog geht über _ausgabeWegWaehlen');
  const a = kern.indexOf("'<div class=\"modal-aktionen\">' +");
  assert.ok(a > 0, 'Vorbedingung: die Knopfleiste in ui.modal');
  const leiste = kern.slice(a, kern.indexOf("'</div>';", a));
  for (const id of ['m-abbr', 'm-dritt', 'm-zweit', 'm-ok']) {
    assert.match(leiste, new RegExp('<button class="btn[^"]*" id="' + id + '"'), id + ' steht nicht als direkter .btn in der Leiste');
  }
});

test('[Knopfbreite·Handbuch·Rot-Beweis] ohne die Regeln schlägt die Prüfung an', () => {
  const ohne = stil.replace(/\.modal-aktionen \{ flex-wrap: wrap; \}/, '').replace(/\.modal-aktionen > \.btn \{[^}]*\}/, '');
  assert.throws(() => pruefe(ohne));
  const fest = stil.replace(/(\.modal-aktionen > \.btn \{[^}]*)width: auto;/, '$1width: 58px;');
  assert.throws(() => pruefe(fest));
});
