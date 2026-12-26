/* Open Badges 3.0 (1EdTech): recognizes and reads a badge that somebody else issued, in its four forms (sections 5 and 8): JSON-LD,
   VC-JWT, baked into a PNG or into an SVG. It only reads type, title and issuer; the proof is checked by whoever is shown the badge.
   One pure function. It receives the frozen `kernel` object and returns tables of functions; it never sees the depot.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   Standard: 1EdTech Open Badges 3.0 */
function format_open_badges_3(kernel) {
  'use strict';
  const own = (table, key) => (Object.keys(table).includes(key) ? table[key] : undefined);
  const TYPES = Object.freeze(['OpenBadgeCredential', 'AchievementCredential']);
  /* json: section 5.2; jwt: RFC 7519 section 10.3.1. An image travels only with its raw bytes: text would destroy it. */
  const FORMS = Object.freeze({
    json: Object.freeze({ mime: 'application/ld+json', extension: '.json' }),
    jwt: Object.freeze({ mime: 'application/jwt', extension: '.jwt' }),
    png: Object.freeze({ mime: 'image/png', extension: '.png', needsBytes: true }),
    svg: Object.freeze({ mime: 'image/svg+xml', extension: '.svg' }),
  });
  const words = (v) => (typeof v === 'string' ? v.trim() : '');

  function isBadge(credential) {
    const type = credential && credential.type;
    return (Array.isArray(type) ? type : [type]).some((t) => TYPES.includes(t));
  }
  /* The first complete JSON object at the start of `s`. In a PNG the bytes of the checksum and of the next chunks follow the text. */
  function firstObject(s) {
    let depth = 0, quoted = false;
    for (let i = 0; i < s.length; i++) {
      if (quoted) { if (s[i] === '\\') i++; else if (s[i] === '"') quoted = false; continue; }
      if (s[i] === '"') quoted = true;
      else if (s[i] === '{') depth++;
      else if (s[i] === '}' && --depth === 0) return s.slice(0, i + 1);
    }
    return s;
  }
  /* The payload of a compact JWS (RFC 7515 section 7.1) is the credential; data model 1.1 has it under `vc`. */
  function fromJws(s) {
    const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]*/.exec(s.trim());
    const payload = m && kernel.parseJson(kernel.base64UrlText(m[2]));
    return payload && typeof payload === 'object' ? (payload.vc || payload) : null;
  }
  function fromEmbedded(s) {
    const text = s.trim();
    if (text[0] !== '{') return fromJws(text);
    const o = kernel.parseJson(firstObject(text));
    return o && typeof o === 'object' ? o : null;
  }
  /* { form, credential } or null. The chunk of a PNG is uncompressed UTF-8 (section 5.3.1.1), so its text stands in the file as it is. The first byte
     of a PNG (89) is no UTF-8: the decoder writes the replacement character U+FFFD for it. */
  function read(value) {
    const text = String(value == null ? '' : value);
    let form = 'json', credential = null;
    if (/^�PNG\r\n/.test(text)) {
      form = 'png';
      const start = text.indexOf('openbadgecredential\u0000');
      if (start < 0) return null;
      const rest = text.slice(start + 20);
      const head = /^\u0000\u0000[^\u0000]*\u0000[^\u0000]*\u0000/.exec(rest);
      if (!head) return null;
      credential = fromEmbedded(rest.slice(head[0].length));
    } else if (/<openbadges:credential\b/.test(text)) {
      form = 'svg';
      const element = /<openbadges:credential\b([^>]*?)(?:\/>|>([\s\S]*?)<\/openbadges:credential>)/.exec(text);
      if (!element) return null;
      const verify = /\bverify\s*=\s*"([^"]+)"/.exec(element[1]);
      credential = verify ? fromJws(verify[1])
        : fromEmbedded(String(element[2] || '').trim().replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, ''));
    } else if (/^\s*[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*\s*$/.test(text)) {
      form = 'jwt';
      credential = fromJws(text);
    } else credential = kernel.parseJson(text);
    return isBadge(credential) ? { form, credential } : null;
  }

  function titleOf(credential) {
    const subject = credential.credentialSubject;
    const achievement = subject && !Array.isArray(subject) && subject.achievement;
    return words(credential.name) || words(achievement && achievement.name);
  }
  function issuerOf(credential) {
    return credential.issuer && typeof credential.issuer === 'object' ? words(credential.issuer.name) : '';
  }
  /* "Take over the values": one readable entry in the field that the format module names. */
  function parse(text) {
    const badge = read(text);
    if (!badge) return null;
    const title = titleOf(badge.credential), issuer = issuerOf(badge.credential);
    const target = kernel.settings('bildungsnachweis');
    return { felder: title ? [{ sektorId: target.sektor, feldId: target.feld, wert: issuer ? title + ' (' + issuer + ')' : title }] : [] };
  }
  function original(text) {
    const badge = read(text);
    if (!badge) return null;
    const form = own(FORMS, badge.form);
    return { mime: form.mime, extension: form.extension, needsBytes: form.needsBytes === true, title: titleOf(badge.credential),
      issuer: issuerOf(badge.credential), content: badge.credential };
  }

  return Object.freeze({
    mechanics: Object.freeze({
      'openbadges-3-extern.erkennen@1': Object.freeze({ detect: (text) => read(text) !== null }),
      'openbadges-3-extern.parse@1': Object.freeze({ parse }),
    }),
    internal: Object.freeze({ 'open-badge.original': Object.freeze({ original }) }),
  });
}
