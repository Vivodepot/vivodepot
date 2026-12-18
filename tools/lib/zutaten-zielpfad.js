'use strict';
/* Wo eine Zutat eines Produkts ausgeliefert wird (Spezifikation 9.8): der Stand aus SCHALEN_STAND, der Ordner nach Modul-Typ,
   darunter der Stand, darunter der Dateiname. Eine Quelle für das Auslieferungswerkzeug und für den Bau aus dem Repo
   (tools/produkt-konfektionieren.js), damit die Zutatenliste beider Wege dieselben Pfade nennt. */
const path = require('node:path');

function schalenStandLesen(kernText) {
  const m = /SCHALEN_STAND = 'v(\d+)'/.exec(kernText);
  if (!m) throw new Error('SCHALEN_STAND nicht in vivodepot.html gefunden — Format geändert? Nicht raten, nachsehen.');
  return m[1];
}

function remoteOrdner(modulTyp, istTemplate) {
  return (modulTyp === 'vorlage' || istTemplate) ? 'templates' : 'module';
}

function modulZielPfad(modulTyp, standzahl, modulPfad, istTemplate) {
  return remoteOrdner(modulTyp, istTemplate) + '/v' + standzahl + '/' + path.basename(modulPfad);
}

// Alle Dateien, die irgendein auslieferbares Produkt als TEMPLATE führt (U2-ADR-427), als aufgelöste Pfade.
function templatePfadeAlle() {
  const { auslieferbareProdukte } = require('./vier-produkte.js');
  const menge = new Set();
  for (const p of auslieferbareProdukte()) for (const f of (p.templatePfade || [])) menge.add(path.resolve(f));
  return menge;
}

module.exports = { schalenStandLesen, remoteOrdner, modulZielPfad, templatePfadeAlle };
