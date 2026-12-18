#!/usr/bin/env node
'use strict';
/* kind-mit-frist.js — ein langer Kindlauf mit Ausgabe während des Laufs und einer Zeitgrenze für die ganze Prozessgruppe.

   ANLASS (13.12.2026): oeffentlicher-lauf-beleg.js fuhr `npm test` mit spawnSync und gesammelter Ausgabe. Im öffentlichen Probelauf
   stand der unit-Teil dreimal bis zur Job-Frist von 120 Min ohne eine Zeile im Log und ohne Urteil (Läufe 48991456730, 49038202747,
   49120707128; grün dauert er rund 25 Min). Welche Probe hing, ließ sich nicht sehen.

   Aufruf (als Skript, synchron aus spawnSync heraus):
     node tools/lib/kind-mit-frist.js <frist-ms> <stdout-datei> <stderr-datei> <befehl> [args…]
   Der Befehl läuft in einer eigenen Prozessgruppe. Seine Ausgabe geht sofort auf die eigene stdout/stderr (das Job-Log) und zugleich
   in die beiden Dateien. Endet er, endet die Wache mit seinem Exit-Code und beendet, was von der Gruppe noch lebt. Läuft er über die
   Frist, beendet die Wache die Gruppe (SIGTERM, nach 5 s SIGKILL), schreibt den Grund mit der letzten Ausgabezeile und endet mit 124.
   Probe: tests/oeffentlicher-lauf-unit-frist.test.js. */
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const EXIT_ZEITGRENZE = 124;
const MARKE = '[kind-mit-frist] ZEITGRENZE';

function gruppeLebt(g) {
  try { process.kill(-g, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
function gruppeBeenden(g, fristMs, fertig) {
  if (!gruppeLebt(g)) return fertig();
  try { process.kill(-g, 'SIGTERM'); } catch (_) { /* schon weg */ }
  const ende = Date.now() + fristMs;
  const t = setInterval(() => {
    if (gruppeLebt(g) && Date.now() < ende) return;
    clearInterval(t);
    if (gruppeLebt(g)) { try { process.kill(-g, 'SIGKILL'); } catch (_) { /* schon weg */ } }
    fertig();
  }, 100);
}

/* Rein: die letzte nicht leere Zeile einer Ausgabe (für den Grund: wo der Lauf zuletzt stand). */
function letzteZeile(text) {
  const z = String(text || '').split('\n').map((s) => s.trim()).filter(Boolean);
  return z.length ? z[z.length - 1].slice(0, 300) : '';
}

function grundText(fristMs, zuletzt) {
  return MARKE + ': lief länger als ' + Math.round(fristMs / 1000) + ' s, Prozessgruppe beendet, kein Urteil'
    + (zuletzt ? ' — letzte Ausgabe: ' + zuletzt : ' — ohne jede Ausgabe');
}

function main(argv) {
  const [fristRoh, ausDatei, errDatei, befehl, ...args] = argv;
  const fristMs = Number(fristRoh);
  if (!Number.isFinite(fristMs) || fristMs <= 0 || !ausDatei || !errDatei || !befehl) {
    process.stderr.write('Aufruf: kind-mit-frist.js <frist-ms> <stdout-datei> <stderr-datei> <befehl> [args…]\n');
    process.exit(2);
  }
  const aus = fs.openSync(ausDatei, 'w');
  const err = fs.openSync(errDatei, 'w');
  let letzte = '';
  let beendet = false;
  const k = spawn(befehl, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  k.stdout.on('data', (b) => { fs.writeSync(aus, b); process.stdout.write(b); letzte = letzteZeile(letzte + '\n' + b.toString('utf8')) || letzte; });
  k.stderr.on('data', (b) => { fs.writeSync(err, b); process.stderr.write(b); });
  const ende = (code) => {
    if (beendet) return;
    beendet = true;
    clearTimeout(wache);
    gruppeBeenden(k.pid, 2000, () => { fs.closeSync(aus); fs.closeSync(err); process.exit(code); });
  };
  const wache = setTimeout(() => {
    const satz = grundText(fristMs, letzte) + '\n';
    fs.writeSync(err, satz);
    process.stderr.write(satz);
    beendet = true;
    gruppeBeenden(k.pid, 5000, () => { fs.closeSync(aus); fs.closeSync(err); process.exit(EXIT_ZEITGRENZE); });
  }, fristMs);
  k.on('error', (e) => { const satz = '[kind-mit-frist] ' + befehl + ': ' + e.message + '\n'; fs.writeSync(err, satz); process.stderr.write(satz); ende(1); });
  k.on('exit', (code, signal) => ende(code === null ? 128 + ((signal && require('node:os').constants.signals[signal]) || 1) : code));
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { EXIT_ZEITGRENZE, MARKE, letzteZeile, grundText };
