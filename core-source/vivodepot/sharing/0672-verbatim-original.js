// Verbatim-Klartext aus dem autoritativen Eintrag: base64-Data-URL → Original-Bytes (KEIN Neubau). null bei Fehler.
function _autoritativKlartext(eintrag) {
  const du = String((eintrag && eintrag.inhalt) || '');
  const i = du.indexOf('base64,');
  if (i < 0) return null;
  try { return new TextDecoder().decode(Uint8Array.from(atob(du.slice(i + 7)), c => c.charCodeAt(0))); }
  catch (e) { return null; }
}
// U2-ADR-233 — Geschwister von _autoritativKlartext OHNE den TextDecoder-Schritt: liefert die
// gespeicherten Bytes ROH. _autoritativKlartext entfernt ein führendes BOM beim Decodieren zu einem
// String (Standardverhalten von TextDecoder) — für Konsumenten, die den Inhalt als lesbaren Text
// brauchen (SHL-Payload, Narrative-Renderer), ist das richtig und bleibt dort unverändert. Für den
// Original-Download (flowMappeOriginalHerunterladen) wäre es der zweite Bytes-Verlust an derselben
// Stelle: die maßgebliche Ablage trägt seit U2-ADR-233 die rohen Einlese-Bytes inklusive BOM — ein
// TextDecoder-Umweg beim Herausgeben würde sie beim Verlassen des Depots erneut abschneiden.
function _autoritativRohBytes(eintrag) {
  const du = String((eintrag && eintrag.inhalt) || '');
  const i = du.indexOf('base64,');
  if (i < 0) return null;
  try { return Uint8Array.from(atob(du.slice(i + 7)), c => c.charCodeAt(0)); }
  catch (e) { return null; }
}

/* ── Prüfhinweis bei fremder Signatur (14.10.2026, Option O2 des Berichts zur Übergabe an Fachverfahren) ─────────────────────
   Vivodepot hält ein Original unverändert und prüft die Signatur eines Dritten nicht (U2-ADR-443/445). Beim Weitergeben sagt der Dialog,
   WER prüft und womit: ein Bildungsnachweis (EDC, Open Badge) nennt die offizielle Prüfstelle im Wortlaut des Hinweises; ein FHIR-Dokument
   oder ein PDF bekommt einen Satz nur dann, wenn eine Signatur ERKANNT ist (Anwesenheit, keine Prüfung) — ohne erkannte Signatur steht
   nichts da. Erkannt wird FHIR an `signature` des Bündels oder an einer Provenance mit `signature` im Bündel, PDF am Signaturfeld
   (ByteRange). Die Adressen stehen im Textsatz als Text, nicht als Link. */
function _pdfSignaturErkannt(eintrag) {
  const bytes = _autoritativRohBytes(eintrag);
  if (!bytes) return false;
  let t = ''; for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return /\/ByteRange\s*\[/.test(t);
}
// 'edc' | 'ob3' | 'signatur' | null — null heißt: kein Prüfhinweis.
function mappePruefArt(eintrag) {
  if (!eintrag || !eintrag.inhalt) return null;
  const bild = eintrag.autoritativ ? heldOriginalOf(originalKind(eintrag)) : null;
  if (bild) return bild.typ;
  if (eintrag.mime === 'application/pdf') return _pdfSignaturErkannt(eintrag) ? 'signatur' : null;
  if (eintrag.autoritativ && eintrag.mime === _originalDefault('mime')) return _calledFormatIf('document', 'signed')(_autoritativKlartext(eintrag)) ? 'signatur' : null;
  return null;
}
function mappePruefKopieText(art) {
  const typ = HELD_ORIGINALS.find((d) => d.typ === art), stelle = typ ? typ.pruefstelle : STRINGS.mappePruefStelleStandard;
  return sentenceEnd(textFolge(STRINGS.mappePruefKopieText, stelle));   // the first sentence is an assurance: its wording stays as certified
}

/* ── Foreign text of a stored document (U2-ADR-076) ──
   The readable passages of an issuer are XHTML from a FOREIGN source. They are never passed through: parseXML takes them apart, and only what the closed
   list of tags and attributes allows is built again (no script, no event handler, no outside resource can survive). A tag that is not
   allowed falls away WITH its content; text goes through escapeHTML. No DOMParser, no innerHTML with foreign content, no network. */
const SAFE_MARKUP_TAGS = Object.freeze(new Set([
  'div', 'p', 'span', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
  'b', 'i', 'em', 'strong',
]));
const SAFE_MARKUP_VOID = Object.freeze(new Set(['br']));
const SAFE_MARKUP_ATTRS = Object.freeze(new Set(['colspan', 'rowspan']));   // closed list: only the spans of a table
function _safeMarkupAttrs(node) {
  let out = ''; const a = node && node.attrs; if (!a) return out;
  for (const name of Object.keys(a)) {
    const ln = String(name).toLowerCase();
    if (!SAFE_MARKUP_ATTRS.has(ln)) continue;
    if (!/^[0-9]{1,3}$/.test(String(a[name]).trim())) continue;         // small whole numbers only
    out += ' ' + ln + '="' + escapeHTML(String(a[name]).trim()) + '"';
  }
  return out;
}
// Builds ONE node of parseXML again. Not on the list: '' (the element falls away with its content).
function _safeMarkupNode(node) {
  if (!node || !node.name) return '';
  const tag = String(node.name).toLowerCase();
  if (!SAFE_MARKUP_TAGS.has(tag)) return '';
  if (SAFE_MARKUP_VOID.has(tag)) return '<' + tag + '>';
  let inner = '';
  const parts = Array.isArray(node.inhalt) ? node.inhalt : [];
  for (const part of parts) {
    if (part.t === 't') inner += escapeHTML(String(part.s == null ? '' : part.s));
    else if (part.t === 'e') inner += _safeMarkupNode(part.el);
  }
  return '<' + tag + _safeMarkupAttrs(node) + '>' + inner + '</' + tag + '>';
}
/* Foreign markup as safe HTML; '' when it is empty or holds only forbidden tags; null when it is BROKEN. The parser is strict: markup that is not
   well-formed as a whole gives null, the signal "all or nothing" for the caller, so that no fragment of a text is shown (half a dosage). The wrapper takes
   several roots side by side; it is no allowed tag and is not put out. */
function _safeMarkup(markup) {
  const s = String(markup == null ? '' : markup).trim();
  if (!s) return '';
  const wrap = parseXML('<vdnarrwrap>' + s + '</vdnarrwrap>', true);
  if (!wrap) return null;
  let out = '';
  const parts = Array.isArray(wrap.inhalt) ? wrap.inhalt : [];
  for (const part of parts) {
    if (part.t === 't') out += escapeHTML(String(part.s == null ? '' : part.s));
    else if (part.t === 'e') out += _safeMarkupNode(part.el);
  }
  return out;
}
// The same markup as paragraphs of plain text (PDF); null when it is broken.
function _markupParagraphs(markup) {
  const safe = markup ? _safeMarkup(markup) : '';
  if (safe === null) return null;
  return String(safe).split(/<\/(?:p|div|li|tr|h[1-6]|ul|ol|table|section)>|<br\s*\/?>/i)
    .map((t) => _narrativeKlartext({ div: t.replace(/<\/t[dh]>/gi, ' · ') }).replace(/(\s*·\s*)+$/, '').replace(/^(\s*·\s*)+/, ''))
    .filter(Boolean);
}

/* ── A stored document as view and as PDF ──
   What the document carries comes from the reader of its format (`document.read`, formats/): title, passages of the issuer (`markup`, foreign), sections
   with their rows, measurements, issuer and days. The kernel cleans the markup, draws and formats the days; the texts are named by the format
   module (format-angaben, row `document-view`). Without a reader in the product there is no view, and the caller says so. */
function _documentViewText(key) { return STRINGS[(formatAngaben('document-view').texte || {})[key]]; }
/* The passages as HTML: { html, broken }. `broken` as soon as ONE passage is not well-formed: then NO passage is shown (a section missing without a
   word would mislead). html is '' without any passage; a title alone does not count. */
function _documentPassagesHTML(doc) {
  let out = '', found = false, broken = false;
  if (typeof doc.title === 'string' && doc.title.trim()) out += '<h3>' + escapeHTML(doc.title.trim()) + '</h3>';
  const head = _safeMarkup(doc.markup);
  if (head === null) broken = true; else if (head) { found = true; out += '<div class="document-passage-head">' + head + '</div>'; }
  for (const p of doc.passages) {
    const safe = _safeMarkup(p.markup);
    if (safe === null) broken = true; else if (safe) found = true;
    if (p.title || safe) out += '<section class="document-passage">' + textElement('h4', '', p.title) + (safe || '') + '</section>';
  }
  return { html: found && !broken ? out : '', broken };
}
/* Measurements as a table, every value escaped right at its tag; range and interpretation only when one row carries them. `showDay` writes the day. */
function _measurementTableHTML(rows, showDay) {
  const z = rows.filter((x) => x.analyte || x.value);
  if (!z.length) return '';
  const range = z.some((x) => x.range), interpretation = z.some((x) => x.interpretation);
  let h = '<table class="document-measurements"><thead><tr><th>' + escapeHTML(_documentViewText('analyte')) + '</th><th>' + escapeHTML(_documentViewText('value')) +
    '</th><th>' + escapeHTML(_documentViewText('date')) + '</th>';
  if (range) h += '<th>' + escapeHTML(_documentViewText('range')) + '</th>';
  if (interpretation) h += '<th>' + escapeHTML(_documentViewText('interpretation')) + '</th>';
  h += '</tr></thead><tbody>';
  for (const x of z) {
    h += '<tr><td>' + escapeHTML(x.analyte) + '</td><td>' + escapeHTML(x.value) + '</td><td>' + escapeHTML(x.day ? showDay(x.day) : '') + '</td>';
    if (range) h += '<td>' + escapeHTML(x.range) + '</td>';
    if (interpretation) h += '<td>' + escapeHTML(x.interpretation) + '</td>';
    h += '</tr>';
  }
  h += '</tbody></table>';
  return h;
}
// One row that is no measurement: the pieces in their order, the first one emphasised.
function _documentRowHTML(row) {
  const pieces = row.shown.map((p) => (p.day ? _datumDeutsch(p.day) : p.text));
  if (!pieces.length) return '';
  let h = '<li><strong>' + escapeHTML(pieces[0]) + '</strong>';
  for (const t of pieces.slice(1)) h += ' · ' + escapeHTML(t);
  h += '</li>';
  return h;
}
function _documentSectionsHTML(doc, broken) {
  let h = '';
  if (broken) h += textElement('div', 'class="hinweis-box mappe-narrativ-defekt"', STRINGS.mappeNarrativDefekt);
  if (typeof doc.title === 'string' && doc.title.trim()) h += '<h3>' + escapeHTML(doc.title.trim()) + '</h3>';
  const k = doc.head;
  const head = [k.patient ? _documentViewText('about').replace('{name}', k.patient) : '', k.issuer ? _documentViewText('issuedBy').replace('{aussteller}', k.issuer) : '',
    k.day ? _datumDeutsch(k.day) : ''].filter(Boolean);
  if (head.length) h += '<p class="document-head">' + escapeHTML(head.join(' · ')) + '</p>';
  for (const s of doc.sections) {
    const measurements = _measurementTableHTML(s.rows.filter((r) => r.measurement).map((r) => r.measurement), _datumDeutsch);
    const rows = s.rows.filter((r) => !r.measurement).map(_documentRowHTML).join('');
    const passage = broken ? '' : (_safeMarkup(s.markup) || '');
    const read = measurements || rows;
    if (!s.title && !read && !passage) continue;
    h += '<section class="document-section">';
    if (s.title) h += '<h4>' + escapeHTML(s.title) + '</h4>';
    if (rows) { h += '<ul class="document-rows">'; h += rows; h += '</ul>'; }
    h += measurements;
    if (s.truncated) h += textElement('p', 'class="einst-hint"', _documentViewText('truncated'));
    if (s.unknown.length) {
      h += '<p>';
      s.unknown.forEach((t, i) => { h += (i ? ' ' : '') + '<span class="chip">' + escapeHTML(t) + '</span>'; });
      h += '</p>';
    }
    // The passage of the issuer is already clean (_safeMarkup); it is only appended.
    if (passage && read) {
      h += '<details class="doku-mehr document-passage-more"><summary>' + escapeHTML(_documentViewText('originalText')) + '</summary><div class="document-passage-text">';
      h += passage;
      h += '</div></details>';
    } else if (passage) h += passage;
    h += '</section>';
  }
  const outside = _measurementTableHTML(doc.outside.map((r) => r.measurement), _datumDeutsch);
  if (outside) { h += textElement('h4', '', _documentViewText('measurements')); h += outside; }
  return h;
}
/* Which kinds of file have a view as a document, says the module (format-angaben, document-view `mimes`); without it an entry shows the hint „no preview“. */
function _hasDocumentView(e) {
  const kinds = formatAngaben('document-view').mimes;
  return !!e.inhalt && Array.isArray(kinds) && kinds.includes(e.mime);
}
/* The view of a stored document: the sections with their rows as soon as one section has rows, otherwise the passages of the issuer and all measurements.
   '' when there is neither (the caller shows its hint). Broken passages are left out as a whole, with a sentence above; the measurements stay: they
   come from the data, not from the markup. */
function documentViewHTML(text) {
  const doc = _calledFormatIf('document', 'read')(text);
  if (!doc) return '';
  const measured = _measurementTableHTML(doc.measurements, (day) => day);
  const measurements = measured ? '<h4>' + escapeHTML(_documentViewText('measurements')) + '</h4>' + measured : '';
  if (!doc.sections) return measurements;
  const passages = _documentPassagesHTML(doc);
  if (doc.sections.some((s) => s.rows.length)) return _documentSectionsHTML(doc, passages.broken);
  if (passages.broken) {
    const hint = measurements ? STRINGS.mappeNarrativDefekt : STRINGS.mappeNarrativDefektOhneWerte;
    return '<div class="hinweis-box mappe-narrativ-defekt">' + escapeHTML(hint) + '</div>' + measurements;
  }
  return passages.html + measurements;
}
/* The PDF of a stored document (29.11.2026) carries what the view carries: the passages of the issuer, the measurements, and the facts about the document from
   the document itself, with the day it was imported. A broken passage gives the hint instead of a fragment. The same for every kind of document. null
   without a composition. `opt`: { titel, kurzform, eingelesenAm }. Probe: tests/mappe-med-dokument-pdf.test.js. */
function documentPdfModel(text, opt) {
  const doc = _calledFormat('document', 'read')(text);
  if (!doc || !doc.sections) return null;
  const rows = (values) => values.map((wert) => ({ label: null, wert }));
  const area = (id, titel, sektion) => ({ id, titel, leer: false, sektionen: [Object.assign({ titel: '' }, sektion)] });
  const day = (iso) => (iso ? datumKurzAnzeige(iso) : '');
  const areas = [], passages = [], facts = doc.facts;
  const about = [
    { label: STRINGS.mappePdfAussteller, wert: facts.issuer },
    { label: STRINGS.mappePdfVerwahrer, wert: facts.keeper },
    { label: STRINGS.mappePdfDokumentDatum, wert: day(facts.day) },
  ].filter((a) => a.wert);
  if (opt && opt.eingelesenAm) about.push({ label: null, wert: STRINGS.posteingangEingelesenAm.replace('{datum}', day((/^\d{4}-\d{2}-\d{2}/.exec(String(opt.eingelesenAm)) || [''])[0])) });
  if (about.length) areas.push(area('dok-angaben', '', { zeilen: about }));
  let broken = false;
  const paragraphs = (markup) => { const p = _markupParagraphs(markup); if (p === null) broken = true; return p || []; };
  const head = paragraphs(doc.markup);
  if (head.length) passages.push(area('dok-kopf', '', { zeilen: rows(head) }));
  for (const p of doc.passages) {
    const lines = paragraphs(p.markup);
    if (p.title || lines.length) passages.push(area('dok-' + passages.length, p.title, { zeilen: rows(lines) }));
  }
  const measurements = doc.measurements;
  if (broken) areas.push(area('dok-defekt', '', { zeilen: rows([measurements.length ? STRINGS.mappeNarrativDefekt : STRINGS.mappeNarrativDefektOhneWerte]) }));
  else areas.push(...passages);
  if (measurements.length) {
    const say = _documentViewText, range = measurements.some((m) => m.range);
    areas.push(area('dok-messwerte', say('measurements'), {
      kopf: [say('analyte'), say('value'), [say('date')].concat(range ? [say('range')] : []).join(' · ')],
      zeilen: measurements.map((m) => {
        const spalten = [m.analyte, [m.value, m.interpretation].filter(Boolean).join(' · '), [day(m.day), m.range].filter(Boolean).join(' · ')];
        return { label: null, wert: spalten.filter(Boolean).join(' · '), spalten };
      }) }));
  }
  const titel = (opt && opt.titel) || doc.title || '';
  const titelZusatz = (doc.title && doc.title !== titel) ? doc.title + ((opt && opt.kurzform) ? ' (' + opt.kurzform + ')' : '') : '';
  return { titel, titelZusatz, untertitel: facts.person.map((p) => (p.day ? day(p.day) : p.text)).filter(Boolean).join(' · '),
    bereiche: areas, absenzZurueckgehalten: 0, fremdesDokument: true };
}



// OFFLINE: autoritativer Eintrag → { jwe, key(b64u,43), keyBytes, weg, flag, label, exp }. OHNE `url`
// (die kommt erst nach dem Upload). Rein lokal, kein Netz. Wirft, wenn der Eintrag nicht autoritativ ist.
// Die Meldung für ein Dokument über der Link-Grenze: Grenze und Knopf kommen aus der Konstante und dem echten Knopf.
function linkTooLargeText() {
  return String(_linkText('zuGrossAlsDatei')).replace('{grenze}', groesseLesbar(LINK_MAX_BYTES)).replace('{knopf}', STRINGS.mappeHerunterladenKnopf);
}
async function documentLinkParts(mappeId, opts) {
  const eintrag = mappeEintrag(mappeId);
  if (!eintrag || !eintrag.autoritativ) throw _kennungsFehler('link-nicht-autoritativ', _linkText('nurOriginaleTeilbar'));
  // Per Link geht nur ein Original, dessen Art das Modul der Originale nennt (Produktentscheidung 13.10.2026): die zweite Tür hinter dem Knopf. Dieselbe
  // Prüfung wie beim Zeichen (ybGesundheitStandard). Jede andere Art geht über den Original-Download, auch ein gehaltener Nachweis (U2-ADR-443); ein älteres
  // Original ohne Art behält seinen Weg (A==B-Abnahme U2-ADR-321, 28.09.2026).
  if (!ybGesundheitStandard(eintrag)) throw _kennungsFehler('link:kind-not-shared', _linkText('nurGesundheit'));
  // Mappe M1 (14.11.2026): die Ablage kennt keine Grenze je Datei mehr, der Link schon (LINK_MAX_BYTES). Die Meldung nennt den
  // Weg, der bleibt: als Datei herausgeben.
  if ((Number(eintrag.groesse) || 0) > LINK_MAX_BYTES) throw _kennungsFehler('link-zu-gross', linkTooLargeText());
  const klartext = _autoritativKlartext(eintrag);
  if (klartext == null) throw _kennungsFehler('link-inhalt-nicht-lesbar', _linkText('inhaltNichtLesbar'));
  /* Zweite Datei (18.12.2026, Bedingung Krypto S5): `opts.pdf` ist das PDF DESSELBEN Eintrags (originalPdfBlob); es reist als
     FHIR-Ressource Binary mit contentType application/pdf, damit auch ein fremder SHL-Leser es versteht. */
  const teile = [klartext];
  if (opts && opts.pdf && typeof opts.pdf.arrayBuffer === 'function') {
    teile.push(_calledFormat('keyedLink', 'wrap')(new Uint8Array(await opts.pdf.arrayBuffer()), 'application/pdf'));
  }
  const o = Object.assign({}, opts || {});
  delete o.pdf;
  // Die Rückfall-Beschriftung gehört dem importierten Original (ein Befund); ein Auszug bringt seine eigene oder keine.
  return _calledFormat('keyedLink', 'parts')(teile.length > 1 ? teile : klartext, { ...o, label: (opts && opts.label) || _linkText('label') });
}


/* „Link senden“ für jeden Auszug (U2-ADR-047/183 verallgemeinert, RbB 14.10.2026, W1). Verschlüsselt GENAU die Bytes, die
   dateiAusgeben als Datei hinausgäbe — derselbe Zuschnitt, dieselbe Zurückhaltung, dieselbe Vereinbarung, weil die Bytes
   von dort kommen und hier nicht neu gebaut werden. Ein SMART Health Link trägt FHIR (application/fhir+json): ein Auszug,
   der schon FHIR ist, geht mit seinen Bytes hinein; jeder andere (JSON, PDF, vCard …) als FHIR-Ressource Binary mit
   contentType und den Bytes in base64, damit auch ein fremder SHL-Leser ihn versteht. contentType kommt nur aus der
   geschlossenen Liste in crypto/health-link.js, nie frei aus der Datei; Unbekanntes wird application/octet-stream.
   Die Oberfläche („Link senden“ neben „Herunterladen“) steht seit L1b an der Antwort an eine Stelle und am Anlass-Auszug
   (Vorschau aus dem Kern, von der Produktverantwortung freigegeben am 19.10.2026). Der Schalter steht auf true, weil der
   Validator-Beleg im Repo liegt; die Probe verlangt ihn.
   `application/jose` (K2): die signierte Antwort an eine Stelle geht als Binary mit diesem Typ hinein, nicht als octet-stream.
   So erkennt die Abholseite, dass sie eine Antwort an eine Stelle vor sich hat, und gibt sie als Datei weiter, ohne die innere
   Hülle zu öffnen; das kann sie auch nicht, den Schlüssel dazu hat nur die Stelle.
   Proben: tests/link-senden-auszug.test.js, tests/link-senden-antwort.test.js. */
const LINK_SENDEN_FUER_AUSZUEGE = true;
/* Die Antwort an eine Stelle über einen Link (L1b, Krypto-Bedingungen K1 bis K4 aus dem RbB vom 19.10.2026).
   K1: Der Link trägt GENAU die Datei, die „Herunterladen“ ausgäbe, also die fertige, für die Stelle verschlüsselte Antwort, und
   nur, wenn sie signiert ist. Ob sie signiert ist, steht im geschützten Kopf des JWE (`cty: "JWT"`, sign-then-encrypt,
   U2-ADR-501); der Kopf ist ohne den Schlüssel der Stelle lesbar und als AAD gebunden. Eine unsignierte Antwort (Browser ohne
   Ed25519) geht nur als Datei hinaus: wer sie über eine Ablage holt, könnte ihre Herkunft nicht prüfen.
   K2: Typ application/jose (Liste in crypto/health-link.js). K3: Der Link-Schlüssel steht nur im Link, nie in der Datei
   auf der Ablage. K4: Die innere Hülle öffnet nur die Stelle. */
function antwortTraegtSignatur(jwe) {
  try {
    const kopf = JSON.parse(_jwsB64uToString(String(jwe || '').split('.')[0]));
    return !!kopf && kopf.cty === 'JWT';
  } catch (e) { return false; }
}
