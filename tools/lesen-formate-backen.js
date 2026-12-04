#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   lesen-formate-backen.js — die Lese-App trägt die Formatvorlagen der Gestaltungsdefinition, gebacken, nicht abgeschrieben
   ────────────────────────────────────────────────────────────────────────────
   Dieselbe Quelle wie Kern und Studio (U2-ADR-525, Schicht 1 und 3): die Grundwerte aus tools/erscheinung/definition.json
   und der Block VD-FORMATE aus tools/erscheinung/vd-formate.css. Dazu die Nachtwerte der Lese-App-Tokens (LESEN-NACHT, unten). Gebacken mit derselben Funktion wie das Studio
   (formateErzeugen in tools/studio-erscheinung-backen.js), nur mit den Marken LESEN-FORMATE. Die Region steht am Ende von
   <style id="design-system">; sie hängt an der Wurzelklasse .vd-formate (am body) und an den Klassen .vd-*, die die Lese-App
   ihren Elementen gibt (vdFormatKlasse in vivodepot-lesen.html).

     node tools/lesen-formate-backen.js            Region neu schreiben
     node tools/lesen-formate-backen.js --check    Exit 1, wenn die Region nicht der Quelle entspricht
     node tools/lesen-formate-backen.js --lesen <pfad>   eine andere Datei (Proben)
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { formateErzeugen } = require('./studio-erscheinung-backen.js');

const REPO = path.join(__dirname, '..');
const LESEN = path.join(REPO, 'vivodepot-lesen.html');
const L_BEGIN = '/* LESEN-FORMATE:BEGIN — erzeugt von tools/lesen-formate-backen.js aus VD-FORMATE (tools/gestaltung-definition.js), nicht von Hand ändern */';
const L_ENDE = '/* LESEN-FORMATE:END */';
const G_BEGIN = '/* GESTALTUNG-DEFINITION:BEGIN';
const STIL_ENDE = '\n  </style>\n</head>';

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

/* Dieselben Grundwerte als JS-Konstante _LESEN_ERSCHEINUNG_AB_WERK: auf sie fällt die Lese-App zurück, wenn ein Profil ein
   Token nicht setzt (_lesenErscheinungPruefen). Reihenfolge wie _LESEN_ERSCHEINUNG_ZUORDNUNG; '#ffffff' ist der Text-Kandidat Weiß. */
const AB_WERK_BEGIN = '/* LESEN-AB-WERK:BEGIN — erzeugt von tools/lesen-formate-backen.js aus dem Ab-Werk-Erscheinungsbild (Feld basis), dieselben Werte wie LESEN-TAG; nicht von Hand ändern */';
const AB_WERK_ENDE = '/* LESEN-AB-WERK:END */';
const AB_WERK_TOKENS = ['--akzent', '--tinte', '--tinte-weich', '--leer', '--linie', '--flaeche', '--flaeche-warm'];

function abWerkKonstanteErzeugen(modul = abWerkModul()) {
  const zu = Object.fromEntries(TAG_ZUORDNUNG);
  const e = AB_WERK_TOKENS.map((t) => "'" + t + "': '" + tagWert(modul, zu[t]) + "'");
  return AB_WERK_BEGIN + '\nconst _LESEN_ERSCHEINUNG_AB_WERK = Object.freeze({\n  ' + e.slice(0, 4).join(', ') + ',\n  '
    + e.slice(4).join(', ') + ", '#ffffff': '#ffffff',\n});\n" + AB_WERK_ENDE;
}

function mitAbWerkKonstante(text, modul) {
  const a = text.indexOf(AB_WERK_BEGIN); const b = text.indexOf(AB_WERK_ENDE);
  if (a < 0 || b < a || text.indexOf(AB_WERK_BEGIN, a + 1) >= 0) throw new Error('LESEN-AB-WERK nicht eindeutig gefunden');
  return text.slice(0, a) + abWerkKonstanteErzeugen(modul) + text.slice(b + AB_WERK_ENDE.length);
}
function abWerkKonstanteLesen(text) {
  const a = text.indexOf(AB_WERK_BEGIN); const b = text.indexOf(AB_WERK_ENDE);
  return a < 0 || b < a ? null : text.slice(a, b + AB_WERK_ENDE.length);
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
  const i = text.indexOf(STIL_ENDE);
  if (i < 0 || text.indexOf(STIL_ENDE, i + 1) >= 0) throw new Error('Ende von <style id="design-system"> nicht eindeutig gefunden');
  return text.slice(0, i) + '\n' + region + text.slice(i);
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--lesen');
  const ziel = i >= 0 ? path.resolve(args[i + 1]) : LESEN;
  const text = fs.readFileSync(ziel, 'utf8');
  const region = regionErzeugen();
  if (args.includes('--check')) {
    if (regionLesen(text) !== region) { console.error('LESEN-FORMATE weicht von der Quelle ab: node tools/lesen-formate-backen.js'); process.exit(1); }
    if (abWerkKonstanteLesen(text) !== abWerkKonstanteErzeugen()) { console.error('LESEN-AB-WERK weicht von der Quelle ab: node tools/lesen-formate-backen.js'); process.exit(1); }
    console.log('LESEN-FORMATE entspricht der Quelle');
    return;
  }
  const neu = mitAbWerkKonstante(mitRegion(text, region));
  if (neu !== text) fs.writeFileSync(ziel, neu);
  console.log((neu !== text ? 'geschrieben: ' : 'unverändert: ') + path.relative(REPO, ziel));
}

module.exports = { abWerkKonstanteErzeugen, abWerkKonstanteLesen, regionErzeugen, nachtErzeugen, nachtWert, NACHT_ZUORDNUNG, tagErzeugen, tagWert, TAG_ZUORDNUNG, regionLesen, regionSpanne, mitRegion, L_BEGIN, L_ENDE, LESEN };
if (require.main === module) main();
