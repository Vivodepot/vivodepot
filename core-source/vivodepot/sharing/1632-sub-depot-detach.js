// Aushäng-Akt: getrennter, bestätigter Akt — schließt die Übergabe ab und nimmt
// das Sub-Depot aus der aktiven Verwaltung. NIE als Nebenwirkung des Exports.
/* ZWEISTUFIG SEIT DEM 27.07.2026 (Posten 41).
   Stufe 1 fragt die ABSICHT — beiseitelegen oder abgeben. Die Folge steht bei
   jeder Wahl dabei, nicht der Fachbegriff.
   Stufe 2 kommt NUR beim Abgeben und ist keine zweite Sicherheitsabfrage: sie
   prüft etwas anderes, nämlich ob die Datei bei der Empfängerin ANGEKOMMEN ist.
   REIHENFOLGE, sicherheitskritisch: Datei ausgeben → bestätigen lassen → DANN
   entfernen. Wer den Umschlag entfernt, während die Datei nicht angekommen ist,
   löscht ein Depot. */
// `empfaengerVorgabe`: what the first dialog held when the back button reopens it (test: tests/abgeben-empfaenger-bleibt.test.js).
function flowSubDepotAushaengen(depotUUID, empfaengerVorgabe) {
  const e = verwalteterEintrag(depotUUID);
  const bez = (e && e.bezeichnung) ? e.bezeichnung : '';
  const name = (e && e.inhaberin) ? e.inhaberin : (bez || '—');
  const mitName = (t) => String(t).replaceAll('{name}', escapeHTML(name));
  const mitNameText = (t) => String(t).replaceAll('{name}', name);   // für ui.modal-Titel: das Modal maskiert selbst

  // The second dialog no longer has the field: read the recipient before the first one closes, then pass it on.
  const feldLesen = () => { const feld = document.getElementById('aus-empf'); return feld ? String(feld.value || '') : ''; };
  const vollziehen = async (absicht, schliessen, eingabe) => {
    const empf = (eingabe || name || '').trim();
    try {
      subDepotAushaengen(depotUUID, { empfaenger: empf, absicht });
      schliessen();
      renderSidebar();
      renderContent();
    } catch (err) {
      ui.toast(anzeigeSatz(err), 'fehler');
      return;
    }
    // Der Satz sagt, was in der Datei steht: erst nach dem Schreiben. Kommt nichts an, meldet das der Speicherweg.
    if (await speichernOderFehlschlagMarkieren()) ui.toast(absicht === 'abgeben' ? STRINGS.aushaengenFertigAbgegeben : STRINGS.aushaengenFertigBeiseite, 'ok');
  };

  // Stufe 2 — nur beim Abgeben. Ohne Warnfarbe: abgeben ist der normale Fall,
  // wenn ein Kind volljährig wird, und soll sich nicht wie ein Fehler anfühlen.
  const abgebenBestaetigen = (eingabe) => ui.modal({
    titel: mitNameText(STRINGS.aushaengenAbsichtAbgebenLabel),
    koerperHTML: _vorsorgeAnweisungHTML(depotUUID) + _widerspruchHinweisHTML(depotUUID) + '<p>' + mitName(escapeHTML(STRINGS.aushaengenBestaetigenText)).split('\n').join('<br>') + '</p>',
    primaerLabel: STRINGS.aushaengenBestaetigenJa,
    onPrimaer: (schliessen) => vollziehen('abgeben', schliessen, eingabe),
    zweitAktion: {
      label: STRINGS.aushaengenBestaetigenZurueck,
      handler: (schliessen) => { schliessen(); flowSubDepotAushaengen(depotUUID, eingabe); },
    },
  });

  // Stufe 1 — die Absichtsfrage. Sie IST die Entscheidung.
  ui.modal({
    titel: mitNameText(STRINGS.aushaengenAbsichtTitel),
    koerperHTML:
      _vorsorgeAnweisungHTML(depotUUID) +
      (bez ? '<p><strong>' + escapeHTML(bez) + '</strong></p>' : '') +
      _widerspruchHinweisHTML(depotUUID) +
      '<p class="vd-hinweis">' + mitName(escapeHTML(STRINGS.aushaengenAbsichtBeiseiteFolge)) + '</p>' +
      '<p class="vd-hinweis">' + mitName(escapeHTML(STRINGS.aushaengenAbsichtAbgebenFolge)) + '</p>' +
      '<label for="aus-empf">' + STRINGS.aushaengenEmpfaengerLabel + '</label>' +
      '<input id="aus-empf" type="text" value="' + escapeAttr(empfaengerVorgabe === undefined ? name : empfaengerVorgabe) + '">',
    primaerLabel: STRINGS.aushaengenAbsichtBeiseiteLabel,
    onPrimaer: (schliessen) => vollziehen('beiseitelegen', schliessen, feldLesen()),
    zweitAktion: {
      label: STRINGS.aushaengenAbsichtAbgebenLabel,
      handler: (schliessen) => { const eingabe = feldLesen(); schliessen(); abgebenBestaetigen(eingabe); },
      // Frischer-Blick-Fund 27./28.08.2026: "Ich gebe es ab." ist irreversibel (Folgetext warnt
      // selbst) und sah bisher optisch identisch zu "Abbrechen" aus.
      warnung: true,
    },
  });
}

// Wieder in die Verwaltung aufnehmen (Rettungs-Pfad). Erst danach ist wieder
// ein Export möglich.
function flowSubDepotReaktivieren(depotUUID) {
  const e = verwalteterEintrag(depotUUID);
  const bez = (e && e.bezeichnung) ? e.bezeichnung : '';
  ui.modal({
    titel: STRINGS.reaktivierenTitel,
    koerperHTML:
      (bez ? '<p><strong>' + escapeHTML(bez) + '</strong></p>' : '') +
      '<p class="vd-hinweis">' + STRINGS.reaktivierenHinweis + '</p>',
    primaerLabel: STRINGS.btnReaktivierenBestaetigen,
    onPrimaer: (schliessen) => {
      try {
        subDepotReaktivieren(depotUUID);
        schliessen();
        stillGesichertMelden(STRINGS.reaktiviert, 'ok');
        renderSidebar();
        renderContent();
      } catch (err) {
        ui.toast(anzeigeSatz(err), 'fehler');
      }
    },
  });
}

// Einhängen: liest eine Blackbox-Datei (Datei-Picker), prüft sie (untrusted input)
// und zeigt erst dann den Bestätigungs-Dialog. Nie automatisch (Klärung 7).
function flowSubDepotEinhaengen() {
  if (imSubKontext()) { ui.toast(STRINGS.subAnlegenNurAnker, 'info'); return; }   // flaches Modell, s. renderVerwalteteDepots
  if (imVorfuehrung()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Übergang
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.vivodepot,.json,.jwe,application/jose';   // S8: die Depot-Datei seit v970, die Hülle bis v969; L9: die Empfängerdatei
  input.onchange = () => {
    const f = input.files && input.files[0];
    if (!f) return;
    if (eingangDateiZuGross(f, true)) { ui.toast(STRINGS.importDateiZuGross, 'fehler'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      // L9: eine Empfängerdatei als JWE braucht vor dem Einhängen das Passwort; danach derselbe Weg wie jede Depot-Datei.
      if (empfaengerJweKopf(reader.result)) { _einhaengenJwePasswort(reader.result); return; }
      let obj;
      try { obj = JSON.parse(magicStrippen(reader.result).json); }
      catch (e) { ui.toast(einhaengenAbweisungText(Object.assign(new Error('datei-defekt'), { code: 'datei-defekt' })), 'fehler'); return; }
      // Vorprüfung für die Anzeige; die harte Aufnahme-Prüfung macht subDepotEinhaengen erneut.
      try { pruefeBlackboxUmschlag(umschlagAusDatei(obj)); }
      catch (err) { ui.toast(einhaengenAbweisungText(err), 'fehler'); return; }
      bestaetigeEinhaengen(obj);
    };
    reader.readAsText(f);
  };
  _dateiwaehlerOeffnen(input);
}

