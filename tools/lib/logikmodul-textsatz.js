'use strict';
/* Die Texte eines Logikmoduls als Textsatz-Schlüssel (05.12.2026): die eine Stelle in den Werkzeugen, die die Form kennt.
   Der Kern liest dieselbe Form in `_logikModulTexteAufloesen` (vivodepot.html); tests/logikmodul-sprache-im-textsatz.test.js
   hält beide zusammen. Anker eines Blocks ist seine `feldId`, sonst sein Index. `null` und der leere Text bekommen keinen
   Schlüssel. */
const fs = require('node:fs');
const path = require('node:path');

const AUSGABE_TEXTE = Object.freeze(['h1', 'herkunftText', 'unterschriftErsatzHinweis', 'fussText', 'toolbarHinweis', 'dateiBasis']);
const BLOCK_TEXTE = Object.freeze(['frage', 'luecke', 'pruefen']);
const BLOCK_LISTEN = Object.freeze(['texte']);
const FORMAT_LISTEN = Object.freeze(['beschriftungen', 'spaltenLuecken']);

/* Ruft `je(schluessel, text, setzen)` für jeden Text des Moduls, in fester Reihenfolge. */
function jederText(modul, je) {
  const wurzel = 'dok:' + modul.id;
  const eins = (objekt, name, schluessel) => {
    if (objekt && typeof objekt[name] === 'string' && objekt[name] !== '') je(schluessel, objekt[name], (w) => { objekt[name] = w; });
  };
  const liste = (objekt, name, schluessel) => {
    if (objekt && Array.isArray(objekt[name])) objekt[name].forEach((_, i) => eins(objekt[name], i, schluessel + '[' + i + ']'));
  };
  eins(modul, 'titel', wurzel + '.titel');
  (modul.abschnitte || []).forEach((ab, ai) => {
    const aK = wurzel + '#' + ai;
    eins(ab, 'titel', aK + '.titel');
    ((ab && ab.bloecke) || []).forEach((blk, bi) => {
      const bK = aK + '/' + ((blk && typeof blk.feldId === 'string' && blk.feldId) ? blk.feldId : String(bi));
      for (const n of BLOCK_TEXTE) eins(blk, n, bK + '.' + n);
      for (const n of BLOCK_LISTEN) liste(blk, n, bK + '.' + n);
      for (const n of FORMAT_LISTEN) liste(blk && blk.format, n, bK + '.' + n);
    });
  });
  for (const n of AUSGABE_TEXTE) eins(modul.dokAusgabe, n, wurzel + '.' + n);
}

/* Schlüssel → Text. Ein doppelter Schlüssel (zwei Blöcke mit derselben `feldId` in einem Abschnitt) bricht ab. */
function logikModulTexte(modul) {
  const texte = {};
  jederText(modul, (k, w) => {
    if (Object.prototype.hasOwnProperty.call(texte, k)) throw new Error('Schlüssel doppelt: ' + k);
    texte[k] = w;
  });
  return texte;
}

/* Das Modul ohne seine Texte: zwei Sprachfassungen eines Moduls müssen hier gleich sein. */
function logikModulGeruest(modul) {
  const kopie = JSON.parse(JSON.stringify(modul));
  jederText(kopie, (k, w, setzen) => setzen('\u0000'));
  return kopie;
}

const vorlagePfad = (dir, id) => path.join(dir, 'vivodepot-' + id + '-logikmodul.json');

/* Die Kennungen der Module, für die `daten` Schlüssel trägt. */
const logikModulIds = (daten) => [...new Set(Object.keys(daten).map((k) => k.slice('dok:'.length).split(/[.#]/)[0]))];

/* Die deutschen Schlüssel aus den deutschen Templates, für jedes Modul, das in `daten` (der anderen Sprache) steht. */
function deutscheTexteZu(daten, dir) {
  const texte = {};
  for (const id of logikModulIds(daten)) Object.assign(texte, logikModulTexte(JSON.parse(fs.readFileSync(vorlagePfad(dir, id), 'utf8'))));
  return texte;
}

module.exports = { logikModulTexte, logikModulGeruest, logikModulIds, deutscheTexteZu, vorlagePfad };
