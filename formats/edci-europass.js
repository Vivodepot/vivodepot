/* European Digital Credential (EDC, type `EuropeanDigitalCredential`, context data.europa.eu/snb/model/context/edc-ap), issued by an institution.
   The kernel keeps the file as the original; this file reads what stands in it: title, issuer, the credential itself, and the claims as one
   readable entry in the field that the format module names. Measured against the published examples in tests/fixtures/edci-europass-*.jsonld.
   Signed files are a JWS in general JSON form with an unencoded payload (RFC 7797): `payload` is JSON as text, no base64. Unsigned files are
   the payload itself. The signature is not checked here. A claim without a readable title is left out, never made up.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   Standard: European Digital Credentials for Learning, European Learning Model 3 (context edc-ap)
   Standard: RFC 7515 (JWS), RFC 7797 (unencoded payload) */
function format_edci_europass(kernel) {
  'use strict';
  const TYPE = 'EuropeanDigitalCredential';

  function payloadOf(text) {
    const file = kernel.parseJson(text);
    if (!file) return null;
    return typeof file.payload === 'string' ? kernel.parseJson(file.payload) : file;
  }
  /* Texts in several languages: { code: text }. The language of the application, then that of the product, then whatever is there. */
  function words(value) {
    if (typeof value === 'string') return value.trim();
    if (!value || typeof value !== 'object') return '';
    const spoken = kernel.languages().flatMap((l) => [l, l.split('-')[0]]).map((l) => kernel.ownValue(value, l)).find(Boolean);
    return (spoken || Object.values(value).find(Boolean) || '').toString().trim();
  }
  function claimLine(claim) {
    const title = words(claim && claim.title);
    if (!title) return '';
    const body = claim.awardedBy && claim.awardedBy.awardingBody, place = body ? words(body.legalName) : '';
    return place ? title + ' (' + place + ')' : title;
  }
  function parse(text) {
    const payload = payloadOf(text);
    if (!payload) return null;
    const subject = payload.credentialSubject, claims = subject && subject.hasClaim;
    const lines = (Array.isArray(claims) ? claims : claims ? [claims] : []).map(claimLine).filter(Boolean);
    const target = kernel.settings('bildungsnachweis');
    return { felder: lines.length ? [{ sektorId: target.sektor, feldId: target.feld, wert: kernel.listedGroupsAsData(lines) }] : [] };
  }
  function original(text) {
    const payload = payloadOf(text), type = payload && payload.type;
    if (!(Array.isArray(type) ? type : [type]).includes(TYPE)) return null;
    const signed = typeof (kernel.parseJson(text) || {}).payload === 'string';
    return { mime: signed ? 'application/jose+json' : 'application/ld+json',   /* RFC 7515, 9.2.1; JSON-LD 1.1 */
      extension: '.jsonld', needsBytes: false, title: words(payload.displayParameter && payload.displayParameter.title),
      issuer: words(payload.issuer && payload.issuer.legalName), content: payload };
  }

  return Object.freeze({
    mechanics: Object.freeze({
      /* No quotes in the pattern: in the signed form the payload stands escaped in the text. */
      'edci-europass-extern.erkennen@1': Object.freeze({ detect: (text) => /EuropeanDigitalCredential/.test(text) }),
      'edci-europass-extern.parse@1': Object.freeze({ parse }),
    }),
    internal: Object.freeze({ 'european-credential.original': Object.freeze({ original }) }),
  });
}
