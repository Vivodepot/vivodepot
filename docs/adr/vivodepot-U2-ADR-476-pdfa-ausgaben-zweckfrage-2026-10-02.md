# U2-ADR-476 · Jede PDF-Ausgabe ist PDF/A; der Zweck entscheidet über die eingebettete Datenfassung

**Status:** Akzeptiert, gebaut.
**Datum:** 02.10.2026
**Kategorie:** STANDARDS, AUSGABE
**Status heute:** gilt
**Betrifft:** `vivodepot.html` (`_pdfArchivfassungInstallieren`, `pdfArchivXmp`, `_pdfDatumAlsXmp`, `_pdfSyntax`, Region `PDF-ICC-B64`, `_pdfZweckErfragen`, `_pdfMitDatenfassung`, `_pdfHochladenGroessePruefen`, `_pdfSchriftPruefungInstallieren`, `_pdfSchriftlueckeWarnen`, die Wege `flowVollDepotPdf`, `flowBereichPdf`, `flowSituationPdf`, `anlassPdfAusgeben`, `flowDokumentDateiSichern`), `tools/textsatz-de-modul.json`, `tools/textsatz-en-modul.json`, `tools/kern-pdfs-erzeugen.mjs`, `tests/konformitaet/adapter/verapdf.mjs`, `tools/standards-register/pdf.json`, `NOTICE.md`, `THIRD_PARTY_LICENSES`.
**Bezug:** Befund PDF-A-3B (Befund-Ratsche), Entscheidungen vom 01.10.2026 (PDF/A für alle Ausgaben) und vom 18.10.2026 (Frage nach dem Einbetten statt nach dem Zweck), Zusage an den ISiK-Export (U2-ADR-468), Regel „alle Standards sprechen“.

## Frage

Sind die PDFs, die Vivodepot ausgibt, Archiv-PDFs nach ISO 19005, und wie verträgt sich die eingebettete Datenfassung mit Stellen, die beim Hochladen kein eingebundenes Objekt annehmen?

## Entscheidung

1. **Jede PDF-Ausgabe ist PDF/A, Stufe b.** `_pdfArchivfassungInstallieren` schreibt beim Ausgeben einen Output Intent mit dem ICC-Profil sRGB2014 (unverändert, Lizenz des ICC, `NOTICE.md`) und ein XMP-Paket, das die Info-Werte spiegelt. Mit eingebetteter Datei ist die Datei PDF/A-3b, ohne PDF/A-2b; der Teil folgt aus dem Inhalt, nicht aus einem Schalter. Ein Klassenwächter verlangt die Installation an jeder `new window.jspdf.jsPDF(`-Stelle.
2. **Vor dem Zeichnen fragt die Ausgabe, ob die Inhalte zusätzlich maschinenlesbar gespeichert werden sollen.** Entschieden am 18.10.2026: gefragt wird nicht nach dem Zweck, sondern ob eingebettet werden soll, in einfachen Worten und ohne Fachbegriffe. Der Wortlaut (19.10.2026): Titel „Inhalte zusätzlich maschinenlesbar speichern?“, Text „Die Datei enthält Ihre Inhalte noch einmal in maschinenlesbarer Form. Dadurch wird die Datei größer.“, Knöpfe „Abbrechen“, „Nein“, „Ja“. „Ja“ (Hauptknopf) bettet die Datenfassung und gegebenenfalls die Bedingung ein (PDF/A-3b), „Nein“ bettet nichts ein (PDF/A-2b). Dass manche Stellen beim Hochladen keine Zusätze annehmen, steht nicht im Dialog, sondern in der Dokumentation. Über 10 MB steht in der Fassung ohne Einbetten ein sichtbarer Hinweis; 10 MB ist der Zielwert der Datei, keine Zusicherung gegenüber einer Stelle. Abbrechen gibt nichts aus. Ein Direktaufruf mit Optionen fragt nicht und bettet ein, wenn er keinen Zweck nennt. Der Wortlaut DE/EN wird vor der Landung unabhängig geprüft.
3. **Jedes Kern-PDF trägt das Merkmal `vivodepot-kern/<Fassung>`** als Info `/Creator` und `xmp:CreatorTool`, sofern kein Creator gesetzt ist. Die Fassung kommt aus `SCHALEN_STAND`. Der ISiK-Export erkennt daran eine von Vivodepot erzeugte PDF und gibt sie nie als unterschriebene Urschrift aus. Ein eigenes XMP-Feld bräuchte unter PDF/A ein Erweiterungsschema und entfällt. Ein PDF der Lese-App trägt dasselbe Merkmal (seit 25.12.2026, Region LESE-FASSUNG); die vorher von ihr erzeugten PDF tragen keines.
4. **Das XMP liest die Info-Werte über `__private__.getDocumentProperty`.** jsPDF 2.x legt den Zugriff nur dort ab; der Aufruf am Dokument warf, und das XMP stand bis hierher ohne Titel, Autor und Creator.
5. **veraPDF prüft das Produkt.** `tools/kern-pdfs-erzeugen.mjs` erzeugt Vollmappe und Fassung zum Hochladen über `flowVollDepotPdf` mit dem jeweiligen Zweck, das Anlass-PDF über `flowSituationPdf`, die Notfallkarte über `zeichneNotfallkarte`. veraPDF 1.30.1 prüft je Datei gegen 3b oder 2b; die bekannten Klauseln sind leer.
6. **Ohne eingebettete Schrift kein PDF.** PDF/A verlangt für jede benutzte Schrift ein eingebettetes Programm (ISO 19005-2, 6.2.11.4.1). jsPDF fällt bei einer nicht registrierten Schrift still auf eine der 14 Standardschriften zurück. Darum zählt `_pdfSchriftPruefungInstallieren` jeden Text in einer Schrift mit `isStandardFont` als Fund; jeder der sieben Erzeuger gibt dann nichts aus und zeigt den Hinweis `STRINGS.pdfOhneSchriftmodul` (Text in v896/v892, bis dahin der Deckungshinweis). Das betrifft das Gerüst ohne gebackene PDF-Schrift (Linie „Gerüst ohne Designinhalte“). Welche Schrift ein Produkt oder eine Marke einbettet, entscheidet v896; der Wächter bleibt die letzte Linie. Abgestimmt am 02.10.2026.

## Offen

**Einlesen der Datenfassung aus dem eigenen PDF in der App.** Seit v1075 liest die App eine PDF über ihren Anhang ein (`_pdfEingangAufloesen`), wenn der Anhang in einem Einlese-Format vorliegt, etwa ein FHIR-IPS-Bündel (Probe `tests/pdf-einlesen-datenfassung.test.js`). Die Frage nach dem Einbetten nennt das Wiedereinlesen als Nutzen (Entscheidung vom 18.10.2026). Ob die Datenfassung jedes Erzeugers so zurückkommt, hält die Probe je Erzeuger fest; wo nicht, ist es eine Lücke zum Bauen (30.11.2026).

## Was diese Entscheidung nicht leistet

Sie macht kein PDF barrierefrei im Sinne von PDF/UA; sie prüft keine Signatur. Sie sichert nicht zu, dass eine bestimmte Stelle eine Datei annimmt.

```yaml
konformitaet:
  - aussage: >-
      Jedes Kern-PDF ist PDF/A: mit Datenfassung 3b, ohne 2b; veraPDF findet keine verletzte Klausel.
    zustand: erfuellt
    herkunft: U2-ADR-476 (02.10.2026)
    pruefung:
      - tests/verapdf-lauf.test.js
        "[veraPDF·Lauf] jedes Kern-PDF ist PDF/A — mit Datenfassung 3b, ohne 2b; die Korpusdatei ist PDF/A-3b"
      - tests/verapdf-lauf.test.js
        "[veraPDF·Lauf·Rot] eine Mappe mit eingebetteter Datei ist kein PDF/A-2b"
      - tests/pdf-archivfassung-jeder-erzeuger.test.js
        "[PDF/A·Wächter] jeder PDF-Erzeuger im Kern installiert die Archivfassung"
  - aussage: >-
      „Nein“ bettet nichts ein, „Ja“ die Datenfassung; Abbrechen gibt nichts aus.
    zustand: erfuellt
    herkunft: U2-ADR-476 (02.10.2026)
    pruefung:
      - tests/ausgabewege-artefakte-pdf.test.js
        "[Ausgabeweg·PDF·Zweck] Aufbewahren bettet die Datenfassung ein, Hochladen nichts — Gesamt-, Bereichs- und Situations-PDF"
      - tests/ausgabewege-artefakte-pdf.test.js
        "[Ausgabeweg·PDF·Zweck] der Dialog: Hauptknopf Aufbewahren, zweiter Knopf Hochladen, Abbrechen gibt nichts aus"
      - tests/verapdf-lauf.test.js
        "[PDF-Upload-Fassung] ohne eingebettete Datei und unter 10 MB; die Aufbewahrungsfassung trägt ihre Datenfassung"
  - aussage: >-
      Ohne eingebettete Schrift gibt kein PDF-Weg eine Datei aus; mit der Schrift des Produkts meldet der Wächter nichts.
    zustand: erfuellt
    herkunft: U2-ADR-476 (02.10.2026)
    pruefung:
      - tests/ausgabewege-artefakte-pdf.test.js
        "[Ausgabeweg·PDF·ohne Schrift] ohne eingebettete Schrift gibt kein PDF-Weg eine Datei aus, der Hinweis erscheint"
      - tests/ausgabewege-artefakte-pdf.test.js
        "[Ausgabeweg·PDF·ohne Schrift·Gegenprobe] mit der Schrift des Produkts meldet derselbe Wächter nichts"
  - aussage: >-
      Jedes Kern-PDF trägt vivodepot-kern/<Fassung> als Creator und CreatorTool.
    zustand: erfuellt
    herkunft: U2-ADR-476 (02.10.2026)
    pruefung:
      - tests/verapdf-lauf.test.js
        "[PDF·Merkmal] jedes Kern-PDF trägt vivodepot-kern/<Fassung> als Creator und CreatorTool"
```
