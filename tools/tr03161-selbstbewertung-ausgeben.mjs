#!/usr/bin/env node
/* tr03161-selbstbewertung-ausgeben.mjs — die Selbstbewertung nach BSI TR-03161 Teil 2 auf drei Wegen (16.12.2026)
   Quelle ist allein docs/security/tr-03161-2-selbstbewertung.json (Status nach OSCAL). Daraus entstehen:
     docs/security/tr-03161-2-selbstbewertung.md   zum Lesen im Repository
     docs/security/tr-03161-2-selbstbewertung.pdf  zum Weitergeben, mit QR auf das veröffentlichte Dokument
   Der QR-Code entsteht mit dem QR-Baustein des Kerns (aus vivodepot.html gelesen, nicht nachgebaut).

   Aufruf:
     node tools/tr03161-selbstbewertung-ausgeben.mjs            md und PDF schreiben
     node tools/tr03161-selbstbewertung-ausgeben.mjs --nur-md   nur md (ohne Browser)
   Exit 0 geschrieben, 1 Fehler. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const QUELLE = path.join(REPO, 'docs/security/tr-03161-2-selbstbewertung.json');
const MD = path.join(REPO, 'docs/security/tr-03161-2-selbstbewertung.md');
const PDF = path.join(REPO, 'docs/security/tr-03161-2-selbstbewertung.pdf');

const STATUS = { implemented: 'umgesetzt', partial: 'teilweise', planned: 'geplant', alternative: 'Alternative', 'not-applicable': 'nicht anwendbar' };

export function bewertungLesen(text) {
  const j = JSON.parse(text);
  for (const a of j.anforderungen) {
    if (!STATUS[a.status]) throw new Error(a.id + ': Status „' + a.status + '“ ist kein OSCAL-Status dieser Liste');
    if (!j.pruefaspekte.some((p) => p.nr === a.pruefaspekt)) throw new Error(a.id + ': Prüfaspekt ' + a.pruefaspekt + ' fehlt');
  }
  return j;
}

const zelle = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const probeText = (a) => (a.probe || []).map((p) => (p.repo ? 'Auslieferung: ' : '') + '`' + p.datei + '`' + (p.kennung ? ' · `' + p.kennung + '`' : '')).join('<br>') || '—';
const belegText = (a) => (a.beleg || []).map((b) => '`' + b + '`').join('<br>') || '—';

export function mdBauen(j) {
  const z = [];
  z.push('# ' + j.titel, '');
  for (const absatz of j.einleitung) z.push(absatz, '');
  z.push('| Prüfaspekt | umgesetzt | teilweise | geplant | Alternative | nicht anwendbar |', '|---|---|---|---|---|---|');
  for (const p of j.pruefaspekte) {
    const n = (s) => j.anforderungen.filter((a) => a.pruefaspekt === p.nr && a.status === s).length;
    z.push(`| (${p.nr}) ${p.titel} | ${n('implemented')} | ${n('partial')} | ${n('planned')} | ${n('alternative')} | ${n('not-applicable')} |`);
  }
  z.push('');
  for (const p of j.pruefaspekte) {
    z.push(`## Prüfaspekt (${p.nr}): ${p.titel}`, '');
    if (p.hinweis) z.push(p.hinweis, '');
    z.push('| Anforderung | Gegenstand | Stand | Umsetzung | Fundstelle | Probe |', '|---|---|---|---|---|---|');
    for (const a of j.anforderungen.filter((x) => x.pruefaspekt === p.nr)) {
      z.push(`| ${a.id} | ${zelle(a.gegenstand)} | ${STATUS[a.status]} | ${zelle(a.umsetzung)} | ${belegText(a)} | ${probeText(a)} |`);
    }
    z.push('');
  }
  z.push('## Fassung und Quelle', '');
  const k = j.katalog;
  z.push(`${k.name}, Version ${k.fassung} vom ${k.datum}. Quelle: ${k.quelle} (SHA-256 des PDF: \`${k.sha256}\`).`,
    'Die Kennungen O.* stammen aus der Technischen Richtlinie; die Spalte „Gegenstand“ fasst die Anforderung in eigenen Worten.',
    'Den Wortlaut gibt allein die Richtlinie.', '',
    'Maschinenlesbar: [`tr-03161-2-selbstbewertung.json`](tr-03161-2-selbstbewertung.json), Status nach OSCAL',
    '(implemented, partial, planned, alternative, not-applicable). Zum Weitergeben: [`tr-03161-2-selbstbewertung.pdf`](tr-03161-2-selbstbewertung.pdf).',
    `Bezug: [Bedrohungsmodell](bedrohungsmodell.md), [Verfahren nach IT-Grundschutz++](../grundschutz/verfahren-und-zustaendigkeiten.md), [\`SECURITY.md\`](../../SECURITY.md).`, '');
  z.push('Stand: ' + j.stand + '.', '');
  return z.join('\n');
}

function qrBaustein() {
  const { mitBibliothekenLesen } = createRequire(import.meta.url)('./lib/bibliotheken-einsetzen.js');
  const kern = mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'));
  const a = kern.indexOf('\nvar qrcode = function() {');
  const e = kern.indexOf('\n}();', a);
  if (a < 0 || e < 0) throw new Error('QR-Baustein im Kern nicht gefunden');
  const ctx = {};
  vm.runInNewContext(kern.slice(a, e + 5) + '\nthis.qrcode = qrcode;', ctx);
  return ctx.qrcode;
}

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function htmlBauen(j) {
  const qr = qrBaustein()(0, 'M'); qr.addData(j.veroeffentlicht); qr.make();
  const reihen = (p) => j.anforderungen.filter((a) => a.pruefaspekt === p.nr).map((a) =>
    `<tr><td>${esc(a.id)}</td><td>${esc(a.gegenstand)}</td><td>${STATUS[a.status]}</td><td>${esc(a.umsetzung)}</td><td class="m">${(a.beleg || []).map(esc).join('<br>')}</td><td class="m">${(a.probe || []).map((x) => (x.repo ? 'Auslieferung: ' : '') + esc(x.datei) + (x.kennung ? ' · ' + esc(x.kennung) : '')).join('<br>')}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(j.titel)}</title><style>
body{font-family:Helvetica,Arial,sans-serif;font-size:8.5pt;line-height:1.35;color:#111}h1{font-size:15pt}h2{font-size:11pt;margin-top:14pt}
table{border-collapse:collapse;width:100%}td,th{border:0.5pt solid #999;padding:2pt 3pt;vertical-align:top;text-align:left}
th{background:#eee}.m{font-family:Menlo,monospace;font-size:7pt;word-break:break-all}.kopf{display:flex;gap:12pt;align-items:flex-start}
p{text-align:justify}</style></head><body>
<div class="kopf"><div><h1>${esc(j.titel)}</h1>${j.einleitung.map((x) => '<p>' + esc(x) + '</p>').join('')}</div>
<figure><img alt="QR-Code: veröffentlichtes Dokument" src="${qr.createDataURL(3, 4)}"><figcaption class="m">${esc(j.veroeffentlicht)}</figcaption></figure></div>
${j.pruefaspekte.map((p) => `<h2>Prüfaspekt (${p.nr}): ${esc(p.titel)}</h2>${p.hinweis ? '<p>' + esc(p.hinweis) + '</p>' : ''}<table><tr><th>Anforderung</th><th>Gegenstand</th><th>Stand</th><th>Umsetzung</th><th>Fundstelle</th><th>Probe</th></tr>${reihen(p)}</table>`).join('')}
<h2>Fassung und Quelle</h2><p>${esc(j.katalog.name)}, Version ${esc(j.katalog.fassung)} vom ${esc(j.katalog.datum)}. Quelle: ${esc(j.katalog.quelle)}. Die Kennungen stammen aus der Richtlinie, die Spalte „Gegenstand“ fasst sie in eigenen Worten. Stand: ${esc(j.stand)}.</p>
</body></html>`;
}

async function pdfSchreiben(j) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const netzSperre = require('./lib/netz-sperre.js');
  const b = await chromium.launch(netzSperre.mitSperre());
  try {
    const s = await b.newPage();
    await s.setContent(htmlBauen(j));
    await s.pdf({ path: PDF, format: 'A4', landscape: true, printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' } });
  } finally { await b.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const j = bewertungLesen(fs.readFileSync(QUELLE, 'utf8'));
    fs.writeFileSync(MD, mdBauen(j));
    process.stdout.write('[tr03161] geschrieben: ' + path.relative(REPO, MD) + '\n');
    if (!process.argv.includes('--nur-md')) { await pdfSchreiben(j); process.stdout.write('[tr03161] geschrieben: ' + path.relative(REPO, PDF) + '\n'); }
  } catch (e) { process.stderr.write('[tr03161] ' + e.message + '\n'); process.exit(1); }
}
