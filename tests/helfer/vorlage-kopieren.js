'use strict';
/* vorlage-kopieren.js — ein Wegwerf-Repo mit Arbeitsbäumen als Vorlage kopieren, so dass jeder Baum der Kopie auf die Kopie zeigt
   (09.12.2026, Befund aus Air-Lauf 48202878867).
   Anlass: zwei Proben der Zug-Aufnahme (Annahme-Wächter, vpc-Beleg je Wagen) kopierten die Vorlage (cp -c) und riefen
   `git worktree repair <baum>`. Auf dem Air (git 2.39; lokal git 2.54, dort grün) scheiterte je Datei der erste Test mit
   „zug-wagen-aufnehmen: nicht auflösbar: <wagen>“: der Wagen-Commit lag in der Kopie, der Zug-Baum las ein anderes Repo. Die
   Prüfung danach (--show-toplevel) sah das nicht, sie nennt nur den Baum, nicht das Repo dahinter.
   Jetzt werden beide Verweise je Baum ausdrücklich geschrieben, ohne repair, und geprüft: das gemeinsame Git-Verzeichnis jedes
   Baums der Kopie ist das der Kopie. Die Vorlage bleibt unberührt. Probe: tests/vorlage-kopieren.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../../tools/lib/ohne-git-umgebung.js');

const gemeinsamesVerzeichnis = (baum) => {
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: baum, encoding: 'utf8', env: ohneGitUmgebung() });
  if (r.status !== 0) throw new Error('git rev-parse in ' + baum + ': ' + r.stderr);
  return fs.realpathSync(r.stdout.trim());
};

/* Verweise der Arbeitsbäume in `ziel` von `vorlage` auf `ziel` umschreiben. Liefert die Pfade der Bäume in der Kopie. */
function verweiseUmschreiben(vorlage, ziel) {
  const vorlageEcht = fs.realpathSync(vorlage);
  const zielEcht = fs.realpathSync(ziel);
  const verwaltung = path.join(zielEcht, '.git', 'worktrees');
  const baeume = [];
  for (const name of fs.existsSync(verwaltung) ? fs.readdirSync(verwaltung) : []) {
    const gitdirDatei = path.join(verwaltung, name, 'gitdir');
    const alt = fs.readFileSync(gitdirDatei, 'utf8').trim();
    const rel = path.relative(vorlageEcht, fs.realpathSync(path.dirname(alt)));
    if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Baum ' + name + ' liegt außerhalb der Vorlage: ' + alt);
    const baum = path.join(zielEcht, rel);
    fs.writeFileSync(path.join(baum, '.git'), 'gitdir: ' + path.join(verwaltung, name) + '\n');
    fs.writeFileSync(gitdirDatei, path.join(baum, '.git') + '\n');
    baeume.push(baum);
  }
  return baeume;
}

/* Kopie der Vorlage nach `ziel` (APFS-Klon, sonst gewöhnliche Kopie), Verweise umgeschrieben und geprüft. */
function vorlageKopieren(vorlage, ziel) {
  const k = spawnSync('cp', ['-cR', vorlage + '/.', ziel], { encoding: 'utf8' });
  if (k.status !== 0) fs.cpSync(vorlage, ziel, { recursive: true });
  const baeume = verweiseUmschreiben(vorlage, ziel);
  const soll = fs.realpathSync(path.join(ziel, '.git'));
  for (const b of baeume) {
    const ist = gemeinsamesVerzeichnis(b);
    if (ist !== soll) throw new Error('Baum ' + b + ' der Kopie zeigt auf ' + ist + ', nicht auf ' + soll);
  }
  return baeume;
}

module.exports = { vorlageKopieren, verweiseUmschreiben, gemeinsamesVerzeichnis };
