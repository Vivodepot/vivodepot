'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   The end of a test process: every report arrives, and none hangs (24.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   REASON. A test process finished all its tests, called process.exit and then never ended: the main thread waited for a V8 worker
   thread. --test-timeout did not notice, because it measures tests, and every test was done. SIGTERM had no effect either, because
   no JavaScript runs any more. The whole run stood still until somebody ended the process by hand, and nothing named the file.

   TWO HALVES.
     · The test process notes its own end: as its last exit handler step it writes <pid>.json with its file into the folder of its
       runner (markExit, called by temp-aufraeumen-preload.js). From there on only Node itself is at work.
     · The runner (test-zeitgrenze-preload.js) looks into that folder. A process that still lives LIMIT_S after its note, and is
       still a child of this runner, is ended with SIGKILL, and the file is named on stderr. The runner then reports the file as failed:
       the run ends red, not silently green.
   A process without a note is never touched: long tests are a matter for --test-timeout.
   EVERY REPORT ARRIVES. With --test-force-exit Node calls process.exit as soon as the last report is handed to stdout, not when it is
   written. On a pipe whose reader is slow (a busy machine) up to one buffer of reports was lost: the run stayed green and showed fewer
   tests than the file has. A failed test was never hidden, because the exit code is set apart from the reports. completeReports makes
   the pipes of the test processes and of the runner blocking, so a report handed over is a report written.
   VD_TEST_EXIT_LIMIT_S sets the limit (seconds, greater than 0). Test: tests/test-exit-watch.test.js.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const LIMIT_S = 120;
const LABEL = '[test-exit-watch]';
/* The folder of one runner; the runner makes it and removes it at its end (watch). */
function folderFor(runnerPid) {
  const dir = path.join(os.tmpdir(), 'vd-test-exit-' + runnerPid);
  return dir;
}

function limitMs(env = process.env) {
  const n = Number(env.VD_TEST_EXIT_LIMIT_S);
  return (Number.isFinite(n) && n > 0 ? n : LIMIT_S) * 1000;
}

/* In the test process. Without the folder of a runner the write fails, and there is nothing to note. The folder is only written to, never
   looked at: the record of what a test file reads (eingaben-preload.js) would otherwise count it as foreign input, and the
   result of no test file could be reused. */
function markExit() {
  try {
    fs.writeFileSync(path.join(folderFor(process.ppid), process.pid + '.json'), JSON.stringify({ file: process.argv[1] || '', at: Date.now() }));
  } catch (_) { /* a missing note only means: not watched */ }
}

/* In every process of a test run, before the first report. A file or a terminal is written directly anyway and has no such switch. */
function completeReports(streams = [process.stdout, process.stderr]) {
  for (const s of streams) if (s && s._handle && typeof s._handle.setBlocking === 'function') s._handle.setBlocking(true);
}

function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }
/* A pid can be given out again: only a living child of this runner counts. If ps gives no answer, nothing is ended. */
function isChildOf(pid, parent) {
  try { return Number(execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8', maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim()) === parent; } catch (_) { return false; }
}

/* One look. Returns the processes that were ended: [{ pid, file, seconds }]. */
function sweep(dir, { now = Date.now(), limit = limitMs(), parent = process.pid, isAlive = alive, isChild = isChildOf, kill = (pid) => process.kill(pid, 'SIGKILL') } = {}) {
  const ended = [];
  let names;
  try { names = fs.readdirSync(dir); } catch (_) { return ended; }
  for (const n of names) {
    const m = /^(\d+)\.json$/.exec(n);
    if (!m) continue;
    const pid = Number(m[1]);
    const note = path.join(dir, n);
    if (!isAlive(pid)) { fs.rmSync(note, { force: true }); continue; }
    let j;
    try { j = JSON.parse(fs.readFileSync(note, 'utf8')); } catch (_) { continue; }   // still being written
    if (!(now - j.at >= limit)) continue;
    if (isChild(pid, parent)) {
      try { kill(pid); ended.push({ pid, file: j.file, seconds: Math.round((now - j.at) / 1000) }); } catch (_) { /* ended meanwhile */ }
    }
    fs.rmSync(note, { force: true });
  }
  return ended;
}

const shown = (file, cwd) => { const p = path.relative(cwd, file); return p && !p.startsWith('..') ? p : file; };
const message = (x, cwd = process.cwd()) => LABEL + ' ROT: ' + shown(x.file, cwd) + ' war fertig, sein Prozess ' + x.pid
  + ' klemmte aber beim Beenden (' + x.seconds + ' s). Er wurde beendet.';

/* In the runner. The timer does not keep the runner alive; the folder goes with it. */
function watch({ write = (t) => fs.writeSync(2, t) } = {}) {
  const dir = folderFor(process.pid);
  fs.mkdirSync(dir, { recursive: true });
  const limit = limitMs();
  const timer = setInterval(() => { for (const x of sweep(dir, { limit })) write(message(x) + '\n'); }, Math.min(10000, Math.max(200, limit / 4)));
  timer.unref();
  process.on('exit', () => { clearInterval(timer); fs.rmSync(dir, { recursive: true, force: true }); });
  return dir;
}

module.exports = { LIMIT_S, LABEL, folderFor, limitMs, markExit, completeReports, sweep, message, watch };
