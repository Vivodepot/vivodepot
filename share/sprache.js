'use strict';
/* Texte, Marke und Betrieb der Seiten zum Ablegen und Zurücknehmen kommen aus Modulen (21.12.2026), nicht aus dem Code:
     sprachen/verzeichnis.json und sprachen/<sprache>.json   die Texte je Sprache (Abschnitte gemeinsam, ablegen, zuruecknehmen)
     marke.json                                              Name und Adressen der Marke, gebacken aus dem Marken-Modul
     betrieb.json                                            wer die Ablage betreibt: Betreiberin, Kontakt, Impressum, Datenschutz
                                                             (modulTyp ablageBetrieb; gilt nur für diese Seiten, nicht für die App)
   Eine neue Sprache ist eine neue Datei in sprachen/ und ein Eintrag im Verzeichnis; eine andere Marke oder Betreiberin ist
   eine andere marke.json oder betrieb.json. Platzhalter in den Texten: {name}, {ablageHost}, {betreiberin}, {kontakt}.
   Elemente mit data-t bekommen ihren Text, Verweise mit data-adresse ihr Ziel aus betrieb.json. Abrufe nur von derselben
   Herkunft und ohne Anmeldedaten; die CSP der Seiten erlaubt connect-src 'self'. */
(function () {
  function json(pfad) {
    return fetch(pfad, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('modul-' + r.status + '-' + pfad);
      return r.json();
    });
  }

  function spracheWaehlen(vz) {
    var wunsch = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']);
    // For each wish the whole code first (pt-BR as a language of its own), then the language without a region.
    var find = function (code) { return vz.sprachen.find(function (s) { return s.toLowerCase() === code; }); };
    return wunsch.map(function (s) { var w = String(s).toLowerCase(); return find(w) || find(w.split('-')[0]); }).find(Boolean) || vz.standard;
  }

  function einsetzen(text, werte) {
    return String(text).replace(/\{(name|ablageHost|betreiberin|kontakt)\}/g, function (_, k) { return werte[k]; });
  }

  /* seite: 'ablegen' oder 'zuruecknehmen'. Liefert eine Zusage mit { t, anwenden, sprache, marke }. */
  function laden(seite) {
    return Promise.all([json('sprachen/verzeichnis.json'), json('marke.json'), json('betrieb.json')]).then(function (teile) {
      var vz = teile[0], marke = teile[1], betrieb = teile[2];
      /* Das Betriebs-Modul weist sich selbst aus (modulTyp, moduleVersion); keine Liste im Kern entscheidet darüber. Ein
         anderes oder fremdes JSON an seiner Stelle setzt keinen Text und kein Ziel. */
      if (!betrieb || betrieb.modulTyp !== 'ablageBetrieb' || betrieb.moduleVersion !== 1) throw new Error('kein-betriebsmodul');
      var werte = {
        name: marke.name,
        ablageHost: new URL(marke.adressen.shlAblage).host,
        betreiberin: betrieb.betreiberin,
        kontakt: betrieb.kontakt,
      };
      return Promise.all(vz.sprachen.map(function (s) { return json('sprachen/' + s + '.json'); })).then(function (saetze) {
        var je = {};
        saetze.forEach(function (satz, i) { je[vz.sprachen[i]] = satz; });
        var api = { sprache: spracheWaehlen(vz), marke: marke, beiWechsel: null };

        /* Ein Text der Seite nach Schlüssel, mit Platzhaltern; ein Pfad mit Punkt greift in Unterobjekte (fehler.datei). */
        api.t = function (schluessel) {
          var satz = je[api.sprache];
          var wert = String(schluessel).split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, satz[seite]);
          if (wert == null) wert = satz.gemeinsam[schluessel];
          if (Array.isArray(wert)) return wert.map(function (w) { return einsetzen(w, werte); });
          return wert == null ? '' : einsetzen(wert, werte);
        };

        var wahl = document.getElementById('sprachwahl');
        if (wahl && vz.sprachen.length > 1) {
          vz.sprachen.forEach(function (s) {
            var k = document.createElement('button');
            k.type = 'button';
            k.lang = s;
            k.setAttribute('data-sprache', s);
            k.textContent = je[s].gemeinsam.eigenname;
            k.addEventListener('click', function () { api.sprache = s; api.anwenden(); if (api.beiWechsel) api.beiWechsel(); });
            wahl.appendChild(k);
          });
        }
        document.querySelectorAll('[data-adresse]').forEach(function (a) {
          var ziel = betrieb.adressen && betrieb.adressen[a.getAttribute('data-adresse')];
          if (ziel) a.href = ziel;
        });

        api.anwenden = function () {
          document.documentElement.lang = api.sprache;
          document.documentElement.dir = je[api.sprache].schreibrichtung;
          document.title = api.t('titel-' + seite);
          document.querySelectorAll('[data-t]').forEach(function (el) {
            var text = api.t(el.getAttribute('data-t'));
            if (typeof text === 'string' && text) el.textContent = text;
          });
          if (wahl) {
            wahl.setAttribute('aria-label', api.t('sprachwahl'));
            wahl.querySelectorAll('button').forEach(function (k) {
              var an = k.getAttribute('data-sprache') === api.sprache;
              k.setAttribute('aria-pressed', String(an));
              k.className = an ? 'vd-knopf--haupt' : 'vd-knopf--neben';
            });
          }
        };
        api.anwenden();
        return api;
      });
    });
  }

  window.shareTexte = { laden: laden };
})();
