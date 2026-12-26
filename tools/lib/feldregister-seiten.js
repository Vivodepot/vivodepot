'use strict';
/* ════════════════════════════════════════════════════════════════════════
   feldregister-seiten.js — die lesbare Fassung des Feldregisters (Schritt 1, 27.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Startseite mit Suche und Kacheln für Bereiche und Standards, je Bereich eine Tabelle (Bezeichnung vor Kennung, je Standard
   ein Platz), je Kennung eine Eintragsseite mit der Tabelle der Entsprechungen und je Fassung eine Abholseite mit den Dateien,
   ihren Prüfsummen und einem QR-Code auf diese Seite. Gerufen vom Erzeuger des Feldregisters; die Adressen
   feld/<kennung>/ (Seite und JSON-LD), die Dateien in der Wurzel und ihre Prüfsummen bleiben, wo sie sind.

   MODULE, NICHT VON HAND: die Zielstandards stehen in tools/feldregister-standards.json, die Texte je Sprache in
   tools/feldregister-texte.json (Abschnitt seiten), das Aussehen kommt aus den Formatvorlagen (tools/erscheinung/vd-formate.css,
   eingebacken in feldregister.css). Ein neuer Standard, eine neue Sprache oder ein anderes Erscheinungsbild ist ein neuer
   Moduleintrag; dieses Werkzeug ändert sich dafür nicht.

   SKRIPT NUR AUF DER STARTSEITE: die Suche läuft im Browser über einen Index, der in der Seite steht (kein Abruf). Darum trägt
   die Startseite den Rahmen-Schutz-Block des Kerns (B16-ADR-066), gelesen aus vivodepot.html beim Bau, nicht abgeschrieben
   (Probe zum Rahmenschutz ohne Header). Alle anderen Seiten sind ohne Skript.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const adressen = require('./feldregister-adressen.js');
const sssom = require('./feldregister-sssom.js');
const { FAVICON_LINK } = require('./navicon.js');

const REPO = path.join(__dirname, '..', '..');
const STANDARDS_PFAD = path.join(REPO, 'tools', 'feldregister-standards.json');
const TEXTE_PFAD = path.join(REPO, 'tools', 'feldregister-texte.json');
const CSS_DATEI = 'feldregister.css';
const BEREICH_ORDNER = 'bereich';
const FASSUNG_ORDNER = 'fassung';
const BASIS = 'https://register.vivodepot.de/';

const STANDARD_FELDER = ['datensatz', 'kurz', 'name', 'herausgeber', 'fassung', 'quelle'];
/* Hinterlegte Fassungen (DOI) aus dem Modul tools/feldregister-fassungen.json. */
const FASSUNGEN_PFAD = path.join(__dirname, '..', 'feldregister-fassungen.json');
function fassungenLesen(pfad) { return JSON.parse(fs.readFileSync(pfad || FASSUNGEN_PFAD, 'utf8')); }
function fassungEintrag(datum, pfad) { return (fassungenLesen(pfad).fassungen || []).find((e) => e.datum === datum) || null; }
const doiAdresse = (doi) => 'https://doi.org/' + doi;
function standardsLesen(pfad) {
  const liste = JSON.parse(fs.readFileSync(pfad || STANDARDS_PFAD, 'utf8')).standards;
  for (const s of liste) for (const k of STANDARD_FELDER) {
    const v = s[k];
    if (!v || (typeof v === 'object' && (!v.de || !v.en))) throw new Error('feldregister-seiten: Standard ' + (s.datensatz || '?') + ' ohne ' + k + (typeof v === 'object' ? ' (de/en)' : ''));
  }
  return liste;
}
const TEXTE = JSON.parse(fs.readFileSync(TEXTE_PFAD, 'utf8')).seiten;
const BEREICHE_AUFGELOEST = Object.freeze(JSON.parse(fs.readFileSync(TEXTE_PFAD, 'utf8')).bereicheAufgeloest || {});
const AMTLICHE_NAMEN = Object.freeze(JSON.parse(fs.readFileSync(TEXTE_PFAD, 'utf8')).amtlicheNamen || {});
/* Darstellung der Seiten als Einstellung im Modul (tools/feldregister-texte.json, Abschnitt darstellung). */
const DARSTELLUNG = JSON.parse(fs.readFileSync(TEXTE_PFAD, 'utf8')).darstellung || {};
const BEREICH_KACHELN = ['felderzahl', 'zuordnung'];
if (!BEREICH_KACHELN.includes(DARSTELLUNG.bereichKacheln)) throw new Error('feldregister-seiten: darstellung.bereichKacheln muss ' + BEREICH_KACHELN.join(' oder ') + ' sein');

function h(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function ersetzen(t, w) { return t.replace(/\{(\w+)\}/g, (m, k) => (w && w[k] !== undefined ? w[k] : m)); }
function t(k, sprache, w) {
  const e = TEXTE[k];
  if (!e || e[sprache] === undefined) throw new Error('feldregister-seiten: Text fehlt: ' + k + ' (' + sprache + ')');
  return ersetzen(e[sprache], w);
}
/* Text als CSS-Zeichenkette; alles außer ASCII als CSS-Escape, damit die Datei ohne Zeichensatzangabe gleich liest. */
function cssZeichenkette(text) {
  return '"' + String(text).replace(/[\\"]/g, (c) => '\\' + c).replace(/[^\x20-\x7e]/g, (c) => '\\' + c.codePointAt(0).toString(16) + ' ') + '"';
}
/* Name des Standards an einer Entsprechung: Kürzel und Vokabular, jedes nur einmal. Beginnt das Kürzel mit einem Wort des
   Vokabulars („FHIR“ in „FHIR R4“, „EHDS-LM“ bei „EHDS Logical Information Models“), steht das Vokabular allein. */
function standardName(s, e) {
  if (!e.vokabular) return s.kurz;
  const woerter = (x) => String(x).toLowerCase().split(/[\s-]+/);
  return woerter(e.vokabular).includes(woerter(s.kurz)[0]) ? e.vokabular : s.kurz + ' ' + e.vokabular;
}
/* Erlaubte Umbruchstellen in einer schon maskierten Kennung, hinter Doppelpunkt, Raute, Schrägstrich und Punkt. <wbr> trägt kein
   Zeichen: Kopieren und Vorlesen bleiben unverändert. */
function umbruchstellen(html) { return html.replace(/[:#/.](?=.)/g, '$&<wbr>'); }
/* Spalten der Entsprechungen; dieselbe Folge trägt den Tabellenkopf und, schmal, die Beschriftung je Block. */
const SPALTEN_ENTSPRECHUNG = ['spStandard', 'spZiel', 'spGrad', 'spFassung', 'spErfasst', 'spBestaetigt', 'spZustand'];
function datumDe(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? m[3] + '.' + m[2] + '.' + m[1] : iso; }

/* ── Zustand einer Entsprechung und eines Platzes ─────────────────────── */
const ZUSTAND = Object.freeze({
  bestaetigt: { zeichen: '●', text: 'zBestaetigt', rang: 4 },
  erfasst: { zeichen: '◐', text: 'zErfasst', rang: 3 },
  zuPruefen: { zeichen: '⚠', text: 'zZuPruefen', rang: 2 },
  strittig: { zeichen: '◇', text: 'zStrittig', rang: 1 },
  leer: { zeichen: '○', text: 'zLeer', rang: 0 },
});
function zustandVon(e) {
  if (!e) return 'leer';
  if (e.bestaetigtVon) return 'bestaetigt';
  if (e.stufe === 'zu-pruefen') return 'zuPruefen';
  if (e.stufe === 'strittig') return 'strittig';
  return 'erfasst';
}
/* Nur die Zustände des Auftrags (26.11.2026, Pkt. 3). Ein Platz ohne veröffentlichte Zuordnung ist leer — auch wenn intern
   eine Zuordnung vorliegt, die noch nicht veröffentlicht ist (f.entsprechungen trägt nur Veröffentlichtes). */
function platz(f, std) {
  const eigene = (f.entsprechungen || []).filter((e) => e.datensatz === std.datensatz);
  if (!eigene.length) return 'leer';
  return eigene.map(zustandVon).sort((a, b) => ZUSTAND[b].rang - ZUSTAND[a].rang)[0];
}
const GRAD = Object.freeze({ exakt: 'gExakt', naeherung: 'gNaeherung', eng: 'gEng', weit: 'gWeit' });

/* Standards, die auf den Seiten erscheinen: jeder Eintrag im Modul, je Standard ein Platz, auch die leeren (Konzept 27.11.2026).
   Veröffentlicht werden nur die Zuordnungen der Datensätze in VEROEFFENTLICHTE_BEZUEGE; die übrigen Plätze sind leer. */
function sichtbareStandards(standards) { return standards.filter((s) => s.zeigen !== false); }
const veroeffentlichtIn = (s, veroeffentlicht) => veroeffentlicht.includes(s.datensatz);

/* ── Stilblatt ────────────────────────────────────────────────────────── */
function cssText(formateZeilen) {
  const z = [];
  for (const zeile of formateZeilen) z.push(zeile);
  /* Anordnung und die Töne ohne Art in der Definition (Seitenfläche, Zustandszeichen, Status „angekündigt“). */
  z.push(':root { --seite: #FAF8F3; --status-warn: #9a5b1f; }');
  z.push('* { box-sizing: border-box; }');
  z.push('body { margin: 0; background: var(--seite); color: var(--ink); font-family: var(--font-inter); line-height: 1.55; }');
  z.push('main { max-width: 64rem; margin: 0 auto; padding: 2rem 1rem 3rem; }');
  z.push('.blatt { padding: 2rem; }');
  z.push('header.reg { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-bottom: 0.75rem; margin-bottom: 1.5rem; }');
  z.push('header.reg a { text-decoration: none; }');
  /* Sprachschalter in der Kopfleiste: Element segment der Formatvorlagen. */
  z.push('header.reg .vorschlag { margin-left: auto; }');
  z.push('header.reg .sprachen { display: inline-flex; margin-left: .75rem; }');
  // Schmal stehen Link und Sprachschalter untereinander am linken Rand.
  z.push('@media (max-width: 40rem) { header.reg .vorschlag, header.reg .sprachen { margin-left: 0; } }');
  z.push('header.reg .sprachen a { text-decoration: none; }');
  z.push('h1 { margin: 0.2rem 0 0.5rem; overflow-wrap: anywhere; }');
  z.push('h2 { margin: 2.2rem 0 0.8rem; }');
  z.push('p { margin: 0 0 1rem; }');
  z.push('.lead { max-width: 44rem; }');
  z.push('code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: var(--fs-role-hilfe); overflow-wrap: anywhere; }');
  z.push('a { color: var(--salbei-dunkel); }');
  z.push('.suche { max-width: 44rem; margin: 1.5rem 0 0.4rem; }');
  z.push('.suche label { display: block; margin-bottom: 0.3rem; }');
  z.push('.suche input { width: 100%; font: inherit; padding: 0.7rem 0.9rem; min-height: var(--treffer); }');
  z.push('#treffer { list-style: none; margin: 0.5rem 0 0; padding: 0; max-width: 44rem; }');
  z.push('#treffer li { padding: 0.45rem 0; border-bottom: 1px solid var(--line); }');
  z.push('#treffer small { display: block; }');
  z.push('.kacheln { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.75rem; }');
  z.push('.kachel { display: block; padding: 0.9rem 1rem; text-decoration: none; color: var(--ink); }');
  z.push('.kachel:hover, .kachel:focus { border-color: var(--salbei-dunkel); }');
  z.push('.kachel b { display: block; }');
  /* Balken als SVG mit Breite im Attribut: die Startseite trägt eine CSP ohne Inline-Stil-Attribute. */
  z.push('.balken { display: block; width: 100%; height: 0.35rem; border-radius: var(--radius-8); margin-top: 0.5rem; }');
  z.push('.balken .grund { fill: var(--line); } .balken .anteil { fill: var(--salbei-dunkel); }');
  z.push('.kachel .zeile { display: block; }');
  z.push('.stand { display: flex; gap: 0.5rem 2rem; flex-wrap: wrap; border-top: 1px solid var(--line); margin-top: 2.5rem; padding-top: 1rem; }');
  z.push('.tabwrap { overflow-x: auto; }');
  z.push('table { border-collapse: collapse; width: 100%; }');
  z.push('th, td { text-align: left; padding: 0.55rem 0.6rem; border-bottom: 1px solid var(--line); vertical-align: top; }');
  z.push('td.z { text-align: center; font-size: var(--fs-role-abschnitt); white-space: nowrap; }');
  /* Bereichstabelle: am Handy eine Karte je Feld, die Plätze als Marken mit Kurzname des Standards (aus dem Modul, im Markup). */
  z.push('td.z .k { display: none; }');
  z.push('.bez a { font-weight: var(--fw-semibold); }');
  z.push('.bez small { display: block; }');
  z.push('.legende { display: flex; gap: 0.4rem 1.2rem; flex-wrap: wrap; margin: 0.75rem 0 1rem; }');
  z.push('.zahlen { margin: 1rem 0 0; }');
  z.push('.dateien { display: grid; gap: 0.75rem; margin: 1rem 0; }');
  z.push('.datei { padding: 1rem; display: grid; grid-template-columns: 1fr auto; gap: 0.3rem 1rem; align-items: start; }');
  z.push('.datei .vd-knopf--haupt { display: inline-block; text-decoration: none; grid-row: 1 / span 3; grid-column: 2; align-self: center; }');
  z.push('.datei code { word-break: break-all; }');
  /* Entsprechungen am Rechner: feste Spalten, die Tabelle passt ganz in die Karte. Die Kennung des Zielfelds bricht an ihren
     Trennzeichen um (umbruchstellen), nur ein überlanges Wort auch dazwischen. */
  z.push('.entspr { table-layout: fixed; } .entspr th, .entspr td { padding-left: 0.4rem; padding-right: 0.4rem; } .entspr th { white-space: nowrap; }');
  z.push('.entspr td { overflow-wrap: anywhere; hyphens: auto; } .entspr code { hyphens: none; }');
  z.push('.entspr th:nth-child(1) { width: 17%; } .entspr th:nth-child(2) { width: 24.5%; } .entspr th:nth-child(3) { width: 8%; }'
    + ' .entspr th:nth-child(4) { width: 12%; } .entspr th:nth-child(5) { width: 14%; } .entspr th:nth-child(6) { width: 9%; } .entspr th:nth-child(7) { width: 15.5%; }');
  z.push('.qr { margin: 0; }');
  z.push('.kopf { display: grid; grid-template-columns: 1fr auto; gap: 1.5rem; align-items: start; }');
  z.push('.qr svg { width: 8rem; height: 8rem; display: block; }');
  z.push('.status-deprecated, .status-obsoleted { color: var(--status-warn); }');
  z.push('footer { border-top: 1px solid var(--line); margin-top: 3rem; padding-top: 1rem; }');
  z.push('@media (max-width: 40rem) { table.bereich thead { display: none; } table.bereich tr { display: block; border-bottom: 1px solid var(--line); padding: 0.6rem 0; }'
    + ' table.bereich td { display: block; border: 0; padding: 0; } table.bereich td.z { display: inline-block; margin: 0.35rem 0.9rem 0 0; font-size: var(--fs-role-gruppe); }'
    + ' td.z .k { display: inline; color: var(--ink2); font-size: var(--fs-role-hilfe); margin-right: 0.25rem; } }');
  z.push('@media (max-width: 40rem) { main { padding: 1rem 0.5rem 2rem; } .blatt { padding: 1.25rem 1rem; } .kopf { grid-template-columns: 1fr; } .datei { grid-template-columns: 1fr; } .datei .vd-knopf--haupt { grid-row: auto; grid-column: 1; justify-self: start; } }');
  /* Schmaler als die volle Karte (64rem wie main): je Entsprechung ein Block untereinander, die Spaltennamen davor; kein Querrollen. */
  const schmal = ['.entspr thead { display: none; }', '.entspr tr { display: block; border-bottom: 1px solid var(--line); padding: 0.5rem 0; }',
    '.entspr td { display: block; position: relative; border: 0; padding: 0.2rem 0 0.2rem 8rem; min-height: 1.6rem; }',
    '.entspr td::before { position: absolute; left: 0; top: 0.25rem; width: 7rem; color: var(--ink2); font-size: var(--fs-role-hilfe); white-space: nowrap; }',
    '.entspr td:empty { display: none; }'];
  /* Die Spaltennamen je Sprache der Seite (html lang), aus dem Modul. */
  for (const s of SPRACHEN) SPALTEN_ENTSPRECHUNG.forEach((k, i) => schmal.push('html[lang="' + s.code + '"] .entspr td:nth-child(' + (i + 1) + ')::before { content: ' + cssZeichenkette(t(k, s.code)) + '; }'));
  z.push('@media (max-width: 64rem) { ' + schmal.join(' ') + ' }');
  return z.join('\n') + '\n';
}

/* ── Sprachen (18.12.2026, Sprachschalter) ──────────────────────────────
   Je Sprache ein Seitenbaum, ohne Skript umgeschaltet: Deutsch an den festen Adressen, jede weitere Sprache unter ihrem
   Pfad (en/ …). Die Liste steht im Modul tools/feldregister-texte.json (Abschnitt sprachen); eine weitere Sprache ist eine
   weitere Zeile dort und eine weitere Spalte in seiten. Die Maschinendateien (JSON, JSON-LD, SSSOM, PDF) liegen einmal in der
   Wurzel und tragen alle Beschriftungen (U2-ADR-409, Nachtrag 18.12.2026). */
const SPRACHEN = Object.freeze(JSON.parse(fs.readFileSync(TEXTE_PFAD, 'utf8')).sprachen || []);
if (!SPRACHEN.length || SPRACHEN[0].pfad !== '') throw new Error('feldregister-seiten: sprachen: die erste Sprache liegt an den festen Adressen (pfad "")');
for (const s of SPRACHEN) if (!s.code || typeof s.pfad !== 'string' || !s.name) throw new Error('feldregister-seiten: sprachen: Eintrag ohne code, pfad oder name');
const sprachEintrag = (sp) => SPRACHEN.find((s) => s.code === sp) || SPRACHEN[0];
/* Wurzelpfad einer Sprache: '/' für die erste, '/en/' usw. */
const wurzel = (sp) => '/' + sprachEintrag(sp).pfad;
/* Beschriftung in der Sprache, sonst die der ersten Sprache (Kennungen ohne eigene Übersetzung). */
const inSprache = (o, sp) => (o && o[sp] !== undefined && o[sp] !== '' ? o[sp] : o && o[SPRACHEN[0].code]);
const datumIn = (datum, sp) => (datum && typeof datum === 'object' ? (datum[sp] || datum[SPRACHEN[0].code]) : datum);

/* ── Gemeinsamer Rahmen ───────────────────────────────────────────────── */
function seitenKopf({ titel, rel, sp, alternates, schutz, iconLinks }) {
  const z = ['<!doctype html>', '<html lang="' + h(sp) + '">', '<head>', '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + h(titel) + '</title>'];
  z.push('<link rel="canonical" href="' + h(BASIS + sprachEintrag(sp).pfad + rel) + '">');
  for (const s of SPRACHEN) z.push('<link rel="alternate" hreflang="' + h(s.code) + '" href="' + h(BASIS + s.pfad + rel) + '">');
  z.push('<link rel="alternate" hreflang="x-default" href="' + h(BASIS + rel) + '">');
  for (const a of alternates || []) z.push('<link rel="alternate" type="' + h(a.typ) + '" href="' + h(a.href) + '">');
  z.push('<link rel="license" href="' + adressen.LIZENZ.url + '">');
  z.push(iconLinks || FAVICON_LINK);
  if (schutz) z.push(schutz.kopf);
  z.push('<link rel="stylesheet" href="/' + CSS_DATEI + '">');
  z.push('</head>');
  z.push('<body class="vd-formate">');
  if (schutz) z.push(schutz.hinweis);
  z.push('<main class="vd-text"><div class="blatt vd-karte">');
  return z;
}
/* Der Schalter: das Element „segment“ der Formatvorlagen, wie im Designhandbuch (DE/EN). Die gezeigte Sprache ist der gewählte
   Knopf (aria-pressed, ohne Skript, ohne Wirkung), jede andere ein Link auf dieselbe Seite in ihrer Sprache. */
function sprachSchalter(sp, rel) {
  return '<nav class="vd-segment sprachen" aria-label="' + h(t('spracheWahl', sp)) + '">'
    + SPRACHEN.map((s) => (s.code === sp
      ? '<button type="button" class="vd-segment-knopf" aria-pressed="true" lang="' + h(s.code) + '">' + h(s.name) + '</button>'
      : '<a class="vd-segment-knopf" href="/' + h(s.pfad + rel) + '" hreflang="' + h(s.code) + '" lang="' + h(s.code) + '">' + h(s.name) + '</a>')).join('') + '</nav>';
}
/* Vorschlagen oder diskutieren: auf jeder Seite der Weg zum Formular „Map this field“; der Weg per E-Mail steht auf der Startseite daneben. */
const VORSCHLAG_URL = 'https://github.com/vivodepot/vivodepot/issues/new?template=map-field.yml';
/* Bezeichnung eines Felds als HTML. Ein amtlicher deutscher Name darin (tools/feldregister-texte.json, amtlicheNamen) steht in den
   anderen Sprachen als deutsch ausgezeichnet, mit Erklärung dahinter. */
function labelHtml(label, sp) {
  let aus = h(inSprache(label, sp));
  if (sp === SPRACHEN[0].code) return aus;
  for (const [name, erklaerung] of Object.entries(AMTLICHE_NAMEN)) {
    if (erklaerung[sp]) aus = aus.replace(h(name), '<span lang="' + h(SPRACHEN[0].code) + '">' + h(name) + '</span> (' + h(erklaerung[sp]) + ')');
  }
  return aus;
}
function kopfleiste(sp, rel, pfad) {
  return '<header class="reg"><a class="vd-h3" href="' + wurzel(sp) + '">' + h(t('titel', sp)) + '</a>'
    + (pfad ? '<span class="vd-stand">' + pfad + '</span>' : '')
    + '<a class="vorschlag" href="' + VORSCHLAG_URL + '">' + h(t('vorschlagLink', sp)) + '</a>' + sprachSchalter(sp, rel) + '</header>';
}
function seitenFuss(z, sp) {
  z.push('<footer class="vd-hinweis"><p>' + h(t('lizenz', sp)) + ' · <a href="' + adressen.LIZENZ.url + '">CC0 1.0</a></p>');
  z.push('<p>' + adressen.HERAUSGEBER + ' · <a href="https://vivodepot.de">vivodepot.de</a></p></footer>');
  z.push('</div></main>', '</body>', '</html>');
  return z.join('\n') + '\n';
}

/* ── Rahmen-Schutz aus dem Kern (B16-ADR-066) ──────────────────────────
   Die Startseite trägt ein Skript (die Suche) und ein Eingabefeld; damit gilt für sie, was für Kern und Studio gilt. Der Block
   wird aus vivodepot.html gelesen — Stil, Skript und Stil des Hinweises —, der Hinweis selbst trägt die Worte des Registers. */
function schutzLesen(kernPfad, sp) {
  const s0 = sp || SPRACHEN[0].code;
  const kern = fs.readFileSync(kernPfad || path.join(REPO, 'vivodepot.html'), 'utf8');
  const a = kern.indexOf('<style id="rahmen-verbergen">');
  const s = kern.indexOf('<script id="rahmen-schutz">');
  const e = s < 0 ? -1 : kern.indexOf('</script>', s);
  if (a < 0 || s < 0 || e < 0 || s < a) throw new Error('feldregister-seiten: Rahmen-Schutz-Block im Kern nicht gefunden');
  const kopf = kern.slice(a, e + '</script>'.length);
  const hinweis = '<div id="vd-gesicherte-kopie" hidden><strong>' + h(t('kopieTitel', s0)) + '</strong><p lang="' + h(s0) + '">'
    + h(t('kopie', s0)) + '</p></div>';
  return { kopf, hinweis };
}

/* ── Startseite ───────────────────────────────────────────────────────── */
/* Je Feld: Kennung, Beschriftung in der Sprache der Seite, alle Beschriftungen (die Suche findet jede Sprache), Zielfelder. */
function suchIndex(felder, sp) {
  const s0 = sp || SPRACHEN[0].code;
  return felder.map((f) => {
    const ziele = (f.entsprechungen || []).map((e) => { const c = sssom.curie(e.ziel); return c + ' ' + c.replace(/^[^:]*:/, ''); });
    const alle = [...new Set(Object.values(f.label || {}))].join(' ');
    return [f.kennung, inSprache(f.label, s0), alle, ziele.join(' ')];
  });
}
const SUCHE_SKRIPT = [
  '(function () {',
  '  var feld = document.getElementById("suche");',
  '  var liste = document.getElementById("treffer");',
  '  var zahl = document.getElementById("trefferzahl");',
  '  var basis = liste.getAttribute("data-basis");',
  '  var daten = JSON.parse(document.getElementById("suchindex").textContent);',
  '  function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/ß/g, "ss"); }',
  '  var zeilen = daten.map(function (d) { return { d: d, s: norm(d.join(" ")) }; });',
  '  function zeigen() {',
  '    var q = norm(feld.value.trim());',
  '    while (liste.firstChild) liste.removeChild(liste.firstChild);',
  '    if (q.length < 2) { zahl.textContent = ""; return; }',
  '    var teile = q.split(/\\s+/);',
  '    var hits = zeilen.filter(function (z) { return teile.every(function (t) { return z.s.indexOf(t) >= 0; }); });',
  '    zahl.textContent = hits.length ? hits.length + " " + zahl.getAttribute("data-treffer") : zahl.getAttribute("data-kein");',
  '    hits.slice(0, 50).forEach(function (z) {',
  '      var li = document.createElement("li");',
  '      var a = document.createElement("a");',
  '      a.href = basis + z.d[0] + "/";',
  '      a.textContent = z.d[1];',
  '      var k = document.createElement("small");',
  '      var c = document.createElement("code"); c.textContent = z.d[0];',
  '      k.appendChild(c);',
  '      if (z.d[3]) { k.appendChild(document.createTextNode(" → " + z.d[3].split(" ").filter(function (x, i) { return i % 2 === 0; }).join(", "))); }',
  '      li.appendChild(a); li.appendChild(k); liste.appendChild(li);',
  '    });',
  '  }',
  '  feld.addEventListener("input", zeigen);',
  '  zeigen();',
  '})();',
].join('\n');
/* Eine Adresse aus dem Aufruf (z. B. studio.html) gilt von der Wurzel aus, auch auf den Seiten unter en/. */
const vonWurzel = (u) => (/^([a-z][a-z0-9+.-]*:|\/)/i.test(u) ? u : '/' + u);

function startSeite({ felder, gruppen, fassung, datumEn, standards, veroeffentlicht, bereichNamen, zuordnungenAnzahl, kernPfad, generatorUrl, iconLinks, bereichKacheln, conceptDoi, sprache }) {
  const sp = sprache || SPRACHEN[0].code;
  const T = (k, w) => h(t(k, sp, w));
  const W = wurzel(sp);
  const sichtbar = sichtbareStandards(standards);
  const z = seitenKopf({ titel: t('titel', sp) + ' — Vivodepot', rel: '', sp,
    alternates: [{ typ: 'application/ld+json', href: '/' + adressen.SCHEMA_JSONLD_DATEI }], schutz: schutzLesen(null, sp), iconLinks });   // der Schutzblock ist Struktur des Repos, nicht der gelesenen Kern-Fassung
  z.push(kopfleiste(sp, '', '<a href="#abholen">' + T('abholen') + '</a>'));
  z.push('<h1 class="vd-h1">' + T('titel') + '</h1>');
  z.push('<p class="lead">' + T('lead') + '</p>');
  z.push('<p class="lead beitragen">' + T('beitragen')
    .replace('{formular}', '<a href="' + VORSCHLAG_URL + '">' + T('beitragenFormular') + '</a>')
    .replace('register@vivodepot.de', '<a href="mailto:register@vivodepot.de">register@vivodepot.de</a>') + '</p>');
  z.push('<div class="suche" role="search"><label class="vd-beschriftung" for="suche">' + T('sucheLabel') + '</label>'
    + '<input id="suche" class="vd-feld" type="search" autocomplete="off" placeholder="' + T('sucheBeispiel') + '">'
    + '<p class="vd-hinweis">' + T('sucheHinweis') + '</p>'
    + '<p id="trefferzahl" class="vd-stand" aria-live="polite" data-treffer="' + T('sucheTreffer')
    + '" data-kein="' + T('sucheKeinTreffer') + '"></p>'
    + '<ul id="treffer" data-basis="' + W + adressen.ORDNER + '/"></ul></div>');

  z.push('<h2 class="vd-h2">' + T('bereiche') + '</h2>');
  z.push('<div class="kacheln">');
  for (const g of gruppen) {
    const kachelArt = bereichKacheln || DARSTELLUNG.bereichKacheln;
    const zugeordnet = g.felder.filter((f) => sichtbar.some((s) => platz(f, s) !== 'leer')).length;
    const anteil = g.felder.length ? Math.round(100 * zugeordnet / g.felder.length) : 0;
    z.push('  <a class="kachel vd-karte" href="' + W + BEREICH_ORDNER + '/' + h(g.id) + '/"><b>' + h(bereichName(bereichNamen, g, sp)) + '</b>'
      + '<span class="vd-stand">' + g.felder.length + ' ' + T('felder')
      + (kachelArt === 'zuordnung' ? ' · ' + zugeordnet + ' ' + T('zugeordnet') + '</span>'
        + '<svg class="balken" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect class="grund" width="100" height="4"/>'
        + '<rect class="anteil" width="' + anteil + '" height="4"/></svg>' : '</span>')
      + '</a>');
  }
  z.push('</div>');

  z.push('<h2 class="vd-h2">' + T('standards') + '</h2>');
  z.push('<p class="vd-hinweis">' + T('standardsLead') + '</p>');
  z.push('<div class="kacheln">');
  for (const s of sichtbar) {
    const zeilen = felder.reduce((n, f) => n + (f.entsprechungen || []).filter((e) => e.datensatz === s.datensatz).length, 0);
    const felderMit = felder.filter((f) => platz(f, s) !== 'leer').length;
    const stand = zeilen ? zeilen + ' ' + T('zuordnungen') + ' · ' + felderMit + ' ' + T('felderZugeordnet') : T('zLeer');
    z.push('  <a class="kachel vd-karte" href="' + h(s.quelle) + '"><b>' + h(inSprache(s.name, sp)) + '</b>'
      + '<span class="vd-hinweis">' + h(inSprache(s.herausgeber, sp)) + ' · ' + h(inSprache(s.fassung, sp)) + '</span>'
      + '<span class="vd-stand zeile">' + stand + '</span></a>');
  }
  z.push('</div>');

  z.push('<h2 class="vd-h2">' + T('ueber') + '</h2>');
  for (const k of ['kennungAbsatz', 'undurchsichtig', 'statusErklaerung']) z.push('<p class="' + k.toLowerCase() + '">' + T(k) + '</p>');
  z.push('<h3 class="vd-h3" id="pruefung">' + T('pruefungTitel') + '</h3>');
  z.push('<p>' + T('pruefungAblauf') + '</p>');
  z.push('<p>' + T('pruefungBestaetigung') + '</p>');
  z.push('<ul class="pruefung">' + ['bestaetigt', 'erfasst', 'zuPruefen', 'strittig'].map((k) => '<li>' + ZUSTAND[k].zeichen + ' <b>' + T(ZUSTAND[k].text) + '</b>: '
    + T('pruefung' + k[0].toUpperCase() + k.slice(1)) + '</li>').join('') + '</ul>');
  z.push('<h3 class="vd-h3">' + T('vorschlagTitel') + '</h3>');
  const mail = (x) => h(x).replace('register@vivodepot.de', '<a href="mailto:register@vivodepot.de">register@vivodepot.de</a>');
  z.push('<p>' + mail(t('vorschlag', sp)) + '</p>');
  if (generatorUrl) z.push('<p>' + T('vorschlagStudio') + ' <a href="' + h(sp === SPRACHEN[0].code ? generatorUrl : vonWurzel(generatorUrl)) + '">Studio</a>.</p>');
  /* Zuordnung vorschlagen (07.12.2026): Absatz und Knopf kommen erst mit dem freigegebenen Wortlaut (Entscheid 07.12.2026, bis der
     Wortlaut freigegeben ist); der Mechanismus (tools/zuordnung-vorschlag-pruefen.js, author_id/creator_id, mitwirkende.json) steht schon. */

  const stand = { datum: datumIn(sp === 'de' ? datumDe(fassung.datum) : (datumEn || fassung.datum), sp), kern: h(fassung.kern), anzahl: felder.length, bereiche: gruppen.length, zuordnungen: zuordnungenAnzahl };
  z.push('<div class="stand vd-hinweis" id="abholen">');
  z.push('  <span class="fassung">' + T('stand', stand) + '</span>');
  z.push('  <a href="' + W + FASSUNG_ORDNER + '/' + h(fassung.datum) + '/">' + T('abholen') + '</a>');
  if (conceptDoi) {
    const d = { doi: '<a data-concept-doi href="' + h(doiAdresse(conceptDoi)) + '">' + h(doiAdresse(conceptDoi)) + '</a>' };
    z.push('  <span>' + ersetzen(T('doiKonzept'), d) + '</span>');
  }
  z.push('</div>');
  z.push('<script type="application/json" id="suchindex">' + JSON.stringify(suchIndex(felder, sp)).replace(/</g, '\\u003c') + '</script>');
  z.push('<script>' + SUCHE_SKRIPT + '</script>');
  return seitenFuss(z, sp);
}
/* Name eines Bereichs in der Sprache der Seite (Sprachmodul, Schlüssel <bereich>.label), sonst der Name aus dem Katalog. */
function bereichName(bereichNamen, g, sp) { return ((bereichNamen || {})[sp] || {})[g.id || g] || g.label || g; }

/* ── Bereichsseite ────────────────────────────────────────────────────── */
function legende(sp) {
  return '<p class="legende vd-hinweis">' + ['bestaetigt', 'erfasst', 'zuPruefen', 'leer']
    .map((k) => '<span>' + ZUSTAND[k].zeichen + ' ' + h(t(ZUSTAND[k].text, sp)) + '</span>').join('') + '</p>';
}
function bereichSeite(g, { standards, veroeffentlicht, bereichNamen, sprache }) {
  const sp = sprache || SPRACHEN[0].code;
  const T = (k, w) => h(t(k, sp, w));
  const W = wurzel(sp);
  const sichtbar = sichtbareStandards(standards);
  const name = bereichName(bereichNamen, g, sp);
  const rel = BEREICH_ORDNER + '/' + g.id + '/';
  const z = seitenKopf({ titel: name + ' — ' + t('titel', sp) + ' — Vivodepot', rel, sp });
  z.push(kopfleiste(sp, rel, T('bereiche') + ' › ' + h(name)));
  z.push('<h1 class="vd-h1">' + h(name) + '</h1>');
  z.push('<p class="vd-hinweis">' + T('bereichLead', { anzahl: g.felder.length }) + '</p>');
  z.push(legende(sp));
  z.push('<p class="schluessel vd-hinweis">' + T('schluessel') + ': ' + sichtbar.map((s) => '<abbr title="' + h(inSprache(s.name, sp)) + '">' + h(s.kurz) + '</abbr> = ' + h(inSprache(s.name, sp))).join(' · ') + '</p>');
  z.push('<div class="tabwrap"><table class="bereich">');
  z.push('<thead><tr><th class="vd-beschriftung">' + T('feld') + '</th>'
    + sichtbar.map((s) => '<th class="vd-beschriftung" title="' + h(inSprache(s.name, sp)) + '">' + h(s.kurz) + '</th>').join('') + '</tr></thead>');
  z.push('<tbody>');
  for (const f of g.felder) {
    const status = f.status !== 'permanent' ? ' <span class="vd-stand status-' + h(f.status) + '">' + h(f.status) + '</span>' : '';
    z.push('<tr><td class="bez"><a href="' + W + adressen.ORDNER + '/' + h(f.kennung) + '/">' + labelHtml(f.label, sp) + '</a>' + status
      + '<small class="vd-stand"><code>' + h(f.kennung) + '</code></small></td>'
      + sichtbar.map((s) => { const p = platz(f, s); return '<td class="z" title="' + T(ZUSTAND[p].text) + '"><span class="k">' + h(s.kurz) + '</span>' + ZUSTAND[p].zeichen + '</td>'; }).join('')
      + '</tr>');
  }
  z.push('</tbody></table></div>');
  return seitenFuss(z, sp);
}

/* ── Eintragsseite feld/<kennung>/ ─────────────────────────────────────── */
function eintragSeite(f, { standards, veroeffentlicht, bereichNamen, sprache }) {
  const sp = sprache || SPRACHEN[0].code;
  const T = (k, w) => h(t(k, sp, w));
  const W = wurzel(sp);
  const sichtbar = sichtbareStandards(standards);
  const label = inSprache(f.label, sp);
  const rel = adressen.ORDNER + '/' + f.kennung + '/';
  const z = seitenKopf({ titel: label + ' (' + f.kennung + ') — ' + t('titel', sp) + ' — Vivodepot', rel, sp,
    alternates: [{ typ: 'application/ld+json', href: sp === SPRACHEN[0].code ? adressen.JSONLD : '/' + rel + adressen.JSONLD }] });
  const bl = bereichName(bereichNamen, { id: f.bereich, label: f.bereich }, sp);
  /* Verweis auf eine andere Kennung: in der ersten Sprache ihre Adresse (die Kennungs-URI), sonst ihre Seite in der Sprache. */
  const seite = (k) => (sp === SPRACHEN[0].code ? adressen.adresse(k) : W + adressen.ORDNER + '/' + k + '/');
  z.push(kopfleiste(sp, rel, '<a href="' + W + BEREICH_ORDNER + '/' + h(f.bereich) + '/">' + h(bl) + '</a> › ' + labelHtml(f.label, sp)));
  z.push('<h1 class="vd-h1">' + labelHtml(f.label, sp) + '</h1>');
  const status = '<span class="status-' + h(f.status) + '">' + h(f.status) + '</span>'
    + (f.nachfolger ? ' → <a href="' + h(seite(f.nachfolger)) + '"><code>' + h(f.nachfolger) + '</code></a>' : '');
  z.push('<p class="vd-stand">' + T('kennung') + ' <code>' + h(f.kennung) + '</code><br>'
    + T('adresse') + ' <code>' + h(adressen.adresse(f.kennung)) + '</code><br>'
    + T('bereich') + ' ' + h(bl) + '<br>'
    + T('status') + ' ' + status + '</p>');
  if (f.verweistAuf) {
    z.push('<p class="vd-hinweis">' + T('verweistAuf') + ': <a href="' + h(seite(f.verweistAuf)) + '"><code>' + h(f.verweistAuf) + '</code></a></p>');
  }
  const eig = (f.entsprechungen || []).filter((e) => sichtbar.some((s) => s.datensatz === e.datensatz));
  const zahl = (k) => eig.filter((e) => zustandVon(e) === k).length;
  z.push('<p class="zahlen vd-hinweis">' + T('eintragKurz', { standards: sichtbar.length, erfasst: zahl('erfasst'), bestaetigt: zahl('bestaetigt'), pruefen: zahl('zuPruefen'),
    leer: sichtbar.filter((s) => platz(f, s) === 'leer').length }) + '</p>');
  z.push('<h2 class="vd-h2">' + T('entsprechungen') + '</h2>');
  z.push(legende(sp));
  z.push('<div class="tabwrap"><table class="entspr">');
  z.push('<thead><tr>' + SPALTEN_ENTSPRECHUNG
    .map((k) => '<th class="vd-beschriftung">' + T(k) + '</th>').join('') + '</tr></thead>');
  z.push('<tbody>');
  for (const s of sichtbar) {
    const eigene = eig.filter((e) => e.datensatz === s.datensatz);
    if (!eigene.length) {
      const leer = ZUSTAND[platz(f, s)];
      z.push('<tr><td>' + h(inSprache(s.name, sp)) + '</td><td class="vd-stand">–</td><td></td><td>–</td><td></td><td></td>'
        + '<td>' + leer.zeichen + ' ' + T(leer.text) + '</td></tr>');
      continue;
    }
    for (const e of eigene) {
      const p = adressen.pruefstand(e);
      const k = zustandVon(e);
      const grad = GRAD[e.grad] ? T(GRAD[e.grad]) : h(e.grad);
      z.push('<tr><td>' + h(standardName(s, e)) + '</td>'
        + '<td><a href="' + h(e.ziel) + '"><code>' + umbruchstellen(h(sssom.curie(e.ziel))) + '</code></a>'
        + (e.ansicht ? '<br><a href="' + h(e.ansicht) + '">' + T('ansichtHerausgeber') + '</a>' : '') + '</td>'
        + '<td title="' + h(adressen.SKOS_BEZUG[e.grad] || '') + '">' + grad + '</td>'
        + '<td>' + h(e.fassung || '–') + (e.fest === false ? '<br>' + T('fassungNichtFest') : '') + '</td>'
        + '<td data-pruefstand>' + (e.bestaetigtVon ? '' : h(inSprache(p, sp))) + '</td>'
        + '<td>' + (e.bestaetigtVon ? h(inSprache(p, sp)) : '–') + '</td>'
        + '<td>' + ZUSTAND[k].zeichen + ' ' + T(ZUSTAND[k].text) + '</td></tr>');
    }
  }
  z.push('</tbody></table></div>');
  /* „Dieser Eintrag“ verweist nur auf Dateien unter feld/<kennung>/; das ganze Register steht in einer eigenen Zeile. */
  const basis = '/' + adressen.ORDNER + '/' + f.kennung + '/';
  z.push('<p class="vd-hinweis" data-eintrag-dateien>' + T('maschinenlesbar') + ': <a href="' + basis + adressen.JSONLD + '">JSON-LD (SKOS)</a>'
    + (eig.length ? ' · <a href="' + basis + EINTRAG_SSSOM + '">SSSOM</a>' : '') + ' · <a href="' + basis + EINTRAG_PDF + '">PDF</a></p>');
  z.push('<p class="vd-hinweis" data-register-dateien>' + T('ganzesRegister') + ': <a href="' + W + '#abholen">' + T('abholseite') + '</a>'
    + ' · <a href="/feldregister.json">JSON</a> · <a href="/' + adressen.SCHEMA_JSONLD_DATEI + '">JSON-LD (SKOS)</a> · <a href="/' + sssom.SSSOM_DATEI + '">SSSOM</a>'
    + ' · <a href="/' + sssom.PDF_DATEI + '">PDF</a></p>');
  return seitenFuss(z, sp);
}

/* ── Abholseite fassung/<datum>/ ───────────────────────────────────────── */
function abholAdresse(datum) { return BASIS + FASSUNG_ORDNER + '/' + datum + '/'; }
function abholSeite({ fassung, datumEn, anzahl, zuordnungenAnzahl, dateien, qrSvg, namen, hinterlegt, sprache }) {
  const sp = sprache || SPRACHEN[0].code;
  const T = (k, w) => h(t(k, sp, w));
  const erste = sp === SPRACHEN[0].code;
  const adr = abholAdresse(fassung.datum);
  const rel = FASSUNG_ORDNER + '/' + fassung.datum + '/';
  const w = { datum: erste ? datumDe(fassung.datum) : (datumEn || fassung.datum), anzahl, zuordnungen: zuordnungenAnzahl, kern: h(fassung.kern) };
  const z = seitenKopf({ titel: t('titel', sp) + ', ' + t('abholTitel', sp, w) + ' — Vivodepot', rel, sp });
  z.push(kopfleiste(sp, rel, T('abholen')));
  z.push('<div class="kopf"><div>');
  z.push('<h1 class="vd-h1">' + T('abholTitel', w) + '</h1>');
  z.push('<p class="vd-stand">' + T('abholLead', w) + '</p>');
  z.push('<p>' + T('zitieren', w) + ' <code data-abholadresse>' + h(adr) + '</code></p>');
  if (hinterlegt && hinterlegt.doi) {
    const d = { doi: '<a data-doi href="' + h(doiAdresse(hinterlegt.doi)) + '">' + h(doiAdresse(hinterlegt.doi)) + '</a>', titel: h(hinterlegt.titel), herausgeber: h(hinterlegt.herausgeber), jahr: h(hinterlegt.datum.slice(0, 4)) };
    z.push('<p class="zitat">' + ersetzen(T('doiFassung'), d) + '</p>');
    if (erste) z.push('<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Dataset', name: hinterlegt.titel,
      identifier: doiAdresse(hinterlegt.doi), url: adr, version: hinterlegt.kern, datePublished: hinterlegt.datum,
      publisher: { '@type': 'Organization', name: hinterlegt.herausgeber }, license: 'https://creativecommons.org/publicdomain/zero/1.0/' }).replace(/</g, '\\u003c') + '</script>');
  }
  z.push('</div><figure class="qr">' + qrSvg + '<figcaption class="vd-hinweis">' + T('qrUnter') + '</figcaption></figure></div>');
  z.push('<div class="dateien">');
  /* Die Dateien liegen neben der Abholseite der ersten Sprache; die anderen Sprachen verweisen dorthin. */
  const ablage = erste ? '' : '/' + rel;
  for (const d of dateien) {
    z.push('<div class="datei vd-karte"><div><b>' + T(d.titel) + '</b></div>'
      + '<div class="vd-hinweis">' + T(d.wofuer) + '</div>'
      + '<div class="vd-stand">' + T('spPruefsumme') + '<br><code data-pruefsumme>' + h(d.hash) + '</code></div>'
      + '<a class="vd-knopf--haupt" href="' + h(ablage + d.name) + '" download>' + T('herunterladen') + '</a></div>');
  }
  z.push('</div>');
  if (namen) z.push('<p class="zuordnungen">' + T('zuordnungenAbsatz', { namen: inSprache(namen, sp) }) + '</p>');
  z.push('<p class="vd-hinweis">' + T('pruefen') + '</p>');
  z.push('<p class="vd-hinweis">' + T('alleFassungen') + '</p>');
  return seitenFuss(z, sp);
}

/* ── PDF je Eintrag (feld/<kennung>/index.pdf) ─────────────────────────
   Dieselben Angaben wie die Eintragsseite, zum Lesen, Drucken und Zitieren; der QR führt auf die Adresse des Eintrags.
   Ohne Fassungsdatum des Registers: die Datei ändert sich nur, wenn sich der Eintrag ändert. */
const EINTRAG_PDF = 'index.pdf';
const EINTRAG_SSSOM = 'index.sssom.tsv';
function zweiText(k, w) { const de = t(k, 'de', w); const en = t(k, 'en', w); return en && en !== de ? de + ' · ' + en : de; }
const PDF_CACHE = new Map();   // derselbe Eintrag ergibt dieselben Bytes; wiederholte Bauten im selben Lauf rechnen ihn nicht neu
function eintragPdf(f, kontext) {
  const { standards, veroeffentlicht, bereichLabel, bereichEn } = kontext;
  const schluessel = JSON.stringify([f, sichtbareStandards(standards), bereichLabel[f.bereich], bereichEn[f.bereich],
    sichtbareStandards(standards).map((s) => platz(f, s))]);
  if (!PDF_CACHE.has(schluessel)) PDF_CACHE.set(schluessel, eintragPdfBauen(f, kontext));
  return PDF_CACHE.get(schluessel);
}
function eintragPdfBauen(f, { standards, veroeffentlicht, bereichLabel, bereichEn }) {
  const { jsPDF } = sssom.kernBibliotheken();
  const P = (x) => sssom.pdfText(x);
  const sichtbar = sichtbareStandards(standards);
  const eig = (f.entsprechungen || []).filter((e) => sichtbar.some((s) => s.datensatz === e.datensatz));
  const daten = eig.map((e) => e.bestaetigtAm || e.datum).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '')).sort();
  const stand = daten.length ? daten[daten.length - 1] : '2026-09-13';
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setCreationDate('D:' + stand.replace(/-/g, '') + "000000+00'00'");
  doc.setFileId(require('node:crypto').createHash('sha256').update(f.kennung).digest('hex').slice(0, 32).toUpperCase());
  doc.setProperties({ title: P(f.label.de + ' (' + f.kennung + ') – Feldregister'), author: adressen.HERAUSGEBER, creator: 'Vivodepot-Feldregister' });
  doc.setLanguage('de-DE');
  const R = 15, B = 210, QR = 34;
  const adr = adressen.adresse(f.kennung);
  const m = sssom.qrMatrix(adr);
  const zelle = QR / m.length;
  doc.setFillColor(0, 0, 0);
  for (const l of sssom.laeufe(m)) doc.rect(B - R - QR + l.c * zelle, R + l.r * zelle, l.n * zelle, zelle, 'F');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5);
  doc.text(doc.splitTextToSize(P(zweiText('pdfQr')), QR), B - R - QR, R + QR + 3);
  const breite = B - 2 * R - QR - 6;
  let y = R + 5;
  const zeile = (text, { groesse = 9.5, fett = false, grau = false, b = breite, abstand = 1.2 } = {}) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(groesse); doc.setTextColor(grau ? 90 : 0);
    const teile = doc.splitTextToSize(P(text), b);
    if (y + teile.length * groesse * 0.42 > 297 - R - 10) { doc.addPage(); y = R + 5; }
    doc.text(teile, R, y);
    y += teile.length * groesse * 0.42 + abstand;
  };
  zeile(t('titel', 'de') + ' · ' + t('titel', 'en'), { groesse: 8.5, grau: true, abstand: 3 });
  zeile(f.label.de, { groesse: 16, fett: true, abstand: 1 });
  if (f.label.en !== f.label.de) zeile(f.label.en, { groesse: 11, grau: true, abstand: 3 });
  const bl = bereichLabel[f.bereich] || f.bereich;
  zeile(zweiText('kennung') + ': ' + f.kennung);
  zeile(zweiText('adresse') + ': ' + adr);
  zeile(zweiText('bereich') + ': ' + bl + (bereichEn[f.bereich] && bereichEn[f.bereich] !== bl ? ' · ' + bereichEn[f.bereich] : ''));
  zeile(zweiText('status') + ': ' + f.status + (f.nachfolger ? ' · ' + zweiText('nachfolger') + ': ' + f.nachfolger : ''), { abstand: 2 });
  if (f.verweistAuf) zeile(zweiText('verweistAuf') + ': ' + f.verweistAuf, { abstand: 2 });
  y = Math.max(y, R + QR + 10) + 2;
  zeile(zweiText('entsprechungen'), { groesse: 12, fett: true, b: B - 2 * R, abstand: 3 });
  const voll = B - 2 * R;
  for (const s of sichtbar) {
    const eigene = eig.filter((e) => e.datensatz === s.datensatz);
    if (!eigene.length) { zeile(s.name.de + ': ' + zweiText(ZUSTAND[platz(f, s)].text), { b: voll, abstand: 3 }); continue; }
    for (const e of eigene) {
      const p = adressen.pruefstand(e);
      zeile(standardName(s, e), { fett: true, b: voll });
      zeile(zweiText('spZiel') + ': ' + sssom.curie(e.ziel) + '  (' + e.ziel + ')', { b: voll });
      zeile(zweiText('spGrad') + ': ' + (GRAD[e.grad] ? zweiText(GRAD[e.grad]).replace(/(^|· )[=≈] /g, '$1') : e.grad) + ' (' + (adressen.SKOS_BEZUG[e.grad] || '') + ')', { b: voll });
      zeile(zweiText('spFassung') + ': ' + (e.fassung || '–'), { b: voll });
      zeile(zweiText(e.bestaetigtVon ? 'spBestaetigt' : 'spErfasst') + ': ' + p.de + ' · ' + p.en, { b: voll });
      zeile(zweiText('spZustand') + ': ' + zweiText(ZUSTAND[zustandVon(e)].text), { b: voll, abstand: 4 });
    }
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(90);
  doc.text(P(t('lizenz', 'de') + ' · ' + adressen.HERAUSGEBER + ' · https://register.vivodepot.de/'), R, 297 - R);
  return Buffer.from(doc.output('arraybuffer'));
}

/* ── Kopfzeile der Startseite (CSP) ──────────────────────────────────────
   Die Wurzel von register.vivodepot.de trägt ihre CSP als Kopfzeile aus der .htaccess (keine Meta-CSP). Die Hashes kommen
   aus den gebauten Blöcken der Startseite, nie fest: jeder Inline-Stil und jedes ausführbare Inline-Skript (JSON-Daten
   ausgenommen). Kein connect-src: das Skript sucht nur im mitgelieferten Bestand. */
const crypto = require('node:crypto');
function inlineBloecke(html) {
  const stile = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  const skripte = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter((m) => !/type="application\/(ld\+)?json"/.test(m[1])).map((m) => m[2]);
  return { stile, skripte };
}
const hashToken = (text) => "'sha256-" + crypto.createHash('sha256').update(text, 'utf8').digest('base64') + "'";
function wurzelCsp(html) {
  if (/\sstyle="/.test(html)) throw new Error('feldregister-seiten: Inline-Stil-Attribut auf der Startseite — die CSP erlaubt keines');
  const { stile, skripte } = inlineBloecke(html);
  const teile = ["default-src 'none'", ['style-src', "'self'", ...stile.map(hashToken)].join(' ')];
  if (skripte.length) teile.push(['script-src', ...skripte.map(hashToken)].join(' '));
  teile.push("img-src 'self' data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'");
  return teile.join('; ');
}
/* Die Startseite einer weiteren Sprache (en/ …) trägt dieselben Skripte wie die der Wurzel. Ihre CSP steht in <pfad>.htaccess,
   gebaut aus ihren eigenen Blöcken, im selben Muster wie der Block der Wurzel: nur für die Startseite, sonst nichts. */
const SPRACH_HTACCESS = '.htaccess';
function sprachHtaccess(csp, pfad) {
  const p = '/' + (pfad || SPRACHEN[1].pfad);
  return ['# ERZEUGT vom Erzeuger des Feldregisters (tools/lib/feldregister-seiten.js). Nicht von Hand bearbeiten.',
    '<IfModule mod_headers.c>',
    '  <If "%{REQUEST_URI} == \'' + p + '\' || %{REQUEST_URI} == \'' + p + 'index.html\'">',
    '    Header always set Content-Security-Policy "' + csp + '"',
    '  </If>',
    '</IfModule>', ''].join('\n');
}
/* Die .htaccess der Wurzel: die Server-Regeln aus tools/feldregister-htaccess.txt, darin die CSP der eben gebauten Startseite. Regel und
   Seite kommen aus demselben Bau; eine CSP aus einem anderen Stand sperrte die Suche. */
const HTACCESS_GRUNDLAGE = path.join(__dirname, '..', 'feldregister-htaccess.txt');
const CSP_PLATZ = '{{CSP_STARTSEITE}}';
function wurzelHtaccess(csp, grundlage = fs.readFileSync(HTACCESS_GRUNDLAGE, 'utf8')) {
  if (grundlage.split(CSP_PLATZ).length !== 2) throw new Error('feldregister-seiten: Platzhalter ' + CSP_PLATZ + ' steht nicht genau einmal in der .htaccess-Grundlage');
  return grundlage.replace(CSP_PLATZ, () => csp);
}

module.exports = {
  standardName, umbruchstellen,
  inlineBloecke, hashToken, wurzelCsp, wurzelHtaccess, DARSTELLUNG,
  EINTRAG_PDF, EINTRAG_SSSOM, eintragPdf,
  CSS_DATEI, BEREICH_ORDNER, FASSUNG_ORDNER, STANDARDS_PFAD, ZUSTAND,
  standardsLesen, fassungenLesen, fassungEintrag, FASSUNGEN_PFAD, sichtbareStandards, zustandVon, platz, cssText, schutzLesen, suchIndex,
  startSeite, bereichSeite, eintragSeite, abholSeite, abholAdresse,
  SPRACHEN, wurzel, sprachSchalter, bereichName, SPRACH_HTACCESS, sprachHtaccess, VORSCHLAG_URL, BEREICHE_AUFGELOEST, labelHtml, text: t,
};
