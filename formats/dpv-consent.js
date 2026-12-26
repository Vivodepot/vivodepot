/* The withdrawal of a hand-over as a consent record in the state "withdrawn": the guide of the W3C DPV community group to ISO/IEC TS 27560:2023 ("Consent Records
   and Receipts as per ISO/IEC TS 27560:2023 using DPV", Final Community Group Report 2026-02-15, sections 5, 7.2 and 8), JSON-LD. The person is not named in
   it, as in the PDF. The address of the guide and the names of the vocabularies come from the module. A record that an earlier version wrote is read the
   same way. Probes: tests/widerruf-drei-wege.test.js, tests/einlesen-eigene-ausgaben.test.js. Rules for these files: tools/lib/format-code.js.

   Standard: W3C DPV Community Group, guide to ISO/IEC TS 27560:2023, Final Community Group Report 2026-02-15 */
function format_dpv_consent(kernel) {
  'use strict';
  const RECORD = 'dpv:ConsentRecord';

  /* `given`: { id, givenAt, withdrawnAt, recipient, purpose, scope, guide, context }. Without a scope (entries from before it was recorded) that part stays out. */
  function write(given) {
    const record = {
      '@context': Object.assign({}, given.context),
      '@id': 'urn:uuid:' + given.id,
      '@type': RECORD,
      'dct:conformsTo': { '@id': given.guide },
      'dct:identifier': given.id,
      'dct:modified': given.withdrawnAt,
      'dpv:hasDataSubject': { '@type': 'dpv:DataSubject' },
      'dpv:hasRecipient': { '@type': 'dpv:Recipient', 'dct:title': String(given.recipient || '') },
      'dpv:hasPurpose': { '@type': 'dpv:Purpose', 'dct:description': String(given.purpose || '') },
      'dpv:hasConsentStatus': [
        { '@type': 'dpv:ConsentGiven', 'dct:date': given.givenAt },
        { '@type': 'dpv:ConsentWithdrawn', 'dct:date': given.withdrawnAt },
      ],
    };
    if (given.scope) record['dpv:hasPersonalData'] = { '@type': 'dpv:PersonalData', 'dct:description': String(given.scope) };
    return record;
  }

  /* The recipient of such a record, { recipient }; null when the text is no record after this guide. */
  function read(text, guide) {
    const found = kernel.parseJson(String(text === null || text === undefined ? '' : text));
    if (!found || typeof found !== 'object' || found['@type'] !== RECORD || !guide) return null;
    const follows = found['dct:conformsTo'], to = found['dpv:hasRecipient'];
    if (!follows || follows['@id'] !== guide) return null;
    return { recipient: to ? String(to['dct:title'] || '').trim() : '' };
  }

  return Object.freeze({ internal: Object.freeze({
    'dpv-consent.withdrawal': Object.freeze({ input: 'ownDeclaration', write }),
    'dpv-consent.read': Object.freeze({ read }),
  }) });
}
