'use strict';
/* Die Unterangaben am Chip in der Lese-App (Schema 109: Beginn, Stand, Sicherheit an Diagnose und Allergie), wortgleich mit
   chipUnterangabenAnzeige im Kern: nur, was die Person gesetzt hat, in der Reihenfolge des Templates, mit den Beschriftungen aus dem
   Sprachmodul unter den Kennungen des Kerns (`health.<feld>/chip-<id>.label`, `…/chip-<id>/<wert>.label`).
   ROT-BEWEIS: ohne die Anzeige in feldWertText fällt die Angabe aus der Zeile. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');

const DIAGNOSE = { text: 'Diabetes mellitus Typ 2', code: { system: 'http://fhir.de/CodeSystem/bfarm/icd-10-gm', code: 'E11.9' }, startDate: '2019-04', status: 'active', certainty: 'confirmed' };

function feldDef(V, sektorId, feldId) {
  for (const se of V.SEKTOR_BY_ID[sektorId].sektionen || []) for (const f of se.felder || []) if (f.id === feldId) return f;
  return null;
}

test('[Lese·Chip-Angaben] Diagnose zeigt Beginn, Stand und Sicherheit hinter der Zeile', () => {
  const { V } = ladeLesen();
  const feld = feldDef(V, 'health', 'chronicConditionsDiagnoses');
  assert.ok(feld && Array.isArray(feld.chipAngaben) && feld.chipAngaben.length === 3, 'Die Bereichsdaten der Lese-App tragen chipAngaben');
  const zeile = V.feldWertText(feld, [DIAGNOSE], 'health');
  assert.match(zeile, /^Diabetes mellitus Typ 2 · Seit 2019-04 · aktuell · sicher$/);   // Sicherheit „sicher“/„vermutet“ (Variante C, Entscheid 18.11.2026)
});

test('[Lese·Chip-Angaben] nur gesetzte Angaben; eine Allergie trägt Stand und Sicherheit', () => {
  const { V } = ladeLesen();
  const allergie = feldDef(V, 'health', 'allergiesMedicationFoodOther');
  assert.equal(V.feldWertText(allergie, [{ text: 'Penicillin', certainty: 'suspected' }], 'health'), 'Penicillin · vermutet');
  assert.equal(V.feldWertText(allergie, [{ text: 'Penicillin' }], 'health'), 'Penicillin', 'ohne Angabe keine Unterzeile');
  assert.equal(V.feldWertText(allergie, [{ text: 'Penicillin', status: 'unbekannt' }], 'health'), 'Penicillin', 'ein Wert außerhalb der Optionen erscheint nicht');
});

test('[Lese·Chip-Angaben] die Beschriftungen kommen aus dem Sprachmodul', () => {
  const { V } = ladeLesen();
  const kennungen = ['health.chronicConditionsDiagnoses/chip-startDate.label', 'health.chronicConditionsDiagnoses/chip-status/active.label',
    'health.chronicConditionsDiagnoses/chip-certainty/confirmed.label', 'health.allergiesMedicationFoodOther/chip-certainty/suspected.label'];
  for (const k of kennungen) assert.ok(V._textsatzKennungBekannt(k), 'die Lese-App führt ' + k + ', ein Sprachmodul kann sie liefern');
});

test('[Lese·Chip-Angaben·Rot-Beweis] ohne die Anzeige fällt die Angabe aus der Zeile', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const neu = "      return zeile && unter ? zeile + ' · ' + unter : zeile;\n";
  assert.equal(quelle.split(neu).length - 1, 1, 'Vorbedingung: die Zeile steht genau einmal in feldWertText');
  const datei = path.join(os.tmpdir(), 'lese-chip-angaben-rot-' + process.pid + '.html');
  fs.writeFileSync(datei, quelle.replace(neu, '      return zeile;\n'));
  const alt = process.env.LESEN_HTML_PATH;
  try {
    process.env.LESEN_HTML_PATH = datei;
    delete require.cache[require.resolve('./load-lesen.js')];
    const { V } = require('./load-lesen.js').ladeLesen();
    assert.equal(V.feldWertText(feldDef(V, 'health', 'chronicConditionsDiagnoses'), [DIAGNOSE], 'health'), 'Diabetes mellitus Typ 2');
  } finally {
    if (alt === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = alt;
    delete require.cache[require.resolve('./load-lesen.js')];
    fs.unlinkSync(datei);
  }
});
