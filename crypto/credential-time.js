/* credential-time.js: from when until when a signed credential is valid (U2-ADR-146, addendum 2026-12-23).

   Standard: W3C Verifiable Credentials Data Model 2.0
   Standard: W3C Verifiable Credentials Data Model 1.1

   The names of the period come from these two standards, from RFC 7519 (exp, nbf, iat) and from the European Learning Model (issued). Owner: crypto. In
   every product, never left out by a recipe. Only values go in and out: no key, no signature, neither the depot nor the page. Whoever calls it without
   this file takes the strict way: nothing counts as valid. Moved from the kernel, the rules are the same in the kernel, the reader, the studio and the issuer. */
function source_credential_time() {
  'use strict';

  const present = (x) => x !== undefined && x !== null;

  /* The end and the beginning of a verified payload against a point in time (milliseconds). null when both hold.
     End: 1.1, then 2.0, then exp (seconds, RFC 7519 section 2). Beginning: 2.0, then nbf. A date that is there but cannot be read (empty, wrong type,
     no date) is NaN: at the end it counts as expired, at the beginning as not yet valid, never as "no end" or "already valid". Only a missing one
     (undefined, null) does not count. `leeway` (milliseconds) is granted at the beginning only: a certificate issued a moment ago would otherwise
     fail on a device whose clock is slow (RFC 7519 section 4.1.5). The end stays strict. */
  function check(payload, now, leeway) {
    const date = (text) => (typeof text === 'string' ? new Date(text).getTime() : NaN);
    const seconds = (n) => (Number.isFinite(n) ? n * 1000 : NaN);
    const n = payload;
    const endDate = present(n.expirationDate) ? n.expirationDate : n.validUntil;
    const end = present(endDate) ? endDate : n.exp;
    if (present(end)) {
      const t = present(endDate) ? date(end) : seconds(end);
      if (isNaN(t) || t < now) return Object.freeze({ expired: true, value: String(end) });
    }
    const start = present(n.validFrom) ? n.validFrom : n.nbf;
    if (present(start)) {
      const t = present(n.validFrom) ? date(start) : seconds(start);
      if (isNaN(t) || t > now + leeway) return Object.freeze({ expired: false, value: String(start) });
    }
    return null;
  }

  /* The end as the credential names it, or null; `end` also takes exp, in milliseconds. */
  function endDate(payload) { return (payload && (payload.expirationDate || payload.validUntil)) || null; }
  function end(payload) { return payload ? (payload.expirationDate || payload.validUntil || (typeof payload.exp === 'number' ? payload.exp * 1000 : null)) : null; }

  /* The beginning, or null; nbf in milliseconds. */
  function start(payload) { return payload ? (payload.validFrom || payload.issuanceDate || (typeof payload.nbf === 'number' ? payload.nbf * 1000 : null)) : null; }

  /* The beginning in milliseconds as `check` weighs it, without the issuance date of 1.1, or NaN. */
  function startOfCheck(payload) { return payload ? (payload.validFrom ? Date.parse(payload.validFrom) : (typeof payload.nbf === 'number' ? payload.nbf * 1000 : NaN)) : NaN; }

  /* When it was issued, for the end of an anchor, or null. */
  function issued(payload) { return payload.validFrom || payload.issuanceDate || (typeof payload.iat === 'number' ? new Date(payload.iat * 1000).toISOString() : null); }

  /* What a held credential says about its period, for the display: both ends as text, or null where it names none that can be read. */
  function period(credential) {
    const point = (v) => {
      if (Number.isFinite(v)) return new Date(v * 1000).toISOString();   /* seconds (RFC 7519 section 2) */
      return (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) && !isNaN(Date.parse(v))) ? v : null;
    };
    const c = credential;
    return { from: point(c.validFrom) || point(c.issuanceDate) || point(c.issued) || point(c.nbf),
      until: point(c.validUntil) || point(c.expirationDate) || point(c.exp) };
  }

  /* The period of a new credential, under the names of 2.0. */
  function write(from, until) { return { validFrom: from, validUntil: until }; }

  return Object.freeze({ check, endDate, end, start, startOfCheck, issued, period, write });
}
