
/* ── Prüfziffern beim Eintragen (Kette Auftrag 1, Zug 3, 20.08.2026) ───────────────────────
   Produktkonzept 3.2: „Prüfen, sagen, nicht sperren."

   BEWUSST NICHT IN `feldValidieren`: dessen Ergebnis SPERRT an drei Stellen (Wizard-Schritt
   `wizardSchrittSpeichern`, Listen-Eintrag `_listenEintragPruefen`, Pflicht-Prüfung). Eine
   falsche Prüfziffer darf niemanden aussperren — wer seine Nummer richtig kennt und das
   Programm irrt, trägt sie trotzdem ein. Darum ein eigener, reiner Pfad, der nur MELDET.

   WARUM BEIM EINTRAGEN UND NICHT ERST BEIM HERAUSGEBEN: Auftrag 3 der Kette gibt Werte nach
   draußen. Ein Zahlendreher, der hier nicht auffällt, fällt beim Empfänger auf — und dort ist
   er teuer (eine abgelehnte Aufnahme, eine falsch überwiesene Rente).

   VIER FELDARTEN, nicht mehr: das ist der vollständige Bestand an Feldern mit nachrechenbarer
   Prüfziffer im heutigen Katalog (die Abbruchgrenze von fünf ist nicht erreicht). Seit dem
   18./19.12.2026 nennt alle vier das Rechtsraum-Modul. Fünfter
   Kandidat, bewusst NICHT gebaut: `sozialversicherung.pflegekasse_nr` — das Institutionskennzeichen
   trägt eine Prüfziffer, aber das Feld nimmt heute auch Kassen-interne Mitgliedsnummern auf;
   eine Meldung wäre dort öfter falsch als richtig. */
/* Welches Feld eine Prüfziffer trägt, nennt das Rechtsraum-Modul der Zusammenstellung: `kennungsformen.*.melden` mit Feldern, Art und
   Form, `pruefziffer` mit dem Verfahren. Der Kern rechnet nur mit den allgemeinen Bausteinen (`pruefzifferStimmt`), für die IBAN
   `iso13616` (Länge je Ländercode und Prüfsumme, wie `_ibanPlausibel`; `iso7064-rein` allein prüft die Länge nicht). */
/* Die Melde-Tabelle des Rechtsraum-Moduls der Zusammenstellung (Feld → { art, muster, pruefziffer }), einmal gelesen: die Ab-Werk-Saat
   ändert sich zur Laufzeit nicht. Ohne Rechtsraum der Zusammenstellung: leer, dann meldet nichts. Kein Rückfall auf „DE“. */
let _pruefzifferMeldeSpeicher;
