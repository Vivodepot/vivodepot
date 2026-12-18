'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Austausch-Brücke — ein Dokument aus Vivodepot an eine FHIR-Gegenstelle senden (Nachtrag zu U2-ADR-512, 29.11.2026)
   ────────────────────────────────────────────────────────────────────────────
   Die Anwendung bleibt ohne Netz (connect-src 'none'). Sie öffnet diese Seite als eigenes Fenster und gibt ihr per postMessage
   genau ein FHIR-Dokument, das die Person gewählt hat, und die Gegenstelle aus einem eingelassenen Modul. Diese Seite
   - nimmt nur eine Nachricht von window.opener, nur von einer bekannten Herkunft oder 'null', nur mit genau den Feldern des
     Auftrags, und nur einen Auftrag je Laden;
   - prüft Gegenstelle und Dokument neu (share/austausch/gegenstelle.js);
   - zeigt, was an wen geht, und sendet erst nach dem Klick (nicht in den ersten 800 ms nach dem Erscheinen);
   - meldet sich je Sendung mit frischem Schlüssel an (share/austausch/smart-backend.js) und schickt POST DocumentReference;
   - ruft jede Adresse mit redirect 'error', credentials 'omit', cache 'no-store' und ohne Referrer auf;
   - nimmt token_endpoint und Registrierung nur von derselben Herkunft wie die Basis;
   - läuft nicht, wenn sie eingebettet ist.
   Die Antwort an die Anwendung trägt nur Status und den Pfad aus Location, nie Token oder Inhalt.
   ════════════════════════════════════════════════════════════════════════════ */
(function (wurzel) {
  var G = wurzel.VD_GEGENSTELLE || (typeof require === 'function' ? require('./gegenstelle.js') : null);
  var S = wurzel.VD_SMART || (typeof require === 'function' ? require('./smart-backend.js') : null);

  var KLICK_SPERRE_MS = 800;
  var ID_MUSTER = /^[A-Za-z0-9_-]{22}$/;
  var NACHRICHT_FELDER = ['typ', 'fassung', 'id', 'bis', 'gegenstelle', 'art', 'daten'];
  var ERLAUBTE_METHODEN = ['GET', 'POST'];

  /* Der einzige Netzweg der Brücke. */
  function netzAbruf(holen) {
    var f = holen || (typeof fetch === 'function' ? fetch.bind(wurzel) : null);
    return function (methode, url, kopf, koerper) {
      if (ERLAUBTE_METHODEN.indexOf(methode) < 0) return Promise.reject(new Error('methode'));
      return f(url, { method: methode, headers: kopf || {}, body: koerper, redirect: 'error', credentials: 'omit', cache: 'no-store',
        referrerPolicy: 'no-referrer', mode: 'cors' }).then(function (r) {
        var k = {}; r.headers.forEach(function (v, n) { k[n.toLowerCase()] = v; });
        return r.text().then(function (t) { return { status: r.status, kopf: k, koerper: t }; });
      });
    };
  }

  /* Senden: erkunden → anmelden → POST DocumentReference. Liefert { status, ort, schritte }. */
  function senden(o) {
    var g = G.gegenstellePruefen(o.gegenstelle);
    var def = G.artVon(g, o.art);
    if (!def) return Promise.reject(new Error('art-nicht-angenommen'));
    var bundle = G.dokumentPruefen(o.text, def);
    var abruf = o.abruf, schritte = [];
    var adr = function (p) { return new URL(p, g.basis).href; };
    return abruf('GET', adr('.well-known/smart-configuration'), { accept: 'application/json' }).then(function (r) {
      schritte.push({ methode: 'GET', pfad: new URL(adr('.well-known/smart-configuration')).pathname, status: r.status });
      if (r.status !== 200) throw new Error('erkunden-' + r.status);
      var sk; try { sk = JSON.parse(r.koerper); } catch (_) { throw new Error('erkunden-kein-json'); }
      return S.anmelden({ abruf: abruf, basis: g.basis, smartKonfiguration: sk, scope: g.scope, registrierung: g.registrierung });
    }).then(function (a) {
      schritte = schritte.concat(a.schritte);
      var dr = G.documentReferenceBauen(o.text, def, bundle);
      return abruf('POST', adr('DocumentReference'), { authorization: 'Bearer ' + a.token, accept: 'application/fhir+json',
        'content-type': 'application/fhir+json' }, JSON.stringify(dr));
    }).then(function (r) {
      schritte.push({ methode: 'POST', pfad: new URL(adr('DocumentReference')).pathname, status: r.status });
      var ort = null;
      if (r.kopf && r.kopf.location) {
        try { var u = new URL(r.kopf.location, g.basis); if (u.origin === new URL(g.basis).origin) ort = u.pathname; } catch (_) { ort = null; }
      }
      return { status: r.status, ort: ort, schritte: schritte };
    });
  }

  /* Prüft eine Nachricht der Anwendung. Liefert den Auftrag oder null. */
  function auftragPruefen(d, herkunft, herkuenfte, jetzt) {
    var bekannt = (herkuenfte || []).indexOf(herkunft) >= 0;
    if (!bekannt && herkunft !== 'null') return null;
    if (!d || typeof d !== 'object' || d.typ !== 'vd-austausch-senden' || d.fassung !== 1) return null;
    var k = Object.keys(d);
    if (k.length !== NACHRICHT_FELDER.length || k.some(function (x) { return NACHRICHT_FELDER.indexOf(x) < 0; })) return null;
    if (!ID_MUSTER.test(d.id || '') || !(d.daten instanceof ArrayBuffer) || d.daten.byteLength > G.MAX_BYTES) return null;
    if (typeof d.bis !== 'number' || !isFinite(d.bis) || d.bis <= jetzt) return null;
    var g, text;
    try { g = G.gegenstellePruefen(d.gegenstelle); } catch (_) { return null; }
    var def = G.artVon(g, d.art);
    if (!def) return null;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(d.daten); } catch (_) { return null; }
    try { G.dokumentPruefen(text, def); } catch (_) { return null; }
    return { id: d.id, bis: d.bis, gegenstelle: g, art: d.art, text: text, laenge: d.daten.byteLength, bekannt: bekannt };
  }

  function groesse(n) { return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB'; }

  var api = { senden: senden, netzAbruf: netzAbruf, auftragPruefen: auftragPruefen, KLICK_SPERRE_MS: KLICK_SPERRE_MS, NACHRICHT_FELDER: NACHRICHT_FELDER };

  /* ── Seite ───────────────────────────────────────────────────────────────── */
  function seite() {
    var $ = function (id) { return document.getElementById(id); };
    var zeigen = function (id, t) { var e = $(id); if (e) e.textContent = t || ''; };
    // Eingebettet läuft die Seite nicht: frame-ancestors wirkt als meta nicht (Gegenlesung Krypto, Bedingung 4).
    if (wurzel.top !== wurzel.self) { document.body.textContent = ''; return; }
    var herkuenfte = (wurzel.VD_AUSTAUSCH_KONFIG && wurzel.VD_AUSTAUSCH_KONFIG.herkuenfte) || [];
    var auftrag = null, genommen = false, quelle = null, herkunft = null, gezeigt = 0;

    function antworten(nachricht) {
      if (!quelle) return;
      quelle.postMessage(nachricht, herkunft === 'null' ? '*' : herkunft);
    }
    function annehmen(e) {
      if (!wurzel.opener || e.source !== wurzel.opener || genommen) return;
      var a = auftragPruefen(e.data, e.origin, herkuenfte, Date.now());
      if (!a) return;
      genommen = true; auftrag = a; quelle = e.source; herkunft = e.origin; gezeigt = Date.now();
      var art = G.artVon(a.gegenstelle, a.art);
      zeigen('auftrag-was', art.anzeige + ' (' + groesse(a.laenge) + ')');
      zeigen('auftrag-an', a.gegenstelle.name);
      zeigen('auftrag-adresse', new URL(a.gegenstelle.basis).host);
      zeigen('auftrag-wer', a.bekannt ? 'Vivodepot' : 'eine Anwendung ohne erkennbare Herkunft (zum Beispiel Vivodepot vom Stick). Haben Sie nicht gerade selbst „An eine Stelle senden“ gewählt, senden Sie nichts.');
      $('auftrag').hidden = false;
    }
    function ausfuehren() {
      if (!auftrag || Date.now() - gezeigt < KLICK_SPERRE_MS) return;
      var a = auftrag; auftrag = null; $('auftrag').hidden = true; zeigen('fehler', '');
      if (Date.now() > a.bis) { zeigen('fehler', 'Der Auftrag ist abgelaufen. Bitte in Vivodepot neu wählen.'); antworten({ typ: 'vd-austausch-gesendet', fassung: 1, id: a.id, status: 0, ort: null }); return; }
      zeigen('status', 'Wird gesendet …');
      senden({ gegenstelle: a.gegenstelle, art: a.art, text: a.text, abruf: netzAbruf() }).then(function (r) {
        zeigen('status', r.status === 201 ? 'Angenommen (HTTP 201)' + (r.ort ? ': ' + r.ort : '') : 'Nicht angenommen (HTTP ' + r.status + ')');
        antworten({ typ: 'vd-austausch-gesendet', fassung: 1, id: a.id, status: r.status, ort: r.ort });
      }, function (x) {
        zeigen('status', '');
        zeigen('fehler', 'Nicht gesendet: ' + (x && x.message ? x.message : 'netz'));
        antworten({ typ: 'vd-austausch-gesendet', fassung: 1, id: a.id, status: 0, ort: null });
      });
    }
    wurzel.addEventListener('message', annehmen);
    $('auftrag-ja').onclick = ausfuehren;
    $('auftrag-nein').onclick = function () { if (!auftrag) return; var a = auftrag; auftrag = null; $('auftrag').hidden = true; zeigen('status', 'Nicht gesendet.'); antworten({ typ: 'vd-austausch-gesendet', fassung: 1, id: a.id, status: 0, ort: null }); };
    if (wurzel.opener) wurzel.opener.postMessage({ typ: 'vd-austausch-bereit', fassung: 1 }, '*');
  }

  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    wurzel.vdAustauschBruecke = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', seite); else seite();
  }
})(typeof self !== 'undefined' ? self : globalThis);
