# U2-ADR-536: Fremdbibliotheken liegen neben dem Kern und werden beim Bau eingesetzt

**Status:** Angenommen
**Datum:** 23.12.2026
**Kategorie:** ARCHITEKTUR, AUSLIEFERUNG
**Linie:** U2
**Bezug:** löst B16-ADR-017 (Build-Workflow und Lib-Auslagerung abgelehnt) für die Fremdbibliotheken ab · B16-ADR-001 (Single-File) gilt
für das ausgelieferte Produkt weiter · U2-ADR-470 (CSP-Prüfsummen nach dem Bau)
**Status heute:** gilt — Belege im `konformitaet`-Block unten.

## Ausgangslage

Kern, Lese-App und Studio trugen jsPDF, den QR-Generator, den Data-Matrix-Teil von ZXing, pdf.js, noble-ed25519 und noble-post-quantum als Text in der eigenen Datei.
B16-ADR-017 hatte es im April 2026 abgelehnt, Bibliotheken auszulagern und beim Bau zusammenzuführen. Seitdem entstehen alle Produkte
ohnehin durch einen Bau aus Kern und Modulen. Die Produktverantwortliche hat am 23.12.2026 entschieden, dass die Fremdbibliotheken aus
dem Kern herauskommen und weiter eine einzige Datei ausgeliefert wird.

## Entscheidung

1. **Je Bibliothek eine Datei** `bibliotheken/<name>.js`, byte-gleich zu dem Text, der vorher im Skriptblock stand.
2. **In der Anwendung steht der Platz.** Hinter dem `@vd-lib`-Marker trägt der Skriptblock nur
   `VD-BIBLIOTHEK <name> sha256-<hex>`. Die Prüfsumme steht in der Anwendung, nicht neben der Bibliothek. Damit legt die Anwendung
   fest, welche Bytes hineindürfen.
3. **Eingesetzt wird beim Bau**, vor allen Modulen, mit einem Weg für alle (`tools/lib/bibliotheken-einsetzen.js`). Danach werden die
   CSP-Prüfsummen neu gerechnet. Fehlt eine Datei, passt eine Prüfsumme nicht oder bleibt ein Platz offen, bricht der Bau ab.
4. **Das ausgelieferte Produkt bleibt eine Datei**, ohne Nachladen und ohne Netz. Produkt, Lese-App und Studio sind Byte für Byte so
   wie vorher.
5. **Die SBOM** liest weiter Marker und Text dessen, was ausgeliefert wird. Eine neue Fassung einer Bibliothek heißt: Datei, Platz,
   Marker und SBOM im selben Commit.

noble-ed25519 und noble-post-quantum gehen denselben Weg, mit Krypto-Durchsicht. Der Wächter über die Krypto-Aufrufe zählt weiter den Text
mit eingesetzten Bibliotheken.

## Folgen

- `vivodepot.html` im Repo ist eine Quelle, kein lauffähiges Produkt. Wer die Anwendung öffnen will, baut sie oder nimmt die Anlage eines
  Release; dort sind die Bibliotheken eingesetzt, und `vivodepot.html.sha256` nennt die Prüfsumme dieser Anlage.
- Werkzeuge und Proben, die den ganzen Text brauchen, lesen ihn über `mitBibliothekenLesen`.

```yaml
konformitaet:
  - aussage: >-
      Kern, Lese-App und Studio tragen an der Stelle der ausgelagerten Bibliotheken nur den Platz mit Prüfsumme.
    zustand: erfuellt
    herkunft: Entscheidung vom 23.12.2026
    pruefung:
      - tests/bibliotheken-einsetzen.test.js
        "[Bibliotheken] hinter jedem @vd-lib-Marker mit status=\"inline\" steht nur der Platz"
  - aussage: >-
      Eine falsche Prüfsumme, eine fehlende Datei und ein offener Platz brechen den Bau ab.
    zustand: erfuellt
    herkunft: Entscheidung vom 23.12.2026
    pruefung:
      - tests/bibliotheken-einsetzen.test.js
        "[Bibliotheken] eine Bibliothek mit anderem Inhalt bricht den Bau ab"
      - tests/bibliotheken-einsetzen.test.js
        "[Bibliotheken] eine fehlende Bibliothek bricht den Bau ab"
      - tests/bibliotheken-einsetzen.test.js
        "[Bibliotheken] ein Kern mit offenem Platz wird nicht zum Produkt"
  - aussage: >-
      Eingesetzt steht jede Bibliothek Byte für Byte in der einen Datei, und nichts wird nachgeladen.
    zustand: erfuellt
    herkunft: Entscheidung vom 23.12.2026
    pruefung:
      - tests/bibliotheken-einsetzen.test.js
        "[Bibliotheken] eingesetzt steht jede Bibliothek Byte für Byte im Text, kein Platz bleibt, kein Nachladen kommt dazu"
```
