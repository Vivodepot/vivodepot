'use strict';
/* A test process that hangs while exiting is ended by its runner and named (tools/lib/test-exit-watch.js, 24.12.2026).
   The hang is staged: after the note, an exit handler of the test file blocks the main thread without running JavaScript. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const W = require('../tools/lib/test-exit-watch.js');
const { ohneLaufPreloads } = require('../tools/lib/test-lauf.js');

const LIB = path.join(__dirname, '..', 'tools', 'lib');
const HANG = "process.on('exit', () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20000));\n";

function run(files, { watched = true, limit = '1' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-exit-watch-'));
  try {
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), "const { test } = require('node:test');\n" + text);
    const env = { ...ohneLaufPreloads(), VD_TEST_EXIT_LIMIT_S: limit, TMPDIR: dir };
    delete env.NODE_TEST_CONTEXT;
    delete env.VD_TEMP_AUFRAEUMEN_AKTIV;
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ['--test', '--test-timeout=60000', '--test-force-exit', '--require', path.join(LIB, 'temp-aufraeumen-preload.js'),
      ...(watched ? ['--require', path.join(LIB, 'test-zeitgrenze-preload.js')] : []), ...Object.keys(files).map((n) => path.join(dir, n))],
    { cwd: dir, env, encoding: 'utf8', timeout: 60000 });
    return { status: r.status, text: r.stdout + r.stderr, ms: Date.now() - t0, left: fs.readdirSync(dir).filter((n) => n.startsWith('vd-test-exit-')) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Exit-Watch·Rot-Beweis] a process that hangs after its last test is ended, the file is named and the run is red', () => {
  const r = run({ 'hangs.test.js': HANG + "test('done', () => {});\n", 'fine.test.js': "test('ok', () => {});\n" });
  assert.equal(r.status, 1, r.text);
  assert.match(r.text, /\[test-exit-watch\] ROT: \S*hangs\.test\.js war fertig, sein Prozess \d+ klemmte aber beim Beenden/);
  assert.doesNotMatch(r.text, /ROT: \S*fine\.test\.js/);
  assert.ok(r.ms < 15000, 'ended by the watch, not by the end of the staged hang: ' + r.ms + ' ms');
  assert.deepEqual(r.left, [], 'the folder goes with the runner');
});

test('[Exit-Watch·Gegenprobe] without the watch the same process holds the run for the whole hang', () => {
  const r = run({ 'hangs.test.js': HANG + "test('done', () => {});\n" }, { watched: false });
  assert.ok(r.ms >= 19000, r.ms + ' ms');
  assert.doesNotMatch(r.text, /test-exit-watch/);
});

test('[Exit-Watch] a test that takes longer than the limit is left alone', () => {
  const r = run({ 'slow.test.js': "test('slow', () => new Promise((ok) => setTimeout(ok, 4000)));\n" });
  assert.equal(r.status, 0, r.text);
  assert.doesNotMatch(r.text, /test-exit-watch/);
});

test('[Exit-Watch·Sweep] only a living child of this runner past the limit is ended', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-exit-sweep-'));
  try {
    const note = (pid, at) => fs.writeFileSync(path.join(dir, pid + '.json'), JSON.stringify({ file: '/r/tests/' + pid + '.test.js', at }));
    note(11, 0); note(12, 0); note(13, 0); note(14, 9500);
    fs.writeFileSync(path.join(dir, '15.json'), '{"file":');
    const killed = [];
    const ended = W.sweep(dir, { now: 10000, limit: 1000, parent: 7, isAlive: (p) => p !== 12, isChild: (p) => p !== 13, kill: (p) => killed.push(p) });
    assert.deepEqual(killed, [11], '12 is gone, 13 belongs to somebody else, 14 is within the limit, 15 is unreadable');
    assert.deepEqual(ended, [{ pid: 11, file: '/r/tests/11.test.js', seconds: 10 }]);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['14.json', '15.json']);
    assert.match(W.message(ended[0], '/r'), /ROT: tests\/11\.test\.js war fertig/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* The reader starts only after the process could have ended, like a runner on a busy machine. The reports are a little larger than
   what the pipe holds; the rest is what got lost. */
test('[Exit-Watch·Reports·Rot-Beweis] a slow reader gets every report; without the preload some are missing although the exit code is the same', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-exit-reports-'));
  try {
    const N = 45;
    fs.writeFileSync(path.join(dir, 'many.test.js'), "const { test } = require('node:test');\nfor (let i = 1; i <= " + N + "; i++) test('T' + i + ' ' + 'x'.repeat(200), () => { if (process.env.RED && i === " + N + ") throw new Error('red'); });\n");
    const go = (preload, red) => {
      const env = { ...ohneLaufPreloads(), NODE_TEST_CONTEXT: 'child-v8', TMPDIR: dir, NODE: process.execPath, PRELOAD: path.join(LIB, 'test-zeitgrenze-preload.js') };
      if (red) env.RED = '1';
      const r = spawnSync('/bin/sh', ['-c', '( "$NODE" ' + (preload ? '--require "$PRELOAD" ' : '') + '--test-force-exit many.test.js; echo $? > code ) | ( sleep 2; cat )'],
        { cwd: dir, env, encoding: 'latin1', timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
      return { code: fs.readFileSync(path.join(dir, 'code'), 'utf8').trim(), reports: (r.stdout.match(/test:complete/g) || []).length };
    };
    assert.deepEqual(go(true, false), { code: '0', reports: N });
    assert.deepEqual(go(true, true), { code: '1', reports: N });
    const without = go(false, false);
    assert.equal(without.code, '0');
    assert.ok(without.reports < N, 'the loss this guards against: ' + without.reports + ' of ' + N);
    assert.equal(go(false, true).code, '1', 'a failed test was never hidden');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Exit-Watch] the limit: 120 s, and only a positive number changes it', () => {
  assert.equal(W.limitMs({}), 120000);
  for (const x of ['0', '-3', 'x', '']) assert.equal(W.limitMs({ VD_TEST_EXIT_LIMIT_S: x }), 120000, x);
  assert.equal(W.limitMs({ VD_TEST_EXIT_LIMIT_S: '5' }), 5000);
});
