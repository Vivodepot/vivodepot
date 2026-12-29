'use strict';
/* Template-Generator: Allergene mit SNOMED CT aus dem Global Patient Set (U2-ADR-446), Produktmodul.
   Prüft den Wortlaut der Studio-Produktmodule (zurückgehalten, ZURUECK_INHALTE) und läuft darum nur privat
   (tests/helfer/nur-privat.js, Grund VORLAGEN). Das erfundene Gegenstück steht in der öffentlichen Probe daneben und liest
   tests/fixtures/studio-module/ über den Modulweg der Anwendung. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');
const { produkt } = require('./helfer/studio-produkt-module.js');   // Produktmodule über den Weg der Anwendung (vorlageAufloesen)
const { freigegebeneKennungen } = require('../tools/lib/snomed-positivliste.js');

const REPO = path.join(__dirname, '..');
const SNOMED = 'http://snomed.info/sct';
// Zur Laufzeit gefügt, damit der Kennungs-Erkenner diese Probe nicht selbst als Nutzung zählt.
const PEANUT = ['7629', '52008'].join('');
const TREE_NUT = ['4425710', '00124108'].join('');
/* Jedes Konzept des Moduls trägt den unveränderten Begriff der Freigabeliste (U2-ADR-446, THIRD_PARTY_LICENSES). */
const FREIGEGEBEN = require('../tools/snomed-freigabe.json').freigegeben;
function ohneBegriff(listen) {
  return Object.values(listen).filter((l) => l.uri === SNOMED).flatMap((l) => Array.from(l.daten))
    .filter((d) => !FREIGEGEBEN[d.code] || d.quellBegriff !== FREIGEGEBEN[d.code].begriff).map((d) => String(d.code));
}

test('[Generator·SNOMED-Allergene] die Vorschlagsliste trägt Peanut und Tree nut, beide aktiv im gepinnten GPS-Release', () => {
  const { V } = ladeGenerator(produkt());
  const liste = V.VD_CODE_LISTEN.snomedAllergen;
  assert.equal(liste.uri, SNOMED);
  const codes = Array.from(liste.daten, (d) => String(d.code)).sort();
  assert.deepEqual(codes, [TREE_NUT, PEANUT].sort());
  const frei = freigegebeneKennungen(REPO);
  for (const c of codes) assert.ok(frei.has(c), c + ' steht nicht unter den genutzten Kennungen (tools/snomed-freigabe.json)');
  for (const d of liste.daten) assert.ok(d.anzeige && !/peanut|tree nut/i.test(d.anzeige), 'die Beschriftung ist der deutsche Name, nicht der SNOMED-Begriff: ' + d.anzeige);
  assert.deepEqual(ohneBegriff(V.VD_CODE_LISTEN), [], 'Konzepte ohne den unveränderten SNOMED-Begriff (quellBegriff)');
  // ROT-BEWEIS: ein fehlender und ein geänderter Begriff fallen auf.
  const mit = (quellBegriff) => ({ x: { uri: SNOMED, daten: [{ code: PEANUT, quellBegriff }] } });
  assert.deepEqual([ohneBegriff(mit(undefined)), ohneBegriff(mit('Peanuts')), ohneBegriff(mit('Peanut'))], [[PEANUT], [PEANUT], []]);
});

test('[Generator·SNOMED-Allergene] das Beispiel „Praxis“ (früher „Anamnese“) codiert „Bekannte Allergien“ mit denselben zwei Konzepten', () => {
  const { V } = ladeGenerator(produkt());
  const feld = V.BEISPIEL_TEMPLATES.praxis.felder.find((f) => f.feldname === 'Bekannte Allergien');
  assert.ok(feld, 'Feld „Bekannte Allergien“ fehlt im Beispiel');
  assert.equal(feld.feldtyp, 'mehrfachauswahl');
  assert.equal(feld.codeSystem, SNOMED);
  assert.deepEqual(Array.from(feld.codeWerte, (c) => String(c.code)).sort(), [TREE_NUT, PEANUT].sort());
});

/* ── Befund GENERATOR-CODESYSTEM-SCHLUESSEL (29.09.2026): die Tabelle „welche Code-Systeme bei welchem Bereich“
   war mit gesundheit/verwaltung/bildung geschlüsselt, die Bereichs-IDs heißen health/administration/education.
   Im Editor bot darum kein Bereich ein Code-System an — auch die Allergen-Vorschläge oben wären nie erschienen.
   ROT-BEWEIS: am Stand vor diesem Commit liefert codeSystemeFuerBereich('health') eine leere Liste. */
test('[Generator·Code-Systeme] der Bereich Gesundheit bietet LOINC, ICD-10-GM, ATC und die SNOMED-Allergene an', () => {
  const { V } = ladeGenerator(produkt());
  const sys = Array.from(V.codeSystemeFuerBereich('health'), String);
  for (const id of ['loinc', 'icd10', 'atc', 'snomedAllergen']) assert.ok(sys.includes(id), id + ' fehlt bei health: ' + sys.join(', '));
});
