'use strict';
/* Außentexte nennen keine Zahl, die je Ausgabe aus Modulen wechselt (Entscheidung 08.11.2026).
   Vivodepot ist modular: welche Lebensbereiche, Situationen und Sichten eine Ausgabe trägt, setzt sie aus Modulen zusammen.
   Eine Zahl davon in einem Dokument müsste bei jeder Änderung nachgezogen werden und wäre für eine andere Ausgabe falsch.
   Statt der Zahl steht, was es ist, und der Weg zum Nachsehen (bereiche/bereiche.json, tools/axe-sichten.json).
   Gegenstand: die Dokumente, die der Aussagen-Abgleich als Träger von Aussagen nach außen findet (Markdown und CFF der Wurzel,
   docs/*.md), dazu funding.json und die Textsätze der Anwendung (tools/textsatz-*-modul.json, jeder Wert, den eine Ausgabe
   anzeigt). Die Anwendungen selbst (.html) prüft tools/bereichszahl-pruefen.js.
   Eine datierte Messung darf eine alte Zahl nennen, wenn „damals“ unmittelbar davor steht. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { traegerFinden } = require('../tools/aussagen-abgleich-pruefen.js');

const REPO = path.join(__dirname, '..');
const ZAHL = '(?:\\d{1,3}|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig'
  + '|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)';
const DING = '(?:Lebensbereiche|Bereiche|Bereichen|Sektoren|Kategorien|Sichten|Situationen|life areas|areas|sectors|categories|views)';
// Bis zu zwei Wörter zwischen Zahl und Substantiv („13 nativen Bereiche“, „38 gemessenen Sichten“). Die prioritären Kategorien des
// EEHRxF (EHDS) sind eine feste Zahl der Verordnung, keine Zahl aus Modulen; ausgenommen ist genau „<Zahl> prioritäre(n) Kategorien“.
const MUSTER = new RegExp('\\b(' + ZAHL + ')\\s+(?!priorit[\\wäöüß]*\\s+(?:Kategorien|categories)\\b)(?:[A-Za-zÄÖÜäöüß-]+\\s+){0,2}' + DING + '\\b', 'gi');
const DATIERT = /\bdamals\s*$/i;

function funde(texte) {
  const out = [];
  for (const [datei, text] of Object.entries(texte)) {
    for (const m of text.matchAll(MUSTER)) {
      if (DATIERT.test(text.slice(Math.max(0, m.index - 20), m.index))) continue;
      out.push(datei + ':' + text.slice(0, m.index).split('\n').length + '  ' + m[0].replace(/\s+/g, ' '));
    }
  }
  return out;
}

function lesen() {
  const dateien = traegerFinden(REPO).filter((p) => !/\.html$/.test(p)).concat(['funding.json']);
  const t = {};
  for (const d of dateien) if (fs.existsSync(path.join(REPO, d))) t[d] = fs.readFileSync(path.join(REPO, d), 'utf8');
  return t;
}

test('[Außentexte·ohne Modulzahl] kein Dokument nennt eine Zahl von Bereichen, Sektoren, Situationen oder Sichten', () => {
  const t = lesen();
  assert.ok(Object.keys(t).length > 10 && t['funding.json'] && t['FAQ.md'], 'Vorbedingung: die Dokumente sind gelesen');
  assert.deepEqual(funde(t), []);
});

// Die Textsätze: nur die Werte, so wie die Anwendung sie zeigt (nicht die Kennungen).
function textsaetze() {
  const t = {};
  for (const d of fs.readdirSync(path.join(REPO, 'tools')).filter((x) => /^textsatz-.+-modul\.json$/.test(x))) {
    const j = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', d), 'utf8'));
    const werte = [];
    (function sammeln(o) { for (const v of Object.values(o)) { if (typeof v === 'string') werte.push(v); else if (v && typeof v === 'object') sammeln(v); } })(j);
    t['tools/' + d] = werte.join('\n');
  }
  return t;
}

test('[Außentexte·ohne Modulzahl] kein Textsatz der Anwendung nennt eine Zahl von Bereichen, Sektoren, Situationen oder Sichten', () => {
  const t = textsaetze();
  // Vorbedingung: die zwei gemeinsamen Textsätze immer; die Pro-Textsätze, wo sie im Stand liegen (im öffentlichen Stand fehlen sie).
  const pro = ['de-pro', 'en-pro'].filter((s) => fs.existsSync(path.join(REPO, 'tools', 'textsatz-' + s + '-modul.json')));
  assert.ok(['de', 'en', ...pro].every((s) => t['tools/textsatz-' + s + '-modul.json']), 'Vorbedingung: jeder Textsatz im Stand gelesen');
  assert.deepEqual(funde(t), []);
});

test('[Außentexte·ohne Modulzahl·Rot-Beweis] der Textsatz-Wortlaut vor dem 08.11.2026 fällt', () => {
  const t = textsaetze();
  const alt = {
    de: t['tools/textsatz-de-modul.json'].replace('Zunächst sind alle Bereiche ausgewählt.', 'Zunächst sind alle zwölf Bereiche ausgewählt.'),
    en: t['tools/textsatz-en-modul.json'].replace('At first, all areas are selected.', 'At first, all twelve areas are selected.'),
  };
  assert.equal(funde(alt).length, 2, funde(alt).join('\n'));
});

test('[Außentexte·ohne Modulzahl] die Stellen, die früher eine Zahl trugen, nennen den Weg zum Nachsehen', () => {
  const t = lesen();
  for (const d of ['FAQ.md', 'INTEROPERABILITY.md', 'docs/pruefebene.md', 'docs/konformitaet-quellen.md']) {
    assert.ok(t[d].includes('tools/axe-sichten.json'), d + ' nennt tools/axe-sichten.json');
  }
  assert.ok(t['DOCS.md'].includes('bereiche/bereiche.json'), 'DOCS.md nennt bereiche/bereiche.json');
});

test('[Außentexte·ohne Modulzahl·Rot-Beweis] die Wortlaute vor dem 08.11.2026 fallen, eine datierte Zahl nicht', () => {
  const alt = {
    'FAQ.md': 'mit axe-core über 38 Sichten der Hauptanwendung und\n16 der Lese-App',
    'DOCS.md': 'Import-Formate, die 13 Lebensbereiche einer Bürgerin.',
    'funding.json': '"People keep the records of their own life across fourteen areas, encrypted"',
    'docs/konformitaet-quellen.md': '**38 Sichten gescannt, 0 Violations** (Welcome · Zuhause · 13 Sektoren · 10 Situationen)',
    'x.md': 'über alle 38 gemessenen Sichten',
  };
  assert.equal(funde(alt).length, 7, funde(alt).join('\n'));
  assert.deepEqual(funde({ 'a.md': 'Gemessen am 01.10.2026 trug Privat damals 13 Bereiche.' }), []);
});

test('[Außentexte·ohne Modulzahl·Gegenbeispiel] ausgenommen sind nur die prioritären Kategorien, sonst bleibt jede Zahl rot', () => {
  assert.deepEqual(funde({ 'a.md': 'in drei prioritären Kategorien von Gesundheitsdaten' }), []);
  assert.equal(funde({ 'b.md': 'in drei prioritären Bereichen des Depots' }).length, 1, 'priorität vor einem anderen Substantiv bleibt rot');
  assert.equal(funde({ 'c.md': 'in drei Kategorien und zwölf Sektoren' }).length, 2, 'eine Zahl vor Kategorien ohne prioritär bleibt rot');
});
