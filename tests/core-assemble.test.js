'use strict';
/* Assembling and splitting back on a made-up mini page: the artifact is byte-identical, every violation reports RED with its
   reason, a failed write leaves the old state in place, a fresh clone changes no line endings. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const { assemble, safeWrite } = require('../tools/core-assemble.js');
const { splitBack, openBoundaries } = require('../tools/core-split-back.js');

const ASSEMBLE = path.join(__dirname, '..', 'tools', 'core-assemble.js');
const SPLIT = path.join(__dirname, '..', 'tools', 'core-split-back.js');
const NAME = 'mini.html';
const PARTS = [
  ['page/0010-head.html', '<!DOCTYPE html>\n<title>Mini – Exercise</title>\n<script>\n'],
  ['crypto/0020-seal.js', 'function seal(a) {\n  return a + 1;\n}\n'],
  ['generated/0030-list.js', 'const LIST_ERZEUGT = [\n  1,\n  2,\n];\n'],
  ['core/0040-display.js', 'function display(b) {\n  return seal(b);\n}\n'],
  ['page/0050-footer.html', '</script>\n<p>End of the mini page</p>\n'],
];
const WHOLE = PARTS.map((t) => t[1]).join('');

function withPage(fn) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'core-mini-'));
  try {
    const s = { d, folder: path.join(d, 'source'), list: path.join(d, 'source', NAME + '.order'), artifact: path.join(d, NAME) };
    s.path = (f) => path.join(s.folder, 'mini', f);
    for (const [f, t] of PARTS) { fs.mkdirSync(path.dirname(s.path(f)), { recursive: true }); fs.writeFileSync(s.path(f), t); }
    fs.writeFileSync(s.list, PARTS.map((t) => t[0] + '\n').join(''));
    fs.writeFileSync(s.artifact, WHOLE);
    return fn(s);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
const run = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8', env: ohneGitUmgebung() });
const check = (s) => run(ASSEMBLE, s.folder, NAME, '--check', s.artifact);
const change = (file, fn) => fs.writeFileSync(file, fn(fs.readFileSync(file, 'utf8')));

test('[core source files] assembling is pure concatenation, --write and --check fit together', () => withPage((s) => {
  assert.equal(assemble(s.folder, NAME).toString('utf8'), WHOLE);
  assert.equal(check(s).status, 0);
  fs.rmSync(s.artifact);
  assert.equal(run(ASSEMBLE, s.folder, NAME, '--write', s.artifact).status, 0);
  assert.equal(fs.readFileSync(s.artifact, 'utf8'), WHOLE);
}));

/* ── Red proofs: each case violates exactly one thing and must turn red with the matching reason ── */
const F = 'core/0040-display.js';
const RED = [
  ['one byte changed in a source file', /does not match/, (s) => change(s.path(F), (t) => t.replace('seal(b)', 'seal(c)'))],
  ['one byte changed by hand in the artifact', /does not match/, (s) => change(s.artifact, (t) => t.replace('End', 'Ent'))],
  ['order swapped', /swapped/, (s) => change(s.list, (t) => t.replace(/^(.*\n)(.*\n)/, '$2$1'))],
  ['content of two files swapped', /does not match/, (s) => {
    const a = s.path('crypto/0020-seal.js');
    const b = s.path(F);
    const content = fs.readFileSync(a);
    fs.copyFileSync(b, a);
    fs.writeFileSync(b, content);
  }],
  ['file missing', /missing: core\/0040/, (s) => fs.rmSync(s.path(F))],
  ['line missing in the order file', /not in the order file/, (s) => change(s.list, (t) => t.replace(F + '\n', ''))],
  ['file and line missing together', /does not match/, (s) => { fs.rmSync(s.path(F)); change(s.list, (t) => t.replace(F + '\n', '')); }],
  ['file twice in the order file', /duplicate: core/, (s) => change(s.list, (t) => t.replace(F + '\n', F + '\n' + F + '\n'))],
  ['copy under a second name', /not in the order file/, (s) => fs.copyFileSync(s.path(F), s.path('core/0040-display-2.js'))],
  ['CRLF line endings', /CR line ending/, (s) => change(s.path(F), (t) => t.replace(/\n/g, '\r\n'))],
  ['line break at the end of the file missing', /does not end with a line break/, (s) => change(s.path(F), (t) => t.slice(0, -1))],
  ['BOM at the start', /BOM/, (s) => change(s.path(F), (t) => '\ufeff' + t)],
  ['empty file', /empty: core/, (s) => fs.writeFileSync(s.path(F), '')],
  ['link instead of a file', /not a regular file/, (s) => { const target = path.join(s.d, 'elsewhere.js'); fs.renameSync(s.path(F), target); fs.symlinkSync(target, s.path(F)); }],
];
test('[core source files] there are 14 red proofs', () => assert.equal(RED.length, 14));
for (const [what, reason, disturb] of RED) {
  test('[core source files·red proof] ' + what, () => withPage((s) => {
    disturb(s);
    const r = check(s);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /^RED: /);
    assert.match(r.stderr, reason);
  }));
}

/* ── Writing: side file, then rename ── */
test('[core source files·writing] red source files leave the old artifact in place', () => withPage((s) => {
  fs.rmSync(s.path(F));
  assert.equal(run(ASSEMBLE, s.folder, NAME, '--write', s.artifact).status, 1);
  assert.equal(fs.readFileSync(s.artifact, 'utf8'), WHOLE);
  assert.deepEqual(fs.readdirSync(s.d).sort(), [NAME, 'source']);
}));

test('[core source files·writing] if writing or renaming aborts, the old state is complete and no side file is left', (t) => withPage((s) => {
  const two = path.join(s.d, 'two.html');
  fs.writeFileSync(two, 'old two\n');
  const files = [{ path: s.artifact, content: 'new one\n' }, { path: two, content: 'new two\n' }];
  const real = { writeFileSync: fs.writeFileSync, renameSync: fs.renameSync };
  for (const mode of ['writeFileSync', 'renameSync']) {
    // The second call fails; when writing only after half a content, as with a full disk.
    let n = 0;
    const m = t.mock.method(fs, mode, (...a) => {
      if (++n !== 2) return real[mode](...a);
      if (mode === 'writeFileSync') real.writeFileSync(a[0], 'half');
      throw new Error('disk full');
    });
    assert.throws(() => safeWrite(files), /disk full/);
    m.mock.restore();
    assert.equal(fs.readFileSync(s.artifact, 'utf8'), WHOLE, mode);
    assert.equal(fs.readFileSync(two, 'utf8'), 'old two\n', mode);
    assert.deepEqual(fs.readdirSync(s.d).sort(), [NAME, 'source', 'two.html'], mode);
  }
  safeWrite(files);
  assert.equal(fs.readFileSync(two, 'utf8'), 'new two\n');
}));

test('[core source files·writing] the target file itself is never opened, only replaced', (t) => withPage((s) => {
  const targets = [];
  const real = fs.writeFileSync;
  t.mock.method(fs, 'writeFileSync', (p, ...a) => { targets.push(p); return real(p, ...a); });
  safeWrite([{ path: s.artifact, content: 'new\n' }]);
  assert.equal(targets.length, 1);
  assert.notEqual(targets[0], s.artifact);
  assert.equal(path.dirname(targets[0]), s.d, 'the side file is in the same folder, otherwise renaming is not a single step');
}));

/* ── Fresh clone ── */
function cloneIt(s, withRule) {
  const git = (cwd, ...a) => {
    const r = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'user.name=Probe', '-c', 'user.email=probe@example.org', ...a],
      { cwd, encoding: 'utf8', env: { ...ohneGitUmgebung(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    assert.equal(r.status, 0, r.stderr);
  };
  if (withRule) fs.writeFileSync(path.join(s.d, '.gitattributes'), 'source/** -text\n' + NAME + ' -text\n');
  git(s.d, 'init', '-q');
  git(s.d, 'add', '.');
  git(s.d, 'commit', '-q', '-m', 'mini page');
  const clone = path.join(s.d, 'clone');
  git(s.d, 'clone', '-q', '-c', 'core.autocrlf=true', s.d, clone);
  return { folder: path.join(clone, 'source'), artifact: path.join(clone, NAME) };
}
test('[core source files·clone] with the rule -text a fresh clone is byte-identical despite core.autocrlf=true', () => withPage((s) => {
  const k = cloneIt(s, true);
  const r = check(k);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(k.artifact, 'utf8'), WHOLE);
}));
test('[core source files·clone·red proof] without the rule the same clone turns it into CRLF, and the check turns red', () => withPage((s) => {
  const r = check(cloneIt(s, false));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /wrong line endings|CR line ending/);
}));

/* ── Splitting back ── */
const split = (s, next) => splitBack(s.folder, NAME, Buffer.from(next));
const names = (r) => r.changed.map((t) => t.f);

test('[core source files·split back] an unchanged artifact changes no file', () => withPage((s) => {
  assert.deepEqual(split(s, WHOLE), { changed: [], doubts: [] });
}));

test('[core source files·split back] changes land in their files; without --write everything stays, with --write it matches', () => withPage((s) => {
  const next = WHOLE.replace('  return a + 1;\n', '  const n = 2;\n  return a + n;\n').replace('End of', 'Close of');
  fs.writeFileSync(s.artifact, next);
  const dry = run(SPLIT, s.folder, NAME, s.artifact);
  assert.equal(dry.status, 0, dry.stderr);
  assert.deepEqual(dry.stdout.trim().split('\n'), ['changed crypto/0020-seal.js', 'changed page/0050-footer.html']);
  assert.equal(check(s).status, 1, 'without --write the source files are unchanged');
  assert.equal(run(SPLIT, s.folder, NAME, s.artifact, '--write').status, 0);
  assert.equal(check(s).status, 0);
  assert.equal(fs.readFileSync(s.path(F), 'utf8'), PARTS[3][1], 'the file that only moved stays the same');
}));

test('[core source files·split back] something new at a boundary is reported and never goes into the generated file', () => withPage((s) => {
  const added = 'function added() {\n  return 7;\n}\n';
  const r = split(s, WHOLE.replace('function display', added + 'function display'));
  assert.deepEqual(names(r), [F]);
  assert.equal(r.changed[0].content.toString('utf8'), added + PARTS[3][1]);
  assert.equal(r.doubts.length, 1);
  assert.equal(r.doubts[0].to, F);
}));

test('[core source files·split back·red proof] a change across a boundary, a file becoming empty and CR abort, nothing is written', () => withPage((s) => {
  const cases = [
    [WHOLE.replace('  return seal(b);\n}\n</script>\n', '  return 0;\n};\n<!-- different -->\n'), /split it by hand/],
    [WHOLE.replace(PARTS[3][1], ''), /split it by hand/],
    [WHOLE.replace('  1,\n', '  1,\r\n'), /CR line ending/],
  ];
  for (const [next, reason] of cases) {
    fs.writeFileSync(s.artifact, next);
    const r = run(SPLIT, s.folder, NAME, s.artifact, '--write');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, reason);
    assert.equal(assemble(s.folder, NAME).toString('utf8'), WHOLE);
  }
}));

test('[core source files·split back·red proof] something new at the boundary to a protected or unknown group is written only with a named assignment', () => withPage((s) => {
  const next = WHOLE.replace('  return a + 1;\n}\n', '  return a + 1;\n}\nfunction added() {\n  return 7;\n}\n');
  fs.writeFileSync(s.artifact, next);
  const boundary = NAME + ':crypto/0020-seal.js|generated/0030-list.js=';
  const drive = (...a) => run(SPLIT, s.folder, NAME, s.artifact, '--write', ...a);
  const unchanged = (r, reason) => {
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, reason);
    assert.equal(assemble(s.folder, NAME).toString('utf8'), WHOLE);
  };
  unchanged(drive(), /protected group, name the assignment/);
  unchanged(drive('--assign', boundary + 'generated/0030-list.js'), /protected group[^]*matches no notification/);
  unchanged(drive('--assign', boundary + F), /--assign needs/);
  const r = drive('--assign', boundary + 'crypto/0020-seal.js');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /AT THE BOUNDARY crypto/);
  assert.equal(check(s).status, 0);
}));

test('[core source files·split back] every group except the free ones is protected; an assignment without a notification is red', () => withPage((s) => {
  const open = (g, side = 0) => openBoundaries(NAME, [{ boundary: g, lines: 1, to: g.split(' | ')[side] }], new Set()).length;
  for (const g of ['crypto', 'lock', 'storage', 'sharing', 'newgroup']) {
    assert.equal(open('core/0010-a.js | ' + g + '/0020-b.js'), 1, g);
    assert.equal(open(g + '/0010-a.js | core/0020-b.js'), 1, g);
  }
  for (const g of ['core', 'page', 'style', 'generated', 'libraries']) assert.equal(open('core/0010-a.js | ' + g + '/0020-b.js'), 0, g);
  for (const g of ['generated', 'libraries']) assert.equal(open('core/0010-a.js | ' + g + '/0020-b.js', 1), 1, 'new content in ' + g);
  const r = run(SPLIT, s.folder, NAME, s.artifact, '--assign', NAME + ':core/0010-a.js|core/0020-b.js=core/0010-a.js');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /matches no notification/);
}));

test('[core source files·split back·red proof] lines replaced on both sides of a boundary: always red, also with equally many or fewer; on one side it stays there', () => withPage((s) => {
  // core | lock: the last part of the one and the first of the other
  fs.renameSync(s.path('page/0050-footer.html'), s.path('page/0060-footer.html'));
  fs.mkdirSync(s.path('lock'));
  fs.writeFileSync(s.path('lock/0050-gate.js'), 'const GATE_A = 1;\nconst GATE_B = 2;\n');
  change(s.list, (t) => t.replace('page/0050-footer.html', 'lock/0050-gate.js\npage/0060-footer.html'));
  change(s.path(F), (t) => t + 'const LAST_A = 1;\nconst LAST_B = 2;\n');
  const whole = assemble(s.folder, NAME).toString('utf8');
  const old = 'const LAST_B = 2;\nconst GATE_A = 1;\n';
  for (const next of ['new(1);\nnew(2);\nnew(3);\n', 'new(1);\nnew(2);\n', 'new(1);\n', '']) {
    fs.writeFileSync(s.artifact, whole.replace(old, next));
    for (const more of [[], ['--assign', NAME + ':' + F + '|lock/0050-gate.js=' + F]]) {
      const r = run(SPLIT, s.folder, NAME, s.artifact, '--write', ...more);
      assert.equal(r.status, 1, JSON.stringify(next) + r.stdout);
      assert.match(r.stderr, /split it by hand: core\/0040-display\.js \| lock\/0050-gate\.js/);
      assert.equal(assemble(s.folder, NAME).toString('utf8'), whole);
    }
  }
  for (const [before, file] of [['const LAST_B = 2;\n', F], ['const GATE_A = 1;\n', 'lock/0050-gate.js']]) {
    const r = split(s, whole.replace(before, 'new(1);\n'));
    assert.deepEqual([names(r), r.doubts], [[file], []]);
  }
}));
