/* SOURCE-FILE:BEGIN migrations/reader-legacy.js — filled by the build (tools/lib/source-files.js); empty in the source file. */
const READER_LEGACY = null;
/* SOURCE-FILE:END */

/* ════════════════════════════════════════════════════════════════════════════
   U2-ADR-089 Block 2 (Lese-Spiegel) — abgeleitete Instrument-Zeile
   ────────────────────────────────────────────────────────────────────────────
   Wortgleicher Spiegel des Kern-Verhaltens (vivodepot.html, instrumentZeileModell):
   „gibt es dieses Vorsorge-Instrument?" wird aus Record ODER Gate abgeleitet, nicht
   mehr aus dem flachen Gate allein. Ein Instrument, das nur als Record existiert,
   verschwand hier vorher lautlos aus dem Situationsblatt — genau die Regression, die
   Block 1 in der Lese-App hinterlassen hatte (aa15787, eine Registry weiter).

   Die Typ→Gate-Zuordnung ist ein bewusster SPIEGEL von ERKENNUNG_LEITFELDER im Kern
   (Freigabe, 22.07.2026). Die Lese-App besitzt diese Registry nicht, also wird
   die Zuordnung hier klein gehalten. Sie ist GESCHLOSSEN, keine offene Aufzählung:
   die vier Gates sind historisch und eingefroren, Sorgerechts- und KI-Verfügung haben
   nie eines bekommen. Ein siebtes Instrument erweitert diese Map NICHT — es hätte
   schlicht kein Gate und zeigte record-only. */
const INSTRUMENT_ZEILE_PRAEFIX = 'instrument:';

/* ── U2-ADR-096 · Unterfeld-Adressierung für typisierte Listen (Spiegel zum Kern) ──
   Byte-gleiche Logik wie in vivodepot.html. Die Lese-App ist ein EIGENSTÄNDIGER Konsument
   (U2-ADR-089-Nachtrag): jeder Selektor-Fix muss zweimal gebaut werden, sonst zeigt sie
   an derselben Stelle nichts. `genauEine` traegt die Notfall-Sonderregel (§5). */
const LISTEN_AUSWAHLFORM = _LESE_ALTBESTAND.auswahlform || Object.freeze({});
const LISTEN_AUSWAHLFORM_STANDARD = 'alle';
const LISTEN_UNTERFELD_PRAEFIX = 'liste:';
/* NOTFALLKARTE-VOLLMACHTART (18.10.2026): dieselbe Regel wie im Kern — eine Bankvollmacht nennt nie die Person, die über die eigene
   Behandlung entscheidet. Welche Arten zählen, steht als Positivliste im gemeinsamen Modul `list-row-filters`; ohne Angabe zählt keine. */
const LIST_ROW_FILTERS = _tiefEingefroren(inhaltAusModul('list-row-filters', 'objekt'));
function _rowFilterPasses(name, row) {
  const filter = _eigenerWert(LIST_ROW_FILTERS, name);
  const fields = filter && typeof filter === 'object' ? Object.keys(filter) : [];
  if (!row || typeof row !== 'object' || !fields.length) return false;
  return fields.every((f) => Array.isArray(filter[f]) && filter[f].indexOf(row[f] == null || row[f] === '' ? null : row[f]) >= 0);
}
function listenZeilenWaehlen(sektorId, listeId, typWert, opt) {
  const o = opt || {};
  // Which subfield holds the kind of the row says the role of the area (instrumentTypeField); without it no row is chosen.
  const disk = o.diskriminante || instrumentTypeField();
  const alle = ((data && data.sektoren && data.sektoren[sektorId]) || {})[listeId];
  if (!Array.isArray(alle)) return [];
  const filter = o.nur && _eigenerWert(LIST_ROW_FILTERS, o.nur) ? (r) => _rowFilterPasses(o.nur, r) : null;
  if (o.nur && !filter) throw new Error('listen-filter-unbekannt:' + o.nur);
  const treffer = alle.filter(r => r && r[disk] === typWert && (!filter || filter(r)));
  if (treffer.length <= 1) return treffer;
  const form = o.genauEine ? 'neueste'
    : (((LISTEN_AUSWAHLFORM[listeId] || {})[typWert]) || LISTEN_AUSWAHLFORM_STANDARD);
  if (form !== 'neueste') return treffer;
  // Which subfield holds the date says the module `vorsorge-ablauf` (`orte.standFeld`), as in the kernel.
  const datumFeld = o.datumFeld || _VORSORGE_ORTE_LESEN.standFeld;
  const datiert = treffer.filter(r => typeof r[datumFeld] === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r[datumFeld]));
  // §5a: Im Notfall-Pfad ist der „alle"-Rueckfall GESPERRT — er hoebe die Klartext-Grenze auf.
  // Dann entscheidet die erste gespeicherte Zeile (deterministisch, stabil ueber die Record-id).
  if (!datiert.length) return o.genauEine ? [treffer[0]] : treffer;
  let best = datiert[0];
  for (const r of datiert) if (String(r[datumFeld]) > String(best[datumFeld])) best = r;
  return [best];
}
function listenUnterfeldRoh(sektorId, listeId, typWert, unterfeldId, opt) {
  return listenZeilenWaehlen(sektorId, listeId, typWert, opt)
    .map(r => r[unterfeldId]).filter(v => v != null && v !== '');
}
function _listenSelektorZerlegen(feldId) {
  if (typeof feldId !== 'string' || !feldId.startsWith(LISTEN_UNTERFELD_PRAEFIX)) return null;
  const t = feldId.slice(LISTEN_UNTERFELD_PRAEFIX.length).split(':');
  if (t.length !== 3 || t.some(x => !x)) return null;
  return { listeId: t[0], typWert: t[1], unterfeldId: t[2] };
}
function _listenUnterfeldDef(sektorId, listeId, unterfeldId) {
  const l = (SEKTOR_BY_ID[sektorId] || { sektionen: [] }).sektionen
    .flatMap(s => s.felder || []).find(f => f.id === listeId);
  return ((l && l.unterFelder) || []).find(u => u.id === unterfeldId);
}

// Bereich und Liste der Vorsorge-Zeilen, aus dem gemeinsamen Modul `vorsorge-ablauf` (wie _VORSORGE_ORTE im Kern).
function _vorsorgeListeDefLesen() {
  const o = _VORSORGE_ORTE_LESEN, s = o.bereich ? SEKTOR_BY_ID[o.bereich] : null;
  return s && s.sektionen.flatMap(x => x.felder || []).find(f => f.id === o.liste);
}
function _vorsorgeZeilenLesen() {
  const o = _VORSORGE_ORTE_LESEN, v = o.bereich && data && data.sektoren && data.sektoren[o.bereich];
  return (v && Array.isArray(v[o.liste])) ? v[o.liste] : [];
}
/* Which subfield says the kind of a row: the role `instrumentTypUnterfeld` of the area, as in the kernel. Without the role no row has a kind. */
function instrumentTypeField() { return bereichRolle(_VORSORGE_ORTE_LESEN.bereich, 'instrumentTypUnterfeld') || ''; }
function instrumentTypeOf(row) { const f = instrumentTypeField(); return f && row ? row[f] : undefined; }
/* As in the kernel: without the role the kind of a row is unknown. A release in the file then shows nothing, a withdrawal for any kind holds for every row,
   and a sensitive subfield stays back. */
function instrumentKindUnknown(listId) { return !instrumentTypeField() && (!_VORSORGE_ORTE_LESEN.liste || listId === _VORSORGE_ORTE_LESEN.liste); }
function _withdrawnForAnyKind(areaId, listId, subfieldId) {
  const own = _eigenerWert((data || {}).sensibelFelder || {}, areaId) || {};
  return Object.keys(own).some((k) => { const s = own[k] ? _listenSelektorZerlegen(k) : null; return !!s && s.listeId === listId && s.unterfeldId === subfieldId; });
}
function _instrumentTypLabelLesen(typ) {
  const liste = _vorsorgeListeDefLesen();
  const typFeld = liste && (liste.unterFelder || []).find(f => f.id === instrumentTypeField());
  const opt = typFeld && (typFeld.optionen || []).find(o => o.wert === typ);
  return (opt && _optionLabelLesen(_VORSORGE_ORTE_LESEN.bereich, _VORSORGE_ORTE_LESEN.liste, instrumentTypeField(), opt)) || typ;
}
function _instrumentVorhandenLesen(typ) {
  return _vorsorgeZeilenLesen().some(r => r && instrumentTypeOf(r) === typ && r.id);
}
// {feld, roh} einer Instrument-Zeile. Record schlägt Gate; ohne Record trägt das Gate
// weiter „in Vorbereitung" — den Zustand, den ein Record nicht ausdrücken kann.
/* Mirror of the kernel (U2-ADR-096, instrumentZeileOptionen): a function, so that the word follows the language of the opened file. */
function instrumentZeileOptionenLesen() {
  return [{ wert: 'ja', label: STRINGS.instrumentVorhanden }];
}
function instrumentZeileModellLesen(typ) {
  const feld = { id: INSTRUMENT_ZEILE_PRAEFIX + typ, label: _instrumentTypLabelLesen(typ),
    typ: 'auswahl', optionen: instrumentZeileOptionenLesen() };
  return { feld, roh: _instrumentVorhandenLesen(typ) ? 'ja' : undefined };
}

/* Registers what the opened file brings along: situations, languages, legal areas, areas, templates for relatives. */
function _registerDepotModules(obj) {
  /* Glied 8 (18.08.2026): DER EINE TRICHTER. Alle vier Stellen, an denen ein entschlüsseltes
     Depot in `data` landet, laufen hier hindurch — Voll-Depot, Sub-Depot, Klartext und
     Klartext-roh. Die Anmeldung gehört darum hierher und nicht viermal daneben; genau die
     Verteilung, an der der Kern seine Register-Wege verloren hatte (U2-ADR-145).
     Sie darf das Öffnen NIE brechen: ein Empfänger, der an einem fremden Modul abstürzt,
     ist schlimmer als einer, der die eingebaute Sprache zeigt. */
  // Die Situationen der Datei zuerst: die bekannten Kennungen der Textsätze (situation:…) werden aus ihnen abgeleitet.
  try { _situationenAusDepotAnmeldenLesen(obj); } catch (e) { /* dito — SIT2a */ }
  try { _textsatzModuleAusDepotAnmelden(obj); } catch (e) { /* Registry-Aufbau bricht kein Depot */ }
  // A479 — dieselbe Stelle wie im Kern (depotLaden): die Wirkungen, die nicht über einen
  // Text laufen, direkt nach dem Registry-Aufbau, einmal, nicht an jeder Sicht.
  try { textsatzSchreibrichtungAnwenden(); } catch (e) { /* dito */ }
  try { textsatzSprachkennungAnwenden(); } catch (e) { /* dito */ }
  try { _rechtsraumModuleAusDepotAnmelden(obj); } catch (e) { /* dito */ }
  /* U2-ADR-323 — dieselbe Stelle wie im Kern (depotLaden) und aus demselben Grund wie die
     beiden Zeilen darueber: alle vier Wege, auf denen ein entschluesseltes Depot in `data`
     landet, laufen durch diesen Trichter. Ein fremdes Modul darf das Oeffnen nie brechen —
     schlaegt die Anmeldung fehl, bleiben die dreizehn eingebauten Bereiche stehen. */
  try { _bereichsModuleAusDepotAnmeldenLesen(obj); } catch (e) { /* dito */ }
  try { _logikModuleVerwuerfeErfassenLesen(obj); } catch (e) { /* dito — die Spur darf das Öffnen nie brechen */ }
  try { _angehoerigenVorlagenAusDepotAnmeldenLesen(obj); } catch (e) { /* dito — ANG1 */ }
}
/* ── B8 (23.09.2026): Korb 1 wird mehrwertig — BYTEGLEICHER Spiegel des Kerns ──────────────────────
   Schnitt Glied 3 (22.08.2026, A448, U2-ADR-161) baute im Kern neun Flachfeldgruppen zu Listen um
   (`_korb1MehrwertigMigrieren`, läuft bei JEDEM Öffnen, NACH der Kennungs-Umschreibung). Die Lese-App
   bekam die Listen-DEFINITIONEN (SEKTOREN-Generator), aber nie die Migration der WERTE: eine Datei von
   vor dem 22.08. zeigte Ausweis, Aufenthaltstitel, Krankenkassenkarte, RV-Nummer & Co. nicht mehr —
   gemessen über Kern-Stufe 65 in tests/lese-app-migrations-paritaet.test.js. Die zwei Deklarationen
   unten sind Zeichen für Zeichen die des Kerns; tests/lese-app-migrations-paritaet.test.js hält sie
   gleich (Drift = rot), damit aus dem Spiegel keine Nachpflege-Stelle wird. */
const _KORB1_GRUPPEN = inhaltAusModul('korb1-gruppen', 'liste');
