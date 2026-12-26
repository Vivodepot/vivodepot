'use strict';
// Designhandbuch 14.12.2026 §5: Knöpfe 7 px (--radius-5). Gelesen über das gebaute Ab-Werk-Modul, nie über den Pfad der Quelle.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const modul = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'), 'utf8'));

function knopfRadius(m) {
  const text = JSON.stringify(m);
  const treffer = [...text.matchAll(/--radius-knopf\\?"?:\s*\\?"?([^;"\\]+)/g)].map((x) => x[1].trim());
  return treffer;
}

test('[Radius·Knopf] das Ab-Werk-Profil dummy setzt den Knopf-Radius auf 7 px (Stufe --radius-5)', () => {
  const r = knopfRadius(modul);
  assert.ok(r.length > 0, 'Vorbedingung: das Modul setzt --radius-knopf');
  for (const w of r) assert.equal(w, '7px');
});

test('[Radius·Knopf·Rot-Beweis] ein fester Wert 8px fällt', () => {
  assert.notDeepEqual(knopfRadius({ x: '--radius-knopf: 8px;' }), ['7px']);
});

test('[Radius·Karte] das Ab-Werk-Profil dummy setzt den Karten-Radius auf 8 px (Handbuch §5, Stufe --radius-6)', () => {
  const r = [...JSON.stringify(modul).matchAll(/--radius-karte\\?"?:\s*\\?"?([^;"\\]+)/g)].map((x) => x[1].trim());
  assert.ok(r.length > 0, 'Vorbedingung: das Modul setzt --radius-karte');
  for (const w of r) assert.equal(w, '8px');
});

/* Kleine Knöpfe („Bearbeiten“, „Entfernen“) sind Knöpfe: dieselbe Rundung wie jeder Knopf (Handbuch §5). Eine Auswahl im Dialog ist ein Feld:
   derselbe Abstand nach unten wie eine Eingabe. */
const grundlage = modul.stil.grundlage;
const wertIn = (css, selektor, eigenschaft) => {
  const werte = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((r) => r[1].trim() === selektor)
    .map((r) => new RegExp('(?:^|[;\\s])' + eigenschaft + '\\s*:\\s*([^;]+)').exec(r[2])).filter(Boolean).map((r) => r[1].trim());
  return werte[werte.length - 1];
};
test('[Radius·Knopf·klein] .btn-mini trägt den Knopf-Radius', () => {
  assert.equal(wertIn(grundlage, '.btn-mini', 'border-radius'), 'var(--radius-knopf)');
});
test('[Abstand·Auswahl] im Dialog steht unter einer Auswahl derselbe Abstand wie unter einer Eingabe', () => {
  const eingabe = wertIn(grundlage, '.modal input', 'margin-bottom');
  assert.ok(eingabe, 'Vorbedingung: die Eingabe im Dialog setzt ihren Abstand');
  assert.equal(wertIn(grundlage, '.modal select', 'margin-bottom'), eingabe);
});
