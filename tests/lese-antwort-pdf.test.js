'use strict';
/* Lese-App · eine geöffnete Antwort als PDF sichern (28.11.2026). Abnahme:
   (1) Das PDF trägt den Datensatz zeichengleich zu „Als Datensatz sichern“ als einzigen Anhang (Beziehung Data, application/json);
       gelesen mit dem PDF-Anhang-Leser der Lese-App selbst.
   (2) Das PDF geht als Bytes durch den einen Download-Pfad: lesePdfBauen rufen allein antwortWeitergeben (art 'pdf') und, seit
       U2-ADR-535 (18.12.2026), geoeffneteDateiAusgeben (weg 'pdf'); beide geben die Bytes an _dateiHerunterladen.
   (3) Der Anhang-Schreiber ist der des Kerns (_pdfAnhangEinbetten samt Helfern zeichengleich).
   (4) Das PDF sagt, was das Blatt vor den Angaben sagt: wer antwortet und auf wessen Anfrage, wessen Angaben, Herkunft und Stand
       der Inhalte, die Signatur und woher die Angaben stammen, als dieselben Sätze wie renderAntwort (ohne Markup).
   Jede Prüfung hat einen Rot-Beweis. Die Ausnahme der Klasse-A-Proben für den Block jsPDF: tests/lese-app.test.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');

const HTML = fs.readFileSync(LESEN_PATH, 'utf8');
const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');

/* Die Lese-App mit jsPDF (der Lader führt nur die beiden Hauptblöcke aus); Downloads werden festgehalten statt ausgeführt. */
function lesenMitPdf() {
  const g = ladeLesen();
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
  const bytes = f('lesePdfBauen')(Object.assign(f('antwortPdfModell')(BEISPIEL), {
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
  const bytes = f('lesePdfBauen')({ titel: 'x', abschnitte: [],
    anhaenge: [{ inhalt: JSON.stringify(BEISPIEL), dateiname: 'a.json', beziehung: 'Data', mime: 'application/json' }] });
  const anh = await f('pdfAnhaengeLesen')(bytes);
  assert.notEqual(new TextDecoder().decode(anh[0].bytes), f('antwortDatensatzText')(BEISPIEL));
});

test('[Lese·PDF] das PDF geht als Bytes durch den einen Download-Pfad', () => {
  const aufrufe = (HTML.match(/(?<!function )lesePdfBauen\(/g) || []).length;
  assert.equal(aufrufe, 2, 'genau zwei Aufrufe von lesePdfBauen: antwortWeitergeben und geoeffneteDateiAusgeben (U2-ADR-535)');
  for (const fn of ['antwortWeitergeben', 'geoeffneteDateiAusgeben']) {
    const a = HTML.indexOf('function ' + fn + '(');
    const r = HTML.slice(a, HTML.indexOf('\n}', a));
    assert.match(r, /await lesePdfBauen\([^\n]*PDF_FRAGE_LESEN\.pdfAusgabeBlob\(doc, vorgabe\)\);\n\s*if \(!blob\) return;/, fn + ': das PDF geht durch die Frage');
    assert.match(r, /_dateiHerunterladen\(/, fn + ': und durch den einen Download-Pfad');
  }
  const weg = HTML.slice(HTML.indexOf('function antwortWeitergeben('));
  const rumpf = weg.slice(0, weg.indexOf('\n}'));
  assert.match(rumpf, /art === 'pdf'[\s\S]*blob = await lesePdfBauen\(pdf, \(doc\) => PDF_FRAGE_LESEN\.pdfAusgabeBlob\(doc, vorgabe\)\);\n\s*if \(!blob\) return;/);
  assert.match(rumpf, /dateiname: stamm \+ '\.json', beziehung: 'Data'/);
  assert.match(rumpf, /inhalt: antwortDatensatzText\(antwortDatensatz\)/);
  // Der Knopf ruft den Weg, nie lesePdfBauen selbst.
  assert.match(HTML, /antwortWeitergeben\('pdf'\)\.catch\(/);
});
test('[Lese·PDF·Rot-Beweis] ein zweiter Aufruf außerhalb des Download-Pfads fiele auf', () => {
  const kopie = HTML.replace("antwortWeitergeben('pdf').catch(", "Promise.resolve(lesePdfBauen(antwortPdfModell(antwortDatensatz))).catch(");
  assert.notEqual(kopie, HTML);
  assert.equal((kopie.match(/(?<!function )lesePdfBauen\(/g) || []).length, 3);
});

const SCHREIBER = ['_pdfUtf8AlsBinaerstring', '_pdfStringEscape', '_pdfModDatum', '_pdfAnhangEinbetten'];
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

/* Erscheinungsbild für die PDF-Schrift (30.11.2026): drei erzeugte Regionen
   (tools/build-pdf-schrift-lesen.js) — das Ab-Werk-Erscheinungsbild des Rezepts mit Regelblock und Formprüfung, der PDF/A-Baustein und
   der Registrier-Block. Die Datei im Repo ist die ausgelieferte; sie trägt die Schrift. Mit Schrift schreibt das PDF in der
   eingebetteten Schrift und trägt PDF/A (Kennung, Ausgabe-Intent); ohne Modul schreibt es ohne Kennung. */
const PDF_SCHRIFT = require('../tools/build-pdf-schrift-lesen.js');
test('[Lese·PDF/A·Schrift] die drei Regionen stehen so, wie der Erzeuger sie aus Kern und Rezept schreibt', () => {
  assert.equal(PDF_SCHRIFT.erzeugen(KERN, HTML), HTML);
  assert.equal(PDF_SCHRIFT.REGIONEN.length, 4);
});
test('[Lese·PDF/A·Schrift·Rot-Beweis] eine von Hand geänderte Region fiele auf', () => {
  const kopie = HTML.replace('const _EB_SCHRIFT_FELDER = ', 'const _EB_SCHRIFT_FELDER  = ');
  assert.notEqual(kopie, HTML);
  assert.notEqual(PDF_SCHRIFT.erzeugen(KERN, kopie), kopie);
});
const stueck = (q, a, e) => { const i = q.indexOf(a); const j = i < 0 ? -1 : q.indexOf(e, i); return i < 0 || j < 0 ? null : q.slice(i, j + e.length); };
function lesePdfMitModul(modul, htmlVorgabe) {
  const html = htmlVorgabe || (modul ? HTML : HTML.replace(/^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = .*;$/m, 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = null;'));
  assert.ok(modul || html !== HTML, 'Vorbedingung: das Modul steht in der Datei');
  const g = ladeLesen({ html });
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
  return Buffer.from(f('lesePdfBauen')(Object.assign(f('antwortPdfModell')(BEISPIEL), { anhaenge: [] }))).toString('latin1');
}
test('[Lese·PDF/A·Schrift] die Lese-App aus dem Repo: eingebettete Schrift, PDF/A-Kennung und Ausgabe-Intent', () => {
  const pdf = lesePdfMitModul(true);
  assert.match(pdf, /\/FontFile2 \d+ 0 R/, 'eingebettete TrueType-Schrift');
  // jsPDF schreibt die vierzehn Standardschriften immer als Ressource mit; geprüft wird darum, dass der Text in Inter steht.
  assert.match(pdf, /\/BaseFont \/Inter\b/, 'der Text steht in der eingebetteten Schrift');
  assert.match(pdf, /<pdfaid:part>2<\/pdfaid:part>/);
  assert.match(pdf, /\/OutputIntents \[ << \/Type \/OutputIntent/);
});
/* Die Lese-App trägt vom Erscheinungsbild nur Typ, Kennung und Schriften und von den Regeln nur die Werte der Schriften (30.11.2026).
   Das PDF ist dasselbe wie mit dem ganzen Modul und dem ganzen Regelblock des Kerns; verglichen wird Byte für Byte ohne Datum und ID. */
const ohneZeit = (pdf) => pdf.replace(/\/(?:CreationDate|ModDate) \(D:[^)]*\)/g, '').replace(/<xmp:CreateDate>[^<]*<\/xmp:CreateDate>/g, '')
  .replace(/\/ID \[ ?<[0-9A-Fa-f]+> ?<[0-9A-Fa-f]+> ?\]/g, '').replace(/\/Length \d+/g, '').replace(/startxref\s+\d+/, '').replace(/\d{10} 00000 n/g, '');
function leseMitGanzemModul() {
  const voll = HTML.replace(/^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = .*;$/m, () => 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = ' + JSON.stringify(PDF_SCHRIFT.abWerkModul()) + ';')
    .replace(/const ERSCHEINUNGSBILD_REGELN = Object\.freeze\([\s\S]*?\/\* Ende ERSCHEINUNGSBILD_REGELN \*\//, () => stueck(KERN, 'const ERSCHEINUNGSBILD_REGELN = Object.freeze(', '/* Ende ERSCHEINUNGSBILD_REGELN */'));
  assert.notEqual(voll, HTML, 'Vorbedingung: die Variante trägt das ganze Modul');
  return voll;
}
test('[Lese·PDF·Schriften-Kopie] das PDF mit der schmalen Kopie gleicht dem mit ganzem Modul und ganzen Regeln', () => {
  const schmal = lesePdfMitModul(true), ganz = lesePdfMitModul(true, leseMitGanzemModul());
  assert.match(schmal, /\/BaseFont \/Inter\b/);
  assert.equal(ohneZeit(schmal), ohneZeit(ganz));
});
test('[Lese·PDF·Schriften-Kopie·Rot-Beweis] ohne die Schriften im Modul wäre das PDF ein anderes', () => {
  const ohne = HTML.replace(/^const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = .*;$/m, 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = {"modulTyp":"erscheinungsbild","id":"x","schriften":[]};');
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
  const texte = f('PDF_FRAGE_TEXTE_LESEN');
  for (const k of ['pdfZweckTitel', 'pdfZweckText', 'pdfZweckNutzenTitel', 'pdfZweckNutzenText', 'pdfZweckAufbewahren', 'pdfZweckHochladen', 'btnAbbrechen']) {
    assert.equal(texte.de[k], de['strings:' + k + '.text'], k + ' de');
  }
  // Englisch und jede weitere Sprache kommen aus dem Textsatz der Datei, nicht aus der Region (wie die übrigen Texte der Lese-App).
  assert.deepEqual(Object.keys(texte), ['de'], 'die Region backt nur den deutschen Rückfall');
});
test('[Lese·PDF·Frage·Rot-Beweis] ein geänderter Block im Kern oder ein geänderter Text zöge Drift nach sich', () => {
  const kern2 = KERN.replace('function pdfAusgabeVorgang(vorgabe) { return { vorgabe, antwort: null }; }', 'function pdfAusgabeVorgang(vorgabe) { return { vorgabe, antwort: 1 }; }');
  assert.notEqual(kern2, KERN);
  assert.notEqual(FRAGE_ERZ.erzeugen(kern2, HTML), HTML);
  const de = JSON.parse(fs.readFileSync(FRAGE_ERZ.FRAGE_SPRACHEN.de, 'utf8'));
  de.texte['strings:pdfZweckTitel.text'] += ' x';
  assert.notEqual(FRAGE_ERZ.erzeugen(KERN, HTML, undefined, { de }), HTML);
  // Rot-Beweis zur deutschen Region: bekäme der Erzeuger Englisch wieder mit, stünde es in der Region und die Probe oben fiele.
  const mitEn = FRAGE_ERZ.erzeugen(KERN, HTML, undefined, { de: FRAGE_ERZ.FRAGE_SPRACHEN.de, en: require('node:path').join(__dirname, '..', 'tools', 'textsatz-en-modul.json') });
  assert.match(regionText(mitEn, 'PDF-EINBETTEN-FRAGE-LESEN'), /"en":\{"btnAbbrechen"/);
  assert.doesNotMatch(regionText(HTML, 'PDF-EINBETTEN-FRAGE-LESEN'), /"en":\{/);
  delete de.texte['strings:btnAbbrechen.text'];
  assert.throws(() => FRAGE_ERZ.erzeugen(KERN, HTML, undefined, { de }), /btnAbbrechen/);
});

async function antwortPdfMitWahl(wahl, ohneFrage) {
  const { f, sb, g } = lesenMitPdf();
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
test('[Lese·PDF·Frage·Rot-Beweis] ein Download-Pfad an der Frage vorbei behielte den Anhang ohne Frage', async () => {
  const vorbei = await antwortPdfMitWahl('zweit', true);
  assert.equal(vorbei.frage.gezeigt, false);
  assert.equal(vorbei.anh.length, 1, 'ohne Frage bliebe der Datensatz im PDF, obwohl „Nein“ gewählt würde');
  const kopie = HTML.replace("blob = await lesePdfBauen(pdf, (doc) => PDF_FRAGE_LESEN.pdfAusgabeBlob(doc, vorgabe));", "blob = new Blob([lesePdfBauen(pdf)], { type: 'application/pdf' });");
  assert.notEqual(kopie, HTML);
  const weg = kopie.slice(kopie.indexOf('function antwortWeitergeben('));
  assert.doesNotMatch(weg.slice(0, weg.indexOf('\n}')), /PDF_FRAGE_LESEN\.pdfAusgabeBlob/);
});
