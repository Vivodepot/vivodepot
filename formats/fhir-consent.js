/* What the person declared towards an institution or a register, as a FHIR R4 Consent (4.0.1, http://hl7.org/fhir/R4/consent.html). A release is active
   with permit, an objection active with deny; an ended declaration is inactive, with the identifier of the release and the day it ended. The person
   is a contained resource without a name, as in the PDF (invariant ppc-3); organization is where it was declared, the register is the recipient
   (provision.actor). With the address of the rule the ground stands as policy, otherwise as text in policyRule (invariant ppc-1). The codes and the
   names of the resources come from the terms of the module.
   Probe: tests/uebergabe-erklaerung-ausgabe.test.js. Rules for these files: tools/lib/format-code.js.

   Standard: HL7 FHIR R4 (4.0.1), Consent */
function format_fhir_consent(kernel) {
  'use strict';
  const coding = (term) => ({ coding: [Object.assign({}, term)] });

  /* `given`: { id, ended, objection, label, date, place, recipient, ground: { text, source }, text, terms }. */
  function write(given) {
    const terms = given.terms, person = { reference: '#p' };
    const consent = {
      resourceType: terms.ressource, contained: [{ resourceType: terms.person, id: 'p' }],
      identifier: [{ system: terms.kennungSystem, value: 'urn:uuid:' + given.id }],
      status: given.ended ? 'inactive' : 'active',
      scope: coding(terms.scope), category: [Object.assign(coding(terms.kategorie), { text: given.label })],
      patient: person, dateTime: given.date, performer: [person], organization: [{ display: given.place }],
    };
    if (given.ground.source) consent.policy = [{ uri: given.ground.source }];
    else consent.policyRule = { text: given.ground.text };
    consent.provision = { type: given.objection ? 'deny' : 'permit', actor: [{ role: coding(terms.empfaenger), reference: { display: given.recipient } }] };
    consent.text = given.text;
    return consent;
  }

  return Object.freeze({ internal: Object.freeze({ 'fhir-consent.declaration': Object.freeze({ input: 'ownDeclaration', write }) }) });
}
