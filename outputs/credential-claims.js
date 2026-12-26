/* The studio describes which details of the identity a template asks for, as claims of an SD-JWT VC (IETF draft): path,
   display, mandatory, selectively disclosable. No values, no issuer, no signature. This file knows the shape; the studio lays out what goes in.
   Probes: tests/studio-vorlage-pdf-und-questionnaire.test.js, tests/studio-ausgabewege-standard-pdf.test.js.
   Rules for these files: tools/lib/source-files.js.

   Standard: SD-JWT VC, IETF draft-ietf-oauth-sd-jwt-vc-26 (U2-ADR-457) */
function source_credential_claims() {
  'use strict';
  const KIND = Object.freeze({ mime: 'application/json', suffix: '-sd-jwt-vc.json' });

  /* request: { type, title, locale, details: [{ id, label, required }] } */
  function build(request) {
    return { vct: request.type, name: request.title,
      claims: request.details.map((d) => ({ path: [d.id], display: [{ locale: request.locale, label: d.label }], mandatory: d.required, sd: 'always' })) };
  }
  return Object.freeze({ kind: () => KIND, build });
}
