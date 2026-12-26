'use strict';
/* Ein erzeugtes Inhalts-Modul als Text (23.12.2026): eine Zeile je Eintrag, damit ein Unterschied lesbar bleibt. Benutzt von den Werkzeugen, die
   Tabellen aus einer Quelle im Repo in tools/inhalt-module/ schreiben (Code-Listen, FIM-Bezüge, Standards-Seite). */
const fs = require('node:fs');
const path = require('node:path');

const j = (v) => JSON.stringify(v);
function zeilen(liste, ein) {
  if (!liste.length) return '[]';
  return '[\n' + liste.map((x) => ein + '  ' + j(x)).join(',\n') + '\n' + ein + ']';
}
function modulText({ inhalt, name, eintraege, quellen }) {
  const wert = Array.isArray(eintraege) ? zeilen(eintraege, '  ')
    : '{\n' + Object.keys(eintraege).map((k) => '    ' + j(k) + ': '
      + (Array.isArray(eintraege[k]) ? zeilen(eintraege[k], '    ') : j(eintraege[k]))).join(',\n') + '\n  }';
  return '{\n  "modulTyp": "inhalt",\n  "inhalt": ' + j(inhalt) + ',\n  "moduleVersion": 1,\n  "herkunft": "aus-kern-gezogen",\n  "name": ' + j(name)
    + (quellen && quellen.length ? ',\n  "quellen": ' + zeilen(quellen, '  ') : '')
    + ',\n  "eintraege": ' + wert + '\n}\n';
}
const modulPfad = (ordner, kennung) => path.join(ordner, kennung + '-inhalt-modul.json');
const modulStand = (pfad) => (fs.existsSync(pfad) ? fs.readFileSync(pfad, 'utf8') : null);

module.exports = { modulText, modulPfad, modulStand };
