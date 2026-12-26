# Vivodepot · Standards im Code: Erzeugen und Einlesen

**Jede Zahl und jede Versions-/Profil-Angabe hier stammt aus [`docs/faktenbasis.md`](docs/faktenbasis.md)**
— einer maschinell erzeugten Datei, die `tools/faktenbasis-erzeugen.js` direkt aus dem geladenen
Kern (`vivodepot.html`) und dem ADR-Bestand (`docs/adr/`) baut, nicht aus einem Kommentar oder
Gedächtnis. Was dort nicht steht, steht auch hier nicht. Bei Abweichung zwischen Code und
Faktenbasis schlägt `tests/faktenbasis-aktualitaet.test.js` an. Den jeweils gültigen Wert trägt
die aktuelle `docs/faktenbasis.md`.

---

## Lesehinweise

Vivodepot ist ein einzelnes, im Browser laufendes, verschlüsseltes Dokumentendepot
(`vivodepot.html`). Für jedes Datenformat unten gilt dieselbe Frage: **erzeugt oder liest der
Code es tatsächlich, und trägt es ein nachweisbares Versions-/Profil-Merkmal?** Fehlt ein
solches Merkmal, steht das ausdrücklich da — als „kein Versions-/Profil-Marker im Code
gefunden", nicht als übersprungene Zeile.

Ein Format kann **exportieren**, **importieren**, oder beides. `nurExport`/`nurImport` markiert
einseitige Wege; `ohneAuswahl` markiert Formate, die immer den vollen Datensatz des jeweiligen
Sektors ausgeben (keine Feld-Auswahl vor der Ausgabe).

---

## Gesundheitsdaten — FHIR R4 / International Patient Summary (IPS)

**Export:** `fhir-ips` → `formats/fhir-ips.js` (`build`), Sektor health, MIME `application/fhir+json`.

Die erzeugten Ressourcen tragen elf IPS-/EPS-`StructureDefinition`-Profil-URLs im Code
(`http://hl7.org/fhir/uv/ips/StructureDefinition/{Patient,AllergyIntolerance,
MedicationStatement,Condition,Procedure,Composition,Bundle}-uv-ips` sowie
`http://hl7.eu/fhir/eps/StructureDefinition/{device,deviceUseStatement,composition,bundle}-eu-eps`)
und decken elf `resourceType`-Werte ab: Patient, AllergyIntolerance, MedicationStatement,
Condition, Procedure, Device, DeviceUseStatement, Composition, RelatedPerson, Provenance,
Bundle.

**Import:** `fhir-ips` liest über einen generischen JSON-Parser (`_jsonParse`) — kein eigenes
Versions-/Profil-Merkmal im Import-Pfad selbst nachweisbar; die Validierung der Profil-Treue
liegt auf der Export-Seite.

**Import als Original:** `fhir-lab` liest ein medizinisches FHIR-Dokument ein (Laborbefund nach HL7 Europe
Laboratory Report oder MyHealth@EU, Entlassbrief nach HL7 Europe Hospital Discharge Report, Patientenkurzakte
nach International Patient Summary mit Profil `Bundle-uv-ips`; die Arten stehen in `tools/originale-gesundheit-dokumenttyp-modul.json`) und legt
es unverändert als autoritatives Original in der Mappe ab (`_einlesenAutoritativ` → `flowImportAutoritativ`).
Der Weg erzeugt bewusst keinen Feld-Plan, sondern hält das Dokument wie ausgestellt.
Aus einer abgelegten Patientenkurzakte kann die Mappe danach Werte übernehmen; eine IPS ohne Profil liest
`fhir-ips` (U2-ADR-045/048/049, U2-ADR-360).

**Autoritative Original-Ablage:** extern ausgestellte FHIR-Dokumente (z. B. eu-hdr-Entlassbriefe,
autoritative IPS-Bundles) werden verbatim gehalten, nicht neu erzeugt — eine eigene Datenklasse,
kein Producer-Pfad.

**Messwerte aus Geräten und Apps:** `fhir-messwerte` → `messwerteAusgabe()`, Sektor health, MIME
`application/fhir+json` aus dem Format-Modul, reiner Export (`nurExport`, `ohneAuswahl`). Ein Bundle vom Typ collection aus Patient und
je Messwert einer `Observation` (FHIR R4 4.0.1), zusammengesetzt aus der Vorlage des Format-Moduls `tools/fhir-messwerte-ausgabe-modul.json`
(der Kern kennt das Format nicht): Code und Einheit so, wie das Modul der Messreihe sie setzt (LOINC, UCUM); die Codes der Vitalwerte
tragen Kategorie und Profil `vital-signs` aus dem Ausgabe-Modul. Daneben ein PDF je Code und der Link mit QR-Code über die Registry der Formate (U2-ADR-530).

**Relevante ADRs:** U2-ADR-007 (Gesundheits-Sektor, FHIR über Template), U2-ADR-045
(autoritative Original-Ablage), U2-ADR-049 (IPS auf dem autoritativen Verbatim-Passthrough),
U2-ADR-076 (FHIR-Narrativ-Renderer), U2-ADR-079 (delegierter IPS-Export, RelatedPerson +
Provenance), U2-ADR-081 (Provenance auch im Selbst-Fall), U2-ADR-087 (eu-eps-Konformität,
Procedures + Medical Devices), U2-ADR-107 (Export-Gate deckt beide IPS-Pflichtfelder der
Identität), U2-ADR-105 (`dataAbsentReason` für undatierte Prozeduren/Medizinprodukte).

---

## Weitergabe — SMART Health Links (SHL)

**Senden:** ein autoritativer Mappe-Eintrag (verbatim gehaltenes FHIR-Dokument) wird im Kern als
**JWE compact** nach RFC 7516 verschlüsselt (`alg: dir`, `enc: A256GCM`,
`cty: application/fhir+json`, WebCrypto) und als `shlink:/`-Link nach der SMART-Health-Links-
Spezifikation beschrieben (`documentLinkParts` im Kern, `build` in `crypto/health-link.js`). Zwei Freigabewege
(`WAYS` in `crypto/health-link.js`): „direkt“ mit `U`-Flag (Direkt-Abruf der Datei, Voreinstellung) und
„manifest“ ohne Flag (Manifest-Abruf per `POST`, der Regelweg der Spezifikation). Der Schlüssel
reist im Link; der Ablage-Host sieht nur Chiffre.

**Ablage und Abholen:** außerhalb des Kerns, auf `share.vivodepot.de`. Der Kern lädt nie selbst
hoch und ruft nie selbst ab (`connect-src 'none'`); hochgeladen wird über eine eigene Ablage-Seite,
abgeholt über die Abhol-Seite (`share/empfangen.html`), die einen fremden `shlink:/` auflöst, die
Datei im Browser entschlüsselt und zum Speichern anbietet. Eingelesen wird die gespeicherte Datei
danach über „Daten einlesen".

**Relevante ADRs:** U2-ADR-047 (SHL-Provider, Korrektur 26.09.2026: zwei Freigabewege),
U2-ADR-183 (Ablage-Host, Nachtrag 26.09.2026: Abhol-Seite), U2-ADR-044 (Richtungsfrage, Nachtrag
26.09.2026: beide Richtungen), U2-ADR-045 (autoritative Original-Ablage, Quelle des Klartexts).

---

## Selbstauskunft-Nachweise — SD-JWT VC

**Export**, jeweils als eigenständiges Format, SD-JWT in kompakter Form (RFC 9901), MIME `application/dc+sd-jwt`,
Endung `.sd-jwt`:

| Sektor | Kennung | Erzeuger | `vct`-Kennung im Code |
|---|---|---|---|
| Identität | `sd-jwt-vc-identitaet` | `sd-jwt-vc-identitaet-format-modul.json` | `urn:vivodepot:identitaet` |
| Finanzen | `sd-jwt-vc-finanzen` | `sd-jwt-vc-finanzen-format-modul.json` | `urn:vivodepot:finanzen` |
| Sozialversicherung | `sd-jwt-vc-sozialversicherung` | `sd-jwt-vc-sozialversicherung-format-modul.json` | `urn:vivodepot:sozialversicherung` |

Alle drei sind **Selbstauskünfte, selbst signiert** mit einem Ed25519-Schlüssel, den die App für jede Ausgabe neu aus Zufall
erzeugt (U2-ADR-457, Nachtrag 02.11.2026): formkonform nach RFC 9901 §4.1, Vertrauen null ohne Institutionssignatur. Ein SD-JWT-VC-Prüfer lehnt
den Aussteller ab, weil der Schlüssel keiner Stelle zugeordnet ist (weder ein https-Aussteller noch x5c). Kann der Browser kein
Ed25519, entsteht eine unsignierte Selbstauskunft unter eigenem Typ (`application/jwt`, Endung `.jwt`), kein SD-JWT. Die
`vct`-Kennungen sind mechanisch aus dem jeweiligen Erzeuger extrahiert, kein handgepflegter Wert; registrierte Typen gibt es
für diese drei Nachweise noch nicht.

**Import:** alle drei lesen die kompakte Form und die frühere JSON-Selbstauskunft. Die eigene Selbst-Signatur wird vor der
Übernahme gegen den Schlüssel im Kopf geprüft; jede andere signierte Form bleibt abgewiesen (U2-ADR-080).

**Prüfer:** `tests/konformitaet/adapter/sd-jwt-jose.mjs` (unabhängige Bibliothek jose, gepinnt) und die Normvektoren aus
RFC 8037 und RFC 9901 in `tests/sdjwt-selbstsignatur.test.js`.

**Relevante ADRs:** U2-ADR-030 (Sozialversicherungs-Sektor, Selbstauskunft, Variante A; das Muster gilt auch für Identität
und Finanzen) und U2-ADR-457 (die Selbst-Signatur, die die unsignierte Form ablöst).

---

## Kontakte und Termine — vCard 4.0 / iCalendar 2.0

**Export:**

| Kennung | Erzeuger | Sektor | Flags | Version im Code |
|---|---|---|---|---|
| `vcard-identitaet` | `formats/vcard.js` (`writeIdentity`) | identity | — | `VERSION:4.0` |
| `vcard-menschen` | `formats/vcard.js` (`writePeople`) | people | `ohneAuswahl` | `VERSION:4.0` |
| `ics-vorsorge` | `formats/icalendar.js` (`writeDueDates`) | advanceCare | `nurExport`, `ohneAuswahl` | `VERSION:2.0` |

`vcard-menschen` und `ics-vorsorge` geben immer den vollen Datensatz des Sektors aus (keine
Feld-Auswahl); `ics-vorsorge` ist zusätzlich reiner Export ohne Gegenstück auf der Import-Seite.

**Import:** `vcard-identitaet` und `vcard-menschen` lesen über `simpleCards` in
`formats/vcard.js` — dieselbe Parser-Funktion für beide Kennungen, kein eigenes Versions-Merkmal im Import-Pfad selbst
nachweisbar (die Version wird beim Export geschrieben, nicht beim Import geprüft).

**Relevante ADRs:** U2-ADR-072 (Personen-Cluster + Notfall-QR-Nachzug), U2-ADR-077 (Notfall-QR-
Kodierung: Klartext → Kontakte-vCard, Option C), U2-ADR-118 (ICS-Kalender hängt an den
Prüfterminen — Instrument-Datum wird Dokument).

---

## Finanzen — CAMT.053

**Import:** `camt053` → `camt053-format-modul.json`, Sektor finance, `nurImport` (reiner Import, kein
Export-Gegenstück). Kein Versions-/Profil-Marker im Code gefunden — die Kontoauszugs-Struktur
wird gelesen, ohne dass ein CAMT-Schema-Namensraum oder eine Versionsangabe im Erzeuger-Quelltext
selbst auftaucht.

**Relevantes ADR:** U2-ADR-074 (Konten-Liste + Bankvollmacht-Verweis + Import-Umschrift).

---

## Verwaltung, Bildung und Meldewesen — Verwaltungs-Stammdaten, FIM, Bildungsangaben, EDC (extern), ELSTER, xMeld

Sechs Kanäle. Keiner trägt einen **mechanisch nachweisbaren Versions- oder Profil-Marker eines Standards im
Erzeuger-Quelltext**; das ist eine Lücke der Faktenbasis, keine Aussage, dass die Formate falsch wären.
Der Export `fim-json` nennt seinen Bezug (den Baukasten mit einem Stand-Datum und die Codeliste des
Freigabestatus), aber keine FIM-Schema-Version; je Feld nennt er Kennung, Fassung und Freigabestatus des Datenfelds bzw. der Datenfeldgruppe.
Eine Schema-Version behauptet dieses Dokument darum nicht.

| Kanal | Export | Import | Sektor |
|---|---|---|---|
| Verwaltungs-Stammdaten (die Kennung ist historisch; derselbe Inhalt wie `fim-json`) | `xoev-verwaltung` → `xoev-verwaltung-format-modul.json` | `xoev-verwaltung` → `_jsonParse` (erkennt die frühere eigene Form; eine heutige Ausgabe erkennt `fim-json`) | administration |
| FIM | `fim-json` → `fim-json-format-modul.json` | `fim-json` → `_jsonParse` | administration |
| Bildungsangaben (selbst erklärt, kein Nachweis und kein Standard dahinter) | `bildungsangaben` → `bildungsangaben-format-modul.json` | `bildungsangaben` → `_jsonParse` (liest auch die frühere Kennung `edci-bildung` und die frühere Schema-Version) | education |
| EDC/Europass (extern: fremd ausgestellt, als Original verwahrt, U2-ADR-443) | — | `edci-europass-extern` → `formats/edci-europass.js` (`nurImport`) | education |
| ELSTER | — | `elster` → `_jsonParse` (`nurImport`) | finance |
| xMeld | — | `xmeld` → `xmeld-format-modul.json` (`nurImport`) | identity |

Alle JSON-basierten Import-Pfade in dieser Gruppe laufen über denselben generischen
`_jsonParse` — das Format-spezifische Mapping passiert erst danach, außerhalb des unmittelbar
mit dem Text aufgerufenen Parsers, den die Faktenbasis erfasst.

---

## Depot-eigenes Format

**Import:** `json` — Vollimport früherer JSON-Vollexporte (`_vollDepotParsen`). Sicherung und Umzug gehen über die
verschlüsselte Depot-Datei („Sicherungskopie erstellen“).
Kein externer Standard, kein Versions-/Profil-Marker im Sinne dieses Dokuments: das depot-eigene
Format folgt der internen Datenmodell-Struktur, nicht einer externen Spezifikation.

**Migration von einer Vorversion:** `vivodepot-beta` (`nurImport`) liest einen früheren
Vivodepot-Datenstand ein. Den Leser trägt `migrations/earlier-app.js`.

**Anbieter-Nachweise (W3C Verifiable Credentials):** `provider-credential` ist im Import-Register
als `nurImport`-Kanal mit `def.signiert` geführt und trägt keinen `def.parse`-Parser für
unsignierten Text (`def.parse` ist `undefined`). Gelesen wird er stattdessen ausschließlich über
den geprüften Pfad — `importPlanGeprueft` ruft `def.felderAusClaims` erst nach bestandener
Signaturprüfung auf; ein echter, aber gated Lese-Pfad, kein fehlender. Geprüft werden dabei zwei
selbst-deklarierte VC-Typen aus der W3C-Verifiable-Credentials-Familie: `EuropeanDigitalCredential`
und `VivodepotProviderCredential`.

---

## Kryptographie

- Schlüsselableitung: PBKDF2, 600.000 Iterationen.
- Verschlüsselung: AES-256-GCM.
- Signaturen: EdDSA primär, ES256 als Fallback.
- Interne Krypto-Version: **3 und 4** — 3 ist die Schlüsseltrennung (U2-ADR-016), 4 der Zerfall
  in Feld-Einheiten (U2-ADR-149). Beide sind lesbar (`KRYPTO_VERSION_ALLOWLIST`); 3 bleibt
  ausdrücklich als Rückweg stehen, nicht als Altlast.

---

## Interner Versionsstand

<!-- STANDZAHLEN:BEGIN — erzeugt von tools/build-standzahlen.js; Quelle: vivodepot.html -->
Schema-Version 114, `SCHALEN_STAND` v1117.
<!-- STANDZAHLEN:END -->

---

## Abgrenzung

Vier Fähigkeiten existieren im Code nicht: FHIR-Fragebogen-/Questionnaire-Export,
Solid-Pod-/RDF-Export, eine „Weitergabe-Datei" mit vier Profilen, und ein Companion-Schema-Editor
für Institutionen. Sie tauchen hier nicht auf, weil
kein Export-, Import- oder Erzeuger-Eintrag in `docs/faktenbasis.md` sie trägt. Sollte eine
dieser Fähigkeiten künftig gebaut werden, gehört sie erst nach einem frischen Faktenbasis-Lauf
in dieses Dokument — nicht vorher.

---

## Pflege

Dieses Dokument wird von Hand geschrieben, aber jede Zahl darin ist gegen
`docs/faktenbasis.md` nachprüfbar. Bei einer Aktualisierung: zuerst
`node tools/faktenbasis-erzeugen.js` laufen lassen, dann die Abschnitte hier gegen die neue
Faktenbasis abgleichen — nicht umgekehrt.
