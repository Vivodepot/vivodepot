/* A clinical document (FHIR R4 document bundle: laboratory report, discharge report, patient summary) as the depot shows it (U2-ADR-076). One reading
   serves the view and the PDF: the document lies in the depot as an original, and this file only says what it carries. Nothing is derived or calculated;
   a missing detail stays empty, an unknown kind of resource is named, not swallowed. References are followed only inside the bundle, never
   outwards. The passages of the issuer are markup from a foreign source: they leave this file as they stand (`markup`), the kernel alone rebuilds
   them from its list of allowed tags, draws them and formats the days (`{ day }`).
   Probes: tests/fhir-struktur-render.test.js, tests/mappe-med-dokument-pdf.test.js.
   Rules for these files: tools/lib/format-code.js.

   Standard: HL7 FHIR R4 (4.0.1) */
function format_fhir_document(kernel) {
  'use strict';
  /* Limits for a foreign document: levels of nested sections, sections, rows of one section. */
  const LIMITS = Object.freeze({ depth: 8, sections: 200, rows: 200 });

  const list = (value) => (Array.isArray(value) ? value : []);
  const day = (value) => { const m = /^\d{4}-\d{2}-\d{2}/.exec(String(value || '')); return m ? m[0] : ''; };
  const firstDisplay = (coding) => ((Array.isArray(coding) && coding[0] && coding[0].display) ? String(coding[0].display) : '');
  const codeText = (concept) => ((concept && typeof concept === 'object') ? String(concept.text || firstDisplay(concept.coding) || '') : '');
  const markupOf = (narrative) => ((narrative && typeof narrative.div === 'string') ? narrative.div : '');
  const titleOf = (part) => ((typeof part.title === 'string') ? part.title.trim() : '');

  /* ── One measured value ── */
  function analyte(o) { const c = o.code || {}; return String(c.text || firstDisplay(c.coding) || ''); }
  /* The unit to read: its text, else the UCUM code without square brackets (mm[Hg] becomes mmHg). */
  function unit(q) {
    if (q && typeof q.unit === 'string' && q.unit.trim()) return q.unit.trim();
    return (q && typeof q.code === 'string') ? q.code.replace(/[\[\]]/g, '').trim() : '';
  }
  function measured(q) {
    if (!q || q.value == null || q.value === '') return '';
    const u = unit(q);
    return String(q.value) + (u ? ' ' + u : '');
  }
  /* Several parts (blood pressure) stay apart: each as delivered, nothing added up. */
  function measuredValues(o) {
    if (!o || typeof o !== 'object') return [];
    const own = ownValue(o);
    return own ? [own] : list(o.component).map((part) => {
      const value = part && typeof part === 'object' ? measuredValue(part) : '', name = value ? analyte(part) : '';
      return name ? name + ' ' + value : value;
    }).filter(Boolean);
  }
  const measuredValue = (o) => kernel.listedGroups(measuredValues(o));
  function ownValue(o) {
    const quantity = o.valueQuantity;
    if (quantity && quantity.value != null && quantity.value !== '') return measured(quantity);
    if (typeof o.valueString === 'string') return o.valueString;
    if (o.valueCodeableConcept) return String(o.valueCodeableConcept.text || firstDisplay(o.valueCodeableConcept.coding) || '');
    if (Number.isInteger(o.valueInteger)) return String(o.valueInteger);
    if (typeof o.valueBoolean === 'boolean') return String(o.valueBoolean);
    if (o.valueRatio) { const top = measured(o.valueRatio.numerator), below = measured(o.valueRatio.denominator); if (top || below) return top + ' / ' + below; }
    if (o.valueRange) { const low = measured(o.valueRange.low), high = measured(o.valueRange.high); if (low || high) return low + '–' + high; }
    return '';
  }
  function referenceRange(o) {
    const range = list(o.referenceRange)[0];
    if (!range) return '';
    if (range.text) return String(range.text);
    const low = (range.low && range.low.value != null) ? range.low.value : '', high = (range.high && range.high.value != null) ? range.high.value : '';
    if (low === '' && high === '') return '';
    const u = (range.low && (range.low.code || range.low.unit)) || (range.high && (range.high.code || range.high.unit)) || '';
    return String(low) + '–' + String(high) + (u ? ' ' + u : '');
  }
  function interpretation(o) {
    const first = list(o.interpretation)[0];
    return first ? String(first.text || firstDisplay(first.coding) || '') : '';
  }
  const measurement = (o) => ({ analyte: analyte(o), value: measuredValue(o), day: day(o.effectiveDateTime || (o.effectivePeriod && o.effectivePeriod.start)),
    range: referenceRange(o), interpretation: interpretation(o) });

  /* ── One row per resource: what was read (`read`) and what the view shows, the first piece emphasised (`shown`) ── */
  function medication(r, element, resolve) {
    let substance = codeText(r.medicationCodeableConcept);
    if (!substance && r.medicationReference) {
      const found = resolve(r.medicationReference.reference);
      if (found && found.resourceType === 'Medication') substance = codeText(found.code);
    }
    return { substance, dosage: kernel.dosageText(r, element), status: String(r.status || '') };
  }
  const stay = (r) => ({ kind: String((r.class && (r.class.display || r.class.code)) || ''), from: day(r.period && r.period.start), until: day(r.period && r.period.end) });
  /* The name of an element that the module gives (`elements` of the entry fhir). Without it a detail would be missing without a word, so the call stops. */
  function elementNamed(key) {
    const name = (kernel.settings('fhir').elements || {})[key];
    if (!name) throw new Error('fhir-element-missing');
    return name;
  }
  function vaccination(r) {
    const applied = list(r.protocolApplied)[0] || {};
    const read = { vaccine: codeText(r.vaccineCode), date: day(r.occurrenceDateTime), status: String(r.status || '') };
    const lot = r[elementNamed('lot')], against = list(applied[elementNamed('against')]).map(codeText).filter(Boolean);
    const dose = applied.doseNumberPositiveInt != null ? applied.doseNumberPositiveInt : applied.doseNumberString;
    if (against.length) read.against = kernel.listed(against);
    if (dose != null && String(dose).trim()) read.dose = String(dose);
    if (lot) read.lot = String(lot);
    return read;
  }
  /* `shown` names the details in their order; a name in `days` is a day. Codes without a text (status, criticality) are read but not shown: they
     stand in the document. */
  const ROWS = Object.freeze({
    AllergyIntolerance: { shown: ['substance', 'reaction'], days: [], read: (r) => ({ substance: codeText(r.code), criticality: String(r.criticality || ''),
      reaction: kernel.listed(list(r.reaction).flatMap((x) => list(x && x.manifestation).map(codeText)).filter(Boolean)), status: codeText(r.clinicalStatus) }) },
    MedicationStatement: { shown: ['substance', 'dosage'], days: [], read: (r, resolve) => medication(r, 'dosage', resolve) },
    MedicationRequest: { shown: ['substance', 'dosage'], days: [], read: (r, resolve) => medication(r, 'dosageInstruction', resolve) },
    Condition: { shown: ['diagnosis', 'onset'], days: ['onset'], read: (r) => ({ diagnosis: codeText(r.code), status: codeText(r.clinicalStatus),
      onset: day(r.onsetDateTime || (r.onsetPeriod && r.onsetPeriod.start)) }) },
    Immunization: { shown: ['vaccine', 'against', 'date', 'dose', 'lot'], days: ['date'], read: vaccination },
    Observation: { shown: [], days: [], read: measurement },
    Procedure: { shown: ['procedure', 'date'], days: ['date'], read: (r) => ({ procedure: codeText(r.code),
      date: day(r.performedDateTime || (r.performedPeriod && r.performedPeriod.start)) }) },
    Device: { shown: ['device'], days: [], read: (r) => ({ device: codeText(r.type) || String((list(r.deviceName)[0] && r.deviceName[0].name) || '') }) },
    Encounter: { shown: ['kind', 'from', 'until'], days: ['from', 'until'], read: stay },
    DiagnosticReport: { shown: ['report', 'date', 'result'], days: ['date'], read: (r) => ({ report: codeText(r.code),
      date: day(r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued), result: String(r.conclusion || '') }) },
  });
  function rowOf(resource, resolve) {
    const kind = kernel.ownValue(ROWS, resource.resourceType);   /* own keys only: 'toString' is no kind of resource */
    if (!kind) return null;
    const read = kind.read(resource, resolve);
    const row = { type: resource.resourceType, read, shown: kind.shown.filter((name) => read[name]).map((name) => (kind.days.includes(name) ? { day: read[name] } : { text: read[name] })) };
    if (resource.resourceType === 'Observation') row.measurement = read;
    return row;
  }

  /* ── The document ── */
  function shortName(person) {
    const name = list(person.name)[0];
    if (!name) return '';
    if (name.text) return String(name.text);
    return [].concat(list(name.given), name.family ? [name.family] : []).map(String).join(' ').trim();
  }
  function fullName(resource) {
    if (!resource) return '';
    if (typeof resource.name === 'string') return resource.name.trim();
    const name = list(resource.name)[0];
    if (!name) return '';
    if (typeof name.text === 'string' && name.text.trim()) return name.text.trim();
    return [].concat(list(name.prefix), list(name.given), name.family ? [name.family] : []).join(' ').trim();
  }

  /* The sections in the order of the document with the resources they point to. */
  function structure(composition, entries) {
    const byUrl = new Map(), byId = new Map(), named = new Set(), sections = [];
    for (const e of entries) {
      const r = e && e.resource;
      if (!r || typeof r !== 'object') continue;
      if (typeof e.fullUrl === 'string' && e.fullUrl) byUrl.set(e.fullUrl, r);
      if (typeof r.resourceType === 'string' && typeof r.id === 'string') byId.set(r.resourceType + '/' + r.id, r);
    }
    const resolve = (reference) => ((typeof reference === 'string' && reference && (byUrl.get(reference) || byId.get(reference))) || null);
    const read = (part, depth) => {
      if (!part || typeof part !== 'object' || depth > LIMITS.depth || sections.length >= LIMITS.sections) return;
      const codes = list(part.code && part.code.coding).filter((c) => c && typeof c === 'object' && c.code != null && String(c.code) !== '')
        .map((c) => ({ system: String(c.system || ''), code: String(c.code) }));
      const section = { title: titleOf(part), code: codes.length ? codes[0].code : '', codes, markup: markupOf(part.text), rows: [], unknown: [], unresolved: 0, truncated: false };
      for (const e of list(part.entry)) {
        const r = resolve(e && e.reference);
        if (!r) { section.unresolved += 1; continue; }
        named.add(r);
        if (!kernel.ownValue(ROWS, r.resourceType)) { if (!section.unknown.includes(String(r.resourceType))) section.unknown.push(String(r.resourceType)); continue; }
        if (section.rows.length >= LIMITS.rows) { section.truncated = true; continue; }
        section.rows.push(rowOf(r, resolve));
      }
      sections.push(section);
      for (const inner of list(part.section)) read(inner, depth + 1);
    };
    for (const part of list(composition.section)) read(part, 1);
    const subject = resolve(composition.subject && composition.subject.reference);
    const patient = (subject && subject.resourceType === 'Patient') ? subject : null;
    const author = list(composition.author)[0], authorResource = author && resolve(author.reference);
    const head = {
      patient: patient ? shortName(patient) : '',
      issuer: String((authorResource && (authorResource.name && typeof authorResource.name === 'string' ? authorResource.name : shortName(authorResource))) || (author && author.display) || ''),
      day: day(composition.date),
    };
    const encounter = resolve(composition.encounter && composition.encounter.reference);
    if (encounter && encounter.resourceType === 'Encounter') head.stay = stay(encounter);
    const outside = entries.map((e) => e && e.resource).filter((r) => r && r.resourceType === 'Observation' && !named.has(r)).map((r) => rowOf(r, resolve));
    return { head, sections, outside };
  }

  /* Who issued and who keeps the document, and whom it is about: with the titles of the names, for the PDF.
     The person as pieces like `shown`: name, then the day of birth. */
  function facts(composition, entries) {
    const resources = entries.map((e) => e && e.resource).filter((r) => r && typeof r === 'object');
    const target = (reference) => {
      const e = entries.find((x) => x && x.fullUrl === reference);
      if (e) return e.resource;
      const m = /^([A-Za-z]+)\/(.+)$/.exec(String(reference || ''));
      return m ? resources.find((r) => r.resourceType === m[1] && r.id === m[2]) : null;
    };
    const nameOf = (v) => ((v && typeof v.display === 'string' && v.display.trim()) ? v.display.trim() : fullName(v && target(v.reference)));
    const patient = resources.find((r) => r.resourceType === 'Patient');
    return { issuer: kernel.listed(list(composition.author).map(nameOf).filter(Boolean)), keeper: nameOf(composition.custodian), day: day(composition.date),
      person: [{ text: fullName(patient) }, { day: day(patient && patient[elementNamed('born')]) }] };
  }

  function original(text) {
    const bundle = kernel.parseJson(String(text == null ? '' : text));
    if (!bundle || bundle.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) return null;
    const entries = bundle.entry, resources = entries.map((e) => e && e.resource);
    const measurements = resources.filter((r) => r && r.resourceType === 'Observation').map(measurement).filter((m) => m.analyte || m.value);
    const composition = resources.find((r) => r && r.resourceType === 'Composition');
    if (!composition) return { measurements };
    /* All passages of the issuer, nested ones after the section that holds them. */
    const passages = [];
    const collect = (part) => {
      if (!part || typeof part !== 'object') return;
      passages.push({ title: titleOf(part), markup: markupOf(part.text) });
      list(part.section).forEach(collect);
    };
    list(composition.section).forEach(collect);
    return Object.assign({ title: composition.title, markup: markupOf(composition.text), passages, measurements, facts: facts(composition, entries) },
      structure(composition, entries));
  }

  /* One result of a report for a list of results, in its parts: the report with its conclusion, the name with its values. The caller joins them in the
     language of its document. */
  function resultParts(text) {
    const r = kernel.parseJson(text);
    if (!r) return { name: '', values: [] };
    return r.resourceType === 'DiagnosticReport' ? { name: codeText(r.code), values: [String(r.conclusion || '')].filter(Boolean) } : { name: analyte(r), values: measuredValues(r) };
  }

  return Object.freeze({ internal: Object.freeze({ 'document.read': Object.freeze({ input: 'foreignText', write: original }),
    'document.result-parts': Object.freeze({ input: 'foreignText', write: resultParts }) }) });
}
