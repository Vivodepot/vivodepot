'use strict';
/* Die Zeile eines Medikaments in der Lese-App (vivodepot-lesen.html, chipAusgabeZeile; U2-ADR-524, Nachtrag 30.11.2026):
   die Dosis gehört zur Angabe und steht in jeder lesbaren Ausgabe, auch aus einem fremden IPS (Chip mit Code, ohne name);
   eine Angabe, die schon als Abschnitt im Chip-Text steht, steht nicht doppelt da. Enthält eine Dosis ein Komma, trennt das
   Semikolon die Einträge. Jede Angabe trägt ihre Beschriftung aus dem Sprachmodul (Kennung des Kerns, 04.12.2026).
   ROT-BEWEIS: die alte Form (Dosis nur mit name) lässt die Dosis aus dem fremden IPS fallen; ohne das Lesen der Beschriftung fehlt sie. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');

// Die Beschriftungen aus dem deutschen Sprachmodul, nicht abgeschrieben.
const DE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json'), 'utf8')).texte;
const L = (n) => DE['health.medicationOngoing/' + n + '.label'];
const IPS = { text: 'Ramipril', code: { system: 'http://www.whocc.no/atc', code: 'C09AA05' }, dosis: '5 mg', instruction: '1-0-0' };

test('[Lese·Dosis] die Dosis steht auch bei einem Eintrag aus einem fremden IPS', () => {
  const { V } = ladeLesen();
  assert.equal(V.chipAusgabeZeile(IPS, 'Ramipril'), 'Ramipril · ' + L('dose') + ' 5 mg · ' + L('instruction') + ' 1-0-0');
  assert.equal(V.chipAusgabeZeile({ text: 'x', name: 'Metformin', dosis: '1000 mg' }, 'x'), 'Metformin · ' + L('dose') + ' 1000 mg', 'eigener Plan: name und Dosis');
  assert.equal(V.chipAusgabeZeile(IPS, ''), '', 'ohne Klartext keine Zeile');
});

test('[Lese·Dosis] eine Angabe, die schon im Text steht, steht nicht doppelt', () => {
  const { V } = ladeLesen();
  assert.equal(V.chipAusgabeZeile({ text: 'Ramipril · 5 mg', code: IPS.code, dosis: '5 mg' }, 'Ramipril · 5 mg'), 'Ramipril · 5 mg');
});

test('[Lese·Dosis] ein Komma in der Dosis macht das Semikolon zum Trenner', () => {
  const { V } = ladeLesen();
  assert.equal(V.chipListenTrenner([{ dosis: '1,5 mg' }, { dosis: '5 mg' }]), '; ');
  assert.equal(V.chipListenTrenner([{ dosis: '5 mg' }]), ', ');
});

test('[Lese·Dosis·Rot-Beweis] die alte Form verliert die Dosis aus dem fremden IPS', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const neu = "  const werte = CHIP_MEDIKATION_ANGABEN.map((f) => [f, _chipFeldText(chip, f)]);\n";
  assert.equal(quelle.split(neu).length - 1, 1, 'Vorbedingung: die Zeile steht genau einmal in chipAusgabeZeile');
  const datei = path.join(require('node:os').tmpdir(), 'lese-dosis-rot-' + process.pid + '.html');
  fs.writeFileSync(datei, quelle.replace(neu, "  const werte = CHIP_MEDIKATION_ANGABEN.filter((f) => bez || f !== 'dosis').map((f) => [f, _chipFeldText(chip, f)]);\n"));
  const alt = process.env.LESEN_HTML_PATH;
  try {
    process.env.LESEN_HTML_PATH = datei;
    delete require.cache[require.resolve('./load-lesen.js')];
    const { V } = require('./load-lesen.js').ladeLesen();
    assert.equal(V.chipAusgabeZeile(IPS, 'Ramipril'), 'Ramipril · ' + L('instruction') + ' 1-0-0');
  } finally {
    if (alt === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = alt;
    delete require.cache[require.resolve('./load-lesen.js')];
    fs.unlinkSync(datei);
  }
});

test('[Lese·Angaben] jede Angabe trägt ihre Beschriftung aus dem Sprachmodul; ohne das Lesen fehlt sie (Rot-Beweis)', () => {
  const chip = { text: 'Beispielol', name: 'Beispielol', dosis: '1-0-1', instruction: 'nach dem Essen', reason: 'Beispielgrund', note: 'Beispielzusatz' };
  const erwartet = 'Beispielol · ' + L('dose') + ' 1-0-1 · ' + L('instruction') + ' nach dem Essen · ' + L('reason') + ' Beispielgrund · ' + L('note') + ' Beispielzusatz';
  const { V } = ladeLesen();
  assert.equal(V.chipAusgabeZeile(chip, 'Beispielol'), erwartet);
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const anker = "    const label = _medikationAngabeLabelLesen(f);\n";
  assert.equal(quelle.split(anker).length - 1, 1, 'Vorbedingung: die Lesestelle steht genau einmal');
  const datei = path.join(require('node:os').tmpdir(), 'lese-angaben-rot-' + process.pid + '.html');
  fs.writeFileSync(datei, quelle.replace(anker, "    const label = '';\n"));
  const alt = process.env.LESEN_HTML_PATH;
  try {
    process.env.LESEN_HTML_PATH = datei;
    delete require.cache[require.resolve('./load-lesen.js')];
    const { V: M } = require('./load-lesen.js').ladeLesen();
    assert.equal(M.chipAusgabeZeile(chip, 'Beispielol'), 'Beispielol · 1-0-1 · nach dem Essen · Beispielgrund · Beispielzusatz');
  } finally {
    if (alt === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = alt;
    delete require.cache[require.resolve('./load-lesen.js')];
    fs.unlinkSync(datei);
  }
});
