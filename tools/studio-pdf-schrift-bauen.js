#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   studio-pdf-schrift-bauen.js — die PDF-Schrift des Studios (Studio-Schritt 5, 12.11.2026)
   ────────────────────────────────────────────────────────────────────────────
   Das Studio gibt eine Vorlage auch als lesbares PDF aus (jsPDF, byte-gleiche Kopie des Kern-Blocks). Damit Umlaute und jedes
   Zeichen der Beschriftungen in einer eingebetteten Schrift stehen, trägt das Studio die Inter-Teilmengen, die auch das
   Ab-Werk-Erscheinungsbild des Kerns für PDF führt: Inter 400 und 700, Stil normal, `pdf: true`.

   QUELLE: tools/erscheinung/erscheinungsbild-dummy-modul.json (dieselben TTF-Zuschnitte, OFL-1.1). In vivodepot-studio.html steht die
   Region leer; der Fertigungsschritt (tools/lib/studio-fertigen.js, schriftEinsetzen) setzt beide Schnitte beim Bau ein. Mit `pflicht`
   geht kein Studio ohne sie hinaus.

     node tools/studio-pdf-schrift-bauen.js                 leert die Region STUDIO-PDF-SCHRIFT in vivodepot-studio.html
     node tools/studio-pdf-schrift-bauen.js --check         schreibt nichts, Exit 1, wenn sie nicht leer ist oder das Modul die Schnitte nicht trägt
     node tools/studio-pdf-schrift-bauen.js --dokument <pfad> [--check]   gegen eine andere Studio-Datei
   Probe: tests/studio-vorlage-pdf-und-questionnaire.test.js ([Studio·PDF-Schrift]).
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const STUDIO = path.join(REPO, 'vivodepot-studio.html');
const QUELLE = path.join(__dirname, 'erscheinung', 'erscheinungsbild-dummy-modul.json');
const QUELLE_IM_ORDNER = path.join('erscheinung', 'erscheinungsbild-dummy-modul.json');   // relativ zum Modulordner
const BEGIN = '/* STUDIO-PDF-SCHRIFT:BEGIN — eingesetzt von tools/lib/studio-fertigen.js aus dem Erscheinungsbild-Modul; in der Quelldatei leer */';
const LEER = 'const STUDIO_PDF_SCHRIFTEN = [];';
const ENDE = '/* STUDIO-PDF-SCHRIFT:END */';

/* Die zwei Schnitte, die das Studio-PDF setzt: normal und fett. */
function schnitte(modul) {
  const pdf = (modul.schriften || []).filter((s) => s.pdf === true && s.familie === 'Inter' && s.stil === 'normal' && typeof s.ttf === 'string');
  const nach = (gewicht) => pdf.find((s) => Number(s.gewicht) === gewicht);
  const aus = [['normal', nach(400)], ['bold', nach(700)]];
  for (const [art, s] of aus) if (!s) throw new Error('studio-pdf-schrift: Inter ' + art + ' mit pdf:true fehlt in ' + path.basename(QUELLE));
  return aus.map(([art, s]) => ({ familie: 'Inter', art, lizenz: s.lizenz, ttf: s.ttf }));
}

function region(modul) {
  return [
    BEGIN,
    'const STUDIO_PDF_SCHRIFTEN = ' + JSON.stringify(schnitte(modul)) + ';',
    ENDE,
  ].join('\n');
}

const LEERE_REGION = [BEGIN, LEER, ENDE].join('\n');
/* Setzt die Schnitte in die leere Region. Ohne leere Region (ältere Quelle, Erzeugnis) bleibt der Text, wie er ist; ohne Modul bricht
   `pflicht` ab, sonst bleibt die Region leer und das PDF setzt in der Grundschrift. */
function schriftEinsetzen(text, opt) {
  const o = opt || {};
  if (!text.includes(LEERE_REGION)) return text;
  const quelle = o.ordner ? path.join(o.ordner, QUELLE_IM_ORDNER) : QUELLE;
  if (!o.modul && !fs.existsSync(quelle)) {
    if (o.pflicht) throw new Error('studio-pdf-schrift: ' + QUELLE_IM_ORDNER + ' fehlt — das Studio geht ohne seine PDF-Schrift nicht hinaus.');
    return text;
  }
  return regionErsetzen(text, region(o.modul || JSON.parse(fs.readFileSync(quelle, 'utf8'))), 'Studio');
}

function regionErsetzen(quelle, neu, datei) {
  const a = quelle.indexOf(BEGIN), b = quelle.indexOf(ENDE);
  if (a < 0 || b < a) throw new Error('studio-pdf-schrift: Region STUDIO-PDF-SCHRIFT fehlt in ' + datei);
  return quelle.slice(0, a) + neu + quelle.slice(b + ENDE.length);
}

function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const ziel = arg('--dokument') ? path.resolve(arg('--dokument')) : STUDIO;
  const modul = JSON.parse(fs.readFileSync(QUELLE, 'utf8'));
  const alt = fs.readFileSync(ziel, 'utf8');
  schnitte(modul);   // wirft, wenn dem Modul ein Schnitt fehlt
  const neu = regionErsetzen(alt, LEERE_REGION, path.basename(ziel));
  if (argv.includes('--check')) {
    if (neu !== alt) { console.error('[studio-pdf-schrift] Drift in ' + path.basename(ziel) + ' — node tools/studio-pdf-schrift-bauen.js'); return 1; }
    console.log('[studio-pdf-schrift] ok');
    return 0;
  }
  if (neu !== alt) fs.writeFileSync(ziel, neu);
  console.log('[studio-pdf-schrift] ' + (neu !== alt ? 'geschrieben' : 'unverändert') + ': ' + path.basename(ziel));
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { BEGIN, ENDE, LEERE_REGION, QUELLE_IM_ORDNER, schriftEinsetzen, region, schnitte, regionErsetzen, QUELLE, STUDIO };
