# Vivodepot — Interoperabilität: was zurückkommt, was nachgewiesen ist, was fehlt

**Jede Angabe hier stammt aus [`docs/faktenbasis.md`](docs/faktenbasis.md)** oder aus einem
namentlich genannten Prüflauf. Die Faktenbasis erzeugt `tools/faktenbasis-erzeugen.js` direkt aus
dem geladenen Kern und dem ADR-Bestand; was dort nicht steht, steht auch hier nicht.

---

## Was dieses Dokument ist — und was `STANDARDS.md` ist

Die beiden überschneiden sich absichtlich nicht.

**[`STANDARDS.md`](STANDARDS.md) beantwortet: welches Format erzeugt oder liest der Code, und
trägt es ein nachweisbares Versions- oder Profil-Merkmal?** Dort steht die Formattabelle mit den
`StructureDefinition`-URLs, `vct`-Kennungen und `VERSION:`-Zeilen.

**Dieses Dokument beantwortet die drei Fragen, die danach kommen:**

1. **Kommt zurück, was hinausgeht?** Ein Format zu schreiben ist die halbe Zusage.
2. **Was ist von außen nachgewiesen?** Welche fremden Prüfer laufen gegen den Code, mit welchem
   Ergebnis.
3. **Wo sind die Lücken?** Benannt, nicht weggelassen.

Wer wissen will, *welche* Formate es gibt, liest `STANDARDS.md`. Wer wissen will, *wie weit sie
tragen*, liest hier weiter.

---

## 1 · Was zurückkommt

Alle Export- und Import-Formate führt die Faktenbasis (`docs/faktenbasis.md`), erzeugt aus dem Code. Unter den
Import-Formaten steht das Depot-JSON (`json`): eine offene Depot-Datei aus früheren Fassungen liest
Vivodepot zurück, neue schreibt es nicht mehr; gesichert wird in der verschlüsselten Depot-Datei.
Die beiden Listen sind nicht gegeneinander zu rechnen: eine Datei, die Vivodepot liest, muss es nicht
schreiben können, und die Import-Seite trägt Formate, die es ausdrücklich nur liest (`nurImport`).

### Welche Export-Formate der Code wieder einliest

| Export-Format | kommt zurück | Art des Rückwegs |
|---|---|---|
| `fhir-ips` | ja | Teilmenge |
| `kbv-pka` | ja | eigener Leser (`formats/kbv-pka.js`), erkennt das KBV-Profil |
| `isik` | ja | eigener Leser (`formats/isik.js`), erkennt das ISiK-Profil |
| `sd-jwt-vc-identitaet` | ja | Teilmenge |
| `sd-jwt-vc-finanzen` | ja | Teilmenge |
| `sd-jwt-vc-sozialversicherung` | ja | Teilmenge |
| `xoev-verwaltung` (Verwaltungs-Stammdaten; die Kennung ist historisch. Sie gibt denselben Inhalt aus wie `fim-json`; Dateien der früheren eigenen Form werden weiter gelesen) | ja | Teilmenge |
| `fim-json` | ja | Teilmenge |
| `bildungsangaben` | ja | alle geführten Bildungsangaben (selbst erklärt, kein Nachweis) |
| `vcard-identitaet` | ja | Kontaktangaben, nicht der ganze Sektor |
| `vcard-menschen` | ja | über die Listen-Ebene |
| **`ics-vorsorge`** | **nein — bewusst** | kein eingebauter Einleseweg (`nurExport`) |
| `fhir-messwerte` | nein | kein eigener Einleseweg; die Messreihe kommt über den Geräte-Import ins Depot |

**Dass `ics-vorsorge` nicht zurückkommt, ist eine Entscheidung, kein Mangel.** Ein Kalender ist ein Abkömmling
des Depots, keine Quelle: was aus einem Termin zurückgelesen würde, wäre eine Kopie des schon
Vorhandenen, und ein zweiter Schreibweg in dieselben Felder ist genau die Doppelquelle, die
Vivodepot an anderer Stelle vermeidet (U2-ADR-118).

**„Teilmenge" ist eine Zusage, keine Einschränkung.** Eine Kontaktkarte trägt Kontaktangaben, kein
Identitäts-Dossier; ein IPS-Bundle trägt die medizinische Zusammenfassung, keine Vertragsdaten.
Für jedes dieser Formate außer `isik`, `kbv-pka` und `vcard-menschen` ist im Prüflauf festgelegt, **welche Felder unverändert
zurückkommen müssen** — nicht „irgendetwas kommt an".

**Nachgewiesen, nicht behauptet:** ein Round-Trip-Test (im internen Prüfbestand) schreibt aus einem
Referenzdepot, liest zurück und vergleicht Feld für Feld, bei `vcard-menschen` den Namen je Kontakt. Der Lauf trägt zwei Positivkontrollen
(ein verfälschtes und ein fehlendes Feld müssen auffallen) und eine Negativkontrolle (der
unveränderte Rundgang darf nichts melden) — ohne die wäre „alles gleich" von „nichts gemessen"
nicht zu unterscheiden. Für `isik` und `kbv-pka` prüft ein eigener Test den Rückweg, mit eigenen
Beispieldepots und ausgewählten Angaben.

### Sieben Formate liest Vivodepot, ohne sie zu schreiben

`camt053` (Kontoumsätze), `xmeld` (Meldedaten), `elster` (Steuerdaten), `fhir-lab`
(medizinische Dokumente: Laborbefunde, Entlassbriefe, Patientenkurzakten), `edci-europass-extern`
(fremde Europass-Nachweise), `openbadges-3-extern` (fremd ausgestellte Open Badges 3.0) und `vivodepot-beta` (Sicherungsdateien der Vorgängerfassung).

**Das ist die Richtung, die zählt.** Diese Formate kommen von Institutionen zur Bürgerin. Sie
zurückzuschreiben hieße, im Namen einer Behörde oder Bank ein Dokument zu erzeugen — dafür ist
Vivodepot nicht der Absender.

`provider-credential` ist als Import-Weg geführt und trägt keinen `parse`-Parser für unsignierten
Text — gelesen wird er stattdessen ausschließlich über den geprüften Pfad (`importPlanGeprueft`/
`felderAusClaims`, erst nach bestandener Signaturprüfung); das ist unten unter „Lücken" benannt.
`fhir-lab` liest ein medizinisches FHIR-Dokument ein (Laborbefund nach HL7 Europe Laboratory Report oder
MyHealth@EU, Entlassbrief nach HL7 Europe Hospital Discharge Report, Patientenkurzakte nach International
Patient Summary mit Profil `Bundle-uv-ips`; die Arten stehen in `tools/originale-gesundheit-dokumenttyp-modul.json`) und legt es unverändert als
autoritatives Original in der Mappe ab (`_einlesenAutoritativ` → `flowImportAutoritativ`); `parse` liefert
bewusst `null`, weil der Weg keinen Feld-Plan erzeugt. So steht es auch in der Faktenbasis. Aus einer
abgelegten Patientenkurzakte kann die Mappe danach Werte übernehmen; eine IPS ohne Profil liest `fhir-ips`
(U2-ADR-049).

### Die Anfrage einer Stelle kommt in zwei Formen

Eine Stelle schickt ihre Anfrage als signiertes JWS. Die App liest zwei Transportformen: die
bisherige (base64url des Umschlag-JSON) und die kompakte, `z1.` gefolgt von base64url des mit
deflate-raw gepackten JWS samt angehängtem Anbieter-Zertifikat. Die Signaturprüfung ist in beiden
Formen dieselbe. Beim Entpacken bricht die App über 64 KB ab. Ein QR auf einem Aushang trägt nur
eine kurze Adresse; der Server dahinter leitet auf die App-Adresse weiter, die Anfrage steht im
Fragment (U2-ADR-460). Zum Nachsehen: `tests/anfrage-kompakt.test.js`,
`grep -n "ANFRAGE_KOMPAKT_MAX_BYTES" vivodepot.html`.

---

## 2 · Was von außen nachgewiesen ist

Ein Format richtig zu schreiben, misst niemand, der es selbst geschrieben hat. Vivodepot lässt
darum fremde Prüfer gegen den eigenen Code laufen. Die Läufe hängen im
Konformitäts-Gate (`npm run test:konformitaet`), ECDSA und die X.509-Pfadprüfung in der vollen
Suite. Vor jedem Push verlangt ein Hook einen Beleg, dass die volle Suite für genau diesen Stand
grün lief. Fehlt der Beleg, fährt er das Konformitäts-Gate und die Suite selbst. Ändert ein Stand
seit dem letzten belegten nur Dateien einer festen Liste, laufen statt der vollen Suite die Proben
dieser Dateien.

| Prüfgegenstand | fremder Maßstab | Umfang |
|---|---|---|
| Ed25519-Signaturen | Wycheproof (Google) | 150 Vektoren, 88 gültig, 62 ungültig |
| AES-256-GCM | NIST CAVP | 20 Encrypt, 5 Decrypt-PASS, 5 Decrypt-FAIL |
| AES-GCM Randfälle | Wycheproof | 39 gültig, 27 ungültig |
| HKDF-SHA-256 | RFC 5869 | 3 Testvektoren |
| HKDF Randfälle | Wycheproof | 83 gültig, 3 ungültig |
| HMAC-SHA-256 | Wycheproof | 174 Vektoren, 66 gültig, 108 ungültig |
| PBKDF2-HMAC-SHA-256 | Wycheproof | 60 Vektoren, alle gültig |
| ECDSA-Signaturen im X.509-Leser | Wycheproof | P-256/SHA-256: 484 Vektoren, 174 gültig, 310 ungültig; P-521/SHA-512: 542 Vektoren, 232 gültig, 310 ungültig |
| X.509-Pfadprüfung | x509-limbo (C2SP) | 71 von 9 802 Fällen im Umfang des Lesers, 14 SUCCESS, 57 FAILURE; 15 der FAILURE-Fälle nimmt der Leser an, jeder in einer Liste geführt: 13 bewusst anders, 1 nach einer entschiedenen eigenen Regel, 1 als offener Befund geduldet |
| Barrierefreiheit, Haupt-App | axe-core, WCAG 2.2 AA | alle Sichten, 0 Verstöße (Liste: `tools/axe-sichten.json`) |
| Barrierefreiheit, Lese-App | axe-core, WCAG 2.2 AA | alle Sichten, 0 Verstöße (Liste: `tools/axe-sichten.json`) |
| Offline-Garantie | Playwright, echter Netzwerk-Mitschnitt | 0 externe Requests über den ganzen Ablauf |

Mit den HMAC- und PBKDF2-Vektoren prüft Vivodepot wie bei AES und HKDF die WebCrypto von Chromium, mit
denselben WebCrypto-Aufrufen wie der Kern, Signieren bzw. Ableiten
(`tests/konformitaet/krypto-vektoren.mjs`, 5.2-A-13 und 5.2-A-14).
Mit den ECDSA-Vektoren und x509-limbo prüft Vivodepot eigenen Code aus dem Kern, ausgeführt in Node:
`tests/x509-leser.test.js` (Vektordateien per SHA-256 gepinnt) und `tests/x509-limbo.test.js`. Die übrigen
Fälle von x509-limbo sind mit Grund eingeteilt; die Schwelle steht in
`tests/konformitaet/vectors/x509-limbo/README.md`, die angenommenen Fälle in den Dateien daneben.

**SMART Health Links** (Senden und Abholen, `STANDARDS.md`) wurden in der xShare-Validierung auf
der Gazelle-Plattform gegen fremde Gegenstellen gefahren; der Manifest-Weg entstand, weil eine
Gegenstelle nur ihn kann. Diese Läufe hängen an einer externen Plattform und nicht im Push-Gate.
Im Repo halten `tests/shl-provider.test.js` und `tests/shl-abholseite.test.js` die Form fest (Link,
JWE, beide Wege, CSP der Abhol-Seite); ob die Abhol-Seite im echten Browser entschlüsselt, prüft
`node tools/shl-empfangen-probe.js` in einem bewussten Lauf gegen den Ablage-Host.

**Die FHIR-Profilvalidierung läuft im Push-Gate, bei Anlass** (`npm run test:konformitaet:extern`, gerufen von
`scripts/pruefe-fhir-gate.js`). Anlass ist ein Push, der eine ausgelieferte Datei oder eine Datei des Prüflaufs
ändert; ein Push ohne solche Datei fährt sie nicht. Sie braucht Java und den HL7-`validator_cli` in der
festgelegten Fassung. Fehlt eines davon, wird der Push abgewiesen: ungemessen gilt nicht als bestanden. Bis zum
19.09.2026 lief sie nur getrennt (U2-ADR-106).

---

## 3 · Identifizierte Lücken

Vollständig, auch wo es unbequem ist.

**`provider-credential` hat keinen `parse`-Parser für unsignierten Text.** Das Format steht in
der Import-Liste, die Faktenbasis vermerkt „kein Parser hinterlegt" — das gilt für `def.parse`.
Gelesen wird das Format trotzdem: über den geprüften Pfad (`felderAusClaims`, aufgerufen aus
`importPlanGeprueft` erst nach bestandener Signaturprüfung). Kein angekündigter, nicht gebauter
Weg, sondern ein gated statt ein offener Lese-Pfad.

**Welche Export-Formate in der Datei ein Profil oder eine Fassung eines externen Standards nennen.** `fhir-ips` nennt in
`meta.profile` die `StructureDefinition`-URLs der IPS-Profile, dazu Profile der European Patient Summary. `kbv-pka` nennt die
KBV-Profile der Patientenkurzakte mit Fassung (`…|1.0.0`), `isik` das ISiK-Profil `ISiKDokumentenMetadaten` der gematik.
Die beiden vCard-Formate (`VERSION:4.0`) und `ics-vorsorge` (`VERSION:2.0`) nennen die Fassung ihres Standards. Die drei
`sd-jwt-vc-*`-Formate sind als SD-JWT VC erkennbar; ihre `vct` sind Typkennungen von Vivodepot (`urn:vivodepot:…`).
`fhir-messwerte` richtet sich nach seinem Format-Modul. `fim-json` und `xoev-verwaltung` (historische Kennung, derselbe
Inhalt wie `fim-json`) nennen den Abrufstand des FIM-Baukastens (`bezugsstand`) und im Block `felder` je Wert mit Bezug
Kennung, gepinnte Fassung und Freigabestatus des Bausteins (`fimFeld`, U2-ADR-456); der Block `stammdaten` trägt die
Verwaltungs-Stammdaten (Vertrauensniveau der BundID, E-Mail-Adressen) ohne Bezug, für das Einlesen. Eine Fassung, die das
Portal des Baukastens (fimportal.de) als „in Bearbeitung“ oder „Entwurf“ führt, steht im Export mit `fest: false`. Eine Schema-Version tragen
die beiden nicht, weil sie kein Datenschema einer Verwaltungsleistung ausfüllen (siehe nächster Absatz). `bildungsangaben`
nennt im Feld `schemaVersion` die Fassung des eigenen Formats (heute „vivodepot-bildung-1“); ein externer Standard steht nicht dahinter.

**`fim-json` bezieht die Angaben auf Bausteine des Baukastens; ein Datenschema je Leistung schreibt ein Format-Modul.**
FIM (Föderales Informationsmanagement) ist ein Standardwerk, kein Dateiformat. Vivodepot schreibt die Angaben des Depots als JSON und bezieht im Block `felder` jeden
Wert, für den die Bezüge-Tabelle (im Kern eine erzeugte Region, Abruf 28.09.2026) ein Datenfeld oder eine Datenfeldgruppe
des Baukastens nennt, auf diesen Baustein, mit Kennung, Fassung und Freigabestatus (U2-ADR-456). Ein Datenschema je
Verwaltungsleistung schreibt der Kern über ein eingelassenes, signiertes Format-Modul: als XML nach dem XSD oder als JSON
nach dem JSON-Schema der Leistung aus fimportal.de (Schreiber `xml@1` mit dem Namensraum des XSD in `namensraum`, bzw. `json@1` mit der `$id` des
Schemas in `schemaUri`); ab Werk
gibt es diesen Exportweg nicht. Die frühere Außendarstellung hat `fim-json` als dem FIM-Standard folgend und in Anträge
einlesbar beschrieben; korrigiert am 12.08.2026. Die Dokumentation dieses Repositorys (STANDARDS.md, INTEROPERABILITY.md, README.md)
beschreibt `fim-json` seit ihrer ersten Fassung nicht so.

**Die `sd-jwt-vc-*`-Exporte und der Dialog „An EUDI-Wallet übergeben“ schreiben SD-JWT, selbst signiert** mit einem
Ed25519-Schlüssel, den die App für jede Ausgabe neu aus Zufall erzeugt und nicht speichert (U2-ADR-457, Nachtrag 02.11.2026):
formkonform nach RFC 9901 §4.1, Vertrauen null ohne Institutionssignatur. Die Signatur zeigt, dass die Datei seit dem
Signieren unverändert ist und zu dem Schlüssel in ihrem Kopf passt; sie zeigt nicht, dass eine Stelle die Angaben bestätigt.
Seit dem Nachtrag vom 02.11.2026 trägt jede Datei-Ausgabe einen eigenen Zufallsschlüssel (32 Byte); zwei Ausgaben derselben Person lassen sich darüber nicht
verbinden. Ein SD-JWT-VC-Prüfer lehnt den Aussteller in der
Regel ab, weil der Schlüssel keiner Stelle zugeordnet ist (draft-ietf-oauth-sd-jwt-vc-19, §2.5 „Issuer Verification Key
Discovery and Validation“; ein Ökosystem kann dort eigene Regeln festlegen).
Kann der Browser kein Ed25519, entsteht eine unsignierte Selbstauskunft unter eigenem `typ` (`application/jwt`), kein SD-JWT.
Signiert sind außerdem die Antworten auf Anfragen, mit einem Schlüssel je Stelle, bei einer ungeprüften Stelle je Anfrage
(`ANTWORT_SIGNIEREN`, U2-ADR-501; siehe SECURITY.md). Die Antwort als JWE (U2-ADR-449) ist verschlüsselt und gegen Veränderung
geschützt, belegt aber keine Herkunft. Der separate Aussteller `vivodepot-vc-issuer.html` signiert; er ist nicht die App.
Zum Nachsehen:
- `grep -n "compact: true" formats/sd-jwt.js` zeigt die Form der drei Exporte mit `application/dc+sd-jwt`.
- `grep -nE "outputKey|keyForOutput" crypto/answer-key.js crypto/sd-jwt.js` zeigt den Schlüssel je Ausgabe und seinen Aufruf im Export.
- `grep -n "alg: 'none'" crypto/sd-jwt.js` zeigt nur den Rückfall mit dem eigenen `typ` `SELF_STATED_TYPE`.
- `node tools/sdjwt-selbstsignatur-messen.js` prüft gegen die Normvektoren, mit `--jose <pfad>` gegen eine unabhängige
  Bibliothek.

**Die JWE-Serialisierung der SMART Health Links ist von Hand geschrieben** (keine jose-Bibliothek
im Kern) und hat noch keinen externen Krypto-Review. Der Round-Trip ist geprüft
(`tests/shl-provider.test.js`), die Serialisierung selbst von niemandem außerhalb (U2-ADR-047).

---

## Was hier bewusst nicht steht

**Keine Roadmap.** Ein Format, das noch nicht existiert, gehört nicht in ein Dokument über
Interoperabilität.

**Keine Feldlisten je Format.** Die stehen im Code und in den Prüfläufen; sie hier zu wiederholen
schafft eine zweite Quelle, die veraltet.

**Keine Zusage über Empfänger-Systeme.** Dass Vivodepot ein Format standardkonform schreibt,
heißt nicht, dass ein bestimmtes Fachverfahren es annimmt. Diese Prüfung kann nur der Empfänger
führen.
