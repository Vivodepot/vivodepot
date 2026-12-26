'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   studio-register.js — Bereiche, Feldkatalog, Sprachen, Rechtsräume und Prüfmodule des Studios kommen aus Modulen
   ───────────────────────────────────────────────────────────────────────────────────────────────
   In vivodepot-studio.html steht die Region STUDIO-REGISTER leer. Drei öffentliche Dateien im Ordner tools/ füllen sie:

     studio-register-modul.json        modulTyp studioRegister, ERZEUGT. Jeder Erzeuger schreibt nur seine Schlüssel (TEILE).
     studio-register-grund-modul.json  modulTyp studioRegisterGrund, von Hand gepflegt: Bereich ohne Angabe, Zeiger der
                                       Angehörigen-Blätter, Spalten und Wörter der Textdatei, Kachel je Modulart, Listen im Markup (ROWS).
     studio-rechtstexte-modul.json     modulTyp studioRechtstexte, von Hand gepflegt: Rechtstexte und Zustimmungen beim Einreichen
                                       (legalTextsRead).

   Was nur ein Rechtsraum verlangt (`legalFields`, etwa die Steuernummer), steht in dessen Studio-Modul (rechtsraum-<name>-studio-modul.json).

   tools/lib/studio-fertigen.js ruft registerEinsetzen beim Bau auf und rechnet danach die CSP nach. Ein neues Bereichs-Template,
   eine neue Sprache oder ein neuer Rechtsraum ändert die Registerdatei, nie das Studio.

   Regeln:
   - Fehlt zu einer leeren Region eine der beiden Dateien, ein Schlüssel oder ein genanntes Prüfmodul, bricht der Schritt ab.
   - Ein Studio ohne die Region (ältere Fassung) oder mit gefüllter Region geht unverändert durch.
   - `ordner` ist der Ordner tools/ DESSELBEN Stands wie die Quelldatei; ohne Angabe der dieses Baums.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { ersatzPfad } = require('./vorlage-aufloesen.js');
const { wurzelIstOeffentlich } = require('./wurzel-kopfzeile.js');

const ORDNER = path.join(__dirname, '..');
const DATEI = 'studio-register-modul.json';
const GRUND_DATEI = 'studio-register-grund-modul.json';
const LEGAL_FILE = 'studio-rechtstexte-modul.json';
const PFAD = path.join(ORDNER, DATEI);
const BEGIN = '/* STUDIO-REGISTER:BEGIN — eingesetzt von tools/lib/studio-fertigen.js aus den Registermodulen des Studios; in der Quelldatei leer */';
const ENDE = '/* STUDIO-REGISTER:END */';
const LEER = 'const STUDIO_REGISTER = Object.freeze({});';

/* Die Schlüssel der Registerdatei in ihrer Reihenfolge, je mit dem Erzeuger, der sie schreibt. */
const TEILE = Object.freeze({
  bereiche: 'Bereiche', bereichAltNamen: 'Bereiche', sprachKennung: 'Bereiche', quellSprache: 'Bereiche', situationTitel: 'Bereiche',
  feldkatalog: 'Feldkatalog',
  rechtsraeume: 'Rechtsräume', rechtsraumTypen: 'Rechtsräume',
  rechtsraumBekannt: 'Rechtsraumregister',
  pruefFormate: 'Format-Prüfer', pruefFelder: 'Format-Prüfer', pruefOriginals: 'Format-Prüfer', rechtsraumAlias: 'Format-Prüfer', sprachRahmen: 'Format-Prüfer', institutionsArten: 'Format-Prüfer', pidSonderwerte: 'Format-Prüfer', addressParts: 'Format-Prüfer', einlassErscheinungsbild: 'Format-Prüfer', sheetStudio: 'Format-Prüfer',
  pruefmodule: 'FHIR-Prüfer',
  torwaechterRowReferences: 'Torwächter', torwaechterCodesysteme: 'Torwächter', torwaechterAliasUris: 'Torwächter', torwaechterSituationen: 'Torwächter', reservedAssistants: 'Torwächter',
});
const JURISDICTION = /^rechtsraum-[a-z0-9-]+-studio-modul\.json$/;
const GRUND_FELDER = Object.freeze(['standardBereich', 'blattZeiger', 'csvTextspalten', 'modulKacheln', 'checkedIds', 'outputCheck', 'preCheckDetails', 'requestValidDays',
  'officeKinds', 'addressFields', 'legalFields', 'labelLanguages', 'moduleReaders', 'glossary', 'footerTexts', 'footerLinks', 'sourceModules', 'csvColumns', 'csvWords']);
const HINWEIS = 'ERZEUGT aus Kern und Modulen, nicht von Hand bearbeiten. Bereichs- und Feldbeschriftungen stehen unter LicenseRef-Vivodepot-Vorlagen.';

/* Eine Zeile je Eintrag: so bleibt der Diff einer neuen Angabe eine Zeile. */
function _teilText(wert) {
  if (Array.isArray(wert)) return wert.length ? '[\n' + wert.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n ]' : '[]';
  if (wert && typeof wert === 'object') {
    const k = Object.keys(wert);
    return k.length ? '{\n' + k.map((s) => '  ' + JSON.stringify(s) + ': ' + JSON.stringify(wert[s])).join(',\n') + '\n }' : '{}';
  }
  return JSON.stringify(wert);
}
function registerText(teile) {
  const zeilen = [' "modulTyp": "studioRegister"', ' "moduleVersion": 1', ' "hinweis": ' + JSON.stringify(HINWEIS)];
  for (const k of Object.keys(TEILE)) if (teile[k] !== undefined) zeilen.push(' ' + JSON.stringify(k) + ': ' + _teilText(teile[k]));
  return '{\n' + zeilen.join(',\n') + '\n}\n';
}

/* The lists in the markup of the studio (kinds of office, languages of a label, readers of a format module, address, legal details, glossary, links of the footer, source modules of a
   translation) come from modules. The source carries one place per list, `<!-- STUDIO-MARKUP:<name> -->` on a line of its own; the build writes the
   rows there, before it computes the CSP. An empty list writes no rows; a place whose data is missing stays, and a studio that goes out is not built
   with one (studio-fertigen.js).
   The data: tools/studio-register-grund-modul.json (checked below).
   Probe: tests/studio-register-aus-modulen.test.js. */
const PLACE = /^([ \t]*)<!-- STUDIO-MARKUP:([A-Za-z]+) -->\n/gm;
const _attr = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const _text = (id) => 'data-t="' + _attr(id) + '"';

const _forms = (f, prefix) => (f.forms ? ' list="' + prefix + _attr(f.id) + '-liste" autocomplete="off"' : '') + (f.maxLength ? ' maxlength="' + _attr(f.maxLength) + '"' : '');

const ROWS = Object.freeze({
  officeKinds: (list) => list.map((k) => '<button type="button" class="as-chip" data-art="' + _attr(k.id) + '" aria-pressed="false" ' + _text(k.text) + '></button>'),
  addressStart: (list) => list.flatMap((f) => ['<div' + (f.wide ? ' class="as-breit"' : '') + '><label class="as-feld" for="as-' + _attr(f.id) + '"><span' + (f.required ? ' class="muss"' : '') + ' ' + _text(f.text) + '></span></label>',
    '  <input type="text" id="as-' + _attr(f.id) + '" class="as-eingabe"' + (f.required ? ' aria-required="true"' : '') + (f.jurisdiction ? ' list="as-land-liste"' : '') + ' autocomplete="' + _attr(f.autocomplete) + '">'
      + (f.jurisdiction ? '<datalist id="as-land-liste"></datalist>' : '</div>'),
    ...(f.jurisdiction ? ['  <div class="as-chips as-land-vorschlag" id="as-land-vorschlag" hidden><button type="button" class="as-chip" id="as-land-chip"></button></div></div>'] : [])]),
  addressMaster: (list) => list.flatMap((f) => ['<div' + (f.wide ? ' class="voll"' : '') + '>', '  <label for="sd-' + _attr(f.id) + '"' + (f.required ? ' class="muss"' : '') + ' ' + _text(f.text) + '></label>',
    '  <input type="text" id="sd-' + _attr(f.id) + '"' + (f.required ? ' aria-required="true"' : '') + ' autocomplete="' + _attr(f.autocomplete) + '">', '</div>']),
  legalStart: (list) => list.filter((f) => f.start).flatMap((f) => ['<div class="as-breit"><label class="as-feld" for="as-' + _attr(f.id) + '"><span ' + _text(f.text) + '></span></label>',
    '  <input type="text" id="as-' + _attr(f.id) + '" class="as-eingabe"' + _forms(f, 'as-') + '>' + (f.forms ? '<datalist id="as-' + _attr(f.id) + '-liste"></datalist>' : '') + '</div>']),
  legalMaster: (list) => list.filter((f) => f.required).flatMap((f) => ['<div class="voll">', '  <label for="sd-' + _attr(f.id) + '" class="muss" ' + _text(f.text) + '></label>',
    '  <input type="text" id="sd-' + _attr(f.id) + '" aria-required="true"' + _forms(f, 'sd-') + '>', ...(f.forms ? ['  <datalist id="sd-' + _attr(f.id) + '-liste"></datalist>'] : []), '</div>']),
  legalMore: (list) => list.filter((f) => !f.required).flatMap((f) => ['<div>', '  <label for="sd-' + _attr(f.id) + '"' + (f.plainText
    ? '><span class="nur-fach" ' + _text(f.text) + '></span><span class="nur-einfach" ' + _text(f.plainText) + '></span></label>' : ' ' + _text(f.text) + '></label>'),
    '  <input type="text" id="sd-' + _attr(f.id) + '"' + _forms(f, 'sd-') + '>', ...(f.forms ? ['  <datalist id="sd-' + _attr(f.id) + '-liste"></datalist>'] : []), '</div>']),
  labelLanguages: (list) => list.flatMap((l) => ['<label class="voll"><span ' + _text(l.text) + '></span>',
    '  <input type="text" id="kv-label-' + _attr(l.language) + '" data-t-ph="' + _attr(l.sample) + '">', '</label>']),
  moduleReaders: (list) => list.map((r) => '<option value="' + _attr(r.id) + '" ' + _text(r.text) + '></option>'),
  glossary: (list) => list.map((g) => { const c = g.expertOnly ? ' class="nur-fach"' : ''; return '<dt' + c + ' ' + _text(g.term) + '></dt><dd' + c + ' ' + _text(g.text) + '></dd>'; }),
  footerTexts: (list) => list.map((l) => '<button type="button" class="link-knopf" data-recht="' + _attr(l.id) + '" ' + _text(l.text) + '></button>'),
  footerLinks: (list) => list.map((l) => '<a class="link-knopf" id="fuss-' + _attr(l.id) + '" href="#" data-marke-href="' + _attr(l.brand) + '" target="_blank" rel="noopener noreferrer"><span ' + _text(l.text)
    + '></span> <span data-glyph="external"></span></a>'),
  sourceModules: (list) => (list.length ? ['<p class="hint"><span data-t="studio:dieAusgangsmoduleLiegenVeroeffentlicht.text"></span>',
    ...list.map((m, i) => '  <a href="' + _attr(m.address) + '" target="_blank" rel="noopener" ' + _text(m.text) + '></a>' + (i < list.length - 1 ? ' ·' : '</p>'))] : []),
});
/* Which data a place reads. */
const DATA = Object.freeze({ addressStart: 'addressFields', addressMaster: 'addressFields', legalStart: 'legalFields', legalMaster: 'legalFields', legalMore: 'legalFields' });

/** Writes the rows of every place in `html` whose list stands in `data`. */
function markupEinsetzen(html, data) {
  return html.replace(PLACE, (all, indent, name) => {
    const list = data[DATA[name] || name];
    if (!ROWS[name]) throw new Error('studio-markup: unknown place ' + name + ', not built.');
    if (!Array.isArray(list)) return all;
    return ROWS[name](list).map((row) => indent + row + '\n').join('');
  });
}
/** The names of the places that still stand in `html`. */
const markupOffen = (html) => [...html.matchAll(PLACE)].map((m) => m[2]);

const { LAENGEN } = require('./herausgeber-form.js');
/* Name in the submission: name in the signed text of a request. */
const LEGAL_DETAILS = Object.freeze({ rechtsform: 'rechtsform', ustId: 'taxId' });

function _lesen(pfad, typ) {
  if (!fs.existsSync(pfad)) throw new Error('studio-register: ' + path.basename(pfad) + ' fehlt — ohne sie kennt das Studio keine Bereiche, Felder und Rechtsräume.');
  let m; try { m = JSON.parse(fs.readFileSync(pfad, 'utf8')); } catch (e) { throw new Error('studio-register: ' + path.basename(pfad) + ' ist kein JSON (' + e.message + ').'); }
  if (!m || m.modulTyp !== typ) throw new Error('studio-register: ' + path.basename(pfad) + ' trägt nicht modulTyp ' + typ + '.');
  return m;
}

/**
 * Schreibt oder prüft die Schlüssel eines Erzeugers in der Registerdatei; alle anderen Schlüssel bleiben, wie sie sind.
 * @param {object} teile  Schlüssel aus TEILE mit ihrem Wert
 * @param {{pfad?: string, check?: boolean}} [opt]  check: nichts schreiben
 * @returns {{drift: string[]}} die Schlüssel, die abwichen
 */
function teileSetzen(teile, opt) {
  const { pfad = PFAD, check = false } = opt || {};
  for (const k of Object.keys(teile)) if (!TEILE[k]) throw new Error('studio-register: unbekannter Schlüssel ' + k);
  const vorher = fs.existsSync(pfad) ? _lesen(pfad, 'studioRegister') : {};
  const drift = Object.keys(teile).filter((k) => JSON.stringify(vorher[k]) !== JSON.stringify(teile[k]));
  if (drift.length && !check) fs.writeFileSync(pfad, registerText(Object.assign({}, vorher, teile)));
  return { drift };
}

/* The legal texts of the studio and the consents of a contribution. The studio seals the wording of LEGAL_BOUND into every submission, and every
   contribution needs a consent for the interface texts and one for the template texts: a gap stops the build. */
const LEGAL_BOUND = 'einreichung';
const CONSENT_SCOPES = Object.freeze(['oberflaeche', 'vorlage']);
function legalTextsRead(folder = ORDNER) {
  const m = _lesen(path.join(folder, LEGAL_FILE), 'studioRechtstexte');
  const named = (value) => typeof value === 'string' && value !== '';
  const texts = m.texte || {}, consents = m.haken || {}, order = Array.isArray(m.reihenfolge) ? m.reihenfolge : [], open = [];
  if (!texts[LEGAL_BOUND]) open.push('texte.' + LEGAL_BOUND);
  if (!order.length || order.slice().sort().join() !== Object.keys(texts).sort().join()) open.push('reihenfolge');
  for (const [key, text] of Object.entries(texts)) {
    for (const k of ['titel', 'kennung', 'stand']) if (!named(text[k])) open.push('texte.' + key + '.' + k);
    if (typeof text.entwurf !== 'boolean') open.push('texte.' + key + '.entwurf');
    const whole = (b) => named(b) || (!!b && (named(b.h) || (named(b.z) && named(b.beleg))));
    if (!Array.isArray(text.text) || !text.text.length || !text.text.every(whole)) open.push('texte.' + key + '.text');
  }
  for (const [key, consent] of Object.entries(consents)) for (const k of ['spdx', 'kennung', 'stand', 'text']) if (!named(consent[k])) open.push('haken.' + key + '.' + k);
  for (const scope of CONSENT_SCOPES) if (Object.values(consents).filter((c) => c.gilt === scope).length !== 1) open.push('haken: gilt ' + scope);
  if (open.length) throw new Error('studio-register: ' + LEGAL_FILE + ': ' + open.join(', ') + ' fehlt oder ist ungültig.');
  return { reihenfolge: order, texte: texts, haken: consents };
}

/* The studio modules of the jurisdictions. The public tree does not carry them; its own folder then reads their invented counterparts (vorlage-aufloesen.js). */
function _jurisdictionModules(folder) {
  const names = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((n) => JURISDICTION.test(n)).sort().map((n) => path.join(d, n)) : []);
  const here = names(folder), repo = path.join(ORDNER, '..');
  return here.length || folder !== ORDNER || !wurzelIstOeffentlich(repo) ? here : names(ersatzPfad(repo, folder));
}

/** Der Wert von STUDIO_REGISTER aus einem Ordner: beide Module, die Prüfmodule in der genannten Reihenfolge eingelesen. */
function registerLesen(ordner = ORDNER) {
  const m = _lesen(path.join(ordner, DATEI), 'studioRegister');
  const g = _lesen(path.join(ordner, GRUND_DATEI), 'studioRegisterGrund');
  const aus = {};
  for (const [modul, felder, datei] of [[m, Object.keys(TEILE), DATEI], [g, GRUND_FELDER, GRUND_DATEI]]) {
    for (const k of felder) {
      if (modul[k] === undefined) throw new Error('studio-register: ' + datei + ' ohne ' + k + '.');
      aus[k] = modul[k];
    }
  }
  /* A detail that only some jurisdictions ask for (a tax number) stands in the studio module of each jurisdiction, after those that every request names. */
  aus.legalFields = [].concat(aus.legalFields, ..._jurisdictionModules(ordner).map((file) => _lesen(file, 'rechtsraumStudio').legalFields || []));
  if (!Number.isInteger(aus.requestValidDays) || aus.requestValidDays < 1) throw new Error('studio-register: ' + GRUND_DATEI + ': requestValidDays ist keine ganze Zahl von Tagen.');
  /* Without the medium no output would get a verdict, and without a rule or a text the studio would refuse an identifier without a word. */
  const named = (value) => typeof value === 'string' && value !== '';
  const check = aus.outputCheck || {}, open = [];
  if (!named(check.medium)) open.push('outputCheck.medium');
  for (const k of ['checked', 'noModule', 'noRules']) if (!named((check.texts || {})[k])) open.push('outputCheck.texts.' + k);
  const detailsNamed = (list, at) => (Array.isArray(list) ? list : []).forEach((d) => { for (const k of ['detail', 'text']) if (!named(d[k])) open.push(at + '.' + k); detailsNamed(d.parts, at + '.parts'); });
  for (const [kind, list] of Object.entries(aus.preCheckDetails || {})) detailsNamed(list, 'preCheckDetails.' + kind);
  for (const [kind, rule] of Object.entries(aus.checkedIds || {})) {
    for (const k of ['form', 'digits', 'sample', 'label', 'printed', 'wrongForm']) if (!named(rule[k])) open.push('checkedIds.' + kind + '.' + k);
    for (const k of ['radix', 'modulus', 'length']) if (!Number.isInteger(rule[k])) open.push('checkedIds.' + kind + '.' + k);
  }
  /* The lists in the markup (ROWS) and the words of the text file: a row without its text would stand empty on the page. */
  const rows = { officeKinds: ['id', 'text'], addressFields: ['id', 'text', 'autocomplete', 'missing', 'named'], legalFields: ['id', 'key', 'detail', 'text', 'named'], labelLanguages: ['language', 'text', 'sample', 'missing'],
    moduleReaders: ['id', 'text'], glossary: ['term', 'text'], footerTexts: ['id', 'text'], footerLinks: ['id', 'brand', 'text'] };
  for (const [list, keys] of Object.entries(rows)) {
    if (!Array.isArray(aus[list]) || !aus[list].length) { open.push(list); continue; }
    aus[list].forEach((row, i) => keys.forEach((k) => { if (!named((row || {})[k])) open.push(list + '[' + i + '].' + k); }));
  }
  /* The signed text of a request binds every part of the address (herausgeber-form.js, U2-ADR-498): a form without one of them, or with one that the text
     does not know, would only end in a refused request. The order and the texts are free. */
  const signed = Object.keys(LAENGEN).filter((k) => !['name', 'rechtsform'].includes(k)), rowsOf = Array.isArray(aus.addressFields) ? aus.addressFields : [];
  signed.forEach((k) => { if (rowsOf.filter((f) => f && f.id === k && f.required === true).length !== 1) open.push('addressFields: ' + k + ' (required)'); });
  rowsOf.forEach((f) => { if (f && f.id && !signed.includes(f.id)) open.push('addressFields: ' + f.id + ' (unknown)'); });
  /* The legal details of the office: which ones a form asks, their texts and whether they must be filled in. Only the two that the submission and the
     signed text of a request know can stand there, each under its own names; that text always binds the legal form. */
  const legal = Array.isArray(aus.legalFields) ? aus.legalFields.filter(Boolean) : [];
  if (legal.filter((f) => f.detail === 'rechtsform' && f.required === true).length !== 1) open.push('legalFields: rechtsform (required)');
  legal.forEach((f, i) => {
    if (LEGAL_DETAILS[f.key] !== f.detail || legal.findIndex((x) => x.key === f.key) !== i) open.push('legalFields: ' + f.key + ' (unknown or twice)');
    if (f.invalid !== undefined && !(named(f.invalid) && named(f.shown) && Number.isInteger(f.maxLength))) open.push('legalFields: ' + f.key + ' (invalid, shown, maxLength)');
    if (f.maxLength !== undefined && LAENGEN[f.detail] && f.maxLength > LAENGEN[f.detail][1]) open.push('legalFields: ' + f.key + ' (maxLength)');
  });
  if (legal.filter((f) => f.forms).length > 1) open.push('legalFields: forms');
  /* Where the text modules lie published, for a new translation. An empty list is allowed: then the studio offers no link. */
  if (!Array.isArray(aus.sourceModules)) open.push('sourceModules');
  else aus.sourceModules.forEach((m, i) => { if (!m || !/^https:\/\/[^\s"<>]+$/.test(m.address) || !named(m.text)) open.push('sourceModules[' + i + ']'); });
  for (const k of ['name', 'type', 'required', 'area', 'codeSystem', 'codeValues', 'help']) if (!named(aus.csvColumns[k])) open.push('csvColumns.' + k);
  const words = Object.entries(aus.csvWords);
  if (!words.length) open.push('csvWords');
  for (const [language, w] of words) if (!w || !w.types || !Array.isArray(w.required)) open.push('csvWords.' + language);
  if (open.length) throw new Error('studio-register: ' + GRUND_DATEI + ': ' + open.join(', ') + ' fehlt oder ist ungültig.');
  aus.rechtstexte = legalTextsRead(ordner);
  /* A button of the footer opens one of the legal texts; one that no module carries would open another. */
  const unknown = aus.footerTexts.filter((l) => !Object.hasOwn(aus.rechtstexte.texte, l.id)).map((l) => l.id);
  if (unknown.length) throw new Error('studio-register: ' + GRUND_DATEI + ': footerTexts: ' + unknown.join(', ') + ' is no legal text of ' + LEGAL_FILE + '.');
  aus.pruefmodule = m.pruefmodule.map((n) => _lesen(path.join(ordner, n), 'pruefmodul'));
  return aus;
}

function _spanne(text) {
  const a = text.indexOf(BEGIN), e = text.indexOf(ENDE);
  return a < 0 || e < a ? null : [a + BEGIN.length, e];
}
/** Ob die Region in diesem Text leer steht (nur dann wird eingesetzt). */
function registerLeer(text) { const r = _spanne(text); return !!r && text.slice(...r).trim() === LEER; }

/** Setzt einen Registerwert in die leere Region; ohne leere Region bleibt der Text, wie er ist. */
function registerSetzen(text, wert) {
  if (!registerLeer(text)) return text;
  const [a, e] = _spanne(text);
  const json = JSON.stringify(wert).replace(/<(?=\/|!--)/g, '\\u003c').replace(/[\u2028\u2029]/g, (z) => '\\u' + z.charCodeAt(0).toString(16));
  return markupEinsetzen(text.slice(0, a) + '\nconst STUDIO_REGISTER = Object.freeze(' + json + ');\n' + text.slice(e), wert);
}
/** Setzt das Register eines Ordners ein. Die CSP rechnet der Aufrufer nach. */
function registerEinsetzen(text, ordner = ORDNER) { return registerLeer(text) ? registerSetzen(text, registerLesen(ordner)) : text; }

module.exports = { markupEinsetzen, markupOffen, registerEinsetzen, registerSetzen, registerLesen, registerLeer, registerText, teileSetzen, legalTextsRead, LEGAL_FILE, JURISDICTION, TEILE, GRUND_FELDER, DATEI, GRUND_DATEI, PFAD, BEGIN, ENDE, LEER };
