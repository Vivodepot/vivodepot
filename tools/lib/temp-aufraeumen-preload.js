'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Temp-Aufräumen im Testprozess (per --require; Befund TEMP-RESTE-FUELLEN-DIE-PLATTE, 28.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   Merkt sich jedes Verzeichnis, das dieser Prozess mit mkdtemp anlegt (fs.mkdtempSync, fs.mkdtemp,
   fs.promises.mkdtemp), und jede Datei oder jedes Verzeichnis, das er mit writeFileSync bzw. mkdirSync
   DIREKT in os.tmpdir() anlegt (ohne mkdtemp — der erste Lauf unter der neuen Wache fand solche Reste in
   mehreren Proben), und räumt beim Prozessende weg. Was schon vorher da war, bleibt unberührt. Eine Probe, die ihr finally vergisst oder
   abbricht, lässt damit nichts mehr liegen — ohne dass jede der Hunderte Proben einzeln nachgezogen
   werden muss. Das eigene finally/after() einer Probe bleibt richtig; dies ist das Netz darunter.

   NUR IM TESTPROZESS: geladen über `node --test --require …` (package.json). Werkzeuge, die ein Test
   als Kindprozess startet, bekommen es nicht — manche geben ihr Verzeichnis bewusst an den Aufrufer
   zurück, und das würde beim Ende des Kindes verschwinden.

   ÜBER NODE_OPTIONS (10.10.2026, Befund TEMP-RESTE-WIEDER): tools/lib/test-lauf.js gibt jedem Testlauf
   NODE_OPTIONS mit `--require` auf diese Datei, damit auch Läufe ohne das package.json-Skript gedeckt
   sind. NODE_OPTIONS erbt aber JEDER Nachfahr, auch das Werkzeug, das ein Test startet. Darum gilt beim
   Laden über NODE_OPTIONS dieselbe Grenze wie oben, als Regel statt als Zufall: wach wird nur ein
   Testprozess (eine Testdatei unter node --test, NODE_TEST_CONTEXT; ein Playwright-Worker,
   TEST_WORKER_INDEX), und er setzt AKTIV_MARKE, damit seine Kinder ruhig bleiben. Der Runner selbst
   (--test in execArgv) legt nichts an und bleibt ruhig, sonst erbten seine Testdateien die Marke.
   Der ausdrückliche --require (execArgv) wirkt wie bisher, ohne diese Regel.

   ESM: `import { mkdtempSync } from 'node:fs'` bindet beim Import; syncBuiltinESMExports() gleicht die
   benannten Exporte nach dem Austausch ab, damit auch .mjs-Proben erfasst sind.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { syncBuiltinESMExports } = require('node:module');

/* OHNE MAGLEV (23.12.2026): Ein Testlauf blieb nach seinem letzten grünen Test stehen, bis die Zeitgrenze ihn beendete. --test-force-exit
   endet mit process.exit; darin wartet der Hauptfaden auf die Arbeitsfäden von V8, und ein Arbeitsfaden des Maglev-Übersetzers wartet auf
   eine Speicherbereinigung, die nur der Hauptfaden fährt (nodejs/node#67596, behoben in nodejs/node#66171). Für Sparkplug steht derselbe
   Schutz an jedem Start des Runners (--no-sparkplug). Hier statt dort, weil jeder Testprozess und jeder Runner diese Datei schon lädt; der
   Schalter gilt für alles, was ab jetzt übersetzt wird. Er kann weg, sobald die Node-Fassung des Repos die Behebung trägt.
   Probe: tests/temp-aufraeumen.test.js [Testende·Maglev]. */
require('node:v8').setFlagsFromString('--no-maglev');

const angelegt = new Set();
const merken = (p) => { if (typeof p === 'string') angelegt.add(p); return p; };
// Direkt in os.tmpdir() (nicht tiefer): nur was dieser Aufruf NEU anlegt.
const direktImTmp = (p) => {
  if (typeof p !== 'string' && !(p instanceof URL)) return null;
  const voll = path.resolve(String(p instanceof URL ? p.pathname : p));
  return path.dirname(voll) === path.resolve(os.tmpdir()) ? voll : null;
};

const AKTIV_MARKE = 'VD_TEMP_AUFRAEUMEN_AKTIV';
const ausdruecklich = process.execArgv.some((a) => /temp-aufraeumen-preload\.js$/.test(a));
const istRunner = process.execArgv.some((a) => a === '--test' || a.startsWith('--test='));
const istTestprozess = !!(process.env.NODE_TEST_CONTEXT || process.env.TEST_WORKER_INDEX);
const wach = ausdruecklich || (!istRunner && istTestprozess && !process.env[AKTIV_MARKE]);

if (wach && !fs.mkdtempSync.__vdTempAufraeumen) {
  process.env[AKTIV_MARKE] = String(process.pid);
  const sync = fs.mkdtempSync;
  const cb = fs.mkdtemp;
  const prom = fs.promises.mkdtemp;
  fs.mkdtempSync = function mkdtempSync(...a) { return merken(sync.apply(this, a)); };
  fs.mkdtemp = function mkdtemp(...a) {
    const i = a.findIndex((x) => typeof x === 'function');
    if (i >= 0) { const f = a[i]; a[i] = (err, p) => { if (!err) merken(p); f(err, p); }; }
    return cb.apply(this, a);
  };
  fs.promises.mkdtemp = async function mkdtemp(...a) { return merken(await prom.apply(this, a)); };
  const wfs = fs.writeFileSync;
  fs.writeFileSync = function writeFileSync(ziel, ...a) {
    const d = direktImTmp(ziel);
    const neu = d && !fs.existsSync(d);
    const r = wfs.call(this, ziel, ...a);
    if (neu) angelegt.add(d);
    return r;
  };
  const mds = fs.mkdirSync;
  fs.mkdirSync = function mkdirSync(ziel, ...a) {
    // Bei recursive auch den obersten neuen Ordner direkt unter os.tmpdir() erfassen.
    const tmp = path.resolve(os.tmpdir());
    const voll = typeof ziel === 'string' ? path.resolve(ziel) : null;
    let oberster = null;
    if (voll && voll.startsWith(tmp + path.sep)) {
      const erster = path.join(tmp, voll.slice(tmp.length + 1).split(path.sep)[0]);
      if (!fs.existsSync(erster)) oberster = erster;
    }
    const r = mds.call(this, ziel, ...a);
    if (oberster && fs.existsSync(oberster)) angelegt.add(oberster);
    return r;
  };
  fs.mkdtempSync.__vdTempAufraeumen = true;
  syncBuiltinESMExports();

  // Chromium schreibt unter Linux eigene Reste in sein TMPDIR (.org.chromium.Chromium.*), aus einem Kindprozess, den kein
  // mkdtemp hier erfasst. Darum bekommt jeder Chromium-Start dieses Prozesses ein eigenes mkdtemp-Verzeichnis
  // (tools/lib/browser-eigenes-tmp.js); die Wache um den Lauf bleibt unverändert.
  require('./browser-eigenes-tmp.js').beimLadenPatchen();

  const raeumen = () => {
    for (const p of angelegt) { try { fs.rmSync(p, { recursive: true, force: true }); } catch (_) { /* weg oder gesperrt */ } }
  };
  // Danach arbeitet nur noch Node: der Runner beendet einen Prozess, der ab hier stehen bleibt (test-exit-watch.js, 24.12.2026).
  process.on('exit', () => { raeumen(); if (!istRunner) require('./test-exit-watch.js').markExit(); });
  /* SIGNALE (02.11.2026, Befund TEMP-LECK-TESTS): bei SIGTERM, SIGINT oder SIGHUP feuert Node kein 'exit'. Ein Lauf, den
     eine Zeitgrenze oder ein Abbruch beendete, ließ so alles liegen (gemessen: rund 16.000 produkt-html-Reste). Jetzt räumt
     der Preload auch dann. Danach gilt das Signal wie vorher: der Hörer hängt mit `once` und löst es nur neu aus, wenn kein
     anderer Hörer mehr da ist. Dieselbe Regel hält der Helfer tests/produkt-html-erzeugen.js; so beendet der LETZTE Hörer
     den Prozess, und keiner wartet auf den anderen. Ein Hörer, der bleiben will (eigene Behandlung), entscheidet selbst. */
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
    process.once(sig, () => {
      raeumen();
      if (process.listenerCount(sig) === 0) process.kill(process.pid, sig);
    });
  }
}

module.exports = { angelegt, wach, AKTIV_MARKE };
