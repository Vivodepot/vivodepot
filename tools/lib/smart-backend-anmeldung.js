'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   smart-backend-anmeldung.js — Anmeldung bei einer Gegenstelle nach SMART App Launch, Backend Services
   (client_credentials, private_key_jwt, ES256). Für tools/ehds-gegenstelle-pruefen.js (19.11.2026).
   ────────────────────────────────────────────────────────────────────────────
   Je Lauf entsteht ein frisches Schlüsselpaar EC P-256 im Speicher. Der private Teil ist nicht exportierbar
   (generateKey mit extractable=false); hinaus geht nur der öffentliche Teil als JWK, ohne `d`. Nichts davon wird auf die
   Platte geschrieben, nichts in eine Ausgabe oder Fehlermeldung: Schlüssel und Token leben nur in Variablen dieses Laufs.
   Die Signatur der Client-Assertion liefert WebCrypto schon als r‖s (64 Byte) — genau die Form, die JWS ES256 verlangt
   (RFC 7518 §3.4); es wird nichts nach DER gewandelt.
   Signierte Bytes entstehen im selben Lauf aus Kopf und Inhalt dieser Datei (Signier-Eingang: selbst-gebaut).
   Proben: tests/ehds-gegenstelle-pruefen.test.js, [EHDS·Schlüssel] und [EHDS·Assertion] samt Rot-Beweis.
   ════════════════════════════════════════════════════════════════════════════ */

// Die Gegenstelle nennt exp = now + 60 s (llms.txt, Abschnitt 2); höchstens 300 s (Gegenlesung Krypto).
const ASSERTION_LEBENSDAUER_S = 60;
const CLIENT_NAME = 'Vivodepot test tool (synthetic data only)';

const b64url = (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlText = (text) => b64url(Buffer.from(text, 'utf8'));
const hex = (bytes) => Buffer.from(bytes).toString('hex');

function zufallHex(byteZahl) {
  const b = new Uint8Array(byteZahl);
  globalThis.crypto.getRandomValues(b);
  return hex(b);
}

/* Prüft, dass eine Adresse https ist und auf derselben Herkunft liegt wie die erkundete Basis. Wirft sonst. */
function gleicheHerkunft(adresse, basis) {
  const a = new URL(adresse);
  const b = new URL(basis);
  if (a.protocol !== 'https:') throw new Error('Adresse nicht https: ' + a.origin);
  if (a.origin !== b.origin) throw new Error('Adresse liegt auf anderer Herkunft als die Basis: ' + a.origin);
  return a.href;
}

/* Erzeugt das Schlüsselpaar dieses Laufs. Rückgabe: { privateKey, publicKey, publicJwk }; den kid vergibt die Gegenstelle. */
async function schluesselpaarErzeugen() {
  const paar = await globalThis.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const roh = await globalThis.crypto.subtle.exportKey('jwk', paar.publicKey);
  const publicJwk = { kty: roh.kty, crv: roh.crv, x: roh.x, y: roh.y, alg: 'ES256', use: 'sig' };
  return { privateKey: paar.privateKey, publicKey: paar.publicKey, publicJwk };
}

/* Baut die Client-Assertion (JWS kompakt, ES256). `jetztMs` nur für Proben. */
async function clientAssertionBauen({ privateKey, kid, clientId, tokenEndpoint, jetztMs }) {
  if (!clientId || !tokenEndpoint || !kid) throw new Error('clientAssertionBauen: clientId, tokenEndpoint und kid nötig');
  const iat = Math.floor((jetztMs == null ? Date.now() : jetztMs) / 1000);
  const kopf = { alg: 'ES256', typ: 'JWT', kid };
  const inhalt = { iss: clientId, sub: clientId, aud: tokenEndpoint, jti: zufallHex(16), iat, exp: iat + ASSERTION_LEBENSDAUER_S };
  const zuSignieren = b64urlText(JSON.stringify(kopf)) + '.' + b64urlText(JSON.stringify(inhalt));
  const signatur = new Uint8Array(await globalThis.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, Buffer.from(zuSignieren, 'utf8')));
  if (signatur.length !== 64) throw new Error('ES256-Signatur nicht 64 Byte');
  return zuSignieren + '.' + b64url(signatur);
}

/* Registrierung und Token. `abruf(methode, url, kopf, koerper)` → { status, kopf, koerper } (koerper als Text).
   Rückgabe: { clientId, token, gueltigS, schritte } — `schritte` trägt nur Methode, Pfad und Status, nie Token oder Körper. */
async function anmelden({ abruf, basis, smartKonfiguration, scope, datum }) {
  const schritte = [];
  const tokenEndpoint = gleicheHerkunft(smartKonfiguration.token_endpoint, basis);
  const regAdresse = gleicheHerkunft(new URL('register-client', basis.endsWith('/') ? basis : basis + '/').href, basis);
  if (!(smartKonfiguration.token_endpoint_auth_methods_supported || []).includes('private_key_jwt')) throw new Error('Gegenstelle bietet private_key_jwt nicht an');
  if (!(smartKonfiguration.token_endpoint_auth_signing_alg_values_supported || []).includes('ES256')) throw new Error('Gegenstelle bietet ES256 nicht an');
  const schluessel = await schluesselpaarErzeugen();
  let clientId = null;
  let kid = null;
  for (let versuch = 0; versuch < 2 && !clientId; versuch++) {
    const kennung = 'vd-test-' + String(datum).replace(/-/g, '') + '-' + zufallHex(8);
    const r = await abruf('POST', regAdresse, { 'content-type': 'application/json' },
      JSON.stringify({ client_id: kennung, client_name: CLIENT_NAME, scopes: String(scope).split(/\s+/).filter(Boolean), jwk: schluessel.publicJwk }));
    schritte.push({ methode: 'POST', pfad: new URL(regAdresse).pathname, status: r.status });
    if (r.status === 200 || r.status === 201) {
      clientId = kennung;
      // Die Gegenstelle vergibt den kid des registrierten Schlüssels (llms.txt: next_steps.client_assertion_kid = <client_id>-key-1).
      let antwort = null;
      try { antwort = JSON.parse(r.koerper); } catch (e) { antwort = null; }
      const vergeben = antwort && antwort.next_steps && antwort.next_steps.client_assertion_kid;
      kid = (typeof vergeben === 'string' && vergeben.startsWith(kennung + '-')) ? vergeben : kennung + '-key-1';
    } else if (r.status !== 409) throw new Error('Registrierung abgelehnt: HTTP ' + r.status);
  }
  if (!clientId) throw new Error('Registrierung: Kennung zweimal vergeben (409)');
  const assertion = await clientAssertionBauen({ privateKey: schluessel.privateKey, kid, clientId, tokenEndpoint });
  const form = new URLSearchParams({
    grant_type: 'client_credentials',
    scope,
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: assertion,
  }).toString();
  const t = await abruf('POST', tokenEndpoint, { 'content-type': 'application/x-www-form-urlencoded' }, form);
  schritte.push({ methode: 'POST', pfad: new URL(tokenEndpoint).pathname, status: t.status });
  if (t.status !== 200) throw new Error('Token abgelehnt: HTTP ' + t.status);
  let antwort;
  try { antwort = JSON.parse(t.koerper); } catch (e) { throw new Error('Token-Antwort kein JSON'); }
  if (!antwort || typeof antwort.access_token !== 'string') throw new Error('Token-Antwort ohne access_token');
  return { clientId, token: antwort.access_token, gueltigS: antwort.expires_in, schritte };
}

module.exports = { CLIENT_NAME, schluesselpaarErzeugen, clientAssertionBauen, anmelden, gleicheHerkunft, ASSERTION_LEBENSDAUER_S, b64url };
