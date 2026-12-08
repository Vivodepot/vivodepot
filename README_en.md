# Vivodepot

Vivodepot is an encrypted document depot for one's own life — identity, health, finances,
provisions and more, in one place, under one's own control. The application is a single HTML
file that runs entirely in the browser.

## Audience

For citizens who want to keep their own documents and declarations in one place — without a
provider reading along. For institutions and developers who want to dock their own subject
areas: the core knows no single subject, modules carry the content.

## Cost

For citizens, Vivodepot Private is free of charge.

## Operating principle

- **Offline.** The depot file stays with the user, encrypted. No Vivodepot server holds it, no cloud
  backs it up in the background. When she hands the file over, sends it or uploads it, for example to
  her own Solid pod, it stays encrypted. So do the depot files she creates from it for a child or for
  people she chooses.
- **No account, no app store, no login.** Nothing stands between the user and her file.
- **Passwords belong in a password manager.** Vivodepot records where they are kept and who has access.
- **EUPL-1.2.** Open source, under the European Union Public Licence, published by the European Commission.
- **Five years of security updates per version**, from the day it is released; every update stays
  retrievable for at least ten years after that (see [`SECURITY.md`](SECURITY.md)).

## Getting started

Open [https://privat-en.vivodepot.org/](https://privat-en.vivodepot.org/?von=github) (German:
[https://privat-de.vivodepot.org/](https://privat-de.vivodepot.org/?von=github)) in any current browser — no
installation, no registration. Optionally add it to your home screen or install it; then it also works
offline. On first start the application creates a new, password-protected depot and stores it as its
own file. Step by step: [`QUICKSTART_en.md`](QUICKSTART_en.md).

Most of the test layer is included: probes in `tests/`, tooling in `tools/`, workflows in
`.github/`. Probes that name internal processes or withheld test data stay out;
[`docs/pruefebene.md`](docs/pruefebene.md) (German) describes how testing works and by which rule
a file is published.

## Verification

Every figure in [`STANDARDS.md`](STANDARDS.md) comes from
[`docs/faktenbasis.md`](docs/faktenbasis.md) — a file that `tools/faktenbasis-erzeugen.js`
generates mechanically from the loaded core and the ADR record, not maintained by hand. The test
layer itself — how testing works, how many Node probes and browser journeys, which guards and
which limits — is described openly in [`docs/pruefebene.md`](docs/pruefebene.md). `vivodepot.html` is a single file and can be read directly; the
checksum ([`vivodepot.html.sha256`](vivodepot.html.sha256)) and the
[SBOM](vivodepot.sbom.cdx.json) are included. Architecture decisions are individually traceable
under [`docs/adr/`](docs/adr/).

## Developed with AI assistance

Vivodepot's code, tests and documentation are developed with AI assistants. Requirements, architecture and decisions are set by Vivodepot GmbH; the decisions are recorded as ADRs in `docs/adr/`.

Responsibility for, review of and approval of every change lie with Vivodepot GmbH.

## License

[EUPL-1.2](LICENSE). What that means, what is excluded and what is in the public repository today:
[`LICENSING.md`](LICENSING.md).

## LOINC

This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

## SNOMED CT

Contains content from the SNOMED CT Global Patient Set (GPS), © 2026 SNOMED International, licensed under the Creative Commons Attribution-NoDerivatives 4.0 International License (https://creativecommons.org/licenses/by-nd/4.0/), obtained from https://www.snomed.org/gps, International Edition 20260101. SNOMED® and SNOMED CT® are registered trademarks of the International Health Terminology Standards Development Organisation. SNOMED CT® was originally created by the College of American Pathologists.

## Further documentation

- [`PRINCIPLES.md`](PRINCIPLES.md) — the principles every contribution is measured against
- [`SECURITY.md`](SECURITY.md) — security reports, verification of the cryptographic chain
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how to contribute
- [`docs/adr/`](docs/adr/) — the individual architecture decisions
- [`docs/pruefebene.md`](docs/pruefebene.md) — how testing works, and what isn't shipped publicly (German)
- [`docs/JURISDICTIONS.md`](docs/JURISDICTIONS.md) — localizing Vivodepot for a jurisdiction or
  language other than Germany/German: a map of what exists, what doesn't, and where the
  boundaries are

---
*This is a translation. The German original ([`README.md`](README.md)) governs in case of doubt.*

## Version

Version v1079.
