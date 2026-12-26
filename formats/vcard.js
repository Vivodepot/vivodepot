/* vCard: writes version 4.0 (RFC 6350) for files and version 3.0 (RFC 2426) for the emergency QR code, and reads both.
   One pure function. It receives the frozen `kernel` object and returns tables of functions; it never sees the depot.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   Standard: RFC 6350 (vCard 4.0)
   Standard: RFC 2426 (vCard 3.0) */
function format_vcard(kernel) {
  'use strict';
  const MAX_CARDS = 1000;
  const NL = '\r\n';
  /* The properties that a format module may name as the target of a single field; list rows use the ones without parts. */
  const TARGETS = Object.freeze(['fn', 'n.family', 'n.given', 'org', 'title', 'role', 'tel', 'email', 'url', 'note']);
  const ROW = Object.freeze(['fn', 'org', 'title', 'role', 'tel', 'email', 'url', 'note']);

  function escapeText(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  }
  function unescapeText(s) {
    return String(s == null ? '' : s).replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
  }
  const trimmed = (v) => (v == null ? '' : String(v)).trim();

  /* What the kernel hands over is a list of { target, part, value, label }: the mapping table of the module says which property a detail goes to. */
  function valuesOf(source, property, part) {
    return source.details.filter((d) => d.target === property && (!part || d.part === part)).map((d) => d.value);
  }
  function first(source, property) { return valuesOf(source, property)[0] || ''; }
  function nameParts(source) { return { family: valuesOf(source, 'N', 'family-names').join(' '), given: valuesOf(source, 'N', 'given-names').join(' ') }; }
  /* ADR is section 6.3.1. Separate parts stand in their components. A line that the person wrote stays as it is, in street or locality;
     nothing is split that nobody split. */
  function addressOf(source) {
    const parts = (part) => valuesOf(source, 'ADR', part).join(' ');
    return { street: parts('street-address'), locality: parts('locality'), code: parts('postal-code') };
  }
  function addressLine(source) {
    const a = addressOf(source);
    if (!a.street && !a.locality && !a.code) return '';
    return 'ADR;TYPE=home:;;' + escapeText(a.street) + ';' + escapeText(a.locality) + ';;' + escapeText(a.code) + ';';
  }

  /* The one place that builds a 4.0 card. `card` has the properties in lower case, `n` as { family, given }; the address comes
     only from `person`, as the kernel handed it over. FN is mandatory (section 6.2.1): without it there is no card (null), a name is never made up. N holds only what the
     person entered separately. */
  function card4(card, person) {
    const fn = card.fn == null ? '' : String(card.fn);
    if (!fn.trim()) return null;
    const lines = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:' + escapeText(fn)];
    const addLine = (property, value) => { if (trimmed(value)) lines.push(property + ':' + escapeText(value)); };
    addLine('TEL;TYPE=voice', card.tel);
    addLine('EMAIL', card.email);
    const n = (card.n && typeof card.n === 'object') ? card.n : {};
    const family = typeof n.family === 'string' ? n.family.trim() : '', given = typeof n.given === 'string' ? n.given.trim() : '';
    if (family || given) lines.push('N:' + escapeText(family) + ';' + escapeText(given) + ';;;');
    const address = person ? addressLine(person) : '';
    if (address) lines.push(address);
    addLine('ORG', card.org);
    addLine('TITLE', card.title);
    addLine('ROLE', card.role);
    addLine('URL', card.url);
    addLine('NOTE', card.note);
    lines.push('END:VCARD');
    return lines.join(NL);
  }
  function fileOf(cards) {
    const present = cards.filter((c) => typeof c === 'string' && c);
    return present.length ? present.join(NL) + NL : '';
  }

  /* The own identity as one card. The details come filtered from the kernel, by the property that the mapping table gives them to. */
  function writeIdentity(identity) {
    const lines = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:' + escapeText(identity.fullName)];
    const { family, given } = nameParts(identity), tel = first(identity, 'TEL'), email = first(identity, 'EMAIL'), day = first(identity, 'BDAY');
    if (family || given) lines.push('N:' + escapeText(family) + ';' + escapeText(given) + ';;;');
    if (tel) lines.push('TEL;TYPE=voice:' + escapeText(tel));
    if (email) lines.push('EMAIL:' + escapeText(email));
    const address = addressLine(identity);
    if (address) lines.push(address);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) lines.push('BDAY:' + day.replace(/-/g, ''));
    lines.push('END:VCARD');
    return lines.join(NL) + NL;
  }
  /* The contacts of the depot, one card each; the relation goes into NOTE. */
  function writePeople(people) {
    return fileOf(people.map((person) => card4({ fn: first(person, 'FN'), tel: first(person, 'TEL'), email: first(person, 'EMAIL'), n: nameParts(person),
      note: first(person, 'NOTE') }, person)));
  }
  /* The same details for the PDF, one row each; the address is one row. */
  function peopleForPdf(people) {
    return people.map((person) => {
      const a = addressOf(person), rows = [];
      const put = (property, value) => { if (value) rows.push({ label: person.details.find((d) => d.target === property).label, value: String(value) }); };
      put('TEL', first(person, 'TEL')); put('EMAIL', first(person, 'EMAIL'));
      put('ADR', kernel.listedAsData([a.street, kernel.townLine(a.code, a.locality)].filter(Boolean)));
      put('NOTE', first(person, 'NOTE'));
      return { title: String(first(person, 'FN')), rows };
    });
  }

  /* The entries of a list that carry a number; a contact without one cannot be called. */
  function callable(list) { return (list ? list.entries : []).filter((c) => first(c, 'TEL')); }
  /* The emergency contacts for the QR code: one card 3.0, compact, with the numbers as item1.TEL and the names as X-ABLabel.
     No note and nothing about health. Without a contact there is no text. */
  function writeEmergencyCard({ emergency }) {
    const contacts = callable(emergency);
    if (!contacts.length) return '';
    const { family, given } = nameParts(emergency);
    const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + escapeText(emergency.title), 'N:' + escapeText(family) + ';' + escapeText(given) + ';;;'];
    contacts.forEach((c, i) => {
      const group = 'item' + (i + 1), name = first(c, 'FN');
      lines.push(group + '.TEL;TYPE=CELL:' + escapeText(first(c, 'TEL')));
      if (name) lines.push(group + '.X-ABLabel:' + escapeText(name));
    });
    lines.push('END:VCARD');
    return lines.join(NL) + NL;
  }
  /* The same contacts as a 4.0 file; without a name the number stands as FN. */
  function writeEmergencyFile({ emergency }) {
    return fileOf(callable(emergency).map((c) => card4({ fn: first(c, 'FN') || first(c, 'TEL'), tel: first(c, 'TEL') })));
  }

  /* The writer `vcard@4` for format modules: the single fields give one card, each list row gives one card. A card without FN is
     reported in `context.unmapped`. */
  function write(value, context) {
    const values = (value && typeof value === 'object') ? value : {};
    const cards = [], single = {};
    const targets = Object.keys(values);
    const put = (card, target) => { const c = card4(card); if (c) cards.push(c); else context.unmapped(target, 'vcard-ohne-fn'); };
    for (const target of targets) if (!Array.isArray(values[target])) single[target] = values[target];
    if (Object.keys(single).length) put(single, 'fn');
    for (const target of targets) if (Array.isArray(values[target])) for (const row of values[target]) put(row || {}, target);
    return fileOf(cards);
  }

  function linesOf(text) {
    return String(text == null ? '' : text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  }
  /* The cards of a file with the few properties that the import uses. The last property of a kind counts; a card without END is dropped. */
  function simpleCards(text) {
    const cards = [];
    let current = null;
    for (const line of linesOf(text)) {
      const bare = line.trim();
      if (/^BEGIN:VCARD$/i.test(bare)) { current = { adr: [] }; continue; }
      if (/^END:VCARD$/i.test(bare)) { if (current) cards.push(current); current = null; continue; }
      const colon = line.indexOf(':');
      if (!current || colon < 0) continue;
      const property = line.slice(0, colon).split(';')[0].toUpperCase();
      const value = line.slice(colon + 1);
      if (property === 'FN') current.fn = unescapeText(value);
      else if (property === 'N') { const parts = value.split(';'); current.nachname = unescapeText(parts[0] || ''); current.vorname = unescapeText(parts[1] || ''); }
      else if (property === 'TEL') current.tel = unescapeText(value);
      else if (property === 'EMAIL') current.email = unescapeText(value);
      else if (property === 'ADR') current.adr = value.split(';').map(unescapeText);
      else if (property === 'BDAY') current.bday = value.trim();
      else if (property === 'NOTE') current.note = unescapeText(value);
    }
    return cards;
  }

  /* Splits a structured value (section 3.3) at each semicolon that is not escaped. */
  function components(value) {
    const parts = [];
    let current = '';
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '\\' && i + 1 < value.length) { current += value[i] + value[i + 1]; i++; continue; }
      if (value[i] === ';') { parts.push(current); current = ''; continue; }
      current += value[i];
    }
    parts.push(current);
    return parts;
  }
  /* The reader `vcard@4`: all cards as { karte: [...] }, and the properties of the first card on top. Only fixed keys; the first
     property of a kind counts; a group prefix (item1.TEL) is dropped; a card without FN is no card. */
  function read(text) {
    const cards = [];
    let current = null;
    for (const line of linesOf(text)) {
      if (cards.length >= MAX_CARDS) break;
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const property = line.slice(0, colon).split(';')[0].split('.').pop().trim().toUpperCase();
      const value = line.slice(colon + 1);
      const isCard = value.trim().toUpperCase() === 'VCARD';
      if (property === 'BEGIN') { current = isCard ? {} : null; continue; }
      if (property === 'END') {
        if (current && isCard) { if (typeof current.fn === 'string') cards.push(current); current = null; }
        continue;
      }
      const key = property.toLowerCase();
      if (!current || (key !== 'n' && !ROW.includes(key)) || current[key] !== undefined) continue;
      if (key === 'n') { const parts = components(value); current.n = { family: unescapeText(parts[0]), given: unescapeText(parts[1]) }; }
      else current[key] = unescapeText(key === 'org' ? components(value)[0] : value);
    }
    if (!cards.length) return null;
    const result = { karte: cards };
    for (const key of ['fn', 'n', 'org', 'title', 'role', 'tel', 'email', 'url', 'note']) if (cards[0][key] !== undefined) result[key] = cards[0][key];
    return result;
  }

  /* A date as YYYYMMDD or YYYY-MM-DD, in the form YYYY-MM-DD. */
  function isoDate(value) {
    const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(value.trim());
    return m ? m[1] + '-' + m[2] + '-' + m[3] : value.trim();
  }
  /* One card as a proposal for the own identity. Which field takes a property is said by the mapping table `vcard` of the format module, the
     first row of a property counts. With a postal code of its own (component 6) code and city go into separate fields, otherwise the locality
     goes into the last field for it, the one for the undivided line; the street component holds street and number and stays one line. */
  function parseIdentity(text) {
    const cards = simpleCards(text);
    if (cards.length > 1) return { rejected: 'several-cards' };
    const area = kernel.area('vcard');
    const card = cards[0];
    if (!card || !area) return { felder: [] };
    const felder = [];
    const fieldsFor = (property, part) => kernel.fields('vcard', property, part);
    const put = (feldId, value) => { if (feldId && trimmed(value)) felder.push({ sektorId: area, feldId, wert: trimmed(value) }); };
    put(fieldsFor('N', 'given-names')[0], card.vorname); put(fieldsFor('N', 'family-names')[0], card.nachname);
    put(fieldsFor('TEL')[0], card.tel); put(fieldsFor('EMAIL')[0], card.email);
    put(fieldsFor('ADR', 'street-address')[0], card.adr[2]);
    const locality = fieldsFor('ADR', 'locality');
    if (trimmed(card.adr[5])) { put(fieldsFor('ADR', 'postal-code')[0], card.adr[5]); put(locality[0], card.adr[3]); } else put(locality[locality.length - 1], card.adr[3]);
    /* The rules of the field decide whether the date is plausible. */
    const day = fieldsFor('BDAY')[0];
    if (card.bday && day) put(day, kernel.calendarDate(isoDate(card.bday), day, area));
    return { felder };
  }
  /* All cards as entries of a list; a card without FN keeps its name from N, without any name it is skipped. The parts of N are taken as they
     come. `settings.fields` of the format module says which key of an entry takes which part of the card. */
  function parsePeople(text, settings) {
    const eintraege = [];
    for (const card of simpleCards(text)) {
      const name = trimmed(card.fn) || [card.vorname, card.nachname].map(trimmed).filter(Boolean).join(' ');
      if (!name) continue;
      const entry = {};
      const put = (part, value) => { const key = settings.fields[part]; if (key && value) entry[key] = value; };
      put('name', name); put('phone', card.tel); put('email', card.email); put('family', card.nachname); put('given', card.vorname);
      const line = kernel.listedAsData([trimmed(card.adr[2]), kernel.townLine(trimmed(card.adr[5]), trimmed(card.adr[3]))].filter(Boolean));
      put('address', line); put('note', card.note);
      eintraege.push(entry);
    }
    return { listen: [{ sektorId: settings.sektor, feldId: settings.ziel, eintraege }] };
  }

  return Object.freeze({
    mechanics: Object.freeze({
      'vcard-identitaet.baue@1': Object.freeze({ input: 'area', write: writeIdentity }),
      'vcard-identitaet.parse@1': Object.freeze({ parse: parseIdentity }),
      'vcard-menschen.baue@1': Object.freeze({ input: 'area', write: writePeople }),
      'vcard-menschen.pdf@1': Object.freeze({ input: 'area', pdf: peopleForPdf }),
      'vcard-menschen.erkennen@1': Object.freeze({ detect: (text) => /^BEGIN:VCARD\s*$/im.test(String(text == null ? '' : text)) }),
    }),
    internal: Object.freeze({
      'emergency-contacts.qr': Object.freeze({ input: 'lists', write: writeEmergencyCard }),
      'emergency-contacts.file': Object.freeze({ input: 'lists', write: writeEmergencyFile }),
    }),
    parts: Object.freeze({
      'vcard-karten.parse@1': Object.freeze({ needs: Object.freeze(['sektor', 'ziel', 'fields']), parse: parsePeople }),
    }),
    readers: Object.freeze({
      /* The first card as a flat object; for one card this is enough to be described by a module. */
      'vcard-erste@1': Object.freeze({ earlierIds: Object.freeze(['vcard-erste']), read: (text) => simpleCards(text)[0] || null }),
      'vcard@4': Object.freeze({ read }),
    }),
    writers: Object.freeze({
      'vcard@4': Object.freeze({
        mime: 'text/vcard', extension: 'vcf', write,
        channel: Object.freeze({ prefix: 'vcard', nameReason: 'listenziel', targets: TARGETS, row: ROW,
          rowNeeds: Object.freeze({ key: 'fn', reason: 'ohne-fn' }) }),
      }),
    }),
  });
}
