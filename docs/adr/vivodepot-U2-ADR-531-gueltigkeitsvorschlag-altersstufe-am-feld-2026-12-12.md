# U2-ADR-531 — Gültigkeits-Vorschlag: Dauer und Altersstufe stehen am Feld, nicht im Kern

**Status:** Angenommen (12.12.2026)
**Status heute:** gilt — Belege im `konformitaet`-Block unten.
**Datum:** 2026-12-12
**Kategorie:** DATENMODELL, RECHTSRAUM
**Linie:** U2
**Bezug:** U2-ADR-314 (berichtigt) · U2-ADR-307 (Rechtsraum-Überlagerung für Fristen) · U2-ADR-504 (Rechtsraum als Modul) ·
U2-ADR-309 (zweiter Rechtsraum)

---

## Anlass

U2-ADR-314 ließ die deutsche Pass-Regel im Kern: zehn Jahre, bei Ausstellung unter 24 sechs Jahre
(`(alterBeiAusstellung < 24 ? 6 : 10) * 12` in `_ausweisGueltigkeitVorschlagWert`). Ein Modul konnte nur eine unbedingte Dauer
bringen. Damit stand Rechtsinhalt im Kern, und ein Rechtsraum mit einer Altersstufe (etwa die Schweiz: VAwG Art. 5, zehn Jahre,
für Minderjährige fünf) konnte nicht andocken.

## Entscheidung

1. `gueltigkeitVorschlag` an der Felddefinition und in der Rechtsraum-Überlagerung hat eine Form, nur aus Zahlen und Quelle:
   `{ ausFeld, monate, quelle }` oder mit Altersstufe `{ ausFeld, monate, altersgrenzeJahre, monateUnterGrenze, quelle }`.
   Ist die Person bei Ausstellung jünger als `altersgrenzeJahre`, gilt `monateUnterGrenze`, sonst `monate`.
2. Der Kern rechnet das Alter selbst, immer gegen `identity.birthDate`. Das Modul nennt kein Bezugsfeld für das Alter; damit gibt es
   keinen Lesezugriff eines Moduls über Bereiche hinweg und keine Bedingungssprache.
3. Grenze und Dauer darunter kommen nur zusammen. Eine halbe oder unsinnige Angabe wird verworfen und benannt
   (`(altersstufe)`). Fehlt bei einer Altersstufe das Geburtsdatum, gibt es keinen Vorschlag.
4. Die deutsche Regel steht im deutschen Bereich-Template für Mobilität am Feld `passportValidUntil`:
   `monate: 120, altersgrenzeJahre: 24, monateUnterGrenze: 72, quelle: "§ 5 Abs. 1 PassG"`. Die Liste `FELD_VORSCHLAG_REGELN`
   und die Regel `ausweisdauer` entfallen.
5. Der Anzeigetext des Vorschlags kommt aus derselben Regel. Eine Dauer, die keine ganzen Jahre ergibt, bekommt keinen Text.
6. Ein Bereich-Modul von außen trägt dieselbe Form; der Übersetzer der Feldmodelle (`_templateFeldZuModell`) übernimmt
   `monate`, `altersgrenzeJahre`, `monateUnterGrenze` und `quelle`, wenn sie den Typ tragen. Ob die Regel gilt, entscheidet die Prüfung aus Nr. 3.

## Berichtigung von U2-ADR-314

U2-ADR-314 entschied: „Die eingebaute deutsche Regel bleibt im Kern.“ Das gilt nicht mehr. Der übrige Inhalt von U2-ADR-314 gilt weiter:
Das Modul trägt die Zahl, der Kern rechnet, `quelle` ist Pflicht, die Überlagerung liest aus demselben Slot wie die Fristen.

## Was offen bleibt

- Der Fall des § 1 Abs. 3 PassG (zweiter Pass, sechs Jahre) ist nicht abgebildet.
- Der Personalausweis (§ 6 Abs. 1 und 3 PAuswG, gleiche Altersstufe) hat seit der Liste `idDocuments` keinen Vorschlag.
- Der Anzeigetext wird für `passportValidUntil` weiter über eine Feld-Kennung in `_fristHinweisFuerFeld` angestoßen.
- Der Slot `RECHTSRAUM_FRIST_UEBERLAGERUNG` wird im Produkt nicht aus dem Ab-Werk-Rechtsraum-Modul gesetzt (U2-ADR-307).

## Ausgabe

Keine Ausgabe ändert sich. Der Vorschlag ist ein Vorschlagswert im Eingabefeld; für Deutschland ergibt er dieselben Daten wie vorher.

```yaml
konformitaet:
  - aussage: >-
      Dauer und Altersstufe des Pass-Vorschlags kommen aus der Felddefinition im Bereich-Template, für jeden Rechtsraum gleich
      gerechnet; geprüft an einem erfundenen Rechtsraum, das Geburtsdatum kommt sektorübergreifend aus identity. Dass die deutschen
      Ergebnisse dieselben sind wie vorher (zehn Jahre, unter 24 sechs), prüft eine Probe am deutschen Bereich-Template, die mit
      dem Template im öffentlichen Zuschnitt zurückgehalten ist.
    zustand: erfuellt
    herkunft: U2-ADR-531 Nr. 1, 4 (12.12.2026)
    pruefung:
      - tests/rechtsraum-gueltigkeit-ueberlagerung.test.js "[Gültigkeit·aus der Felddefinition] Dauer und Altersstufe kommen aus der Felddefinition (erfundener Rechtsraum), nicht aus dem Kern"
      - tests/m1-gueltigkeit-ausweisdokumente.test.js "[M1] reisepass_gueltig: die Altersstufe am Feld rechnet mit dem Geburtsdatum aus identitaet (Cross-Sektor, erfundener Rechtsraum)"
  - aussage: >-
      Die Rechenfunktionen des Kerns tragen keine Dauer und keine Altersgrenze.
    zustand: erfuellt
    herkunft: U2-ADR-531 Nr. 1, 4 (12.12.2026)
    pruefung:
      - tests/rechtsraum-gueltigkeit-ueberlagerung.test.js "[Gültigkeit·Kern ohne Zahl] die Rechenfunktionen tragen keine Dauer und keine Altersgrenze"
  - aussage: >-
      Ein Rechtsraum-Modul bringt eine eigene Altersstufe; eine andere Grenze ändert das Ergebnis; eine halbe Angabe wird verworfen;
      ohne Geburtsdatum gibt es keinen Vorschlag.
    zustand: erfuellt
    herkunft: U2-ADR-531 Nr. 1–3 (12.12.2026)
    pruefung:
      - tests/rechtsraum-gueltigkeit-ueberlagerung.test.js "[Gültigkeit·Altersstufe·Überlagerung] ein Modul bringt eine eigene Altersstufe, der Kern rechnet sie"
      - tests/rechtsraum-gueltigkeit-ueberlagerung.test.js "[Gültigkeit·Altersstufe·Rot-Beweis] eine andere Grenze im Modul ändert das Ergebnis"
      - tests/rechtsraum-gueltigkeit-ueberlagerung.test.js "[Gültigkeit·Altersstufe·ROT] eine halbe oder unsinnige Altersstufe wird verworfen, der eingebaute Stand bleibt"
      - tests/rechtsraum-gueltigkeit-ueberlagerung.test.js "[Gültigkeit·Altersstufe·ROT] ohne Geburtsdatum gibt es bei einer Altersstufe keinen Vorschlag"
```
