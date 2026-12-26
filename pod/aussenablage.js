'use strict';
/* Außenablage — der einzige Schreibweg nach außen (U2-ADR-520).

   Was bei einem Dritten liegt, ist im Client verschlüsselt, auch Verzeichnisse und Metadaten. Diese Datei entscheidet das vor
   jedem Schreiben: jeder Körper, der mit PUT oder POST das Gerät verlässt, geht durch schreiben(). Angenommen wird
   - Chiffrat in einer der Formen, die chiffrat-pruefen.js kennt (Depot-Datei, SHL-JWE, Antwort-JWE, Verzeichnis-JWE), oder
   - einer der Klartexte aus KLARTEXT, jeder mit festem Schema und einem Grund. Mehr Klartext gibt es nicht.
   Alles andere wird abgewiesen, bevor eine Anfrage abgeht. Die Probe tests/aussenablage-einziger-weg.test.js hält, dass kein
   anderer Code in pod/ und share/ mit Körper schreibt.

   Wie eine Zugriffsregel und ein Grant aussehen, sagt der Standard: die Formen stehen in solid-speicher.js und lws-form.js.

   KLARTEXT, je mit Grund:
   - `container` PUT ohne Körper: der Speicher braucht den Ordner. Nur der Pfad.
   - `acl`       WAC-Regel: der Pod setzt den Zugriff nur über sie durch, darum steht die WebID der Stelle darin. Nur die drei
                 Regelformen der Brücke (eigen, link, stelle), sonst nichts. Die Person wählt je Ablage: für eine Stelle
                 (der Pod prüft, der Betreiber sieht die Stelle) oder als Freigabe-Link (der Betreiber sieht keine Stelle,
                 öffnen kann jeder mit dem Link). Entschieden 03.11.2026.
   - `grant`     LWS AccessGrant an den Dienst des Pods oder an die Inbox der Stelle, nur mit POST und nie in den Ordner
                 vivodepot/ der Brücke: der Dienst wertet ihn aus, die Stelle ist die Empfängerin. Als Datei im Pod liegt er nie. Nur die Felder aus pod/lws.js grantBauen; `purpose` nur als https-Kennung (Fragment als Bezeichner erlaubt), die die Person
                 selbst eingetragen hat.
   - `ablaufliste` { fassung: 1, ablagen: [{ adresse, bis }] }: damit die Brücke Abgelaufenes ohne geöffnetes Depot löscht.
                 Nur Ablagen mit Ablauf; ohne Stelle, Art, Zweck und Grant (U2-ADR-520 Nr. 3). */

(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik(require('./chiffrat-pruefen.js'), require('./solid-speicher.js'), require('./lws-form.js'));
  else wurzel.vdAussenablage = fabrik(wurzel.vdPodChiffrat, wurzel.vdPodSpeicher, wurzel.vdPodLwsForm);
})(typeof self !== 'undefined' ? self : this, function (C, S, F) {
  var METHODEN = ['PUT', 'POST'];
  var nurFelder = F.nurFelder, https = F.https;
  var ABLAUF_FELDER = ['adresse', 'bis'];
  var GRENZE_KLARTEXT = 256 * 1024;

  function json(text) { try { return JSON.parse(text); } catch (_) { return undefined; } }

  function aclGilt(text) { return typeof text === 'string' && text.length <= GRENZE_KLARTEXT && S.regelnGelten(text); }
  function grantGilt(text) { return typeof text === 'string' && text.length <= GRENZE_KLARTEXT && F.grantGilt(json(text)); }

  function ablauflisteGilt(text) {
    if (typeof text !== 'string' || text.length > GRENZE_KLARTEXT) return false;
    var l = json(text);
    if (!nurFelder(l, ['fassung', 'ablagen']) || l.fassung !== 1 || !Array.isArray(l.ablagen)) return false;
    return l.ablagen.every(function (e) {
      return nurFelder(e, ABLAUF_FELDER) && https(e.adresse) && typeof e.bis === 'number' && isFinite(e.bis);
    });
  }

  /* Rückgabe: null, wenn der Körper in dieser Form hinaus darf; sonst der Grund. Prüft nur, schickt nichts. */
  function pruefen(form, koerper) {
    switch (form) {
      case 'chiffrat': {
        if (typeof koerper !== 'string') return 'chiffrat-kein-text';
        var b = C.pruefen(koerper);
        return b.fehler ? 'chiffrat-' + b.fehler : null;
      }
      case 'container': return koerper === undefined || koerper === null ? null : 'container-mit-koerper';
      case 'acl': return aclGilt(koerper) ? null : 'acl-form';
      case 'grant': return grantGilt(koerper) ? null : 'grant-form';
      case 'ablaufliste': return ablauflisteGilt(koerper) ? null : 'ablaufliste-form';
      default: return 'form-unbekannt';
    }
  }

  /* Der Schreibweg. `senden(adresse, optionen)` ist podFetch der Brücke oder fetch mit credentials 'omit'. Abgewiesen wird mit
     einem Fehler 'aussenablage:<grund>', bevor `senden` aufgerufen wird. */
  function schreiben(senden, methode, adresse, form, koerper, kopf) {
    if (METHODEN.indexOf(methode) < 0) return Promise.reject(new Error('aussenablage:methode'));
    if (!https(adresse) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(String(adresse))) return Promise.reject(new Error('aussenablage:adresse'));
    // Ein Grant geht an den Dienst des Pods oder an die Inbox der Stelle, nie als Datei in den Ordner der Brücke (U2-ADR-520 Nr. 3).
    if (form === 'grant' && methode !== 'POST') return Promise.reject(new Error('aussenablage:grant-nur-post'));
    if (form === 'grant' && /\/vivodepot\//.test(String(adresse))) return Promise.reject(new Error('aussenablage:grant-im-pod'));
    var grund = pruefen(form, koerper);
    if (grund) return Promise.reject(new Error('aussenablage:' + grund));
    var o = { method: methode, headers: kopf || {} };
    if (koerper !== undefined && koerper !== null) o.body = koerper;
    return Promise.resolve(senden(adresse, o));
  }

  return { schreiben: schreiben, pruefen: pruefen, METHODEN: METHODEN };
});
