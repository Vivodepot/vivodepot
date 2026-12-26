'use strict';
/* The closed list of the core lock (tools/core-literals.js, tools/core-literals.json): every literal in the core is on the list, a new
   one or one that stands there more often is a finding of tools/kern-inventur.js with file, line and literal.
   The plantings run against the real core in memory: one literal is added to one file, the two states are compared as at a commit. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const KI = require('../tools/kern-inventur.js');
const CL = require('../tools/core-literals.js');

const REPO = path.join(__dirname, '..');
const TOOL = path.join(REPO, 'tools', 'core-literals.js');
const R = KI.LITERAL_READERS;
const base = R.standBaum(REPO);
const listJson = base.lesen(CL.LIST);
/* The core with other content in some files. */
const changed = (texts) => {
  const dateien = new Map(base.dateien);
  for (const [p, t] of Object.entries(texts)) { if (t === null) dateien.delete(p); else if (p !== CL.LIST) dateien.set(p, createHash('sha256').update(t).digest('hex')); }
  return { ...base, dateien, lesen: (p) => (Object.hasOwn(texts, p) ? texts[p] : base.lesen(p)) };
};
const findings = (texts) => CL.literalFindings(changed(texts), R, [base]);
/* Puts `line` behind the first line that `after` matches. → [text, number of the new line] */
const plant = (file, after, line) => {
  const lines = base.lesen(file).split('\n'); const i = lines.findIndex((z) => after.test(z)); assert.ok(i >= 0, file + ': no place for the planting');
  lines.splice(i + 1, 0, line); return [lines.join('\n'), i + 2];
};
const JS = /^\s*'use strict';\s*$/; const APP = /^(?:const|let) [\w$]+ = [^`/]*;(?: *\/\/.*)?$/; const BODY = /<body\b[^>]*>/; const CSS = /<style\b[^>]*>\s*$/;

/* [what, file, place, line, the literal as the finding names it] */
const REPORTED = [   // stayed green in the third examination of 24.12.2026
  ['fixed sorting language', 'formats/vcard.js', JS, "const order = (a, b) => a.localeCompare(b, 'sv');", "'sv'"],
  ['unit of measure', 'outputs/contact-card.js', JS, "const heat = (n) => n + ' \\u00b0F';", "' °F'"],
  ['paper size', 'vivodepot-studio.html', APP, 'const paper = [215.9, 279.4];', '215.9'],
  ['limit of blood pressure', 'pod/bruecke.js', JS, 'const high = (systolic) => systolic > 140;', '140'],
  ['form of address', 'share/anfrage.js', JS, "const greet = (name) => 'Mr. ' + name;", "'Mr. '"],
  ['colour from a list of numbers', 'share/empfangen.js', JS, "const tone = 'rgb(' + [12, 84, 140].join(',') + ')';", '84'],
  ['foreign authority', 'vivodepot.html', APP, "const body = 'NHS';", "'NHS'"],
  ['plural by an ending', 'vivodepot.html', APP, "const many = (word, n) => n > 1 ? word + 's' : word;", "'s'"],
  ['decimal comma', 'formats/csv.js', JS, "const decimal = (n) => String(n).replace('.', ',');", "','"],
];
const OWN = [
  ['template text', 'vivodepot.html', APP, 'const hello = (n) => `Dear ${n}, welcome`;', "', welcome'"],
  ['currency behind an amount', 'vivodepot.html', APP, 'const price = (n) => `${n} €`;', "' €'"],
  ['order of the date', 'vivodepot.html', APP, 'const day = (d, m, y) => `${m}/${d}/${y}`;', "'/'"],
  ['age of majority', 'vivodepot.html', APP, 'const adult = (years) => years >= 21;', '21'],
  ['text in the page', 'vivodepot.html', BODY, '<p>Hi</p>', 'text: Hi'],
  ['colour name in a style attribute', 'vivodepot.html', BODY, '<p style="color: teal"></p>', 'color: teal'],
  ['pattern with words', 'vivodepot-lesen.html', APP, 'const street = /\\b(?:rue|via)\\b/;', '/\\b(?:rue|via)\\b/'],
  ['words as object keys', 'vivodepot-lesen.html', APP, "const names = { 'mon': 1, 'mar': 2 };", "'mar'"],
  ['language of the page', 'vivodepot-lesen.html', BODY, '<div lang="pt"></div>', 'lang="pt"'],
  ['style rule', 'vivodepot-lesen.html', CSS, '.plan { letter-spacing: 3px; }', 'letter-spacing: 3px'],
  ['size written as hex', 'vivodepot-studio.html', APP, 'const wide = 0x2d3;', '723'],
  ['escaped word', 'vivodepot-studio.html', APP, "const yes = '\\x4f\\u0075i';", "'Oui'"],
  ['tooltip', 'vivodepot-studio.html', BODY, '<i title="ok?"></i>', 'title="ok?"'],
  ['script in an attribute', 'vivodepot-vc-issuer.html', BODY, '<i onclick="go(\'Sir\')"></i>', "'Sir'"],
  ['word from pieces', 'vivodepot-vc-issuer.html', APP, "const word = ['Fr', 'au'].join('');", "'Fr'"],
  ['word behind a comment mark in a string', 'vivodepot-vc-issuer.html', APP, "const odd = 'x /* Herr */ y';", "'x /* Herr */ y'"],
  ['code system', 'formats/fhir-ips.js', JS, "const sys = '2.16.840.1.113883.6.1';", "'2.16.840.1.113883.6.1'"],
  ['holiday', 'formats/icalendar.js', JS, 'const feast = [12, 26];', '26'],
  ['separator of a list', 'formats/isik.js', JS, "const list = (a) => a.join(' / ');", "' / '"],
  ['house number behind the street', 'outputs/contact-card.js', JS, 'const line = (street, no) => `${no}, ${street}`;', "', '"],
  ['point size', 'outputs/contact-card.js', JS, 'const size = 10.5;', '10.5'],
  ['value added tax', 'pod/bruecke.js', JS, 'const tax = (n) => n * 0.19;', '0.19'],
  ['error text in two words', 'pod/bruecke.js', JS, "const fail = () => { throw new Error('no luck'); };", "'no luck'"],
  ['time limit', 'share/anfrage.js', JS, 'const days = 42;', '42'],
  ['initials', 'share/empfangen.js', JS, "const org = 'WHO';", "'WHO'"],
  ['cache of a foreign page', 'sw.js', /^const CACHE = /, "const EXTRA = './extra.html';", "'./extra.html'"],
  ['ending of a year', 'migrations', null, 'const last = 2031;', '2031'],
  ['key type', 'crypto', null, "const curve = 'secp256k1';", "'secp256k1'"],
  ['score', 'checks', null, 'const pass = 0.8;', '0.8'],
  ['recipient', 'transfers', null, "const to = 'amt';", "'amt'"],
  ['full stop behind a text', 'formats/vcard.js', JS, "const say = (t) => t + '.';", "behind a text: '.'"],
  ['full stop behind a text in a page', 'vivodepot.html', APP, "const row = (t) => '<li>' + t + '.</li>';", "behind a text: '.</li>'"],
  ['full stop at the end of a template', 'vivodepot-lesen.html', APP, 'const say = (t) => `${t}.`;', "behind a text: '.'"],
  ['question mark behind a text', 'vivodepot-studio.html', APP, "const ask = (t) => t + '? ';", "behind a text: '? '"],
  ['full stop of another script', 'share/anfrage.js', JS, "const say = (t) => t + '\\u3002';", "behind a text: '\u3002'"],
  ['text as a key without quotes', 'vivodepot.html', APP, 'const days = Object.keys({ Montag: 1, Dienstag: 2 });', 'key Montag'],
  ['text from the name of a function', 'vivodepot.html', APP, 'function Nachname() {} const label = Nachname.name;', 'name of a function: Nachname'],
  ['text from the names of functions in a list', 'formats/vcard.js', JS, 'const labels = [function Rue() {}, function Via() {}].map((f) => f.name);', '.name'],
  ['title of a page', 'vivodepot-schluessel-teilen.html', BODY, '<h2>Ciao</h2>', 'text: Ciao'],
  ['phone prefix', 'abholen/abholen.js', JS, "const dial = '+41';", "'+41'"],
  ['word in the extension', 'firefox-erweiterung/background.js', null, "const label = 'Salut';", "'Salut'"],
];
/* A folder without a named file: its first script. */
const fileOf = (name) => (base.dateien.has(name) ? name : [...base.dateien.keys()].sort().find((p) => p.startsWith(name + '/') && p.endsWith('.js')));
const placeOf = (file, place) => { const lines = base.lesen(file).split('\n'); return place && lines.some((z) => place.test(z)) ? place : lines.some((z) => JS.test(z)) ? JS : /^const [\w$]+ = [^`/]*;$/; };
for (const [group, list] of [['reported', REPORTED], ['own', OWN]]) for (const [what, name, place, line, literal] of list) {
  test('[Core-Literals·Rot-Beweis] ' + group + ': ' + what + ' in ' + name, () => {
    const file = fileOf(name); assert.ok(file, name);
    const [text, nr] = plant(file, placeOf(file, place), line);
    const found = findings({ [file]: text });
    assert.ok(found.length > 0 && found.every((f) => f.klasse === CL.CLASS && f.datei === file && f.nr === nr && f.art === 'new-literal'), JSON.stringify(found));
    assert.ok(found.some((f) => f.gruppe === literal), literal + ' not in ' + found.map((f) => f.gruppe).join(' | '));
  });
}
test('[Core-Literals·Rot-Beweis] new files count too: a script in each folder, a page, a manifest', () => {
  for (const [file, text] of [['formats/neu.js', "x('Hut');\n"], ['outputs/neu.js', 'x(77);\n'], ['pod/neu.js', "x('Hut');\n"], ['share/neu.js', 'x(/hut/);\n'], ['bibliotheken/Neu.js', "x('Hut');\n"], ['neu.html', '<body><p>Hut</p></body>\n'], ['neu/manifest.json', '{ "name": "Hut" }\n']]) {
    assert.ok(KI.istKerndatei(file), file);
    assert.ok(findings({ [file]: text }).some((f) => f.datei === file && f.nr === 1 && /hut|77/i.test(f.gruppe)), file);
  }
});

test('[Core-Literals·Gegenprobe] the core is on the list: nothing new, nothing to lower, all entries valid', () => {
  assert.deepEqual(CL.literalFindings(base, R).map((f) => f.datei + ':' + f.nr + ' ' + f.gruppe + ' ' + f.auszug), []);
});
test('[Core-Literals·Gegenprobe] renamed function, moved lines, new comment, other quotes and a new release stay green', () => {
  const app = base.lesen('vivodepot.html');
  const name = /^function (_?[a-zA-Z]\w{9,})\(/m.exec(app)[1];
  assert.deepEqual(findings({ 'vivodepot.html': app.replace(new RegExp('(?<![\\w$\'"`-])' + name + '(?![\\w$\'"`-])', 'g'), 'renamedForTheProbe') }), []);
  assert.deepEqual(findings({ 'vivodepot.html': '\n\n' + app.replace(/^(function \w+\()/m, '/* moved: 140 mm, "Mr. " */\n\n$1') }), []);
  const issuer = base.lesen('vivodepot-vc-issuer.html');
  assert.deepEqual(findings({ 'vivodepot-vc-issuer.html': issuer.replace(/^const ISSUER_FASSUNG = 'v\d+';/m, "const ISSUER_FASSUNG = 'v99999';") }), []);
  assert.deepEqual(CL.literalsOf("a('x'); b(0x10); c(1);\n", 'js', R).map((x) => x.key), CL.literalsOf('a("\\u0078"); b(16);\n', 'js', R).map((x) => x.key));
});
test('[Core-Literals·Gegenprobe] a mark in a path, a number, a file name or a selector does not end a sentence; one that does is never stock', () => {
  const ends = (code) => CL.literalsOf(code + '\n', 'js', R).some((x) => x.key.startsWith('behind a text: '));
  for (const code of ["a + '.' + b", '`${a}.${b}`', "a + '.json'", "'.' + name", "name.split('.')", "a + '.5'", "[a, b].join('.')"]) assert.equal(ends(code), false, code);
  for (const code of ["a + '.'", "a + '.' + ' ' + b", "a + '.' + '</p>'", "a + '. ' + b", '`${a}. ${b}`', '`${a}!`', "a + '</b>.'", "a.concat('?')"]) assert.equal(ends(code), true, code);
  const list = JSON.parse(listJson); list.files['formats/vcard.js']['sentence-end'] = { "behind a text: '.'": 1 };
  assert.ok(findings({ [CL.LIST]: CL.listText(list) }).some((f) => f.art === 'list-entry'));
});
test('[Core-Literals·Gegenprobe] a key that is read somewhere in the core is a name; a name read from a function is never stock', () => {
  const keys = (text) => { const st = changed({ 'formats/neu.js': text }); return CL.literalsIn(st, 'formats/neu.js', R).filter((x) => x.type === 'key').map((x) => x.key); };
  assert.deepEqual(keys('const a = { hutgroesse: 1 };\n'), ['key hutgroesse']);
  assert.deepEqual(keys('const a = { hutgroesse: 1 }; b(a.hutgroesse);\n'), []);
  const ofFunction = (code) => CL.literalsOf(code + '\n', 'js', R).filter((x) => x.type === 'name').map((x) => CL.kindOf(x));
  for (const code of ['function A() {} b(A.name)', 'const A = (x) => x; b(A.name)', 'class A {} b(A.name)', 'b((function A() {}).name)', 'b(x.constructor.name)']) assert.deepEqual(ofFunction(code), ['function-name'], code);
  for (const code of ['b(person.name)', 'list.map((f) => f.name)', 'function f() {} list.map((f) => f.name)']) assert.deepEqual(ofFunction(code), ['name-read'], code);
});
test('[Core-Literals·Gegenprobe] a release mark only at the constant of the release', () => {
  assert.deepEqual(CL.literalsOf("const ISSUER_FASSUNG = 'v7';\nconst OTHER = 'v7';\nconst CACHE = 'Mr. ';\n", 'js', R).map((x) => x.key), ["'release mark'", "'v7'", "'Mr. '"]);
});
test('[Core-Literals·Rot-Beweis] a literal taken out: the finding says how to lower the list', () => {
  const [entry] = Object.entries(CL.readList(listJson).list.files['formats/vcard.js']['code-name']);
  const text = base.lesen('formats/vcard.js').split(entry[0]).join('null');
  const f = findings({ 'formats/vcard.js': text }).find((x) => x.gruppe === entry[0]);
  assert.ok(f && f.art === 'lower-the-list' && f.auszug.includes('--lower'), JSON.stringify(f));
});

const edited = (fn) => { const list = JSON.parse(listJson); fn(list); return findings({ [CL.LIST]: CL.listText(list) }); };
const entryFor = (x) => ({ file: 'formats/vcard.js', literal: "'sv'", count: 1, kind: 'code-name', reason: 'An invented reason, long enough for the rule', ...x });
const [vcard] = [plant('formats/vcard.js', JS, "const order = 'sv';")[0]];
const allowedWith = (x) => { const list = JSON.parse(listJson); list.added.push(entryFor(x)); return findings({ 'formats/vcard.js': vcard, [CL.LIST]: CL.listText(list) }); };
test('[Core-Literals·Gegenprobe] a new literal with its own entry is green, once', () => {
  assert.deepEqual(allowedWith({}), []);
  const list = JSON.parse(listJson); list.added.push(entryFor({}));
  const twice = findings({ 'formats/vcard.js': vcard.replace("const order = 'sv';", "const order = 'sv', again = 'sv';"), [CL.LIST]: CL.listText(list) });
  assert.deepEqual(twice.map((f) => f.art), ['new-literal']);
});
test('[Core-Literals·Rot-Beweis] no entry without a reason, a known kind, a source for a standard, or with the reason of another literal', () => {
  for (const x of [{ reason: '' }, { reason: 'needed' }, { reason: undefined }, { kind: 'other' }, { kind: 'standard-name' }, { reason: JSON.parse(listJson).added[0].reason }, { until: '2020-01-01' }, { until: 'soon' }, { count: 0 }]) {
    assert.ok(allowedWith(x).some((f) => f.art === 'list-entry'), JSON.stringify(x));
  }
  assert.deepEqual(allowedWith({ kind: 'standard-name', source: 'RFC 6350' }), []);
});
test('[Core-Literals·Rot-Beweis] an entry with a last day is a finding from the day after', () => {
  const read = CL.readList(JSON.stringify({ files: {}, added: [entryFor({ until: '2027-01-05' })] }));
  assert.deepEqual(CL.listErrors(read, '2027-01-05'), []); assert.equal(CL.listErrors(read, '2027-01-06').length, 1);
});
test('[Core-Literals·Rot-Beweis] stock raised by hand, list taken away, list not readable', () => {
  assert.ok(findings({ 'formats/vcard.js': vcard, [CL.LIST]: (() => { const l = JSON.parse(listJson); l.files['formats/vcard.js']['code-name']["'sv'"] = 1; return CL.listText(l); })() }).some((f) => f.art === 'stock-raised'));
  assert.ok(edited((l) => { l.files['formats/vcard.js']['separator']["','"] = 99; }).some((f) => f.art === 'stock-raised'));
  assert.deepEqual(findings({ [CL.LIST]: null }).map((f) => f.art), ['list-missing']);
  assert.deepEqual(CL.literalFindings(changed({ [CL.LIST]: null }), R).map((f) => f.art), ['list-missing']);
  assert.deepEqual(findings({ [CL.LIST]: '{' }).map((f) => f.art), ['list-unreadable']);
});
test('[Core-Literals·Gegenprobe] the kinds in the list are the kinds of the tool, the list is written in its own form', () => {
  const list = JSON.parse(listJson);
  assert.deepEqual(list.kinds, { ...CL.KINDS }); assert.equal(CL.listText(list), listJson);
});

test('[Core-Literals·Rot-Beweis] tools/kern-inventur.js carries the list at every commit, and the commands never write a new literal by themselves', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'core-literals-')); const env = ohneGitUmgebung();
  const git = (...a) => { const r = spawnSync('git', ['-C', d, ...a], { encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); };
  const write = (p, t) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), t); };
  const run = (tool, ...a) => { const r = spawnSync(process.execPath, [tool, '--repo', d, ...a], { encoding: 'utf8', env, cwd: d }); return { rc: r.status, out: r.stdout + r.stderr }; };
  const lock = () => run(path.join(REPO, 'tools', 'kern-inventur.js'), '--gegen', 'HEAD', '--index');
  const list = () => fs.readFileSync(path.join(d, CL.LIST), 'utf8');
  try {
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'probe@example.invalid'); git('config', 'user.name', 'Probe'); git('config', 'core.hooksPath', '/dev/null');
    write('a.js', "one('x');\n"); write('b.js', "two('y');\n"); write('tools/core-literals.json', '{"added":[],"files":{}}'); write('tools/kern-inventur-grundlinie.json', base.lesen(KI.GRUNDLINIE_REL));
    assert.equal(run(TOOL, '--first-record').rc, 0); git('add', '-A'); git('commit', '-q', '--no-gpg-sign', '-m', 'a');
    assert.equal(run(TOOL).rc, 0); assert.equal(lock().rc, 0, lock().out);
    write('a.js', "one('x');\none('zz');\n"); git('add', '-A');
    const before = list(); const shown = run(TOOL);
    assert.equal(shown.rc, 1); assert.match(shown.out, /new +a\.js:2 +'zz'/); assert.equal(run(TOOL, '--lower').rc, 1); assert.equal(run(TOOL, '--move').rc, 1); assert.equal(list(), before);
    assert.equal(run(TOOL, '--first-record').rc, 2); assert.equal(list(), before);
    const red = lock(); assert.equal(red.rc, 1, red.out); assert.match(red.out, /literals · a\.js:2 · 'zz'/);
    assert.equal(run(TOOL, '--allow', '--file', 'a.js', '--literal', "'zz'", '--kind', 'code-name').rc, 2);
    assert.equal(run(TOOL, '--allow', '--file', 'a.js', '--literal', "'qq'", '--kind', 'code-name', '--reason', 'A name that is not in the file').rc, 2);
    assert.equal(run(TOOL, '--allow', '--file', 'a.js', '--literal', "'zz'", '--kind', 'code-name', '--reason', 'The name of an invented state').rc, 0);
    git('add', '-A'); assert.equal(lock().rc, 0, lock().out); git('commit', '-q', '--no-gpg-sign', '-m', 'b');
    write('a.js', "one('zz');\n"); write('b.js', "two('y', 'x');\n"); const moved = run(TOOL, '--move'); assert.equal(moved.rc, 0, moved.out); git('add', '-A'); assert.equal(lock().rc, 0, lock().out);
    write('b.js', "two('y');\n"); git('add', '-A'); assert.equal(lock().rc, 1); assert.equal(run(TOOL, '--lower').rc, 0); git('add', '-A'); assert.equal(lock().rc, 0, lock().out);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
