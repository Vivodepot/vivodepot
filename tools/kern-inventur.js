#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   kern-inventur.js — zählt je Klasse, was im Kern fest steht und in Module oder Templates gehört
   ────────────────────────────────────────────────────────────────────────────
   Grundsatz (19.12.2026): Der Kern trägt nur Struktur. Gestaltung, Sprache, Rechtsraum, Inhalte, Formate und Listen,
   die Module benennen, kommen aus Modulen und Templates. Nichts davon kommt wieder in den Kern.

   Gegenstand: der V1-Kern — vivodepot.html, vivodepot-lesen.html, vivodepot-studio.html, sw.js, vivodepot-vc-issuer.html,
   vivodepot-schluessel-teilen.html, vivodepot-krypto-kern-PORT-VERBATIM.js, pages/sw.js, firefox-erweiterung/background.js
   (DATEI_ZU) und jede .html-, .js- und .css-Datei in share/, share/austausch/, pod/ und abholen/ (KERN_ORDNER). Der
   Style-Guide ist ein Abbild der App, kein Kern, und wird nicht gemessen.
   Gezählt wird Code ohne Kommentare und ohne erzeugte Regionen (NAME:BEGIN … NAME:END). Ausnahme ist die Klasse
   „modul-listen“: dort sind die erzeugten Listen selbst der Befund, sie zählt Einträge in diesen Regionen.

   Klassen (Musterzählung, heuristisch; sie misst Größenordnung und Ort, nicht jede Einzelheit):
     gestaltung   CSS-Deklarationen mit Literal (Farbe, Rundung, Abstand, Schrift, Schatten, Token mit Wert) in <style>,
                  style="…", .style.x = …, cssText; Hex/RGB in Skript; PDF-Aufrufe mit Zahl; Farbattribute im Markup;
                  Marke (Adresse oder Name des Produkts als Literal). Je Treffer gezählt.
     sprache      Zeile mit natürlichsprachigem Literal ohne Rückfall an einen Textschlüssel. Je Zeile gezählt.
     rechtsraum   Gesetze und §, Behörden, landesgebundene Dokumente, Formate und Verfahren. Je Zeile gezählt.
     inhalte      Bereichs-, Feld-, Dokumentart- und Lebenslage-Kennungen als Literal; dazu nach der Form: Zeilen mit
                  `kennung` als Literal und ein Modul (`modulTyp`) als feste Konstante. Je Zeile gezählt.
     formate      Code-Zeilen in Format- und Zuordnungstabellen (…_FORMATE, …_MAPPING, …_ZUORDNUNG, …_ABBILDUNG). Je Zeile.
     modul-listen Einträge in erzeugten Listen, die Module benennen (Regionen …-KERN, ABWERK-…, REZEPT-FINGERABDRUECKE-…,
                  SCHUTZ-SCHLUESSEL-…, ZUSICHERUNGS-SCHLUESSEL…, …AUSGELIEFERT…, …_BEKANNT außer AB_WERK_…) und Zeilen in
                  Deklarationen, die Module oder Marken aufzählen. Je Zeile.
   Die Muster stehen hier im Werkzeug und lesen keine andere Datei des Repos, damit es in jeder Fassung gleich misst.

   Grundlinie (tools/kern-inventur-grundlinie.json): je Klasse × Datei × Gruppe die gemessene Zahl, exakt. Gruppe ist die
   umschließende Deklaration auf oberster Ebene, „<style>“ für Stilblöcke, „(markup)“ für HTML, der Regionsname in Klasse 6.
   Höher oder neue Gruppe → rot („neuer Treffer im Kern“). Niedriger → rot („Grundlinie senken“), bis
   --grundlinie-schreiben im selben Commit senkt. Das Schreiben hebt nie an und legt keine Gruppe an. Ziel je Klasse: 0.
   Grenze: Fällt in derselben Gruppe ein Treffer weg und kommt einer dazu, bleibt die Zahl gleich.

   Aufruf:
     node tools/kern-inventur.js                         → Exit 0 grün, 1 rot; Summen je Klasse
     node tools/kern-inventur.js --grundlinie-schreiben  → senkt auf den Ist-Wert (nie anheben)
     node tools/kern-inventur.js --bericht <datei.tsv>   → jede Fundstelle: Klasse, Datei, Zeile, Gruppe, Art, Auszug
     node tools/kern-inventur.js --repo <pfad>           → einen anderen Baum messen (gegen dessen Grundlinie)
     node tools/kern-inventur.js --klasse-neu-messen <k> → eine Klasse neu messen, wenn sie scharf gestellt wird (Schalter SCHARF)
   Probe: tests/kern-inventur-ratsche.test.js (Rot-Beweis: ein zusätzliches border-radius: 7px im Kern).
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const GRUNDLINIE_REL = path.join('tools', 'kern-inventur-grundlinie.json');
// Schlüssel ohne Punkt, damit ein JSON-Pfad jeden Deckel einzeln adressieren kann.
const DATEI_ZU = Object.freeze({
  haupt: 'vivodepot.html',
  lesen: 'vivodepot-lesen.html',
  studio: 'vivodepot-studio.html',
  sw: 'sw.js',
  // V1-Kern außerhalb der App (Entscheidung 19.12.2026): Aussteller, Schlüssel teilen und drei Dateien, die bei 0 stehen bleiben.
  issuer: 'vivodepot-vc-issuer.html',
  schluesselTeilen: 'vivodepot-schluessel-teilen.html',
  portVerbatim: 'vivodepot-krypto-kern-PORT-VERBATIM.js',
  pagesSw: 'pages/sw.js',
  firefoxHintergrund: 'firefox-erweiterung/background.js',
});
/* Kern-Ordner: jede .html-, .js- und .css-Datei direkt darin ist Kern (Teilen, Austausch, Pod-Brücke, Abholseite). Der
   Schlüssel ist der Pfad; eine neue Datei mit Treffern ist darum sofort rot, eine entfernte senkt die Grundlinie. */
const KERN_ORDNER = Object.freeze(['share', 'share/austausch', 'pod', 'abholen']);
const DATEIEN = Object.keys(DATEI_ZU);

function kernDateien(repo = REPO) {
  const aus = { ...DATEI_ZU };
  for (const o of KERN_ORDNER) {
    const voll = path.join(repo, o);
    if (!fs.existsSync(voll)) throw new Error('kern-inventur: Kern-Ordner fehlt: ' + o + ' — ein Wächter über einen fehlenden Ordner prüft nichts');
    const liste = fs.readdirSync(voll).filter((f) => /\.(html|js|css)$/.test(f) && fs.statSync(path.join(voll, f)).isFile()).sort();
    if (!liste.length) throw new Error('kern-inventur: Kern-Ordner ohne Datei: ' + o);
    for (const f of liste) aus[o + '/' + f] = o + '/' + f;
  }
  return aus;
}
const dateiName = (d) => DATEI_ZU[d] || d;
const artVon = (pfad) => (pfad.endsWith('.css') ? 'css' : pfad.endsWith('.js') ? 'js' : 'html');
const schluesselVon = (...objekte) => [...new Set(objekte.flatMap((o) => Object.keys(o || {})))].sort();
const KLASSEN = Object.freeze(['gestaltung', 'sprache', 'rechtsraum', 'inhalte', 'formate', 'modul-listen']);
/* Schalter je Klasse: scharf = ein neuer Treffer ist rot. „modul-listen“ misst, ist aber noch nicht scharf (Entscheidung
   vom 19.12.2026): bis der Einlass über das Release-Manifest landet, wachsen die Fingerabdruck-Listen mit jedem
   Zug. Der Commit, der diesen Einlass landet, stellt hier auf true und misst die Klasse neu:
   node tools/kern-inventur.js --klasse-neu-messen modul-listen  (eine höhere Summe braucht dort das Wort im Register). */
const SCHARF = Object.freeze({
  gestaltung: true, sprache: true, rechtsraum: true, inhalte: true, formate: true, 'modul-listen': false,
});
const LANGE_ZEILE = 5000; // eingebettete Daten (Base64, Bilder) sind keine Kernlogik

/* ── Zeilenleser ─────────────────────────────────────────────────────────── */
const REGION = /\b([A-Z][A-Za-z0-9_-]*[A-Za-z0-9]):(BEGIN|END)\b/;
const DEKL = /^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|^(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/;

/* Liefert je Zeile { nr, code, ctx, region, gruppe }. ctx: 'style' | 'script' | 'markup'.
   code ist die Zeile ohne Kommentare. region ist der Name der innersten erzeugten Region oder null. */
function zeilenLesen(text, art = 'html') {
  if (art === true) art = 'js';
  if (art === false) art = 'html';
  const istCss = art === 'css';
  const istSkriptDatei = art === 'js' || istCss; // beide wechseln nie den Kontext
  const aus = [];
  const regionen = [];
  let ctx = istCss ? 'style' : istSkriptDatei ? 'script' : 'markup';
  let gruppe = istCss ? '<style>' : istSkriptDatei ? '(oberste Ebene)' : '(markup)';
  let blockKom = false;
  let htmlKom = false;
  const zeilen = text.split('\n');
  for (let i = 0; i < zeilen.length; i++) {
    const roh = zeilen[i];
    const r = REGION.exec(roh);
    if (r && /\/\*|<!--|\/\//.test(roh)) {
      if (r[2] === 'BEGIN') regionen.push(r[1]);
      else { const k = regionen.lastIndexOf(r[1]); if (k >= 0) regionen.length = k; }
      continue;
    }
    if (!istSkriptDatei && ctx === 'markup') {
      if (/<style[\s>]/i.test(roh) && !/<\/style>/i.test(roh)) { ctx = 'style'; gruppe = '<style>'; blockKom = false; continue; }
      if (/<script[\s>]/i.test(roh) && !/<\/script>/i.test(roh)) { ctx = 'script'; gruppe = '(oberste Ebene)'; blockKom = false; continue; }
    } else if (!istSkriptDatei && ctx === 'style' && /<\/style>/i.test(roh)) { ctx = 'markup'; gruppe = '(markup)'; continue; }
    else if (!istSkriptDatei && ctx === 'script' && /^\s*<\/script>/i.test(roh)) { ctx = 'markup'; gruppe = '(markup)'; continue; }
    if (roh.length > LANGE_ZEILE) continue;
    let c = roh;
    if (ctx === 'markup') {
      if (htmlKom) { const e = c.indexOf('-->'); if (e < 0) continue; htmlKom = false; c = c.slice(e + 3); }
      c = c.replace(/<!--.*?-->/g, '');
      const s = c.indexOf('<!--'); if (s >= 0) { htmlKom = true; c = c.slice(0, s); }
    } else {
      if (blockKom) { const e = c.indexOf('*/'); if (e < 0) continue; blockKom = false; c = c.slice(e + 2); }
      c = c.replace(/\/\*.*?\*\//g, '');
      const s = c.indexOf('/*');
      if (s >= 0 && !/['"`][^'"`]*\/\*/.test(c.slice(0, s + 2))) { blockKom = true; c = c.slice(0, s); }
      if (ctx === 'script') {
        if (/^\s*\/\//.test(c)) continue;
        c = c.replace(/\s\/\/\s.*$/, '');
        const d = DEKL.exec(roh);
        if (d) gruppe = d[1] || d[2];
      }
    }
    if (!c.trim()) continue;
    aus.push({ nr: i + 1, code: c, ctx, region: regionen.length ? regionen[regionen.length - 1] : null, gruppe });
    if (!istSkriptDatei && ctx === 'script' && /<\/script>\s*$/i.test(roh)) { ctx = 'markup'; gruppe = '(markup)'; }
  }
  return aus;
}

/* ── Klasse gestaltung ───────────────────────────────────────────────────── */
const EIGENSCHAFT = {
  farbe: /^(color|background|background-color|background-image|border|border-(top|right|bottom|left)|border-color|outline|outline-color|fill|stroke|stop-color|accent-color|caret-color|text-decoration-color)$/,
  rundung: /^border(-(top|bottom)-(left|right))?-radius$/,
  abstand: /^(padding|margin|gap|row-gap|column-gap)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/,
  schrift: /^(font|font-size|font-family|font-weight|letter-spacing)$/,
  schatten: /^(box-shadow|text-shadow)$/,
};
const FARBE = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(|\b(white|black|red|green|blue|gray|grey|orange|yellow|navy|silver|purple|teal)\b/;
const LAENGE = /(^|[\s(,/])-?(\d*\.)?\d+(px|rem|em|pt|vh|vw|ch)\b/;
const NEUTRALE_SCHRIFT = /VAR|inherit|initial|unset|sans-serif|serif|monospace|system-ui|ui-[a-z]+/g;

function gestaltungsArt(prop, wert) {
  const v = wert.replace(/var\(--[\w-]+(,[^)]*)?\)/gi, 'VAR').replace(/!important/g, '').trim();
  if (prop.startsWith('--')) return (FARBE.test(v) || LAENGE.test(v)) ? 'token' : null;
  for (const [art, re] of Object.entries(EIGENSCHAFT)) {
    if (!re.test(prop)) continue;
    if (art === 'farbe') return FARBE.test(v) ? art : (LAENGE.test(v) ? 'mass' : null); // border: 1px solid var(--x)
    if (art === 'schrift') {
      if (prop === 'font-family') return /[a-z]/i.test(v.replace(NEUTRALE_SCHRIFT, '').replace(/[\s,'"]/g, '')) ? art : null;
      if (prop === 'font-weight') return /\b\d{3}\b/.test(v) ? art : null;
      return LAENGE.test(v) ? art : null;
    }
    if (art === 'schatten') return (FARBE.test(v) || LAENGE.test(v)) ? art : null;
    return LAENGE.test(v) ? art : null;
  }
  // Jede weitere Eigenschaft mit festem Wert: Maße (outline, outline-offset, Randbreiten, width, min-height, max-width,
  // Umbruchgrenzen …), Ebene (z-index) und Zeilenhöhe als Zahl. Auch Werte im Schutz-Stil zählen: was ein Modul tragen
  // kann, steht nicht fest im Kern.
  if (prop === 'z-index') return /^-?\d+$/.test(v) ? 'ebene' : null;
  if (prop === 'line-height') return /^(\d*\.)?\d+$/.test(v) || LAENGE.test(v) ? 'zeilenhoehe' : null;
  if (LAENGE.test(v)) return 'mass';
  return null;
}

function deklarationenIn(text) {
  const aus = [];
  for (const m of text.matchAll(/(--[\w-]+|[a-z][a-z-]*)\s*:\s*([^;{}]+)/g)) aus.push([m[1], m[2]]);
  return aus;
}

function gestaltung(z) {
  const arten = [];
  const c = z.code;
  if (z.ctx === 'style') {
    for (const [p, w] of deklarationenIn(c)) { const a = gestaltungsArt(p, w); if (a) arten.push(a); }
    return arten;
  }
  for (const m of c.matchAll(/style\s*=\s*(\\?["'])(.*?)\1/g)) {
    for (const [p, w] of deklarationenIn(m[2])) { const a = gestaltungsArt(p, w); if (a) arten.push('inline-' + a); }
  }
  if (z.ctx === 'markup') {
    // Stilblock auf einer Zeile: <style …>…</style>
    for (const m of c.matchAll(/<style\b[^>]*>(.*?)<\/style>/gi)) {
      for (const [p, w] of deklarationenIn(m[1])) { const a = gestaltungsArt(p, w); if (a) arten.push(a); }
    }
    for (const _ of c.matchAll(/\b(fill|stroke|stop-color|color|content|bgcolor)\s*=\s*["']#[0-9a-fA-F]{3,8}["']/g)) arten.push('markup-farbe');
  } else {
    for (const m of c.matchAll(/\.style\.([a-zA-Z]+)\s*=\s*(['"`])([^'"`]*)\2/g)) {
      const a = gestaltungsArt(m[1].replace(/[A-Z]/g, (x) => '-' + x.toLowerCase()), m[3]); if (a) arten.push('js-' + a);
    }
    for (const m of c.matchAll(/(cssText\s*\+?=|setProperty\()\s*(['"`])([^'"`]*)\2/g)) {
      for (const [p, w] of deklarationenIn(m[3])) { const a = gestaltungsArt(p, w); if (a) arten.push('js-' + a); }
    }
    for (const _ of c.matchAll(/['"`]#[0-9a-fA-F]{3,8}['"`]/g)) arten.push('js-farbe');
    for (const _ of c.matchAll(/\b(rgba?|hsla?)\(\s*\d/g)) arten.push('js-farbe');
    if (/\.(setFillColor|setTextColor|setDrawColor|setFontSize|setLineWidth|setLineDash)\(\s*[\d#'"[]/.test(c)) arten.push('pdf');
  }
  for (const _ of c.matchAll(/https?:\/\/[a-z0-9.-]*vivodepot\.(?:de|org|eu|com)\b/gi)) arten.push('marke-adresse');
  if (/(['"`>]|\btitle\s*=\s*")[^'"`<]*\bVivodepot\b/.test(c)) arten.push('marke-name');
  return arten;
}

/* ── Klasse sprache ──────────────────────────────────────────────────────── */
const LITERAL = /(['"`])((?:(?!\1)[^\\]|\\.)*?)\1/g;
function natuerlich(t) {
  return /^[A-ZÄÖÜ][a-zäöüß]+[ ,][^]*[a-zäöüß]{2,}/.test(t) || (/[äöüß]/.test(t) && / [a-zäöüßA-ZÄÖÜ]{2,}/.test(t));
}
const INTERN_MELDUNG = /\bthrow\b|console\.|Error\(|\bassert/;
const RUECKFALL = /STRINGS\s*&&|STRINGS\.|\|\|\s*['"`]|\?\?\s*['"`]|Text\(\s*['"][\w.:#-]+['"]\s*,|_\w*[tT]ext\w*\(|data-i18n|data-text|data-t=|data-t-[a-z-]+=/;
function sprache(z) {
  if (z.ctx === 'style') return [];
  const c = z.code;
  if (INTERN_MELDUNG.test(c)) return [];
  let treffer = false;
  for (const m of c.matchAll(LITERAL)) {
    const t = m[2].replace(/\$\{[^}]*\}/g, '').replace(/<[^>]*>/g, ' ').trim();
    if (t.length >= 6 && natuerlich(t)) { treffer = true; break; }
  }
  if (!treffer) {
    const h = c.match(/>([^<>{}'"`]{6,})</);
    if (h && natuerlich(h[1].trim())) treffer = true;
    else if (z.ctx === 'markup' && /^\s*[^<>{}=]{6,}\s*$/.test(c) && natuerlich(c.trim())) treffer = true;
    else { const a = c.match(/(?:aria-label|title|placeholder|alt)="([^"]{4,})"/); if (a && natuerlich(a[1])) treffer = true; }
  }
  if (!treffer || RUECKFALL.test(c)) return [];
  return ['fest'];
}

/* ── Klassen rechtsraum und inhalte: Muster je Art ───────────────────────── */
const RECHTSRAUM = Object.freeze({
  gesetz: /§\s*\d+[a-z]?|\b(BGB|SGB|ZPO|FamFG|BeurkG|AO|EStG|ErbStG|GBO|PStG|BMG|PAuswG|AufenthG|BtOG|VwVfG|HGB|BDSG|TTDSG)\b/u,
  behoerde: /(Finanzamt|Standesamt|Nachlassgericht|Betreuungsgericht|Amtsgericht|Bürgeramt|Meldebehörde|Ausländerbehörde|Versorgungsamt|Rentenversicherung|Bundeszentralamt|Bundesministerium|\bBMJV?\b|\bNotar|Krankenkasse|Pflegekasse|Jobcenter|Familienkasse|Vorsorgeregister|\bZVR\b|Bundesnotarkammer)/u,
  dokument: /(Personalausweis|Reisepass|Aufenthaltstitel|Schwerbehindertenausweis|Erbschein|Steuer-?ID|Steueridentifikationsnummer|Steuernummer|Sozialversicherungsnummer|Rentenversicherungsnummer|Krankenversichertennummer|\beGK\b|Organspendeausweis|Patientenverfügung|Vorsorgevollmacht|Betreuungsverfügung)/u,
  format: /\\d\{5\}|\[0-9\]\{5\}|\bDE\d{2}\b|DE\\d|['"]DE['"]|['"]de-DE['"]|Europe\/Berlin|['"]\+49|\bEUR\b|['"]€['"]/u,
  verfahren: /\b(ELSTER|XJustiz|XMeld|XPersonenstand|XInneres|OZG|BundID|ePA|gematik|KBV|Pflegegrad|GdB)\b/u,
});
const INHALTE = Object.freeze({
  bereich: /['"`](identity|people|mobility|finance|health|education|socialInsurance|advanceCare|administration|housing|emergencyPreparedness|pets|personal|digitalEstate|work|insurance)['"`]/,
  feld: /\b(feldId|feld|unterFeldId|zielFeld|quellFeld)\s*:\s*['"][a-z][A-Za-z0-9_.]+['"]|\bfelder\s*:\s*\[\s*['"][a-z]/,
  dokumentart: /['"](patientenverfuegung|vorsorgevollmacht|betreuungsverfuegung|testament(-[a-z]+)?|sorgerechtsverfuegung|ki-verfuegung|living-will|enduring-power-of-attorney|custodianship-declaration|erbschein[a-z-]*|vollmachtBmj|pvBmj)['"]/,
  lebenslage: /\b(situation|wizard|anlass|lebenslage)(Id)?\s*(:|===?)\s*['"][a-z]/,
});
/* Form statt Liste (19.12.2026): ein Modul, das als feste Konstante im Kern steht, wird an seiner Form erkannt, nicht an
   einer Liste seiner Kennungen (die wächst mit jedem Modul). Gezählt wird jede Zeile mit `kennung` als Literal und ein
   `modulTyp`-Literal in einer Konstante (Name in Großbuchstaben); Bauer, die ein Modul erst erzeugen, sind Funktionen
   und zählen beim modulTyp nicht. */
const FORM_KENNUNG = /["']?\bkennung["']?\s*:\s*["'][a-z][\w-]*["']/;
const FORM_MODULTYP = /["']?\bmodulTyp["']?\s*:\s*["']/;
const KONSTANTE = /^_?[A-Z][A-Z0-9_]+$/;
function inhalte(z) {
  const a = nachMustern(INHALTE)(z);
  if (a.length || z.ctx !== 'script') return a;
  if (FORM_MODULTYP.test(z.code) && KONSTANTE.test(z.gruppe)) return ['modul-konstante'];
  if (FORM_KENNUNG.test(z.code)) return ['kennung'];
  return [];
}

function nachMustern(muster) {
  return (z) => {
    if (z.ctx === 'style') return [];
    for (const [art, re] of Object.entries(muster)) if (re.test(z.code)) return [art];
    return [];
  };
}

/* ── Klasse formate ──────────────────────────────────────────────────────── */
const FORMAT_DEKL = /^(?:[A-Z][A-Z0-9_]*_)?(?:FORMATE|MAPPING|ZUORDNUNG|ABBILDUNG)$|_(?:FORMATE|MAPPING|ZUORDNUNG|ABBILDUNG)$|^_IPS_TITEL$/;
function formate(z) {
  return (z.ctx === 'script' && FORMAT_DEKL.test(z.gruppe)) ? ['tabelle'] : [];
}

/* ── Klasse modul-listen ─────────────────────────────────────────────────── */
const LISTEN_REGION = /(-KERN$|^ABWERK-|^REZEPT-FINGERABDRUECKE|^SCHUTZ-SCHLUESSEL|^ZUSICHERUNGS-SCHLUESSEL|AUSGELIEFERT|_BEKANNT$)/;
const LISTEN_DEKL = /^(VORSORGE_MODULE|MARKEN_ADRESSEN|[A-Z][A-Z0-9_]*_BEKANNT)$/;
function istListenRegion(name) { return !!name && !/^AB_WERK_/.test(name) && LISTEN_REGION.test(name); }
function modulListen(z) {
  if (z.region) return (istListenRegion(z.region) && /['"]/.test(z.code)) ? ['region'] : [];
  return (z.ctx === 'script' && LISTEN_DEKL.test(z.gruppe) && /['"]/.test(z.code)) ? ['deklaration'] : [];
}

const PRUEFER = Object.freeze({
  gestaltung,
  sprache,
  rechtsraum: nachMustern(RECHTSRAUM),
  inhalte,
  formate,
  'modul-listen': modulListen,
});

/* ── Messen ──────────────────────────────────────────────────────────────── */
/* Misst einen Text. Liefert { zaehlung: {klasse: {gruppe: n}}, funde: [{klasse, nr, gruppe, art, auszug}] }. */
function messenText(text, art = 'html') {
  const zaehlung = Object.fromEntries(KLASSEN.map((k) => [k, {}]));
  const funde = [];
  for (const z of zeilenLesen(text, art)) {
    for (const k of KLASSEN) {
      if (z.region && k !== 'modul-listen') continue;
      const arten = PRUEFER[k](z);
      if (!arten.length) continue;
      const g = k === 'modul-listen' && z.region ? z.region : z.gruppe;
      zaehlung[k][g] = (zaehlung[k][g] || 0) + arten.length;
      for (const art of arten) funde.push({ klasse: k, nr: z.nr, gruppe: g, art, auszug: z.code.trim().slice(0, 160) });
    }
  }
  return { zaehlung, funde };
}

function messen(repo = REPO) {
  const ist = Object.fromEntries(KLASSEN.map((k) => [k, {}]));
  const funde = [];
  for (const [d, rel] of Object.entries(kernDateien(repo))) {
    const datei = path.join(repo, rel);
    if (!fs.existsSync(datei)) throw new Error('kern-inventur: Kerndatei fehlt: ' + rel + ' — ein Wächter über eine fehlende Datei prüft nichts');
    const { zaehlung, funde: f } = messenText(fs.readFileSync(datei, 'utf8'), artVon(rel));
    for (const k of KLASSEN) ist[k][d] = zaehlung[k];
    for (const x of f) funde.push({ ...x, datei: rel });
  }
  return { ist, funde };
}

const summeGruppen = (g) => Object.values(g || {}).reduce((s, n) => s + n, 0);
function summen(ist) {
  return Object.fromEntries(KLASSEN.map((k) => [k, Object.keys(ist[k] || {}).reduce((s, d) => s + summeGruppen(ist[k][d]), 0)]));
}

/* ── Prüfen gegen die Grundlinie ─────────────────────────────────────────── */
const SENKEN = 'senken: node tools/kern-inventur.js --grundlinie-schreiben';
function pruefen(ist, grundlinie, scharf = SCHARF) {
  const fehler = [];
  const deckel = grundlinie.deckel || {};
  for (const k of KLASSEN) {
    if (!deckel[k]) { fehler.push('Grundlinie ohne Klasse „' + k + '“'); continue; }
    if (!scharf[k]) continue;
    for (const d of schluesselVon((ist || {})[k], deckel[k])) {
      const soll = deckel[k][d] || {};
      const hat = (ist[k] || {})[d] || {};
      for (const [g, n] of Object.entries(hat)) {
        if (!(g in soll)) fehler.push(k + ' · ' + dateiName(d) + ': neuer Treffer im Kern in „' + g + '“ (' + n + ') — gehört in ein Modul oder Template');
        else if (n > soll[g]) fehler.push(k + ' · ' + dateiName(d) + ': neuer Treffer im Kern in „' + g + '“ (' + soll[g] + ' → ' + n + ') — gehört in ein Modul oder Template');
        else if (n < soll[g]) fehler.push(k + ' · ' + dateiName(d) + ': „' + g + '“ gesunken (' + soll[g] + ' → ' + n + '), Grundlinie im selben Commit ' + SENKEN);
      }
      for (const [g, n] of Object.entries(soll)) {
        if (!(g in hat)) fehler.push(k + ' · ' + dateiName(d) + ': „' + g + '“ ist leer (vorher ' + n + '), Grundlinie im selben Commit ' + SENKEN);
      }
    }
  }
  return fehler;
}

function grundlinieSenken(ist, alt, scharf = SCHARF) {
  const verweigert = [];
  const neu = { ...alt, deckel: {} };
  for (const k of KLASSEN) {
    // Eine noch nicht scharfe Klasse bleibt, wie sie steht: sie wird weder gesenkt noch angehoben.
    if (!scharf[k]) { neu.deckel[k] = (alt.deckel || {})[k] || {}; continue; }
    neu.deckel[k] = {};
    for (const d of schluesselVon((ist || {})[k], (alt.deckel || {})[k])) {
      const soll = ((alt.deckel || {})[k] || {})[d] || {};
      const zeile = {};
      for (const [g, n] of Object.entries((ist[k] || {})[d] || {})) {
        if (!(g in soll) || n > soll[g]) { verweigert.push(k + ' · ' + dateiName(d) + ': ' + g + ' ' + (soll[g] ?? 0) + ' → ' + n); if (soll[g]) zeile[g] = soll[g]; continue; }
        zeile[g] = n;
      }
      neu.deckel[k][d] = Object.fromEntries(Object.entries(zeile).filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b)));
    }
  }
  neu.summe = Object.fromEntries(KLASSEN.map((k) => [k, Object.keys(neu.deckel[k]).reduce((s, d) => s + summeGruppen(neu.deckel[k][d]), 0)]));
  return { neu, verweigert };
}

/* Misst eine Klasse neu (darf anheben). Nur für den Commit, der eine Klasse scharf stellt. */
function klasseNeuMessen(ist, alt, klasse) {
  if (!KLASSEN.includes(klasse)) throw new Error('kern-inventur: unbekannte Klasse ' + klasse);
  const frisch = grundlinieErstanlage(ist);
  const neu = { ...alt, deckel: { ...alt.deckel, [klasse]: frisch.deckel[klasse] } };
  neu.summe = Object.fromEntries(KLASSEN.map((k) => [k, Object.keys(neu.deckel[k] || {}).reduce((s, d) => s + summeGruppen(neu.deckel[k][d]), 0)]));
  return neu;
}

function grundlinieErstanlage(ist) {
  const deckel = {};
  for (const k of KLASSEN) {
    deckel[k] = {};
    for (const d of Object.keys((ist[k] || {})).sort()) deckel[k][d] = Object.fromEntries(Object.entries((ist[k] || {})[d] || {}).sort(([a], [b]) => a.localeCompare(b)));
  }
  return {
    zweck: 'Kern-Ratsche: je Klasse, Kerndatei und Gruppe die Zahl der Fundstellen, die in Module oder Templates gehören. Sinkt nur, Ziel 0. Werkzeug: tools/kern-inventur.js',
    datum: new Date().toISOString().slice(0, 10),
    ziel: 0,
    dateien: DATEI_ZU,
    summe: summen(ist),
    deckel,
  };
}

function grundlinieSchreiben(pfad, inhalt) {
  // Je Gruppe eine Zeile: Auszugs-Wagen, die verschiedene Gruppen senken, geben beim Pick keine Konflikte in derselben Zeile.
  fs.writeFileSync(pfad, JSON.stringify(inhalt, null, 1) + '\n');
}

function berichtSchreiben(pfad, funde) {
  const kopf = 'klasse\tdatei\tzeile\tgruppe\tart\tauszug';
  fs.writeFileSync(pfad, [kopf, ...funde.map((f) => [f.klasse, f.datei, f.nr, f.gruppe, f.art, f.auszug.replace(/\t/g, ' ')].join('\t'))].join('\n') + '\n');
}

function main() {
  const argv = process.argv.slice(2);
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const repo = path.resolve(arg('--repo') || REPO);
  const gPfad = path.join(repo, GRUNDLINIE_REL);
  const { ist, funde } = messen(repo);
  if (arg('--bericht')) berichtSchreiben(path.resolve(arg('--bericht')), funde);
  const kopf = Object.entries(summen(ist)).map(([k, n]) => k + ' ' + n).join(' · ');
  if (argv.includes('--erstanlage')) {
    if (fs.existsSync(gPfad)) { process.stderr.write('[kern-inventur] Grundlinie besteht schon; Erstanlage verweigert.\n'); process.exitCode = 1; return; }
    grundlinieSchreiben(gPfad, grundlinieErstanlage(ist));
    process.stdout.write('[kern-inventur] Grundlinie angelegt: ' + kopf + '\n');
    return;
  }
  const alt = JSON.parse(fs.readFileSync(gPfad, 'utf8'));
  if (arg('--klasse-neu-messen')) {
    const neu = klasseNeuMessen(ist, alt, arg('--klasse-neu-messen'));
    grundlinieSchreiben(gPfad, neu);
    process.stdout.write('[kern-inventur] Klasse ' + arg('--klasse-neu-messen') + ' neu gemessen: ' + neu.summe[arg('--klasse-neu-messen')]
      + ' (vorher ' + (alt.summe || {})[arg('--klasse-neu-messen')] + '). Eine höhere Summe braucht das Wort im Register (kern-inventur-summe).\n');
    return;
  }
  if (argv.includes('--grundlinie-schreiben')) {
    const { neu, verweigert } = grundlinieSenken(ist, alt);
    if (verweigert.length) {
      process.stderr.write('[kern-inventur] NICHT geschrieben — die Grundlinie sinkt nur, ein neuer Treffer gehört raus aus dem Kern:\n  - ' + verweigert.join('\n  - ') + '\n');
      process.exitCode = 1;
      return;
    }
    grundlinieSchreiben(gPfad, neu);
    process.stdout.write('[kern-inventur] Grundlinie gesenkt: ' + kopf + '\n');
    return;
  }
  const fehler = pruefen(ist, alt);
  if (fehler.length) {
    process.stderr.write('[kern-inventur] ROT (' + kopf + '):\n  - ' + fehler.join('\n  - ') + '\n');
    process.exitCode = 1;
    return;
  }
  const offen = KLASSEN.filter((k) => !SCHARF[k]);
  process.stdout.write('[kern-inventur] OK — Fundstellen im Kern je Klasse: ' + kopf + '. Ziel je Klasse: 0.'
    + (offen.length ? ' Misst nur, noch nicht scharf: ' + offen.join(', ') + '.' : '') + '\n');
}

module.exports = {
  zeilenLesen, messenText, messen, pruefen, grundlinieSenken, grundlinieErstanlage, klasseNeuMessen, summen,
  istListenRegion, kernDateien, KLASSEN, SCHARF, DATEIEN, DATEI_ZU, KERN_ORDNER, GRUNDLINIE_REL,
};
if (require.main === module) main();
