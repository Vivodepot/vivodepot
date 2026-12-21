'use strict';
/* anlass-abschnitt-karte.test.js — Der klappbare Abschnitt eines Anlasses steht als Karte wie die Gruppe (Entscheid 02.12.2026).
   Anlass: Bild „Im Erbfall“ bei 1440 px. Die Abschnitte „Angaben aus den Bereichen“ und „Die ersten Schritte“ standen als Karte, die
   zugeklappten Abschnitte darunter („Ablageort der Originale“, „Versicherungen“ …) als lose Zeilen ohne Fläche. Der Kern rendert sie als
   <details class="situation-block"> (renderSituation); die Grundlage zählt .situation-block zur Karten-Familie der Gruppe
   (.feldgruppen-karte), die Profile „Salbei mit Glas“ und „Dummy“ zeichneten die Karte aber nur für .feldgruppen-karte.
   Regel (kein Einzelfall): Jede Regel der beiden Profile, die die Gruppe als Karte zeichnet — die Gruppe selbst, offen, zugeklappt, ihren
   Kopf und ihren offenen Körper —, nennt den Abschnitt des Anlasses mit. Was im Kopf einer zugeklappten Gruppe steht (Inhalt, Zahl,
   Pfeil-Spalten), bleibt der Gruppe: der Abschnitt hat nur Titel und Zustand.
   Gelesen werden die Quellen (tools/erscheinung/stil/salbei-glas.css und der Stilteil „dummy“ des gebauten Moduls) und die zwei gebauten Module.
   Rot-Beweis: dieselbe Prüfung gegen die Quellen ohne die Abschnitt-Selektoren meldet jede Kartenregel. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');

const ENDUNGEN = new Set(['', ' > summary', '[open] > summary', ':not([open])', '[open] > .feldgruppen-karte-koerper']);

function teile(sel) {
  const out = []; let tiefe = 0; let cur = '';
  for (const ch of sel) {
    if (ch === '(') tiefe++;
    if (ch === ')') tiefe--;
    if (ch === ',' && tiefe === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

// Liefert je Kartenregel der Gruppe die fehlende Nennung des Abschnitts (leer: alles genannt).
function fehlende(css) {
  const ohneKommentar = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const fehlt = [];
  for (const m of ohneKommentar.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
    const sel = m[1].trim();
    if (sel.startsWith('@') || !sel.includes('.feldgruppen-karte')) continue;
    const eintraege = teile(sel);
    const da = new Set(eintraege);
    for (const e of eintraege) {
      const is = e.match(/:is\(([^()]*)\)/);
      if (is) {
        const liste = is[1].split(',').map((x) => x.trim());
        if (liste.includes('.feldgruppen-karte') && !liste.includes('.situation-block')) fehlt.push(e);
        continue;
      }
      const t = e.match(/#app(?:\.[\w-]+)?(?: \.content)? \.feldgruppen-karte(.*)$/);
      if (!t || !ENDUNGEN.has(t[1])) continue;
      if (!da.has(e.replace('.feldgruppen-karte', '.situation-block'))) fehlt.push(e);
    }
  }
  return fehlt;
}

function modulStil(id) {
  const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
  return Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n');
}

test('[Anlass·Abschnitt·Karte] die Quellen nennen den Abschnitt in jeder Kartenregel der Gruppe', () => {
  const glas = lies('tools/erscheinung/stil/salbei-glas.css');
  assert.ok(glas.includes('#app .situation-block'), 'Vorbedingung: Salbei mit Glas nennt den Abschnitt');
  assert.deepEqual(fehlende(glas), [], 'salbei-glas.css');
  assert.deepEqual(fehlende(JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json')).stil.dummy), [], 'Stilteil dummy');
});

test('[Anlass·Abschnitt·Karte] die zwei gebauten Module tragen dieselben Regeln', () => {
  for (const id of ['salbei-glas', 'dummy']) {
    const css = modulStil(id);
    assert.ok(css.includes('.feldgruppen-karte'), id + ': Stil des Moduls nicht gefunden');
    assert.deepEqual(fehlende(css), [], 'Modul ' + id);
  }
});

test('[Anlass·Abschnitt·Karte·Rot-Beweis] ohne die Abschnitt-Selektoren meldet die Prüfung die Kartenregeln', () => {
  const ohne = (css) => css
    .replace(/,\s*[^,{}]*#app \.situation-block[^,{]*(?=[,{])/g, '')
    .replace(/, \.situation-block(?=[,)])/g, '');
  const glas = ohne(lies('tools/erscheinung/stil/salbei-glas.css'));
  assert.ok(!glas.includes('#app .situation-block'), 'die Entfernung trifft alle Nennungen');
  const f = fehlende(glas);
  assert.ok(f.some((e) => /#app \.feldgruppen-karte$/.test(e)), 'die Karte selbst wird gemeldet');
  assert.ok(f.some((e) => e.endsWith(':not([open])')), 'die zugeklappte Karte wird gemeldet');
  assert.ok(f.some((e) => e.startsWith('html.high-contrast')), 'die Karte im hohen Kontrast wird gemeldet');
  assert.ok(f.some((e) => e.includes(':is(')), 'die Karte im Vollmacht-Modus wird gemeldet');
  assert.ok(fehlende(ohne(JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json')).stil.dummy)).length >= 2, 'Stilteil dummy: die Karte hell und dunkel wird gemeldet');
});
