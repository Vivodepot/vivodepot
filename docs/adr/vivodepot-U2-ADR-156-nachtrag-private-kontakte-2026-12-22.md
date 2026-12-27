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

Ein Fach öffnet ganze Einheiten. Drei Listen trägt der Zuschnitt meist gekürzt: Personen, Institutionen und Vorsorgedokumente. Seit dem
23.12.2026 stehen sie in eigenen Einheiten (`COMPARTMENT_LISTS`), mit denselben Zeilen und Angaben wie in der Datei für den Kreis. Ein
privater Kontakt fehlt dort, die übrigen stehen darin. Ist eine private Person bevollmächtigt, nennt das Fach nur „Privat“, ohne Kennung.
Jede andere Einheit, die der Zuschnitt enger trägt, öffnet das Fach weiter nicht.

Je Eintrag der Tabelle hinter Platz 0 und je Liste steht immer genau eine solche Einheit, auch für Attrappen und abgelaufene Fächer, alle
gleich lang. Die Datei verrät damit nicht, wie viele Kreise ein Fach haben. Im Verzeichnis der Inhaberin stehen diese Einheiten nicht: Sie
liest und speichert die volle Liste.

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
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Fach] ein enges Fach öffnet die volle Personenliste nur ohne privaten Kontakt, sonst eine eigene ohne ihn"
      - tests/fach-eigene-listen.test.js "[Fach·Eigene Listen·Klasse] jeder enge Baustein: das Fach trägt genau die drei Listen der Datei für den Kreis"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Doppelrolle] Notfallkontakt und bevollmächtigt: der Kontakt geht mit, die Vollmacht nennt ihn nirgends"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Verweis] eine nachgezogene Bankvollmacht bringt keine private Person mit"
      - tests/empfaenger-privater-kontakt.test.js "[Kreis·Privat·Anzeige] der Kasten „Nicht mitgeschickt“ nennt der Inhaberin die zurückgehaltenen Kontakte, der weite Kreis nicht"
```
