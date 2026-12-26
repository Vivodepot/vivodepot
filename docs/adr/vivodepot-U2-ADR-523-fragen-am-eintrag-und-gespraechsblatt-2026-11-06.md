# U2-ADR-523 — Fragen am Eintrag und das Blatt für ein Gespräch

**Status:** Angenommen (06.11.2026)
**Status heute:** gilt, mit Nachträgen 30.11.2026 (Nr. 11 bis 16) und 23.12.2026 (Nr. 17 bis 19) — Belege im `konformitaet`-Block unten.
**Datum:** 2026-11-06
**Kategorie:** DATENMODELL, BEDIENUNG
**Linie:** U2
**Bezug:** U2-ADR-008 (zentrale Register) · U2-ADR-010 (Feldarchitektur) · U2-ADR-142 (andockbare Arten einer Stelle) ·
U2-ADR-156 (Ausschnitt je Empfänger) · U2-ADR-463 (feste Kennung je Listen-Eintrag)

---

## Anlass

Vivodepot ist das persönliche Depot für alles Wichtige. Wer weiß, was er hat, kann ein Gespräch vorbereiten: bei der Bank zu
einem Konto, in der Apotheke zu einem Mittel, bei einer Behörde zu einem Bescheid. Souveränität heißt hier, das Gespräch auf
Augenhöhe zu führen, mit den eigenen Fragen auf dem Tisch und der Antwort danach im eigenen Depot, mit Quelle und Datum.

Bis jetzt hatte der Kern dafür keinen Ort. Eine Anmerkung gab es nur am Kontakt, ohne Bezug zum Eintrag, ohne Datum und ohne
Quelle. Ein Blatt für ein Gespräch gab es nicht.

Weg zum Nachsehen: `grep -n "FRAGEN AM EINTRAG" vivodepot.html`.

## Entscheidung

1. **Ein Register `data.fragen[]`.** Fragen stehen in einem eigenen Register wie Menschen und Stellen (U2-ADR-008), nicht als
   Liste im Eintrag. Je Frage: `id`, `ziel` `{ bereich, feld, eintragId? }`, `frage`, `an`, `gestellt`, und nach der Antwort
   `antwort`, `antwortVon`, `antwortAm`. Der Kern kennt keine Liste in einer Liste; ein Register braucht keine.
2. **Adressat und Quelle sind Verweise.** `an` und `antwortVon` zeigen auf einen Menschen (`data.menschen`) oder eine Stelle
   (`data.institutionen`), als `{ ref }`. Freitext nimmt der Kern dort nicht an.
3. **Ziele.** Ziel darf nur ein Feld aus `FRAGEN_ZIELFELDER` sein. Bei einer Liste nennt `eintragId` den Eintrag (U2-ADR-463);
   sonst gilt die Frage dem ganzen Feld. Gleichrangig zuerst: Konten (`finance.accounts`, mit Eintrag) und laufende Medikation
   (`health.medicationOngoing`, auf Feldebene). Jedes weitere Ziel ist eine Zeile in dieser Liste und bekommt einen Fall in
   der Probe. Die Fähigkeit hängt an keinem Bereich.
4. **Offen und beantwortet.** Eine Frage ohne Antwort ist offen. Eine Antwort ohne Quelle oder ohne Datum weist der Kern ab.
5. **Kein stilles Verschwinden.** Wird ein Eintrag entfernt, fragt die Oberfläche vorher, ob seine Fragen mitgehen
   (`fragenZuEintrag`). Was trotzdem ohne Eintrag dasteht, etwa nach dem Zusammenführen zweier Fassungen, zeigt die Fragenliste
   als verwaist (`fragenVerwaist`), bis die Person es entfernt.
6. **Ausschnitt.** Eine Datei für einen Empfänger (U2-ADR-156) trägt nur Fragen, deren Feld und Eintrag im Ausschnitt stehen.
7. **Das Blatt je Adressat.** „Für das Gespräch mit …“ trägt die offenen Fragen an genau diesen Menschen oder diese Stelle, je
   Frage, worum sie geht, und Platz für die Antwort. Eine Frage an einen anderen Adressaten steht nicht darauf. Der Kern
   verschickt nichts; die Person nimmt das Blatt mit und trägt die Antwort selbst ein.
8. **Die Apotheke ist eine Stelle.** `apotheke` wird eine eingebaute Art einer Stelle, neben Bank, Behörde und den übrigen.
9. **Schemastufe 95.** Ein älterer Kern kennt `data.fragen` nicht und verlöre die Fragen beim Speichern. Darum hebt
   das Register die Stufe auf 95; ein älterer Kern öffnet ein solches Depot nur lesend (Versionstor wie Stufe 93). Die Stufe legt
   das leere Register an und ändert keinen Wert.
10. **Die Oberfläche.** Am Zielfeld steht ein Knopf „Fragen“, mit der Zahl der offenen. Er öffnet die Fragen des Felds mit
   Etiketten (offen, beantwortet, Eintrag entfernt), „Antwort eintragen“ zum Aufklappen und je Adressat den Weg zum Blatt.
   Der Druck des Blatts ist eine Weitergabe an eine Stelle; danach fragt der Kern wie auf jedem Weitergabe-Weg nach.

## Folgen

- Der Ausdruck eines Medikationsplans mit Code kommt mit dem Format-Modul für den Plan; er ist ein Ausgabeformat für das Blatt,
  kein Teil dieser Entscheidung. Medikation als Liste mit Einträgen kommt mit demselben Bau; dann kann eine Frage auch einem
  einzelnen Mittel gelten.
- Fragen gehen nicht in Austauschformate anderer Systeme; sie gehören der Person. *(Für das Blatt abgelöst durch den Nachtrag
  vom 30.11.2026: Das Blatt geht, wenn die Person es herausgibt, im Standard, als PDF und als QR hinaus.)*

## Nachtrag 30.11.2026 — das Blatt im Standard: FHIR R4 Questionnaire und QuestionnaireResponse

**Anlass.** Seit 27.11.2026 hat das Blatt neben „Drucken“ den Knopf „Herausgeben“. Am 30.11.2026 kam als Einbettung im PDF die
QuestionnaireResponse dazu (Befund B2). Gebaut war beides, geschrieben stand die Entscheidung nicht: U2-ADR-449 nennt U2-ADR-450
(Inhalt einer Anfrage als FHIR Questionnaire) nur als reserviert. Diese Nummer gehört zum Weg der Anfrage und ihrer Antwort, nicht
zu diesem Blatt; darum steht die Entscheidung hier, an der ADR des Blatts.

**Maßstab.** Die Regel vom 10.11.2026 und 14.11.2026: Jede Ausgabe geht maschinenlesbar im Standard des Themas, als PDF und
als QR hinaus. Der Satz unter „Folgen“, Fragen gingen nicht in Austauschformate, galt dem Austausch ohne die Person. Das Blatt gibt
die Person selbst heraus; für das Blatt ist er abgelöst.

11. **Standard.** Das Blatt ist ein HL7 FHIR R4 Questionnaire, Fassung 4.0.1 (hl7.org/fhir/R4/questionnaire.html). Die offenen
    Fragen stehen als Text-Items, die Angaben schreibgeschützt mit Anfangswert. Was „worum es geht“ und „zurückgehalten“ sagt,
    steht als Anzeige-Item (`display`).
12. **Die Antwort zum Blatt.** Trägt das Blatt Angaben, entsteht dazu eine HL7 FHIR R4 QuestionnaireResponse, Fassung 4.0.1
    (hl7.org/fhir/R4/questionnaireresponse.html). Die Angaben sind beantwortete Items, die Fragen bleiben ohne Antwort; der Status
    ist `in-progress`, weil die Fragen offen sind. Jeder Eintrag trägt dieselbe `linkId` und denselben Text wie sein Eintrag im
    Questionnaire, auch die Anzeige-Items.
13. **Verweis.** Je Blatt vergibt das Modell eine Kennung `urn:uuid:` mit einer UUID der Fassung 4 (RFC 9562). Der Questionnaire
    trägt sie als `url`, die QuestionnaireResponse als `questionnaire` (canonical). Datei, PDF und Link nennen so dasselbe Blatt.
14. **Drei Wege.** „Herausgeben“ führt in dieselbe Wahl wie jede Herausgabe:
    - Datei: der Questionnaire;
    - PDF (PDF/A wie jede PDF-Ausgabe): Mit Angaben ist der erste Anhang die QuestionnaireResponse, ohne Angaben der Questionnaire;
    - QR: „Link senden“, der Link mit QR-Code als Zweitweg der Datei.
15. **Geschützte Angaben.** Es gilt dieselbe Regel wie für das gedruckte Blatt: Ohne Freigabe für dieses Blatt steht eine
    geschützte Angabe (etwa die IBAN) weder in der Datei noch im PDF noch in der Antwort.
16. **Zurück ins Depot.** Liest der Kern ein eigenes Blatt wieder ein (Questionnaire, oder QuestionnaireResponse ohne Antwort auf
    eine Frage), legt er es als eigenes Dokument ab. Eine QuestionnaireResponse mit beantworteter Frage geht den Weg der Antworten.
    Ein fremder Fragebogen wird nicht als eigenes Blatt erkannt.

## Erwogen und verworfen

- **`fragen[]` als Liste im Eintrag:** Der Kern hätte Listen in Listen lernen müssen (Darstellung, Speicher, Zusammenführen,
  Export), und Felder ohne Einträge hätten keine Fragen tragen können.
- **Ein Schalter je Listenfeld:** Eine Liste der Ziele an einer Stelle ist leichter zu prüfen als ein Merkmal in jedem Modul.
- **Adressat als Freitext:** Dann fände das Blatt nicht zuverlässig alle Fragen an dieselbe Stelle.

```yaml
konformitaet:
  - aussage: >-
      Fragen stehen im Register data.fragen[]; Ziel ist nur ein Feld aus FRAGEN_ZIELFELDER, Konten und Medikation gleichrangig;
      ein unbekannter Eintrag, ein Adressat ohne Verweis und ein leerer Text werden abgewiesen.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nr. 1 bis 3 (06.11.2026)
    pruefung:
      - tests/eintrag-fragen.test.js "[Fragen] Konten und Medikation sind gleichrangig erlaubte Ziele, sonst nichts Unbenanntes"
      - tests/eintrag-fragen.test.js "[Fragen] Ziel außerhalb der erlaubten Felder, unbekannter Eintrag, Adressat ohne Verweis: abgewiesen"
      - tests/eintrag-fragen.test.js "[Fragen·Rot-Beweis außerhalb der Gesundheit] Frage an einem Konto an die Bank, offen bis zur Antwort"
  - aussage: >-
      Eine Antwort ohne Quelle oder Datum wird abgewiesen und schließt die Frage nicht.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nr. 4 (06.11.2026)
    pruefung:
      - tests/eintrag-fragen.test.js "[Fragen] Antwort ohne Quelle oder ohne Datum wird abgewiesen"
  - aussage: >-
      Ein entfernter Eintrag lässt seine Fragen nicht still verschwinden; der Empfänger-Ausschnitt trägt nur Fragen zu Feldern
      im Ausschnitt; das Blatt trägt nur offene Fragen an genau diesen Adressaten.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nr. 5 bis 7 (06.11.2026)
    pruefung:
      - tests/eintrag-fragen.test.js "[Fragen·a] ein entfernter Eintrag lässt seine Frage nicht still verschwinden"
      - tests/eintrag-fragen.test.js "[Fragen·b] eine Frage zu einem Feld außerhalb des Ausschnitts geht nicht mit"
      - tests/eintrag-fragen.test.js "[Fragen·c] das Blatt für Adressat A trägt keine Frage an Adressat B"
  - aussage: >-
      Die Apotheke ist eine eingebaute Art einer Stelle.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nr. 8 (06.11.2026)
    pruefung:
      - tests/eintrag-fragen.test.js "[Fragen] die Apotheke ist eine eingebaute Art einer Stelle"
  - aussage: >-
      Das Register hebt die Schemastufe auf 95; die Stufe legt nur das leere Register an.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nr. 9 (06.11.2026)
    pruefung:
      - tests/eintrag-fragen.test.js "[Fragen·Schema] Stufe 95 legt das leere Register an und ändert keinen Wert"
  - aussage: >-
      Am Zielfeld steht der Knopf mit der Zahl der offenen Fragen, an keinem anderen Feld; der Druck des Blatts ist als
      Weitergabe eingeordnet.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nr. 10 (06.11.2026)
    pruefung:
      - tests/eintrag-fragen.test.js "[Fragen·Oberfläche] der Knopf steht an Konten und Medikation, mit der Zahl der offenen, sonst nirgends"
      - tests/eintrag-fragen.test.js "[Fragen·Oberfläche] der Druck des Blatts ist eine Weitergabe mit Nachfrage"
  - aussage: >-
      Das Blatt geht als HL7 FHIR R4 Questionnaire (4.0.1, hl7.org/fhir/R4/questionnaire.html) hinaus, die Angaben schreibgeschützt mit Anfangswert, ohne geschützte
      Angabe ohne Freigabe; „Herausgeben“ führt Datei, PDF und Link mit QR.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nachtrag 30.11.2026 Nr. 11, 14, 15
    pruefung:
      - tests/gespraechsblatt-drei-wege.test.js "[Gesprächsblatt · drei Wege] die Wahl führt Datei, „Als PDF“ und „Link senden“"
      - tests/gespraechsblatt-drei-wege.test.js "[Gesprächsblatt · Datei] ein FHIR R4 Questionnaire mit den offenen Fragen und den Angaben, ohne leere Gruppe, ohne IBAN"
      - tests/gespraechsblatt-drei-wege.test.js "[Gesprächsblatt · R4] die Angaben stehen schreibgeschützt mit Anfangswert; Rot-Beweis gegen drei Verstöße"
      - tests/gespraechsblatt-drei-wege.test.js "[Gesprächsblatt · Freigabe] mit Freigabe für dieses Blatt steht die IBAN auch im Questionnaire (dieselbe Regel wie das Blatt)"
  - aussage: >-
      Mit Angaben trägt das PDF als ersten Anhang die HL7 FHIR R4 QuestionnaireResponse (4.0.1,
      hl7.org/fhir/R4/questionnaireresponse.html, status in-progress) mit denselben linkId und
      Texten wie der Questionnaire, auch die Anzeige-Items; ohne Angaben den Questionnaire.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nachtrag 30.11.2026 Nr. 12, 14
    pruefung:
      - tests/gespraechsblatt-drei-wege.test.js "[Gesprächsblatt · PDF] das PDF trägt als ersten Anhang die Antwort zum Questionnaire der Datei, ohne IBAN"
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen·Texte] jeder Eintrag der Antwort, auch jede Anzeige, trägt den Text seines Eintrags im Questionnaire"
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen·Texte·Rot-Beweis] ein abweichender Anzeigetext fällt auf"
  - aussage: >-
      Die Antwort nennt ihren Questionnaire: questionnaire = url (canonical) = urn:uuid mit einer UUID der Fassung 4 nach RFC 9562,
      auch ohne randomUUID.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nachtrag 30.11.2026 Nr. 13
    pruefung:
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen·Verweis] die Antwort nennt den Questionnaire des Blatts: questionnaire = url"
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen·Verweis·Rot-Beweis] ohne Kennung im Modell kein Verweis; das Modell vergibt eine gültige"
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen·UUID] ohne randomUUID bildet der Kern die UUID aus getRandomValues, Fassung 4; Rot-Beweis gegen eine Zeitzahl"
  - aussage: >-
      Ein eigenes Blatt kommt als eigenes Dokument zurück ins Depot; eine beantwortete Frage geht den Weg der Antworten, ein fremder
      Fragebogen wird nicht als eigenes Blatt erkannt.
    zustand: erfuellt
    herkunft: U2-ADR-523 Nachtrag 30.11.2026 Nr. 16
    pruefung:
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen] mit Angaben: eingebettet wird die QuestionnaireResponse, erkannt als eigenes Gesprächsblatt"
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen] nur Fragen: eingebettet bleibt der Questionnaire, der Einleseweg liest ihn"
      - tests/gespraechsblatt-eigen-einlesen.test.js "[Gesprächsblatt·eigen·Rot-Beweis] eine beantwortete Frage geht den Weg der Antworten, ein fremder Fragebogen keinen eigenen"
```

## Nachtrag 23.12.2026 — Ziele, Vorgaben, Texte und Form des Blatts kommen aus Modulen

**Anlass.** Entscheidung vom 19.12.2026: Der Kern trägt keine Inhalte. Für die Person ändert sich nichts.

17. **Die Schranke bleibt, die Liste zieht um (zu Nr. 3).** Ziel darf weiter nur ein benanntes Feld sein. Die Liste steht im Inhalts-Modul
    `question-sheet` (`targets`), nicht mehr als `FRAGEN_ZIELFELDER` im Kern; dort heißt sie `QUESTION_TARGETS`. Dasselbe Modul nennt die Vorgabe je Art
    einer Stelle (heute die laufende Medikation bei einer Apotheke), die Texte, den Weg der Weitergabe und das Wort im Dateinamen.
18. **Der Kern nennt keinen Standard (zu Nr. 11, 12 und 16).** Questionnaire und QuestionnaireResponse stehen als Vorlagen in der Zeile
    `question-sheet` der Format-Angaben, ebenso die Merkmale, an denen ein eigenes Blatt beim Einlesen erkannt wird. Der Kern legt Titel, Angaben und Fragen
    neutral bereit und füllt die Vorlage mit dem einen Motor. Die Dateien sind byte-gleich mit den bisherigen.
19. **Fehlt eine Angabe,** wird nicht gebaut. Fehlt das Modul zur Laufzeit, nimmt kein Feld eine Frage an; Fragen, die schon im Depot stehen, bleiben.

```yaml
konformitaet:
  - aussage: >-
      Zielfelder, Vorgaben und Texte der Fragen am Eintrag stehen im Modul question-sheet; fehlt eine Angabe, bricht der Bau ab.
    zustand: erfuellt
    herkunft: U2-ADR-523, Nachtrag 23.12.2026 Nr. 17, 19
    pruefung:
      - tests/question-sheet.test.js "[question-sheet] the core names no target, no default and no text of the sheet"
      - tests/question-sheet.test.js "[question-sheet·Build] every gap stops the build; the shipped modules pass"
      - tests/question-sheet.test.js "[question-sheet·Runtime] without the module no field takes a question; questions already in the depot stay"
  - aussage: >-
      Eine nicht freigegebene Angabe steht weder in der Datei noch in der Antwort zum Blatt; genannt wird nur ihre Zahl.
    zustand: erfuellt
    herkunft: U2-ADR-523, Nachtrag 30.11.2026 Nr. 15 und Nachtrag 23.12.2026 Nr. 18
    pruefung:
      - tests/question-sheet.test.js "[question-sheet·Withheld] what the person has not released is counted, never named: neither in the file nor in the filled sheet"
```
