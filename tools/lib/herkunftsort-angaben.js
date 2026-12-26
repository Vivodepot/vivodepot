'use strict';
/* ═════════════════════════════════════════════════════════════════
   herkunftsort-angaben.js — der Block HERKUNFTSORT_ANGABEN: erzeugen, lesen, einsetzen, Rezepte prüfen
   ─────────────────────────────────────────────────────────────────
   Die unersetzbaren Angaben am Herkunftsort (Name der Urheberin, Lizenzkennung) stehen in EINEM Modul
   (tools/herkunftsort-angaben.json). Kern und Lese-App tragen den leeren Platz mit der Prüfsumme des Moduls; der Bau füllt ihn in jedem
   Produkt (tools/lib/bibliotheken-einsetzen.js, insertAuthorship) und bricht ab, wenn das Modul fehlt oder abweicht. Im gebauten Text
   steht überall derselbe Block (Spezifikation 34.7 „Eine Quelle“, 22, 34.9).
   Die Region ist DAUERHAFT markiert (`HERKUNFTSORT-ANGABEN:BEGIN — DAUERHAFT`): kein Schnitt nimmt die Urheberin mit, die Prüfung
   tools/herkunftsort-pruefen.js schneidet dauerhafte Regionen nicht heraus.

   DREI LESER, EINE QUELLE: der Kern (zur Laufzeit), der Konfektionierer (beim Erzeugen: `rezeptPruefen`) und
   tools/herkunftsort-pruefen.js (Invariante 34.7) lesen den Block aus dem gebauten Text, keiner eine zweite Liste.
   ═════════════════════════════════════════════════════════════════ */
// Lesen und Prüfen des Blocks (blockFinden, angabenLesen, rezeptPruefen) liegen in EINER Umsetzung, im kopierten Abschnitt von tools/lib/produkt-text-erzeugen.js (selbstenthalten, der Worker
// bekommt sie mit der Kopie); hier stehen sie unter ihren Namen für den Erzeuger, die Prüfung und die Tests.
const PTE = require('./produkt-text-erzeugen.js');
const EINSETZEN = require('./bibliotheken-einsetzen.js');
const QUELLE_PFAD = ['..', 'herkunftsort-angaben.json'];
const ANFANG = PTE.HERKUNFTSORT_BLOCK_ANFANG;
const ENDE = PTE.HERKUNFTSORT_BLOCK_ENDE;
const blockFinden = PTE.herkunftsortBlockFinden;
const angabenLesen = PTE.herkunftsortAngabenLesen;
const rezeptPruefen = PTE.herkunftsortRezeptPruefen;

const quelleLesen = (pfad) => JSON.parse(quelleRoh(pfad));

/* Die Region mit einer Konstante darin. In der Quelldatei ist die Konstante leer (`leererBlock`), im gebauten Text gefüllt (`blockErzeugen`); die
   Prüfsumme im Kopf legt fest, welches Modul der Bau einsetzen darf. */
function _block(zeile, roh) {
  return [
    ANFANG + '; der Bau setzt die Angaben aus tools/herkunftsort-angaben.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. sha256-' + require('node:crypto').createHash('sha256').update(roh, 'utf8').digest('hex') + ' */',
    '/* Die Angaben, die am Herkunftsort UNERSETZBAR sind (Spezifikation 34.7): der Name der Urheberin und die Lizenzkennung. `schluessel` = die Textsatz-Schlüssel',
    '   des Herkunftsorts und die Platzhalter, die ihr Text tragen MUSS; `{urheberin}` und `{lizenz}` lösen aus DIESER Konstante auf, nie aus dem Branding; `{marke}`',
    '   ist in diesen Schlüsseln nicht zulässig. Kein Schnitt nimmt die Region mit. Probe tests/herkunftsort-angaben-gleich.test.js. */',
    zeile,
    ENDE,
  ].join('\n');
}
const quelleRoh = (pfad) => require('node:fs').readFileSync(pfad || require('node:path').join(__dirname, ...QUELLE_PFAD), 'utf8');
const leererBlock = (roh) => _block(EINSETZEN.AUTHORSHIP_EMPTY, roh);
const blockErzeugen = (roh) => _block(EINSETZEN.authorshipLine(EINSETZEN.readAuthorship(roh)), roh);

/* Setzt den Block in einen Träger-Text: ersetzt einen vorhandenen, sonst hinter (`nach`) oder vor (`vor`) die Zeile mit `anker`. */
function einsetzen(text, block, anker, position) {
  const b = blockFinden(text);
  if (b) return text.slice(0, b.start) + block + text.slice(b.ende);
  const i = text.indexOf(anker);
  if (i < 0) throw new Error('Anker nicht gefunden: ' + anker);
  if (position === 'vor') {
    const zeilenAnfang = text.lastIndexOf('\n', i) + 1;
    return text.slice(0, zeilenAnfang) + block + '\n\n' + text.slice(zeilenAnfang);
  }
  const zeilenEnde = text.indexOf('\n', i);
  return text.slice(0, zeilenEnde + 1) + '\n' + block + '\n' + text.slice(zeilenEnde + 1);
}

module.exports = { ANFANG, ENDE, quelleRoh, quelleLesen, leererBlock, blockErzeugen, blockFinden, angabenLesen, einsetzen, rezeptPruefen };
