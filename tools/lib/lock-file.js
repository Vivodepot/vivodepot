'use strict';
/* lock-file.js — read a JSON file, and hold a run alone with a lock file beside it (24.12.2026, moved here unchanged so that tools with the
   register of offices, office-register.js, use the same lock). A second run finds the lock, stops and changes nothing. */
const fs = require('node:fs');
const { atomarAnlegen } = require('./atomar-anlegen.js');

function jsonLesen(pfad, was) {
  let wert;
  try { wert = JSON.parse(fs.readFileSync(pfad, 'utf8')); } catch (e) { throw new Error(was + ' unlesbar: ' + pfad); }
  return wert;
}

/* Führt `lauf` unter der Sperrdatei zu `datei` aus, synchron oder mit Promise. Die Sperrdatei fällt in beiden Fällen, auch bei
   einem Fehler. */
function unterSperre(datei, lauf) {
  const sperrdatei = datei + '.sperre';
  if (!atomarAnlegen(sperrdatei, String(process.pid) + '\n')) {
    throw new Error('die Sperrdatei ' + sperrdatei + ' liegt: Ein anderer Lauf ist aktiv, oder sie blieb nach einem Abbruch liegen und ist von Hand zu entfernen; nichts wurde geändert');
  }
  const freigeben = () => fs.unlinkSync(sperrdatei);
  let ergebnis;
  try {
    ergebnis = lauf();
  } catch (e) {
    freigeben();
    throw e;
  }
  if (ergebnis && typeof ergebnis.then === 'function') return ergebnis.finally(freigeben);
  freigeben();
  return ergebnis;
}

module.exports = { jsonLesen, unterSperre };
