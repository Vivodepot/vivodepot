# Templates

There are two kinds of templates. Both need a signature, through different routes.

## Sheets for relatives (`angehoerigenVorlage`), signed like every module

**What it carries:** sheets that a person prepares for those who may one day have to act for them,
in one language and optionally for one legal system, profession or area. Each sheet has a title,
an introduction and blocks that **point to existing fields** in the depot. It carries no data of
its own.

**Schema:** [`docs/angehoerigen-vorlage-modul/angehoerigen-vorlage-modul-schema.json`](../angehoerigen-vorlage-modul/angehoerigen-vorlage-modul-schema.json)
· **Example:** [`examples/angehoerigen-vorlage.example.json`](examples/angehoerigen-vorlage.example.json)

Required: `moduleVersion`, `herkunft`, `sprache`, `situationen` (sheet identifier → sheet; each
sheet needs `titel`). All text is plain text.

**Rules the app enforces:**
- It is taken in only signed (see README, “Take in”).
- An entry that points to the list of provision documents can name the kinds of document the sheet needs (`arten`, for example
  `["living-will", "enduring-power-of-attorney"]`). Documents of other kinds are then left out on the sheet and in everything
  handed to the recipient. Without `arten` the sheet carries all of them.
- A template may replace a sheet that came with the product, and may use a building block that also
  releases fields marked as sensitive (`baustein.weit`), only if the app has re-checked its signature
  when opening the depot. Otherwise its sheets are marked as unchecked, it cannot replace a product
  sheet, and `baustein.weit` is switched off.

Working example: [`examples/angehoerigen-vorlage.example.json`](examples/angehoerigen-vorlage.example.json).
Vivodepot's own sheets for relatives are not part of the public repository.

## Provider templates (forms with fields), signed only

**What it carries:** a form defined by an institution: fields, code lists, the official wording
and the document it produces. It reaches the person inside a signed credential from the
institution.

**Schema of the submission:** [`docs/template-generator/submission-schema.json`](../template-generator/submission-schema.json)
· **Example:** [`docs/template-generator/beispiel-submission.json`](../template-generator/beispiel-submission.json)

**Trust rules:**
1. The institution signs each template with **its own key** (`templatesJws`).
2. Vivodepot's issuing service certifies that this key belongs to that institution (a provider
   certificate under the trust anchor). That certificate is the commercial service.
3. The app renders a provider template only if both hold. A template that comes without its own
   signature is dropped and the app says so; the other, independently certified values of the
   credential are still taken over. A template whose signature is present but invalid makes the
   app reject the whole import.

Building and self-signing a submission is open: the Studio (`vivodepot-studio.html`) does it in the
browser. Without the certificate from step 2, nothing is rendered. A self-signed template never
appears as checked.
