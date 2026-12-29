function _pruefzifferMeldeformen() {
  if (_pruefzifferMeldeSpeicher) return _pruefzifferMeldeSpeicher;
  let tpl = null;
  try {
    const modul = _rechtsraumModulDerZusammenstellung();
    tpl = modul ? _RECHTSRAUM_LISTEN_AB_WERK[rechtsraumCodeNormalisieren(modul.rechtsraum)] : null;
  } catch (_) { return Object.freeze(Object.create(null)); }   // TDZ: noch nicht ausgewertet, nicht zwischenspeichern
  _pruefzifferMeldeSpeicher = (tpl && tpl.melden) || Object.freeze(Object.create(null));
  return _pruefzifferMeldeSpeicher;
}
function _pruefzifferSchluessel(sektorId, feldId, unterfeldId) {
  return unterfeldId ? (sektorId + '.' + feldId + '.' + unterfeldId) : (sektorId + '.' + feldId);
}
/* Welche Prüfziffer-Art trägt dieses Feld? `unterfeldId` für Listen-Unterfelder (die IBAN liegt
   in `finance.accounts[].iban`). Null = keine — das ist der Normalfall. */
function pruefzifferArtFuer(sektorId, feldId, unterfeldId) {
  const schluessel = _pruefzifferSchluessel(sektorId, feldId, unterfeldId);
  const form = _eigenerWert(_pruefzifferMeldeformen(), schluessel);
  return form ? form.art : null;
}
// Ein Wert eines Feldes mit Prüfziffer aus dem Modul: ohne Leerraum, in Großbuchstaben. Trägt er die Form nicht, gibt es keine Aussage
// (true, keine Meldung); trägt er sie, entscheidet die Prüfziffer.
function _pruefzifferMeldeformStimmt(form, wert) {
  const n = wert.replace(/\s+/g, '').toUpperCase();
  if (!new RegExp(form.muster).test(n)) return true;
  return pruefzifferStimmt(form.pruefziffer, n);
}
/* REIN/testbar. Liefert null, wenn nichts zu sagen ist, sonst { art, wert }. Ein leerer Wert
   und eine Form, die gar nicht nach der Nummer aussieht, sind KEINE Meldung — sonst hätte die
   Bürgerin schon beim zweiten getippten Zeichen eine Warnung vor Augen. */
function pruefzifferHinweis(sektorId, feldId, wert, unterfeldId) {
  const schluessel = _pruefzifferSchluessel(sektorId, feldId, unterfeldId);
  const form = _eigenerWert(_pruefzifferMeldeformen(), schluessel);
  if (!form) return null;
  if (typeof wert !== 'string' || !wert.trim()) return null;
  return _pruefzifferMeldeformStimmt(form, wert) ? null : { art: form.art, wert: wert.trim() };
}

// Plausibilitäts-Prüfung pro Feldtyp — KEINE feldspezifischen Format-Regeln (keine IBAN-, keine
// Steuer-ID-Prüfsumme). Liefert { ok, grund? }. grund ist ein STRINGS-Schlüssel-Hinweis.
function feldValidieren(feld, wert) {
  // Liste mit deklarierten unterFelder: Sub-Felder werden geprüft, sobald Einträge vorliegen —
  // unabhängig vom oberen eingetragen-Gate. Leere/fehlende Liste fällt auf die Pflicht-Prüfung.
  if (feld && feld.typ === 'liste') {
    if (wert == null) return feld.pflicht ? { ok: false, grund: 'pflicht' } : { ok: true };
    if (!Array.isArray(wert)) return { ok: false, grund: 'liste' };
    if (wert.length === 0) return feld.pflicht ? { ok: false, grund: 'pflicht' } : { ok: true };
    if (Array.isArray(feld.unterFelder) && feld.unterFelder.length) {
      for (let i = 0; i < wert.length; i++) {
        const eintrag = wert[i] || {};
        for (const uf of feld.unterFelder) {
          // Ein Unterfeld, das die Oberfläche für DIESEN Eintrag ausblendet (sichtbarWenn/verborgenWenn,
          // dieselbe Regel wie feldSichtbar beim Rendern), ist für diesen Eintrag keine Frage — auch nicht
          // als Pflicht. Vorher war jede Patientenverfügung „unstimmig“, weil „Art der Vollmacht“ fehlte,
          // ein Feld, das nur bei einer Vorsorgevollmacht erscheint (15.09.2026).
          if (!feldSichtbar(uf, eintrag, feld.unterFelder)) continue;
          const r = feldValidieren(uf, eintrag[uf.id]);
          if (!r.ok) return { ok: false, grund: 'liste-eintrag', eintrag: i, feld: uf.id, sub: r.grund };
        }
      }
    }
    return { ok: true };
  }
  if (rechtsraumCodeWertIst(wert)) return { ok: true };   // Teil B: {liste, code}-Einträge eines Codefelds
  const eingetragen = feldEingetragen(feld, wert);
  if (!eingetragen) {
    if (feld && feld.pflicht) return { ok: false, grund: 'pflicht' };
    return { ok: true };                                          // leere, nicht-Pflicht-Felder sind erlaubt
  }
  switch (feld && feld.typ) {
    case 'text':
    case 'textarea': {
      // Chip-Mechanik (E1 Option C): ein codeListe-Feld trägt einen Chip-Array, kein Skalar.
      // Jeder Chip braucht nicht-leeren Text; der Code ist optional (Freitext-Chip ohne Treffer).
      if (feld.codeListe) {
        if (!Array.isArray(wert)) return { ok: false, grund: 'typ' };
        const gueltig = wert.every(c => c && typeof c.text === 'string' && c.text.trim() !== '');
        return gueltig ? { ok: true } : { ok: false, grund: 'typ' };
      }
      if (typeof wert !== 'string') return { ok: false, grund: 'typ' };
      if (feld.maxLength != null && wert.length > feld.maxLength) return { ok: false, grund: 'laenge' };
      return { ok: true };
    }
    case 'datum': {
      if (!_datumPlausibel(wert, !!feld.keineZukunft, feld.datumJahrMin)) return { ok: false, grund: 'datum' };
      return { ok: true };
    }
    case 'zahl': {
      const n = typeof wert === 'number' || typeof wert === 'string' ? readNumber(wert) : null;
      if (n === null) return { ok: false, grund: 'zahl' };
      if (feld.min != null && n < feld.min) return { ok: false, grund: 'min' };
      if (feld.max != null && n > feld.max) return { ok: false, grund: 'max' };
      return { ok: true };
    }
    case 'auswahl': {
      const erlaubt = (Array.isArray(feld.optionen) ? feld.optionen : []).map(o => o.wert);
      if (!erlaubt.includes(wert)) return { ok: false, grund: 'auswahl' };
      return { ok: true };
    }
    case 'mehrfachauswahl': {
      const erlaubt = (Array.isArray(feld.optionen) ? feld.optionen : []).map(o => o.wert);
      const werte = Array.isArray(wert) ? wert : [wert];
      for (const w of werte) if (!erlaubt.includes(w)) return { ok: false, grund: 'auswahl' };
      return { ok: true };
    }
    case 'ref': {
      if (typeof wert === 'string') return { ok: true };          // toleranter Override-as-string
      if (typeof wert !== 'object') return { ok: false, grund: 'ref' };
      if (typeof wert.ref !== 'string' && typeof wert.override !== 'string') return { ok: false, grund: 'ref' };
      return { ok: true };
    }
    case 'refMehrfach': {
      // U2-ADR-065: Array von {ref,override}; jedes Element muss ein ref- oder override-tragendes Objekt sein.
      if (!Array.isArray(wert)) return { ok: false, grund: 'ref' };
      for (const e of wert) {
        if (typeof e === 'string') continue;                      // toleranter Override-as-string
        if (!e || typeof e !== 'object') return { ok: false, grund: 'ref' };
        if (typeof e.ref !== 'string' && typeof e.override !== 'string') return { ok: false, grund: 'ref' };
      }
      return { ok: true };
    }
    // 'liste' wird vor dem eingetragen-Gate behandelt (siehe oben) — kein case hier.
    default:
      return { ok: true };
  }
}

// Personen-Widget (UX-Spezifikation 08.07.): eine Personen-Zeile eines refMehrfach-Felds. EIN sichtbares
// Textfeld — Eingabe UND Suche zugleich (Platzhalter „Name eingeben oder wählen"). Die gewählte Register-ref
// liegt in einem VERBORGENEN Feld (`data-edit-refm`), sodass _refmSammeln/_refmInsRegister unverändert
// `{ref, override}` lesen. Die Live-Vorschlagsliste (`.refm-vorschlaege`, weich, kein System-Dropdown) füllt
// _refMehrfachVerdrahten dynamisch. ↑/↓ sortieren die Zeile (DOM-Reihenfolge, kein Re-Render → kein Sprung),
// × entfernt nur die Zeile. Auch von der Verdrahtung für die „+ Person"-Neuzeile genutzt (eigenständig).
function _refmZeileHTML(feld, eintrag) {
  const fid = feld.id;
  const entitaet = feld.entitaet || 'person';
  const ref = (eintrag && typeof eintrag === 'object' && 'ref' in eintrag) ? String(eintrag.ref || '') : '';
  const override = (eintrag && typeof eintrag === 'object' && typeof eintrag.override === 'string') ? eintrag.override : '';
  // Anzeige: gewählte Register-Person zeigt ihren Namen, sonst der getippte Freitext. EIN Feld trägt beides.
  const anzeige = personName({ ref, override }, true);
  // Chip-Input (Zusatz 2): ein geladener Name (ref oder Bestands-Override) ist eine bestätigte Person → „gesetzt"-Quittung.
  const gesetzt = String(anzeige || '').trim().length > 0;
  const al = ' aria-label="' + escapeHTML(String(feld.label != null ? feld.label : fid)).replace(/"/g, '&quot;') + '"';
  let z = '<div class="refm-zeile" data-refm-zeile>';
  z += '<div class="refm-combo">';
  z += '<input type="text" class="refm-name' + (gesetzt ? ' refm-name--gesetzt' : '') + '" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off"'
     + ' data-edit-refm-override="' + escapeAttr(fid) + '"' + al
     + ' placeholder="' + escapeHTML(STRINGS.refmNamePlatzhalter) + '" value="' + escapeAttr(anzeige) + '">';
  // Overwrite-Fix (20.07.2026): der Bestätigt-Zustand (sonst nur die lokale `schmutzig`-Variable
  // in comboVerdrahten(), die _refmSammeln() nie sah) wird hier zusätzlich maschinenlesbar auf die
  // Ref-Box geschrieben — `data-refm-bestaetigt` plus der zuletzt bestätigte {ref,override} als
  // Fallback. _refmSammeln() liest bei unbestätigtem Zwischenstand (Tippen ohne Bestätigung) diesen
  // Fallback statt des rohen, gerade veränderten Feldinhalts. Jede Stelle, die künftig an dieser Box
  // liest oder schreibt, muss diese Kopplung kennen.
  z += '<input type="hidden" class="refm-ref" data-edit-refm="' + escapeAttr(fid) + '" data-entitaet="' + escapeAttr(entitaet) + '"'
     + ' data-refm-bestaetigt="' + (gesetzt ? '1' : '') + '"'
     + ' data-refm-bestand-ref="' + escapeAttr(ref) + '"'
     + ' data-refm-bestand-override="' + escapeAttr(override) + '"'
     + ' value="' + escapeAttr(ref) + '">';
  z += '<ul class="refm-vorschlaege" role="listbox" hidden></ul>';
  z += '</div>';
  // Knöpfe als eine Gruppe. Der „Übernehmen"-Haken bestätigt den getippten Namen (Enter-Alternative für die
  // Zielgruppe) — nur bei unbestätigtem Freitext sichtbar (Verdrahtung schaltet ihn über zustand()).
  z += '<div class="refm-knoepfe">';
  z += '<button type="button" class="btn-mini refm-uebernehmen" data-refm-uebernehmen aria-label="' + escapeHTML(STRINGS.refmUebernehmen) + '" hidden>' + escapeHTML(STRINGS.refmUebernehmen) + '</button>';
  z += '<button type="button" class="btn-mini refm-hoch" data-refm-hoch aria-label="' + escapeHTML(STRINGS.refmHoch) + '">' + escapeHTML(uiGlyph('up')) + '</button>';
  z += '<button type="button" class="btn-mini refm-runter" data-refm-runter aria-label="' + escapeHTML(STRINGS.refmRunter) + '">' + escapeHTML(uiGlyph('down')) + '</button>';
  z += '<button type="button" class="btn-mini refm-weg" data-refm-weg aria-label="' + escapeHTML(STRINGS.refmWeg) + '">' + escapeHTML(uiGlyph('close')) + '</button>';
  z += '</div>';
  return z + '</div>';
}

/* ══ K1 (K1/K2/K6, 09.08.2026) — eine gemeinsame Zeilenkomponente ═══════════════════
   Vier Funktionen rendern eine Listen-ZUSAMMENFASSUNGSZEILE — feldInputHTML case 'liste',
   menschenRegisterHTML, mappeListeHTML, prueftermineSektionHTML — jede bisher mit eigener,
   unabhängiger String-Verkettung. `_zeileHTML` ist der gemeinsame Rahmen (Tag, Klasse, Attribute,
   Inhalt), `_zeilenPfeileHTML` der gemeinsame ↑/↓-Baustein (bisher nur an einer Stelle verwendet,
   jetzt an einem Ort, falls eine zweite Liste künftig sortierbar wird — z. B. der Trefferflächen-
   Rand-Fehler von A47/Gerätetest v76 muss dann nur an EINER Stelle behoben werden).

   BEWUSST NICHT dabei (Produktentscheidung 10.08.2026, s. Bericht): `_refmZeileHTML` (editierbares
   Personen-Auswahlfeld — Eingabe, keine Zusammenfassung), `listenEintragInputsHTML` (das
   Bearbeitungs-FORMULAR eines Eintrags, keine Zeile), `feldZeileHTML` (Sektor-Feldzeile, kein
   Listen-Kontext). Kategorisch andere UI-Elemente — eine erzwungene Vereinigung wäre eine
   Abstraktion ohne Deckung, keine Vereinfachung.

   Der Rahmen reproduziert die vier bisherigen Ausgaben BYTE-GLEICH (nicht nur ähnlich) — jeder
   Aufrufer übergibt seine exakte bisherige Teile-Reihenfolge; nichts an Klasse, Attribut-
   Reihenfolge oder Zwischenraum ändert sich. Der Nachweis dafür sind die golden-fixtures in
   tests/fixtures/k1-vorher/ (Regel 18, Zug 3). Karten-Optik (Mappe), Ampel-Punkt und die
   einzeilige „·"-Verkettung (Menschen) bleiben eigene, unveränderte visuelle Sprachen — s.
   Bericht für die Frage, ob eine Vereinheitlichung darüber hinaus sinnvoll wäre. */
function _zeileHTML(opts) {
  const o = opts || {};
  const tag = o.tag || 'div';
  const klasseAttr = o.klasse ? ' class="' + escapeAttr(o.klasse) + '"' : '';
  return '<' + tag + klasseAttr + (o.attrs ? ' ' + o.attrs : '') + '>' + (o.teile || []).join('') + '</' + tag + '>';
}
function _zeilenPfeileHTML(index, laenge) {
  const obenAus = (index === 0), untenAus = (index === laenge - 1);
  return '<button type="button" class="btn-mini" data-eintrag-hoch="' + escapeAttr(index) + '"'
    + (obenAus ? ' disabled aria-disabled="true"' : ' aria-disabled="false"')
    + ' aria-label="' + escapeHTML(STRINGS.refmHoch) + '">' + escapeHTML(uiGlyph('up')) + '</button>'
    + '<button type="button" class="btn-mini" data-eintrag-runter="' + escapeAttr(index) + '"'
    + (untenAus ? ' disabled aria-disabled="true"' : ' aria-disabled="false"')
    + ' aria-label="' + escapeHTML(STRINGS.refmRunter) + '">' + escapeHTML(uiGlyph('down')) + '</button>';
}

/* Einträge einer Art als Liste (D38/D39): je Eintrag eine Zeile mit den Feldern aus `row` der Art, direkt änderbar; „hinzufügen“ öffnet darunter
   eine Zeile mit denselben Feldern und Speichern/Abbrechen. Gespeichert wird weiter als Chip (dieselbe Speicherstelle wie die Chip-Wolke,
   `data-chip` je Zeile): der Name → text und name, die übrigen unter ihrem Schlüssel. Ein getippter Chip aus der Zeit davor bleibt, wie er ist:
   sein Text steht unter dem Namen, die übrigen Felder bleiben leer, nie aus dem Text geraten (U2-ADR-467, [DOSIS·b]). Alle weiteren Felder des
   Chips bleiben unberührt. Gehalten von tests/medikation-seite.test.js und tests/e2e/medikation-seite.spec.js. */
function _entryRowValue(chip, f) {
  if (f === 'name') return _chipFeldText(chip, 'name') || String((chip && chip.text) || '').trim();
  return _chipFeldText(chip, f);
}
// Jeder Wert und jede Beschriftung geht durch escapeAttr; Behälter und Felder werden in eigenen Anweisungen zusammengesetzt.
function _entryRowHTML(kind, chip, attr, mitListe) {
  let h = '<div class="med-zeile vd-felder">';   // das Feldraster der Gestaltung (vd-felder): der Name über die ganze Zeile, die übrigen daneben
  h += _entryInputsHTML(kind, chip, attr, mitListe);
  h += '</div>';
  return h;
}
function _entryInputsHTML(kind, chip, attr, mitListe) {
  return kind.row.map((r) => {
    const f = r.field, etikett = STRINGS[r.label];
    const wert = chip ? _entryRowValue(chip, f) : '';
    // Jeder Platzhalter ist ein Beispielwert mit dem Vorsatz „z. B.“ (tests/platzhalter-beispiel-vorsatz.test.js).
    const ph = _beispielPlatzhalter(STRINGS[r.example]);
    // Jede Zeile trägt sichtbare Etiketten, die gespeicherte wie die neue (Entscheid 03.12.2026): ein Platzhalter verschwindet mit dem Wert,
    // und dann wäre nicht mehr zu sehen, welches Feld welches ist. Der Rahmen nimmt den Platz im Raster ein.
    const klassen = ['med-feld', 'med-feld-' + f];
    const eingabe = '<input type="text" class="' + escapeAttr(klassen.join(' ')) + '" ' + attr + '="' + escapeAttr(f) + '"'
      + (f === 'name' && mitListe ? ' list="' + escapeAttr(mitListe) + '"' : '')
      + ' value="' + escapeAttr(wert) + '" placeholder="' + escapeAttr(ph) + '" aria-label="' + escapeAttr(etikett) + '" autocomplete="off">';
    const rahmen = ['med-feld-rahmen'].concat(f === 'name' ? ['vd-ganze-zeile'] : []);
    // Behälter und Feld in eigenen Anweisungen, wie in _entryRowHTML: das Feld ist schon gebaut, jeder Wert darin maskiert.
    let h = '<label class="' + escapeAttr(rahmen.join(' ')) + '"><span class="med-feld-etikett">' + escapeHTML(etikett) + '</span>';
    h += eingabe;
    h += '</label>';
    return h;
  }).join('');
}
/* Was der Eintrag außer den Feldern der Zeile trägt (die übrigen Angaben; bei einem Chip ohne name die übrigen Abschnitte seines
   Texts), steht als Zeile darunter: die Person liest denselben Eintrag wie bisher, nichts verschwindet aus der Sicht. */
// Das Innere einer Zeile: ihre Felder, das Entfernen und die übrigen Angaben (jeder Wert maskiert in den Bauern).
// defs: die im Template erklärten Unterangaben des Feldes (chipAngabenDef); ihre Werte stehen mit der Beschriftung aus dem Template in der
// Zeile darunter, z. B. der Stand eines eingelesenen Eintrags (16.12.2026). The button below opens them, as at a chip.
function _entryInnerHTML(kind, chip, defs) {
  let h = _entryRowHTML(kind, chip, 'data-med-feld', null);
  h += '<button type="button" class="chip-weg" data-chip-weg aria-label="' + escapeAttr(STRINGS.chipWeg) + '">' + escapeHTML(uiGlyph('close')) + '</button>';
  h += _entryRestHTML(kind, chip, defs);
  if (defs && defs.length) h += chipAngabenKnopfHTML(chip, defs);
  return h;
}
function _entryRestHTML(kind, chip, defs) {
  const name = _entryRowValue(chip, 'name');
  const inRow = kind.row.map((r) => r.field);
  const angaben = Object.keys(kind.details).filter((f) => inRow.indexOf(f) < 0).map(f => _chipFeldText(chip, f));
  const text = String((chip && chip.text) || '').trim();
  const reste = (text && text !== name) ? text.split(' · ').map(t => t.trim()).filter(Boolean) : [];
  const schon = [name].concat(inRow.filter((f) => f !== 'name').map((f) => _chipFeldText(chip, f))).filter(Boolean).map(t => t.toLowerCase());
  const teile = [];
  const unter = chipUnterangabenAnzeige(chip, defs);
  if (unter) teile.push(unter);
  for (const t of reste.concat(angaben)) if (t && schon.indexOf(t.toLowerCase()) < 0 && teile.map(x => x.toLowerCase()).indexOf(t.toLowerCase()) < 0) teile.push(t);
  return teile.length ? '<div class="med-weitere">' + escapeHTML(teile.join(' · ')) + '</div>' : '';
}
/* Die Vorschlagsliste einer Code-Liste für ein Eingabefeld (Chip-Eingabe und Eintragsliste teilen sie). */
function _codeListeDatalistHTML(listId, liste) {
  let h = '<datalist id="' + escapeAttr(listId) + '">';
  for (const e of liste.daten) h += '<option value="' + escapeHTML(e.anzeigeName).replace(/"/g, '&quot;') + '"></option>';
  h += '</datalist>';
  return h;
}
function entryListHTML(feld, roh, sektorId) {
  const kind = entryKindOf(feld);
  const fid = feld.id;
  const liste = liesCodeListe(feld.codeListe);
  const chips = (Array.isArray(roh) ? roh : []).filter(c => c && typeof c.text === 'string' && c.text.trim());
  const listId = 'cl-' + fid;
  const defs = sektorId ? chipAngabenDef(sektorId, fid) : [];
  let h = '<div class="chip-feld ' + escapeAttr(kind.listClass || '') + '" data-chip-liste="' + escapeAttr(fid) + '" data-codeliste="' + escapeHTML(feld.codeListe) + '" data-entry-list="' + escapeAttr(_ENTRY_KIND_LIST.indexOf(kind)) + _chipFieldEnd('', feld, sektorId);
  h += '<div class="chip-liste med-eintraege">';
  for (const c of chips) {
    h += '<div class="chip med-eintrag" data-chip="' + escapeHTML(JSON.stringify(c)).replace(/"/g, '&quot;') + '">';
    h += _entryInnerHTML(kind, c, defs);
    h += '</div>';
  }
  h += '</div>';
  // Leer steht die neue Zeile gleich da (wie die Chip-Eingabe, D38); ab einem Eintrag öffnet sie „hinzufügen“.
  h += '<div class="med-neue-zeile" data-med-neu-zeile="1"' + (chips.length ? ' hidden=""' : '') + '>';
  h += _entryRowHTML(kind, null, 'data-med-neu', listId);
  h += '<div class="liste-neu-knoepfe"><button type="button" class="btn" data-med-neu-speichern>' + escapeHTML(STRINGS.btnSpeichern) + '</button> '
    + '<button type="button" class="btn btn-sek" data-med-neu-abbrechen>' + escapeHTML(STRINGS.btnAbbrechen) + '</button></div>';
  h += _codeListeDatalistHTML(listId, liste);
  h += '</div>';
  // Der Knopf steht nur bei mindestens einem Eintrag: sein Text ist der Zweitknopf-Text des Feldes (Konvention „Hinzufügen“, D38).
  const weiter = (sektorId && _chipWeitererEintragText(sektorId, feld)) || STRINGS.listeWeitererEintrag;
  h += '<button type="button" class="btn-mini liste-weitere" data-med-hinzufuegen="1"' + (chips.length ? '' : ' hidden=""') + '>' + escapeHTML(weiter) + '</button>';
  h += '</div>';
  return h;
}
/* Ein Eintrag aus den Eingaben der Zeile. Der Name geht durch die Code-Liste wie ein getippter Chip (chipAusEingabe): ein Treffer
   trägt den Code, sonst bleibt der Text der Person. name trägt immer, was die Person geschrieben hat. Leerer Name: kein Eintrag. */
function entryFromRow(systemId, werte) {
  const name = String((werte && werte.name) || '').trim();
  if (!name) return null;
  const chip = chipAusEingabe(systemId, name) || { text: name };
  chip.name = name;
  for (const f of ENTRY_ROW_FIELDS) { if (f === 'name') continue; const w = String((werte && werte[f]) || '').trim(); if (w) chip[f] = w; }
  return chip;
}
/* Eine geänderte Zeile: nur das geänderte Feld, alle übrigen Felder des Chips bleiben. Ein geänderter Name verliert den Code
   (der Code gehört zum alten Namen); ein geleerter Name behält den alten Eintrag (Entfernen geht über das ×). */
function entryChanged(chip, feld, wert) {
  const neu = { ...(chip || {}) };
  const w = String(wert == null ? '' : wert).trim();
  if (feld === 'name') {
    if (!w || w === _entryRowValue(chip, 'name')) return neu;
    neu.text = w; neu.name = w; delete neu.code;
    return neu;
  }
  if (ENTRY_ROW_FIELDS.indexOf(feld) < 0) return neu;
  if (w) neu[feld] = w; else delete neu[feld];
  return neu;
}

/* Der Zweck einer Angabe für den Browser (BITV 9.1.3.5, WCAG 1.3.5). Er steht als `vorbefuellen` an der Felddefinition im Template:
   `false` schaltet das Ausfüllen ab, eine Zeichenkette ist ein Schlüsselwort aus HTML (etwa `given-name`). Der Kern kennt keine Feldnamen;
   er prüft nur die Form. Passwörter, Einmalcodes und Zahlungskarten gehen nie über eine Felddefinition. Probe: [Barriere·M3]
   Der Browser schlägt die Angaben der Person vor, die tippt. Darum gilt der Zweck nur für ihr eigenes Depot: im Sub-Depot, beim Handeln
   unter Vollmacht und in Listeneinträgen (weitere Personen) steht `off`. Probe: [Barriere·M3 Andere Person] */
function _angabeDerTippenden(traeger) {
  return !traeger && !imSubKontext() && !(sitzungsAkteur && sitzungsAkteur.eigenschaft !== 'selbst');
}
function _vorbefuellenAttr(feld, traeger) {
  const z = feld ? feld.vorbefuellen : undefined;
  if (z === false) return ' autocomplete="off"';
  if (typeof z !== 'string' || !/^(?!cc-|one-time-code|(?:new|current)-password)[a-z]+(?:-[a-z0-9]+)*$/.test(z)) return '';
  return ' autocomplete="' + escapeAttr(_angabeDerTippenden(traeger) ? z : 'off') + '"';
}

// Input-Renderer pro Feldtyp — wird im Edit-Modus gerendert. `roh` ist der aktuelle Wert. Liefert
// nur das Input-Element-HTML; das umgebende .feld-zeile/.feld-wert kommt aus dem Sektion-Renderer.
function feldInputHTML(feld, roh, traeger, sektorId, zeile) {
  const fid = feld.id;
  // 16.09.2026: roh — maskiert wird an jeder Senke über escapeAttr (vorher hier nur das ", dort nichts).
  const v = (roh != null && typeof roh !== 'object') ? String(roh) : '';
  // UX: dezenter Platzhalter aus feld.beispiel — Format-Hilfe in der Eingabe, verschwindet beim Tippen.
  const ph = (feld.beispiel != null && feld.beispiel !== '') ? ' placeholder="' + escapeAttr(_beispielPlatzhalter(feld.beispiel)) + '"' : '';
  // A11y (WCAG 3.3.2 / 4.1.2): das sichtbare .feld-zeile-Label ist NICHT programmatisch mit dem
  // Input verknüpft (Inputs tragen data-edit statt id). Jedes Eingabe-Element bekommt daher einen
  // aria-label aus der Feld-Beschriftung — deckungsgleich mit dem sichtbaren Text (auch 2.5.3).
  const al = ' aria-label="' + escapeHTML(String(feld.label != null ? feld.label : fid)).replace(/"/g, '&quot;') + '"';
  // Chip-Mechanik (E1 Option C, Chip-Mechanik 13.07.): Felder mit codeListe-Tag zeigen eine
  // Chip-Wolke statt eines Einzel-Inputs. Tippen zeigt Vorschläge, legt aber NIE an — nur Enter/der
  // Übernehmen-Haken bestätigt einen Chip (dieselbe Konvention wie das Personen-Widget/refMehrfach).
  // Bestätigte Chips liegen als data-chip (JSON) im DOM; bearbeitungSpeichern liest sie von dort
  // (_chipsAusContainer), nie aus dem Eingabefeld — unbestätigter Text erreicht den Speicherpfad nie.
  // Wizard nutzt denselben Renderer (kein doppeltes UI).
  if (feld.codeListe && liesCodeListe(feld.codeListe) && entryKindOf(feld)) {
    return entryListHTML(feld, roh, sektorId);
  }
  if (feld.codeListe && liesCodeListe(feld.codeListe)) {
    const liste = liesCodeListe(feld.codeListe), entryKind = entryKindOf(feld);
    const chips = Array.isArray(roh) ? roh : [];
    const listId = 'cl-' + fid;
    let h = '<div class="chip-feld" data-chip-liste="' + escapeAttr(fid) + '" data-codeliste="' + escapeHTML(feld.codeListe) + _chipFieldEnd(
      entryKind ? ' data-chip-mit-dosis="' + escapeAttr(_ENTRY_KIND_LIST.indexOf(entryKind)) + '"' : '', feld, sektorId);
    const angabenDefs = sektorId ? chipAngabenDef(sektorId, feld.id) : [];
    h += '<div class="chip-liste">';
    for (const c of chips) {
      if (!c || typeof c.text !== 'string' || !c.text.trim()) continue;
      h += '<span class="chip" data-chip="' + escapeHTML(JSON.stringify(c)).replace(/"/g, '&quot;') + '">' +
        codeChipInhaltHTML(liste, c, angabenDefs) + (entryKind ? entryAmountButtonHTML(c, entryKind) : '') +
        (angabenDefs.length ? chipAngabenKnopfHTML(c, angabenDefs) : '') +
        '<button type="button" class="chip-weg" data-chip-weg aria-label="' + escapeHTML(STRINGS.chipWeg) + '">' + escapeHTML(uiGlyph('close')) + '</button></span>';
    }
    h += '</div>';
    // D38 (Konvention „Hinzufügen“ 07.10.2026): trägt das Chip-Feld einen eigenen Zweitknopf-Text (`<bereich>.<feld>.weitererEintrag`),
    // steht die Eingabe ab einem Eintrag hinter „Weitere(s) … hinzufügen“; leer steht sie direkt da.
    const _chipWeiter = (chips.length && sektorId) ? _chipWeitererEintragText(sektorId, feld) : null;
    h += _chipWeiter ? '<div class="chip-eingabe-zeile" hidden>' : '<div class="chip-eingabe-zeile">';
    h += '<input type="text" list="' + escapeAttr(listId) + '" class="chip-eingabe" data-chip-eingabe' + ph + al + ' autocomplete="off">';
    h += '<button type="button" class="btn-mini chip-uebernehmen" data-chip-uebernehmen aria-label="' + escapeHTML(STRINGS.chipUebernehmen) + '" hidden>' + escapeHTML(STRINGS.chipUebernehmen) + '</button>';
    h += _codeListeDatalistHTML(listId, liste);
    h += '</div>';
    if (_chipWeiter) h += '<button type="button" class="btn-mini liste-weitere" data-chip-weitere="' + escapeAttr(fid) + '">' + escapeHTML(_chipWeiter) + '</button>';
    return h + '</div>';
  }
  switch (feld.typ) {
    // ADR-089 Entscheidung 5 (17.07.) — reines Anzeige-Feld ohne Eingabe: der eigentliche Text
    // kommt aus feld.hint (listenEintragInputsHTML rendert den Hint ohnehin für jedes Unterfeld);
    // hier gibt es nur nichts einzugeben. Kleinste Erweiterung des bestehenden Hint-Mechanismus,
    // kein neuer Renderpfad.
    case 'hinweis':
      return '';
    // `verweis` (12.09.2026): dieselbe Anzeige-ohne-Eingabe-Form wie `hinweis` direkt darüber —
    // eine externe Adresse ist ein fixer Definitions-Wert (`feld.ziel`), keine Bürgerin trägt
    // hier einen eigenen Wert ein. KEIN eigener Link-Aufbau: `feldWertHTML` prüft/baut ihn
    // bereits (Verteidigung in der Tiefe, s. dort) — zwei Stellen, die denselben Link bauen,
    // sind die Fehlerklasse, die diese Datei an anderer Stelle schon einmal gekostet hat.
    case 'verweis':
      return feldWertHTML(feld, roh);
    // „Die Mappe bleibt drin — und der Kontakt bekommt eine Markierung" (13.08.2026):
    // erster generischer Einzel-Boolean-Unterfeld-Typ (anders als `data-edit-multi`, das ein
    // MEHRFACHAUSWAHL-Set aus Checkboxen ist). U2-ADR-024/12.08. bleibt unberührt — das ist die
    // Bearbeitungssicht des einzelnen Eintrags, kein Kästchen je Zeile in einer Liste.
    case 'checkbox':
      return '<input type="checkbox" data-edit="' + escapeAttr(fid) + '" data-typ="checkbox"' + al +
        (roh === true ? ' checked' : '') + '>';
    case 'textarea':
      return '<textarea data-edit="' + escapeAttr(fid) + '" data-typ="textarea"' + ph + al +
        (feld.maxLength != null ? ' maxlength="' + escapeAttr(feld.maxLength) + '"' : '') +
        '>' + escapeHTML(String(roh != null ? roh : '')) + '</textarea>';
    case 'datum': {
      // CC-02: min/max am Input erzwingen (Befund 13.07.: ohne diese Attribute nimmt das native
      // Datepicker-Widget jedes vierstellige Jahr an, auch "0111"). keineZukunft nur bei Geburtsdaten.
      // Untergrenze ist NICHT global (Befund 13.07.: Testament-Verweise auf Belege Dritter,
      // Grundbuch-Eintragungsdaten können weit vor 1900 liegen) — feld.datumJahrMin, sonst der weite
      // Default (DATUM_JAHR_MIN_WEIT).
      const dMin = feld.datumJahrMin != null ? feld.datumJahrMin : DATUM_JAHR_MIN_WEIT;
      const dMax = feld.keineZukunft ? _datumHeuteIso() : (_datumJahrMaxZukunft() + '-12-31');
      return _datumDreifeldHTML('data-edit="' + escapeAttr(fid) + '" data-typ="datum"', al, dMin + '-01-01', dMax, v, (fid === entryField('born') || fid === personField('born')) && _angabeDerTippenden(traeger));
    }
    case 'zahl': {
      let attrs = '';
      if (feld.min != null) attrs += ' min="' + escapeAttr(feld.min) + '"';
      if (feld.max != null) attrs += ' max="' + escapeAttr(feld.max) + '"';
      return '<input type="number" data-edit="' + escapeAttr(fid) + '" data-typ="zahl"' + ph + attrs + al + ' value="' + escapeAttr(v) + '">';
    }
    case 'auswahl': {
      const optionen = _auswahlOptionen(feld, roh);
      const leerA = !optionen.some((o) => o.wert === roh);
      let h = '<select data-edit="' + escapeAttr(fid) + '" data-typ="auswahl"' + al + _vorbefuellenAttr(feld, traeger) + '>' + _auswahlPlatzhalterHTML(leerA);
      let nichtVorgesehenGewaehlt = false;
      for (const o of optionen) {
        const sel = (o.wert === roh) ? ' selected' : '';
        // Option je Zeile (18.10.2026, Formen des Testaments): eine Option mit eigenem `sichtbarWenn` erscheint nur, wo sie gilt.
        // Ist sie schon gespeichert, bleibt sie stehen und sagt, dass sie hier nicht vorgesehen ist — nie still fort.
        const sichtbar = optionSichtbar(o, zeile || (sektorId && data && data.sektoren ? data.sektoren[sektorId] : null));
        if (!sichtbar && !sel) continue;
        if (!sichtbar) nichtVorgesehenGewaehlt = true;
        h += '<option value="' + escapeAttr(o.wert) + '"' + sel + '>' +
          escapeHTML(sichtbar ? String(o.label) : _nichtVorgesehenText(o.label)) + '</option>';
      }
      h += _auswahlEntfernenHTML(leerA) + '</select>';
      // 26.10.2026: das Unterfeld kann einen eigenen Hinweis nennen (`hinweisNichtVorgesehen`, ein STRINGS-Text), der sagt, worauf es ankommt.
      const hinweisText = (nichtVorgesehenGewaehlt && typeof feld.hinweisNichtVorgesehen === 'string') ? STRINGS[feld.hinweisNichtVorgesehen] : '';
      return hinweisText ? h + '<p class="hinweis-box">' + escapeHTML(String(hinweisText)) + '</p>' : h;
    }
    case 'mehrfachauswahl': {
      // Screenshot-Review Befund C (27.08.2026): Checkbox-Zeilen ersetzt durch antippbare
      // Pillen-Knöpfe (Produktwunsch, moderneres Muster). Gespeicherter Wert bleibt UNVERÄNDERT
      // ein Array der gewählten `wert` — nur die Bedienoberfläche wechselt von <input
      // type="checkbox"> zu <button>. `data-edit-multi` bleibt der Sammel-Anker (liest jetzt
      // aria-pressed statt .checked, s. bearbeitungSpeichern Abschnitt „d" und
      // _wizardAktuellerWert), `value` bleibt am Element (HTMLButtonElement.value existiert
      // genauso wie bei input), der Klick-Verdrahter sitzt bei `_pillMehrfachKlick`. Ein etwaiger
      // Alt-Skalar (vor Migration) wird als 1-Element-Auswahl vorbelegt (verlustfrei).
      const optionen = _auswahlOptionen(feld, roh);
      const gewaehlt = Array.isArray(roh) ? roh : ((roh != null && roh !== '') ? [roh] : []);
      let h = '<div class="feld-mehrfach" role="group"' + al + '>';
      for (const o of optionen) {
        const aktiv = gewaehlt.indexOf(o.wert) >= 0;
        h += '<button type="button" class="feld-mehrfach-pill' + (aktiv ? ' aktiv' : '') + '" data-edit-multi="' + escapeAttr(fid) + '" value="' +
          escapeAttr(o.wert) + '" aria-pressed="' + (aktiv ? 'true' : 'false') + '">' + escapeHTML(String(o.label)) + '</button>';
      }
      return h + '</div>';
    }
    case 'ref': {
      // U2-ADR-008 Propagation + U2-ADR-010 Render-Schicht: Dropdown der passenden Entitäten plus
      // Inline-Anlage („+ Neu …") und Freitext-Override. Heute leeres roh = leeres Ref-Objekt.
      const ref = (roh && typeof roh === 'object' && 'ref' in roh) ? String(roh.ref || '') : '';
      const override = (roh && typeof roh === 'object' && typeof roh.override === 'string') ? roh.override : '';
      const entitaet = feld.entitaet || 'person';
      // ref:mappe (U2-ADR-013): Dokument-Picker — vorhandene Einträge + Hochladen, KEIN Freitext-Override.
      if (entitaet === 'mappe') {
        // Im Eintrag einer Liste (traeger gesetzt) ist der Verweis ein Anhang: der Name der Datei mit „Öffnen“ und „Entfernen“,
        // dazu „Datei anhängen“ und die Wahl eines vorhandenen Dokuments (Befund UX-INSTRUMENT-ANHANG, Nachtrag U2-ADR-013).
        if (traeger) return _anhangHTML(fid, ref, feld, al, unterfeldIstSensibel(sektorId || aktiverSektorId, traeger, zeile, feld));
        let hm ='<div class="feld-ref-picker"><select data-edit-ref="' + escapeAttr(fid) + '" data-typ="ref" data-entitaet="mappe"' + al + '>' + _auswahlPlatzhalterHTML(!ref);
        const mv = mappeVorschlag();
        for (const v of mv.concat(_verweiseAusserhalb(mv, [ref], () => ''))) {
          const s = (v.id === ref) ? ' selected' : '';
          hm += '<option value="' + escapeAttr(v.id) + '"' + s + '>' + escapeHTML(v.name) + '</option>';
        }
        return hm + '<option value="__upload__">+ ' + escapeHTML(STRINGS.mappeHinzufuegen) + '</option>' + _auswahlEntfernenHTML(!ref) + '</select></div>';
      }
      // Verweis auf eine Zeile einer Liste (Modul row-references, U2-ADR-074): reine Auswahl bestehender Zeilen über ihre id —
      // KEIN Freitext-Override, KEINE Neu-Anlage (die Zeile entsteht in ihrer Liste). Keine passende Zeile → nur die Leer-Option (Feld bleibt optional leer).
      if (_ROW_REFERENCE_KINDS.includes(entitaet)) {
        let hb = '<div class="feld-ref-picker"><select data-edit-ref="' + escapeAttr(fid) + '" data-typ="ref" data-entitaet="' + escapeAttr(entitaet) + '"' + al + '>' + _auswahlPlatzhalterHTML(!ref);
        const options = rowReferenceOptions(entitaet);
        for (const v of options.concat(_verweiseAusserhalb(options, [ref], (id) => _rowReferenceNameById(entitaet, id)))) {
          const s = (v.id === ref) ? ' selected' : '';
          hb += '<option value="' + escapeAttr(v.id) + '"' + s + '>' + escapeHTML(v.name) + '</option>';
        }
        return hb + _auswahlEntfernenHTML(!ref) + '</select></div>';
      }
      const vorschlaege = (entitaet === 'institution')
        ? institutionenVorschlag(feld.art)
        : personenVorschlag(feld.selbstbezug);
      let h = '<div class="feld-ref-picker">';
      h += '<select data-edit-ref="' + escapeAttr(fid) + '" data-typ="ref" data-entitaet="' + escapeAttr(entitaet) + '"' + al + '>';
      h += _auswahlPlatzhalterHTML(!ref);
      // Der gespeicherte Verweis steht immer als gewählte Option da, auch wenn er nicht unter den Vorschlägen ist (andere Art,
      // die eigene Person, verwaist). Sonst wählte der Browser die erste freie Option, und bearbeitungSpeichern schriebe sie
      // zurück: ein Verweis ginge ohne Eingabe verloren oder zeigte auf eine andere Person (Befunde VERWEIS-VERLUST-PFLEGEDIENST,
      // VERWEIS-ERSATZ-NOTFALLNACHBAR). Probe: tests/verweis-auswahl-gespeicherter-verweis.test.js.
      const regListe = entitaet === 'institution' ? data && data.institutionen : data && data.menschen;
      const verwaist = (ref && !vorschlaege.some(v => v.id === ref))
        ? [{ id: ref, name: ((Array.isArray(regListe) && regListe.find(e => e && e.id === ref)) || {}).name || STRINGS.konfliktDatumUnbekannt }] : [];
      for (const v of vorschlaege.concat(verwaist)) {
        const sel = (v.id === ref) ? ' selected' : '';
        h += '<option value="' + escapeAttr(v.id) + '"' + sel + '>' + escapeHTML(v.name || '') + '</option>';
      }
      h += '<option value="__neu__">+ ' + escapeHTML(entitaet === 'institution' ? STRINGS.refNeueInstitutionAnlegenOption : STRINGS.refNeuePersonAnlegenOption) + '</option>';
      h += _auswahlEntfernenHTML(!ref) + '</select>';
      // A210 (Auftragskette 14.08.2026, Glied 9, Zug 1) — Zugang zu flowInstitutionBearbeiten, NUR
      // wenn der Picker gerade eine echte Institution trägt (ref gesetzt, kein Freitext-Override).
      // Hier statt in feldWertHTML: feldInputHTML rendert laut feldZeileHTML nur bei darf===true
      // (Modus.darfBearbeiten()) — derselbe Rechte-Rahmen wie der Picker selbst, keine Lücke im
      // Notfall-/Angehörigen-Lesezugriff.
      if (entitaet === 'institution' && ref) {
        h += '<button type="button" class="btn-mini" data-institution-oeffnen="' + escapeHTML(ref) + '">' + escapeHTML(STRINGS.institutionOeffnenKnopf) + '</button>';
      }
      // CW-12/-19 (24.08.2026, Testrunde-Nachzügler zwei) — derselbe Zugang wie bei
      // Institutionen (A210 direkt darüber), jetzt auch für Personen: „bearbeiten" springt zum
      // vollständigen Personen-Eintrag in flowPersonRegisterBearbeiten — keine zweite
      // Bearbeitungsstelle, derselbe Dialog wie in „Meine Menschen" selbst.
      if (entitaet === 'person' && ref) {
        h += '<button type="button" class="btn-mini" data-person-oeffnen="' + escapeHTML(ref) + '">' + escapeHTML(STRINGS.personOeffnenKnopf) + '</button>';
      }
      h += '<input type="text" data-edit-override="' + escapeAttr(fid) + '"' + al + ' placeholder="' + escapeAttr(STRINGS.refFreitextPlatzhalter) + '" value="' +
        escapeAttr(override) + '">';
      return h + '</div>';
    }
    case 'refMehrfach': {
      // U2-ADR-074 (Nachtrag): Bankvollmacht-Mehrfachauswahl — Ankreuz-Liste der art:'bank'-Vollmachten
      // (Record-id), NICHT das Personen-Combobox. Speicherform identisch (Array {ref}); Auflösung generisch.
      if (_ROW_REFERENCE_KINDS.includes(feld.entitaet)) return _refmRowReferenceHTML(feld, roh);
      // U2-ADR-065: mehrere Register-Personen mit „+ Person", Entfernen und ↑/↓. Reihenfolge = DOM-
      // Reihenfolge (wird beim Sektor-Save bzw. liesEintragAusDOM ausgelesen). Mind. eine leere Zeile.
      const arr = Array.isArray(roh) ? roh : [];
      const zeilen = arr.length ? arr : [{ ref: '', override: '' }];
      let h = '<div class="feld-refm" data-refm="' + escapeAttr(fid) + '" data-entitaet="' + escapeAttr(feld.entitaet || 'person') + '" role="group"' + al + '>';
      for (const e of zeilen) h += _refmZeileHTML(feld, e);
      // Leer steht die eine Eingabezeile da; „Weitere Person hinzufügen“ erst ab einer Person (Produktentscheidung 07.10.2026).
      h += '<button type="button" class="btn-mini refm-add" data-refm-add="' + escapeAttr(fid) + '" ' + (arr.length ? '' : 'hidden') + '>' + escapeHTML(STRINGS.refmWeiterePerson) + '</button>';
      return h + '</div>';
    }
    case 'liste': {
      // Mit unterFelder: Lese-Sicht der Einträge plus pro Eintrag Bearbeiten/Entfernen-Knöpfe
      // plus Hinzufügen-Knopf am Ende. Die Knöpfe werden im Browser ans Eintrag-Modal verdrahtet.
      const liste = Array.isArray(roh) ? roh : [];
      const hasSub = Array.isArray(feld.unterFelder) && feld.unterFelder.length;
      if (!hasSub) return feldWertHTML(feld, roh);
      let h = '<div class="feld-liste-editor" data-feld-liste="' + escapeAttr(fid) + '">';
      // DEUTSCHES-RECHT-UNSICHTBAR: am Anlege-Ort der Instrumente steht, nach welchem Recht sie sich richten (_rechtsraumAnlegeHinweis).
      h += _listeRechtsraumHinweisHTML(sektorId, feld);
      // Hinzufügen (Produktentscheidung 07.10.2026): bei leerer Liste stehen die Eingaben des ersten Eintrags direkt im Bereich, hinterlegt
      // wie jedes Feld; ab einem Eintrag darunter „Weitere(s) … hinzufügen“. Einträge mit mehr als LISTE_INLINE_HOECHSTENS Teilen zeigen nur
      // den benennenden Teil und leise „Alle Angaben“. Nur, wo der Bereich bekannt ist (die Verdrahtung schreibt in ihn); sonst der Dialog.
      if (!liste.length && sektorId) return h + listenVorschlaegeHTML(sektorId, feld) + _listeInlineHTML(feld) + '</div>';
      h += '<ul class="liste-eintraege">';
      for (let i = 0; i < liste.length; i++) {
        // Beschriftung über Wert (Nachtrag U2-ADR-497, 01.11.2026), maskiert in listenEintragZeileHTML.
        const zeileHTML = listenEintragZeileHTML(feld, liste[i]);
        // Record-Anker (rec-<id>) für den Cross-Sektor-Verweis-Feinsprung (U2-ADR-071-Nachtrag); nur bei stabiler id.
        const _recId = liste[i] && liste[i].id;
        const teile = [];
        // E3 (19.12.2026): im Bereich steht ein Eintrag als direkte Felder, kein Text mit Bearbeiten-Knopf (Bereichsgerüst und Assistent wie bisher).
        const _direkt = !!(sektorId && !feld.geruestEintrag && liste[i] && typeof liste[i] === 'object');
        teile.push(_direkt ? _listeInlineHTML(feld, false, liste[i], i) : '<span class="liste-eintrag-zusammenfassung">' +
          (zeileHTML || '<span class="leer">' + STRINGS.leerZustand + '</span>') +
          '</span> ');
        // U2-ADR-065: Einträge umsortieren (↑/↓) — persistente Reihenfolge via listenEintragVerschieben.
        // Gerätetest v76 (F3), MIT AUFGENOMMEN: derselbe Fehler wie bei den refMehrfach-Zeilen —
        // ↑ im ersten und ↓ im letzten Eintrag taten nichts, sahen aber bedienbar aus. Hier ist der
        // Rand direkt bekannt (Index gegen liste.length), also im Renderer statt in der Verdrahtung.
        // K1 (K1/K2/K6, 09.08.2026): _zeilenPfeileHTML — derselbe Baustein, an einem Ort.
        teile.push(_zeilenPfeileHTML(i, liste.length));
        teile.push(' ');
        if (!_direkt) teile.push('<button type="button" class="btn-mini" data-eintrag-bearbeiten="' + escapeAttr(i) + '">' +
          STRINGS.btnBearbeiten + '</button> ');
        teile.push('<button type="button" class="btn-mini btn-mini-warnung" data-eintrag-entfernen="' + escapeAttr(i) + '">' +
          STRINGS.btnEntfernen + '</button>');
        // Muster H (15.07.2026): echter Link zum Sub-Depot-Anlegen an der kinder-Liste — löst das
        // Versprechen am sorgerecht_kind-Hint ein. Nur, wenn das Kind eine Register-Person ist UND
        // noch kein Sub-Depot mit dieser vertreteneRegisterId existiert (keine Dopplung anbieten).
        if (fid === _BEREICH_ORTE.kinder) {
          const kindRef = liste[i] && liste[i].person && typeof liste[i].person === 'object' ? liste[i].person.ref : '';
          const schonVorhanden = kindRef && (data && Array.isArray(data.verwalteteDepots)) &&
            data.verwalteteDepots.some(d => d.vertreteneRegisterId === kindRef);
          if (kindRef && !schonVorhanden) {
            teile.push(' <button type="button" class="btn-mini" data-kind-subdepot="' + escapeAttr(i) + '">' +
              escapeHTML(STRINGS.kindSubDepotKnopf) + '</button>');
            /* U2-ADR-109 (Weg C): das Angebot gilt für ALLE Arten — es gibt bewusst KEINE
               Minderjährigkeits-Bedingung. Bei einem betreuten Erwachsenen steht ein Hinweis
               dabei, weil die Grundlage eine andere ist. Zwei Punkte müssen darin stehen:
               die Betreuung reicht nur so weit, wie das Gericht sie gesetzt hat (§ 1815) —
               ein Datenraum über alles kann weiter reichen; und führt die betreute Person ein
               eigenes Vivodepot, liegen die Daten danach zweimal vor, ohne Abgleich. */
            const offer = (REPRESENTATION_RULES.offer || []).find((o) => liste[i] && Object.keys(o.when).every((f) => liste[i][f] === o.when[f]));
            if (offer) teile.push(textElement('p', 'class="sektion-hint"', STRINGS[offer.satz]));
          } else if (schonVorhanden) {
            teile.push(' <span class="vd-stand">' + escapeHTML(STRINGS.kindSubDepotVorhanden) + '</span>');
          }
        }
        // Vollmacht/Betreuung-Generatoren (01.08.2026, Zug 1 Nachtrag): zeilenscharfer
        // „Dokument erzeugen"-Knopf — dieselbe rec-<id>-Adressierung wie der Regal-Feinsprung oben,
        // keine neue Adressierung erfunden. Nur bei tatsächlich hinterlegten vm_*-Angaben, wie bei
        // PV/KI der „als Dokument ansehen"-Knopf nur bei _engineHasData() erscheint.
        const rowButton = fid === _VORSORGE_ORTE.liste ? _engineRowButtonHTML(liste[i]) : '';
        if (rowButton) teile.push(rowButton);
        if (feld.geruestEintrag) {
          // Bereichsgerüst: der Eintrag klappt auf (Eintrag vor Person); Bearbeiten, Entfernen und Pfeile bleiben dieselben Knöpfe.
          h += geruestEintragHTML(feld, liste[i], i, 'data-eintrag="' + i + '"' + (_recId ? ' id="rec-' + escapeHTML(String(_recId)) + '"' : ''), teile.slice(1));
          continue;
        }
        h += _zeileHTML({ tag: 'li', attrs: 'data-eintrag="' + i + '"' + (_recId ? ' id="rec-' + escapeHTML(String(_recId)) + '"' : ''), teile });
      }
      h += '</ul>';
      // Ohne bekannten Bereich (Assistent) bleibt bei leerer Liste der frühere Knopf; sonst „Weitere … hinzufügen“.
      if (liste.length && sektorId && LISTE_NEUE_ZEILE.has(fid)) return h + _listeInlineHTML(feld, true) + '</div>';
      h += liste.length
        ? '<button type="button" class="btn-mini liste-weitere" data-eintrag-hinzufuegen="' + escapeAttr(fid) + '">' + escapeHTML(_listeWeitererEintragText(sektorId, feld)) + '</button>'
        : '<button type="button" class="btn-mini" data-eintrag-hinzufuegen="' + escapeAttr(fid) + '">+ ' + STRINGS.btnHinzufuegen + '</button>';
      return h + '</div>';
    }
    case 'text':
    default: {
      const max = feld.maxLength != null ? ' maxlength="' + escapeAttr(feld.maxLength) + '"' : '';
      // U2-ADR-074 (Konten, Teil 1): ein Text-Feld mit `vorschlaege` bekommt eine native <datalist> —
      // Vorschläge sind Bequemlichkeit, keine Grenze (Tippen wählt aus ODER schreibt frei). data-edit +
      // data-typ bleiben „text", der Speicher-Pfad ist unverändert (kein codeListe-/Entitäten-Apparat).
      if (Array.isArray(feld.vorschlaege) && feld.vorschlaege.length && feld.vorbefuellen !== false) {
        const listId = 'vs-' + fid;
        const opts = _vorschlaegeTextsatz(fid, feld.vorschlaege, traeger);
        let hv = '<input type="text" list="' + escapeAttr(listId) + '" data-edit="' + escapeAttr(fid) + '" data-typ="text"' + ph + max + al +
          ' value="' + escapeAttr(v) + '" autocomplete="off"><datalist id="' + escapeAttr(listId) + '">';
        for (const opt of opts) hv += '<option value="' + escapeHTML(String(opt)).replace(/"/g, '&quot;') + '"></option>';
        return hv + '</datalist>';
      }
      // Strang 1c: HTML-nativer Eingabe-Typ (email/tel) nur als Soft-Keyboard-Hinweis (mobil) — KEINE
      // Validierung, KEIN Pattern. data-typ bleibt "text", damit der Speicher-Pfad unverändert greift
      // und Bestandswerte (Geld/PLZ/IBAN) niemals geleert werden. inputmode ist ein reiner Tastatur-Hinweis.
      const nativTyp = (feld.eingabeTyp === 'email' || feld.eingabeTyp === 'tel') ? feld.eingabeTyp : 'text';
      const im = (feld.inputmode != null && feld.inputmode !== '') ? ' inputmode="' + escapeAttr(feld.inputmode) + '"' : '';
      // F7 Zug1 (F7/K7, 09.08.2026): data-eingabetyp trägt den SEMANTISCHEN Hinweis
      // (email/tel/iban/…) getrennt vom Speicher-Typ (data-typ bleibt "text") — Grundlage für die
      // Normalisierung beim Verlassen des Feldes (_feldWertNormalisiert). Eigenes Attribut statt
      // Missbrauch von data-typ, damit der bestehende Speicherpfad unverändert bleibt.
      const et = (feld.eingabeTyp != null && feld.eingabeTyp !== '') ? ' data-eingabetyp="' + escapeHTML(feld.eingabeTyp) + '"' : '';
      /* `vorbefuellen: false` (15.12.2026, Bau-Wort PMO mit Kennung): die Angabe trägt nur die Person ein, die sie verantwortet (etwa
         eine Kennung bei der Gegenzeichnung). Kein Vorschlag, kein Ausfüllen durch den Browser. Probe: [Notfall·Arztnummer leer] (U2-ADR-534)
         Eine Zeichenkette nennt den Zweck der Angabe (BITV 9.1.3.5), s. _vorbefuellenAttr. */
      const ohneVorbefuellen = _vorbefuellenAttr(feld, traeger);
      return '<input type="' + escapeAttr(nativTyp) + '" data-edit="' + escapeAttr(fid) + '" data-typ="text"' + et + ph + max + im + al + ohneVorbefuellen + ' value="' + escapeAttr(v) + '">';
    }
  }
}

/* Hinzufügen (07.10.2026): die leere Liste zeigt ihren ersten Eintrag als Eingaben im Bereich. Bis zu sechs Teile stehen ganz da (82
   der 87 Listen); darüber nur der erste Teil, der den Eintrag benennt, und „Alle Angaben“ öffnet den bekannten Dialog mit dem schon
   Eingegebenen. Die Eingaben tragen einen eigenen Namensraum (data-eintrag-edit…, _eintragNamensraum): sie sind kein Bereichsfeld und
   kollidieren mit keiner Kennung des Bereichs („Feld einmal im Bereich“). Personen-Listen und Chips im Behälter überspringt der Fold
   (_faltContainer); geschrieben wird über _listeInlineUebernehmen mit derselben Prüfung und demselben Schreibweg wie der Dialog. */
const LISTE_INLINE_HOECHSTENS = 6;
/* Neuer Eintrag in einer gefüllten Liste (D39, Konvention „Hinzufügen“ 07.10.2026: kein Dialog): „Weitere … hinzufügen“ öffnet unter den
   Einträgen eine Zeile mit denselben Eingaben wie der erste Eintrag (_listeInlineHTML) und Speichern/Abbrechen. Offen ist sie, solange die
   Kennung der Liste hier steht. */
const LISTE_NEUE_ZEILE = new Set();
// Steht ein Element im ersten Eintrag einer leeren Liste (Behälter [data-liste-inline])? Außerhalb des Folds, damit dessen Attribut-Liste
// (tests/autosave-allowlist.test.js) nur die Attribute nennt, die er wirklich speichert.
function _imErstenListeneintrag(el) { return !!(el && el.closest && el.closest('[data-liste-inline]')); }
/* Befund LISTE-ALLE-ANGABEN-DOPPELT (31.10.2026), Bedienmuster 12 (Weitere Angaben): „Alle Angaben“ öffnete einen Dialog, der Fokus verließ dabei
   den ersten Eintrag, und der Eintrag entstand schon beim Öffnen; das Speichern im Dialog legte einen zweiten an oder scheiterte bei einem
   Vorsorge-Instrument als Doppel, die Angaben im Dialog gingen verloren. Jetzt klappt „Alle Angaben“ im Eintrag selbst auf (weitereAngabenHTML):
   die Felder stehen darunter im Fluss, derselbe Behälter, derselbe Eintrag, kein Dialog, kein zweiter Weg. Jedes Unterfeld steht genau einmal da:
   die vorderen im Kopf des Eintrags, alle übrigen im Aufklapper (`ab`). Probe: tests/liste-alle-angaben-ein-eintrag.test.js. */
function _listeInlineFeld(feld) {
  const uf = Array.isArray(feld.unterFelder) ? feld.unterFelder : [];
  if (uf.length <= LISTE_INLINE_HOECHSTENS) return feld;
  // Steht eine Wahl vorn (listeFreigabeWahl), gehört der benennende Teil dazu: erst die Wahl, dann der Teil, der den Eintrag nennt.
  return Object.assign({}, feld, { unterFelder: listeUnterfelderGeordnet(feld).slice(0, listeFreigabeWahl(feld) ? 2 : 1) });
}
/* Muster 26 „Hilfe“ (31.10.2026): eine kurze Erklärung hinter der Beschriftung statt eines Hinweisabsatzes unter dem Feld. Info-Zeichen steht hinter der
   Beschriftung, ein Blatt mit Titel, Text und „Verstanden“ steht darunter im Fluss (ui.modal hat nur einen Host, ein zweiter Dialog darüber geht
   nicht). `beschriftungHTML` ist die fertige Beschriftung des Feldes (Markup, am Ort maskiert), `titel` und `text` sind Text und werden hier
   maskiert. Der Knopf trägt seinen Namen über aria-label („Erklärung zu …“) und aria-expanded; der Text hat die Kennung `<id>-text`, damit die
   Eingabe ihn mit aria-describedby nennen kann. Ein Blatt hat Titel und höchstens zwei Zeilen; Pflichtwissen gehört in die Beschriftung selbst,
   nicht hierher. Verdrahtet von infoblattVerdrahten (ein Knopf) bzw. infoblaetterVerdrahten (alle Knöpfe einer Wurzel). Probe: tests/infoblatt-baustein.test.js. */
const ATTR_HIDDEN = ' hidden';
let _infoZaehler = 0;
function infoKennung() { return 'info-' + (++_infoZaehler); }
function infoBeschriftungHTML(id, beschriftungHTML, titel, text, zusatz) {
  const k = String(id);
  // `zusatz` (z. B. das Label im Fuß der Seitenleiste): `huelle` ist die Klasse eines umgebenden Blocks, `wer` mit `werKlasse` eine Zeile vor dem
  // Text, `link` ({ ziel, text }) eine Zeile danach. Alles ist Text und wird hier maskiert; das Ziel geht durch _verweisZielGeprueft (nur https).
  const z = zusatz || {};
  const ziel = z.link ? _verweisZielGeprueft(z.link.ziel) : '';
  let html = z.huelle ? '<div class="' + escapeAttr(z.huelle) + '">' : '';
  html += '<div class="feld-mit-info">' + beschriftungHTML +
    '<button type="button" class="info-knopf" id="' + escapeAttr(k + '-knopf') + '" aria-expanded="false" aria-controls="' + escapeAttr(k + '-blatt') +
    '" aria-label="' + escapeAttr(String(STRINGS.infoKnopfName).replace('{name}', () => String(titel))) + '"></button></div>' +
    '<div class="infoblatt" id="' + escapeAttr(k + '-blatt') + '"' + ATTR_HIDDEN + '>' + '<p class="infoblatt-titel">' + escapeHTML(titel) + '</p>';
  if (z.wer) html += '<p class="' + escapeAttr(z.werKlasse || 'infoblatt-wer') + '">' + escapeHTML(z.wer) + '</p>';
  html += '<p id="' + escapeAttr(k + '-text') + '">' + escapeHTML(text) + '</p>';
  if (ziel) html += '<p><a href="' + escapeHTML(ziel) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(z.link.text) + '</a></p>';
  html += '<button type="button" class="btn btn-sek" id="' + escapeAttr(k + '-verstanden') + '">' + escapeHTML(STRINGS.btnVerstanden) + '</button></div>';
  if (z.huelle) html += '</div>';
  return html;
}
// Info-Zeichen öffnet das Blatt darunter und schließt es wieder; „Verstanden“ schließt es und gibt den Fokus an das Info-Zeichen zurück, Escape im Blatt ebenso
// (ohne den Dialog zu schließen, in dem es steht). Ein Knopf wird nur einmal verdrahtet.
function infoblattVerdrahten(knopfId, blattId, verstandenId) {
  const knopf = document.getElementById(knopfId), blatt = document.getElementById(blattId), ok = document.getElementById(verstandenId);
  if (!knopf || !blatt || knopf._infoVerdrahtet) return;
  knopf._infoVerdrahtet = true;
  const setze = (offen) => { blatt.hidden = !offen; knopf.setAttribute('aria-expanded', offen ? 'true' : 'false'); };
  knopf.addEventListener('click', () => { const offen = blatt.hidden; setze(offen); if (offen && ok) ok.focus(); });
  if (ok) ok.addEventListener('click', () => { setze(false); knopf.focus(); });
  blatt.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setze(false); knopf.focus(); } });
}
// Alle Info-Zeichen-Knöpfe unter einer Wurzel (Seite oder Dialog): Blatt und „Verstanden“ folgen aus der Kennung des Knopfes (`<id>-knopf`, -blatt, -verstanden).
function infoblaetterVerdrahten(wurzel) {
  if (!wurzel || !wurzel.querySelectorAll) return;
  wurzel.querySelectorAll('.info-knopf[aria-controls]').forEach((knopf) => {
    const blattId = knopf.getAttribute('aria-controls') || '';
    infoblattVerdrahten(knopf.id, blattId, blattId.replace(/-blatt$/, '-verstanden'));
  });
}
/* Muster 12 „Weitere Angaben ›“ (31.10.2026): Aufklapper im Fluss, die seltenen Felder erscheinen darunter, ohne Dialog. `innenHTML` ist fertiges, am Ort
   maskiertes HTML (wie `koerperHTML` in ui.modal); `beschriftung` ist Text und wird hier maskiert. Der Kopf ist ein Knopf mit aria-expanded und
   aria-controls (Enter und Leertaste öffnen), der Pfeil › kommt aus dem Stil (.weitere-angaben-kopf::before) und dreht beim Öffnen nach unten.
   `id` ist die Kennung des Aufklappers (eindeutig auf der Seite). Die offenen Aufklapper merkt sich die Sitzung (WEITERE_ANGABEN_OFFEN), damit ein
   Neuzeichnen sie nicht zuklappt. Verdrahtet von weitereAngabenVerdrahten. */
const WEITERE_ANGABEN_OFFEN = new Set();
function weitereAngabenHTML(id, beschriftung, innenHTML, offen) {
  const kopfId = String(id) + '-kopf', inhaltId = String(id) + '-inhalt';
  return '<div class="weitere-angaben" data-weitere-angaben="' + escapeAttr(id) + '">' +
    '<button type="button" class="weitere-angaben-kopf" id="' + escapeAttr(kopfId) + '" aria-expanded="' + escapeAttr(offen ? 'true' : 'false') +
    '" aria-controls="' + escapeAttr(inhaltId) + '" data-weitere-angaben-kopf="' + escapeAttr(id) + '">' + escapeHTML(beschriftung) + '</button>' +
    '<div class="weitere-angaben-inhalt" id="' + escapeAttr(inhaltId) + '"' + (offen ? '' : ATTR_HIDDEN) + '>' + innenHTML + '</div></div>';
}
// Klick auf den Kopf: auf oder zu, aria-expanded und hidden folgen. `beiWechsel(offen, kopf)` (optional) läuft danach. Ein Kopf wird nur einmal verdrahtet.
function weitereAngabenVerdrahten(wurzel, beiWechsel) {
  if (!wurzel || !wurzel.querySelectorAll) return;
  wurzel.querySelectorAll('[data-weitere-angaben-kopf]').forEach((kopf) => {
    if (kopf._weitereVerdrahtet) return;
    kopf._weitereVerdrahtet = true;
    kopf.addEventListener('click', () => {
      const inhalt = document.getElementById(kopf.getAttribute('aria-controls'));
      if (!inhalt) return;
      const offen = kopf.getAttribute('aria-expanded') !== 'true';
      kopf.setAttribute('aria-expanded', offen ? 'true' : 'false');
      inhalt.hidden = !offen;
      const id = kopf.getAttribute('data-weitere-angaben-kopf');
      if (offen) WEITERE_ANGABEN_OFFEN.add(id); else WEITERE_ANGABEN_OFFEN.delete(id);
      if (typeof beiWechsel === 'function') beiWechsel(offen, kopf);
    });
  });
}
// Schlägt die Prüfung bei einem Unterfeld an, das im geschlossenen Aufklapper liegt, geht der Aufklapper auf und das Feld bekommt den Fokus
// (sonst bliebe der Fehler unsichtbar). Liegt das Feld im Kopf des Eintrags, bekommt es nur den Fokus. → das Feld oder null.
function weitereAngabenFeldZeigen(wurzel, feldId) {
  if (!wurzel || !wurzel.querySelectorAll || !feldId) return null;
  const zeile = Array.from(wurzel.querySelectorAll('[data-sub-zeile]')).find((z) => z.getAttribute('data-sub-zeile') === feldId);
  if (!zeile) return null;
  const aufklapper = zeile.closest ? zeile.closest('.weitere-angaben') : null;
  if (aufklapper) {
    const kopf = aufklapper.querySelector('[data-weitere-angaben-kopf]');
    const inhalt = kopf && document.getElementById(kopf.getAttribute('aria-controls'));
    if (kopf && inhalt && kopf.getAttribute('aria-expanded') !== 'true') {
      kopf.setAttribute('aria-expanded', 'true');
      inhalt.hidden = false;
      WEITERE_ANGABEN_OFFEN.add(kopf.getAttribute('data-weitere-angaben-kopf'));
    }
  }
  const ziel = zeile.querySelector('input:not([type=hidden])') || zeile.querySelector('select') || zeile.querySelector('textarea') || zeile.querySelector('button');
  if (ziel && typeof ziel.focus === 'function') ziel.focus();
  return ziel || null;
}
// Die Eingaben eines Listeneintrags im eigenen Namensraum: data-edit, -ref, -override, -multi werden zu data-eintrag-…, die Kennungen
// der Vorschlagslisten (vs-/cl-) ebenso. Der Dialog bleibt im Bereichs-Namensraum, er steht nie neben den Feldern des Bereichs.
function _eintragNamensraum(html, index) {
  // E3: stehen mehrere Einträge als Eingaben untereinander, trägt jede Kennung der Vorschlagslisten die Stelle des Eintrags.
  const stelle = Number.isInteger(index) ? index + '-' : '';
  return String(html)
    .replace(/(\s)data-(edit(?:-ref|-override|-multi)?)="/g, (m, ws, art) => ws + 'data-eintrag-' + art + '="')
    .replace(/(\s)(id|list)="(vs|cl)-/g, (m, ws, attr, art) => ws + attr + '="' + art + '-eintrag-' + stelle);
}
/* VORSCHLÄGE AB WERK (Pro E14, 25.10.2026): eine Liste mit `vorschlaegeAbWerk: n` bringt n vorgeschlagene Einträge mit, je Unterfeld
   als Text der Art `vorschlag` (`<bereich>.<feld>/<unterfeld>.vorschlag`, eine Zeile je Vorschlag). Solange die Liste leer ist, stehen
   sie als Vorschlag über dem ersten Eintrag, mit „Vorgeschlagene Schritte übernehmen“. Übernommen wird nur auf Klick und nur in eine
   leere Liste: nichts überschreibt einen Eintrag, nichts entsteht ohne Zutun der Person. Gespeichert wird erst beim Übernehmen, darum
   braucht eine ältere Datei keine Migration. Passt die Zahl der Zeilen eines Unterfelds nicht zu n, gibt es keinen Vorschlag.
   Ein Bereich aus einer fremden Datei verliert die Eigenschaft beim Einlass. Wächter: die Pro-Probe zu den Vorschlägen ab Werk. */
function listenVorschlaegeAbWerk(sektorId, feld) {
  const n = feld && feld.vorschlaegeAbWerk;
  if (!sektorId || !Number.isInteger(n) || n < 1 || !Array.isArray(feld.unterFelder)) return [];
  const spalten = [];
  for (const uf of feld.unterFelder) {
    let t = null;
    try { t = textLesen(sektorId + '.' + feld.id + '/' + uf.id + '.' + TEXTSATZ_ARTEN_NUR_GELESEN[1]); } catch (_) { t = null; }   // die Art vorschlag
    if (typeof t !== 'string' || !t.trim()) continue;
    const zeilen = t.split('\n');
    if (zeilen.length !== n) return [];
    spalten.push({ id: uf.id, zeilen });
  }
  if (!spalten.length) return [];
  const raus = [];
  for (let i = 0; i < n; i++) {
    const e = {};
    for (const sp of spalten) if (sp.zeilen[i].trim()) e[sp.id] = sp.zeilen[i].trim();
    raus.push(e);
  }
  return raus;
}
function listenVorschlaegeHTML(sektorId, feld) {
  const vorschlaege = listenVorschlaegeAbWerk(sektorId, feld);
  if (!vorschlaege.length) return '';
  let h = '<div class="hinweis-box liste-vorschlaege" data-liste-vorschlaege="' + escapeAttr(feld.id) + '"><p>' + escapeHTML(STRINGS.listeVorschlaegeHinweis) + '</p><ol>';
  // Beschriftung über Wert wie in der Liste darunter (Nachtrag U2-ADR-497); maskiert in listenEintragZeileHTML.
  for (const e of vorschlaege) h += '<li><span class="liste-eintrag-zusammenfassung">' + listenEintragZeileHTML(feld, e) + '</span></li>';
  return h + '</ol><button type="button" class="btn btn-sek" data-liste-vorschlaege-uebernehmen="' + escapeAttr(feld.id) + '">'
    + escapeHTML(STRINGS.listeVorschlaegeUebernehmen) + '</button></div>';
}
/* Übernimmt die Vorschläge als Einträge, aber nur in eine leere Liste. Gibt die Zahl der angelegten Einträge zurück. */
function listenVorschlaegeUebernehmen(sektorId, feld) {
  const sd = data && data.sektoren && data.sektoren[sektorId];
  const roh = sd ? sd[feld.id] : undefined;
  if (Array.isArray(roh) && roh.length) return 0;
  const vorschlaege = listenVorschlaegeAbWerk(sektorId, feld);
  for (const e of vorschlaege) listenEintragHinzufuegen(sektorId, feld.id, e);
  return vorschlaege.length;
}
/* E3 (19.12.2026, Dummy 4 „direkte Felder“, kein Bearbeiten-Knopf): mit `eintrag` und `index` steht ein bestehender Eintrag in demselben
   Behälter als Eingaben (`data-liste-index`); geschrieben wird beim Verlassen des Eintrags über _listeInlineAendern, denselben Weg wie der
   frühere Dialog. Ohne `eintrag` bleibt es der erste bzw. neue Eintrag wie bisher. */
function _listeInlineHTML(feld, neueZeile, eintrag, index) {
  const teil = _listeInlineFeld(feld);
  const bestehend = !neueZeile && Number.isInteger(index) && eintrag && typeof eintrag === 'object';
  const werte = bestehend ? eintrag : {};
  const aufId = 'weitere-' + feld.id + (bestehend ? '-' + index : '');
  const offen = teil !== feld && WEITERE_ANGABEN_OFFEN.has(aufId);
  const stelle = bestehend ? index : undefined;
  // Ein bestehender Eintrag zeigt jedes Unterfeld wie der frühere Dialog (alleAngaben): was verborgen stünde, würde beim Lesen fehlen.
  const alle = offen || bestehend;
  let h = (neueZeile ? '<div class="liste-inline liste-neue-zeile" data-liste-inline="' : '<div class="liste-inline" data-liste-inline="') + escapeAttr(feld.id) + '"' + (neueZeile ? ' data-liste-neu="1"' : '') +
    (bestehend ? ' data-liste-index="' + escapeAttr(String(index)) + '"' + (eintrag.id ? ' data-liste-id="' + escapeAttr(String(eintrag.id)) + '"' : '') : '') + '>' + _eintragNamensraum(listenEintragInputsHTML(teil, werte, { alleAngaben: alle, bestehend: bestehend }), stelle);
  if (teil !== feld) {
    // Muster 12: die übrigen Unterfelder, jedes genau einmal, im Aufklapper darunter; ohne gewählte Art alle (Nachtrag U2-ADR-109).
    h += weitereAngabenHTML(aufId, STRINGS.listeAlleAngaben,
      _eintragNamensraum(listenEintragInputsHTML(feld, werte, { alleAngaben: alle, ab: teil.unterFelder.length, bestehend: bestehend }), stelle), offen);
  }
  if (neueZeile) {
    h += '<div class="liste-neu-knoepfe"><button type="button" class="btn-mini" data-liste-neu-speichern="' + escapeAttr(feld.id) + '">' + escapeHTML(STRINGS.btnSpeichern) + '</button> ' +
      '<button type="button" class="btn-mini" data-liste-neu-abbrechen="' + escapeAttr(feld.id) + '">' + escapeHTML(STRINGS.btnAbbrechen) + '</button></div>';
  }
  return h + '</div>';
}
/* Der Text des Zweitknopfs je Liste aus dem Textsatz (`<bereich>.<feld>.weitererEintrag`, der ganze Satz, weil das Deutsche das
   Beiwort nach dem Geschlecht beugt); fehlt er, „Weiteren Eintrag hinzufügen“. Wächter: tests/liste-weiterer-eintrag-vollstaendig.test.js. */
function _listeWeitererEintragText(sektorId, feld) {
  let t = null;
  if (sektorId && feld && feld.id) { try { t = textLesen(sektorId + '.' + feld.id + '.' + TEXTSATZ_ARTEN_NUR_GELESEN[0]); } catch (_) { t = null; } }   // die Art weitererEintrag
  return (typeof t === 'string' && t.trim()) ? t : STRINGS.listeWeitererEintrag;
}
// D38: der eigene Zweitknopf-Text eines Chip-Feldes, oder null (dann steht die Eingabe immer da, wie bisher).
function _chipWeitererEintragText(sektorId, feld) {
  let t = null;
  const kennung = sektorId + '.' + feld.id + '.' + TEXTSATZ_ARTEN_NUR_GELESEN[0];
  try { t = textLesen(kennung); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : null;
}
function _listeInlineUebernehmen(sektorId, feld, behaelter) {
  // Kopf und Aufklapper stehen im selben Behälter: gelesen wird jedes Unterfeld (Muster 12), nicht nur der Kopf.
  const eintrag = liesEintragAusDOM(behaelter, feld, 'eintrag-');
  // Nichts ausgefüllt: kein Eintrag — und eine dabei angelegte Person, auf die nichts mehr verweist, geht wie beim Abbrechen des
  // Dialogs zurück (keine Karteileiche). Bei einem ungültigen Eintrag bleibt sie: die Auswahl zeigt sie noch.
  // Die Wahl allein (die Art der Kinder und Schutzbefohlenen) macht noch keinen Eintrag: erst mit einer weiteren Angabe entsteht er.
  const wahl = listeFreigabeWahl(feld);
  if (!(feld.unterFelder || []).some((uf) => uf !== wahl && feldEingetragen(uf, eintrag[uf.id]))) { _eintragModalAbbruchRollback(feld.id, behaelter); return false; }
  const pruef = _listenEintragPruefen(sektorId, feld.id, feld, eintrag, -1);
  if (!pruef.ok) { _listenEintragFehlerToast(pruef.grund); weitereAngabenFeldZeigen(behaelter, pruef.feldId); return false; }
  listenEintragHinzufuegen(sektorId, feld.id, eintrag);
  _keepNewPersons(feld.id);   // übernommen = gewollt, nichts zurückrollen
  _pruefzifferEintragMelden(sektorId, feld, eintrag);
  if (bereichFeldHatRolle(sektorId, feld.id, 'instrumenteListe')) instrumentDokumentNachtragen(eintrag, new Date());
  return true;
}
/* E3 (19.12.2026): ein bestehender Eintrag aus seinen direkten Feldern. Derselbe Weg wie das Speichern im früheren Dialog
   (flowListenEintragBearbeiten): offenen Chip-Text übernehmen, alle Unterfelder des Behälters lesen, prüfen, Systemfelder erhalten,
   schreiben. Unverändert: nichts geschrieben, kein Stempel. Ungültig: nichts geschrieben, der Hinweis steht da, die Eingabe bleibt.
   Gibt true zurück, wenn geschrieben wurde. Probe: tests/e3-eintrag-direkte-felder.test.js */
function _listeInlineAendern(sektorId, feld, behaelter, index) {
  const liste = (data && data.sektoren && data.sektoren[sektorId] && data.sektoren[sektorId][feld.id]) || [];
  const alt = Array.isArray(liste) ? liste[index] : undefined;
  if (!alt || typeof alt !== 'object') return false;
  // Der Behälter gehört zu genau einem Eintrag: steht an seiner Stelle inzwischen ein anderer (entfernt, verschoben), wird nichts geschrieben.
  const sollId = behaelter.getAttribute ? behaelter.getAttribute('data-liste-id') : null;
  if (sollId && String(alt.id || '') !== sollId) return false;
  chipEingabenUebernehmen(behaelter);
  const roh = liesEintragAusDOM(behaelter, feld, 'eintrag-');
  // Anders als der Dialog läuft das bei jedem Verlassen, auch ohne Änderung: was am Eintrag kein Unterfeld ist (id, Stempel eines
  // Instruments), bleibt; je Unterfeld gilt, was die Eingaben sagen (leer = entfernt, wie im Dialog).
  const zusammen = Object.assign({}, alt);
  // Ein Unterfeld ohne Eingabe im Behälter (nurAnzeige, nicht gerendert) bleibt, wie es war; eine ausgeblendete Zeile (sichtbarWenn) fällt wie im Dialog.
  const _hatEingabe = (id) => !!['edit', 'edit-ref', 'edit-multi', 'edit-override'].some((art) => behaelter.querySelector('[data-eintrag-' + art + '="' + id + '"]'))
    || !!behaelter.querySelector('[data-refm="' + id + '"]');
  for (const uf of (feld.unterFelder || [])) {
    const zeile = behaelter.querySelector('[data-sub-zeile="' + uf.id + '"]');
    if (!(zeile && zeile.hidden) && !_hatEingabe(uf.id)) continue;
    if (Object.prototype.hasOwnProperty.call(roh, uf.id)) zusammen[uf.id] = roh[uf.id]; else delete zusammen[uf.id];
  }
  const neu = _listenEintragSystemfelderErhalten(sektorId, feld.id, alt, zusammen);
  if (JSON.stringify(neu) === JSON.stringify(alt)) return false;
  const pruef = _listenEintragPruefen(sektorId, feld.id, feld, roh, index);
  if (!pruef.ok) { _listenEintragFehlerToast(pruef.grund); weitereAngabenFeldZeigen(behaelter, pruef.feldId); return false; }
  listenEintragAktualisieren(sektorId, feld.id, index, neu);
  _keepNewPersons(feld.id);
  _pruefzifferEintragMelden(sektorId, feld, neu);
  if (bereichFeldHatRolle(sektorId, feld.id, 'instrumenteListe')) instrumentDokumentNachtragen(neu, new Date());
  return true;
}
/* E3: alle bestehenden Einträge im Bereich übernehmen, die gerade Eingaben tragen — beim Zurück (popstate), beim Wechsel des Tabs
   (visibilitychange), beim Verlassen und Schließen der Seite (pagehide, beforeunload). Dort feuert kein focusout, oder der Zeitgeber
   danach läuft nicht mehr. Unverändertes schreibt nichts. Probe: tests/e3-eintrag-direkte-felder.test.js [E3·Liste·Verlassen]. */
function _listeInlineOffeneUebernehmen() {
  if (typeof document === 'undefined' || !document.querySelectorAll) return 0;
  let geschrieben = 0;
  document.querySelectorAll('[data-liste-inline][data-liste-index]').forEach((box) => {
    try { if (typeof box._vdUebernehmen === 'function' && box._vdUebernehmen()) geschrieben++; } catch (e) { zeigeKernFehler(e); }
  });
  return geschrieben;
}
