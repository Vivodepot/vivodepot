'use strict';
/* Texte, die es nur in Pro gibt (18.12.2026): je Sprache eine Ergänzung neben dem gemeinsamen Sprachmodul. Der Erzeuger des
   Pro-Sprachmoduls hängt sie an; die Erzeuger der gemeinsamen Module nehmen ihre Kennungen heraus. Eine neue Sprache braucht nur eine
   neue Datei. Die Ergänzungen bleiben mit Pro drinnen; fehlt die Datei (öffentlicher Zuschnitt), ist die Ergänzung leer. */
const fs = require('node:fs');
const path = require('node:path');

const VERZ = path.join(__dirname, '..');
const MUSTER = /^textsatz-pro-ergaenzung-([a-z]{2})\.json$/;

function pfad(sprache) { return path.join(VERZ, 'textsatz-pro-ergaenzung-' + sprache + '.json'); }
function sprachen() { return fs.readdirSync(VERZ).map((n) => (n.match(MUSTER) || [])[1]).filter(Boolean).sort(); }
function proErgaenzung(sprache) {
  const p = pfad(sprache);
  if (!fs.existsSync(p)) return {};
  const m = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!m || m.sprache !== sprache || !m.texte || typeof m.texte !== 'object') throw new Error('Pro-Ergänzung ' + sprache + ': Form falsch.');
  for (const [k, t] of Object.entries(m.texte)) {
    if (typeof t !== 'string' || !t.trim()) throw new Error('Pro-Ergänzung ' + sprache + ': leerer Text für „' + k + '“.');
  }
  return Object.assign({}, m.texte);
}
/* Alle Ergänzungen tragen dieselben Kennungen; eine fehlende Übersetzung fällt hier auf, nicht erst im Produkt. */
function ergaenzungenPruefen() {
  const fehler = [];
  const alle = sprachen().map((s) => [s, Object.keys(proErgaenzung(s)).sort()]);
  const bezug = alle.find(([s]) => s === 'de');
  if (!bezug) return fehler;
  for (const [s, k] of alle) if (JSON.stringify(k) !== JSON.stringify(bezug[1])) fehler.push('Pro-Ergänzung ' + s + ': andere Kennungen als de');
  return fehler;
}

module.exports = { proErgaenzung, ergaenzungenPruefen, sprachen };
