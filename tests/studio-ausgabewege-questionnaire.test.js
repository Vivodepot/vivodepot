'use strict';
/* Studio-Ausgabewege, Wagen A (12.11.2026): Entwurf, Assistent und Angehörigen-Blatt geben neben ihrer Datei im eigenen Format
   einen HL7 FHIR R4 Questionnaire (4.0.1, https://hl7.org/fhir/R4/questionnaire.html, CC0) und ein lesbares PDF aus. Das PDF
   trägt die Standarddatei als Anhang (Beziehung Data) und die Originaldatei (Beziehung Source).
   Gehalten:
     · studioPdfBauen({ titel, kopf, abschnitte, anhaenge }): ein PDF mit genau den genannten Anhängen und ihren Beziehungen;
     · draftSheet(state): derselbe Fragebogen wie templateSheet, aber status draft;
     · SHEET_STANDARD.assistants(modul): je Assistent ein Questionnaire, je Schritt ein Eintrag (linkId = feld.id, text = frage);
     · SHEET_STANDARD.situations(modul): je Situation ein Questionnaire, je Block eine Gruppe, je Eintrag ein readOnly-Eintrag,
       dessen definition auf Bereich und Feld zeigt;
     · in der Grundlinie stehen entwurfSichern, wizardErzeugen und blattErzeugen unter `geschlossen`, nicht mehr unter `luecken`.
   ROT-BEWEIS: am Stand des Studio-PDF-Wagens gibt es keine dieser Funktionen; alle Proben sind rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeGenerator } = require('./load-generator.js');
const { FX } = require('./helfer/studio-fixture-module.js');   // erfundene Studio-Module, über den Modulweg der Anwendung

const fn = (g, name) => {
  assert.equal(typeof g.sandbox[name], 'function', name + ' fehlt im Studio (Ausgabewege, Wagen A)');
  return g.sandbox[name];
};
// The functions of outputs/fhir-questionnaire.js, as the build puts them into the studio.
const SHEETS = (g) => vm.runInContext('_sheetStandard()', g.sandbox);
function anhaenge(bytes) {
  const s = Buffer.from(bytes).toString('latin1');
  const aus = [];
  for (const m of s.matchAll(/\/Type\s*\/EmbeddedFile\b[^]*?\/Length\s+(\d+)[^]*?stream\r?\n/g)) {
    const start = m.index + m[0].length;
    aus.push(Buffer.from(s.slice(start, start + Number(m[1])), 'latin1').toString('utf8'));
  }
  return { dateien: aus, beziehungen: [...s.matchAll(/\/AFRelationship\s*\/(\w+)/g)].map((m) => m[1]) };
}

test('[Studio·Ausgabewege·PDF] studioPdfBauen setzt Titel und Abschnitte und hängt genau die genannten Dateien an', async () => {
  const g = ladeGenerator(FX);
  const bytes = await fn(g, 'studioPdfBauen')({
    titel: 'Probe', kopf: ['TSV Probestadt'],
    abschnitte: [{ titel: 'Abschnitt', zeilen: [['Feld', 'Wert']] }],
    anhaenge: [
      { inhalt: '{"resourceType":"Questionnaire"}', dateiname: 'probe-questionnaire.json', beziehung: 'Data', subtype: 'application/fhir+json' },
      { inhalt: '{"a":1}', dateiname: 'probe.json', beziehung: 'Source', subtype: 'application/json' },
    ],
  });
  assert.equal(Buffer.from(bytes).subarray(0, 5).toString('latin1'), '%PDF-');
  const { dateien, beziehungen } = anhaenge(bytes);
  assert.deepEqual(dateien.sort(), ['{"a":1}', '{"resourceType":"Questionnaire"}']);
  assert.deepEqual(beziehungen.sort(), ['Data', 'Source']);
});

/* Die Maße des PDFs (23.12.2026) stehen im Erscheinungsbild-Modul des Studios (`pdf.masse`), gebaut aus tools/erscheinung/pdf.json. */
test('[Studio·Ausgabewege·PDF·Maße] Rand und Satzspiegel folgen dem Modul und sind dieselben wie in der Lese-App; ohne Modul entsteht das PDF schlicht', async () => {
  const lesen = (d) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', d), 'utf8'));
  const quelle = lesen('pdf.json').masse, modul = lesen('erscheinungsbild-studio-modul.json').pdf;
  assert.deepEqual(modul.masse, { leseblatt: quelle.leseblatt, studioblatt: quelle.studioblatt });
  assert.deepEqual([modul.blatt, modul.satzzeichen], [{ leseblatt: lesen('pdf.json').blatt.leseblatt }, { listenpunkt: '•' }]);
  const g = ladeGenerator(FX);
  const masse = () => fn(g, 'studioPdfMasse')(new g.sandbox.window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }));
  assert.deepEqual([{ ...fn(g, '_pdfPage')('leseblatt', 'mm') }, fn(g, '_pdfSign')('listenpunkt')], [{ unit: 'mm', format: 'a4' }, '•']);
  assert.throws(() => fn(g, '_pdfPage')('leseblatt'), /pdf-page-unit/, 'never the unit of the library');
  const m = masse();
  assert.deepEqual([m.rand, m.breite, m.unten, m.zeile, m.grundlinie, m.luft('nachTitel'), m.block('code')], [20, 170, 277, 0.42, 0.8, 3, 75]);
  const code = { getModuleCount: () => 21, isDark: (r, c) => (r + c) % 2 === 0 };
  for (const pdf of [{ masse: { leseblatt: { rand: 25 } } }, { masse: { leseblatt: { rand: 'breit' } } }, null]) {
    g.sandbox.studioModule = () => (pdf ? [{ modulTyp: 'erscheinungsbild-studio', pdf }] : []);
    const s = masse();
    if (pdf && pdf.masse.leseblatt.rand === 25) assert.equal(s.rand, 25, 'ein anderes Modul, ein anderer Rand');
    assert.ok(s.rand > 0 && s.breite > 100 && s.rand + s.breite < 210 && s.unten > 200 && s.unten < 297, JSON.stringify(s));
    const bytes = await fn(g, 'studioPdfBauen')({ titel: 'Probe', abschnitte: [{ titel: 'Codes', text: 'Text', qrCodes: [{ code, unter: 'Eins' }, { code, unter: 'Zwei' }] }] });
    assert.equal(Buffer.from(bytes).subarray(0, 5).toString('latin1'), '%PDF-', 'das PDF entsteht');
  }
});

test('[Studio·Ausgabewege·Entwurf] draftSheet ist der Fragebogen der Vorlage mit status draft', () => {
  const g = ladeGenerator(FX);
  const V = g.V;
  const vorlage = V.BEISPIEL_TEMPLATES.verein;
  const state = Object.assign({}, V.STATE, { felder: vorlage.felder.map((f) => Object.assign({}, f)), dokument: { titel: vorlage.titel } });
  Object.assign(V.STATE, state);
  const q = fn(g, 'draftSheet')(state);
  const v = fn(g, 'templateSheet')(state);
  assert.equal(q.resourceType, 'Questionnaire');
  assert.equal(q.status, 'draft');
  assert.deepEqual(JSON.parse(JSON.stringify(q.item)), JSON.parse(JSON.stringify(v.item)), 'dieselben Einträge wie die Vorlage');
});

test('[Studio·Ausgabewege·Assistent] assistants: je Assistent ein Questionnaire, je Schritt ein Eintrag', () => {
  const g = ladeGenerator(FX);
  const modul = { modulTyp: 'wizard', moduleVersion: 1, herkunft: 'probe', sprache: 'de', wizards: {
    umzug: { titel: 'Umzug', einleitung: 'Neue Anschrift', schritte: [
      { feld: { id: 'strasse', typ: 'text' }, frage: 'Neue Straße?' },
      { feld: { id: 'einzug', typ: 'datum' }, frage: 'Seit wann?' },
    ] },
  } };
  const qs = SHEETS(g).assistants(modul);
  assert.equal(qs.length, 1);
  const q = qs[0];
  assert.equal(q.resourceType, 'Questionnaire');
  assert.equal(q.title, 'Umzug');
  assert.equal(q.language, 'de');
  assert.deepEqual(q.item.map((i) => i.linkId), ['strasse', 'einzug']);
  assert.deepEqual(q.item.map((i) => i.text), ['Neue Straße?', 'Seit wann?']);
  assert.equal(q.item[1].type, 'date');
});

test('[Studio·Ausgabewege·Blatt] situations: je Situation ein Questionnaire, Blöcke als Gruppe, Einträge readOnly mit Feldbezug', () => {
  const g = ladeGenerator(FX);
  const modul = { modulTyp: 'angehoerigenVorlage', moduleVersion: 1, herkunft: 'probe', sprache: 'de', situationen: {
    krankenhaus: { titel: 'Krankenhaus', icon: 'users', bloecke: [
      { id: 'block-1', titel: 'Kontakt', eintraege: [{ quelle: 'gesundheit', feld: 'hausarzt' }] },
    ] },
  } };
  const qs = SHEETS(g).situations(modul);
  assert.equal(qs.length, 1);
  const gruppe = qs[0].item[0];
  assert.equal(gruppe.type, 'group');
  assert.equal(gruppe.text, 'Kontakt');
  const e = gruppe.item[0];
  assert.equal(e.readOnly, true);
  assert.match(e.definition, /gesundheit/);
  assert.match(e.definition, /hausarzt/);
});

test('[Studio·Ausgabewege·Grundlinie] Entwurf, Assistent und Blatt stehen als geschlossen, nicht als Lücke', () => {
  const gl = require(path.join(__dirname, '..', 'tools', 'studio-ausgabewege-grundlinie.json'));
  for (const weg of ['entwurfSichern', 'wizardErzeugen', 'blattErzeugen']) {
    assert.ok(gl.geschlossen[weg], weg + ' ist nicht geschlossen');
    assert.equal(gl.geschlossen[weg].pdf, true);
    assert.ok(!(weg in gl.luecken), weg + ' steht noch als Lücke');
  }
});

/* The sheet of the studio (2026-12-23): the drawing is that of the core (region STUDIO-FLOW-SHEET), what stands where comes from the content
   module `sheet-studio` through the register. A mandatory part left out stops the build; a description that did not come through it loses nothing. */
const SHEET = require('../tools/build-pdf-schrift-lesen.js');
const { mitRegister } = require('./helfer/studio-register-probe.js');
const STUDIO_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8');
test('[Studio sheet·One source] the drawing is the one of the core; a changed line is found', () => {
  const core = fs.readFileSync(SHEET.KERN, 'utf8');
  assert.equal(SHEET.studioErzeugen(core, STUDIO_SOURCE), STUDIO_SOURCE);
  const other = STUDIO_SOURCE.replace("sheet.layout.bullet + ' '", "sheet.layout.bullet + '  '");
  assert.notEqual(other, STUDIO_SOURCE);
  assert.equal(SHEET.studioErzeugen(core, other), STUDIO_SOURCE, 'red proof: drift is written back');
});
test('[Studio sheet·Build] a mandatory part left out of the description stops the build', (t) => {
  const F = require('../tools/lib/studio-fertigen.js'), SR = require('../tools/lib/studio-register.js');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vd-studio-sheet-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const read = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', n), 'utf8')), register = read(SR.DATEI);
  for (const n of register.pruefmodule.concat(SR.GRUND_DATEI, SR.LEGAL_FILE)) fs.copyFileSync(path.join(__dirname, '..', 'tools', n), path.join(dir, n));
  const build = (change, source = STUDIO_SOURCE) => () => {
    const r = JSON.parse(JSON.stringify(register)); change(r.sheetStudio);
    fs.writeFileSync(path.join(dir, SR.DATEI), JSON.stringify(r));
    return F.studioFertigen(source, { modulOrdner: dir, registerOrdner: dir });
  };
  assert.doesNotThrow(build(() => {}));
  assert.throws(build((s) => { delete s.blocks[0].extra; }), /fehlen Pflichtangaben, nicht gebaut: sheet-studio: header\.kopf$/);
  assert.throws(build((s) => { s.blocks.pop(); }), /sheet-studio: each\.abschnitte$/);
  assert.throws(build((s) => { s.blocks[1].blocks.pop(); }), /sheet-studio: abschnitte > codes\.qrCodes$/);
  assert.throws(build((s) => { s.blocks[1].blocks.splice(1, 1); }), /sheet-studio: abschnitte > entries\.zeilen$/);
  // What is no block, and a footer part this sheet does not know, stops it as well; without the list it goes through (red proof).
  const wrong = [[(s) => { s.blocks.splice(1, 0, null); }, /fehlerhaft, nicht gebaut: sheet-studio: blocks\[1\] is no block$/],
    [(s) => { s.blocks[1].blocks.push('text'); }, /sheet-studio: blocks\[1\]\.blocks\[\d\] is no block$/],
    [(s) => { s.blocks.push({ block: 'footer', parts: ['liability'] }); }, /sheet-studio: footer\.parts "liability" is unknown$/]];
  for (const [change, message] of wrong) {
    assert.throws(build(change), message);
    assert.doesNotThrow(build(change, STUDIO_SOURCE.replace('const SHEET_MANDATORY = ', 'const SHEET_NAMES = ')));
  }
  assert.doesNotThrow(build((s) => { s.blocks.pop(); }, STUDIO_SOURCE.replace('const SHEET_MANDATORY = ', 'const SHEET_NAMES = ')), 'red proof: without the list it goes through');
});
async function studioTexts(change, source = STUDIO_SOURCE) {
  const g = ladeGenerator({ html: mitRegister(source, (r) => change(r.sheetStudio)) });
  const drawn = [], Pdf = g.sandbox.window.jspdf.jsPDF;
  Object.defineProperty(g.sandbox.window, 'jspdf', { configurable: true, value: { jsPDF: function (o) {
    const d = new Pdf(o), text = d.text, rect = d.rect;
    d.text = function (s, ...r) { drawn.push([].concat(s).join(' ')); return text.call(this, s, ...r); };
    d.rect = function (...r) { if (drawn[drawn.length - 1] !== '#') drawn.push('#'); return rect.apply(this, r); };
    return d;
  } } });
  const code = { getModuleCount: () => 21, isDark: (r, c) => (r + c) % 2 === 0 };
  await fn(g, 'studioPdfBauen')({ titel: 'Blatttitel', kopf: ['Kopfzeile'], abschnitte: [{ titel: 'Abschnitt', text: 'Ein Satz', zeilen: [['Feld A', 'Angabe A'], ['Feld B', '']], qrCodes: [{ code, unter: 'Teil 1' }, { code, unter: 'Teil 2' }] }, { zeilen: [['Feld C', 'Angabe C']] }] });
  return drawn;
}
const STUDIO_WORDS = ['Blatttitel', 'Kopfzeile', 'Abschnitt', 'Ein Satz', 'Feld A', 'Angabe A', 'Feld B', '#', 'Teil 1', 'Teil 2', 'Feld C', 'Angabe C'];
const STUDIO_BARE = [(s) => { s.blocks[1].blocks = []; }, (s) => { s.blocks[1].blocks.pop(); }, (s) => { s.blocks[0].title = 'Geprüft vom Amt'; }];
test('[Studio sheet·Loaded] every part stands on the sheet, codes included, whatever the description leaves out; no text of its own', async () => {
  const whole = await studioTexts(() => {});
  assert.deepEqual(STUDIO_WORDS.map((w) => whole.findIndex((t) => t.includes(w))).every((n, i, all) => n >= 0 && (i === 0 || n > all[i - 1])), true, whole.join(' | '));
  for (const change of STUDIO_BARE) {
    const texts = await studioTexts(change);
    assert.deepEqual(STUDIO_WORDS.filter((w) => !texts.some((t) => t.includes(w))), []);
    assert.ok(!texts.some((t) => t.includes('Geprüft vom Amt')));
  }
});
test('[Studio sheet·Loaded] a row without a value is never called missing; red proof: the old rule did', async () => {
  const claims = (texts) => texts.filter((t) => t.includes('Feld B') && t !== 'Feld B');
  for (const change of STUDIO_BARE) assert.deepEqual(claims(await studioTexts(change)), []);
  const old = STUDIO_SOURCE.replace('if (isRow && v.wert === STRINGS.leerZustand)', 'if (isRow && !_sheetHasValue(v))');
  assert.notEqual(old, STUDIO_SOURCE);
  assert.equal(claims(await studioTexts(STUDIO_BARE[0], old)).length, 1);
});
test('[Studio sheet·Loaded] an entry with only a label or only a text stands on the sheet; red proof: the stricter rule loses it', () => {
  const run = (source) => {
    // The drawing is closed in its region: let the one function out.
    const open = source.replace('return Object.freeze({ _sheetDraw', 'return Object.freeze({ _sheetStack, _sheetDraw');
    assert.notEqual(open, source);
    const g = ladeGenerator({ html: open.replace('const STUDIO_FLOW_SHEET = ', 'var STUDIO_FLOW_SHEET = ') }), drawn = [];
    const sheet = { y: 0, bottom: 999, rest: [], missing: [], doc: { splitTextToSize: (t) => [t], text: (t) => drawn.push(t), addPage() {} }, layout: { left: 0, width: 100, afterEntry: 0, type: () => ({ height: 1 }) } };
    g.sandbox.STUDIO_FLOW_SHEET._sheetStack(sheet, [{ label: 'Feld D', eintraege: [[{ label: 'Tag', text: 'Montag' }], [{ label: 'Nur Titel' }, { label: '', text: 'Nur Angabe' }]] }]);
    return drawn;
  };
  assert.deepEqual(run(STUDIO_SOURCE), ['Feld D', 'Tag: Montag', 'Nur Titel', 'Nur Angabe']);
  const old = STUDIO_SOURCE.replace("labelled(p.label, p.text) : p.label || p.text || '')", "labelled(p.label, p.text) : '')");
  assert.notEqual(old, STUDIO_SOURCE);
  assert.ok(!run(old).includes('Nur Angabe'));
});
test('[Studio sheet·Loaded·red proof] without the rule for codes a description that leaves them out loses them', async () => {
  const off = STUDIO_SOURCE.replace("else if (k === 'qrCodes' && sheet.layout.codes) sheet.layout.codes(sheet, node[k]);", "else if (k === 'qrCodes') continue;");
  assert.notEqual(off, STUDIO_SOURCE);
  assert.ok(!(await studioTexts(STUDIO_BARE[1], off)).includes('Teil 1'));
});

/* The studio itself knows no shape of the standard (23.12.2026). Red: without the file nothing goes out in the standard; with another file its shape goes out. */
test('[Studio·Ausgabewege·Quelldatei] identifiers made by the file are in no language of a template', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'outputs', 'fhir-questionnaire.js'), 'utf8');
  const sheets = require('node:vm').runInNewContext(source + '\n;source_fhir_questionnaire();');
  const field = (feldname, gruppe) => ({ feldname, gruppe, feldtyp: 'text', hilfetext: 'Hinweis' });
  const made = sheets.template({ fields: [field('A', 'G'), field('B', '')], linkIds: (l) => l.map((f) => f.feldname.toLowerCase()), title: 'T', date: '2026-12-24' });
  assert.deepEqual([made.item[0].linkId, made.item[0].item[0].linkId, made.item[0].item[0].item[0].linkId, made.item[1].item[0].linkId], ['group-1', 'a', 'a.hint', 'b.hint']);
  assert.equal(sheets.assistants({ wizards: { w: { schritte: [{ frage: 'F', feld: {} }] } } })[0].item[0].linkId, 'step-1');
  assert.equal(sheets.answer({ entries: [{ value: '' }] }).item[0].linkId, 'entry-1');
});

test('[Studio·Ausgabewege·Quelldatei] the shape of the standard comes only from outputs/fhir-questionnaire.js', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8');
  assert.doesNotMatch(source, /resourceType: 'Questionnaire/, 'the studio builds no sheet itself');
  const place = '/* SOURCE-FILE:BEGIN outputs/fhir-questionnaire.js — filled by the build. */\nconst SHEET_STANDARD = null;\n/* SOURCE-FILE:END */';
  assert.equal(source.split(place).length, 2, 'one place, empty in the source');
  const state = { anbieter: { anbieterName: 'Beispiel' }, felder: [{ feldname: 'Name', feldtyp: 'text' }] };
  const without = ladeGenerator(Object.assign({}, FX, { html: source.replace(place, 'const SHEET_STANDARD = null;') }));
  assert.throws(() => fn(without, 'templateSheet')(state), /sheet-standard-missing/);
  const other = ladeGenerator(Object.assign({}, FX, { html: source.replace(place, "const SHEET_STANDARD = { template: (r) => ({ other: r.fields.length }) };") }));
  assert.deepEqual(JSON.parse(JSON.stringify(fn(other, 'templateSheet')(state))), { other: 1 });
  assert.equal(fn(ladeGenerator(FX), 'templateSheet')(state).item[0].text, 'Name', 'positive control: the built studio');
});

test('[Studio·Ausgabewege·Aufzählung] the readable version joins the entries of a group as the language of the surface does', () => {
  const g = ladeGenerator(FX);
  const sheet = { title: 'T', item: [{ text: 'Block', type: 'group', item: [{ text: 'A' }, { text: 'B' }, { text: 'C' }] }, { text: 'Frage', type: 'string' }] };
  const lines = (sheets) => JSON.parse(JSON.stringify(fn(g, '_sheetSections')(sheets)))[0].zeilen;
  assert.deepEqual(lines([sheet]), [['Block', 'A, B, C'], ['Frage', '']]);
  const own = SHEETS(g).outline([sheet], (entries) => entries.join('、'));
  assert.equal(own[0].lines[0][1], 'A、B、C', 'Rot-Beweis: the file itself holds no comma');
});

test('[Studio·Ausgabewege·Questionnaire] name and address of a reference are joined by the language of the studio, as in German before', () => {
  const g = ladeGenerator(FX);
  const text = () => vm.runInContext("templateSheet({ anbieter: {} }, { titel: 'T', felder: [{ feldname: 'Register', feldtyp: 'verweis', ziel: 'https://register.example' }, { feldname: 'Leer', feldtyp: 'verweis' }] }).item.map((i) => i.text)", g.sandbox);
  assert.deepEqual(Array.from(text()), ['Register: https://register.example', 'Leer']);
  vm.runInContext("labelled = (name, content) => name + '\\u00a0: ' + content;", g.sandbox);
  assert.deepEqual(Array.from(text()), ['Register\u00a0: https://register.example', 'Leer'], 'red proof: the sign is not fixed in the file');
});
