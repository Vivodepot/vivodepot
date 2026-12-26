'use strict';
/* The PDF of the format route keeps the selection of the dialog (2026-12-25, class EXPORT-AUSWAHL-VERFAELLT-IM-MODAL). The selection is applied to the
   depot only while the file is built and is taken back before the person picks "PDF"; the PDF and its attached record are built after that.
   Two directions: what was not selected must not be in the PDF, and what was selected must be. All data is invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

async function selectedInPdf(load) {
  const k = ladeMitAusgabe(load), { V } = k;
  await V.depotAnlegen('format-pdf-selection-2026!');
  V.akteurSelbstErklaeren('Testerin'); V.betreteApp();
  for (const [f, w] of Object.entries({ givenName: 'Erika', familyName: 'Beispiel', street: 'Zurueckweg', city: 'Musterort' })) V.sektorFeldSetzen('identity', f, w);
  V.sensibelFeldSetzen('identity', 'city', true);
  const modals = [];
  V.ui.modal = (o) => { modals.push(o); return () => {}; };
  V.flowFormatExport('vcard-identitaet', undefined, { gewaehlt: new Set(['identity/givenName', 'identity/familyName', 'identity/city']) });
  for (let i = 0; i < 300 && !modals.length; i++) await new Promise((r) => setTimeout(r, 10));
  modals[0].zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1);
  const text = (await k.bytes(0)).toString('utf8');
  assert.ok(text.includes('BEGIN:VCARD') && text.includes('Erika'), 'the attachments are readable');
  const record = text.slice(text.indexOf('"felder"'));
  return { notSelected: text.includes('Zurueckweg'), selected: record.includes('Musterort') && !/Hinterlegt, nur mit Freigabe/.test(record) };
}
test('[Format·PDF·Selection] the PDF attaches only what was selected, and all of it', async () => {
  assert.deepEqual(await selectedInPdf(), { notSelected: false, selected: true });
});
test('[Format·PDF·Selection·Rot-Beweis] without the selection the attached record leaves out what was selected, or carries what was not', async (t) => {
  const kernel = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'), now = "mitVereinbarung('bereich-pdf:' + sektorId, (vb) => mitAuswahl(opt && opt._auswahl, () => {";
  assert.equal(kernel.split(now).length, 2, 'precondition: the place stands exactly once');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'format-pdf-selection-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'vivodepot.html'), kernel.replace(now, () => now.replace('opt && opt._auswahl', 'null')));
  assert.notDeepEqual(await selectedInPdf({ htmlPfad: path.join(dir, 'vivodepot.html'), backen: true }), { notSelected: false, selected: true });
});
