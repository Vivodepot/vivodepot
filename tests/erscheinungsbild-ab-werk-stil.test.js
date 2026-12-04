'use strict';
/* erscheinungsbild-ab-werk-stil.test.js — ab Werk trägt jedes Produkt ein gestaltetes Erscheinungsbild (02.12.2026).
   Anlass: Am Zugkopf 03ad5f5d1 fehlte den Modulen erscheinungsbild-dummy und erscheinungsbild-salbei-glas der Abschnitt stil.
   Sie waren beim Zusammenführen ohne --stil-reihenfolge neu gebaut worden, und jedes Produkt erschien ab Werk ungestaltet.
   Die Probe liest jedes Profil mit eigener Stil-Reihenfolge; ab Werk nennen die Rezepte das Profil Dummy (Feld erscheinungsbildModul). Jedes verlangt einen nicht-leeren Abschnitt stil, und jeder Teil der Stil-Reihenfolge muss als nicht-leerer
   Text darin stehen. Rot-Beweis: dasselbe Modul ohne stil oder mit einem leeren Teil fällt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PROFIL_DUMMY, PROFIL_SALBEI_GLAS } = require('../tools/erscheinungsbild-modul.js');


function stilMaengel(modul, teile) {
  const m = [];
  if (!modul || typeof modul.stil !== 'object' || modul.stil === null) return ['kein Abschnitt stil'];
  if (!Object.keys(modul.stil).length) m.push('stil ist leer');
  for (const t of teile) if (typeof modul.stil[t] !== 'string' || !modul.stil[t].trim()) m.push('stil.' + t + ' fehlt oder ist leer');
  return m;
}
const teileVon = (reihenfolge) => {
  const r = JSON.parse(fs.readFileSync(reihenfolge, 'utf8'));
  return Array.isArray(r) ? r : (r.teile || r.reihenfolge || []);
};
const PROFILE = [PROFIL_DUMMY, PROFIL_SALBEI_GLAS];

test('[Erscheinungsbild·Profile] jedes Profil mit Stil-Reihenfolge trägt jeden Teil der Reihenfolge', () => {
  for (const p of PROFILE) {
    const teile = teileVon(p.stilReihenfolge);
    assert.ok(teile.length > 0, p.id + ': die Stil-Reihenfolge nennt Teile');
    assert.deepEqual(stilMaengel(JSON.parse(fs.readFileSync(p.ziel, 'utf8')), teile), [], p.id);
  }
});

test('[Erscheinungsbild·ab Werk·Rot-Beweis] ein Modul ohne stil oder mit leerem Teil fällt', () => {
  const modul = JSON.parse(fs.readFileSync(PROFIL_DUMMY.ziel, 'utf8'));
  const teile = teileVon(PROFIL_DUMMY.stilReihenfolge);
  const ohne = { ...modul }; delete ohne.stil;
  assert.deepEqual(stilMaengel(ohne, teile), ['kein Abschnitt stil']);
  const leer = { ...modul, stil: { ...modul.stil, [teile[0]]: '' } };
  assert.equal(stilMaengel(leer, teile).length, 1);
});
