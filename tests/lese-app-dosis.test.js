'use strict';
/* Die Zeile eines Medikaments in der Lese-App (vivodepot-lesen.html, chipAusgabeZeile; U2-ADR-524, Nachtrag 30.11.2026):
   die Dosis gehört zur Angabe und steht in jeder lesbaren Ausgabe, auch aus einem fremden IPS (Chip mit Code, ohne name);
   eine Angabe, die schon als Abschnitt im Chip-Text steht, steht nicht doppelt da. Enthält eine Dosis ein Komma, trennt das
   Semikolon die Einträge. ROT-BEWEIS: die alte Form (Dosis nur mit name) lässt die Dosis aus dem fremden IPS fallen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');

const IPS = { text: 'Ramipril', code: { system: 'http://www.whocc.no/atc', code: 'C09AA05' }, dosis: '5 mg', instruction: '1-0-0' };

test('[Lese·Dosis] die Dosis steht auch bei einem Eintrag aus einem fremden IPS', () => {
  const { V } = ladeLesen();
  assert.equal(V.chipAusgabeZeile(IPS, 'Ramipril'), 'Ramipril · 5 mg · 1-0-0');
  assert.equal(V.chipAusgabeZeile({ text: 'x', name: 'Metformin', dosis: '1000 mg' }, 'x'), 'Metformin · 1000 mg', 'eigener Plan: name und Dosis');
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
  const neu = "  const dosis = _chipFeldText(chip, 'dosis');\n";
  assert.equal(quelle.split(neu).length - 1, 1, 'Vorbedingung: die Zeile steht genau einmal in chipAusgabeZeile');
  const datei = path.join(require('node:os').tmpdir(), 'lese-dosis-rot-' + process.pid + '.html');
  fs.writeFileSync(datei, quelle.replace(neu, "  const dosis = bez ? _chipFeldText(chip, 'dosis') : '';\n"));
  const alt = process.env.LESEN_HTML_PATH;
  try {
    process.env.LESEN_HTML_PATH = datei;
    delete require.cache[require.resolve('./load-lesen.js')];
    const { V } = require('./load-lesen.js').ladeLesen();
    assert.equal(V.chipAusgabeZeile(IPS, 'Ramipril'), 'Ramipril · 1-0-0');
  } finally {
    if (alt === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = alt;
    delete require.cache[require.resolve('./load-lesen.js')];
    fs.unlinkSync(datei);
  }
});
