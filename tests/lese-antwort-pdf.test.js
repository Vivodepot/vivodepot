'use strict';
/* Lese-App · eine geöffnete Antwort als PDF sichern (28.11.2026). Abnahme:
   (1) Das PDF trägt den Datensatz zeichengleich zu „Als Datensatz sichern“ als einzigen Anhang (Beziehung Data, application/json);
       gelesen mit dem PDF-Anhang-Leser der Lese-App selbst.
   (2) Das PDF geht als Bytes durch den einen Download-Pfad: readerSheetPdf rufen allein antwortWeitergeben (art 'pdf') und, seit
       U2-ADR-535 (18.12.2026), geoeffneteDateiAusgeben (weg 'pdf'); beide geben die Bytes an _dateiHerunterladen.
   (3) Der Anhang-Schreiber ist der des Kerns (_pdfAnhangEinbetten samt Helfern zeichengleich).
   (4) Das PDF sagt, was das Blatt vor den Angaben sagt: wer antwortet und auf wessen Anfrage, wessen Angaben, Herkunft und Stand
       der Inhalte, die Signatur und woher die Angaben stammen, als dieselben Sätze wie renderAntwort (ohne Markup).
   Jede Prüfung hat einen Rot-Beweis. Die Ausnahme der Klasse-A-Proben für den Block jsPDF: tests/lese-app.test.js. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');

const HTML = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(LESEN_PATH));
const QUELLE = fs.readFileSync(LESEN_PATH, 'utf8');   // was im Repo steht: der Erzeuger schreibt die Regeln der Gestaltung leer hinein
const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));

/* Die Lese-App mit jsPDF (der Lader führt nur die beiden Hauptblöcke aus); Downloads werden festgehalten statt ausgeführt. */
function lesenMitPdf(opts) {
  const g = ladeLesen(opts);
  const m = HTML.indexOf('@vd-lib name="jspdf"');
  assert.ok(m > 0, 'Vorbedingung: die Lese-App trägt jsPDF');
  const auf = HTML.indexOf('>', HTML.indexOf('<script', m)) + 1;
  // Wie tests/load-generator.js (studioJsPdf): jsPDF in einem eigenen Kontext mit den Browser-Globalen, die es braucht.
  const fenster = { atob: (b) => Buffer.from(b, 'base64').toString('binary'), btoa: (t) => Buffer.from(t, 'binary').toString('base64'),
    TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, console, navigator: { userAgent: 'node' }, document: undefined };
  fenster.window = fenster; fenster.self = fenster; fenster.globalThis = fenster;
  vm.runInNewContext(HTML.slice(auf, HTML.indexOf('</script>', auf)), fenster);
  const sb = g.sandbox;
  vm.runInContext('globalThis.window = globalThis.window || {};', sb);
  sb.window.jspdf = fenster.jspdf;
  const f = (name) => vm.runInContext(name, sb);
  return { g, f, sb };
}
const BEISPIEL = { anfrage: { vorgang: 'A-7', von: 'Muster-Stelle', zweck: 'Anmeldung' }, absender: { name: 'Lena Muster' },
  felder: [{ kennung: 'identity.givenName', label: 'Vorname', wert: 'Lena' }, { kennung: 'contact.email', label: 'E-Mail', wert: 'lena@example.org' }] };

test('[Lese·PDF] der Datensatz liegt zeichengleich als einziger Anhang (Data) im PDF', async () => {
  const { f } = lesenMitPdf();
  const text = f('antwortDatensatzText')(BEISPIEL);
  const bytes = f('readerSheetPdf')(Object.assign(f('antwortPdfModell')(BEISPIEL), {
    anhaenge: [{ inhalt: text, dateiname: 'a.json', beziehung: 'Data', beschreibung: 'd', mime: 'application/json' }] }));
  assert.ok(bytes.length > 500);
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString('latin1'), '%PDF-');
  const anh = await f('pdfAnhaengeLesen')(bytes);
  assert.equal(anh.grund, null);
  assert.equal(anh.length, 1);
  assert.equal(anh[0].beziehung, 'Data');
  assert.equal(new TextDecoder().decode(anh[0].bytes), text);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(anh[0].bytes)), BEISPIEL);
});
test('[Lese·PDF·Rot-Beweis] ein anderer Anhang-Inhalt fiele auf', async () => {
  const { f } = lesenMitPdf();
  const bytes = f('readerSheetPdf')({ titel: 'x', abschnitte: [],
    anhaenge: [{ inhalt: JSON.stringify(BEISPIEL), dateiname: 'a.json', beziehung: 'Data', mime: 'application/json' }] });
  const anh = await f('pdfAnhaengeLesen')(bytes);
  assert.notEqual(new TextDecoder().decode(anh[0].bytes), f('antwortDatensatzText')(BEISPIEL));
});

test('[Lese·PDF] das PDF geht als Bytes durch den einen Download-Pfad', () => {
  const aufrufe = (HTML.match(/(?<!function )readerSheetPdf\(/g) || []).length;
  assert.equal(aufrufe, 2, 'genau zwei Aufrufe von readerSheetPdf: antwortWeitergeben und der PDF-Weg in _leseAusgaben (U2-ADR-535), den geoeffneteDateiAusgeben ruft');
  for (const fn of ['antwortWeitergeben', '_leseAusgaben']) {
    const a = HTML.indexOf('function ' + fn + '(');
    const r = HTML.slice(a, HTML.indexOf('\n}', a));
    assert.match(r, /await readerSheetPdf\([^\n]*PDF_FRAGE_LESEN\.pdfAusgabeBlob\(doc, vorgabe\)\);\n\s*if \(!blob\) return;/, fn + ': das PDF geht durch die Frage');
    assert.match(r, /_dateiHerunterladen\(/, fn + ': und durch den einen Download-Pfad');
  }
  const weg = HTML.slice(HTML.indexOf('function antwortWeitergeben('));
  const rumpf = weg.slice(0, weg.indexOf('\n}'));
  assert.match(rumpf, /art === 'pdf'[\s\S]*blob = await readerSheetPdf\(pdf, \(doc\) => PDF_FRAGE_LESEN\.pdfAusgabeBlob\(doc, vorgabe\)\);\n\s*if \(!blob\) return;/);
  assert.match(rumpf, /dateiname: stamm \+ '\.json', beziehung: pdfAnhangBeziehung\(\)/);
  assert.match(rumpf, /inhalt: antwortDatensatzText\(antwortDatensatz\)/);
  // Der Knopf ruft den Weg, nie readerSheetPdf selbst.
  assert.match(HTML, /antwortWeitergeben\('pdf'\)\.catch\(/);
});
test('[Lese·PDF·Rot-Beweis] ein zweiter Aufruf außerhalb des Download-Pfads fiele auf', () => {
  const kopie = HTML.replace("antwortWeitergeben('pdf').catch(", "Promise.resolve(readerSheetPdf(antwortPdfModell(antwortDatensatz))).catch(");
  assert.notEqual(kopie, HTML);
  assert.equal((kopie.match(/(?<!function )readerSheetPdf\(/g) || []).length, 3);
});

const SCHREIBER = ['_pdfUtf8AlsBinaerstring', '_pdfTextString', '_pdfModDatum', '_pdfAnhangEinbetten'];
const fnText = (q, name) => { const a = q.indexOf('function ' + name + '('); return a < 0 ? null : q.slice(a, q.indexOf('\n}\n', a) + 3); };
test('[Lese·PDF] der Anhang-Schreiber ist zeichengleich der des Kerns', () => {
  for (const n of SCHREIBER) {
    assert.ok(fnText(KERN, n), 'im Kern: ' + n);
    assert.equal(fnText(HTML, n), fnText(KERN, n), n);
  }
});
test('[Lese·PDF·Rot-Beweis] eine abweichende Kopie des Schreibers fiele auf', () => {
  const kopie = HTML.replace("doc.internal.out('/Type /EmbeddedFile');", "doc.internal.out('/Type /EmbeddedFile ');");
  assert.notEqual(kopie, HTML);
  assert.notEqual(fnText(kopie, '_pdfAnhangEinbetten'), fnText(KERN, '_pdfAnhangEinbetten'));
});

/* PDF/A-Baustein (30.11.2026, derselbe Baustein wie im Kern, kein zweiter Bau): der Abschnitt von „PDF/A für jede Ausgabe“
   bis zum Ende von _pdfArchivfassungInstallieren steht in der Lese-App zeichengleich zum Kern, ICC-Region eingeschlossen. */
const archivBaustein = (q) => {
  const a = q.indexOf('/* ── PDF/A für jede Ausgabe: OutputIntent und XMP');
  const f = q.indexOf('\nfunction _pdfArchivfassungInstallieren(doc) {');
  return a < 0 || f < 0 ? null : q.slice(a, q.indexOf('\n}\n', f) + 3);
};
test('[Lese·PDF/A] der PDF/A-Baustein ist zeichengleich der des Kerns', () => {
  assert.ok(archivBaustein(KERN), 'im Kern');
  assert.equal(archivBaustein(HTML), archivBaustein(KERN));
});
test('[Lese·PDF/A·Rot-Beweis] eine abweichende Kopie des Bausteins fiele auf', () => {
  const kopie = HTML.replace("'<pdfaid:conformance>B</pdfaid:conformance>'", "'<pdfaid:conformance>A</pdfaid:conformance>'");
  assert.notEqual(kopie, HTML);
  assert.notEqual(archivBaustein(kopie), archivBaustein(KERN));
});

/* Erscheinungsbild für die PDF-Schrift (30.11.2026): fünf erzeugte Regionen
   (tools/build-pdf-schrift-lesen.js) — das Ab-Werk-Erscheinungsbild des Rezepts mit Regelblock und Formprüfung, der PDF/A-Baustein,
   der Registrier-Block, die Frage nach dem Einbetten und die Zeichnung der fließenden Blätter. Die Datei im Repo ist die ausgelieferte; sie trägt die Schrift. Mit Schrift schreibt das PDF in der
   eingebetteten Schrift und trägt PDF/A (Kennung, Ausgabe-Intent); ohne Modul schreibt es ohne Kennung. */
const PDF_SCHRIFT = require('../tools/build-pdf-schrift-lesen.js');
const { ERSCHEINUNGSBILD_AB_WERK_PFAD } = require('../tools/lib/vier-produkte.js');
test('[Lese·PDF/A·Schrift] die drei Regionen stehen so, wie der Erzeuger sie aus Kern und Rezept schreibt', () => {
  assert.equal(PDF_SCHRIFT.erzeugen(KERN, QUELLE), QUELLE);
  assert.equal(PDF_SCHRIFT.REGIONEN.length, 5);
});
test('[Lese·PDF/A·Schrift·Rezept] in der Quelldatei keine Schrift; der Bau nimmt das Erscheinungsbild der Produkte und hält ohne es an', () => {
  assert.match(HTML, /^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = null;$/m);
  const L = require('../tools/lib/lese-fertigen.js');
  const bild = L.eigeneModule().filter((m) => m.roh.modulTyp === 'erscheinungsbild');
  assert.deepEqual(bild.map((m) => m.basisname), [path.basename(ERSCHEINUNGSBILD_AB_WERK_PFAD)], 'dasselbe Modul wie in den Produkten ab Werk');
  const eingesetzt = JSON.parse(/^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = (.*);$/m.exec(L.leseGefertigtLesen(null, { pflicht: true }))[1]);
  assert.deepEqual(Object.keys(eingesetzt), ['modulTyp', 'id', 'schriften', 'pdf'], 'nur Typ, Kennung, Schriften, Rückfallfamilie und die Maße des eigenen PDFs, kein Stil');
  assert.deepEqual(Object.keys(eingesetzt.pdf), ['schrift', 'masse', 'blatt', 'satzzeichen']);
  assert.deepEqual([Object.keys(eingesetzt.pdf.blatt), Object.keys(eingesetzt.pdf.satzzeichen)], [['leseblatt'], ['listenpunkt']], 'nur Blatt und Zeichen des eigenen Blatts');
  assert.deepEqual(Object.keys(eingesetzt.pdf.masse), ['leseblatt'], 'nur die Maße des eigenen Blatts');
  // Rot-Beweis: ein Rezept ohne Erscheinungsbild und eines ohne PDF-Schrift werden nicht gebaut.
  const P = require('../tools/lib/produkt-text-erzeugen.js');
  const roh = require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').kernMitBibliotheken(HTML));
  const module = L.eigeneModule().filter((m) => m.roh.modulTyp !== 'erscheinungsbild');
  assert.throws(() => P.leseTextErzeugen(roh, { unsignierteModule: module }), /kein Erscheinungsbild-Modul/);
  const ohnePdf = { ...bild[0].roh, schriften: bild[0].roh.schriften.filter((s) => s.pdf !== true) };
  assert.throws(() => P.leseTextErzeugen(roh, { unsignierteModule: module.concat({ roh: ohnePdf, basisname: 'x.json' }) }), /keine PDF-Schrift/);
});
test('[Lese·PDF/A·Schrift·Rot-Beweis] eine von Hand geänderte Region fiele auf', () => {
  const kopie = HTML.replace('const _EB_SCHRIFT_FELDER = ', 'const _EB_SCHRIFT_FELDER  = ');
  assert.notEqual(kopie, HTML);
  assert.notEqual(PDF_SCHRIFT.erzeugen(KERN, kopie), kopie);
});
// Die Schriften setzt der Bau aus dem Rezept ein; geprüft wird die gebaute Datei. In der Quelldatei ist der Platz leer.
const { leseGefertigtLesen } = require('../tools/lib/lese-fertigen.js');
const GEBAUT = leseGefertigtLesen(null, { pflicht: true });
const PLATZ_EB = /^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = .*;$/m;
const stueck = (q, a, e) => { const i = q.indexOf(a); const j = i < 0 ? -1 : q.indexOf(e, i); return i < 0 || j < 0 ? null : q.slice(i, j + e.length); };
function lesePdfMitModul(modul, htmlVorgabe) {
  const html = htmlVorgabe || (modul ? GEBAUT : GEBAUT.replace(PLATZ_EB, 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = null;'));
  assert.ok(modul || html !== GEBAUT, 'Vorbedingung: das Modul steht in der Datei');
  const g = ladeLesen({ html, ohneAbWerkErscheinung: true });
  const m = html.indexOf('@vd-lib name="jspdf"');
  const auf = html.indexOf('>', html.indexOf('<script', m)) + 1;
  const fenster = { atob: (b) => Buffer.from(b, 'base64').toString('binary'), btoa: (t) => Buffer.from(t, 'binary').toString('base64'),
    TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, console, navigator: { userAgent: 'node' }, document: undefined };
  fenster.window = fenster; fenster.self = fenster; fenster.globalThis = fenster;
  vm.runInNewContext(html.slice(auf, html.indexOf('</script>', auf)), fenster);
  const sb = g.sandbox;
  vm.runInContext('globalThis.window = globalThis.window || {};', sb);
  sb.window.jspdf = fenster.jspdf;
  const reg = stueck(html, '<script id="pdf-schriften-registrieren">', '</script>');
  vm.runInContext(reg.slice(reg.indexOf('>') + 1, -'</script>'.length), sb);
  const f = (name) => vm.runInContext(name, sb);
  return Buffer.from(f('readerSheetPdf')(Object.assign(f('antwortPdfModell')(BEISPIEL), { anhaenge: [] }))).toString('latin1');
}
test('[Lese·PDF/A·Schrift] die gebaute Lese-App: eingebettete Schrift, PDF/A-Kennung und Ausgabe-Intent', () => {
  const pdf = lesePdfMitModul(true);
  assert.match(pdf, /\/FontFile2 \d+ 0 R/, 'eingebettete TrueType-Schrift');
  // jsPDF schreibt die vierzehn Standardschriften immer als Ressource mit; geprüft wird darum, dass der Text in Inter steht.
  assert.match(pdf, /\/BaseFont \/Inter\b/, 'der Text steht in der eingebetteten Schrift');
  assert.match(pdf, /<pdfaid:part>2<\/pdfaid:part>/);
  assert.match(pdf, /\/OutputIntents \[ << \/Type \/OutputIntent/);
});
/* U2-ADR-476, 3: every PDF names the application that made it. The export for hospitals (U2-ADR-468) takes a file with this mark never for a signed original. */
const markOf = (pdf) => [/\/Creator \(([^)]*)\)/, /<xmp:CreatorTool>([^<]*)</].map((form) => (form.exec(pdf) || [])[1]);
const asFile = (pdf) => ({ id: 'x', inhalt: 'data:application/pdf;base64,' + Buffer.from(pdf, 'latin1').toString('base64') });
test('[Lese·PDF·Merkmal] a PDF of the reader carries vivodepot-kern/<version>, and the main file never takes it for a signed original', () => {
  const version = /^const SCHALEN_STAND = '(v\d+)'/m.exec(KERN)[1], { V } = require('./load-kern.js').ladeKern();
  const pdf = lesePdfMitModul(true);
  assert.deepEqual(markOf(pdf), ['vivodepot-kern/' + version, 'vivodepot-kern/' + version]);
  assert.equal(V._madeByVivodepot(asFile(pdf)), true);
  // Red proof: the reader as it was before 25.12.2026, without the name of its version. A PDF made by such a reader is not recognised.
  const line = /^const SCHALEN_STAND = "v\d+";\n/m;
  assert.match(GEBAUT, line);
  const former = lesePdfMitModul(true, GEBAUT.replace(line, ''));
  assert.notEqual(markOf(former)[0], 'vivodepot-kern/' + version);
  assert.equal(V._madeByVivodepot(asFile(former)), false);
});
/* Die Lese-App trägt vom Erscheinungsbild nur Typ, Kennung und Schriften und von den Regeln nur die Werte der Schriften (30.11.2026).
   Das PDF ist dasselbe wie mit dem ganzen Modul und dem ganzen Regelblock des Kerns; verglichen wird Byte für Byte ohne Datum und ID. */
const ohneZeit = (pdf) => pdf.replace(/\/(?:CreationDate|ModDate) \(D:[^)]*\)/g, '').replace(/<xmp:CreateDate>[^<]*<\/xmp:CreateDate>/g, '')
  .replace(/\/ID \[ ?<[0-9A-Fa-f]+> ?<[0-9A-Fa-f]+> ?\]/g, '').replace(/\/Length \d+/g, '').replace(/startxref\s+\d+/, '').replace(/\d{10} 00000 n/g, '');
function leseMitGanzemModul() {
  const voll = GEBAUT.replace(PLATZ_EB, () => 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = ' + fs.readFileSync(ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8').trim().replace(/<\//g, '<\\/').replace(/\n\s*/g, ' ') + ';')
    .replace(/const ERSCHEINUNGSBILD_REGELN = Object\.freeze\([\s\S]*?\/\* Ende ERSCHEINUNGSBILD_REGELN \*\//, () => stueck(KERN, 'const ERSCHEINUNGSBILD_REGELN = Object.freeze(', '/* Ende ERSCHEINUNGSBILD_REGELN */'));
  assert.notEqual(voll, GEBAUT, 'Vorbedingung: die Variante trägt das ganze Modul');
  return voll;
}
test('[Lese·PDF·Schriften-Kopie] das PDF mit der schmalen Kopie gleicht dem mit ganzem Modul und ganzen Regeln', () => {
  const schmal = lesePdfMitModul(true), ganz = lesePdfMitModul(true, leseMitGanzemModul());
  assert.match(schmal, /\/BaseFont \/Inter\b/);
  assert.equal(ohneZeit(schmal), ohneZeit(ganz));
});
test('[Lese·PDF·Schriften-Kopie·Rot-Beweis] ohne die Schriften im Modul wäre das PDF ein anderes', () => {
  const ohne = GEBAUT.replace(PLATZ_EB, 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = {"modulTyp":"erscheinungsbild","id":"x","schriften":[]};');
  assert.notEqual(ohneZeit(lesePdfMitModul(true, ohne)), ohneZeit(lesePdfMitModul(true)));
});
test('[Lese·PDF/A·Wirkung·Rot-Beweis] ohne Modul keine Kennung, die das PDF nicht hält', () => {
  const pdf = lesePdfMitModul(false);
  assert.match(pdf, /\/BaseFont \/Helvetica/);
  assert.doesNotMatch(pdf, /\/BaseFont \/Inter\b/);
  assert.doesNotMatch(pdf, /pdfaid:part/);
  assert.doesNotMatch(pdf, /\/OutputIntents/);
});

/* Die Sätze, die das Blatt vor den Angaben zeigt, aus dem gezeichneten HTML des Blatts gelesen (Element je id, ohne Markup). */
function blattSaetze(f, sb, ds, sig) {
  f('renderAntwort')(ds, { vorgang: 'A-7', verfahren: 'passwort' }, sig);
  const html = String(vm.runInContext('document.getElementById("app").innerHTML', sb));
  const t = (id) => {
    const m = new RegExp('<(p|div|h1)\\b[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)</\\1>').exec(html);
    return m ? m[2].replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : '';
  };
  return { absender: t('antwort-absender'), person: t('antwort-person'), herkunft: t('herkunft-marke'), zaehlung: t('antwort-herkunft-zaehlung'), signatur: t('antwort-signatur') };
}
const pdfText = (o) => [o.titel, o.kopf].concat(o.abschnitte.flatMap((a) => [a.titel || '', a.text || ''].concat((a.zeilen || []).flat()))).join('\n');
test('[Lese·PDF] das PDF trägt Absender, Herkunft, Stand, Signatur und Herkunft der Angaben wie das Blatt', () => {
  const { f, sb } = lesenMitPdf();
  const sig = { zustand: 'ohne' };
  const b = blattSaetze(f, sb, BEISPIEL, sig);
  for (const k of ['absender', 'herkunft', 'zaehlung', 'signatur']) assert.ok(b[k].length > 10, 'Vorbedingung, Blatt zeigt ' + k + ': ' + b[k]);
  const o = f('antwortPdfModell')(BEISPIEL);
  const text = pdfText(o).replace(/\s+/g, ' ');
  assert.ok(o.kopf.startsWith(f('antwortAbsenderSatz')(f('antwortAnzeigeModell')(BEISPIEL, f('antwortUmschlag')))), 'Kopf beginnt mit dem Absender-Satz');
  // Der Herkunfts-Vermerk der Überschrift steht abgesetzt hinter dem Satz, nie an den Namen der Stelle angehängt (Fremde-Durchgang 28.11.2026).
  const satz = f('antwortAbsenderSatz')(f('antwortAnzeigeModell')(BEISPIEL, f('antwortUmschlag')));
  const qs = vm.runInContext('document.querySelector', sb);
  vm.runInContext('document.querySelector = (q) => q === "#antwort-absender .antwort-herkunft" ? { textContent: " von der Person  angegeben " } : null;', sb);
  assert.equal(f('antwortPdfModell')(BEISPIEL).kopf, satz + ' · von der Person angegeben');
  sb.document.querySelector = qs;
  for (const k of ['herkunft', 'zaehlung', 'signatur']) assert.ok(text.includes(b[k]), k + ' fehlt im PDF: ' + b[k]);
  // Die Reihenfolge des Blatts: Herkunft vor den Angaben.
  assert.ok(text.indexOf(b.herkunft) < text.indexOf('lena@example.org'));
});
test('[Lese·PDF·Rot-Beweis] ohne die Herkunft im Modell fiele es auf', () => {
  const kopie = HTML.replace("+ antwortSignaturHTML(antwortSignatur) + herkunftBlockHTML(m.modulHerkunft) + standBlockHTML(m.moduleStand));",
    "+ antwortSignaturHTML(antwortSignatur) + standBlockHTML(m.moduleStand));");
  assert.notEqual(kopie, HTML);
  const rumpf = kopie.slice(kopie.indexOf('function antwortPdfModell('), kopie.indexOf('function antwortWeitergeben('));
  assert.doesNotMatch(rumpf, /herkunftBlockHTML\(m\.modulHerkunft\)/);
  assert.match(HTML.slice(HTML.indexOf('function antwortPdfModell('), HTML.indexOf('function antwortWeitergeben(')), /herkunftBlockHTML\(m\.modulHerkunft\)/);
});

/* ── Die Frage nach dem Einbetten (U2-ADR-476, seit 30.11.2026 auch das Antwort-PDF der Lese-App) ──────────────────────────────
   (1) Frage, Aufklapper und Entscheidung sind der Block des Kerns, zeichengleich als erzeugte Region (Drift: build-pdf-schrift-lesen).
   (2) Am echten PDF: „Nein“ nimmt den Datensatz heraus (PDF/A-2), „Ja“ behält ihn (PDF/A-3), Abbrechen gibt keine Datei.
   (3) Der Download-Pfad stellt die Frage, mit Titel, Aufklapper und den drei Knöpfen; die Wahl an der Stelle entscheidet.
   Rot-Beweis: ein Download-Pfad an der Frage vorbei behielte den Anhang ohne Frage. */
const FRAGE_ERZ = require('../tools/build-pdf-schrift-lesen.js');
const regionText = (q, name) => { const r = FRAGE_ERZ.REGIONEN.find((x) => x.name === name); return q.slice(q.indexOf(r.auf) + r.auf.length, q.indexOf(r.zu)); };

test('[Lese·PDF·Frage] die Frage ist der Block des Kerns, zeichengleich; die Texte stammen aus den Textsatz-Modulen', () => {
  const region = regionText(HTML, 'PDF-EINBETTEN-FRAGE-LESEN');
  const kernBlock = KERN.slice(KERN.indexOf('/* DIE FRAGE NACH DEM EINBETTEN'), KERN.indexOf('\n}\n', KERN.indexOf('\nfunction _pdfHochladenGroessePruefen(')) + 2);
  assert.ok(kernBlock.length > 1000 && region.includes(kernBlock), 'der Block steht zeichengleich in der Region');
  const de = require('../tools/textsatz-de-modul.json').texte;
  const { f } = lesenMitPdf();
  const texte = f('_abWerkTextsaetzeLesen')().saetze.de.texte;
  for (const k of ['pdfZweckTitel', 'pdfZweckText', 'pdfZweckNutzenTitel', 'pdfZweckNutzenText', 'pdfZweckAufbewahren', 'pdfZweckHochladen', 'btnAbbrechen']) {
    assert.equal(texte[k], de['strings:' + k + '.text'], k + ' de');
  }
  // Die Region trägt den Block, keinen Text: auch Deutsch kommt aus dem Ab-Werk-Textsatz der Lese-App (seit 23.12.2026).
  assert.ok(!region.includes(de['strings:pdfZweckTitel.text']), 'die Region backt keinen Text');
});
test('[Lese·PDF·Frage·Rot-Beweis] ein geänderter Block im Kern zöge Drift nach sich, ein fehlender Text bräche den Erzeuger ab', () => {
  const kern2 = KERN.replace('function pdfAusgabeVorgang(vorgabe) { return { vorgabe, antwort: null }; }', 'function pdfAusgabeVorgang(vorgabe) { return { vorgabe, antwort: 1 }; }');
  assert.notEqual(kern2, KERN);
  assert.notEqual(FRAGE_ERZ.erzeugen(kern2, QUELLE), QUELLE);
  // Ein geänderter Text ändert die Region nicht mehr (sie trägt keinen); fehlt eine Kennung des Blocks im Textsatz, bricht der Erzeuger ab.
  const de = JSON.parse(fs.readFileSync(FRAGE_ERZ.FRAGE_SPRACHEN.de, 'utf8'));
  de.texte['strings:pdfZweckTitel.text'] += ' x';
  assert.equal(FRAGE_ERZ.erzeugen(KERN, QUELLE, { de }), QUELLE);
  delete de.texte['strings:btnAbbrechen.text'];
  assert.throws(() => FRAGE_ERZ.erzeugen(KERN, QUELLE, { de }), /btnAbbrechen/);
});

async function antwortPdfMitWahl(wahl, ohneFrage, opts) {
  const { f, sb, g } = lesenMitPdf(opts);
  vm.runInContext('antwortDatensatz = ' + JSON.stringify(BEISPIEL) + '; antwortUmschlag = null;', sb);
  /* Die Stelle der Frage und der Download, festgehalten: getElementById liefert für die Frage eine Stelle, die ihre Knöpfe kennt. */
  const stelle = { innerHTML: '', hidden: true, onclick: null };
  const gespeichert = [];
  const altGet = g.document.getElementById;
  g.document.getElementById = (id) => (id === 'antwort-pdf-frage' ? (ohneFrage ? null : stelle) : altGet(id));
  const altCreate = g.document.createElement;
  g.document.createElement = (t) => { const e = altCreate(t); if (t === 'a') e.click = () => gespeichert.push(e.download); return e; };
  sb.Blob = Blob;   // der Lader setzt einen leeren Blob; hier braucht es die Bytes
  vm.runInContext('globalThis.__blobs = []; URL.createObjectURL = (b) => { __blobs.push(b); return "blob:x"; }; URL.revokeObjectURL = () => {};', sb);
  const lauf = f('antwortWeitergeben')('pdf');
  await new Promise((r) => setTimeout(r, 0));
  const frage = { gezeigt: !stelle.hidden, html: stelle.innerHTML };
  if (frage.gezeigt) stelle.onclick({ target: { closest: () => ({ getAttribute: () => wahl }) } });
  await lauf;
  const blobs = vm.runInContext('__blobs', sb);
  const bytes = blobs.length ? new Uint8Array(await blobs[0].arrayBuffer()) : null;
  return { frage, gespeichert, bytes, anh: bytes ? await f('pdfAnhaengeLesen')(bytes) : null, text: bytes ? Buffer.from(bytes).toString('latin1') : '' };
}

test('[Lese·PDF·Frage] der Download-Pfad fragt; „Nein“ nimmt den Datensatz heraus, „Ja“ behält ihn, Abbrechen gibt keine Datei', async () => {
  const nein = await antwortPdfMitWahl('zweit');
  assert.ok(nein.frage.gezeigt, 'die Frage erscheint');
  assert.match(nein.frage.html, /Inhalte zusätzlich maschinenlesbar speichern\?/);
  assert.match(nein.frage.html, /<details data-pdf-zweck-nutzen><summary class="vd-aufklapper">Wozu ist das gut\?<\/summary>/);
  assert.match(nein.frage.html, /data-pdf-frage-wahl="abbrechen">Abbrechen<[\s\S]*data-pdf-frage-wahl="zweit">Nein<[\s\S]*data-pdf-frage-wahl="primaer">Ja</);
  assert.equal(nein.gespeichert.length, 1);
  assert.match(nein.gespeichert[0], /^Vivodepot_Antwort_Klartext_[^/]+\.pdf$/, 'Marke und Wort des Namens, zusammen wie vor dem 24.12.2026');
  assert.equal(nein.anh.length, 0, '„Nein“: kein Anhang');
  assert.match(nein.text, /pdfaid:part>2</, '„Nein“: PDF/A-2');
  const ja = await antwortPdfMitWahl('primaer');
  assert.equal(ja.anh.length, 1, '„Ja“: der Datensatz liegt im PDF');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(ja.anh[0].bytes)), BEISPIEL);
  assert.match(ja.text, /pdfaid:part>3</, '„Ja“: PDF/A-3');
  const ab = await antwortPdfMitWahl('abbrechen');
  assert.equal(ab.gespeichert.length, 0, 'Abbrechen: keine Datei');
  assert.equal(ab.bytes, null);
});
/* Die Beziehung des Anhangs steht in den Format-Angaben (Tabelle format-angaben, Zeile pdf), die Rückfallschrift im Erscheinungsbild; die
   Lese-App nennt beide nicht selbst. Fehlt eine Angabe, entsteht das PDF trotzdem. */
const FORMAT_ANGABEN = require('../tools/format-module/zuordnung-format-angaben-modul.json');
const mitBeziehung = (b) => ({ abWerkFormat: [{ ...FORMAT_ANGABEN, zeilen: { ...FORMAT_ANGABEN.zeilen, pdf: { ...FORMAT_ANGABEN.zeilen.pdf, anhangBeziehung: b } } }] });
test('[Lese·PDF·Format-Angaben] die Beziehung des Anhangs kommt aus dem Modul; ohne gültige Angabe entsteht das PDF mit Anhang, ohne Beziehung', async () => {
  for (const n of ['formatAngaben', 'pdfAnhangBeziehung']) assert.equal(fnText(HTML, n), fnText(KERN, n), n + ' ist zeichengleich die des Kerns');
  assert.equal((await antwortPdfMitWahl('primaer')).anh[0].beziehung, FORMAT_ANGABEN.zeilen.pdf.anhangBeziehung);
  assert.equal((await antwortPdfMitWahl('primaer', false, mitBeziehung('Supplement'))).anh[0].beziehung, 'Supplement', 'ein anderes Modul, eine andere Beziehung');
  for (const o of [{ abWerkFormat: [] }, mitBeziehung(undefined), mitBeziehung('Data /JS 1'), mitBeziehung(7)]) {
    const r = await antwortPdfMitWahl('primaer', false, o);
    assert.equal(r.gespeichert.length, 1, 'das PDF entsteht');
    assert.equal(r.anh.length, 1);
    assert.equal(r.anh[0].beziehung, null);
    assert.doesNotMatch(r.text, /\/AFRelationship/);
    assert.deepEqual(JSON.parse(new TextDecoder().decode(r.anh[0].bytes)), BEISPIEL);
  }
});
test('[Lese·PDF·Rückfallschrift] die Schrift folgt dem Erscheinungsbild; nennt es keine oder eine fremde, gilt die erste PDF-Schrift', () => {
  const kopie = JSON.parse(/^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = (.*);$/m.exec(GEBAUT)[1]);
  assert.equal(kopie.pdf.schrift.rueckfall, JSON.parse(fs.readFileSync(ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8')).pdf.schrift.rueckfall, 'die Lese-App trägt die Angabe des Moduls');
  const schnitt = kopie.schriften.find((s) => s.pdf === true && s.stil === 'normal');
  const schriften = [{ ...schnitt, familie: 'Erste' }, { ...schnitt, familie: 'Zweite' }];
  const familie = (pdf) => {
    const html = GEBAUT.replace(PLATZ_EB, () => 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = ' + JSON.stringify({ modulTyp: 'erscheinungsbild', id: 'x', schriften, pdf }) + ';');
    return lesenMitPdf({ html, ohneAbWerkErscheinung: true }).f('lesePdfSchrift')().familie;
  };
  assert.equal(familie({ schrift: { rueckfall: 'Zweite' } }), 'Zweite');
  for (const pdf of [undefined, {}, { schrift: {} }, { schrift: { rueckfall: 'Fremde' } }]) assert.equal(familie(pdf), 'Erste');
});
/* Die Maße des PDFs (23.12.2026): `pdf.masse.leseblatt` des Erscheinungsbilds, dieselbe Quelle wie im Studio. */
test('[Lese·PDF·Maße] Rand, Satzspiegel und Abstände folgen dem Erscheinungsbild; ohne Angabe entsteht das PDF schlicht', () => {
  const kopie = JSON.parse(/^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = (.*);$/m.exec(GEBAUT)[1]);
  const quelle = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'pdf.json'), 'utf8')).masse.leseblatt;
  assert.deepEqual(kopie.pdf.masse.leseblatt, quelle);
  assert.deepEqual([quelle.rand, quelle.breite, quelle.unten], [20, 170, 277]);
  const masse = (pdf, mitDoc) => {
    const html = GEBAUT.replace(PLATZ_EB, () => 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = ' + JSON.stringify({ ...kopie, pdf }) + ';');
    const { f, sb } = lesenMitPdf({ html, ohneAbWerkErscheinung: true });
    if (mitDoc) mitDoc(f);
    return f('lesePdfMasse')(new sb.window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }));
  };
  const m = masse(kopie.pdf);
  assert.deepEqual([m.rand, m.breite, m.unten, m.zeile, m.grundlinie, m.luft('nachTitel')], [20, 170, 277, 0.42, 0.8, 3]);
  assert.deepEqual(['gradTitel', 'gradKopf', 'gradAbschnitt', 'gradText', 'gradBeschriftung', 'gradWert'].map(m.grad), [18, 10, 12.5, 10, 11, 10]);
  assert.deepEqual(['grauText', 'grauNeben', 'grauKopf'].map(m.grau), [20, 70, 90]);
  assert.equal(masse({ masse: { leseblatt: { ...quelle, rand: 25 } } }).rand, 25, 'ein anderes Modul, ein anderer Rand');
  for (const pdf of [undefined, {}, { masse: {} }, { masse: { leseblatt: { rand: 'breit' } } }]) {
    let bytes = null;
    const s = masse(pdf, (f) => { bytes = f('readerSheetPdf')({ titel: 'x', kopf: 'y', abschnitte: [{ titel: 'a', text: 'b', zeilen: [['c', 'd']] }] }); });
    assert.ok(bytes && bytes.length > 500, 'das PDF entsteht');
    assert.ok(s.rand > 0 && s.breite > 100 && s.rand + s.breite < 210 && s.unten > 200 && s.unten < 297 && s.zeile > 0.3, JSON.stringify(s));
  }
});
test('[Lese·PDF·Maße·Bau] fehlt dem Erscheinungsbild des Rezepts ein Maß des Blatts, wird die Lese-App nicht gebaut; die Meldung nennt es', () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js'), L = require('../tools/lib/lese-fertigen.js');
  const quelle = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'pdf.json'), 'utf8')).masse.leseblatt;
  assert.deepEqual(P._pdfMasseGefragt(HTML).sort(), Object.keys(quelle).map((n) => 'leseblatt.' + n).sort(), 'gefragt ist genau, was die Quelle trägt');
  const roh = require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').kernMitBibliotheken(HTML));
  const bauen = (aend) => () => P.leseTextErzeugen(roh, { unsignierteModule: L.eigeneModule().map((m) => {
    if (m.roh.modulTyp !== 'erscheinungsbild') return m;
    const kopie = JSON.parse(JSON.stringify(m.roh)); aend(kopie); return { ...m, roh: kopie };
  }) });
  assert.throws(bauen((m) => { delete m.pdf.masse.leseblatt.gradTitel; }), /nicht gebaut: pdf\.masse\.leseblatt\.gradTitel$/);
  assert.throws(bauen((m) => { delete m.pdf.masse.leseblatt; }), /pdf\.masse\.leseblatt\.rand/);
  assert.throws(bauen((m) => { delete m.pdf; }), /pdf\.masse\.leseblatt\.rand/);
  assert.throws(bauen((m) => { delete m.pdf.blatt; }), /nicht gebaut: pdf\.blatt\.leseblatt$/);
  assert.throws(bauen((m) => { m.pdf.satzzeichen.listenpunkt = '--'; }), /nicht gebaut: pdf\.satzzeichen\.listenpunkt$/);
});
test('[Lese·PDF·Frage·Rot-Beweis] ein Download-Pfad an der Frage vorbei behielte den Anhang ohne Frage', async () => {
  const vorbei = await antwortPdfMitWahl('zweit', true);
  assert.equal(vorbei.frage.gezeigt, false);
  assert.equal(vorbei.anh.length, 1, 'ohne Frage bliebe der Datensatz im PDF, obwohl „Nein“ gewählt würde');
  const kopie = HTML.replace("blob = await readerSheetPdf(pdf, (doc) => PDF_FRAGE_LESEN.pdfAusgabeBlob(doc, vorgabe));", "blob = new Blob([readerSheetPdf(pdf)], { type: 'application/pdf' });");
  assert.notEqual(kopie, HTML);
  const weg = kopie.slice(kopie.indexOf('function antwortWeitergeben('));
  assert.doesNotMatch(weg.slice(0, weg.indexOf('\n}')), /PDF_FRAGE_LESEN\.pdfAusgabeBlob/);
});

/* The sheet of the reading app (2026-12-23): the drawing is that of the core (region PDF-FLOW-SHEET-LESEN), what stands where comes from the
   content module `sheet-reader`. A mandatory part left out stops the build; a description that did not come through it loses nothing. */
const REPO = path.join(__dirname, '..');
const READER_RECIPE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'lib', 'lese-rezept-oeffentlich.json'), 'utf8')).module
  .map((n) => ({ basisname: path.basename(n), roh: JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(REPO, path.join(REPO, 'tools', n)), 'utf8')) }));
const readerModules = (change) => READER_RECIPE.map((m) => {
  if (m.roh.inhalt !== 'sheet-reader') return m;
  const roh = JSON.parse(JSON.stringify(m.roh)); change(roh.eintraege); return { ...m, roh };
});
test('[Reader sheet·Build] a mandatory part left out of the description stops the build', () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js');
  const roh = require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').kernMitBibliotheken(HTML));
  const app = require('../tools/lib/app-angaben.js').angabenModule().map((m, i) => ({ roh: m, basisname: 'app-angaben-' + i + '.json' }));
  const build = (change, source = roh) => () => P.leseTextErzeugen(source, { unsignierteModule: readerModules(change).concat(app) });
  assert.doesNotThrow(build(() => {}));
  assert.throws(build((s) => { delete s.blocks[0].extra; }), /fehlen Pflichtangaben, nicht gebaut: sheet-reader: header\.kopf$/);
  assert.throws(build((s) => { s.blocks.pop(); }), /sheet-reader: each\.abschnitte$/);
  assert.throws(build((s) => { s.blocks[1].blocks.pop(); }), /sheet-reader: abschnitte > entries\.zeilen$/);
  assert.throws(build((s) => { s.blocks[1].blocks.shift(); }), /sheet-reader: abschnitte > paragraph\.text$/);
  // Red proof: without the list in the source the same module goes through this check.
  const without = roh.replace('const SHEET_MANDATORY = ', 'const SHEET_NAMES = ');
  assert.notEqual(without, roh);
  assert.doesNotThrow(build((s) => { s.blocks.pop(); }, without));
});
function readerTexts(change, html) {
  const { f, sb } = lesenMitPdf({ html, abWerkInhalt: readerModules(change).map((m) => m.roh).filter((m) => m.modulTyp === 'inhalt' && !m.inhalt.startsWith('notfall-karte-')) });
  const texts = [], Pdf = sb.window.jspdf.jsPDF;
  sb.window.jspdf = { jsPDF: function (o) { const d = new Pdf(o), text = d.text; d.text = function (t, ...r) { texts.push([].concat(t).join(' ')); return text.call(this, t, ...r); }; return d; } };
  f('readerSheetPdf')({ titel: 'Blatttitel', kopf: 'Kopfzeile', abschnitte: [{ titel: 'Abschnitt', text: 'Satz eins\n\nSatz zwei', zeilen: [['Feld A', 'Angabe A'], ['Feld B', '']] }, { zeilen: [['Feld C', 'Angabe C']] }] });
  return texts;
}
const READER_WORDS = ['Blatttitel', 'Kopfzeile', 'Abschnitt', 'Satz eins', 'Satz zwei', 'Feld A', 'Angabe A', 'Feld B', 'Feld C', 'Angabe C'];
const READER_BARE = [(s) => { s.blocks = []; }, (s) => { s.blocks = [{ block: 'header', title: 'Geprüft vom Amt' }]; }, (s) => { s.blocks[1].blocks = []; }];
test('[Reader sheet·Loaded] every part stands on the sheet, once, whatever the description leaves out; no text of its own', () => {
  assert.deepEqual(readerTexts(() => {}).filter(Boolean), READER_WORDS);
  for (const change of READER_BARE) {
    const texts = readerTexts(change);
    assert.deepEqual(READER_WORDS.filter((w) => !texts.some((t) => t.includes(w))), []);
    assert.ok(!texts.some((t) => t.includes('Geprüft vom Amt')));
    assert.equal(texts[texts.findIndex((t) => t === 'Angabe A') - 1], 'Feld A', 'the value stands below its label');
  }
});
// 'Feld B' has no value: a notice such as „partial answer“ comes the same way. It must not become a statement about what is missing.
const claims = (texts) => texts.filter((t) => t.includes('Feld B') && t !== 'Feld B');
test('[Reader sheet·Loaded] a notice without a value stays a notice; red proof: the old rule called it missing', () => {
  for (const change of READER_BARE) assert.deepEqual(claims(readerTexts(change)), []);
  const old = HTML.replace('if (isRow && v.wert === STRINGS.leerZustand)', 'if (isRow && !_sheetHasValue(v))');
  assert.notEqual(old, HTML);
  assert.equal(claims(readerTexts(READER_BARE[2], old)).length, 1);
});
test('[Reader sheet·Loaded·red proof] without the additions the same descriptions lose parts', () => {
  const off = HTML.replace('const _SHEET_ADDITIONS = Object.freeze({ end: _sheetAdd, beforeSignatures: _sheetAdd });', 'const _SHEET_ADDITIONS = Object.freeze({ end() {} });');
  assert.notEqual(off, HTML);
  for (const change of READER_BARE) assert.ok(!readerTexts(change, off).includes('Angabe A'));
});
