'use strict';
/* Keine Git-Konfliktmarker in ausgelieferten Dateien.
   Anlass: Der Wagen 79dce2321 trug in vivodepot.html Zeile 36 eine stehengebliebene Zeile „||||||| parent of …“ im
   CSP-meta, samt zweitem content-Attribut; die Wagenstufe merkte nichts, der Zug nahm ihn nicht auf (28.11.2026).
   Gemessen wird am Zeilenanfang: sieben Kleiner-, Größer- oder Strich-Zeichen und ein Leerzeichen oder Zeilenende.
   Gleichheitszeichen allein zählen nicht (Trennlinien in Kommentaren). Geprüft werden die ausgelieferten Kern-Dateien,
   sw.js und die Sprach- und Erscheinungsmodule. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const MARKER = /^(<{7}|>{7}|\|{7})(?: |$)/;

function findeMarker(text) {
  const raus = [];
  text.split('\n').forEach((zeile, i) => {
    if (MARKER.test(zeile)) raus.push({ zeile: i + 1, text: zeile.slice(0, 60) });
  });
  return raus;
}

function geliefert() {
  const dateien = [
    'vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html', 'sw.js',
    'tools/textsatz-de-modul.json', 'tools/textsatz-en-modul.json', 'tools/erscheinungsbild-modul.js',
    path.join('tools', 'textsatz-en-daten.js'),   // zuschnitt-privat: öffentlich zurückgehalten, existsSync lässt die Datei dort aus
  ];
  return dateien.filter((d) => fs.existsSync(path.join(REPO, d)));
}

test('[Konfliktmarker·Erkennung·Rot-Beweis] der Fund vom 28.11.2026 wäre rot gewesen: die drei Markerzeilen eines Git-Konflikts werden gefunden, Trennlinien nicht (Gegenprobe)', () => {
  const t = ['a', '<<<<<<< HEAD', 'b', '||||||| parent of 25e9f7787 (x)', '=======', '>>>>>>> f7df85b6f', '======= Trenner im Kommentar'].join('\n');
  assert.deepStrictEqual(findeMarker(t).map((m) => m.zeile), [2, 4, 6]);
  assert.deepStrictEqual(findeMarker('x\n  <<<<<<< eingerückt\n// ======='), []);
});

test('[Konfliktmarker·Geliefert] keine ausgelieferte Datei trägt eine Konflikt-Markerzeile', () => {
  const dateien = geliefert();
  assert.ok(dateien.length >= 6, 'die Kern-Dateien wurden gefunden');
  const funde = [];
  for (const d of dateien) {
    for (const m of findeMarker(fs.readFileSync(path.join(REPO, d), 'utf8'))) funde.push(`${d}:${m.zeile}: ${m.text}`);
  }
  assert.deepStrictEqual(funde, []);
});

module.exports = { findeMarker };
