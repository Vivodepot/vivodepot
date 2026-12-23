#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   teilen-erscheinung-backen.js — die Teilen-Seiten tragen die Token der App, gebacken, nicht abgeschrieben (30.11.2026)
   ────────────────────────────────────────────────────────────────────────
   share/anfrage.html und share/empfangen.html laden je genau ein eigenes Stilblatt (CSP style-src 'self', keine Inline-Stile,
   kein Abruf von der App). Bisher standen ihre Farben dort als Literale („aus vivodepot.html übernommen“) und liefen der App
   davon. Dieser Erzeuger schreibt in share/anfrage.css, share/empfangen.css und share/style.css (Ablegen und Zurücknehmen,
   seit 21.12.2026) denselben Bereich TEILEN-ERSCHEINUNG:
     1. die Farb-Token aus dem Ab-Werk-Erscheinungsbild (ERSCHEINUNGSBILD_AB_WERK_PFAD in tools/lib/vier-produkte.js), Ebene
        `basis`; dazu die Ebenen `dunkel` (prefers-color-scheme: dark) und `hochkontrast` (prefers-contrast: more), je nur
        die Token, die das Modul dort setzt. Ein anderes Ab-Werk-Bild ändert App, Studio und Teilen-Seiten zugleich;
     2. die Grundwerte der Gestaltungsdefinition (tools/erscheinung/definition.json, Schicht 1: Abstände, Radien, Gewichte …),
        derselbe Block wie in der App (tools/gestaltung-definition.js, blockBauen);
     3. die Formatvorlagen VD-FORMATE aus tools/erscheinung/vd-formate.css, Zeichen für Zeichen wie im Studio, dazu ihr Block
        „dunkel“ unter prefers-color-scheme und die Ebene `hochkontrast` unter prefers-contrast, beide an .vd-formate.
   Das handgepflegte CSS der Seiten verweist nur auf diese Token und trägt nur Anordnung; das Aussehen der Elemente kommt aus
   den Klassen .vd-* der Formatvorlagen, die Wurzel .vd-formate sitzt am body. Nichts wird erfunden: fehlt ein Token in `basis`, bricht
   der Erzeuger ab.

     node tools/teilen-erscheinung-backen.js                 Bereich in beiden Stilblättern neu schreiben
     node tools/teilen-erscheinung-backen.js --check         Exit 1, wenn ein Bereich nicht dem Modul und der Definition entspricht
     node tools/teilen-erscheinung-backen.js --modul <pfad>  ein anderes Erscheinungsbild-Modul (Proben)
     node tools/teilen-erscheinung-backen.js --css <pfad>    nur dieses Stilblatt (Proben; mehrfach möglich)
     node tools/teilen-erscheinung-backen.js --marke <pfad>  ein anderes Marken-Modul für share/marke.json
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const { ERSCHEINUNGSBILD_AB_WERK_PFAD: MODUL, MARKE_VIVODEPOT_PFAD: MARKE_MODUL } = require('./lib/vier-produkte.js');
/* Die Marke der Seiten zum Ablegen und Zurücknehmen (21.12.2026): Name und Adressen aus dem Marken-Modul, als share/marke.json
   neben den Seiten (sie laden sie über sprache.js). Ein anderes Marken-Modul ändert App und Teilen-Seiten zugleich. */
const MARKE_ZIEL = path.join(REPO, 'share', 'marke.json');
function markeErzeugen(marke) {
  if (!marke || marke.modulTyp !== 'branding' || typeof marke.name !== 'string' || !marke.adressen) throw new Error('kein Marken-Modul mit Name und Adressen');
  for (const k of ['shlAblage', 'shlZuruecknehmen']) if (typeof marke.adressen[k] !== 'string') throw new Error('Marken-Modul ohne Adresse ' + k);
  return JSON.stringify({ herkunft: 'erzeugt von tools/teilen-erscheinung-backen.js aus dem Marken-Modul, nicht von Hand ändern', name: marke.name, adressen: { shlAblage: marke.adressen.shlAblage, shlZuruecknehmen: marke.adressen.shlZuruecknehmen } }, null, 2) + '\n';
}
const ZIELE = Object.freeze([path.join(REPO, 'share', 'anfrage.css'), path.join(REPO, 'share', 'empfangen.css'), path.join(REPO, 'share', 'style.css')]);
const BEGIN = '/* TEILEN-ERSCHEINUNG:BEGIN — erzeugt von tools/teilen-erscheinung-backen.js aus dem Erscheinungsbild-Modul und der Gestaltungsdefinition, nicht von Hand ändern */';
const ENDE = '/* TEILEN-ERSCHEINUNG:END */';

/* Die Farb-Token, die die Teilen-Seiten tragen (Text, Flächen, Linie, Aktion, Fehler, Verweis). */
const TOKENS = Object.freeze(['--ink', '--ink2', '--ink3', '--cream', '--white', '--line', '--salbei-dunkel', '--salbei-mid',
  '--salbei-light', '--auf-akzent', '--error', '--link']);
const EBENEN = Object.freeze([
  { name: 'dunkel', media: '@media (prefers-color-scheme: dark)' },
  { name: 'hochkontrast', media: '@media (prefers-contrast: more)' },
]);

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
  const hk = modul.hochkontrast || {};
  const da = TOKENS.filter((t) => typeof hk[t] === 'string');
  if (da.length) zeilen.push('@media (prefers-contrast: more) { .vd-formate { ' + da.map((t) => t + ': ' + hk[t] + ';').join(' ') + ' } }');
  return zeilen;
}

function regionLesen(text) {
  const a = text.indexOf(BEGIN), e = text.indexOf(ENDE);
  if (a < 0 || e < a || text.indexOf(BEGIN, a + 1) >= 0) return null;
  return text.slice(a, e + ENDE.length);
}

function main() {
  const argv = process.argv.slice(2);
  const check = argv.includes('--check');
  const iM = argv.indexOf('--modul');
  const modulPfad = iM >= 0 ? path.resolve(argv[iM + 1]) : path.resolve(MODUL);
  const ziele = argv.flatMap((a, i) => (a === '--css' ? [path.resolve(argv[i + 1])] : []));
  const region = regionErzeugen(JSON.parse(fs.readFileSync(modulPfad, 'utf8')));
  let drift = 0;
  for (const ziel of ziele.length ? ziele : ZIELE) {
    const text = fs.readFileSync(ziel, 'utf8');
    const alt = regionLesen(text);
    if (alt == null) { console.error('teilen-erscheinung: ' + path.basename(ziel) + ' trägt den Bereich TEILEN-ERSCHEINUNG nicht genau einmal'); process.exit(1); }
    if (alt === region) continue;
    if (check) { console.error('teilen-erscheinung: DRIFT — ' + path.basename(ziel) + '; Abhilfe: node tools/teilen-erscheinung-backen.js'); drift++; continue; }
    fs.writeFileSync(ziel, text.replace(alt, () => region));
    console.log('teilen-erscheinung: Bereich geschrieben in ' + path.basename(ziel));
  }
  if (!ziele.length) {
    const iMa = argv.indexOf('--marke');
    const marke = markeErzeugen(JSON.parse(fs.readFileSync(iMa >= 0 ? path.resolve(argv[iMa + 1]) : MARKE_MODUL, 'utf8')));
    const ist = fs.existsSync(MARKE_ZIEL) ? fs.readFileSync(MARKE_ZIEL, 'utf8') : null;
    if (ist !== marke) {
      if (check) { console.error('teilen-erscheinung: DRIFT — marke.json; Abhilfe: node tools/teilen-erscheinung-backen.js'); drift++; }
      else { fs.writeFileSync(MARKE_ZIEL, marke); console.log('teilen-erscheinung: marke.json geschrieben'); }
    }
  }
  if (drift) process.exit(1);
  if (check) console.log('teilen-erscheinung: kein Drift');
}

if (require.main === module) main();
module.exports = { regionErzeugen, regionLesen, formateZeilen, markeErzeugen, TOKENS, ZIELE, BEGIN, ENDE, MODUL, MARKE_MODUL, MARKE_ZIEL, VD_FORMATE };
