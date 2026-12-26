/* sealed-file.js: the outer form of an encrypted file on its way (U2-ADR-146, addendum 2026-12-23; U2-ADR-047, U2-ADR-183).

   Standard: RFC 7516 (JSON Web Encryption), Compact Serialization, section 7.1
   Standard: RFC 7515 (JSON Web Signature), section 9.2.1, media type application/jose

   Owner: crypto. For the pages under share/ that carry an encrypted file without being the application. The file knows no key and decrypts nothing.
   The ending jwe is a habit, RFC 7516 names none.

     mediaType()       the media type of the file
     ending()          the ending of its name
     isCompact(text)   true for five parts in base64url whose second part is empty, as with alg dir
     sections(text)    { header, vector, content, tag } as they stand, or null when there are not five parts */
function source_sealed_file() {
  'use strict';

  const COMPACT = /^[A-Za-z0-9_-]+\.\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

  function sections(text) {
    const parts = text.split('.');
    return parts.length === 5 ? { header: parts[0], vector: parts[2], content: parts[3], tag: parts[4] } : null;
  }

  return Object.freeze({
    mediaType: () => 'application/jose',
    ending: () => 'jwe',
    isCompact: (text) => COMPACT.test(text),
    sections,
  });
}
