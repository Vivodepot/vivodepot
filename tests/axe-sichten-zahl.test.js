'use strict';
/* AXE-SICHTEN-STILL-UNGEPRUEFT (22.10.2026): vier Dokumente nannten drei verschiedene Zahlen gescannter Sichten (35, 33, 15),
   gemessen waren 31 und 16, weil sieben Sichten der Hauptanwendung still aus dem axe-Lauf fielen. Die Sichten stehen seitdem in
   der Sollliste tools/axe-sichten.json, die beide axe-Läufe verlangen.
   Seit 08.11.2026 (Entscheidung: Außentexte ohne Zahl, die je Ausgabe aus Modulen wechselt) nennen die Dokumente keine Zahl der
   Sichten mehr, sondern „alle Sichten“ und die Sollliste als Weg zum Nachsehen. Diese Probe verlangt an jeder Stelle genau das:
   den Satz ohne Zahl und den Verweis auf die Sollliste. Schnell, ohne Browser. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const SOLL = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'axe-sichten.json'), 'utf8'));
const WEG = 'tools/axe-sichten.json';

/* Je Stelle der Satz, wie er ohne Zahl lautet. Eine umformulierte Stelle ist rot, nicht still grün: jedes Muster muss genau
   einmal treffen. */
const STELLEN = [
  { datei: 'FAQ.md', muster: /axe-core über alle Sichten der Hauptanwendung und\s+der Lese-App/g },
  { datei: 'INTEROPERABILITY.md', muster: /Barrierefreiheit, Haupt-App \| axe-core, WCAG 2\.2 AA \| alle Sichten, 0 Verstöße/g },
  { datei: 'INTEROPERABILITY.md', muster: /Barrierefreiheit, Lese-App \| axe-core, WCAG 2\.2 AA \| alle Sichten, 0 Verstöße/g },
  { datei: 'docs/pruefebene.md', muster: /über alle Sichten des Kerns und\s+der Lese-App/g },
  { datei: 'docs/konformitaet-quellen.md', muster: /\*\*alle Sichten gescannt, 0 Violations\*\*/g },
];
// Eine Zahl unmittelbar vor „Sichten“ (auch mit bis zu zwei Wörtern dazwischen) ist in diesen Dokumenten rot.
const ZAHL_VOR_SICHTEN = /\b\d{1,3}\s+(?:[A-Za-zÄÖÜäöüß-]+\s+){0,2}Sichten\b|\b\d{1,3}\s+der Lese-App\b/g;

function befunde(texte) {
  const b = [];
  for (const s of STELLEN) {
    const treffer = [...texte[s.datei].matchAll(s.muster)];
    if (treffer.length !== 1) b.push(`${s.datei}: Muster ${s.muster} trifft ${treffer.length}-mal statt einmal`);
  }
  for (const datei of new Set(STELLEN.map((s) => s.datei))) {
    if (!texte[datei].includes(WEG)) b.push(`${datei}: nennt ${WEG} nicht als Weg zum Nachsehen`);
    for (const m of texte[datei].matchAll(ZAHL_VOR_SICHTEN)) b.push(`${datei}: nennt eine Zahl von Sichten („${m[0]}“)`);
  }
  return b;
}

function lesen() {
  const t = {};
  for (const datei of new Set(STELLEN.map((s) => s.datei))) t[datei] = fs.readFileSync(path.join(REPO, datei), 'utf8');
  return t;
}

test('[axe-Sichten] jede Stelle nennt alle Sichten ohne Zahl und verweist auf die Sollliste', () => {
  assert.ok(SOLL.hauptanwendung.length > 0 && SOLL['lese-app'].length > 0, 'die Sollliste ist nicht leer');
  assert.deepEqual(befunde(lesen()), []);
});

test('[axe-Sichten·Rot-Beweis] eine Zahl kehrt zurück, der Verweis fehlt, ein Satz ist umformuliert: rot', () => {
  const t = lesen();
  // Die Wortlaute bis 08.11.2026 mit Zahl.
  const alt = { ...t };
  alt['FAQ.md'] = t['FAQ.md'].replace('über alle Sichten der Hauptanwendung und\nder Lese-App', 'über 38 Sichten der Hauptanwendung und\n16 der Lese-App');
  alt['docs/konformitaet-quellen.md'] = t['docs/konformitaet-quellen.md'].replace('**alle Sichten gescannt', '**38 Sichten gescannt');
  const b = befunde(alt);
  assert.ok(b.some((z) => /FAQ\.md: nennt eine Zahl/.test(z)) && b.some((z) => /konformitaet-quellen\.md: nennt eine Zahl/.test(z)), b.join('\n'));
  // Fehlt der Verweis, ist es ebenfalls rot.
  assert.equal(befunde({ ...t, 'docs/pruefebene.md': t['docs/pruefebene.md'].split(WEG).join('x') }).length, 1);
  // Ein umformulierter Satz ist rot, nicht still grün.
  assert.equal(befunde({ ...t, 'FAQ.md': t['FAQ.md'].replace('der Lese-App', 'des Lesers') }).length, 1);
});
