#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   noble-pq-einbetten.js — der ML-DSA-Prüfteil aus @noble/post-quantum als ein eingebetteter Block (U2-ADR-486, A3)
   ────────────────────────────────────────────────────────────────────────────
   Die Bibliothek ist auf npm in ES-Modulen über drei Pakete verteilt (@noble/post-quantum, @noble/hashes, @noble/curves).
   Kern, Lese-App und Studio sind je eine Datei ohne Nachladen; der Prüfteil steht darum eingebettet zwischen zwei
   Markierungen, wie noble-ed25519. Dieses Werkzeug fügt die Module ab `ml-dsa.js` deterministisch zusammen:
     · Reihenfolge: Abhängigkeiten zuerst (Tiefensuche, Importe in Quelltextreihenfolge).
     · Jedes Modul wird zu `const __vdpq_N = (() => { … return Object.freeze({ … }); })();`.
       Eine Zeile `import { a, b as c } from '…';` wird zu `const { a, b: c } = __vdpq_M;`.
       `export ` vor `const`/`function`/`async function`/`class` entfällt; `export { a as b };` entfällt und geht in die Rückgabe.
       Alles andere bleibt Byte für Byte, Kommentare und Lizenzkopf eingeschlossen.
     · Nach außen geht nur `verify` von ML-DSA-65, eingefroren und nicht überschreibbar (`globalThis.vdNobleMlDsa65`).
   Jede andere Import- oder Exportform bricht ab: Das Werkzeug kennt genau die Formen der gepinnten Fassung.
   Wer denselben npm-Stand hat, erzeugt denselben Block; die SHA-256 steht in THIRD_PARTY_LICENSES und wird von
   tools/third-party-hashes-pruefen.js in jeder Trägerdatei nachgerechnet.
   Aufruf: node tools/noble-pq-einbetten.js --noble <ordner mit package/ und node_modules/@noble/> [--aus <datei>]
           node tools/noble-pq-einbetten.js --noble <ordner> --pruefen → Exit 1, wenn eine Trägerdatei nicht genau diesen Block trägt
           Ohne --noble läuft es gegen tools/fixtures/noble-pq-einbetten/ (erfundene Module, nur für die Probe); dort liegen die
           Abhängigkeiten unter pakete/ statt node_modules/, weil das Repo node_modules nie aufnimmt.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ANFANG = '// noble-post-quantum 0.7.1 (ML-DSA) — Anfang der eingebetteten Bibliothek\n';
const ENDE = '// noble-post-quantum 0.7.1 (ML-DSA) — Ende der eingebetteten Bibliothek\n';
const EINSTIEG = 'package/ml-dsa.js';
const AUSGANG = Object.freeze({ modul: EINSTIEG, name: 'ml_dsa65' });

const IMPORT = /^import\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2;?[ \t]*$/gm;
const EXPORT_LISTE = /^export\s*\{([^}]*)\};?[ \t]*$/gm;
const EXPORT_DEKL = /^export (const|function|async function|class) ([A-Za-z_$][\w$]*)/gm;

function aufloesen(wurzel, von, spez, abhaengigkeiten) {
  if (spez.startsWith('.')) return path.resolve(path.dirname(von), spez);
  if (!/^@noble\/[a-z-]+\/[\w./-]+\.js$/.test(spez)) throw new Error('unbekannter Import ' + spez + ' in ' + path.relative(wurzel, von));
  return path.join(wurzel, abhaengigkeiten, spez);
}

function namenPaare(liste) {
  return liste.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(s);
    if (!m) throw new Error('unbekannte Namensform: ' + s);
    return { aussen: m[1], innen: m[2] || m[1] };
  });
}

/* optionen.abhaengigkeiten: Ordner unter wurzel mit den @noble-Paketen, Vorgabe node_modules (npm-Stand). */
function zusammenfuegen(wurzel, optionen) {
  const abhOrdner = (optionen && optionen.abhaengigkeiten) || 'node_modules';
  const nummer = new Map();
  const teile = [];
  const roh = [];
  function besuchen(datei, kette) {
    if (nummer.has(datei)) return nummer.get(datei);
    if (kette.includes(datei)) throw new Error('Kreisbezug: ' + [...kette, datei].map((d) => path.relative(wurzel, d)).join(' → '));
    const text = fs.readFileSync(datei, 'utf8');
    if (/^\s*export\s+(default|\*|let|var)\b/m.test(text) || /^import\s+(?!\{)/m.test(text)) {
      throw new Error('unbekannte Import-/Exportform in ' + path.relative(wurzel, datei));
    }
    const importe = [...text.matchAll(IMPORT)].map((m) => ({ zeile: m[0], namen: namenPaare(m[1]), ziel: aufloesen(wurzel, datei, m[3], abhOrdner) }));
    const abh = importe.map((i) => besuchen(i.ziel, [...kette, datei]));
    let rumpf = text;
    importe.forEach((imp, k) => {
      const ersatz = 'const { ' + imp.namen.map((n) => (n.aussen === n.innen ? n.aussen : n.aussen + ': ' + n.innen)).join(', ') + ' } = __vdpq_' + abh[k] + ';';
      rumpf = rumpf.replace(imp.zeile, ersatz);
    });
    const ausfuhr = [];
    for (const m of rumpf.matchAll(EXPORT_LISTE)) for (const n of namenPaare(m[1])) ausfuhr.push({ aussen: n.innen, innen: n.aussen });
    rumpf = rumpf.replace(EXPORT_LISTE, '');
    for (const m of rumpf.matchAll(EXPORT_DEKL)) ausfuhr.push({ aussen: m[2], innen: m[2] });
    rumpf = rumpf.replace(EXPORT_DEKL, '$1 $2');
    if (/^export\b/m.test(rumpf)) throw new Error('nicht umgesetzter Export in ' + path.relative(wurzel, datei));
    const n = teile.length;
    nummer.set(datei, n);
    const rel = path.relative(wurzel, datei).split(path.sep).join('/');
    roh.push({ datei: rel, sha256: crypto.createHash('sha256').update(fs.readFileSync(datei)).digest('hex') });
    teile.push('// ── Modul ' + rel + ' ──\nconst __vdpq_' + n + ' = (() => {\n' + rumpf.replace(/\n*$/, '\n')
      + 'return Object.freeze({ ' + ausfuhr.map((a) => (a.aussen === a.innen ? a.aussen : a.aussen + ': ' + a.innen)).join(', ') + ' });\n})();\n');
    return n;
  }
  const einstieg = besuchen(path.join(wurzel, AUSGANG.modul), []);
  const bibliothek = teile.join('');
  const block = ANFANG + bibliothek + ENDE
    + '// Vivodepot (U2-ADR-486, A3): nur verify von ML-DSA-65 wird nach außen gereicht, nicht überschreibbar; Herkunft im Fremdcode-Register.\n'
    + "Object.defineProperty(globalThis, 'vdNobleMlDsa65', { value: Object.freeze({ verify: (sig, msg, pub) => __vdpq_" + einstieg
    + '.' + AUSGANG.name + '.verify(sig, msg, pub) }), writable: false, configurable: false });\n';
  return { block, bibliothek, roh };
}

/* Der Text zwischen den Markierungen in einer Trägerdatei, oder null. */
function eingebettet(text) {
  const a = text.indexOf(ANFANG), e = text.indexOf(ENDE);
  return a >= 0 && e > a ? text.slice(a + ANFANG.length, e) : null;
}

module.exports = { zusammenfuegen, eingebettet, ANFANG, ENDE };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const arg = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
  const wurzel = path.resolve(arg('noble') || path.join(__dirname, 'fixtures', 'noble-pq-einbetten'));
  const r = zusammenfuegen(wurzel, arg('noble') ? undefined : { abhaengigkeiten: 'pakete' });
  if (argv.includes('--pruefen')) {
    const repo = path.join(__dirname, '..');
    let rot = 0;
    for (const d of ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html']) {
      const text = require('./lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(repo, d));
      const gleich = text.includes(r.block) && eingebettet(text) === r.bibliothek;
      console.log((gleich ? 'gleich ' : 'ABWEICHEND ') + d);
      if (!gleich) rot++;
    }
    process.exit(rot ? 1 : 0);
  }
  const aus = arg('aus');
  if (aus) fs.writeFileSync(aus, r.block);
  for (const d of r.roh) console.log('Rohdatei ' + d.datei + ' ' + d.sha256);
  console.log('Eingebettet (zwischen den Markierungen) ' + crypto.createHash('sha256').update(r.bibliothek).digest('hex')
    + ', ' + Buffer.byteLength(r.bibliothek) + ' Byte');
}
