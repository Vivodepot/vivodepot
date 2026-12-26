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
  /* Das Markup trägt seit 23.12.2026 nur noch die Kennung: hier steht der Text der Quellsprache wieder an seiner Stelle, vor der zweiten. */
  /* Die Gestaltung liegt im Modul; gelesen wird sie aus seinen Quellen, am Ende des Stil-Blocks. */
  const stil = ['studio-stil', 'studio-stil-spaet'].map((n) => fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'stil', n + '.css'), 'utf8')).join('\n');
  /* Die Listen im Markup setzt der Bau aus dem Registermodul ein; hier stehen ihre Zeilen an ihrer Stelle. */
  const mitListen = require('../tools/lib/studio-register.js').markupEinsetzen(html, require('../tools/lib/studio-register.js').registerLesen());
  const mitText = require('../tools/lib/studio-fertigen.js').mitStudioGrundstil(mitListen)
    .replace(/(<style id="studio-stil">[\s\S]*?)(<\/style>)/, (m, a, b) => a + stil + b)
    .replace(/(<([a-z0-9]+)[^>]*\sdata-t(-html)?="(studio:[^"]+)"[^>]*>)(<\/\2>)/g, (m, auf, tag, roh, k, zu) => (
      typeof q[k] === 'string' ? auf + (roh ? q[k] : q[k].replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')) + zu : m))
    .replace(/ data-t-(ph|aria)="(studio:[^"]+)"/g, (m, art, k) => (
      typeof q[k] === 'string' ? ' ' + (art === 'ph' ? 'placeholder' : 'aria-label') + '="' + attribut(q[k]) + '"' + m : m))
    .replace(/\bTQ\('(studio:[A-Za-z0-9_.]+)'\)/g, (m, k) => (typeof q[k] === 'string' ? jsLiteral(q[k]) : m));
  /* Zeichen als Symbole stehen seit 23.12.2026 im Erscheinungsbild-Modul; hier stehen sie wieder an ihrer Stelle, im Code und im Markup. */
  const zeichen = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'studio-glyphs.json'), 'utf8'));
  const aus = mitText
    .replace(/\buiGlyph\('([A-Za-z]+)'\)( \+ ' ')?/g, (m, k, danach) => (typeof zeichen[k] === 'string' ? jsLiteral(zeichen[k] + (danach ? ' ' : '')) : m))
    .replace(/(<span data-glyph="([A-Za-z]+)">)(<\/span>)/g, (m, auf, k, zu) => (typeof zeichen[k] === 'string' ? auf + zeichen[k] + zu : m))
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
