#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   pre-push-Gate — die E2E-Suite über den zu pushenden Bereich
   ────────────────────────────────────────────────────────────────────────
   WARUM ES ÜBERHAUPT GEBRAUCHT WIRD. Die E2E-Deckung hing an GitHub Actions.
   Die sind seit dem 07.08.2026 aus — seither fährt die Suite vor KEINER
   Landung. Am 06.09. ging ein Schnitt durch sieben Gates und riss dabei eine
   E2E-Probe; gefunden hat es nicht das Netz, sondern ein freiwilliger
   Volllauf. Vier Wochen ohne dieses Netz sind vier Wochen, in denen jede
   Landung darauf setzte, dass jemand freiwillig nachsieht.

   DER ANLASS WIRD ABGELEITET, NICHT GEPFLEGT. Die Trägerdateien kommen aus
   `scripts/ausgeliefertes-dateiset.js` (`DATEISATZ`) — dieselbe einzige
   Quelle, aus der auch der Schalen-Lockstep seine vier Dateien nimmt. Eine
   zweite Liste hier wäre eine zweite Landkarte: sie kennte die Träger von
   heute und keinen, der morgen dazukommt.

   DAZU die E2E-Proben selbst (`tests/e2e/`). Wer eine Probe ändert, muss sie
   fahren — sonst landet eine kaputte Probe, und das Gate, das sie stellen
   soll, meldet erst beim nächsten fremden Zug. Das ist eine Erweiterung
   gegenüber „nur Trägerdateien", und sie ist billig: sie kostet nur dort,
   wo ohnehin an E2E gearbeitet wird.

   KEIN STILLES ÜBERSPRINGEN (U2-ADR-106). Fehlt Playwright oder sein
   Browser, ist der Befund UNGEMESSEN — und ungemessen ist nicht grün,
   sondern rot. Vor einem Push ist die Frage beantwortbar; wer sie nicht
   beantworten kann, hat nichts belegt.

   DIE LASTSCHRANKE ist aus demselben Holz. In der Nacht zum 06.09.2026 hat
   der Rechner unter gleichzeitigen Testsuiten eine Kernel-Panik ausgelöst.
   Gemessen (`tools/last-waehrend-lauf-messen.js`): EIN Lauf trägt rund 4,8
   zur Systemlast bei, Spitze 8,76 bei einer Grundlast von 3,97, Dauer 103 s.
   Liegt die Last beim Start schon über der Schranke, bricht das Gate ab —
   der Push wird VERHINDERT, nicht durchgewinkt. „Gerade keine Kapazität"
   ist ungemessen, und ungemessen ist rot.

   --arbeitsbaum (27.09.2026): derselbe Anlass und dieselben Läufe VOR dem Commit, für
   die Vorbereitung einer Landung. Zweimal fiel eine rote E2E-Probe erst im pre-push auf, nach
   Suite und Push-Wort. Vor dem Commit gibt es keinen Push-Bereich; gemessen wird darum gegen
   den gemeinsamen Vorfahren mit origin/u2-kanon, einschließlich uncommitteter Änderungen und
   neuer, noch ungetrackter Dateien. Die ENTSCHEIDUNG ist dieselbe Funktion wie im pre-push
   (anlassEntscheiden) — nur die Dateiliste kommt aus einer anderen Quelle.
   VD_E2E_BASIS (28.12.2026; nur zusammen mit --arbeitsbaum): der volle Lauf hinter einer Landung steht auf dem Kanon-Kopf, dort ist der
   Unterschied zum Kanon leer. Er nennt darum den letzten Commit, dessen Beleg gefahrene Browser-Strecken trägt. Die Basis darf den
   Bereich nur vergrößern; jeder andere Wert, auch „voll“, heißt: nicht messbar, alles fährt.

   --ohne-haupt (16.10.2026; nur zusammen mit --arbeitsbaum): die Vorbereitung einer Landung lässt den Chromium-Hauptlauf
   aus, wenn ihn beim Commit der eigene Prüfrechner übernimmt. Gefahren wird der ganze Rest: die Specs der Hauptkonfiguration,
   die der Prüfrechner nicht fährt (je `--spec <pfad>`, vom Aufrufer genannt; eine fehlende Datei ist rot), dann Cross-Reisen,
   Firefox-Proben und drei Browser wie immer.
   Im pre-push (16.10.2026, gegen die Ref-Zeilen von stdin; dort über VD_E2E_TEIL): --ohne-haupt fährt Cross, Firefox und drei Browser, während der
   Prüfrechner parallel den Hauptlauf fährt; --nur-haupt fährt danach allein den Hauptlauf, wenn der Prüfrechner kein Urteil
   brachte. Zusammen ergeben beide genau die Läufe ohne Schalter. Beide zugleich sind ein Fehler.

   --ganze-strecke (28.12.2026; only with --arbeitsbaum, never with a part): the caller needs the whole track, not the answer whether
   there is an occasion. All four runs start without asking the changed files. A record that says „whole track“ needs it: a skipped run
   behind exit 0 would be a green record without a single probe.
   ════════════════════════════════════════════════════════════════════════ */
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');
const { DATEISATZ } = require('./ausgeliefertes-dateiset.js');

/* Ab dieser Ein-Minuten-Last bricht das Gate ab, statt einen weiteren Lauf
   danebenzustellen. 15 lässt zwei gleichzeitige Läufe zu (gemessen: 3,97 +
   2 x 4,8 = 13,6) und fängt den dritten ab, der rechnerisch bei 18,4 läge —
   real höher, weil `loadavg` ein gleitendes Mittel ist und einem 103-Sekunden-
   Lauf hinterherhinkt. Die dokumentierte Abbruchschwelle des Rechners liegt
   bei 25; diese Schranke hält Abstand dazu, statt ihn auszureizen. */
const LAST_SCHRANKE = 15;

/* ZWEIMAL MESSEN, mit Abstand, und nur abbrechen, wenn BEIDE Messungen über der
   Schranke liegen. Eine einzelne Spitze — ein Erzeuger, der gerade fertig wird —
   ist kein Zustand, und eine Schranke, die an einem Zucken auslöst, wird umgangen
   statt beachtet. */
const LAST_MESSUNGEN = 2;
const LAST_ABSTAND_MS = 4000;

/* EIGENER AUSGANG FÜR UNGEMESSEN (28.10.2026, Befund E2E-UNGEMESSEN-ALS-ROT-IM-ZUGKOPF): der Ausstieg an der Lastschranke gab
   denselben Ausgang wie ein rotes Gate. In der Landungsvorbereitung läuft dieser Schritt neben der eigenen Node-Suite, die allein
   über der Schranke liegen kann; ein Abbruch ohne Messung sah dort aus wie Rot. Mit 3 kann der Aufrufer ihn nachholen. Der
   pre-push lehnt ihn ab wie jedes Nicht-Null (`set -e`). Fehlendes Playwright bleibt 1: das ist ein Einrichtungsfehler. */
const AUSGANG_UNGEMESSEN = 3;

const E2E_PFAD = 'tests/e2e/';
/* Die Cross-Reisen (vier Komponenten) hingen ebenfalls nur an GitHub Actions; ihr Rot am nackten Gerüst
   (19.09.2026, T-CROSS-01) blieb deshalb unbemerkt. Gleicher Anlass, gleiche Last-Schranke, eigener Lauf. */
const E2E_CROSS_PFAD = 'tests/e2e-cross/';
/* Die Firefox-Proben (Entscheidung, 19.09.2026): anlassbezogen — wenn sich eine der beiden Oberflächen,
   die Proben oder ihre Konfiguration ändern. Das Firefox-Binary kommt mit `tools/arbeitsbaum-einsatzbereit-machen.js`
   (`npx playwright install firefox`); fehlt es, ist der Lauf rot, nicht übersprungen. */
const E2E_FIREFOX_PFAD = 'tests/e2e-firefox/';
const FIREFOX_TRAEGER = ['vivodepot.html', 'vivodepot-lesen.html', 'playwright.config.firefox.js', 'playwright.config.drei-browser.js'];
/* SPEICHERN IN DREI BROWSERN (05.10.2026): dieselbe Anlass-Regel trägt die Reise tests/e2e-drei-browser/ (Chromium, Firefox,
   WebKit; Datei-Weg und Browser-Kopie). Sie läuft nach den Firefox-Proben; WebKit fährt sonst kein Weg. */
const E2E_DREI_BROWSER_PFAD = 'tests/e2e-drei-browser/';
/* DAS STUDIO AM IPAD (14.10.2026): Die Drei-Browser-Reise trägt die iPad-Probe des Studios (studio-ipad.spec.js, nur WebKit).
   Eine reine Studio-Änderung gab bis hierher keinen Anlass für sie; WebKit fährt sonst kein Weg. Folge: ein Studio-Push fährt
   auch die Firefox-Proben (ein Anlass für beide).
   ERHOBEN STATT GEFÜHRT (17.10.2026): Nicht eine feste Liste nennt die Oberflächen, sondern dieselbe Erhebung wie für Chromium und
   Cross (oberflaechenMitProbe), über die Specs unter tests/e2e-firefox/ und tests/e2e-drei-browser/. Eine neue Oberfläche mit
   einer Probe dort gibt Anlass, ohne dass jemand eine Liste nachzieht. */
function dreiBrowserTraeger(repo = REPO_WURZEL) { return oberflaechenMitProbe(repo, [E2E_FIREFOX_PFAD, E2E_DREI_BROWSER_PFAD]); }
/* Das gebackene Produkt, das die Reisen öffnen, entsteht nicht allein aus vivodepot.html: Backweg und Moduldateien jedes
   der vier Produkte tragen den Speicherweg mit (Gegenlesung 05.10.2026). Genau diese Dateien, zur Laufzeit erhoben,
   nicht ganze Ordner (tools/, tests/fixtures/ wären zu breit). */
const PRODUKT_BACKWEG = ['tests/produkt-test-backen.js', 'tests/e2e/global-setup.js', 'tools/lib/produkt-text-erzeugen.js',
  'tools/lib/vier-produkte.js', 'tools/produkt-konfektionieren.js'];
function produktTraeger() {
  const path = require('node:path');
  const { PRODUKTE, modulDateienFuer } = require(path.join(__dirname, '..', 'tools', 'lib', 'vier-produkte.js'));
  const wurzel = path.join(__dirname, '..');
  const dateien = new Set(PRODUKT_BACKWEG);
  for (const p of PRODUKTE) for (const f of modulDateienFuer(p)) dateien.add(path.relative(wurzel, f).split(path.sep).join('/'));
  return dateien;
}

/* WAS IN EIN ERZEUGNIS EINGEHT (23.12.2026): Lese-App und Studio gehen gefertigt hinaus, mit den Modulen aus dem Rezept der Lese-App
   und den Studio-Modulen. Eine reine Änderung daran ändert das Ausgelieferte, ohne eine HTML-Datei zu berühren, und gab keinen
   Anlass: Ein Rezept-Wechsel ging ohne Cross-, Firefox- und Drei-Browser-Lauf durch die Landungsvorbereitung. Die Moduldateien der
   vier Produkte gaben nur für Firefox und drei Browser Anlass, nicht für Chromium und Cross. Beide Entscheidungen lesen jetzt
   dieselbe Menge. Rezept und Studio-Module gelten nach dem Namen, damit auch eine gelöschte Datei zählt; die Module des Rezepts
   nennt das Rezept selbst. Ist es nicht lesbar, bleibt es beim Rezept: Seine Änderung gibt den Anlass schon allein. */
const GERUEST_BACKWEG = ['tools/lib/lese-fertigen.js', 'tools/lib/studio-fertigen.js', 'tools/lib/csp-nach-bau.js'];
function erzeugnisTraeger(dateien, modulOrdner = null) {
  const path = require('node:path');
  const { leseRezeptLesen, REZEPT_NAME } = require('../tools/lib/lese-fertigen.js');
  const { istStudioModul } = require('../tools/lib/studio-fertigen.js');
  const fest = new Set([...produktTraeger(), ...GERUEST_BACKWEG]);
  let rezept = null;
  try { rezept = leseRezeptLesen(modulOrdner || path.join(__dirname, '..', 'tools')); } catch (_) { /* siehe oben */ }
  for (const m of (rezept && rezept.module) || []) fest.add('tools/' + m.pfad);
  return dateien.filter((d) => {
    if (fest.has(d)) return true;
    const name = path.posix.dirname(d) === 'tools' ? path.posix.basename(d) : '';
    return !!name && (REZEPT_NAME.test(name) || istStudioModul(name));
  });
}

/* OBERFLÄCHEN MIT EIGENER E2E-PROBE (29.09.2026): eine reine Änderung an einer Nebenanwendung (Anlass: das Studio)
   löste keinen Lauf aus, weil die Regel nur DATEISATZ kannte — ihre Cross-Proben liefen bei solchen Commits nie mit.
   DATEISATZ bleibt, was es ist (die Auslieferung: testfassung-legen, schalen-lockstep, FHIR-Gate lesen es); die
   Anlass-Regel nimmt zusätzlich jede HTML-Datei der Wurzel, die irgendeine Datei unter tests/e2e/ oder
   tests/e2e-cross/ nennt (auch über support/helpers.js). Erhoben, nicht geführt: eine neue Oberfläche mit Probe
   gibt Anlass, ohne dass jemand eine Liste nachzieht. Ohne git, damit keine GIT_*-Umgebung hineinspielt. */
const REPO_WURZEL = require('node:path').join(__dirname, '..');
function oberflaechenMitProbe(repo = REPO_WURZEL, verzeichnisse = [E2E_PFAD, E2E_CROSS_PFAD]) {
  const fs = require('node:fs'); const path = require('node:path');
  let html;
  try { html = fs.readdirSync(repo).filter((f) => f.endsWith('.html')); } catch (_) { return []; }
  const texte = [];
  const lesen = (dir) => {
    let e; try { e = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const x of e) {
      const p = path.join(dir, x.name);
      if (x.isDirectory()) { if (x.name !== 'node_modules' && !x.name.startsWith('.')) lesen(p); }
      else if (/\.(m?js|ts)$/.test(x.name)) { try { texte.push(fs.readFileSync(p, 'utf8')); } catch (_) { /* weg */ } }
    }
  };
  for (const v of verzeichnisse) lesen(path.join(repo, v));
  return html.filter((h) => !DATEISATZ.includes(h) && texte.some((q) => q.includes(h))).sort();
}

/* SOURCE FILES OF THE CORE (28.12.2026): vivodepot.html and vivodepot-lesen.html are built from core-source/. A change there is a change
   of the core, also while both HTML files stay byte for byte the same (moving or splitting files). Without this rule such a change gave
   no occasion, and the browser record for crypto, lock and data loss was not even asked for (istOberflaeche reads the same rule). */
const CORE_SOURCE_PATH = 'core-source/';

/* DEMO-SZENARIEN (16.10.2026, Befund DEMO-SZENARIO-OHNE-E2E-ANLASS): eine E2E-Probe baut jede Demo aus ihrem Szenario und
   klickt sie durch. Eine reine Änderung an einem Szenario (Schritttext, Beispiel-Depot, Dokument) gab trotzdem keinen Lauf, weil
   die Regel nur Oberflächen und Proben kannte. Der Ordner zählt ganz, auch die Depots und Erzeuger darin. Dass jedes Szenario mit
   Schritten in der Probe steht, hält ein Klassenwächter über den Szenarienordner. */
const DEMO_SZENARIEN_PFADE = ['tools/demo-szenarien/'];

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

/* Die geänderten Dateien des zu pushenden Bereichs. Ein remote-sha aus lauter
   Nullen heisst „neuer Branch" — dann gibt es keinen Bereich, gegen den man
   diffen könnte, und der Anlass gilt als gegeben. Lieber einmal zu viel
   fahren als einen ganzen neuen Zweig ungemessen lassen. */
function geaenderteDateien(lokalSha, remoteSha) {
  if (/^0+$/.test(remoteSha)) return null;          // null = ganzer Zweig, Anlass gegeben
  try {
    return git('diff', '--name-only', remoteSha, lokalSha).split('\n').filter(Boolean);
  } catch (_) {
    return null;                                     // kein Bereich messbar -> fahren
  }
}

/* Die geänderten Dateien des Arbeitsbaums gegenüber dem gemeinsamen Vorfahren mit dem Kanon:
   Commits seit dem Vorfahren, uncommittete Änderungen (gestagt oder nicht) und neue Dateien.
   Nicht messbar (kein Kanon-Ref) → null, der Anlass gilt als gegeben. */
function geaenderteDateienArbeitsbaum(kanon = 'origin/u2-kanon', g = git, gesetzt = '') {
  try {
    let basis = g('merge-base', 'HEAD', kanon).trim();
    if (gesetzt) {
      if (!/^[0-9a-f]{40,64}$/.test(gesetzt) || g('merge-base', gesetzt, basis).trim() !== gesetzt) return null;
      basis = gesetzt;
    }
    const geaendert = g('diff', '--name-only', basis).split('\n').filter(Boolean);
    const neu = g('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean);
    return [...new Set([...geaendert, ...neu])];
  } catch (_) {
    return null;
  }
}

/* DIE EINE Anlass-Regel für pre-push und die Vorbereitung einer Landung: aus einer Dateiliste (null = nicht
   messbar) die Entscheidung für die Chromium-/Cross-Läufe und für Firefox. */
function anlassEntscheiden(dateien) {
  return { anlass: anlassGegeben(dateien), firefox: firefoxAnlassGegeben(dateien) };
}

function firefoxAnlassGegeben(dateien, flaechen = null) {
  if (dateien === null) return { ja: true, grund: 'neuer Zweig oder kein messbarer Bereich' };
  const erzeugnis = new Set(erzeugnisTraeger(dateien));
  const drei = flaechen || dreiBrowserTraeger();
  const t = dateien.filter((d) => FIREFOX_TRAEGER.includes(d) || d.startsWith(CORE_SOURCE_PATH) || drei.includes(d) || d.startsWith(E2E_FIREFOX_PFAD) || d.startsWith(E2E_DREI_BROWSER_PFAD) || erzeugnis.has(d));
  return t.length ? { ja: true, grund: 'Firefox-relevant geändert: ' + t.join(', ') } : { ja: false, grund: 'weder Oberfläche noch Firefox-Probe im Bereich' };
}

function anlassGegeben(dateien, oberflaechen = null, szenarienPfade = DEMO_SZENARIEN_PFADE, wennMuster = undefined) {
  if (dateien === null) return { ja: true, grund: 'neuer Zweig oder kein messbarer Bereich' };
  const traeger = dateien.filter((d) => DATEISATZ.includes(d));
  if (traeger.length) return { ja: true, grund: 'Trägerdatei geändert: ' + traeger.join(', ') };
  const source = dateien.filter((d) => d.startsWith(CORE_SOURCE_PATH));
  if (source.length) return { ja: true, grund: 'Quelldatei des Kerns geändert: ' + source.slice(0, 5).join(', ') + (source.length > 5 ? ' … (' + source.length + ')' : '') };
  const mitProbe = oberflaechen || oberflaechenMitProbe();
  const flaechen = dateien.filter((d) => mitProbe.includes(d));
  if (flaechen.length) return { ja: true, grund: 'Oberfläche mit E2E-Probe geändert: ' + flaechen.join(', ') };
  const szenarien = dateien.filter((d) => szenarienPfade.some((p) => d.startsWith(p)));
  if (szenarien.length) return { ja: true, grund: 'Demo-Szenario geändert: ' + szenarien.join(', ') };
  const erzeugnis = erzeugnisTraeger(dateien);
  if (erzeugnis.length) return { ja: true, grund: 'geht in ein Erzeugnis ein: ' + erzeugnis.join(', ') };
  const proben = dateien.filter((d) => d.startsWith(E2E_PFAD));
  if (proben.length) return { ja: true, grund: proben.length + ' E2E-Probe(n) geändert' };
  const cross = dateien.filter((d) => d.startsWith(E2E_CROSS_PFAD) || d === 'playwright.config.cross.js');
  if (cross.length) return { ja: true, grund: cross.length + ' Cross-Probe(n) geändert' };
  /* Cross am Kopf (28.11.2026, Wort der Abstimmung; Regel vom 27.11.: Browser-Prüfungen je Aufnahme-Gruppe einmal am Kopf): was je Wagen die Cross-Reisen verlangte (Erscheinung,
     CSS, Sprachmodule), gibt am Kopf den Anlass; je Wagen entfallen sie damit. Die Muster hält eine Probe gleich mit der Liste,
     die je Wagen gilt. */
  const wenn = wennMuster === undefined ? OBERFLAECHE_AM_KOPF : wennMuster;
  const oberflaeche = dateien.filter((d) => wenn.some((re) => re.test(d)));
  if (oberflaeche.length) return { ja: true, grund: 'Oberfläche geändert: ' + oberflaeche.join(', ') };
  return { ja: false, grund: 'weder Trägerdatei noch E2E-Probe im Bereich' };
}
// Aus Stücken gesetzt: der Zuschnitt liest sonst die Muster als Pfadnennung.
const OBERFLAECHE_AM_KOPF = Object.freeze(['^vivodepot\\.html$', '^vivodepot-lesen\\.html$', '^tools' + '\\/erscheinung\\/', '\\.css$',
  '^tools' + '\\/textsatz-(de|en)(-pro)?-modul\\.json$', '^tests' + '\\/e2e(-cross|-firefox|-drei-browser)?\\/'].map((m) => new RegExp(m)));

/* Ist Playwright samt Browser da? Die Frage wird GESTELLT, nicht angenommen —
   `npx playwright --version` allein sagt nichts über den Browser. */
function playwrightBereit() {
  const r = spawnSync('npx', ['playwright', '--version'], { encoding: 'utf8' });
  if (r.status !== 0) return { ja: false, grund: 'playwright nicht aufrufbar' };
  return { ja: true, version: (r.stdout || '').trim() };
}

/* Blockierend, weil ein Hook keine Ereignisschleife hat, auf die er warten
   könnte — und weil vier Sekunden gegenüber einem 103-Sekunden-Lauf nichts sind. */
function lastMehrfach(anzahl = LAST_MESSUNGEN, abstandMs = LAST_ABSTAND_MS) {
  const werte = [os.loadavg()[0]];
  for (let i = 1; i < anzahl; i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, abstandMs);
    werte.push(os.loadavg()[0]);
  }
  return werte;
}

/* Im pre-push kommt die Teilung über VD_E2E_TEIL (ohne-haupt | nur-haupt), damit die Aufrufzeile die eine Form behält,
   die die Proben des Hooks lesen (`node <skript> < "$STDIN_REFS"`); auf der Kommandozeile gelten die Schalter.
   NUR-HAUPT AUCH IM ARBEITSBAUM (27.10.2026): Bringt der eigene Prüfrechner kein Urteil, fährt der Zugkopf den Hauptlauf
   hier mit --arbeitsbaum und VD_E2E_TEIL=nur-haupt (den Rest fuhr er schon). Seit a33b102b4 wies main() genau diese
   Verbindung ab („gilt nur im pre-push“); jeder solche Zugkopf endete rot, ohne dass ein Browser lief.
   Probe: tests/e2e-bereich-nur-haupt-arbeitsbaum.test.js. */
function teilungLesen(argv, env) {
  const teil = env.VD_E2E_TEIL || '';
  if (teil && teil !== 'ohne-haupt' && teil !== 'nur-haupt') return { fehler: 'VD_E2E_TEIL=' + teil + ' ist unbekannt.' };
  const ohneHaupt = argv.includes('--ohne-haupt') || teil === 'ohne-haupt';
  const nurHaupt = argv.includes('--nur-haupt') || teil === 'nur-haupt';
  if (ohneHaupt && nurHaupt) return { fehler: '--ohne-haupt und --nur-haupt schließen einander aus.' };
  const arbeitsbaum = argv.includes('--arbeitsbaum');
  if (!argv.includes('--ganze-strecke')) return { ohneHaupt, nurHaupt, arbeitsbaum };
  if (!arbeitsbaum || ohneHaupt || nurHaupt) return { fehler: '--ganze-strecke gilt nur mit --arbeitsbaum und ohne Teilung (--ohne-haupt, --nur-haupt, VD_E2E_TEIL).' };
  return { ohneHaupt, nurHaupt, arbeitsbaum, wholeTrack: true };
}

/* `deps` (spawn, bereit, last of laeufeFahren) is only for the probe of the whole track. --berichte <folder>: each run of the whole track leaves its JSON report there. */
function main({ argv = process.argv, env = process.env, deps = {} } = {}) {
  const t = teilungLesen(argv, env);
  if (t.fehler) { console.error('[e2e-bereich] ABBRUCH: ' + t.fehler); return 1; }
  if (t.wholeTrack) {
    const asked = { ja: true, grund: 'ganze Strecke verlangt (--ganze-strecke)' };
    const i = argv.indexOf('--berichte');
    const keep = i >= 0 ? argv[i + 1] : null;
    const spawn = (befehl, args, opts) => spawnMitBericht(befehl, [...args, ...(args.includes('--') ? [] : ['--']), '--forbid-only'], opts, { keep, env, innen: deps.spawn });
    return laeufeFahren(asked, asked, { zugkopfGrenze: env.VD_ZUGKOPF_LAST_GRENZE, ...deps, spawn });
  }
  const { ohneHaupt, nurHaupt } = t;
  if (t.arbeitsbaum) {
    const e = anlassEntscheiden(geaenderteDateienArbeitsbaum(undefined, undefined, process.env.VD_E2E_BASIS));
    return laeufeFahren(e.anlass, e.firefox, { ohneHaupt, nurHaupt, lueckenSpecs: specsAusArgv(process.argv), zugkopfGrenze: process.env.VD_ZUGKOPF_LAST_GRENZE });
  }
  const roh = require('node:fs').readFileSync(0, 'utf8').trim();
  if (!roh) { console.log('[e2e-bereich] nichts zu pushen'); return 0; }
  // Der eigene Runner hat den Hauptlauf für genau diesen Commit schon grün gefahren (Air-Vorprüfung im pre-push, 02.10.2026).
  // Der Hook setzt die Marke nur nach einem anerkannten grünen Lauf und löscht sie vorher; von außen gesetzt gilt sie nicht.
  // Er fährt NUR den Hauptlauf (04.10.2026): Cross-Reisen und Firefox-Proben laufen hier weiter, mit demselben Anlass.
  const hauptVomRunner = process.env.VD_AIR_E2E_GEFAHREN === '1';

  /* DER LETZTE GEPRUEFTE BEFUND GILT, nicht ein Startwert. Ein Startwert, der
     stehenbleibt, wenn die Schleife nichts findet, meldet einen Grund, der nie
     gemessen wurde — „kein Ref mit Inhalt", obwohl in Wahrheit ein Bereich
     geprueft und fuer irrelevant befunden wurde. Wer das liest, sucht den Fehler
     beim Hook statt beim Anlass. Dieselbe Klasse wie ein Anker, der ins Leere
     zeigt: die Meldung sieht wie ein Befund aus und ist keiner.
     (Fund aus einer internen Erhebung vom 06.09.2026 · Fix vorgezeichnet in Commit 5dadfbb8,
     nur lokal, nie gepusht.) */
  let anlass = { ja: false, grund: 'kein Ref mit Inhalt — der Hook bekam keine prüfbare Zeile' };
  let firefox = { ja: false, grund: 'kein Ref mit Inhalt' };
  for (const zeile of roh.split('\n').filter(Boolean)) {
    const [, lokalSha, , remoteSha] = zeile.split(/\s+/);
    if (/^0+$/.test(lokalSha)) continue;                     // Löschung eines Refs
    const e = anlassEntscheiden(geaenderteDateien(lokalSha, remoteSha));
    if (!anlass.ja) anlass = e.anlass;
    if (!firefox.ja) firefox = e.firefox;
    if (anlass.ja && firefox.ja) break;
  }
  return laeufeFahren(anlass, firefox, { hauptVomRunner, ohneHaupt, nurHaupt });
}

/* ROTE REISEN BEIM NAMEN (17.10.2026). Bis hierher endete ein roter Lauf nur mit „die Cross-Reisen sind rot“, und welche Reise
   rot war, stand irgendwo weiter oben in der Ausgabe von Playwright. Der voreingestellte Start hängt darum den JSON-Bericht an
   (Reporter list,json, Datei über PLAYWRIGHT_JSON_OUTPUT_NAME), liest danach die roten Reisen als „<datei> › <titel>“ und gibt
   sie als `rot` zurück; der Abbruch nennt sie. Unter CI bleiben die Reporter der Konfiguration unberührt. Eine Probe, die ihren
   eigenen Start einsetzt, sieht die Befehlszeile unverändert. Probe: tests/e2e-rot-namen.test.js. */
function roteReisenAus(bericht) {
  const raus = new Set();
  const gehen = (suite, datei) => {
    const d = suite.file || datei;
    for (const s of suite.specs || []) if (s.ok === false) raus.add((s.file || d) + ' › ' + s.title);
    for (const u of suite.suites || []) gehen(u, d);
  };
  for (const s of (bericht && bericht.suites) || []) gehen(s, s.file);
  return [...raus].sort();
}
function mitBericht(befehl, args) {
  if (befehl === 'npx') return [...args, '--reporter=list,json'];
  return args.includes('--') ? [...args, '--reporter=list,json'] : [...args, '--', '--reporter=list,json'];
}
function spawnMitBericht(befehl, args, opts = {}, { innen = spawnSync, env = process.env, keep = null } = {}) {
  if (env.CI) return innen(befehl, args, opts);
  const fs = require('node:fs');
  const ordner = fs.mkdtempSync(require('node:path').join(os.tmpdir(), 'vd-e2e-bericht-'));
  const datei = require('node:path').join(ordner, 'bericht.json');
  try {
    const r = innen(befehl, mitBericht(befehl, args), { ...opts, env: { ...(opts.env || env), PLAYWRIGHT_JSON_OUTPUT_NAME: datei } });
    if (keep && fs.existsSync(datei)) fs.copyFileSync(datei, require('node:path').join(keep, require('node:path').basename(ordner) + '.json'));
    let rot = [];
    try { rot = roteReisenAus(JSON.parse(fs.readFileSync(datei, 'utf8'))); } catch (_) { /* kein Bericht: Abbruch vor den Reisen */ }
    return { ...r, rot };
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
}
const ROT_NAMEN_HOECHSTENS = 15;
function rotZeilen(r) {
  const rot = (r && r.rot) || [];
  if (!rot.length) return '';
  return '\n' + rot.slice(0, ROT_NAMEN_HOECHSTENS).map((n) => '               rot: ' + n).join('\n')
    + (rot.length > ROT_NAMEN_HOECHSTENS ? '\n               … und ' + (rot.length - ROT_NAMEN_HOECHSTENS) + ' weitere' : '');
}

// spawn/bereit/last einsetzbar (04.10.2026): die Probe prüft, WELCHE Läufe starten, ohne einen Browser zu starten.
/* Die Specs nach `--spec` (wiederholbar). */
function specsAusArgv(argv) {
  const specs = [];
  for (let i = 0; i < argv.length; i++) if (argv[i] === '--spec' && argv[i + 1]) specs.push(argv[++i]);
  return specs;
}

function laeufeFahren(anlass, firefox, { hauptVomRunner = false, ohneHaupt = false, nurHaupt = false, lueckenSpecs = [], spawn = spawnMitBericht, bereit = playwrightBereit,
  last = lastMehrfach, zugkopfGrenze = null, existiert = (p) => require('node:fs').existsSync(require('node:path').join(__dirname, '..', p)) } = {}) {
  if (!anlass.ja && !firefox.ja) {
    console.log('[e2e-bereich] kein Anlass — ' + anlass.grund + '. Nicht gefahren.');
    return 0;
  }
  console.log('[e2e-bereich] Anlass: ' + (anlass.ja ? anlass.grund : 'Chromium-Suite: keiner') + (firefox.ja ? ' · Firefox: ' + firefox.grund : ''));

  const pw = bereit();
  if (!pw.ja) {
    console.error('[e2e-bereich] UNGEMESSEN: ' + pw.grund + '. Ungemessen ist nicht grün — ABBRUCH.');
    console.error('              Beheben mit: npx playwright install chromium');
    return 1;
  }

  // Nur in der Landungsvorbereitung (--arbeitsbaum): der nachgeholte Browser-Schritt wartet vorher auf Last <= Grenze und gibt sie
  // hier mit (01.11.2026, Kern-Stufe der Landungsvorbereitung). Der pre-push kennt keine Überschreibung.
  const eigene = Number(zugkopfGrenze);
  const ueberschrieben = Number.isFinite(eigene) && eigene > 0;
  const schranke = ueberschrieben ? eigene : LAST_SCHRANKE;
  const messwerte = last();
  if (messwerte.every((l) => (ueberschrieben ? l > schranke : l >= schranke))) {
    console.error('[e2e-bereich] UNGEMESSEN — nicht rot: die E2E-Suite wurde nicht gefahren, weil');
    console.error('              der Rechner sie gerade nicht tragen kann. KEIN Fehler in diesem Zug.');
    console.error('              Gemessen: ' + messwerte.map((l) => l.toFixed(2)).join(' und ')
      + ' (Ein-Minuten-Last), Schranke ' + schranke + '. Zweimal gemessen,');
    console.error('              damit eine einzelne Spitze die Schranke nicht auslöst.');
    console.error('              ZU TUN: warten, bis die anderen Läufe durch sind, dann erneut pushen.');
    console.error('              Ein E2E-Lauf trägt rund 4,8 zur Last bei (tools/last-waehrend-lauf-messen.js).');
    return AUSGANG_UNGEMESSEN;
  }
  console.log('[e2e-bereich] Systemlast ' + messwerte.map((l) => l.toFixed(2)).join('/')
    + ' — unter der Schranke ' + schranke + ', Lauf beginnt.');

  if (anlass.ja) {
    if (hauptVomRunner) {
      console.log('[e2e-bereich] Hauptlauf vom eigenen Runner für genau diesen Commit gefahren (Beleg) — hier nur die Cross-Reisen (vier Komponenten) …');
    } else if (ohneHaupt) {
      // Eine genannte Spec, die es nicht gibt, ist rot — sie fiele sonst still heraus.
      const fehlt = lueckenSpecs.filter((s) => !existiert(s));
      if (fehlt.length) { console.error('[e2e-bereich] ABBRUCH: genannte Spec fehlt: ' + fehlt.join(', ') + ' — rot, nicht übersprungen.'); return 1; }
      console.log('[e2e-bereich] Hauptlauf getrennt, auf dem eigenen Prüfrechner oder danach (--ohne-haupt) — hier der Rest'
        + (lueckenSpecs.length ? ': ' + lueckenSpecs.length + ' Spec(s) der Hauptkonfiguration, die er nicht fährt, dann' : ':') + ' die Cross-Reisen …');
      if (lueckenSpecs.length) {
        const r = spawn('npx', ['playwright', 'test', ...lueckenSpecs, '--workers=1'], { stdio: 'inherit' });
        if (r.status !== 0) {
          console.error('[e2e-bereich] ABBRUCH: die Specs der Hauptkonfiguration sind rot.' + rotZeilen(r));
          return 1;
        }
      }
    } else {
      const r = spawn('npm', ['run', 'test:e2e'], { stdio: 'inherit' });
      if (r.status !== 0) {
        console.error('[e2e-bereich] ABBRUCH: die E2E-Suite ist rot.' + rotZeilen(r));
        return 1;
      }
      if (nurHaupt) { console.log('[e2e-bereich] Hauptlauf grün (--nur-haupt; den Rest fuhr der Lauf davor).'); return 0; }
      console.log('[e2e-bereich] E2E-Suite grün. Jetzt die Cross-Reisen (vier Komponenten) …');
    }
    const c = spawn('npm', ['run', 'test:e2e:cross', '--', '--workers=1'], { stdio: 'inherit' });
    if (c.status !== 0) {
      console.error('[e2e-bereich] ABBRUCH: die Cross-Reisen sind rot.' + rotZeilen(c));
      return 1;
    }
  }
  if (nurHaupt) { console.log('[e2e-bereich] --nur-haupt: kein Anlass für den Hauptlauf.'); return 0; }
  if (firefox.ja) {
    console.log('[e2e-bereich] Firefox-Proben …');
    const f = spawn('npm', ['run', 'test:e2e:firefox', '--', '--workers=1'], { stdio: 'inherit' });
    if (f.status !== 0) {
      console.error('[e2e-bereich] ABBRUCH: die Firefox-Proben sind rot — oder das Firefox-Binary fehlt (kein Überspringen).' + rotZeilen(f));
      console.error('              Beheben mit: npx playwright install firefox  (oder node tools/arbeitsbaum-einsatzbereit-machen.js)');
      return 1;
    }
    console.log('[e2e-bereich] Speichern in drei Browsern …');
    const d = spawn('npm', ['run', 'test:e2e:drei-browser', '--', '--workers=1'], { stdio: 'inherit' });
    if (d.status !== 0) {
      console.error('[e2e-bereich] ABBRUCH: Speichern in drei Browsern ist rot — oder ein Browser-Binary fehlt (kein Überspringen).' + rotZeilen(d));
      console.error('              Beheben mit: npx playwright install chromium firefox webkit');
      return 1;
    }
  }
  console.log('[e2e-bereich] OK — alle angestoßenen Läufe grün.');
  return 0;
}

module.exports = { main, teilungLesen, dreiBrowserTraeger, erzeugnisTraeger, DEMO_SZENARIEN_PFADE, roteReisenAus, mitBericht, spawnMitBericht, rotZeilen, specsAusArgv, oberflaechenMitProbe, anlassGegeben, OBERFLAECHE_AM_KOPF, anlassEntscheiden, geaenderteDateien, geaenderteDateienArbeitsbaum, laeufeFahren, lastMehrfach, LAST_SCHRANKE, AUSGANG_UNGEMESSEN, LAST_MESSUNGEN, E2E_PFAD, E2E_CROSS_PFAD, E2E_FIREFOX_PFAD, firefoxAnlassGegeben };

if (require.main === module) process.exit(main());
