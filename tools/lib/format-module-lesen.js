'use strict';
/* Formate eines Kerns lesen, ohne ihn auszuführen (Kern leeren, Formate, 19.12./22.12.2026; Entscheidung „Alles raus aus dem Kern“).
   Bis zum Umzug standen EXPORT_FORMATE und IMPORT_FORMATE als Literal im Kern; Prüfwerkzeuge lasen die Kennungen per Regex aus dem
   Literal. Seither steht jedes Format in einem Format-Modul (tools/format-module/, modulTyp `formatEintrag`), das der Produktbau in
   die Region AB_WERK_FORMAT_EINTRAEGE setzt; der Kern trägt keines. Diese Datei liest in dieser Rangfolge:
     1. ein altes Literal `const <NAME> = Object.freeze([` (ältere Kerne, Fixturen der Proben) — dann nur das;
     2. die Format-Module: aus der gefüllten Region des Texts (ein gebackenes Produkt), sonst aus tools/format-module/ (alle Produkte
        tragen dieselben, tools/lib/vier-produkte.js FORMAT_EINTRAG_PFADE).
   Die Namen EXPORT_FORMATE und IMPORT_FORMATE bleiben hier die Bezeichnung der beiden Listen.
   Ergebnis je Format: { id, sektor, quelle: 'literal' | 'modul', modul? }. */
const fs = require('node:fs');
const path = require('node:path');

const FORMAT_MODUL_ORDNER = path.join(__dirname, '..', 'format-module');
const NAME_ZU_RICHTUNG = Object.freeze({ EXPORT_FORMATE: 'export', IMPORT_FORMATE: 'import' });

function _literalBlock(kernText, name) {
  const start = String(kernText).indexOf('const ' + name + ' = Object.freeze([');
  if (start < 0) return null;
  const ende = kernText.indexOf('\n]);', start);
  return kernText.slice(start, ende < 0 ? undefined : ende);
}

// Die Format-Module: aus der gefüllten Region des Texts, sonst die Dateien in tools/format-module/.
function formatModuleLesen(kernText) {
  const m = /\/\* AB_WERK_FORMAT_EINTRAEGE:BEGIN \*\/\nconst AB_WERK_FORMAT_EINTRAEGE = ([\s\S]*?);\n\/\* AB_WERK_FORMAT_EINTRAEGE:END \*\//.exec(String(kernText || ''));
  if (m && m[1].trim().startsWith('[')) {
    try { const liste = JSON.parse(m[1]); if (Array.isArray(liste) && liste.length) return liste; } catch (_) { /* kein JSON: Dateien */ }
  }
  if (!fs.existsSync(FORMAT_MODUL_ORDNER)) return [];
  return fs.readdirSync(FORMAT_MODUL_ORDNER).filter((n) => n.endsWith('-format-modul.json')).sort()
    .map((n) => JSON.parse(fs.readFileSync(path.join(FORMAT_MODUL_ORDNER, n), 'utf8')))
    .filter((x) => x && x.modulTyp === 'formatEintrag');
}

// Die Textkennungen, die die Tabelle `format-angaben` nennt (`texte`, `dateiname`); der Kern liest sie über formatAngaben.
function formatAngabenTexte() {
  const datei = path.join(FORMAT_MODUL_ORDNER, 'zuordnung-format-angaben-modul.json');
  if (!fs.existsSync(datei)) return [];
  const aus = [];
  for (const a of Object.values(JSON.parse(fs.readFileSync(datei, 'utf8')).zeilen)) {
    for (const v of Object.values(a.texte || {})) aus.push(v);
    aus.push(...Object.values(a.offerTexts || {}));   // what the overview before the export says about a field the format takes along
    // Why a reader does not take a file, and how an answer names its fields and single values.
    aus.push(...Object.values(a.rejections || {}), ...Object.values(a.checkRejections || {}), ...Object.values(a.fieldTexts || {}), ...Object.values(a.valueTexts || {}).flatMap((v) => Object.values(v)));
    // The kinds of held credentials (`arten`) name the texts of their import.
    for (const kind of Array.isArray(a.arten) ? a.arten : []) aus.push(...Object.values(kind.texte || {}));
    if (a.personImport) aus.push(...Object.values(a.personImport.texts));   // an import of details about a person
    // An import of a scanned document (`scan`) names its texts, its words and the sentence of a statement without a field.
    if (a.scan) aus.push(...Object.values(a.texts || {}), ...Object.values(a.words || {}), ...((a.angaben || {}).zeilen || []).map((z) => z.text).filter(Boolean));
    // An answer (`answer`): the texts of its question, the sections of its PDF and the word of its file name.
    if (a.answer) {
      const q = a.answer.question || {};
      aus.push(a.answer.fileName, ...Object.values(q.texts || {}));
      for (const s of a.answer.sections || []) {
        aus.push(s.title, ...(s.sentences || []).map((t) => t.text));
        for (const row of s.rows || []) aus.push(row.text, ...(row.note ? [row.note.text] : []));
      }
    }
    if (typeof a.dateiname === 'string') aus.push(a.dateiname);
    // The titles of the documents that go into one bundle (U2-ADR-468).
    for (const item of (a.bundle && a.bundle.items) || []) aus.push(item.title, item.description);
    // The reasons why an attachment stays out (`gruende`), and a way of handing over (`way`) with its sentences and its refusals.
    aus.push(...Object.values(a.gruende || {}));
    if (a.way) aus.push(...Object.values(a.texts || {}), ...Object.values(a.errors || {}));
  }
  return aus;
}

// Die Formate einer Liste (EXPORT_FORMATE oder IMPORT_FORMATE) mit Kennung und Bereich.
function formateLesen(kernText, name) {
  const richtung = NAME_ZU_RICHTUNG[name];
  if (!richtung) throw new Error('formateLesen: unbekannte Liste ' + name);
  const zeile = (m, quelle) => ({ id: m[1], sektor: (m[2].match(/sektor: '([^']+)'/) || [])[1], quelle });
  const literal = _literalBlock(kernText, name);
  if (literal !== null) return [...literal.matchAll(/^\s*\{ id: '([^']+)'([^\n]*)/gm)].map((m) => zeile(m, 'literal'));
  const gesehen = new Set();
  const ausModulen = [];
  for (const mod of formatModuleLesen(kernText)) {
    const t = mod[richtung];
    if (!t || typeof mod.format !== 'string' || gesehen.has(mod.format)) continue;
    gesehen.add(mod.format);
    ausModulen.push({ reihe: typeof t.reihe === 'number' ? t.reihe : Infinity, f: { id: mod.format, sektor: typeof t.sektor === 'string' ? t.sektor : undefined, quelle: 'modul', modul: mod } });
  }
  ausModulen.sort((a, b) => a.reihe - b.reihe);   // wie formatListe im Kern
  return ausModulen.map((x) => x.f);
}

/* Der Name der Kern-Funktion, die ein Format baut: im alten Literal `baue: (opt) => fn(`, sonst über den Namen der Mechanik im Modul
   (`baue: { wandler: '<format>.baue@1' }`) und dessen Eintrag in FORMAT_MECHANIK (`"<name>": (opt) => fn(`). */
function bauZielAusMechanik(kernText, formatId) {
  const mod = formatModuleLesen(kernText).find((x) => x.format === formatId && x.export);
  const name = mod && mod.export.baue && mod.export.baue.wandler;
  if (!name) return null;
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Ein Baustein mit Angaben: die Quellen, aus denen er schreibt, stehen im Kern als eigene Tabelle.
  if (name === 'angaben-schreiben.baue@1') return 'FORMAT_WRITE_SOURCES';
  const m = new RegExp('"' + esc + '":\\s*\\([^)]*\\)\\s*=>\\s*([A-Za-z_$][\\w$]*)\\s*\\(').exec(String(kernText));
  if (m) return m[1];
  // A function from formats/ gets its data from the kernel: the target is the kernel function behind its `input` (FORMAT_INPUTS).
  const from = String(kernText).indexOf('/* FORMAT-CODE:BEGIN');
  if (from < 0) return null;
  const region = String(kernText).slice(from, String(kernText).indexOf('/* FORMAT-CODE:END */', from));
  const input = new RegExp("'" + esc + "':\\s*Object\\.freeze\\(\\{\\s*input:\\s*'(\\w+)'").exec(region);
  const tableOf = (n) => new RegExp('\\nconst ' + n + ' = Object\\.freeze\\(\\{\\n([\\s\\S]*?)\\n\\}\\);').exec(String(kernText));
  if (input && input[1] === 'area') {   // the area is named by the module (`sektor`), the function by FORMAT_AREAS
    const areas = tableOf('FORMAT_AREAS');
    // The table names the area itself, or the place that the module `bereich-ablauf` gives it (`orte`: person, menschen).
    const places = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'inhalt-module', 'bereich-ablauf-inhalt-modul.json'), 'utf8')).eintraege.orte;
    const keys = [mod.export.sektor, ...Object.keys(places).filter((k) => places[k] === mod.export.sektor)];
    const read = areas && new RegExp('^  (?:' + keys.join('|') + '):[^\\n]*?read: \\([^)]*\\) => ([A-Za-z_$][\\w$]*)\\(', 'm').exec(areas[1]);
    return read ? read[1] : null;
  }
  const table = tableOf('FORMAT_INPUTS');
  const target = input && table && new RegExp('^  ' + input[1] + ':\\s*\\([^)]*\\)\\s*=>\\s*([A-Za-z_$][\\w$]*)\\(', 'm').exec(table[1]);
  return target ? target[1] : null;
}

module.exports = { formateLesen, formatModuleLesen, formatAngabenTexte, bauZielAusMechanik, FORMAT_MODUL_ORDNER };
