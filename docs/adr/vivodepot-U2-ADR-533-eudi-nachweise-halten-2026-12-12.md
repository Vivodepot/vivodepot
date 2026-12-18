# U2-ADR-533 — EUDI-Nachweise halten: fremd ausgestellte Nachweise annehmen, verwahren, weitergeben

**Status:** Angenommen (12.12.2026)
**Status heute:** gilt — gebaut wird in Schritten, die Klauseln unten stehen bis zu ihrer Probe auf `offen`.
**Datum:** 2026-12-12
**Kategorie:** DATENMODELL, KRYPTOGRAPHIE
**Linie:** U2
**Bezug:** U2-ADR-080 (fasst sie enger, Nachtrag 12.12.2026 dort) · U2-ADR-216 (zieht die offene Option für fremd ausgestellte
Nachweise) · U2-ADR-233 (Original-Bytes roh) · U2-ADR-146 (Format-Kanal als Beschreibung, nur ab Werk oder signiert) ·
U2-ADR-529 (Posteingang für eingelesene Dateien) · U2-ADR-457 (eigene SD-JWT-VC-Selbstauskunft) · U2-ADR-062 (Schlüssel nicht extrahierbar)

---

## Kontext

U2-ADR-080 baute keinen Import fremder EUDI-Nachweise, weil es kein Artefakt gab, das die Person als Datei hält. Ihr
Re-Prüf-Auslöser verlangt zweierlei: ein signiertes, tragbares Artefakt in der Hand der Person und einen Fluss, der es offline hält
und weitergibt.

Die Quellen dazu sind am 09.12.2026 an den Primärtexten geprüft:
- **Verordnung (EU) 2024/1183, Art. 5a Abs. 4 Buchst. f und g:** Download der eigenen Daten und Attestierungen; Recht auf Portabilität.
- **ARF v3.0.0, Annex 2, Topic 34:**
  - Mig_03: Für die PID und gerätegebundene Attestierungen trägt das Migration Object nur Typ und Aussteller, keine Werte.
  - Mig_03a: Nicht gerätegebundene Attestierungen werden auf Wunsch der Person vollständig übertragen, ohne den Aussteller.
  - Mig_04: Ablage auf einem Speicher nach Wahl der Person.
  - Mig_05: Ablage passwortgeschützt.
- **TS10 „Data Portability and Download (Export)“ v1.2 vom 04.02.2026:**
  - Das Migration Object ist eine passwortgeschützte, verschlüsselte Datei (§1.1).
  - `NonDeviceBoundCredential` trägt das signierte Original, wie es der Aussteller über OpenID4VCI geliefert hat (§3.19.13).
- **ARF, Hauptdokument §6.6.3.8:** Gerätebindung ist Pflicht für die PID und für mdoc nach ISO/IEC 18013-5. Für SD-JWT VC (`cnf`) ist
  sie empfohlen, nicht vorgeschrieben.

Damit gibt es für nicht gerätegebundene Attestierungen ein signiertes Stück in der Hand der Person und einen belegten Weg als Datei.
Für die PID und für gerätegebundene Attestierungen gibt es beides nicht.

Die Geschäftsführung hat am 09.12.2026 entschieden, dass Vivodepot solche Nachweise annimmt, sobald die Belege vorliegen, und am
12.12.2026 den Bau beauftragt.

## Entscheidung

1. **Annehmen.** Vivodepot nimmt fremd ausgestellte Nachweise im Format SD-JWT VC an, die nicht gerätegebunden sind (kein `cnf`).
   Gerätegebundene nach Nr. 4.
   Zwei Eingänge:
   - die kompakte Form nach RFC 9901 als Datei;
   - der Eintrag `NonDeviceBoundCredential` aus einem Migration Object nach TS10 v1.2, entschlüsselt mit dem Passwort der Person.
     Das Passwort wird nicht gespeichert.
2. **Verwahren.** Der Nachweis wird verbatim abgelegt, als rohe Bytes nach U2-ADR-233, autoritativ und nur lesbar.
   - Dazu kommt die Herkunft: Aussteller und Titel aus der Datei, Datum des Einlesens, Eingang.
   - Nichts wird in Felder geflacht.
   - Welche Typen abgelegt werden, sagt ein Format-Modul (`ablage: "original"`), nicht der Kern. Das Modul wirkt nur ab Werk oder signiert.
   - Ein Nachweis ohne bekanntes Typ-Modul landet im Posteingang (U2-ADR-529) als „Nachweis, Typ nicht bekannt“, nicht im Papierkorb.
3. **Die PID wird nicht angenommen** (erkannt an `vct` bzw. `docType` nach Durchführungsverordnung (EU) 2024/2977). Sie wird nicht
   abgelegt, die App nennt den Grund. Für die PID gilt U2-ADR-080 weiter.
4. **Gerätegebundene Nachweise (SD-JWT VC mit `cnf`, mdoc mit Geräteschlüssel) werden verwahrt** (entschieden
   12.12.2026, nach dem Maßstab der Person; U2-ADR-216 Nr. 3). Die Person behält ihre Datei; sie zu übergehen, machte ihre Angabe kleiner.
   - Die Datei wird verbatim abgelegt wie jeder andere Nachweis: über ihr Typ-Modul oder, ohne bekanntes Typ-Modul, im Posteingang.
   - Am Eintrag steht der sachliche Vermerk „An ein Gerät gebunden. Vorlegen nur aus der Wallet.“ Das Wort „Original“ steht dort nicht.
   - Der Vermerk geht mit der Datei in den Export und in die Weitergabe, damit sie dort erkennbar bleibt.
5. **mdoc ohne Gerätebindung.** TS10 führt im Beispiel (§4.2) auch einen `mso_mdoc` unter den nicht gerätegebundenen Credentials. Ein
   solcher Eintrag aus dem Migration Object kommt als Original in den Posteingang („Nachweis, Typ nicht bekannt“), bis ein Leser für
   mdoc gebaut ist.
6. **Prüfen** ist ein eigener Schritt nach dem Ablegen. Die Aussteller-Signatur wird gegen einen Ankersatz „Aussteller“ geprüft, der
   als Daten im Repo liegt. Ergebnis und Stand des Ankersatzes stehen am Eintrag. Ein Nachweis ohne passenden Anker bleibt verwahrt,
   die App sagt „nicht geprüft“. Vor der Produktivschaltung gilt die externe Krypto-Prüfung nach U2-ADR-062.
7. **Weitergeben** auf den drei Wegen nach der Ausgaberegel:
   - Maschine: das Original byte-gleich;
   - PDF: mit Herkunft und Prüfstand;
   - QR: wenn das Original passt, sonst Link mit Abholseite. Die Abholseite nimmt nur JWE an; das Original geht darum verschlüsselt hinein.
   Ein QR-Eingang nach ESSPASS folgt dem Durchführungsrechtsakt nach dessen Art. 7 Abs. 11.
8. **Eigene Selbstauskünfte** (`iss` = `urn:vivodepot:selbstauskunft`) bleiben im Rundweg nach U2-ADR-457 und gehen nicht durch diesen Weg.

## Was nach außen gesagt wird

- Gesagt werden darf: Vivodepot nimmt nicht gerätegebundene EUDI-Nachweise an, verwahrt sie im Original und gibt sie weiter.
- Nicht gesagt wird, dass eine prüfende Stelle die Datei annimmt. Dafür gibt es keinen Beleg.
- Nicht gesagt wird, dass die PID mitwandert oder dass Vivodepot einen gerätegebundenen Nachweis vorlegen kann.
- Die Auflage aus U2-ADR-216 Nr. 5 gilt weiter.

## Konsequenzen

- U2-ADR-080 gilt weiter für die PID. Für gerätegebundene Nachweise und mdoc gelten Nr. 4 und 5 dieser Entscheidung (Nachtrag dort).
- Der Sonderfall-Wächter `u2-080` wird mit dem Leser zur PID-Probe umgebaut: Eine PID wird nicht abgelegt
  und bekommt einen Grund. Bis dahin hält er die Namensmuster wie bisher.
- Bauschritte, je mit Probe und Rot-Beweis: Halte-Motor aus Daten, Leser SD-JWT VC, Leser Migration Object (Krypto),
  Prüfschritt Aussteller-Signatur (Krypto), Ankersatz als Daten (Krypto), Weitergabe auf drei Wegen, Anzeige der Gerätebindung (Vermerk nach Nr. 4).
  Erste Typ-Module folgen mit dem Durchführungsrechtsakt zu ESSPASS.

## Standards

- **SD-JWT:** RFC 9901.
- **SD-JWT VC:** draft-ietf-oauth-sd-jwt-vc. Die Fassung stellt der Bau am IETF-Datatracker fest und trägt sie in die Registerzeile `sd-jwt-vc` ein.
- **Migration Object:** EUDI TS10 v1.2 vom 04.02.2026.
- **Architektur:** ARF v3.0.0, Annex 2, Topic 34.
- **Rechtsgrundlage:** Verordnung (EU) 2024/1183, Art. 5a Abs. 4.
- **Ausgabe:** Maschine (Original), PDF, QR.

## Konformität

```yaml
konformitaet:
  - aussage: >-
      Ein fremd ausgestellter SD-JWT VC ohne cnf wird verbatim als Original abgelegt, mit Herkunft und ohne Flachlegen in Felder;
      er bleibt byte-gleich über Speichern und Öffnen.
    zustand: offen
    herkunft: U2-ADR-533 Nr. 1 und 2 (12.12.2026)
  - aussage: >-
      Eine PID wird nicht abgelegt; die App nennt den Grund.
    zustand: offen
    herkunft: U2-ADR-533 Nr. 3 (12.12.2026)
  - aussage: >-
      Ein Nachweis ohne bekanntes Typ-Modul und ein mdoc ohne Leser kommen in den Posteingang und werden nicht verworfen.
    zustand: offen
    herkunft: U2-ADR-533 Nr. 2 und 5 (12.12.2026)
  - aussage: >-
      Ein gerätegebundener Nachweis wird verbatim verwahrt und trägt den Vermerk „An ein Gerät gebunden. Vorlegen nur aus der Wallet.“,
      auch im Export und in der Weitergabe.
    zustand: offen
    herkunft: U2-ADR-533 Nr. 4, entschieden 12.12.2026
  - aussage: >-
      Aus einem Migration Object nach TS10 werden nur NonDeviceBoundCredential-Einträge übernommen; das Passwort wird nicht gespeichert.
    zustand: offen
    herkunft: U2-ADR-533 Nr. 1 (12.12.2026)
  - aussage: >-
      Die Aussteller-Signatur wird nach dem Ablegen gegen den Ankersatz „Aussteller“ geprüft; ohne Anker bleibt der Nachweis verwahrt
      und steht als nicht geprüft.
    zustand: offen
    herkunft: U2-ADR-533 Nr. 6 (12.12.2026)
```
