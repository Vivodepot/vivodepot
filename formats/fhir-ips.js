/* The International Patient Summary (HL7 FHIR R4, IPS and the European summary): the writer, and the finished bundle as lines to read.
   The writer gets one input, `summary`: only what the person releases for this way out, already filtered by the kernel. It decides nothing about release; a
   section without content says `withheld` when the kernel held a value back. Titles, codes, profiles and field names come from the modules.

   The lines, for the PDF (U2-ADR-412: what goes out also goes out as a PDF). The lines come only from the finished
   bundle, never from the fields: what is held back, taken back or written in the chosen language is the same by itself. Order after FHIR R4
   "Document Presentation": the title of the composition, the person, then the sections of the bundle with their heading (section.text). An entry
   shows its narrative, without one the text of its code. An empty section shows its reason (emptyReason.text), a section held back is not there.
   The medication goes its own way: the same line as on the screen, through the reader of an entry, then its details from the elements. The
   declarations of the KBV summary (Consent) have no narrative and get their line from the elements. Every entry names where it comes from.
   Rules for these files: tools/lib/format-code.js.
   Standard: HL7 FHIR R4 (4.0.1)
*/
function format_fhir_ips(kernel) {
  'use strict';
  /* The elements of a resource that say who made the entry. */
  const ENTERED_BY = Object.freeze({
    AllergyIntolerance: ['recorder', 'asserter'], Condition: ['recorder', 'asserter'], Procedure: ['recorder', 'asserter'],
    MedicationStatement: ['informationSource'], DeviceUseStatement: ['source'], Observation: ['performer'],
  });

  const list = (value) => (Array.isArray(value) ? value : []);
  const conceptText = (concept) => {
    if (!concept) return '';
    if (concept.text) return String(concept.text);
    const named = list(concept.coding).find((c) => c && c.display);
    return named ? String(named.display) : '';
  };
  /* The name of an element that the module gives (`elements` of the entry fhir). Without it a detail would be missing without a word, so the call stops. */
  function elementNamed(key) {
    const name = (kernel.settings('fhir').elements || {})[key];
    if (!name) throw new Error('fhir-element-missing');
    return name;
  }
  const joinedName = (name) => [].concat(list(name.given), name.family ? [name.family] : []).join(' ').trim();
  const withRole = (agent, code) => !!(agent.type && Array.isArray(agent.type.coding) && agent.type.coding.some((c) => c && c.code === code));

  /* What a resource says about its state and what is not the default of the module ("refuted", "stopped"), in the language of the document. */
  function stateNotes(field, resource, wording) {
    const table = kernel.ownValue(wording.fields, field) || {}, notes = [];
    for (const detail of Object.keys(table)) {
      const t = table[detail];
      if (!t || !t.werte || typeof t.element !== 'string') continue;
      const value = resource[t.element];
      const codes = t.art === 'code' ? (typeof value === 'string' ? [{ system: t.system, code: value }] : [])
        : list(value && value.coding).filter((c) => c && typeof c.code === 'string');
      const known = Object.keys(t.werte).find((k) => codes.some((c) => c.system === t.system && c.code === t.werte[k]));
      if (!known || known === t.vorgabe) continue;
      const note = kernel.ownValue(wording.notes, detail + '/' + known);
      if (note) notes.push(note);
    }
    return notes;
  }

  /* Entries joined from left to right by a sentence that the language of the document brings for it: an enumeration („{a}, {b}“), one of groups that are
     enumerations themselves, or a label with what belongs to it („{a}: {b}“). A sentence without one of its two places would lose entries: then the
     built-in one counts. */
  function joined(entries, sentence, builtIn) {
    const rule = /\{a\}/.test(sentence) && /\{b\}/.test(sentence) ? sentence : builtIn;
    return entries.map(String).reduce((all, next, i) => (i ? rule.replace(/\{([ab])\}/g, (place, name) => (name === 'a' ? all : next)) : next), '');
  }
  const enumeration = (entries, wording) => joined(entries, wording.signs.entries, '{a} · {b}');
  const groups = (entries, wording) => joined(entries, wording.signs.groups, '{a} · {b}');
  const pair = (label, content, wording) => joined([label, content], wording.signs.label, '{a}: {b}');
  /* A text as a sentence, with the mark at its end that the language uses („{a}.“, Chinese with U+3002). */
  const closed = (text, wording) => (/\{a\}/.test(wording.signs.end) ? wording.signs.end : '{a}.').replace('{a}', () => text);

  /* A result as one line: what it is, then its value or the values of its parts. */
  function resultLine(parts, wording) {
    const value = groups(parts.values, wording);
    return parts.name && value ? pair(parts.name, value, wording) : (parts.name || value);
  }
  /* The title of the bundle with the short form of the standard, as one sentence of the language; without the place for the title the title alone. */
  const titled = (sentence, title) => (String(sentence).includes('{titel}') ? sentence.replace('{titel}', () => title) : title);

  /* A declaration: its kind (the translation at the display when the profile carries one), the persons, the day and where it is kept. */
  function declarationLine(r, wording) {
    const coding = list(r.policyRule && r.policyRule.coding).find((x) => x && x.display) || null;
    const translated = list(coding && coding._display && coding._display.extension).flatMap((e) => list(e && e.extension))
      .find((e) => e && e.url === 'content' && typeof e.valueString === 'string');
    const kind = translated ? translated.valueString : (coding ? coding.display : ((r.policyRule && r.policyRule.text) || ''));
    const persons = enumeration(list(r.provision && r.provision.actor).map((a) => a && a.reference && a.reference.display).filter(Boolean), wording);
    const place = r.sourceReference && typeof r.sourceReference.display === 'string' ? r.sourceReference.display : '';
    return [kind, persons, typeof r.dateTime === 'string' ? r.dateTime : '', place].filter(Boolean).join(' · ');
  }

  function entryLine(r, wording) {
    if (!r || typeof r !== 'object') return '';
    const concept = r.medicationCodeableConcept;
    if (r.resourceType === 'MedicationStatement' && concept && typeof concept.text === 'string' && concept.text.trim()) {
      const field = kernel.settings('fhir-ips').medikationsfeld;
      /* Without the field the state of the entry (stopped) would be missing in the line, so the line must not be made at all. */
      if (!field) throw new Error('document-lines-medication-field-missing');
      const entry = kernel.entry(r, 'fhir-ips');
      if (!entry) return '';
      return [kernel.listText(field, entry), entry.dosis, entry.instruction, entry.reason, entry.note].concat(stateNotes(field, r, wording)).filter(Boolean).join(' · ');
    }
    const narrative = kernel.plainText(r.text && r.text.div);
    if (r.resourceType === 'Consent' && !narrative) return declarationLine(r, wording);
    if (narrative) return narrative;
    for (const key of ['code', 'medicationCodeableConcept', 'type', 'valueCodeableConcept']) {
      const t = conceptText(r[key]);
      if (t) return t;
    }
    return '';
  }

  /* The code of the one who wrote an entry, from the companion module. Without it every origin would be unknown without a word, so the call stops. */
  function authorCode() {
    const code = ((kernel.companion().zuordnung || {}).herkunftJeAenderung || {}).urheber;
    if (!code) throw new Error('fhir-author-code-missing');
    return code;
  }
  /* A code for a held original (its type, its part in a provenance), from the companion module. Without it the call stops, nothing goes out unnamed. */
  function originalCode(key) {
    const code = ((kernel.companion().zuordnung || {}).ergebnisse || {})[key];
    if (!code) throw new Error('fhir-original-code-missing');
    return code;
  }
  /* The sentence for the kind of a representation, by its code; the module names it at the role. */
  const roleSentence = (code) => (Object.values(rolesOf()).find((role) => role.code === code) || {}).sentence;
  /* Where an entry comes from, read from the same bundle: imported "source: <office>" (author of the Provenance), else the person or the representative
     who entered it, with the kind of the representation; without any statement the sentence for that. */
  function originReader(resources, byUrl, wording, holderName) {
    const texts = wording.texts;
    const sourceOf = new Map(), authorOf = new Map();
    for (const provenance of resources.filter((r) => r && r.resourceType === 'Provenance')) {
      const agents = list(provenance.agent), targets = list(provenance.target).filter((t) => t && t.reference);
      const office = agents.find((a) => a && a.who && typeof a.who.display === 'string' && a.who.display.trim() && withRole(a, authorCode()));
      if (office) for (const t of targets) sourceOf.set(t.reference, office.who.display.trim());
      const author = agents.find((a) => a && a.who && typeof a.who.reference === 'string' && withRole(a, authorCode()));
      if (author) for (const t of targets) if (!authorOf.has(t.reference)) authorOf.set(t.reference, author.who.reference);
    }
    const roles = new Set(Object.values(rolesOf()).map((x) => x.code).filter(Boolean));
    const nameOf = (r) => {
      const name = list(r && r.name)[0];
      if (!name) return '';
      return (typeof name.text === 'string' && name.text.trim()) ? name.text.trim() : joinedName(name);
    };
    return (reference) => {
      if (sourceOf.has(reference)) return pair(texts.quelle, sourceOf.get(reference), wording);
      const r = byUrl.get(reference);
      const elements = r ? (kernel.ownValue(ENTERED_BY, r.resourceType) || []) : [];
      const element = elements.find((e) => r[e] !== undefined);
      const by = element ? (Array.isArray(r[element]) ? r[element][0] : r[element]) : null;
      /* A resource without such an element (Flag, Consent) names it only through the Provenance that points to it. */
      const byReference = by && by.reference ? by.reference : (!elements.length ? authorOf.get(reference) : null);
      const who = byReference ? byUrl.get(byReference) : null;
      if (who && who.resourceType === 'Patient') return texts.eingetragenVon.replace('{name}', nameOf(who) || holderName || texts.patient);
      if (who && who.resourceType === 'RelatedPerson') {
        const code = list(who.relationship).flatMap((x) => list(x && x.coding)).map((c) => c && c.code).find((c) => roles.has(c));
        const role = (code && texts[roleSentence(code)]) || texts.vorsorgeVertreterin, name = nameOf(who);
        return name ? texts.eingetragenVonVertretung.replace('{name}', name).replace('{rolle}', role) : texts.eingetragenInVertretung.replace('{rolle}', role);
      }
      return texts.eingetragenOhneAngabe;
    };
  }

  /* { title, titleNote, person, sections: [{ title, head, rows: [{ value, columns, type }] }] }; null without a composition. */
  function write(bundle) {
    const entries = list(bundle && bundle.entry), resources = entries.map((e) => e && e.resource);
    const byUrl = new Map(entries.filter((e) => e && e.fullUrl).map((e) => [e.fullUrl, e.resource]));
    const composition = resources.find((r) => r && r.resourceType === 'Composition');
    if (!composition) return null;
    const patient = resources.find((r) => r && r.resourceType === 'Patient');
    const name = list(patient && patient.name)[0], person = name ? joinedName(name) : '';
    const wording = wordingOf(composition.language), texts = wording.texts;
    const title = (texts && texts.titel) || composition.title || '';
    const day = patient ? patient[elementNamed('born')] : undefined, born = typeof day === 'string' ? kernel.dayText(day, datePattern(composition.language)) : '';
    const originOf = originReader(resources, byUrl, wording, person);
    /* "No information available" about a section held back would read as a statement about the person. The bundle keeps the section with its code. */
    const heldBack = (s) => !!(s && s.emptyReason && list(s.emptyReason.coding).some((c) => c && c.code === 'withheld'));
    const sections = list(composition.section).filter((s) => !heldBack(s)).map((s) => {
      const references = list(s && s.entry).map((e) => e && e.reference);
      if (!references.length) {
        /* The heading of an empty section already is its reason: it stands once, as a row. */
        const reason = String((s && s.emptyReason && s.emptyReason.text) || '');
        return { title: '', rows: reason ? [{ value: reason }] : [] };
      }
      const heading = s.text && typeof s.text.div === 'string' ? s.text.div.split('<ul>')[0] : '';
      const rows = references.map((reference) => {
        const r = byUrl.get(reference), line = entryLine(r, wording), type = (r || {}).resourceType || '';
        if (!line || !texts) return { value: line, type };
        const origin = originOf(reference), pieces = String(line).split(' · ');
        return { value: line + ' · ' + origin, type, columns: [pieces[0], pieces.slice(1).join(' · '), origin] };
      }).filter((row) => row.value);
      const section = { title: kernel.plainText(heading) || s.title || '', rows };
      if (rows.some((row) => row.columns)) section.head = [texts.spalteEintrag, texts.spalteAngaben, texts.spalteHerkunft];
      return section;
    });
    return { title, titleNote: (composition.title && title !== composition.title) ? titled(texts.titelMitKurzform, composition.title) : '',
      person: [person, born].filter(Boolean).join(' · '), sections };
  }

  /* ── The wording: the fixed sentences in the language that the person chooses at the export (U2-ADR-458). A language counts only with every sentence: a summary
     in two languages is worse for a doctor than one in the standard language. Codes and their display stay as the terminology has them. */
  /* The sentences that a language has to bring: the format module names them for the summary, for the declarations and for each kind of representation.
     Without such a list no language counts. */
  function neededSentences() {
    const summary = kernel.settings('fhir-ips'), own = list(summary.sentences);
    const declared = summary.declarations ? list((kernel.settings(summary.declarations) || {}).sentences) : [];
    return own.length ? own.concat(declared, Object.values(rolesOf()).map((role) => role.sentence).filter(Boolean)) : null;
  }
  const standardLanguage = () => kernel.settings('fhir-ips').sprache || '';
  const languageSets = () => kernel.companion().sprachen || {};
  function completeSet(language, sentences) {
    const set = typeof language === 'string' ? kernel.ownValue(languageSets(), language) : null, needed = set ? (sentences || neededSentences()) : null;
    return set && set.texte && needed && needed.every((k) => typeof set.texte[k] === 'string' && set.texte[k].trim()) ? set : null;
  }
  /* Exactly the languages with a complete set, the standard language first. */
  function languages() {
    const first = standardLanguage(), needed = neededSentences();
    return Object.keys(languageSets()).filter((l) => needed && completeSet(l, needed)).sort((a, b) => (a === first ? -1 : b === first ? 1 : a.localeCompare(b)));
  }
  const reviewed = (language) => (completeSet(language) || {}).geprueft === true;
  const datePattern = (language) => (completeSet(language) || {}).datumsformat || '';
  /* The sentences (null without a complete set), the words for the state of an entry (without a word in this language the one of the standard language) and
     the table of the details per field. */
  function wordingOf(language) {
    const set = completeSet(language), table = kernel.companion().zuordnung || {};
    const words = (l) => Object.entries((kernel.ownValue(languageSets(), l) || {}).angaben || {}).filter(([, text]) => typeof text === 'string' && text);
    const own = (set || completeSet(standardLanguage()) || {}).texte || {};
    return { texts: set ? set.texte : null, signs: { entries: own.aufzaehlungWeiter || '', groups: own.aufzaehlungGruppen || '', label: own.beschriftungAngabe || '', end: own.satzSchluss || '' }, notes: Object.fromEntries(words(standardLanguage()).concat(words(language))), fields: table.felder || {} };
  }

  const escaped = (text) => String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  /* The words of one document in its language: `sentence` by its key, `narrative` as the text element of a resource. */
  function speaker(wished) {
    const language = completeSet(wished) ? wished : standardLanguage(), set = completeSet(language);
    const open = '<div xmlns="http://www.w3.org/1999/xhtml" lang="' + escaped(language) + '" xml:lang="' + escaped(language) + '">';
    const narrative = (text) => ({ status: 'generated', div: open + escaped(text) + '</div>' });
    /* The text of a section names its entries, so that a viewer after FHIR R4 "Document Presentation" shows them and not only the heading. */
    const narrativeList = (heading, lines) => {
      const filled = lines.filter((line) => typeof line === 'string' && line.trim());
      if (!filled.length) return narrative(heading);
      return { status: 'generated', div: open + '<p>' + escaped(heading) + '</p><ul>' + filled.map((line) => '<li>' + escaped(line) + '</li>').join('') + '</ul></div>' };
    };
    const sentence = (key) => {
      if (!set) return '';
      if (typeof set.texte[key] !== 'string') throw new Error('ips-sentence-missing');   /* the list of the module left it out, never a gap in the document */
      return set.texte[key];
    };
    const filled = (key, values) => Object.entries(values).reduce((s, [k, v]) => s.replace('{' + k + '}', v), sentence(key));
    return { language, sentence, filled, narrative, narrativeList, wording: wordingOf(language) };
  }

  /* ── The standard: profiles, systems and codes come from the module, each under a name. A code comes as a new object. */
  function standard() {
    const base = kernel.settings('fhir');
    const system = (name) => kernel.ownValue(base.systeme || {}, name);
    /* The way of FHIR to say "this required element is there, its value is not known to me" (U2-ADR-105). Nothing is guessed, nothing left out. */
    const absent = () => ({ extension: [{ url: system('angabeFehlt'), valueCode: 'unknown' }] });
    return { base, system, absent, profile: (name) => kernel.ownValue(base.profile || {}, name), code: (name) => ({ ...kernel.ownValue(base.codes || {}, name) }) };
  }
  /* The official sex after the German basic profiles (de.basisprofil.r4, extension gender-amtlich-de; only with gender 'other'). */
  function officialGender(value) {
    const base = kernel.settings('fhir');
    const code = kernel.ownValue(base.geschlechtAmtlich || {}, String(value || '')), terms = (kernel.terms(base.geschlechtAmtlichBegriffe) || {}).geschlechtAmtlich;
    if (!code || !terms || !terms.url || !terms.system) return null;
    return { extension: [{ url: terms.url, valueCoding: { system: terms.system, code: code.code, display: code.display } }] };
  }
  const bundled = (entries) => (resource) => { const fullUrl = 'urn:uuid:' + kernel.newId(); entries.push({ fullUrl, resource }); return fullUrl; };

  const detailsAt = (details, target) => list(details).filter((d) => d.target === target).map((d) => d.value);
  const detailAt = (details, target) => detailsAt(details, target)[0];
  /* U2-ADR-467: the separate parts of an address only when the person entered them, else the line as it was written. */
  function addressOf(person) {
    const address = {}, code = elementNamed('postcode');
    for (const d of person.details) {
      const part = /^Patient\.address\.([a-zA-Z]+)$/.exec(d.target);
      if (part) address[part[1]] = (address[part[1]] ? address[part[1]] + ' ' : '') + d.value;
    }
    const { line, city } = address, text = kernel.listedAsData([line, address.text || kernel.townLine(address[code], city)].filter(Boolean));
    if (!text) return null;
    if (!person.addressInParts) return { use: 'home', text };
    return { use: 'home', type: 'physical', text, ...(line ? { line: [line] } : {}), ...(city ? { city } : {}), ...(address[code] ? { [code]: address[code] } : {}) };
  }
  function patientOf(person, fhir, say, profile) {
    const patient = { resourceType: 'Patient', ...(profile ? { meta: { profile: [profile] } } : {}) };
    const given = detailAt(person.details, 'Patient.name.given'), family = detailsAt(person.details, 'Patient.name.family').join(' ');
    if (given || family) patient.name = [{ ...(family ? { family } : {}), ...(given ? { given: [given] } : {}) }];
    const sex = detailAt(person.details, 'Patient.gender');
    if (sex) {
      const known = kernel.ownValue(fhir.base.geschlecht || {}, sex) || fhir.base.geschlechtUnbekannt, official = known.official ? officialGender(known.official) : null;
      patient.gender = known.code;
      if (official) patient._gender = official;
    }
    /* Every other plain element that the mapping table names, under the name of its target. */
    for (const d of person.details) {
      const plain = /^Patient\.([a-zA-Z]+)$/.exec(d.target);
      if (plain && patient[plain[1]] === undefined) patient[plain[1]] = d.value;
    }
    const address = addressOf(person);
    if (address) patient.address = [address];
    patient.text = say.narrative(person.displayName || say.sentence('patient'));
    return patient;
  }

  /* ── The details of one entry as elements of its resource. Which detail goes to which element, the system and the codes stand in the module
     (zuordnung.felder). Kinds: 'datum' (without a value the reason of the absence, when the module asks for it), 'text' (also inside an extension),
     'code' (a bare code), otherwise a concept with a system. */
  const lastDay = (day) => {
    const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(day);
    if (m[3]) return day;
    return m[2] ? day + '-' + String(new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate()).padStart(2, '0') : day + '-12-31';
  };
  /* The parts that are there in one line, and a text with a further one behind it in brackets. */
  const inOneLine = (parts) => parts.filter(Boolean).join(' · ');
  const withAside = (text, aside) => (aside ? text + ' (' + aside + ')' : text);
  const textIn = (record, key) => { const v = kernel.ownValue(record || {}, key); return typeof v === 'string' ? v.trim() : ''; };
  /* Without a choice of the person the default of the module counts; `vorgabeNachDatum` goes first when the date of the entry lies before today. */
  function defaultOf(rule, details, today) {
    const late = rule.vorgabeNachDatum;
    if (late && typeof late.angabe === 'string' && kernel.calendarDate(today)) {
      const day = kernel.calendarDate(textIn(details, late.angabe));
      if (day && lastDay(day) < today) return late.wert;
    }
    return rule.vorgabe;
  }
  function elementsOf(field, details, today) {
    const mapping = kernel.companion().zuordnung || {}, table = kernel.ownValue(mapping.felder || {}, field) || {}, out = {};
    for (const detail of Object.keys(table)) {
      const rule = table[detail];
      if (!rule) continue;
      const value = textIn(details, detail);
      if (rule.art === 'text' && typeof rule.erweiterung === 'string' && typeof rule.wertElement === 'string') {
        if (value) out.extension = list(out.extension).concat([{ url: rule.erweiterung, [rule.wertElement]: { text: value } }]);
        continue;
      }
      if (typeof rule.element !== 'string') continue;
      if (rule.art === 'datum') {
        if (kernel.calendarDate(value)) out[rule.element] = value;
        else if (rule.fehlt && mapping.fehltErweiterung) out['_' + rule.element] = { extension: [{ url: mapping.fehltErweiterung, valueCode: rule.fehlt }] };
        continue;
      }
      if (rule.art === 'text') {
        if (value && kernel.detailText(value)) out[rule.element] = rule.liste ? [{ text: value }] : { text: value };
        continue;
      }
      const codes = rule.werte || {}, chosen = kernel.ownValue(codes, value) !== undefined ? value : defaultOf(rule, details, today);
      const code = chosen ? kernel.ownValue(codes, chosen) : undefined;
      if (code === undefined) continue;
      out[rule.element] = rule.art === 'code' ? code : { coding: [{ system: rule.system, code }] };
    }
    return out;
  }
  /* A detail that is not the default of the module ("refuted", "stopped") stands beside the entry; the default is no statement and does not. */
  function notesOf(field, details, wording) {
    const table = kernel.ownValue(wording.fields, field) || {};
    return Object.keys(table).map((detail) => {
      const t = table[detail], value = t && t.werte ? textIn(details, detail) : '';
      return value && value !== t.vorgabe && kernel.ownValue(t.werte, value) !== undefined ? kernel.ownValue(wording.notes, detail + '/' + value) : '';
    }).filter(Boolean);
  }

  /* ── One summary while it is built: where a resource goes, what stood in the depot about it, and the words. */
  function builder(input) {
    const settings = kernel.settings('fhir-ips'), fhir = standard(), say = speaker(input.language), entries = [], origins = new Map(), put = bundled(entries);
    /* `origin`: what the depot knows about who made the entry, only for a resource that stands for an entry of the person. */
    const place = (resource, origin) => { const url = put(resource); if (origin) origins.set(url, origin); return url; };
    const fieldAt = (target) => kernel.fields('fhir-ips', target)[0];
    const read = (field) => kernel.ownValue(input.fields, field) || {};
    return { input, settings, fhir, say, entries, origins, place, fieldAt, read, mapping: kernel.companion().zuordnung || {} };
  }

  /* A coded entry becomes a concept with its codes, free text only a text. The display of a code is the unchanged term of its system or missing; the
     own words of the person stand alone in `text`. A version that the system asks for and nobody knows stands there as open. */
  function concept(entry, name, fhir) {
    if (!entry.coded) return { text: name };
    return { coding: entry.codings.map((c) => ({ system: c.system, ...(c.version ? { version: c.version } : (c.versionOpen ? { _version: fhir.absent() } : {})), code: c.code,
      ...(c.display ? { display: c.display === true ? name : c.display } : {}) })), text: name };
  }

  function entriesOf(b, target, make) {
    const field = b.fieldAt(target), held = b.read(field);
    return list(held.entries).map((entry) => b.place(make(entry, field), entry.origin || held.origin));
  }
  const allergies = (b, patient) => entriesOf(b, 'AllergyIntolerance.code', (e, field) => ({
    resourceType: 'AllergyIntolerance', meta: { profile: [b.fhir.profile('allergyIntolerance')] }, ...elementsOf(field, e.details),
    code: concept(e, e.name, b.fhir), patient: { reference: patient }, text: b.say.narrative([e.name].concat(notesOf(field, e.details, b.say.wording)).join(' · ')) }));
  const conditions = (b, patient) => entriesOf(b, 'Condition.code', (e, field) => ({
    resourceType: 'Condition', meta: { profile: [b.fhir.profile('condition')] }, ...elementsOf(field, e.details),
    code: concept(e, e.name, b.fhir), subject: { reference: patient }, text: b.say.narrative([e.name].concat(notesOf(field, e.details, b.say.wording)).join(' · ')) }));

  /* A medication: every detail stands at its element, the name carries no dose. Form and ingredients have their own Medication (Medication-uv-ips). The
     strength stands in the text of the medication; a strength of an ingredient only in the narrative, a ratio from a text would be guessed. */
  function medications(b, patient) {
    const names = b.settings.reading.medication, today = b.input.created.slice(0, 10);
    return entriesOf(b, 'MedicationStatement.medicationCodeableConcept', (e, field) => {
      const at = (key) => textIn(e.details, names[key]);
      const ownName = at('name'), name = ownName || e.name, strength = at('strength'), full = strength ? name + ' ' + strength : name, form = at('form');
      const dose = at('dosage'), instruction = at('instruction'), reason = at('reason'), note = at('note');
      const parts = list(kernel.ownValue(e.details, names.parts)).map((x) => ({ what: textIn(x, names.part), strength: textIn(x, names.partStrength) })).filter((x) => x.what);
      const code = concept(e, name, b.fhir);
      if (strength) code.text = full;
      let medication = { medicationCodeableConcept: code };
      if (form || parts.length) {
        medication = { medicationReference: { reference: b.place({
          resourceType: 'Medication', meta: { profile: [b.fhir.profile('medication')] }, code, ...(form ? { form: { text: form } } : {}),
          ...(parts.length ? { ingredient: parts.map((x) => ({ itemCodeableConcept: { text: x.what } })) } : {}),
          text: b.say.narrative([full, form].concat(parts.map((x) => [x.what, x.strength].filter(Boolean).join(' '))).filter(Boolean).join(' · ')) }) } };
      }
      const fhirDate = (day) => (/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(day) ? day : ''), start = fhirDate(at('start')), end = fhirDate(at('end'));
      return {
        resourceType: 'MedicationStatement', meta: { profile: [b.fhir.profile('medicationStatement')], ...(ownName ? { source: names.ownPlan } : {}) },
        subject: { reference: patient }, ...elementsOf(field, e.details, today),
        /* Without a date of the person there is no start: the moment of the export is none. */
        ...(start || end ? { effectivePeriod: { ...(start ? { start } : {}), ...(end ? { end } : {}) } } : { _effectiveDateTime: b.fhir.absent() }),
        ...medication,
        ...(dose || instruction ? { dosage: [{ ...(dose ? { text: dose } : {}), ...(instruction ? { patientInstruction: instruction } : {}) }] } : {}),
        ...(reason ? { reasonCode: [{ text: reason }] } : {}), ...(note ? { note: [{ text: note }] } : {}),
        text: b.say.narrative(inOneLine([full, dose, instruction, reason, note].concat(notesOf(field, e.details, b.say.wording)))),
      };
    });
  }

  /* One Procedure per row of the person. The year is typed freely: only a clean year becomes a date, another text stays a text, none is said to be unknown. */
  function procedures(b, patient) {
    const held = b.read(b.fieldAt('Procedure.code')), names = b.settings.details;
    return list(held.value).map((row) => {
      const what = textIn(row, names.what), when = textIn(row, names.when);
      if (!what) return null;
      return b.place({
        resourceType: 'Procedure', meta: { profile: [b.fhir.profile('procedure')] }, status: 'completed', code: { text: what }, subject: { reference: patient },
        text: b.say.narrative(withAside(what, when)),
        ...(/^\d{4}$/.test(when) ? { performedDateTime: when } : (when ? { performedString: when } : { _performedDateTime: b.fhir.absent() })) }, held.origin);
    }).filter(Boolean);
  }
  function deviceUse(b, patient, type, narrative, origin, more) {
    const { name, start, wording } = more || {}, unknown = b.fhir.absent();
    if (wording) unknown.extension.push({ url: b.settings.deviceDetails.wordingExtension, valueString: wording });
    const device = b.place({ resourceType: 'Device', meta: { profile: [b.fhir.profile('deviceEps')] }, ...(name ? { deviceName: [name] } : {}), type, patient: { reference: patient },
      text: b.say.narrative(narrative) });
    const use = { resourceType: 'DeviceUseStatement', meta: { profile: [b.fhir.profile('deviceUseStatementEps')] }, status: 'active', subject: { reference: patient },
      ...(start ? {} : { _timingDateTime: unknown }), device: { reference: device }, text: b.say.narrative(narrative) };
    if (start) setAt(use, b.settings.deviceDetails.begin, start);
    return b.place(use, origin);
  }
  /* One device per row of the person. The beginning is typed freely: only a calendar date becomes the period, another text stands
     word for word at the unknown time (extension originalText), so that it comes back with an import. */
  function devices(b, patient) {
    const held = b.read(b.fieldAt('Device.type')), names = b.settings.deviceDetails;
    return list(held.value).map((row) => {
      const what = textIn(row, names.what), when = textIn(row, names.when), type = textIn(row, names.type);
      if (!what) return null;
      return deviceUse(b, patient, { text: what }, inOneLine([withAside(what, when), type]), held.origin,
        { start: kernel.calendarDate(when) ? when : '', wording: kernel.calendarDate(when) ? '' : when, name: type ? { name: type, type: names.nameKind } : null });
    }).filter(Boolean);
  }

  /* ── Further resources after the table of the module (zuordnung.ressourcen): vaccinations, vital signs, way of life, family history. */
  function setAt(resource, path, value) {
    const steps = String(path).split('.'), key = (s) => (/^\d+$/.test(s) ? Number(s) : s);
    let at = resource;
    for (let i = 0; i < steps.length - 1; i++) {
      if (at[key(steps[i])] == null) at[key(steps[i])] = /^\d+$/.test(steps[i + 1]) ? [] : {};
      at = at[key(steps[i])];
    }
    at[key(steps[steps.length - 1])] = value;
  }
  function tableRow(t, row, resource, b) {
    const fhir = b.fhir;
    const parts = [];
    let missing = false;
    for (const [name, u] of Object.entries(t.unterfelder || {})) {
      const value = textIn(row, name);
      if (!value) {
        if (u && u.pflicht) missing = true;
        /* A concept carries the reason of the absence in the element itself, a plain value beside it. */
        if (u && u.fehlt && u.schreiben) { if (u.konzept) setAt(resource, u.schreiben, fhir.absent()); else resource['_' + u.schreiben] = fhir.absent(); }
        continue;
      }
      if (!u || !u.schreiben || (u.nurMit && !textIn(row, u.nurMit))) continue;
      parts.push(value);
      const number = u.zahlSchreiben && /^\d+$/.test(value);
      const written = number ? (u.zahlEinheit ? { value: Number(value), ...u.zahlEinheit } : Number(value)) : (u.wert === 'text' && u.konzept ? { text: value } : value);
      setAt(resource, number ? u.zahlSchreiben : u.schreiben, written);
    }
    /* `einesVon`: the row counts as soon as one of these details is there. */
    const anyOf = list(t.einesVon), complete = !missing && (!anyOf.length || anyOf.some((name) => row[name] != null && /\S/.test(row[name])));
    return complete ? enumeration(parts, b.say.wording) : null;
  }
  function tableSections(b, patient) {
    const groups = new Map(), say = b.say;
    for (const t of list(b.mapping.ressourcen)) {
      if (!t || typeof t.ressource !== 'string' || typeof t.feld !== 'string' || !t.sektion || t.ausgabe === false) continue;
      const held = b.read(t.feld), text = typeof held.value === 'string' ? held.value.trim() : '';
      const base = () => {
        const r = { resourceType: t.ressource, ...(t.profil ? { meta: { profile: [t.profil] } } : {}), ...(t.status ? { status: t.status } : {}),
          ...(t.kategorie ? { category: [{ coding: [{ ...t.kategorie }] }] } : {}), ...(t.code ? { code: { coding: [{ system: t.system, code: t.code }] } } : {}) };
        r[t.bezug || 'subject'] = { reference: patient };
        for (const path of [].concat(t.ohneWert || [])) r['_' + path] = b.fhir.absent();
        return r;
      };
      const append = (resource, narrative) => {
        resource.text = say.narrative(narrative);
        if (!groups.has(t.sektion)) groups.set(t.sektion, { code: t.sektion, title: t.sektionTitel || '', sentence: t.sektionSatz || '', refs: [] });
        groups.get(t.sektion).refs.push(b.place(resource, held.origin));
      };
      if (t.art === 'liste') {
        for (const row of list(held.value)) {
          if (!row || typeof row !== 'object') continue;
          const resource = base(), line = tableRow(t, row, resource, b);
          if (line !== null) append(resource, line);
        }
      } else if (text && t.art === 'menge') {
        const measured = /^\d+(\.\d+)?$/.test(text) ? { valueQuantity: { value: Number(text), unit: t.einheit, system: t.einheitSystem, code: t.einheit } } : { valueString: text };
        append(Object.assign(base(), measured), text + ' ' + t.einheit);
      } else if (text && t.art === 'auswahl') {
        const code = kernel.ownValue(t.werte || {}, text);
        if (code) append(Object.assign(base(), { valueCodeableConcept: { coding: [{ system: t.werteSystem, code }] } }), held.shown);
      }
    }
    return [...groups.values()];
  }

  /* ── "Expressly none": one entry with the SNOMED CT code for the absence (IPS 2.0), only without entries of the person. */
  function expresslyNone(b, patient, refs) {
    const { fhir, say } = b, none = (kind) => ({ coding: [{ system: fhir.system('snomed'), ...b.settings.ausdruecklichKeine[kind] }] });
    const said = (target, found) => !found.length && b.read(b.fieldAt(target)).none === true;
    if (said('AllergyIntolerance.code', refs.allergies)) refs.allergies.push(b.place({
      resourceType: 'AllergyIntolerance', meta: { profile: [fhir.profile('allergyIntolerance')] }, clinicalStatus: { coding: [fhir.code('allergieAktiv')] },
      verificationStatus: { coding: [fhir.code('allergieBestaetigt')] }, code: none('allergie'), patient: { reference: patient }, text: say.narrative(say.sentence('keineAllergien')) }));
    if (said('MedicationStatement.medicationCodeableConcept', refs.medications)) refs.medications.push(b.place({
      resourceType: 'MedicationStatement', status: 'active', meta: { profile: [fhir.profile('medicationStatement')] }, medicationCodeableConcept: none('medikation'),
      subject: { reference: patient }, effectiveDateTime: b.input.created, text: say.narrative(say.sentence('keineMedikamente')) }));
    if (said('Condition.code', refs.conditions)) refs.conditions.push(b.place({
      resourceType: 'Condition', meta: { profile: [fhir.profile('condition')] }, clinicalStatus: { coding: [fhir.code('diagnoseAktiv')] }, code: none('diagnose'),
      subject: { reference: patient }, text: say.narrative(say.sentence('keineDiagnosen')) }));
    if (said('Procedure.code', refs.procedures)) refs.procedures.push(b.place({
      resourceType: 'Procedure', meta: { profile: [fhir.profile('procedure')] }, status: 'completed', code: none('eingriff'), subject: { reference: patient },
      _performedDateTime: fhir.absent(), text: say.narrative(say.sentence('keineEingriffe')) }));
    if (said('Device.type', refs.devices)) refs.devices.push(deviceUse(b, patient, none('geraet'), say.sentence('keineGeraete')));
  }

  /* ── Pregnancy and risk of wandering (gemSpec_InfoNFDM 1.7.1): only "yes" or no statement, never "no". */
  function pregnancy(b, patient) {
    if (!b.read(b.fieldAt('Observation.valueCodeableConcept')).yes) return [];
    const { fhir, say, settings } = b, due = textIn(b.read(b.fieldAt('Observation.valueDateTime')), 'value');
    const loinc = (code) => { const display = kernel.codeName(settings.codeList, code); return { system: fhir.system('loinc'), code, ...(display ? { display } : {}) }; };
    const snomed = (name) => { const c = fhir.code(name); return { ...c, display: (kernel.terms('snomed') || {})[c.code] }; };
    const observation = (profile, coding) => ({ resourceType: 'Observation', status: 'final', meta: { profile: [fhir.profile(profile)] }, code: { coding },
      subject: { reference: patient }, effectiveDateTime: b.input.created });
    const state = Object.assign(observation('observationPregnancyStatus', [loinc(settings.codes.pregnancyStatus)]),
      { valueCodeableConcept: { coding: [snomed('schwanger'), loinc(settings.codes.pregnant)] }, text: say.narrative(say.sentence('schwangerschaftJa')) });
    if (due) state.hasMember = [{ reference: b.place(Object.assign(observation('observationPregnancyEdd', [loinc(settings.codes.dueDate), snomed('geburtstermin')]),
      { valueDateTime: due, text: say.narrative(due) })) }];
    return [b.place(state)];
  }
  function wandering(b, patient) {
    if (!b.read(b.fieldAt('Flag.code')).yes) return [];
    const text = textIn(b.read(b.fieldAt('Flag.code.text')), 'value') || b.say.sentence('weglaufgefaehrdung'), code = kernel.terms(b.settings.wanderingTerms);
    if (!code) throw new Error('ips-terms-wandering-missing');
    return [b.place({ resourceType: 'Flag', status: 'active', meta: { profile: [b.fhir.profile('flagAlert')] }, code: { coding: [{ ...code }], text },
      subject: { reference: patient }, text: b.say.narrative(text) })];
  }

  /* ── Advance directives (U2-ADR-466): one Consent per instrument after consent-eu-eps. The legal basis is the address of the law from the catalogue of the
     jurisdiction, without one the kind stands as text (Consent ppc-1). A person marked as private appears only with the role. */
  const rolesOf = () => kernel.settings('vertretung').rollen || {};
  const roleCoding = (code) => ({ coding: [{ system: kernel.settings('beziehungen').rollensystem, code }] });
  function humanName(name, details, prefix) {
    const family = detailAt(details, prefix + 'family'), given = detailAt(details, prefix + 'given');
    return { text: name, ...(family ? { family } : {}), ...(given ? { given: [given] } : {}) };
  }
  function relatedPerson(b, patient, person, roles, relation, until, fallback) {
    const at = (part) => detailAt(person.details, 'RelatedPerson.' + part), relationship = roles.map(roleCoding);
    if (relation) relationship.push(roleCoding(relation)); else if (at('relationship.text')) relationship.push({ text: at('relationship.text') });
    const telecom = [['phone', at('telecom.phone')], ['email', at('telecom.email')]].filter(([, value]) => value).map(([system, value]) => ({ system, value }));
    return { name: person.name, url: b.place({ resourceType: 'RelatedPerson', patient: { reference: patient }, ...(relationship.length ? { relationship } : {}),
      ...(person.name ? { name: [humanName(person.name, person.details, 'RelatedPerson.name.')] } : {}), ...(telecom.length ? { telecom } : {}),
      ...(until ? { period: { end: until } } : {}), text: b.say.narrative(person.name || b.say.sentence(fallback)) }) };
  }
  function declarations(b, patient) {
    const found = b.input.declarations;
    if (!found) return [];
    const { say } = b, terms = kernel.terms('advanceDirectives'), settings = kernel.settings('ips-vorsorge');
    /* The terminology registers at the end of the file: who builds before gets a named error, never a summary without the section. */
    if (!terms) throw new Error('ips-terminologie-vorsorge-nicht-angemeldet');
    const day = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '');
    const agent = (url) => ({ role: { coding: [{ ...terms.rolle }] }, reference: { reference: url } });
    const consent = (kind, heading, law, date, provision, sentences) => {
      const code = kernel.ownValue(terms.instrumentKategorie, kind);
      return b.place({ resourceType: 'Consent', meta: { profile: [terms.profil] }, status: 'active', scope: { coding: [{ ...terms.scope }] },
        category: [{ coding: [{ ...terms.kategorie }], text: heading }].concat(code ? [{ coding: [{ system: terms.instrumentKategorie.system, code }] }] : []),
        patient: { reference: patient }, ...(date ? { dateTime: date } : {}), ...(law ? { policy: [{ uri: law }] } : { policyRule: { text: heading } }),
        ...(provision ? { provision } : {}), text: say.narrative([closed(heading, say.wording)].concat(sentences).join(' ')) });
    };
    const refs = found.instruments.map((x) => {
      const form = kernel.ownValue(settings.forms || {}, x.form), heading = say.sentence(x.heading) + (form ? ' (' + say.sentence(form) + ')' : '');
      const changed = day(x.changed), sentences = changed ? [closed(say.filled('vorsorgeStand', { datum: changed }), say.wording)] : [];
      let provision = null;
      if (x.mandate) {
        /* Roles: the kind of the power of attorney (U2-ADR-452), and HPOWATT as soon as a power in matters of health is granted. */
        const until = day(x.until), kind = kernel.ownValue(rolesOf(), x.type), roles = kind && kind.code ? [kind.code] : [];
        if (x.granted.length && !roles.includes('HPOWATT')) roles.push('HPOWATT');
        const persons = x.persons.map((person) => relatedPerson(b, patient, person, roles, '', until, 'vorsorgeVertreterin'));
        const powers = x.granted.map((k) => ({ type: 'permit', code: [{ text: say.sentence(k) }] })).concat(x.refused.map((k) => ({ type: 'deny', code: [{ text: say.sentence(k) }] })));
        provision = { ...(until ? { period: { end: until } } : {}), ...(persons.length ? { actor: persons.map((x) => agent(x.url)) } : {}), ...(powers.length ? { provision: powers } : {}) };
        if (!Object.keys(provision).length) provision = null;
        if (until) sentences.push(closed(say.filled('vorsorgeGiltBis', { datum: until }), say.wording));
        if (persons.length) sentences.push(closed(say.filled('vorsorgeVertretung', { namen: enumeration(persons.map((x) => x.name || say.sentence('vorsorgeVertreterin')), say.wording) }), say.wording));
        const together = persons.length > 1 ? kernel.ownValue(settings.together || {}, x.together) : '';
        if (together) sentences.push(say.sentence(together));
        const named = (keys) => groups(keys.map((k) => say.sentence(k)), say.wording);
        if (x.granted.length) sentences.push(closed(say.filled('vorsorgeBefugnisse', { liste: named(x.granted) }), say.wording));
        if (x.refused.length) sentences.push(closed(say.filled('vorsorgeNichtErteilt', { liste: named(x.refused) }), say.wording));
      }
      if (x.place) sentences.push(closed(say.filled('vorsorgeAblageort', { ort: x.place }), say.wording));
      return consent(x.kind, heading, x.law, changed, provision, sentences);
    });
    /* The objection to the representation by the spouse: provision deny, the spouse as the actor; without a spouse in the depot it stands without one. */
    const no = found.objection;
    if (no) {
      const since = day(no.since), spouse = no.partner ? relatedPerson(b, patient, no.partner, [], no.relation, '', 'vorsorgeEhegatte') : null;
      refs.push(consent(no.kind, say.sentence('vorsorgeWiderspruch'), no.law, since, { type: 'deny', ...(spouse ? { actor: [agent(spouse.url)] } : {}) },
        since ? [closed(say.filled('vorsorgeErklaert', { datum: since }), say.wording)] : []));
    }
    return refs;
  }

  /* ── An occasion as a summary: what it carries beyond the clinical fields. Headings and lines are the labels of the occasion, no new sentences. */
  function occasionSections(b, patientUrl, patient) {
    const occasion = b.input.occasion, { fhir, say } = b;
    if (!occasion) return [];
    const names = b.settings.occasion, codes = b.settings.sections, row = (key) => occasion.rows.find((x) => x.field && x.field === names[key]) || null;
    const line = (x) => pair(x.label, x.value, say.wording), lines = (rows) => say.narrative(rows.filter(Boolean).map(line).join(' · '));
    const loinc = (code) => ({ coding: [{ system: fhir.system('loinc'), code }] }), sections = [];
    const doctor = row('doctor'), treatment = row('treatment'), payer = row('payer'), number = row('number');
    if (doctor) patient[elementNamed('practitioner')] = [{ reference: b.place({ resourceType: 'Practitioner', meta: { profile: [fhir.profile('practitioner')] },
      name: [{ text: String(doctor.value) }], text: say.narrative(line(doctor)) }) }];
    if (doctor || treatment) sections.push({ title: (treatment || doctor).label, code: loinc(codes.planOfCare), text: lines([doctor, treatment]) });
    if (payer || number) {
      const first = payer || number;
      const coverage = { resourceType: 'Coverage', status: 'active', beneficiary: { reference: patientUrl }, payor: [payer ? { display: String(payer.value) } : fhir.absent()],
        text: lines([payer, number]), ...(number ? { subscriberId: String(number.value) } : {}) };
      sections.push({ title: first.label, code: loinc(codes.payers), text: say.narrative(first.label), entry: [{ reference: b.place(coverage) }] });
    }
    const covered = list(b.mapping.ipsFelder).concat(Object.values(names)), rest = occasion.rows.filter((x) => !x.field || !covered.includes(x.field));
    if (rest.length) sections.push({ title: rest[0].block || occasion.title, code: loinc(codes.reasonForVisit), text: lines(rest) });
    return sections;
  }

  /* ── Results from the originals that the person keeps (U2-ADR-050 E3): content unchanged, only the references point to this summary. The original goes along
     byte by byte, and one Provenance per original names the change. No value comes from a field of the depot. */
  const copyOf = (value) => (Array.isArray(value) ? value.map(copyOf)
    : (value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copyOf(v)])) : value));
  function eachReference(value, use, depth) {
    if (!value || typeof value !== 'object' || depth > 40) return;
    if (Array.isArray(value)) { for (const x of value) eachReference(x, use, depth + 1); return; }
    if (typeof value.reference === 'string') use(value);
    for (const [k, v] of Object.entries(value)) if (k !== 'contained' && v && typeof v === 'object') eachReference(v, use, depth + 1);
  }
  function results(b, patient) {
    const out = { refs: [], lines: [], originals: [], changes: [] }, codes = b.mapping.ergebnisse || {};
    const isResult = (r) => r.resourceType === 'DiagnosticReport' || (r.resourceType === 'Observation' && list(r.category)
      .some((c) => list(c && c.coding).some((x) => x && codes.laborKategorie && x.code === codes.laborKategorie)));
    for (const { name, mime, base64, content } of b.input.originals) {
      if (!content || content.resourceType !== 'Bundle' || !Array.isArray(content.entry)) continue;
      const entries = content.entry.filter((x) => x && x.resource && typeof x.resource === 'object'), byUrl = new Map(), byId = new Map();
      for (const x of entries) {
        if (typeof x.fullUrl === 'string' && x.fullUrl) byUrl.set(x.fullUrl, x);
        if (typeof x.resource.resourceType === 'string' && typeof x.resource.id === 'string') byId.set(x.resource.resourceType + '/' + x.resource.id, x);
      }
      const find = (reference) => byUrl.get(reference) || byId.get(reference) || null, found = entries.filter((x) => isResult(x.resource));
      if (!found.length) continue;
      /* What the results need inside the original, without its patient and its composition. */
      const along = [], seen = new Set(), open = found.slice();
      while (open.length) {
        const x = open.shift();
        if (seen.has(x)) continue;
        seen.add(x); along.push(x);
        eachReference(x.resource, (v) => {
          const z = find(v.reference);
          if (z && !seen.has(z) && !['Patient', 'Composition'].includes(z.resource.resourceType)) open.push(z);
        }, 0);
      }
      const here = new Map(), copies = along.map((x) => { const copy = copyOf(x.resource); here.set(x, b.place(copy)); return copy; });
      const source = content.identifier && typeof content.identifier.value === 'string' ? content.identifier.value : '';
      for (const copy of copies) {
        eachReference(copy, (v) => {
          const z = find(v.reference);
          if (z && z.resource.resourceType === 'Patient') v.reference = patient; else if (z && here.has(z)) v.reference = here.get(z);
        }, 0);
        if (source && !(copy.meta && copy.meta.source)) copy.meta = { ...copy.meta, source };
      }
      for (const x of found) {
        out.refs.push(here.get(x));
        out.lines.push(kernel.plainText(x.resource.text && x.resource.text.div) || resultLine(kernel.resultParts(x.resource), b.say.wording));
      }
      const binary = b.place({ resourceType: 'Binary', contentType: mime || codes.originalMime || '', data: base64 });
      out.originals.push({ url: binary, name });
      out.changes.push({ targets: along.map((x) => here.get(x)), binary });
    }
    return out;
  }
  function resultSections(b, found) {
    if (!found.refs.length) return [];
    const codes = b.mapping.ergebnisse || {}, titles = b.mapping.sektionTitel || {}, { say } = b, code = (c) => ({ coding: [{ system: codes.sektionSystem, code: c }] });
    return [
      { title: titles.ergebnisse || '', code: code(codes.sektion), text: say.narrativeList(say.sentence('sektionErgebnisse'), found.lines), entry: found.refs.map((reference) => ({ reference })) },
      { title: titles.originale || '', code: code(codes.originaleSektion), text: say.narrativeList(say.sentence('sektionOriginale'), found.originals.map((x) => x.name)),
        entry: found.originals.map((x) => ({ reference: x.url })) },
    ];
  }

  /* ── Who put the summary together, and who made each entry (U2-ADR-079, U2-ADR-081, U2-ADR-452). */
  function representative(b, patient) {
    const r = b.input.representative;
    if (!r) return null;
    const relations = kernel.settings('beziehungen').codes || {}, code = kernel.ownValue(relations, r.relation) ? r.relation : b.fhir.base.andereBeziehung;
    const known = kernel.ownValue(relations, code) || {}, role = kernel.ownValue(rolesOf(), r.ground), url = 'urn:uuid:' + kernel.newId();
    const sentences = (b.settings.representation || {})[(role && role.art) || 'ohne'] || b.settings.representation.ohne;
    const resource = { resourceType: 'RelatedPerson', id: url.slice(9), patient: { reference: patient },
      relationship: [{ coding: [{ system: known.system, code, display: known.displayEn }], text: (code === b.fhir.base.andereBeziehung && b.fhir.base.andereBeziehungText) || known.displayEn }]
        .concat(role && role.code ? [roleCoding(role.code)] : []),
      ...(typeof r.until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.until) ? { period: { end: r.until } } : {}),
      ...(r.name ? { name: [humanName(r.name, r.details, 'RelatedPerson.name.')] } : {}), text: b.say.narrative(r.name || b.say.sentence(sentences.noName)) };
    return { url, resource, text: r.name ? b.say.sentence(sentences.named).replace('{name}', () => r.name) : b.say.sentence(sentences.unnamed) };
  }
  /* Who made an entry, from the mark of the depot: the person, the representative who exports, or a RelatedPerson per actor and ground. null: not recorded. */
  function makerReader(b, patient, exporter, extra) {
    const made = new Map(), { fhir, say } = b, r = b.input.representative;
    return (mark) => {
      if (!mark) return null;
      if (!mark.forOther) return patient;
      const mine = !!(r && mark.byCurrent);
      if (mine && exporter !== patient && (mark.ground || null) === (r.ground || null)) return exporter;
      const key = mark.by + '|' + (mark.ground || '');
      if (!made.has(key)) {
        const other = fhir.base.andereBeziehung, known = kernel.ownValue(kernel.settings('beziehungen').codes || {}, other) || {};
        const role = (kernel.ownValue(rolesOf(), mark.ground) || {}).code, name = mine ? r.name : '', url = 'urn:uuid:' + kernel.newId();
        extra.push({ fullUrl: url, resource: { resourceType: 'RelatedPerson', id: url.slice(9), patient: { reference: patient },
          relationship: [{ coding: [{ system: known.system, code: other, display: known.displayEn }] }].concat(role ? [roleCoding(role)] : []),
          ...(name ? { name: [{ text: name }] } : {}), text: say.narrative(name || say.sentence('vertretungOhneName')) } });
        made.set(key, url);
      }
      return made.get(key);
    };
  }
  const provenance = (fields) => { const fullUrl = 'urn:uuid:' + kernel.newId(); return { fullUrl, resource: { resourceType: 'Provenance', id: fullUrl.slice(9), ...fields } }; };
  /* One Provenance per change of an entry. The names of the changed details stand only in the text; the kernel has checked them. */
  function changesOf(b, notRecorded, makerOf) {
    const codes = b.mapping.herkunftJeAenderung || {}, out = [], by = (code, who) => ({ type: { coding: [{ system: codes.teilnehmerSystem || '', code: code || '' }] }, who });
    for (const { fullUrl } of b.entries) {
      const origin = b.origins.get(fullUrl);
      if (!origin || notRecorded(fullUrl)) continue;
      let first = true;
      for (const mark of origin.changes) {
        const maker = makerOf(mark), agent = [];
        if (mark.imported && mark.shortSource) agent.push(by(codes.urheber, { display: mark.shortSource }));
        if (maker) agent.push(by(mark.imported ? codes.eingetragen : codes.urheber, { reference: maker }));
        if (agent.length) {
          out.push(provenance({ target: [{ reference: fullUrl }], ...(mark.time && codes.zeitElement ? { [codes.zeitElement]: mark.time } : {}), recorded: mark.time || b.input.created,
            activity: { coding: [{ system: codes.taetigkeitSystem || '', code: (first && !mark.changed ? codes.anlegen : codes.aendern) || '' }] }, agent,
            ...(mark.names.length ? { text: b.say.narrative(enumeration(mark.names, b.say.wording)) } : {}) }));
        }
        first = false;
      }
    }
    return out;
  }

  /* An empty section says why (U2-ADR-105 addendum): `withheld` without a sentence when the summary does not carry a value that is there, `notasked` with the
     sentence when nothing is entered. Never `nilknown`: nobody asked. */
  const sectionKinds = (b) => list(b.settings.abschnitte);
  function sectionWriter(b) {
    const { fhir, say } = b, short = (url) => { const e = b.entries.find((x) => x.fullUrl === url); return e ? kernel.plainText(e.resource.text && e.resource.text.div) : ''; };
    return (title, code, refs, heading, emptySentence, field) => {
      const held = !refs.length && b.read(field).withheld === true;
      return { title, code: { coding: [{ system: fhir.system('loinc'), code }] },
        text: refs.length ? say.narrativeList(heading, refs.map(short)) : say.narrative(held ? title : emptySentence),
        ...(refs.length ? { entry: refs.map((reference) => ({ reference })) } : { emptyReason: held ? { coding: [fhir.code('zurueckgehalten')] }
          : { coding: [{ ...fhir.code('nichtGefragt'), display: b.settings.leergrundNichtGefragt }], text: emptySentence } }) };
    };
  }

  function build(input) {
    const b = builder(input), { fhir, say, settings, entries, origins } = b, created = input.created;
    const patient = b.place(patientOf(input.person, fhir, say, fhir.profile('patient')));
    const refs = { allergies: allergies(b, patient), medications: medications(b, patient), conditions: conditions(b, patient), procedures: procedures(b, patient), devices: devices(b, patient) };
    const tables = tableSections(b, patient);
    expresslyNone(b, patient, refs);
    const pregnant = pregnancy(b, patient), alerts = wandering(b, patient), directives = declarations(b, patient);
    const fromOccasion = occasionSections(b, patient, entries[0].resource);
    const found = results(b, patient), fromOriginal = new Set(found.changes.flatMap((x) => x.targets.concat([x.binary])));

    const section = sectionWriter(b), titles = kernel.terms('sektionen') || {}, own = {};
    for (const [target, urls] of [['AllergyIntolerance.code', refs.allergies], ['MedicationStatement.medicationCodeableConcept', refs.medications], ['Condition.code', refs.conditions],
      ['Procedure.code', refs.procedures], ['Device.type', refs.devices]]) own[b.fieldAt(target)] = urls;
    const optional = (title, code, urls, heading) => (urls.length ? [section(title, code, urls, say.sentence(heading), '')] : []);
    const sections = sectionKinds(b).map((kind) => section(kind.titel, kind.loinc, own[kind.feldId], say.sentence(kind.ueberschrift), say.sentence(kind.leer), kind.feldId))
      .concat(fromOccasion, tables.map((t) => section(t.title, t.code, t.refs, (t.sentence && say.sentence(t.sentence)) || t.title, '')), resultSections(b, found),
        optional(titles.alerts, settings.sections.alerts, alerts, 'sektionWarnungen'), optional(titles.schwangerschaft, settings.sections.pregnancy, pregnant, 'sektionSchwangerschaft'),
        optional(titles.advanceDirectives, settings.sections.advanceDirectives, directives, 'sektionVorsorge'));

    const composition = { resourceType: 'Composition', status: 'final', meta: { profile: [fhir.profile('composition'), fhir.profile('compositionEps')] },
      identifier: { system: fhir.system('uri'), value: 'urn:uuid:' + kernel.newId() }, type: { coding: [fhir.code(settings.documentCode)] }, subject: { reference: patient }, date: created,
      author: [{ reference: patient }], language: say.language, title: settings.titel, section: sections,
      /* A translation that nobody has reviewed yet says so in the document itself. */
      text: say.narrative(say.sentence('komposition') + (reviewed(say.language) ? '' : ' ' + say.sentence('uebersetzungUngeprueft'))) };
    const compositionUrl = 'urn:uuid:' + kernel.newId(), extra = [], acting = representative(b, patient);
    /* In the delegated case the representative is the author, which also makes the RelatedPerson reachable from the composition. */
    if (acting) { extra.push({ fullUrl: acting.url, resource: acting.resource }); composition.author = [{ reference: acting.url }]; }
    const exporter = acting ? acting.url : patient, onBehalf = acting ? { onBehalfOf: { reference: patient } } : {};

    const latest = (url) => (origins.get(url) || {}).latest || null, imported = (url) => !!(latest(url) && latest(url).imported);
    /* An entry with its own mark that is missing: the origin is not recorded, so no element and no Provenance states one. */
    const notRecorded = (url) => !!(origins.get(url) && origins.get(url).own && !origins.get(url).latest);
    const makerOf = makerReader(b, patient, exporter, extra);
    for (const { fullUrl, resource } of entries) {
      if (imported(fullUrl) || fromOriginal.has(fullUrl)) continue;
      const maker = origins.has(fullUrl) ? makerOf(latest(fullUrl)) : exporter;
      if (!maker) continue;
      for (const element of kernel.ownValue(ENTERED_BY, resource.resourceType) || []) {
        if (resource[element] === undefined) resource[element] = element === 'performer' ? [{ reference: maker }] : { reference: maker };
      }
    }
    const changes = changesOf(b, notRecorded, makerOf);
    /* Entries taken over from a file: the source is their author, the person only brought them in. */
    const bySource = new Map();
    for (const { fullUrl } of entries) {
      if (!imported(fullUrl)) continue;
      const source = latest(fullUrl).source;
      if (!bySource.has(source)) bySource.set(source, []);
      bySource.get(source).push(fullUrl);
    }
    for (const [source, urls] of bySource) {
      extra.push(provenance({ target: urls.map((reference) => ({ reference })), recorded: created, agent: (source ? [{ type: { coding: [fhir.code('urheber')] }, who: { display: source } }] : [])
        .concat([{ type: { coding: [fhir.code('eintragend')] }, who: { reference: exporter }, ...onBehalf }]) }));
    }
    const codes = b.mapping.ergebnisse || {};
    for (const x of found.changes) {
      extra.push(provenance({ target: x.targets.map((reference) => ({ reference })), recorded: created,
        activity: { coding: [{ system: codes.taetigkeitSystem || '', code: codes.taetigkeit || '' }], text: say.sentence('ergebnisseAusOriginal') },
        agent: [{ type: { coding: [{ system: codes.provenanzTypSystem || '', code: codes.provenanzTyp || '' }] }, who: { reference: exporter }, ...onBehalf }],
        entity: [{ role: codes.quellenRolle || '', what: { reference: x.binary } }], text: say.narrative(say.sentence('ergebnisseAusOriginal')) }));
    }
    const targets = [compositionUrl].concat(entries.map((e) => e.fullUrl).filter((url) => !imported(url) && !notRecorded(url) && !fromOriginal.has(url)),
      extra.filter((e) => e.resource.resourceType !== 'Provenance').map((e) => e.fullUrl));
    extra.push(provenance({ target: targets.map((reference) => ({ reference })), recorded: created, activity: { coding: [fhir.code('angelegt')] },
      agent: [{ type: { coding: [fhir.code('urheber')] }, who: { reference: exporter }, ...onBehalf }], text: say.narrative(acting ? acting.text : say.sentence('zusammengestelltSelbst')) }));

    /* The composition must be the first entry; who acted and the provenance follow after the sections. */
    return { resourceType: 'Bundle', type: 'document', meta: { profile: [fhir.profile('bundle'), fhir.profile('bundleEps')] },
      identifier: { system: fhir.system('uri'), value: 'urn:uuid:' + kernel.newId() }, timestamp: created,
      entry: [{ fullUrl: compositionUrl, resource: composition }].concat(entries, extra, changes) };
  }

  /* The emergency card as a summary: the same writer, and the emergency contacts as Patient.contact (HL7 v2 table 0131). */
  function emergency(input) {
    const bundle = build(input), patient = bundle.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient'), fhir = standard();
    if (input.contacts.length) {
      patient.contact = input.contacts.map((c) => ({ relationship: [{ coding: [fhir.code('notfallkontakt')] }], telecom: [{ system: 'phone', value: c.phone }],
        ...(c.name ? { name: { text: c.name } } : {}) }));
    }
    return bundle;
  }

  /* For the page: per mandatory section why it is empty, after the same rules as the bundle. */
  function emptySections(input) {
    const b = builder(input), { say } = b;
    return sectionKinds(b).map((kind) => {
      const held = b.read(kind.feldId), title = say.sentence(kind.ueberschrift);
      const name = kernel.ownValue(b.settings.rowNames || {}, kind.art);
      const filled = name ? list(held.value).some((row) => textIn(row, name)) : list(held.entries).length > 0;
      if (filled || held.none === true) return { field: kind.feldId, title, code: null, sentence: null };
      return { field: kind.feldId, title, code: b.fhir.code(held.withheld ? 'zurueckgehalten' : 'nichtGefragt').code, sentence: held.withheld ? null : say.sentence(kind.leer) };
    });
  }

  /* ── The cover of a held original (Bundle of the type collection): the original unchanged as Binary, and a Provenance with who keeps it and passed it on
     (activity transmit, ISO 21089). The issuer is read from the original, not rebuilt. The cover is no summary, so the patient claims no profile of it. */
  function issuerOf(original) {
    const entries = list(original && original.entry), composition = entries.map((x) => x && x.resource).find((r) => r && r.resourceType === 'Composition');
    const reference = composition && Array.isArray(composition.author) && composition.author[0] && composition.author[0].reference;
    if (!reference) return null;
    const found = entries.find((x) => x && (x.fullUrl === reference || (x.resource && reference === x.resource.resourceType + '/' + x.resource.id))), r = found && found.resource;
    if (!r || typeof r.name !== 'string' || !r.name) return null;
    return { display: r.name, ...(Array.isArray(r.identifier) && r.identifier[0] ? { identifier: r.identifier[0] } : {}) };
  }
  function custody(input) {
    const fhir = standard(), say = speaker(''), entries = [], put = bundled(entries), { original } = input;
    const binary = put({ resourceType: 'Binary', contentType: input.mime || originalCode('originalMime'), data: input.base64 });
    const patient = put(patientOf(input.person, fhir, say, ''));
    const keeper = { type: { coding: [fhir.code('verwahrend')] }, who: { reference: patient } };
    if (input.onBehalf) {
      keeper.who = { reference: put({ resourceType: 'RelatedPerson', patient: { reference: patient } }) };
      keeper.onBehalfOf = { reference: patient };
    }
    const issuer = issuerOf(original);
    put({ resourceType: 'Provenance', target: [{ reference: binary }], recorded: input.created, activity: { coding: [fhir.code('weitergegeben')] },
      agent: (issuer ? [{ type: { coding: [fhir.code('urheber')] }, who: issuer }] : []).concat([keeper]),
      ...(original && original.identifier ? { entity: [{ role: originalCode('quellenRolle'), what: { identifier: original.identifier } }] } : {}) });
    return { resourceType: 'Bundle', type: 'collection', timestamp: input.created, entry: entries };
  }

  /* The fields that a summary asks for, by the module: those of the sections, and those whose entries are resources of their own. */
  function fieldsAsked() {
    const mapping = kernel.companion().zuordnung || {};
    return [...new Set(list(mapping.ipsFelder).concat(list(mapping.ressourcen).map((t) => t && typeof t.ressource === 'string' && t.feld)).filter((f) => typeof f === 'string'))];
  }

  /* The part of a bundle that a demo shows: the entries of the kinds that the module names, each one unchanged. Without a bundle null. */
  function excerpt({ document, kinds }) {
    if (!document || !Array.isArray(document.entry)) return null;
    return { resourceType: document.resourceType, meta: document.meta, entry: document.entry.filter((e) => e && e.resource && kinds.includes(e.resource.resourceType)) };
  }

  const finished = (write) => Object.freeze({ input: 'finished', write });
  return Object.freeze({
    mechanics: Object.freeze({ 'fhir-ips.baue@1': Object.freeze({ input: 'summary', build }) }),
    internal: Object.freeze({
      'document.lines': finished(write), 'document.date-pattern': finished(datePattern), 'document.fields': finished(fieldsAsked), 'document.excerpt': finished(excerpt),
      'fhir.narrative': finished((text) => speaker('').narrative(text)), 'fhir.patient-name': finished((name) => name || speaker('').sentence('patient')),
      'fhir.gender-extension': finished(officialGender), 'fhir.custody': Object.freeze({ input: 'custody', write: custody }),
      'fhir-ips.languages': finished(languages), 'fhir-ips.default-language': finished(standardLanguage), 'fhir-ips.language': finished(standardLanguage),
      'fhir-ips.translation-reviewed': finished(reviewed),
      'document.empty-sections': Object.freeze({ input: 'summarySections', write: emptySections }),
      'fhir-ips.emergency': Object.freeze({ input: 'cardSummary', write: emergency }),
    }),
  });
}
