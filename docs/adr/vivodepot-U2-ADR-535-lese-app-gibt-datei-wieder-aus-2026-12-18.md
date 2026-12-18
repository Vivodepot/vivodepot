# U2-ADR-535: Die Lese-App gibt eine geöffnete Datei wieder aus

**Status:** Angenommen
**Datum:** 18.12.2026
**Kategorie:** LESE-APP, AUSGABE
**Linie:** U2
**Bezug:** Folge-ADR zu B16-ADR-098 (Lese-App-Architektur), löst dort nur die Prüfung „Read-only-Disziplin“ in ihrem Teil
„keine Re-Export-API“ ab · U2-ADR-476 (PDF-Ausgaben, Anhang-Minimum)
**Status heute:** gilt — Belege im `konformitaet`-Block unten.

## Ausgangslage

Die Lese-App zeigt eine Datei, die eine Bürgerin an eine Stelle gegeben hat. Bisher konnte die Stelle sie nur ansehen und über
den Browser ausdrucken. Die Probe zu B16-ADR-098 hielt dafür „keine Bearbeiten-/Schreib-/Re-Export-API“ fest. Seit dem
20.08.2026 gibt es genau einen Download-Pfad: die Antwort auf eine Anfrage als Datensatz, als Zieldatei und als PDF.

Eine Stelle will mit den Angaben arbeiten, sie also in ihr eigenes System übernehmen. Dafür braucht sie die Datei selbst,
maschinenlesbar, als PDF und als QR. Die Produktverantwortliche hat das am 18.12.2026 entschieden.

## Entscheidung

1. **Die Lese-App gibt die geöffnete Datei wieder aus**, Byte für Byte so, wie sie eingelesen wurde. Sie baut nichts um und
   serialisiert nichts neu. Ein geöffnetes Depot wird weiter nie aus dem Speicher (`data`) in eine Datei geschrieben.
2. **Drei Wege:**
   - **Datei:** die eingelesenen Bytes, Name und Dateityp aus der Datei. War die eingelesene Datei ein PDF, ist es dieses PDF.
   - **PDF:** ein Blatt mit der Datei als eingebettetem Anhang (`/AFRelationship /Source`, das PDF/A-3-Anhang-Minimum aus
     U2-ADR-476; ein volles PDF/A-3b wird nicht behauptet). Die Lese-App liest ein solches PDF wieder ein. War die eingelesene
     Datei ein PDF, kommt der Anhang hinein, den die Lese-App geöffnet hat, nie ein PDF im PDF.
     - **Das Blatt steht im Klartext.** Es zeigt, was der Druck zeigt, aus derselben Quelle (`druckBereiche`), nie mehr. Der
       Anhang bleibt so verschlüsselt, wie er eingelesen wurde. Das PDF trägt kein Passwort (der PDF-Baustein kennt nur RC4-40, das
       täuschte Schutz vor). Der Knopf zeigt ein offenes Schloss und den Satz „Das PDF ist nicht verschlüsselt. Wer es hat, kann alles
       darin lesen.“, wie die Klartext-Kopien des Kerns. Titel und Metadaten des PDF tragen kein Feld der Datei, kein Passwort, keine
       Kennung. Damit schreibt die Lese-App den Klartext eines geöffneten Depots in eine Datei; bisher tat das nur der Druckdialog des
       Browsers. Die Probe T-A-03 (Read-only-Disziplin) hält dagegen weiter fest: genau ein Download-Pfad, nie das Depot aus dem
       Speicher serialisiert; die Datei-Ausgabe bleibt byte-gleich und damit so verschlüsselt, wie sie kam.
   - **QR:** eine Serie „Teil i von n“ über die Bytes der Datei, in derselben Form wie im Kern (`KERN_QR_TEILE`). Reicht die Serie
     nicht, gilt derselbe Weg wie im Kern: ein Link mit Abholseite über „Link senden“, mit dem Häkchen zur Einwilligung. Die Lese-App
     bleibt dabei ohne Netz (`connect-src 'none'`, B16-ADR-098, Abschnitt 4) und öffnet nur die Seite, wie die Brücke. Dieser Teil kommt
     in einem eigenen Schritt; bis dahin nennt die Lese-App bei einer zu großen Datei die Wege Datei und PDF.
3. **Welche Wege es gibt, kommt aus einem Modul.** Ein Format-Modul (`modulTyp: format`, `richtung: export`,
   `schreiber: lese-ausgabe@1`, `wege`) kommt mit dem Vor-Depot-Bündel des Produkts. Die Lese-App prüft es über dieselbe Kette wie
   ein Sprachmodul vor dem Entschlüsseln: Zertifikat, Modulsignatur, Prüfstufe, Form. Ohne gültiges Modul bietet sie keinen dieser
   Wege an. Im Kern stehen kein Weg und keine Beschriftung fest.
4. **Ein Download-Pfad.** Jede Ausgabe der Lese-App geht durch eine Funktion. Aufrufer sind nur die Antwort-Weitergabe und die
   Ausgabe der geöffneten Datei.
5. **Nichts bleibt.** Die gehaltenen Bytes leben nur im Speicher. Sie werden verworfen beim Schließen, beim Abbrechen, bei neuer
   Dateiwahl und bei jedem Eingang ohne Datei (QR, Einfügen, Link). Ein Eingang ohne Datei hat keinen Datei-Weg.
6. **Kein Krypto-Aufruf im Ausgabeweg.** Die Ausgabe gibt aus, was kam: sie entschlüsselt, verschlüsselt und signiert nichts.

Unverändert gelten von B16-ADR-098: Die Lese-App bearbeitet nichts, speichert nichts im Browser, sendet nichts ins Netz.

```yaml
konformitaet:
  - aussage: >-
      Der Datei-Weg gibt die eingelesenen Bytes unverändert aus; das PDF trägt sie byte-gleich als Anhang mit der Beziehung
      Source und wird wieder eingelesen; die QR-Serie setzt sich zur Datei zusammen.
    zustand: erfuellt
    herkunft: Entscheidung vom 18.12.2026
    pruefung:
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe] der Datei-Weg gibt dieselben Bytes aus"
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe] das PDF trägt die Datei byte-gleich als Anhang und wird wieder eingelesen"
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe] die QR-Serie setzt sich zur Datei zusammen, eine zu große Datei bekommt den Hinweis"
  - aussage: >-
      Die Wege kommen aus einem geprüften Format-Modul; ohne Modul oder mit ungeprüftem Modul gibt es keinen Weg.
    zustand: erfuellt
    herkunft: Entscheidung vom 18.12.2026
    pruefung:
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe·Modul] ohne geprüftes Modul gibt es keinen Weg"
  - aussage: >-
      Das Blatt kommt aus derselben Quelle wie der Druck; Passwort, Kennungen und Umschlagfelder stehen weder im Blatt noch in den
      Metadaten; der Knopf zeigt das offene Schloss und den Satz; der Ausgabeweg ruft keine Krypto.
    zustand: erfuellt
    herkunft: Entscheidung vom 18.12.2026, Auflagen der Krypto-Durchsicht vom selben Tag
    pruefung:
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe·Klartext] das Blatt kommt aus der Quelle des Drucks und zeigt nicht mehr"
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe·Klartext] Passwort und Kennungen stehen weder im Blatt noch in den Metadaten"
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe·Klartext] offenes Schloss und der Satz am Knopf"
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe] im Ausgabeweg steht kein Krypto-Aufruf"
  - aussage: >-
      Es gibt genau einen Download-Pfad mit genau zwei Aufrufern; ein geöffnetes Depot wird nie serialisiert; die Bytes
      werden beim Schließen verworfen.
    zustand: erfuellt
    herkunft: Entscheidung vom 18.12.2026
    pruefung:
      - tests/lese-app.test.js
        "[Klasse-A] T-A-03 Read-only-Disziplin: keine Schreib-API, Ausgabe nur der eingelesenen Datei, Lese-Sicht ohne Eingabefelder"
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe] entladen, Abbrechen und ein Eingang ohne Datei verwerfen die gehaltenen Bytes"
      - tests/lese-app-druck.test.js
        "[Lese-App·Ausgabe] ein eingelesenes PDF gibt seinen Anhang ins PDF, kein PDF im PDF"
```
