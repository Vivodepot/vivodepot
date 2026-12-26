# U2-ADR-048 — eu-hdr (Entlassbrief) auf dem autoritativen Passthrough; Erkenner ehrlich benannt

**Datum:** 04.07.2026
**Status:** **Angenommen** (02.08.2026 offiziell angenommen) · vorher Entwurf · 04.07.2026 (gebaut, Suite/Gates grün; Annahme = Produktentscheidung).
**Nummer:** U2-ADR-048 (verifiziert: höchste belegte in `docs/adr/` ist U2-ADR-047).
**Typ:** Interoperabilität/Generalisierung + Namens-Hygiene (öffentliche Oberfläche).
**Bezug:** U2-ADR-045 (autoritative Original-Ablage, eu-lab) · U2-ADR-047 (SHL-Provider, profil-agnostisch) · U2-ADR-042 (Lab-Modul). xShare-Vertragskategorien: Patient Summary · Laboratory Reports · **Discharge Reports** (Gazelle-Fenster 21.08.). Spec-Recherche 04.07. (eu-hdr geladen: `hl7.fhir.eu.hdr#0.1.0-ballot`).
**Status heute:** gilt mit Nachtrag vom 23.12.2026 — die Typen stehen im Modul
`tools/originale-gesundheit-dokumenttyp-modul.json`, der Kern erkennt sie mit `recognisedOriginal`
(`vivodepot.html`). Lab und HDR laufen weiterhin über denselben Erkenner.

---

## Kontext

Die dritte Vertragskategorie ist der **Entlassbrief** (Hospital Discharge Report). Read-only-Inventur 04.07.: die eu-hdr-IG (`hl7.fhir.eu.hdr#0.1.0-ballot`) liefert vier `type=document`-Beispielbündel, Profil `http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr`, alle mit **echtem Autor** — `Composition.author` = Practitioner / PractitionerRole / Organization (nie Patient). Also **exakt die eu-lab-Konstellation**: der Wert liegt in der Attestierung durch die ausstellende Klinik/den Arzt, ein selbst-erzeugter Entlassbrief wäre keiner.

Damit ist Discharge **kein Neubau**, sondern derselbe Passthrough wie Lab: das echte Dokument verbatim einlesen (U2-ADR-045), read-only ablegen, konform per SHL teilen (U2-ADR-047). Ablage und SHL sind **profil-agnostisch** — sie legen/verschlüsseln das rohe `inhalt`, egal welcher Dokument-Typ. Es fehlte nur die **Erkennung** (heute lab-spezifisch: ein HDR-Dokument wurde als `fhir-ips` erkannt und geflacht → Provenienz verloren).

## Entscheidung

**Zwei kleine Edits an bestehendem Code, keine neue Krypto, kein Builder.**

- **Erkennung breiter:** eine Typ-Tabelle `MED_DOK_TYPEN` [{typ, muster, ig, label}] mit `lab` (Bundle-eu-lab) und `hdr` (bundle-eu-hdr). Profil-Muster **case-insensitiv** (eu-lab schreibt „Bundle" groß, eu-hdr „bundle" klein). Bleibt vor `fhir-ips` in der Registry.
- **Metadaten profil-abgeleitet** statt hart: `gepruefteIG` und Bürger-Label kommen aus dem erkannten Typ — lab → `hl7.fhir.eu.laboratory#2.0.0` / „Laborbefund", hdr → `hl7.fhir.eu.hdr#0.1.0-ballot` / „Entlassbrief".
- **Namens-Hygiene (öffentliche Oberfläche):** `_istFhirLabDokument` → **`_istAutoritativesMedDokument`** (der Name trug ab dem zweiten Typ eine Lüge — er erkennt jetzt Lab UND HDR). Konsequent mitgezogen: `_fhirLabAussteller` → **`_medDokAussteller`** (dieselbe Lüge, dieselbe exportierte Oberfläche). Neu: `_autoritativesMedDokumentTyp` liefert `'lab' | 'hdr' | null`.

Ein **weiterer** Dokument-Typ (z. B. IPS-Import verbatim statt geflacht) ist künftig EIN Eintrag in `MED_DOK_TYPEN` — kein Code-Zweig.

## Begründung

- **Ein Prinzip.** Lab und Discharge laufen jetzt auf demselben Passthrough; die SHL-Share-Schicht (047) teilt beide profil-agnostisch. (Patient Summary bleibt der Sonderfall: selbst-erzeugt und legitim selbst-attestiert via `fhirIpsBundle` — andere Quelle, dieselbe Share-Mechanik.)
- **Namen dürfen nicht lügen — erst recht öffentlich.** Sobald ein Erkenner zwei Typen trägt, ist „…FhirLab…" falsch; die Umbenennung jetzt verhindert, dass der dritte Typ die Lüge zementiert.

## Konsequenzen

- Discharge (21.08.) ist damit auf demselben Fundament wie Lab; der Rest ist Konformitäts-/Gazelle-Arbeit am Bündel, kein App-Neubau.
- `hl7.fhir.eu.hdr#0.1.0-ballot` ist ein **Ballot-Vorabstand** — die deklarierte `gepruefteIG` spiegelt das; die harte Validierung läuft (wie bei Lab) in CI/Gazelle, nicht im Browser.

## Verifikation

- `tests/autoritativ-import.test.js` (+2): eu-hdr wird `typ=hdr` erkannt (Lab bleibt lab, vor `fhir-ips`); verbatim abgelegt mit Label „Entlassbrief" + `gepruefteIG` hdr, nicht geflacht, `inhalt` byte-verbatim. `tests/shl-provider.test.js` (+1): SHL-JWE-Round-Trip auch für eu-hdr byte-verbatim (profil-agnostisch). Fixture ursprünglich Bundle-HDR-Paolo-Marcheschi-Example.json (IG-Beispiel), portabel ins Repo — am 12.09.2026 durch ein selbst erzeugtes Profil-Bündel ersetzt (die Produktentscheidung: kein Fremdmaterial in `tests/fixtures/`; s. `tests/fixtures/README.md`).
- Umbenennungen in `load-kern.js` + Tests nachgezogen; keine alten Namen mehr im Code.
- Node-Suite **1114/0/1**. WCAG **33/0**. **Block-Pin `8d31c678…` unverändert.** `vivodepot.html.sha256` nachgezogen. Kein Push.

## Nachtrag 23.12.2026: Die Typen kommen aus Modulen, der Kern nennt keinen

`MED_DOK_TYPEN` und die vier Paketnamen im Kern entfallen. Ein Dokumenttyp ist eine Zeile in einem Prüfmodul der Art `dokumenttyp@1`: Profil-Muster,
Paket, Bereich, Dateiart, Beschriftung, Kurzform für das PDF und, wo es einen Leser für Felder gibt, das Format der Übernahme. Der Satz „künftig EIN
Eintrag in `MED_DOK_TYPEN`“ heißt jetzt: eine Zeile in einem Modul, ohne Eingriff in den Kern.

- **Reihenfolge:** Es gilt der erste Eintrag eines Typs und eines Pakets in der Reihenfolge des Rezepts. Das Modul der Originale steht vor allen anderen.
- **Bau:** Ein Rezept ohne ein solches Modul wird nicht gebaut. Ohne die Typen würde ein Arztdokument in Felder gelesen und das Original ginge verloren.
  Es genügt nicht, dass irgendein Modul Typen bringt: Verlangt wird das Modul mit der Angabe `store`. Fehlt es neben dem Modul der Packungsbeilage,
  bricht der Bau ab. Ebenso bei einer Zeile, die der Kern verwerfen würde, und bei einem doppelten Typ oder Paket.
  Das Modul muss außerdem die vier Typen führen, unter denen Depots schon Originale halten; fehlt einer, bricht der Bau ab.
- **Modul-Apps:** Der zweite Bauweg (`geruestMitErscheinungsbild`) setzt dasselbe Modul ein und fährt dieselben Bauproben.
- **Strengere Seite:** Als bekannt gelten die Typen nur zusammen mit dieser Angabe. Kennt der Kern keinen Typ, wird beim Öffnen jedes abgelegte Original
  sensibel, auch eines ohne Kennung; ausgenommen sind Bildungsnachweise, solange die Angabe da ist.
  Kennung, Original und das Kennzeichen als Original bleiben unverändert.
- **Gespeicherter Schlüssel:** Unter welchem Schlüssel ein Depot die Kennung eines Originals trägt, nennt das Modul (`store`). Er bleibt, wie er in den
  Depots steht; es gibt keinen Umzug, und ein Rezept mit einem anderen oder ohne Schlüssel wird nicht gebaut. Fehlt die Angabe doch, ist jedes Original
  sensibel und gesperrt: keine Weitergabe über einen Freigabe-Link, keine Übernahme in Felder, keine neue Ablage. Herunterladen geht weiter.
- **Fassung des Pakets:** Der Kern sucht sie in jedem Prüfmodul, das das Paket als Dokument führt, und nennt dafür keine Prüfer-Art.
- **Lesen:** Profile, Aussteller und das Vorhandensein einer Signatur liest `formats/fhir-reader.js` (`document.profiles`, `document.issuer`,
  `document.signed`). Eine Signatur wird als vorhanden gezeigt, nie als geprüft.

```yaml
konformitaet:
  - aussage: >-
      Der Kern nennt keinen Dokumenttyp eines Originals; ein Rezept ohne ein Modul mit den Typen wird nicht gebaut.
    zustand: erfuellt
    herkunft: U2-ADR-048, Nachtrag 23.12.2026
    pruefung:
      - tests/original-types-from-module.test.js "[Original types·Kernel] the kernel source names no pattern, no package and no short form of a type"
      - tests/original-types-from-module.test.js "[Original types·Build] a recipe without a module that names the types is not built"
      - tests/original-types-from-module.test.js "[Original types·Build] a recipe that lacks only the module of the health originals is not built, although the package leaflet brings types"
      - tests/original-types-from-module.test.js "[Original types·Stricter side] with the package leaflet as the only module of types, a health original is sensitive and locked"
      - tests/original-types-from-module.test.js "[Original types·Build] the module has to carry each of the four types that depots already keep"
      - tests/kern-raus-format-modul-probe.test.js "[Module app·Originals] the module app takes in a medical document as an original, and is not built without the module of the types"
  - aussage: >-
      Ein neuer Dokumenttyp entsteht allein durch ein Modul; ohne jedes Modul gilt jedes unbekannte Original als sensibel.
    zustand: erfuellt
    herkunft: U2-ADR-048, Nachtrag 23.12.2026
    pruefung:
      - tests/original-types-from-module.test.js "[Original types·Second module] an invented type works without a change of the kernel"
      - tests/original-types-from-module.test.js "[Original types·Stricter side] without any module every original of unknown type is sensitive and keeps its mark and its identifier"
  - aussage: >-
      Den gespeicherten Schlüssel der Kennung nennt das Modul, nicht der Kern; ohne die Angabe ist jedes Original sensibel und gesperrt.
    zustand: erfuellt
    herkunft: U2-ADR-048, Nachtrag 23.12.2026
    pruefung:
      - tests/original-types-from-module.test.js "[Original types·Stored key] the kernel names the stored key nowhere, and only the key that depots carry is built"
      - tests/original-types-from-module.test.js "[Original types·Stored key] without the statement every original is sensitive and locked, and its entry stays as it is"
```
