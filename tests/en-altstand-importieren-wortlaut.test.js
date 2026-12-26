'use strict';
/* Befund B04 (13.12.2026), geprüft, bleibt: Mit „Importieren statt Einlesen“ wurde der deutsche Text an den englischen
   angeglichen; der englische Wortlaut war schon richtig und steht darum wie in der Mitschrift v918. Diese Probe schreibt ihn
   je Kennung fest (eine Zeile je Kennung, Kennung und Wortlaut in derselben Zeile) (Grund-Textsatz; den Pro-Textsatz misst die Pro-Probe). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lies = (p) => (fs.existsSync(path.join(__dirname, '..', p)) ? JSON.parse(fs.readFileSync(path.join(__dirname, '..', p), 'utf8')).texte : null);

const WORTLAUT = [
  ["strings:einlesenHinweis.text", "What data would you like to import from a file?"],
  ["strings:einlesenKnopf.text", "Import data"],
  ["strings:einlesenTitel.text", "Import data"],
  ["strings:importBetaWeitereProfile.text", "Additional profiles were found in the old app — please export each profile from the old app individually and import them one after another:"],
  ["strings:importBildungLabel.text", "Import education details"],
  ["strings:importCamtLabel.text", "Import a bank statement (bank file)"],
  ["strings:importEdciExternLabel.text", "Import an education credential from an institution (European)"],
  ["strings:importElsterLabel.text", "Import tax data (tax assessment)"],
  ["strings:importFertig.text", "Data imported."],
  ["strings:importFhirLabLabel.text", "Import a lab result or discharge letter (from the lab/hospital)"],
  ["strings:importFhirLabel.text", "Import health data"],
  ["strings:importFinanzenLabel.text", "Import financial details"],
  ["strings:importMehrteiligerChip.text", "“{feld}” contains several pieces of information in one entry: {wert}. They weren't split automatically — after importing, you can split the entry into separate ones by hand."],
  ["strings:importNichts.text", "This file doesn't contain any data that can be imported."],
  ["strings:importOb3ExternLabel.text", "Import an Open Badge (education or skills credential)"],
  ["strings:importProviderLabel.text", "Import a verified document from an institution"],
  ["strings:importSichtbarkeitTitel.text", "Some information won't appear after importing"],
  ["strings:importSozialversicherungLabel.text", "Import social insurance details"],
  ["strings:importUebernehmen.text", "Import"],
  ["strings:importVcardMenschenLabel.text", "Import contact cards into My People"],
  ["strings:importXmeldLabel.text", "Import registration data (residents' registration office)"],
  ["strings:urheberEingelesen.text", "imported"],
  ["strings:zusAufgenommenAnsage.text", "{feld} added."],
  ["strings:zusAufnehmen.text", "Add"],
  ["strings:zusBehalten.text", "Save"],
  ["strings:zusBehaltenOk.text", "“{name}” has been saved."],
  ["strings:zusEntfernen.text", "Remove"],
  ["strings:zusNochNichts.text", "Nothing added yet."],
  ["strings:zusSchonDrin.text", "Added"],
];

test('[B04·importieren] der englische Wortlaut der angeglichenen Kennungen steht fest', () => {
  const en = lies('tools/textsatz-en-modul.json');
  for (const [k, w] of WORTLAUT) assert.equal(en[k], w, k);
});

test('[B04·importieren·Rot-Beweis] ein geänderter englischer Text fällt auf', () => {
  const en = { ...lies('tools/textsatz-en-modul.json'), [WORTLAUT[0][0]]: 'Read in data' };
  assert.throws(() => { for (const [k, w] of WORTLAUT) assert.equal(en[k], w, k); });
});
