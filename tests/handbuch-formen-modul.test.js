'use strict';
/* handbuch-formen-modul.test.js — Formen der Anwendung nach dem Designhandbuch (19.12.2026), im Erscheinungsbild-Modul „dummy“.
   §5 Formen: Felder und Symbolknöpfe --radius-4, Karten --radius-6, rund nur Pillen und Kreise, kein Schatten auf Karten.
   §6 Vorlage symbolknopf: Rand --feld-kante, Rundung --radius-4, weiße Fläche, Trefferfläche --treffer.
   §12 Seiten: keine Rahmen um Abschnitte, mit Fläche trennen. Die Gruppen der Notfall-Seite darf ein Modul nicht nennen (geschützte
   Selektoren); sie folgen über ihre Token --radius-gruppe und --schatten-gruppe. Vorlagen hinweis und leerzustand in --ink2,
   Suchpalette nach --mass-palette (höchstens Schirmbreite abzüglich Rand).
   Handy-Dummy: Menüzeilen flach mit Band links (Bild 2), Liste ohne Kasten mit gewählter Zeile als Fläche (Bild 3),
   das vierte Ziel der unteren Leiste als Salbei-Fläche.
   Gelesen wird der Stil „dummy“ im gebauten Modul
   tools/erscheinung/erscheinungsbild-dummy-modul.json. Je Prüfung gilt die letzte Angabe der Eigenschaft für den Selektor im selben
   Medienbereich, wie im Browser bei gleicher Spezifität.
   Rot-Beweis: dieselben Prüfungen gegen die Quelle ohne den Block „Formen nach dem Designhandbuch“ melden jede Nummer. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');

// Regeln mit Medienbereich, in Reihenfolge. Verschachtelung nur eine Ebene (@media { … }), wie in den Stil-Dateien.
function regeln(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const aus = [];
  let i = 0; let medien = '';
  const stapel = [];
  let puffer = '';
  while (i < text.length) {
    const ch = text[i];
    if (ch === '{') {
      const kopf = puffer.trim(); puffer = '';
      if (kopf.startsWith('@')) { stapel.push(medien); medien = kopf; i++; continue; }
      const ende = text.indexOf('}', i);
      const decl = {};
      for (const teil of text.slice(i + 1, ende).split(';')) {
        const k = teil.indexOf(':');
        if (k < 0) continue;
        decl[teil.slice(0, k).trim()] = teil.slice(k + 1).replace(/!important/, '').replace(/\s+/g, ' ').trim();
      }
      aus.push({ medien, eintraege: teilen(kopf), decl });
      i = ende + 1; continue;
    }
    if (ch === '}') { medien = stapel.pop() || ''; puffer = ''; i++; continue; }
    puffer += ch; i++;
  }
  return aus;
}

function teilen(sel) {
  const out = []; let tiefe = 0; let cur = '';
  for (const ch of sel) {
    if (ch === '(') tiefe++;
    if (ch === ')') tiefe--;
    if (ch === ',' && tiefe === 0) { out.push(cur.replace(/\s+/g, ' ').trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.replace(/\s+/g, ' ').trim());
  return out;
}

// Letzte Angabe von `prop` für einen Selektor, der `treffer` erfüllt, im Medienbereich, der `medien` erfüllt ('' = ohne @media).
function letzte(rs, treffer, medien, prop) {
  let wert;
  for (const r of rs) {
    const imBereich = medien === '' ? r.medien === '' : medien.test(r.medien);
    if (!imBereich || !(prop in r.decl)) continue;
    if (r.eintraege.some(treffer)) wert = r.decl[prop];
  }
  return wert;
}

const HANDY = /max-width:\s*767px/;
const OHNE_ZEIGER = (e) => !/:hover|:focus/.test(e);
const PRUEFUNGEN = [
  { nr: 'D2 Lupe', sel: (e) => /\.topbar .*\.tb-lupe\b/.test(e) && OHNE_ZEIGER(e), medien: '',
    soll: { border: '1px solid var(--feld-kante)', 'border-radius': 'var(--radius-4)', background: 'var(--white)', 'min-height': 'var(--treffer)' } },
  { nr: 'D2 Darstellung', sel: (e) => /\.topbar .*\.tb-darstellung\b/.test(e) && OHNE_ZEIGER(e), medien: '',
    soll: { border: '1px solid var(--feld-kante)', 'border-radius': 'var(--radius-4)', background: 'var(--white)', 'min-height': 'var(--treffer)' } },
  { nr: 'D2 Marke', sel: (e) => /\.topbar #tb-marke$/.test(e), medien: HANDY,
    soll: { border: '1px solid var(--feld-kante)', 'border-radius': 'var(--radius-4)', background: 'var(--white)', 'min-width': 'var(--treffer)', 'min-height': 'var(--treffer)' } },
  { nr: 'D4 Menüzeile', sel: (e) => /#sidebar \.nav-item$/.test(e), medien: HANDY, soll: { 'border-radius': '0' } },
  { nr: 'D4 Menüzeile aktiv', sel: (e) => /#sidebar \.nav-item\.aktiv$/.test(e), medien: HANDY, soll: { 'border-radius': '0' } },
  { nr: 'D5 Herausgeben', sel: (e) => /#bt-herausgeben$/.test(e), medien: '', soll: { background: 'var(--salbei-dunkel)', color: 'var(--auf-akzent)' } },
  { nr: 'D5 Herausgeben aktiv', sel: (e) => /#bt-herausgeben\.aktiv$/.test(e), medien: '', soll: { background: 'var(--salbei-dunkel)', color: 'var(--auf-akzent)' } },
  { nr: 'A2 Liste', sel: (e) => /\.bereich-liste$/.test(e), medien: '', soll: { border: '0', 'border-radius': '0', background: 'transparent' } },
  { nr: 'A2 Trennlinie', sel: (e) => /\.bereich-liste-zeilen li \+ li$/.test(e), medien: '', soll: { 'border-top': '0' } },
  { nr: 'A5 gewählte Zeile', sel: (e) => /\.bereich-liste-zeile\[aria-current="true"\]$/.test(e), medien: '',
    soll: { background: 'var(--salbei-light)', 'box-shadow': 'none', 'border-radius': '0' } },
  { nr: 'A6/W1 Abschnitt', sel: (e) => /\.sektion:not\(\.anfrage-karte\)$/.test(e), medien: '', soll: { border: '0', 'box-shadow': 'none', 'border-radius': 'var(--radius-6)' } },
  { nr: 'AN1 Aufgaben', sel: (e) => /\.anlass-aufgaben$/.test(e), medien: '', soll: { border: '0', 'box-shadow': 'none', 'border-radius': 'var(--radius-6)' } },
  { nr: 'N1 Gruppe (Token)', sel: (e) => e === ':root', medien: '', soll: { '--radius-gruppe': 'var(--radius-6)', '--schatten-gruppe': 'none' } },
  { nr: 'N1 Gruppe am Handy (Token)', sel: (e) => e === ':root', medien: HANDY, soll: { '--radius-gruppe': 'var(--radius-6)' } },
  { nr: 'U1 Kachel', sel: (e) => /:is\(\.uebersicht-kachel, \.bereich-karte\)$/.test(e), medien: '', soll: { 'border-radius': 'var(--radius-6)', 'box-shadow': 'none' } },
  { nr: 'Hinweis', sel: (e) => e === '.feld-hint', medien: '', soll: { color: 'var(--ink2)' } },
  { nr: 'Leerzustand', sel: (e) => e === '.leer-platzhalter', medien: '', soll: { color: 'var(--ink2)' } },
  { nr: 'Suchpalette', sel: (e) => e === '.tb-suche-platz .suche-feld.suche-offen', medien: /min-width:\s*768px/,
    soll: { width: 'var(--mass-palette)', 'max-width': 'calc(100vw - 2 * var(--space-5))' } },
  { nr: 'U1 Kachel unter dem Zeiger', sel: (e) => /:is\(\.uebersicht-kachel, \.bereich-karte\):hover$/.test(e), medien: '', soll: { 'box-shadow': 'none' } },
];

function befunde(css) {
  const rs = regeln(css);
  const f = [];
  for (const p of PRUEFUNGEN) {
    for (const [prop, soll] of Object.entries(p.soll)) {
      const ist = letzte(rs, p.sel, p.medien, prop);
      if (ist !== soll) f.push(`${p.nr}: ${prop} = ${ist === undefined ? '(fehlt)' : ist}, soll ${soll}`);
    }
  }
  return f;
}

const MODUL = 'tools/erscheinung/erscheinungsbild-dummy-modul.json';
const stilDummy = () => JSON.parse(lies(MODUL)).stil.dummy;
// Der Block beginnt mit der Regel der Symbolknöpfe und reicht bis zum Ende des Stils (das Modul trägt keine Kommentare).
const BLOCK = /html:not\(\.high-contrast\) #app:not\(\.modus-vollmacht\) \.topbar :is\(\.tb-lupe, \.tb-darstellung\) \{[\s\S]*$/;

test('[Handbuch·Formen] das gebaute Modul „dummy“ trägt die Formen nach dem Handbuch', () => {
  assert.equal(typeof stilDummy(), 'string', 'Stil „dummy“ im Modul');
  assert.deepEqual(befunde(stilDummy()), []);
});

test('[Handbuch·Formen] das gebaute Modul besteht die Prüfung des Kerns (kein Vorrang, keine geschützten Selektoren)', () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js');
  const modul = JSON.parse(lies(MODUL));
  const urteil = P._erscheinungsbildPruefen(modul, P.erscheinungsbildRegelnLesen(require('../tools/lib/ab-werk-listen.js').listenFuellen(lies('vivodepot.html'))));
  assert.deepEqual(urteil.verstoesse, []);
  assert.equal(urteil.gueltig, true);
});

test('[Handbuch·Formen] der Block nennt Werte nur als Token', () => {
  const block = stilDummy().match(BLOCK);
  assert.ok(block, 'Block der Formen im Modul');
  const frei = [];
  for (const r of regeln(block[0])) {
    for (const [prop, wert] of Object.entries(r.decl)) {
      const ohne = wert.replace(/var\(--[\w-]+\)/g, '').replace(/\b1px solid\b/g, '').replace(/calc\(100vw - 2 \* \)/g, '');
      if (/\d/.test(ohne.replace(/^0$/, ''))) frei.push(prop + ': ' + wert);
    }
  }
  assert.deepEqual(frei, []);
});

test('[Handbuch·Formen·Rot-Beweis] ohne den Block meldet die Prüfung jede Nummer', () => {
  const ohne = stilDummy().replace(BLOCK, '');
  assert.notEqual(ohne, stilDummy(), 'die Mutation greift');
  const f = befunde(ohne);
  const nummern = new Set(f.map((z) => z.split(':')[0]));
  assert.deepEqual([...nummern].sort(), PRUEFUNGEN.map((p) => p.nr).sort());
});
