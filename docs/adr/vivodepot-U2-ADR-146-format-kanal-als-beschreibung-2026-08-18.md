# U2-ADR-146: Ein Format-Kanal ist eine Beschreibung, niemals Code

**Status:** Akzeptiert
**Datum:** 18.08.2026
**Kategorie:** ARCHITEKTUR, SICHERHEIT
**Grundlage:** Auftragskette Abend 17.08.2026, Glied 7 („Die Form eines Format-Kanals"),
Zug 3 des Lokalisierbarkeits-Strangs. Vormessung A272, vor dem Bau mit
`tools/formate-dreischnitt.js` neu gefahren und bestätigt.
**Drei-Anker:**
- **Code-Stelle:** `vivodepot.html` — `FORMAT_LESER`, `formatModulPruefen`,
  `formatModulZuImportKanal`, `formatModulZuExportKanal`, `formatModulEinbetten`,
  `alleImportFormate` / `alleExportFormate`, `importFormatFuerId` / `exportFormatFuerId`,
  der vierte Eintrag in `EINLASS_REGISTER`.
- **ADR-Bezug:** U2-ADR-145 (Einlassweg — dieser ADR baut KEINEN zweiten, er meldet ein
  viertes Register an), U2-ADR-051 (Registry-Anmeldemuster), U2-ADR-141 (Textsatz-Modul),
  U2-ADR-121 (Rechtsraum-Modul), U2-ADR-015/066 (CSP und `connect-src 'none'` — die
  Offline-Garantie, an der diese Entscheidung ihre harte Grenze hat).
- **Status heute:** gilt — Beleg `tests/format-modul-beschreibung.test.js` (15 Proben,
  darunter beide vom Auftrag verlangten Rot-Belege und eine Positivkontrolle am Wächter).

---

## Der Befund

**A272 hat gemessen, und der Befund war nicht „es fehlt etwas".** Streng gelesen — geteilter
Leser plus echter Erkenner plus Tabellen-Zuordnung — sind **0 von 17** Import-Kanälen
Konfiguration. Weit gelesen **4**, dazu **2 ganz ohne Erkenner**. Der Export trägt den Schnitt
besser: **6 von 11** laufen über eine Tabelle.

**Warum die enge Lesart null ergibt, ist selbst der Befund:** die Kanäle mit Tabellen-Zuordnung
haben keinen Erkenner in Datenform, die mit Erkenner keine Tabelle. **Die drei Teile sind alle
da. Sie treffen nur nirgends zusammen.**

Ohne andockbare Formate gibt es keine Lokalisierung: ein Rechtsraum, der eine eigene Sprache
und eigene Institutions-Arten mitbringen darf, aber kein eigenes Dateiformat lesen kann, ist
zur Hälfte angedockt.

## Die Entscheidung

**1 · Die drei Teile treffen sich an EINER Stelle — als Daten.** Ein Format-Modul nennt
`leser`, `erkennen` und `zuordnung` in einer Datei. Die Zuordnung ist dieselbe
`{feld, ziel}`-Tabelle, die der eingebaute Satz seit Welle 1 fährt.

**2 · Die harte Grenze: Beschreibung, niemals Code.** Kein `eval`, keine Funktion aus einer
Datei, kein Nachladen. Das ist keine Zusage, sondern eine Mechanik an drei Stellen:

> Der **Leser** wird NAMENTLICH aus einer eingebauten Tabelle GEWÄHLT (`FORMAT_LESER`), nicht
> mitgeliefert — ein unbekannter Name verwirft das Modul.
> Der **Erkenner** ist eine UND-verknüpfte Liste von Vergleichen, kein Ausdruck.
> `formatModulPruefen` läuft **den ganzen Baum** ab und verwirft jedes Modul, das irgendwo
> einen Funktionswert oder einen Schlüssel der Prototypenkette trägt.

**Warum die Baum-Prüfung gebaut ist, obwohl JSON keine Funktion tragen kann:**
`modulEinlassen` nimmt Rohtext **oder** ein bereits geparstes Objekt. Der zweite Weg ist der,
auf dem ein Funktionswert ankäme. Eine Prüfung, die nur den JSON-Weg abdeckt, deckt den
gefährlicheren nicht ab.

**3 · Ein Motor, nicht zwei.** Der eingelassene Kanal läuft durch `_ausMappingZurueck` und
`baueAusMapping` — dieselben Funktionen wie der eingebaute Satz. Ein zweiter Motor daneben
wäre eine zweite Gelegenheit, bei `sensibel`, bei `rueck` oder bei `_wertAusText` verschieden
falsch zu liegen. **Damit erbt ein angedockter Kanal die Sensibel-Prüfung, ohne sie zu kennen.**

**4 · Verschachtelung liest der Pfad, nicht der Code.** `ziel` darf ein Punktpfad sein
(`address.street_address`); `quelle` benennt den Umschlag (`claims`, `datensatz`,
`learningAchievements`). `__proto__`, `constructor` und `prototype` sind in jedem Pfad
ausgeschlossen — ein Pfad liest Daten, er läuft die Kette nicht hoch.

**5 · Ein Kanal OHNE Erkenner ist zulässig und beansprucht keine Datei.** Das beschreibt genau
die zwei Fälle aus A272, die von Hand gewählt werden (`xoev-verwaltung`, `fim-json`). **Ein
Erkenner, von dem nichts übrig bleibt, ist dagegen ein kaputter, kein fehlender** — sonst sähe
ein fehlerhaftes Modul aus wie ein bewusst handgewähltes.

**6 · Reservierte Kennungen bleiben reserviert, in BEIDEN Richtungen.** Der eingebaute Satz ist
nicht überschreibbar. Sonst hinge es an der Reihenfolge zweier Listen, welcher `json`-Kanal ein
Depot wiederherstellt.

**7 · Ein Modul erfindet kein Feld und keinen Bereich.** Eine Zuordnungszeile auf ein Feld, das
es im Bereich nicht gibt, wird **namentlich ausgewiesen und verworfen** — die übrigen Zeilen
tragen weiter. Ein unbekannter Bereich verwirft das ganze Modul.

**8 · Kein vierter Einlassweg.** Das Format-Register meldet sich in `EINLASS_REGISTER` an und
fährt `modulEinlassen` wie die drei anderen. Genau das ist die Zusage aus U2-ADR-145 Punkt 1,
hier zum ersten Mal eingelöst statt behauptet.

## Die Abbruchbedingung — geprüft, trifft nicht zu

Der Auftrag nennt einen einzigen echten Abbruchgrund: *„Lässt sich keine tragfähige Form ohne
ausführbaren Code bauen: anhalten, melden, nächstes Glied."*

**Sie lässt sich bauen, und das ist gemessen, nicht behauptet.** Die Probe
„die Form drückt `sd-jwt-vc-identitaet` verlustfrei aus" vergleicht den Feld-Plan eines
beschriebenen Kanals **Feld für Feld gegen den eingebauten** — dreizehn Felder, elf aus der
Tabelle und zwei aus der verschachtelten Adresse, gleiche Reihenfolge, gleiche Werte.
Dasselbe für `xoev-verwaltung` (ohne Erkenner) und den zweibedingten EDCI-Erkenner.

## Die Grenzen — benannt, nicht als Mangel gezählt

**Wo ein eigener Parser zwingend bleibt, ist das die Grenze zwischen Werkzeug und Plattform.**
FHIR-IPS (ein Bündel mit Ressourcen-Graph), CAMT.053 und XMeld (XML mit Namensräumen), ELSTER
und `vivodepot-beta` (eigene Struktur-Logik), `provider-credential` (Kryptographie),
`edci-europass-extern` (unterscheidet signierte von unsignierten Nachweisen strukturell),
`fhir-lab` (legt verbatim ab und mappt bewusst kein Feld), `vcard-menschen` (erzeugt
Listen**einträge**, keine Feldwerte). Die Einzelbegründung je Kanal steht in der Registerzeile A298.

**Auf der Exportseite ist ein verschachteltes `ziel` die Grenze** — `baueAusMapping` schreibt in
eine flache Claim-Ebene; ein Punkt im Ziel würde dort ein Schlüssel mit Punkt statt einer
Verschachtelung. Der Umschlag ist `quelle`. Die Zeile wird ausgewiesen, nicht geraten.

## Was das für die Bürgerin heißt

**Nichts, solange sie kein Modul einlässt** — die eingebauten Kanäle sind unverändert und
stehen zuerst in jeder Liste. Lässt sie eines ein, steht es im Abschnitt „Eingelassene
Erweiterungen" mit derselben Marke wie jedes andere: *ich habe es selbst hineingelassen.*
**Ein eingelassener Kanal zertifiziert niemanden.** Die Signatur-Architektur (U2-ADR-040)
bleibt unberührt.

---

## Nachtrag (07.09.2026) — drei Fälle derselben Ursache, eine Prüffrage

**Auftrag**, nach der Landung von U2-ADR-348: In der Nacht waren drei Bau-Stellen
als dieselbe Klasse benannt worden — „ein JSON-Bündel trägt Werte, keine Beziehungen" — mit der Frage, ob
sie sich zusammenlegen lassen. **Gemessen: nein.** Drei echt verschiedene Zeitverhalten, keine
drei Stile derselben Mechanik — ein Zusammenzug bräuchte intern trotzdem drei Pfade und würde die
Unterscheidung nur verschieben, nicht auflösen (voller Bericht, gegengeprüft mit den beiden
Sitzungen, die Fall 2 und Fall 3 gebaut haben, außerhalb dieses ADR).

**Die Prüffrage, wörtlich fortgesetzt aus dem Befund oben** („ist eine Funktion ein NAME oder
echte Logik?") **— jetzt für den ganzen Fund, nicht nur Fall 1:**

> **Trifft ein Bau auf „JSON trägt das nicht": drei Fragen, in dieser Reihenfolge.**
>
> **1 · Ist es eine benannte Wahl aus einer festen Menge?** → Tabelle im Gerüst, einmal
> zugewiesen, danach starr — nie erneut berechnet. Beispiel im Bestand: `DOKUMENT_MODUL_
> MOTOREN_ERLAUBT` + die sieben `_DOKUMENT_MODUL_*_MOTOREN`-Tabellen (dieser ADR, U2-ADR-146,
> auf die vier Dokumentmodule erweitert in U2-ADR-345) — ein Motorname wird EINMAL bei der
> Materialisierung zur echten Funktion aufgelöst, ein unbekannter Name wirft.
>
> **2 · Muss der Wert nach der Materialisierung noch auf sich ändernden Bestand reagieren?** →
> Getter, läuft bei JEDEM Zugriff neu, trägt keinen Zustand. Beispiel im Bestand:
> `Object.defineProperty(feld, 'optionen', { get() {...} })` für Wizard-Katalogfelder
> (U2-ADR-346 §5) — ein Bereich, der erst NACH dem Boot andockt, muss den Assistenten trotzdem
> erreichen (U2-ADR-304); als Schnappschuss statt Getter gebaut, verlor `heirwiz.familienstand`
> real seine Andock-Toleranz.
>
> **3 · Hält irgendein bereits ausgewerteter Code eine Referenz auf das Objekt, das gerade
> ersetzt wird?** → In-Place-Mutation, EINMAL beim Materialisierungslauf, danach starr bis zum
> nächsten Lauf — kein Getter, keine Neuberechnung bei Lesezugriffen. Zwei Techniken je nach
> Container: `Object.freeze`-gesperrt → Splice (`PV_BMJ.steps.splice(0, …, ...neueSteps)`,
> Zuweisung wäre ein `TypeError`); ungefroren → gewöhnliche Neuzuweisung. Beispiel im Bestand:
> `PV_BMJ.steps`/`pvwiz.schritte` (U2-ADR-344 §3, U2-ADR-292 §7) — `PV_MODUL.bezugFuer` hält eine
> Referenz auf `PV_BMJ.steps`, gezogen vor der Materialisierung; ohne In-Place-Mutation sähe sie
> weiter den alten Inhalt.

**Die drei Antworten sind nicht austauschbar** — Fall 1 als Getter gebaut wäre unnötige Last ohne
Nutzen und höhlte die Sicherheitsprüfung (einmal statt bei jedem Zugriff) auf; Fall 2 als
einmalige Mutation ist der reale `heirwiz`-Vorfall oben; Fall 3 als Getter wäre unnötig teuer, wo
eine stabile Referenz reicht. **Die Frage entscheidet, welcher der drei gebaut wird — sie ersetzt
keinen der drei.**

**Eine Zählfrage, benannt statt aufgelöst:** der Nachtstand vom 06./07.09.2026 spricht von „vier
Erscheinungen", drei sind hier benannt. Einordnung: die Vier war eine Zählung mit einer anderen
Grenze, nicht ein vierter Fall — plausibel, weil sowohl Fall 3 (zwei Techniken, Splice/Zuweisung)
als auch Fall 2 (zwei Instanzen, Situationen/Wizards) sich einzeln zählen ließen, ohne die drei Antworten
oben zu ändern. Keine der beiden Lesarten fügt eine VIERTE Antwort hinzu — sie zählt eine der drei
feiner.

## Nachtrag (10.11.2026) — ein Ausgabe-Modul nennt seinen Standard

Vivodepot gibt Daten maschinenlesbar im Standard aus, der beim Thema anwendbar ist. Ein Format-Modul konnte das bisher nicht sagen: `namensraum` und `schemaUri` beschreiben das Ziel, aber keine Zeile des Standards-Registers.

**Neu ist das Feld `standard`**, nur an Ausgabe-Modulen, in zwei Formen: `{ register, fassung }` nennt eine Zeile des Registers, `{ keiner }` die Zeile eines eigenen Formats, für das die Suche keinen Standard fand. Es bleibt Beschreibung und ist reiner Text.

**Der Kern verlangt das Feld nicht.** Ein Modul liegt bei der Person und darf beim nächsten Andocken nicht ungültig werden (U2-ADR-151, dieselbe Begründung wie beim `schreiber` in U2-ADR-257). Ist das Feld da, prüft der Kern die Form. Verlangt wird es für Module aus dem Repo, vom Wächter über die Standardnamen. Dort steht auch der Abgleich mit dem Register, denn das Register kennt nur das Repo.

**`register` behauptet einen Standard.** Dafür gilt dieselbe Bedingung wie für einen fremden `namensraum`: nur mit verifizierter Signatur oder ab Werk, sonst kein Kanal. `keiner` behauptet nichts und braucht keine Signatur.

Ein Modul, das eine Stelle in einer Anfrage nennt (`antwort.format`), schreibt auch ohne Angabe weiter. Sonst verlöre die Person ihre Ausgabe wegen einer fehlenden Zeile im Modul der Stelle.

Prüfung: `tests/fim-json-schema-weg.test.js` (`[Modul·Standard·…]`), dazu die Probe `[Standardnamen·Modul·Rot-Beweis]`.

## Nachtrag 10.11.2026: Bereiche ohne anwendbaren Standard

Für `emergencyPreparedness`, `pets`, `personal` und `housing` fand die Suche keinen Standard für die Angaben der Person als Ganzes.
Treffer im FIM-Portal tragen nur den jeweiligen Antrag und laufen als `fim-json` je Leistung.
Darum gibt es je Bereich ein Format `bereich-<id>` (`bereich-emergency-preparedness`, `bereich-pets`, `bereich-personal`, `bereich-housing`) neben dem PDF des Bereichs. Seit dem 30.11.2026 gibt es dafür keine eigene Hülle mehr: Jedes dieser Formate gibt den Datensatz
des Bereichs aus (`bereichDatensatz`, Hülle `vivodepot-anlass@1`, Registerzeile `vivodepot-anlass`). Dieselbe Datei hängt die
Einbettung als Rückfall an das PDF des Bereichs. Listen bleiben Listen. Die Herkunft steht je Feld in `herkunft`.
Jeder Eintrag steht mit Suchweg und Wiedervorlage unter `keinStandard` in der Grundlinie des Ausgabe-Grundsatzes.
Die vier Formate sind Ausgaben (`nurExport`). Eingelesen wird die Datei über den Leser der Hülle: Der Eintrag `vivodepot-datensatz`
der Format-Registry erkennt jede Datei mit der Hülle `vivodepot-anlass@1` und führt ihre Felder durch die Vorschau; ein Feld ohne Bereich
hier steht namentlich unter den verworfenen. Einen Leser je Bereich gibt es nicht. Den Rundweg der vier Bereichsformate mit diesem Leser
prüft eine eigene Probe, die mit der Einbettung der Formate in das PDF entsteht; bis dahin deckt ihn keine Probe ab.

```konformitaet
aussage:  Eine Datei mit der Hülle vivodepot-anlass@1 kommt über den Eintrag vivodepot-datensatz der Format-Registry durch die Vorschau in ein Depot zurück; ein Feld ohne Bereich wird genannt, nicht still verworfen.
zustand:  geprüft
herkunft: invariante
pruefung: tests/einlesen-datensatz-leser.test.js#[Datensatz·Rundweg] ein Datensatz aus einem Depot kommt über die Registry in ein anderes Depot
pruefung: tests/einlesen-datensatz-leser.test.js#[Datensatz·Ziel unbekannt] ein Feld ohne Bereich hier wird genannt, nicht still verworfen; keine Prototyp-Falle
```

## Nachtrag (03.12.2026) — die Grenzen sind ein Übergang

**1 · Kein Kanal bleibt dauerhaft ausgenommen.** Die eigenen Leser und Schreiber für CAMT.053, XMeld, XPersonenstand (Geburt lesen,
Sterbefall lesen und schreiben) und ELSTER sind ein Übergang, kein Endzustand. Jeder zieht als Format-Modul an einen Ab-Werk-Platz
`AB_WERK_FORMATE`; der Kern trägt den allgemeinen Motor, kein Format von Hand. Ohne Modul bietet der Kern das Format nicht an und
bricht nicht. Die Reihenfolge ist CAMT.053, Meldewesen, ELSTER, XPersonenstand schreiben; FHIR folgt seinem eigenen Weg (Nachtrag
01.12.2026).

**2 · Der Motor wächst um Daten, nicht um Code je Format.** Was ein eigener Leser heute von Hand tut, wird eine Angabe am Modul oder
an der Zuordnungszeile: Alternativpfade (`quelle` als Liste, der erste Treffer gilt), Listeneinträge beim Lesen (`alsListe`),
bedingte Auswahl (`wo: {pfad, gleich}`), Werte beim Lesen (`werte` rückwärts), zusammengesetzte Texte (`verbinden: {teile,
trenner}`), Präfixe beim Schreiben (`praefixe`, Nr. 4) und die Kennungsprüfung als Filter (`pruefverfahren`, namentlich aus einer
eingebauten Tabelle wie `FORMAT_LESER`). Ein Modul wählt; es bringt keine Funktion mit.

**3 · Zuordnungen stehen an einem Ort.** Feld- und Wertzeilen eines Format-Moduls stehen am Zuordnungen-Platz, in derselben Tabelle,
die das Register zeigt, als SSSOM-Zeilen (SSSOM 1.0.0). Das Modul verweist auf sie (`zuordnung: { datensatz }`). Die heutigen
Tabellen im Kern (`XMELD_IDENTITAET_MAPPING`, `FAMILIENSTAND_DSMELD`, `XPS_STERBEFALL_ZUORDNUNG`, `XPS_GESCHLECHT`) ziehen dorthin.
Es gibt keinen zweiten Ort für Zuordnungen.

**4 · Präfixe nennt das Modul.** Ein Format-Modul darf mit `praefixe: { <präfix>: <uri> }` Präfixe für die Namensräume seines
Ziels nennen; der Schreiber setzt sie so, wie das Modul sie nennt. Das ist eine Aussage des Moduls über sein Ziel, nicht des Kerns.
Es gilt dieselbe Bedingung wie für einen fremden Namensraum (U2-ADR-465 Nr. 7 und Nachtrag 11.11.2026 Nr. 29): ab Werk, gedeckt durch die Signatur der
Auslieferung, oder eingelassen mit verifizierter Signatur. Ein Modul ohne verifizierte Signatur bekommt mit `praefixe` keinen Kanal.
Nie darf ein Modul ein Präfix für einen Namensraum von Vivodepot selbst setzen und nie ein Präfix, das im Dokument schon vergeben
ist. Der eigene Namensraum wird normalisiert verglichen: `urn:vivodepot:` ohne Groß- und Kleinschreibung, `http://` und `https://`
mit dem Host `vivodepot.de` oder einem Unterhost `*.vivodepot.de`, ohne Groß- und Kleinschreibung im Host.
**Formregel.** Abgewiesen mit dem Grund `praefixe` wird ein Modul, wenn ein Präfix kein NCName ist; wenn es `xmlns` lautet; wenn
`xml` an eine andere URI als `http://www.w3.org/XML/1998/namespace` gebunden ist; wenn `http://www.w3.org/XML/1998/namespace`
oder `http://www.w3.org/2000/xmlns/` an ein anderes Präfix gebunden ist; wenn eine URI leer ist; wenn eine URI nicht unter
den eigenen `namensraum`/`namensraeume` des Moduls steht; wenn zwei Präfixe dieselbe URI nennen. Ein Element trägt das Präfix, dessen
URI seinem Namensraum nach U2-ADR-465, Nachtrag 11.11.2026, Nr. 28 gleicht. Jede Abweisung wird gemeldet.
**Rang.** Ob ein Modul eingelassen mit verifizierter Signatur gilt, folgt allein aus demselben Signal wie U2-ADR-465 Nr. 7:
`ungeprueft === false`, gesetzt von `modulEinlassenGeprueft` im Arbeitsspeicher, oder aus der eingebauten Ab-Werk-Liste. Nie aus einem
gespeicherten Marker und nie aus einem Feld im Modul; ein Modul mit gleicher Kennung wie ein Ab-Werk-Modul erbt dessen Rang nicht.
U2-ADR-257 („Der Schreiber setzt weder ein Präfix noch ein `xmlns`“) und U2-ADR-465, Nachtrag 11.11.2026, Nr. 28 („Ein Präfix entsteht nicht“) gelten weiter
für jedes Modul ohne diese Angabe: Der Kern setzt von sich aus kein Präfix. Grund: Eine neue Landes- oder Behördenfassung soll allein
durch Module entstehen; ein Präfix, das nur ab Werk erlaubt wäre, machte das für fremde Fassungen unmöglich.

**5 · Nur Geprüftes wirkt.** Ein Format-Modul wirkt nur ab Werk oder mit verifizierter Signatur. Ein Modul ohne verifizierte
Signatur (Rang 2) bleibt in der Datei, als „nicht verwendet“ markiert, wirkt nicht und wird nicht gelöscht (Spezifikation 5.4.18).
„Wirkt nicht“ folgt bei jedem Laden neu aus der Verifikation, nie aus einem gespeicherten Marker.

**6 · Bedingung ELSTER.** Gelesen wird heute eine eigene JSON-Projektion, nicht das amtliche ELSTER-Format. Der Umzug macht diese
Projektion zum Modul und ändert sonst nichts. Ob das amtliche Format gelesen werden darf, ist eine Lizenzfrage; sie steht als
Bedingung und wird vorgelegt, sie wird nicht durch einen anderen Weg ersetzt.

**7 · Was bleibt.** `provider-credential` (Kryptographie) und die Unterscheidung signierter von unsignierten Nachweisen bei
`edci-europass-extern` bleiben im Kern: Das ist Prüfung, nicht Format. `fhir-lab` legt weiter verbatim ab. `vcard-menschen` geht den Weg aus
Nr. 1, sobald Listeneinträge beim Lesen (G2) stehen. `vivodepot-beta` ist ein Migrationsleser für Sicherungen der
Beta-Fassung (nur Import). Er wird wie der Bestandsschutz-Leser für alte Depots als Modul geschnitten: Die Zuordnungstabellen
(`B16_FELD_MAPPING`, `B16_SUB`, `B16_INSTRUMENT_IMPORT`) ziehen als SSSOM-Zeilen an den Zuordnungen-Platz, die Erkennung der
Bündel-Form und der Profile wird ein Format-Modul, nach dem Umzug der Kennungs-Zuordnung (KENNUNG-MAPPING); bis dahin gilt der
Abschnitt „Die Grenzen“ für ihn weiter.

## Nachtrag 19.12.2026: Die zwei offenen Klauseln hängen am fertigen Bau, ohne Datum

Entscheid der Projektleitung 19.12.2026: Die beiden offenen Klauseln tragen kein Datum mehr. Sie sind an den fertigen Bau
gebunden, wie ihre `bedingung` ihn nennt, und bleiben offen. Bisherige Frist beider Klauseln: 22.12.2026.

```yaml
konformitaet:
  - aussage: >-
      CAMT.053 wird über ein Ab-Werk-Format-Modul gelesen; ohne Modul wird CAMT nicht angeboten; parseCamt053 gibt es nicht mehr.
    zustand: offen
    herkunft: U2-ADR-146, Nachtrag 03.12.2026
    bedingung: >-
      Ab-Werk-Platz für Format-Module und CAMT.053 als erstes Modul gebaut; Probe mit Rot-Beweis (ein Kern mit eigenem
      CAMT-Leser bewegt sich nicht mit dem Modul).
  - aussage: >-
      Ein Modul mit `praefixe` (ab Werk oder mit verifizierter Signatur) schreibt die genannten Präfixe; ohne verifizierte Signatur
      bekommt es keinen Kanal; ein Präfix für einen Vivodepot-Namensraum oder ein schon vergebenes Präfix wird abgewiesen und gemeldet.
    zustand: offen
    herkunft: U2-ADR-146, Nachtrag 03.12.2026
    bedingung: >-
      `praefixe` im Schreiber gebaut (Schritt XPersonenstand schreiben); Probe mit Rot-Beweis je Abweisungsgrund der Formregel.
```
