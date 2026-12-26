'use strict';
/* source-files.js: puts code that is not part of the core into an application when it is built (U2-ADR-146, addendum 2026-12-23).

   Formats have their own way into the kernel (format-code.js). Other expert code, such as reading files of earlier versions, lives in its own file, and
   an application says in one place where it belongs:

     a comment SOURCE-FILE:BEGIN with the path of the file, the line `const READER_LEGACY = null;`, a comment SOURCE-FILE:END

   Such a place works in the kernel, the reader and the studio, because all three pass through bibliotheken-einsetzen.js. In the source the constant is
   null, and the application must take the strict way when it is.

   A file holds exactly one function `source_<name>()` that returns frozen functions. It gets no argument: what it needs, each function gets when it is
   called. tools/source-files.json names the files and their SHA-256. The words of a file are checked as those of a format (format-code.js): it cannot
   name the depot, crypto, the page, the network or eval. A file that is missing, changed or refused stops the build.

   A second kind of place takes one marked block of a file that the tools use as well (tools/source-files.json, `blocks`: path, mark, SHA-256 of the block):

     a comment SOURCE-BLOCK:BEGIN with the path and the mark, a comment SOURCE-BLOCK:END

   The bytes between `// ==<mark>:BEGIN==` and `// ==<mark>:END==` go in unchanged, both lines included. It is for rules whose bytes are signed, so that no
   second copy has to be kept equal. A block that is missing, changed or not listed stops the build. It may use what the application offers, so only blocks
   of this repository belong here, never one from a loaded module.

   tools/service-files.json names, in the same form, the files of the services (abholen/, pod/, share/austausch/) that are themselves the part for one
   standard. Nothing is put in from there; each names its standard and version in a line of its first comment, and a changed file stops the build of
   the pages (checkServiceFiles).

   insertSourceFiles(text, read)   fills every place; a text without an empty place passes unchanged.
   Usage: node tools/lib/source-files.js --write   writes the checksums of the present files into tools/source-files.json and tools/service-files.json. */
const vm = require('node:vm');
const { tokens, closing, topLevelNames, wordFindings, sha256 } = require('./format-code.js');

const LIST_FILE = 'tools/source-files.json';
const SERVICE_LIST_FILE = 'tools/service-files.json';
const SERVICE_PATH = /^(?:abholen|pod|share\/austausch)\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.js$/;
const PATH = /^[a-z][a-z-]*\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.js$/;
const PLACE = /(\/\* SOURCE-FILE:BEGIN (\S+)[^\n]*\*\/\nconst ([A-Z][A-Z0-9_]*) = )null(;\n\/\* SOURCE-FILE:END \*\/)/g;

const functionName = (path) => 'source_' + path.slice(path.lastIndexOf('/') + 1, -3).replace(/-/g, '_');

function readList(raw) {
  if (raw === null || raw === undefined) throw new Error('source files: ' + LIST_FILE + ' is missing, nothing is built.');
  let list; try { list = JSON.parse(raw); } catch (e) { throw new Error('source files: ' + LIST_FILE + ' is no JSON (' + e.message + ')'); }
  if (!list || list.modulTyp !== 'sourceFiles' || !Array.isArray(list.files)) throw new Error('source files: ' + LIST_FILE + ' lacks modulTyp sourceFiles or files');
  const seen = new Set();
  for (const f of list.files) {
    if (!f || !PATH.test(f.path || '') || !/^[0-9a-f]{64}$/.test(f.sha256 || '')) throw new Error('source files: ' + LIST_FILE + ' has an entry without path or sha256');
    if (seen.has(functionName(f.path))) throw new Error('source files: ' + f.path + ' is listed twice, or two files share a name');
    seen.add(functionName(f.path));
  }
  return list.files;
}

/* The files of the services that hold a standard: named one by one, sorted, with checksum. */
function readServiceList(raw) {
  if (raw === null || raw === undefined) throw new Error('service files: ' + SERVICE_LIST_FILE + ' is missing, nothing is built.');
  let list; try { list = JSON.parse(raw); } catch (e) { throw new Error('service files: ' + SERVICE_LIST_FILE + ' is no JSON (' + e.message + ')'); }
  if (!list || list.modulTyp !== 'serviceFiles' || !Array.isArray(list.files) || !list.files.length) throw new Error('service files: ' + SERVICE_LIST_FILE + ' lacks modulTyp serviceFiles or files');
  list.files.forEach((f, i) => {
    if (!f || !SERVICE_PATH.test(f.path || '') || !/^[0-9a-f]{64}$/.test(f.sha256 || '')) throw new Error('service files: ' + SERVICE_LIST_FILE + ' has an entry without path or sha256');
    if (i && list.files[i - 1].path >= f.path) throw new Error('service files: ' + f.path + ' is listed twice or not in order');
  });
  return list.files;
}

/* Every listed file is there, unchanged, and names its standard in a line of its first comment. `read(path)` returns a file or null, or throws. */
function checkServiceFiles(read) {
  for (const f of readServiceList(read(SERVICE_LIST_FILE))) {
    const source = read(f.path);
    if (source === null || source === undefined) throw new Error('service files: ' + f.path + ' is missing, nothing is built.');
    if (sha256(source) !== f.sha256) throw new Error('service files: ' + f.path + ' has the checksum ' + sha256(source) + ', the list demands ' + f.sha256 + ', nothing is built.');
    if (!/\n {3}Standard: \S/.test(source.slice(source.indexOf('/*'), source.indexOf('*/')))) throw new Error('service files: ' + f.path + ' names no standard, nothing is built.');
  }
}

/* The functions of a file, from a run in an empty context. */
function functionsOf(path, source) {
  return vm.runInNewContext(source + '\n;' + functionName(path) + '();', Object.create(null), { timeout: 1000 });
}

/* The reasons why a file is refused, [] when it is fine. `text` is the application it goes into. */
function checkSourceFile(path, source, text) {
  const name = functionName(path), found = [];
  try {
    const list = tokens(source);
    if (!(list[0] && list[0].text === 'function' && list[1] && list[1].text === name && list.slice(2, 5).map((t) => t.text).join('') === '(){'
      && closing(list, 4) === list.length - 1)) return ['the file is not exactly one function ' + name + '()'];
    if (list[5].text !== "'use strict'") found.push("the function does not start with 'use strict'");
    found.push(...wordFindings(list, topLevelNames(text), name, null));
  } catch (e) { return found.concat(e.message); }
  if (/<\/script/i.test(source)) found.push('contains a closing script tag');
  if (found.length) return [...new Set(found)];
  let functions;
  try { functions = functionsOf(path, source); } catch (e) { return ['does not load: ' + e.message]; }
  if (!functions || typeof functions !== 'object' || !Object.isFrozen(functions) || !Object.keys(functions).length
    || Object.values(functions).some((f) => typeof f !== 'function')) found.push('does not return frozen functions');
  return found;
}

const BLOCK_PLACE = /(\/\* SOURCE-BLOCK:BEGIN (tools\/lib\/[a-z0-9-]+\.js) ([A-Z][A-Z0-9_]*)[^\n]*\*\/\n)([\s\S]*?)(\/\* SOURCE-BLOCK:END \*\/)/g;
/* The marked block of a source text with both of its lines, or null when the marks do not stand there exactly once. */
function blockOf(source, mark) {
  const begin = '// ==' + mark + ':BEGIN==\n', end = '// ==' + mark + ':END==\n';
  if (source.split(begin).length !== 2 || source.split(end).length !== 2 || source.indexOf(end) < source.indexOf(begin)) return null;
  return source.slice(source.indexOf(begin), source.indexOf(end) + end.length);
}
function insertBlocks(text, read) {
  const places = text.split('/* SOURCE-BLOCK:BEGIN ').length - 1;
  if (!places) return text;
  let readable = 0;
  const filled = text.replace(BLOCK_PLACE, (whole, before, path, mark, content, after) => {
    readable++;
    if (content) { if (blockOf(content, mark) !== content) throw new Error('source files: the place of block ' + mark + ' is not readable, nothing is built.'); return whole; }
    const raw = read(LIST_FILE);
    readList(raw);
    const listed = (JSON.parse(raw).blocks || []).find((b) => b && b.path === path && b.mark === mark);
    if (!listed) throw new Error('source files: ' + LIST_FILE + ' does not name the block ' + mark + ' of ' + path + ', nothing is built.');
    const source = read(path);
    if (source === null || source === undefined) throw new Error('source files: ' + path + ' is missing, nothing is built.');
    const block = blockOf(source, mark);
    if (block === null) throw new Error('source files: ' + path + ' does not hold the block ' + mark + ' exactly once, nothing is built.');
    if (sha256(block) !== listed.sha256) throw new Error('source files: the block ' + mark + ' of ' + path + ' has the checksum ' + sha256(block) + ', the list demands ' + listed.sha256 + ', nothing is built.');
    if (/<\/script/i.test(block)) throw new Error('source files: the block ' + mark + ' contains a closing script tag, nothing is built.');
    return before + block + after;
  });
  if (readable !== places) throw new Error('source files: a place of a block is not readable, nothing is built.');
  return filled;
}

/* For a finished text that goes out: the block `mark` stands in it exactly once and has the checksum of the list (`raw`, the text of LIST_FILE of the same
   commit or folder). Filling alone cannot see that a place was removed, misspelt or doubled, or that a block was already there and changed. */
function demandBlock(text, mark, raw) {
  readList(raw);
  const listed = (JSON.parse(raw).blocks || []).filter((b) => b && b.mark === mark);
  if (listed.length !== 1) throw new Error('source files: ' + LIST_FILE + ' does not name the block ' + mark + ' exactly once, nothing is built.');
  const marks = (side) => text.split('// ==' + mark + ':' + side + '==').length - 1, block = blockOf(text, mark);
  if (block === null || marks('BEGIN') !== 1 || marks('END') !== 1) throw new Error('source files: the finished text does not hold the block ' + mark + ' exactly once, nothing is built.');
  if (sha256(block) !== listed[0].sha256) throw new Error('source files: the block ' + mark + ' in the finished text has the checksum ' + sha256(block) + ', the list demands ' + listed[0].sha256 + ', nothing is built.');
}

/* `read(path)` returns a file of the same commit or folder as the application, or null. */
function insertSourceFiles(raw, read) {
  const text = insertBlocks(raw, read);
  if (!text.includes('/* SOURCE-FILE:BEGIN ')) return text;
  let files = null;
  const taken = new Set();
  const filled = text.replace(PLACE, (_, before, path, constant, after) => {
    files = files || readList(read(LIST_FILE));
    const listed = files.find((f) => f.path === path);
    if (!listed) throw new Error('source files: ' + LIST_FILE + ' does not name ' + path + ', nothing is built.');
    if (taken.has(path)) throw new Error('source files: ' + path + ' has two places, nothing is built.');
    taken.add(path);
    const source = read(path);
    if (source === null || source === undefined) throw new Error('source files: ' + path + ' is missing, nothing is built.');
    if (sha256(source) !== listed.sha256) throw new Error('source files: ' + path + ' has the checksum ' + sha256(source) + ', the list demands ' + listed.sha256 + ', nothing is built.');
    const found = checkSourceFile(path, source, text);
    if (found.length) throw new Error('source files: ' + path + ' is refused, nothing is built:\n  ' + found.join('\n  '));
    return before.replace(/const [A-Z0-9_]+ = $/, '') + source.trimEnd() + '\nconst ' + constant + ' = ' + functionName(path) + '()' + after;
  });
  /* A place that is neither filled nor readable would silently leave the application without its code. */
  const open = [...filled.matchAll(/\/\* SOURCE-FILE:BEGIN (\S+)/g)].filter((m) => !filled.slice(m.index, filled.indexOf('/* SOURCE-FILE:END */', m.index)).includes(' = ' + functionName(m[1]) + '();'));
  if (open.length) throw new Error('source files: the place of ' + open.map((m) => m[1]).join(', ') + ' is not readable, nothing is built.');
  return filled;
}

/* For checks that read code: every file the build puts in, the formats and the others, as [{ path, text }]. A check goes through them file by file, so a
   finding belongs to the function of its own file. A folder without both lists has none; a listed file that is missing is an error. */
function allSourceFiles(root) {
  const fs = require('node:fs'), at = require('node:path');
  const formats = require('./format-code.js');
  const read = (name) => (fs.existsSync(at.join(root, name)) ? fs.readFileSync(at.join(root, name), 'utf8') : null);
  const lists = [read(formats.LIST_FILE), read(LIST_FILE)];
  if (lists.every((raw) => raw === null)) return [];
  const names = [...formats.readList(lists[0]).map((f) => 'formats/' + f.format + '.js'), ...readList(lists[1]).map((f) => f.path)];
  return names.map((name) => {
    const text = read(name);
    if (text === null) throw new Error('source files: ' + name + ' is listed but missing');
    return { path: name, text };
  });
}

const textsOf = (root) => Object.fromEntries(allSourceFiles(root).map((f) => [f.path, f.text]));

/* The name of the function that a line of a source file stands in: the last one that began before it, indented as they all are there. */
function functionAtLine(text, line) {
  const lines = text.split('\n');
  for (let i = line - 1; i >= 0; i--) { const m = /^\s*(?:async )?function ([\w$]+)\s*\(/.exec(lines[i]); if (m) return m[1]; }
  return '';
}

/* A source file cannot name escapeHTML of the application. `escaped(` counts as masked only in a file with exactly this definition: it replaces & < > and
   both quotation marks (tests/textknoten-verkettung-waechter.test.js runs it). Everywhere else in the file the name may only stand as a call: a parameter,
   a second definition or any other use could hide the function, and then nothing counts as masked. */
const ESCAPED = "const escaped = (text) => String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;').replace(/'/g, '&#39;');";
function definesEscaped(text) {
  const lines = text.split('\n'), rest = lines.filter((line) => line.trim() !== ESCAPED);
  return rest.length === lines.length - 1 && !/\bescaped\b(?!\()|\bfunction\s*\*?\s*escaped\b/.test(rest.join('\n'));
}

module.exports = { demandBlock, blockOf, textsOf, functionAtLine, definesEscaped, ESCAPED, allSourceFiles, insertSourceFiles, checkSourceFile, functionsOf, readList, functionName, LIST_FILE, SERVICE_LIST_FILE, readServiceList, checkServiceFiles };

if (require.main === module) {
  const fs = require('node:fs'), path = require('node:path');
  const root = path.join(__dirname, '..', '..');
  if (!process.argv.includes('--write')) { console.error('Usage: node tools/lib/source-files.js --write'); process.exit(2); }
  for (const file of [LIST_FILE, SERVICE_LIST_FILE]) {
    const list = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    list.files = list.files.map((f) => ({ path: f.path, sha256: sha256(fs.readFileSync(path.join(root, f.path), 'utf8')) }));
    if (list.blocks) list.blocks = list.blocks.map((b) => ({ path: b.path, mark: b.mark, sha256: sha256(blockOf(fs.readFileSync(path.join(root, b.path), 'utf8'), b.mark)) }));
    fs.writeFileSync(path.join(root, file), JSON.stringify(list, null, 1) + '\n');
  }
}
