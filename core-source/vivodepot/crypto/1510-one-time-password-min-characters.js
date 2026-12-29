/* Kette, Auftrag 8, Zug 1 — DIE ANTWORT GEHT VERSCHLÜSSELT HINAUS. Welches Verfahren gilt,
   sagt die ANFRAGE, nicht dieser Aufrufer: beim Schlüsselpaar reist der öffentliche Teil mit
   und es ist nichts zu fragen; beim Einmalpasswort hat die Institution es der Bürgerin auf
   einem anderen Weg gegeben, und sie tippt es hier ein.
   Vermerkt wird erst NACH der Ausgabe — eine Antwort, die nie hinausging, ist keine. */
/* Mindestlänge des Einmalpassworts (Befund ANTWORT-EINMALPASSWORT-OHNE-MINDESTLAENGE, 17.10.2026). Die Antwort ist mit
   PBES2 verschlüsselt; das bremst das Durchprobieren nur linear. Ein vierstelliger PIN ist offline in kurzer Zeit gefunden,
   wenn jemand die Antwortdatei abfängt. Das Studio erzeugt 16 Zeichen aus 32 (80 Bit); das Format verlangt mindestens 16.
   Gezählt wird ohne Bindestrich und Leerraum: die Vierergruppen des Studios sind Lesehilfe, kein Geheimnis.
   KEINE SPERRE, sondern ein Hinweis mit Wahl: das Passwort hat die Stelle festgelegt, die Person kann es nicht ändern.
   Eine Sperre ließe sie mit einer gültigen älteren Anfrage ohne Weg zurück. Dieselbe Zahl nennen
   docs/REQUESTS-AND-RESPONSES.md und docs/integrieren.md (Probe: tests/antwort-einmalpasswort-mindestlaenge.test.js). */
const EINMALPASSWORT_MIN_ZEICHEN = 16;
function _einmalpasswortKurz(pw) {
  return [...String(pw == null ? '' : pw).replace(/[-\s]/g, '')].length < EINMALPASSWORT_MIN_ZEICHEN;
}
/* Der Hinweis bei kurzem Passwort: ruhig, ohne Alarm. Er sagt, was das kurze Passwort bedeutet und wen man fragen kann.
   „Trotzdem verschlüsseln“ geht den gewohnten Weg; „Abbrechen“ führt zurück zur Eingabe — kein Ausgang endet ohne Fenster. */
function _einmalpasswortKurzHinweis(eintrag, ds, pw) {
  ui.modal({
    titel: STRINGS.antwortPasswortKurzTitel,
    koerperHTML: '<p id="antwort-pw-kurz">' + escapeHTML(STRINGS.antwortPasswortKurzText) + '</p>',
    primaerLabel: STRINGS.antwortPasswortKurzTrotzdem,
    onPrimaer: (schliessen) => {
      schliessen();
      _anfrageAntwortSchreiben(eintrag, ds, { passwort: pw });
    },
    ohneAbbrechen: true, beimSchliessen: 'zweit',
    zweitAktion: {
      label: STRINGS.btnAbbrechen,
      handler: (schliessen) => { schliessen(); _anfrageAntwortAusgeben(eintrag, ds); },
    },
  });
}
