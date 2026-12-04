'use strict';
/* Paket-Zeichen (U2-ADR-525, Nachtrag 29.11.2026): das Zeichen für Vorlagen von außen (Gruppe „Weitere Bereiche“ in der
   Navigation, selbst eingelassene Module im Regal) ist ein Eintrag der Gestaltungsdefinition (--zeichen-herkunft-vorlage).
   Der Kern trägt eine geschützte Regel und eine Konstante; beide Stellen lesen von dort, keine zeichnet das Zeichen selbst. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const GD = require('../tools/gestaltung-definition.js');

const WURZEL = path.join(__dirname, '..');
const DEF = JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', 'erscheinung', 'definition.json'), 'utf8'));
const GRUNDLAGE = fs.readFileSync(path.join(WURZEL, 'tools', 'erscheinung', 'stil', 'grundlage.css'), 'utf8');

function schutzStil(src) {
  const a = src.indexOf('<style id="schutz-stil">');
  return src.slice(a, src.indexOf('</style>', a));
}

test('[Paket-Zeichen·Definition] Eintrag in der Definition, Token im Block, Regel im geschützten Stil', () => {
  const z = (DEF.grundwerte.zeichen || []).find((e) => e.token === '--zeichen-herkunft-vorlage');
  assert.ok(z, 'Eintrag --zeichen-herkunft-vorlage');
  assert.deepEqual(GD.definitionPruefen(DEF), []);
  assert.deepEqual(GD.zeichenSvgPruefen(z.token, z.svg), []);
  assert.ok(GRUNDLAGE.includes('--zeichen-herkunft-vorlage: ' + GD.zeichenDataUrl(z.svg) + ';'), 'Token im erzeugten Block');
  const { src } = ladeKern();
  assert.match(schutzStil(src), /\.zeichen-vorlage \{[^}]*mask: var\(--zeichen-herkunft-vorlage\)/, 'Regel im geschützten Stil des Kerns');
  assert.doesNotMatch(GRUNDLAGE, /\.zeichen-vorlage\s*\{/, 'kein Erscheinungsbild gestaltet das Paket-Zeichen');
});

test('[Paket-Zeichen·Stellen] Navigation und Regal lesen von der Konstante, keine Stelle zeichnet das Paket selbst', () => {
  const { src } = ladeKern();
  assert.match(src, /const ZEICHEN_VORLAGE_HTML = '<span class="zeichen-vorlage" aria-hidden="true"><\/span>';/);
  assert.match(src, /nav-gruppe-fremd"><summary><span class="ico">' \+ ZEICHEN_VORLAGE_HTML \+/, 'Navigation');
  assert.match(src, /const titelIcon = [^\n]*ZEICHEN_VORLAGE_HTML/, 'Regal');
  assert.equal((src.match(/icon\('package'\)/g) || []).length, 0, 'kein icon(\'package\') mehr im Kern');
});

test('[Paket-Zeichen·Rot-Beweis] ein zurückgesetztes icon(\'package\') oder eine fehlende Regel fiele auf', () => {
  const { src } = ladeKern();
  const kaputt = src.replace("ZEICHEN_VORLAGE_HTML + '</span> ' + STRINGS.gruppeWeitereBereiche", "icon('package') + '</span> ' + STRINGS.gruppeWeitereBereiche");
  assert.notEqual(kaputt, src);
  assert.equal((kaputt.match(/icon\('package'\)/g) || []).length, 1);
  const ohneRegel = schutzStil(src).replace(/\.zeichen-vorlage \{/, '.zeichen-x {');
  assert.doesNotMatch(ohneRegel, /\.zeichen-vorlage \{[^}]*mask: var\(--zeichen-herkunft-vorlage\)/);
});
