#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════
   studio-textsatz-umstellen.js — die Oberflächentexte des Studios ziehen in die Textsatz-Module (02.12.2026,
   Befund STUDIO-OBERFLAECHE-NICHT-AUS-MODUL). Vorbild: tools/textsatz-umstellen.js (Kern, 813 Texte).
   ───────────────────────────────────────────────────────────
   WAS ES TUT: jedes `L('deutsch', 'english')` in vivodepot-studio.html wird `T('studio:<schlüssel>.text')`; eine Verkettung
   mit denselben Ausdrücken auf beiden Seiten wird `T('studio:…', { p1: ausdruck, … })` mit Platzhaltern `{p1}` im Text.
   Jedes `data-en`/`data-en-ph`/`data-en-aria`/`data-en-html` wird `data-t…="studio:<schlüssel>.text"`; der deutsche Text
   bleibt im Markup als Rückfall. Die Texte stehen danach in tools/textsatz-de-studio-modul.json (Quellsprache) und
   tools/textsatz-en-studio-modul.json; das Studio liest sie seit 19.12.2026 beim Start aus den Modulen ab Werk.

   DIE SICHERUNG IST EIN VERGLEICH, KEINE REGEX: für jede Stelle wertet das Werkzeug beide Seiten des alten Aufrufs aus, mit
   eindeutigen Markern statt der Ausdrücke, und vergleicht sie mit dem Text samt Platzhaltern, den es ins Modul schreibt. Weicht
   eine Stelle ab, schreibt es nichts. Was es nicht sicher umstellen kann (bedingte Verkettung, Paare aus Datentabellen), nennt
   es als Liste und lässt es stehen.

   Einmalig: nach der Umstellung ist das Modul die Quelle; das Werkzeug läuft nicht im Bau und nicht in der Suite.
   Aufruf: node tools/studio-textsatz-umstellen.js [--schreiben] [--nur-l | --nur-markup]   (ohne --schreiben: nur zählen)
   ═══════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const STUDIO = path.join(REPO, 'vivodepot-studio.html');
const MODUL = (sprache) => path.join(REPO, 'tools', 'textsatz-' + sprache + '-studio-modul.json');
const QUELLE = 'de', ZWEITE = 'en';

/* ── Scanner: Zeichenketten, Kommentare und Klammertiefe ── */
function stringEnde(s, j) {
  const q = s[j]; j++;
  while (j < s.length && s[j] !== q) { if (s[j] === '\\') j++; j++; }
  return j + 1;
}
// Argumente eines Aufrufs ab der Stelle hinter „(“; null, wenn die Klammer nicht schließt.
function argumenteAb(s, i) {
  const args = []; let tiefe = 0, start = i, j = i;
  while (j < s.length) {
    const c = s[j];
    if (c === '\'' || c === '"' || c === '`') { j = stringEnde(s, j); continue; }
    if (c === '/' && s[j + 1] === '/') { while (j < s.length && s[j] !== '\n') j++; continue; }
    if (c === '/' && s[j + 1] === '*') { j = s.indexOf('*/', j + 2) + 2; continue; }
    if (c === '(' || c === '[' || c === '{') tiefe++;
    else if (c === ')' || c === ']' || c === '}') {
      if (tiefe === 0) { args.push({ text: s.slice(start, j), von: start, bis: j }); return { args, ende: j + 1 }; }
      tiefe--;
    } else if (c === ',' && tiefe === 0) { args.push({ text: s.slice(start, j), von: start, bis: j }); start = j + 1; }
    j++;
  }
  return null;
}
// Bereiche, in denen kein Studio-Code steht: Kommentare, Bibliotheksblöcke (@vd-lib), Zeichenketten.
function codeBereiche(html) {
  const bloecke = [];
  const re = /<script(?: [^>]*)?>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(html))) {
    // Ein Bibliotheksblock steht hinter seinem Marker <!-- @vd-lib name="…" -->, zwischen dem vorigen Block und diesem.
    const vor = html.slice(html.lastIndexOf('</script>', m.index) + 1, m.index);
    if (/@vd-lib name=/.test(vor) || /^<script id="studio-pdf-schrift">/.test(m[0])) continue;
    bloecke.push({ von: m.index + m[0].indexOf('>') + 1, bis: m.index + m[0].length - '</script>'.length });
  }
  return bloecke;
}
/* Maske eines Codeblocks: Inhalt von Zeichenketten und Kommentaren wird zu Leerzeichen (Begrenzer bleiben), der Code in
   `${…}` eines Template-Literals bleibt Code. Positionen bleiben gleich; gesucht und geteilt wird auf der Maske, gelesen am
   Original. Regex-Literale erkennt die Maske an „/“ nach einem Operator oder einer öffnenden Klammer. */
function maske(s, von, bis) {
  const m = s.split('');
  const leer = (i) => { if (m[i] !== '\n') m[i] = ' '; };
  function code(j, ende, imTemplate) {
    let tiefe = 0;
    while (j < ende) {
      const c = s[j];
      if (imTemplate && c === '}' && tiefe === 0) return j;
      if (c === '{') tiefe++; else if (c === '}') tiefe--;
      if (c === '\'' || c === '"') { const e = stringEnde(s, j); for (let k = j + 1; k < e - 1; k++) leer(k); j = e; continue; }
      if (c === '`') { j = template(j + 1, ende); continue; }
      if (c === '/' && s[j + 1] === '/') { while (j < ende && s[j] !== '\n') { leer(j); j++; } continue; }
      if (c === '/' && s[j + 1] === '*') { const e = s.indexOf('*/', j + 2) + 2; for (let k = j; k < e; k++) leer(k); j = e; continue; }
      if (c === '/') {
        let k = j - 1; while (k >= von && /\s/.test(s[k])) k--;
        if (k < von || /[=(,:;!&|?{}\[+\-*%<>~^]/.test(s[k]) || /\b(return|typeof|case)$/.test(s.slice(Math.max(von, k - 6), k + 1))) {
          let e = j + 1, klasse = false;
          while (e < ende && (s[e] !== '/' || klasse)) { if (s[e] === '\\') e++; else if (s[e] === '[') klasse = true; else if (s[e] === ']') klasse = false; e++; }
          for (let x = j + 1; x < e; x++) leer(x);
          j = e + 1; continue;
        }
      }
      j++;
    }
    return j;
  }
  function template(j, ende) {
    while (j < ende && s[j] !== '`') {
      if (s[j] === '\\') { leer(j); leer(j + 1); j += 2; continue; }
      if (s[j] === '$' && s[j + 1] === '{') { j = code(j + 2, ende, true) + 1; continue; }
      leer(j); j++;
    }
    return j + 1;
  }
  code(von, bis, false);
  return m.join('');
}
// Aufrufe von L( in einem Codeblock, ohne Kommentare und Zeichenketten; Argumente am Original, geteilt auf der Maske.
function lAufrufe(s, von, bis) {
  const mk = maske(s, von, bis);
  const out = [];
  const re = /(^|[^A-Za-z0-9_$.])L\(/g; re.lastIndex = von; let m;
  while ((m = re.exec(mk)) && m.index < bis) {
    const j = m.index + m[1].length;
    const r = argumenteAb(mk, j + 2);
    if (r) out.push({ von: j, bis: r.ende, args: r.args.map((a) => ({ text: s.slice(a.von, a.bis), von: a.von, bis: a.bis })) });
  }
  return out;
}

const LITERAL = /^\s*(['"])(?:\\.|(?!\1)[^\\])*\1\s*$/;
const wert = (lit) => Function('"use strict"; return (' + lit + ');')();   // nur Literale aus der eigenen Datei
// Teile einer Verkettung auf oberster Ebene.
function teile(a) {
  const out = []; let tiefe = 0, start = 0;
  for (let j = 0; j < a.length; j++) {
    const c = a[j];
    if (c === '\'' || c === '"' || c === '`') { j = stringEnde(a, j) - 1; continue; }
    if ('([{'.includes(c)) tiefe++; else if (')]}'.includes(c)) tiefe--;
    else if (c === '+' && tiefe === 0) { out.push(a.slice(start, j).trim()); start = j + 1; }
    else if ((c === '?' || c === ':') && tiefe === 0) return null;   // bedingt auf oberster Ebene: von Hand
  }
  out.push(a.slice(start).trim());
  return out;
}

/* Eine Stelle einordnen: { art: 'literal'|'platzhalter'|'hand', de, en, werte } — de/en mit {pN} statt der Ausdrücke. */
function einordnen(argDe, argEn) {
  if (LITERAL.test(argDe) && LITERAL.test(argEn)) return { art: 'literal', de: wert(argDe), en: wert(argEn), werte: [] };
  const td = teile(argDe), te = teile(argEn);
  if (!td || !te) return { art: 'hand', grund: 'bedingt' };
  const ausdr = td.filter((t) => !LITERAL.test(t));
  const ausdrEn = te.filter((t) => !LITERAL.test(t));
  if (!ausdr.length) return { art: 'hand', grund: 'kein Literal' };
  const gleich = ausdr.length === ausdrEn.length && ausdr.slice().sort().join('\0') === ausdrEn.slice().sort().join('\0')
    && new Set(ausdr).size === ausdr.length;
  if (!gleich || td.every((t) => !LITERAL.test(t))) return { art: 'hand', grund: 'ungleiche Ausdrücke' };
  const name = new Map(ausdr.map((a, i) => [a, 'p' + (i + 1)]));
  const bau = (tt) => tt.map((t) => (LITERAL.test(t) ? wert(t) : '{' + name.get(t) + '}')).join('');
  const de = bau(td), en = bau(te);
  // Sicherung: mit Markern ausgewertet muss der alte Aufruf genau den neuen Text samt Platzhaltern ergeben.
  const marker = (t) => (LITERAL.test(t) ? t : JSON.stringify('{' + name.get(t) + '}'));
  if (wert(td.map(marker).join(' + ')) !== de || wert(te.map(marker).join(' + ')) !== en) return { art: 'hand', grund: 'Vergleich' };
  if (/\{p\d+\}/.test(td.filter((t) => LITERAL.test(t)).map(wert).join(''))) return { art: 'hand', grund: 'Platzhalter im Text' };
  return { art: 'platzhalter', de, en, werte: ausdr.map((a) => [name.get(a), a]) };
}

/* Schlüssel: lesbar aus den ersten Wörtern des deutschen Texts, fest für denselben Wortlaut. Gleicher deutscher Text mit
   anderem englischen Text bekommt einen eigenen Schlüssel (Zählsuffix). */
const FALTUNG = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue' };
function stamm(de) {
  const w = String(de).replace(/\{p\d+\}/g, ' ').replace(/[äöüßÄÖÜ]/g, (c) => FALTUNG[c]).normalize('NFKD').replace(/[^\x00-\x7f]/g, '')
    .split(/[^A-Za-z0-9]+/).filter(Boolean).slice(0, 5);
  if (!w.length) return 'text';
  return w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join('');
}
function schluesselVergabe() {
  const nach = new Map(), belegt = new Map();
  return (de, en) => {
    const id = de + '\u0000' + en;
    if (nach.has(id)) return nach.get(id);
    const s = stamm(de); const n = (belegt.get(s) || 0) + 1; belegt.set(s, n);
    const k = 'studio:' + s + (n > 1 ? n : '') + '.text';
    nach.set(id, k); return k;
  };
}

/* ── Markup: data-en*, an jedem Tag ── */
const MARKUP_ATTR = [['data-en-html', 'data-t-html', 'html'], ['data-en-aria', 'data-t-aria', 'aria-label'],
  ['data-en-ph', 'data-t-ph', 'placeholder'], ['data-en', 'data-t', 'text']];
const ent = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function markupStellen(html, grenze) {
  const out = []; const re = /<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=>"'\/]+(?:="[^"]*")?)*)\s*(\/?)>/g; let m;   // Attributwerte dürfen < und > tragen (data-en-html)
  while ((m = re.exec(html)) && m.index < grenze) {
    const attrs = m[2] || '';
    if (!/\sdata-en(-[a-z]+)?=/.test(attrs)) continue;
    for (const [alt, neu, art] of MARKUP_ATTR) {
      const am = new RegExp('\\s' + alt + '="([^"]*)"').exec(attrs);
      if (!am) continue;
      const en = ent(am[1]);
      let de = null;
      if (art === 'aria-label' || art === 'placeholder') { const d = new RegExp('\\s' + art + '="([^"]*)"').exec(attrs); de = d ? ent(d[1]) : null; }
      else {
        const zu = '</' + m[1] + '>'; const innen = html.slice(m.index + m[0].length, html.indexOf(zu, m.index + m[0].length));
        if (art === 'html') de = innen;
        else de = /</.test(innen) ? null : ent(innen);   // Text mit Kind-Elementen: von Hand
      }
      out.push({ tagVon: m.index, tagBis: m.index + m[0].length, attrVon: m.index + m[0].indexOf(am[0]), attrLaenge: am[0].length, alt, neu, art, de, en });
    }
  }
  return out;
}

function main() {
  const argv = process.argv.slice(2);
  const schreiben = argv.includes('--schreiben');
  const nurL = argv.includes('--nur-l'), nurMarkup = argv.includes('--nur-markup');
  let html = fs.readFileSync(STUDIO, 'utf8');
  const texte = { [QUELLE]: {}, [ZWEITE]: {} };
  for (const sp of [QUELLE, ZWEITE]) if (fs.existsSync(MODUL(sp))) Object.assign(texte[sp], JSON.parse(fs.readFileSync(MODUL(sp), 'utf8')).texte);
  const vergib = schluesselVergabe();
  for (const k of Object.keys(texte[QUELLE])) vergib(texte[QUELLE][k], texte[ZWEITE][k] || '');   // vorhandene Schlüssel bleiben
  const ersetzungen = []; const hand = []; const zahl = { literal: 0, platzhalter: 0, hand: 0, markup: 0, markupHand: 0 };

  if (!nurMarkup) {
    for (const b of codeBereiche(html)) {
      for (const a of lAufrufe(html, b.von, b.bis)) {
        const zeile = html.slice(0, a.von).split('\n').length;
        if (a.args.length !== 2) { zahl.hand++; hand.push([zeile, 'Argumentzahl']); continue; }
        const e = einordnen(a.args[0].text, a.args[1].text);
        if (e.art === 'hand') { zahl.hand++; hand.push([zeile, e.grund, html.slice(a.von, Math.min(a.bis, a.von + 120)).replace(/\s+/g, ' ')]); continue; }
        zahl[e.art]++;
        const k = vergib(e.de, e.en);
        if (texte[QUELLE][k] !== undefined && (texte[QUELLE][k] !== e.de || (texte[ZWEITE][k] || '') !== e.en)) throw new Error('Schlüssel doppelt vergeben: ' + k);
        texte[QUELLE][k] = e.de; texte[ZWEITE][k] = e.en;
        const neu = e.werte.length ? 'T(' + JSON.stringify(k).replace(/"/g, '\'') + ', { ' + e.werte.map(([n, x]) => n + ': ' + x).join(', ') + ' })'
          : 'T(' + JSON.stringify(k).replace(/"/g, '\'') + ')';
        ersetzungen.push({ von: a.von, bis: a.bis, neu });
      }
    }
  }
  if (!nurL) {
    const grenze = html.indexOf('<script', html.indexOf('<body'));   // das Markup steht im body vor dem ersten Skript dort
    for (const st of markupStellen(html, grenze)) {
      if (st.de === null) { zahl.markupHand++; hand.push([html.slice(0, st.tagVon).split('\n').length, 'Markup mit Kind-Elementen (' + st.alt + ')']); continue; }
      zahl.markup++;
      const k = vergib(st.de, st.en);
      texte[QUELLE][k] = st.de; texte[ZWEITE][k] = st.en;
      ersetzungen.push({ von: st.attrVon, bis: st.attrVon + st.attrLaenge, neu: ' ' + st.neu + '="' + k + '"' });
    }
  }
  console.log(JSON.stringify(zahl));
  for (const h of hand) console.log(h.join('\t'));
  if (!schreiben) return;
  ersetzungen.sort((x, y) => y.von - x.von);
  for (const r of ersetzungen) html = html.slice(0, r.von) + r.neu + html.slice(r.bis);
  fs.writeFileSync(STUDIO, html);
  const sortiert = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  for (const sp of [QUELLE, ZWEITE]) {
    fs.writeFileSync(MODUL(sp), JSON.stringify({ modulTyp: 'textsatz', sprache: sp, moduleVersion: 1, anbieterId: 'vivodepot',
      texte: sortiert(texte[sp]) }, null, 2) + '\n');
  }
  console.log('geschrieben: ' + ersetzungen.length + ' Stellen, ' + Object.keys(texte[QUELLE]).length + ' Schlüssel');
}

if (require.main === module) main();
module.exports = { einordnen, stamm, lAufrufe, codeBereiche, markupStellen };
