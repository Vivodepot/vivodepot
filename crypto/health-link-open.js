/* health-link-open.js: reads a link that carries the key and decrypts its file, SMART Health Links (U2-ADR-146, addendum 2026-12-23; U2-ADR-047,
   U2-ADR-183).

   Standard: SMART Health Cards and Links IG 1.0.0 (STU 1), Health Links Specification

   The counterpart of health-link.js, which makes the link. Owner: crypto. In every product that receives a link; a program that only sends does not
   carry it. The key stays in the parts of the one receipt and is never written down. The file uploads nothing and fetches nothing. Moved from the kernel
   token by token, only names differ. The page that fetches a link (share/empfangen.js) reads it with the same file and connects only what reading needs,
   without webCrypto; it accepts a link with a passcode and reports a refused address by its reason, so it has its own reading `read-on-page`.

   connect(host)   host: webCrypto, Utf8Encoder, Utf8Decoder, Json, textFromBase64url, bytesFromBase64url, bytesFromBase64 (null when it is none),
                   checkAddress (transfers/link-address.js) */
function source_health_link_open() {
  'use strict';

  const PREFIX = 'shlink:/';
  /* The FHIR resource that carries a file which is no FHIR itself. */
  const WRAPPER = 'Binary';
  const MOST_CHARACTERS = 12 * 1024 * 1024;
  /* The ending of a received file, for the types of this list only; any other type stays the file as it came. */
  const ENDINGS = Object.freeze({
    'application/pdf': 'pdf', 'application/json': 'json', 'text/vcard': 'vcf', 'text/calendar': 'ics',
    'application/xml': 'xml', 'text/xml': 'xml', 'text/plain': 'txt', 'application/jose': 'jwe',
  });
  const own = (table, key) => (Object.keys(table).includes(key) ? table[key] : undefined);

  function connect(host) {
    const { webCrypto, Utf8Encoder, Utf8Decoder, Json, textFromBase64url, bytesFromBase64url, bytesFromBase64, checkAddress } = host;

    /* What a decrypted file carries: the file inside the FHIR resource Binary, or the bytes as they came. */
    function content(received) {
      const document = new Utf8Decoder().decode(received);
      let o = null;
      try { o = Json.parse(document); } catch (e) { o = null; }
      if (o && o.resourceType === WRAPPER && typeof o.data === 'string' && typeof o.contentType === 'string') {
        const typ = o.contentType.split(';')[0].trim().toLowerCase();
        const roh = bytesFromBase64(o.data);
        if (roh && own(ENDINGS, typ)) return { bytes: roh, mime: typ, ending: own(ENDINGS, typ), document: null };
      }
      return { bytes: received, mime: o && o.resourceType ? 'application/fhir+json' : (o ? 'application/json' : 'application/octet-stream'),
        ending: o ? 'json' : 'bin', document: o && o.resourceType ? document : null };
    }

    /* The content of a link, bare or behind the address of a viewer with `#`. */
    function contentOf(roh) {
      const text = String(roh || '').trim();
      if (!text) return { cause: 'leer' };
      const i = text.indexOf(PREFIX);
      if (i < 0) return { cause: 'praefix' };
      let n;
      try { n = Json.parse(textFromBase64url(text.slice(i + PREFIX.length).trim())); } catch (e) { return { cause: 'unlesbar' }; }
      if (!n || typeof n !== 'object' || typeof n.url !== 'string' || typeof n.key !== 'string') return { cause: 'unvollstaendig' };
      return { n };
    }
    const expired = (n) => Number.isFinite(n.exp) && n.exp * 1000 < Date.now();

    /* The reading of the page that fetches: the content as it came, a passcode allowed. The key is checked when the file is decrypted. */
    function readOnPage(roh) {
      const { cause, n } = contentOf(roh);
      if (cause) return { fehler: cause };
      const adresse = checkAddress(n.url);
      if (!adresse.ok) return { fehler: adresse.grund === 'kein-https' ? 'nichthttps' : 'adresse' };
      return expired(n) ? { fehler: 'abgelaufen' } : { teile: n };
    }
    /* U: one file, fetched directly. P: the other side asks for a passcode. An order from the application carries neither P nor an unknown letter. */
    const carries = (letter) => (parts) => typeof parts.flag === 'string' && parts.flag.includes(letter);
    const orderFlag = (flag) => typeof flag === 'string' && /^[LU]*$/.test(flag);

    /* Reads a link. The key is checked for its length and wiped here; it lives on only in the parts of this one receipt. */
    function read(roh) {
      const { cause, n } = contentOf(roh);
      if (cause) return { fehler: cause };
      const adresse = checkAddress(n.url);
      if (!adresse.ok) return { fehler: 'adresse' };
      let schluessel = null;
      try { schluessel = /^[A-Za-z0-9_-]+$/.test(n.key) ? bytesFromBase64url(n.key) : null; } catch (e) { schluessel = null; }
      if (!schluessel || schluessel.length !== 32) return { fehler: 'schluessel' };
      schluessel.fill(0);
      const flag = typeof n.flag === 'string' ? n.flag : '';
      if (!/^[LPU]*$/.test(flag)) return { fehler: 'flag' };
      if (flag.indexOf('P') >= 0) return { fehler: 'passcode' };
      if (expired(n)) return { fehler: 'abgelaufen' };
      return { teile: { url: n.url, key: n.key, flag, label: typeof n.label === 'string' ? n.label.slice(0, 80) : '',
        exp: Number.isFinite(n.exp) ? n.exp : null, host: adresse.host } };
    }

    /* Decrypts strictly: five parts, header dir and A256GCM, neither zip nor crit, key 32 bytes, vector 12, tag 16. The key cannot be exported and only
       decrypts; the header is authenticated with it. */
    async function open(jwe, keyB64u) {
      if (typeof jwe !== 'string' || jwe.length > MOST_CHARACTERS) throw new Error('shl-groesse');
      const t = jwe.split('.');
      if (t.length !== 5 || t[1] !== '' || t.some((x, i) => i !== 1 && !/^[A-Za-z0-9_-]+$/.test(x))) throw new Error('shl-form');
      let kopf;
      try { kopf = Json.parse(textFromBase64url(t[0])); } catch (e) { throw new Error('shl-kopf'); }
      if (!kopf || typeof kopf !== 'object' || kopf.alg !== 'dir' || kopf.enc !== 'A256GCM') throw new Error('shl-kopf');
      if (Object.keys(kopf).includes('zip')) throw new Error('shl-zip');
      if (Object.keys(kopf).includes('crit')) throw new Error('shl-kopf');
      const iv = bytesFromBase64url(t[2]);
      const chiffre = bytesFromBase64url(t[3]);
      const pruef = bytesFromBase64url(t[4]);
      if (iv.length !== 12 || pruef.length !== 16) throw new Error('shl-form');
      const roh = /^[A-Za-z0-9_-]+$/.test(String(keyB64u || '')) ? bytesFromBase64url(keyB64u) : new Uint8Array(0);
      if (roh.length !== 32) { roh.fill(0); throw new Error('shl-schluessel'); }
      const zusammen = new Uint8Array(chiffre.length + pruef.length);
      zusammen.set(chiffre, 0);
      zusammen.set(pruef, chiffre.length);
      let schluessel;
      try { schluessel = await webCrypto.subtle.importKey('raw', roh, { name: 'AES-GCM' }, false, ['decrypt']); } finally { roh.fill(0); }
      try {
        return new Uint8Array(await webCrypto.subtle.decrypt(
          { name: 'AES-GCM', iv, additionalData: new Utf8Encoder().encode(t[0]), tagLength: 128 }, schluessel, zusammen));
      } catch (e) { throw new Error('shl-entschluesseln'); }
    }

    return Object.freeze({
      'health-link.open': open,
      'health-link.read': read,
      'health-link.read-on-page': readOnPage,
      'health-link.is-direct': carries('U'),
      'health-link.asks-passcode': carries('P'),
      'health-link.is-order-flag': orderFlag,
      'health-link.content': content,
      'health-link.wrapper': () => WRAPPER,
      'health-link.most-characters': () => MOST_CHARACTERS,
    });
  }

  return Object.freeze({ connect });
}
