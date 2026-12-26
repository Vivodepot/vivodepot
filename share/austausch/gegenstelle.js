'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   share/austausch/gegenstelle.js — Gegenstelle und Sendeauftrag prüfen, DocumentReference bauen und einreichen (Austausch-Brücke).
   ────────────────────────────────────────────────────────────────────────────
   Standard: IHE MHD ITI-105 (Simplified Publish), wie die HL7 Europe Health Data API 1.0.0-ballot es nennt
   Standard: HL7 FHIR R4 (4.0.1)

   Die Gegenstelle kommt als Modul (modulTyp 'gegenstelle') aus der Anwendung, die es über den geprüften Einlass genommen hat.
   Die Brücke prüft sie trotzdem neu (Gegenlesung Krypto 29.11.2026, Bedingung 3): Basis https, ohne Zugangsdaten, ohne Steuer-
   oder Leerzeichen; Registrierung als Pfad unter der Basis; Scope nur aus der festen Liste; Transport nur MHD ITI-105.
   Die Dokumentarten bringt das Modul selbst mit (Code, Anzeige, Profile; Wort der Abstimmung 13.12.2026), die Brücke prüft nur die Form.
   Ein Dokument geht nur hinaus, wenn es ein FHIR-Dokument (Bundle type document) ist, ein Profil der gewählten Art trägt und
   die Person bestätigt. Gesendet wird als DocumentReference mit dem Dokument als base64-Anhang (IHE MHD ITI-105,
   Simplified Publish, nach der HL7 Europe Health Data API). Proben: tests/austausch-bruecke-senden.test.js.
   ════════════════════════════════════════════════════════════════════════════ */
(function (wurzel) {
  var SCOPES = Object.freeze(['system/DocumentReference.c', 'system/DocumentReference.write']);
  var MODUL_FELDER = Object.freeze(['modulTyp', 'moduleVersion', 'id', 'name', 'basis', 'anmeldung', 'registrierung', 'scope', 'transport', 'dokumentarten']);
  var MAX_BYTES = 5 * 1024 * 1024;
  var MEDIENTYP = 'application/fhir+json';   // für Anhang und Sendung; die Brücke nennt ihn nicht selbst
  /* Die Form einer Dokumentart, gleich wie im Kern (_gegenstelleArtenPruefen). */
  var ART_FELDER = Object.freeze(['anzeige', 'code', 'profile']);
  var ARTEN_MAX = 16, PROFILE_MAX = 8;

  function profilForm(p) {
    return typeof p === 'string' && p.length <= 300 && /^https?:\/\/[^\s|"'<>\\]+$/.test(p) && p.indexOf('/StructureDefinition/') > 0;
  }
  function artenPruefen(arten) {
    if (!Array.isArray(arten) || !arten.length || arten.length > ARTEN_MAX) return null;
    var codes = [], raus = [];
    for (var i = 0; i < arten.length; i++) {
      var a = arten[i];
      if (!a || typeof a !== 'object' || Array.isArray(a) || Object.keys(a).sort().join() !== ART_FELDER.join()) return null;
      if (typeof a.code !== 'string' || !/^[0-9]{1,7}-[0-9]$/.test(a.code) || codes.indexOf(a.code) >= 0) return null;
      if (typeof a.anzeige !== 'string' || !a.anzeige.trim() || a.anzeige.length > 120 || /[\u0000-\u001f<>]/.test(a.anzeige)) return null;
      if (!Array.isArray(a.profile) || !a.profile.length || a.profile.length > PROFILE_MAX || !a.profile.every(profilForm)) return null;
      codes.push(a.code);
      raus.push(Object.freeze({ code: a.code, anzeige: a.anzeige.trim(), profile: Object.freeze(a.profile.slice()) }));
    }
    return Object.freeze(raus);
  }
  /* Die Dokumentart der geprüften Gegenstelle mit diesem Code, oder null. */
  function artVon(g, code) {
    var arten = (g && g.dokumentarten) || [];
    for (var i = 0; i < arten.length; i++) if (arten[i].code === code) return arten[i];
    return null;
  }

  function adressePruefen(s) {
    if (typeof s !== 'string' || s.length > 512 || /[\u0000- \u007f-\u009f]/.test(s)) return null;
    var u; try { u = new URL(s); } catch (_) { return null; }
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) return null;
    return u;
  }

  /* Prüft ein Gegenstellen-Modul. Liefert die geprüfte Fassung (nur bekannte Felder) oder wirft mit Grund. */
  function gegenstellePruefen(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('gegenstelle-form');
    if (Object.keys(m).some(function (k) { return MODUL_FELDER.indexOf(k) < 0; })) throw new Error('gegenstelle-feld');
    if (m.modulTyp !== 'gegenstelle' || m.moduleVersion !== 1) throw new Error('gegenstelle-typ');
    if (typeof m.id !== 'string' || !/^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/.test(m.id) || m.id.length > 120) throw new Error('gegenstelle-id');
    if (typeof m.name !== 'string' || !m.name.trim() || m.name.length > 120 || /[\u0000-\u001f<>]/.test(m.name)) throw new Error('gegenstelle-name');
    var u = adressePruefen(m.basis);
    if (!u) throw new Error('gegenstelle-basis');
    if (m.anmeldung !== 'smart-backend') throw new Error('gegenstelle-anmeldung');
    // Ein Pfad unter der Basis: Segmente aus Buchstaben, Ziffern, Punkt, Strich; kein Segment nur aus Punkten.
    if (typeof m.registrierung !== 'string' || !/^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/.test(m.registrierung)) throw new Error('gegenstelle-registrierung');
    var scopes = typeof m.scope === 'string' ? m.scope.split(' ') : [];
    if (!scopes.length || scopes.some(function (s) { return SCOPES.indexOf(s) < 0; })) throw new Error('gegenstelle-scope');
    if (m.transport !== 'mhd-iti-105') throw new Error('gegenstelle-transport');
    var arten = artenPruefen(m.dokumentarten);
    if (!arten) throw new Error('gegenstelle-arten');
    var basis = u.href.slice(-1) === '/' ? u.href : u.href + '/';
    return Object.freeze({ modulTyp: 'gegenstelle', moduleVersion: 1, id: m.id, name: m.name.trim(), basis: basis, anmeldung: m.anmeldung,
      registrierung: m.registrierung, scope: m.scope, transport: m.transport, dokumentarten: arten });
  }

  /* Prüft das Dokument gegen die Art (aus artVon). Liefert das geparste Bündel oder wirft. */
  function dokumentPruefen(text, def) {
    if (!def || !Array.isArray(def.profile)) throw new Error('dokument-art');
    if (typeof text !== 'string' || !text) throw new Error('dokument-leer');
    var b; try { b = JSON.parse(text); } catch (_) { throw new Error('dokument-kein-json'); }
    if (!b || b.resourceType !== 'Bundle' || b.type !== 'document') throw new Error('dokument-kein-fhir-dokument');
    var profile = (b.meta && Array.isArray(b.meta.profile)) ? b.meta.profile.filter(function (p) { return typeof p === 'string'; }).map(function (p) { return p.split('|')[0]; }) : [];
    if (!profile.some(function (p) { return def.profile.indexOf(p) >= 0; })) throw new Error('dokument-profil');
    return b;
  }

  function utf8ZuB64(text) {
    var bytes = new TextEncoder().encode(text), s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /* DocumentReference nach MHD ITI-105: die Art als Code aus dem Modul (Anzeige als type.text), das Dokument byte-gleich als
     base64-Anhang. Der Bezug auf die Person ist der Patient aus dem Bündel; die Gegenstelle ordnet ihn selbst zu. */
  function documentReferenceBauen(text, def, bundle) {
    var patient = (bundle.entry || []).map(function (e) { return e && e.resource; }).filter(function (r) { return r && r.resourceType === 'Patient'; })[0];
    var dr = { resourceType: 'DocumentReference', status: 'current',
      type: { coding: [{ system: '{{dokumentTypSystem}}', code: def.code }], text: def.anzeige },
      content: [{ attachment: { contentType: MEDIENTYP, data: utf8ZuB64(text) } }] };
    if (patient && typeof patient.id === 'string' && /^[A-Za-z0-9.-]{1,64}$/.test(patient.id)) dr.subject = { reference: 'Patient/' + patient.id };
    return dr;
  }

  /* Einreichen: POST DocumentReference mit dem Token der Anmeldung. Liefert { status, ort, schritt }; `ort` ist der Pfad aus Location, nur
     auf der Herkunft der Basis. Bricht der Abruf ab, kann die Stelle das Dokument schon haben: eigene Kennung, damit niemand es
     ahnungslos zweimal sendet. */
  function einreichen(o) {
    var basis = new URL(o.basis), adresse = new URL('DocumentReference', o.basis);
    return o.abruf('POST', adresse.href, { authorization: 'Bearer ' + o.token, accept: MEDIENTYP, 'content-type': MEDIENTYP },
      JSON.stringify(o.dokument)).catch(function () { throw new Error('gesendet-unklar'); }).then(function (r) {
      var ort = null;
      if (r.kopf && r.kopf.location) {
        try { var u = new URL(r.kopf.location, basis); if (u.origin === basis.origin) ort = u.pathname; } catch (_) { ort = null; }
      }
      return { status: r.status, ort: ort, schritt: { methode: 'POST', pfad: adresse.pathname, status: r.status } };
    });
  }

  var api = { einreichen: einreichen, ART_FELDER: ART_FELDER, SCOPES: SCOPES, MODUL_FELDER: MODUL_FELDER, MAX_BYTES: MAX_BYTES, MEDIENTYP: MEDIENTYP, adressePruefen: adressePruefen,
    artenPruefen: artenPruefen, artVon: artVon, profilForm: profilForm,
    gegenstellePruefen: gegenstellePruefen, dokumentPruefen: dokumentPruefen, documentReferenceBauen: documentReferenceBauen, utf8ZuB64: utf8ZuB64 };
  if (typeof module === 'object' && module.exports) module.exports = api; else wurzel.VD_GEGENSTELLE = api;
})(typeof self !== 'undefined' ? self : globalThis);
