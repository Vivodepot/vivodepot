'use strict';
/* schrift-farbe-handbuch.test.js — Schrift und Farbe nach dem Designhandbuch (19.12.2026): nur Stufen der Größenleiter, keine
   Schrift unter 14 px (§3), Schrift nur in Palette-Tokens (§2).
   Drei Stellen trugen die Größe des Browsers, weil keine Regel eine Rolle setzte: die Abschnittsüberschrift im Hilfe-Blatt
   (h2, 1,5em: 22,5 px am Handy, 21 px am Rechner), der Titel eines Dialogs (h3#modal-titel, 1,17em: 17,55 und 16,38 px) und
   der Zweitknopf ohne .btn (button#einst-modul-einlassen, 13,33 px). Die Schrift im Hilfe-Blatt stand hell auf den
   Dokument-Werten #111 und #333 statt auf der Tinte.
   Geprüft wird das gebaute Erscheinungsbild-Modul (Stilsatz dummy), dazu im Kern, dass die drei Stellen so gebaut werden, wie die
   Regeln sie treffen. Rot-Beweis: ohne den Block schlägt jede Prüfung an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
const MODUL = JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json'));
const STIL = MODUL.stil && MODUL.stil.dummy;

function regeln(css, selektor) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|[\\s},])' + esc + '\\s*\\{([^}]*)\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[2]);
}
const hat = (css, selektor, muster) => regeln(css, selektor).some((r) => muster.test(r));

const HELL = 'html:not(.dark-mode):not(.high-contrast) ';
function luecken(css) {
  const fehlt = [];
  if (!hat(css, ':where(.hilfe-blatt h2)', /font-size:\s*var\(--fs-role-abschnitt\)/)) fehlt.push('Hilfe h2 ohne Rolle abschnitt');
  if (!hat(css, ':where(.modal h3)', /font-size:\s*var\(--fs-role-abschnitt\)/)) fehlt.push('Dialog-Titel ohne Rolle abschnitt');
  if (!hat(css, ':where(button.btn-sek)', /font-size:\s*var\(--fs-role-knopf\)/)) fehlt.push('Zweitknopf ohne Rolle knopf');
  if (!hat(css, HELL + '.hilfe-blatt', /color:\s*var\(--ink\)/)) fehlt.push('Hilfe-Blatt nicht in Tinte');
  if (!hat(css, HELL + '.hilfe-einleitung', /color:\s*var\(--ink2\)/)) fehlt.push('Hilfe-Einleitung nicht in leiser Tinte');
  return fehlt;
}

test('[Handbuch §2/§3] das gebaute Modul setzt Rollen und Palette-Tokens für Hilfe, Dialog-Titel und Zweitknopf', () => {
  assert.equal(typeof STIL, 'string', 'das Modul trägt keinen Stilsatz dummy');
  assert.deepEqual(luecken(STIL), []);
});

test('[Handbuch §3] die Rollen abschnitt und knopf stehen in der Leiter und nicht unter 14 px', () => {
  const px = (rem) => parseFloat(rem) * 16;
  // Das Modul trägt die Leiter ohne Kommentare: die Rollen stehen in :root, am Rechner und unter 767 px.
  const werte = [...STIL.matchAll(/--fs-role-(abschnitt|knopf):\s*([\d.]+)rem/g)];
  assert.ok(werte.length >= 4, 'die Leiter setzt abschnitt und knopf nicht für Rechner und Handy');
  for (const w of werte) assert.ok(px(w[2]) >= 14, '--fs-role-' + w[1] + ' liegt unter 14 px');
});

test('[Handbuch §2/§3] der Kern baut die drei Stellen so, wie die Regeln sie treffen', () => {
  const kern = lies('vivodepot.html');
  assert.match(kern, /'<div class="hilfe-blatt">' \+ inhalt/, 'das Hilfe-Blatt heißt nicht mehr .hilfe-blatt');
  assert.match(kern, /'<section><h2>' \+ escapeHTML\(STRINGS\.einstAbschnittSchnellstart\)/, 'der Schnellstart in der Hilfe steht nicht mehr als h2');
  assert.match(kern, /'<h3 id="modal-titel">'/, 'der Dialog-Titel ist nicht mehr h3#modal-titel');
  assert.match(kern, /class="[^"]*\bbtn-sek\b[^"]*" id="einst-modul-einlassen"/, 'der Zweitknopf „Modul einlassen“ trägt nicht mehr .btn-sek');
});

test('[Handbuch·Rot-Beweis] ohne den Block schlägt die Prüfung an', () => {
  // Das Modul trägt keine Kommentare: der Block wird an seinen fünf Regeln herausgenommen.
  const a = STIL.indexOf(':where(.hilfe-blatt h2)');
  const e = STIL.indexOf(HELL + '.hilfe-einleitung');
  assert.ok(a >= 0 && e > a, 'Vorbedingung: der Block steht im Modul');
  assert.equal(luecken(STIL.slice(0, a) + STIL.slice(STIL.indexOf('}', e) + 1)).length, 5);
});
