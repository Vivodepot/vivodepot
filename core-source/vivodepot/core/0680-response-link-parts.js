async function antwortLinkTeile(jwe, opts) {
  if (typeof jwe !== 'string' || jwe.split('.').length !== 5) throw new Error('antwort-link-ohne-jwe');
  if (!antwortTraegtSignatur(jwe)) throw new Error('antwort-link-unsigniert');
  return _calledFormat('keyedLink', 'from-file')(new Blob([jwe], { type: 'application/jose' }), Object.assign({}, opts, { mime: 'application/jose' }));
}

/* THE ANSWER AS A FILE IN A STANDARD (S-6a, 30.11.2026; template in the module since 23.12.2026, U2-ADR-146). When the request names no format, the
   answer carries its details as a file in the standard of the format module (row `answer` of format-angaben: template, name, MIME type). The
   kernel names no format: it lays out the details neutrally and fills the template with the one engine (_ausgabeAusVorlage). The file goes the
   way of every target file (`ds.zieldatei`): attachment and QR in the PDF (antwortPdfModell, antwortPdfQr), button in the reading app. The
   envelope stays JWE (U2-ADR-449).
   · `id` of an item is the identifier of the request, so that the receiver finds its own identifier again.
   · Every detail goes out with its value, without grading by origin. What is missing stands as an item without a value, so that a partial
     answer does not look complete. What the person holds back is not named (order 8).
   Probe: tests/studio-antwort-questionnaireresponse.test.js. */
const _ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const _ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
/* A value under the name of its kind: boolean, integer, decimal, date, dateTime or code; null when it is none of these. */
function _valueByKind(x) {
  if (typeof x === 'boolean') return { boolean: x };
  if (typeof x === 'number' && Number.isFinite(x)) return Number.isInteger(x) ? { integer: x } : { decimal: x };
  if (typeof x === 'string') return _ISO_DAY.test(x) ? { date: x } : (_ISO_INSTANT.test(x) ? { dateTime: x } : null);
  if (x && typeof x === 'object' && typeof x.code === 'string' && x.code && typeof x.system === 'string' && x.system) {
    const display = x.display || x.label || x.anzeige;
    return { code: { system: x.system, code: x.code, display: typeof display === 'string' ? display : '' } };
  }
  return null;
}
/* The values of a field by kind; everything else as the text that the person saw in the overview before sending (`shown`). */
function _answerValues(raw, shown) {
  const list = (Array.isArray(raw) && raw.length ? raw : [raw]).map(_valueByKind);
  if (list.every(Boolean)) return list;
  const text = (typeof shown === 'string') ? shown.trim() : '';
  return text ? [{ text }] : [];
}
/* The answer as neutral context for the template. An identifier stands once; the first one counts. */
function _answerContext(ds) {
  const d = (ds && typeof ds === 'object') ? ds : {};
  const a = (d.anfrage && typeof d.anfrage === 'object') ? d.anfrage : {};
  const text = (x) => (typeof x === 'string' ? x : '');
  const created = text(d.erstelltAm || d.erzeugtAm);
  const items = new Map();
  const add = (f, values) => {
    const id = String((f && f.kennung) || '');
    if (!id || items.has(id)) return;
    const known = f.bereich && f.feld;
    items.set(id, { id, area: known ? String(f.bereich) : '', field: known ? String(f.feld) : '', label: text(f.label), values });
  };
  for (const f of (Array.isArray(d.felder) ? d.felder : [])) if (f) add(f, _answerValues(f.roh, f.wert));
  for (const f of (Array.isArray(d.fehlend) ? d.fehlend : [])) add(f, []);
  return { request: { id: text(a.vorgang), issuer: text(a.anbieterId) }, created: _ISO_INSTANT.test(created) ? created : '',
    sender: text(d.absender && d.absender.name).trim(), items: Array.from(items.values()) };
}
function answerDocument(ds) {
  const def = formatAngaben('answer');
  return def.vorlage ? _ausgabeAusVorlage(def, _answerContext(ds)) : null;
}
// The file. Its name carries no reference number and no purpose (U2-ADR-520 no. 3), only the date. Without a template there is no file.
function answerFile(ds) {
  const def = formatAngaben('answer'), content = answerDocument(ds);
  return content ? { format: def.format, dateiname: _dateiNamePraefix() + '_' + _dateinameWort(def.dateiname) + '_' + heuteLokal() + def.suffix,
    mime: def.mime, inhalt: JSON.stringify(content, null, 2) } : null;
}





// DER KERN LÄDT NICHT HOCH, und das bleibt so (U2-ADR-183). Der Host steht seit dem 21.09.2026:
// share.vivodepot.de, Upload über share.vivodepot.de/manifest.php. Hochgeladen wird dort, von der
// Bürgerin, über „Ablage öffnen" in flowDocumentLink: sie trägt die JWE-Datei hin und die URL zurück.
// Der Kern bleibt bei `connect-src 'none'`; diese Funktion ist darum ein Riegel, keine offene Stelle:
// wer sie aus dem Kern ruft, bekommt einen Fehler, keinen Netzaufruf.
async function linkUploadBlocked(jweCompact, optionen) {   // eslint-disable-line no-unused-vars
  throw _kennungsFehler('link-upload-nur-ablage-seite');
}

// Voller Provider-Weg (Erzeugung → Upload → URI). Endet BEWUSST am Riegel oben; der Offline-Teil davor
// (documentLinkParts, crypto/health-link.js) ist fertig und getestet, den Upload macht die Ablage-Seite.
async function documentLinkWithUpload(mappeId, opts) {
  const teile = await documentLinkParts(mappeId, opts);
  const url = await linkUploadBlocked(teile.jwe, { einmalGebrauch: true });   // Riegel: Upload nur über die Ablage-Seite
  return { uri: documentLinkAddress(teile, url), jwe: teile.jwe };
}
function documentLinkAddress(teile, url) { return _calledFormat('keyedLink', 'build')(teile, url); }

// Format-Erkennung am INHALT (nicht nur an der Dateiendung): nutzt die erkennen()-Prädikate der
// Registry. Formate des aktuellen Bereichs werden zuerst geprüft (bei Mehrdeutigkeit gewinnt der
// Kontext); danach der Rest. Liefert die Format-ID oder null, wenn nichts greift.
/* Reihenfolge der Erkenner: erst der Rang (`erkennerRang`, ohne Angabe 0 = spezifisch; ein allgemeiner Erkenner wie fhir-ips trägt 1), dann
   der Bereich des Ziels, dann die Reihenfolge der Registry. So fängt ein allgemeiner Erkenner kein Format, für das ein spezifischer Eintrag
   da ist, auch nicht, wenn das Ziel sein Bereich ist (Probe: tests/einlesen-erkenner-registry.test.js [Erkenner-Registry·Rang]). */
function _erkennerRang(f) { const r = Number(f && f.erkennerRang); return Number.isFinite(r) ? r : 0; }
function importFormatErkennen(text, sektorId) {
  const t = String(text == null ? '' : text);
  const kandidaten = alleImportFormate().filter(f => typeof f.erkennen === 'function')
    .slice().sort((a, b) => (_erkennerRang(a) - _erkennerRang(b))
      || (((a.sektor === sektorId) ? 0 : 1) - ((b.sektor === sektorId) ? 0 : 1)));
  for (const f of kandidaten) { try { if (f.erkennen(t)) return f.id; } catch (e) { /* defensiv */ } }
  return null;
}

/* ── Vorschau-Plan: was würde gesetzt/überschrieben? ──────────────────────────
   Eine reine Funktion (keine Mutation): vergleicht jedes einzulesende Feld mit dem
   aktuellen Stand und stuft es ein:
     'neu'      — Zielfeld leer        → wird gesetzt
     'gleich'   — Wert identisch       → übersprungen (kein Rauschen)
     'konflikt' — Zielfeld belegt, abw. → nur mit ausdrücklicher Wahl
   Listen werden als Block (n neue Einträge) ausgewiesen. neuWert ist stets in
   gespeicherter Form; neuText/altText sind Bürger-lesbar (feldWertText). */
const _SAME = 'gleich';   // the status of a row that the depot already has
/* Two references can read the same and mean two persons. True if the file names an entry of a register that the depot does not name; what only the depot
   names does not count, the file takes nothing away. Probe: tests/import-angedocktes-feld-formwechsel.test.js. */
const _refsOf = (v) => [].concat(v).filter((x) => _istJsonObjekt(x) && _isText(x.ref) && x.ref).map((x) => x.ref);
function _namesAnother(present, incoming) { const known = _refsOf(present); return _refsOf(incoming).some((id) => !known.includes(id)); }
/* TWO CODED CONTENTS THAT READ THE SAME BECOME ONE (29.12.2026, U2-ADR-165 addendum). The person reads the name; which code stands behind it is a matter of
   the depot. So nobody is asked about a code: the entry stands there once and keeps every code of both sides (the present one first, the others in
   `weitereCodes`), and a detail that only one side has is added. The same for every field with codes, at the one place both the import and the merge ask.
   The entries are matched whatever their order. Null: not coded, or the contents read differently. Otherwise
     value     the present content with all that the other one adds; `adds` true if that is anything; `added` the readable details, per entry
     apart     entries whose module calls a detail their identity (`apart` of a kind, U2-ADR-524): two different ones stay two entries, without a question
     against   the pairs that contradict each other in a detail, in the text itself or in a code, with the keys; the person is asked. `taken` is the content if
               the other side is chosen. What the other entries add is in `value` and in `taken`; the question names everything the two sides differ in.
   Two codes contradict each other if they are of one system, their official names differ and none is the broader one. A name that no list knows is no
   reason to ask. A code counts by system and code, a version of the list is no difference. Probe: tests/codes-united-without-question.test.js. */
const _codeKeyOf = (c) => (_istJsonObjekt(c) && _isText(c.system) && _isText(c.code) ? kanonischesCodeSystem(c.system) + '|' + c.code : _stabilJSON(c));
const _ENTRY_APART = _entryKeys((k) => k.apart || []);
const _codesOfEntry = (e) => [e.code].concat(Array.isArray(e.weitereCodes) ? e.weitereCodes : []).filter(Boolean);
const _detailsOfEntry = (e) => Object.keys(e).filter((k) => !['id', 'text', 'code', 'weitereCodes'].includes(k) && _importWertBelegt(e[k]));
const _codeListed = (c) => { const uri = kanonischesCodeSystem(c.system); for (const l of Object.values(CODE_LISTEN)) { const row = l.uri === uri && l.daten.find((d) => d.code === c.code); if (row) return { list: l, row }; } return null; };
const _codeTerm = (c) => { const known = _codeListed(c); return known ? known.row.quellBegriff || known.row.anzeigeName : ''; };
// The list says whether a longer code belongs to the shorter one it begins with (`nestedByPrefix`).
function _codesApart(a, b) {
  const known = _codeListed(a), other = _codeListed(b);
  if (!known || !other || kanonischesCodeSystem(a.system) !== kanonischesCodeSystem(b.system) || _codeTerm(a) === _codeTerm(b)) return false;
  return !(known.list.nestedByPrefix && (a.code.startsWith(b.code) || b.code.startsWith(a.code)));
}
// `entry` with the codes of `others` that it lacks.
function _withCodes(entry, others) {
  const known = new Set(_codesOfEntry(entry).map(_codeKeyOf));
  const more = others.filter((c) => { const k = _codeKeyOf(c), fresh = !known.has(k); known.add(k); return fresh; });
  if (!more.length) return entry;
  const out = Object.assign({}, entry);
  if (!out.code) out.code = more.shift();
  if (more.length) out.weitereCodes = (Array.isArray(out.weitereCodes) ? out.weitereCodes : []).concat(more);
  return out;
}
/* Does the text of the other side say something that the present entry does not say? Not if it is a name of the code, or only repeats the fields of the
   entry. A present text that says something of its own does not take in another strength either („5 mg“ in the text, „10 mg“ in the field of the file). */
function _textContradicts(present, incoming) {
  const plain = (t) => String(t || '').trim().toLowerCase(), text = plain(incoming.text), sides = [present, incoming];
  if (plain(present.text) === text) return false;
  const names = sides.map((e) => e.code && _codeListed(e.code)).filter(Boolean).flatMap(({ row }) => [row.anzeigeName, row.anzeigeQuelle, row.quellBegriff].concat(row.synonyme || [])).concat(sides.map((e) => _chipFeldText(e, 'name'))).filter(Boolean);
  const fields = sides.flatMap((e) => ENTRY_DETAILS.concat(ENTRY_LIST_FIELDS).map((k) => _chipFeldText(e, k))), strengths = sides.flatMap((e) => ENTRY_SUFFIXES.map((k) => _chipFeldText(e, k)));
  const said = new Set(names.concat(fields, names.flatMap((n) => strengths.map((x) => n + ' ' + x))).map(plain).filter(Boolean));
  if (!said.has(text) && !text.split(' · ').every((t) => said.has(plain(t)))) return true;
  return !names.map(plain).includes(plain(present.text)) && ENTRY_SUFFIXES.some((k) => _importWertBelegt(incoming[k]) && !_importWertBelegt(present[k]) && !_detailShown(present.text, incoming, k));
}
/* Two entries as one: `entry` stands there without an answer, `other` if the side of the file is chosen. Entries that contradict each other stay as they are,
   each as a whole: the intake of the one is not put to the strength of the other. */
function _entryUnited(present, incoming) {
  const same = (k) => _stabilJSON(present[k]) === _stabilJSON(incoming[k]), details = _detailsOfEntry(incoming), lacking = details.filter((k) => !_importWertBelegt(present[k]));
  const against = details.filter((k) => !lacking.includes(k) && !same(k)), codes = _codesOfEntry(present), known = codes.map(_codeKeyOf);
  if (_textContradicts(present, incoming)) against.unshift('text');
  if (_codesOfEntry(incoming).some((c) => !known.includes(_codeKeyOf(c)) && codes.some((o) => _codesApart(o, c)))) against.push('code');
  const entry = against.length ? present : _withCodes(Object.assign({}, present, Object.fromEntries(lacking.map((k) => [k, incoming[k]]))), _codesOfEntry(incoming));
  return { entry, other: against.length ? incoming : entry, against, lacking: against.length ? [] : lacking, apart: _ENTRY_APART.some((k) => against.includes(k)),
    likeness: _isText(present.id) && present.id === incoming.id ? Infinity : details.filter((k) => !lacking.includes(k) && same(k)).length * 2 + (_codesOfEntry(incoming).some((c) => known.includes(_codeKeyOf(c))) ? 1 : 0) };
}
const _asChips = (v) => [].concat(v).filter((x) => x != null).map((x) => (istCodierterWert(x) ? { text: x.anzeigeName, code: Object.assign({ system: x.system, code: x.code }, x.version ? { version: x.version } : {}) } : x));
// The same entries, whatever their order; the identifier of an entry says nothing.
const _sameEntries = (a, b) => { const all = (v) => _asChips(v).map((e) => _stabilJSON(Object.assign({}, e, { id: '' }))).sort(); return _stabilJSON(all(a)) === _stabilJSON(all(b)); };
const _codedContent = (field, ...contents) => !!field && !_isListField(field) && (!!field.codeListe || contents.flat().some((e) => istCodierterWert(e) || (_istJsonObjekt(e) && _istJsonObjekt(e.code))));
function _codedUnited(field, present, incoming) {
  if (!_codedContent(field, present, incoming)) return null;
  const readable = (e) => _istJsonObjekt(e) && _isText(e.text) && !!e.text.trim();
  const all = _asChips(present), was = all.filter(readable), comes = _asChips(incoming);
  // An entry of the other side without a text cannot be matched, and it is not passed over.
  if (!was.length || !comes.length || !comes.every(readable)) return null;
  const list = field.codeListe ? liesCodeListe(field.codeListe) : null;
  const reads = (e) => { const known = e.code && list && list.daten.find((d) => d.code === e.code.code); return known ? known.anzeigeName : (!e.code && _chipFeldText(e, 'name')) || e.text.trim(); };
  const pairs = was.flatMap((e, i) => comes.flatMap((c, j) => (reads(e) === reads(c) || e.text.trim() === c.text.trim() ? [Object.assign({ i, j, present: e, incoming: c }, _entryUnited(e, c))] : [])));
  const done = [], left = (p) => !done.some((q) => q.i === p.i || q.j === p.j), best = (x, y) => y.likeness - x.likeness || x.i - y.i || x.j - y.j;
  const alike = (x, y) => _stabilJSON([x.text, _detailsOfEntry(x).map((k) => [k, x[k]]).sort()]) === _stabilJSON([y.text, _detailsOfEntry(y).map((k) => [k, y[k]]).sort()]);
  for (;;) {
    const open = pairs.filter((p) => left(p) && !p.against.length).sort(best), p = open[0];
    // The same entry fits two others that say different things: which one is meant is not guessed.
    if (!p || open.some((q) => q !== p && q.likeness === p.likeness && ((q.i === p.i && !alike(q.incoming, p.incoming)) || (q.j === p.j && !alike(q.present, p.present))))) break;
    done.push(p);
  }
  // What is left contradicts each other or is open; an open pair keeps its two entries as they are.
  for (;;) {
    const p = pairs.filter((q) => left(q) && !q.apart).sort((x, y) => x.against.length - y.against.length || best(x, y))[0];
    if (!p) break;
    done.push(p.against.length ? p : Object.assign({}, p, { entry: p.present, other: p.incoming, lacking: [], open: true }));
  }
  const alone = (side) => (e, k) => !done.some((p) => p[side] === k), stays = (side) => (e, k) => { const own = pairs.filter((p) => p[side] === k); return own.length > 0 && own.every((p) => p.apart); };
  const added = comes.map((e, j) => (alone('j')(e, j) ? j : -1)).filter((j) => j >= 0);
  if (!added.every((j) => stays('j')(comes[j], j)) || !was.every((e, i) => !alone('i')(e, i) || stays('i')(e, i))) return null;
  const more = added.map((j) => { const e = Object.assign({}, comes[j]); if (all.some((x) => _istJsonObjekt(x) && x.id === e.id)) delete e.id; return e; });
  const content = (side) => all.map((e) => { const p = done.find((q) => q.present === e); return p ? p[side] : e; }).concat(more);
  const value = content('entry'), taken = content('other'), adds = _stabilJSON(value) !== _stabilJSON(all), against = done.filter((p) => p.open || p.against.length);
  return Object.assign({ value: adds ? value : present, adds, added: done.filter((p) => p.lacking.length).map((p) => ({ entry: p.entry, keys: p.lacking })), several: was.length > 1 },
    against.length ? { against, taken } : {});
}
/* What a detail of an entry says, with its label: from the kind of the entry, from the template of the field, else the detail alone. '' if it has no words. */
function _entryDetailSaid(field, entry, key) {
  if (key === 'text') return entry.text.trim();
  if (key === 'code') return listed([...new Set(_codesOfEntry(entry).map(_codeTerm).filter(Boolean))]);
  if (!_importWertBelegt(entry[key])) return '';
  const own = (Array.isArray(field.chipAngaben) ? field.chipAngaben : []).find((a) => a && a.id === key);
  if (own) return own.typ === 'text' || own.typ === 'datum' ? labelled(own.label || STRINGS.anzeigeSammelFeld, own.typ === 'datum' ? datumAnzeigen(entry[key]) || entry[key] : entry[key]) : chipUnterangabenAnzeige(entry, [own]);
  const parts = _eigenerWert(_entryParts(entry), key);
  const text = parts ? listed(parts.map((row) => Object.values(row).filter(Boolean).join(' '))) : _chipFeldText(entry, key);
  if (!text || (!parts && !ENTRY_KEYS.includes(key))) return '';
  const line = _ENTRY_KIND_LIST.flatMap((k) => k.row.concat(k.document)).find((r) => r.field === key);
  const label = line ? STRINGS[line.label] : ENTRY_DETAILS.includes(key) ? entryDetailText(key) : '', shown = datumAnzeigen(text) || text;
  return label ? labelled(label, shown) : shown;
}
// Does the text that stands there say the detail already? Whole words only: „5 mg“ does not stand in „15 mg“.
function _detailShown(text, entry, key) {
  const words = (t) => ' ' + String(t).replace(/(,(?=\s)|[\s·;()])+/g, ' ').trim() + ' ', known = key === 'code' && entry.code && _codeListed(entry.code);
  const value = known ? known.row.anzeigeName : _isText(entry[key]) ? entry[key] : '';
  return !!value.trim() && words(text).includes(words(value));
}
/* What two contents differ in, in words: `difference` for each side ([present, incoming]), or `another` with the kind of entry (a person, an institution, a
   document) where two of one name are meant and nothing tells them apart. Neither: the difference has no words. `texts`: what stands there for both sides; what
   it says already is not said again. Never a code or an identifier. */
function _importDifference(field, present, incoming, persons, texts) {
  if (texts[0] === texts[1] && (_namesAnother(present, incoming) || _namesAnother(incoming, present))) {
    const difference = _personDifference(present, incoming, persons);
    return difference ? { difference } : { another: field.entitaet || 'person' };
  }
  const united = _codedUnited(field, present, incoming);
  if (!united || !united.against) return {};
  const said = [(p) => p.present, (p) => p.incoming].map((of, side) => listed(united.against.flatMap((p) => {
    // What contradicts, and what only this side has; where it is open which entry is meant, every detail.
    const beside = side ? p.present : p.incoming, own = _detailsOfEntry(of(p)).filter((k) => p.open || p.against.includes(k) || !_importWertBelegt(beside[k]));
    const keys = p.against.filter((k) => k === 'text' || k === 'code').concat(own), details = keys.filter((k) => united.several || !_detailShown(texts[side], of(p), k)).map((k) => _entryDetailSaid(field, of(p), k)).filter(Boolean);
    return details.length && united.several && !p.against.includes('text') ? [of(p).text.trim(), ...details] : details;
  })));
  return said[0] === said[1] ? {} : { difference: said };
}
/* A reference of the file to a person whom only the file knows, with the name the file has for that person; otherwise the preview shows nothing there. */
function _namedFromFile(value, persons) {
  const named = (x) => {
    const name = _istJsonObjekt(x) && _isText(x.ref) && !x.override && !_entryById(data.menschen, x.ref) ? personNameZurAusgabe(x.ref, _nameOfEntry(persons, x.ref)) : '';
    return name ? { ref: x.ref, override: name } : x;
  };
  return Array.isArray(value) ? value.map(named) : named(value);
}
/* Two references that read the same and mean two persons: what tells the persons apart, in words, for each side ([present, incoming]; '' where a side has
   nothing). The first field of the person form that differs; a sensitive one only if no other does. Null if nothing can be said, or if more than one
   entry differs. Never a code or an identifier, and a withheld part of the name stays out as in the name itself. Probe: tests/import-same-text-difference.test.js. */
function _personDifference(present, incoming, persons) {
  const was = _refsOf(present), comes = _refsOf(incoming), gone = was.filter((id) => !comes.includes(id)), added = comes.filter((id) => !was.includes(id));
  if (gone.length !== 1 || added.length !== 1) return null;
  const pair = [gone[0], added[0]].map((id) => personZurAusgabe(_entryById(data.menschen, id) || _entryById(persons, id)));
  if (!pair[0] || !pair[1]) return null;
  const say = (u, m) => (feldEingetragen(u, m[u.id]) ? labelled(feldAusgabeBeschriftung(u), _wertTextMenschlich(u, m[u.id])) : '');
  const told = MENSCHEN_REGISTER_FELD.unterFelder.map((u) => ({ sensitive: feldIstSensibel(u), sides: pair.map((m) => say(u, m)) })).filter(({ sides }) => sides[0] !== sides[1]);
  const best = told.find((x) => !x.sensitive) || told[0];
  if (!best) return null;
  return [].concat(present).length > 1 ? best.sides.map((s, i) => (s ? listed([_nameOfEntry(pair, pair[i].id), s].filter(Boolean)) : '')) : best.sides;
}
/* The two sides of a question of the preview. The difference stands behind the text in words; if there are none for it and both read the same, the
   text stands on both sides and the side of the file says behind it that another person, institution or document is meant. `fileFirst`: the file is the first side. */
function _importSidesText(row, fileFirst) {
  const same = row.altText === row.neuText, words = row.difference;
  const side = (text, i) => (words && words[i] ? labelledAddition(inQuotes(text), words[i]) : inQuotes(text));
  const sides = [side(row.altText, 0), side(row.neuText, 1)];
  const another = same && !words && row.another ? _eigenerWert({ person: STRINGS.importOtherPerson, institution: STRINGS.importOtherInstitution, mappe: STRINGS.importOtherDocument }, row.another) : '';
  if (another) sides[fileFirst ? 0 : 1] = labelledAddition(inQuotes(row.altText), another);
  return sides;
}
function _importPlanZeile(sektorId, feldId, neuWert, persons) {
  /* B17 (30.07.2026, Fix-CC): _feldDef kennt nur flache Sektorfelder — eine feldId der Form
     `liste:<liste>:<typ>:<unterfeld>` (U2-ADR-096) fiel auf den Fallback zurück und zeigte der
     Bürgerin den technischen Selektor als Feldbeschriftung. feldDefFuer ist dieselbe Auflösung,
     die schon an fünf Stellen inline stand, bevor sie herausgelöst wurde (Kommentar an ihrer
     Definition) — hier die sechste Konsumentin statt einer siebten Kopie. */
  const sitId = _sitAusNs(sektorId);   // blatt-eigenes Feld: Definition und alter Wert aus dem Blatt
  const feld = (sitId ? situationsFeldDefFuer(sitId, feldId) : (feldDefFuer(sektorId, feldId) || _angedockteFeldDef(sektorId, feldId))) || { id: feldId, typ: 'text', label: _bereichNameFuerFeld(sektorId) };   // nie die Kennung (07.10.2026)
  const altRoh = sitId ? liesSituation(sitId)[feldId] : feldRohwert(sektorId, feldId);   // M1 Zug 5/Zug 1 — die EINE Auflösung
  const altBelegt = feldEingetragen(feld, altRoh);
  const neuText = _wertTextMenschlich(feld, _namedFromFile(neuWert, persons));
  const altText = altBelegt ? _wertTextMenschlich(feld, altRoh) : '';
  const row = { sektorId, feldId, label: feld.label, neuWert, neuText, altText, status: 'neu' };
  if (!altBelegt) return row;
  /* What the file adds to an entry is written without a question (`supplement`): under "new" if the person can read it, else the row counts as present. If
     another detail is asked, `supplement` is the content that stands there without the answer. `ofFile`: what the file itself says, where `neuWert` is more than that. */
  const united = _codedUnited(feld, altRoh, neuWert);
  if (united && !united.against) {
    const text = _wertTextMenschlich(feld, united.value), said = united.added.flatMap(({ entry, keys }) => keys.filter((k) => !_detailShown(text, entry, k)).map((k) => _entryDetailSaid(feld, entry, k))).filter(Boolean);
    return Object.assign(row, { neuWert: united.value, neuText: said.length ? labelledAddition(text, listed(said)) : text, status: text === altText && !said.length ? _SAME : 'neu', ofFile: neuWert }, united.adds ? { supplement: united.value } : {});
  }
  const same = altText === neuText;
  if (same && !_codedContent(feld, altRoh, neuWert) && !_namesAnother(altRoh, neuWert)) return Object.assign(row, { status: _SAME });
  if (united) Object.assign(row, { neuWert: united.taken, ofFile: neuWert }, united.adds ? { supplement: united.value } : {});
  return Object.assign(row, { status: 'konflikt' }, same || united ? _importDifference(feld, altRoh, neuWert, persons, [altText, neuText]) : {});
}
// Gemeinsame Plan-Montage aus einem geparsten/geprüften `roh`-Objekt ({felder,listen,register}).
/* ════ U2-ADR-037 Stufe 2 — Vokabular-Uebersetzer (Submission -> Feld-Modell) + Namensraum-Schutz ════
   Generator-Template-Felder (feldname/feldtyp/bereich/gruppe/codeSystem/codeWerte) werden in selbst-
   beschreibende Feld-Definitionen (s. docs/template-generator/field-model-schema.json) uebersetzt.
   Namensraum-Haertung: jede Template-feldId traegt den reservierten Praefix 'tpl_' -> eine Kollision
   mit einem Kern-Katalog-Feld ist strukturell unmoeglich; _feldDef bleibt als zweite Schicht. */
const _TEMPLATE_FELDID_PRAEFIX = 'tpl_';
// Bereich-Label -> technische sektorId (Differenztabelle 24.06.). Fehlt das Label -> Feld verworfen (namentlich).
/* HISTORISCH, nur zum LESEN: die deutschen Beschriftungen, unter denen der
   Template-Generator seine Bereiche bis zum 17.08.2026 einreichte. Seit Zug 1 des
   Auftrags „Die Bereichsliste wird ein andockbares Register" schreibt er IDs; diese
   Tabelle führt Bestands-Vorlagen weiter zurück und WÄCHST NICHT MEHR — ein neuer
   Bereich bekommt hier keinen Eintrag, weil er nie unter einer Beschriftung
   eingereicht wurde. Sie ist damit keine Bereichsliste mehr, sondern ein Archiv:
   sie darf hinter SEKTOREN zurückbleiben, ohne dass etwas fehlt. */
const _BEREICH_ALT_LABEL = inhaltAusModul('bereichsnamen-frueher', 'objekt');
/* Bereichs-Angabe eines Template-Felds → Bereichs-ID. DREI Wege, und die Reihenfolge ist
   Absicht: erst die ID gegen die EINE Quelle (SEKTOR_BY_ID) — damit ein neuer Bereich
   sofort trägt, ohne dass hier etwas nachgepflegt werden müsste; dann das Archiv der alten
   Beschriftungen; sonst nichts, und der Aufrufer verwirft das Feld namentlich.
   Vorher stand hier eine von Hand gepflegte Tabelle als EINZIGER Weg — sie war die zehnte
   Bereichsliste im Bestand und hätte bei jedem neuen Bereich nachgezogen werden müssen.
   VIERTER Weg (Kennungs-Umbau „Englisch vor v1", 15.09.2026): die alte deutsche Bereichs-ID
   (`verwaltung`, `vorsorge` …) — Vorlagen, die vor dem Umbau geschrieben wurden, tragen sie, und
   ohne diesen Weg fiele jedes ihrer Felder mit `grund: 'bereich'` still heraus. Quelle ist das
   eingebackene KENNUNG_MAPPING (dieselbe Tabelle wie Stufe 81), keine elfte Liste. Der try fängt
   den Aufruf während der Initialisierung ab, bevor KENNUNG_MAPPING belegt ist. */
/* KATALOG, NICHT ANZEIGE-INDEX (16.09.2026) — ob ein Vorlagenfeld einen Bereich hat, ist eine
   Datenfrage. In Pro ruhen die Bürger-Bereiche; ein Feld für einen davon wurde dort beim Einlass mit
   Grund `bereich` verworfen, und eine Notarin konnte keine Vorlage mit Feldern in Bürger-Bereichen
   einlesen. Rot-Beweis: tests/pro-vorlage-buergerbereich.test.js; die Klasse bewacht
   tools/anzeige-index-leser.js. */
function _bereichZuSektorId(roh) {
  if (roh == null) return null;
  const b = String(roh).trim();
  if (!b) return null;
  if (_sektorAusKatalog(b)) return b;
  if (_BEREICH_ALT_LABEL[b]) return _BEREICH_ALT_LABEL[b];
  try {
    const m = KENNUNG_MAPPING.find((e) => e.bereichAlt === b);
    if (m && _sektorAusKatalog(m.bereichNeu)) return m.bereichNeu;
  } catch (_) { /* KENNUNG_MAPPING noch nicht initialisiert */ }
  return null;
}
// U2-ADR-246: wörtlicher Spiegel der Funktion oben, für Situationen statt Bereiche. Kein
// `_SITUATION_ALT_LABEL`-Analog — Situationen hatten nie eine Vorgänger-Beschriftungsform,
// die eine Alt-Label-Tabelle rechtfertigen würde.
function _situationZuSituationId(roh) {
  if (roh == null) return null;
  const s = String(roh).trim();
  if (!s) return null;
  return Object.prototype.hasOwnProperty.call(SITUATION_BY_ID, s) ? s : null;
}
function _tplSlug(text) {
  return umschriftKlein(text)
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}
/* Kette, Auftrag 5 (20.08.2026): DER ANBIETER IM NAMENSRAUM — aber NUR, WO ER GEBRAUCHT WIRD.
   Zwei Kammern, die beide ein Feld `Patientennummer` liefern, teilten sich bis heute EINE
   `tpl_patientennummer`: die zweite wurde als `doppelt` verworfen, und die Bürgerin hatte das
   Feld der ersten vor sich, mit dem Namen der zweiten im Kopf.

   WARUM NICHT IMMER: Ein Feld-Bezeichner ist der Ort, an dem der WERT der Bürgerin liegt.
   Ihn zu ändern hiesse, den Wert zu verwaisen und daneben ein leeres Feld anzulegen — beim
   nächsten Vorlagen-Update jedes Bestandsdepots. Der Namensraum entsteht darum GENAU DANN,
   wenn die schlichte Form schon einem ANDEREN Anbieter gehört. Der erste behält seine Form,
   der zweite bekommt seine eigene, und beide existieren nebeneinander.

   DER BEZEICHNER, NICHT DER ANZEIGENAME (F3): `anbieterId` kommt aus dem signierten
   Zertifikat. Ein Anbieter, der sich umbenennt, bricht damit keine Bürgerdatei. */
const _TPL_UNNAMED = 'feld', _TPL_LIST_UNNAMED = 'codeliste', _TPL_AFTER_PROVIDER = '__';
function _tplFeldId(feldname, anbieterId) {
  const slug = _tplSlug(feldname) || _TPL_UNNAMED;
  const schlicht = _TEMPLATE_FELDID_PRAEFIX + slug;
  const anb = _tplSlug(anbieterId);
  if (!anb) return schlicht;
  const belegt = (data && Array.isArray(data.feldDefinitionen)) ? data.feldDefinitionen : [];
  const fremd = belegt.find(d => d && d.feldId === schlicht && _tplSlug(d.anbieterId) && _tplSlug(d.anbieterId) !== anb);
  return fremd ? (_TEMPLATE_FELDID_PRAEFIX + anb + _TPL_AFTER_PROVIDER + slug) : schlicht;
}

/* Befund TPLSLUG-LABEL (Nachtrag 08.11.2026 zu U2-ADR-409): DIE KENNUNG HÄNGT NICHT AM LABEL.
   Bis heute rechnete der Einlass die feldId bei jeder Fassung neu aus dem `feldname`. Korrigierte eine Vorlage in Fassung 2
   einen Tippfehler im Label, bekam das Feld eine neue Kennung; der Wert der Person lag unter der alten und war nicht mehr zu
   sehen. Der Erzeuger vergibt darum einmal eine feste `feldKennung` (die Form des ersten Labels), und der Kern nimmt sie statt
   des Labels. Fehlt sie, gilt wie bisher das Label: alte Vorlagen behalten unverändert dieselbe feldId.
   Rückgabe: die Kennung als Slug; `null`, wenn keine angegeben ist; `false`, wenn sie keine gültige Form hat (das Feld wird
   abgewiesen, wie jede unbrauchbare Eigenschaft — eine stillschweigend ersetzte Kennung wäre genau der Fehler, um den es geht).
   Probe: [TPLSLUG-LABEL] mit Rot-Beweis. */
function _tplFeldKennung(g) {
  if (!g || g.feldKennung === undefined) return null;
  if (typeof g.feldKennung !== 'string') return false;
  if (NAME_ID && NAME_ID.tooLong(g.feldKennung)) return false;
  const slug = _tplSlug(g.feldKennung);
  return (slug && slug === g.feldKennung) ? slug : false;
}
const _FIELD_ID_TOO_LONG = 'field-id-too-long';
function _fieldIdReason(g) { return NAME_ID && NAME_ID.tooLong(g.feldKennung) ? _FIELD_ID_TOO_LONG : 'feldkennung'; }
// The name of a template field as one text; of several languages the first one, as everywhere.
function _tplFieldName(g) {
  const roh = (g && g.feldname != null) ? g.feldname : '';
  return _istSprachvariantenObjekt(roh) ? _sprachvarianteRepraesentativ(roh) : String(roh);
}

// The part of an identifier that comes from the name: without `tpl_` and without the office in front (`tpl_<anbieter>__<name>`).
function _tplCore(id) { const i = id.lastIndexOf(_TPL_AFTER_PROVIDER); return id.slice(i < 0 ? _TEMPLATE_FELDID_PRAEFIX.length : i + _TPL_AFTER_PROVIDER.length); }
/* TWO FIELDS, ONE IDENTIFIER (addendum 2026-12-24 to U2-ADR-409). A name in Greek, Georgian or Arabic script leaves nothing for an identifier, and
   two names with an accent may leave the same rest. Until now the second field was dropped, or it took the place of the first together with what the
   person had entered. Now every field keeps a place of its own:
     · a field whose name is already in the depot keeps the identifier it has there, whatever the order of the fields in the template;
     · else the first field takes the identifier it always had, so a depot and a signed template of an earlier version stay as they are;
     · a further field gets the full form of its name, then a number.
   `sourceFieldId` at a definition says which identifier the template gave it. Between two templates of one office an identifier is only shared when it
   says that the names mean the same (NAME_ID.uncertain).

   `neu` are entries { id, name, fest } (fest: the template names the identifier itself), `alt` entries { id, quelle, name, eigen, verknuepft }
   (eigen: of the same template; verknuepft: some template lists it; fremd: it belongs to another office, even if the identifier of the office is the same, or nobody can say whose it is). Result per entry: { id, mit }, mit = the name whose identifier it would have had.
   Tests: tests/field-id-other-script.test.js, tests/field-id-separated.test.js. */
function _assignFieldIds(neu, alt, voll) {
  if (!NAME_ID) return neu.map((n) => ({ id: n.id, mit: null }));
  const raus = new Array(neu.length).fill(null), belegt = new Map(), vergeben = new Map();
  const nimm = (i, id, mit) => { raus[i] = { id, mit: mit || null }; vergeben.set(id, neu[i].name); };
  for (const a of alt) belegt.set(a.id, a);
  const kommt = (n, a) => a.quelle === n.id && a.gleicheStelle !== false && !vergeben.has(a.id);
  neu.forEach((n, i) => {
    const passend = alt.filter((a) => kommt(n, a) && NAME_ID.sameName(a.name, n.name));
    // A template that now names its identifiers itself: its field of the same name keeps the place it got from the name.
    const frueher = n.frueher && alt.find((a) => a.eigen && a.gleicheStelle !== false && !vergeben.has(a.id) && a.quelle === n.frueher && NAME_ID.sameName(a.name, n.name));
    const treffer = passend.find((a) => a.eigen) || frueher || passend[0];
    if (treffer) nimm(i, treffer.id);
  });
  const unsicher = (id, a, b) => !NAME_ID.sameName(a, b) && NAME_ID.uncertain(_tplCore(id), a, b, umschriftKlein);
  neu.forEach((n, i) => {
    if (raus[i]) return;
    const allein = !n.fest && !NAME_ID.plain(n.name, umschriftKlein);   // nothing of the name is in the identifier
    const umbenannt = alt.find((a) => a.eigen && kommt(n, a));
    if (umbenannt && !allein) { nimm(i, umbenannt.id); return; }
    const dort = belegt.get(n.id);
    if (!vergeben.has(n.id) && !(dort && dort.fremd) && !(dort && unsicher(n.id, n.name, dort.name) && (dort.verknuepft || allein))) { nimm(i, n.id); return; }
    const mit = vergeben.has(n.id) ? vergeben.get(n.id) : dort.name;
    nimm(i, NAME_ID.free(voll(n.name), (id) => belegt.has(id) || vergeben.has(id) || neu.some((x) => x.id === id)), mit);
  });
  return raus;
}
// The name that the template gave a field or a column, to compare names; nothing here is shown.
function _namedInTemplate(def) { return String((def && def.label) || ''); }
// The columns of a list, each with its own identifier; `bisher` are the columns that the depot already has for this field.
function _separateColumnIds(def, bisher, anbieterId) {
  if (!Array.isArray(def.unterFelder) || !def.unterFelder.length) return;
  const neu = def.unterFelder.map((x) => ({ id: x.quellId || x.id, name: _namedInTemplate(x), fest: _GIVEN_IDS.has(x) }));
  const alt = (Array.isArray(bisher) ? bisher : []).map((x) => ({ id: x.id, quelle: x.quellId || x.id, name: _namedInTemplate(x), eigen: true, verknuepft: true }));
  _assignFieldIds(neu, alt, (name) => _tplFieldIdFull(name, anbieterId)).forEach((r, i) => {
    const u = def.unterFelder[i];
    u.id = r.id;
    if (r.id !== neu[i].id) u.quellId = neu[i].id; else delete u.quellId;
  });
}
// Definitions and columns whose identifier the template names itself (`feldKennung`): there a new name is a correction, not another field.
const _GIVEN_IDS = new WeakSet();
function _tplFieldIdFull(name, anbieterId) { return _tplFeldId((NAME_ID && NAME_ID.full(name, umschriftKlein)) || name, anbieterId); }
/* The definitions of one template against the depot: writes `feldId` and `sourceFieldId`, and returns what was separated and what is too long. */
function _separateFieldIds(defs, bestand, eintraege, eigener, istFremd, ohneEintrag) {
  const getrennt = [], zuLang = [], orte = new Map();
  const ort = (d) => String([d.sektorId, d.situationId]);   // an area or a situation, one of the two is empty
  for (const d of defs) { if (!orte.has(ort(d))) orte.set(ort(d), []); orte.get(ort(d)).push(d); }
  const fremde = eintraege.filter((v) => v && v !== eigener && istFremd(v));
  const inListe = (v, id) => !!v && Array.isArray(v.feldIds) && v.feldIds.indexOf(id) >= 0;
  /* The fields of situations an entry lists in `situationFieldIds`. An entry of an earlier version has no such list: then its checked template says it by name, and
     without a check the identifier of the office. */
  const gelistet = (v, x) => !!v && Array.isArray(v.situationFieldIds) && v.situationFieldIds.indexOf(_sectorField(x.situationId, x.feldId)) >= 0;
  const nenntSituation = (v, x) => !!v && !Array.isArray(v.situationFieldIds) && !eintraege.some((e) => gelistet(e, x)) && (_TEMPLATE_CHECKED.has(v)
    ? (_TEMPLATE_CHECKED.get(v).nutzlast.felder || []).some((f) => f && f.situation && NAME_ID && NAME_ID.sameName(_tplFieldName(f), _namedInTemplate(x)))
    : String(v.anbieterId || '') === String(x.anbieterId || ''));
  const nennt = (v, x) => (x.situationId ? gelistet(v, x) || nenntSituation(v, x) : inListe(v, x.feldId));
  for (const [o, gruppe] of orte) {
    const alt = bestand.filter((x) => x && x.feldId && ort(x) === o).map((x) => ({ x, id: x.feldId, quelle: x.sourceFieldId || x.feldId, name: String(x.label || ''),
      eigen: x.situationId ? gelistet(eigener, x) : inListe(eigener, x.feldId), verknuepft: eintraege.some((v) => (x.situationId ? gelistet(v, x) : inListe(v, x.feldId))), anbieterId: x.anbieterId || null }));
    const anbieterId = gruppe[0].anbieterId || null;
    for (const a of alt) {
      a.fremd = !a.eigen && (fremde.some((v) => nennt(v, a.x)) || ohneEintrag(a.x));
      a.gleicheStelle = !a.fremd && String(a.anbieterId || '') === String(anbieterId || '');
    }
    const neu = gruppe.map((d) => ({ id: d.sourceFieldId || d.feldId, name: String(d.label || ''), fest: _GIVEN_IDS.has(d),
      frueher: _GIVEN_IDS.has(d) ? _tplFeldId(String(d.label || ''), anbieterId) : null }));
    _assignFieldIds(neu, alt, (name) => _tplFieldIdFull(name, anbieterId)).forEach((r, i) => {
      const d = gruppe[i], da = alt.find((a) => a.id === r.id);
      if (r.mit !== null && NAME_ID.tooLong(r.id)) { zuLang.push(d); return; }
      d.feldId = r.id;
      if (r.id !== neu[i].id) d.sourceFieldId = neu[i].id; else delete d.sourceFieldId;
      if (r.mit !== null) getrennt.push({ name: neu[i].name, mit: r.mit });
      _separateColumnIds(d, da && da.x.unterFelder, anbieterId);
    });
  }
  // A condition names a field by the identifier the template gave it.
  for (const d of defs) for (const k of ['verborgenWenn', 'sichtbarWenn']) {
    const b = d[k], ziel = b && b.feld && defs.filter((x) => ort(x) === ort(d) && x.sourceFieldId === b.feld);
    if (ziel && ziel.length === 1 && !defs.some((x) => ort(x) === ort(d) && x.feldId === b.feld)) d[k] = Object.assign({}, b, { feld: ziel[0].feldId });
  }
  return { getrennt, zuLang };
}

/* ── DIE ERSTE-PARTEI-ZONE (U2-ADR-282) ──────────────────────────────────────
   `_tplFeldId` oben zwingt jedem angedockten Feld den `tpl_`-Praefix auf, und der
   Import-Weg verwirft jede Definition ohne ihn (`grund: 'praefix'`, drei Stellen in
   `importAnwenden`). Das ist eine SICHERHEITSGRENZE, keine Namenskonvention: duerfte
   ein fremdes Modul sich `vorname` nennen, koennte es sich Kernverhalten aneignen —
   der Kern fragt an vielen Stellen nach genau diesem Namen.

   ZUGLEICH steht sie dem Schritt HERAUSNEHMEN im Weg. Wandert das Buergerdepot in ein
   Modul, muss es `vorname` weiter `vorname` nennen duerfen. Der Grund steht am Erzeuger
   oben und ist der wichtigste Satz dieser Datei zu diesem Thema: ein Feld-Bezeichner ist
   der Ort, an dem der WERT der Buergerin liegt. Ihn zu aendern hiesse, den Wert zu
   verwaisen und daneben ein leeres Feld anzulegen.

   ── WARUM DIESE FORM UND KEINE ANDERE ──

   Drei Formen standen zur Wahl, zwei sind gemessen gescheitert:

     ueber die Signatur    koppelt an die Signaturfrage — eigener offener Posten
                           (Betriebsentscheidung + Schluesselmaterial-Grenze)
     ueber eine Marke      die Marke staende IM Modul — also koennte jedes Modul sie
       im Modul            behaupten. Kein Nachweis, nur eine Behauptung.
     ueber einen Abdruck   scheitert ZWEIFACH: er bindet an eine DATEI-FASSUNG, nicht
       im Geruest          an Namen — ein Geruest-Update entwertete das gespeicherte
                           Modul und verwaiste die Werte. UND: `importAnwenden` ist
                           synchron, `crypto.subtle.digest` ist es nicht.

   GEWAEHLT: die Grenze ist die AUFRUFSTELLE, nicht ein Nachweis. Diese Funktion liegt
   ausserhalb des Import-Weges; kein `importAnwenden`, kein `modulEinlassen` fuehrt zu
   ihr. Ein fremdes Modul erreicht sie nicht — nicht weil es einen Nachweis nicht
   fuehren kann, sondern weil es keinen Weg gibt. **Es gibt nichts zu faelschen.**

   SIE ENTSCHEIDET NICHTS. Der Aufrufer gibt die erlaubten Bezeichner ausdruecklich mit;
   was nicht darin steht, wird ABGELEHNT — nicht stillschweigend auf den Praefix
   umgelenkt. Eine Funktion, die selbst entscheidet, welcher Bezeichner nativ sein darf,
   waere dieselbe Grenze noch einmal, nur an einer schlechteren Stelle.

   ── WOFUER SIE HEUTE NICHT GILT, ausdruecklich ──

   NUR Feld-Bezeichner, NUR beim Uebernehmen. NICHT fuer Bereichs-IDs: deren Sperre
   (`bereichsModulPruefen`, `grund: 'reserviert'`) laeuft bei JEDEM Laden der Datei, nicht
   einmal beim Import. Eine Zugehoerigkeit, die dort je Fassung entschieden wuerde, koennte
   ein Geruest-Update das gespeicherte Modul entwerten lassen. Bereichs-IDs brauchen eine
   Bindung an eine Modul-FAMILIE statt an eine Fassung — eigener Gegenstand, Schritt
   HERAUSNEHMEN.

   HEUTE UNVERDRAHTET, ABSICHTLICH. Es gibt noch keinen Ladeweg fuer ein eigenes
   Inhaltsmodul; diese Funktion wartet auf ihn. Eingetragen in
   der Grundlinie dieser Probe MIT Begruendung — ein Fall mit Grund ist
   ein Fall, einer ohne ist eine Frage, die niemand mehr stellt. */
function erstePartieFeldDefsPruefen(defs, erlaubteIds) {
  const erlaubt = new Set(Array.isArray(erlaubteIds) ? erlaubteIds : []);
  const angenommen = [];
  const verworfen = [];
  for (const def of (Array.isArray(defs) ? defs : [])) {
    if (!def || typeof def !== 'object' || !def.sektorId || !def.feldId) {
      verworfen.push(_wrongForm((def && def.label) || ''));
      continue;
    }
    const kennung = String(def.sektorId) + '.' + String(def.feldId);
    if (!erlaubt.has(kennung)) {
      // Kein Umlenken auf den Praefix: was der Aufrufer nicht erlaubt hat, kommt nicht durch.
      verworfen.push({ name: def.label || def.feldId, grund: 'nicht-erlaubt' });   // Protokoll, keine Benutzersicht (die Vorschau zählt nur)
      continue;
    }
    angenommen.push(def);
  }
  return { angenommen, verworfen };
}
/* ADR-292 (05.09.2026) — DER LADEWEG, auf den obiger Kommentar wartet.
   Ausserhalb des Import-Weges wie die Zone selbst: kein importAnwenden/modulEinlassen fuehrt
   hierher, aus demselben Grund — nur das eigene, signiert-interne Bootstrap-Modul darf natives
   ERSETZEN, kein Fremdmodul. Die Ratsche der Erste-Partei-Zone gilt unveraendert;
   ein Aufruf von HIER aus verletzt sie nicht, ein Aufruf aus dem Import-Weg schon.

   DIE ERLAUBTEN KENNUNGEN KOMMEN NIE AUS DEM MODUL — sie werden aus dem GERUEST selbst gebaut,
   aus genau dem Sektor, gegen den ersetzt wird (03s Befund, U2-ADR-282: „die Aufrufstelle ist die
   Grenze, kein Nachweis am Modul" — eine Erlaubnisliste aus der eingelassenen Datei selbst waere
   eine Behauptung gegen sich selbst, kein Riegel). */
function _erstePartieErlaubteIdsFuerSektor(sektorId) {
  // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
  const sektor = _sektorAusKatalog(sektorId);
  const ids = [];
  if (!sektor) return ids;
  for (const sek of (sektor.sektionen || [])) {
    for (const f of (sek.felder || [])) {
      ids.push(sektorId + '.' + f.id);
      for (const uf of (f.unterFelder || [])) ids.push(sektorId + '.' + uf.id);
    }
  }
  return ids;
}
/* Gleicht EIN natives Feld-Objekt AN ORT UND STELLE an ein Modul-Feld an — ueberschreiben UND
   entfernen, nie ersetzen. Wer nur ueberschreibt (Object.assign), laesst Alt-Eigenschaften stehen,
   die das Modul nie erklaert hat (`sensibel`, `codeListe`, `verborgenWenn`) — genau die Sorte, die
   niemand bemerkt, bis sie in einem Export faelschlich greift oder faelschlich fehlt (03s Befund,
   05.09.2026). `optionen`/`unterFelder` werden bewusst NICHT hier mitgenommen — die roh aus dem
   Buendel stammenden Arrays waeren neue Objekte und braechen genau die Identitaet, die dieser
   Umbau retten soll; sie bekommen ihre eigene, identitaetswahrende Behandlung. */
function _feldObjektAngleichen(ziel, quelle) {
  for (const k of Object.keys(ziel)) {
    if (k === 'optionen' || k === 'unterFelder') continue;
    if (!(k in quelle)) delete ziel[k];
  }
  for (const k of Object.keys(quelle)) {
    if (k === 'optionen' || k === 'unterFelder') continue;
    ziel[k] = quelle[k];
  }
  _optionenArrayAngleichen(ziel, quelle.optionen);
}
/* `_katalogOptionen` gibt bei einigen WIZARDS-Feldern `feld.optionen` UNGEFILTERT und damit als
   DIESELBE Array-Referenz zurueck (Auszaehlung, 05.09.2026, unabhaengig nachgemessen:
   6 von 8 Aufrufen). Die Array-Instanz bleibt darum bestehen (length=0+push, nie Neuzuweisung),
   und jeder bestehende Optionswert (nach `wert` gefunden) wird an Ort und Stelle angeglichen, nie
   durch ein neues Objekt ersetzt — das haelt auch die Identitaet einzelner Optionen, die eine
   GEFILTERTE Kopie des Arrays (2 von 8 Aufrufen, z. B. familienstand) weiterhin referenziert. */
function _optionenArrayAngleichen(zielFeld, neueOptionen) {
  const hatteSchonOptionen = Array.isArray(zielFeld.optionen);
  const modulHatOptionen = Array.isArray(neueOptionen);
  // Kein Optionsfeld auf keiner Seite -- keine `optionen`-Eigenschaft erzeugen. Sonst truege
  // JEDES Feld (auch text/datum/ref) nach dem Angleichen ein fremdes `optionen: []`, das es nie
  // natively hatte (real angetroffen 05.09.2026, zusammen mit dem Eltern-Verwechslungs-Fund).
  if (!hatteSchonOptionen && !modulHatOptionen) return;
  if (!hatteSchonOptionen) zielFeld.optionen = [];
  const arr = zielFeld.optionen;
  const bestehendNachWert = new Map(arr.map((o) => [o.wert, o]));
  const neu = (modulHatOptionen ? neueOptionen : []).map((q) => {
    const vorhanden = bestehendNachWert.get(q.wert);
    if (!vorhanden) return Object.assign({}, q);   // neuer Optionswert, keine Identitaet zu wahren
    for (const k of Object.keys(vorhanden)) if (!(k in q)) delete vorhanden[k];
    for (const k of Object.keys(q)) vorhanden[k] = q[k];
    return vorhanden;
  });
  arr.length = 0;
  arr.push(...neu);
}
/* Erwartete `moduleDefs`-Form (Erzeuger von 03, gemessen gegen bb62a59b): je Eintrag
   `{sektorId, sektionId, feldId, unterVon, feld}` — `feld` ist das ROHE, aus dem Buendel
   deserialisierte Feld (trotz `unterVon: null` traegt es bei einem Top-Level-Feld weiterhin sein
   eigenes `unterFelder`-Array, redundant zu den separat aufgefuehrten UnterFeld-Eintraegen —
   `_feldObjektAngleichen` liest darum nie `quelle.unterFelder`, nur diese Funktion tut es, ueber
   die Landkarte der BESTEHENDEN nativen Objekte). `unterVon` gesetzt (Eltern-Feld-Id) genau dann,
   wenn der Eintrag ein UnterFeld ist. Top-Level- und UnterFeld-Eintraege stehen FLACH nebeneinander
   in derselben Liste — ein UnterFeld darf nie als eigener Sektions-Eintrag landen, sonst erschiene
   es der Buergerin doppelt (03s ausdruecklicher Befund, 448 = 266 + 182).

   AN ORT UND STELLE, NICHT ERSETZT (U2-ADR-292, Nachtrag 05.09.2026, gemessen/03 verschaerft):
   `SEKTOR_BY_ID[sektorId]` ist zwar aussen `Object.freeze`-geschuetzt, aber NUR aussen — jedes
   Sektor-/Sektions-/Feld-/Options-Objekt darunter bleibt veraenderlich. Ein Aufbau, der bei jedem
   Aufruf NEUE, inhaltsgleiche Objekte an die Stelle der alten setzt, ist fuer Rendering unsichtbar
   (byte-identisch, E1/E2 beweisen es), bricht aber JEDE Referenz, die vor diesem Aufruf schon auf
   das alte Objekt zeigt — WIZARDS bindet `_katalogOptionen`-Ergebnisse bei der SKRIPT-AUSWERTUNG
   (Zeile ~16206), lange bevor irgendein Aufruf hier passiert, und haelt danach eine verwaiste
   Referenz. Der Umbau haelt darum an JEDER Stelle an bestehenden Objekten fest und aendert nur
   ihre Eigenschaften — die Identitaet bricht dann gar nicht erst, WIZARDS braucht keine Anpassung. */
function buergermodulSektorErsetzen(sektorId, moduleDefs, darfErzeugen) {
  const sektor = SEKTOR_BY_ID[sektorId];
  if (!sektor) return { angewandt: false, grund: 'unbekannter-sektor' };
  /* ⚠ DIE ERLAUBNISLISTE STAND AUF DEM BESTAND, DER JETZT WEICHT (U2-ADR-319).
     `_erstePartieErlaubteIdsFuerSektor` baut sie aus dem NATIVEN Sektor — genau das war der
     Riegel aus U2-ADR-282: „die Aufrufstelle ist die Grenze, kein Nachweis am Modul". Ist der
     native Bestand leer, ist die Liste leer, und JEDES Feld faellt als `nicht-erlaubt` durch.
     Die Wand stand auf dem Bestand, den dieser Umbau entfernt.

     Fuer den EINEN Weg, der aus der eingebetteten Konstante kommt, ist die Liste darum die des
     Buendels selbst — und das ist ausdruecklich eine Behauptung gegen sich selbst. Sie traegt
     hier NUR, weil der Riegel dieses Weges ein anderer ist: das Buendel steht IN
     `vivodepot.html`, faellt unter `vivodepot.html.sha256` und die Signaturkette. Wer es
     aendert, aendert die ausgelieferte, signierte Datei — eine haertere Zusicherung als eine
     Erlaubnisliste im selben Programm.

     Fuer JEDEN anderen Aufrufer bleibt die Wand unveraendert stehen: ohne `darfErzeugen` gilt
     weiter der native Bestand als einzige Quelle der erlaubten Kennungen. Ein fremdes Modul
     kann `darfErzeugen` nicht setzen — es entsteht aus einem Identitaetsvergleich mit der
     Konstante, nicht aus einem Feld, das mitgeschickt werden koennte. */
  const erlaubteIds = darfErzeugen
    ? (Array.isArray(moduleDefs) ? moduleDefs : [])
        .filter((d) => d && d.sektorId && d.feldId)
        .map((d) => String(d.sektorId) + '.' + String(d.feldId))
    : _erstePartieErlaubteIdsFuerSektor(sektorId);
  const { angenommen, verworfen } = erstePartieFeldDefsPruefen(
    Array.isArray(moduleDefs) ? moduleDefs : [], erlaubteIds);

  /* ⚠ WURDE NICHTS ANGENOMMEN, WIRD NICHTS ANGEFASST (U2-ADR-319, gemessen 06.09.2026).
     Der Kommentar ueber `buergermodulBuendelAnwenden` sagt es seit U2-ADR-308 selbst — „ein
     Teil-Buendel darf nichts leeren, was es nicht ersetzt" —, aber der Fall „Definitionen
     geliefert, ALLE verworfen" fiel durch diesen Riegel: der Aufrufer prueft `!defs.length`,
     nicht `!angenommen.length`. Weiter unten belegt die Schleife dann JEDE Sektion mit dem, was
     in `nachSektion` steht, und das ist bei null Angenommenen nichts.

     Gemessen am echten Kern: ein Aufruf mit EINEM dem Geruest unbekannten Feld liess
     `identitaet` von 29 Feldern auf 0 fallen — und meldete `angewandt: true`. Der Folgeschaden
     ist nicht der leere Bereich allein: `_katalogOptionen` wirft danach beim naechsten
     Textsatz-Lauf (`kein Katalogfeld identity.maritalStatus mit optionen gefunden`), also
     genau der Ausfall, wegen dem U2-ADR-317 ueberhaupt entstand.

     Die Wand selbst bleibt unveraendert scharf: verworfen wird weiter alles, was das Geruest
     nicht kennt. Neu ist nur, dass das Verwerfen nicht mehr den Bestand mitnimmt. */
  if (!angenommen.length) {
    return { angewandt: false, grund: 'nichts-angenommen', angenommen: 0, unterFelder: 0, verworfen };
  }

  // Zwei GETRENNTE Landkarten, nicht eine flache — ein UnterFeld darf denselben Bezeichner
  // tragen wie ein TOP-LEVEL-Feld unter einem ANDEREN Elternfeld (real angetroffen: „vermieter"
  // ist eigenes Sektorfeld in wohnen-haupt UND UnterFeld von weitere_wohnungen in wohnen-zweit —
  // ein Zweitwohnsitz spiegelt dieselben Feldnamen). Eine einzige flache Landkarte ueber den
  // ganzen Sektor wuerde die zwei verwechseln und das falsche Objekt angleichen — gefunden
  // 05.09.2026 ueber render-charakterisierung.test.js: sichtbarWenn verschwand spurlos, ein
  // fremdes Feld erschien an seiner Rendering-Stelle. Der UnterFeld-Schluessel traegt darum
  // IMMER die Eltern-Kennung mit (ein Rot-Beweis haelt
  // genau diesen Fall fest, mit denselben zwei echten Feldern).
  const nativTopLevelNachId = new Map();
  const nativUnterFeldNachElternUndId = new Map();
  for (const sek of (sektor.sektionen || [])) {
    for (const f of (sek.felder || [])) {
      nativTopLevelNachId.set(f.id, f);
      for (const uf of (f.unterFelder || [])) nativUnterFeldNachElternUndId.set(f.id + ' ' + uf.id, uf);
    }
  }

  const topLevel = angenommen.filter((d) => !d.unterVon);
  const unterFelderNach = new Map();
  for (const d of angenommen) {
    if (!d.unterVon) continue;
    if (!unterFelderNach.has(d.unterVon)) unterFelderNach.set(d.unterVon, []);
    unterFelderNach.get(d.unterVon).push(d);
  }

  /* ERZEUGEN STATT WERFEN, aber nur auf Geheiss (U2-ADR-319). Ohne `darfErzeugen` bleibt es
     beim Bestandsverhalten: ein Feld, das es nativ nicht gibt, kam schon durch
     `erstePartieFeldDefsPruefen` nicht bis hierher. Mit `darfErzeugen` ist ein leeres `{}` der
     richtige Anfang — `_feldObjektAngleichen` hat dann nichts zu loeschen, kopiert alle
     Schluessel der Quelle und legt `optionen` genau dann an, wenn die Quelle welche hat. Das
     erzeugte Objekt ist damit byte-gleich zu dem, was ein natives nach dem Angleichen waere. */
  const nachSektion = new Map();
  for (const d of topLevel) {
    let ziel = nativTopLevelNachId.get(d.feldId);
    if (!ziel) {
      if (!darfErzeugen) { verworfen.push({ name: d.feldId, grund: 'unbekanntes-feld' }); continue; }
      ziel = {};
      nativTopLevelNachId.set(d.feldId, ziel);
    }
    _feldObjektAngleichen(ziel, d.feld);
    const ufNeu = (unterFelderNach.get(d.feldId) || []).map((ufDef) => {
      let ufZiel = nativUnterFeldNachElternUndId.get(d.feldId + ' ' + ufDef.feldId);
      if (!ufZiel) {
        if (!darfErzeugen) return null;
        ufZiel = {};
        nativUnterFeldNachElternUndId.set(d.feldId + ' ' + ufDef.feldId, ufZiel);
      }
      _feldObjektAngleichen(ufZiel, ufDef.feld);
      return ufZiel;
    }).filter(Boolean);
    if (ufNeu.length) ziel.unterFelder = ufNeu; else delete ziel.unterFelder;
    if (!nachSektion.has(d.sektionId)) nachSektion.set(d.sektionId, []);
    nachSektion.get(d.sektionId).push(ziel);
  }
  // Reihenfolge/Identitaet der SEKTIONEN bleibt die NATIVE — nur `.felder` je Sektion wird
  // neu belegt (mit bestehenden, angeglichenen Feld-Objekten), die Gliederung selbst nicht
  // anfasst. Eine Sektion ohne Modul-Felder wird leer, nicht entfernt.
  /* Eine Sektion, die das Buendel nennt und die es hier nicht gibt, entsteht mit — sonst
     fielen ihre Felder lautlos unter den Tisch: sie stuenden in `nachSektion`, faenden aber
     keine Sektion, der sie zuzuweisen waeren. Die REIHENFOLGE der bestehenden Sektionen bleibt
     unangetastet, neue haengen hinten an; ihre Beschriftung holt der Textsatz-Lauf unten ueber
     `sektorId#sektionId`, denselben Schluessel wie beim urspruenglichen Bau. */
  if (darfErzeugen) {
    if (!Array.isArray(sektor.sektionen)) sektor.sektionen = [];
    const bekannt = new Set(sektor.sektionen.map((sek) => sek.id));
    for (const d of topLevel) {
      if (d.sektionId && !bekannt.has(d.sektionId)) {
        sektor.sektionen.push({ id: d.sektionId, felder: [] });
        bekannt.add(d.sektionId);
      }
    }
  }
  for (const sek of (sektor.sektionen || [])) {
    sek.felder = nachSektion.has(sek.id) ? nachSektion.get(sek.id) : [];
  }
  // Derselbe Textsatz-Lauf wie beim urspruenglichen Bau (Zeile ~10754) — reasserted native
  // Kennungen finden ihre Beschriftung ueber denselben sektorId.feldId-Schluessel automatisch,
  // ohne einen zweiten Weg zu brauchen.
  // T-1 (Code-Review vom 16.09.2026): ohne `tun` explizit mitzugeben, laese der leere
  // zweite Parameter `_textsatzAufSektorenAnwenden` an ihrem eigenen Kopf-Kommentar
  // vorbei glauben, das sei der Bau-Lauf ("nur der Bau-Lauf ohne tun leert die Fehlstellen")
  // — TEXTSATZ_FEHLSTELLEN wuerde hier bei jedem Andocken geleert und nur fuer DIESEN
  // einen Sektor neu gefuellt, jede fuer andere Sektoren gemessene Fehlstelle waere weg.
  // `_TEXTSATZ_FUELLEN` ist genau die Funktion, die `tun` sonst als Rueckfall waehlt —
  // explizit uebergeben haelt denselben Fuell-Lauf, ohne den Leer-Zweig auszuloesen.
  // U2-ADR-440: die abgeleitete Sektion der Festlegungen trägt keine Moduldatei — nach dem Ersetzen neu ableiten (nur advanceCare,
  // nur nach dem Start; beim Start selbst leitet `_dokumenteAusBuendelMaterialisieren` später ab).
  _pvFestlegungenNachreichen(sektor);
  _textsatzAufSektorenAnwenden([sektor], _TEXTSATZ_FUELLEN);
  return { angewandt: true, angenommen: topLevel.length, unterFelder: angenommen.length - topLevel.length, verworfen };
}

/* ══════════════════════════════════════════════════════════════════════════
   U2-ADR-308 — DASSELBE FÜR SITUATIONEN. Wörtlicher Spiegel von
   `buergermodulSektorErsetzen` oben, mit zwei echten strukturellen Abweichungen.

   ERSTE ABWEICHUNG: `bloecke` ist bei JEDER der zehn nativen Situationen (nicht
   nur bei `todesfall-uebernahme`) über `_textsatzAufSituationenAnwenden`
   (Zeile ~10892) in eine GETTER-Eigenschaft OHNE Setter verwandelt —
   `situation.bloecke = [...]` wirft, bei allen zehn. Ein zweiter Aufruf
   derselben Funktion verdrahtet auch nicht neu: sie erkennt das dabei ebenfalls
   gesetzte `_textsatzRoh` und füllt nur die ALTEN Bloecke erneut (ihr eigener
   Kommentar dort: „Ein zweiter Aufruf... würde sonst den vorigen Getter
   einwickeln"). Die Lösung baut auf genau dieser Prüfung auf, statt sie zu
   umgehen: `bloecke` UND `_textsatzRoh` sind dort beide `configurable: true`
   angelegt — `delete` beider, `bloecke` als GEWÖHNLICHER Wert neu gesetzt, dann
   `_textsatzAufSituationenAnwenden([situation])` erneut gerufen nimmt jetzt den
   FRISCH-Zweig und verdrahtet den Getter neu über den ERSETZTEN Bestand. Kein
   zweiter Mechanismus — dieselbe, bereits vorhandene Funktion (
   05.09.2026, gegen den echten Kern-Code gegengeprüft, nicht aus der Vorlage
   übernommen — Object.freeze(SITUATIONEN) sperrt wie bei SEKTOREN nur die
   ÄUSSERE Array-Ebene, jedes Situations-Objekt bleibt mutierbar).

   ZWEITE ABWEICHUNG: ein Block-Eintrag ist bei Situationen einer von ZWEI
   Formen — `{quelle, feld:<string>}` (Verweis auf ein BESTEHENDES Feld
   anderswo, beansprucht keine eigene Kennung) oder `{feld:<object>}`
   (situationseigenes Feld, beansprucht `situationId.feldId`). Sektoren kennen
   nur die zweite Form. Die Erlaubnisliste greift darum nur bei der zweiten —
   ein Verweis erzeugt keine neue Identität, es gibt nichts zu schützen.

   AUSGESCHLOSSEN, BENANNT: `todesfall-uebernahme`. Sein `bloecke`-Getter baut
   einen Block bedingt (`_engineHasData('ki')`, Zeile ~15050) — ein Ersatz durch eine
   STATISCHE Liste würde diese Bedingtheit unwiderruflich einfrieren. Dieselbe
   Kategorie Grenze wie WIZARDS/U2-ADR-304: eine Funktion, die für die anderen
   neun richtig ist, ist für diese eine nicht zuständig — ein Rot-Beweis in
   den Proben belegt: der Aufruf wirft nicht, verliert aber den bedingten
   Block. Wer das lösen will, löst es an dieser einen Stelle, nicht hier. */
function _erstePartieErlaubteIdsFuerSituation(situationId) {
  const situation = SITUATION_BY_ID[situationId];
  const ids = [];
  if (!situation) return ids;
  for (const blk of (situation.bloecke || [])) {
    for (const e of (blk.eintraege || [])) {
      if (e && e.feld && typeof e.feld === 'object' && e.feld.id) ids.push(situationId + '.' + e.feld.id);
    }
  }
  return ids;
}
/* AN ORT UND STELLE, NICHT ERSETZT (wörtlicher Spiegel des Sektor-Umbaus oben, 
   05.09.2026 — „die Angleichungs-Strategie übernehmen, nicht neu erfinden"): jedes eigene
   Feld-Objekt einer Situation wird über `_feldObjektAngleichen` an sein BESTEHENDES natives
   Gegenstück angeglichen, nie durch ein neues Objekt ersetzt. Bei Situationen ist kein
   konkreter Aufrufer bekannt, der ein Feld-Objekt eager (bei der Skript-Auswertung, wie
   WIZARDS es für Sektor-Felder tut) referenziert — die Strategie wird trotzdem übernommen,
   nicht neu erfunden: derselbe Nenner für beide Achsen, ein Sonderfall weniger, den ein
   künftiger eager-Aufrufer erst noch fände. Die Landkarte (`nativFeldNachId`) wird VOR jeder
   Änderung aus dem BESTEHENDEN `bloecke` gebaut (Cross-Verweis-Einträge {quelle,feld:string}
   haben kein eigenes Objekt und bleiben aussen vor). */
function erstePartieBloeckeEintraegePruefen(situationId, bloecke, erlaubteIds, nativFeldNachId) {
  const erlaubt = new Set(Array.isArray(erlaubteIds) ? erlaubteIds : []);
  const nativ = nativFeldNachId || new Map();
  const angenommeneBloecke = [];
  const verworfen = [];
  for (const blk of (Array.isArray(bloecke) ? bloecke : [])) {
    if (!blk || typeof blk !== 'object' || !blk.id) {
      verworfen.push({ name: (blk && blk.id) || 'block-ohne-kennung', grund: 'form' });
      continue;
    }
    // `eintraege` fehlt bei reinen Text-Bloecken (z. B. todesfall-uebernahme, s. Kommentar
    // ueber dieser Funktion) — kein Verwurf, eine leere Liste ist ein gueltiger Block.
    const eintraege = [];
    for (const e of (Array.isArray(blk.eintraege) ? blk.eintraege : [])) {
      if (!e || typeof e !== 'object') { verworfen.push({ name: 'eintrag-leer', grund: 'form' }); continue; }
      if (typeof e.quelle === 'string' && typeof e.feld === 'string') {
        // Verweis auf ein bestehendes Feld anderswo — beansprucht keine eigene Kennung.
        eintraege.push({ quelle: e.quelle, feld: e.feld });
        continue;
      }
      if (e.feld && typeof e.feld === 'object' && e.feld.id) {
        const kennung = situationId + '.' + e.feld.id;
        if (!erlaubt.has(kennung)) {
          // Kein Umlenken: was der Aufrufer nicht erlaubt hat, kommt nicht durch.
          verworfen.push({ name: e.feld.id, grund: 'nicht-erlaubt' });
          continue;
        }
        // Jede erlaubte Kennung hat ein natives Gegenstück (erlaubteIds kommt aus demselben
        // Bestand) — das defensive Klon-Fallback greift darum nie im Regelbetrieb, nur falls
        // die Landkarte je unabhängig von der Erlaubnisliste gebaut würde.
        const ziel = nativ.get(e.feld.id);
        if (ziel) { _feldObjektAngleichen(ziel, e.feld); eintraege.push({ feld: ziel }); }
        else eintraege.push({ feld: Object.assign({}, e.feld) });
        continue;
      }
      verworfen.push({ name: 'eintrag-form-unbekannt', grund: 'form' });
    }
    // Rest-Spread statt Namensliste (05.09.2026 — „jede Eigenschaft reist mit, auch
    // eine kuenftige siebte"): ein Block kann weitere, hier nicht aufgezaehlte Eigenschaften
    // tragen (real angetroffen: `klappbar` bei erbfall) — ein erster Entwurf mit
    // `{ id: blk.id, eintraege }` liess `klappbar` stillschweigend fallen, gefangen vom
    // eigenen E2-Rundlauf (Rendering wich ab: <details> wurde zu <div class="sektion">).
    // `titel`/`hint` nicht mitnehmen, wo der Textsatz sie führt — Textsatz-Eigentum (s. Block-Kommentar oben), ein
    // mitgenommener Wert würde den „nur füllen, was fehlt"-Mechanismus (Zeile ~10739) einfrieren.
    // Führt der Textsatz an dieser Block-Kennung keinen Slot (die Anlässe eines Produkts wie Pro, die nur im eigenen
    // Modul stehen), bleibt der Text des Moduls: sonst stand jede Block-Überschrift leer da (Befund
    // PRO-ANLASS-BLOCKTITEL-LEER, 25.10.2026, tests/situation-blocktitel-ab-werk.test.js).
    const { titel: _weg1, hint: _weg2, eintraege: _weg3, ...blkRest } = blk;
    const ausModul = {};
    for (const art of ['titel', 'hint']) {
      if (typeof blk[art] !== 'string' || !blk[art].trim()) continue;
      if (typeof _sprachBasis()['situation:' + situationId + '#' + blk.id + '.' + art] !== 'string') ausModul[art] = blk[art];
    }
    angenommeneBloecke.push(Object.assign({}, blkRest, ausModul, { id: blk.id, eintraege }));
  }
  return { bloecke: angenommeneBloecke, verworfen };
}
function buergermodulSituationErsetzen(situationId, moduleBloecke) {
  const situation = SITUATION_BY_ID[situationId];
  if (!situation) return { angewandt: false, grund: 'unbekannte-situation' };
  const erlaubteIds = _erstePartieErlaubteIdsFuerSituation(situationId);
  // Landkarte der bestehenden nativen Feld-Objekte, VOR jeder Änderung gebaut (s. Block-
  // Kommentar über erstePartieBloeckeEintraegePruefen).
  const nativFeldNachId = new Map();
  for (const blk of (situation.bloecke || [])) {
    for (const e of (blk.eintraege || [])) {
      if (e && e.feld && typeof e.feld === 'object' && e.feld.id) nativFeldNachId.set(e.feld.id, e.feld);
    }
  }
  const { bloecke, verworfen } = erstePartieBloeckeEintraegePruefen(
    situationId, Array.isArray(moduleBloecke) ? moduleBloecke : [], erlaubteIds, nativFeldNachId);
  // s. Block-Kommentar oben: bloecke/_textsatzRoh sind beide configurable — Reset statt
  // Zuweisung, dieselbe vorhandene Funktion verdrahtet den Getter frisch.
  delete situation.bloecke;
  delete situation._textsatzRoh;
  /* U2-ADR-341c — GENERISCH fuer JEDE Situation, nicht nur bundle-erzeugte: ein Block darf
     `bedingung: '<Name>'` tragen (Rest-Spread in erstePartieBloeckeEintraegePruefen oben
     traegt sie unveraendert mit). Ohne diesen Getter wuerde `situation.bloecke = bloecke`
     einen bedingten Block STATISCH auf seinen Zustand zum Zeitpunkt DIESES Aufrufs einfrieren
     — GEMESSEN, real getroffen (todesfall-uebernahme/digitale-nachbildung-ki-verfuegung, s.
     ADR). Der Getter wird von `_textsatzAufSituationenAnwenden` gleich darunter automatisch
     erkannt und fuer den Textsatz zusaetzlich umwickelt (bestehender Mechanismus). */
  Object.defineProperty(situation, 'bloecke', {
    configurable: true, enumerable: true,
    get() { return bloecke.filter((b) => !b || !b.bedingung || _situationBedingungAuswerten(b.bedingung)); },
  });
  _textsatzAufSituationenAnwenden([situation]);
  const eintraegeGesamt = bloecke.reduce((n, b) => n + b.eintraege.length, 0);
  return { angewandt: true, angenommen: eintraegeGesamt, verworfen };
}

/* ══════════════════════════════════════════════════════════════════════════
   U2-ADR-306 — DASSELBE FÜR ASSISTENTEN (WIZARDS). Wörtlicher Spiegel von
   `buergermodulSektorErsetzen`/`buergermodulSituationErsetzen` oben, mit drei
   eigenen, gemessenen Abweichungen.

   ERSTE ABWEICHUNG, IN DIE ANDERE RICHTUNG ALS BEI SITUATIONEN: `w.schritte` ist bei KEINEM
   der sieben nativen Wizards (gebwiz, pvwiz, kiwiz, anamwiz, pflwiz, heirwiz, umzwiz) eine
   Getter-Eigenschaft — `_textsatzAufWizardsAnwenden` (Zeile ~10918) schreibt über
   `_textsatzKnotenFuellenOhnePflicht`/`_textsatzTunAssistent`/`_textsatzFeldFuellen` nur
   `knoten[art] = text`, FALLS das Feld noch leer ist ("Füller setzt nur, was fehlt",
   Kommentar Zeile ~10760) — kein `Object.defineProperty`, kein `_textsatzRoh`-Analogon, kein
   "schon verarbeitet"-Zweig. Gemessen (ganzen Funktionskörper gelesen), NICHT aus dem
   Situations-Fund übertragen — eine erste Weitergabe hatte genau das behauptet, widerlegt vor
   dem Bau. `wizard.schritte = neueSchritte` ist darum eine normale Zuweisung, kein `delete`
   davor nötig; ein erneuter `_textsatzAufWizardsAnwenden([wizard])`-Aufruf ist von Natur aus
   idempotent (füllt nur, was fehlt).

   ZWEITE ABWEICHUNG: kein Cross-Verweis-Zug wie bei Situationen ({quelle,feld:string}) — jeder
   Wizard-Schritt trägt IMMER ein eigenes Feld-Objekt (`wizardsSchritteSammeln` sammelt ohnehin
   nur solche), die Erlaubnisliste greift darum bei JEDEM Eintrag.

   DRITTE ABWEICHUNG: `wizardsSchritteSammeln` (tools/buergermodul-erzeugen.js) sammelt seit
   einer Korrektur (05./06.09.2026) den GANZEN Schritt per Rest-Spread, nicht nur
   `feld`+`frage` — eine Namensliste hätte `hilfetext`, `ziel`, `verborgenWenn`,
   `verborgenWennKeinVerweis` still fallen lassen, ohne dass ein Prüfer es bemerkt hätte
   (gemessen: sechs Schritt-Schlüssel kommen tatsächlich vor, keiner Getter/Funktionswert).
   Der rekonstruierte Schritt trägt darum ALLE Nicht-Buchhaltungs-Eigenschaften des moduleDefs
   (Rest-Spread, kein Namens-Copy), plus das angeglichene Feld.

   AUSGESCHLOSSEN, BENANNT: keins gemessen — alle sieben nativen Wizards tragen ein statisches
   `schritte`-Array, keine bedingte/Getter-Konstruktion wie `todesfall-uebernahme` bei
   Situationen (U2-ADR-308). Entstünde künftig ein Wizard mit bedingten Schritten, gälte
   dieselbe Grenze wie dort — hier ist sie nur (noch) nicht nötig. */
function _erstePartieErlaubteIdsFuerWizard(wizardId) {
  const wizard = WIZARD_BY_ID[wizardId];
  const ids = [];
  if (!wizard) return ids;
  for (const schritt of (wizard.schritte || [])) {
    if (schritt && schritt.feld && schritt.feld.id) ids.push(wizardId + '.' + schritt.feld.id);
  }
  return ids;
}
/* AN ORT UND STELLE, NICHT ERSETZT (wörtlicher Spiegel der zwei Funktionen oben): jedes
   Schritt-Feld wird über `_feldObjektAngleichen` an sein bestehendes natives Gegenstück
   angeglichen, nie durch ein neues Objekt ersetzt. Die Landkarte (`nativFeldNachId`) wird VOR
   jeder Änderung aus dem BESTEHENDEN `schritte`-Array gebaut. Die `frage`-Pflicht spiegelt
   `wizardsModulPruefen`s eigene Schrittprüfung (Zeile ~13944) — ein Schritt ohne Frage ist
   für den Assistenten kein Schritt, unabhängig vom Erste-Partei-Weg. */
function erstePartieWizardSchritteDefsPruefen(wizardId, defs, erlaubteIds, nativFeldNachId) {
  const erlaubt = new Set(Array.isArray(erlaubteIds) ? erlaubteIds : []);
  const nativ = nativFeldNachId || new Map();
  const angenommen = [];
  const verworfen = [];
  for (const def of (Array.isArray(defs) ? defs : [])) {
    if (!def || typeof def !== 'object' || !def.feldId || !def.feld || typeof def.feld !== 'object') {
      verworfen.push({ name: (def && def.feldId) || 'schritt-ohne-feld', grund: 'form' });
      continue;
    }
    if (typeof def.frage !== 'string' || !def.frage.trim()) {
      verworfen.push({ name: def.feldId, grund: 'form' });
      continue;
    }
    const kennung = wizardId + '.' + def.feldId;
    if (!erlaubt.has(kennung)) {
      verworfen.push({ name: def.feldId, grund: 'nicht-erlaubt' });
      continue;
    }
    // Jede erlaubte Kennung hat ein natives Gegenstück (erlaubteIds kommt aus demselben
    // Bestand) — das defensive Klon-Fallback greift darum nie im Regelbetrieb, nur falls die
    // Landkarte je unabhängig von der Erlaubnisliste gebaut würde (Spiegel der Situations-Zeile).
    const ziel = nativ.get(def.feldId);
    const zielFeld = ziel ? (function () { _feldObjektAngleichen(ziel, def.feld); return ziel; })() : Object.assign({}, def.feld);
    // Rest-Spread statt Namensliste (05./06.09.2026 — "jede Eigenschaft
    // reist mit, auch eine künftige siebte"): jede Schritt-Eigenschaft außer den
    // Buchhaltungs-Schlüsseln (wizardId/schrittIndex/feldId) und `feld` selbst reist mit.
    const { wizardId: _weg1, schrittIndex: _weg2, feldId: _weg3, feld: _weg4, ...schrittRest } = def;
    angenommen.push(Object.assign({}, schrittRest, { feld: zielFeld }));
  }
  return { schritte: angenommen, verworfen };
}
function buergermodulWizardErsetzen(wizardId, moduleDefs) {
  const wizard = WIZARD_BY_ID[wizardId];
  if (!wizard) return { angewandt: false, grund: 'unbekannter-wizard' };
  const erlaubteIds = _erstePartieErlaubteIdsFuerWizard(wizardId);
  const nativFeldNachId = new Map();
  for (const schritt of (wizard.schritte || [])) {
    if (schritt && schritt.feld && schritt.feld.id) nativFeldNachId.set(schritt.feld.id, schritt.feld);
  }
  const { schritte, verworfen } = erstePartieWizardSchritteDefsPruefen(
    wizardId, Array.isArray(moduleDefs) ? moduleDefs : [], erlaubteIds, nativFeldNachId);
  // Reihenfolge/Identität des WIZARDS bleibt die native — nur `.schritte` wird neu belegt (mit
  // bestehenden, angeglichenen Feld-Objekten). Kein Getter auf `schritte` (s. Kopfkommentar),
  // eine normale Zuweisung reicht, kein delete nötig.
  wizard.schritte = schritte;
  _textsatzAufWizardsAnwenden([wizard]);
  return { angewandt: true, angenommen: schritte.length, verworfen };
}

/* ══════════════════════════════════════════════════════════════════════════
   U2-ADR-303 — DER AUFRUFER. `buergermodulSektorErsetzen` (U2-ADR-292) war
   bewiesen und hatte NULL Aufrufer; das fehlende Stueck war nie ein Riegel,
   sondern der Weg hinein.

   WARUM NICHT UEBER `modulEinlassen` — gemessen, nicht entschieden:
     leeres Depot heute 1 046 Bytes, ohne jede Struktur
     das Struktur-Buendel 43 160 Bytes (minifiziert)
     `bereichsModule` steht in VOLLEXPORT_STRUKTURELL_SCHLUESSEL
   Ein Buendel durch den Einlassweg liesse die Datei jeder Buergerin um den
   Faktor 42 wachsen, und der Zuwachs waere eine Kopie des GERUESTS, nicht ihr
   Inhalt — sichtbar an Dateigroesse, Vollexport und Umzug. Der Massstab lautet „als waere nichts gewesen"; das waere etwas.

   Dazu zwei Gruende aus dem Bestand selbst: `bereichsModule` ist ausweislich
   seines eigenen Kommentars der Slot fuer ANGEDOCKTE Bereiche — die nativen
   dreizehn sind nicht angedockt, sie SIND das Geruest. Und
   `_einbettenMitFassung` ersetzt nur bei hoeherer `moduleVersion`: eine
   Kernverbesserung ohne Bump erreichte ein Bestandsdepot nie.

   DEPOT-UNABHAENGIG, UND DAS LOEST DIE REIHENFOLGE-FRAGE: dieser Weg liest
   `data` an keiner Stelle (nachgemessen: null Vorkommen in
   `buergermodulSektorErsetzen`). Er laeuft EINMAL beim Laden des Kerns, bevor
   ein Depot existiert — und beruehrt die Reihenfolge um
   `_bereichsModuleAusDepotAnmelden` darum gar nicht. Depot-getragene Module
   legen sich danach genauso darueber wie heute.

   DIE ROTE GEGENPROBE IST DER UNVERAENDERTE BESTAND: der Einlassweg bleibt
   verriegelt. Ein FREMDES Modul mit derselben Form wird weiterhin mit
   `reserviert` abgewiesen — und zwar bei JEDEM Laden, nicht nur beim Import
   (`_bereichsModuleAusDepotAnmelden` ruft `bereichsModulPruefen` je Modul).
   Ein handverandertes Depot kommt darum auch nicht durch. Diese Zusage ist
   nicht gebaut, sondern gemessen — und in einer Probe festgehalten, damit sie
   beim naechsten Umbau nicht still verlorengeht. */

/* Der Slot fuer das mitgelieferte Buendel. `null` heisst: der Kern faehrt
   seinen eingebauten Bestand, unveraendert — kein Sonderfall, kein Schalter.
   Das Buendel selbst entsteht in einem eigenen Zug (E4); dieser Aufrufer
   wartet nicht auf es, er ist ohne es ein sauberes Nichts. */
// Schnitt (17.09.2026, U2-ADR-345-Familie): alle acht Register haben einen eigenen Ab-Werk-Slot,
// das JSON.parse-Literal (zuletzt 198 KB in einer Zeile) trägt keine Nutzlast mehr. `null` bleibt
// stehen statt ~40 Lesestellen einzeln umzubauen — jede behandelt ein fehlendes Bündel schon
// heute als geprüften Boot-Zustand; der Abbau ist ein eigener Folgezug.
const BUERGERMODUL_BUENDEL = null;
/* U2-ADR-348-Nachtrag (08.09.2026, „Pro-Produkt ersetzt statt ergänzt") — VIERTE
   Ab-Werk-Region, wörtlicher Spiegel von AB_WERK_SPRACHE_PRODUKT/_BEREICH_QUELLEN/_LOGIK_MODUL_
   QUELLEN in ihrer MARKER-Form, aber ANDERER BAUFORM: kein `const NAME = <Literal>;` (ein
   Marker-Kommentar kann nicht INNERHALB des obigen JSON.parse-String-Literals stehen, und ein
   Splice in eine 200-KB-Zeile ist die Bauform, die in dieser Sitzung bereits einmal den Kern
   zerlegt hat — Auflage zur Bauform). Die Region liegt darum DIREKT NACH der Konstante
   und setzt bei Bedarf eine Eigenschaft am FERTIGEN Objekt: `BUERGERMODUL_BUENDEL.bereichsErsatz
   = {...}`. Objekt-Identität bleibt damit bauartbedingt erhalten, nicht nur faktisch — es ist
   dasselbe Objekt, nur eine Eigenschaft mehr. Der Identitäts-Riegel aus U2-ADR-348 §2
   (`buendel === BUERGERMODUL_BUENDEL`, s. buergermodulBuendelAnwenden weiter unten) wird dadurch
   NICHT aufgeweicht — er wird gar nicht berührt: die Zuweisung läuft VOR
   `buergermodulBuendelAnwenden(BUERGERMODUL_BUENDEL)` (Z. 22366+), am selben Objekt.
   Nativ (privat-de/-en) bleibt die Region leer — kein `bereichsErsatz` am Bündel, `_bereichs
   ErsatzPruefen` greift nicht, alle dreizehn nativen Bereiche bleiben wie heute. */
/* AB_WERK_BEREICHS_ERSATZ:BEGIN */
/* AB_WERK_BEREICHS_ERSATZ:END */

/* Das Buendel traegt die NATIVE, geschachtelte Gestalt
   (`bereiche.<id>.sektionen[].felder[].unterFelder[]`);
   `buergermodulSektorErsetzen` erwartet die FLACHE Form. Diese Umformung ist
   die eigentliche Arbeit hier — und die Stelle, an der ein UnterFeld falsch
   landen koennte: es gehoert in `feld.unterFelder[]` seines Traegers, NIE als
   Geschwister in `felder[]`. Von 448 Definitionen sind 182 UnterFelder;
   landeten sie flach, saehe die Buergerin 182 Felder zu viel. */
function _buendelBereichZuFeldDefs(sektorId, bereich) {
  const defs = [];
  for (const sektion of ((bereich && bereich.sektionen) || [])) {
    for (const feld of ((sektion && sektion.felder) || [])) {
      if (!feld || !feld.id) continue;
      defs.push({ sektorId, sektionId: sektion.id || null, feldId: feld.id, unterVon: null, feld });
      for (const unter of (feld.unterFelder || [])) {
        if (!unter || !unter.id) continue;
        defs.push({ sektorId, sektionId: sektion.id || null, feldId: unter.id, unterVon: feld.id, feld: unter });
      }
    }
  }
  return defs;
}
