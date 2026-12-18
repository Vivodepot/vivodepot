'use strict';
/* Die eine Liste der PBKDF2-Stellen in den sechs Trägern des gepinnten Krypto-Blocks (Spezifikation 5.2.8, Invariante I-4;
   Nachtrag U2-ADR-230 vom 12.12.2026). Je Träger und Funktion: Zweck, gebundene Iterationszahl (Name der Konstante oder `p2c`) und
   Hash. Die Passwort-Ableitung des Depots hat genau eine Stelle, `deriveMasterBits` im Block; die übrigen tragen einen eigenen Zweck.
   Gelesen von tests/pbkdf2-stellen-benannt.test.js (Zählung, Pin, Hash, p2c) und tests/passwort-nfc-klasse.test.js (NFC vor jeder
   Stelle außerhalb des Blocks). Eine neue Stelle kommt hier hinein, mit Zweck und Gegenlesung von Krypto. */

const BLOCK = Object.freeze({ zweck: 'Depot-Passwort, gepinnter Krypto-Block', iterationen: 'PBKDF2_ITERATIONS', hash: 'SHA-256', imBlock: true });
const EQR = Object.freeze({ zweck: 'Empfänger-QR-Code (Format v2, AAD-gebunden)', iterationen: 'PBKDF2_ITERATIONS', hash: 'SHA-256' });
const PBES2 = Object.freeze({ zweck: 'Antwort als JWE, PBES2-HS512+A256KW nach RFC 7518 §4.8', iterationen: 'p2c', hash: 'SHA-512' });
const ANTWORT_V1 = Object.freeze({ zweck: 'Antwort im Format v1 öffnen (nur Lese-App)', iterationen: 'ANG_PBKDF2_ITERATIONEN', hash: 'SHA-256' });

const STELLEN = Object.freeze({
  'vivodepot.html': Object.freeze({ deriveMasterBits: BLOCK, _empfaengerQrSchluesselVerschluesseln: EQR, _jwePbes2Schluessel: PBES2 }),
  'vivodepot-lesen.html': Object.freeze({
    deriveMasterBits: BLOCK, _angDeriveKey: ANTWORT_V1, _jwePbes2Schluessel: PBES2, _empfaengerQrSchluesselEntschluesseln: EQR,
  }),
  'vivodepot-studio.html': Object.freeze({ deriveMasterBits: BLOCK, _jwePbes2Schluessel: PBES2 }),
  'vivodepot-vc-issuer.html': Object.freeze({ deriveMasterBits: BLOCK }),
  'vivodepot-schluessel-teilen.html': Object.freeze({ deriveMasterBits: BLOCK }),
  'vivodepot-krypto-kern-PORT-VERBATIM.js': Object.freeze({ deriveMasterBits: BLOCK }),
});

/* Die Stellen außerhalb des Blocks als `datei|funktion`. */
function ausserhalbDesBlocks() {
  const r = [];
  for (const [datei, stellen] of Object.entries(STELLEN)) {
    for (const [funktion, s] of Object.entries(stellen)) if (!s.imBlock) r.push(datei + '|' + funktion);
  }
  return r;
}

module.exports = { STELLEN, BLOCK, EQR, PBES2, ANTWORT_V1, ausserhalbDesBlocks };
