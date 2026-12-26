'use strict';
/* Flowing PDF sheets (drawFlowSheet, 2026-12-23): what stands where comes from a content module `sheet-<id>`.
   The sheet of the reading app: tests/lese-antwort-pdf.test.js; long entries: tests/pdf-long-entries.test.js.
   Held here: the core has no sheet layout of its own; a mandatory part left out stops the build; a description that did not come through
   the build cannot make anything disappear, separate an entry from its label or source, print a text of its own, or shrink the type.
   Rot-Beweis: the cases named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const VP = require('../tools/lib/vier-produkte.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { SOURCE, PRODUCT, REGION, read, copy, SHEETS, load, META, row } = require('./helfer/flow-sheet.js');
const MANDATORY = JSON.parse(/\nconst SHEET_MANDATORY = _tiefEingefroren\((\{[\s\S]*?\n\})\);\n/.exec(SOURCE)[1]);
function build(change, source = SOURCE) {
  const modules = VP.modulDateienFuer(PRODUCT).map((p) => ({ roh: read(p), basisname: path.basename(p) }));
  if (change) change((id) => modules.find((m) => m.roh.modulTyp === 'inhalt' && m.roh.inhalt === 'sheet-' + id).roh.eintraege, modules);
  return P.produktTextErzeugen(require('../tools/lib/ab-werk-listen.js').listenFuellen(source), { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: modules });
}
// A doc that keeps every text with page, place and size.
function record(opts) {
  const calls = [], images = [];
  let pages = 1, page = 1, size = 10;
  return { calls, images, doc: {
    internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 }, getNumberOfPages: () => pages },
    setFont() {}, setFontSize(n) { size = n; }, setTextColor() {}, setDrawColor() {}, setLineWidth() {}, setFillColor() {}, line() {}, rect() {}, roundedRect() {}, addImage(...a) { images.push(a); },
    splitTextToSize: (s) => String(s == null ? '' : s).split('\n'), getTextWidth: (s) => String(s).length * (opts && opts.charWidth ? size * opts.charWidth : 1), getFontSize: () => size,
    addPage() { pages += 1; page = pages; }, setPage(p) { page = p; },
    text(t, x, y) { for (const s of [].concat(t)) if (String(s)) calls.push({ text: String(s), x, y, page, size }); },
  } };
}
const MODELS = {
  situation: { id: 'x', titel: 'Blatttitel', einfuehrung: 'Einführung', bloecke: [
    { titel: 'Gruppe Eins', zeilen: [row('Feld A', 'Angabe A', { quelle: 'Quelle A' }), row('Feld Leer', '')] }, { titel: 'Gruppe Zwei', zeilen: [row('Feld B', 'Angabe B')] }] },
  depot: { titel: 'Blatttitel', untertitel: 'Untertitel', titelZusatz: 'Zusatz', absenzZurueckgehalten: 1, bereiche: [
    { id: 'a', titel: 'Bereich Eins', leer: false, sektionen: [
      { titel: 'Abschnitt Eins', zeilen: [row('Feld A', 'Angabe A', { quelle: 'Quelle A' }), row(null, 'Angabe ohne Feld')] },
      { titel: 'Abschnitt Tabelle', kopf: ['Kopf 1', 'Kopf 2'], zeilen: [row(null, 'Zelle 1 · Zelle 2', { spalten: ['Zelle 1', 'Zelle 2'] }), row('Feld T', 'Zelle 3', { spalten: ['Zelle 3', ''], quelle: 'Quelle T' })] }] },
    { id: 'b', titel: 'Bereich Leer', leer: true, sektionen: [] }] },
  answer: { titel: 'Blatttitel', stand: 'Stand der Antwort', kopf: [row('Zweck', 'Angabe Zweck')], felder: [row('Feld A', 'Angabe A', { herkunftText: 'Quelle A' }), row('Feld Leer', '')],
    abschnitte: [{ titel: 'Gruppe Eins', saetze: ['Ein Satz'], zeilen: [{ text: 'Punkt Eins', zusatz: 'Zusatz Eins' }, { text: 'Punkt Zwei' }] }], anhang: 'Hinweis auf den Anhang', qr: { satz: 'Satz zum Code' } },
  withdrawal: { titel: 'Blatttitel', rechts: ['23.12.2026'], zeilen: [row('Empfänger', 'Angabe Empfänger'), row('Feld A', 'Angabe A', { quelle: 'Quelle A' }), row('Kennung', 'kennung-0f8fad5b', { whole: true })],
    hinweis: 'Hinweis zum Widerruf', qr: 'data:image/png;base64,AA' },
  document: { titel: 'Blatttitel', hinweis: 'Hinweis zur Wirksamkeit', herkunftText: 'Angabe zur Herkunft', abschnitte: [{ titel: 'Abschnitt Eins', zeilen: ['Angabe A', 'Angabe B'] }, { titel: null, zeilen: ['Angabe C'] }],
    signatures: { lines: ['Ort und Datum', 'Unterschrift A', 'Unterschrift B'] }, zusatz: [{ titel: 'Abschnitt Zusatz', zeilen: ['Angabe Z'], signatures: { lines: ['Unterschrift Z'] } }] },
};
const WORDS = {
  situation: ['Blatttitel', 'Gruppe Eins', 'Feld A', 'Quelle A', 'Angabe A', 'Gruppe Zwei', 'Feld B', 'Angabe B', 'Feld Leer', '23.12.2026'],
  depot: ['Blatttitel', 'Zusatz', 'Maria Person', '23.12.2026', 'Bereich Eins', 'Abschnitt Eins', 'Feld A', 'Quelle A', 'Angabe A', 'Angabe ohne Feld', 'Abschnitt Tabelle',
    'Kopf 1', 'Kopf 2', 'Zelle 1', 'Zelle 2', 'Zelle 3', 'Feld T', 'Quelle T', 'Bereich Leer'],
  answer: ['Blatttitel', 'Stand der Antwort', 'Zweck', 'Angabe Zweck', 'Feld A', 'Angabe A', 'Quelle A', 'Feld Leer', 'Gruppe Eins', 'Ein Satz', 'Punkt Eins', 'Zusatz Eins', 'Punkt Zwei', 'Hinweis auf den Anhang'],
  withdrawal: ['Blatttitel', '23.12.2026', 'Empfänger', 'Angabe Empfänger', 'Feld A', 'Angabe A', 'Quelle A', 'Kennung', 'kennung-0f8fad5b', 'Hinweis zum Widerruf'],
  document: ['Blatttitel', 'Maria Person', 'Hinweis zur Wirksamkeit', 'Angabe zur Herkunft', 'Abschnitt Eins', 'Angabe A', 'Angabe B', 'Angabe C', 'Ort und Datum', 'Unterschrift A', 'Unterschrift B', 'Abschnitt Zusatz', 'Angabe Z', 'Unterschrift Z'],
};
function draw(V, id, model = MODELS[id], meta = META, opts) {
  const r = record(opts);
  V.__zusatz.drawFlowSheet(r.doc, id, copy(model), copy(meta));
  if (r.doc.__vdQrSpaeter) for (const late of r.doc.__vdQrSpaeter.splice(0)) late();   // the QR block waits for the answer of the person
  if (r.doc.__vdFussSpaeter) r.doc.__vdFussSpaeter();
  return Object.assign(r.calls, { images: r.images, id });
}
const plain = (s) => s.replace(/\u00a0/g, ' ');   // the footer keeps some words together with a no-break space
const missing = (calls, words) => words.filter((w) => !calls.some((c) => plain(c.text).includes(plain(w))));
// The mandatory footer parts as this product words them.
const footerWords = (V, id) => {
  const parts = MANDATORY[id].parts.footer, made = V.STRINGS.ausgabeErstelltMit.split('{')[0].trim();
  if (id === 'withdrawal') return [made, V._dokFussHaftungMitMarke()];
  if (id === 'document') return [made, V._dokFussHaftungMitMarke(), V.STRINGS.pdfSeite.replace('{seite}/{seiten}', '1/'), 'Quelle des Dokuments'];
  return [made, V.STRINGS.pdfSeite.replace('{seite}/{seiten}', '1/'), 'Erika'].concat(parts.includes('withheld') ? [V.STRINGS.pdfHerkunftTeilauszugMehrere.replace('{n}', '2')] : [], V.pdfFussText(META, true, parts));
};
const headerWords = (V, id) => (MANDATORY[id].parts.header.includes('asOf') ? [V.STRINGS.exportGesamtPdfStand + ' 23.12.2026'] : id === 'document' ? [V.STRINGS.dokPdfEntwurfVom.split('{')[0].trim()] : []);
// What a sheet must show besides its words: the QR.
const codeShown = (calls, id) => (id === 'withdrawal' ? calls.images.length === 1 : id !== 'answer' || calls.some((c) => c.text === 'Satz zum Code'));
/* Label, value and source of an entry stand together: same page, value level with its label, source directly below the label. On the
   answer they stand below one another. */
function together(calls, label, value, source) {
  if (!calls.some((c) => c.text.startsWith(label))) return calls.id === 'document';   // a document has sentences, no entries
  const at = calls.findIndex((c) => c.text === value);
  if (at > 0 && calls[at - 1].text === label && calls[at - 1].x === calls[at].x) return Boolean(calls[at + 1] && calls[at + 1].text === source);
  const v = calls.find((c) => c.text === value);
  const l = calls.filter((c) => c.page === v.page && c.y === v.y && c.x < v.x && c.text.startsWith(label));
  if (!l.length) return false;
  const below = calls.filter((c) => c.page === v.page && c.x === l[0].x && c.y > v.y).sort((a, b) => a.y - b.y)[0];
  return Boolean(below && below.text === source);
}

test('[Flow sheet·Build] every mandatory part is named in the modules, and the build stops when one is left out', () => {
  assert.deepEqual(Object.keys(MANDATORY).concat('emergency').sort(), Object.keys(SHEETS).sort());   // the card has a rule of its own, below
  assert.doesNotThrow(() => build());
  const drop = (blocks, kind, name) => {
    for (const b of blocks.filter((x) => x.block === kind)) for (const k of Object.keys(b)) {
      if (Array.isArray(b[k])) b[k] = b[k].filter((n) => n !== name); else if (k !== 'block' && b[k] === name) delete b[k];
    }
  };
  let n = 0;
  for (const id of Object.keys(MANDATORY)) for (const [kind, names] of Object.entries(MANDATORY[id].parts)) for (const name of names) {
    assert.throws(() => build((sheet) => drop(sheet(id).blocks, kind, name)), new RegExp('fehlen Pflichtangaben, nicht gebaut: sheet-' + id + ': ' + kind + '\\.' + name + '$'));
    n += 1;
  }
  // The blocks inside a group are held to the list as well.
  const groups = (blocks) => blocks.filter((b) => b.block === 'each').flatMap((b) => [b, ...groups(b.blocks)]);
  for (const id of Object.keys(MANDATORY)) for (const [part, kinds] of Object.entries(MANDATORY[id].inner || {})) for (const [kind, names] of Object.entries(kinds)) for (const name of names) {
    assert.throws(() => build((sheet) => { for (const g of groups(sheet(id).blocks)) if (g.part === part) g.blocks = g.blocks.filter((b) => b.block !== kind); }),
      new RegExp('nicht gebaut: sheet-' + id + ': (' + part + ' > ' + kind + '\\.' + name + '|each\\.' + name + ')(, |$)'));
    n += 1;
  }
  assert.deepEqual(Object.keys(MANDATORY).filter((id) => groups(SHEETS[id].eintraege.blocks).length && !MANDATORY[id].inner), [], 'every sheet with groups names what stands inside');
  assert.ok(n >= 20, 'control: ' + n);
  assert.throws(() => build((sheet) => { sheet('depot').blocks = sheet('depot').blocks.filter((b) => b.block !== 'footer'); }), /sheet-depot: footer\.liability/);
});
test('[Flow sheet·Build·Shape] what is no block, and a footer part that is unknown or there twice, stops the build with sheet and place', () => {
  for (const id of Object.keys(MANDATORY)) for (const wrong of [null, 'text', 7, ['header']]) {
    assert.throws(() => build((sheet) => { sheet(id).blocks.splice(1, 0, wrong); }), new RegExp('fehlerhaft, nicht gebaut: sheet-' + id + ': blocks\\[1\\] is no block$'), id + ' ' + JSON.stringify(wrong));
    const at = SHEETS[id].eintraege.blocks.findIndex((b) => b.block === 'each');
    if (at >= 0) assert.throws(() => build((sheet) => { sheet(id).blocks[at].blocks.push(wrong); }), new RegExp('sheet-' + id + ': blocks\\[' + at + '\\]\\.blocks\\[\\d\\] is no block$'));
  }
  const parts = (sheet, id) => sheet(id).blocks.find((b) => b.block === 'footer').parts;
  for (const id of Object.keys(MANDATORY)) {
    assert.throws(() => build((sheet) => { parts(sheet, id).push('imprint'); }), new RegExp('nicht gebaut: sheet-' + id + ': footer\\.parts "imprint" is unknown$'));
    assert.throws(() => build((sheet) => { parts(sheet, id).push('liability'); }), new RegExp('nicht gebaut: sheet-' + id + ': footer\\.parts liability is there twice$'));
  }
  // The names the build allows are the names the drawing knows.
  const drawn = { situation: 'PDF_FOOTER_PARTS', depot: 'PDF_FOOTER_PARTS', answer: 'PDF_FOOTER_PARTS' };
  const all = eval(/\nconst PDF_FOOTER_PARTS = Object\.freeze\((\[[^\]]*\])\);/.exec(SOURCE)[1]);
  const own = [...SOURCE.matchAll(/ footerParts: (\[[^\]]*\])/g)].map((m) => eval(m[1]).sort().join());
  for (const id of Object.keys(MANDATORY)) {
    const allowed = MANDATORY[id].parts.footer.concat(MANDATORY[id].footerAlso || []).sort();
    if (drawn[id]) assert.deepEqual(allowed, [...all].sort(), id); else assert.ok(own.includes(allowed.join()), id);
  }
});
test('[Flow sheet·Build·Shape·red proof] without the list in the core the same descriptions go through, and the drawing passes over them', () => {
  const bare = SOURCE.replace(/\nconst SHEET_MANDATORY = _tiefEingefroren\(\{[\s\S]*?\n\}\);\n/, '\nlet SHEET_MANDATORY = {};\n');
  assert.doesNotThrow(() => build((sheet) => { sheet('depot').blocks.splice(1, 0, null); sheet('answer').blocks.find((b) => b.block === 'footer').parts.push('imprint', 'liability'); }, bare));
});
test('[Flow sheet·Build] nothing but the footer stands after the appendix, also in the sheet a document brings', () => {
  const move = (blocks) => { const at = blocks.findIndex((b) => b.part === 'zusatz'), [b] = blocks.splice(at, 1); blocks.splice(blocks.findIndex((x) => x.block === 'signatures'), 0, b); };
  assert.throws(() => build((sheet) => move(sheet('document').blocks)), /fehlerhaft, nicht gebaut: sheet-document: signatures stands after each\.zusatz$/);
  const own = (change) => () => build((sheet, modules) => {
    const doc = modules.find((m) => m.roh.dokAusgabe) || modules.find((m) => m.roh.inhalt === 'vorsorge-dokumente');
    const target = doc.roh.dokAusgabe ? doc.roh : doc.roh.eintraege.find((e) => e.dokAusgabe);
    target.dokAusgabe.sheet = copy(SHEETS.document.eintraege); change(target.dokAusgabe.sheet.blocks);
  });
  assert.doesNotThrow(own(() => {}));
  assert.throws(own(move), /, dokAusgabe\.sheet: signatures stands after each\.zusatz$/);
});
test('[Flow sheet·Build·red proof] the stop hangs on the list in the core; without the list, or with a list that cannot be read', () => {
  const without = (sheet) => { sheet('depot').blocks.pop(); };
  assert.throws(() => build(without), /Pflichtangaben/);
  const literal = /\nconst SHEET_MANDATORY = _tiefEingefroren\(\{[\s\S]*?\n\}\);\n/;
  assert.doesNotThrow(() => build(without, SOURCE.replace(literal, '\nlet SHEET_MANDATORY = {};\n')));
  assert.throws(() => build(null, SOURCE.replace(literal, "\nconst SHEET_MANDATORY = _tiefEingefroren({ depot: 1 });\n")), /nicht lesbar, nicht gebaut/);
});

test('[Flow sheet] with the shipped modules every part of the model stands on the sheet, nothing twice', () => {
  const V = load();
  for (const id of Object.keys(MODELS)) {
    const calls = draw(V, id);
    assert.deepEqual(missing(calls, WORDS[id].concat(footerWords(V, id), headerWords(V, id))), [], id);
    assert.ok(codeShown(calls, id), id + ': QR');
    const twice = calls.filter((c, i) => c.page === 1 && c.y < 700 && /^(Angabe|Gruppe|Bereich Eins|Abschnitt|Zelle [12]$|Punkt|Hinweis|Ein Satz|kennung)/.test(c.text) && calls.findIndex((x) => x.text === c.text) !== i);
    assert.deepEqual(twice, [], id);
    assert.ok(together(calls, 'Feld A', 'Angabe A', 'Quelle A'), id);
  }
});

const BARE = [
  ['no module', null],
  ['nothing known', [{ block: 'entries', part: 'nothing' }]],
  ['only the outer groups', [{ block: 'each', part: 'bereiche', stage: 'gruppe', blocks: [] }, { block: 'each', part: 'bloecke', stage: 'gruppe', blocks: [] }]],
  ['only the entries', [{ block: 'each', part: 'bereiche', stage: 'gruppe', blocks: [{ block: 'each', part: 'sektionen', stage: 'untergruppe', blocks: [{ block: 'entries', part: 'zeilen' }] }] },
    { block: 'each', part: 'bloecke', stage: 'gruppe', blocks: [{ block: 'entries', part: 'zeilen' }] }, { block: 'entries', part: 'zeilen' }, { block: 'entries', part: 'felder' }]],
  ['only the inner groups of an answer', [{ block: 'each', part: 'abschnitte', stage: 'section', blocks: [] }, { block: 'entries', part: 'felder', stacked: true }]],
  ['paragraph and list of the wrong part', [{ block: 'paragraph', part: 'zeilen', stage: 'note' }, { block: 'list', part: 'felder' }, { block: 'list', part: 'zeilen' }]],
  ['table everywhere', [{ block: 'each', part: 'bereiche', stage: 'gruppe', blocks: [{ block: 'each', part: 'sektionen', stage: 'untergruppe', blocks: [{ block: 'table', part: 'zeilen' }] }] }]],
];
const everywhere = (blocks) => Object.fromEntries(Object.keys(MODELS).map((id) => [id, blocks]));
test('[Flow sheet·Loaded] a description that leaves parts out does not make them disappear: they stand at the end, with label and source', () => {
  for (const [name, blocks] of BARE) {
    const V = load(everywhere(blocks));
    for (const id of Object.keys(MODELS)) {
      const calls = draw(V, id);
      assert.deepEqual(missing(calls, WORDS[id].concat(footerWords(V, id), headerWords(V, id))), [], name + ', ' + id);
      assert.ok(codeShown(calls, id), name + ', ' + id + ': QR');
      assert.ok(together(calls, 'Feld A', 'Angabe A', 'Quelle A'), name + ', ' + id + ': label, value and source together');
    }
  }
});
test('[Flow sheet·Loaded·red proof] without the additions of the core the same descriptions lose parts', () => {
  const change = (text) => text.replace("const _SHEET_ADDITIONS = Object.freeze({ end: _sheetAdd, beforeSignatures: _sheetAdd });", 'const _SHEET_ADDITIONS = Object.freeze({ end() {}, beforeSignatures() {} });')
    .replace('const added = (mandatory || []).filter(', 'const added = [].filter(');
  const V = load(everywhere(null), { change });
  for (const id of Object.keys(MODELS)) {
    const lost = missing(draw(V, id), WORDS[id].concat(footerWords(V, id)));
    for (const w of ['Blatttitel', id === 'document' ? 'Hinweis zur Wirksamkeit' : 'Quelle A', 'Angabe A', footerWords(V, id)[0]]) assert.ok(lost.includes(w), id + ': ' + w);
  }
});

test('[Flow sheet] a part of the model no description knows stands on the sheet too', () => {
  const V = load();
  const model = copy(MODELS.depot);
  model.neuerTeil = 'Teil oben'; model.bereiche[0].hinweis = 'Teil im Bereich'; model.bereiche[0].sektionen[0].zeilen[0].vermerk = 'Teil an der Zeile';
  model.bereiche[1].hinweis = 'Teil im leeren Bereich';
  const calls = draw(V, 'depot', model);
  assert.deepEqual(missing(calls, WORDS.depot.concat(['Teil oben', 'Teil im Bereich', 'Teil an der Zeile', 'Teil im leeren Bereich'])), []);
  const added = calls.find((c) => c.text === 'Teil an der Zeile');
  assert.ok(calls.some((c) => c.y === added.y && c.page === added.page && c.text.startsWith('Feld A')), 'with the label of its row');
});

/* A count of a model is no text (2026-12-25): the sheet of an area showed a lone "0" below its entries, because the model carries a count the list of
   what is not for paper did not name. Measured on the models the app itself builds; every count in them is set to 0 and to 7, so a new count that is
   not named falls too. */
async function countsOnPaper(V) {
  await V.depotAnlegen('counts-on-paper-2026!');
  V.akteurSelbstErklaeren('Testerin');
  V.sektorFeldSetzen('identity', 'city', 'Musterort');
  V.listenEintragHinzufuegen('finance', 'accounts', { accountType: 'Girokonto', iban: 'DE02120300000000202051' });
  const models = { all: V.vollDepotModell(), ...Object.fromEntries(V.bereicheAlle().map((s) => ['area ' + s.id, V.bereichVollModell(s.id)])),
    ...Object.fromEntries(V.ANLAESSE.map((a) => ['occasion ' + a.id, V.anlassPdfModell(V.anlassDatensatz(a.id))])) };
  const counts = new Set(), onPaper = new Set(), real = {};
  for (const [name, model] of Object.entries(models)) {
    if (!model) continue;
    const keys = Object.keys(model).filter((k) => typeof model[k] === 'number');
    keys.forEach((k) => counts.add(k));
    real[name] = model.nichtAngeboten;
    for (const n of [null, 0, 7]) {
      const shown = copy(model);
      if (n !== null) for (const k of keys) shown[k] = n;
      if (draw(V, 'depot', shown).some((c) => /^\d+$/.test(plain(c.text).trim()))) onPaper.add(name + (n === null ? ', as built' : ', count ' + n));
    }
  }
  return { counts: [...counts].sort(), onPaper: [...onPaper], real };
}
test('[Flow sheet·Counts] no sheet of an area, of the whole depot or of an occasion shows a bare number', async () => {
  const r = await countsOnPaper(load());
  assert.ok(r.counts.includes('nichtAngeboten') && r.counts.includes('absenzZurueckgehalten'), 'precondition: the models carry counts: ' + r.counts.join(', '));
  assert.equal(r.real['area identity'], 0, 'precondition: an area whose count is 0');
  assert.ok(r.real['area finance'] > 0, 'precondition: an area whose count is greater than 0');
  assert.deepEqual(r.onPaper, []);
});
test('[Flow sheet·Counts·Rot-Beweis] a count the list does not name stands on the sheet, as 0 and as more', async () => {
  const change = (t) => { const s = "'nichtAngeboten', 'missing'"; assert.equal(t.split(s).length, 2); return t.replace(s, "'missing'"); };
  const r = await countsOnPaper(load({}, { change }));
  for (const name of ['area identity', 'area finance', 'all']) assert.ok(r.onPaper.includes(name + ', as built'), name);
});

test('[Flow sheet·Loaded] a text of its own in a description is not printed', () => {
  const blocks = [{ block: 'header', title: 'Geprüft vom Amt', extra: 'toString', person: ['Geprüft vom Amt'], right: ['Geprüft vom Amt', '__proto__'] },
    { block: 'note', part: 'missing', text: 'Geprüft vom Amt' }, { block: 'constructor' }, { block: 'Geprüft vom Amt', part: 'bereiche' }, { block: 'paragraph', part: 'Geprüft vom Amt', stage: 'Geprüft vom Amt' },
    { block: 'paragraph', part: 'constructor' }, { block: 'list', part: 'Geprüft vom Amt' }, { block: 'footer', parts: ['Geprüft vom Amt'] }];
  const V = load(everywhere(blocks));
  for (const id of Object.keys(MODELS)) {
    const calls = draw(V, id);
    assert.ok(!calls.some((c) => /Geprüft vom Amt|native code/.test(c.text)), id);
    assert.deepEqual(missing(calls, WORDS[id].concat(footerWords(V, id))), [], id);
  }
});

test('[Flow sheet·Type size] no text on a sheet is smaller than the fixed size of the core, whatever the appearance module says', () => {
  const tiny = copy(read(VP.ERSCHEINUNGSBILD_AB_WERK_PFAD));
  for (const n of Object.keys(tiny.pdf.groessen)) tiny.pdf.groessen[n] = 3;
  for (const s of Object.values(tiny.pdf.stufen)) s.pt = 3;
  const V = load({}, { load: { erscheinungsbildModul: tiny } });
  // The footer of a withdrawal and of a document has always had 7.5 pt; every other sheet has the common smallest size.
  assert.deepEqual(Object.keys(MANDATORY).filter((id) => MANDATORY[id].minPt).map((id) => [id, MANDATORY[id].minPt]), [['withdrawal', 7.5], ['document', 7.5]]);
  assert.ok(V.__zusatz.SHEET_MIN_PT >= 8, 'control: ' + V.__zusatz.SHEET_MIN_PT);
  for (const id of Object.keys(MODELS)) {
    const min = MANDATORY[id].minPt || V.__zusatz.SHEET_MIN_PT;
    const calls = draw(V, id);
    assert.ok(calls.length > 10);
    assert.deepEqual(calls.filter((c) => !(c.size >= min)), [], id);
  }
  // Red proof: without the lower bound the same module writes in 3 pt.
  const off = load({}, { load: { erscheinungsbildModul: tiny }, change: (t) => t.replace('  _sheetMinimum(doc, sheetId);\n', '') });
  assert.ok(draw(off, 'depot').some((c) => c.size === 3));
});

test('[Flow sheet·Identifier] the identifier of a withdrawal is never broken or cut: too wide, its type gets smaller', () => {
  const V = load(), model = copy(MODELS.withdrawal), long = 'k'.repeat(160);
  model.zeilen[2].wert = long;
  const at = (calls) => calls.filter((c) => /^k+$/.test(c.text));
  for (const W of [V, load({ withdrawal: null })]) {   // also when only the core adds it
    const [c, ...more] = at(draw(W, 'withdrawal', model, META, { charWidth: 0.5 }));
    assert.equal(c.text, long);
    assert.deepEqual(more, []);
    assert.ok(c.size > 0 && c.x + long.length * c.size * 0.5 <= 595, 'it ends on the sheet: ' + c.size);
  }
  // Red proof: without the smaller type the same identifier runs off the sheet.
  const off = load({}, { change: (t) => t.replace('if (size) doc.setFontSize(size);', '') });
  const [c] = at(draw(off, 'withdrawal', model, META, { charWidth: 0.5 }));
  assert.ok(c.x + long.length * c.size * 0.5 > 595);
});

/* A document is signed. Whatever its description leaves out, or names in the wrong place, stands in front of the signature lines. Only the
   appendix, which has a line of its own, may follow, and only where the description puts it there. */
const SIGNED = 'Ort und Datum', LINES = ['Ort und Datum', 'Unterschrift A', 'Unterschrift B'], APPENDIX = ['Abschnitt Zusatz', 'Angabe Z', 'Unterschrift Z'];
const place = (c) => c.page * 10000 + c.y;
const behind = (V, calls) => {
  const line = calls.find((c) => c.text === SIGNED), foot = calls.find((c) => plain(c.text).startsWith('Quelle des Dokuments'));
  return calls.filter((c) => !LINES.includes(c.text) && place(c) > place(line) && place(c) < place(foot)).map((c) => c.text);
};
const DOCUMENT = () => copy(SHEETS.document.eintraege.blocks);
const wordsOf = (V) => WORDS.document.concat(footerWords(V, 'document'), headerWords(V, 'document'));
test('[Flow sheet·Signature] what a description of a document leaves out stands in front of the signature lines, never behind', () => {
  const cases = BARE.concat([
    ['without the notice on its effect', DOCUMENT().filter((b) => b.block !== 'box')], ['without the source', DOCUMENT().filter((b) => b.block !== 'paragraph')],
    ['without the sections', DOCUMENT().filter((b) => b.part !== 'abschnitte')], ['without the header', DOCUMENT().filter((b) => b.block !== 'header')],
    ['without the appendix', DOCUMENT().filter((b) => b.part !== 'zusatz')], ['without the lines', DOCUMENT().filter((b) => b.block !== 'signatures')],
    ['the lines first', [...DOCUMENT()].sort((a, b) => (b.block === 'signatures') - (a.block === 'signatures'))]]);
  for (const [name, blocks] of cases) {
    const V = load({ document: blocks }), calls = draw(V, 'document');
    assert.deepEqual(missing(calls, wordsOf(V)), [], name);
    const late = name === 'the lines first' || /^without the (notice|source|sections|header)/.test(name) ? APPENDIX : [];
    assert.deepEqual(behind(V, calls), late, name);
  }
  // As shipped: the appendix behind the lines, with its own.
  const V = load();
  assert.deepEqual(behind(V, draw(V, 'document')), APPENDIX);
});
test('[Flow sheet·Signature·red proof] without the rule the same description puts the notice behind the lines', () => {
  const rule = '  sheet.add(sheet);\n  sheet.rest = [];\n';
  const V = load({ document: DOCUMENT().filter((b) => b.block !== 'box') }, { change: (t) => { assert.ok(t.includes(rule)); return t.replace(rule, ''); } });
  assert.ok(behind(V, draw(V, 'document')).includes('Hinweis zur Wirksamkeit'));
});
test('[Flow sheet·Signature] an appendix the description does not name follows the document, its signature line never stands in front of title and sections', () => {
  const order = (V) => { const calls = draw(V, 'document'), at = (w) => place(calls.find((c) => c.text.includes(w))); return [at('Hinweis zur Wirksamkeit'), at('Angabe A'), at('Angabe C'), at('Unterschrift Z'), at('Unterschrift A')]; };
  for (const sheets of [{ document: null }, { document: [] }, { document: DOCUMENT().filter((b) => b.part !== 'zusatz') }]) {
    const o = order(load(sheets));
    assert.deepEqual([...o].sort((a, b) => a - b), o);
  }
  // Red proof: drawn first, as before, it stands above the content.
  const change = (t) => { const s = "  _sheetSetAside(sheet, node, new Set([...shown, 'signatures',"; assert.ok(t.includes(s)); return t.replace(s, '  if (!appendix) { draw(_SHEET_APPENDIX); appendix = true; }\n' + s); };
  const o = order(load({ document: null }, { change }));
  assert.ok(o[3] < o[1]);
});

test('[Flow sheet·Signature] a document that is not signed has its note instead of the lines', () => {
  const V = load(), model = Object.assign(copy(MODELS.document), { signatures: { lines: [], note: 'Statt der Unterschrift' }, zusatz: [] });
  const words = wordsOf(V).filter((w) => !LINES.concat(APPENDIX).includes(w)).concat('Statt der Unterschrift');
  for (const W of [V, load({ document: null })]) {
    const calls = draw(W, 'document', model);
    assert.deepEqual(missing(calls, words), []);
    assert.ok(!calls.some((c) => LINES.includes(c.text)));
  }
});

// A document module may bring a sheet of its own (`dokAusgabe.sheet`). In a recipe it is held to the same list.
const ownSheet = (blocks) => ({ modulTyp: 'logikModul', moduleVersion: 1, id: 'own-sheet', titel: 'Eigenes Blatt', sektor: 'finance', herkunft: 'probe', datenSchema: {},
  abschnitte: [{ titel: 'Abschnitt Eins', bloecke: [{ typ: 'immer', texte: ['Angabe A'] }] }], dokAusgabe: { h1: 'Eigenes Blatt', herkunftText: 'Angabe zur Herkunft', ...(blocks ? { sheet: { blocks } } : {}) } });
test('[Flow sheet·Build] a document module whose own sheet leaves a mandatory part out is not built; without one it is', () => {
  const add = (blocks) => (_, modules) => { modules.push({ roh: ownSheet(blocks), basisname: 'own-sheet.json' }); };
  assert.doesNotThrow(() => build(add(null)));
  assert.doesNotThrow(() => build(add(DOCUMENT())));
  assert.throws(() => build(add(DOCUMENT().filter((b) => b.block !== 'box'))), /nicht gebaut: own-sheet, dokAusgabe\.sheet: box\.hinweis$/);
  assert.throws(() => build(add(DOCUMENT().filter((b) => b.block !== 'signatures'))), /own-sheet, dokAusgabe\.sheet: signatures\.signatures$/);
});
test('[Flow sheet·Build] the sheets of the listed instruments of provision are held to the same list; so is what stands in front of the first group', () => {
  const list = (blocks) => (_, modules) => { modules.find((m) => m.roh.inhalt === 'vorsorge-dokumente').roh.eintraege[0].dokAusgabe.sheet = { blocks }; };
  const late = DOCUMENT(), [notice] = late.splice(1, 1);
  late.splice(late.findIndex((b) => b.block === 'signatures'), 0, notice);   // behind the content, in front of the lines
  assert.doesNotThrow(() => build(list(DOCUMENT())));
  assert.throws(() => build(list(DOCUMENT().filter((b) => b.block !== 'box'))), /dokAusgabe\.sheet: box\.hinweis$/);
  assert.throws(() => build(list(late)), /dokAusgabe\.sheet: before the first group box\.hinweis$/);
  // Red proof: without the rule in the core the late notice goes through.
  const source = SOURCE.replace(/\n    "first": \{[^\n]*/, '');
  assert.notEqual(source, SOURCE);
  assert.doesNotThrow(() => build(list(late), source));
});
test('[Flow sheet·Own] a document module may name a sheet of its own; one with free text is rejected as a whole and the common sheet stays', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('own-sheet-probe-2026');
  const texts = (blocks) => {
    const d = V.getData();
    d.logikModule = [ownSheet(blocks)];
    V.setData(d);
    const r = record();
    V.drawDocumentSheet(r.doc, 'own-sheet');
    return r.calls.map((c) => c.text);
  };
  const common = texts(null), at = (list, w) => list.findIndex((t) => t.includes(w));
  assert.deepEqual(texts(DOCUMENT()), common, 'the common sheet, named by the module');
  const other = DOCUMENT();
  other.splice(1, 2, other[2], other[1]);   // the source above the notice
  const moved = texts(other);
  assert.ok(at(common, 'Angabe zur Herkunft') > at(common, V._dokumentWirksamkeitPlain('own-sheet').slice(0, 30)), 'control');
  assert.ok(at(moved, 'Angabe zur Herkunft') < at(moved, V._dokumentWirksamkeitPlain('own-sheet').slice(0, 30)));
  assert.deepEqual([...moved].sort(), [...common].sort(), 'the same words');
  const wrong = {
    'free text as title': (b) => { b[0].title = 'Geprüft vom Amt'; }, 'one word as title': (b) => { b[0].title = 'Geprueft'; }, 'person and title changed over': (b) => { b[0].title = 'person'; b[0].person = 'titel'; },
    'a box to tick': (b) => { b[1].part = '\u2612'; }, 'a list instead of a name': (b) => { b[1].part = ['hinweis']; }, 'an unknown key': (b) => { b[1].text = 'hinweis'; }, 'an unknown block': (b) => { b.push({ block: 'text', part: 'titel' }); },
    'an inherited name': (b) => { b.push({ block: 'constructor' }); }, 'free text in the footer': (b) => { b[b.length - 1].parts.push('Geprüft vom Amt'); }, 'a measure': (b) => { b[2].stage = 12; }, 'a switch as text': (b) => { b[3].skipEmpty = 'ja'; },
    'free text further in': (b) => { b[3].blocks[0].part = 'Geprüft vom Amt'; }, 'groups in groups': (b) => { b[3].blocks.push(copy(b[3])); }, 'nothing': (b) => { b.length = 0; },
    'the notice behind the content': (b) => { b.push(b.splice(1, 1)[0]); }, 'the source behind the content': (b) => { b.push(b.splice(2, 1)[0]); }, 'no header in front': (b) => { b.push(b.shift()); },
  };
  for (const [name, change] of Object.entries(wrong)) {
    const blocks = DOCUMENT();
    change(blocks);
    const checked = V.logikModulPruefen(ownSheet(blocks));
    assert.equal(checked.gueltig, true, name + ': the document itself stays');
    assert.equal('sheet' in checked.logik.dokAusgabe, false, name);
    assert.ok(checked.verworfene.some((x) => x.schluessel === 'dokAusgabe.sheet'), name + ': reported');
    assert.deepEqual(texts(blocks), common, name);
  }
});

/* A row without a value may be a notice (a partial answer, something held back). A description that leaves its block out must not turn it into
   the statement that something is not on file. */
const NOTICE = 'Dies ist eine Teilantwort';
const noticeModel = () => Object.assign(copy(MODELS.answer), { felder: [row('Feld A', 'Angabe A', { herkunftText: 'Quelle A' }), row(NOTICE, '')], abschnitte: [{ titel: 'Gruppe Eins', saetze: [], zeilen: [row(NOTICE + ' innen', '')] }] });
const NOTICE_CASES = { 'the inner blocks': [{ block: 'each', part: 'abschnitte', stage: 'section', blocks: [] }], 'everything': [], 'openRows where nothing is said to be missing': [{ block: 'each', part: 'abschnitte', stage: 'section', openRows: true, blocks: [] }] };
test('[Flow sheet·Loaded] a notice without a value stays a notice when its block is left out, never „not on file“', () => {
  for (const [name, blocks] of Object.entries(NOTICE_CASES)) {
    const V = load({ answer: blocks }), calls = draw(V, 'answer', noticeModel());
    assert.deepEqual(missing(calls, [NOTICE, NOTICE + ' innen']), [], name);
    assert.ok(!calls.some((c) => c.text.includes(V.STRINGS.leerZustand)), name);
  }
  // What the model itself calls empty is still listed as missing.
  const V = load({ answer: [] }), model = noticeModel();
  model.felder[1].wert = V.STRINGS.leerZustand;
  assert.ok(draw(V, 'answer', model).some((c) => c.text.includes(NOTICE)));
});
test('[Flow sheet·Loaded·red proof] with the old rule the notice became a statement about what is missing', () => {
  const change = (t) => { const s = 'if (isRow && v.wert === STRINGS.leerZustand)'; assert.ok(t.includes(s)); return t.replace(s, 'if (isRow && !_sheetHasValue(v))'); };
  const V = load({ answer: [] }, { change });
  assert.ok(draw(V, 'answer', noticeModel()).some((c) => c.text.includes(NOTICE) && c.text.includes(': ')));
});

/* The emergency card (A6, mm). Nothing is ever added to it: a description that is not complete and exact is not used at all; then
   every part of the model stands in the surface for its form, in the order of the model. There is never a card without a mandatory part, and never none. */
const CARD_ROWS = [
  { sektor: 'identity', feld: 'birthDate', label: 'Geburtsdatum', wert: '14.03.1958' },
  { sektor: 'contacts', feld: 'emergencyContacts', label: 'Notfallkontakte', wert: 'Karl Beispiel; Eva Ohne', kontakte: [{ name: 'Karl Beispiel', tel: '030 123456', adresse: 'Beispielweg 1' }, { name: 'Eva Ohne', tel: '' }] },
  { sektor: 'health', feld: 'implantsProsthesesPacemakers', label: 'Implantate', wert: 'Angabe Implantat' }];
function card(V, { rows = CARD_ROWS, qr = 'data:image/png;base64,AA' } = {}) {
  const r = record();
  r.doc.internal.pageSize = { getWidth: () => 105, getHeight: () => 148 };
  r.doc.internal.scaleFactor = 72 / 25.4;
  V.__zusatz.drawCardSheet(r.doc, copy(rows), { name: 'Maria Person', datum: '23.12.2026' }, qr);
  return Object.assign(r.calls, { images: r.images });
}
const cardWords = (V) => ['Maria Person', '14.03.1958', 'Karl Beispiel', '030 123456', 'Beispielweg 1', 'Eva Ohne', V.STRINGS.notfallKarteKeineNummer, 'Angabe Implantat', V.STRINGS.notfallKarteNichtEingetragen,
  V.STRINGS.notfallKarteBand, V.STRINGS.notfallKarteBandUnter, V.STRINGS.notfallKarteStand.replace('{datum}', '23.12.2026'), V.STRINGS.ausgabeErstelltMit.split('{')[0].trim(), V.STRINGS.notfallKarteFuss];
const CARD = () => copy(SHEETS.emergency.eintraege.blocks);
const at = (blocks, kind) => blocks.find((b) => b.block === kind);
const CARD_WRONG = {
  'nothing': (b) => { b.length = 0; }, 'without the numbers': (b) => { b.splice(2, 1); }, 'without the grid': (b) => { b.pop(); }, 'without the band': (b) => { b.shift(); }, 'without the QR': (b) => { delete at(b, 'corner').image; },
  'the corner at the end': (b) => { b.push(b.splice(1, 1)[0]); }, 'a part twice instead of another': (b) => { b[2] = copy(b[3]); }, 'a part twice': (b) => { b.push(copy(b[3])); }, 'an unknown surface': (b) => { b[3].block = 'constructor'; },
  'a part of another form': (b) => { at(b, 'numberList').numbers = 'angaben'; }, 'name in the band': (b) => { at(b, 'band').heading = 'name'; at(b, 'corner').text = 'titel'; }, 'free text': (b) => { at(b, 'band').heading = 'Geprüft vom Amt'; },
  'an inherited name': (b) => { at(b, 'grid').rows = 'toString'; }, 'a list instead of a name': (b) => { at(b, 'grid').rows = ['angaben']; }, 'an unknown key': (b) => { at(b, 'grid').text = 'Geprüft vom Amt'; }, 'no block at all': (b) => { b[3] = null; },
};
const cardBroken = (change) => { const b = CARD(); change(b); return b; };

test('[Emergency card·Loaded] a broken or missing description still gives the whole card, with every mandatory part', () => {
  const V = load(), shipped = card(V);
  assert.deepEqual(missing(shipped, cardWords(V)), []);
  assert.equal(shipped.images.length, 1, 'QR');
  assert.equal(card(V, { qr: null }).images.length, 0, 'no QR without one');
  for (const [name, blocks] of [['no module', null]].concat(Object.entries(CARD_WRONG).map(([n, f]) => [n, cardBroken(f)]))) {
    const calls = card(load({ emergency: blocks }));
    assert.deepEqual([...calls], [...shipped], name);
    assert.deepEqual(calls.images, shipped.images, name);
  }
});
test('[Emergency card·Loaded·red proof] without the check in the core a broken description loses numbers and entries', () => {
  const change = (t) => { const s = '_surfaceBlocks(sheet.description, model.parts) ||'; assert.ok(t.includes(s)); return t.replace(s, '(sheet.description && sheet.description.blocks) ||'); };
  const V = load({ emergency: CARD().slice(0, 2) }, { change });
  const lost = missing(card(V), cardWords(V));
  for (const w of ['030 123456', 'Angabe Implantat', V.STRINGS.notfallKarteNichtEingetragen]) assert.ok(lost.includes(w), w);
});
test('[Emergency card·Loaded] without any module there is a card also without any entry; red proof: without the last fallback there is none', () => {
  const V = load({ emergency: null });
  assert.deepEqual(missing(card(V, { rows: [], qr: null }), ['Maria Person'].concat(cardWords(V).slice(8))), []);
  const change = (t) => { const s = '|| _surfacesByForm(model.parts))'; assert.ok(t.includes(s)); return t.replace(s, '|| [])'); };
  const W = load({ emergency: null }, { change }), lost = missing(card(W), cardWords(W));
  for (const w of ['14.03.1958', '030 123456', 'Angabe Implantat', W.STRINGS.notfallKarteBand]) assert.ok(lost.includes(w), w);
});
test('[Emergency card] another order of the surfaces below the head is a matter of the module: the same words, moved', () => {
  const V = load(), W = load({ emergency: cardBroken((b) => { b.push(b.splice(2, 1)[0]); }) });
  const line = (calls, w) => calls.findIndex((c) => c.text.includes(w));
  assert.ok(line(card(V), '030 123456') < line(card(V), 'Angabe Implantat'));
  assert.ok(line(card(W), '030 123456') > line(card(W), 'Angabe Implantat'));
  const words = (calls) => calls.map((c) => c.text).sort();
  assert.deepEqual(words(card(W)), words(card(V)));
});
test('[Emergency card·Build] the build stops at every broken description, and at a part of the model that has no place', () => {
  for (const [name, f] of Object.entries(CARD_WRONG)) assert.throws(() => build((sheet) => f(sheet('emergency').blocks)), /sheet-emergency.*|Notfallkarte/, name);
  assert.throws(() => build((_, modules) => { modules.splice(modules.findIndex((m) => m.roh.inhalt === 'sheet-emergency'), 1); }), /nicht gebaut/);
  // Held against the parts the card names, not against names in the drawing: a part under another name must be placed, or nothing is built.
  assert.throws(() => buildCard((sheet) => { sheet.parts.neu = sheet.parts.angaben; delete sheet.parts.angaben; }), /nicht genau einmal an passender Stelle: neu, nicht gebaut/);
  assert.doesNotThrow(() => buildCard((sheet, blocks) => { sheet.parts.neu = sheet.parts.angaben; delete sheet.parts.angaben; at(blocks, 'grid').rows = 'neu'; }));
  // Red proof: the stop hangs on the lists in the core; a core that lost one is not built.
  assert.throws(() => build(null, SOURCE.replace('const SHEET_SURFACES = ', 'let SHEET_SURFACES = ')), /SHEET_SURFACES .*nicht lesbar, nicht gebaut/);
});
/* The sheet of the card (module `card`, `sheet`): page, smallest type, footer, and which roles go into which part. */
const buildCard = (change, source) => build((_, modules) => change(modules.find((m) => m.roh.inhalt === 'card').roh.eintraege.sheet, modules.find((m) => m.roh.inhalt === 'sheet-emergency').roh.eintraege.blocks, modules), source);
const CARD_GAPS = {
  'page': (s) => { delete s.page; }, 'no format': (s) => { delete s.format; }, 'an unknown format': (s) => { s.format = 'toString'; }, 'description': (s) => { s.description = 'unknown'; }, 'no parts': (s) => { delete s.parts; }, 'a part less': (s) => { delete s.parts.kontakte; }, 'a form twice': (s) => { s.parts.kurz.form = 'numbers'; },
  'an unknown form': (s) => { s.parts.qr.form = 'toString'; }, 'a heading without its text': (s) => { s.parts.titel.text = 'unknown'; }, 'a part without roles': (s) => { delete s.parts.name.roles; },
  'a role less, so a field of the head has no place': (s) => { s.parts.kurz.roles = ['birthDate']; }, 'a role no field has': (s) => { s.parts.kurz.roles.push('unknown'); },
  'a footer part less': (s) => { s.footer.pop(); }, 'an unknown footer part': (s) => { s.footer[3] = 'imprint'; }, 'a footer part twice': (s) => { s.footer[3] = 'holder'; }, 'the software not first': (s) => { s.footer.reverse(); },
  'a type without its name': (s) => { delete s.sizes.small; }, 'no type at all': (s) => { delete s.sizes; }, 'an unknown use of type': (s) => { s.sizes.huge = 'notfallName'; }, 'a colour without its name': (s) => { delete s.colours.band; },
  'no smallest type': (s) => { delete s.minPt; }, 'text below the floor': (s) => { s.minPt.text = 7.9; }, 'small lines below the floor': (s) => { s.minPt.small = 7; }, 'the footer below the floor': (s) => { s.minPt.footer = 5; },
};
test('[Card sheet·Build] every gap in what the card hands in stops the build; red proof: without the check it goes through', () => {
  assert.doesNotThrow(() => buildCard((s) => { s.minPt.text = 9; s.footer = ['madeWith', 'holder', 'asOf', 'note']; }));
  for (const [name, change] of Object.entries(CARD_GAPS)) assert.throws(() => buildCard(change), /nicht gebaut/, name);
  const low = SOURCE.replace('"small": 7.5, "footer": 5.5 });', '"small": 7.5, "footer": 4 });');
  assert.notEqual(low, SOURCE);
  assert.doesNotThrow(() => buildCard(CARD_GAPS['the footer below the floor'], low), 'red proof: it hangs on the floor in the core');
});
const loadCard = (change, opts = {}) => load({}, Object.assign({}, opts, { change: (text) => (opts.change || ((x) => x))(text.replace(REGION, (_, a, list, e) => a + JSON.stringify(JSON.parse(list).map((m) => {
  if (m.inhalt === 'card') change(m.eintraege.sheet);
  return m;
})) + e)) }));
test('[Card sheet·Loaded] whatever a card that did not come through the build leaves out or lowers, every entry, the whole footer and the floor of the type stay', () => {
  const shipped = load(), words = cardWords(shipped).filter((w) => ![shipped.STRINGS.notfallKarteBand, shipped.STRINGS.notfallKarteBandUnter].includes(w));
  for (const [name, change] of Object.entries(CARD_GAPS)) {
    if (name === 'page') continue;   // without a page no card is drawn at all: see the next test
    const calls = card(loadCard(change));
    assert.deepEqual(missing(calls, words), [], name);
    assert.ok(calls.every((c) => c.size >= 5.5), name);
  }
  const V = loadCard((s) => { s.parts.kurz.roles = ['bloodType']; });
  assert.ok(card(V).some((c) => c.text.includes('14.03.1958')), 'the birth date moves to the rows');
  const lost = loadCard((s) => { s.parts.kurz.roles = ['bloodType']; }, { change: (x) => { const s = "!taken.has(z) &&"; assert.ok(x.includes(s)); return x.replace(s, "!taken.has(z) && cardRowGroup(z) !== 'kopf' &&"); } });
  assert.ok(!card(lost).some((c) => c.text.includes('14.03.1958')), 'red proof: with the old rule it is gone');
});
test('[Card sheet·Loaded] a type the card names no entry for keeps the floor of the core; without the colour of its band no light text stands on white', () => {
  const calls = (change) => card(loadCard((x) => { delete x.sizes; }, { change })), least = (list) => Math.min(...list.map((c) => c.size));
  assert.ok(least(calls()) >= 5.5);
  assert.ok(calls().filter((c) => c.y < 130).every((c) => c.size >= 7.5), 'only the footer is smaller');
  const open = calls((x) => { const s = 'styled ? least(use) : 0'; assert.ok(x.includes(s)); return x.replace(s, '0'); });
  assert.ok(open.some((c) => c.y < 130 && c.size < 7.5), 'red proof: without the floor the type is smaller');
  const inkOfBand = (V) => {
    const r = record(), out = [], text = r.doc.text;
    let ink = '';
    r.doc.internal.pageSize = { getWidth: () => 105, getHeight: () => 148 };
    r.doc.internal.scaleFactor = 72 / 25.4;
    r.doc.setTextColor = (...c) => { ink = c.join(); };
    r.doc.text = (t, ...a) => { if (String(t) === V.STRINGS.notfallKarteBand) out.push(ink); text(t, ...a); };
    V.__zusatz.drawCardSheet(r.doc, copy(CARD_ROWS), { name: 'Maria Person', datum: '23.12.2026' }, null);
    return out.join('|');
  };
  const light = read(VP.ERSCHEINUNGSBILD_AB_WERK_PFAD).pdf.farben.notfallBandText.join(), drop = (x) => { delete x.colours.band; };
  assert.equal(inkOfBand(load()), light);
  assert.notEqual(inkOfBand(loadCard(drop)), light);
  const old = (x) => { const s = "_pdfFarbe(colours.band) ? colours.bandText : 'tinte'"; assert.ok(x.includes(s)); return x.replace(s, 'colours.bandText'); };
  assert.equal(inkOfBand(loadCard(drop, { change: old })), light, 'red proof');
});
test('[Card sheet·Loaded] a module may ask for larger type, never for smaller', () => {
  const tiny = copy(read(VP.ERSCHEINUNGSBILD_AB_WERK_PFAD));
  for (const n of Object.keys(tiny.pdf.groessen)) tiny.pdf.groessen[n] = 3;
  const sizes = (minPt, change) => [...new Set(card(loadCard((s) => { s.minPt = minPt; }, { load: { erscheinungsbildModul: tiny }, change })).map((c) => c.size))].sort((a, b) => a - b);
  assert.equal(sizes({ text: 9, small: 8.5, footer: 6 })[0], 6);
  assert.equal(sizes({ text: 3, small: 3, footer: 3 })[0], 5.5);
  assert.equal(sizes({ text: 3, small: 3, footer: 3 }, (x) => { const s = 'Math.max(SURFACE_MIN_PT[kind], '; assert.ok(x.includes(s)); return x.replace(s, 'Math.max(0, '); })[0], 3, 'red proof');
});
test('[Flow sheet·Recipe] the names of the sheets come from the modules; a sheet the core does not know is there, a missing one stops the build', () => {
  const V = load({}, { change: (text) => text.replace(REGION, (_, a, list, e) => a + JSON.stringify(JSON.parse(list).concat([{ modulTyp: 'inhalt', inhalt: 'sheet-invented', moduleVersion: 1, herkunft: 'probe', eintraege: { blocks: [] } }])) + e) });
  assert.deepEqual(Object.keys(V.__zusatz._SHEETS).sort(), Object.keys(SHEETS).concat('invented').sort());
  for (const id of Object.keys(MANDATORY).concat('emergency')) assert.throws(() => build((_, modules) => { modules.splice(modules.findIndex((m) => m.roh.inhalt === 'sheet-' + id), 1); }), new RegExp('sheet-' + id + '.*nicht gebaut|nicht gebaut: sheet-' + id), id);
  assert.ok(!/inhaltAusModul\('sheet-/.test(SOURCE), 'the core names no module of a sheet');
});
test('[Emergency card·Type size] whatever the appearance module says, no text gets smaller than the card has always had it', () => {
  const tiny = copy(read(VP.ERSCHEINUNGSBILD_AB_WERK_PFAD));
  for (const n of Object.keys(tiny.pdf.groessen)) tiny.pdf.groessen[n] = 3;
  for (const s of Object.values(tiny.pdf.stufen)) s.pt = 3;
  const V = load({}, { load: { erscheinungsbildModul: tiny } }), sizes = new Set(card(V).map((c) => c.size));
  assert.deepEqual([...sizes].sort((a, b) => a - b), [5.5, 7.5, 8]);
  assert.ok(card(V).filter((c) => c.size === 5.5).every((c) => c.y > 130), 'only the footer');
  const off = load({}, { load: { erscheinungsbildModul: tiny }, change: (t) => t.replace('styled ? least(use) : 0', '0') });
  assert.ok(card(off).some((c) => c.size === 3), 'red proof');
});
