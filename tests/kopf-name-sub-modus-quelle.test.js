'use strict';
/* Kopfleiste im Sub-Modus (04.12.2026): Stufe 3 der Enge (tb-eng-3, der Depot-Name weicht aus der Pille) gilt nicht im Sub-Modus;
   dort muss der Name der vertretenen Person stehen (T-CROSS-09/T-CROSS-11). Der Kern erkannte den Sub-Modus an der Klasse
   #app.modus-vollmacht. Die setzt seit dem Umbau vom 13.11.2026 niemand mehr (modusFlaechenKlasse gibt '' zurück), der Prüfpunkt
   war also stets falsch und der Name wich auch im Sub-Modus. Jetzt entscheidet imSubKontext(), die eine Quelle des Sub-Modus.
   Rot-Beweis: gegen den Stand davor sind beide Proben rot (der Prüfpunkt fragt die tote Klasse ab). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');

test('[Kopf·Sub] kein Prüfpunkt im Kern fragt die Klasse #app.modus-vollmacht ab, die niemand mehr setzt', () => {
  const i = kern.indexOf('function modusFlaechenKlasse(');
  assert.ok(i >= 0);
  assert.match(kern.slice(i, kern.indexOf('\n}', i)), /return '';/, 'Vorbedingung: keine Flächenklasse mehr');
  assert.deepEqual(kern.match(/querySelector\(\s*'#app\.modus-vollmacht'\s*\)/g) || [], []);
  assert.deepEqual(kern.match(/classList\.(?:contains|add)\(\s*'modus-vollmacht'\s*\)/g) || [], []);
});

test('[Kopf·Sub] Stufe 3 der Enge fragt den Sub-Modus über imSubKontext() ab', () => {
  const j = kern.indexOf("tb.classList.add('tb-eng-3')");
  assert.ok(j > 0);
  const davor = kern.slice(kern.lastIndexOf('const _sub', j), j);
  assert.match(davor, /^const _sub = imSubKontext\(\);/);
  assert.match(kern.slice(j - 200, j), /if \(!_sub && tb\.classList\.contains\('tb-eng-2'\)/);
});
