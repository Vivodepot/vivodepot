/* Documents after the profile ISiKDokumentenMetadaten (U2-ADR-468): reads a bundle back. The writer is a template of the format module
   (tools/format-module/zuordnung-format-angaben-modul.json, row of the format), the recogniser a part with settings. The bundle carries the patient
   summary as one document and the signed power of attorney as another. The file only says what is attached: the kernel gives the summary to the
   one reader of patient summaries and the other documents to the one place where a file is stored.
   Probe: tests/einbettung-rueckweg-isik-kbv-pka.test.js. Rules for these files: tools/lib/format-code.js.

   Standard: gematik ISiK 6.0.0, ISiKDokumentenMetadaten
   Standard: HL7 FHIR R4 (4.0.1) */
function format_isik(kernel) {
  'use strict';
  const list = (value) => (Array.isArray(value) ? value : []);
  const withoutVersion = (profile) => String(profile || '').split('|')[0];
  const attachment = (reference) => (list(reference.content)[0] || {}).attachment || {};

  function parse(content, settings) {
    const bundle = kernel.parseJson(content), wanted = withoutVersion(settings.profile);
    if (!bundle || bundle.resourceType !== 'Bundle' || !wanted) return null;
    const references = list(bundle.entry).map((e) => e && e.resource).filter((r) => r && r.resourceType === 'DocumentReference');
    if (!references.some((r) => list((r.meta || {}).profile).some((claimed) => withoutVersion(claimed) === wanted))) return null;
    const summary = references.find((r) => attachment(r).contentType === 'application/fhir+json');
    const documents = references.filter((r) => r !== summary && attachment(r).data).map((r) => ({
      mime: attachment(r).contentType || '', titel: attachment(r).title || '', erstellt: attachment(r).creation || '', inhaltB64: attachment(r).data }));
    /* Which of the identifiers is an insurance number, the kernel decides by the form of the jurisdiction. */
    const identifiers = references.map((r) => String(((r.subject || {}).identifier || {}).value || ''));
    return { attached: { summary: (summary && attachment(summary).data) || '', summaryFormat: settings.summaryFormat, documents }, personIdentifiers: identifiers };
  }

  /* The identifier of a document as an OID: the UUID as one decimal number, worked out digit by digit (it is longer than a number holds). null when the
     UUID or the address of the OID is missing. */
  function documentId(uuid) {
    const prefix = (kernel.settings('fhir').systeme || {}).uuidAlsOid, hex = String(uuid || '').replace(/-/g, '').toLowerCase();
    if (!prefix || !/^[0-9a-f]{32}$/.test(hex)) return null;
    const decimal = [0];   /* lowest digit first */
    for (const digit of hex) {
      let carry = '0123456789abcdef'.indexOf(digit);
      for (let i = 0; i < decimal.length; i++) { const value = decimal[i] * 16 + carry; decimal[i] = value % 10; carry = (value - decimal[i]) / 10; }
      for (; carry > 0; carry = (carry - carry % 10) / 10) decimal.push(carry % 10);
    }
    return prefix + decimal.reverse().join('');
  }

  return Object.freeze({
    parts: Object.freeze({ 'isik.parse@1': Object.freeze({ needs: Object.freeze(['profile', 'summaryFormat']), parse }) }),
    internal: Object.freeze({ 'isik.document-id': Object.freeze({ original: documentId }) }),
  });
}
