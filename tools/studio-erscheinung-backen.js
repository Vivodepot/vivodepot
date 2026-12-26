#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   studio-erscheinung-backen.js — das Studio trägt dasselbe Erscheinungsbild wie die App, gebacken, nicht abgeschrieben
   ────────────────────────────────────────────────────────────────────────────
   Studio-Neugestaltung A+ mit Glas, Wagen S0 (08.10.2026). Das Studio lädt kein CSS aus der App und kein Modul zur
   Laufzeit; bisher standen seine Farben als Literale in der Datei („Werte 1:1 übernommen“) und liefen der App davon.
   Dieser Erzeuger bäckt aus dem Erscheinungsbild-Modul der App eine Region in vivodepot-studio.html. Vorgabe ist das Modul, das
   auch die vier Produkte ab Werk tragen (ERSCHEINUNGSBILD_AB_WERK_PFAD in tools/lib/vier-produkte.js), kein eigener fester Pfad:
   ein anderes Ab-Werk-Bild ändert App und Studio zugleich (24.11.2026, „wir bauen modular, also bauen wir einmal“).
     1. die Schrift des Moduls (@font-face, woff2 aus `schriften`);
     2. die Grund-Tokens aus der Ebene `basis` (TOKENS unten, Wert unverändert);
     3. das Glas: je ROLLE die Deklarationen, die das Modul der entsprechenden Fläche der App gibt (Hintergrund, Unschärfe,
        Schatten), auf die Fläche des Studios umgesetzt; dazu der deckende Rückfall, den das Modul für „Transparenz
        reduzieren“ und ohne backdrop-filter setzt. Das Studio legt denselben Rückfall zusätzlich auf `forced-colors`.
   Nichts wird erfunden: ein Wert, der im Modul nicht steht, steht nicht in der Region. Fehlt eine Rolle im Modul, bricht
   der Erzeuger ab, statt still eine Fläche ohne Glas zu bauen.

   Dazu eine zweite Region STUDIO-FORMATE: die Grundwerte der Gestaltungsdefinition (tools/erscheinung/definition.json, Schicht 1)
   und der Block VD-FORMATE (Formatvorlagen je Elementart, U2-ADR-525 Schicht 3) aus tools/erscheinung/vd-formate.css — dieselbe
   Quelle wie die App; das handgepflegte CSS des Studios verweist auf diese Token statt auf freie Zahlen. Er hängt an der Wurzelklasse .vd-formate (am body) und an den
   Klassen .vd-*, die das Studio seinen Elementen gibt (vdFormatKlassen im Studio); das handgepflegte CSS setzt dort keine Form.

     node tools/studio-erscheinung-backen.js                 stil-Teil studio-formate neu schreiben (K-S2: nicht mehr in den Kern)
     node tools/studio-erscheinung-backen.js --check         Exit 1 bei Drift des stil-Teils, einer Region im Kern oder eines Umbruchpunkts
     node tools/studio-erscheinung-backen.js --modul <pfad>  ein anderes Modul (Proben)
     node tools/studio-erscheinung-backen.js --studio <pfad> eine andere Studio-Datei (Proben)
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const STUDIO = path.join(REPO, 'vivodepot-studio.html');
const { ERSCHEINUNGSBILD_AB_WERK_PFAD: MODUL } = require('./lib/vier-produkte.js');
const BEGIN = '/* STUDIO-ERSCHEINUNG:BEGIN — erzeugt von tools/studio-erscheinung-backen.js aus dem Erscheinungsbild-Modul der App, nicht von Hand ändern */';
const ENDE = '/* STUDIO-ERSCHEINUNG:END */';
const F_BEGIN = '/* STUDIO-FORMATE:BEGIN — erzeugt von tools/studio-erscheinung-backen.js aus VD-FORMATE (tools/gestaltung-definition.js), nicht von Hand ändern */';
const F_ENDE = '/* STUDIO-FORMATE:END */';
/* Dieselbe Quelle wie die App: die Grundwerte der Definition (Schicht 1, blockBauen: Abstände, Radien, Trefferfläche, Gewichte,
   Zeilenhöhen, Maße) und die Formatvorlagen VD-FORMATE, geladen aus tools/erscheinung/vd-formate.css (gebacken aus Definition und
   Ab-Werk-Modul). Nur für Proben mit einem anderen Modul wird VD-FORMATE hier aus jenem Modul gebacken. */
function formateErzeugen(modulPfad, marken) {
  // marken: { begin, ende } für eine andere Oberfläche (Lese-App, tools/lesen-formate-backen.js); Vorgabe die Marken des Studios.
  const mb = (marken && marken.begin) || F_BEGIN, me = (marken && marken.ende) || F_ENDE;
  const g = require('./gestaltung-definition.js');
  const grund = g.blockBauen(g.definitionLaden()).replace(/^ {2}/gm, '');
  const formate = modulPfad && path.resolve(modulPfad) !== path.resolve(MODUL) ? g.vorlagenBacken({ modul: modulPfad }) : fs.readFileSync(g.FORMATE, 'utf8');
  // Der Block der Definition steht VOR der Region STUDIO-FORMATE, nicht in ihr: zwei Bereiche nebeneinander, kein verschachtelter.
  // Verschachtelte Marker liest tools/herkunftsort-pruefen.js als unpaarig (region-unpaarig); beide zusammen sind eine Spanne.
  return grund + '\n' + mb + '\n' + formate.trimEnd() + '\n' + me;
}
const G_BEGIN = '/* GESTALTUNG-DEFINITION:BEGIN', G_ENDE_ZEILE = '/* GESTALTUNG-DEFINITION:END */\n';
/* Die Spanne [Anfang, Ende) aus Definitionsblock und Region STUDIO-FORMATE; der Block zählt nur mit, wenn er unmittelbar davor steht. */
function formateSpanne(text) {
  const a = text.indexOf(F_BEGIN), e = text.indexOf(F_ENDE);
  if (a < 0 || e < a) return null;
  const g = text.lastIndexOf(G_BEGIN, a);
  const anfang = g >= 0 && text.slice(g, a).endsWith(G_ENDE_ZEILE) && text.slice(g, a).indexOf(G_BEGIN, 1) < 0 ? g : a;
  return [anfang, e + F_ENDE.length];
}
function formateLesen(studioText) {
  const s = formateSpanne(studioText);
  return s ? studioText.slice(s[0], s[1]) : null;
}

/* Die Grund-Tokens, die das Studio aus der Ebene `basis` übernimmt. */
const TOKENS = Object.freeze(['--ink', '--ink2', '--ink3', '--salbei-dunkel', '--salbei-mid', '--salbei-light', '--cream', '--white', '--line', '--gold', '--gold-soft', '--error', '--info', '--dialog-deckkraft',
  '--logo-gold-1', '--logo-gold-2', '--logo-gold-3', '--logo-gruen-1', '--logo-gruen-2', '--logo-gruen-3']);   // Verlaufsfarben des Zeichens (28.11.2026)

/* Die Flächen: welche Fläche der App (Selektor im Modul, ohne den Modus-Vorsatz) welcher Fläche des Studios entspricht. */
const MODUS = 'html:not(.dark-mode):not(.high-contrast) ';
const ROLLEN = Object.freeze([
  { name: 'grundflaeche', app: '#app .content', studio: 'body' },
  { name: 'kopf', app: '.topbar', studio: 'header.app' },
  { name: 'karte', app: '#app .karte', studio: '.kachel, .palette, .eigenschaften, .karte-innen, .bsp-karte, .weg-liste li, .fs, .blatt-meta, .bk-blatt, .as-telefon' },
  { name: 'dialog', app: '#modal-rueck .modal', studio: 'dialog.dlg' },
  { name: 'vorschau', app: '.vorfuehrung-spalte', studio: '.vorschau.hat-felder, .as-rechts' },
]);
/* Nur diese Eigenschaften machen das Glas einer Fläche aus; alles andere (Abstände, Variablen der App) bleibt draußen. */
const GLAS_EIGENSCHAFTEN = Object.freeze(['background', 'background-color', 'background-attachment', '-webkit-backdrop-filter', 'backdrop-filter', 'box-shadow', 'border-radius']);
const RUECKFALL_MEDIA = '@media (prefers-reduced-transparency: reduce)';
const OHNE_FILTER_SUPPORTS = '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))';

/* Regeln eines Stylesheets als { kontext: ['@media …'], selektoren: [...], dekl: [[eig, wert], …] }. Kommentare fallen weg. */
function regelnLesen(css) {
  const ohne = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
  const raus = [];
  const gehe = (s, kontext) => {
    let i = 0;
    while (i < s.length) {
      const j = s.indexOf('{', i);
      if (j < 0) break;
      const kopf = s.slice(i, j).trim();
      let tiefe = 1, k = j + 1;
      while (tiefe && k < s.length) { if (s[k] === '{') tiefe++; else if (s[k] === '}') tiefe--; k++; }
      const rumpf = s.slice(j + 1, k - 1);
      if (kopf.startsWith('@')) gehe(rumpf, kontext.concat([kopf.replace(/\s+/g, ' ')]));
      else raus.push({ kontext, selektoren: _selektorListe(kopf), dekl: _deklarationen(rumpf) });
      i = k;
    }
  };
  gehe(ohne, []);
  return raus;
}
function _selektorListe(kopf) {
  const teile = []; let tiefe = 0, akt = '';
  for (const z of kopf) {
    if (z === '(') tiefe++; else if (z === ')') tiefe--;
    if (z === ',' && !tiefe) { teile.push(akt.trim().replace(/\s+/g, ' ')); akt = ''; } else akt += z;
  }
  if (akt.trim()) teile.push(akt.trim().replace(/\s+/g, ' '));
  return teile;
}
function _deklarationen(rumpf) {
  const raus = []; let tiefe = 0, akt = '';
  for (const z of rumpf) {
    if (z === '(') tiefe++; else if (z === ')') tiefe--;
    if (z === ';' && !tiefe) { _dekl(akt, raus); akt = ''; } else akt += z;
  }
  _dekl(akt, raus);
  return raus;
}
function _dekl(t, raus) {
  const i = t.indexOf(':');
  if (i < 0) return;
  const eig = t.slice(0, i).trim().toLowerCase(), wert = t.slice(i + 1).trim().replace(/\s+/g, ' ');
  if (eig && wert) raus.push([eig, wert]);
}

/* Die Deklarationen, die das Modul einer App-Fläche im hellen Modus gibt, in einem Kontext; spätere Regeln gewinnen. */
function glasFuer(regeln, appSelektor, kontext) {
  const gesucht = MODUS + appSelektor;
  const dekl = new Map();
  for (const r of regeln) {
    if (r.kontext.join(' ') !== kontext.join(' ')) continue;
    if (!r.selektoren.includes(gesucht)) continue;
    for (const [eig, wert] of r.dekl) if (GLAS_EIGENSCHAFTEN.includes(eig)) { dekl.delete(eig); dekl.set(eig, wert); }
  }
  return dekl;
}

const _block = (selektor, dekl, einzug = '') => einzug + selektor + ' { ' + [...dekl].map(([e, w]) => e + ': ' + w + ';').join(' ') + ' }';

function regionErzeugen(modul) {
  if (!modul || modul.modulTyp !== 'erscheinungsbild') throw new Error('kein Erscheinungsbild-Modul');
  const zeilen = [BEGIN, '/* Quelle: Modul „' + modul.id + '“ */'];
  // Nur die Bildschirmschriften (woff2); die TTF-Einträge des Moduls sind für das PDF und gehören nicht ins Studio.
  for (const s of (modul.schriften || []).filter((x) => typeof x.woff2 === 'string')) {
    // Die Datenzeile steht allein (nur `src:`): so trennt der Zuschnitt-Wächter Schriftdaten sauber vom Text (nurDataUrl).
    zeilen.push('@font-face { font-family: "' + s.familie + '"; font-weight: ' + s.gewicht + '; font-style: ' + (s.stil || 'normal') + '; font-display: swap;',
      '  src: url(data:font/woff2;base64,' + s.woff2 + ') format("woff2");', '}');
  }
  const basis = modul.basis || {};
  const fehlend = TOKENS.filter((t) => typeof basis[t] !== 'string');
  if (fehlend.length) throw new Error('Token fehlt in der Ebene basis: ' + fehlend.join(', '));
  const wurzelIndex = zeilen.length;
  zeilen.push(':root { ' + TOKENS.map((t) => t + ': ' + basis[t] + ';').join(' ') + ' }');
  const css = (modul.stil && Object.values(modul.stil).join('\n')) || '';
  const regeln = regelnLesen(css);
  // Die Stopps des Zeichens (Symbol vd-logo, byte-gleich mit der App) tragen Klassen .logo-v1 bis -v6; ihre Regeln stehen in der Stilquelle
  // des Moduls und werden von dort übernommen, nicht abgeschrieben (28.11.2026). Fehlen sie, bricht der Erzeuger ab.
  const logoStopps = css.match(/\.logo-v\d \{ stop-color: var\(--logo-[a-z]+-\d\); \}/g) || [];
  if (logoStopps.length !== 6) throw new Error('das Modul trägt nicht die sechs Regeln .logo-v1 bis -v6 (gefunden: ' + logoStopps.length + ')');
  zeilen.push(logoStopps.join(' '));
  const rueckfall = [], ohneFilter = [];
  for (const rolle of ROLLEN) {
    const glas = glasFuer(regeln, rolle.app, []);
    if (!glas.size) throw new Error('Rolle „' + rolle.name + '“: das Modul gibt der Fläche ' + rolle.app + ' kein Glas');
    zeilen.push('/* ' + rolle.name + ' = App ' + rolle.app + ' */');
    zeilen.push(_block(rolle.studio, glas));
    const r = glasFuer(regeln, rolle.app, [RUECKFALL_MEDIA]);
    if (r.size) rueckfall.push(_block(rolle.studio, r, '  '));
    const o = glasFuer(regeln, rolle.app, [OHNE_FILTER_SUPPORTS]);
    if (o.size) ohneFilter.push(_block(rolle.studio, o, '  '));
  }
  if (!rueckfall.length) throw new Error('das Modul setzt keinen Rückfall für „Transparenz reduzieren“');
  zeilen.push('/* deckender Rückfall: aus dem Modul für „Transparenz reduzieren“, im Studio auch im Hochkontrast (forced-colors) */');
  zeilen.push('@media (prefers-reduced-transparency: reduce), (forced-colors: active) {', ...rueckfall, '}');
  if (ohneFilter.length) zeilen.push(OHNE_FILTER_SUPPORTS + ' {', ...ohneFilter, '}');
  // Rohwerte der Stil-Teile stehen als Token (--sg-*, --dm-*) im Stil des Moduls (M-2, 18.12.2026): was die gebackenen Flächen davon lesen,
  // kommt mit seinem Wert aus dem Stil in die :root-Zeile, sonst bliebe die Fläche im Studio ohne Farbe.
  const gelesen = [...new Set((zeilen.join('\n').match(/var\(--(?:sg|dm)-[\w-]+\)/g) || []).map((v) => v.slice(4, -1)))];
  // Die Token stehen in einem :root-Block des Stils (nicht in der Basis des Moduls); ein Wert nur nachts hat hier nichts zu suchen.
  const wertVon = (t) => { const m = css.match(new RegExp('(?:^|[{;\\s])' + t + ':\\s*([^;}]+);')); return m ? m[1].trim() : null; };
  const ohneWert = gelesen.filter((t) => wertVon(t) === null);
  if (ohneWert.length) throw new Error('Token der Stil-Teile ohne Wert im Stil des Moduls: ' + ohneWert.join(', '));
  zeilen[wurzelIndex] = zeilen[wurzelIndex].replace(/ \}$/, ' ' + gelesen.map((t) => t + ': ' + wertVon(t) + ';').join(' ') + ' }');
  zeilen.push(ENDE);
  return zeilen.join('\n');
}

function regionLesen(studioText) {
  const a = studioText.indexOf(BEGIN), e = studioText.indexOf(ENDE);
  if (a < 0 || e < a) return null;
  return studioText.slice(a, e + ENDE.length);
}
function studioMitRegion(studioText, region) {
  const alt = regionLesen(studioText);
  if (alt == null) throw new Error('vivodepot-studio.html trägt keine Region STUDIO-ERSCHEINUNG');
  return studioText.replace(alt, () => region);
}

/* Für die Farb-Wächter (tools/erzeuger-marken-palette-pruefen.js, tools/abgeloeste-farben-pruefen.js; Wort der Gegenlesung
   08.10.2026): die Region trägt die Farben des App-Moduls, nicht abgeschriebene. Ausgeblendet wird sie NUR, wenn es sie genau
   einmal gibt (BEGIN und END je einmal, in dieser Reihenfolge) und sie Zeichen für Zeichen der Region entspricht, die
   regionErzeugen HIER aus dem Modul erzeugt — kein Flag, keine Umgebung, kein früherer Lauf. Sonst bleibt der Text, wie er ist
   (jede Farbe darin wird geprüft), und `fehler` nennt den Grund. Die Ausblendung ist zeilentreu (Leerzeichen, Zeilenumbrüche bleiben). */
function regionGeprueftAusblenden(text, modul) {
  const r = _erscheinungAusblenden(text, modul);
  if (r.fehler || !/STUDIO-FORMATE:(BEGIN|END)/.test(r.text)) return r;
  const nB = (r.text.match(/STUDIO-FORMATE:BEGIN/g) || []).length, nE = (r.text.match(/STUDIO-FORMATE:END/g) || []).length;
  if (nB !== 1 || nE !== 1 || r.text.indexOf(F_BEGIN) < 0 || r.text.indexOf(F_ENDE) < r.text.indexOf(F_BEGIN)) return { text, ausgeblendet: false, fehler: 'Region STUDIO-FORMATE nicht genau einmal (BEGIN ' + nB + '×, END ' + nE + '×)' };
  let soll;
  try { soll = formateErzeugen(); } catch (x) { return { text, ausgeblendet: false, fehler: 'Region STUDIO-FORMATE nicht erzeugbar: ' + x.message }; }
  const [a, e] = formateSpanne(r.text);
  if (r.text.slice(a, e) !== soll) return { text, ausgeblendet: false, fehler: 'Region STUDIO-FORMATE weicht von VD-FORMATE ab' };
  return { text: r.text.slice(0, a) + soll.replace(/[^\n]/g, ' ') + r.text.slice(e), ausgeblendet: r.ausgeblendet, fehler: null };
}
function _erscheinungAusblenden(text, modul) {
  const nBegin = (String(text).match(/STUDIO-ERSCHEINUNG:BEGIN/g) || []).length;
  const nEnde = (String(text).match(/STUDIO-ERSCHEINUNG:END/g) || []).length;
  if (!nBegin && !nEnde) return { text, ausgeblendet: false, fehler: null };
  if (nBegin !== 1 || nEnde !== 1 || text.indexOf(BEGIN) < 0 || text.indexOf(ENDE) < text.indexOf(BEGIN)) {
    return { text, ausgeblendet: false, fehler: 'Region STUDIO-ERSCHEINUNG nicht genau einmal (BEGIN ' + nBegin + '×, END ' + nEnde + '×)' };
  }
  const a = text.indexOf(BEGIN), e = text.indexOf(ENDE) + ENDE.length;
  let soll;
  try { soll = regionErzeugen(modul || JSON.parse(fs.readFileSync(MODUL, 'utf8'))); } catch (x) { return { text, ausgeblendet: false, fehler: 'Region nicht erzeugbar: ' + x.message }; }
  if (text.slice(a, e) !== soll) return { text, ausgeblendet: false, fehler: 'Region STUDIO-ERSCHEINUNG weicht vom Modul ab' };
  return { text: text.slice(0, a) + soll.replace(/[^\n]/g, ' ') + text.slice(e), ausgeblendet: true, fehler: null };
}

/* Umbruchpunkte aus der Definition (27.11.2026, Umbauplan Schritt 5). Jede Breitenbedingung im Studio, in CSS wie im Skript, trägt
   hinter sich die Marke ihrer Rolle, z. B. `@media (max-width: 767px) /* umbruch: schmal *\/` oder
   `matchMedia('(min-width: 768px)' /* umbruch: breit *\/)`. Das Backen setzt die Zahl aus tools/erscheinung/definition.json
   (grundwerte.umbrueche): schmal = max-width schmal_bis_px, breit = min-width breit_ab_px, dreispaltig = max-width
   dreispaltig_ab_px − 1. Eine Rolle, die die Definition noch nicht trägt, bleibt stehen und wird als offen gemeldet. */
const UMBRUCH_MARKE = /\((min|max)-width: (\d+)px\)(['"]?\s*)\/\* umbruch: (schmal|breit|dreispaltig) \*\//g;
function umbruecheSetzen(text, definition) {
  const u = (definition && definition.grundwerte && definition.grundwerte.umbrueche) || {};
  const soll = {
    schmal: Number.isInteger(u.schmal_bis_px) ? ['max', u.schmal_bis_px] : null,
    breit: Number.isInteger(u.breit_ab_px) ? ['min', u.breit_ab_px] : null,
    dreispaltig: Number.isInteger(u.dreispaltig_ab_px) ? ['max', u.dreispaltig_ab_px - 1] : null,
  };
  const offen = new Set();
  let zahl = 0;
  const neu = String(text).replace(UMBRUCH_MARKE, (alle, art, px, zwischen, rolle) => {
    zahl++;
    const s = soll[rolle];
    if (!s) { offen.add(rolle); return alle; }
    if (s[0] !== art) throw new Error('umbruch: ' + rolle + ' verlangt ' + s[0] + '-width, im Studio steht ' + art + '-width');
    return '(' + art + '-width: ' + s[1] + 'px)' + zwischen + '/* umbruch: ' + rolle + ' */';
  });
  return { text: neu, zahl, offen: [...offen] };
}
function definitionLaden() { return JSON.parse(fs.readFileSync(require('./gestaltung-definition.js').DEFINITION, 'utf8')); }

/* K-S2 (19.12.2026): das Studio trägt keine Gestaltung mehr im Kern. Die Regionen STUDIO-ERSCHEINUNG und STUDIO-FORMATE sind aus
   vivodepot-studio.html heraus; die Werte reisen im Erscheinungsbild-Modul des Studios (tools/erscheinung/erscheinungsbild-studio-modul.json,
   id studio), angewandt beim Start aus abWerkModule('erscheinungsbild'). Dieser Erzeuger schreibt darum nur noch den stil-Teil
   studio-formate (Grundwerte der Definition und VD-FORMATE) nach tools/erscheinung/stil/studio-formate.css; das Modul baut
   tools/erscheinungsbild-modul.js daraus (Befehl in STUDIO_MODUL_BAUEN). In den Kern schreibt er nichts: die Umbruchpunkte
   prüft er dort nur (--check). */
const STIL_FORMATE = path.join(REPO, 'tools', 'erscheinung', 'stil', 'studio-formate.css');
const STUDIO_MODUL_BAUEN = 'node tools/erscheinungsbild-modul.js --quelle tools/erscheinung/studio.css --ziel tools/erscheinung/erscheinungsbild-studio-modul.json --id studio --modul-typ erscheinungsbild-studio --stil-reihenfolge tools/erscheinung/stil-reihenfolge-studio.json --schriften tools/erscheinung/schriften.json';
/* Die handgeschriebenen stil-Teile des Studios, deren Breitenbedingungen eine Umbruch-Marke tragen; das Modul trägt keine Kommentare. */
const STIL_MIT_UMBRUCH = ['studio-stil.css', 'studio-stil-spaet.css', 'studio-namen.css', 'studio-werte.css'].map((d) => path.join(REPO, 'tools', 'erscheinung', 'stil', d));
const STIL_FORMATE_KOPF = '/* stil-Teil studio-formate des Studio-Moduls — erzeugt von tools/studio-erscheinung-backen.js aus tools/erscheinung/definition.json\n'
  + '   (Grundwerte) und VD-FORMATE (tools/erscheinung/vd-formate.css); nicht von Hand ändern. Danach das Modul neu bauen (STUDIO_MODUL_BAUEN). */\n';
function stilFormateErzeugen(modulPfad) {
  return STIL_FORMATE_KOPF + umbruecheSetzen(formateErzeugen(modulPfad), definitionLaden()).text + '\n';
}

function main() {
  const argv = process.argv.slice(2);
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const modulPfad = arg('--modul') || MODUL;
  const studioPfad = arg('--studio') || STUDIO;
  const zielPfad = arg('--ziel') || STIL_FORMATE;
  const soll = stilFormateErzeugen(modulPfad);
  const text = fs.readFileSync(studioPfad, 'utf8');
  const u = umbruecheSetzen(text, definitionLaden());
  if (argv.includes('--check')) {
    let rot = false;
    if (!fs.existsSync(zielPfad) || fs.readFileSync(zielPfad, 'utf8') !== soll) {
      console.error('studio-erscheinung-backen --check: DRIFT — ' + path.relative(REPO, zielPfad) + ' entspricht nicht VD-FORMATE. node tools/studio-erscheinung-backen.js, danach ' + STUDIO_MODUL_BAUEN);
      rot = true;
    }
    if (regionLesen(text) != null || formateLesen(text) != null) {
      console.error('studio-erscheinung-backen --check: ' + path.relative(REPO, studioPfad) + ' trägt wieder eine gebackene Gestaltungs-Region (K-S2: Werte nur im Modul).');
      rot = true;
    }
    if (u.text !== text) {
      console.error('studio-erscheinung-backen --check: DRIFT — ein Umbruchpunkt in ' + path.relative(REPO, studioPfad) + ' entspricht nicht der Definition (von Hand nachziehen, der Erzeuger schreibt nicht in den Kern).');
      rot = true;
    }
    for (const p of STIL_MIT_UMBRUCH) {
      const css = fs.readFileSync(p, 'utf8');
      if (umbruecheSetzen(css, definitionLaden()).text !== css) {
        console.error('studio-erscheinung-backen --check: DRIFT — ein Umbruchpunkt in ' + path.relative(REPO, p) + ' entspricht nicht der Definition.');
        rot = true;
      }
    }
    if (rot) process.exit(1);
    if (u.offen.length) console.log('studio-erscheinung-backen --check: offen, die Definition trägt noch nicht: ' + u.offen.join(', '));
    console.log('studio-erscheinung-backen --check: kein Drift.');
    return;
  }
  const alt = fs.existsSync(zielPfad) ? fs.readFileSync(zielPfad, 'utf8') : null;
  if (alt !== soll) fs.writeFileSync(zielPfad, soll);
  if (u.text !== text) console.log('studio-erscheinung-backen: ein Umbruchpunkt im Studio weicht von der Definition ab (nicht geschrieben, von Hand nachziehen).');
  if (u.offen.length) console.log('studio-erscheinung-backen: offen, die Definition trägt noch nicht: ' + u.offen.join(', '));
  console.log('studio-erscheinung-backen: ' + path.relative(REPO, zielPfad) + ' ' + (alt !== soll ? 'geschrieben' : 'unverändert') + '. Danach: ' + STUDIO_MODUL_BAUEN);
}

module.exports = { STIL_MIT_UMBRUCH, stilFormateErzeugen, STIL_FORMATE, STUDIO_MODUL_BAUEN, umbruecheSetzen, UMBRUCH_MARKE, formateErzeugen, formateLesen, formateSpanne, F_BEGIN, F_ENDE, regionErzeugen, regionGeprueftAusblenden, regionLesen, studioMitRegion, regelnLesen, glasFuer, ROLLEN, TOKENS, BEGIN, ENDE, MODUL, STUDIO };
if (require.main === module) main();
