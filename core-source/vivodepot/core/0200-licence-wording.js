/* HERKUNFTSORT-ANGABEN:END */
/* LIZENZ-WORTLAUT:BEGIN — DAUERHAFT; der Bau setzt den Wortlaut aus tools/lizenz-wortlaut-modul.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. */
/* Die Quellenangaben, die der Lizenzgeber im weitergegebenen Exemplar verlangt, byte-gleich aus code-listen/wortlaut/; ohne sie bricht der Bau ab
   (Probe tests/lizenz-wortlaut-im-kern.test.js). */
const LIZENZ_WORTLAUT = Object.freeze({});
/* LIZENZ-WORTLAUT:END */
/* VORLAGEN-HINWEIS:BEGIN — DAUERHAFT; der Bau setzt den Wortlaut aus tools/vorlagen-hinweis.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. */
/* Der Hinweis LicenseRef-Vivodepot-Vorlagen in drei Formen: gesamt (Rechteinhaberin Vivodepot GmbH), einzeln (an der Vorlage
   einer anderen Herausgeberin, {rechteinhaber} = deren Name) und beitrag (Übersetzung oder Bearbeitung einer Vorlage von
   Vivodepot, © Vivodepot GmbH und Beitragende). Probe tests/vorlagen-hinweis.test.js. */
const VORLAGEN_HINWEIS = Object.freeze({});
/* VORLAGEN-HINWEIS:END */
// Die Datenschutzerklärung (26.09.2026): je Sprache ein Ziel; die Webseite wählt die Sprache über ?lang. Fehlt einer
// Sprache die eigene Seite, zeigt sie auf die deutsche und sagt das im Linktext (tests/datenschutz-link.test.js).
// Nur ein Link, nichts wird nachgeladen. Am Herkunftsort wie HERKUNFT_LINK: das Ziel ist eine unersetzbare Angabe
// (tools/herkunftsort-register.json), der Linktext ersetzbar. Gehalten von tests/datenschutz-link.test.js.
const DATENSCHUTZ_LINK = HERKUNFTSORT_ADRESSEN ? Object.freeze(HERKUNFTSORT_ADRESSEN.datenschutz) : null;

/* ╔════════════════════════════════════════════════════════════════════════╗
   ║  GEMEINSAMER JWS-BLOCK  —  VERBATIM-fähig  (KRYPTO-FUNDAMENT)            ║
   ╠════════════════════════════════════════════════════════════════════════╣
   ║  Dieser Block ist BEWUSST vom VdCrypto-Block (Script 1, Hash e0d98065…) ║
   ║  GETRENNT.  Er liegt AUSSERHALB des Integritäts-Gates und darf wachsen, ║
   ║  ohne den VdCrypto-Hash anzutasten.                                     ║
   ║                                                                          ║
   ║  Bestimmung: byte-identisch in die anderen drei Säulen kopierbar        ║
   ║  (VC-Issuer zuerst, dann Template-Generator, dann Lese-App).  Darum ist ║
   ║  er — analog VdCrypto — durch BEGIN/END-Marker klar abgegrenzt und in   ║
   ║  sich geschlossen (eigene base64url-Helfer, keine Abhängigkeit zum      ║
   ║  Datenmodell).  NICHT umbenennen, NICHT „verbessern”, NICHT in den      ║
   ║  VdCrypto-Block verschieben.                                            ║
   ║                                                                          ║
   ║  Standard: RFC 7515 (JSON Web Signature), Compact Serialization.         ║
   ║  JOSE-Header: { "alg": "<alg>", "typ": "vc+jwt" }.                      ║
   ║  Algorithmen: Ed25519 ("EdDSA") PRIMÄR, ES256 (ECDSA P-256) FALLBACK.   ║
   ║  Ausschließlich Web Crypto API (window.crypto.subtle) — keine Libs.     ║
   ║                                                                          ║
   ║  API (nach außen gedacht):                                              ║
   ║    _signJWS(payload, privateKey, opts?)   -> Promise<string>  (compact) ║
   ║    _verifyJWS(jwsCompact, publicKey, opts?)-> Promise<{gueltig,…}>       ║
   ║    _jwsImportSignKey(jwk)  /  _jwsImportVerifyKey(jwk)                   ║
   ║  _verifyJWS prüft SIGNATUR + ABLAUFDATUM (expirationDate/validUntil/exp).║
   ╚════════════════════════════════════════════════════════════════════════╝ */
/* SOURCE-FILE:BEGIN crypto/credential-time.js — filled by the build. */
const CREDENTIAL_TIME = null;
/* SOURCE-FILE:END */
