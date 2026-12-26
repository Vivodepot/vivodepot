/* The list of currency codes that the maintenance agency of ISO 4217 publishes as XML (list-one.xml; U2-ADR-480). Only the date of publication and the codes
   are read, no names. Whether the file is the expected one (size, checksum, date) is checked by the kernel, not here.
   Probe: tests/iso4217-selbst-laden.test.js. Rules for these files: tools/lib/format-code.js.

   Standard: ISO 4217, List One (XML) of the maintenance agency; the edition is named by the module */
function format_currency_list(kernel) {
  'use strict';
  /* { published, codes } in the order of the file, each code once; null when the text is no such list. */
  function read(text) {
    const head = /<ISO_4217\s+Pblshd="(\d{4}-\d{2}-\d{2})"\s*>/.exec(String(text || ''));
    if (!head) return null;
    const codes = new Set(), each = /<Ccy>\s*([A-Z]{3})\s*<\/Ccy>/g;
    let m;
    while ((m = each.exec(text))) codes.add(m[1]);
    return { published: head[1], codes: Array.from(codes) };
  }

  return Object.freeze({ internal: Object.freeze({ 'currency-list.read': Object.freeze({ read }) }) });
}
