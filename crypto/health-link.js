/* health-link.js: a link that carries the key to an encrypted file, SMART Health Links (U2-ADR-146, addendum 2026-12-23; U2-ADR-047, U2-ADR-183).

   Standard: SMART Health Cards and Links IG 1.0.0 (STU 1), Health Links Specification

   Makes the key, encrypts the file (JWE, alg dir, enc A256GCM) and writes the link. Reading a link and decrypting a file stand in health-link-open.js, so
   that a program which only sends carries nothing that decrypts. Owner: crypto. In every product, never left out by a recipe. The key stands in the
   link only: never in a message, a note, a record or a request. Every link gets a fresh key, every file a fresh initialisation vector. The file uploads
   nothing and fetches nothing. Moved from the kernel token by token, only names differ.

   connect(host)   host: webCrypto, Json, toBase64, base64urlFromBytes, base64urlFromText, encryptDirect (JWE with a given key and content type), checkAddress and
                   readReturn (transfers/link-address.js), validDays (how long a link is valid when the call names no end; without it no link is made) */
function source_health_link() {
  'use strict';

  const PREFIX = 'shlink:/';
  /* The two ways of a link. direkt: one file, one request, flag U, neither a passcode nor a second file. manifest: several files, no flag. The person
     chooses; an unknown way is the standard way. */
  const WAYS = Object.freeze({
    direkt: Object.freeze({ id: 'direkt', flag: 'U' }),
    manifest: Object.freeze({ id: 'manifest', flag: '' }),
  });
  const STANDARD_WAY = 'direkt';
  /* The type of the encrypted content that the standard asks for; fixed, never the type of the file inside. */
  const ENCRYPTED_CONTENT = 'application/fhir+json';
  /* The content type comes from this list only, never freely from the file. */
  const CONTENT_TYPES = Object.freeze(['application/fhir+json', 'application/json', 'application/pdf', 'text/vcard',
    'text/calendar', 'application/xml', 'text/xml', 'text/plain', 'application/jose']);
  const own = (table, key) => (Object.keys(table).includes(key) ? table[key] : undefined);

  function connect(host) {
    const { webCrypto, Json, toBase64, base64urlFromBytes, base64urlFromText } = host;
    const { encryptDirect, checkAddress, readReturn, validDays } = host;

    const wayOf = (wayId) => own(WAYS, wayId) || own(WAYS, STANDARD_WAY);

    /* The parts of a link from a text or bytes. A list makes one encrypted file each with the same key and its own vector; then only the way of the manifest
       is possible, and a chosen direct way is an error. */
    async function parts(klartext, opts) {
      const o = opts || {};
      const weitere = Array.isArray(klartext) ? klartext.slice(1) : [];
      if (Array.isArray(klartext)) klartext = klartext[0];
      if (klartext == null) throw new Error('SHL:keine-datei');
      const mehrere = weitere.length > 0;
      if (mehrere && o.weg != null && wayOf(o.weg).flag) throw new Error('SHL:nur-manifest');
      if (!Number.isFinite(o.exp) && !(Number.isInteger(validDays) && validDays > 0)) throw new Error('SHL:ohne-ablauf');
      const weg = wayOf(mehrere ? 'manifest' : o.weg);
      const keyBytes = webCrypto.getRandomValues(new Uint8Array(32));
      const jwe = await encryptDirect(klartext, keyBytes, ENCRYPTED_CONTENT);
      const jwes = mehrere ? [jwe] : null;
      for (const k of weitere) jwes.push(await encryptDirect(k, keyBytes, ENCRYPTED_CONTENT));
      return {
        ...(mehrere ? { jwes } : {}),
        keyBytes,
        key: base64urlFromBytes(keyBytes),
        weg: weg.id,
        flag: weg.flag,
        label: String(o.label || '').slice(0, 80),
        exp: Number.isFinite(o.exp) ? Math.floor(o.exp) : (Math.floor(Date.now() / 1000) + validDays * 86400),
        jwe,
      };
    }

    function contentTypeOf(mime) {
      const m = String(mime || '').split(';')[0].trim().toLowerCase();
      return CONTENT_TYPES.includes(m) ? m : 'application/octet-stream';
    }

    function base64FromBytes(bytes) {
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return toBase64(bin);
    }

    /* A file that is not FHIR, as the FHIR resource Binary; health-link-open.js takes it out again. */
    const wrap = (bytes, mime) => Json.stringify({ resourceType: 'Binary', contentType: contentTypeOf(mime), data: base64FromBytes(bytes) });
    /* A link for exactly the bytes of a file. A FHIR document goes in as it is, every other file as the FHIR resource Binary, so that a foreign reader
       understands it too. */
    async function fromFile(blob, opts) {
      if (!blob || typeof blob.arrayBuffer !== 'function') throw new Error('auszug-link-ohne-datei');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const o = opts || {};
      const typ = contentTypeOf(o.mime || blob.type);
      if (typ === 'application/fhir+json') return parts(bytes, o);
      return parts(wrap(bytes, typ), o);
    }

    /* Writes the link. The flag follows the chosen way: the empty flag is the way of the manifest and is left out, never replaced by U. */
    function build(teile, url) {
      if (!teile || typeof url !== 'string' || !url) throw new Error('SHL:url-fehlt');
      if (url.length > 128) throw new Error('SHL:url-zu-lang');
      const pruefung = checkAddress(url);
      if (!pruefung.ok) throw new Error('SHL:url-' + pruefung.grund);
      const flag = teile.weg ? wayOf(teile.weg).flag : (teile.flag || 'U');
      if (flag && Array.isArray(teile.jwes) && teile.jwes.length > 1) throw new Error('SHL:nur-manifest');
      const payload = flag
        ? { url: url, key: teile.key, flag: flag, label: teile.label }
        : { url: url, key: teile.key, label: teile.label };
      if (Number.isFinite(teile.exp)) payload.exp = teile.exp;
      return PREFIX + base64urlFromText(Json.stringify(payload));
    }

    /* The link from the text of the deposit. The code to take the link back is returned next to it and never stands in the link. */
    function buildFromReturn(teile, roh) {
      const r = readReturn(roh);
      if (!r.ok) throw new Error('SHL:url-' + r.grund);
      return { uri: build(teile, r.url), url: r.url, host: r.host, loesch: r.loesch };
    }

    return Object.freeze({
      'health-link.parts': parts,
      'health-link.from-file': fromFile,
      'health-link.build': build,
      'health-link.build-from-return': buildFromReturn,
      'health-link.wrap': wrap,
      'health-link.ways': () => WAYS,
      'health-link.starts-with-page': (link, page) => typeof page === 'string' && page !== '' && String(link).startsWith(page + '#' + PREFIX),
      'health-link.with-page': (link, page) => (typeof link !== 'string' || link.indexOf(PREFIX) !== 0 || !page ? link : page + '#' + link),
    });
  }

  return Object.freeze({ connect });
}
