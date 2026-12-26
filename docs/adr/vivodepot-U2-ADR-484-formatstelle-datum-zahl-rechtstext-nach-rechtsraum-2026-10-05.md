# U2-ADR-484: Eine Formatstelle für Datum und Zahl — die Regel des Produkts, im Rechtstext die des Rechtsraums, im Gerüst keine deutsche

**Status:** Angenommen (05.10.2026) — gebaut
**Datum:** 05.10.2026
**Kategorie:** SPRACHE, RECHTSRAUM, GERÜST
**Linie:** U2
**Bezug:** U2-ADR-337 (Regeln-Kopf des englischen Moduls) · A479 (Regeln in der Lese-App) · die Nachfolge-ADR zu U2-ADR-337 (Währung aus dem
Rechtsraum-Template; die Währung regelt allein sie) · Befund SPRACHREGELN-NICHT-ANGEWENDET
**Status heute:** gilt — Belege im `konformitaet`-Block unten.

## Frage

Ein Sprachmodul nennt in seinem Regeln-Kopf `datumsformat`, `dezimaltrenner` und `tausendertrenner`. Kern und Lese-App
prüften und speicherten sie, gelesen wurden sie nirgends: `_datumDeutsch`, `datumKurz` und ein halbes Dutzend lokaler
Formatierer setzten fest `TT.MM.JJJJ`, „ Uhr“ und deutsche Monatsnamen. Ein englisches Produkt zeigte deutsche Daten. Dazu
setzten mehrere Hinweistexte ein Datum roh als ISO ein. Offen war außerdem, welcher Regel ein Rechtstext folgt, wenn die
Oberfläche eine andere Sprache spricht als das Recht, nach dem das Dokument entsteht.

## Entscheidung

1. **Eine Formatstelle.** Jede Anzeige eines Datums, einer Uhrzeit oder einer Zahl läuft über `datumAnzeigen`,
   `datumAnzeigenAusDate`, `uhrzeitAnzeigen`, `zeitpunktAnzeigen` und `zahlAnzeigen`. Kern und Lese-App tragen sie wörtlich
   gleich. Ohne `Intl`: es entscheidet die Regel des Produkts, nicht das Gebietsschema des Browsers.
2. **Kein deutscher Rückfall im Gerüst.** Der eingebaute Satz ist für Datum und Trenner neutral: `JJJJ-MM-TT`, Punkt, kein
   Tausendertrenner. Die deutschen Werte trägt das deutsche Sprachmodul. Die Lese-App liest sie aus der Mitschrift der Datei;
   deren Texte nimmt sie weiter nicht an (reserviert), ihre Regeln schon. Ohne Regel gilt ISO.
3. **Wörter sind Text, keine Regel.** „Uhr“ und die Monatsnamen stehen im Sprachmodul (`uhrzeitAnzeige`, `monatName1` …
   `monatName12`). Fehlt der Text, steht die Uhrzeit allein bzw. die Monatszahl.
4. **Ein Rechtstext folgt seinem Rechtsraum.** Das Rechtsraum-Modul trägt optional `regeln.datumsformat`,
   `regeln.dezimaltrenner` und `regeln.tausendertrenner` (dieselben Werte wie im Sprachmodul). Personalien, Eingangsformeln,
   Füllwerte der Dokumentmodule, Fristen aus dem Recht des Rechtsraums und Vorlagen mit Rechtsraum setzen ihre Daten und Zahlen
   über `rechtstextDatumAnzeigen` bzw. `_wertTextMenschlich` mit `datumsRegeln`. Eine deutsche
   Vollmacht bleibt unter englischer Oberfläche `20.07.1999`, ein Betrag von tausend `1.000`. Die Regeln liegen im selben
   `regeln`-Objekt wie die Währung (U2-ADR-480) und werden an derselben Stelle geprüft (`_rechtsraumRegelnGrund`): eine
   unbekannte Regel oder ein Wert außerhalb der Liste weist das ganze Modul ab.
5. **Maschinenformate bleiben ISO.** Dateinamen, gespeicherte Kalendertage, FHIR/XML, PDF-Metadaten und `feldWertText` (geteilt
   mit den Export-Mappern) sind keine Anzeige und laufen nicht über die Formatstelle. Sie stehen namentlich in der Positivliste
   des Wächters.
6. **Das native Datumsfeld bleibt.** Es zeigt nach der Sprache des Browsers; keine Regel stellt es um. Direkt dahinter steht
   der Tag im Format des Produkts.

## Abgrenzung

- Die Währung ist nicht Gegenstand. Ort und Lesestelle der Währung regelt U2-ADR-480 (Währung aus dem Rechtsraum-Template).
  Beide Entscheidungen teilen am Rechtsraum-Modul ein `regeln`-Objekt mit einer Liste erlaubter Schlüssel
  (`_RR_REGELN_SCHLUESSEL`) und einem Prüfweg (Nachtrag 30.10.2026).
- `sprachkennung` und das statische `lang="de"` im Markup sind nicht Gegenstand.
- Ein ELSTER-Import schreibt seine Sammelnotiz mit festen deutschen Beschriftungen in die Daten. Das ist ein Import, keine
  Anzeige, und ein eigener Posten.

## Nachtrag 24.12.2026: Uhrzeit, Eingabefelder, Monat und Jahr

`datumsformat` bleibt die eine Regel. Dasselbe CLDR-Muster darf die Uhrzeit nennen, vor oder nach dem Datum: `H` oder `HH` mit `mm`, oder `h` oder `hh`
mit `mm` und `a`. Folge, Trennzeichen, 12 oder 24 Stunden und die Fuge zwischen Datum und Uhrzeit kommen daraus. Ein Muster ohne Uhrzeit bekommt die
neutrale nach ISO 8601 (`HH:mm`, nach einem Komma); die heutigen Module nennen keine, ihre Anzeigen bleiben zeichengleich.

- Die Wörter zur Tageshälfte sind Text (`uhrzeitVormittag`, `uhrzeitNachmittag`). Fehlt eines, steht die Uhrzeit mit 24 Stunden.
- Die drei Eingabefelder eines Datums stehen in der Folge des Musters. Gespeichert wird weiter ISO.
- Monat und Jahr in Worten folgen dem Muster (`julio de 2027`, `2027年7月`). `yyyy-MM-dd` ist eine Zahlenform und sagt darüber nichts: der Monat steht vorn.

## Folgen

- Wer ein Datum oder eine Zahl für Menschen baut, ruft die Formatstelle; der Wächter wird sonst rot. Wer ein Maschinenformat
  baut, trägt die Funktion mit Grund in die Positivliste ein.
- Ein neues Sprachmodul bringt seine Regeln mit, sonst zeigt das Produkt ISO. Ein neues Rechtsraum-Modul nennt sein
  Datumsformat und seine Trenner, sonst stehen Daten und Zahlen in seinen Rechtstexten neutral (ISO, Punkt, kein
  Tausendertrenner).
- Eine Datei ohne Mitschrift (älter als die Mitschrift) zeigt in der Lese-App ISO-Daten.

```yaml
konformitaet:
  - aussage: >-
      Kern und Lese-App setzen Datum und Zahl nach der Regel des Produkts, für jedes erlaubte Datumsformat und jeden Trenner;
      ohne Regel ISO; ein englisches Produkt zeigt TT/MM/JJJJ.
    zustand: erfuellt
    herkunft: U2-ADR-484 (05.10.2026)
    pruefung:
      - tests/sprachregeln-angewendet.test.js
  - aussage: >-
      Ein Rechtstext setzt Daten und Zahlen nach der Regel seines Rechtsraums, nicht der Oberfläche; ändert sich die Regel,
      folgt das Dokument; ohne Regel ISO. Ein unbekannter Regel-Schlüssel weist das Modul ab.
    zustand: erfuellt
    herkunft: U2-ADR-484 (05.10.2026)
    pruefung:
      - tests/sprachregeln-angewendet.test.js
  - aussage: >-
      Kein Anzeige-Datum, keine Anzeige-Zahl und kein Rechtstext-Datum an der Formatstelle vorbei; jedes native Datumsfeld
      trägt die Anzeige im Format des Produkts.
    zustand: erfuellt
    herkunft: U2-ADR-484 (05.10.2026)
    pruefung:
      - tests/sprachregeln-angewendet.test.js
  - aussage: >-
      Uhrzeit, Fuge zu einem Datum, Folge der drei Eingabefelder und „Monat Jahr“ kommen aus `datumsformat`; ein Modul mit Monat vorn und
      12 Stunden gilt ohne Eingriff in den Kern, gespeichert bleibt ISO.
    zustand: erfuellt
    herkunft: U2-ADR-484, Nachtrag (24.12.2026)
    pruefung:
      - tests/sprachregeln-angewendet.test.js
```
