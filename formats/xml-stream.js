/* XML read as a stream (xml-strom@1), for a file that is too large for a tree: a year of a device export has far more than the nodes that xml@1 takes
   (U2-ADR-530).
   One pure function. It receives the frozen `kernel` object and returns tables of functions; it never sees the depot.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   Standard: Extensible Markup Language (XML) 1.0

   The bytes come in pieces. `einheiten` names the elements that are one unit each; `beiEinheit({ name, attrs, kinder })` gets every unit with its attributes
   and its direct child elements as { name, attrs }. A unit inside a unit is a child, no report of its own. Text between elements is not collected.
   `beiWurzel(name, attrs)` gets the root as soon as its start tag is read, so that a caller can decide without reading the file.
   Namespaces as in xml@1: a prefix falls away. Entities: the five predefined ones and character references; a DOCTYPE is refused (no entities of its own).
   It ends with { grund, wurzel, einheiten, bytes } and never throws. Reasons: xml-doctype, xml-kaputt (a tag that is not closed, elements nested wrongly,
   an end inside an element), strom-zu-gross, strom-kodierung (no UTF-8), strom-abgebrochen (the caller returned false). */
function format_xml_stream(kernel) {
  'use strict';
  const ENTITIES = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" });
  const LONGEST_TAG = 16 * 1024 * 1024;   /* a longer tag is no unit */

  function plain(s) {
    if (s.indexOf('&') < 0) return s;
    return s.replace(/&(#x[0-9A-Fa-f]+|#[0-9]+|[A-Za-z]+);/g, (whole, e) => {
      if (e.charAt(0) === '#') {
        const n = e.charAt(1) === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return (Number.isFinite(n) && n > 0 && n <= 0x10FFFF) ? String.fromCodePoint(n) : whole;
      }
      const sign = kernel.ownValue(ENTITIES, e);
      return sign === undefined ? whole : sign;
    });
  }
  function localName(name) { const i = name.indexOf(':'); return i >= 0 ? name.slice(i + 1) : name; }
  function attributesOf(rest) {
    const attrs = Object.create(null);
    const each = /([^\s=\/>]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = each.exec(rest))) {
      const n = localName(m[1]);
      if (n === 'xmlns' || m[1].startsWith('xmlns:') || !kernel.keyAllowed(n)) continue;
      attrs[n] = plain(m[3] !== undefined ? m[3] : m[4]);
    }
    return attrs;
  }

  function open(options) {
    const o = options || {};
    const limits = kernel.streamLimits(o.grenzen);
    const units = new Set(Array.isArray(o.einheiten) ? o.einheiten : []);
    const decode = kernel.utf8Stream();
    const stack = [];     /* open elements, local names */
    let waiting = '', bytes = 0, count = 0, grund = null, wurzel = null, done = false;
    let unit = null;      /* the open unit { name, attrs, kinder, depth } */
    const fail = (reason) => { if (!grund) grund = reason; return false; };
    const report = (e) => {
      if (++count > limits.einheiten) return fail('strom-zu-gross');
      if (typeof o.beiEinheit === 'function' && o.beiEinheit({ name: e.name, attrs: e.attrs, kinder: e.kinder }) === false) return fail('strom-abgebrochen');
      return true;
    };
    const tag = (content) => {
      if (content.charAt(0) === '?' || content.startsWith('!--')) return true;   /* processing instruction, comment */
      if (/^!DOCTYPE/i.test(content)) return fail('xml-doctype');
      if (content.startsWith('![CDATA[')) return true;                          /* text is not collected */
      if (content.charAt(0) === '/') {
        const closed = localName(content.slice(1).trim());
        if (!stack.length || stack[stack.length - 1] !== closed) return fail('xml-kaputt');
        stack.pop();
        if (unit && stack.length === unit.depth) { const e = unit; unit = null; if (!report(e)) return false; }
        if (!stack.length) done = true;
        return true;
      }
      const empty = content.endsWith('/');
      const inner = empty ? content.slice(0, -1) : content;
      const m = /^([^\s\/>]+)/.exec(inner);
      if (!m) return fail('xml-kaputt');
      if (done) return fail('xml-kaputt');                                      /* a second root */
      const name = localName(m[1]);
      const attrs = attributesOf(inner.slice(m[1].length));
      if (!wurzel) {
        wurzel = name;
        if (typeof o.beiWurzel === 'function' && o.beiWurzel(name, attrs) === false) return fail('strom-abgebrochen');
      }
      if (unit) { if (stack.length === unit.depth + 1) unit.kinder.push({ name, attrs }); }
      else if (units.has(name)) {
        const e = { name, attrs, kinder: [], depth: stack.length };
        if (empty) { if (!report(e)) return false; } else unit = e;
      }
      if (!empty) stack.push(name);
      else if (!stack.length) done = true;
      return true;
    };
    const take = (last) => {
      let at = 0;
      for (;;) {
        const lt = waiting.indexOf('<', at);
        if (lt < 0) { at = waiting.length; break; }
        /* A comment and CDATA end at their own mark, not at the first '>'. */
        let mark = '>';
        if (waiting.startsWith('!--', lt + 1)) mark = '-->';
        else if (waiting.startsWith('![CDATA[', lt + 1)) mark = ']]>';
        let gt = waiting.indexOf(mark, lt + 1);
        if (mark === '>') {
          /* A '>' inside a quoted attribute does not end the tag. */
          gt = -1;
          let quote = null;
          for (let i = lt + 1; i < waiting.length; i++) {
            const c = waiting.charCodeAt(i);
            if (quote) { if (c === quote) quote = null; } else if (c === 34 || c === 39) quote = c; else if (c === 62) { gt = i; break; }
          }
        }
        if (gt < 0) { at = lt; break; }
        const content = waiting.slice(lt + 1, gt).trim();
        at = gt + mark.length;
        if (!tag(content)) return false;
      }
      waiting = waiting.slice(at);
      if (last && waiting.trim()) return fail('xml-kaputt');
      if (waiting.length > LONGEST_TAG) return fail('xml-kaputt');
      return true;
    };
    return {
      schreib: (piece) => {
        if (grund) return false;
        bytes += piece ? piece.length : 0;
        if (bytes > limits.bytes) return fail('strom-zu-gross');
        try { waiting += decode(piece); } catch (e) { return fail('strom-kodierung'); }
        if (waiting.charCodeAt(0) === 0xFEFF) waiting = waiting.slice(1);
        return take(false);
      },
      ende: () => {
        if (!grund) {
          try { waiting += decode(); } catch (e) { fail('strom-kodierung'); }
          if (!grund) take(true);
          if (!grund && (stack.length || !wurzel)) fail('xml-kaputt');
        }
        return { grund, wurzel, einheiten: count, bytes };
      },
    };
  }

  return Object.freeze({
    streams: Object.freeze({ 'xml-strom@1': Object.freeze({ open, units: true }) }),
  });
}
