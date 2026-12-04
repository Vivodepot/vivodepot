'use strict';
/* Der Vorsatz des Depot-Dateinamens kommt aus dem Sprachmodul (strings:depotDateinameVorsatz.text), nicht fest aus dem Kern.
   Grundkonzept: eine neue Sprachfassung entsteht allein durch ein neues Modul. Ein englisches Produkt schlägt darum
   „My-Vivodepot_<Datum>.vivodepot“ vor, ein deutsches wie bisher byte-gleich „Mein-Vivodepot_<Datum>.vivodepot“.
   Dazu: Erkennen und Öffnen einer Datei hängen nicht am Namen (alter und neuer Name verhalten sich gleich), und keine
   zweite Stelle schreibt den Vorsatz fest. Rot-Beweis an einer Kopie des Kerns mit dem alten festen Vorsatz. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
/* Öffentlicher Weg: der öffentliche Zuschnitt baut kein Pro-Produkt (tools/lib/vier-produkte.js, PRODUKTE). Die Pro-Fälle werden dort
   sichtbar übersprungen, die Privat-Fälle laufen weiter. */
const baubar = (slug) => require('../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);

const TAG = new Date(2026, 11, 1, 12, 0, 0);
const KERN = path.join(__dirname, '..', 'vivodepot.html');

test('[Dateiname·Vorsatz] deutsch byte-gleich wie bisher, englisch aus dem Sprachmodul', () => {
  for (const produkt of ['privat-de', 'pro-de'].filter(baubar)) {
    assert.equal(ladeKern({ produkt }).V.depotDateiname(TAG), 'Mein-Vivodepot_2026-12-01.vivodepot', produkt);
  }
  for (const produkt of ['privat-en', 'pro-en'].filter(baubar)) {
    assert.equal(ladeKern({ produkt }).V.depotDateiname(TAG), 'My-Vivodepot_2026-12-01.vivodepot', produkt);
  }
  assert.equal(ladeKern({ blank: true }).V.depotDateiname(TAG), 'Vivodepot_2026-12-01.vivodepot', 'ohne Modul ohne Vorsatz, kein Satz im Kern');
});

test('[Dateiname·Vorsatz] Erkennen und Öffnen hängen nicht am Namen: alter und neuer Name verhalten sich gleich', async () => {
  const { V } = ladeKern({ produkt: 'privat-en' });
  await V.depotAnlegen('pw-vorsatz');
  const roh = await V.depotSerialisieren();
  const text = JSON.stringify(roh);
  const ergebnisse = [];
  for (const name of ['Mein-Vivodepot_2026-12-01.vivodepot', 'My-Vivodepot_2026-12-01.vivodepot', 'irgendwas.json']) {
    const k = ladeKern({ produkt: 'privat-en' });
    k.V.renderCryptoOverlay(null, false, false);
    k.document.getElementById('co-datei').files = [{ name, size: text.length, text: async () => text }];
    await k.V._dateiErkennungAuffrischen();
    const zeile = k.document.getElementById('co-datei-erkennung');
    const geladen = await k.V.depotLaden(JSON.parse(text), 'pw-vorsatz');
    ergebnisse.push({ erkannt: zeile.hidden ? null : zeile.textContent, uuid: geladen && geladen.depotUUID !== undefined ? geladen.depotUUID : JSON.stringify(Object.keys(geladen || {})) });
  }
  assert.ok(ergebnisse[0].erkannt, 'die Datei wird erkannt');
  assert.deepEqual(ergebnisse[1], ergebnisse[0], 'neuer Name wie alter');
  assert.deepEqual(ergebnisse[2], ergebnisse[0], 'beliebiger Name wie alter');
});

test('[Dateiname·Vorsatz] eine Quelle: kein Code im Kern schreibt den Vorsatz „Mein-“ fest', () => {
  const zeilen = fs.readFileSync(KERN, 'utf8').split('\n').filter((z) => !/^\s*(\/\/|\/\*|\*)/.test(z));
  const fest = zeilen.filter((z) => /['"`]Mein-/.test(z));
  assert.deepEqual(fest, [], 'feste Vorsätze: ' + fest.join(' | '));
});

/* Der Rot-Beweis braucht nur ein englisches Produkt, nicht Pro: das erste baubare (privat-en baut auch der öffentliche Zuschnitt).
   So läuft er überall und setzt nie aus (keine Stelle für die Skip-Ratsche). */
const ENGLISCH = ['privat-en', 'pro-en'].find((slug) => baubar(slug));
test('[Dateiname·Vorsatz·Rot-Beweis] mit dem alten festen Vorsatz schlägt ein englisches Produkt „Mein-“ vor', () => {
  assert.ok(ENGLISCH, 'ein englisches Produkt ist baubar');
  const alt = "  return (vorsatz ? vorsatz + '-' : '') + _dateiNamePraefix() + '_' + datum + '.vivodepot';";
  const text = fs.readFileSync(KERN, 'utf8');
  assert.equal(text.split(alt).length, 2, 'die Zeile steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dateiname-vorsatz-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, text.replace(alt, "  return 'Mein-' + _dateiNamePraefix() + '_' + datum + '.vivodepot';"));
    const V = ladeKern({ htmlPfad: kopie, backen: true, produkt: ENGLISCH }).V;
    assert.equal(V.depotDateiname(TAG), 'Mein-Vivodepot_2026-12-01.vivodepot', 'die Mutation trägt den alten Fehler');
    assert.notEqual(V.depotDateiname(TAG), 'My-Vivodepot_2026-12-01.vivodepot', 'die erste Probe wäre rot');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
