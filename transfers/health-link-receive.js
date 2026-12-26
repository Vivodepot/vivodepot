/* health-link-receive.js: what the page that fetches a link asks for and what the answers mean (U2-ADR-146, addendum 2026-12-23; U2-ADR-047,
   U2-ADR-183).

   Standard: SMART Health Cards and Links IG 1.0.0 (STU 1), Health Links Specification, manifest request and direct file request
   Standard: HL7 FHIR R4 (4.0.1), resourceType and meta.profile

   Owner: crypto. Only for share/empfangen.js: the applications fetch nothing. The file fetches nothing either and knows no key: the page makes each
   call, without credentials and without referrer, and checks the address of every file with transfers/link-address.js. Reading the link itself is in
   crypto/health-link-open.js.

   connect(host)   host: Url, Json, returns:
     health-link.direct-address(address, recipient)     the address of a single file, recipient as a parameter
     health-link.manifest-request(recipient, passcode)  the body of the request for the manifest; passcode null when the link asks for none
     health-link.refusal(status, forManifest)           null when the answer is good, otherwise the reason: used up, wrong passcode, other
     health-link.attempts-left(answer)                  how many tries the other side still allows after a wrong passcode
     health-link.files(answer)                          the entries of the manifest
     health-link.entry(file)                            { sealed } when the entry carries the file, { address } when it names it, otherwise null;
                                                        with both, they are the same file, and the carried one saves a call
     health-link.kind(text)                             the FHIR type and first profile of a document, '' when it is none */
function source_health_link_receive() {
  'use strict';

  const USED_UP = Object.freeze([404, 410]);
  const PASSCODE_REFUSED = 401;

  function connect(host) {
    const { Url, Json } = host;

    function directAddress(address, recipient) {
      const target = new Url(address);
      target.searchParams.set('recipient', recipient);
      return target.toString();
    }
    function manifestRequest(recipient, passcode) {
      return Json.stringify(passcode === null ? { recipient } : { recipient, passcode });
    }
    function refusal(status, forManifest) {
      if (USED_UP.includes(status)) return 'verbraucht';
      if (forManifest && status === PASSCODE_REFUSED) return 'passcode';
      return status >= 200 && status < 300 ? null : 'verbindung';
    }
    function entry(file) {
      if (!file || typeof file !== 'object') return null;
      if (typeof file.embedded === 'string' && file.embedded) return { sealed: file.embedded.trim() };
      if (typeof file.location === 'string' && file.location) return { address: file.location };
      return null;
    }
    function kind(text) {
      let o;
      try { o = Json.parse(text); } catch (e) { return ''; }
      if (!o || !o.resourceType) return '';
      const profile = o.meta && Array.isArray(o.meta.profile) ? o.meta.profile[0] : '';
      return profile ? o.resourceType + ' · ' + profile : String(o.resourceType);
    }

    return Object.freeze({
      'health-link.direct-address': directAddress,
      'health-link.manifest-request': manifestRequest,
      'health-link.refusal': refusal,
      'health-link.attempts-left': (answer) => answer.remainingAttempts,
      'health-link.files': (answer) => (answer && Array.isArray(answer.files) ? answer.files : []),
      'health-link.entry': entry,
      'health-link.kind': kind,
    });
  }

  return Object.freeze({ connect });
}
