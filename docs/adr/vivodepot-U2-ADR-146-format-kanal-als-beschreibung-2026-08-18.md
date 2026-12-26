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

## Nachtrag 22.12.2026: Der Altbestands-Leser zieht in zwei Schritten um (zu Nachtrag 03.12.2026, Nr. 7)

Nr. 7 legt für `vivodepot-beta` fest: Die Zuordnungstabellen ziehen als SSSOM-Zeilen an den Zuordnungen-Platz, nach dem Umzug der
Kennungs-Zuordnung (KENNUNG-MAPPING). Dieses Ziel gilt weiter. Neu ist nur ein Übergang davor: Die Tabellen verlassen den Kern jetzt schon
und liegen als Inhalts-Module (`b16-felder`, `b16-schritte`, `b16-instrumente`). Der Kern behält den Ablauf und liest die Module.

- **Ablösung.** Die SSSOM-Form von `b16-felder` und `b16-schritte` folgt mit dem Umzug der Kennungs-Zuordnung. Danach entfallen diese
  beiden Inhalts-Module. Sie sind kein zweiter dauerhafter Ort für Zuordnungen.
- **`b16-instrumente`** liest auch die Umstellung älterer Depots; es bleibt, solange diese Stufe es braucht.
- **Fehlt eines der drei Module,** wird nichts still übergangen: Die Übernahme einer alten Datei hält mit `altbestand-fehlt` an, ebenso die
  Umstellung eines älteren Depots (U2-ADR-161, Nachtrag). Probe: `tests/kern-raus-altbestand-modul-probe.test.js`.

Die Erkennung der Bündel-Form und der Profile bleibt bis zum Format-Modul im Kern, wie in Nr. 7.

## Nachtrag 19.12.2026: Die zwei offenen Klauseln hängen am fertigen Bau, ohne Datum

Entscheid der Projektleitung 19.12.2026: Die beiden offenen Klauseln tragen kein Datum mehr. Sie sind an den fertigen Bau
gebunden, wie ihre `bedingung` ihn nennt, und bleiben offen. Bisherige Frist beider Klauseln: 22.12.2026.

```yaml
konformitaet:
  - aussage: >-
      CAMT.053, XMeld, ELSTER, XPersonenstand, FIM und die Bildungsangaben werden nach den Angaben ihres Format-Moduls gelesen und
      geschrieben; ohne Modul wird keines angeboten, und der Kern trägt keinen eigenen Leser oder Schreiber dafür.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 03.12.2026 und Nachtrag 23.12.2026
    pruefung:
      - tests/format-angaben-motor.test.js "[Format-Angaben·Kern] CAMT, XMeld, ELSTER, XPersonenstand, FIM und Bildungsangaben"
      - tests/format-angaben-motor.test.js "[Format-Angaben·Rot-Beweis·Modul] der Leser folgt dem Modul"
  - aussage: >-
      Ein Modul mit `praefixe` (ab Werk oder mit verifizierter Signatur) schreibt die genannten Präfixe; ohne verifizierte Signatur
      bekommt es keinen Kanal; ein Präfix für einen Vivodepot-Namensraum oder ein schon vergebenes Präfix wird abgewiesen und gemeldet.
    zustand: offen
    herkunft: U2-ADR-146, Nachtrag 03.12.2026
    bedingung: >-
      `praefixe` im Schreiber gebaut (Schritt XPersonenstand schreiben); Probe mit Rot-Beweis je Abweisungsgrund der Formregel.
```

## Nachtrag 22.12.2026: Alle Formate und Zuordnungstabellen stehen in Format-Modulen

Der Kern trägt keine Liste von Formaten und keine Zuordnungstabelle mehr (Entscheidung 19.12.2026, alles raus aus dem Kern). Das gilt
auch für die eigenen Formate des Depots (Sicherung, Wiederherstellung, Antworten auf eigene Blätter). Frühere Ausnahmen, nach denen
eigene Formate oder einzelne Tabellen im Kern bleiben, sind damit abgelöst, auch der Satz in Nr. 7 des Nachtrags vom 03.12.2026
zu `provider-credential` und `edci-europass-extern`: Ihr Eintrag steht im Modul, die Prüfung der Signatur bleibt im Kern.

- **Modularten.** `formatEintrag` beschreibt ein Format mit seinem Export- und/oder Import-Teil, `formatZuordnung` eine Zuordnungstabelle
  mit Kennung. Die Dateien stehen in `tools/format-module/`; jedes Rezept trägt sie, der Produktbau setzt sie in die Regionen
  `AB_WERK_FORMAT_EINTRAEGE` und `AB_WERK_FORMAT_ZUORDNUNGEN`. In der Kern-Quelle sind beide leer.
- **Lesen im Kern.** `formatListe('export' | 'import')` und `formatZuordnung('<kennung>')`. Ohne Modul gibt es kein Format und keine Zuordnung;
  einen eingebauten Rückfall gibt es nicht.
- **Weiter Beschreibung, niemals Code (Nr. 2).** Ein Modul nennt die Mechanik mit Namen aus `FORMAT_MECHANIK` oder einen Baustein aus
  `FORMAT_BAUSTEINE` mit Angaben (`mit`: Erkennungsmuster, Bedingungen, Spalten, Zielbereich). Ein unbekannter Name, eine fehlende
  Pflichtangabe oder eine doppelte Kennung verwirft den Eintrag mit Grund (`FORMAT_MODUL_VERWORFEN`).
- **Reservierung (U2-ADR-145 Nr. 5).** Reserviert ist jede Kennung, auch jede frühere, die ein Format-Modul ab Werk trägt, auch ein verworfenes.
  Ein Format-Modul aus dem Depot kann sie nicht belegen.
- **Kein Produkt ohne Format-Module.** Trägt der Kern die Regionen, bricht `produktTextErzeugen` ab, wenn das Rezept kein Format-Modul
  oder eine Zuordnungstabelle nicht nennt, die der Kern liest. `tools/produkt-konfektionieren.js` ergänzt, was eine Auswahl nicht nennt.
  Das Gerüst der Modul-Apps (`geruestMitErscheinungsbild`) trägt dieselben Format-Module.
- **Ausgaben.** Die Ausgaben ändern sich nicht; die Golden-Master-Proben der Ausgabewege gelten unverändert.
- **Im Kern bleiben** die Funktionen, die ein Format lesen und bauen, und bis zu ihrem eigenen Umzug die Tabellen der Beta-Migration.

```yaml
konformitaet:
  - aussage: >-
      Ein neues Export-Format, ein neues Import-Format und eine neue Zuordnung entstehen allein durch ein Modul; der Kern trägt keine
      Format-Tabelle, und ohne Module bietet er kein Format an.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 22.12.2026
    pruefung:
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5] der Kern trägt keine Format-Tabelle mehr"
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5] das nackte Gerüst bietet kein Format an, auch kein eigenes"
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5] ein zusätzliches Format-Modul wirkt, ohne Kern-Änderung"
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5] ein neues Import-Format entsteht allein durch ein Modul"
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5] eine neue Zuordnung entsteht allein durch ein Modul"
  - aussage: >-
      Ein Format-Modul aus dem Depot kann keine Kennung belegen, die ein Format-Modul ab Werk trägt.
    zustand: erfuellt
    herkunft: U2-ADR-145 Nr. 5; U2-ADR-146, Nachtrag 22.12.2026
    pruefung:
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5·Reservierung] ein Format-Modul aus dem Depot"
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5·Reservierung] auch die Kennung eines verworfenen Moduls ab Werk bleibt reserviert"
  - aussage: >-
      Trägt der Kern die Regionen der Format-Module, baut kein Produkt ohne sie; eine Auswahl ohne sie bekommt sie dazu, und das Gerüst
      der Modul-Apps trägt dieselben Formate wie privat-de.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 22.12.2026
    pruefung:
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5·Bau] ohne Format-Module baut kein Produkt"
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5·Bau] eine Auswahl, die keine Format-Module nennt"
      - tests/kern-raus-format-modul-probe.test.js "[Kern raus K5·Bau] das Gerüst der Modul-Apps trägt dieselben Formate"
```

## Nachtrag 23.12.2026 — der Code eines Formats steht in einer eigenen Datei, nicht im Kern

Löst im Nachtrag vom 22.12.2026 den Punkt „Im Kern bleiben die Funktionen, die ein Format lesen und bauen“ ab. Nr. 2 dieser ADR (ein Modul ist
Beschreibung, niemals Code) gilt unverändert.

- **Reihenfolge.** Zuerst wird geprüft, ob das Format als Angabe in seinem Format-Modul ausdrückbar ist. Geht das nicht, steht der Code in einer
  Quelldatei `formats/<format>.js`. Ein Modul, das die App lädt, bringt nie ausführbaren Code mit.
- **Einsetzen beim Bau.** `tools/lib/format-code.js` setzt die Dateien in die Region `FORMAT-CODE` des Haupt-Skripts ein. Zur Laufzeit wird
  nichts nachgeladen; Hülle des Skripts und CSP bleiben, wie sie sind.
- **Schnittstelle.** Eine Datei ist genau eine Funktion `format_<name>(kernel)`. Sie bekommt das eingefrorene Objekt `FORMAT_KERNEL` und liefert
  Tabellen: Mechanik und Bausteine, die ein Format-Modul nennt, Leser, Schreiber und Aufrufe des Kerns selbst. Angaben der Person bekommt sie nur
  über `FORMAT_INPUTS`, dort schon gefiltert (sensibel, zurückgehalten). Depot, Speichern, Versand, Schlüssel und Oberfläche erreicht sie nicht.
- **Bereiche.** Eine Datei nennt keinen Bereich. Der Bereich steht im Format-Modul (`sektor`); der Kern gibt dessen freigegebene Angaben hinein
  (`input: 'area'`, Tabelle `FORMAT_AREAS`). Ohne bekannten Bereich wird nichts geschrieben.
- **Felder.** Eine Datei nennt kein Feld der Person. Welches Feld eine Eigenschaft aufnimmt, sagt die Zuordnungstabelle des Formats
  (`kernel.fields`), bei den Einträgen einer Liste die Angabe `fields` im Format-Modul. Der Kern bietet keine Funktion für eine einzelne Angabe; ein
  Datum prüft er nach den Regeln des Feldes, das es aufnimmt (`kernel.calendarDate`).
- **Angaben einer Person zum Schreiben.** Der Kern gibt eine Liste `{ target, part, value, label }` hinein, je Zeile der Zuordnungstabelle eine
  freigegebene Angabe. Die Tabelle steht im Format-Modul (eigene Angaben: Zuordnung `vcard`; Kontakte: `format-angaben`, `contacts` des Formats).
  Freigabe, „Privat“ und die Leseregel der Anschrift (U2-ADR-467) wirken davor. Eine Angabe ohne Zeile geht nicht hinaus.
- **Obergrenze für Kontakte.** Von einer Person aus `data.menschen` geht nur hinaus, was das Personenregister mit `inContacts` markiert (Name,
  Namensteile, Beziehung, Telefon, E-Mail, Anschrift). Nennt ein Modul mehr, bleibt es leer; sensible Felder und die Anmerkung gehen nie mit.
- **Personenlisten.** Braucht ein Format eine Liste von Personen aus dem Depot, nennt das Format-Modul sie (`lists`: Bereich, Feld, verlangte
  Angaben). Der Kern stellt sie nach seinen Freigaberegeln zusammen und übergibt sie unter dem Schlüssel des Moduls. Der Bau nimmt nur die Listen
  an, die in diesem Format schon hinausgehen (`FORMAT_PERSON_LISTS` in tools/lib/produkt-text-erzeugen.js), und bricht bei einer fehlenden ab.
- **Prüfung beim Bau.** Der Bau liest jede Datei Wort für Wort und bricht ab, wenn sie einen fremden Namen nutzt. Er bricht auch ab, wenn die
  Prüfsumme in `formats/formats.json` nicht stimmt, eine Datei fehlt, zwei Dateien denselben Namen belegen oder ein Format-Modul des Rezepts eine
  Funktion nennt, die weder Kern noch Datei liefert. Die Prüfung schützt vor Versehen, nicht vor einem böswilligen Verfasser; dafür stehen
  Durchsicht und Prüfsumme im Repository.
- **Lesen ist ein Vorschlag.** Der Kern verwirft aus dem Ergebnis eines Lesers `geprueft`, `verifiziert`, `abWerk`, `herkunft`, `pruefstufe` und
  `sensibel`. Wirft ein Leser, gilt die Datei als nicht lesbar.
- **Umfang der Produkte.** Die vier Produkte tragen alle Formate. Ein einzelnes Format weglassen kann nur ein Rezept, mitsamt dem Format-Modul,
  das es nennt; die frühere Regel, dass kein Produkt ohne Format-Module baut, bleibt.
- **Aufruf über den Namen.** Außerhalb der Formate ruft der Kern keine Funktion eines Formats direkt, auch nicht für die Patientenkurzakte, den
  Health Link und SD-JWT. Er ruft sie über ihren Namen in der Tabelle `FORMAT_CALLS`. Fehlt die Funktion, bricht der Aufruf ab; eine fehlende
  Prüfung gilt nie als bestanden. Drei Ausgaben, die ein Produkt weglassen darf, liefern dann nichts: die Notfall-Datei, die Ansicht eines
  FHIR-Dokuments und die Erkennung einer FHIR-Signatur. Eine Format-Datei kann einen Namen des Kerns nicht belegen.
  Wo die Zeile eines Formats bestimmt, wer liest oder schreibt, nennt das Modul das Format und der Kern die Aufgabe (`<Format>.<Aufgabe>`); ein Modul
  erreicht damit keine Funktion, nach der der Kern nicht fragt.
- **Stand.** Umgezogen sind iCalendar, vCard und Open Badges 3.0. Die übrigen Formate folgen je Format.
- **Dokument aus einer Vorlage.** Nennt die Zeile eines Formats in `format-angaben` einen Block `documents` (Vorlage, Begriffe, Tabellen,
  verlangte Angaben), baut der Kern das Dokument mit dem vorhandenen Vorlagen-Motor. Was hinausgehen darf, entscheidet allein der Kern: Freigabe
  der sensiblen Angaben, keine als privat markierte Person, Form und Prüfziffer der Versichertennummer. Fehlt der Block oder eine Pflichtangabe
  darin, entsteht kein Dokument. So schreiben die KBV-Patientenkurzakte und die Antwort auf einen Fragebogen; das EU-Labordokument der Person
  schreibt `formats/eu-lab.js`, die Hülle mit Verwahrungsnachweis `formats/fhir-ips.js`, die Erklärung bei Dritten `formats/fhir-consent.js`.
  Welches Format eine dieser beiden Ausgaben schreibt, nennt das Modul (`custody-cover`, `third-party-declaration`); ohne die Zeile entsteht keine.
- **Versichertennummer beim Lesen.** Ein Leser nennt Kandidaten (`personIdentifiers`), der Kern nimmt den ersten in der Form des Rechtsraums.
- **FHIR lesen.** `formats/fhir-reader.js` liest die Patientenkurzakte und die Ressourcen eines beliebigen Bündels. Welche Ressource welches Feld
  füllt und was nicht übernommen wird, steht im Modul: Zuordnung `fhir-ips`, Begleittext-Modul, Block `reading` in `format-angaben`. Der Kern
  behält zwei Entscheidungen: Eine Zeile, die im Depot schon steht, kommt kein zweites Mal (`onlyNew`), und was zu einem abgelegten Original
  gehört, steht dort und nicht unter Verworfenes. Zwischen Kern und Datei gibt es dafür vier reine Auskünfte ohne Angaben der Person: `fieldOf`,
  `codeSystem`, `calendarDate`, `detailText`.
- **Patientenkurzakte schreiben.** `formats/fhir-ips.js` baut das Bündel, die Kurzakte der Notfallkarte, die Hülle um ein verwahrtes Original und die
  Zeilen für das PDF. Der Kern entscheidet allein über die Freigabe und gibt je Weg einen eingefrorenen Eingang hinein: `summary`, `cardSummary`,
  `summarySections` und `custody`. Darin stehen je Feld der freigegebene Inhalt oder die Auskunft, dass etwas zurückgehalten wird, dazu die Herkunft der
  Einträge ohne Kennung der eintragenden Person. Zu einer als privat markierten Person kommt weder Name noch Angabe hinein, eine Vollmacht nur über den Filter
  `behandlung`, ein Kontaktfeld nur, wenn es im Personenregister nicht als sensibel gilt. Codes, Profile, Sätze und Zuordnungen kommen aus den Modulen.
- **Der Weg hinaus.** Eine Kurzakte geht über `flowSummaryExport` mit der Prüfung von Name und Geburtsdatum (U2-ADR-107); welches Format diesen Weg nimmt,
  sagt `exportDialog` im Format-Modul, und der Bau verlangt die Angabe. An derselben Angabe
  liest der Kern, ob ein Anlass oder ein Bereich zu einer Kurzakte führt. Die Texte der Fenster nennt das Format-Modul (`format-angaben`, `texte`); fehlt einer, geht nichts hinaus.

```yaml
konformitaet:
  - aussage: >-
      Der Code eines umgezogenen Formats steht in formats/ und nicht im Kern; der Bau setzt ihn ein und bricht ab, wenn die Datei fehlt, eine andere
      Prüfsumme hat oder einen Namen zweimal belegt.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code] the kernel source has no code of the moved formats"
      - tests/format-code.test.js "[Format code·Build] a missing file, a wrong checksum and a name defined twice stop the build"
  - aussage: >-
      Eine Format-Datei erreicht weder Depot noch Schlüssel, Netz oder Seite: der Bau weist jeden fremden Namen ab.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Check] a file that uses the depot, crypto, the page or eval is refused"
  - aussage: >-
      Eine Format-Datei nennt keinen Bereich; ohne einen bekannten Bereich aus dem Format-Modul wird nichts geschrieben.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Area] a format file names no area"
  - aussage: >-
      Eine Format-Datei nennt kein Feld der Person; das Format-Modul sagt, welches Feld eine Eigenschaft aufnimmt.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Fields] a format file names no field of the person"
  - aussage: >-
      Die Angaben einer Person kommen als Liste nach der Zuordnungstabelle des Moduls; eine Angabe ohne Zeile geht nicht hinaus.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Details] what the kernel hands over is a list"
  - aussage: >-
      Ein Format-Modul bekommt nur die Personenlisten, die für sein Format erlaubt sind; jede andere hält den Bau an.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Lists] a module names the list of persons it needs"
  - aussage: >-
      Der Leser für FHIR nennt kein Feld und keinen Bereich des Depots; was er nicht zuordnet, steht mit Grund in der Vorschau oder am Original.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/fhir-reader.test.js "[FHIR reader·Names] the file names no field and no area of the mapping"
      - tests/fhir-reader.test.js "[FHIR reader·Original] what has no place is kept with a known original, otherwise it is named as not read"
  - aussage: >-
      Eine zurückgehaltene Angabe erreicht keine Format-Datei, und ein Leser kann nichts als geprüft ausgeben.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Filter] a sensitive or withheld detail never reaches a format file"
      - tests/format-code.test.js "[Format code·Reader] a reader cannot mark anything as checked, and a reader that throws reads nothing"
  - aussage: >-
      Außerhalb der Formate ruft der Kern eine Funktion eines Formats nur über ihren Namen; fehlt sie, bricht der Aufruf ab, und eine Format-Datei
      kann eine Prüfung des Kerns nicht ersetzen.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Calls] outside the formats the kernel reaches a format function only by its name"
      - tests/format-code.test.js "[Format code·Calls] a missing function stops the call, and a missing check never looks like a passed one"
      - tests/format-code.test.js "[Format code·Calls] a format file cannot take the place of a function of the kernel"
  - aussage: >-
      Ein Dokument aus einer Vorlage entsteht nur mit vollständigen Angaben des Format-Moduls; fehlt Vorlage, Begriffe oder die Liste der
      verlangten Angaben, geht nichts hinaus, auch nicht mit allen Freigaben.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/kbv-pka-vollmacht.test.js "[PKA·Modul·Rot-Beweis] without template, required details or terms nothing goes out, also with everything released"
  - aussage: >-
      Der Schreiber der Patientenkurzakte bekommt nur, was dieser Weg freigibt: kein sensibles Feld ohne Freigabe, bei einem Anlass nur dessen Felder, zu einer
      als privat markierten Person nichts, und keine Kennung der eintragenden Person.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Summary] the writer of the patient summary gets only what this way out releases"
  - aussage: >-
      Ein Format, das eine Kurzakte schreibt, geht nur über den Weg mit der Prüfung von Name und Geburtsdatum hinaus; fehlt ein Text dieses Wegs im
      Modul, geht nichts hinaus.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Summary export·Texts] without a text of its way out no summary goes out"
  - aussage: >-
      Ein geladenes Format-Modul bringt keinen Code mit, und ein Produkt, dessen Rezept ein Format weglässt, baut, öffnet vorhandene Depots und
      bietet das Format nicht an.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-code.test.js "[Format code·Module] a module brings no code and cannot name a function that no file provides"
      - tests/format-code.test.js "[Format code·Recipe] a product without iCalendar builds, opens a depot and does not offer the format"
  - aussage: >-
      Dokument, Datei zu einer Person und Antwortdatei folgen der Zeile des Moduls; ein zweites Format braucht keine Änderung am Kern, und ohne
      Zeile wird nichts geschrieben.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/format-lines-invented.test.js "[Format lines·Scan] an invented scanned document reads into its own field, with its own names; without a line there is no button"
      - tests/format-lines-invented.test.js "[Format lines·Person] invented formats for one file about a person go the same way; without a line the file is refused"
      - tests/format-lines-invented.test.js "[Format lines·Person] the fields that tell two persons apart come from the module; without them nobody counts as the same person"
      - tests/format-lines-invented.test.js "[Format lines·Answer] an invented answer writes its file, asks its question and names its sections; without a line there is no file"
      - tests/format-lines-invented.test.js "[Format lines·Build] an incomplete line stops the build"
```

## Nachtrag 23.12.2026: Fachlicher Code außerhalb der Formate steht in Quelldateien

Der vorige Nachtrag regelt den Code der Formate. Für anderen fachlichen Code, etwa das Umstellen älterer Dateien in der Lese-App, gilt derselbe Weg
mit einem eigenen Platz.

- **Platz.** Die Anwendung trägt einen Platz `SOURCE-FILE` mit dem Pfad der Datei und einer Konstante, die im Quelltext `null` ist.
  `tools/lib/source-files.js` setzt die Datei beim Bau ein. Der Weg ist für Kern, Lese-App und Studio derselbe.
- **Datei.** Sie enthält genau eine Funktion `source_<name>()` und liefert eingefrorene Funktionen. Was sie braucht, bekommt sie als Argument. Die
  Wort-Prüfung der Formate gilt auch hier: Depot, Schlüssel, Netz, Seite und `eval` sind nicht erreichbar.
- **Abbruch.** Der Bau bricht ab, wenn eine Datei fehlt, nicht in `tools/source-files.json` steht, eine andere Prüfsumme hat oder ihr Platz
  beschädigt ist.
- **Ohne die Datei** geht die Anwendung den strengeren Weg. Die Lese-App stellt eine ältere Datei dann nicht um. Sie nennt den Grund, zeigt jede
  Angabe, deren heutigen Namen sie kennt, mit ihrer Kennung und hält die übrigen und die sensiblen zurück.
- **Angaben.** Bereiche, Listen und Felder stehen im Modul `altbestand-stufen`, das auch der Kern liest, der Rest im Modul `lese-altbestand` (U2-ADR-108,
  Nachtrag 24.12.2026). Fehlt dort eine Angabe, wird nichts umgestellt.
- **Stand.** Umgezogen sind `migrations/reader-legacy.js`, `checks/fhir-structure-check.js` und `checks/unit-check.js`, im Kern außerdem `crypto/sd-jwt.js`, `crypto/answer-key.js`, `crypto/health-link.js`, `crypto/health-link-open.js` und
  `transfers/link-address.js` (auch im Studio und auf der Abholseite). Die Abholseite liest auch die Hülle einer empfangenen Datei über
  `crypto/health-link-open.js` und verbindet daraus nur `content`; die Namen der Nachrichten an die Anwendung und den Typ des gespeicherten Dokuments
  nimmt sie aus der Zeile `link-share` des Moduls format-angaben, der Fertigungsschritt bricht ohne sie ab. Was sie beim Abholen fragt und was die
  Antworten bedeuten, steht in `transfers/health-link-receive.js`; Form, Typ und Endung der verschlüsselten Datei nennt `transfers/sealed-file.js`,
  auch für die Seite zum Ablegen. Abrufen und Entschlüsseln bleiben in der Seite. `crypto/credential-time.js` prüft in Kern, Lese-App, Studio und Aussteller,
  von wann bis wann ein signierter Nachweis gilt; ohne die Datei gilt keine Signatur (Probe `tests/credential-time.test.js`). Die vollständige Liste ist `tools/source-files.json`.
- **Ausgaben des Studios.** Fragebogen, Kontaktkarte der Stelle, Angaben zur Identität und Wertelisten baut je eine Datei unter `outputs/`; sie nennt auch Dateityp
  und Endung. Das Studio stellt nur zusammen, was hineingeht. Ohne die Datei entsteht keine Ausgabe in diesem Standard (Probe
  `tests/studio-ausgabewege-standard-pdf.test.js`). Welche Kennungen ein Beitrag tragen darf und welche Ausgabe geprüft wird, steht im Register des Studios.
- **Dateitypen einer Antwort.** Die Lese-App bietet eine Datei aus einer Antwort nur mit einem Typ aus `format-angaben` an (`answer.fileTypes`). Der Bau lässt nur JSON,
  XML und CSV zu.
- **Einheiten.** Der Kern liest keine Einheitentabelle und nennt kein Einheitenzeichen. Die Prüfung steht in `checks/unit-check.js`, die Tabelle im
  Prüfmodul der Art `einheiten@1`. Wie die Tabelle ihre Elemente und Merkmale nennt, sagt dasselbe Modul unter `tableForm`; die Prüfung nennt
  keinen dieser Namen. Fehlt eine der Angaben, ist eine Einheit nicht geprüft, nie gültig. Die Zeichen, die im Umbruch bei ihrer Zahl
  bleiben, nennt das Inhalts-Modul `sprach-rahmen` unter `einheitenkurzzeichen`.

```yaml
konformitaet:
  - aussage: >-
      Der Code zum Umstellen älterer Dateien steht nicht in der Lese-App; der Bau setzt ihn ein und bricht ab, wenn die Datei fehlt, geändert ist
      oder einen fremden Namen nutzt.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/source-files.test.js "[Source files] the reader source has no code for earlier versions, and the build puts the file in"
      - tests/source-files.test.js "[Source files·Check] a file that reaches for the depot, crypto, the page, the network or eval stops the build"
      - tests/source-files.test.js "[Source files·Build] a missing, changed or unlisted file and a damaged place stop the build"
  - aussage: >-
      Ohne die Datei nennt die Lese-App den Grund und zeigt von einer älteren Datei nur Angaben, deren heutigen Namen sie kennt; sensible und
      unbekannte Angaben hält sie zurück.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/source-files.test.js "[Source files·Reader] without the file the reader names the reason and shows the entries it knows by their present name"
      - tests/source-files.test.js "[Source files·Reader] without the file a sensitive field stays held back under its earlier name"
  - aussage: >-
      Die Namen von Bereichen, Listen und Feldern kommen aus dem Modul; ein anderes Modul wirkt ohne Änderung am Code, ein unvollständiges stellt nichts um.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/source-files.test.js "[Source files·Reader legacy] every name comes from the module: another module works without a change of code, an incomplete one converts nothing"
  - aussage: >-
      Der Code zum Prüfen einer Einheit steht nicht im Kern; ohne die Datei oder ohne Prüfmodul heißt eine Einheit nicht geprüft, nie gültig.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/einheiten-ucum.test.js "[Einheiten·Quelldatei] die Prüfung steht in einer Quelldatei; ohne sie ist keine Einheit gültig"
  - aussage: >-
      Die Zeichen, die im Umbruch bei ihrer Zahl bleiben, kommen aus dem Inhalts-Modul; ein anderes Modul wirkt ohne Änderung am Kern.
    zustand: erfuellt
    herkunft: U2-ADR-146, Nachtrag 23.12.2026
    pruefung:
      - tests/einheiten-ucum.test.js "[Einheiten·Form] wie die Tabelle ihre Elemente nennt, sagt das Modul; eine erfundene Tabelle wirkt ohne Änderung an der Prüfung"
      - tests/einheiten-ucum.test.js "[Einheiten·Zeichen] welche Zeichen bei ihrer Zahl bleiben, sagt das Modul"
```

## Nachtrag 23.12.2026: Lesen und Schreiben nach Angaben des Moduls

Der Motor aus dem Nachtrag vom 03.12.2026, Nr. 2 ist gebaut. Der Satz „Im Kern bleiben die Funktionen, die ein Format lesen und bauen“
(Nachtrag 22.12.2026) gilt für die hier genannten Formate nicht mehr.

- **Lesen** (`angaben-lesen.parse@1`). Das Modul nennt je Feld, wo der Wert steht: Alternativpfade, eine Auswahl nach Bedingung (`wo`), Werte beim
  Lesen (`werte`, `werteAus`), zusammengesetzte Texte (`verbinden`), Listeneinträge und ein `pruefverfahren` aus der festen Tabelle des Kerns
  oder die Beschreibung einer Prüfziffer (`{ verfahren: … }`, dieselbe Form wie im Rechtsraum-Modul); so nennt das Modul die Prüfung der IBAN.
- **Schreiben** (`angaben-schreiben.baue@1`). Das Modul nennt die Schlüssel der Datei und ihre Folge; die Angaben der Person kommen nur aus den festen
  Quellen des Kerns, mit den Filtern des Aufrufs. Ein Modul kann keinen Filter abschalten.
- **Umgestellt** sind CAMT.053, XMeld, ELSTER, XPersonenstand (Geburt und Sterbefall lesen, Sterbefall schreiben), FIM, die Bildungsangaben, der Auszug für
  den Erbschein und der Medikationsplan. Codes, Elementnamen und Beschriftungen stehen im Modul.
- **Kaputte Beschreibung.** Nennt eine Beschreibung etwas Unbekanntes, fällt der Eintrag beim Laden, statt eine Datei halb zu lesen.
- **`praefixe`** (Nr. 4) ist nicht gebaut: Keine heutige Ausgabe schreibt ein Präfix. Die Klausel bleibt offen.
- **Format-Module aus dem Depot** (`format-modul`) nutzen diese Bausteine nicht; für sie gelten ihre bisherigen Angaben.

Die Oberfläche zu drei Formaten folgt derselben Tabelle (`format-angaben`). Sie erkennt die Zeile an ihrem Merkmal, nicht an einem Namen:

- **`scan`**: ein Dokument über Code, Bild oder Datei importieren, mit mehreren Seiten und Vorschau (Medikationsplan, U2-ADR-524).
- **`personImport`**: eine Datei zu einer Person. Namens- und Datumsfelder, die Formate für die eigene und die andere Person und die Texte stehen im Modul.
  Zuordnen, Hinweis und Auswahl macht der Kern. Fehlt die Zeile, wird die Datei abgewiesen.
- **`answer`**: die Datei zu einer Antwort. Die Nachfrage bei einer fehlenden Pflichtangabe, ihre Codes und die Abschnitte der Seite stehen im Modul. Der
  Kern prüft sensible Angaben an einer einzigen Stelle, bevor er die Datei schreibt.
- **Auszug als XML:** Knopf und Aufbau folgen der Zeile des Moduls.
- **`showcase`**: was die Vorführung (U2-ADR-413) von einem Format zeigt: die Stationen mit Datei, Titel und gezeigten Einträgen, die Ausgabe als Link und die
  Dateiarten, die das Fenster als Text zeigt. Die Datei entsteht wie beim Export im Produkt, ohne Pauschal-Freigabe; das bleibt im Kern.

Eine unvollständige Zeile bricht den Bau ab.

### Dazu: die drei eigenen Nachweise (SD-JWT VC) stehen in ihren Modulen

Identität, Finanzen und Sozialversicherung schreiben und lesen über dieselben Bausteine; eigene Funktionen im Kern gibt es dafür nicht mehr. Die Dateien
bleiben gleich, bis zur Folge der Schlüssel.

- **Neue Quellen des Schreibers:** die Anschrift als ein Objekt (nach U2-ADR-467), die einzeln offenlegbaren Angaben, der Vermerk „in Vertretung
  eingetragen“ (U2-ADR-030), dazu für die Anzeige, was zurückgehalten und was nicht übernommen wurde. Das Modul nennt die Schlüssel. Der Schreiber
  gibt immer eine Selbstauskunft aus: Eine Angabe aus einem geprüften Nachweis bleibt draußen, und kein Modul und kein Aufrufer schaltet das ab.
- **Lesen:** `leser: "claims"` nimmt JSON oder die kompakte Form. Eine fremd signierte Form wird mit Grund abgewiesen. Straße, Postleitzahl und Ort nur aus
  Leerzeichen kommen nicht mehr als leere Angabe an.
- **Ländercodes:** Welche Angabe Ländercodes trägt, steht in der Zuordnung (`country-codes`). Die Werte neben ISO 3166-1 stehen in den Format-Angaben:
  `QS` ohne Staatsangehörigkeit, `QU` unbekannt (EUDI PID-Rulebook v1.7 §2.2, Tabelle Z. 105).
- **Leser und Schreiber `sd-jwt@1`** stehen in `formats/sd-jwt.js`, mit den Namen, die ein Modul nicht belegen darf.
- **Angebot für eine Anfrage (U2-ADR-502 Nr. 2):** Ein Ausgabe-Modul wird angeboten, wenn es unter `presentation` seinen Typ nennt. Der Kern prüft, dass
  die Datei diesen Typ trägt. Der Identitätsnachweis nennt keinen und wird nicht angeboten (Nr. 3).

### Nachtrag 24.12.2026: Altimport, eigene Nachweise und OpenID4VP

- **Merkmale fremder Dateien im Import früherer Fassungen** stehen als `foreign` im Format-Modul `vivodepot-beta`; der Kern nennt keine. Fehlen sie, bricht der Bau ab.
- **Die amtliche Währungsliste** liest `formats/currency-list.js`; Fassung und Fundstelle stehen als `official` im Modul `code-listen` (U2-ADR-480).
- **Der Datensatz zu einem Widerruf** (DPV) entsteht in `formats/dpv-consent.js`, das auch frühere Datensätze liest. Der Datensatz ist zeichengleich.
- **OpenID4VP** steht in `crypto/openid4vp.js`: Prüfung der Anfrage, Präsentation, Antwort-JWE und die Bindung der `client_id` (U2-ADR-502, Nachtrag 24.12.2026).
- **CSV und der Strom-Leser für XML** stehen in `formats/csv.js` und `formats/xml-stream.js`. Eine Formatdatei kann dafür Strom-Leser bringen (`streams`). Nennt ein
  Modul des Rezepts einen Leser oder Schreiber, den keine Datei liefert, bricht der Bau ab. JSON und XML als Baum bleiben als Träger der Zuordnungen im Kern.
- **Datenformat und Endung einer Ausgabe** stehen in den Format-Angaben (`module-form`, `outputKinds` und `outputEndings`). Eine Seite, ein Bild mit Skript und ein
  Skript weist der Kern weiter selbst ab, was ein Modul auch nennt.
- **Papierformate, Bausteine eines Datumsmusters und der frei vergebene Bereich der Ländercodes** stehen in den Format-Angaben (`pdf.sheetNames`,
  `module-form.dateParts`, `country-codes.userAssigned`). Fehlt der Bereich der Ländercodes, geht kein Code hinaus; der Bau bricht ohne diese Angaben ab.
- **Per Link geteilt** wird nur ein Original, dessen Art das Modul der Originale nennt. Eine zweite Prüfung allein für Bildungsnachweise gibt es im Kern nicht mehr;
  sie werden mit derselben Meldung abgewiesen (U2-ADR-443).
- **Was eine Formatdatei nicht mehr selbst weiß:** Die Pflichtsätze der Kurzakte (`fhir-ips.sentences`, `ips-vorsorge.sentences`, je Rolle `sentence`), der Name
  der Begriffszeile für die Weglaufgefährdung (`fhir-ips.wanderingTerms`) und der Text einer anderen Beziehung (`fhir.andereBeziehungText`) stehen in den
  Format-Angaben. Das Wort im `PRODID` eines Kalenders kommt aus dem Sprachmodul des Produkts (`icalendar.texte.calendar`). Fehlt eine Angabe, bricht der Bau ab.
  Ein Titel in mehreren Sprachen folgt der Sprache der Anwendung, dann der des Produkts.
- **Postleitzahl und Ort in einer Zeile:** Die Reihenfolge nennt der Rechtsraum. Eine Regel `anschrift.plzOrt` mit den benannten Gruppen `postcode` und `town` gibt
  sie vor, sonst gilt die Reihenfolge der Anschriftsteile im Modul der Bereiche. Die Reihenfolge der Namen bleibt am Feld der Person (U2-ADR-256).
- **Kennungen, die ein Fragebogen selbst bildet**, heißen in neuen Dateien `group-`, `step-`, `entry-` und `.hint`. Frühere Dateien mit deutschen Kennungen werden
  gelesen wie zuvor: Zugeordnet wird allein nach der Kennung einer eigenen Frage (`question-sheet.own.questionPrefix`).
- **Ein nur gehaltener Nachweis** (`bildungsnachweis.arten`) steht nie zugleich im Modul der Originale, sonst bricht der Bau ab.
- **Jede Formatdatei nennt ihren Standard** mit Fassung in einer Kopfzeile `Standard:`, eine ohne fremden Standard `Eigenes Format:`.
- **Dienste:** Einige Dateien der Dienstseiten sind selbst der Baustein für ihren Standard (die Liste steht in `tools/service-files.json`; für den Pod
  etwa `pod/solid-speicher.js` mit den Zugriffsregeln und `pod/lws-form.js` mit der Form eines Grants). Jede nennt Standard und Fassung in einer Kopfzeile `Standard:` und steht mit Prüfsumme in
  `tools/service-files.json`; weicht eine ab, bricht der Bau der Seiten ab. Die übrigen Skripte der Seiten nehmen den Medientyp von dort.
- **Feldnamen, die ein Grant nie trägt** (U2-ADR-512, `pod/lws.js`): Die Namen aus den Standards stehen in der Datei, die Wörter einer Sprache unter `geheimwoerter`
  im Sprachmodul. Es gelten die Wörter aller Sprachen. Fehlen sie, bricht der Bau ab, und die Brücke hält jeden Grant zurück.
- **Der Import einer Datei der Vorgänger-App** (b16) steht in `migrations/earlier-app.js`: Erkennung, Zuordnung, Sammel-Notiz und der eine Schlüssel, der nie
  übernommen wird, das Passwort für Angehörige; darüber entscheidet kein Modul. Bilddaten und Marker der alten App nennt das Modul `b16-schritte`. Der Satz vom 22.12.2026, die Erkennung bleibe bis zum Format-Modul im Kern, ist damit erledigt. Im
  Kern bleiben die Fragen an den Katalog (gibt es das Ziel, ist es sensibel) und die Stufe 51→52 eines eigenen Depots, die dieselbe Regel für die Zeilen
  aufruft. Fehlt die Datei, bricht der Bau ab. Zwei Proben halten Erkennung und Vollständigkeit des Imports.
