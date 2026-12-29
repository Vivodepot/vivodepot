// The sheet for ONE conversation: the details of the chosen fields and only open questions to exactly this recipient. The details come from
// _datensatzAusEintraegen, the one builder of every occasion: a sensitive detail goes out only with `options.sensibel`, a withdrawn subfield never;
// the number of details held back stands in the model.
function questionSheetModel(recipient, chosen, opt) {
  const ref = recipient && typeof recipient === 'object' ? recipient.ref : '';
  const sensitive = !!(opt && opt.sensibel);
  const fields = ref ? (Array.isArray(chosen) ? chosen.map(String) : questionSheetFields(ref)) : [];
  const allowed = new Set(fields);
  const open = ref ? fragenOffen({ an: ref }).filter((f) => allowed.has(f.ziel.bereich + '.' + f.ziel.feld)) : [];
  const ds = fields.length ? _datensatzAusEintraegen(fields.map((z) => ({ kennung: z, quelle: z.split('.')[0], feld: z.split('.')[1] })),
    { id: _QUESTION_SHEET.way, titel: '' }, { sensibel: sensitive }) : null;
  return {
    recipient: frageVerweisName({ ref }),
    asOf: heuteLokal(),
    // One identifier per sheet, so that file, PDF and link name the same sheet (addendum 2026-11-30, no. 13).
    id: 'urn:uuid:' + _uuidV4(),
    details: ds ? ds.felder.map((f) => ({ field: f.kennung, label: f.label, text: f.wert })) : [],
    withheld: ds ? ds.zurueckgehalten.sensibel : 0,
    questions: open.map((f) => ({ id: f.id, question: f.frage, asked: f.gestellt, about: frageZielText(f, { sensibel: sensitive }) })),
  };
}
function _questionSheetTitle(m) { return _questionSheetText('title').replace('{name}', () => m.recipient || ''); }
function _questionSheetWithheld(m) { return m.withheld ? _questionSheetText('withheld').replace('{n}', () => String(m.withheld)) : ''; }
function questionSheetHTML(m) {
  const rows = (m.questions || []).map((f) => '<li class="question-sheet-question"><p class="question-sheet-about">' + escapeHTML(f.about)
    + '</p><p class="question-sheet-text">' + escapeHTML(f.question) + '</p><div class="question-sheet-answer" aria-label="'
    + escapeAttr(_questionSheetText('answerSpace')) + '"></div></li>').join('');
  const details = (m.details || []).map((a) => '<dt>' + escapeHTML(a.label) + '</dt><dd>' + escapeHTML(a.text) + '</dd>').join('');
  return '<section class="question-sheet"><h1>' + escapeHTML(_questionSheetTitle(m)) + '</h1><p class="question-sheet-as-of">'
    + escapeHTML(_questionSheetText('asOf').replace('{datum}', () => datumAnzeigen(m.asOf) || m.asOf || '')) + '</p>'
    + (details ? '<dl class="question-sheet-details">' + details + '</dl>' : '')
    + (m.withheld ? '<p class="question-sheet-as-of">' + escapeHTML(_questionSheetWithheld(m)) + '</p>' : '')
    + (rows ? '<ol class="question-sheet-questions">' + rows + '</ol>' : textElement('p', '', _questionSheetText('empty')))
    + '</section>';
}
/* The sheet on all three ways (machine, PDF, QR). The kernel names no format: it lays out title, details and questions neutrally and fills the
   templates of the format module (row `question-sheet` of format-angaben: `sheet` for the file, `filled` for a sheet that carries details). The PDF
   draws the same model and carries the file as attachment; the link encrypts exactly the bytes of the file.
   Probe: tests/question-sheet.test.js. */
function _questionSheetContext(m) {
  const text = (x) => String(x == null ? '' : x);
  return { id: m.id, asOf: m.asOf, title: _questionSheetTitle(m), withheld: _questionSheetWithheld(m),
    detailsTitle: _questionSheetText('detailsGroup'), questionsTitle: _questionSheetText('questionsGroup'),
    details: (m.details || []).map((a, i) => ({ nr: String(i + 1), label: a.label, text: text(a.text) })),
    // `key` is the id of the question, so that an answer finds it again; a model without an id counts through.
    questions: (m.questions || []).map((f, i) => ({ key: text(f.id || i + 1), id: f.id ? text(f.id) : '', question: f.question, about: f.about })) };
}
function _questionSheetFill(m, name) {
  const def = formatAngaben('question-sheet');
  return def[name] ? _ausgabeAusVorlage({ vorlage: def[name], teile: def.parts }, _questionSheetContext(m)) : null;
}
function questionSheetDocument(m) { return _questionSheetFill(m, 'sheet'); }
// The embedded file carries what the pages show (finding B2, 2026-11-30): with details the filled sheet, otherwise the sheet itself.
function questionSheetEmbedded(m, sheet) {
  return (m && (m.details || []).length) ? _questionSheetFill(m, 'filled') : (sheet || questionSheetDocument(m));
}
// Reads an own sheet again (the sheet, or a filled one without an answer to a question); otherwise null. What an own sheet looks like stands in the module.
function _ownQuestionSheetRead(t) {
  const { own } = formatAngaben('question-sheet');
  const o = own ? _jsonParse(String(t == null ? '' : t)) : null;
  if (!o || typeof o !== 'object' || !own.types.includes(o[own.typeKey])) return null;
  if (!Array.isArray(o.item) || !o.item.length) return null;
  if (!o.item.every((it) => it && typeof it === 'object' && own.groups.includes(it.linkId))) return null;
  const qs = o.item.find((it) => it.linkId === own.questions);
  if (qs && !(Array.isArray(qs.item) && qs.item.every((x) => x && typeof x.linkId === 'string' && x.linkId.startsWith(own.questionPrefix)))) return null;
  const read = _questionAnswers(t);
  return !read || read.answers.length ? null : o;   // answered: the way of the answers; without the reader nobody can tell
}
function _ownQuestionSheetImport(k) {
  return _eigeneAusgabeAblegen(k, _eigeneAusgabeArt(k), formatAngaben('question-sheet').mime, '.json');
}
function questionSheetPdfModel(m) {
  const title = _questionSheetTitle(m);
  const sections = [];
  if ((m.details || []).length) sections.push({ titel: _questionSheetText('detailsGroup'), zeilen: m.details.map((a) => ({ label: a.label, wert: String(a.text == null ? '' : a.text) })) });
  if ((m.questions || []).length) sections.push({ titel: _questionSheetText('questionsGroup'), zeilen: m.questions.map((f) => ({ label: f.about || '', wert: f.question })) });
  return { titel: title, untertitel: _questionSheetText('asOf').replace('{datum}', () => datumAnzeigen(m.asOf) || m.asOf || ''),
    bereiche: [{ id: _QUESTION_SHEET.way, titel: title, leer: sections.length === 0, sektionen: sections }] };
}
function questionSheetPdf(m, fileBase, sheet, opt) {
  if (opt && opt._auswahl) return Promise.resolve(mitAuswahl(opt._auswahl, () => questionSheetPdf(m, fileBase, sheet, Object.assign({}, opt, { _auswahl: undefined }))));
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info');
    return Promise.resolve('kein-jspdf');
  }
  const model = questionSheetPdfModel(m);
  const meta = vollDepotPdfMeta(opt && opt.anker);
  meta.anlass = model.titel;
  if (m.withheld) meta.zurueckgehaltenAnzahl = m.withheld;
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: String(model.titel || _markeName()) });
  _pdfSchriftPruefungInstallieren(doc);
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, with an embedded file PDF/A-3b
  const embedded = questionSheetEmbedded(m, sheet);   // one object for QR and attachment: the QR carries exactly the embedded file
  model.qr = pdfDateiQr(embedded, fileBase + '.json');   // the same call as on the situation sheet
  drawFlowSheet(doc, 'depot', model, meta);
  pdfDatenfassungEinbetten(doc, embedded, fileBase + '.json');
  vereinbarungPdfAnhang(doc);
  return new Promise((done) => _pdfSchriftDeckungPruefenUndFortfahren(doc, () => {
    pdfAusgabeBlob(doc, opt && opt.zweck).then((blob) => (blob ? dateiAusgeben(blob, fileBase + '.pdf', 'application/pdf') : 'abgebrochen')).then(done, () => done(null));
  }));
}
function questionSheetHandOut(m, vb, selection) {
  const sheet = questionSheetDocument(m), { mime } = formatAngaben('question-sheet');
  const blob = new Blob([JSON.stringify(sheet, null, 2)], { type: mime });
  const fileBase = _dateiNamePraefix() + '_' + _dateinameWort(_QUESTION_SHEET.fileName);
  const fileName = fileBase + '.json';
  const title = _questionSheetTitle(m);
  const prefill = { empfaenger: m.recipient, umfang: _questionSheetText('scope') };
  const ask = (outputs) => _nachAuszugNachfragen(_QUESTION_SHEET.way, outputs, vb, prefill);
  const json = () => dateiAusgeben(blob, fileName, mime);
  // The question comes after the choice of the PDF: the file names nobody who acts for the person.
  const pdf = () => new Promise((done) => mitVertretungsFrage((anker) => questionSheetPdf(m, fileBase, sheet, { _auswahl: selection, anker }).then(done, () => done(null))));
  const link = LINK_SENDEN_FUER_AUSZUEGE ? () => flowLinkSenden((o) => _calledFormat('keyedLink', 'from-file')(blob, Object.assign({ mime }, o)), title,
    { nachfrage: { weg: _QUESTION_SHEET.way, vorbelegung: prefill } }) : undefined;
  return _ausgabeWegWaehlen(title, fileName, () => ask(imVorfuehrung() ? [json(), pdf()] : [json()]), link, undefined, () => ask([pdf()]));
}
// E2 D3 — Institutions-Eingabemaske (analog Personen-Register-Editor): `art` entfällt aus der
// Maske, wenn der Ref-Kontext sie schon vorgibt (z. B. pflegedienst_kontakt setzt art:'pflegedienst'
// programmatisch) — dann bleibt das bestehende Verhalten unverändert. Ohne vorgegebene Art wählt
// die Bürgerin selbst aus den Institutions-Arten. `email`/`anmerkung` sind erfassbar, gehen aber laut
// D0-Verweis-Export-Regel nicht mit (Datenschutz-Zuschnitt lebt in der Export-Regel, nicht hier).
/* ── FRAGEN AM EINTRAG: die Oberfläche (U2-ADR-523) ───────────────────────────────────────────────────────────────────
   Am Zielfeld ein Knopf „Fragen“ (mit „· N offen“, solange Fragen offen sind). Er öffnet den Dialog des Felds: offene,
   beantwortete und verwaiste Fragen, je Frage „Antwort eintragen“ als Aufklapper, unten eine neue Frage und je Adressat mit
   offenen Fragen der Weg zum Blatt für das Gespräch. Keine Hinweissätze: Etiketten, Aufklapper, Knöpfe.
   Wächter: tests/eintrag-fragen.test.js ([Fragen·Oberfläche]). */
function frageZeileHTML(sektorId, feldId) {
  if (!data || !QUESTION_TARGETS.includes(sektorId + '.' + feldId)) return '';
  const n = fragenOffen({ bereich: sektorId, feld: feldId }).length;
  const text = n ? STRINGS.fragenKnopfOffen.replace('{n}', () => String(n)) : STRINGS.fragenKnopf;
  return '<div class="feld-fragen"><button type="button" class="btn btn-sek btn-klein feld-fragen-knopf" data-fragen-sektor="' + escapeAttr(sektorId)
    + '" data-fragen-feld="' + escapeAttr(feldId) + '">' + escapeHTML(text) + '</button></div>';
}
// Menschen und Stellen des Depots als Auswahl; vorbelegt mit `gewaehlt`.
function _frageAdressatOptionenHTML(gewaehlt) {
  const opt = (id, name) => '<option value="' + escapeAttr(id) + '">' + escapeHTML(name) + '</option>';   // vorbelegt wird beim Verdrahten (select.value)
  const inst = (data.institutionen || []).filter((i) => i && i.id && i.name).map((i) => opt(i.id, i.name + (i.art ? ' (' + (institutionsArtLabel(i.art) || i.art) + ')' : '')));
  const menschen = (data.menschen || []).filter((m) => m && m.id && m.name).map((m) => opt(m.id, m.name));
  return (inst.length ? '<optgroup label="' + escapeAttr(STRINGS.fragenGruppeStellen) + '">' + inst.join('') + '</optgroup>' : '')
    + (menschen.length ? '<optgroup label="' + escapeAttr(STRINGS.fragenGruppeMenschen) + '">' + menschen.join('') + '</optgroup>' : '');
}
function _fragenDialogHTML(sektorId, feldId) {
  const def = _feldDef(sektorId, feldId);
  const alle = (data.fragen || []).filter((f) => f && f.ziel && f.ziel.bereich === sektorId && f.ziel.feld === feldId);
  const verwaist = new Set(fragenVerwaist().map((f) => f.id));
  const heute = heuteLokal();
  const zeile = (f) => {
    const offen = !(typeof f.antwort === 'string' && f.antwort.trim());
    const etikett = verwaist.has(f.id) ? STRINGS.frageEintragEntfernt : (offen ? STRINGS.fragenEtikettOffen : STRINGS.fragenEtikettBeantwortet);
    const worum = f.ziel.eintragId ? uiPath(_questionTargetParts(f, { sensibel: true }).slice(2)) : '';   // eigener Schirm der Person
    let h = '<li class="frage-zeile" data-frage-offen="' + escapeAttr(offen ? 'ja' : 'nein') + '" data-frage-id="' + escapeAttr(f.id) + '">'
      + '<span class="chip frage-etikett">' + escapeHTML(etikett) + '</span> '
      + (worum ? '<span class="frage-worum">' + escapeHTML(worum) + '</span> ' : '')
      + '<p class="frage-text">' + escapeHTML(f.frage) + '</p>'
      + '<p class="frage-meta">' + escapeHTML(frageVerweisName(f.an)) + ' · ' + escapeHTML(f.gestellt) + '</p>';
    if (!offen) {
      h += '<p class="frage-antwort">' + escapeHTML(f.antwort) + '</p><p class="frage-meta">' + escapeHTML(frageVerweisName(f.antwortVon)) + ' · '
        + escapeHTML(f.antwortAm || '') + '</p>';
    } else {
      h += '<details class="frage-antwort-form"><summary>' + escapeHTML(STRINGS.fragenAntwortEintragen) + '</summary>'
        + '<label>' + escapeHTML(STRINGS.fragenFeldAntwort) + '<textarea data-frage-antwort></textarea></label>'
        + '<label>' + escapeHTML(STRINGS.fragenFeldAntwortVon) + '<select data-frage-antwort-von>' + _frageAdressatOptionenHTML(f.an && f.an.ref) + '</select></label>'
        // Das Antwortdatum in drei Feldern wie jedes Datum (Zielbild S4); gelesen wird das versteckte ISO-Feld.
        + '<div class="frage-antwort-am"><span>' + escapeHTML(STRINGS.fragenFeldAntwortAm) + '</span>'
        + _datumDreifeldHTML('data-frage-antwort-am="1"', ' aria-label="' + escapeAttr(STRINGS.fragenFeldAntwortAm) + '"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumHeuteIso(), heute, false) + '</div>'
        + '<button type="button" class="btn" data-frage-antwort-speichern>' + escapeHTML(STRINGS.btnSpeichern) + '</button></details>';
    }
    h += '<button type="button" class="btn-text" data-frage-entfernen>' + escapeHTML(STRINGS.fragenEntfernen) + '</button></li>';
    return h;
  };
  const sortiert = alle.slice().sort((a, b) => (a.antwort ? 1 : 0) - (b.antwort ? 1 : 0));
  let h = sortiert.length ? '<ol class="fragen-liste">' + sortiert.map(zeile).join('') + '</ol>' : '';
  // Blätter: je Adressat mit offenen Fragen in diesem Feld ein Knopf.
  const adressaten = [...new Set(alle.filter((f) => !f.antwort && f.an).map((f) => f.an.ref))];
  if (adressaten.length) {
    h += '<div class="fragen-blaetter">' + adressaten.map((ref) => '<button type="button" class="btn btn-sek" data-frage-blatt="' + escapeAttr(ref) + '">'
      + escapeHTML(STRINGS.fragenBlattFuer.replace('{name}', () => frageVerweisName({ ref }))) + '</button>').join(' ') + '</div>';
  }
  // Neue Frage.
  const liste = data.sektoren && data.sektoren[sektorId] && data.sektoren[sektorId][feldId];
  const eintraege = (def && def.typ === 'liste' && Array.isArray(liste)) ? liste.filter((e) => e && e.id) : [];
  const adressatOpt = _frageAdressatOptionenHTML('') || _auswahlPlatzhalterHTML(true);   // without any recipient the placeholder is shown
  h += '<fieldset class="frage-neu"><legend>' + escapeHTML(STRINGS.fragenNeu) + '</legend>'
    + (eintraege.length ? '<label>' + escapeHTML(STRINGS.fragenFeldEintrag) + '<select data-frage-neu-eintrag>'
      + eintraege.map((e) => '<option value="' + escapeAttr(e.id) + '">' + escapeHTML(listenEintragZusammenfassung(def, e) || '…') + '</option>').join('')
      + '</select></label>' : '')
    + '<label>' + escapeHTML(STRINGS.fragenFeldFrage) + '<textarea data-frage-neu-text></textarea></label>'
    + '<label>' + escapeHTML(STRINGS.fragenFeldAn) + (adressatOpt ? '<select data-frage-neu-an>' + adressatOpt + '</select>' : '') + '</label>'
    + '<button type="button" class="btn-text" data-frage-neue-stelle>' + escapeHTML(STRINGS.fragenNeueStelle) + '</button>'
    + '</fieldset>';
  return h;
}
// ui.modal has ONE host, so every reopening draws the dialog empty. What is typed but not yet taken over (the new question and started
// answers) is therefore read before and written back after (test: tests/eintrag-fragen.test.js).
const _QUESTION_FIELDS = Object.freeze({ text: '[data-frage-neu-text]', an: '[data-frage-neu-an]', eintrag: '[data-frage-neu-eintrag]' });
function _questionBox() {
  const box = typeof document !== 'undefined' && document.getElementById('modal-inhalt');
  return box && box.querySelectorAll ? box : null;
}
// The questions shown; `antwort` and `controls` only where the answer is still open.
function _questionRows(box) {
  return Array.from(box.querySelectorAll('[data-frage-id]')).map((li) => {
    const antwort = li.querySelector('[data-frage-antwort]');
    const form = antwort && antwort.closest('details');
    return { li, id: li.getAttribute('data-frage-id'), antwort, form, controls: form ? Array.from(form.querySelectorAll('input,select,textarea')) : [] };
  });
}
function _questionDraftRead() {
  const box = _questionBox();
  const draft = { antworten: {} };
  if (!box) return draft;
  for (const k of Object.keys(_QUESTION_FIELDS)) draft[k] = (box.querySelector(_QUESTION_FIELDS[k]) || {}).value;
  for (const r of _questionRows(box)) if (r.form) draft.antworten[r.id] = { offen: !!r.form.open, text: !!r.antwort.value.trim(), werte: r.controls.map((el) => el.value) };
  return draft;
}
function _questionDraftWrite(draft) {
  const box = _questionBox();
  if (!draft || !box) return;
  for (const k of Object.keys(_QUESTION_FIELDS)) {
    const el = draft[k] ? box.querySelector(_QUESTION_FIELDS[k]) : null;
    if (!el) continue;
    // An id the select no longer offers would empty the field: the preset stays then.
    const vorher = el.value;
    el.value = draft[k];
    if (el.value !== draft[k]) el.value = vorher;
  }
  let angefangen = !!draft.text;
  for (const r of _questionRows(box)) {
    const a = draft.antworten[r.id];
    // A form folded up again still carries a started answer; it stays folded up.
    if (!r.form || !a || !(a.offen || a.text)) continue;
    r.form.open = a.offen;
    r.controls.forEach((el, i) => { if (i < a.werte.length) el.value = a.werte[i]; });
    if (a.text) angefangen = true;
  }
  // What is written back counts as input: closing then asks before discarding it, as with typed text.
  if (angefangen && box.oninput) box.oninput();
}
function flowFragenDialog(sektorId, feldId, entwurf) {
  if (!data || !QUESTION_TARGETS.includes(sektorId + '.' + feldId)) return;
  const def = _feldDef(sektorId, feldId);
  const neuOeffnen = (rest) => { flowFragenDialog(sektorId, feldId, rest); try { renderContent(); } catch (_) {} };
  ui.modal({
    titel: STRINGS.fragenDialogTitel.replace('{feld}', () => anzeigeName(def && def.label, STRINGS.anzeigeSammelFeld)),
    koerperHTML: _fragenDialogHTML(sektorId, feldId),
    primaerLabel: STRINGS.fragenHinzufuegen,
    onPrimaer: () => {
      const box = _questionBox();
      const draft = _questionDraftRead();
      const text = (draft.text || '').trim();
      const an = draft.an;
      // The dialog stays open while something is missing; the first empty field is named.
      const fehlt = [[_QUESTION_FIELDS.text, text], [_QUESTION_FIELDS.an, an]].map(([sel, w]) => {
        const el = box && box.querySelector(sel);
        feldFehlerLoesen(el);
        return w ? null : el;
      }).find(Boolean);
      if (fehlt) { feldFehlerSetzen(fehlt, STRINGS.feldFehlerPflicht); if (fehlt.focus) fehlt.focus(); return; }
      if (!text || !an) return;
      const ziel = { bereich: sektorId, feld: feldId };
      if (draft.eintrag) ziel.eintragId = draft.eintrag;
      try { frageAnlegen({ ziel, frage: text, an: { ref: an }, gestellt: heuteLokal() }); }
      catch (_) { ui.toast(STRINGS.fragenFehler, 'fehler'); return; }
      neuOeffnen(Object.assign(draft, { text: '' }));
    },
  });
  _fragenDialogVerdrahten(sektorId, feldId, neuOeffnen);
  _questionDraftWrite(entwurf);
}
function _fragenDialogVerdrahten(sektorId, feldId, neuOeffnen) {
  const box = _questionBox();
  if (!box) return;
  _questionRows(box).forEach(({ li, id, antwort }) => {
    const von = li.querySelector('[data-frage-antwort-von]');
    const fr = (data.fragen || []).find((x) => x && x.id === id);
    if (von && fr && fr.an && fr.an.ref) von.value = fr.an.ref;   // die Antwort kommt meist vom Adressaten
    const sp = li.querySelector('[data-frage-antwort-speichern]');
    if (sp) sp.onclick = () => {
      try {
        frageBeantworten(id, { antwort: antwort.value, antwortVon: { ref: li.querySelector('[data-frage-antwort-von]').value },
          antwortAm: li.querySelector('[data-frage-antwort-am]').value });
      } catch (_) { ui.toast(STRINGS.fragenFehler, 'fehler'); return; }
      neuOeffnen(_questionDraftRead());   // the question just answered has no form any more
    };
    const ent = li.querySelector('[data-frage-entfernen]');
    if (ent) ent.onclick = () => { const e = _questionDraftRead(); frageEntfernen(id); neuOeffnen(e); };
  });
  box.querySelectorAll('[data-frage-blatt]').forEach((b) => { b.onclick = () => openQuestionSheet({ ref: b.getAttribute('data-frage-blatt') }); });
  const ns = box.querySelector('[data-frage-neue-stelle]');
  if (ns) ns.onclick = () => {
    const e = _questionDraftRead();
    // Created: the new contact is selected at once. Cancelled: the dialog is back as it was.
    flowRefNeueEntitaet({ entitaet: 'institution' }, (id) => flowFragenDialog(sektorId, feldId, Object.assign(e, { an: id })),
      () => flowFragenDialog(sektorId, feldId, e));
  };
}
// Das Blatt für EIN Gespräch: Depot-Inhalt an eine Stelle, darum eine Weitergabe (Einordnung der Ausgabewege, Wort 06.11.2026).
// Die Angaben des Ausschnitts gehen durch die Übersicht vor dem Senden (U2-ADR-024): eine sensible Angabe wie die laufende
// Medikation steht dort unangekreuzt und kommt nur aufs Blatt, wenn die Person sie für dieses Blatt ankreuzt.
function openQuestionSheet(recipient) {
  const ref = recipient && typeof recipient === 'object' ? recipient.ref : '';
  const fields = ref ? questionSheetFields(ref) : [];
  const way = _QUESTION_SHEET.way;
  const build = (exportOpt) => {
    const model = questionSheetModel(recipient, fields, exportOpt);   // built inside the window of the choice
    return mitVereinbarung(way, (vb) => {
      renderBlattOverlay(_questionSheetText('hint'), _questionSheetText('print'), questionSheetHTML(model), () => {
        try { window.print(); } catch (_) { return; }
        _nachWeitergabeNachfragen(way, 'druck', vb, { empfaenger: model.recipient, umfang: _questionSheetText('scope') });
      }, () => questionSheetHandOut(model, vb, exportOpt && exportOpt._auswahl));
    });
  };
  if (!fields.length) return build({});
  flowExportUebersicht({ kennungen: fields, titel: _questionSheetTitle({ recipient: frageVerweisName({ ref }) }), aufFortfahren: build });
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', (e) => {
    const k = e.target && e.target.closest && e.target.closest('[data-fragen-sektor]');
    if (!k) return;
    e.preventDefault();
    flowFragenDialog(k.getAttribute('data-fragen-sektor'), k.getAttribute('data-fragen-feld'));
  });
}
function _institutionFelder(vorgegebenesArt) {
  const unterFelder = [
    { id: 'name', typ: 'text' },
  ];
  if (!vorgegebenesArt) {
    unterFelder.push({ id: 'art', typ: 'auswahl',
      // U2-ADR-142: die zwoelf eingebauten PLUS die aus geprueften Modulen angemeldeten.
      // Das war die EINZIGE Stelle, die eine geschlossene Menge voraussetzte (Zug 0a).
      optionen: institutionsArtenAlle() });
  }
  unterFelder.push(
    { id: 'tel',       typ: 'text', eingabeTyp: 'tel'   },
    { id: 'adresse',   typ: 'text' },
    { id: 'email',     typ: 'text', eingabeTyp: 'email' },
    { id: 'anmerkung', typ: 'text' },
  );
  /* Aus dem Satz gefuellt, aber OHNE Pflicht-Meldung: diese Funktion laeuft bei jedem
     Aufruf neu, und ein Fehlstellen-Eintrag je Aufruf liesse die Liste unbegrenzt
     wachsen. Zurueckzunehmen ist hier nichts — der Baum ist bei jedem Aufruf frisch. */
  return _textsatzFeldFuellen({ id: 'institution-eintrag', typ: 'liste', unterFelder },
    'institutionsFeld', _TEXTSATZ_FUELLEN_STILL);
}
function institutionenVorschlag(art) {
  const liste = (data && Array.isArray(data.institutionen) ? data.institutionen : []);
  if (!art) return liste.map(i => ({ id: i.id, name: i.name }));
  const arten = Array.isArray(art) ? art : [art];
  return liste.filter(i => i.art && arten.includes(i.art)).map(i => ({ id: i.id, name: i.name }));
}
// Generischer Dispatcher — wählt nach Entitätstyp den passenden Lookup. `typ` ist 'person',
// 'institution' oder 'mappe' (U2-ADR-013). Weitere Entitätstypen hängen sich hier ein.
function entitaetAnzeige(refObj, typ, voll) {
  if (typ === 'institution') return institutionName(refObj);
  if (typ === 'mappe') return mappeName(refObj);
  if (_ROW_REFERENCE_KINDS.includes(typ)) return rowReferenceText(refObj, typ, voll);
  return personName(refObj, voll);
}

/* ── E2 D0 — Verweis-Export-Regel (15.07.2026, D0-Matrix) ────────────────────────────────────
   Ein Verweis (ref/refMehrfach auf Person oder Institution) verschwindet heute an der Sektor-
   Grenze bis auf den bloßen Namen (personName/institutionName geben NUR den Namen zurück — Muster
   A). Diese Regel baut die Mitnahme neu, mit Zuschnitt pro Zweck: pro Verweis gehen NUR die Felder
   mit, die für den jeweiligen Zweck als „ja" markiert sind — nie mehr.

   Zwei Quellen (D0-Auftrag): 1) Felder aus dem Personen-/Institutions-Register (hier), 2) zeilen-
   gebundene Felder des koppelnden Sektor-Eintrags (`fach`/`stelle` — als `kontextWert` übergeben,
   vom Aufrufer aus dem SELBEN Listen-Eintrag gelesen, s. `_verweisListenEintragZusammenfassung`).

   GENERATORAGNOSTISCH: diese Funktion kennt weder docx noch FHIR noch vCard — sie nimmt einen
   aufgelösten Register-Eintrag entgegen und liefert ein reines Datenobjekt zurück. Genau deshalb
   ist sie die eine Stelle, an der spätere Generatoren (FHIR/Finanzen/Bildung, eigener Nachzug)
   andocken, ohne diese Regel neu zu schreiben.

   Datenschutz-Begründung (fest verankert, D0-Matrix): `beziehung` geht NIE mit — die Rolle wird
   über den Verweis-Kontext (Feldname/Zweck) transportiert, `beziehung` ist reine Bürger-Notiz und
   kann Sensibles enthalten (z. B. eine Diagnose-artige Angabe). Geburtsdatum/-jahr/-ort gehen NIE
   mit — sie beschreiben die VERWIESENE Person, nicht die Inhaberin, und ein Bereichs-Export handelt
   von der Inhaberin. `email`/`aufgabe`/`anmerkung`/`id` gehen NIE mit (reine Bürger-Notizen bzw.
   technisch). Das gilt NUR für diesen Verweis-Export — der Register-Gesamtexport der „Meine
   Menschen"-Liste (vCard, U2-ADR-022) bleibt davon unberührt: dort exportiert die Bürgerin ihre
   eigene Kontaktliste, nicht einen Verweis aus fremdem Sektor-Kontext (zwei verschiedene Dinge,
   Stufe-1-Befund E2-Bauauftrag 15.07.). */
/* U2-ADR-117 — `institution` GEHT NICHT MIT, und das ist eine Entscheidung, kein Nebeneffekt.
   Die Filterschleife unten läuft über die MATRIX-Schlüssel; ein neues Register-Feld fiele hier
   ohnehin still heraus. Genau deshalb steht der Grund hier und eine Prüfung pinnt ihn fest:

   Ein `institution`-Wert ist `{ref: <uuid>}` — technisch, wie `id`, das aus demselben Grund nie
   mitgeht. Ihn roh mitzugeben hiesse, eine UUID an ein fremdes System zu schicken, die dort
   nichts bedeutet. Ihn AUFZULÖSEN hiesse, eine zweite Entität durch eine Matrix zu schleusen,
   die für flache Felder gebaut ist — die verschachtelte Form (Practitioner → Organization) ist
   ein eigener Zug mit eigener Datenschutz-Abwägung, nicht ein Nachtrag hier. Ein halb gebautes
   Verschachteln wäre schlechter als keines.

   Für die Bürgerin geht dabei nichts verloren: der Verweis ist ein Ordnungsmittel IHRES Registers
   („damit die Nummer nicht beim Durchtelefonieren verlorengeht"), und der vCard-Gesamtexport der
   „Meine Menschen"-Liste ist von dieser Matrix ohnehin unberührt (s. Absatz oben). */
/* Welche Felder je Zweck mitgehen, nennt das Listen-Modul; mehr als diese vier kann es nicht freigeben. */
const _VERWEIS_FELDER = Object.freeze(['name', 'art', 'tel', 'adresse']);
/* VERWEIS-ZWECKE-KERN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (verweisZwecke) */
const VERWEIS_ZWECKE = Object.freeze({
});
