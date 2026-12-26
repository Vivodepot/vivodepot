/* EU laboratory report (HL7 Europe Laboratory Report, Bundle-eu-lab): the document of the person, made from a report that the depot keeps as an
   original. The only source is the original, never a field of the depot (U2-ADR-050 E3, addendum to U2-ADR-444, 22.10.2026).
   All entries of the original stay as they are (report, values, laboratory as performer). New are only the identifier of the bundle, the
   time, the author (the patient of the original, or a RelatedPerson for the patient when someone acts for the person), the reference
   relatesTo to the original, and a section that carries the original unchanged as a Binary. The custodian and the attester of the clinic are left
   out: eu-lab allows only an organisation as custodian, and a signature of the clinic under a document of the person would be wrong. The
   composition keeps its identifier: Bundle-eu-lab demands (dr-comp-identifier) that an identifier of the DiagnosticReport equals it.
   Probes: tests/eu-lab-dokument-der-person.test.js, tests/konformitaet/externe-validatoren.mjs. Rules for these files: tools/lib/format-code.js.

   Standard: HL7 Europe Laboratory Report 2.0.0
   Standard: HL7 FHIR R4 (4.0.1) */
function format_eu_lab(kernel) {
  'use strict';

  /* `held`: { original, base64, mime, created, onBehalf, ids: { representative, attachment, document }, title, noteHtml }. */
  function write(held) {
    const original = held.original;
    if (!original || original.resourceType !== 'Bundle' || original.type !== 'document' || !Array.isArray(original.entry)) throw new Error('person-document-no-document');
    const isComposition = (entry) => !!entry && !!entry.resource && entry.resource.resourceType === 'Composition';
    const at = original.entry.findIndex(isComposition);
    const source = at < 0 ? null : original.entry[at].resource;
    const patient = source && source.subject && source.subject.reference;
    if (typeof patient !== 'string' || !patient) throw new Error('person-document-no-composition');

    const settings = kernel.settings('eu-lab'), fhir = kernel.settings('fhir');
    const url = (uuid) => 'urn:uuid:' + uuid;
    const added = [];
    if (held.onBehalf) added.push({ fullUrl: url(held.ids.representative), resource: { resourceType: 'RelatedPerson', patient: { reference: patient } } });
    added.push({ fullUrl: url(held.ids.attachment), resource: { resourceType: 'Binary', contentType: held.mime || settings.mime, data: held.base64 } });

    const composition = Object.assign({}, source);
    composition.date = held.created;
    composition.author = [{ reference: held.onBehalf ? url(held.ids.representative) : patient }];
    delete composition.custodian;
    delete composition.attester;
    const list = (value) => (Array.isArray(value) ? value : []);
    if (original.identifier) composition.relatesTo = list(source.relatesTo).concat([{ code: fhir.umgeformt, targetIdentifier: original.identifier }]);
    composition.section = list(source.section).concat([{
      title: held.title,
      code: { coding: [settings.attachment] },
      text: { status: 'generated', div: held.noteHtml },
      entry: [{ reference: url(held.ids.attachment) }],
    }]);

    const document = { resourceType: 'Bundle', type: 'document', identifier: { system: fhir.systeme.uri, value: url(held.ids.document) },
      timestamp: held.created,
      entry: original.entry.map((entry, i) => (i === at ? Object.assign({}, entry, { resource: composition }) : entry)).concat(added) };
    if (original.meta) document.meta = original.meta;
    return document;
  }

  return Object.freeze({ internal: Object.freeze({ 'eu-lab.person-document': Object.freeze({ input: 'heldDocument', write }) }) });
}
