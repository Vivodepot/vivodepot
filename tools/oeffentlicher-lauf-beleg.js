#!/usr/bin/env node
'use strict';
require('./lib/schalter-pruefen.js').schalterPruefen(module);   // --help und unbekannte Schalter halten an, bevor etwas läuft (22.10.2026)
/* ═════════════════════════════════════════════════════════════════
   oeffentlicher-lauf-beleg.js — die öffentliche CI, vorher im öffentlichen Klon gefahren, als Beleg je Baum (05.10.2026)
   ─────────────────────────────────────────────────────────────────
   Am 05.10.2026 war die öffentliche CI (E2E-Reisen) an drei veröffentlichten Ständen rot. Die Proben hingen an Dateien
   und an einer Geschichte, die der öffentliche Stand nicht trägt; vor dem Übertrag hatte niemand sie dort gefahren.

   Dieses Werkzeug fährt im öffentlichen Klon dasselbe wie .github/workflows/e2e.yml — `npm test` und `npm run test:e2e`
   — und schreibt das Ergebnis als Beleg für den Baum von HEAD nach `.git/vd-oeffentlicher-lauf/<baum>.json`, mit den
   Namen der roten Proben. tools/oeffentlich-tag-signieren.js signiert den Tag nur, wenn für genau den Baum des
   Release-Commits ein Beleg vorliegt und er grün ist. Bis ein bekannter roter Stand abgearbeitet ist, kann der Aufrufer
   eine Grundliste bekannter roter Proben übergeben: dann hält jede NEUE rote Probe an.

   Vorbedingungen, sonst rot und kein Beleg: ein eigenständiger Klon (eigenes .git, kein Worktree), sauber, ohne Refs des
   privaten Repos. Der Lauf braucht `npm ci` und `npx playwright install chromium` vorher; Fremdwerkzeuge wie in der CI
   (poppler, xmllint).

   Seit 17.10.2026: die Ausschlüsse für node_modules und Ausgaben schreibt das Werkzeug selbst in .git/info/exclude des Klons,
   und die Ausgaben von npm test und E2E liegen neben dem Beleg (<baum>.unit.log, <baum>.e2e.log). Wer es mit gehaltenem
   Suite-Platz aufruft, vererbt ihn (VD_SUITE_PLATZ_GEHALTEN) — sonst wartet npm test auf einen zweiten und bricht ab.
   Ebenfalls seit 17.10.2026: der Lauf hält vor dem Start an, wenn eine Spec einen Browser startet, den der öffentliche Job
   e2e-reisen nicht installiert (tools/lib/e2e-workflow-browser.js), und der Beleg nennt Plattform und CI-Runner. Das
   Betriebssystem bildet er nicht ab: was nur unter Linux anders ist, zeigt erst die CI am öffentlichen main.
   Aufruf:  node tools/oeffentlicher-lauf-beleg.js --klon <öffentlicher Klon>
            node tools/oeffentlicher-lauf-beleg.js --klon <öffentlicher Klon> --teil unit|e2e    (nur eine Hälfte, Teil-Beleg)
            node tools/oeffentlicher-lauf-beleg.js --zusammenfuehren <ordner mit Teil-Belegen> --ziel <ordner>
   Probe:   tests/oeffentlich-tag-signieren.test.js
   ═════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('./lib/ohne-git-umgebung.js');
const { grundVon, fehlt } = require('./lib/grund.js');
const WB = require('./lib/e2e-workflow-browser.js');
const { abgleich } = WB;

const ORDNER = 'vd-oeffentlicher-lauf';

function git(klon, args, env) {
  return spawnSync('git', ['-C', klon, ...args], { encoding: 'utf8', env: env || ohneGitUmgebung() });
}

function belegPfad(klon, baum) { return path.join(klon, '.git', ORDNER, baum + '.json'); }

function belegSchreiben(klon, beleg) {
  fs.mkdirSync(path.join(klon, '.git', ORDNER), { recursive: true });
  fs.writeFileSync(belegPfad(klon, beleg.baum), JSON.stringify(beleg, null, 1) + '\n');
}

function belegLesen(klon, baum) {
  // Fehlt der Beleg, ist es null („kein Beleg“); ist er unlesbar oder kein JSON, sagt die Meldung das mit Grund.
  try { return JSON.parse(fs.readFileSync(belegPfad(klon, baum), 'utf8')); } catch (e) { return fehlt(e) ? null : { unlesbar: grundVon(e) }; }
}

/* Rein: die Namen der roten Proben aus der Ausgabe von `node --test`. Jede ✖-Zeile des ganzen Laufs zählt (14.11.2026,
   OEFFENTLICH-BELEG-NUR-ERSTES-ROT): die Zeilen einer roten Suite und ihrer roten Subtests stehen im Protokoll vor dem
   Abschnitt „failing tests“, nicht nur darin. Nur der Abschnitt zu lesen ließ rote Zeilen aus. */
function roteUnitProben(ausgabe) {
  const t = String(ausgabe || '');
  const namen = new Set();
  for (const m of t.matchAll(/^\s*✖ (.+?) \([0-9.]+ms\)$/gm)) namen.add(m[1]);
  return [...namen].sort();
}

/* Rein: die roten Reisen aus dem JSON-Bericht von Playwright, als „<datei> › <titel>“. */
function roteReisen(bericht) {
  const raus = new Set();
  const gehen = (suite, datei) => {
    const d = suite.file || datei;
    for (const s of suite.specs || []) if (s.ok === false) raus.add((s.file || d) + ' › ' + s.title);
    for (const u of suite.suites || []) gehen(u, d);
  };
  for (const s of (bericht && bericht.suites) || []) gehen(s, s.file);
  return [...raus].sort();
}

/* Rein: der Abschnitt „failing tests“ der Ausgabe von `node --test` (leer, wenn nichts rot ist). */
function unitFehlerAbschnitt(ausgabe) {
  const t = String(ausgabe || '');
  const ab = t.indexOf('✖ failing tests:');
  return ab < 0 ? '' : t.slice(ab);
}

/* Rein: die Repo-Pfade (relativ zum Klon), auf die der Lauf mit ENOENT stieß. Eine Probe, die eine Datei liest, die der öffentliche
   Zuschnitt nicht trägt, endet mit „ENOENT … '<Klon>/<Pfad>'“; die statische Achse des Zuschnitts sieht zusammengesetzte Pfade nicht
   (so fielen sieben Proben erst im Lauf-Beleg auf), diese Zeilen sind der Schiedsrichter. Gelesen wird nur, was in einer ROTEN Probe
   steht (Abschnitt „failing tests“ bzw. die Fehlermeldungen des Playwright-Berichts), nie die Ausgabe grüner Proben. */
function enoentPfade(texte, klon) {
  const wurzel = String(klon).replace(/\/+$/, '') + '/';
  const raus = new Set();
  for (const t of [].concat(texte || [])) {
    for (const m of String(t || '').matchAll(/ENOENT[^\n'"`]*['"`]([^'"`\n]+)['"`]/g)) {
      const roh = m[1];
      const rel = roh.startsWith(wurzel) ? roh.slice(wurzel.length) : (roh.startsWith('/') ? null : roh.replace(/^\.\//, ''));
      if (rel && !rel.startsWith('..') && !/(^|\/)node_modules(\/|$)/.test(rel)) raus.add(rel);
    }
  }
  return [...raus].sort();
}

/* Rein: die Fehlermeldungen aller Spezifikationen aus dem Playwright-Bericht. */
function fehlerTexteAusBericht(bericht) {
  const aus = [];
  const gehen = (suite) => {
    for (const s of suite.specs || []) for (const t of s.tests || []) for (const r of t.results || []) {
      for (const e of r.errors || []) aus.push((e.message || '') + '\n' + (e.stack || ''));
      if (r.error) aus.push((r.error.message || '') + '\n' + (r.error.stack || ''));
    }
    for (const u of suite.suites || []) gehen(u);
  };
  for (const s of (bericht && bericht.suites) || []) gehen(s);
  return aus;
}

/* Rein: { ok } oder { ok:false, grund }. Ohne Grundliste gilt nur grün; mit Grundliste hält jede rote Probe an, die
   nicht darin steht, und ein Abbruch ohne benannte rote Probe hält immer an. */
function laufBelegPruefen(beleg, { baum, grundliste = null } = {}) {
  if (beleg && beleg.unlesbar) return { ok: false, grund: 'der Beleg des öffentlichen Laufs für den Baum ' + baum + ' ist nicht lesbar (' + beleg.unlesbar + ')' };
  if (!beleg) return { ok: false, grund: 'kein Beleg des öffentlichen Laufs für den Baum ' + baum + ' — vorher im Klon: node tools/oeffentlicher-lauf-beleg.js --klon <klon>' };
  if (beleg.baum !== baum) return { ok: false, grund: 'der Beleg gilt für den Baum ' + beleg.baum + ', nicht für ' + baum };
  const rot = [...(beleg.unit && beleg.unit.rot) || [], ...(beleg.e2e && beleg.e2e.rot) || []];
  // Eine Zeitgrenze ist immer ein Abbruch, auch wenn die Ausgabe bis dahin rote Proben zeigte: das Urteil nennt sie zuerst.
  const abbruch = ['unit', 'e2e'].some((k) => !beleg[k] || beleg[k].zeitgrenze || (beleg[k].exit !== 0 && !(beleg[k].rot || []).length));
  if (abbruch) {
    const g = ['unit', 'e2e'].map((k) => beleg[k] && beleg[k].abbruch).filter(Boolean)[0];
    return { ok: false, grund: 'der öffentliche Lauf brach ab, ohne eine rote Probe zu nennen' + (g ? ': ' + g : '') };
  }
  // Eine rote Probe, die an einer fehlenden Repo-Datei scheitert, hält immer an — auch mit Grundliste: sie zeigt ein Loch im Zuschnitt, keinen bekannten Fall.
  const fehlend = [...(beleg.unit && beleg.unit.enoent) || [], ...(beleg.e2e && beleg.e2e.enoent) || []];
  if (fehlend.length) return { ok: false, grund: 'der öffentliche Lauf stieß auf fehlende Dateien (ENOENT): ' + [...new Set(fehlend)].slice(0, 5).join(' · ') + (new Set(fehlend).size > 5 ? ' …' : '') };
  if (!rot.length) return { ok: true };
  if (!grundliste) return { ok: false, grund: 'der öffentliche Lauf ist rot: ' + rot.slice(0, 5).join(' · ') + (rot.length > 5 ? ' …' : '') };
  const neu = rot.filter((r) => !grundliste.includes(r));
  if (neu.length) return { ok: false, grund: 'neue rote Probe im öffentlichen Lauf, nicht in der Grundliste: ' + neu.slice(0, 5).join(' · ') };
  return { ok: true };
}

/* KLON-AUSSCHLÜSSE (17.10.2026, zweimal vergessen: v929, v930). `npm ci` und die Läufe legen node_modules und Ausgaben im Klon
   an; ohne Ausschluss ist der Klon danach „nicht sauber“, und der Lauf endet rot, bevor er prüft. Der öffentliche Stand trägt
   keine .gitignore dafür — darum schreibt dieses Werkzeug die Zeilen selbst in .git/info/exclude des Klons (nie in den Baum,
   nie committet) und ergänzt nur, was fehlt. Liefert die ergänzten Zeilen. */
const KLON_AUSSCHLUESSE = Object.freeze(['node_modules', 'test-results', 'playwright-report', 'tests/e2e/.artifacts']);
function ausschluesseSichern(klon) {
  const datei = path.join(klon, '.git', 'info', 'exclude');
  let alt = '';
  try { alt = fs.readFileSync(datei, 'utf8'); } catch { /* fehlt */ }
  const da = new Set(alt.split('\n').map((z) => z.trim()));
  const neu = KLON_AUSSCHLUESSE.filter((z) => !da.has(z));
  if (neu.length) {
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    fs.writeFileSync(datei, alt + (alt && !alt.endsWith('\n') ? '\n' : '') + neu.join('\n') + '\n');
  }
  return neu;
}
/* PLATZ (17.10.2026): `npm test` holt in der Wache selbst einen Suite-Platz. Hält der Aufrufer schon einen, ohne
   VD_SUITE_PLATZ_GEHALTEN zu vererben, wartet npm test auf einen zweiten und bricht ab, ohne eine Probe zu fahren — Exit 1
   ohne rote Probe. Das Urteil nennt dann diese Ursache statt eines namenlosen Abbruchs. */
function platzAbbruch(ausgabe) {
  return /\[suite-platz\] ABBRUCH/.test(String(ausgabe || ''))
    ? 'npm test bekam keinen Suite-Platz — hält der Aufrufer schon einen, VD_SUITE_PLATZ_GEHALTEN vererben' : null;
}

/* DREI BROWSER-ARBEITER (09.12.2026, Wort der Abstimmung, Kürzung 1): playwright.config.js setzt unter CI einen Arbeiter, und GitHub
   setzt CI=true; so liefen die 761 Reisen des Probelaufs 37,9 Min nacheinander (Lauf 48164828175). Der Lauf nennt die Zahl darum
   ausdrücklich, wie die Vorprüfung auf dem Air (vorpruefung.yml, PW_WORKERS 3). Unit und E2E laufen seit dem 09.12.2026 auf zwei Airs
   nebeneinander (--teil, teileZusammenfuehren unten), je Air nie node und Browser gleichzeitig (vorpruefung.yml). Prüfumfang gleich. Probe: [Öffentlicher Lauf·Arbeiter]. */
const PROBELAUF_PW_WORKERS = 3;
function e2eArgs(n = PROBELAUF_PW_WORKERS) {
  return ['playwright', 'test', '--workers=' + n, '--reporter=list,json'];
}

/* UNIT MIT FRIST UND AUSGABE (13.12.2026): `npm test` lief mit spawnSync und gesammelter Ausgabe. Im Probelauf stand der unit-Teil
   dreimal bis zur Job-Frist (120 Min) stumm und ohne Urteil (Läufe 48991456730, 49038202747, 49120707128; grün rund 25 Min). Jetzt läuft
   er unter tools/lib/kind-mit-frist.js: die Ausgabe steht sofort im Job-Log, und nach UNIT_FRIST_S endet die ganze Prozessgruppe mit
   einem Grund, der die letzte Ausgabezeile nennt — vor der Job-Frist, sodass Teil-Beleg, Log und Urteil entstehen.
   Anders: VD_OEFFENTLICH_UNIT_FRIST_S. Probe: tests/oeffentlicher-lauf-unit-frist.test.js. */
const UNIT_FRIST_S = 5400;
function unitFristMs(env = process.env) {
  const s = Number(env.VD_OEFFENTLICH_UNIT_FRIST_S);
  return (Number.isFinite(s) && s > 0 ? s : UNIT_FRIST_S) * 1000;
}
/* STILLSTAND (24.12.2026, Lauf 51475096368): Eine Testdatei hing, der Lauf stand 66 Min bis zur Frist und endete ohne Urteil. Nach
   UNIT_STILLSTAND_S ohne Fortschritt (dieselbe Grenze wie in vorpruefung.yml) endet er jetzt. Begonnene, nicht beendete Dateien
   nennt der Verlauf des Reporters; sie laufen einzeln genau einmal neu, und ihr Ergebnis zählt. Eine rote Probe wird nie
   wiederholt: hat eine hängende Datei schon einen roten Test gemeldet, ist sie rot. Kam eine Datei nicht an die Reihe oder hängt
   eine Wiederholung, bleibt es beim Abbruch. Der Stillstand steht in jedem Fall im Beleg und in der Ausgabe. */
const UNIT_STILLSTAND_S = 1200;
/* Rein: der Verlauf (Zeilen W, B, F, E) als { offen, nieBegonnen, rot }. `offen`: begonnen, nicht beendet, ohne roten Test. */
function verlaufLesen(text) {
  const je = new Map();
  for (const z of String(text || '').split('\n')) {
    const [art, datei, wert] = z.split('\t');
    if (!datei) continue;
    const d = je.get(datei) || { begonnen: false, ende: null, rot: [] };
    je.set(datei, d);
    if (art === 'B') d.begonnen = true;
    if (art === 'E') d.ende = wert;
    if (art === 'F') d.rot.push(wert);
  }
  const alle = [...je];
  return {
    offen: alle.filter(([, d]) => d.begonnen && !d.ende && !d.rot.length).map(([n]) => n).sort(),
    nieBegonnen: alle.filter(([, d]) => !d.begonnen && !d.ende).map(([n]) => n).sort(),
    rot: alle.flatMap(([n, d]) => (d.rot.length ? d.rot : d.ende === 'rot' ? [n] : [])).sort(),
  };
}
/* Rein: das Testskript der package.json für genau eine Datei, oder null, wenn es keine Dateimuster in Hochkommas trägt. */
function einzelBefehl(testskript, datei) {
  const ohne = String(testskript || '').replace(/ '[^']*\*[^']*'/g, '');
  return ohne !== testskript && /^[\w./-]+$/.test(datei) ? ohne + " '" + datei + "'" : null;
}
/* Der unit-Teil nach einem Stillstand: jede offene Datei einmal einzeln, dann ein Ergebnis über alles. */
function nachStillstand(unit, klon, env, schreiben, d = {}) {
  const v = verlaufLesen(unit.verlauf);
  const stillstand = { sekunden: unit.stillstand, dateien: v.offen, nieBegonnen: v.nieBegonnen, wiederholt: [] };
  schreiben('[oeffentlicher-lauf] STILLSTAND im unit-Teil nach ' + unit.stillstand + ' s ohne Fortschritt. Begonnen, nicht beendet: ' + (v.offen.join(', ') || 'keine Datei') + '\n');
  const offen = (grund) => ({ exit: unit.status, rot: v.rot, enoent: [], abbruch: 'npm test stand still: ' + grund, zeitgrenze: true, stillstand });
  if (v.nieBegonnen.length) return offen(v.nieBegonnen.length + ' Dateien kamen nicht an die Reihe');
  if (!v.offen.length && !v.rot.length) return offen('der Verlauf nennt keine hängende Datei');
  const skript = JSON.parse(fs.readFileSync(path.join(klon, 'package.json'), 'utf8')).scripts.test;
  const rot = [...v.rot];
  let enoent = enoentPfade(unitFehlerAbschnitt(unit.stdout), klon);
  for (const datei of v.offen) {
    const befehl = einzelBefehl(skript, datei);
    if (!befehl) return offen('das Testskript lässt sich nicht für eine Datei fahren');
    const r = (d.mitFrist || mitFrist)('sh', ['-c', befehl], { cwd: klon, env, stillstandS: d.stillstandS });
    const proben = roteUnitProben(r.stdout);
    stillstand.wiederholt.push({ datei, exit: r.status, rot: proben });
    schreiben('[oeffentlicher-lauf] einzeln wiederholt: ' + datei + ' — Exit ' + r.status + '\n');
    if (r.stillstand || r.zeitgrenze) return offen(datei + ' hing auch einzeln');
    if (r.status !== 0) rot.push(...(proben.length ? proben : [datei]));
    enoent = enoent.concat(enoentPfade(unitFehlerAbschnitt(r.stdout), klon));
  }
  return { exit: rot.length ? 1 : 0, rot: [...new Set(rot)], enoent, stillstand };
}
const stillstandSatz = (beleg) => {
  const s = beleg && beleg.unit && beleg.unit.stillstand;
  return s ? '[oeffentlicher-lauf] HINWEIS: Der unit-Teil stand still. Einzeln wiederholt: '
    + (s.wiederholt.map((w) => w.datei + ' (Exit ' + w.exit + ')').join(', ') || 'keine Datei') + '. Das Ergebnis der Wiederholung zählt.\n' : '';
};

function mitFrist(befehl, args, opt = {}, fristMs = unitFristMs()) {
  const KF = require('./lib/kind-mit-frist.js');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'oeffentlicher-unit-'));
  try {
    const aus = path.join(ordner, 'stdout'), err = path.join(ordner, 'stderr'), verlauf = path.join(ordner, 'verlauf');
    const stillstandS = opt.stillstandS || UNIT_STILLSTAND_S;
    const r = spawnSync(process.execPath, [path.join(__dirname, 'lib', 'kind-mit-frist.js'), String(fristMs), aus, err, befehl, ...args],
      { cwd: opt.cwd, env: { ...(opt.env || process.env), VD_ZEITGRENZE_STILLSTAND_S: String(stillstandS), VD_DATEI_VERLAUF: verlauf }, stdio: ['ignore', 'inherit', 'inherit'] });
    const lies = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return ''; } };
    const stdout = lies(aus), stderr = lies(err);
    const zeitgrenze = r.status === KF.EXIT_ZEITGRENZE && stderr.includes(KF.MARKE);
    const satz = zeitgrenze ? stderr.split('\n').filter((z) => z.includes(KF.MARKE)).pop() : null;
    if (r.status === KF.EXIT_STILLSTAND && stderr.includes(KF.MARKE_STILLSTAND)) return { status: r.status, stdout, stderr, stillstand: stillstandS, verlauf: lies(verlauf) };
    return { status: r.status, stdout, stderr, ...(zeitgrenze ? { zeitgrenze: true, abbruch: 'npm test ' + satz.replace(KF.MARKE + ': ', '') } : {}) };
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
}

function laufen(klon, schreiben = (t) => process.stdout.write(t), d = {}) {
  const spawn = d.spawn || spawnSync;
  const rot = (satz) => { schreiben('[oeffentlicher-lauf] ROT — ' + satz + '\n'); return 1; };
  let st;
  try { st = fs.statSync(path.join(klon, '.git')); } catch (e) { return rot('kein Git-Klon: ' + klon + (fehlt(e) ? '' : ' (' + grundVon(e) + ')')); }
  if (!st.isDirectory()) return rot('ein Worktree, kein eigenständiger Klon: ' + klon);
  const ergaenzt = ausschluesseSichern(klon);
  if (ergaenzt.length) schreiben('[oeffentlicher-lauf] .git/info/exclude ergänzt: ' + ergaenzt.join(', ') + '\n');
  if (git(klon, ['status', '--porcelain']).stdout.trim()) return rot('der Klon ist nicht sauber');
  if (/u2-kanon/.test(git(klon, ['for-each-ref', '--format=%(refname)']).stdout)) return rot('der Klon trägt Refs des privaten Repos');
  const baum = git(klon, ['rev-parse', 'HEAD^{tree}']).stdout.trim();
  const commit = git(klon, ['rev-parse', 'HEAD']).stdout.trim();
  // DIESELBEN BROWSER WIE DIE CI (17.10.2026): lokal liegen im Playwright-Cache alle Browser, die CI installiert nur, was ihr
  // Workflow nennt. Startet eine Spec einen Browser, den der Job e2e-reisen nicht installiert, wäre der Lauf hier grün und
  // dort rot (v928 bis v931, WebKit). Darum hält der Lauf vorher an. Gelesen am Klon selbst, nicht am eigenen Repo.
  let ci;
  try { ci = abgleich(klon); } catch (e) { return rot('Browser der CI nicht lesbar (' + WB.WORKFLOW + ', playwright.config.js): ' + e.message); }
  if (ci.fehlend === null) return rot('der Job ' + WB.JOB + ' steht nicht in ' + WB.WORKFLOW + ' des Klons');
  if (ci.fehlend.length) return rot('der Job ' + WB.JOB + ' installiert ' + ci.fehlend.join(', ') + ' nicht, die Specs starten ihn aber — '
    + 'hier liefe es, weil der Browser im Cache liegt, in der CI nicht');
  const env = ohneGitUmgebung();
  const teile = d.teil ? [d.teil] : ['unit', 'e2e'];
  const laeufe = {};
  const ergebnis = {};
  if (teile.includes('unit')) {
    const unit = (d.spawn || mitFrist)('npm', ['test'], { cwd: klon, encoding: 'utf8', env, maxBuffer: 1 << 30 });
    laeufe.unit = unit;
    const abbruch = unit.abbruch || platzAbbruch((unit.stdout || '') + (unit.stderr || ''));
    ergebnis.unit = unit.stillstand ? nachStillstand(unit, klon, env, schreiben, d) : { exit: unit.status, rot: roteUnitProben(unit.stdout), enoent: enoentPfade(unitFehlerAbschnitt(unit.stdout), klon),
      ...(abbruch ? { abbruch } : {}), ...(unit.zeitgrenze ? { zeitgrenze: true } : {}) };
  }
  if (teile.includes('e2e')) {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'oeffentlicher-lauf-'));
    let e2e, bericht = null;
    try {
      const json = path.join(ordner, 'bericht.json');
      e2e = spawn('npx', e2eArgs(), { cwd: klon, encoding: 'utf8', env: { ...env, PLAYWRIGHT_JSON_OUTPUT_NAME: json }, maxBuffer: 1 << 30 });
      try { bericht = JSON.parse(fs.readFileSync(json, 'utf8')); } catch { bericht = null; }
    } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
    laeufe.e2e = e2e;
    ergebnis.e2e = { exit: e2e.status, rot: roteReisen(bericht), enoent: enoentPfade(fehlerTexteAusBericht(bericht), klon) };
  }
  const beleg = {
    baum, commit, datum: new Date().toISOString(),
    ...ergebnis,
    // Was dieser Beleg von der CI abbildet und was nicht: Browser und Exit-Regel ja, das Betriebssystem nicht.
    umgebung: { plattform: process.platform, ciRunner: ci.runner, browser: ci.installiert },
  };
  fs.mkdirSync(path.join(klon, '.git', ORDNER), { recursive: true });
  // AUSGABE NEBEN DEN BELEG (17.10.2026): bis hierher fiel sie weg, und ein Exit 1 ohne rote Probe ließ sich nicht deuten.
  for (const k of teile) fs.writeFileSync(path.join(klon, '.git', ORDNER, baum + '.' + k + '.log'), (laeufe[k].stdout || '') + (laeufe[k].stderr || ''));
  if (d.teil) {
    // TEIL-LAUF (09.12.2026): nur diese Hälfte; das Urteil fällt erst beim Zusammenführen beider Teile (teileZusammenfuehren).
    fs.writeFileSync(teilPfad(path.join(klon, '.git', ORDNER), baum, d.teil), JSON.stringify({ ...beleg, teil: d.teil }, null, 1) + '\n');
    schreiben('[oeffentlicher-lauf] Teil-Beleg ' + d.teil + ' für Baum ' + baum + ': Exit ' + ergebnis[d.teil].exit + ' (' + ergebnis[d.teil].rot.length + ' rot)\n');
    return 0;
  }
  belegSchreiben(klon, beleg);
  const urteil = laufBelegPruefen(beleg, { baum });
  schreiben(stillstandSatz(beleg));
  schreiben('[oeffentlicher-lauf] Beleg für Baum ' + baum + ': npm test Exit ' + beleg.unit.exit + ' (' + beleg.unit.rot.length + ' rot), '
    + 'E2E Exit ' + beleg.e2e.exit + ' (' + beleg.e2e.rot.length + ' rot)\n');
  if (ci.runner && !/macos/i.test(ci.runner) && process.platform === 'darwin') {
    schreiben('[oeffentlicher-lauf] Grenze: gelaufen auf ' + process.platform + ', die CI läuft auf ' + ci.runner + '. Was nur unter Linux '
      + 'anders ist, zeigt erst der CI-Lauf des öffentlichen main nach dem Push.\n');
  }
  return urteil.ok ? 0 : rot(urteil.grund);
}

/* UNIT UND E2E AUF ZWEI AIRS (09.12.2026, Bau-Wort der Abstimmung): der Probelauf fährt npm test auf dem einen Air und die
   Browser-Reisen auf dem anderen (zwei Jobs des Probelauf-Workflows), je Air nie node und Browser zugleich.
   Jeder Teil schreibt <baum>.teil-<teil>.json; ein dritter Job setzt sie hier zum Beleg zusammen. Das Urteil ist dasselbe
   wie beim ganzen Lauf (laufBelegPruefen). Fehlt ein Teil, liegt ein Teil doppelt vor, gehören die Teile zu verschiedenen
   Bäumen oder trägt ein Teil eine fremde Hälfte, entsteht kein Beleg. Probe: [Öffentlicher Lauf·Zwei Airs]. */
const TEILE = Object.freeze(['unit', 'e2e']);
const teilPfad = (ordner, baum, teil) => path.join(ordner, baum + '.teil-' + teil + '.json');
const TEIL_DATEI = /^([0-9a-f]{40})\.teil-(unit|e2e)\.json$/;

function teileZusammenfuehren(teilBelege) {
  const liste = teilBelege || [];
  const je = {};
  for (const t of liste) {
    if (!t || !TEILE.includes(t.teil)) return { fehler: 'ein Teil-Beleg ohne gültigen Teil (unit oder e2e)' };
    if (je[t.teil]) return { fehler: 'der Teil ' + t.teil + ' liegt doppelt vor' };
    if (!t[t.teil]) return { fehler: 'der Teil-Beleg ' + t.teil + ' trägt kein Ergebnis für ' + t.teil };
    const fremd = TEILE.find((k) => k !== t.teil && t[k]);
    if (fremd) return { fehler: 'der Teil-Beleg ' + t.teil + ' trägt auch ein Ergebnis für ' + fremd };
    je[t.teil] = t;
  }
  const fehlend = TEILE.filter((k) => !je[k]);
  if (fehlend.length) return { fehler: 'es fehlt der Teil ' + fehlend.join(' und ') };
  if (je.unit.baum !== je.e2e.baum) return { fehler: 'die Teile gehören zu verschiedenen Bäumen (' + je.unit.baum + ', ' + je.e2e.baum + ')' };
  const beleg = {
    baum: je.unit.baum, commit: je.unit.commit, datum: [je.unit.datum, je.e2e.datum].sort().pop(),
    unit: je.unit.unit, e2e: je.e2e.e2e,
    umgebung: je.e2e.umgebung, zweiAirs: true,
  };
  return { beleg };
}

// Liest die Teil-Belege aus <von>, schreibt den Beleg <baum>.json nach <ziel>. Exit wie laufen(): 0 grün, 1 rot oder kein Beleg.
function zusammenfuehren(von, ziel, schreiben = (t) => process.stdout.write(t)) {
  const rot = (satz) => { schreiben('[oeffentlicher-lauf] ROT — ' + satz + '\n'); return 1; };
  let dateien;
  try { dateien = fs.readdirSync(von).filter((f) => TEIL_DATEI.test(f)); } catch (e) { return rot('Teil-Belege nicht lesbar in ' + von + ' (' + grundVon(e) + ')'); }
  const teilBelege = [];
  for (const f of dateien) {
    try { teilBelege.push(JSON.parse(fs.readFileSync(path.join(von, f), 'utf8'))); } catch (e) { return rot('Teil-Beleg ' + f + ' nicht lesbar (' + grundVon(e) + ')'); }
  }
  const z = teileZusammenfuehren(teilBelege);
  if (z.fehler) return rot(z.fehler);
  fs.mkdirSync(ziel, { recursive: true });
  fs.writeFileSync(path.join(ziel, z.beleg.baum + '.json'), JSON.stringify(z.beleg, null, 1) + '\n');
  const urteil = laufBelegPruefen(z.beleg, { baum: z.beleg.baum });
  schreiben(stillstandSatz(z.beleg));
  schreiben('[oeffentlicher-lauf] Beleg aus zwei Teilen für Baum ' + z.beleg.baum + ': npm test Exit ' + z.beleg.unit.exit + ' (' + z.beleg.unit.rot.length
    + ' rot), E2E Exit ' + z.beleg.e2e.exit + ' (' + z.beleg.e2e.rot.length + ' rot)\n');
  return urteil.ok ? 0 : rot(urteil.grund);
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const wert = (n) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };
  const aufruf = 'Aufruf: --klon <öffentlicher Klon> [--teil unit|e2e]  oder  --zusammenfuehren <ordner mit Teil-Belegen> --ziel <ordner>';
  if (argv.includes('--zusammenfuehren')) {
    process.exitCode = wert('--zusammenfuehren') && wert('--ziel') ? zusammenfuehren(path.resolve(wert('--zusammenfuehren')), path.resolve(wert('--ziel'))) : (console.error(aufruf), 2);
  } else {
    const teil = wert('--teil');
    if (argv.includes('--teil') && !TEILE.includes(teil)) { console.error(aufruf); process.exitCode = 2; }
    else process.exitCode = wert('--klon') ? laufen(path.resolve(wert('--klon')), undefined, teil ? { teil } : {}) : (console.error(aufruf), 2);
  }
}

module.exports = { UNIT_STILLSTAND_S, verlaufLesen, einzelBefehl, nachStillstand, stillstandSatz, UNIT_FRIST_S, unitFristMs, mitFrist, TEILE, teilPfad, teileZusammenfuehren, zusammenfuehren, PROBELAUF_PW_WORKERS, e2eArgs, KLON_AUSSCHLUESSE, ausschluesseSichern, platzAbbruch, laufen, belegPfad, belegSchreiben, belegLesen, roteUnitProben, roteReisen, laufBelegPruefen, enoentPfade, fehlerTexteAusBericht, unitFehlerAbschnitt, ORDNER };
