'use strict';
/* The module `output-structure`: what a screen reader is told about the parts of a PDF (PDF/UA-1). Names from fixed lists, no wording; the texts that
   stand for a picture are keys of the text modules and exist in every language the products ship. Rot-Beweis: the case named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020');
const { INHALT_MODUL_PFADE } = require('../../tools/lib/vier-produkte.js');
const { vorlageAufloesen } = require('../../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..', '..');
const read = (...p) => JSON.parse(fs.readFileSync(path.join(REPO, ...p), 'utf8'));
const SCHEMA = read('docs', 'inhalt-modul', 'inhalt-modul-schema.json');
const MODULE = INHALT_MODUL_PFADE.map((p) => JSON.parse(fs.readFileSync(p, 'utf8'))).find((m) => m.inhalt === 'output-structure');
/* The text modules by the way of the application: the public cut may lack a language, which then drops out here; anywhere else a missing file throws. */
const TEXTS = ['de', 'en', 'fr'].flatMap((language) => {
  try { return [[language, JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, path.join(REPO, 'tools', 'textsatz-' + language + '-modul.json')), 'utf8')).texte]]; }
  catch (e) { if (e.code === 'VORLAGE_NICHT_OEFFENTLICH') return []; throw e; }
});
const compile = (schema) => new (Ajv2020.default || Ajv2020)({ strictSchema: true, strictTypes: false, strictTuples: false, strictRequired: false, validateFormats: false }).compile(schema);
const changed = (f) => { const c = JSON.parse(JSON.stringify(MODULE)); f(c.eintraege); return c; };
const WRONG = {
  'a type the standard does not know': (e) => { e.blocks.paragraph = 'Absatz'; },
  'a table cell told as a paragraph': (e) => { e.blocks.cell = 'P'; },
  'a part left out': (e) => { delete e.blocks.image; },
  'a heading level left out': (e) => { e.headings.splice(1, 1); },
  'a wording instead of a key': (e) => { e.alternatives.code = 'Geprüft vom Amt'; },
  'a box without its text': (e) => { delete e.alternatives.boxes.cross; },
  'an unknown key': (e) => { e.hinweis = 'Text'; },
};

test('[Output structure·Schema] every product ships the module; other types, gaps and free text are rejected', () => {
  assert.ok(MODULE, 'the module is in the list of the products');
  const valid = compile(SCHEMA);
  assert.ok(valid(MODULE), JSON.stringify(valid.errors));
  for (const [name, f] of Object.entries(WRONG)) assert.equal(valid(changed(f)), false, name);
});

test('[Output structure·Schema·red proof] without its rule the frame alone lets all of it through', () => {
  const frame = JSON.parse(JSON.stringify(SCHEMA));
  frame.allOf = frame.allOf.filter((r) => r.if.properties.inhalt.const !== 'output-structure');
  const valid = compile(frame);
  for (const [name, f] of Object.entries(WRONG)) assert.ok(valid(changed(f)), name);
});

test('[Output structure·Texts] the text for each picture exists in every language; a marked and an empty box differ', () => {
  const { code, boxes } = MODULE.eintraege.alternatives;
  assert.ok(TEXTS.length >= 2, 'German and English are in every cut');
  for (const [language, texte] of TEXTS) {
    const text = (key) => texte['strings:' + key + '.text'];
    for (const key of [code, ...Object.values(boxes)]) assert.ok(typeof text(key) === 'string' && text(key).trim(), language + ': ' + key);
    assert.notEqual(text(boxes.empty), text(boxes.check), language);
    assert.notEqual(text(boxes.empty), text(boxes.cross), language);
  }
});
