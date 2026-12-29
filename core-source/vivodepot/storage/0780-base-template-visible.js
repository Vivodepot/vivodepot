
// Sichtbarkeits-Entscheidung des Render-Guards als testbare Einheit (tolerant vs. scharf).
function _basisVorlageSichtbar(id, scharf) {
  return !scharf || _gepruefteBasisVorlagen.has(id) || _veralteteBasisVorlagen.has(id);
}

// 1F/b1: Ablauf-Vorwarnung. _basisAblaufFaellig ist rein (testbar): Warntext, wenn das früheste
// gültige Basis-Cert-Ablaufdatum innerhalb der Schwelle liegt, sonst null. _basisAblaufFruehWert gibt
// das gemerkte Datum für Tests frei. _basisAblaufBannerVielleicht zeigt den persistenten Banner (Boot).
const _BASIS_ABLAUF_WARN_TAGE = productInterval('officialTemplateExpiryWarningDays');
function _basisAblaufFruehWert() { return _basisAblaufFrueh; }
function _basisAblaufFaellig(ablaufISO, jetzt) {
  if (!ablaufISO) return null;
  const ende = new Date(ablaufISO); if (isNaN(ende.getTime())) return null;
  const j = jetzt ? new Date(jetzt) : new Date();
  const tage = (ende.getTime() - j.getTime()) / 86400000;
  if (tage > _BASIS_ABLAUF_WARN_TAGE) return null;
  return (STRINGS.amtlicheVorlagenAblaufWarnung || '').replace('{datum}', _datumDeutsch(ende.toISOString().slice(0, 10)));
}
function _basisAblaufBannerVielleicht() {
  if (typeof document === 'undefined') return;
  const msg = _basisAblaufFaellig(_basisAblaufFrueh);
  if (!msg) return;
  const el = document.getElementById('basis-ablauf-banner'); if (!el) return;
  const t = el.querySelector('.bab-text'); if (t) t.textContent = msg;
  const x = document.getElementById('basis-ablauf-x');
  if (x) x.setAttribute('aria-label', STRINGS.d37NamenlosWeg);   // A2/U2-ADR-112: aria-label aus STRINGS statt statischem Markup
  if (x && !x._gebunden) { x._gebunden = true; x.addEventListener('click', () => { el.hidden = true; }); }
  el.hidden = false;
}

/* ── 1E Schritt 1b (U2-ADR-040): Inhalts-Bindung — die geprüfte templateJws-Nutzlast muss GENAU den
   eingebetteten Vorlage-Inhalt abdecken. Ohne das bewiese die Signatur nur „es existiert eine Treuhand-
   Signatur", nicht „dies ist der unveränderte amtliche Text". Vergleich KANONISCH (rekursiv schlüssel-
   sortiert), nicht über rohes JSON.stringify: Objekt-Schlüssel order-unabhängig, felder-Array-Reihenfolge
   bleibt signifikant. Kein Reihenfolge-Risiko (AAD-Klasse). */
function _kanonischJSON(x) {
  if (Array.isArray(x)) return '[' + x.map(_kanonischJSON).join(',') + ']';
  if (x && typeof x === 'object') {
    return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + _kanonischJSON(x[k])).join(',') + '}';
  }
  return JSON.stringify(x === undefined ? null : x);
}
// Der signatur-gebundene Inhalt einer Vorlage: nur die inhaltstragenden Felder, keine Metadaten
// (id/name/sektor/behoerde/templateJws). Nur definierte Felder.
function _basisInhalt(x) {
  const o = {};
  if (x) for (const k of ['felder', 'wortlaut', 'wortlautQuelle', 'wortlautQuelleBroschuere']) if (x[k] !== undefined) o[k] = x[k];
  return o;
}
function _basisInhaltMatcht(a, b) {
  return _kanonischJSON(_basisInhalt(a)) === _kanonischJSON(_basisInhalt(b));
}

/* ── Anwenden: schreibt über den GESTEMPELTEN Pfad mit Import-Provenienz ──────
   Merge-Disziplin (s. o.). `optionen`:
     - auswahl: Array|Set von "sektorId/feldId" der zu übernehmenden Konflikt-Felder
     - alleKonflikte: true → alle Konflikte übernehmen (Voll-Wiederherstellung / Test)
   Liefert eine Zusammenfassung { gesetzt, uebersprungen, listen, konflikteOffen }. */
/* The person behind an entry with the same name in the list (13.11.2026). `dates` are the fields that tell two persons of one name apart, a day or
   only a year; the format module names them (`gleichesKind`). Without them nobody counts as the same person, a new entry is made. */
function _samePersonFind(sektorId, feldId, person, dates) {
  const rows = feldRohwert(sektorId, feldId);
  if (!Array.isArray(rows) || !person || !Array.isArray(dates) || !dates.length) return null;
  const name = String(person.name || '').trim().toLowerCase(), when = (x) => dates.map((k) => x[k]).find(Boolean) || '';
  for (const z of rows) {
    const ref = z && z.person && z.person.ref;
    const p = ref && Array.isArray(data.menschen) ? data.menschen.find((x) => x && x.id === ref) : null;
    if (!p || String(p.name || '').trim().toLowerCase() !== name) continue;
    if (when(p) && when(person) && when(p) !== when(person)) continue;
    return p;
  }
  return null;
}
// The details that an import may add to a present person: a closed list of three. A module names the fields, but it cannot widen the list, so no
// file changes a mark of the person (for example that somebody is not to be exported).
const PERSON_IMPORT_DETAILS = Object.freeze(['born', 'bornYear', 'bornIn']);
function _personImportFields(person) { return PERSON_IMPORT_DETAILS.map(personField).filter((k) => k && Object.prototype.hasOwnProperty.call(person || {}, k)); }
// Complete, never overwrite: only empty fields of the present person are filled.
function _personFillEmpty(present, person) {
  for (const k of _personImportFields(person)) {
    if ((present[k] == null || present[k] === '') && person[k] != null && person[k] !== '') present[k] = String(person[k]);
  }
}
/* Dieselbe Instrument-Zeile: gleiches Instrument, und jede Angabe der eingelesenen Zeile steht so schon da. Ein Verweis gleicht nach
   Kennung, wenn beide Seiten eine tragen, sonst nach Namen (eingelesen kommt eine Person oft als Name, im Depot steht sie als Verweis);
   eine Personenliste gleicht, wenn beide Seiten dieselben nennen. `jePerson`: ein KBV-Bündel nennt von den Bevollmächtigten nur eine, dort
   genügt, dass sie in der Zeile steht. Was anders ist, ist eine andere Zeile: im Zweifel eine zu viel, nie eine still verloren.
   Probe: tests/import-vorsorge-zeile-andere-angabe.test.js. */
function _instrumentZeileGleich(r, e, jePerson) {
  if (!r || !e || instrumentTypeOf(r) !== instrumentTypeOf(e)) return false;
  // Every field of persons that an engine of the module names, whatever the kind of the row.
  const typeField = instrumentTypeField(), personsFields = Object.values(_VORSORGE_ABLAUF.motoren || {}).map((m) => m && m.personsField).filter(Boolean);
  const rest = _rowWithoutId(e);
  return Object.keys(rest).every((k) => k === typeField || _rowDetailSame(r[k], rest[k], jePerson && personsFields.includes(k)));
}
function _rowWithoutId(row) { const copy = Object.assign({}, row); delete copy.id; return copy; }
// The same detail in two rows: `held` from the depot, `read` from the file; `part`: it is enough that the persons named are among them.
function _rowDetailSame(held, read, part) {
  const objekt = (x) => !!x && typeof x === 'object';
  // Die eigene Datei nennt eine private Person „Privat“: hier steht sie mit ihrem Verweis, es ist dieselbe Zeile und keine zweite.
  const istPrivat = (p) => !!(p && p.ref && ((data && data.menschen) || []).some((m) => m && m.id === p.ref && personWithheld(m)));
  const eins = (a, b) => {
    if (!objekt(a) || !objekt(b) || !(a.ref || a.override) || !(b.ref || b.override)) return JSON.stringify(a) === JSON.stringify(b);
    if (a.ref && b.ref && !a.override && !b.override) return a.ref === b.ref;
    const n = personName(b, true);
    return !!n && (n === personName(a, true) || (n === STRINGS.kontaktNichtMitgebenLabel && istPrivat(a)));
  };
  if (Array.isArray(held) && Array.isArray(read)) return (part || held.length === read.length) && read.every((y) => held.some((x) => eins(x, y))) && (part || held.every((x) => read.some((y) => eins(x, y))));
  return (objekt(held) || objekt(read)) ? eins(held, read) : String(held == null ? '' : held) === String(read == null ? '' : read);
}
/* One identifier per row (finding IMPORT-LISTENZEILE-DOPPELT, 23.12.2026): if a list holds the same identifier more than once, the first row keeps
   it and every further row gets it with its number (k1, k1.2, k1.3). Made from the identifier and the order, not at random: two devices give the
   same one. No row is dropped, no content changes; without equal identifiers the list itself comes back. */
const _hasRowId = (e) => _istJsonObjekt(e) && _isText(e.id);
function _rowsWithOwnId(rows) {
  const withId = rows.filter(_hasRowId), held = new Set(withId.map((e) => e.id)), seen = new Set();
  if (held.size === withId.length) return rows;
  return rows.map((e) => {
    if (!_hasRowId(e)) return e;
    if (!seen.has(e.id)) { seen.add(e.id); return e; }
    let n = 2;
    while (held.has(_sectorField(e.id, n))) n++;
    const id = _sectorField(e.id, n);
    held.add(id); seen.add(id);
    return Object.assign({}, e, { id });
  });
}
/* When a depot is opened, for every list of an area, a docked one too. A second run changes nothing. References to the old identifier (document,
   question) keep meaning the first row, as before. Every row keeps its provenance: the separated one gets a copy of the latest stamp of the old
   identifier, otherwise a row from a checked certificate would count as entered by hand. The copy counts as checked only if every stamp of the
   identifier does; with mixed stamps it is open which row was meant. `herleitung` names the old identifier. */
function _depotSeparateRowIds(target) {
  const areas = target && _istJsonObjekt(target.sektoren) ? target.sektoren : {};
  for (const [areaId, area] of Object.entries(areas)) {
    if (!_istJsonObjekt(area)) continue;
    for (const fieldId of Object.keys(area)) {
      const before = area[fieldId];
      if (!Array.isArray(before)) continue;
      const after = _rowsWithOwnId(before);
      if (after === before) continue;
      area[fieldId] = after;
      const chain = ((target.urheberschaft || {})[areaId] || {})[fieldId];
      if (Array.isArray(chain)) after.forEach((e, i) => {
        if (e === before[i]) return;
        const all = chain.filter((st) => st && st.eintragId === before[i].id);
        if (!all.length) return;
        const copy = Object.assign({}, all[all.length - 1], { eintragId: e.id, herleitung: before[i].id });
        if (!all.every((st) => st.verifiziert === true)) { delete copy.verifiziert; delete copy.bestaetigtVon; }
        chain.push(copy);
      });
      /* A reference to a kind of row (row-references of the module) finds the first row of that kind with the identifier, not the first row: where
         that row was separated, the reference moves along. */
      for (const kind of _ROW_REFERENCE_KINDS) {
        const def = ROW_REFERENCES[kind];
        if (def.area !== areaId || def.list !== fieldId) continue;
        before.forEach((r, i) => {
          if (after[i] === r || !_rowIsOfKind(def, r) || before.findIndex((x) => _rowIsOfKind(def, x) && x.id === r.id) !== i) return;
          _rowReferencesMove(areas, kind, r.id, after[i].id);
        });
      }
    }
  }
}
// A list of an import by its role in the area: the persons, the precautionary documents.
function _isPersonsList(l) { return bereichFeldHatRolle(l.sektorId, l.feldId, 'personenListe'); }
function _isInstrumentsList(l) { return bereichFeldHatRolle(l.sektorId, l.feldId, 'instrumenteListe'); }
// The key of a choice in the preview of an import: area, field and, for a row, its place or identifier.
function _importKey(...parts) { return parts.join('/'); }
/* The rows of an imported list against the depot, by identifier (finding IMPORT-LISTENZEILE-DOPPELT). `added` are not here yet; `same` stand here
   with every detail of the file; `differing` say something else, and the person decides in the preview (`key` is the key of the choice). An empty
   detail of the file is no difference. Persons go their own way. Reads only.
   Compared are only the files of Vivodepot itself (`ownIds`, set by the two readers of the kernel): the identifier of another format says nothing
   here. If it meets a present one by chance, the new row gets its own.
   Probe: tests/import-eigene-datei-zweimal.test.js. */
function _importListMatch(l) {
  const rows = Array.isArray(l && l.eintraege) ? l.eintraege : [];
  const out = { added: [], same: [], differing: [] };
  if (!data || _isPersonsList(l)) { out.added = rows; return out; }
  const held = _eigenerWert(_eigenerWert(data.sektoren || {}, l.sektorId) || {}, l.feldId), present = Array.isArray(held) ? held : [];
  const field = feldDefFuer(l.sektorId, l.feldId) || _angedockteFeldDef(l.sektorId, l.feldId, data) || {};
  const refParts = _listenRefUnterfelder(l.sektorId, l.feldId);
  for (const raw of _rowsWithOwnId(rows)) {
    const e = _importEintragRefNorm(refParts, raw);
    const index = (_hasRowId(e) && !e._person) ? present.findIndex((r) => r && r.id === e.id) : -1;
    if (index < 0) { out.added.push(raw); continue; }
    if (!l.ownIds) { out.added.push(_rowWithoutId(raw)); continue; }
    const old = present[index];
    const other = Object.keys(_rowWithoutId(e)).filter((k) => !_isInnerKey(k) && _importWertBelegt(e[k]) && !_rowDetailSame(old[k], e[k]));
    if (!other.length) { out.same.push(raw); continue; }
    /* Rows of precautionary documents stand side by side (U2-ADR-096): another power of attorney replaces none, it is added with its own identifier.
       So is a row from a signed certificate: laid over the present one, a detail of the person beside it would count as checked. */
    if (l.signiert || _isInstrumentsList(l)) {
      if (present.some((x) => _instrumentZeileGleich(x, e))) out.same.push(raw); else out.added.push(_rowWithoutId(raw));
      continue;
    }
    const parts = (field.unterFelder || []).filter((u) => u && other.includes(u.id));
    const text = (z) => listed(parts.map((u) => labelled(feldAusgabeBeschriftung(u), feldWertText(u, z[u.id]))));
    const details = {}, rest = Object.assign({}, old);   // the name says only what is the same; the rest stands in the old and the new text
    for (const k of other) { details[k] = e[k]; delete rest[k]; }
    out.differing.push({ key: _importKey(l.sektorId, l.feldId, e.id), index, details,
      label: listed([l.label || field.label, _eintragZeileText({ ort: { sektorId: l.sektorId, feldId: l.feldId, field } }, rest)].filter(Boolean)), altText: text(old), neuText: text(e) });
  }
  return out;
}
/* IMPORT-GATE-INSTRUMENT-SCHLUCKT / IMPORT-REGISTER-SCHLUCKT (31.10.2026, MITTEL): zwei Stellen in `importAnwenden` füllen nur
   leere Felder — eine Instrument-Zeile aus einem Gate trifft auf eine vorhandene Zeile desselben Instruments, eine Person des
   Registers mit bekannter id. Ein abweichender Wert in einem belegten Feld blieb dabei ohne Spur liegen. Der Bestand bleibt weiter
   stehen (Import überschreibt nie still), aber die Abweichung wird hier VOR dem Schreiben erhoben: die Vorschau zeigt sie, das
   Ergebnis von `importAnwenden` nennt sie (`abweichendNichtUebernommen`). Reine Funktion, ändert `data` nicht.
   Probe: tests/import-merge-schluckt.test.js. */
function _importWertGleich(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function _importWertBelegt(w) { return w != null && w !== '' && !(Array.isArray(w) && !w.length); }
// Eine Abweichung an einer Person nennt das Feld mit seiner Beschriftung aus dem Register und den Wert so, wie das Register ihn
// zeigt (Gegenlesung 30.11.2026). Felder ohne Unterfeld im Register (innere Felder) werden nicht gemeldet.
function _importPersonAbweichung(name, k, bisher, datei) {
  const uf = (MENSCHEN_REGISTER_FELD.unterFelder || []).find((u) => u && u.id === k);
  if (!uf) return null;
  return { art: 'person', titel: listed([name, feldAusgabeBeschriftung(uf) || k]), feld: k, bisher: feldWertText(uf, bisher), datei: feldWertText(uf, datei) };
}
function importAbweichungenNichtUebernommen(plan) {
  const raus = [];
  if (!data || !plan) return raus;
  const instrumente = _vorsorgeZeilen();
  for (const l of (plan.listen || [])) {
    if (!_isInstrumentsList(l)) continue;
    for (const e of (l.eintraege || [])) {
      if (!e || !e._ausGate) continue;
      const vorhanden = instrumente.find(r => r && instrumentTypeOf(r) === instrumentTypeOf(e));
      if (!vorhanden) continue;
      for (const k of Object.keys(e)) {
        if (k === instrumentTypeField() || k === 'id' || k === '_ausGate') continue;
        if (!_importWertBelegt(vorhanden[k]) || !_importWertBelegt(e[k]) || _importWertGleich(vorhanden[k], e[k])) continue;
        const uf = _instrumentUnterfeldDef(k);
        raus.push({ art: 'instrument', titel: listed([_instrumentTypLabel(instrumentTypeOf(e)), uf.label || k]), feld: k,
          bisher: feldWertText(uf, vorhanden[k]), datei: feldWertText(uf, e[k]) });
      }
    }
  }
  // Dieselbe Klasse an der dritten Stelle (30.11.2026): ein Kind aus einer Geburtsurkunde trifft auf ein Kind gleichen Namens und
  // Geburtsdatums in der Liste; _personFillEmpty füllt nur leere Felder, ein abweichender Geburtsort blieb ohne Spur.
  for (const l of (plan.listen || [])) {
    if (!bereichFeldHatRolle(l.sektorId, l.feldId, 'schutzbefohleneListe')) continue;
    for (const e of (l.eintraege || [])) {
      if (!e || !e._gleichesKind || !e._person) continue;
      const da = _samePersonFind(l.sektorId, l.feldId, e._person, e._gleichesKind);
      if (!da) continue;
      for (const k of _personImportFields(e._person)) {
        if (!_importWertBelegt(da[k]) || !_importWertBelegt(e._person[k]) || String(da[k]) === String(e._person[k])) continue;
        const a = _importPersonAbweichung(da.name || e._person.name, k, da[k], e._person[k]);
        if (a) raus.push(a);
      }
    }
  }
  const menschen = Array.isArray(data.menschen) ? data.menschen : [];
  for (const p of (plan.register || [])) {
    if (!p || !p.id) continue;
    const da = menschen.find(m => m.id === p.id);
    if (!da) continue;
    for (const k of Object.keys(p)) {
      if (k === 'id') continue;
      if (!_importWertBelegt(da[k]) || !_importWertBelegt(p[k]) || _importWertGleich(da[k], p[k])) continue;
      const a = _importPersonAbweichung(da.name || p.name, k, da[k], p[k]);
      if (a) raus.push(a);
    }
  }
  return raus;
}
function importAbweichungZeile(a) {
  // In einem Durchgang und per Funktion: ein Wert mit $-Mustern oder {bisher}/{datei} im Text bleibt wörtlich (Gegenlesung 30.11.2026).
  return STRINGS.importAbweichendZeile.replace(/\{(titel|bisher|datei)\}/g, (_, k) => String(a[k] == null ? '' : a[k]));
}

// Trägt die geschriebene Zeile die Sammel-Notiz mit sensiblen Angaben, wird sie sensibel markiert. Das gilt auch nach einer
// Freigabe: Die Person hat den alten Inhalt freigegeben, nicht die neuen Angaben. Danach kann sie die Notiz neu freigeben (U2-ADR-137).
function _importNotizWirdSensibel(plan, zeile) {
  const n = plan && plan.notizSensibel;
  return !!n && !!zeile && zeile.sektorId === n.sektorId && zeile.feldId === n.feldId && zeile.status !== 'gleich'
    && feldSensibelUeberschreibung(n.sektorId, n.feldId) !== true;
}
/* Eine Übernahme schreibt ganz oder gar nicht (22.12.2026, Befund IMPORT-ALTBESTAND-VERLUST): wirft ein Schritt, steht das Depot
   wieder da wie vorher, und der Fehler geht an den Aufrufer weiter. Der Stand wird als Gerüst festgehalten; Texte (auch die Dateien
   der Mappe) werden dabei nicht kopiert. `data` bleibt dasselbe Objekt, weil Sitzung und Sub-Depot darauf zeigen. */
function _geruestKopie(o) {
  if (Array.isArray(o)) return o.map(_geruestKopie);
  const art = o && typeof o === 'object' ? Object.getPrototypeOf(o) : undefined;
  if (art === undefined || (art !== null && Object.prototype.toString.call(o).slice(8, -1) !== 'Object')) return o;
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, _geruestKopie(v)]));
}
function _ganzOderGarNicht(schreiben) {
  const ziel = data, vorher = _geruestKopie(data);
  try {
    return schreiben();
  } catch (e) {
    for (const k of Object.keys(ziel)) delete ziel[k];
    Object.assign(ziel, vorher);
    _sektorIndexNeuBauen();
    throw e;
  }
}
/* THE PROTECTION OF A VALUE TRAVELS WITH THE VALUE (27.12.2026, finding IMPORT-SCHUTZMARKE-BLEIBT-ZURUECK, HIGH). The marks of a file went in
   as a whole, and only where the depot had none; else all of them stayed behind and the values came without their protection. Now field by field:
   a protection counts for each value that stands here from the file, new or the same, unless the person decided here; a release counts only in
   a depot not yet in use, and only for such a value. The codes of a value go the same way; a value the file replaces
   does not keep the code of the value before it (_importCodeOf). Test: tests/import-protection-travels.test.js. */
const _IMPORT_FIELD_BY_FIELD = Object.freeze(['sensibelFelder', 'codes']);
// A value written from the file takes the code of the file, or none: the code that stood here belonged to the value it replaces.
function _importCodeOf(plan, z) {
  const codes = _eigenerWert((plan.rest && plan.rest.codes) || {}, z.sektorId), code = _eigenerWert(codes || {}, z.feldId);
  codeSlotSicherstellen(z.sektorId, z.feldId);
  data.codes[z.sektorId][z.feldId] = code == null ? null : tiefKopie(code);
}
// In use: anything beyond the name and the date of birth of the person whose depot it is. Asked before the first write of an import.
function _depotInUse() {
  const holder = _inhaberPersonIdFinden(), own = [_BEREICH_ORTE.vorname, _BEREICH_ORTE.nachname, _BEREICH_ORTE.geburtsdatum];
  const any = (o, but) => Object.keys(o || {}).some((k) => !(but && but.includes(k)) && _wertGiltAlsBefuellt(o[k]));
  const areas = data.sektoren || {}, sheets = data.situationen || {}, marks = data.sensibelFelder || {};
  return Object.keys(areas).some((a) => any(areas[a], a === _BEREICH_ORTE.person ? own : null))
    || Object.keys(sheets).some((s) => any(sheets[s])) || Object.keys(marks).some((a) => any(marks[a]))
    || (data.menschen || []).some((m) => m && m.id !== holder)
    || ['institutionen', 'dokumente', 'mappe', 'empfaengerkreise', 'verwalteteDepots'].some((k) => _wertGiltAlsBefuellt(data[k]) && any(data[k]));
}
// `state` says per area and field what stands here after the import: true = the value of the file, null = it stood here alike, false = the own value stays.
// `sheets` says it for the sheets, which go in as a whole; nothing said = the file brought no value.
function _importFieldByField(rest, state, inUse, sheets) {
  const pairs = (o) => Object.keys(o || {}).filter(_datenSchluesselErlaubt).flatMap((a) => Object.keys(o[a] || {}).filter(_datenSchluesselErlaubt).map((f) => [a, f, o[a][f]]));
  const stateOf = (a, f) => {
    const row = _listenSelektorZerlegen(f), key = _importKey(a, row ? row.listeId : f);
    return state.has(key) || !_sitAusNs(a) ? state.get(key) : sheets;
  };
  let changed = false;
  for (const [a, f, mark] of pairs(rest.sensibelFelder)) {
    const s = stateOf(a, f), own = _eigenerWert(_eigenerWert(data.sensibelFelder || {}, a) || {}, f);
    if (s === false || own === true || (own === false && !s)) continue;
    if (mark !== true && (mark !== false || inUse || s === undefined)) continue;
    sensibelFeldSetzen(a, f, mark); changed = true;
  }
  for (const [a, f, code] of pairs(rest.codes)) {
    if (code == null || !(stateOf(a, f) || stateOf(a, f) === null) || codeSlotSicherstellen(a, f) != null) continue;
    data.codes[a][f] = tiefKopie(code); changed = true;
  }
  return changed;
}
function importAnwenden(plan, optionen) {
  if (!data) throw _keinDepotFehler();
  return _ganzOderGarNicht(() => {
  if (!plan || plan.ungueltig) return { gesetzt: 0, uebersprungen: 0, listen: 0, konflikteOffen: 0, vorlageAngelegt: false };
  const opt = optionen || {};
  const alle = !!opt.alleKonflikte;
  const auswahl = (opt.auswahl instanceof Set) ? opt.auswahl : new Set(Array.isArray(opt.auswahl) ? opt.auswahl : []);
  // U2-ADR-102 — Häkchen-gesteuerte Bereinigung EINZELNER verwaister Zeilen (Schlüssel aus
  // `importVerwaisteEintraege`). Default LEER: ohne aktive Auswahl ändert sich an keiner
  // Zeile etwas — Ablehnen bleibt der Ausgangszustand, nicht abweisen und nicht still bereinigen.
  const bereinigen = (opt.bereinigen instanceof Set) ? opt.bereinigen : new Set(Array.isArray(opt.bereinigen) ? opt.bereinigen : []);
  const extra = { eingabeArt: 'import', quelle: plan.quelleLabel || '' };
  // U2-ADR-030 (Nachtrag): strukturelles `verifiziert:true` NUR für signiert-geprüfte Credentials (Weg 2),
  // NICHT im eingabeArt-String versteckt. Unsignierter Selbst-Round-Trip (Weg 1) bleibt selbst-stämmig.
  if (plan && plan.signiert) extra.verifiziert = true;
  // Der Name der Stelle nur aus einem Plan, den importPlanGeprueft eben nach bestandener Prüfung gebaut hat (s. dort).
  if (plan && _bestaetigtePlaene.has(plan) && plan.bestaetigtVon) extra.bestaetigtVon = plan.bestaetigtVon;
  let gesetzt = 0, uebersprungen = 0, listen = 0, konflikteOffen = 0;
  const abweichendNichtUebernommen = importAbweichungenNichtUebernommen(plan);   // vor dem Schreiben erhoben, s. dort
  _importSiftOtherOffice(plan);
  const inUse = _depotInUse(), state = new Map(), note = (e, what) => { const key = _importKey(e.sektorId, e.feldId); if (!state.get(key)) state.set(key, what); };
  const taken = new Set();   // the definitions that came along with a value the person took
  /* THE ONE PLACE that says whether a check of the file covers what is written: only what is exactly the content of the file. What stood here before and stays
     beside it (_codedUnited, a row of a list with details of both) goes in with the mark of an import alone. */
  const own = { eingabeArt: extra.eingabeArt, quelle: extra.quelle };
  const markFor = (z, value) => (z.ofFile === undefined || (value !== z.supplement && _sameEntries(value, z.ofFile)) ? extra : own);
  for (const z of (plan.zeilen || [])) {
    const chosen = _isConflict(z) && (alle || auswahl.has(_importKey(z.sektorId, z.feldId)));
    /* The file adds a code or a detail to what stands here (_codedUnited), also beside a question that stays open. A protection that the file has
       for the field comes along. */
    if (z.supplement && !chosen) {
      const at = _sitAusNs(z.sektorId), mark = markFor(z, z.supplement);
      note(z, true);
      if (at) situationFeldSetzen(at, z.feldId, z.supplement, mark); else sektorFeldSetzen(z.sektorId, z.feldId, z.supplement, mark);
      gesetzt++; if (_isConflict(z)) konflikteOffen++;
      continue;
    }
    if (z.status === 'gleich') { note(z, null); uebersprungen++; continue; }
    if (_isConflict(z) && !chosen) {
      note(z, false); konflikteOffen++; uebersprungen++; continue;
    }
    if (!z.none) note(z, true);
    if (z.formOfFile) { taken.add(_takeFormOfFile(plan, z, markFor(z, z.neuWert))); _importCodeOf(plan, z); gesetzt++; continue; }
    if (z.none) {   // an entry made since the preview counts more
      if (_canStateNone(z.sektorId, z.feldId)) { ausdruecklichKeineSetzen(z.sektorId, z.feldId, true); gesetzt++; } else uebersprungen++;
      continue;
    }
    const sitZiel = _sitAusNs(z.sektorId), mark = markFor(z, z.neuWert);
    if (sitZiel) situationFeldSetzen(sitZiel, z.feldId, z.neuWert, mark); else sektorFeldSetzen(z.sektorId, z.feldId, z.neuWert, mark);
    _importCodeOf(plan, z);
    if (_importNotizWirdSensibel(plan, z)) sensibelFeldSetzen(z.sektorId, z.feldId, true);
    gesetzt++;
  }
  for (const l0 of (plan.listen || [])) {
    /* A55 (30.07.2026) — EINE Stelle, alle Zweige: bevor ein importierter Listen-Eintrag durch
       einen der Zweige unten läuft, werden seine rohen ref-Unterfeld-Strings zu {override}. Das
       schliesst die Asymmetrie zum Skalar-Weg (der über `_wertAusText` längst {override} liefert)
       und macht die Einträge tauglich für den A56-Wächter in `listenEintrag*()`. Nur bei Feldern
       mit ref-Unterfeldern wird überhaupt kopiert; die `menschen`-Zeile (Register, kein
       Listenfeld) fällt durch `_listenRefUnterfelder` heraus und bleibt unberührt. */
    const _refUf = _listenRefUnterfelder(l0.sektorId, l0.feldId);
    let l = _refUf.length
      ? Object.assign({}, l0, { eintraege: (l0.eintraege || []).map(e => _importEintragRefNorm(_refUf, e)) })
      : l0;
    // U2-ADR-102 — nur Zeilen bereinigen, deren Schlüssel aktiv ausgewählt wurde; der Index
    // zählt in DERSELBEN Reihenfolge wie `importVerwaisteEintraege` (vor jedem Merge/Dedup
    // unten, direkt auf `l.eintraege`), sonst zeigte ein Häkchen auf die falsche Zeile.
    if (bereinigen.size) {
      const _feldDef = feldDefFuer(l.sektorId, l.feldId);
      if (_feldDef && Array.isArray(l.eintraege)) {
        const _neu = l.eintraege.map((e, i) => {
          const key = _importKey(l.sektorId, l.feldId, i);
          if (!bereinigen.has(key)) return e;
          const verwaist = zeileVerwaisteFelder(_feldDef, e);
          return verwaist.length ? importZeileBereinigt(e, verwaist) : e;
        });
        l = Object.assign({}, l, { eintraege: _neu });
      }
    }
    // What stands under the same identifier already is not made again; what says something else there counts only by choice of the person.
    const _match = _importListMatch(l);
    uebersprungen += _match.same.length;
    note(l, _match.added.length ? true : _match.same.length ? null : false);
    for (const k of _match.differing) {
      if (!(alle || auswahl.has(k.key))) { konflikteOffen++; uebersprungen++; continue; }
      note(l, true);
      listenEintragAktualisieren(l.sektorId, l.feldId, k.index, Object.assign({}, data.sektoren[l.sektorId][l.feldId][k.index], k.details), own); listen++;
    }
    l = Object.assign({}, l, { eintraege: _match.added });
    // U2-ADR-022: Kontakte ins EINE Register (data.menschen[]) statt ins frühere Sektor-Listenfeld.
    // Die Beziehungs-Notiz (vCard NOTE / b16 'rolle') faltet nach `beziehung` am Register-Eintrag
    // (rein beschreibend, KEIN Picker-Filter — A1 bleibt). So sind importierte Kontakte überall wählbar.
    if (_isPersonsList(l)) {
      for (const e of (l.eintraege || [])) {
        const pe = Object.assign({}, e);
        if (pe.rolle != null && pe.beziehung == null) pe.beziehung = pe.rolle;
        delete pe.rolle;
        personHinzufuegen(pe); listen++;
      }
      continue;
    }
    // U2-ADR-022 (C2): Kinder/erwachsene Kinder sind Register-Personen. Trägt der Eintrag eine
    // `_person`-Nutzlast (b16-Migration), wird daraus eine Register-Person angelegt und die Zeile auf
    // sie referenziert. Ohne `_person` (z. B. JSON-Voll-Restore) ist die Zeile bereits eine ref-Zeile
    // und wird unverändert übernommen — die zugehörige Person kommt id-erhaltend übers Register zurück.
    if (bereichFeldHatRolle(l.sektorId, l.feldId, 'schutzbefohleneListe')) {
      for (const e0 of (l.eintraege || [])) {
        const e = Object.assign({}, e0); const _abgleich = e._gleichesKind; delete e._gleichesKind;   // Marke erreicht die Daten nie
        const _vorhanden = (_abgleich && e._person) ? _samePersonFind(l.sektorId, l.feldId, e._person, _abgleich) : null;
        if (_vorhanden) { _personFillEmpty(_vorhanden, e._person); listen++; continue; }
        if (e && e._person) {
          const pid = personHinzufuegen(e._person);
          const row = {};
          for (const k of Object.keys(e)) { if (k !== '_person') row[k] = e[k]; }
          row.person = { ref: pid };   // U2-ADR-109: `kind` heisst jetzt `person`
          listenEintragHinzufuegen(l.sektorId, l.feldId, row, extra);
        } else {
          listenEintragHinzufuegen(l.sektorId, l.feldId, e, extra);
        }
        listen++;
      }
      continue;
    }
    // U2-ADR-096: Instrument-Import ist DEDUP-PFLICHTIG. listenEintragHinzufuegen haengt sonst
    // unbedingt an — ein zweiter Import desselben fremden Depots erzeugte ein zweites Testament.
    // Die Einzigartigkeits-Sperre der App (_instrumentEinzigartig) sitzt im Listen-Pfad der
    // Oberflaeche, nicht hier. Gemergt wird additiv: vorhandene Werte bleiben stehen (Import
    // ueberschreibt nie still, dieselbe Disziplin wie bei den Skalarfeldern), leere werden gefuellt.
    if (_isInstrumentsList(l)) {
      for (const e0 of (l.eintraege || [])) {
        const ausGate = !!e0._ausGate;
        const gleicheZeile = !!e0._gleicheZeile;
        const e = Object.assign({}, e0); delete e._ausGate; delete e._gleicheZeile;   // Marker erreichen die Daten nie
        // Ein Leser, der eine Zeile aus einer Fachstandard-Datei zurückliest (KBV-PKA), legt keinen Zwilling an: steht dieselbe
        // Zeile schon da (gleiches Instrument, jeder eingelesene Wert, dieselben Personen), wird nichts angehängt. Eine zweite,
        // andere Vollmacht bleibt eine zweite Zeile. Probe: tests/einbettung-kein-wert-doppelt.test.js
        const _ziel = (data.sektoren[l.sektorId] || {})[l.feldId];   // die Ziel-Liste der Zeile, nicht eine feste
        const _zeilen = Array.isArray(_ziel) ? _ziel : [];
        if (gleicheZeile && _zeilen.some((r) => _instrumentZeileGleich(r, e, e0._gleicheZeile === 'je-person'))) continue;
        // NUR gate-erzeugte Zeilen deduplizieren. Eine echte Instrument-Liste aus einem fremden
        // Depot kann MEHRERE gueltige Zeilen desselben Typs tragen — zwei Vorsorgevollmachten
        // (Gesundheit + Bank) gelten nebeneinander, ebenso Sorgerechtsverfuegungen je Kind. Genau
        // dafuer steht die Auswahl-Form „alle" in U2-ADR-096. Wuerde hier pauschal dedupliziert,
        // verschwaende die zweite SPURLOS (der Merge fuellt nur leere Felder, art/ort waren belegt)
        // — ein stiller Verlust gegen einen anderen getauscht. (Befund 23.07.)
        const vorhanden = ausGate
          ? _vorsorgeZeilen().find(r => r && instrumentTypeOf(r) === instrumentTypeOf(e)) : null;
        if (vorhanden) {
          for (const k of Object.keys(e)) {
            if (k === instrumentTypeField() || k === 'id') continue;
            if ((vorhanden[k] == null || vorhanden[k] === '') && e[k] != null && e[k] !== '') { vorhanden[k] = e[k]; listen++; }
          }
          continue;
        }
        listenEintragHinzufuegen(l.sektorId, l.feldId, e, extra); listen++;
      }
      continue;
    }
    for (const e of (l.eintraege || [])) { listenEintragHinzufuegen(l.sektorId, l.feldId, e, extra); listen++; }
  }
  // U2-ADR-022: Personen-Register id-erhaltend mergen (nur Voll-Depot-JSON liefert `register`).
  // Bekannte id → fehlende Felder additiv auffüllen (kein Überschreiben gesetzter Werte); neue id →
  // die Person verbatim übernehmen, damit ref:person-Verweise aus den Sektoren gültig bleiben.
  let register = 0;
  if (!Array.isArray(data.menschen)) data.menschen = [];
  for (const p of (plan.register || [])) {
    if (!p || !p.id) continue;
    const da = data.menschen.find(m => m.id === p.id);
    if (da) {
      for (const k of Object.keys(p)) { if (k !== 'id' && (da[k] == null || da[k] === '') && p[k] != null && p[k] !== '') da[k] = p[k]; }
    } else {
      data.menschen.push(Object.assign({}, p));
    }
    register++;
  }
  // U2-ADR-404 (12.09.2026) — Feld-Definitionen + Code-Listen AUSGELAGERT in
  // `_vorlagenPlanDefinitionenAnwenden(ziel, plan)`, wörtlich derselbe Code, `data` durch
  // `ziel` ersetzt (wie beim K9-Block unten) — dieselbe Provisionierungs-Anforderung: ein
  // vorkonfektioniertes Pro-Produkt speist seine Vorlagen-Felder VOR dem ersten offenen Depot.
  const { defGesetzt, defAktualisiert, defVerworfen, defGetrennt, codeListenGesetzt, codeListenVerworfen } =
    _vorlagenPlanDefinitionenAnwenden(data, plan, taken);
  /* ══ POSTEN „VOLLIMPORT IST KEIN VOLLIMPORT" (11.09.2026), Teil 1 ════════════════════════
     Die generische Übernahme aller übrigen VOLLIMPORT_MITNEHMEN_SCHLUESSEL (`plan.rest` —
     s. `_vollDepotFelder`/`_planAusRoh`). Wholesale, nicht feldweise wie beim Register: der
     Umzugsfall ist eine FRISCHE Datei, dort ist jedes Ziel leer und die Kopie vollständig.
     Trifft die Kopie auf ein Ziel, das zu diesem Schlüssel bereits etwas TRÄGT (zweiter Import
     in ein schon bewohntes Depot), wird NICHTS überschrieben — dieselbe Disziplin wie überall
     sonst hier: Import überschreibt nie still. Der Schlüssel gilt dann als übersprungen und
     landet in `restUebersprungen` — Grundlage für die Meldung in Teil 2. */
  const restGesetzt = [], restUebersprungen = [], faecherNeuEinrichten = [];
  for (const schluessel of Object.keys(plan.rest || {})) {
    if (!VOLLIMPORT_MITNEHMEN_SCHLUESSEL.includes(schluessel) || VOLLIMPORT_REST_AUSGENOMMEN.includes(schluessel)) continue;
    if (_IMPORT_FIELD_BY_FIELD.includes(schluessel)) continue;
    const wert = plan.rest[schluessel];
    const zielLeer = data[schluessel] == null
      || (Array.isArray(data[schluessel]) && data[schluessel].length === 0)
      || (typeof data[schluessel] === 'string' && data[schluessel] === '')
      || (typeof data[schluessel] === 'object' && !Array.isArray(data[schluessel]) && Object.keys(data[schluessel]).length === 0);
    const quelleLeer = wert == null
      || (Array.isArray(wert) && wert.length === 0)
      || (typeof wert === 'string' && wert === '')
      || (typeof wert === 'object' && !Array.isArray(wert) && Object.keys(wert).length === 0);
    if (quelleLeer) continue;   // nichts zum Mitnehmen — auch kein Meldefall
    if (!zielLeer) { restUebersprungen.push(schluessel); continue; }
    data[schluessel] = tiefKopie(wert);
    _depotModuleNichtGewaehltMarkieren({ [schluessel]: data[schluessel] });   // a module from a file takes effect only by choice, as when the file is opened
    restGesetzt.push(schluessel);
    // Fach-Material gehört zu der Datei, in der es entstand (s. _FACH_MATERIAL_FELDER): der Kreis kommt mit, das Fach nicht.
    if (schluessel === 'empfaengerkreise' && Array.isArray(data.empfaengerkreise)) {
      for (const k of data.empfaengerkreise) if (_kreisFachMaterialEntfernen(k)) faecherNeuEinrichten.push(anzeigeName(k && k.name, STRINGS.anzeigeSammelKreis));
    }
  }
  const sheets = restGesetzt.includes('situationen') ? true : restUebersprungen.includes('situationen') ? false : undefined;
  if (_importFieldByField(plan.rest || {}, state, inUse, sheets)) markiereUngespeichert(1);
  // K9 („K9 — fremde Vorlagen, Weg C", 10.08.2026), Schreiblogik AUSGELAGERT (U2-ADR-404,
  // 12.09.2026) in `_vorlagenZertifikatPlanAnwenden(ziel, plan)` — wörtlich derselbe Code,
  // `data` durch den Parameter `ziel` ersetzt, KEIN Verhaltensunterschied (Regressions-Beweis:
  // die gesamte bestehende K9-Testsuite bleibt unverändert grün). Grund: die Provisionierung
  // (Weg B, `vorDepotKonfigurationAnwenden`) braucht dieselbe Schreiblogik VOR dem ersten
  // offenen Depot — als globale `data`-Funktion war sie dafür nicht aufrufbar.
  const { vorlageAngelegt, vorlageAktualisiert, vorlageWiderrufen, vorlageAbgewiesen } =
    _vorlagenZertifikatPlanAnwenden(data, plan);
  // Personen-Register, übrige Schlüssel, Felder, Codelisten und Vorlagen gehen an den Schreibwegen vorbei, die selbst markieren.
  if (listen || register || restGesetzt.length || defGesetzt || defAktualisiert || defGetrennt.length || codeListenGesetzt || vorlageAngelegt || vorlageAktualisiert || vorlageWiderrufen) markiereUngespeichert(1);
  return { gesetzt, uebersprungen, listen, konflikteOffen, register, defGesetzt, defAktualisiert, defVerworfen, defGetrennt, codeListenGesetzt, codeListenVerworfen, vorlageAngelegt, vorlageAktualisiert, vorlageWiderrufen, vorlageAbgewiesen, restGesetzt, restUebersprungen, faecherNeuEinrichten, abweichendNichtUebernommen };
  });
}

/* U2-ADR-404 (12.09.2026) — AUSGELAGERT aus `importAnwenden`, wörtlich unverändert bis auf
   `data` → `ziel`. Deckt Bereichs-/Situations-Feld-Definitionen UND mitgereiste Code-Listen ab
   — alles, was ein K9-Vorlagen-Zertifikat (Weg C) an STRUKTUR mitbringt, bevor die eigentliche
   `importierteVorlagen`-Buchführung greift (s. `_vorlagenZertifikatPlanAnwenden` direkt unten).
   Aufrufer: `importAnwenden` (Bürgerin-Import, `data`) UND
   `_vorDepotModulInsDepotUebernehmen` (Provisionierung, das frisch angelegte Depot). */
/* The code lists of a template whose identifier a list of another office already carries: each keeps its own, and the fields of the template point there. */
function _separateListIds(ziel, plan, defs, eintraege, eigener) {
  const listen = Array.isArray(ziel.codeListen) ? ziel.codeListen : [], neu = Array.isArray(plan.codeListen) ? plan.codeListen : [];
  const fuehrt = (v, name) => _TEMPLATE_CHECKED.has(v) && (_TEMPLATE_CHECKED.get(v).nutzlast.codeListen || []).some((l) => l && l.systemId === name);
  const fremde = eintraege.filter((v) => v && v !== eigener && _templateOfOtherOffice(v, plan));
  // Without a proof the fields say which list belongs to them.
  const offen = new Set(ziel.feldDefinitionen.filter((d) => d && d.codeSystemId && (_fieldWithoutEntry(d, plan, eintraege)
    || fremde.some((v) => !_TEMPLATE_CHECKED.has(v) && Array.isArray(v.feldIds) && v.feldIds.indexOf(d.feldId) >= 0))).map((d) => d.codeSystemId));
  if (!NAME_ID || !(fremde.length || offen.size)) return;
  const eigeneDefs = ziel.feldDefinitionen.filter((d) => d && eigener && Array.isArray(eigener.feldIds) && eigener.feldIds.indexOf(d.feldId) >= 0);
  const umzug = new Map();
  for (const l of neu) {
    if (!l || !(fremde.some((v) => fuehrt(v, l.quellSystemId)) || listen.some((x) => x && x.quellSystemId === l.quellSystemId && offen.has(x.systemId)))) continue;
    const da = listen.find((x) => x && x.quellSystemId === l.quellSystemId && eigeneDefs.some((d) => d.codeSystemId === x.systemId));
    const id = da ? da.systemId : _tplCodeListIdFree(l.systemId, l.quellSystemId, (x) => listen.concat(neu).some((y) => y && y.systemId === x));
    if (id !== l.systemId) umzug.set(l, id);
  }
  const vorher = new Map([...umzug].map(([l, id]) => [l.systemId, id]));
  for (const d of defs) if (vorher.has(d.codeSystemId)) d.codeSystemId = vorher.get(d.codeSystemId);
  plan.codeListen = neu.map((l) => (umzug.has(l) ? Object.assign({}, l, { systemId: umzug.get(l), uri: l.uri === _tplCodeListUri(l.systemId) ? _tplCodeListUri(umzug.get(l)) : l.uri }) : l));
}
function _planWholeDepot(plan) { return _importFormatHasRole(plan.formatId, 'whole-depot'); }
/* A newer version of a definition does not lift the protection of the former one; that is up to the person alone, at the field. If a protected column is
   missing in the newer version, the whole field is protected: its content still stands in the rows. */
function _definitionKeepsProtection(next, former) {
  const guarded = (Array.isArray(former.unterFelder) ? former.unterFelder : []).filter((u) => feldIstSensibel(u)).map((u) => u.id);
  if (!feldIstSensibel(former) && !guarded.length) return next;
  const columns = Array.isArray(next.unterFelder) ? next.unterFelder.map((u) => (u && guarded.includes(u.id) ? Object.assign({}, u, { sensibel: true }) : u)) : [];
  const whole = feldIstSensibel(former) || guarded.some((id) => !columns.some((u) => u && u.id === id));
  return Object.assign({}, next, columns.length ? { unterFelder: columns } : {}, whole ? { sensibel: true } : {});
}
// `taken`: definitions that are in the depot already, because the person took their value (_takeFormOfFile).
function _vorlagenPlanDefinitionenAnwenden(ziel, plan, taken = new Set()) {
  // U2-ADR-037 Stufe 2 — Feld-Definitionen additiv aufnehmen, mit doppeltem Namensraum-Schutz. Dieser
  // Pfad schreibt NUR in ziel.feldDefinitionen[]; ein verworfenes Feld fasst KEINEN Wert-Slot an.
  //   _feldDef-Schicht: trifft die feldId doch ein Kern-Katalog-Feld -> 'kern-kollision', namentlich verworfen.
  //   Praefix-Schicht (strukturell): jede Template-feldId MUSS 'tpl_' tragen -> eine gueltige Template-feldId
  //     kann den Kern-Slot nie erreichen; ohne Praefix -> 'praefix', namentlich verworfen.
  //   Template-gegen-Template: erste gewinnt (kein stilles Ueberschreiben), namentlich gemeldet.
  if (!Array.isArray(ziel.feldDefinitionen)) ziel.feldDefinitionen = [];
  let defGesetzt = 0, defAktualisiert = 0;
  const defVerworfen = (Array.isArray(plan.verworfeneFelder) ? plan.verworfeneFelder.slice() : []);
  // A whole depot brings its identifiers and the values under them; only the fields of a template are arranged here.
  const defGetrennt = [], zuLang = new Set();
  if (!_planWholeDepot(plan)) {
    const defs = (plan.feldDefinitionen || []).concat(plan.situationFeldDefinitionen || []).filter((d) => d && !taken.has(d) && d.feldId && (d.sektorId || d.situationId)
      && String(d.feldId).indexOf(_TEMPLATE_FELDID_PRAEFIX) === 0 && !(d.sektorId && _feldDef(d.sektorId, d.feldId)));
    const eintraege = Array.isArray(ziel.importierteVorlagen) ? ziel.importierteVorlagen : [], eigener = _findTemplateEntry(ziel, plan);
    _separateListIds(ziel, plan, defs, eintraege, eigener);
    const r = _separateFieldIds(defs, ziel.feldDefinitionen.concat(Array.isArray(ziel.situationFeldDefinitionen) ? ziel.situationFeldDefinitionen : []),
      eintraege, eigener, (v) => _templateOfOtherOffice(v, plan), (d) => _fieldWithoutEntry(d, plan, eintraege));
    defGetrennt.push(...r.getrennt);
    for (const d of r.zuLang) { zuLang.add(d); defVerworfen.push({ name: d.label || '', grund: _FIELD_ID_TOO_LONG }); }
  }
  for (const def of (plan.feldDefinitionen || [])) {
    if (!def || typeof def !== 'object' || !def.sektorId || !def.feldId || zuLang.has(def) || taken.has(def)) continue;
    if (_feldDef(def.sektorId, def.feldId)) {
      defVerworfen.push({ name: def.label || '', grund: 'kern-kollision' }); continue;    // Kern getroffen -> namentlich so melden
    }
    if (String(def.feldId).indexOf(_TEMPLATE_FELDID_PRAEFIX) !== 0) {
      defVerworfen.push({ name: def.label || '', grund: 'praefix' }); continue;          // reservierter Praefix erzwungen
    }
    const vorhandenDef = ziel.feldDefinitionen.findIndex(d => d && d.sektorId === def.sektorId && d.feldId === def.feldId);
    if (vorhandenDef >= 0) {
      const alt = ziel.feldDefinitionen[vorhandenDef];
      const gleicherAnbieter = !!alt.anbieterId && !!def.anbieterId
        && String(alt.anbieterId) === String(def.anbieterId);
      const av = Number.isInteger(alt.vorlageVersion) ? alt.vorlageVersion : 0;
      const nv = Number.isInteger(def.vorlageVersion) ? def.vorlageVersion : 0;
      if (gleicherAnbieter && nv > av) {
        // Another form does not hold as long as the field is filled: its content would stand there in a wrong form, and the next import would replace it.
        const former = _templateDefAlsFeld(alt);
        if (_dockedForm(former) !== _dockedForm(_templateDefAlsFeld(def)) && feldEingetragen(former, feldRohwert(alt.sektorId, alt.feldId, undefined, ziel))) {
          defVerworfen.push(_wrongForm(former.label)); continue;
        }
        const avIv = Number.isInteger(alt.pruefIntervallMonate) && alt.pruefIntervallMonate > 0 ? alt.pruefIntervallMonate : null;
        const nvIv = Number.isInteger(def.pruefIntervallMonate) && def.pruefIntervallMonate > 0 ? def.pruefIntervallMonate : null;
        const neuDef = (avIv !== nvIv && avIv != null) ? Object.assign({}, def, { _pruefIntervallVorherigerWert: avIv }) : def;
        ziel.feldDefinitionen[vorhandenDef] = _definitionKeepsProtection(neuDef, alt);
        defAktualisiert++;
        continue;
      }
      defVerworfen.push({ name: def.label || '', grund: gleicherAnbieter ? 'aeltere-fassung' : 'doppelt' });
      continue;
    }
    ziel.feldDefinitionen.push(def);
    defGesetzt++;
  }
  // U2-ADR-246 — Situations-Feld-Definitionen additiv aufnehmen, wörtlicher Spiegel des Blocks
  // oben (Bereichs-Felder).
  if (!Array.isArray(ziel.situationFeldDefinitionen)) ziel.situationFeldDefinitionen = [];
  for (const def of (plan.situationFeldDefinitionen || [])) {
    if (!def || typeof def !== 'object' || !def.situationId || !def.feldId || zuLang.has(def)) continue;
    if (String(def.feldId).indexOf(_TEMPLATE_FELDID_PRAEFIX) !== 0) {
      defVerworfen.push({ name: def.label || '', grund: 'praefix' }); continue;
    }
    const vorhandenSitDef = ziel.situationFeldDefinitionen.findIndex(d => d && d.situationId === def.situationId && d.feldId === def.feldId);
    if (vorhandenSitDef >= 0) {
      const alt = ziel.situationFeldDefinitionen[vorhandenSitDef];
      const gleicherAnbieter = !!alt.anbieterId && !!def.anbieterId
        && String(alt.anbieterId) === String(def.anbieterId);
      const av = Number.isInteger(alt.vorlageVersion) ? alt.vorlageVersion : 0;
      const nv = Number.isInteger(def.vorlageVersion) ? def.vorlageVersion : 0;
      if (gleicherAnbieter && nv > av) {
        ziel.situationFeldDefinitionen[vorhandenSitDef] = _definitionKeepsProtection(def, alt);
        continue;
      }
      defVerworfen.push({ name: def.label || '', grund: gleicherAnbieter ? 'aeltere-fassung' : 'doppelt' });
      continue;
    }
    ziel.situationFeldDefinitionen.push(def);
  }
  // U2-ADR-051 — mitgereiste Code-Listen additiv aufnehmen (Reise-als-Daten, wie feldDefinitionen).
  if (!Array.isArray(ziel.codeListen)) ziel.codeListen = [];
  let codeListenGesetzt = 0;
  const codeListenVerworfen = (Array.isArray(plan.verworfeneCodeListen) ? plan.verworfeneCodeListen.slice() : []);
  for (const cl of (plan.codeListen || [])) {
    if (!cl || typeof cl !== 'object' || typeof cl.systemId !== 'string' || !Array.isArray(cl.eintraege) || !cl.eintraege.length) continue;
    if (cl.systemId.indexOf(_TEMPLATE_FELDID_PRAEFIX) !== 0) {
      codeListenVerworfen.push({ name: cl.quellSystemId || cl.systemId, grund: 'praefix' }); continue;
    }
    const vorhanden = ziel.codeListen.findIndex(x => x && x.systemId === cl.systemId);
    const eintrag = Object.assign({}, cl, { quelle: plan.quelleLabel || '' });
    if (vorhanden !== -1) {
      if ((ziel.codeListen[vorhanden].quelle || '') !== (plan.quelleLabel || '')) {
        codeListenVerworfen.push({ name: cl.quellSystemId || cl.systemId, grund: 'doppelt' }); continue;   // erste gewinnt
      }
      ziel.codeListen[vorhanden] = eintrag;   // eigenes Update (gleiche quelle)
    } else {
      ziel.codeListen.push(eintrag);
    }
    try { codeListeAnmelden(cl.systemId, { uri: cl.uri, version: cl.version, kuerzel: cl.kuerzel, lizenz: cl.lizenz, daten: cl.eintraege }); } catch (e) { /* Registry darf das Anwenden nie brechen */ }
    codeListenGesetzt++;
  }
  return { defGesetzt, defAktualisiert, defVerworfen, defGetrennt, codeListenGesetzt, codeListenVerworfen };
}

/* U2-ADR-404 (12.09.2026) — AUSGELAGERT aus `importAnwenden` (s. Kopf-Kommentar dort), wörtlich
   unverändert bis auf `data` → `ziel`. Nur wenn `plan.wortlaut` gesetzt ist (heute nur nach
   bestandener zweistufiger Signaturprüfung, s. felderAusClaims/importPlanGeprueft) entsteht ein
   Eintrag, aus dem später ein Dokument erzeugt werden kann. Dedup ÜBER DEN INHALT (wie
   codeListen „gleiche quelle"-Update, nur hier ohne Update-Fall — derselbe Wortlaut braucht
   keinen zweiten Eintrag): ein zweiter Import derselben, unveränderten Vorlage legt nichts
   Neues an. Aufrufer: `importAnwenden` (Bürgerin-Import, `data`) UND
   `_vorDepotModulInsDepotUebernehmen` (Provisionierung, das frisch angelegte Depot). */
/* Rückweg ohne Wortlaut (22.10.2026, U2-ADR-366 Nachtrag): ein Eintrag entsteht auch für eine Vorlage, die nur
   Formularfelder trägt — sonst fände die Anfrage derselben Stelle keinen Beleg, und jedes ihrer Felder bliebe
   `unbekannt`. Bedingung ist dann die Stelle samt übernommenen Feldern: beides gibt es nur auf dem geprüften Weg
   (`anbieterId` aus dem signierten Zertifikat, Felddefinitionen nur mit geprüfter Vorlagensignatur, U2-ADR-039). Ob der
   Eintrag eine Anfrage trägt, entscheidet weiter allein die Belegprüfung am Umschlag. `wortlaut` bleibt null, und ein
   Dokument entsteht aus so einem Eintrag nicht (`_modulOderVorlage`, der Knopf in `renderSektor`). */
function _vorlagenZertifikatPlanTraegtEintrag(plan) {
  return !!((plan.wortlaut && plan.wortlautQuelle)
    || (plan.anbieterId && Array.isArray(plan.feldDefinitionen) && plan.feldDefinitionen.length));
}
/* The entry of the same template in the depot, or undefined. Its identity is `anbieterId` + `vorlageId` (Kette, Auftrag 6, 20.08.2026), not its wording. Without
   `vorlageId` and without wording the content is the office with its fields. */
function _findTemplateEntry(ziel, plan) {
  const liste = (Array.isArray(ziel.importierteVorlagen) ? ziel.importierteVorlagen : []).filter((v) => !_templateOfOtherOffice(v, plan));
  const kennung = plan.vorlageId ? String(plan.vorlageId) : null;
  const anbieter = plan.anbieterId ? String(plan.anbieterId) : null;
  const feldIds = (plan.feldDefinitionen || []).map(d => d.feldId);
  const gleicheFelder = (v) => Array.isArray(v.feldIds) && v.feldIds.length === feldIds.length
    && v.feldIds.every((f, j) => f === feldIds[j]);
  return kennung
    ? liste.find(v => v && v.vorlageId === kennung
        && String(v.anbieterId || '') === String(anbieter || ''))
    : plan.wortlaut
      ? liste.find(v => v && v.wortlaut === plan.wortlaut)
      : liste.find(v => v && !v.wortlaut && !v.vorlageId
          && String(v.anbieterId || '') === String(anbieter || '') && gleicheFelder(v));
}
function _vorlagenZertifikatPlanAnwenden(ziel, plan) {
  let vorlageAngelegt = false, vorlageAktualisiert = false, vorlageWiderrufen = false, vorlageAbgewiesen = null;
  if (_vorlagenZertifikatPlanTraegtEintrag(plan)) {
    if (!Array.isArray(ziel.importierteVorlagen)) ziel.importierteVorlagen = [];
    /* Kette, Auftrag 6, Züge 2 und 4 (20.08.2026): Die IDENTITÄT einer Vorlage ist
       `anbieterId` + `vorlageId` — nicht ihr Wortlaut. Über den Wortlaut zu deduplizieren
       hiess: eine geänderte Fassung war eine NEUE Vorlage, und die alte blieb daneben stehen.
       Ohne `vorlageId` (Alt-Bestand, unsignierter Weg) bleibt es beim alten Verhalten. */
    const kennung = plan.vorlageId ? String(plan.vorlageId) : null;
    const anbieter = plan.anbieterId ? String(plan.anbieterId) : null;
    const alt = _findTemplateEntry(ziel, plan) || null;
    const av = (alt && Number.isInteger(alt.vorlageVersion)) ? alt.vorlageVersion : 0;
    const nv = Number.isInteger(plan.vorlageVersion) ? plan.vorlageVersion : 0;
    /* The same version again: fields that an earlier app lost now have their place, and the entry names them. Nothing else changes. */
    // Which fields of situations are of this template, so that a new edition finds them again and no other office takes them.
    const situationen = (plan.situationFeldDefinitionen || []).filter(Boolean).map((d) => _sectorField(d.situationId, d.feldId));
    if (alt && kennung && nv === av && situationen.length && !Array.isArray(alt.situationFieldIds)) alt.situationFieldIds = situationen;
    const nachgeholt = (alt && kennung && nv === av && Array.isArray(alt.feldIds)) ? (plan.feldDefinitionen || []).filter((d) => d && alt.feldIds.indexOf(d.feldId) < 0
      && (ziel.feldDefinitionen || []).indexOf(d) >= 0).map((d) => d.feldId) : [];
    if (nachgeholt.length) {
      alt.feldIds = alt.feldIds.concat(nachgeholt);
      _rememberCheckedTemplate(alt, _PLAN_CHECKED.get(plan));
      vorlageAktualisiert = true;
    } else if (alt && kennung && nv <= av) {
      /* Die Gegenprobe des Auftrags: eine ÄLTERE Fassung wird abgewiesen — und benannt.
         Stillschweigend nichts zu tun wäre dasselbe Übel wie stillschweigend zu überschreiben. */
      vorlageAbgewiesen = { grund: 'aeltere-fassung', von: av, nach: nv };
    } else if (alt) {
      /* AKTUALISIEREN: die Definitionen ändern sich, die eingetragenen Werte bleiben. Sie
         liegen in `ziel.sektoren[…]` und werden hier nirgends angefasst — die `id` des
         Eintrags bleibt ebenfalls, damit ein Dokument-Verweis nicht ins Leere zeigt. */
      alt.feldIds = (plan.feldDefinitionen || []).map(d => d.feldId);
      if (situationen.length) alt.situationFieldIds = situationen; else delete alt.situationFieldIds;
      alt.wortlaut = plan.wortlaut || null;
      alt.wortlautQuelle = plan.wortlautQuelle || null;
      alt.anbieterName = plan.anbieterName || alt.anbieterName || null;
      alt.anbieterId = anbieter || alt.anbieterId || null;
      alt.vorlageVersion = nv || alt.vorlageVersion || null;
      alt.dokument = plan.dokument || null;
      alt.gueltigBis = plan.gueltigBis || null;
      alt.beleg = plan.beleg || alt.beleg || null;
      if (_PLAN_CHECKED.has(plan)) _rememberCheckedTemplate(alt, _PLAN_CHECKED.get(plan));
      alt.aktualisiertAm = heuteLokal();
      vorlageAktualisiert = true;
      /* ZUG 4 — DER WIDERRUF reist mit der Aktualisierung mit, über denselben Mechanismus.
         Kein zweiter Weg. Er NENNT DEN GRUND — eine Vorlage, die ohne Angabe verschwindet,
         erzeugt genau die Rückfrage, die offline niemand beantworten kann. Und er LÖSCHT
         KEINE WERTE: die Definition ist falsch, nicht das, was der Mensch eingetragen hat. */
      if (plan.widerruf && plan.widerruf.grund) {
        alt.widerrufen = { grund: String(plan.widerruf.grund), am: heuteLokal() };
        vorlageWiderrufen = true;
      }
    } else {
      const ersteDef = (plan.feldDefinitionen || [])[0];
      ziel.importierteVorlagen.push({
        id: uuidV4(),
        vorlageId: kennung,
        vorlageVersion: nv || null,
        anbieterId: anbieter,
        dokument: plan.dokument || null,
        gueltigBis: plan.gueltigBis || null,
        sektorId: (ersteDef && ersteDef.sektorId) || null,
        feldIds: (plan.feldDefinitionen || []).map(d => d.feldId),
        ...(situationen.length ? { situationFieldIds: situationen } : {}),
        wortlaut: plan.wortlaut || null,
        wortlautQuelle: plan.wortlautQuelle || null,
        anbieterName: plan.anbieterName || null,
        angelegtAm: heuteLokal(),
        /* A337: der Prüfgegenstand selbst. `null` bei Einträgen, die aus einer Zeit
           stammen, in der er nicht aufgehoben wurde — ein nachträglich erfundener
           wäre eine Fälschung. */
        beleg: plan.beleg || null,
        // An edition that revokes the template stands beside an entry it may not touch: the revocation then stands here.
        ...(plan.widerruf && plan.widerruf.grund ? { widerrufen: { grund: String(plan.widerruf.grund), am: heuteLokal() } } : {}),
      });
      if (plan.widerruf && plan.widerruf.grund) vorlageWiderrufen = true;
      _rememberCheckedTemplate(ziel.importierteVorlagen[ziel.importierteVorlagen.length - 1], _PLAN_CHECKED.get(plan));
      vorlageAngelegt = true;
    }
  }
  return { vorlageAngelegt, vorlageAktualisiert, vorlageWiderrufen, vorlageAbgewiesen };
}
/* ══ POSTEN „VOLLIMPORT IST KEIN VOLLIMPORT" (11.09.2026), Teil 2 — die Meldung ══════════════
   Nur für den Voll-Depot-JSON-Weg (Rolle „whole-depot“, s. importFormatWithRole) — die einzige
   Stelle, an der Vollständigkeit überhaupt behauptet wird; ein einzelnes Bereichs- oder
   Anbieter-Format erhebt diesen Anspruch nie und braucht diese Meldung nicht.
   NAMENTLICH je Schlüssel, dieselbe Bauart wie STRINGS.exportNichtMitgeschicktLabel — Toasts
   stapeln, ein Modal hätte einen Host und würde das primäre importFertig-Toast überschreiben.
   Zwei Quellen, BEIDE ohne stillen Verlust:
     (1) `ergebnis.restUebersprungen` — wollte mitwandern, das Zieldepot trug zu diesem Schlüssel
         aber schon eigene Angaben (zweiter Import in ein bewohntes Depot: „nur füllen, was leer
         ist" hat NICHT überschrieben).
     (2) VOLLIMPORT_DRAUSSEN_SCHLUESSEL — bleibt IMMER draußen, unabhängig vom Ergebnis dieses
         einen Imports; genau die Klasse, die die Entscheidung ausdrücklich einschloss: „auch für die
         Schlüssel, die absichtlich draußen bleiben". `feldGueltigkeitGerettet`/`abWerkMitschrift`
         bleiben aus der Meldung ausgenommen — beide sind laut eigener Begründung an der Registry
         reine, für die Bürgerin nie sichtbare Datei-Interna (nirgends gelesen/angezeigt bzw. nie
         ein Wert über die Bürgerin); sie zu nennen wäre Jargon ohne Informationswert. */
// Absichtlich EIN Punktzugriff je Schlüssel, kein Lookup-Objekt — der Tote-STRINGS-Wächter
// (die Prüfung auf tote Strings) erkennt nur `STRINGS.<key>` oder ein benanntes dynamisches
// Muster; ein `STRINGS[variable]`-Zugriff wäre für ihn unsichtbar und jede Kennung hier fälschlich
// „tot".
function vollimportNichtUebernommenNamen(plan, ergebnis) {
  if (!plan || !_planWholeDepot(plan) || !ergebnis) return [];
  const namen = [];
  const uebersprungen = new Set(Array.isArray(ergebnis.restUebersprungen) ? ergebnis.restUebersprungen : []);
  if (uebersprungen.has('mappe') && STRINGS.importVollLabelMappe) namen.push(STRINGS.importVollLabelMappe);
  if (uebersprungen.has('institutionen') && STRINGS.importVollLabelInstitutionen) namen.push(STRINGS.importVollLabelInstitutionen);
  if (uebersprungen.has('dokumente') && STRINGS.importVollLabelDokumente) namen.push(STRINGS.importVollLabelDokumente);
  if (uebersprungen.has('bevollmaechtigte') && STRINGS.importVollLabelBevollmaechtigte) namen.push(STRINGS.importVollLabelBevollmaechtigte);
  if (uebersprungen.has('empfaengerkreise') && STRINGS.importVollLabelEmpfaengerkreise) namen.push(STRINGS.importVollLabelEmpfaengerkreise);
  if (uebersprungen.has('blattFelder') && STRINGS.importVollLabelBlattFelder) namen.push(STRINGS.importVollLabelBlattFelder);
  if (uebersprungen.has('situationen') && STRINGS.importVollLabelSituationen) namen.push(STRINGS.importVollLabelSituationen);
  if (uebersprungen.has('urheberschaft') && STRINGS.importVollLabelUrheberschaft) namen.push(STRINGS.importVollLabelUrheberschaft);
  if (uebersprungen.has('uebergabeProtokoll') && STRINGS.importVollLabelUebergabeProtokoll) namen.push(STRINGS.importVollLabelUebergabeProtokoll);
  if (uebersprungen.has('verwalteteDepots') && STRINGS.importVollLabelVerwalteteDepots) namen.push(STRINGS.importVollLabelVerwalteteDepots);
  if (uebersprungen.has('zusammenstellungen') && STRINGS.importVollLabelZusammenstellungen) namen.push(STRINGS.importVollLabelZusammenstellungen);
  if (uebersprungen.has('anfragen') && STRINGS.importVollLabelAnfragen) namen.push(STRINGS.importVollLabelAnfragen);
  if (uebersprungen.has('todUebergangsWege') && STRINGS.importVollLabelTodUebergangsWege) namen.push(STRINGS.importVollLabelTodUebergangsWege);
  if (uebersprungen.has('ankerWechselEmpfehlung') && STRINGS.importVollLabelAnkerWechselEmpfehlung) namen.push(STRINGS.importVollLabelAnkerWechselEmpfehlung);
  if (uebersprungen.has('schwangerschaften') && STRINGS.importVollLabelSchwangerschaften) namen.push(STRINGS.importVollLabelSchwangerschaften);
  if (uebersprungen.has('delegationsGeschichte') && STRINGS.importVollLabelDelegationsGeschichte) namen.push(STRINGS.importVollLabelDelegationsGeschichte);
  if (uebersprungen.has('angehoerigen_passwort_ort') && STRINGS.importVollLabelAngehoerigenPasswortOrt) namen.push(STRINGS.importVollLabelAngehoerigenPasswortOrt);
  // Alle übrigen VOLLIMPORT_MITNEHMEN_SCHLUESSEL ohne eigenes Label (die Struktur-/Register-
  // Gruppe) fallen in einen gemeinsamen Sammelbegriff — genannt, statt zu schweigen.
  const _BENANNT = new Set(['mappe', 'institutionen', 'dokumente', 'bevollmaechtigte', 'empfaengerkreise',
    'blattFelder', 'situationen', 'urheberschaft', 'uebergabeProtokoll', 'verwalteteDepots',
    'zusammenstellungen', 'anfragen', 'todUebergangsWege', 'ankerWechselEmpfehlung',
    'schwangerschaften', 'delegationsGeschichte', 'angehoerigen_passwort_ort']);
  let sonstige = false;
  for (const schluessel of uebersprungen) { if (!_BENANNT.has(schluessel)) { sonstige = true; break; } }
  if (sonstige && STRINGS.importVollLabelStrukturAllgemein) namen.push(STRINGS.importVollLabelStrukturAllgemein);
  if (STRINGS.importVollLabelTechnischeVersion) namen.push(STRINGS.importVollLabelTechnischeVersion);
  if (STRINGS.importVollLabelVerwaltungsrolle) namen.push(STRINGS.importVollLabelVerwaltungsrolle);
  if (STRINGS.importVollLabelSitzungszustand) namen.push(STRINGS.importVollLabelSitzungszustand);
  return namen;
}

/* ── UI: „Daten einlesen" (Spiegelbild zu flowHerausgeben) ───────────────────── */
// Chooser pro Bereich: welche Formate kann dieser Bereich einlesen?
function flowEinlesen(sektorId) {
  // U2-ADR-059: Fachpfade (provider-credential, vivodepot-beta) gehören NICHT in den Bürger-Bereich-
  // Chooser — sie sind depot-weit/inhalts-geroutet (kein sektorId-Bezug) und über die zentrale
  // „Ganzes Depot — Datei automatisch erkennen" erreichbar. Hier nur die bereichseigenen Formate.
  const formate = importFormateFuerSektor(sektorId).filter(f => !f.fachpfad);
  let koerper = textElement('p', 'class="einst-hint"', STRINGS.einlesenHinweis);
  // K7 Zug2 (F7/K7, 09.08.2026): „Wenn die automatische Erkennung trägt, ist sie der
  // Anfang, nicht eine Option unter anderen" — bisher stand sie als letzter Knopf einer Reihe.
  // Jetzt zuerst, eigene Zeile; die formatspezifischen Knöpfe folgen als „oder" darunter (nur
  // wenn es überhaupt welche gibt — reine Auto-Bereiche zeigen nichts Zweites).
  koerper += '<div class="herausgeben-chooser einlesen-auto-zeile">';
  koerper += '<button type="button" class="btn btn-sek" data-i-auto="' + escapeHTML(sektorId) + '">' +
    svgIcon(ICONS.fileText) + ' ' + escapeHTML(STRINGS.einlesenAutoKnopf) + '</button>';
  koerper += '</div>';
  if (formate.length) {
    koerper += '<p class="einst-hint">' + escapeHTML(STRINGS.einlesenOderFormatHinweis) + '</p><div class="herausgeben-chooser">';
    for (const f of formate) {
      koerper += '<button type="button" class="btn btn-sek" data-i-format="' + escapeHTML(f.id) + '">' +
        (f.autoritativDoc && ybGesundheitStandard(f) ? ybZeichenFuerQuelle('upload', f) : svgIcon(ICONS.fileText)) + ' ' + escapeHTML(f.label) + '</button>'
        // CW-28 (24.08.2026): welche Daten die Option WIRKLICH abdeckt, direkt am Knopf —
        // nur wo eine Abbildungsgrenze bekannt und ausdrücklich zu nennen ist (s. hinweis-Property).
        + (f.hinweis ? '<p class="einst-hint fs-xs">' + escapeHTML(f.hinweis) + '</p>' : '');
    }
    koerper += '</div>';
  }
  ui.modal({
    titel: STRINGS.einlesenTitel + (SEKTOR_BY_ID[sektorId] ? ' — ' + SEKTOR_BY_ID[sektorId].label : ''),
    koerperHTML: koerper, primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => s(), ohneAbbrechen: true,
    // K7 Zug2: ein echter Weg zurück zum bereichs-neutralen Chooser — bisher war „Schließen" der
    // einzige Ausweg (ohneAbbrechen:true), der das GANZE Modal verlässt statt einen Schritt zurück.
    zweitAktion: { label: STRINGS.btnZurueck, handler: (schliessen) => { schliessen(); flowEinlesenZentral(); } },
  });
  const box = document.getElementById('modal-inhalt');
  if (box && box.querySelectorAll) {
    box.querySelectorAll('[data-i-format]').forEach(b => { b.onclick = () => flowImportDatei(b.getAttribute('data-i-format')); });
    const autoBtn = box.querySelector ? box.querySelector('[data-i-auto]') : null;
    if (autoBtn) autoBtn.onclick = () => flowImportAuto(autoBtn.getAttribute('data-i-auto'));
  }
}

/* Seite „Einlesen“ (Umbau U-6, 16.11.2026, Desktop-Dummy „Einlesen“, Handy-Dummy „Einlesen“): „Einlesen“ in der Seitenleiste öffnet eine Seite
   statt des Dialogs. Oben die Ablagefläche „Dateien hierher ziehen“ mit „Dateien auswählen“ und den Formaten; eine Datei geht in die
   Inhaltserkennung ohne Bereichsvorwahl (importAutoDatei), eine PDF wie bisher in die Ablage. Eine Tür für alles (Konzept 31.10.2026,
   Fassung 3): das Ziel ändert die Person in der Vorschau („Anderen Bereich wählen“); die Übernahme aus der alten App steht in den
   Einstellungen, die Sicherungskopie öffnet die Startseite. Den Freigabe-Link einer Stelle (L6) nimmt eine eigene Zeile neben
   „Dateien auswählen“ an. Gelesen wird nur ins geöffnete Depot (Entscheidung 16.11.2026). Probe: tests/umbau-einlesen-seite.test.js. */
/* Die Datei der Seite Einlesen: mit Datei (Ziehen oder Wahl) geht sie in die Inhaltserkennung ohne Bereichsvorwahl; ohne Datei
   setzt die Funktion den Picker beim ersten Mal in die Ablagefläche und öffnet ihn. So hat das Ziehen einen Weg ohne Ziehen: den Knopf
   „Dateien auswählen“ (b16-033). */
function einlesenDateiWaehlen(f) {
  if (f) { einlesenDateienAnnehmen([f]); return; }
  const ablage = document.getElementById('einlesen-ablage');
  if (!ablage) return;
  let datei = document.getElementById('einlesen-datei');
  if (!datei) {
    ablage.insertAdjacentHTML('beforeend', '<input type="file" id="einlesen-datei" multiple hidden>');
    datei = document.getElementById('einlesen-datei');
  }
  if (!datei) return;
  datei.onchange = () => { const g = Array.from(datei.files || []); datei.value = ''; if (g.length) einlesenDateienAnnehmen(g); };
  datei.click();
}
/* ══ K3 GERÄTE-IMPORT — DIE MESSREIHE (Register data.messwerte[], Schema 110, 05.12.2026, Bauplan Geräte-Import M1) ════════════════
   Werte eines Geräts (Puls, Schritte, Blutdruck, Gewicht, Schlaf) sind keine Felder eines Bereichs: ein Feld hat einen Wert, eine Messreihe
   hat Tausende. Sie stehen darum in einem eigenen Register an der Wurzel des Depots, wie der Posteingang, und werden mit dem Depot
   verschlüsselt. Ein Eintrag:
     { id, code: { system, code }, wert | komponenten: [{ code: { system, code }, wert }], einheit, einheitSystem?, beginn, ende,
       art: 'einzel' | 'tag', statistik?: { summe?, mittel?, min?, max?, anzahl }, herkunft: { geraet?, app?, datei?: { name, sha256 }, importiert },
       kennung? (nur einzel), frueher?: [{ wert, statistik?, herkunft }] (nur tag) }
   `art: 'tag'` ist ein Tageswert: `wert` ist die Summe oder das Mittel, `statistik` trägt, woraus er entstand. Es gibt keine Schwelle, keine
   Bewertung, keine Warnung (Entscheid E4): das Register hält Werte, es urteilt nicht.
   AUFNEHMEN HÄNGT AN. Ein Messwert, den es schon gibt (_messwertSchluessel: am Wert, nicht an der Datei), wird nicht doppelt aufgenommen:
   zweimal derselbe Import und ein späterer Export mit Vorgeschichte legen nichts doppelt an. Einzige Änderung an einem vorhandenen Eintrag:
   ein Tageswert aus einer Datei, den ein späterer Import mindestens so vollständig kennt, wird mit Spur ersetzt (_messwertErsetzbar,
   `frueher`). Kein Feld eines Bereichs wird geändert; das Gewicht in health.bodyWeightKg bleibt, wie die Person es eingetragen hat.
   FAIL CLOSED, wirft nie: ein Eintrag, der nicht der Form entspricht, wird mit Grund abgewiesen und nicht verbogen.
     messwert-form       kein Objekt, Code ohne system/code, Art unbekannt
     messwert-wert       weder eine endliche Zahl in wert noch Komponenten mit endlichen Zahlen
     messwert-einheit    keine Einheit, oder ein System der Einheit, das keine URI ist
     messwert-zeit       beginn oder ende ist kein Zeitpunkt nach ISO 8601, oder ende liegt vor beginn
     messwert-herkunft   ohne Herkunft oder ohne Zeitpunkt des Imports
     messwert-frueher    eine Spur, die keine Liste früherer Tageswerte mit Zahl und Herkunft ist
     messwert-spur-voll  (in spurVoll, kein Abweisen) die Spur eines Tageswerts ist voll: er bleibt, wie er ist, der neue zählt als schon da
     messwerte-zu-viele  das Register hätte mehr als MESSWERTE_MAX Einträge
   Probe: tests/messwerte-register.test.js (Speichern und Öffnen, kein Überschreiben, Idempotenz, Versionstor, je mit Rot-Beweis). */
const MESSWERTE_MAX = 2 * 1000 * 1000;
const _MESSWERT_FRUEHER_MAX = 50;
const _MESSWERT_ZEIT = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
function messwerteListe(d) {
  const q = d || data;
  return (q && Array.isArray(q.messwerte)) ? q.messwerte : [];
}
function _messwertCode(c) {
  return (c && typeof c === 'object' && typeof c.system === 'string' && c.system && typeof c.code === 'string' && c.code)
    ? { system: c.system, code: c.code } : null;
}
// Das System einer Einheit: eine absolute URI, höchstens 500 Zeichen (09.12.2026).
function _messwertSystemUri(u) { return typeof u === 'string' && u.length <= 500 && /^[a-z][a-z0-9+.-]*:\S+$/i.test(u); }
function _messwertZahl(w) { return (typeof w === 'number' && Number.isFinite(w)) ? w : null; }
// Prüft einen Eintrag und gibt die bereinigte Form zurück (nur die bekannten Schlüssel), oder den Grund.
function _messwertBereinigt(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return { grund: 'messwert-form' };
  const code = _messwertCode(e.code);
  if (!code || (e.art !== 'einzel' && e.art !== 'tag')) return { grund: 'messwert-form' };
  const aus = { id: (typeof e.id === 'string' && e.id) ? e.id : uuidV4(), code };
  if (Array.isArray(e.komponenten) && e.komponenten.length) {
    const k = [];
    for (const x of e.komponenten) {
      const kc = _messwertCode(x && x.code), kw = _messwertZahl(x && x.wert);
      if (!kc || kw === null) return { grund: 'messwert-wert' };
      k.push({ code: kc, wert: kw });
    }
    aus.komponenten = k;
  } else {
    const w = _messwertZahl(e.wert);
    if (w === null) return { grund: 'messwert-wert' };
    aus.wert = w;
  }
  if (typeof e.einheit !== 'string' || !e.einheit) return { grund: 'messwert-einheit' };
  aus.einheit = e.einheit;
  if (e.einheitSystem != null) { if (!_messwertSystemUri(e.einheitSystem)) return { grund: 'messwert-einheit' }; aus.einheitSystem = e.einheitSystem; }
  const beginn = typeof e.beginn === 'string' ? e.beginn : '';
  const ende = (e.ende === undefined || e.ende === null) ? beginn : (typeof e.ende === 'string' ? e.ende : '');
  if (!_MESSWERT_ZEIT.test(beginn) || !_MESSWERT_ZEIT.test(ende) || Date.parse(ende) < Date.parse(beginn)) return { grund: 'messwert-zeit' };
  aus.beginn = beginn; aus.ende = ende; aus.art = e.art;
  const st = _messwertStatistik(e.statistik);
  if (st) aus.statistik = st;
  // Die Kennung, die die Quelle selbst einem Einzelwert gibt (bei Apple Health creationDate und sourceName): sie trennt zwei echte, gleiche
  // Messungen und erkennt denselben Wert in einem späteren Export wieder.
  if (e.art === 'einzel' && typeof e.kennung === 'string' && e.kennung && e.kennung.length <= 500) aus.kennung = e.kennung;
  const h = e.herkunft;
  const hk = _messwertHerkunft(h);
  if (!hk) return { grund: 'messwert-herkunft' };
  aus.herkunft = hk;
  // Die Spur eines ersetzten Tageswerts: was vorher galt, mit seiner Herkunft (messwerteAufnehmen, _messwertErsetzen).
  if (e.frueher != null) {
    if (!Array.isArray(e.frueher) || e.art !== 'tag' || e.frueher.length > _MESSWERT_FRUEHER_MAX) return { grund: 'messwert-frueher' };
    const f = [];
    for (const x of e.frueher) {
      const w = _messwertZahl(x && x.wert), fh = _messwertHerkunft(x && x.herkunft);
      if (w === null || !fh) return { grund: 'messwert-frueher' };
      const sp = { wert: w, herkunft: fh };
      const fs = _messwertStatistik(x.statistik);
      if (fs) sp.statistik = fs;
      f.push(sp);
    }
    if (f.length) aus.frueher = f;
  }
  return { grund: null, eintrag: aus };
}
function _messwertStatistik(st) {
  if (!st || typeof st !== 'object') return null;
  const s = {};
  for (const n of ['summe', 'mittel', 'min', 'max', 'anzahl']) { const z = _messwertZahl(st[n]); if (z !== null) s[n] = z; }
  return Object.keys(s).length ? s : null;
}
