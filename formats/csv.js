/* CSV: a table as text, read whole (csv@1), read as a stream (csv-strom@1) and written (csv@1). U2-ADR-155, 257 (addendum 2026-11-04), 530.
   One pure function. It receives the frozen `kernel` object and returns tables of functions; it never sees the depot.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   Standard: RFC 4180

   Reading: quotation marks after RFC 4180 (a doubled mark inside a field, a line break in a field); the separator is recognised, not guessed. The encoding
   cannot be recognised for certain without a BOM: a wrong guess would give broken umlauts instead of a refusal. Therefore text that was read in the wrong
   encoding is reported under `#kodierungVerdacht`.
   Writing (decided 2026-11-04): the separator comes from the language module of the product (what a spreadsheet of that language opens without a setting);
   without one that the reader recognises nothing is written. A value with it, a quotation mark or a line break in quotation marks, doubled inside; line ends CRLF, UTF-8 without BOM; one header line with the target names in the order of the mapping and one line of data.
   The order of the columns is fixed per module, even when a value is missing (empty cell). A target with a dot is the name of a column, no path. */
function format_csv(kernel) {
  'use strict';
  const SEPARATORS = Object.freeze([',', ';', '\t', '|']);
  const MAX_ROWS = 5000;

  /* The separator is the one that stands most often in the header line outside quotation marks. Without any the table has one column. */
  function separatorOf(header) {
    let best = ',', highest = 0;
    for (const candidate of SEPARATORS) {
      let n = 0, quoted = false;
      for (let i = 0; i < header.length; i++) {
        const c = header[i];
        if (c === '"') { quoted = !quoted; continue; }
        if (!quoted && c === candidate) n++;
      }
      if (n > highest) { highest = n; best = candidate; }
    }
    return best;
  }
  function rowsOf(text, separator) {
    const rows = [];
    let cell = '', row = [], quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; }
          else quoted = false;
        } else cell += c;
        continue;
      }
      if (c === '"') { quoted = true; continue; }
      if (c === separator) { row.push(cell); cell = ''; continue; }
      if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        rows.push(row); row = [];
        if (rows.length > MAX_ROWS) return rows;
        continue;
      }
      cell += c;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  /* A second column of the same name gets a suffix (#2) instead of replacing the first. */
  function columnsOf(cells) {
    const seen = Object.create(null);
    return cells.map((raw) => {
      const name = String(raw).trim();
      if (!name) return '';
      seen[name] = (seen[name] || 0) + 1;
      return seen[name] === 1 ? name : name + '#' + seen[name];
    });
  }
  function rowAsObject(columns, cells) {
    const o = Object.create(null);
    columns.forEach((name, i) => { if (name && kernel.keyAllowed(name)) o[name] = String(cells[i] == null ? '' : cells[i]).trim(); });
    return o;
  }

  /* The columns of the first line of data stand flat in the object, `#zeilen` carries all of them. */
  function read(text) {
    let raw = String(text == null ? '' : text);
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);   /* a BOM does not belong to the first name */
    if (!raw.trim()) return null;
    const end = raw.search(/[\r\n]/);
    const rows = rowsOf(raw, separatorOf(end < 0 ? raw : raw.slice(0, end))).filter((r) => r.length && !(r.length === 1 && r[0].trim() === ''));
    if (rows.length < 2) return null;   /* a header line alone says nothing */
    const columns = columnsOf(rows[0]);
    const found = rows.slice(1).map((r) => rowAsObject(columns, r));
    const out = Object.assign(Object.create(null), found[0]);
    out['#zeilen'] = found;
    if (kernel.readInWrongEncoding(raw)) out['#kodierungVerdacht'] = true;
    return out;
  }

  /* The stream: bytes come in pieces, `beiZeile(object, number)` gets every line. It ends with { grund, kopf, zeilen, bytes } and never throws. Reasons:
     strom-zu-gross, strom-kodierung (no UTF-8), strom-abgebrochen (the caller returned false), csv-kaputt (a quotation mark never closes). */
  function open(options) {
    const o = options || {};
    const limits = kernel.streamLimits(o.grenzen);
    const decode = kernel.utf8Stream();
    let columns = null, separator = null, cell = '', row = [], quoted = false, quoteEnded = false, afterCR = false, bytes = 0, count = 0, grund = null, first = true;
    const fail = (reason) => { if (!grund) grund = reason; return false; };
    const rowDone = () => {
      row.push(cell); cell = '';
      const cells = row; row = [];
      if (cells.length === 1 && cells[0].trim() === '') return true;   /* an empty line */
      if (!columns) { columns = columnsOf(cells); return true; }
      if (++count > limits.einheiten) return fail('strom-zu-gross');
      if (typeof o.beiZeile === 'function' && o.beiZeile(rowAsObject(columns, cells), count) === false) return fail('strom-abgebrochen');
      return true;
    };
    const take = (text) => {
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (first) { first = false; if (c === '\uFEFF') continue; }
        if (separator === null) {
          /* The header line decides the separator; it is collected up to its end. */
          cell += c;
          if (c === '\n' || c === '\r') { const header = cell; cell = ''; separator = separatorOf(header.slice(0, -1)); if (!take(header)) return false; }
          continue;
        }
        /* The end of a line as in the whole reading: \n, \r\n or a single \r. */
        if (afterCR) { afterCR = false; if (c === '\n') continue; }
        if (quoted) {
          if (c === '"') { quoted = false; quoteEnded = true; } else cell += c;
          continue;
        }
        if (c === '"') { if (quoteEnded) { cell += '"'; quoteEnded = false; } quoted = true; continue; }
        quoteEnded = false;
        if (c === separator) { row.push(cell); cell = ''; continue; }
        if (c === '\r' || c === '\n') { afterCR = c === '\r'; if (!rowDone()) return false; continue; }
        cell += c;
      }
      return true;
    };
    return {
      schreib: (piece) => {
        if (grund) return false;
        bytes += piece ? piece.length : 0;
        if (bytes > limits.bytes) return fail('strom-zu-gross');
        let text;
        try { text = decode(piece); } catch (e) { return fail('strom-kodierung'); }
        return take(text);
      },
      ende: () => {
        if (!grund) {
          let text = '';
          try { text = decode(); } catch (e) { fail('strom-kodierung'); }
          if (!grund && separator === null) { const header = cell + text; cell = ''; separator = separatorOf(header); text = header + '\n'; }
          if (!grund) take(text);
          if (!grund && quoted) fail('csv-kaputt');
          if (!grund && (cell !== '' || row.length)) rowDone();
        }
        return { grund, kopf: columns || [], zeilen: count, bytes };
      },
    };
  }

  /* A cell that starts with =, +, @, a tab, or a minus before a sign that is no digit gets an apostrophe in front: a spreadsheet would read it as a formula
     (OWASP "CSV Injection"). It is the only place where this writer changes a value. */
  function cellText(value, separator) {
    let t = (value === undefined || value === null) ? '' : (typeof value === 'object' ? kernel.jsonText(value) : String(value));
    if (/^[=+@\t\r]/.test(t) || /^-(?![0-9])/.test(t)) t = "'" + t;
    return t.includes(separator) || /["\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  function write(value, context) {
    const given = value || {}, names = Array.isArray(context.columns) && context.columns.length ? context.columns : Object.keys(given);
    const separator = kernel.productText('csv', 'separator');
    if (!SEPARATORS.includes(separator)) throw new Error('csv-separator-missing');
    const line = (values) => values.map((v) => cellText(v, separator)).join(separator) + '\r\n';
    return line(names) + line(names.map((n) => (Object.hasOwn(given, n) ? given[n] : kernel.valueAt(given, n))));
  }

  return Object.freeze({
    readers: Object.freeze({ 'csv@1': Object.freeze({ read }) }),
    streams: Object.freeze({ 'csv-strom@1': Object.freeze({ open }) }),
    writers: Object.freeze({
      /* What a cell cannot hold is refused when the module is taken in: an envelope, a list, an attachment and a target that is no name. */
      'csv@1': Object.freeze({ mime: 'text/csv', extension: 'csv', write, channel: Object.freeze({ prefix: 'csv', table: true, nameReason: 'zielname' }) }),
    }),
  });
}
