'use strict';
/* vd-formate-kernwerte.test.js — der Block VD-FORMATE trägt jede Farbe mit dem Wert des Kerns (06.12.2026)
   ─────────────────────────────────────────────────────────────────
   Der gebackene Block (tools/erscheinung/vd-formate.css, tools/gestaltung-definition.js --backen) trägt jede Farbe der
   Gestaltungsdefinition (U2-ADR-525, grundwerte.farben.namen) für hell, hohen Kontrast und Nacht. Die Werte sind ein Umzug an
   die Quelle, keine neue Farbe: Geprüft wird jeder Wert byte-gleich gegen das, was der Kern selbst aus demselben Modul
   anwendet. Die Vergleichswerte rechnet der Kern aus (erscheinungsbildPruefen im <script id="erscheinungsbild">, ohne DOM
   ausgeführt), nicht der Backweg. Je Modus gilt die Kaskade beider Seiten: die Ebene, sonst der Hellwert. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO = path.join(__dirname, '..');
const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html'));
const BLOCK = fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'vd-formate.css'), 'utf8');
const DEF = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'definition.json'), 'utf8'));
const MODUL = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'), 'utf8'));

function kernEbenen(modul) {
  const anfang = '<script id="erscheinungsbild">';
  const a = KERN.indexOf(anfang);
  const e = KERN.indexOf('</script>', a);
  const K = vm.runInContext(KERN.slice(a + anfang.length, e) + '\n;({ pruefen: erscheinungsbildPruefen })', vm.createContext({}));
  const g = K.pruefen(modul);
  assert.ok(g && g.gueltig, 'der Kern nimmt das Modul an');
  return g.ebenen;
}

const KOPF = { hell: '.vd-formate {', kontrast: 'html.high-contrast .vd-formate {', dunkel: 'html.dark-mode .vd-formate, .vd-formate.vd-dunkel {' };
function blockEbenen(css) {
  const raus = {};
  for (const [ebene, kopf] of Object.entries(KOPF)) {
    const zeile = css.split('\n').find((z) => z.startsWith(kopf + ' '));
    raus[ebene] = {};
    if (!zeile) continue;
    for (const d of zeile.slice(kopf.length, zeile.lastIndexOf('}')).split(/;\s*/)) {
      const m = /^\s*(--[a-z0-9-]+):\s*([\s\S]+?)\s*$/i.exec(d);
      if (m) raus[ebene][m[1]] = m[2];
    }
  }
  return raus;
}

/* Abweichungen je Name und Modus; leer heißt byte-gleich. */
function abweichungen(css, kern, namen) {
  const b = blockEbenen(css);
  const k = { hell: kern.basis || {}, kontrast: kern.hochkontrast || {}, dunkel: kern.dunkel || {} };
  const raus = [];
  for (const n of namen) {
    if (b.hell[n] === undefined) { raus.push(n + ' fehlt im Block'); continue; }
    for (const modus of ['hell', 'kontrast', 'dunkel']) {
      const imBlock = modus === 'hell' ? b.hell[n] : (b[modus][n] !== undefined ? b[modus][n] : b.hell[n]);
      const imKern = modus === 'hell' ? k.hell[n] : (k[modus][n] !== undefined ? k[modus][n] : k.hell[n]);
      if (imBlock !== imKern) raus.push(n + ' (' + modus + '): Block ' + imBlock + ', Kern ' + imKern);
    }
  }
  return raus;
}

const NAMEN = DEF.grundwerte.farben.namen;
const KERNWERTE = kernEbenen(MODUL);

test('[FORMATE·Kernwerte] jede Farbe der Definition steht im Block, byte-gleich mit dem Kern in hell, Kontrast und Nacht', () => {
  assert.ok(NAMEN.length >= 20, 'Positivkontrolle: die Farben der Definition werden gelesen (' + NAMEN.length + ')');
  assert.ok(Object.keys(KERNWERTE.hochkontrast || {}).length > 0, 'Positivkontrolle: der Kern hat eine Kontrast-Ebene');
  assert.ok(BLOCK.includes(KOPF.kontrast), 'der Block trägt eine Ebene für hohen Kontrast');
  assert.deepEqual(abweichungen(BLOCK, KERNWERTE, NAMEN), []);
});

test('[FORMATE·Kernwerte·Rot] ein geänderter Wert, ein fehlender Name und ein fehlender Kontrastwert werden gefunden', () => {
  const zeile = (kopf) => BLOCK.split('\n').find((z) => z.startsWith(kopf + ' '));
  const hell = zeile(KOPF.hell);
  const kontrast = zeile(KOPF.kontrast);
  const geaendert = BLOCK.replace(hell, hell.replace('--ink: #1d211e;', '--ink: #1d211f;'));
  assert.match(abweichungen(geaendert, KERNWERTE, NAMEN).join('\n'), /--ink \(hell\)/);
  const ohneName = BLOCK.replace(hell, hell.replace(/--warning: [^;]+; /, ''));
  assert.match(abweichungen(ohneName, KERNWERTE, NAMEN).join('\n'), /--warning fehlt im Block/);
  const ohneKontrast = BLOCK.replace(kontrast + '\n', '');
  assert.match(abweichungen(ohneKontrast, KERNWERTE, NAMEN).join('\n'), /--ink \(kontrast\)/);
});
