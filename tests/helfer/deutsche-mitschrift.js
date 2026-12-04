'use strict';
/* Die deutsche Mitschrift einer Produktdatei, für Proben der Lese-App (05.10.2026, Befund SPRACHREGELN-NICHT-ANGEWENDET).
   Die Lese-App liest Datumsformat und Trenner nur noch aus der Datei, nicht aus ihrem Code: eine Datei aus privat-de trägt das
   deutsche Sprachmodul als Mitschrift (`abWerkMitschrift.sprache`), seine Regeln nimmt die App an, seine Texte nicht
   (reserviert). Eine künstliche Testdatei ohne Mitschrift zeigt darum ISO — wie eine Datei ohne Regel. Proben, die eine
   deutsche Produktdatei meinen, geben ihr mit diesen zwei Helfern dieselbe Mitschrift. */
const fs = require('node:fs');
const path = require('node:path');

let _modul = null;
function deutschesModul() {
  if (!_modul) _modul = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'textsatz-de-modul.json'), 'utf8'));
  return _modul;
}
// Die Testdatei bekommt die Mitschrift, wie sie eine Datei aus privat-de trägt; andere Mitschriften bleiben.
function mitDeutscherMitschrift(obj) {
  obj.abWerkMitschrift = Object.assign({}, obj.abWerkMitschrift || {}, { sprache: deutschesModul() });
  return obj;
}
// Für Proben ohne Öffnen (setData direkt oder gar keine Datei): die Regeln der Mitschrift anmelden.
function deutscheRegelnAnmelden(L) {
  L._textsatzModuleAusDepotAnmelden({ textsatzModule: [], abWerkMitschrift: { sprache: deutschesModul() } });
  return L;
}
module.exports = { deutschesModul, mitDeutscherMitschrift, deutscheRegelnAnmelden };
