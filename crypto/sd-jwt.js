/* sd-jwt.js: the compact form of selectively disclosable claims, RFC 9901 (U2-ADR-146, addendum 2026-12-23; U2-ADR-457).

   Standard: RFC 9901 (SD-JWT)

   Reading, checking and writing the form `JWT~disclosure~…~`. Owner: crypto. In every product, never left out by a recipe; without this file the
   kernel names the reading as not possible, it never takes an entry over unchecked. The file reaches neither the depot nor the page: `connect(host)`
   gets the random source, the signature functions and the key of an output from the kernel, and returns the functions under the names by which the
   kernel calls them. Moved from the kernel token by token, only names differ.

   What the form states: signed by the holder means unchanged, never "checked". A form signed by somebody else is refused by name, because there is
   no trust list to check it against (U2-ADR-080).

   host: webCrypto, Utf8Encoder, Json, base64urlFromBytes, base64urlFromText, textFromBase64url, ED25519, EDDSA, importVerifyKey, verifySignature,
         sign, keyThumbprint, keyForOutput (a fresh key for one output, or null), keyForPlace (the key for one receiving place),
         isReservedName (names that no object may get from a file), draftNote (text) */
function source_sd_jwt() {
  'use strict';

  const TYPE = 'dc+sd-jwt';
  const HASH = 'sha-256';
  const SELF_STATED_TYPE = 'vivodepot-selbstauskunft+jwt';
  const MIME = 'application/dc+sd-jwt';
  const SELF_STATED_MIME = 'application/jwt';

  function connect(host) {
    const { webCrypto, Utf8Encoder, Json, base64urlFromBytes, base64urlFromText, textFromBase64url, ED25519, EDDSA, importVerifyKey, verifySignature } = host;
    const { sign, keyThumbprint, keyForOutput, keyForPlace, isReservedName, draftNote } = host;

    /* True for the compact form, whatever it holds. */
    function isCompact(text) {
      return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*~/.test(String(text == null ? '' : text).trim());
    }

    /* Reads the unsigned form and the form that the holder signed. Any other signed form, and one with a key binding at the end, comes back as
       `#abgewiesen`. null when the text is no compact form. No digest is calculated here: disclosuresBound runs before anything is taken over. */
    function read(text) {
      const t = String(text == null ? '' : text).trim();
      if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*~/.test(t)) return null;
      const teile = t.split('~');
      const jwt = teile[0].split('.');
      let kopf = null, nutzlast = null;
      try { kopf = Json.parse(textFromBase64url(jwt[0])); nutzlast = Json.parse(textFromBase64url(jwt[1])); } catch (e) { return null; }
      if (!kopf || typeof kopf !== 'object' || !nutzlast || typeof nutzlast !== 'object' || Array.isArray(nutzlast)) return null;
      const letztes = teile[teile.length - 1];
      const keyBinding = letztes !== '' && letztes.indexOf('.') >= 0;
      const unsigniert = kopf.alg === 'none' && jwt[2] === '';
      if ((!unsigniert && !isSelfSigned(kopf, nutzlast, jwt[2])) || keyBinding) {
        return { '#abgewiesen': 'signiert-pruefung-fehlt', vct: typeof nutzlast.vct === 'string' ? nutzlast.vct : undefined };
      }
      const claims = {};
      for (const d of teile.slice(1)) {
        if (!d) continue;
        let a = null;
        try { a = Json.parse(textFromBase64url(d)); } catch (e) { return null; }
        if (!Array.isArray(a) || a.length !== 3 || typeof a[1] !== 'string') continue;
        if (isReservedName(a[1])) continue;
        claims[a[1]] = a[2];
      }
      const aus = { vct: nutzlast.vct, iss: nutzlast.iss, claims };
      if (typeof nutzlast.iat === 'number') aus.iat = nutzlast.iat;
      return aus;
    }

    /* The holder's own signature, known by its form: Ed25519, the key in the header is the key in cnf, and the issuer is the self statement. */
    function isSelfSigned(kopf, nutzlast, signatur) {
      const k = kopf && kopf.jwk, c = nutzlast && nutzlast.cnf && nutzlast.cnf.jwk;
      return !!(signatur && (kopf.alg === ED25519 || kopf.alg === EDDSA)
        && k && k.kty === 'OKP' && k.crv === 'Ed25519' && typeof k.x === 'string'
        && c && c.kty === k.kty && c.crv === k.crv && c.x === k.x
        && nutzlast.iss === 'urn:vivodepot:selbstauskunft');
    }

    /* Checks the holder's signature against the key in the header, then the binding of every disclosure: the signature covers header and payload only.
       null when the text is not signed by the holder. */
    async function checkSignature(text) {
      const t = String(text == null ? '' : text).trim();
      if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+~/.test(t)) return null;
      const jwt = t.split('~')[0];
      const [head, body, sgn] = jwt.split('.');
      let kopf, nutzlast;
      try { kopf = Json.parse(textFromBase64url(head)); nutzlast = Json.parse(textFromBase64url(body)); } catch (e) { return null; }
      if (!isSelfSigned(kopf, nutzlast, sgn)) return null;
      let key;
      try { key = await importVerifyKey({ kty: 'OKP', crv: 'Ed25519', x: kopf.jwk.x }); }
      catch (e) { return { gueltig: false, grund: 'ed25519-nicht-verfuegbar' }; }
      const r = await verifySignature(jwt, key);
      if (!r.gueltig) return { gueltig: false, grund: r.grund };
      const b = await disclosuresBound(t);
      return (b && b.gebunden) ? { gueltig: true, grund: r.grund } : { gueltig: false, grund: (b && b.grund) || 'offenlegung-nicht-gebunden' };
    }

    /* Collects the digests inside a value; returns the reason when the value cannot be trusted. */
    function innerDigests(wert, aus, tiefe) {
      if (wert === null || typeof wert !== 'object') return null;
      if (tiefe > 64) return 'nutzlast-zu-tief';
      if (Array.isArray(wert)) {
        for (const el of wert) {
          if (el && typeof el === 'object' && !Array.isArray(el) && Object.keys(el).length === 1 && typeof el['...'] === 'string') aus.push(el['...']);
          else { const f = innerDigests(el, aus, tiefe + 1); if (f) return f; }
        }
        return null;
      }
      if (wert._sd !== undefined) {
        if (!Array.isArray(wert._sd)) return 'sd-keine-liste';
        for (const d of wert._sd) aus.push(d);
      }
      for (const k of Object.keys(wert)) {
        if (k === '_sd') continue;
        const f = innerDigests(wert[k], aus, tiefe + 1); if (f) return f;
      }
      return null;
    }

    /* RFC 9901, section 7.1, step 3: every disclosure stands with its digest exactly once in the top level `_sd`. A foreign, changed, repeated or nested
       disclosure makes the whole form invalid. A digest without a disclosure is allowed. */
    async function disclosuresBound(text) {
      const t = String(text == null ? '' : text).trim();
      if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*~/.test(t)) return null;
      const teile = t.split('~');
      let nutzlast;
      try { nutzlast = Json.parse(textFromBase64url(teile[0].split('.')[1])); } catch (e) { return { gebunden: false, grund: 'nutzlast-unlesbar' }; }
      if (!nutzlast || typeof nutzlast !== 'object' || Array.isArray(nutzlast)) return { gebunden: false, grund: 'nutzlast-unlesbar' };
      if (nutzlast._sd_alg !== undefined && nutzlast._sd_alg !== HASH) return { gebunden: false, grund: 'sd-alg-unbekannt' };
      if (nutzlast._sd !== undefined && !Array.isArray(nutzlast._sd)) return { gebunden: false, grund: 'sd-keine-liste' };
      const sd = nutzlast._sd || [];
      const offen = teile.slice(1, -1);
      const letztes = teile[teile.length - 1];
      if (letztes !== '' && letztes.indexOf('.') < 0) offen.push(letztes);
      const innen = [];
      const fN = innerDigests(Object.assign({}, nutzlast, { _sd: undefined }), innen, 0);
      if (fN) return { gebunden: false, grund: fN };
      const offenlegungen = [];
      for (const d of offen) {
        if (!d) return { gebunden: false, grund: 'offenlegung-leer' };
        let a = null;
        try { a = Json.parse(textFromBase64url(d)); } catch (e) { return { gebunden: false, grund: 'offenlegung-unlesbar' }; }
        if (!Array.isArray(a) || (a.length !== 2 && a.length !== 3)) return { gebunden: false, grund: 'offenlegung-unlesbar' };
        const fO = innerDigests(a[a.length - 1], innen, 1);
        if (fO) return { gebunden: false, grund: fO };
        offenlegungen.push({ digest: await digest(d), a });
      }
      const alle = sd.concat(innen);
      if (new Set(alle).size !== alle.length) return { gebunden: false, grund: 'sd-digest-doppelt' };
      const gesehen = new Set();
      const namen = new Set(Object.keys(nutzlast).filter((k) => k !== '_sd'));
      for (const o of offenlegungen) {
        if (gesehen.has(o.digest)) return { gebunden: false, grund: 'offenlegung-doppelt' };
        gesehen.add(o.digest);
        if (!sd.includes(o.digest) && innen.includes(o.digest)) return { gebunden: false, grund: 'offenlegung-verschachtelt' };
        if (!sd.includes(o.digest)) return { gebunden: false, grund: 'offenlegung-nicht-gebunden' };
        if (o.a.length !== 3 || typeof o.a[1] !== 'string') return { gebunden: false, grund: 'offenlegung-unlesbar' };
        if (o.a[1] === '_sd' || o.a[1] === '...') return { gebunden: false, grund: 'offenlegung-name-unzulaessig' };
        if (namen.has(o.a[1])) return { gebunden: false, grund: 'offenlegung-name-doppelt' };
        namen.add(o.a[1]);
      }
      return { gebunden: true, grund: null };
    }

    /* One disclosure: base64url of [salt, name, value], the salt has 128 random bits. */
    function disclosure(name, wert) {
      const saltBytes = (typeof webCrypto !== 'undefined' && webCrypto.getRandomValues)
        ? webCrypto.getRandomValues(new Uint8Array(16)) : new Uint8Array(16);
      const salt = base64urlFromBytes(saltBytes);
      return base64urlFromText(Json.stringify([salt, String(name), wert]));
    }

    async function digest(disclosureStr) {
      const buf = await webCrypto.subtle.digest('SHA-256', new Utf8Encoder().encode(disclosureStr));
      return base64urlFromBytes(new Uint8Array(buf));
    }

    /* Writes the claims, every claim as a disclosure. Signed with a key made for this output. Without Ed25519 in the browser the result is an unsigned self
       statement under its own type and is never called this form (RFC 9901, section 4.1). The digests are sorted, so that their order tells nothing. */
    async function serialize(vcObjekt, opt) {
      const claims = (vcObjekt && vcObjekt.claims) || {};
      const disclosures = [];
      const sd = [];
      for (const name of Object.keys(claims)) {
        const disc = disclosure(name, claims[name]);
        disclosures.push(disc);
        sd.push(await digest(disc));
      }
      sd.sort();
      const payload = {
        vct: (vcObjekt && vcObjekt.vct) || 'urn:vivodepot:credential',
        iss: (vcObjekt && vcObjekt.iss) || 'urn:vivodepot:selbstauskunft',
        iat: (vcObjekt && typeof vcObjekt.iat === 'number') ? vcObjekt.iat : Math.floor(Date.now() / 1000),
        _sd: sd,
        _sd_alg: HASH,
      };
      const sig = await ((opt && opt.signatur) ? opt.signatur() : keyForOutput());
      let header, jwt;
      if (sig) {
        const kid = await keyThumbprint(sig.jwk);
        payload.cnf = { jwk: sig.jwk };
        header = { alg: ED25519, typ: TYPE, kid, jwk: sig.jwk };
        jwt = await sign(payload, sig.schluessel, { alg: ED25519, typ: TYPE, kid, jwk: sig.jwk });
      } else {
        header = { alg: 'none', typ: SELF_STATED_TYPE };
        jwt = base64urlFromText(Json.stringify(header)) + '.' + base64urlFromText(Json.stringify(payload)) + '.';
      }
      const serialisierung = jwt + disclosures.map(d => '~' + d).join('') + '~';
      return { serialisierung, header, jwtPayload: payload, disclosures, signiert: !!sig };
    }

    /* The key of the holder for one receiving place, only for a place with a checked certificate. */
    async function holderKey(placeId, target) {
      if (typeof placeId !== 'string' || !placeId.startsWith('signiert:')) throw new Error('sdjwt-halter:kennung');
      return keyForPlace(placeId, target, 'sdjwt-halter');
    }

    /* A draft of a presentation: the form plus the least a reader needs to recognise it. No protocol runs here. */
    function presentation(serialized, vct) {
      return {
        _typ: 'vivodepot-oid4vp-praesentation-entwurf',
        _hinweis: draftNote(),
        _erzeugtAm: new Date().toISOString(),
        format: TYPE,
        vct: vct || null,
        vp_token: serialized,
      };
    }

    return Object.freeze({
      'sd-jwt.serialize': serialize,
      'sd-jwt.holder-key': holderKey,
      'sd-jwt.digest': digest,
      'sd-jwt.read': read,
      'sd-jwt.check-signature': checkSignature,
      'sd-jwt.disclosures-bound': disclosuresBound,
      'sd-jwt.is-compact': isCompact,
      'sd-jwt.presentation': presentation,
      'sd-jwt.mime': (signed) => (signed ? MIME : SELF_STATED_MIME),
    });
  }

  return Object.freeze({ connect });
}
