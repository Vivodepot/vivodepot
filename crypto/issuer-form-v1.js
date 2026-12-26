/* issuer-form-v1.js: the ten lines of the details of an issuer request, version 1 (U2-ADR-498, addendum 2026-12-23). Owner: crypto.

   Eigenes Format: issuer request, version 1

   Only for checking requests that were made with version 1. No application gets this file, and nothing new is written with it; the present version is
   in the studio, block HERAUSGEBER_FORM. The rules are frozen with this file and do not follow the present ones: the lines are signed, one byte of
   difference would make every earlier request invalid. Moved from that block, only the refusal of a field of version 2 is new.

   The fields of the last two lines belong to a jurisdiction and stand in tools/issuer-form-v1-fields.json: the field, its form, and the fixed line when
   the request does not name it. That table is frozen in the same way; the loader takes it only with its checksum.

   detailLines(file, optional)   { lines } or { field, reason }; it refuses, it never cleans a value */
function source_issuer_form_v1() {
  'use strict';

  const TYPE = /^institution\/[a-z0-9]+(-[a-z0-9]+)*-[a-z]{2,8}$/;
  const MOST_TYPE = 12 + 6 * 200 + 1 + 8;
  const LENGTHS = Object.freeze([['name', 2, 200], ['land', 1, 200], ['rechtsform', 1, 120], ['strasse', 1, 200], ['plz', 1, 20], ['ort', 1, 200]]);

  const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
  const refused = (field, reason) => Object.freeze({ field, reason });
  function textReason(value) {
    if (typeof value !== 'string' || value.length === 0) return 'leer';
    if (/[\u000a\u000d\u0085\u2028\u2029]/.test(value)) return 'zeilenvorschub';
    if (/[\u0000-\u001f\u007f-\u009f]/.test(value)) return 'steuerzeichen';
    if (value !== value.trim()) return 'randleerraum';
    if (value !== value.normalize('NFC')) return 'nicht-nfc';
    if (/[<>]/.test(value)) return 'spitze-klammer';
    return null;
  }

  function detailLines(file, optional) {
    if (!isObject(file) || !isObject(file.herausgeberin)) return refused('herausgeberin', 'leer');
    const details = file.herausgeberin, type = file.anbieterTyp;
    if (typeof type !== 'string' || type.length === 0) return refused('anbieterTyp', 'leer');
    if (type.length > MOST_TYPE || !TYPE.test(type)) return refused('anbieterTyp', 'form');
    if (details.taxId !== undefined) return refused('herausgeberin.taxId', 'fassung');
    const lines = ['vivodepot-herausgeber-angaben/1', type];
    for (const [field, least, most] of LENGTHS) {
      const value = details[field], reason = textReason(value);
      if (reason) return refused('herausgeberin.' + field, reason);
      const length = Array.from(value).length;
      if (length < least || length > most) return refused('herausgeberin.' + field, 'laenge');
      lines.push(value);
    }
    for (const [field, form, fixed] of optional) {
      const value = details[field];
      if (value !== undefined && (typeof value !== 'string' || !form.test(value))) return refused('herausgeberin.' + field, 'form');
      lines.push(value === undefined ? fixed : value);
    }
    return Object.freeze({ lines: lines.join('\n') });
  }

  return Object.freeze({ detailLines });
}
