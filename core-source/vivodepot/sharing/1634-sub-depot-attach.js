function bestaetigeEinhaengen(datei) {
  // U2-ADR-124 Zug 3 — `datei` ist entweder eine Blackbox-Export-Datei (depotUUID unter `.umschlag`) oder eine reguläre
  // Depot-Datei. Die depotUUID stand bis 07.10.2026 im Dialog; seitdem nicht mehr (keine technischen Kennungen in der Benutzersicht).
  /* F5 Zug 2 (21.08.2026): der Hinweis „diese Datei trägt einen Vertrauens-Zugang, der beim
     Einhängen aufhört zu wirken" ist entfallen — es gibt keinen solchen Zugang mehr. Die
     Produktentscheidung vom 04.08.2026 (Hinweis nur bei tatsächlichem Zugang, kein
     Hinweis auf Vorrat) bleibt damit erfüllt: es gibt nichts zu melden. */
  const cacheHinweis = '';
  ui.modal({
    titel: STRINGS.einhaengenTitel,
    koerperHTML:
      '<p class="vd-hinweis">' + STRINGS.einhaengenHinweis + '</p>' +
      cacheHinweis +
      '<label for="ein-bez">' + STRINGS.subBezeichnungLabel + '</label><input id="ein-bez" type="text">' +
      '<label for="ein-inh">' + STRINGS.subInhaberinLabel + '</label><input id="ein-inh" type="text">',
    primaerLabel: STRINGS.btnEinhaengenBestaetigen,
    onPrimaer: (schliessen) => {
      const bez = (document.getElementById('ein-bez').value || '').trim();
      const inh = (document.getElementById('ein-inh').value || '').trim();
      try {
        subDepotEinhaengen(datei, { bezeichnung: bez, inhaberin: inh });
        schliessen();
        stillGesichertMelden(STRINGS.einhaengenFertig, 'ok');
        renderSidebar();
        renderContent();
      } catch (err) {
        ui.toast(einhaengenAbweisungText(err), 'fehler');
      }
    },
  });
}
/* Der Satz zu einem abgewiesenen Einhängen, über das Anzeige-Modell (IMPORT-VERWIRFT-OHNE-ANZEIGE, 18.11.2026). Ein Wurf ohne
   Kennung (etwa ein Programmfehler) zeigt den allgemeinen Satz, nie den rohen Fehlertext. */
function einhaengenAbweisungText(err) {
  const grund = (err && typeof err.code === 'string' && err.code) ? err.code : 'abgewiesen';
  return importAnzeigeText(importAnzeigeModell('sub-depot-einhaengen', { ok: false, grund }));
}

/* ── Verdrahtung ────────────────────────────────────────────────────────── */
// A1/D46 (2026-06-09): Der freistehende #tb-speichern-Knopf ist entfernt. Das eine
// „Sichern" verdrahtet renderSaveStatus() am Pillen-Knopf #tb-save-knopf. Seit U2-ADR-212
// (02.09.2026) NICHT mehr ein einziger Pfad: bearbeitungSpeichern() + Klick-Weiche nach
// Zustand — Regelfall intern → kernAPI.speichern()/depotPersistieren(); 'keine-datei' und
// wiederholter Fehlschlag bewusst weiter → depotInDateiSichern() (s. Kommentar dort).

// Auto-Save pro Feld (Umbau „immer editierbar"): EIN delegierter Listener auf #content.
// blur bubbelt nicht → capture=true, damit Feld-für-Feld-blur greift; change deckt
// select/date/Code-Felder ab. WICHTIG: KEIN renderContent() hier (Fokus-Klau vermeiden) —
// nur die bestehende In-Memory-Faltung über bearbeitungSpeichern(). Die ~18 Navigations-
// Aufrufe von bearbeitungSpeichern() bleiben als Sicherheitsnetz. Die Datei-Verschlüsselung
// passiert weiterhin ausschließlich am Topbar-Speichern, nicht pro Feld.

// „Zwei tote Toasts" (13.08.2026): D3 — Erst-Eintrag-Toast (Strang 2 / Commit D,
// 07.06.2026) entfernt. Vorfrage beantwortet, nicht vermutet: sein Gate (`imVorschau() === true`
// UND ein `[data-edit]`-Sektorfeld wird bearbeitet) ist strukturell unerreichbar — Vorschau setzt
// `sitzungsAkteur = null` (vorschauDepotErzeugen), `Modus.darfBearbeiten()` verlangt zwingend
// `!!aktuellerSitzungsAkteur()`, also rendert in Vorschau KEIN Sektorfeld als `[data-edit]`
// (bereits browser-geprüft, `tests/e2e/s4-datei-toast-abnahme.spec.js`). Git-Historie: die
// Vorschau-Mechanik (Commit A, 07.06.2026, 09:57 Uhr) und der Toast (Commit B+D, selber Tag,
// 10:51 Uhr) entstanden in derselben Sitzung — der Toast nahm eine Editierbarkeit an, die die 53
// Minuten ältere Vorschau-Mechanik nie vorsah. Kein Beleg für einen späteren Umbau, der den Weg
// zugemauert hätte — von Anfang an unerreichbar, nicht nachträglich verloren. UND die Lage, für
// die er gedacht war, bekommt bereits eine passende Rückmeldung: der D1-Topbar-Hinweis
// (`#tb-pw-hinweis`, `imVorschau()`-sichtbar, aus demselben Commit) trägt denselben Hinweis
// dauerhaft, nicht nur einmalig beim ersten Eintrag. Toter Code — entfernt, nicht offengehalten.

// Sektorfeld-Autosave-Rückmeldung (03.08.2026): dezentes Inline-Häkchen statt Toast —
// ein Toast pro Feld wäre in Bereichen mit 20+ Feldern (Gesundheit, Identität) störend, gerade
// beim Ausfüllen mehrerer Felder hintereinander. Wird NUR nach einer ECHTEN Änderung gerufen
// (Aufrufer prüft bearbeitungSpeichern()===true) — ohne dieses Gate würde bloßes Tab-Durchklicken
// durch unveränderte Felder fälschlich „Gespeichert" behaupten. Gilt generisch für JEDES Feld über
// `.feld-zeile` (der gemeinsame Renderer feldZeileHTML) — nicht feldspezifisch verdrahtet. Betrifft
// die Notfall-Sicht nicht: dort läuft kein Autosave (reine Lese-Ansicht), dieser Pfad wird dort nie
// aufgerufen. Wiederverwendet die ✓-Glyph-Konvention aus saveStatusGespeichert/-AlsDatei, kein
// neues SVG-Icon (Zug 0, 03.08.: kein Checkmark in ICONS vorhanden).
// E4 (05.08.2026, WCAG 4.1.3): der Feldname für die Ansage kommt aus `.feld-label`, NICHT dem
// Feldwert — Pflicht-Sternchen und der Sensibel-Knopf (eigenes `.feld-label`-Kind, s. o.) gehören
// nicht zum sprechbaren Namen und werden vor dem Lesen entfernt (Klon, damit das echte Label im
// DOM unberührt bleibt). Liefert `null`, wenn kein Text übrig bleibt — dieser Fall wird NICHT mit
// einem erfundenen Namen überdeckt, sondern fällt auf die alte, namenlose Ansage zurück.
function _feldSprechbarerName(zeile) {
  const label = zeile && zeile.querySelector && zeile.querySelector('.feld-label');
  if (!label) return null;
  const klon = label.cloneNode(true);
  klon.querySelectorAll('.feld-pflicht-marker, .feld-autosave-ok, .quelle-tag').forEach((n) => n.remove());
  const text = (klon.textContent || '').trim();
  return text || null;
}
let _autosaveAnsageTimer = null;
// E4: über die 600-ms-Entprellung hinweg gesammelte Feldnamen — mehrere Felder in derselben
// Ansage bleiben unterscheidbar (Auftrag: „Zusammenfassung muss unterscheidbar bleiben"), statt
// wortgleich zu wiederholen. `_autosaveAnsageOhneName`: mindestens ein Feld in der Sammlung hatte
// keinen sprechbaren Namen (zählt in der Summe mit, erscheint aber nicht in der Namensliste).
let _autosaveAnsageFelder = [];
let _autosaveAnsageOhneName = false;
/* D44 zurückgenommen (17.11.2026): nach dem Speichern eines Feldes erscheint keine Meldung „Gespeichert“; das kurz auftauchende
   Häkchen am Feld (_feldAutosaveSignalisieren) zeigt das Speichern; die Probe zum flachen Eintragebereich [D44] hält das fest. */
