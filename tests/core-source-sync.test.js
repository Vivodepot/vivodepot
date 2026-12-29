'use strict';
/* The reconciliation between core-source/ and the HTML files during the build, on a made-up mini page in a throwaway repo:
   the three steps, the abort after the CSP step and the protection of a change that exists only in the HTML file. Without the
   folder the tool does nothing. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const { NAME, POLICY, withRepo } = require('./helfer/core-source-mini.js');
const KI = require('../tools/kern-inventur.js');

const PIECE = 'core-source/vivodepot/core/0040-one.js';

test('[core-source·build] a changed source file runs through the three steps: only it and the content policy change, --check green', () => withRepo((r) => {
  r.change(r.path('core/0040-one.js'), 'return 1', 'return 11');
  assert.equal(r.run('--check').status, 1, 'before the build the HTML file does not match');
  r.ok('--assemble');
  r.ok('--split-back');
  assert.equal(r.csp('--check').status, 1, 'the checksum of the script is outdated');
  assert.equal(r.csp().status, 0);
  r.ok('--split-back-csp');
  assert.deepEqual(r.changed(), ['core-source/vivodepot/core/0040-one.js', 'core-source/vivodepot/' + POLICY, NAME]);
  r.ok('--check');
  assert.equal(r.csp('--check').status, 0);
  // A second run after a further change does not take its own HTML file for manual work.
  r.change(r.path('core/0040-one.js'), 'return 11', 'return 12');
  r.ok('--assemble');
  assert.match(r.html(), /return 12/);
}));

test('[core-source·CSP·red proof] if the CSP step changes more than the file of the content policy, the run ends red and writes nothing', () => withRepo((r) => {
  r.change(r.path('core/0040-one.js'), 'return 1', 'return 11');
  r.ok('--assemble');
  assert.equal(r.csp().status, 0);
  r.change(path.join(r.d, NAME), '<p>End</p>', '<p>Foreign</p>');
  const before = r.changed();
  const e = r.run('--split-back-csp');
  assert.equal(e.status, 1);
  assert.match(e.stderr, /changes more than page\/0020-content-policy\.html: page\/0070-end\.html\nNothing written/);
  assert.deepEqual(r.changed(), before);
  assert.equal(r.changed().includes('core-source/vivodepot/' + POLICY), false, 'the allowed file also stays untouched');
  // Red proof: without the lock the foreign change would go along.
  r.ok('--split-back');
  assert.ok(r.changed().includes('core-source/vivodepot/page/0070-end.html'));
}));

test('[core-source·build·red proof] an HTML file changed by hand is not overwritten', () => withRepo((r) => {
  r.change(path.join(r.d, NAME), 'return 2', 'return 22');
  const manual = r.html();
  const e = r.run('--assemble');
  assert.equal(e.status, 1);
  assert.match(e.stderr, /not in core-source\/.*core-split-back\.js core-source vivodepot\.html vivodepot\.html --write/);
  assert.equal(r.html(), manual);
  r.ok('--split-back');
  r.ok('--assemble');
  assert.equal(r.html(), manual, 'after splitting back the source file carries the change');
}));

test('[core-source·build·red proof] a commit that changes only the HTML file is not lost', () => withRepo((r) => {
  r.change(path.join(r.d, NAME), 'return 2', 'return 22');
  r.g(['commit', '-q', '-am', 'feat: not carried over']);
  const e = r.run('--assemble');
  assert.equal(e.status, 1, 'the state of HEAD counts only if it matches its source files');
  assert.match(e.stderr, /not in core-source\//);
  assert.match(r.html(), /return 22/);
}));

test('[core-source·without folder] without core-source/ no call does anything; an unknown call is red', () => withRepo((r) => {
  for (const mode of ['--assemble', '--split-back', '--split-back-csp', '--check']) assert.match(r.ok(mode).stdout, /nothing to do/);
  assert.deepEqual(r.changed(), []);
  assert.equal(r.run('--whatever').status, 1);
}, { source: false }));

/* ── The staged state and a commit, as the hooks ask ── */
test('[core-source·hooks·red proof] only one of the two sides staged is red, even if the working tree matches; both sides are green', () => withRepo((r) => {
  const staged = ['--check', '--index'];
  r.ok(staged);
  r.change(r.path('core/0040-one.js'), 'return 1', 'return 11');
  r.ok('--assemble');
  r.g(['add', PIECE]);
  r.ok('--check');
  const e = r.run(staged);
  assert.equal(e.status, 1, 'the HTML file is not staged');
  assert.match(e.stderr, /do not match in the staged state/);
  r.g(['reset', '-q']); r.g(['add', NAME]);
  assert.equal(r.run(staged).status, 1, 'the source file is not staged');
  r.g(['add', PIECE]);
  r.ok(staged);
}));

test('[core-source·hooks·red proof] a commit is measured by itself, whatever the working tree holds', () => withRepo((r) => {
  r.change(r.path('core/0040-one.js'), 'return 1', 'return 11');
  r.ok('--assemble');
  r.ok('--check');
  r.g(['commit', '-q', '-m', 'only the source file', '--', PIECE]);
  assert.equal(r.run(['--check', '--commit', 'HEAD']).status, 1);
  r.g(['commit', '-q', '-am', 'with the HTML file']);
  r.ok(['--check', '--commit', 'HEAD']);
  assert.equal(r.run(['--check', '--commit', 'no-such-commit']).status, 1, 'an unreadable state is not green');
  assert.equal(r.run(['--assemble', '--index']).status, 1, 'the two switches only compare');
}));

test('[core-source·hooks·red proof] a file outside the order file and a missing source file are red', () => withRepo((r) => {
  fs.writeFileSync(r.path('core/0045-extra.js'), 'const extra = 1;\n');
  r.g(['add', '.']);
  assert.match(r.run(['--check', '--index']).stderr, /core\/0045-extra\.js/);
  r.g(['rm', '-q', '--cached', 'core-source/vivodepot/core/0045-extra.js']);
  r.ok(['--check', '--index']);
  r.g(['rm', '-q', '--cached', PIECE]);
  assert.equal(r.run(['--check', '--index']).status, 1);
}));

test('[core-source·hooks·red proof] source files that have disappeared are red, staged, committed and against the state on the server', () => withRepo((r) => {
  const start = r.g(['rev-parse', 'HEAD']);
  r.g(['rm', '-q', '-r', 'core-source']);
  assert.match(r.run(['--check', '--index']).stderr, /disappeared since HEAD.*vivodepot\.html\.order/);
  r.g(['commit', '-q', '-m', 'without the source files']);
  assert.match(r.run(['--check', '--commit', 'HEAD']).stderr, /disappeared since HEAD\^/);
  r.g(['commit', '-q', '--allow-empty', '-m', 'one more']);
  r.ok(['--check', '--commit', 'HEAD']);
  assert.match(r.run(['--check', '--commit', 'HEAD', '--after', start]).stderr, /disappeared/, 'two commits later only the state on the server shows it');
  assert.equal(r.run(['--check', '--commit', 'HEAD', '--after', 'no-such-commit']).status, 1);
  assert.equal(r.run(['--check', '--index', '--after', start]).status, 1);
}));

test('[core-source·hooks·red proof] two different invalid bytes are not the same', () => withRepo((r) => {
  const swap = (file, byte) => {
    const b = fs.readFileSync(file);
    const i = b.indexOf('return 1');
    b[i + 7] = byte;
    fs.writeFileSync(file, b);
  };
  swap(r.path('core/0040-one.js'), 0xff);
  swap(path.join(r.d, NAME), 0xfe);
  r.g(['add', '.']);
  assert.equal(r.run(['--check', '--index']).status, 1);
}));

test('[core-source·core lock·red proof] matching source files are counted once, in the HTML file; one changed byte makes every piece a core file', () => withRepo((r) => {
  const { standCommit } = KI.LITERAL_READERS;
  assert.deepEqual(KI.kernDateien(r.d), [NAME]);
  assert.deepEqual([...standCommit(r.d, 'HEAD').dateien.keys()], [NAME]);
  r.change(r.path('core/0040-one.js'), 'return 1', "return 'hidden'");
  const open = KI.kernDateien(r.d);
  assert.ok(open.includes(PIECE) && open.includes('core-source/' + NAME + '.order'), 'a changed file with the old HTML file is not exempt');
  r.ok('--assemble');
  assert.deepEqual(KI.kernDateien(r.d), [NAME], 'now the literal stands in the HTML file and is counted there');
  r.g(['commit', '-q', '-m', 'only the source file', '--', PIECE]);
  assert.ok([...standCommit(r.d, 'HEAD').dateien.keys()].includes(PIECE));
}));

test('[core-source·core lock·red proof] the core lock itself: splitting alone is green; a new sentence in a source file is red, joined or not; so is a file outside the app', () => withRepo((r) => {
  const LOCK = path.join(__dirname, '..', 'tools', 'kern-inventur.js');
  const SENTENCE = "el.textContent = 'Bitte wählen Sie eine Datei aus'; return 1";
  fs.mkdirSync(path.join(r.d, 'bereiche'));
  fs.copyFileSync(path.join(__dirname, '..', 'bereiche', 'bereiche.json'), path.join(r.d, 'bereiche', 'bereiche.json'));
  r.g(['rm', '-q', '-r', '--cached', 'core-source']);
  r.g(['add', 'bereiche']);
  r.g(['commit', '-q', '-m', 'in one piece']);
  const lock = () => { r.g(['add', '-A']); const e = spawnSync(process.execPath, [LOCK, '--repo', r.d, '--gegen', 'HEAD', '--index'], { encoding: 'utf8', env: ohneGitUmgebung() }); return { rc: e.status, text: e.stdout + e.stderr }; };
  const split = lock();
  assert.equal(split.rc, 0, split.text);
  r.g(['commit', '-q', '-m', 'split']);

  r.change(r.path('core/0040-one.js'), 'return 1', SENTENCE);
  const apart = lock();
  assert.equal(apart.rc, 1, apart.text);
  assert.ok(apart.text.includes(PIECE), 'not joined: counted in the source file');
  r.ok('--assemble');
  const joined = lock();
  assert.equal(joined.rc, 1, joined.text);
  assert.ok(joined.text.includes(NAME) && !joined.text.includes(PIECE), 'joined: counted once, in the HTML file');
  r.g(['reset', '-q', '--hard']);

  fs.writeFileSync(r.path('core/0045-extra.js'), "el.textContent = 'Bitte wählen Sie eine Datei aus';\n");
  const outside = lock();
  assert.equal(outside.rc, 1, outside.text);
  assert.ok(outside.text.includes('core/0045-extra.js'));
}));

test('[core-source·core lock·red proof] a file that no order file names is a core file', () => withRepo((r) => {
  fs.writeFileSync(r.path('core/0045-extra.js'), "const extra = 'x';\n");
  assert.deepEqual(KI.kernDateien(r.d), ['core-source/vivodepot/core/0045-extra.js', NAME]);
}));
