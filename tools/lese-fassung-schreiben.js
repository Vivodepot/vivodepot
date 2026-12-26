#!/usr/bin/env node
'use strict';
/* ═════════════════════════════════════════════════════════════════
   lese-fassung-schreiben.js — die Fassung der Lese-App aus dem Kern (22.11.2026)
   ─────────────────────────────────────────────────────────────────
   Die Lese-App nannte ihre Fassung nirgends. Wer bei einer Rückfrage sagen sollte, welche er hat, konnte es nicht. Die Lese-App
   wird mit dem Kern ausgeliefert, also trägt sie dessen Fassung: der öffentliche Name ist BUILD_VERSION und die Nummer aus
   SCHALEN_STAND (wie die Tags des öffentlichen Stands, v1.0.1070), dazu BUILD_DATUM. Dieses Werkzeug liest die drei Konstanten
   aus vivodepot.html und schreibt die Region LESE-FASSUNG in vivodepot-lesen.html. landung-vorbereiten fährt es in Phase 1
   (REGENERIER_SCHRITTE), so zieht der Zugkopf die Region mit SCHALEN_STAND nach.
     node tools/lese-fassung-schreiben.js               schreibt
     node tools/lese-fassung-schreiben.js --check       prüft, schreibt nichts; Exit 1 bei Abweichung
     --depot <pfad>                                     Wurzel der beiden Dateien (Standard: das Repo)
   Probe: tests/lese-app-benutzbarkeit-launch.test.js (M-2)
   Zweite Region LESE-GRENZEN (30.11.2026, Befund „Lese-App weist großes Depot ab“): die Grenze einer Depot-Datei
   (SICHERUNG_DATEI_MAX_BYTES) aus dem Kern, als Zahl eingesetzt vor dem PDF-Anhang-Leser, der Anhang- und Eingangsgrenze daraus
   ableitet. Was der Kern öffnet, öffnet die Lese-App; keine zweite Zahl von Hand. Probe: tests/einlesen-stoerfall.test.js
   [Einlesen·Lese-App·Depot-Grenze].
   ═════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const BEGIN = '/* LESE-FASSUNG:BEGIN — generierter Bereich (tools/lese-fassung-schreiben.js); Quelle: vivodepot.html BUILD_VERSION, SCHALEN_STAND, BUILD_DATUM */';
const END = '/* LESE-FASSUNG:END */';
const ANKER = 'function herkunftsortHTML() {';
const G_BEGIN = '/* LESE-GRENZEN:BEGIN — generierter Bereich (tools/lese-fassung-schreiben.js); Quelle: vivodepot.html SICHERUNG_DATEI_MAX_BYTES */';
const G_END = '/* LESE-GRENZEN:END */';
const G_ANKER = '/* ══ PDF-ANHANG-LESER-BLOCK';

function konstante(kern, name) {
  const m = new RegExp("^const " + name + " = '([^']+)';", 'm').exec(kern);
  if (!m) throw new Error('[lese-fassung] ' + name + ' nicht gefunden in vivodepot.html');
  return m[1];
}

/* Aus dem Kerntext die Fassung, wie die Lese-App sie zeigt. */
function fassungAusKern(kern) {
  const version = konstante(kern, 'BUILD_VERSION');
  const stand = konstante(kern, 'SCHALEN_STAND');
  const datum = konstante(kern, 'BUILD_DATUM');
  const nummer = /^v(\d+)$/.exec(stand);
  if (!nummer) throw new Error('[lese-fassung] SCHALEN_STAND hat nicht die Form vNNNN: ' + stand);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new Error('[lese-fassung] BUILD_DATUM hat nicht die Form JJJJ-MM-TT: ' + datum);
  return { name: version + '.' + nummer[1], datum, stand };
}

/* Die Grenze einer Depot-Datei, wie der Kern sie rechnet: MAPPE_GESAMT_HARTE_GRENZE_BYTES mal dem Faktor in SICHERUNG_DATEI_MAX_BYTES. */
function sicherungsGrenzeAusKern(kern) {
  const m = /^const MAPPE_GESAMT_HARTE_GRENZE_BYTES = (\d+) \* 1024 \* 1024;/m.exec(kern);
  const f = /^const SICHERUNG_DATEI_MAX_BYTES = MAPPE_GESAMT_HARTE_GRENZE_BYTES \* (\d+);/m.exec(kern);
  if (!m || !f) throw new Error('[lese-fassung] MAPPE_GESAMT_HARTE_GRENZE_BYTES oder SICHERUNG_DATEI_MAX_BYTES nicht in der erwarteten Form in vivodepot.html');
  return Number(m[1]) * 1024 * 1024 * Number(f[1]);
}
function grenzenBlockErzeugen(bytes) {
  return G_BEGIN + '\nconst SICHERUNG_DATEI_MAX_BYTES = ' + bytes + ';\n' + G_END;
}

function blockErzeugen(f) {
  return BEGIN + '\nconst LESE_FASSUNG = Object.freeze({ name: ' + JSON.stringify(f.name) + ', datum: ' + JSON.stringify(f.datum) + ' });\n'
    + 'const SCHALEN_STAND = ' + JSON.stringify(f.stand) + ';\n' + END;   // read by the PDF part that the reader takes from the main file: /Creator of every PDF (U2-ADR-476, 3)
}

function blockFinden(text, begin = BEGIN, end = END) {
  const a = text.indexOf(begin);
  if (a < 0) return null;
  const e = text.indexOf(end, a);
  if (e < 0) throw new Error('[lese-fassung] ' + begin.slice(3, 30) + ' ohne END');
  return { start: a, ende: e + end.length, text: text.slice(a, e + end.length) };
}

function einsetzen(text, block, begin = BEGIN, end = END, anker = ANKER) {
  const b = blockFinden(text, begin, end);
  if (b) return text.slice(0, b.start) + block + text.slice(b.ende);
  const i = text.indexOf(anker);
  if (i < 0) throw new Error('[lese-fassung] Anker fehlt in vivodepot-lesen.html: ' + anker);
  return text.slice(0, i) + block + '\n' + text.slice(i);
}

function main(argv) {
  const pruefen = argv.includes('--check');
  const i = argv.indexOf('--depot');
  const depot = i >= 0 ? path.resolve(argv[i + 1]) : REPO;
  const kern = fs.readFileSync(path.join(depot, 'vivodepot.html'), 'utf8');
  const pfad = path.join(depot, 'vivodepot-lesen.html');
  const text = fs.readFileSync(pfad, 'utf8');
  const block = blockErzeugen(fassungAusKern(kern));
  const gBlock = grenzenBlockErzeugen(sicherungsGrenzeAusKern(kern));
  const b = blockFinden(text);
  const g = blockFinden(text, G_BEGIN, G_END);
  if (b && b.text === block && g && g.text === gBlock) { process.stdout.write('[lese-fassung] vivodepot-lesen.html: gleich\n'); return 0; }
  if (pruefen) {
    const was = (x, blk) => (!x ? 'Region FEHLT' : (x.text === blk ? 'gleich' : 'ABWEICHUNG vom Kern'));
    process.stdout.write('[lese-fassung] vivodepot-lesen.html: LESE-FASSUNG ' + was(b, block) + ', LESE-GRENZEN ' + was(g, gBlock) + ' — node tools/lese-fassung-schreiben.js\n');
    return 1;
  }
  const neu = einsetzen(einsetzen(text, block), gBlock, G_BEGIN, G_END, G_ANKER);
  fs.writeFileSync(pfad, neu, 'utf8');
  process.stdout.write('[lese-fassung] vivodepot-lesen.html: ' + (b && g ? 'erneuert' : 'eingesetzt') + '\n');
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { BEGIN, END, ANKER, fassungAusKern, blockErzeugen, blockFinden, einsetzen, main };
