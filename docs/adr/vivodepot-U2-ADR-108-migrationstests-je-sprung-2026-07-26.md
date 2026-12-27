# U2-ADR-108: Je Schema-Sprung eine Probe — und der nächste Bump bringt seine mit

**Status:** Angenommen
**Datum:** 26.07.2026
**Kategorie:** PRÜF-ARCHITEKTUR, DATENMODELL
**Linie:** U2
**U2-Bezug:** U2-ADR-100 §8 (migrationsfreies Fenster) · U2-ADR-099 (Prüfstand) ·
U2-ADR-104 (Schema 41) · U2-ADR-106 (kein Verweis ohne Ziel)
**Anker:** Bilanz-Posten 8 („10 von 17 Migrations-Sprüngen ohne Test", Rang 1, L) — mit Schema 41
sind es achtzehn
**Status heute:** gilt — Beleg `tests/migration-stufen.test.js`, `tests/schema-governance-guard.test.js`.

---

## Kontext

Die Kette **24 → 41** ist achtzehn Stufen lang und lückenlos. Geprüft war die Minderzahl: ein Depot
migrierte über zehn Stufen, **ohne dass eine Probe den Weg belegte**. Ein Migrationsfehler wäre
erst am Gerät aufgefallen — an fremden Daten, nach dem Schließen des Fensters.

Achtzehn einzeln geschriebene Tests hätten das Symptom behandelt: achtzehnmal dasselbe Gerüst, und
die neunzehnte Stufe wieder teuer.

## Entscheidung

**1 — Eine Registry statt achtzehn Tests.** `tests/fixtures/migrations-stufen.js` trägt je Sprung
einen Eintrag: was die Stufe verspricht, ein konstruiertes Alt-Depot, und zwei Prädikate.

**2 — Die gekoppelte Kontrolle steckt in der Form**, nicht in einem Zusatz-Test je Stufe. Jeder
Eintrag nennt `vorher` **und** `nachher`. Auf dem Alt-Depot muss `vorher` **wahr** und `nachher`
**falsch** sein — nach der Migration umgekehrt. **Fiele eine Stufe aus, wäre der Zustand danach
derselbe wie davor, und die Probe würde rot.** Das ist keine Behauptung: ein eigener Wächter prüft
für **jede** Stufe, dass der Alt-Zustand wirklich vorliegt und der Zielzustand vorher noch **nicht**
galt. Ein Fixture, das den Zielzustand schon mitbringt, wäre vakuum-grün und fällt auf.

**3 — Die Governance liegt im bestehenden Wächter**, nicht in einer zweiten Datei daneben.
`schema-governance-guard.test.js` trägt schon Lückenlosigkeit, Monotonie, Durchlauf und Idempotenz;
die Forderung „kein Sprung ohne Eintrag" gehört dorthin. Die Kette wird aus der **Quelle** gelesen,
nicht aus einer gepflegten Liste — eine Liste könnte veralten, ohne dass es auffällt, und genau das
war der behobene Zustand.

**4 — Die Verwaisungsregel je Stufe**, als **Erweiterung** von
`migration-keine-neuen-waisen.test.js`. Dieselbe Regel läuft jetzt über **jedes** Registry-Fixture:
jeder Blatt-String, der vor der Migration im Depot stand, ist danach irgendwo wiederzufinden.
„Irgendwo" ist Absicht — Werte **dürfen** wandern (genau das tun die Listen-Umbauten), sie dürfen
nur nicht verschwinden.

## Konsequenzen — die Bilanz, benannt statt geglättet

| Klasse | Anzahl |
|---|---|
| mit eigener Probe | **15** |
| über eine eigene Testdatei (`geprueftIn`) | **2** (Stufen 40, 41) |
| **überflüssig, gemessen und als Probe gepinnt** | **1** (Stufe 28) |
| **gesamt** | **18** |

Beide Zahlen — die nicht prüfbaren und die erlaubten Verluste — sind **gepinnt**: sie können nicht
still wachsen, und jede braucht einen gemessenen Grund.

### Stufe 28 — überflüssig, nicht tragend-und-ungeschützt

**„Nicht eigenständig beobachtbar" zerfällt in zwei Fälle, und nur einer ist harmlos:** entweder ist
die Stufe **überflüssig** (die Folgestufe täte dasselbe), oder sie ist **tragend, aber ungeschützt**
(die Folgestufe *setzt voraus*, dass sie lief). Der zweite Fall wäre der gefährliche — etwas, das
trägt, und nichts macht es rot, wenn es kaputtgeht.

**Gemessen, mit Positivkontrolle:** ein Depot, das als Schema 28 deklariert ist, aber noch die
Vor-28-Form trägt, läuft an Stufe 28 **vorbei** — Stufe 29 bekommt den String direkt. Das Ergebnis
ist **identisch** zum Lauf ab 27. Also der harmlose Fall.

Die Stufe bleibt als defensive Doppelung stehen; eine Migrationsstufe zu entfernen wäre mehr Risiko
als Gewinn. **Die Einordnung ist als Probe festgenagelt, nicht als Kommentar:** macht jemand Stufe 29
später von 28 abhängig, wird sie rot — die Klassifikation kann nicht still veralten.

### Der Mechanismus dahinter

Stufe 28 macht aus `vollmachtsGrundlage` (String) ein Array. **Stufe 29 nimmt das Feld direkt danach
auf, schreibt es in `vollmachten` und löscht es** — am Kettenende ist das Feld `undefined`, der Wert
lebt als `art` in der Instrument-Zeile. Und Stufe 29 trägt denselben String→Array-Zweig **selbst**:

```
const arten = Array.isArray(vollmachtsGrundlage) ? … : (String → [String])
```

Die Wirkung von Stufe 28 ist damit **vollständig von ihrer Folgestufe absorbiert** — und weil Stufe 29
den Roh-Zustand selbst normalisiert, ist die Stufe **überflüssig**, nicht tragend. Kein Handlungsbedarf,
aber auch keine leere Zusicherung: die Einordnung selbst ist geprüft.

### Stufe 25 — der einzige erlaubte Verlust

Die Verwaisungs-Prüfung über alle Fixtures meldete genau eine Stelle: Stufe 25 lässt `system` und
`code` eines codierten Werts fallen. **Der Anzeigename überlebt** — das ist der Bürgerwert. Die
Code-Slots von `impfungen`/`implantate` entfielen mit E1–E3; ein Terminologie-Code an einem Slot, den
es nicht mehr gibt, ist kein Bürgerwert. Benannt, begründet, gezählt.

**Kein echter Migrationsfehler gefunden.** Alle fünfzehn Proben halten beim ersten Lauf. Wäre einer
aufgetreten, wäre er **gemeldet und nicht behoben** worden — das wäre ein eigener Posten mit eigener
Abnahme.

**Grenze, ausdrücklich:** alle Depots sind **konstruiert**. Reale Alt-Depots gibt es nicht
(migrationsfreies Fenster). Diese Proben belegen die Migration gegen gebaute Fälle, nicht gegen
Bestand.

## Konformität

```konformitaet
aussage:  Jede Stufe der Schema-Kette löst nach der Migration genau die Zusage ein,
          die sie verspricht, und das Depot landet auf der aktuellen Version.
zustand:  geprüft
herkunft: invariante
pruefung: tests/migration-stufen.test.js#u2-108-jede-stufe-loest-ihre-zusage-ein
```

```konformitaet
aussage:  Für jede Stufe liegt der Alt-Zustand im Fixture wirklich vor UND der
          Zielzustand gilt vorher noch nicht — sonst wäre die Probe vakuum-grün,
          ohne je rot zu werden.
zustand:  geprüft
herkunft: invariante
pruefung: tests/migration-stufen.test.js#u2-108-jede-stufe-ist-vor-der-migration-noch-offen
```

```konformitaet
aussage:  Eine als „überflüssig" geführte Stufe ist es auch: derselbe Ausgangszustand
          kommt mit und ohne sie am selben Ergebnis an. Wäre sie in Wahrheit tragend,
          würde diese Probe rot — die Einordnung kann nicht still veralten.
zustand:  geprüft
herkunft: invariante
pruefung: tests/migration-stufen.test.js#u2-108-eine-uebersprungene-stufe-aendert-nichts-wenn-sie-ueberfluessig-heisst
```

```konformitaet
aussage:  Jeder Sprung der aus der Quelle gelesenen Kette hat einen Registry-Eintrag —
          ein neuer Schema-Bump ohne Probe macht den Lauf rot.
zustand:  geprüft
herkunft: invariante
pruefung: tests/schema-governance-guard.test.js#u2-108-jeder-sprung-der-kette-hat-einen-eintrag
```

## Nachtrag 24.12.2026: Der Kern behält die Schritte, die Namen stehen im Modul

Die Stufen 25 bis 75 nannten frühere Bereiche und Felder im Kern. Sie stehen jetzt im Modul `altbestand-stufen` unter `stufen`, je Stufe
eine Liste von Schritten mit ihren Angaben.

- **Der Kern** behält die Reihenfolge der Stufen, ihre Bedingungen und die allgemeinen Schritte (`_UPGRADE_STEPS`): einen Verweis zur Liste machen,
  Felder zu Zeilen, einen Text einer Auswahl zuordnen, ein Feld umziehen. Ein Schritt heißt nach dem, was er tut. Das Modul trägt keinen Code.
- **Die Angaben sind Geschichte.** Sie nennen die Namen, die die Dateien damals trugen, und werden nie an heutige angeglichen. Sie kommen nur aus
  den Modulen ab Werk, nie aus einem Depot.
- **Fehlt eine Stufe oder eine Angabe,** hält die Umstellung vor der ersten Stufe mit `altbestand-fehlt` an, das ältere Depot bleibt
  unverändert und nur lesbar. Ein Depot der heutigen Stufe öffnet wie bisher.
- **Der Bau** vergleicht den Inhalt der Tabellen mit einer festen Prüfsumme (`ALTBESTAND_PRUEFSUMMEN`) und bricht bei einer fehlenden, verdrehten oder doppelten Zeile ab.
  Eine neue Schemastufe ist ein Grund, sie zu erneuern, nie ein Wunsch, eine alte Zeile zu ändern.
- **Die Lese-App** liest dieselbe Tabelle. In `lese-altbestand` steht nur noch, was es in der App nicht gibt: feste Zeilen-Kennungen, welche Unterfelder
  Verweise sind, frühere Ja-Felder der Vorsorge.
- **Die Sperre des Kerns** zählt frühere Bereiche und Felder in der Umstellung auch als einzelnes Wort, frühere Bereiche überall, wo sie aus `sektoren`
  gelesen werden. Grenze: Ein früheres Unterfeld aus einem einzelnen Wort erkennt sie nicht.

```konformitaet
aussage:  Fehlt ein Schritt oder eine Angabe oder ist sie falsch geformt, wird ein älteres Depot nicht umgestellt und bleibt unverändert.
zustand:  geprüft
herkunft: U2-ADR-108, Nachtrag 24.12.2026
pruefung: tests/upgrade-steps-from-module.test.js#[Upgrade steps·Guard] a missing step, a missing or a wrong statement stops the chain before the first stage
```

```konformitaet
aussage:  Erfundene Namen wirken in jedem Schritt ohne Änderung am Kern.
zustand:  geprüft
herkunft: U2-ADR-108, Nachtrag 24.12.2026
pruefung: tests/upgrade-steps-from-module.test.js#[Upgrade steps·Module] invented names work in every step without a change of the core
```

## Nachtrag 25.12.2026: Kein Schritt ersetzt eine Angabe oder lässt sie unsichtbar stehen

- **Neben dem Feld steht höchstens ein früherer Text.** Steht dort schon ein anderer, bleibt er, und der neue kommt mit seiner Bezeichnung in die
  Notiz der Person.
- **Einzelfelder neben einer Liste, die es schon gibt,** beide Namen in einer Zeile, bloße Texte als Listenzeilen und Angaben in unerwarteter Form
  bleiben nicht an Stellen, die niemand sieht: Sie werden zugeordnet oder stehen in der Notiz.
- **Die Probe leitet ihre Fälle aus der Tabelle der Schritte ab.** Jede Stelle, die ein Schritt nennt, trägt eine eigene Angabe, auch bei belegtem Ziel
  und in jeder unerwarteten Form. Eine neue Schrittart ohne ihre Stellen in der Probe macht sie rot.

```konformitaet
aussage:  Kein Schritt der Umstellung verliert eine Angabe, auch bei belegtem Ziel und unerwarteter Form.
zustand:  geprüft
herkunft: U2-ADR-108, Nachtrag 25.12.2026
pruefung: tests/upgrade-every-step-keeps-every-entry.test.js#[Every step] a filled target, a different content and an unexpected form: every entry stands at a place that the person sees
```

## Nachtrag 25.12.2026: Was frühere Stufen unsichtbar aufhoben, steht einmal in der Notiz (Stufe 115)

Vier Stellen bewahrten eine Angabe, die niemand sah: eine Gültigkeit, die kein Datum ist (Stufe 65), eine zweite Geburtsangabe einer Person (88), ein
früheres Feld einer Situation (89) und die Quelle eines Umzugs mit belegtem Ziel (seit 94).

- **Einmal.** Stufe 115 schreibt jede Angabe mit ihrer Bezeichnung in die Notiz der Person, wenn sie von der heutigen Angabe abweicht. Der frühere Ort
  bleibt, wie er ist. Was die Person danach in der Notiz löscht, kommt nicht wieder.
- **Nichts wird dadurch neu freigegeben.** Die Notiz ist danach sensibel (U2-ADR-137). Ein Kreis, der den Ursprung nicht bekommt, bekommt auch die Notiz
  nicht. Bei einer Angabe zu einer Person bekommt kein Kreis die Notiz, bis die Person sie wieder freigibt.
- **Die Lese-App** nennt bei einer Datei vor Stufe 115, dass etwas zurückgehalten ist, nicht was.
- **Grenze:** Hat die Person das heutige Feld bewusst geändert, erscheint die frühere Angabe trotzdem einmal in der Notiz.

```konformitaet
aussage:  Eine unsichtbar aufgehobene Angabe steht nach dem Öffnen einmal in der Notiz und bleibt an ihrem früheren Ort.
zustand:  geprüft
herkunft: U2-ADR-108, Nachtrag 25.12.2026
pruefung: tests/upgrade-held-back-entries.test.js#[Held back] each entry stands once in the note, with its name, and stays at its former place
```

```konformitaet
aussage:  Was vorher zurückgehalten war, geht durch die Stufe 115 in keinen Export und zu keinem Kreis.
zustand:  geprüft
herkunft: U2-ADR-108, Nachtrag 25.12.2026
pruefung: tests/upgrade-held-back-entries.test.js#[Held back·Release] neither an export nor a circle gives out what was held back before
```

---

*Vivodepot GmbH · Berlin · 26.07.2026*
