'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   share/austausch/smart-backend.js — Anmeldung bei einer FHIR-Gegenstelle nach SMART App Launch, Backend Services
   (client_credentials, private_key_jwt, ES384 oder ES256). Für die Austausch-Brücke (share/austausch/bruecke.js); läuft ebenso unter Node
   (Proben).

   Standard: SMART App Launch 2.2.0, Backend Services und .well-known/smart-configuration
   Standard: RFC 7523 (JWT Client Assertion), RFC 6749 (client_credentials)

   Herkunft: tools/lib/smart-backend-anmeldung.js (Werkzeug vom 19.11.2026), hier ohne Buffer.
   ────────────────────────────────────────────────────────────────────────────
   - Verfahren: SMART App Launch 2.2.0 verlangt vom Client ES384 und RS384 (client-confidential-asymmetric.html); die Brücke nimmt
     ES384, wenn die Gegenstelle es in token_endpoint_auth_signing_alg_values_supported nennt, sonst ES256, wenn sie nur das nennt
     (gemessen 29.11.2026: der EHDS-Testserver bietet nur ES256), sonst Abbruch. RS384 nicht: ein RSA-Schlüssel je Sendung kostet Sekunden.
   - Je Sendung entsteht ein frisches Schlüsselpaar EC (P-384 oder P-256) im Speicher, privater Teil nicht exportierbar (extractable=false).
     Hinaus geht nur der öffentliche Teil als JWK ohne `d`. Kein Bezug zu einem Depot und seinen Schlüsseln.
   - Die Client-Assertion trägt ein frisches `jti` (16 Byte Zufall) und lebt 60 Sekunden.
   - Die Registrierung trägt nur neutrale Angaben: Kennung aus Zufall, `client_name`, Scope, öffentlicher Schlüssel.
   - token_endpoint und Registrierung müssen auf derselben Herkunft liegen wie die Basis der Gegenstelle; sonst Abbruch.
   - `abruf(methode, url, kopf, koerper)` → { status, kopf, koerper } ist der einzige Netzweg; die Brücke setzt ihn mit
     redirect 'error', credentials 'omit', cache 'no-store' und ohne Referrer.
   Proben: tests/austausch-bruecke-senden.test.js.
   ════════════════════════════════════════════════════════════════════════════ */
(function (wurzel) {
  var ASSERTION_LEBENSDAUER_S = 60;
  var K = wurzel.VD_AUSTAUSCH_KONFIG || (typeof require === 'function' ? require('./konfiguration.js') : null);
  if (!K) throw new Error('seiten-module-fehlen');
  var CLIENT_NAME = K.name;   // der Name der Marke
  var VERFAHREN = Object.freeze({
    ES384: Object.freeze({ kurve: 'P-384', hash: 'SHA-384', laenge: 96 }),
    ES256: Object.freeze({ kurve: 'P-256', hash: 'SHA-256', laenge: 64 }),
  });
  var VORRANG = Object.freeze(['{{signaturVorrang}}']);
  function verfahrenWaehlen(angeboten) {
    var a = Array.isArray(angeboten) ? angeboten : [];
    for (var i = 0; i < VORRANG.length; i++) if (a.indexOf(VORRANG[i]) >= 0) return VORRANG[i];
    return null;
  }

  function bytesZuB64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function textZuB64url(text) { return bytesZuB64url(new TextEncoder().encode(text)); }
  function zufallHex(n) {
    var b = new Uint8Array(n); crypto.getRandomValues(b);
    var s = ''; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }

  /* Eine Adresse gilt nur mit https und auf genau der Herkunft der Basis. */
  function gleicheHerkunft(adresse, basis) {
    var a = new URL(adresse), b = new URL(basis);
    if (a.protocol !== 'https:' || a.username || a.password) throw new Error('adresse-nicht-https');
    if (a.origin !== b.origin) throw new Error('adresse-fremde-herkunft');
    return a.href;
  }

  /* Die Beschreibung der Gegenstelle holen: { konfiguration, schritt }. */
  var ERKUNDEN_PFAD = '.well-known/smart-configuration';
  function erkunden(o) {
    var adresse = new URL(ERKUNDEN_PFAD, o.basis);
    return o.abruf('GET', adresse.href, { accept: 'application/json' }).then(function (r) {
      if (r.status !== 200) throw new Error('erkunden-' + r.status);
      var sk; try { sk = JSON.parse(r.koerper); } catch (_) { throw new Error('erkunden-kein-json'); }
      return { konfiguration: sk, schritt: { methode: 'GET', pfad: adresse.pathname, status: r.status } };
    });
  }
  /* Woran die Kennungen der Fehler dieser Datei zu erkennen sind; den Satz dazu wählt die Seite. */
  var FEHLER = Object.freeze({
    erkunden: /^erkunden-/,
    anmeldung: /^(registrierung|token)-|^(kein-private-key-jwt|kein-verfahren)$/,
    adresse: /^adresse-(nicht-https|fremde-herkunft)$/,
  });

  function schluesselpaarErzeugen(alg) {
    var v = VERFAHREN[alg || 'ES384'];
    if (!v) return Promise.reject(new Error('verfahren-unbekannt'));
    return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: v.kurve }, false, ['sign', 'verify']).then(function (paar) {
      return crypto.subtle.exportKey('jwk', paar.publicKey).then(function (roh) {
        return { privateKey: paar.privateKey, alg: alg || 'ES384', publicJwk: { kty: roh.kty, crv: roh.crv, x: roh.x, y: roh.y, alg: alg || 'ES384', use: 'sig' } };
      });
    });
  }

  function clientAssertionBauen(o) {
    if (!o.clientId || !o.tokenEndpoint || !o.kid) return Promise.reject(new Error('assertion-unvollstaendig'));
    var alg = o.alg || 'ES384', v = VERFAHREN[alg];
    if (!v) return Promise.reject(new Error('verfahren-unbekannt'));
    var iat = Math.floor((o.jetztMs == null ? Date.now() : o.jetztMs) / 1000);
    var kopf = { alg: alg, typ: 'JWT', kid: o.kid };
    var inhalt = { iss: o.clientId, sub: o.clientId, aud: o.tokenEndpoint, jti: zufallHex(16), iat: iat, exp: iat + ASSERTION_LEBENSDAUER_S };
    var zuSignieren = textZuB64url(JSON.stringify(kopf)) + '.' + textZuB64url(JSON.stringify(inhalt));
    return crypto.subtle.sign({ name: 'ECDSA', hash: v.hash }, o.privateKey, new TextEncoder().encode(zuSignieren)).then(function (sig) {
      var s = new Uint8Array(sig);
      if (s.length !== v.laenge) throw new Error('signatur-laenge');
      return zuSignieren + '.' + bytesZuB64url(s);
    });
  }

  /* Anmelden: Registrierung an `registrierung` (relativ zur Basis), dann Token. Liefert { token, schritte }; `schritte` trägt nur
     Methode, Pfad und Status. */
  function anmelden(o) {
    var basis = o.basis, sk = o.smartKonfiguration || {}, schritte = [];
    var tokenEndpoint, regAdresse;
    try {
      tokenEndpoint = gleicheHerkunft(sk.token_endpoint, basis);
      regAdresse = gleicheHerkunft(new URL(o.registrierung, basis.slice(-1) === '/' ? basis : basis + '/').href, basis);
    } catch (e) { return Promise.reject(e); }
    if ((sk.token_endpoint_auth_methods_supported || []).indexOf('private_key_jwt') < 0) return Promise.reject(new Error('kein-private-key-jwt'));
    var alg = verfahrenWaehlen(sk.token_endpoint_auth_signing_alg_values_supported);
    if (!alg) return Promise.reject(new Error('kein-verfahren'));
    var schluessel, clientId, kid;
    return schluesselpaarErzeugen(alg).then(function (s) {
      schluessel = s;
      clientId = 'vd-' + zufallHex(12);
      return o.abruf('POST', regAdresse, { 'content-type': 'application/json' },
        JSON.stringify({ client_id: clientId, client_name: CLIENT_NAME, scopes: String(o.scope).split(/\s+/).filter(Boolean), jwk: s.publicJwk }));
    }).then(function (r) {
      schritte.push({ methode: 'POST', pfad: new URL(regAdresse).pathname, status: r.status });
      if (r.status !== 200 && r.status !== 201) throw new Error('registrierung-' + r.status);
      var antwort = null; try { antwort = JSON.parse(r.koerper); } catch (_) { antwort = null; }
      var vergeben = antwort && antwort.next_steps && antwort.next_steps.client_assertion_kid;
      kid = (typeof vergeben === 'string' && vergeben.indexOf(clientId + '-') === 0) ? vergeben : clientId + '-key-1';
      return clientAssertionBauen({ privateKey: schluessel.privateKey, alg: alg, kid: kid, clientId: clientId, tokenEndpoint: tokenEndpoint });
    }).then(function (assertion) {
      var form = new URLSearchParams({ grant_type: 'client_credentials', scope: o.scope,
        client_assertion_type: '{{assertionTyp}}', client_assertion: assertion }).toString();
      return o.abruf('POST', tokenEndpoint, { 'content-type': 'application/x-www-form-urlencoded' }, form);
    }).then(function (t) {
      schritte.push({ methode: 'POST', pfad: new URL(tokenEndpoint).pathname, status: t.status });
      if (t.status !== 200) throw new Error('token-' + t.status);
      var a; try { a = JSON.parse(t.koerper); } catch (_) { throw new Error('token-kein-json'); }
      if (!a || typeof a.access_token !== 'string') throw new Error('token-fehlt');
      return { token: a.access_token, alg: alg, schritte: schritte };
    });
  }

  var api = { FEHLER: FEHLER, erkunden: erkunden, CLIENT_NAME: CLIENT_NAME, ASSERTION_LEBENSDAUER_S: ASSERTION_LEBENSDAUER_S, gleicheHerkunft: gleicheHerkunft, VERFAHREN: VERFAHREN, verfahrenWaehlen: verfahrenWaehlen,
    schluesselpaarErzeugen: schluesselpaarErzeugen, clientAssertionBauen: clientAssertionBauen, anmelden: anmelden, bytesZuB64url: bytesZuB64url };
  if (typeof module === 'object' && module.exports) module.exports = api; else wurzel.VD_SMART = api;
})(typeof self !== 'undefined' ? self : globalThis);
