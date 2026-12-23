'use strict';
// Designhandbuch 14.12.2026 §5/§6: Kachel und Gruppe wie Karten 8 px (--radius-6), Fenster und Blatt wie Dialoge 12 px (--radius-8),
// Karten ohne Schatten. Vier Rollen-Token, die keine Regel liest, sind gestrichen. Gelesen über das gebaute Ab-Werk-Modul.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const modul = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'), 'utf8'));

const SOLL = Object.freeze({
  '--radius-kachel': '8px',
  '--radius-gruppe': '8px',
  '--radius-fenster': '12px',
  '--radius-blatt': '12px',
  '--schatten-gruppe': 'none',
});
const GESTRICHEN = Object.freeze(['--fs-einleitung', '--fs-wort-nummer', '--schatten-kachel', '--schatten-kachel-hover']);

function stilText(m) {
  return Object.values(m.stil || {}).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
}

// Jede Deklaration des Namens im Stil, auch in Medienabfragen: keine darf vom Handbuch abweichen.
function deklarationen(text, name) {
  const re = new RegExp('(?:^|[\\s;{])' + name.replace(/-/g, '\\-') + '\\s*:\\s*([^;}]+)', 'g');
  return [...text.matchAll(re)].map((x) => x[1].trim());
}

function grundwert(m, name) {
  return (m.basis || {})[name];
}

// Ein Verweis auf eine Stufe (var(--radius-6)) zählt mit dem Wert der Stufe.
function wertVon(m, text, w) {
  const v = /^var\((--[\w-]+)\)$/.exec(w);
  return v ? (grundwert(m, v[1]) || deklarationen(text, v[1])[0]) : w;
}

test('[Handbuch·Radien·Schatten] das Ab-Werk-Profil dummy setzt jeden Wert wie das Handbuch', () => {
  const text = stilText(modul);
  for (const [name, soll] of Object.entries(SOLL)) {
    const werte = deklarationen(text, name);
    assert.ok(werte.length > 0, 'Vorbedingung: das Modul setzt ' + name);
    for (const w of werte) assert.equal(wertVon(modul, text, w), soll, name);
  }
});

test('[Handbuch·Radien·Schatten] die Soll-Werte sind die Stufen des Handbuchs (--radius-6, --radius-8)', () => {
  const text = stilText(modul);
  const stufe = (n) => grundwert(modul, n) || deklarationen(text, n)[0];
  assert.equal(stufe('--radius-6'), SOLL['--radius-kachel']);
  assert.equal(stufe('--radius-6'), SOLL['--radius-gruppe']);
  assert.equal(stufe('--radius-8'), SOLL['--radius-fenster']);
  assert.equal(stufe('--radius-8'), SOLL['--radius-blatt']);
});

test('[Handbuch·Gestrichen] die vier ungelesenen Rollen-Token stehen weder als Wert noch als Verweis im Modul', () => {
  const text = stilText(modul);
  for (const name of GESTRICHEN) {
    assert.deepEqual(deklarationen(text, name), [], name + ' ist deklariert');
    assert.ok(!new RegExp('var\\(\\s*' + name.replace(/-/g, '\\-') + '\\s*[,)]').test(text), name + ' wird gelesen');
    assert.equal(grundwert(modul, name), undefined, name + ' steht in der Basis');
  }
});

test('[Handbuch·Radien·Schatten·Rot-Beweis] der alte Stand fällt', () => {
  const alt = { stil: { a: ':root { --radius-gruppe: 20px; --schatten-gruppe: 0 1px 2px rgba(0,0,0,.06); --radius-kachel: 12px; }'
    + ' @media (max-width: 767px) { :root { --radius-gruppe: 16px; } }'
    + ' :root { --schatten-kachel: 0 1px 2px rgba(0,0,0,.06); }' } };
  const t = stilText(alt);
  assert.notDeepEqual(deklarationen(t, '--radius-gruppe'), ['8px']);
  assert.notDeepEqual(deklarationen(t, '--radius-kachel'), ['8px']);
  assert.notDeepEqual(deklarationen(t, '--schatten-gruppe'), ['none']);
  assert.notDeepEqual(deklarationen(t, '--schatten-kachel'), []);
  // Die Suche trennt Namen sauber: --schatten-kachel trifft nicht --schatten-kachel-hover.
  assert.deepEqual(deklarationen(':root { --schatten-kachel-hover: none; }', '--schatten-kachel'), []);
});
