# Question list module (`fragenliste`)

**What it carries:** suggested questions for one occasion or area of life (illness, medication, hospital,
care, provision, law, money). They feed "My questions" (decision record U2-ADR-523). The person picks,
changes or drops each one. Every question names its source.

**Schema:** [`fragenliste-modul-schema.json`](fragenliste-modul-schema.json)

## Required fields

| Field | Meaning |
|---|---|
| `modulTyp` | always `fragenliste` |
| `moduleVersion` | integer from 1; a higher version of the same `herkunft` replaces the lower one |
| `herkunft` | identifier of the module |
| `bereich` | the occasion or area, for example `krebs`, `medikamente` |
| `sprache` | language of the question texts (BCP 47) |
| `quellen` | the sources: title, identifier (DOI or URL), licence, and `wortlautUebernehmbar` |
| `fragen` | per question: `id` (never changes), `text`, `quelle`, `bezug`, `beleg` |

## Rules

- **Source per question.** `quelle` points to an entry of `quellen`. `beleg` states what the source says and where.
- **Licence.** If a source does not allow taking over its wording (`wortlautUebernehmbar: false`), no question may
  carry that wording (`bezug: wortlaut`). Then only the pointer to the source stays.
- **`bezug`.** `befund`: the source documents the gap the question answers, the wording is the module's own.
  `empfehlung`: the source recommends the practice, it is not a measured result.
  `wortlaut`: the question is taken from the source.
- **A new list or language is a new module.** No change to the core is needed.

## Check

`node --test tests/mit-modul/fragenliste-modul-schema.test.js`. Taking a module in through the app's admission is not part of this
page; the admission check for this type is a separate step.
