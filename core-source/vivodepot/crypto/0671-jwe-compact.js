// JWE compact (RFC 7516): alg:dir, enc:A256GCM. keyBytes = 32-Byte-Schlüssel. Async, WebCrypto (kein Block).
/* `klartext` darf ein String oder ein Uint8Array sein (16.10.2026, „Link senden“ für Auszüge: ein FHIR-Auszug geht mit
   seinen Bytes hinein). */
/* `kopfArt` is one of exactly two: 'verzeichnis' (U2-ADR-520, the directory of deposits carries its own `typ`), or a content type, which goes into
   `cty`; the file of the standard in crypto/ passes its fixed one. Anything else stops before the key is touched. `alg` and `enc` never come from the caller. */
async function _jweCompactDir(klartext, keyBytes, kopfArt) {
  const verzeichnis = kopfArt === 'verzeichnis';
  if (!verzeichnis && !(typeof kopfArt === 'string' && /^[a-z]+\/[a-z0-9][a-z0-9.+-]*$/.test(kopfArt))) throw new Error('jwe-head-missing');
  const kopf = Object.assign({ alg: 'dir', enc: 'A256GCM' }, verzeichnis ? { typ: VERZEICHNIS_JWE_TYP } : { cty: kopfArt });
  const protHdr = _jwsB64uFromString(JSON.stringify(kopf));                  // BASE64URL(UTF8(protected header))
  const iv = crypto.getRandomValues(new Uint8Array(12));                     // 96-bit-GCM-Nonce
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt']);
  const aad = new TextEncoder().encode(protHdr);                            // RFC 7516 §5.1: AAD = ASCII(protected)
  const roh = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 }, key,
    (klartext instanceof Uint8Array) ? klartext : new TextEncoder().encode(klartext)));
  const tag = roh.slice(roh.length - 16);                                    // WebCrypto hängt das 128-bit-Tag hinten an
  const cipher = roh.slice(0, roh.length - 16);
  return [protHdr, '', _jwsB64uFromBytes(iv), _jwsB64uFromBytes(cipher), _jwsB64uFromBytes(tag)].join('.');
}

