#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════
   build-lese-textsatz.js — die eingebauten Sprachsätze der Lese-App aus Textsatz-Modulen (04.12.2026)
   ───────────────────────────────────────────────────────────
   Vor dem Entschlüsseln kennt die Lese-App keine Datei und darum kein Modul der Datei. Ihre eigene Oberfläche in einer weiteren
   Sprache bringt sie darum eingebacken mit. Quelle sind die Lese-Module in tools/ (`lese-textsatz-<sprache>-modul.json`; der Name
   passt bewusst auf kein Muster der Kern- und Studio-Module `textsatz-<sprache>-…modul.json`, deren Leser ihn sonst mitläsen); die
   Sprache steht im Modul (`sprache`), nicht im Code. Die Regeln der Sprache (sprachkennung, Datumsformat, Trenner) stehen nicht im
   Lese-Modul, sondern im Kern-Modul derselben Sprache (`textsatz-<sprache>-modul.json`, `regeln`): eine Quelle für Kern und Lese-App.
   Hat die Sprache kein Kern-Modul, gelten die `regeln` des Lese-Moduls selbst.

   Geschrieben wird die Region LESE-TEXTSATZ von vivodepot-lesen.html: je Sprache eine Tabelle LESE_TEXTE_<SPRACHE> (ein Text je
   Zeile, in der Reihenfolge des Moduls, mit seinen Kommentaren) und LESE_TEXTSATZ_EINGEBAUT (Sprache → Texte und Regeln), das die
   Lese-App vor dem Entschlüsseln liest. Eine neue Sprache der Lese-Oberfläche entsteht so als eine neue Datei, dann dieses Werkzeug.
   Die Zusicherungssätze stehen hier nicht: Deutsch und Englisch trägt die Anwendung selbst (U2-ADR-423, Punkt 4).

   Aufruf: node tools/build-lese-textsatz.js           → schreibt die Region
           node tools/build-lese-textsatz.js --check   → Ausgang 1 bei Drift
   ═══════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const LESEN = path.join(REPO, 'vivodepot-lesen.html');
const ORDNER = path.join(REPO, 'tools');
const DATEI = /^lese-textsatz-([a-z]{2,3}(?:-[a-z0-9]+)*)-modul\.json$/;
const BEGIN = '/* LESE-TEXTSATZ:BEGIN — generierter Bereich (tools/build-lese-textsatz.js); Quelle: tools/lese-textsatz-<sprache>-modul.json, Regeln aus tools/textsatz-<sprache>-modul.json */';
const ENDE = '/* LESE-TEXTSATZ:END */';

function leseModule(ordner = ORDNER) {
  return fs.readdirSync(ordner).filter((n) => DATEI.test(n)).sort()
    .map((n) => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8')))
    .filter((m) => m && m.modulTyp === 'textsatz' && typeof m.sprache === 'string' && m.sprache && m.texte && typeof m.texte === 'object')
    .sort((x, y) => (x.sprache < y.sprache ? -1 : x.sprache > y.sprache ? 1 : 0));
}

function regelnFuer(m, ordner = ORDNER) {
  const kern = path.join(ordner, 'textsatz-' + m.sprache + '-modul.json');
  if (fs.existsSync(kern)) {
    const k = JSON.parse(fs.readFileSync(kern, 'utf8'));
    if (k && k.regeln && typeof k.regeln === 'object') return k.regeln;
  }
  return (m.regeln && typeof m.regeln === 'object') ? m.regeln : {};
}

const tabellenName = (sprache) => 'LESE_TEXTE_' + sprache.toUpperCase().replace(/-/g, '_');

// Ein Wert als JS-Literal: doppelte Anführung, einfache nur, wenn der Text doppelte trägt und keine einfachen.
function literal(w) {
  if (typeof w === 'string' && w.includes('"') && !w.includes("'") && !w.includes('\\') && !/[\n\r\u2028\u2029]/.test(w)) return "'" + w + "'";
  return JSON.stringify(w);
}

function region(module = leseModule(), ordner = ORDNER) {
  const teile = [BEGIN];
  for (const m of module) {
    teile.push('const ' + tabellenName(m.sprache) + ' = Object.freeze({');
    const kommentare = (m.kommentare && typeof m.kommentare === 'object') ? m.kommentare : {};
    for (const [k, w] of Object.entries(m.texte)) {
      if (Array.isArray(kommentare[k])) for (const z of kommentare[k]) teile.push(String(z));
      teile.push('  ' + k + ': ' + literal(w) + ',');
    }
    teile.push('});');
  }
  teile.push('/* Die eingebauten Sätze je Sprache: Texte und Regeln (sprachkennung, Datumsformat, Trenner). Gelesen vor dem Entschlüsseln. */');
  teile.push('const LESE_TEXTSATZ_EINGEBAUT = Object.freeze({');
  for (const m of module) {
    teile.push('  ' + JSON.stringify(m.sprache) + ': Object.freeze({ texte: ' + tabellenName(m.sprache) + ', regeln: Object.freeze('
      + JSON.stringify(regelnFuer(m, ordner)) + ') }),');
  }
  teile.push('});');
  teile.push(ENDE);
  return teile.join('\n');
}

function regionErsetzen(quelle, neu) {
  const a = quelle.indexOf(BEGIN), e = quelle.indexOf(ENDE);
  if (a < 0 || e < a) throw new Error('build-lese-textsatz: Region LESE-TEXTSATZ fehlt in vivodepot-lesen.html');
  return quelle.slice(0, a) + neu + quelle.slice(e + ENDE.length);
}

function main() {
  const check = process.argv.includes('--check');
  const q = fs.readFileSync(LESEN, 'utf8');
  const neu = regionErsetzen(q, region());
  if (check) {
    if (neu !== q) { console.error('build-lese-textsatz: DRIFT — vivodepot-lesen.html (LESE-TEXTSATZ-Region)\n  Abhilfe: node tools/build-lese-textsatz.js'); process.exitCode = 1; return; }
    console.log('build-lese-textsatz: kein Drift — ' + leseModule().map((m) => m.sprache).join(', '));
    return;
  }
  if (neu !== q) fs.writeFileSync(LESEN, neu);
  console.log('build-lese-textsatz: ' + (neu !== q ? 'geschrieben' : 'unverändert') + ' — ' + leseModule().map((m) => m.sprache + ' ' + Object.keys(m.texte).length).join(', '));
}

if (require.main === module) main();
module.exports = { leseModule, regelnFuer, region, regionErsetzen, tabellenName, BEGIN, ENDE, DATEI };
