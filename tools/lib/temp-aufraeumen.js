'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Temp-Aufräumen — was Tests unter os.tmpdir anlegen, verschwindet wieder (28.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   DER ANLASS (Befund TEMP-RESTE-FUELLEN-DIE-PLATTE, HOCH). Die Platte war fast voll: 328 GB in
   rund 180 000 Verzeichnissen unter os.tmpdir, liegengelassen von Tests (größte Präfixe
   oeffentlicher-zuschnitt-test-, produkt-html-privat-de-, kvf-gl-, kvf-, krypto-prop-,
   vd-feldregister-test-). Hunderte Proben legten mit mkdtemp an und räumten nicht ab, jede für
   sich klein; die Summe über Wochen hielt die Maschine an.

   DREI SCHICHTEN, keine hängt an der Sorgfalt einer einzelnen Probe:
   1. temp-aufraeumen-preload.js (per --require in jedem Testprozess): merkt sich jedes mkdtemp
      und räumt es beim Prozessende.
   2. Die Wache um `npm test` (tools/geteilte-git-config-wache.js) gibt dem Lauf ein EIGENES
      TMPDIR. Was nach dem Lauf darin liegt, ist liegengeblieben — rot, mit den Präfixen. Ein
      eigenes Verzeichnis statt Zählen im gemeinsamen tmpdir: parallele Suiten anderer Sitzungen
      verschieben dort jede Zahl.
   3. Danach räumt die Wache das Laufverzeichnis und verwaiste Laufverzeichnisse abgebrochener Läufe
      (PID tot) — AUSSCHLIESSLICH diesen eigenen Namensraum `vd-lauf-*`. Keine Säuberung nach
      Präfixen aus dem Code im gemeinsamen tmpdir: viele Präfixe sind zusammengesetzt
      (`produkt-html-${slug}-`), das Erkennen wäre unsicher, und eine Aufräumaktion, die an fremde
      Dateien geht, kann private Daten gefährden (entschieden am 28.09.2026).

   BESITZER-DATEI (10.10.2026, Befund TEMP-RESTE-WIEDER): jedes Laufverzeichnis trägt die PID seines
   Besitzers in einer eigenen Datei (BESITZER_DATEI). Verwaist ist ein Laufverzeichnis NUR, wenn diese
   Datei existiert und ihr Prozess nachweislich fort ist (process.kill(pid, 0) wirft ESRCH). Ein
   Verzeichnis ohne Besitzer-Datei, mit unlesbarer PID oder mit einem Prozess, den wir nur nicht
   signalisieren dürfen (EPERM), bleibt liegen — nie wird nach Alter oder nach dem Namen allein
   geräumt. Laufverzeichnisse von vor dieser Fassung (ohne Besitzer-Datei) räumt darum nichts mehr
   von selbst; sie gehen nur über eine geprüfte Liste von Hand.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const LAUF_PRAEFIX = 'vd-lauf-';
const BESITZER_DATEI = '.vd-lauf-besitzer';
/** Ein eigenes TMPDIR für einen Lauf, mit der PID seines Besitzers darin. */
function laufVerzeichnis(basis = os.tmpdir(), pid = process.pid) {
  const dir = fs.mkdtempSync(path.join(basis, LAUF_PRAEFIX + pid + '-'));
  fs.writeFileSync(path.join(dir, BESITZER_DATEI), String(pid) + '\n');
  return dir;
}

/** Die PID aus der Besitzer-Datei, oder null (keine Datei, nicht lesbar, keine Zahl). */
function besitzerLesen(dir) {
  let text;
  try { text = fs.readFileSync(path.join(dir, BESITZER_DATEI), 'utf8'); } catch (_) { return null; }
  const pid = Number(String(text).trim());
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

/** Räumt ein Laufverzeichnis samt Inhalt (die Wache ruft es nach jedem Lauf, in jedem Fall).
    Auf darwin vorher chmod -RN: macOS legt in einem Home, das ein Browser im Lauf bekommt (netz-sperre, Firefox unter
    macOS 27), Library/ mit der ACL „group:everyone deny delete“ an, und rmSync scheitert dann an ENOTEMPTY (gemessen
    21.10.2026 im globalTeardown der E2E). Probe: tests/lauf-verzeichnis-acl.test.js.
    Unter Last (11.12.2026, Pick-Hook bei Last 56 zweimal rot mit ENOTEMPTY ohne rotes Probenergebnis) schreibt ein
    ausklingendes Kind noch in das Verzeichnis, während es geräumt wird. Darum räumt rmSync mit Wiederholungen
    (maxRetries, Node wiederholt bei ENOTEMPTY, EBUSY, EPERM); bleibt danach ein Rest, wirft das Räumen nicht: der Rest trägt
    die Besitzer-Datei und fällt an verwaisteLaeufeRaeumen, sobald der Besitzer fort ist. Rückgabe: true = geräumt.
    Probe: tests/lauf-verzeichnis-unter-last.test.js. */
const RAEUMEN_WIEDERHOLUNG = Object.freeze({ maxRetries: 10, retryDelay: 100 });
function laufVerzeichnisRaeumen(dir, plattform = process.platform, rm = fs.rmSync) {
  if (plattform === 'darwin' && fs.existsSync(dir)) spawnSync('/bin/chmod', ['-RN', dir], { stdio: 'ignore' });
  try {
    rm(dir, { recursive: true, force: true, ...RAEUMEN_WIEDERHOLUNG });
    return true;
  } catch (e) {
    if (!['ENOTEMPTY', 'EBUSY', 'EPERM'].includes(e && e.code)) throw e;
    process.stderr.write('[temp-aufraeumen] ' + dir + ' nach Wiederholungen nicht ganz geräumt (' + e.code + '); bleibt für verwaisteLaeufeRaeumen.\n');
    return false;
  }
}

/* Keine Reste, sondern Caches, die ein Lauf über Prozessgrenzen teilt und die mit dem Laufverzeichnis
   verschwinden — sie lassen nichts wachsen. Jeder Eintrag mit Grund; die Liste wächst nicht ohne einen. */
const LAUF_CACHES = Object.freeze([
  { muster: /^vivodepot-e2e-gebacken-[0-9a-f]{12}-/, grund: 'die gebackenen Produkte des E2E-Laufs (tests/e2e/global-setup.js): globalSetup schreibt, jeder Worker liest dieselbe Datei — mkdtemp ginge über die Prozessgrenze nicht' },
  { muster: /^node-compile-cache$/, grund: 'der Kompilier-Cache von Node (module.enableCompileCache, von einer Abhängigkeit eingeschaltet)' },
]);

/** Was im Laufverzeichnis liegt, nach Präfix gezählt (Präfix = Name bis zum letzten Bindestrich); Caches zählen nicht. */
function reste(dir) {
  let namen = [];
  try { namen = fs.readdirSync(dir).filter((n) => n !== BESITZER_DATEI && !LAUF_CACHES.some((c) => c.muster.test(n))); } catch (_) { return { anzahl: 0, praefixe: {} }; }
  const praefixe = {};
  for (const n of namen) {
    const p = n.includes('-') ? n.slice(0, n.lastIndexOf('-') + 1) : n;
    praefixe[p] = (praefixe[p] || 0) + 1;
  }
  return { anzahl: namen.length, praefixe };
}

function prozessLebt(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/* Nachweislich fort: nur ESRCH. EPERM heißt „lebt, gehört jemand anderem“; jeder andere Fehler ist kein Nachweis. */
function besitzerTot(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; }
}

/** Verwaiste Laufverzeichnisse (vd-lauf-*, Besitzer-Datei da, Besitzer nachweislich fort) im gemeinsamen tmpdir. Sonst nichts. */
function verwaisteLaeufeRaeumen({ basis = os.tmpdir() } = {}) {
  const geraeumt = [];
  let namen = [];
  try { namen = fs.readdirSync(basis); } catch (_) { return geraeumt; }
  for (const n of namen) {
    if (!n.startsWith(LAUF_PRAEFIX)) continue;
    const dir = path.join(basis, n);
    const pid = besitzerLesen(dir);
    if (pid === null || !besitzerTot(pid)) continue;
    try { laufVerzeichnisRaeumen(dir); geraeumt.push(n); } catch (_) { /* nächstes Mal */ }
  }
  return geraeumt;
}

module.exports = {
  LAUF_PRAEFIX, LAUF_CACHES, BESITZER_DATEI, laufVerzeichnis, laufVerzeichnisRaeumen, reste, verwaisteLaeufeRaeumen,
  prozessLebt, besitzerLesen, besitzerTot,
};
