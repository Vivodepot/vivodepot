# U2-ADR-530 — Geräte-Import: Strom-Leser, Messreihe im Format-Modul, Register messwerte

**Status:** Angenommen (05.12.2026)
**Status heute:** gilt — Belege im `konformitaet`-Block unten.
**Datum:** 2026-12-05
**Kategorie:** ARCHITEKTUR, DATENMODELL, STANDARDS
**Linie:** U2
**Bezug:** U2-ADR-465 (Format-Module: Vorgänger, dessen Modulart `format` hier um `messreihe` wächst) · U2-ADR-257 (Leser und
Schreiber `xml@1`) · U2-ADR-145 (ein Einlassweg für Module) · U2-ADR-529 (Einlesestelle und Posteingang) · U2-ADR-075
(Migrationskette) · U2-ADR-156 (Ausschnitt je Empfänger)

---

## Anlass

Uhren, Waagen, Blutdruckgeräte und Gesundheits-Apps geben ihre Messungen als Export heraus: ein ZIP mit einer XML-Datei oder eine
CSV-Datei. So ein Export ist oft Hunderte Megabyte groß und enthält über Jahre Millionen einzelner Messungen. Die Person soll diese
Werte in ihr Depot holen und von dort in einem Standard weitergeben können, ohne dass der Kern ein bestimmtes Gerät kennt.

Bisher las die Einlesestelle eine Datei ganz in den Speicher, bis zu einer festen Größe, und ein Format-Modul schrieb Felder in
genau einen Bereich. Für einen Geräte-Export passt beides nicht: er ist größer als diese Grenze, und eine Messreihe ist kein Feld
eines Bereichs.

Weg zum Nachsehen: `grep -n "U2-ADR-530" vivodepot.html`.

## Entscheidung

1. **Strom-Leser im Kern, allgemein.** `zip@1` liest das Verzeichnis eines ZIP (auch ZIP64) und entpackt einen Eintrag in
   Stücken (`zipVerzeichnisLesen`, `zipEintragLesen`), mit Grenzen gegen ZIP-Bomben, fremde Pfade, Überlappung und falsche
   Prüfsummen. `xml-strom@1` (`xmlStromLeser`) und `csv-strom@1` (`csvStromLeser`) lesen Stück für Stück und geben je Einheit
   (ein Element, eine Zeile) einen Rückruf. Ein DOCTYPE wird abgewiesen. Jeder Leser endet mit einem benannten Grund, nie mit
   einem Wurf. Die Register `FORMAT_LESER` und `STROM_LESER` stehen nebeneinander; der bisherige Weg bleibt unverändert.
2. **Messreihe im Format-Modul.** Ein Format-Modul mit `messreihe` beschreibt keinen Bereich, sondern Regeln: welche Einheit
   (`wenn`) welcher Messwert ist (`code` mit System und Code, `einheit` in UCUM), ob er einzeln bleibt (`art: einzel`) oder je
   Kalendertag zusammengefasst wird (`art: tag`, `tag: summe | mittel`), woher Wert, Beginn, Ende, Gerät und App kommen,
   gegebenenfalls mit `faktor`, `komponenten` (etwa systolisch und diastolisch) oder `dauer` mit `nurWerte`, und mit `label`, der
   Überschrift des Werts in der Sprache des Moduls. Dazu nennt das Modul
   den äußeren Leser (`leser`), den Eintrag im ZIP (`eintrag`, ein Name oder eine Liste), den inneren Leser (`innererLeser`), die
   Einheiten (`einheiten`) und woran die Datei an ihrer Wurzel erkannt wird (`erkennen` mit `#name`).
   Ein solches Modul nennt weder `sektor` noch `zuordnung` noch `quelle`; nennt es eines davon, wird es mit `messreihe-form`
   abgewiesen, nicht bereinigt. Die Prüfung steht für sich (`_formatMessreiheModulPruefen`), mit den Gründen `messreihe-form`,
   `messreihe-leser`, `messreihe-regel`. `docs/format-modul/format-modul-schema.json` beschreibt dieselbe Form.
3. **Kein Gerät im Kern.** Die Lesestelle und die Prüfung kennen kein Gerät, keine App und kein Exportformat. Alles
   Gerätespezifische steht im Modul.
4. **Einlesestelle.** `importAutoDatei` fragt vor der Größengrenze der Einlesestelle, ob ein Format-Modul mit `messreihe` die Datei
   trägt (`_einlesenStromWeg`). Ein Behälter-Modul kommt nur für ein ZIP in Frage, ein Modul ohne Behälter nur, wenn es die Wurzel
   erkennen kann. Passt keines, geht die Datei unverändert den bisherigen Weg. Passt eines, zeigt eine Vorschau Umfang, Zeitraum,
   Datei und die Arten, die das Modul nicht zuordnet; erst „Übernehmen“ schreibt ins Depot.
5. **Register `data.messwerte[]`.** Je Wert: `code`, `einheit`, `wert` oder `komponenten`, `beginn`, `ende`, `art`, bei Tageswerten
   `statistik` (Min, Max, Anzahl, Summe oder Mittel), `herkunft` (Zeitpunkt des Imports, Datei mit Name und SHA-256, Gerät, App).
   Aufnehmen hängt nur an, überschreibt nichts und erkennt einen schon vorhandenen Wert wieder (`messwerteAufnehmen`); ein zweiter
   Import derselben Datei ändert nichts. Über `MESSWERTE_MAX` wird nichts aufgenommen. Die Herkunft wird nur abgeschrieben; sie
   verleiht keinem Wert Vertrauen.
6. **Keine Bewertung.** Der Kern bewertet keinen Messwert: keine Schwelle, keine Ampel, kein Hinweis.
7. **Ausgaben.** Das Register wird in beiläufigen Ausgaben zurückgehalten, geht beim Umzug mit (Vollimport) und nie in den
   Ausschnitt eines Empfängers. An andere geht es als FHIR, PDF und QR (Nr. 8).
8. **Ausgabe im Standard, als PDF und als QR.** Die Messwerte gehen als HL7 FHIR R4 (4.0.1) `Bundle` (collection) aus Patient
   (nur Name und Geburtsdatum, nach Freigabe) und je Wert einer `Observation` heraus. Zusammengesetzt wird die Ausgabe nicht im
   Kern, sondern von einem Format-Modul mit Teil `ausgabe` (`tools/fhir-messwerte-ausgabe-modul.json`, ab Werk in jedem Rezept):
   Aufbau, Feldnamen und feste Werte des Bündels stehen dort als Vorlage, ebenso Kategorie und Profil je Code (`jeCode`, für die
   Codes der Vitalwerte nach FHIR R4, Observation, Abschnitt Vital Signs) sowie MIME-Typ und Endung. Code und Einheit stehen so,
   wie das Modul der Messreihe sie gesetzt hat: LOINC, Einheiten nach UCUM; das System der Einheiten nennt dieses Modul
   (`einheitSystem`). Der Kern legt die Angaben des Registers neutral bereit (Person, Werte, Geräte, Herkunft je Autor, Kennungen)
   und füllt die Vorlage (`messwerteAusgabe`, Motor `_vorlageFuellen`); er kennt kein Format, keinen Code, keine Kategorie, kein
   Profil und kein System einer Einheit. Ein anderes Ausgabe-Modul im Depot ergibt eine andere Form ohne Eingriff in den Kern; ohne
   Ausgabe-Modul gibt es diese Ausgabe nicht. (Berichtigt am 09.12.2026, zweimal: die erste Fassung legte die Liste der Vitalwerte
   und das System der Einheiten in den Kern; entschieden ist: Der Kern ist ohne Inhalte, und auch das
   Zusammensetzen der FHIR-Ausgabe geht als Format-Modul aus dem Kern.) Ein Tageswert steht mit `effectivePeriod`
   über den Kalendertag. Das PDF zeigt je Code einen Abschnitt mit der Überschrift aus dem Modul, alle Werte und eine Zeile zur
   Herkunft. Das Format steht als `fhir-messwerte` in der Registry der Formate; damit öffnet die Oberfläche Datei, PDF und Link mit
   QR-Code über die Abholseite wie bei jedem Format. Quellen: HL7 FHIR R4 4.0.1 (hl7.org/fhir/R4), LOINC (loinc.org), UCUM
   (ucum.org).
9. **Schema 110.** Die Stufe 109 → 110 legt nur das leere Register an und ändert keinen Wert. Ein älterer Kern öffnet ein Depot der
   Stufe 110 nur lesend.

10. **Ab Werk in den Rezepten Privat und Pro.** Format-Module, die ein Rezept einschaltet, setzt der Produktbau in die Region
   `AB_WERK_FORMATMODUL_QUELLEN` (im Gerüst leer). Sie gehören zum Produkt, nicht zum Depot, und gelten neben den Format-Modulen des
   Depots; ein Modul des Depots mit demselben `format` geht vor (`messreiheKanaele`). Alle vier Produkte schalten
   ihre Format-Module über eine Liste ein; Pro ist Privat plus Berufsmodule (Entscheid Pro nach E2, 05.12.2026). Ein Produkt ohne das Modul öffnet die Werte im Register unverändert.

Standards der Eingabe: ZIP nach PKWARE APPNOTE (mit ZIP64), XML 1.0 ohne DTD, CSV nach RFC 4180, Zeitstempel in ISO 8601.

## Folgen

- Ein Geräte-Export kommt ins Depot, ohne dass er als Ganzes entpackt im Speicher liegt.
- Eine neue Quelle (ein anderes Gerät, eine andere App) ist ein neues Modul, ohne Eingriff in den Kern.
- Die Migrationskette hat eine Stufe mehr; Vollimport, Vorschau-Übernahme und Empfänger-Sperre kennen den Schlüssel.

```yaml
konformitaet:
  - aussage: >-
      zip@1 liest ZIP und ZIP64 Byte für Byte, auch in Stücken; Bombe, fremder Pfad, Verschlüsselung, Überlappung, falsche
      Prüfsumme und kein ZIP enden mit einem benannten Grund.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 1 (05.12.2026)
    pruefung:
      - tests/format-leser-zip.test.js "[ZIP·Rundlauf] der gepackte Export"
      - tests/format-leser-zip.test.js "[ZIP·Rundlauf] ungepackt (stored) und in der ZIP64-Form"
      - tests/format-leser-zip.test.js "[ZIP·Strom]"
      - tests/format-leser-zip.test.js "[ZIP·Rot-Beweis·Bombe]"
      - tests/format-leser-zip.test.js "[ZIP·Rot-Beweis·Pfad]"
  - aussage: >-
      Die Strom-Leser ergeben dieselben Einheiten wie xml@1 und csv@1, bei jeder Stückgröße; DOCTYPE, Grenzen, kaputtes XML und
      falsche Kodierung enden mit einem benannten Grund.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 1 (05.12.2026)
    pruefung:
      - tests/format-leser-strom.test.js "[Strom·xml@1]"
      - tests/format-leser-strom.test.js "[Strom·CSV]"
      - tests/format-leser-strom.test.js "[Strom·Rot] DOCTYPE"
  - aussage: >-
      Ein Modul mit messreihe ist gültig und hat einen Kanal der Art messreihe; mit Bereich, unbekanntem Leser oder falscher
      Regel wird es benannt abgewiesen.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 2 (05.12.2026)
    pruefung:
      - tests/geraete-import-messreihe.test.js "[Messreihe·Modul]"
      - tests/geraete-import-messreihe.test.js "[Messreihe·Modul·Rot]"
  - aussage: >-
      Im Kern steht kein Name eines Geräts oder Exportformats aus dem Modul.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 3 (05.12.2026)
    pruefung:
      - tests/geraete-import-messreihe.test.js "[Messreihe·Kern allgemein]"
  - aussage: >-
      Die Einlesestelle gibt einen Export nach Modul in die Vorschau, auch über ihrer Größengrenze, und schreibt erst mit
      „Übernehmen“; ohne passendes Modul bleibt der bisherige Weg.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 4 (05.12.2026)
    pruefung:
      - tests/geraete-import-messreihe.test.js "[Messreihe·Lesestelle]"
      - tests/geraete-import-messreihe.test.js "[Messreihe·Lesestelle·Rot]"
  - aussage: >-
      Tageswerte und Einzelwerte stimmen mit der unabhängigen Nachrechnung überein; jeder Wert trägt seine Herkunft; ein Typ ohne
      Regel wird gezählt.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 2 und 5 (05.12.2026)
    pruefung:
      - tests/geraete-import-messreihe.test.js "[Messreihe·Tageswerte]"
      - tests/geraete-import-messreihe.test.js "[Messreihe·Herkunft]"
      - tests/geraete-import-messreihe.test.js "[Messreihe·Unbekannt]"
  - aussage: >-
      Das Register übersteht die verschlüsselte Rundreise, hängt nur an und ist idempotent; Einträge außerhalb der Form werden
      benannt abgewiesen.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 5 (05.12.2026)
    pruefung:
      - tests/messwerte-register.test.js "[Messwerte·Rundreise]"
      - tests/messwerte-register.test.js "[Messwerte·Kein Überschreiben]"
      - tests/messwerte-register.test.js "[Messwerte·Idempotent]"
      - tests/messwerte-register.test.js "[Messwerte·Form]"
      - tests/messwerte-register.test.js "[Messwerte·Herkunft ohne Vertrauen] Bereinigen"
  - aussage: >-
      Extreme Werte ergeben nur Werte, keine Schwelle und keine Ampel.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 6 (05.12.2026)
    pruefung:
      - tests/geraete-import-messreihe.test.js "[Messreihe·Keine Bewertung]"
  - aussage: >-
      Das Register wird in beiläufigen Ausgaben zurückgehalten, geht beim Umzug mit und nie zu einem Empfänger.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 7 (05.12.2026)
    pruefung:
      - tests/messwerte-register.test.js "[Messwerte·Zuschnitt]"
  - aussage: >-
      Die Messwerte gehen als FHIR R4 Observation mit Code und Einheit aus dem Register heraus; Vitalwerte mit Kategorie und
      Profil, Blutdruck mit zwei Komponenten; das PDF zeigt jeden Wert unter der Überschrift aus dem Modul; das Format steht mit
      eigenem PDF in der Registry und hat damit alle drei Wege.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 8 (05.12.2026)
    pruefung:
      - tests/messwerte-ausgabe.test.js "[Messwerte·FHIR] je Messwert"
      - tests/messwerte-ausgabe.test.js "[Messwerte·FHIR·Vitalwerte] Vitalwerte"
      - tests/messwerte-ausgabe.test.js "[Messwerte·PDF]"
      - tests/messwerte-ausgabe.test.js "[Messwerte·Drei Wege]"
  - aussage: >-
      Der Kern setzt die Ausgabe der Messwerte nicht zusammen: ein Format-Modul mit Teil `ausgabe` trägt Aufbau, Feldnamen, feste
      Werte und die Angaben je Code; ein anderes Modul ergibt ohne Eingriff in den Kern eine andere Form, ohne Modul gibt es keine.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 8 (Berichtigung 09.12.2026)
    pruefung:
      - tests/messwerte-kern-ohne-codes.test.js "[Messwerte·Kern ohne Inhalte]"
      - tests/messwerte-kern-ohne-codes.test.js "[Messwerte·Anderes Format]"
      - tests/messwerte-kern-ohne-codes.test.js "[Messwerte·Ohne Modul]"
  - aussage: >-
      Privat und Pro tragen das Modul ab Werk; ein Modul des Depots mit demselben Format geht vor; das Gerüst trägt keines.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 10 (05.12.2026)
    pruefung:
      - tests/geraete-import-messreihe.test.js "[Messreihe·Ab Werk]"
  - aussage: >-
      Die Stufe 109 → 110 legt nur das leere Register an; ein Kern auf 109 öffnet ein Depot der Stufe 110 nur lesend.
    zustand: erfuellt
    herkunft: U2-ADR-530 Nr. 9 (05.12.2026)
    pruefung:
      - tests/messwerte-register.test.js "[Messwerte·Migration]"
      - tests/messwerte-register.test.js "[Messwerte·Versionstor]"
```

## Nachtrag 22.12.2026: Auch die eingebauten Formate kommen über Regionen ab Werk

Zu Nr. 10: Neben den Modulen, die ein Rezept einschaltet, trägt jedes Rezept die Formate, die bisher im Kern standen, als Module
`formatEintrag` und `formatZuordnung` (U2-ADR-146, Nachtrag 22.12.2026). Sie stehen in eigenen Regionen, die in der Kern-Quelle leer sind.

## Nachtrag 24.12.2026: Die Strom-Leser als Formatdateien

`xml-strom@1` und `csv-strom@1` stehen seither in `formats/xml-stream.js` und `formats/csv.js` (U2-ADR-146, Nachtrag 24.12.2026). Grenzen, ZIP und die
Zuordnung der Messwerte bleiben im Kern.
