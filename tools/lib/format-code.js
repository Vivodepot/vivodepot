'use strict';
/* format-code.js: puts the code of the formats into the kernel when a product is built (U2-ADR-146, addendum 2026-12-23).

   The code that reads or writes one format lives in formats/<format>.js. A file holds exactly one function `format_<format>(kernel)` that
   returns frozen tables: mechanics (named by a format module), parts (mechanics that take settings from the module), readers, writers and
   internal (called by the kernel itself, no module can name them),
   scans (a scanned document: read one page, join all pages). The kernel source has an empty region FORMAT-CODE; the build fills it inside the main
   script, so the shell of that script and its content security policy stay as they are.

   formats/formats.json belongs to the recipe: it names the files and their SHA-256. The checksum stands there and not in the kernel, so that a
   change of one format is no change of the kernel. All products carry all formats; a recipe may leave one out (`opt.formats`).

   Inside the main script a format file could reach every name of the kernel. Therefore the build checks each file word by word and stops when it
   uses a name that is neither its own nor in ALLOWED_GLOBALS. When in doubt it refuses. This check protects against mistakes, not against an
   author with bad intent, who can still build a name at run time; against that stand review and checksum in the repository.

   insertFormatCode(text, read, opt)   fills the region; a text without the empty region (older kernel, already filled) passes unchanged.
   checkFormatFile(id, source, kernelText)   the reasons why a file is refused, [] when it is fine.
   Usage: node tools/lib/format-code.js --write   writes the checksums of the present files into formats/formats.json. */
const crypto = require('node:crypto');
const vm = require('node:vm');

const LIST_FILE = 'formats/formats.json';
const EMPTY = 'const FORMAT_CODE_FILES = Object.freeze({});';
const REGION_BEGIN = '/* FORMAT-CODE:BEGIN';
const REGION_END = '/* FORMAT-CODE:END */';
const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const TABLES = Object.freeze(['mechanics', 'parts', 'readers', 'writers', 'internal', 'scans', 'streams']);

const KEYWORDS = new Set(('const let var function return if else for of in while do break continue switch case default try catch finally throw typeof '
  + 'instanceof new void delete null true false').split(' '));
const ALLOWED_GLOBALS = new Set(('Object Array String Number Boolean Math Date RegExp Map Set Error undefined NaN Infinity parseInt parseFloat isNaN '
  + 'Uint8Array').split(' '));
const FORBIDDEN_WORDS = new Set(['constructor', 'prototype', '__proto__', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);

const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const functionName = (id) => 'format_' + id.replace(/-/g, '_');

/* The source as tokens without comments. Strings and regular expressions become one token each; a template literal and a line comment are
   refused (the coverage run folds the region into one line). */
function tokens(source) {
  const out = [];
  const regexMayFollow = () => {
    const last = out[out.length - 1];
    if (!last) return true;
    if (last.type === 'word') return KEYWORDS.has(last.text) && !['null', 'true', 'false'].includes(last.text);
    return last.type === 'mark' && ![')', ']', '}'].includes(last.text);
  };
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end < 0) throw new Error('comment without end');
      i = end + 2; continue;
    }
    if (c === '/' && source[i + 1] === '/') throw new Error('line comment; use a block comment');
    if (c === '`') throw new Error('template literal');
    if (c === '\'' || c === '"') {
      let e = i + 1;
      while (e < source.length && source[e] !== c) { if (source[e] === '\n') throw new Error('string without end'); e += source[e] === '\\' ? 2 : 1; }
      out.push({ type: 'string', text: source.slice(i, e + 1) }); i = e + 1; continue;
    }
    if (c === '/' && regexMayFollow()) {
      let e = i + 1, set = false;
      while (e < source.length && (set || source[e] !== '/')) {
        if (source[e] === '\n') throw new Error('regular expression without end');
        if (source[e] === '\\') e++; else if (source[e] === '[') set = true; else if (source[e] === ']') set = false;
        e++;
      }
      e++; while (/[a-z]/.test(source[e] || '')) e++;
      out.push({ type: 'regex', text: source.slice(i, e) }); i = e; continue;
    }
    const word = /^[\p{L}_$\\][\p{L}\p{N}_$\\]*/u.exec(source.slice(i, i + 200));
    if (word) {
      if (word[0].includes('\\')) throw new Error('escaped identifier');
      out.push({ type: 'word', text: word[0] }); i += word[0].length; continue;
    }
    const number = /^\d[\w.]*/.exec(source.slice(i, i + 60));
    if (number) { out.push({ type: 'number', text: number[0] }); i += number[0].length; continue; }
    const mark = source.startsWith('...', i) ? '...' : source.startsWith('=>', i) ? '=>' : source.startsWith('?.', i) ? '?.' : c;
    out.push({ type: 'mark', text: mark }); i += mark.length;
  }
  return out;
}

const OPEN = { '(': ')', '[': ']', '{': '}' };
function closing(list, start) {
  let depth = 0;
  for (let i = start; i < list.length; i++) {
    if (list[i].type !== 'mark') continue;
    if (OPEN[list[i].text]) depth++;
    else if (Object.values(OPEN).includes(list[i].text) && --depth === 0) return i;
  }
  throw new Error('bracket without end');
}
/* The names between two positions of a parameter list or a pattern. Defaults and renames are refused: they hide names. */
function patternNames(list, from, to) {
  const names = [];
  for (let i = from; i < to; i++) {
    const t = list[i];
    if (t.type === 'word' && !KEYWORDS.has(t.text)) names.push(t.text);
    else if (!(t.type === 'mark' && [',', '{', '}', '[', ']', '...'].includes(t.text))) throw new Error('parameter or pattern with a default value or another name');
  }
  return names;
}
function declaredNames(list) {
  const names = new Set();
  const add = (more) => more.forEach((n) => names.add(n));
  const is = (i, text) => !!list[i] && list[i].type === 'mark' && list[i].text === text;
  for (let i = 0; i < list.length; i++) {
    const t = list[i], property = is(i - 1, '.') || is(i - 1, '?.');
    if (t.type === 'word' && !property) {
      if (t.text === 'function') {
        const named = list[i + 1].type === 'word';
        if (named) names.add(list[i + 1].text);
        const open = i + (named ? 2 : 1);
        add(patternNames(list, open + 1, closing(list, open)));
      } else if (t.text === 'catch' && is(i + 1, '(')) add(patternNames(list, i + 2, closing(list, i + 1)));
      else if (['const', 'let', 'var'].includes(t.text)) {
        let at = i + 1;
        for (;;) {
          if (is(at, '{') || is(at, '[')) { const end = closing(list, at); add(patternNames(list, at + 1, end)); at = end + 1; }
          else { names.add(list[at].text); at++; }
          while (list[at] && !is(at, ',') && !is(at, ';') && !(list[at].type === 'word' && ['of', 'in'].includes(list[at].text))) {
            at = list[at].type === 'mark' && OPEN[list[at].text] ? closing(list, at) + 1 : at + 1;
          }
          if (!is(at, ',')) break;
          at++;
        }
      }
    }
    if (is(i, '=>')) {
      if (list[i - 1].type === 'word') names.add(list[i - 1].text);
      else {
        let open = i - 1, depth = 0;
        for (; open >= 0; open--) { if (is(open, ')')) depth++; else if (is(open, '(') && --depth === 0) break; }
        add(patternNames(list, open + 1, i - 1));
      }
    }
  }
  return names;
}

/* True when the name at `i`, or a member of it, is assigned to or deleted: Object = …, Array.isArray = …, delete Object.keys. */
function changes(list, i) {
  if (list[i - 1] && list[i - 1].text === 'delete') return true;
  let at = i + 1;
  for (;;) {
    const t = list[at];
    if (t && t.type === 'mark' && (t.text === '.' || t.text === '?.')) at += 2;
    else if (t && t.type === 'mark' && t.text === '[') at = closing(list, at) + 1;
    else break;
  }
  const mark = (k) => (list[k] && list[k].type === 'mark' ? list[k].text : '');
  if (mark(at) === '=') return mark(at + 1) !== '=';
  while (['+', '-', '*', '/', '%', '&', '|', '^', '?', '<', '>'].includes(mark(at))) {
    if (mark(at + 1) === '=' && !['<', '>'].includes(mark(at))) return true;
    if (mark(at + 1) !== mark(at)) return false;
    if (mark(at) === '+' || mark(at) === '-') return true;
    at++;
  }
  return false;
}

function topLevelNames(text) {
  const own = new Set();
  for (const m of text.matchAll(/^(?:async\s+)?(?:function\s*\*?|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)) own.add(m[1]);
  return own;
}

/* The names that FORMAT_KERNEL and FORMAT_INPUTS offer, and every name on the top level of the kernel. */
function kernelSurface(kernelText) {
  const keys = (table) => {
    const m = new RegExp('\\nconst ' + table + ' = Object\\.freeze\\(\\{\\n([\\s\\S]*?)\\n\\}\\);').exec(kernelText);
    if (!m) throw new Error('format code: ' + table + ' is missing in the kernel');
    return new Set([...m[1].matchAll(/^ {2}([A-Za-z]\w*)\s*:/gm)].map((x) => x[1]));
  };
  return { offers: keys('FORMAT_KERNEL'), inputs: keys('FORMAT_INPUTS'), own: topLevelNames(kernelText) };
}

/* The tables of a file, taken from a run in an empty context. Loading a file may call nothing of the kernel; a test passes a kernel. */
function tablesOf(id, source, kernel) {
  const context = Object.assign(Object.create(null), { offered: kernel || Object.freeze({}) });
  const tables = vm.runInNewContext(source + '\n;' + functionName(id) + '(offered);', context, { timeout: 1000 });
  if (!tables || typeof tables !== 'object') throw new Error('returns no tables');
  return tables;
}

/* What the words of a file must not do, also for the source files of tools/lib/source-files.js. `own`: every name on the top level of the application,
   `self`: the function of the file, `offers`: the names behind `kernel.`, null when the file gets no kernel. */
function wordFindings(list, own, self, offers) {
  const found = [];
  const declared = declaredNames(list);
  for (const name of declared) {
    if (own.has(name) && name !== self) found.push('declares ' + name + ', a name of the kernel');
    if (ALLOWED_GLOBALS.has(name)) found.push('declares ' + name + ', a name of the language');
  }
  list.forEach((t, i) => {
    const before = list[i - 1] ? list[i - 1].text : '', after = list[i + 1] ? list[i + 1].text : '';
    if ((t.type === 'word' && FORBIDDEN_WORDS.has(t.text)) || (t.type === 'string' && [...FORBIDDEN_WORDS].some((w) => t.text.includes(w)))) found.push('uses ' + t.text);
    if (t.type === 'string' && /<\/script|<!--/i.test(t.text)) found.push('contains a script tag');
    if (t.type === 'string' && after === '+' && list[i + 2] && list[i + 2].type === 'string') found.push('joins two texts, which can hide a name');
    if (t.type !== 'word') return;
    if (ALLOWED_GLOBALS.has(t.text) && before !== '.' && before !== '?.' && changes(list, i)) found.push('changes ' + t.text);
    if (before === '.' || before === '?.') return;
    if (after === ':' && (before === '{' || before === ',')) return;   // key of an object
    if (offers && t.text === 'kernel') {
      if (i === 3) return;
      if (after !== '.') found.push('passes on kernel instead of one of its functions');
      else if (!offers.has(list[i + 2].text)) found.push('uses kernel.' + list[i + 2].text + ', which the kernel does not offer');
      return;
    }
    if (KEYWORDS.has(t.text) || ALLOWED_GLOBALS.has(t.text) || declared.has(t.text)) return;
    if (!offers && (t.text === 'async' || t.text === 'await')) return;   // a source file may wait for what the application passes in; a format may not
    found.push('uses the foreign name ' + t.text);
  });
  return found;
}

/* The entries that the kernel takes from the registered source files (crypto/, transfers/): no format file may carry one of these names. In the kernel
   the entries of the source files stand after those of the formats, so they would win anyway; here the build stops. */
let sourceFileText = null;
function ofSourceFile(name) {
  if (sourceFileText === null) {
    const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..', '..');
    const list = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'source-files.json'), 'utf8')).files;
    sourceFileText = list.map((f) => fs.readFileSync(path.join(root, f.path), 'utf8')).join('\n');
  }
  return sourceFileText.includes("'" + name + "': ");
}

/* `surface`: the result of kernelSurface for this very `kernelText`, when the caller checks several files against one kernel. */
function checkFormatFile(id, source, kernelText, surface = kernelSurface(kernelText)) {
  const found = [];
  let list;
  try {
    list = tokens(source);
    if (!(list[0] && list[0].text === 'function' && list[1] && list[1].text === functionName(id)
      && list.slice(2, 5).map((t) => t.text).join('') === '(kernel)' && closing(list, 5) === list.length - 1)) {
      return ['the file is not exactly one function ' + functionName(id) + '(kernel)'];
    }
    if (list[6].text !== "'use strict'") found.push("the function does not start with 'use strict'");
    found.push(...wordFindings(list, surface.own, functionName(id), surface.offers));
  } catch (e) { return found.concat(e.message); }
  if (/<\/script/i.test(source)) found.push('contains a closing script tag');
  if (found.length) return [...new Set(found)];
  let tables;
  try { tables = tablesOf(id, source); } catch (e) { return ['does not load: ' + e.message]; }
  for (const table of Object.keys(tables)) if (!TABLES.includes(table)) found.push('returns the unknown table ' + table);
  for (const table of TABLES) for (const [name, entry] of Object.entries(tables[table] || {})) {
    if (!(table === 'internal' ? /^[a-z0-9.-]+$/ : /^[A-Za-z0-9.-]+@\d+$/).test(name)) found.push(table + ': ' + name + ' has no version');
    if (!entry || typeof entry !== 'object') { found.push(name + ' is no entry'); continue; }
    if (table === 'parts') {
      if ((typeof entry.parse === 'function') === (typeof entry.detect === 'function') || !Array.isArray(entry.needs)) found.push(name + ' lacks parse or detect, or needs');
      if (kernelText.includes('\n  "' + name + '":')) found.push(name + ' is also defined in the kernel');
      continue;
    }
    if (table === 'scans') { if (typeof entry.read !== 'function' || typeof entry.join !== 'function') found.push(name + ' lacks read or join'); continue; }
    if (table === 'streams') {
      if (typeof entry.open !== 'function') found.push(name + ' lacks open');
      for (const key of Object.keys(entry)) if (!['open', 'units'].includes(key)) found.push(name + ' has the unknown entry ' + key);
      if (kernelText.includes("\n  '" + name + "': Object.freeze(")) found.push(name + ' is also defined in the kernel');
      continue;
    }
    if (table === 'readers' || table === 'writers') {
      const verb = table === 'readers' ? 'read' : 'write';
      if (typeof entry[verb] !== 'function' ) found.push(name + ' lacks ' + verb);
      // `formerNames` or a misspelt `earlierIds` would lose the earlier identifiers unseen.
      const known = table === 'readers' ? ['read', 'earlierIds'] : ['write', 'earlierIds', 'mime', 'extension', 'channel', 'compact'];
      for (const key of Object.keys(entry)) if (!known.includes(key)) found.push(name + ' has the unknown entry ' + key);
      if (entry.earlierIds !== undefined && !Array.isArray(entry.earlierIds)) found.push(name + ': earlierIds is no list');
      if (table === 'writers' && !(typeof entry.mime === 'string' && typeof entry.extension === 'string' && entry.channel)) found.push(name + ' lacks mime, extension or channel');
      if (kernelText.includes("\n  '" + name + "': Object.freeze(")) found.push(name + ' is also defined in the kernel');
      continue;
    }
    const allowed = table === 'internal' ? ['write', 'original', 'read'] : ['build', 'write', 'isEmpty', 'pdf', 'detect', 'parse'];
    const verbs = allowed.filter((v) => typeof entry[v] === 'function');
    if (verbs.length !== 1) found.push(name + ' needs exactly one of ' + allowed.join(', '));
    const reads = ['detect', 'parse', 'original', 'read'].includes(verbs[0]);
    if (reads ? entry.input !== undefined : !surface.inputs.has(entry.input)) found.push(name + ' names an input that the kernel does not offer: ' + entry.input);
    if (kernelText.includes('\n  "' + name + '":') || ofSourceFile(name)) found.push(name + ' is also defined in the kernel');
  }
  return found;
}

/* The function of a format file behind a mechanic of the loaded kernel `V` (the kernel only wraps it), for tools that describe a format:
   { file, name, source, helpers }, helpers being the text of the functions of the same file that it calls. null when it is no such mechanic. */
function mechanicSource(V, mechanic, root) {
  const fs = require('node:fs'), path = require('node:path');
  const name = V && V.FORMAT_MECHANIK && Object.keys(V.FORMAT_MECHANIK).find((k) => V.FORMAT_MECHANIK[k] === mechanic);
  const folder = path.join(root, 'formats');
  if (!name || !fs.existsSync(folder)) return null;
  for (const file of fs.readdirSync(folder).filter((n) => n.endsWith('.js')).sort()) {
    const text = fs.readFileSync(path.join(folder, file), 'utf8');
    const entry = (tablesOf(file.slice(0, -3), text).mechanics || {})[name];
    const fn = entry && Object.values(entry).find((v) => typeof v === 'function');
    if (!fn) continue;
    const source = fn.toString();
    const helpers = [...new Set([...source.matchAll(/([A-Za-z_]\w*)\(/g)].map((m) => m[1]))].map((n) => {
      const start = text.indexOf('  function ' + n + '(');
      return n === fn.name || start < 0 ? '' : text.slice(start, text.indexOf('\n  }\n', start));
    }).filter(Boolean).join('\n');
    return { file: 'formats/' + file, name: fn.name, source, helpers };
  }
  return null;
}

/* True when a format module names a function of a format file that the recipe leaves out (`formats`; undefined: nothing is left out). */
function namesFunctionLeftOut(module, formats, root) {
  if (!formats) return false;
  const fs = require('node:fs'), path = require('node:path');
  const names = new Set();
  for (const { format } of readList(fs.readFileSync(path.join(root, LIST_FILE), 'utf8')).filter((f) => !formats.includes(f.format))) {
    const tables = tablesOf(format, fs.readFileSync(path.join(root, 'formats', format + '.js'), 'utf8'));
    for (const table of ['mechanics', 'parts', 'scans']) for (const name of Object.keys(tables[table] || {})) names.add(name);
  }
  const walk = (x) => !!x && typeof x === 'object' && Object.entries(x).some(([key, value]) => (['wandler', 'getter', 'scan'].includes(key) && names.has(value)) || walk(value));
  return walk(module);
}

function readList(raw) {
  if (raw === null || raw === undefined) throw new Error('format code: ' + LIST_FILE + ' is missing, nothing is built.');
  let list; try { list = JSON.parse(raw); } catch (e) { throw new Error('format code: ' + LIST_FILE + ' is no JSON (' + e.message + ')'); }
  if (!list || list.modulTyp !== 'formatCode' || !Array.isArray(list.files)) throw new Error('format code: ' + LIST_FILE + ' lacks modulTyp formatCode or files');
  const seen = new Set();
  for (const f of list.files) {
    if (!f || !ID.test(f.format || '') || !/^[0-9a-f]{64}$/.test(f.sha256 || '')) throw new Error('format code: ' + LIST_FILE + ' has an entry without format or sha256');
    if (seen.has(f.format)) throw new Error('format code: ' + f.format + ' is listed twice');
    seen.add(f.format);
  }
  return list.files;
}

/* `read(path)` returns a file of the same commit or folder as the kernel, or null. `opt.formats`: only these formats. */
function insertFormatCode(text, read, opt) {
  const parts = String(text).split('\n' + EMPTY + '\n');
  if (parts.length === 1) return text;
  if (parts.length > 2) throw new Error('format code: the empty region stands more than once, nothing is built.');
  let files = readList(read(LIST_FILE));
  if (opt && opt.formats) {
    const unknown = opt.formats.filter((id) => !files.some((f) => f.format === id));
    if (unknown.length) throw new Error('format code: the recipe names unknown formats: ' + unknown.join(', '));
    files = files.filter((f) => opt.formats.includes(f.format));
  }
  const taken = new Map();
  let surface;   // read from the kernel once, for all files
  const sources = files.map(({ format, sha256: expected }) => {
    const path = 'formats/' + format + '.js';
    const source = read(path);
    if (source === null || source === undefined) throw new Error('format code: ' + path + ' is missing, nothing is built.');
    if (sha256(source) !== expected) throw new Error('format code: ' + path + ' has the checksum ' + sha256(source) + ', the recipe demands ' + expected + ', nothing is built.');
    surface = surface || kernelSurface(text);
    const found = checkFormatFile(format, source, text, surface);
    if (found.length) throw new Error('format code: ' + path + ' is refused, nothing is built:\n  ' + found.join('\n  '));
    const tables = tablesOf(format, source);
    for (const table of TABLES) for (const name of Object.keys(tables[table] || {})) {
      const key = table + ' ' + name;
      if (taken.has(key)) throw new Error('format code: ' + key + ' is defined by ' + taken.get(key) + ' and ' + format + ', nothing is built.');
      taken.set(key, format);
    }
    return source.trimEnd() + '\n';
  });
  const table = 'const FORMAT_CODE_FILES = Object.freeze({ ' + files.map((f) => "'" + f.format + "': " + functionName(f.format)).join(', ') + ' });';
  return parts.join('\n' + sources.join('') + table + '\n');
}

/* Reading aid for checks of the source: `text` with every call by name (`_formatFunction('…')`) replaced by the function that the kernel lists behind
   that name. A check that searches for a function finds each way to it, called directly or by name. A name the kernel does not list stays as it is.
   With `withoutCalled` the rows of FORMAT_CALLS that a call was resolved to are left out: such a function counts where it is called, not a second time
   in the table. A row that nothing calls stays and is found. */
function resolveFormatCalls(text, kernel = text, { withoutCalled = false } = {}) {
  const behind = new Map();
  for (const m of String(kernel).matchAll(/^  "([a-z0-9.@-]+)": (?:\([\w, ]*\) => )?([A-Za-z_$][\w$]*)[,(]/gm)) if (!behind.has(m[1])) behind.set(m[1], m[2]);
  const called = new Set();
  const resolved = String(text).replace(/_formatFunction(?:If)?\('([a-z0-9.@-]+)'\)/g, (call, name) => { if (behind.has(name)) called.add(name); return behind.get(name) || call; });
  if (!withoutCalled) return resolved;
  return resolved.replace(/^const FORMAT_CALLS = Object\.freeze\(\{\n[^]*?\n\}\);/m, (table) => table.split('\n')
    .filter((line) => { const m = /^  "([a-z0-9.@-]+)": /.exec(line); return !m || !called.has(m[1]); }).join('\n'));
}

module.exports = { tokens, closing, topLevelNames, wordFindings, resolveFormatCalls, insertFormatCode, checkFormatFile, tablesOf, mechanicSource, namesFunctionLeftOut, readList, functionName, sha256, LIST_FILE, EMPTY, REGION_BEGIN, REGION_END };

if (require.main === module) {
  const fs = require('node:fs'), path = require('node:path');
  const root = path.join(__dirname, '..', '..');
  if (!process.argv.includes('--write')) { console.error('Usage: node tools/lib/format-code.js --write'); process.exit(2); }
  const files = fs.readdirSync(path.join(root, 'formats')).filter((n) => n.endsWith('.js')).sort()
    .map((n) => ({ format: n.slice(0, -3), sha256: sha256(fs.readFileSync(path.join(root, 'formats', n), 'utf8')) }));
  fs.writeFileSync(path.join(root, LIST_FILE), JSON.stringify({ modulTyp: 'formatCode', files }, null, 2) + '\n');
}
