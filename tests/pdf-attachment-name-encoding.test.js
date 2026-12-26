'use strict';
/* The name of an attachment in a PDF arrives unchanged, in every script (finding of 24.12.2026).
   The writer put the name into the file as a literal string; jsPDF keeps only the low byte of each character. A Greek name became
   unreadable, and a letter such as U+0129 became the closing bracket: what follows it left the string. Checked here:
     (a) core, reader app and studio: the reader gives back each name exactly as it was handed in; all three write it with the same function;
     (b) reader app: a name from outside (file name, name of an attachment, reference of an answer) adds nothing to the PDF;
     (c) reader app: the reference of an answer is bounded in the file name.
   The marks used in (b) are harmless entries of their own; they only show whether the name stays inside its string. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { ladeMitAusgabe, echtesJsPdf } = require('./ausgabe-fang.js');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
const { ladeGenerator } = require('./load-generator.js');
const { FX } = require('./helfer/studio-fixture-module.js');
const { changedCore } = require('./helfer/changed-core.js');

const NAMES = ['Ασθενής.json', 'V\u0129nh.json', 'Łódź.json', 'Grüße (1).json', 'მობილობა.json', 'خطة_الطوارئ.json', 'plain.json'];
const INHALT = '{"probe":true}';
// Every letter here ends in the byte of a PDF sign: ĩ ) · į / · Ġ space · ĥ % (the rest of the line is a comment).
const FREMD = 'a\u0129\u012fVdProbe\u0120true\u0125';
const EINTRAG = /\)\/VdProbe true/;   // the mark as an entry of its own, outside the string of the name
const roh = (bytes) => Buffer.from(bytes).toString('latin1');

function reader() {
  const html = mitBibliothekenLesen(LESEN_PATH), g = ladeLesen();
  const auf = html.indexOf('>', html.indexOf('<script', html.indexOf('@vd-lib name="jspdf"'))) + 1;
  const w = { atob: (b) => Buffer.from(b, 'base64').toString('binary'), btoa: (t) => Buffer.from(t, 'binary').toString('base64'),
    TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, console, navigator: { userAgent: 'node' }, document: undefined };
  w.window = w; w.self = w; w.globalThis = w;
  vm.runInNewContext(html.slice(auf, html.indexOf('</script>', auf)), w);
  g.sandbox.window.jspdf = w.jspdf;
  const get = g.document.getElementById;   // without its place in the page the question about embedding is not asked
  g.document.getElementById = (id) => (id === 'antwort-pdf-frage' ? null : get(id));
  const ruf = (name) => vm.runInContext(name, g.sandbox);
  return { ruf, pdf: (o) => new Uint8Array(ruf('readerSheetPdf')(o)) };
}

async function changedNames(V) {
  const Pdf = echtesJsPdf().jsPDF, falsch = [];
  for (const name of NAMES) {
    const doc = new Pdf();
    V._pdfAnhangEinbetten(doc, INHALT, name, 'quelle', null, 'application/json');
    const anh = await V.pdfAnhaengeLesen(new Uint8Array(doc.output('arraybuffer')));
    if (anh.length !== 1 || anh[0].dateiname !== name) falsch.push(name + ' -> ' + JSON.stringify(anh.map((a) => a.dateiname)));
  }
  return falsch;
}
test('[PDF·Attachment name·Core] each name comes back unchanged', async () => {
  assert.deepEqual(await changedNames(ladeMitAusgabe().V), []);
});

test('[PDF·Attachment name·Core·Rot-Beweis] written as a literal string, exactly the names outside Latin-1 change', async () => {
  const { V } = changedCore("return '<' + hex + '>';", "return '(' + s.replace(/[\\\\()]/g, '\\\\$&') + ')';", ladeMitAusgabe);
  const red = await changedNames(V);
  assert.deepEqual(red.map((r) => r.split(' -> ')[0]), NAMES.filter((n) => /[^\u0000-\u00ff]/.test(n)));
});

test('[PDF·Attachment name·Reader app] each name comes back unchanged', async () => {
  const { ruf, pdf } = reader(), falsch = [];
  for (const name of NAMES) {
    const anh = await ruf('pdfAnhaengeLesen')(pdf({ titel: 'x', abschnitte: [], anhaenge: [{ inhalt: INHALT, dateiname: name, beziehung: 'quelle', mime: 'application/json' }] }));
    if (anh.length !== 1 || anh[0].dateiname !== name) falsch.push(name + ' -> ' + JSON.stringify(Array.from(anh, (a) => a.dateiname)));
  }
  assert.deepEqual(falsch, []);
});

// The keys in the catalog of a PDF, without the texts in it; twice the same list means that a name brought no entry of its own.
function catalogKeys(bytes) {
  const t = roh(bytes), a = t.lastIndexOf('/Type /Catalog'), k = t.slice(a, t.indexOf('endobj', a)).replace(/<[0-9A-F]+>/g, '');
  assert.ok(a > 0, 'the PDF has a catalog');
  return k.match(/\/[A-Za-z0-9]+/g).join(' ');
}

test('[PDF·Attachment name·Reader app] a name from outside adds nothing to the PDF', () => {
  const { ruf, pdf } = reader(), d = new TextEncoder().encode(INHALT), modell = ruf('ausgabePdfModell');
  const wege = {
    'name of the opened file': modell({ bytes: d, name: FREMD + '.json', mime: 'application/json', anhang: null }),
    'name of an attachment in a PDF that was read': modell({ bytes: d, name: 'x.pdf', mime: 'application/pdf', anhang: { bytes: d, name: FREMD + '.json' } }),
  };
  const treffer = Object.entries(wege).filter(([, m]) => EINTRAG.test(roh(pdf(m)))).map(([w]) => w);
  assert.deepEqual(treffer, []);
  const schlicht = modell({ bytes: d, name: 'plain.json', mime: 'application/json', anhang: null });
  for (const [weg, m] of Object.entries(wege)) assert.equal(catalogKeys(pdf(m)), catalogKeys(pdf(schlicht)), weg);
});

test('[PDF·Attachment name·Studio] each name comes back unchanged, and a name adds nothing to the PDF', async () => {
  const { V } = ladeMitAusgabe(), g = ladeGenerator(FX), falsch = [];
  for (const name of NAMES.concat(FREMD + '.json')) {
    const pdf = new Uint8Array(await g.sandbox.studioPdfBauen({ titel: 'x', abschnitte: [], anhaenge: [{ inhalt: INHALT, dateiname: name, beziehung: 'Source', subtype: 'application/json' }] }));
    const anh = await V.pdfAnhaengeLesen(pdf);
    if (anh.length !== 1 || anh[0].dateiname !== name || EINTRAG.test(roh(pdf))) falsch.push(name + ' -> ' + JSON.stringify(anh.map((a) => a.dateiname)));
  }
  assert.deepEqual(falsch, []);
});

test('[PDF·Attachment name] core, reader app and studio write a text of the PDF with the same function', () => {
  const fnText = (datei) => { const q = fs.readFileSync(path.join(__dirname, '..', datei), 'utf8'), a = q.indexOf('function _pdfTextString('); return a < 0 ? datei + ': missing' : q.slice(a, q.indexOf('\n}\n', a) + 3); };
  const kern = fnText('vivodepot.html');
  assert.match(kern, /^function _pdfTextString\(/);
  for (const datei of ['vivodepot-lesen.html', 'vivodepot-studio.html']) assert.equal(fnText(datei), kern, datei);
});

/* An answer with the given reference, given on as a PDF: { bytes, name }. */
async function answerPdf(vorgang) {
  const { ruf } = reader(), g = ruf('globalThis'), fang = [];
  g.Blob = Blob; g.__fang = (b, n) => fang.push([b, n]);
  ruf('_dateiHerunterladen = (b, n) => { __fang(b, n); }; antwortDatensatz = { anfrage: { vorgang: ' + JSON.stringify(vorgang) + ' }, felder: [], fehlend: [] }; antwortUmschlag = null;');
  await ruf('antwortWeitergeben')('pdf', 'primaer');
  assert.equal(fang.length, 1, 'the PDF is written');
  return { bytes: new Uint8Array(await fang[0][0].arrayBuffer()), name: fang[0][1] };
}

test('[PDF·Attachment name·Reader app] the reference of an answer adds nothing to the PDF, neither as a name nor in the title', { timeout: 20000 }, async () => {
  const { bytes } = await answerPdf(FREMD);
  assert.doesNotMatch(roh(bytes), EINTRAG);
  assert.equal(catalogKeys(bytes), catalogKeys((await answerPdf('A-1')).bytes));
  // The title carries the reference too; jsPDF writes it as UTF-16 bytes and marks the bracket among them.
  const titel = /\/Title \(((?:\\[^]|[^\\()])*)\)\s*\//.exec(roh(bytes));
  assert.ok(titel, 'the title is one string, closed where jsPDF closes it');
  const w = titel[1].replace(/\\([^])/g, '$1');
  assert.ok(Buffer.from(w, 'latin1').subarray(2).swap16().toString('utf16le').endsWith(FREMD), 'the title carries the whole reference');
});

test('[PDF·Attachment name·Reader app] the reference of an answer is bounded in the file name', { timeout: 20000 }, async () => {
  const a = await answerPdf('Q'.repeat(300));
  assert.equal((a.name.match(/Q+/) || [''])[0].length, 80);
  const paar = '\u{1D7D8}', b = await answerPdf('Q'.repeat(79) + paar.repeat(5));   // a digit outside the BMP: two code units
  assert.ok(b.name.includes('Q' + paar + '.pdf'), 'a character pair is not cut');
});
