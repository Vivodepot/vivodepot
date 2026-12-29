const ANG_PBKDF2_ITERATIONEN = 600000;   // derselbe Name und Wert wie im Kern, fest — `_angDeriveKey` ist in beiden wortgleich
// GEBUNDEN (18.9, tools/pbkdf2-staerke-pruefen.js): muss dem gepinnten PBKDF2_ITERATIONS im VdCrypto-Block gleich sein. Wer diesen Wert ändern will, ändert ihn NICHT hier an
// Ort und Stelle — Krypto-Stärkeparameter ändern sich nur über einen Sprung der kryptoVersion (U2-ADR-230).

/* Kern und Lese-App öffnen die Antwort mit wortgleichen Funktionen (`_angDeriveKey`, `_antwortEcdhImport*`,
   `antwortEntschluessel*`); bewacht vom Klassenwächter geteilter Krypto-Funktionen (tools/krypto-block-propagation-pruefen.js). */
async function _angDeriveKey(passwort, saltBytes) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(passwort)),
    { name: 'PBKDF2' }, false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: ANG_PBKDF2_ITERATIONEN, hash: 'SHA-256' },
    basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function _antwortAad(umschlag) {
  const u = umschlag || {};
  return new TextEncoder().encode([
    ANTWORT_FORMAT_ID, String(u.v == null ? '' : u.v), String(u.verfahren || ''),
    String(u.vorgang || ''), String(u.anbieterId || ''),
  ].join('|'));
}
async function _antwortOeffnen(umschlag, key) {
  const klar = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(umschlag.iv), additionalData: _antwortAad(umschlag), tagLength: 128 },
    key, base64ToBytes(umschlag.ct));
  return JSON.parse(new TextDecoder().decode(new Uint8Array(klar)));
}
async function antwortEntschluesselnPasswort(umschlag, passwort) {
  if (!umschlag || umschlag.verfahren !== 'einmalpasswort' || typeof umschlag.salt !== 'string') {
    throw new Error('kein-einmalpasswort-umschlag');
  }
  // NFC wie jedes Passwort vor einer Ableitung; inline statt normalizePassword, weil die Prüfstellen-Vektoren diese Funktion einzeln bauen.
  const key = await _angDeriveKey(String(passwort).normalize('NFC'), base64ToBytes(umschlag.salt));
  return _antwortOeffnen(umschlag, key);
}
async function _antwortEcdhImportPrivate(jwk) {
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: ANTWORT_ECDH_KURVE }, false, ['deriveBits']);
}
async function _antwortEcdhImportPublic(jwk) {
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: ANTWORT_ECDH_KURVE }, true, []);
}
async function _antwortEcdhSchluessel(privateKey, publicKey, saltBytes) {
  const roh = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  let basis;   // Z (roh) trägt das gemeinsame Geheimnis: nach dem Import überschreiben
  try { basis = await crypto.subtle.importKey('raw', roh, { name: 'HKDF' }, false, ['deriveKey']); } finally { new Uint8Array(roh).fill(0); }
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: saltBytes, info: new TextEncoder().encode(ANTWORT_HKDF_INFO) },
    basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function antwortEntschluesselnSchluessel(umschlag, empfaengerPrivJwk) {
  if (!umschlag || umschlag.verfahren !== 'schluesselpaar' || !umschlag.epk) {
    throw new Error('kein-schluesselpaar-umschlag');
  }
  const priv = await _antwortEcdhImportPrivate(empfaengerPrivJwk);
  const epk = await _antwortEcdhImportPublic(umschlag.epk);
  const key = await _antwortEcdhSchluessel(priv, epk, base64ToBytes(umschlag.salt));
  return _antwortOeffnen(umschlag, key);
}
function istAntwortUmschlag(o) {
  return !!(o && typeof o === 'object' && !Array.isArray(o)
    && o.dateiTyp === ANTWORT_FORMAT_ID && o.v === ANTWORT_FORMAT_VERSION
    && ANTWORT_VERFAHREN.indexOf(o.verfahren) >= 0
    && typeof o.iv === 'string' && typeof o.ct === 'string');
}

/* ══ ANTWORT-JWE-BLOCK (U2-ADR-449) — der gemeinsame Teil, in vivodepot.html, vivodepot-lesen.html und vivodepot-studio.html zeichengleich ══════
   Die Antwort auf eine Anfrage als JWE nach RFC 7516 (Compact Serialization), statt des eigenen Umschlags aus U2-ADR-153.
   Ein fremdes System kann sie mit jeder JOSE-Bibliothek öffnen; gemessen am 29.09.2026 in beide Richtungen gegen `jose`.
   Zwei Verfahren, dieselben wie bisher:
     · Schlüsselpaar: `alg` ECDH-ES direkt (RFC 7518 §4.6) auf P-256. Die Bürgerin erzeugt ein FLÜCHTIGES Paar; nur dessen
       öffentlicher Teil reist als `epk`. Die Kennung der Antwort geht als `apv` in die Concat KDF: eine umetikettierte Kennung
       ergibt einen anderen Schlüssel und damit einen GCM-Fehlschlag. Die Kurve bleibt P-256 (U2-ADR-153: X25519 fehlt auf
       älteren Rechnern am Tresen).
     · Einmalpasswort: `alg` PBES2-HS512+A256KW (RFC 7518 §4.8) mit `p2c` fest ANTWORT_JWE_P2C. Der Empfänger nimmt NUR genau
       diesen Wert an — ein manipulierter Kopf mit riesigem `p2c` legte sonst die Empfängerseite lahm. Die Festlegung ist
       eigene Vorsicht: RFC 7518 nennt keine Obergrenze, RFC 8725 erwähnt `p2c` nicht.
   `enc` ist immer A256GCM. Der geschützte Kopf ist die AAD (RFC 7516 §5.1 Schritt 14): die Kennung darin ist gebunden. Der
   Kopf ist LESBAR und trägt darum nur Verfahrensangaben und eine zufällige Kennung, kein Aktenzeichen (U2-ADR-520 Nr. 3).
   Ältere Kerne schrieben `vorgang` (das Aktenzeichen) in Kopf und `apv`; die Lese-App öffnet beide Formen.
   AUFFÜLLEN: Die Gesamtlänge liegt auf einer Stufe (ANTWORT_JWE_STUFEN) oder ein Zeichen darunter — base64url erreicht eine
   Kopflänge ≡ 1 mod 4 nie. Gefüllt wird über den privaten Kopfparameter `pad` (RFC 7516 §4.3); der Klartext bleibt unberührt.
   KEINE KOMPRESSION in dieser Fassung: der Klartext trägt heute Text aus der Anfrage (Zweck, Grundlage), und Kompression
   neben fremdbestimmtem Text verrät Inhalt über die Länge (RFC 8725 §3.6). `zip` kommt erst, wenn die Anfrage nur noch auf
   eine Werk-Vorlage verweist (die FHIR-Abbildung der Anfrage); bis dahin lehnt der Leser `zip` ab.
   Von Hand gerollt über WebCrypto, wie U2-ADR-047. Konformität: Concat KDF gegen RFC 7518 Anhang C (Probe). Externe
   Krypto-Review vor Produktivschaltung, dieselbe Auflage wie U2-ADR-047 und -153.
   DREI TEILE: dieser gemeinsame (Konstanten, base64url, Concat KDF, PBES2-Schlüssel, Kopfprüfung) steht in beiden Dateien;
   das SCHREIBEN nur im Kern, das ÖFFNEN nur in der Lese-App. Der Kern braucht kein Öffnen — jeder Krypto-Aufruf, den er nicht
   braucht, wäre Angriffsfläche ohne Zweck (tools/krypto-aufrufer-pruefen.js zählt sie). */
const ANTWORT_JWE_TYP = 'vivodepot-antwort+jwe';
const ANTWORT_JWE_STUFEN = Object.freeze([1024, 2048, 3072, 4096, 6144, 8192, 12288, 16384]);
const ANTWORT_JWE_P2C = 600000;
/* GRÖSSE: Über ANTWORT_JWE_MAX_ZEICHEN erkennen antwortJweKopf und antwortJweOeffnen keine Antwort und rechnen nichts; eine
   präparierte Riesendatei legt die Empfangsseite sonst lahm. Vor dem Lesen der Datei prüft heute nur das Studio die Größe
   (antwortenOeffnen); wo eine Anwendung eine Datei noch ohne Grenze einliest, steht in tools/datei-lesen-ohne-grenze-grundlinie.json.
   Die Antwort selbst hat keine feste Obergrenze (über der letzten Stufe in 4096er-Schritten); eine Anfrage über alle Felder
   des Katalogs ergibt etwa 1 MB (geschätzt am 20.10.2026 aus dem Aufbau des Datensatzes). Die Grenze liegt weit darüber, damit
   sie keine echte Antwort abweist. */
const ANTWORT_JWE_MAX_ZEICHEN = 16 * 1024 * 1024;
const ANTWORT_JWE_PBES2 = 'PBES2-HS512+A256KW';
function _jweB64u(bytes) {
  let s = '';
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function _jweAusB64u(text) {
  const s = String(text || '');
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('jwe-base64url');
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}
function _jweVerbinden(teile) {
  const n = teile.reduce((s, t) => s + t.length, 0);
  const raus = new Uint8Array(n);
  let i = 0;
  for (const t of teile) { raus.set(t, i); i += t.length; }
  return raus;
}
function _jweLaenge32(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0);
  return b;
}
/* Concat KDF (NIST SP 800-56A, RFC 7518 §4.6.2): eine Runde SHA-256 über Zähler, Z und OtherInfo. Für 256 Bit genügt eine. */
async function _jweConcatKdf(z, algName, apu, apv, bits) {
  const alg = new TextEncoder().encode(algName);
  const other = _jweVerbinden([_jweLaenge32(alg.length), alg, _jweLaenge32(apu.length), apu,
    _jweLaenge32(apv.length), apv, _jweLaenge32(bits)]);
  // Eingabe (Zähler ‖ Z ‖ OtherInfo) und voller Hash tragen Schlüsselmaterial: beide im finally überschreiben, zurück geht
  // nur die Kopie, die der Aufrufer nullt (Befund JWE-KDF-ZWISCHENPUFFER).
  const eingabe = _jweVerbinden([_jweLaenge32(1), z, other]);
  let h = null;
  try {
    h = new Uint8Array(await crypto.subtle.digest('SHA-256', eingabe));
    return h.slice(0, bits / 8);
  } finally { eingabe.fill(0); if (h) h.fill(0); }
}
function _jweStufe(laenge) {
  return ANTWORT_JWE_STUFEN.find((s) => s >= laenge) || (Math.ceil(laenge / 4096) * 4096);
}
/* Rohe Schlüsselbytes (Passwort, Z, CEK) werden nach dem Import in `finally` überschrieben, wie beim Wiederherstellungs-Code
   (U2-ADR-430). Nicht extrahierbar ist jeder Schlüssel außer dem CEK im PBES2-Weg, den `wrapKey` verpacken muss. */
async function _jwePbes2Schluessel(passwort, p2s, p2c) {
  const alg = new TextEncoder().encode(ANTWORT_JWE_PBES2);
  const salt = _jweVerbinden([alg, new Uint8Array([0]), p2s]);
  const pw = new TextEncoder().encode(String(passwort).normalize('NFC'));   // NFC wie jedes Passwort vor einer Ableitung (tests/passwort-nfc-klasse.test.js)
  try {
    const basis = await crypto.subtle.importKey('raw', pw, { name: 'PBKDF2' }, false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: p2c, hash: 'SHA-512' },
      basis, { name: 'AES-KW', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  } finally { pw.fill(0); }
}
/* Rein/testbar: ist dieser Text eine Antwort-JWE? Nur die Form und der Kopf, ohne Entschlüsseln. */
function antwortJweKopf(text) {
  if (text != null && String(text).length > ANTWORT_JWE_MAX_ZEICHEN) return null;   // vor split und Regex über den ganzen Text
  const t = String(text == null ? '' : text).trim();
  const teile = t.split('.');
  if (teile.length !== 5 || !/^[A-Za-z0-9_.-]+$/.test(t)) return null;
  try {
    const kopf = JSON.parse(new TextDecoder().decode(_jweAusB64u(teile[0])));
    return (kopf && kopf.typ === ANTWORT_JWE_TYP && kopf.enc === 'A256GCM') ? kopf : null;
  } catch (e) { return null; }
}
/* ══ ENDE ANTWORT-JWE-BLOCK ══ */
/* ══ ANTWORT-JWE ÖFFNEN (U2-ADR-449) — nur in der Lese-App; der gemeinsame Teil steht im ANTWORT-JWE-BLOCK ══ */
async function antwortJweOeffnen(text, schluessel) {
  if (text != null && String(text).length > ANTWORT_JWE_MAX_ZEICHEN) throw new Error('jwe-zu-gross');
  const t = String(text == null ? '' : text).trim();
  const kopf = antwortJweKopf(t);
  if (!kopf) throw new Error('jwe-keine-antwort');
  if (kopf.zip !== undefined) throw new Error('jwe-zip-nicht-unterstuetzt');
  const [kB64, ekB64, ivB64, ctB64, tagB64] = t.split('.');
  const s = schluessel || {};
  let cekKey;
  if (kopf.alg === 'ECDH-ES') {
    if (!s.privateJwk || !kopf.epk || _jweAusB64u(ekB64).length) throw new Error('jwe-schluesselpaar');
    const priv = await crypto.subtle.importKey('jwk', s.privateJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    const epk = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: kopf.epk.x, y: kopf.epk.y },
      { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    let z = null, cek = null;
    try {
      z = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: epk }, priv, 256));
      cek = await _jweConcatKdf(z, 'A256GCM', kopf.apu ? _jweAusB64u(kopf.apu) : new Uint8Array(0), _jweAusB64u(kopf.apv || ''), 256);
      cekKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']);
    } finally { if (z) z.fill(0); if (cek) cek.fill(0); }
  } else if (kopf.alg === ANTWORT_JWE_PBES2) {
    if (kopf.p2c !== ANTWORT_JWE_P2C) throw new Error('jwe-p2c');
    if (typeof s.passwort !== 'string' || !s.passwort) throw new Error('jwe-passwort');
    const kw = await _jwePbes2Schluessel(s.passwort, _jweAusB64u(kopf.p2s), ANTWORT_JWE_P2C);
    cekKey = await crypto.subtle.unwrapKey('raw', _jweAusB64u(ekB64), kw, { name: 'AES-KW' }, { name: 'AES-GCM' }, false, ['decrypt']);
  } else {
    throw new Error('jwe-alg');
  }
  const klar = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: _jweAusB64u(ivB64), additionalData: new TextEncoder().encode(kB64), tagLength: 128 },
    cekKey, _jweVerbinden([_jweAusB64u(ctB64), _jweAusB64u(tagB64)]));
  return { kopf, klartext: new TextDecoder().decode(new Uint8Array(klar)) };
}
/* ══ ENDE ANTWORT-JWE ÖFFNEN ══ */
/* ══ EMPFÄNGER-JWE-BLOCK (L9, 18.12.2026; Nachtrag zu U2-ADR-156) — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Die Empfängerdatei ist eine JWE in kompakter Form (RFC 7516), passwortbasiert mit PBES2-HS512+A256KW und A256GCM (RFC 7518 §4.8,
   §5.3). Dieser Block prüft den Kopf und öffnet; er nutzt nur die Bausteine des ANTWORT-JWE-BLOCKS (_jweAusB64u, _jweVerbinden,
   _jwePbes2Schluessel, ANTWORT_JWE_PBES2, ANTWORT_JWE_P2C), der selbst zeichengleich bleibt. Geschrieben wird nur im Kern.
   Spiegel-Probe: tests/empfaenger-datei-jwe.test.js [Empfänger-JWE·Spiegel].
   KRYPTO-DURCHSICHT 18.12.2026, je Punkt eine Probe mit Rot-Beweis in derselben Datei:
     (1) Der Kopf trägt genau alg, enc, p2s, p2c, typ, cty und kennung; jedes andere Feld (auch zip, crit) weist ab. alg, enc, typ, cty
         fest, p2c genau 600.000, p2s genau 16 Byte, kennung genau 16 Byte. Abgewiesen wird vor jeder Ableitung.
     (2) Die Länge wird hier geprüft, vor jedem Dekodieren und jeder Ableitung, für alle Eingänge zugleich. Die Grenze ist die des
         Pod-Prüfers für die Art `stelle` (pod/chiffrat-pruefen.js GRENZE.stelle), unter der die Datei dort als Form `antwort` läuft.
     (3) Ob JWE oder alter Umschlag, entscheidet die Form (empfaengerJweKopf); scheitert eine JWE, gibt es keinen zweiten Versuch
         über den alten Weg mit denselben Bytes.
     (4) Falsches Passwort, veränderter Kopf, verändertes Chiffrat und ein Klartext, der nicht passt, werfen denselben Fehler
         (Name OperationError, ohne Code), also dieselbe Meldung.
     (5) depotUUID gilt nur als uuid-v4 (sonst null; der Aufrufer nimmt eine neue), geprüft, bevor sie als Schlüssel dient.
     (6) Der Klartext trägt nur depotUUID, fachName, inhalt, polster; polster wird geprüft und verworfen, nie gezeigt oder gespeichert.
         Passwort-Bytes und der Inhaltsschlüssel bleiben nur im Aufruf (der Inhaltsschlüssel ist nicht extrahierbar). */
const EMPFAENGER_JWE_TYP = 'vivodepot-empfaenger+jwe';
const EMPFAENGER_JWE_KOPF_FELDER = Object.freeze(['alg', 'enc', 'p2s', 'p2c', 'typ', 'cty', 'kennung']);
const EMPFAENGER_JWE_KLARTEXT_FELDER = Object.freeze(['depotUUID', 'fachName', 'inhalt', 'polster']);
const EMPFAENGER_JWE_MAX_ZEICHEN = 450 * 1024 * 1024;   // = GRENZE.stelle in pod/chiffrat-pruefen.js; base64url ist ASCII, Zeichen = Bytes
const EMPFAENGER_JWE_STUFE = 1024;                      // Klartext auf 1-KiB-Stufen (polster), wie die Einheiten im Depot
const _EMPFAENGER_UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function _empfaengerJweFehler() { const e = new Error('empfaenger-jwe'); e.name = 'OperationError'; return e; }
/* Rein/testbar: ist dieser Text eine Empfängerdatei? Nur Länge, Form und Kopf, ohne Ableitung. Rückgabe { kopf, teile } oder null. */
function empfaengerJweKopf(text) {
  if (typeof text !== 'string' || text.length > EMPFAENGER_JWE_MAX_ZEICHEN) return null;   // (2) vor split, Regex und Dekodieren
  const t = text.trim();
  if (!/^[A-Za-z0-9_.-]+$/.test(t)) return null;
  const teile = t.split('.');
  if (teile.length !== 5 || teile.some((x) => !x)) return null;
  let kopf, p2s, kennung;
  try {
    kopf = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(_jweAusB64u(teile[0])));
    if (!kopf || typeof kopf !== 'object' || Array.isArray(kopf)) return null;
    const felder = Object.keys(kopf);
    if (felder.length !== EMPFAENGER_JWE_KOPF_FELDER.length || !felder.every((f) => EMPFAENGER_JWE_KOPF_FELDER.includes(f))) return null;
    if (kopf.alg !== ANTWORT_JWE_PBES2 || kopf.enc !== 'A256GCM' || kopf.typ !== EMPFAENGER_JWE_TYP || kopf.cty !== 'json') return null;
    if (kopf.p2c !== ANTWORT_JWE_P2C || typeof kopf.p2s !== 'string' || typeof kopf.kennung !== 'string') return null;
    p2s = _jweAusB64u(kopf.p2s);
    kennung = _jweAusB64u(kopf.kennung);
  } catch (_) { return null; }
  if (p2s.length !== 16 || kennung.length !== 16) return null;
  return { kopf, teile };
}
/* Öffnet eine Empfängerdatei. `passwoerter`: die Schreibweisen, die der Aufrufer versucht (je eine Ableitung). Rückgabe
   { depotUUID (uuid-v4 oder null), fachName (Text oder null), inhalt }. Wirft für eine fremde Form `null`-frei: Aufrufer prüfen die
   Form vorher mit empfaengerJweKopf (3); hier ist jede Abweisung nach dem Kopf dieselbe (4). */
async function empfaengerJweOeffnen(text, passwoerter) {
  const k = empfaengerJweKopf(text);
  if (!k) throw _empfaengerJweFehler();
  const liste = (Array.isArray(passwoerter) ? passwoerter : [passwoerter]).filter((p) => typeof p === 'string' && p);
  if (!liste.length) throw _empfaengerJweFehler();
  const [kB64, ekB64, ivB64, ctB64, tagB64] = k.teile;
  let cekKey = null;
  for (const pw of liste) {
    try {
      const p2s = _jweAusB64u(k.kopf.p2s);
      const kw = await _jwePbes2Schluessel(pw, p2s, ANTWORT_JWE_P2C);
      cekKey = await crypto.subtle.unwrapKey('raw', _jweAusB64u(ekB64), kw, { name: 'AES-KW' }, { name: 'AES-GCM' }, false, ['decrypt']);
      break;
    } catch (_) { cekKey = null; }
  }
  if (!cekKey) throw _empfaengerJweFehler();
  let obj;
  try {
    const klar = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: _jweAusB64u(ivB64), additionalData: new TextEncoder().encode(kB64), tagLength: 128 },
      cekKey, _jweVerbinden([_jweAusB64u(ctB64), _jweAusB64u(tagB64)]));
    obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(klar)));
  } catch (_) { throw _empfaengerJweFehler(); }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw _empfaengerJweFehler();
  if (!Object.keys(obj).every((f) => EMPFAENGER_JWE_KLARTEXT_FELDER.includes(f))) throw _empfaengerJweFehler();
  if (!obj.inhalt || typeof obj.inhalt !== 'object' || Array.isArray(obj.inhalt)) throw _empfaengerJweFehler();
  if (obj.polster !== undefined && !(typeof obj.polster === 'string' && /^\.*$/.test(obj.polster))) throw _empfaengerJweFehler();
  if (obj.fachName != null && typeof obj.fachName !== 'string') throw _empfaengerJweFehler();
  const depotUUID = (typeof obj.depotUUID === 'string' && _EMPFAENGER_UUID_V4.test(obj.depotUUID)) ? obj.depotUUID : null;
  return { depotUUID, fachName: obj.fachName || null, inhalt: obj.inhalt };
}
/* ══ ENDE EMPFÄNGER-JWE-BLOCK ══ */

/* ══ STELLENKENNUNG-BLOCK (U2-ADR-501 Abschnitt B, Punkte 9 und 10) — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Die EINE Stelle, die aus einer rohen Kennung die Kennung der Stelle baut: `aud` der signierten Antwort und (ab V2) die Eingabe der
   Ableitung je Stelle. Kein Krypto-Aufruf. Der Kern nutzt ihn bis zum Bau der Ableitung und des Signierens nicht; die Lese-App liest
   damit `aud`. Spiegel-Probe: tests/stellenkennung-spiegel.test.js.
   FORM:  signiert:<art>:<länge>:<kennung>   (art = anbieter | dns | org)
          unsigniert:<länge>:<kennung>
   <länge> ist die Zahl der UTF-8-Bytes der normalisierten Kennung, vier Dezimalziffern mit führenden Nullen (feste Breite, ADR Punkt 9).
   Zwei Domänen trennen eine geprüfte Kennung von einer, die eine Anfrage nur über sich behauptet; eine unsignierte Anfrage mit fremder
   Kennung ergibt so nie die Kennung einer geprüften Stelle.
   GEWÄHLT, weil das ADR es offen läßt (im Bericht gelistet):
     · Längenpräfix als vier Dezimalziffern im Text (nicht als Bytes); Kennungen über 9999 Byte sind ungültig.
     · Normalisierung: NFC, Leerraum außen weg; Steuerzeichen sind ungültig.
       dns: ASCII-Kleinschreibung, ein Punkt am Ende fällt weg, nur Buchstaben/Ziffern/Bindestrich/Punkt.
       anbieter und unsigniert: Kleinschreibung (wie die Anbieter-Kennung beim Einlass, `_textsatzBelegtEintragen`).
       org (organizationIdentifier aus dem Subject, Punkt 10): unverändert bis auf Leerraum außen — die Schreibweise gehört dem Register.
     · Art `org` ist ergänzt: Punkt 9 nennt nur Anbieter und DNS, Punkt 10 nimmt für x509_hash das organizationIdentifier.
   EINGABE: { ausZertifikat: true, art, kennung } für eine Kennung aus einem geprüften Zertifikat (Domäne `signiert:`),
            { ausZertifikat: false, kennung } für eine Kennung, die nur die Anfrage nennt (Domäne `unsigniert:`).
   Ungültige Eingabe ergibt `null`, nie eine Teil-Kennung. */
const STELLENKENNUNG_ARTEN = Object.freeze(['anbieter', 'dns', 'org']);
function stellenKennung(roh) {
  const r = (roh && typeof roh === 'object') ? roh : {};
  if (typeof r.kennung !== 'string') return null;
  let k = r.kennung.normalize('NFC').trim();
  if (!k || /[\u0000-\u001f\u007f]/.test(k)) return null;
  let kopf;
  if (r.ausZertifikat === true) {
    if (!STELLENKENNUNG_ARTEN.includes(r.art)) return null;
    if (r.art === 'dns') {
      k = k.replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/\.$/, '');
      if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(k) || k.includes('..')) return null;
    } else if (r.art === 'anbieter') {
      k = k.toLowerCase();
    }
    kopf = 'signiert:' + r.art + ':';
  } else if (r.ausZertifikat === false) {
    if (r.art !== undefined) return null;
    k = k.toLowerCase();
    kopf = 'unsigniert:';
  } else {
    return null;
  }
  const laenge = new TextEncoder().encode(k).length;
  if (laenge > 9999) return null;
  return kopf + String(laenge).padStart(4, '0') + ':' + k;
}
/* Die Umkehrung, nur zum Anzeigen und Vergleichen: zerlegt eine Kennung in Herkunft der Kennung (ausZertifikat), Art und Kennung, prüft die Länge und daß die
   Kennung schon normalisiert ist (stellenKennung ergibt wieder denselben Text). Sonst `null`. */
function stellenKennungTeile(text) {
  if (typeof text !== 'string') return null;
  const m = /^(signiert):(anbieter|dns|org):(\d{4}):([\s\S]*)$/.exec(text) || /^(unsigniert):()(\d{4}):([\s\S]*)$/.exec(text);
  if (!m) return null;
  const teile = m[2] ? { ausZertifikat: true, art: m[2], kennung: m[4] } : { ausZertifikat: false, kennung: m[4] };
  return stellenKennung(teile) === text ? teile : null;
}
/* ══ ENDE STELLENKENNUNG-BLOCK ══ */
/* LESE-GRENZEN:BEGIN — generierter Bereich (tools/lese-fassung-schreiben.js); Quelle: vivodepot.html SICHERUNG_DATEI_MAX_BYTES */
const SICHERUNG_DATEI_MAX_BYTES = 419430400;
