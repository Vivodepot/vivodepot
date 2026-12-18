'use strict';
/* Der öffentliche Textsatz, der Kern und die Lese-App tragen keinen Pro-Inhalt (12.12.2026). Pro-Kennungen (`pro-…`, `dok:pro-…` und
   `pro-…` als eigener Namensteil, etwa `hilfe:pro-…`) stehen nur in den Modulen des Pro-Produkts; die Erzeuger der öffentlichen Module
   nehmen sie heraus. Ohne Ausnahme: die Bereiche der Pro-Produkte bekommt die Lese-App seit 18.12.2026 beim Bau aus dem Rezept (Platz
   AB_WERK_BEREICHE_BEKANNT), die Quelle trägt sie nicht mehr. Rot-Beweis: eine gepflanzte Pro-Kennung wird gefunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const PRO_KENNUNG = /(^|[.:#/])pro-/;
const PRO_IM_TEXT = /"(?:dok:pro-|pro-)/g;
const lies = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const proKennungen = (modul) => Object.keys(modul.texte || {}).filter((k) => PRO_KENNUNG.test(k));
const proImText = (text) => (text.match(PRO_IM_TEXT) || []).length;

for (const datei of ['tools/textsatz-de-modul.json', 'tools/textsatz-en-modul.json']) {
  test('[Textsatz·kein Pro-Inhalt] ' + datei + ' trägt keine Pro-Kennung', () => {
    assert.deepEqual(proKennungen(JSON.parse(lies(datei))).slice(0, 5), []);
  });
}

for (const datei of ['vivodepot.html', 'vivodepot-lesen.html']) {
  test('[Textsatz·kein Pro-Inhalt] ' + datei + ' nennt keine Pro-Kennung', () => {
    assert.equal(proImText(lies(datei)), 0);
  });
}

test('[Textsatz·kein Pro-Inhalt·Rot-Beweis] eine gepflanzte Pro-Kennung wird gefunden, in Modul und Datei', () => {
  const modul = JSON.parse(lies('tools/textsatz-de-modul.json'));
  modul.texte['hilfe:pro-gepflanzt.titel'] = 'x';
  assert.equal(proKennungen(modul).length, 1);
  assert.equal(proImText(lies('vivodepot.html') + '\n"dok:pro-gepflanzt.titel": "x"'), 1);
});
