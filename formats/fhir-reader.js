/* Reads FHIR R4 (HL7) back into the depot: the patient summary (International Patient Summary, Bundle type document) as a proposal of fields and
   list rows, any other bundle as the plain list of its resources for a format module, one medication line for the PDF of a summary, and what a kept
   original says of itself (profiles, issuer, signature).
   Standard: HL7 FHIR R4 (4.0.1)
   What goes where comes from modules, never from this file: the mapping of the format, the tables of the companion module (details of an entry,
   resources that fill a list or a field, what is not taken over and why) and the settings `reading` of the format (names of the details of a
   medication, codes of the gender). Which area carries a field, what a template allows as a detail and how many codes an entry holds, the kernel
   says (kernel.fieldOf). The kernel drops rows that the depot already has and decides whether a document stays as an original.
   Nothing is guessed: what has no clear place is named with its reason.
   Probes: tests/ips-einlesen-ressourcen.test.js, tests/medikamentenliste-einlesen.test.js,
   tests/fhir-reader.test.js. Rules for these files: tools/lib/format-code.js. */
function format_fhir_reader(kernel) {
  'use strict';
  const RESOURCES_MAX = 1000, REFERENCE_DEPTH = 12;
  const list = (value) => (Array.isArray(value) ? value : []);
  /* A text of the file, or '' where the file has something else at this place. */
  const asText = (value) => (typeof value === 'string' ? value : '');
  const isObject = (value) => !!value && typeof value === 'object';
  const entriesOf = (bundle) => list((bundle || {}).entry);
  const resourcesOf = (bundle, kind) => entriesOf(bundle).map((e) => e && e.resource).filter((r) => r && r.resourceType === kind);
  const localAddress = (r) => [String(r.resourceType), String(r.id)].join('/');
  const own = (map, key) => (isObject(map) ? kernel.ownValue(map, key) : undefined);

  /* The readable text of a CodeableConcept: its text, else the first display. */
  function conceptText(concept) {
    if (!concept) return '';
    if (concept.text) return String(concept.text);
    const named = list(concept.coding).find((c) => c && c.display);
    return named ? String(named.display) : '';
  }

  /* All codes of a CodeableConcept in their order, each only once; a coding without system or code is left out. */
  function codesOf(coding) {
    const seen = new Set(), all = [];
    for (const c of list(coding)) {
      if (!c || typeof c.system !== 'string' || typeof c.code !== 'string') continue;
      const entry = { system: kernel.codeSystem(c.system), code: c.code };
      if (typeof c.version === 'string' && c.version) entry.version = c.version;
      const key = [entry.system, entry.code].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(entry);
    }
    return all;
  }

  /* ── One dosage as a sentence (R4 Dosage) ── */
  /* The text of the source, then in brackets what the source says in its elements and the text does not say: amount, frequency, days, time of day, as
     needed, maximum, route. If both contradict each other, both stand there. What has no words stands as it is, `element=value`; no element is left out.
     The words come from the language module (row `fhir-dosage`), without them the code stands. The sentence is stored, so its signs are the same in
     every language. Probe: tests/fhir-dosis-vollstaendig.test.js. */
  const said = (key) => kernel.surfaceText('fhir-dosage', key);
  function wordOf(key, code) {
    const pair = said(key).split('|').find((one) => one.startsWith(code + '='));
    return pair ? pair.slice(String(code).length + 1).trim() : '';
  }
  function verbatim(value, path, depth) {
    if (value === null || value === undefined || value === '') return [];
    if (typeof value !== 'object') return [path + '=' + String(value).trim()];
    if (depth > REFERENCE_DEPTH) return [path + '=' + kernel.jsonText(value)];
    if (Array.isArray(value)) return value.flatMap((x) => verbatim(x, path, depth + 1));
    const name = typeof value.url === 'string' ? value.url.split('/').pop() : '';
    return Object.keys(value).filter((k) => k !== 'id' && !(name && k === 'url')).flatMap((k) => verbatim(value[k], path + '.' + (name || k), depth + 1));
  }
  /* The words of a concept, a code without a text counts too. */
  function conceptWords(concept) {
    if (!isObject(concept)) return '';
    const named = list(concept.coding).map((c) => c && (c.display || c.code)).filter(Boolean);
    return String(concept.text || named[0] || (isObject(concept.concept) ? conceptWords({ ...concept.concept, concept: null }) : '') || '').trim();
  }
  const numberText = (value) => (typeof value === 'number' || (typeof value === 'string' && value.trim()) ? String(value).trim() : '');
  /* The word for a unit of time: one of them, several as a duration ("for 10 days"), or several after "in" ("once in 2 days"). */
  const timeWord = (key, code) => wordOf(key, code) || String(code);
  function amountText(q) {
    if (!isObject(q)) return '';
    const unitText = (x, n) => String(x.unit || (x.code ? timeWord(n === '1' ? 'timeOne' : 'timeDuration', x.code) : '') || '').trim();
    if (q.numerator || q.denominator) {
      const above = amountText(q.numerator), below = amountText(q.denominator);
      return above && below ? above + ' / ' + below.replace(/^1 (?=.)/, '') : '';
    }
    if (q.low || q.high) {
      const from = q.low && numberText(q.low.value), to = q.high && numberText(q.high.value);
      if (from && to) {
        const a = unitText(q.low, from), b = unitText(q.high, to);
        return a && b && a !== b ? amountText(q.low) + '–' + amountText(q.high) : [from + '–' + to, b || a].filter(Boolean).join(' ');
      }
      return from ? '≥ ' + amountText(q.low) : to ? '≤ ' + amountText(q.high) : '';
    }
    const n = numberText(q.value);
    return n ? [q.comparator, n, unitText(q, n)].filter(Boolean).join(' ') : '';
  }
  /* The elements of an object one after the other. A reader gives words, null (says nothing, as asNeededBoolean false) or '' (no words, then
     verbatim). An element without a reader stands verbatim. */
  function inWords(object, readers, without) {
    const words = [], open = [];
    for (const k of Object.keys(readers).concat(Object.keys(object).filter((n) => !kernel.ownValue(readers, n)))) {
      if (object[k] === undefined || object[k] === null || without.includes(k)) continue;
      const reader = kernel.ownValue(readers, k), found = reader ? reader(object[k]) : '';
      if (Array.isArray(found) ? found.length : found) words.push(...[].concat(found)); else if (found !== null) open.push(...verbatim(object[k], k, 0));
    }
    return words.concat(open);
  }
  const objectsOf = (value) => (Array.isArray(value) ? value : [value]).filter(isObject);
  const all = (texts) => (texts.length && texts.every(Boolean) ? texts : '');
  const conceptsWords = (value) => all(objectsOf(value).map(conceptWords));
  function periodText(range) {
    const shown = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? kernel.dayShown(String(d).slice(0, 10)) : String(d || ''));
    return range && (range.start || range.end) ? (shown(range.start) + ' – ' + shown(range.end)).trim() : '';
  }
  /* The sentence of the language module with its places; without it the details themselves: "1 / wk", "maxDose=3 mg". */
  function filled(key, details, element) {
    const text = Object.keys(details).reduce((t, k) => t.replace('{' + k + '}', () => details[k]), said(key));
    return text || (element ? element + '=' : '') + Object.values(details).join(' / ');
  }
  function repeatWords(r) {
    const rest = { ...r }, first = [], span = (from, to) => [numberText(r[from]), numberText(r[to])].filter(Boolean).join('–');
    const n = span('frequency', 'frequencyMax') || '1', m = span('period', 'periodMax');
    /* Only a maximum: "at most 3 times a day". A span without its beginning (periodMax without period) stays verbatim. */
    if (numberText(r.period) && typeof r.periodUnit === 'string') {
      const sentence = m === '1' ? filled('frequency', { n, einheit: timeWord('timeOne', r.periodUnit) }) : filled('frequencyIn', { n, m, einheit: timeWord('timeAfterIn', r.periodUnit) });
      first.push(numberText(r.frequencyMax) && !numberText(r.frequency) ? filled('atMost', { menge: sentence }, 'frequencyMax') : sentence);
      for (const k of ['frequency', 'frequencyMax', 'period', 'periodMax', 'periodUnit']) delete rest[k];
    }
    const texts = (x) => (Array.isArray(x) ? x : [x]).map((one) => (isObject(one) ? kernel.jsonText(one) : String(one)));
    const own = (q) => (q && wordOf('timeOne', q.code) ? { ...q, unit: '' } : q);
    const duration = (x) => { const t = amountText(x && (x.low || x.high) ? { low: own(x.low), high: own(x.high) } : own(x)); return t ? filled('duration', { menge: t }, 'bounds') : ''; };
    const offset = numberText(r.offset), before = offset && offset !== '0' ? offset + ' ' + timeWord(offset === '1' ? 'timeOne' : 'timeDuration', 'min') + ' ' : '';
    if (Array.isArray(r.when) && r.when.length && offset) delete rest.offset;
    return first.concat(inWords(rest, {
      dayOfWeek: (x) => texts(x).map((c) => weekday(c) || 'dayOfWeek=' + c),
      when: (x) => texts(x).map((c) => before + (wordOf('when', c) || 'when=' + c)),
      timeOfDay: (x) => texts(x).map((t) => t.replace(/^(\d{2}:\d{2}):00(\.0+)?$/, '$1')),
      boundsPeriod: periodText, boundsDuration: duration, boundsRange: duration,
    }, ['id']));
  }
  /* The codes of the days in the standard, from Monday on; 1 January 2024 was a Monday. */
  const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const weekday = (code) => (DAYS.includes(code) ? new Date(Date.UTC(2024, 0, DAYS.indexOf(code) + 1)).toLocaleDateString(kernel.languages()[0], { weekday: 'long', timeZone: 'UTC' }) : '');
  /* Stands it in the text already, as words of its own and not as a part of a number or a word? "10 mg" does not stand in "110 mg". */
  function standsIn(text, words) {
    const whole = text.toLowerCase(), part = words.toLowerCase();
    for (let i = whole.indexOf(part); i >= 0; i = whole.indexOf(part, i + 1)) {
      if (!(i && /[\p{L}\p{N}.,/–-]/u.test(whole[i - 1])) && !/[\p{L}\p{N}]/u.test(whole[i + part.length] || '')) return true;
    }
    return false;
  }
  function dosageSentence(d, withInstruction) {
    if (!isObject(d)) return '';
    const atMost = (w) => { const t = all(objectsOf(w).map(amountText)); return t && t.map((x) => filled('atMost', { menge: x }, 'maxDose')); };
    const asNeeded = (reason) => (reason ? kernel.labelledAsData(said('asNeeded') || 'asNeeded', reason) : said('asNeeded') || 'asNeeded');
    const yesNo = (w) => (w === true ? asNeeded('') : w === false ? null : '');
    const text = numberText(d.text), elements = { doseQuantity: amountText, doseRange: amountText, rateQuantity: amountText, rateRange: amountText, rateRatio: amountText, type: conceptWords };
    const words = inWords(d, {
      doseAndRate: (w) => objectsOf(w).flatMap((x) => inWords(x, elements, ['id'])),
      timing: (w) => (isObject(w) ? inWords(w, { code: conceptWords, repeat: (x) => (isObject(x) ? repeatWords(x) : ''),
        event: (x) => (Array.isArray(x) ? x.map((t) => periodText({ start: t }).replace(/ –$/, '')) : '') }, ['id']) : ''),
      asNeededBoolean: yesNo, asNeeded: yesNo,
      asNeededCodeableConcept: (w) => { const reason = conceptWords(w); return reason ? asNeeded(reason) : ''; },
      asNeededFor: (w) => { const reasons = conceptsWords(w); return reasons ? asNeeded(kernel.listedAsData(reasons)) : ''; },
      route: conceptWords, site: conceptWords, method: conceptWords, additionalInstruction: conceptsWords,
      maxDosePerPeriod: atMost, maxDosePerAdministration: atMost, maxDosePerLifetime: atMost,
      ...(withInstruction ? { patientInstruction: numberText } : {}),
    }, ['id', 'text', 'sequence'].concat(withInstruction ? [] : ['patientInstruction']));
    const more = kernel.listedAsData(words.map((w) => w.trim()).filter((w, i, every) => w && every.indexOf(w) === i && !standsIn(text, w)));
    return text && more ? text + ' (' + more + ')' : text || more;
  }
  /* All dosages of a resource, in the order of the source. */
  function dosageText(r, dosages, withInstruction) {
    const never = r && r.doNotPerform === true ? ['doNotPerform=true'] : [];
    return never.concat(list(dosages).map((d) => dosageSentence(d, withInstruction))).filter(Boolean).join(' · ');
  }
  /* The whole sentence stands in the text of the first dosage, so that every format module that reads the text gets amount, frequency, "as needed"
     and every further dosage without knowing the elements. */
  function sentenceIntoText(r) {
    for (const k of ['dosage', 'dosageInstruction']) {
      const sentence = dosageText(k === 'dosageInstruction' ? r : null, r[k], true), held = list(r[k]);
      if (sentence) r[k] = [{ ...(isObject(held[0]) ? held[0] : {}), text: sentence }].concat(held.slice(1));
    }
  }
  /* The same for the view of a document (`kernel.dosageText`): the whole resource with the name of the element that holds its dosages. */
  function dosageOfText(text) { const given = kernel.parseJson(text) || {}; return dosageText(given.resource, (given.resource || {})[given.element], true); }

  /* ── One medication ── */
  /* The resource of this kind that a reference of `r` names: contained, by its full address, or as Kind/id. */
  function referenced(bundle, r, reference, kind) {
    const fits = (x) => x && x.resourceType === kind;
    const ref = asText(reference);
    if (!ref) return null;
    if (ref.charAt(0) === '#') return list(r.contained).find((x) => fits(x) && x.id === ref.slice(1)) || null;
    const found = entriesOf(bundle).find((e) => e && e.fullUrl === ref && fits(e.resource));
    return found ? found.resource : resourcesOf(bundle, kind).find((x) => localAddress(x) === ref) || null;
  }
  const medicationOf = (bundle, r) => referenced(bundle, r, ((r && r.medicationReference) || {}).reference, 'Medication');
  function referencedConcept(bundle, r) {
    const reference = r && r.medicationReference;
    if (!isObject(reference)) return null;
    const medication = medicationOf(bundle, r);
    const concept = medication ? medication.code : null;
    if (concept && conceptText(concept)) return concept;
    const display = typeof reference.display === 'string' ? reference.display.trim() : '';
    return display ? { ...concept, text: display } : null;
  }
  /* The concept behind `key`; a medication may be a reference instead. */
  function conceptOf(bundle, r, key) {
    if (key === 'medicationCodeableConcept' && !(r && r.medicationCodeableConcept)) return referencedConcept(bundle, r);
    return r ? r[key] : null;
  }
  /* Every dosage counts (0..*), each as a whole sentence. An empty element gives no detail. */
  function medicationDetails(bundle, r, names) {
    const objects = (value) => list(value).filter(isObject);
    const line = (values) => values.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean).join(' · ');
    const date = (v) => (typeof v === 'string' && /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(v.trim()) ? v.trim() : '');
    const details = {};
    const put = (name, value) => { if (value) details[name] = value; };
    const dosages = objects(r && r.dosage);
    put(names.dosage, dosageText(r, dosages, false));
    put(names.instruction, line(dosages.map((d) => d.patientInstruction)));
    put(names.reason, line(objects(r && r.reasonCode).map(conceptText)));
    put(names.note, line(objects(r && r.note).map((n) => n.text)));
    const period = r && isObject(r.effectivePeriod) ? r.effectivePeriod : {};
    put(names.start, date(period.start));
    put(names.end, date(period.end));
    const medication = r && r.medicationReference ? medicationOf(bundle, r) : null;
    if (medication && isObject(medication.form)) put(names.form, conceptText(medication.form));
    /* A strength as a ratio is not turned into words. */
    const parts = list(medication && medication.ingredient).map((i) => (i && i.itemCodeableConcept ? conceptText(i.itemCodeableConcept) : ''))
      .filter(Boolean).slice(0, names.partsMax).map((part) => Object.fromEntries([[names.part, part]]));
    if (parts.length) details[names.parts] = parts;
    return details;
  }

  /* One clinical resource as one entry; null without a readable text. `counted` hears of an unreadable entry and of codes beyond the limit. */
  function entryOf(bundle, r, key, limits, reading, counted) {
    const concept = conceptOf(bundle, r, key), text = conceptText(concept);
    if (!text) { counted.unreadable++; return null; }
    const codes = codesOf(concept.coding);
    const entry = { text };
    if (codes[0]) entry.code = codes[0];
    const further = codes.slice(1, 1 + limits.furtherCodes);
    if (further.length) entry.weitereCodes = further;
    if (codes.length > 1 + limits.furtherCodes) counted.tooMany++;
    if (r.resourceType === 'MedicationStatement') {
      const names = reading.medication;
      Object.assign(entry, medicationDetails(bundle, r, Object.assign({}, names, { partsMax: limits.parts })));
      if (r.meta && r.meta.source === names.ownPlan) entry.name = text;
    }
    return entry;
  }

  /* ── Details of an entry (companion module, `felder`): the way back of the table that writes them ── */
  /* The codes of a detail at the resource: a bare code (art 'code') or the codings of the concept. */
  function detailCodes(rule, value) {
    if (rule && rule.art === 'code') return typeof value === 'string' ? [{ system: rule.system, code: value }] : [];
    return value && Array.isArray(value.coding) ? value.coding.filter((c) => c && typeof c.code === 'string') : [];
  }
  function lastDay(date) {
    const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date);
    if (m[3]) return date;
    if (m[2]) return [date, String(new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate()).padStart(2, '0')].join('-');
    return [date, '12-31'].join('-');
  }
  /* The value that the output gives without a choice of the person; `vorgabeNachDatum` counts when the entry ended before the day of the bundle. */
  function defaultValue(rule, entry, day) {
    const after = rule.vorgabeNachDatum;
    if (after && typeof after.angabe === 'string' && kernel.calendarDate(day.slice(0, 10))) {
      const value = own(entry, after.angabe), date = kernel.calendarDate(typeof value === 'string' ? value.trim() : '');
      if (date && lastDay(date) < day.slice(0, 10)) return after.wert;
    }
    return rule.vorgabe;
  }
  /* What the resource says about itself, for the details that the template declares. The default is not set, a code outside of the table stays out. */
  function detailsOf(table, declared, r, exportedAt, entry) {
    const out = {}, day = typeof exportedAt === 'string' ? exportedAt : '';
    for (const detail of Object.keys(table || {})) {
      const rule = table[detail];
      if (!declared.includes(detail) || !rule) continue;
      if (rule.art === 'text' && typeof rule.erweiterung === 'string' && typeof rule.wertElement === 'string') {
        const extension = list(r.extension).find((x) => x && x.url === rule.erweiterung);
        const text = extension ? conceptText(extension[rule.wertElement]).trim() : '';
        if (text) out[detail] = text;
        continue;
      }
      if (typeof rule.element !== 'string') continue;
      const value = r[rule.element];
      if (rule.art === 'datum') {
        /* An earlier output of our own set its time as the beginning: the same time as the bundle is no beginning. */
        const m = typeof value === 'string' && value !== exportedAt ? /^\d{4}(-\d{2}(-\d{2})?)?/.exec(value) : null;
        if (m && kernel.calendarDate(m[0])) out[detail] = m[0];
        continue;
      }
      if (rule.art === 'text') {
        const concept = Array.isArray(value) ? value[0] : value;
        const text = concept && typeof concept.text === 'string' ? kernel.detailText(concept.text.trim()) : '';
        if (text) out[detail] = text;
        continue;
      }
      const codes = detailCodes(rule, value), values = rule.werte || {};
      const hit = Object.keys(values).find((k) => codes.some((c) => c && c.system === rule.system && c.code === values[k]));
      if (hit && hit !== defaultValue(rule, entry, day)) out[detail] = hit;
    }
    return out;
  }

  /* ── What is not taken over, with its reason (companion module, `ausschluss`) ── */
  function excludedReason(context, r) {
    if (!isObject(r)) return '';
    const rules = context.exclusions;
    for (const rule of list(rules.ablehnenWenn)) {
      const value = rule && typeof rule.element === 'string' ? r[rule.element] : undefined;
      if (value !== undefined && value !== null && !(Array.isArray(value) && !value.length) && typeof rule.grund === 'string') return rule.grund;
    }
    for (const rule of list(rules.nichtUebernehmen)) {
      if (!rule || rule.ressource !== r.resourceType || typeof rule.element !== 'string' || typeof rule.grund !== 'string') continue;
      const value = r[rule.element];
      const codes = typeof value === 'string' ? [{ code: value }] : list((value || {}).coding);
      if (codes.some((c) => c && c.code === rule.code && (!rule.system || !c.system || c.system === rule.system))) return rule.grund;
    }
    const table = own(context.details, own(context.fieldOfKind, r.resourceType));
    for (const rule of Object.values(table || {})) {
      if (!rule || typeof rule.element !== 'string' || !rule.werte || r[rule.element] === undefined || r[rule.element] === null) continue;
      const valid = Object.values(rule.werte);
      if (!detailCodes(rule, r[rule.element]).some((c) => c.system === rule.system && valid.includes(c.code))) {
        return (typeof rules.grundUngueltig === 'string' && rules.grundUngueltig) || 'status-ungueltig';
      }
    }
    return '';
  }
  const isRead = (context, kind) => typeof kind === 'string' && (!!own(context.fieldOfKind, kind) || context.tables.some((t) => t.ressource === kind));
  /* The name of an entry that is not taken over: the text of its code, else of the required part of its row, else its kind. */
  function excludedName(context, bundle, r) {
    const target = context.entries.find((t) => t.kind === r.resourceType);
    const text = target ? conceptText(conceptOf(bundle, r, target.key)) : '';
    if (text) return text;
    for (const table of context.tables) {
      if (table.ressource !== r.resourceType) continue;
      const parts = table.unterfelder || {};
      const wanted = Object.values(parts).filter((part) => part && part.pflicht).concat(list(table.einesVon).map((name) => own(parts, name)).filter(Boolean));
      for (const part of wanted) { const value = partOf(r, linkOf(bundle, r, table), part); if (value) return value; }
    }
    return String(r.resourceType || '');
  }

  /* ── Resources that fill a list or a single field (companion module, `ressourcen`) ── */
  /* A value at a path like a.b or a.0.b; a number is a place in a list. */
  function at(r, path) {
    let value = r;
    for (const step of String(path).split('.')) {
      if (value === undefined || value === null || typeof value !== 'object') return undefined;
      value = value[/^\d+$/.test(step) ? Number(step) : step];
    }
    return value;
  }
  function partValue(r, part) {
    const all = [];
    for (const path of [].concat(part.element || [])) {
      const value = at(r, path);
      let text = '';
      if (part.wert === 'jahr') { const m = typeof value === 'string' ? /^(\d{4})/.exec(value) : null; text = m ? m[1] : ''; }
      else if (part.wert === 'datum') { const m = typeof value === 'string' ? /^\d{4}(-\d{2}(-\d{2})?)?/.exec(value) : null; text = m ? kernel.calendarDate(m[0]) : ''; }
      else if (typeof value === 'string') text = value.trim();
      else if (typeof value === 'number' && Number.isFinite(value)) text = String(value);
      else if (isObject(value)) text = conceptText(value).trim();
      if (text && part.verbinden === undefined) return text;
      if (text && !all.includes(text)) all.push(text);
    }
    if (!all.length && part.wortlaut) {
      const own = list(at(r, part.wortlaut.element)).find((x) => x && x.url === part.wortlaut.url);
      return asText((own || {}).valueString).trim();
    }
    return all.join(part.verbinden);
  }
  /* What a row reads from: `verweis` names a second resource, and the parts with `amVerweis` stand there. */
  const linkOf = (bundle, r, table) => (table.verweis ? referenced(bundle, r, at(r, table.verweis.element), table.verweis.ressource) : null);
  const partOf = (r, linked, part) => partValue(part.amVerweis ? linked : r, part);
  const carries = (concept, system, code) => list((concept || {}).coding).some((c) => c && c.code === code && (!system || c.system === system));
  /* A quantity in the unit of the field, only with a number and a unit of the conversion table. */
  function quantityValue(quantity, table) {
    if (!quantity || typeof quantity.value !== 'number' || !Number.isFinite(quantity.value)) return '';
    const unit = typeof quantity.code === 'string' && quantity.code ? quantity.code : (typeof quantity.unit === 'string' ? quantity.unit : '');
    const factor = own(table.umrechnung, unit);
    return typeof factor === 'number' ? String(Number((quantity.value * factor).toFixed(3))) : '';
  }
  function choiceValue(concept, table) {
    const values = table.werte || {};
    return Object.keys(values).find((k) => carries(concept, table.werteSystem, values[k])) || '';
  }
  function rowOf(r, table, linked) {
    const row = {}, parts = table.unterfelder || {};
    for (const [name, part] of Object.entries(parts)) { const value = partOf(r, linked, part || {}); if (value) row[name] = value; }
    if (!Object.keys(row).length || Object.entries(parts).some(([name, part]) => part && part.pflicht && !row[name])) return null;
    const oneOf = list(table.einesVon);
    return !oneOf.length || oneOf.some((name) => /\S/.test(row[name] || '')) ? row : null;
  }
  /* `taken` holds the resources that got a place, also a row that the depot already has. */
  function readTables(context, bundle, handled) {
    const fields = [], lists = [], taken = new Set();
    for (const table of context.tables) {
      const place = kernel.fieldOf(table.feld, null);
      if (!place.kept) continue;
      const fitting = resourcesOf(bundle, table.ressource).filter((r) => !handled.has(r) && (!table.code || carries(r.code, table.system, table.code)) && !excludedReason(context, r));
      if (table.art === 'liste') {
        const rows = [];
        for (const r of fitting) {
          /* `nurStatus`: a device that is no longer used, or not yet, is none that the person has; it is named as not read. */
          if (Array.isArray(table.nurStatus) && !table.nurStatus.includes(r.status)) continue;
          const linked = linkOf(bundle, r, table), row = rowOf(r, table, linked);
          if (!row) continue;
          const whole = (x, paths) => !list(paths).some((path) => at(x, path) !== undefined);
          const linkedWhole = !linked || whole(linked, table.verweis.unvollstaendigMit);
          if (linked && linkedWhole) taken.add(linked);
          /* `einzeln`: more than one entry at this path, and the row holds only the first; `unvollstaendigMit`: an element that has no place
             in the row. The resource is then named as not read; for a contained one, the resource that holds it. */
          if (![].concat(table.einzeln || []).some((path) => list(at(r, path)).length > 1)
            && whole(r, table.unvollstaendigMit) && (linkedWhole || !list(r.contained).includes(linked))) taken.add(r);
          rows.push(row);
        }
        if (rows.length) lists.push({ sektorId: place.area, feldId: table.feld, eintraege: rows, onlyNew: true });
        continue;
      }
      /* One value per field: the latest resource with a readable value. */
      const withValue = fitting.map((r) => ({ r, value: table.art === 'menge' ? quantityValue(r.valueQuantity, table)
        : table.art === 'auswahl' ? choiceValue(r.valueCodeableConcept, table) : '' })).filter((x) => x.value);
      if (!withValue.length) continue;
      withValue.sort((a, b) => String(b.r.effectiveDateTime || '').localeCompare(String(a.r.effectiveDateTime || '')));
      fields.push({ sektorId: place.area, feldId: table.feld, wert: withValue[0].value });
      for (const x of withValue) taken.add(x.r);
    }
    return { fields, lists, taken };
  }

  /* ── "No known ..." (setting `reading.none`) ── */
  /* A resource with one of these codes says that there is nothing: it is no allergy, no medication and no row. It becomes the statement of the person
     that there is none (`stated`). If the file contradicts it, by another resource of the same kind or by a status of the resource itself (`unless`), the
     statement is named and not taken over. `usedBy`: the resource that says whose device it is; another device alone, such as the software that
     wrote the document, is no contradiction. `handled` holds the resources that no other step reads. */
  function noneStated(context, bundle, notTaken) {
    const stated = [], handled = new Set();
    for (const row of list(context.reading.none)) {
      const place = kernel.fieldOf(row.field, null);
      if (!place.kept) continue;
      const every = resourcesOf(bundle, row.resource);
      const found = every.filter((r) => list(row.codes).some((c) => carries(at(r, row.element), c.system, c.code)) && !excludedReason(context, r));
      if (!found.length) continue;
      let others = every.length > found.length;
      found.forEach((r) => handled.add(r));
      if (row.usedBy) {
        const addresses = new Set(entriesOf(bundle).filter((e) => e && found.includes(e.resource)).flatMap((e) => [e.fullUrl, localAddress(e.resource)]));
        const uses = resourcesOf(bundle, row.usedBy.resource), own = uses.filter((r) => addresses.has(at(r, row.usedBy.element)));
        own.forEach((r) => handled.add(r));
        others = uses.length > own.length;
      }
      const revoked = found.some((r) => list(row.unless).some((u) => list(u.codes).some((code) => carries(r[u.element], '', code))));
      const name = conceptText(at(found[0], row.element));
      if (others || revoked) notTaken.push({ name: name || place.label, grund: row.refused, ausDatei: true });
      else stated.push({ sektorId: place.area, feldId: row.field, name });
    }
    return { stated, handled };
  }

  /* ── The patient summary ── */
  /* The official gender behind the code 'other' (extension of the German base profiles), as the depot keeps it; '' without it. */
  function officialGender(patient, settings) {
    const terms = settings.genderTerms;
    if (!terms || !terms.url || !terms.system) return '';
    const extension = list((patient._gender || {}).extension).find((x) => x && x.url === terms.url && x.valueCoding && x.valueCoding.system === terms.system);
    const code = extension ? String(extension.valueCoding.code || '') : '';
    const values = kernel.settings('fhir').geschlechtAmtlich || {};
    return Object.keys(values).find((k) => values[k].code === code) || '';
  }
  /* The fields of the person, in the order of the setting `person`: a target of the mapping (kind and path) and how its value is read; null: nothing to take. On the way
     to the last step a list gives its first entry. An address that is only one text fits no field and is not taken over (U2-ADR-467). */
  /* The ways to read a value of the person (`as` in the row `reading`). The part hands them out as `readings`, and the build refuses any
     other: it reads the names here, one to a line. */
  const PERSON_VALUES = {
    text: (value) => (value ? String(value).trim() : null),
    first: (value) => (list(value)[0] ? String(list(value)[0]).trim() : null),
    /* Street and house number stay one line. */
    lines: (value) => kernel.listedAsData(list(value).filter((x) => typeof x === 'string' && x.trim())).trim() || null,
    /* A date that the rules of its field do not take gives nothing instead of nonsense; without a field there is no rule and no date. */
    date: (value, place) => (value && place.field && kernel.calendarDate(String(value).trim(), place.field, place.area)) || null,
    gender: (value, place, patient, context, settings) => {
      const read = value ? own(context.reading.gender, String(value)) : undefined;
      return (read && value === 'other' && officialGender(patient, settings)) || read || null;
    },
  };
  function personFields(context, bundle, settings) {
    const row = context.target(context.reading.person[0].target);
    if (!kernel.fieldOf(row.feld, row.sektor).kept) return [];
    const patient = resourcesOf(bundle, 'Patient').find((r) => !excludedReason(context, r));
    if (!patient) return [];
    const out = [];
    for (const { target, as } of context.reading.person) {
      const steps = target.split('.').slice(1), last = steps.pop();
      const holder = steps.reduce((value, step) => list((value || {})[step])[0], patient);
      const field = (context.target(target) || {}).feld;
      const read = own(PERSON_VALUES, as);
      if (!read) continue;
      const value = read((holder || {})[last], { field, area: row.sektor }, patient, context, settings);
      if (value !== null) out.push({ sektorId: row.sektor, feldId: field, wert: value });
    }
    return out;
  }
  /* Allergies, medication, diagnoses: every resource becomes one entry of its field. */
  function entryFields(context, bundle, notTaken, handled) {
    const out = [];
    for (const target of context.entries) {
      const place = kernel.fieldOf(target.field, target.area);
      if (!place.kept) continue;
      const counted = { unreadable: 0, tooMany: 0 }, table = own(context.details, target.field);
      const entries = [];
      for (const r of resourcesOf(bundle, target.kind)) {
        if (handled.has(r) || excludedReason(context, r)) continue;
        const entry = entryOf(bundle, r, target.key, place, context.reading, counted);
        if (entry) entries.push(Object.assign(entry, detailsOf(table, place.details, r, (bundle || {}).timestamp, entry)));
      }
      if (entries.length) out.push({ sektorId: target.area, feldId: target.field, wert: entries });
      const missing = counted.unreadable + counted.tooMany;
      if (missing) notTaken.push({ name: missing > 1 ? place.label.concat(' (', missing, ')') : place.label, grund: 'nicht-lesbar', ausDatei: true });
    }
    return out;
  }
  /* What got no place, once per kind and reason with its number. The composition is the structure of the document and no content; a Medication
     that a statement refers to is read with it; what `ausschluss` keeps out stands with its name in the other list. */
  function notRead(context, bundle, taken) {
    const counts = new Map();
    const count = (name, reason) => {
      const key = [name, reason].join('|'), found = counts.get(key) || { name, grund: reason, anzahl: 0 };
      found.anzahl++;
      counts.set(key, found);
    };
    const readWith = new Set(resourcesOf(bundle, 'MedicationStatement')
      .filter((r) => !r.medicationCodeableConcept && conceptText(conceptOf(bundle, r, 'medicationCodeableConcept'))).map((r) => medicationOf(bundle, r)));
    let patientRead = false;
    for (const e of entriesOf(bundle)) {
      const r = e && e.resource;
      if (!isObject(r) || readWith.has(r) || taken.has(r)) continue;
      if (isRead(context, r.resourceType) && excludedReason(context, r)) continue;
      const kind = typeof r.resourceType === 'string' && r.resourceType ? r.resourceType : 'ohne-typ';
      if (kind === 'Composition') continue;
      const field = own(context.fieldOfKind, kind);
      if (!field) { count(kind, 'ressource-nicht-gelesen'); continue; }
      if (!kernel.fieldOf(field, null).area) { count(kind, 'bereich-fehlt'); continue; }
      if (kind === 'Patient') { if (patientRead) count(kind, 'weiterer-patient'); patientRead = true; }
    }
    return Array.from(counts.values());
  }
  /* Where the bundle comes from: meta.source, else the name of the organisation that wrote the composition. Read, not checked. */
  function sourceOf(bundle) {
    const named = bundle.meta && typeof bundle.meta.source === 'string' ? bundle.meta.source.trim() : '';
    if (named) return named.slice(0, 200);
    const composition = resourcesOf(bundle, 'Composition')[0];
    const author = composition && list(composition.author)[0], ref = author && author.reference;
    if (!ref) return '';
    const entry = entriesOf(bundle).find((x) => x && (x.fullUrl === ref || (x.resource && ref === localAddress(x.resource))));
    const writer = entry && entry.resource;
    return writer && typeof writer.name === 'string' ? writer.name.slice(0, 200) : '';
  }
  function contextOf(settings) {
    const target = (name) => settings.mapping.find((row) => row.ziel === name) || null;
    const companion = settings.companion || {}, reading = kernel.settings(settings.format).reading;
    const entries = reading.entries.map((name) => {
      const dot = name.indexOf('.'), row = target(name);
      return { kind: name.slice(0, dot), key: name.slice(dot + 1), field: row.feld, area: row.sektor };
    });
    return { target, reading, entries, details: companion.felder || {}, exclusions: companion.ausschluss || {},
      fieldOfKind: Object.fromEntries([['Patient', target(reading.person[0].target).feld]].concat(entries.map((e) => [e.kind, e.field]))),
      tables: list(companion.ressourcen).filter((t) => t && typeof t.ressource === 'string' && typeof t.feld === 'string') };
  }
  function parse(content, settings) {
    const bundle = kernel.parseJson(content);
    if (!bundle) return null;
    const context = contextOf(settings), notTaken = [];
    const person = personFields(context, bundle, settings);
    for (const e of entriesOf(bundle)) {
      const r = e && e.resource;
      if (!isObject(r) || !isRead(context, r.resourceType)) continue;
      const reason = excludedReason(context, r);
      if (reason) notTaken.push({ name: excludedName(context, bundle, r), grund: reason, ausDatei: true });
    }
    const none = noneStated(context, bundle, notTaken);
    const entries = entryFields(context, bundle, notTaken, none.handled), further = readTables(context, bundle, none.handled);
    none.handled.forEach((r) => further.taken.add(r));
    const fields = person.concat(entries, further.fields);
    return { angenommen: fields.length > 0 || further.lists.length > 0 || none.stated.length > 0, felder: fields, listen: further.lists, expresslyNone: none.stated,
      verworfene: notRead(context, bundle, further.taken), amOriginal: [], verworfeneFelder: notTaken, quelle: sourceOf(bundle) };
  }

  /* One medication statement as the entry that an import would make: the PDF of a summary shows the same line as the screen. */
  function medicationEntry(resource, format) {
    return entryOf(null, resource, 'medicationCodeableConcept', kernel.fieldOf('', null), kernel.settings(format).reading, { unreadable: 0, tooMany: 0 });
  }

  /* ── What a kept original says of itself ── */
  /* The profiles that a document claims; null when the file is no bundle of the type document or claims none. */
  function profilesOf(content) {
    const bundle = kernel.parseJson(content);
    if (!bundle || bundle.resourceType !== 'Bundle' || bundle.type !== 'document' || !bundle.meta || !Array.isArray(bundle.meta.profile)) return null;
    return bundle.meta.profile.map((claimed) => String(claimed));
  }
  const isCollection = (content) => (kernel.parseJson(content) || {}).resourceType === 'Bundle';
  /* A bundle with the profile that a module names: at the bundle, or with `resource` at one of its resources of that type. `marker` is a piece of
     text that must stand in the file, so that a large file of another kind is not parsed. */
  function carriesProfile(content, given) {
    if (typeof given.marker !== 'string' || !content.includes(given.marker)) return false;
    const bundle = kernel.parseJson(content), wanted = String(given.profile || '').split('|')[0];
    const carries = (o) => !!wanted && !!o && !!o.meta && list(o.meta.profile).some((claimed) => String(claimed).split('|')[0] === wanted);
    if (!bundle || bundle.resourceType !== 'Bundle') return false;
    return given.resource ? resourcesOf(bundle, given.resource).some(carries) : carries(bundle);
  }
  /* Who wrote the document: the first organisation with a name, else a practitioner, else the display of the author; '' when none is named. */
  function issuerOf(content) {
    const all = entriesOf(kernel.parseJson(content)).map((e) => e && e.resource).filter(Boolean);
    const organisation = all.find((r) => r.resourceType === 'Organization' && r.name);
    if (organisation) return String(organisation.name).trim();
    const practitioner = all.find((r) => r.resourceType === 'Practitioner' && list(r.name)[0]);
    if (practitioner) { const n = practitioner.name[0]; return [(n.given || []).join(' '), n.family].filter(Boolean).join(' ').trim(); }
    const composition = all.find((r) => r.resourceType === 'Composition'), author = list((composition || {}).author)[0];
    return author && author.display ? String(author.display).trim() : '';
  }
  /* Is a signature there: at the bundle or at a provenance in it? Its presence only; nothing is checked. */
  function isSigned(content) {
    const o = kernel.parseJson(content);
    if (!isObject(o)) return false;
    return !!o.signature || list(o.entry).some((x) => !!(x && x.resource && x.resource.resourceType === 'Provenance' && x.resource.signature));
  }

  /* ── A bundle of any kind as the list of its resources ── */
  /* The guide behind a profile: its address without the last two steps (kind and name of the profile) and without the version. */
  function profileBase(url) {
    if (typeof url !== 'string') return '';
    const steps = url.split('|')[0].split('/');
    return steps.length > 5 && /^https?:$/.test(steps[0]) ? steps.slice(0, -2).join('/') : '';
  }
  const basesOf = (r) => Array.from(new Set(list(((r || {}).meta || {}).profile).map(profileBase).filter(Boolean)));
  /* A copy without recursion: a deeply nested file must not end the reading. Own keys of any name stay plain keys. */
  function copy(value) {
    const nodes = [value], copies = new Map();
    for (const node of nodes) for (const part of Object.values(node)) if (isObject(part)) nodes.push(part);
    const copied = (part) => (isObject(part) ? copies.get(part) : part);
    for (const node of nodes.reverse()) {
      copies.set(node, Array.isArray(node) ? node.map(copied) : Object.fromEntries(Object.entries(node).map(([key, part]) => [key, copied(part)])));
    }
    return copies.get(value);
  }
  /* Every resource carries the bases of its profiles; a reference into the bundle or into `contained` carries a copy of its target. One step is
     resolved, so no circle can arise. */
  /* What is completed in every resource before a module reads it; the reader itself names no element. */
  const RESOURCE_STEPS = [sentenceIntoText];
  function readResources(content) {
    const bundle = kernel.parseJson(content);
    if (!isObject(bundle) || Array.isArray(bundle) || !Array.isArray(bundle.entry)) return null;
    const entries = bundle.entry.slice(0, RESOURCES_MAX).filter((e) => isObject(e) && isObject(e.resource) && !Array.isArray(e.resource));
    const byAddress = new Map();
    for (const e of entries) {
      const r = e.resource;
      if (typeof e.fullUrl === 'string' && e.fullUrl) byAddress.set(e.fullUrl, r);
      if (typeof r.resourceType === 'string' && typeof r.id === 'string') byAddress.set([r.resourceType, r.id].join('/'), r);
    }
    function resolve(node, root, depth) {
      if (!isObject(node) || depth > REFERENCE_DEPTH) return;
      if (Array.isArray(node)) { for (const part of node) resolve(part, root, depth + 1); return; }
      for (const key of Object.keys(node)) {
        if (key === '#ziel' || key === 'contained') continue;
        resolve(node[key], root, depth + 1);
      }
      const ref = node.reference;
      if (typeof ref !== 'string' || !ref) return;
      const target = ref.charAt(0) === '#' ? list(root.contained).find((c) => c && c.id === ref.slice(1)) : byAddress.get(ref);
      if (!target || target === root) return;
      const held = copy(target);
      held['#profilBasen'] = basesOf(target);
      node['#ziel'] = held;
    }
    const resources = entries.map((e) => {
      const r = copy(e.resource);
      resolve(r, r, 0);
      for (const complete of RESOURCE_STEPS) complete(r);
      r['#profilBasen'] = basesOf(e.resource);
      return r;
    });
    const all = new Set();
    for (const r of resources) for (const base of r['#profilBasen']) all.add(base);
    return { '#typ': typeof bundle.type === 'string' ? bundle.type : '', '#profilBasen': Array.from(all), ressourcen: resources };
  }

  return Object.freeze({
    parts: Object.freeze({ 'fhir-ips.parse@1': Object.freeze({ needs: Object.freeze(['format', 'mapping']), readings: PERSON_VALUES, parse }),
      'resource-profile.detect@1': Object.freeze({ needs: Object.freeze(['marker']), detect: carriesProfile }) }),
    readers: Object.freeze({ 'fhir-ressourcen@1': Object.freeze({ read: readResources }) }),
    internal: Object.freeze({
      'document.entry': Object.freeze({ read: medicationEntry }),
      'document.dosage': Object.freeze({ input: 'foreignText', write: dosageOfText }),
      'document.profiles': Object.freeze({ original: profilesOf }),
      'document.collection': Object.freeze({ original: isCollection }),
      'document.issuer-of': Object.freeze({ original: issuerOf }),
      'document.signed': Object.freeze({ original: isSigned }),
    }),
  });
}
