# U2-ADR-156-Nachtrag — kein Verweis ohne Datei, Dokument-Datensätze im Fach

**Status:** Angenommen (23.12.2026, vor dem Bau)
**Datum:** 2026-12-23
**Bezug:** U2-ADR-156 (Empfängerkreise), U2-ADR-156-Nachtrag Dokumente im Bereich (21.10.2026), U2-ADR-156-Nachtrag private Kontakte
(22.12.2026, eigene Listen des Fachs), U2-ADR-520 (nur Chiffrat nach außen), U2-ADR-013 (`ref:mappe`)
**Linie:** U2

**Status heute:** gilt. Gebaut für die Datei eines Kreises, das PDF, den QR-Code und das Fach. Die Dateien selbst kommen im Fach nur an, wenn der
Kreis alle Dateien des Depots sieht. Die Belege stehen im `konformitaet`-Block.

---

## Anlass

Der Zuschnitt eines engen Kreises hielt eine geschützte Datei zurück und ließ den Verweis darauf stehen. Der Empfänger las „nicht
hinterlegt“, obwohl etwas hinterlegt war, und die Übersicht vor dem Export nannte die Datei nicht. Im Fach fehlte außerdem jeder
Dokument-Datensatz, sobald das Depot einen weiteren enthielt, und Verweise zeigten dort auf Dateien, die das Fach nicht öffnet.

## Entscheidung

1. **Ein Verweis auf eine Datei, die nicht mitkommt, fällt beim engen Kreis weg.** Das gilt am Ausgang des Zuschnitts für Datei, PDF
   und QR-Code; für das Fach gilt Punkt 5. Die Angabe daneben bleibt, ein Dokument-Datensatz behält seinen Namen. Damit ist der Satz „Der Verweis bleibt stehen und zeigt beim
   Empfänger ‚nicht hinterlegt‘“ aus Punkt 5 des Nachtrags vom 21.10.2026 aufgehoben. Eine geschützte Datei geht weiter nur mit dem weiten
   Baustein hinaus.
2. **Die Inhaberin sieht jede zurückgehaltene geschützte Datei** im Kasten „Nicht mitgeschickt“ mit Namen, bevor sie exportiert.
3. **Geändert wird nur die Kopie.** Kommt die Datei des Kreises zurück und wird mit dem Depot zusammengeführt, bleiben dort Verweise und Dateien.
4. **Dokument-Datensätze stehen im Fach in einer eigenen Einheit,** wie Personen, Institutionen und Vorsorgedokumente. Zahl und Länge
   der Einheiten hängen nicht davon ab, ob es Kreise gibt.
5. **Verweise im Fach:** Die Dateien stehen in einer einzigen Einheit. Sieht der Kreis nicht alle, kommt im Fach keine an, und der Verweis
   fällt auch dort weg: in den eigenen Listen des Fachs und in einem Feld, das selbst der Verweis ist. **Ausnahme für alle Dateien, auch
   geschützte:** Eine Angabe ohne eigene Einheit, die einen Verweis enthält (Liste oder Objekt), behält ihn, weil sie sonst im Fach ganz
   fehlte. Hinaus geht damit nur die Kennung der Datei; ihr Name und ihr Inhalt bleiben zurück. Beim Empfänger sieht das nach einer
   fehlenden Datei aus. Die Ausnahme ist befristet: Sie endet, sobald die Dateien im Fach ankommen.
6. **Die Inhaberin erfährt es.** Solange das Fach die Dateien eines Kreises nicht öffnet, steht beim Einrichten des Passworts und danach
   beim Kreis ein Hinweis auf „Datei erzeugen“. Die erzeugte Datei trägt jede Datei, die der Kreis sehen darf, und keine geschützte.

## Was offen ist

**Die Dateien im Fach.** Sie brauchen einen eigenen Aufbau in der Datei und werden gesondert gebaut.

```yaml
konformitaet:
  - aussage: >-
      In der Datei eines engen Kreises steht kein Verweis auf eine Datei, die nicht mitkommt; die Angabe daneben bleibt. Im Fach gilt das
      für die eigenen Listen und für Felder, die selbst der Verweis sind.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag kein Verweis ohne Datei (23.12.2026)
    pruefung:
      - tests/fach-angehaengte-dokumente.test.js "[Verweis·Ohne-Datei·Klasse] in Datei und Fach steht kein Verweis auf eine Datei, die nicht mitkommt"
      - tests/fach-angehaengte-dokumente.test.js "[Verweis·Ohne-Datei] die Angabe neben dem Verweis bleibt"
  - aussage: >-
      Eine Angabe ohne eigene Einheit, die einen Dateiverweis enthält, steht ganz im Fach, auch wenn die Datei geschützt ist; Name und Inhalt
      der geschützten Datei kommen nicht an.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag kein Verweis ohne Datei (23.12.2026)
    pruefung:
      - tests/fach-angehaengte-dokumente.test.js "[Fach·Ohne eigene Einheit] eine Angabe mit einem Dateiverweis darin steht ganz im Fach, auch wenn die Datei geschützt ist"
  - aussage: >-
      Der Kasten „Nicht mitgeschickt“ nennt jede geschützte Datei, die der Zuschnitt zurückhält.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag kein Verweis ohne Datei (23.12.2026)
    pruefung:
      - tests/fach-angehaengte-dokumente.test.js "[Fach·Dokumente] eine geschützte Datei kommt in keinem engen Kreis an, und die Übersicht vor dem Export nennt sie"
  - aussage: >-
      Der Hinweis auf „Datei erzeugen“ steht genau dann beim Kreis, wenn sein Passwort eine Datei nicht öffnet, die er sehen darf.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag kein Verweis ohne Datei (23.12.2026)
    pruefung:
      - tests/fach-angehaengte-dokumente.test.js "[Fach·Hinweis·Klasse] der Hinweis steht genau dann, wenn das Fach eine Datei nicht öffnet, die in der Datei für den Kreis steht"
  - aussage: >-
      Kommt die Datei eines Kreises zurück, behält das Depot der Inhaberin jeden Verweis und jede Datei.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag kein Verweis ohne Datei (23.12.2026)
    pruefung:
      - tests/fach-angehaengte-dokumente.test.js "[Rückweg] kommt die Datei des Kreises zur Inhaberin zurück, behält ihr Depot jeden Verweis und jede Datei"
  - aussage: >-
      Das Fach trägt dieselben Dokument-Datensätze wie die Datei für den Kreis.
    zustand: erfuellt
    herkunft: U2-ADR-156-Nachtrag kein Verweis ohne Datei (23.12.2026)
    pruefung:
      - tests/fach-angehaengte-dokumente.test.js "[Fach·Dokumente·Klasse] jeder enge Baustein: das Fach trägt dieselben Dokument-Datensätze wie die Datei für den Kreis"
```
