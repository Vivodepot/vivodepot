'use strict';
/* A made-up mini page with source files in a throwaway repo, for the tests of core-source/. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../../tools/lib/ohne-git-umgebung.js');
const CSP = require('../../tools/csp-bauen.js');

const TOOL = path.join(__dirname, '..', '..', 'tools', 'core-source-sync.js');
const CSP_TOOL = path.join(__dirname, '..', '..', 'tools', 'csp-bauen.js');
const NAME = 'vivodepot.html';
const POLICY = 'page/0020-content-policy.html';
const RAW = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<title>Mini</title>\n'
  + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'">\n'
  + '</head>\n<script>\nfunction one() {\n  return 1;\n}\nfunction middle() {\n  return 0;\n}\nfunction two() {\n  return 2;\n}\n</script>\n<p>End</p>\n';

/* The built mini page, cut into source files at fixed lines. */
function sourceFiles() {
  const t = CSP.bauen(RAW);
  const anchors = [['page/0010-head.html', '<!DOCTYPE'], [POLICY, '<meta http-equiv'], ['page/0030-after.html', '<script id='],
    ['core/0040-one.js', 'function one'], ['core/0050-middle.js', 'function middle'], ['sharing/0060-two.js', 'function two'], ['page/0070-end.html', '</script>\n<p>']];
  const starts = anchors.map(([, a]) => { const i = t.indexOf(a); assert.ok(i >= 0, a); return i; });
  return anchors.map(([f], i) => [f, t.slice(starts[i], starts[i + 1])]);
}

function withRepo(fn, { source = true } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'core-source-'));
  try {
    const g = (args, cwd = d) => {
      const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: ohneGitUmgebung() });
      assert.equal(r.status, 0, 'git ' + args.join(' ') + ': ' + r.stderr);
      return r.stdout.trim();
    };
    const parts = sourceFiles();
    fs.writeFileSync(path.join(d, NAME), parts.map((t) => t[1]).join(''));
    if (source) {
      for (const [f, t] of parts) {
        const p = path.join(d, 'core-source', 'vivodepot', f);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, t);
      }
      fs.writeFileSync(path.join(d, 'core-source', NAME + '.order'), parts.map((t) => t[0] + '\n').join(''));
    }
    g(['init', '-q', '-b', 'u2-kanon']);
    for (const [k, w] of [['user.name', 'Probe'], ['user.email', 'probe@example.invalid'], ['commit.gpgsign', 'false']]) g(['config', k, w]);
    g(['add', '.']);
    g(['commit', '-q', '-m', 'base']);
    const r = { d, g };
    r.path = (f, cwd = d) => path.join(cwd, 'core-source', 'vivodepot', f);
    r.html = (cwd = d) => fs.readFileSync(path.join(cwd, NAME), 'utf8');
    r.change = (p, a, b) => { const t = fs.readFileSync(p, 'utf8'); assert.ok(t.includes(a), a); fs.writeFileSync(p, t.replace(a, b)); };
    r.run = (mode, cwd = d) => spawnSync(process.execPath, [TOOL, ...[].concat(mode), '--root', cwd], { encoding: 'utf8', env: ohneGitUmgebung() });
    r.csp = (...a) => spawnSync(process.execPath, [CSP_TOOL, ...a, '--wurzel', d], { encoding: 'utf8', env: ohneGitUmgebung() });
    r.changed = (cwd = d) => g(['diff', '--name-only'], cwd).split('\n').filter(Boolean);
    r.ok = (mode, cwd) => { const e = r.run(mode, cwd); assert.equal(e.status, 0, mode + ': ' + e.stderr); return e; };
    return fn(r);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

module.exports = { TOOL, CSP_TOOL, NAME, POLICY, withRepo };
