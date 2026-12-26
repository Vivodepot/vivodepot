'use strict';
/* Abholseite: Anmeldung der Person bei einer Gesundheitseinrichtung (Patient Access).
   Standard: HL7 SMART App Launch 2.2.0 (Standalone Patient Launch, öffentlicher Client)
   Standard: RFC 7636 (PKCE, nur S256), RFC 7591 (dynamische Registrierung)
   Die EU Health Data API (hl7.fhir.eu.health-data-api 1.0.0-ballot) nennt für Patient Access genau diesen Weg:
   SMART-Discovery, Autorisierungscode mit PKCE, patient/-Scopes.
   ABLAUF:
     1. Discovery unter {basis}/.well-known/smart-configuration; ohne S256 in code_challenge_methods_supported kein Weiter.
     2. client_id aus dem Gegenstellen-Modul; fehlt sie und nennt die Einrichtung eine dynamische Registrierung (RFC 7591),
        meldet sich die Seite dort als öffentlicher Client an (token_endpoint_auth_method none).
     3. Weiterleitung zur Anmeldung mit state, aud = basis und code_challenge (S256).
     4. Rücksprung: state prüfen, Code mit code_verifier gegen das Zugangs-Token tauschen.
   GRENZEN:
     - Kein Erneuerungs-Token: der Scope darf offline_access und online_access nicht enthalten; ein ungefragt geschicktes
       refresh_token wird nicht übernommen. Das Zugangs-Token liegt nur im Speicher und endet mit der Seite.
     - Den Rücksprung überdauern nur state, code_verifier, basis und client_id, in sessionStorage dieses Tabs, beim Rücksprung
       vor jeder Prüfung gelöscht. Nie localStorage, nie Cookies, keine IndexedDB.
     - Schlüssel entstehen hier keine. Kein Pfad zu Passwort oder Schlüsseln eines Depots.
     - abruf() schickt nur GET und nur an Adressen unter der Basis der angemeldeten Einrichtung, und folgt keiner Weiterleitung
       (redirect 'error'): sonst ginge die Anfrage nach einer 30x-Antwort an eine Adresse, die nie geprüft wurde, und deren
       Inhalt stünde da, als käme er von der Einrichtung (Einwand Krypto 09.12.2026). */
(function (wurzel) {
  var VORGANG = 'vd-abholen-vorgang';
  var VERBOTENE_SCOPES = ['offline_access', 'online_access'];
  var zugang = null;   // { token, ablauf, patient, basis } nur im Speicher

  var enc = new TextEncoder();
  function b64u(bytes) {
    var s = ''; var a = new Uint8Array(bytes);
    for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /* 32 Byte Zufall → 43 Zeichen, innerhalb 43–128 nach RFC 7636 §4.1. */
  function zufall(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64u(a); }
  function sha256(text) { return crypto.subtle.digest('SHA-256', enc.encode(text)); }

  /* http nur für eine Probe, und nur, wenn sie den Schalter vor dem Laden setzt. */
  function sichereAdresse(u) {
    return u.protocol === 'https:' || (self.VD_ABHOLEN_PROBE === true && u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost'));
  }
  function basisNormal(eingabe) {
    var u = new URL(String(eingabe || '').trim());
    if (!sichereAdresse(u)) throw new Error('basis-nicht-https');
    u.search = ''; u.hash = '';
    return u.href.replace(/\/+$/, '');
  }
  function scopePruefen(scope) {
    var teile = String(scope || '').split(/\s+/).filter(Boolean);
    if (!teile.length) throw new Error('scope-leer');
    teile.forEach(function (s) { if (VERBOTENE_SCOPES.indexOf(s) >= 0) throw new Error('scope-erneuerung'); });
    return teile.join(' ');
  }
  function discovery(basis) {
    return fetch(basis + '/.well-known/smart-configuration', { credentials: 'omit', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('discovery-' + r.status); return r.json(); })
      .then(function (k) {
        var m = k && k.code_challenge_methods_supported;
        if (!Array.isArray(m) || m.indexOf('S256') < 0) throw new Error('pkce-s256-fehlt');
        ['authorization_endpoint', 'token_endpoint'].forEach(function (f) {
          if (typeof k[f] !== 'string') throw new Error('endpunkt-fehlt:' + f);
          if (!sichereAdresse(new URL(k[f]))) throw new Error('endpunkt-nicht-https:' + f);
        });
        if (k.registration_endpoint !== undefined && !sichereAdresse(new URL(k.registration_endpoint))) throw new Error('endpunkt-nicht-https:registration_endpoint');
        return k;
      });
  }
  function rueckspung() { return location.origin + location.pathname; }

  function registrieren(konf) {
    if (!konf.registration_endpoint) return Promise.reject(new Error('keine-client-kennung'));
    return fetch(konf.registration_endpoint, {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: self.VD_ABHOLEN_KONFIG.name, redirect_uris: [rueckspung()], grant_types: ['authorization_code'],
        response_types: ['code'], token_endpoint_auth_method: 'none'
      })
    }).then(function (r) { if (!r.ok) throw new Error('registrierung-' + r.status); return r.json(); })
      .then(function (j) { if (!j || typeof j.client_id !== 'string' || !j.client_id) throw new Error('registrierung-ohne-kennung'); return j.client_id; });
  }

  /* Schritt 1–3. Verlässt die Seite. gegenstelle: { basis, client_id?, scope } aus dem Modul oder der Eingabe der Person. */
  function anmelden(gegenstelle) {
    return Promise.resolve().then(function () {
      var basis = basisNormal(gegenstelle && gegenstelle.basis);
      var scope = scopePruefen(gegenstelle && gegenstelle.scope);
      return discovery(basis).then(function (konf) {
        var kennung = gegenstelle.client_id ? Promise.resolve(String(gegenstelle.client_id)) : registrieren(konf);
        return kennung.then(function (clientId) {
          var verifier = zufall(32); var state = zufall(16);
          return sha256(verifier).then(function (h) {
            sessionStorage.setItem(VORGANG, JSON.stringify({ verifier: verifier, state: state, basis: basis, client_id: clientId }));
            var u = new URL(konf.authorization_endpoint);
            u.search = new URLSearchParams({
              response_type: 'code', client_id: clientId, redirect_uri: rueckspung(), scope: scope, state: state,
              aud: basis, code_challenge: b64u(h), code_challenge_method: 'S256'
            }).toString();
            location.assign(u.href);
            return u.href;
          });
        });
      });
    });
  }

  function tokenAnfrage(konf, felder) {
    return fetch(konf.token_endpoint, {
      method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams(felder).toString()
    }).then(function (r) { if (!r.ok) throw new Error('token-' + r.status); return r.json(); });
  }

  /* Schritt 4. Läuft beim Laden der Seite; tut nichts, wenn kein Rücksprung vorliegt. */
  function ruecksprungVerarbeiten() {
    var q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return Promise.resolve(null);
    history.replaceState(null, '', rueckspung());
    var roh = sessionStorage.getItem(VORGANG); sessionStorage.removeItem(VORGANG);   // einmal benutzbar, auch wenn danach etwas scheitert
    return Promise.resolve().then(function () {
      var p = roh ? JSON.parse(roh) : null;
      if (!p) throw new Error('kein-anmeldevorgang');
      if (q.get('state') !== p.state) throw new Error('state-abweichend');
      if (q.has('error')) throw new Error('anmeldung-abgebrochen');
      var basis = basisNormal(p.basis);
      return discovery(basis).then(function (konf) {
        return tokenAnfrage(konf, {
          grant_type: 'authorization_code', code: q.get('code'), redirect_uri: rueckspung(),
          client_id: p.client_id, code_verifier: p.verifier
        }).then(function (t) {
          if (!t || typeof t.access_token !== 'string' || !t.access_token) throw new Error('token-ohne-zugang');
          if (String(t.token_type || '').toLowerCase() !== 'bearer') throw new Error('token-art');
          if (typeof t.patient !== 'string' || !/^[A-Za-z0-9\-.]{1,64}$/.test(t.patient)) throw new Error('token-ohne-patient');
          var dauer = Number(t.expires_in) > 0 ? Math.min(Number(t.expires_in), 3600) : 300;
          zugang = { token: t.access_token, ablauf: Date.now() + 1000 * dauer, patient: t.patient, basis: basis };   // t.refresh_token wird nicht übernommen
          return { basis: basis, patient: t.patient };
        });
      });
    });
  }

  /* Nur GET, nur unter der Basis der angemeldeten Einrichtung. Das Token geht nie an eine Adresse aus fremdem Text,
     die nicht unter dieser Basis liegt (Folgeseite, Anhang eines Dokuments). */
  function adresseUnterBasis(adresse) {
    if (!zugang) throw new Error('nicht-angemeldet');
    var u = new URL(adresse, zugang.basis + '/');
    var b = new URL(zugang.basis + '/');
    if (u.origin !== b.origin || u.pathname.indexOf(b.pathname) !== 0) throw new Error('fremde-adresse');
    if (!sichereAdresse(u)) throw new Error('basis-nicht-https');
    return u.href;
  }
  function abruf(adresse) {
    return Promise.resolve().then(function () {
      var ziel = adresseUnterBasis(adresse);
      if (Date.now() >= zugang.ablauf) throw new Error('zugang-abgelaufen');
      return fetch(ziel, { credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + zugang.token, Accept: 'application/fhir+json' } });
    });
  }

  function sitzung() { return zugang ? { basis: zugang.basis, patient: zugang.patient } : null; }
  function abmelden() { zugang = null; sessionStorage.removeItem(VORGANG); return 'lokal-geloescht'; }

  wurzel.vdAbholenAnmeldung = Object.freeze({
    anmelden: anmelden, ruecksprungVerarbeiten: ruecksprungVerarbeiten, abruf: abruf, sitzung: sitzung, abmelden: abmelden,
    basisNormal: basisNormal
  });
})(self);
