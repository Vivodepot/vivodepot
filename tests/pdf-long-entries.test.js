'use strict';
/* Long entries: every function that draws on a sheet asks for room first. Drawn on a page with real line breaks that remembers the ink of everything visible.
   Held for each case: every word once, nothing off the page or in the footer, nothing on top of something else, a signature line right above its text.
   Rot-Beweis: each case has its own: without the one place in the core named in `red` the same entries run over. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const VP = require('../tools/lib/vier-produkte.js');
const { read, copy, SHEETS, load, META, row } = require('./helfer/flow-sheet.js');
const MASSE = read(VP.ERSCHEINUNGSBILD_AB_WERK_PFAD).pdf.masse, A4_MM = [210, 297, 25.4 / 72], A6_MM = [105, 148, 25.4 / 72];
function paper(W = 595, H = 842, unit = 1) {
  const ink = [];
  let pages = 1, page = 1, size = 10;
  const wide = (s) => String(s).length * size * 0.5 * unit;
  const split = (s, w) => String(s == null ? '' : s).split('\n').flatMap((para) => {
    const lines = [''];
    for (const word of para.split(' ')) {
      const last = lines[lines.length - 1];
      if (last && wide(last + ' ' + word) > w) lines.push(word); else lines[lines.length - 1] = last ? last + ' ' + word : word;
    }
    return lines;
  });
  const add = (kind, x1, y1, x2, y2, more) => ink.push(Object.assign({ kind, page, x1, y1, x2, y2 }, more));
  const doc = { internal: { scaleFactor: 1 / unit, pageSize: { getWidth: () => W, getHeight: () => H }, getNumberOfPages: () => pages },
    setFont() {}, setFontSize(n) { size = n; }, setTextColor() {}, setDrawColor() {}, setLineWidth() {}, setFillColor() {}, addImage: (d, f, x, y, w, h) => add('image', x, y, x + w, y + h),
    line: (a, b, c, d) => add('line', a, b, c, d), rect: (x, y, w, h) => add('area', x, y, x + w, y + h), roundedRect: (x, y, w, h) => add('area', x, y, x + w, y + h),
    splitTextToSize: split, getTextWidth: wide, getFontSize: () => size, addPage() { pages += 1; page = pages; }, setPage(p) { page = p; },
    text(t, x, y, o) {
      if (o && o.renderingMode === 'invisible') return;
      for (const s of [].concat(t).filter((v) => String(v).trim())) {
        const w = wide(s), left = o && o.align === 'right' ? x - w : o && o.align === 'center' ? x - w / 2 : x;
        add('text', left, y - 0.73 * size * unit, left + w, y + 0.21 * size * unit, { text: String(s).replace(/\u00a0/g, ' '), y });
      }
    } };
  return { doc, ink, W, H, unit };
}
const many = (word, n, by = ' ') => Array.from({ length: n }, (_, i) => word + i + '.').join(by);
/* What is wrong on the sheet; empty: nothing. `area`: content ends here, and from there on down stand page number and brand (from the lower edge);
   without it the last hairline of each page is that of the footer. */
function wrong(p, words, area) {
  const out = [], near = 0.3 * p.unit, seen = new Map();
  for (const w of p.ink.filter((d) => d.kind === 'text').flatMap((d) => d.text.split(' '))) seen.set(w.replace(/;$/, ''), (seen.get(w.replace(/;$/, '')) || 0) + 1);
  for (const w of words) if (seen.get(w) !== 1) out.push(w + ' stands ' + (seen.get(w) || 0) + ' times');
  for (const n of new Set(p.ink.map((d) => d.page))) {
    const on = p.ink.filter((d) => d.page === n), last = on.map((d) => d.kind).lastIndexOf('line'), low = (d) => (d.kind === 'text' ? d.y : d.y2);
    on.forEach((d, i) => {
      const name = 'page ' + n + ', ' + (d.text || d.kind).slice(0, 20);
      if (d.x1 < -near || d.y1 < -near || d.x2 > p.W + near || d.y2 > p.H + near) out.push(name + ' off the page');
      else if (area ? low(d) > p.H - area[0] + near && low(d) < p.H - area[1] - near : i < last && low(d) > on[last].y1 + near) out.push(name + ' in the footer');
      for (const e of on.slice(i + 1)) {
        if ((d.kind !== 'text' && e.kind !== 'text') || d.x2 <= e.x1 + near || e.x2 <= d.x1 + near || d.y2 <= e.y1 + near || e.y2 <= d.y1 + near) continue;
        const [box, t] = d.kind === 'area' ? [d, e] : [e, d];
        if (box.kind !== 'area' || t.y1 < box.y1 - near || t.y2 > box.y2 + near || t.x1 < box.x1 - near || t.x2 > box.x2 + near) out.push(name + ' and ' + (e.text || e.kind).slice(0, 20) + ' on top of each other');
      }
    });
  }
  return out;
}
// Every label right under a line of its own on the same page, never wider than it, each pair at one height.
function unsigned(p, labels) {
  const out = [], column = (p.W - 2 * MASSE.dokument.rand - MASSE.dokument.unterschriftLuecke) / 2, rules = p.ink.filter((d) => d.kind === 'line' && Math.abs(d.x2 - d.x1 - column) < 1);
  if (rules.length !== labels.length) return ['signature lines: ' + rules.length];
  labels.forEach((label, i) => {
    const rule = rules[i], own = label.split(' ').map((w) => p.ink.find((d) => d.kind === 'text' && d.text.split(' ').includes(w)));
    if (own.some((d) => !d || d.page !== rule.page || d.x1 < rule.x1 - 0.1 || d.x2 > rule.x2 + 0.1) || Math.abs(own[0].y - rule.y1 - MASSE.dokument.unterschriftText) > 0.1) out.push('label ' + i + ' is not under its line');
    if (i % 2 && (rules[i - 1].page !== rule.page || rules[i - 1].y1 !== rule.y1)) out.push('pair ' + i + ' at two heights');
  });
  return out;
}
const DOCUMENT = () => copy(SHEETS.document.eintraege.blocks);
const upTo = (n, step = 1) => Array.from({ length: Math.floor((n - 1) / step) + 1 }, (_, i) => 1 + i * step);
const FULL = { signatures: { lines: ['Ort', 'Unterschrift'] }, zusatz: [] };
const DOCUMENT_END = [MASSE.dokument.unten, MASSE.dokument.seitenzahlUnten], NOTICE_END = [MASSE.widerruf.rand, MASSE.widerruf.markeUnten + 3];
const section = (...sektionen) => ({ titel: 'T', bereiche: [{ titel: 'B', sektionen }] }), filled = (n) => Array.from({ length: n }, (_, i) => row('F', 'Zeile' + i + '.'));
const LABELS = [['Ort', many('Links', 1), many('Mitte', 1)], [many('Ort', 40), 'Rechts'], ['Ort', many('Rechts', 40)], ['Ort', 'Zwei', many('Drei', 40), 'Vier'], [many('Ort', 9), many('Zwei', 30), many('Drei', 20)]];
/* id: the sheet · at: the entries tried · model, meta: what is drawn from each · words: must stand once · end: where the content ends · more: further checks ·
   red: the place in the core and what to put there for the red proof. */
const LONG = {
  'document, notice in its box': { id: 'document', at: upTo(1500, 13), model: (n) => ({ titel: 'T', hinweis: many('Kasten', n), abschnitte: [], ...FULL }), words: (n) => many('Kasten', n), end: DOCUMENT_END,
    red: ['const holds = (y) =>', 'const holds = () => 1e9, before = (y) =>'] },
  'document, notice in its box behind the content': { id: 'document', at: upTo(60), model: (n) => ({ titel: 'T', hinweis: many('Kasten', 60), abschnitte: [{ titel: 'A', zeilen: Array(n).fill('Zeile') }], ...FULL }), words: () => many('Kasten', 60), end: DOCUMENT_END,
    sheets: () => { const b = DOCUMENT(); b.push(b.splice(1, 1)[0]); return { document: b }; }, red: ['const holds = (y) =>', 'const holds = () => 1e9, before = (y) =>'] },
  'document, notice higher than a page': { id: 'document', at: [1500], model: (n) => ({ titel: 'T', hinweis: many('Kasten', n), abschnitte: [], ...FULL }), words: (n) => many('Kasten', n), end: DOCUMENT_END,
    red: ['Math.max(1, Math.min(rest, holds(sheet.y)))', 'rest'] },
  'document, text under a signature line': { id: 'document', at: LABELS.flatMap((lines) => upTo(50).map((n) => ({ lines, n }))), model: ({ lines, n }) => ({ titel: 'T', abschnitte: [{ titel: 'A', zeilen: [many('Zeile', n, '\n')] }], signatures: { lines }, zusatz: [] }),
    words: ({ lines, n }) => lines.join(' ') + ' ' + many('Zeile', n), end: DOCUMENT_END, more: (p, { lines }) => unsigned(p, lines), red: ['doc.splitTextToSize(String(label), column)', '[String(label)]'] },
  'document, room for the whole text under a signature line': { id: 'document', at: LABELS.flatMap((lines) => upTo(50).map((n) => ({ lines, n }))), model: ({ lines, n }) => ({ titel: 'T', abschnitte: [{ titel: 'A', zeilen: [many('Zeile', n, '\n')] }], signatures: { lines }, zusatz: [] }),
    words: ({ lines }) => lines.join(' '), end: DOCUMENT_END, more: (p, { lines }) => unsigned(p, lines), red: ["DO.laenge('unterschriftBedarf', 3) + more", "DO.laenge('unterschriftBedarf', 3)"] },
  'withdrawal, line above the footer': { id: 'withdrawal', page: A4_MM, at: upTo(120).flatMap((n) => [{ n }, { n, qr: 'data:image/png;base64,AA' }]), model: ({ n, qr }) => ({ titel: 'T', rechts: ['x'], zeilen: [row('Feld', 'Angabe')], hinweis: many('Hinweis', n, '\n'), qr }),
    words: ({ n }) => many('Hinweis', n), end: NOTICE_END, red: ["_sheetRoom(sheet, WP.laenge('nachLinie') * pt);", ''] },
  'withdrawal, entries at every filling of the page': { id: 'withdrawal', page: A4_MM, at: upTo(120), model: (n) => ({ titel: 'T', rechts: ['x'], zeilen: filled(n), hinweis: 'Hinweis' }), words: (n) => many('Zeile', n), end: NOTICE_END,
    red: ['_sheetRoom(sheet, C.line);', ''] },
  // The sheet of an answer keeps a fixed room for its footer, enough for two lines; so the footer has no more here.
  'answer, entries and a long sentence at every filling of the page': { id: 'answer', at: upTo(70), meta: () => ({ anlass: '', generierer: '' }), model: (n) => ({ titel: 'T', felder: filled(n), abschnitte: [{ titel: 'A', saetze: [many('Satz', 120)], zeilen: [{ text: 'Punkt.' }] }] }),
    words: (n) => many('Zeile', n) + ' ' + many('Satz', 120) + ' Punkt.', red: ['_sheetRoom(sheet, t.height);', ''] },
  'withdrawal, QR below a long title': { id: 'withdrawal', page: A4_MM, at: upTo(124), model: (n) => ({ titel: many('Titel', n), rechts: ['x'], zeilen: [row('Feld', 'Angabe')], hinweis: 'Hinweis', qr: 'data:image/png;base64,AA' }),
    words: (n) => many('Titel', n), end: NOTICE_END, red: ['_sheetRoom(sheet, size - up);', ''] },
  'card, a single contact': { id: 'card', page: A6_MM, at: [5, 60, 90, 150], model: (n) => ({ rows: [{ sektor: 'contacts', feld: 'emergencyContacts', label: 'Notfallkontakte', wert: 'x', kontakte: [{ name: many('Wort', n), tel: '030 1', adresse: many('Weg', n) }] }], name: 'N' }),
    words: (n) => many('Wort', n) + ' ' + many('Weg', n), red: ['if (height + LABEL > bottom - top) {', 'if (false) {'] },
  'card, name and line of the head': { id: 'card', page: A6_MM, at: [1, 40, 80, 120, 200, 320], model: (n) => ({ rows: [{ sektor: 'identity', feld: 'birthDate', label: 'Geburtsdatum', wert: many('Tag', n) }], name: many('Name', Math.min(n, 20)), qr: n % 80 ? null : 'data:image/png;base64,AA' }),
    words: (n) => many('Tag', n), more: (p, n) => { const text = p.ink.filter((d) => d.text).flatMap((d) => d.text.split(' ')); return many('Name', Math.min(n, 20)).split(' ').filter((w) => !text.includes(w)); }, red: ['l.forEach((t) => { if (y + step > bottom) newPage(); doc.text(', 'l.forEach((t) => { doc.text('] },
  'header, addition to the title': { id: 'depot', at: upTo(90, 4), model: (n) => ({ titel: 'T', titelZusatz: many('Zusatz', n), bereiche: [] }), words: (n) => many('Zusatz', n), red: ['of doc.splitTextToSize(String(t), SB - RAND - x)', 'of [String(t)]'] },
  'header, name of the person': { id: ['depot', 'document'], at: upTo(90, 4), model: (n, id) => (id === 'depot' ? { titel: 'T', titelZusatz: 'Z', bereiche: [] } : { titel: 'T', hinweis: 'Hinweis', abschnitte: [], ...FULL }), meta: (n, id) => ({ person: many('Person', n), ...(id === 'depot' ? { generierer: '' } : {}) }), words: (n) => many('Person', n),
    end: (id) => (id === 'document' ? DOCUMENT_END : null), red: ['of doc.splitTextToSize(String(t), SB - RAND - x)', 'of [String(t)]'] },
  'header, purpose of a situation': { id: 'situation', at: upTo(90, 4), sheets: () => { const b = copy(SHEETS.situation.eintraege.blocks); b[0].person = 'einfuehrung'; return { situation: b }; }, model: (n) => ({ titel: 'T', einfuehrung: many('Zweck', n), bloecke: [] }), words: (n) => many('Zweck', n),
    red: ['of doc.splitTextToSize(String(t), SB - RAND - x)', 'of [String(t)]'] },
  'title of a group': { id: ['depot', 'situation'], at: [1, 12, 40, 80].flatMap((w) => upTo(45, 2).map((n) => ({ w, n }))),
    model: ({ w, n }, id) => (id === 'depot' ? { titel: 'T', bereiche: [{ titel: 'B', sektionen: [{ titel: 'S', zeilen: filled(n) }] }, { titel: many('Titel', w), sektionen: [{ titel: 'S', zeilen: [row('F', 'A')] }] }] } : { titel: 'T', bloecke: [{ titel: 'B', zeilen: filled(n) }, { titel: many('Titel', w), zeilen: [row('F', 'A')] }] }),
    words: ({ w, n }) => many('Titel', w) + ' ' + many('Zeile', n), red: ["splitTextToSize(String(title || ''), sheet.layout.width)", "splitTextToSize(String(title || ''), 1e9)"] },
  'title of a section': { id: 'depot', at: [1, 12, 40, 80].flatMap((w) => upTo(45, 2).map((n) => ({ w, n }))), model: ({ w, n }) => section({ titel: 'S', zeilen: filled(n) }, { titel: many('Titel', w), zeilen: [row('F', 'A')] }),
    words: ({ w, n }) => many('Titel', w) + ' ' + many('Zeile', n), red: ["splitTextToSize(String(title || ''), sheet.layout.width)", "splitTextToSize(String(title || ''), 1e9)"] },
  'row of a table': { id: 'depot', at: [1, 100, 180, 200, 220, 400], model: (n) => section({ titel: 'S', kopf: ['K1', 'K2'], zeilen: [row(null, 'x', { spalten: [many('Zelle', n), 'y'] })] }), words: (n) => many('Zelle', n), red: ['if (r && y + ZEILE > unten)', 'if (false)'] },
  'head of a table': { id: 'depot', at: upTo(70).flatMap((n) => [{ n, head: 'K1' }, { n, head: many('Kopf', 30) }]), model: ({ n, head }) => section({ titel: 'S', zeilen: filled(n) }, { titel: 'U', kopf: [head, 'K2'], zeilen: [row(null, 'x', { spalten: ['Letzte.', 'b'] })] }), words: ({ n }) => many('Zeile', n) + ' Letzte.',
    red: ['if (y + n * ZEILE > unten && y > g.RAND) {', 'if (false) {'] },
};
let plain = null;   // the unchanged core, once for all cases
for (const [name, c] of Object.entries(LONG)) {
  test('[Long entries] ' + name + '; red proof', () => {
    const sheets = c.sheets ? c.sheets() : {};
    const run = (V, id, n) => {
      const p = paper(...(c.page || [])), model = c.model(n, id), end = typeof c.end === 'function' ? c.end(id) : c.end;
      if (id === 'card') V.__zusatz.drawCardSheet(p.doc, model.rows, { name: model.name, datum: '23.12.2026' }, model.qr || null);
      else V.__zusatz.drawFlowSheet(p.doc, id, model, Object.assign(copy(META), c.meta ? c.meta(n, id) : {}));
      return wrong(p, c.words(n, id).split(' '), end).concat(c.more ? c.more(p, n) : []);
    };
    const V = c.sheets ? load(sheets) : (plain = plain || load()), old = load(sheets, { change: (t) => { assert.equal(t.split(c.red[0]).length, 2, 'the place in the core'); return t.replace(c.red[0], () => c.red[1]); } });
    for (const id of [].concat(c.id)) {
      let red = 0;
      for (const n of c.at) {
        assert.deepEqual(run(V, id, n).slice(0, 5), [], id + ' ' + JSON.stringify(n).slice(0, 90));
        if (!red) red = run(old, id, n).length;
      }
      assert.ok(red > 0, id + ': red proof');
    }
  });
}
test('[Long entries] studio, a long line below a code stays as wide as the code, no word is lost; red proof', async () => {
  const { ladeGenerator } = require('./load-generator.js'), vm = require('node:vm');
  const STUDIO_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8');
  const long = Array.from({ length: 30 }, (_, i) => 'Wort' + i).join(' ');
  const run = async (source) => {
    const g = ladeGenerator({ html: source }), drawn = [], Pdf = g.sandbox.window.jspdf.jsPDF;
    Object.defineProperty(g.sandbox.window, 'jspdf', { configurable: true, value: { jsPDF: function (o) {
      const d = new Pdf(o), text = d.text;
      d.text = function (s, x, y, o2) { for (const t of [].concat(s)) if (/Wort/.test(t)) drawn.push([t, d.getTextWidth(t), y]); return text.call(this, s, x, y, o2); };
      return d;
    } } });
    const code = { getModuleCount: () => 21, isDark: () => false };
    await vm.runInContext('studioPdfBauen', g.sandbox)({ titel: 'T', abschnitte: [{ titel: 'A', text: 'S', qrCodes: Array(5).fill({ code, unter: long }) }] });
    return drawn;
  };
  const drawn = await run(STUDIO_SOURCE);
  assert.equal(drawn.map((d) => d[0]).join(' ').split(' ').length, 150);
  assert.ok(drawn.every((d) => d[1] <= 85 && d[2] <= 297), JSON.stringify(drawn[0]));
  const old = STUDIO_SOURCE.replace("doc.splitTextToSize(String((q && q.unter) || ''), SEITE)", "[String((q && q.unter) || '')]");
  assert.notEqual(old, STUDIO_SOURCE);
  assert.ok((await run(old)).some((d) => d[1] > 210));
});
