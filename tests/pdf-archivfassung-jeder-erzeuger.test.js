'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Jede PDF-Ausgabe des Kerns ist PDF/A — der Wächter gegen die Klasse (01.10.2026)
   ────────────────────────────────────────────────────────────────────────
   veraPDF (tests/verapdf-lauf.test.js) prüft die PDF-Wege, die tools/kern-pdfs-erzeugen.mjs erzeugt. Ein neuer
   PDF-Erzeuger im Kern, der _pdfArchivfassungInstallieren vergisst, gäbe ein PDF ohne OutputIntent und XMP aus, und
   kein veraPDF-Lauf sähe ihn. Darum: jede Stelle `new window.jspdf.jsPDF(` im Kern ruft die Installation innerhalb
   der nächsten Zeilen auf, so wie _pdfSchriftPruefungInstallieren (U2-ADR-263).
   Dazu die reinen Teile: das XMP trägt Teil und Stufe und spiegelt die Info-Werte, das Datum wird ISO 8601.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));
const ABSTAND = 8;

function erzeugerOhneArchiv(text) {
  const zeilen = text.split('\n');
  const raus = [];
  zeilen.forEach((z, i) => {
    if (!/new window\.jspdf\.jsPDF\(/.test(z)) return;
    const fenster = zeilen.slice(i, i + ABSTAND).join('\n');
    if (!/_pdfArchivfassungInstallieren\(doc\)/.test(fenster)) raus.push((i + 1) + ': ' + z.trim().slice(0, 100));
  });
  return raus;
}

test('[PDF/A·Wächter] jeder PDF-Erzeuger im Kern installiert die Archivfassung', () => {
  const stellen = KERN.split('\n').filter((z) => /new window\.jspdf\.jsPDF\(/.test(z));
  assert.ok(stellen.length >= 7, 'Positivkontrolle: die Erzeuger werden gefunden (' + stellen.length + ')');
  assert.deepEqual(erzeugerOhneArchiv(KERN), []);
});

test('[PDF/A·Wächter·Rot-Beweis] ein neuer Erzeuger ohne Installation fällt auf', () => {
  const neu = "function neuesPdf() {\n  const doc = new window.jspdf.jsPDF({ unit: 'pt' });\n  _pdfSchriftPruefungInstallieren(doc);\n  return doc;\n}\n";
  assert.equal(erzeugerOhneArchiv(neu).length, 1);
});

test('[PDF/A·XMP] Teil, Stufe und die Info-Werte stehen im Paket; Sonderzeichen sind maskiert', () => {
  const { V } = ladeKern();
  const x = V.pdfArchivXmp(2, { producer: 'jsPDF 4.2.1', creationDate: "D:20261001101500+02'00'", title: 'Vorsorge & Co <Entwurf>' });
  assert.match(x, /<pdfaid:part>2<\/pdfaid:part><pdfaid:conformance>B<\/pdfaid:conformance>/);
  assert.match(x, /<pdf:Producer>jsPDF 4\.2\.1<\/pdf:Producer>/);
  assert.match(x, /<xmp:CreateDate>2026-10-01T10:15:00\+02:00<\/xmp:CreateDate>/);
  assert.match(x, /Vorsorge &amp; Co &lt;Entwurf&gt;/);
  assert.doesNotMatch(x, /dc:creator/, 'was im Info-Dictionary fehlt, steht auch nicht im XMP');
  assert.match(V.pdfArchivXmp(3, {}), /<pdfaid:part>3<\/pdfaid:part>/);
});

test('[PDF/A·XMP] das PDF-Datum wird ISO 8601, auch mit Z und ohne Zone; Unlesbares ergibt null', () => {
  const { V } = ladeKern();
  assert.equal(V._pdfDatumAlsXmp("D:20261001101500-05'30'"), '2026-10-01T10:15:00-05:30');
  assert.equal(V._pdfDatumAlsXmp('D:20261001101500Z'), '2026-10-01T10:15:00Z');
  assert.equal(V._pdfDatumAlsXmp('D:20261001101500'), '2026-10-01T10:15:00Z');
  assert.equal(V._pdfDatumAlsXmp('gestern'), null);
});
