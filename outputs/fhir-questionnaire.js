/* The studio hands out a template, a draft, an assistant and a sheet for relatives as Questionnaire, and an answer as QuestionnaireResponse: HL7 FHIR
   R4 (4.0.1, https://hl7.org/fhir/R4/questionnaire.html and questionnaireresponse.html, CC0). This file knows the standard; the studio lays out what
   goes in and saves what comes out. Every function gets what it needs in the call and returns a new object.
   Probes: tests/studio-vorlage-pdf-und-questionnaire.test.js, tests/studio-ausgabewege-questionnaire.test.js, tests/studio-antwort-speichern.test.js.
   Rules for these files: tools/lib/source-files.js.

   Standard: HL7 FHIR R4 (4.0.1), Questionnaire and QuestionnaireResponse */
function source_fhir_questionnaire() {
  'use strict';
  const KIND = Object.freeze({ mime: 'application/fhir+json', suffix: '-questionnaire.json' });
  const FIELD_KINDS = Object.freeze({ text: 'string', textarea: 'text', zahl: 'decimal', datum: 'date', jaNein: 'boolean',
    auswahl: 'choice', mehrfachauswahl: 'choice', ref: 'reference', refMehrfach: 'reference' });
  /* The steps of an assistant know two more names for the same kinds. */
  const STEP_KINDS = Object.freeze({ text: 'string', textarea: 'text', langtext: 'text', zahl: 'decimal', datum: 'date', jaNein: 'boolean', janein: 'boolean',
    auswahl: 'choice', mehrfachauswahl: 'choice' });
  const list = (value) => (Array.isArray(value) ? value : []);
  const own = (table, key) => (Object.keys(table).includes(key) ? table[key] : undefined);
  const table = (value) => value || {};

  function options(field) {
    return list(field.codeWerte).map((c) => ({
      valueCoding: Object.assign(field.codeSystem ? { system: String(field.codeSystem) } : {}, { code: String(c.code), display: String(c.anzeige) }) }));
  }
  /* One field. Its hint stands below it as a display item. A reference to an outside address is fixed: a display item with the address, a text that
     the person reads (`labelled` of the request joins name and address as the language does). */
  function item(field, linkId, request) {
    const hint = String(field.hilfetext || '').trim();
    if (field.feldtyp === 'verweis') return { linkId, text: field.ziel ? request.labelled(String(field.feldname), String(field.ziel)) : String(field.feldname), type: 'display' };
    let made;
    if (field.feldtyp === 'liste') {
      const inner = list(field.unterFelder), ids = request.linkIds(inner);
      made = { linkId, text: String(field.feldname), type: 'group', repeats: true, item: inner.map((f, i) => item(f, linkId + '.' + ids[i], request)) };
    } else {
      made = { linkId, text: String(field.feldname), type: own(FIELD_KINDS, field.feldtyp) || 'string' };
      if (field.feldtyp === 'mehrfachauswahl' || field.feldtyp === 'refMehrfach') made.repeats = true;
      if (made.type === 'choice') made.answerOption = options(field);
    }
    if (field.pflicht === true) made.required = true;
    if (hint) made.item = list(made.item).concat([{ linkId: linkId + '.hint', text: hint, type: 'display' }]);
    return made;
  }
  /* request: { fields, linkIds, labelled, active, id, version, title, date, publisher, copyright }. Neighbouring fields of one group stand in one group item;
     the order of the template stays. */
  function template(request) {
    const ids = request.linkIds(request.fields), items = [];
    let group = null;
    request.fields.forEach((field, i) => {
      const made = item(field, ids[i], request), heading = String(field.gruppe || '').trim();
      if (!heading) { group = null; items.push(made); return; }
      if (!group || group.text !== heading) { group = { linkId: 'group-' + (items.length + 1), text: heading, type: 'group', item: [] }; items.push(group); }
      group.item.push(made);
    });
    const sheet = { resourceType: 'Questionnaire', status: request.active ? 'active' : 'draft' };
    if (request.id) sheet.identifier = [{ value: String(request.id) }];
    if (Number.isInteger(request.version)) sheet.version = String(request.version);
    sheet.title = request.title;
    sheet.date = request.date;
    if (request.publisher) sheet.publisher = String(request.publisher);
    if (request.copyright) sheet.copyright = request.copyright;
    sheet.item = items;
    return sheet;
  }
  function head(module, name, entry, description) {
    const sheet = { resourceType: 'Questionnaire', status: 'draft', identifier: [{ value: String(name) }], title: String(entry.titel || name) };
    if (module.sprache) sheet.language = String(module.sprache);
    if (module.herkunft) sheet.publisher = String(module.herkunft);
    if (description) sheet.description = String(description);
    return sheet;
  }
  /* One sheet per assistant, one item per step. */
  function assistants(module) {
    const all = table(module && module.wizards);
    return Object.keys(all).map((name) => {
      const entry = table(all[name]), sheet = head(module, name, entry, entry.einleitung);
      sheet.item = list(entry.schritte).map((step, i) => {
        const field = table(step && step.feld);
        const made = { linkId: String(field.id || ('step-' + (i + 1))), text: String((step && step.frage) || field.id || ''), type: own(STEP_KINDS, field.typ) || 'string' };
        if (field.pflicht === true) made.required = true;
        return made;
      });
      return sheet;
    });
  }
  /* One sheet per situation, one group per block; an entry only points at a field of the depot. */
  function situations(module) {
    const all = table(module && module.situationen);
    return Object.keys(all).map((name) => {
      const entry = table(all[name]), sheet = head(module, name, entry, entry.einfuehrung);
      sheet.item = list(entry.bloecke).map((block) => {
        const linkId = String(name) + '.' + String(block.id);
        return { linkId, text: String(block.titel || block.id), type: 'group',
          item: list(block.eintraege).map((e, i) => ({ linkId: linkId + '.' + (i + 1), text: String(e.feld), type: 'display', readOnly: true,
            definition: 'urn:vivodepot:feld:' + String(e.quelle) + ':' + String(e.feld) })) };
      });
      return sheet;
    });
  }
  /* One sheet goes out as it is, several as a Bundle (type collection). */
  function file(sheets) {
    return sheets.length === 1 ? sheets[0] : { resourceType: 'Bundle', type: 'collection', entry: sheets.map((sheet) => ({ resource: sheet })) };
  }
  /* The same sheets for the readable version: [{ title, text, lines: [[question, what belongs to it]] }]. `inOneLine` joins entries
     to an enumeration in the language of the surface. */
  function outline(sheets, inOneLine) {
    return sheets.map((sheet) => ({ title: sheet.title, text: sheet.description || '',
      lines: list(sheet.item).map((i) => [i.text, i.type === 'group' ? inOneLine(list(i.item).map((inner) => inner.text)) : '']) }));
  }
  /* request: { complete, reference, sender, entries: [{ id, label, value }] }. An empty detail stands as an item without an answer: an empty
     valueString is not allowed in FHIR. A partial answer is in-progress. */
  function answer(request) {
    const sheet = { resourceType: 'QuestionnaireResponse', status: request.complete ? 'completed' : 'in-progress' };
    if (request.reference) sheet.identifier = { value: request.reference };
    if (request.sender) sheet.source = { display: request.sender };
    sheet.item = request.entries.map((entry, i) => {
      const made = { linkId: String(entry.id || ('entry-' + (i + 1))) };
      if (entry.label) made.text = entry.label;
      if (entry.value !== '') made.answer = [{ valueString: entry.value }];
      return made;
    });
    return sheet;
  }
  return Object.freeze({ kind: () => KIND, template, assistants, situations, file, outline, answer });
}
