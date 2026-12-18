#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════════════════════════
   pruefsatz-pruefen.js — stammt diese Produktdatei von Vivodepot? (15.12.2026)
   ────────────────────────────────────────────────────────────────────────────────────────────────
   Prüft den signierten Prüfsatz einer Fassung (tools/lib/pruefsatz.js) gegen den Vertrauensanker und
   den SHA-256 der heruntergeladenen Datei. Braucht keinen Schlüssel und kein Netz.

   AUFRUF
     node tools/pruefsatz-pruefen.js --pruefsatz <datei.jws> --datei <produkt.html> [--anker <jwk.json>] [--pdf <protokoll.pdf>]
       Ohne --anker gilt der Anker aus vivodepot.html dieses Baums. Sein RFC-7638-Thumbprint muss dem in
       SECURITY.md, Abschnitt 1, gleichen; sonst Abbruch. Mit --anker wird der Thumbprint nur ausgegeben.
       --pdf schreibt das Ergebnis zusätzlich als Prüfprotokoll (PDF 1.4, eine Seite).
       Exit 0 nur, wenn Kette, Zeit und Prüfsumme tragen.
     node tools/pruefsatz-pruefen.js
       ohne Argument: Selbsttest gegen tests/fixtures/pruefsatz/ unter deren eigenem Prüfstoff-Anker
       (nicht dem Produkt-Anker): jedes Paar unter gueltig/ muss tragen, jedes unter ungueltig/ scheitern.
   ════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const P = require('./lib/pruefsatz.js');

const REPO = path.join(__dirname, '..');
const FIXTURE_ORDNER = path.join(REPO, 'tests', 'fixtures', 'pruefsatz');
// Fester Zeitpunkt für den Selbsttest, damit er nicht von der Uhr abhängt.
const SELBSTTEST_JETZT = new Date('2026-12-15T12:00:00Z');

function produktAnker({ repo = REPO } = {}) {
  const anker = P.ankerAusKern(fs.readFileSync(path.join(repo, 'vivodepot.html'), 'utf8'));
  if (!anker) throw new Error('vivodepot.html trägt keinen lesbaren Anker (TRUST_AUTHORITY_PUBLIC_JWK)');
  const soll = P.ankerThumbprintAusSecurity(fs.readFileSync(path.join(repo, 'SECURITY.md'), 'utf8'));
  if (!soll) throw new Error('SECURITY.md nennt in Abschnitt 1 keinen Fingerprint');
  const ist = P.jwkThumbprint(anker);
  if (ist !== soll) throw new Error('Anker aus vivodepot.html (' + ist + ') ist nicht der aus SECURITY.md (' + soll + ')');
  return { anker, thumbprint: ist };
}

/* Je Fall <name>.jws und <name>.html; ein Fall ohne .html prüft nur die Kette. */
function ordnerPruefen(ordner, { ankerJwk, jetzt }) {
  const namen = [...new Set(fs.readdirSync(ordner).filter((d) => d.endsWith('.jws')).map((d) => d.slice(0, -4)))].sort();
  return namen.map((name) => {
    const jwsText = fs.readFileSync(path.join(ordner, name + '.jws'), 'utf8');
    const html = path.join(ordner, name + '.html');
    const dateiBytes = fs.existsSync(html) ? fs.readFileSync(html) : null;
    return { name, ...P.pruefsatzPruefen({ jwsText, dateiBytes, ankerJwk, jetzt }) };
  });
}

function selbsttest(ordner = FIXTURE_ORDNER) {
  const ankerJwk = JSON.parse(fs.readFileSync(path.join(ordner, 'anker', 'pruefstoff-anker.public.jwk.json'), 'utf8'));
  const gueltig = ordnerPruefen(path.join(ordner, 'gueltig'), { ankerJwk, jetzt: SELBSTTEST_JETZT });
  const ungueltig = ordnerPruefen(path.join(ordner, 'ungueltig'), { ankerJwk, jetzt: SELBSTTEST_JETZT });
  const fehler = [
    ...gueltig.filter((e) => !e.gueltig).map((e) => 'gueltig/' + e.name + ' scheitert: ' + e.grund),
    ...ungueltig.filter((e) => e.gueltig).map((e) => 'ungueltig/' + e.name + ' trägt, müsste scheitern'),
  ];
  if (!gueltig.length || !ungueltig.length) fehler.push('Prüfstoff unvollständig (gueltig/ oder ungueltig/ leer)');
  return { gueltig, ungueltig, fehler };
}

/* Ein Prüfprotokoll als PDF 1.4: eine Seite, Helvetica, WinAnsi. Reine Funktion, gibt die Bytes. */
function protokollPdf(zeilen) {
  const text = (s) => Buffer.from(String(s).replace(/[\\()]/g, (c) => '\\' + c), 'latin1').toString('latin1');
  const inhalt = ['BT', '/F1 10 Tf', '50 800 Td', '14 TL']
    .concat(zeilen.map((z) => '(' + text(z) + ') Tj T*')).concat(['ET']).join('\n');
  const objekte = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Length ' + Buffer.byteLength(inhalt, 'latin1') + ' >>\nstream\n' + inhalt + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const versatz = [];
  objekte.forEach((o, i) => { versatz.push(Buffer.byteLength(pdf, 'latin1')); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += 'xref\n0 ' + (objekte.length + 1) + '\n0000000000 65535 f \n'
    + versatz.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('')
    + 'trailer\n<< /Size ' + (objekte.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(pdf, 'latin1');
}

function hauptprogramm(argv, { schreiben = (t) => console.log(t), fehler = (t) => console.error(t), repo = REPO, jetzt = new Date() } = {}) {
  const wert = (n) => { const i = argv.indexOf(n); return (i >= 0 && argv[i + 1]) ? argv[i + 1] : null; };
  if (argv.length === 0) {
    const r = selbsttest();
    schreiben('[pruefsatz-pruefen] Selbsttest gegen den Prüfstoff-Anker (NICHT der Produkt-Anker): '
      + r.gueltig.length + ' gültig erwartet, ' + r.ungueltig.length + ' ungültig erwartet.');
    for (const e of r.ungueltig) schreiben('[pruefsatz-pruefen]   ungueltig/' + e.name + ': ' + (e.gueltig ? 'TRÄGT' : e.grund));
    for (const f of r.fehler) fehler('[pruefsatz-pruefen] FEHLER: ' + f);
    return r.fehler.length ? 1 : 0;
  }
  const pruefsatz = wert('--pruefsatz');
  const datei = wert('--datei');
  if (!pruefsatz || !datei) {
    fehler('[pruefsatz-pruefen] Aufruf: --pruefsatz <datei.jws> --datei <produkt.html> [--anker <jwk.json>] [--pdf <pfad>], oder ohne Argument für den Selbsttest.');
    return 2;
  }
  let ankerJwk; let herkunft;
  if (wert('--anker')) {
    ankerJwk = JSON.parse(fs.readFileSync(wert('--anker'), 'utf8'));
    herkunft = 'Anker aus ' + wert('--anker') + ', Thumbprint ' + P.jwkThumbprint(ankerJwk) + ' (mit SECURITY.md, Abschnitt 1, vergleichen)';
  } else {
    const a = produktAnker({ repo });
    ankerJwk = a.anker;
    herkunft = 'Anker aus vivodepot.html, Thumbprint ' + a.thumbprint + ' = SECURITY.md, Abschnitt 1';
  }
  const dateiBytes = fs.readFileSync(datei);
  const e = P.pruefsatzPruefen({ jwsText: fs.readFileSync(pruefsatz, 'utf8'), dateiBytes, ankerJwk, jetzt });
  const zeilen = ['Vivodepot Pruefsatz: ' + (e.gueltig ? 'GUELTIG' : 'UNGUELTIG'), herkunft,
    'Datei: ' + path.basename(datei) + ', SHA-256 ' + P.sha256Hex(dateiBytes)];
  if (e.gueltig) {
    zeilen.push('Fassung ' + e.nutzlast.fassung + ', Produkt ' + e.nutzlast.slug + ', ausgestellt ' + e.nutzlast.validFrom,
      'Programmdatei (kern) SHA-256 ' + e.nutzlast.kernPruefsumme,
      'Sicherheitsaktualisierungen mindestens bis ' + (e.nutzlast.sicherheitBis || '-'),
      'Ausgabestelle ' + e.stelle.thumbprint + ', Zertifikat bis ' + e.stelle.bis);
  } else {
    zeilen.push('Grund: ' + e.grund);
  }
  zeilen.push('Geprueft ' + jetzt.toISOString());
  for (const z of zeilen) (e.gueltig ? schreiben : fehler)('[pruefsatz-pruefen] ' + z);
  if (wert('--pdf')) fs.writeFileSync(wert('--pdf'), protokollPdf(zeilen));
  return e.gueltig ? 0 : 1;
}

if (require.main === module) {
  try { process.exitCode = hauptprogramm(process.argv.slice(2)); } catch (err) { console.error('[pruefsatz-pruefen] ' + err.message); process.exitCode = 1; }
}

module.exports = { hauptprogramm, selbsttest, ordnerPruefen, produktAnker, protokollPdf, FIXTURE_ORDNER, SELBSTTEST_JETZT };
