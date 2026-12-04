'use strict';
/* subdepot-akzent-ohne-inline-stil.test.js — S3 (28.11.2026): die Farbe einer Sub-Depot-Karte und des Farbkreises steht nicht
   als style= im Markup. Ein Ton der Palette trägt data-sd-akzent, die Werte setzt die Regel des Tons in der Stilquelle
   (tools/erscheinung/stil/grundlage.css); ein freier oder Partner-Wert trägt data-sd-akzent-hex und wird nach dem Rendern über das
   CSSOM gesetzt (subDepotHexAnwenden). Gemessen: kein style="--sd-akzent im Kern, je Ton der Palette eine Regel mit allen vier
   Werten, das Attribut je Wertart. Mit Rot-Beweis. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const CSS = fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'stil', 'grundlage.css'), 'utf8');
const VIER = ['--sd-akzent', '--sd-akzent-text', '--sd-akzent-linie', '--sd-akzent-stark'];

function inlineFunde(html) {
  return (html.match(/style="--sd-akzent[^"]*"/g) || []).length;
}
function fehlendeRegeln(css, palette) {
  const raus = [];
  for (const tok of palette) {
    const m = css.match(new RegExp('\\[data-sd-akzent="' + tok + '"\\] \\{([^}]*)\\}'));
    if (!m) { raus.push(tok); continue; }
    for (const v of VIER) if (!new RegExp(v + ':').test(m[1])) raus.push(tok + ' ' + v);
  }
  return raus;
}

test('[S3·Akzent] kein Inline-Stil für die Depotfarbe, je Ton eine Regel, Attribut je Wertart', () => {
  const { html, V } = ladeKern();
  assert.equal(inlineFunde(html), 0, 'style="--sd-akzent steht nicht mehr im Kern');
  const palette = V.SUBDEPOT_PALETTE;
  assert.ok(Array.isArray(palette) && palette.length >= 8, 'Vorbedingung: Palette aus dem Kern');
  assert.deepEqual(fehlendeRegeln(CSS, palette), []);
  assert.equal(V.subDepotAkzentAttr('malve'), ' data-sd-akzent="malve"');
  assert.equal(V.subDepotAkzentAttr('hafer'), ' data-sd-akzent="pfirsich"', 'Bestandston wird wie bisher abgebildet');
  assert.equal(V.subDepotAkzentAttr('#3a6b8c'), ' data-sd-akzent-hex="#3a6b8c"', 'freier Wert zur Laufzeit');
  const farbwahl = V.farbwahlAuswahlHTML('ton');
  assert.ok(!/style=/.test(farbwahl), 'Farbkreise ohne style=');
});

test('[S3·Akzent·Rot-Beweis] ein Inline-Stil oder eine fehlende Regel fällt', () => {
  assert.equal(inlineFunde('<div class="sektion" style="--sd-akzent:var(--ton)">'), 1);
  assert.deepEqual(fehlendeRegeln('[data-sd-akzent="ton"] { --sd-akzent: x; --sd-akzent-text: x; --sd-akzent-linie: x; }', ['ton', 'rose']),
    ['ton --sd-akzent-stark', 'rose']);
});
