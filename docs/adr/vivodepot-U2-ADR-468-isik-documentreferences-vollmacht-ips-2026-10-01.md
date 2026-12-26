# U2-ADR-468: ISiK Stufe 6 — Vollmacht und IPS als DocumentReference für das Krankenhaus

**Status:** Angenommen — entschieden und gegengelesen am 01.10.2026
**Datum:** 01.10.2026
**Kategorie:** INTEROPERABILITÄT, STANDARDS, GESUNDHEIT
**Linie:** U2
**Bezug:** U2-ADR-466 (Vollmacht und Patientenverfügung im IPS/EPS-Export) · U2-ADR-458 (Sprache des IPS-Begleittexts) ·
U2-ADR-097 (Klartext-Ausgabepfade)
**Status heute:** gilt — Belege im `konformitaet`-Block unten.

---

## Kontext

Ein Krankenhausinformationssystem nimmt Dokumente nach ISiK (Informationstechnische Systeme in Krankenhäusern, gematik)
entgegen. In Stufe 6 (`de.gematik.isik` 6.0.0) beschreibt das Profil `ISiKDokumentenMetadaten` eine DocumentReference; erst
Stufe 6 erlaubt `subject.identifier` als logische Referenz, sodass eine Person ohne Patientennummer des Hauses ein Dokument
bereitstellen kann. Weg zum Nachsehen: `~/.fhir/packages/de.gematik.isik#6.0.0/package/StructureDefinition-ISiKDokumentenMetadaten.json`.

## Die Entscheidung

1. **Zwei DocumentReferences**, weil `content` im Profil höchstens einen Eintrag hat (gemessen): DR 1 die Vorsorgevollmacht,
   DR 2 die IPS aus `fhirIpsBundle`. Transport: eine Datei, Bundle `type: collection`. ISiK definiert die Übergabe als
   Einzel-Create (MHD ITI-105); ob ein Haus eine Datei aus Patientenhand annimmt, ist nicht belegt — die Ausgabe behauptet keinen
   Import.
2. **DR 1 nur mit der unterschriebenen Urschrift**, so wie sie in „Meine Dokumente“ liegt: die Datei, auf die das Dokument
   der Vorsorgevollmacht per `mappeRef` zeigt. Nie der Vivodepot-Entwurf — ein unsignierter Entwurf im KIS würde als Vollmacht
   gelesen. Eine Datei ist ausgeschlossen, wenn sie am Mappe-Eintrag `erzeugtVonVivodepot: true` trägt
   (`flowDokumentInMappeAblegen` setzt es) oder in der Datei das Merkmal `vivodepot-kern/` (Info /Creator bzw.
   xmp:CreatorTool, gesetzt ab v858 von `_pdfArchivfassungInstallieren`) steht — auch wieder eingelegt.
   Bei jeder anderen Datei bestätigt die Person beim Export einmal, dass es die unterschriebene Fassung ist. Ohne
   Bestätigung entfällt DR 1, mit sichtbarem Grund.
3. **Codes**:
   - DR 1: KDL `AM160103`; DR 2: KDL `AM160199`, der Restcode der Unterklasse `AM1601`, definiert für Dokumente ohne
     spezifischeren Code. Die Anzeigetexte stehen in keiner Datei dieses Repos (Lizenzentscheidung offen); nachzulesen in der
     Datei codesystem-kdl.xml.json im Paket dvmd.kdl.r4#2025.0.1. Was das Dokument ist, steht in `description` und Titel.
   - Der Kern kennt von der KDL genau diese zwei Codes und die System-URL (`KDL_GEBRAUCHT`, `KDL_SYSTEM`), keinen Text — die
     Person lädt die KDL selbst (Nachtrag 02.10.2026 unten). Wächter: tests/kdl-nicht-im-kern.test.js (genau zwei Codes, kein
     KDL-Text im Repo, keiner in der Historie des Push-Bereichs; Texte zur Laufzeit aus dem Paket). Einen KDL-Code für eine Patientenkurzakte gibt es
     nicht (557 Codes durchsucht); die Frage ist an die DVMD gestellt.
   - IHE-D: `type.coding:XDS` PATD, `category` ADM, `context.facilityType` und `practiceSetting` PAT „Patient außerhalb der
     Betreuung“.
   - `content.format`: `urn:ihe:iti:xds:2017:mimeTypeSufficient` aus `IHEXDSformatCodeINTL`, in `IHEXDSformatCodeDE`
     eingeschlossen (`de.ihe-d.terminology#3.0.1`). **Lücke:** einen Formatcode für eine FHIR-IPS gibt es im gebundenen
     ValueSet nicht, auch nicht in IHE-D 4.0.0 — nicht geraten.
   - `subject.identifier`: die Krankenversichertennummer (`http://fhir.de/sid/gkv/kvid-10`), mit Prüfziffer.
   - `securityLabel` N, `masterIdentifier` `urn:oid:2.25.<UUID>`.
   Die Codes stehen als Terminologie-Daten (IPS_BEGRIFFE.isik; bis 22.12.2026 eine Datei unter `code-listen/terminologie/`, seitdem im Format-Modul `tools/format-module/isik-format-modul.json`, Feld `begriffe`); die zwei KDL-Codes als
   `KDL_GEBRAUCHT` im Kern, ohne Text.
4. **Das Tor.** ISiK verlangt die Anzeigetexte von KDL und IHE-D wörtlich (gemessen: ein eigener Text ist ein Fehler, ein
   fehlender ebenfalls). Sie stehen im Produkt nur, wenn ihre Nutzung erlaubt ist:
   - IHE-D: Creative Commons BY 4.0 vom Rechteinhaber, gebunden an den Quell-Commit `aa1e0e5bed8c5fbcf3ff64636dbce74e6ca8f3b1` von
     `github.com/IHE-Germany/ITI.XDS.VS` (sushi-config, Feld `license`); Codes und Texte gleich 3.0.1, gemessen mit
     `tools/fhir-paket-herkunft-vergleichen.js --codes`. Namensnennung in NOTICE und THIRD_PARTY_LICENSES.
   - KDL: steht unter **GPL-3.0-or-later** (Fundstelle: KDL-Implementierungsleitfaden 2025,
     https://simplifier.net/guide/kdl-implementierungsleitfaden-2025?version=current, gelesen am 01.10.2026). Ob eine
     GPL-Datendatei neben dem EUPL-Produkt geht, war die offene Frage — entschieden am 01.10.2026: **nie einbacken, die Person
     lädt sie selbst** (Nachtrag 02.10.2026 unten). Ohne eingelesene KDL entsteht **keine ISiK-Datei** (Grund
     `kdl-nicht-geladen`), mit ihr bleibt das Tor bis zur Antwort der Fachanwältin zu (`kdl-freigabe-ausstehend`).
   Interne Proben setzen die amtlichen Texte zur Laufzeit aus dem lokalen Paket-Cache ein (`opt.anzeigetexte`,
   `tools/isik-validieren.js`); sie stehen in keiner Datei im Repo.
5. **Weitere Gründe ohne Datei**, jeder gesagt: keine Versichertennummer, keine Freigabe der sensiblen Felder (dieselbe
   Übersicht wie beim IPS-Export). Die Weitergabe läuft durch `mitVereinbarung` (MyTerms Teil D).
6. **Paket-Herkunft.** `de.gematik.isik` 6.0.0 ist aus `github.com/gematik/spec-ISiK-Basismodul`, Tag `v.6.0.0`, Commit
   `4386cc1f5dfa286fe09ffde1c85f1867203c19df`, Apache-2.0, gebaut: Differential des Profils und Inhalt des ValueSets
   ISiKConfidentialityCodes gleich (`tools/fhir-paket-herkunft-vergleichen.js --start …ISiKDokumentenMetadaten`). Das Paket
   dient nur der Prüfung; im Produkt steht allein die Profil-URL.

## Was nicht entschieden ist

- **KBV-Patientenkurzakte für die Vollmacht** (`KBV_PR_MIO_NFDxDPE_Consent_Active_Advance_Directive`, Ablageort-Extension
  Pflicht, ohne `provision.type`): folgt, sobald U2-ADR-466 gelandet ist, aus derselben Consent- und RelatedPerson-Abbildung.
  *Erledigt, siehe Nachtrag 12.12.2026.*
- **Die Freigabe der ISiK-Ausgabe** nach dem Nachtrag vom 28.10.2026 unten (Fragen im Register: Sind die zwei Codes geschützt? Ist ein
  weitergegebenes Depot eine Verbreitung? Ist ein Anzeigetext in einer DocumentReference an ein Krankenhaus Verbreitung oder
  bestimmungsgemäße Nutzung?) und ein eigener KDL-Code für eine Patientenkurzakte (Anfrage an die DVMD ist gestellt).
  *Die Freigabe ist erteilt, siehe Nachtrag 12.12.2026; offen bleibt der KDL-Code für eine Patientenkurzakte.*
- **Ein IPS-Formatcode** in IHE-D.

## Nachtrag 02.10.2026 — KDL selbst laden (in v863 gefaltet)

Entscheidung der Geschäftsführung, 01.10.2026: „wir backen das nie ein, sondern man kann es unter GPL selber reinladen.“ Entschieden am
01.10.2026 mit drei Auflagen; gefaltet in v863 statt einer eigenen Fassung (02.10.2026), damit keine
KDL-Datei je in einen Commit kommt, der landet.

1. **Einlesen.** Im ISiK-Dialog bietet das geschlossene Tor „KDL selbst laden“: Quelle (`https://packages.fhir.org/dvmd.kdl.r4`,
   ohne Anmeldung, gemessen 02.10.2026) und Lizenzhinweis GPL-3.0-or-later mit Verweis auf gnu.org, dann die Dateiwahl.
   Angenommen werden das CodeSystem als JSON und das Paket `.tgz` (gzip und tar ohne Bibliothek, gelesen wird nur
   die CodeSystem-Datei codesystem-kdl.xml.json im Ordner package des Pakets). Gemessen: die amtliche Datei und das amtliche Paket 2025.0.1 bestehen den Einlass.
2. **Prüfung**, jeder Fehler mit eigener Meldung, gespeichert wird bei keinem etwas: CodeSystem, genau die KDL-URL, Fassung,
   Begriffe; beide gebrauchten Codes mit nicht leerem Text; Größe, Tiefe und Textlänge gedeckelt.
3. **Speichern** im Depot der Person (`data.kdlEingelesen`, verschlüsselt wie alles): nur die zwei Begriffe samt Text und die
   Herkunft (Dateiname, Fassung, SHA-256 der Datei, Zeitpunkt, Lizenz) — nie die übrige Liste. Nur im eigenen Depot, nicht in
   einem verwalteten Sub-Depot, denn das wird weitergegeben.
4. **Das Tor**: ohne KDL `kdl-nicht-geladen`; mit KDL bis zur Freigabe `kdl-freigabe-ausstehend`. Die Freigabe ist ein Datum im
   Kern (`KDL_FREIGABE`), das nur ein Commit setzt, nie die Person (Auflage 3).
5. **Auflage 1 — im Kern genau zwei Codes und die URL**, kein KDL-Text im Repo, kein erfundener Fixture-Text, der einem amtlichen
   gleicht. **Auflage 2 — keine Ausgabe an Dritte nimmt die eingelesene KDL mit**; die eigene Sicherung darf sie tragen.
   **Ergänzung (02.10.2026):** der Wächter prüft JEDEN Commit des Push-Bereichs (`tools/kdl-historie-pruefen.js`, pre-push),
   nicht nur den Baum der Spitze — ein Zwischenstand mit KDL-Datei, der sie später löscht, trüge sie sonst nach draußen.
   Gemessen 02.10.2026: auf `origin` liegt kein Commit mit KDL-Datei oder KDL-Text (`git log --remotes -- '*kdl*'` leer;
   `git log --remotes -S<Code>` findet nur die Erwähnung der Codes ohne Text in U2-ADR-466).
6. Die frühere Datendatei mit den zwei Codes außerhalb des Kerns und ihr Anmelde-Helfer für Proben entfallen; sie kamen in keinen
   Commit, der landet. `tools/isik-validieren.js` speist die amtliche Paketdatei durch denselben Einlass.

## Nachtrag 28.10.2026 — Freigabe ohne Anwältin

Die Freigabe der ISiK-Ausgabe hing an der Antwort einer Fachanwältin, die es nicht gibt. An ihre Stelle tritt: `KDL_FREIGABE`
setzt ein Commit, sobald eines von beiden vorliegt:

1. eine schriftliche Antwort der DVMD, die die Nutzung der zwei Codes mit Anzeigetext in Dokumenten an ein Krankenhaus erlaubt
   oder das CodeSystem zusätzlich unter einer freizügigen Lizenz bereitstellt; oder
2. eine Entscheidung der Geschäftsführung auf Grundlage einer Einschätzung der drei Fragen, nachdem eine zweite Prüfung ihre
   Quellen gelesen hat.

Verweigert die DVMD die Nutzung oder knüpft sie Bedingungen daran, trägt Weg 2 nicht ohne neue Entscheidung. Die Auflagen 1–3
vom 01.10.2026 bleiben; die Person liest die KDL weiter selbst ein. Für Auflage 2 gilt nach der Freigabe eine Ausnahme, eng
gefasst: Nur die ISiK-Datei trägt etwas aus der eingelesenen KDL, und zwar Code und Anzeigetext der zwei Einträge AM160103 und
AM160199, nichts sonst. Nr. 4 der Entscheidung und Nr. 4 des Nachtrags vom 02.10.2026 gelten „bis zur Freigabe nach diesem
Nachtrag“.

Bedingung für das Setzen von `KDL_FREIGABE`: Der Herkunftseintrag der eingelesenen KDL (`data.kdlEingelesen.herkunft`) trägt
die Angaben nach § 4 GPL (Urheberrechtsvermerk, Quelle, Hinweis auf den Gewährleistungsausschluss, Lizenz), und der Einlass
nimmt auch die aktuelle Paketfassung mit geändertem Dateinamen an. Beides wird mit der Freigabe gebaut.

## Nachtrag 12.12.2026 — Stand der offenen Punkte

- **Freigabe der ISiK-Ausgabe: erteilt.** Weg 2 des Nachtrags vom 28.10.2026, Entscheidung der Geschäftsführung vom 28.10.2026.
  Der Kern setzt `KDL_FREIGABE = { datum: '2026-10-28', grund: 'u2-adr-468-weg-2-geschaeftsfuehrung' }`, ausgeliefert ab v961.
  Mit der Freigabe gebaut: die Angaben nach § 4 GPL im Herkunftseintrag und der Einlass für die Paketfassung 2026 mit
  geändertem Dateinamen. Nachsehen: `git grep -n "const KDL_FREIGABE" -- vivodepot.html`,
  `git log -S"const KDL_FREIGABE = Object.freeze" --format=%h -- vivodepot.html`. Proben: die Belege unten,
  `tests/kdl-selbst-laden.test.js` [KDL·Tor], [KDL·Herkunft·§4], [KDL·Paket·Fassungen]. Satz 4 der Entscheidung („bis zur Antwort
  der Fachanwältin“) gilt damit nicht mehr; das Tor öffnet mit eingelesener KDL. Die Unterrichtung der DVMD verschickt die
  Geschäftsführung; sie ist nicht Teil dieses Repos.
- **KBV-Patientenkurzakte für die Vollmacht: gebaut**, nach U2-ADR-471 (Vorsorgevollmacht als DPE-Bundle der
  KBV-Patientenkurzakte, Schema 92). Nachsehen: `git grep -n "Consent_Active_Advance_Directive" -- vivodepot.html`.
- **Offen bleiben** der eigene KDL-Code für eine Patientenkurzakte (Anfrage an die DVMD) und ein IPS-Formatcode in IHE-D.

## Nachtrag 23.12.2026 — die KDL-Angaben stehen im Format-Modul

Die zwei Codes, die System-Adresse, die Bezugsquelle und die Liste der zugelassenen Fassungen standen im Kern. Sie stehen jetzt in der
Zeile `kdl` der Tabelle `format-angaben` (`tools/format-module/zuordnung-format-angaben-modul.json`); der Kern nennt nichts davon.

Der Zweck dieser ADR bleibt: kein KDL-Text im Repo, genau diese zwei Codes, keine ungemessene Fassung. Der Wächter
`tests/kdl-nicht-im-kern.test.js` prüft das Modul und zusätzlich, dass der Kern keine der Angaben trägt. Der Kern liest nur die Module
ab Werk, nie eines aus dem Depot. Fehlt das Modul oder eine der Angaben, gilt keine: jede KDL-Datei wird abgewiesen, und eine früher
eingelesene gilt als nicht geladen. Eine neue Fassung kommt weiterhin nur per Commit hinzu, nachdem ihre zwei Codes gemessen sind.

```konformitaet
aussage:  Ohne die KDL-Angaben des Format-Moduls wird jede KDL-Datei abgewiesen, und eine früher eingelesene öffnet das Tor nicht.
zustand:  geprüft
herkunft: invariante
pruefung: tests/kdl-selbst-laden.test.js#[KDL·Fassung·ohne Angaben] ohne Modul, ohne Fassungsliste, ohne Codes oder ohne Adresse wird jede KDL-Datei abgewiesen, und eine früher eingelesene öffnet das Tor nicht
```

## Nachtrag 23.12.2026 — die Freigabe steht im Format-Modul, die Sperre bleibt im Kern

Datum und Grund der Freigabe (`KDL_FREIGABE`), der Dialog zum Laden, alle Sätze, die Begriffsliste der zwei Dokumente und der Aufbau des
Bündels standen im Kern. Sie stehen jetzt im Format-Modul `isik` und in den Zeilen `kdl` und `isik` der Tabelle `format-angaben`. Der Leser des
CodeSystems und der Leser der ISiK-Dokumente stehen in `formats/fhir-code-system.js` und `formats/isik.js`. Der Kern nennt die KDL nicht mehr.

Im Kern bleibt die Sperre, für jedes Format gleich (`_formatReleaseReason`):

1. **Jedes Format sagt es ausdrücklich.** `export.release` ist `"none"` (keine Freigabe nötig), `"pending"` (nötig, noch nicht erteilt) oder
   `{ "date": "JJJJ-MM-TT", "reason": "…" }` (erteilt). Fehlt die Aussage oder ist sie nicht lesbar, bleibt die Ausgabe zu.
2. **Als Freigabe gilt nur ein Kalenderdatum mit nicht leerem Grund.** Ein Datum, das es nicht gibt, ein leerer Grund oder ein weiterer Schlüssel zählt nicht.
3. **Gelesen wird nur ab Werk**, nie aus dem Depot, einem geladenen Modul oder einer Einstellung. Die Freigabe setzt weiter nur ein Commit.
   Zwei Module mit derselben Kennung oder eine fehlende Aussage brechen den Bau ab; im Kern halten sie die Ausgabe zu.
4. **Die anderen Bedingungen bleiben eigene Schranken:** geladene KDL, gemessene Fassung, Erlaubnis für IHE-D, Freigabe der sensiblen Angaben,
   Versichertennummer. Keine ersetzt eine andere.
5. **Die Prüfung steht an der Ausgabe selbst:** am Eintrag des Formats (`baue`, `pdf`), im Bau des Bündels und am benannten Schreiber
   (`<format>.baue@1`), nicht nur im Dialog.

Datum und Grund sind unverändert: 28.10.2026, `u2-adr-468-weg-2-geschaeftsfuehrung`. Die früheren Fundstellen im Kern (`KDL_FREIGABE`, `KDL_GEBRAUCHT`,
`KDL_SYSTEM`) gelten für Fassungen bis zu diesem Nachtrag.

```konformitaet
aussage:  Ohne lesbare Aussage zur Freigabe entsteht keine Ausgabe, weder über den Dialog noch am Bau vorbei; Datum und Grund der KDL-Freigabe stehen wörtlich fest.
zustand:  geprüft
herkunft: invariante
pruefung: tests/format-release.test.js#[Release·Red] every statement that is not a release keeps the output shut, at the output itself and not only in the dialog
```

```konformitaet
aussage:  Ein Produkt mit einem Format ohne lesbare Aussage zur Freigabe oder mit zwei Modulen derselben Kennung wird nicht gebaut.
zustand:  geprüft
herkunft: invariante
pruefung: tests/format-release.test.js#[Release·Build] a product does not build without a readable statement or with two modules of the same name
```

## Belege

Validator (validator_cli 6.9.12, offline, `-ig de.gematik.isik#6.0.0`, 01.10.2026): DR 1 und DR 2 aus dem echten Generator
mit den amtlichen Texten zur Laufzeit gültig; ohne KDL-Coding und mit eigenem KDL-Text ungültig. Weg zum Nachsehen:
`node tools/isik-validieren.js --jar <validator_cli.jar>` (mit Suite-Platz).

```konformitaet
aussage:  Ohne eingelesene KDL entsteht keine ISiK-Datei, weder im Bau noch über den Ausgabeweg; der Grund steht da.
zustand:  geprüft
herkunft: invariante
pruefung: tests/isik-dokumente.test.js#[ISiK·Tor] ohne eingelesene KDL: kein Bundle, der Grund steht da — und der Ausgabeweg schreibt keine Datei
```

```konformitaet
aussage:  Die Person lädt die KDL selbst; jede Datei, die die Prüfung nicht besteht, wird mit ihrem Grund abgewiesen, und gespeichert wird nichts.
zustand:  geprüft
herkunft: invariante
pruefung: tests/kdl-selbst-laden.test.js#[KDL·Prüfen·Rot] jeder Abweisungsgrund an seinem Fall
```

```konformitaet
aussage:  Mit eingelesener KDL bleibt das Tor zu, bis ein Commit die Freigabe setzt.
zustand:  geprüft
herkunft: invariante
pruefung: tests/kdl-selbst-laden.test.js#[KDL·Tor·Rot] steht die Freigabe im Format-Modul aus, bleibt das Tor mit KDL zu — kein Weg schreibt eine Datei
```

```konformitaet
aussage:  Keine Ausgabe an Dritte trägt die eingelesene KDL, außer der ISiK-Datei mit Code und Anzeigetext von AM160103 und AM160199 (Nachtrag 28.10.2026).
zustand:  geprüft
herkunft: invariante
pruefung: tests/kdl-selbst-laden.test.js#[KDL·Ausgabewege] nur die ISiK-Datei trägt etwas aus der KDL, und nur Code und Anzeigetext von AM160103 und AM160199
```

```konformitaet
aussage:  Kein Commit des Push-Bereichs trägt eine KDL-Datei, auch kein Zwischenstand, der sie später löscht.
zustand:  geprüft
herkunft: invariante
pruefung: tests/kdl-nicht-im-kern.test.js#[KDL·Historie] jeder Commit des Bereichs zählt: kdl.json in n−1, in n gelöscht → rot; ein sauberer Bereich → grün
```

```konformitaet
aussage:  Eine von Vivodepot erzeugte Datei ist nie DR 1, auch wieder eingelegt und auch bestätigt.
zustand:  geprüft
herkunft: invariante
pruefung: tests/isik-dokumente.test.js#[ISiK·Urschrift] von Vivodepot erzeugt (Kennzeichen oder Merkmal in der Datei) ist nie DR 1, auch nicht bestätigt
```

```konformitaet
aussage:  Die zwei DocumentReferences tragen das ISiK-Profil, die KVNR als subject.identifier, je einen content; DR 1 die Urschrift unverändert.
zustand:  geprüft
herkunft: de.gematik.isik#6.0.0 ISiKDokumentenMetadaten
pruefung: tests/isik-dokumente.test.js#[ISiK·DR] interne Probe: zwei DocumentReferences nach ISiKDokumentenMetadaten, DR 1 die Urschrift unverändert, DR 2 die IPS
```

```konformitaet
aussage:  Ohne Versichertennummer oder ohne Freigabe der sensiblen Felder entsteht nichts.
zustand:  geprüft
herkunft: invariante
pruefung: tests/isik-dokumente.test.js#[ISiK·Gates] ohne KVNR oder ohne Freigabe der sensiblen Felder entsteht nichts
```

```konformitaet
aussage:  Die Herkunft eines Pakets wird am Inhalt gegen den Quell-Tag gemessen; schon eine Abweichung heißt ungleich.
zustand:  geprüft
herkunft: invariante
pruefung: tests/fhir-paket-herkunft-vergleichen.test.js#[Paket-Herkunft·Rot] eine Abweichung im differential, im compose oder in einem Konzept ist ungleich
```

---

*Vivodepot GmbH · Berlin · 01.10.2026*
