#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════
   build-studio-textsatz.js — die Oberflächentexte des Studios aus den Textsatz-Modulen (02.12.2026)
   ───────────────────────────────────────────────────────────
   Quelle sind die Studio-Module in tools/ (`textsatz-<sprache>-studio-modul.json`, Muster wie die Pro-Module); die Sprache
   steht im Modul (`sprache`), nicht im Code. Das Studio ist eine einzelne Datei ohne Netz, darum werden die Texte aller
   Studio-Module in die Region STUDIO-TEXTSATZ von vivodepot-studio.html gebacken (wie BEREICHE durch build-bereiche.js).
   Eine neue Sprache des Studios entsteht so als eine neue Datei: textsatz-<x>-studio-modul.json, dann dieses Werkzeug.
   Fehlt einer Sprache ein Text, zeigt das Studio den der Quellsprache (`T()` in vivodepot-studio.html).

   Aufruf: node tools/build-studio-textsatz.js           → schreibt die Region
           node tools/build-studio-textsatz.js --check   → Ausgang 1 bei Drift
   ═══════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const STUDIO = path.join(REPO, 'vivodepot-studio.html');
const ORDNER = path.join(REPO, 'tools');
const DATEI = /^textsatz-[a-z]+(?:-[a-z]+)?-studio-modul\.json$/;
const BEGIN = '/* STUDIO-TEXTSATZ:BEGIN — generierter Bereich (tools/build-studio-textsatz.js); Quelle: tools/textsatz-<sprache>-studio-modul.json */';
const ENDE = '/* STUDIO-TEXTSATZ:END */';

function studioModule(ordner = ORDNER) {
  return fs.readdirSync(ordner).filter((n) => DATEI.test(n)).sort()
    .map((n) => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8')))
    .filter((m) => m && m.modulTyp === 'textsatz' && typeof m.sprache === 'string' && m.sprache && m.texte && typeof m.texte === 'object')
    .sort((x, y) => (x.sprache < y.sprache ? -1 : x.sprache > y.sprache ? 1 : 0));
}

// Nur Zeichenketten mit Kennung `studio:…`; was das Modul sonst trägt, kommt nicht ins Studio.
function region(module = studioModule()) {
  const zeilen = module.map((m) => {
    const t = Object.fromEntries(Object.keys(m.texte).filter((k) => /^studio:/.test(k) && typeof m.texte[k] === 'string').sort()
      .map((k) => [k, m.texte[k]]));
    return '  ' + JSON.stringify(m.sprache) + ': Object.freeze(' + JSON.stringify(t) + '),';
  });
  return [BEGIN,
    '/* Die Oberflächentexte des Studios je Sprache, aus den Studio-Textsatz-Modulen; Anzeige, nie Vergleich. */',
    'const STUDIO_TEXTE = Object.freeze({', ...zeilen, '});', ENDE].join('\n');
}

function regionErsetzen(quelle, neu) {
  const a = quelle.indexOf(BEGIN), e = quelle.indexOf(ENDE);
  if (a < 0 || e < a) throw new Error('build-studio-textsatz: Region STUDIO-TEXTSATZ fehlt in vivodepot-studio.html');
  return quelle.slice(0, a) + neu + quelle.slice(e + ENDE.length);
}

function main() {
  const check = process.argv.includes('--check');
  const q = fs.readFileSync(STUDIO, 'utf8');
  const neu = regionErsetzen(q, region());
  if (check) {
    if (neu !== q) { console.error('build-studio-textsatz: DRIFT — vivodepot-studio.html (STUDIO-TEXTSATZ-Region)\n  Abhilfe: node tools/build-studio-textsatz.js'); process.exitCode = 1; return; }
    console.log('build-studio-textsatz: kein Drift — ' + studioModule().map((m) => m.sprache).join(', '));
    return;
  }
  if (neu !== q) fs.writeFileSync(STUDIO, neu);
  console.log('build-studio-textsatz: ' + (neu !== q ? 'geschrieben' : 'unverändert') + ' — ' + studioModule().map((m) => m.sprache + ' ' + Object.keys(m.texte).length).join(', '));
}

if (require.main === module) main();
module.exports = { studioModule, region, regionErsetzen, BEGIN, ENDE, DATEI };
