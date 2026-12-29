#!/usr/bin/env node
'use strict';
/* core-source-sync.js — keeps core-source/ and the HTML files the same during the build.
   Without core-source/ it does nothing and exits with 0.

     node tools/core-source-sync.js --assemble         before the generators: write every HTML file from its source files
     node tools/core-source-sync.js --split-back       after the generators: split back what they wrote into the HTML files
     node tools/core-source-sync.js --split-back-csp   after csp-bauen: only the file of the content security policy may change
     node tools/core-source-sync.js --check            compare only
     node tools/core-source-sync.js --check --index | --commit <commit>   compare the staged state or a commit (hooks)
     The app files named by an order file in the state before must still have one: compared with HEAD (--index), the parent (--commit)
     or the state named with --after <commit> (pre-push: the state on the server).
     Plus --root <folder> for another state (tests).

   --assemble overwrites no work that exists only in the HTML file. The file is replaced only if it is the state last written here,
   or the state of HEAD, during a pick also that of the picked commit (CHERRY_PICK_HEAD) or the merge of both. A commit counts only
   if its HTML file matches its own source files: a commit that was not carried over and changes only the HTML file would otherwise
   be silently lost. In every other case the run ends red and names the way back into the source files.
   Every step checks all HTML files before it writes the first one.
   Test: tests/core-source-sync.test.js */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { SOURCE_DIR, sourceApps, provenSources, readParts, assemble, safeWrite } = require('./core-assemble.js');
const { splitBack, openBoundaries, doubtLine } = require('./core-split-back.js');
const { ohneGitUmgebung } = require('./lib/ohne-git-umgebung.js');

const same = (a, b) => Buffer.compare(a, b) === 0;
const digest = (b) => crypto.createHash('sha256').update(b).digest('hex');

function git(root, args) {
  const r = spawnSync('git', args, { cwd: root, env: ohneGitUmgebung(), maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout : null;
}

/* The state last written or split back here, in the git directory of this working tree. */
function markerFile(root, name) {
  const p = git(root, ['rev-parse', '--git-path', 'vd-core-source-' + name + '.sha256']);
  return p ? path.resolve(root, p.toString('utf8').trim()) : null;
}
function setMarker(root, name, content) {
  const d = markerFile(root, name);
  if (d) fs.writeFileSync(d, digest(content) + '\n');
}

function sourcePaths(root, commit) {
  const args = commit ? ['ls-tree', '-r', '-z', '--name-only', commit, '--', SOURCE_DIR + '/'] : ['ls-files', '-z', '--cached', '--', SOURCE_DIR + '/'];
  const list = git(root, args);
  if (!list) throw new Error('state cannot be read: ' + (commit || 'index'));
  return list.toString('utf8').split('\0').filter(Boolean);
}
const orderFiles = (paths) => paths.filter((p) => /^[^/]+\/[^/]+\.order$/.test(p));

/* The state before: named, or HEAD for the index and the parent for a commit. The very first commit has none. */
function stateBefore(root, commit, after) {
  if (after) return after;
  const before = commit ? commit + '^' : 'HEAD';
  return git(root, ['rev-parse', '--verify', '--quiet', before + '^{commit}']) ? before : null;
}

/* Compares a commit or, with an empty name, the staged state. Reads git only, so an unstaged file in the working tree cannot hide a gap. */
function checkState(root, commit, after) {
  const paths = sourcePaths(root, commit);
  const before = stateBefore(root, commit, after);
  const gone = before ? orderFiles(sourcePaths(root, before)).filter((p) => !paths.includes(p)) : [];
  if (gone.length) throw new Error('source files have disappeared since ' + before + ', the order file is missing: ' + gone.join(', '));
  if (!paths.length) return ['no ' + SOURCE_DIR + '/, nothing to do'];
  // latin1 keeps every byte apart; utf8 would turn different invalid bytes into the same replacement character.
  const texts = new Map();
  const read = (p) => {
    if (!texts.has(p)) { const b = git(root, ['show', commit + ':' + p]); texts.set(p, b && b.toString('latin1')); }
    return texts.get(p);
  };
  const proven = provenSources(paths, read);
  const open = paths.filter((p) => !proven.has(p));
  if (open.length) throw new Error('source files and HTML file do not match in ' + (commit || 'the staged state') + ': ' + open.slice(0, 5).join(', ')
    + (open.length > 5 ? ' and ' + (open.length - 5) + ' more' : ''));
  return [];
}

/* The HTML file of a commit, if it matches its source files; otherwise null. */
function consistentState(root, commit, name) {
  const actual = git(root, ['show', commit + ':' + name]);
  const list = git(root, ['show', commit + ':' + SOURCE_DIR + '/' + name + '.order']);
  if (!actual || !list) return null;
  const base = commit + ':' + SOURCE_DIR + '/' + name.replace(/\.html$/, '') + '/';
  const parts = list.toString('utf8').split('\n').filter(Boolean).map((f) => git(root, ['show', base + f]));
  return parts.every(Boolean) && same(Buffer.concat(parts), actual) ? actual : null;
}

function onlyHere(root, name, actual) {
  const d = markerFile(root, name);
  if (d && fs.existsSync(d) && fs.readFileSync(d, 'utf8').trim() === digest(actual)) return false;
  const head = consistentState(root, 'HEAD', name);
  if (head && same(head, actual)) return false;
  if (!git(root, ['rev-parse', '--verify', '--quiet', 'CHERRY_PICK_HEAD'])) return true;
  const pick = consistentState(root, 'CHERRY_PICK_HEAD', name);
  if (pick && same(pick, actual)) return false;
  const merged = head && pick ? git(root, ['show', ':0:' + name]) : null;
  return !(merged && same(merged, actual));
}

function forward(root, apps, folder) {
  const plan = apps.map((name) => {
    const file = path.join(root, name);
    return { name, path: file, content: assemble(folder, name), actual: fs.existsSync(file) ? fs.readFileSync(file) : null };
  });
  for (const p of plan) {
    if (p.actual && !same(p.actual, p.content) && onlyHere(root, p.name, p.actual)) {
      throw new Error(p.name + ' carries a change that is not in ' + SOURCE_DIR + '/. Split it back first: node tools/core-split-back.js '
        + SOURCE_DIR + ' ' + p.name + ' ' + p.name + ' --write');
    }
  }
  const stale = plan.filter((p) => !p.actual || !same(p.actual, p.content));
  safeWrite(stale);
  for (const p of plan) setMarker(root, p.name, p.content);
  return stale.map((p) => 'written ' + p.name);
}

/* The one source file with the line of the content security policy; the pattern belongs to csp-bauen. */
function policyFile(folder, name) {
  const { META } = require('./csp-bauen.js');
  const m = new RegExp(META.source, META.flags.replace('g', ''));
  const d = readParts(folder, name).filter((t) => /\.html$/.test(t.f) && m.test(t.b.toString('utf8'))).map((t) => t.f);
  if (d.length !== 1) throw new Error(name + ': expected exactly one source file with the content security policy, found ' + d.length);
  return d[0];
}

function backward(root, apps, folder, cspOnly) {
  const plan = [];
  const lines = [];
  for (const name of apps) {
    const next = fs.readFileSync(path.join(root, name));
    const r = splitBack(folder, name, next, cspOnly ? { only: [policyFile(folder, name)] } : {});
    lines.push(...r.doubts.map(doubtLine));
    const open = openBoundaries(name, r.doubts, new Set());
    if (open.length) throw new Error(open.join('\nRED: '));
    plan.push(...r.changed);
    lines.push(...r.changed.map((t) => 'changed ' + name + ': ' + t.f));
  }
  safeWrite(plan);
  check(root, apps, folder);
  for (const name of apps) setMarker(root, name, fs.readFileSync(path.join(root, name)));
  return lines;
}

function check(root, apps, folder) {
  const differing = apps.filter((name) => !fs.existsSync(path.join(root, name)) || !same(assemble(folder, name), fs.readFileSync(path.join(root, name))));
  if (differing.length) throw new Error('does not match ' + SOURCE_DIR + '/: ' + differing.join(', '));
  return [];
}

function sync(root, mode) {
  const apps = sourceApps(root);
  if (!apps.length) return ['no ' + SOURCE_DIR + '/, nothing to do'];
  const folder = path.join(root, SOURCE_DIR);
  if (mode === '--assemble') return forward(root, apps, folder);
  if (mode === '--split-back') return backward(root, apps, folder, false);
  if (mode === '--split-back-csp') {
    const lines = backward(root, apps, folder, true);
    const r = spawnSync(process.execPath, [path.join(__dirname, 'csp-bauen.js'), '--check', '--wurzel', root], { encoding: 'utf8', env: ohneGitUmgebung() });
    if (r.status !== 0) throw new Error('csp-bauen --check: ' + String(r.stderr || r.stdout).trim());
    return lines;
  }
  return check(root, apps, folder);
}

module.exports = { checkState, sync, policyFile };

if (require.main === module) {
  const argv = process.argv.slice(2);
  try {
    const i = argv.indexOf('--root');
    const root = i >= 0 ? path.resolve(argv.splice(i, 2)[1] || '') : path.join(__dirname, '..');
    const a = argv.indexOf('--after');
    const after = a >= 0 ? argv.splice(a, 2)[1] : null;
    if (a >= 0 && !after) throw new Error('--after needs a commit');
    const c = argv.indexOf('--commit');
    const commit = c >= 0 ? argv.splice(c, 2)[1] : argv.includes('--index') ? '' : null;
    if (c >= 0 && !commit) throw new Error('--commit needs a commit');
    if (commit === '') argv.splice(argv.indexOf('--index'), 1);
    if (commit !== null && (argv.length !== 1 || argv[0] !== '--check')) throw new Error('--index and --commit only with --check');
    if (after && !commit) throw new Error('--after only with --commit');
    // With --check nothing is ever written, no matter which mode stands next to it.
    const mode = argv.includes('--check') ? '--check' : argv[0];
    const unknown = argv.filter((a) => !['--assemble', '--split-back', '--split-back-csp', '--check'].includes(a));
    if (!mode || unknown.length || (mode !== '--check' && argv.length > 1)) throw new Error('usage: --assemble | --split-back | --split-back-csp | --check [--index | --commit <commit> [--after <commit>]] [--root <folder>]');
    for (const z of commit === null ? sync(root, mode) : checkState(root, commit, after)) console.log('[core-source] ' + z);
  } catch (e) { console.error('RED: ' + e.message); process.exitCode = 1; }
}
