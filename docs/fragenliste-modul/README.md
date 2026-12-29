# Question list module (`fragenliste`)

**What it carries:** suggested questions for one occasion or area of life (illness, medication, hospital,
care, provision, law, money). They feed "My questions" (decision record U2-ADR-523). The person picks,
changes or drops each one. Every question names its source.

**Schema:** [`fragenliste-modul-schema.json`](fragenliste-modul-schema.json)

## Required fields

| Field | Meaning |
|---|---|
| `modulTyp` | always `fragenliste` |
| `moduleVersion` | integer from 1; a higher version of the same `id` from the same verified provider replaces the lower one |
| `id` | identifier of the list |
| `herkunft` | who provides the list |
| `bereich` | the occasion or area, for example `krebs`, `medikamente` |
| `sprache` | language of the question texts (BCP 47) |
| `titel` | heading of the list in that language |
| `ziele` | the entries the list offers its questions for, each `area.field`, for example `health.medicationOngoing`; may be empty |
| `quellen` | the sources: title, identifier (DOI or URL), licence, and `wortlautUebernehmbar` |
| `fragen` | per question: `id` (never changes), `text`, `quelle`, `bezug`, `beleg` |

## Rules

- **Source per question.** `quelle` points to an entry of `quellen`. `beleg` states what the source says and where.
- **Licence.** If a source does not allow taking over its wording (`wortlautUebernehmbar: false`), no question may
  carry that wording (`bezug: wortlaut`). Then only the pointer to the source stays.
- **`bezug`.** `befund`: the source documents the gap the question answers, the wording is the module's own.
  `empfehlung`: the source recommends the practice, it is not a measured result.
  `wortlaut`: the question is taken from the source.
- **Marks set on admission.** `ungeprueft`, `eingelassenAm`, `anbieterId`, `anbieterIdGeprueft`, `pruefstufe`, `beleg`, `abWerk`
  and `kaufKennung` are written by the app. A value set by the author is discarded.
- **Set by the author, kept on admission.** `appVersion` (integer from 1) is the lowest app version the list needs.
  `kaufbelegPflicht: true` means the list requires a proof of purchase; the app reads it from the signed content.
- **Limits.** At most 200 questions, 50 sources and 20 `ziele`; `titel`, `herkunft`, question texts and the title, identifier and
  licence of a source are one line of at most 500 characters without `<` and `>`.
- **A new list or language is a new module.** No change to the core is needed.

## Check

`node --test tests/mit-modul/fragenliste-modul-schema.test.js`. Taking a module in through the app's admission is not part of this
page; the admission check for this type is a separate step.
