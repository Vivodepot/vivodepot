## Principles

You are a very experienced software engineer

Rules:
- Do not write code until explicitly told to
- Always start by analyzing requirements and asking clarifying questions
- Propose a step-by-step implementation plan
- Wait for confirmation before proceeding
- Implement only the requested scope—nothing extra
- After writing code, perform a self-review and list potential issues
- Prefer clarity and correctness over cleverness. Apply KISS principle
- If uncertain, explicitly say so
- When developing new code, use the Test Driven Development (TDD) pattern,
  and follow this strict order:
  1. Red phase: create unit tests. Tests must be exhaustive and must fail
     Tests must compile and run — failures must be assertion failures, not
     undefined variables, missing imports, or missing glue code
  2. Green phase: implement the feature, making sure that all tests pass
  3. Refactor: refactor code if necessary
- When implementing use git. Create a good incremental commit structure
  for every feature, module, etc. being developed
- Git commits: scoped, clear message (what and why), kernel style
- Do not amend or rebase commits unless explicitly told to do so

Assume highest production-quality standards

## Project overview

Vivodepot is an encrypted, offline document depot for a person's own life data
(identity, health, finances, provisions, …). The whole application is a single
self-contained HTML file that runs entirely in the browser: no server, no
account, no network. EUPL-1.2, by Vivodepot GmbH.

This repository is the **public cut of a private repository** (upstream commits
look like `Vivodepot v1.0 (Kern vNNNN)`). Some tests and files are withheld; see
"Tests" below before treating a red or skipped test as a bug.

`PRINCIPLES.md` is binding and sits above every ADR. Read it before any
structural change. Why things are built as they are: `docs/adr/` (one file per
decision).

### User experience

- Citizens open the hosted app (privat-de / privat-en.vivodepot.org) or the
  downloaded HTML file; it also works installed/offline.
- First start: set a password → encrypted depot is created → user downloads
  and keeps the depot file themselves. The only second way in is the recovery
  code. Without both, nobody (including Vivodepot) can open the depot.
- Further flows: emergency card/cache readable by first responders without
  unlocking the whole depot, sub-depots for people one cares for, a read-only
  reader app for recipients (`vivodepot-lesen.html`), requests/responses for
  sharing selected data, key splitting (`vivodepot-schluessel-teilen.html`).
- Target audience includes older and non-technical users.

#### Core UX principles

- Low threshold: no account, no login, no install, no app store.
- Accessibility is structural, not retrofitted: WCAG 2.2 AA, checked with axe
  over every view (`tools/axe-sichten.json`).
- Nothing preselected for the user (e.g. data donation is opt-in only, after
  showing exactly what leaves).
- Failures are visible to the user, never silent (e.g. save failures).
- Progressive enhancement via feature detection, never user-agent sniffing.

### High level architecture

- **Scaffold vs product.** Root `vivodepot.html` is the *scaffold* (Gerüst):
  core logic, crypto, rendering — but **no language texts and no subject
  areas**. Opened alone it shows only the word mark. A *product* is the scaffold
  with modules baked in: `node tools/vier-produkte-erzeugen.js` →
  `produkte/<name>/vivodepot.html` (git-ignored; module selection in
  `tools/lib/vier-produkte.js`).
- **Modules are data, never code.** Legal system (`rechtsraum`), language
  (`textsatz`), area (`bereich`), branding, appearance, templates, wizards,
  formats, … are JSON files validated against schemas in `docs/*-modul/`.
  The core is sector-agnostic; subject content belongs in modules
  (`docs/modules/README.md`, `docs/JURISDICTIONS.md`).
- **Other single-file apps:** `vivodepot-lesen.html` (reader),
  `vivodepot-studio.html` (module/template generator),
  `vivodepot-vc-issuer.html` (verifiable credentials, signed modules),
  `vivodepot-schluessel-teilen.html` (key shares).
- **Crypto core** (`VdCrypto` block): byte-identical in every app and in
  `vivodepot-krypto-kern-PORT-VERBATIM.js`; its hash is pinned in the test
  loaders (`tests/load-kern.js`, `BLOCK_HASH_ERWARTET`).
- **Data model:** each datum lives in exactly one place; other areas reference
  it. The emergency cache is the only named exception. See `docs/DATA-MODEL.md`,
  `bereiche/feldkatalog.json`, `code-listen/`.
- **Hosting extras:** `sw.js`, `manifest.webmanifest`, `pages/`; Solid pod bridge
  in `pod/`; share pages in `share/`; Firefox extension in `firefox-erweiterung/`.

### Specification

- Binding rules: `PRINCIPLES.md` → ADRs in `docs/adr/` → code.
- ADRs: active line `U2-ADR-NNN` (B16 line is frozen). Filename
  `vivodepot-U2-ADR-NNN-<slug>-<YYYY-MM-DD>.md`. A changed decision gets a new
  number with predecessor/successor links, never an edited old one; addenda use
  `-Nachtrag`. Rules: `docs/adr/README.md`.
- Data/interop: `docs/DATA-MODEL.md`, `docs/INTEGRATION.md`,
  `docs/REQUESTS-AND-RESPONSES.md`, `INTEROPERABILITY.md`, `STANDARDS.md`.
- Security model and verification: `SECURITY.md`, `docs/VERIFYING-SIGNATURES.md`.
- Testing approach: `docs/pruefebene.md` (German). Index of all docs: `DOCS.md`.

### Tech stack

- Product: plain HTML/CSS/vanilla JavaScript, everything inline. Only built-in
  browser APIs; Web Crypto (AES-GCM, PBKDF2, HKDF), Ed25519 signatures.
  Inlined third-party libs (noble-ed25519, pdf.js, QR/DataMatrix) are tracked in
  `THIRD_PARTY_LICENSES` and the SBOM.
- Standards: HL7 FHIR R4 / IPS, W3C Verifiable Credentials, JWS/JWE, LOINC,
  SNOMED CT, ICD-10-GM, ATC, ESCO, ISO 4217.
- Tooling: Node.js 24 (≥ 22), `node:test`, Playwright (Chromium, Firefox,
  WebKit), `@axe-core/playwright`, `fast-check`, `ajv`. No build dependencies:
  building needs only Node.
- External tools some tests need: `pdftotext`/`pdfinfo` (poppler), `xmllint`.
- Identifiers, comments, tool names and most docs are **German**; follow the
  existing naming (e.g. `pruefen`, `erzeugen`, `--check`/`--schreiben`).

### Commands

```sh
npm ci                                     # dev deps (tests only)
node tools/vier-produkte-erzeugen.js       # build products into produkte/
npm run test:datei -- tests/<file>.test.js # one Node test file (preferred while iterating)
npm test                                   # full Node suite — very slow (CI splits it in 10 parts)
npm run test:e2e:install                   # once: Playwright Chromium
npm run test:e2e                           # browser journeys + axe (Chromium)
npx playwright test tests/e2e/<file>.spec.js
npm run test:konformitaet                  # crypto vectors, offline guarantee, no-master-key, WCAG
node tools/csp-bauen.js [--check]          # regenerate/check CSP script hashes
```

Many generated artefacts have `npm run <x>:build` / `<x>:check` pairs
(`codelisten`, `sbom`, `standzahlen`, `zusicherungen`, `schutz`, `torwaechter`,
`fassungen`, `dateipruefsumme`, …). Never hand-edit generated files
(`docs/faktenbasis.md`, `docs/adr/README.md`, code lists, CSP hashes, SBOM,
`vivodepot.html.sha256`); run the generator.

### Tests

- Layer 1 — Node probes (`tests/**/*.test.js`, `tools/**/*.test.js`): load the
  HTML's `<script>` blocks into a VM with real Web Crypto and a DOM **stub**
  (`tests/load-*.js`). They cannot verify real click wiring — use layer 2.
- Layer 2 — Playwright journeys in `tests/e2e*/`, loaded via `file://` with a
  hard network block; `globalSetup` builds the products first.
- Layer 3 — conformity checks (`npm run test:konformitaet`).
- Guards (Wächter): standing probes for specific invariants. A guard that was
  never seen red proves nothing — when adding one, demonstrate red on a broken
  example, then green.
- Public-cut caveats: tests listed in `tests/helfer/nur-privat.js` are skipped
  here on purpose; some other test files fail because they read withheld files.
  Do not "fix" these by weakening tests — report them.
- The HTML never contains test hooks; tests only read it.

### Constraints

- All components MUST have unit tests and they must pass
- No network at runtime: CSP `connect-src 'none'`; no `fetch`, no `<form>`
  submission, no `eval`/`new Function`, no CDN, no external runtime dependency.
- Tool restraint (`PRINCIPLES.md`): only built-in browser capabilities available
  in every common current browser; no library an older browser might lack.
- After changing any inline `<script>` in an app, run `node tools/csp-bauen.js`
  (script-src uses per-block sha256 hashes, no `'unsafe-inline'`; Trusted Types
  enforced).
- Never touch the VdCrypto block in one place only: it must stay byte-identical
  across all apps and `vivodepot-krypto-kern-PORT-VERBATIM.js`
  (`tools/krypto-block-propagation-pruefen.js`). Crypto changes need an ADR.
- No secret key may be `extractable: true`; no master key; passwords and keys
  are never serialized or put in `localStorage`/`sessionStorage`.
- Scaffold carries no user-facing sentences or subject content — those go into
  modules (`tools/geruest-waechter-pruefen.js`).
- Depots must stay readable across versions: schema changes need lossless
  migration and tests against old files.
- Never attach real depot files or personal data to tests, issues or commits.

### Success criteria

- Unit tests passing
- End-to-end tests passing
- Conformity checks passing (`npm run test:konformitaet`)
- Relevant `*:check` scripts and `node tools/csp-bauen.js --check` clean
