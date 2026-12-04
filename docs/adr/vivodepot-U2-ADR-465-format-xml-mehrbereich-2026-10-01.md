# U2-ADR-465 · Format-Module: Felder aus mehreren Bereichen, feste Werte, Namensraum aus dem Modul

**Status:** Akzeptiert, gebaut.
**Datum:** 01.10.2026 (Entwurf), ergänzt 05.10.2026 (`werte`, `teil`, `hinweis`; Nachtrag Anhänge), 16.10.2026 (Nachtrag JSON: Ziel als Liste, `schemaUri`), 04.11.2026 (Nachtrag Antragsangaben: `abgeleitet`, `antrag`; Nachtrag Vorprüfung: `pruefung`)
**Kategorie:** ARCHITEKTUR, STANDARDS
**Status heute:** gilt
**Betrifft:** `vivodepot.html` (`FORMAT_MODUL_SCHLUESSEL`, `_xmlKanalGrund`, `FORMAT_ZUORDNUNG_SCHLUESSEL`, `formatNamensraumFremd`, `formatModulPruefen`, `formatModulZuExportKanal`, `_FORMAT_HINWEIS_FORM`, `FORMAT_ANHANG_ROLLEN`, `FORMAT_VERTRETER_FELDER`, `formatAnhaengeAufloesen`, `formatVertreterAufloesen`, `formatAnhangKandidaten`, `_formatAnhangWahl`, `_formatPfadTeile`, `formatSchemaUriFremd`, `_FORMAT_SCHEMA_URI_FORM`, `FORMAT_ABLEITUNGEN`, `FORMAT_ANTRAG_TYPEN`, `formatAbleitungRechnen`, `formatAntragAntwortPruefen`, `formatPruefungFormPruefen`, `formatMusterUebersetzen`, `formatVorpruefung`, `_formatExportDownload`), die Wohnen-Vorlage, `docs/format-modul/format-modul-schema.json`, ein nicht öffentliches Werkzeug, `tools/fim-modul-erzeugen.mjs`, `tests/konformitaet/adapter/ajv-json-schema.mjs`.
**Bezug:** U2-ADR-257 (Schreiber `xml@1`), U2-ADR-145 (ein Einlassweg), U2-ADR-456 (FIM-Bezüge: Kennung, Fassung, Status), U2-ADR-030 (Selbstauskunft im Export), U2-ADR-013 („Meine Dokumente“), U2-ADR-468 (Urschrift der Vollmacht), U2-ADR-467 (getrennte Namen und Anschrift).

## Frage

Ein Eingang eines Zielsystems verlangt oft ein XML nach fremdem Schema, das Angaben aus mehreren Bereichen des Depots zusammenführt, feste Werte trägt und einen Namensraum hat. Erster Fall ist ein Antrag nach einem FIM-Stammdatenschema: antragstellende Person, bevollmächtigte Person und Gesundheitsangaben in einem Dokument, Namensraum nach dem XSD des Schemas. Trägt die Modulart `format` das, ohne dass der Kern das fremde Schema kennen muss?

## Entscheidung

1. **`bereich` je Zuordnung.** Ein Eintrag darf ein Feld aus einem anderen Bereich als `sektor` lesen. Das Feld muss in diesem Bereich existieren; ein Modul erfindet kein Feld. Nur in der Ausgabe: ein Import-Kanal schreibt in genau einen Bereich.
2. **`fest` je Zuordnung.** Ein Eintrag darf statt eines Felds einen festen Wert (Text, Zahl, Wahrheitswert) an ein Ziel schreiben. Nur in der Ausgabe. `feld` und `fest` zugleich sind ein Widerspruch und werden verworfen; ein Modul mit nur festen Werten gibt nichts aus dem Depot heraus und wird abgewiesen.
3. **Die Folge der Zuordnung ist die Elementfolge.** Ein XSD verlangt seine Folge; der Schreiber hält sie ein, indem er die Einträge der Reihe nach schreibt.
4. **Ein Filter, kein zweiter Weg.** Jedes Feld läuft einzeln durch `baueAusMapping` — sensibel nur mit Zustimmung, verifiziert-stämmige Werte nicht als Selbstauskunft. Die Erweiterung öffnet keinen Weg an diesem Filter vorbei.
5. **`namensraum` am Modul.** Ein Ausgabe-Modul mit dem Schreiber `xml@1` darf einen Namensraum nennen; der Kern schreibt ihn als Standard-Namensraum an die Wurzel. Das ist eine Aussage des Moduls über sein Ziel, nicht des Kerns (U2-ADR-257 bleibt: der Kern setzt von sich aus keinen).
6. **`wurzel` am Modul.** Ein XML-Ausgabe-Modul darf den Namen des Wurzelelements unmittelbar nennen statt als Pfad in `quelle`. Ein XML-Name darf Punkte tragen (das XSD eines FIM-Schemas nennt etwa `fim.S…`), ein Pfad nicht. `quelle` und `wurzel` zugleich sind ein Widerspruch.
7. **Ein fremder Namensraum nur mit verifizierter Signatur.** Jeder Namensraum außer dem eigenen (`urn:vivodepot:`, `https://vivodepot.de/`) behauptet einen fremden Standard — XÖV, FIM, XJustiz. Der Kern gibt einem solchen Modul nur dann einen Kanal, wenn der Einlassweg seine Signatur verifiziert hat (`ungeprueft === false`, gesetzt allein von `modulEinlassenGeprueft`). Ein selbst angedocktes oder unsigniertes Modul mit fremdem Namensraum bekommt keinen Kanal. Im Repo ist jedes Modul unsigniert; ein nicht öffentliches Werkzeug meldet dort jeden fremden Namensraum als Mangel.
8. **`werte` und `teil` je Zuordnung.** `werte` bildet den Rohwert eines Felds auf einen Wert der Codeliste des Ziels ab, `teil` nimmt Tag, Monat oder Jahr eines Datums. Beides nur in der Ausgabe, nicht beides zugleich. Ein vorhandener Rohwert ohne Eintrag in `werte` wird nicht geraten: er fehlt in der Datei und steht in `optionen._unabgebildet`, damit der Aufrufer ihn benennt.
9. **`hinweis` am Modul.** Ein XML-Ausgabe-Modul darf einen Hinweis tragen; der Kern schreibt ihn als Kommentar zwischen XML-Deklaration und Wurzel. So sagt die Datei selbst, was sie nicht ist — etwa „nicht einreichbar ohne Anhang“ —, ohne das Schema des Ziels zu berühren. Ein Hinweis mit `--`, mit `<`/`>` oder auf `-` endend wird abgewiesen, nicht umgeschrieben.

## Anwendungsfall FIM und die Lizenzauflage

Das erste Modul dieser Art bildet ein FIM-Stammdatenschema ab. Seine Struktur und seine Feldnamen sind Inhalt (Entscheid vom 01.10.2026). Sie stehen nur im Modul, nicht im Kern und nicht im öffentlichen Zuschnitt (ein Prüfer im Repo hält das: er sucht Schema-Markup und Verschachtelung im Kern und in jeder hinausgehenden Datei). Das Modul wird signiert eingelassen, nicht ab Werk ausgeliefert. **Bis die FITKO der Nutzung der Inhalte zugestimmt hat, wird es nur auf dem Gerät der Inhaberin vorgeführt und an niemanden herausgegeben** — nicht an Teilnehmende, nicht an Partner, nicht als Download. Die Signatur ändert an dieser Lizenzfrage nichts.

**Erste Stufe ohne Anhang (05.10.2026).** Ein Antrag verlangt Nachweise als Anhang (etwa den Nachweis der Vollmacht). Die erste Stufe schreibt keinen Anhang. Das FIM-Modul trägt darum den `hinweis` „nicht einreichbar ohne Anhang“, und sein `label` sagt dasselbe; die Datei gibt sich nirgends als einreichbar aus. Der Anhang folgt im Nachtrag unten.

## Nachtrag 05.10.2026 · Anhänge, eingebettet

**Frage.** Ein FIM-Datenfeld vom Datentyp `file` (XDatenfelder) wird im XSD des Umwandlers zu einem Element vom Typ `xs:anyType`. Wie kommt ein Nachweis, ein Bescheid oder ein Lichtbild aus „Meine Dokumente“ in die Datei, ohne dass das Modul eine Datei nennt und ohne dass ein Entwurf als Nachweis hinausgeht?

**Entscheidung.**

10. **`anhang` je Zuordnung: eine Rolle, nie eine Datei.** Ein Eintrag nennt die Rolle eines Anhangs aus der Kern-Liste `FORMAT_ANHANG_ROLLEN` (`bescheid`, `vollmacht-nachweis`, `lichtbild`) und wahlweise `pflicht`. Er steht allein, ohne `feld`, `fest`, `bereich`, `werte`, `teil`; jede Rolle höchstens einmal je Modul. Nur in der Ausgabe.
11. **Die Datei wählt und bestätigt die Person beim Export.** Der Export fragt je Rolle nach einer Datei aus „Meine Dokumente“; der Knopf ist die Bestätigung, dass es die Nachweise sind (wie `urschriftBestaetigt` bei ISiK, U2-ADR-468). Zur Wahl stehen nur Dateien, die Vivodepot nicht erzeugt hat; für den Nachweis der Vollmacht nur die Urschrift, auf die das Dokument der Vorsorgevollmacht zeigt; für das Lichtbild nur JPEG oder PNG. Programmatisch: `optionen.anhaenge = { rolle: Mappe-Kennung }`.
12. **Eingebettet als Base64.** Der Inhalt steht als `xs:base64Binary` im Element, ohne Leerraum. Mime-Typ und Dateiname gehen dabei verloren: `xs:anyType` gibt ihnen keinen Platz, und erfundene Attribute wären eine Behauptung über ein fremdes Schema.
13. **Keine Datei statt eines Platzhalters.** Ist ein Pflicht-Anhang nicht gewählt, ist die gewählte Datei ein Vivodepot-Entwurf, nicht die Urschrift der Vollmacht, von falscher Art oder ihr Inhalt kein Base64, entsteht keine Datei. Der Grund wird der Person gesagt (`anhang-unbestaetigt`, `anhang-ist-entwurf`, `anhang-keine-vollmacht`, `anhang-art-passt-nicht`, `anhang-datei-fehlt`, `anhang-inhalt-ungueltig`). Ein freiwilliger Anhang ohne Wahl fehlt einfach.
14. **`vertreter` je Zuordnung: die bevollmächtigte Person nur mit Nachweis.** Ein Eintrag darf ein Feld der bevollmächtigten Person nennen (`FORMAT_VERTRETER_FELDER`: getrennte Namen und Anschrift nach U2-ADR-467, nie aus `name` zerlegt). Ein Modul mit `vertreter` muss die Rolle `vollmacht-nachweis` tragen. Geschrieben werden diese Felder nur, wenn der Nachweis bestätigt beiliegt; ohne ihn fehlt die ganze Gruppe, es gibt keinen Antrag in Vertretung ohne Nachweis. Nennt die Vollmacht keine, mehrere oder eine als „Privat“ markierte Person, entsteht keine Datei (`vertreter-fehlt`, `vertreter-mehrere`, `vertreter-privat`).
15. **Der Erzeuger.** `tools/fim-modul-erzeugen.mjs` ordnet ein `xs:anyType`-Element nur über eine Rolle zu und übernimmt `pflicht` aus dem XSD. In einer Gruppe, die fehlen darf, ist ein Anhang nicht Pflicht. Ein `hinweis` ist nur noch verlangt, solange ein Pflicht-Anhang ohne Zuordnung bleibt.

**Wie ein Anhang in der Fachdaten-Instanz steht, ist amtlich offen.** Gesucht am 05.10.2026 und unabhängig gegengelesen, keine Regel gefunden in:

- XDatenfelder 2.0 (IT-Planungsrat, Beschluss 2019/15): `file` steht nur als Codelistenwert „Anlage (Datei)“. Weg: Spezifikation als Text, Suche nach „file“ und „Anlage“, Abschnitt zu den Datentypen lesen.
- XDatenfelder 3.0.0, Spezifikation (XRepository, `urn:xoev-de:fim:standard:xdatenfelder_3.0.0`): `maxSize` und `mediaType` nur bei Datenfeldern vom Typ `file`, nichts zur Darstellung in den Antragsdaten. Weg: Abschnitte zu Datentyp, `maxSize` und `mediaType`.
- FIT-Connect, Metadatenschema 1.4.0 (schema.fitko.de/fit-connect/metadata/1.4.0): Anlagen reisen getrennt von den Fachdaten (`contentStructure.attachments`, je Anlage `attachmentId`, `hash`, `mimeType`, `filename`, `purpose`); `contentStructure.data` nennt Hash, Signatur und Fachdatenschema, keinen Verweis auf eine Anlage (`fragments` an einer Anlage sind ihre Teilstücke). Weg: `contentStructure` im Schema.
- XFall-Container 3.0 (XRepository): ein Dokument trägt `content` als `xs:base64Binary` oder einen externen Verweis — das ist die Hülle, nicht der Fachdatensatz. Weg: Typ des Dokuments im XSD des Containers.
- XFall 4, Steckbrief-Anlage: Anlagen im Container, keine Vorgabe für die Fachdaten. Weg: Abschnitt zu Anlagen.
- Umwandler des FIM-Portals (`/tools/xdf2-xsd-converter`, s. `tools/fim-schema-beschaffen.mjs`): er schreibt ein `file`-Feld als Element vom Typ `xs:anyType`, ohne Vorgabe für den Inhalt. Weg: die Elemente mit `type="xs:anyType"` im erzeugten XSD.

Die Wahl „eingebettet“ folgt der Form von `content` im XFall-Container. Eine getrennte Übertragung mit FIT-Connect-Metadaten ist ein eigener Schritt beim Einreichweg. Die Frage an die FITKO, ob eingebettet oder als Verweis auf eine getrennte Anlage, steht.

**Was KoSIT hier belegt.** `xs:anyType` nimmt jeden Inhalt an. Ein KoSIT-Grün belegt für die Datei mit Anhängen das Schema der übrigen Elemente und dass ein Pflicht-Anhang da ist — nicht die Form des Anhangs. Die Form halten zwei eigene Proben: der byte-gleiche Rundlauf und eine Base64-Regel, die nicht aus KoSIT und nicht aus dem Kern kommt.

## Nachtrag 16.10.2026 · FIM als JSON: Ziel als Liste von Pfadstufen, `schemaUri`

**Frage.** Das FIM-Portal liefert je Leistung auch ein JSON-Schema (draft 2020-12). Seine Schlüssel sind Kennung und Fassung
(`G99000002V1.0`), Gruppen verschachtelt über `$defs`. Der Schreiber baut die Ausgabe aus Zielpfaden, die er an Punkten
trennt; ein Zielpfad `G99000002V1.0.F99000003V1.0` ist mehrdeutig. Dieselbe Hürde löste Nr. 6 für den XML-Wurzelnamen; für
JSON trifft sie jede Stufe. Weg zum Nachsehen der Form: die Schlüssel unter `properties` und `$defs` eines Schemas von
schema.fim.fitko.net; im Repo die erfundene Form `tests/fixtures/fim-schema/S99000001_V1.0.schema.json`.

**Entscheidung.**

16. **`ziel` darf eine Liste von Pfadstufen sein**, additiv neben dem Punkt-Pfad (`["G99000002V1.0", "F99000003V1.0"]`). Jede
    Stufe ist fremde Eingabe und wird geprüft wie ein Teilstück des Strings: Text, nicht leer und nicht nur Leerraum, keine
    davon `__proto__`, `constructor` oder `prototype`, höchstens 64 Stufen (`_formatPfadTeile`). Eine Stufe mit Punkt gibt es
    nur in der Listenform; der Punkt-String trennt weiter an jedem Punkt. Das gilt für `json@1` und `xml@1` gleich, für XML
    bleibt der Test auf XML-Namen je Stufe. Geschrieben wird mit derselben Funktion wie bisher (`_formatPfadSchreiben`: nur
    eigene Eigenschaften, nie entlang der Prototypenkette). Beim Einlesen ist die flache Zwischenebene nach der Stelle der
    Zuordnung geschlüsselt, damit zwei Listen nie auf denselben Schlüssel fallen.
17. **`schemaUri` am Modul: nur die Angabe.** Ein Ausgabe-Modul (jeder Schreiber) darf die Kennung des Schemas nennen, das
    seine Ausgabe erfüllen soll. Feste Form: `https://`, Host in Kleinbuchstaben, ein Pfad ohne Anfrage, Fragment,
    Anmeldedaten und Leerraum (`_FORMAT_SCHEMA_URI_FORM`). Der Kern löst sie nie auf und ruft kein Netz; der Kanal trägt sie
    unverändert weiter (`kanal.schemaUri`), damit ein späterer Schritt sie nutzen kann. An einem Eingabe-Modul wird sie
    abgewiesen (`schemaUri-ohne-ausgabe`).
18. **Eine fremde `schemaUri` nur mit verifizierter Signatur**, wie ein fremder Namensraum (Nr. 7): jede Adresse außerhalb von
    `https://vivodepot.de/` behauptet einen fremden Standard. Ohne Beleg der Ladeprüfung (`modulBelegGeprueft`) und nicht
    nach Inhalt ab Werk gibt `formatModulZuExportKanal` keinen Kanal. Im Repo meldet ein nicht öffentliches Werkzeug ein
    Modul mit fremder `schemaUri` als Mangel.
19. **Der Prüfer in der Suite ist Ajv** (8.20.0, exakt in `package.json` und `package-lock.json`; `ajv/dist/2020`, strict mode
    in der Standard-Einstellung, offline: kein Nachladen, Verweise nur innerhalb des Schemas). Adapter
    `tests/konformitaet/adapter/ajv-json-schema.mjs`, Registerzeile `fim-leistungsschema-json`. Die Probe prüft gegen das
    erfundene Schema S99000001 (per SHA-256 in der Probe gepinnt); echte Schemas laufen per `VD_FIM_JSON_SCHEMA` und
    `VD_FIM_JSON_MODUL` außerhalb des Repos, wie beim KoSIT-Lauf.
20. **Der Erzeuger kennt den JSON-Weg.** `tools/fim-modul-erzeugen.mjs --json-schema` liest Blätter, Pflicht und
    Aufzählungen aus dem Schema (Verweise nur `#/$defs/…`), schreibt Listen-Ziele und setzt `schemaUri` auf die `$id`.
    Anhänge und `vertreter` trägt nur der XSD-Weg; `teil` nur an einem Zahlfeld.

**Grenzen, benannt.** Echte FIM-Schemas tragen vereinzelt `format: date`; Ajv übersetzt das im strict mode nur mit
ajv-formats, das nicht eingebunden ist — der Lauf scheitert dann laut, er winkt nicht durch (Weg: `pruefer()` aus dem
Adapter auf das Schema der Leistung anwenden). Die Prüfung in der App vor dem Versand gegen das Schema im Modul ist ein
eigener Schritt; dieser Nachtrag prüft nur in der Suite. Die Lizenzauflage oben gilt für das JSON-Schema einer Leistung
unverändert.

## Nachtrag 04.11.2026 · Angaben für einen Antrag: `abgeleitet` und `antrag`

**Frage.** Ein Leistungsschema verlangt neben Lebensdaten Angaben, die eine Person nicht dauerhaft führt: Steuerfragen
(„Einnahmen vorhanden?“, „Umzug geplant?“), Erklärungen (Kenntnisnahme, Datum) und Angaben, die nur für diesen einen Antrag
gelten. `fest` trägt sie nicht: Ein fester Wert gilt für alle Personen, und „Umzug geplant: nein“ als fester Wert wäre eine
erfundene Angabe in einem Antrag an eine Behörde. Ein neues Feld im Register trägt sie auch nicht, denn die Person führt
diese Angabe nicht.

**Entscheidung.**

21. **`abgeleitet` je Zuordnung: eine Regel aus der festen Liste des Kerns und ein Feld.** `FORMAT_ABLEITUNGEN` kennt genau
    `nichtLeer` (das Feld trägt etwas), `gleich` (der Rohwert ist `wert`) und `ausListe` (der Rohwert steht in `liste`).
    Ergebnis ist ja/nein. Das Modul nennt Regel, Feld und wahlweise `bereich`; es bringt keinen Code mit. Ein unbekannter
    Schlüssel, eine unbekannte Regel oder ein Feld, das es nicht gibt, wird abgewiesen (`zuordnung-abgeleitet`).
22. **Aus Zurückgehaltenem wird kein „nein“.** Das Feld läuft durch denselben Filter wie jedes andere (sensibel nur mit
    Zustimmung). Gibt der Filter es nicht heraus, fehlt die Angabe und steht in `optionen._unabgebildet`. Ebenso bei `gleich`
    und `ausListe` an einem leeren Feld. Nur `nichtLeer` an einem leeren Feld ergibt „nein“.
23. **`antrag` je Zuordnung: eine Frage beim Erzeugen.** Die Frage trägt `id`, `frage`, `typ` aus `FORMAT_ANTRAG_TYPEN`
    (`janein`, `text`, `datum`, `auswahl` mit `werte`), wahlweise `pflicht`. An einer ja/nein-Frage trägt sie wahlweise
    `vorschlag` in der Form von `abgeleitet`. Der Kanal legt die Fragen offen (`kanal.antragsfragen`) und rechnet die
    Vorschläge (`kanal.antragVorschlaege`). Die Antworten kommen über `optionen.antrag = { id: antwort }`. In die Datei geht
    die Antwort in der Form ihres Typs, bei der Auswahl der Code.
24. **Die Antworten gehen nicht ins Depot.** Sie leben nur in den Optionen eines Erzeugens. Wer dieselbe Datei noch einmal
    erzeugt, wird erneut gefragt.
25. **Keine Datei statt einer erfundenen Antwort.** Fehlt eine Pflichtantwort oder passt eine Antwort nicht zum Typ
    (`antrag-fehlt`, `antrag-ungueltig`, in `optionen._antragGruende`), entsteht keine Datei. Eine freiwillige Frage ohne
    Antwort fehlt einfach. Beide Formen stehen allein, nur mit `ziel`, nur in der Ausgabe; jede `id` höchstens einmal je
    Modul (`antrag-id-doppelt`).

Der Schritt „Angaben für diesen Antrag“ in der Oberfläche, nach dem Muster der Wahl der Anhänge, ist ein eigener Schritt.
Bis er steht, sagt der Export ohne Antworten nur, dass keine Datei erstellt wurde.

## Nachtrag 04.11.2026 · Vorprüfung im Produkt: `pruefung`

**Frage.** Die amtliche Prüfung einer FIM-Datei ist KoSIT gegen das XSD der Leistung. KoSIT ist Java und steht nicht im Produkt;
eine volle XSD-Prüfung im Browser bräuchte eine Bibliothek (Größe, Lieferkette). Wie erfährt die Person vor dem Speichern, dass
ihre Datei eine Regel des Antrags verletzt?

**Entscheidung.**

26. **`pruefung` am Modul: die Regeln aus dem XSD, als flache Liste.** Der Erzeuger (`tools/fim-modul-erzeugen.mjs`) schreibt je
    Element des XSD in Dokumentfolge einen Eintrag: `ziel`, wahlweise `name` (aus `xs:documentation`), `min`, `max` (`null` =
    unbegrenzt), und entweder `gruppe: true` oder `typ` (Basistyp, `anhang` für `xs:anyType`) mit wahlweise `laenge`, `bereich`,
    `werte`, `muster`. Flach, weil der Einlass eine Verschachtelung tiefer als sechs Stufen als Code wertet. Nur an einem
    Ausgabe-Modul mit `xml@1` und `wurzel` (`pruefung-ohne-xml`); eine falsche Form verwirft das ganze Modul (`pruefung`), denn ein
    Kanal, dessen Vorprüfung still fehlt, sähe geprüft aus. Der Erzeuger lehnt einen Basistyp ab, den die Vorprüfung nicht kennt.
27. **Die Vorprüfung ist eine Teilmenge der XSD-Prüfung, im Kern, ohne Bibliothek.** `formatVorpruefung` prüft den Wertebaum, den
    der Schreiber schreibt: Pflicht (nur, wenn die Elterngruppe in der Datei steht), Anzahl, Reihenfolge, unbekannte Elemente,
    Datentyp, Länge, Bereich, Aufzählung und Muster. Ein doppeltes Ziel oder eine fehlende Elterngruppe in den Regeln scheitert
    geschlossen: ein Element ohne Regel ist `unbekannt`.
28. **Muster nur in enger Form.** `formatMusterUebersetzen` nimmt Zeichen, Zeichenklassen, Gruppen, `|` und die Quantoren `?`,
    `*`, `+`, `{m,n}`, verankert am ganzen Wert. Eine Gruppe mit Quantor darf weder einen Quantor noch `|` enthalten (Rückverfolgung
    ohne Ende). `^` und `$` sind im XSD gewöhnliche Zeichen; bis zur Messung mit KoSIT gilt ein Muster mit ihnen als nicht
    vorgeprüft. Ein Feld mit einem Muster außerhalb dieser Form steht unter `ungeprueft`, nie als grün, und die Person sieht es.
29. **Keine Datei bei einem Fehler.** Verletzt die Ausgabe eine Regel, speichert der Export nichts; die Liste nennt je Feld den
    Namen und ob die Angabe fehlt, falsch steht oder der Wert nicht passt. Der Kanal füllt `optionen._vorpruefung` nur, wenn der
    Aufrufer danach fragt; die Datei selbst ändert sich nicht.
30. **KoSIT bleibt die amtliche Prüfung.** Die Vorprüfung ersetzt sie nicht. Ein Gleichlauf an der erfundenen Leistung hält fest,
    dass jede Datei, die die Vorprüfung ablehnt, auch KoSIT ablehnt, und die gültige bei beiden gültig ist.

Die Ansicht der Datei („Was diese Datei enthält“, mit der Herkunft jedes Werts) ist ein eigener Schritt (Nachtrag W6b).

## Nachtrag 06.11.2026 · „Was diese Datei enthält“: Herkunft jedes Werts (W6b)

**Frage.** Eine Datei für einen Antrag mischt Werte aus dem Depot, berechnete Werte, Antworten auf Fragen des Antrags, feste
Werte des Moduls, Anhänge und Angaben der Vertretung. Wie sieht die Person vor dem Speichern, was in die Datei geht und woher?

**Entscheidung.**

31. **Die Herkunft entsteht dort, wo der Wert geschrieben wird.** Fragt der Aufrufer mit `optionen._herkunft = []`, legt der
    Kanal je geschriebenem Ziel genau eine Zeile `{ ziel, name, herkunft, quelle, wert }` ab; `herkunft` ist `depot`,
    `abgeleitet`, `antrag`, `fest`, `anhang` oder `vertreter`. Ein Feld, das der Filter zurückhält, ergibt keine Zeile. Der Name
    kommt aus `pruefung`, sonst aus der Frage des Antrags, sonst aus dem Feld des Depots. Ohne Nachfrage ändert sich die Datei nicht.
32. **Vor dem Speichern eine zugeklappte Liste.** Der Kanal trägt `inhaltAnsicht`; `_formatExportDownload` zeigt dann zuerst
    „Was diese Datei enthält ›“ mit der Zahl je Herkunft als Text-Chip, aufgeklappt je Wert Name, Wert und Herkunft. Erst
    „Speichern“ schreibt die Datei. Eine Zeile aus dem Depot führt zum Feld. Die Vertretung trägt ein Symbol. Kein Erklärsatz.
33. **Bei einem Fehler der Vorprüfung** stehen die Fehler als eigener offener Block oben, darunter dieselbe Liste; der
    beanstandete Wert trägt ein Warnzeichen mit Beschreibung für Vorleseprogramme. Eine Datei entsteht weiter nicht (Punkt 29).

## Nachtrag 08.11.2026 · Die Lizenzauflage ist aufgehoben

**Lage.** Die FITKO hat am 04.11.2026 telefonisch Auskunft gegeben: Die Inhalte des FIM-Portals darf jeder nutzen. Die Inhaberin hat am 08.11.2026 entschieden, danach zu verfahren.

**Entscheidung.**
- Die Auflage aus dem Abschnitt „Anwendungsfall FIM und die Lizenzauflage“ entfällt: Ein FIM-Modul darf ausgeliefert und herausgegeben werden. Der Satz dort, die Signatur ändere an der Lizenzfrage nichts, und der letzte Satz im Nachtrag vom 05.10.2026 gelten damit nicht mehr. Der alte Text bleibt als Verlauf stehen.
- Das Modul trägt den Vermerk „Nutzung nach Auskunft der FITKO (Telefonat 04.11.2026), frei für alle“.
- Unverändert bleibt die Bauregel Gerüst und Modul: Struktur und Feldnamen eines Schemas stehen im Modul, nicht im Kern. `tools/fim-schema-inhalt-pruefen.js` prüft deshalb weiter den Kern, aber nicht mehr die übrigen Dateien des öffentlichen Zuschnitts.

## Nachtrag 05.11.2026 · Datum des Antrags, Feld für die Unterschrift, ja/nein als Code

Ein Leistungsschema verlangt ein Datum als Zeitpunkt (`xs:dateTime`), ein Element für die Unterschrift (`xs:anyType`, Pflicht)
und bei Steuerfragen die Codes einer Codeliste. Gemessen mit KoSIT am Wohngeld-Schema: ohne diese drei Formen blieb eine Datei
des Kerns ungültig.

31. **`heute` und `zeitpunkt`.** `FORMAT_ABLEITUNGEN` kennt die Regel `heute`: das Datum des Geräts, ohne Feld und ohne
    Bereich; nie als Vorschlag einer ja/nein-Frage. `FORMAT_TEILE` kennt den Teil `zeitpunkt`: aus `JJJJ-MM-TT` wird
    `JJJJ-MM-TTT00:00:00`, an einem Feld und an `heute`. Ein Datum, das nicht vollständig ist, ergibt keinen Wert.
32. **`leer`.** Eine Zuordnung `{ leer: { beschriftung }, ziel }` schreibt ein leeres Element, das bei der Stelle ausgefüllt
    wird. Sie steht allein, nur in der Ausgabe; der Erzeuger setzt sie nur an ein Pflicht-Element vom Typ `xs:anyType`. Die
    Person sieht im Schritt „Angaben für diesen Antrag“ am Feld, dass es leer bleibt. Der Kern schreibt die Datei nur, wenn
    der Aufrufer das bestätigt (`leerGesehen`); sonst entsteht keine Datei, und der Grund `leer-ungesehen` ist benannt. Ein
    Feld bleibt also nie still leer.
33. **ja/nein als Code.** An `abgeleitet` (Regeln `nichtLeer`, `gleich`, `ausListe`) und an einer Antragsfrage vom Typ
    `janein` darf `werte: { ja, nein }` stehen, genau diese zwei Schlüssel. Dann steht der Code in der Datei statt
    `true`/`false`. Die Person beantwortet weiter ja oder nein; ein Vorschlag aus dem Depot bleibt ja/nein und trägt keine
    Codes. Der Erzeuger verlangt, dass die Codes in der Aufzählung des Elements stehen.

## Nachtrag 04.11.2026 · Mietangaben an der Hauptwohnung im Feldregister

**Frage.** Ein Leistungsschema zum Wohnen fragt nach Angaben, die eine Person dauerhaft führt und die das Register nicht
kennt: welche Kosten in der Miete stecken, ob jemand einen Mietzuschuss zahlt, wie viel Fläche beruflich genutzt wird und
wer mit im Haushalt wohnt. Ein Antragsschritt (Nr. 23) trägt sie nicht, denn sie gelten über einen Antrag hinaus.

**Entscheidung.**

34. **Die Hauptwohnung führt die Mietangaben selbst.** `housing` bekommt in der Sektion `wohnen-haupt` die Beträge, die in
    der Miete stecken (`heatingCostsInRent`, `hotWaterCostsInRent`, `garageCostsInRent`, `parkingSpaceCostsInRent`,
    `serviceChargeFlatRate`, `householdEnergyCosts`), die Nebenkosten an Dritte (`costsPaidToThirdParties`), den
    Mietzuschuss (`rentSubsidyProvider`, `rentSubsidyAmount`, `rentSubsidyFrom`, `rentSubsidyUntil`), die beruflich
    genutzte Fläche (`commercialUseArea`) und die Liste `subtenants` (Verhältnis, Größe des Zimmers, Lebensmittelpunkt,
    seit wann, Anteil an den Nebenkosten). Die Mietangaben stehen nur bei Miete; Fläche und Mitbewohner gibt es auch im Eigentum.
    Alle stehen auf der Ebene `modul`; Beträge sind sensibel.
    Ein Format-Modul ordnet diese Felder wie jedes andere zu; der Kern kennt kein Leistungsschema.

## Nachtrag 05.11.2026 · Angaben der Meldebehörde bei der Anmeldung im Feldregister

**Frage.** Die Anmeldung einer Wohnung fragt nach Angaben, die das Register nicht kennt: wann die Person eingezogen ist, ob
der Wohnungsgeber auch Eigentümer ist, wer sonst Eigentümer ist, das Zuordnungsmerkmal einer elektronischen Bestätigung des
Wohnungsgebers und der Doktorgrad. Die Person führt sie dauerhaft; ein Antragsschritt (Nr. 23) trägt sie nicht.

**Entscheidung.**

35. **Hauptwohnung und Person führen die Angaben der Anmeldung.** Je Feld die Rechtsgrundlage im Bundesmeldegesetz und das
    Datenfeld im FIM-Baukasten (Schema S13000247 1.0, Leistung 99115005104000), auf das ein Bezug zeigen wird:

    | Feld | BMG | FIM-Datenfeld | sichtbar |
    |---|---|---|---|
    | `housing.moveInDate` | § 3 Abs. 1 Nr. 13, § 19 Abs. 3 Nr. 2 | F13001522 1.0 | immer |
    | `housing.landlordIsOwner` (ja/nein) | § 19 Abs. 3 Nr. 1 | F13001541 1.0 | bei Miete |
    | `housing.ownerName` | § 19 Abs. 3 Nr. 1 | F13001563 1.0 | wenn der Wohnungsgeber nicht Eigentümer ist |
    | `housing.landlordConfirmationCode` (sensibel) | § 19 Abs. 4 | F13001561 1.0 | bei Miete |
    | `identity.academicDegree` | § 3 Abs. 1 Nr. 4 | F60000229 2.0 | immer |

    Alle stehen auf der Ebene `modul`. Name und Anschrift des Wohnungsgebers (§ 19 Abs. 3 Nr. 1) trägt die verwiesene Person
    (`landlordPropertyManagement`); eigene Anschriftfelder am Wohnen bekommt der Wohnungsgeber nicht. Die Anschrift des
    Eigentümers folgt mit der Personen-Anschrift. Weitere Wohnungen (`furtherHomes`) bekommen hier keine Unterfelder; die
    Nebenwohnung ist ein eigener Schritt. Die FIM-Datenfelder
    stehen gepinnt in `bereiche/bezuege-quellen.json`; die Bezugszeilen folgen in `bereiche/bezuege.json`. Felder mit dem
    Status „in Bearbeitung“ tragen dort höchstens den Grad `naeherung`.

## Nachtrag 05.11.2026 · Anhang-Rollen für Nachweise zum Wohnen

27. **Fünf weitere Rollen.** `FORMAT_ANHANG_ROLLEN` kennt zusätzlich `betreuungsurkunde`, `aufenthaltstitel-nachweis`,
    `mietnachweis`, `nachweis-kinderbetreuung` und `nachweis` (allgemein). Jede nimmt jede Dateiart und verlangt keine
    Urschrift; die Prüfung je Rolle bleibt dieselbe (bestätigt, kein Entwurf, Art passt). Kern, Schema des Format-Moduls
    und Erzeuger führen dieselbe Liste; jede Rolle hat einen eigenen Wortlaut in Deutsch und Englisch.

## Nachtrag 11.11.2026 · Mehrere Namensräume in einem Dokument: `namensraeume`

28. **Ein Namensraum je Elementpfad.** Ein Fachschema kann Elemente aus mehreren Namensräumen verlangen, der
    Notfalldatensatz der gematik zum Beispiel zwei. `namensraeume` am XML-Ausgabe-Modul mit `wurzel` ordnet Elementpfaden, relativ
    zur Wurzel, je einen Standard-Namensraum zu. Das Element trägt ihn als `xmlns`, seine Kinder erben ihn, bei einer Wiederholung
    trägt ihn jedes Element. Ein Präfix entsteht nicht, ein Pfad ohne Wert erfindet kein Element.
29. **Dieselbe Bedingung wie an der Wurzel.** Ein fremder Namensraum an einem Pfad gibt nur mit verifizierter Signatur oder
    ab Werk einen Kanal (Nr. 7). Eine falsche Form verwirft das Modul mit dem Grund `namensraeume` oder
    `namensraeume-ohne-xml`.

## Was diese Entscheidung nicht leistet

Sie liest keine Datei nach fremdem Schema zurück (Import bleibt ein Bereich, ohne feste Werte). Sie prüft nicht vollständig, ob ein Modul das Schema seines Namensraums wirklich erfüllt — das tut ein Prüfer am erzeugten Dokument (für FIM: KoSIT gegen das XSD des Schemas); die Vorprüfung (Nachtrag W6) ist eine Teilmenge davon. Sie setzt kein Präfix.

```yaml
konformitaet:
  - aussage: >-
      Felder aus zwei Bereichen und feste Werte werden in der Folge der Zuordnung geschrieben.
    zustand: erfuellt
    herkunft: U2-ADR-465 (01.10.2026)
    pruefung:
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465] Felder aus zwei Bereichen und ein fester Wert, in der Folge der Zuordnung"
  - aussage: >-
      Jedes Feld läuft durch denselben Filter; ein sensibles Feld fehlt ohne Zustimmung.
    zustand: erfuellt
    herkunft: U2-ADR-465 (01.10.2026)
    pruefung:
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465] der eine Filter bleibt: ein sensibles Feld aus dem zweiten Bereich fehlt ohne Zustimmung"
  - aussage: >-
      Ein fremder Namensraum nur mit verifizierter Signatur; ein unsigniertes Modul mit urn:xoev-de bekommt keinen Kanal,
      und im Repo trägt kein Modul einen fremden Namensraum.
    zustand: erfuellt
    herkunft: U2-ADR-465 (01.10.2026)
    pruefung:
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465·Rot-Beweis] ein unsigniertes Modul mit urn:xoev-de-Namensraum bekommt keinen Kanal"
      - tests/standardnamen-schutz.test.js
        "[Standardnamen·Namensraum·Rot-Beweis] ein unsigniertes Modul mit urn:xoev-de-Namensraum fällt, der eigene nicht"
  - aussage: >-
      Ein Wurzelname mit Punkten wird über `wurzel` geschrieben; `quelle` und `wurzel` zugleich werden abgewiesen.
    zustand: erfuellt
    herkunft: U2-ADR-465 (01.10.2026)
    pruefung:
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465] `wurzel` nennt einen Wurzelnamen mit Punkten, wie ihn das XSD eines FIM-Schemas verlangt"
  - aussage: >-
      `werte` bildet den Rohwert ab, `teil` zerlegt ein Datum; ein Rohwert ohne Eintrag wird nicht geraten, sondern benannt.
    zustand: erfuellt
    herkunft: U2-ADR-465 (05.10.2026)
    pruefung:
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465] werte bildet den Rohwert ab, teil zerlegt das Datum; gelesen wird der Rohwert, nicht die Beschriftung"
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465·Rot-Beweis] ein Rohwert ohne Eintrag wird nicht geraten: er fehlt und steht in optionen._unabgebildet"
  - aussage: >-
      Der Hinweis des Moduls steht als Kommentar in der Datei selbst; ein Hinweis, der kein gültiger XML-Kommentar wäre,
      oder einer an einem anderen als dem XML-Schreiber wird abgewiesen.
    zustand: erfuellt
    herkunft: U2-ADR-465 (05.10.2026)
    pruefung:
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465] `hinweis` steht in der Datei selbst, als Kommentar zwischen Deklaration und Wurzel"
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465·Rot-Beweis] `hinweis`: kein „--“, nicht auf „-“ endend, nur am XML-Ausgabe-Modul"
  - aussage: >-
      Das Base64 eines Anhangs ergibt byte-gleich die Datei aus „Meine Dokumente“ und ist xs:base64Binary nach einer
      eigenen Regel, nicht nach dem Urteil des Validators.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.10.2026)
    pruefung:
      - tests/fim-anhang.test.js
        "[FIM-Anhang·Rundlauf] das Base64 im Element ergibt byte-gleich die Datei aus „Meine Dokumente“, je Rolle"
      - tests/fim-anhang.test.js "[FIM-Anhang·Base64·Rot-Beweis] die eigene Regel weist ab, was kein xs:base64Binary ist"
  - aussage: >-
      Ohne gewählten Pflicht-Anhang, mit einem Vivodepot-Entwurf oder mit einer anderen Datei als der Urschrift der
      Vorsorgevollmacht entsteht keine Datei, und der Grund wird gesagt.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.10.2026)
    pruefung:
      - tests/fim-anhang.test.js "[FIM-Anhang·Rot-Beweis] ohne gewählten Pflicht-Anhang keine Datei, der Grund ist benannt"
      - tests/fim-anhang.test.js
        "[FIM-Anhang·Rot-Beweis] ein Entwurf aus Vivodepot ist kein Nachweis — am Kennzeichen und am Merkmal in der Datei"
      - tests/fim-anhang.test.js
        "[FIM-Anhang·Rot-Beweis] als Nachweis der Vollmacht zählt nur die Urschrift der Vorsorgevollmacht"
      - tests/fim-anhang.test.js
        "[FIM-Anhang·Wahl] der Dialog gibt die gewählte Datei weiter; ohne Pflicht-Anhang entsteht keine Datei, die Gründe stehen da"
  - aussage: >-
      Die bevollmächtigte Person steht nur mit bestätigtem Nachweis der Vollmacht in der Datei.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.10.2026)
    pruefung:
      - tests/fim-anhang.test.js "[FIM-Anhang] ohne Nachweis der Vollmacht kein Antrag in Vertretung: die Gruppe fehlt ganz"
      - tests/fim-anhang.test.js
        "[FIM-Anhang·Rot-Beweis] eine private, mehrere oder keine bevollmächtigte Person: keine Datei, der Grund ist benannt"
  - aussage: >-
      Die Datei mit eingebetteten Anhängen erfüllt das XSD der Leistung; ohne den Pflicht-Anhang lehnt der Validator ab.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.10.2026)
    pruefung:
      - tests/kosit-validator-lauf.test.js
        "[KoSIT·Lauf] die Datei des Kerns mit eingebetteten Anhängen erfüllt das Schema der Leistung"
      - tests/kosit-validator-lauf.test.js "[KoSIT·Lauf·Rot-Beweis] ohne den Pflicht-Anhang lehnt KoSIT die Datei ab"
  - aussage: >-
      Der Erzeuger ordnet Anhänge nur über eine Rolle zu, übernimmt `pflicht` aus dem XSD und verlangt einen Hinweis nur
      bei einem Pflicht-Anhang ohne Zuordnung.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.10.2026)
    pruefung:
      - tests/fim-modul-erzeugen.test.js
        "[FIM-Modul·Rot-Beweis] Pflicht-Anhang ohne Zuordnung und ohne hinweis: kein Modul; mit hinweis eine benannte Lücke"
  - aussage: >-
      Ein Ziel als Liste von Pfadstufen trägt Schlüssel mit Punkt in json@1 und xml@1; der Punkt-String trennt weiter.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (16.10.2026)
    pruefung:
      - tests/fim-json-schema-weg.test.js "[U2-ADR-465·Liste] json@1: Stufen mit Punkt werden Schlüssel, nicht Trennstellen"
      - tests/fim-json-schema-weg.test.js
        "[U2-ADR-465·Liste] xml@1: dieselbe Listenform, jede Stufe ein XML-Name (Punkte erlaubt)"
      - tests/fim-json-schema-weg.test.js "[U2-ADR-465·Liste] Einlesen: eine Listen-Zuordnung liest denselben Schlüssel zurück"
  - aussage: >-
      Pfadstufen sind fremde Eingabe: verbotene, leere und fremde Stufen werden abgewiesen und nie in die Prototypenkette
      geschrieben.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (16.10.2026)
    pruefung:
      - tests/fim-json-schema-weg.test.js
        "[U2-ADR-465·Liste·Rot-Beweis] Auflage 1: verbotene, leere und fremde Stufen werden abgewiesen, nie geschrieben"
  - aussage: >-
      `schemaUri` ist nur Text in fester Form, nur an Ausgabe-Modulen, und Prüfen, Kanal und Ausgabe rufen kein Netz.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (16.10.2026)
    pruefung:
      - tests/fim-json-schema-weg.test.js "[U2-ADR-465·schemaUri] Form, nur Ausgabe, und der Kanal trägt sie unverändert"
      - tests/fim-json-schema-weg.test.js "[U2-ADR-465·schemaUri] Auflage 2: Prüfen, Kanal und Ausgabe rufen kein Netz"
  - aussage: >-
      Eine fremde `schemaUri` nur mit verifizierter Signatur; ein unsigniertes Modul bekommt keinen Kanal, und im Repo nennt
      kein Modul eine fremde.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (16.10.2026)
    pruefung:
      - tests/fim-json-schema-weg.test.js
        "[U2-ADR-465·schemaUri·Rot-Beweis] eine fremde schemaUri ohne verifizierte Signatur bekommt keinen Kanal"
      - tests/standardnamen-schutz.test.js
        "[Standardnamen·schemaUri·Rot-Beweis] ein unsigniertes Modul mit fremder schemaUri fällt, die eigene nicht (U2-ADR-465 Nachtrag)"
  - aussage: >-
      Die JSON-Ausgabe des Kerns erfüllt das JSON-Schema der Leistung (Ajv, gepinnt, offline); fehlt ein Pflichtfeld im
      Depot, lehnt Ajv ab.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (16.10.2026)
    pruefung:
      - tests/fim-json-schema-weg.test.js
        "[U2-ADR-465·JSON] die Ausgabe des Kerns erfüllt das JSON-Schema (Ajv 2020, strict, offline)"
      - tests/fim-json-schema-weg.test.js
        "[U2-ADR-465·JSON·Rot-Beweis] fehlt ein Pflichtfeld im Depot, lehnt Ajv ab — der Kern erfindet nichts"
      - tests/fim-json-schema-weg.test.js
        "[U2-ADR-465·JSON] Auflage 3: ajv exakt gepinnt (package.json, Lockfile, installiert) und das Schema-Fixture per SHA-256"
  - aussage: >-
      Der Erzeuger schreibt aus dem JSON-Schema ein json@1-Modul mit Listen-Zielen und `schemaUri`.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (16.10.2026)
    pruefung:
      - tests/fim-modul-erzeugen.test.js
        "[FIM-Modul·JSON] das erzeugte Modul ist genau das Modul, das der Ajv-Lauf prüft, und besteht die Prüfung des Kerns"
      - tests/fim-modul-erzeugen.test.js
        "[FIM-Modul·JSON·Rot-Beweis] unbekannter Pfad, Wert außerhalb der Aufzählung, teil an einem Textfeld, Anhang, fremder Verweis"
  - aussage: >-
      `abgeleitet` rechnet ja/nein aus dem Depot nach einer Regel aus der festen Liste; aus einem zurückgehaltenen Feld
      wird kein „nein“.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026)
    pruefung:
      - tests/format-antrag-angaben.test.js
        "[Antrag·abgeleitet] nichtLeer, gleich, ausListe rechnen ja/nein aus dem Depot, in der Folge der Zuordnung"
      - tests/format-antrag-angaben.test.js
        "[Antrag·abgeleitet·Rot-Beweis] aus einem zurückgehaltenen sensiblen Feld wird kein „nein“: die Angabe fehlt und ist benannt"
  - aussage: >-
      Antworten für einen Antrag stehen in der Form ihres Typs in der Datei und gehen nicht ins Depot; ohne Pflichtantwort
      entsteht keine Datei.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026)
    pruefung:
      - tests/format-antrag-angaben.test.js
        "[Antrag·antrag] die Antworten stehen in der Datei in der Form ihres Typs; bei der Auswahl der Code"
      - tests/format-antrag-angaben.test.js "[Antrag·antrag] die Antworten gehen nicht ins Depot"
      - tests/format-antrag-angaben.test.js
        "[Antrag·antrag·Rot-Beweis] ohne Pflichtantwort oder mit unpassender Antwort keine Datei, der Grund ist benannt"
  - aussage: >-
      Unbekannte Regel, Code im Modul, fremde Schlüssel, Einlesen und eine doppelte `id` werden abgewiesen.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026)
    pruefung:
      - tests/format-antrag-angaben.test.js
        "[Antrag·Prüfung·Rot-Beweis] unbekannte Regel, Code im Modul, fremde Schlüssel, Einlesen, doppelte id werden abgewiesen"
  - aussage: >-
      Die Vorprüfung nennt je Element Feld und Grund (Pflicht nur bei vorhandener Elterngruppe, Anzahl, Reihenfolge,
      unbekannt, Typ, Länge, Bereich, Aufzählung, Muster); eine gültige Datei hat keinen Fehler.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026, W6)
    pruefung:
      - tests/format-vorpruefung.test.js "[W6] jeder Grund mit Feld und Name"
      - tests/format-vorpruefung.test.js "[W6] Pflicht gilt nur, wenn die Elterngruppe in der Datei steht"
  - aussage: >-
      Ein Muster außerhalb der engen Form, auch mit `^` oder `$`, ist nicht vorgeprüft, nie grün; verschachtelte Quantoren
      werden nicht übersetzt.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026, W6)
    pruefung:
      - tests/format-vorpruefung.test.js "[W6] ein Muster mit $ ist nicht vorgeprüft — nie grün, kein Fehler"
      - tests/format-vorpruefung.test.js "[W6·Rot-Beweis] ohne Ablehnung verschachtelter Quantoren liefe ein Muster ohne Ende"
  - aussage: >-
      `pruefung` nur am xml@1-Ausgabe-Modul mit `wurzel` und nur in fester Form; der Erzeuger schreibt die Regeln aus dem XSD
      und lehnt einen unbekannten Basistyp ab.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026, W6)
    pruefung:
      - tests/format-vorpruefung.test.js "[W6] Form der Regeln: was das Modul-Schema ausdrückt"
      - tests/format-vorpruefung.test.js "[W6] der Erzeuger schreibt die Regeln aus dem XSD und lehnt einen unbekannten Basistyp ab"
  - aussage: >-
      Die Vorprüfung läuft mit KoSIT gleich: die gültige Datei ist bei beiden gültig, jede verdorbene bei beiden rot.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026, W6)
    pruefung:
      - tests/kosit-validator-lauf.test.js
        "[KoSIT·Vorprüfung] die Vorprüfung des Kerns läuft mit KoSIT gleich: gültig bei beiden, jede verdorbene Datei bei beiden rot"
  - aussage: >-
      Fragt der Aufrufer, legt der Kanal je geschriebenem Ziel genau eine Zeile mit Herkunft ab; ein zurückgehaltenes Feld ergibt
      keine Zeile; ohne Nachfrage dieselbe Datei.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (06.11.2026, W6b)
    pruefung:
      - tests/format-herkunft.test.js "[W6b] je geschriebenem Ziel genau eine Zeile mit der richtigen Herkunft"
      - tests/format-herkunft.test.js "[W6b] ein Feld, das der Filter zurückhält, ergibt keine Zeile"
      - tests/format-herkunft.test.js "[W6b] ohne Nachfrage dieselbe Datei und kein Seitenergebnis"
      - tests/format-herkunft.test.js "[W6b·Rot-Beweis] ein Ziel ohne Zeile oder eine Zeile ohne Ziel fällt auf"
  - aussage: >-
      Vor dem Speichern eine zugeklappte Liste mit der Zahl je Herkunft; eine Depot-Zeile führt zum Feld; das Warnzeichen steht
      nur am beanstandeten Wert; kein Erklärsatz.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (06.11.2026, W6b)
    pruefung:
      - tests/format-herkunft.test.js
        "[W6b·Ansicht] zugeklappt mit Zahl je Herkunft; Depot-Zeile führt zum Feld, Warnzeichen nur am beanstandeten Wert"
      - tests/format-vorpruefung.test.js
        "[W6·Export] verletzt die Datei eine Regel, speichert der Export nichts und nennt das Feld; ein nicht vorgeprüftes Muster wird gesagt"
  - aussage: >-
      Ein Modul ohne die neuen Schlüssel schreibt wie zuvor.
    zustand: erfuellt
    herkunft: U2-ADR-465 (01.10.2026)
    pruefung:
      - tests/u2-adr-465-format-bereiche-fest-namensraum.test.js
        "[U2-ADR-465] ein Modul ohne die neuen Schlüssel schreibt wie zuvor (ein Bereich, ohne Namensraum)"
  - aussage: >-
      Kein FIM-Schema-Inhalt im Kern; ein Modul außerhalb des Kerns darf Schema-Inhalt tragen.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (08.11.2026)
    pruefung:
      - tests/fim-schema-inhalt-pruefen.test.js "[FIM-Inhalt] die Kern-Dateien tragen keinen Schema-Inhalt"
      - tests/fim-schema-inhalt-pruefen.test.js "[FIM-Inhalt·Modul] ein Modul außerhalb des Kerns mit Schema-Inhalt ist grün, derselbe Inhalt im Kern ist rot"
  - aussage: >-
      `heute` setzt das Datum des Geräts, `zeitpunkt` macht daraus einen Zeitpunkt; `werte: { ja, nein }` schreibt den Code
      an `abgeleitet` und an einer ja/nein-Frage.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.11.2026, Datum und Codes)
    pruefung:
      - tests/format-antrag-datum-leer-codes.test.js
        "[Antrag·Datum] `heute` mit `zeitpunkt` setzt das Datum des Geräts als Zeitpunkt; `zeitpunkt` an einem Feld ebenso"
      - tests/format-antrag-datum-leer-codes.test.js
        "[Antrag·Codes] ja/nein mit `werte` schreibt den Code, an `abgeleitet` und an der ja/nein-Frage"
  - aussage: >-
      Ein Feld mit `leer` steht nur in der Datei, wenn der Aufrufer bestätigt, dass die Person den Hinweis gesehen hat; sonst
      entsteht keine Datei und der Grund ist benannt.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.11.2026, Unterschrift)
    pruefung:
      - tests/format-antrag-datum-leer-codes.test.js
        "[Antrag·leer] das leere Element steht in der Datei, wenn die Person den Hinweis gesehen hat; das Feld liegt am Kanal"
      - tests/format-antrag-datum-leer-codes.test.js
        "[Antrag·leer·Rot-Beweis] ohne `leerGesehen` keine Datei, der Grund ist benannt — nie still leer"
  - aussage: >-
      Die Hauptwohnung führt Mietkosten, Mietzuschuss, beruflich genutzte Fläche und Mitbewohner; Mietangaben nur bei
      Miete, Ebene modul, Beträge sensibel, Texte in Deutsch und Englisch.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (04.11.2026, Mietangaben)
    pruefung:
      - tests/wohnen-miete-angaben.test.js
        "[Miete·Vorlage] jedes Feld steht in wohnen-haupt, Mietangaben nur bei Miete sichtbar, Ebene modul"
      - tests/wohnen-miete-angaben.test.js
        "[Miete·Vorlage·Rot-Beweis] eine Kopie ohne sensibel am Betrag oder mit Mitbewohnern nur bei Miete schlägt an"
      - tests/wohnen-miete-angaben.test.js "[Miete·Texte] Beschriftung in Deutsch und Englisch, Optionen und Folgeknopf"
  - aussage: >-
      Die Anhang-Rollen für Nachweise zum Wohnen stehen in Kern und Schema, nehmen jede Dateiart, verlangen keine Urschrift
      und haben einen eigenen Wortlaut in Deutsch und Englisch.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.11.2026, Anhang-Rollen)
    pruefung:
      - tests/format-anhang-rollen-wohnen.test.js
        "[Anhang·Wohnen] jede neue Rolle steht im Kern, nimmt jede Dateiart und verlangt keine Urschrift"
      - tests/format-anhang-rollen-wohnen.test.js "[Anhang·Wohnen] jede neue Rolle hat einen eigenen Wortlaut in Deutsch und Englisch"
  - aussage: >-
      Die Hauptwohnung führt Einzugsdatum, Wohnungsgeber als Eigentümer, Namen des Eigentümers und das Zuordnungsmerkmal
      (sensibel), die Person ihren Doktorgrad; Ebene modul, Texte in Deutsch und Englisch, FIM-Felder gepinnt.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (05.11.2026, Anmeldung)
    pruefung:
      - tests/wohnsitz-anmeldung-felder.test.js
        "[Wohnsitz·Vorlage] Einzug, Wohnungsgeber als Eigentümer, Eigentümer, Zuordnungsmerkmal in wohnen-haupt"
      - tests/wohnsitz-anmeldung-felder.test.js
        "[Wohnsitz·Vorlage·Rot-Beweis] eine Kopie ohne sensibel oder mit dem Eigentümer bei jeder Miete schlägt an"
      - tests/wohnsitz-anmeldung-felder.test.js "[Wohnsitz·Person] der Doktorgrad steht bei der Person, Ebene modul"
      - tests/wohnsitz-anmeldung-felder.test.js
        "[Wohnsitz·Quelle] die Lock-Datei pinnt die FIM-Felder der Anmeldung mit Fassung und Status"
  - aussage: >-
      `namensraeume` setzt je Elementpfad einen Standard-Namensraum ohne Präfix; ein fremder braucht dieselbe Signatur wie an
      der Wurzel, und eine falsche Form verwirft das Modul.
    zustand: erfuellt
    herkunft: U2-ADR-465 Nachtrag (11.11.2026, Namensräume je Pfad)
    pruefung:
      - tests/format-namensraeume-je-pfad.test.js
        "[Namensräume·Pfad] das genannte Element trägt seinen Namensraum, die Kinder erben ihn, die Folge bleibt"
      - tests/format-namensraeume-je-pfad.test.js
        "[Namensräume·Pfad·Rot-Beweis] ein fremder Namensraum je Pfad braucht dieselbe Signatur wie an der Wurzel"
      - tests/format-namensraeume-je-pfad.test.js
        "[Namensräume·Form·Rot-Beweis] eine falsche Form verwirft das Modul mit benanntem Grund"
```
