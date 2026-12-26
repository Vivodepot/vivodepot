'use strict';
/* A schema may take more than before, never less: a file written for the edition that named the separators one by one stays valid. Three schemas carry the
   rules for numbers (text module, legal area, answer); the editions stand in docs/schema-fassungen.json. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const SCHEMAS = ['docs/textsatz-modul/textsatz-modul-schema.json', 'docs/rechtsraum-modul/rechtsraum-modul-schema.json', 'docs/template-generator/antwort-schema.json'];
const EARLIER = { dezimaltrenner: [',', '.', '\u066b'], tausendertrenner: ['.', ',', ' ', '', "'", '\u2019', '\u00a0', '\u202f', '\u066c'] };
const NEVER = ['1', '-', '#', '<', '"', ',,', 'a'];
function rulesIn(node, found = []) {
  if (!node || typeof node !== 'object') return found;
  for (const [name, value] of Object.entries(node)) { if (name in EARLIER && value && value.pattern) found.push([name, value.pattern]); rulesIn(value, found); }
  return found;
}

/* What is wrong with the rules of one schema: a sign of an earlier edition that is refused, a sign that must never pass, a rule that is missing. */
function findingsOf(schema) {
  const rules = rulesIn(schema);
  const found = Object.keys(EARLIER).filter((name) => !rules.some(([n]) => n === name)).map((name) => name + ' missing');
  for (const [name, pattern] of rules) {
    const re = new RegExp(pattern, 'u');
    for (const c of EARLIER[name]) if (!re.test(c)) found.push(name + ' refuses ' + JSON.stringify(c));
    for (const c of NEVER) if (re.test(c)) found.push(name + ' takes ' + JSON.stringify(c));
  }
  return found;
}
const read = (file) => fs.readFileSync(path.join(REPO, file), 'utf8');

test('[Schema·Trennzeichen] jedes Zeichen der früheren Fassungen gilt weiter, eine Ziffer oder ein Markup-Zeichen nie', () => {
  for (const file of SCHEMAS) assert.deepEqual(findingsOf(JSON.parse(read(file))), [], file);
});

test('[Schema·Trennzeichen·Rot-Beweis] ein Schema, das ein früheres Zeichen ablehnt, eine Ziffer annimmt oder die Regel verliert, fällt auf', () => {
  for (const file of SCHEMAS) {
    const changed = (name, change) => {
      const schema = JSON.parse(read(file));
      (function walk(node) {
        if (!node || typeof node !== 'object') return;
        for (const [key, value] of Object.entries(node)) { if (key === name && value && value.pattern) change(node, value); else walk(value); }
      })(schema);
      return findingsOf(schema);
    };
    assert.deepEqual([...new Set(changed('dezimaltrenner', (_, rule) => { rule.pattern = '^[,.]$'; }))], ['dezimaltrenner refuses "\u066b"'], file);
    assert.ok(changed('tausendertrenner', (_, rule) => { rule.pattern = '^.?$'; }).includes('tausendertrenner takes "1"'), file);
    assert.deepEqual(changed('dezimaltrenner', (node) => { delete node.dezimaltrenner; }), ['dezimaltrenner missing'], file);
  }
});

test('[Kern·Trennzeichen] der Kern nimmt ein Sprachmodul mit jedem früheren Zeichen an', () => {
  const V = require('./load-kern.js').ladeKern().V;
  for (const [name, signs] of Object.entries(EARLIER)) for (const c of signs) {
    const r = V.textsatzModulPruefen({ sprache: 'es', moduleVersion: 1, texte: { 'strings:situationNichtGedruckt.text': 'x' }, regeln: { [name]: c } });
    assert.equal(r.regeln[name], c, name + ' ' + JSON.stringify(c));
  }
});
