// >>> VIVODEPOT-JWS-BLOCK BEGIN — byte-identisch kopieren (analog VdCrypto) >>>

const JWS_TYP          = 'vc+jwt';   // JOSE typ-Header für Vivodepot-VCs
const JWS_ALG_PRIMAER  = 'EdDSA';    // Ed25519  (RFC 8037)
const JWS_ALG_FALLBACK = 'ES256';    // ECDSA P-256 + SHA-256  (RFC 7518)
const JWS_ALG_ED25519  = 'Ed25519';  // voll spezifiziert (RFC 9864 §2.2); „EdDSA“ ist dort Deprecated und wird nur noch gelesen

/* ── base64url (RFC 7515 §2 / RFC 4648 §5) — ohne Padding ──────────────── */
function _jwsB64uFromBytes(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function _jwsB64uToBytes(s) {
  const norm = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const pad  = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  return Uint8Array.from(atob(norm + pad), c => c.charCodeAt(0));
}
function _jwsB64uFromString(str) { return _jwsB64uFromBytes(new TextEncoder().encode(str)); }
function _jwsB64uToString(s)     { return new TextDecoder().decode(_jwsB64uToBytes(s)); }

/* ── Algorithmus-Auflösung: CryptoKey → JOSE-alg, JOSE-alg → WebCrypto ──── */
function _jwsAlgFuerKey(key) {
  const name = key && key.algorithm && key.algorithm.name;
  if (name === 'Ed25519') return JWS_ALG_PRIMAER;
  if (name === 'ECDSA')   return JWS_ALG_FALLBACK;
  throw new Error('jws-schluessel-alg:' + name);
}
function _jwsWebCryptoParams(alg) {
  if (alg === 'EdDSA' || alg === JWS_ALG_ED25519) return { name: 'Ed25519' };
  if (alg === 'ES256') return { name: 'ECDSA', hash: 'SHA-256' };
  throw new Error('jws-alg-unbekannt:' + alg);
}

// alg gehört zum Schlüssel: Ed25519/EdDSA nur mit einem Ed25519-Schlüssel, ES256 nur mit ECDSA P-256. Jede
// andere Paarung ist abgelehnt, ebenso „none“ und HS* (kein Schlüsseltyp passt zu ihnen).
function _jwsAlgPasstZuKey(alg, key) {
  const a = key && key.algorithm;
  if (a && a.name === 'Ed25519') return alg === JWS_ALG_ED25519 || alg === JWS_ALG_PRIMAER;
  if (a && a.name === 'ECDSA') return alg === JWS_ALG_FALLBACK && a.namedCurve === 'P-256';
  return false;
}

/* ── JWK → CryptoKey (Verify bzw. Sign) — Ed25519 primär, P-256 Fallback ── */
// Altlast-Normalisierung (19.09.2026, Fund an Produktion): gespeicherte Zertifikate von vor der
// Anker-Korrektur (842d53a) tragen im Feld alg noch den Kurvennamen 'Ed25519' statt des
// JOSE-Bezeichners 'EdDSA' (RFC 8037) -- kty/crv bleiben die strikte Pruefung, nur dieser eine
// bekannte Fehlwert wird vor dem Import berichtigt; jeder andere falsche alg-Wert bleibt abgelehnt.
async function _jwsImportVerifyKey(jwk) {
  if (jwk && jwk.kty === 'OKP' && jwk.crv === 'Ed25519') {
    const j = jwk.alg === 'Ed25519' ? { ...jwk, alg: 'EdDSA' } : jwk;
    return crypto.subtle.importKey('jwk', j, { name: 'Ed25519' }, true, ['verify']);
  }
  if (jwk && jwk.kty === 'EC' && jwk.crv === 'P-256')
    return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
  throw new Error('jws-pruefschluessel-art:' + (jwk && jwk.kty) + '/' + (jwk && jwk.crv));
}
async function _jwsImportSignKey(jwk) {
  if (jwk && jwk.kty === 'OKP' && jwk.crv === 'Ed25519')
    return crypto.subtle.importKey('jwk', jwk, { name: 'Ed25519' }, false, ['sign']);
  if (jwk && jwk.kty === 'EC' && jwk.crv === 'P-256')
    return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  throw new Error('jws-signierschluessel-art:' + (jwk && jwk.kty) + '/' + (jwk && jwk.crv));
}

/* ── _signJWS — payload (Objekt oder String) → JWS Compact ────────────────
   opts: { alg?, typ?, kid?, jwk? }. alg wird sonst aus dem Schlüssel abgeleitet; ein genannter alg muss zum
   Schlüssel passen. jwk = öffentlicher Schlüssel im Kopf (RFC 7515 §4.1.3), nur für Selbst-Signaturen.
   Verbatim-Träger in vier Anwendungen, byte-identisch (Wächter: Hüllenschicht in
   `tools/krypto-block-propagation-pruefen.js`, seit 03.09.2026 — vorher unbewacht). */
async function _signJWS(payload, privateKey, opts) {
  opts = opts || {};
  const alg = opts.alg || _jwsAlgFuerKey(privateKey);
  if (!_jwsAlgPasstZuKey(alg, privateKey)) throw new Error('jws-alg-schluessel-ungleich:' + alg);
  const header = { alg: alg, typ: opts.typ || JWS_TYP };
  if (opts.kid) header.kid = opts.kid;
  if (opts.jwk) header.jwk = opts.jwk;
  const h = _jwsB64uFromString(JSON.stringify(header));
  const p = _jwsB64uFromString(typeof payload === 'string' ? payload : JSON.stringify(payload));
  const signingInput = h + '.' + p;
  const sig = await crypto.subtle.sign(
    _jwsWebCryptoParams(alg), privateKey, new TextEncoder().encode(signingInput)
  );
  return signingInput + '.' + _jwsB64uFromBytes(new Uint8Array(sig));
}

/* ── _verifyJWS — prüft Signatur UND Gültigkeit (Ablauf + Beginn) ──────────────────────────
   Rückgabe: { gueltig:boolean, grund:string, header, nutzlast, abgelaufen?, vorGueltigkeit? }
   opts: { jetzt? (Date/ISO für Tests) }. Lehnt bei alg-Mismatch (Algorithmus-
   Confusion), defekter Signatur, überschrittenem Ende ODER noch nicht erreichtem
   Beginn ab (crypto/credential-time.js). Der Ausstell-Zeitpunkt ist kein
   Gültigkeits-Rand und wird nicht geprüft. */
async function _verifyJWS(jwsCompact, publicKey, opts) {
  opts = opts || {};
  const jetzt = opts.jetzt ? new Date(opts.jetzt) : new Date();
  const r = { gueltig: false, grund: '', header: null, nutzlast: null };
  if (typeof jwsCompact !== 'string') { r.grund = 'jws-kein-text'; return r; }
  const teile = jwsCompact.split('.');
  if (teile.length !== 3) { r.grund = 'jws-form'; return r; }
  const h = teile[0], p = teile[1], s = teile[2];
  try { r.header   = JSON.parse(_jwsB64uToString(h)); } catch (e) { r.grund = 'jws-kopf-unlesbar';  return r; }
  try { r.nutzlast = JSON.parse(_jwsB64uToString(p)); } catch (e) { r.grund = 'jws-nutzlast-unlesbar'; return r; }
  let keyAlg;
  try { keyAlg = _jwsAlgFuerKey(publicKey); } catch (e) { r.grund = e.message; return r; }
  if (!_jwsAlgPasstZuKey(r.header.alg, publicKey)) {
    r.grund = 'jws-alg-ungleich:' + r.header.alg + ':' + keyAlg;
    return r;
  }
  let ok = false;
  try {
    ok = await crypto.subtle.verify(
      _jwsWebCryptoParams(r.header.alg), publicKey, _jwsB64uToBytes(s),
      new TextEncoder().encode(h + '.' + p)
    );
  } catch (e) { r.grund = 'jws-pruef-fehler:' + e.message; return r; }
  if (!ok) { r.grund = 'jws-signatur-ungueltig'; return r; }
  // Zeitraum des Nachweises: crypto/credential-time.js (Ende streng, unlesbar = abgelaufen bzw. noch nicht gültig). Ohne die Datei gilt nichts.
  // Am Beginn ist ein Uhrzeitversatz von 5 Minuten geduldet (RFC 7519 4.1.5 „some small leeway"): Ein frisch ausgestelltes Zertifikat
  // fällt sonst auf einem Gerät, dessen Uhr nachgeht. opts.ohneVersatz: ein errechneter Zeitpunkt (z. B. ein Tagesrand) ist keine Uhr.
  if (!CREDENTIAL_TIME) { r.grund = 'jws-pruef-fehler:credential-time'; return r; }
  const UHR_VERSATZ_BEGINN_MS = opts.ohneVersatz ? 0 : 5 * 60 * 1000;
  const ausserhalb = CREDENTIAL_TIME.check(r.nutzlast, jetzt.getTime(), UHR_VERSATZ_BEGINN_MS);
  if (ausserhalb) {
    r[ausserhalb.expired ? 'abgelaufen' : 'vorGueltigkeit'] = true;
    r.grund = (ausserhalb.expired ? 'jws-abgelaufen:' : 'jws-noch-nicht-gueltig:') + ausserhalb.value;
    return r;
  }
  r.gueltig = true;
  r.grund = 'ok';
  return r;
}
// >>> VIVODEPOT-JWS-BLOCK END <<<
