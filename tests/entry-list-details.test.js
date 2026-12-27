'use strict';
/* entry-list-details.test.js — the details of an entry can be filled in at the entry list, not only at a chip (25.12.2026)
   ─────────────────────────────────────────────────────────────────
   The template declares details for a field (`chipAngaben`, e.g. the state of a medication and why it was stopped). A chip had a button for them; the
   row of an entry list only showed what an import had brought. Both now use the one dialog (`_wireChipDetails`).
   Shown here, without a browser (the dialog itself has a browser probe):
     • [Medikament·Angaben·a] each row has the button, with its text for "none yet" and "there are some"; the container names the place of the details;
     • [Medikament·Angaben·b] a state with its reason is saved at the entry and stands in the row and in the patient summary;
     • [Medikament·Angaben·c] a field without declared details has no button, and neither has a list without its area;
     • [Medikament·Angaben·d] the row after "save" is built with the same definitions as the row at opening;
     • [Medikament·Angaben·Rot-Beweis] without the line in `_entryInnerHTML` the button is missing. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN_PATH = path.join(__dirname, '..', 'vivodepot.html');
const NOW = '2026-12-25T12:00:00Z';
const PLACE = ['health', 'medicationOngoing'];
const EXTRA = { zusatzBindungen: ['_entryInnerHTML', 'entryListHTML'] };
const plain = (x) => JSON.parse(JSON.stringify(x));
const folders = [];
after(() => { for (const d of folders) fs.rmSync(d, { recursive: true, force: true }); });

const list = (V, chips, area = PLACE[0]) => V.feldInputHTML(V.feldDefFuer(...PLACE), chips, null, area);
/* Pure: the buttons of the saved rows, as their visible text. */
const buttons = (html) => [...html.matchAll(/<button[^>]*data-chip-angaben-knopf=""[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);

test('[Medikament·Angaben·a] each row has the button, and the list names the place of the details', () => {
  const { V } = ladeKern();
  const html = list(V, [{ text: 'Beispielol', name: 'Beispielol' }, { text: 'Absetzol', name: 'Absetzol', status: 'stopped' }]);
  assert.deepEqual(buttons(html), [V.STRINGS.chipAngabenNeu, V.STRINGS.chipAngaben]);
  assert.ok(html.includes('data-entry-list="0" data-chip-angaben-sektor="health" data-chip-angaben-feld="medicationOngoing">'), 'the wiring reads the place there');
  assert.deepEqual(buttons(list(V, [])), [], 'the empty new row is no entry yet');
});

test('[Medikament·Angaben·b] a state with its reason is saved, stands in the row and in the patient summary', async () => {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  const defs = k.V.chipAngabenDef(...PLACE);
  const entry = k.V.chipMitUnterangaben({ text: 'Absetzol', name: 'Absetzol', strength: '5 mg' }, defs, { status: 'stopped', statusReason: ' Beispielgrund ' });
  k.V.sektorFeldSetzen(...PLACE, [entry]);
  const saved = plain(k.V.getData().sektoren.health.medicationOngoing[0]);
  assert.equal(saved.status, 'stopped');
  assert.equal(saved.statusReason, 'Beispielgrund');
  assert.equal(saved.strength, '5 mg', 'the fields of the row stay');
  const shown = /<div class="med-weitere">([^<]*)<\/div>/.exec(list(k.V, [saved]));
  assert.ok(shown && shown[1].includes('Beispielgrund'), 'the row shows the reason');
  const statements = plain(k.V.fhirIpsBundle(NOW, { sensibel: true })).entry.map((e) => e.resource).filter((r) => r.resourceType === 'MedicationStatement');
  assert.equal(statements.length, 1);
  assert.equal(statements[0].status, 'stopped');
  assert.equal(statements[0].statusReason[0].text, 'Beispielgrund');
});

test('[Medikament·Angaben·c] without declared details, or without its area, there is no button', () => {
  const Z = ladeKern(EXTRA).V;
  const field = plain(Z.feldDefFuer(...PLACE));
  const chips = [{ text: 'Beispielol', name: 'Beispielol' }];
  assert.equal(buttons(Z.__zusatz.entryListHTML(field, chips, PLACE[0])).length, 1, 'positive control');
  const bare = Z.__zusatz.entryListHTML(field, chips, undefined);
  assert.deepEqual(buttons(bare), []);
  assert.ok(!bare.includes('data-chip-angaben-sektor'));
  assert.deepEqual(buttons(Z.__zusatz._entryInnerHTML(Z.ENTRY_KINDS.medication, chips[0], [])), []);
});

test('[Medikament·Angaben·d] the row after "save" and the row at opening are drawn in one way', () => {
  const kern = fs.readFileSync(KERN_PATH, 'utf8');
  const from = kern.indexOf('function _wireEntryList(');
  const body = kern.slice(from, kern.indexOf('\n}\n', from));
  assert.equal(body.split('_entryInnerHTML(').length - 1, 1, 'one place draws a row');
  assert.match(body, /_entryInnerHTML\(kind, chip, defs\)/);
  assert.match(body, /speichern\.onclick = \(\) => \{[\s\S]*redraw\(zeile, chip\);[\s\S]*melden\(\)/);
  assert.match(body, /_wireChipDetails\(zeile, defs, redraw, melden\)/);
});

test('[Medikament·Angaben·Rot-Beweis] without the line in _entryInnerHTML the button is missing', () => {
  const kern = fs.readFileSync(KERN_PATH, 'utf8');
  const without = kern.replace('  if (defs && defs.length) h += chipAngabenKnopfHTML(chip, defs);\n', '');
  assert.notEqual(without, kern, 'the line is found');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-list-details-'));
  folders.push(dir);
  const file = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(file, without);
  const { V } = ladeKern({ htmlPfad: file, backen: true });
  assert.deepEqual(buttons(list(V, [{ text: 'Beispielol', name: 'Beispielol' }])), []);
});
