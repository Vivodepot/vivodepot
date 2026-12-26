#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   zuordnung-vorschlag-issue.js — ein Issue „Map this field“ durch die Prüfung der Zuordnungs-Vorschläge (18.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Eine Prüfung, nicht zwei: Die Hülle entsteht wie bei der Aufnahme (tools/beitrag-aufnehmen.js, huelleAusIssueZuordnung), geprüft
   wird mit tools/zuordnung-vorschlag-pruefen.js gegen bereiche/bezuege.json, die Quellenliste und den Feldkatalog. Mail und
   Studio-Datei gehen durch dieselbe Prüfung. Über die Aufnahme entscheidet die Vivodepot GmbH mit dem Etikett „angenommen“
   (U2-ADR-409, Station Freigabe); dieses Werkzeug entscheidet nichts.

   Drei Aufrufe, alle ohne Netz; GitHub liest und schreibt nur der Workflow .github/workflows/zuordnung-vorschlag.yml:
     --issue <text.md> --kommentar <aus.md>   prüft den Text eines Issues, schreibt den Kommentar (grün oder rot mit Grund).
                                              Exit 0 grün, 1 rot.
     --aufgenommen <issues.json>              liest eine Liste [{ number, body }] (Ausgabe von gh issue list --json number,body)
                                              und druckt je Issue, dessen Zuordnung schon in bereiche/bezuege.json steht,
                                              eine Zeile „<nummer><TAB><kennung>“. Der Workflow schließt diese Issues.
     --abholen <issues.json> --nachweis <ordner>   nimmt jedes angenommene Issue, dessen Zuordnung noch nicht im Register steht,
                                              mit tools/beitrag-aufnehmen.js --issue-zuordnung auf (dieselbe Prüfung, Nachweis der
                                              Erklärung außerhalb des Baums). Die Liste holt die aufnehmende Rolle lesend:
                                              gh issue list -R vivodepot/vivodepot --label angenommen --state open
                                                --json number,body,url,createdAt,author
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const B = require('./beitrag-aufnehmen.js');
const V = require('./zuordnung-vorschlag-pruefen.js');
const FV = require('./lib/feldkatalog-voll.js');

const REPO = path.join(__dirname, '..');
const MARKE = '<!-- vivodepot-zuordnung-pruefung -->';
const REGISTER_FELD = 'https://register.vivodepot.de/feld/';
const lesen = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const schluessel = (z) => [z.kennung, z.datensatz, z.ziel, z.fassung].join('\u0000');

function huelle(text, tag, baum = REPO) {
  return B.huelleAusIssueZuordnung({ erklaerung: text, tag, quellen: lesen(path.join(baum, 'bereiche', 'bezuege-quellen.json')) });
}

/** Prüft den Text eines Issues. Ergebnis: { ok, zeilen, befunde }. */
function issuePruefen(text, { tag, baum = REPO } = {}) {
  const katalog = path.join(baum, 'bereiche', 'feldkatalog.json');
  const r = V.zuordnungVorschlagPruefen(huelle(text, tag, baum), {
    bestand: lesen(path.join(baum, 'bereiche', 'bezuege.json')),
    lock: lesen(path.join(baum, 'bereiche', 'bezuege-quellen.json')),
    kennungen: fs.existsSync(katalog) ? V.kennungenLesen(katalog) : undefined,
  });
  return { ok: r.befunde.length === 0, zeilen: r.zeilen, befunde: r.befunde };
}

/* Der Kommentar erscheint im Namen des Repos, sein Inhalt stammt zum Teil aus fremden Issues. Alles daraus steht darum in EINER
   Codezeile: dort wirken weder Markdown noch HTML, Erwähnung (@), Verweis (#1) oder Link. Backticks könnten die Codezeile beenden
   und werden ersetzt, Umbrüche und Steuerzeichen (auch Richtungszeichen) werden Leerzeichen, die Länge ist begrenzt. */
const FREMD_MAX = 300;
const BEFUNDE_MAX = 20;
function fremd(x) {
  const s = String(x == null ? '' : x).replace(/[\p{C}\p{Z}]+/gu, ' ').replace(/`/g, "'").trim();
  const z = [...s];
  return '`' + (z.length > FREMD_MAX ? z.slice(0, FREMD_MAX).join('') + ' …' : s || '–') + '`';
}
/** Eine Kennung, wie das Register sie bildet; nur sie wird Teil einer Adresse oder einer Ausgabezeile für den Workflow. */
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

function kommentar(r) {
  if (r.ok) {
    const z = r.zeilen[0];
    return [MARKE, '**Machine check passed.**', '',
      fremd(z.kennung) + ' → ' + fremd(z.datensatz) + ' ' + fremd(z.ziel) + ' (' + fremd(z.fassung) + '), grade ' + fremd(z.grad) + '.', '',
      'Vivodepot GmbH decides on the inclusion.' + (KENNUNG.test(z.kennung) ? ' Field page: ' + REGISTER_FELD + z.kennung : ''), ''].join('\n');
  }
  return [MARKE, '**Machine check found problems.** Please edit the issue; the check runs again.', '',
    ...r.befunde.slice(0, BEFUNDE_MAX).map((b) => '- ' + fremd(b.art + ': ' + b.text)), ''].join('\n');
}

/** Issues, deren Zuordnung schon im Register steht (öffentliche Tabelle und, wo vorhanden, das Bezüge-Modul): [{ nummer, kennung }]. */
function aufgenommen(issues, { baum = REPO } = {}) {
  const da = new Set(FV.bezuegeVoll(baum).zeilen.map(schluessel));
  const raus = [];
  for (const i of issues) {
    const zeilen = V.alsZeilen(huelle(i.body, '2000-01-01', baum));
    if (zeilen.length && zeilen.every((z) => da.has(schluessel(z)) && KENNUNG.test(z.kennung))) raus.push({ nummer: i.number, kennung: zeilen[0].kennung });
  }
  return raus;
}

/* Das Etikett „angenommen“ bindet den Text nicht von selbst (eine Änderung nimmt es im Workflow weg, mit kurzem Fenster dazwischen).
   Darum trägt jedes Ergebnis die übernommenen Zeilen; wer aufnimmt, vergleicht sie vor dem Commit mit dem Angenommenen. */
function abholen(issues, { nachweis, baum = REPO }) {
  const zeilenLesen = () => FV.bezuegeVoll(baum).zeilen;
  const schon = new Set(aufgenommen(issues, { baum }).map((x) => x.nummer));
  const ergebnis = [];
  for (const i of issues.filter((x) => !schon.has(x.number))) {
    const text = path.join(nachweis, 'issue-' + i.number + '.md');
    fs.mkdirSync(nachweis, { recursive: true });
    fs.writeFileSync(text, String(i.body || ''));
    const tag = String(i.createdAt || '').slice(0, 10);
    const vorher = new Set(zeilenLesen().map(schluessel));
    const r = spawnSync(process.execPath, [path.join(__dirname, 'beitrag-aufnehmen.js'), '--issue-zuordnung', '--baum', baum,
      '--pr', i.url, '--pr-konto', (i.author && i.author.login) || '', '--pr-tag', tag, '--pr-erklaerung', text, '--nachweis', nachweis],
    { encoding: 'utf8' });
    fs.unlinkSync(text);
    ergebnis.push({ nummer: i.number, ok: r.status === 0, ausgabe: (r.stderr || '').trim(), nachricht: r.stdout || '',
      uebernommen: r.status === 0 ? zeilenLesen().filter((z) => !vorher.has(schluessel(z))) : [] });
  }
  return ergebnis;
}

/** Was --abholen druckt, und sein Exit: rot bei jeder Abweisung und bei jeder Aufnahme, zu der keine Zeile zum Vergleich da ist. */
function abholBericht(e) {
  const zeilen = [];
  for (const x of e) {
    zeilen.push(x.ok ? 'AUFGENOMMEN #' + x.nummer + '\n' + x.nachricht : 'ABGEWIESEN #' + x.nummer + ' ' + x.ausgabe);
    for (const z of x.uebernommen) zeilen.push('VOR DEM COMMIT MIT DEM ANGENOMMENEN VERGLEICHEN #' + x.nummer + ': ' + JSON.stringify(z));
    if (x.ok && !x.uebernommen.length) zeilen.push('ROT #' + x.nummer + ': aufgenommen, aber keine übernommene Zeile gefunden; nicht committen');
  }
  return { zeilen, code: e.every((x) => x.ok && x.uebernommen.length) ? 0 : 1 };
}

function main(argv) {
  const wert = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  if (wert('--issue')) {
    const r = issuePruefen(fs.readFileSync(wert('--issue'), 'utf8'), { tag: new Date().toISOString().slice(0, 10) });
    if (wert('--kommentar')) fs.writeFileSync(wert('--kommentar'), kommentar(r));
    console.log('[zuordnung-vorschlag-issue] ' + (r.ok ? 'grün' : 'rot, ' + r.befunde.length + ' Befund(e)'));
    return r.ok ? 0 : 1;
  }
  if (wert('--aufgenommen')) {
    for (const x of aufgenommen(lesen(wert('--aufgenommen')))) console.log(x.nummer + '\t' + x.kennung);
    return 0;
  }
  if (wert('--abholen')) {
    if (!wert('--nachweis')) { console.error('zuordnung-vorschlag-issue: --abholen braucht --nachweis <ordner außerhalb des Baums>'); return 2; }
    const e = abholen(lesen(wert('--abholen')), { nachweis: path.resolve(wert('--nachweis')) });
    const b = abholBericht(e);
    for (const z of b.zeilen) console.log(z);
    return b.code;
  }
  console.error('Aufruf: --issue <text.md> --kommentar <aus.md> | --aufgenommen <issues.json> | --abholen <issues.json> --nachweis <ordner>');
  return 2;
}

module.exports = { MARKE, FREMD_MAX, BEFUNDE_MAX, issuePruefen, kommentar, aufgenommen, abholen, abholBericht };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
