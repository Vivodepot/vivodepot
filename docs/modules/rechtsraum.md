# Legal system module (`rechtsraum`)

**What it carries:** the legal substance of the documents a person can create (power of attorney,
living will, will and others) for one legal system: wording, form requirements, deadline and
precedence rules, and a purpose tag that matches instruments across legal systems.

**Schema:** [`docs/rechtsraum-modul/rechtsraum-modul-schema.json`](../rechtsraum-modul/rechtsraum-modul-schema.json)
· **Example:** [`examples/rechtsraum.example.json`](examples/rechtsraum.example.json) (an
invented legal system `XA`, no real law).

## Required fields

| Field | Meaning |
|---|---|
| `rechtsraum` | Your legal system code, for example `FR` or `EC`. Upper and lower case are treated as the same. |
| `moduleVersion` | Integer from 1. A higher version replaces the stored one; an equal or lower one changes nothing. |
| `typen` | One entry per instrument, each with at least `katalogVersion`. |
| `sprache` | Language of the wording (BCP 47, for example `fr`, `de-AT`). Required as soon as any entry carries a non-empty `wortlaut`. |

Per instrument you can give `wortlaut` (wording, or `null`), `formvorschriften`, `fristenVorrang`
and `zweck` (for example `gesundheitssorge`, `vermoegenssorge`, `nachlass`). The schema also
describes `bauplan`; the app does not use it yet.

Optional at module level: `regeln.datumsformat` (a CLDR date pattern, for example `dd.MM.yyyy`; see
[textsatz](textsatz.md)): the date format for the wording of this legal system's documents, independent of the
interface language. Without it, such dates are shown in ISO 8601.

`regeln.anschrift.plzOrt` is a regular expression that splits a line into postcode and town. Name its two groups `postcode` and
`town`, in the order in which your country writes them: the app then also writes both in that order. With unnamed groups the
first is the postcode, the second the town.

`regeln.volljaehrigAb` is the age of majority in years. `regeln.arbeitsfreieWochentage` lists the
weekdays (ISO 8601, 1 Monday to 7 Sunday) that do not count in a period of working days. `regeln.kindAblage` (`fristJahre`,
`quelle`) says how many years after that age a child's copy in a pod is kept, with the legal
basis. Both are read only from the module built into the app. If either is missing, no expiry is
derived: the app sets up no new copy and leaves an existing one as it is.

## Rules the app enforces

- **Known instruments** use the keys the app knows: `enduring-power-of-attorney`,
  `custodianship-declaration`, `living-will`, `ki-verfuegung`, `will`,
  `spousal-emergency-representation`. Content for a known key is added under *your* code and
  conflicts with no other legal system.
- **New instruments** must start with `tpl_`. Any other unknown key is dropped and named, while
  the rest of the module stays.
- **`DE` is reserved.** No module taken in through the general route may call itself `DE`, in any
  spelling. A foreign module must not be able to pass itself off as the official German legal
  system. Germany's own module ships with the German products. It is a public file you can read as
  a model: [`tools/rechtsraum-de-modul.json`](../../tools/rechtsraum-de-modul.json).

## What a second country has to supply

The mechanism has been proven with test material: rules switch with a loaded module, and taking
it out restores the previous state byte for byte (decision record U2-ADR-309; structural check
with a `GB` test fixture in `tests/a481-rechtsraum-gb-beleg.test.js`). A country module has to
bring the substance itself, researched for that country: which instruments exist, their form
requirements, deadlines and wording. A legal system module does not translate the interface.
Language is a separate axis ([textsatz.md](textsatz.md)).

Besides Germany there is a module for England and Wales with one instrument, the lasting power of
attorney. It names the form and the source and does not carry the wording of the document.

## Check and take in

`node tools/modul-ohne-signatur-erzeugen.js --pruefen <file>`, then see the README,
[“Take in”](README.md#3--take-in).
