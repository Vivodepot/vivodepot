'use strict';
/* The schema of a sheet description (docs/inhalt-modul, $defs/sheet): names from fixed lists and switches, nothing else.
   What a description may leave out and what the core does about it: tests/pdf-flow-sheet.test.js.
   Rot-Beweis: the cases named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020');
const { INHALT_MODUL_PFADE } = require('../../tools/lib/vier-produkte.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'inhalt-modul', 'inhalt-modul-schema.json'), 'utf8'));
const compile = (schema) => new (Ajv2020.default || Ajv2020)({ strictSchema: true, strictTypes: false, strictTuples: false, strictRequired: false, validateFormats: false }).compile(schema);
const TOOLS = path.join(__dirname, '..', '..', 'tools');
const READER = JSON.parse(fs.readFileSync(path.join(TOOLS, 'lib', 'lese-rezept-oeffentlich.json'), 'utf8')).module.filter((p) => p.startsWith('inhalt-module/sheet-')).map((p) => path.join(TOOLS, p));
const STUDIO = [path.join(TOOLS, 'inhalt-module', 'sheet-studio-inhalt-modul.json')];   // read into the register of the studio (tools/lib/studio-register.js)
const SHEETS = INHALT_MODUL_PFADE.concat(READER, STUDIO).map((p) => JSON.parse(fs.readFileSync(p, 'utf8'))).filter((m) => m.inhalt.startsWith('sheet-'));
const changed = (m, f) => { const c = JSON.parse(JSON.stringify(m)); f(c.eintraege.blocks, c.eintraege); return c; };
const block = (blocks, kind) => blocks.find((b) => b.block === kind) || blocks.map((b) => b.blocks && block(b.blocks, kind)).find(Boolean);
const has = (m, kind) => !kind || Boolean(block(m.eintraege.blocks, kind));
// The kind of block a case needs stands beside it; not every sheet has every kind.
const NEEDS = { 'free text as title': 'header', 'free text in the band of the card': 'band', 'the corner of the card without the QR': 'corner', 'free text in the closing sentence': 'note', 'free text in the footer': 'footer', 'free text as part': 'each', 'a switch as text': 'each', 'an unknown key in a block': 'code',
  'an unknown type size': 'each', 'free text in a paragraph': 'paragraph', 'a size in a paragraph': 'paragraph', 'free text in stacked entries': 'entries', 'free text in codes': 'codes' };
const WRONG = {
  'free text as title': (b) => { block(b, 'header').title = 'Geprüft vom Amt'; },
  'free text in the band of the card': (b) => { block(b, 'band').heading = 'Geprüft vom Amt'; },
  'the corner of the card without the QR': (b) => { delete block(b, 'corner').image; },
  'free text in the closing sentence': (b) => { block(b, 'note').text = 'Alles vollständig'; },
  'free text in the footer': (b) => { block(b, 'footer').parts.push('Geprüft vom Amt'); },
  'free text as part': (b) => { block(b, 'each').part = 'Geprüft vom Amt'; },
  'a switch as text': (b) => { block(b, 'each').openRows = 'ja'; },
  'an unknown key in a block': (b) => { block(b, 'code').wortlaut = 'Text'; },
  'an unknown key beside the blocks': (b, e) => { e.hinweis = 'Text'; },
  'an unknown block': (b) => { b.push({ block: 'text', part: 'titel' }); },
  'an unknown type size': (b) => { block(b, 'each').stage = 'winzig'; },
  'a measure': (b) => { b[0].spaceAfter = 12; },
  'free text in a paragraph': (b) => { block(b, 'paragraph').part = 'Geprüft vom Amt'; },
  'a size in a paragraph': (b) => { block(b, 'paragraph').stage = 12; },
  'free text in stacked entries': (b) => { block(b, 'entries').stacked = 'Geprüft vom Amt'; },
  'free text in codes': (b) => { block(b, 'codes').part = 'Geprüft vom Amt'; },
  'nothing but the frame': (b, e) => { delete e.blocks; },
};

test('[Flow sheet·Schema] the shipped descriptions are valid; free text, unknown keys, blocks and measures are rejected', () => {
  const valid = compile(SCHEMA);
  assert.deepEqual(SHEETS.map((m) => m.inhalt).sort(), ['sheet-answer', 'sheet-depot', 'sheet-document', 'sheet-emergency', 'sheet-reader', 'sheet-situation', 'sheet-studio', 'sheet-withdrawal']);
  for (const [name, kind] of Object.entries(NEEDS)) assert.ok(WRONG[name] && SHEETS.some((m) => has(m, kind)), 'control: ' + name);
  for (const m of SHEETS) {
    assert.ok(valid(m), m.inhalt + ': ' + JSON.stringify(valid.errors));
    for (const [name, f] of Object.entries(WRONG)) if (has(m, NEEDS[name])) assert.equal(valid(changed(m, f)), false, m.inhalt + ': ' + name);
  }
});

test('[Flow sheet·Schema·red proof] without the rule for sheets the frame alone lets free text through', () => {
  const frame = JSON.parse(JSON.stringify(SCHEMA));
  delete frame.allOf;
  const valid = compile(frame);
  for (const m of SHEETS) assert.ok(valid(changed(m, WRONG[has(m, 'header') ? 'free text as title' : 'free text in the band of the card'])));
});

/* The sheet of the card (module `card`, `sheet`; $defs/cardSheet): names only, no type below the floor, the whole footer. */
test('[Card sheet·Schema] the shipped card fits; a wording, a smaller type, a missing part or footer does not', () => {
  const CARD = INHALT_MODUL_PFADE.map((p) => JSON.parse(fs.readFileSync(p, 'utf8'))).find((m) => m.inhalt === 'card');
  const fits = compile(SCHEMA), other = (f) => { const c = JSON.parse(JSON.stringify(CARD)); f(c.eintraege.sheet); return c; };
  assert.ok(fits(CARD), JSON.stringify(fits.errors));
  const wrong = [(s) => { s.parts.titel.text = 'Geprüft vom Amt'; }, (s) => { s.parts.kurz.roles = ['Geprüft vom Amt']; }, (s) => { s.parts.kurz.form = 'image'; }, (s) => { delete s.parts.angaben; }, (s) => { s.wortlaut = 'Text'; },
    (s) => { s.minPt.footer = 5; }, (s) => { delete s.minPt.small; }, (s) => { s.footer.pop(); }, (s) => { s.footer.reverse(); }, (s) => { s.page = 'Seite 1'; }];
  for (const f of wrong) assert.ok(!fits(other(f)), String(f));
  const open = JSON.parse(JSON.stringify(SCHEMA)); open.allOf = open.allOf.filter((r) => r.if.properties.inhalt.const !== 'card');
  assert.ok(compile(open)(other(wrong[0])), 'red proof: without the rule it goes through');
});
