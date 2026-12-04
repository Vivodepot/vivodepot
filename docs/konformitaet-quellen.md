# Konformitäts-Quellen

**Zweck:** Diese Liste ordnet jede Aussage der öffentlichen
Konformitätsseite ihrer **echten, automatisch laufenden Quelle** zu. Beim V1-Launch wird
die Seite aus diesen Quellen gespeist — **nicht** aus dem Gedächtnis oder aus datierten
Hand-Zählungen. Jede Zahl unten stammt aus einem Gate, der bei einem echten Verstoß ROT
wird (Negativ-Probe je Gate verifiziert).

**Maßgabe:** Läuft ein Gate nicht echt (stiller Skip / deklariert-aber-nicht-geprüft), darf
seine Aussage NICHT auf die Seite. Frühere Fälle: HL7-Validator (skippte still), OSV
(manuell, „bei jedem Commit" deklariert), „19/19 extractable" (datierte Hand-Zählung),
eine überzeichnete Zahl von Sichten — alle hier auf echte Gates umgestellt.

---

## Gates & Quellen (alle echt ausführend)

| Aussage (Seite) | Echte Zahl/Quelle (V1) | Gate-Datei | Frequenz |
|---|---|---|---|
| ~~HL7 FHIR Validator (eu-lab, self-erzeugt)~~ | **Gate ersatzlos entfernt (U2-ADR-050):** der self-erzeugte `fhirLabBundle`-Generator entfiel — self-attestiert war strukturell nie eu-lab-konform (performer=Patient). Der konforme Laborweg ist der **autoritative Import** des Original-Befunds (U2-ADR-045/048); dessen Erkennung/Ablage deckt ein Test im internen Prüfbestand per-commit | — | — |
| **HL7 FHIR Validator (IPS/eu-eps, `externe-validatoren.mjs`)** | **Im Push-Gate bei Anlass (seit 19.09.2026):** festgelegte Fassung (6.9.12) mit SHA-256, vom Hersteller geladen, danach aus dem lokalen Cache, kein Re-Hosting. Fehlt Java oder der Prüfer, oder ist er nicht die festgelegte Fassung, wird der Push abgewiesen. Von Hand gefahren steht ein fehlender Prüfer als UNGEMESSEN da und zählt nicht als bestanden. | `scripts/pruefe-fhir-gate.js`, `tests/konformitaet/externe-validatoren.mjs`, Beschaffung `tools/hl7-validator-beschaffen.js` | **pre-push, bei Anlass** (ausgelieferte Datei oder Datei des Prüflaufs geändert) |
| **OSV.dev Schwachstellen-Scan** | 0 Schwachstellen (Lauf 11.10.2026); abgefragt werden vier Pakete: `jspdf@4.2.1`, `qrcode-generator@1.4.4`, dazu `@noble/ed25519` und `lucide-static` ohne Fassung; rot bei einer Meldung, bei einem Scan-Fehler und bei einem Eintrag der Stückliste, der weder abgefragt noch benannt ausgenommen ist | `scripts/osv-scan.py`, `tests/osv-scan-auswahl.test.js`, `.github/workflows/osv-scan.yml` | per-commit |
| **SBOM (CycloneDX 1.6)** | 3 Libraries inline (`jspdf@4.2.1`, `qrcode-generator@1.4.4`, `noble-ed25519` am Stand `1.6.0-pre-audit`) + Code-Listen; @vd-lib/SBOM/TPL konsistent | `tests/compliance.test.js` (Tests 1–6) | per-commit (`npm test`) |
| **jsPDF-Version** | 4.2.1 (advisory-frei lt. OSV) | SBOM-Komponente `jspdf` | aus SBOM |
| **Externe Krypto-Vektoren** | **419/419 bestanden** — RFC 5869 HKDF 3 · NIST CAVP AES-GCM-256 30 · Wycheproof AES-GCM-256 66 · Wycheproof HKDF-SHA-256 86 · **Wycheproof HMAC-SHA-256 174** (neu 19.08.2026 — die Primitive der pseudonymen Feld-Adressen) · **Wycheproof PBKDF2-HMAC-SHA-256 60** (neu 19.08.2026 — eine Lücke, die schon vor dem Zerfall bestand: jedes Öffnen eines Depots läuft über PBKDF2, geprüft wurde es gegen keinen externen Vektor) | `tests/konformitaet/krypto-vektoren.mjs` | CI (`test:konformitaet`) |
| **Unabhängiger Krypto-Harness** | Eigener Code, eigener Prozess, eigener `vm`-Kontext gegen die kanonische Blockquelle: Block-Pin · RFC 5869 HKDF · **RFC 4231 HMAC-SHA-256** · NIST-GCM-Anker über zwei Engines · die Primitiven der Krypto-Generation 4 (Adress-Determinismus, Schlüsseltrennung, erweiterte AAD, Nicht-Extrahierbarkeit). **Bis zum 19.08.2026 lief er in keinem Kreislauf** — er stand in keinem npm-Skript und in keinem Workflow. Absichtlich NICHT in `node --test`: sein Wert liegt darin, dass er nicht dieselben Annahmen trägt wie der Code, den er prüft | `tools/independent-krypto-harness.js` | CI (`npm run krypto:harness`) |
| **Wycheproof ECDSA (X.509-Leser)** | P-256/SHA-256: 484 Vektoren (174 gültig, 310 ungültig) · P-521/SHA-512: 542 Vektoren (232 gültig, 310 ungültig); jeder Vektor gegen `_ecdsaDerZuRs` und `_x509EcdsaPruefen` aus dem Kern, ausgeführt in Node; Vektordateien per SHA-256 gepinnt; Rot-Beweis: eine Prüfung, die alles annimmt oder alles abweist, fällt | `tests/x509-leser.test.js` | volle Suite (`npm test`) |
| **x509-limbo (C2SP), Pfadprüfung des X.509-Lesers** | 71 von 9 802 Fällen im Umfang des Lesers (14 SUCCESS, 57 FAILURE); 15 der FAILURE-Fälle nimmt der Leser an, jeder in einer Liste geführt: 13 bewusst anders, 1 nach einer entschiedenen eigenen Regel, 1 als offener Befund geduldet; von den SUCCESS-Fällen dürfen höchstens 3 abgewiesen werden, sonst rot; Rot-Beweise in beiden Proben; Schwelle und Einteilung: `tests/konformitaet/vectors/x509-limbo/README.md` | `tests/x509-limbo.test.js` | volle Suite (`npm test`) |
| **Offline-Garantie** | **0 externe HTTP/S-Requests** bei Laden + Nutzung · keine WebSockets · zusätzlich CSP `connect-src 'none'` | `tests/konformitaet/offline-garantie.mjs` | CI (`test:konformitaet`) |
| **extractable: false** | **10/10 geheime/private CryptoKeys** nicht-extrahierbar (PBKDF2 · HKDF · AES-GCM · Ed25519) · 1 öffentlicher Schlüssel (legitim extrahierbar) — Runtime-verifiziert | `tests/konformitaet/extractable-inventur.js` | CI (`test:konformitaet`) |
| **WCAG 2.2 AA (axe-core)** | **alle Sichten gescannt, 0 Violations** (Welcome · Zuhause · die Lebensbereiche · Anlass-Auswahl · Bestand-Auswahl · die Situationen · Notfall · Einstellungen · Export-Übersicht · Mappe · Prüftermine · Depot-Liste · Eintragen-Übersicht · Angehörigen-Blatt · Sub-Depot-Kontext · Verwaltete Depots · Entsiegeln-Dialog; Liste: `tools/axe-sichten.json`) · Logotype-Ausnahme WCAG 1.4.3 (Gold-Wortmarke) | `tests/konformitaet/wcag-axe.mjs` | CI (`test:konformitaet`) |
| **Institutions-Vorlagen: Herkunft der Code-Werte** (U2-ADR-040-Nachtrag 4b) | Eine mitgebrachte `codeListe` muss auf eine **bei uns geführte Terminologie** zeigen (`uri`-Abgleich); unbekannt → Ablehnung mit benannter Ursache. Geführte Systeme: `atc`, `snomedAllergen`, `icd10`, `loinc`, `esco`, `xoev-rollencode` — maschinenlesbare Quelle: `code-listen/*.json` + `REIHENFOLGE` in `tools/build-code-listen.js` (Laufzeit-Registry: `CODE_LISTEN`, `vivodepot.html`) | `validateTemplate` (`vivodepot.html`), ein Test im internen Prüfbestand | per-commit (`npm test`) |
| **VdCrypto-Block-Integrität** | Block-Hash `4cd539cd…` byte-identisch (Kern + Lese-App) | `tests/vdcrypto-block-integritaet.test.js` u. a. | per-commit (`npm test`) |
| **SMART Health Links, Senden** (U2-ADR-047) | JWE `dir`/`A256GCM` entschlüsselt byte-verbatim zum Original · zwei Freigabewege (`U`-Flag bzw. Manifest ohne Flag), der leere Flag-Wert wird nicht still zu `U` · der Kern lädt nie selbst hoch | `tests/shl-provider.test.js` | per-commit (`npm test`) |
| **SMART Health Links, Abholen** (U2-ADR-183) | Abhol-Seite `share/empfangen.html` strukturell: eigene CSP ohne `unsafe-inline`, keine fremden Quellen, AAD beim Entschlüsseln, Schlüssel in keinem Abruf · **der Kern bleibt bei `connect-src 'none'`** | `tests/shl-abholseite.test.js` | per-commit (`npm test`) |
| **SMART Health Links, Entschlüsselung im Browser** | Abhol-Seite entschlüsselt eine echte Wegwerf-Freigabe byte-genau, verbraucht sie, weist Abgelaufenes und `http://` ab, ohne abzurufen — **ungemessen** ohne Host oder bei Rate-Limit, nie still grün | `tools/shl-empfangen-probe.js` | bewusster Lauf (erzeugt eine Freigabe auf `share.vivodepot.de`) |
| **Behavior-Suite** | grün; die Zahl der Tests nennt die Ausgabe des Laufs | `npm test` | Schnellstufe im pre-commit, volle Suite im pre-push |

---

## Korrigierte Überzeichnungen (Wahrheit vs. alte Seite)

- **Eine überzeichnete Zahl gescannter Sichten** (alte Seite, nie automatisch geprüft) → jetzt **real aufgezählte, automatisch gescannte V1-Sichten** (s. axe-Gate; Liste: `tools/axe-sichten.json`). Beide axe-Läufe verlangen genau die Sichten dieser Liste: eine Sicht, die sich nicht öffnen lässt, macht den Lauf rot; eine Ausnahme steht nur namentlich mit Grund in der Liste — aktuell keine.
- **„19/19 extractable, 29.05.2026"** → war eine datierte **Hand-Zählung** (10× importKey + 9× deriveKey), kein Test. Jetzt **10/10 geheime/private Schlüssel Runtime-verifiziert** für V1 (V1 ist schlanker/stärker gewrappt als die Vorgängerfassung).
- **OSV „bei jedem Commit"** → war **manuell** (letzter Lauf der Vorgängerfassung 25.05.). Jetzt echter per-commit-Gate.
- **HL7-Validator** → skippte in der Vorgängerfassung still ohne Java; seit 19.09.2026 im pre-push bei Anlass.

## Negativ-Proben (jeder Gate wird bei echtem Verstoß ROT)

- Krypto-Vektoren: verfälschter Vektor → rot. ✓
- Offline: Detektor fängt externen Request einer Kontroll-Seite. ✓ (V1 selbst: CSP `connect-src 'none'` verhindert Requests doppelt.)
- extractable: ein test-weise extrahierbarer Geheimschlüssel → rot. ✓
- axe-WCAG: Kontroll-Seite (Bild ohne alt + Niedrigkontrast) → `image-alt` + `color-contrast` erkannt. ✓

## Offen

- Die öffentliche Validierungsseite wird beim Launch aus dieser Liste neu gespeist (Datum, echte Zahlen, V1-Bezug).
- V1-`release.yml` (SHA-256-Release-Integrität + SBOM-Erzeugung beim Release) — noch nicht vorhanden.
