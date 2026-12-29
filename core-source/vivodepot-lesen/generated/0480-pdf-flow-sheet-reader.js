/* PDF-FLOW-SHEET-LESEN:BEGIN — generierter Bereich (tools/build-pdf-schrift-lesen.js); Quelle: vivodepot.html, Flow sheets: drawing */
/* ── Flow sheets: drawing ── the same in the reading app and the studio (tools/build-pdf-schrift-lesen.js cuts it out of here).
   A layout offers: left, top, width; headerParts and footerParts, the names it knows; bottom(footer), header(sheet, texts), type(role) →
   { height, base, room, whole, before, after } after setting the font; heading(stage); afterEntry, afterEntries. It may offer: columns(taken),
   valueLines(row, width), withColon(label), context(label), table(sheet, head, rows), openNote(sheet), code(sheet, qr), codes(sheet, list), box(sheet, text), signatures(sheet, s), footer(sheet, parts),
   emptyValue, blankLines, afterItem, afterGroup, sheet: a description of its own instead of the common one. */
/* The characters the design may set in front of an entry or between two: dots, strokes, a small filled square. Nothing that reads as a mark or
   an answer (X, 0, +, a tick, an empty square). Build and schema hold the module to this list. */
const PDF_SIGNS = '•·-–—▪';
const SHEET_MIN_PT = ERSCHEINUNGSBILD_REGELN.schriftMindestPt || 0;   // no text on a flow sheet is smaller, whatever the appearance module says (rules of the design)
// Parts of a model that are not meant for paper: identifiers, flags, counters, and the subtitles that the header replaces.
const _SHEET_NOT_FOR_PAPER = Object.freeze(['id', 'leer', 'rowType', 'untertitel', 'einfuehrung', 'fremdesDokument', 'absenzZurueckgehalten',
  'nichtAngeboten', 'missing', 'anlassFehlend', 'anlassZurueckgehalten', 'anlassVertretung']);
const _SHEET_ROW_PARTS = Object.freeze(['label', 'wert', 'eintraege', 'spalten', 'quelle', 'herkunftText', 'whole']);   // a row is drawn whole
const _SHEET_BLOCKS = Object.freeze({ each: _sheetEach, table: _sheetTable, entries: _sheetEntries, paragraph: _sheetParagraph, list: _sheetItems, note: _sheetNote, code: _sheetCode, codes: _sheetCodes, box: _sheetBox });
const _SHEET_ADDITIONS = Object.freeze({ end: _sheetAdd, beforeSignatures: _sheetAdd });   // the same rows; where they go decides _sheetBlocks
// How an appendix is drawn if the description does not name it: whole, with its own signature line.
const _SHEET_APPENDIX = Object.freeze({ block: 'each', part: 'zusatz', stage: 'appendix', skipEmpty: true, blocks: Object.freeze([Object.freeze({ block: 'paragraph', part: 'zeilen', stage: 'value' })]) });
function _sheetText(name, info) { const f = typeof name === 'string' ? _eigenerWert(_SHEET_TEXTS, name) : null; return f ? String(f(info) || '') : ''; }
function _sheetMinimum(doc, sheetId) { doc._pdfMinPt = (_eigenerWert(SHEET_MANDATORY, sheetId) || {}).minPt || SHEET_MIN_PT; }

function _sheetDraw(doc, sheetId, model, info, layout) {
  const blocks = _sheetList((layout.sheet || _eigenerWert(_SHEETS, sheetId) || {}).blocks), rule = _eigenerWert(SHEET_MANDATORY, sheetId) || {}, must = rule.parts || {};
  const footer = _sheetFooter(blocks, must.footer, layout.footerParts);
  const sheet = { doc, layout, y: layout.top, bottom: layout.bottom(footer), info, title: model.titel, alone: false, missing: [].concat(model.missing || []), single: false, rest: [], qr: null, beside: null, saysMissing: !!must.note, signed: rule.additions === 'beforeSignatures', add: _eigenerWert(_SHEET_ADDITIONS, rule.additions) || _sheetAdd };

  // The header is always drawn, so the brand and the line stay even without a description.
  const head = blocks.find((b) => b.block === 'header') || {}, shown = new Set(), texts = new Set();
  const values = (key, name) => {
    if (typeof name !== 'string' || !layout.headerParts.includes(key)) return [];
    if (_eigenerWert(_SHEET_TEXTS, name)) { texts.add(name); return [_sheetText(name, info)]; }
    const v = _eigenerWert(model, name), list = v == null ? [] : Array.isArray(v) && key === 'right' ? v : [v];
    if (!list.length || list.some((x) => x == null || typeof x === 'object')) return [];
    shown.add(name);
    return list.map(String);
  };
  const one = (key) => values(key, head[key])[0] || '';
  layout.header(sheet, { title: one('title'), extra: one('extra'), person: one('person'), right: (Array.isArray(head.right) ? head.right : []).flatMap((n) => values('right', n)), spaceAfter: head.spaceAfter === true });
  for (const name of (must.header || [])) if (!texts.has(name)) sheet.rest.push(..._sheetAsRows(sheet, _sheetText(name, info)));

  _sheetBlocks(sheet, blocks, model, shown);
  sheet.add(sheet);
  if (layout.footer) layout.footer(sheet, footer.parts);
}
// What no block has shown: at the end of the sheet, or in front of the signature lines.
function _sheetAdd(sheet) {
  _sheetBelow(sheet);
  if (sheet.layout.columns) _sheetRows(sheet, sheet.rest, { colon: true }); else _sheetStack(sheet, sheet.rest);
  _sheetNote(sheet, {});
  if (sheet.qr && sheet.layout.code) sheet.layout.code(sheet, sheet.qr);
}
function _sheetList(v) { return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []; }
// The footer parts in the order of the description, then the mandatory ones it leaves out. With additions the footer may be taller than planned.
function _sheetFooter(blocks, mandatory, known) {
  const b = blocks.find((x) => x.block === 'footer') || {}, named = Array.isArray(b.parts) ? b.parts : [];
  const added = (mandatory || []).filter((n) => !named.includes(n));
  return { parts: named.concat(added).filter((n, i, all) => known.includes(n) && all.indexOf(n) === i), grow: b.grow === true || added.length > 0 };
}
function _sheetRoom(sheet, height) { if (sheet.y + height > sheet.bottom) { sheet.doc.addPage(); sheet.y = sheet.layout.top; } }
// What stood beside the QR is done: the next text starts below it and has the full width again.
function _sheetBelow(sheet) {
  if (!sheet.beside) return;
  sheet.y = Math.max(sheet.y, sheet.beside.below());
  sheet.beside = null;
}
// One text over the full width, line by line across the page; `spaced`: a paragraph of its own, with the gap in front of it.
function _sheetWrite(sheet, role, text, spaced) {
  _sheetBelow(sheet);
  const { doc, layout } = sheet, t = layout.type(role);
  if (spaced) sheet.y += t.before || 0;
  if (t.room) _sheetRoom(sheet, t.room);
  const lines = doc.splitTextToSize(String(text == null ? '' : text), layout.width);
  if (t.whole) _sheetRoom(sheet, lines.length * t.height);
  for (const line of lines) {
    _sheetRoom(sheet, t.height);
    doc.text(line, layout.left, sheet.y + (t.base || 0));
    sheet.y += t.height;
  }
  sheet.y += t.after || 0;
}
function _sheetContext(sheet, label) { if (sheet.layout.context) sheet.layout.context(label); }
/* Draws the blocks for one node of the model and sets aside every part none of them showed. A node with signature lines has them last: in
   front of them all its other parts, wherever the description puts them, then what it leaves out. Only an appendix, which has lines of its
   own, may follow, and only if the description says so. */
function _sheetBlocks(sheet, blocks, node, shown, title) {
  const draw = (b) => { const f = _eigenerWert(_SHEET_BLOCKS, b.block); if (f) f(sheet, b, node, shown); };
  const signed = sheet.signed && !!node.signatures, late = [];
  let signatures = false, appendix = !Array.isArray(node.zusatz);
  for (const b of blocks) {
    if (!signed) { draw(b); continue; }
    if (b.block === 'signatures') { signatures = true; continue; }
    const each = b.block === 'each' && b.part === 'zusatz';
    if (each) appendix = true;
    if (each && signatures) late.push(b); else draw(b);
  }
  if (!signed) { _sheetSetAside(sheet, node, shown, null, title); return; }
  _sheetSetAside(sheet, node, new Set([...shown, 'signatures', ...(late.length || !appendix ? ['zusatz'] : [])]), null, title);
  sheet.add(sheet);
  sheet.rest = [];
  // An appendix the description does not name comes after everything else: its own signature line must not stand in front of the document.
  if (!appendix) {
    draw(_SHEET_APPENDIX);
    if (sheet.rest.length) sheet.add(sheet);
    sheet.rest = [];
  }
  sheet.layout.signatures(sheet, node.signatures);
  for (const b of late) draw(b);
}
// `label`: the row the parts belong to; `title`: the group they belong to. Both go with them.
function _sheetSetAside(sheet, node, shown, label, title) {
  const rows = [];
  for (const k of Object.keys(node)) {
    if (shown.has(k) || _SHEET_NOT_FOR_PAPER.includes(k)) continue;
    if (k === 'qr') sheet.qr = node[k]; else if (k === 'qrCodes' && sheet.layout.codes) sheet.layout.codes(sheet, node[k]); else rows.push(..._sheetAsRows(sheet, node[k], label));
  }
  if (rows.length && title) rows.unshift({ label: null, wert: String(title) });
  sheet.rest.push(...rows);
}
/* Any part of a model as plain rows, for the end of the sheet. Only what the model itself calls empty joins the list of what is missing: a
   row that merely has no value may be a notice (a partial answer, something held back) and stands on the sheet with its label. */
function _sheetAsRows(sheet, v, label) {
  if (v == null || v === '' || typeof v === 'boolean') return [];
  if (typeof v !== 'object') return [{ label: label || null, wert: String(v) }];
  if (Array.isArray(v)) return v.flatMap((x) => _sheetAsRows(sheet, x, label));
  const isRow = 'wert' in v;
  if (isRow && v.wert === STRINGS.leerZustand) { sheet.missing.push(String(v.label || '')); return []; }
  if (v.leer) sheet.missing.push(String(v.titel || ''));
  const done = isRow ? _SHEET_ROW_PARTS : v.leer ? ['titel'] : [];
  const other = Object.keys(v).filter((k) => !done.includes(k) && !_SHEET_NOT_FOR_PAPER.includes(k)).flatMap((k) => _sheetAsRows(sheet, v[k], isRow ? v.label : label));
  return isRow ? [v].concat(other) : other;
}
function _sheetHasValue(row) { return !(row.wert === STRINGS.leerZustand || row.wert == null || row.wert === ''); }
function _sheetSource(row) { return row.quelle || row.herkunftText || ''; }
/* One group per item, its title first: the title belongs to the group and is not a block of its own. An item marked empty, and with
   `openRows` a row without a value, goes to the list of what is missing. `openRows` counts only on a sheet that must say what is missing. */
function _sheetEach(sheet, b, node, shown) {
  const items = node[b.part];
  if (!Array.isArray(items) || shown.has(b.part)) return;
  shown.add(b.part);
  for (let item of items) {
    if (!item || typeof item !== 'object') { sheet.rest.push(..._sheetAsRows(sheet, item)); continue; }
    if (item.leer) { sheet.missing.push(String(item.titel || '')); sheet.single = items.length === 1; _sheetSetAside(sheet, item, new Set(['titel']), null, item.titel); continue; }
    if (b.openRows && sheet.saysMissing && Array.isArray(item.zeilen) && item.zeilen.length === _sheetList(item.zeilen).length) {
      const filled = item.zeilen.filter(_sheetHasValue);
      for (const r of item.zeilen) if (!filled.includes(r)) sheet.missing.push(String(r.label || ''));
      if (!filled.length) { _sheetSetAside(sheet, item, new Set(['titel', 'zeilen']), null, item.titel); continue; }
      item = Object.assign({}, item, { zeilen: filled });
    }
    sheet.alone = items.length === 1;
    _sheetTitle(sheet, b, item.titel);
    _sheetBlocks(sheet, _sheetList(b.blocks), item, new Set(['titel']), item.titel);
    sheet.y += sheet.layout.afterGroup || 0;
  }
}
/* `skipEmpty`: no line for an empty title. `skipRepeated`: none for a title that only repeats that of a sheet with a single group.
   Before a title there is room for it and its first lines; `always`: even if the title itself is skipped. */
function _sheetTitle(sheet, b, title) {
  const h = sheet.layout.heading(b.stage), room = () => { if (h.room) _sheetRoom(sheet, h.room); };
  if (h.always) room();
  if ((b.skipEmpty && !title) || (b.skipRepeated && sheet.alone && title === sheet.title)) return;
  if (!h.always) room();
  _sheetContext(sheet, title);
  sheet.y += h.before || 0;
  if (h.oneLine) {   // one line, unless the title is wider than the sheet
    const { height } = sheet.layout.type(h.role);
    sheet.doc.splitTextToSize(String(title || ''), sheet.layout.width).forEach((t, i) => {
      if (i) { sheet.y += height; _sheetRoom(sheet, height); }
      sheet.doc.text(t, sheet.layout.left, sheet.y);
    });
  } else _sheetWrite(sheet, h.role, title);
  sheet.y += h.after || 0;
}
// Only for an item with a head row (`kopf`); otherwise the rows are left to the next block. `spalten` and `wert` say the same.
function _sheetTable(sheet, b, node, shown) {
  const rows = node[b.part];
  if (!sheet.layout.table || shown.has(b.part) || !Array.isArray(node.kopf) || !Array.isArray(rows) || rows.length !== _sheetList(rows).length) return;
  shown.add('kopf').add(b.part);
  sheet.layout.table(sheet, node.kopf, rows);
  for (const r of rows) {
    if (_sheetSource(r) || (r.label && !(Array.isArray(r.spalten) && r.spalten.includes(r.label)))) sheet.rest.push(r);   // label and source stay with their value
    _sheetSetAside(sheet, r, new Set(_SHEET_ROW_PARTS), r.label);
  }
}
function _sheetEntries(sheet, b, node, shown) {
  if (shown.has(b.part) || !Array.isArray(node[b.part])) return;
  shown.add(b.part);
  if (b.stacked || !sheet.layout.columns) _sheetStack(sheet, node[b.part]); else _sheetRows(sheet, node[b.part], b);
  if (b.spaceAfter) sheet.y += sheet.layout.afterEntries;
}
/* Label on the left with the source small below it, value on the right; both columns run line by line and cross the page together. A row
   whose label is null has the full width. A row marked `whole` (an identifier) stays on one line: if it is too wide, its type gets
   smaller, below any smallest size; it is never cut. */
function _sheetRows(sheet, rows, b) {
  const { doc, layout } = sheet, taken = sheet.beside ? sheet.beside.taken : 0, C = layout.columns(taken);
  for (const row of rows) {
    if (!row || typeof row !== 'object') { sheet.rest.push(..._sheetAsRows(sheet, row)); continue; }
    _sheetContext(sheet, row.label);
    const source = _sheetSource(row), wide = row.label === null && !source, x = wide ? layout.left : C.x, width = wide ? layout.width - taken : C.value;
    layout.type('label');
    const left = wide ? [] : doc.splitTextToSize(b.colon && row.label !== null ? layout.withColon(row.label) : String(row.label || ''), C.label).map((t) => ({ t, role: 'label' }));
    if (source) { layout.type('source'); for (const t of doc.splitTextToSize(String(source), C.label)) left.push({ t, role: 'source' }); }
    layout.type('value');
    const right = row.whole ? [String(row.wert == null ? '' : row.wert)] : layout.valueLines(row, width);
    const size = row.whole ? _sheetFit(doc, right[0], width) : null;
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      _sheetRoom(sheet, C.line);
      if (left[i]) { layout.type(left[i].role); doc.text(left[i].t, layout.left, sheet.y); }
      if (right[i]) { layout.type('value'); if (size) doc.setFontSize(size); doc.text(right[i], x, sheet.y); }
      sheet.y += C.line;
    }
    sheet.y += layout.afterEntry;
    if (rows !== sheet.rest) _sheetSetAside(sheet, row, new Set(_SHEET_ROW_PARTS), row.label);
  }
}
function _sheetFit(doc, text, width) {
  if (typeof doc.getFontSize !== 'function' || typeof doc.getTextWidth !== 'function') return null;
  const full = doc.getTextWidth(text);
  return full > width ? doc.getFontSize() * width / full : null;
}
// Label, value and source below one another over the full width.
function _sheetStack(sheet, rows) {
  const { layout } = sheet;
  for (const row of rows) {
    if (!row || typeof row !== 'object') { sheet.rest.push(..._sheetAsRows(sheet, row)); continue; }
    _sheetContext(sheet, row.label);
    if (row.label != null) _sheetWrite(sheet, 'label', row.label);
    if (Array.isArray(row.eintraege) && row.eintraege.length) {
      for (const p of row.eintraege.flat()) _sheetWrite(sheet, 'value', p.label && p.text ? labelled(p.label, p.text) : p.label || p.text || '');
    } else if (layout.emptyValue || (row.wert != null && row.wert !== '')) _sheetWrite(sheet, 'value', row.wert);
    const source = _sheetSource(row);
    if (source) _sheetWrite(sheet, 'source', source);
    sheet.y += layout.afterEntry;
    if (rows !== sheet.rest) _sheetSetAside(sheet, row, new Set(_SHEET_ROW_PARTS), row.label);
  }
}
// A text of the model as a paragraph of its own, a list of texts as one each.
function _sheetParagraph(sheet, b, node, shown) {
  const v = _eigenerWert(node, b.part), list = Array.isArray(v) ? v : [v];
  if (v == null || shown.has(b.part) || list.some((t) => t && typeof t === 'object')) return;
  shown.add(b.part);
  for (const t of list) if (t != null && (t !== '' || (sheet.layout.blankLines && Array.isArray(v)))) _sheetWrite(sheet, b.stage, t, true);
}
// Items with the bullet of the design in front, each with its remark small below.
function _sheetItems(sheet, b, node, shown) {
  if (shown.has(b.part) || !Array.isArray(node[b.part])) return;
  shown.add(b.part);
  for (const item of node[b.part]) {
    if (!item || typeof item !== 'object' || typeof item.text !== 'string') { sheet.rest.push(..._sheetAsRows(sheet, item)); continue; }
    _sheetWrite(sheet, 'value', (sheet.layout.bullet ? sheet.layout.bullet + ' ' : '') + item.text);
    if (item.zusatz) _sheetWrite(sheet, 'source', item.zusatz);
    sheet.y += sheet.layout.afterItem || 0;
    _sheetSetAside(sheet, item, new Set(['text', 'zusatz']), null, item.text);
  }
}
/* The closing sentence with what is missing so far. `single` words the case that the sheet has one group and that one is empty. */
function _sheetNote(sheet, b) {
  if (!sheet.missing.length) return;
  const { info, layout } = sheet;
  if (layout.openNote) layout.openNote(sheet);
  _sheetWrite(sheet, 'note', (sheet.single && _sheetText(b.single, info)) || sentenceEnd(labelled(_sheetText(b.text, info) || _sheetText('withoutEntries', info), listed(sheet.missing))));
  sheet.missing = [];
}
function _sheetCode(sheet, b, node, shown) {
  if (b.part !== 'qr' || !sheet.layout.code) return;
  shown.add(b.part);
  sheet.layout.code(sheet, node.qr);
}
// The codes of an item, each with its line below. An item whose description leaves them out gets them at its end.
function _sheetCodes(sheet, b, node, shown) {
  if (b.part !== 'qrCodes' || shown.has(b.part) || !Array.isArray(node[b.part]) || !sheet.layout.codes) return;
  shown.add(b.part);
  sheet.layout.codes(sheet, node[b.part]);
}
// A text in a box, such as what the document does not do by itself.
function _sheetBox(sheet, b, node, shown) {
  const v = _eigenerWert(node, b.part);
  if (!sheet.layout.box || shown.has(b.part) || typeof v !== 'string') return;
  shown.add(b.part);
  sheet.layout.box(sheet, v);
}
/* ── Flow sheets: end of the drawing ── */
/* PDF-FLOW-SHEET-LESEN:END */
