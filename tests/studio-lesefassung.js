'use strict';
/* Lesefassung des Studios für Wortlaut-Proben (02.12.2026).
   Seit die Oberflächentexte des Studios im Studio-Textsatz stehen (tools/textsatz-<sprache>-studio-modul.json, im Code `T()`,
   im Markup `data-t`, `data-t-html`, `data-t-ph`, `data-t-aria`), steht im Quelltext an ihrer Stelle nur die Kennung. Proben,
   die einen Wortlaut an seiner Stelle prüfen, lesen diese Fassung: jede Kennung trägt wieder die Texte der Quellsprache und
   der zweiten Sprache der Probe an ihrer Stelle, im Code als `L('…', '…'` (die übrigen Argumente bleiben), im Markup als
   `data-en="…"` usw. Mit `{ tabellen: true }` stehen auch die Kennungen in Tabellen (`['typ', 'studio:…']`) wieder als die
   beiden Texte da (`['typ', 'Deutsch', 'English']`); diese Fassung ist nur zum Lesen, nicht zum Laden.
   Die Datei selbst bleibt unberührt und kommt ohne diese Fassung aus (keine L(),
   keine data-en). */
const fs = require('node:fs');
const path = require('node:path');
const { studioModule } = require('../tools/build-studio-textsatz.js');

const REPO = path.join(__dirname, '..');
const STUDIO = path.join(REPO, 'vivodepot-studio.html');

function texteJeSprache() {
  return Object.fromEntries(studioModule().map((m) => [m.sprache, m.texte]));
}
const jsLiteral = (s) => '\'' + String(s).replace(/\\/g, '\\\\').replace(/'/g, '\\\'').replace(/\n/g, '\\n') + '\'';
const attribut = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

function studioLesefassung(html = fs.readFileSync(STUDIO, 'utf8'), { quelle = 'de', zweite = 'en', tabellen = false } = {}) {
  const t = texteJeSprache(), q = t[quelle] || {}, z = t[zweite] || {};
  const text = (je, k) => (typeof je[k] === 'string' ? je[k] : (typeof q[k] === 'string' ? q[k] : k));
  const aus = html
    .replace(/\bT\('(studio:[A-Za-z0-9_.]+)'/g, (m, k) => 'L(' + jsLiteral(text(q, k)) + ', ' + jsLiteral(text(z, k)))
    .replace(/\sdata-t(-html|-ph|-aria)?="(studio:[A-Za-z0-9_.]+)"/g, (m, art, k) => ' data-en' + (art || '') + '="' + attribut(text(z, k)) + '"');
  if (!tabellen) return aus;
  return aus.replace(/'(studio:[A-Za-z0-9_.]+)'/g, (m, k) => (typeof q[k] === 'string' ? jsLiteral(text(q, k)) + ', ' + jsLiteral(text(z, k)) : m));
}

// Der Text einer Kennung in einer Sprache, mit Rückfall auf die Quellsprache (wie `T()` im Studio).
function studioText(kennung, sprache = 'de', quelle = 'de') {
  const t = texteJeSprache();
  const je = t[sprache] || {}, q = t[quelle] || {};
  return typeof je[kennung] === 'string' ? je[kennung] : q[kennung];
}

module.exports = { studioLesefassung, studioText, texteJeSprache };
