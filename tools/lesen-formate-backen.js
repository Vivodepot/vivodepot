#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   lesen-formate-backen.js — die Lese-App trägt die Formatvorlagen der Gestaltungsdefinition, gebacken, nicht abgeschrieben
   ────────────────────────────────────────────────────────────────────────────
   Dieselbe Quelle wie Kern und Studio (U2-ADR-525, Schicht 1 und 3): die Grundwerte aus tools/erscheinung/definition.json
   und der Block VD-FORMATE aus tools/erscheinung/vd-formate.css. Dazu die Nachtwerte der Lese-App-Tokens (LESEN-NACHT, unten). Gebacken mit derselben Funktion wie das Studio
   (formateErzeugen in tools/studio-erscheinung-backen.js), nur mit den Marken LESEN-FORMATE. Die Region steht im Stil der
   Lese-App (tools/erscheinung/stil/lese-app.css); aus ihm und den Skript-Werten baut dieses Werkzeug das Modul
   tools/lese-erscheinungsbild-modul.json, das der Bau einsetzt (23.12.2026, vorher in vivodepot-lesen.html). Sie hängt an der Wurzelklasse .vd-formate (am body) und an den Klassen .vd-*, die die Lese-App
   ihren Elementen gibt (vdFormatKlasse in vivodepot-lesen.html).

     node tools/lesen-formate-backen.js            Region und Modul neu schreiben
     node tools/lesen-formate-backen.js --check    Exit 1, wenn Region oder Modul nicht der Quelle entsprechen
     node tools/lesen-formate-backen.js --stil <css> --modul <json>   andere Dateien (Proben)
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { formateErzeugen } = require('./studio-erscheinung-backen.js');
const { breakpointMeasures } = require('./erscheinungsbild-modul.js');

const REPO = path.join(__dirname, '..');
const LESEN_STIL = path.join(REPO, 'tools', 'erscheinung', 'stil', 'lese-app.css');
const LESEN_MODUL = path.join(REPO, 'tools', 'lese-erscheinungsbild-modul.json');
const L_BEGIN = '/* LESEN-FORMATE:BEGIN — erzeugt von tools/lesen-formate-backen.js aus VD-FORMATE (tools/gestaltung-definition.js), nicht von Hand ändern */';
const L_ENDE = '/* LESEN-FORMATE:END */';
const G_BEGIN = '/* GESTALTUNG-DEFINITION:BEGIN';

/* Die Lese-App nachts (30.11.2026): ihre eigenen Tokens bekommen die Nachtwerte des Ab-Werk-
   Erscheinungsbilds, gebacken, nicht abgeschrieben. Quelle ist dasselbe Modul, das die Produkte ab Werk tragen
   (tools/lib/vier-produkte.js ERSCHEINUNGSBILD_AB_WERK_PFAD): Feld dunkel, wo es fehlt basis; var(--x) wird aufgelöst.
   Links das Token der Lese-App, rechts das Token des Moduls. Die Klasse html.dark-mode setzt _nachtNachSystem() nach der
   Systemeinstellung; die Formatvorlagen (.vd-*) folgen derselben Klasse über VD-FORMATE. */
const NACHT_ZUORDNUNG = Object.freeze([
  ['--tinte', '--ink'], ['--tinte-weich', '--ink2'], ['--leer', '--ink3'], ['--linie', '--line'],
  ['--flaeche', '--white'], ['--flaeche-warm', '--papier-bereich'],
  ['--fehler', '--feld-fehler-schrift'], ['--fehler-flaeche', '--fehler-flaeche'],
  ['--warn-bg', '--flaeche-warnung'], ['--warn-tinte', '--warten-text'],
  ['--akzent-text', '--salbei-nacht'], ['--notfall-tinte', '--notfall-schrift'],
]);

function abWerkModul() {
  const { ERSCHEINUNGSBILD_AB_WERK_PFAD } = require('./lib/vier-produkte.js');
  return JSON.parse(fs.readFileSync(ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8'));
}

function nachtWert(modul, token, tiefe = 0) {
  if (tiefe > 8) throw new Error('LESEN-NACHT: Verweiskette zu lang bei ' + token);
  const w = (modul.dunkel && modul.dunkel[token] !== undefined) ? modul.dunkel[token] : (modul.basis || {})[token];
  if (w === undefined) throw new Error('LESEN-NACHT: ' + token + ' fehlt im Ab-Werk-Erscheinungsbild (dunkel und basis)');
  const v = /^var\((--[a-z0-9-]+)\)$/.exec(String(w).trim());
  return v ? nachtWert(modul, v[1], tiefe + 1) : String(w).trim();
}

/* Die Lese-App tags (30.11.2026): dieselben Tokens mit den Grundwerten des
   Ab-Werk-Erscheinungsbilds (Feld basis). Vorher standen sie von Hand im :root der Lese-App, abgeschrieben vom Profil heute;
   bei Abweichung gilt die Quelle. --akzent-text bleibt tags var(--akzent) und steht deshalb nicht hier. */
const TAG_ZUORDNUNG = Object.freeze([
  ['--akzent', '--salbei-dunkel'],
  ['--tinte', '--ink'], ['--tinte-weich', '--ink2'], ['--leer', '--ink3'], ['--linie', '--line'],
  ['--flaeche', '--white'], ['--flaeche-warm', '--papier-bereich'],
  ['--fehler', '--error'], ['--fehler-flaeche', '--fehler-flaeche'],
  ['--warn-bg', '--flaeche-warnung'], ['--warn-tinte', '--warten-text'],
  ['--notfall-tinte', '--notfall-schrift'],
]);

function tagWert(modul, token) { return nachtWert({ basis: modul.basis }, token); }

function tagErzeugen(modul = abWerkModul()) {
  const werte = TAG_ZUORDNUNG.map(([lesen, kern]) => lesen + ': ' + tagWert(modul, kern) + ';').join(' ');
  return '/* LESEN-TAG — Grundwerte der Lese-App aus dem Ab-Werk-Erscheinungsbild, Feld basis */\n'
    + ':root { ' + werte + ' }';
}

function nachtErzeugen(modul = abWerkModul()) {
  const werte = NACHT_ZUORDNUNG.map(([lesen, kern]) => lesen + ': ' + nachtWert(modul, kern) + ';').join(' ');
  return '/* LESEN-NACHT — Nachtwerte der Lese-App aus dem Ab-Werk-Erscheinungsbild, Feld dunkel */\n'
    + 'html.dark-mode { color-scheme: dark; ' + werte + ' }';
}

/* Die Werte, mit denen das Skript der Lese-App rechnet. `abWerk` sind die Grundwerte von LESEN-TAG: auf sie fällt die Lese-App
   zurück, wenn ein Profil ein Token nicht setzt (_lesenErscheinungPruefen); `zuordnung` übersetzt die Token-Namen eines Profils. */
const AB_WERK_TOKENS = ['--akzent', '--tinte', '--tinte-weich', '--leer', '--linie', '--flaeche', '--flaeche-warm'];
/* Symbols, characters and distances (px) of the reader, the source for `symbols`, `glyphs` and `measures` of its module (23.12.2026). */
const iconMeasures = (...names) => {   // the sizes of symbols are the ones of the app
  const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'erscheinung', 'measures.json'), 'utf8'));
  return Object.fromEntries(names.map((n) => [n, all[n]]));
};
const READER_SECTIONS = Object.freeze({
  symbols: {
    frame: { grid: 24, stroke: 2, cap: 'round', join: 'round', size: 18 },
    shapes: {
      print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
      lockOpen: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    },
  },
  glyphs: { close: '×', help: '?', external: '↗', expand: '▾' },
  measures: { ...iconMeasures('iconNote', 'iconButton'), noteGap: 6, noteInset: 8, noteOverlap: 12, noteEdge: 4, qrCell: 4, menuTo: 720, ...breakpointMeasures() },   // menuTo: the areas become a menu, same width as in lese-app.css
});
/* Which tokens follow the colour of a brand (token, saturation at most, lightness), and which pairs of tokens
   have to be legible: of a derived palette and of a profile. */
const PALETTE = Object.freeze({
  paletteRollen: [
    ['--tinte', 0.18, 0.14],
    ['--tinte-weich', 0.14, 0.33],
    ['--leer', 0.12, 0.43],
    ['--linie', 0.14, 0.8],
    ['--flaeche-warm', 0.08, 0.985],
  ],
  palettePaare: [
    ['--tinte', '--flaeche'],
    ['--tinte-weich', '--flaeche'],
    ['--leer', '--flaeche'],
    ['--leer', '--flaeche-warm'],
  ],
  erscheinungPaare: [
    ['--tinte', '--flaeche'],
    ['--tinte-weich', '--flaeche'],
    ['--leer', '--flaeche'],
    ['--tinte', '--flaeche-warm'],
    ['--tinte-weich', '--flaeche-warm'],
    ['--leer', '--flaeche-warm'],
    ['--akzent', '--flaeche'],
    ['--akzent', '--flaeche-warm'],
    ['--auf-akzent', '--akzent'],
  ],
});
/* Der Mindestkontrast der Schrift ist die Schutzregel des Kerns (tools/ab-werk-listen-modul.json), nicht eine zweite Zahl. */
function mindestKontrast() {
  const regel = require('./ab-werk-listen-modul.json').listen.erscheinungsbildRegeln.eintraege.find((e) => e[0] === 'kontrastMindest');
  if (!regel || !(regel[1] > 0)) throw new Error('lesen-formate-backen: die Regel kontrastMindest fehlt.');
  return regel[1];
}
function werteErzeugen(modul = abWerkModul()) {
  const zu = Object.fromEntries(TAG_ZUORDNUNG);
  const abWerk = Object.fromEntries(AB_WERK_TOKENS.map((t) => [t, tagWert(modul, zu[t])]));
  return {
    modusFarbe: { anker: '#4F6539', sub: '#3d5878', notfall: '#a82a1c' },
    topbarText: ['#ffffff', '#1c2a1e'],
    kontrastMindest: mindestKontrast(),
    ...PALETTE,
    zuordnung: Object.fromEntries(AB_WERK_TOKENS.map((t) => [zu[t], t])),
    abWerk: Object.assign(abWerk, { '--auf-akzent': '#ffffff' }),   // weiße Schrift auf --akzent
    ...READER_SECTIONS,
  };
}

/* Das Modul: der Stil zeilenweise ohne Kommentare, dazu die Werte. */
function modulErzeugen(css, modul) {
  const stil = css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((z) => z.trimEnd()).filter((z) => z.trim());
  if (stil.some((z) => /<\/?(style|script)/i.test(z))) throw new Error('lese-app.css: Marken gehören nicht in den Stil');
  return JSON.stringify({ modulTyp: 'erscheinungsbild-lese-app', moduleVersion: 1, id: 'lese-app', name: 'Lese-App', werte: werteErzeugen(modul), stil }, null, 1) + '\n';
}

function regionErzeugen(modul) {
  const formate = formateErzeugen(null, { begin: L_BEGIN, ende: L_ENDE });
  return formate.slice(0, -L_ENDE.length) + tagErzeugen(modul) + '\n' + nachtErzeugen(modul) + '\n' + L_ENDE;
}

/* Die Spanne [Anfang, Ende) der Region samt dem Definitionsblock davor, oder null. */
function regionSpanne(text) {
  const e = text.indexOf(L_ENDE);
  if (e < 0) return null;
  const a = text.lastIndexOf(G_BEGIN, text.lastIndexOf(L_BEGIN, e));
  return a < 0 ? null : [a, e + L_ENDE.length];
}
function regionLesen(text) { const s = regionSpanne(text); return s ? text.slice(s[0], s[1]) : null; }

function mitRegion(text, region) {
  const s = regionSpanne(text);
  if (s) return text.slice(0, s[0]) + region + text.slice(s[1]);
  throw new Error('LESEN-FORMATE nicht eindeutig gefunden');
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--stil');
  const quelle = i >= 0 ? path.resolve(args[i + 1]) : LESEN_STIL;
  const j = args.indexOf('--modul');
  const ziel = j >= 0 ? path.resolve(args[j + 1]) : LESEN_MODUL;
  const text = fs.readFileSync(quelle, 'utf8');
  const region = regionErzeugen();
  const neu = mitRegion(text, region);
  const modulNeu = modulErzeugen(neu);
  const modulAlt = fs.existsSync(ziel) ? fs.readFileSync(ziel, 'utf8') : null;
  if (args.includes('--check')) {
    if (neu !== text) { console.error('LESEN-FORMATE weicht von der Quelle ab: node tools/lesen-formate-backen.js'); process.exit(1); }
    if (modulNeu !== modulAlt) { console.error(path.relative(REPO, ziel) + ' weicht von der Quelle ab: node tools/lesen-formate-backen.js'); process.exit(1); }
    console.log('LESEN-FORMATE und das Modul der Lese-App entsprechen der Quelle');
    return;
  }
  if (neu !== text) fs.writeFileSync(quelle, neu);
  if (modulNeu !== modulAlt) fs.writeFileSync(ziel, modulNeu);
  console.log((neu !== text || modulNeu !== modulAlt ? 'geschrieben: ' : 'unverändert: ') + path.relative(REPO, quelle) + ', ' + path.relative(REPO, ziel));
}

module.exports = { werteErzeugen, modulErzeugen, regionErzeugen, nachtErzeugen, nachtWert, NACHT_ZUORDNUNG, tagErzeugen, tagWert, TAG_ZUORDNUNG, regionLesen, regionSpanne, mitRegion, L_BEGIN, L_ENDE, LESEN_STIL, LESEN_MODUL };
if (require.main === module) main();
