
/* ════════════════════════════════════════════════════════════════════════
   Bilanz Nr. 5 — eine Zeile mit einer Art, die es im Modell NICHT GIBT
   ────────────────────────────────────────────────────────────────────────
   GEMESSEN 29.07.2026 gegen u2-kanon @ 2297286, mit Positivkontrolle:
   eine Instrument-Zeile mit `typ` ausserhalb der Optionsmenge kommt über den
   Import VOLLSTÄNDIG herein (keine Validierung auf irgendeinem Weg), sie
   BRICHT NICHTS (0 Würfe über Selektor, Prädikat und Editor-HTML) — und sie
   wird von KEINEM der sechs gültigen Typwerte je getroffen. Alle elf realen
   `liste:`-Selektoren zeigen auf `vorsorge_instrumente`; die Zeile fehlt damit
   in jeder abgeleiteten Sicht, während sie im Bereich sichtbar dasteht.

   WARUM U2-ADR-111 DAS NICHT FÄNGT. Jenes Prädikat fragt „ist ein gefülltes
   Feld UNSICHTBAR?". Das ist ein anderer Gegenstand: dort ist die Art gültig
   und einzelne Angaben fallen aus der Anzeige; hier ist die Art selbst
   unbekannt und der GANZE Eintrag fällt aus jeder Übersicht. Bei
   `vorsorge_instrumente` (35 von 36 Unterfeldern `sichtbarWenn`-gegatet)
   meldete es zufällig mit — aber mit dem Satz „bei der gewählten Art", den es
   hier gar nicht gibt. Bei `people.childrenAndDependants`, wo alle elf Gates
   `verborgenWenn` sind, meldet es strukturell NICHTS: ein unbekannter Wert
   versteckt dort nichts, er zeigt alles.

   NUR GESETZTE, UNBEKANNTE WERTE — ein FEHLENDER Wert ist kein Fund. Das ist
   keine Lücke, sondern U2-ADR-109: eine `kinder`-Zeile ohne `art` gibt es nach
   der Migration des Alt-Freitextes ausdrücklich, und das negative Gate ist
   genau dafür gebaut. Ein fehlender `typ` bei `vorsorge_instrumente` wird
   ohnehin schon vom Wechselmoment-Prädikat gemeldet (gemessen). Meldete dieses
   Prädikat auch Fehlendes, fragte es bei jedem migrierten Kind — das
   Über-Fragen, das U2-ADR-111 §b ausdrücklich verbietet.

   ES WIRD NICHTS ABGEWIESEN UND NICHTS NORMALISIERT — dieselbe Verwaisungs-
   regel wie beim Wechselmoment. Die Zeile kommt vollständig herein, der Satz
   sagt nur, was mit ihr geschieht.
   ════════════════════════════════════════════════════════════════════════ */
function zeileUnbekannterLeitwert(feld, zeile) {
  const raus = [];
  if (!feld || !Array.isArray(feld.unterFelder) || !zeile || typeof zeile !== 'object') return raus;
  // Leitfeld = ein Unterfeld, auf das mindestens ein Gate zeigt. Generisch aus den
  // Definitionen gelesen, nie aus einer Liste — der nächste Datenmodell-Zug ist gedeckt.
  const leitIds = new Set();
  for (const u of feld.unterFelder) {
    const g = u.sichtbarWenn || u.verborgenWenn;
    if (g && g.feld) leitIds.add(g.feld);
  }
  for (const lid of leitIds) {
    const ld = feld.unterFelder.find(x => x.id === lid);
    if (!ld || !Array.isArray(ld.optionen) || !ld.optionen.length) continue;   // Wertemenge unbekannt
    const ist = zeile[lid];
    if (ist === undefined || ist === null || ist === '') continue;             // fehlend ist kein Fund
    if (Array.isArray(ist)) continue;                                          // Mehrfachauswahl ist kein Leitfeld-Fall
    if (ld.optionen.some(o => o.wert === ist)) continue;                       // bekannt → in Ordnung
    raus.push({ id: lid, label: anzeigeName(ld.label, STRINGS.anzeigeSammelFeld), wert: String(ist) });
  }
  return raus;
}

/* Zwei Sätze, wie beim Wechselmoment. Der WERT steht bewusst im Klartext darin: er hat
   kein Label — genau das ist der Befund —, und die Bürgerin erkennt ihren Eintrag nur an
   ihm wieder. Die BEZEICHNUNG des Feldes kommt wie überall aus dem Label, nie aus der id. */
function unbekannteArtText(funde) {
  const f = Array.isArray(funde) ? funde : (funde ? [funde] : []);
  if (!f.length) return '';
  const paar = (vorlage, x) => vorlage.replace('{feld}', x.label).replace('{wert}', x.wert);
  const satz1 = nachZahl(f.length, paar(STRINGS.unbekannteArtSatz1, f[0]),
    STRINGS.unbekannteArtSatz1Mehrfach.replace(/\{paare\}/, listed(f.map(x => paar(STRINGS.unbekannteArtPaar, x)))));
  return textFolge(satz1, STRINGS.unbekannteArtSatz2);
}

/* Zwei Sätze, Bürgerinnen-Sprache, keine Feld-ids — der Prüfstein aus dem Auftrag.
   Der erste Satz sagt, WAS der Eintrag ist und welche Angaben dort nicht erscheinen; der zweite,
   dass nichts verlorengeht. Die Bezeichnungen kommen aus den LABELS, nie aus den Schlüsseln. */
function wechselmomentText(feld, zeile, verwaist) {
  if (!verwaist.length) return '';
  // Das Leitfeld, an dem das erste verwaiste Feld hängt — und sein Wert als BÜRGER-LABEL
  // (Options-Beschriftung, nie der Enum-Schlüssel). Seit SICHTBARKEIT-KASKADE verwaisen auch Folgefelder eines verwaisten
  // Torfelds; das Leitfeld kommt darum vom ersten verwaisten Feld, dessen Torfeld NICHT selbst verwaist ist.
  const _verwaistIds = new Set(verwaist.map(v => v.id));
  const _defVon = (id) => (feld.unterFelder || []).find(x => x.id === id);
  const _leitend = verwaist.find((v) => { const d = _defVon(v.id); const g = d && (d.sichtbarWenn || d.verborgenWenn); return !(g && _verwaistIds.has(g.feld)); }) || verwaist[0];
  const erstes = _defVon(_leitend.id);
  const gate = erstes && (erstes.sichtbarWenn || erstes.verborgenWenn);
  const leitDef = (feld.unterFelder || []).find(u => u.id === (gate && gate.feld));
  const roh = leitDef ? zeile[leitDef.id] : '';
  const wertLabel = (leitDef && Array.isArray(leitDef.optionen)
    && (leitDef.optionen.find(o => o.wert === roh) || {}).label) || '';
  const [auf, zu] = anfuehrungszeichen(textsatzSpracheAktiv() || _sprachBasisSprache());
  const namen = listed(verwaist.map(v => auf + v.label + zu));
  const satz1 = wertLabel
    ? STRINGS.wechselmomentSatz1.replace('{art}', wertLabel).replace('{felder}', namen)
    : STRINGS.wechselmomentSatz1Ohne.replace('{felder}', namen);
  return textFolge(satz1, STRINGS.wechselmomentSatz2);
}

// Reine Funktion (testbar ohne DOM): liesEintragAusDOM liefert AUSSCHLIESSLICH unterFelder-Werte —
// Systemfelder, die kein Formularfeld sind, stehen nie darin. listenEintragAktualisieren ERSETZT
// den Datensatz vollständig (das ist gewollt: ein im Modal geleertes Formularfeld muss im Bestand
// verschwinden). Ohne diese Funktion würde ein Speichern die stabile `id` (U2-ADR-071-Nachtrag)
// stillschweigend löschen — gefunden bei der Rechtsraum-Katalog-Arbeit (U2-ADR-121 Zug 4), hier
// mitkorrigiert. Für vorsorge_instrumente zusätzlich Rechtsraum + Katalog-Stand (Punkte 2/5): kein
// Formularfeld (kein bürgersichtbares Feld, ADR "Ausdrücklich offen") — ohne Erhalt würde jedes
// Speichern im Bearbeiten-Modal den Instrument-Stempel stillschweigend löschen.
function _listenEintragSystemfelderErhalten(sektorId, feldId, alt, neu) {
  const ergebnis = Object.assign({}, neu);
  if (alt && alt.id) ergebnis.id = alt.id;
  if (bereichFeldHatRolle(sektorId, feldId, 'instrumenteListe') && alt) {
    if (alt.rechtsraum != null) ergebnis.rechtsraum = alt.rechtsraum;
    if (alt.katalogStand !== undefined) ergebnis.katalogStand = alt.katalogStand;
    if (alt.rechtsraumAngenommen != null) ergebnis.rechtsraumAngenommen = alt.rechtsraumAngenommen;
  }
  /* If a hidden subfield depends on a choice field with an unknown entry, the template cannot tell whether it applies: it stays stored as
     long as that entry is unchanged. After that the rule for hidden fields applies. */
  const unterFelder = (alt && (feldDefFuer(sektorId, feldId) || {}).unterFelder) || [];
  const offen = new Set(unterFelder.filter((u) => _auswahlUnbekannt(u, alt[u.id]).length
    && JSON.stringify(ergebnis[u.id]) === JSON.stringify(alt[u.id])).map((u) => u.id));
  for (let zahl = -1; offen.size && zahl !== offen.size;) {
    zahl = offen.size;
    for (const u of unterFelder) {
      const tor = u.sichtbarWenn || u.verborgenWenn;
      if (!tor || !offen.has(tor.feld) || offen.has(u.id) || feldSichtbar(u, ergebnis, unterFelder)) continue;
      offen.add(u.id);
      if (alt[u.id] !== undefined) ergebnis[u.id] = alt[u.id];
    }
  }
  return ergebnis;
}
function flowListenEintragBearbeiten(sektorId, feld, index) {
  const liste = (data && data.sektoren && data.sektoren[sektorId] && data.sektoren[sektorId][feld.id]) || [];
  const eintrag = liste[index] || {};
  const _ausloeser = document.activeElement;   // Fokus kehrt beim Abbrechen dorthin zurück (08.10.2026)
  // Muster B: VOR dem Modal-Öffnen merken — s. Kommentar in flowListenEintragHinzufuegen.
  const _zustandVorModal = _scrollUndFokusMerken();
  _keepNewPersons(null);   // 1a: Sitzung frisch starten (auch beim Bearbeiten kann inline eine Person angelegt werden)
  const koerperHTML = listenEintragInputsHTML(feld, eintrag, { alleAngaben: true });   // ein Eintrag ohne Wahl öffnet mit allen Angaben
  ui.modal({
    titel: STRINGS.listenEintragTitelBearbeiten,
    koerperHTML,
    primaerLabel: STRINGS.btnSpeichern,
    // Entfernen steht im Eintrag (hinter dem › der Zeile); die Rückfrage öffnet danach (Zielbild 05, Frühere Namen).
    drittAktion: { label: STRINGS.btnEntfernen, handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); flowListenEintragEntfernen(sektorId, feld, index); } },
    onPrimaer: (schliessen) => {
      const modalEl = document.getElementById('modal-inhalt');
      chipEingabenUebernehmen(modalEl);   // offener Chip-Text zählt: erst übernehmen, dann lesen
      const roh = liesEintragAusDOM(modalEl, feld);
      const pruef = _listenEintragPruefen(sektorId, feld.id, feld, roh, index);
      if (!pruef.ok) { _listenEintragFehlerToast(pruef.grund); return; }   // Modal bleibt offen
      const neu = _listenEintragSystemfelderErhalten(sektorId, feld.id, eintrag, roh);
      listenEintragAktualisieren(sektorId, feld.id, index, neu);
      _pruefzifferEintragMelden(sektorId, feld, neu);   // Kette Auftrag 1, Zug 3 — auch beim Ändern
      // C7/U2-ADR-118 (Weg 3): auch das Nachtragen eines Datums an ein bestehendes Instrument
      // registriert das Standard-Dokument (idempotent — ein vorhandener Datensatz bekommt nur das
      // gueltigAb nachgezogen, kein zweiter).
      if (bereichFeldHatRolle(sektorId, feld.id, 'instrumenteListe')) instrumentDokumentNachtragen(neu, new Date());
      _keepNewPersons(null);   // 1a: Speichern = gewollt, nichts zurückrollen
      if (typeof schliessen === 'function') schliessen();
      renderContent();   // N5: Default erhält bereits — die anschließende Wiederherstellung trägt trotzdem den Vor-Modal-Zustand
      _scrollUndFokusWiederherstellen(_zustandVorModal);
    },
    onAbbrechen: () => { _eintragModalAbbruchRollback(null); _eintragDialogFokusZurueck(_ausloeser); },   // 1a; Fokus zurück zum Auslöser
  });
  _refSubPickerVerdrahten(feld);
  _refMehrfachVerdrahten(document.getElementById('modal-inhalt'), (fid) => (feld.unterFelder || []).find(u => u.id === fid));
  _chipFelderVerdrahten(document.getElementById('modal-inhalt'));
  _listenEintragBedingungVerdrahten(feld);
  _eintragDialogErstesFeld();
}

// U2-ADR-064 · Reaktive Modal-Schicht (Muster: _refSubPickerVerdrahten). Blendet Unterfelder mit
// sichtbarWenn ODER verborgenWenn live ein/aus, WÄHREND der Eintrag im Modal bearbeitet wird — ohne
// Neu-Render, damit bereits getippte Eingaben nicht verloren gehen. Wertet feldSichtbar gegen die
// AKTUELLEN DOM-Werte des Eintrags aus (nicht gegen den Sektor). Ohne bedingtes Unterfeld tut die
// Funktion nichts.
// U2-ADR-202 (01.09.2026): der Guard prüfte bis hierher NUR sichtbarWenn — verborgenWenn (U2-ADR-109,
// negatives Gate) kam später dazu und wurde hier vergessen. Betroffen war exakt eine Liste
// (`people.childrenAndDependants`, gemessen gegen den ganzen Feldbaum, s. ADR): ihre Unterfelder tragen
// AUSSCHLIESSLICH verborgenWenn, der Guard kehrte darum sofort zurück, verdrahtete nichts, rief nicht
// einmal `neuBewerten()` initial auf — bei einer neuen Zeile blieben alle Unterfelder sichtbar, und
// `liesEintragAusDOM` (das nur `zeile.hidden` respektiert) sammelte, was sichtbar aussah, tatsächlich
// mit. `feldSichtbar()` selbst behandelt beide Gate-Formen korrekt (unverändert) — nur dieser Guard
// kannte die zweite Form nicht.
function _listenEintragBedingungVerdrahten(feld) {
  // Zweites/drittes Argument: Behälter und Attribut-Namensraum für den ersten Eintrag einer leeren Liste; ohne sie der Dialog.
  const modalEl = arguments[1] || document.getElementById('modal-inhalt');
  const ns = arguments[2] || '';
  if (!modalEl || !modalEl.querySelectorAll) return;
  const unterFelder = (feld && feld.unterFelder) || [];
  if (!unterFelder.some(uf => uf.sichtbarWenn || uf.verborgenWenn)) return;   // nichts Bedingtes → keine Verdrahtung
  const werteAusDOM = () => {
    const w = {};
    for (const uf of unterFelder) {
      if (uf.typ === 'ref') { const s = modalEl.querySelector('[data-' + ns + 'edit-ref="' + uf.id + '"]'); w[uf.id] = (s && s.value) || ''; }
      else if (uf.typ === 'refMehrfach') { w[uf.id] = _refmSammeln(modalEl, uf.id); }
      else { const i = modalEl.querySelector('[data-' + ns + 'edit="' + uf.id + '"]'); w[uf.id] = (i && i.value) || ''; }
    }
    return w;
  };
  const neuBewerten = (ereignis) => {
    const w = werteAusDOM();
    // Im Dialog „Alle Angaben“ (data-alle-angaben) stehen ohne gewählte Art alle Unterfelder da; „Alle Angaben“ im Bereich bleibt immer
    // sichtbar, auch solange nur die Wahl steht (Abnahme v998, Fund 7: sonst wäre nichts erreichbar, wofür die Wahl noch fehlt).
    const alleAngaben = !!modalEl.querySelector('[data-alle-angaben]');
    for (const uf of unterFelder) {
      const zeile = modalEl.querySelector('[data-sub-zeile="' + uf.id + '"]');
      if (!zeile) continue;
      const warVerborgen = zeile.hidden;
      zeile.hidden = !_listeZeileSichtbar(feld, uf, w, alleAngaben);
      // E3: macht eine Wahl der Person ein Feld mit langem Hinweis erst sichtbar, steht der Hinweis offen da (U2-ADR-135 Nr. 3).
      if (ereignis && warVerborgen && !zeile.hidden && zeile.hasAttribute('data-hinweis-lang')) {
        const knopf = zeile.querySelector('.info-knopf');
        const blatt = zeile.querySelector('.infoblatt');
        if (knopf && blatt) { blatt.hidden = false; knopf.setAttribute('aria-expanded', 'true'); }
      }
    }
  };
  modalEl.addEventListener('change', neuBewerten);
  modalEl.addEventListener('input', neuBewerten);
  neuBewerten();   // Anfangs-Stand konsistent mit den geladenen Werten
  return neuBewerten;   // der Aufklapper „Alle Angaben“ (Muster 12) stößt die Bewertung beim Öffnen an
}

// Verdrahtet die ref-Sub-Picker im aktuell offenen Listen-Eintrag-Modal. Bei „__neu__"-Auswahl
// erscheint eine schlanke INLINE-Anlage-Form direkt unter dem Picker (Name-Input + „Anlegen"-Knopf).
// Beim Anlegen wird die neue Entität als <option> ins Select eingehängt und ausgewählt; der
// Speichern-Klick im Listen-Eintrag-Modal nimmt sie dann mit. Kein Modal-Stack nötig.
/* ANHANG IM LISTENEINTRAG (31.10.2026, Befund UX-INSTRUMENT-ANHANG, Nachtrag U2-ADR-013): ein Verweis auf die Mappe in einer
   Listenzeile, etwa das unterschriebene Dokument eines Vorsorge-Instruments. Der Wert steht in einem verborgenen Eingabeelement
   mit data-edit-ref, liesEintragAusDOM liest ihn wie jeden Verweis. Hochgeladen wird im offenen Eintrag selbst und nicht in einem
   zweiten Dialog, denn ui.modal hat genau einen Host. Abgelegt wird im Bereich des Eintrags; ein Feld mit `sensibel` schlägt die
   Datei als sensibel vor. */
/* Eine Funktion ohne eingebettete HTML-Bauer (Textknoten-Wächter, tests/textknoten-verkettung-waechter.test.js): jeder Wert geht
   unmittelbar über escapeHTML/escapeAttr oder ist ein Textsatz-Wert. Die kleine Ablage im Eintrag steht schon in der Zeichnung und
   wird nur gezeigt: Name und „vertraulich“ wie im Ablage-Dialog. */
function _anhangHTML(fid, ref, feld, al, sensibel) {
  const e = ref ? mappeEintrag(ref) : null;
  let h = '<div class="feld-ref-picker" data-anhang="' + escapeAttr(fid) + '"' + (sensibel ? ' data-anhang-sensibel=""' : '') + '>';
  h += '<input type="hidden" data-edit-ref="' + escapeAttr(fid) + '" data-typ="ref" data-entitaet="mappe" value="' + escapeAttr(ref) + '">';
  h += '<p class="einst-hint" data-anhang-zeile><span data-anhang-leer=""' + (e ? ' hidden=""' : '') + '>' + escapeHTML(STRINGS.anhangLeer) + '</span>';
  h += '<span data-anhang-datei=""' + (e ? '' : ' hidden=""') + '><strong data-anhang-name="">' + escapeHTML(e ? (e.beschriftung || e.dateiname || '') : '') + '</strong> ';
  h += '<button type="button" class="btn-dezent" data-anhang-oeffnen>' + escapeHTML(STRINGS.btnOeffnen) + '</button> ';
  h += '<button type="button" class="btn-dezent" data-anhang-entfernen>' + escapeHTML(STRINGS.btnEntfernen) + '</button></span></p>';
  h += '<button type="button" class="btn btn-sek" data-anhang-hinzufuegen>' + escapeHTML(STRINGS.anhangHinzufuegen) + '</button> ';
  const vorschlaege = mappeVorschlag();
  if (vorschlaege.length) {
    h += '<select data-anhang-wahl=""' + al + '><option value="">' + escapeHTML(STRINGS.anhangVorhandenWaehlen) + '</option>';
    for (const v of vorschlaege) h += '<option value="' + escapeAttr(v.id) + '"' + (v.id === ref ? ' selected=""' : '') + '>' + escapeHTML(v.name) + '</option>';
    h += '</select>';
  }
  h += '<div class="inline-neu" data-anhang-ablage="" hidden=""><p class="einst-hint"><strong data-anhang-dateiname=""></strong> · <span data-anhang-groesse=""></span></p>';
  h += '<input type="text" data-anhang-besch="" aria-label="' + escapeAttr(STRINGS.mappeBeschriftung) + '"> ';
  h += '<label class="mappe-sensibel-zeile"><input type="checkbox" data-anhang-sensibel-wahl=""> ' + escapeHTML(STRINGS.anhangVertraulich) + '</label> ';
  h += '<button type="button" class="btn" data-anhang-ablegen>' + escapeHTML(STRINGS.mappeAblegen) + '</button> ';
  h += '<button type="button" class="btn btn-sek" data-anhang-verwerfen>' + escapeHTML(STRINGS.btnVerwerfen) + '</button></div>';
  h += '</div>';
  return h;
}
/* Ohne innerHTML (HTML-Senken, tests/html-senken-grundlinie.test.js): die Zeile schaltet zwischen „leer“ und „mit Datei“, der Name
   kommt über textContent, ein neu abgelegtes Dokument kommt als Option in die Wahl. */
function _anhangVerdrahten(behaelter, ns) {
  behaelter.querySelectorAll('[data-anhang]').forEach((box) => {
    const wert = box.querySelector('[data-' + ns + 'edit-ref]');
    const zeile = box.querySelector('[data-anhang-zeile]');
    if (!wert || !zeile) return;
    const leer = zeile.querySelector('[data-anhang-leer]');
    const datei = zeile.querySelector('[data-anhang-datei]');
    const name = zeile.querySelector('[data-anhang-name]');
    const wahl = box.querySelector('[data-anhang-wahl]');
    const setzen = (id) => {
      const e = id ? mappeEintrag(id) : null;
      wert.value = e ? e.id : '';
      if (leer) leer.hidden = !!e;
      if (datei) datei.hidden = !e;
      if (name) name.textContent = e ? (e.beschriftung || e.dateiname || '') : '';
      if (wahl) {
        if (e && wahl.options && ![...wahl.options].some((o) => o.value === e.id) && typeof Option === 'function') wahl.add(new Option(e.beschriftung || e.dateiname || '', e.id));
        wahl.value = wert.value;
      }
    };
    const oeffnen = zeile.querySelector('[data-anhang-oeffnen]');
    if (oeffnen) oeffnen.onclick = () => {
      const e = mappeEintrag(wert.value);
      if (e) (e.autoritativ ? flowMappeOriginalHerunterladen : flowMappeEigenesHerunterladen)(e.id);
    };
    const entfernen = zeile.querySelector('[data-anhang-entfernen]');
    if (entfernen) entfernen.onclick = () => setzen('');   // nur der Verweis geht, die Datei bleibt in der Mappe
    if (wahl) wahl.onchange = () => setzen(wahl.value);
    const knopf = box.querySelector('[data-anhang-hinzufuegen]');
    if (knopf) knopf.onclick = () => _mappeDateiWaehlen((vorschlag) => _anhangAblegenZeigen(box, vorschlag, setzen));
  });
}
// Die kleine Ablage im Eintrag: der Bereich ist der des Eintrags.
function _anhangAblegenZeigen(box, vorschlag, setzen) {
  const form = box.querySelector('[data-anhang-ablage]');
  if (!form) return;
  const besch = form.querySelector('[data-anhang-besch]');
  const sensibel = form.querySelector('[data-anhang-sensibel-wahl]');
  form.querySelector('[data-anhang-dateiname]').textContent = vorschlag.dateiname || '';
  form.querySelector('[data-anhang-groesse]').textContent = groesseLesbar(vorschlag.groesse || 0);
  besch.value = '';
  besch.placeholder = vorschlag.dateiname || '';
  sensibel.checked = box.hasAttribute('data-anhang-sensibel');   // vorgeschlagen wie das Unterfeld (unterfeldIstSensibel)
  form.hidden = false;
  if (besch.focus) besch.focus();
  const schliessen = () => {
    const knopf = box.querySelector('[data-anhang-hinzufuegen]');
    if (knopf && knopf.focus) knopf.focus();   // Fokus bleibt im Eintrag, bevor die kleine Ablage verschwindet
    form.hidden = true;
  };
  form.querySelector('[data-anhang-ablegen]').onclick = () => {
    const neuId = _mappeVorschlagAblegen(vorschlag, {
      beschriftung: (besch.value || '').trim(),
      bereich: aktiverSektorId || MAPPE_BEREICH_DEFAULT,
      sensibel: !!sensibel.checked,
    });
    if (neuId == null) return;
    setzen(neuId);
    schliessen();
  };
  form.querySelector('[data-anhang-verwerfen]').onclick = schliessen;
}
function _refSubPickerVerdrahten(feld) {
  // Zweites/drittes Argument: Behälter und Attribut-Namensraum für den ersten Eintrag einer leeren Liste; ohne sie der Dialog.
  const modalEl = arguments[1] || document.getElementById('modal-inhalt');
  const ns = arguments[2] || '';
  const entryList = arguments[1] ? feld.id : null;   // wem eine hier angelegte Person gehört, solange nichts gespeichert ist
  if (!modalEl || !modalEl.querySelectorAll) return;
  _anhangVerdrahten(modalEl, ns);
  modalEl.querySelectorAll('[data-' + ns + 'edit-ref]').forEach(sel => {
    sel.onchange = () => {
      if (sel.value !== '__neu__') return;
      const fid = sel.getAttribute('data-' + ns + 'edit-ref');
      const uf = (feld.unterFelder || []).find(u => u.id === fid);
      if (!uf) { sel.value = ''; return; }
      sel.value = '';   // bestehende Auswahl nicht festschreiben
      // Inline-Form als eigene Zeile UNTER der Feld-Zeile (nicht innerhalb des flex-Pickers).
      const parent = (sel.closest && (sel.closest('.feld-zeile') || sel.closest('.feld-wert'))) || sel.parentNode;
      if (!parent || !parent.appendChild) return;
      const vorhanden = parent.querySelector && parent.querySelector('.inline-neu[data-fuer="' + fid + '"]');
      if (vorhanden) {
        const inp = vorhanden.querySelector && vorhanden.querySelector('[data-edit="name"], [data-neu-name]');
        if (inp && inp.focus) inp.focus();
        return;
      }
      // K6 (K1/K2/K6, 09.08.2026): Institutionen bekamen hier bisher nur {name, art} —
      // die volle Maske (name/art/tel/adresse/email/anmerkung) existierte bereits in
      // flowRefNeueEntitaet, nur an einem anderen Einstieg. EIN Umfang statt zwei: dieselbe
      // Feld-Definition (_institutionFelder) UND dieselbe Render-/Lese-Maschinerie
      // (listenEintragInputsHTML/liesEintragAusDOM), nur INLINE statt in einem zweiten Modal —
      // ui.modal hat genau einen Host (Modals stapeln nicht, s. _eintragModalAbbruchRollback-
      // Kommentar), ein zweites ui.modal() von hier aus würde das äußere Eintrags-Modal zerstören.
      if (uf.entitaet === 'institution') {
        const institutionFeld = _institutionFelder(uf.art);
        const inlineInst = document.createElement('div');
        inlineInst.className = 'inline-neu';
        inlineInst.setAttribute('data-fuer', fid);
        inlineInst.innerHTML = listenEintragInputsHTML(institutionFeld, {}) +
          '<button type="button" class="btn-mini" data-neu-anlegen="' + escapeAttr(fid) + '">' + STRINGS.btnHinzufuegen + '</button> ' +
          '<button type="button" class="btn-mini" data-neu-abbr="' + escapeAttr(fid) + '">' + STRINGS.btnVerwerfen + '</button>';
        parent.appendChild(inlineInst);
        const nameInpInst = inlineInst.querySelector('[data-edit="name"]');
        if (nameInpInst && nameInpInst.focus) nameInpInst.focus();
        inlineInst.querySelector('[data-neu-anlegen]').onclick = () => {
          const werte = liesEintragAusDOM(inlineInst, institutionFeld);
          if (!werte.name) return;
          if (uf.art) werte.art = uf.art;   // vorgegebene Art bleibt programmatisch, wie in flowRefNeueEntitaet
          // Zug 3: dieselbe M6-Dublettenprüfung wie in flowRefNeueEntitaet (institutionFinden,
          // 09.08.2026) — hier nur als HINWEIS, keine Sperre (ui.modal kann an dieser Inline-
          // Stelle nicht stapeln, s. Kommentar oben). Die Anlage geht in jedem Fall durch.
          const inlineGefunden = institutionFinden(werte.name);
          if (inlineGefunden && typeof ui !== 'undefined' && ui.toast) {
            ui.toast(STRINGS.refInstitutionGefundenInlineHinweis.replace('{name}', inlineGefunden.name), 'info');
          }
          const newId = institutionHinzufuegen(werte);
          const opt = document.createElement('option');
          opt.value = newId;
          opt.textContent = werte.name;
          const neuOpt = sel.querySelector && sel.querySelector('option[value="__neu__"]');
          if (neuOpt) sel.insertBefore(opt, neuOpt);
          else sel.appendChild(opt);
          sel.value = newId; _auswahlEntfernenNachziehen(sel);
          if (sel.focus) sel.focus();   // Fokus zurück an die Auswahl, bevor die Maske verschwindet (sonst stünde er auf der Seite)
          if (inlineInst.remove) inlineInst.remove();
        };
        inlineInst.querySelector('[data-neu-abbr]').onclick = () => { if (sel.focus) sel.focus(); if (inlineInst.remove) inlineInst.remove(); };
        return;
      }
      // Ab hier nur noch Personen — Institutionen sind oben (uf.entitaet === 'institution') bereits
      // zurückgekehrt.
      // U2-ADR-036 (F): Kind-Einstieg erfasst Geburtsdatum/-jahr GLEICH mit (mitGeburt am Kind-ref-Feld) —
      // schreibt ins bestehende Datums-Substrat (U2-ADR-023: birthDate ISO + yearOfBirthIfTheExactDayIs-Rückfall;
      // Minderjährigkeit bleibt ABGELEITET, nie gespeichert). Geburtsjahr allein genügt der Alters-Kette.
      // Die Maske ist dieselbe wie in jedem Personenfeld (_personNeuMaskeHTML, mit Telefon; Befund UX-PERSONENWAEHLER-DREIFACH).
      const mitGeburt = !!uf.mitGeburt;
      const inline = document.createElement('div');
      inline.className = 'inline-neu';
      inline.setAttribute('data-fuer', fid);
      inline.innerHTML = _personNeuMaskeHTML(fid, '', mitGeburt);
      parent.appendChild(inline);
      const nameInp = inline.querySelector('[data-neu-name]');
      if (nameInp && nameInp.focus) nameInp.focus();
      inline.querySelector('[data-neu-anlegen]').onclick = () => {
        const name = (nameInp && nameInp.value || '').trim();
        if (!name) return;
        const gd = mitGeburt ? inline.querySelector('[data-neu-geburtsdatum]') : null;
        const gj = mitGeburt ? inline.querySelector('[data-neu-geburtsjahr]') : null;
        const telInp = inline.querySelector('[data-neu-tel]');
        // Drei Teile: ein unvollständiges oder unmögliches Datum (31.02.) wird nie zu einem anderen Tag ergänzt, es fällt weg wie zuvor beim Browserfeld.
        const gdWert = (gd && gd.value && _datumEingabePlausibel(gd, gd.value)) ? gd.value : '';
        const patch = personPatchAusInlineNeuanlage(name, gdWert, gj && gj.value, telInp && telInp.value);
        const newId = personHinzufuegen(patch);   // A1: rollenloses Register — Rolle steckt im Feld uf
        // 1a: die provisorisch angelegte Person für den Abbruch-Rollback merken. Sie steht ab
        // jetzt im Register (data.menschen), ist aber nur im Modal-DOM referenziert — committet
        // erst der Speichern-Klick. Bricht die Nutzerin den ÄUSSEREN Dialog ab, bliebe sie sonst
        // als Karteileiche zurück.
        _eintragModalNeuePersonen.push({ id: newId, list: entryList });
        const opt = document.createElement('option');
        opt.value = newId;
        opt.textContent = name;
        const neuOpt = sel.querySelector && sel.querySelector('option[value="__neu__"]');
        if (neuOpt) sel.insertBefore(opt, neuOpt);
        else sel.appendChild(opt);
        sel.value = newId; _auswahlEntfernenNachziehen(sel);
        if (sel.focus) sel.focus();   // Fokus zurück an die Auswahl, bevor die Maske verschwindet (sonst stünde er auf der Seite)
        if (inline.remove) inline.remove();
      };
      inline.querySelector('[data-neu-abbr]').onclick = () => { if (sel.focus) sel.focus(); if (inline.remove) inline.remove(); };
    };
  });
}
// U2-ADR-065: Verdrahtung der refMehrfach-Widgets in `container` (Sektor-Content ODER Eintrags-Modal).
// `feldeFinden(fid)` liefert die Felddefinition (für „+ Person"-Zeilen-Neubau + entitaet/rolle). Add,
// Entfernen und ↑/↓ arbeiten rein im DOM (Reihenfolge/Auswahl wird beim Speichern via _refmSammeln
// gelesen); jede Mutation dispatcht ein bubbelndes „change", damit die conditional-Schicht (z. B. der
// Vertretungs-Modus ab >1 Person) live nachzieht.
function _refMehrfachVerdrahten(container, feldeFinden) {
  if (!container || !container.querySelectorAll) return;
  container.querySelectorAll('[data-refm]').forEach(box => {
    // Eine Personen-Auswahl im ersten Listeneintrag gehört der Liste, nicht dem Bereich: nur ihr eigener Behälter verdrahtet sie.
    if (box.closest && box.closest('[data-liste-inline]') && !(container.hasAttribute && container.hasAttribute('data-liste-inline'))) return;
    const fid = box.getAttribute('data-refm');
    const feld = feldeFinden ? feldeFinden(fid) : null;
    if (!feld) return;
    const entitaet = feld.entitaet || 'person';
    const melden = () => {
      // „Weitere Person hinzufügen“ erscheint, sobald eine Person bestätigt ist.
      const weitere = box.querySelector('[data-refm-add]');
      if (weitere && weitere.hidden && box.querySelector('[data-edit-refm][data-refm-bestaetigt="1"]')) weitere.hidden = false;
      try { box.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
    };
    // Live-Vorschläge aus dem Register, gefiltert am getippten Text (getrimmt, case-insensitiv), max. 5. Ein leeres Feld zeigt beim
    // Antippen die ersten Einträge aus „Meine Menschen“ (Befund UX-PERSONENWAEHLER-DREIFACH: das Feld schlug sonst nichts vor).
    const vorschlaegeFuer = (text) => {
      const t = String(text || '').trim().toLowerCase();
      const alle = (entitaet === 'institution') ? institutionenVorschlag(feld.art) : personenVorschlag(feld.selbstbezug);
      if (!t) return (entitaet === 'institution') ? [] : alle.slice(0, 8);
      return alle.filter(v => String(v.name || '').toLowerCase().indexOf(t) !== -1).slice(0, 5);
    };
    // (Chip-Input, Zusatz 2: die frühere `exaktVorhanden`-Prüfung diente nur der entfallenen „…anlegen"-Zeile
    //  und ist damit weg. Dedup passiert jetzt bei der bewussten Bestätigung über personFindenOderAnlegen.)
    // Personen-Widget: EIN Feld = Eingabe + Suche. Auswahl setzt die verborgene ref; freier, getippter
    // Name legt NIE beim Verlassen an (Kommentar-Korrektur E2 D1, 15.07.2026 — stand hier vorher
    // fälschlich umgekehrt: „legt beim Verlassen stumm an"; das war der schon zweimal gefixte
    // Registermüll-Bug. Tatsächliches Verhalten, s. `bestaetige()`/`onblur` unten: NUR Enter oder der
    // „Übernehmen"-Haken rufen personFindenOderAnlegen, Blur verwirft unbestätigten Freitext). Alles
    // rein im DOM — KEIN renderContent, damit die Scroll-Position am Widget bleibt (UX-Spec: „kein
    // Sprung nach oben").
    const comboVerdrahten = (z) => {
      const eingabe = z.querySelector('[data-edit-refm-override]');
      const refFeld = z.querySelector('[data-edit-refm]');
      const liste = z.querySelector('.refm-vorschlaege');
      if (!eingabe || !refFeld || !liste) return;
      let aktivIdx = -1;
      let schmutzig = false;   // in dieser Fokus-Runde neu getippt? Nur DANN wird Freitext beim Verlassen verworfen.
      // §2/Phase-1: position:fixed am Feld ausrichten (unter dem Feld) — entkommt dem overflow-Clip des
      // Vollmacht-Modals. Breite wächst mit dem Namen (CSS width:max-content) zwischen Feldbreite (min) und
      // Viewport-Rand (max). Eigene Funktion, damit die offene Liste dem Feld beim Scrollen folgen kann.
      // Bezugsrahmen (07.10.2026): ein Vorfahr mit backdrop-filter, filter, transform, perspective oder contain wird zum
      // Bezugsrahmen für position:fixed — left/top zählen dann ab seiner Innenkante, nicht ab dem Fenster. Ein Erscheinungsbild
      // mit Glas-Karten setzte die Liste sonst weit neben das Feld, oft aus dem Bild. Der Versatz dieses Rahmens wird abgezogen.
      const bezugVersatz = () => {
        for (let a = liste.parentElement; a && a !== document.documentElement; a = a.parentElement) {
          const cs = getComputedStyle(a);
          const glas = cs.backdropFilter || cs.webkitBackdropFilter || 'none';
          if (glas !== 'none' || (cs.filter && cs.filter !== 'none') || (cs.transform && cs.transform !== 'none')
              || (cs.perspective && cs.perspective !== 'none') || /paint|layout|strict|content/.test(cs.contain || '')
              || /transform|filter|perspective/.test(cs.willChange || '')) {
            const b = a.getBoundingClientRect();
            return { x: b.left + a.clientLeft, y: b.top + a.clientTop };
          }
        }
        return { x: 0, y: 0 };
      };
      const positionieren = () => {
        try {
          const r = eingabe.getBoundingClientRect();
          const vw = window.innerWidth || document.documentElement.clientWidth || 0;
          const v = bezugVersatz();
          liste.style.left = Math.round(r.left - v.x) + 'px';
          liste.style.top = Math.round(r.bottom + uiMeasure('listGap') - v.y) + 'px';
          liste.style.width = '';
          liste.style.minWidth = Math.round(r.width) + 'px';
          liste.style.maxWidth = Math.max(Math.round(r.width), vw - Math.round(r.left) - uiMeasure('listEdge')) + 'px';
        } catch (_) {}
      };
      // Regression-Fix 09.07.: position:fixed folgt dem Feld NICHT von selbst, wenn die Seite scrollt (Fokus
      // zieht das Feld ins Bild; iOS: die Tastatur schiebt die Seite hoch). Ohne Nachführen löst sich die Liste
      // vom Feld — sie erscheint über anderen Feldern oder aus dem Bild → wirkt „weg". Solange die Liste offen
      // ist, führen wir sie bei jedem Scroll/Resize nach; beim Verbergen hängen wir die Hörer wieder ab.
      let folgtScroll = false;
      const scrollFolgeAn = () => { if (folgtScroll) return; folgtScroll = true; try { window.addEventListener('scroll', positionieren, true); window.addEventListener('resize', positionieren); } catch (_) {} };
      const scrollFolgeAus = () => { if (!folgtScroll) return; folgtScroll = false; try { window.removeEventListener('scroll', positionieren, true); window.removeEventListener('resize', positionieren); } catch (_) {} };
      const uebernehmenBtn = z.querySelector('[data-refm-uebernehmen]');
      const verbergen = () => { liste.hidden = true; liste.innerHTML = ''; aktivIdx = -1; scrollFolgeAus(); try { eingabe.setAttribute('aria-expanded', 'false'); } catch (_) {} };
      // Chip-Input (Zusatz 2): der Zeilen-Zustand steuert Quittung + „Übernehmen"-Haken. „Bestätigt" = eine gesetzte
      // Register-ref ODER ein unveränderter Bestands-Name (nicht in dieser Runde getippt). Der Haken erscheint NUR bei
      // unbestätigtem Freitext; ein bestätigter Name trägt den Salbei-Akzent (sichtbare „gesetzt"-Quittung).
      const zustand = () => {
        const hatText = String(eingabe.value || '').trim().length > 0;
        const bestaetigt = !!refFeld.value || (hatText && !schmutzig);
        if (uebernehmenBtn) uebernehmenBtn.hidden = !(hatText && !bestaetigt);
        eingabe.classList.toggle('refm-name--gesetzt', bestaetigt && hatText);
        // Overwrite-Fix (20.07.2026): derselbe Bestätigt-Zustand, maschinenlesbar für _refmSammeln()
        // (die Sammel-Funktion liest sonst blind den rohen, gerade getippten Feldinhalt).
        refFeld.dataset.refmBestaetigt = bestaetigt ? '1' : '';
      };
      // Bestätigung (Auswahl aus der Liste ODER bewusste Neuanlage, s. bestaetige()): setzt die Live-Werte
      // UND den Bestätigt-Fallback (data-refm-bestand-ref/-override), den _refmSammeln() bei unbestätigtem
      // Zwischenstand einer ANDEREN Zeile nie braucht, hier aber synchron hält, falls zwischen Bestätigung
      // und Speichern erneut getippt wird, ohne erneut zu bestätigen.
      const waehle = (id, name) => {
        refFeld.value = id || ''; eingabe.value = name || ''; schmutzig = false;
        refFeld.dataset.refmBestandRef = id || ''; wertDatenSetzen(refFeld, 'data-refm-bestand-override', name || '');
        verbergen(); zustand(); melden();
      };
      // Auswahl per Tap/Enter: bekannte Person aus der Vorschlagsliste → ref setzen (keine Neuanlage).
      const waehleZeile = (li) => {
        if (!li) return;
        waehle(li.getAttribute('data-id'), li.getAttribute('data-name') || li.textContent);
      };
      // Bewusste Neuanlage (Chip-Input): Enter oder „Übernehmen"-Haken bestätigt den getippten Namen. Dedup gegen das
      // Register (case-insensitiv/getrimmt). Tippen/Blur legen NIE an — nur diese bewusste Handlung.
      // Befund UX-PERSONENWAEHLER-DREIFACH (30.10.2026): trifft der Name genau eine Person aus „Meine Menschen“ (auch nur ihren
      // Anfang, „Sabine“ → „Sabine Musterfrau“), ist sie gemeint; bei mehreren bleibt die Liste zur Wahl offen. Sonst öffnet unter
      // der Zeile dieselbe Maske wie überall (Name und Telefon) — nie mehr eine stille Neuanlage ohne Nummer.
      const bestaetige = () => {
        const nm = String(eingabe.value || '').trim();
        if (!nm) { verbergen(); return; }
        if (refFeld.value) { verbergen(); return; }   // schon gesetzt → nichts anzulegen
        if (entitaet === 'institution') {
          let id = ''; try { id = personFindenOderAnlegen(nm); } catch (_) {}
          waehle(id, nm);
          try { ui.toast(STRINGS.refmUebernommen.replace('%s', nm), 'ok'); } catch (_) {}
          return;
        }
        const id = personAusEingabeFinden(nm, feld.selbstbezug);
        if (id) {
          const name = personName({ ref: id }, true) || nm;
          waehle(id, name);
          try { ui.toast(STRINGS.refmUebernommen.replace('%s', name), 'ok'); } catch (_) {}
          return;
        }
        if (vorschlaegeFuer(nm).length > 1) { zeigen(); return; }
        neuMaskeZeigen(nm);
      };
      const neuMaskeZeigen = (nm) => {
        verbergen();
        const alt = z.parentNode && z.parentNode.querySelector && z.parentNode.querySelector('.inline-neu[data-fuer="' + fid + '"]');
        if (alt && alt.remove) alt.remove();
        const maske = document.createElement('div');
        maske.className = 'inline-neu';
        maske.setAttribute('data-fuer', fid);
        maske.innerHTML = _personNeuMaskeHTML(fid, nm, false);
        if (z.parentNode && z.parentNode.insertBefore) z.parentNode.insertBefore(maske, z.nextSibling);
        const telInp = maske.querySelector('[data-neu-tel]');
        if (telInp && telInp.focus) telInp.focus();
        maske.querySelector('[data-neu-anlegen]').onclick = () => {
          const nameInp = maske.querySelector('[data-neu-name]');
          const name = String((nameInp && nameInp.value) || '').trim();
          if (!name) return;
          const patch = personPatchAusInlineNeuanlage(name, '', '', telInp && telInp.value);
          const gefunden = personFindenNachName(name);
          let id = gefunden ? gefunden.id : '';
          if (gefunden && patch.tel && !gefunden.tel) personAktualisieren(gefunden.id, { tel: patch.tel });
          if (!id) id = personHinzufuegen(patch);
          if (maske.remove) maske.remove();
          waehle(id, name);
          try { ui.toast(STRINGS.refmUebernommen.replace('%s', name), 'ok'); } catch (_) {}
          if (eingabe.focus) eingabe.focus();
        };
        maske.querySelector('[data-neu-abbr]').onclick = () => {
          if (maske.remove) maske.remove();
          if (!refFeld.value) { eingabe.value = ''; zustand(); melden(); }
          if (eingabe.focus) eingabe.focus();
        };
      };
      const zeigen = () => {
        const roh = String(eingabe.value || '');
        const treffer = vorschlaegeFuer(roh);
        // Chip-Input (Zusatz 2): die Liste zeigt NUR echte Register-Treffer. KEINE „…anlegen"-Zeile mehr
        // (war die Klickfalle) — Neuanlage läuft über Enter/„Übernehmen"-Haken, nie über die Liste.
        if (!treffer.length) { verbergen(); return; }
        // Personen zeigen unter dem Namen ihre Telefonnummer oder „keine Telefonnummer“ — schon bei der Wahl sichtbar, wer auf
        // der Karte ohne Nummer stünde (Gestaltungsleitung 31.10.2026).
        const telVon = (id) => { const m = (entitaet === 'institution') ? null : ((data && data.menschen) || []).find(x => x.id === id); return m ? (m.tel || STRINGS.refmKeinTelefon) : ''; };
        // Jede Zeile als DOM-Knoten mit textContent (31.10.2026): kein Name und keine Nummer geht als HTML-Zeichenkette in die Liste.
        liste.textContent = '';
        for (const v of treffer) {
          const li = document.createElement('li');
          li.setAttribute('role', 'option');
          li.setAttribute('data-id', v.id || '');
          li.setAttribute('data-name', v.name || '');
          const tel = telVon(v.id);
          if (!tel) { li.textContent = v.name || ''; liste.appendChild(li); continue; }
          const span = document.createElement('span');
          span.appendChild(document.createTextNode(v.name || ''));
          span.appendChild(document.createElement('br'));
          const klein = document.createElement('small');
          klein.textContent = tel;
          span.appendChild(klein);
          li.appendChild(span);
          liste.appendChild(li);
        }
        liste.hidden = false; aktivIdx = -1; try { eingabe.setAttribute('aria-expanded', 'true'); } catch (_) {}
        // Unter dem Feld ausrichten und dem Feld beim Scrollen/Resize folgen, solange die Liste offen ist.
        positionieren();
        scrollFolgeAn();
        liste.querySelectorAll('li').forEach(li => beimLoslassenAusfuehren(li, () => waehleZeile(li)));
      };
      eingabe.oninput = () => { refFeld.value = ''; schmutzig = true; zeigen(); zustand(); melden(); };
      eingabe.onfocus = () => { schmutzig = false; if (!refFeld.value) zeigen(); };
      eingabe.onkeydown = (e) => {
        if (e.key === 'Escape') { if (!liste.hidden) e.preventDefault(); verbergen(); return; }
        const items = liste.hidden ? [] : Array.prototype.slice.call(liste.querySelectorAll('li'));
        if (e.key === 'ArrowDown') { if (!items.length) return; e.preventDefault(); aktivIdx = Math.min(aktivIdx + 1, items.length - 1); }
        else if (e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); aktivIdx = Math.max(aktivIdx - 1, 0); }
        else if (e.key === 'Enter') {
          // Chip-Input (Zusatz 2): markierter Vorschlag → den setzen; sonst getippten Freitext bewusst anlegen.
          e.preventDefault();
          if (aktivIdx >= 0 && items[aktivIdx]) { waehleZeile(items[aktivIdx]); return; }
          bestaetige();
          return;
        }
        else return;
        items.forEach((li, i) => li.classList.toggle('refm-aktiv', i === aktivIdx));
      };
      // Verlassen ohne Bestätigung (Chip-Input, Zusatz 2): NICHTS anlegen. Neu getippter, unbestätigter Freitext ohne
      // ref wird verworfen; ein unveränderter Bestands-Name (nur fokussiert/verlassen, nicht getippt) bleibt erhalten.
      eingabe.onblur = () => { setTimeout(() => {
        if (eingabe.isConnected === false) return;
        if (schmutzig && !refFeld.value) { eingabe.value = ''; }
        verbergen(); zustand(); melden();
      }, 150); };
      // „Übernehmen"-Haken: den getippten Namen bestätigen.
      if (uebernehmenBtn) beimLoslassenAusfuehren(uebernehmenBtn, bestaetige);
      zustand();   // Anfangszustand: geladener Name = „gesetzt" (Haken aus); leeres Feld = nichts.
    };
    // Gerätetest v76 (F3): ↑ in der ERSTEN und ↓ in der LETZTEN Zeile taten nichts, sahen aber
    // bedienbar aus — die Handler unten prüfen auf einen Nachbarn und brechen sonst still ab.
    // Der Zustand steht jetzt AM KNOPF statt nur im Handler. Die Ränder wandern: nach jedem
    // Verschieben, Entfernen und Hinzufügen neu setzen — deshalb eine Funktion, kein Einmal-Lauf.
    const raenderPflegen = () => {
      const zeilen = box.querySelectorAll('[data-refm-zeile]');
      zeilen.forEach((z, i) => {
        const h = z.querySelector('[data-refm-hoch]');
        const r = z.querySelector('[data-refm-runter]');
        const obenAus = (i === 0), untenAus = (i === zeilen.length - 1);
        if (h) { h.disabled = obenAus; h.setAttribute('aria-disabled', obenAus ? 'true' : 'false'); }
        if (r) { r.disabled = untenAus; r.setAttribute('aria-disabled', untenAus ? 'true' : 'false'); }
      });
    };
    const zeileVerdrahten = (z) => {
      comboVerdrahten(z);
      /* U2-ADR-104 (N1) — Rückfrage vor dem Entfernen einer BEFÜLLTEN Zeile. Eine LEERE Zeile geht
         weiterhin ohne Dialog: die Bürgerin hat gerade „+ Person" gedrückt und will sie wieder los —
         dort etwas zu fragen wäre Über-Fragung, kein Schutz. Gemessen am 26.07.: dieser Weg löschte
         auch befüllte Zeilen ohne einen Ton, während `data-person-entfernen` fragte. */
      const weg = z.querySelector('[data-refm-weg]');
      if (weg) weg.onclick = () => {
        const entfernen = () => { if (z.remove) z.remove(); raenderPflegen(); melden(); };
        const sel = z.querySelector('[data-edit-refm-ref]');
        const ov  = z.querySelector('[data-edit-refm-override]');
        const name = (ov && ov.value ? String(ov.value).trim() : '')
          || (sel && sel.selectedIndex > 0 && sel.options[sel.selectedIndex] ? String(sel.options[sel.selectedIndex].text).trim() : '');
        if (!name) return entfernen();                       // leere Zeile — kein Datenverlust
        rueckfrageUnumkehrbar({
          titel: STRINGS.eintragEntfernenTitel,
          koerperHTML: textElement('p', '', STRINGS.listenWertEntfernenFrage.replace('{name}', () => name)),
          bestaetigenLabel: STRINGS.btnEntfernen,
          onBestaetigen: (schliessen) => { entfernen(); if (typeof schliessen === 'function') schliessen(); },
        });
      };
      const hoch = z.querySelector('[data-refm-hoch]');
      if (hoch) hoch.onclick = () => { const p = z.previousElementSibling; if (p && p.hasAttribute && p.hasAttribute('data-refm-zeile')) box.insertBefore(z, p); raenderPflegen(); melden(); };
      const runter = z.querySelector('[data-refm-runter]');
      if (runter) runter.onclick = () => { const n = z.nextElementSibling; if (n && n.hasAttribute && n.hasAttribute('data-refm-zeile')) box.insertBefore(n, z); raenderPflegen(); melden(); };
    };
    box.querySelectorAll('[data-refm-zeile]').forEach(zeileVerdrahten);
    raenderPflegen();   // Anfangszustand — sonst sähe die frisch gerenderte Liste wieder bedienbar aus.
    const add = box.querySelector('[data-refm-add]');
    if (add) add.onclick = () => {
      const tmp = document.createElement('div');
      tmp.innerHTML = _refmZeileHTML(feld, { ref: '', override: '' });
      const neu = tmp.firstElementChild;
      if (!neu) return;
      box.insertBefore(neu, add);
      zeileVerdrahten(neu);
      raenderPflegen();   // neue letzte Zeile: ihr ↓ aus, das ↓ der bisher letzten wieder an
      melden();
      // Fokus aufs Namensfeld — OHNE Auto-Scroll (UX-Spec: „kein Sprung ... bleibt am Widget"). Die neue
      // Zeile sitzt direkt am „+ Person"-Knopf, ist also schon im Blick; preventScroll hält die Position.
      const s = neu.querySelector('[data-edit-refm-override]');
      if (s && s.focus) { try { s.focus({ preventScroll: true }); } catch (_) { s.focus(); } }
    };
  });
}
// Speichern im Fenster: ein getippter, noch nicht bestätigter Text einer Chip-Eingabe wird wie mit Enter oder ✓ zum Chip,
// bevor der Speicherweg die Chips aus dem DOM liest (derselbe Weg, bestaetige in _chipFelderVerdrahten).
function chipEingabenUebernehmen(container) {
  if (!container || !container.querySelectorAll) return;
  container.querySelectorAll('[data-chip-eingabe]').forEach((eingabe) => {
    if (typeof eingabe._chipBestaetigen === 'function' && String(eingabe.value || '').trim()) eingabe._chipBestaetigen();
  });
}
/* The end of the opening tag of a chip field or an entry list, after its last value: further attributes, and the place of the details that the template declares
   for the field. _detailsDefsAt reads their definitions back from there. */
function _chipFieldEnd(more, feld, sektorId) {
  return '"' + more + (Array.isArray(feld.chipAngaben) && feld.chipAngaben.length && sektorId
    ? ' data-chip-angaben-sektor="' + escapeAttr(sektorId) + '" data-chip-angaben-feld="' + escapeAttr(feld.id) + '"' : '') + '>';
}
function _detailsDefsAt(feldEl) {
  return chipAngabenDef(feldEl.getAttribute('data-chip-angaben-sektor'), feldEl.getAttribute('data-chip-angaben-feld'));
}
/* Die Unterangaben (02.12.2026): der Knopf wird zu einer Zeile mit je einer Eingabe aus dem Template (Datum als Text; eine Auswahl als
   Pillen wie die Mehrfachauswahl, `feld-mehrfach-pill`, Einfachwahl ohne Vorauswahl, ein zweiter Klick auf die gewählte hebt die Wahl auf).
   Der Haken und Enter übernehmen, Escape nimmt nichts. Eine leere Wahl nimmt die Angabe weg; dann gilt im Export die Vorgabe des Moduls.
   One way for the chip and for the row of an entry list: `redraw(element, chip)` draws the entry anew, `report()` tells the save path. */
function _wireChipDetails(span, defs, redraw, report) {
  const button = () => span.querySelector('[data-chip-angaben-knopf]');
  const knopf = button();
  if (!knopf || !defs.length) return;
  knopf.onclick = () => {
    const alt = chipDaten(span) || {};
    const zeile = document.createElement('span');
    zeile.className = 'chip-angaben-feld';
    const eingaben = {};
    for (const a of defs) {
      const beschriftung = document.createElement('label');
      const t = document.createElement('span');
      t.textContent = String(anzeigeName(a.label, STRINGS.anzeigeSammelFeld));
      let feld;
      let anzeige = null;
      let pillenZeigen = () => {};
      if (a.typ === 'auswahl') {
        // Der Wert liegt in einem verborgenen Eingabeelement; die Pillen setzen ihn und zeigen ihn an (aria-pressed).
        feld = document.createElement('input');
        feld.type = 'hidden';
        anzeige = document.createElement('span');
        anzeige.className = 'feld-mehrfach';
        anzeige.setAttribute('role', 'group');
        anzeige.setAttribute('aria-label', String(anzeigeName(a.label, STRINGS.anzeigeSammelFeld)));
        const pillen = [];
        pillenZeigen = () => {
          for (const pille of pillen) {
            const an = pille.value === feld.value;
            pille.className = an ? 'feld-mehrfach-pill aktiv' : 'feld-mehrfach-pill';
            pille.setAttribute('aria-pressed', an ? 'true' : 'false');
          }
        };
        for (const o of (Array.isArray(a.optionen) ? a.optionen : [])) {
          const pille = document.createElement('button');
          pille.type = 'button';
          pille.value = o.wert;
          pille.textContent = String(anzeigeName(o.label, STRINGS.anzeigeSammelFeld));
          pille.setAttribute('data-chip-angabe-wahl', a.id);
          pille.onclick = () => { feld.value = (feld.value === o.wert) ? '' : o.wert; pillenZeigen(); };
          pillen.push(pille);
          anzeige.appendChild(pille);
        }
      } else if (_chipAngabeIstVerweis(a)) {
        // Verweis auf die Mappe (17.12.2026): dieselbe Wahl wie am Verweisfeld, vorhandene Einträge und „Hinzufügen“. Was hochgeladen
        // wird, bleibt ein Eintrag der Person; erst „Übernehmen“ setzt den Verweis am Chip.
        feld = document.createElement('select');
        const hoch = _chipVerweisAuswahlFuellen(feld);
        const wahlFeld = feld;
        wahlFeld.onchange = () => {
          if (wahlFeld.value !== '__upload__') return;
          wahlFeld.value = '';
          flowMappeUpload(null, (neuId) => {
            const e = mappeEintrag(neuId);
            if (!e) return;
            wahlFeld.insertBefore(_chipVerweisOption(neuId, String(e.beschriftung || e.dateiname || neuId)), hoch);
            wahlFeld.value = neuId;
          });
        };
      } else {
        feld = document.createElement('input');
        feld.type = 'text';
        if (a.typ === 'datum') feld.setAttribute('inputmode', 'numeric');
        else feld.setAttribute('maxlength', String(CHIP_ANGABE_TEXT_MAX));
        feld.setAttribute('autocomplete', 'off');
        if (a.beispiel) feld.setAttribute('placeholder', String(a.beispiel));
      }
      feld.value = _chipAngabeIstVerweis(a) ? ((_chipVerweis(alt, a.id) || {}).ref || '') : _chipFeldText(alt, a.id);
      feld.setAttribute('data-chip-angabe', a.id);
      eingaben[a.id] = feld;
      pillenZeigen();
      if (anzeige) { anzeige.appendChild(feld); beschriftung.append(t, anzeige); } else beschriftung.append(t, feld);
      zeile.appendChild(beschriftung);
    }
    let fertig = false;
    const schliessen = (uebernehmen) => {
      if (fertig) return;
      fertig = true;
      const werte = {};
      for (const id of Object.keys(eingaben)) werte[id] = eingaben[id].value;
      const now = chipDaten(span) || {};   // read again: in a list the fields of the row can change while the details are open
      redraw(span, uebernehmen ? chipMitUnterangaben(now, defs, werte) : now);
      const next = button();
      if (next) next.focus();   // the keyboard stays at the entry
      if (uebernehmen) report();
    };
    const haken = document.createElement('button');
    haken.type = 'button';
    haken.className = 'btn-mini chip-uebernehmen';
    haken.setAttribute('data-chip-angaben-uebernehmen', '');
    haken.setAttribute('aria-label', STRINGS.chipUebernehmen);
    haken.textContent = STRINGS.chipUebernehmen;
    haken.onclick = () => schliessen(true);
    zeile.appendChild(haken);
    zeile.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); schliessen(true); }
      else if (e.key === 'Escape') { e.preventDefault(); schliessen(false); }
    };
    knopf.replaceWith(zeile);
    const erstes = eingaben[defs[0].id];
    const ziel = (erstes && erstes.type === 'hidden') ? zeile.querySelector('[data-chip-angabe-wahl]') : erstes;
    if (ziel) ziel.focus();
  };
}
// Chip-Mechanik-Verdrahtung (E1 Option C, Chip-Mechanik 13.07.): geteilte Bestätigungs-
// Logik mit dem Personen-Widget (Tippen legt nie an, nur Enter/Übernehmen-Haken bestätigt), aber
// eigene Container-Form (eine Chip-Wolke aus einem Eingabefeld statt Zeilen mit Auf/Ab/Weg). Neue
// Chips werden direkt ins DOM gehängt — KEIN renderContent (kein Sprung, UX-Spec).
// bearbeitungSpeichern liest die bestätigten Chips aus dem DOM (data-chip je .chip-Element), nie aus
// dem Eingabefeld — unbestätigter Text erreicht den Speicherpfad nie.
/* Einträge einer Art als Liste (entryListHTML): jede Zeile schreibt ihre Änderung in ihren Chip (data-chip) und meldet sie wie die
   Chip-Wolke über ein bubbelndes 'change' am Feld; die neue Zeile legt erst mit „Speichern“ an, „Abbrechen“ verwirft. Kein renderContent. */
function _wireEntryList(feldEl) {
  const kind = _ENTRY_KIND_LIST[Number(feldEl.getAttribute('data-entry-list'))];
  const sys = feldEl.getAttribute('data-codeliste');
  const liste = feldEl.querySelector('.med-eintraege');
  const neuZeile = feldEl.querySelector('[data-med-neu-zeile]');
  const hinzu = feldEl.querySelector('[data-med-hinzufuegen]');
  if (!kind || !liste || !neuZeile) return;
  const melden = () => { try { feldEl.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {} };
  const defs = _detailsDefsAt(feldEl);
  const redraw = (zeile, chip) => {
    zeile.innerHTML = _entryInnerHTML(kind, chip, defs);
    wertDatenSetzen(zeile, 'data-chip', JSON.stringify(chip));
    feldWerteAusAttributenLoesen(zeile);
    zeileVerdrahten(zeile);
  };
  const zeileVerdrahten = (zeile) => {
    _wireChipDetails(zeile, defs, redraw, melden);
    zeile.querySelectorAll('[data-med-feld]').forEach((inp) => {
      inp.addEventListener('change', (ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();   // gemeldet wird einmal, mit dem geänderten Chip
        const vorher = chipDaten(zeile);
        const nachher = entryChanged(vorher, inp.getAttribute('data-med-feld'), inp.value);
        if (inp.getAttribute('data-med-feld') === 'name' && !String(inp.value || '').trim()) inp.value = _entryRowValue(nachher, 'name');
        wertDatenSetzen(zeile, 'data-chip', JSON.stringify(nachher));
        melden();
      });
    });
    const weg = zeile.querySelector('[data-chip-weg]');
    if (weg) weg.onclick = () => {
      const eltern = zeile.parentNode, nachbar = zeile.nextSibling;
      if (zeile.remove) zeile.remove();
      melden();
      try {
        ui.toast(STRINGS.chipWegGemeldet, null, { label: STRINGS.chipWegRueckgaengig, handler: () => {
          if (eltern && !liste.contains(zeile)) { eltern.insertBefore(zeile, nachbar && nachbar.parentNode === eltern ? nachbar : null); melden(); }
        } });
      } catch (_) {}
    };
  };
  liste.querySelectorAll('.med-eintrag').forEach(zeileVerdrahten);
  const neuFelder = () => {
    const w = {};
    neuZeile.querySelectorAll('[data-med-neu]').forEach((inp) => { w[inp.getAttribute('data-med-neu')] = inp.value; });
    return w;
  };
  const neuLeeren = () => { neuZeile.querySelectorAll('[data-med-neu]').forEach((inp) => { inp.value = ''; }); };
  const neuSchliessen = () => {
    neuLeeren();
    if (liste.querySelector('.med-eintrag')) { neuZeile.hidden = true; if (hinzu) { hinzu.hidden = false; try { hinzu.focus(); } catch (_) {} } }
  };
  if (hinzu) hinzu.onclick = () => {
    neuZeile.hidden = false;
    hinzu.hidden = true;
    const erstes = neuZeile.querySelector('[data-med-neu="name"]');
    if (erstes) { try { erstes.focus(); } catch (_) {} }
  };
  neuZeile.querySelectorAll('[data-med-neu]').forEach((inp) => {
    // Die neue Zeile ist kein Wert, bis „Speichern“: ihre Eingaben melden nichts an den Speicherpfad.
    inp.addEventListener('change', (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); });
    inp.addEventListener('input', (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); });
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); const s = neuZeile.querySelector('[data-med-neu-speichern]'); if (s) s.click(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); neuSchliessen(); }
    });
  });
  const speichern = neuZeile.querySelector('[data-med-neu-speichern]');
  if (speichern) speichern.onclick = () => {
    const chip = entryFromRow(sys, neuFelder());
    if (!chip) { const n = neuZeile.querySelector('[data-med-neu="name"]'); if (n) { try { n.focus(); } catch (_) {} } return; }
    const zeile = document.createElement('div');
    zeile.className = 'chip med-eintrag';
    redraw(zeile, chip);
    liste.appendChild(zeile);
    melden();
    neuSchliessen();
    stillGesichertMelden(STRINGS[kind.texts.saved]);
  };
  const abbrechen = neuZeile.querySelector('[data-med-neu-abbrechen]');
  if (abbrechen) abbrechen.onclick = neuSchliessen;
}
function _chipFelderVerdrahten(container) {
  if (!container || !container.querySelectorAll) return;
  container.querySelectorAll('[data-chip-liste]').forEach(feldEl => {
    if (feldEl.hasAttribute('data-entry-list')) { _wireEntryList(feldEl); return; }
    const sys = feldEl.getAttribute('data-codeliste');
    const liste = feldEl.querySelector('.chip-liste');
    const eingabe = feldEl.querySelector('[data-chip-eingabe]');
    const uebernehmenBtn = feldEl.querySelector('[data-chip-uebernehmen]');
    if (!liste || !eingabe) return;
    const weiterBtn = feldEl.querySelector('[data-chip-weitere]');
    if (weiterBtn) weiterBtn.onclick = () => {
      const zeile = eingabe.closest ? eingabe.closest('.chip-eingabe-zeile') : null;
      if (zeile) zeile.hidden = false;
      weiterBtn.hidden = true;
      try { eingabe.focus(); } catch (_) {}
    };
    const entryKind = feldEl.hasAttribute('data-chip-mit-dosis') ? _ENTRY_KIND_LIST[Number(feldEl.getAttribute('data-chip-mit-dosis'))] : null;
    const angabenDefs = _detailsDefsAt(feldEl);
    const chipInnerHTML = (chip) => {
      return codeChipInhaltHTML(liesCodeListe(sys), chip, angabenDefs) + (entryKind ? entryAmountButtonHTML(chip, entryKind) : '') +
        (angabenDefs.length ? chipAngabenKnopfHTML(chip, angabenDefs) : '') +
        '<button type="button" class="chip-weg" data-chip-weg aria-label="' + escapeHTML(STRINGS.chipWeg) + '">' + escapeHTML(uiGlyph('close')) + '</button>';
    };
    // Der eine Weg, einen Chip neu zu zeichnen (Anlegen, Dosis, Unterangaben): Daten am Element, Inhalt, Wegknopf.
    const chipZeichnen = (span, chip) => {
      wertDatenSetzen(span, 'data-chip', JSON.stringify(chip));   // der Inhalt liegt nicht im Attribut (s. feldWerteAusAttributenLoesen)
      span.innerHTML = chipInnerHTML(chip);
      wegKnopfVerdrahten(span);
    };
    const dedupVorhanden = (text) => {
      const key = text.trim().toLowerCase();
      return Array.prototype.some.call(liste.querySelectorAll('[data-chip]'), (el) => {
        const d = chipDaten(el);
        return !!d && String(d.text || '').trim().toLowerCase() === key;
      });
    };
    // Speicherpfad-Gate meldet sich über ein bubbelndes 'change' auf dem Feld-Container — dieselbe
    // Konvention wie das Personen-Widget (_refMehrfachVerdrahten/melden). Ohne diese Meldung bleibt
    // ein bestätigter/entfernter Chip im DOM sichtbar, aber `data` erfährt erst beim nächsten
    // Navigations-Fold davon (Befund 14.07.: „Woraus herausgeben?" sah frisch angelegte Chips nicht).
    const melden = () => { try { feldEl.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {} };
    const wegKnopfVerdrahten = (span) => {
      const weg = span.querySelector('[data-chip-weg]');
      /* Befund A4 (11.11.2026): das × löschte sofort, ohne Rückfrage und ohne Weg zurück. Jetzt nennt ein Hinweis das Entfernen und bietet
         „Rückgängig“ an; der Chip kommt an seinen Platz zurück. */
      if (weg) weg.onclick = () => {
        const eltern = span.parentNode, nachbar = span.nextSibling;
        if (span.remove) span.remove();
        melden();
        try {
          ui.toast(STRINGS.chipWegGemeldet, null, { label: STRINGS.chipWegRueckgaengig, handler: () => {
            if (eltern && !liste.contains(span)) { eltern.insertBefore(span, nachbar && nachbar.parentNode === eltern ? nachbar : null); wegKnopfVerdrahten(span); melden(); }
          } });
        } catch (_) {}
      };
      dosisKnopfVerdrahten(span);
      angabenKnopfVerdrahten(span);
    };
    const angabenKnopfVerdrahten = (span) => _wireChipDetails(span, angabenDefs, chipZeichnen, melden);
    // Der Knopf wird zum Eingabefeld, danach steht der Chip neu da. Enter und Verlassen übernehmen, Escape nimmt nichts.
    const dosisKnopfVerdrahten = (span) => {
      const knopf = span.querySelector('[data-chip-dosis]');
      if (!knopf) return;
      knopf.onclick = () => {
        const feld = document.createElement('input');
        feld.type = 'text';
        feld.className = 'chip-dosis-eingabe';
        feld.setAttribute('data-chip-dosis-eingabe', '');
        feld.setAttribute('autocomplete', 'off');
        feld.value = (chipDaten(span) || {})[entryKind.amount] || '';
        let fertig = false;
        const schliessen = (uebernehmen) => {
          if (fertig) return;
          fertig = true;
          const alt = chipDaten(span);
          const chip = uebernehmen ? entryWithAmount(alt, feld.value, entryKind) : alt;
          chipZeichnen(span, chip);
          if (uebernehmen) melden();
        };
        feld.onkeydown = (e) => {
          if (e.key === 'Enter') { e.preventDefault(); schliessen(true); }
          else if (e.key === 'Escape') { e.preventDefault(); schliessen(false); }
        };
        feld.onblur = () => schliessen(true);
        // Die Beschriftung bleibt stehen, auch wenn das Feld gefüllt ist. Ein Klick auf sie nimmt dem Feld den Fokus nicht.
        const zeile = document.createElement('label');
        zeile.className = 'chip-dosis-feld';
        zeile.onmousedown = (e) => { if (e.target !== feld) e.preventDefault(); };
        const beschriftung = document.createElement('span');
        beschriftung.textContent = entryDetailText(entryKind.amount);
        feld.placeholder = entryDetailText(entryKind.amount, 'hint');
        zeile.append(beschriftung, feld);
        knopf.replaceWith(zeile);
        feld.focus();
      };
    };
    liste.querySelectorAll('.chip').forEach(wegKnopfVerdrahten);
    const chipHinzufuegen = (chip) => {
      if (dedupVorhanden(chip.text)) return;
      const span = document.createElement('span');
      span.className = 'chip';
      chipZeichnen(span, chip);
      liste.appendChild(span);
      melden();
    };
    const zustand = () => {
      const hat = String(eingabe.value || '').trim().length > 0;
      if (uebernehmenBtn) uebernehmenBtn.hidden = !hat;
    };
    // Bewusste Bestätigung (Chip-Input): Enter oder Übernehmen-Haken erzeugt EINEN Chip aus dem
    // aktuellen Eingabewert. Kein Splitten am Komma — das Komma ist im Chip-Text ein gewöhnliches
    // Zeichen (Chip-Mechanik: „Allergie gegen Penicillin, Hasel" wird EIN Chip).
    const bestaetige = () => {
      const chip = chipAusEingabe(sys, eingabe.value);
      eingabe.value = '';
      zustand();
      if (!chip) return;
      chipHinzufuegen(chip);
      try { ui.toast(STRINGS.chipUebernommen.replace('%s', chip.text), 'ok'); } catch (_) {}
    };
    eingabe._chipBestaetigen = bestaetige;   // derselbe Weg für Speichern im Fenster (chipEingabenUebernehmen)
    eingabe.oninput = zustand;
    eingabe.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); bestaetige(); } };
    // Verlassen ohne Bestätigung: nichts anlegen und nichts verwerfen. Der getippte Text bleibt in der Eingabe stehen, wohin der
    // Fokus auch fällt (manche Browser geben einem angeklickten Knopf keinen Fokus); Enter, das Häkchen oder der Hauptknopf
    // eines Fensters (chipEingabenUebernehmen) machen ihn zum Chip.
    eingabe.onblur = zustand;
    if (uebernehmenBtn) beimLoslassenAusfuehren(uebernehmenBtn, bestaetige);
    zustand();
  });
}
/* U2-ADR-104 (N1) — RÜCKFRAGE vor dem Entfernen. Bis 26.07.2026 löschte dieser Weg in EINEM Klick,
   ohne Dialog und ohne Undo (am DOM belegt: zwei Zeilen → ein Klick → eine Zeile), während
   `data-person-entfernen` im selben Bereich sehr wohl fragte — dieselbe zerstörende Handlung, zwei
   Regeln. Der Datenmodell-Block legt vier neue Listen an und hätte die Fläche vervierfacht.
   Form bewusst identisch zum Personen-Dialog: derselbe `ui.modal`-Aufbau, dasselbe Primär-Label.
   Der Text nennt den Eintrag, damit die Bürgerin sieht, WAS verschwindet — eine Rückfrage ohne
   Gegenstand ist ein Klick mehr, kein Schutz. */
function flowListenEintragEntfernen(sektorId, feld, index) {
  const liste = _listeOder(sektorId, feld.id);
  const eintrag = liste[index];
  if (!eintrag) return;
  let was = '';
  try { was = listenEintragZusammenfassung(feld, eintrag) || ''; } catch (_) { was = ''; }
  // U2-ADR-523 Nr. 5: hängen Fragen am Eintrag, fragt der Dialog, ob sie mitgehen (Haken gesetzt). Ohne Haken bleiben sie als verwaist sichtbar.
  const _fragenAmEintrag = (eintrag.id && typeof fragenZuEintrag === 'function') ? fragenZuEintrag(sektorId, feld.id, eintrag.id) : [];
  const _fragenHaken = _fragenAmEintrag.length
    ? '<label class="feld-fragen-mit"><input type="checkbox" data-fragen-mit-entfernen checked> '
      + escapeHTML(STRINGS.fragenMitEntfernen.replace('{n}', () => String(_fragenAmEintrag.length))) + '</label>'
    : '';
  rueckfrageUnumkehrbar({
    titel: STRINGS.eintragEntfernenTitel,
    koerperHTML: textElement('p', '', was ? STRINGS.eintragEntfernenFrageName.replace('{name}', () => was) : STRINGS.eintragEntfernenFrage) + _fragenHaken,
    bestaetigenLabel: STRINGS.btnEntfernen,
    onBestaetigen: (schliessen) => {
      const _box = _fragenAmEintrag.length && document.getElementById('modal-inhalt');
      const _haken = _box && _box.querySelector('[data-fragen-mit-entfernen]');
      if (_haken && _haken.checked) _fragenAmEintrag.forEach((f) => frageEntfernen(f.id));
      listenEintragEntfernen(sektorId, feld.id, index);
      if (typeof schliessen === 'function') schliessen();
      renderContent();
    },
  });
}

// Reines Mapping: aus einem Sub-Werte-Objekt das geprüfte Eintrag-Objekt bauen. Sektor-frei
// testbar, ohne DOM. Leere Sub-Werte werden weggelassen (nicht als '' gespeichert).
function liesEintragAusWerten(feld, werte) {
  const eintrag = {};
  if (!werte || typeof werte !== 'object') return eintrag;
  for (const uf of (feld.unterFelder || [])) {
    const w = werte[uf.id];
    if (uf.typ === 'ref') {
      const ref = (w && typeof w === 'object' && w.ref) ? String(w.ref) : '';
      const ov  = (w && typeof w === 'object' && typeof w.override === 'string') ? w.override : '';
      if (ref === '__neu__') continue;            // Inline-Anlage-Flow läuft separat
      if (ref || ov) eintrag[uf.id] = { ref, override: ov };
    } else if (uf.typ === 'checkbox') {
      // IMMER zuweisen (true ODER false) — anders als bei text/ref ist „Abwesenheit ist die Norm"
      // hier eine Eigenschaft des GESPEICHERTEN Personen-Objekts (personHinzufuegen/
      // personAktualisieren entscheiden das), nicht dieses Zwischenergebnisses. Bug (13.08.2026,
      // beim Bau gefunden): würde `false` hier weggelassen, sähe `personAktualisieren` den
      // Schlüssel nie als „im Patch vorhanden" und könnte eine Markierung nie zurücknehmen —
      // der DOM-Rundweg braucht das explizite `false`, ein Direktaufruf mit `{}` bleibt leer.
      eintrag[uf.id] = (w === true);
    } else if (uf.typ === 'mehrfachauswahl') {
      // Abwesenheit ist die Norm (wie bei ref/text): leere Auswahl bekommt keinen Schlüssel,
      // nicht ein leeres Array — konsistent mit dem Bulk-Muster in bearbeitungSpeichern und
      // _wizardAktuellerWert, die beide dieselbe Regel für dieselben Felder anwenden.
      if (Array.isArray(w) && w.length) eintrag[uf.id] = w;
    } else if (w != null && w !== '') {
      // F7 Zug1: IBAN lebt NUR als Listen-Unterfeld (konten.iban) — die Normalisierung, die für
      // Telefon/E-Mail im Sektor-Pfad in _faltContainer sitzt, sitzt hier für denselben Zweck.
      eintrag[uf.id] = (typeof w === 'string') ? _feldWertNormalisiert(uf.eingabeTyp, w) : w;
    }
  }
  return eintrag;
}

// Browser-Brücke: liest Sub-Werte aus den data-edit-Inputs im Modal-DOM und ruft das reine
// Mapping liesEintragAusWerten. Im headless Test wird die reine Funktion direkt geprüft.
// U2-ADR-065: die Personen-Zeilen eines refMehrfach-Felds aus dem DOM sammeln (Container beliebig —
// Sektor-Content ODER Eintrags-Modal). Reihenfolge = DOM-Reihenfolge; leere Zeilen fallen raus.
//
// Overwrite-Fix (20.07.2026): Ein einziger Tastendruck in eine bereits bestätigte Zeile löschte
// bislang die Referenz im In-Memory-Modell, weil hier blind der rohe, gerade veränderte Feldinhalt
// gelesen wurde — ohne jede fremde Aktion, ohne Re-Render an anderer Stelle. `data-refm-bestaetigt`
// (geschrieben von zustand()/waehle() in _refMehrfachVerdrahten, initialisiert von _refmZeileHTML)
// ist jetzt der Wahrheits-Schalter: bestätigt → wie bisher der Live-Feldinhalt; unbestätigt (mitten
// im Tippen, noch nicht per Enter/Übernehmen/Auswahl bestätigt) → der zuletzt bestätigte Fallback
// (`data-refm-bestand-ref`/`-override`). Wer diese Box künftig liest oder schreibt, muss diese
// Kopplung kennen — sonst kehrt derselbe Fehler unter anderem Namen zurück.
function _refmSammeln(container, fid) {
  const box = container && container.querySelector && container.querySelector('[data-refm="' + fid + '"]');
  if (!box) return [];
  const out = [];
  box.querySelectorAll('[data-refm-zeile]').forEach(z => {
    const sel = z.querySelector('[data-edit-refm]');
    const ov  = z.querySelector('[data-edit-refm-override]');
    const bestaetigt = !!(sel && sel.dataset.refmBestaetigt === '1');
    const ref = bestaetigt
      ? ((sel && sel.value && sel.value !== '__neu__') ? sel.value : '')
      : ((sel && sel.dataset.refmBestandRef) || '');
    const override = bestaetigt
      ? ((ov && ov.value) || '')
      : ((sel && wertDaten(sel, 'data-refm-bestand-override')) || '');
    if (ref || (override && override.trim())) out.push({ ref, override });
  });
  return out;
}

// U2-ADR-065-Nachlauf (Bug 1): eine refMehrfach-Werteliste beim SPEICHERN ins Register auflösen.
// Jede Zeile bekommt eine Register-ref: bereits gewählte ref bleibt; sonst wird der getippte Name
// über personFindenOderAnlegen zu einer (dedup-ten) Register-Person, override entfällt. Freitext-only
// gibt es damit nicht mehr. NUR an den Schreib-Stellen aufrufen — NICHT im reaktiven werteAusDOM-Leser
// (der feuert bei jedem Tastendruck und darf keine Personen anlegen).
function _refmInsRegister(arr) {
  // U2-ADR-065-Zusatz (09.07.): KEINE stille Anlage mehr. Eine ref-Zeile bleibt (override verworfen, die ref ist
  // maßgeblich); ein Freitext-Override ohne ref bleibt als Override erhalten und wird NICHT zur Register-Person —
  // die Anlage passiert ausschließlich per Tap auf die „… anlegen"-Zeile in der Vorschlagsliste (setzt dort die ref).
  // So verschmutzen vertippte/abgebrochene Fragmente das Register nicht (Datenintegrität); Bestands-Overrides bleiben.
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const e of arr) {
    if (!e) continue;
    if (e.ref) { out.push({ ref: e.ref, override: '' }); continue; }
    const nm = (typeof e.override === 'string') ? e.override.trim() : '';
    if (nm) out.push({ ref: '', override: nm });
  }
  return out;
}
function liesEintragAusDOM(modalEl, feld) {
  if (!modalEl || !modalEl.querySelector) return {};
  // Drittes Argument: der Attribut-Namensraum ('' im Dialog, 'eintrag-' im ersten Eintrag einer leeren Liste, U2-ADR-Hinzufügen 08.10.2026).
  const ns = arguments[2] || '';
  const werte = {};
  for (const uf of (feld.unterFelder || [])) {
    // U2-ADR-064: ausgeblendete conditional-Zeilen werden NICHT gesammelt — ein nicht
    // zutreffendes Feld (z. B. „beurkundende Stelle" bei privatschriftlicher Form) hinterlässt
    // keinen Wert. Nur bei Listen mit sichtbarWenn relevant; Listen ohne Bedingung unverändert.
    const zeile = modalEl.querySelector('[data-sub-zeile="' + uf.id + '"]');
    if (zeile && zeile.hidden) continue;
    if (uf.typ === 'ref') {
      const sel = modalEl.querySelector('[data-' + ns + 'edit-ref="' + uf.id + '"]');
      const ov  = modalEl.querySelector('[data-' + ns + 'edit-override="' + uf.id + '"]');
      werte[uf.id] = { ref: (sel && sel.value) || '', override: (ov && ov.value) || '' };
    } else if (uf.typ === 'refMehrfach') {
      werte[uf.id] = _ROW_REFERENCE_KINDS.includes(uf.entitaet)
        ? _refmCheckSammeln(modalEl, uf.id)                          // U2-ADR-074: Ankreuz-Liste → [{ref}]
        : _refmInsRegister(_refmSammeln(modalEl, uf.id));           // Bug 1: getippte Namen → Register-Personen
    } else if (uf.typ === 'checkbox') {
      const inp = modalEl.querySelector('[data-' + ns + 'edit="' + uf.id + '"]');
      werte[uf.id] = !!(inp && inp.checked);
    } else if (uf.typ === 'mehrfachauswahl') {
      // Zwei unabhängige Sitzungen fanden denselben Bug parallel (27.08.2026, vor dem
      // navrahmen→u2-kanon-Merge) — dieser Zweig fehlte komplett, `mehrfachauswahl` fiel in
      // den `data-edit`-Fallback unten, fand dort nichts, Auswahl ging beim Speichern verloren.
      // Fassung nach dem Merge: navrahmens Pillen-Umbau (commit f333f8b) ersetzte die
      // Checkbox-Zeilen durch `aria-pressed`-Knöpfe — `cb.checked` (die andere unabhängige
      // Fassung) liest an diesen Elementen nichts, `aria-pressed` ist die einzige Quelle, die
      // zur tatsächlich gebauten UI passt. Derselbe Sammel-Anker/dieselbe aria-pressed-Quelle
      // wie in bearbeitungSpeichern Abschnitt „d" und _wizardAktuellerWert — s. Kommentar dort.
      const werteMulti = [];
      modalEl.querySelectorAll('[data-' + ns + 'edit-multi="' + uf.id + '"]').forEach(cb => {
        if (cb.getAttribute('aria-pressed') === 'true') werteMulti.push(cb.value);
      });
      // Keine Pille gewählt → Schlüssel bleibt unbesetzt (wie liesEintragAusWerten es für
      // jeden leeren Sub-Wert erwartet, `w != null && w !== ''`) statt eines expliziten `[]` —
      // dieselbe „Abwesenheit ist die Norm"-Konvention wie bei ref/text, nicht die abweichende
      // Lösch-Konvention aus bearbeitungSpeichern Abschnitt „d" (die dort einen VORHANDENEN
      // Schlüssel aktiv entfernt, hier gibt es noch keinen).
      if (werteMulti.length) werte[uf.id] = werteMulti;
    } else {
      const inp = modalEl.querySelector('[data-' + ns + 'edit="' + uf.id + '"]');
      werte[uf.id] = inp ? (inp.value || '') : '';
    }
  }
  return liesEintragAusWerten(feld, werte);
}

// Inline-Anlage einer neuen Person/Institution aus dem Ref-Picker heraus. Öffnet ein
// schmales Modal mit den Pflichtfeldern, ruft personHinzufuegen/institutionHinzufuegen
// und gibt die neue ID an den Aufrufer zurück. UI-Brücke; Daten-Schicht ist testbar.
// `onAbbruch` (optional, institution only): runs after the window closed without creating anything. ui.modal calls onAbbrechen BEFORE
// closing; a dialog opened there would be closed at once, hence the delay.
function flowRefNeueEntitaet(refFeld, onAnlegen, onAbbruch) {
  const entitaet = refFeld.entitaet || 'person';
  const onAbbrechen = typeof onAbbruch === 'function' ? () => { setTimeout(onAbbruch, 0); } : undefined;
  // E2 D3: Institutionen bekommen die volle Eingabemaske (name/art/tel/adresse/email/anmerkung) —
  // vier der sieben Register-Felder hatten bis dahin keinen Eingabepfad. `art` entfällt, wenn der
  // Ref-Kontext sie schon vorgibt (z. B. pflegedienst_kontakt). Personen bleiben beim schmalen
  // Namensfeld — das volle Personen-Formular lebt weiterhin in „Meine Menschen" (Bereich 2).
  if (entitaet === 'institution') {
    const institutionFeld = _institutionFelder(refFeld.art);
    const koerperHTML = listenEintragInputsHTML(institutionFeld, {});
    ui.modal({
      titel: STRINGS.refNeueInstitutionTitel,
      koerperHTML,
      primaerLabel: STRINGS.btnSpeichern,
      onAbbrechen,
      onPrimaer: (schliessen) => {
        const modalEl = document.getElementById('modal-inhalt');
        const werte = liesEintragAusDOM(modalEl, institutionFeld);
        if (!werte.name) return;
        if (refFeld.art) werte.art = refFeld.art;   // vorgegebene Art bleibt programmatisch, nicht Teil der Maske
        // M6 (09.08.2026): ein Namens-Treffer wird ANGEBOTEN, nie erzwungen — legitime Dubletten
        // (zwei Filialen derselben Bank, dieselbe Kasse in zwei Rollen) bleiben möglich.
        const gefunden = institutionFinden(werte.name);
        if (gefunden) {
          if (typeof schliessen === 'function') schliessen();
          ui.modal({
            titel: STRINGS.refInstitutionGefundenTitel,
            koerperHTML: '<p>' + escapeHTML(STRINGS.refInstitutionGefundenText.replace('{name}', gefunden.name)) + '</p>',
            ohneAbbrechen: true,   // echter Fund → bewusste Wahl nötig
            onAbbrechen,
            primaerLabel: STRINGS.refInstitutionGefundenVerwenden,
            onPrimaer: (schliessen2) => {
              if (typeof schliessen2 === 'function') schliessen2();
              if (typeof onAnlegen === 'function') onAnlegen(gefunden.id);
            },
            zweitAktion: {
              label: STRINGS.refInstitutionGefundenNeu,
              handler: (schliessen2) => {
                const id = institutionHinzufuegen(werte);
                if (typeof schliessen2 === 'function') schliessen2();
                if (typeof onAnlegen === 'function') onAnlegen(id);
              },
            },
          });
          return;
        }
        const id = institutionHinzufuegen(werte);
        if (typeof schliessen === 'function') schliessen();
        if (typeof onAnlegen === 'function') onAnlegen(id);
      },
    });
    return;
  }
  flowPersonNeuAnlegen('', onAnlegen);
}
/* Die eine Neuanlage einer Person aus einem Personenfeld (30.10.2026, Befund UX-PERSONENWAEHLER-DREIFACH): Name UND Telefon in
   einem Dialog — im Notfall zählt die Nummer, und die Karte zeigt sie neben dem Namen. Steht der Name schon in „Meine
   Menschen“, wird die bestehende Person angeboten, nicht still eine zweite angelegt (wie bei Institutionen, M6). `onAnlegen(id, name)`. */
function flowPersonNeuAnlegen(nameVorschlag, onAnlegen) {
  // Beide Zeilen ausgeschrieben, nicht über einen Zeilen-Bauer: jeder Text steht maskiert dort, wo er ins HTML geht.
  const koerperHTML =
    '<div class="feld-zeile feld-zeile-sub"><div class="feld-label">' + escapeHTML(STRINGS.refNeuePersonName) +
    ' <span class="feld-pflicht-marker" aria-label="' + escapeAttr(STRINGS.pflichtMarker) + '">*</span></div>' +
    '<div class="feld-wert"><input type="text" id="ref-neu-name" value="' + escapeAttr(nameVorschlag || '') + '"></div></div>' +
    '<div class="feld-zeile feld-zeile-sub"><div class="feld-label">' + escapeHTML(STRINGS.refNeuePersonTel) + '</div>' +
    '<div class="feld-wert"><input type="tel" id="ref-neu-tel" autocomplete="off"></div></div>' +
    // Vorschau v998, Fund 8 (31.10.2026): die übrigen Angaben an Ort und Stelle, aufklappbar wie der mehr-Block der
    // Bereiche — Felder und Wortlaut aus dem Personen-Register (MENSCHEN_REGISTER_FELD), kein zweites Formular.
    '<details class="mehr-block"><summary>' + escapeHTML(STRINGS.refNeuePersonWeitereAngaben) + '</summary>' +
    listenEintragInputsHTML(PERSON_NEU_WEITERE_FELD, {}) + '</details>';
  const fertig = (id, name) => { if (typeof onAnlegen === 'function') onAnlegen(id, name); };
  ui.modal({
    titel: STRINGS.refNeuePersonTitel,
    koerperHTML,
    primaerLabel: STRINGS.btnSpeichern,
    // FIX: ui.modal übergibt eine schliessen-Funktion (nicht das Modal-Element). Die Eingabe wird —
    // wie in allen anderen Modal-Flows — über getElementById gelesen. Vorher las dieser Flow über
    // ein vermeintliches Modal-Element; der Name blieb dadurch immer leer → es wurde nie gespeichert.
    onPrimaer: (schliessen) => {
      const inp = document.getElementById('ref-neu-name');
      const telInp = document.getElementById('ref-neu-tel');
      const name = (inp && inp.value && inp.value.trim()) || '';
      if (!name) return;
      const patch = personPatchAusInlineNeuanlage(name, '', '', telInp && telInp.value);
      const weitere = liesEintragAusDOM(document.getElementById('modal-inhalt'), PERSON_NEU_WEITERE_FELD);
      for (const k of Object.keys(weitere)) if (typeof weitere[k] === 'string' && weitere[k].trim()) patch[k] = weitere[k].trim();
      if (typeof schliessen === 'function') schliessen();
      const gefunden = personFindenNachName(name);
      if (!gefunden) { fertig(personHinzufuegen(patch), name); return; }   // A1: rollenloses Register — Rolle steckt im Feld
      ui.modal({
        titel: STRINGS.refPersonGefundenTitel,
        koerperHTML: '<p>' + escapeHTML(STRINGS.refPersonGefundenText.replace('{name}', gefunden.name)) + '</p>',
        ohneAbbrechen: true,   // echter Fund → bewusste Wahl nötig
        primaerLabel: STRINGS.refPersonGefundenVerwenden,
        onPrimaer: (schliessen2) => {
          // Die bestehende Person bekommt die eben getippte Nummer, wenn sie noch keine hat — sonst ginge sie verloren.
          if (patch.tel && !gefunden.tel) personAktualisieren(gefunden.id, { tel: patch.tel });
          if (typeof schliessen2 === 'function') schliessen2();
          fertig(gefunden.id, gefunden.name);
        },
        zweitAktion: {
          label: STRINGS.refInstitutionGefundenNeu,
          handler: (schliessen2) => {
            if (typeof schliessen2 === 'function') schliessen2();
            fertig(personHinzufuegen(patch), name);
          },
        },
      });
    },
  });
}

// A210 (Auftragskette 14.08.2026, Glied 9, Zuschnitt 2 — Produktentscheidung) — eine Institution
// ansehen UND ändern. Spiegelt strukturell den Institutions-Zweig von flowRefNeueEntitaet oben:
// dieselben vier Bausteine (_institutionFelder/listenEintragInputsHTML/liesEintragAusDOM/
// institutionAktualisieren), nur vorbefüllt und ohne die Dubletten-Prüfung (die betrifft nur das
// ANLEGEN, nicht das Ändern einer bestehenden Institution). Kein neuer Navigationspunkt, keine
// Übersichtsliste (U2-ADR-025-Grenze, s. Auftrag) — Zugang ausschließlich über den bereits
// gerenderten Institutionsnamen (institutionOeffnenLinkHTML in feldWertHTML).
function flowInstitutionBearbeiten(id) {
  const inst = (data && Array.isArray(data.institutionen) ? data.institutionen : []).find(i => i.id === id);
  if (!inst) return;
  const institutionFeld = _institutionFelder();
  // Zug 3 (Nachtrag 14.08.2026, Rückmeldung): dieselbe anklickbare Fundstellen-Liste wie
  // bei Personen (flowPersonRegisterBearbeiten/_referenzStellenListeHTML) — der ursprüngliche
  // reine Satz nannte nur die Zahl, nicht WO. _referenzStellenListeHTML/_referenzStellenVerdrahten
  // sind bereits entitäts-generisch (nehmen einfach `stellen`), kein Sonderbau nötig.
  const stellen = institutionReferenzStellen(id);
  const verwendungHTML = stellen.length
    ? '<div class="feld-zeile feld-zeile-sub"><div class="feld-label">' + escapeHTML(STRINGS.wirdVerwendetIn) + '</div>' +
      '<div class="feld-wert">' + _referenzStellenListeHTML(stellen) + '</div></div>'
    : '';
  const koerperHTML = verwendungHTML + listenEintragInputsHTML(institutionFeld, inst);
  const schliessenModal = ui.modal({
    titel: STRINGS.institutionBearbeitenTitel,
    koerperHTML,
    primaerLabel: STRINGS.btnSpeichern,
    onPrimaer: (schliessen) => {
      const modalEl = document.getElementById('modal-inhalt');
      const werte = liesEintragAusDOM(modalEl, institutionFeld);
      if (!werte.name) return;
      institutionAktualisieren(id, werte);
      if (typeof schliessen === 'function') schliessen();
      renderContent();
    },
  });
  _referenzStellenVerdrahten(document.getElementById('modal-inhalt'), schliessenModal);
}

/* ── Personen-Register als sichtbare Bereich-2-Liste (U2-ADR-022, Personen-Vereinheitlichung) ──
   EIN Topf: die sichtbare „Meine Menschen"-Liste rendert direkt `data.menschen[]` (das Register,
   id-basiert), nicht mehr ein separates Sektor-Listenfeld. Anlegen/Bearbeiten/Löschen laufen über
   personHinzufuegen/personAktualisieren/personLoeschen. Das Formular nutzt dieselbe Maschinerie wie
   die Listen-Editoren (`listenEintragInputsHTML` + `liesEintragAusWerten`/`liesEintragAusDOM`) über
   ein Pseudo-Feld. Der Picker (`personenVorschlag`, A1) liest dasselbe Register — eine Person, überall
   wählbar. Die Render-Ausgabe ist headless testbar; die Klick-/Modal-Pfade gehen auf die Geräte-Abnahme. */
/* NICHT MEHR `Object.freeze` (17.08.2026), und der Grund ist der Textsatz: beim
   Anmelden eines Moduls nimmt `textsatzNeuAnwenden` die aus dem Satz stammenden Texte
   zurueck und loest sie neu auf. Auf einem eingefrorenen Objekt schlaegt das `delete`
   fehl — in sloppy mode still, in strict mode mit Wurf; die Beschriftung dieses
   Registers bliebe als einzige deutsch stehen. Damit folgt es der Form, die SEKTOREN
   und SITUATIONEN seit jeher haben: die LISTE ist eingefroren, die Knoten sind es
   nicht, weil an ihnen die Texte haengen. */
/* Which fields the form of a person has, and in which order, stands in the module `bereich-ablauf` (personEntries.formFields). The core adds
   what it owns: the earliest year of birth, the parts of an address that replace the former line, and the texts of the two marks with a
   function here: `withhold` (the person stays out of what is handed on, not a sensitive field) and `deceased` (U2-ADR-158: triggers the
   review of the powers of attorney that name this person; the hint says so before). Test: tests/person-fields-from-module.test.js. */
const RECORD_MARK_TEXTS = Object.freeze({
  withhold: { label: STRINGS.kontaktNichtMitgebenLabel, hint: STRINGS.kontaktNichtMitgebenHint },
  deceased: { label: STRINGS.kontaktVerstorbenLabel, hint: STRINGS.kontaktVerstorbenHint },
});
function recordFormField(definition) {
  const { mark, birthYearFloor, replacedByAddress, ...field } = JSON.parse(JSON.stringify(definition));   // a copy: the texts are set on it
  if (birthYearFloor) field.datumJahrMin = DATUM_JAHR_MIN_GEBURT;
  if (replacedByAddress) field.ersetztDurch = ANSCHRIFT_TEILE;
  return Object.assign(field, _eigenerWert(RECORD_MARK_TEXTS, mark));
}
const MENSCHEN_REGISTER_FELD = _textsatzFeldFuellen({
  id: 'menschen-register', typ: 'liste',
  unterFelder: (PERSON_ENTRIES.formFields || []).map(recordFormField),
}, PERSON_ENTRIES.textKey);
/* Lücke 4 A1 (05.11.2026): die Kennungen einer Person aus „Meine Menschen“ im Feldregister. Die Kern-ids bleiben; die
   Kennung ist eine Abbildung, dauerhaft nach U2-ADR-409 (eine Kennung bedeutet für immer dasselbe). Trägerfeld
   `people.person`, Unterfelder `people.person/<name>`. Nicht abgebildet, also innen: `adresse` (nur Anzeige, ersetzt durch
   ANSCHRIFT_TEILE), `aufgabe`, `anmerkung`, die Markierung „Privat“. Quelle für den Feldkatalog;
   Verweisfelder mit `entitaet:'person'` zeigen im Register auf das Trägerfeld. */
const PERSON_REGISTER_KENNUNG = 'people.person';
const PERSON_REGISTER_UNTERFELDER = PERSON_ENTRIES.registerNames || Object.freeze({});   // aus dem Modul `bereich-ablauf`
// Kurz-Zusammenfassung eines Register-Eintrags (Name · Beziehung/Aufgabe) für die Listen-Zeile.
function menschRegisterZeile(m) {
  const teile = [(m && m.name) || STRINGS.leerZustand];
  if (m && m.beziehung) teile.push(m.beziehung);
  else if (m && m.aufgabe) teile.push(m.aufgabe);
  return teile.join(' · ');
}
// Vorschau v998, Fund 8: die aufklappbaren „Weiteren Angaben“ beim Anlegen einer Person aus einem Personenfeld — Anschrift, E-Mail und
// Anmerkung, dieselben Unterfelder (und Beschriftungen) wie im Register.
const PERSON_NEU_WEITERE_FELD = Object.freeze({ id: MENSCHEN_REGISTER_FELD.id, typ: 'liste',
  unterFelder: MENSCHEN_REGISTER_FELD.unterFelder.filter((uf) => (PERSON_ENTRIES.further || []).includes(uf.id)) });
// Render der Bereich-2-Register-Liste (headless über die HTML-Ausgabe testbar). darf = Schreibrecht.
// M5 (09.08.2026, „M5 und M6"): die Inhaberin steht — falls auflösbar — VOR den
// übrigen Personen, in einem eigenen, abgesetzten Block ohne Entfernen-/Bearbeiten-Knopf (verlinkt
// dieselbe data.menschen[]-Zeile, keine Duplizierung) und mit einer festen Positions-Aussage statt
// einer geliehenen `beziehung`/`aufgabe`. Sie bleibt EIN Eintrag in data.menschen[] — nur die
// DARSTELLUNG trennt sie ab; personLoeschen() trägt den eigentlichen Schutz (Datenebene).
function menschenRegisterHTML(darf, sektorId) {
  const liste = (data && Array.isArray(data.menschen) ? data.menschen : []);
  const inhaberId = _inhaberPersonIdFinden();
  const inhaberin = inhaberId ? liste.find(m => m && m.id === inhaberId) : null;
  const uebrige = inhaberin ? liste.filter(m => m !== inhaberin) : liste;
  let h = '<div class="feld-liste menschen-register" data-menschen-register="1">';
  if (inhaberin) {
    // K1 (K1/K2/K6, 09.08.2026): über _zeileHTML — byte-gleich zum bisherigen Markup
    // (Nachweis: Vorher-Aufnahme und Probe der Zeilenkomponente).
    h += _zeileHTML({
      klasse: 'liste-eintrag menschen-inhaberin',
      attrs: 'data-person-id="' + escapeHTML(String(inhaberin.id)) + '"',
      teile: ['<span class="liste-eintrag-text">' + escapeHTML((inhaberin.name || STRINGS.leerZustand) + ' · ' + STRINGS.inhaberinLabel) + '</span>'],
    });
  }
  /* M09 (HOCH, Vorschau v998, kein Weg weiter): ein leeres Register zeigte nur „nicht hinterlegt“, in der Vorschau ganz ohne Knopf —
     obwohl Personen anzulegen der Kern der Seite ist. Leer steht jetzt der Hauptknopf „+ Person hinzufügen“ statt des Leer-Worts,
     auch in der Vorschau; dort führt er wie jeder Schreibweg der Vorschau zuerst zum Depot (umschauEinrichten). */
  const leer = !uebrige.length && !inhaberin;
  const knopf = darf || (leer && imVorschau());
  if (!uebrige.length) {
    if (!inhaberin && !knopf) h += textElement('p', 'class="leer"', STRINGS.leerZustand);
  } else {
    for (const m of uebrige) {
      const teile = ['<span class="liste-eintrag-text">' + escapeHTML(menschRegisterZeile(m)) + '</span>'];
      if (darf) {
        // Nr. 9 (Wortlaute zur Freigabe, K1-Nachtrag 10.08.2026): STRINGS.btnBearbeiten/-Entfernen
        // statt hartcodierter „Bearbeiten"/„Entfernen" — dieselben Werte (byte-gleich), eine Quelle
        // statt zweier, die zufällig übereinstimmten.
        teile.push('<span class="liste-eintrag-aktionen">' +
          '<button type="button" class="btn-mini" data-person-bearbeiten="' + escapeHTML(String(m.id)) + '">' + STRINGS.btnBearbeiten + '</button> ' +
          '<button type="button" class="btn-mini btn-mini-warnung" data-person-entfernen="' + escapeHTML(String(m.id)) + '">' + STRINGS.btnEntfernen + '</button>' +
          '</span>');
      }
      h += _zeileHTML({ klasse: 'liste-eintrag', attrs: 'data-person-id="' + escapeHTML(String(m.id)) + '"', teile });
    }
  }
  if (knopf) {
    h += (leer ? '<button type="button" class="btn" data-person-hinzufuegen="1"' : '<button type="button" class="btn btn-sek" data-person-hinzufuegen="1"') +
      (imVorschau() && sektorId ? ' data-sektor="' + escapeAttr(sektorId) + '"' : '') + '>+ ' + escapeHTML(STRINGS.refmPersonHinzufuegen) + '</button>';
  }
  return h + '</div>';
}
/* Das Stellen-Register eines Bereichs (Glied 2, Merkmal `stellenRegister`). Spiegelbild von
   `menschenRegisterHTML`, mit drei bewussten Unterschieden:

   1 · ES ERFINDET KEIN WORT. Jeder sichtbare Text kommt aus einem Wortlaut, den es schon gibt
       (`institutionOeffnenKnopf`, `refNeueInstitutionOption`, `leerZustand`). Ein neuer Wortlaut
       wäre eine Produktentscheidung, und dieses Glied braucht keinen.
   2 · ES KENNT KEINEN SPEICHERNAMEN. Woraus gelesen wird, sagt die Rolle `stellenListe`; heute
       ist das `institutionen`, morgen kann es etwas anderes sein. Ein Literal hier wäre genau
       die Häufung, die A294 aufgelöst hat.
   3 · KEIN „Entfernen". Eine Stelle kann von Feldern quer durch das Depot referenziert sein
       (`ref:institution`); ein Entfernen ohne Fundstellen-Prüfung hinterliesse tote Verweise.
       Die vorhandene Ansicht (`flowInstitutionBearbeiten`) zeigt „Wird verwendet in" — das
       Entfernen gehört dorthin, wenn es kommt, nicht hierher. */
function stellenRegisterHTML(sektorId, darf) {
  const speicher = bereichRolle(sektorId, 'stellenListe');
  const liste = (speicher && data && Array.isArray(data[speicher])) ? data[speicher] : [];
  let h = '<div class="feld-liste stellen-register" data-stellen-register="' + escapeHTML(String(speicher || '')) + '">';
  if (!liste.length) {
    h += textElement('p', 'class="leer"', STRINGS.leerZustand);
  } else {
    for (const st of liste) {
      if (!st || !st.id) continue;
      // Die Art wird über die EINE Leseregel aufgelöst (institutionsArtLabel, U2-ADR-142) —
      // sie kennt die eingebauten und die aus geprüften Modulen angemeldeten gleichermassen.
      const art = st.art ? institutionsArtLabel(st.art) : null;
      const text = [st.name || STRINGS.leerZustand, art].filter(Boolean).join(' · ');
      const teile = ['<span class="liste-eintrag-text">' + escapeHTML(text) + '</span>'];
      if (darf) {
        teile.push('<span class="liste-eintrag-aktionen">' +
          '<button type="button" class="btn-mini" data-institution-oeffnen="' + escapeHTML(String(st.id)) + '">' +
          escapeHTML(STRINGS.institutionOeffnenKnopf) + '</button></span>');
      }
      h += _zeileHTML({ klasse: 'liste-eintrag', attrs: 'data-stelle-id="' + escapeHTML(String(st.id)) + '"', teile });
    }
  }
  if (darf) {
    h += '<button type="button" class="btn btn-sek" data-stelle-hinzufuegen="1">+ ' +
      escapeHTML(STRINGS.refNeueInstitutionOption) + '</button>';
  }
  return h + '</div>';
}
// Flow: neue Stelle anlegen. Nutzt DIESELBE Maske wie der Institutions-Picker (_institutionFelder)
// und denselben Schreibweg (institutionHinzufuegen) — kein zweiter Anlegepfad daneben.
function flowStelleRegisterNeu() {
  const feld = _institutionFelder(null);
  ui.modal({
    titel: STRINGS.refNeueInstitutionOption, koerperHTML: listenEintragInputsHTML(feld, {}),
    primaerLabel: STRINGS.btnSpeichern,
    onPrimaer: (schliessen) => {
      const werte = liesEintragAusDOM(document.getElementById('modal-inhalt'), feld);
      if (!werte.name) return;
      institutionHinzufuegen(werte);
      if (typeof schliessen === 'function') schliessen();
      renderContent();
    },
  });
}
// Flow: neue Person anlegen (Modal mit dem Pseudo-Feld-Formular → personHinzufuegen). Name ist Pflicht.
function flowPersonRegisterNeu() {
  const koerperHTML = listenEintragInputsHTML(MENSCHEN_REGISTER_FELD, {});
  ui.modal({
    // STRINGS.refNeuePersonOption statt Literal (16.09.2026, Sprachleck-Behebung): derselbe
    // Wortlaut wie der "+"-Knopf, der dieses Modal öffnet — dieselbe Form wie das analoge
    // flowStelleRegisterNeu() drei Funktionen darüber.
    titel: STRINGS.refNeuePersonOption, koerperHTML, primaerLabel: STRINGS.btnSpeichern,
    onPrimaer: (schliessen) => {
      const werte = liesEintragAusDOM(document.getElementById('modal-inhalt'), MENSCHEN_REGISTER_FELD);
      if (!werte.name) return;
      personHinzufuegen(werte);
      if (typeof schliessen === 'function') schliessen();
      renderContent();
    },
  });
  // K6 (K1/K2/K6, 09.08.2026): das "institution"-Ref-Feld (MENSCHEN_REGISTER_FELD)
  // trug "+ Neue Institution anlegen" ohne onchange-Handler — ein Knopf, der nichts tat. Derselbe
  // Verdrahtungs-Aufruf wie in flowListenEintragHinzufuegen/-Bearbeiten.
  _refSubPickerVerdrahten(MENSCHEN_REGISTER_FELD);
}
// Flow: Person bearbeiten (Modal vorbefüllt → personAktualisieren).
function flowPersonRegisterBearbeiten(id) {
  const m = (data && Array.isArray(data.menschen) ? data.menschen : []).find(p => p.id === id);
  if (!m) return;
  // M3 (M3/M4, 09.08.2026) — beidseitig, persistent statt nur beim Löschversuch:
  // „wer die Person öffnet, sieht, worin sie vorkommt" (Auftragswortlaut). Dieselbe Liste wie im
  // Lösch-Hinweis (personReferenzStellen), hier nur lesend gezeigt, nicht als Warnung.
  const stellen = personReferenzStellen(id);
  const verwendungHTML = stellen.length
    ? '<div class="feld-zeile feld-zeile-sub"><div class="feld-label">' + escapeHTML(STRINGS.wirdVerwendetIn) + '</div>' +
      '<div class="feld-wert">' + _referenzStellenListeHTML(stellen) + '</div></div>'
    : '';
  const { eintrag: formEintrag, kopfHTML } = personFormVorbereiten(m);
  const koerperHTML = kopfHTML + listenEintragInputsHTML(MENSCHEN_REGISTER_FELD, formEintrag) + verwendungHTML;
  const schliessenModal = ui.modal({
    titel: STRINGS.personBearbeitenTitel, koerperHTML, primaerLabel: STRINGS.btnSpeichern,
    onPrimaer: (schliessen) => {
      const werte = liesEintragAusDOM(document.getElementById('modal-inhalt'), MENSCHEN_REGISTER_FELD);
      if (!werte.name) return;
      personAktualisieren(id, werte);
      // U2-ADR-467: Speichern ist die Bestätigung — was vom Vorschlag in den Feldern stand, ist jetzt geschrieben, was die
      // Person gelöscht hat, ist abgelehnt. In beiden Fällen bleibt kein Vorschlag liegen.
      anschriftVorschlagErledigen(id);
      if (typeof schliessen === 'function') schliessen();
      renderContent();
    },
  });
  const _mi = document.getElementById('modal-inhalt');
  const verwerfen = _mi && _mi.querySelector ? _mi.querySelector('[data-anschrift-vorschlag-verwerfen]') : null;
  if (verwerfen) verwerfen.onclick = () => {
    anschriftVorschlagVerwerfen(id);
    if (typeof schliessenModal === 'function') schliessenModal();
    flowPersonRegisterBearbeiten(id);
  };
  // K6: derselbe tote Knopf wie in flowPersonRegisterNeu, hier zusätzlich mit vorbefüllter Zeile.
  _refSubPickerVerdrahten(MENSCHEN_REGISTER_FELD);
  _referenzStellenVerdrahten(document.getElementById('modal-inhalt'), schliessenModal);
}
/* U2-ADR-467: was die Bearbeiten-Maske einer Person über die gespeicherten Werte hinaus zeigt. Steht für sie ein
   Anschrift-Vorschlag an, sind die LEEREN Teile damit vorbefüllt und ein Hinweis sagt sichtbar, dass es ein Vorschlag aus
   der bisherigen Anschrift ist — Speichern bestätigt, „Vorschlag verwerfen“ lehnt ab. Fehlen Familienname und Vornamen,
   bittet ein Hinweis darum; gesperrt wird nichts. Headless prüfbar: liefert nur Daten und HTML. */
function personFormVorbereiten(m) {
  const eintrag = Object.assign({}, m || {});
  let kopfHTML = '';
  const v = m && m.id ? anschriftVorschlag(m.id) : null;
  if (v) {
    for (const t of ANSCHRIFT_TEILE) if (v[t] && !(typeof eintrag[t] === 'string' && eintrag[t].trim())) eintrag[t] = v[t];
    kopfHTML += '<div class="hinweis-box" data-anschrift-vorschlag="' + escapeHTML(String(m.id)) + '"><p>'
      + escapeHTML(STRINGS.anschriftVorschlagHinweis) + '</p><button type="button" class="btn-mini" data-anschrift-vorschlag-verwerfen="1">'
      + escapeHTML(STRINGS.anschriftVorschlagVerwerfen) + '</button></div>';
  }
  const gesetzt = (w) => typeof w === 'string' && w.trim();
  if (m && !gesetzt(entryValue(m, 'last')) && !gesetzt(entryValue(m, 'first'))) {
    kopfHTML += '<p class="feld-hint" data-name-getrennt-hinweis="1">' + escapeHTML(STRINGS.personNameGetrenntHinweis) + '</p>';
  }
  return { eintrag, kopfHTML };
}
// Flow: Person entfernen — mit benennendem Hinweis auf bestehende Referenzen (Entscheidung B).
// M3 (M3/M4, 09.08.2026) — beidseitig: „wer die Person öffnet, sieht, worin sie
// vorkommt". Gemeinsamer Baustein für den Lösch-Hinweis UND die persistente Anzeige beim
// Bearbeiten (flowPersonRegisterBearbeiten) — dieselbe Liste, jetzt zusätzlich anklickbar
// (M4-Adressierbarkeit: eine Fundstelle ist ein Sprungziel, kein bloßer Text mehr).
function _referenzStellenListeHTML(stellen) {
  if (!stellen.length) return '';
  return '<ul class="referenz-stellen-liste">' +
    stellen.map(s => '<li><button type="button" class="referenz-sprung" data-referenz-sektor="' + escapeHTML(s.sektor) + '">' +
      escapeHTML(s.sektorLabel + ' — ' + s.feld) + '</button></li>').join('') +
    '</ul>';
}
function _referenzStellenVerdrahten(container, schliessenFn) {
  if (!container || !container.querySelectorAll) return;
  container.querySelectorAll('[data-referenz-sektor]').forEach(btn => {
    btn.onclick = () => {
      if (typeof schliessenFn === 'function') schliessenFn();
      oeffneSektor(btn.getAttribute('data-referenz-sektor'));
    };
  });
}
function flowPersonRegisterEntfernen(id) {
  const m = (data && Array.isArray(data.menschen) ? data.menschen : []).find(p => p.id === id);
  if (!m) return;
  const stellen = personReferenzStellen(id);
  const warnHTML = stellen.length
    ? textElement('p', '', STRINGS.personEntfernenVerwendet) + _referenzStellenListeHTML(stellen)
    : '';
  const schliessenModal = rueckfrageUnumkehrbar({
    titel: STRINGS.personEntfernenTitel,
    koerperHTML: textElement('p', '', STRINGS.personEntfernenFrage.replace('{name}', () => m.name || '')) + warnHTML,
    bestaetigenLabel: STRINGS.btnEntfernen,
    onBestaetigen: (schliessen) => {
      personLoeschen(id);
      if (typeof schliessen === 'function') schliessen();
      renderContent();
    },
  });
  _referenzStellenVerdrahten(document.getElementById('modal-inhalt'), schliessenModal);
}

// Sichtbarer Urheberschafts-Beleg (U2-ADR-005): jüngster Stempel eines Datensatzes,
// '' wenn keine Provenance vorliegt. Zeigt Person, Eigenschaft, Datum.
// Datum kurz: ISO-8601 (YYYY-MM-DD…) → tt.mm.jj (zweistelliges Jahr). Leer/ungültig → ''.
// Seit 05.10.2026 über die Formatstelle (`datumAnzeigen`, kurz): das Format sagt die Regel des Produkts.
// Ein gespeicherter Tag bleibt der Tag, ein Zeitstempel wird lokal gelesen (geschnitten ergäbe
// 2026-07-27T22:30Z den 27., in Berlin ist es der 28.).
function datumKurz(iso) {
  const raus = datumAnzeigen(iso, { kurz: true });
  return raus == null ? '' : raus;
}

// standKurz — nur fuer das Stand-Feld der Notfall-Sicht: Datum UND Uhrzeit.
// Der Cache wird mehrmals taeglich geschrieben; die Vertrauensperson liest das Feld
// fuer genau eine Frage — wie frisch ist das hier. Ein Tagesdatum beantwortet sie
// nicht. Bewusst ABSOLUT, keine relative Angabe („vor 2 Stunden"): die wird falsch,
// sobald die Seite liegen bleibt, und verlangt eine Rechnung im unguenstigsten Moment.
function standKurz(iso) {
  const s = String(iso || '');
  // Ein reiner Kalendertag traegt keine Uhrzeit — dann auch keine erfinden.
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return datumKurz(s);
  const d = new Date(s);
  if (isNaN(d.getTime())) return datumKurz(s);
  return _datumMitUhrzeit(datumKurz(s), d);
}
// B03: die Monatsnamen stehen im Textsatz (Anzeigesprache), nicht als feste deutsche Liste. Ein Punktzugriff je
// Kennung, kein zusammengesetzter Schlüssel: der Tote-Schlüssel-Wächter sieht nur `STRINGS.<key>`.
function _monatName(mi) {
  return [STRINGS.monatJanuar, STRINGS.monatFebruar, STRINGS.monatMaerz, STRINGS.monatApril, STRINGS.monatMai, STRINGS.monatJuni,
    STRINGS.monatJuli, STRINGS.monatAugust, STRINGS.monatSeptember, STRINGS.monatOktober, STRINGS.monatNovember, STRINGS.monatDezember][mi];
}
// „Monat Jahr" für die Prüftermin-Klartextzeile (z. B. „Juli 2027"). Leer, wenn kein ISO-Datum. Folge und Wörter dazwischen kommen aus
// `datumsformat` („julio de 2027", im Japanischen Jahr und Monat je mit ihrem Schriftzeichen, „2027. július"); ein Satzzeichen zwischen Zahlen entfällt neben dem Namen.
// Die Monatsnamen sind Text, keine Regel: sie stehen im Sprachmodul (`monatJanuar` … `monatDezember`).
// Fehlt ein Name, steht die Monatszahl — nie ein deutsches Wort in einem anderen Produkt.
function datumMonatJahr(iso) {
  const m = /^(\d{4})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const mi = parseInt(m[2], 10) - 1;
  const teile = _datumsregel(textsatzRegeln()).datum, monat = teile.findIndex((t) => t.feld === 'M'), jahr = teile.findIndex((t) => t.feld === 'y');
  const dazwischen = Math.abs(jahr - monat) === 2 ? teile[(jahr + monat) / 2].text : '';
  // ISO 8601 (yyyy-MM-dd) ist eine Zahlenform und sagt nichts über die Folge in Worten.
  const jahrVorn = jahr < monat && dazwischen !== '-', name = _monatName(mi) || m[2];
  if (jahrVorn) return m[1] + (/[\p{L}\p{Zs}]/u.test(dazwischen) ? dazwischen : ' ') + name;
  return name + (dazwischen.replace(/\p{P}/gu, '') || ' ') + m[1];
}
/* Kurzdatum der Prüftermine und Stände (B03, M-DATUM-EN-FUSS 04.11.2026): EINE Regel je Sprache, die der Formatstelle
   (`datumAnzeigen`), mit vierstelligem Jahr wie Fuß und Feldwerte — in DE also tt.mm.jjjj, nicht mehr tt.mm.jj.
   `datumKurz` (zweistelliges Jahr, ebenfalls nach der Regel des Produkts) bleibt für kompakte Meta-Zeilen.
   Probe: tests/datum-eine-regel-je-sprache.test.js. */
function datumKurzAnzeige(iso) {
  if (!datumKurz(iso)) return '';
  const raus = datumAnzeigen(iso);
  return raus == null ? '' : raus;
}
