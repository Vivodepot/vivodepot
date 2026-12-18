#!/usr/bin/env node
'use strict';
/* ═════════════════════════════════════════════════════════════════
   build-shl-teile.js — die SHL-Verschlüsselung des Kerns im Studio
   ─────────────────────────────────────────────────────────────────
   Das Studio legt ein signiertes Bündel über dieselbe Ablage ab wie „Sicher weitergeben“ im Kern (Nachtrag U2-ADR-183 vom
   30.11.2026): als FHIR Binary in einem JWE (RFC 7516, dir/A256GCM), Link nach SMART Health Links mit der Abholseite davor.
   Damit Studio und Kern dieselbe Datei und denselben Link bauen, verschlüsselt das Studio mit dem Quelltext des Kerns.

   WÖRTLICH, NICHT NACHGEBAUT — dasselbe Muster wie tools/build-qr-teile.js: der Bereich SHL-TEILE im Studio ist aus
   vivodepot.html erzeugt. Mit:
     · VERZEICHNIS_JWE_TYP, SHL_URI_PRAEFIX, SHL_STANDARD_TTL_SEK — die Konstanten, die die Funktionen lesen,
     · _jweCompactDir, _eigenerWert, SHL_FREIGABEWEGE/shlFreigabeweg, _shlTeile — Schlüssel je Link, Nonce je Datei, Verschlüsselung,
     · AUSZUG_INHALTSTYPEN, _auszugInhaltstyp, _bytesAlsBase64, auszugLinkTeile — die Datei als FHIR Binary,
     · shlAblageUrlPruefen, der Rückgabe-Text der Ablage (ablageRueckgabeLesen, shlLinkAusRueckgabe), shlUriBauen,
       shlLinkMitAbholseite — der Link,
     · die Adressen von Ablage, Abholseite und „Freigabe zurücknehmen“ als Verweis auf MARKEN_ADRESSEN des Studios (eine
       Marken-Stelle je Datei, tools/marken-adressen-pruefen.js); die Werte dort müssen denen der Marke Vivodepot gleichen
       (tools/marken/vivodepot-marke.json, Feld adressen; der Kern trägt seit 13.12.2026 keine Adresse mehr), sonst Drift.
   Die Hilfen _jwsB64u* stehen im Studio schon auf oberster Ebene, byte-gleich zum Kern; sie werden nicht verdoppelt.
   _eigenerWert steht im Studio nur gekapselt (Bereich EINLASS-REGELN) und kommt darum wörtlich mit.
   NICHT EINGERÜCKT: der Hüllen-Prüfer (tools/krypto-block-propagation-pruefen.js, Soll-Liste tools/krypto-huelle-soll.json)
   vergleicht die Körper von _jweCompactDir und _shlTeile byte-genau mit dem Kern. Gekapselt: erreichbar allein über
   `KERN_SHL_TEILE`, damit keine Kennung des Studios überschrieben wird.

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

const BEGIN = '/* SHL-TEILE:BEGIN — generierter Bereich (tools/build-shl-teile.js); Quelle: vivodepot.html _jweCompactDir, _shlTeile, auszugLinkTeile, shlUriBauen */';
const ENDE = '/* SHL-TEILE:END */';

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
/* Ein Block vom Anker bis einschließlich der Endzeichenfolge. */
function block(quelle, von, bis) {
  const a = einmal(quelle, '\n' + von) + 1;
  const b = quelle.indexOf(bis, a);
  if (b < 0) throw new Error('Endanker nicht gefunden: ' + bis.slice(0, 60));
  return quelle.slice(a, b + bis.length);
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
function marke(quelle, schluessel, wo = 'im Studio') {
  const a = einmal(quelle, '\nconst MARKEN_ADRESSEN = Object.freeze({');
  const m = new RegExp('\\n  ' + schluessel + ": '(https://[^']+)'").exec(quelle.slice(a, quelle.indexOf('\n});', a)));
  if (!m) throw new Error('MARKEN_ADRESSEN.' + schluessel + ' fehlt ' + wo);
  return m[1];
}
const SHL_MARKEN = Object.freeze(['shlAblage', 'shlAbholen', 'shlZuruecknehmen']);
/* Die Studio-Marken-Stelle trägt dieselben drei Adressen wie das Marken-Modul Vivodepot (`modul`, geparst); weicht eine ab,
   ist das Drift (Liste der Abweichungen). */
function markenAbweichungen(modul, studio) {
  const soll = (modul && modul.adressen) || {};
  return SHL_MARKEN.filter((s) => soll[s] !== marke(studio, s));
}

function shlTeileAusKern(k) {
  return {
    stuecke: [
      zeile(k, 'const VERZEICHNIS_JWE_TYP = '),
      zeile(k, 'const SHL_URI_PRAEFIX = '),
      zeile(k, 'const SHL_STANDARD_TTL_SEK = '),
      funktion(k, 'async function _jweCompactDir('),
      block(k, 'const SHL_FREIGABEWEGE = Object.freeze({', "const SHL_FREIGABEWEG_STANDARD = 'direkt';"),
      funktion(k, 'function _eigenerWert('),
      funktion(k, 'function shlFreigabeweg('),
      funktion(k, 'async function _shlTeile('),
      block(k, 'const AUSZUG_INHALTSTYPEN = ', ']);'),
      funktion(k, 'function _auszugInhaltstyp('),
      funktion(k, 'function _bytesAlsBase64('),
      funktion(k, 'async function auszugLinkTeile('),
      funktion(k, 'function shlAblageUrlPruefen('),
      zeile(k, 'const ABLAGE_RUECKGABE_PRAEFIX = '),
      zeile(k, 'const ABLAGE_LOESCH_ZEICHEN = '),
      funktion(k, 'function _ablageLoeschCodeGueltig('),
      funktion(k, 'function ablageRueckgabeLesen('),
      funktion(k, 'function shlLinkAusRueckgabe('),
      funktion(k, 'function shlUriBauen('),
      funktion(k, 'function shlLinkMitAbholseite('),
    ],
  };
}

function studioRegion(t) {
  return [
    BEGIN,
    '/* WÖRTLICH aus vivodepot.html erzeugt — nicht von Hand bearbeiten, nicht einrücken (der Hüllen-Prüfer vergleicht die Körper',
    '   byte-genau mit dem Kern). Das Studio verschlüsselt ein Bündel mit dem Quelltext des Kerns, damit Datei und Link dieselben sind',
    '   wie bei „Sicher weitergeben“. Die Adressen stehen in MARKEN_ADRESSEN des Studios, gleich denen der Marke Vivodepot (tools/marken/vivodepot-marke.json);',
    '   _shlAbholUrl liest im Kern das Marken-Modul, hier die Marken-Stelle des Studios. Erreichbar allein über `KERN_SHL_TEILE`. */',
    'const KERN_SHL_TEILE = (function () {',
    'const SHL_ABLAGE_URL = MARKEN_ADRESSEN.shlAblage;',
    'const SHL_ABHOL_URL = MARKEN_ADRESSEN.shlAbholen;',
    'const SHL_ZURUECKNEHMEN_URL = MARKEN_ADRESSEN.shlZuruecknehmen;',
    'function _shlAbholUrl() { return SHL_ABHOL_URL; }',
    ...t.stuecke,
    'return Object.freeze({ auszugLinkTeile, shlLinkAusRueckgabe, shlLinkMitAbholseite, shlAblageUrlPruefen, SHL_URI_PRAEFIX,',
    '  ABLAGE: SHL_ABLAGE_URL, ABHOLEN: SHL_ABHOL_URL, ZURUECKNEHMEN: SHL_ZURUECKNEHMEN_URL });',
    '})();',
    ENDE,
  ].join('\n');
}

function regionErsetzen(quelle, neu, datei) {
  const a = quelle.indexOf(BEGIN), b = quelle.indexOf(ENDE);
  if (a < 0 || b < 0) throw new Error('SHL-TEILE-Marker fehlen in ' + datei);
  return quelle.slice(0, a) + neu + quelle.slice(b + ENDE.length);
}

function main() {
  const check = process.argv.includes('--check');
  const iG = process.argv.indexOf('--generator');
  const ziel = iG >= 0 && process.argv[iG + 1] ? path.resolve(process.argv[iG + 1]) : GENERATOR;
  const kern = fs.readFileSync(KERN, 'utf8');
  const region = studioRegion(shlTeileAusKern(kern));
  const q = fs.readFileSync(ziel, 'utf8');
  const ab = markenAbweichungen(JSON.parse(fs.readFileSync(MARKE, 'utf8')), q);
  if (ab.length) {
    console.error('build-shl-teile: DRIFT — MARKEN_ADRESSEN in ' + path.basename(ziel) + ' weicht von der Marke ab: ' + ab.join(', '));
    console.error('  Abhilfe: dieselben Adressen wie im Feld adressen von tools/marken/vivodepot-marke.json eintragen');
    process.exit(1);
  }
  const neu = regionErsetzen(q, region, path.basename(ziel));
  if (neu === q) { console.log('build-shl-teile: kein Drift in ' + path.basename(ziel) + ' — die Verschlüsselung ist dieselbe.'); return; }
  if (check || iG >= 0) {
    console.error('build-shl-teile: DRIFT — ' + path.basename(ziel) + ' (SHL-TEILE-Bereich)');
    console.error('  Abhilfe: node tools/build-shl-teile.js');
    process.exit(1);
  }
  fs.writeFileSync(ziel, neu);
  console.log('build-shl-teile: Bereich geschrieben in ' + path.basename(ziel) + ' (' + region.split('\n').length + ' Zeilen).');
}

if (require.main === module) main();
module.exports = { shlTeileAusKern, studioRegion, markenAbweichungen, SHL_MARKEN, regionErsetzen, BEGIN, ENDE, GENERATOR, KERN, MARKE };
