/* Selectively disclosable claims (RFC 9901; draft-ietf-oauth-sd-jwt-vc): the ways of reading and writing for a format module.
   One pure function. It receives the frozen `kernel` object and returns tables of functions; it never sees the depot.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   The reader takes the unsigned compact form and gives { vct, iss, iat, claims }; a form that somebody else signed is refused by name, not read.
   The writer gives the same shape that the reader gives, { vct, claims }. The compact form (one disclosure per claim of the top level, digests, the
   holder's own signature) is made when the file is saved, by crypto/sd-jwt.js; that is why the channel gives an object, no text (`compact`).
     · The module names the type, it is required. A type outside its own namespace claims somebody else's credential type and gets a channel only when
       it comes with the product or carries a checked signature.
     · A list leaves as ONE claim: the reader refuses nested disclosures, and what goes out must come in again.
   Probe: tests/format-schreiber-sd-jwt.test.js

   Standard: RFC 9901 (SD-JWT)
   Standard: SD-JWT VC, IETF draft-ietf-oauth-sd-jwt-vc-26 (U2-ADR-457) */
function format_sd_jwt(kernel) {
  'use strict';

  function write(value, context) {
    return { vct: context.type, claims: (value && typeof value === 'object' && !Array.isArray(value)) ? value : {} };
  }

  return Object.freeze({
    readers: Object.freeze({
      'sd-jwt@1': Object.freeze({ read: (text) => kernel.disclosedClaims(text) }),
    }),
    writers: Object.freeze({
      'sd-jwt@1': Object.freeze({
        mime: 'application/dc+sd-jwt', extension: 'sd-jwt', compact: true,
        channel: Object.freeze({
          prefix: 'sdjwt', typeReason: 'vct', nameReason: 'ziel',
          /* Names that the payload itself carries, that RFC 9901 reserves, that the draft does not allow to be disclosed, and the registered claims
             aud, jti, sub: no disclosure may set them. `_sd` and `...` stand at no step of a path: a checker that resolves in depth would read them
             as a list of digests or as the mark of a list element. */
          path: Object.freeze({
            takenAtStart: Object.freeze(['_sd', '_sd_alg', '...', 'vct', 'vct#integrity', 'iss', 'iat', 'cnf', 'nbf', 'exp', 'sub', 'status', 'aud', 'jti']),
            taken: Object.freeze(['_sd', '...']),
          }),
        }),
        write,
      }),
    }),
  });
}
