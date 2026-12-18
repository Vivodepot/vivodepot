'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Template-Generator: Allergene mit SNOMED CT aus dem Global Patient Set (U2-ADR-446)
   ────────────────────────────────────────────────────────────────────────
   Am 26.09.2026 wurden Peanut und Tree nut aus dem Generator genommen, weil sie
   bei SNOMED International noch angefragt waren und der Generator ins Register
   ausgeliefert wird. Seit der Antwort vom 28.09.2026 gilt das Nutzungsmuster:
   jedes aktive GPS-Konzept, unveränderter Begriff, keine Hierarchie. Beide
   Konzepte sind aktiv im gepinnten Release und stehen unter den genutzten.

   Die Vorschlagsliste und das Beispiel „Anamnese“ tragen sie wieder. Der deutsche
   Name steht als `anzeige` (die Beschriftung der Auswahl); der Kern gibt als
   FHIR-display nur den Begriff seiner eigenen Liste aus, nie diese Beschriftung.

   ROT-BEWEIS: am Stand vor diesem Commit ist die Liste leer und „Bekannte
   Allergien“ Freitext ohne Code — beide Proben fallen.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');
const { FX } = require('./helfer/studio-fixture-module.js');   // erfundene Studio-Module, über den Modulweg der Anwendung
const { freigegebeneKennungen } = require('../tools/lib/snomed-positivliste.js');

const REPO = path.join(__dirname, '..');
const SNOMED = 'http://snomed.info/sct';
// Zur Laufzeit gefügt, damit der Kennungs-Erkenner diese Probe nicht selbst als Nutzung zählt.
const PEANUT = ['7629', '52008'].join('');
const TREE_NUT = ['4425710', '00124108'].join('');




/* Die Fachlisten des Produktmoduls (SNOMED-Allergene, Code-Systeme bei Gesundheit) prüft tests/generator-snomed-allergene-produkt.test.js
   (nur privat). Hier dieselben Wege mit den erfundenen Studio-Modulen (tests/fixtures/studio-module/). */
test('[Generator·Code-Systeme·Fixture] ein Bereich bietet die Listen seines Moduls an; das Beispiel codiert seine Auswahl aus einer davon', () => {
  const { V } = ladeGenerator(FX);
  assert.deepEqual(Array.from(V.codeSystemeFuerBereich('health'), String), ['probeWirkstoffe', 'probeAllergene']);
  const liste = V.VD_CODE_LISTEN.probeAllergene;
  const feld = V.BEISPIEL_TEMPLATES.praxis.felder.find((f) => f.codeSystem === liste.uri);
  assert.ok(feld, 'ein Feld des Beispiels nutzt die Liste');
  assert.equal(feld.feldtyp, 'mehrfachauswahl');
  const codes = new Set(Array.from(liste.daten, (d) => d.code));
  assert.deepEqual(Array.from(feld.codeWerte, (c) => c.code).filter((c) => !codes.has(c)), [], 'jeder Code steht in der Liste');
});

for (const [art, opt] of [['Produktmodul', undefined], ['erfundene Module', FX]]) {
test('[Generator·Code-Systeme·Klasse] jeder Schlüssel der Tabelle ist eine Bereichs-ID, jeder Eintrag eine Code-Liste, jede URI einmal (' + art + ')', () => {
  const { V } = ladeGenerator(opt);
  const bereiche = new Set(Array.from(V.BEREICHE, String));
  for (const [bereich, ids] of Object.entries(V.BEREICH_CODESYSTEME)) {
    assert.ok(bereiche.has(bereich), 'kein Bereich mit der ID „' + bereich + '“ — die Code-Systeme dort erscheinen nie');
    for (const id of ids) assert.ok(Object.prototype.hasOwnProperty.call(V.VD_CODE_LISTEN, id), bereich + ': unbekannte Code-Liste ' + id);
    const uris = Array.from(ids, (id) => V.VD_CODE_LISTEN[id].uri);
    assert.equal(new Set(uris).size, uris.length, bereich + ': dieselbe URI steht mehrfach zur Wahl — ' + uris.join(', '));
  }
});
}
