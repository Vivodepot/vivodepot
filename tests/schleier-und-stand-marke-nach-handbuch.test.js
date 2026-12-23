'use strict';
/* schleier-und-stand-marke-nach-handbuch.test.js — zwei Elementarten in den Erscheinungsbild-Modulen so, wie die Gestaltungsdefinition sie
   festlegt (tools/erscheinung/definition.json, Elementarten „schleier“ und „stand-marke“).
   - schleier: Der Schleier hinter einem Dialog nimmt hell und nachts das Token --schleier-modal. Die Dummy-Schicht setzte eigene
     Werte (.32 hell, schwarz .55 nachts). Der Nachtwert (schwarz .55) steht jetzt am Token in der Nacht-Ebene des Moduls dummy;
     das Designhandbuch nennt keinen, eigene Nachtfarben gehören in die Nacht-Spalte (Entscheidung 19.12.2026).
   - stand-marke: Der Zustand einer Gruppe (.feldgruppen-karte-status) steht in der leisesten Tinte --ink3 und im normalen Gewicht. Die
     Pille aus salbei-glas setzte --ink2 und das mittlere Gewicht.
   Gelesen werden die gebauten Module salbei-glas und dummy (die Stil-Quellen liegen nicht im öffentlichen Zuschnitt).
   Rot-Beweis: Gegen die Module des Kanons v1093 schlagen beide Fälle an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
const modulStil = (id) => {
  const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
  return Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n');
};

// Rumpf jeder Regel, deren Selektorliste den Selektor genau enthält (Ende der Liste oder vor einem Komma).
function regeln(css, selektor) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|\\n|\\})[^{}]*?' + esc + '\\s*(,[^{}]*)?\\{([^}]*)\\}', 'g');
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(re)].map((m) => m[3]);
}

function pruefeSchleier(css, wo) {
  for (const sel of ['html:not(.dark-mode):not(.high-contrast) #modal-rueck', 'html.dark-mode:not(.high-contrast) #modal-rueck',
    'html:not(.dark-mode):not(.high-contrast) #modal-rueck:has([data-zwei-schritte])']) {
    // Es gilt die letzte Regel mit background (im Modul dummy liegt die Dummy-Schicht über salbei-glas).
    const werte = regeln(css, sel).map((r) => /(^|;)\s*background:\s*([^;]+)/.exec(r)).filter(Boolean).map((m) => m[2].trim());
    if (werte.length) assert.equal(werte[werte.length - 1], 'var(--schleier-modal)', wo + ': ' + sel + ' setzt einen eigenen Schleier statt --schleier-modal');
  }
}

function pruefeStandMarke(css, wo) {
  const rumpf = regeln(css, 'html:not(.high-contrast) #app .feldgruppen-karte-status').join(';');
  assert.ok(rumpf, wo + ': keine Regel für die Stand-Marke');
  assert.doesNotMatch(rumpf, /color:\s*var\(--ink2\)/, wo + ': die Stand-Marke steht in --ink2 statt --ink3');
  assert.match(rumpf, /font-weight:\s*var\(--fw-regular\)/, wo + ': die Stand-Marke setzt nicht das normale Gewicht (sie erbt sonst das der Kopfzeile)');
}

test('[Handbuch·Schleier] die Dummy-Schicht nimmt --schleier-modal, hell und nachts', () => {
  const css = modulStil('dummy');
  assert.match(css, /#modal-rueck \{ background: var\(--schleier-modal\);/, 'Modul dummy: kein Schleier aus dem Token');
  pruefeSchleier(css, 'Modul dummy');
  pruefeSchleier(modulStil('salbei-glas').split('\n').filter((z) => z.includes('#modal-rueck:has([data-zwei-schritte]) {')).join('\n'), 'Modul salbei-glas');
});

test('[Handbuch·Schleier] Token --schleier-modal: hell nach Handbuch, nachts der Nachtwert im Modul dummy', () => {
  const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json'));
  assert.equal(modul.basis['--schleier-modal'], 'rgba(28,42,30,0.45)');
  assert.equal(modul.dunkel['--schleier-modal'], 'rgba(0,0,0,.55)');
});

test('[Handbuch·Stand-Marke] leiseste Tinte, normales Gewicht in salbei-glas und dummy', () => {
  for (const id of ['salbei-glas', 'dummy']) pruefeStandMarke(modulStil(id), 'Modul ' + id);
});
