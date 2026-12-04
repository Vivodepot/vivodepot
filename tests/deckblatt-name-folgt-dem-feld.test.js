'use strict';
/* Deckblatt-Name folgt dem Feld (13.11.2026, Befund aus einer Vorführung, MITTEL).
   Befund: Im Bereich „Identität & Person“ wurde der Nachname geändert. Das Feld zeigte und speicherte den neuen Wert, die
   Kopfzeile des Bereichs (.deckblatt-name) blieb beim alten Namen, bis der Bereich neu aufgebaut wurde.
   Ursache: bearbeitungSpeichern faltet nur die Eingaben in den Bereich; deckblattHTML lief nur beim Aufbau.
   Zweite Stelle: deckblattHTML erkannte identitätsförmige Daten an den früheren Schlüsseln vorname/nachname. Seit den
   englischen Feldnamen griff darum identitaetAnzeigename am Deckblatt nicht, und „Familienname zuerst“ (U2-ADR-256)
   blieb dort ohne Wirkung.
   Gehalten hier: mit „Familienname zuerst“ zeigt das Deckblatt den Familiennamen vorn, wie jede andere Namensstelle.
   Den Speicherweg (Feld ändern, Kopfzeile folgt) hält tests/e2e/deckblatt-name-folgt-dem-feld.spec.js; die Testumgebung des
   Kerns trägt keine Eingaben im DOM, dort bliebe die Probe leer.
   ROT-BEWEIS: am Stand vor dem Fix steht „Lena Thomsen“ statt „Thomsen Lena“. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'deckblatt-probe-passwort';

async function bereichMitName(V) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Lena');
  V.sektorFeldSetzen('identity', 'givenName', 'Lena');
  V.sektorFeldSetzen('identity', 'familyName', 'Thomsen');
}
// Die Testumgebung des Kerns trägt kein vollständiges DOM; gelesen wird darum das gerenderte HTML.
const deckblattName = (document) => {
  const m = /<div class="deckblatt-name">([^<]*)<\/div>/.exec(document.getElementById('content').innerHTML);
  return m ? m[1].trim() : null;
};

test('[Deckblatt·Name] „Familienname zuerst“ gilt auch am Deckblatt', async () => {
  const { V, document } = ladeKern();
  await bereichMitName(V);
  V.sektorFeldSetzen('identity', 'displayFamilyNameFirst', true);
  V.renderSektor('identity');
  assert.equal(deckblattName(document), 'Thomsen Lena');
});
