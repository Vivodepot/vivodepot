'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   recipe-file.js — a product of your own from a recipe file, without changing this repository
   ────────────────────────────────────────────────────────────────────────────
   A recipe says which modules go into a product. The recipes of this project stand in tools/lib/vier-produkte.js; everybody else writes a
   file of their own, wherever it lies:

     {
       "name": "my-product",                      the folder the product is written to; small letters, digits, single hyphens
       "base": "privat-en",                       optional: start from the modules of this product
       "without": ["textsatz-en-modul.json"],     optional: file names of the base that stay out
       "modules": ["my-language.json"]            your own modules, paths relative to the recipe file
     }

   Built with: node tools/produkt-konfektionieren.js --rezept <file> [--ziel <folder>]
   Nothing is guessed: an unknown entry, a name that belongs to a product of this project, a file that is not there or an exclusion that
   meets nothing ends the build with the reason. What a module may do is decided by the build and by the app, not here.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const ENTRIES = Object.freeze(['name', 'base', 'without', 'modules']);
const isListOfTexts = (x) => Array.isArray(x) && x.every((t) => typeof t === 'string' && t.trim() !== '');

function readJson(file, what) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new Error(what + ' cannot be read: ' + file + ' (' + (e.code || e.message) + ')'); }
  try { return JSON.parse(text); } catch (e) { throw new Error(what + ' is not valid JSON: ' + file + ' (' + e.message + ')'); }
}

/* Returns { slug, base, moduleFiles } or throws with the reason. `products` and `filesOf` come from vier-produkte.js, `validName` from the build. */
function readRecipeFile(file, { products, filesOf, validName }) {
  const recipeFile = path.resolve(file), recipe = readJson(recipeFile, 'The recipe');
  if (!recipe || typeof recipe !== 'object' || Array.isArray(recipe)) throw new Error('The recipe has to be an object: ' + recipeFile);
  const unknown = Object.keys(recipe).filter((k) => !ENTRIES.includes(k));
  if (unknown.length) throw new Error('Unknown entry in the recipe: ' + unknown.join(', ') + '. Known: ' + ENTRIES.join(', ') + '.');
  const { name, base, without = [], modules = [] } = recipe, names = products.map((p) => p.slug);
  if (!validName(name)) throw new Error('"name" is missing or not valid: small letters, digits and single hyphens.');
  if (names.includes(name)) throw new Error('"name" is the name of a product of this project: ' + name + '. Choose one of your own.');
  if (!isListOfTexts(without) || !isListOfTexts(modules)) throw new Error('"without" and "modules" are lists of texts.');

  let fromBase = [];
  if (base !== undefined) {
    const product = products.find((p) => p.slug === base);
    if (!product) throw new Error('"base" is not known: ' + base + '. Known: ' + names.join(', ') + '.');
    fromBase = filesOf(product);
  }
  const baseNames = fromBase.map((f) => path.basename(f)), missed = without.filter((n) => !baseNames.includes(n));
  if (missed.length) throw new Error('"without" names a file that the base does not have: ' + missed.join(', ') + '. The base has: ' + (baseNames.join(', ') || 'nothing') + '.');

  const own = modules.map((m) => path.resolve(path.dirname(recipeFile), m));
  for (const f of own) {
    const module = readJson(f, 'The module');
    if (!module || typeof module.modulTyp !== 'string') throw new Error('The module has no "modulTyp": ' + f);
  }
  const moduleFiles = fromBase.filter((f) => !without.includes(path.basename(f))).concat(own);
  const twice = moduleFiles.filter((f, i) => moduleFiles.indexOf(f) !== i);
  if (twice.length) throw new Error('A module is named twice: ' + twice.join(', '));
  if (!moduleFiles.length) throw new Error('The recipe names no module: "base" or "modules" is needed.');
  return { slug: name, base, moduleFiles };
}

module.exports = { readRecipeFile };
