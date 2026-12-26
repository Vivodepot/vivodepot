#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   core-literals.js — the closed list of the core lock: every literal in the core is on the list, a new one is a finding
   ────────────────────────────────────────────────────────────────────────────
   tools/kern-inventur.js looks for what it knows (patterns). This part knows nothing about content: it counts. tools/core-literals.json
   holds, per core file, every literal and how often it stands there. A literal that is not on the list, or stands there more often than
   listed, is a finding of the class "literals" with file, line and literal. What is not there any more has to be lowered in the list,
   otherwise the free place would let the same literal back in.

   WHAT IS A LITERAL (read with the readers of tools/kern-inventur.js, no second parser)
     script   string, each fixed part of a template, pattern, number. 0, 1 and 2 are not listed (-1 is a 1), the empty string neither.
     markup   text between tags, every attribute with its value; style="…" is read as style, on…="…" as script.
     style    every declaration, every selector, every at-rule.
     json     (manifest) as script.
   A mark that ends a sentence and is put behind a text by the code counts apart from the same mark in a path or a number, and only an
   entry with its own reason allows it (sentence-end).
   'a', "a", `a` and '\u0061' are the same literal, 0x10 and 16 too. Names of functions, variables and properties are not literals:
   renaming them, moving lines or rewriting a comment changes nothing. Two exceptions, because they can carry a text: a key of an object
   without quotes that no code of the core reads (`key Monday`), and every place that reads `.name`.

   NOT COUNTED TWICE  What the build fills in (SOURCE-FILE, SOURCE-BLOCK, module places) is empty in the source and counted where it is
   written. Not listed: the script hashes of a content security policy, a library proven by the SBOM, and the version and date a release
   sets (RELEASE_MARK, only at those constants and only in that form).

   COMMANDS
     node tools/core-literals.js                 shows what is new and what has to be lowered; writes nothing
     node tools/core-literals.js --lower         lowers the list to what is there; never raises
     node tools/core-literals.js --move          a literal that left one core file and stands in another one: its place moves along
     node tools/core-literals.js --allow --file <core file> --literal <as shown> --kind <kind> --reason <why it is code>
                                 [--count n] [--source <standard>] [--until <YYYY-MM-DD>]
     node tools/core-literals.js --first-record  writes the whole list; refused as soon as HEAD has one

   A NEW ENTRY is one literal in one file with its own reason (added). `until`: after that day the entry is a finding, a reminder to take
   the literal out. The stock from the first record has the reason of its kind (KINDS); it only sinks or moves: a stock entry raised by
   hand is a finding when two states are compared (kern-inventur --gegen, every commit).

   WHAT IT CANNOT SEE  a name (function, variable, key that is read somewhere) that is a word of content; 0, 1 and 2; one literal replaced by the same
   literal in the same file; a line inside a template that starts like a comment; a wrong reason. The patterns of kern-inventur.js stay
   in force beside it. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const LIST = 'tools/core-literals.json';
const CLASS = 'literals';

/* ── Kinds ───────────────────────────────────────────────────────────────── */
/* The first rule that fits decides; it reads the literal and, for numbers, the line. The kind sorts the stock and gives its reason. It does
   not decide what is allowed: that is the list alone. */
const KINDS = Object.freeze({
  'calculation': 'a number in a calculation, a comparison or an index; a value a person reads or a rule sets comes from a module',
  'byte': 'a number of a file format or a character set: offset, tag, character code, mask',
  'schema-step': 'the number of a schema version in the migration of older depots',
  'limit': 'a technical upper limit for length, count or size; it protects against input that is too large',
  'duration': 'a technical waiting time of the program; a term a person or a law sets comes from a module',
  'pattern': 'a regular expression that checks or splits a technical form',
  'separator': 'punctuation, white space or digits without a letter: syntax of code, markup or a file format',
  'text-key': 'the key of a text in a language module, not the text',
  'placeholder': 'a place that a text from a module leaves open, or the neutral rule that joins two of them when the module has none',
  'markup-fragment': 'a piece of HTML or SVG structure without text',
  'selector': 'a CSS selector, custom property or media query the code looks up; the value comes from the design module',
  'media-type': 'a media type (IANA) or a list of file types for a file dialog',
  'file-ending': 'a file name, path or ending of the program itself',
  'address': 'an address or name space: scheme, URN, DID, XML name space',
  'crypto-name': 'an algorithm, curve or type name (JOSE, COSE, Web Crypto)',
  'standard-name': 'a capitalised name set by a standard or the browser (HL7 FHIR, vCard, iCalendar, PDF, HTTP, DOM)',
  'code-name': 'an identifier inside the code: key, id, class, event, state, message code',
  'format-fragment': 'a fixed piece of a file format or of a browser value (PDF, XMP, vCard, ACL, CSS function)',
  'attribute': 'an attribute of the page skeleton: id, class, role, data-…, type; visible texts are filled in from a module',
  'skeleton-text': 'text of the page skeleton without a word: a sign, a number, a form number',
  'key': 'a key of an object that no code of the core reads: an option of the browser or of a library, an element of a file format',
  'name-read': 'a place that reads `.name`: the field of a record, a file, a person',
  'visibility': 'a style rule that only shows and hides (U2-ADR-473)',
  'protective-limit': 'a lower bound that protects the person and that no module may undercut; only with its own entry',
  'sentence-end': 'a mark behind a text that does not end a sentence although it looks like it (the start of a path); only with its own entry',
  'function-name': 'the name of a function read as a value; only with its own entry',
  'open-finding': 'does not belong here and is waiting to be moved out; only with its own entry and the place that will hold it',
});
const ONLY_ADDED = new Set(['protective-limit', 'sentence-end', 'function-name', 'open-finding']);
const PDF_OR_RDF = /^(?:\/[A-Z]|<<|0 0 $| 0 R| \] >>|<\/?(?:pdf|rdf|dc|xmp|x):|<\?|@prefix|[;>^<(;) ]*(?:<#|acl:|foaf:)|(?:EMAIL|TEL|ADR|DTSTART|BEGIN|END)[;:]|\.TEL;|\) >>)|acl:/;
const TEXT_RULES = [
  ['separator', /^[^\p{L}]*$/u],
  ['format-fragment', PDF_OR_RDF],
  ['text-key', /^[\w-]+:[\w-][\w.-]*\.(?:text|label|titel|hinweis|notiz|zusatz)$|^(?:strings|issuer|studio|teiler|hilfe):/],
  ['placeholder', /^(?:[^\p{L}{}]*\{\{?[\w:|]+\}\}?)+[^\p{L}{}]*$|^\{\w+:?$/u],
  ['media-type', /^\*?(?:application|audio|image|text|video)\/(?:[a-z0-9.+-]+|\*)(?:,.*)?$|^(?:\.[a-z0-9]+,)+.*$|^,\.[a-z]+,/],
  ['address', /^(?:https?|mailto|tel|data|urn|did|javascript|vbscript|shlink|file):|^xmlns:?\w*=|^\w+:\/\//],
  ['crypto-name', /^(?:AES|ECDH|ECDSA|ES\d|Ed25519|EdDSA|HKDF|HMAC|ML-DSA|OKP|P-\d{3}|PBES2|PBKDF2|RSA|RSASSA|SHA-|S256|A(?:128|256)GCM|AKP|EC$|JWS|JWT|JsonWebKey|DPoP)/],
  ['markup-fragment', /<\/?[a-zA-Z!]|^[^<]*[\w"'] ?\/?>|[\w-]+=(?:"|$)|^"[^"]*$|^&#?\w+;$|^ (?:checked|disabled|hidden|selected|open|playsinline)\b/],
  ['selector', /^[.#[][\w[#.-].*$(?<!\.(?:json|jsonld|js|html|php|css|pdf|png|gif|ttf|svg|zip|xml|xlf|txt|vcf|jwe|jws|jwt|jose|vdkey|vivodepot|jwk))|^--|^\((?:display|max|min|pointer|prefers)|\[data-|^[a-z]+\[|^[a-z]+(?:\d?, ?[a-z]+)+/],
  ['file-ending', /^[\w./-]*\.(?:json|jsonld|js|html|php|css|pdf|png|gif|ttf|svg|zip|xml|xlf|txt|vcf|jwe|jws|jwt|jose|vdkey|vivodepot|webmanifest|jwk)$|^\.{0,2}\/[\w./-]+$/],
  ['standard-name', /^[A-Z][A-Za-z0-9]*(?:[ ./:-][\w.:/]*)*$/],
  ['code-name', /^\([a-zA-Z ]+\)$|^[^\s<>]*$|^ ?[a-z][\w-]*(?: [\w-]+)* ?$|: $/],
];
const NUMBER_RULES = [
  ['schema-step', /schemaVersion|SchemaVersion|SCHEMA_VERSION|_upgradeSteps|UPGRADE_STAGES|Migration/i],
  ['duration', /setTimeout|_MS\b|dauer|expires|\biat\b|\bexp\b|ablauf|86400|\b3600|\b60000/],
  ['byte', /charCodeAt|fromCharCode|getUint|setUint|0x|<<|>>|bytes\[|\bc === \d|\bd >= 48|_der|Uint8Array|subarray|b\[|\btext\(o/],
  ['limit', /MAX|GRENZE|HOECHSTENS|LIMIT|STELLEN|STUFEN|length [<>]=? ?\d|length [!=]== \d|slice\(|\.repeat\(|1024|size [<>]|groesse/i],
];
function kindOf({ type, key, code }) {
  if (type === 'number') { const rule = NUMBER_RULES.find(([, re]) => re.test(code)); return rule ? rule[0] : 'calculation'; }
  if (type === 'pattern') return 'pattern';
  if (type === 'key') return 'key';
  if (type === 'name') return key.startsWith(NAME_OF) ? 'function-name' : 'name-read';
  if (type === 'style') return 'visibility';
  if (type === 'markup') return key.startsWith('text: ') ? 'skeleton-text' : 'attribute';
  if (key.startsWith(BEHIND)) return 'sentence-end';
  const s = key.slice(1, -1); const rule = TEXT_RULES.find(([, re]) => re.test(s));
  return rule ? rule[0] : 'format-fragment';
}

/* ── Reading ─────────────────────────────────────────────────────────────── */
const TRIVIAL = new Set(['0', '1', '2']);
const LONG = 160;
const INVISIBLE = /[^\P{C}\n\t]|[^\S \n\t]|\p{M}/gu;
const show = (s) => s.replace(INVISIBLE, (c) => '\\u{' + c.codePointAt(0).toString(16) + '}').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
const short = (s) => (s.length <= LONG ? s : s.slice(0, 80) + '… (' + s.length + ' characters, sha256 ' + crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12) + ')');
const textKey = (s) => "'" + short(show(s)) + "'";
const PLAIN = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
const decode = (s) => s.replace(/\\(?:u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|\r?\n|([^]))/g, (m, a, b, c, d) => {
  if (a || b || c) { const n = parseInt(a || b || c, 16); return n <= 0x10ffff ? String.fromCodePoint(n) : m; }
  return d === undefined ? '' : (Object.hasOwn(PLAIN, d) ? PLAIN[d] : d);
});

/* Literals of a script. `teile` are the pieces of codeZerlegen. → [{ type, key, at }] */
/* A mark that ends a sentence, put behind a text (`text + '.'`, `${text}.`, `text + '.</b> '`): the sentence belongs in a language module,
   the mark with it. It is a literal of its own and never stock. A mark with more code behind it (`a + '.' + b`: path, number, file name)
   or in front of a name (`'.' + name`) does not end a sentence. */
const BEHIND = 'behind a text: ';
const SENTENCE_END = /^(?:<\/[^>]*>)*[.!?\u3002\uff01\uff1f\u061f\u06d4\u0964\u0589]+(?=$|[\s<\u00a0]|&nbsp;)/;
function endsSentence(teile, i, s, code) {
  const m = SENTENCE_END.exec(s); if (!m) return false;
  const x = teile[i]; const before = teile[i - 1]; const next = teile[i + 1];
  const joined = x.mitte !== undefined || (before && before.c === '+') || (before && before.c === '(' && teile[i - 2] && teile[i - 2].wort === 'concat');
  if (!joined) return false;
  if (m[0].length < s.length) return true;
  if (x.c === '${') return false;                                // `${a}.${b}`
  return !(next && next.c === '+') || (teile[i + 2] && teile[i + 2].t !== undefined && /^(?:$|[\s<])/.test(teile[i + 2].t));
}
/* `.name` can make a text of the name of a function. Every `.name` that is read is counted per file; read from a function of the file,
   a class or a constructor it is a literal of its own and never stock. */
const NAME_OF = 'name of a function: ';
function functionsIn(teile) {
  const names = new Set(['constructor']); const others = new Set(); const word = (i) => teile[i] && teile[i].wort; const sign = (i) => teile[i] && teile[i].c;
  const close = (i) => { let depth = 0; for (let k = i; k < teile.length; k += 1) { if (sign(k) === '(') depth += 1; if (sign(k) === ')' && (depth -= 1) === 0) return k; } return teile.length; };
  const arrow = (i) => sign(i) === '=' && sign(i + 1) === '>';
  for (let i = 0; i < teile.length; i += 1) {
    const w = word(i);
    if (w === 'function' || w === 'class') {
      const n = sign(i + 1) === '*' ? i + 2 : i + 1; if (word(n)) names.add(word(n));
      if (w === 'function') { const open = word(n) ? n + 1 : n; for (let k = open, end = close(open); k < end; k += 1) if (word(k)) others.add(word(k)); }
    } else if (w === 'const' || w === 'let' || w === 'var') {
      const k = word(i + 3) === 'async' ? i + 4 : i + 3;
      const isFunction = sign(i + 2) === '=' && (word(k) === 'function' || word(k) === 'class' || (word(k) && arrow(k + 1)) || (sign(k) === '(' && arrow(close(k) + 1)));
      if (word(i + 1)) (isFunction ? names : others).add(word(i + 1));
    } else if (w && arrow(i + 1)) others.add(w);
    else if (sign(i) === '(' && !word(i - 1)) { const end = close(i); if (arrow(end + 1)) for (let k = i; k < end; k += 1) if (word(k)) others.add(word(k)); }
  }
  for (const n of others) names.delete(n);   // the same name for a record elsewhere in the file: counted as `.name`
  return names;
}
function ofFunction(teile, i, functions) {
  const x = teile[i]; if (!x) return null;
  if (x.wort) return functions.has(x.wort) && !(teile[i - 1] && teile[i - 1].c === '.' && x.wort !== 'constructor') ? NAME_OF + x.wort : null;
  if (x.c !== ')') return null;
  let depth = 0; for (let k = i; k >= 0; k -= 1) { if (teile[k].c === ')') depth += 1; if (teile[k].c === '(' && (depth -= 1) === 0) { const w = teile[k + 1] && teile[k + 1].wort; return w === 'function' || w === 'class' ? NAME_OF + '(' + w + ')' : null; } }
  return null;
}
function fromScript(code, codeZerlegen) {
  const { teile } = codeZerlegen(code);
  const out = []; const functions = functionsIn(teile);
  const text = (raw, at, i) => { const s = decode(raw); if (s !== '') out.push({ type: 'text', key: (endsSentence(teile, i, s, code) ? BEHIND : '') + textKey(s), at }); };
  for (let i = 0; i < teile.length; i += 1) {
    const x = teile[i];
    if (x.t !== undefined) {
      if (code[x.a] !== '`' && code[x.b - 1] !== code[x.a]) out.push({ type: 'text', key: 'unfinished ' + textKey(decode(x.t)), at: x.a });   // cut off by what the reader takes for a comment
      else text(x.t, x.a, i);
    }
    else if (x.mitte !== undefined) text(x.mitte, x.a, i);
    else if (x.c === '${') text(code.slice(x.a + 1, x.b - 2), x.a, i);
    else if (x.c === 'n' && x.wort === undefined) {
      const f = teile[i + 1]; const flags = f && f.wort && f.a === x.b && /^[a-z]+$/.test(f.wort) ? f.wort : '';
      if (flags) i += 1;
      out.push({ type: 'pattern', key: short(show(code.slice(x.a, x.b) + flags)), at: x.a });
    } else if (x.c === 'n' && x.wort && !/^\d/.test(x.wort)) {
      const before = teile[i - 1]; const next = teile[i + 1];
      if (next && next.c === ':' && before && (before.c === '{' || before.c === ',')) out.push({ type: 'key', key: 'key ' + x.wort, at: x.a });
      else {
        out.push({ type: 'used', key: x.wort, at: x.a });
        if (x.wort === 'name' && before && before.c === '.') out.push({ type: 'name', key: ofFunction(teile, i - 2, functions) || '.name', at: x.a });
      }
    } else if (x.c === 'n' && /^\d/.test(x.wort)) {
      let raw = x.wort; const start = teile[i - 1]; const before = teile[i - 2];
      if (start && start.c === '.' && start.b === x.a && !(before && before.b === start.a && (before.t !== undefined || /[n)\]]/.test(before.c)))) raw = '.' + raw;
      else if (teile[i + 1] && teile[i + 1].c === '.' && teile[i + 1].a === x.b && !/^0[xob]/i.test(raw)) {
        i += 1; const y = teile[i + 1];
        if (y && y.wort !== undefined && y.a === teile[i].b && /^\d/.test(y.wort)) { raw += '.' + y.wort; i += 1; }
      }
      if (/^[\d._]+e$/i.test(raw) && teile[i + 1] && /[+-]/.test(teile[i + 1].c) && teile[i + 2] && /^\d+$/.test(teile[i + 2].wort || '')) { raw += teile[i + 1].c + teile[i + 2].wort; i += 2; }
      const value = Number(raw.replace(/_/g, '').replace(/n$/, ''));
      const key = Number.isNaN(value) ? raw : String(value);
      if (!TRIVIAL.has(key)) out.push({ type: 'number', key, at: x.a });
    }
  }
  return out;
}

const TAG = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ATTRIBUTE = /([^\s=/"'>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const CSP_HASH = /\s*'sha(?:256|384|512)-[A-Za-z0-9+/]{43,86}={0,2}'/g;   // follows from the scripts, set by the tool that writes the policy
function fromMarkup(code, tools) {
  const out = []; let last = 0;
  const text = (a, b) => { for (const m of code.slice(a, b).matchAll(/[^\n]+/g)) { const s = m[0].replace(/\s+/g, ' ').trim(); if (s) out.push({ type: 'markup', key: 'text: ' + short(show(s)), at: a + m.index + m[0].search(/\S/) }); } };
  for (const m of code.matchAll(TAG)) {
    text(last, m.index); last = m.index + m[0].length;
    const isPolicy = /content-security-policy/i.test(m[3]);
    for (const a of m[3].matchAll(ATTRIBUTE)) {
      const name = a[1].toLowerCase(); let value = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4];
      const at = m.index + 1 + m[1].length + m[2].length + a.index;
      if (name === 'style') { for (const x of fromStyle([{ code: value, z: at }], tools.cssLesen)) out.push({ ...x, at }); continue; }
      if (/^on[a-z]+$/.test(name)) { for (const x of fromScript(value, tools.codeZerlegen)) out.push({ ...x, at }); continue; }
      if (isPolicy && name === 'content') value = value.replace(CSP_HASH, '');
      out.push({ type: 'markup', key: name + '="' + short(show(value.replace(/\s+/g, ' ').trim())) + '"', at });
    }
  }
  text(last, code.length);
  return out;
}

function fromStyle(pieces, cssLesen) {
  const { angaben, koepfe } = cssLesen(pieces);
  const one = (s) => short(show(s.replace(/\s+/g, ' ').trim()));
  const out = []; const seen = new Set();
  for (const a of angaben) {
    out.push({ type: 'style', key: a.prop + ': ' + one(a.wert), at: a.z });
    if (a.sel && !seen.has(a.sel)) { seen.add(a.sel); out.push({ type: 'style', key: 'selector ' + one(a.sel), at: a.z }); }
  }
  for (const k of koepfe) out.push({ type: 'style', key: one(k.text), at: k.z });
  return out;
}

/* A release sets version and date at these constants. The literal there is listed as one mark, whatever its number. */
const RELEASE_LINE = /^const (?:SCHALEN_STAND|STUDIO_FASSUNG|ISSUER_FASSUNG|LESE_FASSUNG|BUILD_DATUM|CACHE) = /;
const RELEASE_MARK = /^'(?:(?:vivodepot-shell-)?v(?:\d+\.\d+\.)?\d{1,5}|20\d\d-[01]\d-[0-3]\d)'$/;
const releaseMark = (x) => (RELEASE_LINE.test(x.code) && RELEASE_MARK.test(x.key) ? "'release mark'" : x.key);

/* The reader takes a comment mark inside a string for a comment. Such a string is read from the raw line, up to the first real comment. */
function hiddenStrings(z, raw, readers) {
  if (z.ctx !== 'script' || z.lang || z.code === raw || !/['"`].*(?:\/\*|\/\/).*['"`]/.test(raw)) return [];
  const out = [];
  for (const x of readers.codeZerlegen(raw).teile) {
    if (/^\/[/*]/.test(raw.slice(x.a, x.a + 2))) break;
    if (x.t !== undefined && /\/\*|\/\//.test(x.t) && !z.code.includes(x.t)) out.push({ type: 'text', key: textKey(decode(x.t)), nr: z.nr, code: raw });
  }
  return out;
}

/* All literals and names of one core file. `readers` are the readers of tools/kern-inventur.js. → [{ type, key, nr, code }] */
function readText(text, art, readers) {
  const out = []; const rawLines = text.split('\n'); let block = null; let length = 0;
  const close = () => {
    if (!block) return;
    const { ctx, lines, code, from } = block; block = null;
    if (ctx === 'style') { for (const x of fromStyle(lines.map((z) => ({ code: z.code, z })), readers.cssLesen)) out.push({ type: x.type, key: x.key, nr: x.at.nr, code: x.at.code }); return; }
    const lineAt = (at) => { let u = 0; let o = from.length - 1; while (u < o) { const m = (u + o + 1) >> 1; if (from[m] <= at) u = m; else o = m - 1; } return lines[u]; };
    const all = code.join('');
    for (const x of ctx === 'markup' ? fromMarkup(all, readers) : fromScript(all, readers.codeZerlegen)) { const z = lineAt(x.at); out.push({ type: x.type, key: x.key, nr: z.nr, code: z.code }); }
    for (const z of lines) out.push(...hiddenStrings(z, rawLines[z.nr - 1], readers));
  };
  for (const z of readers.zeilenLesen(text, art)) {
    if (!block || block.ctx !== z.ctx) { close(); block = { ctx: z.ctx, lines: [], code: [], from: [] }; length = 0; }
    block.lines.push(z); block.from.push(length); block.code.push(z.code + '\n'); length += z.code.length + 1;
  }
  close();
  return out.map((x) => ({ ...x, key: releaseMark(x) }));
}
/* The literals of a text on its own, without the names. */
const literalsOf = (text, art, readers) => readText(text, art, readers).filter((x) => x.type !== 'used' && x.type !== 'key');
/* Keys of objects without quotes: { Monday: 1 }. A key the code reads anywhere in the core (as a name or as a string) is a name. One that is
   read nowhere can only come out as a text, by Object.keys or in a file, and counts as a literal. */
const read = new Map();   // file and content → literals, so that a second state reads only what differs
function rawLiteralsIn(state, file, readers) {
  const id = file + '\n' + state.dateien.get(file); if (!read.has(id)) read.set(id, readFile(state, file, readers)); return read.get(id);
}
const namesUsed = new WeakMap();
function usedIn(state, readers) {
  if (!namesUsed.has(state)) {
    const used = new Set();
    for (const file of state.dateien.keys()) for (const x of rawLiteralsIn(state, file, readers) || []) { if (x.type === 'used') used.add(x.key); else if (x.type === 'text') used.add(x.key.slice(1, -1)); }
    namesUsed.set(state, used);
  }
  return namesUsed.get(state);
}
function literalsIn(state, file, readers) {
  const all = rawLiteralsIn(state, file, readers); if (!all) return null;
  const used = usedIn(state, readers);
  return all.filter((x) => x.type !== 'used' && !(x.type === 'key' && used.has(x.key.slice(4))));
}
/* Literals of a file in a state; null: not read here (a data file is a finding of its own, a library is proven by the SBOM). */
function readFile(state, file, readers) {
  const art = readers.artVon(file); const text = state.lesen(file);
  if (art === 'daten' || readers.bibliothekAusDatei(file, text)) return null;   // without its proof the library is a finding of kern-inventur.js
  return readText(art === 'html' ? readers.bibliothekenTrennen(text).rest : text, art, readers);
}

/* ── The list ────────────────────────────────────────────────────────────── */
const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const plus = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
function readList(text) {
  const list = JSON.parse(text);
  const stock = new Map(); const allowed = new Map();   // file → literal → count
  for (const [file, kinds] of Object.entries(list.files)) {
    const s = new Map(); for (const entries of Object.values(kinds)) for (const [key, n] of Object.entries(entries)) plus(s, key, n);
    stock.set(file, s); allowed.set(file, new Map(s));
  }
  for (const e of list.added) { if (!allowed.has(e.file)) allowed.set(e.file, new Map()); plus(allowed.get(e.file), e.literal, e.count); }
  return { list, stock, allowed };
}
const MIN_REASON = 20;
const today = () => new Date().toISOString().slice(0, 10);
function listErrors({ list }, day = today()) {
  const out = []; const reasons = new Map(); const seen = new Set();
  for (const [file, kinds] of Object.entries(list.files)) for (const [kind, entries] of Object.entries(kinds)) {
    if (!own(KINDS, kind) || ONLY_ADDED.has(kind)) out.push([file, 'kind "' + kind + '" is not a kind of the stock']);
    for (const [key, n] of Object.entries(entries)) if (!Number.isInteger(n) || n < 1) out.push([file, key + ': the count is not a whole number above 0']);
  }
  for (const e of list.added) {
    if (!e || typeof e.file !== 'string' || typeof e.literal !== 'string' || !Number.isInteger(e.count) || e.count < 1) { out.push([LIST, 'an added entry needs file, literal and count']); continue; }
    const wrong = (what) => out.push([e.file, e.literal + ': ' + what]);
    if (!own(KINDS, e.kind)) wrong('unknown kind "' + e.kind + '"');
    if (typeof e.reason !== 'string' || e.reason.trim().length < MIN_REASON) wrong('no reason (at least ' + MIN_REASON + ' characters)');
    else if (reasons.has(e.reason) && reasons.get(e.reason) !== e.literal) wrong('the reason is the one of ' + reasons.get(e.reason) + '; one literal, one reason');
    else reasons.set(e.reason, e.literal);
    if (e.kind === 'standard-name' && !(typeof e.source === 'string' && e.source.trim().length > 3)) wrong('a name of a standard needs its source');
    if (e.until !== undefined && !/^\d{4}-\d\d-\d\d$/.test(e.until)) wrong('until is not a date'); else if (e.until < day) wrong('allowed until ' + e.until + ', now take it out: ' + e.reason);
    const id = e.file + '\n' + e.literal; if (seen.has(id)) wrong('listed twice under added'); seen.add(id);
  }
  return out;
}

/* ── Findings ────────────────────────────────────────────────────────────── */
const group = (literals) => { const m = new Map(); for (const x of literals) { if (!m.has(x.key)) m.set(x.key, []); m.get(x.key).push(x); } return m; };
const lineList = (nrs) => { const l = [...new Set(nrs)]; return (l.length > 1 ? 'lines ' : 'line ') + l.slice(0, 8).join(', ') + (l.length > 8 ? ' and ' + (l.length - 8) + ' more' : ''); };
/* Compares what stands in the files with the list. `before`: (file) → literals of an earlier state, to name the line that is new.
   → [{ file, key, count, listed, lines, literals }], count > listed: new; count < listed: to be lowered. */
function compare(state, allowed, readers, { skip = () => false, before = () => null } = {}) {
  const out = [];
  for (const file of new Set([...state.dateien.keys(), ...allowed.keys()])) {
    if (skip(file)) continue;
    const literals = state.dateien.has(file) ? literalsIn(state, file, readers) : [];
    if (literals === null) continue;
    const have = group(literals); const may = allowed.get(file) || new Map(); let earlier;
    for (const [key, all] of have) {
      const listed = may.get(key) || 0;
      if (all.length <= listed) { if (all.length < listed) out.push({ file, key, count: all.length, listed, lines: all.map((x) => x.nr), literals: all }); continue; }
      if (earlier === undefined) { const b = before(file); earlier = b && group(b); }
      const known = new Map(); if (earlier) for (const x of earlier.get(key) || []) plus(known, x.code.trim(), 1);
      let fresh = all.filter((x) => { const c = x.code.trim(); const n = known.get(c) || 0; if (n) known.set(c, n - 1); return !n; });
      if (!earlier || !fresh.length) fresh = all;
      out.push({ file, key, count: all.length, listed, lines: fresh.map((x) => x.nr), literals: all });
    }
    for (const [key, listed] of may) if (!have.has(key)) out.push({ file, key, count: 0, listed, lines: [1], literals: [] });
  }
  return out;
}
const total = (stock) => { const m = new Map(); for (const entries of stock.values()) for (const [key, n] of entries) plus(m, key, n); return m; };

/* The findings of a state for tools/kern-inventur.js; `earlier`: the states it is compared with. */
function literalFindings(state, readers, earlier = []) {
  const make = (file, nr, art, text, key = 'list', more = '') => ({ klasse: CLASS, datei: file, nr, gruppe: key.length > 70 ? key.slice(0, 69) + '…' : key, art, auszug: text + more, abdruck: crypto.createHash('sha256').update([CLASS, file, art, key, text].join('\n')).digest('hex').slice(0, 16) });
  const text = state.lesen(LIST); const old = earlier.map((s) => [s, s.lesen(LIST)]).filter(([, t]) => t != null);
  if (text == null) return old.length || /core-literals/.test(state.lesen('tools/kern-inventur.js') || '') ? [make(LIST, 1, 'list-missing', 'the closed list of literals is missing')] : [];
  let read; try { read = readList(text); } catch (_) { return [make(LIST, 1, 'list-unreadable', 'the closed list of literals is not readable')]; }
  const from = earlier[0];
  const out = compare(state, read.allowed, readers, { before: (file) => (from && from.dateien.has(file) ? literalsIn(from, file, readers) : null) })
    .map((d) => (d.count > d.listed
      ? make(d.file, d.lines[0], 'new-literal', d.count + ' in the file, ' + d.listed + ' listed', d.key, ', ' + lineList(d.lines))
      : make(d.file, d.lines[0], 'lower-the-list', d.count + ' in the file, ' + d.listed + ' listed: node tools/core-literals.js --lower', d.key)));
  for (const [file, what] of listErrors(read)) out.push(make(file, 1, 'list-entry', what));
  if (old.length) {   // the stock moves or sinks, it never grows
    const then = old.map(([, t]) => { try { return total(readList(t).stock); } catch (_) { return new Map(); } });
    for (const [key, n] of total(read.stock)) { const max = Math.max(...then.map((m) => m.get(key) || 0)); if (n > max) out.push(make(LIST, 1, 'stock-raised', 'stock ' + max + ' → ' + n + ', a new place needs its own entry with a reason (--allow)', key)); }
  }
  return out;
}

/* ── Writing ─────────────────────────────────────────────────────────────── */
const byName = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);
/* One literal, one line, sorted: two changes meet in the same line only when they change the same literal. */
function listText({ files, added }) {
  const q = JSON.stringify; const order = Object.keys(KINDS); const id = (e) => e.file + '\n' + e.literal;
  const kindText = ([kind, entries]) => '   ' + q(kind) + ': {\n' + Object.entries(entries).sort(byName).map(([k, n]) => '    ' + q(k) + ': ' + n).join(',\n') + '\n   }';
  const fileText = ([file, kinds]) => '  ' + q(file) + ': {\n' + Object.entries(kinds).filter(([, e]) => Object.keys(e).length).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)).map(kindText).join(',\n') + '\n  }';
  return ['{', ' "purpose": ' + q('Closed list of the core lock: every literal in the core, per file and kind, with its count. Rules, kinds and commands: tools/core-literals.js') + ',',
    ' "kinds": {', Object.entries(KINDS).map(([k, v]) => '  ' + q(k) + ': ' + q(v)).join(',\n'), ' },',
    ' "added": [', [...added].sort((a, b) => byName([id(a)], [id(b)])).map((e) => '  ' + q(e)).join(',\n'), ' ],',
    ' "files": {', Object.entries(files).sort(byName).map(fileText).join(',\n'), ' }', '}'].filter((x) => x !== '').join('\n') + '\n';
}
/* Everything as stock, except what has its own entry in `added` already. */
function record(state, readers, added = []) {
  const files = {}; const kept = [];
  for (const file of [...state.dateien.keys()].sort()) {
    const literals = literalsIn(state, file, readers); if (!literals || !literals.length) continue;
    const free = new Map();
    for (const e of added.filter((x) => x.file === file)) { const n = Math.min(e.count, literals.filter((x) => x.key === e.literal).length); if (n) { kept.push({ ...e, count: n }); free.set(e.literal, n); } }
    const kinds = files[file] = {};
    for (const x of literals) {
      const n = free.get(x.key) || 0; if (n) { free.set(x.key, n - 1); continue; }
      const kind = kindOf(x); const entries = kinds[kind] = kinds[kind] || {}; entries[x.key] = (own(entries, x.key) || 0) + 1;
    }
  }
  return { files, added: kept };
}
/* Takes `n` places of a literal away from a file: the stock first, then the entry with a reason. → how many came from the stock */
function take(list, file, key, n) {
  let left = n;
  for (const entries of Object.values(list.files[file] || {})) { const m = Math.min(left, own(entries, key) || 0); if (m) { entries[key] -= m; left -= m; if (!entries[key]) delete entries[key]; } }
  const fromStock = n - left;
  for (const e of list.added) if (left && e.file === file && e.literal === key) { const m = Math.min(left, e.count); e.count -= m; left -= m; }
  list.added = list.added.filter((e) => e.count > 0);
  if (list.files[file] && !Object.values(list.files[file]).some((e) => Object.keys(e).length)) delete list.files[file];
  return fromStock;
}
function move(list, up, down, say) {
  const n = Math.min(up.count - up.listed, down.listed - down.count); if (n < 1) return false;
  const reasoned = list.added.find((e) => e.file === down.file && e.literal === up.key); const entry = reasoned && { ...reasoned };
  const stock = take(list, down.file, up.key, n);
  if (stock) { const kind = kindOf(up.literals[up.literals.length - 1]); const kinds = list.files[up.file] = list.files[up.file] || {}; const entries = kinds[kind] = kinds[kind] || {}; entries[up.key] = (own(entries, up.key) || 0) + stock; }
  if (n > stock) { const there = list.added.find((e) => e.file === up.file && e.literal === up.key); if (there) there.count += n - stock; else list.added.push({ ...entry, file: up.file, count: n - stock }); }
  up.listed += n; down.listed -= n; say('moved   ' + up.key + '  ' + down.file + ' → ' + up.file + (n > 1 ? ' (' + n + ')' : ''));
  return true;
}

function main(argv) {
  const readers = require('./kern-inventur.js').LITERAL_READERS;
  const options = { '--lower': 0, '--move': 0, '--allow': 0, '--first-record': 0, '--repo': 1, '--file': 1, '--literal': 1, '--kind': 1, '--reason': 1, '--source': 1, '--count': 1, '--until': 1 };
  const o = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!Object.hasOwn(options, argv[i])) throw new Error('unknown option ' + argv[i]);
    if (!options[argv[i]]) o[argv[i].slice(2)] = true; else { if (argv[i + 1] === undefined) throw new Error(argv[i] + ' without a value'); o[argv[i].slice(2)] = argv[i += 1]; }
  }
  const repo = path.resolve(o.repo || path.join(__dirname, '..')); const state = readers.standBaum(repo);
  const say = (s) => process.stdout.write(s + '\n'); const write = (list) => fs.writeFileSync(path.join(repo, LIST), listText(list));
  let head = null; try { head = readers.standCommit(repo, 'HEAD'); } catch (_) { /* no commit yet */ }
  const text = state.lesen(LIST);
  if (o['first-record']) {
    if (head && head.lesen(LIST) != null) throw new Error('HEAD has a list already; new literals only with --allow');
    write(record(state, readers, text ? JSON.parse(text).added : [])); say('[core-literals] first record written'); return 0;
  }
  if (text == null) throw new Error('no list: ' + LIST);
  const { list, allowed } = readList(text);
  if (o.allow) {
    if (!o.file || !o.literal || !o.kind || !o.reason) throw new Error('--allow needs --file, --literal, --kind and --reason');
    const count = Number(o.count || 1);
    const d = compare(state, allowed, readers, { skip: (f) => f !== o.file }).find((x) => x.key === o.literal && x.count > x.listed);
    if (!d || d.count - d.listed < count) throw new Error(o.literal + ' is not new in ' + o.file + (d ? ' that often' : '') + '; write it as the overview shows it');
    const there = list.added.find((x) => x.file === o.file && x.literal === o.literal);
    if (there) { there.count += count; there.reason += '; ' + o.reason; }
    else list.added.push({ file: o.file, literal: o.literal, count, kind: o.kind, reason: o.reason, ...(o.source ? { source: o.source } : {}), ...(o.until ? { until: o.until } : {}) });
    const errors = listErrors({ list }).filter(([f]) => f === o.file); if (errors.length) throw new Error(errors[0][1]);
    write(list); say('[core-literals] added: ' + o.file + '  ' + o.literal); return 0;
  }
  let diff = compare(state, allowed, readers, { before: (file) => (head && head.dateien.has(file) ? literalsIn(head, file, readers) : null) });
  let changed = false;
  if (o.move) for (const up of diff) for (const down of diff) if (up.key === down.key && up.count > up.listed && down.count < down.listed) changed = move(list, up, down, say) || changed;
  if (o.lower) for (const d of diff) if (d.count < d.listed) { take(list, d.file, d.key, d.listed - d.count); say('lowered ' + d.file + '  ' + d.key + '  ' + d.listed + ' → ' + d.count); d.listed = d.count; changed = true; }
  if (changed) write(list);
  diff = diff.filter((d) => d.count !== d.listed);
  for (const d of diff) say(d.count > d.listed ? 'new     ' + d.file + ':' + lineList(d.lines).replace(/^lines? /, '') + '  ' + d.key + '  ' + d.listed + ' → ' + d.count + '  (looks like ' + kindOf(d.literals[0]) + ')' : 'lower   ' + d.file + '  ' + d.key + '  ' + d.listed + ' → ' + d.count);
  const errors = listErrors({ list }); for (const [file, what] of errors) say('entry   ' + file + '  ' + what);
  const fresh = diff.filter((d) => d.count > d.listed).length;
  say('[core-literals] ' + (diff.length || errors.length ? fresh + ' new, ' + (diff.length - fresh) + ' to lower, ' + errors.length + ' entries not valid. Text, design, law, content or format belongs in a module; code goes on the list with --allow.' : 'OK, every literal in the core is on the list.'));
  return diff.length || errors.length ? 1 : 0;
}

module.exports = { literalFindings, literalsOf, literalsIn, kindOf, readList, listErrors, listText, record, KINDS, LIST, CLASS };
if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.stderr.write('[core-literals] ' + String(e.message).split('\n')[0] + '\n'); process.exitCode = 2; }
}
