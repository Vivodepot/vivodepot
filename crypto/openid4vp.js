/* openid4vp.js: check the request of a place, build the presentation, encrypt the answer (U2-ADR-501, 502; U2-ADR-146, addendum 2026-12-23).

   Standard: OpenID for Verifiable Presentations 1.0
   Standard: OpenID4VC High Assurance Interoperability Profile 1.0
   Standard: RFC 9901 (SD-JWT), RFC 7518 (JWA), RFC 7519 (JWT)
   Standard: ETSI TS 119 411-8 V1.1.1, TS 119 472-2 V1.3.1, TS 119 475 V1.2.1

   Moved from the kernel; the checks, their order, the reasons and the results are the same. Owner: crypto. In every product, never left out by a recipe.
   Put in by the build only: no module can replace, switch off or widen a check, and what is offered is fixed by the application at its start. The depot is
   reached only through the functions of the host. No key leaves the file. Without this file there is no function: no request is accepted. */
function source_openid4vp() {
  'use strict';

  function connect(host) {
    const own = (map, name) => (Object.hasOwn(map, name) ? map[name] : undefined);
    const { sign } = host;   /* the JWS writer of the application, no operation of cryptography of its own (as in crypto/sd-jwt.js) */

    /* client_id and leaf (OpenID4VP 1.0 section 5.9.3; identifier after ETSI TS 119 411-8 V1.1.1, GEN-6.6.1-05; word of 2026-10-15):
       "x509_san_dns:<name>": <name> must equal a dNSName in the SAN of the leaf character by character. Several SAN entries are allowed, only the named one
       must match; no wildcard (a "*" in the name is an error of form already, a "*.…" in the SAN never matches), no comparison without case. The identifier
       of the place is then this name.
       "x509_hash:<value>": <value> must be base64url (without padding) of SHA-256 over the whole DER of the leaf; the identifier of the place is the
       organizationIdentifier in the subject of the leaf, exactly one, required (without it: "kennung-fehlt").
       Every other prefix is refused. Returns { gueltig: true, kennung } or { gueltig: false, grund } with client-id-form, client-id-praefix-unbekannt,
       san-passt-nicht, hash-passt-nicht, kennung-fehlt, kennung-mehrdeutig, kennung-form. */
    async function bindClientId(clientId, leaf) {
      const no = (grund) => ({ gueltig: false, grund });
      if (typeof clientId !== 'string' || !leaf || !(leaf.roh instanceof Uint8Array)) return no('client-id-form');
      const i = clientId.indexOf(':');
      if (i <= 0) return no('client-id-form');
      const prefix = clientId.slice(0, i), value = clientId.slice(i + 1);
      if (prefix === 'x509_san_dns') {
        if (!/^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(value)) return no('client-id-form');
        return leaf.dnsNamen.includes(value) ? { gueltig: true, kennung: value } : no('san-passt-nicht');
      }
      if (prefix === 'x509_hash') {
        if (!/^[A-Za-z0-9_-]{43}$/.test(value)) return no('client-id-form');
        const h = new Uint8Array(await host.webCrypto.subtle.digest('SHA-256', leaf.roh));
        let bin = '';
        for (const b of h) bin += String.fromCharCode(b);
        const wanted = host.toBase64(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        if (wanted !== value) return no('hash-passt-nicht');
        const k = host.organisationId(leaf);
        return k.grund ? no(k.grund) : { gueltig: true, kennung: k.kennung };
      }
      return no('client-id-praefix-unbekannt');
    }

    /* THE REQUEST OF THE PLACE (U2-ADR-501, section D, 2026-10-17)
       The gate before anything goes to a place over OpenID4VP: without gueltig: true from here there is no answer (condition 2 of the product decision of
       2026-10-14: only to a signed request with a certificate of the place, without a way around). No network: the Request Object comes as a text, nothing is
       fetched. No own operation of cryptography: host.verifyEcdsa checks the signature (the one place of the X.509 reader), bindClientId the digest for x509_hash.
       CHECKED, in this order (trust first, content after it):
         1 Form: JWS Compact, header and payload JSON objects (UTF-8 strict), at most REQUEST_MOST_CHARACTERS.
         2 Unsigned: alg none, empty signature, no x5c, client_id with the prefix redirect_uri. A client_id without a prefix (pre-registered) and every other
           prefix but x509_san_dns and x509_hash are "not supported".
         3 Header: no crit; typ oauth-authz-req+jwt; alg only ES256, ES384, ES512 (RFC 7518 section 3.4), else signatur-ungueltig.
         4 List of anchors: opts.anker (DER) not empty, opts.ankerGueltigBis set and not over (U2-ADR-501, no. 16: after the next update of the list nothing is
           silently accepted any longer; without the date it counts as expired).
         5 Chain by host.checkChain (list of anchors, time, leaf, certificatePolicies); an anchor that is sent along founds nothing.
         6 Signature of the Request Object with the key of the leaf: alg fitting the curve of the leaf, r and s in a fixed length.
         7 client_id to the leaf by bindClientId (x509_san_dns against the SAN, x509_hash against SHA-256 of the leaf and organizationIdentifier); the
           identifier of the place after U2-ADR-501, no. 10, by host.placeId (domain signiert:).
         8 Content: exp and nbf, response_type, response_mode, response_uri fitting the client_id, nonce, the form of DCQL, and no parameter that the source
           demands to refuse or that 1.0 does not know. Unknown parameters are ignored.
         9 Registration (U2-ADR-501, no. 18): verifier_info by checkRegistration, described there.
       INPUT  requestObjectJws (text), opts = { anker: [Uint8Array DER], ankerGueltigBis (ISO time or ms), jetzt (as in the reader) }.
       OUTPUT { gueltig: false, grund, detail? } with exactly one of REQUEST_REASONS, or { gueltig: true, grund: null, registrierung, angabeDerStelle,
              stelle: { anzeige, kennung, etsiRichtlinien }, clientId, nonce, responseUri, responseMode, state, dcql, clientMetadata }.
       Input that cannot be read is invalid; a throw on the way is `warf`; there is exactly one way to gueltig: true, at the end of checkRequestRaw.
       SOURCES (OpenID4VP 1.0 final, HAIP 1.0 final, RFC 9101; read 2026-10-17), also at each place in the code:
         typ required                                      OpenID4VP 1.0 section 5 (RFC 9101 section 10.8)
         prefixes, without a prefix, origin                OpenID4VP 1.0 sections 5.9.2, 5.9.3; x509_hash required for signed requests: HAIP 1.0 section 5
         parameters (verifier_info, transaction_data, scope, unknown ones)   OpenID4VP 1.0 section 5.1
         DCQL                                              OpenID4VP 1.0 section 6
         response_uri and client_id                        OpenID4VP 1.0 section 8.2 with 5.9.3
         response_type vp_token, direct_post.jwt           HAIP 1.0 sections 5, 5.1
         exp, nbf                                          not required by the source; stricter here: checked when there
         aud of the Request Object                         no general duty (OpenID4VP 1.0 section 5.8 only with discovery); not checked
       OWN STRICTNESS (U2-ADR-502, more than OpenID4VP 1.0): with x509_hash the host of the response_uri must stand in the SAN of the leaf; exp and nbf when
       there. Only dc+sd-jwt is answered (U2-ADR-502, no. 8); a request without any dc+sd-jwt query is "not supported", other formats beside it are not refused
       (OpenID4VP 1.0 section 5.2).
       NOT BUILT: the comparison of the client_id from the link of the place with the one in the Request Object (transport), the limit for a PID, the query of the
       status list of a registration certificate (no network). */
    const REQUEST_REASONS = Object.freeze([
      'warf',   /* thrown on the way */
      'anfrage-form',   /* no JWS Compact, no JSON object, too long, a required field missing or of the wrong form */
      'anfrage-unsigniert',   /* alg none, empty signature, no x5c, client_id with the prefix of an unsigned request */
      'anfrage-nicht-unterstuetzt',   /* crit, typ, pre-registered or another prefix, response_type or -mode, no dc+sd-jwt query, refused parameters */
      'ankerliste-abgelaufen',   /* the date of the list of anchors is missing or over */
      'zertifikat-unbekannt',   /* no anchors, or the chain ends at none */
      'zertifikat-zeit',   /* a certificate of the chain is not yet or no longer valid */
      'zertifikat-abgewiesen',   /* every other refusal of the reader (detail = its reason) */
      'signatur-ungueltig',   /* alg not allowed or not fitting the curve, length, signature wrong */
      'client-id-passt-nicht',   /* client_id not bound to the leaf, or no identifier of the place */
      'antwortadresse-fremd',   /* response_uri not https on the host of the client_id */
      'anfrage-zeit',   /* exp over or nbf not yet reached */
      'registrierung-abgewiesen',   /* verifier_info: the certificate does not hold, or more is asked than registered (detail = code of step 9) */
    ]);
    const REQUEST_MOST_CHARACTERS = 131072;   /* x5c with the leaf and two intermediate CAs (16 KiB DER each at most) fits in */

    /* typ is required: OpenID4VP 1.0 section 5, a Request Object without typ or with another value is not processed (read 2026-10-17). */
    const REQUEST_TYPE = 'oauth-authz-req+jwt';
    const REQUEST_ALGS = Object.freeze({
      ES256: Object.freeze({ kurve: 'P-256', hash: 'SHA-256', laenge: 64 }),
      ES384: Object.freeze({ kurve: 'P-384', hash: 'SHA-384', laenge: 96 }),
      ES512: Object.freeze({ kurve: 'P-521', hash: 'SHA-512', laenge: 132 }),
    });

    /* The prefixes that bindClientId binds (U2-ADR-501, nos. 10 and 18), with the kind of identifier of the place. Only these two are allowed; HAIP 1.0
       section 5 demands x509_hash for signed requests (read 2026-10-17). */
    const CLIENT_ID_PREFIXES = Object.freeze({ x509_san_dns: 'dns', x509_hash: 'org' });

    /* redirect_uri means unsigned (OpenID4VP 1.0 section 5.9.3). Without a prefix it is a pre-registered client (section 5.9.2), not unsigned: refused as
       "not supported", as are openid_federation, decentralized_identifier, verifier_attestation and origin (for origin section 5.9.3 says expressly that the
       wallet must not accept it). Read 2026-10-17. */
    const UNSIGNED_PREFIXES = Object.freeze(['redirect_uri']);

    /* Parameters that are refused (OpenID4VP 1.0 section 5.1, read 2026-10-17):
         transaction_data   the source demands the refusal when the wallet does not process it (an unknown type too);
         presentation_definition, presentation_definition_uri   not defined in 1.0.
       scope is refused on its own (allowed by section 5.1 without dcql_query; with both the source demands "not both"). verifier_info is not refused as a
       whole: step 9 reads registration_cert and registrar_dataset (U2-ADR-501, no. 18); an element of another format is ignored and not returned (section 5.1).
       Every other unknown parameter is ignored. */
    const REFUSED_PARAMETERS = Object.freeze(['transaction_data', 'presentation_definition', 'presentation_definition_uri']);

    const isObject = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
    const has = (o, n) => Object.hasOwn(o, n);
    function jsonPart(teil) {
      return host.Json.parse(new host.Utf8Decoder('utf-8', { fatal: true }).decode(host.bytesFromBase64url(teil)));
    }

    /* DCQL (OpenID4VP 1.0 section 6, read 2026-10-17): only the form. What of it the depot can answer is decided by answerQuery (a path that meets nothing
       there discloses nothing). Unknown properties are ignored (section 6: "MUST ignore any unknown properties"). Checked:
         credentials      required, not empty; per Credential Query id (required, not empty, only A-Z a-z 0-9 _ -, unique), format (required), meta (required,
                          an object, may be empty), claims (optional, not empty);
         claims[]         path required, not empty, each member a text, null or an integer that is not negative; id as above, unique; values optional, a list;
         claim_sets       optional, not empty, each set a list of claim ids that is not empty;
         credential_sets  optional, not empty, per set options (required, not empty, each a list of Credential Query ids that is not empty), required optional
                          and a truth value;
         meta.vct_values  when there, a list of texts that is not empty.
       U2-ADR-502, no. 8: only dc+sd-jwt is answered; other formats are not refused but left unanswered (OpenID4VP 1.0 section 5.2: the wallet MUST process the
       DCQL query). The form of each query is checked whatever its format; refused ("not supported", detail kein-dc-sd-jwt) only when NO query names dc+sd-jwt.
       An error of form is anfrage-form. Returns null (accepted) or [reason, detail]. */
    const QUERY_ID = /^[A-Za-z0-9_-]+$/;
    function checkQuery(q) {
      const validId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 256 && QUERY_ID.test(v);
      const filled = (a) => Array.isArray(a) && a.length > 0;
      const idList = (a) => filled(a) && a.every(validId);
      if (!isObject(q)) return 'anfrage-form';
      const list = q.credentials;
      if (!filled(list) || list.length > 64) return 'anfrage-form';
      const ids = new Set();
      for (const c of list) {
        if (!isObject(c) || !validId(c.id) || ids.has(c.id)) return 'anfrage-form';
        ids.add(c.id);
        if (typeof c.format !== 'string' || !c.format.length) return 'anfrage-form';
        if (!isObject(c.meta)) return 'anfrage-form';
        if (has(c.meta, 'vct_values') && !(filled(c.meta.vct_values) && c.meta.vct_values.every((v) => typeof v === 'string'))) return 'anfrage-form';
        const claimIds = new Set();
        if (has(c, 'claims')) {
          if (!filled(c.claims) || c.claims.length > 256) return 'anfrage-form';
          for (const a of c.claims) {
            if (!isObject(a) || !filled(a.path) || a.path.length > 64) return 'anfrage-form';
            if (!a.path.every((g) => g === null || typeof g === 'string' || (Number.isSafeInteger(g) && g >= 0))) return 'anfrage-form';
            if (has(a, 'id')) { if (!validId(a.id) || claimIds.has(a.id)) return 'anfrage-form'; claimIds.add(a.id); }
            if (has(a, 'values') && !Array.isArray(a.values)) return 'anfrage-form';
          }
        }
        if (has(c, 'claim_sets')) {
          if (!filled(c.claim_sets) || !c.claim_sets.every(idList)) return 'anfrage-form';
        }
      }
      if (has(q, 'credential_sets')) {
        if (!filled(q.credential_sets)) return 'anfrage-form';
        for (const s of q.credential_sets) {
          if (!isObject(s) || !filled(s.options) || !s.options.every(idList)) return 'anfrage-form';
          if (has(s, 'required') && typeof s.required !== 'boolean') return 'anfrage-form';
        }
      }
      if (!list.some((c) => c.format === 'dc+sd-jwt')) return ['anfrage-nicht-unterstuetzt', 'kein-dc-sd-jwt'];
      return null;
    }

    /* response_uri and client_id (OpenID4VP 1.0 section 8.2 with 5.9.3, read 2026-10-17): with x509_san_dns the FQDN of the response_uri must equal the
       identifier (source). For x509_hash the source names no rule for the host; here it must equal a dNSName in the SAN of the leaf character by character: own
       strictness, more than OpenID4VP 1.0 (U2-ADR-502). Always as well: https, no user part, no fragment; a port is allowed (the source is silent, test
       environments use ports) as long as the host fits. There is no list of trusted places that would allow more. */
    function answerAddressFits(responseUri, prefix, kennung, leaf) {
      const m = /^https:\/\/([A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?)(?::[0-9]{1,5})?(?:[/?][^\s#\\]*)?$/.exec(responseUri);
      if (!m) return false;
      if (prefix === 'x509_san_dns') return m[1] === kennung;
      return leaf.dnsNamen.includes(m[1]);
    }

    /* 9 REGISTRATION: the registration certificate of the place in verifier_info (U2-ADR-501, no. 18, 2026-11-05).
       Sources (read 2026-11-04): OpenID4VP 1.0 section 5.1 (verifier_info: a list of objects with format and data); ETSI TS 119 472-2 V1.3.1 section 6.3.2.2
       (RO-13 to RO-16: format "registration_cert", no credential_ids, data = base64url of the serialisation; RO-01 to RO-05: an element "registrar_dataset" with
       the statements of the registrar); ETSI TS 119 475 V1.2.1 (header typ rc-wrp+jwt, claim in the singular, exp at most 12 months after iat, act/intermediary).
       Shape (words of 2026-11-04, F1 to F4, and of 2026-11-05):
         without a valid certificate nothing is refused: the result carries registrierung.stand "nicht-registriert"; the display with an express confirmation is
           up to the interface. "Cannot be checked" means here: no element, or the chain ends at no anchor of a registrar;
         a certificate under a known anchor that does not hold refuses (signature, time, binding, intermediary);
         with a valid certificate a place is refused that asks more than it registered (path exactly equal, a null only for the same declared path, an entry
           without claim registers no statement);
         strict by form: a second registration_cert, credential_ids in it, an element without format, data without a JWS;
         data in both forms: the JWS itself (as the measured sandbox register gives it) or base64url over it (RO-16), told apart by the dot that base64url does
           not know;
         the status list is not asked (no network): statusliste "nicht-abgefragt";
         registrar_dataset is only a statement of the place (it signs the Request Object itself): returned as angabeDerStelle, never as registered; a missing one
           refuses nothing.
       Returns { abweisen: detail } or { registrierung, angabeDerStelle }. Probe: tests/oid4vp-registrierung.test.js.
       The anchors of the registrars (DER) are a list of what is allowed: every line needs a word with a date (guarded by the probe). Empty until then, and with an
       empty list no certificate can be checked. No module can add one. */
    const REGISTRAR_ANCHORS = Object.freeze([]);
    const REGISTRATION_TYPE = 'rc-wrp+jwt';
    const REGISTRATION_MOST_SECONDS = host.registrationMostDays * 86400;   /* GEN-5.2.4-08 (TS 119 475): at most 12 months */
    const REGISTRATION_MOST_CHARACTERS = 65536;
    function registrationParts(given) {
      if (typeof given !== 'string' || !given.length || given.length > REGISTRATION_MOST_CHARACTERS) return null;
      let text = given;
      if (given.indexOf('.') < 0) {
        if (!/^[A-Za-z0-9_-]+$/.test(given)) return null;
        try { text = new host.Utf8Decoder('utf-8', { fatal: true }).decode(host.bytesFromBase64url(given)); } catch (_) { return null; }
      }
      const t = text.split('.');
      return t.length === 3 && t.every((x) => /^[A-Za-z0-9_-]+$/.test(x)) ? t : null;
    }
    function registrationText(w, n) { return typeof w === 'string' && w.length && w.length <= (n || 1024) ? w : null; }
    function registrationLanguages(list) {
      if (!Array.isArray(list)) return [];
      return list.filter((e) => isObject(e) && registrationText(e.lang, 16) && registrationText(e.value || e.content, 2048))
        .slice(0, 16).map((e) => ({ lang: e.lang, wert: e.value || e.content }));
    }

    /* registrar_dataset: read only what the interface can show; a wrong form gives null (no refusal). */
    function registrarStatement(given) {
      if (!isObject(given)) return null;
      return {
        beschreibung: registrationLanguages(given.srvDescription), zweck: registrationLanguages(given.purpose),
        nutzung: registrationText(given.intendedUseIdentifier, 256), datenschutz: registrationText(given.policyURI, 2048),
        register: registrationText(given.registryURI, 2048),
      };
    }
    const samePath = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((g, i) => g === b[i]);

    /* Does the DCQL ask more than the certificate registers for dc+sd-jwt? null (fits) or the detail. */
    function moreThanRegistered(dcql, credentials) {
      const entries = (Array.isArray(credentials) ? credentials : []).filter((c) => isObject(c) && c.format === 'dc+sd-jwt');
      for (const q of dcql.credentials) {
        if (q.format !== 'dc+sd-jwt') continue;
        const vct = Array.isArray(q.meta.vct_values) ? q.meta.vct_values : null;
        const fitting = entries.filter((e) => {
          const ev = isObject(e.meta) && Array.isArray(e.meta.vct_values) ? e.meta.vct_values : [];
          return vct ? vct.every((v) => ev.includes(v)) : !ev.length;
        });
        if (!fitting.length) return 'mehr-verlangt-vct';
        const asked = Array.isArray(q.claims) ? q.claims.map((a) => a.path) : [];
        const covers = (e) => asked.every((wantedPath) => Array.isArray(e.claim) && e.claim.some((c) => isObject(c) && samePath(c.path, wantedPath)));
        if (!fitting.some(covers)) return 'mehr-verlangt-pfad';
      }
      return null;
    }
    async function checkRegistration(payload, accessLeaf, time, registrarAnchors) {
      const unregistered = (grund, statement) => ({ registrierung: { stand: 'nicht-registriert', grund }, angabeDerStelle: statement || null });
      const refuse = (detail) => ({ abweisen: detail });
      if (!has(payload, 'verifier_info')) return unregistered('fehlt');
      const vi = payload.verifier_info;
      if (!Array.isArray(vi) || vi.length > 16) return refuse('verifier-info-form');
      const anchors = Array.isArray(registrarAnchors) ? registrarAnchors : REGISTRAR_ANCHORS;
      let certificate = null, statement = null;
      for (const e of vi) {
        if (!isObject(e) || typeof e.format !== 'string' || !has(e, 'data')) return refuse('verifier-info-form');
        if (e.format === 'registration_cert') {
          if (anchors.length && certificate) return refuse('mehrdeutig');
          if (anchors.length && has(e, 'credential_ids')) return refuse('credential-ids');
          certificate = e;
        } else if (e.format === 'registrar_dataset' && !statement) statement = registrarStatement(e.data);
      }
      if (!certificate) return unregistered('fehlt', statement);
      /* Without an anchor no certificate can be checked: its form then refuses nothing (U2-ADR-501, addendum 2026-11-09). */
      if (!anchors.length) return unregistered('kein-anker', statement);
      const t = registrationParts(certificate.data);
      if (!t) return refuse('form');
      let header, n;
      try { header = jsonPart(t[0]); n = jsonPart(t[1]); } catch (_) { return refuse('form'); }
      if (!isObject(header) || !isObject(n) || has(header, 'crit')) return refuse('form');
      if (header.typ !== REGISTRATION_TYPE) return refuse('typ');
      if (!has(REQUEST_ALGS, header.alg)) return refuse('alg');
      if (!Array.isArray(header.x5c) || !header.x5c.length || !header.x5c.every((z) => typeof z === 'string')) return refuse('form');
      if (typeof n.sub !== 'string' || !n.sub.length || !Number.isSafeInteger(n.iat) || !Number.isSafeInteger(n.exp)) return refuse('form');
      const chain = await host.checkChain(header.x5c, anchors, time);
      if (!chain.gueltig) return chain.grund === 'zertifikat-unbekannt' ? unregistered('anker-unbekannt', statement) : refuse('kette-' + chain.grund);
      const wanted = own(REQUEST_ALGS, header.alg);
      if (chain.blatt.kurve !== wanted.kurve) return refuse('alg');
      const sig = host.bytesFromBase64url(t[2]);
      if (sig.length !== wanted.laenge) return refuse('signatur');
      let ok = false;
      try {
        ok = await host.verifyEcdsa(chain.blatt.spki, wanted.kurve, wanted.hash, new host.Utf8Encoder().encode(t[0] + '.' + t[1]), sig);
      } catch (_) { ok = false; }
      if (ok !== true) return refuse('signatur');
      if (time < n.iat * 1000 || time >= n.exp * 1000 || n.exp - n.iat > REGISTRATION_MOST_SECONDS) return refuse('zeit');
      if (has(n, 'act') || has(n, 'intermediary')) return refuse('zwischenstelle');
      const k = host.organisationId(accessLeaf);
      if (k.grund || k.kennung !== n.sub) return refuse('bindung');
      const more = moreThanRegistered(payload.dcql_query, n.credentials);
      if (more) return refuse(more);
      return {
        registrierung: {
          stand: 'registriert', grund: null, sub: n.sub, name: registrationText(n.name, 512), zweck: registrationLanguages(n.purpose),
          nutzung: registrationText(n.intended_use_id, 256), datenschutz: registrationText(n.privacy_policy, 2048),
          statusliste: 'nicht-abgefragt', bis: n.exp * 1000,
        },
        angabeDerStelle: statement,
      };
    }

    async function checkRequestRaw(requestObjectJws, o) {
      const no = (grund, detail) => (detail ? { gueltig: false, grund, detail } : { gueltig: false, grund });
      const time = host.timePoint(o.jetzt);
      /* 1 form */
      if (typeof requestObjectJws !== 'string' || !requestObjectJws.length || requestObjectJws.length > REQUEST_MOST_CHARACTERS) return no('anfrage-form');
      const parts = requestObjectJws.split('.');
      if (parts.length !== 3 || !parts.every((t) => /^[A-Za-z0-9_-]*$/.test(t))) return no('anfrage-form');
      let header, payload;
      try { header = jsonPart(parts[0]); payload = jsonPart(parts[1]); } catch (_) { return no('anfrage-form'); }
      if (!isObject(header) || !isObject(payload)) return no('anfrage-form');
      if (typeof header.alg !== 'string' || typeof payload.client_id !== 'string' || !payload.client_id.length) return no('anfrage-form');
      /* 2 unsigned */
      if (header.alg === 'none' || !parts[2].length || !has(header, 'x5c')) return no('anfrage-unsigniert');
      const clientId = payload.client_id;
      const colon = clientId.indexOf(':');
      const prefix = colon > 0 ? clientId.slice(0, colon) : '';
      if (UNSIGNED_PREFIXES.includes(prefix)) return no('anfrage-unsigniert');
      if (!prefix) return no('anfrage-nicht-unterstuetzt', 'vorregistriert');
      if (!has(CLIENT_ID_PREFIXES, prefix)) return no('anfrage-nicht-unterstuetzt', 'client-id-praefix');
      /* 3 header */
      if (has(header, 'crit')) return no('anfrage-nicht-unterstuetzt', 'crit');
      if (header.typ !== REQUEST_TYPE) return no('anfrage-nicht-unterstuetzt', 'typ');
      if (!has(REQUEST_ALGS, header.alg)) return no('signatur-ungueltig', 'alg-nicht-erlaubt');
      if (!Array.isArray(header.x5c) || !header.x5c.length || !header.x5c.every((z) => typeof z === 'string')) return no('anfrage-form');
      /* 4 list of anchors */
      const anchors = o.anker;
      if (!Array.isArray(anchors) || !anchors.length || !anchors.every((a) => a instanceof Uint8Array)) return no('zertifikat-unbekannt');
      if (o.ankerGueltigBis === undefined || o.ankerGueltigBis === null) return no('ankerliste-abgelaufen');
      let listUntil;
      try { listUntil = host.timePoint(o.ankerGueltigBis); } catch (_) { return no('ankerliste-abgelaufen'); }
      if (time > listUntil) return no('ankerliste-abgelaufen');
      /* 5 chain */
      const chain = await host.checkChain(header.x5c, anchors, time);
      if (!chain.gueltig) {
        if (chain.grund === 'zertifikat-unbekannt' || chain.grund === 'zertifikat-zeit') return no(chain.grund);
        return no('zertifikat-abgewiesen', chain.grund);
      }
      /* 6 signature with the key of the leaf */
      const leaf = chain.blatt;
      const wanted = own(REQUEST_ALGS, header.alg);
      if (leaf.kurve !== wanted.kurve) return no('signatur-ungueltig', 'alg-passt-nicht');
      const sig = host.bytesFromBase64url(parts[2]);
      if (sig.length !== wanted.laenge) return no('signatur-ungueltig', 'signatur-form');
      let ok = false;
      try {
        ok = await host.verifyEcdsa(leaf.spki, wanted.kurve, wanted.hash, new host.Utf8Encoder().encode(parts[0] + '.' + parts[1]), sig);
      } catch (e) {
        if (e && (e.message === 'kurve-nicht-gemessen' || e.message === 'kurve-nicht-unterstuetzt')) return no('zertifikat-abgewiesen', e.message);
        ok = false;
      }
      if (ok !== true) return no('signatur-ungueltig');
      /* 7 client_id and leaf */
      const binding = await bindClientId(clientId, leaf);
      if (!binding.gueltig) return no('client-id-passt-nicht', binding.grund);
      const kennung = host.placeId({ ausZertifikat: true, art: own(CLIENT_ID_PREFIXES, prefix), kennung: binding.kennung });
      if (!kennung) return no('client-id-passt-nicht', 'kennung-form');
      /* 8 content. exp and nbf (seconds, RFC 7519): not required by the source; stricter here, checked when there. */
      for (const f of ['exp', 'nbf']) if (has(payload, f) && (typeof payload[f] !== 'number' || !Number.isFinite(payload[f]))) return no('anfrage-form');
      if (has(payload, 'exp') && time > payload.exp * 1000) return no('anfrage-zeit');
      if (has(payload, 'nbf') && time < payload.nbf * 1000) return no('anfrage-zeit');
      /* response_type vp_token and response_mode direct_post.jwt: HAIP 1.0 section 5, 5.1 (read 2026-10-17); condition 3. */
      if (payload.response_type !== 'vp_token') return no('anfrage-nicht-unterstuetzt', 'response_type');
      if (payload.response_mode !== 'direct_post.jwt') return no('anfrage-nicht-unterstuetzt', 'response_mode');
      if (typeof payload.response_uri !== 'string') return no('anfrage-form');
      if (!answerAddressFits(payload.response_uri, prefix, binding.kennung, leaf)) return no('antwortadresse-fremd');
      if (typeof payload.nonce !== 'string' || !payload.nonce.length) return no('anfrage-form');
      if (has(payload, 'state') && typeof payload.state !== 'string') return no('anfrage-form');
      if (has(payload, 'client_metadata') && !isObject(payload.client_metadata)) return no('anfrage-form');
      for (const f of REFUSED_PARAMETERS) if (has(payload, f)) return no('anfrage-nicht-unterstuetzt', f);
      if (has(payload, 'scope')) return no('anfrage-nicht-unterstuetzt', has(payload, 'dcql_query') ? 'scope-und-dcql' : 'scope');
      if (!has(payload, 'dcql_query')) return no('anfrage-form');
      const queryReason = checkQuery(payload.dcql_query);
      if (queryReason) return Array.isArray(queryReason) ? no(queryReason[0], queryReason[1]) : no(queryReason, 'dcql');
      /* 9 registration (verifier_info): refused only for a certificate that does not hold, or when more is asked than registered. */
      const reg = await checkRegistration(payload, leaf, time, o.registrarAnker);
      if (reg.abweisen) return no('registrierung-abgewiesen', reg.abweisen);
      /* The one way to gueltig: true. */
      return {
        gueltig: true, grund: null,
        registrierung: reg.registrierung, angabeDerStelle: reg.angabeDerStelle,
        stelle: { anzeige: chain.stelle.anzeige, kennung, etsiRichtlinien: leaf.etsiRichtlinien.slice() },
        clientId, nonce: payload.nonce, responseUri: payload.response_uri, responseMode: payload.response_mode,
        state: typeof payload.state === 'string' ? payload.state : null,
        dcql: host.Json.parse(host.Json.stringify(payload.dcql_query)),
        clientMetadata: has(payload, 'client_metadata') ? host.Json.parse(host.Json.stringify(payload.client_metadata)) : null,
      };
    }
    async function checkRequest(requestObjectJws, opts) {
      try {
        const r = await checkRequestRaw(requestObjectJws, opts || {});
        if (r && r.gueltig === true) { checkedRequests.add(r); return r; }   /* the mark for buildPresentation */
        if (r && REQUEST_REASONS.includes(r.grund)) return r;
        return { gueltig: false, grund: 'warf' };
      } catch (_) {
        return { gueltig: false, grund: 'warf' };
      }
    }

    /* THE PRESENTATION OUT OF THE FILE (U2-ADR-502, sections A and C, 2026-10-18)
       From a CHECKED request (the mark of checkRequest) and the choice of the person comes one SD-JWT VC with KB-JWT per answered Credential Query. Only
       dc+sd-jwt, only own vct (U2-ADR-502, no. 2), no PID type and not the identity credential (no. 3; decision of 2026-10-14). No network.
       KEY OF THE HOLDER: per place from the answer seed, domain sdjwt-halter (crypto/sd-jwt.js), identifier = stelle.kennung of the checked request (domain
       signiert:). It signs the SD-JWT VC (header jwk = cnf.jwk, as U2-ADR-457, no. 5) and the KB-JWT.
       SD-JWT VC: crypto/sd-jwt.js over a record that carries ONLY the disclosed statements; the other statements of the area stand in it neither as disclosure
       nor as digest.
       KB-JWT (read 2026-10-17): typ kb+jwt (RFC 9901 section 4.3); sd_hash over the presentation up to and including the closing tilde (RFC 9901 section 4.3.1),
       with _sd_alg sha-256 of the SD-JWT; aud = client_id with its prefix, nonce from the request (OpenID4VP 1.0 section 14.1, annex B); iat. alg Ed25519 as the
       SD-JWT (whether a verifier reads "Ed25519" or "EdDSA" is to be measured).
       CHOICE of the person: { <Credential Query id>: [<name of a statement>, …] }. Only a query that stands in the choice is answered; disclosed is only what the
       query asks AND the person chose AND stands in the depot. Sensitive statements only with opt.sensibel === true (the same filter as in the exports).
       NOT ANSWERABLE queries stay unanswered; when a credential_set that is required is then not answered, or nothing is left, the result is a refusal with a
       reason, no throw.
       SOURCES (OpenID4VP 1.0 = VP, RFC 9901; read 2026-10-18):
         [P1] VP section 8.1: vp_token is an object per Credential Query id with a list of presentations; here exactly one.
         [P3] VP section 6.4.1: a query without claims discloses nothing (only vct, iss, iat, cnf).
         [P4] VP section 6.4.1: claim_sets, the first set that can be answered whole; without claim_sets every statement of claims must be answerable, else the
              query is not.
         [P5] VP sections 6.2 and 6.4.2: credential_sets, required counts as true when missing; per set the first option that is answered whole, and only the
              queries of these options are answered; without credential_sets every answerable query.
         [K1] RFC 9901 section 4.3: iat in the KB-JWT is REQUIRED.
         [P7] VP sections 8.5 and 8.3.1: when nothing is answered the place gets the error access_denied, allowed unencrypted by direct_post. That belongs to the
              transport; here stands only the reason.
       OWN NARROWING (narrower than OpenID4VP 1.0, U2-ADR-502):
         [P2] paths with null or a number (VP section 7.1) and deeper paths are not answered: Vivodepot holds the offered statements flat, a path of exactly one
              text meets a statement of the top level.
         [P6a] only exactly equal vct from meta.vct_values, no inherited ones (VP annex B.3.5 allows them, MAY); without vct_values no answer.
         [P6b] with trusted_authorities nothing is answerable: the self declaration has no anchor of an issuer (U2-ADR-502, no. 5). HAIP demands support of aki
              from wallets; Vivodepot claims no HAIP conformity as a wallet (U2-ADR-502).
         multiple is not read: exactly one presentation per query.
       What is offered (host.offered) is fixed by the application at its start (U2-ADR-502, no. 2). */
    const PRESENTATION_REASONS = Object.freeze([
      'warf',   /* thrown on the way */
      'anfrage-nicht-geprueft',   /* not marked as checked by checkRequest */
      'auswahl-form',   /* the choice is no object of lists of texts */
      'kein-ed25519',   /* the browser cannot do Ed25519: there is no unsigned presentation */
      'credential-set-nicht-erfuellbar',   /* a required credential_set is not answered (detail = its index) [P5] */
      'nichts-erfuellbar',   /* no query answered */
    ]);

    const KEY_BINDING_TYPE = 'kb+jwt';   /* RFC 9901 section 4.3 (read 2026-10-17) */

    /* The marks: only checkRequest writes into the WeakSet, only buildPresentationRaw into the WeakMap. */
    const checkedRequests = new host.WeakSet();
    const requestOfPresentation = new host.WeakMap();

    function choiceValid(choice) {
      if (!isObject(choice)) return false;
      return Object.keys(choice).every((k) => Array.isArray(choice[k]) && choice[k].every((n) => typeof n === 'string'));
    }

    /* One query against the depot: null (not answerable) or { vct, vc, namen } with the names of the disclosed statements. */
    function answerQuery(q, chosen, opt) {
      if (q.format !== 'dc+sd-jwt') return null;
      if (has(q, 'trusted_authorities')) return null;   /* [P6b] own narrowing */
      const vcts = q.meta && q.meta.vct_values;
      if (!Array.isArray(vcts)) return null;   /* [P6a] own narrowing */
      const vct = vcts.find((v) => has(host.offered, v));
      if (!vct) return null;
      const vc = own(host.offered, vct)({ sensibel: opt.sensibel === true });
      if (!vc || vc.vct !== vct) return null;
      const claims = isObject(vc.claims) ? vc.claims : {};
      if (!has(q, 'claims')) return { vct, vc, namen: [] };   /* [P3] */
      /* Per Claims Query the name of the statement when it is available (asked, chosen, in the depot, fitting values), else null. */
      const available = q.claims.map((a) => {
        if (a.path.length !== 1 || typeof a.path[0] !== 'string') return null;   /* [P2] own narrowing */
        const name = a.path[0];
        if (!chosen.includes(name) || !has(claims, name) || claims[name] === undefined || claims[name] === '') return null;
        if (has(a, 'values') && !a.values.some((w) => w === claims[name])) return null;
        return name;
      });
      let namen;
      if (has(q, 'claim_sets')) {   /* [P4] */
        const byId = new Map();
        q.claims.forEach((a, i) => { if (has(a, 'id')) byId.set(a.id, available[i]); });
        const set = q.claim_sets.find((s) => s.every((queryId) => byId.get(queryId)));
        if (!set) return null;
        namen = set.map((queryId) => byId.get(queryId));
      } else {
        if (!available.every(Boolean)) return null;   /* [P4] */
        namen = available.slice();
      }
      return { vct, vc, namen: [...new Set(namen)] };
    }

    /* The KB-JWT to an SD-JWT presentation (with its closing tilde). Returns the presentation with the KB-JWT. */
    async function withKeyBinding(presentationWithTilde, checked, holder, iat) {
      const sdHash = await host.digest(presentationWithTilde);   /* RFC 9901 section 4.3.1: over everything up to and including the last tilde */
      /* [K1] iat REQUIRED (RFC 9901 section 4.3); aud = client_id with its prefix, nonce from the request (VP section 14.1, annex B). */
      const keyBindingPayload = { iat, aud: checked.clientId, nonce: checked.nonce, sd_hash: sdHash };
      const kb = await sign(keyBindingPayload, holder.schluessel, { alg: host.ED25519, typ: KEY_BINDING_TYPE });
      return presentationWithTilde + kb;
    }
    async function buildPresentationRaw(checked, choice, opt) {
      const no = (grund, detail) => (detail !== undefined ? { gueltig: false, grund, detail } : { gueltig: false, grund });
      if (!checked || typeof checked !== 'object' || !checkedRequests.has(checked) || checked.gueltig !== true) return no('anfrage-nicht-geprueft');
      if (!choiceValid(choice)) return no('auswahl-form');
      if (!(await host.signingAvailable())) return no('kein-ed25519');
      const list = checked.dcql.credentials;
      const answerable = new Map();
      for (const q of list) {
        if (!has(choice, q.id)) continue;
        const e = answerQuery(q, choice[q.id], opt);
        if (e) answerable.set(q.id, e);
      }
      let answered;
      if (has(checked.dcql, 'credential_sets')) {   /* [P5] */
        answered = new Set();
        for (let i = 0; i < checked.dcql.credential_sets.length; i++) {
          const s = checked.dcql.credential_sets[i];
          const option = s.options.find((o) => o.every((queryId) => answerable.has(queryId)));
          if (option) option.forEach((queryId) => answered.add(queryId));
          else if (s.required !== false) return no('credential-set-nicht-erfuellbar', i);
        }
      } else {
        answered = new Set(answerable.keys());
      }
      if (!answered.size) return no('nichts-erfuellbar');
      const holder = await host.holderKey(checked.stelle.kennung, opt.ziel);
      const iat = Math.floor(((opt.jetzt !== undefined) ? new Date(opt.jetzt) : new Date()).getTime() / 1000);
      const vpToken = {};
      for (const q of list) {
        if (!answered.has(q.id)) continue;
        const e = answerable.get(q.id);
        const disclosed = {};
        for (const n of e.namen) disclosed[n] = e.vc.claims[n];
        const sd = await host.serializeClaims({ vct: e.vct, iss: e.vc.iss, iat, claims: disclosed }, { signatur: async () => holder });
        if (!sd.signiert) return no('kein-ed25519');
        vpToken[q.id] = Object.freeze([await withKeyBinding(sd.serialisierung, checked, holder, iat)]);   /* [P1] */
      }
      const result = Object.freeze({
        gueltig: true, grund: null,
        vpToken: Object.freeze(vpToken),
        beantwortet: Object.freeze(list.filter((q) => answered.has(q.id)).map((q) => q.id)),
        unbeantwortet: Object.freeze(list.filter((q) => !answered.has(q.id)).map((q) => q.id)),
      });
      requestOfPresentation.set(result, checked);
      return result;
    }

    /* The presentation to the place of the checked request. opt = { sensibel?, jetzt?, ziel? (depot object for probes) }. Returns { gueltig: true, vpToken,
       beantwortet, unbeantwortet } (frozen) or { gueltig: false, grund, detail? } with one of PRESENTATION_REASONS. Never throws. */
    async function buildPresentation(checked, choice, opt) {
      try {
        const r = await buildPresentationRaw(checked, choice, opt || {});
        if (r && (r.gueltig === true || PRESENTATION_REASONS.includes(r.grund))) return r;
        return { gueltig: false, grund: 'warf' };
      } catch (_) {
        return { gueltig: false, grund: 'warf' };
      }
    }

    /* THE ANSWER TO THE PLACE AS A JWE (U2-ADR-502, section D, 2026-10-18)
       direct_post.jwt: the answer goes encrypted to the key of the place from client_metadata of the CHECKED request, with A128GCM when the place names no enc
       (OpenID4VP 1.0 section 8.3, read 2026-10-17). Profile HAIP 1.0: vp_token, direct_post.jwt (read 2026-10-17). The block of the application that writes the
       answer to a request stays as it is, character by character (U2-ADR-449, no. 5); used are only its parts host.deriveContentKey and host.base64urlFromBytes.
       No network.
       ONLY ONE WAY: accepted is only a presentation that buildPresentation built for EXACTLY this checked request (U2-ADR-502, no. 13); all else is refused.
       SOURCES (OpenID4VP 1.0 = VP, HAIP 1.0, RFC 7518; read 2026-10-18):
         [L1] alg ECDH-ES on P-256: HAIP section 5.
         [L2] choice of the key: VP section 8.3 ("selects the public key … based on kty, use, alg"; alg MUST be present). Taken is the FIRST key in
              client_metadata.jwks.keys with kty EC, crv P-256, alg ECDH-ES and, when use is there, use enc; without use it is allowed. A key without alg is never
              taken. Refused only when none fits.
         [L3] name encrypted_response_enc_values_supported and A128GCM without a statement: VP section 5.1; A256GCM first because HAIP recommends it (SHOULD).
         [L4] kid of the chosen key in the header: VP section 8.3 (MUST when the key carries a kid); apu and apv are optional by RFC 7518 section 4.6.1.2 and not
              set; no typ, no cty.
         [L5] state only when the request carried one: VP section 5.3; else only vp_token. */
    const ANSWER_REASONS = Object.freeze([
      'warf',   /* thrown on the way */
      'praesentation-fremd',   /* not built by buildPresentation for exactly this checked request */
      'schluessel-der-stelle',   /* no fitting key in client_metadata.jwks [L2] */
      'enc-nicht-unterstuetzt',   /* the place names neither A256GCM nor A128GCM [L3] */
    ]);
    const ENC_BITS = Object.freeze({ A256GCM: 256, A128GCM: 128 });
    async function encryptAnswerRaw(presentation, checked) {
      const no = (grund) => ({ gueltig: false, grund });
      if (!presentation || typeof presentation !== 'object' || requestOfPresentation.get(presentation) !== checked || !checked) return no('praesentation-fremd');
      const cm = checked.clientMetadata;
      const keys = (cm && cm.jwks && Array.isArray(cm.jwks.keys)) ? cm.jwks.keys : [];
      /* [L2] VP section 8.3: the first fitting key; use enc only when use is there; alg must be there; public (no d). */
      const key = keys.find((k) => isObject(k) && k.kty === 'EC' && k.crv === 'P-256' && k.alg === 'ECDH-ES'
        && (!has(k, 'use') || k.use === 'enc') && typeof k.x === 'string' && typeof k.y === 'string' && !has(k, 'd'));
      if (!key) return no('schluessel-der-stelle');
      /* [L3] VP section 5.1: without a statement A128GCM; A256GCM first (HAIP, SHOULD). Read 2026-10-18. */
      let enc = 'A128GCM';
      if (cm && has(cm, 'encrypted_response_enc_values_supported')) {
        const values = cm.encrypted_response_enc_values_supported;
        if (!Array.isArray(values)) return no('enc-nicht-unterstuetzt');
        if (values.includes('A256GCM')) enc = 'A256GCM';
        else if (values.includes('A128GCM')) enc = 'A128GCM';
        else return no('enc-nicht-unterstuetzt');
      }
      const bits = own(ENC_BITS, enc);
      /* [L5] VP section 5.3: state only when the request carried one. */
      const content = { vp_token: presentation.vpToken };
      if (typeof checked.state === 'string') content.state = checked.state;
      const recipient = await host.webCrypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: key.x, y: key.y },
        { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      /* The ephemeral pair cannot be extracted; the public part can still be exported (WebCrypto), the private one never. */
      const ephemeral = await host.webCrypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
      const publicPart = await host.webCrypto.subtle.exportKey('jwk', ephemeral.publicKey);
      /* [L1] HAIP section 5, [L4] VP section 8.3: the header, kid MUST when the key carries one. */
      const header = { alg: 'ECDH-ES', enc, epk: { kty: publicPart.kty, crv: publicPart.crv, x: publicPart.x, y: publicPart.y } };
      if (typeof key.kid === 'string' && key.kid) header.kid = key.kid;
      const headerBase64url = host.base64urlFromBytes(new host.Utf8Encoder().encode(host.Json.stringify(header)));
      let z = null, cek = null, cekKey;
      try {
        z = new Uint8Array(await host.webCrypto.subtle.deriveBits({ name: 'ECDH', public: recipient }, ephemeral.privateKey, 256));
        /* Concat KDF (RFC 7518 section 4.6.2): AlgorithmID = enc with ECDH-ES direct; apu and apv empty, optional by RFC 7518 section 4.6.1.2 [L4]. */
        cek = await host.deriveContentKey(z, enc, new Uint8Array(0), new Uint8Array(0), bits);
        cekKey = await host.webCrypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
      } finally { if (z) z.fill(0); if (cek) cek.fill(0); }
      const iv = host.webCrypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await host.webCrypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: new host.Utf8Encoder().encode(headerBase64url), tagLength: 128 }, cekKey,
        new host.Utf8Encoder().encode(host.Json.stringify(content))));
      const jwe = [headerBase64url, '', host.base64urlFromBytes(iv),
        host.base64urlFromBytes(ct.subarray(0, ct.length - 16)), host.base64urlFromBytes(ct.subarray(ct.length - 16))].join('.');
      return { gueltig: true, grund: null, jwe, responseUri: checked.responseUri, enc };
    }

    /* The answer to the place: { gueltig: true, jwe, responseUri, enc } or { gueltig: false, grund } with one of ANSWER_REASONS. Never throws. */
    async function encryptAnswer(presentation, checked) {
      try {
        const r = await encryptAnswerRaw(presentation, checked);
        if (r && (r.gueltig === true || ANSWER_REASONS.includes(r.grund))) return r;
        return { gueltig: false, grund: 'warf' };
      } catch (_) {
        return { gueltig: false, grund: 'warf' };
      }
    }

    return Object.freeze({
      'openid4vp.check-request': checkRequest,
      'openid4vp.build-presentation': buildPresentation,
      'openid4vp.encrypt-response': encryptAnswer,
      'openid4vp.bind-client-id': bindClientId,
      'openid4vp.request-reasons': () => REQUEST_REASONS,
      'openid4vp.presentation-reasons': () => PRESENTATION_REASONS,
      'openid4vp.response-reasons': () => ANSWER_REASONS,
      'openid4vp.registration-most-seconds': () => REGISTRATION_MOST_SECONDS,
    });
  }

  return Object.freeze({ connect });
}
