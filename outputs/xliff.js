/* The studio hands a translation out and takes it back as XLIFF 2.1 (OASIS Standard, 13 February 2018). This file knows the standard; the studio decides
   which text belongs to which identifier and whether it takes it. In XLIFF the `id` of a unit is an NMTOKEN, and the identifiers of the texts carry `/` and
   `+`: so the unit is `u<n>`, and the identifier stands in `name`.
   Probes: tests/studio-sprachmodul-uebersetzen.test.js, tests/studio-ausgabewege-standard-pdf.test.js.
   Rules for these files: tools/lib/source-files.js.

   Standard: OASIS XLIFF 2.1 */
function source_xliff() {
  'use strict';
  const KIND = Object.freeze({ mime: 'application/xliff+xml', suffix: '.xlf', accept: '.xlf,.xliff,application/xliff+xml' });
  const NAMESPACE = 'urn:oasis:names:tc:xliff:document:2.';
  const escaped = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const plain = (value) => String(value).replace(/&(lt|gt|quot|apos|#x[0-9A-Fa-f]+|#[0-9]+);/g, (m, e) => (
    e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === 'apos' ? "'"
      : e[1] === 'x' ? String.fromCodePoint(parseInt(e.slice(2), 16)) : String.fromCodePoint(parseInt(e.slice(1), 10))))
    .replace(/&amp;/g, '&');
  /* One element: attributes and text go through `escaped`, `children` are elements built here. */
  function element(name, attributes, text, children) {
    const attr = Object.keys(attributes || {}).map((k) => [' ', k, '="', escaped(attributes[k]), '"'].join('')).join('');
    const inner = children != null ? children : (text != null ? escaped(text) : '');
    return ['<', name, attr, '>', inner, '</', name, '>'].join('');
  }

  /* order: { from, to, original, rows: [{ id, source, target }] }. A row without a target goes out as `initial`. */
  function write(order) {
    const units = order.rows.map((row, i) => {
      const segment = element('segment', { state: row.target ? 'translated' : 'initial' }, null,
        '\n        ' + element('source', null, row.source) + (row.target ? element('target', null, row.target) : '') + '\n      ');
      return '    ' + element('unit', { id: 'u' + (i + 1), name: row.id }, null, '\n      ' + segment + '\n    ');
    });
    const file = element('file', { id: 'f1', original: order.original }, null, '\n' + units.join('\n') + '\n  ');
    const root = element('xliff', { xmlns: NAMESPACE + '0', version: '2.1', srcLang: order.from, trgLang: order.to }, null, '\n  ' + file + '\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + root + '\n';
  }

  /* Reads XLIFF 2.x: { to, rows: [{ id, target }] }, `to` '' where the file names none, `target` null where the target carries inline elements. A unit
     without a target has no row. null when the text is no XLIFF 2. */
  function read(text) {
    const all = String(text || ''), head = all.match(/<xliff\b[^>]*>/);
    if (!head || !head[0].includes(NAMESPACE)) return null;
    const to = (head[0].match(/\btrgLang="([^"]*)"/) || [])[1];
    const rows = [];
    for (const unit of all.match(/<unit\b[^>]*>[\s\S]*?<\/unit>/g) || []) {
      const name = (unit.match(/^<unit\b[^>]*\bname="([^"]*)"/) || [])[1];
      const target = unit.match(/<target\b[^>]*>([\s\S]*?)<\/target>/);
      if (target) rows.push({ id: name == null ? '' : plain(name), target: /</.test(target[1]) ? null : plain(target[1]) });
    }
    return { to: to ? plain(to) : '', rows };
  }
  return Object.freeze({ kind: () => KIND, write, read });
}
