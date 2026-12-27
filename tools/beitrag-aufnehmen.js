#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   beitrag-aufnehmen.js — einen Beitrag (Sprachmodul oder Zuordnung) prüfen und in den Kanon schreiben
   ────────────────────────────────────────────────────────────────────────────
   Eingang ist die Beitragsdatei, die das Studio erzeugt (Format `vivodepot-beitrag@1`: beitragArt, erstellt, lizenzen[],
   nennung, inhalt). Derselbe Weg gilt für die Einreichung per Mail/QR-Abholung und für einen Pull Request: Aus einem Pull
   Request wird NUR die Beitragsdatei gelesen. Kein Commit wird übernommen (kein Cherry-pick, kein Merge, kein Squash); der
   Commit entsteht neu, von der aufnehmenden Rolle, mit der Kennung des Repos. Darum steht keine fremde Autorenzeile im Verlauf.

   Was geschrieben wird:
     --ziel <datei>          der Inhalt des Beitrags als Moduldatei (JSON).
     bereiche/mitwirkende.json   nur mit nennung.zugestimmt: art, gegenstand, fassung, name, optional orcid, nennungAm.
     stdout                  die Commit-Nachricht. Sie trägt weder Namen noch Adresse noch einen Trailer `Co-authored-by`.

   Was abgewiesen wird (Ausgang 1, nichts geschrieben): ein Feld `kontakt` an beliebiger Stelle; eine E-Mail-Adresse in
   irgendeinem Wert; ein anderes Format; eine fehlende Pflichtlizenz (zuordnung: CC0-1.0, sprache: siehe unten) oder eine
   Lizenz ohne zugestimmt: true; eine unbekannte SPDX-Kennung. Pflicht ist je Sprachbeitrag die Lizenz seiner Kennungen
   (Oberfläche → EUPL-1.2, Vorlagen-Wortlaut → LicenseRef-Vivodepot-Vorlagen), bei einem Pull Request zusätzlich die
   angehakte Zeile in der Erklärung.

   Der Name wird nie als Copyright-Zeile geführt (EUPL Art. 5), nur in der Mitwirkenden-Quelle. Release-Notizen berührt das
   Werkzeug nicht.

   Autor (DSE Ziffer 4, Entscheidung 5 b): Das Werkzeug bricht ab, wenn `git config user.email` im Baum keine Adresse von
   Vivodepot ist, und nennt den Commit mit --author "Vivodepot <register@vivodepot.de>".
   Pull Request (5 c): --pr <adresse> --pr-konto <konto> --pr-tag <JJJJ-MM-TT> --pr-erklaerung <datei> --nachweis <ordner> sichert
   nur die Erklärung (Adresse, Kontoname, Tag, Text, Prüfsumme der Beitragsdatei) und die Beitragsdatei, außerhalb jedes Git-Baums.
   --verwerfen <nachweisdatei> löscht beides bei Ablehnung oder Rückzug. Der Pull Request wird nie gemergt.
   Bringt der Pull Request keine Beitragsdatei mit (Weg „JSON bearbeiten und Pull Request“ im Issue-Formular), ersetzt
   --pr-modul <geänderte Textsatz-Datei> die Beitragsdatei: die Hülle entsteht aus Modul und Erklärung (huelleAusPr).
   Zuordnung aus dem Issue „Map this field“: --issue-zuordnung --pr <Issue-Adresse> --pr-erklaerung <Text des Issues> baut die
   Hülle aus den Feldern (huelleAusIssueZuordnung). Ohne angehakte CC0-Zeile wird abgewiesen. Aufgenommen wird eine Zuordnung
   als Zeile in bereiche/bezuege.json, nach derselben Prüfung wie jeder Vorschlag (tools/zuordnung-vorschlag-pruefen.js).

   --widerruf <name> [--gegenstand <k>]   entfernt die Einträge dieses Namens (optional nur zu einem Gegenstand) aus
                                           bereiche/mitwirkende.json; die nächste Fassung erscheint ohne ihn.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ohneGitUmgebung } = require('./lib/ohne-git-umgebung.js');

const FORMAT = 'vivodepot-beitrag@1';
/* Welche Erklärung ein Sprachbeitrag braucht, folgt aus seinen Kennungen (LICENSING.md; Wortlaut-Blatt Lizenz Teile 4 und 5):
   Oberfläche und Hilfe (strings:*, hilfe:*, die Texte von Studio, Aussteller und Teiler, das Modul der Lese-App) → EUPL-1.2; jeder andere Text ist Vorlagen-Wortlaut → Nutzungsrecht
   (LicenseRef-Vivodepot-Vorlagen). Dieselbe Regel wie beitragHakenArten im Studio. Zuordnungen: CC0-1.0. */
const OBERFLAECHE = /^(?:strings|hilfe|studio|issuer|teiler):/;
const OBERFLAECHE_MODUL = 'textsatz-lese-app';   // die Lese-App führt ihre Texte ohne Präfix, erkannt am Modultyp
const HAKEN = Object.freeze({
  eupl: Object.freeze({ spdx: 'EUPL-1.2', pr: /EUPL-1\.2/ }),
  nutzungsrecht: Object.freeze({ spdx: 'LicenseRef-Vivodepot-Vorlagen', pr: /Nutzungsrecht|right of use/i }),
  /* Zuordnungen (Feldregister unter CC0). Der Pflicht-Haken steht im Formular .github/ISSUE_TEMPLATE/map-field.yml (18.12.2026);
     eine Zuordnung ohne angehakte Zeile wird abgewiesen. */
  cc0: Object.freeze({ spdx: 'CC0-1.0', pr: /CC0/ }),
});
function hakenArten(b) {
  if (!b || b.beitragArt !== 'sprache') return [];
  const ks = Object.keys((b.inhalt && b.inhalt.texte) || {});   // Textsatz-Modul: { modulTyp, sprache, moduleVersion, texte }
  const arten = [];
  const oberflaeche = (k) => b.inhalt.modulTyp === OBERFLAECHE_MODUL || OBERFLAECHE.test(k);
  if (ks.some(oberflaeche)) arten.push('eupl');
  if (ks.some((k) => !oberflaeche(k))) arten.push('nutzungsrecht');
  return arten;
}
/* Die Haken, die eine Erklärung im Pull Request oder Issue tragen muss: je Sprachbeitrag nach seinen Kennungen, je Zuordnung CC0. */
function hakenFuer(b) { return b && b.beitragArt === 'zuordnung' ? ['cc0'] : hakenArten(b); }
function pflichtLizenzen(b) {
  if (b.beitragArt === 'zuordnung') return ['CC0-1.0'];
  if (b.beitragArt === 'sprache') return hakenArten(b).map((a) => HAKEN[a].spdx);
  return null;
}
/* Pull Request/Issue: GitHub erzwingt die Haken der Vorlage nicht. Die Erklärung muss je nötiger Art eine angehakte Zeile
   ([x]) mit dem Kennwort des Hakens tragen. */
/* Pull Request oder Issue ohne Beitragsdatei: Die Hülle entsteht aus dem geänderten Textsatz-Modul und der Erklärung (Text der
   PR-Vorlage bzw. des Issue-Formulars). Lizenzen: je nötiger Art die angehakte Zeile. Nennung: das angehakte Häkchen „(freiwillig)“
   bzw. „(optional)“, dazu Name und ORCID aus den Feldern der Vorlage („Name für die Nennung / Name to be shown:“, „ORCID (optional):“)
   oder des Formulars (### Name to be shown, ### ORCID (optional)). „_No response_“ zählt als leer. */
function prFeld(text, muster) {
  const zeilen = String(text || '').split(/\r?\n/);
  for (let i = 0; i < zeilen.length; i++) {
    const z = zeilen[i];
    const m = z.match(new RegExp('^\\s*(?:' + muster + ')[^:\\n]*:\\s*(.*)$', 'i'));
    if (m && m[1].trim()) return m[1].trim();
    if (new RegExp('^\\s*###\\s*(?:' + muster + ')', 'i').test(z)) {
      for (let k = i + 1; k < zeilen.length && !/^\s*###/.test(zeilen[k]); k++) {
        const w = zeilen[k].trim();
        if (w) return w === '_No response_' ? '' : w;
      }
    }
  }
  return '';
}
const angehakteZeilen = (erklaerung) => String(erklaerung || '').split(/\r?\n/).filter((z) => /^\s*[-*]?\s*\[[xX]\]/.test(z));
/* Lizenzen und Nennung aus den angehakten Zeilen einer Erklärung: ein Weg für Pull Request und Issue-Formular. */
function erklaerungLesen(roh, erklaerung, tag, quelle) {
  const angehakt = angehakteZeilen(erklaerung);
  const lizenzen = hakenFuer(roh).filter((a) => angehakt.some((z) => HAKEN[a].pr.test(z)))
    .map((a) => ({ spdx: HAKEN[a].spdx, zugestimmt: true, datum: tag, quelle }));
  return Object.assign(roh, { lizenzen, nennung: nennungLesen(angehakt, erklaerung, tag) });
}
function huelleAusPr({ modul, erklaerung, tag }) {
  return erklaerungLesen({ format: FORMAT, beitragArt: 'sprache', erstellt: tag, inhalt: modul }, erklaerung, tag, 'pull-request');
}
function nennungLesen(angehakt, erklaerung, tag) {
  const mitNennung = angehakt.some((z) => /^\s*[-*]?\s*\[[xX]\]\s*\((?:freiwillig|optional)\)/i.test(z));
  const nennung = { zugestimmt: mitNennung };
  if (mitNennung) {
    nennung.datum = tag;
    const name = prFeld(erklaerung, 'Name für die Nennung|Name to be shown');
    if (name) nennung.name = name.replace(/^Name to be shown:\s*/i, '');
    const orcid = prFeld(erklaerung, 'ORCID');
    if (orcid) nennung.orcid = orcid;
  }
  return nennung;
}

/* Issue „Map this field“ (.github/ISSUE_TEMPLATE/map-field.yml): die Felder unter ihren Überschriften. Der Standard samt Fassung
   wird über die Quellenliste aufgelöst (datensatz oder Paketname in der Angabe, die Fassung als letztes Wort); der Grad über SKOS
   wie in tools/lib/feldregister-sssom.js. Fehlt etwas, bleibt es leer und die Prüfung der Zuordnung meldet es. */
const SKOS_GRAD = Object.freeze({ exact: 'exakt', close: 'naeherung', narrower: 'eng', broader: 'weit' });
function abschnitt(text, titel) {
  const zeilen = String(text || '').split(/\r?\n/);
  const i = zeilen.findIndex((z) => z.trim().toLowerCase() === '### ' + titel.toLowerCase());
  if (i < 0) return '';
  const raus = [];
  for (let k = i + 1; k < zeilen.length && !/^\s*###/.test(zeilen[k]); k++) if (zeilen[k].trim()) raus.push(zeilen[k].trim());
  const w = raus.join(' ');
  return w === '_No response_' ? '' : w;
}
/* Vokabular (18.12.2026): Wo die Quellenliste ihre Dateien je Vokabular pinnt (FHIR IPS, FHIR R4, SEMIC Core Person, I14Y …),
   gilt eine Zuordnung nur mit dem Vokabular. Es wird aus der Angabe gelesen: der längste Vokabularname der Quellenliste, der in
   ihr steht (so findet „FHIR IPS 2.0.1“ den Datensatz fhir-ips auch ohne seine Kennung), sonst das eine Vokabular des Datensatzes.
   Die Fassung ist die längste gepinnte Fassung, die in der Angabe steht („RFC 6350“), sonst das letzte Wort. */
const laengste = (liste) => liste.sort((a, b) => b.length - a.length)[0];
function huelleAusIssueZuordnung({ erklaerung, tag, quellen }) {
  const standard = abschnitt(erklaerung, 'Target standard and version');
  const klein = standard.toLowerCase();
  const alle = ((quellen && quellen.quellen) || []).filter(Boolean);
  const steht = (w) => w && klein.includes(String(w).toLowerCase());
  const vokName = laengste([...new Set(alle.flatMap((x) => (x.dateien || []).map((d) => d.vokabular)))].filter(steht));
  const q = alle.find((x) => steht(x.datensatz) || (x.paket && steht(String(x.paket).split(' (')[0])))
    || (vokName ? alle.find((x) => (x.dateien || []).some((d) => d.vokabular === vokName)) : undefined);
  const dateien = (q && q.dateien) || [];
  const vokabulare = [...new Set(dateien.map((d) => d.vokabular).filter((v) => v !== undefined))];
  const vokabular = vokabulare.includes(vokName) ? vokName : (vokabulare.length === 1 ? vokabulare[0] : undefined);
  const fassungen = dateien.filter((d) => vokabular === undefined || d.vokabular === vokabular).map((d) => d.fassung).filter((f) => f !== undefined && steht(f));
  const art = (abschnitt(erklaerung, 'Kind of correspondence').match(/^\w+/) || [''])[0].toLowerCase();
  const zuordnung = {
    kennung: abschnitt(erklaerung, 'Field'),
    datensatz: q ? q.datensatz : '',
    ziel: abschnitt(erklaerung, 'Target element or code'),
    ...(vokabular !== undefined ? { vokabular } : {}),
    fassung: laengste(fassungen.map(String)) || standard.split(/\s+/).pop() || '',
    grad: SKOS_GRAD[art] || '',
    begruendung: abschnitt(erklaerung, 'Source of the mapping'),
  };
  return erklaerungLesen({ format: FORMAT, beitragArt: 'zuordnung', erstellt: tag, inhalt: { zuordnungen: [zuordnung] } }, erklaerung, tag, 'issue');
}

function prErklaerungPruefen(b, erklaerung) {
  const angehakt = String(erklaerung || '').split(/\r?\n/).filter((z) => /^\s*[-*]?\s*\[[xX]\]/.test(z));
  return hakenFuer(b).filter((a) => !angehakt.some((z) => HAKEN[a].pr.test(z)))
    .map((a) => 'im Pull Request ist der Haken ' + a + ' nicht gesetzt');
}
const BEKANNTE_SPDX = Object.freeze(['EUPL-1.2', 'CC0-1.0', 'LicenseRef-Vivodepot-Vorlagen']);
const MITWIRKENDE = path.join('bereiche', 'mitwirkende.json');
const EMAIL = /[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/;
const ORCID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
/* Prüfziffer nach ISO 7064 MOD 11-2, wie checkedIdValid im Studio. */
function orcidGueltig(o) {
  const t = String(o || '').trim();
  if (!ORCID.test(t)) return false;
  const z = t.replace(/-/g, '');
  let summe = 0;
  for (let i = 0; i < 15; i++) summe = (summe + Number(z[i])) * 2;
  const rest = (12 - (summe % 11)) % 11;
  return z[15] === (rest === 10 ? 'X' : String(rest));
}
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
/* Autor jedes Aufnahme-Commits (DSE Ziffer 4, Entscheidung 5 b; Adresse festgelegt 07.12.2026). */
const AUTOR = 'Vivodepot <register@vivodepot.de>';
const EIGENE_DOMAIN = /@vivodepot\.de$/i;

/* Jeder Schlüssel und jeder Text des Beitrags, rekursiv. */
function* begehen(x, weg) {
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) yield* begehen(x[i], weg + '[' + i + ']'); return; }
  if (x && typeof x === 'object') {
    for (const k of Object.keys(x)) { yield { weg: weg + '.' + k, schluessel: k }; yield* begehen(x[k], weg + '.' + k); }
    return;
  }
  if (typeof x === 'string') yield { weg, text: x };
}

function pruefen(b) {
  const fehler = [];
  if (!b || typeof b !== 'object' || Array.isArray(b)) return ['Beitrag ist kein Objekt'];
  for (const s of begehen(b, '$')) {
    if (s.schluessel === 'kontakt') fehler.push('Feld kontakt bei ' + s.weg + ' (die Beitragsdatei trägt keine Kontaktadresse)');
    if (s.schluessel !== undefined && EMAIL.test(s.schluessel)) fehler.push('E-Mail-Adresse als Schlüssel bei ' + s.weg);
    if (s.text !== undefined && EMAIL.test(s.text)) fehler.push('E-Mail-Adresse bei ' + s.weg);
  }
  if (b.format !== FORMAT) fehler.push('format ist nicht ' + FORMAT);
  if (b.beitragArt !== 'sprache' && b.beitragArt !== 'zuordnung') fehler.push('beitragArt ist weder sprache noch zuordnung');
  if (typeof b.erstellt !== 'string' || !DATUM.test(b.erstellt)) fehler.push('erstellt ist kein Datum JJJJ-MM-TT');
  const liz = Array.isArray(b.lizenzen) ? b.lizenzen : [];
  for (const l of liz) {
    if (!l || BEKANNTE_SPDX.indexOf(l.spdx) < 0) fehler.push('unbekannte SPDX-Kennung ' + (l && l.spdx));
    else if (l.zugestimmt !== true) fehler.push('Lizenz ' + l.spdx + ' ohne Zustimmung');
  }
  const pflicht = pflichtLizenzen(b) || [];
  if (b.beitragArt === 'sprache' && !pflicht.length) fehler.push('Sprachbeitrag ohne Texte');
  for (const p of pflicht) if (!liz.some((l) => l && l.spdx === p && l.zugestimmt === true)) fehler.push('Pflichtlizenz ' + p + ' fehlt');
  const n = b.nennung;
  if (!n || typeof n !== 'object') fehler.push('nennung fehlt');
  else if (n.zugestimmt === true) {
    if (typeof n.name !== 'string' || !n.name.trim()) fehler.push('Nennung zugestimmt, aber kein Name');
    if (typeof n.datum !== 'string' || !DATUM.test(n.datum)) fehler.push('Nennung ohne Datum');
    if (n.orcid !== undefined && !orcidGueltig(n.orcid)) fehler.push('orcid hat nicht die Form 0000-0000-0000-000X mit gültiger Prüfziffer');
  } else if (n.name !== undefined || n.orcid !== undefined) fehler.push('Name oder ORCID ohne Zustimmung zur Nennung');
  if (!b.inhalt || typeof b.inhalt !== 'object') fehler.push('inhalt fehlt');
  return fehler;
}

function mitwirkendeLesen(baum) {
  const p = path.join(baum, MITWIRKENDE);
  if (!fs.existsSync(p)) return { beitraege: [] };
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!j || !Array.isArray(j.beitraege)) throw new Error(MITWIRKENDE + ' hat keinen Kopf beitraege: []');
  return j;
}
function mitwirkendeSchreiben(baum, j) {
  const p = path.join(baum, MITWIRKENDE);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
}

function nachricht(b, gegenstand) {
  return 'Beitrag aufgenommen: ' + b.beitragArt + ' ' + gegenstand + '\n\n'
    + 'Aufgenommen über tools/beitrag-aufnehmen.js aus der Beitragsdatei (' + FORMAT + '), Lizenz '
    + b.lizenzen.filter((l) => l.zugestimmt === true).map((l) => l.spdx).join(', ') + '.\n';
}

/* Zuordnung: dieselbe Prüfung wie jeder Vorschlag und der Bestand (tools/zuordnung-vorschlag-pruefen.js), gegen die Tabelle des
   Baums. Aufgenommen wird als Zeile der Stufe „vorgeschlagen“ in bereiche/bezuege.json; die Nennung steht in der Zeile
   (vorgeschlagenVon, nennungAm), das Register führt sie in seine Mitwirkenden-Liste. Keine zweite Datei, kein Eintrag in
   bereiche/mitwirkende.json. */
const BEZUEGE = path.join('bereiche', 'bezuege.json');
function zuordnungAufnehmen({ beitrag, baum, gegenstand }) {
  const fehler = pruefen(beitrag);
  if (fehler.length) return { ok: false, fehler };
  const V = require('./zuordnung-vorschlag-pruefen.js');
  const imBaum = (rel) => { const p = path.join(baum, rel); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
  // Die vollen Bezüge des Baums (18.12.2026: öffentlicher Teil und Modul der Vorlagenfelder, tools/lib/feldkatalog-voll.js).
  const FV = require('./lib/feldkatalog-voll.js');
  const bestand = imBaum(BEZUEGE) ? FV.bezuegeVoll(baum) : { zeilen: [] };
  const lock = imBaum(path.join('bereiche', 'bezuege-quellen.json')) || undefined;
  const katalog = path.join(baum, 'bereiche', 'feldkatalog.json');
  // Der volle Katalog des Baums (öffentlicher Teil und Modul der Vorlagenfelder, 18.12.2026).
  const kennungen = fs.existsSync(katalog) ? new Set(require('./lib/feldkatalog-voll.js').feldkatalogVoll(baum).felder.map((f) => f.kennung)) : undefined;
  const r = V.zuordnungVorschlagPruefen(beitrag, { bestand, lock, kennungen });
  if (r.befunde.length) return { ok: false, fehler: r.befunde.map((b) => b.art + ': ' + b.text) };
  bestand.zeilen = (bestand.zeilen || []).concat(r.zeilen);
  fs.mkdirSync(path.join(baum, 'bereiche'), { recursive: true });
  const geschrieben = FV.bezuegeSchreiben(bestand, baum);
  return { ok: true, geschrieben, nachricht: nachricht(beitrag, gegenstand || r.zeilen.map((z) => z.kennung).join(', ')) };
}

function aufnehmen({ beitrag, baum, ziel, gegenstand, fassung }) {
  if (beitrag && beitrag.beitragArt === 'zuordnung') return zuordnungAufnehmen({ beitrag, baum, gegenstand });
  const fehler = pruefen(beitrag);
  if (!ziel) fehler.push('--ziel fehlt');
  if (!gegenstand) fehler.push('--gegenstand fehlt');
  if (!fassung) fehler.push('--fassung fehlt');
  if (fehler.length) return { ok: false, fehler };
  const zp = path.resolve(baum, ziel);
  fs.mkdirSync(path.dirname(zp), { recursive: true });
  fs.writeFileSync(zp, JSON.stringify(beitrag.inhalt, null, 2) + '\n');
  const geschrieben = [path.relative(baum, zp)];
  if (beitrag.nennung.zugestimmt === true) {
    const m = mitwirkendeLesen(baum);
    const e = { art: beitrag.beitragArt, gegenstand, fassung, name: beitrag.nennung.name.trim() };
    if (beitrag.nennung.orcid) e.orcid = String(beitrag.nennung.orcid);
    e.nennungAm = beitrag.nennung.datum;
    m.beitraege.push(e);
    mitwirkendeSchreiben(baum, m);
    geschrieben.push(MITWIRKENDE);
  }
  return { ok: true, geschrieben, nachricht: nachricht(beitrag, gegenstand) };
}

function widerrufen({ baum, name, gegenstand }) {
  const m = mitwirkendeLesen(baum);
  const vorher = m.beitraege.length;
  m.beitraege = m.beitraege.filter((e) => !(e.name === name && (!gegenstand || e.gegenstand === gegenstand)));
  const entfernt = vorher - m.beitraege.length;
  if (entfernt) mitwirkendeSchreiben(baum, m);
  return { entfernt };
}

/* (b) Wer committet, committet mit einer Adresse von Vivodepot. */
function autorPruefen(baum) {
  const r = spawnSync('git', ['-C', baum, 'config', 'user.email'], { encoding: 'utf8', env: ohneGitUmgebung() });
  const mail = (r.stdout || '').trim();
  return EIGENE_DOMAIN.test(mail) ? null : 'git user.email im Baum ist keine Adresse von Vivodepot (' + (mail ? 'fremd' : 'leer') + ')';
}

/* (c) Vom Pull Request nur eine Kopie der Erklärung: Adresse, Kontoname, Tag, Erklärungstext, Prüfsumme der Beitragsdatei.
   Nie Commits, Autorenzeilen, Adressen, Kommentare. Der Ordner liegt außerhalb jedes Git-Arbeitsbaums. */
const PR_ADRESSE = /^https:\/\/github\.com\/vivodepot\/vivodepot\/(pull|issues)\/(\d+)$/;
function imGitBaum(ordner) {
  let d = path.resolve(ordner);
  for (;;) { if (fs.existsSync(path.join(d, '.git'))) return true; const o = path.dirname(d); if (o === d) return false; d = o; }
}
function nachweisSichern({ ordner, prAdresse, kontoname, tag, erklaerung, beitragRoh }) {
  const fehler = [];
  const m = PR_ADRESSE.exec(String(prAdresse || ''));
  if (!m) fehler.push('Adresse ist keine von github.com/vivodepot/vivodepot/pull/<nr> oder /issues/<nr>');
  if (typeof kontoname !== 'string' || !/^[A-Za-z0-9-]{1,39}$/.test(kontoname)) fehler.push('Kontoname hat nicht die GitHub-Form');
  if (typeof tag !== 'string' || !DATUM.test(tag)) fehler.push('Tag ist kein Datum JJJJ-MM-TT');
  if (typeof erklaerung !== 'string' || !erklaerung.trim()) fehler.push('Erklärung leer');
  else if (EMAIL.test(erklaerung)) fehler.push('E-Mail-Adresse in der Erklärung');
  if (!ordner) fehler.push('--nachweis fehlt');
  else if (imGitBaum(ordner)) fehler.push('Nachweis-Ordner liegt in einem Git-Arbeitsbaum');
  if (fehler.length) return { ok: false, fehler };
  const crypto = require('crypto');
  const n = { prAdresse, kontoname, tag, erklaerung: erklaerung.trim(), beitragSha256: crypto.createHash('sha256').update(beitragRoh).digest('hex') };
  fs.mkdirSync(ordner, { recursive: true });
  const stamm = path.join(ordner, tag + (m[1] === 'pull' ? '-pr-' : '-issue-') + m[2]);
  fs.writeFileSync(stamm + '.json', JSON.stringify(n, null, 2) + '\n');
  fs.writeFileSync(stamm + '-beitrag.json', beitragRoh);
  return { ok: true, dateien: [stamm + '.json', stamm + '-beitrag.json'] };
}
function verwerfen(nachweisDatei) {
  const stamm = nachweisDatei.replace(/\.json$/, '');
  let n = 0;
  for (const p of [stamm + '.json', stamm + '-beitrag.json']) if (fs.existsSync(p)) { fs.unlinkSync(p); n++; }
  return n;
}

function arg(argv, name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }

if (require.main === module) {
  const argv = process.argv.slice(2);
  const baum = path.resolve(arg(argv, '--baum') || '.');
  const name = arg(argv, '--widerruf');
  if (name) {
    const r = widerrufen({ baum, name, gegenstand: arg(argv, '--gegenstand') });
    process.stdout.write('[beitrag-aufnehmen] widerrufen: ' + r.entfernt + ' Eintrag/Einträge entfernt\n');
    process.exit(r.entfernt ? 0 : 1);
  }
  const weg = arg(argv, '--verwerfen');
  if (weg) { const n = verwerfen(weg); process.stdout.write('[beitrag-aufnehmen] verworfen: ' + n + ' Datei(en)\n'); process.exit(n ? 0 : 1); }
  const datei = arg(argv, '--beitrag');
  const prModul = arg(argv, '--pr-modul');
  const issueZuordnung = argv.includes('--issue-zuordnung');
  if (!datei && !prModul && !issueZuordnung) { process.stderr.write('Aufruf: --beitrag <datei> --ziel <moduldatei> --gegenstand <kennung> --fassung <v> [--baum .]\n'); process.exit(2); }
  const autorFehler = autorPruefen(baum);
  if (autorFehler) { process.stderr.write('ABGEWIESEN ' + autorFehler + '\n'); process.exit(1); }
  let beitrag, roh;
  if (datei) {
    try { roh = fs.readFileSync(datei, 'utf8'); beitrag = JSON.parse(roh); } catch (e) { process.stderr.write('Beitragsdatei nicht lesbar: ' + e.message + '\n'); process.exit(1); }
  } else if (issueZuordnung) {
    if (!arg(argv, '--pr')) { process.stderr.write('ABGEWIESEN --issue-zuordnung nur zusammen mit --pr <Issue-Adresse>\n'); process.exit(1); }
    const erkl = arg(argv, '--pr-erklaerung') ? fs.readFileSync(arg(argv, '--pr-erklaerung'), 'utf8') : '';
    const qp = path.join(baum, 'bereiche', 'bezuege-quellen.json');
    beitrag = huelleAusIssueZuordnung({ erklaerung: erkl, tag: arg(argv, '--pr-tag'), quellen: fs.existsSync(qp) ? JSON.parse(fs.readFileSync(qp, 'utf8')) : null });
    roh = JSON.stringify(beitrag, null, 2) + '\n';
  } else {
    if (!arg(argv, '--pr')) { process.stderr.write('ABGEWIESEN --pr-modul nur zusammen mit --pr\n'); process.exit(1); }
    let modul;
    try { modul = JSON.parse(fs.readFileSync(prModul, 'utf8')); } catch (e) { process.stderr.write('Modul nicht lesbar: ' + e.message + '\n'); process.exit(1); }
    const erkl = arg(argv, '--pr-erklaerung') ? fs.readFileSync(arg(argv, '--pr-erklaerung'), 'utf8') : '';
    beitrag = huelleAusPr({ modul, erklaerung: erkl, tag: arg(argv, '--pr-tag') });
    roh = JSON.stringify(beitrag, null, 2) + '\n';
  }
  const pr = arg(argv, '--pr');
  let nachweis = null;
  if (pr) {
    const fb = pruefen(beitrag).concat(prErklaerungPruefen(beitrag, arg(argv, '--pr-erklaerung') && fs.readFileSync(arg(argv, '--pr-erklaerung'), 'utf8')));
    nachweis = fb.length ? { ok: false, fehler: fb } : nachweisSichern({ ordner: arg(argv, '--nachweis'), prAdresse: pr, kontoname: arg(argv, '--pr-konto'),
      tag: arg(argv, '--pr-tag'), erklaerung: arg(argv, '--pr-erklaerung') && fs.readFileSync(arg(argv, '--pr-erklaerung'), 'utf8'), beitragRoh: roh });
    if (!nachweis.ok) { for (const f of nachweis.fehler) process.stderr.write('ABGEWIESEN ' + f + '\n'); process.exit(1); }
  }
  const r = aufnehmen({ beitrag, baum, ziel: arg(argv, '--ziel'), gegenstand: arg(argv, '--gegenstand'), fassung: arg(argv, '--fassung') });
  if (!r.ok) {
    if (nachweis) for (const p of nachweis.dateien) fs.unlinkSync(p);
    for (const f of r.fehler) process.stderr.write('ABGEWIESEN ' + f + '\n'); process.exit(1);
  }
  if (nachweis) process.stderr.write('[beitrag-aufnehmen] Nachweis: ' + nachweis.dateien.join(', ') + '\n');
  process.stderr.write('[beitrag-aufnehmen] Commit: git commit --author "' + AUTOR + '" -F <nachricht>\n');
  process.stderr.write('[beitrag-aufnehmen] geschrieben: ' + r.geschrieben.join(', ') + '\n');
  process.stdout.write(r.nachricht);
}

module.exports = { FORMAT, HAKEN, hakenArten, hakenFuer, huelleAusPr, huelleAusIssueZuordnung, SKOS_GRAD, orcidGueltig, pflichtLizenzen, prErklaerungPruefen, MITWIRKENDE, AUTOR, pruefen, aufnehmen, widerrufen, nachricht, autorPruefen, nachweisSichern, verwerfen };
