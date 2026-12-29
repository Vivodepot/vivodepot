'use strict';
/* The store of the built test products (tests/product-store.js): the text from it is byte by byte the one a process builds itself, it counts for exactly its
   inputs, only the start of the run fills it, and a test that bends the build in its own memory builds itself.
   Rot-Beweis: one byte changed in a module, in a build tool or in the stored text, one more name in a listed folder, a build tool or a reading function
   bent in memory: no entry. A text changed during the run is named at its end. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const S = { ...require('./product-store.js'), ...require('./product-store-start.js') };
const B = require('./produkt-test-backen.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
const { istOeffentlich } = require('./helfer/nur-privat.js');

const REPO = path.join(__dirname, '..');
const RUN = fs.mkdtempSync(path.join(os.tmpdir(), 'product-store-test-'));
after(() => fs.rmSync(RUN, { recursive: true, force: true }));
const KERNEL = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const OTHER = PRODUKTE[PRODUKTE.length - 1].slug;   // a second product besides the first; from the list, so that it exists in every edition

/* The environment of the start of a run: not a test process, no store, nothing bent. */
const startEnv = () => {
  const env = { ...process.env };
  for (const name of [...S.OWN_BUILD, S.PLACE, S.LIST_CHECKSUM, 'NODE_TEST_CONTEXT', 'VD_TEST_PRODUKT']) delete env[name];
  return env;
};
const saidAtStart = [];   // caught, so that the log of the run around this test does not name a store that is not its own
const begun = S.begin(RUN, { env: startEnv(), say: (line) => saidAtStart.push(line) });
after(() => { S.end(begun); });
const list = () => JSON.parse(fs.readFileSync(path.join(begun.dir, S.LIST), 'utf8'));
const fetch = (key, more) => S.fetch(key, { from: begun, functions: S.readingFunctions(), ...more });

/* What this process builds itself, without the store. */
const own = { libraries: B.mitBibliothekenGemerkt(KERNEL) };
own.lists = B.listenFuellenGemerkt(own.libraries);
own.products = Object.fromEntries(PRODUKTE.map(({ slug }) => [slug, B.testProduktText(own.lists, { slug })]));

/* A process that loads the kernel under the store, as a test file does; `bend` runs before the kernel is loaded, in strict mode: a change that a
   frozen table does not take is an error, not a proof. */
function child(bend = '', { env = {}, file = 'some.test.js', load = 'ladeKern()' } = {}) {
  const at = path.join(fs.mkdtempSync(path.join(RUN, 'child-')), file);
  const code = "'use strict';\n" + 'const from = (p) => require(' + JSON.stringify(REPO) + " + '/' + p);\n" + "from('tests/node-functions-at-start.js').markClean();\n" + bend
    + "\nconst B = from('tests/produkt-test-backen.js'); const k = from('tests/load-kern.js')." + load + ";\n"
    + 'process.stdout.write(JSON.stringify({ own: [B.vorbereitungsZaehler(), B.backZaehler()], works: !!k.V }));\n';
  fs.writeFileSync(at, code);
  return new Promise((done, fail) => {
    const p = spawn(process.execPath, [at], { cwd: REPO, env: { ...startEnv(), ...begun.env, ...env } });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (status) => (status === 0 ? done(JSON.parse(out)) : fail(new Error(err.slice(-900)))));
  });
}

test('[Product store] every stored text is byte by byte the one of this process, for every product', () => {
  assert.ok(begun, 'the build of the store went through');
  const texts = [own.libraries, own.lists, ...Object.values(own.products)];
  const count = Object.keys(own.products).length;
  if (istOeffentlich()) assert.ok(count >= 2, 'the public edition builds fewer products'); else assert.equal(count, 4);
  assert.deepEqual(Object.values(list().entries).map((e) => e.sha256).sort(), [...new Set(texts.map(S.sha256))].sort());
  assert.equal(fetch(S.keyOf('bibliotheken', [KERNEL])).text, own.libraries);
  assert.equal(fetch(S.keyOf('listen', [own.libraries])).text, own.lists);
});

test('[Product store] the store of the run that this test belongs to holds the same texts; without a store every process builds itself', () => {
  if (!process.env[S.PLACE] || process.env[S.PLACE] === 'off') { assert.equal(S.store(process.env, 'some.test.js'), null); return; }
  const from = { dir: process.env[S.PLACE], list: process.env[S.LIST_CHECKSUM] };
  assert.deepEqual(S.deviating(from, { kernel: KERNEL, ...own }), []);
});

test('[Product store] a test process that loads the kernel builds nothing itself, two at once and for each product', async () => {
  const results = await Promise.all([child(), child(), child('', { load: 'ladeKern({ produkt: ' + JSON.stringify(OTHER) + ' })' })]);
  for (const r of results) assert.deepEqual(r, { own: [0, 0], works: true });
});

test('[Product store] what a test bends in its own memory stays visible: it builds itself', async () => {
  const bends = {
    'a function of a build tool': "const F = from('tools/lib/format-code.js'); const kept = F.insertFormatCode; F.insertFormatCode = (...a) => kept(...a);",
    'a table of a build tool': "from('tools/lib/vier-produkte.js').ZUSCHNITT_KENNUNG.bent = true;",
    'a build tool replaced in the cache': "const at = require.resolve(" + JSON.stringify(path.join(REPO, 'tools/lib/csp-nach-bau.js')) + "); const real = require(at); require.cache[at].exports = { ...real, cspNachBau: (t) => real.cspNachBau(t) };",
    'the reading of files': "const fs = require('node:fs'); const kept = fs.readFileSync; fs.readFileSync = function (...a) { return kept.apply(this, a); };",
    'the loading of modules': "const M = require('node:module'); const kept = M._load; M._load = function (...a) { return kept.apply(this, a); };",
    'a function of lists': 'const kept = Array.prototype.map; Array.prototype.map = function (...a) { return kept.apply(this, a); };',
    'a function of texts': 'const kept = String.prototype.trim; String.prototype.trim = function () { return kept.call(this); };',
  };
  const names = Object.keys(bends);
  const results = [];
  for (const name of names) results.push(await child(bends[name]));   // one after the other: each builds
  names.forEach((name, i) => { assert.ok(results[i].own.every((n) => n > 0), 'red proof: ' + name + ' ' + JSON.stringify(results[i])); });
});

test('[Product store] without the mark from before the first line, no entry', () => {
  assert.equal(S.untouched([], { functions: null }), false);
  assert.equal(S.untouched([], { functions: S.readingFunctions() }), true, 'precondition');
});

test('[Product store] the tests of the build and of the self-admission lock build themselves', async () => {
  // The tests of the lock do not stand in every version of the repository, their cases do (tests/helfer).
  const names = [__dirname, path.join(__dirname, 'helfer')].flatMap((dir) => fs.readdirSync(dir));
  for (const pattern of S.BUILDS_ITSELF) {
    const matching = names.filter((name) => pattern.test(name));
    assert.ok(matching.length || istOeffentlich(), String(pattern) + ' names a file');   // some of these tests are withheld from the public edition
    for (const name of matching) assert.equal(S.store(begun.env, '/x/' + name), null, name);
  }
  assert.ok((await child('', { file: 'selbst-einlass-sperre-x.test.js' })).own.every((n) => n > 0));
});

test('[Product store] a test process cannot fill the store: neither the start nor an entry of its own', () => {
  assert.throws(() => S.begin(RUN, { env: { ...startEnv(), NODE_TEST_CONTEXT: 'child-v8' } }), /never a test process/);
  const key = S.keyOf('bibliotheken', ['a kernel of its own']);
  const at = path.join(begun.dir, S.LIST), whole = fs.readFileSync(at), changed = list();
  changed.entries[key] = Object.values(changed.entries)[0];
  try {
    fs.chmodSync(at, 0o600); fs.writeFileSync(at, JSON.stringify(changed));
    assert.equal(fetch(key), null, 'red proof: a list that is not the one of the start');
    assert.equal(fetch(S.keyOf('bibliotheken', [KERNEL])), null, 'and nothing else from it counts either');
  } finally { fs.writeFileSync(at, whole); fs.chmodSync(at, 0o400); }
  assert.ok(fetch(S.keyOf('bibliotheken', [KERNEL])), 'the list of the start counts again');
});

test('[Product store] another input text, or one byte changed in the stored text: no entry', () => {
  const key = S.keyOf('bibliotheken', [KERNEL]);
  assert.equal(fetch(S.keyOf('bibliotheken', [KERNEL + ' '])), null, 'red proof: another kernel');
  const file = path.join(begun.dir, list().entries[key].file), whole = fs.readFileSync(file), changed = Buffer.from(whole);
  changed[1000] ^= 1;
  try { fs.chmodSync(file, 0o600); fs.writeFileSync(file, changed); assert.equal(fetch(key), null, 'red proof: the stored text was changed'); } finally { fs.writeFileSync(file, whole); fs.chmodSync(file, 0o400); }
  assert.ok(fetch(key), 'the unchanged text counts again');
});

test('[Product store] one byte changed in a module or a build tool, a file gone, one more name in a listed folder: no entry', () => {
  const key = S.keyOf('bibliotheken', [KERNEL]), { files } = list();
  const root = fs.mkdtempSync(path.join(RUN, 'root-'));
  for (const [file, state] of files) {
    if (state === null || path.isAbsolute(file)) continue;
    const from = path.join(REPO, file), to = path.join(root, file);
    if (fs.statSync(from).isDirectory()) fs.mkdirSync(to, { recursive: true });
    else { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); }
  }
  for (const [folder, , listed] of files) {   // a listed folder counts by its names
    if (!listed || path.isAbsolute(folder)) continue;
    for (const name of fs.readdirSync(path.join(REPO, folder))) if (!fs.existsSync(path.join(root, folder, name))) fs.writeFileSync(path.join(root, folder, name), '');
  }
  const found = () => fetch(key, { root });
  assert.ok(found(), 'precondition: the unchanged copy counts');
  const named = files.map(([file]) => file);
  const cases = ['tools/lib/format-code.js', 'tools/lib/produkt-text-erzeugen.js', 'tools/lib/csp-nach-bau.js', 'tests/produkt-test-backen.js', 'tests/load-issuer.js', 'vivodepot-vc-issuer.html',
    named.find((f) => f.startsWith('formats/')), named.find((f) => f.startsWith('bibliotheken/')), named.find((f) => /textsatz-de-modul\.json$/.test(f))];
  for (const file of cases) {
    assert.ok(named.includes(file), 'the build notes ' + file);
    const at = path.join(root, file), whole = fs.readFileSync(at), changed = Buffer.from(whole);
    changed[changed.length - 2] ^= 1;
    fs.writeFileSync(at, changed); assert.equal(found(), null, 'red proof: one byte in ' + file);
    fs.rmSync(at); assert.equal(found(), null, 'red proof: without ' + file);
    fs.writeFileSync(at, whole); assert.ok(found(), file + ' is back');
  }
  const folder = files.find(([file, , listed]) => listed && !path.isAbsolute(file))[0];
  fs.writeFileSync(path.join(root, folder, 'one-more.json'), '{}');
  assert.equal(found(), null, 'red proof: one more name in ' + folder);
});

test('[Product store] a run without a store, or a setting that changes or records what the build reads: every process builds itself', () => {
  assert.equal(S.store({}, 'x.test.js'), null);
  assert.ok(S.store(begun.env, 'x.test.js'), 'precondition');
  for (const name of S.OWN_BUILD) {
    assert.equal(S.store({ ...begun.env, [name]: '1' }, 'x.test.js'), null, name);
    assert.equal(S.begin(RUN, { env: { ...startEnv(), [name]: '1' } }), null, name);
  }
  assert.equal(S.begin(RUN, { env: { ...startEnv(), [S.PLACE]: 'off' } }), null);
});

test('[Product store] at the end every checksum is computed again, and what deviates is named', () => {
  const small = () => {
    const dir = fs.mkdtempSync(path.join(RUN, 'end-'));
    fs.writeFileSync(path.join(dir, 'a.txt'), 'text');
    const bytes = JSON.stringify({ files: [], tools: [], entries: { k: { file: 'a.txt', sha256: S.sha256('text'), read: [] } } });
    fs.writeFileSync(path.join(dir, S.LIST), bytes);
    return { dir, list: S.sha256(bytes) };
  };
  const whole = small();
  assert.deepEqual(S.end(whole), []);
  assert.equal(fs.existsSync(whole.dir), false, 'the folder is gone');
  const changed = small(); fs.writeFileSync(path.join(changed.dir, 'a.txt'), 'tex_');
  assert.deepEqual(S.end(changed), ['a.txt was changed'], 'red proof');
  const missing = small(); fs.rmSync(path.join(missing.dir, 'a.txt'));
  assert.deepEqual(S.end(missing), ['a.txt is missing'], 'red proof');
  const added = small(); fs.writeFileSync(path.join(added.dir, 'b.txt'), '');
  assert.deepEqual(S.end(added), ['b.txt was added'], 'red proof');
  const other = small(); fs.writeFileSync(path.join(other.dir, S.LIST), '{}');
  assert.deepEqual(S.end(other), [S.LIST + ' is missing or was changed'], 'red proof');
  assert.deepEqual(S.end(null), []);
});

/* A copy of the store with one stored text changed, list and checksum recomputed: a store that is whole in itself and wrong. */
function wrongStore(want) {
  const dir = fs.mkdtempSync(path.join(RUN, 'wrong-')), l = list();
  for (const [key, e] of Object.entries(l.entries)) {
    let text = fs.readFileSync(path.join(begun.dir, e.file), 'utf8');
    if (text === want) { text += '\n<!-- one more line -->'; l.entries[key] = { ...e, sha256: S.sha256(text) }; }
    fs.writeFileSync(path.join(dir, e.file), text);
  }
  const bytes = JSON.stringify(l);
  fs.writeFileSync(path.join(dir, S.LIST), bytes);
  return { dir, list: S.sha256(bytes) };
}

test('[Product store] the counter-proof of a piece: green with both lines; a store that is whole in itself but wrong is red', () => {
  const said = [];
  const say = (line) => said.push(line);
  assert.equal(S.prove(begun, { env: startEnv(), say }), true);
  assert.deepEqual(saidAtStart, [S.STORE_LINE + begun.list.slice(0, 12)], 'the start names the store, also when nobody asks for the proof');
  assert.deepEqual(said, [S.PROOF_LINE + begun.list.slice(0, 12)]);
  for (const [name, want] of [['listen', own.lists], [OTHER, own.products[OTHER]]]) assert.deepEqual(S.deviating(wrongStore(want), { kernel: KERNEL, ...own }), [name], 'red proof');
  said.length = 0;
  const wrong = wrongStore(own.products[OTHER]);
  assert.equal(S.prove(wrong, { env: startEnv(), say }), false, 'red proof');
  assert.equal(said.length, 1);
  assert.match(said[0], /RED: the counter-proof failed: /);
  assert.ok(said[0].includes(OTHER), said[0]);
  assert.equal(S.prove({ dir: path.join(RUN, 'nowhere'), list: '0'.repeat(64) }, { env: startEnv(), say }), false, 'red proof: no store there');
});

test('[Product store] the start of a run: a list of files gets the counter-proof before the first test, the whole suite carries it as a test', () => {
  const repo = fs.mkdtempSync(path.join(RUN, 'start-')), log = path.join(repo, 'order.txt');
  fs.mkdirSync(path.join(repo, 'tests'));
  fs.writeFileSync(path.join(repo, 'tests', 'product-store-start.js'), 'const note = (t) => require("node:fs").appendFileSync(' + JSON.stringify(log) + ', t + " ");\n'
    + 'module.exports = { begin: () => { note("build"); return { env: {} }; }, prove: () => { note("proof"); return process.env.PROOF_RESULT !== "red"; }, end: () => { note("end"); return []; } };\n');
  fs.writeFileSync(path.join(repo, 'run.js'), 'require("node:fs").appendFileSync(' + JSON.stringify(log) + ', "tests ");\n');
  const start = (files, more = {}) => {
    fs.writeFileSync(log, '');
    const env = { ...startEnv(), ...more };
    delete env.VD_HOOK_SPERRE_JE_PID;   // the mark of a test process: under it the start keeps no store
    const command = [process.execPath, path.join(repo, 'run.js'), '--test', ...files];
    const code = 'process.exit(require(' + JSON.stringify(path.join(REPO, 'tools/geteilte-git-config-wache.js')) + ').bewachterLauf(' + JSON.stringify(command)
      + ', { repo: ' + JSON.stringify(repo) + ', temp: true, ablage: true, tempBasis: ' + JSON.stringify(repo) + ' }))';
    const r = require('node:child_process').spawnSync(process.execPath, ['-e', code], { cwd: repo, env, encoding: 'utf8' });
    return [r.status, fs.readFileSync(log, 'utf8').trim()];
  };
  assert.deepEqual(start(['tests/a.test.js', 'tests/b.test.js']), [0, 'build proof tests end']);
  assert.deepEqual(start(['tests/a.test.js'], { PROOF_RESULT: 'red' }), [1, 'build proof end'], 'red proof: no test after a red counter-proof');
  assert.deepEqual(start(['tests/**/*.test.js']), [0, 'build tests end']);
});
