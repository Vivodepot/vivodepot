'use strict';
/* Befund LANG-STATISCH (interner Befund vom 23.09.2026): das Gerüst trägt ein <html lang>, das
   für die Hälfte der Produkte falsch ist, bis das erste Skript läuft (WCAG 3.1.1). Der Bauschritt schreibt
   darum je Produkt die Sprachkennung, die auch die Laufzeit setzt: regeln.sprachkennung, sonst sprache. */
const { test } = require('node:test');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const mitBibliothekenLesen = (datei) => listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(datei));   // wie der Bau: Bibliotheken und Listen
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
const { produktTextErzeugen } = require('../tools/lib/produkt-text-erzeugen.js');

const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
const ERWARTET = { 'privat-de': 'de', 'pro-de': 'de', 'privat-en': 'en', 'pro-en': 'en' };
const htmlLang = (text) => { const m = /<html\b[^>]*\blang="([^"]*)"/.exec(text); return m ? m[1] : null; };

function sprachmodulVon(p) {
  const pfad = modulDateienFuer(p).find((f) => JSON.parse(fs.readFileSync(f, 'utf8')).modulTyp === 'textsatz');
  return JSON.parse(fs.readFileSync(pfad, 'utf8'));
}

for (const p of PRODUKTE) {
  test(`[Produkt-lang·Rot-Beweis] ${p.slug}: das ausgelieferte Produkt trägt statisch die Sprache seines Sprachmoduls`, () => {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'produkt-html-' + p.slug + '-p' + process.pid + '-'));   // PID im Namen: nach SIGKILL räumt der nächste Bau
    try {
      const gebaut = konfektionieren({
        ziel: ordner, slug: p.slug, modulauswahl: [],
        vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n',
        unsignierteModulDateien: modulDateienFuer(p),
      });
      const lang = htmlLang(fs.readFileSync(path.join(gebaut.ordner, 'vivodepot.html'), 'utf8'));
      assert.equal(lang && lang.split('-')[0], ERWARTET[p.slug], p.slug + ' trägt <html lang="' + lang + '">');
      const m = sprachmodulVon(p);
      assert.equal(lang, (m.regeln && m.regeln.sprachkennung) || m.sprache, 'derselbe Wert, den die Laufzeit setzt (textsatzRegeln)');
    } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
  });
}

const VP = require('../tools/lib/vier-produkte.js');
const [HEUTE, ...APP_ANGABEN] = [VP.ERSCHEINUNGSBILD_HEUTE_PFAD, ...VP.APP_ANGABEN_PFADE].map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
// Die Inhalts-Module und das Umzugsmodul gehören zu jedem Bau (22.12.2026).
const INHALT = [...require('../tools/lib/vier-produkte.js').INHALT_MODUL_PFADE, ...[VP.FELD_UMZUEGE_PFAD, VP.BEREICHE_NATIV_KATALOG_PFAD].map((p) => require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(path.join(__dirname, '..'), p)), VP.GRUNDSTIL_PFAD, VP.ORIGINALE_GESUNDHEIT_PFAD].map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));

const FORMATE = require('../tools/lib/vier-produkte.js').FORMAT_EINTRAG_PFADE.map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));

function bauenMit(sprachmodul) {
  return produktTextErzeugen(KERN, {
    modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n',
    // Ohne Erscheinungsbild, App-Angaben, Format- und Inhalts-Module baut kein Produkt: die Ab-Werk-Module gehören zu jeder Probe dazu.
    unsignierteModule: [...(sprachmodul ? [{ roh: sprachmodul, basisname: 'textsatz-probe-modul.json' }] : []), HEUTE, ...APP_ANGABEN, ...FORMATE, ...INHALT],
  }).text;
}

test('[Produkt-lang·Positivkontrolle] ohne Sprachmodul bleibt das lang des Gerüsts stehen', () => {
  assert.equal(htmlLang(bauenMit(null)), htmlLang(KERN));
});

test('[Produkt-lang·Rot-Beweis] eine Sprachkennung, die kein Sprach-Tag ist, bricht den Bau ab statt ins Markup zu gelangen', () => {
  const m = sprachmodulVon(PRODUKTE.find((p) => p.slug === 'privat-de'));
  const boese = Object.assign({}, m, { regeln: Object.assign({}, m.regeln, { sprachkennung: 'de" onload="x' }) });
  assert.throws(() => bauenMit(boese), /Sprachkennung/);
});
