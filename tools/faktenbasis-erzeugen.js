#!/usr/bin/env node
'use strict';
require('./lib/schalter-pruefen.js').schalterPruefen(module);   // --help und unbekannte Schalter halten an, bevor etwas läuft (22.10.2026)
/* ════════════════════════════════════════════════════════════════════════════
   faktenbasis-erzeugen.js — „Die Faktenbasis — und STANDARDS.md als
   erstes Dokument" (13.08.2026), Zug 1.
   ────────────────────────────────────────────────────────────────────────────
   Anlass: das Audit vom 13.08. fand 26 von 34 geprüften Zitaten in STANDARDS.md/
   INTEROPERABILITY.md falsch — u. a. fünf ADR-Nummern, die auf themenfremde ADRs
   zeigten. Ein von Hand gepflegtes Nachweisdokument verfällt genau so. Diese
   Datei wird ERZEUGT, nicht geschrieben: jede Zahl/jeder Name kommt aus dem
   geladenen Kern (`tests/load-kern.js`) oder direkt aus `vivodepot.html`/
   `docs/adr/*.md` — nie aus einem Kommentar, nie aus dem Gedächtnis.

   STANDARD-BELEGE SIND MECHANISCH, NICHT HANDKURATIERT: für jeden Export-
   Erzeuger wird dessen tatsächlicher Funktionskörper (`fn.toString()`) nach
   Versions-/Profil-Literalen durchsucht (VERSION:-Zeilen für vCard/iCalendar,
   FHIR-`StructureDefinition`-Profil-URLs, SD-JWT `vct`-Kennungen). Was dort
   nicht auftaucht, wird als „kein Versions-/Profil-Marker im Code gefunden"
   ausgewiesen — nicht erfunden.

   `--check`: schreibt nichts, meldet Drift (Exit 1) — für den Wächter/Hook.
   Ohne Flag: schreibt `docs/faktenbasis.md` neu, mit Erzeugungsdatum + Commit.

   `--ausgabe <pfad>`: schreibt/prüft dort statt `docs/faktenbasis.md` — stehende Regel „Prüf-
   werkzeuge nehmen den zu prüfenden Gegenstand als Argument". Für die eigene Testsuite: ein
   Rot-Beweis auf einer Temp-Datei mutiert nicht die committete docs/faktenbasis.md, die eine
   parallel laufende zweite Testdatei im selben Suite-Lauf gleichzeitig lesen könnte.

   `--ohne-suite` (07.09.2026, „der vierte Träger"): schreibt wie ohne Flag,
   überspringt aber den ~50s-`node --test`-Lauf, der die Suite-Zahl mißt — der einzige teure
   Teil dieser Datei, drei Vergessens-Vorfälle an einem Vormittag. Die Suite-Zahl wird dabei
   NICHT geraten und NICHT auf Null gesetzt: die bestehende Zeile aus der aktuellen `AUSGABE`-
   Datei wird wörtlich übernommen (s. `main()`). Bricht ab, wenn die Datei noch gar nicht
   existiert oder keine Suite-Zeile trägt — ein erster Lauf braucht einmal den echten, teuren
   Weg (ohne `--ohne-suite`), danach trägt jede Fortschreibung die zuletzt gemessene Zahl
   weiter. `npm run ableitungen:build` (`tools/ableitungen-build.js`) nutzt diesen Modus für
   alle vier Träger in einem Befehl.
   DIE FORTGESCHRIEBENE ZAHL SAGT, DASS SIE FORTGESCHRIEBEN IST (06.10.2026, Befund FAKTENBASIS-SUITE-ZAHL-
   FORTGESCHRIEBEN): bis hierher trug die übernommene Zeile weiter „echter Lauf `node --test`“ — die Zahl 12034 stand
   vom 27.09. an unverändert da und las sich wie heute gemessen, bis auf eine öffentliche Seite. Ein echter Lauf
   schreibt jetzt Datum und Stand in die Zeile; `--ohne-suite` schreibt KEINE Zahl, sondern „nicht neu gemessen (letzte
   Messung <Datum>, <Stand>)“ (`suiteZeileFortschreiben`; Wort TOP: weglassen statt einschränken, die Datei geht hinaus).
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { cssQuelle } = require('./lib/kern-mit-erscheinungsbild.js');   // v894: CSS aus „Gerüst + heute"
const { execSync, execFileSync } = require('node:child_process');
const { ohneGitUmgebung } = require('./lib/ohne-git-umgebung.js');
const { mechanicSource } = require('./lib/format-code.js');
const { modulPfad } = require('./lib/inhalt-modul-text.js');
const { suiteDateien } = require('../scripts/suite-dateien-kern.js');
const { heuteLokal } = require('../scripts/build-datum-kern.js');
const { mitTestLauf } = require('./lib/test-lauf.js');   // eigenes TMPDIR je Testlauf (Befund TEMP-RESTE-WIEDER)
const { testParallel } = require('./lib/test-parallel.js');   // dieselbe Parallelgrenze wie die Suite (Befund FAKTENBASIS-OHNE-PARALLELGRENZE)

const REPO = path.join(__dirname, '..');
const CHECK = process.argv.includes('--check');
const OHNE_SUITE = process.argv.includes('--ohne-suite');
const AUSGABE_ARG_INDEX = process.argv.indexOf('--ausgabe');
const AUSGABE = AUSGABE_ARG_INDEX !== -1 ? path.resolve(process.argv[AUSGABE_ARG_INDEX + 1]) : path.join(REPO, 'docs', 'faktenbasis.md');

/* Der Commit, gegen den diese Zahlen gemessen wurden — MIT der Angabe, ob er ueberhaupt
   auffindbar bleibt. `git rev-parse HEAD` liefert den Arbeitsstand; wird der spaeter rebast,
   zeigt die Zeile ins Leere (gefunden 16.09.2026: `ebbc319a` stand in docs/faktenbasis.md und lag
   auf keinem Remote-Zweig). Ein Verweis, dem niemand folgen kann, ist schlimmer als keiner: er
   sieht aus wie ein Weg zum Nachsehen. Darum sagt die Zeile jetzt dazu, dass der Stand noch
   nicht gepusht ist — nach dem Landen schreibt der naechste Lauf den gelandeten Commit. */
/* 04.10.2026 (Befund ERZEUGNIS-STEMPEL-ARBEITSSTAND): das frühere Etikett „(Arbeitsstand, noch nicht gepusht)“ hinter einem
   Hash wurde mit dem Push falsch und blieb stehen. Gestempelt wird darum nur ein Hash, der zur Erzeugungszeit von
   origin/u2-kanon erreichbar ist („Stand Kanon“) — ein Prüfzweig zählt nicht, er wird gelöscht. Sonst kein Hash.
   Die Probe dazu (Erzeugnis-Stempel) läuft drinnen, neben den Stand-Dokumenten.
   08.11.2026: Am Zugkopf ist HEAD vor dem Push nie erreichbar, darum trugen die Köpfe v1045 bis v1048 keinen Hash. Jetzt steht
   dort die Basis aus dem Kanon („Basis Kanon“): Sie bleibt auffindbar und sagt nur, worauf der Stand aufsetzt. */
function gitOptionen(repo, stdio) { return { cwd: repo, env: ohneGitUmgebung(), stdio }; }

function vonKanonErreichbar(hash, repo = REPO) {
  try {
    execSync('git merge-base --is-ancestor ' + hash + ' origin/u2-kanon', gitOptionen(repo, 'ignore'));
    return true;
  } catch (_) { return false; }
}

function basisKanon(repo = REPO) {
  const lesen = (befehl) => execSync(befehl, gitOptionen(repo, ['ignore', 'pipe', 'ignore'])).toString().trim();
  try { return lesen('git rev-parse --short ' + lesen('git merge-base HEAD origin/u2-kanon')); }
  catch (_) { return null; }
}

function commitHash(repo = REPO) {
  let hash;
  try { hash = execSync('git rev-parse --short HEAD', gitOptionen(repo, ['ignore', 'pipe', 'ignore'])).toString().trim(); }
  catch (_) { return '(kein Git-Commit ermittelbar)'; }
  if (vonKanonErreichbar(hash, repo)) return hash + ' (Stand Kanon)';
  const basis = basisKanon(repo);
  return basis ? basis + ' (Basis Kanon)' : '(Arbeitsstand, ohne Hash)';
}

/* Belege in einem Quelltext: VERSION:-Zeilen, FHIR-Profil-URLs, vct, resourceType. Eine Profil-URL wird mit ihrer Fassung
   gelesen, wenn sie eine trägt (`…/StructureDefinition/X|1.0.0`). */
function _belegeImText(src, belege) {
  for (const m of src.matchAll(/VERSION:([\d.]+)/g)) belege.add('VERSION:' + m[1]);
  for (const m of src.matchAll(/https?:\/\/[\w.-]+\/fhir\/[^\s'"]*StructureDefinition\/[\w-]+/g)) belege.add(m[0]);
  for (const m of src.matchAll(/vct:\s*['"]([^'"]+)['"]/g)) belege.add('vct:' + m[1]);
  for (const m of src.matchAll(/resourceType:\s*['"]([^'"]+)['"]/g)) belege.add('resourceType:' + m[1]);
}

function versionsBelegeImText(src) { const belege = new Set(); _belegeImText(src, belege); return [...belege]; }

/* Der Wert einer Konstante des Kerns: ihr Literal, sonst das Feld des Inhalts-Moduls, aus dem der Kern sie liest
   (`const X = MODUL.feld`, `const MODUL = …inhaltAusModul('<kennung>', …)`, seit 23.12.2026). Nicht auflösbar: null, nichts erfunden. */
function _konstanteAufloesen(name, html) {
  const literal = html.match(new RegExp('const ' + name + '\\s*=\\s*["\']([^"\']+)["\']'));
  if (literal) return literal[1];
  const ausModul = html.match(new RegExp('const ' + name + '\\s*=\\s*([A-Za-z_]\\w*)\\.(\\w+)\\b'));
  const quelle = ausModul && html.match(new RegExp('const ' + ausModul[1] + "\\s*=[^\\n]*\\binhaltAusModul\\('([a-z0-9-]+)'"));
  if (!quelle) return null;
  const datei = path.join(REPO, 'tools', 'inhalt-module', quelle[1] + '-inhalt-modul.json');
  if (!fs.existsSync(datei)) return null;
  const wert = (JSON.parse(fs.readFileSync(datei, 'utf8')).eintraege || {})[ausModul[2]];
  return typeof wert === 'string' && wert ? wert : null;
}

/* 18.12.2026: Die Belege eines Erzeugers stehen nicht immer in seinem eigenen Körper. Mit `kontext` ({ V, html }) liest der
   Detektor darum zusätzlich in den Funktionen, die der Erzeuger direkt aufruft (eine Ebene), und im eigenen Körper
   · die Inhalte der Terminologie-Module, die eine dieser Funktionen über `TERMINOLOGY.<schlüssel>` liest (die KBV-Profile
     samt Fassung stehen im Modul, nicht im Kern), mit jeder dort genannten Profil-URL, auch ohne `/fhir/` im Pfad,
   · den Bezugsdatensatz und den Bezugsstand einer Ausgabe (`bezugsdatensatz: '…'`, `bezugsstand: KONSTANTE`; die Konstante
     wird im Kern aufgelöst, oder im Inhalts-Modul, aus dem der Kern sie liest).
   Die allgemeinen Muster (VERSION:, Profil-URL mit `/fhir/`, vct, resourceType) gelten wie bisher nur für den eigenen Körper.
   Ohne `kontext` bleibt es beim eigenen Körper wie bisher. Probe: tests/faktenbasis-erzeugen.test.js [Versions-Belege·Module]. */
function _profileAusBegriffen(modul) {
  return [...new Set([...JSON.stringify(modul || {}).matchAll(/https?:\/\/[\w.-]+\/(?:[^\s'"|]*\/)?StructureDefinition\/[\w-]+(?:\|[\d.]+)?/g)].map((u) => u[0]))];
}
function versionsBelegeAusFunktion(fn, kontext) {
  if (typeof fn !== 'function') return [];
  const belege = new Set();
  const quellen = [fn.toString()];
  const V = kontext && kontext.V;
  if (V) {
    const gesehen = new Set();
    for (const m of quellen[0].matchAll(/(?<![\w.])([A-Za-z_]\w*)\s*\(/g)) {
      const name = m[1];
      if (gesehen.has(name) || typeof V[name] !== 'function' || V[name] === fn) continue;
      gesehen.add(name);
      quellen.push(V[name].toString());
    }
  }
  _belegeImText(quellen[0], belege);   // die allgemeinen Muster nur im eigenen Körper: was eine Hilfsfunktion sonst noch kennt, steht nicht sicher in der Ausgabe
  for (const src of quellen) {
    for (const m of src.matchAll(/bezugsdatensatz:\s*['"]([^'"]+)['"]/g)) belege.add('bezugsdatensatz:' + m[1]);
    if (kontext && typeof kontext.html === 'string') {
      for (const m of src.matchAll(/bezugsstand:\s*([A-Z][A-Z0-9_]+)/g)) {
        const wert = _konstanteAufloesen(m[1], kontext.html);
        if (wert) belege.add('bezugsstand:' + wert);
      }
    }
    if (V && V.TERMINOLOGY) {
      for (const m of src.matchAll(/TERMINOLOGY\.([A-Za-z_]\w*)/g)) {
        const modul = V.TERMINOLOGY[m[1]];
        if (!modul) continue;
        for (const u of _profileAusBegriffen(modul)) belege.add(u);
      }
    }
  }
  return [...belege];
}

// Erzeugerfunktions-NAME aus der lebenden `baue`-Closure lesen (nicht aus dem Registry-Text) —
// `def.baue.toString()` liefert z. B. "(opt) => vcardMenschen(opt)"; der aufgerufene Bezeichner
// ist der Erzeuger. Trifft das Muster nicht (komplexere Closure), bleibt der rohe Quelltext stehen.
function erzeugerName(baueFn) {
  const src = (baueFn || '').toString();
  const m = src.match(/=>\s*([A-Za-zÄÖÜäöüß_][\w]*)\s*\(/);
  return m ? m[1] : src.replace(/\s+/g, ' ').slice(0, 60);
}

// Import-Parser sind KEINE einfachen Wrapper wie `baue` — der Funktionskörper parst erst den
// Rohtext und mappt danach auf Felder (z. B. "(text) => { const o = _jsonParse(text); return
// { felder: _fhirIpsFelder(o) }; }"). Der eigentliche Parser ist die erste Funktion, die MIT
// `text` als Argument aufgerufen wird — jeder Import-Parser folgt dieser Konvention.
function importErzeugerName(parseFn) {
  if (typeof parseFn !== 'function') return '(kein Parser hinterlegt)';
  const src = parseFn.toString();
  const m = src.match(/([A-Za-zÄÖÜäöüß_][\w]*)\(text\)/);
  if (m) return m[1];
  const teil = src.match(/\b([A-Z][A-Z_]*_FUNCTIONS\.\w+)\(text\b/);   // eine Quelldatei, im Kern unter diesem Namen eingesetzt
  if (teil) return teil[1];
  if (/^\(\)\s*=>\s*null\s*$/.test(src.trim())) return '(kein Import-Pfad — Funktion liefert stets null)';
  return src.replace(/\s+/g, ' ').slice(0, 60);
}

// NACHTRAG (07.09.2026, Fund von `51` beim Poster-Bau): `importErzeugerName` mißt AUSSCHLIESSLICH
// an `parse` entlang — für zwei registrierte Formate ist das irreführend, nicht nur ungenau, weil ein
// echter Import-WEG existiert, den ein anderes Feld trägt, nicht `parse`:
//   `autoritativDoc: true` (heute nur `fhir-lab`) — `parse` liefert bewusst `() => null` (reine
//   Absicherung, falls je regulär aufgerufen); der eigentliche Import läuft über den ABLAGE-Zweig
//   `flowImportAutoritativ`, ausgelöst durch `def.autoritativDoc` selbst (vivodepot.html, zwei
//   Aufrufer). Der Import legt ab, statt Felder zu ziehen — er FINDET trotzdem statt.
//   `felderAusClaims` (heute nur `provider-credential`, `fachpfad: true`) — trägt GAR KEIN `parse`-
//   Feld, sondern eine eigene Funktion mit demselben Zweck (geprüfte Nutzlast auf Felder abbilden,
//   s. `def.felderAusClaims(nutzlast)`-Aufruf im Kern). `importErzeugerName(undefined)` meldete bislang
//   "(kein Parser hinterlegt)" — dieselbe Verwechslung von „anderer Name" mit „keiner da".
// `importErzeugerName` selbst bleibt unverändert (eigene, geprüfte Ein-Funktions-Kontrakt, s.
// tests/faktenbasis-erzeugen.test.js) — diese Funktion davor geschaltet, mit dem GANZEN `def`, nicht
// nur `def.parse`, damit beide Wege VOR der "kein Import-Pfad/kein Parser"-Behauptung geprüft werden.
function importWegBeschreiben(def) {
  if (typeof def.felderAusClaims === 'function') {
    return 'felderAusClaims (fachpfad — kein `parse`, geprüfte Nutzlast wird direkt auf Felder abgebildet, s. Kommentar in vivodepot.html)';
  }
  if (def.autoritativDoc && typeof def.parse === 'function' && /^\(\)\s*=>\s*null\s*$/.test(def.parse.toString().trim())) {
    return 'flowImportAutoritativ (autoritativDoc — Ablage-Zweig statt Feld-Vorschau; `parse` liefert bewusst null, reine Absicherung)';
  }
  return importErzeugerName(def.parse);
}

// A reader with settings from the module (`parts` of a format file): the module names it, the file that carries the name is the producer.
function partSource(id) {
  const file = path.join(REPO, 'tools', 'format-module', id + '-format-modul.json'), folder = path.join(REPO, 'formats');
  if (!fs.existsSync(file) || !fs.existsSync(folder)) return null;
  const parse = (JSON.parse(fs.readFileSync(file, 'utf8')).import || {}).parse;
  if (!parse || !parse.mit) return null;
  const found = fs.readdirSync(folder).filter((n) => n.endsWith('.js')).sort().find((n) => fs.readFileSync(path.join(folder, n), 'utf8').includes("'" + parse.wandler + "'"));
  return found ? 'formats/' + found + ' parse' : null;
}
/* 23.12.2026: Ein Format, das der Kern nur nach den Angaben seines Moduls liest oder schreibt, hat keine eigene Funktion. Als Erzeuger steht
   dann der Baustein mit dem Modul; die Belege einer Ausgabe kommen aus der Hülle des Moduls. */
const ANGABEN_BAUSTEINE = Object.freeze(['angaben-lesen.parse@1', 'angaben-schreiben.baue@1']);
function modulAngaben(id, istImport, html) {
  const mod = require('./lib/format-module-lesen.js').formatModuleLesen(html).find((x) => x.format === id);
  const teil = mod && (istImport ? mod.import && mod.import.parse : mod.export && mod.export.baue);
  return teil && ANGABEN_BAUSTEINE.includes(teil.wandler) ? teil : null;
}
function belegeAusHuelle(mit) {
  const h = (mit && mit.huelle) || {};
  const aus = [];
  if (typeof h.vct === 'string') aus.push('vct:' + h.vct);
  if (typeof h.bezugsdatensatz === 'string') aus.push('bezugsdatensatz:' + h.bezugsdatensatz);
  if (h.bezugsstand && h.bezugsstand.aus === 'bezugsstand') {
    const w = JSON.parse(fs.readFileSync(modulPfad(path.join(REPO, 'tools', 'inhalt-module'), h.bezugsstand.tabelle), 'utf8')).eintraege.stand;
    if (w) aus.push('bezugsstand:' + w);
  }
  return aus;
}

/* The source of a function in a format file with every function of that file it reaches, however deep (24.12.2026): the IPS writes its
   devices and its provenance two calls below `build`. Only functions declared in the file count. */
function reachedSource(text, name) {
  const blocks = new Map();
  for (const m of text.matchAll(/^  function (\w+)\([\s\S]*?^  \}$/gm)) blocks.set(m[1], m[0]);
  for (const m of text.matchAll(/^  const (\w+) = (?:\([^\n]*\)|\w+) =>[\s\S]*?;$/gm)) blocks.set(m[1], m[0]);
  const reached = new Set(), open = [name];
  while (open.length) {
    const n = open.pop();
    if (reached.has(n) || !blocks.has(n)) continue;
    reached.add(n);
    for (const m of blocks.get(n).matchAll(/(?<![\w.'])([A-Za-z_]\w*)\b/g)) if (blocks.has(m[1])) open.push(m[1]);
  }
  return [...reached].map((n) => blocks.get(n)).join('\n');
}
function resourcesInTemplate(vorlage) {
  return [...new Set([...JSON.stringify(vorlage || {}).matchAll(/"resourceType":"(\w+)"/g)].map((m) => 'resourceType:' + m[1]))];
}

function formatEintrag(V, def, istImport, kontext) {
  // The code of a format may live in formats/ (U2-ADR-146, addendum 2026-12-23); then the file and its function are the producer.
  const ausDatei = mechanicSource(V, istImport ? def.parse : def.baue, REPO);
  // Or the format module carries a template (`documents` or `bundle` in format-angaben); then its terms name the profiles.
  const vorlage = (!istImport && typeof V.formatAngaben === 'function' && (V.formatAngaben(def.id).documents || V.formatAngaben(def.id).bundle)) || null;
  const html = (kontext && kontext.html) || '';
  const angaben = modulAngaben(def.id, istImport, html);
  const erzeuger = vorlage ? (V.formatAngaben(def.id).documents ? 'formatDocuments' : 'formatBundle') : ausDatei ? ausDatei.file + ' ' + ausDatei.name : angaben ? angaben.wandler + ' (Modul ' + def.id + ')' : istImport ? partSource(def.id) || importWegBeschreiben(def) : erzeugerName(def.baue);
  const fn = istImport ? (def.parse || null) : (V[erzeuger] || null);
  return {
    id: def.id,
    erzeuger,
    mime: def.mime || null,
    endung: def.endung || null,
    sektor: def.sektor || null,
    kategorie: def.kategorie || null,
    nurExport: !!def.nurExport,
    nurImport: !!def.nurImport,
    ohneAuswahl: !!def.ohneAuswahl,
    versionsBelege: vorlage ? [...resourcesInTemplate(vorlage.vorlage), ..._profileAusBegriffen((V.TERMINOLOGY || {})[vorlage.terms])] : ausDatei ? versionsBelegeImText(ausDatei.source + '\n' + ausDatei.helpers + (istImport ? '' : '\n' + reachedSource(fs.readFileSync(path.join(REPO, ausDatei.file), 'utf8'), ausDatei.name))) : angaben ? belegeAusHuelle(angaben.mit) : versionsBelegeAusFunktion(fn, istImport ? undefined : kontext),
  };
}

function zaehleFelder(sektor) {
  let felder = 0, unterfelder = 0;
  for (const sek of sektor.sektionen || []) {
    for (const f of sek.felder || []) {
      felder++;
      if (Array.isArray(f.unterFelder)) unterfelder += f.unterFelder.length;
    }
  }
  return { felder, unterfelder };
}

// Die Nummer kommt aus dem DATEINAMEN, nicht aus der ersten Zeile — der Bestand trennt Nummer
// und Titel mit drei verschiedenen Zeichen (":", "·", "—"), teils mit "-Nachtrag"-Suffix an der
// Nummer selbst. Der Dateiname ist der stabile Anker; der Titel wird davon befreit, egal welcher
// Trenner benutzt wurde. Nur Dateien, deren NAME ein "U2-ADR-<Zahl>" trägt, zählen als ADR — das
// schließt README.md automatisch aus, ohne sie namentlich zu nennen. (Die frühere U2-INDEX-Datei
// traf dasselbe Muster nie und ist seit 15.08.2026 ohnehin kein Bewohner von docs/adr/ mehr.)
function adrRegister(ordner = path.join(REPO, 'docs', 'adr')) {
  const dateien = fs.readdirSync(ordner).filter((f) => f.endsWith('.md') && /U2-ADR-\d+/.test(f));
  const eintraege = [];
  for (const datei of dateien) {
    const text = fs.readFileSync(path.join(ordner, datei), 'utf8');
    const erstZeile = (text.split('\n', 1)[0] || '').trim();
    const nummerAusDatei = (datei.match(/U2-ADR-(\d+)/) || [])[1];
    const nummer = 'U2-ADR-' + nummerAusDatei;
    let titel = erstZeile.replace(/^#\s*/, '');
    titel = titel.replace(/^U2-ADR-\d+(-Nachtrag)?\s*[:·—]\s*/i, '');
    if (!titel) titel = '(kein Titel in erster Zeile — ' + datei + ')';
    eintraege.push({ nummer, titel, datei });
  }
  eintraege.sort((a, b) => {
    const na = parseInt((a.nummer.match(/\d+/) || ['0'])[0], 10);
    const nb = parseInt((b.nummer.match(/\d+/) || ['0'])[0], 10);
    if (na !== nb) return na - nb;
    return a.datei.localeCompare(b.datei);
  });
  return eintraege;
}

function pruefebeneZahlen(htmlText, { mitSuite = false } = {}) {
  // Suite-Zahl: NICHT mechanisch gezählt — ein mechanischer `test(`-Zähler über tests/*.test.js
  // ergab beim ersten Lauf 3539, der echte Lauf 3649 (Differenz 110). Grund: einzelne Dateien
  // erzeugen mehrere Tests pro Schleifendurchlauf aus EINEM `test(`-Aufruf im Quelltext (z. B.
  // tests/s4-begriffsliste-wortlaut.test.js). Ein Zähler, der genau die Zahl liefert, an der die
  // fünf falschen ADR-Zitate gescheitert sind, darf selbst nicht mechanisch-falsch sein — darum
  // hier der ECHTE `node --test`-Lauf (~50 s), dessen TAP-Summenzeile geparst wird.
  //
  // NICHT in --check: dieses Werkzeug hat einen eigenen Test (tests/faktenbasis-aktualitaet.
  // test.js), der TEIL der Suite ist, die hier gestartet würde — ein echter Lauf während --check
  // riefe sich selbst rekursiv auf (jeder verschachtelte Lauf enthält wieder den --check-Test).
  // Darum bleibt suiteZahl in --check unermittelt; main() nimmt die Suite-Zeile deshalb aus dem
  // Drift-Vergleich aus, genau wie Erzeugungsdatum und Commit. Nur ein echter, freistehender Lauf
  // (`node tools/faktenbasis-erzeugen.js`, ohne --check) schreibt die Zahl in die Datei.
  let suiteZahl = null;
  let suiteHinweis = null;
  if (CHECK) {
    suiteHinweis = 'in --check nicht ermittelt (Rekursionsschutz, s. Kommentar in tools/faktenbasis-erzeugen.js)';
  } else if (OHNE_SUITE) {
    // Vor der `--ausgabe`-Abfrage geprüft: `--ohne-suite` ist eine explizite Anweisung, die auch
    // dann gilt, wenn zugleich `--ausgabe` gesetzt ist (s. tests/faktenbasis-ohne-suite.test.js).
    // Der Platzhalter hier verlässt diese Funktion nie unverändert — main() ersetzt die Zeile
    // durch die bestehende aus der aktuellen Datei, oder bricht ab, wenn keine da ist.
    suiteHinweis = 'in --ohne-suite nicht neu gemessen — bestehende Zeile wird übernommen, s. main()';
  } else if (AUSGABE_ARG_INDEX !== -1) {
    // `--ausgabe` gesetzt heißt: die eigene Testsuite ruft hier auf (s. Kommentar oben an der
    // Definition von AUSGABE) — der ~50s-Lauf träfe nur die Geschwindigkeit der Suite selbst,
    // nicht die Richtigkeit des Prüfmechanismus, den diese Läufe belegen sollen.
    suiteHinweis = 'in Testläufen (--ausgabe gesetzt) nicht ermittelt, s. Kommentar';
  } else if (!mitSuite) {
    // Befund FAKTENBASIS-STARTET-SUITE (26.09.2026): wer erzeugeFaktenbasis() als Bibliothek rief, um eine
    // billige Zahl zu lesen (etwa die E2E-Zahl), startete hier unbemerkt eine volle Suite, ohne Suite-Platz;
    // eine Sitzung trieb damit vier Suiten auf die Maschine. Gemessen wird nur noch, wenn der Aufrufer es
    // ausdrücklich verlangt: das Hauptprogramm, und das holt vorher einen Platz (s. main()).
    suiteHinweis = 'als Bibliothek aufgerufen nicht ermittelt — gemessen wird nur im Hauptprogramm, mit Suite-Platz';
  } else {
    // U2-ADR-228: explizite Dateiliste aus `git ls-files`, nicht Nodes eigene
    // Muster-Suche — sonst zählt ein gitignorierter, nie committeter Testfund
    // im Arbeitsbaum mit, den ein frischer Checkout nicht kennt (s. ADR).
    const dateien = suiteDateien(REPO);
    try {
      const out = mitTestLauf((env) => execFileSync('node', ['--no-sparkplug', '--test-concurrency=' + testParallel(), '--test', ...dateien], { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env }));
      const m = out.match(/^ℹ tests (\d+)$/m);
      if (m) suiteZahl = parseInt(m[1], 10); else suiteHinweis = 'Lauf ausgeführt, aber Summenzeile nicht gefunden';
    } catch (e) {
      const out = (e.stdout || '').toString();
      const m = out.match(/^ℹ tests (\d+)$/m);
      if (m) suiteZahl = parseInt(m[1], 10); else suiteHinweis = 'Lauf fehlgeschlagen, nicht ermittelbar';
    }
  }
  let e2eZahl = 0;
  let e2eSchleifenZuwachs = 0;
  const { dateiZaehlen } = require(path.join(REPO, 'tools', 'lib', 'e2e-schleifen-zaehlen.js'));
  const e2eDir = path.join(REPO, 'tests', 'e2e');
  // U2-ADR-372 (08.09.2026): eine Schleife kann auch über einen BENANNTEN Import laufen statt
  // über ein Inline-Array (`for (const p of PRODUKTE)`, keine `[...]`-Literale im Schleifenkopf).
  // Die Länge kommt aus der echten Quelle, nicht aus einer zweiten, hier erfundenen Zahl.
  let produkteLaenge = null;
  try { produkteLaenge = require(path.join(REPO, 'tools', 'lib', 'vier-produkte.js')).PRODUKTE.length; } catch (_) { produkteLaenge = null; }
  if (fs.existsSync(e2eDir)) {
    for (const datei of alleTestDateien(e2eDir, true)) {
      const text = fs.readFileSync(datei, 'utf8');
      // test.fail(...) zählt mit (U2-ADR-222, 02.09.2026, erster Rot-Beweis dieser Form im
      // E2E-Bestand) — Playwright führt ihn genauso aus, nur mit umgekehrter Erwartung.
      e2eZahl += (text.match(/^\s*test(?:\.fail)?\(/gm) || []).length;
      /* A423 (21.08.2026): EIN `test(`-AUFRUF IST NICHT EIN TEST. Vier Aufrufe stehen in
         `for`-Schleifen über zwei CPU-Drosselungen und erzeugen je ZWEI Tests — Playwright
         führt darum 183 aus, wo hier 179 gezählt werden.

         DAS WAR DIE „SCHWANKUNG", DIE A423 GEMELDET HAT, und sie war keine: die Differenz ist
         konstant und erklärbar. Sie wird hier MITGEZÄHLT und in der Zeile ausgewiesen, damit die
         zwei Zahlen nicht als Widerspruch weiterwandern (§7.6 — wer zwei Zahlen nebeneinander
         stellt, sagt, dass beide dasselbe zählen). */
      // Die Schleifen zählt EINE Fassung (tools/lib/e2e-schleifen-zaehlen.js, Befund A423-DESTRUKTURIERTE-SCHLEIFENKOEPFE, 17.10.2026):
      // Werte aus dem Ausdruck nach `of`, verschachtelte Schleifen multipliziert, unbekannte Quellen gemeldet (Probe A423).
      e2eSchleifenZuwachs += dateiZaehlen(text, { verzeichnis: path.dirname(datei), produkteLaenge }).zuwachs;
    }
  }
  let waechterZahl = 0;
  let waechterHinweis = null;
  try {
    const { REGISTER } = require(path.join(REPO, 'tools', 'waechter-register.js'));
    waechterZahl = REGISTER.length;
  } catch (e) {
    // Ein FEHLEN darf kein Wert werden (21.09.2026): ohne node_modules ließ sich das Register nicht laden, der Fehler wurde
    // verschluckt, und die Datei bekam den Wert „nicht ermittelbar". --check meldete dann nur „weicht vom Kern ab" und
    // nannte weder die Zeile noch den Grund. Jetzt bleibt der Grund an der Zeile stehen, und --check trennt sie vom Unterschied.
    waechterZahl = null;
    waechterHinweis = String((e && e.message) || e).split('\n')[0].slice(0, 120);
  }
  return { suiteZahl, suiteHinweis, e2eZahl, e2eSchleifenZuwachs, waechterZahl, waechterHinweis };
}

function alleTestDateien(dir, nurSpec) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'e2e' || nurSpec) out.push(...alleTestDateien(abs, nurSpec)); continue; }
    if (nurSpec ? e.name.endsWith('.spec.js') : e.name.endsWith('.test.js')) out.push(abs);
  }
  return out;
}

/* ── Gestaltung („Faktenbasis-Design", Zug 2, 14.08.2026) ────────────────────────
   Anlass: der Design-System-Abgleich vom 14.08. fand 114 von 185 geprüften Design-Angaben
   abweichend — dasselbe Drift-Muster wie bei STANDARDS.md/INTEROPERABILITY.md, nur beim
   Design-System-Dokument (nicht in diesem Repo). DESIGN_KLASSEN ist eine HANDKURATIERTE
   Namensliste — welche Klassen zu den in Design-System-Abschnitt 6 benannten Komponenten
   gehören, ist keine mechanisch ableitbare Frage (der Dokument-Name UND der Code-Name können
   auseinanderlaufen, genau das ist der `.btn-primary`-Befund). Die WERTE je Name sind es: jede
   Deklaration und jede Verwendungszahl kommt aus dem Stylesheet/Markup selbst, nichts wird
   zugeschrieben oder bewertet. */
const DESIGN_KLASSEN = Object.freeze([
  'btn', 'btn-sek', 'btn-dezent', 'btn-klein', 'btn-notfall', 'btn-mini',
  'karte', 'modal', 'toast', 'banner-stapel', 'topbar', 'sidebar',
  'leer', 'pause-erlaubnis', 'hinweis-box',
]);

// Grenze für einen Klassennamen: weder rechts noch links ein Wort-/Bindestrich-Zeichen, sonst
// verwechselt ".btn" mit ".btn-sek" (Substring-Treffer) — genau der Fehler, den ein einfaches
// `\b`-Wortgrenzen-Regex hätte: "-" ist selbst kein Wortzeichen, \b sähe an "btn|-sek" trotzdem
// eine Grenze und zählte "btn-sek" fälschlich auch als "btn".
function _klassenGrenzeRegex(name, praefix) {
  const sicher = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp((praefix || '') + '(?<![\\w-])' + sicher + '(?![\\w-])', 'g');
}

// Liest je Klassenname (a) jede CSS-Regel, deren Selektor die Klasse nennt, mit ihrer vollen
// Deklaration, und (b) wie oft der Klassenname AUSSERHALB des <style>-Blocks vorkommt (Markup/
// JS-generiertes HTML) — der zweite Wert macht toten Code sichtbar (z. B. `.btn-notfall`,
// U2-ADR-078: Regel vorhanden, Verwendung 0).
function gestaltungsKlassen(htmlText, klassenNamen) {
  /* Anker über die Kennung `id="design-system"`, nicht über die Position (Fund 18.09.2026,
     Rahmen-Schutz-Nachtrag, vierter Fundort derselben Klasse nach Krypto-Block-Wächter und drei
     weiteren Style-Ankern): `<style[^>]*>` traf zuvor JEDES <style>-Element, auch ein
     zusätzliches, das vor dem eigentlichen Design-Stylesheet steht. Fällt kein Element mit
     dieser Kennung, bleibt der alte, ungebundene Treffer als Rückfall — für Fixtures/Proben in
     dieser Datei, die absichtlich ein schlichtes `<style>` ohne Kennung bauen. */
  // v894: aus „Gerüst + heute" — dort stehen Stylesheet und Schutzregeln wieder in EINEM Block; im Gerüst selbst stünde das
  // <style id="schutz-stil"> außerhalb und zählte als Verwendung.
  htmlText = cssQuelle(htmlText);
  const styleMatch = htmlText.match(/<style id="design-system">([\s\S]*?)<\/style>/)
    || htmlText.match(/<style[^>]*>([\s\S]*?)<\/style>/);
  const styleText = styleMatch ? styleMatch[1] : '';
  const ausserhalbStyle = styleMatch
    ? htmlText.slice(0, styleMatch.index) + htmlText.slice(styleMatch.index + styleMatch[0].length)
    : htmlText;
  const regeln = styleText.split('}').map((chunk) => {
    const teile = chunk.split('{');
    if (teile.length < 2) return null;
    return { selektoren: teile[0].trim(), deklaration: teile.slice(1).join('{').trim() };
  }).filter(Boolean);

  return klassenNamen.map((name) => {
    // Frisches Regex-Objekt JE PRÜFUNG, nicht wiederverwendet — ein einzelnes /g-Regex verschiebt
    // seinen `lastIndex` bei jedem .test()-Aufruf und würde bei mehreren Selektoren abwechselnd
    // Treffer verpassen (klassischer Stateful-Regex-Fehler, hier real aufgetreten: „.btn:hover"
    // fand nur die erste von zwei echten Regeln, bis dieser Kommentar den Fund festhielt).
    const treffer = regeln.filter((r) => _klassenGrenzeRegex(name, '\\.').test(r.selektoren));
    const deklarationen = treffer.map((r) =>
      r.selektoren.replace(/\s+/g, ' ') + ' { ' + r.deklaration.replace(/\s+/g, ' ') + ' }');
    const verwendungAusserhalbStyle = (ausserhalbStyle.match(_klassenGrenzeRegex(name)) || []).length;
    return { klasse: '.' + name, regelnGefunden: treffer.length, deklarationen, verwendungAusserhalbStyle };
  });
}

function kryptoFakten(htmlText) {
  const pbkdf2 = (htmlText.match(/PBKDF2_ITERATIONS\s*=\s*(\d+)/) || [])[1] || null;
  const aesGcm = /AES-256-GCM/.test(htmlText);
  return { pbkdf2Iterationen: pbkdf2, aes256Gcm: aesGcm };
}

function erzeugeFaktenbasis({ mitSuite = false } = {}) {
  const { ladeKern } = require(path.join(REPO, 'tests', 'load-kern.js'));
  const { V } = ladeKern();
  const htmlText = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');

  const exportFormate = V.formatListe('export').map((d) => formatEintrag(V, d, false, { V, html: htmlText }));
  const importFormate = V.formatListe('import').map((d) => formatEintrag(V, d, true, { html: htmlText }));

  const sektoren = Object.values(V.SEKTOR_BY_ID || {});
  let felderGesamt = 0, unterfelderGesamt = 0;
  const sektorZeilen = sektoren.map((s) => {
    const { felder, unterfelder } = zaehleFelder(s);
    felderGesamt += felder; unterfelderGesamt += unterfelder;
    return { id: s.id, label: s.label, felder, unterfelder };
  });

  const anlaesseZahl = Array.isArray(V.ANLAESSE) ? V.ANLAESSE.length : Object.keys(V.ANLAESSE || {}).length;
  const wizardsZahl = Array.isArray(V.WIZARDS) ? V.WIZARDS.length : Object.keys(V.WIZARDS || {}).length;
  const situationenZahl = Array.isArray(V.SITUATIONEN) ? V.SITUATIONEN.length : Object.keys(V.SITUATIONEN || {}).length;

  const adr = adrRegister();
  const pruefebene = pruefebeneZahlen(htmlText, { mitSuite });
  const krypto = kryptoFakten(htmlText);
  const gestaltung = gestaltungsKlassen(htmlText, DESIGN_KLASSEN);

  return {
    erzeugtAm: heuteLokal(),   // Kalendertag in Ortszeit, nicht UTC (22.12.2026, Probe [Faktenbasis·Ortszeit])
    commit: commitHash(),
    exportFormate, importFormate,
    exportFormateZahl: exportFormate.length,
    importFormateZahl: importFormate.length,
    sektoren: sektorZeilen, sektorenZahl: sektoren.length,
    felderGesamt, unterfelderGesamt,
    anlaesseZahl, wizardsZahl, situationenZahl,
    krypto,
    schemaVersion: V.SCHEMA_VERSION_AKTUELL,
    kryptoVersion: V.CRYPTO_VERSION_AKTUELL,
    // Welche Krypto-Versionen der Kern LIEST (11.10.2026): bis hierher nannte die Faktenbasis nur CRYPTO_VERSION_AKTUELL (3),
    // während STANDARDS.md und SOVEREIGNTY.md „3 und 4“ sagten. Gemessen wird die Liste, die das Lade-Gate prüft.
    kryptoVersionenLesbar: Array.from(V.KRYPTO_VERSION_ALLOWLIST || []),
    schalenStand: V.SCHALEN_STAND,
    buildVersion: V.BUILD_VERSION,
    jwsAlgPrimaer: V.JWS_ALG_PRIMAER, jwsAlgFallback: V.JWS_ALG_FALLBACK,
    pruefebene,
    adr, adrZahl: adr.length,
    gestaltung,
  };
}

/* Der Abschnitt „ADR-Register“ als Text, von der Überschrift bis zur letzten Tabellenzeile. Eigene Funktion, damit ein Bau,
   der nur einen Teil der ADRs trägt, den Abschnitt mit demselben Wortlaut aus seinem eigenen Ordner setzen kann. */
function adrRegisterAbschnitt(eintraege) {
  let m = '## ADR-Register (' + eintraege.length + ')\n\n';
  m += '| Nummer | Titel |\n|---|---|\n';
  for (const a of eintraege) m += '| ' + a.nummer + ' | ' + a.titel + ' |\n';
  return m;
}

function formatiereMarkdown(f) {
  let m = '';
  m += '# Faktenbasis — maschinell erzeugt, nicht von Hand gepflegt\n\n';
  m += '**Erzeugt am:** ' + f.erzeugtAm + ' · **Commit:** `' + f.commit + '` · **Werkzeug:** `tools/faktenbasis-erzeugen.js`\n\n';
  m += 'Jede Zahl hier stammt aus dem geladenen Kern (`vivodepot.html` via `tests/load-kern.js`) oder direkt aus dem Quelltext — nicht aus einem Kommentar, nicht aus dem Gedächtnis. Bei Abweichung schlägt `tests/faktenbasis-aktualitaet.test.js` an (`node tools/faktenbasis-erzeugen.js --check`).\n\n';
  m += '---\n\n## Export-Formate (' + f.exportFormateZahl + ')\n\n';
  m += '| Kennung | Erzeuger | MIME | Endung | Sektor | Flags | Versions-/Profil-Belege im Code |\n|---|---|---|---|---|---|---|\n';
  for (const d of f.exportFormate) {
    const flags = [d.nurExport && 'nurExport', d.ohneAuswahl && 'ohneAuswahl'].filter(Boolean).join(', ') || '—';
    const belege = d.versionsBelege.length ? d.versionsBelege.map((b) => '`' + b + '`').join(', ') : 'kein Versions-/Profil-Marker im Code gefunden';
    m += '| `' + d.id + '` | `' + d.erzeuger + '` | ' + (d.mime || '—') + ' | ' + (d.endung || '—') + ' | ' + (d.sektor || '—') + ' | ' + flags + ' | ' + belege + ' |\n';
  }
  m += '\n---\n\n## Import-Formate (' + f.importFormateZahl + ')\n\n';
  m += '| Kennung | Erzeuger | Sektor | Flags | Versions-/Profil-Belege im Code |\n|---|---|---|---|---|\n';
  for (const d of f.importFormate) {
    const flags = [d.nurImport && 'nurImport'].filter(Boolean).join(', ') || '—';
    const belege = d.versionsBelege.length ? d.versionsBelege.map((b) => '`' + b + '`').join(', ') : 'kein Versions-/Profil-Marker im Code gefunden';
    m += '| `' + d.id + '` | `' + d.erzeuger + '` | ' + (d.sektor || '—') + ' | ' + flags + ' | ' + belege + ' |\n';
  }
  m += '\n---\n\n## Sektoren, Felder, Unterfelder\n\n';
  m += '**' + f.sektorenZahl + ' Sektoren, ' + f.felderGesamt + ' Felder, ' + f.unterfelderGesamt + ' Unterfelder gesamt.**\n\n';
  m += '| Sektor | Label | Felder | Unterfelder |\n|---|---|---|---|\n';
  for (const s of f.sektoren) m += '| `' + s.id + '` | ' + s.label + ' | ' + s.felder + ' | ' + s.unterfelder + ' |\n';
  m += '\n**Anlässe:** ' + f.anlaesseZahl + ' · **Assistenten (Wizards):** ' + f.wizardsZahl + ' · **Situationen:** ' + f.situationenZahl + '\n\n';
  m += '---\n\n## Krypto\n\n';
  m += '- PBKDF2-Iterationen: ' + (f.krypto.pbkdf2Iterationen || 'nicht gefunden') + '\n';
  m += '- AES-256-GCM verwendet: ' + (f.krypto.aes256Gcm ? 'ja' : 'nicht gefunden') + '\n';
  m += '- JWS-Signatur primär: ' + f.jwsAlgPrimaer + ' · Fallback: ' + f.jwsAlgFallback + '\n';
  m += '- Krypto-Versionen (lesbar): ' + f.kryptoVersionenLesbar.join(' und ') + '\n\n';
  m += '---\n\n## Prüfebene\n\n';
  m += (f.pruefebene.suiteZahl != null
    ? suiteZeileGemessen(f.pruefebene.suiteZahl, f.erzeugtAm, f.commit)
    : '- Suite (Node-Tests, echter Lauf `node --test`, TAP-Summenzeile): ' + f.pruefebene.suiteHinweis) + '\n';
  m += '- E2E (Playwright): ' + f.pruefebene.e2eZahl + ' `test(`-Aufrufe in `tests/e2e/*.spec.js`'
    + ' + ' + f.pruefebene.e2eSchleifenZuwachs + ' aus Schleifen über CPU-Drosselungen = **'
    + (f.pruefebene.e2eZahl + f.pruefebene.e2eSchleifenZuwachs) + ' Tests je Lauf**'
    // 06.10.2026 (Befund FAKTENBASIS-SUITE-ZAHL-FORTGESCHRIEBEN, dieselbe Klasse): vorher „ausgeführte Tests“ neben „nicht
    // ausgeführt“ — die Zahl ist aus dem Quelltext gezählt, so viele Tests fährt ein Lauf; ausgeführt wurde hier nichts.
    + ' (mechanisch aus dem Quelltext gezählt, kein Lauf — die Differenz ist konstant)\n';
  m += '- Wächter-Register (intern): ' + (f.pruefebene.waechterZahl ?? ('nicht ermittelbar' + (f.pruefebene.waechterHinweis ? ' (' + f.pruefebene.waechterHinweis + ')' : ''))) + '\n';
  m += '- Schema-Version: ' + f.schemaVersion + ' · SCHALEN_STAND: ' + f.schalenStand + ' · Build-Version: ' + f.buildVersion + '\n\n';
  m += '---\n\n' + adrRegisterAbschnitt(f.adr);
  m += '\n---\n\n## Gestaltung (' + f.gestaltung.length + ' Klassen)\n\n';
  /* ÖFFENTLICHE FASSUNG (26.09.2026): diese Datei geht hinaus. Die Spalte „Deklarationen" gab die CSS-Regeln wörtlich aus —
     mit ihren Kommentaren, und die trugen interne Kürzel und Arbeitsvermerke. Öffentlich stehen je Klasse nur Zahlen: Regeln
     und Verwendung. Die Deklarationen bleiben im Datenobjekt (f.gestaltung[].deklarationen) für interne Prüfungen erhalten.
     tests/faktenbasis-oeffentlich.test.js hält fest, dass kein CSS-Kommentar und kein internes Kürzel mehr in der Datei steht. */
  m += 'Handkuratierte Namensliste (`DESIGN_KLASSEN` in `tools/faktenbasis-erzeugen.js`) — welche Klassen zu den Design-System-Komponenten gehören, ist keine mechanisch ableitbare Frage. Regel- und Verwendungszahl je Name sind mechanisch aus `vivodepot.html` gelesen, nicht zugeschrieben.\n\n';
  m += '| Klasse | Regeln im Stylesheet | Verwendung außerhalb des Stylesheets |\n|---|---|---|\n';
  for (const g of f.gestaltung) {
    m += '| `' + g.klasse + '` | ' + g.regelnGefunden + ' | ' + g.verwendungAusserhalbStyle + ' |\n';
  }
  return m;
}

// Zwei Zeilen sind aus dem Drift-Vergleich ausgenommen, nicht weil sie unwichtig wären, sondern
// weil ihre exakte Prüfung ihren eigenen Bau widerlegen würde: Erzeugungsdatum+Commit ändern sich
// bei jedem Lauf per Definition, und die Suite-Zahl wird in --check gar nicht erst ermittelt
// (s. Kommentar in pruefebeneZahlen — ein echter Lauf dort wäre rekursiv). Beide werden auf einen
// festen Platzhalter normalisiert, bevor verglichen wird.
/* Die Suite-Zeile und ihre Herkunft (06.10.2026, Befund FAKTENBASIS-SUITE-ZAHL-FORTGESCHRIEBEN; Wort TOP: weglassen statt
   einschränken). Diese Datei geht öffentlich hinaus — eine Zahl, die nicht in DIESEM Lauf gemessen wurde, steht darum gar nicht
   da, auch nicht mit Etikett. Zwei Formen:
     gemessen          „- Suite (Node-Tests, echter Lauf `node --test` am <Datum>, <Stand>, TAP-Summenzeile): N“
     nicht gemessen    „- Suite (Node-Tests, `node --test`): nicht neu gemessen (letzte Messung <Datum>, <Stand>)“ — OHNE Zahl;
                       wer sie braucht, findet sie im Commit der letzten Messung
   Die Zeile bleibt in beiden Fällen stehen: --check vergleicht sie normalisiert (normalisiertFuerVergleich).
   Ältere Formen, die beim Fortschreiben vorkommen: die Zeile ohne Datum („echter Lauf `node --test`, TAP-Summenzeile): N“) —
   ihre Herkunft kommt aus der Geschichte der Datei; und „…: nicht angegeben“ (Quelle v1.0.919) — Herkunft unbekannt.
   Doppelpunkte bleiben aus der ersten Klammer heraus: Leser nehmen die Zahl hinter dem ersten „):“. */
const SUITE_GEMESSEN = /^- Suite \(Node-Tests, echter Lauf `node --test` am (\d{4}-\d{2}-\d{2}), ([^,]+), TAP-Summenzeile\): (\d+)$/;
const SUITE_NICHT_GEMESSEN = /^- Suite \(Node-Tests, `node --test`\): nicht neu gemessen \(letzte Messung ([^,)]+)(?:, ([^)]+))?\)$/;
const SUITE_ALT = /^- Suite \(Node-Tests, echter Lauf `node --test`, TAP-Summenzeile\): (\d+)$/;
const SUITE_NICHT_ANGEGEBEN = /^- Suite \(Node-Tests, `node --test`\): nicht angegeben$/;
function standOhneKlammer(stand) { return String(stand || 'Arbeitsstand ohne Hash').replace(/[(),:]/g, '').replace(/\s+/g, ' ').trim(); }
function suiteZeileGemessen(zahl, datum, stand) {
  return '- Suite (Node-Tests, echter Lauf `node --test` am ' + datum + ', ' + standOhneKlammer(stand) + ', TAP-Summenzeile): ' + zahl;
}
function suiteZeileNichtGemessen(datum, stand) {
  return '- Suite (Node-Tests, `node --test`): nicht neu gemessen (letzte Messung ' + (datum ? datum + ', ' + standOhneKlammer(stand) : 'unbekannt') + ')';
}
function suiteZeileFortschreiben(zeile, { herkunftSuchen = herkunftAusGeschichte } = {}) {
  let m;
  if (SUITE_NICHT_GEMESSEN.test(zeile)) return zeile;
  if ((m = SUITE_GEMESSEN.exec(zeile))) return suiteZeileNichtGemessen(m[1], m[2]);
  if ((m = SUITE_ALT.exec(zeile))) { const h = herkunftSuchen(m[1]); return h ? suiteZeileNichtGemessen(h.datum, h.hash) : suiteZeileNichtGemessen(null); }
  if (SUITE_NICHT_ANGEGEBEN.test(zeile)) return suiteZeileNichtGemessen(null);
  return null;   // keine erkennbare Suite-Zeile (etwa ein Hinweis aus --check) — der Aufrufer bricht ab, statt zu raten
}
// Der Commit, der die Zahl in docs/faktenbasis.md einführte (der älteste mit dieser Zeile), mit seinem Datum.
function herkunftAusGeschichte(zahl) {
  try {
    const out = execFileSync('git', ['log', '--reverse', '--format=%h %as', '-S', 'TAP-Summenzeile): ' + zahl, '--', 'docs/faktenbasis.md'],
      { cwd: REPO, encoding: 'utf8', env: ohneGitUmgebung(), stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
    const erste = out.split('\n').find(Boolean);
    if (!erste) return null;
    const [hash, datum] = erste.split(' ');
    return { hash, datum };
  } catch (_) { return null; }
}

function normalisiertFuerVergleich(text) {
  return text
    .replace(/\*\*Erzeugt am:\*\* [\d-]+ · \*\*Commit:\*\* `[^`]+`/, '**Erzeugt am:** DATUM · **Commit:** `COMMIT`')
    .replace(/^- Suite \(Node-Tests,.*$/m, '- Suite: ZAHL');
}

// Der BEFUND eines --check-Vergleichs, mit drei Ausgängen statt zwei (Spezifikation §36.1b, 21.09.2026):
//   gleich        die Datei stimmt mit dem Kern überein
//   abweichend    Zeilen unterscheiden sich — der Befund NENNT sie (nurDatei / nurNeu)
//   nicht messbar die Erzeugung konnte eine Angabe nicht ermitteln (`nicht ermittelbar`); das ist ein Ausfall der Messung,
//                 kein Unterschied im Inhalt, und es besteht NICHT — auch dann nicht, wenn die Datei dieselbe Zeile trägt
// Gemessen am 21.09.2026: in einem Arbeitsbaum ohne node_modules war das Wächter-Register nicht ladbar, die Zeile hieß
// „nicht ermittelbar", und --check meldete nur „weicht vom Kern ab", ohne Zeile und ohne Grund. Zwei Achsen mussten einzeln
// ausgeschlossen werden. Wer die Zeile kennt, weiß in einer Zeile, was los ist.
function vergleichsBefund(bisherig, neu) {
  const a = normalisiertFuerVergleich(bisherig);
  const b = normalisiertFuerVergleich(neu);
  const zeilenA = a.split('\n');
  const zeilenB = b.split('\n');
  const ungemessen = zeilenB.filter((z) => /nicht ermittelbar/.test(z));
  const schluessel = ungemessen.map((z) => z.split(': ')[0] + ': ');
  const zaehle = (zeilen) => { const m = new Map(); for (const z of zeilen) m.set(z, (m.get(z) || 0) + 1); return m; };
  const ma = zaehle(zeilenA);
  const mb = zaehle(zeilenB);
  const rest = (von, gegen) => {
    const out = [];
    for (const [z, n] of von) for (let i = 0; i < n - (gegen.get(z) || 0); i++) out.push(z);
    // die ungemessene Zeile steht schon unter „nicht messbar", nicht noch einmal als Unterschied
    return out.filter((z) => !schluessel.some((k) => z.startsWith(k)));
  };
  const nurDatei = rest(ma, mb);
  const nurNeu = rest(mb, ma);
  return { gleich: a === b, ungemessen, nurDatei, nurNeu, nurReihenfolge: a !== b && nurDatei.length === 0 && nurNeu.length === 0 && ungemessen.length === 0 };
}

const MAX_ZEILEN_IM_BEFUND = 8;
const kurz = (z) => (z.length > 200 ? z.slice(0, 197) + '…' : z);

// Der echte Suite-Lauf belegt einen der globalen Suite-Plätze (tools/lib/suite-platz.js) wie jede andere Suite.
// Wer schon einen hält (landung-vorbereiten, ein Hook), vererbt ihn; sonst wird gewartet, nie vorbeigestartet.
function suitePlatzFuerMessung(P = require('./lib/suite-platz.js')) {
  if (CHECK || OHNE_SUITE || AUSGABE_ARG_INDEX !== -1) return null;
  const r = P.platzHolenMitWarten({ name: 'faktenbasis-erzeugen' }, { wartenS: 1800, melden: (x) => console.error('faktenbasis-erzeugen: ' + P.meldungBelegt(x)) });
  if (!r.geholt) { console.error('✗ faktenbasis-erzeugen: kein Suite-Platz frei — nichts gemessen. Oder: --ohne-suite.'); process.exit(1); }
  if (!r.geerbt) process.once('exit', () => P.platzFreigeben());
  return r;
}

function main() {
  suitePlatzFuerMessung();
  const f = erzeugeFaktenbasis({ mitSuite: true });
  let neuerText = formatiereMarkdown(f);
  if (CHECK) {
    if (!fs.existsSync(AUSGABE)) { console.error('✗ faktenbasis-erzeugen --check: docs/faktenbasis.md fehlt.'); process.exit(1); }
    const befund = vergleichsBefund(fs.readFileSync(AUSGABE, 'utf8'), neuerText);
    if (befund.ungemessen.length) {
      console.error('✗ faktenbasis-erzeugen --check: NICHT MESSBAR. Die Erzeugung konnte eine Angabe nicht ermitteln (das ist ein Ausfall der Messung, kein Unterschied im Inhalt, und er besteht nicht):');
      for (const z of befund.ungemessen) console.error('    ' + kurz(z));
      console.error('  Gemessen am 21.09.2026: ohne node_modules ist das Wächter-Register nicht ladbar (npm ci bzw. node_modules verlinken).');
    }
    if (!befund.gleich && (befund.nurDatei.length || befund.nurNeu.length || befund.nurReihenfolge)) {
      console.error('✗ faktenbasis-erzeugen --check: docs/faktenbasis.md weicht vom Kern ab' + (befund.nurReihenfolge ? ' (nur die Reihenfolge der Zeilen, gleicher Bestand).' : ':'));
      const zeigen = (marke, zeilen) => {
        for (const z of zeilen.slice(0, MAX_ZEILEN_IM_BEFUND)) console.error('    ' + marke + ' ' + kurz(z));
        if (zeilen.length > MAX_ZEILEN_IM_BEFUND) console.error('    … und ' + (zeilen.length - MAX_ZEILEN_IM_BEFUND) + ' weitere Zeile(n) ' + marke);
      };
      zeigen('Datei:', befund.nurDatei);
      zeigen('Kern: ', befund.nurNeu);
      // Nennt den BILLIGEN Befehl, nicht den ~50s-Lauf: --check normalisiert die Suite-Zeile
      // ohnehin weg (s. normalisiertFuerVergleich) — der teure Lauf behebt hier nichts, was
      // --ohne-suite nicht auch behebt, kostet aber jedes Mal die volle Suite-Messung. Der
      // Vergessens-Vorfall, der zu diesem Satz führte: die Meldung nannte bislang den teuren Weg.
      console.error('  Beheben mit: node tools/faktenbasis-erzeugen.js --ohne-suite (oder ohne Flag, wenn die Suite-Zahl selbst neu gemessen werden soll)');
    }
    if (befund.ungemessen.length || !befund.gleich) process.exit(1);
    console.log('faktenbasis-erzeugen --check: docs/faktenbasis.md ist aktuell (Suite-Zahl nicht geprüft, s. Kommentar).');
    process.exit(0);
  }
  if (OHNE_SUITE) {
    // Die Suite-Zahl wird NICHT geraten und NICHT auf Null gesetzt („der vierte
    // Träger", 07.09.2026): die bestehende Zeile aus der aktuellen AUSGABE-Datei wird wörtlich
    // übernommen. Kein Bestand, keine Zeile → Abbruch, statt eine erfundene Zahl zu schreiben.
    if (!fs.existsSync(AUSGABE)) {
      console.error('faktenbasis-erzeugen --ohne-suite: ' + AUSGABE + ' existiert noch nicht — keine bestehende '
        + 'Suite-Zahl zum Übernehmen. Einmal ohne --ohne-suite laufen lassen: node tools/faktenbasis-erzeugen.js'
        + (AUSGABE_ARG_INDEX !== -1 ? ' --ausgabe ' + AUSGABE : ''));
      process.exit(1);
    }
    const bestehendeZeile = fs.readFileSync(AUSGABE, 'utf8').match(/^- Suite \(Node-Tests,.*$/m);
    if (!bestehendeZeile) {
      console.error('faktenbasis-erzeugen --ohne-suite: keine Suite-Zeile in ' + AUSGABE + ' gefunden — '
        + 'Abbruch, statt eine geratene Zahl zu schreiben. Einmal ohne --ohne-suite laufen lassen.');
      process.exit(1);
    }
    const fortgeschrieben = suiteZeileFortschreiben(bestehendeZeile[0]);
    if (!fortgeschrieben) {
      console.error('faktenbasis-erzeugen --ohne-suite: die Suite-Zeile in ' + AUSGABE + ' hat keine bekannte Form — '
        + 'Abbruch, statt zu raten. Einmal ohne --ohne-suite laufen lassen.');
      process.exit(1);
    }
    neuerText = neuerText.replace(/^- Suite \(Node-Tests,.*$/m, fortgeschrieben);
  }
  fs.writeFileSync(AUSGABE, neuerText);
  console.log('faktenbasis-erzeugen: docs/faktenbasis.md geschrieben (' + f.exportFormateZahl + ' Export-, ' + f.importFormateZahl + ' Import-Formate, ' + f.adrZahl + ' ADRs).'
    + (OHNE_SUITE ? ' Suite nicht neu gemessen, Zeile ohne Zahl, mit letzter Messung (--ohne-suite).' : ''));
}

if (require.main === module) main();
module.exports = { reachedSource, resourcesInTemplate, belegeAusHuelle,
  commitHash, vonKanonErreichbar, suiteZeileGemessen, suiteZeileNichtGemessen, suiteZeileFortschreiben, herkunftAusGeschichte,
  SUITE_GEMESSEN, SUITE_NICHT_GEMESSEN, SUITE_ALT, SUITE_NICHT_ANGEGEBEN,
  erzeugeFaktenbasis, pruefebeneZahlen, formatiereMarkdown, versionsBelegeAusFunktion, erzeugerName, importErzeugerName,
  importWegBeschreiben, adrRegister, adrRegisterAbschnitt, normalisiertFuerVergleich, vergleichsBefund, gestaltungsKlassen, DESIGN_KLASSEN,
};
