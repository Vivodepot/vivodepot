'use strict';
/* The functions of a source file (crypto/, transfers/, U2-ADR-146, addendum 2026-12-23) for probes that read the text: `functionText('crypto/sd-jwt.js',
   'serialize')` returns one function, moved to the first column, as such a probe expects it from the kernel. A missing function is an error. */
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');

const sourceText = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
function functionText(file, name, text = sourceText(file)) {
  const m = new RegExp('^( +)(?:async )?function ' + name + '\\(', 'm').exec(text);
  if (!m) throw new Error(file + ' has no function ' + name);
  const end = text.indexOf('\n' + m[1] + '}\n', m.index);
  if (end < 0) throw new Error(file + ': the end of ' + name + ' is missing');
  return text.slice(m.index, end + m[1].length + 3).split('\n').map((line) => (line.startsWith(m[1]) ? line.slice(m[1].length) : line)).join('\n');
}

/* For probes that must turn red: the kernel with one line `code` at the start of the function of the source file or format `file`. It goes the way of
   the build, with the checksum brought up to date; the file on the disk stays as it is. */
const START = "\n  'use strict';\n";
function plantedText(file, code) {
  const before = sourceText(file);
  if (before.split(START).length !== 2) throw new Error(file + ' starts in another way');
  return before.replace(START, () => START + '  ' + code + '\n');
}
/* Every source file and format as { path: text }, and the same with the line `code` in one of them. An empty list is an error: a check over nothing
   would be green. */
function sourceTexts() {
  const files = require('../../tools/lib/source-files.js').allSourceFiles(ROOT);
  if (!files.length) throw new Error('no source files found');
  return Object.fromEntries(files.map((f) => [f.path, f.text]));
}
function textsWithPlanted(file, code) {
  const texts = sourceTexts();
  if (!Object.keys(texts).includes(file)) throw new Error(file + ' is in no list');
  return Object.assign(texts, { [file]: plantedText(file, code) });
}
/* Every line of these files that `pattern` finds, as 'path:line text', without comments. The functions of a source file are indented, so a probe that looks
   for functions at the start of a line does not see them; it asks here for what must not stand in them. `allowed` names lines with a reason, by path and
   a part of the line. */
function sourceFindings(pattern, { texts = sourceTexts(), allowed = [] } = {}) {
  const found = [];
  for (const [file, text] of Object.entries(texts)) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"\\\w])\/\/[^\n]*/g, '$1');
    code.split('\n').forEach((line, i) => {
      if (line.search(pattern) >= 0 && !allowed.some((one) => one.file === file && line.includes(one.part))) found.push(file + ':' + (i + 1) + ' ' + line.trim().slice(0, 160));
    });
  }
  return found;
}
/* What the kernel hands to these files: they reach nothing else. The text of every `_connected(NAME, { … });` and of FORMAT_KERNEL, by name. */
function handedOver(kernel = sourceText('vivodepot.html')) {
  const parts = {};
  for (const m of kernel.matchAll(/^const \w+ = _connected\((\w+), (\{(?:.*\}\);$|[\s\S]*?\n\}\);$))/gm)) parts[m[1]] = m[2];
  const table = /^const FORMAT_KERNEL = Object\.freeze\((\{[\s\S]*?\n\})\);$/m.exec(kernel);
  if (!table || (kernel.match(/= _connected\(/g) || []).length !== Object.keys(parts).length) throw new Error('what the kernel hands over is not read completely');
  return Object.assign(parts, { FORMAT_KERNEL: table[1] });
}
const LISTS = ['formats/formats.json', 'tools/source-files.json'];
function kernelWithPlanted(file, code) {
  const { createHash } = require('node:crypto');
  const { kernMitBibliotheken } = require('../../tools/lib/bibliotheken-einsetzen.js');
  const sum = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
  const before = sourceText(file);
  if (!LISTS.some((list) => sourceText(list).includes(sum(before)))) throw new Error(file + ' is in no list');
  const after = plantedText(file, code);
  const read = (name) => (name === file ? after : !fs.existsSync(path.join(ROOT, name)) ? null
    : LISTS.includes(name) ? sourceText(name).replace(sum(before), sum(after)) : sourceText(name));
  return kernMitBibliotheken(sourceText('vivodepot.html'), { holen: Object.assign((name) => read('bibliotheken/' + name + '.js'), { datei: read }) });
}
module.exports = { functionText, sourceText, sourceTexts, sourceFindings, handedOver, textsWithPlanted, kernelWithPlanted };
