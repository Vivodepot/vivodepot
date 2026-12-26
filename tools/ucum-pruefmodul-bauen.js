#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   ucum-pruefmodul-bauen.js — Prüfmodul der Art einheiten@1 aus der UCUM-Tabelle (13.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Die Tabelle ucum-essence.xml (UCUM 2.3, Regenstrief Institute) liegt byte-gleich unter tools/ucum/, daneben der Text der
   Lizenz (tools/ucum/LICENSE.md, Fassung 1.2). Die Lizenz verbietet jede Änderung an Inhalt, Feldnamen und Kommentaren
   (Abschnitt 3a): Das Modul trägt die Datei darum unverändert als Text (`tabelle`), dazu Fassung, sha256 und den Hinweis nach
   dem Anhang der Lizenz (Abschnitt 3b). Wie die Tabelle ihre Elemente nennt, steht
   daneben (`tableForm`). Der Kern liest daraus Vorsilben und Einheiten (einheitPruefen); er trägt selbst keine Einheit. Das Rezept schaltet das Modul ein (tools/lib/vier-produkte.js), der Produktbau setzt es in
   AB_WERK_PRUEFMODUL_QUELLEN.

   Eine neue Fassung der Tabelle: Datei ersetzen, QUELLE und SHA256 unten nachziehen, bauen. Der Kern bleibt unverändert.

   Aufruf: node tools/ucum-pruefmodul-bauen.js              → prüft, ob tools/ucum-einheiten-pruefmodul.json dem Bau entspricht
           node tools/ucum-pruefmodul-bauen.js --schreiben  → schreibt das Modul
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const REPO = path.join(__dirname, '..');
const TABELLE = path.join(REPO, 'tools', 'ucum', 'ucum-essence.xml');
const MODUL = path.join(REPO, 'tools', 'ucum-einheiten-pruefmodul.json');
const SHA256 = '950c302aa4c2f5cc9409da6f94130874093b934f67af8bcd2a05f1e8c76d0784';
const QUELLE = Object.freeze({
  name: 'Unified Code for Units of Measure (UCUM), ucum-essence.xml',
  fassung: '2.3',
  revisionsdatum: '2026-12-08',
  adresse: 'https://github.com/ucum-org/ucum/blob/v2.3/ucum-essence.xml',
  commit: 'c6c598249f65',
});
const LIZENZ = Object.freeze({
  name: 'UCUM Copyright Notice and License',
  fassung: '1.2',
  adresse: 'https://unitsofmeasure.org/license',
  sprache: 'en',
  hinweis: 'Copyright © Regenstrief Institute, Inc. All rights reserved. Licensed under the UCUM License (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://unitsofmeasure.org/license. Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an “AS IS” BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.',
});

/* How ucum-essence.xml names its elements and attributes. checks/unit-check.js reads the table by these names and has none of its own.
   The table itself stays unchanged. */
const TABLE_FORM = Object.freeze({
  elements: { prefix: 'prefix', base: 'base-unit', unit: 'unit', size: 'value' },
  attributes: { code: 'Code', dimension: 'dim', metric: 'isMetric', special: 'isSpecial', arbitrary: 'isArbitrary', amount: 'value', amountUnit: 'Unit' },
  dimensions: 'LTMACQF',
  yes: 'yes',
});

function sha256(text) { return crypto.createHash('sha256').update(text).digest('hex'); }

function bauen(tabellePfad = TABELLE) {
  const tabelle = fs.readFileSync(tabellePfad, 'utf8');
  const ist = sha256(Buffer.from(tabelle, 'utf8'));
  if (ist !== SHA256) throw new Error('ucum-pruefmodul: ' + path.relative(REPO, tabellePfad) + ' hat sha256 ' + ist + ', erwartet ' + SHA256);
  return { modulTyp: 'pruefmodul', kennung: 'ucum-einheiten', art: 'einheiten@1', system: 'http://unitsofmeasure.org',
    fassung: 1, erzeugtVon: 'tools/ucum-pruefmodul-bauen.js', quelle: { ...QUELLE, sha256: SHA256 }, lizenz: { ...LIZENZ }, tableForm: JSON.parse(JSON.stringify(TABLE_FORM)), tabelle };
}

if (require.main === module) {
  const text = JSON.stringify(bauen(), null, 1) + '\n';
  if (process.argv.includes('--schreiben')) { fs.writeFileSync(MODUL, text); console.log('ucum-pruefmodul: geschrieben, ' + Buffer.byteLength(text) + ' B'); }
  else {
    let ist = null; try { ist = fs.readFileSync(MODUL, 'utf8'); } catch (_) { /* fehlt */ }
    if (ist !== text) { console.error('ucum-pruefmodul: ' + path.relative(REPO, MODUL) + ' entspricht nicht dem Bau'); process.exit(1); }
    console.log('ucum-pruefmodul: = Bau');
  }
}

module.exports = { bauen, SHA256, QUELLE, LIZENZ, TABLE_FORM, TABELLE, MODUL };
