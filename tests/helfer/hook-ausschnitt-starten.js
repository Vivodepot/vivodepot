'use strict';
/* HOOK-AUSSCHNITTE GLEICHZEITIG STATT NACHEINANDER (07.12.2026, Prüfzeit kürzen). Die pre-push-Proben fahren je Datei drei bis vier
   wortgleiche Ausschnitte des echten Hooks; jeder braucht Sekunden bis Minuten, und keiner hängt am anderen. `starten` beginnt einen
   Lauf sofort und gibt ein Promise auf { code, out } zurück; die Tests warten nur auf ihren eigenen Lauf. Geprüft wird dasselbe wie
   mit execFileSync: derselbe Text, dieselbe Arbeitskopie, Exit-Code und Ausgabe (stdout + stderr) wie bisher.

   Damit gleichzeitige Läufe einander nicht stören, bekommt jeder Lauf
   · einen eigenen Suite-Platz-Ordner (sonst wartet der dritte Lauf auf einen der zwei Plätze, tools/lib/suite-platz.js), und
   · VD_HOOK_SPERRE_JE_PID=1 (die Belegungssperre je Prozess; die Suite setzt sie im Preload
     tests/hook-sperre-testumgebung.js schon, hier gilt sie auch im Einzellauf). Ohne sie fände der zweite Lauf die Sperre des ersten
     belegt und endete mit Exit 1, und ein Rot-Beweis, der nur „Exit ≠ 0“ verlangt, wäre zufällig grün. Den Sperrweg selbst, ohne
     diesen Schalter, fährt die Probe der Belegungssperre.
   Jede Rot-Erwartung der Aufrufer prüft darum auch den Text des Gates, nicht nur den Exit-Code. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

/* EIGENE HOOKS IM LAUF (12.12.2026, air-l4 an 0ef31423c): der Ausschnitt beginnt mit der Prüfung „git nimmt die Hooks dieses Baums“.
   Der Runner-Arbeitsordner des Air trägt absichtlich kein core.hooksPath (vorpruefung.yml leert es vor dem Checkout); dort brach jeder
   Ausschnitt mit „fremder Baum“ ab, je nachdem, ob eine andere Probe den Pfad vorher gesetzt hatte. Jeder Lauf bekommt darum
   core.hooksPath=hooks über GIT_CONFIG_COUNT — so wie in jedem eingerichteten Arbeitsbaum, ohne die Konfiguration des Baums zu ändern. */
function eigeneHooks(basis) {
  const n = Number(basis.GIT_CONFIG_COUNT) || 0;
  return { GIT_CONFIG_COUNT: String(n + 1), ['GIT_CONFIG_KEY_' + n]: 'core.hooksPath', ['GIT_CONFIG_VALUE_' + n]: 'hooks' };
}

// Ein Lauf, der hängen bleibt, wird nach 300 s beendet (wie die Zeitgrenze der Probenläufe), statt nach dem Testläufer weiterzulaufen.
const ZEITGRENZE_MS = 300 * 1000;

function starten(skriptText, { cwd, praefix = 'hook-ausschnitt-', env = {}, input = '', argumente = [] } = {}) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), praefix));
  const platz = fs.mkdtempSync(path.join(os.tmpdir(), 'platz-isoliert-lauf-'));
  const tmp = path.join(ordner, 'hook-ausschnitt.sh');
  fs.writeFileSync(tmp, skriptText, { mode: 0o755 });
  const kindEnv = Object.assign({}, process.env, eigeneHooks(process.env), { VD_SUITE_PLATZ_DIR: platz, VD_HOOK_SPERRE_JE_PID: '1' }, env);
  return new Promise((fertig) => {
    const kind = execFile('sh', [tmp, ...argumente], { cwd, encoding: 'utf8', env: kindEnv, maxBuffer: 64 * 1024 * 1024, timeout: ZEITGRENZE_MS }, (fehler, stdout, stderr) => {
      fs.rmSync(ordner, { recursive: true, force: true });
      fs.rmSync(platz, { recursive: true, force: true });
      if (!fehler) return fertig({ code: 0, out: stdout });
      fertig({ code: typeof fehler.code === 'number' ? fehler.code : 1, out: String((stdout || '') + (stderr || '')) });
    });
    // Jeder Lauf hat seine eigene stdin-Pipe, nie den geerbten Strom: sie trägt `input` (wie execFileSync mit input) und wird
    // danach geschlossen, so dass ein lesendes Gate EOF sieht statt zu warten.
    kind.stdin.end(input);
  });
}

module.exports = { starten, eigeneHooks };
