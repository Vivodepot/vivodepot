'use strict';
/* The built test products, once per test run (2026-12-25). Every test file runs in a process of its own, and ladeKern() built the same standard product in
   each of them: the kernel text with its libraries, formats and source files, the lists filled, the modules put in. The start of the run
   (tools/geteilte-git-config-wache.js, around `npm test`) has the four products built before the first test, and the test processes read the text.
   Nothing is tested less: a text from here is, byte by byte, the one the process would have built itself.

   What holds:
   - One writer. begin() is called by the start of the run and refuses to work in a test process. The start hands on the place and the checksum of the
     list of entries; an entry that is not in exactly this list does not exist. After the last test end() computes every checksum again, and a
     deviation makes the run red.
   - The place is a new folder of the run, for the own user only, outside the repository. It goes away with the run.
   - An entry counts for exactly its inputs: the texts handed in, the options with the product, the version of Node, and every file that the build read or
     loaded as code, each with its checksum now, a missing file and the names in a listed folder included. If one differs, the process builds itself.
   - A test that bends a build tool or the reading of files in its own memory builds itself. untouched() finds this: the functions of Node through
     which the build reads must be those from before the first line of the test (tests/node-functions-at-start.js, called by the preload tests/hook-sperre-testumgebung.js), and
     every build tool already loaded must export what it exported in the clean build, function by function and value by value.
   - Only ladeKern() asks here. testProduktText(), the tools that build, sign and deliver, and the test files of BUILDS_ITSELF never read a stored text.
   Two files: here the test processes read. The start of the run writes in tests/product-store-start.js. The tools that build and deliver load the
   kernel of the tests and with it this file, never the start, which needs the shell of the test run.
   Test: tests/product-store.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { readingFunctions, cleanFunctions } = require('./node-functions-at-start.js');

const REPO = path.join(__dirname, '..');
const PLACE = 'VD_PRODUCT_STORE';               // the folder; `off` at the start: a run without a store
const LIST_CHECKSUM = 'VD_PRODUCT_STORE_LIST';  // the checksum of its list, from the start of the run
const LIST = 'list.json';
const createHash = crypto.createHash;
const sha256 = (x) => createHash.call(crypto, 'sha256').update(x).digest('hex');

/* These change what the build reads, or record it while it reads. With one of them set every process builds itself. */
const OWN_BUILD = Object.freeze(['KERN_HTML_PATH', 'ISSUER_HTML_PATH', 'VD_VORLAGEN_SPUR', 'NODE_V8_COVERAGE', 'KERN_ABDECKUNG_TEMPDATEI']);
/* Test files that hold the build itself or the self-admission lock. */
const BUILDS_ITSELF = Object.freeze([/^selbst-einlass-sperre/, /^e2e-artefakt-gleich-auslieferung\./, /^kern-testflaeche\./, /^produkt-/, /^format-code\./,
  /^source-files\./, /^csp-/, /^ab-werk-/, /^bibliotheken-/, /^rezept-fingerabdruecke\./]);

/* ── Is this process still as Node started it? ───────────────────────────────────────────────────────────────────────────────────────────── */

/* A checksum over everything a value consists of: functions by their source text, objects by keys and values. null when it cannot be told. */
const VALUES_AT_MOST = 300000;
function shapeOf(value) {
  const hash = createHash.call(crypto, 'sha256'), seen = new Map();
  let count = 0, known = true;
  const walk = (v) => {
    if (!known || ++count > VALUES_AT_MOST) { known = false; return; }
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) { hash.update(typeof v + ':' + String(v) + ';'); return; }
    if (seen.has(v)) { hash.update('again:' + seen.get(v) + ';'); return; }
    seen.set(v, seen.size);
    if (typeof v === 'function') hash.update('function:' + Function.prototype.toString.call(v) + ';');
    else if (Buffer.isBuffer(v)) { hash.update('bytes:').update(v); return; }
    else if (v instanceof RegExp) hash.update('regexp:' + String(v) + ';');
    else if (v instanceof Map || v instanceof Set) { hash.update(v.constructor.name + ';'); for (const x of v) walk(x); return; }
    else hash.update(Array.isArray(v) ? 'array;' : 'object;');
    for (const [key, d] of Object.entries(Object.getOwnPropertyDescriptors(v))) {
      if (typeof v === 'function' && ['length', 'name', 'prototype', 'arguments', 'caller'].includes(key)) continue;
      hash.update('key:' + key + ';');
      if (d.get || d.set) { hash.update('getter:' + String(d.get) + String(d.set) + ';'); continue; }
      walk(d.value);
    }
  };
  walk(value);
  return known ? hash.digest('hex') : null;
}

/* `tools`: [file, shape of its exports in the clean build]. */
function untouched(tools, { root = REPO, functions = cleanFunctions(), cache = require.cache } = {}) {
  if (!functions) return false;
  const now = readingFunctions();
  if (now.length !== functions.length || now.some((f, i) => f !== functions[i])) return false;
  return tools.every(([file, shape]) => {
    const loaded = cache[path.resolve(root, file)];
    return !loaded || (shape !== null && shapeOf(loaded.exports) === shape);
  });
}

/* ── Reading ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */

/* Place and checksum of the store for this process, or null: then the process builds itself. */
function store(env = process.env, testFile = process.argv[1]) {
  if (!env[PLACE] || !env[LIST_CHECKSUM] || OWN_BUILD.some((name) => env[name])) return null;
  if (BUILDS_ITSELF.some((pattern) => pattern.test(path.basename(String(testFile || ''))))) return null;
  return { dir: env[PLACE], list: env[LIST_CHECKSUM] };
}

/* The key of a step: its name, its choice (options and product), the version of Node and the checksum of every text handed in. */
function keyOf(step, texts, choice = '') { return sha256(JSON.stringify([step, choice, process.version, texts.map(sha256)])); }

/* What stands at a path now: the checksum of a file, for a folder that the build listed its names, null when there is nothing. */
function stateOf(file, listed) {
  let stat; try { stat = fs.statSync(file); } catch (e) { return null; }
  if (!stat.isDirectory()) return sha256(fs.readFileSync(file));
  return listed ? sha256(fs.readdirSync(file).sort().join('\n')) : 'folder';
}

function readList({ dir, list }) {
  let bytes; try { bytes = fs.readFileSync(path.join(dir, LIST)); } catch (e) { return null; }
  return sha256(bytes) === list ? JSON.parse(bytes.toString('utf8')) : null;
}

/* The entry for `key` as { text, read }, or null. `read`: the files that the reader of the step named, for the memory of the process. */
function fetch(key, { from = store(), root = REPO, functions, cache } = {}) {
  const list = from && readList(from);
  const entry = list && list.entries[key];
  if (!entry || !untouched(list.tools, { root, functions, cache })) return null;
  if (!list.files.every(([file, state, listed]) => stateOf(path.resolve(root, file), listed) === state)) return null;
  let bytes; try { bytes = fs.readFileSync(path.join(from.dir, entry.file)); } catch (e) { return null; }
  return sha256(bytes) === entry.sha256 ? { text: bytes.toString('utf8'), read: entry.read } : null;
}

module.exports = { PLACE, LIST_CHECKSUM, LIST, OWN_BUILD, BUILDS_ITSELF, readingFunctions, shapeOf, untouched, store, readList, keyOf, stateOf, fetch, sha256 };
