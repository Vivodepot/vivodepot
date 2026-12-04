#!/usr/bin/env node
'use strict';
/* Wer die Sitzung zurücksetzt, räumt auch das Dokument.

   _depotSpeicherZuruecksetzen() leert nur den Speicher. Bleibt die zuletzt gezeigte Ansicht in #content stehen, ist der Klartext weiter lesbar,
   auch wenn sie ausgeblendet ist. Jeder Aufruf muss darum in derselben Funktion danach _eingangsschirmDomAufraeumen() rufen, oder die Funktion
   steht mit Grund in tools/dom-raeumen-ausnahmen.json.

   Gelesen wird nur Quelltext. Aufruf: node tools/dom-raeumen-pruefen.js [--kern <pfad>] [--ausnahmen <pfad>]
   Probe: tests/schliessen-raeumt-klartext.test.js */
const fs = require('fs');
const path = require('path');

const RESET = '_depotSpeicherZuruecksetzen(';
const RAEUMEN = '_eingangsschirmDomAufraeumen(';

/* Blendet Kommentare zeilenweise aus. Regex-Literale und Zeichenketten mit Kommentarzeichen stören nur, wenn sie am Zeilenanfang oder nach einem
   Trenner stehen; ein Kern ohne gefundenen Aufruf gilt deshalb als Fehler. */
function ohneKommentare(text) {
  let imBlock = false;
  return text.split('\n').map((zeile) => {
    let rest = zeile;
    let aus = '';
    for (;;) {
      if (imBlock) {
        const ende = rest.indexOf('*/');
        if (ende < 0) return aus;
        rest = rest.slice(ende + 2);
        imBlock = false;
        continue;
      }
      const m = /(^|[\s;{}(])(\/\*|\/\/)/.exec(rest);
      if (!m) return aus + rest;
      const vor = rest.slice(0, m.index + m[1].length);
      if (m[2] === '//') return aus + vor;
      aus += vor;
      rest = rest.slice(m.index + m[1].length + 2);
      imBlock = true;
    }
  });
}

function pruefen(kern, ausnahmen) {
  const zeilen = ohneKommentare(kern);
  const verstoesse = [];
  const benutzteAusnahmen = new Set();
  let aufrufe = 0;
  zeilen.forEach((zeile, i) => {
    if (!zeile.includes(RESET) || /function\s+_depotSpeicherZuruecksetzen/.test(zeile)) return;
    aufrufe++;
    let kopf = '(ohne Funktion)';
    for (let k = i; k >= 0; k--) {
      const m = /^(?:async\s+)?function\s+([\w$]+)/.exec(zeilen[k]);
      if (m) { kopf = m[1]; break; }
    }
    let ende = i + 1;
    while (ende < zeilen.length && !/^}/.test(zeilen[ende])) ende++;
    const danach = [zeile.slice(zeile.indexOf(RESET) + RESET.length)].concat(zeilen.slice(i + 1, ende)).join('\n');
    if (danach.includes(RAEUMEN)) return;
    if (Object.prototype.hasOwnProperty.call(ausnahmen, kopf)) { benutzteAusnahmen.add(kopf); return; }
    verstoesse.push('Zeile ' + (i + 1) + ', ' + kopf + ': setzt die Sitzung zurück und räumt das Dokument nicht');
  });
  if (aufrufe === 0) verstoesse.push('kein Aufruf gefunden: der Kern oder die Lesung stimmt nicht');
  for (const name of Object.keys(ausnahmen)) {
    if (!benutzteAusnahmen.has(name)) verstoesse.push('Ausnahme ohne Bedarf: ' + name);
  }
  return { aufrufe, verstoesse };
}

function arg(name, vorgabe) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : vorgabe;
}

if (require.main === module) {
  const wurzel = path.join(__dirname, '..');
  const kern = fs.readFileSync(arg('--kern', path.join(wurzel, 'vivodepot.html')), 'utf8');
  const { ausnahmen } = JSON.parse(fs.readFileSync(arg('--ausnahmen', path.join(__dirname, 'dom-raeumen-ausnahmen.json')), 'utf8'));
  const r = pruefen(kern, ausnahmen);
  if (r.verstoesse.length) {
    console.error('[dom-raeumen] rot');
    r.verstoesse.forEach((v) => console.error('  ' + v));
    process.exit(1);
  }
  console.log('[dom-raeumen] grün, Aufrufe: ' + r.aufrufe);
}

module.exports = { pruefen, ohneKommentare };
