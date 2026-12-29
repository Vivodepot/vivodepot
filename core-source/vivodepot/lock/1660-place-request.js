/* The request of a place, the presentation and the encrypted answer (U2-ADR-501, 502; U2-ADR-146, addendum 2026-12-23). The checks stand in the source
   file, which only the build puts in: no module that is loaded later can replace, switch off or widen one. What is offered (U2-ADR-502, no. 2) is fixed
   here at the start: the exports whose format module names a type under `presentation`. A module without it is not offered; the identity credential
   never names one (no. 3). Without the file the table is empty: no request is accepted. */
/* SOURCE-FILE:BEGIN crypto/openid4vp.js — filled by the build. */
const PLACE_REQUEST = null;
/* SOURCE-FILE:END */
const _PRESENTATION_OFFER = Object.freeze(Object.fromEntries(formatListe('export').filter((f) => typeof f.presentation === 'string' && f.presentation)
  .map((f) => [f.presentation, (opt) => f.baue(opt)])));
const PLACE_REQUEST_FUNCTIONS = _connected(PLACE_REQUEST, {
  webCrypto: crypto, Utf8Encoder: TextEncoder, Utf8Decoder: TextDecoder, Json: JSON, WeakMap, WeakSet, toBase64: (binary) => btoa(binary),
  bytesFromBase64url: _jwsB64uToBytes, base64urlFromBytes: _jweB64u, deriveContentKey: _jweConcatKdf, ED25519: JWS_ALG_ED25519, sign: _signJWS,
  timePoint: _x509Zeitpunkt, checkChain: _x509StellePruefen, verifyEcdsa: _x509EcdsaPruefen, organisationId: _x509OrganisationsKennung,
  placeId: stellenKennung, signingAvailable: ed25519Verfuegbar, offered: _PRESENTATION_OFFER, registrationMostDays: productLimit('registrationMostDays'),
  digest: (text) => _calledFormat('signedClaims', 'digest')(text),
  holderKey: (place, target) => _calledFormat('signedClaims', 'holder-key')(place, target),
  serializeClaims: (record, options) => _calledFormat('signedClaims', 'serialize')(record, options),
});
/* ENTWICKLERLEISTE:BEGIN */
/* ══ OID4VP-SPIKE (O1, nur Entwicklerfassung) ══════════════════════════════════════════════════════════════════════ */
// Spike, kein Produktcode: der Backschritt schneidet diese Spanne aus jedem Produkt (_entwicklerleisteSchneiden in
// tools/lib/produkt-text-erzeugen.js; die Probe tests/oid4vp-spike.test.js hält, dass danach kein Bezeichner des
// Spikes übrig bleibt). Grundlage: Entscheidung 14.10.2026 „Übergabe wie Wallet, Ergänzung", RbB O1.
// Seit 15.10.2026 liegt der X.509-Leser (DER, Zertifikat, Kette, ECDSA) im Produktteil (Spanne X509-LESER davor); hier
// bleibt nur, was die OID4VP-Anfrage betrifft: die Prüfung der Anfrage-JWS mit ES256/ES384/ES512.

// Erlaubt sind allein die drei ECDSA-Algorithmen, jeder an seine Kurve gebunden (RFC 7518 §3.4).
const _OID4VP_JWS_ALGS = Object.freeze({
  ES256: Object.freeze({ kurve: 'P-256', hash: 'SHA-256', laenge: 64 }),
  ES384: Object.freeze({ kurve: 'P-384', hash: 'SHA-384', laenge: 96 }),
  ES512: Object.freeze({ kurve: 'P-521', hash: 'SHA-512', laenge: 132 }),
});
/* Eine JWS (Compact) mit dem öffentlichen Schlüssel aus `spkiDer` prüfen. Jeder andere alg (none, HS*, RS*, EdDSA) ist
   „alg-nicht-erlaubt"; ein alg, der nicht zur Kurve des Schlüssels passt, „alg-passt-nicht"; eine Signatur anderer Länge
   als 64/96/132 Bytes „signatur-form"; eine Kurve ohne Freigabe in dieser Engine ihr Grund-Code aus _x509KurvePruefen.
   Rückgabe { gueltig, kopf, nutzlast, grund }. */
async function _oid4vpJwsPruefen(jwsCompact, spkiDer) {
  const r = { gueltig: false, kopf: null, nutzlast: null, grund: '' };
  const nein = (grund) => { r.grund = grund; return r; };
  if (typeof jwsCompact !== 'string') return nein('jws-form');
  const teile = jwsCompact.split('.');
  if (teile.length !== 3 || !teile.every((t) => /^[A-Za-z0-9_-]*$/.test(t))) return nein('jws-form');
  try {
    r.kopf = JSON.parse(_jwsB64uToString(teile[0]));
    r.nutzlast = JSON.parse(_jwsB64uToString(teile[1]));
  } catch (_) { return nein('jws-form'); }
  if (!r.kopf || typeof r.kopf !== 'object' || Array.isArray(r.kopf)) return nein('jws-form');
  const alg = r.kopf.alg;
  if (typeof alg !== 'string' || !Object.prototype.hasOwnProperty.call(_OID4VP_JWS_ALGS, alg)) return nein('alg-nicht-erlaubt');
  // `crit` nennt Kopf-Erweiterungen, die verstanden werden müssen — der Spike versteht keine.
  if (Object.prototype.hasOwnProperty.call(r.kopf, 'crit')) return nein('jws-form');
  const soll = _OID4VP_JWS_ALGS[alg];
  let spki;
  try { spki = _x509SpkiLesen(spkiDer, _derGanz(spkiDer)); } catch (_) { return nein('schluessel-form'); }
  if (spki.kurve !== soll.kurve) return nein('alg-passt-nicht');
  const sig = _jwsB64uToBytes(teile[2]);
  if (sig.length !== soll.laenge) return nein('signatur-form');
  let ok = false;
  try { ok = await _x509EcdsaPruefen(spki.spki, soll.kurve, soll.hash, new TextEncoder().encode(teile[0] + '.' + teile[1]), sig); } catch (e) {
    if (e && (e.message === 'kurve-nicht-gemessen' || e.message === 'kurve-nicht-unterstuetzt')) return nein(e.message);
    ok = false;
  }
  if (!ok) return nein('signatur-ungueltig');
  r.gueltig = true;
  r.grund = 'ok';
  return r;
}
/* ENTWICKLERLEISTE:END */

// (Kern-Selbsttest entfernt — Krypto-Runde, Falsch-Passwort und Tamper werden in der
// stehenden Suite verifiziert: tests/krypto-runde.test.js, tests/vdcrypto-block-integritaet.test.js.)

// ── Eingangs-Dispatcher (Strang 2 / Commit A): Lage A vs. Lage B ──────────────
// Entscheidung 2-A (A-i = manuell): KEINE IndexedDB-Handle-Persistenz. Kalt-Start ohne
// Kontext zeigt IMMER Lage A (renderWelcome). Lage B (crypto-overlay) wird angestoßen durch
// (1) File-Handling-API/launchQueue (installierte PWA „Öffnen mit"), (2) URL-Marker ?datei,
// (3) Drag-&-Drop einer .vivodepot-Datei aufs Overlay, (4) den „Datei öffnen"-Link in Lage A.
// D43 Etappe 5 — Boot-Auto-Load: liegt ein interner Stand auf dem Gerät (gehostet),
// öffnet sich der Passwort-Eintritt zum Laden (App öffnen → Passwort → Stand da).
// Vorschau-Invariante bleibt: ohne internen Stand passiert hier nichts (kein Load aus dem Nichts).
async function booteInternenStandVielleicht() {
  try {
    if (!internerSpeicherModus()) return false;             // Datei-Modus/Desktop → nichts
    if (!(await internerStandVorhanden())) return false;    // kein interner Stand → Welcome bleibt
    renderCryptoOverlay(null, true);                        // interner Passwort-Eintritt (kein Datei-Picker)
    return true;
  } catch (_) { return false; }
}
