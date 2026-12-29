/* Beim nächsten Öffnen: ein Depot, das aus einer Anfrage entstand und noch keinen Wiederherstellungs-Code trägt, bekommt das
   Angebot EINMAL wieder — ruhig, ohne Drängen; „Nicht jetzt“ beendet es für immer, in den Einstellungen bleibt der Abschnitt.
   Gemerkt am Anfrage-Eintrag (`einstiegDepot`, `absichernNachgeholt`, beide optional): kein neuer Depot-Schlüssel, keine
   Migrationsstufe. Eine Datei ohne die Marken öffnet wie bisher und bekommt kein Angebot. */
function _anfrageAbsichernNachholen() {
  try {
    if (!data || !Array.isArray(data.anfragen) || imVorschau() || imSubKontext()) return false;
    if (typeof whcHuelleVorhanden === 'function' && whcHuelleVorhanden()) return false;
    const e = data.anfragen.find((x) => x && x.einstiegDepot === true && x.absichernNachgeholt !== true);
    if (!e) return false;
    e.absichernNachgeholt = true;
    markiereUngespeichert(1);
    _whcWennDialogFrei(() => ui.modal({
      titel: STRINGS.whcAbschnitt,
      koerperHTML: '<p class="modal-text" id="anfrage-absichern-nachholen">' + escapeHTML(STRINGS.anfrageAbsichernNachholenText) + '</p>',
      primaerLabel: STRINGS.whcEinrichtenKnopf,
      onPrimaer: (schliessen) => { schliessen(); whcCodeZeigen(undefined, () => { try { offerHandSheet('access-secured'); } catch (_) {} }); },
      zweitAktion: { label: STRINGS.anfrageAbsichernNichtJetzt, handler: (schliessen) => schliessen() },
      ohneAbbrechen: true, beimSchliessen: 'schliessen',
    }));
    return true;
  } catch (_) { return false; }   // ein Angebot darf das Öffnen nie stören
}
