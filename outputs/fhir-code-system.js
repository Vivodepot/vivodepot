/* The studio hands out areas, kinds of institutions and the types of a legal area as a list of codes: HL7 FHIR R4 CodeSystem (4.0.1,
   https://hl7.org/fhir/R4/codesystem.html, CC0). This file knows the standard; the studio lays out what goes in and saves what comes out.
   Probe: tests/studio-ausgabewege-codesystem.test.js. Rules for these files: tools/lib/source-files.js.

   Standard: HL7 FHIR R4 (4.0.1), CodeSystem */
function source_fhir_code_system() {
  'use strict';
  const KIND = Object.freeze({ mime: 'application/fhir+json', suffix: '-codesystem.json' });

  /* request: { address, version, language, publisher, title, entries: [{ code, label, wording }] } */
  function build(request) {
    const made = { resourceType: 'CodeSystem', url: request.address, version: String(request.version), status: 'draft', content: 'complete' };
    if (request.language) made.language = String(request.language);
    if (request.publisher) made.publisher = request.publisher;
    if (request.title !== undefined) made.title = request.title;
    made.count = request.entries.length;
    made.concept = request.entries.map((e) => Object.assign({ code: e.code, display: e.label }, e.wording ? { definition: e.wording } : {}));
    return made;
  }
  /* The same list for the readable version: [[label (code), wording]]. */
  function outline(made) {
    return made.concept.map((c) => [c.display + (c.display !== c.code ? ' (' + c.code + ')' : ''), c.definition || '']);
  }
  return Object.freeze({ kind: () => KIND, build, outline });
}
