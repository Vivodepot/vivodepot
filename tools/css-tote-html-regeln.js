#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Tote `html`-Regeln finden — was `:root` gesetzt hat, gewinnt immer
   ────────────────────────────────────────────────────────────────────────────
   DER ANLASS (27.07.2026, Posten 36). Ein `@media (max-width: 760px)`-Block
   setzte sieben Token an `html`. Sie haben NIE gewirkt: `:root` ist eine
   Pseudoklasse (0-1-0), `html` ein Typselektor (0-0-1), und `@media` addiert
   nichts zur Spezifitaet. Die `:root`-Werte gewannen unabhaengig von der
   Reihenfolge im Dokument.

   Das faellt weder beim Lesen noch beim Testen auf: die Deklaration steht da,
   sieht wirksam aus, und jede Pruefung, die den QUELLTEXT liest, bestaetigt sie.
   Gefunden wurde es erst, als eine Messung ueber eine echte Eigenschaft in px
   andere Zahlen lieferte als der Quelltext versprach.

   Aufruf:
     node tools/css-tote-html-regeln.js [--datei <pfad>]
   Ohne Argument gegen die vivodepot.html des Repos. Exit-Code 1 bei Funden.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { cssQuelle } = require('./lib/kern-mit-erscheinungsbild.js');

const argv = process.argv.slice(2);
const arg = (n, s) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : s; };
const REPO = path.join(__dirname, '..');
const DATEI = path.resolve(arg('datei', path.join(REPO, 'vivodepot.html')));

/* Jede Deklaration mit ihrem Selektor und ihrer Zeile. Die Zerlegung ist grob,
   aber pruefbar: Selektor { Rumpf }, und der Rumpf enthaelt `eigenschaft: wert;`.

   IN LINEARER ZEIT. Bis dahin zerlegte das Muster `([^{}]+)\{([^{}]*)\}` den Text, und die Zeile je Deklaration wurde aus
   dem ganzen Text davor gezaehlt. Beides wuchs quadratisch, sobald der Text mehr war als ein Stylesheet: das Muster setzt in
   jedem klammerfreien Lauf, der nicht auf `{` endet, an jedem Zeichen neu an (eingebettete Schriften, Bibliotheken), und
   tests/mit-modul/css-spezifitaet-und-mobile-schrift.test.js gibt die ganze Anwendung herein. Gemessen: rund 190 s je
   Durchgang, die Testdatei ueber eine halbe Stunde. Dieselben Treffer findet ein Gang von Klammer zu Klammer:
     ein Block ist ein nicht leerer klammerfreier Lauf, dann `{`, dann ein klammerfreier Rumpf, dann `}`;
     endet der Lauf auf `}` oder folgt auf `{` wieder `{`, beginnt der naechste Lauf hinter dieser Klammer.
   Die Zeile wird von der letzten Stelle aus weitergezaehlt, denn die Stellen steigen. Das Ergebnis ist Eintrag fuer Eintrag
   das bisherige; die Probe haelt die bisherige Fassung als Messlatte: tests/css-tote-html-regeln-zerlegung.test.js. */
function deklarationen(text) {
  const raus = [];
  const klammer = /[{}]/g;
  const naechsteKlammer = (ab) => { klammer.lastIndex = ab; const m = klammer.exec(text); return m ? m.index : -1; };
  let gezaehltBis = 0;
  let zeile = 1;
  const zeileVon = (pos) => {
    for (let i = text.indexOf('\n', gezaehltBis); i >= 0 && i < pos; i = text.indexOf('\n', i + 1)) zeile++;
    gezaehltBis = pos;
    return zeile;
  };
  let anfang = 0;
  for (;;) {
    const auf = naechsteKlammer(anfang);
    if (auf < 0) break;
    if (auf === anfang || text[auf] === '}') { anfang = auf + 1; continue; }   // leerer Lauf, oder der Lauf endet auf `}`
    const zu = naechsteKlammer(auf + 1);
    if (zu < 0) break;
    if (text[zu] === '{') { anfang = auf + 1; continue; }                       // geschachtelt: der innere Lauf ist der naechste Anwaerter
    const rumpf = text.slice(auf + 1, zu);
    // Kommentare vor dem Selektor gehören nicht zu ihm (sonst wäre `/* … */ :root` kein :root).
    const selektor = text.slice(anfang, auf).replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/\s+/g, ' ');
    anfang = zu + 1;
    if (!selektor || selektor.startsWith('@')) continue;
    for (const d of rumpf.matchAll(/(^|;)\s*([a-zA-Z-][\w-]*)\s*:/g)) {
      raus.push({ selektor, eigenschaft: d[2], zeile: zeileVon(auf + d.index) });
    }
  }
  return raus;
}

/* Die Regel: eine Eigenschaft an einem REINEN `html`-Selektor ist tot, wenn
   dieselbe Eigenschaft irgendwo an `:root` gesetzt ist.
   `html, body { … }` zaehlt NICHT — dort traegt der zweite Selektor die Regel,
   und `body` erbt nicht dieselbe Konkurrenz. */
function funde(text) {
  const alle = deklarationen(text);
  const anRoot = new Set(alle.filter((d) => /(^|,\s*):root$/.test(d.selektor)).map((d) => d.eigenschaft));
  return alle
    .filter((d) => d.selektor === 'html' && anRoot.has(d.eigenschaft))
    .map((d) => `${DATEI.split('/').pop()}:${d.zeile}  html { ${d.eigenschaft} } — ` +
                `dieselbe Eigenschaft steht an :root und gewinnt (0-1-0 gegen 0-0-1)`);
}

if (require.main === module) {
  // v894: das Stylesheet aus „Gerüst + heute" (tools/lib/kern-mit-erscheinungsbild.js), sonst sähe der Wächter nur das Gerüst.
  const gefunden = funde(cssQuelle(fs.readFileSync(DATEI, 'utf8')));
  if (gefunden.length) {
    console.error('TOTE REGELN — an `html` gesetzt, von `:root` ueberstimmt:\n  ' + gefunden.join('\n  ') +
      '\n\nEine @media-Query aendert daran nichts: sie addiert keine Spezifitaet.\n' +
      'Entweder die Zeile entfernen oder den Selektor auf `:root` heben — aber\n' +
      'dann WIRKT sie, und das ist eine Entscheidung, kein Aufraeumen.');
    process.exit(1);
  }
  console.log('Keine toten `html`-Regeln. Geprueft: ' + path.relative(REPO, DATEI));
}

module.exports = { funde, deklarationen };
