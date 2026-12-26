/* The text that fits a number. Languages differ in how many forms they have: German two, Polish three, Arabic six. The application has two texts, one for
   exactly 1 and one for every other number. A language module that needs more forms writes them into the second text as an ICU plural message:

     {n, plural, two {…} few {…} many {…} other {…}}      the forms are zero, one, two, few, many, other, or =5 for one exact number

   Which form a number takes comes from `category`, the plural rule of the language (CLDR), which the application passes in; without it, or when the text
   names no such form, the form `other` counts. The text for 1 stays the text for exactly 1: it may carry the word "one". Where it is missing, 1 is read from the second text. Placeholders stay as they are,
   the application fills them afterwards. A text that is no plural message is returned unchanged.
   `groups` takes the digits of a whole number apart into the groups of a language: 1 234 567 in German, 12 34 567 in India. How long a group is comes from
   `integerParts`, the number format of the browser (CLDR), which the application passes in: it takes a list of languages and a count of digits. A language
   whose tag is none is passed over. The sign between the groups stands in the language module.
   Probe: tests/text-for-number.test.js. Rules for these files: tools/lib/source-files.js.

   Standard: Unicode CLDR plural rules (UTS #35, part 3), ICU MessageFormat, argument type plural; UTS #35, part 3, digit grouping */
function source_text_for_number() {
  'use strict';
  /* The forms of a plural message, or null when the text is none or cannot be read. */
  function forms(text) {
    const head = /^\s*\{\s*\w+\s*,\s*plural\s*,/.exec(text);
    if (!head) return null;
    const found = new Map(), selector = /\s*(=\d+|zero|one|two|few|many|other)\s*\{/y;
    let at = head[0].length;
    for (;;) {
      selector.lastIndex = at;
      const name = selector.exec(text);
      if (!name) break;
      const from = selector.lastIndex;
      let depth = 1; at = from;
      while (at < text.length && depth) { depth += text[at] === '{' ? 1 : text[at] === '}' ? -1 : 0; at += 1; }
      if (depth) return null;
      found.set(name[1], text.slice(from, at - 1));
    }
    return found.has('other') && /^\s*\}\s*$/.test(text.slice(at)) ? found : null;
  }
  function choose(number, one, other, category) {
    const n = Number(number), exactlyOne = n === 1;
    if (exactlyOne && typeof one === 'string') return one;
    const found = typeof other === 'string' ? forms(other) : null;
    if (!found) return other;
    if (found.has(['=', n].join(''))) return found.get(['=', n].join(''));
    let name = 'other';
    try { name = category(n); } catch (e) { name = 'other'; }
    return found.has(name) ? found.get(name) : found.get('other');
  }
  function groups(digits, languages, integerParts) {
    for (let from = 0; from < languages.length; from += 1) {
      let parts; try { parts = integerParts(languages.slice(from), digits.length); } catch (e) { continue; }
      let at = 0;
      return parts.map((part) => digits.slice(at, at += [...part.value].length));
    }
    return [digits];
  }
  return Object.freeze({ choose, groups });
}
