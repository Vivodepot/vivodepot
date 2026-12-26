#!/usr/bin/env node
'use strict';
/* Die PDF-Schrift und PDF/A der Lese-App (30.11.2026): fünf erzeugte Regionen in
   vivodepot-lesen.html. Die Schriften setzt der Bau aus dem Erscheinungsbild-Modul des Rezepts ein (Platz AB_WERK_ERSCHEINUNGSBILD_PRODUKT).
     PDF-ERSCHEINUNGSBILD-LESEN   aus dem Kern von ERSCHEINUNGSBILD_REGELN die Werte für die Schriften und die Formprüfung der Schriften (_EB_SCHRIFT_FELDER bis _ebSchriftenFormPruefen)
     PDF-ARCHIV-LESEN             aus dem Kern der PDF/A-Baustein (von „PDF/A für jede Ausgabe“ bis _pdfArchivfassungInstallieren)
     PDF-SCHRIFTEN-REGISTRIEREN-LESEN  aus dem Kern der Block „pdf-schriften-registrieren“ (registriert die Schriften bei jsPDF)
     PDF-EINBETTEN-FRAGE-LESEN    die Frage nach dem Einbetten (U2-ADR-476, seit 30.11.2026 auch das Antwort-PDF der Lese-App):
                                  aus dem Kern der Block von „DIE FRAGE NACH DEM EINBETTEN“ bis _pdfHochladenGroessePruefen,
                                  zeichengleich, in eine Fabrik gehüllt, die STRINGS, ui und pdfBlobGeprueft der Lese-App
                                  hineingibt. Ihre Texte backt das Werkzeug seit 23.12.2026 nicht mehr ein: sie kommen
                                  aus den Ab-Werk-Textsätzen der Lese-App (Platz AB_WERK_TEXTSATZ_LESE_APP), jede andere Sprache aus der Datei.
                                  frageTexte bleibt als Schlüsselprobe: jede Kennung des Blocks muss ein Textsatz-Modul tragen.
     PDF-FLOW-SHEET-LESEN         the drawing of the flowing sheets, from "Flow sheets: drawing" to its end mark;
                                  the same text in vivodepot-studio.html as STUDIO-FLOW-SHEET, wrapped
   Erzeugt wird die Kopie, nicht der Weg: der Kern bleibt die Quelle. Eine Änderung
   der Blöcke im Kern zieht die Lese-App mit (landung-vorbereiten). --check meldet Drift, ohne zu schreiben. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const LESEN = path.join(REPO, 'vivodepot-lesen.html');
const STUDIO = path.join(REPO, 'vivodepot-studio.html');

const ERZ = '— generierter Bereich (tools/build-pdf-schrift-lesen.js)';
const REGIONEN = Object.freeze([
  { name: 'PDF-ERSCHEINUNGSBILD-LESEN', auf: '/* PDF-ERSCHEINUNGSBILD-LESEN:BEGIN ' + ERZ + '; Quelle: vivodepot.html */',
    zu: '/* PDF-ERSCHEINUNGSBILD-LESEN:END */' },
  { name: 'PDF-ARCHIV-LESEN', auf: '/* PDF-ARCHIV-LESEN:BEGIN ' + ERZ + '; Quelle: vivodepot.html, PDF/A-Baustein */',
    zu: '/* PDF-ARCHIV-LESEN:END */' },
  { name: 'PDF-SCHRIFTEN-REGISTRIEREN-LESEN', auf: '<!-- PDF-SCHRIFTEN-REGISTRIEREN-LESEN:BEGIN ' + ERZ + '; Quelle: vivodepot.html -->',
    zu: '<!-- PDF-SCHRIFTEN-REGISTRIEREN-LESEN:END -->' },
  { name: 'PDF-EINBETTEN-FRAGE-LESEN', auf: '/* PDF-EINBETTEN-FRAGE-LESEN:BEGIN ' + ERZ + '; Quellen: vivodepot.html, Textsatz-Modul de */',
    zu: '/* PDF-EINBETTEN-FRAGE-LESEN:END */' },
  { name: 'PDF-FLOW-SHEET-LESEN', auf: '/* PDF-FLOW-SHEET-LESEN:BEGIN ' + ERZ + '; Quelle: vivodepot.html, Flow sheets: drawing */',
    zu: '/* PDF-FLOW-SHEET-LESEN:END */' },
]);

/* The studio takes the same drawing (2026-12-23), wrapped so that none of its names meets one of the studio. */
const STUDIO_REGION = Object.freeze({ name: 'STUDIO-FLOW-SHEET', auf: '/* STUDIO-FLOW-SHEET:BEGIN ' + ERZ + '; Quelle: vivodepot.html, Flow sheets: drawing */',
  zu: '/* STUDIO-FLOW-SHEET:END */' });
function studioErzeugen(kern, studio) {
  return regionenErsetzen(studio, { [STUDIO_REGION.name]: 'const STUDIO_FLOW_SHEET = (() => {\n'
    + 'const STRINGS = Object.freeze({ get leerZustand() { return T(\'studio:keineAngabe.text\'); } });\n'
    + 'const _SHEETS = Object.freeze({ get studio() { return SHEET_STUDIO; } }), _SHEET_TEXTS = Object.freeze({ withoutEntries: () => STRINGS.leerZustand });\n'
    + 'const _eigenerWert = (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined);\n'
    + 'const listed = (entries) => enumeration(entries);\n'
    + flowSheetDrawing(kern) + '\nreturn Object.freeze({ _sheetDraw, _sheetMinimum, _sheetWrite, PDF_SIGNS });\n})();' }, [STUDIO_REGION], 'vivodepot-studio.html');
}
const flowSheetDrawing = (kern) => stueck(kern, '/* ── Flow sheets: drawing ──', '/* ── Flow sheets: end of the drawing ── */', 'Flow sheets: drawing');

/* Ein Stück des Kerns von `anfang` bis einschließlich `ende`. Eng gefasst: findet es eine Grenze nicht, bricht es ab, statt still
   etwas Leeres zu erzeugen. */
function stueck(q, anfang, ende, was) {
  const a = q.indexOf(anfang);
  const e = a < 0 ? -1 : q.indexOf(ende, a);
  if (a < 0 || e < 0) throw new Error('build-pdf-schrift-lesen: ' + was + ' im Kern nicht gefunden — Form geändert? Nicht raten, nachsehen.');
  if (q.indexOf(anfang, a + 1) >= 0) throw new Error('build-pdf-schrift-lesen: ' + was + ' steht im Kern zweimal.');
  return q.slice(a, e + ende.length);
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

/* Die Formprüfung der Schriften und das Registrieren lesen Regeln der Gestaltung. In der Quelldatei der Lese-App steht nur der leere Platz; der Bau füllt ihn
   aus derselben Liste wie im Kern (tools/lib/ab-werk-listen.js). Fehlt im gefüllten Kern eine der Regeln, bricht der Erzeuger ab. */
const REGELN_FUER_SCHRIFTEN = Object.freeze(['schriftLizenzen', 'schriftenMaxBytesJeSchnitt', 'schriftenMaxBytesGesamt', 'schriftMindestPt']);
function regelnFuerSchriften(block) {
  const alle = vm.runInNewContext(block + '\n;ERSCHEINUNGSBILD_REGELN');
  for (const k of REGELN_FUER_SCHRIFTEN) {
    if (alle[k] === undefined) throw new Error('build-pdf-schrift-lesen: ERSCHEINUNGSBILD_REGELN.' + k + ' fehlt im Kern.');
  }
  return '/* ERSCHEINUNGSBILD-REGELN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (erscheinungsbildRegeln) */\n'
    + 'const ERSCHEINUNGSBILD_REGELN = Object.freeze({\n});\n/* Ende ERSCHEINUNGSBILD_REGELN */\n/* ERSCHEINUNGSBILD-REGELN:END */';
}

/* Der Inhalt je Region (ohne Marken). Die Schriften selbst setzt der Bau ein (AB_WERK_ERSCHEINUNGSBILD_PRODUKT). */
function inhalte(kern, sprachen) {
  const regeln = regelnFuerSchriften(stueck(kern, 'const ERSCHEINUNGSBILD_REGELN = Object.freeze(', '/* Ende ERSCHEINUNGSBILD_REGELN */', 'ERSCHEINUNGSBILD_REGELN'));
  const form = stueck(kern, 'const _EB_SCHRIFT_FELDER = ',
    "  if (!(gesamt <= R.schriftenMaxBytesGesamt)) funde.push({ schluessel: null, grund: 'schriften-zu-gross' });\n  return funde;\n}", 'Formprüfung der Schriften');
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
    'PDF-ERSCHEINUNGSBILD-LESEN': regeln + '\n' + form,
    'PDF-ARCHIV-LESEN': archiv,
    'PDF-SCHRIFTEN-REGISTRIEREN-LESEN': registrieren,
    'PDF-FLOW-SHEET-LESEN': flowSheetDrawing(kern),
    'PDF-EINBETTEN-FRAGE-LESEN': (frageTexte(frage, sprachen), '')
      + 'function PDF_EINBETTEN_FRAGE_LESEN(STRINGS, ui, pdfBlobGeprueft) {\n' + frage
      + '\nreturn { pdfAusgabeBlob, pdfAusgabeVorgang, PDF_ZWECK_AUFBEWAHREN, PDF_ZWECK_HOCHLADEN };\n}',
  };
}

function regionenErsetzen(lesen, inh, regionen = REGIONEN, datei = 'vivodepot-lesen.html') {
  let q = lesen;
  for (const r of regionen) {
    const a = q.indexOf(r.auf), b = q.indexOf(r.zu);
    if (a < 0 || b < a) throw new Error('build-pdf-schrift-lesen: Marken ' + r.name + ' fehlen in ' + datei);
    q = q.slice(0, a) + r.auf + '\n' + inh[r.name] + '\n' + q.slice(b);
  }
  return q;
}

function erzeugen(kern, lesen, sprachen) {
  return regionenErsetzen(lesen, inhalte(kern, sprachen));
}

function main() {
  const check = process.argv.includes('--check');
  const kern = require('./lib/ab-werk-listen.js').gefuelltLesen(KERN);
  let drift = false;
  for (const [ziel, bauen] of [[LESEN, erzeugen], [STUDIO, studioErzeugen]]) {
    const q = fs.readFileSync(ziel, 'utf8'), neu = bauen(kern, q), name = path.basename(ziel);
    if (neu === q) { console.log('build-pdf-schrift-lesen: kein Drift in ' + name + '.'); continue; }
    if (check) { console.error('build-pdf-schrift-lesen: DRIFT — ' + name + ' (PDF-Regionen). Abhilfe: node tools/build-pdf-schrift-lesen.js'); drift = true; continue; }
    fs.writeFileSync(ziel, neu);
    console.log('build-pdf-schrift-lesen: Regionen geschrieben in ' + name + '.');
  }
  if (drift) process.exit(1);
}

if (require.main === module) main();
module.exports = { STUDIO_REGION, studioErzeugen, STUDIO, REGIONEN, FRAGE_SPRACHEN, frageTexte, inhalte, REGELN_FUER_SCHRIFTEN, regionenErsetzen, erzeugen, KERN, LESEN };
