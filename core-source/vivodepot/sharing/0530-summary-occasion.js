function _summaryOccasion(opt) { return opt && opt.anlass && Array.isArray(opt.anlass.felder) ? opt.anlass : null; }
function _summaryArea(format) { return _areaWithField(((formatAngaben(format).abschnitte || [])[0] || {}).feldId, { katalog: true }); }
function _valuePresent(w) {
  return Array.isArray(w) ? w.length > 0 : (typeof w === 'string' ? !!w.trim() : (w != null && w !== false && !(typeof w === 'object' && !Object.keys(w).length)));
}
/* Per field of the area: the value as this way out releases it (`value`; `yes`, the label of a choice as `shown`, the coded `entries`), and what the depot knows about
   its origin. A field that does not go out carries no value, only that something is held back (`withheld`: not part of the occasion, or sensitive with a
   value). `none`: the person said expressly that there is nothing. */
function _releasedSummaryFields(opt, format) {
  const area = _summaryArea(format), stored = (area && data && data.sektoren && data.sektoren[area]) || {}, occasion = _summaryOccasion(opt);
  const raw = opt && opt.card ? Object.fromEntries(Object.entries(stored).map(([f, w]) => [f, _cardValue(area, f, w)])) : stored;
  const chosen = occasion && new Set(occasion.felder.filter((f) => f.bereich === area).map((f) => f.feld));
  const actors = new Map(), sensitive = !!(opt && opt.sensibel);
  return Object.fromEntries(_calledFormat('document', 'fields')().map((field) => {
    const def = feldDefFuer(area, field), asked = !chosen || chosen.has(field), none = asked && ausdruecklichKeineGesetzt(area, field);
    if (!asked || (!sensitive && feldIstSensibel(def, area))) return [field, { withheld: !asked || _valuePresent(raw[field]), none }];
    const carries = feldFreigabeTraegtUnterfelder(def, area), entered = _withoutEmptiedEntries(def, raw[field], area, sensitive, carries);
    if (entered !== raw[field] && !entered.length) return [field, { withheld: true, none }];   // nothing left: as a field that stays back as a whole
    const value = _rohFuerAusgabe(def, entered, area, sensitive, carries);
    return [field, { value, yes: value === 'ja', withheld: false, none, origin: _summaryOrigin(area, field, '', actors),
      shown: typeof value === 'string' && value.trim() && (!def || def.typ === 'auswahl') ? feldWertText(def || { id: field }, value.trim()) : '',
      entries: _codeEintraege(value, area, field).map((e) => _summaryEntry(e, area, field, actors)) }];
  }));
}
/* A coded entry with its codes. `display`: the unchanged term where the system asks for it, true where the name of the entry stands for it, or missing.
   `versionOpen`: the system asks for a version and the entry has none. */
function _summaryEntry(e, area, field, actors) {
  const { codiert, code, system, version, weitereCodes, anzeigeName, ...details } = e;
  const codings = codiert ? [{ code, system, version }].concat(weitereCodes || []) : [];
  return { name: anzeigeName, coded: !!codiert, details, ...(e.chipId ? { origin: _summaryOrigin(area, field, e.chipId, actors) } : {}),
    codings: codings.map((c) => ({ system: c.system, code: c.code, version: c.version || '', versionOpen: !c.version && !!codingVersionPflicht(c.system),
      display: _codingAnzeige(c.system, c.code, true) })) };
}
/* What the depot knows about who made an entry: the latest mark, and the chain of its changes without removals. With an own id of the entry (`own`) only the marks
   of this entry count. The actor is only a number: the file has to tell actors apart, not to know them. */
function _summaryOrigin(area, field, id, actors) {
  const chain = (data && data.urheberschaft && data.urheberschaft[area] && data.urheberschaft[area][field]) || [], me = aktuellerSitzungsAkteur();
  const mark = (st) => {
    const actor = String(st.akteur || ''), forOther = actsForOther(st), time = typeof st.zeitpunkt === 'string' ? st.zeitpunkt : '';
    if (!actors.has(actor)) actors.set(actor, actors.size);
    return { imported: st.eingabeArt === 'import', source: String(st.quelle || '').trim(), shortSource: typeof st.quelle === 'string' ? st.quelle.trim().slice(0, 200) : '',
      forOther, ground: forOther ? _stempelVertretungsArt(st) : null, by: actors.get(actor), byCurrent: !!(me && st.akteur === me.personId),
      changed: st.listenAenderung === 'geaendert', names: stempelAenderungPruefen(area, field, st.aenderung),
      time: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.test(time) ? time : '' };
  };
  const latest = _entryMark(area, field, id);
  return { own: !!id, latest: latest ? mark(latest) : null, changes: (Array.isArray(chain) ? chain : [])
    .filter((st) => st && typeof st === 'object' && (id ? st.eintragId === id : !st.eintragId) && st.listenAenderung !== 'entfernt').map(mark) };
}
/* The person as `record` gives her: the caller has already taken out what is held back. The address follows U2-ADR-467, a date of birth outside the
   plausible years stays out. */
function _releasedPerson(record, format) {
  const born = personField('born'), kept = Object.assign({}, record), area = bereichMitRolle('ankerNameFelder');
  if (!_datumPlausibel(kept[born] || '', true, DATUM_JAHR_MIN_GEBURT)) delete kept[born];
  const address = anschriftFuerAusgabe(area, { sektoren: { [area]: record } });
  return { displayName: identitaetAnzeigename(record), addressInParts: address.getrennt,
    details: _releasedDetails(formatZuordnung(format).filter((z) => z.sektor === area), _withAddressRule(kept, _BEREICH_ORTE.anschriftAlt || [], address)) };
}
/* With an occasion the person carries only the details of the occasion, and those that a summary always needs (`alwaysIncluded`: name and date of birth). */
function _releasedSummaryPerson(opt, format) {
  const area = bereichMitRolle('ankerNameFelder'), raw = (area && data && data.sektoren && data.sektoren[area]) || {}, occasion = _summaryOccasion(opt);
  const always = formatAngaben(format).alwaysIncluded || [], summaryArea = _summaryArea(format);
  const asked = occasion && new Set(formatZuordnung(format).filter((z) => always.includes(z.ziel)).map((z) => z.feld)
    .concat(occasion.felder.filter((f) => f.bereich !== summaryArea).map((f) => f.feld)));
  /* Without an occasion only what the overview offered leaves; name and date of birth are mandatory and stay. */
  const needed = formatZuordnung(format).filter((z) => always.includes(z.ziel)).map((z) => z.feld), offered = (f) => !!occasion || needed.includes(f) || !auswahlBotNichtAn(area, f);
  const free = !!(opt && opt.sensibel), nameFree = _nameIstFrei(free);   // on the card the lines are released, a held-back part of the name is not
  return _releasedPerson(Object.fromEntries(Object.entries(raw).filter(([f]) => (!asked || asked.has(f)) && offered(f)
    && (_namensfelder().includes(f) ? nameFree || !_namensfeldZurueck(f, data) : free || !feldIstSensibel(feldDefFuer(area, f) || { id: f }, area)))), format);
}
/* A person whom a field points to. Marked as private she goes out without name and details; a reference to nobody is no person. Of the fields that the module
   names, a sensitive one never goes out here. */
function _releasedReference(reference, format, free) {
  const text = (w) => (typeof w === 'string' ? w.trim() : ''), id = reference && typeof reference === 'object' && typeof reference.ref === 'string' ? reference.ref : '';
  const p = (id && personZurAusgabe((Array.isArray(data.menschen) ? data.menschen : []).find((m) => m && m.id === id), undefined, free)) || null, closed = !!p && personWithheld(p);
  // A text of its own at the reference comes first, as in `personName`; otherwise the name from the filtered entry of the register.
  const name = closed ? '' : text((p && !reference.override) ? p.name : personName(reference));
  if (!p && !name) return null;
  const open = _contactRows(format).filter((z) => MENSCHEN_REGISTER_FELD.unterFelder.some((u) => u.id === z.feld && !feldIstSensibel(u)));
  return { name, details: closed || !p ? [] : _releasedDetails(open, Object.fromEntries(open.map((z) => [z.feld, text(p[z.feld])]))) };
}
/* The declarations for the case of need (U2-ADR-466), null when the occasion has none of them. Place and powers follow the release of their own detail; a power of
   attorney passes the named filter, so one for the bank stays out. `law`: the address of the law from the catalogue of the jurisdiction.
   `carried` (a set): collects the fields this part carries, for the overview before the export; the build itself names them, there is no second list. */
function _releasedDeclarations(opt, format, carried) {
  const V = formatAngaben(format), F = V.fields || {}, area = V.sektor, listId = V.liste, occasion = _summaryOccasion(opt), sensitive = !!(opt && opt.sensibel);
  /* A detail through the selector (`liste:…`, only on the emergency card) is a line of the card, not the whole instrument. */
  if (occasion && !occasion.felder.some((f) => f.bereich === area && !String(f.feld).startsWith('liste:'))) return null;
  const held = (data && data.sektoren && data.sektoren[area]) || {}, text = (w) => (typeof w === 'string' ? w.trim() : '');
  /* A field the overview did not offer does not leave. An occasion (also the emergency card) has its own list of fields: an objection in it brings along
     neither the powers of attorney nor the spouse. */
  const asked = (field, at) => (occasion ? occasion.felder.some((f) => f.bereich === at && f.feld === field) : !!carried || !auswahlBotNichtAn(at, field));
  const free = (field, at) => (sensitive || !feldIstSensibel(feldDefFuer(at || area, field), at || area)) && asked(field, at || area), def = feldDefFuer(area, listId);
  const carries = feldFreigabeTraegtUnterfelder(def, area), part = (id) => ((def && def.unterFelder) || []).find((u) => u.id === id);
  const partFree = (row, id) => sensitive || !unterfeldAusgabeSensibel(area, listId, row, part(id), carries);
  const law = (kind, place) => { const uri = _rechtsraumKatalogLesen(kind, place, 'rechtsgrundlage', 'uri'); return typeof uri === 'string' ? uri : ''; };
  // Decided on the stored row, before the release removes fields: with its type held back, a bank power of attorney would read as one for treatment.
  // The fields of the filter decide whether the row stands in the summary at all. One that is held back must not show through that: the row stays out.
  const decides = Object.keys(_eigenerWert(LIST_ROW_FILTERS, _representation().represents) || {});
  const forTreatment = (Array.isArray(held[listId]) ? held[listId] : []).filter((row) => row && (row[F.kind] !== _representation().typ || (decides.every((id) => partFree(row, id)) && _decidesOnTreatment(row))));
  const rows = free(listId) ? _rohFuerAusgabe(def, forTreatment, area, sensitive, carries) : [];
  const instruments = rows.map((row) => {
    const kind = row && row[F.kind], heading = row && _eigenerWert(formatZuordnung(format), kind), mandate = kind === _representation().typ;
    if (!heading || !_representation().typ) return null;
    const powers = (answer) => (mandate ? (V.umfang || []).filter((u) => partFree(row, u.feld) && row[u.feld] === answer).map((u) => u.satz) : []);
    return { kind, heading, mandate, form: row[F.form], changed: row[F.changed], until: row[F.until], type: row[F.type], together: row[F.together],
      place: partFree(row, F.place) ? text(row[F.place]) : '', law: law(kind, row[F.jurisdiction] == null ? _rechtsraumVorschlagswert() : row[F.jurisdiction]),
      granted: powers('ja'), refused: powers('nein'),
      persons: mandate && Array.isArray(row[F.persons]) ? row[F.persons].map((r) => _releasedReference(r, format, sensitive)).filter(Boolean) : [] };
  }).filter(Boolean);
  const O = V.objection || {}, P = V.partner || {}, objects = O.field && free(O.field) && held[O.field] === 'ja';
  const own = bereichMitRolle('ankerNameFelder'), civil = personField('civilStatus');   // the relation says the civil status of the person: only when that field goes out
  const partner = objects && P.sektor && free(P.feld, P.sektor) ? ((data.sektoren && data.sektoren[P.sektor]) || {})[P.feld] : null;
  if (carried) for (const [at, field] of [instruments.length && [area, listId], objects && [area, O.field], objects && O.since && [area, O.since],
    objects && P.sektor && [P.sektor, P.feld], objects && P.sektor && civil && [own, civil]].filter(Boolean)) carried.add(at + '.' + field);
  return { instruments, objection: objects ? { kind: _VORSORGE_NOTVERTRETUNG, law: law(_VORSORGE_NOTVERTRETUNG, _rechtsraumVorschlagswert()), since: O.since && free(O.since) ? held[O.since] : '',
    partner: partner ? _releasedReference(partner, format, sensitive) : null,
    relation: civil && free(civil, own) ? _eigenerWert(P.verhaeltnis || {}, ((data.sektoren && data.sektoren[own]) || {})[civil]) || '' : '' } : null };
}
/* The lines of an occasion with a value: `field` only for a field of the area of the summary, `block` the heading under which the occasion shows it. */
function _releasedOccasion(opt, format) {
  const occasion = _summaryOccasion(opt);
  if (!occasion) return null;
  const area = _summaryArea(format), about = occasion.anlass || {}, def = about.id ? anlassDef(about.id) : null;
  const blockOf = (field) => ((def && (def.bloecke || []).find((b) => (b.eintraege || []).some((e) => e && e.feld && typeof e.feld === 'object' && e.feld.id === field))) || {}).titel || '';
  return { title: about.titel || '', rows: occasion.felder.filter((x) => x && String(x.wert == null ? '' : x.wert).trim())
    .map((x) => ({ field: x.bereich === area ? x.feld : '', label: x.label, value: x.wert, block: blockOf(x.feld) })) };
}
/* The medical originals that the person keeps, unchanged; one marked as sensitive only when the sensitive details are released. */
function _releasedOriginals(opt) {
  return (data && Array.isArray(data.mappe) ? data.mappe : []).filter((e) => e && e.autoritativ && originalTypeOf(originalKind(e)) && (e.sensibel !== true || (opt && opt.sensibel)))
    .map((e) => ({ e, bytes: _autoritativRohBytes(e) })).filter((x) => x.bytes != null)
    .map(({ e, bytes }) => ({ name: String(e.beschriftung || ''), mime: e.mime || '', base64: bytesToBase64(bytes), content: _jsonParse(new TextDecoder().decode(bytes)) }));
}
/* Who exports for the person, as she agreed to at the export: relation, ground and end of the representation, a name only with her consent. */
function _releasedRepresentative(anker, format) {
  if (!anker || typeof anker !== 'object') return null;
  const text = (w) => (typeof w === 'string' ? w.trim() : ''), rows = _contactRows(format).filter((z) => _namensfelder().includes(z.feld));
  return { name: text(anker.name), relation: anker.beziehungCode, ground: anker.grundlage || null, until: anker.giltBis,
    details: _releasedDetails(rows, Object.fromEntries(rows.map((z) => [z.feld, text(anker[z.feld])]))) };
}
/* The summary a format is or contains (`declarations`, or `bundle.summary` of a bundle), '' without one. What it carries from areas other than its own:
   address, sex and the declarations with the persons in them. The overview offers exactly this (exportUebersichtModell).
   Probe: tests/kurzakte-angebot.test.js. */
function _summaryFormatOf(format) { const a = formatAngaben(format); return a.declarations ? format : String((a.bundle || {}).summary || ''); }
function _summaryCarries(format) {
  const area = bereichMitRolle('ankerNameFelder'), { declarations, alwaysIncluded = [] } = formatAngaben(format);
  const carried = new Set(formatZuordnung(format).filter((z) => z.sektor === area && !alwaysIncluded.includes(z.ziel)).map((z) => area + '.' + z.feld));
  _releasedDeclarations({ sensibel: true }, declarations, carried);
  return carried;
}
function _releasedSummary(opt, format) {
  const { declarations } = formatAngaben(format);   // the entry of the module for declarations and the persons in them
  return _frozenCopy({ created: _exportTime(opt && opt.jetzt), language: (opt && opt.sprache) || '', fields: _releasedSummaryFields(opt, format), person: _releasedSummaryPerson(opt, format),
    declarations: _releasedDeclarations(opt, declarations), occasion: _releasedOccasion(opt, format),
    originals: _summaryOccasion(opt) ? [] : _releasedOriginals(opt),   // an occasion gives out only its fields
    representative: _releasedRepresentative(opt && opt.anker, declarations) });
}
/* The emergency card (three conditions of 28.11.2026): exactly the lines of the card, with their label and value, released by the switch of each line; name and
   date of birth stand at the person. The contacts come from the same place as the QR code and the contact file. */
function _releasedCardSummary(now, format) {
  const identity = bereichMitRolle('ankerNameFelder');
  const felder = cardModel(true).map((z) => Object.assign({ bereich: z.sektor, feld: z.feld }, z.sektor === identity ? {} : { label: z.ausgabeLabel || z.label, wert: z.wert }));
  // The name follows the decision of the person as on the card (finding NOTFALL-AUSGABE-NENNT-ZURUECKGEHALTENEN-NAMEN, 22.12.2026).
  return Object.freeze({ ..._mitGefiltertenNamen(() => _releasedSummary({ jetzt: now, sensibel: true, card: true, anlass: { anlass: { titel: _cardText('title') }, felder } }, format)),
    contacts: Object.freeze(cardContacts().map((k) => Object.freeze({ name: k.name || '', phone: k.tel }))) });
}
/* The original that the person keeps, for a format file: its content, its bytes, and what the kernel adds (time, who acts). */
function _keptOriginal(e, now) {
  const bytes = _autoritativRohBytes(e);
  if (bytes == null) return null;
  return { original: _jsonParse(new TextDecoder().decode(bytes)), base64: bytesToBase64(bytes), created: _exportTime(now), onBehalf: !!imSubKontext() };
}
/* A held original with its cover: the original unchanged, and who keeps it. Of the person it says what a summary without the sensitive details says. */
function _releasedCustody(opt, format) {
  const e = mappeEintrag(opt.id);
  if (!e || !e.autoritativ) throw new Error('verwahrung-kein-original');
  const kept = _keptOriginal(e, opt.now);
  if (!kept) throw new Error('verwahrung-ohne-bytes');
  return _frozenCopy({ ...kept, mime: e.mime || '', person: _releasedSummaryPerson(null, format) });
}
/* Why a mandatory section of the summary is empty, for the page: [{ feldId, titel, code: 'withheld' | 'notasked' | null, satz }] in the order of the document,
   after the rules of the document itself. `opts` as for the export; the language is the one of the product. */
function summarySectionsEmpty(opts) {
  return _calledFormat('document', 'empty-sections')(Object.assign({}, opts, { sprache: opts && typeof opts.sprache === 'string' ? opts.sprache : textsatzSpracheAktiv() }))
    .map((s) => ({ feldId: s.field, titel: s.title, code: s.code, satz: s.code === 'withheld' ? STRINGS.zurueckgehaltenVorhanden : s.sentence }));
}
function _listEntryText(field, entry) {
  const area = _areaWithField(field), def = area ? feldDefFuer(area, field) : null;
  return codeChipKlartext(def && def.codeListe ? liesCodeListe(def.codeListe) : null, entry);
}
function _formatArea(def) {
  const id = def && def.sektor, place = typeof id === 'string' && id ? Object.keys(FORMAT_AREAS).find((k) => _BEREICH_ORTE[k] === id) : null;
  if (!place) throw new Error('format-area-missing');
  return _eigenerWert(FORMAT_AREAS, place);
}
/* The due dates of documents and handovers, one source for the calendar file and its PDF. Only entries with a computed due date (U2-ADR-118);
   a handover keeps its own name, a document gets the sentence that the module of the format names (`texte.dueDate`). */
function _releasedDueDates(format) {
  const title = STRINGS[(formatAngaben(format).texte || {}).dueDate];
  return Object.freeze(_dueDatesWithChoice().filter((t) => !feldIstSensibel(t.choice, t.area))
    .map(({ entry: t }) => Object.freeze({ id: t.id, date: t.faelligAm, displayDate: datumKurzAnzeige(t.faelligAm),
      title: t.istUebergabe ? t.name : title.replace('{name}', t.name || '') })));
}
/* A title names the document or the person of a handover. So each date goes through the same choice as a document in the overview
   (`_dokumentAuswahlFeld`): a protected document and the handover to a person marked as private only if the person chose it; not chosen means
   no date. */
function _dueDatesWithChoice() {
  const now = new Date(), documents = new Map(((data && Array.isArray(data.dokumente)) ? data.dokumente : []).map((d) => [d && d.id, d]));
  return prueftermineDokumente(now).concat(prueftermineUebergaben(now)).filter((t) => /^\d{4}-\d{2}-\d{2}/.test(String(t.faelligAm || '')))
    .map((entry) => ({ entry, area: entry.sektorId || bereichMitRolle('instrumenteListe'),
      choice: _dokumentAuswahlFeld({ id: entry.id, sensibel: !!entry.istPrivat || !!(documents.get(entry.id) || {}).sensibel }) }));
}
// The overview before the calendar: all its dates, also from other areas, and nothing else.
function _dueDatesOverview() {
  const enthalten = [], zurueckgehalten = [];
  for (const { entry: t, area, choice } of _dueDatesWithChoice()) {
    (feldIstSensibel(choice, area) ? zurueckgehalten : enthalten).push({ sektor: area, sektorLabel: (_sektorAusKatalog(area) || {}).label, feld: choice.id,
      label: besideEachOther([t.name || STRINGS.prueftermineNamenlos, datumKurzAnzeige(t.faelligAm)]), nutzerMarkiert: feldSensibelMarkiert(area, choice.id),
      schemaSensibel: choice.sensibel && !t.istPrivat, formatOhneZiel: false, neuZurWahl: !!t.istUebergabe,
      hinweis: t.istPrivat ? STRINGS.kontaktNichtMitgebenLabel : (choice.sensibel ? STRINGS.exportSchemaFestHinweis : '') });
  }
  return { enthalten, zurueckgehalten };
}
// Whether a format writes the due dates; said by its way out (`input`), not by its id.
function _carriesDueDates(def) { return !!def && typeof def.baue === 'function' && def.baue.input === 'dueDates'; }
/* A reader only proposes. Marks that the kernel alone may set are dropped from what a file returns, at every level. */
const FORMAT_PROPOSAL_DROPPED = Object.freeze(['geprueft', 'verifiziert', 'abWerk', 'herkunft', 'pruefstufe', 'sensibel']);
function _formatProposalClean(value) {
  if (Array.isArray(value)) return value.map(_formatProposalClean);
  if (!value || typeof value !== 'object') return value;
  const clean = {};
  for (const key of Object.keys(value)) if (!FORMAT_PROPOSAL_DROPPED.includes(key)) clean[key] = _formatProposalClean(value[key]);
  return clean;
}
/* The PDF of a format: `sections` is [{ title?, rows: [{ label, value }] }]; without a title the section carries the name of the format. */
function _formatPdfModel(def, sections, withheld) {
  if (!sections.length) return null;
  return { titel: def.label, untertitel: '', absenzZurueckgehalten: withheld, bereiche: [{ id: def.sektor, titel: def.label, leer: false,
    sektionen: sections.map((s) => ({ titel: s.title || def.label, zeilen: s.rows.map((r) => ({ label: r.label, wert: r.value })) })) }] };
}
/* One entry of a format file as the function that a format module names. A reader that throws counts as "not readable". */
function _formatMechanic(entry, format) {
  const input = (def, opt) => _eigenerWert(FORMAT_INPUTS, entry.input)(def, format, opt);
  if (entry.build) return (opt) => entry.build(_eigenerWert(FORMAT_INPUTS, entry.input)(opt, format));   // called with the choices of the person
  if (entry.write) return Object.assign(function (opt) { return entry.write(input(this, opt)); }, { input: entry.input });   // `opt` as every writer takes it (sensitive details stay out)
  if (entry.isEmpty) return function (opt) { return mitAuswahl(opt && opt._auswahl, () => entry.isEmpty(input(this, opt)) === true); };
  if (entry.pdf) {
    return function (opt, aus, dateiname) {
      const withheld = entry.input === 'area' ? _formatArea(this).withheld() : 0;
      // With the choice that the person made for the file.
      return Promise.resolve(mitAuswahl(opt && opt._auswahl, () => _formatPdfAusgeben(this, aus, dateiname, _formatPdfModel(this, entry.pdf(input(this, opt)), withheld), opt)));
    };
  }
  if (entry.detect) return (text) => { try { return entry.detect(text) === true; } catch (e) { return false; } };
  return (text) => _formatProposal(() => entry.parse(text), text, format);
}
/* A reader may name candidates for the checked identifier of the person (`personIdentifiers`). The kernel takes the first one with the form of the jurisdiction,
   puts it at the field that the settings name, and never beside a proposal for the same field. */
function _personIdentifierChosen(found) {
  if (!found || !Array.isArray(found.personIdentifiers)) return found;
  const { personIdentifiers, ...rest } = found;
  const number = personIdentifiers.find((v) => _kennungDerArtForm(_personIdKind(), v));
  if (!number) return rest;
  const target = formatAngaben('kennung-person'), fields = Array.isArray(rest.felder) ? rest.felder : [];
  if (fields.some((f) => f && f.sektorId === target.sektor && f.feldId === target.feld)) return rest;
  return Object.assign(rest, { felder: fields.concat([{ sektorId: target.sektor, feldId: target.feld, wert: number }]) });
}
/* A reader may name what a bundle carries as attachments (`attached`): a patient summary goes to the one reader of patient summaries, every other
   document to the one place where a file is stored. */
function _attachedRead(found) {
  if (!found || !found.attached) return found;
  const { attached, ...rest } = found;
  let summary = null;
  if (attached.summary) {
    let text = '';
    try { text = new TextDecoder().decode(base64ToBytes(attached.summary)); } catch (_) { text = ''; }
    const bundle = _jsonParse(text), reader = _eigenerWert(IMPORT_FORMAT_BY_ID, attached.summaryFormat);
    summary = bundle ? reader.parse(text) : null;
    if (bundle && !summary) throw new Error('format-summary-not-readable');
    if (summary && _calledFormat('document', 'collection')(text) !== true) Object.assign(summary, { felder: [], listen: [], expresslyNone: [], verworfeneFelder: [] });
  }
  const carried = summary || { felder: [], listen: [], expresslyNone: [], verworfeneFelder: [], verworfene: [], quelle: undefined };
  const dokumente = attached.documents.map((d) => Object.assign({ typ: _representation().typ, sektorId: bereichMitRolle('instrumenteListe') }, d));
  const read = _personIdentifierChosen(Object.assign(rest, { felder: carried.felder, listen: carried.listen, expresslyNone: carried.expresslyNone, verworfeneFelder: carried.verworfeneFelder, dokumente,
    verworfene: carried.verworfene, quelle: carried.quelle }));
  return Object.assign({ angenommen: read.felder.length > 0 || carried.listen.length > 0 || _statesNone(read) || dokumente.length > 0 }, read);
}
function _sameRow(a, b) {
  const filled = (row) => Object.keys(row).filter((k) => k !== 'id' && !k.startsWith('_') && row[k] !== '' && row[k] != null).sort();
  const ka = filled(a), kb = filled(b);
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && String(a[k]) === String(b[k]));
}
function _statesNone(found) { return Array.isArray(found.expresslyNone) && found.expresslyNone.length > 0; }
/* Rows of a list marked `onlyNew`: a row that the depot already has, or that stands twice in the file, gives no second row. */
function _onlyNewRows(found) {
  if (!found || !Array.isArray(found.listen) || !found.listen.some((l) => l && l.onlyNew)) return found;
  const listen = [];
  for (const { onlyNew, ...l } of found.listen) {
    if (onlyNew) {
      const held = feldRohwert(l.sektorId, l.feldId), present = Array.isArray(held) ? held : [], rows = [];
      for (const row of l.eintraege) if (!present.some((z) => z && _sameRow(z, row)) && !rows.some((z) => _sameRow(z, row))) rows.push(row);
      if (!rows.length) continue;
      l.eintraege = rows;
    }
    listen.push(l);
  }
  return Object.assign({}, found, { listen, angenommen: found.felder.length > 0 || listen.length > 0 || _statesNone(found) });
}
/* What a reader has no place for stays at the original when the file is a document that the depot keeps unchanged (U2-ADR-050 E3, U2-ADR-444): then it
   is not lost and is named as kept (`amOriginal`), not as rejected. The kernel decides this, a reader only names the kinds. */
function _keptWithOriginal(found, text) {
  if (!found || !Array.isArray(found.amOriginal) || !Array.isArray(found.verworfene) || recognisedOriginal(text) === null) return found;
  const noPlace = (v) => v && v.grund === 'ressource-nicht-gelesen';
  return Object.assign({}, found, { verworfene: found.verworfene.filter((v) => !noPlace(v)),
    amOriginal: found.verworfene.filter(noPlace).map((v) => ({ name: v.name, anzahl: v.anzahl })) });
}
/* What a reader returns, cleaned. With `rejected` only the sentence why the file is not taken; the module names it per reason (`rejections` of the format).
   `text` is the file that was read, `format` the id of the format file. */
function _formatProposal(run, text, format) {
  try {
    const found = _personIdentifierChosen(_attachedRead(_keptWithOriginal(_onlyNewRows(_formatProposalClean(run())), text)));
    const rejected = found && _eigenerWert(formatAngaben(format).rejections || {}, found.rejected);
    return rejected ? { ablehnung: STRINGS[rejected] } : found;
  } catch (e) { return null; }
}
/* Why a module channel does not fit a writer that turns single fields and list rows into entries; null when it fits. `rules` is the `channel`
   of the writer: `targets` (names of single fields, otherwise any name), `row` (allowed keys of a list row), `rowNeeds`, `part`. */
function _writerChannelReason(k, rules) {
  const no = (reason) => 'schreiber-' + rules.prefix + '-' + reason;
  if (rules.typeReason && !(k && typeof k.vct === 'string' && k.vct)) return no(rules.typeReason);
  if (k && (k.quelle != null || k.wurzel != null)) return no('umschlag');
  const rows = (k && k.zuordnung) || [];
  if (rules.table) {   // one line of cells: a target is the name of a column, also with a dot
    for (const z of rows) {
      if (z.alsListe || z.liste) return no('liste');
      if (z.anhang) return no('anhang');
      if (typeof z.ziel !== 'string' || !z.ziel.trim()) return no(rules.nameReason);
    }
    return null;
  }
  if (rules.path) {   // a target is a path of names with dots; some names are taken at the start, some at every step
    for (const z of rows) {
      if (z.anhang || z.antrag || z.leer || z.vertreter) return no('zuordnung');
      const steps = typeof z.ziel === 'string' ? _formatPfadTeile(z.ziel).map(String) : null;
      if (!steps || rules.path.takenAtStart.indexOf(steps[0]) >= 0 || steps.some((n) => rules.path.taken.indexOf(n) >= 0)) return no(rules.nameReason);
    }
    return null;
  }
  for (const z of rows) if (z.anhang || z.antrag || z.leer || z.vertreter || z.alsListe) return no('zuordnung');
  for (const z of rows) {
    const isTarget = !!rules.targets && rules.targets.indexOf(z.ziel) >= 0;
    const named = /^[A-Za-z][A-Za-z0-9_-]*$/.test(String(z.ziel));
    if (z.liste) {
      if (isTarget || !named) return no(rules.nameReason);
      const row = z.zeile || {}, need = rules.rowNeeds;
      if (Object.keys(row).some((x) => rules.row.indexOf(x) < 0)) return no('eigenschaft');
      if (!Object.prototype.hasOwnProperty.call(row, need.key)) return no(need.reason);
      if (need.type) {
        const field = row[need.key] ? _listenUnterfeldDef(z.bereich || k.sektor, z.liste, row[need.key]) : null;
        if (!field || field.typ !== need.type) return no(need.reason);
      }
      continue;
    }
    if (rules.targets) { if (!isTarget) return no('eigenschaft'); } else if (!named) return no(rules.nameReason);
    if (rules.part && z.teil !== rules.part) return no(rules.partReason);
  }
  return null;
}
/* The tables of all format files, in the shape of the registers below. A name that two files define stops the start (and the build). */
const FORMAT_FUNCTIONS = (() => {
  const tables = { mechanics: {}, parts: {}, readers: {}, writers: {}, internal: {}, scans: {}, streams: {} };
  const put = (table, name, value) => {
    if (Object.prototype.hasOwnProperty.call(tables[table], name)) throw new Error('format-code-duplicate:' + table + ':' + name);
    tables[table][name] = value;
  };
  for (const id of Object.keys(FORMAT_CODE_FILES)) {
    const file = _eigenerWert(FORMAT_CODE_FILES, id)(FORMAT_KERNEL);
    for (const [name, m] of Object.entries(file.mechanics || {})) put('mechanics', name, _formatMechanic(m, id));
    // A part gets its settings from the module; without all of them it does not exist for that module.
    for (const [name, p] of Object.entries(file.parts || {})) {
      put('parts', name, (mit) => (!p.needs.every((key) => mit[key]) ? undefined
        : p.detect ? (text) => { try { return p.detect(_formatText(text), _frozenCopy(mit)) === true; } catch (e) { return false; } }
          : (text) => _formatProposal(() => p.parse(text, _frozenCopy(mit)), text, id)));
    }
    // Called by the kernel itself; a module cannot name these.
    for (const [name, i] of Object.entries(file.internal || {})) {
      if (i.read) { put('internal', name, (...given) => { try { return _formatProposalClean(i.read(...given)); } catch (e) { return null; } }); continue; }
      put('internal', name, i.write ? (opt) => i.write(_eigenerWert(FORMAT_INPUTS, i.input)(opt, id)) : (text) => { try { return i.original(text); } catch (e) { return null; } });
    }
    // A scanned document: `read` gives the plan of one page, `join` the plan of all; what they return is cleaned like every proposal.
    for (const [name, r] of Object.entries(file.scans || {})) {
      put('scans', name, Object.freeze({ read: (...given) => _formatProposalClean(r.read(...given)), join: (...given) => _formatProposalClean(r.join(...given)) }));
    }
    // Reads bytes in pieces; `units`: the module names the elements that are one unit each.
    for (const [name, r] of Object.entries(file.streams || {})) put('streams', name, Object.freeze({ neu: (o) => r.open(o), ...(r.units ? { units: true } : {}) }));
    for (const [name, r] of Object.entries(file.readers || {})) {
      put('readers', name, Object.freeze({ fruehereKennungen: r.earlierIds || Object.freeze([]), lies: (text) => { try { return r.read(text); } catch (e) { return null; } } }));
    }
    for (const [name, w] of Object.entries(file.writers || {})) {
      put('writers', name, Object.freeze({ fruehereKennungen: w.earlierIds || Object.freeze([]), mime: w.mime, endung: w.extension, kanalRegeln: w.channel, ...(w.compact ? { kompakt: true } : {}),
        kanalGrund: (k) => _writerChannelReason(k, w.channel),
        schreib: (wert, kontext) => w.write(wert, Object.freeze({ names: (kontext && kontext.namen) || {}, format: (kontext && kontext.format) || '', type: kontext && kontext.vct, columns: (kontext && kontext.spalten) || [],
          unmapped: (ziel, grund) => { if (kontext && Array.isArray(kontext.unabgebildet)) kontext.unabgebildet.push({ ziel, grund }); } })) }));
    }
  }
  for (const table of Object.keys(tables)) Object.freeze(tables[table]);
  return Object.freeze(tables);
})();
/* A text or a badge from a format file that the kernel itself asks for; '' or null when the product does not carry the format. */
function _formatInternalText(name) { const build = FORMAT_FUNCTIONS.internal[name]; return build ? build() : ''; }
/* What a format file reads from a document that is kept as the original; null when it is not such a document or the product does not carry the format. */
function _formatInternalOriginal(name, text) { const read = _eigenerWert(FORMAT_FUNCTIONS.internal, name); return read ? read(text) : null; }
const FORMAT_MECHANIK = Object.freeze({
  ...FORMAT_FUNCTIONS.mechanics,   // from formats/
  // Bauen und Ausgeben
  "contacts.withheld@1": () => _withheldPeople().map((e) => e.name),
  "measurements.empty@1": () => _noMeasurements(),
  "measurements.build@1": Object.assign((opt) => messwerteAusgabe(opt), { carries: _measurementHeadings }),   // the file reads its own register, not the details of the area
  "measurements.pdf@1": function (opt, aus, dateiname) { return _formatPdfAusgeben(this, aus, dateiname, _messwertePdfModell(this.sektor), opt); },
  // Einlesen auf eigenem Weg (ohne Feldvorschau)
  "original-ablegen.einlesen@1": _einlesenAutoritativ,
  "person-details.import@1": _importPersonDetails,
  "vivodepot-datensatz.einlesenWenn@1": (t) => { const d = _datensatzHuelle(t); return !!(d && d.dokument); },
  "vivodepot-datensatz.einlesen@1": _einlesenDatensatzDokument,
  "question-answers.import@1": _einlesenFragenAntworten,
  "vivodepot-antwort-eigen.einlesen@1": _einlesenEigeneAntwort,
  "vivodepot-widerruf-eigen.einlesen@1": _einlesenEigenerWiderruf,
  "vivodepot-vereinbarung-bedingung.einlesen@1": _einlesenVereinbarungBedingung,
  "own-question-sheet.import@1": _ownQuestionSheetImport,
  // Erkennen, wo die Prüfung eine Struktur liest; reine Muster stehen im Modul (FORMAT_BAUSTEINE)
  "vivodepot-datensatz.erkennen@1": (t) => !!_datensatzHuelle(t),
  "vivodepot-antwort-eigen.erkennen@1": (t) => _istEigeneAntwortJws(t),
  "vivodepot-widerruf-eigen.erkennen@1": (t) => !!_eigenerWiderrufLesen(t),
  "vivodepot-vereinbarung-bedingung.erkennen@1": (t) => !!_vereinbarungBedingungLesen(t),
  "own-question-sheet.detect@1": (t) => !!_ownQuestionSheetRead(t),
  "original-ablegen.erkennen@1": (t) => recognisedOriginal(t) !== null,
  // Lesen
  "ohne-felder.parse@1": () => null,
  "vivodepot-datensatz.parse@1": (text) => _datensatzFelder(_datensatzHuelle(text)),
  "json.parse@1": (text) => {
    const d = _vollDepotParsen(text);
    if (d && d.migrationFehler) return { ablehnung: STRINGS.importMigrationFehler, grund: d.migrationFehler.grund };   // IMPORT A6
    if (d && typeof d.abgewiesen === 'string') return { abgewiesen: d.abgewiesen };
    return d ? _vollDepotFelder(d) : null;
  },
  "anbieter-nachweis.felder@1": (nutzlast) => {
        const cs = (nutzlast && (nutzlast.credentialSubject
          || (nutzlast.vc && nutzlast.vc.credentialSubject))) || {};
        const liste = Array.isArray(cs.felder) ? cs.felder : [];
        const felder = liste.filter(e => e && e.sektor && e.feld)
          .map(e => ({ sektorId: e.sektor, feldId: e.feld, wert: e.wert }));
        // U2-ADR-037 Stufe 2: Feld-Definitionen aus dem (Stufe 1) durchgereichten Template uebersetzen
        // (Generator-Vokabular -> Feld-Modell). Bereich-Label-Fehler werden namentlich verworfen.
        // U2-ADR-051: MITGEBRACHTE Code-Listen zuerst uebersetzen (tpl_-Namensraum) — ihre map speist
        // die Feld-Aufloesung (eigene Liste hat Vorrang vor der App-Registry).
        const cl = _templateCodeListenUebersetzen(cs.template, cs.anbieterId || null);
        // Der Anbieter-Bezeichner kommt aus DEMSELBEN signierten Cert wie der Schlüssel — kein zweiter Kanal.
        const u = _templateFelderUebersetzen(cs.template, 23, cl.map, cs.anbieterId || null);
        // K9 („K9 — fremde Vorlagen, Weg C", 10.08.2026): `cs.template` erreicht diese
        // Stelle nur, wenn es die zweistufige Signaturprüfung UND validateTemplate bestanden hat
        // (importPlanGeprueft räumt es sonst vorher auf null — s. dort). Ein `wortlaut` ist damit
        // hier bereits geprüft, nicht bloß behauptet. `anbieterName` kommt aus demselben signierten
        // Cert wie `publicKeyJwk` — dieselbe Vertrauenskette, kein zweiter Kanal.
        /* Kette, Auftrag 6 (20.08.2026): die Angaben, an denen die AKTUALISIERUNG hängt
           (`vorlageId`, `version`), das Ausgabedokument (`dokument`, Zug 1) und der Widerruf
           samt Gültigkeit (Zug 4). Alle vier reisen im MITSIGNIERTEN `template` — derselbe
           Vertrauensweg wie der Wortlaut, kein zweiter Kanal. */
        const tpl = cs.template || {};
        return { felder, feldDefinitionen: u.feldDefinitionen,
                 situationFeldDefinitionen: u.situationFeldDefinitionen,   // U2-ADR-246
                 verworfeneFelder: u.verworfeneFelder,
                 codeListen: cl.codeListen, verworfeneCodeListen: cl.verworfeneCodeListen,
                 wortlaut: tpl.wortlaut || null,
                 wortlautQuelle: tpl.wortlautQuelle || null,
                 vorlageId: tpl.vorlageId || null,
                 vorlageVersion: Number.isInteger(tpl.version) ? tpl.version : null,
                 gueltigBis: tpl.gueltigBis || null,
                 widerruf: (tpl.widerruf && tpl.widerruf.grund) ? { grund: String(tpl.widerruf.grund) } : null,
                 dokument: tpl.dokument || null,
                 anbieterId: cs.anbieterId || null,
                 anbieterName: cs.anbieterName || null };
      },
  // Wandler einer Zuordnungszeile (transform: hinaus, rueck: herein)
  "kein-wert.transform@1": () => undefined,
  "text.rueck@1": (v) => (typeof v === 'string' ? v : ''),
  "liste.transform@1": (roh) => (Array.isArray(roh) && roh.length ? roh.slice() : undefined),
  "textliste.rueck@1": (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []),
  "isodatum.transform@1": (w) => (/^\d{4}-\d{2}-\d{2}$/.test(String(w || '')) ? String(w) : undefined),
  "familienname-mit-zweitem.transform@1": familienNameMitZweitem,
});
/* Code that signs, checks, encrypts or decrypts one certain form lives in crypto/, and the address of a link in transfers/ (U2-ADR-146, addendum
   2026-12-23). The build puts the files in. Each gets exactly what stands here and reaches nothing else. Without a file its functions are missing: a
   call stops, and an address counts as not valid; nothing passes unchecked. */
/* SOURCE-FILE:BEGIN crypto/answer-key.js — filled by the build. */
const ANSWER_KEY = null;
/* SOURCE-FILE:END */
/* SOURCE-FILE:BEGIN crypto/sd-jwt.js — filled by the build. */
const SIGNED_CLAIMS = null;
/* SOURCE-FILE:END */
/* SOURCE-FILE:BEGIN crypto/health-link.js — filled by the build. */
const KEYED_LINK = null;
/* SOURCE-FILE:END */
/* SOURCE-FILE:BEGIN crypto/health-link-open.js — filled by the build. */
const KEYED_LINK_OPEN = null;
/* SOURCE-FILE:END */
function _connected(file, host) { return file ? file.connect(Object.freeze(host)) : Object.freeze({}); }
const _LINK_ADDRESS = _connected(LINK_ADDRESS, { Url: URL, textFromBase64url: _jwsB64uToString, depositAddress: () => _depositAddress() });
function linkAddressCheck(address, options) { return _LINK_ADDRESS.check ? _LINK_ADDRESS.check(address, options) : { ok: false, grund: 'form' }; }
function linkReturnRead(text) { return _LINK_ADDRESS.readReturn ? _LINK_ADDRESS.readReturn(text) : { ok: false, grund: 'form' }; }
function linkEraseCodeValid(text) { return _LINK_ADDRESS.isEraseCode ? _LINK_ADDRESS.isEraseCode(text) : false; }
function linkOneTime(address) { return _LINK_ADDRESS.oneTime ? _LINK_ADDRESS.oneTime(address) : 'nein'; }
const ANSWER_KEY_FUNCTIONS = _connected(ANSWER_KEY, {
  webCrypto: crypto, Utf8Encoder: TextEncoder, placeParts: stellenKennungTeile, publicFromSeed: _ed25519OeffentlichAusSeed,
  base64urlFromBytes: _jwsB64uFromBytes, keyThumbprint: jwkThumbprintOkp, signingAvailable: ed25519Verfuegbar,
});
const SIGNED_CLAIMS_FUNCTIONS = _connected(SIGNED_CLAIMS, {
  webCrypto: crypto, Utf8Encoder: TextEncoder, Json: JSON, base64urlFromBytes: _jwsB64uFromBytes, base64urlFromText: _jwsB64uFromString,
  textFromBase64url: _jwsB64uToString, ED25519: JWS_ALG_ED25519, EDDSA: JWS_ALG_PRIMAER, importVerifyKey: _jwsImportVerifyKey,
  verifySignature: _verifyJWS, sign: _signJWS, keyThumbprint: jwkThumbprintOkp, keyForOutput: () => ANSWER_KEY_FUNCTIONS.outputKey(), keyForPlace: antwortSchluesselJeStelle,
  isReservedName: (name) => name === '__proto__' || name === 'constructor' || name === 'prototype', draftNote: () => _handoverText('entwurfHinweis'),
});
const KEYED_LINK_FUNCTIONS = _connected(KEYED_LINK, {
  webCrypto: crypto, Json: JSON, toBase64: (binary) => btoa(binary), base64urlFromBytes: _jwsB64uFromBytes, base64urlFromText: _jwsB64uFromString,
  encryptDirect: (content, key, contentType) => _jweCompactDir(content, key, contentType), checkAddress: linkAddressCheck, readReturn: linkReturnRead,
  validDays: productLimit('linkValidDays'),
});
const KEYED_LINK_OPEN_FUNCTIONS = _connected(KEYED_LINK_OPEN, {
  webCrypto: crypto, Utf8Encoder: TextEncoder, Utf8Decoder: TextDecoder, Json: JSON, textFromBase64url: _jwsB64uToString, bytesFromBase64url: _jwsB64uToBytes,
  bytesFromBase64: _b64Bytes, checkAddress: linkAddressCheck,
});
/* What the kernel itself asks of FHIR, IPS, Health Link and SD-JWT (U2-ADR-146, addendum 2026-12-23). The kernel calls these functions only by name
   through this table, never directly. When a format moves to formats/, its entry leaves this table and comes back through FORMAT_FUNCTIONS.internal.
   A module cannot name these entries. Probe: tests/format-code.test.js. */
const FORMAT_CALLS = Object.freeze({
  ...FORMAT_FUNCTIONS.internal,   // from formats/
  "country-codes.out": countryCodesOut,
  "country-codes.back": countryCodesBack,
  ...SIGNED_CLAIMS_FUNCTIONS,   // from crypto/
  ...KEYED_LINK_FUNCTIONS,   // from crypto/
  ...KEYED_LINK_OPEN_FUNCTIONS,   // from crypto/
});
/* The function behind a name, from the table above or from the mechanics that modules name. A name without a function stops the call: a missing
   check must never look like a passed one. The writer of a format (`<format>.baue@1`) also stops when the format has no release (_formatReleaseReason):
   the ways that build without the entry of the format pass here. */
function _formatFunction(name) {
  const writer = /^([a-z0-9-]+)\.baue@\d+$/.exec(name);
  if (writer && _formatReleaseReason(writer[1])) throw new Error('format-' + _formatReleaseReason(writer[1]) + ':' + name);
  const found = _eigenerWert(FORMAT_CALLS, name) || _eigenerWert(FORMAT_MECHANIK, name);
  if (typeof found !== 'function') throw new Error('format-function-missing:' + name);
  return found;
}
/* The module names the format, the kernel names the task: `<format>.<task>`. A module therefore never reaches a function that the kernel does not ask for. */
function _formatTask(format, task) {
  if (typeof format !== 'string' || !/^[a-z0-9-]+$/.test(format)) throw new Error('format-function-missing:.' + task);
  return _formatFunction(format + '.' + task);
}
/* What the kernel asks of a format without knowing which one it is: a role, filled by the row `called-formats` of format-angaben (always the one of the
   build). document: a foreign document, read for showing. keyedLink: a file as an encrypted link and back. signedClaims: single claims, signed and each
   one disclosed on its own. The module may put
   another format there that knows the same tasks. A role without a format stops the call, like every missing function. */
function _calledFormat(role, task) { return _formatTask(_eigenerWert(formatAngaben('called-formats'), role), task); }
/* The same for an output that a product may leave out: without the format the result is null, and the caller shows what it shows without content.
   Never for a check. */
function _formatFunctionIf(name) { return _eigenerWert(FORMAT_CALLS, name) || (() => null); }
function _calledFormatIf(role, task) { return _formatFunctionIf(_eigenerWert(formatAngaben('called-formats'), role) + '.' + task); }
function _formatText(t) { return String(t == null ? '' : t); }
// Eine Bedingung an ein JSON-Feld: { feld, art: 'objekt' | 'verschachtelt' | 'wahr' } oder { feld, gleich: [Texte] } oder { feld, muster }.
function _formatJsonBedingung(o, b) {
  const w = o[b.feld];
  if (Array.isArray(b.gleich)) return b.gleich.includes(w);
  if (b.muster) return typeof w === 'string' && b.muster.test(w);
  if (b.art === 'objekt') return _istJsonObjekt(w);
  if (b.art === 'verschachtelt') return !!w && typeof w === 'object';
  return !!w;
}
/* Nachtrag 18.12.2026 — Prüfziffern aus allgemeinen Bausteinen. Das Rechtsraum-Modul beschreibt das Verfahren einer Kennung
   (Abbildung der Buchstaben, Gewichte, Modulus, Ergebnis, oder eine ISO-7064-Familie mit ihren Parametern); der Kern rechnet nur.
   Ein neuer Rechtsraum bringt seine Verfahren als Modul mit, ohne Eingriff hier. Schema:
   docs/rechtsraum-modul/rechtsraum-modul-schema.json (`kennungsformen.*.pruefziffer`).
   · `gewichtet`: die Stellen vor der Prüfziffer, von links mit `gewichte` (zyklisch) multipliziert; je Produkt der Wert oder seine
     Quersumme (`produkt`); die Summe modulo `modulus`; die Prüfziffer ist der Rest oder `modulus` minus Rest (`ergebnis`).
   · `iso7064-hybrid`: ISO/IEC 7064 Hybridsystem MOD (M+1),M mit M = `modulus`, nur Ziffern.
   · `iso7064-rein`: ISO/IEC 7064 reines System, der ganze Wert mit Prüfzeichen ergibt zur Basis `radix` modulo `modulus` den Rest 1.
   Buchstaben (`buchstaben`): `zweistellig` A = 01 … Z = 26, `ab-10` A = 10 … Z = 35; jede Zahl geht mit ihren Ziffern ein. */
const _PZ_BUCHSTABEN = Object.freeze({ zweistellig: 1, 'ab-10': 10 });
// Die Werte von `produkt` und `ergebnis`; die Vorgabe (fehlt der Schlüssel) steht vorn.
const _PZ_PRODUKT = Object.freeze([undefined, 'wert', 'quersumme']);
const _PZ_ERGEBNIS = Object.freeze([undefined, 'rest', 'modulus-minus-rest']);
function _pzGanz(x, min, max) { return Number.isInteger(x) && x >= min && x <= max; }
// Quersumme einer nicht negativen ganzen Zahl.
function _ziffernsumme(n) { let s = 0; let r = n; while (r > 0) { s += r % 10; r = Math.floor(r / 10); } return s; }
/* Je Verfahren: die erlaubten Schlüssel neben `verfahren` und `modulus`, die Prüfung der Parameter (true = trägt nicht) und die Rechnung.
   `rechne(pz, wert)` bekommt einen Wert in der Form der Kennung und eine geprüfte Beschreibung. */
const _PZ_VERFAHREN = Object.freeze({
  gewichtet: Object.freeze({
    schluessel: Object.freeze(['buchstaben', 'gewichte', 'produkt', 'ergebnis']),
    falsch: (pz) => !Array.isArray(pz.gewichte) || !pz.gewichte.length || pz.gewichte.length > 64 || !pz.gewichte.every((g) => _pzGanz(g, 0, 99))
      || !_pzGanz(pz.modulus, 2, 97) || _PZ_PRODUKT.indexOf(pz.produkt) < 0 || _PZ_ERGEBNIS.indexOf(pz.ergebnis) < 0,
    rechne: (pz, wert) => {
      const s = _pzStellen(wert.slice(0, -1), pz.buchstaben);
      if (!s || !/[0-9]$/.test(wert)) return false;
      let summe = 0;
      for (let i = 0; i < s.length; i++) {
        const produkt = s[i] * pz.gewichte[i % pz.gewichte.length];
        summe += pz.produkt === _PZ_PRODUKT[2] ? _ziffernsumme(produkt) : produkt;
      }
      const rest = summe % pz.modulus;
      return (pz.ergebnis === _PZ_ERGEBNIS[2] ? (pz.modulus - rest) % pz.modulus : rest) === +wert.slice(-1);
    },
  }),
  'iso7064-hybrid': Object.freeze({
    schluessel: Object.freeze([]),
    falsch: (pz) => !_pzGanz(pz.modulus, 2, 36),
    rechne: (pz, wert) => {
      const m = pz.modulus, s = _pzStellen(wert.slice(0, -1));
      if (!s || !/[0-9]$/.test(wert)) return false;
      let p = m;
      for (const d of s) { if (d >= m) return false; let x = (p + d) % m; if (x === 0) x = m; p = (2 * x) % (m + 1); }
      return (m + 1 - p) % m === +wert.slice(-1);
    },
  }),
  /* `iso13616`: die IBAN nach ISO 13616 (Länge je Ländercode aus IBAN_LAENGE, Prüfsumme mod 97). Ein internationaler Standard, kein
     Rechtsraum; welches Feld eine IBAN trägt, nennt das Modul (Kern raus: Rechtsraum, 19.12.2026). Ohne Parameter. */
  iso13616: Object.freeze({
    schluessel: Object.freeze([]),
    falsch: (pz) => pz.modulus !== undefined,
    rechne: (pz, wert) => _ibanPlausibel(wert),
  }),
  'iso7064-rein': Object.freeze({
    schluessel: Object.freeze(['radix', 'buchstaben', 'umstellen']),
    falsch: (pz) => !_pzGanz(pz.modulus, 2, 9999) || !_pzGanz(pz.radix, 2, 36) || (pz.umstellen !== undefined && !_pzGanz(pz.umstellen, 1, 8)),
    rechne: (pz, wert) => {
      // `umstellen`: die ersten n Zeichen wandern vor der Rechnung ans Ende (ISO 13616: Ländercode und Prüfziffern der IBAN).
      const w = pz.umstellen ? wert.slice(pz.umstellen) + wert.slice(0, pz.umstellen) : wert;
      const s = _pzStellen(w, pz.buchstaben);
      if (!s) return false;
      let v = 0;
      for (const d of s) v = (v * pz.radix + d) % pz.modulus;
      return v === 1;
    },
  }),
});
/* DECLARATIVE READING (U2-ADR-146, Nachtrag 03.12.2026 Nr. 2: the engine grows by data, not by code per format). A format module describes
   where each value of a foreign file stands; the kernel only walks that description. It is the mechanic `angaben-lesen.parse@1`:
     { leser: 'xml' | 'json' | 'claims', sektor, vorher?, wurzel?, knoten?, felder?, listen?, quelle?, angaben? }
   · PATH: steps separated by `/` (direct child) or `//` (first descendant); `.` is the node itself, `$name/…` starts at a named node.
     XML names are compared without prefix. JSON knows direct children only. `claims` is JSON or the compact form with selective disclosure;
     a form that somebody else signed is refused by name.
   · PLACE (a node): a path, a list of paths (the first node that exists counts), or { aus: path, wo: { pfad, gleich }, sonstErste }:
     the first of the siblings whose value at `pfad` is one of `gleich`, else (sonstErste) the first sibling.
   · VALUE (a text): a path, a list of values (the first one that is not empty counts), or an object. Its source is one of
     { fest } · { stelle, wert? } · { alle, wert?, trenner? | alsListe } · { verbinden, trenner, braucht? } · { anzeigename } · { wert };
     then, in this order: getrimmt · muster, gruppe, sonst · werte or werteAus, schreibung, sonst · pruefverfahren · ungleich · wennLeer ·
     beschriftung. A step that finds nothing yields an empty text, and an empty text writes no field.
   `pruefverfahren` is a name in FORMAT_READ_CHECKS or the description of a check digit, as a jurisdiction writes it (pruefzifferStimmt); anything
   unknown makes the whole entry fall. */
const FORMAT_READ_CHECKS = Object.freeze({
  'datum': (v) => _xmlDatumIso(v),
  'birth-date': (v) => _xmlDatumIso(v, DATUM_JAHR_MIN_GEBURT),
});
const _formatReadCheckOk = (p) => (typeof p === 'string' ? !!_eigenerWert(FORMAT_READ_CHECKS, p) : !_pruefzifferBeschreibungFalsch(p));
// A value whose check digit fits is kept as written, with single spaces; one that does not fit never arrives.
const _formatReadCheck = (p, v) => (typeof p === 'string' ? _eigenerWert(FORMAT_READ_CHECKS, p)(v) : pruefzifferStimmt(p, v) ? v.replace(/\s+/g, ' ').trim() : '');
const _FORMAT_READ_DEPTH_MAX = 24;
const _FORMAT_READ_KEYS = Object.freeze(['fest', 'stelle', 'wert', 'alle', 'alsListe', 'trenner', 'verbinden', 'braucht', 'anzeigename', 'getrimmt', 'muster', 'gruppe',
  'sonst', 'werte', 'werteAus', 'schreibung', 'pruefverfahren', 'ungleich', 'wennLeer', 'beschriftung']);
function _formatReadPath(path) {
  const m = /^(?:\$([A-Za-z]+))?(.*)$/.exec(path);
  const steps = [];
  if (m[2] !== '.') for (const s of m[2].matchAll(/(\/\/|\/)?([^/]+)/g)) steps.push({ deep: s[1] === '//', name: s[2] });
  return { start: m[1] || '', steps };
}
// Is the description of a value well formed? Checked once when the entry is built, so a broken module falls instead of reading half a file.
function _formatReadValueOk(v, depth) {
  const d = depth || 0;
  if (d > _FORMAT_READ_DEPTH_MAX) return false;
  if (typeof v === 'string') return v !== '';
  if (Array.isArray(v)) return v.length > 0 && v.every((x) => _formatReadValueOk(x, d + 1));
  if (!_istJsonObjekt(v) || Object.keys(v).some((k) => !_FORMAT_READ_KEYS.includes(k))) return false;
  if (['fest', 'stelle', 'wert', 'alle', 'verbinden', 'anzeigename'].every((k) => v[k] === undefined)) return false;
  if (v.fest !== undefined && typeof v.fest !== 'string') return false;
  if (v.stelle !== undefined && !_formatReadPlaceOk(v.stelle)) return false;
  if (v.alle !== undefined && !(Array.isArray(v.alle) ? v.alle : [v.alle]).every((p) => typeof p === 'string' && p !== '' && p !== '.')) return false;
  if (v.verbinden !== undefined && !Array.isArray(v.verbinden)) return false;
  if (v.anzeigename !== undefined && !(_istJsonObjekt(v.anzeigename) && Object.values(v.anzeigename).every((x) => _formatReadValueOk(x, d + 1)))) return false;
  if (v.pruefverfahren !== undefined && !_formatReadCheckOk(v.pruefverfahren)) return false;
  if (v.muster !== undefined && !(v.muster instanceof RegExp)) return false;
  if (v.werteAus !== undefined && !(_istJsonObjekt(v.werteAus) && typeof v.werteAus.format === 'string' && typeof v.werteAus.angabe === 'string')) return false;
  return ['wert', 'verbinden', 'braucht', 'ungleich', 'wennLeer'].every((k) => v[k] === undefined || _formatReadValueOk(v[k], d + 1));
}
function _formatReadPlaceOk(p) {
  if (typeof p === 'string') return p !== '';
  if (Array.isArray(p)) return p.length > 0 && p.every(_formatReadPlaceOk);
  return _istJsonObjekt(p) && typeof p.aus === 'string' && _istJsonObjekt(p.wo) && _formatReadValueOk(p.wo.pfad) && Array.isArray(p.wo.gleich);
}
// The nodes a path reaches: with `all` every match of the last step, else at most one.
function _formatReadNodes(ctx, node, path, all) {
  const p = _formatReadPath(path);
  let cur = p.start ? ctx.named[p.start] : node;
  for (let i = 0; i < p.steps.length; i++) {
    const s = p.steps[i];
    if (!cur) return [];
    if (all && i === p.steps.length - 1) {
      if (ctx.xml) return s.deep ? _xAlleTief(cur, s.name) : _xKinder(cur, s.name);
      const list = _eigenerWert(cur, s.name);
      return Array.isArray(list) ? list : [];
    }
    cur = ctx.xml ? (s.deep ? _xTief(cur, s.name) : _xKind(cur, s.name)) : (s.deep ? undefined : _eigenerWert(cur, s.name));
  }
  return cur ? [cur] : [];
}
function _formatReadPlace(ctx, node, place) {
  if (Array.isArray(place)) {
    for (const p of place) { const n = _formatReadPlace(ctx, node, p); if (n) return n; }
    return undefined;
  }
  if (typeof place === 'string') return _formatReadNodes(ctx, node, place)[0];
  const siblings = _formatReadNodes(ctx, node, place.aus, true);
  return siblings.find((n) => place.wo.gleich.includes(_formatReadValue(ctx, n, place.wo.pfad))) || (place.sonstErste ? siblings[0] : undefined);
}
function _formatReadValue(ctx, node, v) {
  if (typeof v === 'string') { const n = _formatReadNodes(ctx, node, v)[0]; return n ? (ctx.xml ? _xText(n) : String(n)) : ''; }
  if (Array.isArray(v)) { for (const x of v) { const r = _formatReadValue(ctx, node, x); if (r.length) return r; } return ''; }
  let r = '';
  if (v.fest !== undefined) r = v.fest;
  else if (v.stelle !== undefined) { const n = _formatReadPlace(ctx, node, v.stelle); r = n ? _formatReadValue(ctx, n, v.wert || '.') : ''; }
  else if (v.alle !== undefined) {
    const list = (Array.isArray(v.alle) ? v.alle : [v.alle]).flatMap((p) => _formatReadNodes(ctx, node, p, true)).map((n) => _formatReadValue(ctx, n, v.wert || '.')).filter(Boolean);
    if (v.alsListe) return list;
    r = list.join(v.trenner === undefined ? ' ' : v.trenner);
  } else if (v.verbinden !== undefined) {
    if (v.braucht === undefined || _formatReadValue(ctx, node, v.braucht)) r = v.verbinden.map((x) => _formatReadValue(ctx, node, x)).filter(Boolean).join(v.trenner === undefined ? ' ' : v.trenner);
  } else if (v.anzeigename !== undefined) {
    r = identitaetAnzeigename(Object.fromEntries(Object.entries(v.anzeigename).map(([k, x]) => [k, _formatReadValue(ctx, node, x)])));
  } else r = _formatReadValue(ctx, node, v.wert);
  return _formatReadSteps(ctx, node, v, r);
}
function _formatReadSteps(ctx, node, v, value) {
  let r = value;
  if (r && v.getrimmt) r = r.trim();
  if (r && v.muster) { const m = v.muster.exec(r); r = m ? (m[v.gruppe || 0] || '') : (v.sonst === 'roh' ? r : ''); }
  if (r && (v.werte || v.werteAus)) {
    const table = v.werte || _eigenerWert(formatAngaben(v.werteAus.format), v.werteAus.angabe) || {};
    const key = r.trim();
    r = _eigenerWert(table, v.schreibung === 'gross' ? key.toUpperCase() : v.schreibung === 'klein' ? key.toLowerCase() : key) || (v.sonst === 'roh' ? r : '');
  }
  if (r && v.pruefverfahren) r = _formatReadCheck(v.pruefverfahren, r);
  if (r && v.ungleich !== undefined && r.trim() === _formatReadValue(ctx, node, v.ungleich).trim()) r = '';
  if (r && v.wennLeer !== undefined && _formatReadValue(ctx, node, v.wennLeer)) r = '';
  return (r && v.beschriftung) ? labelledAsData(v.beschriftung, r) : r;
}
// Reads one file by the description of a module: { felder?, listen?, quelle?, angaben? }, a named rejection, or null if it is not such a file.
// `angaben` are plain texts for a preview (whose certificate is this?), they never go into the depot.
function _formatReadFile(d, text) {
  const t = String(text == null ? '' : text);
  if (d.vorher && !d.vorher.muster.test(t)) return { ablehnung: STRINGS[d.vorher.ablehnung], grund: d.vorher.grund };
  const ctx = { xml: d.leser === 'xml', named: Object.create(null) };
  const doc = ctx.xml ? parseXML(t) : d.leser === 'claims' ? _claimsObject(t) : _jsonParse(t);
  if (!doc) return null;
  if (d.leser === 'claims' && doc['#abgewiesen']) return { abgewiesen: doc['#abgewiesen'] };
  const root = d.wurzel === undefined ? doc : _formatReadPlace(ctx, doc, d.wurzel);
  if (!root) return null;
  for (const [name, place] of Object.entries(d.knoten || {})) ctx.named[name] = _formatReadPlace(ctx, root, place);
  const out = {};
  if (d.felder) out.felder = d.felder.flatMap((f) => _formatReadField(ctx, root, d, f));
  if (d.listen) out.listen = d.listen.flatMap((l) => _formatReadListEntry(ctx, root, d, l));
  if (d.quelle !== undefined) out.quelle = _formatReadValue(ctx, root, d.quelle);
  if (d.angaben) out.angaben = Object.fromEntries(Object.entries(d.angaben).map(([k, v]) => [k, _formatReadValue(ctx, root, v)]));
  return out;
}
/* One field: { feld, wert } (`roh`: the text exactly as read), or a whole mapping table, which runs through the same reverse mapping as every other format: { zuordnung,
   werte: { <ziel>: value } }, or { zuordnung, aus: place } where the file already carries the targets of the table under that place. A field this product does not have is left out, never moved elsewhere. */
function _formatReadField(ctx, root, d, f) {
  if (f.aus !== undefined) return _ausMappingZurueck(formatBereich(f.zuordnung), formatZuordnung(f.zuordnung), _formatReadPlace(ctx, root, f.aus) || {});
  if (f.zuordnung !== undefined) {
    return _ausMappingZurueck(formatBereich(f.zuordnung), formatZuordnung(f.zuordnung), Object.fromEntries(Object.entries(f.werte).map(([k, v]) => [k, _formatReadValue(ctx, root, v)])));
  }
  if (!_bereichGefuehrt(d.sektor) || !_feldDef(d.sektor, f.feld)) return [];
  const value = _formatReadValue(ctx, root, f.wert);
  return value ? [{ sektorId: d.sektor, feldId: f.feld, wert: f.roh ? value : _wertAusText(_feldDef(d.sektor, f.feld), value) }] : [];
}
/* One entry for a list: { liste, eintrag: { <unterfeld>: value } }, or { liste, person: {…}, gleichesKind } for a person of the depot. `liste` is the
   field or { rolle }, the role under which the area names it. An entry without any value, or without the one it needs (`braucht`), is no entry. */
function _formatReadListEntry(ctx, root, d, l) {
  if (!_bereichGefuehrt(d.sektor)) return [];
  const entry = {};
  for (const [k, v] of Object.entries(l.person || l.eintrag)) { const w = _formatReadValue(ctx, root, v); if (w) entry[k] = w; }
  if (!Object.keys(entry).length || (l.braucht && !entry[l.braucht])) return [];
  const feldId = typeof l.liste === 'string' ? l.liste : bereichRolle(d.sektor, l.liste.rolle);
  return [{ sektorId: d.sektor, feldId, eintraege: [l.person ? { _person: entry, _gleichesKind: Array.isArray(l.gleichesKind) && l.gleichesKind.length ? l.gleichesKind : false } : entry] }];
}
// The mechanic with the description of a module; undefined (the entry falls) if the description is incomplete or names something unknown.
function _formatReader(d) {
  if (!['xml', 'json', 'claims'].includes(d.leser)) return undefined;
  if (d.vorher && !(d.vorher.muster instanceof RegExp && typeof d.vorher.ablehnung === 'string' && typeof d.vorher.grund === 'string')) return undefined;
  if (d.wurzel !== undefined && !_formatReadPlaceOk(d.wurzel)) return undefined;
  if (!Object.values(d.knoten || {}).every(_formatReadPlaceOk) || !(d.felder || d.listen)) return undefined;
  if (!(d.felder || []).every((f) => (f.zuordnung !== undefined ? typeof f.zuordnung === 'string' && (f.aus !== undefined ? _formatReadPlaceOk(f.aus) : _istJsonObjekt(f.werte) && Object.values(f.werte).every((v) => _formatReadValueOk(v))) : typeof f.feld === 'string' && _formatReadValueOk(f.wert)))) return undefined;
  if (!(d.listen || []).every((l) => (typeof l.liste === 'string' || (_istJsonObjekt(l.liste) && typeof l.liste.rolle === 'string')) && _istJsonObjekt(l.person || l.eintrag) && Object.values(l.person || l.eintrag).every((v) => _formatReadValueOk(v)))) return undefined;
  if (d.quelle !== undefined && !_formatReadValueOk(d.quelle)) return undefined;
  if (d.angaben && !Object.values(d.angaben).every((v) => _formatReadValueOk(v))) return undefined;
  return (text) => _formatReadFile(d, text);
}
/* DECLARATIVE WRITING. `angaben-schreiben.baue@1` builds a JSON file from { huelle: { <name>: text | { aus: <source>, … } } }: the module names the keys
   and their order, the kernel only the sources below. Every value of the depot passes baueAusMapping or the reference table, with the filters
   of the call (visible, sensitive, provenance); a module cannot switch a filter off. */
const FORMAT_WRITE_SOURCES = Object.freeze({
  'zeitpunkt': (s) => (s.sekunden ? Math.floor(Date.now() / 1000) : new Date().toISOString()),
  'angabe': (s) => formatAngaben(s.format)[s.angabe],
  'zuordnung': (s, run) => _formatMapped(s, run),
  'offenlegbar': (s, run) => _formatSelectable(run.rows[s.von], run),
  'vertretung': (s, run) => _formatEnteredByOthers(s, run),
  'zurueckgehalten': (s, run) => _formatHeldBack(run.rows[s.von], run),
  'nicht-uebernommen': (s, run) => _formatNotTaken(run.rows[s.von], run),
  'bezuege': (s, run) => _referencedValues(_referenceTable(s.tabelle), s.schluessel, run.opt),
  'bezugsstand': (s) => _referenceTable(s.tabelle).stand || null,
});
/* What leaves by the mapping table of a row, worked out once per file. It is always a self statement: a detail that comes from a checked credential
   stays out, whatever the caller passes on (U2-ADR-030). `sprachfrei`: a machine format, its values never depend on the language of the interface.
   `anschrift`: { ziel, teile } puts the address into one object, the module names the target of each part. */
function _formatMapped(row, run) {
  if (run.mapped.has(row)) return run.mapped.get(row);
  const area = formatBereich(row.zuordnung);
  const opt = Object.assign({}, run.opt, { ohneWahrheitsFilter: false, _zurueck: run.heldBack, _nichtUebernommen: run.notTaken }, row.sprachfrei ? { sprachfrei: true } : {});
  const found = baueAusMapping(area, formatZuordnung(row.zuordnung), opt);
  const address = row.anschrift ? _formatAddress(area, row.anschrift.teile, opt) : {};
  if (Object.keys(address).length) found[row.anschrift.ziel] = address;
  run.mapped.set(row, found);
  return found;
}
// The address by the one rule for outputs (U2-ADR-467): confirmed parts, else the line as it was entered; no country, because the depot has none.
function _formatAddress(area, targets, opt) {
  const read = (id) => ((!opt.sensibel && feldIstSensibel(feldDefFuer(area, id), area)) ? '' : (_liesSektorWertText(area, id) || ''));
  const a = anschriftFuerAusgabe(area, { sektoren: { [area]: _identitaetAnschriftFelder(read) } });
  const parts = (a.postcode || a.town) ? ['strasseNr', 'postcode', 'town'] : ['strasseNr', 'plzOrt'];
  return Object.fromEntries(parts.filter((p) => a[p]).map((p) => [targets[p], a[p]]));
}
// The names among them that the holder can disclose one by one (`sd` in the mapping table).
function _formatSelectable(row, run) {
  const found = _formatMapped(row, run);
  return formatZuordnung(row.zuordnung).filter((m) => m.sd && Object.prototype.hasOwnProperty.call(found, m.ziel)).map((m) => m.ziel);
}
// For the notice in the app (keys with `__` never reach a file): what stayed out because a credential carries it, and what the target cannot hold.
function _formatHeldBack(row, run) {
  _formatMapped(row, run);
  return run.heldBack.length ? run.heldBack.map((z) => z.ziel) : undefined;
}
function _formatNotTaken(row, run) {
  _formatMapped(row, run);
  return run.notTaken.length ? run.notTaken.flatMap((n) => n.eintraege) : undefined;
}
/* Who entered a detail for the person (U2-ADR-030, addendum): only details in the file, only those by somebody else, with the name as it stood then.
   The id of the managed depot is not named: an internal identifier is not for a receiver. The kind of representation stands there only when it is
   one that the module names (`arten`) and all named details come from the person who hands out now; the PDF says the same. */
function _formatEnteredByOthers(s, run) {
  const row = run.rows[s.von], found = _formatMapped(row, run), area = formatBereich(row.zuordnung), names = s.namen;
  const list = [], by = [];   // ids: two empty names do not count as the same person
  for (const m of formatZuordnung(row.zuordnung)) {
    const stamp = Object.prototype.hasOwnProperty.call(found, m.ziel) ? _letzterStempel(area, m.feld) : null;
    if (!actsForOther(stamp)) continue;
    list.push({ [names.feld]: m.ziel, [names.durch]: personNameZurAusgabe(stamp.akteur, stamp.eingabeDurchName) });
    by.push(stamp.akteur);
  }
  if (!list.length) return undefined;
  const out = { [names.hinweis]: formatAngaben(s.format)[s.angabe], [names.felder]: list };
  const now = aktuellerSitzungsAkteur(), kind = _aktuelleVertretungsArt();
  if (s.arten.includes(kind) && by.every((id) => !!now && id === now.personId)) out[names.art] = kind;
  return out;
}
const _FORMAT_WRITE_FROM = Object.freeze(['offenlegbar', 'vertretung', 'zurueckgehalten', 'nicht-uebernommen']);   // these read another row (`von`)
function _formatWriteRowOk(s, rows) {
  if (_FORMAT_WRITE_FROM.includes(s.aus) && !(_istJsonObjekt(_eigenerWert(rows, s.von)) && rows[s.von].aus === 'zuordnung')) return false;
  if (s.aus === 'vertretung' && !(_istJsonObjekt(s.namen) && ['hinweis', 'felder', 'feld', 'durch', 'art'].every((k) => typeof s.namen[k] === 'string') && Array.isArray(s.arten))) return false;
  return s.anschrift === undefined || (_istJsonObjekt(s.anschrift) && typeof s.anschrift.ziel === 'string' && _istJsonObjekt(s.anschrift.teile)
    && ['strasseNr', 'postcode', 'town', 'plzOrt'].every((k) => typeof s.anschrift.teile[k] === 'string'));
}
function _formatWriter(d) {
  if (!_istJsonObjekt(d.huelle)) return undefined;
  if (!Object.values(d.huelle).every((s) => typeof s === 'string' || (_istJsonObjekt(s) && typeof _eigenerWert(FORMAT_WRITE_SOURCES, s.aus) === 'function' && (s.tabelle === undefined ? !/^bezug/.test(s.aus) : !!_referenceTable(s.tabelle))
    && (s.aus !== 'bezuege' || typeof s.schluessel === 'string') && _formatWriteRowOk(s, d.huelle)))) return undefined;
  // The tables of references are named on the function: what a file carries from other areas is offered for choice before it leaves.
  const referenceTables = Object.values(d.huelle).filter((s) => _istJsonObjekt(s) && s.aus === 'bezuege').map((s) => s.tabelle);
  return Object.assign((opt) => {
    const run = { opt: opt || {}, rows: d.huelle, mapped: new Map(), heldBack: [], notTaken: [] };
    return Object.fromEntries(Object.entries(d.huelle).map(([k, s]) => [k, typeof s === 'string' ? s : _eigenerWert(FORMAT_WRITE_SOURCES, s.aus)(s, run)]).filter(([, v]) => v !== undefined));
  }, { referenceTables });
}
/* An XML document from the description { zuordnung, pflicht, verbinden, vorlage }: the mapping table gives the values `w`, `verbinden` joins several of
   them to one text, `vorlage` is the document for the template engine (_vorlageFuellen) with `w` and what the caller adds (`extra`). The
   filters are the caller's; the description cannot set them. Without a required value there is no file but { grund }. */
function _formatWriteXml(d, opt, extra) {
  const w = baueAusMapping(extra.sektorId, formatZuordnung(d.zuordnung), opt);
  if (extra.ergaenzen) extra.ergaenzen(w);
  // Without the list of mandatory details there is no file either: a gap in the module never means that nothing is mandatory.
  if (!Array.isArray(d.pflicht) || !d.pflicht.length || d.pflicht.some((k) => !w[k])) return { grund: 'pflichtangabe-fehlt' };
  for (const [name, v] of Object.entries(d.verbinden || {})) w[name] = v.teile.map((k) => w[k]).filter(Boolean).join(v.trenner);
  const doc = _vorlageFuellen(d.vorlage, {}, { w, extra: extra.werte || {} }, 0, null);
  return doc === _VORLAGE_AUSLASSEN ? null : _objektAlsXmlDokument(doc);
}
/* Bausteine mit Angaben: jede Funktion nimmt die Angaben des Moduls (`mit`) und liefert die Funktion des Formats. So entsteht ein neues
   Format oder eine neue Zuordnung ohne Eingriff in den Kern. Fehlt eine Pflichtangabe, liefert der Baustein nichts und der Eintrag fällt. */
const FORMAT_BAUSTEINE = Object.freeze({
  ...FORMAT_FUNCTIONS.parts,   // from formats/
  // Text erkennen: kein Muster aus `ohne`, dann ein Muster aus `eines` oder mindestens `mindestens` der JSON-Schlüssel aus `schluessel`.
  "text-muster.erkennen@1": (mit) => (!Array.isArray(mit.eines) ? undefined : (t) => {
    const s = _formatText(t);
    if ((mit.ohne || []).some((re) => re.test(s))) return false;
    if (mit.eines.some((re) => re.test(s))) return true;
    return !!mit.schluessel && mit.schluessel.filter((k) => s.indexOf('"' + k + '"') >= 0).length >= mit.mindestens;
  }),
  // JSON erkennen: `alle` Bedingungen und, wenn genannt, `eine` davon; `auchListe` nimmt auch eine Liste als Wurzel, `leser: "claims"` auch die kompakte Form.
  "json-form.erkennen@1": (mit) => (!Array.isArray(mit.alle) || !(mit.leser === undefined || mit.leser === 'claims') ? undefined : (t) => {
    const o = mit.leser === 'claims' ? _claimsObject(t) : _jsonParse(t);
    if (!(mit.auchListe ? (!!o && typeof o === 'object') : _istJsonObjekt(o))) return false;
    return mit.alle.every((b) => _formatJsonBedingung(o, b)) && (!mit.eine || mit.eine.some((b) => _formatJsonBedingung(o, b)));
  }),
  // Ein Nachweis als JWS in kompakter Form, dessen Nutzlast den Typ aus dem Modul nennt (selbst deklariert, die Signatur prüft der Einlass).
  "jws-nachweistyp.erkennen@1": (mit) => (typeof mit.typ !== 'string' ? undefined : (t) => {
    const teile = _formatText(t).trim().split('.');
    if (teile.length !== 3) return false;
    if (!/^[A-Za-z0-9_-]+$/.test(teile[0]) || !/^[A-Za-z0-9_-]+$/.test(teile[1])) return false;
    try {
      const payload = JSON.parse(_jwsB64uToString(teile[1]));
      const typ = payload && (payload.type || (payload.vc && payload.vc.type));
      return (Array.isArray(typ) ? typ : (typ ? [typ] : [])).indexOf(mit.typ) !== -1;
    } catch (e) { return false; }
  }),
  // Reads the file of an earlier app; `bundle` is the mark in `_typ` of a file with several profiles, `foreign` the keys that show the file of another format.
  "earlier-app.parse@1": (mit) => (typeof mit.bundle !== 'string' || !mit.bundle || !Array.isArray(mit.foreign) || !mit.foreign.length ? undefined
    : (text) => { const p = EARLIER_APP_FUNCTIONS.read(text, mit.bundle, mit.foreign); return p ? EARLIER_APP_FUNCTIONS.plan(p) : null; }),
  "spaltenliste.transform@1": (mit) => (_istJsonObjekt(mit.spalten) ? _svListe(mit.spalten).transform : undefined),
  "spaltenliste.rueck@1": (mit) => (_istJsonObjekt(mit.spalten) ? _svListe(mit.spalten).rueck : undefined),
  // Codes of countries (ISO 3166-1 alpha-2) for a field that is bound to a code list; `feld` is the field with its area.
  "country-codes.transform@1": (mit) => (typeof mit.feld === 'string' ? (raw, opt) => countryCodesOut(mit.feld, raw, opt) : undefined),
  "country-codes.rueck@1": (mit) => (typeof mit.feld === 'string' ? (v) => countryCodesBack(mit.feld, v) : undefined),
  // The named parts of an object as one text, in the order of the module; nothing without an object.
  "joined-parts.rueck@1": (mit) => (Array.isArray(mit.teile) && typeof mit.trenner === 'string' ? (v) => (_istJsonObjekt(v)
    ? mit.teile.map((k) => (typeof v[k] === 'string' ? v[k].trim() : '')).filter(Boolean).join(mit.trenner) : '') : undefined),
  "rechtsraum-code.rueck@1": (mit) => (typeof mit.feld === 'string' ? (v) => rechtsraumCodeAusSchluesseln(mit.feld, v) : undefined),
  // The documents that a template of the module makes from the released details; null when a condition keeps the way closed.
  "documents.build@1": (mit) => (typeof mit.format !== 'string' ? undefined : (opt) => {
    const made = formatDocuments(mit.format, opt && opt.jetzt, opt).bundles;
    return made.length ? made : null;
  }),
  // One bundle with several documents, from the row of the format; null when a condition keeps the way shut.
  "bundle.build@1": (mit) => (typeof mit.format !== 'string' ? undefined : (opt) => formatBundle(mit.format, opt && opt.jetzt, opt).bundle),
  // Reads a file by the description in the module: where each value stands and which field it goes to (_formatReadFile).
  "angaben-lesen.parse@1": (mit) => _formatReader(mit),
  // A code by the table of a module (G4); a value the table does not know writes nothing.
  "werte.transform@1": (mit) => (typeof mit.format === 'string' && typeof mit.angabe === 'string' ? (w) => _eigenerWert(formatAngaben(mit.format)[mit.angabe] || {}, String(w || '').toLowerCase()) || undefined : undefined),
  // Writes a JSON file by the description in the module (_formatWriter).
  "angaben-schreiben.baue@1": (mit) => _formatWriter(mit),
  // Angaben, die erst beim Zugriff feststehen (Getter)
  "mapping@1": (mit) => () => formatZuordnung(mit.mapping),
  "companion@1": () => () => (AB_WERK_BEGLEITTEXT && AB_WERK_BEGLEITTEXT.zuordnung) || {},
  "terms@1": (mit) => () => { const t = _eigenerWert(TERMINOLOGY, mit.terms) || {}; return mit.name ? _eigenerWert(t, mit.name) : t; },
  "bereich-mit-rolle@1": (mit) => () => bereichMitRolle(mit.rolle),
  "bereich-mit-export@1": (mit) => () => _bereichMitExport(mit.export),
  "ausgabe-angabe@1": (mit) => () => _ausgabeAngabe(mit.register, mit.angabe, mit.sonst),
});
// Die Funktion zu einem Verweis des Moduls, `{ <k>: '<name>@1' }` oder mit Angaben `{ <k>: '<name>@1', mit: { … } }`; ohne Mechanik undefined.
function _formatMechanik(d, k, fehlt) {
  const name = d[k];
  if (!Object.prototype.hasOwnProperty.call(d, 'mit')) return _eigenerWert(FORMAT_MECHANIK, name);
  const baustein = _istJsonObjekt(d.mit) ? _eigenerWert(FORMAT_BAUSTEINE, name) : undefined;
  if (!baustein) return undefined;
  return baustein(_formatDatenWert(d.mit, fehlt));
}
function _formatIstVerweis(d, k) { return _istJsonObjekt(d) && typeof d[k] === 'string' && Object.keys(d).every((x) => x === k || x === 'mit'); }
// Daten eines Moduls → Wert im Kern. `fehlt` sammelt Namen ohne Mechanik.
function _formatDatenWert(d, fehlt) {
  if (Array.isArray(d)) return d.map((x) => _formatDatenWert(x, fehlt));
  if (_formatIstVerweis(d, 'wandler')) { const f = _formatMechanik(d, 'wandler', fehlt); if (typeof f !== 'function') fehlt.push(d.wandler); return f; }
  if (d && typeof d === 'object' && typeof d.muster === 'string' && Object.keys(d).every((k) => k === 'muster' || k === 'flags')) return new RegExp(d.muster, d.flags || '');
  if (d && typeof d === 'object') {
    const o = {};
    for (const k of Object.keys(d)) {
      if (_formatIstVerweis(d[k], 'getter')) {
        const g = _formatMechanik(d[k], 'getter', fehlt);
        if (typeof g !== 'function') { fehlt.push(d[k].getter); continue; }
        Object.defineProperty(o, k, { get: g, enumerable: true, configurable: true });
      } else o[k] = _formatDatenWert(d[k], fehlt);
    }
    return o;
  }
  return d;
}
function _formatEintragBauen(teil, fehlt) {
  const roh = Object.assign({}, teil);
  const reihe = roh.reihe, schluessel = Array.isArray(roh.schluessel) ? roh.schluessel : null;
  const texte = roh.texte || {}, texteGetter = roh.texteGetter || {};
  delete roh.reihe; delete roh.schluessel; delete roh.texte; delete roh.texteGetter;
  const werte = _formatDatenWert(roh, fehlt);
  const o = {};
  const alle = schluessel || Object.keys(werte).concat(Object.keys(texte), Object.keys(texteGetter));
  for (const k of alle) {
    if (Object.prototype.hasOwnProperty.call(texteGetter, k)) { const s = texteGetter[k]; Object.defineProperty(o, k, { get() { return STRINGS[s]; }, enumerable: true, configurable: true }); }
    else if (Object.prototype.hasOwnProperty.call(texte, k)) o[k] = STRINGS[texte[k]];
    else if (Object.prototype.hasOwnProperty.call(werte, k)) Object.defineProperty(o, k, Object.getOwnPropertyDescriptor(werte, k));
  }
  return { reihe: Number.isInteger(reihe) ? reihe : Infinity, eintrag: o };
}
function _formatBegriffeOhneBeschreibung(o) {
  const r = {};
  for (const [k, v] of Object.entries(o)) {
    if (_isInnerKey(k)) continue;
    r[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? _formatBegriffeOhneBeschreibung(v) : v;
  }
  return r;
}
/* Die Formate einer Richtung aus den Format-Modulen ab Werk, nach `reihe` (der engere Erkenner vor dem breiteren). Auch die eigenen Formate
   des Depots (Sicherung, Wiederherstellung, Antworten auf eigene Blätter) sind Module. Trägt schon ein Modul die Kennung, fällt das zweite. */
function _formatListeBauen(richtung) {
  const liste = [];
  const gesehen = new Set();
  for (const m of (Array.isArray(AB_WERK_FORMAT_EINTRAEGE) ? AB_WERK_FORMAT_EINTRAEGE : [])) {
    if (!m || m.modulTyp !== 'formatEintrag' || typeof m.format !== 'string' || !m[richtung]) continue;
    if (gesehen.has(m.format)) { FORMAT_MODUL_VERWORFEN.push({ format: m.format, richtung, grund: 'doppelt' }); continue; }
    const fehlt = [];
    const b = _formatEintragBauen(m[richtung], fehlt);
    if (b.eintrag.id !== m.format) fehlt.push('id');
    if (fehlt.length) { FORMAT_MODUL_VERWORFEN.push({ format: m.format, richtung, grund: 'mechanik', fehlt }); continue; }
    gesehen.add(m.format);
    liste.push(b);
    // Begriffe des Formats (Codes, Profile, Anzeigetexte eines Standards, z. B. ISiK): sie kommen mit dem Modul, nicht mit dem Gerüst.
    // Schlüssel mit `_` (Zweck, Herkunft) sind Beschreibung und gehen nicht ins Register. Einmal je Modul, in der Ausgabe-Richtung.
    if (richtung === 'export' && m.begriffe && typeof m.begriffe === 'object') registerTerminology(_formatBegriffeOhneBeschreibung(m.begriffe));
  }
  liste.sort((x, y) => x.reihe - y.reihe);
  if (richtung === 'export') for (const { eintrag } of liste) _formatReleaseGate(eintrag);
  return Object.freeze(liste.map((x) => x.eintrag));
}
/* THE RELEASE OF AN OUTPUT (U2-ADR-468, addendum 2026-12-23). Every format from the factory says whether its output needs a release, `release` of its
   export: 'none' (needs none), 'pending' (needs one, nobody has given it), or { date, reason } (given; only a commit does that). A real calendar date and a
   reason, nothing else. No statement, an unreadable one or two modules with the same name keep the output shut. Read from the modules of the factory
   only, never from a depot, a loaded module or a setting. The result is the reason that keeps the output shut, '' when it is open.
   Probe: tests/format-release.test.js. */
function _formatReleaseReason(format) {
  const modules = (Array.isArray(AB_WERK_FORMAT_EINTRAEGE) ? AB_WERK_FORMAT_EINTRAEGE : [])
    .filter((m) => m && m.modulTyp === 'formatEintrag' && m.format === format && _istJsonObjekt(m.export));
  const release = modules.length === 1 ? _eigenerWert(modules[0].export, 'release') : undefined;
  if (release === 'none') return '';
  if (release === 'pending') return 'release-pending';
  if (!_istJsonObjekt(release) || Object.keys(release).sort().join() !== 'date,reason') return 'release-missing';
  const { date, reason } = release;
  if (typeof reason !== 'string' || !reason.trim() || typeof date !== 'string' || date.length !== 10) return 'release-missing';
  return _kalenderDatum(date) ? '' : 'release-missing';   // a whole day that exists
}
/* The gate stands at the functions that make the output, so no way out passes it: shut, `baue` gives nothing and `pdf` makes no page. */
function _formatReleaseGate(entry) {
  if (!_formatReleaseReason(entry.id)) return;
  for (const name of ['baue', 'pdf']) if (typeof entry[name] === 'function') entry[name] = () => null;
}
// Die Formate einer Richtung ('export' | 'import'), einmal gebaut.
const _FORMAT_LISTEN = {};
function formatListe(richtung) { return _FORMAT_LISTEN[richtung] || (_FORMAT_LISTEN[richtung] = _formatListeBauen(richtung)); }
/* Alle Kennungen der Format-Module ab Werk, auch die früheren, gelesen aus den Moduldaten und nicht aus den gebauten Einträgen: reserviert
   ist, was mitgeliefert wird, nicht, was gelingt. Verwirft der Kern ein Modul, bleibt seine Kennung für fremde Module gesperrt (U2-ADR-145). */
function formatKennungenAbWerk() {
  const aus = new Set();
  const dazu = (k) => { if (typeof k === 'string' && k.trim()) aus.add(k.trim()); };
  for (const m of (Array.isArray(AB_WERK_FORMAT_EINTRAEGE) ? AB_WERK_FORMAT_EINTRAEGE : [])) {
    if (!m || typeof m !== 'object') continue;
    dazu(m.format);
    for (const teil of [m.export, m.import]) {
      if (!teil || typeof teil !== 'object') continue;
      dazu(teil.id);
      for (const f of (Array.isArray(teil.fruehereKennungen) ? teil.fruehereKennungen : [])) dazu(String(f).split('@')[0]);
    }
  }
  return Array.from(aus);
}
// Eine Zuordnungstabelle mit ihrer Kennung, aus ihrem Format-Modul und einmal gebaut; ohne Modul leer.
const _FORMAT_ZUORDNUNGEN = new Map();
function formatZuordnung(kennung) {
  if (!_FORMAT_ZUORDNUNGEN.has(kennung)) _FORMAT_ZUORDNUNGEN.set(kennung, Object.freeze(_formatZuordnungBauen(kennung)));
  return _FORMAT_ZUORDNUNGEN.get(kennung);
}
function _formatZuordnungBauen(kennung) {
  const m = (Array.isArray(AB_WERK_FORMAT_ZUORDNUNGEN) ? AB_WERK_FORMAT_ZUORDNUNGEN : []).find((x) => x && x.modulTyp === 'formatZuordnung' && x.zuordnung === kennung);
  if (!m || !m.zeilen || typeof m.zeilen !== 'object') return [];
  const fehlt = [];
  const t = _formatDatenWert(m.zeilen, fehlt);
  if (fehlt.length) { FORMAT_MODUL_VERWORFEN.push({ zuordnung: kennung, grund: 'mechanik', fehlt }); return []; }
  return t;
}
/* Die festen Angaben eines Formats, die keine Zeile einer Zuordnung sind: Zielbereich, Zielfeld, Hinweissatz der Datei, Titel und Codes
   nach dem Standard. Sie stehen im Modul (Tabelle `format-angaben`, Schlüssel ist das Format); ohne Modul leer. */
function formatAngaben(format) {
  const t = formatZuordnung('format-angaben');
  return (!Array.isArray(t) && _eigenerWert(t, format)) || {};
}
function formatBereich(format) { return formatAngaben(format).sektor; }
/* Abbildungstabellen der Ausgabewege (formatZuordnung('fhir-ips'), formatZuordnung('vcard')): welches Depotfeld an welches Ziel geht. Die Ausgabe
   liest die Felder aus der Tabelle; aus derselben Tabelle entstehen die Zuordnungen des Feldregisters (tools/zuordnungen-aus-kern.js).
   Je Zeile `register: [{ datensatz, ziel, grad, begruendung? }]`; `grad` nach SKOS, gelesen vom Depotfeld zum Ziel: exakt
   (exactMatch), naeherung (closeMatch), weit (broadMatch: das Ziel ist weiter, das Depotfeld etwa ein Teil davon), eng (narrowMatch:
   das Ziel ist enger als das Depotfeld). Ein Ziel `null` heißt: noch nicht zugeordnet.
   Mehrere Zeilen mit demselben Ziel stehen in der Reihenfolge, in der die Ausgabe sie zusammensetzt; die erste ist die Zeile,
   in die das Einlesen den Wert zurückschreibt. */
function _abbildungFelder(tabelle, ziel, teil) {
  return tabelle.filter((z) => z.ziel === ziel && (teil === undefined || z.teil === teil)).map((z) => z.feld);
}
/* A held original goes out in two more ways beside itself: with its cover (who keeps it and passed it on, 28.09.2026; the format is named by the row custody-cover of format-angaben), and as a
   document of the person (below). Probe: tests/verwahrungsnachweis-huelle.test.js. */
function custodyCover(id, now) { return _formatTask(formatAngaben('custody-cover').format, 'custody')({ id, now }); }   // without the row there is no cover
// Eine Weitergabe: die Hülle trägt neben dem Original Name und Kennung der Person. Darum gilt MyTerms Teil D wie
// beim FHIR-Auszug — erst vereinbaren, dann der Auszug; ohne Festlegung läuft `mitVereinbarung` sofort durch.
function flowMappeVerwahrungHerunterladen(id) {
  let cover;
  const mime = formatAngaben('custody-cover').mime;
  try { cover = custodyCover(id); } catch (_) { if (ui && ui.toast) ui.toast(STRINGS.importUngueltig, 'fehler'); return undefined; }
  nachweisGueltigkeitMelden(mappeNachweisGueltigkeit(mappeEintrag(id)));   // v867
  const umfang = (mappeEintrag(id) || {}).beschriftung;
  return mitVereinbarung('verwahrungsnachweis', (vb) => {
    const blob = new Blob([JSON.stringify(cover, null, 1)], { type: mime });
    return dateiAusgeben(blob, _dateiNamePraefix() + '_' + _dateinameWort('dateinameVerwahrungsnachweis') + '_' + heuteLokal() + '.json', mime)
      .then((weg) => { _nachWeitergabeNachfragen('verwahrungsnachweis', weg, vb, { umfang }); return weg; });   // Herausgegeben (25.10.2026)
  });
}

/* THE DOCUMENT OF THE PERSON FROM A HELD ORIGINAL (22.10.2026, addendum to U2-ADR-444; the format moved to its file on 23.12.2026, U2-ADR-146). Beside
   the original and its cover this is a third way: a NEW document in the format of the original whose author is the person. The only source is the
   original, never a field of the depot (U2-ADR-050 E3). Which document types have it, says a row of format-angaben with `personDocument`:
   package of the type, function of the format file, channel of the agreement, file name and texts. The kernel names no type.
   Probe: tests/eu-lab-dokument-der-person.test.js. */
function personDocumentType(e) {
  if (!e || !e.autoritativ) return null;
  const rows = formatZuordnung('format-angaben');
  return Object.values(rows).find((r) => r && typeof r.personDocument === 'string' && typeof r.base === 'string' && _samePackage(originalKind(e), r.package)
    && !!_eigenerWert(FORMAT_FUNCTIONS.internal, r.personDocument)) || null;
}
/* The held original for a format file: only its own content, its bytes, and what the kernel adds (time, identifiers, texts). */
function _releasedHeldDocument(opt) {
  const e = mappeEintrag(opt.id), type = personDocumentType(e);
  if (!type) throw new Error('person-document-no-original');
  const kept = _keptOriginal(e, opt.now);
  if (!kept) throw new Error('person-document-no-bytes');
  return _frozenCopy({ ...kept, mime: e.mime || '', ids: { representative: uuidV4(), attachment: uuidV4(), document: uuidV4() },
    title: STRINGS[type.texte.title], noteHtml: _formatTask(type.base, 'narrative')(STRINGS[type.texte.note]).div });
}
function personDocument(id, now) {
  const type = personDocumentType(mappeEintrag(id));
  if (!type) throw new Error('person-document-no-original');
  return FORMAT_FUNCTIONS.internal[type.personDocument]({ id, now });
}
// Eine Weitergabe wie die Hülle: das Dokument trägt den Befund der Person. Darum dieselbe Tür wie der Verwahrungsnachweis.
/* Maschine, PDF, QR (29.11.2026, Befund xShare): ein eingelesenes medizinisches Dokument auch als PDF. Typ-agnostisch: das Template
   des Typs (`pdf` in originalTypes) gibt Titel und Kurzform, die Darstellung ist dieselbe wie bei der Patientenkurzakte (documentLinesModel,
   FHIR R4 Document Presentation, die Narrative des Ausstellers), und am PDF hängt das Original unverändert. Kein Zweig je Typ.
   Probe: tests/mappe-med-dokument-pdf.test.js. */
function originalPdfTemplate(e) {
  const def = (e && e.autoritativ) ? originalTypeOf(originalKind(e)) : null;
  return (def && def.pdf) ? def : null;
}
/* Bündel, Modell und Namen des PDF eines eingelesenen Dokuments, aus dem abgelegten Original. EINE Quelle für die PDF-Ausgabe
   (flowOriginalPdf) und die zweite Datei des Freigabe-Links (originalPdfBlob). Liefert { … } oder den Grund als Text. */
function _originalPdfBuild(id) {
  const e = mappeEintrag(id);
  const def = originalPdfTemplate(e);
  if (!def) return 'kein-template';
  const bytes = _autoritativRohBytes(e);
  let text = null, bundle = null;
  try { text = bytes ? new TextDecoder().decode(bytes) : null; bundle = text ? JSON.parse(text) : null; } catch (_) { bundle = null; }
  if (!bundle || _calledFormatIf('document', 'profiles')(text) === null) return 'kein-dokument';
  const name = String(anzeigeName(def.label, STRINGS.prueftermineNamenlos)).replace(/\s+/g, '');
  const dateiBasis = _dateiNamePraefix() + '_' + name + '_' + heuteLokal();
  return { e, bundle, dateiBasis, opt: { modell: documentPdfModel(text, { titel: def.label, kurzform: def.pdf.kurzform, eingelesenAm: e.hinzugefuegtAm }), anhang: { inhalt: bytes, name: name + '.json' } } };
}
function flowOriginalPdf(id) {
  const bau = _originalPdfBuild(id);
  if (bau === 'kein-dokument' && ui && ui.toast) ui.toast(importUngueltigNachricht(), 'fehler');
  if (typeof bau === 'string') return Promise.resolve(bau);
  const { e, bundle, dateiBasis, opt } = bau;
  return mitVereinbarung('mappe-dokument-pdf', (vb) => Promise.resolve(documentPdfOutput(bundle, dateiBasis, opt))
    .then((weg) => { _nachWeitergabeNachfragen('mappe-dokument-pdf', weg, vb, { umfang: e.beschriftung }); return weg; }));
}
/* Das PDF eines eingelesenen Dokuments als Blob, für die zweite Datei des Freigabe-Links (SHL, 18.12.2026, Bedingung Krypto S5:
   dieselbe Auswahl wie das FHIR-Original, nämlich derselbe Eintrag). Ohne Datenfassung im PDF (Zweck hochladen): das Original reist
   als eigene Datei daneben. null, wenn der Typ kein PDF-Template hat oder kein PDF entsteht. Probe: tests/shl-zwei-dateien-kern.test.js */
async function originalPdfBlob(id) {
  const bau = _originalPdfBuild(id);
  if (typeof bau === 'string') return null;
  const blob = await documentPdfBlob(bau.bundle, bau.dateiBasis, Object.assign({}, bau.opt, { zweck: { antwort: Promise.resolve(PDF_ZWECK_HOCHLADEN) } }));
  // null heißt nur: der Typ hat kein PDF. Scheitert der Bau, wirft es; der Aufrufer zeigt das (Auflage Krypto A1, 18.12.2026).
  if (blob && typeof blob !== 'string') return blob;
  throw new Error('PDF:fehlt');
}
function flowPersonDocumentDownload(id) {
  const type = personDocumentType(mappeEintrag(id));
  let content;
  try { content = personDocument(id); } catch (_) { if (ui && ui.toast) ui.toast(STRINGS.importUngueltig, 'fehler'); return undefined; }
  nachweisGueltigkeitMelden(mappeNachweisGueltigkeit(mappeEintrag(id)));
  const umfang = (mappeEintrag(id) || {}).beschriftung;
  return mitVereinbarung(type.channel, (vb) => {
    const blob = new Blob([JSON.stringify(content, null, 1)], { type: type.mime });
    return dateiAusgeben(blob, _dateiNamePraefix() + '_' + _dateinameWort(type.dateiname) + '_' + heuteLokal() + '.json', type.mime)
      .then((weg) => { _nachWeitergabeNachfragen(type.channel, weg, vb, { umfang }); return weg; });   // Herausgegeben (25.10.2026)
  });
}

/* NAMED ROW FILTERS (23.12.2026, befund NOTFALLKARTE-VOLLMACHTART). The module `list-row-filters` names, per filter, the fields of a row and the
   values it accepts; `null` in a list means the row carries no value there. It is a positive list: a value that is not named, an unknown
   filter and a missing module let no row pass. The filter an engine names under `represents` selects the documents whose persons decide on the
   person's own treatment (_decidesOnTreatment); a bank power of attorney is the same kind of document and is not named there. Emergency card,
   IPS and requests all ask here.
   Only modules ab Werk are read, never a depot. Probe: tests/notfallkarte-vollmachtart.test.js */
const LIST_ROW_FILTERS = _tiefEingefroren(inhaltAusModul('list-row-filters', 'objekt'));
function _rowFilterPasses(name, row) {
  const filter = _eigenerWert(LIST_ROW_FILTERS, name);
  const fields = filter && typeof filter === 'object' ? Object.keys(filter) : [];
  if (!row || typeof row !== 'object' || !fields.length) return false;
  return fields.every((f) => Array.isArray(filter[f]) && filter[f].indexOf(row[f] == null || row[f] === '' ? null : row[f]) >= 0);
}
/* A row cut for a file that is read again. A filter may take a row in which a detail was never entered; the reader cannot tell that from a detail held
   back here. So a cut never opens a filter that the whole row does not pass: then the type of the row stays back too, and if a filter still takes it,
   everything but its id. Changes `cut`. Probe: tests/notfallkarte-vollmachtart.test.js ([Held back]). */
function _cutOpensNoFilter(whole, cut) {
  const opened = () => Object.keys(LIST_ROW_FILTERS || {}).some((name) => _rowFilterPasses(name, cut) && !_rowFilterPasses(name, whole));
  if (opened()) delete cut[instrumentTypeField()];
  if (opened()) { const { id } = cut; for (const k of Object.keys(cut)) delete cut[k]; if (id !== undefined) cut.id = id; }
  return cut;
}
/* ── TERMS THAT THE PERSON LOADS (U2-ADR-468, addendum 2026-12-23) ──────────────────────────────────────────────
   Some standards ask for texts whose licence keeps them out of the product. The person brings the official file; the kernel checks it and stores
   only the terms in use, with their origin. Which code system that is, its accepted versions, the codes, licence and all sentences stand in a row of
   `format-angaben`; the kernel names none. Only modules from the factory are read, never one from the depot. If one detail is missing, none counts:
   every file is refused, and one that was loaded earlier counts as not loaded. Probes: named in the ADR. */
const LOADED_TERMS_FORM = 3;   // 2 = with the record of origin, 3 = with the checked version as its own field; an older form counts as not loaded
// The depot keys under which loaded terms are kept, as the rows name them (`depotKey`); the full export classifies them by these names.
const LOADED_TERMS_KEY_FORM = /^[a-z]+Eingelesen$/;
const LOADED_TERMS_KEYS = Object.freeze(Object.values(formatZuordnung('format-angaben')).map((a) => a && a.depotKey).filter((k) => LOADED_TERMS_KEY_FORM.test(k || '')));
const LOADED_FILE_LIMIT = 4 * 1024 * 1024;
const LOADED_TEXT_LIMIT = 300;
function termSource(name) {
  const a = formatAngaben(name);
  const text = (t) => typeof t === 'string' && !!t.trim();
  const codes = _istJsonObjekt(a.codes) ? a.codes : {}, names = Array.isArray(a.names) ? a.names : [];
  const complete = ['system', 'quelle', 'reader', 'licence', 'licenceNotice', 'warranty'].every((k) => text(a[k]))
    && LOADED_TERMS_KEY_FORM.test(a.depotKey || '') && names.length > 0 && Object.keys(codes).length === names.length && names.every((n) => text(_eigenerWert(codes, n)))
    && Array.isArray(a.fassungen) && a.fassungen.length > 0 && a.fassungen.every(text);
  return complete ? _frozenCopy(a) : null;
}
// The files of a tar archive (ustar), read only: name → bytes, without a leading "./".
function _tarFiles(bytes) {
  const dateien = new Map();
  let o = 0;
  const text = (a, b) => { let t = ''; for (let i = a; i < b && bytes[i]; i++) t += String.fromCharCode(bytes[i]); return t; };
  while (o + 512 <= bytes.length) {
    const kopfName = text(o, o + 100);
    if (!kopfName) break;
    const praefix = text(o + 345, o + 500);
    const groesse = parseInt(text(o + 124, o + 136).trim() || '0', 8);
    if (!Number.isFinite(groesse) || groesse < 0) break;
    const art = text(o + 156, o + 157);
    const voll = (praefix ? praefix + '/' + kopfName : kopfName).replace(/^\.\//, '');
    if ((art === '' || art === '0') && !dateien.has(voll)) dateien.set(voll, bytes.slice(o + 512, o + 512 + groesse));
    o += 512 + Math.ceil(groesse / 512) * 512;
  }
  return dateien;
}
async function _gunzip(bytes) {
  const unreadable = () => Object.assign(new Error('gzip'), { reason: 'package-unreadable' });
  if (typeof DecompressionStream !== 'function') throw unreadable();
  try {
    const ds = new DecompressionStream('gzip');
    const schreiber = ds.writable.getWriter();
    schreiber.write(bytes).catch(() => {});
    schreiber.close().catch(() => {});
    const leser = ds.readable.getReader();
    const teile = [];
    let laenge = 0;
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      laenge += value.length;
      if (laenge > LOADED_FILE_LIMIT * 8) throw Object.assign(new Error('gzip'), { reason: 'too-large' });
      teile.push(value);
    }
    const aus = new Uint8Array(laenge);
    let o = 0;
    for (const t of teile) { aus.set(t, o); o += t.length; }
    return aus;
  } catch (e) { throw (e && e.reason) ? e : unreadable(); }
}
/* Check what the person brings. Result: { ok: true, version, begriffe: { <name>: { code, display } }, copyright } or { ok: false, grund }. The file of
   the format reads; what it says is held against the module once more, so an answer of another shape is a refusal. */
function checkTerms(name, text) {
  const source = termSource(name);
  if (!source) return { ok: false, grund: 'source-missing' };
  if (typeof text !== 'string' || text.length > LOADED_FILE_LIMIT) return { ok: false, grund: 'too-large' };
  const r = _formatTask(source.reader, 'terms')({ text, source });
  if (!r || r.ok !== true) return { ok: false, grund: (r && typeof r.reason === 'string' && r.reason) || 'no-code-system' };
  if (!source.fassungen.includes(r.version)) return { ok: false, grund: 'version-not-accepted' };
  const begriffe = {};
  for (const n of source.names) {
    const display = _eigenerWert(r.displays || {}, n);
    if (typeof display !== 'string' || !display || display.length > LOADED_TEXT_LIMIT) return { ok: false, grund: 'text-missing' };
    begriffe[n] = { code: source.codes[n], display };
  }
  return { ok: true, version: r.version, begriffe, copyright: String(r.copyright || '') };
}
