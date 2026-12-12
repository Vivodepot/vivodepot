#!/usr/bin/env node
'use strict';
/* pro-dok-textsatz-backen.js — aus einem de/en-Paar eines Logikmoduls wird ein Template plus Textsatz-Schlüssel (05.12.2026).
   Liest vivodepot-<id>-logikmodul.json und -en.json, schreibt die englischen Texte unter `dok:<id>…` in die Daten-Datei und
   entfernt die -en.json. Unterscheiden sich die beiden in etwas anderem als den Texten, bricht es ab und schreibt nichts.
   Danach: textsatz-de-modul-erzeugen.js, textsatz-en-modul-erzeugen.js, textsatz-pro-modul-erzeugen.js.

   Aufruf: node tools/pro-dok-textsatz-backen.js <id> [<id> …] [--vorlagen <ordner>] [--daten <datei>] */
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { logikModulTexte, logikModulGeruest, logikModulIds, vorlagePfad } = require('./lib/logikmodul-textsatz.js');

const VORLAGEN = path.join(__dirname, 'templates');   // zuschnitt-privat: Vorgabe-Ordner mit Pro-Templates; die Probe gibt --vorlagen
const DATEN = path.join(__dirname, 'textsatz-en-pro-dok-daten.js'); // zuschnitt-privat: englische Texte der Pro-Dokumente, bleibt drinnen; das Werkzeug ist öffentlich
const NAME = 'TEXTSATZ_EN_PRO_DOK';

function dateiInhalt(texte) {
  return "'use strict';\n"
    + '/* Die englischen Texte der Pro-Dokumente unter `dok:<id>…` (Form: tools/lib/logikmodul-textsatz.js). Quelle des englischen\n'
    + '   Wortlauts, seit je Modul nur noch ein Template besteht; angelegt von tools/pro-dok-textsatz-backen.js, danach hier gepflegt. */\n'
    + 'const ' + NAME + ' = ' + JSON.stringify(texte, null, 2) + ';\n'
    + 'module.exports = { ' + NAME + ' };\n';
}

function backen(ids, { vorlagen = VORLAGEN, daten = DATEN } = {}) {
  const bestand = fs.existsSync(daten) ? Object.assign({}, require(path.resolve(daten))[NAME]) : {};
  const neu = {};
  const entfernen = [];
  for (const id of ids) {
    const dePfad = vorlagePfad(vorlagen, id);
    const enPfad = dePfad.replace(/\.json$/, '-en.json');
    const de = JSON.parse(fs.readFileSync(dePfad, 'utf8'));
    const en = JSON.parse(fs.readFileSync(enPfad, 'utf8'));
    if (de.id !== id) throw new Error(path.basename(dePfad) + ' trägt die id „' + de.id + '“, erwartet „' + id + '“.');
    if (!isDeepStrictEqual(logikModulGeruest(de), logikModulGeruest(en))) throw new Error(id + ': de und en unterscheiden sich nicht nur in den Texten.');
    neu[id] = logikModulTexte(en);
    entfernen.push(enPfad);
  }
  const alle = [...new Set(logikModulIds(bestand).concat(ids))].sort();
  const texte = {};
  for (const id of alle) {
    Object.assign(texte, neu[id] || Object.fromEntries(Object.entries(bestand).filter(([k]) => logikModulIds({ [k]: 1 })[0] === id)));
  }
  fs.writeFileSync(daten, dateiInhalt(texte));
  for (const p of entfernen) fs.rmSync(p);
  return { ids, anzahl: Object.keys(texte).length };
}

function main(argv) {
  const opt = {}; const ids = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--vorlagen') opt.vorlagen = argv[++i];
    else if (argv[i] === '--daten') opt.daten = argv[++i];
    else ids.push(argv[i]);
  }
  if (!ids.length) { console.error('Aufruf: node tools/pro-dok-textsatz-backen.js <id> [<id> …] [--vorlagen <ordner>] [--daten <datei>]'); process.exit(2); }
  const r = backen(ids, opt);
  console.log('pro-dok-textsatz: ' + r.ids.join(', ') + ' gebacken, ' + r.anzahl + ' Schlüssel in der Daten-Datei');
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error('pro-dok-textsatz: ' + e.message); process.exit(1); }
}
module.exports = { backen, dateiInhalt };
