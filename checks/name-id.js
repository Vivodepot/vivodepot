/* name-id.js: makes an identifier from a name in any script (U2-ADR-409, addendum 2026-12-24).

   An identifier consists of a to z, digits and one separator. The short form drops every other sign: enough for a Latin name, nothing is left of a Greek
   or an Arabic one. The full form writes each letter, mark and digit outside a to z and 0 to 9 as `u` and its Unicode number, between separators:
   a Greek omega with a letter a behind it is `u3c9_a`. For a name of a to z, digits and signs that are neither letter nor digit both forms are the same.
   Nothing is shortened here; an identifier above the limit is refused by the one who asks.

   `letters(text)` comes from the application: small letters, with the umlauts written out as its language frame says.

   plain(name, letters)                 the short form, '' when nothing is left
   full(name, letters)                  the full form
   latin(name, letters)                 the full form with '-', in which a Latin letter counts as the letter without its accent, and one that has no such
                                        letter as a separator: for a Latin name the identifier that offices and templates always had
   tooLong(id)                          true when the identifier is longer than a field may carry
   numbered(id)                         true when it holds a Unicode number, so that a Latin name could have written the same signs
   sameName(a, b)                       true when two names are the same, whatever the case and the composition of the accents
   uncertain(id, a, b, letters)         true when `id` alone does not say that the names a and b mean the same: it holds a Unicode number, it is the short
                                        form of neither name, or a name leaves signs out of its short form
   startsLike(text, word, alike)        true when the text begins with `word` or with signs that look like it: case, accents, spaces and hyphens do not count, and
                                        a letter outside a to z counts as a letter of `word` when `alike` names it for that one ({ letter: signs that look like it }).
                                        For a letter that `alike` does not name, any letter outside a to z counts
   free(id, taken)                      `id`, or the first of id_2, id_3 … for which taken(…) is false
   assign(entries, letters, word)       the identifiers of one list of { name, given }: each name keeps the short form, `given` or `word`; of several with
                                        the same one the first keeps it, the others get the full form, then a number

   Standard: The Unicode Standard, code points and general categories; normalisation form NFC (UAX #15); letters that
   look alike: Unicode Technical Standard #39, confusables, from the module that the caller hands over */
function source_name_id() {
  'use strict';
  const MOST = 2000, SPACE = '_', DASH = '-', OTHER = /[^a-z0-9]+/g, PLAIN = /^[a-z0-9]$/, SIGN = /^[\p{L}\p{N}\p{M}]$/u;
  /* normalize() without an argument is NFC (ECMA-262). */
  const composed = (text) => String(text === null || text === undefined ? '' : text).normalize();
  const trimmed = (text, sign) => text.split(sign).filter(Boolean).join(sign);
  const number = (sign) => ['u', sign.codePointAt(0).toString(16)].join('');

  function plain(name, letters) { return trimmed(letters(name).replace(OTHER, SPACE), SPACE); }
  function spelled(name, letters, separator, base) {
    const signs = Array.from(composed(letters(composed(name))), (sign) => {
      if (PLAIN.test(sign)) return sign;
      const known = base(sign);
      if (known) return known;
      return SIGN.test(sign) ? [separator, number(sign), separator].join('') : separator;
    });
    return trimmed(signs.join(''), separator);
  }
  const bare = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  function full(name, letters) { return spelled(name, letters, SPACE, () => ''); }
  function latin(name, letters) {
    return spelled(name, letters, DASH, (sign) => {
      const base = bare(sign);
      if (/[a-z0-9]/.test(base)) return base.replace(OTHER, DASH);
      return /\p{Script=Latin}/u.test(sign) ? DASH : '';
    });
  }
  function tooLong(key) { return String(key).length > MOST; }
  function numbered(key) { return /(^|[_-])u[0-9a-f]{2,6}(?=$|[_-])/.test(String(key)); }
  function sameName(a, b) { return composed(composed(a).toLowerCase()).trim() === composed(composed(b).toLowerCase()).trim(); }
  function uncertain(key, a, b, letters) {
    return numbered(key) || ![a, b].some((name) => plain(name, letters) === key) || [a, b].some((name) => !plain(name, letters) || plain(name, letters) !== full(name, letters));
  }
  function startsLike(text, word, alike) {
    const like = (sign, letter) => (alike && alike[letter] ? alike[letter].includes(sign) : !PLAIN.test(sign));
    const signs = Array.from(bare(composed(text)).toLowerCase()).filter((sign) => SIGN.test(sign) && !/\p{M}/u.test(sign));
    return Array.from(word).every((sign, i) => !!signs[i] && (signs[i] === sign || like(signs[i], sign)));
  }
  function free(key, taken) {
    if (!taken(key)) return key;
    for (let n = 2; ; n += 1) { const next = [key, n].join(SPACE); if (!taken(next)) return next; }
  }
  function assign(entries, letters, word) {
    const natural = entries.map((e) => e.given || plain(e.name, letters) || word);
    const used = new Set(natural), seen = new Set();
    return entries.map((e, i) => {
      if (!seen.has(natural[i])) { seen.add(natural[i]); return natural[i]; }
      const key = free(full(e.name, letters) || word, (x) => used.has(x));
      used.add(key);
      return key;
    });
  }
  return Object.freeze({ plain, full, latin, tooLong, numbered, sameName, uncertain, startsLike, free, assign });
}
