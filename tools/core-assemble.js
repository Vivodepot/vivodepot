#!/usr/bin/env node
'use strict';
/* core-assemble.js — concatenates source files in a fixed order into one HTML file.
   No transforming, no inserting, no network: the artifact is the succession of the bytes of its source files.

     node tools/core-assemble.js <folder> <name.html> --write <file>    writes the artifact
     node tools/core-assemble.js <folder> <name.html> --check <file>    exit 1 if the file does not match

   Layout: <folder>/<name.html>.order names one file in <folder>/<name>/ per line, in the form group/0010-what.js or .html.
   The numbers increase across all groups. Rejected is whatever would silently give a different artifact: missing, duplicate, swapped
   or unnamed files, links, CR, BOM, empty files, a missing final line break, invalid UTF-8.
   Writing goes to a side file that is then renamed; on an error the old state stays.
   Test: tests/core-assemble.test.js */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const fail = (text) => { throw new Error(text); };

/* The reason why a content does not qualify as a source file, otherwise null. */
function contentDefect(b) {
  if (!b.length) return 'empty';
  if (b.includes(13)) return 'CR line ending';
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return 'BOM';
  if (b[b.length - 1] !== 10) return 'does not end with a line break';
  if (Buffer.compare(Buffer.from(b.toString('utf8'), 'utf8'), b)) return 'not valid UTF-8';
  return null;
}

function rootOf(folder, name) {
  if (!/^[a-z0-9-]+\.html$/.test(name || '')) fail('invalid artifact name: ' + name);
  return path.join(folder, name.slice(0, -'.html'.length));
}

function readOrder(folder, name) {
  rootOf(folder, name);
  const raw = fs.readFileSync(path.join(folder, name + '.order'), 'utf8');
  if (!raw.endsWith('\n') || raw.includes('\r')) fail('order file: wrong line endings');
  const order = raw.slice(0, -1).split('\n');
  const seen = new Set();
  let previous = -1;
  for (const f of order) {
    const m = /^[a-z]+\/(\d{4})-[a-z0-9-]+\.(?:js|html)$/.exec(f) || fail('invalid name: ' + f);
    if (seen.has(f)) fail('duplicate: ' + f);
    seen.add(f);
    if (Number(m[1]) <= previous) fail('order swapped or number used twice: ' + f);
    previous = Number(m[1]);
  }
  return order;
}

/* Per source file { f, b }, in the order of the artifact. */
function readParts(folder, name) {
  const order = readOrder(folder, name);
  const root = rootOf(folder, name);
  const named = new Set(order);
  for (const e of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (e.isDirectory()) continue;
    const f = path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/');
    if (!e.isFile()) fail('not a regular file: ' + f);
    if (!named.has(f)) fail('is in the folder but not in the order file: ' + f);
  }
  return order.map((f) => {
    const file = path.join(root, f);
    if (!fs.existsSync(file)) fail('missing: ' + f);
    const b = fs.readFileSync(file);
    const defect = contentDefect(b);
    if (defect) fail(defect + ': ' + f);
    return { f, b };
  });
}

/* The folder of the source files in the repo. As long as it does not exist, nothing changes in any tool. */
const SOURCE_DIR = 'core-source';
/* The HTML files that have source files in <root>/core-source/; empty without the folder. */
function sourceApps(root) {
  const d = path.join(root, SOURCE_DIR);
  if (!fs.existsSync(d)) return [];
  const apps = fs.readdirSync(d).filter((f) => f.endsWith('.html.order')).map((f) => f.slice(0, -'.order'.length)).sort();
  if (!apps.length) fail(SOURCE_DIR + '/ without an order file');
  return apps;
}
/* Which HTML file does a repo path under core-source/ (source file or order file) belong to? Otherwise null. */
function sourceAppOf(rel) {
  const m = new RegExp('^' + SOURCE_DIR + '/([a-z0-9-]+)(?:/|\\.html\\.order$)').exec(rel);
  return m ? m[1] + '.html' : null;
}

/* Which of these paths are proven source files: named in the order file of an app, and together byte for byte that app. `read(path)` gives
   the text of a state, which can be the working tree, the index or a commit. One changed file without its app proves none of them. */
function provenSources(paths, read) {
  const all = new Set(paths);
  const proven = new Set();
  for (const list of all) {
    const app = sourceAppOf(list);
    if (!app || list !== SOURCE_DIR + '/' + app + '.order') continue;
    const folder = SOURCE_DIR + '/' + app.slice(0, -'.html'.length) + '/';
    const files = String(read(list) || '').split('\n').filter(Boolean).map((f) => folder + f);
    if (!files.length || !files.every((f) => all.has(f)) || files.map((f) => read(f)).join('') !== read(app)) continue;
    for (const f of [list, ...files]) proven.add(f);
  }
  return proven;
}

const assemble = (folder, name) => Buffer.concat(readParts(folder, name).map((t) => t.b));

/* Writes all files or none: first every side file, then rename. If a rename fails, the files already replaced get their old
   content back. */
function safeWrite(files) {
  const plan = files.map(({ path: file, content }) => ({
    file, content, side: file + '.new-' + process.pid, old: fs.existsSync(file) ? fs.readFileSync(file) : null,
  }));
  const done = [];
  try {
    for (const p of plan) fs.writeFileSync(p.side, p.content);
    for (const p of plan) { fs.renameSync(p.side, p.file); done.push(p); }
  } catch (e) {
    for (const p of done) { if (p.old === null) fs.rmSync(p.file, { force: true }); else fs.writeFileSync(p.file, p.old); }
    throw e;
  } finally {
    for (const p of plan) fs.rmSync(p.side, { force: true });
  }
}

module.exports = { SOURCE_DIR, sourceApps, sourceAppOf, provenSources, assemble, readParts, rootOf, contentDefect, safeWrite };

if (require.main === module) {
  const [folder, name, mode, file, ...rest] = process.argv.slice(2);
  try {
    if (!file || rest.length || !['--write', '--check'].includes(mode)) fail('usage: <folder> <name.html> --write|--check <file>');
    const b = assemble(folder, name);
    const h = crypto.createHash('sha256').update(b).digest('hex');
    if (mode === '--write') {
      safeWrite([{ path: file, content: b }]);
      console.log(h + '  ' + name);
    } else {
      if (Buffer.compare(b, fs.readFileSync(file))) fail('artifact does not match the source files: ' + file);
      console.log('same  ' + h);
    }
  } catch (e) { console.error('RED: ' + e.message); process.exitCode = 1; }
}
