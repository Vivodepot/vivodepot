function anlaesseHerausgebenAufteilen(liste, grenze = HERAUSGEBEN_ANLAESSE_SICHTBAR) {
  const alle = Array.isArray(liste) ? liste : anlaesseMitDaten();
  return { sichtbar: alle.slice(0, grenze), weitere: alle.slice(grenze) };
}
/* Der Anlass, der eine Kurzakte ausgibt: aus dem Katalog gelesen (`anlass.ausgabe`), nicht benannt.
   Leer, wo kein Anlass so ausgibt. Der Bereich mit einem solchen Format führt über dieselbe Kennung in denselben Weg. */
function summaryOccasionId() {
  for (const k of anlaesseAlle()) {
    if (k && k.id && SITUATION_BY_ID[k.id] && formatAngaben(anlassAusgabeStandard(anlassDef(k.id))).exportDialog === true) return k.id;
  }
  return '';
}
function summaryOccasionForArea(sektorId) {
  const sek = _sektorAusKatalog(sektorId);
  return (sek && Array.isArray(sek.exporte) && sek.exporte.some((ex) => ex && formatAngaben(ex.format).exportDialog === true)) ? summaryOccasionId() : '';
}
function flowHerausgebenZentral() {
  bearbeitungSpeichern();   // offene Edits zuerst sichern (U2-ADR-011) — sonst sieht die Bereichs-Wahl
                            // frisch bestätigte Chips/Eingaben nicht, wenn die Sektor-Seite nicht verlassen wurde.
  const zielSektoren = bereicheAlle().filter(s => sektorHatDaten(s, (data && data.sektoren && data.sektoren[s.id]) || {}));   // A389: angedockte Bereiche sind herausgebbar
  // Wer im Sub-Kontext herausgibt, gibt für die vertretene Person heraus: ihr Widerspruch steht vor der Wahl (V3a).
  let koerper = (imSubKontext() ? _widerspruchHinweisHTML(aktiverSubKontext) : '') +
    textElement('p', 'class="einst-hint"', STRINGS.herausgebenWoherHinweis);
  koerper += '<div class="herausgeben-chooser">';
  // „Ganzes Depot" IMMER zuerst — die depot-weiten Gesamt-Exporte (U2-ADR-058, 4a §4). Unabhängig
  // von einzelnen Bereichen: eine Tür, die „Daten herausgeben" heißt, muss den Gesamt-Export zeigen.
  koerper += '<button type="button" class="btn btn-sek" data-hz-ganzes="1">' +
    svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.herausgebenGanzesDepot) + '</button>';
  /* Kette, Auftrag 4, Zug 1 (20.08.2026): DIE ANLÄSSE ZUERST. Ein Mensch gibt nicht „Gesundheit"
     heraus, sondern „was das Pflegeheim braucht" — und diese Liste hat elf Zeilen, nicht 178.
     Der Bereichsweg bleibt DARUNTER stehen: an ihm hängen die elf Ausgabeformate (FHIR-IPS,
     SD-JWT-VC …) mit ihren externen Nachweisen; sie hier zu entfernen hiesse, sie unerreichbar
     zu machen. Der Bereich ist damit kein ERSTER Weg mehr, aber weiter ein Weg. */
  // Kette, Auftrag 4, Zug 2: der Weg für den Fall, dass KEIN Anlass passt — an derselben Tür,
  // ohne neuen Menüpunkt.
  /* Weg zur Patientenkurzakte (Entscheid 02.12.2026): der Anlass, der im Standard IPS ausgibt, steht immer oben und trägt den
     Untertitel, unabhängig von der Zahl eigener Angaben. Er öffnet denselben Anlass-Weg wie der Bereich und die Suche. */
  const kurzakteId = summaryOccasionId();
  if (kurzakteId) {
    const kz = anlaesseAlle().find((k) => k && k.id === kurzakteId) || {};
    koerper += '<button type="button" class="btn btn-sek" data-hz-kurzakte="' + escapeHTML(kurzakteId) + '" aria-describedby="hz-kurzakte-unter">' +
      icon(kz.icon || 'star', 'iconButton') + ' ' + escapeHTML(anzeigeName(kz.label, STRINGS.anzeigeSammelAnlass)) + '</button>' +
      textElement('p', 'class="einst-hint" id="hz-kurzakte-unter"', STRINGS.herausgebenKurzakteUntertitel);
  }
  koerper += '<button type="button" class="btn btn-sek" data-hz-zusammenstellen="1">' +
    svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.zusTitel) + '</button>';
  /* Nur so viele Anlässe offen, wie die Grenze in `anlaesseHerausgebenAufteilen` erlaubt, die mit den
     meisten eigenen Angaben zuerst; der Rest steht verborgen direkt hinter „Weitere Anlässe" und
     klappt im selben Dialog auf. */
  const { sichtbar: anlaesse, weitere: anlaesseWeitere } = anlaesseHerausgebenAufteilen();
  const anlassKnopf = (a2, verborgen) => '<button type="button" class="btn btn-sek" data-hz-anlass="' + escapeHTML(a2.id) + '"' +
    (verborgen ? ' hidden=""' : '') + '>' +
    icon(a2.icon || 'star', 'iconButton') + ' ' + escapeHTML(a2.titel) + '</button>';
  if (anlaesse.length) {
    koerper += textElement('p', 'class="einst-hint"', STRINGS.herausgebenAnlassHinweis);
    for (const a2 of anlaesse) koerper += anlassKnopf(a2, false);
    if (anlaesseWeitere.length) {
      koerper += '<button type="button" class="btn btn-sek" data-hz-weitere="1">' + escapeHTML(STRINGS.herausgebenAnlassWeitere) + '</button>';
      for (const a2 of anlaesseWeitere) koerper += anlassKnopf(a2, true);
    }
    koerper += textElement('p', 'class="einst-hint"', STRINGS.herausgebenBereichHinweis);
  }
  for (const s of zielSektoren) {
    koerper += '<button type="button" class="btn btn-sek" data-hz-sektor="' + escapeHTML(s.id) + '">' +
      icon(s.icon, 'iconButton') + ' ' + escapeHTML(s.label) + '</button>';
  }
  koerper += '</div>';
  if (!zielSektoren.length) {
    // Freundlicher Hinweis statt leerer Liste (4a §7) — „Ganzes Depot" bleibt oben erreichbar.
    koerper += textElement('p', 'class="einst-hint"', STRINGS.herausgebenWoherLeer);
  }
  const schliessenTuer = ui.modal({
    titel: STRINGS.herausgebenWoherTitel,
    koerperHTML: koerper, primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => s(), ohneAbbrechen: true, blatt: true,
  });
  const box = document.getElementById('modal-inhalt');
  if (box && box.querySelectorAll) {
    // „Ganzes Depot" → direkt die Gesamt-PDF. Nach U2-ADR-059 ist die Gesamt-PDF der EINZIGE
    // Ganz-Depot-Herausgabe-Weg (Karte/QR sind in die Notfall-Stelle gewandert, JSON-Backup ist
    // Wartung) — also kein leerer Ein-Knopf-Sub-Chooser mehr, ein Klick weniger.
    const gz = box.querySelector ? box.querySelector('[data-hz-ganzes]') : null;
    if (gz) gz.onclick = () => flowVollDepotPdf();
    // Kette, Auftrag 4, Zug 1: ein Anlass führt direkt in seine Ausgabe — dieselbe Liste,
    // einmal hinein, einmal hinaus.
    const kzKnopf = box.querySelector ? box.querySelector('[data-hz-kurzakte]') : null;
    if (kzKnopf) kzKnopf.onclick = () => flowAnlassExport(kzKnopf.getAttribute('data-hz-kurzakte'));
    const anlassKnoepfe = Array.from(box.querySelectorAll('[data-hz-anlass]') || []);
    anlassKnoepfe.forEach(b2 => { b2.onclick = () => flowAnlassExport(b2.getAttribute('data-hz-anlass')); });
    // „Weitere Anlässe": die verborgenen Anlass-Knöpfe zeigen, den Knopf selbst ausblenden, Fokus auf den ersten neuen.
    const wt = box.querySelector('[data-hz-weitere]');
    if (wt) wt.onclick = () => {
      const neu = anlassKnoepfe.filter(b3 => b3.hidden);
      for (const b3 of neu) b3.hidden = false;
      wt.hidden = true;
      if (neu[0] && neu[0].focus) neu[0].focus();
    };
    const zs = box.querySelector ? box.querySelector('[data-hz-zusammenstellen]') : null;
    if (zs) zs.onclick = () => { try { if (typeof schliessenTuer === 'function') schliessenTuer(); } catch (_) {} oeffneZusammenstellen(); };
    // Bereich gewählt → dessen Herausgeben-Chooser öffnen (überschreibt denselben Modal-Körper).
    box.querySelectorAll('[data-hz-sektor]').forEach(b => { b.onclick = () => flowHerausgeben(b.getAttribute('data-hz-sektor')); });
  }
}

/* ── „Herausgeben"-Chooser pro Bereich (Export-Durchgang Teil 2) ────────────────
   Ein Knopf je Bereich öffnet einen kleinen Chooser: PDF / maschinenlesbar / QR. PDF und QR
   gibt es für jeden Bereich; „maschinenlesbar" nur, wo ein Format deklariert ist (s.exporte),
   gefiltert wie die Direkt-Knöpfe (Sub-Modus nurAnker raus). Jede Wahl läuft anschließend
   durch die Transparenz-Übersicht. */
/* B23 (31.10.2026): die Formate, die der Auswahldialog eines Bereichs anbietet — eingebaute (nach Rechtsraum und Kontext
   gefiltert) und eingelassene Kanäle. Aus `flowHerausgeben` herausgezogen, damit die Probe dieselbe Filterung fährt. */
// The headings of a format whose file reads a register of its own (`carries` at its builder); null for a format that carries details of the area.
function _formatOwnContent(formatId) {
  const def = formatId ? exportFormatFuerId(formatId) : null;
  return def && def.baue && def.baue.carries ? def.baue.carries() : null;
}
function _herausgabeFormateFuerBereich(sektorId) {
  const sek = _sektorAusKatalog(sektorId);
  if (!sek) return [];
  _exportBeschriftungenAnhaengen(sek);   // ein ruhender Bereich kommt roh aus dem Katalog: Beschriftung wie im angezeigten Bereich
  const kontextRechtsraum = _rechtsraumVorschlagswert();
  const formate = (Array.isArray(sek.exporte) ? sek.exporte : []).filter(ex => {
    const def = exportFormatFuerId(ex.format);
    if (imSubKontext() && def && def.nurAnker) return false;
    if (def && !_formatRechtsraumPasst(def, kontextRechtsraum)) return false;
    return true;
  });
  /* Glied 7 (U2-ADR-146): eingelassene Ausgabe-Kanäle dieses Bereichs stehen im selben
     Chooser. `s.exporte` ist die eingebaute Liste; sie ist nicht erweiterbar, ohne den Kern
     anzufassen — genau die Stelle, an der ein angedockter Kanal sonst unsichtbar bliebe.
     Sie kommen NACH den eingebauten und tragen die Kennung, die im Modul steht. */
  for (const k of alleExportFormate()) {
    if (!k.eingelassen || k.sektor !== sektorId) continue;
    if (!_formatRechtsraumPasst(k, kontextRechtsraum)) continue;   // U2-ADR-255, R1
    if (formate.some(ex => ex.format === k.id)) continue;
    formate.push({ format: k.id, label: k.label });
  }
  // A form with a source of its own is offered only when that source has something for its file (U2-ADR-530 no. 8).
  return formate.filter((ex) => { const own = _formatOwnContent(ex.format); return !own || own.length > 0; });
}
/* Austausch (11.11.2026): erst die Angaben, dann die Übergabe. Das Fenster mit den Angaben steht einmal am Anfang, ohne
   Form; danach wählt die Person die Form. Vorher stand die Form zuerst, und jede Form öffnete das Fenster selbst.
   Probe: tests/austausch-schrittfolge.test.js */
function flowHerausgeben(sektorId) {
  const s = SEKTOR_BY_ID[sektorId];
  if (!s) return;
  flowExportUebersicht({
    sektorId,
    titel: STRINGS.herausgebenTitel + ' — ' + s.label,
    nurAuswahl: true,
    aufFortfahren: (auswahl) => flowHerausgabeUebergabe(sektorId, auswahl),
  });
}
function _herausgabeFormen(sektorId) {
  /* Die Formen eines Bereichs: das PDF, die eingebauten und eingelassenen Formate (nach Rechtsraum und Kontext gefiltert,
     s. _herausgabeFormateFuerBereich) und, wo es sie gibt, die Übergabe an eine Wallet. */
  const formen = [{ id: 'pdf', label: STRINGS.herausgebenPdf }];
  for (const ex of _herausgabeFormateFuerBereich(sektorId)) {
    formen.push({ id: ex.format, formatId: ex.format, label: STRINGS.herausgebenMaschinell + ' — ' + ex.label });
  }
  if (_handover('visible') === true && handoverFormat(sektorId)) formen.push({ id: 'handover', label: _handoverText('knopf') });
  return formen;
}
/* Was eine Form von der Wahl trägt: die gewählten Angaben, die das Fenster für diese Form als wählbar führt. Dieselbe
   Zuordnung wie im Fenster (exportUebersichtModell, _formatTraegtFeldNicht); das PDF trägt alles Gewählte. */
function herausgabeFormTraegt(sektorId, formatId, auswahl) {
  const own = _formatOwnContent(formatId);
  if (own) return own;
  const gewaehlt = (auswahl && auswahl.gewaehlt instanceof Set) ? auswahl.gewaehlt : new Set();
  const m = exportUebersichtModell(sektorId, formatId);
  return m.enthalten.concat(m.zurueckgehalten)
    .filter((e) => !e.formatOhneZiel && gewaehlt.has(e.sektor + '/' + e.feld))
    .map((e) => e.label);
}
function herausgabeFormStarten(sektorId, formId, auswahl) {
  const vorab = { gewaehlt: (auswahl && auswahl.gewaehlt instanceof Set) ? auswahl.gewaehlt : new Set() };
  if (formId === 'pdf') return flowBereichPdf(sektorId, undefined, vorab);
  if (formId === 'handover') return flowHandover(sektorId, vorab);
  return flowSektorExport(formId, vorab);
}
function flowHerausgabeUebergabe(sektorId, auswahl) {
  const s = _sektorAusKatalog(sektorId);   // der Name des Bereichs kommt aus dem Katalog, wie im Fenster davor
  if (!s) return;
  const gesamt = (auswahl && auswahl.gewaehlt instanceof Set) ? auswahl.gewaehlt.size : 0;
  let koerper = textElement('p', 'class="einst-hint"', STRINGS.herausgebenHinweis);
  koerper += '<div class="herausgeben-chooser">';
  for (const f of _herausgabeFormen(sektorId)) {
    const traegt = herausgabeFormTraegt(sektorId, f.formatId, auswahl), all = _formatOwnContent(f.formatId) ? traegt.length : gesamt;
    // Je Form ihr Knopf mit festem Zeichen (wie vor dem Austausch), darunter aufklappbar, was sie von der Wahl trägt.
    if (f.id === 'pdf') koerper += '<button type="button" class="btn btn-sek" data-h-form="pdf" data-h-pdf="1">' + svgIcon(ICONS.fileText) + ' ' + escapeHTML(f.label) + '</button>';
    else if (f.id === 'handover') koerper += '<button type="button" class="btn btn-sek" data-h-form="handover" data-h-handover="1">' + svgIcon(ICONS.shield) + ' ' + escapeHTML(f.label) + '</button>';
    else koerper += '<button type="button" class="btn btn-sek" data-h-form="' + escapeHTML(f.id) + '" data-h-format="' + escapeHTML(f.id) + '">' +
      svgIcon(ICONS.fileDown) + ' ' + escapeHTML(f.label) + '</button>';
    let liste = '<ul class="export-geht-liste">';
    for (const l of traegt) liste += '<li>' + escapeHTML(l) + '</li>';
    liste += '</ul>';
    koerper += _einstAbschnittHTML(f.id, '', satzMit(STRINGS.exportZaehlzeile, { n: traegt.length, m: all }), liste, '', { daten: 'h-traegt', offen: false });
  }
  koerper += '</div>';
  ui.modal({
    titel: STRINGS.herausgebenTitel + ' — ' + s.label,
    koerperHTML: koerper,
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (sch) => sch(), ohneAbbrechen: true,
    blatt: true,   // D86/H06: „Herausgeben“ eines Bereichs schmal als Blatt von unten
  });
  const box = document.getElementById('modal-inhalt');
  if (box && box.querySelectorAll) {
    box.querySelectorAll('[data-h-form]').forEach((b) => {
      b.onclick = () => herausgabeFormStarten(sektorId, b.getAttribute('data-h-form'), auswahl);
    });
  }
}
