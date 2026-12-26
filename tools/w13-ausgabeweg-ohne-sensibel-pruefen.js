'use strict';
/* ════════════════════════════════════════════════════════════════════════
   W-13 — Ausgabeweg ohne Sensibel-Prüfung („Die Sensibel-
   Architektur", 09.08.2026, Zug 4)
   ────────────────────────────────────────────────────────────────────────
   Prüft: jeder in `EXPORT_FORMATE` registrierte Ausgabeweg (Bürger-Export,
   PDF/DOCX/Situationsblatt kommen über eigene, bereits verdrahtete Pfade —
   s. u.) muss, direkt oder über einen bekannten sicheren Zwischenschritt,
   `feldIstSensibel`/`unterfeldIstSensibel` aufrufen, bevor er einen
   Feldwert ausgibt. Statische Quelltext-Prüfung (Regex auf die Funktions-
   KÖRPER, nicht auf Laufzeitverhalten) — findet, ob der Aufruf im Text
   steht, nicht ob er auf jedem Pfad tatsächlich greift.

   „Bekannter sicherer Zwischenschritt" ist eine FESTE, KLEINE Liste
   (baueAusMapping, docxBereichModell, _bereichSektionenModell,
   vollExportJSON, angabeNachKennungSensibel) — Funktionen, die ihrerseits bereits geprüft
   `feldIstSensibel`/`unterfeldIstSensibel` aufrufen. Kein rekursiver
   Graph-Durchlauf: ein NEUER Zwischenschritt, der selbst nicht auf dieser
   Liste steht, fällt als Fund auf statt still als „sicher" durchzugehen.

   Ergänzend geprüft: die drei weiteren bekannten Ausgabewege außerhalb der
   Registry — `situationModell` (Situationsblatt-PDF), `akutZeileHTML` +
   `angehoerigenCacheModell` (Angehörigen-Modus). Die Notfallkarte
   (`cardModel`/`drawCardSheet`/…) ist eine bekannte,
   dokumentierte Ausnahme (Produktabsicht, s. Grundlinie) — bewusst NICHT
   scharf geprüft, sondern nur benannt.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const GRUNDLINIE = path.join(REPO, 'tools', 'w13-ausgabeweg-ohne-sensibel-grundlinie.json');
const ANGABE_PRUEFER = 'angabeNachKennungSensibel';
const SICHERE_ZWISCHENSCHRITTE = ['baueAusMapping', '_formatMapped', 'docxBereichModell', '_bereichSektionenModell', 'vollExportJSON',
  ANGABE_PRUEFER,   // 23.12.2026: prüft die Angabe samt der ganzen Liste und ruft selbst feldIstSensibel
  '_personFieldWithheld'];   // 25.12.2026: ein Feld der Person; der zweite Nachname folgt dem Nachnamen, jedes andere Feld fragt feldIstSensibel
const SENSIBEL_MUSTER = /\bfeldIstSensibel\s*\(|\bunterfeldIstSensibel\s*\(/;

// Extrahiert den Funktionskörper von `function <name>(...) { ... }` per Klammerzählung —
// robuster als ein Regex mit .*, das an der ersten `}` irgendwo im Körper stoppen würde.
function funktionsKoerper(html, name) {
  const kopf = new RegExp('function\\s+' + name + '\\s*\\([^)]*\\)\\s*\\{');
  const m = kopf.exec(html);
  if (!m) return null;
  let i = m.index + m[0].length;
  let tiefe = 1;
  const start = i;
  while (i < html.length && tiefe > 0) {
    if (html[i] === '{') tiefe++;
    else if (html[i] === '}') tiefe--;
    i++;
  }
  return tiefe === 0 ? html.slice(start, i - 1) : null;
}

const SCHREIB_QUELLEN = 'FORMAT_WRITE_SOURCES';
const QUELLEN_OHNE_ANGABEN = ['zeitpunkt', 'angabe', 'bezugsstand'];   // Zeit, Angabe des Moduls, Fassung des Katalogs: nichts von der Person
function quellenPruefen(html, tiefe) {
  const m = /const FORMAT_WRITE_SOURCES = Object\.freeze\(\{\n([\s\S]*?)\n\}\);/.exec(html);
  if (!m) return { ok: null, grund: 'Quellen des Schreibers nicht gefunden' };
  const zeilen = m[1].split('\n').map((z) => /^  '([\w-]+)': \([^)]*\) => (.*)$/.exec(z)).filter(Boolean);
  for (const [, id, ausdruck] of zeilen) {
    if (QUELLEN_OHNE_ANGABEN.includes(id)) continue;
    const fn = (/^([A-Za-z_$][\w$]*)\(/.exec(ausdruck) || [])[1];
    const r = fn ? prueftSensibel(html, fn, tiefe - 1) : { ok: false };
    if (r.ok !== true) return { ok: false, grund: 'Quelle ' + id + ' ohne Prüfung auf sensible Felder' };
  }
  return { ok: zeilen.length > QUELLEN_OHNE_ANGABEN.length, grund: 'jede Quelle mit Angaben der Person prüft selbst' };
}

/* The patient summary gets its data from one kernel function that puts together parts (`name: _released…(`). Each part checks by itself, so one part without a
   check is a finding, whatever the others do. Without data of the person: time and language. The exporting person is named by the caller, not read from
   the depot; the rows of an occasion come from its record, so the check is asked there. */
const SUMMARY_SOURCE = '_releasedSummary';
const SUMMARY_PARTS_WITHOUT_DATA = ['created', 'language', 'representative'];
const SUMMARY_CHECKED_AT = { _releasedOccasion: '_datensatzAusEintraegen' };
function summaryPruefen(html) {
  const m = /return _frozenCopy\(\{([\s\S]*?)\n?\s*\}\);/.exec(funktionsKoerper(html, SUMMARY_SOURCE) || '');
  if (!m) return { ok: null, grund: 'Teile der Kurzakte nicht gefunden' };
  const text = m[1].replace(/\/\/[^\n]*/g, ''), parts = [];
  for (let i = 0, depth = 0, from = 0; i <= text.length; i++) {
    if ('([{'.includes(text[i]) && i < text.length) depth++;
    else if (')]}'.includes(text[i]) && i < text.length) depth--;
    if (i === text.length || (text[i] === ',' && depth === 0)) { if (text.slice(from, i).trim()) parts.push(text.slice(from, i).trim()); from = i + 1; }
  }
  let checked = 0;
  for (const part of parts) {
    const name = (/^(\w+):/.exec(part) || [])[1];
    if (SUMMARY_PARTS_WITHOUT_DATA.includes(name)) continue;
    const fn = (/^\w+: (?:_summaryOccasion\(opt\) \? \[\] : )?(_released\w+)\(/.exec(part) || [])[1];
    const body = fn && funktionsKoerper(html, SUMMARY_CHECKED_AT[fn] || fn);
    const asks = body && (SENSIBEL_MUSTER.test(body) || /\bsensibel !== true\b/.test(body)
      || (new RegExp('\\b' + ANGABE_PRUEFER + '\\s*\\(').test(body) && prueftSensibel(html, ANGABE_PRUEFER, 0).ok === true));
    if (!asks) return { ok: false, grund: 'Teil ' + (name || part.slice(0, 40)) + ' der Kurzakte ohne Prüfung auf sensible Felder' };
    checked++;
  }
  return { ok: checked > 0, grund: 'jeder Teil der Kurzakte prüft selbst' };
}

function prueftSensibel(html, name, tiefe) {
  if (name === SUMMARY_SOURCE) return summaryPruefen(html);
  // Der Schreiber nach Angaben eines Moduls hat statt eines Körpers eine Tabelle seiner Quellen: jede, die Angaben der Person liefert, prüft selbst.
  if (name === SCHREIB_QUELLEN) return quellenPruefen(html, tiefe);
  const koerper = funktionsKoerper(html, name);
  if (koerper == null) return { ok: null, grund: 'Funktion nicht gefunden' };
  // A writer goes through FORMAT_WRITE_SOURCES, its source and _formatMapped to baueAusMapping: one step more than a function of its own.
  if (SENSIBEL_MUSTER.test(koerper)) return { ok: true, grund: 'direkter Aufruf im Funktionskörper' };
  // The check itself (ANGABE_PRUEFER) is no step on the way: it counts at any depth and is read like every other function.
  {
    for (const z of SICHERE_ZWISCHENSCHRITTE) {
      if (tiefe <= 0 && z !== ANGABE_PRUEFER) continue;
      if (new RegExp('\\b' + z + '\\s*\\(').test(koerper)) {
        const tief = prueftSensibel(html, z, z === '_formatMapped' ? tiefe : tiefe - 1);
        if (tief.ok) return { ok: true, grund: 'über bekannten Zwischenschritt ' + z };
      }
    }
  }
  return { ok: false, grund: 'kein feldIstSensibel/unterfeldIstSensibel im Körper, kein bekannter Zwischenschritt' };
}

// Liest den Namen der `baue`-Zielfunktion aus `baue: (opt) => zielFn(...)` bzw. `baue: () => zielFn()`.
// Gesucht wird bis zum nächsten Eintrag (`{ id:`), nicht in einem festen Zeichenfenster: ein längerer Eintrag
// (Kommentar, weiteres Feld) bleibt auflösbar, und das `baue` des Folgeeintrags wird nie mitgelesen.
function bauZielFunktion(html, formatId) {
  const eintrag = new RegExp("id:\\s*'" + formatId + "'(?:(?!\\{\\s*id:)[\\s\\S])*?baue:\\s*\\([^)]*\\)\\s*=>\\s*([A-Za-z_$][\\w$]*)\\s*\\(");
  const m = eintrag.exec(html);
  if (m) return m[1];
  // Seit 19.12.2026 (Kern raus, Klasse 5) steht der Eintrag im Format-Modul (`baue: { wandler: '<format>.baue@1' }`), die Funktion
  // unter diesem Namen in FORMAT_MECHANIK des Kerns (tools/lib/format-module-lesen.js).
  return require('./lib/format-module-lesen.js').bauZielAusMechanik(html, formatId);
}

// 'json' entfernt (U2-ADR-508, 18.09.2026): der offene JSON-Vollexport ist aus EXPORT_FORMATE
// entfernt — kein `id: 'json' ... baue:`-Eintrag mehr aufzulösen. Die Funktion selbst
// (vollExportJSON) bleibt internes Meßinstrument, ist aber kein Ausgabeweg über diese Registry
// mehr, s. docs/adr/…-offener-json-vollexport-entfernt-2026-09-17.md.
const EXPORT_FORMAT_IDS = [
  'fhir-ips', 'sd-jwt-vc-identitaet', 'xoev-verwaltung', 'bildungsangaben',
  'sd-jwt-vc-finanzen', 'sd-jwt-vc-sozialversicherung', 'fim-json',
  'vcard-identitaet', 'vcard-menschen', 'ics-vorsorge',
];
const WEITERE_WEGE = ['situationModell', 'akutZeileHTML', 'angehoerigenCacheModell'];

function ausgabewegFunde(html) {
  const funde = [];
  for (const id of EXPORT_FORMAT_IDS) {
    const ziel = bauZielFunktion(html, id);
    if (!ziel) { funde.push({ carrier: 'EXPORT_FORMATE', id, ziel: null, ergebnis: 'Ziel-Funktion nicht auflösbar' }); continue; }
    const r = prueftSensibel(html, ziel, 2);
    if (r.ok !== true) funde.push({ carrier: 'EXPORT_FORMATE', id, ziel, ergebnis: r.grund });
  }
  for (const name of WEITERE_WEGE) {
    const r = prueftSensibel(html, name, 2);
    if (r.ok !== true) funde.push({ carrier: 'Weiterer-Weg', id: name, ziel: name, ergebnis: r.grund });
  }
  return funde;
}

function schluesselFund(f) { return f.carrier + '|' + f.id; }
function ladeGrundlinie() { return JSON.parse(fs.readFileSync(GRUNDLINIE, 'utf8')); }
function gateBewerten(funde, grundlinie) {
  const bekannt = new Set(grundlinie.map(schluesselFund));
  const neu = funde.filter((f) => !bekannt.has(schluesselFund(f)));
  return { neu, rot: neu.length > 0 };
}
function ermittleFunde(html) { return ausgabewegFunde(html); }

if (require.main === module) {
  const { ladeKern } = require('../tests/load-kern.js');
  const args = process.argv.slice(2);
  const { html } = ladeKern();
  const funde = ermittleFunde(html);
  if (args.includes('--grundlinie-schreiben')) {
    const vorhandene = fs.existsSync(GRUNDLINIE) ? ladeGrundlinie() : [];
    const bekannt = new Map(vorhandene.map((f) => [schluesselFund(f), f]));
    const ausgabe = funde.map((f) => bekannt.get(schluesselFund(f)) || Object.assign({}, f, {
      vermerk: 'Entscheidung offen', begruendung: 'automatisch übernommen — noch nicht klassifiziert',
    }));
    fs.writeFileSync(GRUNDLINIE, JSON.stringify(ausgabe, null, 2) + '\n');
    console.log('Grundlinie geschrieben:', ausgabe.length, 'Einträge');
  } else if (args.includes('--json')) {
    console.log(JSON.stringify(funde, null, 2));
  } else if (args.includes('--gate')) {
    const grundlinie = ladeGrundlinie();
    const { neu, rot } = gateBewerten(funde, grundlinie);
    if (rot) {
      console.log('GATE ROT —', neu.length, 'neue(r) Fund(e) gegen die Grundlinie:');
      for (const f of neu) console.log(' ', schluesselFund(f), '—', f.ergebnis);
      process.exitCode = 1;
    } else {
      console.log('GATE grün — kein neuer Fund gegen die Grundlinie (' + grundlinie.length + ' bekannt).');
    }
  } else {
    console.log(funde.length, 'Funde,', funde.length, 'gegen Grundlinie zu prüfen (--gate) oder --json/--grundlinie-schreiben');
  }
}

module.exports = { ausgabewegFunde, funktionsKoerper, prueftSensibel, bauZielFunktion, schluesselFund, ladeGrundlinie, gateBewerten, ermittleFunde, EXPORT_FORMAT_IDS, WEITERE_WEGE };
