'use strict';
/* Abholseite: Oberfläche. Lädt die Sprache (abholen/sprachen/) und die Einrichtungen (abholen/gegenstellen/), meldet über
   smart-patient.js an, holt über abholen-daten.js ab und bietet das Ergebnis als Datei an. Texte nur aus dem Sprachmodul,
   gesetzt über textContent. Was die Person zwischen Anmeldung und Rücksprung gewählt hat (Moduldatei, Adresse), liegt in
   sessionStorage dieses Tabs und wird beim Rücksprung gelesen und sofort gelöscht.
   Zwei Seiten, ein Skript (Entscheidung CSP Abholseite, Weg A): abholen.html (data-art="fest") kennt nur die festen
   Einrichtungen, ihre CSP lässt nur deren Hosts zu; abholen-andere-adresse.html (data-art="andere-adresse") nimmt nur die
   frei eingegebene Adresse, nur dort gilt connect-src https:. Jede Seite lädt nur die Module ihres Wegs und nimmt beim
   Rücksprung nur einen Vorgang ihres Wegs an. */
(function () {
  if (!self.VD_ABHOLEN_KONFIG) throw new Error('seiten-module-fehlen');   // ohne die eingesetzte Marke läuft die Seite nicht
  var WAHL = 'vd-abholen-wahl';
  var A = self.vdAbholenAnmeldung, D = self.vdAbholenDaten;
  var T = null, VERZ = null, MODULE = {};
  var ART = document.body.getAttribute('data-art') === 'andere-adresse' ? 'andere-adresse' : 'fest';
  var $ = function (id) { return document.getElementById(id); };

  function json(pfad) {
    return fetch(pfad, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('modul-' + r.status); return r.json(); });
  }
  function t(k, werte) {
    var s = String(T[k] || '');
    Object.keys(werte || {}).forEach(function (w) { s = s.split('{' + w + '}').join(String(werte[w])); });
    return s;
  }
  /* Two entries, joined by the text of the language; a module that forgets {a} or {b} loses no entry (built-in rule as in the core). */
  function verbunden(a, b) {
    var form = t('aufzaehlungWeiter'), regel = form.indexOf('{a}') >= 0 && form.indexOf('{b}') >= 0 ? form : '{a} · {b}';
    return regel.replace(/\{([ab])\}/g, function (_, k) { return k === 'a' ? a : b; });
  }
  function fehlerText(e) {
    var code = String((e && e.message) || '');
    if (/^abruf-5\d\d$/.test(code)) code = 'abruf-5xx';
    return (T.fehler && T.fehler[code]) || T.fehler.allgemein;
  }
  function fehler(e) { var f = $('fehler'); f.textContent = fehlerText(e); f.hidden = false; }

  function spracheWaehlen(vz) {
    var q = new URLSearchParams(location.search).get('sprache');
    var wunsch = [q].concat(navigator.languages || [navigator.language]).filter(Boolean);
    // For each wish the whole code first (pt-BR as a language of its own), then the language without a region.
    var find = function (code) { return vz.sprachen.find(function (s) { return s.toLowerCase() === code; }); };
    return wunsch.map(function (s) { var w = String(s).toLowerCase(); return find(w) || find(w.split('-')[0]); }).find(Boolean) || vz.standard;
  }
  function modulPruefen(m, id) {
    if (!m || m.id !== id || typeof m.name !== 'string' || typeof m.scope !== 'string' || !Array.isArray(m.abfragen)) throw new Error('modul-ungueltig');
    return m;
  }

  function texteSetzen() {
    document.documentElement.lang = T.sprache;
    document.documentElement.dir = T.schreibrichtung;
    $('titel').textContent = t('titel'); document.title = t('titel');
    $('einleitung').textContent = t('einleitung');
    if (ART === 'fest') $('einrichtung-beschriftung').textContent = t('einrichtung');
    else $('adresse-beschriftung').textContent = t('andereAdresse');
    $('anderer-weg').textContent = ART === 'fest' ? t('andereAdresse') : t('zurAuswahl');
    $('anmelden').textContent = t('anmelden');
    $('abmelden').textContent = t('abmelden');
  }
  function wegModule() { return ART === 'fest' ? VERZ.gegenstellen.slice() : [VERZ.andereAdresse]; }
  function auswahlFuellen() {
    if (ART !== 'fest') return;
    var s = $('einrichtung');
    VERZ.gegenstellen.forEach(function (id) {
      var m = MODULE[id]; var o = document.createElement('option');
      o.value = id; o.textContent = m.name + (m.testumgebung ? ' (' + t('testumgebung') + ')' : '');
      s.appendChild(o);
    });
  }

  function anmelden() {
    $('fehler').hidden = true;
    var adresse = ART === 'fest' ? '' : $('adresse').value.trim();
    var id = ART === 'fest' ? $('einrichtung').value : VERZ.andereAdresse;
    var m = MODULE[id];
    var gegenstelle = ART === 'fest' ? { basis: m.basis, client_id: m.client_id, scope: m.scope } : { basis: adresse, scope: m.scope };
    sessionStorage.setItem(WAHL, JSON.stringify({ modul: id }));
    A.anmelden(gegenstelle).catch(function (e) { sessionStorage.removeItem(WAHL); fehler(e); });
  }

  function dateiKnopf(text, name, inhalt) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'vd-knopf--neben'; b.textContent = text;
    b.addEventListener('click', function () {
      var url = URL.createObjectURL(new Blob([JSON.stringify(inhalt, null, 2)], { type: D.MEDIENTYP }));
      var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    });
    var p = document.createElement('p'); p.appendChild(b); $('dateien').appendChild(p);
  }

  function nachRuecksprung(s) {
    var roh = sessionStorage.getItem(WAHL); sessionStorage.removeItem(WAHL);
    var wahl = roh ? JSON.parse(roh) : null;
    var m = wahl && Object.prototype.hasOwnProperty.call(MODULE, wahl.modul) ? MODULE[wahl.modul] : null;   // nur Module dieses Wegs sind geladen
    if (!m) throw new Error('kein-anmeldevorgang');
    $('wahl').hidden = true; $('ergebnis').hidden = false; $('stand').textContent = t('laeuft');
    return D.abholen({ gegenstelle: m, patient: s.patient, abruf: A.abruf }).then(function (erg) {
      var zeit = new Date().toISOString();
      var bundle = D.sammlung(erg.ressourcen, s.basis, zeit);
      if (!bundle && !erg.dokumente.length) throw new Error('nichts-abgeholt');
      $('stand').textContent = t('abgeholt', { anzahl: erg.ressourcen.length + erg.dokumente.length });
      if (erg.nichtAngeboten.length) { $('nicht-angeboten').textContent = t('nichtAngeboten', { liste: erg.nichtAngeboten.reduce(function (a, b) { return verbunden(a, b); }) }); $('nicht-angeboten').hidden = false; }
      if (bundle) dateiKnopf(t('dateiSpeichern'), D.dateiname(T.dateiname, s.basis, zeit), bundle);
      erg.dokumente.forEach(function (d, i) { dateiKnopf(t('dokumentSpeichern', { titel: d.titel || String(i + 1) }), D.dateiname(T.dateinameDokument, s.basis, zeit, i + 1), d.bundle); });
    });
  }

  function abmelden() {
    A.abmelden(); sessionStorage.removeItem(WAHL);
    $('dateien').textContent = ''; $('nicht-angeboten').hidden = true;
    $('stand').textContent = t('abgemeldet'); $('abmelden').hidden = true;
  }

  json('sprachen/verzeichnis.json').then(function (vz) {
    return Promise.all([json('sprachen/' + spracheWaehlen(vz) + '.json'), json('gegenstellen/verzeichnis.json')]);
  }).then(function (e) {
    T = e[0]; VERZ = e[1];
    var ids = wegModule();
    return Promise.all(ids.map(function (id) { return json('gegenstellen/' + encodeURIComponent(id) + '.json').then(function (m) { MODULE[id] = modulPruefen(m, id); }); }));
  }).then(function () {
    texteSetzen(); auswahlFuellen();
    $('anmelden').addEventListener('click', anmelden);
    $('abmelden').addEventListener('click', abmelden);
    return A.ruecksprungVerarbeiten().then(function (s) { if (s) return nachRuecksprung(s); });
  }).catch(function (e) { if (T) fehler(e); else document.body.textContent = String(e && e.message || e); });
})();
