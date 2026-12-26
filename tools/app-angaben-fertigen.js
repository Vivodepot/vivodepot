#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   app-angaben-fertigen.js — Manifeste und Firefox-Erweiterung mit Namen, Farben und Icons schreiben (22.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Die Dateien im Repo tragen leere Plätze (tools/lib/app-angaben.js). Wer eine davon von Hand braucht, schreibt sie hiermit:

     node tools/app-angaben-fertigen.js --firefox <ordner>              der Ordner für „Temporäres Add-on laden…"
     node tools/app-angaben-fertigen.js --datei <quelle> --aus <ziel>   eine Seite oder ein manifest.webmanifest

   Probe: tests/app-angaben-aus-modulen.test.js
   ════════════════════════════════════════════════════════════════════════════ */
const path = require('node:path');
const A = require('./lib/app-angaben.js');

function main(argv) {
  const wert = (n) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : null; };
  const firefox = wert('--firefox'), datei = wert('--datei'), aus = wert('--aus');
  if (firefox) { A.erweiterungSchreiben(firefox); process.stdout.write('Firefox-Erweiterung geschrieben: ' + firefox + '\n'); return 0; }
  if (datei && aus && datei !== aus) { A.gefertigtKopieren(datei, aus); process.stdout.write('geschrieben: ' + aus + '\n'); return 0; }
  process.stderr.write('app-angaben-fertigen: --firefox <ordner> oder --datei <quelle> --aus <ziel>\n');
  return 2;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.stderr.write('app-angaben-fertigen: ABBRUCH — ' + e.message + '\n'); process.exitCode = 1; }
}
module.exports = { main };
