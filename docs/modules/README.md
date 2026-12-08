# Building a module for Vivodepot

**Audience:** anyone who wants to adapt Vivodepot without changing its code: a country, a language,
a sector, an institution's look, a template for relatives. You need a text editor and Node.js 22 or newer.
You do not need to read the core.

Vivodepot is a **framework without content**. Language, legal system, sectors, appearance and
templates arrive as **modules**: JSON files that the app checks against fixed rules and then uses.
A module contains no code. It is data, so it cannot run anything in the person's browser.

---

## The six axes

| Axis | Module type (`modulTyp`) | Page | Taken in unsigned? |
|---|---|---|---|
| Legal system | `rechtsraum` | [rechtsraum.md](rechtsraum.md) | **no**, signed only |
| Sector / area of life | `bereich` | [bereich.md](bereich.md) | **no**, signed only |
| Language | `textsatz` | [textsatz.md](textsatz.md) | **no**, signed only |
| Branding (name, colours, logo) | `branding` | [branding.md](branding.md) | **no**, signed only |
| Appearance | `erscheinung` (font sizes) · `erscheinungsbild` (full design, built into a product) | [erscheinungsbild.md](erscheinungsbild.md) | `erscheinung`: **no**, signed only · `erscheinungsbild`: not taken in by the app, only built into a product |
| Templates | `angehoerigenVorlage` (sheets for relatives) · provider template (form with fields) | [vorlage.md](vorlage.md) | **no**, signed only (both kinds) |

More module types exist, each with a JSON schema next to it. They use the same mechanism:

| Type | Schema | What it does |
|---|---|---|
| `stellensatz` | [`docs/stellensatz-modul/`](../stellensatz-modul/stellensatz-modul-schema.json) | names the responsible office per field for a legal system |
| `institutionsArt` | [`docs/institutions-art-modul/`](../institutions-art-modul/institutions-art-modul-schema.json) | adds kinds of institutions to choose from |
| `blattformat` | [`docs/blattformat-modul/`](../blattformat-modul/blattformat-modul-schema.json) | sets the paper size of printed sheets |
| `bedingungskatalog` | [`docs/bedingungskatalog-modul/`](../bedingungskatalog-modul/bedingungskatalog-modul-schema.json) | the vocabulary of conditions for sharing |
| `format` | [`docs/format-modul/`](../format-modul/format-modul-schema.json) | an import or export channel to another file format |
| `situation` | [`docs/situation-modul/`](../situation-modul/situation-modul-schema.json) | occasions (situations) with pointers to existing fields |
| `wizard` | [`docs/wizard-modul/`](../wizard-modul/wizard-modul-schema.json) | step-by-step assistants |
| `ereignisAchse` | [`docs/ereignis-achse-modul/`](../ereignis-achse-modul/ereignis-achse-modul-schema.json) | which life events affect which fields |
| `logikModul` | [`docs/logik-modul/`](../logik-modul/logik-modul-schema.json) | a document extract described as data |

`docs/design-modul/design-modul-schema.json` describes design tokens. No admission path uses it
at the moment, so do not build against it.

## The way of a module: build, check, take in

### 1 · Build

Write the JSON by hand against the schema, start from an example in
[`examples/`](examples/), or use one of the builders:

- `node tools/modul-ohne-signatur-erzeugen.js --typ <type> --angaben <your-input.json> --ausgabedatei <module.json>`
  builds an unsigned module from the same input as the Studio's form for that type. Input examples
  for `bereich`, `rechtsraum`, `institutions-art`, `branding` and `angehoerigen-vorlage` are in
  [`angaben/`](angaben/); run the tool without arguments to build all of them as a self-test (nothing is written).
  Types: `bereich`, `rechtsraum`, `institutions-art`, `wizard`, `logikmodul`, `format`, `branding`,
  `angehoerigen-vorlage`. It never signs.
- The Studio (`vivodepot-studio.html`) builds modules of several types in the browser, with
  forms.
- Vivodepot's own modules are built by tools in this repository that you can read as working examples, such as
  `tools/textsatz-en-modul-erzeugen.js` (the English language module) and
  `tools/erscheinungsbild-modul.js` (appearance from a CSS file).

**Leave out the fields the app sets itself:** `ungeprueft`, `eingelassenAm`, `anbieterIdGeprueft`,
`pruefstufe`, `beleg`, `abWerk`. The schemas list some of them because a stored module carries
them. The app sets or ignores these fields itself. You may give `anbieterId` (who you are). It stays as your statement and is marked as
not verified unless a certificate confirms it.

### 2 · Check

```bash
node tools/modul-ohne-signatur-erzeugen.js --pruefen <module.json> [--produkt privat-de|privat-en|pro-de|pro-en]
```

It runs the app's own admission check on your file, as if the module were signed, in an empty depot of the
named product (default `privat-de`), and says whether the product would accept the content once the module is signed, or why not, and
which parts would be dropped. That includes the rules that depend on the product: reserved codes such
as `DE`, area identifiers the product already uses, and identifiers its language module does not
know. It only checks and never signs. The JSON schemas next to each type describe the same form and
are kept in step with the app's check by tests (`tests/mit-modul/modul-schema-*.test.js`).

### 3 · Take in

There are two ways into the app; an unsigned module is not one of them.

- **Signed.** A module signed under a certificate chain that ends at the Vivodepot trust anchor
  and that carries the signature of Vivodepot's signing body (a language module may instead carry
  an auditor's signature, see [textsatz.md](textsatz.md)) is taken in and listed as checked by
  Vivodepot, with the publisher's name. Vivodepot issues the certificates; that is the commercial
  service. How to verify such a signature yourself: [`../VERIFYING-SIGNATURES.md`](../VERIFYING-SIGNATURES.md).
- **Built into a product.** Whoever builds a product of their own includes modules when the
  product is built; see [`../../DEVELOPING.md`](../../DEVELOPING.md).

An unsigned module is refused with `nur-signiert-erlaubt` (decision of 28 and 29 November 2026). Only a module identical to one that came with the product or with the institution's own
delivery is let in without a signature. You can build and check your own module unsigned (steps 1
and 2); to reach someone's app it needs the signature.

## What a module cannot do

- run code or load anything from the network;
- use a reserved code or identifier: the legal system `DE`, the language `de`, or an area
  identifier the product already uses. This holds for signed modules too;
- replace what the product brought with it, unless it is signed;
- change texts that carry a legal assurance, unless an auditor whose certificate covers this
  language has signed it. Protected statements (liability, official wording) only ever come
  from the product;
- appear as verified when it is not.

## Licence

The schemas, examples and builders in this repository are under the EUPL-1.2
([`../../LICENSING.md`](../../LICENSING.md)). A module written from scratch is yours. A module derived
from a file in this repository (for example a translation of the English language module) is a
derivative work under the EUPL-1.2.
