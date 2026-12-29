
/* ── U2-ADR-095 — Passwort-Wechsel-Dialog (Beschluss A, Einstellungen) ─────────
   Nutzt dieselben geteilten Validierungen wie die Erst-Vergabe (pwGrundFehler,
   modalPwMismatch, pwStaerkeAnzeigeVerdrahten) — kein zweiter Regelsatz. Der
   Wartezustand ist hier wichtiger als bei der Erst-Vergabe: es laufen ZWEI
   600k-Ableitungen (Prüfung des alten, Ableitung des neuen Passworts). */
function flowPasswortWechseln() {
  if (imVorschau()) { try { ui.toast(STRINGS.pwWechselNurEcht, 'info'); } catch (_) {} return; }
  if (imSubKontext()) { try { ui.toast(STRINGS.pwWechselNurAnker, 'info'); } catch (_) {} return; }
  ui.modal({
    titel: STRINGS.pwWechselTitel,
    koerperHTML:
      textElement('p', 'class="vd-hinweis"', STRINGS.pwWechselErklaerung) +
      '<label for="pw-wechsel-alt">' + escapeHTML(STRINGS.pwWechselAltLabel) + '</label>' +
      '<input id="pw-wechsel-alt" type="password" autocomplete="current-password">' +
      '<div class="einst-daten-trenner"></div>' +
      // Der Merken-Hinweis steht direkt ÜBER dem neuen Passwort — er betrifft genau dieses
      // Feld und sagt die Konsequenz vor der Handlung (Abnahme 21.07.), nicht danach.
      '<div class="modal-warnung" data-schutz role="note">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
        '<div>' + escapeHTML(STRINGS.pwWechselHint) + '</div></div>' +
      '<label for="pw-wechsel-neu">' + escapeHTML(STRINGS.pwWechselNeuLabel) + '</label>' +
      '<input id="pw-wechsel-neu" type="password" autocomplete="new-password">' +
      pwVorschlagHTML('pw-wechsel-neu') +
      '<div id="pw-wechsel-neu-staerke" class="pw-staerke" aria-live="polite" hidden></div>' +
      // Der Längen-Hinweis steht AM Feld, nicht am Modal-Fuß: dieser Dialog ist höher als die
      // Erst-Vergabe (drei Felder + Warnung), unten geriet er hinter die Knopfleiste.
      textElement('p', 'class="vd-hinweis"', STRINGS.pwMinHinweis) +
      '<label for="pw-wechsel-neu2">' + escapeHTML(STRINGS.pwWechselNeu2Label) + '</label>' +
      '<input id="pw-wechsel-neu2" type="password" autocomplete="new-password">' +
      '<div id="pw-wechsel-neu2-fehler" class="feld-inline-fehler" role="alert" hidden></div>' +   // D48: inline unter Feld 2
      // U2-ADR-430 Frage B: trägt die Datei eine Hülle, fragt der Wechsel nach dem Code — mit ihm gilt er weiter.
      (whcHuelleVorhanden() ? '<div class="einst-daten-trenner"></div>' +
        '<p class="einst-hint" id="pw-wechsel-code-hinweis">' + escapeHTML(STRINGS.whcWechselCodeHinweis) + '</p>' +
        _whcCodeFeld('pw-wechsel-code', STRINGS.whcWechselCodeLabel) : '') +
      '<div id="pw-wechsel-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.pwWechselPrimaer,
    onPrimaer: async (schliessen) => {
      const alt = document.getElementById('pw-wechsel-alt').value;
      const neu = document.getElementById('pw-wechsel-neu').value;
      const fehlerEl = document.getElementById('pw-wechsel-fehler');
      const zeigeFehler = (txt) => {
        if (fehlerEl) { fehlerEl.textContent = txt; fehlerEl.hidden = false; if (fehlerEl.scrollIntoView) { try { fehlerEl.scrollIntoView({ block: 'center' }); } catch (_) {} } }
        else { try { ui.toast(txt, 'fehler'); } catch (_) {} }
      };
      if (fehlerEl) { fehlerEl.textContent = ''; fehlerEl.hidden = true; }
      if (!alt) { zeigeFehler(STRINGS.pwWechselAltLeer); return; }
      const pwGk = pwGrundFehler(neu);                                   // dieselbe harte Schranke wie bei der Erst-Vergabe
      if (pwGk) { zeigeFehler(STRINGS[pwGk]); return; }
      if (modalPwMismatch('pw-wechsel-neu', 'pw-wechsel-neu2', 'pw-wechsel-neu2-fehler', true)) return;
      // NFC-Vergleich: „gleich" heißt gleich nach Normalisierung, sonst wäre der Hinweis unehrlich.
      if (pwNeuForm(alt) === pwNeuForm(neu)) { zeigeFehler(STRINGS.pwWechselGleich); return; }
      // Nicht-FSA-Plattformen: den Dateinamen aus der echten Nutzer-Geste heraus klären, BEVOR
      // der Save-Pfad läuft (die Transportschicht selbst blockiert nie auf ein Modal).
      // Der Code wird VOR dem Wechsel geprüft: ein falsch eingegebener Code soll nicht still zum Wegfall der Hülle führen.
      const codeRoh = ((document.getElementById('pw-wechsel-code') || {}).value || '').trim();
      let whcStellen = null;
      if (codeRoh) {
        whcStellen = whcCodeLesen(codeRoh);
        if (!whcStellen) { zeigeFehler(whcLaengeMeldung(codeRoh) || STRINGS.whcFehlerAbgeschrieben); return; }
        if (!(await whcCodePasst(whcStellen))) { zeigeFehler(STRINGS.whcWechselCodeFalsch); return; }
      }
      const huelleVorher = whcHuelleVorhanden();
      let namenOk = true;
      try { namenOk = await _dateiNameSicherstellen(); } catch (_) {}
      if (!namenOk) { zeigeFehler(STRINGS.pwWechselAbgebrochen); return; }

      const okBtn = document.getElementById('m-ok');
      const abbrBtn = document.getElementById('m-abbr');
      const okText = okBtn ? okBtn.textContent : '';
      const knopfFrei = () => {
        if (okBtn) {
          okBtn.disabled = false;
          if (okBtn.removeAttribute) okBtn.removeAttribute('aria-busy');
          if (okBtn.classList) okBtn.classList.remove('btn-laeuft');
          okBtn.textContent = okText || STRINGS.pwWechselPrimaer;
        }
        if (abbrBtn) abbrBtn.disabled = false;
      };
      if (okBtn) {
        okBtn.disabled = true;
        if (okBtn.setAttribute) okBtn.setAttribute('aria-busy', 'true');
        if (okBtn.classList) okBtn.classList.add('btn-laeuft');
        okBtn.textContent = STRINGS.pwWechselLaeuft;
      }
      if (abbrBtn) abbrBtn.disabled = true;
      let ergebnis;
      try {
        ergebnis = await passwortWechselDurchfuehren(alt, neu, { whcStellen });
      } catch (e) {
        knopfFrei();
        // Der einzige erwartbare Fehler ist das falsche alte Passwort (GCM schlägt fehl).
        // In JEDEM Fehlerfall ist das Depot unverändert — das sagen beide Meldungen.
        zeigeFehler(STRINGS.pwWechselAltFalsch);
        return;
      }
      if (ergebnis === null) return;
      const fertig = (e) => {
        try { renderTopbar(); } catch (_) {}
        _pwWechselCodeWeggefallen = huelleVorher && !whcHuelleVorhanden();
        _pwWechselNurDatei = e === 'gewechselt-nur-datei' ? STRINGS.zugangNurInDatei : (e === 'gewechselt-unbestaetigt' ? STRINGS.zugangDateiUnbestaetigt : '');
        passwortWechselAbschlussZeigen();                                  // ADR A.3 — verpflichtend
      };
      if (ergebnis === 'konflikt-datei') {   // die Datei am Ort trägt einen anderen Stand: dieselbe Frage wie beim Sichern, dann der Wechsel
        const km = await _dateiStandKonflikt();
        schliessen();
        _speicherKonfliktFragen(km, true, async (wahl) => {
          let e;
          try { e = await passwortWechselDurchfuehren(alt, neu, { whcStellen, dateiWahl: wahl }); } catch (_) { e = 'abgebrochen'; }
          if (e === null) return null;
          if (!String(e).startsWith('gewechselt')) { ui.toast(STRINGS.pwWechselAbgebrochen, 'warn'); return 'abgebrochen'; }
          fertig(e);
          if (e === 'gewechselt-unbestaetigt') return 'download';
          return e === 'gewechselt' && internerSpeicherModus() ? 'intern' : 'datei';
        });
        return;
      }
      if (!ergebnis.startsWith('gewechselt')) {
        knopfFrei();
        if (ergebnis === 'konflikt-intern') ui.toast(STRINGS.ueberschreibTitelIntern, 'warn');
        if (ergebnis === 'nicht-lesbar') ui.toast(STRINGS.saveStatusFehlgeschlagen, 'fehler');
        zeigeFehler(STRINGS.pwWechselAbgebrochen);
        return;
      }
      schliessen();
      fertig(ergebnis);
    },
  });
  modalPwFelderVerdrahten('pw-wechsel-neu', 'pw-wechsel-neu2', 'pw-wechsel-neu2-fehler');
  pwStaerkeAnzeigeVerdrahten('pw-wechsel-neu', 'pw-wechsel-neu-staerke');
  pwVorschlagVerdrahten('pw-wechsel-neu');   // U2-ADR-463: Vorschlag aus sechs Wörtern, Hinweis bei eigenem Passwort
}

/* Abschluss-Bildschirm (ADR A.3, verpflichtend). Sagt die unbequeme Wahrheit: der
   Wechsel wirkt nur auf die eben geschriebene Datei. Die Stufe-1-Klärung hat gezeigt,
   dass das nicht nur Zweitkopien betrifft — auf iOS/Safari/Firefox entsteht eine NEUE
   Datei statt eines In-place-Überschreibens, dort kann die alte Fassung am selben Ort
   liegen bleiben. Der Text deckt beides ab, ohne plattformspezifisch zu werden. */
// U2-ADR-430 Frage B: der Wechsel setzt den Merker, der Abschluss liest ihn — die Sicht bleibt nullstellig (die Sichten-Abnahme
// gegen das ausgelieferte Nativ ermittelt nur nullstellige Sichten).
let _pwWechselCodeWeggefallen = false;
let _pwWechselNurDatei = '';   // ebenso: der Satz dazu, wenn der Wechsel auf dem Gerät nicht ankam und dort noch das alte Passwort gilt
function passwortWechselAbschlussZeigen() {
  const codeWeggefallen = _pwWechselCodeWeggefallen;
  _pwWechselCodeWeggefallen = false;
  const nurDatei = _pwWechselNurDatei;
  _pwWechselNurDatei = '';
  const passwordSheet = handSheetAt('password-changed');
  const done = { label: STRINGS.pwWechselFertigOk, handler: (schliessen) => schliessen() };
  ui.modal({
    titel: STRINGS.pwWechselFertigTitel,
    koerperHTML:
      textElement('p', '', STRINGS.pwWechselFertigText) +
      (nurDatei ? textElement('p', 'id="pw-wechsel-nur-datei"', nurDatei) : '') +
      // U2-ADR-430 Frage B: ohne Code fiel die Hülle weg — gesagt, nie still.
      (codeWeggefallen ? '<p id="pw-wechsel-code-weg"><strong>' + escapeHTML(STRINGS.whcWechselWeggefallen) + '</strong></p>' : '') +
      '<div class="modal-warnung" data-schutz role="note">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
        '<div><strong>' + escapeHTML(STRINGS.pwWechselKopienTitel) + '</strong> ' +
        escapeHTML(STRINGS.pwWechselKopienText) + '</div></div>',
    primaerLabel: passwordSheet ? passwordSheet.button : done.label,
    onPrimaer: (schliessen) => { schliessen(); if (passwordSheet) openHandSheet(passwordSheet.sheet); },
    zweitAktion: passwordSheet ? done : undefined,
    // KEIN „Abbrechen": der Wechsel ist an dieser Stelle vollzogen und die Datei geschrieben.
    // Ein Abbruch-Knopf würde eine Rücknahme suggerieren, die es nicht gibt (Browser-Befund 21.07.).
    ohneAbbrechen: true,
  });
}

/* ── SHEETS TO FILL IN BY HAND (U2-ADR-095 decision B, U2-ADR-430 note 3; since 2026-12-23 from the content module `hand-sheets`) ──
   A sheet is a title, a note, blank lines and sections of text. The module names the sheets (`sheets`) and where each one is offered
   (`places`); every text is a key of the language module. The core draws lines and texts and nothing else: no function here takes a value,
   so a password or a code can never reach the paper, the print queue or "save as PDF". A place or sheet the module does not name, or a
   sheet with a text missing, is not offered; the product build stops before that (_handSheetsCheck in produkt-text-erzeugen.js).
   Tests: tests/hand-sheets.test.js. */
const _HAND_SHEETS = _tiefEingefroren(inhaltAusModul('hand-sheets', 'objekt'));
function _handSheetText(key) { const v = typeof key === 'string' ? STRINGS[key] : null; return typeof v === 'string' && v ? v : null; }
// The texts of a sheet, or null if it is unknown or incomplete.
function _handSheet(id) {
  const s = _eigenerWert(_HAND_SHEETS.sheets || {}, id);
  if (!s || !Array.isArray(s.lines) || !s.lines.length || !Array.isArray(s.sections)) return null;
  const out = { style: typeof s.style === 'string' ? s.style : '', title: _handSheetText(s.title), note: _handSheetText(s.note),
    screenHint: _handSheetText(s.screenHint), print: _handSheetText(s.print),
    lines: s.lines.map((l) => ({ label: _handSheetText(l.label), example: l.example === undefined ? '' : _handSheetText(l.example) })),
    sections: s.sections.map((a) => ({ title: _handSheetText(a.title), text: _handSheetText(a.text) })) };
  const complete = [out.title, out.note, out.screenHint, out.print].concat(...out.lines.map((l) => [l.label, l.example]), ...out.sections.map((a) => [a.title, a.text]));
  return complete.includes(null) ? null : out;
}
// What the module offers at a place of the application: the sheet and the label of its button, or null.
function handSheetAt(place) {
  const p = _eigenerWert(_HAND_SHEETS.places || {}, place);
  const button = p ? _handSheetText(p.button) : null;
  return button && _handSheet(p.sheet) ? { sheet: p.sheet, button, title: _handSheetText(p.title), text: _handSheetText(p.text), later: _handSheetText(p.later) } : null;
}
function handSheetHTML(id) {
  const s = _handSheet(id);
  if (!s) return '';
  let h = '<article class="pv-dok nfb' + (s.style ? ' ' + escapeAttr(s.style) : '') + '"><h1>' + escapeHTML(s.title) + '</h1>';
  h += textElement('p', 'class="nfb-hand"', s.note);
  // A line for handwriting is a printed rule, never an <input>.
  for (const l of s.lines) {
    h += '<section class="pv-dok-abschnitt nfb-feld"><h2>' + escapeHTML(l.label) + '</h2>'
      + (l.example ? '<p class="nfb-beispiel">' + escapeHTML(l.example) + '</p>' : '')
      + '<p class="nfb-linie">&nbsp;</p></section>';
  }
  for (const a of s.sections) h += '<section class="pv-dok-abschnitt"><h2>' + escapeHTML(a.title) + '</h2><p>' + escapeHTML(a.text) + '</p></section>';
  // No brand name in the footer: a printed sheet leaves the house, and one place carries the origin (settings, legal notes).
  return h + '<footer class="pv-dok-fuss"></footer></article>';
}
// Full-screen sheet and print; it lies above an open dialog and leaves that standing.
function openHandSheet(id) {
  const s = _handSheet(id);
  if (s) renderBlattOverlay(s.screenHint, s.print, handSheetHTML(id), () => { try { window.print(); } catch (_) {} });
}
// The button of a place: opens its sheet; without a sheet the caller drew no button.
function _handSheetButtonWire(elementId, place) {
  const el = document.getElementById(elementId);
  const at = el ? handSheetAt(place) : null;
  if (at) el.onclick = () => openHandSheet(at.sheet);
}
/* The offer as a dialog of its own. ui.modal has ONE host and does not stack: a second call would silently replace an open dialog, so the
   offer waits in the queue of one-time dialogs (_wennDialogFrei), without a deadline. #nfb-angebot is the stable handle that says which
   dialog is open. "Later" is the way out, so there is no second cancel button. */
function offerHandSheet(place) {
  try {
    if (typeof ui === 'undefined' || !ui.modal) return;
    const at = handSheetAt(place);
    if (!at || !at.title || !at.text || !at.later) return;
    _wennDialogFrei('hand-sheet-offer', () => ui.modal({
      titel: at.title,
      koerperHTML: '<p class="modal-text" id="nfb-angebot">' + escapeHTML(at.text) + '</p>',
      primaerLabel: at.button,
      onPrimaer: (schliessen) => { schliessen(); openHandSheet(at.sheet); },
      zweitAktion: { label: at.later, handler: (schliessen) => schliessen() },
      ohneAbbrechen: true,
    }));
  } catch (_) { /* an offer never disturbs the way it follows */ }
}
/* Alle Blätter zum Drucken teilen das Overlay; nur Hinweis, Knopf und Blatt unterscheiden sich. Der
   Druck-Aufruf kommt vom Aufrufer: jede Funktion, die druckt, ist ein eigener Ausgabeweg mit eigener Zeile
   (tools/lib/ausgabewege-einordnung.js) — nicht ein gemeinsamer Helfer ohne Namen. */
/* In der Vorführung trägt jedes Blatt zum Drucken oben einen Chip „Beispiel“; er wird mitgedruckt (Demo „Fragen am Eintrag“, 08.11.2026).
   Außerhalb der Vorführung liefert die Funktion nichts. Probe: tests/demo-fragen-am-eintrag.test.js (g). */
function _blattBeispielChip() {
  return imVorfuehrung() ? '<p><span class="chip" data-blatt-beispiel>' + escapeHTML(STRINGS.blattBeispielMarke) + '</span></p>' : '';
}
// `herausgeben` (optional, 28.11.2026): ein zweiter Knopf „Herausgeben“ für Blätter, die auch als Datei, PDF und Link hinausgehen.
function renderBlattOverlay(hinweis, knopf, blattHtml, drucken, herausgeben) {
  blattHtml = _blattBeispielChip() + blattHtml;
  let ov = document.getElementById('sheet-overlay');
  if (ov && ov.remove) ov.remove();
  ov = document.createElement('div');
  ov.id = 'sheet-overlay';
  ov.setAttribute('data-druckbar', '');   // Druckweg über das Merkmal, nicht über eine Liste (tests/druckweg-druckbar.test.js)
  ov.innerHTML =
    '<div class="pv-dok-toolbar">'
    + '<p class="pv-dok-hinweis">' + escapeHTML(hinweis) + '</p>'
    + '<div class="pv-dok-knoepfe"><button class="btn" id="nfb-drucken">' + escapeHTML(knopf) + '</button> '
    + (typeof herausgeben === 'function' ? '<button class="btn btn-sek" id="nfb-herausgeben">' + escapeHTML(STRINGS.herausgebenKnopf) + '</button> ' : '')
    + '<button class="btn btn-sek" id="nfb-schliessen">' + escapeHTML(STRINGS.nfbSchliessen) + '</button></div>'
    + '</div>'
    + '<div class="pv-dok-blatt">' + blattHtml + '</div>';
  document.body.appendChild(ov);
  const dr = document.getElementById('nfb-drucken'); if (dr) dr.onclick = drucken;
  const hg = typeof herausgeben === 'function' ? document.getElementById('nfb-herausgeben') : null;
  if (hg) hg.onclick = () => { if (ov.remove) ov.remove(); herausgeben(); };
  const sc = document.getElementById('nfb-schliessen'); if (sc) sc.onclick = () => { if (ov.remove) ov.remove(); };
}

/* ── U2-ADR-430 — Wiederherstellungs-Code: die Oberfläche ────────────────────────────────────────
   Voreinstellung „eingerichtet" (Ziffer 2): das Angebot kommt nach dem Anlegen als eigener Dialog,
   „Code einrichten" ist der Primärknopf; die Ablehnung ist ein eigener, benannter Schritt mit der
   Tragweite daneben. Der Code steht nur im Dialog, der ihn zeigt — `ui.modal` leert beim Schließen
   den Inhalt —, nie in `data`, nie in einem Druck: das Code-Blatt wird leer gedruckt (Nachtrag
   Ziffer 3). Die Kontroll-Eingabe verlangt den ganzen Code: ein falsch abgeschriebener Code
   öffnete später nichts, und die Nutzerin hielte sich für abgesichert. */

// Ein Eingabefeld für den Code — dreimal gebraucht (Kontrolle, Öffnen, Passwortwechsel), einmal geschrieben.
// Anlegen: Schreibweise (24.11.2026): der Hinweis, wie der Code getippt werden darf, steht an jedem Code-Feld (whcCodeNormalisieren).
function _whcCodeFeld(id, label, text) {
  text = text || ((k) => STRINGS[k]);
  const hinweisId = id + '-schreibweise';   // nicht „-hinweis“: whc-kontrolle-hinweis und pw-wechsel-code-hinweis gibt es schon
  return '<label for="' + escapeAttr(id) + '">' + escapeHTML(label) + '</label><input id="' + escapeAttr(id)
    + '" type="text" data-geheimnis="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="'
    + escapeAttr(hinweisId) + '"><p class="einst-hint" id="' + escapeAttr(hinweisId) + '">' + escapeHTML(text('whcCodeFeldHinweis')) + '</p>';
}
/* Ist ein abgeschriebener Code zu kurz oder zu lang, nennt die Meldung die Zahl; bei richtiger Länge null (dann bleibt die
   allgemeine Meldung, beim Öffnen gibt es ohne angezeigten Code keine Stelle, K10). */
function whcLaengeMeldung(eingabe, text) {
  text = text || ((k) => STRINGS[k]);
  const d = WHC_STELLEN + 1 - whcCodeNormalisieren(eingabe).length;
  if (d > 0) return text('whcFehlerZuKurz').replace('{n}', String(d));
  if (d < 0) return text('whcFehlerZuLang').replace('{n}', String(-d));
  return null;
}

/* Wartet auf einen freien Dialog-Host, ui.modal stapelt nicht. Bewusst NICHT die Reihe der Einmal-Dialoge
   (_wennDialogFrei): fn hält das eben gesetzte Passwort in seiner Closure, und eine Reihe ohne Frist hielte es
   unbegrenzt im Arbeitsspeicher. Darum bleibt die Frist von ~10 s; beim Aufgeben fällt die Referenz auf fn, und
   eine Konsolenzeile nennt den Weg, keinen Wert (05.10.2026, vorher still). */
const _WHC_DIALOG_FRIST_VERSUCHE = 40;
function _whcWennDialogFrei(fn, aufgegeben) {
  let halter = fn;
  let versuch = 0;
  const generation = _dialogGeneration;
  const pruefen = () => {
    if (!halter) return;
    // Ein Depot-Reset (Schließen, Hintergrund-Wipe, Eingangsschirm) dazwischen: das Passwort gehört einem geschlossenen Depot.
    if (generation !== _dialogGeneration) { halter = null; return; }
    if (!_modalBelegt()) { const f = halter; halter = null; f(); return; }
    if (++versuch > _WHC_DIALOG_FRIST_VERSUCHE || typeof setTimeout !== 'function') {
      halter = null;
      try { console.warn('whc-angebot-entfaellt', 'dialog-platz-belegt'); } catch (_) {}   // nur der Weg, kein Wert
      // Nicht still: wer nach dem Code weitergeht (Anlegen: Datei-Schritt im WebKit-Tab), geht auch ohne ihn weiter.
      if (typeof aufgegeben === 'function') { try { aufgegeben(); } catch (_) {} }
      return;
    }
    setTimeout(pruefen, 250);
  };
  pruefen();
  return { wartet: () => halter !== null };   // für Proben: hält der Weg noch eine Referenz?
}

// Der Code in Vierergruppen; umbrochen wird nur zwischen den Gruppen, nie in einer (S2, 31.10.2026).
function _whcCodeAnzeigeHTML(code, kacheln) {
  // Gruppen mit Leerzeichen: eine Vierergruppe trägt kein Leerzeichen und bricht darum nur zwischen Gruppen um (auch bei 390 px).
  const gruppen = whcCodeGruppiert(code).split('-');
  // Zielbild 02 (Anlegen, Schritt 2): jede Gruppe als eigene Kachel; der Text bleibt „XXXX XXXX …“ (Leerzeichen zwischen den Kacheln).
  if (kacheln) return '<p class="whc-code whc-code-kacheln" id="whc-code" translate="no">' + gruppen.map((g) => '<span>' + escapeHTML(g) + '</span>').join(' ') + '</p>';
  return '<p class="whc-code" id="whc-code" translate="no">' + escapeHTML(gruppen.join(' ')) + '</p>';
}

/* Schritt 2 des Anlegens (S2, 31.10.2026, Entscheid der Gestaltungsleitung; U2-ADR-430 Nachtrag 31.10.2026): der Code im
   selben Ablauf, ohne vorgeschaltetes Angebot und ohne Ablehnen-Dialog. „Später einrichten“ ist ein Nebenknopf, die Tragweite
   steht im Dialog. Daneben das leere Code-Blatt und das Passwort-Blatt (P09: kein eigener Dialog danach). Eingerichtet wird
   wie in whcCodeZeigen erst nach dem Abtippen; der Code steht nur in diesem Dialog. */
function anlegenCodeSchritt(passwort, danach) {
  // Höchstens einmal weiter, aber immer: auf WebKit im Tab hängt der Datei-Schritt daran (WHC-ANLEGEN-DATEI-OHNE-CODE) — ob Schritt 2
  // eingerichtet, übersprungen, geschlossen, gescheitert oder mangels freiem Dialog entfallen ist.
  let weiterGerufen = false;
  const weiter = () => { if (weiterGerufen) return; weiterGerufen = true; if (typeof danach === 'function') { try { danach(); } catch (_) {} } };
  try {
    if (typeof ui === 'undefined' || !ui.modal || imVorschau() || imSubKontext()) { weiter(); return; }
    _whcWennDialogFrei(() => { try {
      const code = whcCodeErzeugen();
      const blankCodeSheet = handSheetAt('create-code-blank'), passwordSheet = handSheetAt('create-code');
      ui.modal({
        // Zielbild 02: der Titel nennt den Schritt, die Schritt-Leiste steht rechts daneben.
        titelHTML: '<span class="modal-schritt" data-schritt="2">' + escapeHTML(STRINGS.anlegenSchritt2) + '</span>' + escapeHTML(STRINGS.whcAbschnitt),
        koerperHTML:
          '<p class="pw-satz" data-zwei-schritte id="whc-angebot">' + escapeHTML(STRINGS.whcSchrittText) + '</p>' +
          _whcCodeAnzeigeHTML(code, true) +
          // GL C02 (03.11.2026): die beiden Druckknöpfe als eigene Zeile direkt unter dem Code-Kasten, dann eine Überschrift vor dem Abtippen.
          '<div class="whc-druck-zeile">' + (blankCodeSheet ? '<button type="button" class="btn btn-sek btn-klein" id="whc-blatt">' + escapeHTML(blankCodeSheet.button) + '</button>' : '') +
            (passwordSheet ? '<button type="button" class="btn btn-sek btn-klein" id="whc-pw-blatt">' + escapeHTML(passwordSheet.button) + '</button>' : '') + '</div>' +
          '<h3 class="whc-abtippen-titel" id="whc-abtippen-titel">' + escapeHTML(STRINGS.whcAbtippenTitel) + '</h3>' +
          _whcCodeFeld('whc-kontrolle', STRINGS.whcKontrolleLabel) +
          '<p class="einst-hint" id="whc-kontrolle-hinweis" aria-live="polite">' + escapeHTML(STRINGS.whcKontrolleFehlt) + '</p>' +
          '<div id="whc-fehler" class="modal-fehler" role="alert" hidden></div>',
        primaerLabel: STRINGS.whcFertigKnopf,
        onPrimaer: (schliessen) => _whcKontrolleEinrichten(code, passwort, true, schliessen, weiter, { dateiFolgt: true }),
        zweitAktion: { label: STRINGS.whcSpaeterKnopf, textKnopf: true, hinweis: STRINGS.whcSpaeterTragweite, handler: (schliessen) => { schliessen(); weiter(); },
          beimSchliessen: _whcSchritt2Verlassen(weiter) },
        ohneAbbrechen: true, beimSchliessen: 'zweit',
      });
      _whcCodeDialogVerdrahten(code, 'create-code-blank');
      _handSheetButtonWire('whc-pw-blatt', 'create-code');
    } catch (_) { weiter(); } }, weiter);
  } catch (_) { weiter(); }   // Schritt 2 darf den Anlege-Weg nie stören
}

/* WHC-SCHLIESSEN-OHNE-HINWEIS (HOCH, 01.12.2026; U2-ADR-430, Nachtrag 01.12.2026): Kreuz, Escape und Hintergrund verlassen Schritt 2
   wie „Später einrichten“ (Ausgang, Datei-Schritt folgt), aber ohne dass die Tragweite daneben stand. Wer den Code gesehen hat, konnte
   ihn für gültig halten. Darum danach einmal der bestehende Satz whcStatusFehlt als Hinweis, über die Dialog-Reihe erst dann, wenn kein
   Dialog mehr offen ist (solange einer steht, ist der Hinweis-Bereich verdeckt). „Später einrichten“ bleibt still. */
function _whcSchritt2Verlassen(weiter) {
  return (schliessen) => {
    schliessen();
    weiter();
    _wennDialogFrei('whcSchritt2Verlassen', () => { try { ui.toast(STRINGS.whcStatusFehlt, 'warn'); } catch (_) {} });
  };
}

// Kontrolle prüfen, Hülle wickeln, speichern — EIN Weg für Schritt 2 des Anlegens und für whcCodeZeigen.
async function _whcKontrolleEinrichten(code, passwort, geprueft, schliessen, danach, opt) {
  const fehlerEl = document.getElementById('whc-fehler');
  const zeigeFehler = (t) => { if (fehlerEl) { fehlerEl.textContent = t; fehlerEl.hidden = false;
    if (typeof fehlerEl.scrollIntoView === 'function') fehlerEl.scrollIntoView({ block: 'nearest' }); } };   // mobil liegt die Zeile sonst unter dem festen Fußbereich
  const roh = (document.getElementById('whc-kontrolle') || {}).value || '';
  const kontrolle = whcCodeLesen(roh);
  if (kontrolle !== code.slice(0, WHC_STELLEN)) { zeigeFehler(whcKontrolleHinweis(roh, code)); return; }
  const huelleZurueck = _whcHuelleHalten();
  try {
    await whcHuelleWickeln(passwort, kontrolle, { geprueft });
  } catch (e) {
    zeigeFehler(STRINGS.whcPwFalsch);
    return;
  }
  schliessen();
  const standVorher = _sicherungsStandDesDepots();   // derselbe Stand, den _dateiTraegtCodeNicht ändert
  const inDateiVorher = standVorher && standVorher.whcInDatei;
  _dateiTraegtCodeNicht();   // die bisherige Datei trägt diesen Code nicht
  const ergebnis = await zugangsAenderungSpeichern(() => {
    huelleZurueck();
    if (standVorher && standVorher === _sicherungsStandDesDepots()) standVorher.whcInDatei = inDateiVorher;
  });
  const ok = ergebnis === 'gespeichert';
  // Beim Anlegen im internen Modus gibt es keine ältere Datei und keine geschriebene: keine Meldung (im WebKit-Tab folgt der Datei-Schritt).
  if (ok && !(opt && opt.dateiFolgt && internerSpeicherModus())) { try { ui.toast(whcEingerichtetMeldung(), 'ok'); } catch (_) {} }
  try { renderContent(); } catch (_) {}
  const weiter = () => { if (typeof danach === 'function') { try { danach(); } catch (_) {} } };
  // Auf dem Anlege-Weg folgt der Datei-Schritt ohnehin (nachCode); sonst führt der Zugangswechsel zur neuen Datei.
  if ((opt && opt.dateiFolgt) || ergebnis === 'nicht' || ergebnis === 'nur-datei') weiter(); else zugangGeaendertDateiFuehren(weiter);
}

function _whcCodeDialogVerdrahten(code, place) {
  _handSheetButtonWire('whc-blatt', place);   // das leere Blatt; den Code bekommt es nicht
  const ki = document.getElementById('whc-kontrolle');
  const kh = document.getElementById('whc-kontrolle-hinweis');
  if (ki && kh) ki.oninput = () => { kh.textContent = whcKontrolleHinweis(ki.value, code); };
}

/* Nach dem Anlegen: das Angebot, mit dem Passwort, das eben gesetzt wurde. `danach` läuft in jedem
   Fall (eingerichtet, abgelehnt, abgebrochen) — dort folgt das Angebot des Passwort-Blatts. */
/* K2 (30.10.2026): `ablehnenOhneDialog` lässt „Später einrichten“ ohne den eigenen Ablehnen-Dialog weitergehen. Standard
   aus, bis der Nachtrag zu U2-ADR-430 Ziffer 2 entschieden ist; dann steht die Tragweite neben dem Knopf. */
var WHC_ABLEHNEN_OHNE_DIALOG = false;
function wiederherstellungAnbieten(passwort, danach) {
  const weiter = () => { if (typeof danach === 'function') { try { danach(); } catch (_) {} } };
  try {
    if (typeof ui === 'undefined' || !ui.modal || imVorschau() || imSubKontext()) { weiter(); return; }
    _whcWennDialogFrei(() => {
      ui.modal({
        titel: STRINGS.whcAbschnitt,
        koerperHTML: '<p class="modal-text" id="whc-angebot">' + escapeHTML(STRINGS.whcAnbietenText) + '</p>',
        primaerLabel: STRINGS.whcEinrichtenKnopf,
        onPrimaer: (schliessen) => { schliessen(); whcCodeZeigen(passwort, weiter); },
        zweitAktion: { label: STRINGS.whcOhneCodeKnopf, handler: (schliessen) => { schliessen(); if (WHC_ABLEHNEN_OHNE_DIALOG) weiter(); else _whcAblehnenFragen(passwort, weiter); } },
        ohneAbbrechen: true, beimSchliessen: 'zweit',
      });
    });
  } catch (_) { weiter(); }   // ein Angebot darf den Anlege-Weg nie stören
}

// Der eigene, benannte Schritt der Ablehnung — mit der Tragweite (Ziffer 2).
function _whcAblehnenFragen(passwort, weiter) {
  ui.modal({
    titel: STRINGS.whcAblehnenTitel,
    koerperHTML: '<div class="modal-warnung" data-schutz role="note" id="whc-tragweite">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
      '<div>' + escapeHTML(STRINGS.whcAblehnenTragweite) + '</div></div>',
    primaerLabel: STRINGS.whcEinrichtenKnopf,
    onPrimaer: (schliessen) => { schliessen(); whcCodeZeigen(passwort, weiter); },
    zweitAktion: { label: STRINGS.whcOhneCodeKnopf, warnung: true, handler: (schliessen) => { schliessen(); weiter(); } },
    ohneAbbrechen: true, pflicht: true,
  });
}

/* Zeigt einen frisch erzeugten Code, lässt ihn zur Kontrolle eintippen und wickelt erst dann die
   Hülle. Ohne `passwort` (Einstellungen) fragt der Dialog es ab und prüft es gegen das Depot. */
function whcCodeZeigen(passwort, danach) {
  const code = whcCodeErzeugen();
  const mitPw = typeof passwort !== 'string';
  const codeSheet = handSheetAt('code-shown');
  ui.modal({
    titel: STRINGS.whcZeigenTitel,
    koerperHTML:
      textElement('p', '', STRINGS.whcZeigenText) +
      _whcCodeAnzeigeHTML(code) +
      '<div class="modal-warnung" data-schutz role="note">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
        '<div><strong id="whc-nicht-zum-passwort">' + escapeHTML(STRINGS.whcNichtZumPasswort) + '</strong> ' +
        escapeHTML(STRINGS.whcNichtZumPasswortText) + '</div></div>' +
      (codeSheet ? '<p><button type="button" class="btn btn-sek" id="whc-blatt">' + svgIcon(ICONS.fileText) + ' ' + escapeHTML(codeSheet.button) + '</button></p>' : '') +
      _whcCodeFeld('whc-kontrolle', STRINGS.whcKontrolleLabel) +
      // Abnahme (28.09.2026): dass Einrichten erst nach dem Abtippen des Codes geht, ist Absicht — jetzt sagt der Hinweis es.
      '<p class="einst-hint" id="whc-kontrolle-hinweis" aria-live="polite">' + escapeHTML(STRINGS.whcKontrolleFehlt) + '</p>' +
      (mitPw ? '<label for="whc-pw">' + escapeHTML(STRINGS.whcPwLabel) + '</label>' +
        '<input id="whc-pw" type="password" autocomplete="current-password">' : '') +
      '<div id="whc-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.whcKontrolleKnopf,
    onAbbrechen: () => { if (typeof danach === 'function') { try { danach(); } catch (_) {} } },
    onPrimaer: (schliessen) => _whcKontrolleEinrichten(code, mitPw ? ((document.getElementById('whc-pw') || {}).value || '') : passwort,
      !mitPw, schliessen, danach),
  });
  _whcCodeDialogVerdrahten(code, 'code-shown');
}

/* K10 (30.10.2026): die erste abweichende Stelle des abgetippten Codes, ab 0, gelesen wie whcCodeLesen (Groß/klein,
   Trenner egal, O als 0, I/L als 1). -1 heißt gleich, null heißt zu kurz. Nur für die Probe beim Anlegen, solange der
   Code auf dem Bildschirm steht; beim Öffnen gibt es nie eine Stelle. */
function whcProbeStelle(eingabe, code) {
  const s = whcCodeNormalisieren(eingabe);
  const soll = String(code || '');
  if (s.length < soll.length) return null;
  for (let i = 0; i < soll.length; i++) if (s[i] !== soll[i]) return i;
  return s.length === soll.length ? -1 : soll.length;
}

// Was dem abgetippten Code noch fehlt — leer, unvollständig, falsch oder richtig (Abnahme 28.09.2026).
function whcKontrolleHinweis(eingabe, code) {
  const roh = whcCodeNormalisieren(eingabe);
  if (!roh) return STRINGS.whcKontrolleFehlt;
  const soll = WHC_STELLEN + 1;
  if (roh.length < soll) return STRINGS.whcKontrolleTeil.replace('{n}', String(soll - roh.length));
  if (whcCodeLesen(eingabe) === code.slice(0, WHC_STELLEN)) return STRINGS.whcKontrolleStimmt;
  // K10 (30.10.2026): nur hier, in der Probe beim Anlegen, steht der Code ohnehin auf dem Bildschirm.
  const stelle = whcProbeStelle(eingabe, code);
  return (stelle !== null && stelle >= 0 && stelle < code.length)
    // Gruppe und Stelle, wie der Code angezeigt ist (Wortlaut Marketing 31.10.2026).
    ? STRINGS.whcKontrolleStelle.replace('{g}', String(Math.floor(stelle / WHC_GRUPPE) + 1)).replace('{p}', String(stelle % WHC_GRUPPE + 1))
      .replace('{z}', code[stelle]) : STRINGS.whcKontrolleFalsch;
}

function _whcEntfernenFragen() {
  rueckfrageUnumkehrbar({
    titel: STRINGS.whcEntfernenTitel,
    koerperHTML: '<div class="modal-warnung" data-schutz role="note" id="whc-entfernen-kopien">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
      '<div>' + escapeHTML(STRINGS.whcEntfernenText) + '</div></div>',
    bestaetigenLabel: STRINGS.whcEntfernenKnopf,
    onBestaetigen: async (schliessen) => {
      const huelleZurueck = _whcHuelleHalten();
      whcHuelleEntfernen();
      schliessen();
      const ergebnis = await zugangsAenderungSpeichern(huelleZurueck);
      if (ergebnis === 'gespeichert') { try { ui.toast(STRINGS.whcEntfernt, 'ok'); } catch (_) {} }
      try { renderContent(); } catch (_) {}
      if (ergebnis !== 'nicht' && ergebnis !== 'nur-datei') zugangGeaendertDateiFuehren();   // die bisherige Datei öffnet sonst weiter mit dem Code
    },
  });
}

// Einstellungen: der Zustand ist sichtbar (Ziffer 7), mit dem Satz, der ihn nennt.
function whcAbschnittHTML() {
  const da = whcHuelleVorhanden();
  const codeSheet = handSheetAt('settings-code');
  return _einstAbschnittHTML('wiederherstellung', STRINGS.whcAbschnitt, da ? STRINGS.whcKurzEingerichtet : STRINGS.whcKurzFehlt,
    '<p class="einst-hint" id="whc-status">' + escapeHTML(da ? STRINGS.whcStatusEingerichtet : STRINGS.whcStatusFehlt) + '</p>' +
    '<button type="button" class="btn btn-sek" id="einst-whc-einrichten">' + svgIcon(ICONS.shield) + ' ' +
      escapeHTML(da ? STRINGS.whcNeuKnopf : STRINGS.whcEinrichtenKnopf) + '</button>' +
    (da ? ' <button type="button" class="btn btn-sek" id="einst-whc-entfernen">' + escapeHTML(STRINGS.whcEntfernenKnopf) + '</button>' : '') +
    // Anlegen: Schreibweise (24.11.2026): das leere Code-Blatt jederzeit; den Code selbst zeigt die Anwendung nicht noch einmal.
    (codeSheet ? ' <button type="button" class="btn btn-sek" id="einst-whc-blatt">' + escapeHTML(codeSheet.button) + '</button>' : '') +
    (da ? '<p class="einst-hint" id="whc-nicht-nochmal">' + escapeHTML(STRINGS.whcNichtNochmalSatz) + '</p>' : ''));
}

/* ── Vorschau-/Umsehen-Flows ──────────────────────────────────────────────── */
// Passwortloser Eintritt: erzeugt das flüchtige Vorschau-Depot und betritt die App.
// Vom Startseiten-Knopf „Erst einmal umsehen — ohne Anmeldung" gerufen.
function flowVorschauBetreten() {
  vorschauDepotErzeugen();
  beispielAngabenEinsetzen();   // Befund U1: „Erst umsehen“ zeigt ein gefülltes, erfundenes Beispiel
  betreteApp();                 // zeigt die leere Struktur (Sektoren, Wizards, Systematik)
}
// Zustandsabhängige Spar-Erinnerung im Vorschau-Modus: erscheint NUR, sobald Daten
// eingetragen sind (Sichtbarkeit gated in renderContent). Ruhiger Streifen + EIN dezenter
// Sicher-Knopf „Jetzt sichern" (Umriss/btn-sek) — kein wuchtiger Vollblock. Verdrahtet
// ohne Aufrufer seit dem Rückbau des Vorschau-Passwortwegs (07.11.2026); in der Umschau gibt es keine Daten.
function vorschauBannerHTML() {
  return '<div class="vorschau-banner">' +
    '<span class="vorschau-banner-text">' + svgIcon(ICONS.shield, 'iconText') + ' ' + escapeHTML(STRINGS.vorschauBannerUngesichert) + '</span>' +
    '<button class="btn btn-sek vorschau-sichern-knopf" id="vorschau-anlegen">' + escapeHTML(STRINGS.vorschauSichernKnopf) + ' ' + svgIcon(ICONS.chevronRight) + '</button>' +
    '</div>';
}
// D35 Commit 2 / D38 — dedizierter Pfad „eigenes Depot aus Sub-Wunsch": Der Link „Passwort jetzt
// setzen →" (am deaktivierten „Sub-Depot anlegen" in Lage A) führt BEWUSST zur Eigen-Depot-
// Einrichtung. D38: Das ist KEIN Panik-Pfad, sondern bewusste Einrichtung → wie „Depot anlegen"
// MIT Vorname+Nachname (gemeinsame Eingabe, Min-8), danach Auto-Save (wie zuvor) und Rückführung
// zur Sub-Depot-Rückfrage.
function flowEigenesDepotAusSubWunsch() {
  if (imVorfuehrung()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Übergang
  let pwFuerCode = null;   // U2-ADR-430: das eben gesetzte Passwort, nur bis zum Angebot des Codes
  bearbeitungSpeichern();
  _depotIdentitaetUndPasswortAbfragen({
    sub: false,
    titelHTML: '<span class="modal-logo">' + _vdBildmarkeHTML('logo-svg') + '</span>' + escapeHTML(anlegenDialogTitel()),
    primaerLabel: anlegenPrimaerLabel(),
    warnung: true,
    // Nr. 1 (Wortlaute zur Freigabe, 09.08.2026): der Datei-Dialog folgt gleich nach diesem Absenden
    // (_dateizielFuerAnlegenSichern) — die Bürgerin soll das vorher wissen, nicht erst den OS-Picker sehen.
    unterHinweis: anlegenSpeicherHinweis(),
    // U2-ADR-169 ENTFALLEN (24.08.2026, CW-2): die Auswahl kam vom Kanzlei-/Institutions-
    // Anlass für den bereichssatz-Mechanismus (U2-ADR-160, unverändert) — nicht vom Anlegen
    // einer Bürgerin. Wer ein eigenes Depot einrichtet, will nichts vorab abwählen; die Frage
    // „wirkte doppelt" (Testrunde), weil der Anlass gerade schon gewählt wurde. Die Auswahl-
    // Oberfläche (`_bereichssatzAuswahlHTML`/`_bereichssatzAuswahlLesen`) bleibt im Kern stehen,
    // bekommt hier nur keinen Aufrufer mehr — bereit für einen künftigen, eigenen Kanzlei-/
    // Institutions-Anlage-Weg, der heute nicht existiert.
    onFertig: async ({ vorname, nachname, passwort, bereichssatz }) => {
      const vorschauUebernommen = await _ankerAusIdentitaetFinalisieren(vorname, nachname, passwort, bereichssatz);
      if (vorschauUebernommen === null) throw _anlegenAbgebrochenFehler();   // Zug 1: kein Dateiziel → kein Depot
      if (vorschauUebernommen) ui.toast(STRINGS.vorschauUebernahmeHinweis, 'ok');
      // Auto-Save: verschlüsselte Datei auf den Stick.
      await speichernOderFehlschlagMarkieren();
      pwFuerCode = passwort;
    },
    nachher: () => {
      try { renderTopbar(); } catch (_) {}
      try { renderContent(); } catch (_) {}
      const pw = pwFuerCode; pwFuerCode = null;
      // U2-ADR-430: auch dieser Weg legt ein Depot an — erst das Angebot des Codes, dann die bewusste Rückführung
      // („Ihr Vivodepot ist eingerichtet … [Ja]/[Später]").
      wiederherstellungAnbieten(pw, flowSubDepotNachAnker);
    },
  });
}
// D35 Commit 3 — Rückführung nach erfolgreicher Anker-Setzung aus dem Sub-Wunsch: zuerst
// die bewusste Rückfrage, NICHT direkt der Sub-Dialog. Greift NUR auf diesem Pfad (Continuation),
// nicht bei regulärer Erst-Passwort-Setzung (D1/D2/D3). „Ja" → echter Sub-Dialog; „Später" → Sicht.
function flowSubDepotNachAnker() {
  ui.modal({
    titel: STRINGS.subRueckfrageTitel,
    koerperHTML: textElement('p', '', STRINGS.subRueckfrageText),
    primaerLabel: STRINGS.subRueckfrageJa,
    onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); flowSubDepotAnlegen(); },
    zweitAktion: {
      label: STRINGS.subRueckfrageSpaeter,
      handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); },
    },
    // „Später" IST der Nein-Weg. Der eingebaute „Abbrechen" stand daneben und tat exakt
    // dasselbe — zwei Knöpfe für eine Handlung, die die Bürgerin vor eine Scheinwahl stellten.
    ohneAbbrechen: true,
  });
}
// Vorschau verwerfen und zur Startseite — reiner Sicht-Wechsel (kein echtes Depot, keine Krypto).
// Gemeinsamer harter In-Memory-Reset: data + Session-Schlüssel/Salts + Sicht-Zustand auf Default.
// KEIN DOM/Render hier — das übernimmt seit 20.07.2026 zentral _eingangsschirmDomAufraeumen(),
// von renderWelcome() gerufen (Weg 1, Eingangsschirm). Vorher stand nur dieser
// Kommentar für den Anspruch „kein wiederherstellbarer Rest" — nie geprüft, nie eingelöst
// (Teardown-Befund 20.07.2026). Diese Funktion bleibt bewusst DOM-frei; die Aufräumung sitzt
// jetzt zentral, nicht bei den Aufrufern.
// Nach diesem Reset bleibt NICHTS Wiederherstellbares im Speicher (die D2-Vorgabe „kein Halb-Zustand").
//
// U2-ADR-103 (26.07.2026) — PRÄZISIERT, weil die Zusage bis dahin mehr behauptete als der Code hielt:
// vier Halter blieben stehen (`sessionSubKeys` mit CryptoKey UND entschlüsseltem Sub-Inhalt,
// `_ankerData` mit dem ganzen Anker-Depot im Klartext, `_ankerAkteur`, `aktiverSubKontext`).
// Jetzt gilt der Satz für DIESE Funktion wirklich — sie leert alles Genannte.
//
// WAS ER NICHT ZUSAGT, benannt statt verschwiegen: Beim Hintergrundwechsel (Politik A, siehe den
// Wipe an `visibilitychange → hidden`) greift der Reset nur, wenn NICHTS Ungespeichertes offen ist.
// Sind Änderungen offen, bleibt der Bearbeiten-Zustand bewusst im RAM — das ist die benannte
// Rest-Exposition, und sie ist der Preis dafür, dass ein Wipe keine Bürgerdaten vernichtet
// (`data` ist die einzige Kopie; der Autosave schreibt nur RAM).
//
// U2-ADR-185 (01.09.2026) — DIESE ZUSAGE IST NEU GEFASST, nicht stillschweigend gelockert.
// Sie gilt für DIESE FUNKTION unverändert wörtlich: der Reset leert jetzt zusätzlich die drei
// Wiedereintritts-Halter (`_gehaltenerUmschlag`, `_wipeStelle`, `_wipeErklaerungZeigen`) — jeder
// Aufrufer, der hier hindurchgeht, hinterlässt danach nichts, woraus sich etwas wiederherstellen
// liesse. GENAU EIN Aufrufer weicht ab, sichtbar und benannt: `_hintergrundWipeVielleicht()`
// liest Umschlag und Navigations-Stelle VOR dem Reset in lokale Variablen und setzt sie DANACH
// wieder ein. Über diesen einen Weg überlebt also der VERSCHLÜSSELTE Umschlag (Chiffrat +
// Parameter, ohne jeden Schlüssel) und eine Navigations-Kennung — nichts vom Passwort
// Abgeleitetes, kein Klartext, kein Feldwert. Warum das dort nötig und vertretbar ist, steht
// vollständig am Halter-Block unten; die Alternative wäre gewesen, die Zusage hier weiter
// wörtlich zu behaupten und die Ausnahme zu verschweigen.

/* ══ U2-ADR-185 — was für den Wiedereintritt gehalten wird ═══════════════════════════════
   DREI Halter, alle NUR im Arbeitsspeicher. Kein localStorage, kein sessionStorage, kein
   IndexedDB-Schreiben: ein Neuladen der Seite löscht sie restlos, wie den Sprachschalter
   und den Nachtmodus (dieselbe Linie, s. Kommentar an PRE_DEPOT_EN).

   `_gehaltenerUmschlag` — der zuletzt GELADENE oder GESCHRIEBENE Umschlag, also Chiffrat plus
   die Parameter, die zum Aufschliessen nötig sind. WARUM das keine Aufweichung ist: Chiffrat
   ohne Schlüssel ist Rauschen, und der Schlüssel ist genau das, was der Wipe räumt. Dieselbe
   Datei liegt ohnehin auf der Platte — ein Angreifer bekäme dort dasselbe Chiffrat.
   WARUM ER NÖTIG IST: ohne ihn müsste ein aus einer DATEI geöffnetes Depot nach dem Wipe erneut
   gesucht werden; ein interner Stand käme aus IndexedDB zurück, ein Datei-Depot nicht.
   WAS BEWUSST NICHT ZUSÄTZLICH GEHALTEN WIRD: die Salts. Der Umschlag trägt sie selbst
   (`pbkdf2.salt`, `depotSalt`, `depotUUID` — s. depotSerialisierenV3/V4); sie daneben noch
   einmal zu halten wäre ein zweites Stück ohne Zugewinn. `depotLaden` liest sie beim Öffnen
   aus dem Umschlag, wie bei jeder Datei auch.
   WAS UNVERÄNDERT VOLLSTÄNDIG GERÄUMT WIRD (nichts vom Passwort Abgeleitetes bleibt liegen):
   `data`, `_ankerData`, `sessionSubKeys` (Schlüssel UND entschlüsselter Sub-Inhalt),
   `sessionHkdfKey`, `sitzungsAkteur`, `_ankerAkteur`, `aktiverSubKontext` — s. der Reset unten.
   IMMER der ANKER, nie ein Sub-Inhalt: `depotLaden` wird für einen Sub-Kontext nie aufgerufen
   (der betritt über `subKontextBetreten`, das `data` direkt aus bereits entsiegelten
   Session-Schlüsseln setzt); und beide Schreib-Stellen (`depotInDateiSichern`/
   `depotInternSichern`) übergeben im Sub-Kontext `_ankerData` ausdrücklich an die Serialisierung
   (SUB-SICHERN-FENSTER, 02.11.2026) — der Umschlag, der hier ankommt, ist also immer der Anker-Umschlag.

   `_wipeStelle` — die reine Navigations-Stelle (Ansicht, Bereich, Situation, Wizard-Schritt).
   KEINE Inhalte: hier steht kein Feldwert, kein Name, kein Eintrag, nur woraufhin gezeigt wurde.

   `_wipeErklaerungZeigen` — ob der Sperrschirm den EINEN erklärenden Satz trägt. Nur nach einem
   Wipe wahr, nie beim regulären Öffnen über denselben Schirm. */
let _gehaltenerUmschlag = null;
let _wipeStelle = null;
let _wipeErklaerungZeigen = false;

/* Merkt den Umschlag, der GERADE den gültigen Stand trägt. Drei Aufruf-Arten, alle an der
   Stelle, an der der Umschlag ohnehin schon in der Hand liegt:
   • beim LADEN (`depotLaden`) — der eine Trichter hinter allen drei Öffnen-Wegen,
   • beim SCHREIBEN (`depotInIdbSichern`, `depotHerunterladen`) — sonst hielte ein Wipe nach
     einem Speichern den ÜBERHOLTEN Ladestand, und die Bürgerin fände nach dem Entsperren ihre
     seither gesicherte Arbeit nicht wieder. Der Satz „Es ist nichts verlorengegangen" wäre dann
     falsch, und zwar still. */
function _umschlagMerken(umschlag) {
  if (umschlag && typeof umschlag === 'object') _gehaltenerUmschlag = umschlag;
}
/* Der Rückweg „Doch neu anfangen" und der reguläre Reset: alles Gehaltene fällt. */
function _wiedereintrittVerwerfen() {
  _gehaltenerUmschlag = null; _wipeStelle = null; _wipeErklaerungZeigen = false;
}
/* Liest die Navigations-Stelle, BEVOR der Reset sie auf den Standard zurückstellt. Reine
   Kennungen, keine Objekte aus `data` — was hier hineingerät, ist eine Bereichs-/Situations-/
   Wizard-ID und ein Zahlenindex. */
function _stelleLesen() {
  return {
    ansicht: aktiveAnsicht,
    sektorId: aktiverSektorId,
    situationId: aktiveSituationId,
    wizardId: aktiverWizardId,
    schrittIndex: wizardSchrittIndex,
  };
}
/* Fährt die gemerkte Stelle wieder an — NACH `betreteApp()`, das selbst `oeffneSektor()` ruft
   und die Ansicht sonst wieder auf 'sektor' zöge.

   JEDE Angabe wird gegen den GERADE GELADENEN Bestand geprüft, nicht geglaubt: ein Bereich kann
   seit dem Wipe fehlen (anderes Depot, abgemeldetes Bereichs-Modul), ein Wizard-Schritt kann
   unsichtbar geworden sein. Was nicht mehr existiert, fällt still auf den Standard zurück —
   das ist der Fall, der in der Praxis zuerst auffällt, und er darf nicht werfen.
   Ansichten ohne eigenen, nebenwirkungsfreien Einstieg (Mappe, Prüftermine, Übergabe-Protokoll,
   Anfrage …) werden bewusst NICHT wiederhergestellt: sie führen ihren Zustand ausserhalb dieser
   fünf Kennungen, und ein halb angefahrener Weg wäre schlechter als der Bereichs-Standard. */
/* Start nach dem Öffnen eines vorhandenen Depots (Umbau U-3, A01): die Übersicht, wie im Desktop-Dummy; sie trägt die Anlässe.
   Das Anlegen öffnet weiter „Erledigen“ (flowDepotAnlegen), ein Wiedereintritt nach dem Wipe die gemerkte Stelle.
   Probe: tests/umbau-uebersicht-seite.test.js [U-3·Start]. */
function _startNachOeffnen() {
  if (_wipeStelle || !data) return;
  oeffneEintragenUebersicht();
}
function _stelleNachWiedereintrittAnfahren() {
  const s = _wipeStelle;
  _wipeStelle = null;
  if (!s || !data) return;
  try {
    if (s.sektorId && bereicheAlle().some((b) => b && b.id === s.sektorId)) oeffneSektor(s.sektorId);
    if (s.ansicht === 'verwaltung') oeffneVerwaltung();
    else if (s.ansicht === 'kartenraster') oeffneEintragenUebersicht();
    else if (s.ansicht === 'situation' && s.situationId && SITUATION_BY_ID[s.situationId]) oeffneSituation(s.situationId);
    else if (s.ansicht === 'wizard' && s.wizardId && WIZARD_BY_ID[s.wizardId]) {
      if (wizardLauf(s.wizardId)) {   // startet am ersten Schritt; scheitert still und sicher
        const sichtbar = wizardSichtbareIndizes(WIZARD_BY_ID[s.wizardId]);
        if (sichtbar.indexOf(s.schrittIndex) >= 0) { wizardSchrittIndex = s.schrittIndex; renderContent(); }
      }
    }
  } catch (_) { /* eine Stelle wiederzufinden darf den Eintritt nie brechen */ }
}

function _depotSpeicherZuruecksetzen() {
  data = null;
  /* U2-ADR-103 Teil 1 — die VIER Halter, die der Reset bis 26.07.2026 übersah, obwohl der
     Kommentar oben „NICHTS Wiederherstellbares" zusagt. Gemessen an dem Tag: `sessionSubKeys`
     hielt CryptoKey UND entschlüsselten Sub-Inhalt, `_ankerData` das komplette Anker-Depot im
     Klartext, solange ein Sub-Kontext offen war; `sessionSubKeys.clear()` kam im Kern 0× vor.
     Zur Lücke gab es keine Notiz — eine absolute Zusage mit undokumentiertem Loch.

     WARUM NICHT subKontextVerlassen(): die Funktion ist async und VERSIEGELT NEU (sie sichert die
     Bearbeitung in den Umschlag). Beim Verwerfen ist das gegenstandslos — und ein `await` machte
     diesen Reset async, was seine drei synchronen Aufrufer nicht erwarten. Also Referenzen direkt.

     REIHENFOLGE IST TRAGEND: `subKontextBetreten` setzt `data = sess.inhalt` — dasselbe Objekt.
     Ein `clear()` allein wäre Theater, solange `data` oder `_ankerData` darauf zeigen; erst wenn
     ALLE Referenzen fallen, ist der Klartext unerreichbar. `data` ist eine Zeile darüber genullt. */
  sessionSubKeys.clear();
  _ankerData = null; _ankerAkteur = null; aktiverSubKontext = null; _subNurLesendAktiv = false;
  _ankerNeuereFassung = null; _subNeuereFassung.clear();   // Versionstor: ein neues Depot beginnt beschreibbar
  _ankerMigrationFehler = null; _subMigrationFehler.clear(); _migrationFehler = null;   // IMPORT A6: ebenso nach einem Migrationswurf
  // U2-ADR-185: die drei Wiedereintritts-Halter fallen hier mit — s. der neu gefasste
  // Zusage-Absatz oben. Nur `_hintergrundWipeVielleicht()` setzt zwei davon danach wieder ein.
  _wiedereintrittVerwerfen();
  aktuelleSalt = null; aktuelleDepotSalt = null; aktuelleDepotUUID = null; aktuelleUmschlagFremdfelder = null; _whcHuelle = null; _sitzungSchluesselUngewiss = false; _ankerUeberFach = false;
  VdCrypto.sitzungBeenden(); sitzungsAkteur = null;
  kontextZustandZuruecksetzen();     // Assistent, Zusammenstellung, Suchtreffer: auch Eingetipptes, das nie ins Depot kam (20.12.2026)
  _subSelbstZuruecksetzen();
  clearTimeout(_autosaveAnsageTimer);   // sonst sagt er nach der Sperre noch einen Feldnamen an
  _autosaveAnsageFelder = []; _autosaveAnsageOhneName = false;
  aktiveAnsicht = 'sektor';
  _verlaufSchluessel = null;   // Verlauf je Ansicht: ein neu geöffnetes Depot legt seinen Boden neu
  aktiveSituationId = null;
  aktiverWizardId = null; wizardSchrittIndex = 0; wizardFehlerGrund = null;
  aktiverSektorId = (bereicheAlle()[0] && bereicheAlle()[0].id) || null;
  _ungespeicherteAenderungen = 0;   // D40/D41: RAM verworfen → Zähler zurück
  _aktuelleDateiSicherung = false;  // Stück 1: kein Datei-Signal für eine neue/leere Sitzung
  _dateiVerlustQuittiert = false;   // Stück 2: Verlust-Quittung zurück
  _letzteDateiSicherungUnbestaetigt = false; _letzterDownloadIso = null;   // die offene Frage nach der Datei gehört zu diesem Depot, nicht zum nächsten
  dateiBindungZuruecksetzen();      // Stück 3: Handle/Name der laufenden Sitzung lösen
  _d37HinweisGezeigt = false;        // D37: Show-once-State pro Sitzung zurücksetzen
  _dialogReiheLeeren();             // Einmal-Dialoge in Reihe und ihre Spur gehören zum Depot: nach Schließen oder Wipe erscheint keiner mehr
  if (Modus.aktuell() !== 'anker') Modus._setzeIntern('anker');
  // U2-ADR-182 Task 4 (28.08.2026): Branding-CSS gehört zu genau EINEM Depot —
  // ohne diesen Reset bliebe das Branding der vorigen Institution stehen und blutete beim
  // Wechsel (z. B. privates deutsches + Pro-ungarisches Depot auf demselben Gerät, derselbe
  // Subdomain-Sitzung) ins nächste Depot durch. brandingAnwenden(null, ...) ist der Reset-Weg —
  // räumt zuvor gesetzte Werte weg, statt nur keine neuen zu setzen.
  // „White Label bis ins PDF" (10.09.2026): reiner `null`-Reset wäre für ein
  // KONFEKTIONIERTES Branding-Produkt falsch — er räumte den Partner-Look weg und zeigte
  // zwischen zwei Depots kurz Vivodepots native Marke. _letztesBrandingOderAbWerk(null) fällt
  // auf _AB_WERK_BRANDING zurück (die Rangfolge-Basis dieses Produkts), nicht auf hartes `null`.
  // KEIN Aufruf des Kopfzeilen-Anwenders hier (U2-ADR-297, Fall 2): die Kopfzeilenfarbe
  // ist die PRODUKT-Konfiguration aus vorDepotKonfigurationAnwenden() (einmalig beim Boot,
  // s. booteEingang()) — konstant für die ganze Sitzung, ändert sich nie je nach geöffnetem/
  // geschlossenem Depot. Anders als brandingAnwenden/_markeAnzeigeAnwenden (Fall 1, In-Depot
  // angedockt, wechselt mit dem Depot) gibt es hier nichts zurückzusetzen.
  try { brandingAnwenden(_letztesBrandingOderAbWerk(null)); } catch (_) {}
  try { _markeAnzeigeAnwenden(_letztesBrandingOderAbWerk(null)); } catch (_) {}
  // C3 Zug 2 (07.09.2026) — dasselbe Leck, dieselbe Ursache: erscheinungAnwenden(null) räumt
  // die fünf --fs-role-*-Werte der geschlossenen Institution weg, statt sie ins nächste Depot
  // durchbluten zu lassen.
  try { erscheinungAnwenden(null); } catch (_) {}
  // U2-ADR-188: dasselbe Leck wie beim Branding, eine Zeile darüber — nur für die fünf
  // Modul-Registries statt CSS. Ohne diesen Reset zeigte das NÄCHSTE, unbeteiligte Depot
  // (auch ein frisch angelegtes) die Bereiche/Textsätze/Rechtsraum-Typen/Institutions-Arten
  // des GERADE GESCHLOSSENEN — live nachgestellt: neues Depot B trug den Sektor eines
  // längst geschlossenen Depots A in der Sidebar (01.09.2026). `data` ist hier
  // bereits null (s. o.) — _alleModulRegisterAusDepotAnmelden(null) leert darum statt
  // aufzubauen (dieselbe Funktion wie beim Sub-Kontext-Wechsel, s. dort).
  try { _alleModulRegisterAusDepotAnmelden(null); } catch (_) {}
}
// U2-ADR-103-Nachtrag (31.08.2026) — die Frist vor Politik A. Abwägung wörtlich: "Oma
// Erna, die rumläuft und die Papiere zusammensucht, und genervt ist, wenn sie aller 5 Minuten
// das PW eingeben muss" gegen die Rest-Exposition eines offenen Depots. 30 Minuten HINTERGRUND
// (nicht Untätigkeit — s. _hintergrundBeginnen) sind der gewählte Mittelweg: kurz aus dem Zimmer
// oder in eine andere App wechseln bleibt folgenlos, ein liegengelassenes/vergessenes Gerät wird
// binnen einer halben Stunde kalt. Änderbar, ohne den Mechanismus zu verstehen — nur diese Zahl anfassen.
const HINTERGRUND_WIPE_FRIST_MS = 30 * 60 * 1000;
let _hintergrundSeit = null;         // Date.now() beim letzten Wechsel nach "hidden", sonst null
let _hintergrundWipeTimer = null;    // setTimeout-Handle, solange die Frist läuft

/* U2-ADR-103 Teil 2 — Politik A, der Hintergrund-Wipe. Bewusst auf TOP-LEVEL und benannt, nicht
   als Lambda in der Listener-Verdrahtung: eine block-lokale Pfeilfunktion wäre von der Suite nicht
   erreichbar, und ein Sicherheits-Pfad ohne gekoppelte Probe ist nach §7.5 keiner. */
function _hintergrundWipeVielleicht() {
  // Jeder Aufruf (Fristablauf, sofortiges pagehide, Aufhol-Prüfung bei Rückkehr) räumt eine
  // laufende Frist zuerst ab — sonst könnte ein späterer Timer auf einen längst neuen Zustand
  // feuern (Kaltstart-Fall, s. Kommentar an _hintergrundBeginnen).
  if (_hintergrundWipeTimer) { clearTimeout(_hintergrundWipeTimer); _hintergrundWipeTimer = null; }
  _hintergrundSeit = null;
  if (!data && sessionSubKeys.size === 0) return;    // nichts offen — nichts zu tun
  if (_ungespeicherteAenderungen > 0) return;        // Politik A: kein Datenverlust
  // Nachtrag (Gesamtumbau 08.08.2026, Zug 4): ein Zähler von 0 heißt „keine offene Änderung",
  // NICHT „nichts riskiert" — ein Mirror-Fehlschlag (z. B. beim Passwort-Wechsel) rührt den Zähler
  // bewusst nicht an, hinterlässt aber einen Stand, der noch nicht wirklich gesichert ist. Dieselbe
  // Bedingung wie schliessenWarnungNoetig(), kein neuer Mechanismus: ein Fehlschlag ist kein
  // sicherer Moment zum stillen Wegräumen.
  if (_letzterSpeicherFehlgeschlagen) return;
  /* U2-ADR-185 — DIE EINE benannte Ausnahme von der „NICHTS Wiederherstellbares"-Zusage des
     Resets (s. dort, neu gefasster Absatz). Beides wird VOR dem Reset in lokale Variablen
     gelesen und DANACH wieder eingesetzt: der verschlüsselte Umschlag (Chiffrat + Parameter,
     kein Schlüssel) und die reine Navigations-Stelle. Nichts vom Passwort Abgeleitetes ist
     dabei — `sessionHkdfKey`, `sessionSubKeys` und der Klartext fallen unverändert. */
  const _haltUmschlag = _gehaltenerUmschlag;
  const _haltStelle = _stelleLesen();
  _depotSpeicherZuruecksetzen();
  _gehaltenerUmschlag = _haltUmschlag;
  _wipeStelle = _haltStelle;
  _wipeErklaerungZeigen = true;   // nur hier — der Sperrschirm erklärt sich NUR nach einem Wipe
  // Fund (31.08.2026, Sub-Depot-Klick-Freeze): renderWelcome() räumt den DOM (_eingangsschirmDom-
  // Aufraeumen) nur, wenn IHR EIGENER Wächter beim Aufruf noch `data` truthy vorfindet — genau
  // das ist hier nicht mehr der Fall, `data` steht seit der Zeile darüber auf null. Verlassen auf
  // renderWelcome() allein ließ Name/Foto/Ansicht unverändert im Markup stehen, während die Sitzung
  // technisch schon tot war (#content vor/nach Wipe byte-identisch gemessen). Darum hier direkt,
  // nicht mehr über den defekt gewordenen Umweg:
  _eingangsschirmDomAufraeumen();
  // Auflage (31.08.2026, Sub-Kontext-Probe): #content ist nicht die einzige Stelle mit
  // Sitzungs-Resten — die Topbar trägt bei Verlassen eines Sub-Kontexts den zuletzt betretenen
  // Namen unsichtbar weiter (die Kontextzeile #sub-kontext-text, s. renderTopbar()-Fund zur selben
  // Zeile). `renderTopbar()` baut sie gegen den jetzt schon zurückgesetzten Zustand neu auf —
  // `imSubKontext()` ist nach `_depotSpeicherZuruecksetzen()` oben false, der else-Zweig dort
  // räumt Name/aria-label mit ab.
  try { entferneSubDepotAkzentOverride(); } catch (_) {}   // Umbau 13.11.2026: auch die Klasse html.sub-kontext und --person gehören zur Sitzung
  try { renderTopbar(); } catch (_) {}
  // Sichtbaren Zustand herstellen — derselbe Weg wie zeigeSchlussSicht()/vorschauVerwerfenUndZuhause(),
  // kein neuer erfunden. Ohne das bliebe #app (CSS: display:none ohne .an) unverändert sichtbar,
  // nur eben mit leerem #content — eine leere Hülle statt eines Eingangsschirms.
  const appEl = document.getElementById('app'); if (appEl && appEl.classList) appEl.classList.remove('an');
  try { overlayModalOeffnen(); } catch (_) {}
  /* U2-ADR-185 — HIER STAND `renderWelcome()`. Der Erstbesucher-Schirm teilte der Bürgerin mit,
     sie sei zum ersten Mal hier, obwohl nichts gelöscht wurde (aus eigenem Erleben: „alles ist weg"). Die vorgegebene Konvention: „zurückkommen und kurz Passwort
     eingeben und dann an der Stelle weitermachen … wie das Fenster einer Bank." Genau dieser
     Schirm ist `renderCryptoOverlay()` bereits — Passwortfeld, Öffnen-Knopf, Rückweg „Doch neu
     anfangen". Kein neuer Bildschirm gebaut, der vorhandene angefahren.

     `internModus` (kein Datei-Picker) genau dann, wenn ein Stand ohne Datei erreichbar ist —
     gemessen an dem einen Halter, den BEIDE Quellen füllen: der interne Save (`depotInIdbSichern`
     merkt denselben Umschlag, den er nach IndexedDB schreibt) und jedes Laden (`depotLaden`).
     Damit ist „liegt ein Depot auf dem Gerät" hier ohne einen zweiten, asynchronen IndexedDB-Blick
     beantwortet — und der Fall „noch nie gesichert" (nichts, wohin zurückzukehren wäre) landet
     richtig auf dem Schirm MIT Datei-Auswahl statt auf einem Passwortfeld ins Leere.
     Welche der beiden Quellen dann wirklich lädt, entscheidet `cryptoOverlayOeffnen()` — dort
     hat der interne Stand Vorrang, weil nur er Zeitmarke und Einstiegsmarke mitbringt. */
  try { renderCryptoOverlay(null, !!_gehaltenerUmschlag); }
  catch (_) { try { renderWelcome(); } catch (__) {} }   // ein Render-Fehler darf nie ohne Bildschirm enden
}
