/* Wozu die geladene Liste dient (Gegenlesung, 04.10.2026, Variante a): sie wirkt NICHT auf Felder — sie prüft die Codes, die
   Templates und Module tragen, gegen die amtliche Fassung. Gesammelt werden: die mitgelieferte Liste, bei `currencies` das
   `regeln.waehrung` der Ab-Werk-Rechtsraum-Templates und der angemeldeten Sprachmodule, und die Optionen jedes Feldes, das an die
   Liste gebunden ist (Templates aus dem Studio: `codeSystem` + `codeWerte`). Je Fund { code, wo }. */
function officialListCodesInUse() {
  const raus = [], id = officialList().id;
  const dazu = (code, wo) => { if (typeof code === 'string' && code) raus.push({ code, wo }); };
  const l = liesCodeListe(id);
  for (const e of (l ? l.daten : [])) dazu(e.code, 'codeliste:' + id);
  if (officialList().currencies) {
    for (const m of AB_WERK_RECHTSRAUM_PRODUKT) if (m && m.regeln && typeof m.regeln === 'object') dazu(m.regeln.waehrung, 'rechtsraum:' + m.rechtsraum);
    for (const sprache of Object.keys(_TEXTSATZ_MODUL_REGISTRY)) {
      const nachRr = _TEXTSATZ_MODUL_REGISTRY[sprache] || {};
      for (const rr of Object.keys(nachRr)) {
        const m = nachRr[rr];
        if (m && m._regeln) dazu(m._regeln.waehrung, 'textsatz:' + sprache + (rr ? '/' + rr : ''));
      }
    }
  }
  const feldLauf = (f, wo) => {
    if (!f || typeof f !== 'object') return;
    if (f.codeListe === id || f.codeSystemId === id) for (const o of (Array.isArray(f.optionen) ? f.optionen : [])) dazu(o && o.wert, wo);
    for (const uf of (Array.isArray(f.unterFelder) ? f.unterFelder : [])) feldLauf(uf, wo + '/' + uf.id);
  };
  for (const s of bereicheAlle()) {
    for (const se of (s.sektionen || [])) for (const f of (se.felder || [])) feldLauf(f, 'feld:' + s.id + '.' + f.id);
  }
  return raus;
}
/* Der Abgleich (Gegenlesung, 04.10.2026): mit geladener Liste gegen die amtliche Fassung, ohne gegen die mitgelieferten,
   gepinnten Codes (code-listen/, jeder davon gegen die amtliche Datei geprüft). Je Fund, dessen Code dort fehlt, ein
   Eintrag in `fehlend` — ein Code außerhalb der Fassung ist rot, nie still angenommen. */
function officialListCompare() {
  const l = liesCodeListe(officialList().id);
  const basis = _officialListLoaded ? _officialListLoaded.codes : new Set(l ? l.daten.map((e) => e.code) : []);
  const alle = officialListCodesInUse();
  return { quelle: _officialListLoaded ? 'amtlich' : 'mitgeliefert', geprueft: alle.length, fehlend: alle.filter((f) => !basis.has(f.code)) };
}
// Der Stand in den Einstellungen: welche Liste gilt, und das Ergebnis des Abgleichs.
function officialListStateText() {
  const a = officialListCompare();
  const satz = a.quelle === 'amtlich' ? _officialListText('StandGeladen').replace('{datum}', datumAnzeigen(_officialListLoaded.published) || _officialListLoaded.published) : _officialListText('StandNicht');
  if (!a.fehlend.length) return textFolge(satz, _officialListText('AbgleichStimmt').replace('{n}', String(a.geprueft)));
  return textFolge(satz, _officialListText('AbgleichFehlt').replace('{liste}', listed(a.fehlend.map((f) => f.code + ' (' + f.wo + ')'))));
}
/* „Liste selbst laden“: Quelle, dann die Dateiwahl. Jeder Fehler wird mit seinem Grund gesagt. */
function _officialListLoadDialog() {
  if (typeof ui === 'undefined' || !ui.modal) return 'ohne-oberflaeche';
  ui.modal({
    titel: _officialListText('LadenTitel'),
    koerperHTML: '<p class="einst-hint">' + escapeHTML(_officialListText('LadenText')) + '</p>',
    primaerLabel: _officialListText('LadenDateiWaehlen'),
    onPrimaer: (schliessen) => {
      schliessen();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.xml,application/xml,text/xml';
      input.onchange = async () => {
        const f = input.files && input.files[0];
        if (!f) return;
        const r = await officialListLoad(f.size > OFFICIAL_LIST_MOST_BYTES ? new Uint8Array(0) : new Uint8Array(await f.arrayBuffer()));
        const fehler = (grund) => _officialListText('Fehler_' + officialList().texts + '_' + grund.replace(/-/g, '_'));
        if (!r.ok) { ui.toast(fehler(r.grund) || fehler('keine-liste'), 'fehler'); return; }
        ui.toast(officialListStateText(), officialListCompare().fehlend.length ? 'fehler' : 'ok');
        if (typeof flowEinstellungen === 'function') flowEinstellungen();
      };
      _dateiwaehlerOeffnen(input);
    },
  });
  return 'dialog';
}
// U2-ADR-040-Nachtrag 4b (Stufe 2) — die Menge der URIs, die bei uns geführte Terminologien
// benennen. Als Funktion, nicht als Konstante: `CODE_LISTEN` füllt sich erst, wenn die
// @vd-codeliste-Aufrufe der Region CODE-LISTEN laufen (am Ende des Kern-Verschlusses) — zum AUFRUFZEITPUNKT
// (immer nach vollständigem Skript-Load) ist sie vollständig, zur Definitionszeit noch leer.
function _GEFUEHRTE_TERMINOLOGIE_URIS() { return new Set(Object.values(CODE_LISTEN).map(c => c.uri).filter(Boolean)); }
/* Kanonische System-URI (28.09.2026, Schema 90): eine System-URI, die eine eingebaute Liste als frühere Fassung führt (`aliasUris`),
   wird auf deren kanonische `uri` umgeschrieben — an JEDEM Einlass (Eingabe über die Liste, FHIR-Import, Vorlagen-Einlass,
   Migration) und im Export. Die einzige Stelle: welche URI welche ersetzt, steht in den Listen (code-listen/<id>.json), nicht
   hier. Unbekanntes bleibt, wie es ist — geraten wird nicht. Probe: tests/codesystem-kanonisch.test.js */
function kanonischesCodeSystem(uri) {
  if (typeof uri !== 'string') return uri;
  const s = uri.trim();
  for (const l of Object.values(CODE_LISTEN)) if (l.uri && l.aliasUris.indexOf(s) >= 0) return l.uri;
  return uri;
}
// Die Fassung, die ein System als Coding.version verlangt (leer: keine Pflicht). Nur eingebaute Listen tragen sie.
function codingVersionPflicht(system) {
  const l = Object.values(CODE_LISTEN).find(x => x.uri === system && x.codingVersion);
  return l ? l.codingVersion : '';
}

// U2-ADR-051 — Boot-Registrierung der MITGEREISTEN Code-Listen (Reise-als-Daten, Datenmodell-
// Konzept v1.2 §4). data.codeListen[] hält Listen, die ein signiertes Template mitbrachte; beim
// Laden werden sie hier in die Laufzeit-Registry gehoben (analog der @vd-codeliste-Blöcke, nur
// daten- statt quelltext-getragen). Präfix-Disziplin auch hier: NUR tpl_-systemIds werden
// registriert — eine Depot-Liste kann eine der fest eingebauten App-Listen nie beschatten.
// Defekte Einträge werden übersprungen; der Aufbau darf das Laden nie brechen.
function _codeListenAusDepotAnmelden(d) {
  const ziel = d || data;
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.codeListen)) ? ziel.codeListen : [], 'codeListen');
  let n = 0;
  for (const cl of liste) {
    if (!cl || typeof cl.systemId !== 'string' || cl.systemId.indexOf('tpl_') !== 0) continue;
    if (!Array.isArray(cl.eintraege) || !cl.eintraege.length) continue;
    try {
      codeListeAnmelden(cl.systemId, { uri: cl.uri, version: cl.version, kuerzel: cl.kuerzel, lizenz: cl.lizenz, daten: cl.eintraege });
      n++;
    } catch (e) { /* defekte Liste blockiert das Laden nie */ }
  }
  return n;
}

// Autocomplete-Suche (F-2/F-3): Treffer nach Anzeige-Name, amtlichem Begriff (quellBegriff), Code oder Synonym (case-insensitiv).
function codeListeSuche(systemId, query, max) {
  const liste = liesCodeListe(systemId);
  if (!liste) return [];
  const q = String(query == null ? '' : query).trim().toLowerCase();
  const grenze = (typeof max === 'number' && max > 0) ? max : 20;
  if (!q) return liste.daten.slice(0, grenze);
  const treffer = liste.daten.filter(e =>
    e.anzeigeName.toLowerCase().includes(q) ||
    (e.quellBegriff || '').toLowerCase().includes(q) ||
    e.code.toLowerCase().includes(q) ||
    (e.synonyme || []).some(s => s.toLowerCase().includes(q)));
  return treffer.slice(0, grenze);
}

// Bildet eine Eingabe auf einen codierten Wert ab: exakter Treffer (Anzeige-Name/amtlicher Begriff/Synonym) →
// { code, anzeigeName, system, systemId }; sonst der getrimmte Freitext-String (uncodiert).
function codeWertAus(systemId, eingabe) {
  const s = String(eingabe == null ? '' : eingabe).trim();
  if (!s) return '';
  const liste = liesCodeListe(systemId);
  if (liste) {
    // Auch der Text der Liste selbst (anzeigeQuelle) trifft: im englischen Produkt zeigt anzeigeName den englischen Namen, eine Eingabe
    // im Wortlaut der Liste bleibt trotzdem derselbe Code (Befund Vorführdatei EN, 02.11.2026; tests/codeliste-sprache-anzeige.test.js).
    const treffer = liste.daten.filter(e =>
      e.anzeigeName.toLowerCase() === s.toLowerCase() ||
      String(e.anzeigeQuelle || '').toLowerCase() === s.toLowerCase() ||
      (e.quellBegriff || '').toLowerCase() === s.toLowerCase() ||
      (e.synonyme || []).some(x => x.toLowerCase() === s.toLowerCase()));
    // Trifft ein Begriff mehrere Codes, bleibt die Eingabe Text: der erste Treffer wäre geraten (tests/code-treffer-eindeutig.test.js).
    const exakt = new Set(treffer.map((e) => e.code)).size === 1 ? treffer[0] : null;
    if (exakt) {
      const w = { code: exakt.code, anzeigeName: exakt.anzeigeName, system: liste.uri, systemId };
      if (liste.codingVersion) w.version = liste.codingVersion;   // die Fassung der Liste, gegen die gerade gematcht wurde
      return w;
    }
  }
  return s;
}

/* ══ ZUG 4 — DIE DREITEILUNG FÜR CODESYSTEME (A378) ═══════════════════════════════════════
   `kennungPruefen` unterscheidet seit Auftrag 2 drei Fälle für FELDKENNUNGEN — `form`,
   `unbekannt`, `ok`. Für CODESYSTEME gab es nichts Vergleichbares: die einzige
   Herkunftsprüfung (`_GEFUEHRTE_TERMINOLOGIE_URIS`) sitzt am EINLASSWEG (`validateTemplate`),
   nicht am Ausgabeweg. Ein unbekanntes System wurde beim Herausgeben nicht still
   durchgereicht — es wurde still WEGGELASSEN, weil der Code insgesamt wegfiel.

   REIN/testbar, und über DIESELBE Registry, die die App zur Laufzeit führt (`CODE_LISTEN`) —
   kein zweiter Statusort. Liefert `null`, wenn der Wert gar keine Code-Dimension hat: ein
   Datum, eine Zahl, ein Name tragen keine Codierung, und eine Form-Angabe daran wäre Lärm. */
function codeSystemPruefen(system) {
  const s = (typeof system === 'string') ? kanonischesCodeSystem(system.trim()) : '';
  if (!s) return { ok: false, grund: 'ohne-system', system: null };
  return _GEFUEHRTE_TERMINOLOGIE_URIS().has(s)
    ? { ok: true, grund: null, system: s }
    : { ok: false, grund: 'fremdes-system', system: s };
}
/* Die Form eines Chip-Werts. `null` heisst: hier gibt es nichts zu sagen.
   Eine Liste von Chips wird als GANZES beurteilt — die schwächste Form gewinnt, weil eine
   Angabe, von der ein Teil unbrauchbar ist, insgesamt nicht brauchbar ist. */
function _codeFormLesen(roh) {
  const chips = Array.isArray(roh) ? roh : (roh && typeof roh === 'object' ? [roh] : null);
  if (!chips || !chips.length) return null;
  let sah = false, freitext = 0, fremd = 0, codiert = 0;
  const systeme = [];
  for (const c of chips) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) continue;
    if (typeof c.text !== 'string') continue;          // kein Chip — z. B. eine Listen-Zeile
    sah = true;
    const sys = (c.code && typeof c.code.system === 'string') ? c.code.system : '';
    if (!sys) { freitext++; continue; }
    const p = codeSystemPruefen(sys);
    if (p.ok) { codiert++; if (systeme.indexOf(sys) < 0) systeme.push(sys); }
    else { fremd++; if (systeme.indexOf(sys) < 0) systeme.push(sys); }
  }
  if (!sah) return null;
  const form = fremd ? 'fremdes-system' : (freitext ? 'freitext' : 'codiert');
  const raus = { form, codiert, freitext, fremd };
  if (systeme.length) raus.systeme = systeme;
  return raus;
}

// Ist dieser Wert ein codierter Eintrag (aus der Code-Liste) — im Gegensatz zu Freitext?
function istCodierterWert(wert) {
  return !!(wert && typeof wert === 'object' && !Array.isArray(wert) &&
    typeof wert.anzeigeName === 'string' && typeof wert.code === 'string' && typeof wert.system === 'string');
}

/* ── Chip-Mechanik (E1 Option C, Chip-Mechanik 13.07.) ───────────────────
   Ein Code-Slot-Feld (feld.codeListe) trägt jetzt einen Chip-Array statt eines Skalars:
   { text: "Ampicillin", code: { system, code } } — bestätigt aus der Liste
   { text: "Hausstaub" } — freier Chip, kein Code
   Tippen legt nie an; nur eine bewusste Bestätigung (Enter/Übernehmen-Haken) erzeugt einen
   Chip — dieselbe Konvention wie das Personen-Widget (refMehrfach). Das Komma ist im
   Chip-Text ein gewöhnliches Zeichen: KEIN Splitten mehr (vormals _ipsItems, ersatzlos raus —
   der Generator erfand sonst z. B. aus „Peni" ein eigenständiges Medikament). ───────────── */

// Eine Eingabe → EIN Chip (oder null bei leerem Text). codeWertAus liefert entweder den
// codierten Treffer oder den rohen Freitext zurück; hier wird beides auf die Chip-Form gebracht.
function chipAusEingabe(systemId, eingabe) {
  const w = codeWertAus(systemId, eingabe);
  if (w === '' || w == null) return null;
  if (typeof w === 'object') {
    const code = { system: w.system, code: w.code };
    if (typeof w.version === 'string' && w.version) code.version = w.version;
    return { text: w.anzeigeName, code };
  }
  return { text: String(w) };
}
/* KINDS OF ENTRIES (23.12.2026). What an entry of a list carries besides its text and code, which of it stands where, and under which text it is
   shown, is described by the content module `entry-kinds`; a field belongs to a kind by the marker the kind names. The kernel knows no kind and
   no detail. Per kind: `details` (key at the entry -> name in the field register under `register`), `amount` (asked at the entry itself),
   `rest` (takes what follows the amount in an old text), `suffix` (belongs to the name),
   `intake` (two entries that differ in one of them are two; without it any detail counts), `listFields`, `outputFields`, `parts` (a list inside
   the entry), `row` (the input row), `document` (the block in the PDF), `texts`. A function without a field looks at all kinds.
   Held by tests/entry-kinds.test.js. */
const ENTRY_KINDS = _tiefEingefroren(inhaltAusModul('entry-kinds', 'objekt'));
const _ENTRY_KIND_LIST = Object.freeze(Object.values(ENTRY_KINDS));
const _entryKeys = (read) => Object.freeze(Array.from(new Set(_ENTRY_KIND_LIST.flatMap(read))));
const ENTRY_DETAILS = _entryKeys((k) => Object.keys(k.details));
const ENTRY_LIST_FIELDS = _entryKeys((k) => k.listFields);
const ENTRY_OUTPUT_FIELDS = _entryKeys((k) => k.outputFields);
const ENTRY_AMOUNTS = _entryKeys((k) => [k.amount]);
const ENTRY_SUFFIXES = _entryKeys((k) => [k.suffix]);
const _ENTRY_INTAKE = _entryKeys((k) => k.intake || Object.keys(k.details).concat(k.listFields));
const ENTRY_ROW_FIELDS = _entryKeys((k) => k.row.map((r) => r.field));
const ENTRY_KEYS = Object.freeze(['text', 'name'].concat(ENTRY_DETAILS, ENTRY_LIST_FIELDS));
const ENTRY_PARTS_MAX = 16;
function entryKindOf(feld) { return (feld && _ENTRY_KIND_LIST.find((k) => feld[k.marker] === true)) || null; }
/* The amount the person enters at the entry itself (U2-ADR-524, addendum L2). It stands in the same field as the amount from a plan or an IPS.
   An empty input takes it away, the text stays as it is: an amount is never guessed from the text. */
function entryWithAmount(chip, eingabe, kind) {
  const neu = Object.assign({}, chip);
  const wert = String(eingabe == null ? '' : eingabe).trim();
  if (wert) neu[kind.amount] = wert; else delete neu[kind.amount];
  return neu;
}
function entryAmountButtonHTML(chip, kind) {
  const beschriftung = entryDetailText(kind.amount);
  return '<button type="button" class="btn-mini chip-dosis" data-chip-dosis="" aria-label="' + escapeAttr(beschriftung) + '">' +
    escapeHTML(_chipFeldText(chip, kind.amount) ? beschriftung : '+ ' + beschriftung) + '</button>';
}
/* Inhalt eines Chips am Bildschirm (06.10.2026, ICD-Anzeige; Befund ICD-TITEL-LIVE-VERAENDERT). Bei einer Liste mit
   herkunftPflicht steht ein codierter Chip nie mit einem ungekennzeichneten eigenen Text da: der Alltagsbegriff (amtliches
   Verzeichnis) und der amtliche Titel (quellBegriff) kommen aus der Liste, nicht aus dem gespeicherten Chip-Text; ein eigener
   Text und ein Code, den die Liste nicht mehr führt, tragen die Kennzeichnung. Freitext ohne Code ist der Text der Bürgerin und
   bleibt, wie er ist. Die eine Anzeigestelle für Bearbeiten, gebauten Chip und Ansicht. */
// Was groß steht, bestimmt das Erscheinungsbild, nicht der Kern (Gerüst ohne Gestaltungswert, U2-ADR-473): der Alltagsbegriff
// trägt .code-alltag, der amtliche Titel .code-amtlich (ab Werk zusätzlich .feld-code, also klein). Ein Erscheinungsbild, das den
// amtlichen Titel groß will, stellt es über diese beiden Klassen um.
function codeChipInhaltHTML(liste, chip, angabenDefs) {
  // Was zum Namen gehört (Schema 108), steht bei ihm, am Bildschirm wie in PDF und QR (chipAusgabeZeile).
  const staerke = _chipNichtImText(chip && chip.text, ENTRY_SUFFIXES.map((f) => _chipFeldText(chip, f)))[0];
  const dosis = chipAngabenAnzeigeHTML(chip);
  const unter = chipUnterangabenAnzeige(chip, angabenDefs);
  return _codeChipNameHTML(liste, chip) + (staerke ? escapeHTML(' ' + staerke) : '') + (dosis ? escapeHTML(' · ') + dosis : '') + (unter ? escapeHTML(' · ' + unter) : '');
}
/* Die Unterangaben am Bildschirm (02.12.2026): nur, was die Person gesetzt hat, mit den Beschriftungen aus dem Textsatz (chipAngaben[].label,
   optionen[].label). Eine Vorgabe des Ausgabemoduls erscheint hier nicht: Sie ist keine Angabe der Person. */
function chipUnterangabenAnzeige(chip, defs) {
  const teile = [];
  for (const a of (Array.isArray(defs) ? defs : [])) {
    const w = _chipAngabeIstVerweis(a) ? mappeName(_chipVerweis(chip, a.id)) : _chipFeldText(chip, a.id);
    if (!w) continue;
    if (a.typ === 'auswahl') {
      const o = (Array.isArray(a.optionen) ? a.optionen : []).find((x) => x && x.wert === w);
      if (o && o.label) teile.push(String(o.label));
    } else teile.push((a.label ? a.label + ' ' : '') + w);
  }
  return teile.join(' · ');
}
// Ein gültiger Wert je Art: ein Datum als JJJJ, JJJJ-MM oder JJJJ-MM-TT mit echtem Monat und Tag; eine Auswahl nur aus den erklärten Optionen.
// Leer nimmt die Angabe weg.
function _kalenderDatum(w) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(typeof w === 'string' ? w : '');
  if (!m) return false;
  if (m[2] === undefined) return true;
  const monat = Number(m[2]);
  if (monat < 1 || monat > 12) return false;
  if (m[3] === undefined) return true;
  const tag = Number(m[3]);
  return tag >= 1 && tag <= new Date(Date.UTC(Number(m[1]), monat, 0)).getUTCDate();
}
// A whole day of the calendar, with or without a time after it. Not a day: "2031-05", "2031-13-45", "2031-05-14 or later".
function _isCalendarDay(w) {
  return typeof w === 'string' && (w.length === 10 || (w.length > 10 && w[10] === 'T')) && _kalenderDatum(w.slice(0, 10));
}
// Eine Angabe-id aus dem Template trifft nie einen Grundschlüssel des Chips: chipMitUnterangaben und der Rundweg schreiben die Angaben in den Chip.
const _CHIP_GRUNDSCHLUESSEL = new Set(['text', 'code', 'system', 'version', 'display', 'weitereCodes', 'name', 'anzeigeName', 'id', 'chipId',
  '__proto__', 'constructor', 'prototype'].concat(ENTRY_DETAILS, _ENTRY_KIND_LIST.map((k) => k.parts.field)));
/* Eine Unterangabe als Text (08.12.2026, Grund des Absetzens): eine Zeile ohne Steuerzeichen, höchstens CHIP_ANGABE_TEXT_MAX Zeichen. */
const CHIP_ANGABE_TEXT_MAX = 200;
function _chipAngabeTextGueltig(w) {
  return typeof w === 'string' && w.length <= CHIP_ANGABE_TEXT_MAX && !/[\u0000-\u001f\u007f]/.test(w);
}
function chipMitUnterangaben(chip, defs, werte) {
  const neu = Object.assign({}, chip);
  for (const a of (Array.isArray(defs) ? defs : [])) {
    if (!werte || !Object.prototype.hasOwnProperty.call(werte, a.id)) continue;
    const w = String(werte[a.id] == null ? '' : werte[a.id]).trim();
    // Ein Verweis auf die Mappe (17.12.2026): gespeichert wird { ref }, nur wenn der Eintrag besteht; leer nimmt ihn weg.
    if (_chipAngabeIstVerweis(a)) {
      if (!w) delete neu[a.id]; else if (mappeEintrag(w)) neu[a.id] = { ref: w };
      continue;
    }
    const gueltig = a.typ === 'datum' ? _kalenderDatum(w)
      : a.typ === 'text' ? _chipAngabeTextGueltig(w)
      : (Array.isArray(a.optionen) && a.optionen.some((o) => o && o.wert === w));
    if (w && gueltig) neu[a.id] = w; else if (!w) delete neu[a.id];
  }
  return neu;
}
function chipAngabenKnopfHTML(chip, defs) {
  const gesetzt = (Array.isArray(defs) ? defs : []).some((a) => _chipFeldText(chip, a.id) || _chipVerweis(chip, a.id));
  return '<button type="button" class="btn-mini chip-angaben" data-chip-angaben-knopf="" aria-label="' + escapeAttr(STRINGS.chipAngaben) + '">' +
    escapeHTML(gesetzt ? STRINGS.chipAngaben : STRINGS.chipAngabenNeu) + '</button>';
}
/* The separate details of an entry (schema 98), as far as the person does not read them in its text already. An imported plan carries them as parts
   of the text ("name · dose · note") and they are not shown twice; an entry from an IPS carries them only in the fields. Whole parts are compared:
   the 1 of "10 mg" is no amount. Held by tests/ips-medikation-dosierung.test.js.
   Label (art 'label') and hint (art 'hint') of a detail come from the text set under `<register>/<name>.<art>` (U2-ADR-409, a mapping; the entry
   keeps its keys). The text set is the only source; if the key is missing there, the key itself is shown, as with the STRINGS proxy. */
function entryDetailText(detail, art) {
  const kind = _ENTRY_KIND_LIST.find((k) => _eigenerWert(k.details, detail));
  if (!kind) throw new RangeError(String(detail));   // a detail no kind names
  const kennung = kind.register + '/' + _eigenerWert(kind.details, detail) + '.' + (art || 'label');
  let text = null;
  try { text = textLesen(kennung); } catch (_) { text = null; }
  return text == null ? kennung : text;
}
// The lists inside an entry (`parts`), per kind under its key; only parts with content, at most ENTRY_PARTS_MAX.
function _entryParts(chip) {
  const out = {};
  for (const { parts } of _ENTRY_KIND_LIST) {
    const rows = (chip && Array.isArray(chip[parts.field]) ? chip[parts.field] : [])
      .map((row) => Object.fromEntries(parts.keys.map((k) => [k, _chipFeldText(row, k)])))
      .filter((row) => parts.keys.some((k) => row[k])).slice(0, ENTRY_PARTS_MAX);
    if (rows.length) out[parts.field] = rows;
  }
  return out;
}
function _chipFeldText(chip, feld) {
  const wert = chip ? chip[feld] : '';
  return typeof wert === 'string' ? wert.trim() : '';
}
function _chipNichtImText(text, werte) {
  const abschnitte = String(text || '').split(' · ').map(t => t.trim().toLowerCase());
  return werte.filter(w => w && abschnitte.indexOf(w.toLowerCase()) < 0);
}
function chipAngabenAnzeige(chip) {
  return _chipNichtImText(chip && chip.text, ENTRY_DETAILS.map(f => _chipFeldText(chip, f))).join(' · ');
}
/* Dieselben Angaben am Bildschirm: derselbe Text wie chipAngabenAnzeige, je Angabe mit ihrer Beschriftung aus dem Textsatz (title). */
function chipAngabenAnzeigeHTML(chip) {
  const werte = ENTRY_DETAILS.map(f => [f, _chipFeldText(chip, f)]);
  const zeigen = new Set(_chipNichtImText(chip && chip.text, werte.map(([, w]) => w)));
  return werte.filter(([, w]) => w && zeigen.has(w))
    .map(([f, w]) => '<span data-chip-angabe="' + escapeAttr(f) + '" title="' + escapeAttr(entryDetailText(f)) + '">' + escapeHTML(w) + '</span>')
    .join(escapeHTML(' · '));
}
/* Die Zeile eines Eintrags für PDF, QR und Karte, aus den Einzelfeldern. Die Menge gehört zur Angabe und steht in jeder lesbaren Ausgabe,
   auch aus einem fremden IPS; woher sie kommt, zeigt die Herkunft des Chips (U2-ADR-524, Nachtrag 30.11.). Gehalten von
   tests/ips-medikation-bezeichnung.test.js und tests/ips-medikation-dosierung.test.js. */
function chipAusgabeZeile(chip, klartext) {
  if (!klartext) return '';
  const bez = _chipFeldText(chip, 'name');
  const name = (bez && !chip.code) ? bez : klartext;
  const voll = [name].concat(ENTRY_SUFFIXES.map((f) => _chipFeldText(chip, f)).filter(Boolean)).join(' ');   // was zum Namen gehört (Schema 108)
  return [voll].concat(_chipNichtImText(voll, ENTRY_DETAILS.map((f) => _chipFeldText(chip, f)))).join(' · ');
}
/* Die Angaben eines Eintrags für die Ausgabe. Fehlt name (früher eingelesener Plan), trennt nur ein eigener Mengen-Abschnitt im Text: davor die
   Bezeichnung, dahinter ein Rest, der als Zusatz mitgeht und nicht gedeutet wird. Ein Chip ohne solchen Abschnitt bleibt beim Text; nie aus dem Text geraten. */
function _entryDetails(chip) {
  const felder = {};
  for (const f of ENTRY_DETAILS) { const w = _chipFeldText(chip, f); if (w) felder[f] = w; }
  const bez = _chipFeldText(chip, 'name');
  if (bez) { felder.name = bez; return felder; }
  const kind = _ENTRY_KIND_LIST.find((k) => felder[k.amount]);
  if (!kind) return felder;
  const abschnitte = String(chip.text).split(' · ').map(t => t.trim());
  const i = abschnitte.findIndex(t => t.toLowerCase() === felder[kind.amount].toLowerCase());
  if (i <= 0) return felder;
  felder.name = abschnitte.slice(0, i).join(' · ');
  const rest = abschnitte.slice(i + 1).join(' · ');
  if (rest && !felder[kind.rest]) felder[kind.rest] = rest;
  return felder;
}
/* If an amount contains the sign of the enumeration, the one between groups joins the entries; „1,5 mg“ would otherwise read as two medicines. */
function chipsListed(chips, texts, join = listed) {
  const sign = join(['', '']).trim();
  return sign && (Array.isArray(chips) ? chips : []).some((c) => ENTRY_AMOUNTS.some((f) => _chipFeldText(c, f).includes(sign))) ? _groupsLike(join)(texts) : join(texts);
}
/* Die Listenfelder eines Eintrags für die Ausgabe (Schema 99, 108), nur wenn gesetzt. */
function _entryOutputFields(chip) {
  const felder = {};
  for (const f of ENTRY_OUTPUT_FIELDS) { const w = _chipFeldText(chip, f); if (w) felder[f] = w; }
  return Object.assign(felder, _entryParts(chip));
}
function _codeChipNameHTML(liste, chip) {
  const text = String((chip && chip.text) || '');
  const code = chip && chip.code && chip.code.code;
  if (!code) return escapeHTML(text);
  // Der Code selbst steht seit 07.10.2026 nicht mehr am Bildschirm (Entscheidung „keine technischen Markierungen in der Benutzersicht“);
  // Alltagsbegriff, amtlicher Titel und die Kennzeichnungen in Worten bleiben. Der Code bleibt im Chip-Wert und im Export.
  const codeHTML = '';
  // Liste ohne herkunftPflicht: ein Code, den die Liste führt, steht in der Sprache der Oberfläche (anzeigeName ist ein Getter über
  // den Textsatz, U2-ADR-480); der gespeicherte Chip-Text bleibt unverändert. Ein Code ohne Listeneintrag behält seinen Text.
  if (!liste || !liste.herkunftPflicht) {
    const el = liste && liste.daten.find(d => d.code === code);
    return escapeHTML(el ? el.anzeigeName : text) + codeHTML;
  }
  const kennung = (t) => ' <span class="feld-code code-kennung">' + escapeHTML(t) + '</span>';
  const e = liste.daten.find(d => d.code === code);
  // Ein Code, den die Liste nicht führt (früherer Chip, Import): der Text ist nicht amtlich, aber nicht unbedingt eigener.
  if (!e) return escapeHTML(text) + kennung(STRINGS.codeNichtAmtlich) + codeHTML;
  const alltag = '<span class="code-alltag">' + escapeHTML(e.anzeigeName) + '</span>';
  const zusatz = e.eigeneBeschreibung ? kennung(STRINGS.codeEigeneBeschreibung) : '';
  if (!e.quellBegriff) return alltag + zusatz + codeHTML;
  const amtlich = ' <span class="feld-code code-amtlich">' + escapeHTML(e.quellBegriff) + '</span>';
  return alltag + zusatz + amtlich + codeHTML;
}
// Dasselbe als Klartext (PDF, QR, Karte): der Alltagsbegriff der Liste, ein Code ohne Listeneintrag mit Kennzeichnung.
function codeChipKlartext(liste, chip) {
  const text = String((chip && chip.text) || '').trim();
  const code = chip && chip.code && chip.code.code;
  if (!code || !liste) return text;
  if (!liste.herkunftPflicht) {
    // Wie in codeChipInhaltHTML: Anzeige in der Sprache der Oberfläche, gespeicherter Text unverändert (U2-ADR-480).
    const el = liste.daten.find(d => d.code === code);
    return el ? el.anzeigeName : text;
  }
  const e = liste.daten.find(d => d.code === code);
  if (!e) return text ? text + ' (' + STRINGS.codeNichtAmtlich + ')' : '';
  return e.anzeigeName + (e.eigeneBeschreibung ? ' (' + STRINGS.codeEigeneBeschreibung + ')' : '');
}
/* Die weiteren Codes eines Chips neben chip.code (Schema 97): Eine Stelle kann denselben Eintrag in mehreren Systemen führen.
   Nur wohlgeformte Einträge, höchstens CHIP_WEITERE_CODES_MAX. Der erste Code bleibt chip.code, jeder heutige Leser versteht ihn weiter. */
const CHIP_WEITERE_CODES_MAX = 8;
function _chipWeitereCodes(chip) {
  const liste = (chip && Array.isArray(chip.weitereCodes)) ? chip.weitereCodes : [];
  return liste.filter((c) => c && typeof c.system === 'string' && typeof c.code === 'string').slice(0, CHIP_WEITERE_CODES_MAX).map((c) => {
    const neu = { system: c.system, code: c.code };
    if (typeof c.version === 'string' && c.version) neu.version = c.version;
    return neu;
  });
}
// Dedup case-insensitiv/getrimmt gegen den Chip-Text — derselbe Mechanismus wie beim
// Personen-Register (personFindenOderAnlegen). Liefert eine NEUE Liste (unverändert bei Duplikat).
function chipListeMitNeuem(liste, chip) {
  const arr = Array.isArray(liste) ? liste.slice() : [];
  const text = (chip && typeof chip.text === 'string') ? chip.text.trim() : '';
  if (!text) return arr;
  const key = text.toLowerCase();
  if (arr.some(c => String((c && c.text) || '').trim().toLowerCase() === key)) return arr;
  const neuerChip = { text };
  if (chip.code && typeof chip.code.system === 'string' && typeof chip.code.code === 'string') {
    neuerChip.code = { system: chip.code.system, code: chip.code.code };
    if (typeof chip.code.version === 'string' && chip.code.version) neuerChip.code.version = chip.code.version;
    const weitere = _chipWeitereCodes(chip);
    if (weitere.length) neuerChip.weitereCodes = weitere;
  }
  for (const f of ['name'].concat(ENTRY_DETAILS, ENTRY_LIST_FIELDS)) { const w = _chipFeldText(chip, f); if (w) neuerChip[f] = w; }
  Object.assign(neuerChip, _entryParts(chip));
  arr.push(neuerChip);
  return arr;
}

// Normalisiert einen Chip-Array in Code-Einträge für den Export (F-4): Chip mit Code →
// { codiert:true, code, system, anzeigeName }; Chip ohne Code → { codiert:false, anzeigeName }.
// Jeder Chip ist bereits EIN Eintrag — von der Bürgerin einzeln bestätigt. Kein Kommasplitten.
/* UNTERANGABEN AM CHIP (02.12.2026, Zeit und Status). Welche Angaben ein Chip neben Text und Code trägt, erklärt das Template am Feld
   (`chipAngaben: [{ id, typ: 'datum' | 'auswahl', optionen? }]`); der Kern zeigt, speichert und reicht sie weiter, ohne sie zu kennen.
   Wie eine Angabe in einen Standard übersetzt wird, steht im Ausgabemodul (für das IPS: AB_WERK_BEGLEITTEXT.zuordnung), nie hier.
   Gehalten von den Proben zu Zeit und Status am Eintrag. */
function chipAngabenDef(sektorId, feldId) {
  if (typeof sektorId !== 'string' || typeof feldId !== 'string' || !feldId) return [];
  const f = _feldDef(sektorId, feldId);
  const liste = f && Array.isArray(f.chipAngaben) ? f.chipAngaben : [];
  // Arten einer Unterangabe: datum, auswahl, text (07.12.2026, Auslöser einer Diagnose; Probe [Fall·5] der Chip-Angaben (Zeit und Status)),
  // dazu der Verweis auf einen Eintrag der Mappe (17.12.2026).
  return liste.filter((a) => a && typeof a.id === 'string' && a.id && !_CHIP_GRUNDSCHLUESSEL.has(a.id)
    && (a.typ === 'datum' || a.typ === 'auswahl' || a.typ === 'text' || _chipAngabeIstVerweis(a)));
}
/* VERWEIS AM CHIP (17.12.2026): eine Unterangabe { typ: 'ref', entitaet: 'mappe' } zeigt auf einen Eintrag der Mappe, etwa die Gebrauchsinformation
   zu einem Medikament. Welche Angabe ein Verweis ist, sagt das Template; der Kern kennt keinen Dokumenttyp. Der Wert am Chip ist { ref } wie am
   Verweisfeld (U2-ADR-013); die Sammlung der Verweise findet ihn darum ohne eigenen Zweig. In Text, PDF und Export steht die Beschriftung des
   Eintrags, nie die Datei; in ein Standard-Bündel geht er nur über eine Zuordnung des Ausgabemoduls. Probe: tests/chip-angaben-ref-mappe.test.js. */
function _chipAngabeIstVerweis(a) { return !!a && a.typ === 'ref' && a.entitaet === 'mappe'; }
function _chipVerweis(chip, id) {
  const v = chip ? chip[id] : null;
  return (v && typeof v === 'object' && typeof v.ref === 'string' && v.ref) ? v : null;
}
/* Die Auswahl des Verweises im Angaben-Dialog: leer, die Einträge der Mappe, „Hinzufügen“. Gibt die Option „Hinzufügen“ zurück, vor die
   ein neu abgelegter Eintrag kommt. Ein Bauer für alle Optionen, damit die Messung der Auswahl in Englisch ihn liest. */
function _chipVerweisOption(wert, text) {
  const o = document.createElement('option');
  o.value = wert;
  o.textContent = text;
  return o;
}
function _chipVerweisAuswahlFuellen(sel) {
  sel.appendChild(_chipVerweisOption('', STRINGS.auswahlPlatzhalter));
  for (const v of mappeVorschlag()) sel.appendChild(_chipVerweisOption(v.id, String(v.name)));
  const hoch = _chipVerweisOption('__upload__', '+ ' + STRINGS.mappeHinzufuegen);
  sel.appendChild(hoch);
  return hoch;
}
function _codeEintraege(chips, sektorId, feldId) {
  if (!Array.isArray(chips)) return [];
  const erklaert = chipAngabenDef(sektorId, feldId);
  return chips.map(c => {
    const anzeigeName = (c && typeof c.text === 'string') ? c.text.trim() : '';
    if (!anzeigeName) return null;
    const angaben = Object.assign(_entryDetails(c), _entryOutputFields(c));   // nur die eigenen Felder, nie aus dem Chip-Text geraten
    for (const a of erklaert) { const w = _chipFeldText(c, a.id); if (w) angaben[a.id] = w; }   // Unterangaben aus dem Template (chipAngaben)
    if (c.code && typeof c.code.system === 'string' && typeof c.code.code === 'string') {
      const e = { codiert: true, code: c.code.code, system: kanonischesCodeSystem(c.code.system), anzeigeName };
      if (typeof c.code.version === 'string' && c.code.version) e.version = c.code.version;
      const weitere = _chipWeitereCodes(c).map((w) => ({ ...w, system: kanonischesCodeSystem(w.system) }));
      if (weitere.length) e.weitereCodes = weitere;
      return _mitChipKennung(Object.assign(e, angaben), c);
    }
    return _mitChipKennung(Object.assign({ codiert: false, anzeigeName }, angaben), c);
  }).filter(Boolean);
}
// Herkunft je Chip (14.11.2026): die Kennung reist mit, aber nicht aufzählbar — kein Ausgabeweg, der den Eintrag ausbreitet, trägt sie hinaus.
function _mitChipKennung(e, c) {
  if (c && typeof c.id === 'string' && c.id) Object.defineProperty(e, 'chipId', { value: c.id, enumerable: false });
  return e;
}
/* IMPORT OF A SCANNED DOCUMENT INTO A LIST (U2-ADR-524, addendum 2026-12-23). A document that carries its content as a code (Data Matrix) or as a
   text file goes into a list of entries. Which documents there are is said by the format module: a line of `format-angaben` with `scan` names
   the reader (a function of a format file), the target field (`feld`), the short name for the provenance (`kurzname`), the texts of the
   dialog (`texts`) and the words of the reader (`words`). The kernel knows no document: it limits size and pixels, reads the code, shows the
   preview, and writes only what the person applies, with the provenance of an import. Without such a line there is no import. */
const SCAN_TEXT_MAX = 20000;
// Largest file that is read: SCAN_TEXT_MAX characters (up to 4 bytes each), for a picture of the code 16 MB.
const SCAN_FILE_MAX_BYTES = SCAN_TEXT_MAX * 4;
const SCAN_IMAGE_MAX_BYTES = 16 * 1024 * 1024;
// Largest picture in pixels: a small file can open to very many (4 bytes each on the canvas); a code needs far less.
const SCAN_IMAGE_MAX_PIXELS = 25 * 1000 * 1000;
// Checks the size of a decoded picture before the canvas; one that is too large is closed and refused.
function _imageWithinLimit(image) {
  const width = Number(image && image.width), height = Number(image && image.height);
  if (width > 0 && height > 0 && width * height <= SCAN_IMAGE_MAX_PIXELS) return image;
  if (image && typeof image.close === 'function') image.close();
  throw new Error('scan:too-large');
}
// The formats with a scan import: the line of the module plus the functions of the format file.
function scanFormat(id) {
  const line = formatAngaben(id), reader = typeof line.scan === 'string' ? _eigenerWert(FORMAT_FUNCTIONS.scans, line.scan) : null;
  return reader && line.feld ? { id, line, reader } : null;
}
function scanFormats() { return Object.keys(formatZuordnung('format-angaben')).map(scanFormat).filter(Boolean); }
// The area of a field, from the catalogue (never a literal).
function _areaOfField(fieldId) {
  const s = fieldId && (Array.isArray(SEKTOREN) ? SEKTOREN : []).find((x) => x && (x.sektionen || []).some((t) => (t.felder || []).some((f) => f && f.id === fieldId)));
  return s ? s.id : null;
}
// A text of the language module, else the given one; an identifier is never shown.
function _textOr(id, other) {
  let t = null;
  try { t = textLesen('strings:' + id + '.text'); } catch (_) { t = null; }
  return typeof t === 'string' && t ? t : other;
}
function _scanFailed(e) { return { ok: false, failed: e && /^scan:[a-z-]+$/.test(e.message) ? e.message.slice(5) : 'incomplete' }; }

function scanRead(id, text) {
  const format = scanFormat(id);
  if (!format) return { ok: false, failed: 'no-format' };
  if (typeof text !== 'string' || !text.trim()) return { ok: false, failed: 'empty' };
  if (text.length > SCAN_TEXT_MAX) return { ok: false, failed: 'too-large' };
  const words = Object.fromEntries(Object.entries(format.line.words || {}).map(([k, name]) => [k, _textOr(name, '')]));   // the module names them, the language module says them
  try { return { ok: true, plan: format.reader.read(text, _frozenCopy({ ...format.line, words })) }; } catch (e) { return _scanFailed(e); }
}
function scanJoin(id, plans) {
  const format = scanFormat(id), list = (Array.isArray(plans) ? plans : []).filter((p) => p && Array.isArray(p.entries));
  if (!format || !list.length) return { ok: false, failed: format ? 'empty' : 'no-format' };
  try { const r = format.reader.join(list); return { ok: !r.failed, ...r }; } catch (e) { return _scanFailed(e); }
}
/* The match of a scanned document with the list it goes into, the same for the preview and for the import. One row per entry
   { text, fields, parts, at, correct, former }; `at` is the place in the list, -1 for a new entry.
     - The entry is there: the same text without a contradiction, or all fields the same.
     - `correct`: an earlier import of the same line left it incomplete (`earlier` of the reader). Only what stood there before this import and is
       unambiguous is corrected: an entry that exactly one line means, and a line that means exactly one entry. Otherwise the old one stays, the new
       one comes beside it, and the preview names the old one with name and amount (`former`). What the person has changed no longer matches and stays.
   Every line of the document stays an entry of its own. If two differ only in what the text does not say (`distinguish` in the module), their text
   says the difference; if they are the same, the second carries "(2)". Probe: tests/bmp-wochendosis.test.js. */
function _scanMatch(line, plan, list) {
  const key = (t) => String(t || '').trim().toLowerCase(), once = (texts) => texts.filter((t, i) => texts.indexOf(t) === i);
  const beside = line.distinguish || ENTRY_LIST_FIELDS.map((field) => ({ field }));
  const partsText = (entry) => Object.values(_entryParts(entry)).flat().map((p) => Object.values(p).filter(Boolean).join(' ')).join(line.partSeparator);
  const besideText = (fields, entry) => beside.map(({ field, prefix }) => { const v = _chipFeldText(fields, field); return v && prefix ? prefix + ' ' + v : v; }).concat(partsText(entry));
  const amount = (fields) => ENTRY_AMOUNTS.map((f) => _chipFeldText(fields, f)).find(Boolean) || '';
  const own = (fields) => Object.fromEntries(ENTRY_KEYS.filter((k) => k !== 'text' && _eigenerWert(fields || {}, k) !== undefined).map((k) => [k, _chipFeldText(fields, k)]));
  const rows = plan.entries.map((e) => ({ entry: e, text: String(e.text || ''), fields: own(e.fields), parts: _entryParts(e.parts) }));
  const withDifference = (text, mine, others) => [text].concat(once(mine.filter((t, i) => t && others.some((o) => o[i] !== t))).filter((t) => !text.includes(t))).join(line.textSeparator);
  const texts = rows.map((r) => withDifference(r.text, besideText(r.fields, r.parts), rows.filter((o) => key(o.text) === key(r.text)).map((o) => besideText(o.fields, o.parts))));
  const meant = new Set(texts.map(key)), seen = new Set(), taken = new Set();
  const same = (c, fields) => Object.keys(fields).every((f) => _chipFeldText(c, f) === fields[f]);
  const noContradiction = (c, fields, names) => names.every((f) => !_chipFeldText(c, f) || _chipFeldText(c, f) === _chipFeldText(fields, f));
  // The old entries per line. What a line of the document says itself is no old entry.
  const old = rows.map((r) => (r.text ? [{ text: r.text, fields: r.fields }].concat(r.entry.earlier || []) : []).flatMap((e) => (meant.has(key(e.text)) ? []
    : list.map((c, k) => k).filter((k) => list[k] && !list[k].code && key(list[k].text) === key(e.text) && amount(list[k]) === amount(e.fields) && noContradiction(list[k], own(e.fields), Object.keys(r.fields)))
      .map((k) => ({ k, amount: amount(e.fields) })))));
  const meaning = (k) => old.filter((o) => o.some((e) => e.k === k)).length;
  return rows.map((r, i) => {
    if (!r.text) return { ...r, at: -1, correct: false, former: '' };
    const numbered = (t) => { let n = 1, next = t; while (seen.has(key(next))) next = t + ' (' + (++n) + ')'; return next; };
    let text = numbered(texts[i]);
    let at = list.findIndex((c) => c && key(c.text) === key(text) && noContradiction(c, r.fields, beside.map((b) => b.field)));
    if (at < 0) at = list.findIndex((c, k) => c && !taken.has(k) && same(c, r.fields) && (!partsText(r.parts) || partsText(c) === partsText(r.parts)));
    if (at < 0) {   // the same text, but another strength, number, form or unit: another medicine, and the text says the difference
      const others = list.filter((c) => c && key(c.text) === key(text)).map((c) => besideText(c, c));
      if (others.length) text = numbered(withDifference(text, besideText(r.fields, r.parts), others));
    }
    seen.add(key(text)); taken.add(at);
    const left = old[i].filter((e) => e.k !== at);
    if (at < 0 && left.length === 1 && meaning(left[0].k) === 1) return { ...r, text, at: left[0].k, correct: true, former: left[0].amount === amount(r.fields) ? '' : left[0].amount || String(list[left[0].k].text) };
    const named = left.map((e) => (e.amount ? [_chipFeldText(list[e.k], 'name') || r.fields.name, e.amount].join(line.textSeparator) : String(list[e.k].text)));
    return { ...r, text, at, correct: false, former: listed(once(named)) };
  });
}
// The list that the document goes into, as the depot holds it.
function _scanHeldList(line) {
  const area = _areaOfField(line.feld), held = area && data && data.sektoren && _eigenerWert(_eigenerWert(data.sektoren, area) || {}, line.feld);
  return Array.isArray(held) ? held : [];
}
// Writes the entries of the document into the list of the format.
function scanApply(id, plan) {
  if (!data) throw new Error('scan:no-depot');
  if (!plan || !Array.isArray(plan.entries)) throw new Error('scan:plan-invalid');
  const line = formatAngaben(id), { feld: fieldId, kurzname } = line, area = _areaOfField(fieldId);
  if (!area) throw new Error('scan:no-field');
  let list = _scanHeldList(line).slice(), added = 0, present = 0, completed = false;
  for (const { text, fields, parts, at, correct } of _scanMatch(line, plan, list)) {
    if (!text) continue;
    const filled = Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
    if (correct) {
      const rest = Object.fromEntries(Object.entries(list[at]).filter(([k]) => _eigenerWert(fields, k) === undefined));
      list[at] = { ...rest, text, ...filled, ...parts }; added++; continue;
    }
    if (at < 0) { list = chipListeMitNeuem(list, { text, ...filled, ...parts }); added++; continue; }
    present++;
    // The same document, read before: the entry gets the fields it lacks. What it has stays.
    const own = _entryParts(list[at]);
    const missing = Object.entries(filled).filter(([k]) => !_chipFeldText(list[at], k)).concat(Object.entries(parts).filter(([k]) => !own[k]));
    if (missing.length) { list = list.slice(); list[at] = { ...list[at], ...Object.fromEntries(missing) }; completed = true; }
  }
  // BMP-UEBERNAHME-OHNE-HERKUNFT (12.11.2026): the import carries its provenance like every other; the source is the issuer of the document.
  const herkunft = { eingabeArt: 'import', quelle: String(plan.issuer || '').trim() || kurzname };
  if (added || completed) sektorFeldSetzen(area, fieldId, list, herkunft);
  return { added, present };
}
/* coding.display eines codierten Eintrags (26.09.2026). Trägt eine eingebaute Liste mit derselben System-URI
   anzeigeNameEigen (die Code-Listen-Region führt das je System), bleibt der Begriff des Systems unverändert: nur der
   quellBegriff der Liste, ist keiner bekannt, fehlt display — auch für einen fremden Code desselben Systems. Die eigene
   Bezeichnung wird nie als Begriff des Systems ausgegeben. Sonst (amtliche deutsche Namen) bleibt die Anzeige display.
   Kein System ist hier namentlich kodiert (tests/andock-code.test.js). Gehalten von der Probe zur Nutzung des GPS-Begriffs. */
function _codingAnzeige(system, code, anzeigeName) {
  const listen = Object.values(CODE_LISTEN).filter(l => l.uri === system);
  if (!listen.some(l => l.anzeigeNameEigen)) return anzeigeName;
  for (const l of listen) {
    const t = l.daten.find(d => d.code === code);
    if (t && t.quellBegriff) return t.quellBegriff;
  }
  return null;
}
/* Ein Feld, das von Text zur Liste wurde (Schema 111): der Text wird unverändert Zeile 1 in dem Unterfeld, das das Template an der
   Felddefinition mit `ausText` nennt. Welches Feld das betrifft und wohin der Text geht, sagt allein das Template (der Kern nennt kein
   Feld; Entscheidung 09.12.2026: der Kern hat keine Inhalte). Ein Listenfeld ohne `ausText` bleibt, wie es ist: ein geratenes
   Unterfeld wäre Verlust an der Bedeutung (13.12.2026). Probe: tests/ips-einlesen-migration.test.js [Migration·nur erklärte Felder]. */
function _listenUnterfeldFuerText(def) {
  if (!def || def.typ !== 'liste' || !Array.isArray(def.unterFelder) || typeof def.ausText !== 'string' || !def.ausText) return null;
  return def.unterFelder.some((u) => u && u.id === def.ausText) ? def.ausText : null;
}
/* Herkunft bleibt (13.12.2026, Befund MIGRATION-111-HERKUNFT-VERLOREN): aus genau einem Text wird genau eine Zeile mit genau
   diesem Text, der Feldstempel gehört also eindeutig zu ihr. Die Zeilen-Kennung folgt aus Depot, Bereich und Feld wie beim
   Altbestand (_chipKennungHerleiten, Stufe 104; ohne depotUUID zufällig), und an die Stempelkette des Felds wird eine unveränderte
   Kopie des jüngsten Stempels mit eintragId und herleitung 'schema-111' angehängt: nur anhängen, kein neuer Akteur, ohne
   Feldstempel keine Kopie. Probe: tests/ips-migration-111-herkunft.test.js. */
function _feldTextZuListe(ziel, depotKennung) {
  const herleitung = 'schema-111';   // Merkmal der Stufe: in der Zeilen-Kennung und an der Stempelkopie
  const sek = ziel && ziel.sektoren;
  if (!sek || typeof sek !== 'object') return;
  for (const [sektorId, s] of Object.entries(sek)) {
    if (!s || typeof s !== 'object') continue;
    for (const feldId of Object.keys(s)) {
      const texts = Array.isArray(s[feldId]) && s[feldId].some(_isText);   // a list with bare texts as rows
      if ((typeof s[feldId] !== 'string' && !texts) || _isInnerKey(feldId)) continue;
      const unterfeld = _listenUnterfeldFuerText(feldDefFuer(sektorId, feldId));
      if (!unterfeld) continue;
      const idAt = (i) => ((typeof depotKennung === 'string' && depotKennung)
        ? _chipKennungHerleiten(depotKennung + '\u0000' + sektorId + '\u0000' + feldId + '\u0000' + herleitung, i) : uuidV4());
      if (texts) { s[feldId] = s[feldId].map((row, i) => (_isText(row) ? { id: idAt(i), [unterfeld]: row } : row)); continue; }
      if (!s[feldId].trim()) { delete s[feldId]; continue; }
      const id = idAt(0);
      s[feldId] = [{ id, [unterfeld]: s[feldId] }];
      const u = ziel.urheberschaft && ziel.urheberschaft[sektorId];
      const kette = u && Array.isArray(u[feldId]) ? u[feldId] : null;
      const jungster = kette && kette.length ? kette[kette.length - 1] : null;
      if (jungster && typeof jungster === 'object' && !jungster.eintragId) {
        kette.push(Object.assign({}, jungster, { eintragId: id, herleitung }));   // append-only
      }
    }
  }
}
/* FORMATE KOMMEN AUS MODULEN (Kern raus, Klasse 5, 19.12.2026; Entscheidung „Alles raus aus dem Kern“, U2-ADR-146 Nr. 1/2, U2-ADR-530).
   Welche Formate es gibt, wie sie heißen, welcher Bereich, MIME, Endung und welche Felder an welches Ziel gehen, steht in Format-Modulen:
   `formatEintrag` (ein Format mit seinem Export- und/oder Import-Teil) und `formatZuordnung` (eine Zuordnungstabelle). Der Produktbau setzt
   sie in die zwei Steckplätze unten; das Gerüst trägt keines. Der Kern hält nur die Mechanik: je Name eine Funktion (bauen, erkennen, lesen,
   wandeln), in FORMAT_MECHANIK. Ein Modul nennt sie mit Namen (`{ wandler: '<name>@1' }`, `{ getter: '<name>@1' }`), nie als Code. Bausteine mit Angaben
   (FORMAT_BAUSTEINE) bekommen sie aus dem Modul: `{ wandler: '<name>@1', mit: { … } }` (Erkennungsmuster, Spalten, Zielbereich).
   Ein Name, den der Kern nicht kennt, lässt den Eintrag fallen (FORMAT_MODUL_VERWORFEN), statt zu raten. Texte stehen als Schlüssel des
   Textsatzes (`texte` einmal beim Laden, `texteGetter` bei jedem Zugriff). Probe: tests/kern-raus-format-modul-probe.test.js. */
/* AB_WERK_FORMAT_EINTRAEGE:BEGIN */
const AB_WERK_FORMAT_EINTRAEGE = Object.freeze([]);
/* AB_WERK_FORMAT_EINTRAEGE:END */
/* AB_WERK_FORMAT_ZUORDNUNGEN:BEGIN */
const AB_WERK_FORMAT_ZUORDNUNGEN = Object.freeze([]);
/* AB_WERK_FORMAT_ZUORDNUNGEN:END */
const FORMAT_MODUL_VERWORFEN = [];
/* FORMAT FILES (U2-ADR-146, addendum 2026-12-23). The code that reads or writes one format lives in formats/<format>.js, not in the kernel. The
   build puts the files named by the recipe between the two markers (tools/lib/format-code.js); in this source file the table is empty.
   Nothing is added at run time, and a loaded module never brings code. A file is one function: it gets FORMAT_KERNEL and returns tables of pure
   functions. It sees no depot, no storage, no network, no key and no page; details of the person reach it only through FORMAT_INPUTS, already
   filtered here. The build rejects a file that uses any other name. Probe: tests/format-code.test.js. */
/* FORMAT-CODE:BEGIN — filled by the build from formats/ (tools/lib/format-code.js); empty in the source file. */
const FORMAT_CODE_FILES = Object.freeze({});
/* FORMAT-CODE:END */
const FORMAT_KERNEL = Object.freeze({
  ownValue: (map, key) => _eigenerWert(map, key),
  now: () => new Date(),
  product: () => Object.freeze({ name: _markeName(), domain: _markeDomain(), language: _sprachBasisSprache() }),
  // A text that the row of the format names (`texte`), in the language of the product, whatever the surface shows; '' without one.
  productText: (format, key) => { const text = _sprachBasis()['strings:' + _eigenerWert(formatAngaben(format).texte || {}, key) + '.text']; return typeof text === 'string' ? text : ''; },
  // The same in the language of the surface; '' without one, never an identifier.
  surfaceText: (format, key) => _textOr(_eigenerWert(formatAngaben(format).texte || {}, key), ''),
  languages: () => Object.freeze([...new Set([textsatzSpracheAktiv(), _sprachBasisSprache()].filter(Boolean))]),   // of the surface, then of the product
  listed: (entries) => listed(entries),   // an enumeration that a person reads, in the language of the surface
  listedAsData: (entries) => listedAsData(entries),   // several values in one field of a file, the same in every language
  labelled: (label, content) => labelled(label, content),   // a label with its content, for a person to read
  labelledAsData: (label, content) => labelledAsData(label, content),   // the same in a stored text, with the same signs in every language
  listedGroups: (entries) => listedGroups(entries),   // entries that are enumerations themselves
  listedGroupsAsData: (entries) => listedGroupsAsData(entries),
  townLine: (code, town) => _townLine(code, town),   // postcode and town in the order of the legal area
  parseJson: (text) => _jsonParse(text),
  disclosedClaims: (text) => _calledFormat('signedClaims', 'read')(text),   // the compact form with selective disclosure (crypto/); one that somebody else signed is refused by name
  base64UrlText: (text) => { try { return _jwsB64uToString(text); } catch (e) { return ''; } },
  // No function for a single detail: the field comes from the mapping table (`fields`), and a date is checked by the rules of its field.
  calendarDate: (text, field, area) => _dateForReader(text, field, area),
  settings: (format) => _frozenCopy(formatAngaben(format)),
  fields: (table, target, part) => Object.freeze(_abbildungFelder(formatZuordnung(table), target, part)),   // the field ids that a mapping table names
  area: (format) => { const id = formatBereich(format); return id && _bereichGefuehrt(id) ? id : ''; },
  fieldOf: (field, area) => _fieldForReader(field, area),
  codeSystem: (uri) => kanonischesCodeSystem(uri),
  detailText: (text) => (_chipAngabeTextGueltig(text) ? text : ''),
  plainText: (markup) => _narrativeKlartext({ div: markup }),
  newId: () => uuidV4(),
  companion: () => _documentCompanion(),   // the sentences of a document per language, and the table that maps details to elements
  terms: (name) => _frozenCopy(_eigenerWert(TERMINOLOGY, name) || null),   // terms of foreign code systems, as the terminology module registered them
  codeName: (list, code) => _termOfList(list, code),
  dayText: (day, pattern) => _dayByPattern(day, pattern),   // a day in the notation of a language; without a rule as it stands
  dayShown: (day) => datumAnzeigen(day) || String(day || ''),   // a day as the surface writes it
  dosageText: (resource, element) => _calledFormat('document', 'dosage')(JSON.stringify({ resource, element })),   // the dosages under `element` as one text
  resultParts: (resource) => _calledFormat('document', 'result-parts')(JSON.stringify(resource)),   // name and values of a foreign result, by the reader of documents
  // One entry of a foreign document as the depot would take it, and its text as the depot shows it (name from the code list of the field).
  entry: (resource, format) => _frozenCopy(_calledFormat('document', 'entry')(resource, format)),
  listText: (field, entry) => _listEntryText(field, entry),
  keyAllowed: (name) => _FORMAT_PFAD_VERBOTEN.indexOf(name) < 0,   // a name from a file may become a key of an object
  valueAt: (value, path) => _formatPfadLesen(value, path),
  jsonText: (value) => JSON.stringify(value),
  streamLimits: (limits) => _stromGrenzen(limits),
  utf8Stream: () => _utf8Stream(),
  readInWrongEncoding: (text) => _readInWrongEncoding(_formatText(text)),
});
/* What a template says about a field, for a reader: the area that carries it (`area`, or the one found by the field), whether the depot keeps that
   area, the label, the details that the template declares, and how many further codes and parts one entry holds. No detail of the person. */
function _fieldForReader(field, area) {
  const id = area || _areaWithField(field) || '', def = id ? feldDefFuer(id, field) : null;
  return Object.freeze({ area: id, kept: !!id && _bereichGefuehrt(id), label: def ? def.label : field,
    details: Object.freeze(chipAngabenDef(id, field).map((a) => a.id)), furtherCodes: CHIP_WEITERE_CODES_MAX, parts: ENTRY_PARTS_MAX });
}
/* A date from a file, or ''. Without a field a date may lack the day or the month (2024, 2024-05). With a field the rules of that field in its
   area count (`keineZukunft`, `datumJahrMin`); they come from the area module. */
function _dateForReader(text, field, area) {
  if (field === undefined) return _kalenderDatum(text) ? text : '';
  const def = feldDefFuer(area, field);
  return def && _datumPlausibel(text, !!def.keineZukunft, def.datumJahrMin) ? text : '';
}
function _dayByPattern(day, pattern) {
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || '')), parts = _datumsmusterTeile(pattern || undefined);
  return t && parts ? _datumsmusterSetzen(parts, { j: t[1], m: t[2], t: t[3] }, false) : String(day || '');
}
let _documentCompanionCopy = null;
function _documentCompanion() { return _documentCompanionCopy || (_documentCompanionCopy = _frozenCopy(AB_WERK_BEGLEITTEXT || {})); }
/* The unchanged term of a code in a built-in list, or ''. */
function _termOfList(list, code) {
  const l = liesCodeListe(list), entry = l && l.daten.find((x) => x.code === code);
  return (entry && entry.quellBegriff) || '';
}
/* Data from a module as a frozen copy, so that a format file cannot change the module. */
function _frozenCopy(value) {
  if (Array.isArray(value)) return Object.freeze(value.map(_frozenCopy));
  if (!value || typeof value !== 'object') return value;
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, part]) => [key, _frozenCopy(part)])));
}
/* Whose details a format file may write: the own ones or the contacts. The format module names the area (`sektor`), a format file never does; which area
   holds the person and which the contacts is said by the module of the areas. `withheld` is the number of entries that the person holds back; the PDF
   names it. */
const FORMAT_AREAS = Object.freeze({
  person: Object.freeze({ read: (format) => _releasedIdentity(format), withheld: () => 0 }),
  menschen: Object.freeze({ read: (format, opt) => _releasedPeople(format, opt), withheld: () => _withheldPeople().length }),
});
/* What a format file may write, filtered by the kernel before the call. `def` is the format that the module describes, `format` the id of the
   format file that asks: its mapping tables say which details go out, and to which property. */
const FORMAT_INPUTS = Object.freeze({
  dueDates: (def, format) => _releasedDueDates(format),
  lists: (def, format) => _releasedLists(format),
  area: (def, format, opt) => _formatArea(def).read(format, opt),
  heldDocument: (opt) => _releasedHeldDocument(opt),
  foreignText: (text) => String(text == null ? '' : text),   // the text of a document of someone else, never of the depot; a reader that throws stops the caller
  finished: (value) => _frozenCopy(value),   // a finished value of the kernel, already through the gate of the export; what is held back is not in it
  summary: (opt, format) => _releasedSummary(opt, format),
  summarySections: (opt, format) => _frozenCopy({ language: opt.sprache, fields: _releasedSummaryFields(opt, format) }),
  cardSummary: (now, format) => _releasedCardSummary(now, format),
  custody: (opt, format) => _releasedCustody(opt, format),
  ownDeclaration: (given) => _frozenCopy(given),   // what the person declared towards someone, laid out by declarationRecord
});
