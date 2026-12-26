#!/usr/bin/env node
'use strict';
/* ═════════════════════════════════════════════════════════════════
   build-shl-teile.js — die SHL-Verschlüsselung des Kerns im Studio
   ─────────────────────────────────────────────────────────────────
   Das Studio legt ein signiertes Bündel über dieselbe Ablage ab wie „Sicher weitergeben“ im Kern (Nachtrag U2-ADR-183 vom
   30.11.2026): als FHIR Binary in einem JWE (RFC 7516, dir/A256GCM), Link nach SMART Health Links mit der Abholseite davor.
   Damit Studio und Kern dieselbe Datei und denselben Link bauen, nutzen beide dieselben Quelldateien: crypto/health-link.js (Schlüssel, Datei,
   Link) und transfers/link-address.js (Adresse, Rückgabe-Text der Ablage). Der Bau setzt sie ein (tools/lib/source-files.js, 23.12.2026).

   WÖRTLICH, NICHT NACHGEBAUT bleibt allein die Verschlüsselung selbst, die der Kern auch für sein Verzeichnis nutzt: VERZEICHNIS_JWE_TYP und
   _jweCompactDir, im Bereich LINK-PARTS, uneingerückt, weil der Hüllen-Prüfer (tools/krypto-block-propagation-pruefen.js, Soll-Liste
   tools/krypto-huelle-soll.json) den Körper byte-genau mit dem Kern vergleicht. Die Hilfen _jwsB64u* stehen im Studio schon auf oberster Ebene.
   Die Adressen von Ablage, Abholseite und „Freigabe zurücknehmen“ kommen aus der Marken-Stelle des Studios (markeAdresseOderNull); die Werte dort
   müssen denen der Marke Vivodepot gleichen (tools/marken/vivodepot-marke.json, Feld adressen), sonst Drift.

   Aufruf:
     node tools/build-shl-teile.js            → schreibt den Bereich
     node tools/build-shl-teile.js --check    → schreibt nichts, meldet Drift (Exit 1)
     node tools/build-shl-teile.js --generator <pfad>   → --check gegen EINE Kopie
   Proben: „[SHL·Studio·Quelle]“ und „[SHL·Studio·Hülle]“.
   ═════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const GENERATOR = path.join(REPO, 'vivodepot-studio.html');
const MARKE = path.join(REPO, 'tools', 'marken', 'vivodepot-marke.json');
const STUDIO_BRANDING = path.join(REPO, 'tools', 'studio-branding-modul.json');

const BEGIN = '/* LINK-PARTS:BEGIN — generated (tools/build-shl-teile.js); source: vivodepot.html _jweCompactDir */';
const ENDE = '/* LINK-PARTS:END */';

function einmal(quelle, anker) {
  const a = quelle.indexOf(anker);
  if (a < 0) throw new Error('Anker nicht gefunden: ' + anker.slice(0, 60));
  if (quelle.indexOf(anker, a + 1) >= 0) throw new Error('Anker mehrdeutig: ' + anker.slice(0, 60));
  return a;
}
/* Eine Zeile ab dem Anker (Konstante). */
function zeile(quelle, anker) {
  const a = einmal(quelle, '\n' + anker) + 1;
  return quelle.slice(a, quelle.indexOf('\n', a));
}
/* Eine Funktion vom Kopf bis zur schließenden Klammer, gezählt wie im Hüllen-Prüfer (funktionsKoerper). */
function funktion(quelle, kopf) {
  const a = einmal(quelle, '\n' + kopf) + 1;
  let i = quelle.indexOf('{', a) + 1, tiefe = 1;
  while (tiefe > 0 && i < quelle.length) {
    if (quelle[i] === '{') tiefe++;
    else if (quelle[i] === '}') tiefe--;
    i++;
  }
  if (tiefe !== 0) throw new Error('Funktion nicht geschlossen: ' + kopf);
  return quelle.slice(a, i);
}
const SHL_MARKEN = Object.freeze(['shlAblage', 'shlAbholen', 'shlZuruecknehmen']);
/* Das Branding-Modul des Studios (`studio`, geparst) trägt dieselben drei Adressen wie das Marken-Modul Vivodepot (`modul`, geparst);
   weicht eine ab, ist das Drift (Liste der Abweichungen). Bis 19.12.2026 stand die Studio-Seite als MARKEN_ADRESSEN im Studio-Kern. */
function markenAbweichungen(modul, studio) {
  const soll = (modul && modul.adressen) || {};
  const ist = (studio && studio.adressen) || {};
  return SHL_MARKEN.filter((s) => typeof ist[s] !== 'string' || soll[s] !== ist[s]);
}

function shlTeileAusKern(k) {
  return { stuecke: [zeile(k, 'const VERZEICHNIS_JWE_TYP = '), funktion(k, 'async function _jweCompactDir(')] };
}

function studioRegion(t) {
  return [
    BEGIN,
    '/* Word for word from vivodepot.html: do not edit, do not indent; the check of the crypto functions compares the bodies byte by byte. The link itself',
    '   comes from crypto/health-link.js and transfers/link-address.js, the same files as in the kernel. */',
    'const ENCRYPT_DIRECT = (function () {',
    ...t.stuecke,
    'return _jweCompactDir;',
    '})();',
    ENDE,
  ].join('\n');
}

function regionErsetzen(quelle, neu, datei) {
  const a = quelle.indexOf(BEGIN), b = quelle.indexOf(ENDE);
  if (a < 0 || b < 0) throw new Error('LINK-PARTS-Marker fehlen in ' + datei);
  return quelle.slice(0, a) + neu + quelle.slice(b + ENDE.length);
}

function main() {
  const check = process.argv.includes('--check');
  const iG = process.argv.indexOf('--generator');
  const ziel = iG >= 0 && process.argv[iG + 1] ? path.resolve(process.argv[iG + 1]) : GENERATOR;
  const kern = fs.readFileSync(KERN, 'utf8');
  const region = studioRegion(shlTeileAusKern(kern));
  const q = fs.readFileSync(ziel, 'utf8');
  const ab = markenAbweichungen(JSON.parse(fs.readFileSync(MARKE, 'utf8')), JSON.parse(fs.readFileSync(STUDIO_BRANDING, 'utf8')));
  if (ab.length) {
    console.error('build-shl-teile: DRIFT — das Branding-Modul des Studios (' + path.relative(REPO, STUDIO_BRANDING) + ') weicht von der Marke ab: ' + ab.join(', '));
    console.error('  Abhilfe: dieselben Adressen wie im Feld adressen von tools/marken/vivodepot-marke.json eintragen');
    process.exit(1);
  }
  const neu = regionErsetzen(q, region, path.basename(ziel));
  if (neu === q) { console.log('build-shl-teile: kein Drift in ' + path.basename(ziel) + ' — die Verschlüsselung ist dieselbe.'); return; }
  if (check || iG >= 0) {
    console.error('build-shl-teile: DRIFT — ' + path.basename(ziel) + ' (LINK-PARTS-Bereich)');
    console.error('  Abhilfe: node tools/build-shl-teile.js');
    process.exit(1);
  }
  fs.writeFileSync(ziel, neu);
  console.log('build-shl-teile: Bereich geschrieben in ' + path.basename(ziel) + ' (' + region.split('\n').length + ' Zeilen).');
}

if (require.main === module) main();
module.exports = { shlTeileAusKern, studioRegion, markenAbweichungen, SHL_MARKEN, regionErsetzen, BEGIN, ENDE, GENERATOR, KERN, MARKE, STUDIO_BRANDING };
