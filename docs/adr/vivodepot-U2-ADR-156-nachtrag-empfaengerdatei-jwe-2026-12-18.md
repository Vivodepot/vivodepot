# U2-ADR-156-Nachtrag — Die Empfängerdatei eines Empfängerkreises als JWE, mit PDF daneben

**Status:** Angenommen (18.12.2026, Wort der Gegenlesung vor dem Bau, mit sieben Bedingungen)
**Datum:** 2026-12-18
**Bezug:** U2-ADR-156 (Empfängerkreise; die Datei ist ihr erster Transportweg), U2-ADR-449 (Antwort als JWE; derselbe Algorithmus
PBES2-HS512+A256KW mit festem p2c), U2-ADR-043 (Magic Bytes; Nachtrag vom selben Tag), U2-ADR-016 (NFC-Normalisierung des Passworts),
U2-ADR-097 §5 (Klartext-Ausgabepfade), U2-ADR-090 §3 (Benennung von Nachträgen)
**Linie:** U2

**Status heute:** gilt. Die Belege stehen im `konformitaet`-Block unten.

---

## Anlass

Die Datei für einen Empfängerkreis war ein eigener verschlüsselter Umschlag (Kryptoversion 4 mit dem Kopf `VIVODEPOT`). Jede Ausgabe an
eine Stelle geht maschinenlesbar im anwendbaren Standard und als PDF hinaus. Für eine passwortgeschützte Datei ist der anwendbare Standard
JSON Web Encryption (RFC 7516) mit den Algorithmen aus RFC 7518. Der Kern schreibt ihn schon für die Antwort an eine Stelle (U2-ADR-449).
Ein PDF des Ausschnitts gab es nicht. Weg zum Nachsehen: `node tools/ausgabewege-pruefen.js`, Zeile `empfaengerDateiHerausgeben`.

## Entscheidung

1. **Die Empfängerdatei ist eine JWE in kompakter Form**, Endung `.jwe`, Medientyp `application/jose`. `alg` ist `PBES2-HS512+A256KW`
   mit `p2c` 600 000 und 16 Byte `p2s`, `enc` ist `A256GCM`, `typ` ist `vivodepot-empfaenger+jwe`, `cty` ist `json`. Dazu kommt `kennung`,
   16 frische Zufallsbytes je Datei, nie aus dem Depot abgeleitet. Weitere Kopffelder gibt es nicht.
2. **Ein Block für Kern und Lese-App.** Kopfprüfung und Öffnen stehen im EMPFÄNGER-JWE-BLOCK, zeichengleich in beiden Dateien. Der Kopf
   wird geschlossen geprüft (genau die sieben Felder, feste Werte), bevor irgendeine Ableitung läuft. Die Länge wird im selben Eingang
   zuerst geprüft. Die Grenze ist die des Pod-Prüfers für die Art `stelle`, in der die Datei dort als Form `antwort` liegt.
3. **Klartext:** genau `depotUUID`, `fachName`, `inhalt` (der Zuschnitt aus `empfaengerZuschnittModell`) und `polster`. `polster` füllt
   auf eine 1-KiB-Stufe auf, wird beim Öffnen geprüft und verworfen. `depotUUID` gilt nur als uuid-v4; sonst entsteht beim Öffnen eine neue
   Kennung. Dieselbe Datei ergibt beim zweiten Öffnen dieselbe Kennung, und ein vorhandenes Depot mit dieser Kennung löst die
   Konfliktfrage aus, statt still zu überschreiben.
4. **Eine Meldung.** Falsches Passwort und veränderte Datei ergeben denselben Fehler. Eine Datei, die wie eine JWE aussieht und nicht
   aufgeht, geht nicht zusätzlich den alten Weg.
5. **Die alte Datei öffnet weiter.** Eine Empfängerdatei mit `VIVODEPOT`-Kopf wird nach der Form erkannt und öffnet wie bisher.
   Geschrieben wird sie nicht mehr.
6. **PDF daneben.** Im Dialog der Datei steht „Als PDF“ mit offenem Schloss und dem Satz, dass das PDF nicht verschlüsselt ist. Das PDF
   trägt genau den Zuschnitt, gezeichnet wie das Gesamt-PDF, mit dem Zuschnitt als eingebetteter Datenfassung. Es trägt kein Passwort und
   keine Kennung der Datei. Es geht nur über denselben Rechteweg wie die Datei (Vereinbarung, Vermerk im Kreis-Verlauf).
7. **Was gleich bleibt:** der QR-Weg (Nachtrag vom 04.10.2026), die Passwortregeln für Weitergaben, der Zuschnitt, der Vermerk.

## Verworfen

- **Den alten Umschlag behalten und nur das PDF ergänzen:** Der Umschlag ist kein Standard; eine fremde Software liest ihn nicht.
- **Zip im Kopf (`zip: DEF`):** Kompression vor Verschlüsselung verrät über die Länge Inhalt. Die Länge wird stattdessen auf Stufen
  aufgefüllt.
- **Ein Passwort auf dem PDF:** Der PDF-Baustein kann nur RC4 mit 40 Bit; das täuschte einen Schutz vor, den es nicht gibt.

## Konformität

```yaml
konformitaet:
  - aussage: >-
      Die Empfängerdatei ist eine JWE in kompakter Form (PBES2-HS512+A256KW, A256GCM); eine zweite Umsetzung mit node:crypto öffnet sie,
      und eine dort geschriebene öffnet im Kern.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Empfängerdatei als JWE (18.12.2026)
    pruefung:
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Rundlauf]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Zweite Umsetzung]"
  - aussage: >-
      Der Kopf trägt genau sieben Felder mit festen Werten; jede Abweichung wird abgewiesen, bevor eine Ableitung läuft. Die Länge
      wird zuerst geprüft, die Grenze ist die des Pod-Prüfers für die Art stelle.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Empfängerdatei als JWE (18.12.2026)
    pruefung:
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Kopf·Rot-Beweis]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Grenze]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Grenze·Rot-Beweis]"
  - aussage: >-
      Eine Meldung für falsches Passwort und veränderte Datei; kein zweiter Versuch über den alten Weg; die alte Datei öffnet weiter.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Empfängerdatei als JWE (18.12.2026)
    pruefung:
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Eine Meldung]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Weiche]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Alt]"
  - aussage: >-
      depotUUID gilt nur als uuid-v4, dieselbe Datei ergibt dieselbe Kennung und ein vorhandenes Depot die Konfliktfrage; der Klartext
      trägt nur die vier Felder, polster wird verworfen.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Empfängerdatei als JWE (18.12.2026)
    pruefung:
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·depotUUID]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·depotUUID·Konflikt]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Klartext]"
  - aussage: >-
      Das PDF trägt genau den Zuschnitt, kein Passwort und keine Kennung, und geht nur über den Rechteweg der Datei.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Empfängerdatei als JWE (18.12.2026)
    pruefung:
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·PDF]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·PDF·Modell]"
```
