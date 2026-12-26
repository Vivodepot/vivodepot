'use strict';
/* The release of an output (U2-ADR-468, addendum 2026-12-23). Every format from the factory says whether its output needs a release; without a readable
   statement nothing goes out. Held here, one red proof per case:
   - only 'none' and a real calendar date with a reason open the output; everything else keeps it shut, also when the module is missing;
   - the statement counts from the modules of the factory only, never from the depot or a loaded module;
   - the release does not replace the other conditions, and they do not replace it;
   - the build stops on a missing or unreadable statement and on two modules with the same name.
   All terms are invented.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { kernelWithFormats, kernelWithSettings } = require('./kernel-with-settings.js');
const { kvnr } = require('../tools/isik-validieren.js');

const RELEASE = { date: '2026-10-28', reason: 'u2-adr-468-weg-2-geschaeftsfuehrung' };
const SHUT = { missing: undefined, 'true': true, 'empty text': '', 'other word': 'yes', 'null': null, 'empty object': {}, 'a list': ['2026-10-28', 'reason'],
  'no reason': { date: '2026-10-28' }, 'blank reason': { date: '2026-10-28', reason: ' ' }, 'no date': { reason: 'reason' },
  'a day that does not exist': { date: '2026-02-30', reason: 'reason' }, 'date with time': { date: '2026-10-28T00:00:00Z', reason: 'reason' },
  'German date': { date: '28.10.2026', reason: 'reason' }, 'date as number': { date: 20261028, reason: 'reason' }, 'one more key': { ...RELEASE, note: 'x' } };
const isik = (modules) => modules.find((m) => m.format === 'isik').export;
const terms = (V) => { const s = V.termSource('kdl'); return new Uint8Array(Buffer.from(JSON.stringify({ resourceType: 'CodeSystem', url: s.system, version: s.fassungen[0],
  concept: Object.values(s.codes).map((code) => ({ code, display: 'Erfundene Klasse ' + code })) }))); };
async function depot(V) {
  await V.depotAnlegen('release-probe-2026!');
  V.akteurSelbstErklaeren('Maria Mustermann');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  if (V.termSource('kdl')) await V.loadTerms('kdl', 'terms.json', terms(V));
  return V;
}
const opt = { sensibel: true };
/* Every way out of the bundle: the entry of the format, the builder, the dialog, the kernel API. */
async function openWays(V, files) {
  const found = [], def = V.exportFormatFuerId('isik');
  if (def && def.baue(opt) !== null) found.push('the entry gives content');
  if (V.formatBundle('isik', undefined, opt).bundle !== null) found.push('the builder gives a bundle');
  if (V.formatBundle('isik', undefined, { ...opt, anzeigetexte: { x: 'y' } }).bundle !== null) found.push('texts put in at run time give a bundle');
  if (V.flowFormatBundleExport('isik', opt) !== 'tor') found.push('the way out is open');
  await new Promise((r) => setTimeout(r, 20));
  if (files.length) found.push('a file goes out');
  return found;
}

test('[Release·Delivered] every export says it, date and reason of the one release are held word for word, and with it the output is open', async () => {
  const V = await depot(ladeKern().V);
  const exports = V.AB_WERK_FORMAT_EINTRAEGE.filter((m) => m.export);
  assert.ok(exports.length > 10, 'not empty: ' + exports.length);
  const plain = Object.fromEntries(exports.map((m) => [m.format, JSON.parse(JSON.stringify(m.export.release))]));
  assert.deepEqual(plain.isik, RELEASE);
  assert.deepEqual(Object.entries(plain).filter(([f, r]) => f !== 'isik' && r !== 'none'), [], 'the others need none');
  assert.deepEqual(V.formatBundleReasons('isik'), []);
  assert.ok(V.formatBundle('isik', undefined, opt).bundle, 'open: a bundle');
  assert.ok(V.exportFormatFuerId('isik').baue(opt), 'open: the entry gives it too');
});

test('[Release·Red] every statement that is not a release keeps the output shut, at the output itself and not only in the dialog', async () => {
  for (const [name, release] of Object.entries({ ...SHUT, pending: 'pending' })) {
    const files = [];
    const V = await depot(kernelWithFormats((m) => { const e = isik(m); if (release === undefined) delete e.release; else e.release = release; }, { ausgabeErfassen: (d) => files.push(d) }));
    assert.deepEqual(V.formatBundleReasons('isik'), [name === 'pending' ? 'release-pending' : 'release-missing'], name);
    assert.deepEqual(await openWays(V, files), [], name);
  }
  // Red proof: with the release of the factory every one of these ways is open, and each is named.
  const files = [];
  const open = await depot(ladeKern({ ausgabeErfassen: (d) => files.push(d) }).V);
  assert.deepEqual(await openWays(open, files), ['the entry gives content', 'the builder gives a bundle', 'the way out is open', 'a file goes out']);
});

test('[Release·Red·No module] without the module, without its row or with two modules of the same name the output stays shut', async () => {
  const cases = {
    'no module': kernelWithFormats.bind(null, (m) => { m.splice(m.findIndex((x) => x.format === 'isik'), 1); }),
    'two modules': kernelWithFormats.bind(null, (m) => { m.push(JSON.parse(JSON.stringify(m.find((x) => x.format === 'isik')))); }),
    'no row': kernelWithSettings.bind(null, (rows) => { delete rows.isik; }),
    'row without a bundle': kernelWithSettings.bind(null, (rows) => { delete rows.isik.bundle; }),
    'row without licences': kernelWithSettings.bind(null, (rows) => { rows.isik.bundle.licences = []; }),
  };
  for (const [name, load] of Object.entries(cases)) {
    const files = [];
    const V = await depot(load({ ausgabeErfassen: (d) => files.push(d) }));
    assert.ok(V.formatBundleReasons('isik').length > 0, name + ': a reason is named');
    assert.deepEqual(await openWays(V, files), [], name);
  }
});

test('[Release·Red·Other formats] a format without a statement gives nothing, whichever way asks', async () => {
  const V = await depot(kernelWithFormats((m) => { for (const f of ['vcard-identitaet', 'fhir-ips', 'kbv-pka']) delete m.find((x) => x.format === f).export.release; }));
  const open = ladeKern().V;
  await depot(open);
  assert.ok(open.exportFormatFuerId('vcard-identitaet').baue({}), 'precondition: with the statement there is a card');
  assert.equal(V.exportFormatFuerId('vcard-identitaet').baue({}), null);
  assert.equal(V.exportFormatFuerId('fhir-ips').baue({}), null);
  assert.deepEqual(V.formatDocuments('kbv-pka', undefined, opt).gruende, ['release-missing']);
  assert.throws(() => V.formatBundle('isik', undefined, opt), /format-release-missing:fhir-ips\.baue@1/, 'also inside another bundle');
});

test('[Release·Factory only] nothing in the depot and no loaded module opens an output', async () => {
  const V = await depot(kernelWithFormats((m) => { isik(m).release = 'pending'; }));
  V.getData().release = RELEASE;
  V.getData().einstellungen = Object.assign({}, V.getData().einstellungen, { release: RELEASE, isik: { release: RELEASE } });
  assert.deepEqual(V.formatBundleReasons('isik'), ['release-pending']);
  const loaded = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'isik', richtung: 'export', sektor: 'health', label: 'Probe', release: 'none',
    quelle: 'datensatz', zuordnung: [{ feld: 'insuranceNumber', ziel: 'a' }] };
  assert.equal(V.formatModulPruefen(loaded).gueltig, false, 'a loaded module cannot take the name');
  assert.deepEqual(V.formatBundleReasons('isik'), ['release-pending']);
});

test('[Release·Own conditions] the release replaces none of the other conditions', async () => {
  const V = await depot(ladeKern().V);
  const reasons = (o) => V.formatBundle('isik', undefined, o || opt).gruende;
  assert.deepEqual(reasons({ sensibel: false }), ['sensibel-nicht-freigegeben']);
  V.getData().sektoren.health.insuranceNumber = 'A123456789';
  assert.deepEqual(reasons(), ['number-missing']);
  const own = V.termSource('kdl').depotKey, entry = V.getData()[own];
  V.getData()[own] = { ...entry, fassung: '2099' };
  assert.deepEqual(V.formatBundleReasons('isik'), ['terms-not-loaded'], 'a version nobody measured');
  delete V.getData()[own];
  assert.deepEqual(V.formatBundleReasons('isik'), ['terms-not-loaded']);
  const without = await depot(ladeKern().V);
  without.registerTerminology({ isik: { erlaubnis: {} } });
  assert.deepEqual(without.formatBundleReasons('isik'), ['licence-missing']);
});

/* The build of a product with the format modules of the recipe, one of them changed. */
function build(change, file_ = 'isik-format-modul.json') {
  const VP = require('../tools/lib/vier-produkte.js');
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'format-release-'));
  try {
    const files = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).slice();
    const at = files.findIndex((p) => path.basename(p) === file_);
    assert.ok(at >= 0, 'precondition: the recipe has the module');
    const module = JSON.parse(fs.readFileSync(files[at], 'utf8'));
    const file = path.join(target, file_);
    const twice = change(module);
    fs.writeFileSync(file, JSON.stringify(module));
    if (twice) files.push(file); else files[at] = file;
    konfektionieren({ ziel: target, slug: 'probe', modulauswahl: [], mitTestflaeche: true, unsignierteModulDateien: files,
      vorDepotKonfigurationInhaltFn: (list) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(list) + ';\n' });
    return 'built';
  } finally { fs.rmSync(target, { recursive: true, force: true }); }
}
/* The cases that build although they must not, or that stop for another reason than the expected one. */
function buildsAnyway(cases) {
  return cases.flatMap(([name, change, reason]) => {
    try { build(change); return [name + ' builds']; } catch (e) { return reason.test(e.message) ? [] : [name + ' stops for another reason: ' + e.message]; }
  });
}
test('[Release·Build] a product does not build without a readable statement or with two modules of the same name', () => {
  const unreadable = Object.entries(SHUT).map(([name, release]) => [name, (m) => { if (release === undefined) delete m.export.release; else m.export.release = release; },
    /do not say whether their output needs a release.*isik/]);
  assert.ok(unreadable.length > 10, 'not empty');
  assert.deepEqual(buildsAnyway([...unreadable, ['two modules', () => true, /same name, not built: isik/]]), []);
  // Red proof, and pending is a statement: the product builds and the output stays shut.
  assert.deepEqual(buildsAnyway([['pending', (m) => { m.export.release = 'pending'; }, /never/]]), ['pending builds']);
});
test('[Release·Build·Rows] a product does not build when the settings lack a row that the kernel asks for by name', () => {
  const settings = 'zuordnung-format-angaben-modul.json';
  assert.equal(build(() => {}, settings), 'built', 'precondition');
  const without = (row) => () => build((m) => { delete m.zeilen[row]; }, settings);
  for (const row of ['widerruf', 'kennung-person']) assert.throws(without(row), new RegExp('no row for what the kernel asks for.*' + row), row);
  assert.throws(without('answer'), /answer\.fieldTexts.*nicht gebaut/, 'answer: the check of its texts comes first and names them');
});

const COUPLING = { PROBEN: [
  { fuer: '[Release·Red] every statement that is not a release keeps the output shut, at the output itself and not only in the dialog', diskriminante: openWays },
  { fuer: '[Release·Build] a product does not build without a readable statement or with two modules of the same name', diskriminante: buildsAnyway },
] };
void COUPLING;
