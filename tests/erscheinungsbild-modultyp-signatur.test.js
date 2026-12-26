'use strict';
/* erscheinungsbild-modultyp-signatur.test.js — ein Erscheinungsbild-Modul trägt die Anwendung in seiner Signatur (19.12.2026)
   Module werden an der eigenen Signatur erkannt, nicht an einer Liste oder am Dateinamen (Entscheidung 17.12.2026). Die Haupt-App
   prüft modulTyp „erscheinungsbild“; Lese-App und Studio prüfen mit derselben Funktion ihren eigenen Typ, den sie als
   regeln.modulTyp übergeben („erscheinungsbild-lese-app“, „erscheinungsbild-studio“). So bekommt keine Anwendung das Modul einer
   anderen, und eine neue Anwendung braucht nur ein Modul mit ihrem Typ, keinen Eingriff in den Kern.
   Geprüft: die Kern-Funktion erscheinungsbildPruefen und ihr Spiegel _erscheinungsbildPruefen urteilen gleich; das Bauwerkzeug
   setzt den Typ mit --modul-typ. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { cssZuModul } = require('../tools/erscheinungsbild-modul.js');

const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(__dirname, '..', 'vivodepot.html'));

function kernPruefen(kernText = KERN) {
  const anfang = '<script id="erscheinungsbild">';
  const a = kernText.indexOf(anfang);
  const e = kernText.indexOf('</script>', a);
  return vm.runInContext(kernText.slice(a + anfang.length, e) + '\n;erscheinungsbildPruefen', vm.createContext({}));
}
const R = P.erscheinungsbildRegelnLesen(KERN);
const modul = (modulTyp) => ({ modulTyp, id: 'probe', basis: {}, hochkontrast: {}, dunkel: {} });
const typFund = (u) => u.verworfene.some((v) => v.schluessel === 'modulTyp' && v.grund === 'falscher-modultyp');

test('[Erscheinungsbild·Signatur] ohne Angabe gilt „erscheinungsbild“; der Typ einer anderen Anwendung wird verworfen', () => {
  for (const pruefen of [kernPruefen(), P._erscheinungsbildPruefen]) {
    assert.equal(typFund(pruefen(modul('erscheinungsbild'), R)), false);
    assert.equal(typFund(pruefen(modul('erscheinungsbild-lese-app'), R)), true);
    assert.equal(typFund(pruefen(modul('erscheinungsbild-studio'), R)), true);
  }
});

test('[Erscheinungsbild·Signatur] mit regeln.modulTyp prüft eine Anwendung genau ihren eigenen Typ', () => {
  for (const pruefen of [kernPruefen(), P._erscheinungsbildPruefen]) {
    for (const typ of ['erscheinungsbild-lese-app', 'erscheinungsbild-studio']) {
      const RA = Object.assign({}, R, { modulTyp: typ });
      assert.equal(typFund(pruefen(modul(typ), RA)), false, typ);
      assert.equal(typFund(pruefen(modul('erscheinungsbild'), RA)), true, typ + ': das Modul der Haupt-App gilt hier nicht');
    }
  }
});

test('[Erscheinungsbild·Signatur] das Bauwerkzeug setzt den Typ, ohne Angabe „erscheinungsbild“', () => {
  const css = ':root { --ink: #111111; }';
  assert.equal(cssZuModul(css, 'x').modulTyp, 'erscheinungsbild');
  assert.equal(cssZuModul(css, 'x', { modulTyp: 'erscheinungsbild-studio' }).modulTyp, 'erscheinungsbild-studio');
});

test('[Erscheinungsbild·Signatur·Rot-Beweis] eine Prüfung, die regeln.modulTyp übergeht, fällt auf', () => {
  const alt = KERN.replace("modul.modulTyp !== (R.modulTyp || 'erscheinungsbild')", "modul.modulTyp !== 'erscheinungsbild'");
  assert.notEqual(alt, KERN, 'die Mutation greift');
  const RA = Object.assign({}, R, { modulTyp: 'erscheinungsbild-lese-app' });
  assert.equal(typFund(kernPruefen(alt)(modul('erscheinungsbild-lese-app'), RA)), true, 'die alte Prüfung verwirft das Lese-App-Modul');
  assert.equal(typFund(kernPruefen()(modul('erscheinungsbild-lese-app'), RA)), false);
});
