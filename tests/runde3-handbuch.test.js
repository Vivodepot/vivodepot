'use strict';
/* runde3-handbuch.test.js — Runde 3 der Prüfung gegen das Designhandbuch (19.12.2026).
   1. Hoher Kontrast: Das Hilfe-Blatt und seine Einleitung tragen die Tinte des Hochkontrast-Profils (--ink, #000),
      nicht die Papierschrift des Dokuments (--dok-schrift #111, --dok-schrift-zart #333).
   2. „Keine Sicherungskopie“ auf der Erledigen-Seite: etwas fehlt, also die Fehlerfläche der Palette (--fehler-flaeche),
      kein freier Farbwert.
   3. Eingabefelder halten die Feldhöhe der Palette (--feld-hoehe); Kästchen und Optionsknöpfe behalten ihre eigene Größe.
   Der Stil wird nur über das Erscheinungsbild-Modul gelesen (stil.dummy bzw. stil.grundlage), nicht über die Quelldatei. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MODUL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'), 'utf8'));
const KERN = require('../tools/lib/grundstil.js').mitGrundstil(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'));   // samt Schutz-Stil

/* Alle Regeln, deren Selektorliste den gesuchten Selektor enthält; Kommentare entfernt, @media-Hüllen aufgelöst. */
function regelnFuer(css, selektor) {
  const ohneKommentare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const treffer = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(ohneKommentare))) {
    const liste = m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    if (liste.includes(selektor)) treffer.push(m[2]);
  }
  return treffer;
}

function pruefeHochkontrast(stilDummy) {
  assert.equal(MODUL.hochkontrast['--ink'].toLowerCase(), '#000000', 'Vorbedingung: die Hochkontrast-Tinte ist Schwarz');
  for (const sel of ['html.high-contrast .hilfe-blatt', 'html.high-contrast .hilfe-einleitung']) {
    const regeln = regelnFuer(stilDummy, sel);
    assert.ok(regeln.some((r) => /(^|;)\s*color:\s*var\(--ink\)\s*(;|$)/.test(r.trim())),
      sel + ' setzt color: var(--ink) im Stil des Moduls');
    assert.ok(!regeln.some((r) => /!important/.test(r)), sel + ' ohne !important');
  }
}

test('Hoher Kontrast: Hilfe-Blatt und Einleitung tragen die Hochkontrast-Tinte', () => {
  pruefeHochkontrast(MODUL.stil.dummy);
});

test('[Rot-Beleg] Hoher Kontrast: eine Papierschrift statt der Tinte wird gefunden', () => {
  const kaputt = MODUL.stil.dummy.split('color: var(--ink)').join('color: var(--dok-schrift)');
  assert.notEqual(kaputt, MODUL.stil.dummy, 'Vorbedingung: der Stil enthält die Tinte');
  assert.throws(() => pruefeHochkontrast(kaputt), /color: var\(--ink\)/);
});

test('Hilfe-Blatt ohne hohen Kontrast bleibt bei der Papierschrift', () => {
  const regeln = regelnFuer(MODUL.stil.grundlage, '.hilfe-blatt');
  assert.ok(regeln.some((r) => /color:\s*var\(--dok-schrift\)/.test(r)), '.hilfe-blatt trägt weiter --dok-schrift');
});

test('Keine Sicherungskopie: Fläche ist die Fehlerfläche der Palette', () => {
  assert.equal(MODUL.basis['--fehler-flaeche'].toLowerCase(), '#fdecea', 'Fehlerfläche hell nach Handbuch');
  assert.equal(MODUL.dunkel['--fehler-flaeche'].toLowerCase(), '#3a1d1a', 'Fehlerfläche nachts nach Handbuch');
  const regel = KERN.match(/\.erledigen-whc\[data-erledigen-sicherung\]\s*\{([^}]*)\}/);
  assert.ok(regel, 'Vorbedingung: die Regel für „Keine Sicherungskopie“ steht');
  assert.match(regel[1], /background:\s*var\(--fehler-flaeche\)/, 'Fläche über das Token, kein freier Wert');
  assert.doesNotMatch(regel[1], /#[0-9a-f]{3,8}\b/i, 'kein freier Farbwert');
});

test('Eingabefelder: Mindesthöhe über --feld-hoehe, mindestens die Knopfhöhe am Rechner', () => {
  const px = (v) => parseFloat(v);
  assert.ok(px(MODUL.basis['--feld-hoehe']) >= 34, '--feld-hoehe am Rechner mindestens 34 px');
  for (const sel of ['.feld-zeile input', 'input.feld-input', '.feld-zeile select']) {
    const regeln = regelnFuer(MODUL.stil.grundlage, sel);
    assert.ok(regeln.some((r) => /min-height:\s*var\(--feld-hoehe\)/.test(r)), sel + ' trägt min-height: var(--feld-hoehe)');
  }
});
