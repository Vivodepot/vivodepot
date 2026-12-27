'use strict';
/* A product of your own is built from a recipe file outside the repository, without changing a file here (card 1056).
   - [Same way]  a recipe that only names a base gives the bytes of that product: no second way of building.
   - [Own words] a recipe with a language module of its own gives a product that carries its texts and not those of the base.
   - [Refused]   what is not clear ends the build with the reason, and nothing is written. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = path.join(__dirname, '..'), TOOL = path.join(REPO, 'tools', 'produkt-konfektionieren.js');
const LANGUAGE = 'textsatz-en-modul.json';
let dir, count = 0;
before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recipe-file-')); });
after(() => fs.rmSync(dir, { recursive: true, force: true }));

function build(recipe, more = []) {
  const place = path.join(dir, 'r' + (++count)), out = path.join(place, 'out'), file = path.join(place, 'recipe.json');
  fs.mkdirSync(place, { recursive: true });
  fs.writeFileSync(file, typeof recipe === 'string' ? recipe : JSON.stringify(recipe));
  return { place, out, run: () => spawnSync(process.execPath, [TOOL, '--rezept', file, '--ziel', out, ...more], { cwd: place, encoding: 'utf8' }) };
}
const product = (b, name) => fs.readFileSync(path.join(b.out, name, 'vivodepot.html'), 'utf8');

test('[Recipe file·Same way] a recipe with a base alone gives the bytes of the base', () => {
  const own = build({ name: 'my-product', base: 'privat-en' }), r = own.run();
  assert.equal(r.status, 0, r.stderr);
  const none = path.join(own.place, 'none.json');
  fs.writeFileSync(none, '[]');
  const ref = spawnSync(process.execPath, [TOOL, '--slug', 'privat-en', '--bundle', none, '--ziel', own.out], { cwd: REPO, encoding: 'utf8' });
  assert.equal(ref.status, 0, ref.stderr);
  assert.ok(product(own, 'my-product') === product(own, 'privat-en'), 'byte for byte the same');
});

test('[Recipe file·Own words] a language module beside the recipe replaces the one of the base', () => {
  const module = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', LANGUAGE), 'utf8')), key = 'strings:einstTitel.text', word = 'Settings of the probe product';
  const texts = [module, ...Object.values(module)].find((o) => o && typeof o === 'object' && typeof o[key] === 'string');
  assert.ok(texts, 'precondition: the module carries ' + key);
  texts[key] = word;
  const b = build({ name: 'my-product', base: 'privat-en', without: [LANGUAGE], modules: ['my-language.json'] });
  fs.writeFileSync(path.join(b.place, 'my-language.json'), JSON.stringify(module));
  const r = b.run();
  assert.equal(r.status, 0, r.stderr);
  assert.ok(product(b, 'my-product').includes(word));
});

test('[Recipe file·Own words·Rot-Beweis] without the own module the product does not carry the word, and its bytes are those of the base', () => {
  const b = build({ name: 'my-product', base: 'privat-en' }), r = b.run();
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!product(b, 'my-product').includes('Settings of the probe product'));
});

const REFUSED = {
  'the name of a product of this project': [{ name: 'privat-en', base: 'privat-en' }, /name of a product of this project/],
  'a name that leaves the folder': [{ name: '../x', base: 'privat-en' }, /"name" is missing or not valid/],
  'an unknown base': [{ name: 'my-product', base: 'nobody' }, /"base" is not known: nobody/],
  'an unknown entry': [{ name: 'my-product', base: 'privat-en', module: [] }, /Unknown entry in the recipe: module/],
  'an exclusion that meets nothing': [{ name: 'my-product', base: 'privat-en', without: ['nothing.json'] }, /does not have: nothing\.json/],
  'a module that is not there': [{ name: 'my-product', base: 'privat-en', modules: ['gone.json'] }, /The module cannot be read/],
  'no module at all': [{ name: 'my-product' }, /names no module/],
  'text that is not JSON': ['{', /The recipe is not valid JSON/],
};
for (const [what, [recipe, reason]] of Object.entries(REFUSED)) {
  test('[Recipe file·Refused] ' + what, () => {
    const b = build(recipe), r = b.run();
    assert.equal(r.status, 1);
    assert.match(r.stderr, reason);
    assert.ok(!fs.existsSync(b.out), 'nothing is written');
  });
}
test('[Recipe file·Refused] together with --slug', () => {
  const b = build({ name: 'my-product', base: 'privat-en' }, ['--slug', 'privat-en']), r = b.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /stands alone/);
  assert.ok(!fs.existsSync(b.out));
});
