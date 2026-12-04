#!/usr/bin/env node
'use strict';
/* Die PDF-Schrift und PDF/A der Lese-App (30.11.2026): drei erzeugte Regionen in
   vivodepot-lesen.html, damit die Datei weiter roh hinausgeht (register-ausliefern LESEN_QUELLE, ausgeliefertes Dateiset) und
   Prüfsummen, Live-Bestätigung und Signier-Eingänge bleiben, wie sie sind.
     PDF-ERSCHEINUNGSBILD-LESEN   die Schriften des Ab-Werk-Erscheinungsbilds im Rezept (dasselbe Modul, das das Rezept in den Kern backt,
                                  tools/lib/vier-produkte.js ERSCHEINUNGSBILD_AB_WERK_PFAD), dazu aus dem Kern von
                                  ERSCHEINUNGSBILD_REGELN die Werte für die Schriften und die Formprüfung der Schriften (_EB_SCHRIFT_FELDER bis _ebSchriftenFormPruefen)
     PDF-ARCHIV-LESEN             aus dem Kern der PDF/A-Baustein (von „PDF/A für jede Ausgabe“ bis _pdfArchivfassungInstallieren)
     PDF-SCHRIFTEN-REGISTRIEREN-LESEN  aus dem Kern der Block „pdf-schriften-registrieren“ (registriert die Schriften bei jsPDF)
     PDF-EINBETTEN-FRAGE-LESEN    die Frage nach dem Einbetten (U2-ADR-476, seit 30.11.2026 auch das Antwort-PDF der Lese-App):
                                  aus dem Kern der Block von „DIE FRAGE NACH DEM EINBETTEN“ bis _pdfHochladenGroessePruefen,
                                  zeichengleich, in eine Fabrik gehüllt, die STRINGS, ui und pdfBlobGeprueft der Lese-App
                                  hineingibt; dazu die Texte, die der Block nennt, und btnAbbrechen, aus den Textsatz-Modulen
                                  de als Rückfall (tools/textsatz-de-modul.json); jede andere Sprache aus dem Textsatz der Datei
   Erzeugt wird die Kopie, nicht der Weg: der Kern bleibt die Quelle. Ein Wechsel des Ab-Werk-Moduls im Rezept oder eine Änderung
   der Blöcke im Kern zieht die Lese-App mit (landung-vorbereiten). --check meldet Drift, ohne zu schreiben. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const LESEN = path.join(REPO, 'vivodepot-lesen.html');

const ERZ = '— generierter Bereich (tools/build-pdf-schrift-lesen.js)';
const REGIONEN = Object.freeze([
  { name: 'PDF-ERSCHEINUNGSBILD-LESEN', auf: '/* PDF-ERSCHEINUNGSBILD-LESEN:BEGIN ' + ERZ + '; Quellen: Ab-Werk-Erscheinungsbild des Rezepts, vivodepot.html */',
    zu: '/* PDF-ERSCHEINUNGSBILD-LESEN:END */' },
  { name: 'PDF-ARCHIV-LESEN', auf: '/* PDF-ARCHIV-LESEN:BEGIN ' + ERZ + '; Quelle: vivodepot.html, PDF/A-Baustein */',
    zu: '/* PDF-ARCHIV-LESEN:END */' },
  { name: 'PDF-SCHRIFTEN-REGISTRIEREN-LESEN', auf: '<!-- PDF-SCHRIFTEN-REGISTRIEREN-LESEN:BEGIN ' + ERZ + '; Quelle: vivodepot.html -->',
    zu: '<!-- PDF-SCHRIFTEN-REGISTRIEREN-LESEN:END -->' },
  { name: 'PDF-EINBETTEN-FRAGE-LESEN', auf: '/* PDF-EINBETTEN-FRAGE-LESEN:BEGIN ' + ERZ + '; Quellen: vivodepot.html, Textsatz-Modul de */',
    zu: '/* PDF-EINBETTEN-FRAGE-LESEN:END */' },
]);

/* Ein Stück des Kerns von `anfang` bis einschließlich `ende`. Eng gefasst: findet es eine Grenze nicht, bricht es ab, statt still
   etwas Leeres zu erzeugen. */
function stueck(q, anfang, ende, was) {
  const a = q.indexOf(anfang);
  const e = a < 0 ? -1 : q.indexOf(ende, a);
  if (a < 0 || e < 0) throw new Error('build-pdf-schrift-lesen: ' + was + ' im Kern nicht gefunden — Form geändert? Nicht raten, nachsehen.');
  if (q.indexOf(anfang, a + 1) >= 0) throw new Error('build-pdf-schrift-lesen: ' + was + ' steht im Kern zweimal.');
  return q.slice(a, e + ende.length);
}

function abWerkModul() {
  const { ERSCHEINUNGSBILD_AB_WERK_PFAD } = require('./lib/vier-produkte.js');
  const m = JSON.parse(fs.readFileSync(ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8'));
  if (!m || m.modulTyp !== 'erscheinungsbild' || !Array.isArray(m.schriften)) {
    throw new Error('build-pdf-schrift-lesen: ' + path.relative(REPO, ERSCHEINUNGSBILD_AB_WERK_PFAD) + ' ist kein Erscheinungsbild-Modul mit Schriften.');
  }
  return m;
}

/* Die Texte der Frage: jede Kennung, die der Block über STRINGS liest, dazu btnAbbrechen (der Abbrechen-Knopf, den im Kern ui.modal
   setzt), aus dem Textsatz-Modul. Fehlt eine, bricht der Erzeuger ab, statt eine Lücke auszuliefern. Fest gebacken wird nur Deutsch
   als Rückfall (01.12.2026): Englisch und jede weitere Sprache liest die Lese-App seit S1 aus dem Textsatz der Datei (textLesen),
   wie ihre übrigen Texte. Probe: tests/lese-antwort-pdf.test.js [Lese·PDF·Frage], die Probe der englischen Sätze der Lese-App [EN·Lese-App·Klasse]. */
const FRAGE_SPRACHEN = Object.freeze({ de: path.join(REPO, 'tools', 'textsatz-de-modul.json') });
function frageTexte(block, sprachen) {
  const schluessel = [...new Set([...(block.match(/STRINGS\.[A-Za-z0-9_]+/g) || []).map((t) => t.slice(8)), 'btnAbbrechen'])].sort();
  const aus = {};
  for (const [sprache, datei] of Object.entries(sprachen || FRAGE_SPRACHEN)) {
    const texte = (typeof datei === 'string' ? JSON.parse(fs.readFileSync(datei, 'utf8')) : datei).texte || {};
    aus[sprache] = {};
    for (const k of schluessel) {
      const t = texte['strings:' + k + '.text'];
      if (typeof t !== 'string') throw new Error('build-pdf-schrift-lesen: strings:' + k + '.text fehlt im Textsatz-Modul ' + sprache + '.');
      aus[sprache][k] = t;
    }
  }
  return aus;
}

/* Die Lese-App braucht vom Erscheinungsbild allein die PDF-Schriften (ERSCHEINUNGSBILD in vivodepot-lesen.html). Kopiert wird darum das
   Modul mit Typ, Kennung und Schriften; Farben, Ebenen und Stil bleiben im Rezept, sonst stünde fremdes CSS als Text in der Lese-App. */
function nurSchriften(modul) {
  return modul ? { modulTyp: modul.modulTyp, id: modul.id, schriften: modul.schriften } : null;
}

/* Von den Regeln des Kerns braucht die Lese-App nur, was die Formprüfung der Schriften und das Registrieren lesen. Die Werte kommen
   aus dem Block des Kerns (ausgewertet, nicht abgeschrieben); fehlt einer, bricht der Erzeuger ab. */
const REGELN_FUER_SCHRIFTEN = Object.freeze(['schriftLizenzen', 'schriftenMaxBytesJeSchnitt', 'schriftenMaxBytesGesamt']);
function regelnFuerSchriften(block) {
  const alle = vm.runInNewContext(block + '\n;ERSCHEINUNGSBILD_REGELN');
  const aus = {};
  for (const k of REGELN_FUER_SCHRIFTEN) {
    if (alle[k] === undefined) throw new Error('build-pdf-schrift-lesen: ERSCHEINUNGSBILD_REGELN.' + k + ' fehlt im Kern.');
    aus[k] = alle[k];
  }
  return 'const ERSCHEINUNGSBILD_REGELN = Object.freeze(' + JSON.stringify(aus) + ');\n/* Ende ERSCHEINUNGSBILD_REGELN */';
}

/* Der Inhalt je Region (ohne Marken). `modul` ist das einzubackende Erscheinungsbild; null schreibt die Region ohne Modul. */
function inhalte(kern, modul, sprachen) {
  const regeln = regelnFuerSchriften(stueck(kern, 'const ERSCHEINUNGSBILD_REGELN = Object.freeze(', '/* Ende ERSCHEINUNGSBILD_REGELN */', 'ERSCHEINUNGSBILD_REGELN'));
  const form = stueck(kern, 'const _EB_SCHRIFT_FELDER = ',
    "  if (gesamt > R.schriftenMaxBytesGesamt) funde.push({ schluessel: null, grund: 'schriften-zu-gross' });\n  return funde;\n}", 'Formprüfung der Schriften');
  const archivAuf = '/* ── PDF/A für jede Ausgabe: OutputIntent und XMP';
  const archivFn = '\nfunction _pdfArchivfassungInstallieren(doc) {';
  const archivMitAnfang = stueck(kern, archivAuf, archivFn, 'PDF/A-Baustein');
  const archivEnde = kern.indexOf('\n}\n', kern.indexOf(archivFn));
  const archiv = kern.slice(kern.indexOf(archivAuf), archivEnde + 2);
  if (!archivMitAnfang || archivEnde < 0) throw new Error('build-pdf-schrift-lesen: Ende von _pdfArchivfassungInstallieren nicht gefunden.');
  const registrieren = stueck(kern, '<!-- PDF-SCHRIFTEN-REGISTRIEREN', '</script>', 'Block pdf-schriften-registrieren');
  const frageAuf = '/* DIE FRAGE NACH DEM EINBETTEN';
  const frageFn = '\nfunction _pdfHochladenGroessePruefen(blob, zweck) {';
  stueck(kern, frageAuf, frageFn, 'Block „Die Frage nach dem Einbetten“');
  const frageEnde = kern.indexOf('\n}\n', kern.indexOf(frageFn));
  if (frageEnde < 0) throw new Error('build-pdf-schrift-lesen: Ende von _pdfHochladenGroessePruefen nicht gefunden.');
  const frage = kern.slice(kern.indexOf(frageAuf), frageEnde + 2);
  return {
    'PDF-ERSCHEINUNGSBILD-LESEN': 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = ' + JSON.stringify(nurSchriften(modul)) + ';\n' + regeln + '\n' + form,
    'PDF-ARCHIV-LESEN': archiv,
    'PDF-SCHRIFTEN-REGISTRIEREN-LESEN': registrieren,
    'PDF-EINBETTEN-FRAGE-LESEN': 'const PDF_FRAGE_TEXTE_LESEN = Object.freeze(' + JSON.stringify(frageTexte(frage, sprachen)) + ');\n'
      + 'function PDF_EINBETTEN_FRAGE_LESEN(STRINGS, ui, pdfBlobGeprueft) {\n' + frage
      + '\nreturn { pdfAusgabeBlob, pdfAusgabeVorgang, PDF_ZWECK_AUFBEWAHREN, PDF_ZWECK_HOCHLADEN };\n}',
  };
}

function regionenErsetzen(lesen, inh) {
  let q = lesen;
  for (const r of REGIONEN) {
    const a = q.indexOf(r.auf), b = q.indexOf(r.zu);
    if (a < 0 || b < a) throw new Error('build-pdf-schrift-lesen: Marken ' + r.name + ' fehlen in vivodepot-lesen.html');
    q = q.slice(0, a) + r.auf + '\n' + inh[r.name] + '\n' + q.slice(b);
  }
  return q;
}

function erzeugen(kern, lesen, modul, sprachen) {
  return regionenErsetzen(lesen, inhalte(kern, modul === undefined ? abWerkModul() : modul, sprachen));
}

function main() {
  const check = process.argv.includes('--check');
  const q = fs.readFileSync(LESEN, 'utf8');
  const neu = erzeugen(fs.readFileSync(KERN, 'utf8'), q);
  if (neu === q) { console.log('build-pdf-schrift-lesen: kein Drift.'); return; }
  if (check) {
    console.error('build-pdf-schrift-lesen: DRIFT — vivodepot-lesen.html (PDF-Regionen). Abhilfe: node tools/build-pdf-schrift-lesen.js');
    process.exit(1);
  }
  fs.writeFileSync(LESEN, neu);
  console.log('build-pdf-schrift-lesen: Regionen geschrieben.');
}

if (require.main === module) main();
module.exports = { REGIONEN, FRAGE_SPRACHEN, frageTexte, inhalte, nurSchriften, REGELN_FUER_SCHRIFTEN, regionenErsetzen, erzeugen, abWerkModul, KERN, LESEN };
