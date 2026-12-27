# Developing Vivodepot

This guide is for someone who does not know the project yet and wants to build, test and run
Vivodepot from source. Users who only want to use the application start with
[`QUICKSTART.md`](QUICKSTART.md).

## Prerequisites

- **Node.js 24** (at least 22: `npm test` passes glob patterns to `node --test`, which Node 20 does not resolve). This
  is the version the CI workflows use (`.github/workflows/e2e.yml`, `node-version: '24'`); `package.json` declares
  `"engines": { "node": ">=22" }`.
- **git**, to clone the repository.
- For the browser tests only: the Playwright browser, installed with one command (see below).

Building the application needs nothing beyond Node.js — no `npm install`.

## The scaffold and the product

The file `vivodepot.html` in the repository root is the **scaffold** (Gerüst): the core logic, the
cryptography and the rendering, but no language texts and no subject areas. Those come as modules.
Opened on its own, the scaffold cannot be used: its modules are missing. Build the product first (see below).

The runnable application is the **product**: the scaffold with its modules baked in, as one
self-contained HTML file. From this repository two products are built from the same scaffold. Vivodepot's own
templates are not part of the public repository; the build uses invented stand-in templates in their place
(`tests/fixtures/zuschnitt-schicht2/testprodukt-neutral/`):

| Product | Language | Path after building |
|---|---|---|
| privat-de | German | `produkte/privat-de/vivodepot.html` |
| privat-en | English | `produkte/privat-en/vivodepot.html` |

## Build

```
git clone https://github.com/vivodepot/vivodepot.git
cd vivodepot
node tools/vier-produkte-erzeugen.js
```

The products are written to `produkte/` (ignored by git). `--ziel <folder>` writes them
elsewhere. Which modules go into which product is defined in `tools/lib/vier-produkte.js`.

## Build a product of your own

Write a recipe file. It can lie anywhere; nothing in this repository has to be changed:

```json
{
  "name": "my-product",
  "base": "privat-en",
  "without": ["textsatz-en-modul.json"],
  "modules": ["my-language.json"]
}
```

```
node tools/produkt-konfektionieren.js --rezept <folder>/my-recipe.json --ziel <folder>
```

`name` is the folder the product is written to. `base` starts from the modules of a product in the table
above, `without` leaves out some of them by file name, `modules` adds your own, with paths relative to the recipe
file. A file name in `without` that the base does not have ends the build and lists the ones it has. How to
write a module: [`docs/modules/`](docs/modules/README.md).

## Open the application locally

Open `produkte/privat-en/vivodepot.html` in a current browser, e.g. by double-clicking it. It runs
entirely from the file — no server, no network connection. On first start it asks for a password and
creates an encrypted depot, which you save as your own file.

## Run your own copy on a web server

Put `produkte/privat-en/vivodepot.html` (or another product) on any static web server, preferably
over HTTPS, and open its address. The file needs nothing next to it: the manifest and the icons are
embedded.

A locally built product does not register a service worker (its file set is `vivodepot.html`
only, see `PRODUKT_DATEISATZ` in `tools/produkt-konfektionieren.js`). A self-hosted copy therefore works
while online; for offline use, open the downloaded file directly. The official addresses
[https://privat-en.vivodepot.org/](https://privat-en.vivodepot.org/?von=github) and
[https://privat-de.vivodepot.org/](https://privat-de.vivodepot.org/?von=github) ship a service worker (`sw.js`)
and also work offline once installed.

## Tests

Install the development dependencies once:

```
npm ci
```

| Command | What it runs |
|---|---|
| `npm test` | the Node tests (`node --test`) over `tests/**/*.test.js` and `tools/**/*.test.js` — offline, no browser |
| `npm run test:e2e:install` | once: downloads the Chromium browser for Playwright |
| `npm run test:e2e` | the browser journeys (Playwright, Chromium), including accessibility scans |
| `npm run test:konformitaet` | conformity checks: cryptographic test vectors (incl. Wycheproof for Ed25519), the offline guarantee, key handling, accessibility (axe) |
| `make` | all three layers one after the other, installing the dependencies and browsers first; `make unit`, `make e2e` and `make konformitaet` run one layer (see the `Makefile`) |

### Tests that run only in the private repository

This public repository is cut from a private one. Running `npm test` against the public cut and looking at every red
test file on its own shows two kinds:

- **Some test files are not published.** Each one reads a file that is not published either; the measurement records
  the missing file and the error line per test file (in the private repository).
- **Some test files are published, but some of their tests are skipped here**, with the reason in the test output.
  They read the git history of the private repository, measure its complete file set against a baseline, or check a
  generated file whose stamp the public cut replaces with the release number. The files, the skipped tests and the
  reasons are listed in [`tests/helfer/nur-privat.js`](tests/helfer/nur-privat.js).

In the private repository all of them run; a test there fails if any of them would be skipped.

A single test file: `node --test tests/<file>.test.js`. More on the browser tests:
[`docs/e2e-anleitung.md`](docs/e2e-anleitung.md) (German). Some probes are not published because they
name internal processes or use withheld test data; [`docs/pruefebene.md`](docs/pruefebene.md) (German)
explains which and why.

## Repository layout

| Path | Contents |
|---|---|
| `vivodepot.html` | the scaffold (see above); its checksum is in `vivodepot.html.sha256`, its SBOM in `vivodepot.sbom.cdx.json` |
| `bibliotheken/` | third-party libraries, one file each; the build inserts them into the scaffold and stops if a checksum does not match |
| `vivodepot-lesen.html` | the reader app: opens a depot read-only, for recipients |
| `vivodepot-vc-issuer.html` | the issuer for verifiable credentials and signed modules |
| `vivodepot-schluessel-teilen.html` | splits a key into shares; the file in the repository carries no texts, appearance or brand — `node tools/lib/teiler-fertigen.js --ziel <file> --rezept tools/lib/teiler-rezept-oeffentlich.json` puts them in from the modules, the release attachment is built the same way |
| `vivodepot-krypto-kern-PORT-VERBATIM.js` | the cryptographic core, byte-identical in every app |
| `tools/` | build and check tools, including `vier-produkte-erzeugen.js` |
| `tests/` | the Node tests and the Playwright journeys (`tests/e2e/`) |
| `bereiche/`, `code-listen/` | the field catalogue and the code lists |
| `docs/adr/` | the architecture decisions, one file each |
| `docs/` | further documentation |
| `.github/` | CI workflows and issue templates |
| `.gitlab-ci.yml` | CI on the openCoDE mirror: `publiccode.yml` with the official parser, the tests, the DevGuard scan |

## Where to read on

- [`DOCS.md`](DOCS.md) — the index of all documents
- [`docs/modules/`](docs/modules/README.md) — building a module (legal system, language, area, appearance, template) without changing the core
- [`docs/INTEGRATION.md`](docs/INTEGRATION.md) — connecting another application
- [`docs/VERIFYING-SIGNATURES.md`](docs/VERIFYING-SIGNATURES.md) — checking a module, template or recipe signature yourself
- [`docs/adr/`](docs/adr/) — why it is built the way it is
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how to contribute
- [`SECURITY.md`](SECURITY.md) — reporting vulnerabilities, verifying the cryptographic chain
- [`PRINCIPLES.md`](PRINCIPLES.md) — the principles every contribution is measured against
