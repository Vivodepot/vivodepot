# U2-ADR-156-Nachtrag — Dokumentarten je Blatt: das Blatt nennt, welche Vorsorgedokumente es trägt

**Status:** Angenommen (25.12.2026, vor dem Bau)
**Datum:** 2026-12-25
**Bezug:** U2-ADR-156 §2 (der Umfang eines Bausteins ist der Blattschnitt) und §3 (der weite Baustein bleibt weit), U2-ADR-435 (die Blätter
für Angehörige sind Vorlage, nicht Gerüst), Nachtrag Private Kontakte vom 22.12.2026
**Linie:** U2

**Status heute:** gilt im Kern und auf den Blättern ab Werk. Notfall und Pflege nennen ihre Arten in ihrer Vorlage; Testament und Erbvertrag gehören nicht dazu.

---

## Anlass

Ein Blatt, das auf die Liste der Vorsorgedokumente zeigt, gab sie als Ganzes in Datei, QR-Code und Fach des Empfängerkreises. So gingen auch
Testament und Erbvertrag mit, obwohl der Hinweis am Baustein sie nicht nennt (Befund KREIS-TESTAMENT-OHNE-NENNUNG, HOCH). §3 sagt für enge
Bausteine: Bei einem lebenden Menschen ist Zuviel der schlimmere Fehler.

Weg zum Nachsehen: `grep -n "function _rowsOfKinds" vivodepot.html`.

## Entscheidung

1. **Das Blatt nennt die Arten.** Ein Eintrag kann mit `arten` festlegen, welche Dokumentarten er trägt. Der Kern vergleicht nur, er kennt keine
   Art. Eine neue Sprach- oder Rechtsraum-Fassung legt ihre Arten in ihrer Vorlage fest.
2. **Ohne `arten` trägt das Blatt jede Zeile**, wie bisher. Eine falsche Angabe verwirft das Blatt, sie macht es nie weiter.
3. **Die abgeleitete Zeile** `instrument:<art>` bringt nur Zeilen ihrer eigenen Art mit.
4. **Mehrere Bausteine:** Es gilt die Vereinigung. Der weite Baustein bleibt weit.
5. **Eine Zeile ohne bekannte Art** geht nicht mit, wenn das Blatt Arten nennt.
6. **Eine Regel für alle Wege:** Datei, QR-Code, Fach und das Blatt am Bildschirm.

```yaml
konformitaet:
  - aussage: >-
      Nennt ein Blatt Dokumentarten, tragen Datei, QR-Code und Fach nur Zeilen dieser Arten; ohne Angabe trägt das Blatt jede Zeile, und eine
      falsche Angabe verwirft das Blatt.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Dokumentarten je Blatt (25.12.2026)
    pruefung:
      - tests/kreis-arten-je-blatt.test.js "[Kreis·Arten] ein Blatt mit Dokumentarten trägt nur deren Zeilen, in der Reihenfolge des Depots; eine Zeile ohne Art geht nicht mit"
      - tests/kreis-arten-je-blatt.test.js "[Kreis·Arten] ohne Dokumentarten trägt das Blatt jede Zeile wie bisher"
      - tests/kreis-arten-je-blatt.test.js "[Kreis·Arten] die Zeile „gibt es dieses Dokument?“ bringt nur Zeilen ihrer Art mit"
      - tests/kreis-arten-je-blatt.test.js "[Kreis·Arten] zwei Bausteine: es gilt die Vereinigung, gleich in welcher Folge"
      - tests/kreis-arten-je-blatt.test.js "[Kreis·Arten·Fach] das Fach öffnet genau die Zeilen des Blatts, auch wenn ein Testament im Depot steht; die Inhaberin liest alle"
      - tests/kreis-arten-je-blatt.test.js "[Kreis·Arten·Prüfer] eine falsche Angabe verwirft das Blatt, statt es weit zu machen"
  - aussage: >-
      Kein enger Baustein der Blätter ab Werk gibt ein Testament oder einen Erbvertrag mit, in Datei, QR-Code und Fach; der weite Baustein trägt beide.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag Dokumentarten je Blatt (25.12.2026)
    pruefung:
      - tests/kreis-testament-ab-werk.test.js "[Kreis·Testament·Klasse] privat-de: kein enger Baustein gibt Testament oder Erbvertrag mit"
      - tests/kreis-testament-ab-werk.test.js "[Kreis·Testament·Klasse] privat-en: kein enger Baustein gibt Testament oder Erbvertrag mit"
      - tests/kreis-testament-ab-werk.test.js "[Kreis·Testament·Fach] das Fach für Notfall trägt Patientenverfügung und Vollmacht, kein Testament"
```
