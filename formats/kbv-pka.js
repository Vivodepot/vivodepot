/* Patient summary of the KBV, DPE bundle (MIO Patientenkurzakte 1.0.0, U2-ADR-471): reads the enduring power of attorney back. The writer is a
   template of the format module (tools/format-module/zuordnung-format-angaben-modul.json, row of the format), the recogniser a part with settings.
   One bundle carries one power of attorney with one authorised person, so it becomes one row. Profiles and the name of the instrument come from
   the module, the target area from the settings of the provisions; which field takes which detail says the row of the format (`fields`, `place`). Probe: tests/einbettung-rueckweg-isik-kbv-pka.test.js.
   Rules for these files: tools/lib/format-code.js.

   Standard: KBV MIO Patientenkurzakte 1.0.0
   Standard: HL7 FHIR R4 (4.0.1) */
function format_kbv_pka(kernel) {
  'use strict';
  const list = (value) => (Array.isArray(value) ? value : []);
  const text = (value) => String(value || '').trim();
  const withoutVersion = (profile) => String(profile || '').split('|')[0];
  function hasProfile(resource, profile) {
    const wanted = withoutVersion(profile);
    return !!(wanted && resource && resource.meta && list(resource.meta.profile).some((claimed) => withoutVersion(claimed) === wanted));
  }

  /* The storage address of the representation; the line is what the writer puts into the sentence of the declaration. */
  function storagePlace(consent, extensionUrl, place) {
    const source = consent.sourceReference || {};
    const found = list((source._display || {}).extension).find((x) => x && x.url === extensionUrl);
    const address = (found && found.valueAddress) || null;
    if (!address) return { fields: {}, line: '' };
    const extensions = list((list(address._line)[0] || {}).extension), fields = {};
    for (const { ending, field } of place.pieces) {
      const piece = text((extensions.find((x) => x && String(x.url).endsWith(ending)) || {}).valueString);
      if (piece) fields[field] = piece;
    }
    for (const { part, field } of place.parts) if (address[part]) fields[field] = String(address[part]);
    return { fields, line: kernel.listedAsData([String(list(address.line)[0] || ''), place.parts.map(({ part }) => address[part] || '').join(' ')]) };
  }

  function parse(content, settings) {
    const bundle = kernel.parseJson(content), profiles = settings.terms || {};
    const { fields, place } = kernel.settings('kbv-pka').documents || {};
    if (!bundle || !fields || !place || !hasProfile(bundle, profiles.profilBundle)) return null;
    const resources = list(bundle.entry).map((e) => e && e.resource).filter(Boolean);
    const consent = (profile) => resources.find((r) => r.resourceType === 'Consent' && hasProfile(r, profile));
    const representation = consent(profiles.profilVertretung), declaration = consent(profiles.profilErklaerung);
    const patient = resources.find((r) => r.resourceType === 'Patient');
    const lists = [];
    if (representation) {
      const row = { instrument: settings.instrument };
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(representation.dateTime || ''))) row[fields.date] = representation.dateTime;
      const kept = storagePlace(representation, profiles.extAblageort, place);
      Object.assign(row, kept.fields);
      /* The words of the person come back only when they are not the line made from the address. */
      const words = text(((declaration && declaration.sourceReference) || {}).display);
      if (words && words !== kept.line) row[fields.words] = words;
      const names = list((representation.provision || {}).actor).map((a) => text(((a && a.reference) || {}).display)).filter(Boolean);
      if (names.length) row[fields.recipients] = names.map((name) => ({ override: name }));   /* like a name typed in (U2-ADR-072) */
      row._gleicheZeile = 'je-person';   /* the same power of attorney read twice gives no second row; the bundle names one of its persons */
      const area = kernel.area('ips-vorsorge');
      if (area) lists.push({ sektorId: area, feldId: kernel.settings('ips-vorsorge').liste, eintraege: [row] });
    }
    /* Which of the identifiers is an insurance number, the kernel decides by the form of the jurisdiction. */
    const identifiers = patient ? list(patient.identifier).map((i) => String((i && i.value) || '')) : [];
    return { angenommen: lists.length > 0, felder: [], listen: lists, personIdentifiers: identifiers };
  }

  return Object.freeze({ parts: Object.freeze({ 'kbv-pka.parse@1': Object.freeze({ needs: Object.freeze(['instrument']), parse }) }) });
}
