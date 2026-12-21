'use strict';
/* Die aktive Zeile in Navigation und Abschnittsliste nach dem Designhandbuch (U2-ADR-525, Nachtrag 19.12.2026), am gebauten
   Erscheinungsbild-Modul: in jedem Profil zeichnet die Regel `.nav-rubrik[aria-current="true"], .vd-abschnitt-zeile[aria-current="true"]`
   Fläche --white, Schrift --ink und den Ring --schatten-ring, eine eigene Regel nur für die Rubrik gibt es daneben nicht, der Ring ist im Modul deklariert, und --schatten-linie-aktiv kommt im Modul nicht mehr vor. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ORDNER = path.join(__dirname, '..', 'tools', 'erscheinung');
const PROFILE = ['heute', 'salbei-glas', 'dummy'];
const ALT = '--schatten-linie-aktiv';
const SELEKTOR = '.nav-rubrik[aria-current="true"], .vd-abschnitt-zeile[aria-current="true"] {';

function stilDesModuls(modul) { return Object.values(modul.stil || {}).join('\n'); }

function modulPruefen(stil) {
  const f = [];
  const a = stil.indexOf(SELEKTOR);
  if (a < 0) f.push('Regel der aktiven Zeile fehlt');
  else {
    const regel = stil.slice(a + SELEKTOR.length, stil.indexOf('}', a));
    if (!/box-shadow: var\(--schatten-ring\);/.test(regel)) f.push('aktive Zeile ohne --schatten-ring');
    if (!/background: var\(--white\);/.test(regel)) f.push('aktive Zeile ohne Fläche --white');
    if (!/color: var\(--ink\);/.test(regel)) f.push('aktive Zeile ohne Schrift --ink');
  }
  if (/(^|\n)\s*\.nav-rubrik\[aria-current="true"\] \{/.test(stil)) f.push('eigene Regel nur für die gewählte Rubrik steht noch daneben');
  if (!/--schatten-ring: [^;]+;/.test(stil)) f.push('--schatten-ring ist nicht deklariert');
  if (stil.includes(ALT)) f.push(ALT + ' steht noch im Modul');
  return f;
}

for (const id of PROFILE) {
  test(`[Aktive Zeile·Modul ${id}] die aktive Zeile trägt Fläche, Schrift und --schatten-ring, keine Innenlinie links`, () => {
    const modul = JSON.parse(fs.readFileSync(path.join(ORDNER, `erscheinungsbild-${id}-modul.json`), 'utf8'));
    assert.equal(modul.id, id);
    assert.deepEqual(modulPruefen(stilDesModuls(modul)), []);
  });
}

test('[Aktive Zeile·Modul·Rot-Beweis] die alte Regel mit Innenlinie und ihr Token fielen auf', () => {
  const modul = JSON.parse(fs.readFileSync(path.join(ORDNER, 'erscheinungsbild-dummy-modul.json'), 'utf8'));
  const stil = stilDesModuls(modul).replace(SELEKTOR + ' background: var(--white); color: var(--ink); box-shadow: var(--schatten-ring);', SELEKTOR + ' box-shadow: var(' + ALT + ');')
    + `\n:root { ${ALT}: inset 2px 0 0 var(--salbei-dunkel); }`;
  assert.ok(modulPruefen(stil).length >= 2, 'alte Regel und alter Name fallen auf');
  const ohne = stilDesModuls(modul).replace(SELEKTOR + ' background: var(--white); color: var(--ink);', SELEKTOR)
    + '\n  .nav-rubrik[aria-current="true"] { background: var(--white); color: var(--ink); }';
  assert.equal(modulPruefen(ohne).length, 3, 'fehlende Fläche und Schrift und die doppelte Hand-Regel fallen auf');
});
