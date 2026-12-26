'use strict';
/* Kern raus, Marke (22.12.2026; Entscheidung 19.12.2026 „Alles raus aus dem Kern“): Name, Domain, Farbe und Schrift der Marke stehen im
   Marken-Modul des Rezepts (tools/marken/vivodepot-marke.json) und nur als leere Region AB_WERK_BRANDING_PRODUKT im Kern.
   Geprüft: (1) der Kern trägt keine Marke und keinen Rückfall; (2) jedes Produkt trägt sie wie vorher; (3) eine andere Marke entsteht
   allein durch ein anderes Modul; (4) fehlt das Modul, bleibt das Marken-Modul einer Datei stehen und wirkt, nichts geht verloren.
   Rot-Beweis: auf dem Stand davor trägt der Kern die Konstante und die Rückfälle selbst, (1) ist dort rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');

const REPO = path.join(__dirname, '..');
const QUELLE = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const MARKE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'marken', 'vivodepot-marke.json'), 'utf8'));
const FREMD = Object.freeze({ modulTyp: 'branding', moduleVersion: 1, herkunft: 'probe-verein', name: 'Probe-Verein',
  domain: 'probe-verein.example', farbePrimaer: '#8b1a2b', farbeSekundaer: '#1a3a8b', schriftart: 'Segoe UI', logo: null });

// Was im Kern noch eine Marke trägt: die Region ist nicht leer, eine Konstante oder ein Rückfall steht im Text, oder das nackte Gerüst nennt eine.
function markenVerstoesse(quelle, V) {
  const v = [];
  if (!/\/\* AB_WERK_BRANDING_PRODUKT:BEGIN \*\/\nconst AB_WERK_BRANDING_PRODUKT = null;\n\/\* AB_WERK_BRANDING_PRODUKT:END \*\//.test(quelle)) v.push('die Region ist nicht leer');
  if (/const AB_WERK_BRANDING = /.test(quelle)) v.push('Konstante der eigenen Marke');
  if (/_AB_WERK_BRANDING\.(name|domain)\) \|\| '[^']/.test(quelle)) v.push('Rückfall auf ein Literal');
  if (V._AB_WERK_BRANDING !== null) v.push('ohne Modul steht eine Marke ab Werk');
  if (V._markeName() !== '') v.push('ohne Modul steht ein Name');
  if (V._markeDomain() !== '') v.push('ohne Modul steht eine Domain');
  if (V._markeFarbePrimaerHex() !== null) v.push('ohne Modul steht eine Farbe');
  if (V._istEigeneMarkeInhalt(MARKE) !== false) v.push('ohne Modul gilt eine Marke als die eigene');
  return v;
}
test('[Kern raus Marke] der Kern trägt keine Marke und keinen Rückfall, nur die leere Region', () => {
  assert.deepEqual(markenVerstoesse(QUELLE, ladeKern({ blank: true }).V), []);
});
test('[Kern raus Marke·Rot-Beweis] Konstante, Rückfall und gefüllte Region im Kern und eine Marke im Gerüst werden gemeldet', () => {
  const leer = ladeKern({ blank: true }).V;
  const region = 'const AB_WERK_BRANDING_PRODUKT = null;';
  assert.equal(QUELLE.split(region).length, 2, 'Vorbedingung: die Region steht genau einmal da');
  assert.deepEqual(markenVerstoesse(QUELLE.replace(region, "const AB_WERK_BRANDING_PRODUKT = { name: 'X' };"), leer), ['die Region ist nicht leer']);
  assert.deepEqual(markenVerstoesse(QUELLE + '\nconst AB_WERK_BRANDING = {};', leer), ['Konstante der eigenen Marke']);
  assert.deepEqual(markenVerstoesse(QUELLE + "\nconst n = (_AB_WERK_BRANDING && _AB_WERK_BRANDING.name) || 'X';", leer), ['Rückfall auf ein Literal']);
  assert.deepEqual(markenVerstoesse(QUELLE, ladeKern({ brandingProdukt: MARKE }).V).length, 5, 'ein Kern mit Marke fällt an jeder Angabe auf');
});

test('[Kern raus Marke] jedes Produkt trägt die Marke aus dem Modul', () => {
  for (const { slug } of PRODUKTE) {
    const { V } = ladeKern({ produkt: slug });
    assert.equal(V._markeName(), MARKE.name, slug);
    assert.equal(V._markeDomain(), MARKE.domain, slug);
    assert.equal(V._markeFarbePrimaerHex(), MARKE.farbePrimaer, slug);
    assert.equal(V._AB_WERK_BRANDING.schriftart, MARKE.schriftart, slug);
    assert.equal(V._istEigeneMarkeInhalt(MARKE), true, slug);
  }
});

test('[Kern raus Marke] eine andere Marke entsteht allein durch ein anderes Modul', () => {
  const { V } = ladeKern({ brandingProdukt: FREMD });
  assert.equal(V._markeName(), FREMD.name);
  assert.equal(V._markeDomain(), FREMD.domain);
  assert.equal(V._markeFarbePrimaerHex(), FREMD.farbePrimaer);
  assert.equal(V._abWerkPartnerBranding().name, FREMD.name);
  assert.equal(V._istEigeneMarkeInhalt(FREMD), false, 'die Marke eines Partners ist nicht die eigene des Hauses');
});

test('[Kern raus Marke] fehlt das Modul, bleibt das Marken-Modul der Datei stehen und wirkt', () => {
  const { V } = ladeKern({ blank: true });
  const d = V.leeresDepot();
  d.brandingModule = [Object.assign({}, FREMD)];
  const nach = V.depotNormalisieren(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(JSON.parse(JSON.stringify(nach.brandingModule)), [Object.assign({}, FREMD)], 'nichts verworfen, nichts umgeschrieben');
});

const KOPPLUNG = { PROBEN: [
  { fuer: '[Kern raus Marke] der Kern trägt keine Marke und keinen Rückfall, nur die leere Region', diskriminante: markenVerstoesse },
] };
void KOPPLUNG;
