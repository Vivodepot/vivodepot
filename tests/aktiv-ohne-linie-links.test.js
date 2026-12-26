'use strict';
/* Keine Linie links an einer aktiven Zeile oder einem aktiven Eintrag (Designhandbuch 14.12.2026; U2-ADR-236, Nachtrag 19.12.2026:
   die grüne Klammer ist abgewählt, den Depot-Kontext tragen Depot-Pille und Farbkreis). Gelesen werden alle Stellen, die eine Regel
   für die Anwendung tragen: die Gestaltungsdefinition (Elementarten), jede Stilquelle und jedes Profil des Erscheinungsbilds, die
   gebauten Erscheinungsbild-Module, die Stilblöcke der Anwendung, der Lese-App und des Studios und die Stilblätter der Teilen-Seiten.
   Aktiv heißt: der gestaltete Teil des Selektors trägt `.aktiv`, `.active`, `[aria-current`, `[aria-selected="true"]` oder `--aktiv`.
   Eine Linie links ist ein Innenschatten mit Versatz nach rechts (`inset <x> …`, x > 0, auch über ein Token) oder ein linker Rand
   (`border-left`, `border-inline-start`, deren Farbe oder Breite), der nicht durchsichtig, nicht `none` und nicht 0 breit ist. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { zerlegen, deklarationen, ohneKommentare } = require('../tools/lib/css-zerlegen.js');

const WURZEL = path.join(__dirname, '..');
const ERSCHEINUNG = path.join(WURZEL, 'tools', 'erscheinung');
const STIL = path.join(ERSCHEINUNG, 'stil');

const AKTIV = /(\.aktiv\b|\.active\b|\[aria-current|\[aria-selected="?true|--aktiv\b)/;
const EIGENSCHAFTEN = /^(box-shadow|border-left|border-left-color|border-left-width|border-inline-start|border-inline-start-color|border-inline-start-width)$/;
const KEINE = /^(transparent|none|inherit|initial|unset)$/i;

function teile(w) { const a = []; let t = 0; let s = ''; for (const c of w) { if (c === '(') t++; if (c === ')') t--; if (c === ',' && !t) { a.push(s); s = ''; } else s += c; } a.push(s); return a.map((x) => x.trim()).filter(Boolean); }
function gestalteterTeil(sel) { const t = sel.trim().split(/\s*[>+~]\s*|\s+(?![^(]*\))/); return t[t.length - 1] || ''; }
function laenge(x) { const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(x); return m ? parseFloat(m[1]) : null; }
function aufloesen(w, tok, n = 0) { return n > 5 ? w : w.replace(/var\((--[\w-]+)(?:,\s*([^)]*))?\)/g, (m, t, f) => (tok.has(t) ? aufloesen(tok.get(t), tok, n + 1) : (f || m))); }

function linieLinks(prop, wert, tok) {
  const w = aufloesen(String(wert).replace(/!important/, '').trim(), tok);
  if (prop === 'box-shadow') return teile(w).some((p) => { if (!/\binset\b/.test(p)) return false; const x = laenge(p.replace(/\binset\b/, '').trim().split(/\s+(?![^(]*\))/)[0]); return x !== null && x > 0; });
  if (prop === 'border-left' || prop === 'border-inline-start') return !/\b(none|hidden|transparent)\b/.test(w) && !w.split(/\s+(?![^(]*\))/).some((t) => laenge(t) === 0);
  if (/-color$/.test(prop)) return !KEINE.test(w);
  if (/-width$/.test(prop)) { const x = laenge(w); return x === null ? !/^(0|inherit|initial|unset)$/.test(w) : x > 0; }
  return false;
}

function regeln(css, huelle = []) {
  const r = [];
  for (const x of zerlegen(css)) {
    if (x.art === 'regel') r.push({ huelle, sel: ohneKommentare(x.selektor).trim().replace(/\s+/g, ' '), dekl: deklarationen(x.innen) });
    else if (x.art === 'at-block' && /^(media|supports|layer|container)$/.test(x.name)) r.push(...regeln(x.innen, huelle.concat(x.kopf.trim())));
  }
  return r;
}
function tokenSammeln(css, tok) {
  for (const r of regeln(css)) for (const d of r.dekl) { const m = /^(--[\w-]+)\s*:\s*([\s\S]*)$/.exec(d); if (m && !tok.has(m[1])) tok.set(m[1], m[2].trim()); }
  return tok;
}
/* Funde in einem Stylesheet: je Deklaration, die an einem aktiven Ziel eine Linie links zeichnet, eine Zeile. */
function linienImCss(css, name, tokBasis) {
  const tok = tokenSammeln(css, new Map(tokBasis));
  const funde = [];
  for (const r of regeln(css)) {
    const ziele = teile(r.sel).filter((s) => AKTIV.test(gestalteterTeil(s)));
    if (!ziele.length) continue;
    for (const d of r.dekl) {
      const i = d.indexOf(':'); const p = d.slice(0, i).trim().toLowerCase();
      if (EIGENSCHAFTEN.test(p) && linieLinks(p, d.slice(i + 1).trim(), tok)) funde.push(name + ': ' + ziele.join(', ') + ' { ' + d + ' }');
    }
  }
  return funde;
}
function linienInDefinition(def, tok) {
  const funde = [];
  for (const e of (def.vorlagen && def.vorlagen.elemente) || []) {
    const ziele = teile(e.selektor || '').filter((s) => AKTIV.test(gestalteterTeil(s)));
    if (!ziele.length) continue;
    for (const [p, w] of Object.entries(e.regeln || {})) if (EIGENSCHAFTEN.test(p) && linieLinks(p, w, tok)) funde.push('definition.json ' + e.art + ': ' + p + ': ' + w);
  }
  return funde;
}
const stilBloecke = (html) => { const a = []; const re = /<style\b[^>]*>([\s\S]*?)<\/style>/g; let m; while ((m = re.exec(html))) a.push(m[1]); return a.join('\n'); };
const lies = (p) => require('../tools/lib/studio-fertigen.js').mitStudioGrundstil(require('../tools/lib/lese-fertigen.js').mitLeseStil(fs.readFileSync(p, 'utf8')));
const css = (ordner) => fs.readdirSync(ordner).filter((d) => d.endsWith('.css')).sort();

const DEF = JSON.parse(lies(path.join(ERSCHEINUNG, 'definition.json')));
const TOK = new Map();
(function sammeln(k) { if (!k || typeof k !== 'object') return; if (typeof k.token === 'string' && typeof k.wert === 'string') TOK.set(k.token, k.wert); Object.values(k).forEach(sammeln); })(DEF);
const TOK_STIL = tokenSammeln(css(STIL).map((d) => lies(path.join(STIL, d))).join('\n'), new Map(TOK));

test('[Keine Klammer·Quelle] Definition, Stilquellen und Profile zeichnen an keinem aktiven Eintrag eine Linie links', () => {
  const funde = linienInDefinition(DEF, TOK);
  for (const d of css(STIL)) funde.push(...linienImCss(lies(path.join(STIL, d)), 'stil/' + d, TOK_STIL));
  for (const d of css(ERSCHEINUNG)) funde.push(...linienImCss(lies(path.join(ERSCHEINUNG, d)), d, TOK_STIL));
  assert.deepEqual(funde, []);
});

test('[Keine Klammer·Module] die gebauten Erscheinungsbild-Module zeichnen an keinem aktiven Eintrag eine Linie links', () => {
  const module = fs.readdirSync(ERSCHEINUNG).filter((d) => /^erscheinungsbild-.*-modul\.json$/.test(d));
  assert.ok(module.length >= 3, 'Module gefunden');
  const funde = [];
  for (const d of module) funde.push(...linienImCss(Object.values(JSON.parse(lies(path.join(ERSCHEINUNG, d))).stil || {}).join('\n'), d, TOK_STIL));
  assert.deepEqual(funde, []);
});

test('[Keine Klammer·Seiten] Anwendung, Lese-App, Studio und Teilen-Seiten zeichnen an keinem aktiven Eintrag eine Linie links', () => {
  const funde = [];
  // Der Stil des Kerns steht im Grundstil-Modul; ohne ihn wäre der Block leer und die Probe blind.
  const { mitGrundstil } = require('../tools/lib/grundstil.js');
  for (const d of ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html']) {
    const seite = d === 'vivodepot.html' ? mitGrundstil(fs.readFileSync(path.join(WURZEL, d), 'utf8')) : lies(path.join(WURZEL, d));
    assert.ok(/\{[^}]*:/.test(stilBloecke(seite)), d + ': Vorbedingung, der Stil ist da');
    funde.push(...linienImCss(stilBloecke(seite), d, TOK_STIL));
  }
  const teilen = require('../tools/lib/seiten-fertigen.js').fertigerOrdner();   // die Stilblätter entstehen aus Modulen
  assert.ok(css(teilen).length >= 2, 'die Teilen-Seiten tragen ihre Stilblätter');
  for (const d of css(teilen)) funde.push(...linienImCss(lies(path.join(teilen, d)), 'share/' + d, TOK_STIL));
  assert.deepEqual(funde, []);
});

test('[Keine Klammer·Rot-Beweis] Innenschatten links (direkt und über ein Token) und linker Rand an aktiven Einträgen fallen auf', () => {
  const tok = new Map([['--probe-strich', 'inset 2px 0 0 var(--salbei-dunkel)']]);
  const probe = [
    '.nav-rubrik[aria-current="true"] { box-shadow: inset 2px 0 0 var(--salbei-dunkel); }',
    '.vd-abschnitt-zeile[aria-current="true"] { box-shadow: var(--probe-strich); }',
    '.nav-item.aktiv { border-left-color: var(--akzent-papier); }',
    '@media (max-width: 767px) { #sidebar .nav-item.aktiv { border-left: 3px solid var(--salbei-mid); } }',
    '.vd-seitenleisten-zeile--aktiv { border-inline-start-width: 2px; }',
    '.bt-tab[aria-selected="true"] { border-left: var(--akzent-rand) solid var(--akzent); }',
  ].join('\n');
  assert.equal(linienImCss(probe, 'probe', tok).length, 6, 'jede der sechs Linien links fällt auf');
  const ohne = [
    '.nav-item.aktiv { border-left-color: transparent; box-shadow: var(--schatten-ring); }',
    '.nav-item.aktiv { box-shadow: 0 0 0 1px var(--line); border-left: 0 solid red; }',
    '.bt-tab.aktiv { box-shadow: inset 0 3px 0 var(--salbei-dunkel); }',
    '.nav-item.aktiv .z { border-left: 3px solid red; }',
    '.nav-item { border-left: 3px solid var(--salbei-mid); }',
  ].join('\n');
  assert.deepEqual(linienImCss(ohne, 'probe', new Map([['--schatten-ring', '0 0 0 1px var(--line)']])), [], 'Ring, Band oben, durchsichtiger Rand und nicht aktive Ziele zählen nicht');
  const def = { vorlagen: { elemente: [{ art: 'abschnitt-zeile-aktiv', selektor: '.vd-abschnitt-zeile[aria-current="true"]', regeln: { 'box-shadow': 'var(--probe-strich)' } }] } };
  assert.equal(linienInDefinition(def, tok).length, 1, 'die Innenlinie in der Definition fällt auf');
});
