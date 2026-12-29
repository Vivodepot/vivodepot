'use strict';
/* ════════════════════════════════════════════════════════════════════════
   teilen-erscheinung-backen.js — der Bereich TEILEN-ERSCHEINUNG: die Teilen-Seiten tragen die Token der App (30.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Die Seiten unter share/ laden je genau ein eigenes Stilblatt (CSP style-src 'self', keine Inline-Stile, kein Abruf von der App).
   Diese Bibliothek baut den Bereich, den jedes dieser Stilblätter trägt:
     1. die Farb-Token aus dem Ab-Werk-Erscheinungsbild (ERSCHEINUNGSBILD_AB_WERK_PFAD in tools/lib/vier-produkte.js), Ebene
        `basis`; dazu die Ebenen `dunkel` (prefers-color-scheme: dark) und `hochkontrast` (prefers-contrast: more), je nur
        die Token, die das Modul dort setzt. Sind beide Einstellungen an, gilt die Ebene „Nacht mit hohem Kontrast“ des Moduls
        (Stilteil doppelmodus) unter einer eigenen Abfrage als letzte. Ein anderes Ab-Werk-Bild ändert App, Studio und Teilen-Seiten zugleich;
     2. die Grundwerte der Gestaltungsdefinition (tools/erscheinung/definition.json, Schicht 1: Abstände, Radien, Gewichte …),
        derselbe Block wie in der App (tools/gestaltung-definition.js, blockBauen);
     3. die Formatvorlagen VD-FORMATE aus tools/erscheinung/vd-formate.css, Zeichen für Zeichen wie im Studio, dazu ihr Block
        „dunkel“ unter prefers-color-scheme und die Ebene `hochkontrast` unter prefers-contrast, beide an .vd-formate.
   Seit dem 22.12.2026 liegt kein Stilblatt mehr unter share/: tools/lib/seiten-fertigen.js setzt den Bereich mit der Anordnung aus
   tools/erscheinung/seiten/ vor der Auslieferung zusammen. Die Anordnung verweist nur auf diese Token; das Aussehen der Elemente
   kommt aus den Klassen .vd-* der Formatvorlagen, die Wurzel .vd-formate sitzt am body. Nichts wird erfunden: fehlt ein Token in
   `basis`, bricht der Erzeuger ab. Als Aufruf schreibt die Datei share/marke.json aus dem Marken-Modul.

     node tools/teilen-erscheinung-backen.js                 share/marke.json neu schreiben
     node tools/teilen-erscheinung-backen.js --check         Exit 1, wenn share/marke.json nicht dem Marken-Modul entspricht
     node tools/teilen-erscheinung-backen.js --marke <pfad>  ein anderes Marken-Modul
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const { ERSCHEINUNGSBILD_AB_WERK_PFAD: MODUL, MARKE_VIVODEPOT_PFAD: MARKE_MODUL } = require('./lib/vier-produkte.js');
/* Die Marke der Seiten zum Ablegen und Zurücknehmen (21.12.2026): Name und Adressen aus dem Marken-Modul, als share/marke.json
   neben den Seiten (sie laden sie über sprache.js). Ein anderes Marken-Modul ändert App und Teilen-Seiten zugleich.
   `adressenNachRolle` (23.12.2026): welches Feld der Marke die Seite zum Zurücknehmen nennt, sagt transfers/link-address.js, dieselbe Quelldatei
   wie in App und Studio; die Ablage-Seite kennt nur die Rolle. `adressen` bleibt daneben stehen: eine noch zwischengespeicherte Fassung von
   upload.js liest es, und ohne die Adresse wäre ihr Link zum Zurücknehmen falsch. */
const MARKE_ZIEL = path.join(REPO, 'share', 'marke.json');
const LINK_ADDRESS = 'transfers/link-address.js';
const rolleZuFeld = (rolle) => require('./lib/source-files.js').functionsOf(LINK_ADDRESS, fs.readFileSync(path.join(REPO, LINK_ADDRESS), 'utf8')).addressName(rolle);
function markeErzeugen(marke) {
  if (!marke || marke.modulTyp !== 'branding' || typeof marke.name !== 'string' || !marke.adressen) throw new Error('kein Marken-Modul mit Name und Adressen');
  for (const k of ['shlAblage', 'shlZuruecknehmen']) if (typeof marke.adressen[k] !== 'string') throw new Error('Marken-Modul ohne Adresse ' + k);
  const zuruecknehmen = marke.adressen[rolleZuFeld('takeBack')];
  if (typeof zuruecknehmen !== 'string' || !/^https:\/\/[^\s"<>#]+$/.test(zuruecknehmen)) throw new Error('Marken-Modul ohne https-Adresse zum Zurücknehmen');
  return JSON.stringify({ herkunft: 'erzeugt von tools/teilen-erscheinung-backen.js aus dem Marken-Modul, nicht von Hand ändern', name: marke.name, adressen: { shlAblage: marke.adressen.shlAblage, shlZuruecknehmen: marke.adressen.shlZuruecknehmen }, adressenNachRolle: { takeBack: zuruecknehmen } }, null, 2) + '\n';
}
const BEGIN = '/* TEILEN-ERSCHEINUNG:BEGIN — erzeugt von tools/teilen-erscheinung-backen.js aus dem Erscheinungsbild-Modul und der Gestaltungsdefinition, nicht von Hand ändern */';
const ENDE = '/* TEILEN-ERSCHEINUNG:END */';

/* Die Farb-Token, die die Teilen-Seiten tragen (Text, Flächen, Linie, Aktion, Fehler, Verweis). */
const TOKENS = Object.freeze(['--ink', '--ink2', '--ink3', '--cream', '--white', '--line', '--salbei-dunkel', '--salbei-mid',
  '--salbei-light', '--auf-akzent', '--error', '--link']);
const EBENEN = Object.freeze([
  { name: 'dunkel', media: '@media (prefers-color-scheme: dark)' },
  { name: 'hochkontrast', media: '@media (prefers-contrast: more)' },
]);

/* Beide Geräte-Einstellungen zugleich. Die Abfrage für hohen Kontrast steht nach der für dunkel und setzt Tinte und Flächen auf hell;
   darum nennt dieser Block jedes Token, das sie setzt, mit dem Wert, der in der Anwendung bei beiden Modi gilt: der Ebene
   „Nacht mit hohem Kontrast“, sonst Nacht, sonst hoher Kontrast. */
const { doppelmodusLesen } = require('./erscheinungsbild-modul.js');
const MEDIA_DOPPEL = '@media (prefers-color-scheme: dark) and (prefers-contrast: more)';
function doppelTokens(modul, weitere = []) {
  const doppel = doppelmodusLesen(modul), hk = modul.hochkontrast || {}, dunkel = modul.dunkel || {};
  if (!Object.keys(doppel).length) return '';
  return [...TOKENS, ...weitere.filter((t) => !TOKENS.includes(t))].filter((t) => doppel[t] !== undefined || hk[t] !== undefined)
    .map((t) => t + ': ' + (doppel[t] ?? dunkel[t] ?? hk[t]) + ';').join(' ');
}

function regionErzeugen(modul, lesen = vdFormate) {
  if (!modul || modul.modulTyp !== 'erscheinungsbild') throw new Error('kein Erscheinungsbild-Modul');
  const basis = modul.basis || {};
  const fehlend = TOKENS.filter((t) => typeof basis[t] !== 'string');
  if (fehlend.length) throw new Error('Token fehlt in der Ebene basis: ' + fehlend.join(', '));
  const zeilen = [BEGIN, '/* Quelle: Modul „' + modul.id + '“ und tools/erscheinung/definition.json */'];
  zeilen.push(':root { color-scheme: light dark; ' + TOKENS.map((t) => t + ': ' + basis[t] + ';').join(' ') + ' }');
  for (const e of EBENEN) {
    const ebene = modul[e.name] || {};
    const da = TOKENS.filter((t) => typeof ebene[t] === 'string');
    if (da.length) zeilen.push(e.media + ' { :root { ' + da.map((t) => t + ': ' + ebene[t] + ';').join(' ') + ' } }');
  }
  const beide = doppelTokens(modul);
  if (beide) zeilen.push(MEDIA_DOPPEL + ' { :root { ' + beide + ' } }');
  const g = require('./gestaltung-definition.js');
  zeilen.push(g.blockBauen(g.definitionLaden()).replace(/^ {2}/gm, '').trimEnd());
  zeilen.push(...formateZeilen(modul, lesen));
  zeilen.push(ENDE);
  return zeilen.join('\n');
}

/* 3. Die Formatvorlagen VD-FORMATE (U2-ADR-525 Schicht 3) Zeichen für Zeichen aus tools/erscheinung/vd-formate.css, dieselbe Quelle
   wie App und Studio; die Seiten tragen die Wurzel .vd-formate am body. VD-FORMATE setzt seine Token an .vd-formate und schaltet
   dunkel über html.dark-mode bzw. .vd-dunkel; die Teilen-Seiten folgen dagegen der Einstellung des Geräts. Darum folgt der Block
   „dunkel“ von VD-FORMATE hier noch einmal unter prefers-color-scheme: dark, und die Ebene `hochkontrast` des Moduls unter
   prefers-contrast: more, beide an .vd-formate. Nichts davon ist abgeschrieben: alles kommt aus denselben zwei Quellen. */
const VD_FORMATE = path.join(REPO, 'tools', 'erscheinung', 'vd-formate.css');
function vdFormate() { return fs.readFileSync(VD_FORMATE, 'utf8'); }
function formateZeilen(modul, lesen) {
  const css = String(lesen()).trimEnd();
  const dunkel = /^[^{\n]*\.vd-dunkel[^{\n]*\{([^}]*)\}/m.exec(css);
  if (!dunkel) throw new Error('VD-FORMATE ohne Block für dunkel (.vd-dunkel)');
  const zeilen = [css, '@media (prefers-color-scheme: dark) { .vd-formate {' + dunkel[1].replace(/\s+$/, '') + ' } }'];
  // Regeln, die VD-FORMATE nur für die Nacht nennt (html.dark-mode .vd-formate .vd-…), folgen hier dem Gerät.
  const nacht = [...css.matchAll(/^html\.dark-mode (\.vd-formate \.[^,{\n]*[^,{\s])[^{\n]*(\{[^}\n]*\})/gm)].map((m) => m[1] + ' ' + m[2]).join(' ');
  if (nacht) zeilen.push('@media (prefers-color-scheme: dark) { ' + nacht + ' }');
  const hk = modul.hochkontrast || {};
  const da = TOKENS.filter((t) => typeof hk[t] === 'string');
  if (da.length) zeilen.push('@media (prefers-contrast: more) { .vd-formate { ' + da.map((t) => t + ': ' + hk[t] + ';').join(' ') + ' } }');
  // Die Token, die VD-FORMATE selbst für beide Modi nennt, dazu die Farb-Token der Seite.
  const block = /^html\.high-contrast\.dark-mode [^{\n]*\{([^}]*)\}/m.exec(css);
  const beide = doppelTokens(modul, block ? [...block[1].matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]) : []);
  const regeln = [...css.matchAll(/^html\.high-contrast\.dark-mode (\.vd-formate \.[^{\n]*\{[^}\n]*\})/gm)].map((m) => ' ' + m[1]).join('');
  if (beide) zeilen.push(MEDIA_DOPPEL + ' { .vd-formate { ' + beide + ' }' + regeln + ' }');
  return zeilen;
}

function regionLesen(text) {
  const a = text.indexOf(BEGIN), e = text.indexOf(ENDE);
  if (a < 0 || e < a || text.indexOf(BEGIN, a + 1) >= 0) return null;
  return text.slice(a, e + ENDE.length);
}

function main() {
  const argv = process.argv.slice(2);
  const iMa = argv.indexOf('--marke');
  const marke = markeErzeugen(JSON.parse(fs.readFileSync(iMa >= 0 ? path.resolve(argv[iMa + 1]) : MARKE_MODUL, 'utf8')));
  const ist = fs.existsSync(MARKE_ZIEL) ? fs.readFileSync(MARKE_ZIEL, 'utf8') : null;
  if (ist !== marke) {
    if (argv.includes('--check')) { console.error('teilen-erscheinung: DRIFT — marke.json; Abhilfe: node tools/teilen-erscheinung-backen.js'); process.exit(1); }
    fs.writeFileSync(MARKE_ZIEL, marke); console.log('teilen-erscheinung: marke.json geschrieben');
  }
  if (argv.includes('--check')) console.log('teilen-erscheinung: kein Drift');
}

if (require.main === module) main();
module.exports = { regionErzeugen, regionLesen, formateZeilen, markeErzeugen, TOKENS, BEGIN, ENDE, MODUL, MARKE_MODUL, MARKE_ZIEL, VD_FORMATE };
