#!/usr/bin/env node
'use strict';
/* core-split-back.js — distributes a changed artifact onto its source files (opposite direction of core-assemble.js).

     node tools/core-split-back.js <folder> <name.html> <changed-artifact> [--write]
          [--only <source-file>]… [--assign <name.html>:<front>|<back>=<target>]…

   Without --write it only names which source files change. For generators that write into the finished HTML file, and for
   changes that were made to it. The file boundaries move with the line shifts from `git diff`. If something new sits exactly
   on a boundary, a line "AT THE BOUNDARY" says where it went. If a change replaces lines on both sides of a boundary, the run
   aborts, it has to be split by hand. If such a boundary touches a protected group, the run ends red and writes nothing until
   --assign names that boundary and the target: the group decides how a change is checked.
   With --only the run ends red and writes nothing as soon as a source file other than the named ones changes.
   Writing happens only if the parts together give the changed artifact byte for byte again.
   Test: tests/core-assemble.test.js */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { readParts, rootOf, contentDefect, safeWrite } = require('./core-assemble.js');
const { ohneGitUmgebung } = require('./lib/ohne-git-umgebung.js');

/* Nothing new goes into these groups at a boundary: their content comes from a generator or from outside. */
const FOREIGN = /^(generated|libraries)\//;
/* Only these groups are free; every other one, also an unknown one, counts as protected. FOREIGN is free as long as nothing new lands there. */
const FREE = /^(core|page|style)\//;
const NEAR = 40;          // up to this many lines after a boundary, it is still checked whether something new could also sit before it
const DISTINCTIVE = 6;    // shorter lines (braces, empty lines) are no good for recognition

function lineStarts(b) {
  const a = [0];
  for (let i = 0; i < b.length; i++) if (b[i] === 10) a.push(i + 1);
  return a;
}

/* The changes as { a, an, b, bn }: from line a (counted from 0) an lines were replaced by bn lines from b. */
function diffHunks(oldBytes, newBytes) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'core-split-'));
  try {
    fs.writeFileSync(path.join(d, 'a'), oldBytes);
    fs.writeFileSync(path.join(d, 'b'), newBytes);
    const r = spawnSync('git', ['-c', 'core.autocrlf=false', 'diff', '--no-index', '--text', '--no-ext-diff', '--no-textconv', '--no-color',
      '--diff-algorithm=histogram', '--indent-heuristic', '--inter-hunk-context=0', '-U0', 'a', 'b'],
    { cwd: d, env: ohneGitUmgebung(), maxBuffer: 1 << 28 });
    if (r.error || (r.status !== 0 && r.status !== 1)) throw new Error('git diff failed: ' + (r.error ? r.error.message : r.stderr));
    return [...r.stdout.toString('utf8').matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => {
      const an = m[2] === undefined ? 1 : Number(m[2]);
      const bn = m[4] === undefined ? 1 : Number(m[4]);
      return { a: Number(m[1]) - (an ? 1 : 0), an, b: Number(m[3]) - (bn ? 1 : 0), bn };
    });
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

/* → { changed: [{ f, path, content }], doubts: [{ boundary, lines, to }] }. only: these source files may change, no others. */
function splitBack(folder, name, next, { only = null } = {}) {
  const defect = contentDefect(next);
  if (defect) throw new Error('changed artifact: ' + defect);
  const parts = readParts(folder, name);
  const root = rootOf(folder, name);
  const previous = Buffer.concat(parts.map((t) => t.b));
  const hunks = diffHunks(previous, next);
  const oldLines = previous.toString('utf8').split('\n');
  const newLines = next.toString('utf8').split('\n');
  const doubts = [];

  const boundaryName = (i) => parts[i - 1].f + ' | ' + parts[i].f;
  const report = (i, lines, to) => doubts.push({ boundary: boundaryName(i), lines, to });
  /* Between two files of the same group the assignment does not matter, unless it is truly ambiguous. */
  const reportIfGroupChanges = (i, lines, to) => {
    if (lines > 0 && parts[i - 1].f.split('/')[0] !== parts[i].f.split('/')[0]) report(i, lines, to);
  };

  /* The line in the new state at which file i begins; z is its line in the old state. */
  function newBoundary(i, z) {
    let shift = 0;
    for (const h of hunks) {
      const end = h.a + h.an;
      if (h.an === 0 && h.a > z && h.a - z < NEAR) {
        // Insertion shortly after the boundary: if it could just as well be read before it (same lines), the assignment is open.
        let k = 0;
        while (k < h.bn && newLines[h.b + k] === oldLines[z + k]) k++;
        if (k > 0 && k >= h.a - z) reportIfGroupChanges(i, h.bn, parts[i].f);
      }
      const entirelyBefore = end < z || (end === z && h.an > 0 && h.bn <= h.an);
      if (entirelyBefore) { shift = h.b + h.bn - end; continue; }
      if (h.a === z && h.an > 0 && h.bn > h.an) reportIfGroupChanges(i, h.bn - h.an, parts[i].f);
      if (h.a > z || (h.a === z && h.an > 0)) break;
      // Lines replaced on both sides: never guess, no matter how many lines and which groups are concerned.
      if (h.a < z && end > z) throw new Error('change crosses a file boundary, split it by hand: ' + boundaryName(i) + ' (new line ' + (h.b + 1) + ')');
      // The change touches the boundary: recognise it by the first line of the next file.
      for (let k = h.b; k < h.b + h.bn; k++) {
        if (newLines[k] === oldLines[z] && newLines[k].trim().length > DISTINCTIVE) {
          reportIfGroupChanges(i, k - h.b, parts[i - 1].f);
          return k;
        }
      }
      const toBack = FOREIGN.test(parts[i - 1].f);
      report(i, h.bn, toBack ? parts[i].f : parts[i - 1].f);
      return toBack ? h.b : h.b + h.bn;
    }
    return z + shift;
  }

  const starts = lineStarts(next);
  const cuts = [];
  let line = 0;
  parts.forEach((t, i) => { cuts.push(i ? starts[newBoundary(i, line)] : 0); line += lineStarts(t.b).length - 1; });
  cuts.push(next.length);

  const result = parts.map((t, i) => ({ f: t.f, before: t.b, content: next.subarray(cuts[i], cuts[i + 1]) }));
  for (const t of result) if (!t.content.length) throw new Error('file would become empty, split it by hand: ' + t.f);
  if (Buffer.compare(Buffer.concat(result.map((t) => t.content)), next)) throw new Error('split back is not byte-identical');
  const changed = result.filter((t) => Buffer.compare(t.content, t.before)).map((t) => ({ f: t.f, path: path.join(root, t.f), content: t.content }));
  if (only) {
    for (const f of only) if (!parts.some((t) => t.f === f)) throw new Error('--only names no source file: ' + f);
    const others = changed.filter((t) => !only.includes(t.f)).map((t) => t.f);
    if (others.length) throw new Error('changes more than ' + only.join(', ') + ': ' + others.join(', ') + '\nNothing written.');
  }
  return { changed, doubts };
}

const doubtLine = (z) => 'AT THE BOUNDARY ' + z.boundary + ': ' + z.lines + ' lines to ' + z.to;

/* A set from the values of --assign; "app:front|back=target", the target is one of the two files. */
function readAssignments(values) {
  const set = new Set();
  for (const w of values) {
    const m = /^([^:|=]+\.html):([^:|=]+)\|([^:|=]+)=([^:|=]+)$/.exec(w || '');
    if (!m || (m[4] !== m[2] && m[4] !== m[3])) throw new Error('--assign needs <name.html>:<front>|<back>=<front or back>, not: ' + w);
    set.add(w);
  }
  return set;
}

/* The notifications at protected groups that no assignment names, as red lines. Named assignments are taken out of the set; what
   remains matches no notification (unusedAssignments). */
function openBoundaries(name, doubts, assignments) {
  const named = new Set();
  const open = [];
  for (const z of doubts) {
    if (z.boundary.split(' | ').every((f) => FREE.test(f) || (f !== z.to && FOREIGN.test(f)))) continue;
    const value = name + ':' + z.boundary.replace(' | ', '|') + '=' + z.to;
    if (assignments.has(value)) named.add(value);
    else open.push('protected group, name the assignment (--assign \'' + value + '\') or split by hand: ' + z.boundary);
  }
  for (const w of named) assignments.delete(w);
  return open;
}
const unusedAssignments = (assignments) => [...assignments].map((w) => '--assign matches no notification: ' + w);

module.exports = { splitBack, doubtLine, readAssignments, openBoundaries, unusedAssignments };

if (require.main === module) {
  const [folder, name, file, ...options] = process.argv.slice(2);
  try {
    let write = false;
    const values = [];
    const only = [];
    while (options.length) {
      const s = options.shift();
      if (s === '--write') write = true;
      else if (s === '--assign') values.push(options.shift());
      else if (s === '--only') only.push(options.shift());
      else throw new Error('unknown option: ' + s);
    }
    if (!file) throw new Error('usage: <folder> <name.html> <changed-artifact> [--write] [--only …] [--assign …]');
    const assignments = readAssignments(values);
    const r = splitBack(folder, name, fs.readFileSync(file), only.length ? { only } : {});
    for (const z of r.doubts) console.log(doubtLine(z));
    const red = [...openBoundaries(name, r.doubts, assignments), ...unusedAssignments(assignments)];
    if (red.length) throw new Error(red.join('\nRED: ') + '\nNothing written.');
    if (write) safeWrite(r.changed);
    for (const t of r.changed) console.log('changed ' + t.f);
  } catch (e) { console.error('RED: ' + e.message); process.exitCode = 1; }
}
