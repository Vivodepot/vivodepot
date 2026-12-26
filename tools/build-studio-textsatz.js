#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════
   build-studio-textsatz.js — Rezept-Hilfe: die Studio-Textsatz-Module eines Produkts sammeln (seit 19.12.2026)
   ───────────────────────────────────────────────────────────
   Bis 19.12.2026 backte dieses Werkzeug die Texte der Studio-Module in die Region STUDIO-TEXTSATZ von vivodepot-studio.html.
   Seitdem liest das Studio seine Texte zur Laufzeit aus den Modulen ab Werk (`await abWerkBereit()`, dann
   `abWerkModule('textsatz')`, nur Kennungen „studio:…“). Dieses Werkzeug schreibt darum nicht mehr in den Kern.
   Es sammelt nur die Studio-Textsatz-Module aus tools/ (`textsatz-<sprache>-studio-modul.json`) in Rezept-Reihenfolge
   (Quellsprache zuerst, dann nach Sprache), für den Produktbau und für Proben.
   Eine neue Sprache des Studios entsteht so als eine neue Datei, ohne Eingriff in den Kern.

   Aufruf: node tools/build-studio-textsatz.js          → nennt die gesammelten Module (Sprache, Zahl der Texte)
           node tools/build-studio-textsatz.js --json   → die Module als JSON-Liste auf stdout
   ═══════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const ORDNER = path.join(__dirname);
const DATEI = /^textsatz-[a-z]+(?:-[a-z]+)?-studio-modul\.json$/;
const QUELLSPRACHE = 'de';

/* Ein Studio-Textsatz-Modul erkennt sich an der eigenen Signatur: modulTyp textsatz, eine Sprache, und jede Kennung beginnt mit
   „studio:“. Der Textsatz der Haupt-App (tools/textsatz-<sprache>-modul.json) trägt keine solche Kennung und zählt nicht. */
function istStudioTextsatz(m) {
  if (!m || m.modulTyp !== 'textsatz' || typeof m.sprache !== 'string' || !m.sprache || !m.texte || typeof m.texte !== 'object') return false;
  const k = Object.keys(m.texte);
  return k.length > 0 && k.every((x) => /^studio:/.test(x));
}
function _eintraege(ordner) {
  return fs.readdirSync(ordner).filter((n) => DATEI.test(n)).sort()
    .map((n) => ({ pfad: path.join(ordner, n), modul: JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8')) }))
    .filter((e) => istStudioTextsatz(e.modul))
    .sort((a, b) => _reihe(a.modul, b.modul));
}
const _reihe = (x, y) => (x.sprache === y.sprache ? 0 : x.sprache === QUELLSPRACHE ? -1 : y.sprache === QUELLSPRACHE ? 1 : x.sprache < y.sprache ? -1 : 1);
function studioModule(ordner = ORDNER) { return _eintraege(ordner).map((e) => e.modul); }
/* Die Dateien dazu, für die Moduldateien des Studios (tools/lib/vier-produkte.js, modulDateienFuer('studio')). */
function studioModulDateien(ordner = ORDNER) { return _eintraege(ordner).map((e) => e.pfad); }

function main() {
  const module = studioModule();
  if (process.argv.includes('--json')) { process.stdout.write(JSON.stringify(module) + '\n'); return; }
  console.log('build-studio-textsatz: ' + module.map((m) => m.sprache + ' ' + Object.keys(m.texte).length).join(', '));
}

if (require.main === module) main();
module.exports = { studioModule, studioModulDateien, istStudioTextsatz, DATEI, QUELLSPRACHE };
