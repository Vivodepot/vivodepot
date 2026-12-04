# U2-ADR-517 · Der Bereich „Vermögen und Einkommen“ wird aufgelöst, seine Felder ziehen um

**Status:** Akzeptiert (31.10.2026). Schemastufe 107 (Nachtrag 30.11.2026); der Umzug selbst läuft ohne Versions-Tor,
wie U2-ADR-479.
**Datum:** 31.10.2026
**Kategorie:** DATENMODELL
**Status heute:** gilt
**Betrifft:** `vivodepot.html` (`BEREICH_IDS_EINGEBAUT`, `BEREICH_CLUSTER_ZUORDNUNG`, `FELD_UMZUEGE`, `_feldUmzuegeAnwenden`),
`vivodepot-lesen.html` (Feld-Umzug beim Lesen), die Bereichsvorlagen Wohnen, Finanzen und die entfallende Vorlage
„Vermögen und Einkommen“, `tools/lib/vier-produkte.js`, der Auszug zur Beratungshilfe (`zugang-zum-recht`), der
Lebenslagen-Katalog, Textsatz DE/EN.
**Bezug:** U2-ADR-479 (Feld-Umzug zwischen Bereichen), U2-ADR-326 (Heimat des Beratungshilfe-Auszugs, Nachtrag vom
31.10.2026), U2-ADR-320 (eingefrorener Bestand), U2-ADR-050 und U2-ADR-187 (Auffangnetz für verwaiste Bereiche).

## Frage

Der eingebaute Bereich `assets` („Vermögen und Einkommen“) trägt einen Abschnitt mit elf Feldern zu Haushalt, Wohnkosten
und Einkommen. Sie stammen aus dem Antrag auf Beratungshilfe (U2-ADR-326). Der Name führt in die Irre: Das Vermögen steht in
Finanzen. Wer Wohnkosten sucht, sucht sie unter Wohnen, wer Einkommensarten sucht, unter Finanzen.

Eine Prüfung der Felder zeigt, dass keines davon in Finanzen oder Wohnen gleich vorkommt:
- Fünf haben dort gar kein Gegenstück: Wohnsituation, Wohnungsgröße, Personenzahl, eigener Anteil an den Wohnkosten,
  Einkommen weiterer Personen.
- Inhaltlich gleich ist nur das eigene Netto-Einkommen. Es steht in Bildung (`education.netMonthlyIncome`), und Finanzen
  zeigt es als Lese-Zeile.

Ein Streichen des Bereichs würde darum Angaben verlieren.

## Entscheidung

1. **Der Bereich `assets` entfällt; keines seiner elf Felder wird gestrichen.** Die Feld-ids bleiben.
   - In Wohnen, Abschnitt „Haushalt“: Wohnsituation, Wohnungsgröße, Personenzahl in der Wohnung, Wohnkosten gesamt, eigener
     Anteil und allein getragen.
   - In Finanzen, Abschnitt „Einkommen und Belastungen“: weitere Einkommensarten, Einkommen weiterer Personen im Haushalt,
     monatliche Belastungen, Unterhaltsverpflichtungen.
   - Abschnitt, Reihenfolge und Feldgruppen gestaltet die Oberfläche nach dem Bereichsgerüst; die Zuordnung zum Bereich
     steht fest.
2. **Das eigene Netto-Einkommen wird mit `education.netMonthlyIncome` zusammengeführt** (ein Wert an einem Ort).
3. **Der Umzug ist ein Feld-Umzug nach U2-ADR-479** (`FELD_UMZUEGE`, je Feld ein Eintrag). Mitgezogen werden:
   - der Wert;
   - die Nebenablagen (Sensibel-Marke, Gültigkeit, Urheberschaft);
   - die Kennungen in Zusammenstellungen, Anfragen und Blatt-Feldern;
   - der Umfang der Empfängerkreise.

   Ein Kreis, der „Vermögen und Einkommen“ freigab, sieht danach genau diese Felder an ihrem neuen Ort, nicht mehr.
   - Er bekommt dafür keinen ganzen Zielbereich. Der Baustein bleibt mit seinem Namen im Kreis und gibt die Stellen frei,
     an die beim Umzug ein Wert zog (`umzugFreigabe` am Kreis). Ein aufgelöster Bereich steht in `BEREICHE_AUFGELOEST`.
   - Gegenrichtung: ein Kreis, der Wohnen, Finanzen oder Bildung freigab, sah die Werte aus „Vermögen und Einkommen“
     vorher nicht und sieht sie danach nicht (`bereichOhne` am Kreis). Ein später angelegter Kreis sieht, was dann im
     Bereich steht.
4. **Konfliktregel mit Ausweichstelle.** Bisher blieb bei einem gefüllten Ziel die Quelle stehen (U2-ADR-479). Weil es den
   Quellbereich danach nicht mehr gibt, landete ein solcher Wert im Auffangnetz `bereicheVerwaist`: nicht gelöscht, aber
   unsichtbar. Darum trägt ein Umzugs-Eintrag jetzt wahlweise eine Ausweichstelle.
   - Für das Netto-Einkommen ist sie das Feld „Netto-Einkommen (aus früherer Angabe)“ in Finanzen, das nur erscheint,
     wenn es einen Wert hat.
   - Ist das Ziel leer, zieht der Wert ans Ziel. Ist es gleich, entfällt die Quelle. Ist es anders, bleibt das Ziel, und
     der alte Wert steht an der Ausweichstelle.
   - Einträge ohne Ausweichstelle verhalten sich wie bisher.
5. **Die Lese-App zieht beim Lesen auf demselben Weg um**; der Umzugs-Block steht byte-gleich in Kern und Lese-App.
6. **Der Auszug zur Beratungshilfe** liest seine Felder unter den neuen Kennungen und hat seine Heimat im Abschnitt
   „Haushalt“ in Wohnen (Nachtrag an U2-ADR-326).
7. **Ablagen, die nur den Bereich nennen, ziehen an einen Zielbereich** (Nachtrag 08.11.2026). Zielbereich ist der Bereich,
   in den die meisten Felder ziehen, für `assets` Wohnen.
   - Ein Dokument zieht an den Bereich seines Leitfelds, wenn das Leitfeld umzieht, sonst an den Zielbereich; seine
     Feldverweise und das Leitfeld ziehen mit ihrem Feld.
   - Eigene Felder, importierte Vorlagen und Mappe-Dateien ziehen an den Zielbereich; im Bereichssatz steht der Zielbereich und jeder Bereich, in dem danach ein umgezogener Wert steht; leere Hüllen des aufgelösten Bereichs entfallen auch in den Nebenablagen.
   - Bleibt ein Wert im Konflikt ohne Ausweichstelle stehen, bleibt auch jeder Verweis auf genau dieses Feld (Befund Z04-VERWEISE-ASSETS).
   - Der Identitäts-Schnappschuss des aufgelösten Bereichs entfällt; ein eingebauter Bereich trägt keinen.
   - Für Kreise gilt Punkt 3 auch für Dokumente und Mappe-Dateien.
8. **Jeder Weg herein zieht um** (Nachtrag 08.11.2026): ein Voll-Export mit derselben Schemanummer, eine Anfrage eines
   älteren Kerns (`assets.homeSize` wird als `housing.homeSize` gesucht), mitgeführte Texte mit alten Kennungen und
   Depot-Kopien von Situationsmodulen. Der Umzug ist idempotent.
9. **Schemastufe 107** (Nachtrag 30.11.2026): Der Umzug läuft als Stufe 106 → 107 über dieselbe Tabelle `FELD_UMZUEGE`. Mit 107
   öffnet ein älterer Kern die Datei nur lesend und schreibt den alten Bereich nicht zurück. Der frühere Satz in Punkt 8,
   „Eine Schemastufe gibt es nicht“, gilt damit nicht mehr; die Idempotenz bleibt. Probe: `tests/z04-assets-aufloesen-kein-verlust.test.js`
   [Z04·Schema 107].

## Was diese Entscheidung nicht leistet

- Die Personenzahl wird nicht aus „Meine Menschen“ abgeleitet. Dort stehen auch Menschen, die nicht im Haushalt leben.
- Unterhaltsverpflichtungen bleiben ein Freitext neben der strukturierten Liste in „Meine Menschen“; eine Zusammenführung
  wäre eine Umdeutung des Eingetragenen.
- Eine Antwort trägt die heutige Kennung. Ein älterer Kern, der sie liest, kennt `housing.homeSize` nicht; das ist derselbe
  Fall wie bei jedem Feld-Umzug (U2-ADR-479).
- Studio und der Nachweis-Aussteller führen `assets` weiter im Bereichs-Schema, damit ältere Nachweise lesbar bleiben.

```yaml
konformitaet:
  - aussage: >-
      Der Bereich assets ist kein eingebauter Bereich mehr; jeder seiner elf Werte steht nach dem Normalisieren
      unverändert an einem sichtbaren Zielfeld, nichts liegt in bereicheVerwaist.
    zustand: erfuellt
    herkunft: Entscheidung vom 31.10.2026
    pruefung:
      - tests/z04-assets-aufloesen-kein-verlust.test.js
        "[Z04] kein Verlust beim Auflösen von assets: jeder Wert steht danach unverändert an seinem sichtbaren Zielort"
  - aussage: >-
      Kein Empfängerkreis sieht nach dem Umzug mehr oder weniger als vorher: der Kreis des aufgelösten Bereichs sieht genau die
      Zielstellen seiner Werte, ein Kreis eines Zielbereichs die umgezogenen Werte und Dokumente nicht.
    zustand: erfuellt
    herkunft: Nachtrag vom 08.11.2026
    pruefung:
      - tests/z04-assets-kreise-freigabe.test.js
        "[Z04·Kreis] ein Kreis des Zielbereichs sieht nach dem Umzug, was er vorher sah — nicht mehr"
      - tests/z04-assets-wege.test.js
        "[Z04·Weg 13·Kreis] verschobene Dokumente: der assets-Kreis sieht sie weiter, Wohnen und Finanzen sehen sie nicht"
```
