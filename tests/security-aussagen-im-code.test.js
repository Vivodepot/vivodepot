'use strict';
/* ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Zwei Aussagen in SECURITY.md und SECURITY_en.md stimmen mit dem Code überein (Befunde vom 08.11.2026)
   - §6.3: die Mindestlänge beim Setzen eines Passworts ist PW_MIN_EIGEN. Das Dokument nannte 8 Zeichen, der Code prüft 12.
   - §6.5: Beim Verlassen der Seite räumt der pagehide-Weg über _hintergrundWipeVielleicht. Das Dokument nannte einen beforeunload-Handler,
     der eine Variable _root leere; die gibt es nicht.
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lies = (d) => fs.readFileSync(path.join(__dirname, '..', d), 'utf8');
const LAENGE = { 'SECURITY.md': /Mindestlänge von (\d+) Zeichen/g, 'SECURITY_en.md': /minimum length of (\d+) characters/g };
const abschnitt6 = (text) => /^## 6 · [\s\S]*?(?=^## 7 · )/m.exec(text)[0];
const laengen = (datei, text) => [...text.matchAll(LAENGE[datei])].map((m) => Number(m[1]));
const raeumAngabeStimmt = (text) => text.includes('`pagehide`') && text.includes('`_hintergrundWipeVielleicht`') && !/beforeunload|_root/.test(text);

test('[SECURITY·Mindestlänge] §6.3 nennt in beiden Sprachen genau PW_MIN_EIGEN', () => {
  const soll = Number(/^const PW_MIN_EIGEN = (\d+);/m.exec(lies('vivodepot.html'))[1]);
  for (const d of Object.keys(LAENGE)) assert.deepEqual([...new Set(laengen(d, abschnitt6(lies(d))))], [soll], d);
  assert.deepEqual(laengen('SECURITY.md', 'Hart geprüft wird nur die Mindestlänge von 8 Zeichen.'), [8], 'Rot-Beweis: die alte Angabe wird gelesen');
});

test('[SECURITY·Räumen] §6.5 nennt in beiden Sprachen den Weg, den der Code beim Verlassen der Seite geht', () => {
  assert.match(lies('vivodepot.html'), /addEventListener\('pagehide', \(\) => \{[^\n]*_hintergrundWipeVielleicht\(\);/, 'der Code räumt bei pagehide');
  for (const d of Object.keys(LAENGE)) assert.ok(raeumAngabeStimmt(abschnitt6(lies(d))), d);
  assert.equal(raeumAngabeStimmt('`beforeunload`-Handler leert `_root` und alle Cache-Slots.'), false, 'Rot-Beweis: die alte Angabe fällt');
});
