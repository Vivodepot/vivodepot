'use strict';
/* bereich-eine-gliederung-375.test.js — eine Seite, ein Titel, eine Gliederung (Bereichsansicht nach dem Designhandbuch, 19.12.2026).
   · Der Bereich nennt seinen Namen genau einmal (die `<h1>` im Kopf); die Liste trägt keinen zweiten Kopf mit Namen und Zahl.
   · Die Zahl der Angaben steht als Unterzeile unter dem Titel, Einzahl und Mehrzahl aus dem Textsatz (de und en).
   · Über der Liste steht kein Verzeichnis mit Sprungmarken („Chips“): die Liste ist die eine Gliederung, jede Zeile öffnet ihre Rubrik.
   · Je Zeile zwei Spalten: Name links, Stand und Pfeil rechts. Am Handy (unter 768 px) steht keine graue Beschreibung unter dem Namen.
   stil.dummy); die Form der Bereichsansicht steht im Profil, nicht in der Grundlage (deren display-Regeln spiegelt das Gerüst des Kerns).
   Rot-Beweis: die Prüfer melden das Markup und die Handy-Regel des Stands davor (Fälle unten). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
const entitaeten = (t) => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/* Rein: Funde zur Gliederung eines gerenderten Bereichs. */
function handyBlock(css) {
  let a = -1;
  for (const m of css.matchAll(/@media \(max-width: 767px\) \{/g)) {
    const ende = css.indexOf('\n}', m.index);
    if (css.slice(m.index, ende).includes('.bereich-liste-zeile')) { a = m.index; break; }
  }
  if (a < 0) return '';
  return css.slice(a, css.indexOf('\n}', a));
}
const regel = (block, sel) => [...block.matchAll(new RegExp('(?:^|\\n)\\s*' + sel.replace(/[.[\]()*:=#+-]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'))].map((m) => m[1]);

/* Rein: Funde zur Form im Profil — Zahl unter dem Titel grau; am Handy (unter 768 px) zwei Spalten, Listenzeile, keine graue Beschreibung. */
function profilFunde(css, wo) {
  const aus = [];
  const zahl = regel(css, '#app .bereich-kopf-zahl');
  if (zahl.length !== 1 || !/color:\s*var\(--ink2\)/.test(zahl[0])) aus.push(wo + ': die Zahl unter dem Titel ist nicht grau gesetzt');
  const block = handyBlock(css);
  const inhalt = regel(block, '#app .bereich-liste-inhalt');
  if (inhalt.length !== 1 || !/display:\s*none/.test(inhalt[0])) aus.push(wo + ': am Handy steht eine graue Beschreibung unter dem Namen');
  const zeile = regel(block, '#app .bereich-liste-zeile');
  if (zeile.length !== 1 || !/flex-direction:\s*row/.test(zeile[0]) || !/align-items:\s*center/.test(zeile[0])) aus.push(wo + ': die Zeile steht nicht in zwei Spalten');
  else if (!/min-height:\s*var\(--mass-zeile-schmal\)/.test(zeile[0])) aus.push(wo + ': die Zeile ist nicht die Handy-Listenzeile');
  const titel = regel(block, '#app .bereich-liste-titel');
  if (titel.length !== 1 || !/flex:\s*1 1 auto/.test(titel[0])) aus.push(wo + ': der Name nimmt nicht die linke Spalte');
  else if (!/hyphens:\s*auto/.test(titel[0]) || /overflow-wrap:\s*anywhere/.test(titel[0])) aus.push(wo + ': der Name trennt nicht nach Silben');
  return aus;
}

test('[Eine Gliederung·Stil] Ab-Werk-Profil: Zahl grau unter dem Titel; unter 768 px zwei Spalten, keine graue Beschreibung', () => {
  const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json'));
  assert.deepEqual(profilFunde(String(modul.stil.dummy || ''), 'Modul dummy, Teil dummy'), []);
});

/* Füllgrad je Rubrik (Entscheidung 19.12.2026): vier Punkte statt einer Zahl, das Wort für den Vorleser in jeder Sprachfassung. */
const L = require('../tools/lib/stil-token.js');
const K = require('../tools/lib/kontrast.js');
const farbe = (h) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16), a: 1 });
// Löst einen Verweis und die Mischung zweier Token auf; alles andere muss eine feste Farbe sein.
function aufgeloest(s, name) {
  const w = String(s[name] || '');
  if (/^#[0-9a-f]{6}$/i.test(w)) return farbe(w);
  const v = /^var\((--[\w-]+)\)$/.exec(w);
  if (v) return aufgeloest(s, v[1]);
  const m = /^color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)\)$/.exec(w);
  if (!m) return null;
  const a = aufgeloest(s, m[1]); const b = aufgeloest(s, m[3]); const p = Number(m[2]) / 100;
  return a && b && { r: a.r * p + b.r * (1 - p), g: a.g * p + b.g * (1 - p), b: a.b * p + b.b * (1 - p), a: 1 };
}
const FLAECHEN = ['--white', '--cream', '--flaeche-neutral', '--flaeche-hover'];

function fuellgradFunde(modul) {
  const aus = [];
  const css = String(modul.stil['salbei-glas'] || '');
  const kasten = regel(css, '.fuellgrad');
  if (kasten.length !== 1) return ['die Regel .fuellgrad steht nicht genau einmal da'];
  if (!/gap:\s*var\(--abstand-0-5\)/.test(kasten[0])) aus.push('Abstand der Punkte nicht 2 px');
  if (!/justify-content:\s*flex-end/.test(kasten[0])) aus.push('Punkte nicht rechtsbündig');
  const punkt = regel(css, '.vd-stufenpunkte');
  const m = punkt.length === 1 && /border:\s*1px solid var\((--[\w-]+)\)/.exec(punkt[0]);
  if (!m) return aus.concat('der Punkt hat keinen Rand aus einem Token');
  const app = L.appModul(modul);
  for (const modus of ['basis', 'dunkel', 'hochkontrast']) {
    const s = L.sicht(app, modus);
    for (const f of FLAECHEN) {
      const grund = aufgeloest(s, f); const p = aufgeloest(s, m[1]);
      if (!grund || !p) { aus.push(modus + ': ' + f + ' ohne feste Farbe'); continue; }
      const k = K.verhaeltnis(p, grund);
      if (!(k >= 3)) aus.push(modus + ' auf ' + f + ': ' + k.toFixed(2) + ':1');
    }
  }
  return aus;
}
const modulLesen = () => JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json'));

test('[Füllgrad·Stil] vier Punkte mit 2 px Abstand, rechtsbündig, in hell, Nacht und hohem Kontrast mindestens 3:1', () => {
  assert.deepEqual(fuellgradFunde(modulLesen()), []);
});

test('[Füllgrad·Rot-Beweis] zu heller Punkt, linksbündig und weiter Abstand werden gemeldet', () => {
  const m = modulLesen();
  m.stil['salbei-glas'] = m.stil['salbei-glas'].replace('justify-content: flex-end; align-items: center; gap: var(--abstand-0-5)', 'align-items: center; gap: var(--abstand-2)')
    .replace(/(\.vd-stufenpunkte \{[^}]*border: 1px solid var\()--ink3/, '$1--line');
  const f = fuellgradFunde(m).join('\n');
  for (const e of ['nicht 2 px', 'nicht rechtsbündig', 'basis auf --white']) assert.ok(f.includes(e), e + '\n' + f);
});

/* Kopf des Eintrags: was doppelt stünde, verschwindet nur, wenn der Kopf des Details selbst eine Überschrift trägt. */
const DOPPELT = ['.sektion-titel', '> summary', '.sektion-hint', '.sektor-intro'];
function eintragKopfFunde(css) {
  const aus = [];
  const ohne = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const versteckt = [...ohne.matchAll(/([^{}]+)\{\s*display:\s*none;?\s*\}/g)].map((m) => m[1].trim())
    .filter((s) => /bereich-detail|data-detail-offen|data-rubrik-offen/.test(s) && DOPPELT.some((d) => s.includes(d)));
  for (const d of DOPPELT) if (!versteckt.some((s) => s.includes(d))) aus.push('nicht ausgeblendet: ' + d);
  for (const s of versteckt) {
    if (!/:has\([^)]*\.bereich-detail-(ueberschrift|beschreibung)\)/.test(s)) aus.push('ohne Bindung an den neuen Kopf: ' + s);
    else if (/sektion-hint/.test(s) && !/\.bereich-detail-beschreibung\)/.test(s)) aus.push('Hinweis verschwindet, ohne dass der Kopf ihn zeigt: ' + s);
  }
  return aus;
}
test('[Eintrag·Kopf] Titel und Beschreibung verschwinden nur, wenn der Kopf des Details sie selbst trägt', () => {
  assert.deepEqual(eintragKopfFunde(modulLesen().stil.dummy), []);
});
test('[Eintrag·Kopf·Rot-Beweis] eine ungebundene Regel und eine fehlende Regel werden gemeldet', () => {
  const css = '.bereich-detail > .sektion[data-rubrik-offen] > .sektion-titel { display: none; }\n@media (max-width: 767px) { .content-narrow > .sektor-intro:has(~ .eintragebereich[data-detail-offen]) { display: none; } }';
  const f = eintragKopfFunde(css).join('\n');
  for (const e of ['ohne Bindung an den neuen Kopf: .bereich-detail', 'nicht ausgeblendet: > summary', 'nicht ausgeblendet: .sektion-hint', '.sektor-intro:has(~']) assert.ok(f.includes(e), e + '\n' + f);
});
