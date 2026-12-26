/* answer-key.js: the signing keys of the person, one for each receiving place and one for each file (U2-ADR-501 sections B and C, U2-ADR-502 item 9,
   U2-ADR-457 addendum 2026-11-02; U2-ADR-146, addendum 2026-12-23).

   Eigenes Format: texts of the key derivation (HKDF, RFC 5869)

   THE TEXTS OF THIS FILE NEVER CHANGE. INFO_PREFIX and DOMAINS go into the derivation: one changed character gives another key, and an answer that the
   person sent earlier no longer counts as their own. tests/answer-key-texts.test.js holds each of them word by word, with answers of an earlier version.

   Owner: crypto. In every product. No module names a text or a domain of this file. Without the file no key comes into being: signing and checking stop,
   nothing goes out under another key. Moved from the kernel token by token, only names differ.

   Derivation: HKDF-SHA-256 from the seed of the depot (32 bytes), empty salt, info = UTF-8(INFO_PREFIX) || 0x00 || UTF-8(domain) || 0x00 || length of
   the identifier in bytes (2 bytes, big-endian) || UTF-8(identifier). The 32 bytes are an Ed25519 seed. The private key is only an import that cannot
   be extracted, the public one comes from the built-in library, with a self-test (U2-ADR-457). Seed, derived bytes and PKCS8 are overwritten in the end.
   The seed is content of the depot: the same key after a change of the password and after a recovery.

   connect(host)   host: webCrypto, Utf8Encoder, placeParts (the parts of an identifier of a place, or null), publicFromSeed (built-in Ed25519 library),
                   base64urlFromBytes, keyThumbprint, signingAvailable (whether the browser knows Ed25519) */
function source_answer_key() {
  'use strict';

  const INFO_PREFIX = 'vivodepot/antwort-schluessel/v1';
  /* `antwort`: the signed answer. `sdjwt-halter`: the holder key of a presentation to one place. The same place has two different keys in them. */
  const DOMAINS = Object.freeze(['antwort', 'sdjwt-halter']);
  const PKCS8_PREFIX = Object.freeze([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);

  function connect(host) {
    const { webCrypto, Utf8Encoder, placeParts, publicFromSeed, base64urlFromBytes, keyThumbprint, signingAvailable } = host;

    /* The info bytes of the derivation. Throws on an unknown domain or an identifier that is none, never a partial info. `extra` (U2-ADR-501, addendum
       2026-11-02): for a place without a checked certificate required, exactly 32 bytes (the digest of the request), appended after the identifier.
       Such a place chooses its identifier itself; without the digest two places that claim the same one would get the same key. For a checked place
       refused: there the info stays as it was. */
    function derivationInfo(domain, identifier, extra) {
      if (!DOMAINS.includes(domain)) throw new Error('antwort-schluessel:domaene');
      const parts = typeof identifier === 'string' ? placeParts(identifier) : null;
      if (!parts) throw new Error('antwort-schluessel:kennung');
      if (parts.ausZertifikat) { if (extra !== undefined) throw new Error('antwort-schluessel:zusatz'); }
      else if (!(extra instanceof Uint8Array) || extra.length !== 32) throw new Error('antwort-schluessel:zusatz');
      const enc = new Utf8Encoder();
      const head = enc.encode(INFO_PREFIX), d = enc.encode(domain), k = enc.encode(identifier);
      if (k.length > 0xffff) throw new Error('antwort-schluessel:kennung');
      const z = extra || new Uint8Array(0);
      const info = new Uint8Array(head.length + 1 + d.length + 1 + 2 + k.length + z.length);
      let i = 0;
      info.set(head, i); i += head.length; info[i++] = 0;
      info.set(d, i); i += d.length; info[i++] = 0;
      info[i++] = (k.length >> 8) & 0xff; info[i++] = k.length & 0xff;
      info.set(k, i); i += k.length;
      info.set(z, i);
      return info;
    }

    /* Ed25519 from 32 seed bytes. It has no binding of its own, that is the caller's (tests/holder-schluessel-unverknuepfbar.test.js holds the list).
       The caller overwrites the seed, this function its own copies. */
    async function keyFromSeed(seed32, sampleText, errorHead) {
      if (!(seed32 instanceof Uint8Array) || seed32.length !== 32) throw new Error(errorHead + ':seed');
      const pk8 = new Uint8Array(PKCS8_PREFIX.length + 32);
      const copy = new Uint8Array(32);   /* fresh, no part of another array: the library hashes `.buffer` without the offset */
      try {
        pk8.set(PKCS8_PREFIX); pk8.set(seed32, PKCS8_PREFIX.length);
        const schluessel = await webCrypto.subtle.importKey('pkcs8', pk8, { name: 'Ed25519' }, false, ['sign']);
        copy.set(seed32);
        const raw = await publicFromSeed(copy);
        if (!(raw instanceof Uint8Array) || raw.length !== 32) throw new Error(errorHead + ':oeffentlich');
        const publicKey = await webCrypto.subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']);
        const sample = new Utf8Encoder().encode(sampleText);
        const sig = await webCrypto.subtle.sign({ name: 'Ed25519' }, schluessel, sample);
        if (!(await webCrypto.subtle.verify({ name: 'Ed25519' }, publicKey, sig, sample))) throw new Error(errorHead + ':selbstprobe');
        const jwk = { kty: 'OKP', crv: 'Ed25519', x: base64urlFromBytes(raw) };
        return { schluessel, jwk, kid: await keyThumbprint(jwk) };
      } finally {
        copy.fill(0); pk8.fill(0);
      }
    }

    /* The key for ONE place: { schluessel (cannot be extracted), jwk (public), kid }. `takeSeed` hands out a fresh copy of the seed; it is asked only
       when the info stands, and the copy is overwritten here. `domain` without a word: `antwort`. */
    async function placeKey(takeSeed, identifier, domain, extra) {
      const dom = domain === undefined ? 'antwort' : domain;
      const info = derivationInfo(dom, identifier, extra);
      const seed = takeSeed();
      let derived = null;
      try {
        const base = await webCrypto.subtle.importKey('raw', seed, 'HKDF', false, ['deriveBits']);
        derived = new Uint8Array(await webCrypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info }, base, 256));
        return await keyFromSeed(derived, 'vivodepot-' + dom + '-selbstprobe-1/' + identifier, 'antwort-schluessel');
      } finally {
        seed.fill(0); if (derived) derived.fill(0);
      }
    }

    /* The holder key of ONE file with signed claims: 32 random bytes for each file, stored nowhere. Data protection by design (Art. 25 GDPR), the
       protection goal of unlinkability (SDM V3.1, C1.5): two files for different places never carry the same key. No generateKey: the public key would
       then need exportKey, and that stays forbidden. `random` only for probes. null when the browser does not know Ed25519. */
    async function outputKey(random) {
      if (!(await signingAvailable())) return null;
      const seed = random ? random() : webCrypto.getRandomValues(new Uint8Array(32));
      try {
        return await keyFromSeed(seed, 'vivodepot-sdjwt-ausgabe-selbstprobe-1/', 'sdjwt-ausgabe');
      } finally {
        seed.fill(0);
      }
    }

    return Object.freeze({ derivationInfo, placeKey, outputKey });
  }

  return Object.freeze({ connect });
}
