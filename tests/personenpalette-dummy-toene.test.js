'use strict';
/* personenpalette-dummy-toene.test.js — die Linientöne der Personenfarben in den Profilen „Dummy“ und „Salbei mit Glas“ (02.12.2026).
   Die Randtöne (-linie für Flächen auf Weiß, -papier-linie für Flächen auf Papier) sind die verdunkelten, auf Kontrast gerechneten Fassungen
   der Personenfarben (U2-ADR-525, Profil Dummy). Diese Probe hält die Werte
   in beiden Profilen fest, in der Quelle und im gebauten Modul, damit eine spätere Änderung an einer Stelle nicht still abweicht.
   Das Profil „heute“ trägt seine eigene Fassung und ist hier nicht gemeint (Entscheid 02.12.2026).
   Rot-Beweis: an einer Kopie mit einem verfälschten Linienton schlägt die Probe an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const SOLL = Object.freeze({
  hafer: '#878468', ton: '#98806a', flieder: '#848291', altrose: '#90817a', nebel: '#78878b', kiesel: '#888477',
  schilf: '#77886c', malve: '#8f7f89', pfirsich: '#977358', hellblau: '#647e9f', rose: '#996e5e',
});

function quelleWerte(css) {
  const w = {};
  for (const m of css.matchAll(/--([a-z]+)-(linie|papier-linie):\s*(#[0-9a-fA-F]{6})/g)) w['--' + m[1] + '-' + m[2]] = m[3].toLowerCase();
  return w;
}

function pruefe(werte, wo) {
  for (const [farbe, soll] of Object.entries(SOLL)) {
    for (const art of ['linie', 'papier-linie']) {
      const name = '--' + farbe + '-' + art;
      assert.equal(String(werte[name] || '').toLowerCase(), soll, wo + ': ' + name);
    }
  }
}

for (const id of ['dummy', 'salbei-glas']) {
  test(`[Personenpalette·${id}] Quelle und Modul tragen die Linientöne des Profils`, () => {
    pruefe(quelleWerte(fs.readFileSync(path.join(wurzel, 'tools', 'erscheinung', id + '.css'), 'utf8')), id + '.css');
    const modul = JSON.parse(fs.readFileSync(path.join(wurzel, 'tools', 'erscheinung', 'erscheinungsbild-' + id + '-modul.json'), 'utf8'));
    pruefe(modul.basis || {}, 'Modul ' + id);
  });
}

module.exports = { pruefe, quelleWerte };
