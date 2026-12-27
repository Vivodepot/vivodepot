# U2-ADR-512-Nachtrag — „An eine Stelle senden“: ein FHIR-Dokument über eine eigene Brücke an eine gewählte Gegenstelle

**Status:** Angenommen (29.11.2026)
**Datum:** 2026-11-29
**Kategorie:** SICHERHEIT, NETZ, AUSTAUSCH
**Linie:** U2
**Bezug:** U2-ADR-512 und sein Nachtrag Stufe 2 (Brücke per postMessage) · B16-ADR-066 (Kern ohne Netz, `connect-src 'none'`) · U2-ADR-120
(Herausgabe-Vermerk) · U2-ADR-047 (SHL)

**Status heute:** gilt, gebaut in Kern und Brücke. Geprüft gegen eine lokale Gegenstelle der Probe (`tests/e2e/austausch-senden.spec.js`); eine Gegenstelle, die dem Browser keinen Aufruf erlaubt, erreicht die Brücke nicht.

---

## Anlass

Eine Stelle, die FHIR-Dokumente annimmt (Klinik, Praxis, Testserver des EHDS), soll ein Dokument der Person direkt aus der
Anwendung bekommen. Bisher speichert die Person die Datei und lädt sie dort selbst hoch. Der Kern hat kein Netz (`connect-src 'none'`),
und eine Adresse einer Stelle gehört nicht in den Kern.

## Entscheidung

1. **Die Gegenstelle ist ein Modul.** Neuer Modultyp `gegenstelle` (Slot `gegenstellenModule`), nur signiert (`nurGeprueft`).
   Er trägt Name, Basis (https), Anmeldung `smart-backend`, Registrierungspfad unter der Basis, Scope aus fester Liste,
   Transport `mhd-iti-105` und die Dokumentarten. Jede Dokumentart bringt das Modul selbst mit: `code` (etwa LOINC 18842-5),
   `anzeige` (Name für die Person) und `profile` (kanonische Adressen der StructureDefinition, an denen ein FHIR-Dokument der Art
   erkannt wird). Kern und Brücke kennen keine Art und prüfen nur die Form (Wort der Abstimmung 13.12.2026, Kern ohne Inhalte). Hinaus geht
   ein Dokument nur, wenn es ein FHIR-Dokument ist, ein Profil der gewählten Art trägt und die Person bestätigt. Ein unbekannter
   Schlüssel weist ab. Angeboten wird eine Stelle nur mit geprüftem Beleg (`modulBelegGeprueft`)
   und wenn sie gewählt ist. Eine neue Stelle entsteht allein durch ein neues Modul, ohne Eingriff in den Kern.
2. **Der Kern bleibt ohne Netz.** Er öffnet die Austausch-Brücke als eigenes Fenster unter der festen Adresse
   `austauschBruecke` aus dem Marken-Modul (`tools/marken/vivodepot-marke.json`: `https://share.vivodepot.de/austausch/bruecke.html`),
   je Auftrag über `_austauschBrueckeUrl` gelesen. Bringt die Marke keine Adresse, gibt es den Weg nicht (kein Knopf).
   Er schickt erst nach `vd-austausch-bereit` aus genau diesem Fenster und dieser Herkunft einmal
   `{typ:'vd-austausch-senden', fassung:1, id, bis, gegenstelle, art, daten}`. `daten` ist der übertragene Puffer mit dem
   Dokument, byte-gleich mit der Datei des Ausgabewegs. `targetOrigin` ist fest, nie `*`. Er nimmt nur
   `vd-austausch-gesendet` mit eigener `id` und genau den Feldern `typ`, `fassung`, `id`, `status`, `ort` an. Nach zehn Minuten
   verfällt der Auftrag. In der Vorschau öffnet sich keine Brücke.
3. **Anders als beim Pod geht das Dokument lesbar an die Stelle.** Das sagt die Brücke vor dem Klick: was, an wen, an welche
   Adresse. Gesendet wird erst nach dem Klick (Sperre 800 ms), ein Auftrag je Laden.
4. **Die Brücke prüft neu** (Gegenlesung Krypto 29.11.2026, sechs Bedingungen): jeder Abruf mit `redirect:'error'`,
   `credentials:'omit'`, `cache:'no-store'`, ohne Referrer; `token_endpoint` und Registrierung nur auf der Herkunft der Basis;
   das Modul und das Dokument werden in der Brücke noch einmal geprüft; eingebettet nimmt die Seite nichts an; die
   Registrierung trägt nur neutrale Angaben, die Assertion ein frisches `jti` und 60 Sekunden Gültigkeit.
5. **Anmeldung.** SMART App Launch 2.2.0, Backend Services: `client_credentials` mit `private_key_jwt`. Je Sendung entsteht ein
   frisches EC-Schlüsselpaar im Speicher, nicht exportierbar, ohne Bezug zu den Schlüsseln des Depots. Verfahren ES384, wenn
   die Stelle es nennt (die Fassung verlangt vom Client ES384 und RS384), sonst ES256, wenn die Stelle nur das nennt; sonst
   Abbruch vor der Registrierung. RS384 nicht: ein RSA-Schlüssel je Sendung kostet Sekunden.
6. **Transport.** IHE MHD ITI-105 (Simplified Publish): `POST DocumentReference` mit dem Dokument als base64-Anhang, die Art als
   Code aus dem Modul (`type.coding`, Anzeige als `type.text`), Bezug auf den Patienten des Bündels.
7. **Einstiege.** Die Ausgabewahl der Patientenkurzakte (neben Datei, PDF und Link) und ein Knopf an gehaltenen FHIR-Originalen
   der Mappe. Beide erscheinen nur, wenn eine eingelassene Stelle die Art annimmt. Beide holen zuerst die Vereinbarung
   (`mitVereinbarung` bzw. `vereinbarungFreigabeHolen('austausch')`). Nimmt die Stelle an (201), steht sie unter
   „Herausgegeben“, außer die Vereinbarung hat den Eintrag schon angelegt.

8. **Nicht bestätigt (Nachtrag 23.12.2026).** Bricht das Senden des Dokuments ab, kann es trotzdem angekommen sein. Die Brücke meldet
   dann Status 504 statt 0; die fünf Felder der Antwort bleiben, ältere Fassungen der Anwendung nehmen 504 an. Status 0 heißt: Es ging
   nichts hinaus (abgebrochen, abgelaufen, Fehler davor); ältere Fassungen der Brücke melden ihn auch beim Abbruch des Sendens. Die
   Anwendung zeigt bei 0, 502, 504 und beim Ablauf der Frist nach der Übergabe des Auftrags „nicht bestätigt“ und verweist auf das
   Fenster der Brücke. Bei 502 und 504 steht die Weitergabe unter „Herausgegeben“ mit dem Zeichen „nicht bestätigt“
   (`bestaetigung: 'offen'` am Eintrag, optional, keine Schemastufe); mit Vereinbarung wird deren Eintrag gekennzeichnet.
9. **Ausgang am Eintrag der Vereinbarung (Nachtrag 23.12.2026).** Mit Vereinbarung steht der Eintrag schon vor dem Senden. Er bleibt
   stehen und trägt den Ausgang: „nicht bestätigt“ (Status 0, 502, 504, Frist nach der Übergabe), „Dokument nicht angenommen“ (jeder andere
   Status außer 201), „Dokument nicht gesendet“ (keine Übergabe an die Brücke). Entfernt wird er nicht: Er weist die Vereinbarung nach, und
   die Stelle kann den Inhalt vor der Ablehnung empfangen haben. Ging auf einem anderen Weg derselben Vereinbarung etwas hinaus,
   steht kein Zeichen. Ab der Übergabe an die Brücke gilt „nicht bestätigt“, bis die Antwort den Ausgang setzt. Ein weiterer Versuch
   mit derselben Vereinbarung hebt das Zeichen nur an: „nicht bestätigt“ vor „Dokument nicht angenommen“ vor „Dokument nicht gesendet“.
10. **Ausgang auf allen Wegen mit Vereinbarung (Nachtrag 23.12.2026).** Der Eintrag entsteht mit der Vereinbarung, also vor jeder Ausgabe.
   Er trägt ab der Freigabe „Nicht exportiert“ (`bestaetigung: 'nicht-exportiert'`), an einer Stelle gesetzt (`vereinbarungFreigabeHolen`).
   Auf den Wegen, die senden, an eine Stelle und als Freigabe-Link, heißt es „Dokument nicht gesendet“. Das Zeichen fällt, sobald eine
   Datei hinausging, ein Link entstand oder ein Code auf dem Bildschirm steht, nicht erst nach dem Schließen des Fensters. Scheitert von
   zwei Ausgaben eine, zählt die gelungene. Ein Link aus der Ausgabewahl holt eine eigene Vereinbarung und hat einen eigenen Eintrag.

## Standard und Ausgabe

- Entlassbrief: HL7 Europe Hospital Discharge Report 1.0.0 (`https://hl7.eu/fhir/hdr/package-list.json`). Der Kern deklariert
  noch die Ballot-Fassung (`FHIR_HDR_DOC_IG`); das Nachziehen ist ein eigener Posten.
- Patientenkurzakte: International Patient Summary (`Bundle-uv-ips`) bzw. HL7 Europe Patient Summary.
- Anmeldung: SMART App Launch 2.2.0 (`https://hl7.org/fhir/smart-app-launch/`, Backend Services, gemessen 29.11.2026).
- Transport: IHE MHD ITI-105 nach der HL7 Europe Health Data API (`https://build.fhir.org/ig/euridice-org/eu-health-data-api/`,
  1.0.0-ballot, CI-Fassung).
- PDF und QR bleiben in derselben Ausgabewahl daneben; an der Mappe steht wie beim SHL-Weg kein PDF daneben.

## Grenzen und Restrisiken

- **Grenze zu U2-ADR-520 (Außenablage):** Die Brücke übermittelt genau ein von der Person bestätigtes Dokument an die gewählte,
  signiert eingelassene Stelle; dort kommt es lesbar an. Das ist keine Ablage bei einem Dritten: Eine Ablage bei einem Dritten
  bleibt nach U2-ADR-520 allein Chiffrat über `pod/aussenablage.js`. Der Netzabruf der Brücke (`netzAbruf` in
  `share/austausch/bruecke.js`) ruft nur Adressen auf der Herkunft der Stelle, nur mit GET und POST.
- **Gegenstelle ohne CORS:** Eine Stelle, die dem Browser keinen Abruf erlaubt, ist aus der Brücke nicht erreichbar. Gemessen am
  29.11.2026: der EHDS-Testserver sendet keinen CORS-Kopf. Ein Weiterleiter steht gegen U2-ADR-512 Nr. 11 und wird hier nicht gebaut.
- **Herkunft `null` (Kern vom Stick):** Die Brücke kann nicht wissen, ob die Gegenstelle aus einem signierten Modul stammt; der
  Öffner liefert sie selbst. Der Warnsatz und der angezeigte Host tragen das (Hinweis Krypto, ohne Halt).
- **Strecke im Browser:** Die E2E-Strecke gegen eine lokale FHIR-Gegenstelle folgt (Stichtag 01.12.2026 12:00); ihre Klausel kommt mit der Probe.
- Nicht Teil: Abholen von der Stelle, RS384.

```yaml
konformitaet:
  - aussage: >-
      Die Gegenstelle ist ein signierter Modultyp; nur ein Modul mit geprüftem Beleg wird angeboten, und Kern und Brücke nehmen
      dieselben Module an und weisen dieselben ab.
    zustand: erfuellt
    herkunft: U2-ADR-512-Nachtrag „An eine Stelle senden“ (29.11.2026)
    pruefung:
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Modul] die Gegenstelle ist ein Modultyp im Register, nur signiert"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Modul] signiert eingelassen bietet gegenstellenFuer die Stelle an, nur mit den Feldern für die Brücke"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Modul·Rot-Beweis] ein Modul ohne geprüften Beleg im Slot wird nicht angeboten; ohne Belegprüfung wäre es das"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Gleichlauf] Kern und Brücke nehmen dieselben Module an und weisen dieselben ab"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Gleichlauf] Kern und Brücke erkennen dieselbe Dokumentart, allein aus dem Modul"
  - aussage: >-
      Der Kern schickt das Dokument erst nach „bereit“ aus genau dem geöffneten Fenster mit fester Herkunft, einmal, an die feste
      Herkunft; er nimmt nur eine Antwort mit eigener id und genau den Feldern an; in der Vorschau öffnet er keine Brücke.
    zustand: erfuellt
    herkunft: U2-ADR-512-Nachtrag „An eine Stelle senden“ (29.11.2026)
    pruefung:
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Senden] fester Ort, nichts vor „bereit“, das Dokument einmal an die feste Herkunft, dann die Antwort"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Senden] die Antwort zählt nur mit eigener id, genau den Feldern, fester Herkunft, aus dem Fenster"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Senden] Frist; falsche Art, fremdes Modul und fehlendes Fenster gehen nicht hinaus"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Senden·Rot-Beweis] ohne Herkunftsprüfung nähme der Kern eine Antwort einer fremden Seite an"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Vorschau] in der Vorschau öffnet sich keine Brücke; mit Rot-Beweis"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Marke] die Adresse der Brücke kommt aus dem Marken-Modul; ohne sie gibt es den Weg nicht"
  - aussage: >-
      Mappe und Patientenkurzakte holen zuerst die Vereinbarung; eine angenommene Sendung steht unter „Herausgegeben“.
    zustand: erfuellt
    herkunft: U2-ADR-512-Nachtrag „An eine Stelle senden“ (29.11.2026)
    pruefung:
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Einstiege] Mappe und Patientenkurzakte: erst die Vereinbarung, der Weg nur mit Gegenstelle"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Vermerk] bei Annahme steht die Stelle unter „Herausgegeben“; bei Ablehnung nicht"
  - aussage: >-
      Ist offen, ob das Dokument ankam, sagt die Anwendung „nicht bestätigt“ und nie „nicht angenommen“; ein Vermerk entsteht nur bei
      502 und 504, genau einer, mit und ohne Vereinbarung.
    zustand: erfuellt
    herkunft: U2-ADR-512-Nachtrag „An eine Stelle senden“, Nr. 8 (23.12.2026)
    pruefung:
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Unklar] Status 0, 502 und 504 zeigen „nicht bestätigt“, nie „nicht angenommen“; eine Ablehnung bleibt eine"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Unklar·Frist] läuft die Frist nach der Übergabe des Auftrags ab, steht derselbe Satz; davor „kam nicht zustande“"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Unklar·Vermerk] 502 und 504 tragen genau einen Eintrag „nicht bestätigt“, mit und ohne Vereinbarung; 0 und 403 keinen"
  - aussage: >-
      Mit Vereinbarung sagt der Eintrag unter „Herausgegeben“, wie das Senden ausging; nach einer Ablehnung sieht er nicht aus wie nach
      einer Annahme.
    zustand: erfuellt
    herkunft: U2-ADR-512-Nachtrag „An eine Stelle senden“, Nr. 9 (23.12.2026)
    pruefung:
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Vereinbarung·Ausgang] kam das Senden nicht zustande, steht „Dokument nicht gesendet“"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Vereinbarung·Ausgang] ging auf einem anderen Weg derselben Vereinbarung etwas hinaus, steht kein Zeichen, in beiden Reihenfolgen"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Vereinbarung·Zweiter Versuch]"
      - tests/austausch-senden-kern.test.js "[Austausch·Kern·Vereinbarung·Übergabe]"
  - aussage: >-
      Auf jedem Weg mit Vereinbarung sagt der Eintrag unter „Herausgegeben“, wenn nach der Freigabe nichts hinausging.
    zustand: erfuellt
    herkunft: U2-ADR-512-Nachtrag „An eine Stelle senden“, Nr. 10 (23.12.2026)
    pruefung:
      - tests/vereinbarung-angebot-antwort.test.js "[Ausgang·Eintrag]"
      - tests/vereinbarung-angebot-antwort.test.js "[Ausgang·Dateiweg]"
      - tests/vereinbarung-angebot-antwort.test.js "[Ausgang·Auszug]"
      - tests/vereinbarung-angebot-antwort.test.js "[Ausgang·Klasse] jeder Weg mit Vereinbarung meldet, wenn etwas hinausging"
  - aussage: >-
      Die Brücke hält die sechs Bedingungen der Gegenlesung: Netzabruf ohne Weiterleitung, Anmeldedaten und Referrer; Anmeldung
      nur auf der Herkunft der Basis; neue Prüfung von Modul und Auftrag; kein Einbetten; neutrale Registrierung mit frischem jti;
      ES384 vor ES256, nicht exportierbarer Schlüssel; Kern und Lese-App bleiben ohne Netz.
    zustand: erfuellt
    herkunft: U2-ADR-512-Nachtrag „An eine Stelle senden“ (29.11.2026), Gegenlesung Krypto 29.11.2026
    pruefung:
      - tests/austausch-bruecke-senden.test.js "[Austausch·Senden] ein Entlassbrief geht als DocumentReference hinaus → 201, das Dokument byte-gleich im Anhang"
      - tests/austausch-bruecke-senden.test.js "[Austausch·Netz] (1) jeder Abruf mit redirect error, credentials omit, cache no-store, ohne Referrer"
      - tests/austausch-bruecke-senden.test.js "[Austausch·Herkunft] (2) ein token_endpoint auf fremder Herkunft oder über http: Abbruch vor der Registrierung"
      - tests/austausch-bruecke-senden.test.js "[Austausch·Modul] (3) die Gegenstelle wird neu geprüft: http, Zugangsdaten, Steuerzeichen, fremde Felder, Scope, Transport"
      - tests/austausch-bruecke-senden.test.js "[Austausch·Anmeldung] (5) Registrierung nur mit neutralen Angaben, öffentlicher Schlüssel ohne d; Assertion mit frischem jti und 60 s"
      - tests/austausch-bruecke-senden.test.js "[Austausch·Verfahren] ES384 vor ES256; ohne eines von beiden keine Anfrage an die Registrierung"
      - tests/austausch-bruecke-senden.test.js "[Austausch·Auftrag·Rot-Beweis] fremde Herkunft, fremdes Feld, abgelaufen, falsche id, kein ArrayBuffer, falsche Gegenstelle: verworfen"
      - tests/austausch-bruecke-quelltext.test.js "[Austausch-Brücke·Einbetten] (4) eingebettet nimmt die Seite keine Nachricht an und zeigt nichts"
      - tests/austausch-bruecke-quelltext.test.js "[Austausch-Brücke·Trennung] kein Speicher, keine Krypto des Depots, der Schlüssel nur mit extractable false"
      - tests/austausch-bruecke-quelltext.test.js "[Austausch-Brücke·Kern] Kern und Lese-App bleiben bei connect-src none und laden nichts aus austausch/"
```
