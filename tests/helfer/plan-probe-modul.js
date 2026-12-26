'use strict';
/* Ein erfundenes Plan-Modul für Proben (18.12.2026): `planProbeBasis()` ist das Format-Modul mit Vorlage und `ausgabewerte`,
   `planProbeModul(aend)` dasselbe mit Seiten, Träger und Blatt. Kein Standard; Namen, Maße und Grenzen sind erfunden. `aend(m)` ändert
   die Kopie. Dazu der eingebettete Data-Matrix-Auszug des Kerns. */
const fs = require('node:fs');
const { mitBibliothekenLesen } = require('../../tools/lib/bibliotheken-einsetzen.js');
const path = require('node:path');
const vm = require('node:vm');

const BASIS = Object.freeze({
  "modulTyp": "format",
  "format": "probe-plan@1.0",
  "moduleVersion": 1,
  "richtung": "export",
  "label": "Probe: Plan aus dem Bereich Gesundheit",
  "sprache": "de",
  "mime": "application/xml",
  "endung": "xml",
  "ausgabewerte": {
    "zeichensatz": "iso-8859-1",
    "zeichenersatz": {
      "€": "EUR"
    },
    "grenzen": {
      "a": 12,
      "t": 6,
      "x": 30
    },
    "werte": {}
  },
  "ausgabe": {
    "register": "bereich",
    "bereich": "health",
    "vorlage": {
      "PL": {
        "@attr": {
          "v": "7"
        },
        "E": [
          {
            "@je": "felder.medicationOngoing",
            "@als": "e",
            "@attr": {
              "a": "{{e.text}}",
              "t": "{{e.angaben.dosis|passt:t}}",
              "x": "{{e.angaben.dosis|ueber:t}}"
            }
          }
        ]
      }
    }
  }
});
const PLAN_PROBE_FORMAT = BASIS.format;
function planProbeBasis() { return JSON.parse(JSON.stringify(BASIS)); }
function planProbeModul(aend) {
  const m = planProbeBasis();
  m.ausgabe.seiten = { liste: 'PL.E', zeilen: 4, seitenHoechstens: 3, zeichenJeTraeger: 600, gewicht: [{ attr: 'x', plus: 1 }], attrSeite: 'a1', attrSeiten: 'z1' };
  m.ausgabe.traeger = { art: 'datamatrix' };
  m.ausgabe.namen = { a: 'strings:btnPdf.text' };
  m.ausgabe.blatt = {
    format: 'a4', ausrichtung: 'quer',
    woerter: { kopf: 'strings:btnPdf.text' },
    elemente: [
      { art: 'text', x: 10, y: 10, b: 120, h: 10, pt: 12, ptMin: 8, fett: true, inhalt: '{{wort.kopf}} {{nr}}/{{von}}' },
      { art: 'rahmen', x: 8, y: 8, b: 281, h: 194, staerke: 0.3 },
      { art: 'linie', x1: 8, y1: 30, x2: 289, y2: 30, staerke: 0.2 },
      { art: 'code', x: 240, y: 10, kante: 40, ruheMm: 3, ruheModule: 3 },
      { art: 'tabelle', x: 10, y: 60, kopfhoehe: 8, zeilenhoehe: 10, liste: 'PL.E', als: 'e',
        spalten: [{ b: 80, kopf: 'A', inhalt: '{{e.@a}}', pt: 12, ptMin: 9 }, { b: 60, kopf: 'T', inhalt: '{{e.@t}}{{e.@x}}', pt: 12, ptMin: 9 }] },
      { art: 'vermerk', x: 10, y: 194, b: 200, h: 7, pt: 6, ptMin: 4, markeX: 220, markeY: 199 },
    ],
  };
  if (aend) aend(m);
  return m;
}
// Der Data-Matrix-Auszug, den der Kern eingebettet trägt; ohne ihn entsteht kein Code.
function dataMatrixLaden() {
  if (global.vdDataMatrix) return;
  const { blockAusKern } = require('../../tools/datamatrix-auszug-bauen.js');
  const kontext = vm.createContext({ Uint8ClampedArray, Int32Array, Uint8Array, TextDecoder, Map, Error, Math, Object, Array });
  vm.runInContext(blockAusKern(mitBibliothekenLesen(path.join(__dirname, '..', '..', 'vivodepot.html'))) + '\nthis.__dm = vdDataMatrix;', kontext);
  global.vdDataMatrix = kontext.__dm;
}
module.exports = { planProbeBasis, planProbeModul, PLAN_PROBE_FORMAT, dataMatrixLaden };
