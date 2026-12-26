'use strict';
/* The roles of three imports (2026-12-24). The kernel finds the full depot, the file of an earlier app and the certificate of a template by the role that
   the format module names, never by the name of the format. Held here, one red proof per case:
   - with the modules of the factory the way of the earlier app stands at both places and reads as before;
   - a module with an invented name and an invented mark does the same without any change in the kernel;
   - no role or the same role twice: no way in, no guess;
   - the build stops when a module does the work of a role without naming it, or two name the same one.
   All names are invented. Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const FOREIGN = require('../tools/format-module/vivodepot-beta-format-modul.json').import.parse.mit.foreign;
const { kernelWithFormats } = require('./kernel-with-settings.js');

// A file with two profiles, invented.
const MULTI = JSON.stringify({ _typ: 'vivodepot-beta-export', manifest: { active: 0, profiles: [{ id: 0, name: 'Erika Muster' }, { id: 1, name: 'Karl Muster' }] },
  profile: { 0: { vorname: 'Erika', nachname: 'Muster' }, 1: { vorname: 'Karl', nachname: 'Muster' } } });
const ROLES = ['whole-depot', 'earlier-app', 'template-certificate', 'agreement-condition'];
const CONDITION = 'vivodepot-vereinbarung-bedingung';
const withRole = (modules, role) => modules.find((m) => m.import && m.import.role === role);
const rename = (role, name) => (modules) => { const m = withRole(modules, role); m.format = name; m.import.id = name; return m; };
const plain = (x) => JSON.parse(JSON.stringify(x));
/* What the role gives: the way in at both places with its words, the kind of the message, the rows of a file. */
async function ways(V, id, text) {
  await V.depotAnlegen('roles-probe-2026!');
  V.betreteApp();
  const settings = V.einstellungenHTML();
  const plan = V.importFormatFuerId(id) ? V.importPlan(id, text) : null;
  return {
    settings: settings.includes('id="einst-beta-uebernehmen"') && settings.includes(V.escapeHTML(V.STRINGS.importBetaLabel)),
    kind: V._importAnzeigeArtFuerFormat(id),
    rows: plan && !plan.ungueltig ? plain([plan.zeilen, plan.listen]) : null,
  };
}

test('[Roles·Delivered] each role is named by one import, and the kernel finds it', () => {
  const { V } = ladeKern();
  assert.deepEqual(ROLES.map((role) => (V.importFormatWithRole(role) || {}).id), ['json', 'vivodepot-beta', 'provider-credential', CONDITION]);
  assert.deepEqual(['json', 'vivodepot-beta', 'provider-credential', 'fhir-ips'].map(V._importAnzeigeArtFuerFormat), ['voll-depot-json', 'b16-migration', 'bereichs-format', 'bereichs-format']);
  assert.equal(V.importFormatWithRole('no-such-role'), undefined);
  assert.equal(V.importFormatWithRole(undefined), undefined, 'imports without a role are never found by it');
});

test('[Roles·Invented module] another name and another mark work the same without a change in the kernel', async () => {
  const before = await ways(ladeKern().V, 'vivodepot-beta', MULTI);
  assert.ok(before.settings && before.kind === 'b16-migration' && before.rows[0].length > 0, 'precondition: the way of the factory');
  const invented = kernelWithFormats((modules) => { rename('earlier-app', 'old-notebook')(modules).import.parse.mit.bundle = 'old-notebook'; });
  const after = await ways(invented, 'old-notebook', MULTI.replace(/vivodepot-beta/g, 'old-notebook'));
  assert.deepEqual(after, before);
  // Red proof: the mark comes from the module; a file with the mark of the other app is no bundle here.
  assert.equal(invented.parseVivodepotBeta(MULTI, 'old-notebook', FOREIGN), null);
  assert.ok(invented.parseVivodepotBeta(MULTI, 'vivodepot-beta', FOREIGN));
  const whole = kernelWithFormats(rename('whole-depot', 'my-depot'));
  assert.equal(whole._importAnzeigeArtFuerFormat('my-depot'), 'voll-depot-json');
  const names = (V, id) => V.vollimportNichtUebernommenNamen({ formatId: id }, { restUebersprungen: ['mappe'] }).length;
  const factory = names(ladeKern().V, 'json');
  assert.ok(factory > 0, 'precondition: the factory names what stayed behind');
  assert.deepEqual([names(whole, 'my-depot'), names(whole, 'json')], [factory, 0]);
  assert.equal(kernelWithFormats(rename('template-certificate', 'my-certificate')).importFormatWithRole('template-certificate').id, 'my-certificate');
});

/* The condition of an agreement that travels with an extract: the core writes the name of the module and reads it back. */
test('[Roles·Agreement] the condition carries the name of the module; under another name it works the same, without the module nothing goes out silently', () => {
  const agreement = { kennung: 'a-1', vereinbarung: { angebot: { bevorzugt: { kennung: 'SD-BASE', quelle: 'https://example.org/sd-base', pruefsumme: 'a'.repeat(64) }, ausweich: null }, status: 'angeboten' } };
  const roundTrip = (V) => { const d = V.vereinbarungBegleitdaten(agreement); return [d.art, d.agreementId, V.importFormatErkennen(JSON.stringify(d), null)]; };
  assert.deepEqual(roundTrip(ladeKern().V), [CONDITION, 'a-1', CONDITION]);
  assert.deepEqual(roundTrip(kernelWithFormats(rename('agreement-condition', 'my-condition'))), ['my-condition', 'a-1', 'my-condition']);
  // Red proof: a file with the name of the factory is no condition there.
  const text = JSON.stringify(ladeKern().V.vereinbarungBegleitdaten(agreement));
  assert.notEqual(kernelWithFormats(rename('agreement-condition', 'my-condition')).importFormatErkennen(text, null), 'my-condition');
  const V = kernelWithFormats((modules) => { delete withRole(modules, 'agreement-condition').import.role; });
  assert.throws(() => V.vereinbarungBegleitdaten(agreement), /agreement-format-missing/);
});

test('[Roles·Red] without the role or with the same role twice there is no way in and no guess', async () => {
  const cases = {
    'no role': (modules) => { delete withRole(modules, 'earlier-app').import.role; },
    'role not listed': (modules) => { const m = withRole(modules, 'earlier-app'); m.import.schluessel = m.import.schluessel.filter((k) => k !== 'role'); },
    'twice': (modules) => { const m = plain(withRole(modules, 'earlier-app')); m.format = 'old-notebook'; m.import.id = 'old-notebook'; modules.push(m); },
  };
  for (const [name, change] of Object.entries(cases)) {
    const V = kernelWithFormats(change);
    assert.equal(V.importFormatWithRole('earlier-app'), undefined, name);
    const w = await ways(V, 'vivodepot-beta', MULTI);
    assert.equal(w.settings, false, name + ': no button');
    assert.equal(w.kind, 'bereichs-format', name);
  }
  // Without the mark in the module the kernel has no reader for the file and drops the import.
  const V = kernelWithFormats((modules) => { delete withRole(modules, 'earlier-app').import.parse.mit; });
  assert.equal(V.importFormatFuerId('vivodepot-beta'), undefined);
});

/* The build of a product with the format modules of the recipe, one of them changed; true from `change`: the changed one comes in addition. */
function build(name, change) {
  const VP = require('../tools/lib/vier-produkte.js');
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'format-roles-'));
  try {
    const files = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).slice();
    const at = files.findIndex((p) => path.basename(p) === name + '-format-modul.json');
    assert.ok(at >= 0, 'precondition: the recipe has the module');
    const module = JSON.parse(fs.readFileSync(files[at], 'utf8'));
    const file = path.join(target, name + '-changed.json');
    const more = change(module);
    fs.writeFileSync(file, JSON.stringify(module));
    if (more) files.push(file); else files[at] = file;
    konfektionieren({ ziel: target, slug: 'probe', modulauswahl: [], mitTestflaeche: true, unsignierteModulDateien: files,
      vorDepotKonfigurationInhaltFn: (list) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(list) + ';\n' });
    return 'built';
  } finally { fs.rmSync(target, { recursive: true, force: true }); }
}
test('[Roles·Build] a product does not build when a role is missing or named twice', () => {
  assert.equal(build('vivodepot-beta', () => {}), 'built', 'precondition');
  for (const [name, role] of [['json', 'whole-depot'], ['vivodepot-beta', 'earlier-app'], ['provider-credential', 'template-certificate'], [CONDITION, 'agreement-condition']]) {
    assert.throws(() => build(name, (m) => { delete m.import.role; }), new RegExp('not built: ' + name + ' does not name ' + role), name + ' without role');
  }
  assert.throws(() => build('vivodepot-beta', (m) => { m.import.schluessel = m.import.schluessel.filter((k) => k !== 'role'); }), /does not name earlier-app/, 'a role that is not listed does not count');
  for (const none of [undefined, []]) assert.throws(() => build('vivodepot-beta', (m) => { m.import.parse.mit.foreign = none; }), /vivodepot-beta does not name the keys of other formats/);
  assert.throws(() => build('vivodepot-beta', (m) => { m.format = 'old-notebook'; m.import.id = 'old-notebook'; return true; }), /not built: earlier-app named by /, 'twice');
});

const COUPLING = { PROBEN: [
  { fuer: '[Roles·Red] without the role or with the same role twice there is no way in and no guess', diskriminante: ways },
  { fuer: '[Roles·Build] a product does not build when a role is missing or named twice', diskriminante: build },
] };
void COUPLING;
