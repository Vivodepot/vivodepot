'use strict';
/* Seit dem Entscheid vom 29.11.2026 nimmt das Produkt kein Modul unsigniert ein, außer ab Werk, inhaltsgleich und aus der
   eigenen Auslieferung. Kein sichtbarer Studio-Text darf sagen, bei anderen Modul-Arten reiche unsigniert (07.12.2026).
   Gelesen werden die Texte, wie das Studio sie eingebacken trägt, in jeder Sprache.
   ROT-BEWEIS: der gepflanzte Satz unten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { texteJeSprache } = require('./studio-lesefassung.js');

const VERALTET = /übrigen Modul-Arten reicht unsigniert|unsigned is not enough|anderen fünf reicht/i;
const funde = (texte) => Object.keys(texte).filter((k) => VERALTET.test(texte[k]));

test('[Studio·NurSigniert] kein Studio-Text sagt, bei anderen Modul-Arten reiche unsigniert', () => {
  const t = texteJeSprache();
  assert.ok(Object.keys(t).length >= 2, 'mindestens zwei Sprachen eingebacken');
  for (const sp of Object.keys(t)) assert.deepEqual(funde(t[sp]), [], sp);
  assert.match(t.de['studio:farbeSchriftartLogoUndName.text'], /wirkt erst nach der Zertifizierung/);
  assert.match(t.en['studio:farbeSchriftartLogoUndName.text'], /only takes effect after certification/);
});

test('[Studio·NurSigniert·Rot-Beweis] der alte Satz wird gefunden', () => {
  assert.deepEqual(funde({ 'studio:x.text': 'anders als bei den übrigen Modul-Arten reicht unsigniert nicht' }), ['studio:x.text']);
  assert.deepEqual(funde({ 'studio:x.text': 'unlike the other module types, unsigned is not enough' }), ['studio:x.text']);
});
