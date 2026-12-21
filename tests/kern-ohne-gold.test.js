'use strict';
/* kern-ohne-gold.test.js — Gold steht nur im Logo (Designhandbuch; Entscheidung 19.12.2026 zu Punkt 6, Variante B:
   Gold weicht, Gold nur im Logo). Im Kern (vivodepot.html) steht kein Gold-Literal in Stil-Form: kein Hex-Wert und keine
   rgb()/rgba()-Form der Gold-Familie. Gestaltungswerte kommen aus dem Erscheinungsbild-Modul, die Markenfarben aus dem
   Marken-Modul des Rezepts.

   UMFANG (Festlegung 19.12.2026, ohne Ausnahmeliste): Die PDF-Farben als RGB-Tripel (Wortmarke, Trennlinie der
   Antwort-Kopie) nimmt der Kern-Wagen PDF und Logo in diese Probe auf, den VC-Issuer sein eigener Wagen (Anschluss an das
   Erscheinungsbild-Modul).

   DIE GOLD-FAMILIE: die festen Werte unten (Oberflächen-Gold hell, Nacht, hoher Kontrast, die Gold-Fläche, die Logo-Golds
   und die Golds, die der VC-Issuer bisher selbst führt) und dazu jeder Wert, den das Ab-Werk-Erscheinungsbild für ein
   Token `--gold…` oder `--logo-gold-…` setzt, gelesen über den Weg der Anwendung (ERSCHEINUNGSBILD_AB_WERK_PFAD).

   Gesucht wird im ganzen Dateitext, auch in Kommentaren: ein Kommentar nennt eine Farbe mit Namen, nicht mit Wert. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const DATEIEN = Object.freeze(['vivodepot.html']);

const FESTE_GOLDS = Object.freeze([
  '#8a6d3a', '#c9a86a', '#5a4416',            // Oberflächen-Gold: hell, Nacht, hoher Kontrast
  '#f7f1e3', '#f3ead4', '#2a2418',            // Gold-Fläche: hell, hoher Kontrast, Nacht
  '#ae9363', '#f7e3a3', '#9a7b46',            // Logo-Gold 1–3
  '#6e5527', '#d8c79a',                       // Gold tief und Gold-Linie des VC-Issuers
]);

function goldFamilie() {
  const werte = new Set(FESTE_GOLDS);
  const { ERSCHEINUNGSBILD_AB_WERK_PFAD } = require('../tools/lib/vier-produkte.js');
  const modul = JSON.parse(fs.readFileSync(ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8'));
  for (const ebene of ['basis', 'dunkel', 'hochkontrast']) {
    for (const [name, wert] of Object.entries(modul[ebene] || {})) {
      if (/^--(logo-)?gold(-|$)/.test(name) && /^#[0-9a-f]{6}$/i.test(String(wert))) werte.add(String(wert).toLowerCase());
    }
  }
  return [...werte].sort();
}

function muster(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return [
    { art: 'hex', re: new RegExp('#' + hex.slice(1) + '(?:[0-9a-f]{2})?(?![0-9a-f])', 'gi') },
    { art: 'rgb', re: new RegExp('rgba?\\(\\s*' + r + '\\s*,\\s*' + g + '\\s*,\\s*' + b + '(?![0-9])', 'gi') },
  ];
}

/* Alle Gold-Literale einer Datei in Stil-Form. */
function befunde(name, text, familie = goldFamilie()) {
  const fremd = [];
  for (const hex of familie) {
    for (const { re } of muster(hex)) {
      for (const m of text.matchAll(re)) fremd.push(name + ':' + text.slice(0, m.index).split('\n').length + ' ' + m[0]);
    }
  }
  return { fremd };
}

function pruefe(name, text) {
  const { fremd } = befunde(name, text);
  assert.deepEqual(fremd, [], 'Gold-Literal im Kern (Gold nur im Logo; Wert aus dem Erscheinungsbild-Modul)');
}

const TEXTE = Object.fromEntries(DATEIEN.map((d) => [d, fs.readFileSync(path.join(REPO, d), 'utf8')]));

for (const d of DATEIEN) {
  test('[Kern ohne Gold] ' + d + ' trägt kein Gold-Literal in Stil-Form', () => pruefe(d, TEXTE[d]));
}

test('[Kern ohne Gold] die Gold-Familie enthält das Oberflächen-Gold und die drei Logo-Golds', () => {
  const f = goldFamilie();
  for (const w of ['#8a6d3a', '#c9a86a', '#ae9363', '#f7e3a3', '#9a7b46']) assert.ok(f.includes(w), w);
});

test('[Kern ohne Gold] die Saat der eigenen Marke trägt keine Sekundärfarbe', () => {
  const a = TEXTE['vivodepot.html'].indexOf('const AB_WERK_BRANDING = Object.freeze({');
  assert.ok(a > 0, 'AB_WERK_BRANDING');
  assert.doesNotMatch(TEXTE['vivodepot.html'].slice(a, TEXTE['vivodepot.html'].indexOf('});', a)), /farbeSekundaer/);
});

test('[Kern ohne Gold·Rot-Beweis] ein eingesetztes Gold-Literal macht die Probe rot', () => {
  const k = TEXTE['vivodepot.html'];
  const a = k.indexOf('const AB_WERK_BRANDING = Object.freeze({');
  const faelle = [
    k.replace("farbePrimaer: '#4F6539', ", "farbePrimaer: '#4F6539', farbeSekundaer: '#8a6d3a', "),
    k.slice(0, a) + "const _X = 'rgb(201,168,106)';\n" + k.slice(a),
    k.slice(0, a) + "const _X = '#AE9363';\n" + k.slice(a),
    k.slice(0, a) + "const _X = '#8a6d3aff';\n" + k.slice(a),
    k.replace('<p class="gesperrt" style="font-weight:var(--fw-semibold)">', '<p class="gesperrt" style="color:#8a6d3a; font-weight:var(--fw-semibold)">'),
  ];
  for (const t of faelle) {
    assert.notEqual(t, k);
    assert.throws(() => pruefe('vivodepot.html', t));
  }
});

test('[Kern ohne Gold·Gegenprobe] rgb(1138,109,58) und #8a6d3ab sind keine Gold-Literale', () => {
  const { fremd } = befunde('x.html', 'a = "rgb(1138,109,58)"; b = "#8a6d3ab0c";', goldFamilie());
  assert.deepEqual(fremd, []);
});
