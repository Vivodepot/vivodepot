
/* ── Flow sheets ──────────────────────────────────────────────────────────────────────────────────────────────────
   What stands where on a flowing sheet comes from a content module (`sheet-<id>`): a list of blocks, each naming the part of the finished
   model it shows. The core only draws. A description consists of names from fixed lists and of switches: no measure and no colour
   (appearance module), no wording (language module), no free text. It never sees the depot and cannot bring code.
   Schema: docs/inhalt-modul/inhalt-modul-schema.json ($defs/sheet). Tests: tests/pdf-flow-sheet.test.js.
   Two parts: what belongs to this app (mandatory parts, texts, measures) here, the drawing below. The reading app has the same drawing. */
/* What must appear, per sheet: `parts` = kind of block → names. The only place that says so. The product build reads this literal (JSON)
   and stops if a module leaves a name out; at runtime the core adds it itself. `additions` names the rule for that (_SHEET_ADDITIONS):
   other sheets need other rules, such as in front of the signature lines, or no additions but the shipped module instead.
   `beforeSignatures`: on a document nothing is added below a signature; what the description leaves out stands in front of the lines.
   `inner`: the blocks inside a group (`each` of this part, at any depth); only the build asks for them, at runtime the drawing shows the rest.
   `first`: blocks that stand in front of the first group: whether a document is signed and has effect is said before its content.
   A sheet of surfaces (SHEET_SURFACES) has a rule of its own: nothing is ever added to it (_surfaceBlocks).
   `minPt`: the smallest type on the sheet, if not SHEET_MIN_PT; the footer of a withdrawal and of a document has always had this size.
   Label and source of an entry are not listed: they belong to the row, and no description can leave them out. */
/* `footerAlso`: names a footer may carry besides the mandatory ones; any other name stops the build. `last`: the group with a signature line of
   its own, after which only the footer comes. */
const SHEET_MANDATORY = _tiefEingefroren({
  "situation": {
    "additions": "end",
    "parts": {
      "header": ["titel", "asOf"], "note": ["missing"], "code": ["qr"],
      "footer": ["author", "liability", "date", "moduleOrigin", "moduleState", "madeWith", "withheld", "pageNumber"]
    },
    "footerAlso": ["occasion", "version"],
    "inner": { "bloecke": { "entries": ["zeilen"] } }
  },
  "depot": {
    "additions": "end",
    "parts": {
      "header": ["titel", "person", "asOf"], "note": ["missing"], "code": ["qr"],
      "footer": ["author", "liability", "date", "moduleOrigin", "moduleState", "madeWith", "withheld", "pageNumber"]
    },
    "footerAlso": ["occasion", "version"],
    "inner": { "bereiche": { "each": ["sektionen"] }, "sektionen": { "table": ["zeilen"], "entries": ["zeilen"] } }
  },
  "answer": {
    "additions": "end",
    "parts": {
      "header": ["titel"], "paragraph": ["stand", "anhang"], "entries": ["kopf", "felder"], "each": ["abschnitte"], "code": ["qr"],
      "footer": ["author", "liability", "date", "moduleOrigin", "moduleState", "madeWith", "withheld", "pageNumber"]
    },
    "footerAlso": ["occasion", "version"],
    "inner": { "abschnitte": { "paragraph": ["saetze"], "list": ["zeilen"] } }
  },
  "withdrawal": {
    "additions": "end",
    "minPt": 7.5,
    "parts": {
      "header": ["titel", "rechts"], "entries": ["zeilen"], "paragraph": ["hinweis"], "code": ["qr"],
      "footer": ["liability", "madeWith"]
    }
  },
  "document": {
    "additions": "beforeSignatures",
    "minPt": 7.5,
    "parts": {
      "header": ["titel", "person", "draftOf"], "box": ["hinweis"], "paragraph": ["herkunftText"], "each": ["abschnitte", "zusatz"],
      "signatures": ["signatures"], "footer": ["documentSource", "liability", "madeWith", "pageNumber"]
    },
    "inner": { "abschnitte": { "paragraph": ["zeilen"] }, "zusatz": { "paragraph": ["zeilen"], "signatures": ["signatures"] } },
    "first": { "header": ["titel"], "box": ["hinweis"], "paragraph": ["herkunftText"] },
    "last": "zusatz"
  }
});
// The descriptions the recipe brings, module `sheet-<name>` → name. Which sheets must be there says the build, from SHEET_MANDATORY and the card.
const _SHEETS = _tiefEingefroren(Object.fromEntries([...new Set(AB_WERK_INHALT_QUELLEN.map((m) => String((m && m.inhalt) || '')).filter((n) => n.startsWith('sheet-')))]
  .map((n) => [n.slice('sheet-'.length), inhaltAusModul(n, 'objekt')])));
// Texts a description can name besides the parts of the model.
const _SHEET_TEXTS = Object.freeze({
  person: (info) => info.person,
  asOf: (info) => String(STRINGS.exportGesamtPdfStand || '') + ' ' + info.datum,   // word and date in one, never the date alone
  draftOf: () => String(STRINGS.dokPdfEntwurfVom || '').replace('{datum}', _datumDeutsch(heuteLokal())),
  purpose: () => STRINGS.situationPdfUnter,
  stillOpen: () => STRINGS.pdfNochOffen,
  withoutEntries: () => STRINGS.pdfOhneAngaben,
  notOnFile: () => STRINGS.leerZustand,
});

/* A description that comes with a document module (`dokAusgabe.sheet`): per block these keys with these names, `true` for a switch. Anything
   else, any free text above all, rejects it as a whole, and the document has the common sheet. docs/logik-modul says the same as a schema. */
const _DOCUMENT_SHEET_WORDS = _tiefEingefroren({
  header: { title: ['titel'], person: ['person'], right: ['draftOf'] },
  box: { part: ['hinweis'] },
  paragraph: { part: ['herkunftText', 'zeilen'], stage: ['note', 'value'] },
  each: { part: ['abschnitte', 'zusatz'], stage: ['section', 'appendix'], skipEmpty: true, blocks: 'blocks' },
  signatures: { part: ['signatures'] },
  footer: { parts: ['documentSource', 'liability', 'madeWith', 'pageNumber'] },
});
const _DOCUMENT_SHEET_LISTS = Object.freeze(['right', 'parts']);
function _sheetDescription(v) {
  const all = (list, f) => Array.isArray(list) && list.length > 0 && list.length <= 20 && list.every(f);
  const block = (b, inner) => {
    const words = b && typeof b === 'object' && !Array.isArray(b) && typeof b.block === 'string' ? _eigenerWert(_DOCUMENT_SHEET_WORDS, b.block) : null;
    if (!words || (inner && b.block !== 'paragraph' && b.block !== 'signatures')) return false;
    if (Object.keys(words).some((k) => k !== 'skipEmpty' && !Object.prototype.hasOwnProperty.call(b, k))) return false;
    return Object.keys(b).every((k) => {
      if (k === 'block') return true;
      const allowed = _eigenerWert(words, k);
      if (allowed === true) return b[k] === true;
      if (allowed === 'blocks') return all(b[k], (x) => block(x, true));
      return Array.isArray(allowed) && (_DOCUMENT_SHEET_LISTS.includes(k) ? all(b[k], (x) => allowed.includes(x)) : allowed.includes(b[k]));
    });
  };
  return v && typeof v === 'object' && Object.keys(v).join() === 'blocks' && all(v.blocks, (b) => block(b, false)) && _sheetFirst(v.blocks) ? JSON.parse(JSON.stringify(v)) : null;
}
// Source („not signed“) and effect of the document stand in front of its content, or the description is not used (SHEET_MANDATORY, `first`).
function _sheetFirst(blocks) {
  const group = blocks.findIndex((b) => b.block === 'each'), front = group < 0 ? blocks : blocks.slice(0, group);
  return Object.entries(SHEET_MANDATORY.document.first).every(([kind, names]) => names.every((n) => front.some((b) => b.block === kind && Object.values(b).includes(n))));
}
function drawFlowSheet(doc, sheetId, model, meta) {
  _pdfDocErgaenzen(doc);
  _sheetMinimum(doc, sheetId);
  const info = Object.assign({}, meta, { fassung: (STRINGS.pdfHerkunftVersion || '').replace('{version}', fassungAnzeige()), hinweise: _sheetWithheld(model, meta || {}) });
  // The sheets with a layout of their own, under their names in SHEET_MANDATORY; every other sheet is an extract.
  const own = { document: () => _sheetDocument(doc, info), withdrawal: () => _sheetNotice(doc), answer: () => _sheetAnswer(doc, info) };
  const layout = (_eigenerWert(own, sheetId) || (() => _sheetExtract(doc, info)))();
  layout.bullet = _pdfSign('listenpunkt');
  if (info.sheet) layout.sheet = info.sheet;
  _sheetDraw(doc, sheetId, model, info, layout);
}
/* What was held back is said, not left silent. `zurueckgehaltenAnzahl` is only set when the person went through the choice; without it
   nothing is claimed about completeness. */
function _sheetWithheld(model, meta) {
  const out = [], n = meta.zurueckgehaltenAnzahl;
  if (typeof n === 'number') {
    out.push(n === 0 ? STRINGS.pdfHerkunftVollstaendig
      : (nachZahl(n, STRINGS.pdfHerkunftTeilauszugEins, STRINGS.pdfHerkunftTeilauszugMehrere) || '').replace('{n}', String(n)));
  }
  const kept = model.anlassZurueckgehalten;   // fields without release, filled or not: the sentence never says that something is on file
  if (kept > 0) out.push((nachZahl(kept, STRINGS.pdfNotReleasedOne, STRINGS.pdfNotReleasedMany) || '').replace('{n}', String(kept)));
  if (model.absenzZurueckgehalten > 0) out.push((STRINGS.ausdruecklichKeineZurueckgehalten || '').replace('{n}', String(model.absenzZurueckgehalten)));
  return out.filter(Boolean);
}
/* A layout gives the drawing below the measures and type of one group of the appearance module (`pdf.masse`), and header, footer and QR as
   that group has them. What it offers: see _sheetDraw. The names of the measures stand here in full, the build looks for them. */
function _sheetPage(doc, margin) {
  const width = doc.internal.pageSize.getWidth(), height = doc.internal.pageSize.getHeight();
  return { SB: width, SH: height, left: margin, top: margin, width: width - 2 * margin,
    context: (label) => { doc._pdfFeldKontext = label || STRINGS.pdfSchriftDeckungFeldUnbekannt; },   // U2-ADR-263
    withColon: _pdfBeschriftung };
}
// The type shared by extract and notice; returns the line height.
function _sheetType(doc, role) {
  if (role === 'label') return pdfStufe(doc, 'beschriftung');
  if (role === 'value') return pdfStufe(doc, 'wert');
  if (role === 'gruppe') return pdfStufe(doc, 'gruppe');
  if (role === 'untergruppe' || role === 'section') return pdfStufe(doc, 'untergruppe');
  if (role === 'footer') return pdfStufe(doc, 'fuss');
  if (role !== 'source') return pdfStufe(doc, 'neben');
  const height = pdfStufe(doc, 'beschriftung');
  _pdfGrad(doc, 'fuss'); _pdfTextFarbe(doc, 'tinte3');
  return height;
}
// Situation sheet, depot and its parts.
function _sheetExtract(doc, info) {
  const AU = _pdfBlattMasse(doc, 'auszug'), page = _sheetPage(doc, AU.laenge('rand', 2)), { SB, SH, left } = page;
  return Object.assign(page, {
    headerParts: ['title', 'extra', 'person', 'right'], footerParts: PDF_FOOTER_PARTS,
    bottom(footer) {
      const room = () => _pdfFussRaum(doc, info, SB, left, footer.parts);
      return SH - (footer.grow ? Math.max(AU.luft('fuss'), room()) : AU.hat('fuss') ? AU.laenge('fuss') : room());
    },
    header(sheet, k) {
      page.context(STRINGS.pdfSchriftDeckungFeldTitel);
      sheet.y = pdfKopfZeichnen(doc, { titel: k.title, zusatz: k.extra, person: k.person, RAND: left, y: page.top, rechts: k.right }) + (k.spaceAfter ? AU.luft('nachKopf') : 0);
    },
    type: (role) => ({ height: _sheetType(doc, role) }),
    heading: (stage) => (stage === 'gruppe'
      ? { role: stage, oneLine: true, room: AU.laenge('gruppeBedarf', 3), before: AU.luft('vorGruppe'), after: AU.laenge('nachGruppe') }
      : { role: stage, oneLine: true, always: true, room: AU.laenge('sektionBedarf', 2), before: AU.luft('vorSektion'), after: AU.laenge('nachSektion') }),
    columns() {
      const label = Math.round(page.width * AU.anteil('beschriftung')), x = left + label + AU.laenge('spaltenAbstand');
      return { line: AU.laenge('zeile'), label, x, value: SB - left - x };
    },
    valueLines: (row, width) => _sheetValueLines(doc, row, width),
    afterEntry: AU.luft('nachAngabe'), afterEntries: AU.luft('nachSektionsende'),
    table(sheet, head, rows) {
      sheet.y = _pdfTabelleZeichnen(doc, { kopf: head, zeilen: rows }, { RAND: left, SB, SH, FUSS: SH - sheet.bottom, y: sheet.y }) + AU.luft('nachTabelle');
    },
    openNote(sheet) {
      _sheetRoom(sheet, AU.laenge('schlussBedarf', 2));
      sheet.y += AU.luft('vorLinie');
      _pdfStrich(doc, 'linieZart', 'haar'); doc.line(left, sheet.y, SB - left, sheet.y);
      sheet.y += AU.laenge('nachLinie');
    },
    code: (sheet, qr) => { sheet.y = pdfQrBlockZeichnen(doc, qr, left, sheet.y, SB, sheet.bottom); },
    footer: (sheet, parts) => pdfFussZeichnen(doc, info, SB, SH, left, parts),
  });
}
// A repeating group (`eintraege`) is a block per entry, one line per part, an empty line between.
function _sheetValueLines(doc, row, width) {
  const lines = [];
  if (Array.isArray(row.eintraege) && row.eintraege.length) {
    row.eintraege.forEach((parts, n) => {
      if (n > 0) lines.push('');
      for (const p of parts) {
        const name = p.label ? _pdfUnterBeschriftung(row.label, p.label) : '';
        lines.push(...pdfWertZeilen(doc, String((name ? (p.text ? (_labelClosed(name) ? textFolge(name, p.text) : labelled(name, p.text)) : name) : p.text) || ''), width));
      }
    });
  } else {
    for (const piece of _groupsApart(row.wert)) lines.push(...pdfWertZeilen(doc, piece, width));
  }
  return lines;
}
// The answer to a request, and the person's copy of it.
function _sheetAnswer(doc, info) {
  const AN = _pdfBlattMasse(doc, 'antwort'), page = _sheetPage(doc, AN.laenge('rand', 2)), { SB, SH, left } = page;
  return Object.assign(page, {
    headerParts: ['title'], footerParts: PDF_FOOTER_PARTS,
    bottom(footer) {
      const room = () => _pdfFussRaum(doc, info, SB, left, footer.parts);
      return SH - (footer.grow ? Math.max(AN.luft('fuss'), room()) : AN.hat('fuss') ? AN.laenge('fuss') : room());
    },
    header(sheet, k) {
      page.context(STRINGS.pdfSchriftDeckungFeldTitel);
      sheet.y += pdfMarkeKopfZeichnen(doc, left, sheet.y);
      _sheetWrite(sheet, 'title', k.title);
      _pdfStrich(doc, _pdfSekundaerRgb('wortmarke'), 'kopf'); doc.line(left, sheet.y, SB - left, sheet.y);
      sheet.y += AN.laenge('nachLinie');
    },
    type(role) {
      const heading = role === 'title' || role === 'section', small = role === 'small' || role === 'source';
      const sentence = role === 'muted' || role === 'sentence' || role === 'note';
      doc.setFont(_PDF_MARKE_SCHRIFT, heading || role === 'label' ? 'bold' : 'normal');
      const pt = (role === 'title' ? _pdfGrad(doc, 'antwortTitel') : heading ? _pdfGrad(doc, 'antwortAbschnitt')
        : small ? _pdfGrad(doc, 'antwortKlein') : sentence ? _pdfGrad(doc, 'antwortSatz') : _pdfGrad(doc, 'antwortText')) || 0;
      if (heading) _pdfTextFarbe(doc, _pdfPrimaerRgb('antwortTitel')); else if (small || role === 'muted') _pdfTextFarbe(doc, 'grau'); else _pdfTextFarbe(doc, 'text');
      if (role === 'title') return { height: AN.laenge('titelZeile', 2) };
      return { height: pt + AN.laenge('zeilenLuft'), room: pt + AN.luft('zeileUnten'), before: role === 'small' ? AN.luft('vorAnhang') : 0,
        after: role === 'muted' ? AN.luft('nachStand') : sentence ? AN.luft('nachSatz') : 0 };
    },
    heading: () => ({ role: 'section', before: AN.luft('vorAbschnitt'), after: AN.luft('nachAbschnitt') }),
    emptyValue: true, afterEntry: AN.luft('nachAngabe'), afterEntries: AN.luft('vorFelder'), afterItem: AN.luft('nachZeile'),
    code: (sheet, qr) => { sheet.y = pdfQrBlockZeichnen(doc, qr, left, sheet.y, SB, sheet.bottom); },
    footer: (sheet, parts) => pdfFussZeichnen(doc, info, SB, SH, left, parts),
  });
}
/* A withdrawal and the other short declarations of the person, in mm: the QR beside the entries, the liability sentence below the note
   (U2-ADR-025), under it the software (U2-ADR-400). The brand of an institution only stands small in the bottom margin, never in the header. */
function _sheetNotice(doc) {
  const WI = _pdfBlattMasse(doc, 'widerruf'), WP = _pdfBlattMasse(doc, 'widerrufZeilen', true);   // sheet in mm, lines and their gaps in pt
  const pt = _pdfPt(doc), page = _sheetPage(doc, WI.laenge('rand', 2)), { SB, SH, left } = page;
  return Object.assign(page, {
    headerParts: ['title', 'extra', 'person', 'right'], footerParts: ['liability', 'madeWith'],
    bottom: () => SH - left,
    header(sheet, k) { sheet.y = pdfKopfZeichnen(doc, { titel: k.title, zusatz: k.extra, person: k.person, RAND: left, y: page.top, marke: false, rechts: k.right }); },
    type(role) {
      const height = _sheetType(doc, role);
      return ['label', 'value', 'source', 'section', 'gruppe', 'untergruppe'].includes(role) ? { height }
        : { height, whole: true, before: WP.laenge('vorHinweis') * pt, after: WP.luft('nachAbsatz') * pt };
    },
    heading: (stage) => ({ role: stage }),
    columns(taken) {
      const width = page.width - taken, label = Math.max(WI.luft('beschriftungMindest'), Math.round(width * WI.anteil('beschriftung')));
      const x = left + label + WI.laenge('spaltenAbstand');
      return { line: WP.laenge('zeile') * pt, label, x, value: Math.max(WI.block('wertMindest'), left + width - x) };
    },
    valueLines: (row, width) => (Array.isArray(row.eintraege) ? _sheetValueLines(doc, row, width) : doc.splitTextToSize(String(row.wert == null ? '' : row.wert), width)),
    afterEntry: WP.luft('nachAngabe') * pt, afterEntries: 0,
    code(sheet, image) {
      if (!image) return;
      const size = WI.block('qr'), up = WI.luft('qrHoch'), gap = WI.laenge('nachQr');
      _sheetRoom(sheet, size - up);
      const at = _pdfSeitenZahl(doc), below = sheet.y - up + size + gap;
      try { doc.addImage(image, 'PNG', SB - left - size, sheet.y - up, size, size); } catch (e) {}
      sheet.beside = { taken: size + WI.laenge('qrAbstand'), below: () => (_pdfSeitenZahl(doc) === at ? below : 0) };
    },
    footer(sheet, parts) {
      _sheetBelow(sheet);
      sheet.y += WP.luft('vorLinie') * pt;
      _sheetRoom(sheet, WP.laenge('nachLinie') * pt);
      _pdfStrich(doc, 'linieZart', 'haar'); doc.line(left, sheet.y, SB - left, sheet.y);
      sheet.y += WP.laenge('nachLinie') * pt;
      for (const name of parts) {
        if (name === 'liability') _sheetWrite(sheet, 'footer', _dokFussHaftungMitMarke());
        if (name === 'madeWith') _sheetWrite(sheet, 'footer', _ausgabeErstelltMit());
      }
      doc._pdfMinPt = 0;   // the brand is no information, it keeps its own size
      pdfMarkeFussAufAllenSeiten(doc, left, WI.laenge('markeUnten'), 'mm');
    },
  });
}

/* A document, in pt. Zielbild S6, Regel 8: der Wortlaut bleibt unverändert, nur der Rahmen ist gestaltet — Kopf mit Titel und Person, der
   Hinweis zur Wirksamkeit als Kasten, Unterschriftslinien mit Platz, der Fuß mit der Quelle. */
function _sheetDocument(doc, info) {
  const DO = _pdfBlattMasse(doc, 'dokument'), page = _sheetPage(doc, DO.laenge('rand', 2)), { SB, SH, left, width } = page;
  const after = { value: () => DO.luft('nachZeile'), footer: () => DO.luft('nachFuss'), note: () => DO.luft('nachHerkunft'), signatureNote: () => DO.luft('nachErsatz') };
  return Object.assign(page, {
    headerParts: ['title', 'extra', 'person', 'right'], footerParts: ['documentSource', 'liability', 'madeWith', 'pageNumber'],
    bottom: () => SH - DO.laenge('unten', 3),
    header(sheet, k) {
      page.context(k.title);
      sheet.y = pdfKopfZeichnen(doc, { titel: k.title, zusatz: k.extra, person: k.person, RAND: left, y: page.top, marke: false, rechts: k.right });
    },
    type: (role) => ({ height: _sheetType(doc, role), after: Object.prototype.hasOwnProperty.call(after, role) ? after[role]() : 0 }),
    heading: (stage) => ({ role: 'gruppe', before: stage === 'appendix' ? DO.luft('vorAnhang') : DO.luft('vorTitel'), after: DO.luft('nachTitel') }),
    blankLines: true, afterEntry: 0, afterEntries: 0,
    box(sheet, text) {
      pdfStufe(doc, 'neben'); _pdfGrad(doc, 'zusatz'); _pdfTextFarbe(doc, 'tinte');
      const lines = doc.splitTextToSize(text, width - DO.laenge('kastenEinzug', 2));
      const line = DO.laenge('kastenZeile'), up = DO.luft('kastenHoch'), air = DO.laenge('kastenLuft'), x = left + DO.luft('kastenStrich');
      // The box stays whole if a fresh page can hold it; otherwise it goes on over the pages, line by line.
      const holds = (y) => Math.floor((sheet.bottom - y + up - air) / line);
      for (let from = 0; from < lines.length;) {
        const rest = lines.length - from;
        if (holds(sheet.y) < rest && sheet.y > page.top && (holds(page.top) >= rest || holds(sheet.y) < 1)) { doc.addPage(); sheet.y = page.top; }
        const part = lines.slice(from, from + Math.max(1, Math.min(rest, holds(sheet.y)))), top = sheet.y - up, height = part.length * line + air;
        _pdfFlaeche(doc, 'kasten', (d) => d.rect(left, top, width, height, 'F'));
        _pdfStrich(doc, _pdfLinienfarbe(), 'kasten'); doc.line(x, top, x, top + height);
        part.forEach((t, i) => doc.text(t, left + DO.laenge('kastenText'), sheet.y + DO.laenge('kastenGrundlinie') + i * line));
        sheet.y += height + DO.laenge('nachKasten');
        from += part.length;
      }
    },
    // Unterschriftslinien nebeneinander, die Beschriftung darunter, mit Platz zum Schreiben darüber.
    signatures(sheet, s) {
      const gap = DO.laenge('unterschriftLuecke'), column = (width - gap) / 2;
      for (let i = 0; i < s.lines.length; i += 2) {
        const step = pdfStufe(doc, 'beschriftung'); _pdfGrad(doc, 'klein');
        const labels = s.lines.slice(i, i + 2).map((label) => doc.splitTextToSize(String(label), column)), more = (Math.max(...labels.map((l) => l.length)) - 1) * step;
        _sheetRoom(sheet, DO.laenge('unterschriftBedarf', 3) + more);
        sheet.y += DO.laenge('schreibraum', 2);
        _pdfStrich(doc, 'tinte', 'unterschrift');
        labels.forEach((label, j) => {
          const x = left + j * (column + gap);
          doc.line(x, sheet.y, x + column, sheet.y);
          label.forEach((t, n) => doc.text(t, x, sheet.y + DO.laenge('unterschriftText') + n * step));
        });
        sheet.y += DO.laenge('nachUnterschrift', 2) + more;
      }
      if (s.note) _sheetWrite(sheet, 'signatureNote', s.note);
    },
    // Der benannte Dokument-Fuß (_dokFussSegmente), dieselben Segmente wie in dokumentHTML, danach die Software (U2-ADR-400 Nachtrag 18.10.2026).
    footer(sheet, parts) {
      sheet.y += DO.luft('vorFuss');
      _sheetRoom(sheet, DO.laenge('fussBedarf', 2));
      _pdfStrich(doc, 'linieZart', 'haar'); doc.line(left, sheet.y, SB - left, sheet.y);
      sheet.y += DO.laenge('nachFussLinie');
      const liability = _dokFussHaftungMitMarke();
      for (const name of parts) {
        if (name === 'documentSource') for (const t of info.segments || []) if (t !== liability) _sheetWrite(sheet, 'footer', t);
        if (name === 'liability') _sheetWrite(sheet, 'footer', liability);
        if (name === 'madeWith') _sheetWrite(sheet, 'footer', _ausgabeErstelltMit());
      }
      if (parts.includes('pageNumber')) {
        const pages = _pdfSeitenZahl(doc);
        for (let p = 1; p <= pages; p++) {
          doc.setPage(p); pdfStufe(doc, 'fuss');
          doc.text(pdfSeiteText(p, pages), SB - left, SH - DO.laenge('seitenzahlUnten', 2), { align: 'right' });
        }
      }
      // Erklärung der Bürgerin: die Marke einer Einrichtung nur klein im unteren Rand, nie im Kopf (v896).
      doc._pdfMinPt = 0;
      pdfMarkeFussAufAllenSeiten(doc, left, DO.laenge('markeUnten'), 'pt');
    },
  });
}

/* ── Sheet of surfaces (mm) ──
   Zielbild S6, Regel 9. The core knows surfaces by their form; which part of the model stands in which, and the order below the head, is said
   by the description. Nothing is ever added to such a sheet: a description that is incomplete or wrong is not used at all, then
   every part of the model stands in the surface for its form. Fixed here: the image in the upper right corner with text beside it, a number visibly beside its text, an empty
   mandatory entry said to be so, the sentence on incomplete contents, and the footer with software, note, holder and date. Handed in: page, smallest type, order
   of the footer (`sheet`), and the finished model with its texts. */
/* Surface → the forms it takes, one part each. `top`: each once, in this order, at the head of the first page. `flow`: below, any order.
   band: a coloured strip; corner: text beside an image; numberList: text with a large number; grid: label and value. JSON, the build reads it. */
const SHEET_SURFACES = _tiefEingefroren({
  "top": { "band": ["heading", "caption"], "corner": ["text", "pairs", "image"] },
  "flow": { "numberList": ["numbers"], "grid": ["rows"] }
});
// The blocks of a description, or null: every part of the model exactly once, each in a surface that takes its form, and nothing else.
function _surfaceBlocks(sheet, parts) {
  const blocks = sheet && typeof sheet === 'object' && Object.keys(sheet).length === 1 ? sheet.blocks : null;
  const top = Object.keys(SHEET_SURFACES.top), used = [];
  if (!Array.isArray(blocks) || blocks.length < top.length) return null;
  const good = blocks.every((b, i) => {
    const forms = b && typeof b === 'object' && typeof b.block === 'string' ? _eigenerWert(i < top.length ? SHEET_SURFACES.top : SHEET_SURFACES.flow, b.block) : null;
    return !!forms && (i >= top.length || top[i] === b.block) && Object.keys(b).length === forms.length + 1 && forms.every((form) => {
      const part = typeof b[form] === 'string' ? _eigenerWert(parts, b[form]) : null;
      return !!part && part.form === form && used.push(b[form]) > 0;
    });
  });
  return good && new Set(used).size === used.length && used.length === Object.keys(parts).length ? blocks : null;
}
// Without a valid description there must be a sheet all the same: each part in the surface for its form, in the order of the model.
function _surfacesByForm(parts) {
  const { top, flow } = SHEET_SURFACES, names = Object.keys(parts), topForms = Object.values(top).flat();
  return Object.keys(top).map((block) => Object.fromEntries([['block', block]].concat(top[block].map((form) => [form, names.find((n) => parts[n].form === form)]))))
    .concat(names.filter((n) => !topForms.includes(parts[n].form)).map((n) => ({ block: Object.keys(flow).find((s) => flow[s].includes(parts[n].form)), [parts[n].form]: n })));
}
/* No type is smaller than this, whatever a module says: the text, the small lines (labels, below a number, no number), the footer. A module may
   ask for more. JSON, the build reads it. */
const SURFACE_MIN_PT = _tiefEingefroren({ "text": 8, "small": 7.5, "footer": 5.5 });
/* The footer, every part of it mandatory. First the software, never the partner's mark (U2-ADR-400, Nachtrag 18.10.2026); a list that is not complete or
   does not start with it is not used. */
const SURFACE_FOOTER = _tiefEingefroren(["madeWith", "note", "holder", "asOf"]);
function _surfaceFooter(names) {
  return Array.isArray(names) && names.length === SURFACE_FOOTER.length && names[0] === SURFACE_FOOTER[0] && SURFACE_FOOTER.every((n) => names.includes(n)) ? names : SURFACE_FOOTER;
}
/* The type and the colours the drawing asks for, by their use. The sheet names for each the entry of the appearance (`pdf.groessen`, `pdf.farben`). JSON, the
   build asks for all of them. */
const SURFACE_STYLE = _tiefEingefroren({
  "sizes": ["heading", "caption", "title", "value", "number", "small", "footer"],
  "colours": ["band", "bandText", "area"]
});
function _sheetSurfaces(doc, model, sheet) {
  _pdfDocErgaenzen(doc);
  const SB = doc.internal.pageSize.getWidth(), SH = doc.internal.pageSize.getHeight();
  const NK = _pdfBlattMasse(doc, sheet.page), left = NK.laenge('rand', 2), right = SB - left, width = SB - 2 * left;
  /* Without an appearance the plain size of the sheet stays. With one, no type falls below the floor, even if the sheet names no entry for it or the
     appearance has none. */
  const styled = typeof ERSCHEINUNGSBILD !== 'undefined' && !!ERSCHEINUNGSBILD && !!ERSCHEINUNGSBILD.pdf, sizes = sheet.sizes || {}, colours = sheet.colours || {};
  const least = (use) => { const kind = Object.prototype.hasOwnProperty.call(SURFACE_MIN_PT, use) ? use : 'text'; return Math.max(SURFACE_MIN_PT[kind], Number((sheet.minPt || {})[kind]) || 0); };
  const size = (use) => { doc._pdfMinPt = styled ? least(use) : 0; _pdfGrad(doc, _eigenerWert(sizes, use)); };
  const type = (use, colour, bold) => { doc.setFont(_PDF_MARKE_SCHRIFT, bold ? 'bold' : 'normal'); size(use); if (colour) _pdfTextFarbe(doc, colour); };
  const measured = typeof doc.getTextWidth === 'function';
  const context = (label) => { doc._pdfFeldKontext = label || STRINGS.pdfSchriftDeckungFeldUnbekannt; };   // U2-ADR-263
  const groupSign = listedGroups(['', '']).trim();
  /* The footer is known BEFORE the content, its height says where the content breaks (K3: the card stays one page, the type does not get
     smaller). No liability line C on the card, but its date (U2-ADR-025, Nachtrag 01.11.2026). The holder's name only breaks if it is wider
     than the sheet; word and date stay together. */
  type('footer');
  const DOT = _pdfSign('trenner'), BETWEEN_TWO = DOT ? '  ' + DOT + '  ' : '  ';
  const together = (s) => s.replace(/ /g, '\u00a0');
  const holder = String(model.holder || ''), unbroken = measured && doc.getTextWidth(together(holder)) > width ? holder : together(holder);
  const footerTexts = { madeWith: _ausgabeErstelltMit(), note: model.texts.note, holder: unbroken, asOf: together(model.texts.asOf) };
  const footer = doc.splitTextToSize(_surfaceFooter(sheet.footer).map((n) => footerTexts[n]).filter(Boolean).join(BETWEEN_TWO), width);
  const FOOTER_LINE = NK.laenge('fussZeile');
  const bottom = SH - (left + NK.laenge('fussLuft') + (footer.length - 1) * FOOTER_LINE);
  const top = left + NK.luft('seitenKopf'), LINE = NK.laenge('zeile');   // LINE: a line of names, contacts and head
  const bandHeight = NK.laenge('band', 3);
  let y = 0, group = null;
  const newPage = () => { doc.addPage(); y = top; };
  const room = (height) => { if (y + height > bottom) newPage(); };
  const hairline = (at) => { _pdfStrich(doc, 'linieZart', 'haar'); doc.line(left, at, right, at); };

  /* A list with large numbers: the text on the left, its number large and unbroken on the right, a smaller line below. Without a number the
     right side says so in grey, so nobody suspects a missing line. Each item has lines of its own, set apart from the next by space and a
     hairline: a number visibly belongs to its text only. */
  const numberList = (label, list) => {
    context(label);
    const widthOf = (t) => (measured ? doc.getTextWidth(t) : String(t).length * NK.laenge('zeichenBreite'));
    const noNumber = model.texts.noNumber;
    const items = list.map((k, i) => {
      if (k.number) type('number', null, true); else type('small');
      const taken = measured ? doc.getTextWidth(k.number || noNumber) : 0;
      type('value');
      const text = doc.splitTextToSize(String(k.text || ''), width - (taken ? taken + NK.laenge('nummerAbstand') : 0));
      size('small');
      const below = k.below ? doc.splitTextToSize(String(k.below), width) : [];
      return { number: k.number || '', taken, text, below, hasBelow: !!k.below, more: i < list.length - 1 };
    });
    const BELOW_LINE = NK.laenge('adresseZeile'), AFTER = NK.luft('personNach'), BETWEEN = NK.laenge('trennung');
    const heightOf = (p) => Math.max(1, p.text.length) * LINE + p.below.length * BELOW_LINE + AFTER;
    const height = items.reduce((s, p) => s + heightOf(p), 0) + (items.length - 1) * BETWEEN + NK.luft('flaecheNach');
    // The label stands above the area: a stranger sees what the numbers are for.
    const LABEL = NK.laenge('titelHoehe');
    // A list higher than a page is drawn in parts, each under its label; a single item of that height as a plain entry, line by line.
    if (height + LABEL > bottom - top) {
      if (list.length > 1) { const half = Math.ceil(list.length / 2); numberList(label, list.slice(0, half)); numberList(label, list.slice(half)); }
      else entry({ label, wert: listedGroups([list[0].text, list[0].number || noNumber, list[0].below].filter(Boolean)) });
      return;
    }
    room(height + LABEL);
    type('small', 'tinte2');
    doc.text(label, left, y + NK.luft('titelTiefer'));
    y += LABEL;
    // The text shares the left edge of the other entries; the area reaches beyond it (01.11.2026).
    const over = NK.luft('flaecheUeber'), radius = NK.luft('flaecheRadius');
    _pdfFlaeche(doc, colours.area, (d) => d.roundedRect(left - over, y - NK.luft('flaecheOben'), width + 2 * over, height, radius, radius, 'F'));
    const lower = NK.luft('nummerTiefer'), gap = NK.luft('zeichenAbstand');
    /* The separators are in the text layer only (rendering mode 3), in the order text, number, line below: who reads the card as text or has it
       read aloud gets the same entries as on the sheet. */
    const separator = (t, x, at, align) => { if (!t) return; type('value', 'tinte3'); doc.text(t, x, at, Object.assign(align ? { align } : {}, { renderingMode: 'invisible' })); };
    let at = y + NK.laenge('personOben');
    for (const p of items) {
      type('value', 'tinte');
      p.text.forEach((t, i) => doc.text(t, left, at + i * LINE));
      const textEnd = left + (p.text.length ? widthOf(p.text[p.text.length - 1]) : 0), textAt = at + (Math.max(1, p.text.length) - 1) * LINE;
      if (p.number) {
        const semicolon = p.more && !p.hasBelow, numberRight = right - (semicolon ? NK.luft('semikolonPlatz') : 0);
        separator(DOT, numberRight - p.taken - NK.luft('punktAbstand'), at + lower);
        type('number', 'tinte', true);
        doc.text(p.number, numberRight, at + lower, { align: 'right' });
        if (semicolon) separator(groupSign, right, at + lower, 'right');
      } else {
        type('small', 'tinte3');
        doc.text(noNumber, right, at, { align: 'right' });
        if (p.hasBelow) separator(DOT, textEnd + NK.luft('punktNachName'), textAt);
        else if (p.more && p.text.length) separator(groupSign, textEnd + gap, textAt);
      }
      if (p.below.length) {
        const line = (i) => at + Math.max(1, p.text.length) * LINE - NK.luft('adresseHoeher') + i * BELOW_LINE;
        separator(DOT, left - NK.luft('punktVorAdresse'), line(0));
        type('small', 'tinte2');
        p.below.forEach((t, i) => doc.text(t, left, line(i)));
        if (p.more) separator(groupSign, left + widthOf(p.below[p.below.length - 1]) + gap, line(p.below.length - 1));
      }
      at += heightOf(p);
      if (p.more) { hairline(at - NK.luft('trennlinieHoch') + BETWEEN / 2); at += BETWEEN; }
    }
    y += height + NK.laenge('nachPersonen');
  };
  /* One entry, label on the left, value on the right. It stays together if a fresh page can hold it; page and height of each line are fixed
     first, then the label is written, then the value, so the text of the page reads entry by entry. */
  const entry = (row) => {
    const label = Math.round(width * NK.anteil('beschriftung')), x = left + label + NK.laenge('spaltenAbstand');
    type('small');
    const labels = doc.splitTextToSize(row.label, label);
    size('value');
    const values = _groupsApart(row.leer ? model.texts.notEntered : row.wert)
      .flatMap((t, i, all) => pdfWertZeilen(doc, t + (i < all.length - 1 ? groupSign : ''), right - x));   // the sign between two entries stays
    // A line fits as long as its descender ends above the footer line (K3: the fullest card ran over by 0.3 mm with a whole line height).
    const LAST = NK.luft('zeileUnten'), STEP = NK.laenge('listenZeile'), count = Math.max(labels.length, values.length);
    const whole = (count - 1) * STEP + LAST;
    if (y + whole > bottom && whole <= bottom - top) newPage();
    const places = [];
    for (let i = 0; i < count; i++) {
      if (y + LAST > bottom) newPage();
      places.push({ page: _pdfSeitenZahl(doc), y });
      y += STEP;
    }
    const lastPage = _pdfSeitenZahl(doc);
    labels.forEach((t, i) => { doc.setPage(places[i].page); type('small', 'tinte2'); doc.text(t, left, places[i].y); });
    values.forEach((t, i) => { doc.setPage(places[i].page); type('value', row.leer ? 'tinte3' : 'tinte'); doc.text(t, x, places[i].y); });
    doc.setPage(lastPage);
    y += NK.luft('nachAngabe');
  };
  // One function per surface; it gets the values its block names, by form.
  const draw = {
    band({ heading, caption }) {
      // The light text needs its band: without the colour of the band it is written in ink.
      _pdfFlaeche(doc, colours.band, (d) => d.rect(0, 0, SB, bandHeight, 'F'));
      type('heading', _pdfFarbe(colours.band) ? colours.bandText : 'tinte', true);
      doc.text(String(heading || ''), left, NK.laenge('bandTitel'));
      type('caption');
      doc.text(String(caption || ''), left, NK.laenge('bandUntertitel', 2));
      y = bandHeight + NK.laenge('nachBand');
    },
    // The image has its corner of the first page; text and pairs run beside it, everything else starts below it.
    corner({ text, pairs, image }) {
      const imageSize = NK.block('qr'), above = NK.luft('qrOben');
      if (image) { try { doc.addImage(image, 'PNG', right - imageSize, bandHeight + above, imageSize, imageSize); } catch (e) {} }
      const beside = width - (image ? imageSize + NK.laenge('qrAbstand') : 0);
      const lines = (s, step) => { const l = doc.splitTextToSize(s, beside); l.forEach((t) => { if (y + step > bottom) newPage(); doc.text(t, left, y); y += step; }); };
      if (text) {
        context(STRINGS.pdfSchriftDeckungFeldTitel);
        type('title', 'tinte', true);
        lines(String(text), NK.laenge('nameZeile'));
      }
      if (pairs.length) {
        doc._pdfFeldKontext = pairs[0].label;
        pdfStufe(doc, 'neben'); size('value');
        lines(pairs.map((k) => k.label + ' ' + k.wert).join(BETWEEN_TWO), LINE);
      }
      y = Math.max(y, image ? bandHeight + above + imageSize : 0) + NK.laenge('nachKopf');
    },
    numberList({ numbers }) { if (numbers) numberList(numbers.label, numbers.numbers); },
    grid({ rows }) {
      for (const row of rows) {
        context(row.label);
        // Groups are set apart by a small gap with a line in its middle, less than a line of text (K3).
        if (group !== null && row.gruppe !== group && y + NK.laenge('gruppeBedarf') <= bottom) { y += NK.laenge('gruppeAbstand'); hairline(y - NK.laenge('gruppeLinieHoch')); }
        group = row.gruppe;
        if (row.numbers) numberList(row.label, row.numbers); else entry(row);
      }
    },
  };
  for (const { block, ...named } of _surfaceBlocks(sheet.description, model.parts) || _surfacesByForm(model.parts)) draw[block](Object.fromEntries(Object.entries(named).map(([form, n]) => [form, model.parts[n].value])));
  if (model.texts.incomplete) {
    context(STRINGS.pdfSchriftDeckungFeldTitel);
    type('value', 'tinte', true);
    for (const t of doc.splitTextToSize(model.texts.incomplete, width)) { room(LINE); doc.text(t, left, y); y += LINE; }
  }
  const pages = _pdfSeitenZahl(doc), footerTop = SH - left - (footer.length - 1) * FOOTER_LINE;
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    hairline(footerTop - NK.laenge('fussLinieHoch'));
    type('footer', 'tinte3');
    footer.forEach((t, i) => doc.text(t, left, footerTop + i * FOOTER_LINE));
  }
  // The mark of an institution small at the lower edge, below the footer; red and QR stay as they are (v896).
  doc._pdfMinPt = 0;
  pdfMarkeFussAufAllenSeiten(doc, left, NK.laenge('markeUnten'), 'mm');
}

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

/* L6 (11.11.2026): das Situationsblatt als eigene Datei. Für eine Situation über mehrere Lebensbereiche ist kein Standard
   gefunden (Suchweg in tools/ausgabe-grundsatz-grundlinie.json, keinStandard). Die Datei ist der Datensatz der Situation in der
   Hülle `vivodepot-anlass@1` (30.11.2026): derselbe, den flowSituationPdf ins PDF einbettet (situationPdfDatensatz, eine Stelle für
   beide), mit dem einen Leser dieser Hülle. Kein zweites Format für dieselbe Sache. */
function _situationDatensatz(sitOrId, anker) { return situationPdfDatensatz(sitOrId, anker); }
function _situationDateinameBasis(titel, datum) { return _titelDateinameBasis(titel, STRINGS.situationDateinameErsatz, datum); }
// Dateiname aus Marke, Titel und Datum; ohne Titel steht das Wort des Sprachmoduls (`ersatz`).
function _titelDateinameBasis(titel, ersatz, datum) {
  const safe = (String(titel || ersatz || '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '')) || ersatz || '';
  return _dateiNamePraefix() + '_' + safe + '_' + String(datum || '').replace(/\./g, '');
}
// Auslöser: Situationsblatt als JSON-Datei, neben „Als PDF“. Dieselbe Vereinbarung und dieselbe Warnung wie beim PDF.
function flowSituationJson(sitOrId, anker) {
  const modell = situationModell(sitOrId);
  if (modell && anker === undefined) return mitVertretungsFrage((a) => flowSituationJson(sitOrId, a));
  const datensatz = _situationDatensatz(sitOrId, anker);
  if (!modell || !datensatz) return;
  if (typeof Blob !== 'function' || typeof dateiAusgeben !== 'function') return;   // Headless/Test
  mitVereinbarung('situation-pdf', (vb) => _unstimmigWarnenMitFundenDannFortfahren(_unstimmigeFelderAusPaaren(_situationUnstimmigePaare(sitOrId)), () => {
    const meta = situationPdfMeta(sitOrId);
    const blob = new Blob([formatSerialisieren(datensatz)], { type: 'application/json' });
    dateiAusgeben(blob, _situationDateinameBasis(modell.titel, meta.datum) + '.json', 'application/json')
      .then((weg) => _nachWeitergabeNachfragen('situation-pdf', weg, vb, { umfang: modell.titel }));
  }));
}

// Auslöser: Situationsblatt als PDF herunterladen. jsPDF ist der inline 3. Skript-Block;
// im Node-Harness fehlt es → die Funktion kehrt sauber zurück (Modell/Meta sind separat getestet).
// Die Datenfassung am Situations-PDF: der Anlass-Datensatz ohne geschützte Angaben, außer denen, die nach der Regel der Herausgabe
// mitgehen (blattDruckFrei) — dieselbe Auswahl wie der PDF-Text (Probe: tests/blatt-druck-datenfassung.test.js).
function situationPdfDatensatz(sitOrId, anker) {
  const sitId = typeof sitOrId === 'string' ? sitOrId : (sitOrId && sitOrId.id);
  return anlassDatensatz(sitId, { sensibel: false, freigegeben: blattDruckFreiAdressen(sitId), anker });
}
function flowSituationPdf(sitOrId, optionen, anker) {
  const modell = situationModell(sitOrId);
  if (!modell) return;
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) return;   // Headless/Test
  if (anker === undefined) return mitVertretungsFrage((a) => flowSituationPdf(sitOrId, optionen, a));
  // Befund 2 (s. Kommentar bei flowCardPdf) — skaliert auf genau die Bereichs-Cross-Refs,
  // die dieses Situationsblatt tatsächlich zieht (_situationUnstimmigePaare).
  mitVereinbarung('situation-pdf', (vb) => _unstimmigWarnenMitFundenDannFortfahren(_unstimmigeFelderAusPaaren(_situationUnstimmigePaare(sitOrId)), () => {   // MyTerms Teil D
    const meta = situationPdfMeta(sitOrId, anker);
    const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
    doc.setProperties({ title: String(meta.anlass || _markeName()) });   // Dokumenttitel (18.09.2026)
    _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
    _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
    const dateiBasis = _situationDateinameBasis(modell.titel, meta.datum);
    /* Rückfall der Registry (30.11.2026, „EINBETTUNG, LÜCKEN VERTEILT“ (1)): eine Situation hat keinen Fachstandard; am PDF
       hängt ihr Datensatz (Hülle `vivodepot-anlass@1`, ein Leser), mit derselben Zurückhaltung wie das Blatt (sensibel bleibt
       draußen), nicht das Zeichen-Modell. */
    const sitDatensatz = situationPdfDatensatz(sitOrId, anker);
    const sitDateiname = dateiBasis + '.json';
    // Der QR trägt dieselbe Datei wie der Anhang, byte-genau (pdfDateiQr).
    if (sitDatensatz) modell.qr = pdfDateiQr(sitDatensatz, sitDateiname, meta);
    drawFlowSheet(doc, 'situation', modell, meta);
    // Nie das Zeichen-Modell (Einbett-Regel 30.11.2026): am PDF hängt allein der Datensatz, der trägt, was die Seiten zeigen.
    if (sitDatensatz) pdfDatenfassungEinbetten(doc, sitDatensatz, sitDateiname, undefined, meta);
    vereinbarungPdfAnhang(doc);   // MyTerms Teil C: die Bedingung reist mit
    _pdfSchriftDeckungPruefenUndFortfahren(doc, () => {
      pdfAusgabeBlob(doc, optionen && optionen.zweck).then((blob) => (blob ? dateiAusgeben(blob, dateiBasis + '.pdf', 'application/pdf') : 'abgebrochen'))
        .then((weg) => _nachWeitergabeNachfragen('situation-pdf', weg, vb, { umfang: modell.titel }));   // Herausgegeben (25.10.2026)
    });
  }));
}

/* ════════════════════════════════════════════════════════════════════════
   §3.6 Export-Modul — Gesamt-PDF „Alle Daten als PDF" (jsPDF, inline 3. Skript-Block).
   ────────────────────────────────────────────────────────────────────────
   die Regel: „alle Daten AUCH als PDF". Gibt das KOMPLETTE Depot bürger-lesbar
   aus — alle Bereiche mit Überschrift, je Sektion die ausgefüllten Felder als
   „Label: Wert". Reine LESE-Sicht über die bestehenden Datenpfade (feldEingetragen/
   feldWertText), kein Krypto. Sensible Felder bleiben außen vor — dieselbe Konvention
   wie das Situationsblatt-PDF (f.sensibel → raus); die vollständige Sicherung ist die
   JSON-Datei. Im Sub-Kontext wird das Sub-Depot ausgegeben und der Provenienz-Fuß
   („Erstellt von … unter Vollmacht für …") wie beim Situationsblatt mitgeführt
   (situationModell/pdfFussText teilen denselben Pfad). Modell + Meta sind rein/testbar;
   das Zeichnen läuft im Browser (jsPDF fehlt im Node-Harness → Flow kehrt sauber zurück).
   ════════════════════════════════════════════════════════════════════════ */

// Reines Daten-Modell des kompletten Depots: alle Bereiche, je Sektion die ausgefüllten,
// nicht-sensiblen, sichtbaren Felder als {label, wert}. Leere Bereiche/Sektionen fallen weg;
// ein Bereich ganz ohne Werte wird dezent als „leer" markiert (Überschrift bleibt sichtbar).
// Gemeinsamer Helfer (Export-Durchgang): aus EINEM Bereich die ausgefüllten, sichtbaren Felder
// als {titel, zeilen}-Sektionen. `inklSensibel` steuert, ob als sensibel markierte (oder
// schema-sensible) Felder mitkommen — Standard: NEIN (Zurückhaltung). EINE Lese-/Filter-Quelle
// für Gesamt-PDF, Pro-Bereich-PDF und QR-Datenschicht.
/* ════════════════════════════════════════════════════════════════════════
   E2 — trägt dieser Bereich überhaupt schon etwas?
   ────────────────────────────────────────────────────────────────────────
   GEMESSEN 29.07.2026 am leeren Depot ⟦M⟧, Positivkontrolle 17 → 16: die damals
   elf Bereiche zeigen zusammen 178 Feldzeilen „nicht hinterlegt" — Median 19 je
   Bereich, Gesundheit 28. Wer „Ich schaue mich erst einmal um" wählt, landet
   genau darin, und die Zeilen sagen ihm nichts darüber, was er tun könnte.

   DIE LEER-PHRASE JE FELD BLEIBT (Regel §7 der Erfassungs-Regeln). Diese Karte
   tritt NEBEN sie, nicht an ihre Stelle: „nicht hinterlegt" ist die wahre
   Auskunft über ein Feld und wird nicht versteckt, damit die Seite freundlicher
   aussieht. Was fehlte, war der Satz darüber — nicht das Weglassen darunter.

   NUR SICHTBARE FELDER ZÄHLEN. Ein Bereich, dessen Felder alle hinter einem Gate
   liegen, ist nicht „leer", sondern noch nicht aufgeklappt; dort wäre die Karte
   eine Falschaussage. Generisch aus den Definitionen gelesen, nie aus einer
   Bereichsliste — der nächste Bereich ist gedeckt, ohne dass jemand daran denkt.
   ════════════════════════════════════════════════════════════════════════ */
function bereichOhneEintraege(s, sektorDaten) {
  if (!s || !Array.isArray(s.sektionen)) return false;
  const sd = sektorDaten || {};
  let sichtbare = 0;
  for (const sek of (s.sektionen || [])) {
    for (const f of (sek.felder || [])) {
      if (!feldSichtbar(f, sd, bereichFelder(s))) continue;
      sichtbare++;
      if (feldEingetragen(f, feldRohwert(s.id, f.id, sd))) return false;   // ein einziger Eintrag genügt (M1 Zug 5/Zug 1)
    }
  }
  // K2 (K1/K2/K6, 09.08.2026): "meine-menschen" trägt die Personenliste NICHT über
  // sek.felder (U2-ADR-022 — data.menschen[] ist ein eigenes Register, s. menschenRegisterHTML,
  // die Sektion "menschen-liste" selbst trägt felder:[]). Ohne diesen Zusatz meldete die Leer-
  // stands-Box "nichts hinterlegt", obwohl echte Personen im Register standen — die obere
  // Schleife sah nur die ANDEREN Sektionen dieses Bereichs (Kinder, Unterhalt, Pflege, Ehe-/
  // Lebenspartnerschaft), nie das Register selbst. Die Inhaberin allein zählt NICHT als Eintrag
  // (sie steht immer im Register, ab dem Anlegen) — erst eine ZWEITE Person macht den Bereich
  // "nicht mehr leer", spiegelbildlich zu menschenRegisterHTML()s eigener Inhaberin/übrige-Trennung.
  if (bereichKann(s.id, 'personenRegister') && data && Array.isArray(data.menschen)) {
    const inhaberId = _inhaberPersonIdFinden();
    if (inhaberId) {
      // Inhaberin auflösbar: nur ECHTE übrige Personen zählen als Eintrag (spiegelt
      // menschenRegisterHTML()s eigene Inhaberin/übrige-Trennung).
      if (data.menschen.some(m => m && m.id !== inhaberId)) return false;
    } else if (data.menschen.length > 1) {
      // Inhaberin (noch) nicht auflösbar (kein 'selbst'-Stempel) — mehr als eine Person im
      // Register ist trotzdem unzweideutig ein echter Eintrag, unabhängig davon, wer die
      // Inhaberin ist. GENAU eine Person bleibt mehrdeutig (könnte die Inhaberin allein sein)
      // und fällt bewusst auf das alte Verhalten zurück, statt zu raten.
      return false;
    }
  }
  return sichtbare > 0;   // gar keine sichtbaren Felder → das ist `bereichLeer`, nicht dieser Fall
}

/* ── DIE PERSONENLISTE IN DER AUSGABE (Befund GESAMT-PDF-OHNE-PERSONEN, 22.12.2026, HOCH) ─────────────────────────────
   Das Register der Personen (U2-ADR-022) steht nicht in den Feldern eines Bereichs. Übersicht, Gesamt-PDF, Bereichs-PDF, eingebetteter
   Datensatz und Kontakte-Datei lesen es darum hier. Welcher Bereich es trägt, sagt sein Merkmal `personenRegister`, woraus gelesen wird,
   die Rolle `personenListe`.
   Je Person eine Wahl unter `person:<Kennung>`, geprüft über `feldIstSensibel` wie jedes Feld. „Privat“ (`personWithheld`) ist die Vorgabe
   „bleibt zurück“; die Entscheidung der Person in der Übersicht gilt in beide Richtungen (U2-ADR-137).
   Kein Eintrag für die Ausgabe: die Inhaberin, solange nur ihr Name dasteht, und wen der Kern nur für die Vertretung angelegt hat.
   `opt.quelle`: der Zuschnitt eines Empfängerkreises. `opt.eng`: ein enger Kreis; privat markierte Personen bleiben ganz draußen.
   Probe: tests/gesamt-pdf-personen.test.js */
const PERSON_AUSWAHL_PRAEFIX = 'person:';
function _personAuswahlFeld(m) { return { id: PERSON_AUSWAHL_PRAEFIX + m.id, sensibel: personWithheld(m) }; }
function personenFuerAusgabe(sektorId, opt) {
  const o = opt || {}, q = o.quelle || data;
  const liste = (q && bereichKann(sektorId, 'personenRegister')) ? q[bereichRolle(sektorId, 'personenListe')] : null;
  if (!Array.isArray(liste)) return [];
  // Ohne gespeicherte Kennung und ohne Eingabestempel weiß nur die Sitzung, wer die Inhaberin ist.
  const inhaberId = _inhaberPersonIdFinden() || (sitzungsAkteur && sitzungsAkteur.eigenschaft === 'selbst' ? sitzungsAkteur.personId : null);
  const nurAngelegt = _nurFuerVertretungAngelegt();
  return liste.filter((m) => m && typeof m === 'object' && !(m.id === inhaberId && _nurKennungUndName(m)) && !nurAngelegt(m)).map((m) => ({
    person: personZurAusgabe(m, undefined, !!o.inklSensibel && !o.eng),
    geht: o.eng ? !personWithheld(m) : (!!o.inklSensibel || !feldIstSensibel(_personAuswahlFeld(m), sektorId)),
  }));
}
// Die Zeilen einer Person: jede eingetragene Angabe des Registers, die Anschrift in einer Zeile. Der Name ist die Überschrift.
/* Die Personen für einen Datensatz, ohne die Markierung „Privat“. Eine privat markierte geht nur mit, wenn die Person sie für diese Ausgabe
   gewählt hat; `inklSensibel` allein genügt nicht (KONTAKT-PRIVAT-IM-BLATT). */
function _personenFuerDatensatz(sektorId, inklSensibel) {
  return personenFuerAusgabe(sektorId, { inklSensibel }).filter((p) => !feldIstSensibel(_personAuswahlFeld(p.person), sektorId))
    .map((p) => { const m = Object.assign({}, p.person); delete m[recordMarkField('withhold')]; return m; });
}
function _personZeilen(m, sektorId, inklSensibel) {
  const zeilen = [], freigabe = feldFreigabeTraegtUnterfelder(MENSCHEN_REGISTER_FELD, sektorId);
  let anschrift = false;
  for (const uf of MENSCHEN_REGISTER_FELD.unterFelder) {
    if (uf.id === entryField('full') || uf.id === recordMarkField('withhold')) continue;
    if (ANSCHRIFT_TEILE.includes(uf.id) || uf.ersetztDurch) {
      const a = anschrift ? null : anschriftFuerAusgabe(m);
      anschrift = true;
      if (a && a.zeile) zeilen.push({ label: STRINGS.lueckeLabelAdresse, wert: a.zeile });
      continue;
    }
    if (!feldEingetragen(uf, m[uf.id]) || !feldSichtbar(uf, m, MENSCHEN_REGISTER_FELD.unterFelder)) continue;
    if (!inklSensibel && unterfeldAusgabeSensibel(sektorId, MENSCHEN_REGISTER_FELD.id, m, uf, freigabe)) continue;
    zeilen.push({ label: _menschFeldLabel(uf.id), wert: _wertTextMenschlich(uf, m[uf.id], { sektorId, inklSensibel, feldFreigabe: feldFreigabeTraegtUnterfelder(uf, sektorId) }) });
  }
  return zeilen.length ? zeilen : [{ label: _menschFeldLabel(entryField('full')), wert: String(entryValue(m, 'full') || STRINGS.leerZustand) }];
}
/* ── DOKUMENTE UND ANGEDOCKTE FELDER IN DER AUSGABE (Befund PDF-TRAEGT-NICHT-ANGEBOTENES, 22.12.2026) ─────────────────────
   Beide standen im PDF, aber nicht in der Übersicht davor, und gingen darum ungefragt mit. Die Übersicht bietet sie jetzt an, gelesen aus
   derselben Quelle wie das PDF: je Dokument eine Wahl unter `dokument:<Kennung>`, je angedocktem Feld eine unter seiner Kennung. Geprüft
   wird beides über `feldIstSensibel`. Probe: tests/pdf-traegt-nicht-angebotenes.test.js */
const DOKUMENT_AUSWAHL_PRAEFIX = 'dokument:';
function _dokumentAuswahlFeld(d) { return { id: DOKUMENT_AUSWAHL_PRAEFIX + d.id, sensibel: !!d.sensibel }; }
function _dokumenteDesBereichs(sektorId, depot) {
  return (depot && Array.isArray(depot.dokumente) ? depot.dokumente : []).filter((d) => d && d.sektorId === sektorId && d.quelle !== 'erkannt-abgelehnt');
}
function _dokumentDatumText(d) { return d.gueltigAb ? labelled(STRINGS.dokumentDatumLabel, datumKurzAnzeige(d.gueltigAb)) : ''; }
/* Die Zeilen der Übersicht. Ein Format des Kerns trägt keine angedockten Felder, und Dokumente nur, wenn es die Termine schreibt (`_carriesDueDates`); die Zeile
   steht dann als nicht wählbar da und geht auch im PDF zu dieser Datei nicht mit. */
function _weitereAngabenUebersicht(s, sektorDaten, formatId) {
  const raus = [], fest = (id, sensibel, label, formatOhneZiel) => ({ sektor: s.id, sektorLabel: s.label, feld: id, label, schemaSensibel: sensibel,
    nutzerMarkiert: feldSensibelMarkiert(s.id, id), formatOhneZiel, ohneZielImFormat: formatOhneZiel, hinweis: sensibel ? STRINGS.exportSchemaFestHinweis : '' });
  for (const def of _templateAbschnitte(s.id).flatMap((g) => g.felder)) {
    const f = _templateDefAlsFeld(def), roh = feldRohwert(s.id, f.id, sektorDaten);
    if (!feldSichtbar(f, sektorDaten, null) || !feldEingetragen(f, roh)) continue;
    const eintrag = fest(f.id, !!f.sensibel, f.label, !!_eigenerWert(EXPORT_FORMAT_BY_ID, formatId));
    _unterfelderZurueckVermerken(eintrag, listenUnterfelderZurueck(s.id, f, roh, feldFreigabeTraegtUnterfelder(f, s.id)), f);
    raus.push({ zurueck: feldIstSensibel(f, s.id), eintrag });
    // Geschützte Unterfelder einer nicht geschützten Liste stehen einzeln zur Wahl, wie bei den Personen.
    for (const uf of f.sensibel ? [] : (f.unterFelder || []).filter((u) => feldIstSensibel(u) && Array.isArray(roh) && roh.some((z) => z && feldEingetragen(u, z[u.id])))) {
      const id = LISTEN_UNTERFELD_PRAEFIX + f.id + ':*:' + uf.id;
      raus.push({ zurueck: feldIstSensibel({ id, sensibel: true }, s.id), eintrag: fest(id, true, unterfelderMitListeName(f, [uf]), eintrag.formatOhneZiel) });
    }
  }
  for (const d of _dokumenteDesBereichs(s.id, data)) {
    const f = _dokumentAuswahlFeld(d), label = besideEachOther([d.name || STRINGS.prueftermineNamenlos, _dokumentDatumText(d)].filter(Boolean));
    raus.push({ zurueck: feldIstSensibel(f, s.id), eintrag: fest(f.id, f.sensibel, label, _formatTraegtFeldNicht(formatId, f.id)) });
  }
  return raus;
}
/* Ein gewähltes Personenfeld nennt den Namen. Trägt es die Rolle „Bevollmächtigte“ (U2-ADR-466 Nr. 5), steht für eine als „Privat“ markierte Person
   „Privat“, eingebaut wie angedockt (Befund VORSORGE-FELDER-NENNEN-PRIVATE-PERSON, 23.12.2026). Eine Liste mit der Rolle gilt als Ganzes, wie im
   Empfängerkreis (Nachtrag zu U2-ADR-156 Nr. 3). Angedockt wird die Rolle an der Definition gelesen (`_templateDefAlsFeld` reicht sie nicht durch).
   Hat die Person den Eintrag der Personenliste in der Übersicht selbst gewählt, steht der Name.
   Probe: tests/vorsorge-private-person-nur-mit-rolle.test.js */
function _feldNurMitRolle(sektorId, feldId, depot) {
  const sel = _listenSelektorZerlegen(feldId);
  const def = feldDefFuer(sektorId, sel ? sel.listeId : feldId);
  return def ? _namedByRoleOnly(def) : _angedocktNurMitRolle(sektorId, feldId, depot);
}
function _angedocktNurMitRolle(sektorId, feldId, depot) {
  const def = ((depot && Array.isArray(depot.feldDefinitionen)) ? depot.feldDefinitionen : []).find((d) => d && d.sektorId === sektorId && d.feldId === feldId);
  return !!def && _namedByRoleOnly(def);
}
function _ohnePrivateMitRolle(sektorId, feldId, roh) {
  if (!roh || typeof roh !== 'object' || !_feldNurMitRolle(sektorId, feldId, data)) return roh;
  const inhaberin = _inhaberPersonIdFinden(), register = bereichMitRolle('personenListe');
  const privat = new Set((Array.isArray(data.menschen) ? data.menschen : [])
    .filter((m) => m && personWithheld(m) && m.id !== inhaberin && feldIstSensibel(_personAuswahlFeld(m), register)).map((m) => m.id));
  if (!privat.size) return roh;
  const kopie = tiefKopie(roh);
  (function lauf(x) {
    if (!x || typeof x !== 'object') return;
    if (privat.has(x.ref)) { x.override = STRINGS.kontaktNichtMitgebenLabel; delete x.ref; }
    for (const k of Object.keys(x)) lauf(x[k]);
  })(kopie);
  return kopie;
}
// Ein angedocktes Feld, das eine Person nennt: nicht gewählt steht im Blatt auch seine Beschriftung nicht.
function _nenntPerson(f) {
  return [f].concat(f.unterFelder || []).some((u) => u && (u.typ === 'ref' || u.typ === 'refMehrfach') && (u.entitaet || 'person') === 'person');
}
function _personenSektionen(s, opt) {
  const personen = personenFuerAusgabe(s.id, opt);
  const sektionen = personen.filter((p) => p.geht).map((p) => ({ titel: String(p.person.name || STRINGS.inhaberinLabel || ''),
    zeilen: _personZeilen(p.person, s.id, !!opt.inklSensibel && !opt.eng) }));
  // Wie bei einem zurückgehaltenen Feld: dass etwas da ist, steht da, ohne Namen und Zahl. Ein enger Kreis erfährt es nicht.
  if (!opt.eng && personen.some((p) => !p.geht)) {
    sektionen.push({ titel: MENSCHEN_REGISTER_FELD.label || '', zeilen: [{ label: _menschFeldLabel(entryField('full')), wert: STRINGS.zurueckgehaltenVorhanden }] });
  }
  return sektionen;
}
/* Was die Übersicht vor der Ausgabe von der Personenliste anbietet: je Person eine Zeile, dazu je geschütztem Unterfeld mit Inhalt eine
   (dieselbe Adresse wie an jeder Liste). `hinweis`: eine privat markierte Person ist von sich aus nicht angehakt und so gekennzeichnet; „Alles
   auswählen“ hakt sie wie jede geschützte Angabe mit an („wer ‚alles‘ wählt, meint alles“, 12.08.2026). */
function _personenUebersicht(s, formatDef) {
  const personen = personenFuerAusgabe(s.id, { inklSensibel: false }), raus = [];
  for (const { person } of personen) {
    const f = _personAuswahlFeld(person), privat = feldIstSensibel(f);   // ohne Bereich: die Marke „Privat“ selbst, vor der Wahl der Person
    raus.push({ zurueck: feldIstSensibel(f, s.id), eintrag: { sektor: s.id, sektorLabel: s.label, feld: f.id, label: menschRegisterZeile(person),
      schemaSensibel: false, nutzerMarkiert: feldSensibelMarkiert(s.id, f.id), formatOhneZiel: !!formatDef && privat,
      hinweis: privat ? STRINGS.kontaktNichtMitgebenLabel : '' } });
  }
  for (const uf of formatDef ? [] : MENSCHEN_REGISTER_FELD.unterFelder.filter((u) => feldIstSensibel(u))) {
    if (!personen.some((p) => feldEingetragen(uf, p.person[uf.id]))) continue;
    const f = { id: LISTEN_UNTERFELD_PRAEFIX + MENSCHEN_REGISTER_FELD.id + ':*:' + uf.id, sensibel: true };
    raus.push({ zurueck: feldIstSensibel(f, s.id), eintrag: { sektor: s.id, sektorLabel: s.label, feld: f.id, label: unterfelderMitListeName(MENSCHEN_REGISTER_FELD, [uf]),
      schemaSensibel: true, nutzerMarkiert: feldSensibelMarkiert(s.id, f.id), formatOhneZiel: false } });
  }
  return raus;
}
/* Ein Personenfeld, das auf der Karte steht (Modul card-fields), trägt die Nummer neben dem Namen, wie die Karte und nur, soweit der Verweis-Zweck
   sie freigibt. Gelesen aus demselben Depot-Objekt wie die Zeile, beim Zuschnitt also nur, was er trägt. `null`: keine Nummer dabei. */
function _personenMitNummerText(f, sektorId, roh, depot, opt) {
  if (!f.verweisZweck || (f.entitaet || 'person') !== 'person' || !_cardFields().some((e) => e.sektor === sektorId && e.feld === f.id)) return null;
  const register = (depot && Array.isArray(depot.menschen)) ? depot.menschen : [];
  let nummern = 0;
  const teile = (Array.isArray(roh) ? roh : [roh]).map((e) => {
    const p = e && e.ref ? register.find((m) => m && m.id === e.ref) : null;
    const frei = p ? verweisExportFelder(f.verweisZweck, 'person', p) : null;
    const tel = (frei && frei.tel != null) ? String(frei.tel).trim() : '';
    if (tel) nummern++;
    return besideEachOther([entitaetAnzeige(e, 'person', optFreigabe(opt)), tel].filter(Boolean));
  }).filter(Boolean);
  return nummern ? listedGroups(teile) : null;
}
/* ── WAS EIN PDF NICHT TRÄGT UND DIE ÜBERSICHT NICHT ANBIETET (Befund GESAMT-PDF-OHNE-PERSONEN, Punkt 3) ──────────────
   „Vollständiger Auszug“ darf nur dastehen, wenn nichts fehlt. Der Vermerk zählte nur, was in der Übersicht angeboten und nicht gewählt
   war. Dazu kommt, was gar nicht angeboten wird: jeder Schlüssel des Depots mit Angaben der Person, den das PDF nicht zeichnet. Die Liste
   ist die des Voll-Exports, ein neuer Schlüssel zählt also von selbst mit. Ausgenommen ist, was das PDF zeichnet (Personen, Dokumente), und
   was keine Angabe ist: Eingabestempel, die Mitschrift des Produkts, Einstellungen für Karte und Blatt, Namen verwaister Bereiche. */
const PDF_NICHT_GEZAEHLT = Object.freeze([...FACH_DEFINITIONSEINHEITEN, 'menschen', 'dokumente', 'urheberschaft', CARD_STORE, 'blattFelder',
  'feldDefinitionenVerwaist', 'bereicheVerwaistIdentitaet']);
function _angabenZaehlen(v) {
  if (v == null || v === '' || v === false) return 0;
  if (Array.isArray(v)) return v.filter((x) => _angabenZaehlen(x) > 0).length;
  if (typeof v === 'object') return Object.values(v).reduce((n, x) => n + _angabenZaehlen(x), 0);
  return 1;
}
function _pdfNichtGetragen(sektorId) {
  if (!data) return 0;
  const gefuehrt = new Set(bereicheAlle().map((s) => s.id));
  const meiner = (sek) => (sektorId ? sek === sektorId : true);
  const angedockt = (sek, feld) => _templateAbschnitte(sek).some((g) => g.felder.some((d) => d.feldId === feld));   // hat eine Zeile im PDF und in der Übersicht
  let n = 0;
  for (const k of VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL) {
    if (PDF_NICHT_GEZAEHLT.includes(k)) continue;
    // Im PDF eines Bereichs zählt, was zu ihm gehört: Einträge mit seiner Kennung und das Register, dessen Ort er ist (Modul bereich-ablauf).
    if (!sektorId || _eigenerWert(_BEREICH_ORTE, k) === sektorId) n += _angabenZaehlen(data[k]);
    else if (Array.isArray(data[k])) n += data[k].filter((e) => e && e.sektorId === sektorId).length;
  }
  for (const d of (Array.isArray(data.dokumente) ? data.dokumente : [])) {
    if (!d || d.quelle === 'erkannt-abgelehnt') continue;
    if (!gefuehrt.has(d.sektorId)) { if (!sektorId) n++; continue; }
    // Die Dokumentzeile trägt Name und Datum; trägt das Dokument mehr, fehlt es.
    if (meiner(d.sektorId) && (d.ablaufDatum || d.pruefIntervallMonate || d.adresse || d.partei)) n++;
  }
  for (const [sek, felder] of Object.entries(data.sektoren || {})) {
    if (!meiner(sek)) continue;
    for (const [feld, wert] of Object.entries(felder || {})) if (_angabenZaehlen(wert) && (!gefuehrt.has(sek) || !(feldDefFuer(sek, feld) || angedockt(sek, feld)))) n++;
  }
  // Angaben an einer Person, die das Register nicht als Feld führt, haben keine Zeile.
  const personenFelder = new Set(['id'].concat(MENSCHEN_REGISTER_FELD.unterFelder.map((u) => u.id)));
  if (!sektorId || bereichKann(sektorId, 'personenRegister')) for (const m of (Array.isArray(data.menschen) ? data.menschen : [])) {
    if (m && Object.keys(m).some((k) => !personenFelder.has(k) && !ROH_ZEILEN_METADATEN.has(k) && _angabenZaehlen(m[k]))) n++;
  }
  // „Gültig ab/bis“ an einem Feld steht nur dort im PDF, wo das Datum der Wert des Felds selbst ist.
  for (const [sek, felder] of Object.entries(data.feldGueltigkeit || {})) {
    if (!meiner(sek)) continue;
    for (const [feld, g] of Object.entries(felder || {})) {
      const wert = feldRohwert(sek, feld);
      if (g && [g.von, g.bis].some((x) => x && x !== wert)) n++;
    }
  }
  return n;
}
// Die Zahl für den Vermerk im Fuß: nicht gewählt (Übersicht) + von selbst zurückgeblieben (Modell) + nicht getragen (Depot).
function _pdfFehlendeAnzahl(opt, modell, sektorId) {
  return opt._zurueckgehaltenAnzahl + ((modell && modell.nichtAngeboten) || 0) + ((modell && modell.absenzZurueckgehalten) || 0) + _pdfNichtGetragen(sektorId);
}

function _bereichSektionenModell(s, inklSensibel, zaehler, quelle, personen) {
  const d0 = arguments.length >= 4 ? quelle : data;   // L9: das übergebene Depot-Objekt, ohne Rückfall auf data (SUB-SICHERN-FENSTER)
  const sektorDaten = (d0 && d0.sektoren && d0.sektoren[s.id]) || {};
  const sektionen = [];
  /* EINE Zeilenregel für eingebaute UND angedockte Felder (A389, Zug 3 — 20.08.2026).
     Sie stand bis heute inline in der Sektionsschleife; herausgezogen ist sie, damit die
     angedockten Abschnitte unten NICHT über einen zweiten Pfad laufen. Ein zweiter Pfad
     wäre eine zweite Stelle, an der die Sensibel-Prüfung anders ausfallen kann — und
     genau das ist der Fehler, den der Auftrag ausdrücklich verbietet. */
  let ohneNamen = false;   // eine zurückgehaltene Angabe, die das Blatt nicht beim Namen nennt
  const heldBack = (f, zeilen, geschw) => {
    // Wo schon das Dasein der Inhalt ist (Schwangerschaft: nur „ja“), sagte der Name die Angabe selbst: am Ende steht eine Zeile ohne Namen.
    if (geschw === null && _nenntPerson(f)) return;
    if (feldDaseinIstInhalt(s.id, f.id)) ohneNamen = true;
    else zeilen.push({ label: f.label, wert: STRINGS.zurueckgehaltenVorhanden });
  };
  const zeileFuer = (f, zeilen, geschw) => {   // geschw: Geltungsbereich der Tore (SICHTBARKEIT-KASKADE)
    if (!inklSensibel && feldIstSensibel(f, s.id)) {
      /* Kette Auftrag 1, Zug 1 (20.08.2026): Wird ein sensibles Feld zurückgehalten, ging bis
         heute mit ihm auch eine gesetzte ausdrückliche Verneinung verloren — stillschweigend.
         Der JSON-Vollexport zählt seit A363 (`_zurueckgehalten`), das PDF schwieg. Ein Empfänger
         sieht sonst keinen Unterschied zwischen „nicht erklärt" und „erklärt, aber zurückgehalten".
         Gezählt wird nur, was ohne die Zurückhaltung eine Zeile ergeben hätte: Feld leer UND Flag
         gesetzt. `zaehler` ist optional — Direktaufrufe ohne ihn verhalten sich wie bisher. */
      if (zaehler && _ausdruecklichKeineErlaubt(s.id, f.id) && ausdruecklichKeineGesetzt(s.id, f.id)
          && !feldEingetragen(f, feldRohwert(s.id, f.id, sektorDaten))) {
        zaehler.ausdruecklichKeine = (zaehler.ausdruecklichKeine || 0) + 1;
      }
      /* „Hinterlegt, aber zurückgehalten" ist etwas anderes als „nicht hinterlegt" (19.09.2026):
         ein Feld mit Inhalt, das ohne Freigabe fehlt, würde sonst als leer gelesen — eine
         Angehörige schlösse, es gebe keine Patientenverfügung. Darum eine Zeile mit dem Namen des
         Felds und dem eigenen Satz, ohne den Wert. Ein leeres sensibles Feld bleibt still. */
      if (feldSichtbar(f, sektorDaten, geschw) && feldEingetragen(f, feldRohwert(s.id, f.id, sektorDaten))) heldBack(f, zeilen, geschw);
      return;   // sensibel zurückhalten (Opt-in schaltet frei)
    }
    if (!feldSichtbar(f, sektorDaten, geschw)) return;                 // bedingte Felder wie am Bildschirm
    if (feldDurchTeileErsetzt(f, (k) => feldRohwert(s.id, k, sektorDaten))) return;   // U2-ADR-467: die Teile stehen schon da
    // M1 Zug 5 (18.08.2026): über die EINE Auflösung, nicht direkt aus `sektorDaten` — sonst
    // fehlte im PDF jedes Ablaufdatum, dessen Wert am Zielort liegt. „Alle Daten AUCH als PDF."
    const gespeichert = feldRohwert(s.id, f.id, sektorDaten);
    const roh = (inklSensibel || personen) ? gespeichert : _ohnePrivateMitRolle(s.id, f.id, gespeichert);   // einen Kreis hat der Zuschnitt schon gefiltert
    if (!feldEingetragen(f, roh)) {
      // „Ausdrücklich keine" (12.08.2026, Zug 3): eine leere Sektion darf im PDF
      // nicht wie eine vergessene aussehen — vorher wurde JEDES leere Feld stillschweigend
      // weggelassen, „ausdrücklich keine" und „noch nicht beantwortet" sahen identisch aus
      // (beide: gar keine Zeile). Nur für die fünf betroffenen Felder, nur wenn gesetzt.
      if (_ausdruecklichKeineErlaubt(s.id, f.id) && ausdruecklichKeineGesetzt(s.id, f.id)) {
        const datum = (ausdruecklichKeineDatum(s.id, f.id) || '').slice(0, 10);
        zeilen.push({ label: f.label, wert: satzMit(STRINGS.ausdruecklichKeinePdfZeile, { datum }) });
      }
      return;                                                    // leere Felder weglassen → kompakt
    }
    /* AUSGABE-LISTE-UNTERFELDER-STUMM-GESTRICHEN, Teil C (07.11.2026): die Feldfreigabe trägt die Unterfelder wie im
       Datensatz-Weg (feldFreigabeTraegtUnterfelder); vorher fehlten im Bereichs-PDF alle Angaben eines freigegebenen,
       von sich aus geschützten Listenfelds. Probe: tests/ausgabe-unterfelder-bereich-pdf.test.js. */
    const opt = { sektorId: s.id, inklSensibel, feldFreigabe: feldFreigabeTraegtUnterfelder(f, s.id) };
    if (zaehler && !inklSensibel && geschw !== null) zaehler.nichtAngeboten = (zaehler.nichtAngeboten || 0) + listenUnterfelderZurueck(s.id, f, roh, opt.feldFreigabe).length;
    // Nothing left of any entry: the sheet says it as for a field that stays back as a whole, never a name with nothing behind it.
    const entries = _withoutEmptiedEntries(f, roh, s.id, inklSensibel, opt.feldFreigabe);
    if (entries !== roh && !entries.length) { heldBack(f, zeilen, geschw); return; }
    const zeile = { label: f.label, wert: _wertTextMenschlich(f, entries, opt) };
    _pdfListenEintraegeAnhaengen(zeile, f, entries, opt);
    const mitNummer = _personenMitNummerText(f, s.id, entries, d0, opt);
    if (mitNummer) zeile.wert = mitNummer;
    zeilen.push(zeile);
  };
  for (const sek of (s.sektionen || [])) {
    const zeilen = [];
    for (const f of (sek.felder || [])) zeileFuer(f, zeilen, bereichFelder(s));
    if (zeilen.length) sektionen.push({ titel: sek.label || '', zeilen });
    // Die Personenliste an der Stelle, an der sie auch am Bildschirm steht: je Person ein Abschnitt.
    if (bereichRolle(s.id, 'personenSektion') === sek.id && !(personen && personen.ohne)) {
      sektionen.push(..._personenSektionen(s, { quelle: d0, inklSensibel, eng: !!(personen && personen.eng) }));
    }
  }
  /* ── DER WEG AUFS BLATT für angedockte Felder (A389, Zug 3) ────────────────────────────
     DER BEFUND, gemessen am 20.08.: Diese Funktion trägt im eigenen Kommentar, sie sei die
     „EINE Lese-/Filter-Quelle für Gesamt-PDF, Pro-Bereich-PDF und QR-Datenschicht" — und
     lief ausschliesslich über `s.sektionen[].felder`, also den Kern-Katalog.
     `data.feldDefinitionen` kam darin nicht vor. **Kein angedocktes Modul-Feld erschien auf
     einem dieser drei Wege.** Von elf Ausgabeformaten trug es eines (`json`), von den
     Papierwegen keiner: die Bürgerin sah es am Bildschirm, es lag verschlüsselt in ihrer
     Datei — und fehlte auf dem Blatt, das sie zum Termin mitnimmt.

     ÜBER DIE EINE BESTEHENDE AUFLÖSUNG, nicht über einen zweiten Pfad: `_templateAbschnitte`
     gruppiert wie am Bildschirm (dieselben Abschnitte, dieselbe Reihenfolge, dieselbe
     Beschränkung auf renderbare Typen), `_templateDefAlsFeld` macht daraus die Feld-Form,
     die `feldZeileHTML` am Bildschirm bekommt — und `zeileFuer` oben ist dieselbe Regel wie
     für ein eingebautes Feld. Die Sensibel-Zurückhaltung gilt damit unverändert: sie hängt
     an `feldIstSensibel(feld, sektorId)`, und `_templateDefAlsFeld` reicht `sensibel` seit
     der Kette vom 20.08. durch.

     WARUM DIE ABSCHNITTE HINTEN STEHEN: am Bildschirm stehen sie ebenfalls am Bereichsende
     (`templateAbschnitteHTML` rendert nach den Kern-Sektionen). Das Blatt bildet die
     Bildschirmordnung ab, statt eine eigene zu erfinden. */
  for (const gruppe of _templateAbschnitte(s.id)) {
    const zeilen = [];
    // Angedockte Kopie (`_templateDefAlsFeld`): ohne Geltungsbereich, ihre Tore lesen den Rohwert wie bisher.
    for (const def of gruppe.felder) zeileFuer(_templateDefAlsFeld(def), zeilen, null);
    if (zeilen.length) sektionen.push({ titel: gruppe.label || '', zeilen });
  }
  if (ohneNamen) sektionen.push({ titel: '', zeilen: [{ label: STRINGS.exportNichtMitgeschicktLabel, wert: STRINGS.zurueckgehaltenVorhanden }] });
  /* ── DOKUMENTE & PRÜFTERMINE INS BLATT (Fund 19.09.2026, A1b —: Eigentümerin,
     „bauen, vor B4") ──────────────────────────────────────────────────────────────────
     Bis heute fehlte `data.dokumente[]` in JEDEM PDF (Bereich/Gesamt): ein real
     angelegtes Dokument (z. B. Patientenverfügung mit „Gültig ab") erschien am
     Bildschirm (`dokumentPanelHTML`) und im ICS-Export (U2-ADR-118, `_releasedDueDates`
     über `prueftermineDokumente`), aber nie auf dem Blatt, das sich selbst als
     „Vollständiger Auszug — keine vorhandenen Angaben zurückgehalten"
     (`STRINGS.pdfHerkunftVollstaendig`) bezeichnet. Gezielt nach einem ADR gesucht, das
     diesen Ausschluss als Entscheidung trägt — keines gefunden (U2-ADR-118 entscheidet
     nur den ICS-Weg, U2-ADR-014 stellt die Frage offen, ohne sie zu beantworten).
     Rot-Beweis: tests/bereich-pdf-dokumente-register-fehlt.test.js (jetzt Gegenprobe).

     DIESELBE FILTERUNG WIE `dokumentPanelHTML` — kein zweiter Pfad, der andere Dokumente
     zeigen könnte: nur dieser Bereich, abgelehnte Erkennungs-Vorschläge
     (`quelle:'erkannt-abgelehnt'`) sind keine echten Dokumente. Die Sensibel-Regel
     eines Dokuments (`d.sensibel`) ist dieselbe Zurückhaltung wie bei einem Feld —
     `inklSensibel` schaltet sie frei, genau wie oben bei `zeileFuer`. Was zurückbleibt, steht ohne Namen und Zahl
     in einer Zeile: der Name ist Text der Person und kann die Angabe selbst schon nennen. */
  const dokZeilen = [];
  let dokZurueck = false;
  for (const d of _dokumenteDesBereichs(s.id, d0)) {
    if (!inklSensibel && feldIstSensibel(_dokumentAuswahlFeld(d), s.id)) { dokZurueck = true; continue; }
    dokZeilen.push({ label: d.name || STRINGS.prueftermineNamenlos, wert: _dokumentDatumText(d) || STRINGS.prueftermineOhneZeile });
  }
  if (dokZurueck) dokZeilen.push({ label: STRINGS.exportNichtMitgeschicktLabel, wert: STRINGS.zurueckgehaltenVorhanden });
  if (dokZeilen.length) sektionen.push({ titel: STRINGS.dokumentPanelTitel, zeilen: dokZeilen });
  return sektionen;
}

function vollDepotModell(optionen) {
  const inklSensibel = !!(optionen && optionen.sensibel);
  // L9: ein anderes Depot-Objekt (Empfänger-Ausschnitt). Ist `quelle` angegeben, gilt nur sie; kein stiller Rückfall auf data
  // (Krypto-Durchsicht 18.12.2026: nie das volle Depot im Empfänger-PDF).
  const mitQuelle = !!(optionen && Object.prototype.hasOwnProperty.call(optionen, 'quelle'));
  if (mitQuelle && (!optionen.quelle || typeof optionen.quelle !== 'object' || Array.isArray(optionen.quelle))) throw new Error('vollDepotModell-quelle');
  const quelle = mitQuelle ? optionen.quelle : data;
  const bereiche = [];
  const zaehler = { ausdruecklichKeine: 0 };   // Kette Auftrag 1, Zug 1 — s. _bereichSektionenModell
  for (const s of bereicheAlle()) {   // A389: vollDepotModell — das Gesamt-PDF führt angedockte Bereiche
    const sektionen = _bereichSektionenModell(s, inklSensibel, zaehler, quelle, optionen && optionen.personen);
    bereiche.push({ id: s.id, titel: s.label, leer: sektionen.length === 0, sektionen });
  }
  return { titel: STRINGS.exportGesamtPdfTitel, untertitel: STRINGS.exportGesamtPdfUntertitel, bereiche,
           absenzZurueckgehalten: zaehler.ausdruecklichKeine, nichtAngeboten: zaehler.nichtAngeboten || 0 };
}
