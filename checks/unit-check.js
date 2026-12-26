/* unit-check.js: checks a unit of measure against the table of a check module, offline (U2-ADR-146, addendum 2026-12-23).

   The table comes from a module of the kind einheiten@1 (tools/ucum-pruefmodul-bauen.js), unchanged as text (XML). How the table names its elements
   and attributes stands beside it in the module (tableForm). This file names no unit and no element. It reads prefixes, base units and units from the
   table and checks a code by the grammar of that table: parts with "." and "/", brackets, exponent, annotation in {...}. Factor and dimension of an
   expression are read along; nothing converts with them yet.

   kind()                  the kind of module that this check reads
   usable(module)          true when the module brings a table with units and names its form
   valid(code, module)     true when the code is a unit of the table or an expression of its units

   Standard: The Unified Code for Units of Measure (UCUM) 2.3 */
function source_unit_check() {
  'use strict';

  const KIND = 'einheiten@1';
  const NAME = /^[A-Za-z_][\w-]*$/;
  /* module → table, or null when it brings none */
  const readTables = new Map();

  /* The names a module gives for its table, or null when one is missing or is no plain name. */
  function formOf(module) {
    const form = module.tableForm;
    if (!form || typeof form !== 'object' || !form.elements || !form.attributes) return null;
    const elements = ['prefix', 'base', 'unit', 'size'].map((k) => form.elements[k]);
    const attributes = ['code', 'dimension', 'metric', 'special', 'arbitrary', 'amount', 'amountUnit'].map((k) => form.attributes[k]);
    if (!elements.concat(attributes).every((n) => typeof n === 'string' && NAME.test(n))) return null;
    if (typeof form.dimensions !== 'string' || form.dimensions.length !== 7 || typeof form.yes !== 'string') return null;
    return form;
  }
  /* An attribute from the head of an element, by the name the module gives. */
  function attribute(head, name) {
    const m = new RegExp('\\s' + name + '="([^"]*)"').exec(' ' + head);
    return m ? m[1].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : null;
  }
  function tableOf(module) {
    if (!module || typeof module !== 'object' || typeof module.tabelle !== 'string') return null;
    if (readTables.has(module)) return readTables.get(module);
    const form = formOf(module);
    if (!form) { readTables.set(module, null); return null; }
    const el = form.elements, at = form.attributes;
    const table = { prefixes: new Map(), units: new Map(), known: new Map() };
    const element = new RegExp('<(' + el.prefix + '|' + el.base + '|' + el.unit + ')\\s([^>]*)>([\\s\\S]*?)<\\/\\1>', 'g');
    const sizeElement = new RegExp('<' + el.size + '\\s([^>]*?)\\/?>');
    let m;
    while ((m = element.exec(module.tabelle))) {
      const code = attribute(m[2], at.code);
      if (!code) continue;
      const value = sizeElement.exec(m[3]);
      if (m[1] === el.prefix) {
        const factor = value ? Number(attribute(value[1], at.amount)) : NaN;
        if (Number.isFinite(factor)) table.prefixes.set(code, factor);
      } else if (m[1] === el.base) {
        const position = form.dimensions.indexOf(attribute(m[2], at.dimension) || '');
        if (position >= 0) table.units.set(code, { metric: true, base: position });
      } else {
        table.units.set(code, {
          metric: attribute(m[2], at.metric) === form.yes,
          special: attribute(m[2], at.special) === form.yes,
          arbitrary: attribute(m[2], at.arbitrary) === form.yes,
          unit: value ? attribute(value[1], at.amountUnit) : null,
          value: value ? Number(attribute(value[1], at.amount)) : NaN,
        });
      }
    }
    const result = table.units.size ? table : null;
    readTables.set(module, result);
    return result;
  }

  const one = () => ({ factor: 1, dimension: [0, 0, 0, 0, 0, 0, 0], fixed: true });
  function times(a, b, power) {
    const fixed = a.fixed && b.fixed;
    return { factor: a.factor * Math.pow(b.factor, power), dimension: fixed ? a.dimension.map((x, i) => x + power * b.dimension[i]) : null, fixed };
  }
  function sizeOf(table, code, entry, depth) {
    if (table.known.has(code)) return table.known.get(code);
    let size;
    if (entry.base !== undefined) { const dimension = [0, 0, 0, 0, 0, 0, 0]; dimension[entry.base] = 1; size = { factor: 1, dimension, fixed: true }; }
    else if (entry.special || entry.arbitrary || !entry.unit || !Number.isFinite(entry.value)) size = { factor: NaN, dimension: null, fixed: false };
    else {
      const inner = depth > 40 ? null : expression(table, entry.unit, depth + 1);
      size = inner ? { factor: inner.factor * entry.value, dimension: inner.dimension, fixed: inner.fixed } : { factor: NaN, dimension: null, fixed: false };
    }
    table.known.set(code, size);
    return size;
  }
  /* A simple part: prefix (only before metric units) and unit, without exponent; null when the table does not know it. */
  function simple(table, code, depth) {
    const direct = table.units.get(code);
    if (direct) return sizeOf(table, code, direct, depth);
    for (const [prefix, factor] of table.prefixes) {
      if (code.length > prefix.length && code.startsWith(prefix)) {
        const rest = table.units.get(code.slice(prefix.length));
        if (rest && rest.metric) {
          const size = sizeOf(table, code.slice(prefix.length), rest, depth);
          if (size) return { factor: size.factor * factor, dimension: size.dimension, fixed: size.fixed };
        }
      }
    }
    return null;
  }
  /* A whole expression: term = part (('.' | '/') part)*, a leading '/' is allowed. The size, or null when it is not valid. */
  function expression(table, code, depth) {
    const s = String(code);
    if (!s || s.length > 200 || /\s/.test(s)) return null;
    let i = 0;
    function part() {
      if (s[i] === '(') {
        i++; const inner = term(); if (!inner || s[i] !== ')') return null; i++;
        const power = /^[+-]?\d+/.exec(s.slice(i)); if (power) { i += power[0].length; return times(one(), inner, Number(power[0])); }
        return inner;
      }
      if (s[i] === '{') { const end = s.indexOf('}', i); if (end < 0) return null; i = end + 1; return one(); }
      let j = i;
      while (j < s.length && !'./(){}'.includes(s[j])) {
        if (s[j] === '[') { const end = s.indexOf(']', j); if (end < 0) return null; j = end + 1; } else j++;
      }
      const raw = s.slice(i, j);
      if (!raw) return null;
      i = j;
      let size;
      if (/^\d+$/.test(raw)) size = { factor: Number(raw), dimension: [0, 0, 0, 0, 0, 0, 0], fixed: true };
      else {
        size = simple(table, raw, depth);
        if (!size) {
          const withPower = /^(.*?[^\d+-])([+-]?\d+)$/.exec(raw);
          const base = withPower ? simple(table, withPower[1], depth) : null;
          if (!base) return null;
          size = times(one(), base, Number(withPower[2]));
        }
      }
      if (s[i] === '{') { const end = s.indexOf('}', i); if (end < 0) return null; i = end + 1; }
      return size;
    }
    function term() {
      let size = one();
      if (s[i] === '/') { i++; const next = part(); if (!next) return null; size = times(size, next, -1); }
      else { const first = part(); if (!first) return null; size = first; }
      while (s[i] === '.' || s[i] === '/') {
        const operator = s[i++]; const next = part(); if (!next) return null;
        size = times(size, next, operator === '/' ? -1 : 1);
      }
      return size;
    }
    const size = term();
    return size && i === s.length ? size : null;
  }

  const kind = () => KIND;
  const usable = (module) => tableOf(module) !== null;
  const valid = (code, module) => { const table = tableOf(module); return table !== null && expression(table, code, 0) !== null; };
  return Object.freeze({ kind, usable, valid });
}
