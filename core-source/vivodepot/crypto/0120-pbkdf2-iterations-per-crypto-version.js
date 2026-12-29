
/* ── U2-ADR-271 — welche PBKDF2-Iterationszahlen erlaubt sind, an die Kryptoversion gekoppelt ──
   AUSSERHALB des gepinnten Krypto-Blocks — eine Ergänzung hier verändert nicht den byte-identischen
   Block, den die Block-Propagation über alle Träger prüft.

   Nach U2-ADR-230 ändert sich `PBKDF2_ITERATIONS` nie an Ort und Stelle — nur über einen Sprung der
   `kryptoVersion` mit eigener Ableitung und eigener AAD. Diese Zuordnung trägt genau das: ein Eintrag
   je erlaubter Kryptoversion — beide leiten heute über deriveMasterBits mit derselben Zahl ab (v3 ist der
   Rückweg, v4 schreibt jedes neue Depot). Eine neue Zahl wäre eine eigene, künftige Entscheidung mit
   eigenem Versionssprung, kein Vorgriff hier. Probe: Schlüssel und KRYPTO_VERSION_ALLOWLIST decken sich in
   beide Richtungen (Allowlist-Kopplung, mit Rot-Beweis). */
const PBKDF2_ITERATIONEN_JE_KRYPTOVERSION = Object.freeze({
  [CRYPTO_VERSION_AKTUELL]: PBKDF2_ITERATIONS,
  [CRYPTO_VERSION_ZERFALL]: PBKDF2_ITERATIONS,
});
