/* The studio hands out who asks (the institution and its contact person) as one contact card: vCard 4.0 (RFC 6350). This file knows the standard; the
   studio lays out what goes in and saves what comes out.
   Probes: tests/studio-vorlage-pdf-und-questionnaire.test.js, tests/studio-ausgabewege-standard-pdf.test.js.
   Rules for these files: tools/lib/source-files.js.

   Standard: RFC 6350 (vCard 4.0) */
function source_contact_card() {
  'use strict';
  const KIND = Object.freeze({ mime: 'text/vcard', suffix: '.vcf' });
  const NL = '\r\n';
  /* Moved as it was: a semicolon goes out as it is. RFC 6350 (section 3.4) asks for a backslash in front of it. */
  const escaped = (value) => String(value == null ? '' : value).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,');

  /* request: { name, organisation, role, phone, email, address: { street, city, code, country }, note }. A detail that is not there has no line. */
  function build(request) {
    const a = request.address || {};
    const lines = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:' + escaped(request.name)];
    if (request.organisation) lines.push('ORG:' + escaped(request.organisation));
    if (request.role) lines.push('TITLE:' + escaped(request.role));
    if (request.phone) lines.push('TEL;TYPE=work:' + escaped(request.phone));
    if (request.email) lines.push('EMAIL;TYPE=work:' + escaped(request.email));
    if (a.street || a.code || a.city || a.country) lines.push('ADR;TYPE=work:;;' + [escaped(a.street), escaped(a.city), '', escaped(a.code), escaped(a.country)].join(';'));
    lines.push('NOTE:' + escaped(request.note), 'END:VCARD');
    return lines.join(NL) + NL;
  }
  return Object.freeze({ kind: () => KIND, build });
}
