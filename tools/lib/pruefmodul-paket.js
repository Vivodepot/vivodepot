'use strict';
/* Die Fassung eines FHIR-Pakets steht an genau einer Stelle: im Prüfmodul tools/ig-regelauszug.json (Neuschnitt FHIR-Prüfer,
   02.12.2026, Schritt 0). Werkzeuge, die gegen dieselbe IG urteilen (externe Validatoren, Vorsorge-Prüfung), lesen sie hier,
   statt eine eigene Fassung zu pinnen. `pruefmodulPaket('hl7.fhir.uv.ips')` → 'hl7.fhir.uv.ips#<fassung>'; ein Paket, das das
   Modul nicht als Dokument führt, wirft. Probe: tests/pruefmodul-eine-fassung.test.js. */
const fs = require('node:fs');
const path = require('node:path');

const MODUL_PFAD = path.join(__dirname, '..', 'ig-regelauszug.json');

function pruefmodulPaket(ig, modulText) {
  const modul = JSON.parse(modulText === undefined ? fs.readFileSync(MODUL_PFAD, 'utf8') : modulText);
  const dok = (modul.dokumente || []).find((d) => d && d.ig === ig);
  if (!dok || typeof dok.paket !== 'string') throw new Error('Prüfmodul führt kein Dokument der IG ' + ig + ' (' + MODUL_PFAD + ')');
  return dok.paket;
}

module.exports = { pruefmodulPaket, MODUL_PFAD };
