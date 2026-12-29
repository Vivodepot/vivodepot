'use strict';
/* The store of the built test products: the start of a test run fills it, proves it and takes it away (2026-12-27). What holds is written in
   tests/product-store.js, the part that the test processes read with. This part starts processes without the shell of the test run
   (tools/lib/test-lauf.js); the tools that sign and deliver must not reach that shell, so nothing that they load may load this file.
   Test: tests/product-store.test.js; that they do not reach it: tests/test-lauf.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const { FS_READS } = require('./node-functions-at-start.js');
const { PLACE, LIST_CHECKSUM, LIST, OWN_BUILD, readingFunctions, shapeOf, readList, keyOf, stateOf, fetch, sha256 } = require('./product-store.js');

const REPO = path.join(__dirname, '..');
const READER = require.resolve('./product-store.js');

/* ── The start of the run ────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */

/* Builds the four products in a process of its own into a new folder under `parent`. Returns { dir, list, env }, or null: then every process builds itself.
   A build that fails says so and stops nothing: the tests show it. */
function begin(parent, { env = process.env, say = (line) => console.error(line) } = {}) {
  if (env.NODE_TEST_CONTEXT) throw new Error('product store: only the start of a test run fills it, never a test process.');
  if (env[PLACE] === 'off' || OWN_BUILD.some((name) => env[name])) return null;
  const dir = fs.mkdtempSync(path.join(parent, 'product-store-'));   // rights: the own user only
  const own = require('../tools/lib/test-lauf.js').ohneLaufPreloads(env);
  for (const name of [PLACE, LIST_CHECKSUM, 'VD_TEST_PRODUKT']) delete own[name];
  const r = require('node:child_process').spawnSync(process.execPath, [__filename, dir], { env: own, encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) {
    say('[product-store] the build failed, every test process builds itself: ' + String(r.stderr || r.error || '').trim().split('\n').slice(0, 4).join(' | '));
    fs.rmSync(dir, { recursive: true, force: true });
    return null;
  }
  const list = sha256(fs.readFileSync(path.join(dir, LIST)));
  for (const name of fs.readdirSync(dir)) fs.chmodSync(path.join(dir, name), 0o400);
  say(STORE_LINE + list.slice(0, 12));   // from here on the log owes the line of the counter-proof, whoever calls it
  return { dir, list, env: { [PLACE]: dir, [LIST_CHECKSUM]: list } };
}

/* The counter-proof of a device: a process of its own, without the store, builds everything itself and compares it byte by byte with what is stored. A run
   over the whole suite carries it as a test (tests/product-store.test.js); a piece of the suite may lack that file, so there it is a step before the first
   test. True only with a comparison that went through. begin() names the store in the log, this names its proof; the push gate takes no piece with the first line
   and without the second. */
function prove(begun, { env = process.env, say = (line) => console.error(line) } = {}) {
  const own = require('../tools/lib/test-lauf.js').ohneLaufPreloads(env);
  for (const name of [PLACE, LIST_CHECKSUM, 'VD_TEST_PRODUKT', 'NODE_TEST_CONTEXT']) delete own[name];
  const short = begun.list.slice(0, 12);
  const r = require('node:child_process').spawnSync(process.execPath, [__filename, PROVE, begun.dir, begun.list], { env: own, encoding: 'utf8', timeout: 240000 });
  if (r.status === 0) { say(PROOF_LINE + short); return true; }
  say('[product-store] RED: the counter-proof failed: ' + String(r.stderr || r.error || 'exit ' + r.status).trim().split('\n').slice(0, 4).join(' | '));
  return false;
}
const STORE_LINE = '[product-store] store ', PROOF_LINE = '[product-store] counter-proof green ', PROVE = '--prove';

/* What this process builds itself, without the store. */
function ownTexts(kernel) {
  const B = require('./produkt-test-backen.js');
  const libraries = B.mitBibliothekenGemerkt(kernel), lists = B.listenFuellenGemerkt(libraries);
  const products = Object.fromEntries(require('../tools/lib/vier-produkte.js').PRODUKTE.map(({ slug }) => [slug, B.testProduktText(lists, { slug })]));
  return { kernel, libraries, lists, products };
}
/* The names of the steps whose stored text is not the one in `own`; empty when all are the same. */
function deviating(from, own) {
  const list = readList(from);
  if (!list) return [LIST + ' is missing or was changed'];
  const found = [];
  for (const [step, text, want] of [['bibliotheken', own.kernel, own.libraries], ['listen', own.libraries, own.lists]]) {
    const entry = fetch(keyOf(step, [text]), { from, functions: readingFunctions() });
    if (!entry || entry.text !== want) found.push(step);
  }
  const stored = Object.values(list.entries).map((e) => { try { return sha256(fs.readFileSync(path.join(from.dir, e.file))); } catch (e2) { return null; } });
  for (const [slug, text] of Object.entries(own.products)) if (!stored.includes(sha256(text))) found.push(slug);
  return found;
}

/* After the last test: every checksum again, then the folder goes. Returns what deviates; anything there makes the run red. */
function end(begun) {
  if (!begun) return [];
  const found = [];
  const list = readList(begun);
  if (!list) found.push(LIST + ' is missing or was changed');
  else {
    const known = new Set([LIST]);
    for (const entry of Object.values(list.entries)) {
      known.add(entry.file);
      let now = null; try { now = sha256(fs.readFileSync(path.join(begun.dir, entry.file))); } catch (e) { /* missing */ }
      if (now !== entry.sha256) found.push(entry.file + (now ? ' was changed' : ' is missing'));
    }
    for (const name of fs.readdirSync(begun.dir)) if (!known.has(name)) found.push(name + ' was added');
  }
  try { fs.rmSync(begun.dir, { recursive: true, force: true }); } catch (e) { /* the folder of the run goes with it */ }
  return found;
}

/* Runs in the process of its own. Every read goes through `fs`, so it is noted there; the code that was loaded stands in require.cache. */
function build(dir) {
  const seen = new Map();   // path → whether the build listed it as a folder
  const note = (file, listed) => { const full = path.resolve(file); seen.set(full, listed || seen.get(full) === true); };
  for (const name of FS_READS) {
    const original = fs[name];
    fs[name] = Object.assign(function (file, ...rest) { if (typeof file === 'string') note(file, name === 'readdirSync'); return original.call(this, file, ...rest); }, original);
  }
  const B = require('./produkt-test-backen.js');
  const entries = {};
  B.standardProduktSchritte((key, text, read) => {
    if (entries[key]) return;
    if (Buffer.from(text).toString('utf8') !== text) return;   // a text that a file cannot hold unchanged is not stored
    const file = key.slice(0, 24) + '.txt';
    fs.writeFileSync(path.join(dir, file), text, { mode: 0o600 });
    entries[key] = { file, sha256: sha256(text), read };
  });
  const inside = (file) => { const rel = path.relative(REPO, file); return rel.startsWith('..') ? file : rel; };
  const tools = Object.keys(require.cache).filter((file) => file !== __filename && file !== READER).map((file) => [inside(file), shapeOf(require.cache[file].exports)]);
  for (const file of Object.keys(require.cache)) note(file, false);
  const files = [...seen].filter(([file]) => !(file + path.sep).startsWith(path.resolve(dir) + path.sep)).map(([file, listed]) => [inside(file), stateOf(file, listed), listed]);
  fs.writeFileSync(path.join(dir, LIST), JSON.stringify({ node: process.version, files, tools, entries }), { mode: 0o600 });
}

module.exports = { begin, prove, ownTexts, deviating, STORE_LINE, PROOF_LINE, end };

if (require.main === module) {
  if (process.env.NODE_TEST_CONTEXT) throw new Error('product store: only the start of a test run fills it, never a test process.');
  if (process.argv[2] === PROVE) {
    const found = deviating({ dir: process.argv[3], list: process.argv[4] }, ownTexts(fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8')));
    if (found.length) { console.error('not the text that this process builds: ' + found.join(', ')); process.exitCode = 1; }
  } else build(process.argv[2]);
}
