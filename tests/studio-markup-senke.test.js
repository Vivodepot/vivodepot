'use strict';
/* Die HTML-Senke data-t-html des Studios (MARKUP_TEXT_ARTEN, Lader markupTexteSetzen; tools/html-senken-grundlinie.json,
   oberflaechenText). Die Senke setzt zur Laufzeit nur Text aus STUDIO_TEXTE: jede data-t-html-Kennung im Markup ist eine
   studio:-Kennung, STUDIO_TEXTE und jede Sprache darin sind eingefroren, und ein Schreibversuch zur Laufzeit kommt nicht an.
   Fixture ist ein erfundener Sprengsatz. Rot-Beweis: eine Kennung außerhalb von studio: meldet die Kennungsprobe, und ohne
   das Einfrieren der Region STUDIO-TEXTSATZ kommt der Sprengsatz in der Senke an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../tools/build-studio-textsatz.js');
const { ladeGenerator } = require('./load-generator.js');

const STUDIO = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8');
const SPRENGSATZ = '<img src=x onerror="globalThis.__senke=1">';

function kennungenAusserhalb(html) {
  return [...html.matchAll(/\sdata-t-html="([^"]*)"/g)].map((m) => m[1]).filter((k) => !/^studio:/.test(k));
}
// Elemente mit data-t*-Kennung als Attrappe für markupTexteSetzen.
function attrappe(html) {
  const elemente = [];
  for (const m of html.matchAll(/\s(data-t(?:-html|-ph|-aria)?)="(studio:[^"]+)"/g)) {
    const attrs = { [m[1]]: m[2] };
    elemente.push({ art: m[1], kennung: m[2], textContent: '', innerHTML: '', gesetzt: {},
      getAttribute: (n) => attrs[n], setAttribute(n, v) { this.gesetzt[n] = v; } });
  }
  const orte = {};
  return { elemente, querySelector: (sel) => (orte[sel] = orte[sel] || { textContent: '' }),
    querySelectorAll: (sel) => { const a = /^\[([a-z-]+)\]$/.exec(sel); return a ? elemente.filter((x) => x.art === a[1]) : []; } };
}
// Schreibt den Sprengsatz zur Laufzeit in STUDIO_TEXTE, setzt das Markup und zählt die Senken-Elemente, in denen er ankommt.
function senke(html) {
  const { V } = ladeGenerator({ html });
  const texte = V.STUDIO_TEXTE[V.oberflaechenSprache()];
  const dom = attrappe(html);
  const ziel = dom.elemente.filter((x) => x.art === 'data-t-html');
  for (const x of ziel) { try { texte[x.kennung] = SPRENGSATZ; } catch (_) { /* eingefroren */ } }
  try { V.STUDIO_TEXTE.xx = { [ziel[0].kennung]: SPRENGSATZ }; } catch (_) { /* eingefroren */ }
  V.markupTexteSetzen(dom);
  return { V, anzahl: ziel.length, gesetzt: ziel.filter((x) => x.innerHTML !== '').length,
    angekommen: ziel.filter((x) => x.innerHTML.includes('onerror=')).map((x) => x.kennung) };
}

test('[Studio·Markup·Senke] data-t-html setzt nur Text aus dem eingefrorenen STUDIO_TEXTE, ein Schreibversuch kommt nicht an', () => {
  assert.deepEqual(kennungenAusserhalb(STUDIO), [], 'jede data-t-html-Kennung ist eine studio:-Kennung');
  const r = senke(STUDIO);
  assert.ok(Object.isFrozen(r.V.STUDIO_TEXTE), 'STUDIO_TEXTE ist eingefroren');
  for (const s of Object.keys(r.V.STUDIO_TEXTE)) assert.ok(Object.isFrozen(r.V.STUDIO_TEXTE[s]), s + ' ist eingefroren');
  assert.ok(r.anzahl > 5 && r.gesetzt === r.anzahl, 'die Senke wird gefahren (' + r.gesetzt + ' von ' + r.anzahl + ' gesetzt)');
  assert.deepEqual(r.angekommen, [], 'der Sprengsatz kam in der Senke an');
});

test('[Studio·Markup·Senke·Rot-Beweis] eine Kennung außerhalb von studio: und ein offenes STUDIO_TEXTE werden gemeldet', () => {
  const fremd = STUDIO.replace(' data-t-html="studio:', ' data-t-html="feld:probe" data-x="studio:');
  assert.notEqual(fremd, STUDIO, 'die Pflanzstelle wurde nicht gefunden');
  assert.deepEqual(kennungenAusserhalb(fremd), ['feld:probe']);
  const a = STUDIO.indexOf(S.BEGIN), e = STUDIO.indexOf(S.ENDE);
  assert.ok(a > 0 && e > a, 'die Region STUDIO-TEXTSATZ ist da');
  const offen = STUDIO.slice(0, a) + STUDIO.slice(a, e).split('Object.freeze(').join('(') + STUDIO.slice(e);
  assert.notEqual(offen, STUDIO, 'in der Region steht ein Object.freeze(');
  assert.ok(senke(offen).angekommen.length > 0, 'ohne Einfrieren käme der Sprengsatz in der Senke an');
});
