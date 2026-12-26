'use strict';
/* Der Kern mit eingesetztem Grundstil, für Proben und Werkzeuge, die den Text der Stilelemente lesen. Derselbe Weg wie im Produktbau
   (_grundstilAufText); ein Text mit gefüllten Stilelementen (Erzeugnis, Kern vor dem 23.12.2026) bleibt unverändert. */
const fs = require('node:fs');
const { ZIEL } = require('../grundstil-modul.js');
const { _grundstilAufText } = require('./produkt-text-erzeugen.js');

function mitGrundstil(html) {
  return _grundstilAufText(html, [JSON.parse(fs.readFileSync(ZIEL, 'utf8'))], 'vivodepot.html');
}
module.exports = { mitGrundstil };
