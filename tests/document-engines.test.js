'use strict';
/* Document engines (23.12.2026, module vorsorge-ablauf, motoren). Held here: the kernel carries one register instead of four fixed variables; what an
   engine reads and how its document opens comes from the module, so a new engine works by its description alone; an engine nobody describes reads
   nothing and is refused; the build stops at a gap. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { _modulAngabenPruefen } = require('../tools/lib/produkt-text-erzeugen.js');

const KERNEL = path.join(__dirname, '..', 'vivodepot.html');
const MODULE = path.join(__dirname, '..', 'tools', 'inhalt-module', 'vorsorge-ablauf-inhalt-modul.json');
const moduleOf = () => JSON.parse(fs.readFileSync(MODULE, 'utf8'));

test('[Document engines] the kernel names no single document engine as a variable', () => {
  const hits = fs.readFileSync(KERNEL, 'utf8').match(/\b(VOLLMACHT|BETREUUNG|PV|KI)_MODUL\b|VOLLMACHT_BMJ/g) || [];
  assert.deepEqual(hits, []);
});

test('[Document engines] every engine of the module stands in the register with the document it names', () => {
  const { V } = ladeKern();
  const described = moduleOf().eintraege.motoren;
  assert.deepEqual(Object.keys(V.DOCUMENT_ENGINES), Object.keys(described));
  for (const [name, def] of Object.entries(described)) {
    assert.equal(V.DOCUMENT_ENGINES[name].motor, name);
    assert.equal(V.DOCUMENT_ENGINES[name].id, def.modul);
  }
});

test('[Document engines] an engine nobody describes reads nothing, says nothing and is refused as a document', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('document-engines-2026!');
  const d = V.getData();
  d.sektoren.advanceCare = { provisionInstruments: [{ id: 'x1', instrument: undefined, authorizedPersons: [{ override: 'Anna Beispiel' }] }] };
  V.setData(d);
  for (const name of ['kapitaen', 'constructor', '', undefined]) {
    assert.deepEqual(V._engineData(name, 'x1'), {}, String(name));
    assert.equal(V._engineHasData(name, 'x1'), false, String(name));
    assert.deepEqual(V.documentEngine(name).abschnitte, [], String(name));
    assert.throws(() => V._dokumentModulAusBuendelErzeugen('frei', { motor: name, abschnitte: [] }), { code: 'dokument-modul-motor-unbekannt' });
  }
});

test('[Document engines] a power of attorney is read only by the id the caller names', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('document-engines-2026!');
  const d = V.getData();
  d.sektoren.advanceCare = { provisionInstruments: [
    { id: 'a', instrument: 'enduring-power-of-attorney', mayGrantASubPowerOfAttorney: 'ja' },
    { id: 'b', instrument: 'custodianship-declaration', proposedPerson: { override: 'Anna Beispiel' }, notes: 'nicht im Dokument' }] };
  V.setData(d);
  assert.equal(V._engineData('vm', 'a').id, 'a');
  assert.deepEqual(V._engineData('vm', undefined), {});
  assert.deepEqual(V._engineData('vm', 'b'), {}, 'eine andere Art unter dieser id wird nicht gelesen');
  assert.deepEqual(V._engineData('bv').proposedPerson, [{ override: 'Anna Beispiel' }]);
  assert.equal('notes' in V._engineData('bv'), false, 'nur die Felder, die das Modul nennt');
});

test('[Document engines] an answer behind a gate is not read; only an explicit false in the module switches that off', () => {
  const text = testProduktText(fs.readFileSync(KERNEL, 'utf8'), { slug: 'privat-de' });
  const slot = /\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = (.*);\n/.exec(text);
  assert.ok(slot, 'der Produktbau setzt den Steckplatz');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engines-'));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const read = (change) => {
    const modules = JSON.parse(slot[1]);
    change(modules.find((m) => m.inhalt === 'vorsorge-ablauf').eintraege.motoren.pv);
    const p = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(p, text.replace(slot[0], () => slot[0].replace(slot[1], () => JSON.stringify(modules))));
    const { V } = ladeKern({ htmlPfad: p });
    V.setData({ sektoren: { advanceCare: { resuscitationInDescribedSituations: 'ja', resuscitationInAllCases: 'nein' } } });
    return V._engineData('pv');
  };
  for (const change of [() => {}, (d) => { delete d.hidesSteps; }, (d) => { d.hidesSteps = null; }]) {
    const d = read(change);
    assert.equal(d.resuscitationInDescribedSituations, 'ja');
    assert.equal('resuscitationInAllCases' in d, false);
  }
  assert.equal(read((d) => { d.hidesSteps = false; }).resuscitationInAllCases, 'nein', 'Positivkontrolle: nur false schaltet ab');
});

test('[Document engines] the build stops when an engine, the persons of a will or the particulars of a person are not described', () => {
  const check = (change) => {
    const m = moduleOf(); if (change) change(m.eintraege);
    return () => _modulAngabenPruefen('const _ENGINE_OPENINGS = 1;', [m], 'probe');
  };
  assert.doesNotThrow(check());
  assert.throws(check((e) => { delete e.motoren.vm.source; }), /vorsorge-ablauf.*motoren\.vm.*nicht gebaut/);
  assert.throws(check((e) => { e.motoren.bv.opening = 'erfunden'; }), /motoren\.bv/);
  assert.throws(check((e) => { delete e.motoren.pv.hidesSteps; }), /motoren\.pv\.hidesSteps/);
  assert.throws(check((e) => { delete e.motoren.pv.decisionsSection; }), /motoren\.pv\.decisionsSection/);
  assert.throws(check((e) => { delete e.motoren.ki.button; }), /motoren\.ki\.button/);
  assert.throws(check((e) => { e.motoren.vm.button.place = 'section'; }), /motoren\.vm\.button/);
  assert.throws(check((e) => { delete e.assistenten; }), /assistenten/);
  assert.throws(check((e) => { e.assistenten.pvwiz.typ = 'living-wil'; }), /assistenten\.pvwiz\.typ/);
  const documents = JSON.parse(fs.readFileSync(path.join(path.dirname(MODULE), 'vorsorge-dokumente-inhalt-modul.json'), 'utf8'));
  const withDocuments = (change) => { const m = moduleOf(); change(m.eintraege.motoren); return () => _modulAngabenPruefen('const _ENGINE_OPENINGS = 1;', [m, documents], 'probe'); };
  assert.doesNotThrow(withDocuments(() => {}));
  for (const name of ['pv', 'ki', 'bv', 'vm']) assert.throws(withDocuments((m) => { m[name].typ += 'x'; }), new RegExp('motoren\\.' + name + '\\.typ'), name);
  assert.throws(check((e) => { e.motoren = {}; }), /motoren/);
  const asked = () => { const m = moduleOf(); delete m.eintraege.motoren.ki.condition; return [m, { modulTyp: 'situation', situationen: { reise: { bloecke: [{ id: 'b', bedingung: 'ki-hat-daten' }] } } }]; };
  assert.throws(() => _modulAngabenPruefen('const _ENGINE_OPENINGS = 1;', asked(), 'probe'), /condition ki-hat-daten \(reise\)/, 'a situation asks for a document no engine answers for');
  assert.throws(check((e) => { delete e.erbfolge.persons; }), /erbfolge\.persons/);
  assert.throws(check((e) => { e.documentPerson.full = []; }), /documentPerson/);
});
