'use strict';
/* Die Frage nach dem Einbetten vor JEDER PDF-Ausgabe, an einer Stelle (18.10.2026, „Frage nach dem Einbetten,
   nicht nach dem Zweck“; U2-ADR-476). Eine Probe über die Liste der Erzeuger, kein Einzelfall:
   (1) Jeder PDF-Erzeuger des Kerns (jede Funktion, die _pdfArchivfassungInstallieren ruft) holt die Bytes seiner Ausgabe über
       pdfAusgabeBlob, und nur dort wird gefragt. Ein neuer Erzeuger fällt auf, bis er hier steht und über die Stelle geht.
   (2) Jeder Erzeuger bettet etwas ein; sonst gäbe es nichts zu fragen.
   (3) „Nein“ nimmt alle Anhänge heraus, „Ja“ behält sie; ohne Anhang wird nicht gefragt.
   (4) Eine Frage je Ausgabevorgang (30.11.2026): die KBV-PKA-Kette und im Anlass Öffnen und Speichern teilen einen
       pdfAusgabeVorgang; das erste PDF fragt, die weiteren nehmen dieselbe Antwort. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');

function funktionen(text) {
  const liste = [];
  const re = /^(?:async )?function ([A-Za-z_$][\w$]*)\(/gm;
  let m;
  while ((m = re.exec(text))) {
    // Ein Einzeiler (function f(x) { return …; }) endet in seiner Kopfzeile; sonst schluckte er die Funktionen dahinter.
    // Der Körper beginnt hinter „function name(“: der eigene Name im Kopf ist kein Aufruf.
    const zeilenEnde = text.indexOf('\n', m.index);
    const kopf = text.slice(m.index, zeilenEnde < 0 ? text.length : zeilenEnde);
    const zahl = (z) => (kopf.match(z) || []).length;
    if (/\}\s*$/.test(kopf) && zahl(/\{/g) === zahl(/\}/g)) { liste.push({ name: m[1], koerper: kopf.slice(m[0].length) }); continue; }
    const ende = text.indexOf('\n}\n', m.index);
    liste.push({ name: m[1], koerper: text.slice(m.index + m[0].length, ende < 0 ? text.length : ende + 2) });
  }
  return liste;
}
const ohneKommentar = (k) => k.split('\n').filter((z) => !/^\s*(\/\/|\*|\/\*)/.test(z)).join('\n');

// Die Erzeuger des Kerns, je mit der Funktion, die seine Ausgabe hinausgibt (meist er selbst).
const ERZEUGER = Object.freeze({
  flowCardPdf: 'flowCardPdf',
  uebergabeWiderrufPdfErzeugen: 'uebergabeWiderrufPdfErzeugen',
  questionSheetPdf: 'questionSheetPdf',
  _dokumentPdfMitPruefung: 'flowDokumentDateiSichern',
  flowSituationPdf: 'flowSituationPdf',
  anlassPdfAusgeben: 'anlassPdfAusgeben',
  documentPdfBlob: 'documentPdfBlob',   // seit 18.12.2026 baut documentPdfBlob das Bündel-PDF (auch für den SHL-Link); documentPdfOutput gibt den Blob hinaus
  flowVollDepotPdf: 'flowVollDepotPdf',
  flowBereichPdf: 'flowBereichPdf',
  antwortPdfAusgeben: 'antwortPdfAusgeben',
  antwortKopiePdfAusgeben: 'antwortKopiePdfAusgeben',
  _formatPdfAusgeben: '_formatPdfAusgeben',   // vCard und Termine als PDF, die Datei hängt byte-gleich daran
  _formatInhaltPdfBytes: '_formatInhaltPdfBytes',   // das PDF des Antragsinhalts als Anhang der Datei im Standard (U2-ADR-465, Nachtrag 02.12.2026)
  planAusgabePdf: 'planAusgabePdf',   // Plan aus einem Format-Modul (18.12.2026): je Seite das XML des Codes, dazu der Datensatz des Bereichs
  empfaengerPdfHerausgeben: 'empfaengerPdfHerausgeben',   // L9 (18.12.2026): der Zuschnitt eines Empfängerkreises als PDF, Datenfassung eingebettet
});
// Wer pdfBlobGeprueft außerhalb der Ausgabestelle ruft, gibt nichts hinaus (Ablage im eigenen Depot).
const OHNE_AUSGABE = Object.freeze(['pdfAusgabeBlob', 'flowDokumentInMappeAblegen']);

function befunde(text) {
  const fn = funktionen(text);
  const nach = new Map(fn.map((f) => [f.name, ohneKommentar(f.koerper)]));
  const erzeuger = fn.filter((f) => /_pdfArchivfassungInstallieren\(doc\)/.test(ohneKommentar(f.koerper))).map((f) => f.name).sort();
  const out = [];
  const bekannt = Object.keys(ERZEUGER).sort();
  for (const n of erzeuger) if (!bekannt.includes(n)) out.push('neuer Erzeuger ohne Eintrag: ' + n);
  for (const n of bekannt) if (!erzeuger.includes(n)) out.push('Eintrag ohne Erzeuger: ' + n);
  for (const n of erzeuger) {
    const k = nach.get(n) || '';
    if (!/pdfDatenfassungEinbetten\(doc|_pdfAnhangEinbetten\(doc/.test(k)) out.push(n + ': bettet nichts ein');
    const aus = nach.get(ERZEUGER[n] || n) || '';
    if (!/pdfAusgabeBlob\(doc/.test(aus)) out.push(n + ': Ausgabe nicht über pdfAusgabeBlob');
  }
  for (const f of fn) {
    const k = ohneKommentar(f.koerper);
    if (/pdfBlobGeprueft\(doc\)/.test(k) && !OHNE_AUSGABE.includes(f.name)) out.push(f.name + ': pdfBlobGeprueft an der Frage vorbei');
    if (/_pdfZweckErfragen\(/.test(k) && f.name !== 'pdfAusgabeBlob') out.push(f.name + ': eigene Frage statt der einen Stelle');
  }
  return out;
}

test('[PDF·Einbetten-Frage] jeder Erzeuger bettet ein und gibt nur über pdfAusgabeBlob aus, gefragt wird nur dort', () => {
  assert.deepEqual(befunde(KERN), []);
  assert.equal(Object.keys(ERZEUGER).length, 15);   // 13 → 14: Antragsinhalt (K9) und Plan aus dem Format-Modul; 14 → 15: Empfänger-PDF (L9)
});

test('[PDF·Einbetten-Frage·Rot-Beweis] ein Erzeuger an der Frage vorbei, eine eigene Frage und ein neuer Erzeuger fallen auf', () => {
  const vorbei = KERN.replace(/pdfAusgabeBlob\(doc, opt && opt\.zweck\)\.then\(\(blob\) => \(blob \? dateiAusgeben\(blob, basis \+ '\.pdf', 'application\/pdf'\) : 'abgebrochen'\)\)\); \}\)\);/,
    "dateiAusgeben(pdfBlobGeprueft(doc), basis + '.pdf', 'application/pdf')); }));");
  assert.notEqual(vorbei, KERN, 'die Ersetzung muss greifen');
  assert.ok(befunde(vorbei).some((b) => /^antwortPdfAusgeben: /.test(b)), befunde(vorbei).join('; '));
  const eigene = KERN.replace('function questionSheetPdf(m, fileBase, sheet, opt) {',
    'function questionSheetPdf(m, fileBase, sheet, opt) {\n  _pdfZweckErfragen();');
  assert.ok(befunde(eigene).includes('questionSheetPdf: eigene Frage statt der einen Stelle'));
  const neu = KERN + '\nfunction neuesPdf() {\n  _pdfArchivfassungInstallieren(doc);\n}\n';
  assert.ok(befunde(neu).includes('neuer Erzeuger ohne Eintrag: neuesPdf'));
});

const SAUBER = '%PDF-1.3\n1 0 obj\n<< /Type /Catalog >>\nendobj\n';
const docMit = (n) => ({ __vdAnhaenge: Array.from({ length: n }, (_, i) => ({ dateiname: 'a' + i })), output: () => new TextEncoder().encode(SAUBER).buffer });   // eigener Puffer: Buffer.from teilt den Pool, die Bytes begännen nicht bei %PDF-

test('[PDF·Einbetten-Frage·Wirkung] „Nein“ nimmt alle Anhänge heraus, „Ja“ behält sie; Abbrechen gibt keine Datei', async () => {
  const V = ladeMitAusgabe().V;
  assert.equal(typeof V.pdfAusgabeBlob, 'function', 'Vorbedingung: tests/load-kern.js reicht pdfAusgabeBlob durch');
  const nein = docMit(2);
  assert.ok(await V.pdfAusgabeBlob(nein, 'hochladen'));
  assert.equal(nein.__vdAnhaenge.length, 0);
  const ja = docMit(2);
  assert.ok(await V.pdfAusgabeBlob(ja, 'aufbewahren'));
  assert.equal(ja.__vdAnhaenge.length, 2);
  const ohne = docMit(0);
  assert.ok(await V.pdfAusgabeBlob(ohne, 'hochladen'), 'ohne Anhang keine Frage, die Datei entsteht');
});

test('[PDF·Einbetten-Frage·Vorgang] ein Vorgang fragt einmal, jedes weitere PDF nimmt dieselbe Antwort', async () => {
  const V = ladeMitAusgabe().V;
  assert.equal(typeof V.pdfAusgabeVorgang, 'function', 'Vorbedingung: tests/load-kern.js reicht pdfAusgabeVorgang durch');
  const vorgang = V.pdfAusgabeVorgang('hochladen');
  const erst = docMit(1);
  assert.ok(await V.pdfAusgabeBlob(erst, vorgang));
  const antwort = vorgang.antwort;
  assert.ok(antwort, 'das erste PDF hat gefragt');
  const zweit = docMit(3);
  assert.ok(await V.pdfAusgabeBlob(zweit, vorgang));
  assert.equal(vorgang.antwort, antwort, 'das zweite PDF fragt nicht neu');
  assert.deepEqual([erst.__vdAnhaenge.length, zweit.__vdAnhaenge.length], [0, 0], 'beide folgen „Nein“');
});

test('[PDF·Einbetten-Frage·Vorgang] KBV-PKA-Kette und Anlass (Öffnen, Speichern) geben einen gemeinsamen Vorgang mit', () => {
  const kbv = KERN.slice(KERN.indexOf("const speichern = () => mitVereinbarung(format, (vb)"));
  assert.match(kbv.slice(0, 1500), /const pdfVorgang = pdfAusgabeVorgang\(\);[\s\S]*documentPdfOutput\(b, dateiBasis, \{ titel, zweck: pdfVorgang, _auswahl: opt && opt\._auswahl \}\)/);
  const anlass = KERN.slice(KERN.indexOf("const bauen = (opt) => mitVereinbarung('anlass:' + def.id"));
  const teil = anlass.slice(0, 12000);   // der Anlass-Weg bis „Fertig“
  assert.match(teil, /const pdfVorgang = pdfAusgabeVorgang\(zweckVorgabe\);/);
  assert.equal((teil.match(/anlassPdfAusgeben\(a\.datensatz, dateiBasis, Object\.assign\(\{ (?:nurBlob: true, )?zweck: pdfVorgang, _auswahl: opt && opt\._auswahl \}/g) || []).length, 2, 'Öffnen und Speichern');
});

test('[PDF·Einbetten-Frage·Vorgang·Rot-Beweis] ein Speichern mit eigener Frage fiele auf', () => {
  const anlass = KERN.slice(KERN.indexOf("const bauen = (opt) => mitVereinbarung('anlass:' + def.id")).slice(0, 12000);
  const umgebaut = anlass.replace('Object.assign({ zweck: pdfVorgang, ', 'Object.assign({ zweck: zweckVorgabe, ');
  assert.notEqual(umgebaut, anlass);
  assert.equal((umgebaut.match(/anlassPdfAusgeben\(a\.datensatz, dateiBasis, Object\.assign\(\{ (?:nurBlob: true, )?zweck: pdfVorgang, _auswahl: opt && opt\._auswahl \}/g) || []).length, 1);
});

/* Die Quelldateien (crypto/, formats/, checks/, transfers/, outputs/, migrations/): Sie kommen erst beim Bau in die Anwendung, der Kern oben zeigt sie nicht. */
test('[PDF·Einbetten-Frage·Quelldateien] keine Quelldatei erzeugt ein PDF oder gibt eines an der Frage vorbei aus, mit Rot-Beweis', () => {
  const { sourceFindings, textsWithPlanted } = require('./helfer/source-functions.js');
  const muster = /_pdfArchivfassungInstallieren|pdfBlobGeprueft|_pdfZweckErfragen|jsPDF|\.output\s*\(/;
  assert.deepEqual(sourceFindings(muster), []);
  const gepflanzt = sourceFindings(muster, { texts: textsWithPlanted('outputs/text-for-number.js', 'const b = host.pdfBlobGeprueft(doc);') });
  assert.equal(gepflanzt.length, 1, gepflanzt.join('\n'));
  assert.ok(gepflanzt[0].startsWith('outputs/text-for-number.js:'));
});
