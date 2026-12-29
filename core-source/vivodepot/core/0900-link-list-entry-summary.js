// Spiegel zu listenEintragZusammenfassung, NUR für den docx-Export: ein Listen-Unterfeld mit
// `verweisZweck` (z. B. `fachaerzte.arzt`, `vollmachten.bevollmaechtigter`) wird über
// _verweisExportZeile gerendert, inkl. koppelndem Sektor-Eintrags-Feld (`verweisKontextFeld`, z. B.
// `fach`/`stelle`, aus DEMSELBEN Eintrag). Der Kontext-Feld-Wert wird NICHT zusätzlich als eigene
// Zeile ausgegeben (steckt schon im Verweis-Text) — alle anderen Unterfelder unverändert wie bisher.
// `opt` (Zug 1 Sensibel-Architektur, wie bei listenEintragZusammenfassung): mit opt.sektorId
// und ohne opt.inklSensibel werden sensible Unterfelder ausgelassen. Ohne opt: unverändert.
function _verweisListenEintragZusammenfassung(feld, eintrag, opt) {
  if (!eintrag || typeof eintrag !== 'object') return '';
  const o = opt || {};
  // Felder, die als Kontext EINES ANDEREN Unterfelds dienen (fach/stelle), werden übersprungen —
  // sie stecken schon im Verweis-Text der referenzierenden Zeile, nicht als eigene Zeile.
  const kontextFeldIds = new Set(
    (feld.unterFelder || []).map(u => u.verweisKontextFeld).filter(Boolean)
  );
  // Nachbesserung (20.07.2026): s. Kommentar in listenEintragZusammenfassung — dieselbe
  // Positivliste (feld.zusammenfassungFelder) gilt auch für den Docx-Export.
  const erlaubt = Array.isArray(feld.zusammenfassungFelder) ? new Set(feld.zusammenfassungFelder) : null;
  const teile = [];
  for (const uf of (feld.unterFelder || [])) {
    if (erlaubt && !erlaubt.has(uf.id)) continue;
    if (o.sektorId && !o.inklSensibel && unterfeldAusgabeSensibel(o.sektorId, feld.id, eintrag, uf, o.feldFreigabe)) continue;
    const w = eintrag[uf.id];
    if (kontextFeldIds.has(uf.id)) continue;
    if (!feldEingetragen(uf, w)) continue;
    // Block-1-Nachtrag (17.07.2026): s. Kommentar in listenEintragZusammenfassung — dieselbe
    // Sammelbegriff+genauere-Art-Unterdrückung gilt auch für den Docx-Export.
    if (uf.unterdrueckeInZusammenfassungWennGesetzt) {
      const sib = eintrag[uf.unterdrueckeInZusammenfassungWennGesetzt];
      if (sib != null && sib !== '') continue;
    }
    if (uf.verweisZweck && uf.typ === 'ref') {
      const kontext = uf.verweisKontextFeld ? eintrag[uf.verweisKontextFeld] : null;
      const t = _verweisExportZeile(uf.entitaet || 'person', uf.verweisZweck, w, kontext);
      if (t) teile.push(t);
    } else if (uf.verweisZweck && uf.typ === 'refMehrfach') {
      const kontext = uf.verweisKontextFeld ? eintrag[uf.verweisKontextFeld] : null;
      const namen = (Array.isArray(w) ? w : [])
        .map(e => _verweisExportZeile(uf.entitaet || 'person', uf.verweisZweck, e, kontext)).filter(Boolean);
      if (namen.length) teile.push(listed(namen));
    } else if (uf.typ === 'ref') {
      const n = entitaetAnzeige(w, uf.entitaet || 'person', !!o.inklSensibel);
      if (n) teile.push(n);
    } else if (uf.typ === 'refMehrfach') {
      const namen = (Array.isArray(w) ? w : []).map(e => entitaetAnzeige(e, uf.entitaet || 'person', !!o.inklSensibel)).filter(Boolean);
      if (namen.length) teile.push(listed(namen));
    } else if (uf.typ === 'auswahl') {
      const opt = (Array.isArray(uf.optionen) ? uf.optionen : []).find(o => o.wert === w);
      teile.push((opt && opt.label) || String(w));
    } else if (uf.typ === 'datum') {
      teile.push(_datumMitBeschriftung(feldAusgabeBeschriftung(uf), w));
    } else {
      teile.push(String(w));
    }
  }
  return teile.join(' · ');
}

// U2-ADR-074 (Konten, Teil 2): Bankvollmacht-Verweis PRO KONTO auf die stabile Record-id einer
// art:'bank'-Vollmacht in Vorsorge (rückwärts-Verweis, analog dem `mappe`-Muster: ein `ref`, der eine
// id gegen eine Daten-Sammlung auflöst). Die bevollmächtigte Person ist SINGLE SOURCE OF TRUTH aus dem
// Vorsorge-Record — kein Freitext, kein Doppel. Der Vollmacht-Record trägt kein Bank-Feld; das Label
// unterscheidet über Person(en) + Ablageort. Toleriert gelöschte/umbenannte Records (liefert '').
// U2-ADR-089 Teil A Block 1 (17.07.): Pfad umgestellt von der alten, Vollmacht-exklusiven
// `vollmachten`-Liste auf die geteilte `vorsorge_instrumente`-Liste, gefiltert auf
// typ:'enduring-power-of-attorney' (Schema-Bump hängt die alten Records um, s. depotNormalisieren).
// A row of the kind of a reference. A definition without a condition names no row, so a gap never offers the rows of another kind.
function _rowIsOfKind(def, r) {
  const where = (def && def.where) || {}, fields = Object.keys(where);
  return !!(fields.length && r && r.id) && fields.every((f) => r[f] === where[f]);
}
function _rowReferenceRows(kind) {
  const def = _eigenerWert(ROW_REFERENCES, kind);
  const area = def && data && data.sektoren && data.sektoren[def.area];
  const rows = area && area[def.list];
  return Array.isArray(rows) ? rows.filter((r) => _rowIsOfKind(def, r)) : [];
}
// All references of a kind from one row to another, in fields and in rows; which fields these are, the catalogue says (`entitaet`).
function _rowReferencesMove(areas, kind, from, to) {
  const moved = (w) => (Array.isArray(w) ? w.map(moved) : (_istJsonObjekt(w) && w.ref === from) ? Object.assign({}, w, { ref: to }) : w);
  for (const [areaId, area] of Object.entries(areas)) {
    if (!_istJsonObjekt(area)) continue;
    for (const fieldId of Object.keys(area)) {
      const def = feldDefFuer(areaId, fieldId);
      if (!def) continue;
      if (def.entitaet === kind) { area[fieldId] = moved(area[fieldId]); continue; }
      const parts = (def.unterFelder || []).filter((u) => u && u.entitaet === kind);
      if (parts.length && Array.isArray(area[fieldId])) area[fieldId] = area[fieldId].map((row) => (_istJsonObjekt(row)
        ? Object.assign({}, row, Object.fromEntries(parts.filter((u) => u.id in row).map((u) => [u.id, moved(row[u.id])]))) : row));
    }
  }
}
/* `free === false` (an output): a detail is protected there as in its own list; otherwise an account named the place where a power of attorney is kept.
   The screen and the selection show it. Probe: tests/kurzakte-angebot.test.js.
   The persons follow the same rule: one marked as private stands there only as private, and a list protected as a whole gives nothing but the kind.
   Probe: tests/konto-bankvollmacht-private-person.test.js. */
function _rowReferenceLabel(kind, row, free) {
  const def = _eigenerWert(ROW_REFERENCES, kind);
  if (!row || !def) return '';
  const list = free === false ? feldDefFuer(def.area, def.list) : null, filled = (x) => !!x && String(x).trim() !== '';
  const held = (f) => {
    const part = list && (list.unterFelder || []).find((u) => u.id === f);
    return free === false && (!part || unterfeldAusgabeSensibel(def.area, def.list, row, part, feldFreigabeTraegtUnterfelder(list, def.area)));
  };
  if (free === false && (!list || ohneAuswahl(() => feldIstSensibel(list, def.area)))) return STRINGS[def.fallback.satz];
  const named = free === false ? _ohnePrivateMitRolle(def.area, def.list, row)[def.persons] : row[def.persons];
  const persons = listed((Array.isArray(named) ? named : []).map((p) => personName(p)).filter(Boolean));
  const text = [persons].concat((def.details || []).filter((f) => !held(f)).map((f) => row[f])).filter(filled).join(' · ');
  // The row exists although nothing of it may be said: its kind stands there, never an empty value.
  return text || ((def.details || []).some((f) => held(f) && filled(row[f])) ? STRINGS[def.fallback.satz] : '');
}
function rowReferenceText(refObj, kind, full) {
  const id = (typeof refObj === 'string') ? refObj : (refObj && refObj.ref) || '';
  // The PDF of a narrow circle draws with `full`, as its data are filtered already; the row however is looked up in the depot here.
  return id ? _rowReferenceLabel(kind, _rowReferenceRows(kind).find((r) => r.id === id), !!full && !_nurFreigegebeneNamen) : '';
}
// The hint under a selection that stays empty: shown while the person has a document that already covers the matter in general (K2, phase 6).
function _rowReferenceHintHTML(kind) {
  const hint = (_eigenerWert(ROW_REFERENCES, kind) || {}).hint;
  if (!hint) return null;
  const def = ROW_REFERENCES[kind], area = (data && data.sektoren && data.sektoren[def.area]) || {};
  const applies = Object.keys(hint.whenField || {}).some((f) => area[f] === hint.whenField[f])
    || (!!hint.whenRow && (Array.isArray(area[def.list]) ? area[def.list] : []).some((r) => r && r.id && Object.keys(hint.whenRow).every((f) => r[f] === hint.whenRow[f])));
  return applies ? feldHinweisHTML(STRINGS[hint.satz]) : null;
}

// U2-ADR-089 Entscheidung 4/5 (17.07.) — Einzigartigkeits-Policy je Instrument-Typ, bei Vollmacht
// zusätzlich je Art. Fehlender Schlüssel = nicht einzigartig (defensiv: unbekannte Typen/Arten
// blockieren nichts). Vollmacht selbst hat keine pauschale Einzigartigkeit auf Typ-Ebene — sie
// läuft komplett über die verschachtelte `enduring-power-of-attorney`-Art-Zuordnung.
// Die Policy steht im Inhalts-Modul `vorsorge-regeln` (einzigartig). „Ausbildung und Betreuerbestellung", Zug 2 (12.08.2026): eine
// Betreuerbestellung ist EIN aktuell geltender Gerichtsbeschluss; eine Ablösung ändert denselben Eintrag, legt keinen zweiten an.
const VORSORGE_EINZIGARTIG = _VORSORGE_REGELN.einzigartig || Object.freeze({});
function _instrumentEinzigartig(typ, art) {
  const regel = _eigenerWert(VORSORGE_EINZIGARTIG, typ);
  if (regel == null) return false;
  if (typeof regel === 'object') return art != null ? !!regel[art] : false;
  return !!regel;
}
// Existiert bereits ein Eintrag dieses
// typ (+ art, falls angegeben) in der geteilten Instrument-Liste? Reine Anzeige-/Prüf-Funktion,
// kein Notfall-/Schema-Pfad.
function _instrumentVorhanden(typ, art) {
  return _vorsorgeZeilen().some(r => r && instrumentTypeOf(r) === typ && (art == null || _eigenerWert(r, _VORSORGE_ORTE.artFeld) === art) && r.id);
}
// Options of a selection, one per matching row {id, name}; a row without persons and details gets the fallback text of the module.
function rowReferenceOptions(kind) {
  const def = _eigenerWert(ROW_REFERENCES, kind);
  return _rowReferenceRows(kind).map((r) => ({ id: r.id, name: _rowReferenceLabel(kind, r) || STRINGS[def.fallback.satz] }));
}
// Gespeicherte Verweise außerhalb der Vorschläge (verwaist oder andere Art) als zusätzliche Einträge: die Auswahl zeigt sie
// gewählt, und bearbeitungSpeichern bzw. das Sammeln der Kästchen verliert sie nicht still (Befunde VERWEIS-VERLUST-DOKUMENT,
// VERWEIS-VERLUST-BANKVOLLMACHT). Probe: tests/verweis-auswahl-dokument-bankvollmacht.test.js.
function _verweiseAusserhalb(vorschlaege, refs, nameVon) {
  return refs.filter((r, i) => r && refs.indexOf(r) === i && !vorschlaege.some(v => v.id === r))
    .map(r => ({ id: r, name: nameVon(r) || STRINGS.konfliktDatumUnbekannt }));
}
// Label of a stored reference whose row no longer matches the condition: any row of the same list.
function _rowReferenceNameById(kind, id) {
  const def = _eigenerWert(ROW_REFERENCES, kind) || {};
  const rows = ((data && data.sektoren && data.sektoren[def.area]) || {})[def.list];
  return _rowReferenceLabel(kind, (Array.isArray(rows) ? rows : []).find((x) => x && x.id === id));
}
// U2-ADR-074 (Nachtrag, Kardinalität B): Mehrfachauswahl der Bankvollmachten als Ankreuz-Liste. Jede
// art:'bank'-Vollmacht eine Zeile (Person·Ort); angehakt, wenn ihre Record-id im Array {ref} steht. Kein
// Freitext, keine Neu-Anlage (Vollmachten entstehen in Vorsorge). Speicherform bleibt [{ref}] (generisch).
function _refmRowReferenceHTML(feld, roh) {
  const fid = feld.id, kind = feld.entitaet, def = ROW_REFERENCES[kind];
  const arr = Array.isArray(roh) ? roh : (roh && typeof roh === 'object' && roh.ref ? [roh] : []);   // tolerant: Einzel-Ref → [Ref]
  const gewaehlt = new Set(arr.map(e => (e && e.ref) || '').filter(Boolean));
  const al = ' aria-label="' + escapeHTML(String(feld.label != null ? feld.label : fid)).replace(/"/g, '&quot;') + '"';
  const options = rowReferenceOptions(kind);
  const kandidaten = options.concat(_verweiseAusserhalb(options, [...gewaehlt], (id) => _rowReferenceNameById(kind, id)));
  // K2 (Phase 6): Hinweis, wenn eine Vorsorgevollmacht existiert, aber für DIESES Konto keine Bankvollmacht
  // gewählt ist. Die Vorsorgevollmacht deckt das Konto global (Bild C), doch manche Banken wollen zusätzlich
  // eine eigene Bankvollmacht — der Bürger soll bei der Bank nachfragen, statt die leere Auswahl zu deuten.
  // Steht AUSSERHALB des .feld-refm-check-Containers (keine Checkbox), berührt _refmCheckSammeln nicht.
  const vv = gewaehlt.size === 0 ? _rowReferenceHintHTML(kind) : null;
  const vvHinweis = vv ? vv.html : '';
  if (!kandidaten.length) {
    return '<div class="feld-refm-check" data-refm-check="' + escapeAttr(fid) + '" data-entitaet="' + escapeAttr(kind) + '"' + al +
      '><span class="leer">' + escapeHTML(STRINGS[def.empty.satz]) + '</span></div>' + vvHinweis;
  }
  let h = '<div class="feld-refm-check" data-refm-check="' + escapeAttr(fid) + '" data-entitaet="' + escapeAttr(kind) + '" role="group"' + al + '>';
  for (const k of kandidaten) {
    const chk = gewaehlt.has(k.id) ? ' checked' : '';
    h += '<label class="refm-check-zeile"><input type="checkbox" data-refm-opt="' + escapeAttr(fid) + '" value="' +
      escapeHTML(String(k.id)).replace(/"/g, '&quot;') + '"' + chk + '> <span>' + escapeHTML(k.name) + '</span></label>';
  }
  return _eingabenBeschreiben(h + '</div>', vv && vv.id) + vvHinweis;
}
// Angehakte Kästchen → Array {ref} (Reihenfolge = DOM/Kandidaten-Reihenfolge).
function _refmCheckSammeln(modalEl, fid) {
  if (!modalEl || !modalEl.querySelectorAll) return [];
  const out = [];
  modalEl.querySelectorAll('[data-refm-opt="' + fid + '"]').forEach(b => { if (b.checked && b.value) out.push({ ref: String(b.value) }); });
  return out;
}

/* ── Dokumenten-Mappe (U2-ADR-013) — Datenmodell + ref:mappe + Maschine ───────────
   Einträge liegen in data.mappe[] (Array von {id, …}, dasselbe Muster wie data.menschen[]);
   die Datei-Bytes als Data-URL inline in `inhalt`. KEIN eigener Krypto-Pfad — die Mappe ist
   Teil von `data` und fährt mit encryptDepot/decryptDepot (krypto-agnostisch, übersteht die
   Krypto-Konsolidierung). Urheberschaft schlank: nur `hinzugefuegtAm` (Datum), kein „wer"
   (kommt mit Block 4). Bereichs-Zuordnung optional → Default „allgemein". */
const MAPPE_BEREICH_DEFAULT = 'allgemein';
function mappeEintragHinzufuegen(patch) {
  if (!data) throw _keinDepotFehler();
  if (!Array.isArray(data.mappe)) data.mappe = [];
  const p = patch || {}, store = _originalStore();
  if (p.autoritativ && !store) throw new Error('original-store-missing');   // its identifier would be lost
  // Harte Gesamt-Obergrenze („Speichergrenzen", 12.08.2026, Zug 2) — EIN Prüfpunkt für
  // alle Aufrufer (Datei-Picker, autoritativer Import — Gesundheit und seit U2-ADR-443 Bildung —,
  // selbst erzeugtes Dokument in die Mappe), nicht je eine Einzelprüfung. Prüft VOR dem Ablegen, mit der Größe DIESES neuen
  // Eintrags mitgerechnet — nichts Bestehendes geht verloren, nur die neue Ablage wird verweigert.
  const projizierteGroesse = depotGroesseBytes() + (Number(p.groesse) || 0);
  if (projizierteGroesse > MAPPE_GESAMT_HARTE_GRENZE_BYTES) {
    const e = _kennungsFehler('depot-zu-gross', '', projizierteGroesse);
    e.vdDepotZuGross = true;
    throw e;
  }
  const id = uuidV4();
  const eintrag = {
    id,
    beschriftung: String(p.beschriftung || p.dateiname || '').trim(),
    bereich: (p.bereich != null && p.bereich !== '') ? String(p.bereich) : MAPPE_BEREICH_DEFAULT,
    dateiname: String(p.dateiname || ''),
    mime: String(p.mime || ''),
    groesse: Number(p.groesse) || 0,
    sensibel: !!p.sensibel,
    inhalt: String(p.inhalt || ''),                          // Data-URL (Base64) — inline, mitverschlüsselt
    hinzugefuegtAm: heuteLokal(),   // lokaler Kalendertag, nur das Datum (kein „wer", U2-ADR-013)
    // Schema 24 (U2-ADR-045) — autoritative Original-Ablage: ein verbatim eingelesenes, extern
    // ausgestelltes Dokument (z. B. eu-lab-Laborbefund). autoritativ:true ⇒ read-only (mappeEntfernen sperrt).
    autoritativ: !!p.autoritativ,
    aussteller: String(p.aussteller || ''),
    importDatum: String(p.importDatum || ''),
    ...(store ? { [store]: String(p.originalKind || p[store] || '') } : {}),
  };
  // U2-ADR-468: ein selbst erzeugtes Dokument (Entwurf aus Vivodepot) ist nie eine unterschriebene Urschrift. Nur `true` wird
  // gespeichert, die Abwesenheit ist die Norm — wie bei der Markierung „Privat“ am Personen-Eintrag.
  if (p.erzeugtVonVivodepot === true) eintrag.erzeugtVonVivodepot = true;
  // UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): über ein Verweisfeld hochgeladen (z. B. das Profilfoto). Nur `true` wird gespeichert;
  // ein so markierter Eintrag fällt weg, wenn die Person ihn im Feld ersetzt und nichts anderes mehr auf ihn zeigt (_verweisfeldSetzen).
  if (p.ausVerweisfeld === true) eintrag.ausVerweisfeld = true;
  // PDF neben ihrem Original: die Markierung ist beim Einlesen entschieden, ein späteres Öffnen trägt sie nicht noch einmal nach.
  if (p.markierungGeerbt === true) eintrag.markierungGeerbt = true;
  // L6 (02.11.2026): über einen Freigabe-Link empfangen — nur Host und Tag, nie die Adresse und nie der Schlüssel.
  if (p.empfangenUeber && typeof p.empfangenUeber === 'object' && typeof p.empfangenUeber.host === 'string') {
    eintrag.empfangenUeber = { host: p.empfangenUeber.host.slice(0, 253), am: String(p.empfangenUeber.am || '').slice(0, 10) };
  }
  data.mappe.push(eintrag);
  // DOKUMENT-IN-MAPPE-UNGESICHERT (22.12.2026): Wer das Depot ändert, markiert selbst, wie sektorFeldSetzen und listenEintragHinzufuegen.
  // Vorher lag es an jedem Aufrufer, und das abgelegte Dokument fehlte nach dem Schließen. Probe: tests/aenderung-markiert-an-der-quelle.test.js
  markiereUngespeichert(1);
  return id;
}
function mappeEintrag(id) {
  const shown = _shownDepot();
  return _entryById(shown && shown.mappe, id) || null;
}
// Ref:mappe-Auflösung — override > Beschriftung des verwiesenen Eintrags > ''. Fehlt der
// Eintrag (gelöscht), liefert sie '' (kein toter Verweis). Analog personName/institutionName.
function mappeName(refObj) {
  if (!refObj) return '';
  if (typeof refObj === 'string') return refObj;
  if (typeof refObj.override === 'string' && refObj.override) return refObj.override;
  const m = mappeEintrag(refObj.ref);
  return (m && (m.beschriftung || m.dateiname)) || '';
}
// Entfernt einen Eintrag UND dereferenziert ihn: jedes Sektor-Feld, dessen Wert {ref:<id>} auf
// diesen Eintrag zeigt, wird auf null gesetzt (kein toter Verweis). uuid-Ids sind global eindeutig,
// darum trifft das nur Mappen-Refs.
function mappeEntfernen(id) {
  if (!data || !Array.isArray(data.mappe)) return false;
  // U2-ADR-045 (Nachtrag): autoritative Originale sind nicht BEARBEITBAR (Integrität der Attestierung —
  // es gibt ohnehin keinen Edit-Pfad), aber SEHR WOHL ENTFERNBAR. „Es ist ihre Datei": kein Guard mehr.
  // Der frühere `if (autoritativ) return false` war die stille Ausweitung von „nicht bearbeiten" auf
  // „nicht löschen", für die die ADR nie argumentierte. Bereits übernommene Werte (Skalare) bleiben —
  // die Dereferenzierung unten trifft nur `ref:mappe`-Felder (Wert = {ref:id}), keine übernommenen Werte.
  const vorher = data.mappe.length;
  data.mappe = data.mappe.filter(m => m.id !== id);
  const entfernt = data.mappe.length < vorher;
  if (entfernt && data.sektoren && typeof data.sektoren === 'object') {
    for (const sek of Object.keys(data.sektoren)) {
      const obj = data.sektoren[sek];
      if (!obj || typeof obj !== 'object') continue;
      for (const f of Object.keys(obj)) {
        const v = obj[f];
        if (v && typeof v === 'object' && v.ref === id) obj[f] = null;   // Dereferenzierung
      }
    }
  }
  if (entfernt) markiereUngespeichert(1);
  return entfernt;
}
// Depot-Gesamtgröße (für die Mappen-Anzeige „Ihr Depot: 14 MB"). Honest: die serialisierte
// Byte-Größe der Depot-Daten; die Mappe (Data-URLs) dominiert. Reine Lese-Funktion.
function depotGroesseBytes() {
  try { return data ? new TextEncoder().encode(JSON.stringify(data)).length : 0; }
  catch (e) { return 0; }
}
function groesseLesbar(bytes) {
  const b = Number(bytes) || 0;
  // U2-ADR-024: Bytes sind keine Bürger-Einheit. Unter 1 KB sagt „< 1 KB" statt einer Roh-Byte-Zahl.
  if (b < 1024) return STRINGS.groesseUnter1KB;
  // Die Zahl nach der Regel des Produkts (Dezimaltrenner), die Einheit nennt das Sprachmodul.
  if (b < 1024 * 1024) return STRINGS.sizeKB.replace('{zahl}', () => zahlAnzeigen(b / 1024, { stellen: 0 }));
  return STRINGS.sizeMB.replace('{zahl}', () => zahlAnzeigen(b / (1024 * 1024), { stellen: 1 }));
}

// Selbst-erklärter Akteur (niedrigschwellig): trägt sich als Person ein und wird
// Sitzungs-Akteur mit Eigenschaft 'selbst'. NICHT kryptografisch bewiesen — es wird
// bewusst KEINE Credential-Prüfung vorgetäuscht (VC-Bindung ist eine spätere Schicht).
function akteurSelbstErklaeren(name) {
  const personId = personSicherstellen(name);
  return setzeSitzungsAkteur({ personId, eigenschaft: 'selbst' });
}

// Findet die personId der/des Inhaber*in READ-ONLY (legt NICHTS an) — Drei-Stufen-Reihenfolge:
//   1) explizit gespeichert (data.inhaberPersonId, beim Anlegen gesetzt),
//   2) jüngster Urheberschafts-Stempel mit eigenschaft:'selbst' (STRIKT — wer für eine andere Person handelt,
//      wird NIE als Inhaber wiedergefunden),
//   3) per Identitäts-Name gematchte Person.
// null, wenn nichts greift (leeres Alt-Depot ohne Spur). Wirft nie.
function _inhaberPersonIdFinden() {
  if (!data) return null;
  const menschen = Array.isArray(data.menschen) ? data.menschen : [];
  const istEchtePerson = (id) => !!(id && menschen.some(m => m && m.id === id));
  // 1) explizit gespeichert
  if (istEchtePerson(data.inhaberPersonId)) return data.inhaberPersonId;
  // 2) jüngster 'selbst'-Stempel (nie wer für eine andere Person handelt) — über alle Sektor-/Situations-Namespaces
  let bester = null;
  const u = (data.urheberschaft && typeof data.urheberschaft === 'object') ? data.urheberschaft : {};
  for (const ns of Object.keys(u)) {
    const felder = u[ns]; if (!felder || typeof felder !== 'object') continue;
    for (const fid of Object.keys(felder)) {
      const kette = felder[fid]; if (!Array.isArray(kette)) continue;
      for (const st of kette) {
        if (!st || st.eigenschaft !== 'selbst' || !st.akteur) continue;   // STRIKT eigenschaft:'selbst'
        if (!bester || String(st.zeitpunkt || '') > String(bester.zeitpunkt || '')) bester = st;
      }
    }
  }
  if (bester && istEchtePerson(bester.akteur)) return bester.akteur;
  // 3) per Identitäts-Name
  const id = _identitaetDes(data);
  const name = identitaetAnzeigename(id);
  if (name) {
    const treffer = menschen.find(m => m && (m.name || '').trim() === name);
    if (treffer) return treffer.id;
  }
  return null;
}

// Etabliert beim WIEDEREINTRITT (Entsperren/Booten) den Inhaber als 'selbst'-Sitzungs-Akteur OHNE
// Dublette: bestehende Inhaber-Person wiederfinden; nur als letzter Ausweg (leeres Alt-Depot ohne
// jede Spur) aus dem Identitäts-Namen anlegen. Heilt data.inhaberPersonId für künftige Starts.
// NICHT den Anlege-Akteur und NICHT den Akteur im Sub-Depot, der für eine andere Person handelt, überschreiben — der Aufrufer
// ruft nur, wenn noch kein Sitzungs-Akteur gesetzt ist.
// A534 (25.08.2026, Befund): diese Funktion lief bislang UNGESCHÜTZT hinter
// einem Aufrufer-seitigen `try{}catch(_){}` (betreteApp) — warf sie (z. B. an einer Datenform,
// die eine frühere Migrationsstufe hinterlassen hat), blieb der Sitzungs-Akteur für die GANZE
// Sitzung `null`, und `darfBearbeiten()` liefert app-weit `false`: jedes Feld in jedem Bereich
// rendert read-only, ohne jede Meldung — genau das traf sie live an ihrem eigenen Depot.
// „Ein interner Schritt darf einen Menschen niemals aus dem eigenen Depot aussperren" gilt HIER
// härter als überall sonst: jeder Teilschritt bekommt sein EIGENES Sicherheitsnetz, sodass ein
// Fehlschlag an EINER Stelle die übrigen Ausweichstufen nicht mitreißt. Erst wenn wirklich JEDE
// Stufe scheitert, liefert die Funktion `null` — der Aufrufer meldet das dann sichtbar
// (akteurBootstrapFehlerNoetig), aber diese Funktion selbst gibt vorher nicht auf.
function inhaberAkteurEtablieren() {
  if (!data) return null;
  let personId = null;
  try { personId = _inhaberPersonIdFinden(); } catch (e) { console.error('inhaber-person-suche-gescheitert', e); }
  if (!personId) {
    try {
      const id = _identitaetDes(data);
      const name = identitaetAnzeigename(id);
      personId = personSicherstellen(name);   // letzter Ausweg: leeres Alt-Depot ohne Spur
    } catch (e) { console.error('inhaber-person-nicht-angelegt', e); }
  }
  if (!personId) {
    // Notanker: selbst der Name-Ausweg kann an einer kaputten `data.sektoren.identity` scheitern —
    // ein Eintrag ganz ohne Namen ist immer noch ein gültiger Sitzungs-Akteur, kein leerer.
    try { personId = personSicherstellen(''); } catch (e) { console.error('inhaber-notanker-nicht-angelegt', e); }
  }
  if (!personId) return null;                // alle drei Stufen sind gescheitert — sehr unwahrscheinlich
  try { data.inhaberPersonId = personId; } catch (e) { console.error('inhaber-person-nicht-eingetragen', e); }
  try { return setzeSitzungsAkteur({ personId, eigenschaft: 'selbst' }); }
  catch (e) { console.error('inhaber-akteur-nicht-gesetzt', e); return null; }
}
