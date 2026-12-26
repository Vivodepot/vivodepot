'use strict';
/* The text that fits a number (outputs/text-for-number.js): the application has a text for exactly 1 and one for every other number; a language module
   writes further forms into the second one as an ICU plural message. Checked with an Arabic and a Polish sample module against the plural rules of the
   language, in the main file, the reader, the studio, the issuer, the key sharing page and the pod page. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../tools/lib/source-files.js');

const REPO = path.join(__dirname, '..');
const FILE = 'outputs/text-for-number.js';
const { choose } = S.functionsOf(FILE, fs.readFileSync(path.join(REPO, FILE), 'utf8'));
const rule = (language) => { const rules = new Intl.PluralRules(language); return (n) => rules.select(n); };

const POLISH = { one: 'jeden plik', other: '{n, plural, few {{n} pliki} many {{n} plików} other {{n} pliku}}' };
const ARABIC = { one: 'ملف واحد', other: '{n, plural, zero {لا ملفات} two {ملفان} few {{n} ملفات} many {{n} ملفًا} other {{n} ملف}}' };
const said = (texts, language, n) => choose(n, texts.one, texts.other, rule(language)).replace('{n}', String(n));

test('[Zahlform] Polnisch und Arabisch bekommen jede Form, die das Modul nennt', () => {
  assert.deepEqual([0, 1, 2, 4, 5, 12, 22, 25, 1.5].map((n) => said(POLISH, 'pl', n)),
    ['0 plików', 'jeden plik', '2 pliki', '4 pliki', '5 plików', '12 plików', '22 pliki', '25 plików', '1.5 pliku']);
  assert.deepEqual([0, 1, 2, 3, 10, 11, 99, 100, 103].map((n) => said(ARABIC, 'ar', n)),
    ['لا ملفات', 'ملف واحد', 'ملفان', '3 ملفات', '10 ملفات', '11 ملفًا', '99 ملفًا', '100 ملف', '103 ملفات']);
});

test('[Zahlform·Bestand] zwei einfache Texte ergeben in jeder Sprache dasselbe wie bisher: 1 die Einzahl, alles andere die Mehrzahl', () => {
  for (const language of ['de-DE', 'en-GB', 'fr-FR', 'el-GR', 'ar', 'pl', 'ja'])
    assert.deepEqual([0, 1, '1', 2, 21, 1000000].map((n) => choose(n, 'E', 'M {n}', rule(language))), ['M {n}', 'E', 'E', 'M {n}', 'M {n}', 'M {n}'], language);
});

test('[Zahlform·Grenzen] die Einzahl mit dem Wort „ein“ steht nie bei einer anderen Zahl; ohne Regel oder Form gilt other; ein unlesbarer Text bleibt stehen', () => {
  const french = { one: 'un fichier', other: '{n, plural, one {{n} fichier} other {{n} fichiers}}' };
  assert.deepEqual([0, 1, 2].map((n) => said(french, 'fr', n)), ['0 fichier', 'un fichier', '2 fichiers']);
  for (const missing of [undefined, null]) assert.deepEqual([choose('1', missing, POLISH.other, rule('pl')), choose(1, missing, french.other, rule('fr'))], ['{n} pliku', '{n} fichier'], 'without a text for 1 the second text counts');
  assert.equal(choose(21, 'E', '{n, plural, one {{n} файл} other {{n} файла}}', rule('ru')), '{n} файл');
  assert.equal(choose(5, 'E', '{n, plural, =5 {genau} other {M}}', rule('de')), 'genau');
  assert.equal(choose(2, 'E', POLISH.other, undefined), '{n} pliku');
  assert.equal(choose(2, 'E', POLISH.other, () => { throw new Error('unknown language'); }), '{n} pliku');
  for (const broken of ['{n, plural, few {a}}', '{n, plural, other {a}', '{n, plural, other {a}} rest', '{n}, plural', '']) assert.equal(choose(2, 'E', broken, rule('pl')), broken, broken);
});

test('[Zahlform·Rot-Beweis] eine Fassung, die nur Einzahl und Mehrzahl kennt, und eine, die der Regel der Sprache die Einzahl überlässt, fallen auf', () => {
  const source = fs.readFileSync(path.join(REPO, FILE), 'utf8');
  const variant = (from, to) => {
    assert.equal(source.split(from).length - 1, 1, 'precondition: the place stands once: ' + from);
    return S.functionsOf(FILE, source.replace(from, () => to)).choose;
  };
  const twoForms = variant('try { name = category(n); }', "try { name = 'other'; }");
  assert.equal(choose(2, POLISH.one, POLISH.other, rule('pl')), '{n} pliki');
  assert.equal(twoForms(2, POLISH.one, POLISH.other, rule('pl')), '{n} pliku', 'without the plural rule 2 gets the wrong form');
  const byRule = variant('exactlyOne = n === 1;', "exactlyOne = category(n) === 'one';");
  assert.equal(choose(0, 'un fichier', '{n} fichiers', rule('fr')), '{n} fichiers');
  assert.equal(byRule(0, 'un fichier', '{n} fichiers', rule('fr')), 'un fichier', 'French counts 0 as one: the text would name one file where there is none');
});

test('[Zahlform·Haupt- und Lese-App] nachZahl folgt der Sprache der Oberfläche und der eines Dokuments', () => {
  const { ladeKern } = require('./load-kern.js'), { ladeLesen } = require('./load-lesen.js');
  const L = ladeLesen();
  for (const [name, nachZahl] of [['Hauptdatei', ladeKern().V.nachZahl], ['Lese-App', vm.runInContext('nachZahl', L.sandbox)]]) {
    assert.equal(nachZahl(3, POLISH.one, POLISH.other, 'pl'), '{n} pliki', name);
    assert.equal(nachZahl(3, POLISH.one, POLISH.other), '{n} pliku', name + ': Deutsch kennt few nicht');
    assert.equal(nachZahl(1, POLISH.one, POLISH.other), 'jeden plik', name);
  }
});

test('[Zahlform·Modul] ein Sprachmodul mit weiteren Formen kommt ganz an', () => {
  const V = require('./load-kern.js').ladeKern().V;
  const r = V.textsatzModulPruefen({ sprache: 'pl', moduleVersion: 1, texte: { 'strings:situationNichtGedruckt.text': POLISH.other } });
  assert.equal(r.gueltig, true);
  assert.equal(Object.values(r.texte)[0], POLISH.other);
  assert.deepEqual(r.verworfene, []);
});

test('[Zahlform·Eine Quelle] jede Anwendung bekommt dieselbe Datei vom Bau, ohne sie gilt die Mehrzahl', () => {
  const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8'), body = read(FILE);
  for (const file of ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html', 'vivodepot-vc-issuer.html', 'vivodepot-schluessel-teilen.html', 'pod/bruecke.js']) {
    const source = read(file);
    assert.match(source, /SOURCE-FILE:BEGIN outputs\/text-for-number\.js[^\n]*\nconst TEXT_FOR_NUMBER = null;/, file);
    assert.ok(S.insertSourceFiles(source, read).includes('const TEXT_FOR_NUMBER = source_text_for_number();'), file);
    assert.ok(!source.includes('function source_text_for_number'), file + ' trägt keine eigene Fassung');
  }
  assert.ok(body.startsWith('/*'));
  assert.match(require('../tools/lib/seiten-fertigen.js').dienstseiteFertigen(require('../tools/lib/seiten-fertigen.js').moduleLesen(), 'pod')['bruecke.js'], /source_text_for_number\(\)/);
});
