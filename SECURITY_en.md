# Vivodepot · Security

**Responsible party:** Vivodepot GmbH, Berlin
**Language:** This is an English translation of [`SECURITY.md`](SECURITY.md). The German `SECURITY.md` is authoritative. The
preliminary note and sections 1, 2, 4, 6 and 9 are translated in full; sections 3, 5, 7 and 8 are summarised and link to the
German text. Section numbers are the same in both files.

---

## Preliminary note

This document carries the security anchors binding for Vivodepot v1.0: key information of the Vivodepot Trust Authority, period of validity, verification paths, vulnerability reporting path. It is binding for every security-relevant statement to pilot partners and citizens.

Whoever opens the repository as a citizen, pilot partner, legal adviser or security auditor finds the central security statements here. If a statement in this document conflicts with a statement in an ADR, the ADR is binding for architecture decisions; this document carries the operational security anchors and is binding for key information and reporting paths.

---

## 1 · Public key of the Trust Authority

The private key of the Vivodepot Trust Authority signs the certificates, directly or through an intermediate level (issuing office, review office or institution), on which all Vivodepot-certified templates and provider configurations (white-label area) rest. The provider signs the templates themselves with the key from its certificate; Vivodepot signs the standard templates with a template key of its own (section 6.4). The path: Studio (signature of the template) → VC issuer or intermediate level (certificate) → citizen app (verification against the public key).

**Algorithm:** Ed25519. The anchor set of the application (`ANKER_SATZ`) carries only this anchor in this release. ES256 (ECDSA P-256) is not a fallback for the anchor. Below the anchor, the application verifies ES256 as well as Ed25519 for every P-256 key from a certificate (intermediate levels, templates of the providers). Today ES256 is used by the release file from the Secure Enclave and by the verification note of the signing office, the latter together with ML-DSA-65. Further anchors are created in a key ceremony: an anchor pair of Ed25519 and ML-DSA-65, under which the certificate of the signing office is doubly signed (U2-ADR-486, supplement of 2026-12-02; U2-ADR-498), and an ES256 anchor for future roles in the EUDI framework (U2-ADR-486, point 3).

**Key identifier (`kid`):** `vivodepot-trust-authority-v2-22082026` *(code source: `vivodepot.html`, constant `TRUST_AUTHORITY_PUBLIC_JWK`, field `kid`. Anchor rotation 2026-08-23 — the previous anchor `vivodepot-trust-authority-v1-11052026` was considered compromised and was replaced.)*

**Fingerprint (RFC-7638 JWK thumbprint, base64url):** `5gB8k3ITpqvDwldkESy9vewQU03F6ddv8UHx3bOAVOs` *(SHA-256 over the canonically sorted required members of the public key; used in the code as the provider identifier, reproducible with the app function `_jwkThumbprint(TRUST_AUTHORITY_PUBLIC_JWK)`.)*

**Period of validity:** The Trust Authority anchor is the root of trust and carries no expiry date itself; it is identified by its key version (`kid: vivodepot-trust-authority-v2-22082026`, generated 2026-08-22). What is limited in time are the **certificates it authorises**, not the root: external provider certificates 18 months (section 3), embedded official certificates 120 months (BMJ/BzgA, valid until 2036-08-23), the issuing-office certificate of the intermediate level (U2-ADR-172; `ABLAUF_MONATE_AUSGABESTELLE` in `vivodepot-vc-issuer.html`) 12 months. An anchor rotation takes place by re-issuing under a new key version in a new release (mechanism in section 3).

**Key generation:** offline, by the Vivodepot operator, kept in cold storage.

**Path of use:** embedded for verification in the citizen app, the reader app and the Studio, in the Studio for the certificate of the recipient office (U2-ADR-501, point 33); the VC issuer carries it as the public key it writes into the certificates for Vivodepot's own modules. Only the issuing tools load the matching private key: the VC issuer, the key splitter and certificate issuance on the command line; where it exists as a key file, the tool for changing the passphrase opens it as well. It is kept offline.

---

## 2 · Verification paths across several sources

The authenticity of the Trust Authority key can be verified at several independent places. Whoever cross-checks the public key embedded in the Vivodepot file against the fingerprint published here has a strong assurance that the file has not been tampered with.

### 2.1 Repository

The German `SECURITY.md` carries the fingerprint (section 1). Whoever holds it against the key embedded in the Vivodepot file checks the two against each other. Releases in the public repository carry the annotated tag `v1.0.<Fassung>` (Fassung = release number); not every delivered release has one (compare `git tag` with the sections in `CHANGELOG.md`). Every tag from v1.0.857 on is SSH-signed, older ones are not. Which delivered file belongs to which release is shown by its SHA-256 in section 8.

Vivodepot publishes the key against which the signature is verified at
`https://vivodepot.de/.well-known/vivodepot-allowed-signers`; it is not in this repository. Its fingerprint is
`SHA256:kLmBzq4m0aSBeHIw4cfkQOu4GS3fl+KqjXcAd8qYBxk` (ED25519). To verify, with `curl` and `git`:

```bash
curl -s https://vivodepot.de/.well-known/vivodepot-allowed-signers > allowed_signers
git -c gpg.ssh.allowedSignersFile=allowed_signers tag -v v1.0.857
```

The output contains `Good "git" signature for dev@vivodepot.de with ED25519 key
SHA256:kLmBzq4m0aSBeHIw4cfkQOu4GS3fl+KqjXcAd8qYBxk`, and `git` exits with status 0. If a different fingerprint appears there,
or `for dev@vivodepot.de` is missing (message `No principal matched`), the signature does not come from the release key.

If the release key changes, this section names for each key the releases it applies to („gilt ab v1.0.<n>“ — valid from,
„bis v1.0.<m>“ — up to), and the list under `.well-known` carries `valid-after` and `valid-before` for it. `git tag -v` checks this
validity against the date in the tag (from git 2.35 and OpenSSH 8.9); whoever signs sets that date. Before every tag,
Vivodepot additionally checks that exactly this key applies to the release. If a key is lost, it is revoked;
`valid-before` alone does not protect in that case.

How releases appear and how long they are supported is described in [`docs/release-planung.md`](docs/release-planung.md) (German).

### 2.2 Checksums per release

The checksums of the delivered releases are in [section 8](SECURITY.md#8--fingerabdruck-je-fassung) of the German file, complete since v1.0.1047; for some older releases the lines are missing. A downloaded product is checked against its line there.
The line „kern“ (core), the common program file of the release, can be recomputed from the source (from v937, added retroactively for v933); the verification path is in [section 8](SECURITY.md#8--fingerabdruck-je-fassung).
The recomputation is done at the public tag of the release; not every delivered release has one.
The products themselves cannot be rebuilt byte for byte from the public repository: Vivodepot's own templates are not part of it, and the build inserts invented substitute templates ([`DEVELOPING.md`](DEVELOPING.md), „The scaffold and the product“).

### 2.3 Commercial register

Vivodepot GmbH is registered at the Local Court of Charlottenburg (Berlin) under **HRB 289273 B**. This is not a fingerprint verification path in the sense of 2.1/2.2 — the commercial register publishes no cryptographic checksums. It is an independent authority for a different question: that a really existing, registered legal person stands behind this key, verifiable regardless of whether Vivodepot's own infrastructure (repository, homepage) is compromised. The entry can be viewed in the public company register (`https://www.unternehmensregister.de`).

### 2.4 Deviating fingerprint

Whoever sees templates or provider configurations signed with a key that does not match this fingerprint reports it to the vulnerability reporting point (section 4). A deviating signature can indicate a compromised Vivodepot file or a compromised provider — both are security-critical.

---

## 3 · Key rotation and future versions

*Summary; the German [section 3](SECURITY.md#3--schlüssel-rotation-und-künftige-versionen) is authoritative.* A planned rotation of
the Trust Authority key is announced through a publication of `SECURITY.md` with a new fingerprint line, the old fingerprint, a
period in which both keys are accepted, and a statement signed with the old key that authorises the new one. A compromise of the
Trust Authority private key cannot be solved inside the app, because the public key is embedded in every delivered file and the
app makes no online connection for it; Vivodepot then publishes the compromise and asks users to load a new version. Provider
certificates expire after 18 months at the latest (U2-ADR-038).

---

## 4 · Vulnerability reporting path

Vulnerabilities are reported to:

— **E-mail:** `security@vivodepot.de`
— **PGP key:** file `docs/security/pgp-pubkey.asc` (fingerprint: `30FB 9B42 7F12 095D 317B 4485 F527 3B32 959A 7D42`)
— **Response time:** acknowledgement of receipt within 2 working days. A reasoned first assessment within 10 working days.
— **Disclosure policy:** coordinated disclosure. Publication of the vulnerability after a mitigation has been provided, in agreement with the reporting person. For a critical vulnerability without a mitigation: publication with a warning to pilot partners no later than 90 days after the report.

### 4.1 Reportable vulnerabilities

— Manipulations of the Vivodepot file that lead to foreign Trust Authority keys
— Unexpected deviations in the behaviour of the crypto layer (for example: successful decryption with manipulated headers, JWS signatures that are wrongly accepted)
— Weaknesses in key management (for example: extractable keys that the architecture marks as `extractable: false`)
— Leaks in the trusted person's access with a second password
— Vulnerabilities of the handover file that lead to unexpected data leaks at the receiving institution
— SBOM inconsistencies that point to an undeclared third-party library

### 4.2 Scope

General UX shortcomings, feature requests and documentation improvements are tracked in the repository as regular issues, not through the vulnerability path.

---

## 5 · Cyber Resilience Act

*Summary; the German [section 5](SECURITY.md#5--cyber-resilience-act) is authoritative and carries the legal wording.* The section
names the two dates of application of the Cyber Resilience Act (Regulation (EU) 2024/2847, Art. 71(2)) that bind Vivodepot as manufacturer: the reporting obligation under
Art. 14 from 2026-09-11 and full conformity from 2027-12-11, together with the reporting deadlines, the planned conformity
assessment, the SBOM (`vivodepot.sbom.cdx.json`, CycloneDX) and the support period of each release.

---

## 6 · Structural residual risks

Vivodepot is a single-file offline browser application. Some risks cannot be solved by code changes in this class of application, for structural reasons. They are named here explicitly.

### 6.1 Tampering in the supply chain

Browsers have no native code-signing validation for HTML. If `vivodepot.html` is tampered with between distribution and use by the citizen (compromised website, manipulated USB stick in the sales channel, manipulated e-mail attachment), an attacker can replace the embedded Trust Authority public key. Mitigation runs through the verification paths of section 2 (hash comparison, distribution over several sources, verification of the batch by the pilot's IT) plus this security document itself — whoever checks the fingerprint here has an anchor outside the file.

### 6.2 Key rotation after a compromise

See section 3.2 of the German SECURITY.md.

### 6.3 Password strength at setup

When a self-chosen password is set, the minimum length of 12 characters is enforced (`PW_MIN_EIGEN`, `pwGrundFehler`). A depot with a shorter password from an earlier release still opens. The strength indicator below it is a hint and blocks nothing (`passwortStaerke`): below 12 characters it shows "weak"; above that it measures length and character classes, and a self-chosen password counts as "strong" only from 16 characters with at least three kinds of characters. It always rates a short list of common passwords, pure digit sequences and a single repeated character as weak. A password of six words from the word list, as the suggestion forms it, counts as strong (U2-ADR-463; probe `tests/passwort-nfc-klasse.test.js` · `[Passwort·Stärke offline]`). A strength estimator such as zxcvbn is not embedded. This remains a residual risk: a self-chosen password of common words that is not on the list is not recognised as weak by the indicator.

### 6.4 Signature of the standard templates

The four Vivodepot standard templates (living will, care directive, lasting power of attorney, organ donation) are **signed with a template key of Vivodepot's own**, not with the key of the Trust Authority (U2-ADR-040), and each carries an embedded signature. Vivodepot reproduces the models unchanged; the offices that publish them are not involved in the signature. The public part of the template key is carried by two certificates issued by the Trust Authority, one each for the Federal Ministry of Justice (today the Federal Ministry of Justice and Consumer Protection, BMJV) and for the Federal Centre for Health Education (today the Federal Institute for Public Health, BIÖG); both are embedded. On loading, the citizen app first checks the certificate against the embedded anchor (fingerprint from section 1), then the template against the key in the certificate and against its content; only validly signed templates are treated as official. If only the certificate has expired and signature and content match, the template stays visible with the note "outdated"; unsigned, signed differently or with a revoked certificate it is **rejected**.

### 6.5 Working memory in JavaScript

JavaScript engines (V8, SpiderMonkey) make internal copies of strings and keep them on the heap. Explicitly overwriting a password string (`str = '\x00'.repeat(str.length)`) gives no cryptographic guarantee: the garbage collector can keep the original copy for an undetermined time, and `ArrayBuffer`/`Uint8Array` fills (`key.fill(0)`) do not act retroactively on string copies already created.

**Memory hygiene implemented:**

— Short password lifetimes: the application uses the password of the person's own depot only for the operation in progress (opening, creating, changing the password, setting up the recovery code) and then gives up its variables for it. If the operation is waiting for input, it holds the password for that long: when creating, until the recovery-code step is completed or skipped; when opening, until the choice between the version on the device and the one in the file is made; when changing the password, until the new file is saved. For a partial-depot file opened on its own, the same applies to its password until work on it ends. The derived session key remains for as long as the depot is open.
— Leaving the page clears the keys: on `pagehide`, and after a set time in the background, `_hintergrundWipeVielleicht` drops the opened content and the session keys (U2-ADR-103, time limit U2-ADR-184); it does not do so while unsaved changes are open or if the last save failed.
— Sensitive operations in isolated function scopes: `deriveKey()` and `decryptData()` are separate async functions; local variables leave the stack after `return`.

**No cryptographic guarantee:** an attacker with physical access to memory (RAM dump, sleep image) can still come across remnants.

**Mitigation for citizens:** close the browser tab after use. After particularly sensitive operations (first setup, password change), restart the browser tab.

### 6.6 Unencrypted information in a depot file

The depot file begins with a file header, the identifier `VIVODEPOT` and one byte for the format version (U2-ADR-043,
`DATEI_MAGIC_PREFIX` in `vivodepot.html`). The envelope follows. Unencrypted there are:

- **Information for decryption:** the method (`kryptoVersion`), the salt of the key derivation (`pbkdf2`) and the depot salt
  (`depotSalt`). Files in older formats additionally carry the initialisation vector and the ciphertext here (`iv`, `ct`).
- **The identifier of the depot** (`depotUUID`).
- **The units** (`einheiten`): for each unit a derived address and the length, padded to 1-KiB steps (U2-ADR-464). The
  content of each unit is encrypted.
- **The compartments** (`umschlagTabelle`): for each compartment its identifier, the parameters of the key derivation and the keys per address,
  each wrapped with the anchor or compartment key; this also makes the number of entries visible. For a compartment for a
  circle of recipients, the compartment key also stands there, locked with the recipient's password (`fachSchluessel`). The
  secret part of each compartment entry (`geheim`) is encrypted.
- **The recovery** (`wiederherstellung`), if set up: form, salt and initialisation vector. The envelope itself
  (`huelle`) is encrypted.
- **The state mark** of a downloaded file (`stand_marke`, in older files `gespeichert_am`), U2-ADR-464.
- **The kind of a partial depot** (`art: "sub"`), only in a partial-depot file: it controls only the display and is bound in the secret part like every field outside the base set.
- **The location note** (`angehoerigenOrt`), if the holder enters one: text she writes herself so that a relative learns, before
  the password, where a second password is kept (U2-ADR-062-Nachtrag). Anyone who has the file can read it, even without
  this application. The application says so when the note is entered and advises keeping it imprecise.
- **Fields of a newer release**, if the file comes from a newer release and this release does not know them: they are written
  back unchanged; the application detects a change on opening through the plaintext binding (U2-ADR-156-Nachtrag
  Klartext-Bindung).

Locations: `DATEI_MAGIC_PREFIX`, `UMSCHLAG_FELDER_BEKANNT` and `UMSCHLAG_FELDER_BASIS` in `vivodepot.html`; the envelope is created in
`depotSerialisieren`. Way to check: the probe `tests/umschlag-klartext-ort-hinweis.test.js` records every field of the envelope with its reason
and checks the written envelope.

### 6.7 Infected device, manipulated browser extension

The application runs in the browser and can only protect what the browser leaves to it. Malware on the device and a
browser extension with access to the page can read along what is on the screen and what is typed, including the
password. No measure in the application helps against this.

**Mitigation for citizens:** open the depot only on a device you trust, and in a browser without
extensions that may access all pages.

### 6.8 Warning on opening

A warning from a mail program, browser or operating system when an HTML file is opened says nothing about whether the file
is genuine. Whether it is genuine is shown by comparing the fingerprint (section 2 and section 8). Conversely, a file
that opens without a warning has not been verified by that.

### 6.9 "Save page" and backup

Back up your depot with „Sicherungskopie erstellen“ (create backup copy), not with the browser's "Save page". If a browser saves the
running state of the page, that file contains information from an open depot in readable form.

The application recognises such a file on opening: it then executes nothing, shows no information and displays
a note instead. The information is still in the file and readable with a text editor; that is why the file should be deleted.

Since v930 the values in input fields are no longer in the source of such a file: in a Chromium state of the
page as delivered by `page.content()` and Chromium's MHTML capture, they appear neither as an attribute nor as the content
of a text field. What the application shows as text is still in it. For "Save page" in the browser menu, for the
format "HTML only", and for Safari and Firefox this has not been measured.

Way to check: the block `rahmen-schutz` in the head of `vivodepot.html` sets the mark `data-vd-lauf` at start; the
probes `tests/mit-modul/rahmen-schutz-ohne-header.test.js` and `tests/e2e/gesicherte-kopie.spec.js` hold the behaviour; for the
input fields the cases `[Gesicherte Kopie·Datei]`, `[Gesicherte Kopie·Klasse]` with a proof of failure, `[Gesicherte Kopie·Dokument]`
and `[Gesicherte Kopie·Chromium]` in the same file.

## 7 · Scope and binding effect

*Summary; the German [section 7](SECURITY.md#7--geltungs--und-verbindlichkeits-hinweis) is authoritative.* `SECURITY.md` is binding
for the applications delivered in Vivodepot v1.0 and is updated through the repository and the homepage. Section 7.1 sets out
why the public source code, under EUPL-1.2 and “in the public domain” within the meaning of the General Software Note to
Annex I of the EU dual-use regulation (Regulation (EU) 2021/821, as amended by Delegated Regulation (EU) 2026/2288), is not
covered by Annex I.

---

## 8 · Fingerprint per release

*Summary; the table is in the German [section 8](SECURITY.md#8--fingerabdruck-je-fassung) and is not copied here.* Every delivered
release of a product has exactly one SHA-256. The table there is generated from the internal release register and lists, per
release, the products and the service worker, and from v937 on (added retroactively for v933) the core file („kern“). Check a downloaded file with `shasum -a 256 <file>`
(macOS/Linux) or `certutil -hashfile <file> SHA256` (Windows) and compare it with its line.

---

## 9 · Crypto parameters

The table is generated from the code and checked against it at every commit. It describes the state of the repository.

<!-- krypto-parameter:anfang — erzeugt von tools/krypto-parameter-tabelle.js --build, nicht von Hand ändern -->

The numbers, lengths, names and info prefixes in the column “Value” are read from `vivodepot.html` and `vivodepot-lesen.html`; the remaining description and the column “Decision” are written and kept by the same check (every ADR named must exist as a file). The ADRs are written in German. “Condition: external review” means the decision requires an external cryptographic review of this path before production use; “external review recommended” means it recommends one.

| Item | Value | Code location | Decision |
|---|---|---|---|
| Password derivation | PBKDF2-HMAC-SHA-256, 600,000 iterations, output 256 bits; the output is only the input key for HKDF | `PBKDF2_ITERATIONS`, `deriveMasterBits` | U2-ADR-213 |
| PBKDF2 salt | 16 bytes, random, new on creation and on every password change | `depotAnlegen`, `_passwortWechselKern` | U2-ADR-002 |
| Depot key | HKDF-SHA-256, salt 32 bytes per depot, info `vivodepot/v3/depot/` + depot UUID, AES-GCM 256 bits, not extractable | `deriveDepotKeyV2`, `SUBDEPOT_CRYPTO_SALT_LENGTH_BYTES` | U2-ADR-002, U2-ADR-016 · external review recommended |
| Encryption | AES-256-GCM, IV 12 bytes, new for every encryption via `crypto.getRandomValues`, tag 128 bits (WebCrypto default) | `encryptData` | — |
| Crypto versions | [3, 4], checked in the core and the reader app before any derivation from a depot envelope | `KRYPTO_VERSION_ALLOWLIST` | U2-ADR-149 |
| AAD (version 3) | `kryptoVersion`, `iterationen`, `kdfTyp` | `_AAD_DEPOT_V2` | B16-ADR-085-Nachtrag |
| AAD per field unit (version 4) | `kryptoVersion`, `iterationen`, `kdfTyp`, `depotUUID`, `adresse` | `_aadEinheitV4` | U2-ADR-149 |
| Field units | each unit has its own content key of 32 random bytes, wrapped under the depot key | `_einheitSchluesselNeu` | U2-ADR-149 |
| Field addresses | HMAC-SHA-256 over the field name, truncated to 16 bytes; key via HKDF, info `vivodepot/v4/adressen/` + depot UUID | `deriveAdressKeyV4`, `ZERFALL_ADRESSE_BYTES` | U2-ADR-149 |
| Signing key per SD-JWT VC output | Ed25519 seed of 32 random bytes per file output, stored nowhere, overwritten after the import | `sdjwtSchluesselJeAusgabe`, `_ed25519SchluesselAusSeed` | U2-ADR-457 (Nachtrag 02.11.2026) · condition: external review |
| Holder signing key (old) | Ed25519 seed via HKDF, info `vivodepot/v4/halter-signatur/` + depot UUID; without an output path since the supplement of 2026-11-02, to be removed with the next freeze of the crypto envelope | `deriveHalterSignaturV4` | U2-ADR-457 |
| Signing key per recipient (response) | Ed25519 seed via HKDF-SHA-256 from the depot's response seed (32 bytes, content of the depot, not from the password), empty salt, info `vivodepot/antwort-schluessel/v1` ‖ 0x00 ‖ domain ‖ 0x00 ‖ length (2 bytes) ‖ identifier of the recipient, for an unverified identifier (`unsigniert:`) additionally ‖ SHA-256 of the request; signs every response while `ANTWORT_SIGNIEREN` is on and the browser supports Ed25519 (otherwise `unsigniert: 'browser'`) | `antwortSchluesselJeStelle`, `antwortSchluesselInfo` | U2-ADR-501 · condition: external review |
| Compartment door (recipient circles) | PBKDF2 over the recipient's password with its own salt, then HKDF with the same info string as the depot key (`vivodepot/v3/depot/`) | `_fachTuerSchluessel` | U2-ADR-156 |
| Compartment access | the compartment key wraps only the released units; the others carry decoys of equal length | `_zerfallAttrappe` | U2-ADR-156 |
| Recovery envelope | code of 27 Crockford Base32 characters; PBKDF2 (600,000) with its own 32-byte salt, the output serves directly as the AES-GCM key (IV 12 bytes) and wraps the output of the password derivation | `WHC_STELLEN`, `_whcFrisch`, `_whcEinwickeln` | U2-ADR-430 |
| QR handover | PBKDF2 (600,000) directly to AES-GCM 256 bits, without HKDF | `_empfaengerQrSchluesselVerschluesseln` | U2-ADR-156 (Nachtrag QR-Übergabe, 04.10.2026) |
| One-time password (reader app) | PBKDF2 directly to an AES key, without HKDF | `_angDeriveKey` | U2-ADR-062, U2-ADR-153 · condition: external review |
| Response as JWE, one-time password | PBES2-HS512+A256KW, PBKDF2-SHA-512 with 600,000 iterations | `_jwePbes2Schluessel` | U2-ADR-449 · condition: external review |
| SMART Health Link | JWE `alg: dir`, A256GCM, random key of 32 bytes | `_jweCompactDir` | U2-ADR-047 · external review recommended (adopted as a condition by U2-ADR-449 and U2-ADR-457) |
| Directory of external stores | JWE `alg: dir`, A256GCM, `typ` in the protected header; key via HKDF-SHA-256 from the depot's response seed, empty salt, info `vivodepot/aussenablage-verzeichnis/v1`; only the core holds it, never the pod bridge | `_verzeichnisSchluessel`, `podVerzeichnisVerschluesseln` | U2-ADR-520 |
| Minimum password length | 12 characters for the depot password, checked only when it is set or changed; opening checks no length, so a depot with a shorter password from an earlier version still opens | `PW_MIN_EIGEN`, `pwGrundFehler` | — |
| Not extractable | secret keys are derived or imported with `extractable: false`; named exception: the content key of the response as JWE (`antwortJwePasswort`), which the one-time password wraps. A check in the suite sees every further exception | — | U2-ADR-026 |

<!-- krypto-parameter:ende -->

---

*Vivodepot GmbH · Berlin · security@vivodepot.de*
