'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Suite-Platz — globale Plätze für schwere Läufe über ALLE Arbeitsbäume (27.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   DER ANLASS. Die Regel „vor dem Start die laufenden Suiten zählen, bei zwei nicht starten“
   ist ein Wettlauf: zwei Sitzungen zählen im selben Augenblick je eins und starten beide.
   Am 27.09.2026 liefen so drei Suiten gleichzeitig, eine brach ab, obwohl ihre Sitzung
   korrekt gezählt hatte. Zählen ist keine Sperre.

   WAS ES TUT. Ein schwerer Lauf (Commit mit Suite, Push, `npm test`, die Vorbereitung einer
   Landung) holt ATOMAR einen von N Plätzen (Vorgabe 2, `VD_SUITE_PLAETZE`). Ein Platz ist eine
   Datei `platz-<k>.lock` im gemeinsamen Verzeichnis (Vorgabe `~/.cache/vivodepot-suite-platz/`,
   `VD_SUITE_PLATZ_DIR`), angelegt mit dem `wx`-Flag: zwei Prozesse können denselben Platz nicht
   beide bekommen, das Betriebssystem entscheidet.

   VERERBUNG. Wer einen Platz hält, setzt `VD_SUITE_PLATZ_GEHALTEN` in seiner Umgebung. Jeder
   Kindprozess sieht die Variable und holt KEINEN zweiten Platz. Ohne das sperrte sich ein Lauf
   selbst aus. Seit 24.10.2026 trägt auch die ppid-Kette (VERERBUNG ÜBER DIE PPID-KETTE, bei geerbterPlatz).

   VERWAISTE PLÄTZE (Halter tot: abgebrochene Sitzung, kill -9) werden beim nächsten Versuch
   geräumt, einmal je Platz, und gemeldet.

   WARTESCHLANGE (28.09.2026, Befund SUITE-PLATZ-OHNE-WARTESCHLANGE). Ohne Reihenfolge gewann
   jeder freie Platz, wer im Augenblick des Freiwerdens zufällig zugriff. Eine Sitzung, die
   nahtlos von landung-vorbereiten in den pre-commit ging, holte ihren Platz sofort neu; eine
   andere wartete zweimal 600 s und brach ab. Jetzt zieht, wer warten muss, ein TICKET (Datei in
   `tickets/`, Name = Zeitstempel + PID, mit `wx`). Ein freier Platz geht an die ältesten lebenden
   Tickets: wer auf Rang r steht (0 = ältestes), darf nur zugreifen, wenn mehr als r Plätze frei
   sind. Wer ohne Ticket kommt, steht HINTER allen Tickets — auch der Folgeschritt derselben
   Sitzung. Tickets toter Prozesse zählen nicht und werden geräumt. Kinder mit geerbtem Platz
   ziehen kein Ticket, sie gehören zum laufenden Lauf.

   VORRANG (28.09.2026, Befund PUSH-WARTET-HINTER-VORBEREITUNG). Reine Ankunftsreihenfolge ließ die
   Vorbereitungen späterer Fassungen die Plätze halten, während der Push der früheren wartete — und
   jede dieser Vorbereitungen verfällt mit der früheren Landung ohnehin. Darum zwei Stufen: ein
   Push (Name `pre-push`) steht vor allem anderen, innerhalb einer Stufe gilt die Ankunft. Ein
   laufender Lauf wird nicht verdrängt; der Vorrang wirkt beim nächsten frei werdenden Platz.

   PUSH EXKLUSIV (28.09.2026, Befund ZWEI-PUSHES-PARALLEL). Zweimal an einem Abend liefen zwei pre-push gleichzeitig,
   beide mit Wort; einer kommt am Ende non-fast-forward zurück, nach dem teuersten Teil. Ein Push nimmt darum keinen
   Platz, solange ein anderer Push einen hält — auch wenn einer frei ist; er wartet mit seinem Ticket. Solange er so
   wartet, hält sein Ticket anderen Läufen den freien Platz nicht zu (er könnte ihn ohnehin nicht nehmen). Wer danach
   drankommt, prüft im Hook einmal live, ob der Kanon noch sein Vorfahr ist.

   VORRANG-MARKE (01.10.2026). Festgelegt wird, welcher Arbeitsbaum mit seiner Landung dran ist; ohne Mechanismus
   nahmen andere Läufe ihm die Plätze, und ein fertiger Push wartete. Die Marke ist die Datei `reihe` im Platz-Verzeichnis:
   `{ "baum": <absoluter Pfad>, "gesetztAm": <ISO> }`, geschrieben vom Kommandozeilenwerkzeug der Plätze (`--reihe <baum>`). Solange sie
   gilt, nimmt der markierte Baum einen freien Platz vor allen Tickets. Jeder andere Lauf bekommt nur dann einen Platz,
   wenn er `pre-commit` heißt, kein anderer nicht markierter Lauf schon einen hält und — solange der markierte Baum noch
   keinen hält — danach einer für ihn frei bleibt. Laufende Läufe werden nicht verdrängt.
   Die Marke VERFÄLLT nach 90 Minuten und wenn der markierte Baum nicht mehr existiert: eine liegengebliebene Marke legte
   sonst alle anderen lahm. Ohne gültige Marke gilt das Verhalten davor, unverändert.

   ZUSATZPLATZ NACH ANKUNFT UND ART (01.10.2026, Befund SUITE-PLATZ-TICKET-REIHENFOLGE). Bei gültiger Marke las die
   Vergabe die Tickets nicht: den einen Platz neben dem markierten Baum nahm der pre-commit, der zuerst nachsah, und ein
   Lauf mit anderem Namen bekam ihn nie — ein älteres Ticket wartete über Stunden, weil die Marke mehrfach neu gesetzt
   wurde. Jetzt geht der Zusatzplatz an das ÄLTESTE Ticket außerhalb des markierten Baums, gleich welcher Name; wer ohne
   Ticket kommt, steht dahinter. Getrennt wird nach ART: ein Browserlauf (`artVon` = 'e2e') bekommt ihn nicht, solange
   der andere Platz selbst einen Browserlauf hält — parallele Browserläufe ließen Journey-Proben fallen. Er wartet dann
   auf das Ende jenes Laufs, nicht auf die Marke; eine Höchstdauer braucht es darum nicht. Er hält den Zusatzplatz dabei
   niemandem zu. Der Push bleibt exklusiv (oben).

   PLATZART AIR (04.10.2026). Ein Lauf auf einem entfernten Prüfrechner (ein Commit, der dort statt hier geprüft wird)
   belegt hier keinen Suite-Platz, aber einen AIR-PLATZ: Unterverzeichnis `air/` desselben
   Verzeichnisses, `VD_AIR_PLAETZE` (Vorgabe 2 seit 02.12.2026: zwei Airs, je einer ein Lauf zur Zeit; vorher 1). Wer warten muss, zieht ein Ticket in
   `air/tickets/` wie oben. `--anzeigen` nennt beide Arten getrennt.

   AIR-PLATZ ALS DRITTER PLATZ (16.10.2026). Bis hierher galt „ein Platz je Sitzung über beide Arten“: hielt eine Sitzung
   (dieselbe cwd auf diesem Rechner) einen Suite-Platz, bekam sie keinen Air-Platz, und umgekehrt. Das ließ den Prüfrechner
   leer stehen, während hier ein Push oder eine Landung lief, deren Node-Suite und Chromium-Hauptlauf er hätte tragen können.
   Jetzt zählt der Air-Platz unabhängig: eine Sitzung darf einen Suite-Platz UND den Air-Platz halten (z. B. pre-push: Rest
   hier, Hauptlauf dort, parallel). Unverändert: VD_SUITE_PLAETZE und VD_AIR_PLAETZE, die Lastgrenze vor jedem Suite-Platz
   (der Air-Platz hing nie an der Last hier — dort rechnet der Prüfrechner), Warteschlange, Vorrang, Push exklusiv und
   Vorrang-Marke. Mehr als einen Suite-Platz bekommt ein Lauf weiterhin nicht: Kinder erben ihn (VERERBUNG oben).
   LEERLAUF-WARNUNG (16.10.2026): `--anzeigen` warnt, wenn der Air-Platz frei ist, während hier Läufe mit auslagerbarem Anteil
   einen Suite-Platz halten oder warten (AUSLAGERBAR unten) — wer die Plätze nachts liest, sieht den Leerlauf.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const UMGEBUNG_GEHALTEN = 'VD_SUITE_PLATZ_GEHALTEN';

/* KEIN TESTLÄUFER IM ECHTEN PLATZ (02.10.2026, Befund PLATZ-LECK-HOOK-TESTS, HOCH). Tests fahren Hook-Ausschnitte als
   Shell-Skript mit geerbter Umgebung. Einzeln gestartet (ohne VD_SUITE_PLATZ_GEHALTEN) holte so ein Ausschnitt seinen Platz in
   der ECHTEN Schlange und stand dort als Wartender vor echten Pushes (Belege: pre-push-stdin-erschoepfung 02.10. 00:38,
   pre-push-bestand-waechter-erneut 02.10.). Darum: läuft der Prozess unter einem Testläufer — erkennbar an einem Merkmal, das
   der Läufer seinen Kindern vererbt —, gibt es den echten Pfad NICHT, auch nicht mit geerbtem Platz. Ein Test nennt sein
   eigenes VD_SUITE_PLATZ_DIR (tests/helfer/platz-isoliert.js). Wer einen geerbten Platz hat, braucht kein Verzeichnis:
   platzHolen kehrt dann vorher zurück. Die Merkmale: NODE_TEST_CONTEXT (node --test), TEST_WORKER_INDEX und
   TEST_PARALLEL_INDEX (Playwright-Arbeiter, playwright/lib/worker/workerProcessEntry.js), JEST_WORKER_ID, VITEST, und
   VD_HOOK_SPERRE_JE_PID (tests/hook-sperre-testumgebung.js, in jedem Testprozess von npm test). Ein echter Hook setzt keines. */
const TESTLAEUFER_MERKMALE = Object.freeze(['NODE_TEST_CONTEXT', 'TEST_WORKER_INDEX', 'TEST_PARALLEL_INDEX', 'JEST_WORKER_ID',
  'VITEST', 'VD_HOOK_SPERRE_JE_PID']);
function testlaeuferMerkmale(env = process.env) {
  return TESTLAEUFER_MERKMALE.filter((k) => env[k] !== undefined && env[k] !== '');
}

function verzeichnis(env = process.env) {
  if (env.VD_SUITE_PLATZ_DIR) return env.VD_SUITE_PLATZ_DIR;
  const merkmale = testlaeuferMerkmale(env);
  if (merkmale.length) {
    throw new Error('[suite-platz] ABBRUCH: ein Testläufer (' + merkmale.join(', ') + ') ohne eigenes VD_SUITE_PLATZ_DIR '
      + 'würde die ECHTE Platz-Schlange belegen und echte Pushes blockieren. Der Test setzt sein Verzeichnis selbst '
      + '(tests/helfer/platz-isoliert.js).');
  }
  return path.join(os.homedir(), '.cache', 'vivodepot-suite-platz');
}

/* ZENTRALE PLATZZAHL (20.10.2026): bis hierher kannte die Platzzahl nur die Umgebungsvariable
   VD_SUITE_PLAETZE, und die setzte jede Sitzung selbst — eine Regel „ab jetzt ein Platz“ galt nur per Nachricht. Jetzt liegt sie
   als Datei im Platz-Verzeichnis (`plaetze.json`, { plaetze, grund, gesetztAm }), das alle Läufe teilen; sie geht der Variable vor.
   Setzen über das Kommandozeilenwerkzeug der Plätze mit `--plaetze <n> --grund "…"`. Fehlt sie oder ist sie unlesbar, gilt wie
   bisher die Variable, sonst 2. Probe: [Platzzahl zentral]. */
const PLAETZE_DATEI = 'plaetze.json';
function plaetzeZentral(dir) {
  if (!dir) return null;
  try {
    const n = JSON.parse(fs.readFileSync(path.join(dir, PLAETZE_DATEI), 'utf8')).plaetze;
    return Number.isInteger(n) && n >= 1 ? n : null;
  } catch (_) { return null; }
}
function anzahl(env = process.env, dir = null) {
  let d = dir;
  if (!d) { try { d = verzeichnis(env); } catch (_) { d = null; } }
  const zentral = plaetzeZentral(d);
  if (zentral) return zentral;
  const n = Number(env.VD_SUITE_PLAETZE);
  return Number.isInteger(n) && n >= 1 ? n : 2;
}
function plaetzeSetzen({ dir = verzeichnis(), plaetze, grund, jetzt = new Date() } = {}) {
  if (!Number.isInteger(plaetze) || plaetze < 1) throw new Error('Platzzahl muss eine ganze Zahl ab 1 sein');
  const g = typeof grund === 'string' ? grund.trim() : '';
  if (g.length < 10) throw new Error('die Platzzahl braucht einen Grund');
  fs.mkdirSync(dir, { recursive: true });
  // Eine gesetzte Zahl der Klein-Plätze (KLEINE LÄUFE GEZÄHLT) bleibt stehen.
  let alt = {};
  try { alt = JSON.parse(fs.readFileSync(path.join(dir, PLAETZE_DATEI), 'utf8')) || {}; } catch (_) { /* keine */ }
  const klein = Number.isInteger(alt.kleinPlaetze) ? { kleinPlaetze: alt.kleinPlaetze } : {};
  atomarErsetzen(path.join(dir, PLAETZE_DATEI), JSON.stringify({ plaetze, ...klein, grund: g, gesetztAm: jetzt.toISOString() }) + '\n');
}

/* LASTGRENZE (06.10.2026). Am 06.10.2026 lag die Last bei 86–173 (12:36–12:40, `uptime`), die Verbindung fiel aus, der
   Rechner musste aus. Die Plätze zählten nur Läufe, nicht die Last: Erzeuger, Bildaufnahmen und Proben ohne Platz und rund
   dreißig Fenster liefen daneben. Darum wartet jeder Lauf, der über diese Plätze geht (--holen), und jeder kleine Lauf
   (--klein: Erzeuger, Bildaufnahmen, gezielte Proben, ohne Platz), bis die 1-Minuten-Last unter VD_LAST_GRENZE liegt
   (Vorgabe 12). Geprüft wird nur an der ECHTEN Schlange (kein VD_SUITE_PLATZ_DIR): Proben arbeiten in eigenen
   Verzeichnissen und würden sonst an der Last der Suite hängen, die sie selbst fährt. Ein geerbter Platz wartet nicht noch
   einmal. Unter einem Testläufer ohne eigenes Verzeichnis wartet nichts: dort verweigert verzeichnis() die echte Schlange
   laut, und das darf keine Lastpause verdecken (sonst hängt diese Probe an der Last der Maschine). */
function lastGrenze(env = process.env) {
  const n = Number(env.VD_LAST_GRENZE);
  return Number.isFinite(n) && n > 0 ? n : 12;
}
/* EIGENE GRENZE FÜR VOLLE PLÄTZE (24.10.2026). Um 17:51 war Platz 1 frei, und vier pre-commits warteten bei Last
   16–17 an der Grenze 12 — mit einem laufenden vollen Lauf fällt die Last kaum unter 12, ein zweiter voller Lauf startete
   praktisch nie. Volle Plätze prüfen darum gegen VD_LAST_GRENZE_VOLL (Vorgabe 24, s. Nachtrag): zwei volle Läufe liegen bei 22–28
   (LASTREGEL 24.10.2026 03:34), unter der Meldeschwelle 30. Klein-Läufe bleiben bei VD_LAST_GRENZE (12) mit dem
   Voranschlag aus kleinStartFrei(). Wer nur VD_LAST_GRENZE ausdrücklich setzt (Proben, eine Sitzung von Hand), setzt damit
   beide Grenzen. NACHTRAG 24.10.2026: Vorgabe 24 statt 20. Gemessen macht ein voller Lauf allein 10–15 Last; unter 20 wartete
   der zweite volle Platz neben einem laufenden vollen Lauf noch zu oft. Probe: [Last·Voll]. */
function lastGrenzeVoll(env = process.env) {
  const n = Number(env.VD_LAST_GRENZE_VOLL);
  if (Number.isFinite(n) && n > 0) return n;
  return env.VD_LAST_GRENZE ? lastGrenze(env) : 24;
}
/* ECHTE LAST STATT LOAD-AVERAGE (19.12.2026, Ablaufregel vor Werkzeug). Auf macOS zählt der Load-Average auch wartende Threads
   (I/O, Schlaf in Kernel-Aufrufen) mit; gemessen am 19.12.2026 lag er bei 40 auf 15 Kernen, während der Rechner kalt und leise war,
   und hielt Läufe auf. Die Last aller Grenzen hier ist darum die echte CPU-Belegung: belegte Kerne aus zwei Stichproben von
   os.cpus() (Rechenzeit außer idle durch gesamte Zeit, mal Kernzahl). Sie steigt nie über die Kernzahl, die Grenzen (12, 20, 24)
   greifen also nur, wenn die Kerne tatsächlich voll rechnen; begrenzt wird sonst allein über die Zahl der Plätze.
   `cpus` und `warteMs` nur für Proben. Probe: [Last·Echt] in tests/suite-platz-last-echt.test.js. */
function echteLast({ cpus = () => os.cpus(), warteMs = 250 } = {}) {
  const summe = (liste) => liste.reduce((a, c) => {
    const t = c.times; const gesamt = t.user + t.nice + t.sys + t.idle + t.irq;
    return { gesamt: a.gesamt + gesamt, idle: a.idle + t.idle };
  }, { gesamt: 0, idle: 0 });
  const vorher = cpus();
  if (warteMs > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, warteMs);
  const nachher = cpus();
  const a = summe(vorher); const b = summe(nachher);
  const gesamt = b.gesamt - a.gesamt;
  if (!(gesamt > 0) || !nachher.length) return 0;
  return Math.max(0, Math.min(nachher.length, (1 - (b.idle - a.idle) / gesamt) * nachher.length));
}
/* SPEICHERGRENZE (19.12.2026). Die Abstürze am 18.12.2026 waren Speicher-Abstürze (JetsamEvent 16:18 und 18:35 in
   /Library/Logs/DiagnosticReports), nicht CPU: Load-Average und belegte Kerne messen das nicht. Ein Lauf wartet darum, solange
   (a) `memory_pressure` weniger als SPEICHER_FREI_MIN Prozent frei meldet, (b) der Swap seit der ersten Messung nach dem letzten
   Systemstart um mehr als SWAP_ZUWACHS_MAX_MB gewachsen ist (Basis je Start in der Datei SWAP_BASIS_DATEI der Schlange; der Swap
   eines lange laufenden Rechners allein ist kein Grund) oder (c) `pmset -g therm` eine Temperatur- oder Leistungswarnung meldet.
   Lässt sich ein Wert nicht lesen (anderes System), zählt er nicht. `messen` nur für Proben. Probe: [Speicher] in
   tests/suite-platz-last-echt.test.js. */
const SPEICHER_FREI_MIN = 25;
const SWAP_ZUWACHS_MAX_MB = 2048;
const SWAP_BASIS_DATEI = 'swap-basis.json';
function _befehl(cmd, args) {
  try { return require('node:child_process').execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000 }); } catch (_) { return ''; }
}
function speicherMessen() {
  const mp = /free percentage:\s*(\d+)%/.exec(_befehl('memory_pressure', []));
  const sw = /used = ([0-9.]+)M/.exec(_befehl('sysctl', ['-n', 'vm.swapusage']));
  const bt = /sec = (\d+)/.exec(_befehl('sysctl', ['-n', 'kern.boottime']));
  const th = _befehl('pmset', ['-g', 'therm']);
  const warnung = th.split('\n').some((z) => /warning level|CPU_Speed_Limit|CPU_Scheduler_Limit/i.test(z) && !/No (thermal|performance) warning level has been recorded/i.test(z)
    && !/=\s*100\b/.test(z));
  return { freiProzent: mp ? Number(mp[1]) : null, swapMB: sw ? Number(sw[1]) : null, start: bt ? bt[1] : null, warnung };
}
/** Warum gerade nicht gestartet werden darf (Speicher, Swap, Temperatur), oder null. */
function speicherGrund({ dir = null, messen = speicherMessen } = {}) {
  const m = messen() || {};
  if (typeof m.freiProzent === 'number' && m.freiProzent < SPEICHER_FREI_MIN) return `Speicher nur ${m.freiProzent} % frei (< ${SPEICHER_FREI_MIN} %)`;
  if (m.warnung) return 'Temperatur- oder Leistungswarnung (pmset -g therm)';
  if (typeof m.swapMB === 'number' && dir) {
    const datei = path.join(dir, SWAP_BASIS_DATEI);
    let basis = null;
    try { basis = JSON.parse(fs.readFileSync(datei, 'utf8')); } catch (_) { /* noch keine Basis */ }
    if (!basis || basis.start !== m.start || typeof basis.swapMB !== 'number') {
      try { fs.mkdirSync(dir, { recursive: true }); atomarErsetzen(datei, JSON.stringify({ start: m.start, swapMB: m.swapMB })); } catch (_) { /* ohne Basis kein Swap-Grund */ }
      return null;
    }
    if (m.swapMB - basis.swapMB > SWAP_ZUWACHS_MAX_MB) return `Swap seit dem Start um ${Math.round(m.swapMB - basis.swapMB)} MB gewachsen (> ${SWAP_ZUWACHS_MAX_MB} MB)`;
  }
  return null;
}
function lastAbwarten({ env = process.env, grenze = lastGrenze(env), last = () => echteLast(), speicher = speicherMessen, wartenS = 0, pauseS = 15,
  melden = () => {}, pruefen = !env.VD_SUITE_PLATZ_DIR && !env[UMGEBUNG_GEHALTEN] && !testlaeuferMerkmale(env).length } = {}) {
  if (!pruefen) return { frei: true, geprueft: false, grenze };
  const sDir = (() => { try { return verzeichnis(env); } catch (_) { return null; } })();
  let l = last();
  let sg = speicherGrund({ dir: sDir, messen: speicher });
  if (l < grenze && !sg) return { frei: true, geprueft: true, last: l, grenze };
  melden({ last: l, grenze, speicher: sg });
  const ende = Date.now() + wartenS * 1000;
  while (Date.now() < ende) {
    if (pauseS > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, pauseS * 1000);
    l = last();
    sg = speicherGrund({ dir: sDir, messen: speicher });
    if (l < grenze && !sg) return { frei: true, geprueft: true, last: l, grenze };
  }
  return { frei: false, geprueft: true, last: l, grenze, ...(sg ? { speicher: sg } : {}) };
}

/* PLATZART AIR (s. Kopf). */
function airVerzeichnis(dir) { return path.join(dir, 'air'); }
function anzahlAir(env = process.env) {
  const n = Number(env.VD_AIR_PLAETZE);
  return Number.isInteger(n) && n >= 1 ? n : 2;
}
function gleicheSitzung(e, cwd, host = os.hostname()) {
  return !!e && (e.host === undefined || e.host === host) && echterPfad(e.cwd || '') === echterPfad(cwd);
}

/* AUSLAGERBAR (16.10.2026, LEERLAUF-WARNUNG im Kopf). Läufe, deren schwerer Teil — Node-Suite und Chromium-Hauptlauf, die
   Menge, die der Prüfrechner gleichwertig trägt (sein Gleichwertigkeitsbeleg) — auch dort laufen könnte. Benannt nach
   den Namen, mit denen die Läufe ihren Platz holen (die beiden Git-Hooks, die Landungsvorbereitung, die
   Wache von npm test); dazu jeder Lauf, dessen Name e2e oder chromium trägt. Nicht darunter: Erzeuger und reine
   Firefox-/Cross-Läufe — die trägt der Prüfrechner nicht. Die Liste steuert nur die Warnung, keine Vergabe. */
const AUSLAGERBAR_NAMEN = Object.freeze(['pre-push', 'landung-vorbereiten', 'pre-commit', 'npm test']);
const AUSLAGERBAR_MUSTER = /e2e|chromium/i;
function auslagerbar(name) { return AUSLAGERBAR_NAMEN.includes(name) || AUSLAGERBAR_MUSTER.test(String(name || '')); }
/* WAS WIRKLICH AUSLAGERT (20.10.2026, Mitfix zu SUITE-DAUER-WAECHST): die Warnung zählte nach dem Namen und damit jeden
   landung-vorbereiten, pre-commit und npm test — auch dort, wo nichts aufs Air gehen kann. Ausgelagert wird heute: der pre-push
   (Suite und Hauptlauf), der Chromium-Hauptlauf in landung-vorbereiten nur in einem Baum, der selbst pusht (Zweig zug-… oder
   `git config --worktree vd.push u2-kanon`, a7), und Läufe mit e2e oder chromium im Namen. Die Schnellstufe des pre-commit und
   npm test lagern nichts aus. Die Liste steuert nur die Warnung, keine Vergabe. Probe:
   [Platzart Air·Leerlauf genau]. */
function pushtSelbst(cwd) {
  if (!cwd) return false;
  // Ohne GIT_*-Umgebung eines Hooks (U2-ADR-232): sonst gewänne GIT_DIR gegen die cwd des Baums.
  const env = require('./ohne-git-umgebung.js').ohneGitUmgebung(process.env);
  const git = (args) => { try { return require('node:child_process').execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000, env }).trim(); } catch (_) { return ''; } };
  return git(['symbolic-ref', '--short', '-q', 'HEAD']).startsWith('zug-') || git(['config', '--worktree', '--get', 'vd.push']) === 'u2-kanon';
}
/* NUR BÄUME, DIE SELBST PUSHEN (05.11.2026, Air-Freiräumen): auch ein Lauf mit e2e oder chromium im Namen geht nur aufs Air,
   wenn sein Baum selbst pusht (die Air-Vorprüfung verlangt die Ansage). Ein öffentlicher E2E-Lauf aus einem
   Quellbaum ohne zug-Zweig löste die Warnung aus, obwohl er nicht aufs Air kann. Der pre-push pusht immer. */
function wirklichAuslagerbar(e, pushtSelbstFn = pushtSelbst) {
  const name = String((e && e.name) || '');
  if (name === 'pre-push') return true;
  if (name === 'landung-vorbereiten' || AUSLAGERBAR_MUSTER.test(name)) return pushtSelbstFn(e.cwd);
  return false;
}

/* AIR-PLATTE (05.11.2026, Air-Freiräumen). suite-platz misst nur die Platte dieses Rechners; eine Bedingung „Air-Platte
   ≥ N GB“ ließ sich darum nie prüfen. Holt die Air-Vorprüfung das Protokoll eines Air-Laufs ab, liest es die Zeile des
   Schritts „Platte“ (df -h im Job umgebung; seit dem 11.12.2026 im Schritt „Umgebung · Platte“ des einen Jobs vorpruefung) und
   legt sie hier ab: air/platte.json { freiGB, lauf, zeit }. `--anzeigen` nennt sie mit ihrem Stand. Kein zusätzlicher Abruf bei
   GitHub. Probe: [Platzart Air·Platte]. */
const AIR_PLATTE_DATEI = 'platte.json';
const DF_EINHEIT = { Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 };
/** Freier Platz in GB (10⁹ Byte) aus dem Protokoll eines Air-Laufs (df -h im Schritt „Platte“); nicht lesbar: null. */
function airPlatteAusProtokoll(log) {
  const zeilen = String(log || '').split('\n').filter((z) => /\bumgebung\b/.test(z) || /\tUmgebung · Platte\b/.test(z) || /^\/dev\//.test(z.trim()));
  for (const z of zeilen) {
    const m = /\/dev\/\S+\s+\S+\s+\S+\s+([0-9.]+)(Ki|Mi|Gi|Ti|K|M|G|T)\s/.exec(z);
    if (m) return Math.round(Number(m[1]) * DF_EINHEIT[m[2]] / 1e8) / 10;
  }
  return null;
}
function airPlatteSchreiben({ freiGB, lauf, zeit = new Date().toISOString() }, dir = verzeichnis()) {
  if (!Number.isFinite(freiGB)) return false;
  const ad = airVerzeichnis(dir);
  fs.mkdirSync(ad, { recursive: true });
  atomarErsetzen(path.join(ad, AIR_PLATTE_DATEI), JSON.stringify({ freiGB, lauf: lauf == null ? null : String(lauf), zeit }) + '\n');
  return true;
}
function airPlatteLesen(dir = verzeichnis()) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(airVerzeichnis(dir), AIR_PLATTE_DATEI), 'utf8'));
    return Number.isFinite(d.freiGB) ? d : null;
  } catch (_) { return null; }
}
/** Die Anzeigezeile zur Air-Platte. */
function airPlatteZeile(dir = verzeichnis()) {
  const d = airPlatteLesen(dir);
  return d ? 'Air-Platte: ' + d.freiGB.toFixed(1) + ' GB frei (Stand ' + d.zeit + (d.lauf ? ', Lauf ' + d.lauf : '') + ')'
    : 'Air-Platte: ungemessen (noch kein abgeholter Air-Lauf)';
}
/** Die Warnzeile, wenn der Air-Platz frei ist, während hier Läufe mit wirklich auslagerbarem Anteil einen Platz halten oder warten; sonst null. */
function airLeerlaufWarnung({ dir = verzeichnis(), env = process.env, pushtSelbstFn = pushtSelbst } = {}) {
  const ad = airVerzeichnis(dir);
  if (halter({ dir: ad, n: anzahlAir(env) }).length >= anzahlAir(env)) return null;
  const laufen = halter({ dir, n: anzahl(env) }).filter((h) => wirklichAuslagerbar(h, pushtSelbstFn)).length;
  const warten = wartende({ dir }).filter((t) => wirklichAuslagerbar(t, pushtSelbstFn)).length;
  if (laufen + warten === 0) return null;
  return 'WARNUNG: Air frei, während ' + (laufen + warten) + ' Läufe mit auslagerbarem Anteil auf dem Mac laufen/warten ('
    + laufen + ' laufen, ' + warten + ' warten).';
}

function prozessLebt(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function lesen(pfad) {
  try { return JSON.parse(fs.readFileSync(pfad, 'utf8')); } catch (_) { return null; }
}

function platzPfad(dir, k) { return path.join(dir, 'platz-' + k + '.lock'); }
function ticketVerzeichnis(dir) { return path.join(dir, 'tickets'); }
const VORRANG = Object.freeze({ 'pre-push': 0 });
const EXKLUSIV = 'pre-push';
/* TICKET-VORRANG (06.11.2026, Lücke „Vorrang-Wort für Ticketnamen“): Die Stufe kam nur aus der festen Tabelle VORRANG. Ein Wort
   wie „Marketing vor allen anderen Klein-Tickets“ ließ sich nicht eintragen; die Rollen mussten es von Hand befolgen. Jetzt
   kann eine Datei TICKET_VORRANG_DATEI im Platz-Verzeichnis Präfixe nennen ({ praefixe, bis, grund, gesetztAm }). Ein Ticket,
   dessen Name mit einem Präfix beginnt, bekommt Stufe 0,5: nach dem Push, vor allen anderen. Die Datei gilt für die vollen
   Plätze, den Air- und den Klein-Platz (sie liegt im Hauptverzeichnis, die Unterverzeichnisse lesen sie dort). Nach `bis` gilt
   sie nicht mehr. Geschrieben wird sie nur über ticketVorrangSetzen: ohne Grund mit Uhrzeit und ohne `bis` (höchstens
   TICKET_VORRANG_HOECHSTENS_MS voraus) wird nichts geschrieben. Probe: tests/suite-platz-ticket-vorrang.test.js. */
const TICKET_VORRANG_DATEI = 'ticket-vorrang.json';
const TICKET_VORRANG_STUFE = 0.5;
const TICKET_VORRANG_HOECHSTENS_MS = 12 * 60 * 60 * 1000;
/* KEIN VORRANG AUF ALLGEMEINE NAMEN (08.11.2026, Befund ZUG-VORRANG-AM-NAMEN): ein Präfix, mit dem ein Laufname beginnt, den
   jeder Wagen trägt („vor-pre-commit“ zieht jeden vpc vor, nicht nur den des Zugs), wird nicht gesetzt und gilt nicht. Ein Zug
   bekommt seinen Vorrang am Zweig (ZUG_STUFE), nicht am Namen. Die Liste verschärft nur; Probe: tests/suite-platz-zug-vorrang.test.js. */
const ALLGEMEINE_NAMEN = Object.freeze(['vor-pre-commit', 'pre-commit', 'pre-push', 'landung-vorbereiten', 'npm-test', 'klein', 'air']);
function praefixAllgemein(p) { return ALLGEMEINE_NAMEN.some((n) => n.startsWith(String(p))); }
const UNTER_VERZEICHNISSE = Object.freeze(['klein', 'air']);
function hauptVerzeichnis(dir) { return dir && UNTER_VERZEICHNISSE.includes(path.basename(dir)) ? path.dirname(dir) : dir; }
/** Die Regel: null (keine Datei) oder { praefixe, bis, grund, gesetztAm, gueltig, hinweis? }. */
function ticketVorrangLesen({ dir = verzeichnis(), jetzt = Date.now() } = {}) {
  const hd = hauptVerzeichnis(dir);
  let roh;
  try { roh = fs.readFileSync(path.join(hd, TICKET_VORRANG_DATEI), 'utf8'); } catch (_) { return null; }
  let r;
  try { r = JSON.parse(roh); } catch (_) { return { gueltig: false, hinweis: 'Ticket-Vorrang unlesbar, gilt nicht' }; }
  const bis = Date.parse(r && r.bis);
  const alle = r && Array.isArray(r.praefixe) ? r.praefixe.filter((p) => typeof p === 'string' && p.length) : [];
  const praefixe = alle.filter((p) => !praefixAllgemein(p));
  if (!praefixe.length || !Number.isFinite(bis) || typeof r.grund !== 'string' || !r.grund.trim()) {
    return { ...r, gueltig: false, hinweis: 'Ticket-Vorrang unvollständig, gilt nicht' };
  }
  if (jetzt > bis) return { ...r, praefixe, gueltig: false, hinweis: 'Ticket-Vorrang abgelaufen (' + r.bis + ')' };
  return { ...r, praefixe, gueltig: true };
}
const UHRZEIT = /\b([01]?\d|2[0-3]):[0-5]\d\b/;
/** `bis`: ISO-Zeitpunkt oder HH:MM (die nächste solche Uhrzeit ab jetzt). */
function bisAuswerten(bis, jetzt = Date.now()) {
  const t = String(bis || '').trim();
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(t);
  if (m) {
    const d = new Date(jetzt);
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    if (d.getTime() <= jetzt) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  return Date.parse(t);
}
function ticketVorrangSetzen({ dir = verzeichnis(), praefixe, bis, grund, jetzt = Date.now() } = {}) {
  const liste = (Array.isArray(praefixe) ? praefixe : String(praefixe || '').split(',')).map((p) => String(p).trim()).filter(Boolean);
  if (!liste.length) throw new Error('Ticket-Vorrang braucht mindestens ein Präfix');
  if (liste.some((p) => p.length < 2)) throw new Error('ein Präfix braucht mindestens zwei Zeichen');
  const allgemein = liste.filter(praefixAllgemein);
  if (allgemein.length) {
    throw new Error('kein Ticket-Vorrang auf ' + allgemein.join(', ') + ': den Namen trägt jeder Wagen. Ein Zug hat Vorrang am Zweig (zug-…), ohne Setzen');
  }
  const g = typeof grund === 'string' ? grund.trim() : '';
  if (g.length < 10 || !UHRZEIT.test(g)) throw new Error('Ticket-Vorrang braucht einen Grund mit der Uhrzeit des Worts');
  const b = bisAuswerten(bis, jetzt);
  if (!Number.isFinite(b) || b <= jetzt) throw new Error('Ticket-Vorrang braucht --bis in der Zukunft (HH:MM oder ISO)');
  if (b - jetzt > TICKET_VORRANG_HOECHSTENS_MS) throw new Error('Ticket-Vorrang gilt höchstens 12 Stunden');
  const hd = hauptVerzeichnis(dir);
  fs.mkdirSync(hd, { recursive: true });
  const eintrag = { praefixe: liste, bis: new Date(b).toISOString(), grund: g, gesetztAm: new Date(jetzt).toISOString() };
  atomarErsetzen(path.join(hd, TICKET_VORRANG_DATEI), JSON.stringify(eintrag) + '\n');
  return eintrag;
}
function ticketVorrangAufheben({ dir = verzeichnis() } = {}) {
  try { fs.unlinkSync(path.join(hauptVerzeichnis(dir), TICKET_VORRANG_DATEI)); return true; } catch (_) { return false; }
}
function vorrang(name, regel = null, zweig = null) {
  if (Object.prototype.hasOwnProperty.call(VORRANG, name)) return VORRANG[name];
  if (regel && regel.gueltig && regel.praefixe.some((p) => String(name || '').startsWith(p))) return TICKET_VORRANG_STUFE;
  if (istZugZweig(zweig)) return ZUG_STUFE;
  return 1;
}
/* ZUG-VORRANG AM ZWEIG (08.11.2026, Befund ZUG-VORRANG-AM-NAMEN). Der Ticket-Vorrang kannte nur Namen; die Werkzeuge eines Zugs
   ziehen aber allgemeine Namen (vor-pre-commit, landung-vorbereiten). Ein Vorrang auf sie zog jeden Wagen mit, und sein `bis`
   lief zweimal mitten im Zuglauf ab. Jetzt trägt jedes Ticket den Zweig seines Baums (Feld `zweig`, beim Ziehen gelesen); ein
   Ticket aus einem Zweig zug-… steht auf ZUG_STUFE: nach dem Push (0), der Marke in Klein (0,25) und einem gesetzten
   Ticket-Vorrang wie release- (0,5), vor allen übrigen (1). Es gibt kein `bis` und keine Datei: die Stufe gilt, solange das
   Ticket lebt (wartende() räumt Tickets toter Prozesse). Der Laufname bleibt unverändert — ein Zug-Präfix im Namen (1ff6b5578)
   machte Proben nur im Zugbaum rot. Den Zweig liest zweigLesen; Proben ersetzen ihn (zweigLeserSetzen).
   Probe: tests/suite-platz-zug-vorrang.test.js. */
const ZUG_STUFE = 0.75;
function istZugZweig(zweig) { return typeof zweig === 'string' && zweig.startsWith('zug-'); }
function zweigLesenGit(cwd) {
  if (!cwd) return null;
  const env = require('./ohne-git-umgebung.js').ohneGitUmgebung(process.env);
  try {
    return require('node:child_process').execFileSync('git', ['-C', cwd, 'symbolic-ref', '--short', '-q', 'HEAD'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000, env }).trim() || null;
  } catch (_) { return null; }
}
let zweigLeser = zweigLesenGit;
function zweigLesen(cwd) { try { return zweigLeser(cwd); } catch (_) { return null; } }
/** Für Proben: den Zweig-Leser ersetzen; ohne Argument wieder git. Gibt den vorigen zurück. */
function zweigLeserSetzen(fn) { const alt = zweigLeser; zweigLeser = typeof fn === 'function' ? fn : zweigLesenGit; return alt; }
/* Die Art eines Laufs: 'e2e' für alles, was Browser fährt — der Push (E2E-Strecke), landung-vorbereiten und jeder Lauf,
   dessen Name das sagt (e2e, playwright, browser, vorschau, journey). Ein Browserlauf über die Kommandozeile trägt
   eines dieser Wörter im Namen. Alles andere: 'node'. */
const ART_E2E_NAMEN = Object.freeze(['pre-push', 'landung-vorbereiten']);
const ART_E2E_MUSTER = /e2e|playwright|browser|vorschau|journey/i;
function artVon(name) { return ART_E2E_NAMEN.includes(name) || ART_E2E_MUSTER.test(String(name || '')) ? 'e2e' : 'node'; }

/* VORRANG-MARKE IN DER KLEIN-SCHLANGE (07.11.2026, Befund MITTEL): die Vorrang-Marke (`--reihe`) wirkte
   nur auf die vollen Plätze. In der Klein-Schlange stand ein Lauf aus dem markierten Baum hinter allen älteren Klein-Tickets —
   der Zug (vor-pre-commit, Ticket fest „vor-pre-commit“) wartete hinter Wagenläufen. Jetzt steht in der Klein-Schlange ein
   Ticket, dessen Arbeitsverzeichnis im Baum einer GÜLTIGEN Marke liegt, auf Stufe REIHE_KLEIN_STUFE: nach pre-push (0), vor dem
   Ticket-Vorrang (0.5) und allen übrigen (1). Gemessen wird am Baum (cwd), nicht am Namen. Ein laufender Klein-Lauf wird nicht
   verdrängt. markeLaufBefund liest die Schlange ohne diese Stufe (`mitReihe: false`), sonst fragte die Marke sich selbst.
   Probe: tests/suite-platz-reihe-klein.test.js. */
const REIHE_KLEIN_STUFE = 0.25;
function reiheBaumKlein(dir) {
  if (path.basename(dir) !== 'klein') return null;
  const r = reiheLesen({ dir: hauptVerzeichnis(dir) });
  return r && r.gueltig ? echterPfad(r.baum) : null;
}
/** Die lebenden Tickets, älteste zuerst; Tickets toter Prozesse werden geräumt. */
function wartende({ dir = verzeichnis(), mitReihe = true } = {}) {
  const tv = ticketVerzeichnis(dir);
  let namen = [];
  try { namen = fs.readdirSync(tv).filter((d) => d.endsWith('.ticket')).sort(); } catch (_) { return []; }
  const liste = [];
  const regel = ticketVorrangLesen({ dir });
  const reiheBaum = mitReihe ? reiheBaumKlein(dir) : null;
  const stufeVon = (e) => Math.min(vorrang(e.name, regel, e.zweig), reiheBaum && imBaum(reiheBaum, e.cwd) ? REIHE_KLEIN_STUFE : Infinity);
  for (const d of namen) {
    const pfad = path.join(tv, d);
    const e = lesen(pfad);
    if (e && prozessLebt(e.pid)) liste.push({ ...e, pfad, stufe: stufeVon(e) });
    else { try { fs.unlinkSync(pfad); } catch (_) { /* schon weg */ } }
  }
  // Stufe zuerst (Push vor allem anderen), innerhalb der Stufe die Ankunft (Dateiname, sortiert).
  return liste.sort((a, b) => a.stufe - b.stufe);
}

// Ticket und Platz entstehen atomar (tools/lib/atomar-anlegen.js, Befund HOLER-PROBE-LASTWACKLER).
const { atomarAnlegen, atomarErsetzen } = require('./atomar-anlegen.js');
/* UNLESBAR IST NICHT TOT (28.10.2026, Befund KLEIN-PLATZ-EINTRAG-NICHT-ATOMAR): eine Platzdatei, die sich nicht lesen lässt, kann
   gerade geschrieben werden. Verwaist ist sie erst, wenn sie länger als diese Frist unlesbar dasteht (nach mtime). */
const UNLESBAR_FRIST_MS = 10 * 1000;
function unlesbarJung(pfad, jetzt = Date.now()) {
  // Frist 0 schaltet ab; eine mtime knapp nach `jetzt` (Zeitauflösung) zählt sonst als jung. Ist die Datei inzwischen fort
  // (ENOENT, ein Nachbar hat geräumt) oder schlägt stat anders fehl, ist sie nicht jung: dann entscheidet der Aufrufer wie bisher.
  try { return UNLESBAR_FRIST_MS > 0 && jetzt - fs.statSync(pfad).mtimeMs < UNLESBAR_FRIST_MS; } catch (_) { return false; }
}
let ticketZaehler = 0;
/** Zieht ein Ticket: der Name ordnet nach Zeit (feste Breite), dann PID und Zähler. */
function ticketZiehen({ name, pid = process.pid, dir = verzeichnis(), cwd = process.cwd(), extra = {} } = {}) {
  const tv = ticketVerzeichnis(dir);
  const zweig = zweigLesen(cwd);
  fs.mkdirSync(tv, { recursive: true });
  for (;;) {
    const pfad = path.join(tv, String(Date.now()).padStart(15, '0') + '-' + String(pid).padStart(10, '0')
      + '-' + String(ticketZaehler++).padStart(4, '0') + '.ticket');
    // host (02.10.2026): ohne ihn erkannte eigeneLaeufe kein Ticket als eigenes — --beenden --cwd sah Wartende nie.
    if (atomarAnlegen(pfad, JSON.stringify({ ...extra, pid, name, cwd, zweig, host: os.hostname(), gezogenAm: new Date().toISOString() }))) return pfad;
  }
}

/* PUSH IN DER PAUSE (16.10.2026, Befund PUSH-FREIGABE-ZWEITER-PREPUSH): gibt ein pre-push seinen Platz frei, während der
   eigene Prüfrechner für ihn rechnet (nach dem grünen lokalen Rest), sah die Exklusiv-Regel ihn nicht mehr — sie las nur
   gehaltene Plätze —, und ein zweiter pre-push konnte den freien Platz nehmen: zwei Pushes zugleich. Jetzt hinterlässt die
   Freigabe ein Pause-Ticket (name pre-push, pause: true). Es zählt für die Exklusiv-Regel wie ein gehaltener Push, aber NICHT
   in der Schlange: andere Läufe nutzen den freien Platz. Es endet, wenn der Push neu holt, seinen Platz freigibt (Hook-Ende)
   oder sein Prozess nicht mehr lebt (wartende() räumt Tickets toter Prozesse). */
function pushPauseSetzen({ pid = process.pid, dir = verzeichnis(), cwd = process.cwd() } = {}) {
  return ticketZiehen({ name: EXKLUSIV, pid, dir, cwd, extra: { pause: true } });
}
function pushPauseEnden({ pid = process.pid, dir = verzeichnis() } = {}) {
  let weg = 0;
  for (const t of wartende({ dir })) if (t.pause && t.pid === pid) { ticketAbgeben(t.pfad); weg += 1; }
  return weg;
}
/** Hält ein ANDERER Push einen Platz oder steht er in der Pause? */
function fremderPush({ dir, n, pid }) {
  return halter({ dir, n }).some((h) => h.name === EXKLUSIV && h.pid !== pid)
    || wartende({ dir }).some((t) => t.pause && t.name === EXKLUSIV && t.pid !== pid);
}

/* LANDING WHILE THE AIR COMPUTES (25.12.2026). A landing preparation gives its slot back during its Air step; whoever asked the slots then
   saw no landing. It now leaves a file per process in the folder below until it holds a slot again or ends. The file blocks no slot and
   stands in no queue. An unreadable file of a living process counts as a landing; files of dead processes are removed. */
const LANDUNG_AIR_ORDNER = 'landung-am-air';
function landungAmAirSetzen({ pid = process.pid, dir = verzeichnis(), cwd = process.cwd(), zweck = null } = {}) {
  const ordner = path.join(dir, LANDUNG_AIR_ORDNER);
  fs.mkdirSync(ordner, { recursive: true });
  const datei = path.join(ordner, pid + '.json');
  try { fs.unlinkSync(datei); } catch (_) { /* no earlier file of this pid */ }
  atomarAnlegen(datei, JSON.stringify({ pid, name: KOPF_NAME, cwd, host: os.hostname(), seit: new Date().toISOString(), ...(zweck ? { zweck } : {}) }));
}
function landungAmAirEnden({ pid = process.pid, dir = verzeichnis() } = {}) {
  try { fs.unlinkSync(path.join(dir, LANDUNG_AIR_ORDNER, pid + '.json')); return true; } catch (_) { return false; }
}
function landungenAmAir({ dir = verzeichnis() } = {}) {
  const ordner = path.join(dir, LANDUNG_AIR_ORDNER);
  let dateien;
  try { dateien = fs.readdirSync(ordner); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const aus = [];
  for (const d of dateien) {
    const m = /^(\d+)\.json$/.exec(d);
    if (!m) continue;
    const pid = Number(m[1]);
    if (!prozessLebt(pid)) { try { fs.unlinkSync(path.join(ordner, d)); } catch (_) { /* a neighbour removed it */ } continue; }
    aus.push({ ...(lesen(path.join(ordner, d)) || {}), name: KOPF_NAME, pid });
  }
  return aus;
}

function ticketAbgeben(pfad) { if (pfad) { try { fs.unlinkSync(pfad); } catch (_) { /* schon weg */ } } }

/** Die lebenden Halter aller Plätze (für Meldungen und --anzeigen). */
function halter({ dir = verzeichnis(), n = anzahl() } = {}) {
  const liste = [];
  for (let k = 1; k <= n; k++) {
    const e = lesen(platzPfad(dir, k));
    if (e && prozessLebt(e.pid)) liste.push({ platz: k, ...e });
  }
  return liste;
}

const REIHE_DATEI = 'reihe';
const REIHE_GUELTIG_MS = 90 * 60 * 1000;
/* MARKE ÜBER 90 MINUTEN (08.11.2026, Befund ZUG-VORRANG-AM-NAMEN): die Marke verfiel nach 90 Minuten, auch wenn ihr Lauf
   (landung-vorbereiten, reiheLaufMerken) noch rechnete — ein Zuglauf dauert länger. Jetzt gilt sie über 90 Minuten hinaus,
   solange ihr Lauf lebt (PID mit derselben Startzeit) UND sein Herzschlag frisch ist (reiheHerzschlag, höchstens
   HERZSCHLAG_FRISCH_MS alt). Eine harte Obergrenze gegen Leichen: nach REIHE_HOECHSTENS_MS gilt sie nie, und der Grund sagt es
   laut (OBERGRENZE). Probe: tests/suite-platz-zug-vorrang.test.js. */
const REIHE_HOECHSTENS_MS = 6 * 60 * 60 * 1000;
const HERZSCHLAG_FRISCH_MS = 5 * 60 * 1000;
const HERZSCHLAG_TAKT_MS = 60 * 1000;
function laufFrisch(lauf, { jetzt = Date.now(), startVon = prozessStart } = {}) {
  if (!markenLaufLebt(lauf, { startVon })) return false;
  const h = Date.parse(lauf.herzschlag);
  return Number.isFinite(h) && jetzt - h <= HERZSCHLAG_FRISCH_MS;
}
/* VERWAISTE MARKE (16.10.2026, Befund VORRANG-MARKE-VERWAIST): eine Marke, deren Lauf nicht mehr lebt (Sitzung beendet,
   Kontowechsel, Lauf abgebrochen), hielt die Schlange bis zum Ablauf der 90 Minuten auf — heute zweimal. Jetzt gilt sie nach
   einer Schonfrist nur, solange im markierten Baum ein lebender Eintrag steht: ein Halter oder ein Ticket, auf den Suite-Plätzen
   oder dem Air-Platz (dieselben Einträge wie in eigeneLaeufe, verglichen mit imBaum). Die Schonfrist deckt die übliche Folge
   „Marke setzen, dann den Lauf starten“. Zwischen zwei Läufen desselben Baums (Ende des pre-commit, Start des Pushs) gilt sie
   nach der Schonfrist kurz nicht; ein fremder Lauf kann dann einen Platz nehmen. Verloren ist sie nicht: sobald der Push ein
   Ticket zieht, gilt sie wieder. Probe: tests/suite-platz-reihe.test.js, [Reihe·verwaist]. */
const REIHE_SCHONFRIST_MS = 10 * 60 * 1000;
/* MARKE VERWAIST BEI LEBENDEM LAUF (06.11.2026, Befund SUITE-PLATZ-MARKE-VERWAIST-BEI-LAUF): gemessen meldete die Anzeige
   „Marke verwaist“, während der Landungslauf im Baum lebte; die Marke hielt darum keine Klein-Tickets an. Drei Wege im Code:
   (1) Gelesen wurden nur die Plätze 1..Platzzahl. Sinkt die zentrale Platzzahl, während ein Lauf auf einem höheren Platz
       sitzt, sah die Marke ihn nicht. Jetzt zählt jede vorhandene Platzdatei (platzNummern).
   (2) Der Rechnername wechselt unter macOS mit dem Netz („Name.local“ gegen „Name“). Ein Eintrag mit dem anderen Namen galt
       als fremd. Jetzt werden die Namen ohne Domainteil und ohne Großschreibung verglichen (hostGleich).
   (3) Ein Lauf hat Phasen ohne Eintrag (der volle Platz ist freigegeben, solange das Air rechnet, oder zwischen Bilanz und
       Ende). Jetzt kann der Lauf sich in der Marke eintragen (reiheLaufMerken: PID und Startzeit des Prozesses); die Marke
       gilt, solange dieser Prozess mit derselben Startzeit lebt, gleich ob er einen Platz hat.
   reiheLesen nennt bei „verwaist“ den Grund je Weg (markeLaufBefund). Probe: tests/suite-platz-reihe.test.js,
   [Reihe·verwaist·Lauf ohne Platz], [Reihe·verwaist·Platz über Zahl], [Reihe·verwaist·Host]. */
function hostKurz(h) { return String(h || '').toLowerCase().split('.')[0]; }
function hostGleich(a, b) { return !a || !b || hostKurz(a) === hostKurz(b); }
/** Die Nummern aller vorhandenen Platzdateien eines Verzeichnisses. */
function platzNummern(dir) {
  try {
    return fs.readdirSync(dir).map((d) => /^platz-(\d+)\.lock$/.exec(d)).filter(Boolean).map((m) => Number(m[1]));
  } catch (_) { return []; }
}
/** Die lebenden Halter aller vorhandenen Platzdateien, auch über der Platzzahl. */
function halterAlle({ dir, n = 0 } = {}) { return halter({ dir, n: Math.max(n, ...platzNummern(dir)) }); }
/** Startzeit eines Prozesses (Text aus ps), null wenn er nicht lebt oder ps nichts liefert. */
function prozessStart(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    const t = require('node:child_process').execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim();
    return t || null;
  } catch (_) { return null; }
}
function markenLaufLebt(lauf, { startVon = prozessStart } = {}) {
  if (!lauf || !Number.isInteger(lauf.pid) || !prozessLebt(lauf.pid)) return false;
  const s = startVon(lauf.pid);
  return Boolean(s) && s === lauf.start;
}
function markeHatLauf(baum, opts = {}) { return markeLaufBefund(baum, opts).hatLauf; }
/** { hatLauf, grund }: grund nennt bei fehlendem Lauf, was gefunden wurde (Weg zum Nachsehen beim nächsten Fall). */
function markeLaufBefund(baum, { dir = verzeichnis(), host = os.hostname(), lauf = null, startVon = prozessStart } = {}) {
  if (markenLaufLebt(lauf, { startVon })) return { hatLauf: true, grund: 'Lauf der Marke lebt (PID ' + lauf.pid + ')' };
  const imB = (e) => e && prozessLebt(e.pid) && imBaum(baum, e.cwd);
  const lebt = (e) => imB(e) && hostGleich(e.host, host);
  const ad = airVerzeichnis(dir);
  const air = fs.existsSync(ad) ? [...halterAlle({ dir: ad, n: anzahlAir() }), ...wartende({ dir: ad })] : [];
  /* KLEIN HÄLT DIE MARKE (25.10.2026, Befund VORRANG-MARKE-OHNE-KLEIN): ein Zug, der im Klein-Platz vorprüft (vor-pre-commit),
     hielt die Marke nicht — sie verwaiste nach der Schonfrist, während der Lauf lebte. Klein-Halter und -Tickets zählen jetzt mit.
     Probe: tests/suite-platz-reihe.test.js, [Reihe·verwaist·Klein]. */
  const kd = kleinVerzeichnis(dir);
  const klein = fs.existsSync(kd) ? [...halterAlle({ dir: kd, n: kleinPlaetzeHoechstens(process.env, dir) }), ...wartende({ dir: kd, mitReihe: false })] : [];
  const alle = [...halterAlle({ dir, n: anzahl(process.env, dir) }), ...wartende({ dir }), ...air, ...klein];
  if (alle.some(lebt)) return { hatLauf: true, grund: 'Eintrag im Baum' };
  const fremdHost = alle.find(imB);
  if (fremdHost) return { hatLauf: false, grund: 'Eintrag im Baum mit Host ' + fremdHost.host + ' (hier ' + host + ')' };
  const pid = lauf && lauf.pid ? 'Lauf der Marke PID ' + lauf.pid + (prozessLebt(lauf.pid) ? ' mit anderer Startzeit' : ' tot') : 'kein Lauf in der Marke';
  return { hatLauf: false, grund: 'kein Eintrag im Baum, ' + pid };
}
/* WARTEZEIT AUF DEN PLATZ (16.10.2026). Vorgabe für jeden Lauf, der einen Platz holt und dabei wartet (Hooks, Landung, die Wache von
   npm test, das CLI): 7200 s. Bis hierher 600 s — sind beide Plätze mit langen Läufen belegt, brach ein Push oder Commit nach zehn
   Minuten ab und verlor seinen Platz in der Reihe, auch mit Vorrang-Marke (zweimal in einer Nacht gemessen). Überschreibbar mit
   VD_SUITE_PLATZ_WARTEN_S. Probe: tests/suite-platz-wartezeit.test.js, auch dass kein Aufrufer eine eigene Zahl setzt. */
const WARTEN_S_VORGABE = 7200;
function wartenS(env = process.env) { const n = Number(env.VD_SUITE_PLATZ_WARTEN_S); return Number.isFinite(n) && n > 0 ? n : WARTEN_S_VORGABE; }

/** Die Vorrang-Marke: null (keine) oder { baum, gesetztAm, gueltig, grund }. */
function reiheLesen({ dir = verzeichnis(), jetzt = Date.now(), startVon = prozessStart } = {}) {
  let roh;
  try { roh = fs.readFileSync(path.join(dir, REIHE_DATEI), 'utf8'); } catch (_) { return null; }
  let m;
  try { m = JSON.parse(roh); } catch (_) { return { baum: null, gueltig: false, grund: 'Marke unlesbar, altes Verhalten' }; }
  const t = Date.parse(m && m.gesetztAm);
  if (!m || typeof m.baum !== 'string' || !Number.isFinite(t)) return { baum: null, gueltig: false, grund: 'Marke unvollständig, altes Verhalten' };
  if (jetzt - t > REIHE_HOECHSTENS_MS) {
    return { ...m, gueltig: false, obergrenze: true, grund: 'OBERGRENZE: Marke älter als 6 Std (gesetzt ' + m.gesetztAm + ') — gilt nicht mehr; lebt der Lauf noch, die Marke neu setzen' };
  }
  if (jetzt - t > REIHE_GUELTIG_MS && !laufFrisch(m.lauf, { jetzt, startVon })) {
    const warum = !m.lauf ? 'kein Lauf eingetragen' : !markenLaufLebt(m.lauf, { startVon }) ? 'Lauf PID ' + m.lauf.pid + ' lebt nicht' : 'Herzschlag nicht frisch (' + (m.lauf.herzschlag || 'keiner') + ')';
    return { ...m, gueltig: false, grund: 'Marke abgelaufen, altes Verhalten', warum: 'über 90 Min, ' + warum };
  }
  if (!fs.existsSync(m.baum)) return { ...m, gueltig: false, grund: 'Marke abgelaufen (Baum fehlt), altes Verhalten' };
  if (jetzt - t > REIHE_SCHONFRIST_MS) {
    const b = markeLaufBefund(echterPfad(m.baum), { dir, lauf: m.lauf, startVon });
    if (!b.hatLauf) return { ...m, gueltig: false, verwaist: true, grund: 'Marke verwaist (nach der Schonfrist kein lebender Lauf im Baum ' + m.baum + ': ' + b.grund + '), altes Verhalten' };
  }
  return { ...m, gueltig: true };
}
/* EIGENTÜMER DER VORRANG-MARKE (16.10.2026, Befund VORRANG-MARKE-FREMD-GELOESCHT): Die Marke ist eine einzige Datei.
   Vorher löschte reiheLoeschen sie ohne zu prüfen, wem sie gehört, und reiheSetzen überschrieb eine gültige fremde still —
   jede Sitzung räumt nach ihrem Push die Marke, und so verschwand zweimal eine Marke, die für einen anderen Baum gesetzt war.
   Jetzt sagt reiheSetzen, wessen gültige Marke es überschreibt (`ueberschrieben`), und reiheLoeschen löscht nur eine Marke,
   deren Baum die cwd des Aufrufers enthält (derselbe Vergleich wie bei der Vergabe, imBaum mit realpath), eine ungültige
   (sie wirkt ohnehin nicht) oder mit `fremd: true` bewusst eine fremde. */
function reiheSetzen({ dir = verzeichnis(), baum, jetzt = Date.now() } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const alt = reiheLesen({ dir, jetzt });
  const eintrag = { baum: echterPfad(baum), gesetztAm: new Date(jetzt).toISOString() };
  atomarErsetzen(path.join(dir, REIHE_DATEI), JSON.stringify(eintrag) + '\n');
  if (alt && alt.gueltig && alt.baum !== eintrag.baum) return { ...eintrag, ueberschrieben: { baum: alt.baum, gesetztAm: alt.gesetztAm } };
  return eintrag;
}
/**
 * Entfernt die Vorrang-Marke, wenn sie dem Aufrufer gehört. Ergebnis { geloescht, ergebnis, marke }:
 *   ergebnis 'keine'    — keine Marke gesetzt
 *   ergebnis 'eigen'    — die Marke nennt den Baum der cwd: gelöscht
 *   ergebnis 'ungueltig'— abgelaufen, unlesbar oder Baum fehlt: gelöscht (wirkt ohnehin nicht)
 *   ergebnis 'fremd'    — gültige Marke eines anderen Baums: NICHT gelöscht
 *   ergebnis 'fremd-geloescht' — gültige fremde Marke, mit `fremd: true` bewusst gelöscht
 */
function reiheLoeschen({ dir = verzeichnis(), cwd = process.cwd(), fremd = false, jetzt = Date.now() } = {}) {
  const marke = reiheLesen({ dir, jetzt });
  if (!marke) return { geloescht: false, ergebnis: 'keine', marke: null };
  const ergebnis = !marke.gueltig ? 'ungueltig' : imBaum(marke.baum, cwd) ? 'eigen' : fremd ? 'fremd-geloescht' : 'fremd';
  if (ergebnis === 'fremd') return { geloescht: false, ergebnis, marke };
  try { fs.unlinkSync(path.join(dir, REIHE_DATEI)); } catch (_) { return { geloescht: false, ergebnis: 'keine', marke: null }; }
  return { geloescht: true, ergebnis, marke };
}
/* Ein lebender Halter des markierten Baums auf dem Air-Platz (PLATZ FÜR DEN ZUGKOPF, 03.11.2026). */
function airLebtImBaum(baum, { dir = verzeichnis(), host = os.hostname() } = {}) {
  const ad = airVerzeichnis(dir);
  if (!fs.existsSync(ad)) return false;
  return halter({ dir: ad, n: anzahlAir() }).some((e) => e && (!e.host || e.host === host) && prozessLebt(e.pid) && imBaum(baum, e.cwd));
}
/* Hat der markierte Baum einen vollen Platz genommen, trägt die Marke `gegriffenAm` (PLATZ FÜR DEN ZUGKOPF, 03.11.2026).
   Nur wenn die Datei noch dieselbe Marke ist (Baum und gesetztAm gleich); eine neu gesetzte Marke beginnt ohne. */
function reiheGegriffenMerken({ dir, reihe, jetzt = Date.now() }) {
  if (!reihe || reihe.gegriffenAm) return;
  let m;
  try { m = JSON.parse(fs.readFileSync(path.join(dir, REIHE_DATEI), 'utf8')); } catch (_) { return; }
  if (!m || echterPfad(m.baum || '') !== reihe.baum || m.gesetztAm !== reihe.gesetztAm || m.gegriffenAm) return;
  atomarErsetzen(path.join(dir, REIHE_DATEI), JSON.stringify({ ...m, gegriffenAm: new Date(jetzt).toISOString() }) + '\n');
}
/* Der Lauf trägt sich in die Marke ein (Weg 3 oben): nur wenn eine Marke steht, sie gilt und cwd in ihrem Baum liegt.
   Ergebnis: true, wenn eingetragen. */
function reiheLaufMerken({ dir = verzeichnis(), pid = process.pid, cwd = process.cwd(), jetzt = Date.now(), startVon = prozessStart } = {}) {
  const reihe = reiheLesen({ dir, jetzt });
  if (!reihe || !reihe.gueltig || !imBaum(reihe.baum, cwd)) return false;
  const start = startVon(pid);
  if (!start) return false;
  let m;
  try { m = JSON.parse(fs.readFileSync(path.join(dir, REIHE_DATEI), 'utf8')); } catch (_) { return false; }
  if (!m || echterPfad(m.baum || '') !== reihe.baum || m.gesetztAm !== reihe.gesetztAm) return false;
  atomarErsetzen(path.join(dir, REIHE_DATEI), JSON.stringify({ ...m, lauf: { pid, start, herzschlag: new Date(jetzt).toISOString() } }) + '\n');
  return true;
}
/* Der Herzschlag des eingetragenen Laufs: nur wenn die Marke noch dieselbe ist und den Lauf mit dieser PID nennt. Gerufen im
   Takt HERZSCHLAG_TAKT_MS von dem Lauf, der sich mit reiheLaufMerken eingetragen hat. Ergebnis: true, wenn geschrieben. */
function reiheHerzschlag({ dir = verzeichnis(), pid = process.pid, jetzt = Date.now() } = {}) {
  let m;
  try { m = JSON.parse(fs.readFileSync(path.join(dir, REIHE_DATEI), 'utf8')); } catch (_) { return false; }
  if (!m || !m.lauf || m.lauf.pid !== pid) return false;
  atomarErsetzen(path.join(dir, REIHE_DATEI), JSON.stringify({ ...m, lauf: { ...m.lauf, herzschlag: new Date(jetzt).toISOString() } }) + '\n');
  return true;
}
/** Liegt ein Arbeitsverzeichnis im markierten Baum? */
function imBaum(baum, cwd) {
  if (!baum || !cwd) return false;
  const c = echterPfad(cwd);
  return c === baum || c.startsWith(baum + path.sep);
}

/**
 * Versucht einmal, einen Platz zu holen. Ergebnis:
 *   { geholt: true, geerbt: true }                   — ein Elternprozess hält schon einen Platz
 *   { geholt: true, platz, pfad, geraeumt? }         — Platz geholt
 *   { geholt: false, halter, wartende }              — alle Plätze lebend belegt, oder die freien
 *                                                      stehen älteren Tickets zu
 * `ticket`: der Pfad des eigenen Tickets (aus ticketZiehen), sonst steht der Aufrufer hinter allen.
 */
function platzHolen(opts = {}) {
  // Der geerbte Platz zuerst, BEVOR ein Verzeichnis aufgelöst wird: ein Kind mit geerbtem Platz braucht keines (s. verzeichnis).
  const env = opts.env || process.env;
  if (env[UMGEBUNG_GEHALTEN]) return geerbterPlatz({ env, art: 'voll' });
  const { pid = process.pid, dir = verzeichnis(), n = anzahl() } = opts;
  const erbe = geerbterPlatz({ env, pid, dir, n, art: 'voll' });
  if (erbe) return erbe;
  fs.mkdirSync(dir, { recursive: true });
  // HÄNGENDE PLÄTZE: wer alle belegt findet, misst die Halter und räumt hängende; die Meldung nennt sie unter `geraeumt`.
  const haengend = halter({ dir, n }).length >= n ? haengendRaeumen({ dir, n, env }) : [];
  const r = platzVergeben({ ...opts, env, pid, dir, n });
  return haengend.length ? { ...r, geraeumt: [...haengend, ...(r.geraeumt || [])] } : r;
}
function platzVergeben(opts) {
  const { name, pid, dir, n, cwd = process.cwd(), ticket = null, zweck = null } = opts;
  // Ein Air-Platz derselben Sitzung sperrt hier nichts mehr (AIR-PLATZ ALS DRITTER PLATZ, 16.10.2026).
  const reihe = reiheLesen({ dir });
  if (reihe && reihe.gueltig) {
    const jetztHalter = halter({ dir, n });
    if (imBaum(reihe.baum, cwd)) {
      if (name === EXKLUSIV && fremderPush({ dir, n, pid })) return { geholt: false, halter: jetztHalter, wartende: wartende({ dir }), exklusiv: true, reihe };
      const r = platzNehmen({ name, pid, dir, n, cwd, schlange: [], reihe, zweck });   // vor allen Tickets
      if (r.geholt) reiheGegriffenMerken({ dir, reihe });
      return r;
    }
    const andere = jetztHalter.filter((h) => !imBaum(reihe.baum, h.cwd));
    const markierterHaelt = jetztHalter.length > andere.length;
    const frei = n - jetztHalter.length;
    /* NUR AIR (20.10.2026, Befund VORRANG-MARKE-OHNE-LAUF-HAELT-REIHE): lebt der markierte Baum nur auf dem Air-Platz (air-schicken),
       bleibt die Marke gültig, hält aber nach der Schonfrist keinen Suite-Platz frei — niemand aus dem Baum braucht ihn gerade.
       Sie hält ihn wieder, sobald im Baum ein Suite-Lauf wartet (sein Ticket) oder in der Schonfrist. Gemessen: 14 Minuten ein
       leerer Platz bei acht Wartenden. Probe: tests/suite-platz-reihe.test.js, [Reihe·nur Air]. */
    const suiteWartet = wartende({ dir }).some((t) => imBaum(reihe.baum, t.cwd));
    const inSchonfrist = Date.now() - Date.parse(reihe.gesetztAm || 0) <= REIHE_SCHONFRIST_MS;
    /* PLATZ FÜR DEN ZUGKOPF (03.11.2026). Nach der Schonfrist hielt die Marke keinen Platz mehr frei, solange der markierte
       Baum nur vorprüfte (vor-pre-commit im Klein-Platz) und noch kein Ticket gezogen hatte: andere volle Läufe nahmen beide
       Plätze, und der Zugkopf-lv wartete hinter ihnen. Darum hielt ein Halt mit Uhrzeit die Plätze frei. Jetzt bleibt ein
       Platz frei, bis der markierte Baum seit dem Setzen der Marke einmal einen vollen Platz genommen hat (`gegriffenAm` in
       der Marke) oder auf dem Air-Platz läuft (dann ist sein Lauf gestartet, NUR AIR oben gilt). Die Marke fällt wie bisher
       (90 Minuten, verwaist, gelöscht). Probe: tests/suite-platz-reihe.test.js, [Reihe·Zugkopf]. */
    const gestartet = Boolean(reihe.gegriffenAm) || airLebtImBaum(reihe.baum, { dir });
    const freihalten = !markierterHaelt && (!gestartet || suiteWartet || inSchonfrist);
    const platzDa = markierterHaelt ? andere.length === 0 && frei >= 1 : freihalten ? andere.length === 0 && frei >= 2 : frei >= 1;
    // Ein Browserlauf nicht neben einem Browserlauf; wer so blockiert ist, hält den Zusatzplatz niemandem zu.
    const e2eHaelt = jetztHalter.some((h) => artVon(h.name) === 'e2e' && h.pid !== pid);
    const kannNehmen = (laufName) => !(artVon(laufName) === 'e2e' && e2eHaelt);
    const schlange = wartende({ dir }).filter((t) => !t.pause && !imBaum(reihe.baum, t.cwd) && t.name !== EXKLUSIV && kannNehmen(t.name));
    const eigenerRang = ticket ? schlange.findIndex((t) => t.pfad === ticket) : -1;
    const vorn = eigenerRang === 0 || (eigenerRang < 0 && schlange.length === 0);
    const darf = name !== EXKLUSIV && platzDa && kannNehmen(name) && vorn;
    if (!darf) return { geholt: false, halter: jetztHalter, wartende: wartende({ dir }), reihe };
    return platzNehmen({ name, pid, dir, n, cwd, schlange: [], reihe, zweck });
  }
  const reiheHinweis = reihe && !reihe.gueltig ? reihe.grund : null;
  const pushHaelt = fremderPush({ dir, n, pid });
  if (name === EXKLUSIV && pushHaelt) return { geholt: false, halter: halter({ dir, n }), wartende: wartende({ dir }), exklusiv: true };
  // Ein Push, der hinter einem laufenden Push wartet, kann einen freien Platz nicht nehmen — er hält ihn niemandem zu.
  // Ein Pause-Ticket hält niemandem einen Platz zu (PUSH-FREIGABE-ZWEITER-PREPUSH).
  // „Hinter einem laufenden Push" heißt: hinter einem ANDEREN als dem eigenen — das eigene Pause-Ticket eines Push, der nach
  // grünem Air neu greift, sperrt sein echtes Ticket nicht aus der Schlange (PUSH-NEUGRIFF-OHNE-TICKET-BEI-LAST, 22.10.2026).
  const schlange = wartende({ dir }).filter((t) => !t.pause && (t.name !== EXKLUSIV || t.pfad === ticket || !fremderPush({ dir, n, pid: t.pid })));
  const eigenerRang = ticket ? schlange.findIndex((t) => t.pfad === ticket) : -1;
  // Ohne Ticket: hinter allen derselben oder einer höheren Stufe — ein Push also vor wartenden Vorbereitungen.
  const rang = eigenerRang >= 0 ? eigenerRang : schlange.filter((t) => t.stufe <= vorrang(name, ticketVorrangLesen({ dir }), zweigLesen(cwd))).length;
  if (rang > 0 && n - halter({ dir, n }).length <= rang) {
    return { geholt: false, halter: halter({ dir, n }), wartende: schlange, ...(reiheHinweis ? { reiheHinweis } : {}) };
  }
  return platzNehmen({ name, pid, dir, n, cwd, schlange, reiheHinweis, zweck });
}

/** Der atomare Teil: den ersten freien Platz atomar anlegen (atomarAnlegen), tote Halter einmal räumen. */
function platzNehmen({ name, pid, dir, n, cwd, schlange, reihe = null, reiheHinweis = null, zweig = null, zweck = null }) {
  const zusatz = { ...(reihe ? { reihe } : {}), ...(reiheHinweis ? { reiheHinweis } : {}) };
  const geraeumt = [];
  for (let k = 1; k <= n; k++) {
    const pfad = platzPfad(dir, k);
    for (let versuch = 0; versuch < 2; versuch++) {
      const eintrag = { pid, name, cwd, host: os.hostname(), gestartetAm: new Date().toISOString(), ...(zweig ? { zweig } : {}), ...(zweck ? { zweck } : {}) };
      if (!atomarAnlegen(pfad, JSON.stringify(eintrag))) {
        const inhalt = lesen(pfad);
        if (inhalt && prozessLebt(inhalt.pid)) break;          // lebend belegt: nächster Platz
        if (!inhalt && unlesbarJung(pfad)) break;              // wird gerade geschrieben: belegt
        try { fs.unlinkSync(pfad); } catch (_) { /* schon weg */ }
        geraeumt.push({ platz: k, ...(inhalt || { pid: null, name: 'unlesbar' }) });
        continue;                                               // einmal neu versuchen
      }
      return { geholt: true, platz: k, pfad, eintrag, ...(geraeumt.length ? { geraeumt } : {}), ...zusatz };
    }
  }
  return { geholt: false, halter: halter({ dir, n }), wartende: schlange, ...(geraeumt.length ? { geraeumt } : {}), ...zusatz };
}

/** Wartet höchstens `wartenS` Sekunden auf einen Platz (Pause `pauseS`), ohne Ereignisschleife.
 *  `warten(ms)` ist die Pause; Proben ersetzen sie, um den Zeitpunkt des Neuversuchs festzulegen.
 *  `lastFrei()` ist die Lastgrenze; solange sie false liefert, wird nicht gegriffen. Ohne Angabe gilt lastAbwarten()
 *  ohne Warten — für jeden Holer, nicht nur für das CLI (es reicht seine eigene Messung herein, um sie zu melden).
 *  Ergebnis bei Abbruch an der Last: { geholt: false, last: true, … }. */
/* TICKET VOR DER LAST (22.10.2026, Befund PUSH-NEUGRIFF-OHNE-TICKET-BEI-LAST): --holen wartete auf die Last, BEVOR es ein
   Ticket zog. Der Neugriff eines pre-push nach grünem Air (der Hook, Exit 0 der Air-Vorprüfung) stand bei Last ≥ 12
   darum in keiner Schlange — sein Pause-Ticket hält ausdrücklich niemandem einen Platz zu —, und jeder andere Holer zog am
   freien Platz vorbei (Krypto-Reservierung 512, 22:44–00:0x, dreimal überholt bei Last um 30). Jetzt steht das Ticket vor
   dem Lastwarten; das Pause-Ticket bleibt für die Exklusiv-Regel stehen, bis der Platz geholt ist (der Aufrufer beendet es).
   NACHTRAG 23.10.2026: die Abnahme gilt für ALLE Holer. Ein pre-commit, der vorn auf die Last wartete, wurde zweimal
   überholt (01:48, 01:52) — von Holern, die über die Bibliothek griffen und die Last gar nicht prüften (landung-vorbereiten,
   npm test, die Faktenbasis, die Ratsche). Darum ist lastAbwarten() jetzt die Vorgabe von `lastFrei`: jeder Holer wartet
   an der Last in der Schlange, keiner greift an ihr vorbei. In Testläufen und unter einem geerbten Platz prüft
   lastAbwarten() nicht (s. dort) und meldet frei.
   Probe: [Suite-Platz·Last·Ticket], [Suite-Platz·Last·Ticket·Alle Holer]. */
const schlafen = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function platzHolenMitWarten(opts = {}, { wartenS = 0, pauseS = 10, melden = () => {}, warten = schlafen,
  lastFrei = () => lastAbwarten({ wartenS: 0, grenze: lastGrenzeVoll() }).frei } = {}) {
  const erbe = geerbterPlatz({ env: opts.env, pid: opts.pid, dir: opts.dir, n: opts.n, art: 'voll' });   // vor der Last: ein Erbe wartet nicht
  if (erbe) return erbe;
  const ende = Date.now() + wartenS * 1000;
  const anDerLast = () => ({ geholt: false, last: true, halter: halter({ dir: opts.dir, n: opts.n }), wartende: wartende({ dir: opts.dir }) });
  let r = lastFrei() ? platzHolen(opts) : anDerLast();
  if (r.geholt || wartenS <= 0) return r;
  // Wer warten muss — auf einen Platz oder auf die Last —, zieht ein Ticket und reiht sich ein; abgegeben wird es in jedem Fall.
  const ticket = ticketZiehen({ name: opts.name, pid: opts.pid, dir: opts.dir, cwd: opts.cwd });
  const abgeben = () => ticketAbgeben(ticket);
  process.once('exit', abgeben);
  try {
    melden(r);
    while (Date.now() < ende) {
      warten(pauseS * 1000);
      if (!lastFrei()) { r = anDerLast(); continue; }
      r = platzHolen({ ...opts, ticket });
      if (r.geholt) return r;
    }
    return r;
  } finally { abgeben(); process.removeListener('exit', abgeben); }
}

/**
 * Holt den Air-Platz (PLATZART AIR). Ergebnis wie platzHolen. Ein Suite-Platz derselben Sitzung sperrt ihn nicht
 * (AIR-PLATZ ALS DRITTER PLATZ, 16.10.2026); keine Lastgrenze — der Lauf rechnet auf dem Prüfrechner.
 * Ohne Ticket steht der Aufrufer hinter allen wartenden Air-Läufen.
 */
/* `zweig` (ZWEI AIRS, 01.12.2026): der Prüfzweig, den dieser Halter auf dem Air fahren lässt. Mit mehr als einem Air-Platz
   räumt das Aufräumen liegengebliebener Prüfzweige der Air-Vorprüfung nur Zweige, die kein lebender Halter nennt. */
function airPlatzHolen({ name = 'air', pid = process.pid, dir = verzeichnis(), n, cwd = process.cwd(), ticket = null, env = process.env, zweig = null } = {}) {
  const ad = airVerzeichnis(dir);
  const na = n || anzahlAir(env);
  fs.mkdirSync(ad, { recursive: true });
  const schlange = wartende({ dir: ad });
  const eigenerRang = ticket ? schlange.findIndex((t) => t.pfad === ticket) : schlange.length;
  if (eigenerRang > 0 && na - halter({ dir: ad, n: na }).length <= eigenerRang) return { geholt: false, halter: halter({ dir: ad, n: na }), wartende: schlange };
  return platzNehmen({ name, pid, dir: ad, n: na, cwd, schlange, zweig });
}
/** Wartet höchstens `wartenS` Sekunden auf den Air-Platz, mit Ticket. */
function airPlatzHolenMitWarten(opts = {}, { wartenS = 0, pauseS = 10, melden = () => {} } = {}) {
  const dir = opts.dir || verzeichnis();
  let r = airPlatzHolen({ ...opts, dir });
  if (r.geholt || wartenS <= 0) return r;
  const ende = Date.now() + wartenS * 1000;
  const ticket = ticketZiehen({ name: opts.name || 'air', pid: opts.pid, dir: airVerzeichnis(dir), cwd: opts.cwd });
  const abgeben = () => ticketAbgeben(ticket);
  process.once('exit', abgeben);
  try {
    melden(r);
    while (Date.now() < ende) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, pauseS * 1000);
      r = airPlatzHolen({ ...opts, dir, ticket });
      if (r.geholt) return r;
    }
    return r;
  } finally { abgeben(); process.removeListener('exit', abgeben); }
}
function airPlatzFreigeben({ pid = process.pid, dir = verzeichnis(), env = process.env } = {}) {
  return platzFreigeben({ pid, dir: airVerzeichnis(dir), n: anzahlAir(env) });
}

/* KLEINE LÄUFE GEZÄHLT (23.10.2026, Befund KLEIN-LAEUFE-UNGEZAEHLT, HOCH). `--klein` war nur ein Tor: es wartete einmal auf die
   Last und kehrte zurück, danach wusste niemand vom Lauf. Nach einer Landung starteten so vier Vorprüfungen zugleich, die Last
   stieg auf 54, vier Stunden landete nichts. Jetzt hält ein kleiner Lauf einen KLEIN-PLATZ: Unterverzeichnis `klein/` wie beim
   Air-Platz, Vorgabe 2 (`kleinPlaetze` in plaetze.json, sonst VD_KLEIN_PLAETZE). Der dritte zieht ein Ticket in `klein/tickets/`
   und wartet in der Reihe. Der Eintrag nennt den Prozess, der den Lauf trägt (das CLI startet den Befehl als sein Kind und hält
   den Platz, bis er endet), nicht eine langlebige Shell. Tote Einträge räumt jeder neue Antrag und --anzeigen. Die Suite-Plätze
   bleiben davon getrennt; die Lastgrenze gilt zusätzlich. Probe: [Klein·Zählung], [Klein·Tot], [Klein·Anzeigen]. */
const UMGEBUNG_KLEIN = 'VD_KLEIN_GEHALTEN';
function kleinVerzeichnis(dir) { return path.join(dir, 'klein'); }
function anzahlKlein(env = process.env, dir = null) {
  try {
    const n = JSON.parse(fs.readFileSync(path.join(dir || verzeichnis(env), PLAETZE_DATEI), 'utf8')).kleinPlaetze;
    if (Number.isInteger(n) && n >= 1) return n;
  } catch (_) { /* keine zentrale Zahl */ }
  const v = Number(env.VD_KLEIN_PLAETZE);
  return Number.isInteger(v) && v >= 1 ? v : 2;
}
/* KLEINPLÄTZE DYNAMISCH (26.10.2026, kleine Läufe warteten bei freiem Rechner). Gemessen:
   5–8 Klein-Läufe warteten, während beide vollen Plätze frei waren und die Last bei 5–9 lag. Jetzt gelten KLEIN_PLAETZE_DYNAMISCH
   Klein-Plätze, solange kein voller Platz belegt ist und die 1-Minuten-Last unter KLEIN_DYNAMISCH_LAST liegt; sonst die feste Zahl
   aus anzahlKlein() (Vorgabe 2). Die Zahl gilt beim Nehmen eines Platzes; wer schon läuft, behält seinen Platz, wenn die Zahl
   wieder sinkt. Gezählt, geräumt und freigegeben wird darum immer über kleinPlaetzeHoechstens() Plätze, damit ein Halter auf
   Platz 3 bis 6 sichtbar bleibt. Beide Zahlen stehen im Register der Gegenlesung (jede Anhebung braucht ein Wort).
   08.11.2026: 4 → 6 (Wort der Abstimmung auf einen Hinweis zur Auslastung); Bedingung, feste Zahl und Lastgrenze bleiben.
   Probe: [Klein·Dynamisch] in der Probe der Klein-Läufe. */
const KLEIN_PLAETZE_DYNAMISCH = 6;
const KLEIN_DYNAMISCH_LAST = 12;
/** Die dynamische Zahl; VD_KLEIN_DYNAMISCH setzt sie (0 schaltet ab — Proben, die die feste Zahl prüfen). */
function kleinDynamisch(env = process.env) {
  const n = Number(env.VD_KLEIN_DYNAMISCH);
  return env.VD_KLEIN_DYNAMISCH !== undefined && env.VD_KLEIN_DYNAMISCH !== '' && Number.isInteger(n) && n >= 0 ? n : KLEIN_PLAETZE_DYNAMISCH;
}
function kleinPlaetzeHoechstens(env = process.env, dir = null) { return Math.max(anzahlKlein(env, dir), kleinDynamisch(env)); }
/** Wie viele Klein-Plätze jetzt genommen werden dürfen: die dynamische Zahl ohne vollen Halter und unter der Last, sonst die feste. */
function kleinPlaetzeWirksam({ env = process.env, dir = null, last = () => echteLast(), vollHalter = null } = {}) {
  const fest = anzahlKlein(env, dir);
  const d = dir || verzeichnis(env);
  const voll = vollHalter || halter({ dir: d, n: anzahl(env, d) });
  if (voll.length) return fest;
  return last() < KLEIN_DYNAMISCH_LAST ? Math.max(fest, kleinDynamisch(env)) : fest;
}
/* KLEIN-WAISEN (25.10.2026, Befund KLEIN-LAUF-WAISEN). Ein beendeter Klein-Lauf ließ seine Kinder ohne Platz weiterlaufen
   (gemessen: ein Enkel mit ppid 1 über eine Stunde, nur mit SIGKILL zu beenden). Die Klein-Hülle startet ihren Befehl darum in
   einer EIGENEN, neu angelegten Prozessgruppe (detached) und trägt deren Nummer als `gruppe` in ihren Platz ein. Eine solche
   Gruppe enthält nur den Befehl und seine Nachkommen, nie den Aufrufer (anders als eine geerbte Gruppe, s. EIGENEN LAUF
   BEENDEN). Die Hülle beendet die Gruppe, wenn der Befehl endet und wenn sie selbst ein Signal bekommt; stirbt sie ohne
   Signal (SIGKILL), beendet kleinTotRaeumen() die Gruppe des toten Halters auf diesem Rechner. Restrisiko, benannt: ist die
   Gruppe schon leer und ihre Nummer neu vergeben, träfe das Signal eine fremde Gruppe — dafür müsste ein neuer Prozess genau
   diese PID bekommen und eine eigene Gruppe gründen, bevor der tote Platz geräumt ist.
   Probe: [Klein-Waisen], [Klein-Waisen·Tot]. */
function gruppeLebt(g) {
  if (!Number.isInteger(g) || g <= 1) return false;
  try { process.kill(-g, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
/** SIGTERM an die Gruppe, nach der Frist SIGKILL an die Überlebenden. Ergebnis: ob die Gruppe noch bestand. */
function gruppeBeenden(g, { fristMs = 5000 } = {}) {
  if (!gruppeLebt(g)) return false;
  try { process.kill(-g, 'SIGTERM'); } catch (_) { /* schon weg */ }
  const ende = Date.now() + fristMs;
  while (Date.now() < ende && gruppeLebt(g)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  if (gruppeLebt(g)) { try { process.kill(-g, 'SIGKILL'); } catch (_) { /* schon weg */ } }
  return true;
}
/** Wachhund der Klein-Hülle (Abschnitt WACHHUND der Hülle): eine Zeile `grund: 'ueberzeit'` ins Hängend-Protokoll. */
function ueberzeitProtokollieren({ name, pid, gruppe, cwd, fristS, dir = verzeichnis(), jetzt = Date.now() } = {}) {
  const zeile = { zeit: new Date(jetzt).toISOString(), grund: 'ueberzeit', art: 'klein', name, pid, gruppe, cwd, fristS };
  try { fs.appendFileSync(path.join(kleinVerzeichnis(dir), HAENGEND_PROTOKOLL), JSON.stringify(zeile) + '\n'); return true; } catch (_) { return false; }
}
/** Die Überzeit-Zeilen des Klein-Protokolls aus den letzten `stunden` Stunden, älteste zuerst. */
function ueberzeitZeilen({ dir = verzeichnis(), jetzt = Date.now(), stunden = 24 } = {}) {
  let text = '';
  try { text = fs.readFileSync(path.join(kleinVerzeichnis(dir), HAENGEND_PROTOKOLL), 'utf8'); } catch (_) { return []; }
  return text.split('\n').filter(Boolean).map((z) => { try { return JSON.parse(z); } catch (_) { return null; } })
    .filter((z) => z && z.grund === 'ueberzeit' && jetzt - Date.parse(z.zeit) <= stunden * 3600 * 1000);
}
/** Trägt die Prozessgruppe des Befehls in den Klein-Platz des Halters ein. */
function kleinGruppeEintragen({ pid = process.pid, gruppe, dir = verzeichnis(), env = process.env } = {}) {
  const kd = kleinVerzeichnis(dir);
  for (let k = 1; k <= kleinPlaetzeHoechstens(env, dir); k++) {
    const pfad = platzPfad(kd, k);
    const e = lesen(pfad);
    if (e && e.pid === pid) { atomarErsetzen(pfad, JSON.stringify({ ...e, gruppe })); return true; }
  }
  return false;
}
/** Räumt Klein-Plätze toter Halter und beendet deren Gruppe (KLEIN-WAISEN); Ergebnis: die geräumten Einträge. Tickets toter
    Prozesse räumt wartende(). */
function kleinTotRaeumen({ dir = verzeichnis(), n, host = os.hostname() } = {}) {
  const kd = kleinVerzeichnis(dir);
  const geraeumt = [];
  for (let k = 1; k <= (n || kleinPlaetzeHoechstens(process.env, dir)); k++) {
    const pfad = platzPfad(kd, k);
    if (!fs.existsSync(pfad)) continue;
    const e = lesen(pfad);
    if (e && prozessLebt(e.pid)) continue;
    if (!e && unlesbarJung(pfad)) continue;   // wird gerade geschrieben: nicht verwaist
    if (e && Number.isInteger(e.gruppe) && (!e.host || e.host === host)) gruppeBeenden(e.gruppe, { fristMs: 2000 });
    try { fs.unlinkSync(pfad); geraeumt.push({ platz: k, ...(e || { pid: null, name: 'unlesbar' }) }); } catch (_) { /* schon weg */ }
  }
  wartende({ dir: kd });
  return geraeumt;
}
/** Versucht einmal, einen Klein-Platz zu holen (Ergebnis wie platzHolen). Ohne Ticket steht der Aufrufer hinter allen Wartenden. */
function kleinPlatzHolen({ name = 'klein', pid = process.pid, dir = verzeichnis(), n, cwd = process.cwd(), ticket = null, env = process.env,
  wirksam = null } = {}) {
  if (env[UMGEBUNG_KLEIN] || env[UMGEBUNG_GEHALTEN]) return geerbterPlatz({ env, art: 'klein' });
  const erbe = geerbterPlatz({ env, pid, dir, art: 'klein' });
  if (erbe) return erbe;
  const kd = kleinVerzeichnis(dir);
  /* KLEINPLÄTZE DYNAMISCH: `hoechst` Plätze werden gezählt, `nk` dürfen belegt sein. Ein ausdrückliches `n` (Proben) setzt beide. */
  const hoechst = n || kleinPlaetzeHoechstens(env, dir);
  const nk = n || (wirksam !== null ? wirksam : kleinPlaetzeWirksam({ env, dir }));
  fs.mkdirSync(kd, { recursive: true });
  kleinTotRaeumen({ dir, n: hoechst });
  const schlange = wartende({ dir: kd });
  // HÄNGENDE PLÄTZE: wer alle belegt findet, misst die Halter und räumt hängende.
  const haengend = halter({ dir: kd, n: hoechst }).length >= nk ? haengendRaeumen({ dir, pdir: kd, n: hoechst, env }) : [];
  const mit = (r) => (haengend.length ? { ...r, geraeumt: [...haengend, ...(r.geraeumt || [])] } : r);
  const belegt = halter({ dir: kd, n: hoechst });
  // Ohne Ticket steht der Aufrufer hinter allen — aus dem Baum der gültigen Marke nur hinter den Tickets mit kleinerer Stufe.
  const reiheBaum = reiheBaumKlein(kd);
  const eigenerRang = ticket ? schlange.findIndex((t) => t.pfad === ticket)
    : reiheBaum && imBaum(reiheBaum, cwd) ? schlange.filter((t) => t.stufe < REIHE_KLEIN_STUFE).length : schlange.length;
  if (belegt.length >= nk) return mit({ geholt: false, halter: belegt, wartende: schlange, wirksam: nk });
  if (eigenerRang > 0 && nk - belegt.length <= eigenerRang) return mit({ geholt: false, halter: belegt, wartende: schlange, wirksam: nk });
  return mit({ ...platzNehmen({ name, pid, dir: kd, n: hoechst, cwd, schlange }), wirksam: nk });
}
/* KLEIN WARTET AUF VOLLE PLÄTZE (24.10.2026). Am 24.10.2026 um 17:33 lag die Last bei 34,8: zwei volle Plätze
   und zwei Klein-Läufe liefen zugleich, die Klein-Läufe waren 12 s vor einem vollen Lauf gestartet. Der Klein-Weg prüfte nur
   die 1-Minuten-Last, und die hinkt etwa eine Minute nach — ein eben gestarteter Lauf steht noch nicht darin. Darum gilt für
   den START eines Klein-Laufs jetzt:
   (a) Sind alle vollen Plätze belegt, wartet er (mit Ticket, wie an der Last).
   (b) Last + ZUSCHLAG_VOLL je vollem Halter + ZUSCHLAG_KLEIN je Klein-Halter, der jünger als ZUSCHLAG_FRIST_MS ist, muss unter
       der Grenze liegen. Der Zuschlag zählt nur Läufe, die die gemessene Last noch nicht enthält.
   Für volle Plätze gilt (b) nicht: dort liegt die Last bei zwei Läufen bei 22–28 (LASTREGEL 24.10.2026 03:34), und eine
   Grenze 12 sperrte jeden zweiten vollen Lauf. Geprüft wird wie in lastAbwarten() nur an der echten Schlange.
   Probe: [Klein·Volle belegt] und [Klein·Voranschlag].
   KLEIN-GRENZE 20 (24.10.2026, Nachtrag): Ein voller Lauf allein macht 10–15 Last; um 17:13 warteten darum sechs Klein-Läufe
   an der Grenze 12 neben einem einzigen vollen Lauf. Der Klein-Start prüft jetzt gegen VD_LAST_GRENZE_KLEIN (Vorgabe 20),
   solange höchstens ein voller Platz belegt ist — (a) bleibt: sind beide belegt, wartet er. Wer nur VD_LAST_GRENZE
   ausdrücklich setzt, setzt auch diese Grenze (wie bei lastGrenzeVoll). Probe: [Klein·Grenze 20]. */
function lastGrenzeKlein(env = process.env) {
  const n = Number(env.VD_LAST_GRENZE_KLEIN);
  if (Number.isFinite(n) && n > 0) return n;
  return env.VD_LAST_GRENZE ? lastGrenze(env) : 20;
}
const ZUSCHLAG_VOLL = 10;    // LASTREGEL 24.10.2026 03:34: zwei volle Läufe ergaben 22–28, also etwa 11–14 je Lauf
const ZUSCHLAG_KLEIN = 4;    // GESCHÄTZT, nicht gemessen (vier Proben im Pool von vor-pre-commit); Nachmessung nach folge33
const ZUSCHLAG_FRIST_MS = 90 * 1000;
const KOPF_NAME = 'landung-vorbereiten';
const KOPF_SCHRITT_BROWSER = 'browser';
const KOPF_LAST_SCHRANKE = 15;   // = LAST_SCHRANKE des Browser-Schritts (scripts/pruefe-e2e-bereich.js); Gleichheit prüft die Probe
function kleinStartFrei({ env = process.env, dir = null, n = null, nk = null, grenze = lastGrenzeKlein(env), last = () => echteLast(), speicher = speicherMessen,
  jetzt = Date.now(), pruefen = !env.VD_SUITE_PLATZ_DIR && !env[UMGEBUNG_GEHALTEN] && !testlaeuferMerkmale(env).length } = {}) {
  if (!pruefen) return { frei: true, geprueft: false, grenze };
  const d = dir || verzeichnis();
  const nv = n || anzahl(env, d);
  const voll = halter({ dir: d, n: nv });
  if (voll.length >= nv) return { frei: false, geprueft: true, voll: true, halter: voll, grenze };
  const sg = speicherGrund({ dir: d, messen: speicher });
  if (sg) return { frei: false, geprueft: true, voll: false, speicher: sg, grenze };
  const jung = (h) => jetzt - Date.parse(h.gestartetAm || 0) < ZUSCHLAG_FRIST_MS;
  const klein = halter({ dir: kleinVerzeichnis(d), n: nk || kleinPlaetzeHoechstens(env, d) });
  const zuschlag = voll.filter(jung).length * ZUSCHLAG_VOLL + klein.filter(jung).length * ZUSCHLAG_KLEIN;
  /* KLEIN NEBEN DEM ZUGKOPF (30.10.2026, Befund KLEIN-NEBEN-ZUGKOPF): seit 29.10. 18:00 endeten 14 Zugköpfe ungemessen, die
     meisten an der Lastschranke des Browser-Schritts (KOPF_LAST_SCHRANKE), weil Klein-Läufe bis zur Grenze 20 daneben starteten.
     Hält landung-vorbereiten einen vollen Platz: im Browser-Schritt des Kopfs (Feld schritt im Platz) startet kein Klein-Lauf;
     sonst gilt die Schranke des Kopfs statt der Klein-Grenze. Läuft gar kein Klein-Lauf, darf einer starten — Klein verhungert nie.
     Probe: [Klein·Neben Zugkopf]. */
  const kopf = voll.filter((h) => h.name === KOPF_NAME);
  if (kopf.some((h) => h.schritt === KOPF_SCHRITT_BROWSER)) return { frei: false, geprueft: true, voll: false, kopfBrowser: true, grenze };
  const g = kopf.length ? Math.min(grenze, KOPF_LAST_SCHRANKE) : grenze;
  const l = last();
  if (kopf.length && !klein.length) return { frei: true, geprueft: true, voll: false, last: l, zuschlag, voranschlag: l + zuschlag, grenze: g, mindestens: true };
  return { frei: l + zuschlag < g, geprueft: true, voll: false, last: l, zuschlag, voranschlag: l + zuschlag, grenze: g };
}
/* KLEIN-BRICHT-BEI-KOPFBROWSER (30.10.2026): der Grund, warum ein Klein-Lauf wartet, für jede Form, die kleinStartFrei
   liefert. Vorher setzte die Klein-Hülle der Kommandozeile den Text selbst zusammen und kannte nur „voll“ und „Last“; der Stand
   im Browser-Schritt des Kopfs trägt keine Last, `last.toFixed` warf, und jeder --klein brach ab, statt zu warten.
   Probe: [Klein·Wartegrund]. */
function kleinWarteGrund(s = {}) {
  if (s.voll) return `alle vollen Plätze belegt (${(s.halter || []).map((h) => h.name + ' PID ' + h.pid).join(', ')})`;
  if (s.kopfBrowser) return 'Zugkopf im Browser-Schritt';
  if (s.speicher) return s.speicher;
  if (typeof s.last === 'number') return `Last ${s.last.toFixed(1)}` + (s.zuschlag ? ` + ${s.zuschlag} für eben gestartete Läufe` : '') + ` ≥ ${s.grenze}`;
  return 'Klein-Start nicht frei';
}
/** Der volle Platz des Aufrufers trägt den laufenden Schritt (null löscht ihn); Ergebnis: ob ein eigener Platz gefunden wurde. */
function platzSchrittSetzen({ pid = process.pid, schritt = null, dir = verzeichnis(), env = process.env } = {}) {
  for (let k = 1; k <= anzahl(env, dir); k++) {
    const pfad = platzPfad(dir, k);
    const e = lesen(pfad);
    if (!e || e.pid !== pid) continue;
    const { schritt: _alt, ...rest } = e;
    atomarErsetzen(pfad, JSON.stringify(schritt ? { ...rest, schritt } : rest));
    return true;
  }
  return false;
}
/** Wartet höchstens `wartenS` Sekunden auf einen Klein-Platz und die Last, mit Ticket. Bei Abbruch an der Last: { last: true }. */
function kleinPlatzHolenMitWarten(opts = {}, { wartenS = 0, pauseS = 10, melden = () => {}, warten = schlafen,
  lastFrei = () => kleinStartFrei({ env: opts.env || process.env, dir: opts.dir }).frei } = {}) {
  const env = opts.env || process.env;
  if (env[UMGEBUNG_KLEIN] || env[UMGEBUNG_GEHALTEN]) return geerbterPlatz({ env, art: 'klein' });
  const dir = opts.dir || verzeichnis();
  const erbe = geerbterPlatz({ env, pid: opts.pid, dir, art: 'klein' });   // vor der Last: ein Erbe wartet nicht
  if (erbe) return erbe;
  const anDerLast = () => ({ geholt: false, last: true, halter: halter({ dir: kleinVerzeichnis(dir), n: opts.n || kleinPlaetzeHoechstens(opts.env, dir) }) });
  let r = lastFrei() ? kleinPlatzHolen({ ...opts, dir }) : anDerLast();
  if (r.geholt || wartenS <= 0) return r;
  const ende = Date.now() + wartenS * 1000;
  const ticket = ticketZiehen({ name: opts.name || 'klein', pid: opts.pid, dir: kleinVerzeichnis(dir), cwd: opts.cwd });
  const abgeben = () => ticketAbgeben(ticket);
  process.once('exit', abgeben);
  try {
    melden(r);
    while (Date.now() < ende) {
      warten(pauseS * 1000);
      if (!lastFrei()) { r = anDerLast(); continue; }
      r = kleinPlatzHolen({ ...opts, dir, ticket });
      if (r.geholt) return r;
    }
    return r;
  } finally { abgeben(); process.removeListener('exit', abgeben); }
}
function kleinPlatzFreigeben({ pid = process.pid, dir = verzeichnis(), env = process.env } = {}) {
  return platzFreigeben({ pid, dir: kleinVerzeichnis(dir), n: kleinPlaetzeHoechstens(env, dir) });
}

/* HÄNGENDE PLÄTZE (26.10.2026, Werkzeug-Zug 2, Posten 1). Bis hierher räumte die Vergabe nur tote Halter. Ein
   Halter, der lebt, aber nichts mehr tut (eine Sitzung hängt nach Kontowechsel oder Abbruch in einem Warten), hielt seinen Platz,
   bis ihn jemand von Hand beendete. Jetzt: Wer einen Platz sucht und alle belegt findet, und --anzeigen, messen je Halter den
   Prozessbaum unter seiner PID (Pids und CPU-Zeit aus ps). Wechselt der Baum einen Prozess oder wächst seine CPU-Zeit um
   mindestens HAENGT_CPU_S, beginnt die Messung neu. Bleibt beides HAENGT_S lang aus, ist der Halter hängend: sein Baum wird
   beendet (SIGTERM, nach der Frist SIGKILL; bei einem Klein-Halter auch seine Gruppe), der Platz geräumt, eine Zeile geht nach
   HAENGEND_PROTOKOLL im Platz-Verzeichnis und die Meldung des Holers nennt ihn (`grund: 'haengend'`).
   Gemessen wird der Baum, nicht die Prozessgruppe: eine Gruppe kann bei einer Shell ohne Jobsteuerung den Aufrufer einschließen
   (EIGENEN LAUF BEENDEN). Nie beendet wird ein Vorfahr des Prüfenden. Ausgenommen sind (a) ein Halter, aus dessen Baum ein
   Prozess selbst mit Ticket wartet (--warten, in einer der Schlangen), und (b) ein Halter, dessen Sitzung (cwd, dieser Rechner)
   den Air-Platz hält oder auf ihn wartet: der Lauf wartet auf GitHub und rechnet hier nicht.
   Die Schwelle: Frist 600 s, CPU-Schwelle 2 s je Frist. Gemessen am 26.10.2026 an echten Haltern: ein wartender Klein-Wrapper
   0,02 s CPU in 13 Minuten, laufende Proben wechseln binnen 60 s Prozesse. Messweg: das Kommandozeilenwerkzeug der Plätze mit
   --haengend-messen [<s>] (nur lesend). Überschreibbar: VD_SUITE_PLATZ_HAENGT_S,
   VD_SUITE_PLATZ_HAENGT_CPU_S. Die Messung liegt je Platz in `haengt-<k>.json` neben der Sperre; ohne Blick der Vergabe misst
   niemand — ein hängender Halter stört erst, wenn jemand wartet, und genau der misst.
   Probe: tests/suite-platz-haengend.test.js, [Platz·Hängend·Rot-Beweis] und folgende. */
const HAENGT_S_VORGABE = 600;
const HAENGT_CPU_S_VORGABE = 2;
const HAENGEND_PROTOKOLL = 'haengend-freigegeben.ndjson';
function haengtS(env = process.env) { const n = Number(env.VD_SUITE_PLATZ_HAENGT_S); return Number.isFinite(n) && n > 0 ? n : HAENGT_S_VORGABE; }
function haengtCpuS(env = process.env) { const n = Number(env.VD_SUITE_PLATZ_HAENGT_CPU_S); return Number.isFinite(n) && n > 0 ? n : HAENGT_CPU_S_VORGABE; }
/** ps -A -o pid=,ppid=,time= : Zeilen „pid ppid M:SS.ss“ (Stunden möglich). */
function psMitZeit() {
  try { return require('node:child_process').execFileSync('ps', ['-A', '-o', 'pid=,ppid=,time='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }); } catch (_) { return ''; }
}
function cpuKarte(psText) {
  const karte = new Map();
  for (const z of String(psText).split('\n')) {
    const [p, , t] = z.trim().split(/\s+/);
    if (/^\d+$/.test(p || '') && t) karte.set(Number(p), t.split(':').reduce((a, x) => a * 60 + Number(x), 0));
  }
  return karte;
}
/** Ein Prozess aus `pids` wartet mit Ticket in einer der Schlangen (voll, Air, Klein). */
function baumWartet(pids, dir) {
  const menge = new Set(pids);
  return [dir, airVerzeichnis(dir), kleinVerzeichnis(dir)].some((d) => fs.existsSync(d) && wartende({ dir: d }).some((t) => menge.has(t.pid)));
}
/** Die Sitzung des Halters (cwd, Rechner) hält den Air-Platz oder wartet auf ihn. */
function sitzungAmAir(h, dir, host) {
  const ad = airVerzeichnis(dir);
  if (!fs.existsSync(ad)) return false;
  return [...halter({ dir: ad, n: anzahlAir() }), ...wartende({ dir: ad })].some((e) => gleicheSitzung(e, h.cwd, host));
}
function baumBeenden(pids, { fristMs = 5000 } = {}) {
  for (const p of pids) { try { process.kill(p, 'SIGTERM'); } catch (_) { /* schon weg */ } }
  const ende = Date.now() + fristMs;
  while (Date.now() < ende && pids.some((p) => prozessLebt(p))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  for (const p of pids) if (prozessLebt(p)) { try { process.kill(p, 'SIGKILL'); } catch (_) { /* schon weg */ } }
}
/**
 * Misst die Halter der Plätze 1..n in `pdir` (ein Platz-Verzeichnis: das volle, air/ ausgenommen, oder klein/) und räumt hängende.
 * `dir` ist das Grundverzeichnis (für Schlangen und Air-Platz). Ergebnis: die geräumten Einträge mit grund 'haengend'.
 * `psText`, `jetzt`, `prozessLebt` und `beenden` sind für Proben ersetzbar.
 */
function haengendRaeumen({ dir = verzeichnis(), pdir = dir, n = anzahl(), env = process.env, jetzt = Date.now(), psText = null,
  prozessLebt: lebtFn = prozessLebt, beenden = null, host = os.hostname() } = {}) {
  const frist = haengtS(env) * 1000;
  const schwelle = haengtCpuS(env);
  const ps = psText === null ? psMitZeit() : psText;
  if (!ps) return [];
  const cpu = cpuKarte(ps);
  const geschuetzt = vorfahren(process.pid, ps); geschuetzt.add(process.pid);
  const geraeumt = [];
  for (let k = 1; k <= n; k++) {
    const sperre = platzPfad(pdir, k);
    const messung = path.join(pdir, 'haengt-' + k + '.json');
    const e = lesen(sperre);
    if (!e || !lebtFn(e.pid)) { try { fs.unlinkSync(messung); } catch (_) { /* keine */ } continue; }
    if ((e.host && e.host !== host) || geschuetzt.has(e.pid)) continue;
    const pids = prozessBaum(e.pid, ps).filter((p) => cpu.has(p));
    const summe = pids.reduce((a, p) => a + cpu.get(p), 0);
    const schluessel = pids.slice().sort((a, b) => a - b).join(',');
    const alt = lesen(messung);
    const gleicherHalter = alt && alt.pid === e.pid && alt.gestartetAm === e.gestartetAm;
    const ausgenommen = baumWartet(pids, dir) || sitzungAmAir(e, dir, host);
    if (ausgenommen || !gleicherHalter || alt.pids !== schluessel || summe - alt.cpuS >= schwelle) {
      try { atomarErsetzen(messung, JSON.stringify({ pid: e.pid, gestartetAm: e.gestartetAm, pids: schluessel, cpuS: summe, seit: jetzt })); } catch (_) { /* nächstes Mal */ }
      continue;
    }
    const stilleMs = jetzt - alt.seit;
    if (stilleMs < frist) continue;
    if (pids.some((p) => geschuetzt.has(p))) continue;
    if (beenden) beenden(pids, e); else {
      if (Number.isInteger(e.gruppe)) gruppeBeenden(e.gruppe, { fristMs: 2000 });
      baumBeenden(pids);
    }
    const nochDa = lesen(sperre);
    if (nochDa && nochDa.pid === e.pid) { try { fs.unlinkSync(sperre); } catch (_) { /* schon weg */ } }
    try { fs.unlinkSync(messung); } catch (_) { /* schon weg */ }
    const zeile = { zeit: new Date(jetzt).toISOString(), platz: k, verzeichnis: pdir, name: e.name, pid: e.pid, cwd: e.cwd,
      gestartetAm: e.gestartetAm, prozesse: pids.length, cpuS: Math.round((summe - alt.cpuS) * 100) / 100, stilleS: Math.round(stilleMs / 1000),
      schwelleCpuS: schwelle, fristS: frist / 1000 };
    try { fs.appendFileSync(path.join(pdir, HAENGEND_PROTOKOLL), JSON.stringify(zeile) + '\n'); } catch (_) { /* Meldung trägt es */ }
    geraeumt.push({ ...e, platz: k, grund: 'haengend', cpuS: zeile.cpuS, stilleS: zeile.stilleS });
  }
  return geraeumt;
}

/** Gibt nur die EIGENEN Plätze frei (PID-Abgleich) — nie den eines anderen. */
function platzFreigeben({ pid = process.pid, dir = verzeichnis(), n = anzahl() } = {}) {
  let frei = 0;
  for (let k = 1; k <= n; k++) {
    const pfad = platzPfad(dir, k);
    const e = lesen(pfad);
    if (e && e.pid === pid) { try { fs.unlinkSync(pfad); frei += 1; } catch (_) { /* schon weg */ } }
  }
  return frei;
}

/* EIGENEN LAUF BEENDEN (28.09.2026). Anlass: ein Lauf wurde per SIGTERM beendet, weil eine andere Sitzung nach einem
   Namensmuster killte, ohne die cwd zu prüfen. Getroffen werden hier nur Halter und Wartende, deren Eintrag DIESE cwd auf
   DIESEM Rechner nennt — und von ihnen nur der Prozess selbst mit seinen Nachkommen. Nie ein Name, nie eine Gruppe (eine
   Prozessgruppe kann bei einer Shell ohne Jobsteuerung den aufrufenden Elternprozess einschließen), nie ein Vorfahr des
   Aufrufers (wer --beenden aus einem Hook heraus ruft, beendet sich nicht selbst). */
function eigeneLaeufe({ cwd = process.cwd(), dir = verzeichnis(), n = anzahl(), host = os.hostname() } = {}) {
  const ziel = echterPfad(cwd);
  const eigen = (e) => e && e.host === host && echterPfad(e.cwd || '') === ziel;
  const passt = (e) => eigen(e) && prozessLebt(e.pid);
  const plaetze = [];
  const tot = [];   // eigene Sperren, deren Halter nicht mehr lebt (29.09.2026) — Tickets räumt wartende() schon selbst
  for (let k = 1; k <= n; k++) {
    const e = lesen(platzPfad(dir, k));
    if (passt(e)) plaetze.push({ platz: k, ...e });
    else if (eigen(e)) tot.push({ platz: k, pfad: platzPfad(dir, k), ...e });
  }
  /* Air-Platz (16.10.2026, Air a4): der vom pre-commit abgelöste Frühlauf hält ihn als eigener Prozess mit der cwd des
     Baums. Ohne diese Zeilen sähe --beenden ihn nie, und er liefe nach dem Ende der Sitzung verwaist weiter. */
  const ad = airVerzeichnis(dir);
  for (let k = 1; k <= anzahlAir(); k++) {
    const e = lesen(platzPfad(ad, k));
    if (passt(e)) plaetze.push({ platz: 'Air ' + k, air: true, ...e });
    else if (eigen(e)) tot.push({ platz: 'Air ' + k, pfad: platzPfad(ad, k), ...e });
  }
  const airWartende = fs.existsSync(ad) ? wartende({ dir: ad }).filter(passt).map((t) => ({ ...t, air: true })) : [];
  // Klein-Plätze (23.10.2026, KLEIN-LAEUFE-UNGEZAEHLT): ein kleiner Lauf der Sitzung endet mit --beenden wie die übrigen.
  const kd = kleinVerzeichnis(dir);
  for (let k = 1; k <= kleinPlaetzeHoechstens(process.env, dir); k++) {
    const e = lesen(platzPfad(kd, k));
    if (passt(e)) plaetze.push({ platz: 'Klein ' + k, klein: true, ...e });
    else if (eigen(e)) tot.push({ platz: 'Klein ' + k, pfad: platzPfad(kd, k), ...e });
  }
  const kleinWartende = fs.existsSync(kd) ? wartende({ dir: kd }).filter(passt).map((t) => ({ ...t, klein: true })) : [];
  return { plaetze, wartende: [...wartende({ dir }).filter(passt), ...airWartende, ...kleinWartende], tot };
}

/** Räumt eine tote eigene Sperre — nur, wenn dort noch derselbe, weiterhin tote Halter steht. */
function toteSperreRaeumen({ pfad, pid }) {
  const e = lesen(pfad);
  if (!e || e.pid !== pid || prozessLebt(pid)) return false;
  try { fs.unlinkSync(pfad); return true; } catch (_) { return false; }
}
function echterPfad(p) { try { return fs.realpathSync(p); } catch (_) { return path.resolve(p || '/'); } }

/** Nachkommen einer PID aus Zeilen „pid ppid“ (ps -A -o pid=,ppid=), tiefste zuerst; die PID selbst zuletzt. */
function prozessBaum(pid, psText) {
  const kinder = new Map();
  for (const z of String(psText).split('\n')) {
    const [p, pp] = z.trim().split(/\s+/).map(Number);
    if (Number.isInteger(p) && Number.isInteger(pp)) { if (!kinder.has(pp)) kinder.set(pp, []); kinder.get(pp).push(p); }
  }
  const aus = [];
  const gehe = (x, tiefe) => { if (tiefe > 64) return; for (const c of kinder.get(x) || []) gehe(c, tiefe + 1); aus.push(x); };
  gehe(pid, 0);
  return aus;
}
/** Vorfahren einer PID (Eltern, Großeltern …) aus denselben Zeilen. */
function vorfahren(pid, psText) {
  const eltern = new Map();
  for (const z of String(psText).split('\n')) {
    const [p, pp] = z.trim().split(/\s+/).map(Number);
    if (Number.isInteger(p) && Number.isInteger(pp)) eltern.set(p, pp);
  }
  const aus = new Set();
  for (let x = eltern.get(pid); x && x > 1 && !aus.has(x); x = eltern.get(x)) aus.add(x);
  return aus;
}

/* VERERBUNG ÜBER DIE PPID-KETTE (24.10.2026, Befund VERSCHACHTELTER-LAUF-HOLT-ZWEITEN-PLATZ, MITTEL). Die Variable allein trug
   nicht: `--holen` aus einer Shell kann sie dem Hook nicht setzen, `--klein` setzte nur VD_KLEIN_GEHALTEN, und eine Probe, die
   ihre Umgebung bereinigt, verliert beide. So holte ein `npm test` in einem Skript mit Platz einen zweiten vollen, und unter
   `--klein` die Probe der Befund-Ratsche einen vollen neben dem kleinen; ihr Kind wartete dabei an der Last. Jetzt gilt: hält ein
   Vorfahr (Eltern, Großeltern …) einen vollen oder kleinen Platz, läuft der Prozess unter dessen Ticket — ohne Platz, ohne Ticket,
   vor der Last. Der Halter selbst und ein Geschwisterprozess erben nicht. Die Variablen tragen nur, wo sie schon trugen: für einen
   vollen Platz VD_SUITE_PLATZ_GEHALTEN (seit 27.09.2026), für einen kleinen dazu VD_KLEIN_GEHALTEN (seit 23.10.2026). Eine
   Variable allein öffnet keinen neuen Weg: `VD_KLEIN_GEHALTEN=1 npm test` holt weiter einen vollen Platz.
   Ein Air-Platz zählt nicht: er rechnet auf dem Prüfrechner, der Rest hier holt seinen Platz wie bisher.
   Probe: die Platz-Probe zur Vererbung über Vorfahren (sie fährt das Kommandozeilenwerkzeug der Plätze und bleibt mit ihm drinnen). */
function vorfahrHaelt({ pid = process.pid, halterListe, psText }) {
  if (!halterListe.length) return null;
  const vor = vorfahren(Number(pid), psText);
  return halterListe.find((h) => vor.has(Number(h.pid))) || null;
}
function psZeilen() {
  try { return require('node:child_process').execFileSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }); } catch (_) { return ''; }
}
/** Der geerbte Platz oder null: aus der Umgebung, sonst über die ppid-Kette zu einem lebenden Halter (voll oder klein). */
function geerbterPlatz({ env = process.env, pid = process.pid, dir, n, art = 'voll' } = {}) {
  if (env[UMGEBUNG_GEHALTEN]) return { geholt: true, geerbt: true, von: env[UMGEBUNG_GEHALTEN] };
  if (art === 'klein' && env[UMGEBUNG_KLEIN]) return { geholt: true, geerbt: true, von: 'klein:' + env[UMGEBUNG_KLEIN] };
  const d = dir || verzeichnis(env);
  const liste = [...halter({ dir: d, n: n || anzahl(env, d) }).map((h) => ({ ...h, art: 'voll' })),
    ...halter({ dir: kleinVerzeichnis(d), n: kleinPlaetzeHoechstens(env, d) }).map((h) => ({ ...h, art: 'klein' }))];
  const h = vorfahrHaelt({ pid, halterListe: liste, psText: liste.length ? psZeilen() : '' });
  return h ? { geholt: true, geerbt: true, von: h.art + ':' + h.name + ':' + h.pid } : null;
}

/* TESTLÄUFE OHNE ANMELDUNG (24.10.2026, Befund TESTLAUF-OHNE-ANMELDUNG, MITTEL). An einem Tag liefen dreimal Testläufe am
   Platzsystem vorbei: direkt gestartet, ohne vollen, kleinen oder Air-Platz. Die Anzeige sah nur die Halter, also nichts davon.
   Jetzt nennt sie jeden laufenden `node --test` mit seinem Baum (cwd) und markiert, ob er angemeldet ist: angemeldet heißt, er
   selbst oder ein Vorfahr (ppid-Kette, wie bei der Vererbung oben) hält einen Platz oder ein Ticket. Gezählt wird je Lauf nur
   der oberste `--test`-Prozess; Kinder eines Testläufers und die Wache, die ihn startet, sind derselbe Lauf. Die Erkennung prüft
   das Wort `--test` als eigenes Argument eines node-Aufrufs (nicht `--test-reporter` u. ä.). Eine Abwehr ist das nicht: ein
   Lauf wird gesehen, nicht verhindert. Probe: die Platz-Probe zu Testläufen ohne Anmeldung (sie fährt das Kommandozeilenwerkzeug
   der Plätze und bleibt mit ihm drinnen). */
function istTestlauf(befehl) {
  const w = String(befehl || '').trim().split(/\s+/);
  return /(^|\/)node$/.test(w[0] || '') && w.slice(1).includes('--test');
}
function psMitBefehl() {
  try { return require('node:child_process').execFileSync('ps', ['-A', '-o', 'pid=,ppid=,command='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }); } catch (_) { return ''; }
}
/** Arbeitsverzeichnis je PID über lsof (macOS und Linux); was sich nicht lesen lässt, fehlt in der Karte. */
function cwdKarte(pids) {
  const karte = new Map();
  if (!pids.length) return karte;
  try {
    const aus = require('node:child_process').execFileSync('lsof', ['-a', '-d', 'cwd', '-Fn', '-p', pids.join(',')], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
    let pid = null;
    for (const z of aus.split('\n')) {
      if (z[0] === 'p') pid = Number(z.slice(1));
      else if (z[0] === 'n' && pid) karte.set(pid, z.slice(1));
    }
  } catch (e) { /* lsof meldet Exit 1, sobald eine PID schon weg ist; was es gelesen hat, steht dann in e.stdout */
    let pid = null;
    for (const z of String((e && e.stdout) || '').split('\n')) {
      if (z[0] === 'p') pid = Number(z.slice(1));
      else if (z[0] === 'n' && pid) karte.set(pid, z.slice(1));
    }
  }
  return karte;
}
/** Die obersten Testläufe aus einer ps-Ausgabe (`pid ppid befehl`), je mit angemeldet und dem Eintrag, der sie trägt. */
function testlaeufeBewerten({ psText, eintraege, cwdVon = () => null }) {
  const procs = [];
  for (const z of String(psText).split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(z);
    if (m) procs.push({ pid: Number(m[1]), ppid: Number(m[2]), befehl: m[3] });
  }
  const test = new Set(procs.filter((p) => istTestlauf(p.befehl)).map((p) => p.pid));
  const traeger = new Map(eintraege.map((e) => [Number(e.pid), e]));
  const aus = [];
  for (const p of procs) {
    if (!test.has(p.pid)) continue;
    const vor = vorfahren(p.pid, psText);
    if ([...vor].some((v) => test.has(v))) continue;
    const t = traeger.get(p.pid) || [...vor].map((v) => traeger.get(v)).find(Boolean) || null;
    aus.push({ pid: p.pid, cwd: cwdVon(p.pid), befehl: p.befehl, angemeldet: !!t, von: t ? t.art + ':' + t.name : null });
  }
  return aus;
}
/** Die laufenden Testläufe dieses Rechners, bewertet gegen alle Halter und Tickets (voll, klein, Air). */
function testlaeufe({ dir = verzeichnis(), env = process.env } = {}) {
  const eintraege = [
    ...halter({ dir, n: anzahl(env, dir) }).map((h) => ({ ...h, art: 'Platz' })),
    ...wartende({ dir }).map((t) => ({ ...t, art: 'wartend' })),
    ...halter({ dir: kleinVerzeichnis(dir), n: kleinPlaetzeHoechstens(env, dir) }).map((h) => ({ ...h, art: 'Klein' })),
    ...wartende({ dir: kleinVerzeichnis(dir) }).map((t) => ({ ...t, art: 'Klein wartend' })),
    ...halter({ dir: airVerzeichnis(dir), n: anzahlAir(env) }).map((h) => ({ ...h, art: 'Air' })),
  ];
  const psText = psMitBefehl();
  const roh = testlaeufeBewerten({ psText, eintraege });
  const karte = cwdKarte(roh.map((t) => t.pid));
  return roh.map((t) => ({ ...t, cwd: karte.get(t.pid) || null }));
}

function meldungBelegt(r) {
  if (r && r.exklusiv) {
    const p = (r.halter || []).find((h) => h.name === EXKLUSIV);
    return 'ein anderer Push läuft' + (p ? ' (PID ' + p.pid + ', ' + p.cwd + ', seit ' + p.gestartetAm + ')' : '')
      + ' — ein Push wartet exklusiv, auch bei freiem Platz; danach prüft er, ob der Kanon noch sein Vorfahr ist.';
  }
  if (r && r.reihe && r.reihe.gueltig) {
    return 'dran ist ' + r.reihe.baum + ' (Vorrang-Marke seit ' + r.reihe.gesetztAm + ') — daneben läuft höchstens ein weiterer Lauf, '
      + 'das älteste Ticket zuerst, kein Push und kein Browserlauf neben einem Browserlauf. Belegt: ' + ((r.halter || []).map((h) => `Platz ${h.platz}: ${h.name} (${h.cwd || '?'})`).join(' · ') || 'nichts') + '.';
  }
  const wer = (r.halter || []).map((h) => `Platz ${h.platz}: ${h.name} (PID ${h.pid}, ${h.cwd || '?'}, seit ${h.gestartetAm})`);
  const vor = (r.wartende || []).length ? ` · vor dir warten ${r.wartende.length}: ` + r.wartende.map((t) => `${t.name} (${t.cwd || '?'})`).join(', ') : '';
  if (r && r.last) return `Last ≥ ${lastGrenzeVoll()} — es wird in der Schlange gewartet, kein Platz geholt` + vor + '. Weniger Fenster oder Läufe.';
  return (r && r.reiheHinweis ? r.reiheHinweis + '. ' : '') + 'alle Suite-Plätze belegt — ' + (wer.join(' · ') || 'Halter unlesbar') + vor
    + '. Warten, bis einer frei wird; nicht mit --no-verify umgehen (die Plätze schützen die Maschine, nicht den Code).';
}

/* VOLLLAUF NUR IN STUFE B (26.10.2026, Testkonzept W1): die volle Suite läuft nur im Platz eines Hooks oder des Zugkopfs
   (geerbt), auf dem eigenen Runner oder in einer Probe mit eigenem Platz-Verzeichnis (die startet die Wache gegen eine
   Attrappe, nie die Suite). Ein Klein-Platz erbt keinen Volllauf. Die Wache vor `npm test` fragt hier, im Kanon-Baum. */
function volllaufPruefen({ env = process.env } = {}) {
  if (env[UMGEBUNG_GEHALTEN]) return { ok: true, wie: 'geerbt' };
  if (env.GITHUB_ACTIONS === 'true') return { ok: true, wie: 'runner' };
  if (env.VD_SUITE_PLATZ_DIR) return { ok: true, wie: 'isoliert' };
  return { ok: false, grund: 'W1: Volllauf außerhalb Stufe B — die volle Suite fährt nur der Zugkopf oder ein Hook. '
    + 'Gezielt: einzelne Testdateien auf einem Klein-Platz.' };
}

module.exports = {
  REIHE_KLEIN_STUFE,
  volllaufPruefen,
  UMGEBUNG_GEHALTEN, TESTLAEUFER_MERKMALE, testlaeuferMerkmale, verzeichnis, anzahl, prozessLebt, halter, lastGrenze, lastAbwarten,
  platzHolen, platzHolenMitWarten, platzFreigeben, meldungBelegt,
  wartende, ticketZiehen, ticketAbgeben, vorrang, EXKLUSIV, artVon,
  eigeneLaeufe, toteSperreRaeumen, prozessBaum, vorfahren, vorfahrHaelt, geerbterPlatz, pushPauseSetzen, pushPauseEnden, fremderPush,
  reiheLesen, reiheSetzen, reiheLoeschen, imBaum, markeHatLauf, markeLaufBefund, reiheLaufMerken, prozessStart, hostGleich, platzNummern,
  halterAlle, ticketVorrangLesen, ticketVorrangSetzen, ticketVorrangAufheben, TICKET_VORRANG_DATEI, TICKET_VORRANG_STUFE,
  ZUG_STUFE, ALLGEMEINE_NAMEN, istZugZweig, zweigLesen, zweigLeserSetzen, reiheHerzschlag, laufFrisch,
  REIHE_HOECHSTENS_MS, HERZSCHLAG_FRISCH_MS, HERZSCHLAG_TAKT_MS,
  TICKET_VORRANG_HOECHSTENS_MS, REIHE_GUELTIG_MS, REIHE_SCHONFRIST_MS, WARTEN_S_VORGABE, wartenS,
  airVerzeichnis, anzahlAir, airPlatzHolen, airPlatzHolenMitWarten, airPlatzFreigeben, gleicheSitzung,
  UNLESBAR_FRIST_MS, UMGEBUNG_KLEIN, kleinVerzeichnis, anzahlKlein, KLEIN_PLAETZE_DYNAMISCH, KLEIN_DYNAMISCH_LAST, kleinPlaetzeHoechstens, kleinPlaetzeWirksam, kleinTotRaeumen, kleinGruppeEintragen, gruppeLebt, gruppeBeenden, kleinPlatzHolen, kleinPlatzHolenMitWarten, kleinPlatzFreigeben,
  haengendRaeumen, ueberzeitProtokollieren, ueberzeitZeilen, psMitZeit, cpuKarte, HAENGEND_PROTOKOLL, HAENGT_S_VORGABE, HAENGT_CPU_S_VORGABE, haengtS, haengtCpuS,
  echteLast, speicherMessen, speicherGrund, SPEICHER_FREI_MIN, SWAP_ZUWACHS_MAX_MB, kleinStartFrei, kleinWarteGrund, lastGrenzeVoll, lastGrenzeKlein, ZUSCHLAG_VOLL, ZUSCHLAG_KLEIN, ZUSCHLAG_FRIST_MS,
  platzSchrittSetzen, KOPF_NAME, KOPF_SCHRITT_BROWSER, KOPF_LAST_SCHRANKE,
  istTestlauf, testlaeufeBewerten, testlaeufe, psMitBefehl,
  landungAmAirSetzen, landungAmAirEnden, landungenAmAir,
  AUSLAGERBAR_NAMEN, PLAETZE_DATEI, plaetzeZentral, plaetzeSetzen, auslagerbar, wirklichAuslagerbar, pushtSelbst, airLeerlaufWarnung, airPlatteAusProtokoll, airPlatteSchreiben, airPlatteLesen, airPlatteZeile, AIR_PLATTE_DATEI,
};
