/* L9 (Wort 9 vom 10.11.2026): der Passwortschritt vor dem Einhängen einer Empfängerdatei als JWE. Aus JWE und Passwort wird am
   Eingang ein gewöhnlicher Umschlag (empfaengerJweAnnehmen); eingehängt wird die Depot-Datei daraus, unter demselben Passwort. */
function _einhaengenJwePasswort(text) {
  ui.modal({
    titel: STRINGS.einhaengenTitel,
    koerperHTML:
      textElement('p', 'class="vd-hinweis"', STRINGS.dateiErkennungBlackbox) +
      '<label for="ein-jwe-pw">' + escapeHTML(STRINGS.modalOeffnenPwLabel) + '</label>' +
      '<input id="ein-jwe-pw" type="password" autocomplete="current-password">' +
      '<div id="ein-jwe-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.btnOeffnen,
    onPrimaer: async (schliessen) => {
      const fehlerEl = document.getElementById('ein-jwe-fehler');
      const pw = (document.getElementById('ein-jwe-pw') || {}).value || '';
      const zeigeFehler = (t) => { if (fehlerEl) { fehlerEl.textContent = t; fehlerEl.hidden = false; } else { try { ui.toast(t, 'fehler'); } catch (_) {} } };
      if (!pw) { zeigeFehler(STRINGS.oeffnenPwFehlt); return; }
      let umschlag;
      try { ({ umschlag } = await empfaengerJweAnnehmen(text, pw)); }
      catch (e) { zeigeFehler(STRINGS.subFalsch); return; }
      schliessen();
      bestaetigeEinhaengen(depotDateiAusUmschlag(umschlag));
    },
  });
}

