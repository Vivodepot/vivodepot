# U2-ADR-156-Nachtrag — Private Kontakte: kein enger Baustein, der weite bleibt weit

**Status:** Angenommen (22.12.2026, vor dem Bau)
**Datum:** 2026-12-22
**Bezug:** U2-ADR-156 §3 (der weite Baustein bleibt weit), Nachtrag Sensibel-Filter vom 07.10.2026, U2-ADR-466 (eine private Person
erscheint nur mit ihrer Rolle)
**Linie:** U2

**Status heute:** gilt. Die Belege stehen im `konformitaet`-Block unten.

---

## Anlass

Ein Eintrag der Personenliste mit dem Haken „Privat“ ging mit Namen und Telefonnummer in den Zuschnitt eines Empfängerkreises
(Befund PRIVATER-KONTAKT-IM-EMPFAENGERKREIS, HOCH). Keine Entscheidung sagte bisher, was der Haken im Kreis bedeutet.

Weg zum Nachsehen: `grep -n "function _privateKontakteZurueckhalten" vivodepot.html`.

## Entscheidung

1. **Jeder enge Baustein** gibt einen privaten Kontakt der Personenliste nicht mit. Das gilt für Datei, Code, PDF und Fach.
2. **Selbst Eingetragenes bleibt.** Wen die Person in einem Bereich einträgt, etwa als Notfallkontakt, den hat sie dort angegeben.
3. **Bevollmächtigte** mit dem Haken „Privat“ erscheinen nur mit ihrer Rolle. An der Stelle des Namens steht „Privat“, die
   Erreichbarkeit fehlt, Zahl und Reihenfolge bleiben. Das gilt für jede Person in einer Liste, die Bevollmächtigte führt, auch wenn
   ein Verweis aus einem anderen Bereich (Bankvollmacht) die Zeile nachzieht. In Datei, Code und PDF steht dort keine Kennung der Person.
4. **Der weite Baustein** nimmt nach §3 alle Menschen mit, auch private. Enger machen ihn nur Ausnahmen des Kreises; der Dialog
   bietet sie für diesen Baustein nicht an.
5. **Die Person sieht es vor dem Weitergeben.** Der Kasten „Nicht mitgeschickt“ nennt ihr die zurückgehaltenen Kontakte.

## Folge im Fach

Ein Fach öffnet ganze Einheiten. Steht ein privater Kontakt in der Personenliste, öffnet ein enges Fach die Liste nicht, wie bei jeder
Einheit, die der Zuschnitt enger trägt. Ist eine private Person zugleich Notfallkontakt und bevollmächtigt, öffnet das Fach die
Personenliste, aber nicht die Liste der Vollmachten: Sonst nennte es die Rolle mit dem Namen. Ist sie nur bevollmächtigt, bleibt im Fach der Verweis mit seiner
Kennung, ohne Name. Die eigene Datei für den Empfänger trägt die übrigen Kontakte weiter.

```yaml
konformitaet:
  - aussage: >-
      Kein enger Baustein gibt einen privaten Kontakt der Personenliste mit, in Datei, Code, PDF und Fach; selbst Eingetragenes
      bleibt, Bevollmächtigte erscheinen nur mit ihrer Rolle, der weite Baustein trägt alle Menschen.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Private Kontakte (22.12.2026)
    pruefung:
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Klasse] kein enger Baustein gibt einen privaten Kontakt der Personenliste mit, in Datei, Code und PDF"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat] der weite Baustein nimmt alle Menschen mit, auch private"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat] selbst Eingetragenes bleibt: der Notfallkontakt geht mit, auch wenn er in der Liste privat ist"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat] Bevollmächtigte: die private Person steht nur mit ihrer Rolle da, Zahl und Reihenfolge bleiben"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Fach] die Personenliste öffnet ein enges Fach nur, wenn kein privater Kontakt darin steht"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Doppelrolle] Notfallkontakt und bevollmächtigt: der Kontakt geht mit, die Vollmacht nennt ihn nirgends"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Verweis] eine nachgezogene Bankvollmacht bringt keine private Person mit"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Anzeige] der Kasten „Nicht mitgeschickt“ nennt der Inhaberin die zurückgehaltenen Kontakte, der weite Kreis nicht"
```
