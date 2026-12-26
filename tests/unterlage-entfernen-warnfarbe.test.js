'use strict';
/* Entscheid 20.11.2026: „Löschen sollte lieber rot sein …, denn es ist irreversibel.“ Das Entfernen einer Unterlage ist unumkehrbar:
   · der Zeilenknopf „Entfernen“ trägt die Warnvariante .btn-mini.btn-mini-warnung (Schrift und Rand in --error, nachts in der helleren
     Fehlerschrift) und sitzt rechts am Zeilenrand;
   · in der Rückfrage ist „Abbrechen“ der Hauptknopf, „Entfernen“ der zweite Knopf mit warnung (= .btn-sek-warnung).
   Statisch aus vivodepot.html gelesen. Rot-Beweis am alten Kanon-Stand: dort gibt es die Klasse btn-mini-warnung nicht, der Zeilenknopf ist ein
   schlichtes .btn-mini, und die Rückfrage hat „Entfernen“ als Hauptknopf (primaerLabel) und das eingebaute „Abbrechen“ als zweiten Knopf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { mitGrundstil } = require('../tools/lib/grundstil.js');
const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
// Der Stil steht seit dem 23.12.2026 im Modul; gelesen wird der Kern mit eingesetztem Grundstil, wie ihn der Bau erzeugt.
const MIT_STIL = mitGrundstil(KERN);

function stueck(von, bis) {
  const a = KERN.indexOf(von);
  assert.ok(a >= 0, 'Vorbedingung: ' + von);
  const b = KERN.indexOf(bis, a);
  assert.ok(b > a, 'Vorbedingung: ' + bis);
  return KERN.slice(a, b);
}

test('[Unterlage·Warnfarbe] der Zeilenknopf „Entfernen“ trägt die Warnvariante des kleinen Knopfs', () => {
  const liste = stueck('function mappeListeHTML(liste) {', '// Reine Suche Stufe 1');
  assert.ok(/class="btn-mini btn-mini-warnung" data-mappe-zeile-entfernen="/.test(liste),
    'ROT am Kanon: der Zeilenknopf ist ein schlichtes .btn-mini');
  assert.ok(/<span class="liste-eintrag-aktionen"><button[^>]*data-mappe-zeile-entfernen/.test(liste), 'der Knopf steht im Aktionsplatz der Zeile');
});

const STILREGELN = [
  ['hell: Schrift und Rand in --error', /\.btn-mini\.btn-mini-warnung \{[^}]*color: var\(--error\) !important;[^}]*border-color: var\(--error\) !important;/],
  ['Nacht: die hellere Fehlerschrift (--error auf dunklem Grund reicht nicht)', /html\.dark-mode \.btn-mini\.btn-mini-warnung \{[^}]*color: var\(--feld-fehler-schrift\) !important;/],
  ['rechts am Zeilenrand', /\.mappe-eintrag > \.liste-eintrag-aktionen \{[^}]*margin-left: auto !important;/],
];
const stilMaengel = (text) => STILREGELN.filter(([, regel]) => !regel.test(text)).map(([name]) => name);
test('[Unterlage·Warnfarbe] die Warnvariante ist in --error, nachts in der Fehlerschrift, und rückt an den rechten Zeilenrand', () => {
  assert.deepEqual(stilMaengel(MIT_STIL), []);
});

test('[Unterlage·Warnfarbe·Rot-Beweis] jede der drei Regeln fehlt einzeln im Grundstil: die Probe nennt genau sie', () => {
  for (const [name, regel] of STILREGELN) {
    const ohne = MIT_STIL.replace(regel, '');
    assert.notEqual(ohne, MIT_STIL, 'Vorbedingung: ' + name);
    assert.deepEqual(stilMaengel(ohne), [name]);
  }
});

test('[Unterlage·Warnfarbe] die gemeinsame Rückfrage „unumkehrbar“: „Abbrechen“ ist der Hauptknopf, das Bestätigen der zweite mit warnung', () => {
  const art = stueck('function rueckfrageUnumkehrbar(', 'function _modalNurSchliessenKnopf');
  assert.ok(/primaerLabel: STRINGS\.btnAbbrechen,/.test(art), 'ROT am Kanon: die Art gibt es nicht');
  assert.ok(/ohneAbbrechen: true,/.test(art), 'kein zweites, eingebautes „Abbrechen“');
  assert.ok(/zweitAktion: \{ label: bestaetigenLabel, warnung: true, handler: onBestaetigen \}/.test(art), 'Bestätigen als zweitAktion mit warnung');
  // Die Klasse, die ui.modal für warnung setzt, ist die vorhandene Warnvariante des Zweitknopfs.
  assert.ok(/zweitAktion\.warnung \? ' btn-sek-warnung' : ''/.test(KERN));
});

/* Jede Stelle ruft die gemeinsame Art auf und setzt kein eigenes primaerLabel (und kein eigenes ui.modal) für das Entfernen. */
const STELLEN = [
  ['flowMappeEntfernen', 'function flowMappeEntfernen(id) {', '// Nach einer Änderung an der Mappe'],
  ['flowPosteingangEntfernen', 'function flowPosteingangEntfernen(id) {', 'function renderEinlesen() {'],
  ['flowEmpfaengerkreisFachEntfernen', 'function flowEmpfaengerkreisFachEntfernen(id) {', '/* Rücknahme Stufe B'],
  ['flowEmpfaengerkreisEntfernen', 'function flowEmpfaengerkreisEntfernen(id) {', 'function _kreisZeileHTML('],
  ['flowVorlageWerteLeeren', 'function flowVorlageWerteLeeren(vorlageId) {', 'function flowEmpfaengerkreisEntfernen(id) {'],
  ['flowListenEintragEntfernen', 'function flowListenEintragEntfernen(sektorId, feld, index) {', '// Reines Mapping: aus einem Sub-Werte-Objekt'],
  ['flowPersonRegisterEntfernen', 'function flowPersonRegisterEntfernen(id) {', '// Sichtbarer Urheberschafts-Beleg'],
  ['Zeile entfernen in der Liste (data-refm-weg)', "const weg = z.querySelector('[data-refm-weg]');", "const hoch = z.querySelector('[data-refm-hoch]');"],
  ['flowSubDepotWiderspruchEntfernen', 'function flowSubDepotWiderspruchEntfernen(depotUUID, widerspruchId) {', '// Die zwei Felder der Vorsorge-Anweisung'],
  ['Dokument löschen (data-doku-loeschen)', "host.querySelectorAll('[data-doku-loeschen]')", '/* ── D40/D41'],
];
for (const [name, von, bis] of STELLEN) {
  test('[Unterlage·Warnfarbe] ' + name + ' ruft die gemeinsame Rückfrage auf und setzt kein eigenes primaerLabel', () => {
    const s = stueck(von, bis);
    assert.ok(/rueckfrageUnumkehrbar\(\{/.test(s), 'ROT am Kanon: eigener ui.modal-Aufruf');
    assert.ok(/bestaetigenLabel:/.test(s) && /onBestaetigen:/.test(s));
    assert.ok(!/primaerLabel:/.test(s), 'kein eigenes primaerLabel');
    assert.ok(!/ui\.modal\(/.test(s), 'kein eigener Dialog');
  });
}

test('[Unterlage·Warnfarbe] die Zeilenknöpfe und der große Knopf der Vorschau tragen die Warnvariante', () => {
  for (const attr of ['data-mappe-zeile-entfernen', 'data-vorlage-leeren', 'data-eintrag-entfernen', 'data-person-entfernen']) {
    assert.ok(new RegExp('class="btn-mini btn-mini-warnung" ' + attr + '=').test(KERN), 'ROT am Kanon: ' + attr + ' ist ein schlichtes .btn-mini');
  }
  assert.ok(/class="btn btn-sek btn-sek-warnung" data-mappe-entfernen="/.test(KERN), 'Vorschau: btn-sek-warnung');
});

test('[Unterlage·Warnfarbe] „Wiederherstellungs-Code entfernen“ (Klasse Sperre, gegengelesen 02.12.2026) nutzt die Art, der Ablauf bleibt in seiner Reihenfolge', () => {
  const i = KERN.indexOf('function _whcEntfernenFragen() {');
  const rumpf = KERN.slice(i, KERN.indexOf('\n}\n', i));
  assert.ok(/rueckfrageUnumkehrbar\(\{/.test(rumpf) && /bestaetigenLabel: STRINGS\.whcEntfernenKnopf,/.test(rumpf) && !/primaerLabel/.test(rumpf), 'ROT am Kanon: eigener Dialog mit Entfernen als Hauptknopf');
  const folge = ['whcHuelleEntfernen()', 'schliessen()', 'markiereUngespeichert(1)', 'speichernOderFehlschlagMarkieren()', 'zugangGeaendertDateiFuehren()'].map((t) => rumpf.indexOf(t));
  assert.ok(folge.every((x, k) => x > 0 && (k === 0 || x > folge[k - 1])), 'Reihenfolge des Ablaufs verändert: ' + folge.join(','));
});

/* Der Leitfaden (Style-Guide) bleibt drinnen; diese Probe geht hinaus und liest nur das Produkt. Dass der Leitfaden die Variante
   nennt, verlangt drinnen der Drift-Wächter seines Klassen-Abschnitts 10.3: jede Klasse des Kerns steht dort. */
