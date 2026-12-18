#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   zuordnung-vorschlag-pruefen.js — die maschinelle Prüfung eines Zuordnungs-Vorschlags von außen (07.12.2026)
   ────────────────────────────────────────────────────────────────────────
   „Zuordnung vorschlagen“ im Feldregister: wer kein Repository kennt, schlägt eine Zuordnung vor (Feld → Standard, Grad,
   Begründung, Fassung). Das Studio stellt den Vorschlag als Beitrag zusammen (Hülle mit beitragArt „zuordnung“, Lizenz-
   Häkchen und Nennung), die Person schickt ihn per E-Mail an register@vivodepot.de. Dieses Werkzeug prüft ihn beim Eingang,
   mechanisch, nicht redaktionell; über die Aufnahme entscheidet die Redaktion (U2-ADR-409, Station Prüfung).

   EINE PRÜFUNG, NICHT ZWEI: Jede vorgeschlagene Zuordnung wird zur Zeile in der Form von bereiche/bezuege.json (Stufe
   „vorgeschlagen“) und läuft durch dieselbe Prüfung wie der Bestand (tools/zuordnungen-pruefen.js): Pflichtangaben und Grad,
   Pin der Quelle in der genannten Fassung (bereiche/bezuege-quellen.json), höchstens naeherung bei einer nicht festen Fassung,
   mit --quellordner auch, ob das Ziel in der gepinnten Datei steht. Dazu, was nur ein Vorschlag haben kann:
     hülle               Art „zuordnung“, Lizenz CC0-1.0 mit Zustimmung (das Register steht unter CC0), Nennung mit Tag
     kennung-unbekannt   die Kennung steht nicht im Feldkatalog (bereiche/feldkatalog.json)
     schon-im-register   dieselbe Kennung, derselbe Datensatz, dasselbe Ziel, dieselbe Fassung stehen schon im Bestand
                         (auch abgelehnt: dann steht das dabei)
     widerspruch         mit dem Bestand zusammen zeigt die Kennung mit „exakt“ auf zwei Ziele desselben Vokabulars
   Genannt wird nur, wer zugestimmt hat: mit Zustimmung trägt die Zeile ORCID oder den Namen und nennungAm, sonst „extern“.

   Die Hülle selbst beschreibt das Beitragsschema des Studios (eine Hülle für Sprache und Zuordnung). Bis es im Repository
   steht, prüft dieses Werkzeug nur die Angaben, die es liest.

   AUSGABE in drei Wegen: die Befunde als Text, mit --json die Zeilen zur Übernahme in bereiche/bezuege.json (maschinenlesbar,
   dieselbe Form wie der Bestand, daraus entstehen SSSOM, JSON-LD und ConceptMap), mit --pdf <datei> ein Prüfbericht als PDF
   mit QR-Code auf die Seite des Feldes im Register.

   Aufruf:
     node tools/zuordnung-vorschlag-pruefen.js --datei <beitrag.json> [--quellordner <ordner>] [--json] [--pdf <datei>]
     node tools/zuordnung-vorschlag-pruefen.js
       → ohne Argument: Selbsttest gegen tests/fixtures/zuordnungen-pruefen/vorschlag/ (Bestand, Lock und Quellen der
         erfundenen Fixture darüber), zwei gültige und je Befund eine ungültige Einreichung.
   Exit 0 ohne Befund, 1 mit Befund, 2 bei falschem Aufruf. Probe: tests/zuordnung-vorschlag-pruefen.test.js
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const Z = require('./zuordnungen-pruefen.js');

const REPO = path.join(__dirname, '..');
const KATALOG_PFAD = path.join(REPO, 'bereiche', 'feldkatalog.json');
const BEZUEGE_PFAD = path.join(REPO, 'bereiche', 'bezuege.json');
const QUELLEN_PFAD = path.join(REPO, 'bereiche', 'bezuege-quellen.json');
const FIXTURES_ORDNER = path.join(Z.FIXTURE, 'vorschlag');
const REGISTER_FELD = 'https://register.vivodepot.de/feld/';
const LIZENZ = 'CC0-1.0';
const FORMAT = 'vivodepot-beitrag@1';
const HOECHSTENS = 50;
const BEGRUENDUNG_MIN = 20;

const lesenJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
function kennungenLesen(pfad) {
  // Ohne Pfad der volle Katalog (öffentlicher Teil und Modul der Vorlagenfelder, 18.12.2026).
  const roh = pfad ? lesenJson(pfad) : require('./lib/feldkatalog-voll.js').feldkatalogVoll();
  return new Set((Array.isArray(roh.felder) ? roh.felder : []).map((f) => f.kennung));
}

/** Mängel der Hülle: Art, Lizenz mit Zustimmung, Nennung. */
function huelleMaengel(b) {
  const m = [];
  if (!b || typeof b !== 'object' || Array.isArray(b)) return ['kein JSON-Objekt'];
  if (b.beitragArt !== 'zuordnung') m.push('beitragArt ist nicht „zuordnung“');
  /* Eine Form der Hülle für Studio, Mail und Issue: die Beitragsdatei des Studios (format, lizenzen[]), wie
     tools/beitrag-aufnehmen.js sie liest. */
  if (b.format !== FORMAT) m.push('format ist nicht ' + FORMAT);
  const l = (Array.isArray(b.lizenzen) ? b.lizenzen : []).find((x) => x && x.spdx === LIZENZ) || {};
  if (l.spdx !== LIZENZ) m.push('Lizenz ' + LIZENZ + ' fehlt (das Feldregister steht unter CC0)');
  if (l.zugestimmt !== true) m.push('der Lizenz ist nicht zugestimmt');
  if (l.zugestimmt === true && !Z.isoTag(l.datum)) m.push('Lizenz-Zustimmung ohne Tag (JJJJ-MM-TT)');
  const n = b.nennung;
  if (!n || typeof n.zugestimmt !== 'boolean') m.push('nennung.zugestimmt fehlt (ja oder nein)');
  else if (n.zugestimmt) {
    if (!Z.isoTag(n.datum)) m.push('Nennung ohne Tag der Zustimmung (JJJJ-MM-TT)');
    if (!n.orcid && !n.name) m.push('Nennung ohne Name und ohne ORCID');
    if (n.orcid && !Z.stelleForm(n.orcid)) m.push('nennung.orcid ist keine ORCID');
    if (n.name && (Z.autorForm(n.name) || {}).art !== 'name') m.push('nennung.name ist kein Name');
  }
  // Geantwortet wird an den Absender der Mail; eine Adresse in der Datei wäre eine zweite Stelle, die vor der Aufnahme zu bereinigen wäre.
  if ('kontakt' in b) m.push('kontakt gehört nicht in den Beitrag (geantwortet wird an den Absender der Mail)');
  const liste = b.inhalt && b.inhalt.zuordnungen;
  if (!Array.isArray(liste) || !liste.length) m.push('inhalt.zuordnungen fehlt oder ist leer');
  else if (liste.length > HOECHSTENS) m.push('mehr als ' + HOECHSTENS + ' Zuordnungen in einem Beitrag');
  return m;
}

/** Der Vorschlag als Zeilen in der Form von bereiche/bezuege.json, Stufe „vorgeschlagen“. */
function alsZeilen(b) {
  const n = b.nennung || {};
  const orcid = n.zugestimmt && n.orcid ? Z.stelleForm(n.orcid) : null;
  const wer = !n.zugestimmt ? { vorgeschlagenVon: Z.EXTERN }
    : orcid ? { vorgeschlagenVon: 'https://orcid.org/' + orcid.id, ...(n.name ? { vorgeschlagenVonName: n.name } : {}), nennungAm: n.datum }
      : { vorgeschlagenVon: n.name, nennungAm: n.datum };
  const tag = /^\d{4}-\d{2}-\d{2}/.exec(String(b.erstellt || ''));
  return (b.inhalt.zuordnungen || []).map((v) => ({
    kennung: v.kennung, datensatz: v.datensatz, ziel: v.ziel, ...(v.vokabular !== undefined ? { vokabular: v.vokabular } : {}),
    fassung: v.fassung === undefined ? undefined : String(v.fassung), grad: v.grad, stufe: 'vorgeschlagen',
    begruendung: typeof v.begruendung === 'string' ? v.begruendung.trim() : v.begruendung,
    ...wer, bestaetigtVon: '', datum: tag ? tag[0] : '',
  }));
}

const ort = (z) => z.kennung + ' → ' + z.datensatz + ' ' + z.ziel + ' (' + z.fassung + ')';
const schluessel = (z) => [z.kennung, z.datensatz, z.ziel, z.fassung].join('\u0000');

/** Prüft einen Beitrag. opts: bestand (Tabelle wie bezuege.json), lock, quellOrdner, kennungen (Set). Entscheidet nichts. */
function zuordnungVorschlagPruefen(beitrag, opts = {}) {
  const bestand = opts.bestand || require('./lib/feldkatalog-voll.js').bezuegeVoll();   // volle Bezüge (18.12.2026)
  const lock = opts.lock || lesenJson(QUELLEN_PFAD);
  const kennungen = opts.kennungen || kennungenLesen();
  const befunde = huelleMaengel(beitrag).map((text) => ({ art: 'huelle', text }));
  if (befunde.some((b) => /inhalt\.zuordnungen|kein JSON/.test(b.text))) return { befunde, zeilen: [] };
  const zeilen = alsZeilen(beitrag);
  for (const z of zeilen) {
    if (typeof z.begruendung === 'string' && z.begruendung.length < BEGRUENDUNG_MIN) befunde.push({ art: 'format', text: ort(z) + ': Begründung kürzer als ' + BEGRUENDUNG_MIN + ' Zeichen' });
    if (typeof z.kennung === 'string' && !kennungen.has(z.kennung)) befunde.push({ art: 'kennung-unbekannt', text: ort(z) + ': die Kennung steht nicht im Feldkatalog' });
  }
  // Dieselbe Prüfung wie der Bestand, nur über die neuen Zeilen; die Hülle hat die Nennung schon geprüft.
  for (const b of Z.pruefen({ tabelle: { zeilen }, lock, quellOrdner: opts.quellOrdner || null }).befunde) befunde.push(b);
  const da = new Map((bestand.zeilen || []).map((z) => [schluessel(z), z]));
  for (const z of zeilen) {
    const alt = da.get(schluessel(z));
    if (alt) befunde.push({ art: 'schon-im-register', text: ort(z) + ': steht schon im Register (Stufe ' + alt.stufe + ', Grad ' + alt.grad + ')' });
  }
  const neu = new Set(zeilen.map((z) => z.kennung));
  const zusammen = Z.pruefen({ tabelle: { zeilen: (bestand.zeilen || []).concat(zeilen) }, lock }).befunde;
  for (const b of zusammen) if (b.art === 'widerspruch' && [...neu].some((k) => b.text.startsWith(k + ' '))) befunde.push(b);
  return { befunde, zeilen };
}

/* ── PDF mit QR (Bibliotheken aus dem Kern, wie die Zuordnungs-Übersicht) ─────────────────────────── */
function berichtPdf({ quelle, ergebnis }) {
  const sssom = require('./lib/feldregister-sssom.js');
  const { jsPDF } = sssom.kernBibliotheken();
  const P = sssom.pdfText;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: P('Feldregister – Prüfung eines Zuordnungs-Vorschlags'), author: 'Vivodepot GmbH', creator: 'Vivodepot-Feldregister' });
  doc.setLanguage('de-DE');
  const R = 15;
  const ziel = ergebnis.zeilen[0] ? REGISTER_FELD + ergebnis.zeilen[0].kennung : 'https://register.vivodepot.de/';
  const m = sssom.qrMatrix(ziel);
  const g = 30 / (m.length + 8);
  for (const l of sssom.laeufe(m)) doc.rect(210 - R - 30 + (l.c + 4) * g, R + (l.r + 4) * g, l.n * g, g, 'F');
  doc.setFontSize(6); doc.text(P(ziel), 210 - R - 30, R + 33);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
  doc.text(P('Prüfung eines Zuordnungs-Vorschlags'), R, R + 5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  let y = R + 13;
  // Der Pfeil steht nicht im WinAnsi-Satz der PDF-Schrift; im Bericht steht dafür „->“.
  const zeile = (t) => { for (const s of doc.splitTextToSize(P(String(t).replace(/→/g, '->')), 210 - 2 * R - 36)) { if (y > 280) { doc.addPage(); y = R; } doc.text(s, R, y); y += 4.4; } };
  zeile('Eingang: ' + path.basename(quelle));
  zeile('Ergebnis: ' + (ergebnis.befunde.length ? ergebnis.befunde.length + ' Befund(e), bitte ändern und erneut einreichen' : 'ohne Befund, liegt der Redaktion zur Aufnahme vor'));
  y += 3;
  for (const z of ergebnis.zeilen) zeile('• ' + ort(z) + ', Grad ' + z.grad);
  y += 3;
  for (const b of ergebnis.befunde) zeile('Befund ' + b.art + ': ' + b.text);
  return Buffer.from(doc.output('arraybuffer'));
}

/* ── Selbsttest gegen Fixtures (ohne --datei) ──────────────────────────────────────────────────────
   Die gültige Einreichung muss durchgehen, jede ungültige muss genau die erwartete Art Befund liefern. */
const FIXTURES_ERWARTUNG = Object.freeze({
  'gueltig.json': [],
  'gueltig-ohne-nennung.json': [],
  'ohne-lizenz.json': ['huelle'],
  'nennung-ohne-tag.json': ['format', 'huelle'],   // die Hülle und die Zeile (Name ohne nennungAm) melden es beide
  'kennung-unbekannt.json': ['kennung-unbekannt'],
  'fassung-nicht-gepinnt.json': ['quelle-nicht-gepinnt'],
  'ziel-fehlt.json': ['ziel-fehlt'],
  'schon-im-register.json': ['schon-im-register'],
  'widerspruch-exakt.json': ['widerspruch'],
});
function fixtureUmgebung() {
  return { bestand: lesenJson(path.join(Z.FIXTURE, 'bezuege.json')), lock: lesenJson(path.join(Z.FIXTURE, 'bezuege-quellen.json')), quellOrdner: Z.FIXTURE_QUELLEN };
}
function selbsttest() {
  const umgebung = { ...fixtureUmgebung(), kennungen: kennungenLesen() };
  let alle = true;
  for (const [datei, erwartet] of Object.entries(FIXTURES_ERWARTUNG)) {
    const r = zuordnungVorschlagPruefen(lesenJson(path.join(FIXTURES_ORDNER, datei)), umgebung);
    const arten = [...new Set(r.befunde.map((b) => b.art))].sort();
    const richtig = JSON.stringify(arten) === JSON.stringify(erwartet);
    if (!richtig) alle = false;
    console.log((richtig ? 'OK   ' : 'FEHL ') + datei + ' — erwartet [' + erwartet.join(', ') + '], erhalten [' + arten.join(', ') + ']');
    if (!richtig) for (const b of r.befunde) console.log('       ' + b.art + ': ' + b.text);
  }
  console.log(alle ? 'Selbsttest: alle Fixtures wie erwartet.' : 'Selbsttest: FEHLGESCHLAGEN.');
  return alle;
}

function main(argv) {
  const wert = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  const datei = wert('--datei');
  if (!datei) { if (argv.length) { console.error('zuordnung-vorschlag-pruefen: unbekannter Aufruf (--datei <beitrag.json>)'); return 2; } return selbsttest() ? 0 : 1; }
  let beitrag;
  try { beitrag = lesenJson(path.resolve(datei)); } catch (e) { console.error('zuordnung-vorschlag-pruefen: ' + datei + ' nicht lesbar oder kein JSON — ' + e.message); return 2; }
  const r = zuordnungVorschlagPruefen(beitrag, { quellOrdner: wert('--quellordner') ? path.resolve(wert('--quellordner')) : null });
  for (const b of r.befunde) console.log('BEFUND ' + b.art + ': ' + b.text);
  console.log('[zuordnung-vorschlag] ' + r.zeilen.length + ' Zuordnung(en) · ' + (r.befunde.length ? r.befunde.length + ' Befund(e)' : 'ohne Befund'));
  if (argv.includes('--json')) console.log(JSON.stringify(r.zeilen, null, 2));
  if (wert('--pdf')) fs.writeFileSync(path.resolve(wert('--pdf')), berichtPdf({ quelle: datei, ergebnis: r }));
  return r.befunde.length ? 1 : 0;
}

module.exports = { zuordnungVorschlagPruefen, huelleMaengel, alsZeilen, berichtPdf, fixtureUmgebung, kennungenLesen, FIXTURES_ORDNER, FIXTURES_ERWARTUNG, LIZENZ };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
