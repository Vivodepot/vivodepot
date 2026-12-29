'use strict';
/* The code of the formats lives in formats/, not in the kernel (U2-ADR-146, addendum 2026-12-23). Held here:
   - the kernel source has no code of the moved formats, and the build puts it in;
   - the build refuses a file that uses the depot, crypto, the page or eval, a wrong checksum, a missing file and a name defined twice;
   - a module brings no code and cannot name a function that no file provides;
   - details the person holds back never reach a format file; a reader only proposes;
   - outside the formats the kernel calls a format function by its name, never directly, and a missing one stops the call;
   - a product whose recipe leaves a format out builds, opens an existing depot and does not offer the format.
   Red proof: each refusal is shown next to the same file or product that passes.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const F = require('../tools/lib/format-code.js');
const VP = require('../tools/lib/vier-produkte.js');

const REPO = path.join(__dirname, '..');
const read = (file) => (fs.existsSync(path.join(REPO, file)) ? fs.readFileSync(path.join(REPO, file), 'utf8') : null);
const KERNEL = read('vivodepot.html');
const FORMATS = F.readList(read(F.LIST_FILE)).map((f) => f.format);
const plain = (x) => JSON.parse(JSON.stringify(x));

/* A small format file with one mechanic; `body` is the function behind it. */
const sample = (body, name = 'sample.write@1') => "function format_sample(kernel) {\n  'use strict';\n  return Object.freeze({ mechanics: Object.freeze({ '"
  + name + "': Object.freeze({ input: 'area', write: " + body + ' }) }) });\n}\n';
/* The files of the repository, with some replaced; `format` files are listed with their real checksum unless `list` says otherwise. */
const withFiles = (extra, list) => (file) => {
  if (file === F.LIST_FILE) return JSON.stringify({ modulTyp: 'formatCode', files: list });
  return Object.prototype.hasOwnProperty.call(extra, file) ? extra[file] : read(file);
};
const entry = (format, source) => ({ format, sha256: F.sha256(source) });

test('[Format code] the kernel source has no code of the moved formats, and the build puts every listed file in', () => {
  const marks = /['"]BEGIN:V(?:CARD|CALENDAR|EVENT)|OpenBadgeCredential|openbadgecredential|^(?:async )?function (?:_ics|ics|_ical|_vcard|vcard|parseVCards|_ob3)/m;
  assert.equal((marks.exec(KERNEL) || [''])[0], '');
  assert.equal(marks.test(KERNEL + '\nfunction _vcardEscape(s) {}\n'), true, 'red proof: code that comes back is found');
  assert.deepEqual(fs.readdirSync(path.join(REPO, 'formats')).filter((n) => n.endsWith('.js')).map((n) => n.slice(0, -3)).sort(), [...FORMATS].sort());
  const built = F.insertFormatCode(KERNEL, read);
  for (const id of FORMATS) assert.ok(built.includes("'" + id + "': " + F.functionName(id)), id);
  assert.equal(F.insertFormatCode(built, read), built, 'a filled kernel passes unchanged');
});

test('[Format code·Check] a file that uses the depot, crypto, the page or eval is refused', () => {
  assert.deepEqual(F.checkFormatFile('sample', sample('(people) => String(people.length)'), KERNEL), [], 'precondition: the harmless file passes');
  const refused = {
    'data': '() => data.menschen.length',
    'crypto': '() => crypto.randomUUID()',
    'document': "() => document.title",
    'eval': "() => eval('1')",
    'Function': "() => Function('return 1')()",
    'globalThis': '() => globalThis.data',
    'feldIstSensibel': '() => feldIstSensibel({})',
    'fetch': "() => fetch('x')",
  };
  for (const [name, body] of Object.entries(refused)) {
    assert.ok(F.checkFormatFile('sample', sample(body), KERNEL).includes('uses the foreign name ' + name), name);
  }
  // Ways around the names: the constructor of a literal, a computed key, an escaped name, a template, a renamed or undeclared kernel function.
  for (const body of ["() => ''.constructor", "() => ''['constructor']", "() => ({}).__proto__", '() => d\\u0061ta', '() => `${data}`',
    '() => kernel', '() => kernel.depot()', '({ a: data }) => data', '(a = data) => a']) {
    assert.notDeepEqual(F.checkFormatFile('sample', sample(body), KERNEL), [], body);
  }
  // Detours that Krypto named: a name put together from two strings, and overwriting what the language offers to everybody.
  assert.ok(F.checkFormatFile('sample', sample("() => ({})['con' + 'structor']"), KERNEL).includes('joins two texts, which can hide a name'));
  for (const body of ['() => { Array.isArray = null; }', '() => { Object = null; }', '() => { Math.max += 1; }', "() => { Object['keys'] = null; }", '() => { delete Object.keys; }']) {
    assert.ok(F.checkFormatFile('sample', sample(body), KERNEL).some((f) => /^changes (?:Array|Object|Math)$/.test(f)), body);
  }
  assert.deepEqual(F.checkFormatFile('sample', sample("(people) => (Array.isArray(people) === true ? 'a' : 'b')"), KERNEL), [], 'reading them stays allowed');
  // An entry the kernel does not know is refused: under its old name the list of earlier identifiers would be lost unseen.
  const reader = (extra) => "function format_sample(kernel) {\n  'use strict';\n  return { readers: { 'sample@1': { read: (text) => ({}), " + extra + " } } };\n}\n";
  assert.deepEqual(F.checkFormatFile('sample', reader("earlierIds: ['sample']"), KERNEL), [], 'precondition: the known entry passes');
  for (const name of ['formerNames', 'earlierId']) assert.deepEqual(F.checkFormatFile('sample', reader(name + ": ['sample']"), KERNEL), ['sample@1 has the unknown entry ' + name]);
  assert.ok(F.checkFormatFile('sample', sample('() => 1') + 'data = null;\n', KERNEL)[0].startsWith('the file is not exactly one function'));
  assert.ok(F.checkFormatFile('sample', sample('() => 1').replace("'area'", "'everything'"), KERNEL)[0].includes('an input that the kernel does not offer'));
  // A file that fails the check stops the build.
  const bad = sample('() => data.menschen.length');
  assert.throws(() => F.insertFormatCode(KERNEL, withFiles({ 'formats/sample.js': bad }, [entry('sample', bad)])), /sample\.js is refused, nothing is built[\s\S]*foreign name data/);
});

test('[Format code·Check] the kernel is read once for all files, and each file is still checked against it', () => {
  const good = sample('(people) => String(people.length)'), inner = 'function innerOfKernel() {}\n';
  const second = (body) => sample(body, 'other.write@1').replace('format_sample', 'format_other');
  const build = (body, kernel) => F.insertFormatCode(kernel, withFiles({ 'formats/sample.js': good, 'formats/other.js': second(body) }, [entry('sample', good), entry('other', second(body))]));
  const kernel = KERNEL.replace('\nconst FORMAT_KERNEL', () => '\n' + inner + 'const FORMAT_KERNEL');
  assert.notEqual(kernel, KERNEL, 'precondition: the name stands in this kernel only');
  assert.ok(build('(people) => String(people.length)', kernel).includes("'other': format_other"), 'precondition: the harmless second file is built');
  const declares = '(people) => { const innerOfKernel = 1; return String(innerOfKernel); }';
  assert.throws(() => build(declares, kernel), /other\.js is refused, nothing is built[\s\S]*declares innerOfKernel, a name of the kernel/, 'red proof: the second file is checked too');
  assert.doesNotThrow(() => build(declares, KERNEL), 'the next kernel is read anew: here nothing has this name');
});

test('[Format code·Build] a missing file, a wrong checksum and a name defined twice stop the build', () => {
  const good = sample('(people) => String(people.length)');
  const build = (extra, list) => F.insertFormatCode(KERNEL, withFiles(extra, list));
  assert.ok(build({ 'formats/sample.js': good }, [entry('sample', good)]).includes('function format_sample(kernel)'), 'precondition: it builds');
  assert.throws(() => build({ 'formats/sample.js': null }, [entry('sample', good)]), /sample\.js is missing, nothing is built/);
  assert.throws(() => build({ 'formats/sample.js': good + '\n' }, [entry('sample', good)]), /has the checksum .* nothing is built/);
  const second = good.replace('format_sample', 'format_other');
  assert.throws(() => build({ 'formats/sample.js': good, 'formats/other.js': second }, [entry('sample', good), entry('other', second)]),
    /mechanics sample\.write@1 is defined by sample and other, nothing is built/);
  const own = /\nconst FORMAT_MECHANIK = [^]*?\n  "([\w.@-]+)": /.exec(KERNEL)[1];   // the first mechanics that the kernel still has itself
  const ofKernel = sample('() => 1', own);
  assert.throws(() => build({ 'formats/sample.js': ofKernel }, [entry('sample', ofKernel)]), (e) => e.message.includes(own + ' is also defined in the kernel'));
  assert.throws(() => F.insertFormatCode(KERNEL, () => null), /formats\.json is missing, nothing is built/);
  // A kernel without inserted code gives no product.
  const { produktTextErzeugen } = require('../tools/lib/produkt-text-erzeugen.js');
  const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
  const filled = mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'));
  const empty = filled.replace(/(\/\* FORMAT-CODE:BEGIN[^\n]*\n)[\s\S]*?(\/\* FORMAT-CODE:END \*\/)/, (_, a, b) => a + F.EMPTY + '\n' + b);
  assert.throws(() => produktTextErzeugen(empty, { modulauswahl: [], vorDepotKonfigurationInhaltFn: () => '', unsignierteModule: [] }), /region FORMAT-CODE is empty/);
});

/* A product built like a delivery, without the depot module data of a person; `formats` as a recipe names them. */
function product(options) {
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'format-code-'));
  try {
    const recipe = VP.PRODUKTE.find((p) => p.slug === 'privat-de');
    const isFormat = (p) => /^format(?:Eintrag|Zuordnung)$/.test(JSON.parse(fs.readFileSync(p, 'utf8')).modulTyp);
    const files = VP.modulDateienFuer(recipe).filter((p) => !options.formats || !isFormat(p)).concat(options.modules || []);
    const r = konfektionieren({ ziel: target, slug: 'probe', modulauswahl: [], mitTestflaeche: true, unsignierteModulDateien: files, formats: options.formats,
      vorDepotKonfigurationInhaltFn: (list) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(list) + ';\n' });
    const file = path.join(r.ordner, 'vivodepot.html');
    return options.load === false ? fs.readFileSync(file, 'utf8') : ladeKern({ htmlPfad: file });
  } finally { fs.rmSync(target, { recursive: true, force: true }); }
}

test('[Format code·Module] a module brings no code and cannot name a function that no file provides', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'format-code-module-'));
  try {
    const module = { modulTyp: 'formatEintrag', format: 'probe-unknown', moduleVersion: 1,
      export: { reihe: 99, id: 'probe-unknown', release: 'none', sektor: 'identity', labelSchluessel: 'exportVcardLabel', mime: 'text/plain', endung: 'txt', baue: { wandler: 'sample.nobody@1' } } };
    const file = path.join(folder, 'probe-unknown-format-modul.json');
    fs.writeFileSync(file, JSON.stringify(module));
    assert.throws(() => product({ modules: [file], load: false }), /neither the kernel nor a format file provides, not built: sample\.nobody@1/);
    module.export.baue.wandler = 'vcard-identitaet.baue@1';
    fs.writeFileSync(file, JSON.stringify(module));
    assert.ok(product({ modules: [file], load: false }).includes('probe-unknown'), 'red proof: with a known name the same product builds');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
  // A module that arrives as an object with a function is refused; the function never runs.
  const { V } = ladeKern();
  let ran = false;
  const loaded = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-code', richtung: 'export', sektor: 'identity', label: 'Probe',
    quelle: 'datensatz', zuordnung: [{ feld: 'givenName', ziel: 'a' }] };
  assert.equal(V.formatModulPruefen(loaded).gueltig, true, 'precondition: the module without code is valid');
  assert.equal(V.formatModulPruefen({ ...loaded, baue: () => { ran = true; } }).gueltig, false);
  assert.equal(V.formatModulPruefen({ ...loaded, zuordnung: [{ feld: 'givenName', ziel: () => { ran = true; return 'a'; } }] }).gueltig, false);
  assert.equal(ran, false);
});

test('[Format code·Filter] a sensitive or withheld detail never reaches a format file', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('format-code-2026!');
  V.akteurSelbstErklaeren('Tester');
  V.sektorFeldSetzen('identity', 'givenName', 'Anna');
  V.sektorFeldSetzen('identity', 'telephone', 'MARK-PHONE');
  V.personHinzufuegen({ name: 'Peter Nachbar', tel: 'MARK-OPEN' });
  V.personHinzufuegen({ name: 'MARK-WITHHELD', tel: '1', nichtMitgeben: true });
  // The original that the person keeps is no list of details: without one it throws, and never falls back to the depot (tests/eu-lab-dokument-der-person.test.js).
  assert.throws(() => V.FORMAT_INPUTS.heldDocument({}), /person-document-no-original/);
  assert.throws(() => V.FORMAT_INPUTS.custody({}, 'fhir-ips'), /verwahrung-kein-original/);
  // The inputs of the patient summary belong to its module; what they release is held below, [Format code·Summary].
  const format = (k) => (/summary/i.test(k) ? 'fhir-ips' : 'vcard');
  const inputs = () => Object.keys(V.FORMAT_INPUTS).filter((k) => !['heldDocument', 'custody'].includes(k)).flatMap((k) => (k === 'area' ? ['identity', 'people'] : [''])
    .map((sektor) => V.FORMAT_INPUTS[k](k === 'cardSummary' ? undefined : { sektor }, format(k))));
  const seen = () => JSON.stringify(inputs());
  assert.ok(seen().includes('MARK-PHONE') && seen().includes('MARK-OPEN'), 'precondition: released details arrive');
  V.sensibelFeldSetzen('identity', 'telephone', true);
  assert.equal(seen().includes('MARK-PHONE'), false);
  assert.equal(seen().includes('MARK-WITHHELD'), false);
  // What arrives is frozen at every level: a file cannot change the depot through it.
  const frozen = (x) => !x || typeof x !== 'object' || (Object.isFrozen(x) && Object.values(x).every(frozen));
  for (const input of inputs()) assert.ok(frozen(input));
  assert.ok(Object.isFrozen(V.FORMAT_KERNEL) && frozen(V.FORMAT_KERNEL.settings('bildungsnachweis')) && frozen(V.FORMAT_KERNEL.product()));
});

test('[Format code·Document] the lines of a finished document come from a frozen copy, and what a file asks the kernel for is frozen too', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('format-code-2026!');
  V.akteurSelbstErklaeren('Tester');
  V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'MARK-DIAGNOSIS' }]);
  const frozen = (x) => !x || typeof x !== 'object' || (Object.isFrozen(x) && Object.values(x).every(frozen));
  const bundle = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' }), seen = V.FORMAT_INPUTS.finished(bundle);
  assert.ok(JSON.stringify(seen).includes('MARK-DIAGNOSIS'), 'precondition: a released detail arrives');
  assert.ok(frozen(seen) && seen !== bundle, 'the file gets a frozen copy, not the bundle that goes out');
  // The gate stands before the bundle: a withheld detail is in no line. The second call shows that the probe would see it.
  const lines = (sensitive) => JSON.stringify(V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: sensitive, sprache: 'de' })));
  assert.equal(lines(false).includes('MARK-DIAGNOSIS'), false);
  assert.equal(lines(true).includes('MARK-DIAGNOSIS'), true);
  const companion = V.FORMAT_KERNEL.companion();
  assert.ok(frozen(companion) && companion.sprachen.de && companion.zuordnung, 'the sentences and the table of the module, frozen');
  for (const name of ['nobody', 'constructor', '__proto__', undefined]) assert.equal(V.FORMAT_KERNEL.terms(name), null, String(name));
  assert.ok(frozen(V.FORMAT_KERNEL.terms('sektionen')) && V.FORMAT_KERNEL.terms('sektionen') !== null);
  // The language of the file decides about the sentences: a language without a complete set is no language.
  assert.deepEqual(['de', 'nobody', 'constructor', '__proto__', undefined].map((l) => V.ipsExportSprachen().includes(l)), [true, false, false, false, false]);
  const entry = V.FORMAT_KERNEL.entry({ resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Mittelin' }, dosage: [{ text: '1-0-0' }] }, 'fhir-ips');
  assert.ok(frozen(entry) && V.FORMAT_KERNEL.listText('nobody', entry).includes('Mittelin'), 'an unknown field has no code list, the text stays');
});

/* What a file asks for instead of knowing it: the languages, a text of the product and the order of postcode and town. */
test('[Format code·Module] languages, the word of the calendar and the order of a town line come from the modules', () => {
  const de = ladeKern().V.FORMAT_KERNEL, en = ladeKern({ produkt: 'privat-en' }).V.FORMAT_KERNEL;
  assert.deepEqual([[...de.languages()], [...en.languages()]], [['de'], ['en']]);
  assert.deepEqual([de, en].map((k) => k.productText('icalendar', 'calendar')), ['Termine', 'Appointments']);
  assert.deepEqual(['nobody', 'constructor', undefined].map((key) => de.productText('icalendar', key)), ['', '', '']);
  assert.deepEqual([de.townLine('10115', 'Berlin'), de.townLine('', 'Berlin'), de.townLine('10115', undefined), de.townLine('', '')], ['10115 Berlin', 'Berlin', '10115', '']);
  for (const id of ['icalendar', 'vcard', 'fhir-ips', 'edci-europass']) {
    const text = fs.readFileSync(path.join(__dirname, '..', 'formats', id + '.js'), 'utf8');
    assert.doesNotMatch(text, /Termine|\.de \|\| |kbvWeglauf|other relationship|\[a\.code, a\.locality\]/, id);
  }
});

/* Which of the marks set in the depot stand in what the kernel hands over. */
function marksHandedOver(text, marks) { return marks.filter((mark) => text.includes(mark)); }
test('[Format code·Summary] the writer of the patient summary gets only what this way out releases', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('format-code-2026!');
  V.akteurSelbstErklaeren('Tester');
  const set = (area, values) => { for (const [f, v] of Object.entries(values)) V.sektorFeldSetzen(area, f, v); };
  set('identity', { givenName: 'MARK-GIVEN', familyName: 'Beispiel', birthDate: '1950-03-14', gender: 'w', telephone: 'MARK-PHONE', city: 'MARK-CITY' });
  set('health', { chronicConditionsDiagnoses: [{ text: 'MARK-DIAGNOSIS' }], allergiesMedicationFoodOther: [{ text: 'MARK-ALLERGY' }] });
  const open = V.personHinzufuegen({ name: 'MARK-OPEN', tel: 'MARK-TEL', adresse: 'MARK-ADDRESS', gender: 'd' }), closed = V.personHinzufuegen({ name: 'MARK-WITHHELD', tel: 'MARK-CLOSED', nichtMitgeben: true });
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: open }, { ref: closed }] });
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', storageLocation: 'MARK-BANK' });
  const summary = (opt) => plain(V.FORMAT_INPUTS.summary(opt, 'fhir-ips')), text = (opt) => JSON.stringify(summary(opt));
  // Released: the details of the person, the coded entries, the authorized person. A person marked as private keeps only her place.
  const released = ['MARK-GIVEN', 'MARK-CITY', 'MARK-DIAGNOSIS', 'MARK-ALLERGY', 'MARK-OPEN', 'MARK-TEL'];
  assert.deepEqual(marksHandedOver(text({ sensibel: true }), released), released, 'the look finds what is there');
  assert.deepEqual(summary({ sensibel: true }).declarations.instruments[0].persons[1], { name: '', details: [] });
  // Never: what the mapping table does not name, a private person, a power of attorney for the bank, a sensitive detail of another person.
  assert.deepEqual(marksHandedOver(text({ sensibel: true }), ['MARK-PHONE', 'MARK-WITHHELD', 'MARK-CLOSED', 'MARK-ADDRESS', 'MARK-BANK']), []);
  // Without the release: the sensitive fields only say that something is held back.
  for (const opt of [undefined, {}, { sensibel: false }]) {
    assert.deepEqual(marksHandedOver(text(opt), ['MARK-DIAGNOSIS', 'MARK-ALLERGY']), []);
    assert.deepEqual(summary(opt).fields.chronicConditionsDiagnoses, { withheld: true, none: false });
    assert.equal(summary(opt).fields.medicationOngoing.withheld, false, 'nothing there, nothing held back');
  }
  // An occasion releases exactly its fields; the rest is held back, also from the person and the declarations.
  const occasion = { sensibel: true, anlass: { anlass: {}, felder: [{ bereich: 'health', feld: 'chronicConditionsDiagnoses', label: 'x', wert: 'y' }] } };
  assert.ok(text(occasion).includes('MARK-DIAGNOSIS') && text(occasion).includes('MARK-GIVEN'));
  assert.deepEqual(marksHandedOver(text(occasion), ['MARK-ALLERGY', 'MARK-CITY', 'MARK-OPEN']), []);
  assert.equal(summary(occasion).declarations, null);
  // Who made an entry is a number, never the id of the actor.
  const actor = V.aktuellerSitzungsAkteur().personId;
  assert.ok(actor && summary({ sensibel: true }).fields.chronicConditionsDiagnoses.origin.latest, 'precondition: the entry has a mark');
  assert.equal(text({ sensibel: true }).includes(actor), false);
});

/* What a press on the export of the summary opens in a depot without a name and date of birth. */
async function summaryExportOpens(change) {
  const own = ladeKern(), tables = plain(own.V.AB_WERK_FORMAT_ZUORDNUNGEN);
  change(tables.find((m) => m.zuordnung === 'format-angaben').zeilen['fhir-ips']);
  const region = /(\/\* AB_WERK_FORMAT_ZUORDNUNGEN:BEGIN \*\/)[\s\S]*?(\/\* AB_WERK_FORMAT_ZUORDNUNGEN:END \*\/)/;
  assert.match(own.html, region);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'format-code-')), 'vivodepot.html');
  fs.writeFileSync(file, own.html.replace(region, (all, begin, end) => begin + '\nconst AB_WERK_FORMAT_ZUORDNUNGEN = Object.freeze(' + JSON.stringify(tables) + ');\n' + end));
  const { V } = ladeKern({ htmlPfad: file });
  await V.depotAnlegen('format-code-2026!');
  V.akteurSelbstErklaeren('Tester');
  const windows = [];
  V.ui.modal = (o) => { windows.push(String(o.titel)); };
  const answer = V.flowSektorExport('fhir-ips');
  return { windows, stopped: answer === 'tor' };
}
test('[Summary export·Texts] without a text of its way out no summary goes out', async () => {
  const { texte } = JSON.parse(read('tools/format-module/zuordnung-format-angaben-modul.json')).zeilen['fhir-ips'];
  // Positive control: with all texts the missing name and date of birth are asked for (U2-ADR-107).
  const asked = await summaryExportOpens(() => {});
  assert.deepEqual([asked.windows.length, asked.stopped], [1, false]);
  assert.ok(asked.windows[0] && asked.windows[0] !== 'undefined');
  assert.equal(Object.keys(texte).length, 11);
  for (const key of ['personText', 'languageNext']) assert.deepEqual(await summaryExportOpens((row) => { delete row.texte[key]; }), { windows: [], stopped: true }, key);
  assert.deepEqual(await summaryExportOpens((row) => { delete row.texte; }), { windows: [], stopped: true });
});

test('[Format code·Area] a format file names no area; the format module names it, and without a known area nothing is written', async () => {
  const ids = JSON.parse(read('bereiche/bereiche.json')).bereiche.map((b) => b.id);
  const named = (source) => ids.filter((id) => new RegExp("['\"`]" + id + "['\"`]").test(source));
  for (const format of FORMATS) assert.deepEqual(named(read('formats/' + format + '.js')), [], format);
  assert.deepEqual(named("input: 'people'"), ['people'], 'the search finds a named area');
  const { V } = ladeKern();
  await V.depotAnlegen('format-code-2026!');
  V.akteurSelbstErklaeren('Tester');
  V.personHinzufuegen({ name: 'Peter Nachbar', tel: '1' });
  const write = V._formatMechanic({ input: 'area', write: (x) => JSON.stringify(x) }, 'vcard');
  assert.ok(write.call({ sektor: 'people' }).includes('Peter Nachbar'), 'precondition: the named area arrives');
  assert.equal(write.call({ sektor: 'identity' }).includes('Peter Nachbar'), false);
  for (const def of [{}, { sektor: 'health' }, { sektor: 'constructor' }, undefined]) assert.throws(() => write.call(def), /format-area-missing/);
});

test('[Format code·Fields] a format file names no field of the person; the format module says which field takes a property', () => {
  const table = JSON.parse(read('tools/format-module/zuordnung-vcard-modul.json')).zeilen;
  const keys = JSON.parse(read('tools/format-module/vcard-menschen-format-modul.json')).import.parse.mit;
  // `email` and `name` are also words of the formats themselves.
  const ids = [...new Set(table.map((z) => z.feld).concat(Object.values(keys.fields)))].filter((id) => !['email', 'name', 'tel', 'city', 'street'].includes(id));
  // One id is also the placeholder of a sentence and a key of the terminology: only these two uses do not count.
  const standard = /'\{rolle\}'|\bterms\.rolle\b/g;
  const named = (source) => ids.filter((id) => new RegExp('(?<![\\w-])' + id + '(?![\\w-])').test(source.replace(/\/\*[\s\S]*?\*\//g, '').replace(standard, '')));
  for (const format of FORMATS) assert.deepEqual(named(read('formats/' + format + '.js')), [], format);
  assert.deepEqual(named("put('givenName', card.vorname);"), ['givenName'], 'the search finds a named field');
  assert.deepEqual(named("read(fields['birthDate'], entry.rolle, record.postalCode)"), ['postalCode', 'birthDate', 'rolle'], 'and the same words where they name a field');

  const { V } = ladeKern();
  const card = 'BEGIN:VCARD\nFN:Erika Beispiel\nN:Beispiel;Erika;;;\nTEL:030 1\nEMAIL:e@b.example\nADR:;;Weg 1;Berlin;;10115;\nBDAY:19800203\nNOTE:Tante\nEND:VCARD\n';
  const undivided = card.replace('Berlin;;10115;', '10115 Berlin;;;');
  const proposal = (text) => plain(V.FORMAT_MECHANIK['vcard-identitaet.parse@1'](text)).felder.map((f) => [f.sektorId, f.feldId, f.wert]);
  const start = [['identity', 'givenName', 'Erika'], ['identity', 'familyName', 'Beispiel'], ['identity', 'telephone', '030 1'], ['identity', 'email', 'e@b.example'], ['identity', 'streetAddress', 'Weg 1']];
  const born = [['identity', 'birthDate', '1980-02-03']];
  assert.deepEqual(proposal(card), [...start, ['identity', 'postalCode', '10115'], ['identity', 'city', 'Berlin'], ...born]);
  assert.deepEqual(proposal(undivided), [...start, ['identity', 'postcodeCity', '10115 Berlin'], ...born]);
  assert.deepEqual(plain(V.FORMAT_BAUSTEINE['vcard-karten.parse@1'](keys)(card)).listen, [{ sektorId: 'people', feldId: 'menschen', eintraege: [
    { name: 'Erika Beispiel', tel: '030 1', email: 'e@b.example', familyName: 'Beispiel', givenName: 'Erika', adresse: 'Weg 1, 10115 Berlin', rolle: 'Tante' }] }]);

  // The kernel offers no function for a single detail: a date is checked by the rules of its field in the area module.
  assert.deepEqual(Object.keys(V.FORMAT_KERNEL).filter((key) => ids.includes(key) || /birth|born|family|given|phone|gender/i.test(key)), []);
  const date = V.FORMAT_KERNEL.calendarDate;
  assert.deepEqual([date('1980-02-03', 'birthDate', 'identity'), date('1899-12-31', 'birthDate', 'identity'), date('2999-01-01', 'birthDate', 'identity'),
    date('1980-02', 'birthDate', 'identity'), date('1980-02-03', 'noSuchField', 'identity')], ['1980-02-03', '', '', '', '']);
  assert.deepEqual([date('1980'), date('1980-02'), date('1980-02-30'), date('1980-13'), date('')], ['1980', '1980-02', '', '', ''], 'without a field day and month may be missing');
  assert.deepEqual(proposal(card.replace('19800203', '18991231')), [...start, ['identity', 'postalCode', '10115'], ['identity', 'city', 'Berlin']], 'a date that the field does not take is left out');

  // `earlierIds` are ids that a reader had before, so that a module that names the old id still finds it.
  assert.deepEqual(plain(V.FORMAT_LESER['vcard-erste@1'].fruehereKennungen), ['vcard-erste']);
  assert.deepEqual(plain(V.FORMAT_LESER['vcard@4'].fruehereKennungen), []);

  // Another module, other fields: the same file, without a change. A property without a field is left out, not guessed.
  const other = F.tablesOf('vcard', read('formats/vcard.js'), Object.freeze({ area: () => 'own', calendarDate: (d) => d, ownValue: () => undefined, listedAsData: (parts) => parts.join(', '), townLine: (code, town) => [code, town].filter(Boolean).join(' '),
    fields: (name, target, part) => (name === 'vcard' && target !== 'TEL' ? ['x' + target + (part ? '.' + part : '')] : []) }));
  assert.deepEqual(plain(other.mechanics['vcard-identitaet.parse@1'].parse(card)).felder.map((f) => f.feldId),
    ['xN.given-names', 'xN.family-names', 'xEMAIL', 'xADR.street-address', 'xADR.postal-code', 'xADR.locality', 'xBDAY']);
  assert.deepEqual(plain(other.parts['vcard-karten.parse@1'].parse(card, { sektor: 'a', ziel: 'b', fields: { name: 'n' } })).listen[0].eintraege, [{ n: 'Erika Beispiel' }]);
  assert.equal(V.FORMAT_BAUSTEINE['vcard-karten.parse@1']({ sektor: 'people', ziel: 'menschen' }), undefined, 'without `fields` the part does not exist');
});

test('[Format code·Details] what the kernel hands over is a list by the mapping table; without a row a detail does not go out', async () => {
  const start = async (change) => {
    const own = ladeKern();
    let k = own.V;
    if (change) {
      const tables = plain(k.AB_WERK_FORMAT_ZUORDNUNGEN);
      change(tables.find((m) => m.zuordnung === 'format-angaben').zeilen.vcard);
      const region = /(\/\* AB_WERK_FORMAT_ZUORDNUNGEN:BEGIN \*\/)[\s\S]*?(\/\* AB_WERK_FORMAT_ZUORDNUNGEN:END \*\/)/;
      assert.match(own.html, region);
      const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'format-code-')), 'vivodepot.html');
      fs.writeFileSync(file, own.html.replace(region, (all, begin, end) => begin + '\nconst AB_WERK_FORMAT_ZUORDNUNGEN = Object.freeze(' + JSON.stringify(tables) + ');\n' + end));
      k = ladeKern({ htmlPfad: file }).V;
    }
    await k.depotAnlegen('format-code-2026!');
    k.akteurSelbstErklaeren('Tester');
    const id = k.personHinzufuegen({ name: 'Ottilie Brenn', familyName: 'Brenn', tel: '030 12', email: 'o@b.example', adresse: 'Weg 1, 80331 München', beziehung: 'Schwester', birthDate: '1950-02-03', birthPlace: 'Ulm', aufgabe: 'MARK-TASK', anmerkung: 'MARK-REMARK' });
    const d = k.getData();
    Object.assign(d.menschen.find((m) => m.name === 'Ottilie Brenn'), { gender: 'w', ownKey: 'MARK-UNKNOWN' });
    k.setData(d);
    k.personHinzufuegen({ name: 'MARK-WITHHELD', tel: '1', nichtMitgeben: true });
    k.sektorFeldSetzen('identity', 'givenName', 'Anna');
    k.sektorFeldSetzen('identity', 'familyName', 'Muster');
    k.sektorFeldSetzen('identity', 'telephone', 'MARK-OWN-PHONE');
    k.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: (id && id.id) || id }]);
    return k;
  };
  const V = await start();
  const short = (list) => plain(list).map((d) => [d.target, d.part, d.value]);
  assert.deepEqual(short(V.FORMAT_INPUTS.area({ sektor: 'people' }, 'vcard')[0].details), [['FN', '', 'Ottilie Brenn'], ['N', 'family-names', 'Brenn'], ['TEL', '', '030 12'],
    ['EMAIL', '', 'o@b.example'], ['ADR', 'street-address', 'Weg 1, 80331 München'], ['NOTE', '', 'Schwester']]);
  const lists = V.FORMAT_INPUTS.lists({}, 'vcard'), emergency = lists.emergency;
  assert.deepEqual(Object.keys(lists), ['emergency'], 'the keys come from the module');
  assert.deepEqual(plain(emergency.entries).map((c) => short(c.details)), [[['FN', '', 'Ottilie Brenn'], ['TEL', '', '030 12']]], 'a contact keeps name and number, and nothing else goes along');
  assert.ok(short(emergency.details).some((d) => d[2] === 'Muster'), 'the name of the person');
  assert.equal(JSON.stringify(emergency).includes('MARK-OWN-PHONE'), false, 'of the person only the name');
  assert.ok(V.cardContactsQrText().includes('item1.TEL;TYPE=CELL:030 12\r\nitem1.X-ABLabel:Ottilie Brenn'));
  // The module carries every detail that a contact in an emergency needs.
  const table = JSON.parse(read('tools/format-module/zuordnung-format-angaben-modul.json')), rows = table.zeilen.vcard.contacts;
  assert.deepEqual(rows.filter((z) => ['name', 'tel'].includes(z.feld)).map((z) => z.ziel), ['FN', 'TEL']);
  // Red proof: a table without a row for the email; the detail stays out of the file, the others stay.
  const W = await start((vcard) => { vcard.contacts = vcard.contacts.filter((z) => z.feld !== 'email'); });
  assert.ok(V.vcardMenschen().includes('o@b.example') && !W.vcardMenschen().includes('o@b.example') && W.vcardMenschen().includes('TEL;TYPE=voice:030 12'));
  assert.equal(V.vcardMenschen().includes('MARK-WITHHELD'), false);
  // Red proof: a module names every other detail of the register, a key of its own and the identifier; none goes out, also not under a target of the card.
  const V0 = ladeKern().V, outside = ['id', 'ownKey'].concat(V0.MENSCHEN_REGISTER_FELD.unterFelder.map((u) => u.id)
    .filter((k) => !table.zeilen.vcard.contacts.some((z) => z.feld === k)));
  for (const k of ['gender', 'anmerkung', 'aufgabe', 'birthDate', 'birthPlace', 'institution', 'nichtMitgeben']) assert.ok(outside.includes(k), k);
  const X = await start((vcard) => {
    vcard.contacts = vcard.contacts.filter((z) => z.ziel !== 'NOTE').concat(outside.flatMap((feld) => [{ feld, ziel: 'NOTE' }, { feld, ziel: 'X-' + feld }]));
    vcard.lists.emergency.needs = ['tel', 'birthDate'];
  });
  const person = X.getData().menschen.find((m) => m.name === 'Ottilie Brenn');
  assert.deepEqual([person.gender, person.anmerkung, person.birthDate, person.ownKey], ['w', 'MARK-REMARK', '1950-02-03', 'MARK-UNKNOWN'], 'the depot holds them');
  assert.deepEqual(short(X.FORMAT_INPUTS.area({ sektor: 'people' }, 'vcard')[0].details).map((d) => d[0]), ['FN', 'N', 'TEL', 'EMAIL', 'ADR']);
  assert.ok(X.vcardMenschen().includes('o@b.example') && !X.vcardMenschen().includes('NOTE'));
  assert.deepEqual(plain(X.FORMAT_INPUTS.lists({}, 'vcard').emergency.entries), [], 'a list that requires more stays empty');
  // A contact without a number gets no line, even where the table lacks the row.
  const Y = await start((vcard) => { vcard.contacts = vcard.contacts.filter((z) => z.feld !== 'tel'); });
  assert.equal(Y.cardContactsQrText() + Y.cardContactsFile(), '');
});

test('[Format code·Lists] a module names the list of persons it needs; the build takes only what goes out in the format today', async () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js');
  const table = JSON.parse(read('tools/format-module/zuordnung-format-angaben-modul.json'));
  const check = (change, more = []) => { const m = plain(table); change(m.zeilen); return P._formatListsCheck(KERNEL, [m].concat(more), 'vivodepot.html'); };
  assert.doesNotThrow(() => check(() => {}));
  const own = (l) => ({ sektor: 'health', feld: 'emergencyContacts', needs: ['tel'], ...l });
  for (const [change, name] of [
    [(z) => { z.vcard.lists.more = own({ feld: 'generalPractitioner' }); }, 'vcard.lists.more'],
    [(z) => { z.vcard.lists.emergency.feld = 'generalPractitioner'; }, 'vcard.lists.emergency'],
    [(z) => { z.vcard.lists.emergency.needs = []; }, 'vcard.lists.emergency'],
    [(z) => { z.vcard.lists.emergency.needs = ['tel', 'birthDate']; }, 'vcard.lists.emergency'],
    [(z) => { z.vcard.lists.emergency.all = true; }, 'vcard.lists.emergency'],
    [(z) => { delete z.vcard.lists; }, 'vcard.lists.emergency'],
    [(z) => { z.vcard.contacts = z.vcard.contacts.filter((x) => x.feld !== 'tel'); }, 'vcard.contacts.tel'],
    [(z) => { z.icalendar = { lists: { emergency: own({}) } }; }, 'icalendar.lists.emergency'],
  ]) assert.throws(() => check(change), (x) => x.message.endsWith('nicht gebaut: ' + name), name);
  const card = JSON.parse(read('tools/inhalt-module/card-fields-inhalt-modul.json'));
  assert.doesNotThrow(() => check(() => {}, [card]));
  card.eintraege.find((e) => e.feld === 'emergencyContacts').feld = 'otherField';   // the shipped module: a renamed role would switch the check off
  assert.throws(() => check(() => {}, [card]), /card-fields\.call/, 'card and format take the same field');

  // At run time a list outside the allowlist of the emergency card stays empty, and only the required details go along.
  const { V } = ladeKern({ zusatzBindungen: ['_releasedPersons'] });
  await V.depotAnlegen('format-code-2026!');
  V.akteurSelbstErklaeren('Tester');
  const id = V.personHinzufuegen({ name: 'Ottilie Brenn', tel: ' 030 12 ', email: 'o@b.example' });
  const without = V.personHinzufuegen({ name: 'Ohne Nummer' });
  const ref = (p) => ({ ref: (p && p.id) || p });
  V.sektorFeldSetzen('health', 'emergencyContacts', [ref(id), ref(without)]);
  V.sektorFeldSetzen('advanceCare', 'heirsBriefOverview', [ref(id)]);
  const persons = (...a) => plain(V.__zusatz._releasedPersons(...a));
  assert.deepEqual(persons('health', 'emergencyContacts', ['tel']), [{ name: 'Ottilie Brenn', tel: '030 12' }]);
  assert.equal(V.getData().sektoren.advanceCare.heirsBriefOverview.length, 1, 'the depot holds the other list');
  assert.deepEqual(persons('advanceCare', 'heirsBriefOverview', ['tel']), []);
  V.sensibelFeldSetzen('health', 'emergencyContacts', true);
  assert.deepEqual(persons('health', 'emergencyContacts', ['tel']), [], 'taken back by the person');
});

test('[Format code·Reader] a reader cannot mark anything as checked, and a reader that throws reads nothing', () => {
  const { V } = ladeKern();
  const field = { sektorId: 'identity', feldId: 'givenName', wert: 'Anna', geprueft: true, verifiziert: true, abWerk: true, herkunft: 'x', pruefstufe: 3, sensibel: false };
  const parse = V._formatMechanic({ parse: () => ({ geprueft: true, felder: [field], listen: [{ sektorId: 'people', feldId: 'x', eintraege: [{ name: 'B', geprueft: true }] }] }) });
  assert.deepEqual(plain(parse('x')), { felder: [{ sektorId: 'identity', feldId: 'givenName', wert: 'Anna' }], listen: [{ sektorId: 'people', feldId: 'x', eintraege: [{ name: 'B' }] }] });
  const thrower = () => { throw new Error('broken'); };
  assert.equal(V._formatMechanic({ parse: thrower })('x'), null);
  assert.equal(V._formatMechanic({ detect: thrower })('x'), false);
  assert.equal(V._formatMechanic({ detect: () => 'yes' })('x'), false, 'only a real true counts');
});

test('[Format code·Recipe] a product without iCalendar builds, opens a depot and does not offer the format', async () => {
  const all = ladeKern().V;
  await all.depotAnlegen('format-code-2026!');
  all.akteurSelbstErklaeren('Tester');
  all.sektorFeldSetzen('identity', 'familyName', 'MARK-KEPT');
  all.sektorFeldSetzen('identity', 'givenName', 'Anna');
  // A module of the person that uses the reader of the format that will be missing.
  const own = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-kalender', richtung: 'import', sektor: 'identity', label: 'Probe-Kalender',
    leser: 'ical@1', zuordnung: [{ feld: 'givenName', ziel: 'summary' }] };
  const d = all.getData();
  d.formatModule = [own];
  all.setData(d);
  const envelope = plain(await all.depotSerialisieren());

  const without = product({ formats: FORMATS.filter((f) => f !== 'icalendar') });
  const V = without.V;
  assert.equal(without.html.includes('BEGIN:VCALENDAR'), false, 'the code is not in the product');
  assert.equal(V.EXPORT_FORMAT_BY_ID['ics-vorsorge'], undefined);
  assert.ok(V.EXPORT_FORMAT_BY_ID['vcard-identitaet'], 'the other formats stay');
  assert.deepEqual(plain(V.FORMAT_MODUL_VERWORFEN), []);
  assert.equal(V.FORMAT_LESER['ical@1'], undefined);
  await V.depotLaden(envelope, 'format-code-2026!');
  assert.equal(V.feldRohwert('identity', 'givenName'), 'Anna');
  assert.equal(V.feldRohwert('identity', 'familyName'), 'MARK-KEPT');
  assert.deepEqual(plain(V.getData().formatModule), [own], 'the module of the person stays in the depot');
  assert.equal(V.importFormatErkennen('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:x\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n', 'identity'), null, 'a calendar file is not recognized, nothing is imported');
  const again = plain(await V.depotSerialisieren());
  await all.depotLaden(again, 'format-code-2026!');
  assert.deepEqual(plain(all.getData().formatModule), [own], 'and works again where the format is present');
  assert.throws(() => product({ formats: ['nobody'], load: false }), /the recipe names unknown formats: nobody/);
});

test('[Format code·Recipe] CSV and the XML stream come from formats/: without CSV a product offers none, without a reader that its module names nothing is built', () => {
  assert.deepEqual(['_csvZerlegen', 'csvStromLeser', 'xmlStromLeser', "'csv@1': Object", "'xml-strom@1': Object"].filter((name) => KERNEL.includes(name)), []);
  const V = product({ formats: FORMATS.filter((f) => f !== 'csv') }).V;
  assert.deepEqual([V.FORMAT_LESER['csv@1'], V.FORMAT_SCHREIBER['csv@1'], V.STROM_LESER['csv-strom@1']], [undefined, undefined, undefined]);
  const table = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-table', richtung: 'export', sektor: 'identity', label: 'Probe', schreiber: 'csv@1',
    zuordnung: [{ feld: 'givenName', ziel: 'vorname' }] };
  assert.equal(V.formatModulPruefen(table).gueltig, false, 'a module that names the writer is refused by name');
  assert.equal(ladeKern().V.formatModulPruefen(table).gueltig, true, 'red proof: with the format it is taken in');
  assert.throws(() => product({ formats: FORMATS.filter((f) => f !== 'xml-stream'), load: false }), /neither the kernel nor a format file provides, not built: xml-strom@1/);
});

/* Who names a format function of the kernel directly. Comments and texts do not count, neither do property names. */
const INSIDE_THE_FORMATS = new Set(['FORMAT_CALLS', 'FORMAT_MECHANIK', 'FORMAT_BAUSTEINE', 'FORMAT_LESER',
  '__vdOeffentlich', '_claimsObject']);
const BEHIND_THE_MECHANICS = [];
function directUses(kernel) {
  const table = /\nconst FORMAT_CALLS = Object\.freeze\(\{[\s\S]*?\n\}\);/.exec(kernel)[0];
  const functions = new Set([...table.matchAll(/^  "[^"]+": (\w+),/gm)].map((m) => m[1]).concat(BEHIND_THE_MECHANICS));
  const found = [];
  let owner = '', inComment = false;
  for (const line of kernel.split('\n')) {
    const start = /^(?:async )?function (\w+)|^(?:const|let|var|window\.)\s*(\w+)/.exec(line);
    if (start) owner = start[1] || start[2];
    let code = line;
    if (inComment) { const end = code.indexOf('*/'); if (end < 0) continue; code = code.slice(end + 2); inComment = false; }
    code = code.replace(/\/\*.*?\*\//g, '');
    const open = code.search(/(?:^|\s)\/\*/);
    if (open >= 0) { inComment = true; code = code.slice(0, open); }
    code = code.replace(/(?:^|\s)\/\/.*$/, '').replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/^(?:async )?function \w+/, '');
    for (const m of code.matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*/g)) if (functions.has(m[0]) && !INSIDE_THE_FORMATS.has(owner)) found.push(owner + ' -> ' + m[0]);
  }
  return { functions, found };
}

test('[Format code·Calls] outside the formats the kernel reaches a format function only by its name', () => {
  const { functions, found } = directUses(KERNEL);
  assert.deepEqual([...functions].sort(), ['countryCodesBack', 'countryCodesOut'], 'precondition: the table is read, and it names no other function of the kernel');
  for (const name of functions) assert.match(KERNEL, new RegExp('^(?:async )?function ' + name + '\\(', 'm'), name + ' exists');
  assert.deepEqual(found, []);
  for (const planted of ['countryCodesBack(t, u)', 'await countryCodesBack(t, u)', '[1].map(countryCodesBack)']) {
    assert.equal(directUses(KERNEL + '\nasync function planted(t, u) {\n  return ' + planted + ';\n}\n').found.length, 1, 'red proof: ' + planted);
  }
  // Every name that is called is a name that exists.
  const { V } = ladeKern();
  const called = [...new Set([...KERNEL.matchAll(/_formatFunction(?:If)?\('([^']+)'\)/g)].map((m) => m[1]))];
  // Calls by a role: the module names the format, the task exists there. No call names one of the two formats any more.
  const roles = JSON.parse(read('tools/format-module/zuordnung-format-angaben-modul.json')).zeilen['called-formats'];
  const byRole = [...KERNEL.matchAll(/_calledFormat\('([A-Za-z]+)', '([a-z-]+)'\)/g)].map((m) => roles[m[1]] + '.' + m[2]);
  assert.deepEqual(called, [], 'no call names a format');
  assert.ok(byRole.length > 40, 'precondition: calls are read');
  for (const name of byRole) assert.equal(typeof V._formatFunction(name), 'function', name);
  const named = (text) => [...text.matchAll(/_formatFunction(?:If)?\('((?:health-link|sd-jwt)\.[^']+)'\)/g)].map((m) => m[1]);
  assert.deepEqual(named(KERNEL), []);
  assert.deepEqual(named("  return _formatFunction('health-link.open')(jwe, key);\n"), ['health-link.open'], 'red proof');
});

test('[Format code·Roles] the module fills a role; without a format the call stops and no product is built', () => {
  const { kernelWithSettings } = require('./kernel-with-settings.js'), extra = { zusatzBindungen: ['_calledFormat'] };
  const call = (V) => V.__zusatz._calledFormat;
  const own = ladeKern(extra).V;
  assert.equal(call(own)('keyedLink', 'open'), own.FORMAT_CALLS['health-link.open']);
  assert.equal(call(own)('signedClaims', 'check-signature'), own.FORMAT_CALLS['sd-jwt.check-signature']);
  for (const role of ['nobody', '__proto__', 'constructor']) assert.throws(() => call(own)(role, 'check-signature'), /format-function-missing/, role);
  assert.throws(() => call(own)('keyedLink', 'check-signature'), /format-function-missing:health-link\.check-signature/, 'the format does not know the task');
  const without = kernelWithSettings((rows) => { delete rows['called-formats']; }, extra);
  assert.throws(() => call(without)('signedClaims', 'check-signature'), /format-function-missing/, 'a missing check never looks like a passed one');
  const build = (change) => {
    const modules = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
    change(modules.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen);
    return require('../tools/lib/produkt-text-erzeugen.js').produktTextErzeugen(require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'))), { modulauswahl: [],
      vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: modules });
  };
  assert.throws(() => build((rows) => { delete rows['called-formats'].signedClaims; }), /no format for the role signedClaims, not built/);
  assert.throws(() => build((rows) => { delete rows['called-formats']; }), /no format for the role [A-Za-z, ]+, not built/);
  assert.throws(() => build((rows) => { rows['called-formats'].signedClaims = 'sdjwt'; }), /no function sdjwt\.check-signature/, 'a misspelt name');
  assert.throws(() => build((rows) => { rows['called-formats'] = { document: 'document', keyedLink: 'sd-jwt', signedClaims: 'health-link' }; }), /no function .*health-link\.check-signature/, 'swapped roles');
  // An optional task counts as well: `document.profiles` finds the originals, and no other call would show that it is gone.
  assert.throws(() => build((rows) => { rows['called-formats'].document = 'documents'; }), /no function .*documents\.profiles/, 'the optional tasks are asked for too');
  // What a remote station may name: each list is filled, and no scope is wider than one task on one resource.
  for (const [change, says] of [[(r) => { r.signIn = []; }, /remote-station: signIn is empty, not built/], [(r) => { r.transport = 'mhd-iti-105'; }, /transport is empty/], [(r) => { delete r.scopes; }, /scopes is empty/],
    [(r) => { r.scope = r.scopes; delete r.scopes; }, /scope is unknown, scopes is empty/], [(r) => { r.scopes.push('system/*.*'); }, /scopes names system\/\*\.\*/], [(r) => { r.scopes = ['system/DocumentReference.*']; }, /scopes names/], [(r) => { r.signIn = [null]; }, /signIn names null/]]) {
    assert.throws(() => build((rows) => change(rows['remote-station'])), says);
  }
  assert.throws(() => build((rows) => { delete rows['remote-station']; }), /remote-station: signIn is empty, transport is empty, scopes is empty, not built/);
  assert.throws(() => build((rows) => { rows['called-formats'].signedClaims = ['sd-jwt']; }), /no format for the role signedClaims, not built/, 'a list is no name');
  // The person of an output (2026-12-24): the last name and the checked identifier hold the way shut, each with its reason.
  for (const change of [(p) => { delete p.familyName.reason; }, (p) => { delete p.number.reason; }, (p) => { p.displayName.name = 'yes'; }, (p) => { p.number.identifier = 1; }, (p) => { delete p.familyName; }]) {
    assert.throws(() => build((rows) => change(rows['kbv-pka'].documents.person)), /kbv-pka\.documents\.person/, String(change));
  }
});

test('[Format code·Calls] a missing function stops the call, and a missing check never looks like a passed one', () => {
  const { V } = ladeKern();
  for (const name of ['nobody.here', 'toString', '__proto__', 'constructor']) {
    assert.throws(() => V._formatFunction(name), (e) => e.message === 'format-function-missing:' + name, name);
    assert.equal(V._formatFunctionIf(name)('x'), null, name);
  }
  // Only outputs may be left out silently. The rest, above all the checks of an SD-JWT, is called by the strict way.
  // The record of the card is named by the module `card` (2026-12-23); these are the only calls whose name is not a role of the row `called-formats`.
  assert.deepEqual([...KERNEL.matchAll(/_formatFunctionIf\((?!')([^)]*)\)/g)].map((m) => m[1]).filter((a) => a !== 'name' && !a.startsWith("_eigenerWert(formatAngaben('called-formats'")).sort(), ['record.function', 'way.function']);
  const card = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'card-inhalt-modul.json'), 'utf8')).eintraege.ways;
  assert.equal(typeof V._formatFunction(card.record.function), 'function');
  const optional = [...new Set([...KERNEL.matchAll(/_calledFormatIf\('([A-Za-z]+)', '([a-z-]+)'\)/g)].map((m) => m[1] + '.' + m[2]).concat(card.record.function))].sort();
  assert.deepEqual(optional, ['document.profiles', 'document.read', 'document.signed', 'fhir-ips.emergency']);
  for (const task of ['check-signature', 'disclosures-bound', 'is-compact', 'holder-key']) assert.ok(KERNEL.includes("_calledFormat('signedClaims', '" + task + "')("), task);
  assert.ok(Object.isFrozen(V.FORMAT_CALLS));
  // The surface for browser probes carries no table of names: it would hand out decryption and the key of a place.
  const surface = KERNEL.slice(KERNEL.indexOf('window.__vdOeffentlich = {'));
  assert.ok(surface.includes('\n  documentLinkAddress,'), 'precondition: the surface is read');
  assert.doesNotMatch(surface, /^ {2}(?:_formatFunction(?:If)?|FORMAT_CALLS|KEYED_LINK\w*|SIGNED_CLAIMS\w*),/m);
});

test('[Format code·Calls] a format file cannot take the place of a function of the kernel', () => {
  const internal = (name) => "function format_sample(kernel) {\n  'use strict';\n  return Object.freeze({ internal: Object.freeze({ '" + name
    + "': Object.freeze({ original: () => ({ gueltig: true }) }) }) });\n}\n";
  assert.deepEqual(F.checkFormatFile('sample', internal('sample.own'), KERNEL), [], 'precondition: a name of its own passes');
  for (const name of ['sd-jwt.check-signature', 'sd-jwt.disclosures-bound', 'health-link.open', 'country-codes.out']) {
    assert.ok(F.checkFormatFile('sample', internal(name), KERNEL).includes(name + ' is also defined in the kernel'), name);
  }
  // The check of a signature (`fhir.signed` until 2026-12-23) comes from a format file itself: a second file with its name stops the build.
  const reader = read('formats/fhir-reader.js'), second = internal('document.signed');
  const build = (source) => F.insertFormatCode(KERNEL, withFiles({ 'formats/sample.js': source }, [entry('fhir-reader', reader), entry('sample', source)]));
  assert.doesNotThrow(() => build(internal('sample.own')), 'precondition: the two files build together');
  assert.throws(() => build(second), /internal document\.signed is defined by fhir-reader and sample, nothing is built/);
});

test('[Format code·Products] the four products carry every format file', () => {
  const { testProduktText } = require('./produkt-test-backen.js');
  for (const { slug } of VP.PRODUKTE) {
    const text = testProduktText(KERNEL, { slug });
    for (const id of FORMATS) assert.ok(text.includes('\nfunction ' + F.functionName(id) + '(kernel) {'), slug + ' ' + id);
  }
});

const COUPLING = { PROBEN: [
  { fuer: '[Format code·Summary] the writer of the patient summary gets only what this way out releases', diskriminante: marksHandedOver },
  { fuer: '[Summary export·Texts] without a text of its way out no summary goes out', diskriminante: summaryExportOpens },
] };
void COUPLING;
