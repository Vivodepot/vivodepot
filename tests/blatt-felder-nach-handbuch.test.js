'use strict';
/* blatt-felder-nach-handbuch.test.js — das Anlass-Blatt steht nach dem Designhandbuch (14.12.2026): „Felder stehen in einem Raster
   aus 2 Spalten; jedes Feld ist halb oder ganz breit“, die Beschriftung steht über dem Feld, wie in der Karte eines Bereichs.
   Vorher stand das Blatt als Tabelle mit fester Beschriftungsspalte, darunter je geschützter Zeile ein Kästchen „auch im Druck“;
   Beschriftung, Wert und Kästchen liefen gegeneinander. Das Kästchen gibt es nicht mehr (Rückmeldung zum Blatt 17.12.2026:
   „hunderte von Kästchen“); was in Druck und PDF mitgeht, prüft die Probe zur Druckfreigabe am Blatt.
   Geprüft werden die Stilquelle des Dummys und das gebaute Erscheinungsbild-Modul, dazu das gerenderte Blatt.
   Rot-Beweis: ohne die Regeln für das Raster schlägt die Prüfung an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');

function regeln(css, selektor) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|[\\s},])' + esc + '\\s*\\{([^}]*)\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[2]);
}

const BLATT = '#app .sektion[data-anlass-block]';
function pruefe(css, wo) {
  assert.ok(regeln(css, BLATT).some((r) => /display:\s*flex/.test(r) && /flex-wrap:\s*wrap/.test(r)),
    wo + ': das Blatt steht nicht als Raster, das umbricht');
  assert.ok(regeln(css, BLATT + ' > .feld-zeile').some((r) => /flex:\s*0 0 calc\(\(100% - var\(--space-4\)\) \/ 2\)/.test(r)
    && /grid-template-columns:\s*minmax\(0, 1fr\)/.test(r)),
    wo + ': ein Feld ist nicht halb breit, oder die Beschriftung steht nicht über dem Wert');
  assert.ok(regeln(css, BLATT + ' > .feld-zeile:is(.feld-zeile--mehrzeilig, .feld-zeile--voll)').some((r) => /flex:\s*1 1 100%/.test(r)),
    wo + ': ein langes Feld nimmt nicht die ganze Breite');
  assert.ok(/@media \(max-width: 767px\) \{\s*#app \.sektion\[data-anlass-block\] > \.feld-zeile \{\s*flex:\s*1 1 100%/.test(css),
    wo + ': auf dem Handy steht nicht jedes Feld ganz breit');
  assert.ok(!/\.blatt-druck(-zeile|-schalter)?\b/.test(css), wo + ': eine Stilregel für den Schalter „auch im Druck“ ist zurück');
}

test('[Blatt·Handbuch] die Stilquelle des Dummys legt das Blatt als Raster aus 2 Spalten an, Beschriftung über dem Wert', () => {
  pruefe(JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json')).stil.dummy, 'Stilteil dummy');
});

test('[Blatt·Handbuch] das gebaute Modul trägt dieselben Regeln', () => {
  const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json'));
  pruefe(Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n'), 'Modul dummy');
});

test('[Blatt·Handbuch] das gerenderte Blatt trägt die Kennung des Rasters und kein Kästchen', async () => {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('B');
  k.V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'Beispiel', code: '' }]);
  k.V.renderSituation('arzt');
  const html = k.document.getElementById('content').innerHTML;
  assert.match(html, /<div class="sektion"[^>]*data-anlass-block/, 'die Blöcke tragen data-anlass-block nicht mehr, das Raster griffe nicht');
  assert.ok(!/type="checkbox"[^>]*data-blatt-druck|blatt-druck-zeile/.test(html), 'am Blatt steht ein Kästchen „auch im Druck“');
});

test('[Blatt·Handbuch·Rot-Beweis] ohne die Regeln für das Raster schlägt die Prüfung an', () => {
  const css = JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json')).stil.dummy;
  const ohne = css.replace(/#app \.sektion\[data-anlass-block\][^{]*\{[^}]*\}/g, '');
  assert.notEqual(ohne, css, 'Vorbedingung: die Regeln stehen in der Quelle');
  assert.throws(() => pruefe(ohne, 'ohne Raster'));
  assert.throws(() => pruefe(css + '\n.blatt-druck-zeile { display: flex; }', 'mit Schalter'));
});
