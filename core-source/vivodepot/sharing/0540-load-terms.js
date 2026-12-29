/* Load: a file (the code system as JSON, or a package .tgz) → check → only the terms in use with their origin into the depot. The list itself is not
   stored, and the kernel copies nothing into itself. Saving is up to the caller, as with every change. */
async function loadTerms(name, dateiname, bytes) {
  const no = (grund) => ({ ok: false, grund });
  if (!data) return no('no-depot');
  // Only in the person's own depot: a sub-depot is handed on, and the terms would travel with it (condition 2 of 01.10.2026).
  if (typeof imSubKontext === 'function' && imSubKontext()) return no('own-depot-only');
  const source = termSource(name);
  if (!source) return no('source-missing');
  const roh = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (!roh.length || roh.length > LOADED_FILE_LIMIT) return no('too-large');
  const text = (b) => new TextDecoder('utf-8', { fatal: false }).decode(b);
  let inhalt = roh, found = null;
  try {
    if (roh[0] === 0x1f && roh[1] === 0x8b) {
      const files = _tarFiles(await _gunzip(roh));
      found = _formatTask(source.reader, 'find')({ source, names: [...files.keys()],
        read: (n) => { const b = files.get(n); return b && b.length <= LOADED_FILE_LIMIT ? text(b) : ''; } });
      inhalt = found && files.get(found.file);
      if (!inhalt) return no('package-without-file');
    }
  } catch (e) { return no((e && e.reason) || 'package-unreadable'); }
  const checked = checkTerms(name, text(inhalt));
  if (!checked.ok) return checked;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', roh));
  data[source.depotKey] = {
    form: LOADED_TERMS_FORM,
    fassung: checked.version,
    begriffe: checked.begriffe,
    herkunft: {
      dateiname: String(dateiname || '').slice(0, 200),
      version: checked.version,
      sha256: Array.from(hash).map((b) => b.toString(16).padStart(2, '0')).join(''),
      zeitpunkt: new Date().toISOString(),
      lizenz: source.licence,
      // What the licence asks for when the text is handed on (U2-ADR-468, Nachtrag 28.10.2026): copyright notice, source, notice of the missing warranty, licence with the address of its wording.
      copyright: checked.copyright,
      quelle: { system: source.system, paket: found ? found.package : null, datei: found ? found.file : null, bezug: source.quelle },
      gewaehrleistung: source.warranty,
      lizenzHinweis: source.licenceNotice,
    },
  };
  return { ok: true, version: checked.version };
}
// The loaded terms as { <name>: { system, code, display } }, or null when nothing valid is loaded: decided by form and version, both checked again here.
function loadedTerms(name) {
  const source = termSource(name), e = source && data && _eigenerWert(data, source.depotKey);
  if (!e || !e.begriffe || e.form !== LOADED_TERMS_FORM || !source.fassungen.includes(e.fassung)) return null;
  const aus = {};
  for (const n of source.names) {
    const b = _eigenerWert(e.begriffe, n);
    if (!b || b.code !== source.codes[n] || typeof b.display !== 'string' || !b.display) return null;
    aus[n] = { system: source.system, code: source.codes[n], display: b.display };
  }
  return aus;
}
/* The dialog: source and licence first, then the choice of the file. Every refusal is said with its reason; only what passes the check is stored. */
function flowLoadTerms(name) {
  if (typeof ui === 'undefined' || !ui.modal) return 'ohne-oberflaeche';
  const source = termSource(name);
  if (!source) return 'source-missing';
  const say = (k) => STRINGS[_eigenerWert(source.texte || {}, k)] || '';
  ui.modal({
    titel: say('title'),
    koerperHTML: textElement('p', 'class="einst-hint"', say('text'))
      + '<p class="einst-hint">' + escapeHTML(source.quelle) + '</p>'
      + '<p class="einst-hint">' + escapeHTML(say('licence')) + ' ' + escapeHTML(source.licenceNotice) + '</p>',
    primaerLabel: say('choose'),
    onPrimaer: (schliessen) => {
      schliessen();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,.tgz,.gz,application/json,application/gzip';
      input.onchange = async () => {
        const f = input.files && input.files[0];
        if (!f) return;
        if (eingangDateiZuGross(f)) { ui.toast(STRINGS.importDateiZuGross, 'fehler'); return; }
        const r = await loadTerms(name, f.name, new Uint8Array(await f.arrayBuffer()));
        if (!r.ok) { ui.toast(importAnzeigeText(importAnzeigeModell('terms', r), source), 'fehler'); return; }
        markiereUngespeichert();
        if (await speichernOderFehlschlagMarkieren()) ui.toast(say('loaded').replace('{version}', r.version), 'ok');
      };
      _dateiwaehlerOeffnen(input);
    },
  });
  return 'dialog';
}

/* Made by Vivodepot? Two marks, each is enough: the mark at the entry of "Meine Dokumente" (flowDokumentInMappeAblegen) and the mark in the file itself —
   Info /Creator or xmp:CreatorTool "vivodepot-kern/<version>" (set by _pdfArchivfassungInstallieren since v858). It is searched word for word and as
   UTF-16BE hex, as PDF may store text strings. The mark proves no origin; it is enough for the one direction: such a file is never an original, also not
   when it is put in again. */
const OWN_FILE_MARK = 'vivodepot-kern/';
function _madeByVivodepot(datei) {
  if (!datei) return false;
  if (datei.erzeugtVonVivodepot === true) return true;
  const komma = String(datei.inhalt || '').indexOf(',');
  if (komma < 0) return false;
  let roh = '';
  try { roh = atob(datei.inhalt.slice(komma + 1)); } catch (_) { return false; }
  if (roh.indexOf(OWN_FILE_MARK) >= 0) return true;
  const hex = Array.from(OWN_FILE_MARK).map((z) => '00' + z.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return roh.toLowerCase().indexOf(hex) >= 0;
}
// The original: the file that the document of the enduring power of attorney in "Meine Dokumente" points to — not made by Vivodepot, and confirmed by the
// person as the signed power of attorney when it is handed over.
function _heldOriginal(opt) {
  const doks = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
  const dok = doks.find((d) => d && d.typ && d.typ === _representation().typ && d.mappeRef && d.mappeRef.ref && mappeEintrag(d.mappeRef.ref));
  if (!dok) return { grund: 'urschrift-fehlt' };
  const datei = mappeEintrag(dok.mappeRef.ref);
  if (_madeByVivodepot(datei)) return { grund: 'urschrift-ist-entwurf' };
  if (!(opt && opt.urschriftBestaetigt === datei.id)) return { grund: 'urschrift-unbestaetigt', datei };
  return { datei, dok };
}
/* Freigabe auf dem Klickweg (Befund ISIK-PKA-KLICKWEG-OHNE-DATEI, 27.11.2026). Entscheidung „Freigabe mit Häkchen in Gruppen“
   (17.11.2026: „Häkchen heißt ‚geht mit‘, kein Häkchen ‚geht nicht
   mit‘“ und „Sensible Angaben sind nie vorausgewählt.“). Die Übersicht reicht ihre Wahl als Markierung der Felder weiter
   (exportAuswahlEphemerAnwenden), nie als `sensibel: true`; vorher kam darum über die Oberfläche nie eine Datei. Freigegeben ist
   ein Pflichtfeld des Wegs, wenn die Person es angehakt hat — gelesen über die eine Prüfung nach Kennung
   (`angabeNachKennungSensibel`), keine zweite.
   `opt.sensibel` bleibt der eine Schalter für einen Aufruf ohne Übersicht. Probe: tests/isik-kbv-pka-pdf-ausgabeweg.test.js. */
function _wegPflichtAngehakt(pflicht) {
  // The definition also of a part of a list entry (selector), under the id the decision is kept at; an unknown detail counts as sensitive.
  return pflicht.every(([sektorId, feldId]) => !angabeNachKennungSensibel(feldDefFuer(sektorId, feldId) || { id: feldId, sensibel: true }, sektorId, feldId));
}
// Which field it is, the format details `kennung-person` say; the kind stands only at that field's form in the jurisdiction module.
// Without the field or the form no kind applies.
function _personIdKind() {
  const z = formatAngaben('kennung-person');
  return ((z.sektor && z.feld && _eigenerWert(_pruefzifferMeldeformen(), z.sektor + '.' + z.feld)) || {}).art;
}
// The checked identifier of the person: its kind, as the jurisdiction module names it at the form of the identifier (`melden.art`), comes from _personIdKind.
// The field is found by its check digit, not by a second name here; without it a way that needs it counts as not released. It is sensitive, so it is never preselected.
function _personIdentifierSelectors() {
  const kind = _personIdKind();
  const found = kind ? Object.entries(_pruefzifferMeldeformen()).find(([, f]) => f.art === kind) : null;
  return found ? [found[0].split('.')] : null;
}
// The number of this depot, or '' when form or check digit do not fit the jurisdiction module.
function _personIdentifierOfDepot() {
  const z = formatAngaben('kennung-person');
  const number = String(((data && data.sektoren && data.sektoren[z.sektor]) || {})[z.feld] || '').replace(/\s+/g, '').toUpperCase();
  return _kennungDerArtStimmt(_personIdKind(), number) ? number : '';
}
/* What a way out says about the person. The row of the format module lists it under `person`, by the name that its template uses; the kernel knows
   the kinds, not the names:
     identifier   the checked identifier of the person (`kennung-person`): form and check digit from the jurisdiction module
     name         the name as it is shown, from its parts (PERSON_NAME_PARTS)
     fields       details by their meaning (personField), joined in this order; `options`: only a value that the field offers, any other one becomes `unlisted`; `date`: only a plausible date of birth;
                  `task`: what this function of the settings makes of it
     reason       without this detail (of several fields: without the first one) the way stays shut, and this reason is said. Only text counts as a detail:
                  a number, an object or a list from a damaged depot is none. The last name always has a reason, and the shown name
                  stands only beside a last name of its own.
   A row that names a detail of no known kind is no row. */
const PERSON_NAME_PARTS = Object.freeze(['first', 'last', 'second']);   // what identitaetNamensteile reads
const PERSON_DETAIL_KEYS = Object.freeze(['identifier', 'fields', 'name', 'options', 'unlisted', 'date', 'task', 'reason']);
function _personDetailsListed(details) {
  const text = (t) => typeof t === 'string' && !!t, all = (details && typeof details === 'object' && !Array.isArray(details)) ? Object.values(details) : [];
  return all.some((d) => d && d.identifier === true && text(d.reason)) && all.every((d) => d && Object.keys(d).every((k) => PERSON_DETAIL_KEYS.includes(k))
    && ['identifier', 'name'].every((k) => !(k in d) || d[k] === true) && (!(Array.isArray(d.fields) && d.fields.includes('last')) || text(d.reason))
    && (d.name !== true || all.some((o) => o && Array.isArray(o.fields) && o.fields.includes('last')))
    && (d.identifier === true ? text(d.reason) && !d.fields && !d.name : d.name === true ? !d.fields && !d.reason : Array.isArray(d.fields) && d.fields.length > 0) && _personDetailMeanings(d).every((m) => !!personField(m)));
}
// The meanings whose fields a detail reads; a sensitive one among them has to be released first (_documentsSensitiveListed).
function _personDetailMeanings(d) { return d.name === true ? PERSON_NAME_PARTS : (d.fields || []); }
function _personDetail(d, row, person, record) {
  if (d.identifier) return _personIdentifierOfDepot();
  if (d.name) return identitaetAnzeigename(record);
  const [first] = d.fields, value = personValue(record, first);
  if (d.options) return ((_feldDef(person, personField(first)) || {}).optionen || []).some((o) => o && o.wert === value) ? value : d.unlisted;
  if (d.date) return _datumPlausibel(value || '', true, DATUM_JAHR_MIN_GEBURT) ? value : '';
  if (d.task) return _formatTask(row.settings, d.task)(value);
  return d.fields.map((m) => personValue(record, m)).map((w) => (typeof w === 'string' ? w.trim() : '')).filter(Boolean).join(' ');
}
// The reasons in the order of the row, and the details under the names of the row, read from what the person does not hold back. `withheld`: a detail
// with a reason is entered and held back; the way stays shut, and it is not called missing. This holds for a part of the name too. The identifier has its own check (_wegPflichtAngehakt).
function _personDetails(row, opt) {
  const person = bereichMitRolle('ankerNameFelder'), entered = (data && data.sektoren && data.sektoren[person]) || {};
  const named = _nameIstFrei(!!(opt && opt.sensibel)) ? entered : identitaetOhneZurueckgehaltenenNamen(data);
  const record = Object.fromEntries(Object.entries(named || {}).filter(([f]) => (opt && opt.sensibel) || !feldIstSensibel(feldDefFuer(person, f) || { id: f }, person)));
  const text = (w) => (typeof w === 'string' ? w.trim() : '');
  const given = (d, from) => (d.identifier ? _personIdentifierOfDepot() : text(personValue(from, d.fields[0]))), needed = Object.values(row.person).filter((d) => d.reason);
  return { reasons: needed.filter((d) => !given(d, entered)).map((d) => d.reason), withheld: needed.some((d) => given(d, entered) && !given(d, record)),
    details: () => Object.fromEntries(Object.entries(row.person).map(([name, d]) => [name, _personDetail(d, row, person, record)])) };
}
// Trägt `wert` Form und Prüfziffer der Kennung der Art `art` aus dem Rechtsraum-Modul der Zusammenstellung? Ohne diese Art: false.
function _kennungDerArtStimmt(art, wert) {
  const f = Object.values(_pruefzifferMeldeformen()).find((x) => !!art && x.art === art);
  return !!f && typeof wert === 'string' && new RegExp(f.muster).test(wert) && pruefzifferStimmt(f.pruefziffer, wert);
}
// Nur die Form (ohne Prüfziffer): woran ein Einlesen eine Kennung dieser Art erkennt. Ohne Modul: keine (Kern raus: Rechtsraum, 19.12.2026).
function _kennungDerArtForm(art, wert) {
  const f = Object.values(_pruefzifferMeldeformen()).find((x) => !!art && x.art === art);
  return !!f && typeof wert === 'string' && new RegExp(f.muster).test(wert);
}
/* ONE BUNDLE WITH SEVERAL DOCUMENTS (U2-ADR-468; the format moved to its module on 2026-12-23). The row of `format-angaben` says which documents go in
   (`bundle.items`: the signed original of the power of attorney, the patient summary), how the bundle looks (template) and what the way needs: loaded
   terms (`termSource`) and permitted terms (`licences`). The kernel names no format. What holds the way shut, each on its own and never instead of
   another: the release of the format (_formatReleaseReason), the loaded terms, the permission for the texts, the release of the sensitive details and
   the details of the person that the row needs (`person`, here only checked identifiers). A row that leaves one of these out is no row: the way stays shut. */
function _bundleRow(format) {
  const b = formatAngaben(format).bundle, source = b && termSource(b.termSource), text = (t) => typeof t === 'string' && !!t;
  const licences = (b && Array.isArray(b.licences)) ? b.licences : [], items = (b && Array.isArray(b.items)) ? b.items : [];
  return (source && b.vorlage && ['terms', 'settings', 'summary'].every((k) => text(b[k])) && _personDetailsListed(b.person) && Object.values(b.person).every((d) => d.identifier) && licences.length && licences.every((l) => l && text(l.name) && Array.isArray(l.terms) && l.terms.length)
    && items.length && items.every((i) => i && (i.content === 'original' || (i.content === 'summary' && text(i.mime))) && source.names.includes(i.term))) ? b : null;
}
/* What the template of a row may use beside the released details: its terms (register of the modules) and the addresses and codes of the row that
   `settings` names, under that name. null without terms. */
function _templateTerms(row) {
  const terms = row ? FORMAT_BAUSTEINE['terms@1']({ terms: row.terms })() : {};
  return Object.keys(terms).length ? terms : null;
}
function _templateSettings(row) {
  const { systeme, codes } = formatAngaben(row.settings);
  return { [row.settings]: { systeme, codes } };
}
/* A term with its text. `opt.anzeigetexte` puts the official texts in at run time, for internal probes only; the way out never does. */
function _termWithText(term, opt) {
  const t = term || {}, given = opt && opt.anzeigetexte && _eigenerWert(opt.anzeigetexte, t.system + '|' + t.code);
  const display = [given, t.display].find((x) => typeof x === 'string' && x);
  return Object.assign({ system: t.system, code: t.code }, display ? { display } : {});
}
function _bundleTerms(row, opt) {
  const source = termSource(row.termSource), loaded = (opt && opt.anzeigetexte) ? null : loadedTerms(row.termSource);
  return Object.fromEntries(source.names.map((n) => [n, _termWithText(loaded ? loaded[n] : { system: source.system, code: source.codes[n] }, opt)]));
}
/* What holds the way shut before any detail of the person counts. */
function formatBundleReasons(format, opt) {
  const release = _formatReleaseReason(format), row = _bundleRow(format), terms = _templateTerms(row);
  if (!terms) return ['terms-not-loaded', release].filter(Boolean);   // without the settings nothing counts as loaded
  const loaded = _bundleTerms(row, opt);
  const permitted = (l) => !!_eigenerWert(terms.erlaubnis || {}, l.name) && l.terms.every((n) => !!_termWithText(_eigenerWert(terms, n), opt).display);
  return [row.items.every((i) => loaded[i.term].display) ? '' : 'terms-not-loaded', release, row.licences.every(permitted) ? '' : 'licence-missing'].filter(Boolean);
}
// Without the row nothing of the person goes along; the reasons for the closed way are said by formatBundleReasons.
function _bundlePerson(format, opt) { const row = _bundleRow(format); return row ? _personDetails(row, opt) : { reasons: [], details: () => ({}) }; }
function formatBundle(format, jetzt, opt) {
  const ts = (jetzt && typeof jetzt.getTime === 'function' && !isNaN(jetzt)) ? jetzt : new Date();
  const gruende = formatBundleReasons(format, opt);
  const pflicht = _personIdentifierSelectors(), row = _bundleRow(format), person = _bundlePerson(format, opt);
  if (!(opt && opt.sensibel) && (!pflicht || !_wegPflichtAngehakt(pflicht))) gruende.push('sensibel-nicht-freigegeben');
  gruende.push(...person.reasons);
  if (gruende.length) return { gruende, bundle: null };

  const terms = _templateTerms(row), loaded = _bundleTerms(row, opt);
  const summary = _formatTask(row.summary, 'baue@1')({ jetzt: ts, sensibel: !!(opt && opt.sensibel) });   // takes along what the person ticked
  const contents = {
    original: () => {
      const u = _heldOriginal(opt);
      if (!u.datei || u.grund) { gruende.push(u.grund); return null; }
      const komma = u.datei.inhalt.indexOf(',');
      return { mime: u.datei.mime || 'application/pdf', data: komma >= 0 ? u.datei.inhalt.slice(komma + 1) : '',
        created: (u.dok.gueltigAb && /^\d{4}-\d{2}-\d{2}$/.test(u.dok.gueltigAb)) ? u.dok.gueltigAb : u.datei.hinzugefuegtAm };
    },
    summary: (item) => ({ mime: item.mime, data: bytesToBase64(new TextEncoder().encode(JSON.stringify(summary))),
      language: (((summary.entry || [])[0] || {}).resource || {}).language || _formatTask(row.summary, 'default-language')(),
      created: heuteLokal(ts) }),   // the calendar day of the person, local, not UTC
  };
  const documents = [];
  for (const item of row.items) {
    const content = contents[item.content](item);
    if (content) {
      const title = STRINGS[item.title], oid = _formatTask(format, 'document-id')(uuidV4());
      documents.push(Object.assign({ id: uuidV4(), oid, term: loaded[item.term], title, description: STRINGS[item.description],
        text: _formatTask(row.settings, 'narrative')(title), language: item.language }, content));
    }
  }
  const withTexts = Object.fromEntries(row.licences.flatMap((l) => l.terms).map((n) => [n, _termWithText(terms[n], opt)]));
  const bundle = _ausgabeAusVorlage(row, { ...person.details(), ..._templateSettings(row), terms: Object.assign({}, terms, withTexts), created: ts.toISOString(),
    holder: inhaberNameFreigegeben(data, !!(opt && opt.sensibel)), documents, ids: { provenance: uuidV4() } });
  if (!bundle || documents.some((d) => !d.oid)) throw new Error('format-bundle-empty');
  // `summary`: the bundle that goes along as a document; the PDF of the way shows it, the attachment of the PDF is the whole bundle.
  return { gruende, summary, bundle };
}

/* The way out (U2-ADR-468). The order, so that nothing is made without permission: first what holds the way shut, then the release of the sensitive
   details (the overview of the IPS export), then — only for a file that carries no own mark — once the confirmation "this is the signed power of
   attorney". Every reason without a file is said, not only noted. `optionen` (from code): { sensibel, urschriftBestaetigt }, the same checks without a dialog. */
function flowFormatBundleExport(format, optionen, vorab) {
  const shut = formatBundleReasons(format);
  if (shut.length) { _sayFormatReasons(format, shut); return 'tor'; }
  const texte = formatAngaben(format).texte || {}, say = (k) => STRINGS[texte[k]], mime = (exportFormatFuerId(format) || {}).mime;
  const ausgeben = (opt) => {
    const r = formatBundle(format, undefined, { sensibel: !!(opt && opt.sensibel), urschriftBestaetigt: opt && opt.urschriftBestaetigt });
    if (!r.bundle) { _sayFormatReasons(format, r.gruende); return 'ohne-datei'; }
    if (r.gruende.length) _sayFormatReasons(format, r.gruende);
    /* Eine Weitergabe an eine Stelle: MyTerms Teil D wie beim IPS-Auszug — erst vereinbaren, dann die Datei.
       Maschine, PDF, Link (Regel 10.11. und 14.11.2026; 27.11.2026 für alle Wege): dieselbe Wahl wie beim FHIR-Export der Gesundheit.
       Das PDF zeigt die Patientenkurzakte, die als Dokument im Bündel liegt (documentLinesModel); sein Anhang ist das Bündel selbst,
       samt der Vollmacht. Ohne Wahl (Vorführung, Aufruf mit `optionen`) gehen Datei und PDF zusammen hinaus. Herausgegeben: eine
       Nachfrage je Wahl (25.10.2026). Probe: tests/isik-kbv-pka-pdf-ausgabeweg.test.js. */
    mitVereinbarung(format, (vb) => {
      const blob = new Blob([JSON.stringify(r.bundle, null, 2)], { type: mime });
      const dateiBasis = _dateiNamePraefix() + '_' + _dateinameWort(formatAngaben(format).dateiname) + '_' + heuteLokal();
      const dateiname = dateiBasis + '.json';
      const json = () => dateiAusgeben(blob, dateiname, mime);
      const pdf = () => documentPdfOutput(r.bundle, dateiBasis, { anzeige: r.summary, _auswahl: opt && opt._auswahl });
      const nachfragen = (fertig) => _nachAuszugNachfragen(format, fertig, vb, { umfang: say('title') });
      const herunterladen = () => nachfragen(imVorfuehrung() ? [json(), pdf()] : [json()]);
      if (LINK_SENDEN_FUER_AUSZUEGE && optionen === undefined) {
        _ohneProzessHalt(setTimeout(() => _herausgabeDreiWege({ titel: say('title'), dateiname, blob, mime,
          weg: format, herunterladen, pdf: () => nachfragen([pdf()]) }), 0));
        return undefined;
      }
      return nachfragen([json(), pdf()]);
    });
    return 'datei';
  };
  const mitUrschrift = (exportOpt) => {
    const u = _heldOriginal({});
    if (u.grund !== 'urschrift-unbestaetigt' || !(typeof ui !== 'undefined' && ui.modal) || optionen !== undefined) return ausgeben(exportOpt);
    // Befund EXPORT-AUSWAHL-VERFAELLT-IM-MODAL: der Bau liegt hinter der Frage; das Versprechen löst erst danach (oder beim Abbruch) auf.
    return new Promise((fertig, scheitern) => ui.modal({
      titel: say('originalTitle'),
      koerperHTML: '<p class="einst-hint">' + escapeHTML(say('originalQuestion').replace('{datei}', u.datei.beschriftung || u.datei.dateiname || '')) + '</p>',
      primaerLabel: say('originalYes'),
      onPrimaer: (schliessen) => { schliessen(); try { fertig(ausgeben(Object.assign({}, exportOpt, { urschriftBestaetigt: u.datei.id }))); } catch (e) { scheitern(e); } },
      zweitAktion: { label: say('originalNo'), handler: (schliessen) => { schliessen(); try { fertig(ausgeben(exportOpt)); } catch (e) { scheitern(e); } } },
      onAbbrechen: () => fertig(),
    }));
  };
  if (optionen !== undefined) return ausgeben(optionen);
  if (typeof flowExportUebersicht === 'function' && typeof ui !== 'undefined' && ui.modal) {
    return flowExportUebersicht({ vorab, sektorId: formatBereich(format), formatId: format, titel: say('title'), aufFortfahren: (exportOpt) => mitUrschrift(exportOpt || {}) });
  }
  return mitUrschrift({});
}
// Gründe einer Abweisung als Liste im Dialog — jeder Satz einzeln maskiert (ISiK, KBV-PKA, Anhänge im Format-Modul).
function _gruendeAlsListeHTML(gruende, satz) {
  return '<ul class="einst-hint">' + gruende.map((g) => '<li>' + escapeHTML(satz(g)) + '</li>').join('') + '</ul>';
}

/* DOCUMENTS FROM A TEMPLATE OF THE FORMAT MODULE (U2-ADR-146, addendum 2026-12-23; first used for the enduring power of attorney, U2-ADR-471).
   The module says how a document looks (row of `format-angaben`, `documents`: template, terms, tables, required details, names of the identifiers);
   the kernel says what may go out. One document per enduring power of attorney and authorised person. The kernel knows no format here:
     - nothing goes out before every sensitive detail that the way requires is released; without the settings the way stays closed;
     - a person marked as private is not named; the reason is said, no name is left out silently;
     - the storage place comes only from the single fields of the address, never from the free text;
     - what the person holds back stays out, however the file is made: the whole list, a part of an entry, a detail of the person.
   What is missing is said as a reason; the sentence of each reason stands in the module (`texte`). These are conditions of the way out, not required
   fields of the depot. Probe: tests/kbv-pka-vollmacht.test.js. */
function _documentsRow(format) {
  const d = formatAngaben(format).documents, r = d && d.required, text = (t) => typeof t === 'string' && !!t;
  return (d && d.vorlage && ['terms', 'settings'].every((k) => text(d[k])) && Array.isArray(d.ids) && _personDetailsListed(d.person) && r && Object.keys(r).sort().join() === 'instrumentFields,person' && Array.isArray(r.person)
    && Array.isArray(r.instrumentFields) && r.instrumentFields.length
    && _documentsSensitiveListed(d.person, r) && _documentsFieldsListed(d.fields, r)) ? d : null;
}
/* Every detail that reaches the template and is sensitive by its definition stands in the list of the required details; otherwise it would go out
   without being released, and the row is no row. */
function _documentsSensitiveListed(details, required) {
  const person = bereichMitRolle('ankerNameFelder');
  return Object.values(details).flatMap(_personDetailMeanings).map(personField).every((f) => !feldIstSensibel(_feldDef(person, f)) || required.person.includes(f));
}
/* The other details of an instrument, named by the module (`fields`): its date, its recipients, and the free text of the storage place (`words`). Each
   is a field that the catalogue knows. A sensitive one stands in the list of the required details; the free text never does: it goes along
   only when the person releases it (_releasedMandates). */
function _documentsFieldsListed(fields, required) {
  if (!fields || Object.keys(fields).sort().join() !== 'date,recipients,words') return false;
  if (!_mandateSelector('')) return true;   // no list of provisions in this product: the way stays shut by its reasons
  return Object.entries(fields).every(([meaning, f]) => {
    const def = (typeof f === 'string' && f) ? feldDefFuer(..._mandateSelector(f)) : undefined;
    return !!def && (meaning === 'words' ? !required.instrumentFields.includes(f) : (!feldIstSensibel(def) || required.instrumentFields.includes(f)));
  });
}
// The address of a detail of the enduring power of attorney; its kind comes from the one place that also chooses the row (_representation).
function _mandateSelector(field) {
  const vorsorge = bereichMitRolle('instrumenteListe'), liste = vorsorge ? bereichRolle(vorsorge, 'instrumenteListe') : null;
  const typ = _representation().typ;
  return liste && typ ? [vorsorge, LISTEN_UNTERFELD_PRAEFIX + liste + ':' + typ + ':' + field] : null;
}
function _releasedMandates(row, opt) {
  const text = (w) => ((typeof w === 'string') ? w.trim() : '');
  const gruende = [], { date: dateField, recipients: recipientsField, words: wordsField } = row.fields;
  // The area by its role, as in the list of the required details (_documentsRequired).
  const provisions = bereichMitRolle('instrumenteListe'), person = _personDetails(row, opt), pflicht = _documentsRequired(row);
  const sensitive = !!(opt && opt.sensibel), listId = provisions && bereichRolle(provisions, 'instrumenteListe'), def = feldDefFuer(provisions, listId);
  const listWithheld = !sensitive && feldIstSensibel(def || { id: listId }, provisions), withheld = 'sensibel-nicht-freigegeben';
  if (person.withheld || listWithheld || (!sensitive && (!pflicht || !_wegPflichtAngehakt(pflicht)))) gruende.push(withheld);
  gruende.push(...person.reasons);   // what the row needs of the person, with the reason that it names
  const closed = gruende.length > 0;
  const rows = ((data && data.sektoren && data.sektoren[provisions]) || {})[listId];
  // Which entries count, the whole entry decides; what goes out of them, the released one.
  const instruments = (Array.isArray(rows) ? rows : []).filter((z) => _decidesOnTreatment(z));
  const carries = feldFreigabeTraegtUnterfelder(def, provisions), released = listWithheld ? [] : _rohFuerAusgabe(def, instruments, provisions, sensitive, carries);
  if (!instruments.length) gruende.push('entry-missing');
  // The file names the kind of the mandate by its form: the details that the filter asks for are needed parts too.
  const mandates = [], kindFields = Object.keys(_eigenerWert(LIST_ROW_FILTERS, _representation().represents) || {});
  instruments.forEach((z, i) => {
    // A needed part that is entered and does not go out is not called missing; for this entry there is no file.
    const out = released[i] || {}, held = [dateField, recipientsField, ...kindFields, ...row.required.instrumentFields].some((f) => z[f] != null && z[f] !== '' && out[f] == null);
    if (held) gruende.push(withheld);
    const date = (typeof z[dateField] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(z[dateField])) ? z[dateField] : '';
    if (!date) gruende.push('entry-date-missing');
    const place = Object.fromEntries(row.required.instrumentFields.map((k) => [k, text(z[k])]));
    const placeComplete = row.required.instrumentFields.every((k) => place[k]);
    if (!placeComplete) gruende.push('address-missing');
    const personen = (Array.isArray(z[recipientsField]) ? z[recipientsField] : []).map((r) => {
      const p = (r && r.ref) ? ((Array.isArray(data.menschen) ? data.menschen : []).find((m) => m && m.id === r.ref) || null) : null;
      return { privat: !!p && personWithheld(p), name: text(personName(r, !!(opt && opt.sensibel))) };
    }).filter((x) => x.privat || x.name);
    if (personen.some((x) => x.privat)) gruende.push('recipients-private');
    const offen = personen.filter((x) => !x.privat);
    if (!offen.length) gruende.push('recipients-missing');
    if (!held && date && placeComplete) for (const x of offen) mandates.push({ date, place, agent: x.name, words: text(out[wordsField]) });
  });
  const reasons = [...new Set(gruende)];
  if (closed) return { gruende: reasons, mandates: [] };
  return { gruende: reasons, mandates, person: person.details() };
}
function formatDocuments(format, jetzt, opt) {
  const row = _documentsRow(format), terms = _templateTerms(row);
  if (!terms) throw new Error('format-documents-not-registered');
  const release = _formatReleaseReason(format);
  if (release) return { gruende: [release], bundles: [] };
  const ts = (jetzt && typeof jetzt.getTime === 'function' && !isNaN(jetzt)) ? jetzt : (typeof jetzt === 'string' ? new Date(jetzt) : new Date());
  const { gruende, mandates, person } = _releasedMandates(row, opt);
  const bundles = mandates.map((mandate) => {
    const made = _ausgabeAusVorlage(row, { ..._templateSettings(row), terms, created: ts.toISOString(), person, mandate,
      ids: Object.fromEntries(row.ids.map((name) => [name, uuidV4()])) });
    if (!made) throw new Error('format-document-empty');
    return made;
  });
  return { gruende, bundles };
}

/* The way out of these documents (U2-ADR-471): first the release of the sensitive details (the overview of the IPS export), then the reasons, then
   MyTerms part D, then one file per document. Every reason is said, also when files are made (a person marked as private gets none).
   `optionen` (from code): { sensibel }. */
function _sayFormatReasons(format, gruende) {
  const { texte = {}, bundle } = formatAngaben(format);
  // {mappe}: the label of the real button, not a copy.
  const satz = (g) => (_eigenerWert(STRINGS, _eigenerWert(texte, g)) || g).replace('{mappe}', () => STRINGS.navMappe);
  if (typeof ui !== 'undefined' && ui.modal) {
    // Without the loaded terms the dialog offers the way to load them (U2-ADR-468, Nachtrag 02.10.2026).
    const source = gruende.includes('terms-not-loaded') && bundle ? termSource(bundle.termSource) : null;
    const laden = source ? { label: STRINGS[(source.texte || {}).button], handler: (schliessen) => { schliessen(); flowLoadTerms(bundle.termSource); } } : undefined;
    ui.modal({ titel: STRINGS[texte.title],
      koerperHTML: _gruendeAlsListeHTML(gruende, satz),
      primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => s(), ohneAbbrechen: true, zweitAktion: laden });
  }
}
/* Befund KLARTEXT-EXPORT-OHNE-HINWEIS (freigegebener Wortlaut, 03.10.2026): vor dem Speichern eines Klartext-Wegs steht, dass
   die Datei nicht verschlüsselt ist. Gespeichert wird erst nach der Bestätigung. Zuerst genutzt von flowDocumentSeriesExport (U2-ADR-471). */
function klartextHinweisVorSpeichern(titel, speichern) {
  ui.modal({
    titel,
    koerperHTML: textElement('p', 'class="einst-hint klartext-hinweis"', STRINGS.klartextNichtVerschluesselt),
    primaerLabel: STRINGS.exportAuswahlFortfahren,
    onPrimaer: (schliessen) => { schliessen(); speichern(); },
  });
  return 'hinweis';
}
/* Release on the way by clicks (finding KBV-PKA-KLICKWEG-OHNE-DATEI, 27.11.2026): the required details lie in several areas: the insurance number (found by
   its check digit), the details of the person (with the family name, which the profile requires), and the single fields of the storage place in the list of provisions. The overview offers them by a
   list of names (flowExportUebersicht `kennungen`), with everything that the area of the provisions offers. Decision „Freigabe mit Häkchen in
   Gruppen“ (17.11.2026): sensitive details are never preselected; a file is made only when the person ticks them. */
function _documentsRequired(row) {
  const number = _personIdentifierSelectors();
  // The areas by their role, not by a name in the kernel: the person (anchor of the name) and the instruments of the provisions.
  const person = bereichMitRolle('ankerNameFelder');
  if (!row || !number || !person || !_mandateSelector('')) return null;
  return number.concat(row.required.person.map((f) => [person, f]), row.required.instrumentFields.map(_mandateSelector));
}
function formatDocumentsKennungen(format) {
  // Dokumente und angedockte Felder trägt das Format nicht, also nennt seine Übersicht sie nicht.
  const m = exportUebersichtModell(bereichMitRolle('instrumenteListe'), format);
  const bereich = m.enthalten.concat(m.zurueckgehalten).filter((e) => !e.ohneZielImFormat).map((e) => kennungAusSelektor(e.sektor, e.feld));
  const row = _documentsRow(format);
  const pflicht = (_documentsRequired(row) || []).concat([row && _mandateSelector(row.fields.words)].filter(Boolean))
    .map(([sektorId, feldId]) => kennungAusSelektor(sektorId, feldId));
  return [...new Set(pflicht.concat(bereich).filter(Boolean))];
}
function flowDocumentSeriesExport(format, optionen, vorab) {
  const titel = STRINGS[(formatAngaben(format).texte || {}).title], mime = (exportFormatFuerId(format) || {}).mime;
  const ausgeben = (opt, mitHinweis) => {
    const wahl = !!mitHinweis && !imVorfuehrung();   // nur über die Oberfläche; ein direkter Aufruf gibt Datei und PDF aus wie bisher
    const r = formatDocuments(format, undefined, { sensibel: !!(opt && opt.sensibel) });
    if (r.gruende.length) _sayFormatReasons(format, r.gruende);
    if (!r.bundles.length) return 'ohne-datei';
    // Eine Weitergabe an eine Stelle: MyTerms Teil D wie beim IPS-Auszug — erst vereinbaren, dann die Dateien, eine nach der anderen.
    // Herausgegeben (25.10.2026): eine Nachfrage für die ganze Kette, wenn mindestens eine Datei hinausging.
    const speichern = () => mitVereinbarung(format, (vb) => {
      let hinaus = null;
      let beendet = false;   // die Person schloss die Wahl: die übrigen Bündel gehen nicht hinaus, die Nachfrage am Ende läuft für das Hinausgegangene
      const pdfVorgang = pdfAusgabeVorgang();   // eine Einbetten-Frage für alle PDF der Kette
      return r.bundles.reduce((kette, b, i) => kette.then(() => {
        if (beendet) return undefined;
        const blob = new Blob([JSON.stringify(b, null, 2)], { type: mime });
        const nr = r.bundles.length > 1 ? '_' + (i + 1) : '';
        const dateiBasis = _dateiNamePraefix() + '_' + _dateinameWort(formatAngaben(format).dateiname) + nr + '_' + heuteLokal();
        // Maschine und PDF (27.11.2026): je Bündel die Datei und ihr PDF; das PDF liest das Bündel (documentLinesModel, Composition) und
        // trägt es als Anhang. Probe: tests/isik-kbv-pka-pdf-ausgabeweg.test.js.
        const zaehlen = (weg) => { if (_gingHinaus(weg)) hinaus = weg; return _weitergabeHinausWenn(vb, weg); };
        const datei = () => dateiAusgeben(blob, dateiBasis + '.json', mime).then(zaehlen);
        const alsPdf = () => Promise.resolve(documentPdfOutput(b, dateiBasis, { titel, zweck: pdfVorgang, _auswahl: opt && opt._auswahl })).then(zaehlen);
        if (!wahl) return datei().then((weg) => alsPdf().then(() => weg));
        /* Alle drei Wege (Regel Maschine, PDF, QR): über die Oberfläche öffnet je Bündel der Kette die Wahl Datei, PDF oder Link mit QR-Code;
           das nächste Bündel folgt, wenn der gewählte Weg fertig ist. Der Link trägt die Nachfrage selbst. */
        return new Promise((fertig) => {
          const nach = (tun) => () => Promise.resolve(tun()).then(fertig, () => fertig());
          _herausgabeDreiWege({ titel, dateiname: dateiBasis + '.json', blob, mime, weg: format,
            herunterladen: nach(datei), pdf: nach(alsPdf),
            // Der Link fragt nicht selbst nach: die eine Nachfrage am Ende der Kette zählt ihn mit. Ohne Link (abgelehnt, Fehler,
            // geschlossen) geht die Kette ebenso weiter; die übrigen Bündel bleiben unberührt.
            linkOpt: { nachDemLink: () => { hinaus = 'gesendet'; fertig(); }, amEnde: () => fertig() },
            abgebrochen: () => { beendet = true; fertig(); } });
        });
      }), Promise.resolve()).then((letzter) => { _nachWeitergabeNachfragen(format, hinaus, vb, { umfang: titel }); return letzter; });
    });
    if (!mitHinweis) { speichern(); return 'datei'; }
    return klartextHinweisVorSpeichern(titel, speichern);
  };
  if (optionen !== undefined) return ausgeben(optionen);
  if (typeof flowExportUebersicht === 'function' && typeof ui !== 'undefined' && ui.modal) {
    /* Klickweg über den Bereich (02.12.2026): wer zuerst im Bereich Vorsorge wählt, bringt eine Wahl ohne Versichertennummer, Geschlecht
       und Ablageort mit (der Bereich bietet sie nicht an). Fehlt darin eine Pflichtangabe, öffnet der Weg seine eigene Übersicht; die
       Wahl aus dem Bereich gilt dort weiter (gewählt und abgewählt), die Pflichtangaben sind nicht vorbelegt (sensibel). */
    const pflicht = (_documentsRequired(_documentsRow(format)) || []).map(([sektorId, feldId]) => sektorId + '/' + feldId);
    const mitPflicht = !!(vorab && vorab.gewaehlt instanceof Set && pflicht.length && pflicht.every((k) => vorab.gewaehlt.has(k)));
    const kennungen = formatDocumentsKennungen(format);
    const ausBereich = !mitPflicht && vorab && vorab.gewaehlt instanceof Set;
    // Die Wahl aus dem Bereich gilt weiter: Gewähltes startet „geht mit“, Abgewähltes zurückgehalten; die Pflichtangaben stehen in
    // keiner der beiden Listen und starten darum nach ihrer Voreinstellung (sensibel, nicht vorausgewählt).
    const schluesselVon = (k) => { const sel = kennungZuSelektor(k); return sel ? sel.sektorId + '/' + sel.feldId : ''; };
    const frei = ausBereich ? kennungen.filter((k) => !pflicht.includes(schluesselVon(k))) : [];
    return flowExportUebersicht({ vorab: ausBereich ? undefined : vorab, kennungen, titel,
      zuwahl: frei.filter((k) => vorab.gewaehlt.has(schluesselVon(k))), abwahl: frei.filter((k) => !vorab.gewaehlt.has(schluesselVon(k))),
      aufFortfahren: (exportOpt) => ausgeben(exportOpt || {}, true) });
  }
  return ausgeben({});
}

/* ── FHIR-Lab-Maschine entfernt (E3, Datenmodell-Konzept v1.2 §3) ──────────────────────────
   fhirLabBundle/LAB_ANALYTE & Co. bauten einen SELBST-attestierten Laborbericht — strukturell
   nie eu-lab-konform (Validator: performer=Patient, CI-Probe 03.07.). Der konforme Laborweg ist
   der autoritative Import des Original-Befunds (U2-ADR-045/047/048, Klasse 4). Das IMPORT-Format
   'fhir-lab' (Klasse-4-Erkennung, formatListe('import')) lebt weiter — von dieser Abwicklung unberührt. ── */

// Download „Gesundheitsdaten als maschinenlesbare Datei" (FHIR-IPS-Bundle als JSON). Geht durch die
// Transparenz-Übersicht (Bereich Gesundheit); wird `optionen` direkt übergeben, überspringen wir sie.
/* The texts the way out of a summary needs; the module of the format names them (`format-angaben`, `texte`). Without all of them there is no export. */
const SUMMARY_EXPORT_TEXTS = Object.freeze(['personTitle', 'personText', 'nameTitle', 'nameText', 'bornTitle', 'bornText', 'complete',
  'languageTitle', 'languageText', 'languageNext', 'languageNotReviewed']);
/* The one gate for the name and the date of birth (U2-ADR-107): is one of them not entered, one window says which and offers to complete it; true means no
   export. The summary asks here, and every format module whose output says `needsIdentity` (flowFormatExport). `texte`: the names of the texts. */
function _identityLacking(texte) {
  const noName = !depotHatNamen(), notBorn = !depotHatGeburtsdatum(), say = (k) => STRINGS[(texte || {})[k]];
  if (!(noName || notBorn) || typeof ui === 'undefined' || !ui.modal) return false;
  const [title, text] = noName && notBorn ? ['personTitle', 'personText'] : (noName ? ['nameTitle', 'nameText'] : ['bornTitle', 'bornText']);
  ui.modal({
    titel: say(title),
    koerperHTML: '<p class="einst-hint">' + escapeHTML(
      say(text)) + '</p>',
    primaerLabel: say('complete'),
    onPrimaer: (schliessen) => { schliessen(); flowCompletePerson(); },
  });
  return true;
}
/* What of the two would not go along with this output (U2-ADR-107): not entered, held back by its mark, or left out of the selection. Measured on the
   person as the output gets it, so there is no second rule for what is released. One released part of the name is enough (ips-pat-1). */
function _identityMissing(person) {
  return [[person.name, depotHatNamen(), STRINGS.lueckeLabelName], [person.geburtsdatum, depotHatGeburtsdatum(), STRINGS.lueckeLabelGeburtsdatum]]
    .filter(([goes, entered]) => !goes || !entered).map(([, eingetragen, label]) => ({ name: label, label, eingetragen }));
}
// Says why there is no file: the detail is missing, or its release. `elsewhere`: the window of this export does not offer that release.
function _missingReleaseText(missing, elsewhere) {
  const labels = (entered) => listed(missing.filter((e) => e.eingetragen === entered).map((e) => e.label || e.name)), absent = labels(false);
  return absent ? satzMit(STRINGS.exportKennungFehlt, { kennungen: absent })
    : satzMit(elsewhere ? STRINGS.exportKennungOhneFreigabe : STRINGS.exportKennungNichtFreigegeben, { kennungen: labels(true) });
}
function _sayMissingRelease(missing, elsewhere) {
  if (typeof ui !== 'undefined' && ui && ui.toast) ui.toast(_missingReleaseText(missing, elsewhere), 'info');
}
function flowSummaryExport(format, optionen, vorab) {
  const def = exportFormatFuerId(format), { texte = {} } = formatAngaben(format), say = (k) => STRINGS[texte[k]];
  if (!def || !SUMMARY_EXPORT_TEXTS.every(say)) { if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.modulFolgt, 'info'); return 'tor'; }
  // U2-ADR-079: delegationsOpt (optionen.anker) durchreichen → der Builder baut den delegierten
  // Bundle (RelatedPerson + Provenance). Im Nicht-Sub-Fall bleibt delegationsOpt undefined → alt.
  // MyTerms Teil D: erst vereinbaren, dann der Auszug — ohne Festlegung läuft `mitVereinbarung` sofort durch.
  // U2-ADR-458: die Sprache der festen Sätze wählt die Bürgerin als letzten Schritt (Voreinstellung Englisch).
  const ausgeben = (delegationsOpt) => chooseDocumentLanguage(format, (sprache) => mitVereinbarung(format, (vb) => {
    const bundle = kernAPI.exportiere(format, Object.assign({}, delegationsOpt, { sprache }));
    if (!bundle) return;   // Befund PRO-IPS-LEER: ohne angezeigten Bereich kein Export, auch keine leere Datei
    const text = JSON.stringify(bundle, null, 2);
    const blob = new Blob([text], { type: def.mime });
    const dateiBasis = _dateiNamePraefix() + '_' + _dateinameWort(def.dateiname);
    const dateiname = dateiBasis + '.json';
    // An eine Stelle senden (Nachtrag zu U2-ADR-512, 29.11.2026): derselbe Text, nur an eine signiert eingelassene Gegenstelle.
    const stellen = _austauschBrueckeUrl() ? gegenstellenFuer(text) : [];
    const senden = stellen.length ? () => _gegenstelleWaehlen(stellen, (g) => austauschSendenMitHinweis(g, text, gegenstelleArt(g, text), def.label, vb))
      : ((_austauschBrueckeUrl() && GEGENSTELLEN_VERWORFEN.length) ? () => { if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.austauschStelleNichtGeprueft, 'fehler'); } : undefined);
    const json = () => dateiAusgeben(blob, dateiname, def.mime).then((weg) => {
      if (weg !== 'abgebrochen' && weg !== 'vorschau' && typeof ui !== 'undefined' && ui.toast) ui.toast(def.toast, 'ok');
      return weg;
    });
    // U2-ADR-412: dieselbe Herausgabe auch als PDF, aus demselben Bündel (documentLinesModel liest nur das Bündel; der Anhang ist das Bündel).
    const pdf = () => documentPdfOutput(bundle, dateiBasis, delegationsOpt);
    // U2-ADR-120 — rein additiv: kein Eingriff in kernAPI.exportiere (Guardrail xShare Deliverable 4, IPS-Export
    // mit Provenance :8114). Der Eintrag entsteht NACH dem abgeschlossenen Export, EINE Nachfrage je Wahl; mit Vereinbarung steht er schon.
    const nachfragen = (fertig) => _nachAuszugNachfragen(format, fertig, vb, { umfang: def.label });
    const herunterladen = () => nachfragen(imVorfuehrung() ? [json(), pdf()] : [json()]);
    /* Patient Summary per Link (L2, 02.11.2026) und als PDF (Regel Maschine, PDF, QR; 27.11.2026): derselbe Blob, einmal gebaut, geht
       nach „Herausgeben“ wahlweise als Datei, als PDF oder als Link (der Link ist der QR-Weg) — die Wahl wie bei der Antwort an eine
       Stelle: „Als PDF“ zweiter Knopf, „Link senden“ Textknopf, darunter der Satz, dass das PDF nicht verschlüsselt ist. Auch im
       Sub-Depot entsteht alles aus denselben Optionen (delegationsOpt). Ohne Wahl (Vorführung, direkter Aufruf mit `optionen`) gehen
       Datei und PDF zusammen hinaus, wie beim Anlass-Auszug. */
    if (LINK_SENDEN_FUER_AUSZUEGE && optionen === undefined) {
      _ohneProzessHalt(setTimeout(() => _ausgabeWegWaehlen(def.label, dateiname, herunterladen,
        () => flowLinkSenden((o) => _calledFormat('keyedLink', 'from-file')(blob, Object.assign({ mime: def.mime }, o)), def.label,
          { nachfrage: { weg: format, vorbelegung: { umfang: def.label } } }), undefined, () => nachfragen([pdf()]), undefined, undefined, senden), 0));
    } else nachfragen([json(), pdf()]);
  }), optionen);
  /* Name UND Geburtsdatum sind IPS-Pflicht (Patient.name 1..1, Patient.birthDate 1..1). Am EXPORT
     prüfen, NICHT am Eintritt (Niedrigschwelligkeit bleibt — eine Bürgerin muss weiterhin ein Depot
     ohne Namen anlegen und benutzen können): fehlt etwas, freundlicher nicht-blockierender Hinweis
     → Identität ergänzen, KEIN Export. Das Schreiben selbst bleibt unberührt/rein.

     U2-ADR-107 (26.07.2026) — DER NAME KAM ERST HEUTE DAZU, und das war eine echte Lücke:
     `depotHatNamen()` gab es seit Langem, aber sein einziger Aufruf war das D37-Einmal-Banner
     „Depot ohne Namen". Zwei Pflichtfelder derselben Klasse, zwei völlig verschiedene Regeln —
     beim Geburtsdatum bekam die Bürgerin eine Erklärung, beim Namen eine ungültige Datei und kein
     Wort. Ein Depot ohne Namen ist dabei ein VORGESEHENER Zustand: das Passwort-Modal hat kein
     Namensfeld, das D37-Banner existiert genau deswegen.
     Gemessen am offiziellen HL7-Validator: Bundle mit Geburtsdatum, ohne Namen → UNGÜLTIG
     („Patient.name: mindestens erforderlich = 1, aber nur gefunden 0"); dasselbe Depot mit Namen
     → gültig (Positivkontrolle).

     EIN Hinweis, nicht zwei: fehlen beide, wäre eine Absage nach der anderen zwei Absagen für
     eine einzige Handlung. Der Text benennt darum, was wirklich fehlt. */
  if (_identityLacking(texte)) return;
  // Der Rest-Weg (Feld-Auswahl + Datei), mit dem delegierten Anker-Opt (oder undefined).
  const weiter = (delegationsOpt) => {
    if (optionen !== undefined) { ausgeben(delegationsOpt); return; }
    if (typeof flowExportUebersicht === 'function' && typeof ui !== 'undefined' && ui.modal) {
      // N2 Zug 2 („Drei Verdrahtungen", 08.08.2026) — `aufFortfahren` bekommt von
      // `exportAuswahlEphemerAnwenden` das Opt-in-Ergebnis ({ sensibel: false }, wenn nicht alles
      // angekreuzt war). Die alte Fassung (`() => ausgeben(delegationsOpt)`) verwarf dieses
      // Argument vollständig — wer im Dialog NICHTS ankreuzte, exportierte trotzdem den ganzen
      // Bereich. Jetzt zusammengeführt: die Delegations-Optionen bleiben, der Sensibel-Wille wird
      // mitgenommen.
      return flowExportUebersicht({ vorab, sektorId: formatBereich(format), formatId: format, titel: def.label,
        aufFortfahren: (exportOpt) => ausgeben(Object.assign({}, delegationsOpt, exportOpt)) });
    }
    ausgeben(delegationsOpt);
  };
  // U2-ADR-079: aus einem verwalteten Sub-Depot exportiert die ANKER-Person „unter Vollmacht".
  // Die Eigentümerin ist gerade nicht da; es gehen Daten der Anker-Person mit — also entscheidet
  // SIE, ob ihr Name als vertretende Person (RelatedPerson) im Dokument steht. Zwei gleichwertige
  // Wege, kein Default zieht still etwas mit. Nicht-delegierter Export: unverändert.
  if (imSubKontext() && typeof ui !== 'undefined' && ui.modal) {
    return flowDelegationsExportEntscheid(weiter);
  }
  weiter(undefined);
}

/* U2-ADR-458 — die Sprache der festen Sätze im IPS-Auszug. Angeboten werden genau die Sprachen mit vollständigem Fach
   (`<format>.languages`), die Voreinstellung zuerst — als erste Option ist sie vorausgewählt. Eine noch nicht geprüfte Übersetzung trägt den Vermerk
   schon in der Auswahl — derselbe Vermerk steht dann im Export. Gibt es nur eine Sprache oder kommt der Aufruf mit
   `optionen` (programmatisch, ohne Dialog), wird nicht gefragt: dann gilt optionen.sprache oder die Voreinstellung. */
function chooseDocumentLanguage(format, weiter, optionen) {
  const ask = (task) => _formatTask(format, task), say = (k) => STRINGS[(formatAngaben(format).texte || {})[k]];
  const sprachen = ask('languages')();
  if (optionen !== undefined || sprachen.length < 2 || typeof ui === 'undefined' || !ui.modal) {
    return weiter((optionen && optionen.sprache && sprachen.indexOf(optionen.sprache) >= 0) ? optionen.sprache : ask('default-language')());
  }
  const name = (sp) => { try { return new Intl.DisplayNames([sp], { type: 'language' }).of(sp) || sp; } catch (_) { return sp; } };
  // Befund EXPORT-AUSWAHL-VERFAELLT-IM-MODAL: das Versprechen löst erst nach dem Bau (weiter) oder beim Abbruch auf.
  return new Promise((fertig, scheitern) => ui.modal({
    titel: say('languageTitle'),
    koerperHTML: textElement('p', 'class="einst-hint"', say('languageText')) +
      '<select id="export-language" aria-label="' + escapeAttr(say('languageTitle')) + '">' +
      sprachen.map((sp) => '<option value="' + escapeAttr(sp) + '">' +
        escapeHTML(name(sp) + (ask('translation-reviewed')(sp) ? '' : ' (' + say('languageNotReviewed') + ')')) + '</option>').join('') +
      '</select>',
    primaerLabel: say('languageNext'),
    onPrimaer: (schliessen) => {
      const feld = document.getElementById('export-language');
      const sp = feld && sprachen.indexOf(feld.value) >= 0 ? feld.value : ask('default-language')();
      schliessen();
      try { fertig(weiter(sp)); } catch (e) { scheitern(e); }
    },
    onAbbrechen: () => fertig(),
  }));
}

// U2-ADR-079: Einwilligungs-Gabel beim delegierten IPS-Export. Zwei gleichwertige Knöpfe:
// „mit meinem Namen als [Beziehung]" (RelatedPerson trägt Name + Beziehungscodierung) oder
// „nur unter Vollmacht" (RelatedPerson ohne Name, Beziehung = OTH). Kein stiller Default; der
// dominante Knopf bricht ab (nichts geht mit). Das Geburtsdatum der Anker-Person geht NIE mit
// (Datensparsamkeit, im ADR entschieden). Beide Wege bauen dieselbe Provenance-Kette.
/* U2-ADR-452 — das Recht, unter dem die Anker-Person gerade im Sub-Depot handelt: die Vertretungsgrundlage aus dem
   versiegelten Inhalt und das Ende des Fachs, über das geöffnet wurde (RAM, aus `sessionSubKeys`). */
function _delegationsRecht() {
  const eintrag = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === aktiverSubKontext);
  const sitz = aktiverSubKontext ? sessionSubKeys.get(aktiverSubKontext) : null;
  // Die Grundlage aus dem versiegelten Sub-Inhalt (selbst verwaltetes Depot) geht vor; sonst die, die die Inhaberin am Fach nannte.
  return { grundlage: _vertretungsGrundlageLesen(eintrag).key || (sitz && sitz.vertretung) || null, giltBis: (sitz && sitz.giltBis) || null };
}
/* Beziehungscode (05.11.2026): gültig ist ein Code aus BEZIEHUNGS_CODES außer OTH. Gelesen wird zuerst der versiegelte
   Inhalt des in dieser Sitzung geöffneten Sub-Depots, dann ein Bestandswert am Eintrag; sonst ''. */
function _beziehungsCodeGueltig(code) {
  return typeof code === 'string' && code !== 'OTH' && !!_eigenerWert(BEZIEHUNGS_CODES, code);
}
function _beziehungZuLesen(eintrag) {
  if (!eintrag || typeof eintrag !== 'object') return '';
  const sitz = eintrag.depotUUID ? sessionSubKeys.get(eintrag.depotUUID) : null;
  const versiegelt = sitz && sitz.inhalt && typeof sitz.inhalt === 'object' ? sitz.inhalt.beziehungZu : null;
  if (_beziehungsCodeGueltig(versiegelt)) return versiegelt;
  return _beziehungsCodeGueltig(eintrag.beziehungZu) ? eintrag.beziehungZu : '';
}
/* Rolle in der Kontextzeile (U-1, Desktop-Dummy „Sie verwalten es als …“): das Substantiv zur gespeicherten Beziehung der
   Person, die das Sub-Depot selbst führt (Platz 0). Über ein Fach geöffnet gilt die gespeicherte Beziehung nicht für die
   Bedienerin; dann und ohne gültige Beziehung bleibt die Rolle weg (''). Der Code kennt kein Geschlecht, darum
   „Elternteil“ statt „Mutter“. Die Substantive stehen im Textsatz (strings:subRolle<CODE>). */
/* The noun for a relationship. Which relationships there are stands in the code list, their words in the language module
   (strings:subRolle<CODE>): a new relationship needs both and nothing here. A code outside the list, or without a word, gives ''. */
function _roleText(code) {
  return _beziehungsCodeGueltig(code) ? _eigenerWert(STRINGS, 'subRolle' + code) || '' : '';
}
function subKontextRolle() {
  if (!aktiverSubKontext) return '';
  const sitz = sessionSubKeys.get(aktiverSubKontext);
  if (sitz && sitz.platz !== 0) return '';
  const eintrag = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === aktiverSubKontext);
  return _roleText(_beziehungZuLesen(eintrag));
}
/* Schreiben darf, wer das Sub-Depot selbst führt (Platz 0 mit Master). Ein neueres oder nicht gehobenes Sub-Depot bleibt, wie es kam (Versionstor);
   an der Karte ist es oft noch nicht betreten, darum zählt auch der Inhalt selbst. */
function _subDarfSchreiben(depotUUID, sitz) {
  return !!(sitz && sitz.inhalt && sitz.platz === 0 && sitz.master) && !_istNeuereFassung(sitz.inhalt) &&
    !_subNeuereFassung.has(depotUUID) && !_subMigrationFehler.has(depotUUID);
}
/* Die Wahl am Export ändert die gespeicherte Beziehung — nur wer das Sub-Depot selbst führt (Platz 0); über ein Fach
   geöffnet ist es nur lesend (s. subDepotNeuVersiegeln). Gibt zurück, ob geschrieben wurde. */
function subDepotBeziehungSetzen(depotUUID, code) {
  const sitz = depotUUID ? sessionSubKeys.get(depotUUID) : null;
  if (!_subDarfSchreiben(depotUUID, sitz) || !_beziehungsCodeGueltig(code)) return false;
  if (sitz.inhalt.beziehungZu === code) return false;
  sitz.inhalt.beziehungZu = code;
  markiereUngespeichert(1);
  return true;
}
/* Die Grundlage setzen oder korrigieren. Wie die Beziehung nur, wer das Sub-Depot selbst führt (Platz 0). Angenommen werden nur
   wählbare Grundlagen. Leer nimmt eine gewählte Grundlage zurück; eine nicht mehr wählbare bleibt, bis eine andere gewählt wird.
   Gibt zurück, ob geschrieben wurde. */
function subDepotGrundlageSetzen(depotUUID, key) {
  const sitz = depotUUID ? sessionSubKeys.get(depotUUID) : null;
  if (!_subDarfSchreiben(depotUUID, sitz)) return false;
  const bisher = _eigenerWert(REPRESENTATION_GROUNDS, sitz.inhalt.vertretungsGrundlage);
  if (key === '') {
    if (!bisher || !bisher.asGround) return false;
    sitz.inhalt.vertretungsGrundlage = null;
  } else {
    const def = _eigenerWert(REPRESENTATION_GROUNDS, key);
    if (!def || !def.asGround || sitz.inhalt.vertretungsGrundlage === key) return false;
    sitz.inhalt.vertretungsGrundlage = key;
  }
  markiereUngespeichert(1);
  return true;
}
/* Die Auswahl im Export, wenn keine Art bekannt ist. Eine frühere Angabe steht als erste Zeile und bleibt, solange nichts gewählt wird. */
function _delExportGrundlageHTML(depotUUID, grundlage) {
  const sitz = depotUUID ? sessionSubKeys.get(depotUUID) : null;
  if (!_subDarfSchreiben(depotUUID, sitz) || _vertretungsArt(grundlage) !== 'ohne') return '';
  const bisher = _eigenerWert(REPRESENTATION_GROUNDS, grundlage);
  const optionenHTML = vertretungsGrundlageOptionenHTML('', bisher ? bisher.label : '');
  return '<div class="feld"><label for="del-grund">' + escapeHTML(STRINGS.subGrundlageLabel) + '</label>' +
    '<select id="del-grund" class="eingabe">' + optionenHTML + '</select></div>';
}
/* OHNE ANTWORT KEIN NAME (Befund VERTRETUNGSNAME-OHNE-FRAGE, 22.12.2026, HOCH; U2-ADR-079): in einem Sub-Depot nennt eine Ausgabe die
   vertretende Person nur, wenn sie auf „Wie sollen Sie erscheinen?“ mit ihrem Namen geantwortet hat. Ein Weg, der nicht fragt,
   nennt sie nicht. `VERTRETUNG_MIT_NAMEN` gilt allein für die Antwort auf eine Anfrage: sie sagt der Stelle, wer antwortet
   (U2-ADR-437). Probe: tests/vertretung-name-alle-wege.test.js. */
const VERTRETUNG_MIT_NAMEN = Object.freeze({ name: '*' });
function _ohneVertretungsNamen(anker) {
  const genannt = !!(anker && typeof anker === 'object' && typeof anker.name === 'string' && anker.name.trim());
  return !genannt && (imSubKontext() || !!(anker && typeof anker === 'object'));
}
// Fragt im Sub-Depot, wie die vertretende Person erscheinen will, und reicht die Antwort weiter; sonst geht es ohne Frage weiter.
function mitVertretungsFrage(weiter) {
  if (imSubKontext() && typeof ui !== 'undefined' && ui.modal) return flowDelegationsExportEntscheid((d) => weiter((d && d.anker) || null));
  return weiter(null);
}
function flowDelegationsExportEntscheid(weiter) {
  const eintrag = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === aktiverSubKontext);
  const gespeichert = _beziehungZuLesen(eintrag);   // beim Anlegen gewählt oder zuletzt hier gewählt: vorgewählt
  const ak = aktuellerSitzungsAkteur();
  const ankerName = (ak && akteurNameZurAusgabe(ak.personId)) || '';
  const optionenHTML = Object.keys(BEZIEHUNGS_CODES)
    .filter(c => c !== 'OTH')                                  // OTH ist der „ohne"-Weg, nicht als Beziehung wählbar
    .map(c => '<option value="' + escapeAttr(c) + '"' + (c === gespeichert ? ' selected' : '') + '>' +
      escapeHTML(_beziehungsText(c)) + '</option>').join('');
  const koerper =
    textElement('p', 'class="einst-hint"', STRINGS.delExportInfo) +
    '<div class="feld"><label for="del-bez">' + escapeHTML(STRINGS.delExportBeziehungLabel) + '</label>' +
    '<select id="del-bez" class="eingabe">' + optionenHTML + '</select></div>' +
    _delExportGrundlageHTML(aktiverSubKontext, _delegationsRecht().grundlage) +
    '<div class="del-wahl">' +
      '<button type="button" class="btn btn-sek" id="del-mit">' + escapeHTML(STRINGS.delExportMit) + '</button>' +
      '<button type="button" class="btn btn-sek" id="del-ohne">' + escapeHTML(_actingText('exportWithoutName', _vertretungsArt(_delegationsRecht().grundlage))) + '</button>' +
    '</div>';
  const schliessen = ui.modal({
    titel: STRINGS.delExportTitel,
    koerperHTML: koerper,
    ohneAbbrechen: true,                                       // der dominante Knopf IST das Abbrechen
    primaerLabel: STRINGS.btnAbbrechen,                        // kein Default zieht Daten mit — nichts exportieren ist die dominante Aktion
    onPrimaer: (s) => s(),
  });
  const box = document.getElementById('modal-inhalt');
  const bezWahl = () => { const s = box && box.querySelector('#del-bez'); return (s && _eigenerWert(BEZIEHUNGS_CODES, s.value)) ? s.value : 'OTH'; };
  const bMit = box && box.querySelector('#del-mit');
  const bOhne = box && box.querySelector('#del-ohne');
  // U2-ADR-452: Grundlage und Ende des Fachs gehen in beiden Wegen mit — sie beschreiben das Recht, nicht die Person.
  const grundWahl = box && box.querySelector('#del-grund');
  if (grundWahl && bOhne) grundWahl.onchange = () => { bOhne.textContent = _actingText('exportWithoutName', _vertretungsArt(grundWahl.value)); };
  const rechtNachWahl = () => {
    if (grundWahl && grundWahl.value) subDepotGrundlageSetzen(aktiverSubKontext, grundWahl.value);
    return _delegationsRecht();
  };
  // U2-ADR-467: Familienname und Vornamen, wie die Person sie eingetragen hat — nie aus dem Namen abgeleitet.
  const ankerPerson = (ak && (data && data.menschen || []).find((m) => m && m.id === ak.personId)) || {};
  const ankerFrei = personZurAusgabe(ankerPerson);   // ohne zurückgehaltene Bestandteile, auch ohne den zweiten Nachnamen
  const namensteile = { [personField('last')]: entryValue(ankerFrei, 'last') || '', [personField('first')]: entryValue(ankerFrei, 'first') || '' };
  if (bMit) bMit.onclick = () => { const c = bezWahl(); subDepotBeziehungSetzen(aktiverSubKontext, c); schliessen(); weiter({ anker: Object.assign({ name: ankerName, beziehungCode: c }, namensteile, rechtNachWahl()) }); };
  if (bOhne) bOhne.onclick = () => { schliessen(); weiter({ anker: Object.assign({ beziehungCode: 'OTH' }, rechtNachWahl()) }); };
}
/* Befund PRO-IPS-LEER (24.10.2026): ein Bereichs-Format (kategorie 'sektor') gibt es nur, wenn das Produkt seinen Bereich anzeigt —
   eingebaut, geführt oder von einer Datei geweckt. Sonst baut es nichts und steht nirgends: ohne den Bereich hätte es weder Daten
   noch die Sätze, die zu ihm gehören (gemessen: ein Export mit leeren Abschnittstiteln). Keine Bereichs- oder Produktkennung hier.
   Eine nicht öffentliche Probe hält es fest (frisches Pro ohne, geweckte Gesundheit mit Export). */
function _exportFormatImProdukt(def) {
  if (!def || !def.sektor) return true;   // nur ein Bereichs-Format trägt einen Bereich
  return bereicheAlle().some((b) => b && b.id === def.sektor);
}
/* Der Bereich eines Exports, den der Kern nicht festlegt: das Template nennt ihn in `exporte` (U2-ADR-530, Messwerte). So steht
   keine Bereichskennung als Literal im Kern; fehlt der Eintrag im Template, gehört der Export zu keinem Bereich. */
function _bereichMitExport(formatId) {
  const hat = (b) => !!b && Array.isArray(b.exporte) && b.exporte.some((e) => e && e.format === formatId);
  for (const b of _bereicheImKatalog()) if (hat(b)) return b.id;
  for (const id of Object.keys(_BEREICHE_NATIV_DEFINITIONEN)) if (hat(_BEREICHE_NATIV_DEFINITIONEN[id])) return id;
  return null;
}
/* U2-ADR-530 Nr. 8 (Berichtigung 09.12.2026): die Messwerte nach außen, auf allen drei Wegen (Datei, PDF, Link mit QR-Code über die Registry
   der Formate). Der Kern setzt keine Ausgabe zusammen und kennt kein Format: er legt die Angaben des Registers messwerte neutral bereit
   (Person, Werte, Geräte, Herkunft je Autor, Kennungen) und füllt damit die Vorlage eines Format-Moduls mit Teil `ausgabe`
   (ab Werk tools/fhir-messwerte-ausgabe-modul.json: HL7 FHIR R4 4.0.1). Ohne ein solches Modul gibt es diese Ausgabe nicht.
   Was die Vorlage je Code braucht (`jeCode`), steht im Modul; das System der Einheit kommt aus dem Messwert oder, für Werte, die es
   nicht tragen (eingelesen vor dem 09.12.2026), aus der Regel des Format-Moduls, die Code und Einheit trägt.
   Proben: tests/messwerte-ausgabe.test.js, tests/messwerte-kern-ohne-codes.test.js. */
function messwerteAusgabe(opt) {
  const kanal = ausgabeKanal('messwerte');
  if (!kanal) return null;
  const ts = (opt && opt.jetzt && typeof opt.jetzt.getTime === 'function' && !isNaN(opt.jetzt)) ? opt.jetzt : new Date();
  const p = _ausgabePerson(opt);
  const sk = (c) => c.system + '\u0001' + c.code;
  const angabenJe = new Map();
  for (const e of kanal.jeCode) if (!angabenJe.has(sk(e.code))) angabenJe.set(sk(e.code), e.angaben);
  const systemJe = new Map();
  for (const k of messreiheKanaele()) for (const g of k.regeln) {
    if (g.einheitSystem && !systemJe.has(sk(g.code) + '\u0001' + g.einheit)) systemJe.set(sk(g.code) + '\u0001' + g.einheit, g.einheitSystem);
  }
  const menge = (wert, m) => ({ wert, einheit: m.einheit, system: m.einheitSystem || systemJe.get(sk(m.code) + '\u0001' + m.einheit) || undefined });
  const werte = [], geraete = new Map(), selbst = [p.id], aenderungen = [];
  for (const m of messwerteListe()) {
    if (!m || !m.code) continue;
    const w = { id: uuidV4(), code: { system: m.code.system, code: m.code.code }, angaben: angabenJe.get(sk(m.code)) };
    if (m.beginn === m.ende) w.zeitpunkt = m.beginn; else w.zeitraum = { beginn: m.beginn, ende: m.ende };
    if (Array.isArray(m.komponenten)) w.komponenten = m.komponenten.map((k) => ({ code: { system: k.code.system, code: k.code.code }, menge: menge(k.wert, m) }));
    else w.menge = menge(m.wert, m);
    const name = _messwertQuelle(m).geraet;
    if (name) {
      if (!geraete.has(name)) geraete.set(name, { id: uuidV4(), name, werte: [] });
      const g = geraete.get(name);
      w.geraet = { id: g.id, name };
      g.werte.push(w.id);
    } else selbst.push(w.id);
    werte.push(w);
    // Ein ersetzter Tageswert (_messwertErsetzt): die früheren Stände mit Datei und Wert; sie sind keine eigenen Messwerte.
    if (Array.isArray(m.frueher) && m.frueher.length) {
      aenderungen.push({ id: uuidV4(), ziel: w.id, autor: p.id, fruehere: m.frueher.map((f) => {
        const d = (f.herkunft && f.herkunft.datei) || {};
        return { anzeige: [d.name || '', String(f.wert)].filter(Boolean).join(' · '), sha256: d.sha256 || undefined };
      }) });
    }
  }
  // Herkunft je Autor (U2-ADR-530, wie U2-ADR-444): die Person für ihre Angaben und die Werte ohne Gerät, jedes Gerät für seine Werte.
  const herkuenfte = [{ id: uuidV4(), ziele: selbst, autor: p.id }];
  for (const g of geraete.values()) herkuenfte.push({ id: uuidV4(), ziele: [g.id].concat(g.werte), autor: g.id });
  const kontext = { jetzt: ts.toISOString(), person: p, werte, geraete: Array.from(geraete.values(), (g) => ({ id: g.id, name: g.name })), herkuenfte,
    aenderungen };
  return _ausgabeAusVorlage(kanal, kontext);
}
// The person of an output, said by the module: the function that words the name, the one that names the language, and the texts of the gate.
function _outputPersonWay() { return formatAngaben('output-person'); }
/* Die Person einer Ausgabe, neutral: nur Name und Geburtsdatum, und nur was die Freigabe hergibt (eine Ausgabe braucht eine Person,
   nicht ihre Anschrift und keine Kennung). Für jedes Register derselbe Weg. */
function _ausgabePerson(opt) {
  const way = _outputPersonWay();
  const personBereich = bereichMitRolle('ankerNameFelder');
  const person = (personBereich && data && data.sektoren && data.sektoren[personBereich]) || {};
  const inklSensibel = !!(opt && opt.sensibel);
  // gender (W2b, 18.12.2026): das Geschlecht, sensibel im Template, nur mit `sensibel` und Freigabe; die Abbildung in ein Format macht das Modul.
  const idAusgabe = Object.fromEntries(Object.entries(person).filter(([f]) => ['first', 'last', 'second', 'born', 'sex'].map(personField).includes(f)
    && (inklSensibel || !_personFieldWithheld(personBereich, f))
    && (!(opt && opt.nurKennungen) || opt.nurKennungen.has(personBereich + '.' + f))));
  const familie = ['last', 'second'].map((f) => personValue(idAusgabe, f)).filter(Boolean).join(' ');
  const p = { id: uuidV4(), anzeige: _formatFunction(way.nameFunction)(identitaetAnzeigename(idAusgabe)), sprache: _formatFunction(way.languageFunction)() };
  if (personValue(idAusgabe, 'first') || familie) p.name = { vorname: personValue(idAusgabe, 'first') || undefined, familienname: familie || undefined };
  if (_datumPlausibel(personValue(idAusgabe, 'born') || '', true, DATUM_JAHR_MIN_GEBURT)) p.geburtsdatum = personValue(idAusgabe, 'born');
  if (typeof personValue(idAusgabe, 'sex') === 'string' && /^[a-z]{1,2}$/.test(personValue(idAusgabe, 'sex'))) p.geschlecht = personValue(idAusgabe, 'sex');
  return p;
}
/* Füllt die Vorlage eines Ausgabe-Kanals mit einem neutralen Kontext. Über der Grenze entsteht keine Datei (Bedingung Krypto
   09.12.2026): der Weg meldet den Fehler, statt eine halbe Datei zu schreiben. Die Tabellen des Moduls reisen am Zähler mit. */
function _ausgabeAusVorlage(kanal, kontext, opt) {
  const zaehler = { n: 0, grenze: _VORLAGE_AUSGABE_HOECHSTENS, tabellen: kanal.tabellen || {}, ausgabewerte: kanal.ausgabewerte || null };
  const aus = _vorlageFuellen(kanal.vorlage, kanal.teile, kontext, 0, zaehler);
  if (zaehler.n > zaehler.grenze) throw new Error('ausgabe-zu-gross');
  if (aus === _VORLAGE_AUSLASSEN) return null;
  /* Führt das Modul `ausgabewerte` (18.12.2026, Plan-Ausgabe): jeder Text in den Zeichensatz, jede Grenze nach Zielname geprüft, über
     dieselbe Stelle wie jeder andere Ausgabe-Kanal (_formatAusgabewerteAnwenden). Gekürzt wird nie; mit einem Fehler entsteht keine Datei,
     und der Grund mit Ort (Eintrag, Feld, Art; nie der Wert) geht an den Weg, der ihn der Person sagt (`opt._ausgabeGruende`). */
  if (kanal.ausgabewerte) {
    const fehler = _formatAusgabewerteAnwenden(aus, kanal.ausgabewerte);
    if (fehler.length) {
      if (opt && Array.isArray(opt._ausgabeGruende)) opt._ausgabeGruende.push({ grund: 'ausgabewerte', fehler: fehler.map((f) => ({ ziel: f.ziel, name: f.name, art: f.grund, eintrag: f.eintrag })) });
      return null;
    }
  }
  return aus;
}
/* REGISTER `bereich` (15.12.2026): ein Bereich des Templates als neutraler Kontext für den Motor. Der Kern nennt keinen Bereich und kein
   Feld: das Modul nennt seinen Bereich (`ausgabe.bereich`), die Vorlage liest `felder.<feldId>` und `listen.<listeId>`. Jede Angabe geht
   durch dieselben Tore wie jeder andere Ausgabeweg: `baueAusMapping` für ein Feld, `_formatListenZeilen` für eine Liste (sichtbar,
   sensibel nur mit `sensibel`, nur Freigegebenes bei `nurKennungen`, Wahrheits-Filter mit Rückmeldung über `_zurueck`). Eine Auswahl geht
   als Optionswert (sprachfrei), ein Chip-Feld als Liste {id, text, code, system, version}. Ein Verweis auf eine Person geht nicht hinein.
   Neben `felder` liegt `beschriftung` (dieselben Tore, der Anzeigetext in der Sprache des Textsatzes) für den Filter `|beschriftung`.
   Proben: tests/ausgabe-bereich.test.js. */
function _ausgabeChip(feld, c, sektorId, opt) {
  if (!c || typeof c !== 'object') return null;
  const liste = feld.codeListe ? liesCodeListe(feld.codeListe) : null;
  const o = {};
  const text = codeChipKlartext(liste, c);
  if (text) o.text = text;
  if (c.code && typeof c.code.code === 'string' && c.code.code) {
    o.code = c.code.code;
    const system = (liste && liste.uri) || (typeof c.code.system === 'string' ? c.code.system : '');
    if (system) o.system = system;
    const fassung = liste && (liste.codingVersion || '');
    if (fassung) o.version = fassung;
  }
  /* Die Angaben am Chip (17.12.2026, M6; 18.12.2026 Plan-Ausgabe): `_ausgabeChipAngaben` liest dieselben Schlüssel, die eine Chipzuordnung
     einliest, und dazu die Angaben eines Medikaments; Probe: tests/medikamentenliste-einlesen.test.js [M6·Rundweg]. */
  const angaben = _ausgabeChipAngaben(feld, c, sektorId, opt);
  if (angaben && Object.keys(o).length) o.angaben = angaben;
  return Object.keys(o).length ? Object.assign({ id: uuidV4() }, o) : null;   // je Eintrag eine Kennung (fullUrl)
}
/* Die Angaben eines Eintrags (18.12.2026, Plan-Ausgabe aus dem Format-Modul): unter `angaben` genau die Angaben, die die Beschreibung des
   Felds im Modul nennt, nie die Schlüssel des Eintrags selbst (Bedingung Krypto K4, 18.12.2026). Das sind:
     · bei einem Feld mit einer Art von Einträgen (`entryKindOf`) deren Angaben, über dieselben Wege wie jede andere Ausgabe (`_entryDetails`,
       `_entryOutputFields`, wie `_codeEintraege`);
     · die Unterangaben aus `chipAngaben` des Felds (`chipAngabenDef`-Regeln: datum, auswahl, text; nie ein Grundschlüssel).
   `id`, `text`, `code` und `system` stehen oben und werden nie überschrieben. Jede Angabe ist eine Zeichenkette mit Höchstlänge, die
   Wirkstoffliste eine begrenzte Liste solcher. Das Tor des Felds (sichtbar, sensibel, Freigabe) gilt schon davor (`baueAusMapping`).
   Probe: tests/plan-ausgabe-chip-angaben.test.js. */
const _AUSGABE_ANGABE_TEXT_HOECHSTENS = 2000;
const _AUSGABE_ANGABE_LISTE_HOECHSTENS = 50;
function _ausgabeAngabeText(w) {
  return (typeof w === 'string' && w.trim() && w.length <= _AUSGABE_ANGABE_TEXT_HOECHSTENS) ? w.trim() : null;
}
function _ausgabeChipAngaben(feld, c, sektorId, opt) {
  // Die Schlüssel einer Chipzuordnung (M6, eine feste Liste des Kerns, nie die Schlüssel des Eintrags), dazu die Angaben der Art des Felds (entryKindOf).
  const roh = {};
  for (const n of ENTRY_KEYS) { if (n === 'text') continue; const w = _chipFeldText(c, n); if (w) roh[n] = w; }
  if (entryKindOf(feld)) Object.assign(roh, _entryDetails(c), _entryOutputFields(c));
  for (const d of (Array.isArray(feld && feld.chipAngaben) ? feld.chipAngaben : [])) {
    if (!d || typeof d.id !== 'string' || !d.id || _CHIP_GRUNDSCHLUESSEL.has(d.id) || ['datum', 'auswahl', 'text'].indexOf(d.typ) < 0) continue;
    // Namen gegen __proto__/constructor/prototype geprüft vor dem Setzen (Bedingung Krypto K3 zu K4, 18.12.2026); eine Kennung nie; eine sensible Unterangabe nur mit
    // `sensibel` und, wenn einzeln freigegeben wird, nur mit Freigabe `<bereich>.<feld>.<angabe>`.
    if (_VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(d.id) >= 0 || feldKennungsRolle(d)) continue;
    if (feldIstSensibel(Object.assign({}, d, { id: feld.id + '.' + d.id }), sektorId) && (!(opt && opt.sensibel)
      || (opt.nurKennungen && !opt.nurKennungen.has(sektorId + '.' + feld.id + '.' + d.id)))) continue;
    const w = _chipFeldText(c, d.id);
    if (w) roh[d.id] = w;
  }
  const a = {};
  for (const k of Object.keys(roh)) {
    if (_VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(k) >= 0) continue;
    const t = _ausgabeAngabeText(roh[k]);
    if (t !== null) { a[k] = t; continue; }
    if (!Array.isArray(roh[k])) continue;
    const zeilen = roh[k].slice(0, _AUSGABE_ANGABE_LISTE_HOECHSTENS).map((z) => {
      const zo = {};
      for (const n of Object.keys(z || {})) { const zt = _ausgabeAngabeText(z[n]); if (zt !== null && _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(n) < 0) zo[n] = zt; }
      return zo;
    }).filter((zo) => Object.keys(zo).length);
    if (zeilen.length) a[k] = zeilen;
  }
  return Object.keys(a).length ? a : null;
}
function bereichAusgabeKontext(sektorId, opt) {
  const s = _sektorAusKatalog(sektorId);
  if (!s) return null;
  const o = Object.assign({}, opt || {}, { sprachfrei: true });
  const oText = Object.assign({}, opt || {}, { sprachfrei: false });
  const felder = {}, beschriftung = {}, listen = {};
  for (const sek of (s.sektionen || [])) for (const f of ((sek && sek.felder) || [])) {
    // Eine Kennung (Feld mit der Rolle `kennung`) geht nie in felder, beschriftung oder listen, nur über die Freigabe je Ausgabe (s. bereichAusgabe).
    if (!f || typeof f.id !== 'string' || f.typ === 'ref' || f.typ === 'refMehrfach' || feldKennungsRolle(f)) continue;
    if (f.typ === 'liste') {
      const ufs = (f.unterFelder || []).filter((u) => u && typeof u.id === 'string' && u.typ !== 'ref' && u.typ !== 'refMehrfach' && !feldKennungsRolle(u));
      if (!ufs.length) continue;
      const z = { liste: f.id, zeile: Object.fromEntries(ufs.map((u) => [u.id, u.id])) };
      const zeilen = _formatListenZeilen(sektorId, z, o);
      // Dieselben Tore, dieselbe Folge der Zeilen: die Beschriftungen liegen je Zeile neben ihren Werten.
      const texte = _formatListenZeilen(sektorId, z, Object.assign({}, oText, { _zurueck: undefined }));
      if (zeilen.length) listen[f.id] = zeilen.map((w, i) => ({ id: uuidV4(), felder: w, beschriftung: texte.length === zeilen.length ? texte[i] : {} }));
      continue;
    }
    const roh = feldRohwert(sektorId, f.id);
    if (!feldEingetragen(f, roh)) continue;
    const m = (f.codeListe || Array.isArray(roh))
      ? { feld: f.id, ziel: 'w', ausRohwert: true, transform: (r) => {
          const l = (Array.isArray(r) ? r : [r]).map((c) => (c && typeof c === 'object') ? _ausgabeChip(f, c, sektorId, o) : (c == null || c === '' ? null : String(c))).filter((x) => x != null);
          return l.length ? l : undefined;
        } }
      : { feld: f.id, ziel: 'w' };
    const aus = baueAusMapping(sektorId, [m], o);
    if (aus.w === undefined || aus.w === '') continue;
    felder[f.id] = aus.w;
    const text = baueAusMapping(sektorId, [{ feld: f.id, ziel: 'w' }], Object.assign({}, oText, { _zurueck: undefined })).w;
    if (typeof text === 'string' && text) beschriftung[f.id] = text;
  }
  if (!Object.keys(felder).length && !Object.keys(listen).length) return null;
  return { jetzt: new Date().toISOString(), dokument: { id: uuidV4() }, person: _ausgabePerson(opt), felder, beschriftung, listen };
}
function _isMissingRelease(g) { return !!g && g.grund === 'kennung-nicht-freigegeben'; }
// The reason goes to the way of the export, which says it; there is no file. `elsewhere` as in _missingReleaseText.
function _noteMissingRelease(opt, fehlend, elsewhere) {
  if (opt && Array.isArray(opt._ausgabeGruende)) {
    opt._ausgabeGruende.push(Object.assign({ grund: 'kennung-nicht-freigegeben', namen: fehlend.map((e) => e.name), fehlend }, elsewhere ? { elsewhere } : {}));
  }
  return null;
}
// The window of an export offers the details of its area. Name and date of birth are among them only in the area of the person.
function _identityElsewhere(area) { return area !== _VORSORGE_ORTE.person; }
function bereichAusgabe(kanal, opt) {
  if (!kanal || kanal.art !== 'ausgabe' || kanal.register !== 'bereich') return null;
  const kontext = bereichAusgabeKontext(kanal.bereich, opt);
  if (!kontext) return null;
  if (opt && opt.jetzt && typeof opt.jetzt.getTime === 'function' && !isNaN(opt.jetzt)) kontext.jetzt = opt.jetzt.toISOString();
  kontext.kennung = Object.fromEntries((kanal.kennungen || []).map((n) => [n, uuidV4()]));
  // The gate at the build, for every way that leads here: without the released name and date of birth no file (U2-ADR-107).
  const lacking = kanal.needsIdentity ? _identityMissing(kontext.person) : [];
  if (lacking.length) return _noteMissingRelease(opt, lacking, _identityElsewhere(kanal.bereich));
  const freigabe = ausgabeKennungFreigabe(kanal, opt);
  if (kanal.freigabePflicht && kanal.freigabe.some((e) => !freigabe[e.name])) {   // jede genannte Freigabe, sonst keine Datei
    // Der Grund geht an den Exportweg (`_ausgabeGruende`, der Zweig ohne Datei sagt ihn der Person), mit den Namen der fehlenden Freigaben.
    // Je fehlender Freigabe: die Bezeichnung der Kennungsart aus dem Rechtsraum und ob ein gültiger Wert eingetragen ist (16.12.2026).
    const angeboten = new Set(ausgabeKennungAngebote(kanal).map((a) => a.name));
    return _noteMissingRelease(opt, kanal.freigabe.filter((e) => !freigabe[e.name])
      .map((e) => ({ name: e.name, label: (rechtsraumKennungsart(e.kennung) || {}).label || '', eingetragen: angeboten.has(e.name) })));
  }
  if (Object.keys(freigabe).length) kontext.freigabe = freigabe;
  // Wahlen (18.12.2026, K8): nur ein ausdrückliches Ja dieser Ausgabe steht im Kontext; ohne Antwort gilt nein. Nie gemerkt, nie aus dem Depot.
  const wahl = {};
  for (const w of (kanal.wahlen || [])) if (opt && opt.wahlen instanceof Set && opt.wahlen.has(w.name)) wahl[w.name] = true;
  if (Object.keys(wahl).length) kontext.wahl = wahl;
  return _ausgabeAusVorlage(kanal, kontext, opt);
}
/* FREIGABE EINER KENNUNG JE AUSGABE (15.12.2026, Bau-Wort PMO mit Kennung unter fünf Bedingungen der Krypto-Rolle).
   · Ein Feld trägt eine Kennung, wenn das Template es mit der Rolle `kennung` markiert (etwa die Person selbst, die Gegenzeichnung).
     Es geht nie in felder, beschriftung oder listen.
   · Art, System und Form zur Rolle liest der Kern nur aus dem Rechtsraum-Modul ab Werk (rechtsraumKennungsart); der Kern nennt keine Art.
   · Das Format-Modul nennt je Freigabe einen Namen und eine Rolle (`ausgabe.freigabe`). Angeboten wird eine Zeile nur, wenn das Feld der
     Art eingetragen ist und der Form des Rechtsraums genügt.
   · In den Kontext kommt `freigabe.<name>` = { system, wert } nur, wenn die Person die Zeile für genau diese Ausgabe angehakt hat
     (`opt.kennungFreigabe`, eine Menge von Namen). Standardmäßig aus, nicht gemerkt: die Freigabe ist nur ein Parameter dieses einen
     Aufrufs; sie geht nicht ins Depot, nicht in den Browser-Speicher, nicht in Sicherung oder Rückgängig, und der Kern liest sie nie
     aus Depot-Daten. Sie wirkt unabhängig von `nurKennungen`: das Häkchen je Ausgabe ist selbst die ausdrückliche Wahl.
   · Mit `freigabePflicht` entsteht keine Datei, solange eine der genannten Freigaben fehlt (Grund `kennung-nicht-freigegeben`).
   Proben: tests/ausgabe-bereich.test.js [Kennung·…] */
function feldKennungsRolle(f) {
  return (f && typeof f.kennung === 'string' && _KENNUNGSART_NAME.test(f.kennung)) ? f.kennung : '';
}
/* Das Feld, das die Kennung einer Rolle trägt: das erste Feld oberster Ebene des Katalogs mit dieser Rolle. */
function _kennungsFeld(rolle) {
  for (const s of (Array.isArray(SEKTOREN) ? SEKTOREN : [])) {
    for (const sek of ((s && s.sektionen) || [])) for (const f of ((sek && sek.felder) || [])) {
      if (f && typeof f.id === 'string' && feldKennungsRolle(f) === rolle) return { sektor: s.id, feld: f.id };
    }
  }
  return null;
}
/* Die Zeilen der Freigabe für die Übersicht vor dem Export: Name, Beschriftung der Art, Wert. */
function ausgabeKennungAngebote(kanal) {
  const aus = [];
  for (const e of ((kanal && Array.isArray(kanal.freigabe)) ? kanal.freigabe : [])) {
    const art = rechtsraumKennungsart(e.kennung);
    const quelle = art && _kennungsFeld(e.kennung);
    if (!quelle) continue;
    const roh = feldRohwert(quelle.sektor, quelle.feld);
    const wert = (typeof roh === 'string') ? roh.replace(/\s+/g, '') : '';
    if (!wert || !new RegExp(art.muster).test(wert)) continue;
    aus.push({ name: e.name, kennung: e.kennung, label: art.label || art.art, system: art.system, wert });
  }
  return aus;
}
function ausgabeKennungFreigabe(kanal, opt) {
  const an = (opt && opt.kennungFreigabe instanceof Set) ? opt.kennungFreigabe : null;
  const aus = {};
  if (!an || !an.size) return aus;
  for (const z of ausgabeKennungAngebote(kanal)) if (an.has(z.name)) aus[z.name] = { system: z.system, wert: z.wert };
  return aus;
}
