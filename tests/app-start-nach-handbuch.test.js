'use strict';
/* app-start-nach-handbuch.test.js — der Startschirm des Ab-Werk-Erscheinungsbilds („Dummy“) steht flach nach dem Designhandbuch (14.12.2026):
   Seite ohne Verlauf, Karte weiß mit Haarlinie und Rundung 8 ohne Schatten, Knöpfe mit Rundung 7 ohne Schatten und mit dem Innenabstand
   der Elementart knopf-haupt. Anlass: Rückmeldung zu v1091, Farben und Form folgten nicht dem Handbuch. Der Stilsatz salbei-glas,
   über dem dummy liegt, zeichnete den Startschirm als Glaskarte mit Salbei-Verlauf und Pillen-Knöpfen mit grünem Schatten.
   Gelesen werden der Stilteil „dummy“ des gebauten Moduls (die Quelle bleibt drinnen) und das ganze Modul; im Modul muss die Regel des Handbuchs NACH der
   Glasregel stehen (gleiche Spezifität, die spätere gewinnt).
   Rot-Beweis: gegen Quelle und Modul des Kanons v1091 schlagen beide Fälle an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
const HELL = 'html:not(.dark-mode):not(.high-contrast) ';

// Wert einer Eigenschaft aus der LETZTEN Regel, die genau diesen Selektor (am Zeilenanfang oder nach `}`) trägt und die Eigenschaft setzt —
// so wie die Kaskade bei gleicher Spezifität entscheidet.
function wert(css, selektor, eigenschaft) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|\\n|\\})[ \\t]*' + esc + '\\s*\\{([^}]*)\\}', 'g');
  let m, w = null;
  while ((m = re.exec(css))) {
    const d = new RegExp('(^|;)\\s*' + eigenschaft + '\\s*:\\s*([^;]*)').exec(m[2]);
    if (d) w = d[2].trim();
  }
  return w;
}

function pruefe(css, wo) {
  const seite = HELL + '#overlay';
  assert.equal(wert(css, seite, 'background-image'), 'none', wo + ': der Startschirm trägt einen Verlauf');
  assert.equal(wert(css, seite, 'background'), 'var(--cream)', wo + ': der Startschirm steht nicht auf der Seitenfläche');
  const karte = HELL + '#overlay-inhalt.karte';
  assert.equal(wert(css, karte, 'background'), 'var(--white)', wo + ': die Startkarte ist nicht deckend weiß');
  assert.equal(wert(css, karte, 'border'), 'var(--karte-rahmen)', wo + ': die Startkarte trägt keine Haarlinie');
  assert.equal(wert(css, karte, 'border-radius'), 'var(--radius-6)', wo + ': die Startkarte hat nicht die Rundung der Karte');
  assert.equal(wert(css, karte, 'box-shadow'), 'none', wo + ': die Startkarte trägt einen Schatten');
  for (const sel of [HELL + '#overlay-inhalt #w-anlegen', HELL + '#overlay-inhalt .welcome-sekundaer .btn-sek']) {
    assert.equal(wert(css, sel, 'border-radius'), 'var(--radius-5)', wo + ': ' + sel + ' ist eine Pille statt Rundung 7');
    assert.equal(wert(css, sel, 'padding'), 'var(--abstand-1-5) var(--abstand-3)', wo + ': ' + sel + ' hat nicht den Innenabstand des Knopfs');
  }
  assert.equal(wert(css, HELL + '#overlay-inhalt #w-anlegen', 'box-shadow'), 'none', wo + ': der Hauptknopf trägt einen Schatten');
}

test('[App-Start·Handbuch] der Stilteil dummy zeichnet den Startschirm flach', () => {
  pruefe(JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json')).stil.dummy, 'Stilteil dummy');
});

test('[App-Start·Handbuch] im gebauten Ab-Werk-Modul steht die Handbuch-Regel nach der Glasregel', () => {
  const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json'));
  const css = Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n');
  assert.ok(css.includes('#overlay-inhalt'), 'Stil des Moduls nicht gefunden');
  pruefe(css, 'Modul dummy');
});
