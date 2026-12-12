'use strict';
/* Vorlage kopieren (09.12.2026, Befund aus Air-Lauf 48202878867): jeder Arbeitsbaum der Kopie zeigt auf das Repo der Kopie, die Vorlage
   bleibt unberührt, und ein Commit in einem neuen Baum der Kopie ist im kopierten Zug-Baum auflösbar — der Fall, an dem
   zug-wagen-aufnehmen auf dem Air „nicht auflösbar“ meldete. Rot-Beweis: eine Kopie ohne umgeschriebene Verweise zeigt auf die
   Vorlage, und die Prüfung des Helfers erkennt das. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const VK = require('./helfer/vorlage-kopieren.js');

const gitIn = (cwd) => (args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: ohneGitUmgebung() });
  assert.equal(r.status, 0, 'git ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
};
const neuerOrdner = (n) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), n)));

function vorlage() {
  const tmp = neuerOrdner('vorlage-kopieren-vorlage-');
  const g = gitIn(tmp);
  g(['init', '-q', '-b', 'u2-kanon']);
  g(['config', 'user.name', 'Probe']); g(['config', 'user.email', 'probe@example.invalid']); g(['config', 'commit.gpgsign', 'false']);
  fs.writeFileSync(path.join(tmp, 'a.txt'), 'a\n');
  g(['add', '.']); g(['commit', '-q', '-m', 'basis']);
  g(['worktree', 'add', '-q', '-b', 'zug-l4', path.join(tmp, '_baeume', 'zug-l4'), 'HEAD']);
  const verwaltung = fs.readFileSync(path.join(tmp, '.git', 'worktrees', 'zug-l4', 'gitdir'), 'utf8');
  return { tmp, kopf: g(['rev-parse', 'HEAD']), verwaltung };
}

test('[Vorlage kopieren] jeder Baum der Kopie zeigt auf die Kopie; die Vorlage bleibt; ein Wagen-Commit ist im Zug-Baum auflösbar', () => {
  const v = vorlage();
  const kopien = [];
  try {
    for (let i = 0; i < 2; i++) {   // zwei Kopien nacheinander: auch die zweite liest weder die Vorlage noch die erste
      const ziel = neuerOrdner('vorlage-kopieren-');
      kopien.push(ziel);
      const baeume = VK.vorlageKopieren(v.tmp, ziel);
      const zug = path.join(ziel, '_baeume', 'zug-l4');
      assert.deepEqual(baeume, [zug]);
      assert.equal(VK.gemeinsamesVerzeichnis(zug), path.join(ziel, '.git'));
      const g = gitIn(ziel);
      const p = path.join(ziel, '_baeume', 'wagen-l4');
      g(['worktree', 'add', '-q', '-b', 'wagen-l4', p, v.kopf]);
      fs.writeFileSync(path.join(p, 'b.txt'), 'b\n');
      gitIn(p)(['add', '.']); gitIn(p)(['commit', '-q', '-m', 'feat: Wagen']);
      const w = gitIn(p)(['rev-parse', 'HEAD']);
      assert.equal(gitIn(zug)(['rev-parse', '--verify', '--quiet', w + '^{commit}']), w, 'der Wagen ist im Zug-Baum der Kopie auflösbar');
    }
    assert.equal(fs.readFileSync(path.join(v.tmp, '.git', 'worktrees', 'zug-l4', 'gitdir'), 'utf8'), v.verwaltung, 'die Vorlage bleibt unberührt');
    assert.equal(VK.gemeinsamesVerzeichnis(path.join(v.tmp, '_baeume', 'zug-l4')), path.join(v.tmp, '.git'));
  } finally {
    for (const k of [v.tmp, ...kopien]) fs.rmSync(k, { recursive: true, force: true });
  }
});

test('[Vorlage kopieren·Rot-Beweis] eine bloße Kopie zeigt mit dem Zug-Baum auf die Vorlage; die Prüfung des Helfers erkennt das', () => {
  const v = vorlage();
  const ziel = neuerOrdner('vorlage-kopieren-roh-');
  try {
    fs.cpSync(v.tmp, ziel, { recursive: true });
    const zug = path.join(ziel, '_baeume', 'zug-l4');
    assert.equal(VK.gemeinsamesVerzeichnis(zug), path.join(v.tmp, '.git'), 'ohne Umschreiben liest der Zug-Baum die Vorlage');
    assert.equal(fs.realpathSync(gitIn(zug)(['rev-parse', '--show-toplevel'])), zug, 'die alte Vorbedingung (--show-toplevel) sah das nicht');
    VK.verweiseUmschreiben(v.tmp, ziel);
    assert.equal(VK.gemeinsamesVerzeichnis(zug), path.join(ziel, '.git'), 'umgeschrieben zeigt er auf die Kopie');
  } finally {
    for (const k of [v.tmp, ziel]) fs.rmSync(k, { recursive: true, force: true });
  }
});
