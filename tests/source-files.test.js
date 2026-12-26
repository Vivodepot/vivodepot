'use strict';
/* Code that is not part of the core lives in its own files and is put in by the build (U2-ADR-146, addendum 2026-12-23). Held here:
   - the reader source has no code for files of earlier versions; the build puts migrations/reader-legacy.js into its place;
   - the build stops when the file is missing, changed, not listed, reaches for a name outside or when its place is damaged;
   - without the file the reader names the reason, shows the entries it knows by their present name and holds back what is sensitive or unknown.
   Red proof: each refusal is shown next to the same file that passes.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');
const S = require('../tools/lib/source-files.js');
const { sha256 } = require('../tools/lib/format-code.js');

const REPO = path.join(__dirname, '..');
const read = (file) => (fs.existsSync(path.join(REPO, file)) ? fs.readFileSync(path.join(REPO, file), 'utf8') : null);
const READER = read('vivodepot-lesen.html');
const FILE = 'migrations/reader-legacy.js';
const READ_KERNEL = () => read('vivodepot.html');
const plain = (x) => JSON.parse(JSON.stringify(x));
const sample = (body) => "function source_sample() {\n  'use strict';\n  const run = " + body + ';\n  return Object.freeze({ run });\n}\n';
const place = '/* SOURCE-FILE:BEGIN checks/sample.js — filled by the build. */\nconst SAMPLE = null;\n/* SOURCE-FILE:END */\n';
const reading = (source, listed = sha256(source)) => (file) => (file === S.LIST_FILE
  ? JSON.stringify({ modulTyp: 'sourceFiles', files: [{ path: 'checks/sample.js', sha256: listed }] }) : file === 'checks/sample.js' ? source : null);

test('[Source files] the reader source has no code for earlier versions, and the build puts the file in', () => {
  const marks = /_fold[A-Z]|vollmachtsGrundlage|patientenverf|\bschutzbefohlene\b/;
  assert.equal((marks.exec(READER) || [''])[0], '');
  assert.ok(marks.test(READER + '\nfunction _foldAgain() {}\n'), 'red proof: code that comes back is found');
  const built = S.insertSourceFiles(READER, read);
  assert.ok(built.includes('const READER_LEGACY = source_reader_legacy();'));
  assert.equal(S.insertSourceFiles(built, read), built, 'a filled reader passes unchanged');
  assert.deepEqual(S.readList(read(S.LIST_FILE)).map((f) => f.path).filter((p) => read(p) === null), [], 'every listed file exists');
  assert.deepEqual(Object.keys(ladeLesen().V.READER_LEGACY), ['namesFrom', 'complete', 'beforeRename', 'documentTypes']);
});

test('[Source files·Check] a file that reaches for the depot, crypto, the page, the network or eval stops the build', () => {
  const good = sample('(rows) => rows.length');
  assert.ok(S.insertSourceFiles(place, reading(good)).includes('const SAMPLE = source_sample();'), 'precondition: the harmless file passes');
  for (const [name, body] of Object.entries({ data: '() => data', crypto: '() => crypto.randomUUID()', document: '() => document.title', fetch: "() => fetch('x')",
    localStorage: '() => localStorage.length', eval: "() => eval('1')", globalThis: '() => globalThis', kernel: '() => kernel.anything()' })) {
    assert.throws(() => S.insertSourceFiles(place, reading(sample(body))), new RegExp('is refused, nothing is built[\\s\\S]*foreign name ' + name), name);
  }
  assert.throws(() => S.insertSourceFiles(place + 'const rows = 1;\n', reading(good)), /declares rows, a name of the kernel/);
  assert.throws(() => S.insertSourceFiles(place, reading(good.replace('Object.freeze({ run })', '{ run }'))), /does not return frozen functions/);
});

test('[Source files·Build] a missing, changed or unlisted file and a damaged place stop the build', () => {
  const good = sample('(rows) => rows.length');
  assert.throws(() => S.insertSourceFiles(place, reading(good, sha256('other'))), /has the checksum/);
  assert.throws(() => S.insertSourceFiles(place, (f) => (f === 'checks/sample.js' ? null : reading(good)(f))), /sample\.js is missing, nothing is built/);
  assert.throws(() => S.insertSourceFiles(place.replace('sample', 'other'), reading(good)), /does not name checks\/other\.js/);
  assert.throws(() => S.insertSourceFiles(place, () => null), /source-files\.json is missing/);
  assert.throws(() => S.insertSourceFiles(place + place.replace('SAMPLE', 'AGAIN'), reading(good)), /has two places/);
  assert.throws(() => S.insertSourceFiles(place.replace('= null', '= {}'), reading(good)), /is not readable, nothing is built/);
});

test('[Source files·Block] the rules of the request file go into the studio byte for byte; a missing, changed or unlisted block stops the build', () => {
  const RULES = 'tools/lib/herausgeber-form.js', STUDIO = read('vivodepot-studio.html'), source = read(RULES);
  const block = S.blockOf(source, 'HERAUSGEBER_FORM');
  const from = (file, text) => (f) => (f === file ? text : read(f));
  assert.equal(STUDIO.includes('==HERAUSGEBER_FORM:'), false, 'the studio source holds no copy');
  const built = S.insertSourceFiles(STUDIO, read);
  assert.equal(built.split(block).length, 2, 'exactly once, unchanged');
  assert.equal(S.insertSourceFiles(built, read), built, 'a filled studio passes unchanged');
  const changed = source.replace("'no-tax-id'", "'no-tax-iD'");
  assert.notEqual(changed, source);
  assert.throws(() => S.insertSourceFiles(STUDIO, from(RULES, changed)), /has the checksum/, 'red proof: one other byte');
  assert.throws(() => S.insertSourceFiles(STUDIO, from(RULES, null)), /herausgeber-form\.js is missing, nothing is built/);
  assert.throws(() => S.insertSourceFiles(STUDIO, from(RULES, source.replace('// ==HERAUSGEBER_FORM:END==', ''))), /does not hold the block/);
  assert.throws(() => S.insertSourceFiles(STUDIO, from(S.LIST_FILE, JSON.stringify({ ...JSON.parse(read(S.LIST_FILE)), blocks: [] }))), /does not name the block/);
  assert.throws(() => S.insertSourceFiles(STUDIO.replace('/* SOURCE-BLOCK:END */', ''), read), /not readable, nothing is built/);
});

test('[Source files·Block·Finished] a studio that goes out holds the block exactly once with the listed checksum (red proof: four cases)', () => {
  const { studioFertigen } = require('../tools/lib/studio-fertigen.js');
  const PLACE = /\/\* SOURCE-BLOCK:BEGIN [^\n]*\n\/\* SOURCE-BLOCK:END \*\/\n/;
  const STUDIO = read('vivodepot-studio.html'), place = PLACE.exec(STUDIO)[0];
  const list = read(S.LIST_FILE), block = S.blockOf(read('tools/lib/herausgeber-form.js'), 'HERAUSGEBER_FORM');
  const filled = STUDIO.replace(place, () => place.replace('/* SOURCE-BLOCK:END', () => block + '/* SOURCE-BLOCK:END'));
  const cases = {
    'place removed': [STUDIO.replace(place, ''), /does not hold the block HERAUSGEBER_FORM exactly once/],
    'place misspelt': [STUDIO.replace('SOURCE-BLOCK:BEGIN', 'SOURCE-BLOK:BEGIN'), /does not hold the block HERAUSGEBER_FORM exactly once/],
    'two places': [STUDIO.replace(place, place + place), /does not hold the block HERAUSGEBER_FORM exactly once/],
    'one character changed': [filled.replace("'no-tax-id'", "'no-tax-iD'"), /in the finished text has the checksum/],
  };
  for (const [name, [text, reason]] of Object.entries(cases)) {
    assert.notEqual(text, STUDIO, name);
    assert.throws(() => S.demandBlock(S.insertSourceFiles(text, read), 'HERAUSGEBER_FORM', list), reason, name);
  }
  assert.doesNotThrow(() => S.demandBlock(S.insertSourceFiles(STUDIO, read), 'HERAUSGEBER_FORM', list), 'counter check');
  assert.doesNotThrow(() => S.demandBlock(S.insertSourceFiles(filled, read), 'HERAUSGEBER_FORM', list), 'counter check: already filled');
  assert.throws(() => S.demandBlock(S.insertSourceFiles(STUDIO, read), 'HERAUSGEBER_FORM', JSON.stringify({ ...JSON.parse(list), blocks: [] })), /does not name the block/);
  /* The way out calls it: with the modules of this tree where they lie, the same four cases build no studio. The public state has no examples and stops earlier. */
  if (require('./helfer/studio-produkt-module.js').produktOrdner() !== path.join(REPO, 'tools')) return;
  assert.ok(studioFertigen(STUDIO, { pflicht: true }).includes(block));
  for (const [name, [text, reason]] of Object.entries(cases)) assert.throws(() => studioFertigen(text, { pflicht: true }), reason, name);
});

/* The reader as it would be without the file: its place is no longer a place, so the build leaves the constant null. */
const without = () => {
  const html = READER.replace('/* SOURCE-FILE:BEGIN ' + FILE, '/* ' + FILE);
  assert.notEqual(html, READER);
  return ladeLesen({ html }).V;
};
const OLD = { schemaVersion: 40, menschen: [], sektoren: {
  identitaet: { vorname: 'Hedwig', nachname: 'Muster' },
  vorsorge: { testament_vorhanden: 'ja', testament_ort: 'Schreibtisch' } } };

test('[Source files·Reader] without the file the reader names the reason and shows the entries it knows by their present name', () => {
  const V = without();
  const depot = V._foldVollmachtenLesen(plain(OLD));
  assert.deepEqual(plain(depot.sektoren), OLD.sektoren, 'the file stays as it is');
  V.setData(depot);
  for (const [area, fields] of Object.entries(OLD.sektoren)) {
    const html = V.sektorHTML(area);
    assert.ok(html.includes(V.escapeHTML(V.STRINGS.earlierFileNotConverted)), area + ': the reason is there');
    assert.ok(!html.includes(V.escapeHTML(V.STRINGS.bereichNichtAngewandtText)), area + ': it does not blame an extension');
    for (const [id, value] of Object.entries(fields)) {
      assert.ok(html.includes(id), area + '.' + id + ' is named');
      assert.equal(html.includes('>' + value + '<'), area === 'identitaet', area + '.' + id + ': shown only when its present name is known');
    }
    assert.ok(V.sidebarHTML().includes(area), area + ' is in the navigation');
  }
  assert.equal(V.STRINGS.earlierFileNotConverted, JSON.parse(read('tools/lese-textsatz-de-modul.json')).texte.earlierFileNotConverted, 'the reason comes from the language module');
  const { V: whole } = ladeLesen();
  assert.equal(whole._foldVollmachtenLesen(plain(OLD)).sektoren.identity.givenName, 'Hedwig', 'counter-check: with the file it is converted');
});

test('[Source files·Reader] without the file a sensitive field stays held back under its earlier name', () => {
  const V = without();
  const rows = Object.values(JSON.parse(read('tools/inhalt-module/kennungs-zuordnung-inhalt-modul.json')).eintraege);   // the module the reader is built with
  const sensitive = new Set(V.SEKTOREN.flatMap((a) => a.sektionen.flatMap((s) => s.felder.filter((f) => f.sensibel).map((f) => a.id + '.' + f.id))));
  const renamed = rows.filter((m) => !m.istUnterfeld && sensitive.has(m.kennungNeu) && m.kennungAlt !== m.kennungNeu);
  assert.ok(renamed.length > 0, 'precondition: a sensitive field was renamed');
  for (const m of renamed) {
    const [area, id] = m.kennungAlt.split('.');
    V.setData(V._foldVollmachtenLesen({ schemaVersion: 40, menschen: [], sektoren: { [area]: { [id]: 'Geheimwort' } } }));
    const html = V.sektorHTML(area);
    assert.ok(html.includes(id), m.kennungAlt);
    assert.ok(!html.includes('Geheimwort'), m.kennungAlt + ' is held back');
  }
});

test('[Source files·Reader legacy] a document type that is a word of the language is kept', () => {
  const { V } = ladeLesen();
  const depot = V._foldVollmachtenLesen({ schemaVersion: 80, menschen: [], sektoren: {}, dokumente: [{ id: 'a', typ: 'constructor' }, { id: 'b', typ: 'reisepass' }] });
  assert.deepEqual(plain(depot.dokumente.map((d) => d.typ)), ['constructor', 'passport']);
});

test('[Source files·Reader legacy] every name comes from the module: another module works without a change of code, an incomplete one converts nothing', () => {
  const { V } = ladeLesen();
  const legacy = V.READER_LEGACY;
  const entriesOf = (name) => JSON.parse(read(name)).eintraege;
  const module = plain(legacy.namesFrom(entriesOf('tools/inhalt-module/altbestand-stufen-inhalt-modul.json'), entriesOf('tools/lese-altbestand-modul.json'),
    entriesOf('tools/inhalt-module/dokumenttypen-frueher-inhalt-modul.json').schema86));
  const file = () => ({ schemaVersion: 40, menschen: [], sektoren: { provincia: { poder_persona: 'Eva', poder_clase: ['banco', 'casa'], poder_dado: 'si' } } });
  const invented = Object.assign(plain(module), { yes: 'si', provision: { area: 'provincia', list: 'instrumentos', typeField: 'clase', type: 'poder', formerList: 'poderes',
    person: 'persona', heirs: 'herederos', registerNumber: 'registro', gate: 'poder_dado', certifier: 'notaria', certifierAs: 'lugar',
    flatRows: [{ kinds: 'poder_clase', kindAs: 'asunto', fields: { persona: 'poder_persona' } }] } });
  const tables = (entries) => ({ entries, documentTypes84: {}, documentTypes86: {} });
  assert.equal(legacy.complete(invented), true);
  assert.deepEqual(plain(legacy.beforeRename(file(), tables(invented)).sektoren), { provincia: { instrumentos: [
    { asunto: 'banco', persona: [{ ref: '', override: 'Eva' }], clase: 'poder' }, { asunto: 'casa', persona: [{ ref: '', override: 'Eva' }], clase: 'poder' }] } });
  assert.deepEqual(plain(legacy.beforeRename(file(), tables(module)).sektoren), file().sektoren, 'counter-check: the present module does not know these names');
  assert.equal(legacy.complete(module), true);
  /* The wording of a differing entry comes from the module too. Without it the file is not converted; braces in an entry stay as they are. */
  const rule = module.kiZeile, id = rule.praefix + 'zweck';
  const differing = (note) => { const entries = Object.assign(plain(module), { note }); const d = { schemaVersion: 39, menschen: [], sektoren: { [rule.von]: { [id]: 'New {label}' },
    [rule.nach]: { [rule.liste]: [{ id: 'r1', [module.provision.typeField]: rule.typ, [id]: 'Old' }] } } };
    return plain(legacy.beforeRename(d, { ...tables(entries), aside: () => {}, label: () => 'Purpose', fill: (text, parts) => text.replace(/\{(\w+)\}/g, (_, part) => parts[part]) })).sektoren[rule.nach][rule.liste].find((r) => r.id === 'r1')[rule.remark]; };
  assert.equal(differing(module.note), 'Purpose: „New {label}“');
  assert.equal(differing({ ...module.note, differing: '{text} ({label})' }), 'New {label} (Purpose)');
  assert.equal(legacy.complete(Object.assign(plain(module), { note: { area: module.note.area, field: module.note.field } })), false, 'without the wording nothing is converted');
  let checked = 0;
  for (const group of Object.keys(module).filter((k) => k !== 'auswahlform')) {
    const without = plain(module); delete without[group];
    assert.equal(legacy.complete(without), false, group + ' is missing');
    if (Array.isArray(module[group]) || typeof module[group] !== 'object' || group === 'kiZeile') continue;
    for (const name of Object.keys(module[group])) { const less = plain(module); delete less[group][name]; assert.equal(legacy.complete(less), false, group + '.' + name); checked += 1; }
  }
  assert.ok(checked > 10, 'the names were tried one by one');
});

test('[Source files·Check of documents] app and studio have one place each, and the build puts the same check into both', () => {
  const file = 'checks/fhir-structure-check.js';
  assert.ok(S.insertSourceFiles(READ_KERNEL(), read).includes('const UNIT_CHECK = source_unit_check();'), 'the check of units goes into the kernel');
  for (const name of ['vivodepot.html', 'vivodepot-studio.html']) {
    const source = read(name);
    assert.equal(source.split('SOURCE-FILE:BEGIN ' + file).length, 2, name);
    const built = S.insertSourceFiles(source, read);
    assert.ok(built.includes('const DOCUMENT_CHECK = source_fhir_structure_check();') && built.includes(read(file).trim()), name);
  }
});

test('[Source files·Services] the files that hold a standard are listed one by one, unchanged, and name it', () => {
  S.checkServiceFiles(read);
  assert.deepEqual(S.readServiceList(read(S.SERVICE_LIST_FILE)).map((f) => f.path),
    ['abholen/abholen-daten.js', 'abholen/smart-patient.js', 'pod/chiffrat-pruefen.js', 'pod/lws-form.js', 'pod/lws.js', 'pod/solid-oidc.js', 'pod/solid-speicher.js', 'share/austausch/gegenstelle.js', 'share/austausch/smart-backend.js']);
  // The general files of the services take the type from there.
  for (const file of ['abholen/abholen.js', 'share/austausch/bruecke.js', 'pod/bruecke.js']) assert.doesNotMatch(read(file), /application\/(fhir|ld|lws)\+json/, file);
  for (const file of ['pod/bruecke.js', 'pod/aussenablage.js']) assert.doesNotMatch(read(file).replace(/\/\*[\s\S]*?\*\//g, ''), /text\/turtle|acl:|foaf|ldp:|pim|storageDescription|application\/jose|leftOperand/, file);
  const good = "'use strict';\n/* A service.\n   Standard: Example 1.0 */\n";
  const list = (...files) => JSON.stringify({ modulTyp: 'serviceFiles', files });
  const entry = (path, source) => ({ path, sha256: sha256(source) });
  const from = (raw, source) => (file) => (file === S.SERVICE_LIST_FILE ? raw : source);
  S.checkServiceFiles(from(list(entry('pod/a.js', good)), good));
  // Red proof: missing, changed, without a standard, outside the services, twice, out of order.
  assert.throws(() => S.checkServiceFiles(from(null, good)), /service-files\.json is missing/);
  assert.throws(() => S.checkServiceFiles(from(list(entry('pod/a.js', good)), null)), /pod\/a\.js is missing/);
  assert.throws(() => S.checkServiceFiles(from(list(entry('pod/a.js', good)), good + ' ')), /has the checksum/);
  const none = good.replace('Standard: ', 'After ');
  assert.throws(() => S.checkServiceFiles(from(list(entry('pod/a.js', none)), none)), /names no standard/);
  assert.throws(() => S.checkServiceFiles(from(list(entry('tools/a.js', good)), good)), /without path or sha256/);
  assert.throws(() => S.checkServiceFiles(from(list(entry('pod/a.js', good), entry('pod/a.js', good)), good)), /listed twice or not in order/);
  assert.throws(() => S.checkServiceFiles(from(list(entry('pod/b.js', good), entry('pod/a.js', good)), good)), /listed twice or not in order/);
});
