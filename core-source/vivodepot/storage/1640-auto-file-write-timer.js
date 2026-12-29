
// S16 („S16 und S18", 09.08.2026) — automatisches Schreiben in die gewählte Datei,
// WENN ein FSA-Handle mit erteilter Berechtigung vorliegt. `internerSpeicherModus()` bleibt
// UNANGETASTET (zwölf andere Aufrufer hängen an dessen heutiger, protokoll-/fähigkeitsbasierter
// Bedeutung — Explore-Befund vor dem Bau: vier davon sind echte Schreibziel-Entscheidungen, acht
// sind Fähigkeits-/UI-Angebots-Gates; eine Umdefinition hätte alle zwölf gleichzeitig verschoben).
// Eigene, enge Weiche nur für diesen neuen Auslöser.
//
// Drei Grenzen aus dem Auftrag, nicht verhandelbar:
//   · KEIN Automatismus ohne Picker (Firefox/Safari/Touch) — `_dateiHandle` wird dort nie gesetzt
//     (nur innerhalb von `hatDateiSpeichernPicker()`, s. `_depotBlobSpeichern`), die Weiche bleibt
//     von selbst zu, kein Sonderfall nötig.
//   · Schlägt ein automatischer Schreibversuch fehl, greift S11: `_depotBlobSpeichern` prüft die
//     Berechtigung VOR dem Schreiben (`_dateiHandleBerechtigungPruefen` — keinen zweiten Prüfweg),
//     zeigt bei Verlust `_zielwechselAnsagen()` EINMAL und nullt `_dateiHandle`. Letzteres schließt
//     die Weiche automatisch — kein zusätzlicher Pausen-Zustand nötig, der nächste automatische
//     Versuch findet kein Handle mehr vor, bis ein BEWUSSTES Sichern eines neu setzt.
//   · Kein Einstellungs-Schalter.
//
// Entprellt: 2000 ms nach der letzten Änderung, nicht je Feld — bei zügigem Formular-Ausfüllen
// sonst ein Schreibversuch je Blur. Begründung mit der gemessenen Dauer (Base64-Grenzen-Bericht,
// ~20 ms/MB, 2,4 s bei 120 MB): 2000 ms liegt deutlich über der Dauer für die weit überwiegende
// Mehrheit realistischer Depotgrößen und bleibt auch am (durch S17 neu erreichbaren) oberen Rand in
// derselben Größenordnung wie der Schreibvorgang selbst — lang genug, um nicht bei jedem Tab-Sprung
// zu schreiben, kurz genug, um noch „automatisch" zu wirken. `_autoDateiSchreibenLaeuft` verhindert
// einen zweiten, überlappenden Versuch (kein Queueing) — die nächste Änderung stößt ohnehin erneut an.
let _autoDateiSchreibenTimer = null;
let _autoDateiSchreibenLaeuft = false;
const AUTO_DATEI_SCHREIBEN_ENTPRELLUNG_MS = 2000;
function _autoDateiSchreibenAnstossen() {
  clearTimeout(_autoDateiSchreibenTimer);
  if (!_dateiHandle) return;   // kein Ziel mit (zuletzt bekannter) Berechtigung → kein Automatismus
  _autoDateiSchreibenTimer = setTimeout(() => { _autoDateiSchreibenAusfuehren(); }, AUTO_DATEI_SCHREIBEN_ENTPRELLUNG_MS);
}
async function _autoDateiSchreibenAusfuehren() {
  if (_autoDateiSchreibenLaeuft || !_dateiHandle || !istUngespeichert() || imVorschau()) return;
  _autoDateiSchreibenLaeuft = true;
  try {
    await depotInDateiSichern({ ohneToast: true, still: true });
  } catch (e) {
    markiereSpeichernFehlgeschlagen(e);
  } finally {
    _autoDateiSchreibenLaeuft = false;
  }
}

{
  const _contentHost = document.getElementById('content');
  if (_contentHost && _contentHost.addEventListener) {
    // Autosave-Fix (20.07.2026, Persistenz-Lücke): diese Prüfung ist eine ALLOWLIST — jeder
    // Widget-Typ mit eigener Melde-Mechanik (eigenes dispatchtes `change`/`blur`-Event auf einem
    // eigenen Attribut) muss hier eingetragen werden, sonst bleiben seine Änderungen bis zu einem
    // zufälligen fremden bearbeitungSpeichern()-Aufruf ungesichert. Genau das fehlte bei `data-refm`
    // (refMehrfach-Widgets, `melden()` dispatcht auf der `[data-refm]`-Box, nicht auf den fünf
    // ursprünglich geprüften Attributen) — bearbeitungSpeichern() selbst liest `[data-refm]` bereits
    // korrekt (s. dort, Abschnitt „e) refMehrfach"), nur der Auslöser fehlte. Der nächste Fall dieser
    // Art soll nicht wieder über einen Zufallsfund entdeckt werden, sondern hier als Checkliste stehen.
    const _autoSaveWennFeld = (ev) => {
      const t = ev && ev.target;
      if (!t || !t.getAttribute) return;
      // U2-ADR-089-Nachtrag / 1b-Fix (22.07.2026, Weg A): Im Wizard NICHT feuern. bearbeitungSpeichern()
      // kennt keinen Wizard-Fall und schriebe über den else-Zweig nach `aktiverSektorId` (Startsektor),
      // OHNE den Schritt-eigenen `ziel`-Override zu respektieren — ein Blur auf einem Override-Schritt
      // (z. B. erbwiz `nachlass_vermoegen` → finanzen) landete so fälschlich im Startsektor. Der Wizard
      // sichert seinen Schritt ohnehin bei JEDEM Ausstieg (Weiter/Zurück/Abbrechen) über den eigenen,
      // override-treuen Pfad wizardSchrittSpeichern → wizardZielSetzen; der Blur ist hier reine Redundanz
      // plus Fehl-Write (empirisch belegt: ohne Blur landet der Wert korrekt, mit Blur nur die Streu-
      // Kopie zusätzlich). Der Guard gated nur nach Ansicht — der Sektor-Kontext (data-refm-Autosave,
      // 20.07.-Fix) bleibt unberührt.
      if (aktiveAnsicht === 'wizard') return;
      // `data-edit-multi` (Mehrfachauswahl-Checkboxen) ergänzt 22.07.2026: bearbeitungSpeichern liest
      // sie (Abschnitt d), der Auslöser fehlte — dieselbe Mengen-Ungleichheit wie bei `data-refm` am
      // 20.07. Heute ändert die Ergänzung NICHTS (belegt): es gibt kein mehrfachauswahl-Feld auf
      // Sektor-Ebene; die beiden existierenden (ki_zweck, ki_datenarten) sind Unterfelder der
      // Instrument-Liste und leben im Modal (außerhalb dieses #content-Listeners), die Wizard-Schritte
      // sind vom Wizard-Guard oben abgefangen. Sie schließt die Lücke, BEVOR das erste Sektor-Feld
      // dieses Typs entsteht — statt sie als „bekannt latent" zu verwalten. Absicherung gegen den
      // nächsten Fall dieser Art: tests/autosave-allowlist.test.js (statisch, node, ohne Blindzone).
      if (t.hasAttribute('data-edit') || t.hasAttribute('data-edit-ref') ||
          t.hasAttribute('data-edit-override') || t.hasAttribute('data-chip-eingabe') ||
          t.hasAttribute('data-chip-liste') || t.hasAttribute('data-refm') ||
          t.hasAttribute('data-edit-multi')) {
        const geaendert = bearbeitungSpeichern();   // nur falten, NICHT neu rendern
        if (geaendert) {
          _feldAutosaveSignalisieren(t);   // NUR bei echter Änderung, s. Kopfkommentar dort
          _autoDateiSchreibenAnstossen();   // S16 — entprellter Schreibversuch, nur mit Handle+Berechtigung
          _ausdruecklichKeineDomNachziehen(t);   // s. Kommentar dort — dieselbe „nur falten"-Lücke
          _pruefzifferAusDomMelden(t);        // Kette Auftrag 1, Zug 3 — meldet, sperrt nicht
          _statuskarteNachziehen(t);        // Kette „Anzeige erfährt Zustandsänderung" — s. Kommentar dort
        }
      }
    };
    _contentHost.addEventListener('blur', _autoSaveWennFeld, true);
    _contentHost.addEventListener('change', _autoSaveWennFeld, true);
  }
  // A210 (Auftragskette 14.08.2026, Glied 9, Zug 1) — Klick auf den „Ansehen/Ändern"-Knopf neben
  // einem Institutions-Picker (feldInputHTML, data-institution-oeffnen) öffnet
  // flowInstitutionBearbeiten. ZWEI Hosts, nicht einer: die sechs Sektor-Top-Level-Felder liegen
  // in #content, `bank` (konten-Liste) und das Menschen-Register-Feld „institution" aber IMMER in
  // einem Listen-Eintrags-Modal (#modal-inhalt) — derselbe Grund, aus dem der Autosave-Listener
  // oben Modal-Inhalte NICHT sieht (s. Kommentar bei data-edit-multi weiter oben). #modal-inhalt
  // wird bei jedem ui.modal()-Aufruf per innerHTML ersetzt, aber nie neu erzeugt — ein Listener
  // hier bleibt über jeden Dialog hinweg gültig, wie bei _contentHost.
  const _institutionOeffnenKlick = (ev) => {
    const btn = ev.target && ev.target.closest && ev.target.closest('[data-institution-oeffnen]');
    if (btn) flowInstitutionBearbeiten(btn.getAttribute('data-institution-oeffnen'));
  };
  if (_contentHost && _contentHost.addEventListener) _contentHost.addEventListener('click', _institutionOeffnenKlick);
  const _modalHost = document.getElementById('modal-inhalt');
  if (_modalHost && _modalHost.addEventListener) _modalHost.addEventListener('click', _institutionOeffnenKlick);
  // CW-12/-19 (24.08.2026) — derselbe Mechanismus wie A210 direkt darüber, für Personen-
  // Referenzen: „Ansehen/Ändern" neben einem Personen-Picker öffnet flowPersonRegisterBearbeiten.
  const _personOeffnenKlick = (ev) => {
    const btn = ev.target && ev.target.closest && ev.target.closest('[data-person-oeffnen]');
    if (btn) flowPersonRegisterBearbeiten(btn.getAttribute('data-person-oeffnen'));
  };
  if (_contentHost && _contentHost.addEventListener) _contentHost.addEventListener('click', _personOeffnenKlick);
  if (_modalHost && _modalHost.addEventListener) _modalHost.addEventListener('click', _personOeffnenKlick);
  // Screenshot-Review Befund C (27.08.2026) — Mehrfachauswahl-Pillen (feldInputHTML case
  // 'mehrfachauswahl') ersetzen die früheren Checkbox-Zeilen; ein <button> hat kein natives
  // Toggle-Verhalten, das übernimmt dieser Klick-Verdrahter: class/aria-pressed umschalten und
  // ein synthetisches `change`-Event feuern, DAMIT der bestehende Autosave-Capture-Listener
  // oben (`_autoSaveWennFeld`, Attribut `data-edit-multi`) unverändert greift — dieselbe
  // Melde-Mechanik wie bisher, nur der Auslöser ist jetzt ein Klick statt ein natives Checkbox-
  // `change`. ZWEI Hosts wie bei den Ansehen/Ändern-Knöpfen oben: `#content` (die drei Sektor-
  // Felder fuehrerschein/einkommensart/gdb_merkmale + der pvwiz-Wizardschritt pv_situationen)
  // UND `#modal-inhalt` (die Instrument-Liste-Unterfelder ki_zweck/ki_datenarten, deren Modal-
  // Speicherweg `liesEintragAusDOM` unverändert bleibt).
  const _pillMehrfachKlick = (ev) => {
    const btn = ev.target && ev.target.closest && (ev.target.closest('button[data-edit-multi]') || ev.target.closest('button[data-eintrag-edit-multi]'));   // auch im ersten Listeneintrag
    if (!btn) return;
    const aktiv = !btn.classList.contains('aktiv');
    btn.classList.toggle('aktiv', aktiv);
    btn.setAttribute('aria-pressed', aktiv ? 'true' : 'false');
    btn.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (_contentHost && _contentHost.addEventListener) _contentHost.addEventListener('click', _pillMehrfachKlick);
  if (_modalHost && _modalHost.addEventListener) _modalHost.addEventListener('click', _pillMehrfachKlick);
  /* Die Wahl-Chips eines Eintrags (listeFreigabeWahl, Abnahme v998, Fund 7): genau eine ist gewählt. Der Klick setzt aria-pressed und
     das Aktiv-Merkmal, schreibt den Wert ins verborgene Eingabeelement der Gruppe und meldet ein bubbelndes `change`, damit die
     Bedingungen des Eintrags (_listenEintragBedingungVerdrahten) die übrigen Angaben zeigen. Eine zweite Wahl hebt die erste auf. */
  const _wahlChipKlick = (ev) => {
    const btn = ev.target && ev.target.closest && ev.target.closest('button[data-wahl-chip]');
    const gruppe = btn && btn.closest('[role="group"]');
    const wert = gruppe && gruppe.querySelector('input[type="hidden"]');
    if (!wert) return;
    gruppe.querySelectorAll('button[data-wahl-chip]').forEach((b) => {
      b.classList.toggle('aktiv', b === btn);
      b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
    });
    wert.value = btn.value;
    wert.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (_contentHost && _contentHost.addEventListener) _contentHost.addEventListener('click', _wahlChipKlick);
  if (_modalHost && _modalHost.addEventListener) _modalHost.addEventListener('click', _wahlChipKlick);
  /* Teil B (Staatsangehörigkeit): das Codefeld (rechtsraumCodefeldHTML). Wählen hängt einen Chip {liste, code} an, × nimmt ihn
     weg; beides meldet ein bubbelndes `change` am Container (`data-chip-liste`), damit der Autosave-Weg oben ihn faltet —
     dieselbe Melde-Mechanik wie die Chip-Wolke. Ein Freitext-Eingang existiert nicht. */
  const _rrCodeMelden = (feldEl) => { try { feldEl.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {} };
  const _rrCodeWahl = (ev) => {
    const sel = ev.target && ev.target.closest && ev.target.closest('select[data-rr-code-wahl]');
    if (!sel || !sel.value) return;
    const feldEl = sel.closest('[data-chip-liste]');
    const liste = feldEl && feldEl.querySelector('.chip-liste');
    if (!liste) return;
    const code = sel.value, listeId = feldEl.getAttribute('data-rr-liste');
    const opt = sel.options[sel.selectedIndex];
    const span = document.createElement('span');
    span.className = 'chip';
    wertDatenSetzen(span, 'data-chip', JSON.stringify({ liste: listeId, code }));   // der Inhalt liegt nicht im Attribut (s. feldWerteAusAttributenLoesen)
    span.textContent = opt ? opt.textContent : code;
    const weg = document.createElement('button');
    weg.type = 'button'; weg.className = 'chip-weg'; weg.setAttribute('data-rr-code-weg', ''); weg.setAttribute('aria-label', STRINGS.chipWeg); weg.textContent = uiGlyph('close');
    span.appendChild(weg);
    liste.appendChild(span);
    if (opt) opt.remove();
    sel.value = '';
    _rrCodeMelden(feldEl);
  };
  const _rrCodeWeg = (ev) => {
    const weg = ev.target && ev.target.closest && ev.target.closest('[data-rr-code-weg]');
    if (!weg) return;
    const feldEl = weg.closest('[data-chip-liste]');
    const chip = weg.closest('.chip');
    if (chip && chip.remove) chip.remove();
    if (feldEl) { _rrCodeMelden(feldEl); if (typeof renderContent === 'function') renderContent(); }   // die Auswahl bekommt den Eintrag zurück
  };
  if (_contentHost && _contentHost.addEventListener) { _contentHost.addEventListener('change', _rrCodeWahl); _contentHost.addEventListener('click', _rrCodeWeg); }
}
/* ENTWICKLERLEISTE:BEGIN */
// Demo-Modus-Umschalter: reine Entwickler-Affordance. Im Normalbetrieb versteckt (CSS),
// nur bei ?dev=1 in der URL sichtbar. Der echte Modus-Wechsel läuft über die Depot-Pille (T1).
// Das ausgelieferte Produkt trägt diesen Block nicht: der Backschritt schneidet ihn heraus.
document.getElementById('tb-modus-select').setAttribute('aria-label', STRINGS.a11yDemoModusUmschalten);   // A2/U2-ADR-112
// Beschriftung und Auswahl stehen nicht im Markup, sie kommen aus dem Textsatz und aus MODUS_DEF.
document.getElementById('tb-dev-label').textContent = STRINGS.a11yDemoModusUmschalten;
for (const modus of Object.keys(MODUS_DEF)) {
  const wahl = document.createElement('option');
  wahl.value = wahl.textContent = modus;
  document.getElementById('tb-modus-select').appendChild(wahl);
}
document.getElementById('tb-modus-select').value = Modus.aktuell();
document.getElementById('tb-modus-select').onchange = (e) => {
  bearbeitungSpeichern();   // offene Edits sichern, bevor der Modus wechselt
  Modus._setzeIntern(e.target.value);
};
if (/[?&]dev=1\b/.test((window.location && window.location.search) || '')) {
  const _dl = document.querySelector('.dev-leiste');
  if (_dl) _dl.classList.add('dev-leiste-an');
}
/* ENTWICKLERLEISTE:END */
