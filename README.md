<p align="center">
  <img src="logo.png" alt="Vivodepot logo" width="96">
</p>

<h1 align="center">Vivodepot</h1>

<p align="center">
  <strong>An encrypted document depot for your own life,<br>
  in one place, under your own control.</strong>
</p>

<p align="center">
  <a href="https://privat-en.vivodepot.org/?von=github"><strong>Finished product: open Vivodepot Private →</strong></a>
  &nbsp;·&nbsp; <a href="https://vivodepot.de/demo/?von=github">Demo of the finished product (German)</a>
  &nbsp;·&nbsp; <a href="QUICKSTART.md">Quickstart</a>
  &nbsp;·&nbsp; <a href="README_de.md">Deutsch</a>
</p>

<p align="center">
  <a href="https://github.com/vivodepot/vivodepot/releases/latest"><img alt="Latest version" src="https://img.shields.io/github/v/release/vivodepot/vivodepot?label=version"></a>
  <a href="LICENSE"><img alt="License: EUPL-1.2" src="https://img.shields.io/badge/license-EUPL--1.2-blue"></a>
  <a href="https://github.com/vivodepot/vivodepot/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/vivodepot/vivodepot"></a>
</p>

The application is a single HTML file that runs entirely in your browser. Entries are kept in an encrypted depot file that stays with you.

## Repository contents

| Part | Contents |
|---|---|
| Core | application framework without language or content ([`vivodepot.html`](vivodepot.html)) |
| Other applications | reader app ([`vivodepot-lesen.html`](vivodepot-lesen.html)) and Studio for creating modules ([`vivodepot-studio.html`](vivodepot-studio.html)) |
| Modules | language and jurisdiction, in `tools/`; field catalogue and code lists, in `bereiche/` and `code-listen/` |
| Tools | building and checking, in `tools/` |
| Tests | Node tests and browser tests, in `tests/` |
| Documentation | architecture decisions, module guides and standards, in `docs/` |

The templates are part of the finished products at [vivodepot.de](https://vivodepot.de/?von=github). The build from source uses stand-in templates.

The application files in the root folder, such as `vivodepot.html`, are scaffolds: the modules with their interface texts and
design are not built in yet. To use the application, build it with `node tools/vier-produkte-erzeugen.js`, then open `produkte/privat-en/vivodepot.html`. Details: [`DEVELOPING.md`](DEVELOPING.md).

### Structure

- **Core:** structure
- **Modules:** language, content, jurisdiction, design
- **Recipes:** composition of the products ([`docs/VERIFYING-SIGNATURES.md`, section 4](docs/VERIFYING-SIGNATURES.md#4--a-product-recipe))

Guide to further languages and jurisdictions: [`docs/JURISDICTIONS.md`](docs/JURISDICTIONS.md).

## Build it yourself

| Goal | Command | Result |
|---|---|---|
| Get the source | `git clone https://github.com/vivodepot/vivodepot.git && cd vivodepot` | the repository |
| Build the application | `node tools/vier-produkte-erzeugen.js` | `produkte/privat-en/vivodepot.html` and `produkte/privat-de/vivodepot.html`, with stand-in templates |
| Run the tests | `npm ci && npm test` | the Node tests, offline |

Detailed guide: [`DEVELOPING.md`](DEVELOPING.md).

## Audience

- **Institutions and developers:** own modules, own operation
- **Reviewers:** encryption, build and tests in the source
- **Citizens:** finished product

## Cost

Vivodepot Private is free of charge for citizens.

## Operating principle

- **Encryption.** The entries in the depot file are encrypted with your own password, also when the file is passed on or uploaded.
- **Offline.** The application runs in the browser, also without an internet connection.
- **Passwords.** The depot records where passwords are kept and who has access; the passwords themselves belong in a password manager.
- **License.** [EUPL-1.2](LICENSE).
- **Security updates.** At least five years per version from its release; every update is retrievable for at least ten years after that ([`SECURITY.md`](SECURITY.md)).

## Finished product

- English: [https://privat-en.vivodepot.org/](https://privat-en.vivodepot.org/?von=github)
- German: [https://privat-de.vivodepot.org/](https://privat-de.vivodepot.org/?von=github)
- Guide: [`QUICKSTART.md`](QUICKSTART.md)

## Verification

- Tests: [`tests/`](tests/)
- Test procedure and publication rules: [`docs/pruefebene.md`](docs/pruefebene.md) (German)
- Figures and standards: [`docs/faktenbasis.md`](docs/faktenbasis.md) (German), [`STANDARDS.md`](STANDARDS.md) (German)
- Checksum of `vivodepot.html` in this repository: [`vivodepot.html.sha256`](vivodepot.html.sha256)
- Checksums of the products per version: [`SECURITY.md`, section 8](SECURITY.md#8--fingerabdruck-je-fassung)
- Bill of materials (SBOM): [`vivodepot.sbom.cdx.json`](vivodepot.sbom.cdx.json)
- Architecture decisions: [`docs/adr/`](docs/adr/)

## Contributing

Contributions: [`CONTRIBUTING.md`](CONTRIBUTING.md). Bug reports and suggestions: [forms](../../issues/new/choose). Security vulnerabilities: [`SECURITY.md`](SECURITY.md).

## Developed with AI assistance

Vivodepot's code, tests and documentation are developed with AI assistants. Requirements, architecture and decisions are set by Vivodepot GmbH; the decisions are recorded as ADRs in `docs/adr/`.

Responsibility for, review of and approval of every change lie with Vivodepot GmbH.

## License

Program: [EUPL-1.2](LICENSE). Vivodepot templates and third-party components: separate terms, see [`LICENSING.md`](LICENSING.md).

## LOINC

This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

## SNOMED CT

Contains content from the SNOMED CT Global Patient Set (GPS), © 2026 SNOMED International, licensed under the Creative Commons Attribution-NoDerivatives 4.0 International License (https://creativecommons.org/licenses/by-nd/4.0/), obtained from https://www.snomed.org/gps, International Edition 20260101. SNOMED® and SNOMED CT® are registered trademarks of the International Health Terminology Standards Development Organisation. SNOMED CT® was originally created by the College of American Pathologists.

## Further documentation

- [`PRINCIPLES.md`](PRINCIPLES.md): principles
- [`SECURITY.md`](SECURITY.md): security reports and signature verification (German; English translation of the core sections: [`SECURITY_en.md`](SECURITY_en.md))
- [`CONTRIBUTING.md`](CONTRIBUTING.md): contributions
- [`docs/JURISDICTIONS.md`](docs/JURISDICTIONS.md): adaptation to jurisdictions and languages

---
*This is a translation. The German original ([`README_de.md`](README_de.md)) governs in case of doubt.*

## Version

Version v1117.
