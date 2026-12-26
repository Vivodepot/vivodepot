'use strict';
/* studio-aussehen-wie-vorher.test.js — das Studio sieht mit seinem Modul aus wie vor K-S2 (19.12.2026)
   Abnahme K-S2 (19.12.): „Das Aussehen bleibt gleich.“ Gemessen wird gegen den Stand VOR dem Umbau, festgehalten in
   tests/fixtures/studio-aussehen-vor-k-s2.json (aus dem Stylesheet von vivodepot-studio.html vor K-S2, nicht aus dem Ist-Stand):
   · je Kontext (Ebene basis / hochkontrast / dunkel × Breite breit 1280 px / schmal 375 px mit pointer coarse) der aufgelöste Wert jedes
     früheren Studio-Tokens an :root und unter body.vd-formate (body trägt die Klasse; dort lösen die Formatvorlagen-Tokens auf);
   · jede Deklaration mit var() je Selektor und Eigenschaft — so fällt auch eine geänderte Kaskade auf (das Modul-Blatt kommt nach
     dem Kern-CSS; eine Regel, die vorher HINTER einer Modulregel stand, verlöre sonst).
   Neu ist das Studio-Stylesheet (Kopf) plus erscheinungsbildCss des geprüften Studio-Moduls plus Schutz-CSS, in dieser Reihenfolge.
   Gewollt anders (19.12.2026, Gold nur im Logo): die Warnschrift trägt den Ton aus --warten-text statt des früheren Goldtons.
   Gewollt anders (25.12.2026): Dialoge haben 12 px Rundung; vorher zeigte der Name --radius-fenster im Studio ins Leere.
   Gewollt anders (K-S2): das Logo ist ein <img> statt eines <svg> (.logo-mark img), gleiche Größe.
   Grenze: die Messung kennt das Dokument nicht; Regeln mit verschiedenen Selektoren am selben Element vergleicht sie nur über den
   Selektor. Das Bild im Browser bleibt Sache des Belegs am Zugkopf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const WURZEL = path.join(__dirname, '..');
const STUDIO = require('../tools/lib/studio-fertigen.js').mitStudioGrundstil(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(WURZEL, 'vivodepot-studio.html')));   // samt Grundstil des Studios
const MODUL = JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', 'erscheinung', 'erscheinungsbild-studio-modul.json'), 'utf8'));
const VORHER = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'studio-aussehen-vor-k-s2.json'), 'utf8')).kontexte;
// Die Regel .probier-satz galt nie: .herkunft-satz stand dahinter und überstimmte sie am selben Element. Mit dem Umzug ins Modul entfiel sie.
const GEWOLLT = /^(\.logo-mark svg|\.logo-mark img|\.logo-mark\[hidden\]|\.probier-satz) \{ /;
// Gold nur im Logo: genau dieser Wechsel ist erlaubt, jeder andere Wert an denselben Stellen fällt auf.
const WARN_VORHER = '#8a6d3a', WARN_JETZT = '#8a5216';
const istWarnTon = (alt, neu) => (alt === WARN_VORHER || alt === '⟂--warten-text') && neu === WARN_JETZT;
// Dialoge im Studio hatten keine Rundung, weil --radius-fenster dort nie definiert war; sie tragen 12 px wie in der App (Designhandbuch §5).
// Erlaubt ist genau dieser Wechsel an genau dieser Regel.
const istDialogRundung = (key, alt, neu) => key === 'dialog.dlg { border-radius' && alt === '⟂--radius-fenster' && neu === '12px';

function kopfStile(html) {
  const kopf = html.slice(0, html.indexOf('</head>'));
  return [...kopf.matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)].map((m) => m[2]).join('\n');
}
function ohneKommentare(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ' '); }
// Regeln: {sels:[…], decls:[[prop,val,imp]], media, ord}
function regeln(css, start = 0) {
  css = ohneKommentare(css);
  const raus = []; let ord = start;
  function block(text, media) {
    let i = 0;
    while (i < text.length) {
      const a = text.indexOf('{', i); if (a < 0) break;
      const kopf = text.slice(i, a).trim();
      let tiefe = 1, j = a + 1;
      while (j < text.length && tiefe) { if (text[j] === '{') tiefe++; else if (text[j] === '}') tiefe--; j++; }
      const rumpf = text.slice(a + 1, j - 1);
      if (kopf.startsWith('@media')) block(rumpf, (media ? media + ' AND ' : '') + kopf.slice(6).trim());
      else if (kopf.startsWith('@supports')) block(rumpf, media);
      else if (kopf.startsWith('@')) { /* keyframes, font-face: nicht gemessen */ }
      else {
        const decls = [];
        for (const d of rumpf.split(/;(?![^(]*\))/)) {
          const k = d.indexOf(':'); if (k < 0) continue;
          const prop = d.slice(0, k).trim(); let val = d.slice(k + 1).trim(); if (!prop) continue;
          const imp = /!important\s*$/.test(val); val = val.replace(/\s*!important\s*$/, '');
          decls.push([prop, val, imp]);
        }
        raus.push({ sels: kopf.split(/,(?![^(]*\))/).map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean), decls, media, ord: ord++ });
      }
      i = j;
    }
  }
  block(css, null);
  return raus;
}
const UNBEKANNT = new Set();
function mediaPasst(media, breite) {
  if (!media) return true;
  return media.split(' AND ').every((teil) => teil.split(/,(?![^(]*\))/).some((q) => {
    q = q.trim().toLowerCase();
    if (/^(only )?screen$/.test(q) || q === 'all') return true;
    return q.split(/\s+and\s+/).every((b) => {
      b = b.trim().replace(/^(only )?screen$/, 'X');
      if (b === 'X' || b === 'all') return true;
      let m;
      if ((m = /^\(max-width:\s*([\d.]+)px\)$/.exec(b))) return breite.w <= Number(m[1]);
      if ((m = /^\(min-width:\s*([\d.]+)px\)$/.exec(b))) return breite.w >= Number(m[1]);
      if ((m = /^\(pointer:\s*(coarse|fine)\)$/.exec(b))) return breite.pointer === m[1];
      if ((m = /^\(hover:\s*(hover|none)\)$/.exec(b))) return (breite.pointer === 'fine') === (m[1] === 'hover');
      if (/^\(prefers-reduced-motion/.test(b) || /^print$/.test(b) || /^\(prefers-color-scheme/.test(b) || /^\(forced-colors/.test(b) || /^\(prefers-contrast/.test(b)) return false;
      if (/^not /.test(b)) { UNBEKANNT.add(b); return false; }
      UNBEKANNT.add(b); return false;
    });
  }));
}
function spez(sel) {
  const s = sel.replace(/:(is|where|not)\(([^()]*)\)/g, ' $2');
  const ids = (s.match(/#[\w-]+/g) || []).length;
  const kl = (s.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) || []).length;
  const ty = (s.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(\([^)]*\))?/g, ' ').match(/(^|[\s>+~])[a-z][\w-]*/gi) || []).length;
  return ids * 10000 + kl * 100 + ty;
}
// Element-Modell für Tokens: Wurzel (html mit Ebenen-Klasse) und .vd-formate darin
const EBENE_KLASSE = { basis: null, hochkontrast: 'high-contrast', dunkel: 'dark-mode' };
function passtWurzel(sel, ebene) {
  const k = EBENE_KLASSE[ebene];
  if (sel === ':root' || sel === 'html') return true;
  const m = /^(:root|html)\.([\w-]+)$/.exec(sel); return !!m && m[2] === k;
}
function passtFormate(sel, ebene) {
  if (sel === '.vd-formate') return true;
  const m = /^(:root|html)\.([\w-]+) \.vd-formate$/.exec(sel); return !!m && m[2] === EBENE_KLASSE[ebene];
}
function kaskade(rs, passt) {
  const w = {};
  for (const r of rs) for (const sel of r.sels) if (passt(sel)) for (const [p, v, imp] of r.decls) {
    if (!p.startsWith('--')) continue;
    const rang = [imp ? 1 : 0, spez(sel), r.ord];
    const alt = w[p];
    if (!alt || rang[0] > alt.rang[0] || (rang[0] === alt.rang[0] && (rang[1] > alt.rang[1] || (rang[1] === alt.rang[1] && rang[2] >= alt.rang[2])))) w[p] = { v, rang };
  }
  const o = {}; for (const p of Object.keys(w)) o[p] = w[p].v; return o;
}
function aufloesen(wert, tok, tiefe = 0) {
  if (tiefe > 30) return '⟂ZYKLUS';
  let out = '', i = 0;
  while (i < wert.length) {
    const a = wert.indexOf('var(', i);
    if (a < 0) { out += wert.slice(i); break; }
    out += wert.slice(i, a);
    let t = 1, j = a + 4; while (j < wert.length && t) { if (wert[j] === '(') t++; else if (wert[j] === ')') t--; j++; }
    const innen = wert.slice(a + 4, j - 1); const k = innen.indexOf(',');
    const name = (k < 0 ? innen : innen.slice(0, k)).trim(); const ersatz = k < 0 ? null : innen.slice(k + 1).trim();
    if (tok[name] !== undefined) out += aufloesen(tok[name], tok, tiefe + 1);
    else if (ersatz !== null) out += aufloesen(ersatz, tok, tiefe + 1);
    else out += '⟂' + name;
    i = j;
  }
  return out;
}
// `medium` ist als Linienbreite 3 px; so steht sie seit dem Grundstil-Modul im Schutz-CSS.
function norm(v) { return v.replace(/^medium (?=solid )/, '3px ').replace(/#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])\b/g, '#$1$1$2$2$3$3').replace(/\s+/g, ' ').replace(/#[0-9a-fA-F]{3,8}\b/g, (h) => h.toLowerCase()).replace(/\s*,\s*/g, ',').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim(); }

const KONTEXTE = [];
for (const ebene of ['basis', 'hochkontrast', 'dunkel']) for (const [bn, b] of [['breit', { w: 1280, pointer: 'fine' }], ['schmal', { w: 375, pointer: 'coarse' }]]) KONTEXTE.push({ name: ebene + '/' + bn, ebene, breite: b });

function messen(rs) {
  const je = {};
  for (const kx of KONTEXTE) {
    const aktiv = rs.filter((r) => mediaPasst(r.media, kx.breite));
    const wurzel = kaskade(aktiv, (s) => passtWurzel(s, kx.ebene));
    const wurzelR = {}; for (const p of Object.keys(wurzel)) wurzelR[p] = aufloesen(wurzel[p], wurzel);
    const eigen = kaskade(aktiv, (s) => passtFormate(s, kx.ebene));
    const formateT = Object.assign({}, wurzelR, eigen);
    const formateR = Object.assign({}, wurzelR); for (const p of Object.keys(eigen)) formateR[p] = aufloesen(eigen[p], formateT);
    // Deklarationen: je (Selektor, Eigenschaft) gewinnt die letzte, !important vor normal
    const decl = {};
    for (const r of aktiv) for (const sel of r.sels) for (const [p, v, imp] of r.decls) {
      if (p.startsWith('--') && (passtWurzel(sel, kx.ebene) || passtFormate(sel, kx.ebene))) continue;
      if (/^(:root|html)\.[\w-]+/.test(sel) && !passtWurzel(sel.split(' ')[0], kx.ebene)) continue;   // Regel einer anderen Ebene
      const key = sel + ' { ' + p;
      const alt = decl[key];
      if (alt && alt.imp && !imp) continue;
      const tok = /^(:root|html)(\.[\w-]+)?$/.test(sel) ? wurzelR : formateR;   // body trägt .vd-formate: alles darin sieht die Formate-Tokens
      decl[key] = { v: norm(aufloesen(v, tok)), imp, roh: v };
    }
    je[kx.name] = { wurzel: wurzelR, formate: formateR, decl };
  }
  return je;
}

function kopfSkript(html) {
  const a = html.indexOf('<script id="erscheinungsbild">'), e = html.indexOf('</script>', a);
  return vm.runInContext(html.slice(a + '<script id="erscheinungsbild">'.length, e) + ';({ p: erscheinungsbildPruefen, css: erscheinungsbildCss, R: ERSCHEINUNGSBILD_REGELN })', vm.createContext({}));
}
function neuMessen(html = STUDIO, modul = MODUL) {
  const k = kopfSkript(html);
  const g = k.p(modul, Object.assign({}, k.R, { modulTyp: 'erscheinungsbild-studio' }));
  assert.equal(g.gueltig, true, 'Studio-Modul ungültig: ' + JSON.stringify(g.verworfene).slice(0, 300));
  const schutz = (/<style id="schutz-stil">([\s\S]*?)<\/style>/.exec(html) || [, ''])[1];
  return messen(regeln(kopfStile(html) + '\n' + k.css(g) + '\n' + schutz));
}
function vorher(kontext) {
  const b = VORHER['basis/breit'], d = VORHER[kontext];
  const o = {};
  for (const t of ['wurzel', 'formate', 'decl']) {
    o[t] = Object.assign({}, b[t]);
    if (kontext !== 'basis/breit') for (const [k, v] of Object.entries(d[t])) { if (v === null) delete o[t][k]; else o[t][k] = v; }
  }
  return o;
}
function abweichungen(m) {
  const raus = [];
  for (const kx of KONTEXTE) {
    const alt = vorher(kx.name), neu = m[kx.name];
    for (const sc of ['wurzel', 'formate']) for (const [n, v] of Object.entries(alt[sc])) {
      const w = neu[sc][n] === undefined ? '—' : norm(neu[sc][n]);
      if (w !== v && !istWarnTon(v, w)) raus.push(kx.name + ' ' + sc + ' ' + n + ': vorher ' + v + ', jetzt ' + w);
    }
    for (const [key, v] of Object.entries(alt.decl)) {
      if (GEWOLLT.test(key)) continue;
      const d = neu.decl[key];
      const w = d ? d.v + (d.imp ? ' !important' : '') : '—';
      if (w !== v && !istWarnTon(v, w) && !istDialogRundung(key, v, w)) raus.push(kx.name + ' ' + key + ': vorher ' + v + ', jetzt ' + w);
    }
  }
  return raus;
}

test('[K-S2 · Aussehen] jedes frühere Studio-Token und jede Deklaration mit var() hat mit dem Modul je Ebene und Breite den Wert von vorher', () => {
  const ab = abweichungen(neuMessen());
  assert.deepEqual(ab, [], ab.length + ' Abweichungen, erste: ' + ab.slice(0, 8).join(' | '));
  assert.ok(Object.keys(VORHER['basis/breit'].formate).length > 100 && Object.keys(VORHER['basis/breit'].decl).length > 1000, 'Messung vorher vollständig');
});

test('[K-S2 · Aussehen · Rot-Beweis] ein anderer Wert im Modul fällt auf', () => {
  const m = JSON.parse(JSON.stringify(MODUL));
  m.basis['--salbei-dunkel'] = '#4F6540';
  assert.ok(abweichungen(neuMessen(STUDIO, m)).some((z) => /--salbei-dunkel|#4f6540/.test(z)));
});

test('[K-S2 · Aussehen · Rot-Beweis] ein Kern-Name statt eines Studio-Namens, der in Hochkontrast anders auflöst, fällt auf', () => {
  const m = JSON.parse(JSON.stringify(MODUL));
  m.stil['studio-stil'] = m.stil['studio-stil'].replace('.mini-label { font-size: var(--fs-role-hilfe); color: var(--grau); }', '.mini-label { font-size: var(--fs-role-hilfe); color: var(--ink2); }');
  assert.notEqual(m.stil['studio-stil'], MODUL.stil['studio-stil'], 'Anker .mini-label im Modul');
  const ab = abweichungen(neuMessen(STUDIO, m));
  assert.ok(ab.some((z) => z.startsWith('hochkontrast/breit .mini-label { color')), ab.slice(0, 3).join(' | '));
  assert.ok(!ab.some((z) => z.startsWith('basis/breit .mini-label { color')), 'in der Basis-Ebene ist der Wert gleich');
});

test('[K-S2 · Aussehen · Rot-Beweis] eine andere Rundung der Dialoge fällt auf', () => {
  const m = JSON.parse(JSON.stringify(MODUL));
  m.stil['studio-glas'] = m.stil['studio-glas'].replace('dialog.dlg { border-radius: var(--radius-8);', 'dialog.dlg { border-radius: 13px;');
  assert.notEqual(m.stil['studio-glas'], MODUL.stil['studio-glas'], 'Anker dialog.dlg im Modul');
  assert.ok(abweichungen(neuMessen(STUDIO, m)).some((z) => z.startsWith('basis/breit dialog.dlg { border-radius')));
});

test('[K-S2 · Aussehen · Rot-Beweis] eine geänderte Kaskade (Glas nach dem späten Teil) fällt am Selektor auf', () => {
  const m = JSON.parse(JSON.stringify(MODUL));
  const glas = m.stil['studio-glas']; delete m.stil['studio-glas']; m.stil['studio-glas'] = glas;
  assert.ok(abweichungen(neuMessen(STUDIO, m)).some((z) => z.includes('.as-telefon { box-shadow')));
});
