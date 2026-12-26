# U2-ADR-524 — Bundeseinheitlichen Medikationsplan einlesen, Data-Matrix-Auszug im Kern

**Status:** Angenommen (06.11.2026)
**Status heute:** gilt — Belege im `konformitaet`-Block unten.
**Datum:** 2026-11-06
**Kategorie:** DATENMODELL, BEDIENUNG, LIEFERKETTE
**Linie:** U2
**Bezug:** U2-ADR-007 (Gesundheitsbereich) · U2-ADR-434 (Lieferketten-Sicherheit) · U2-ADR-470 (CSP ohne unsafe-inline)

---

## Anlass

Wer vom Arzt einen Medikationsplan bekommt, hat die Medikation schon auf Papier: als Tabelle und als Data-Matrix-Code
rechts oben. Der Code trägt den Plan als XML (BMP 2.8, Anlage 3 zur Vereinbarung nach § 31a Abs. 4 SGB V, Kap. 7: ISO-8859-1,
ohne Prolog, ohne Kompression). Bisher musste die Person jedes Mittel abtippen. Ein Lesen des Codes gab es im Kern nicht, und
die Browser bieten es nicht allgemein: Safari führt `BarcodeDetector` nur hinter einem Schalter.

Weg zum Nachsehen: `grep -n "BMP_EINLESEN:BEGIN\|BMP_OBERFLAECHE:BEGIN\|@vd-lib name=\"zxing-library\"" vivodepot.html`.

## Entscheidung

1. **Einlesen ohne Raten.** `bmpXmlLesen` nimmt nur, was die Spezifikation vorsieht: Elemente und Attribute, keine Texte
   zwischen Elementen, keine DOCTYPE, nur die fünf Standard-Entitäten und Zeichenreferenzen, höchstens 20 000 Zeichen.
   Alles andere weist er mit einer Kennung `bmp:*` ab. Gelesen werden Kopf, Patient, ausstellende Stelle und je Eintrag
   Handelsname, PZN (achtstellig), Wirkstoffe mit Stärke, Dosis (Viererschema oder Freitext), Hinweis, Grund und Zusatzzeile.
2. **Mehrseitige Pläne nur ganz.** Seiten kommen nur zusammen, wenn alle Seiten da sind und dieselbe Instanz-ID tragen;
   sonst nennt der Kern die fehlenden Seiten.
3. **Übernahme in die laufende Medikation.** Jeder Eintrag wird ein Chip in `health.medicationOngoing`, als lesbarer Text
   (Name · Dosis · Hinweis · Grund). Ein zweites Einlesen desselben Plans legt nichts doppelt an. In kein anderes Feld wird
   geschrieben. Dosis, PZN und Wirkstoff als eigene Unterfelder kommen später mit eigener Schemastufe; diese Entscheidung
   ändert das Schema nicht.
4. **Die Oberfläche.** An der laufenden Medikation steht, nur mit Schreibrecht, ein Knopf „Medikationsplan einlesen“. Er
   öffnet die Dateiwahl (XML-Datei oder Bild des Codes, mehrere Seiten auf einmal), eine Vorschau und „Übernehmen“.
5. **Data-Matrix-Auszug eingebettet.** Den Code im Bild liest ein Auszug aus `@zxing/library` 0.23.0 (Apache-2.0): nur der
   Lese-Teil für Data Matrix, als eigener Skriptblock im Kern wie qrcode-generator und noble-ed25519 — mit `@vd-lib`-Marke,
   CSP-sha256 über `tools/csp-bauen.js`, Eintrag im Fremdcode-Register, in der SBOM und in THIRD_PARTY_LICENSES. Den Block baut
   `tools/datamatrix-auszug-bauen.js` aus dem ESM-Baum des Pakets; die Abhängigkeit `ts-custom-error` ersetzt eine eigene Zeile.
   Kein Ladeweg, keine eigene Datei, kein Netz, kein WASM, keine Änderung der CSP.
6. **Herkunft mit Anker, Bindung fest.** Das Werkzeug baut nur aus dem Tarball des Pakets und nur, wenn dessen SHA-512 der
   Integrität aus dem Registry-Eintrag gleicht (Konstante `PAKET.integritaet`). `--pruefen --paket <tarball>` baut den Block nach
   und verlangt Byte-Gleichheit; wer Block und Marke zusammen ändert, fällt dort auf. Der Block bindet `vdDataMatrix` mit
   `Object.defineProperty`, nicht beschreibbar und nicht umkonfigurierbar, wie `vdNobleEd25519`. Das Paket trägt keine NOTICE-Datei.

## Folgen

- Fixtures und Demo-Daten sind erfunden. Die Beispieldateien der KBV tragen keine eigene Nutzungserlaubnis; sie kommen nicht
  ins Repo und dürfen nur als Prüfgegenstand außerhalb gelesen werden.
- Der Kern wächst um den Auszug (rund 300 KB unminifiziert, rund 55 KB gzip). Eine neue Fassung von `@zxing/library` ist ein
  neuer Bau des Auszugs mit neuer Integrität im Werkzeug und neuem Hash an allen vier Stellen.
- Die Pflegelage des Pakets (Wartungsmodus laut README) beobachtet die Lieferkette (U2-ADR-434, Schwachstellen-Abgleich).

## Nachtrag 09.11.2026: die Dosis als eigenes Feld (Schema 96)

Nr. 3 hatte die Dosis als Unterfeld auf später gestellt. Sie kommt jetzt, nur die Dosis; PZN und Wirkstoff bleiben später.

1. Der Medikations-Chip kann das optionale Feld `dosis` tragen. `bmpPlanUebernehmen` setzt es aus dem Plan, `text` bleibt wie bisher,
   damit Mappe, PDF und Notfallblätter unverändert lesen.
2. Beim zweiten Einlesen desselben Plans bekommt ein Chip gleichen Texts ohne `dosis` den Wert nachgetragen. Eine vorhandene Dosis bleibt.
3. Der IPS-Export schreibt `MedicationStatement.dosage[0].text`, nur aus `dosis`. Die Rückrichtung liest genau dieses Feld.
4. Die Dosis wird nie aus einem Chip-Text geraten. Altbestand und getippte Chips bleiben ohne `dosage`.
5. `dosage.timing` bleibt draußen: Das Viererschema ließe sich abbilden, Freitextangaben nicht, und zwei Wege wären zwei Fehlerquellen.
6. Schema 95 → 96 ändert keinen Wert. Die Stufe gibt es, weil ein älterer Kern `dosis` nicht kennt und beim Speichern verlöre.

7. Eine Dosis, die nicht schon als Abschnitt im Chip-Text steht, zeigt der Chip als „Name · Dosis“, beim Bearbeiten, in der Ansicht und in der
   Import-Vorschau. Sie steht wörtlich wie in der Quelle. PDF, QR und Notfallkarte bleiben ohne sie, bis die Eingabe von Hand entschieden ist.

Eine Eingabe der Dosis von Hand ist eine Bedienfrage und folgt eigens.

## Nachtrag 30.11.2026: die Dosis in jeder lesbaren Ausgabe

Dieser Nachtrag ändert Nr. 7 des Nachtrags vom 09.11.2026. Die Dosis gehört zur Angabe. Sie steht in jeder lesbaren Ausgabe, im Muster
„Name · Dosis“ wie am Chip: Voll-, Bereichs- und Situations-PDF, Dokument-Blätter, Anlass-Datensatz mit PDF und QR, Notfallkarte, DOCX, Vorlesen,
Fassungsvergleich und Zusammenstellung. Das gilt auch für eine Dosis aus einem fremden IPS. Woher sie kommt, bleibt erkennbar: Der Eintrag
behält seine Herkunft und wird nicht zum eigenen (kein `name`, kein Kennzeichen `Meta.source` beim Weitergeben).

Die Zeile setzt `chipAusgabeZeile` aus den Einzelfeldern, ohne Option; so kann kein neuer Aufrufer die Dosis vergessen. Eine Dosis, die schon als
Abschnitt im Chip-Text steht, steht nicht doppelt da. Kein Text-Mapper liest die Medikation; käme einer hinzu, bräuchte die Dosis dort ein eigenes
Feld der Zielstruktur. Die Lese-App zieht mit eigenem Schritt nach.

Der Notfall-QR trägt nur Anruf-Ziele und bleibt. Maschinenlesbar bleibt `MedicationStatement.dosage[0].text` (`hl7.fhir.uv.ips#2.0.0`).

## Nachtrag 30.11.2026: die Dosis von Hand

Dieser Nachtrag ändert Nr. 4 des Nachtrags vom 09.11.2026 in einem Teil: Ein getippter Chip bleibt ohne `dosage`, solange die Person im Dosisfeld nichts
eingetragen hat. Trägt sie eine Dosis ein, liegt sie im selben Feld `dosis` wie die Dosis aus Plan oder IPS und geht als `MedicationStatement.dosage[0].text`
hinaus (`hl7.fhir.uv.ips#2.0.0`), die lesbaren Ausgaben und das PDF tragen sie nach dem vorigen Nachtrag. Nie geraten bleibt: Aus dem Chip-Text wird keine Dosis gelesen.

Die Fläche hängt am Merkmal `dosisAmChip` der Felddefinition, nicht an einer Kennung, und steht heute nur an `health.medicationOngoing`. Ein Knopf am Chip wird
zum Eingabefeld, Enter und Verlassen übernehmen, Escape nimmt nichts, ein leeres Feld entfernt die Dosis. Keine Schemaänderung, Schema 96 kennt das Feld.

Die Herkunft hängt am Chip, nicht an der Dosis (Schema 104, Herkunft je Chip): Trägt die Person an einem Chip aus einem fremden IPS eine Dosis
von Hand ein, bekommt der Chip einen eigenen Stempel „geaendert“ mit ihr als Akteurin; der Stempel des Einlesens bleibt in der Kette. Der Chip
bleibt fremd (kein `name`), die Kette zeigt, wer ihn zuletzt geändert hat. Probe: tests/ips-medikation-dosierung.test.js [Eingabe·Herkunft].

## Nachtrag 23.12.2026: Aufbau im Modul

1. Elemente, Attribute und Zielfelder des Plans stehen im Format-Modul (`format-angaben`, `medikationsplan`). Der Kern liest danach; ohne die Zeile gibt es
   keinen Import.
2. Der Import über Code, Bild oder Datei ist ein allgemeiner Weg des Kerns (`scanRead`, `scanApply`); was er liest und wohin er schreibt, steht in der Zeile
   `medikationsplan` unter `scan`. `scanApply` ersetzt `bmpPlanUebernehmen` aus dem Nachtrag vom 09.11.2026.
3. Welche Angaben ein Medikament trägt, ihre Reihenfolge und ihre Beschriftung stehen im Inhalts-Modul `entry-kinds`. Die Felddefinition wählt die Art weiter
   mit `dosisAmChip`; eine Definition ohne das Merkmal bekommt keine Art. Gespeicherte Einträge ändern sich nicht. Fehlt das Modul, bricht der Bau ab.
4. Was der Import aus einem Plan liest und ins Depot schreibt, ändert dieser Umbau nicht.

## Nachtrag 23.12.2026: was die Einnahme bestimmt, steht in der Dosis

1. Der Leser setzt die Dosis so zusammen, wie der Plan sie druckt (Anlage 3, Fassung 2.8): Zwischenüberschrift, Wochentag einer wöchentlichen Dosis
   (`wo`, 1 = Montag bis 7 = Sonntag, in der Sprache der Oberfläche), Schema oder Freitext, Einheit (`dud` oder das Wort zu `du`), Freitext-Darreichungsform
   (`fd`). So steht sie in `dosis`, in jeder lesbaren Ausgabe und im IPS (`dosage[0].text`). Beispiel: „Bedarfsmedikation: Mittwoch 1-0-0-0 Hub“.
2. Ein anderer Wert für den Wochentag steht vor der Dosis („Angabe unbekannt (wo=8) 1-0-0-0“). Sie liest sich so nie als tägliche.
3. Die Wörter zu den Codes der Einheiten und der Zwischenüberschriften kommen aus dem Textsatz-Modul, nicht aus dem Kern. Ohne Wort nennt die
   Dosis den Code („Einheit unbekannt (Code 6)“, „Angabe unbekannt (c=499)“).
4. Die Stärke neben einem Handelsnamen steht im Feld `strength`, wenn der Handelsname sie nicht selbst nennt.
5. Die Vorschau nennt alles, was der Import nicht aufnimmt: Allergien und die übrigen Angaben zur Person (`O`), Freitextzeilen, unbekannte Attribute und Elemente.
6. Ein Eintrag, den ein früherer Import unvollständig angelegt hat, wird beim nächsten Import desselben Plans am Platz berichtigt, solange er unverändert ist.
   Das gilt für jede frühere Schreibweise der Dosis: nur das Schema, mit Wochentag, mit den Codes statt der Wörter. Die Vorschau nennt
   die bisherige Dosis. Ein geänderter Eintrag bleibt stehen.
7. Steht dasselbe Mittel mehrmals im Plan, bleibt jede Zeile ein eigener Eintrag. Unterscheiden sich zwei Zeilen nur in Stärke, PZN, Form, Einheit oder
   Wirkstoff, nennt ihr Text den Unterschied; sind sie ganz gleich, trägt der zweite „(2)“. Berichtigt wird nur, was vor dem Import dastand und eindeutig zu einer Zeile
   gehört. Sonst bleiben alter und neuer Eintrag stehen, und die Vorschau nennt den alten mit Name und Dosis.

Nr. 3 der Entscheidung gilt weiter: Der Import schreibt nur in die laufende Medikation.

## Nachtrag 23.12.2026: die Dosis aus FHIR

1. Beim Einlesen aus FHIR (Patientenkurzakte, Format-Module mit der Lesart `fhir-ressourcen@1`) und in der Dokument-Ansicht wird jede Dosierung ein Satz:
   der Text der Quelle, dahinter in Klammern, was die Quelle strukturiert dazu sagt und der Text nicht nennt (Menge, Häufigkeit, Tage, Tageszeit,
   „bei Bedarf“, Höchstmenge, Anwendung). Widersprechen sich beide, steht beides da.
2. Was sich nicht in Worte fassen lässt, steht wörtlich da („count=7“). Kein Element fällt weg. Die Wörter kommen aus dem Textsatz-Modul.
3. `doNotPerform` steht wörtlich in der Dosis.
4. Zwei Verordnungen desselben Mittels mit verschiedener Dosis, Stärke, PZN, Form oder Einheit bleiben zwei Einträge.

## Erwogen und verworfen

- **Decoder als WebAssembly (zxing-cpp):** braucht `wasm-unsafe-eval` in der CSP; die reine JS-Fassung liest die Größen
  des Plans in der Messung bytegenau.
- **Decoder als Modul außerhalb des Kerns:** ein eigener Ladeweg für Code; unter `file://` lässt sich eine Nachbardatei nicht
  mit Integritätsprüfung laden. Eingebettet gilt derselbe Weg wie für jede andere Bibliothek im Kern.
- **Nur `BarcodeDetector`:** fehlt in Safari ohne Schalter.

```yaml
konformitaet:
  - aussage: >-
      Was die Einnahme bestimmt, steht nach dem Import in der Dosis, in der lesbaren Ausgabe und im IPS; jedes Attribut des Plans steht im Ergebnis
      oder in der Vorschau; ein früher unvollständig eingelesener, unveränderter Eintrag wird berichtigt, ein geänderter bleibt.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nachtrag 23.12.2026
    pruefung:
      - tests/bmp-wochendosis.test.js "[Einnahme] Wochentag, Einheit, Form, Überschrift und Stärke stehen im Eintrag, in der lesbaren Ausgabe und im IPS"
      - tests/bmp-wochendosis.test.js "[Einnahme·Tabellen] ein Code für Einheit und Überschrift steht als Wort in der Dosis, ohne Wort steht der Code darin"
      - tests/bmp-wochendosis.test.js "[Einnahme·Tage] 1 bis 7 sind Montag bis Sonntag; ein anderer Wert steht wörtlich in der Dosis und wird nie zur täglichen"
      - tests/bmp-wochendosis.test.js "[Einnahme·Attribute] jedes Attribut, einzeln gesetzt, steht im Ergebnis oder in der Vorschau"
      - tests/bmp-wochendosis.test.js "[Einnahme·Allergien] Allergien stehen in der Vorschau als nicht importiert, auch von der zweiten Seite"
      - tests/bmp-wochendosis.test.js "[Einnahme·Altbestand] der nächste Import desselben Plans berichtigt den unvollständigen Eintrag, die Vorschau nennt die bisherige Dosis"
      - tests/bmp-wochendosis.test.js "[Einnahme·Zwischenstand] auch ein Eintrag nur mit Wochentag oder ohne die Wörter der Tabellen wird berichtigt, nichts steht doppelt"
      - tests/bmp-wochendosis.test.js "[Einnahme·Mehrfach] dasselbe Mittel mehrmals im Plan: jede Zeile bleibt ein Eintrag, in beiden Reihenfolgen und beim dritten Import, Mehrdeutiges bleibt"
      - tests/bmp-wochendosis.test.js "[Einnahme·Neue Stärke] ein neuer Plan mit anderer Stärke kommt neben den alten Eintrag, einmal"
      - tests/bmp-wochendosis.test.js "[Einnahme·Eigenes] ein von der Person geänderter Eintrag bleibt, der richtige kommt daneben"
  - aussage: >-
      Jedes Element einer Dosierung aus FHIR steht nach dem Einlesen und in der Dokument-Ansicht in der Dosis, in Worten oder wörtlich; jede weitere
      Dosierung und jede zweite Verordnung desselben Mittels bleibt.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nachtrag 23.12.2026, Dosis aus FHIR
    pruefung:
      - tests/fhir-dosis-vollstaendig.test.js "[FHIR·Dosis] Menge, Häufigkeit, Tag, Tageszeit und Bedarf stehen in Worten da, ohne und neben dem Text"
      - tests/fhir-dosis-vollstaendig.test.js "[FHIR·Alle Dosierungen] jede Dosierung steht da, im Eintrag, in der lesbaren Ausgabe und in der Dokument-Ansicht"
      - tests/fhir-dosis-vollstaendig.test.js "[FHIR·Elemente] jedes Element einer Dosierung, einzeln gesetzt, steht im Ergebnis, mit und ohne Wörter im Textsatz"
      - tests/fhir-dosis-vollstaendig.test.js "[FHIR·Format-Modul] die Lesart der Module liefert die ganze Dosierung, zwei Verordnungen desselben Mittels bleiben zwei Einträge"
  - aussage: >-
      Die Person trägt eine Dosis am Chip ein; sie geht als dosage[0].text hinaus und kommt gleich zurück, ein leeres Feld entfernt sie, und nur das Merkmal dosisAmChip zeigt den Knopf.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nachtrag 30.11.2026, die Dosis von Hand
    pruefung:
      - tests/ips-medikation-dosierung.test.js "[Eingabe·IPS] die eigene Dosis geht als dosage[0].text hinaus und kommt gleich zurück"
      - tests/ips-medikation-dosierung.test.js "[Eingabe·leer] ein geleertes Feld entfernt die Dosis, kein leeres dosage; der übrige Chip bleibt"
      - tests/ips-medikation-dosierung.test.js "[Eingabe·nie geraten] ohne Eingabe im Dosisfeld bleibt eine Dosis im Text Text"
      - tests/ips-medikation-dosierung.test.js "[Eingabe·Merkmal] nur ein Feld mit dem Merkmal zeigt die Dosis-Eingabe, die Kennung des Felds zählt nicht"
  - aussage: >-
      Eine Dosis aus dem Chip-Feld steht in jeder lesbaren Ausgabe des Kerns genau einmal, auch aus einem fremden IPS; der Eintrag bleibt
      fremd; ein Chip ohne Dosis liest sich wie zuvor.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nachtrag 30.11.2026
    pruefung:
      - tests/ips-medikation-dosierung.test.js "[Dosis·Ausgaben] eine Dosis aus einem fremden IPS steht in jeder lesbaren Ausgabe genau einmal"
      - tests/ips-medikation-dosierung.test.js "[Dosis·Altbestand] ein Chip ohne Dosis liefert denselben Text wie vorher"
      - tests/ips-medikation-bezeichnung.test.js "[W2·Fremd] eine Dosis aus einem fremden IPS steht in der Klartext-Ausgabe, der Eintrag bleibt fremd"
      - tests/ips-medikation-dosierung.test.js "[Dosis·Rot-Beweis] ohne die Dosis in chipAusgabeZeile fehlt sie in den Ausgaben"
  - aussage: >-
      Die Dosis eines eingelesenen Plans steht im Chip-Feld dosis und im IPS als dosage[0].text; ohne dosis steht kein dosage,
      und sie wird nie aus dem Chip-Text geraten.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nachtrag 09.11.2026 Nr. 1 bis 4
    pruefung:
      - tests/ips-medikation-dosierung.test.js "[DOSIS·a] ein Planeintrag mit Dosis ergibt dosage[0].text, der Chip-Text bleibt"
      - tests/ips-medikation-dosierung.test.js "[DOSIS·b] ohne Dosis und bei einem getippten Chip steht kein dosage"
      - tests/ips-medikation-dosierung.test.js "[DOSIS·c] zweites Einlesen trägt die Dosis nach und legt nichts doppelt an"
      - tests/ips-medikation-dosierung.test.js "[DOSIS·d] die Rückrichtung liest die Texte der Dosierungen"
      - tests/ips-medikation-dosierung.test.js "[DOSIS·Rot-Beweis] ohne die Ausgabe im Generator steht kein dosage"
  - aussage: >-
      Eine Dosis, die nicht schon im Chip-Text steht, steht sichtbar am Chip und in der Import-Vorschau, einmal und maskiert.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nachtrag 09.11.2026 Nr. 7
    pruefung:
      - tests/ips-medikation-dosierung.test.js "[Anzeige·a] die Dosis aus einem fremden IPS steht am Chip beim Bearbeiten und in der Ansicht"
      - tests/ips-medikation-dosierung.test.js "[Anzeige·b] die Import-Vorschau zeigt die Dosis, eine geänderte Dosis ist ein Konflikt"
      - tests/ips-medikation-dosierung.test.js "[Anzeige·Rot-Beweis] ohne die Ausgabe am Chip fehlt die Dosis"
  - aussage: >-
      bmpXmlLesen liest Kopf, Patient und Einträge eines Plans und weist ab, was kein BMP ist, mit einer Kennung; mehrseitige
      Pläne kommen nur vollständig und mit gleicher Instanz-ID zusammen.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nr. 1 und 2 (06.11.2026)
    pruefung:
      - tests/bmp-einlesen.test.js "[BMP·a] der Leser liest Kopf, Patient und Einträge eines erfundenen Plans"
      - tests/bmp-einlesen.test.js "[BMP·c] scanRead weist ab, was kein BMP ist — mit Kennung"
      - tests/bmp-einlesen.test.js "[BMP·d] mehrseitig: nur vollständig und mit gleicher Instanz-ID"
  - aussage: >-
      Jeder Eintrag wird ein Chip in der laufenden Medikation, ohne Doppel und in kein anderes Feld.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nr. 3 (06.11.2026)
    pruefung:
      - tests/bmp-einlesen.test.js "[BMP·b] der Leser setzt einen lesbaren Chip-Text zusammen"
      - tests/bmp-einlesen.test.js "[BMP·e] scanApply legt Chips in der laufenden Medikation an, ohne Doppel"
      - tests/bmp-einlesen.test.js "[BMP·f] Rot-Beweis: ein Plan schreibt in kein anderes Feld als die laufende Medikation"
  - aussage: >-
      Der Knopf steht nur an der laufenden Medikation und nur mit Schreibrecht; Dateien in ISO-8859-1 und UTF-8 werden gelesen.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nr. 4 (06.11.2026)
    pruefung:
      - tests/bmp-einlesen.test.js "[BMP·Oberfläche] Knopf nur an der laufenden Medikation und nur mit Schreibrecht"
      - tests/bmp-einlesen.test.js "[BMP·Datei] scanReadFiles liest ISO-8859-1 und UTF-8, ein Bild ohne Bildleser wird abgewiesen"
  - aussage: >-
      Der eingebettete Data-Matrix-Auszug liest einen Code bytegenau; Marke, SBOM und Lizenzdatei tragen denselben Hash.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nr. 5 (06.11.2026)
    pruefung:
      - tests/bmp-einlesen.test.js "[BMP·Data Matrix] der eingebettete Auszug liest einen erfundenen Code bytegenau, mit gedämpftem Kontrast und Rauschen"
      - tests/compliance.test.js "4) SBOM ist CycloneDX 1.6; jsPDF, noble-ed25519, qrcode-generator + Data-Matrix-Auszug als Libraries; Code-Listen als file-Komponenten"
  - aussage: >-
      Gebaut wird nur aus einem Tarball mit der Integrität des Registry-Eintrags; vdDataMatrix ist nicht beschreibbar gebunden.
    zustand: erfuellt
    herkunft: U2-ADR-524 Nr. 6 (06.11.2026)
    pruefung:
      - tests/bmp-einlesen.test.js "[BMP·Herkunft] gebaut wird nur aus einem Tarball mit der Integrität des Registry-Eintrags"
      - tests/bmp-einlesen.test.js "[BMP·Herkunft·Rot-Beweis] ein geändertes Byte im Tarball bricht vor dem Lesen ab"
      - tests/bmp-einlesen.test.js "[BMP·Global] der eingebettete Auszug bindet vdDataMatrix nicht beschreibbar und nicht umkonfigurierbar"
      - tests/bmp-einlesen.test.js "[BMP·Global·Rot-Beweis] als var gebunden wäre der Leser austauschbar"
```
