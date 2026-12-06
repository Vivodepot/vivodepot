'use strict';
/* ohne-sparkplug.js — eine Quelle für den Schalter --no-sparkplug bei Node-Werkzeugen (05.12.2026)
   V8 (nodejs/node#62393): ein Node-Prozess kann in process.exit stehen bleiben, weil ein Arbeitsfaden des nebenläufigen
   Baseline-Übersetzers (Sparkplug) auf eine Speicherbereinigung wartet, die der endende Hauptfaden nicht mehr fährt.
     mitSchalter(args)           die Argumente eines Node-Starts mit --no-sparkplug vorn (für Aufrufer, die Node starten).
     neuStarten(mod, datei)      für ein Werkzeug, das direkt gerufen wird: fehlt der Schalter, startet es sich mit ihm neu
                                 und gibt dessen Exit-Code weiter; als Modul geladen tut es nichts.
   Probe: tests/csp-bauen-ende.test.js. */
const SCHALTER = '--no-sparkplug';

function mitSchalter(args) {
  return args[0] === SCHALTER ? args : [SCHALTER, ...args];
}

function neuStarten(mod, datei) {
  if (require.main !== mod || process.execArgv.includes(SCHALTER)) return;
  const r = require('node:child_process').spawnSync(process.execPath, [SCHALTER, ...process.execArgv, datei, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status === null ? 1 : r.status);
}

module.exports = { SCHALTER, mitSchalter, neuStarten };
