
// Hintergrundwechsel BEGINNT: keine sofortige Wirkung mehr (Produktentscheidung, 31.08.2026) —
// nur die Uhr startet. Läuft NIE, solange das Fenster sichtbar ist, auch nicht nach Stunden
// (kein Untätigkeits-Timer — Erna, die durchs Zimmer läuft, während das Fenster vorne liegt, soll
// nichts merken). Träger bleibt visibilitychange (U2-ADR-103: der auf iOS zuverlässigste
// Hintergrund-Melder) — nur die Frist steht jetzt davor, ersetzt ihn nicht.
function _hintergrundBeginnen() {
  if (!data && sessionSubKeys.size === 0) return;   // nichts offen — kein Timer nötig
  if (_hintergrundWipeTimer) clearTimeout(_hintergrundWipeTimer);   // defensiv: kein doppelter Timer
  _hintergrundSeit = Date.now();
  _hintergrundWipeTimer = setTimeout(_hintergrundWipeVielleicht, HINTERGRUND_WIPE_FRIST_MS);
}
// Hintergrundwechsel ENDET (Fenster wieder sichtbar). Zwei Fälle:
// - Innerhalb der Frist zurück: Timer verwirft sich selbst (_hintergrundWipeVielleicht räumt ihn
//   ebenfalls ab, hier zusätzlich direkt, damit kein Timer unnötig weiterläuft) — nichts passiert,
//   niemand merkt etwas.
// - Frist bereits abgelaufen, BEVOR das Timeout feuern konnte: mobile Betriebssysteme pausieren
//   JS-Timer in einem hintergründigen Tab oft vollständig (kein Hintergrund-CPU-Budget) — der
//   Timer selbst ist damit KEIN verlässlicher Träger für "30 Minuten sind wirklich vergangen",
//   nur ein Best-Effort im Vordergrund/Desktop-Fall. Die Uhrzeit-Nachprüfung hier, ausgelöst vom
//   selben zuverlässigen visibilitychange-Ereignis, das die Rückkehr überhaupt meldet, holt das
//   verpasste Wipe sofort nach — Erna sieht beim Hinschauen direkt den Eingangsschirm, nicht erst
//   Sekunden später, wenn ein aufgewachter Timer irgendwann feuert.
function _hintergrundBeenden() {
  if (_hintergrundWipeTimer) { clearTimeout(_hintergrundWipeTimer); _hintergrundWipeTimer = null; }
  const seit = _hintergrundSeit;
  _hintergrundSeit = null;
  if (seit != null && (Date.now() - seit) >= HINTERGRUND_WIPE_FRIST_MS) _hintergrundWipeVielleicht();
}

/* Posten 47 (02.08.2026): EINE Stelle für die #content-Seite des Overlay-Modals, statt sie an
   jeder der sieben Aufrufstellen einzeln zu wiederholen — dieselbe Fehlerklasse wie bei
   Posten 46, wo zwei getrennte Kopien auseinanderliefen. `inert` nimmt
   den Hintergrund für Tastatur UND Screenreader ganz aus dem Baum, solange der Dialog offen ist
   (WAI-ARIA-Dialog-Muster); `aria-hidden` zusätzlich für Screenreader, die `inert` nicht kennen. */
function overlayModalOeffnen() {
  const ov = document.getElementById('overlay'); if (ov && ov.classList) ov.classList.remove('weg');
  const c = document.getElementById('content'); if (c) { c.setAttribute('aria-hidden', 'true'); c.setAttribute('inert', ''); }
}
function overlayModalSchliessen() {
  const ov = document.getElementById('overlay'); if (ov && ov.classList) ov.classList.add('weg');
  const c = document.getElementById('content'); if (c) { c.removeAttribute('aria-hidden'); c.removeAttribute('inert'); }
  if (_modalBelegt() === true) _modalHintergrundSetzen(true);   // steht noch ein Dialog offen, bleibt die Ansicht dahinter zu
}

function vorschauVerwerfenUndZuhause() {
  // U2-ADR-184 (01.09.2026): zweiter Aufrufer derselben Ursache wie der Hintergrund-
  // Wipe — renderWelcome()s Aufräum-Wächter `if (data && !imVorschau())` sieht `data` hier
  // bereits genullt und feuert nie. Direkt aufräumen statt sich auf den Wächter zu verlassen.
  _depotSpeicherZuruecksetzen();
  _eingangsschirmDomAufraeumen();
  const appEl = document.getElementById('app'); if (appEl && appEl.classList) appEl.classList.remove('an');
  overlayModalOeffnen();
  renderWelcome();
}

/* ── D2 — Schließen-Warnung + Schluss-Sicht (Strang 2 / Commit C) ──────────────
   „Trotzdem schließen" (Weg a): ERST die In-Memory-Daten verwerfen (kein wiederher-
   stellbarer Rest), DANN window.close() versuchen; greift das nicht (moderne Browser/PWA blocken
   es meist ohne Fehler), ersetzt zeigeSchlussSicht() den App-Inhalt durch eine ruhige Schluss-Sicht. */
function zeigeSchlussSicht() {
  const el = document.getElementById('overlay-inhalt');
  if (el) el.innerHTML =
    '<div class="welcome-kopf">' +
      '<h1 class="welcome-brand" id="overlay-titel">' + _vdBildmarkeHTML('welcome-logo-mark') +
      '<span class="welcome-wort">' + _wortmarkeHTML('-d') + '</span></h1>' +
    '</div>' +
    textElement('p', 'class="schluss-text"', STRINGS.schlussSichtText);
  const appEl = document.getElementById('app'); if (appEl && appEl.classList) appEl.classList.remove('an');
  overlayModalOeffnen();
  try { overlayNachObenScrollen(); } catch (_) {}
}
function flowTrotzdemSchliessen() {
  _depotSpeicherZuruecksetzen();           // Daten weg, bevor irgendetwas anderes passiert
  // Die Schluss-Sicht ersetzt nur das Overlay. Ohne das bliebe die zuletzt gezeigte Ansicht im ausgeblendeten #content lesbar, denn window.close() greift meist nicht.
  _eingangsschirmDomAufraeumen();
  try { renderTopbar(); } catch (_) {}      // die Topbar trägt sonst den Namen eines Sub-Kontexts weiter
  try { if (typeof window !== 'undefined' && typeof window.close === 'function') window.close(); } catch (_) {}
  zeigeSchlussSicht();                     // Fallback (sichtbar nur, falls window.close nicht griff)
}
// Das EINE Schließen-/Verlassen-Warn-Modal (D2). Primär „Depot anlegen" → flowDepotAnlegen (derselbe Weg wie Eintragen in der Umschau);
// zweite Aktion = kontextueller Verwerfen-Weg (onVerwerfen). So teilen sich der Topbar-Schließen-
// Knopf und der Welcome-Rückweg (geheZuZuhause) EINE Modal-Quelle (Doppelung vermeiden). Titel/Text
// optional überschreibbar (Logo-Rückweg trägt „Vorschau verlassen?" statt „… schließen?").
function flowSchliessenWarnung(opts) {
  opts = opts || {};
  ui.modal({
    titel: opts.titel || STRINGS.d2SchliessenTitel,
    koerperHTML: '<p>' + escapeHTML(opts.text || STRINGS.d2SchliessenText) + '</p>',
    primaerLabel: STRINGS.modalAnlegenTitel,
    onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); flowDepotAnlegen(); },
    zweitAktion: {
      label: opts.verwerfenLabel || STRINGS.d2TrotzdemSchliessen,
      handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); if (typeof opts.onVerwerfen === 'function') opts.onVerwerfen(); },
    },
  });
}
// Topbar-Schließen-Knopf: warnt NUR im passwortlosen Vorschau-Zustand MIT Daten; sonst (Passwort
// gesetzt → Daten verschlüsselt auf dem Stick / leerer Zustand → nichts zu verlieren) wird direkt
// geschlossen. „Trotzdem schließen" geht den Weg-a-Pfad (flowTrotzdemSchliessen).
// D40 — Schließen-Schutz für die ECHTE Sitzung: drei bewusste Wege, KEIN stilles Verwerfen.
// [Sichern und schließen] → Datei schreiben, dann schließen (nur wenn der Save nicht abbrach).
// [Trotzdem schließen] → bewusst verwerfen. [Abbrechen] → Modal-X (zurück in die App).
// INV-9 (Testkonzept-Katalog): ein Depot mit ungesicherten Änderungen darf NIE kommentarlos
// verschwinden, egal welcher Pfad den Zustand verlässt. `weiter` ist die Fortsetzung NACH einer
// bewussten Entscheidung (Sichern-und-fortfahren ODER Trotzdem-fortfahren) — Default bleibt der
// App-Schließen-Pfad (flowTrotzdemSchliessen), damit flowAppSchliessen() unverändert bleibt.
// Andere Aufrufer (z. B. geheZuZuhause) geben ihre eigene Fortsetzung mit, statt die App zu schließen.
function flowSchliessenWarnungEchteSitzung(weiter) {
  const weiterFn = (typeof weiter === 'function') ? weiter : flowTrotzdemSchliessen;
  // Stück 2 (Variante B): zwei Fälle. (a) ungespeicherte Edits → IDB-Save-Wortlaut; (b) sonst (Inhalt,
  // aber KEINE aktuelle Sicherungsdatei) → „Vor dem Schließen"-Wortlaut + Datei-Sicherung. „Trotzdem
  // schließen" quittiert den Verlust (kein erneutes Nerven bis zur nächsten Änderung).
  const dirty = istUngespeichert();
  // Zug 2 (Auftrag „Depot ist Datei", 08.08.2026, Befund S10) — der Dirty-Fall bot bisher nur
  // „Sichern und schließen" (mode-abhängig: IDB im gehosteten Modus, s. U2-ADR-031 Stück 11/12)
  // und „Trotzdem schließen" — KEIN Datei-Weg im gefährlichsten Fall. Jetzt drei bewusste Wege,
  // in aufsteigender Empfehlung: Trotzdem schließen (dritt, am weitesten von Primär) → Nur auf
  // diesem Gerät merken (zweit, nur im gehosteten Modus angeboten — IDB ist unter file:// gar
  // nicht die Senke) → Als Datei sichern und schließen (primär, IMMER verfügbar, der Verlass).
  // Schlägt ein Weg fehl, bleibt der Dialog nicht offen (kein toter Zustand) — aber die App auch
  // nicht geschlossen: dieselbe schliessen()-zuerst-Regel wie die anderen beiden Wege, die
  // nächste Öffnung des Schließen-Dialogs bietet wieder alle Wege.
  const nurMerkenMoeglich = dirty && internerSpeicherModus();
  // Nr. 2 (Wortlaute zur Freigabe, 09.08.2026) — die Warnung steht jetzt im Dialogtext, nicht in
  // einem Wort im Knopf: drei Wege, drei Folgen, alle lesbar VOR dem Klick. Reihenfolge der Liste
  // folgt der Knopf-Reihenfolge (Primär → Zweit → Dritt).
  const folgenListe = dirty
    ? ('<ul class="d40-folgen">' +
        '<li><strong>' + escapeHTML(STRINGS.d40SichernUndSchliessen) + '</strong> — ' + escapeHTML(STRINGS.d40SichernUndSchliessenFolge) + '</li>' +
        (nurMerkenMoeglich ? ('<li><strong>' + escapeHTML(STRINGS.d40NurGeraetMerken) + '</strong> — ' + escapeHTML(STRINGS.d40NurGeraetMerkenFolge) + '</li>') : '') +
        '<li><strong>' + escapeHTML(STRINGS.d40TrotzdemSchliessen) + '</strong> — ' + escapeHTML(STRINGS.d40TrotzdemSchliessenFolge) + '</li>' +
      '</ul>')
    : '';
  ui.modal({
    titel: dirty ? STRINGS.d40SchliessenTitel : STRINGS.d40VorDemSchliessenTitel,
    koerperHTML: '<p>' + escapeHTML(dirty ? STRINGS.d40SchliessenText : STRINGS.d40KeineDateiText) + '</p>' + folgenListe +
      // Stick-Mittelweg: was gleich passiert UND was nach einem harten Abbruch bleiben kann.
      (stickWegGilt() ? textElement('p', 'class="einst-hint"', STRINGS.stickSchliessenHinweis) : ''),
    primaerLabel: dirty ? STRINGS.d40SichernUndSchliessen : STRINGS.saveStatusJetztSichern,
    onPrimaer: async (schliessen) => {
      if (typeof schliessen === 'function') schliessen();
      // Primär ist ab jetzt IMMER der Datei-Weg, auch im Dirty-Fall (vorher mode-abhängig über
      // speichernOderFehlschlagMarkieren()/depotPersistieren()). Nach Zug 1 liegt in Chromium in
      // der Regel bereits ein Dateiziel (Handle aus dem Anlegen) — ein Überschreiben ohne
      // Rückfrage; sonst fragt _dateiNameSicherstellen() einmalig den Namen.
      if (!(await _dateiNameSicherstellen())) return;
      let weg = null;
      try { weg = await depotInDateiSichern(); } catch (_) { markiereSpeichernFehlgeschlagen(_); }
      // Stick-Mittelweg (16.09.2026): auf dem Stick liegt der Stand jetzt — die Kopie in diesem
      // fremden Browser hat ihren Zweck erfüllt. Geräumt wird nur mit Grund (browserKopieRaeumenModell):
      // bestätigtes Schreiben sofort, ein Download erst, wenn die Nutzerin sagt, dass die Datei
      // angekommen ist. Das Schließen hängt NIE am Räumen (best-effort, s. browserKopieRaeumen).
      if (_changesSince(_writtenChangeCount) > 0) return;   // entered while writing: only the browser copy has it, nothing is cleared or closed
      const raeum = browserKopieRaeumenModell(weg);
      if (raeum.raeumen) {
        // ST1 (Code-Review vom 16.09.2026): der Rückgabewert wurde bis hierher
        // gelesen und verworfen — ein Fehlschlag beim Räumen blieb unbemerkt, obwohl
        // stickSchliessenHinweis der Bürgerin genau das Löschen zusagt.
        if (!(await browserKopieRaeumen())) _stickRaeumenFehlgeschlagenMelden();
      } else if (raeum.rueckfrage) {
        _stickRueckfrageStellen(() => {
          browserKopieRaeumen().then((geraeumt) => { if (!geraeumt) _stickRaeumenFehlgeschlagenMelden(); weiterFn(); }, weiterFn);
        }, weiterFn);
        return;                                  // die Rückfrage führt selbst weiter, in beide Richtungen
      }
      // Nur fortfahren, wenn wirklich gesichert wurde (Teilen-/Datei-Dialog nicht abgebrochen) — sonst
      // bliebe es still verloren. Bei Abbruch: zurück in die App, Status unverändert.
      if (_aktuelleDateiSicherung) weiterFn();
    },
    zweitAktion: nurMerkenMoeglich ? {
      label: STRINGS.d40NurGeraetMerken,
      handler: async (schliessen) => {
        if (typeof schliessen === 'function') schliessen();
        // Nr. 6 (Wortlaute zur Freigabe, 09.08.2026) — KEIN Toast hier: eine Meldung, die erscheint,
        // während die Anwendung schließt, wird nicht gelesen (genau so entstand am 08.08. der
        // Eindruck, es sei gespeichert). Für den normalen Zwischen-Save bleibt der Toast unverändert.
        await speichernOderFehlschlagMarkieren({ ohneToast: true });   // depotPersistieren() → depotInternSichern() im gehosteten Modus
        if (!istUngespeichert()) weiterFn();          // fehlgeschlagen → zurück in die App, nicht in eine Sackgasse
      },
    } : undefined,
    drittAktion: {
      label: STRINGS.d40TrotzdemSchliessen,
      handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); _dateiVerlustQuittiert = true; weiterFn(); },
    },
  });
}

/* Stick-Mittelweg, die unbestätigten Wege (Firefox, Safari, iOS): Download oder Teilen-Blatt. Der
   Download landet im Download-Ordner, das Teilen-Blatt übergibt an eine andere App — und keiner von
   beiden meldet dem Skript, ob die Datei auf dem Stick ankam — messbar belegt (interne Messung
   firefox-stick-download 02.09.2026). Statt zu raten fragt die Anwendung. „Noch nicht" ist kein
   Fehlerfall: die Kopie bleibt, das Fenster schließt, beim nächsten Öffnen steht sie wieder zur
   Verfügung. Das ist die sichere Seite — eine gelöschte Kopie ohne Datei wäre der Verlust. */
function _stickRueckfrageStellen(aufJa, aufNein) {
  if (typeof ui === 'undefined' || !ui.modal) { if (typeof aufNein === 'function') aufNein(); return; }
  ui.modal({
    titel: STRINGS.stickRueckfrageTitel,
    koerperHTML: textElement('p', '', STRINGS.stickRueckfrageText),
    primaerLabel: STRINGS.stickRueckfrageJa,
    onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); if (typeof aufJa === 'function') aufJa(); },
    zweitAktion: {
      label: STRINGS.stickRueckfrageNein,
      handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); if (typeof aufNein === 'function') aufNein(); },
    },
  });
}

function flowAppSchliessen() {
  if (imVorschau()) {
    bearbeitungSpeichern();                 // offene Eingaben falten, damit die Prüfung stimmt
    if (vorschauHatDaten(data)) { flowSchliessenWarnung({ onVerwerfen: flowTrotzdemSchliessen }); return; }
    flowTrotzdemSchliessen();
    return;
  }
  // D40/Stück 2: echte Sitzung — offene Edits falten; Schutz-Modal bei ungespeicherten Änderungen ODER
  // wenn Inhalt da ist, aber keine aktuelle Sicherungsdatei vorliegt (schliessenWarnungNoetig, Variante B).
  bearbeitungSpeichern();
  if (schliessenWarnungNoetig()) { flowSchliessenWarnungEchteSitzung(); return; }
  flowTrotzdemSchliessen();
}

// Depot-Pille-Klick (Struktur-Spec §2.3): öffnet die Depot-Liste. Trägt außerhalb des Sub-Kontexts
// NUR „Mein Depot" — Anlegen/Übernehmen/echtes Umschalten sind Paket 5 und werden hier NICHT als
// leere Hülsen gezeigt. Im Sub-Kontext (26.08.2026 nachgezogen, s. Kommentar im Funktionskörper)
// zeigt sie zusätzlich das offene Sub-Depot als aktiv und bietet den Rückweg an.
function flowDepotListe() {
  // Zug 4 (Auftrag „Depot ist Datei", 08.08.2026, Befund S5) — nach Zug 1 hat jede Sitzung eine
  // Datei; die Nutzerin muss wissen, welche. Bleibende Anzeige (dieser Dialog bleibt offen, bis
  // bewusst geschlossen), kein Toast. Ort nur, soweit der Browser ihn hergibt — File-System-Access-
  // Handles tragen keinen Pfad (Sicherheitsmodell), nur den Namen; das wird hier NICHT behauptet.
  // Nr. 7 (Wortlaute zur Freigabe, 09.08.2026) — drei Fassungen nach Fähigkeit, nicht mehr nur
  // ein Nicht-FSA-Hinweis: hatDateiSpeichernPicker()/_teilenBevorzugt() sind die Weichen (Fähigkeits-
  // prüfung, kein Browser-Sniffing). A bei Picker, C bei Teilen-Weg, B sonst (Firefox/Safari Desktop).
  const wieGesichertText = hatDateiSpeichernPicker() ? STRINGS.wieGesichertFassungA
    : _teilenBevorzugt() ? STRINGS.wieGesichertFassungC
    : STRINGS.wieGesichertFassungB;
  // U2-ADR-211: liest den persistierten Sicherungsstand (_sicherungsStandDesDepots), nicht mehr die
  // tote Arbeitsspeicher-Variable — überlebt jetzt einen Wiedereinstieg/Gerätewechsel. Fehlt das
  // Feld (jedes Depot von vor diesem ADR), bleibt die Zeile schlicht weg, wie bisher auch.
  const stand = _sicherungsStandDesDepots();
  const zuletztGesichertIso = (stand && typeof stand.letzteDateiIso === 'string') ? stand.letzteDateiIso : null;
  const dateiZeile = _dateiName
    ? '<p class="depot-datei-info">' +
        '<strong>' + escapeHTML(labelAlone(STRINGS.depotListeDateiLabel)) + '</strong> ' + escapeHTML(_dateiName) +
        (zuletztGesichertIso
          ? '<br><strong>' + escapeHTML(labelAlone(STRINGS.depotListeZuletztGespeichertLabel)) + '</strong> ' +
            escapeHTML(_konfliktZeitLesbar(zuletztGesichertIso) || STRINGS.konfliktDatumUnbekannt)
          : '') +
        '<br><span class="depot-datei-hinweis">' + escapeHTML(wieGesichertText) + '</span>' +
      '</p>'
    : '';
  // Screenshot-Befund (26.08.2026): im Sub-Kontext zeigte dieser Dialog „Mein Depot —
  // aktiv", obwohl tatsächlich ein fremdes Sub-Depot offen war (imSubKontext() wurde hier NIE
  // geprüft — der Kommentar oben „trägt heute NUR Mein Depot" war beim Bau des Sub-Kontexts nicht
  // nachgezogen worden). Ein Klick auf die fälschlich „aktiv" markierte Zeile war zudem ein No-op —
  // der einzige FUNKTIONIERENDE Rückweg ist bislang ausschließlich das Dauer-Banner (#vm-zurueck →
  // flowSubKontextVerlassen()). Fix: dieselbe Prüfung wie beim Banner/der Kopfzeilen-Pille
  // (imSubKontext()/aktiverSubName(), s. renderTopbar()) hier ebenfalls anwenden — die Sub-Zeile
  // wird bei Bedarf ZUSÄTZLICH gezeigt und als die tatsächlich aktive markiert, „Mein Depot" verliert
  // dann sein „aktiv"-Etikett, und der bereits bestehende, funktionierende Rückweg
  // (flowSubKontextVerlassen()) wird als zweite Aktion in genau diesem Dialog erreichbar — keine
  // zweite Rückweg-Logik, nur ein zweiter Aufrufer der bestehenden.
  const imSub = imSubKontext();
  const subZeile = imSub
    ? '<div class="depot-liste-eintrag aktiv">' + svgIcon(ICONS.users, 'iconText') + ' <span>' +
        escapeHTML(satzMit(_actingText('pill'), { name: aktiverSubName() })) + '</span>' +
        '<span class="dp-aktiv-tag">' + escapeHTML(STRINGS.depotAktiv) + '</span></div>'
    : '';
  ui.modal({
    titel: STRINGS.depotListeTitel,
    koerperHTML:
      subZeile +
      '<div class="depot-liste-eintrag' + (imSub ? '' : ' aktiv') + '">' + svgIcon(ICONS.lock, 'iconText') + ' <span>' + STRINGS.depotPilleEigen + '</span>' +
      (imSub ? '' : '<span class="dp-aktiv-tag">' + STRINGS.depotAktiv + '</span>') + '</div>' + dateiZeile,
    primaerLabel: STRINGS.btnSchliessen,
    onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); },
    // Reine Anzeige ohne Entscheidung: „Schließen" neben „Abbrechen" fragte, was denn
    // abzubrechen sei. Gleiche Behandlung wie der Einstellungen-Dialog, der das schon richtig hat.
    ohneAbbrechen: true,
    // Nur im Sub-Kontext: derselbe Rückweg wie der Banner-Knopf #vm-zurueck, hier als zweite
    // Aktion neben „Schließen" — ruft dieselbe Funktion, keine Kopie der Rückweg-Logik.
    zweitAktion: imSub
      ? { label: STRINGS.btnZurueckMeinDepot, handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); flowSubKontextVerlassen(); } }
      : undefined,
  });
}

// Leert jedes Feld unter `wurzel`, das ein Geheimnis trägt: type="password" oder mit data-geheimnis markiert (Codes).
function _geheimnisFelderLeeren(wurzel) {
  if (!wurzel || typeof wurzel.querySelectorAll !== 'function') return 0;
  let n = 0;
  for (const el of wurzel.querySelectorAll('input[type="password"],input[data-geheimnis],textarea[data-geheimnis]')) {
    if (el.value) { el.value = ''; n++; }
  }
  return n;
}

function betreteApp() {
  // Der eigentliche Übergang in die App sind diese beiden Klassen-Schalter — sie laufen
  // ZUERST und null-gesichert. Selbst wenn ein nachgelagerter Render-Schritt scheitern
  // sollte, ist die App dann bereits sichtbar (kein totes Welcome-Overlay, kein Hängen).
  // War die App VOR diesem Aufruf schon aktiv? Grund: Navigations-Suche (
  // Suchfunktion-Nachtrag, 02.08.2026) ruft waehleAnlass()/waehleLage() jetzt auch aus einer
  // bereits offenen Sitzung heraus auf (Depot-Ansicht, nicht nur Welcome) — deren `weiter()`
  // ruft betreteApp() unbedingt, unabhängig davon, ob schon eingetreten wurde. `_appBereitsBetreten`
  // statt einer DOM-Klassen-Prüfung (#app.an): die Klasse ist ein Rendering-Detail, kein
  // zuverlässiges Zustandssignal (in der Testumgebung nicht abfragbar).
  const warSchonDrin = _appBereitsBetreten;
  _appBereitsBetreten = true;
  /* U2-ADR-185: der Wipe-Erklärungssatz ist verbraucht, sobald jemand DRIN ist — an genau
     dieser einen Stelle gelöscht, weil jeder Weg in die App durch sie führt (auch der
     Konflikt-Dialog-Weg, der `cryptoOverlayOeffnen` vorzeitig verlässt). Bei einem reinen
     Navigations-Ruf aus einer laufenden Sitzung steht er ohnehin schon auf false. */
  _wipeErklaerungZeigen = false;
  /* Befund 28.09.2026 (HOCH, beim Durchklicken der Abnahme-Vorschau v818): der Öffnen-Schirm wird beim Eintritt nur
     ausgeblendet, nicht geleert — das eingetippte Passwort (beim Öffnen mit dem Wiederherstellungs-Code auch Code und
     neues Passwort) stand weiter im value der versteckten Felder, lesbar für jedes Skript auf der Seite. Weil jeder Weg
     in die App durch diese Stelle führt, wird hier geleert — für jeden Weg, auch künftige. Dialoge (ui.modal) leeren
     ihren Inhalt beim Schließen ohnehin. Probe: tests/e2e-cross/T-CROSS-34-geheimnis-nach-eintritt.spec.js; Wächter
     gegen die Klasse: tests/geheimnis-felder-leeren.test.js. */
  _geheimnisFelderLeeren(document.getElementById('overlay-inhalt'));
  const appEl = document.getElementById('app');
  overlayModalSchliessen();
  if (appEl && appEl.classList) appEl.classList.add('an');
  // Drawer-Hygiene: beim Betreten der App ist der Mobil-Drawer stets zu. Wichtig für den
  // Anlass-Weg (Auswahl kann aus dem offenen Drawer kommen) — sonst läge die Folgesicht
  // optisch „in der Seitenlinie" hinter dem noch offenen Drawer.
  schliesseMenue();
  // NUR beim ECHTEN Eintritt aus Welcome auf 'anker' zwingen — sonst risse ein Navigations-
  // Sprung aus der Suche (innerhalb einer laufenden Angehörigen-/Sub-/Notfall-Sitzung) den Modus
  // lautlos auf Anker zurück, obwohl die Bürgerin nie ausgetreten ist.
  if (!warSchonDrin) Modus._setzeIntern('anker');     // Eigentümer-Sicht; einquelliger Startzustand
  // Wiedereintritts-Fix: Beim Entsperren/Booten setzt KEIN Pfad den Sitzungs-Akteur (nur das Anlegen
  // tut es). Ohne Akteur wirft jeder gestempelte Schreibvorgang (Listen-Eintrag, Feld-Edit) still.
  // Darum hier den Inhaber als 'selbst' etablieren — aber NUR, wenn noch keiner gesetzt ist (der
  // Anlege-Pfad hat ihn schon; der Akteur im Sub-Depot läuft über einen eigenen Weg)
  // UND NICHT in der Vorschau (passwortloses Probier-Depot ohne Inhaber — sonst entstünde eine
  // Phantom-Person und der „leere Vorschau"-Zustand wäre nicht mehr leer).
  try { if (!sitzungsAkteur && !imVorschau()) inhaberAkteurEtablieren(); } catch (e) { console.error('inhaber-akteur-nicht-etabliert', e); }
  // A534 (25.08.2026, Befund): der Versuch oben kann scheitern (z. B. an einem
  // Depot, das gerade erst migriert wurde) — bisher lautlos, die App rendert dann VOLLSTÄNDIG
  // schreibgeschützt, ohne dass irgendetwas das sagt. Direkt nach dem Versuch geprüft, am
  // beobachtbaren Symptom (kein Akteur trotz Anker-Modus), nicht an der vermuteten Ursache —
  // erneutes Öffnen behebt es zuverlässig (die Migration läuft dann nicht mehr, nur der
  // Akteur-Bootstrap erneut), genau das sagt der Hinweis.
  if (!imVorschau() && Modus.aktuell() === 'anker' && !aktuellerSitzungsAkteur() && data) {
    data._akteurBootstrapFehlerNoetig = true;
  }
  renderSidebar();
  renderTopbar();
  oeffneSektor(aktiverSektorId);
  // D40/D41: frisch geladenes/angelegtes Depot = Basislinie „gespeichert". „Das
  // Datei-Signal" (10.08.2026): die schmalere Variante — der Anlege-/Öffnen-Weg selbst hat das
  // Datei-Signal bzw. die Unbestätigt-Frage ggf. bereits gesetzt, s. dortiger Kommentar.
  markiereBasislinieOhneVorherigeSitzung();
  // Hinweis: Die frühere Beim-Öffnen-Karte ist in die Ampel-Übersicht der In-App-Sicht
  // „Prüftermine" aufgegangen — eine einzige Quelle der Wahrheit, keine Dopplung. Daher wird
  // hier KEINE separate Karte mehr eingesetzt. Den Stand sieht man unter Sidebar „Prüftermine";
  // rein lokal beim Öffnen berechnet, keine Benachrichtigungen.
  // „Der Migrations-Assistent für Altdepots" (12.08.2026), Zug 2: ein Depot, das
  // beim Öffnen migriert wurde, hat sich verändert, ohne dass jemand es angefasst hat — das
  // gehört gesagt. `data._migrationHinweisNoetig` wird NUR in depotLaden() gesetzt, wenn die
  // Schema-Version wirklich gestiegen ist (nie bei Neuanlage). Nur beim echten Eintritt, nicht
  // bei jedem Navigations-Ruf von betreteApp() (`warSchonDrin`).
  if (!warSchonDrin) migrationsHinweisZeigen();
  if (!warSchonDrin) { erweiterungenWahlZeigen(); abWerkErsetztHinweisZeigen(); }
  if (!warSchonDrin) klartextBindungHinweisZeigen();   // Klartext-Bindung: veränderter Ort-Hinweis oder Fremdfelder
  if (!warSchonDrin) neuereFassungHinweisZeigen();   // Versionstor: sichtbar, dass nichts gespeichert wird
  // A534: derselbe Einmal-Dialog-Rhythmus — tritt NACH dem Migrations-Hinweis auf, falls beide
  // nötig wären (queued über dieselbe modal-belegt-warten-Logik, kein Überschreiben).
  if (!warSchonDrin) akteurBootstrapFehlerHinweisZeigen();
  // ANFRAGE-EINSTIEG-OHNE-EIGENES-DEPOT: eine Anfrage, die vor dem Öffnen kam, geht in das eben geöffnete Depot.
  if (!warSchonDrin) { try { _anfrageNachOeffnenVielleicht(); } catch (e) { console.error(e); } }
}

// Gegenstück zu betreteApp (Struktur-Spec §9): sauberer Rückweg zur Welcome-Page aus JEDER
// in-App-Sicht und JEDEM Modus — OHNE location.reload(). Offene Edits werden zuerst übernommen
// (U2-ADR-011, kein Datenverlust), der Sicht-Zustand auf Default zurückgesetzt, ein Nicht-Anker-
// Modus auf Anker zurückgestellt, dann die Welcome-Sicht frisch gezeigt.
// `nachher` (optional, U2-ADR-463): was nach dem Rückweg geschehen soll — der Doppelklick auf eine Datei bei offenem Depot
// zeigt danach den Öffnen-Schirm. Bricht die Person an der Schließen-Warnung ab, geschieht nichts: das Depot bleibt offen.
function geheZuZuhause(nachher) {
  // T13-Praemisse gemessen statt uebernommen (Rueckwege-Erhebung 30.07. nannte geheZuZuhause als
  // fuenftes betroffenes Ziel): OHNE Aenderung bereits korrekt. Das Ziel ist renderWelcome(), das
  // NICHT ueber renderContentInner() (den Notfall-Vorrang-Ort) laeuft, und `weiter()` weiter unten
  // setzt Modus ohnehin auf 'anker' zurueck — aber ERST NACH der INV-9-Warnung, nicht davor. Ein
  // `leaveQuickView()` hier VOR der Warnung haette genau diese Reihenfolge gebrochen (rotmachbar
  // belegt: der bestehende Test „geheZuZuhause aus Notfall … Warnung steht offen" ging dabei rot).
  vorleseStoppen();   // Rückweg zur Welcome-Page stoppt eine laufende Sprachausgabe
  const danach = () => { if (typeof nachher === 'function') nachher(); };
  // Vorschau-Modus: kein echtes Depot, keine Krypto, kein Re-Versiegeln. Verlassen ist ein reiner
  // Sicht-Wechsel. Solange nichts eingetragen wurde: ohne Rückfrage. Sonst kurz warnen
  // („nicht gespeichert") — der Nutzer kann abbrechen und stattdessen ein Depot anlegen.
  if (imVorschau()) {
    bearbeitungSpeichern();                                // offene Eingaben in `data` falten, damit die Prüfung stimmt
    if (vorschauHatDaten(data)) {
      // Generalisiert auf das EINE D2-Warn-Modal (eine Quelle): Primär „Passwort setzen", zweite
      // Aktion „Vorschau verlassen" (verwirft → zurück auf Welcome), Abbrechen bleibt in der App.
      flowSchliessenWarnung({
        titel: STRINGS.vorschauVerlassenTitel,
        text: STRINGS.vorschauVerlassenText,
        verwerfenLabel: STRINGS.vorschauVerlassenBestaetigen,
        onVerwerfen: () => { vorschauVerwerfenUndZuhause(); danach(); },
      });
      return;
    }
    vorschauVerwerfenUndZuhause();
    danach();
    return;
  }
  bearbeitungSpeichern();                                  // offene Eingaben sichern (U2-ADR-011)
  // Aus dem Sub-Kontext zuerst SAUBER heraus (re-versiegeln, data→Anker, Akteur zurück, Modus→anker),
  // sonst lägen Anker-Farben über Sub-Daten (Farb-/Daten-Vermischung). Danach erst Zuhause.
  if (imSubKontext()) { subKontextVerlassen().then(() => geheZuZuhause(nachher)); return; }
  // INV-9: „Zuhause" verlässt die echte Sitzung genauso wie der Topbar-Schließen-Knopf — ohne
  // diese Prüfung verschwanden ungesicherte Änderungen kommentarlos (Geräte-Befund 14.07., auch
  // über die Karte reproduzierbar, die denselben Rückweg ruft). Dieselbe Zusicherung wie
  // flowAppSchliessen(), nur mit einer anderen Fortsetzung (zurück auf Welcome, nicht App-Schließen).
  const weiter = () => {
    // Sicht-Zustand zurücksetzen, damit beim nächsten Betreten kein alter Zustand durchscheint.
    aktiveAnsicht = 'sektor';
    aktiveSituationId = null;
    aktiverWizardId = null;          // Teil 2: keinen laufenden Wizard über den Rückweg hinaus halten
    wizardSchrittIndex = 0;
    wizardFehlerGrund = null;
    aktiverSektorId = (bereicheAlle()[0] && bereicheAlle()[0].id) || null;
    // Nicht-Anker-Modus → zurück auf Anker-Standard (modus-sicher, auch wenn diese Modi später kommen).
    if (Modus.aktuell() !== 'anker') Modus._setzeIntern('anker');
    document.getElementById('app').classList.remove('an');
    overlayModalOeffnen();
    renderWelcome();
    danach();
  };
  if (schliessenWarnungNoetig()) { flowSchliessenWarnungEchteSitzung(weiter); return; }
  weiter();
}

// U2-ADR-059: Bürger-Einstieg in die Notfall-Sicht (Sidebar) — die EIGENEN Akut-Angaben LIVE aus dem
// offenen Depot (`cardModel`), hinter dem Passwort. Seit U2-ADR-078 ist dies der EINZIGE
// Einstieg in die Notfall-Sicht: der passwortlose Sanitäter-aus-Datei-Weg (Welcome/Overlay) ist
// entfernt. Die Sicht liest immer live aus `data`; es gibt keinen geladenen Datei-Cache mehr.
function openQuickView() {
  bearbeitungSpeichern();          // offene Eingaben zuerst sichern (U2-ADR-011, kein Datenverlust)
  Modus._setzeIntern(QUICK_VIEW_MODE);   // Modus-Setter rendert Topbar + Content (→ renderQuickView) + Footer
}
// Gegenstück zu openQuickView: „Schließen" auf der Karte verlässt NUR die Notfall-Sicht,
// zurück zur laufenden Sitzung (unveränderter Sektor/Situation) — KEIN Depot-Schließen. Geräte-Befund
// 14.07.: der Knopf rief bislang geheZuZuhause auf (beendete die ganze Sitzung, zurück zu Welcome).
// Notfall ändert aktiverSektorId/aktiveAnsicht nie (s. openQuickView) — Modus zurück auf Anker genügt,
// um exakt dorthin zurückzukehren, wo die Notfall-Sicht betreten wurde. Da hier nichts verlassen wird,
// das verloren gehen könnte, ist keine INV-9-Warnung nötig (anders als bei geheZuZuhause).
function leaveQuickView() {
  Modus._setzeIntern('anker');
}
// The one way for every other view: whoever opens one leaves this one first, otherwise it would stay on screen. It only changes the mode.
function leaveQuickViewIfOpen() { if (quickViewOpen()) leaveQuickView(); }

/* ── Barrierefreiheit (Bruch B2) ──────────────────────────────────────────────
   Drei Topbar-Schalter setzen Klassen auf <html>. Die Schrift-Skala-Reihe ist
   eine reine Funktion (testbar), das tatsächliche Klassen-Setzen passiert am
   echten DOM. Kontrast/Nacht sind Umschalter (classList.toggle). */
const SCHRIFT_SKALA = Object.freeze(['', 'fs-medium', 'fs-large']);
// Reine Funktion: liefert die nächste Stufe der Schrift-Skala (zyklisch).
// Unbekannte/leere Eingabe gilt als Basis → nächste Stufe ist fs-medium.
function naechsteSchriftSkala(aktuell) {
  let i = SCHRIFT_SKALA.indexOf(aktuell || '');
  if (i < 0) i = 0;
  return SCHRIFT_SKALA[(i + 1) % SCHRIFT_SKALA.length];
}
// Welche Schrift-Klasse trägt <html> gerade? '' wenn keine.
function aktuelleSchriftSkala(el) {
  for (const k of SCHRIFT_SKALA) { if (k && el.classList.contains(k)) return k; }
  return '';
}
// Setzt die Schrift-Skala DIREKT — eine Quelle für den Topbar-Durchschalter UND den
// Einstellungs-Dialog (keine doppelte Logik). Gibt die gesetzte Klasse zurück.
function setzeSchriftSkala(klasse) {
  const html = document.documentElement;
  for (const k of SCHRIFT_SKALA) { if (k) html.classList.remove(k); }
  if (klasse) html.classList.add(klasse);
  return klasse;
}
// Schaltet die Schrift-Skala eine Stufe weiter (Topbar-A+).
function schriftSkalaWeiterschalten() {
  return setzeSchriftSkala(naechsteSchriftSkala(aktuelleSchriftSkala(document.documentElement)));
}
// Umschalter für eine <html>-Klasse (Kontrast/Nacht) — eine Quelle für Topbar + Dialog.
function toggleHtmlKlasse(klasse) { _geraeteFolgeEigeneWahl = true; return document.documentElement.classList.toggle(klasse); }
/* Geräte-Folge, Anfang — Entscheid 02.12.2026: Der Kern folgt dem Gerät (Nacht, Kontrast), solange die
   Person in dieser Sitzung nicht selbst schaltet. Der Merker liegt nur im Speicher der Seite; nach
   Neuladen gilt wieder das Gerät. Es werden nur die bestehenden Klassen gesetzt, keine Farbe. */
let _geraeteFolgeEigeneWahl = false;
const _GERAETE_NACHT = '(prefers-color-scheme:dark)', _GERAETE_KONTRAST = '(prefers-contrast:more)';
function geraeteFolgeAnwenden() {
  if (_geraeteFolgeEigeneWahl) return;
  const mq = (q) => { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } };
  const html = document.documentElement;
  html.classList.toggle('dark-mode', mq(_GERAETE_NACHT));
  html.classList.toggle('high-contrast', mq(_GERAETE_KONTRAST));
  a11ySchalterSpiegeln();
}
function geraeteFolgeStarten() {
  geraeteFolgeAnwenden();
  if (!(window.matchMedia)) return;
  for (const q of [_GERAETE_NACHT, _GERAETE_KONTRAST]) {
    try {
      const m = window.matchMedia(q);
      if (m && m.addEventListener) m.addEventListener('change', geraeteFolgeAnwenden);
    } catch (e) { /* ohne Medienabfrage bleibt es bei der Voreinstellung */ }
  }
}
/* Geräte-Folge, Ende */
function htmlKlasseAktiv(klasse) { return document.documentElement.classList.contains(klasse); }

/* `aria-pressed` IST KEIN ZWEITER ZUSTAND, sondern die Ansage des einen (B13,
   28.07.2026). Vorher setzte JEDE der beiden Umschaltstellen — Topbar und
   Einstellungen — nur ihren EIGENEN Knopf. Wer den Nachtmodus in den
   Einstellungen einschaltete, liess den Topbar-Knopf auf „nicht gedrueckt"
   stehen: fuer eine Screenreader-Nutzerin eine falsche Ansage ueber einen
   Schalter, den sie gerade gehoert hat.

   Dieselbe Kopplung machte den gedrueckten Zustand UNMESSBAR: er haengte am
   Klickpfad, nicht an der Klasse. Ein Messwerkzeug, das das Theme ueber die
   Klasse setzt, erreichte ihn nie — und ein Zustand, den die Messung nicht
   erreicht, sieht aus wie ein Zustand ohne Fund.

   Abgeleitet statt gesetzt: die Klasse ist die Wahrheit, `aria-pressed` ihr
   Abdruck. Dasselbe Muster, das `#tb-vorlesen` in `renderTopbar` laengst
   benutzt (`vorleseLaeuft()`). */
function a11ySchalterSpiegeln() {
  const setzen = (id, an) => {
    const e = document.getElementById(id);
    if (!e) return;                                  // die Einstellungen sind nicht immer offen
    e.setAttribute('aria-pressed', an ? 'true' : 'false');
    // Der Einstellungs-Schalter trägt seinen Zustand rein visuell (Spur+Knopf via CSS,
    // s. `.einst-schalter[aria-pressed="true"]`) — kein Text mehr zu setzen (Fund 27.08.2026:
    // "An"/"Aus" als Knopftext war neben der Segmentsteuerung nicht als Schalter erkennbar).
  };
  const kontrastAn = htmlKlasseAktiv('high-contrast');
  const nachtAn = htmlKlasseAktiv('dark-mode');
  setzen('tb-kontrast', kontrastAn);  setzen('einst-kontrast', kontrastAn);
  setzen('tb-nacht', nachtAn);        setzen('einst-nacht', nachtAn);
}
if (typeof document !== 'undefined' && typeof window !== 'undefined') geraeteFolgeStarten();

// Lupe/Zoom (Bruch B) entfernt (Strang 1d): Die Schriftgröße (Wurzel-font-size, rem-skaliert) ist
// die einzige Vergrößerung. Eine ganz-Seiten-Zoom-Stufe gibt es bewusst nicht mehr.

/* ════════════════════════════════════════════════════════════════════════
   Vorlesen (Sprachausgabe) — on-device über die Web Speech API
   ────────────────────────────────────────────────────────────────────────
   window.speechSynthesis läuft im Browser (iOS Safari + Desktop) GERÄTE-LOKAL
   — KEINE Netz-Anfrage, kein Server, passt zum Offline-/Kein-Server-Versprechen.
   Die Text-Erzeuger (vorleseTextSektor/-Situation/-Welcome) sind REINE, testbare
   Funktionen; die Engine wird über vorleseEngine() bezogen und ist für Tests
   überschreibbar (_setVorleseEngine). Fehlt die API, bleiben alle Schalter weg
   (graceful degradation) — nichts wird gefakt.
   ════════════════════════════════════════════════════════════════════════ */
let _vorleseLiest = false;            // Zustand: liest gerade vor?
let _vorleseEngineTest = null;        // Test-Override (Stub); im Browser immer null
let _vorleseStimmenGebunden = false;  // voiceschanged-Listener nur einmal binden

// Engine-Bezug: Test-Stub gewinnt, sonst die echte Browser-API, sonst null.
function vorleseEngine() {
  if (_vorleseEngineTest) return _vorleseEngineTest;
  if (typeof window !== 'undefined' && window.speechSynthesis) return window.speechSynthesis;
  return null;
}
// Nur für Tests: eine Stub-Engine einspeisen ({ speak, cancel, getVoices }).
function _setVorleseEngine(e) { _vorleseLiest = false; _vorleseEngineTest = e || null; }

// Verfügbar nur, wenn die Engine UND eine speak-Methode da sind. Steuert die Sichtbarkeit
// aller Vorlesen-Schalter (Topbar + pro Sicht).
function vorleseVerfuegbar() {
  const s = vorleseEngine();
  return !!(s && typeof s.speak === 'function');
}

// Stimmen-Liste der Engine (kann anfangs leer sein — Stimmen laden asynchron).
function vorleseStimmen(synth) {
  const s = synth || vorleseEngine();
  try { return (s && typeof s.getVoices === 'function' && s.getVoices()) || []; }
  catch (_e) { return []; }
}
// Deutsche Stimme wählen; ist keine da, null → Engine nutzt ihre Standardstimme.
/* Nachtrag 17.08.: die Stimmenwahl folgt derselben Regel wie `u.lang`. Vorher stand
   hier `de` fest — ein Modul haette die Sprachkennung auf `ar-EG` setzen koennen, und
   die Anwendung haette trotzdem eine deutsche Stimme genommen. Eine halb umgestellte
   Vorlesestimme ist schlechter als eine, die ehrlich deutsch bleibt.

   Zwei Stufen, wie vorher: erst die genaue Kennung (`de-DE`), dann die Sprache allein
   (`de`). Findet sich keine, bleibt `null` — die Stimme des Systems ist dann besser
   als eine falsche. */
function waehleVorleseStimme(synth, kennung) {
  const stimmen = vorleseStimmen(synth);
  const voll = String(kennung || textsatzRegeln().sprachkennung || '').toLowerCase();
  if (!voll) return null;
  const sprache = voll.split('-')[0];
  const gleich = (v, ziel) => !!v && String(v.lang || '').toLowerCase().replace(/_/g, '-') === ziel;
  const beginnt = (v, ziel) => !!v && new RegExp('^' + ziel + '\\b', 'i').test(String(v.lang || '').replace(/_/g, '-'));
  // VORLESEN-OHNE-LOKALE-STIMME (30.10.2026): nur Stimmen auf dem Gerät. Eine Netzstimme (localService false, etwa
  // „Google Deutsch“ in Chrome, „… Online (Natural)“ in Edge) schickt den Text an ihren Anbieter — beim Passwort-Vorschlag
  // das Passwort selbst. Ohne lokale Stimme gibt es KEIN null mehr, das die Engine mit ihrer Standardstimme füllt:
  // vorleseSprechen spricht dann gar nicht (tests/vorlesen-nur-lokale-stimme.test.js).
  const lokal = stimmen.filter(v => !!v && v.localService === true);
  return lokal.find(v => gleich(v, voll)) ||
         lokal.find(v => beginnt(v, sprache)) || null;
}
// Utterance bauen — echte API, sonst (Test/Fallback) ein einfaches Objekt mit denselben Feldern.
function vorleseMacheUtterance(text) {
  if (typeof window !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function') {
    return new window.SpeechSynthesisUtterance(text);
  }
  return { text: String(text == null ? '' : text), lang: '', voice: null, onend: null, onerror: null };
}

// Zustand setzen + sichtbare Schalter (Topbar + Pro-Sicht) spiegeln.
function vorleseZustandSetzen(liest) {
  _vorleseLiest = !!liest;
  const tb = (typeof document !== 'undefined') && document.getElementById('tb-vorlesen');
  if (tb && tb.setAttribute) {
    tb.setAttribute('aria-pressed', _vorleseLiest ? 'true' : 'false');
    const lbl = _vorleseLiest ? STRINGS.a11yVorlesenStop : STRINGS.a11yVorlesen;
    tb.setAttribute('aria-label', lbl);
    tb.title = lbl;
  }
  const sicht = (typeof document !== 'undefined') && document.getElementById('vorlese-sicht');
  if (sicht && sicht.setAttribute) {
    sicht.setAttribute('aria-pressed', _vorleseLiest ? 'true' : 'false');
    const lblText = _vorleseLiest ? STRINGS.vorleseLaeuft : STRINGS.vorleseSichtKnopf;
    const span = sicht.querySelector && sicht.querySelector('.vorlese-text');
    if (span) span.textContent = lblText;
    sicht.setAttribute('aria-label', _vorleseLiest ? STRINGS.a11yVorlesenStop : STRINGS.a11yVorlesen);
  }
}
function vorleseLaeuft() { return _vorleseLiest; }

// Vorlesen starten: laufende Ausgabe abbrechen, frische Utterance auf de-DE, deutsche Stimme
// wenn vorhanden. Liefert false, wenn keine Engine oder kein Text da ist.
/* Die EINE Stelle, an der die Anwendung spricht (Wächter: tests/vorlesen-nur-lokale-stimme.test.js). Sie baut die
   Utterance, wählt eine Stimme auf dem Gerät und spricht nur mit ihr. Gibt es keine, wird nicht gesprochen, und ein
   kurzer Satz sagt warum — ohne Hinweis, wie man eine Netzstimme einschaltet. opts: { rate, onend }. */
function vorleseSprechen(text, opts) {
  opts = opts || {};
  const synth = vorleseEngine();
  if (!synth) return false;
  const inhalt = String(text == null ? '' : text).trim();
  if (!inhalt) return false;
  try { synth.cancel(); } catch (_e) {}
  // Stimmen evtl. noch nicht geladen → einmalig auf voiceschanged hören und Zustand neu binden.
  if (!_vorleseStimmenGebunden && synth.addEventListener) {
    _vorleseStimmenGebunden = true;
    try { synth.addEventListener('voiceschanged', () => {}); } catch (_e) {}
  }
  const stimme = waehleVorleseStimme(synth);
  if (!stimme) {
    try { if (typeof ui !== 'undefined' && ui && ui.toast) ui.toast(STRINGS.vorleseKeineLokaleStimme, 'info'); } catch (_e) {}
    return false;
  }
  const u = vorleseMacheUtterance(inhalt);
  // Nachtrag 17.08.: aus dem Modul-Kopf statt aus dem Quelltext. Vorher stand hier
  // 'de-DE' fest — eine vollstaendig uebersetzte Oberflaeche haette weiter deutsch
  // gesprochen. Dieselbe Regel setzt auch `lang` am Wurzelelement; es ist EINE
  // Angabe, nicht zwei (s. TEXTSATZ_REGELN_EINGEBAUT).
  u.lang = textsatzRegeln().sprachkennung;
  u.voice = stimme;
  if (typeof opts.rate === 'number') u.rate = opts.rate;
  u.onend = () => { if (opts.onend) opts.onend(); };
  u.onerror = () => { if (opts.onend) opts.onend(); };
  try { synth.speak(u); } catch (_e) { return false; }
  return true;
}
function vorleseStarten(text) {
  const ok = vorleseSprechen(text, { onend: () => vorleseZustandSetzen(false) });
  if (ok) vorleseZustandSetzen(true);
  return ok;
}
// Vorlesen anhalten — bricht jede laufende Ausgabe ab (auch beim Navigieren/Verlassen).
function vorleseStoppen() {
  const synth = vorleseEngine();
  if (synth) { try { synth.cancel(); } catch (_e) {} }
  vorleseZustandSetzen(false);
}
// Umschalter: liest gerade → anhalten, sonst die aktuelle Sicht vorlesen.
function vorleseToggle(text) {
  if (_vorleseLiest) { vorleseStoppen(); return false; }
  return vorleseStarten(text != null ? text : vorleseTextAktuell());
}

/* ── Reine Text-Erzeuger (testbar, ohne DOM) ─────────────────────────────── */
// Ein Bereich (Sektor): „Bereich Label. Einführung. Sektion. Label: Wert. …".
// Leere Felder werden übersprungen (knapp); sind alle leer, ein kurzer Hinweis.
function vorleseTextSektor(sektorOrId, sektorDaten) {
  const s = (typeof sektorOrId === 'string') ? SEKTOR_BY_ID[sektorOrId] : sektorOrId;
  if (!s) return '';
  const daten = sektorDaten || ((data && data.sektoren && data.sektoren[s.id]) || {});
  const teile = [];
  teile.push(sentenceEnd(s.label));
  const einfuehrung = bereichEinfuehrungImKontext(s);
  if (einfuehrung) teile.push(einfuehrung);
  let felderGenannt = 0;
  for (const sek of (s.sektionen || [])) {
    const sichtbare = (sek.felder || []).filter(f => feldSichtbar(f, daten, bereichFelder(s)));
    const zeilen = [];
    for (const f of sichtbare) {
      const _roh = feldRohwert(s.id, f.id, daten);   // M1 Zug 5/Zug 1 — die EINE Auflösung
      if (!feldEingetragen(f, _roh)) continue;      // leere Felder überspringen
      const wert = _wertTextMenschlich(f, _roh);
      if (!wert || wert === STRINGS.leerZustand) continue;
      zeilen.push(sentenceEnd(labelled(f.label, wert)));
      felderGenannt++;
    }
    if (zeilen.length) { teile.push(sentenceEnd(sek.label || '')); for (const z of zeilen) teile.push(z); }
  }
  if (!felderGenannt) teile.push(STRINGS.bereichLeer);
  return teile.join(' ').replace(/\s+/g, ' ').trim();
}
// Ein Situationsblatt: aus dem reinen situationModell (sensibel-Felder sind dort schon raus).
function vorleseTextSituation(sitOrId) {
  const m = (sitOrId && typeof sitOrId === 'object' && sitOrId.bloecke)
    ? sitOrId : situationModell(sitOrId);
  if (!m) return '';
  const teile = [sentenceEnd(m.titel)];
  if (m.einfuehrung) teile.push(m.einfuehrung);
  for (const block of (m.bloecke || [])) {
    if (block.titel) teile.push(sentenceEnd(block.titel));
    for (const z of (block.zeilen || [])) {
      const wert = z.wert;
      if (!wert || wert === STRINGS.leerZustand) continue;   // leere knapp überspringen
      teile.push(sentenceEnd(labelled(z.label || '', wert)));
    }
  }
  return teile.join(' ').replace(/\s+/g, ' ').trim();
}
// Welcome-Einführung — Markenname + Tagline + Unterzeile. Bis 03.08.2026 folgten hier die
// welcomeEinfuehrung-Absätze (gestrichener Kasten, wBestand-Label-und-Startseite-
// Text) — ohne die Zeile unten hätte die Vorlesen-Funktion den einzigen nicht-redundanten
// Inhalt (was gespeichert wird, warum Abrufbarkeit zählt) verloren, der jetzt in
// welcomeUnterzeile steht statt im Kasten.
function vorleseTextWelcome() {
  const teile = [STRINGS.vorleseWillkommen];
  if (STRINGS.welcomeLeitsatz) teile.push(sentenceEnd(STRINGS.welcomeLeitsatz));
  if (STRINGS.appTagline) teile.push(/[.!?…]$/.test(STRINGS.appTagline) ? STRINGS.appTagline : sentenceEnd(STRINGS.appTagline));   // kein Doppelpunkt, wenn der Satz schon schließt
  if (STRINGS.welcomeUnterzeile) teile.push(STRINGS.welcomeUnterzeile);
  return teile.join(' ').replace(/\s+/g, ' ').trim();
}
// Text der AKTUELL sichtbaren Sicht (für den globalen Topbar-Schalter).
function vorleseTextAktuell() {
  // Welcome-Overlay sichtbar? Dann die Einführung.
  const ov = (typeof document !== 'undefined') && document.getElementById('overlay');
  const ovSichtbar = ov && ov.style && ov.style.display !== 'none' &&
    !(ov.classList && ov.classList.contains && ov.classList.contains('weg'));
  if (typeof aktiveAnsicht !== 'undefined') {
    if (aktiveAnsicht === 'situation') return vorleseTextSituation(aktiveSituationId);
  }
  // Im Notfall-/Angehörigen-Vollbild und Sektor-Sicht: aktiver Sektor.
  if (typeof aktiverSektorId !== 'undefined' && aktiverSektorId && SEKTOR_BY_ID[aktiverSektorId]) {
    return vorleseTextSektor(SEKTOR_BY_ID[aktiverSektorId]);
  }
  if (ovSichtbar) return vorleseTextWelcome();
  return '';
}

// Diktier-Hinweis (Tastatur-Mikrofon) — bürgernah, unaufdringlich. Reiner String, im Bearbeiten-
// Modus eines Bereichs/Situationsblatts eingefügt. KEINE Cloud-Spracherkennung.
function diktierHinweisHTML() {
  return '<p class="diktier-hinweis">' + svgIcon(ICONS.volume2, 'iconText') + ' ' +
    escapeHTML(STRINGS.diktierHinweis) + '</p>';
}

// Hinweis (Typografie-Auftrag D): Der frühere Bereichs-Kopf-Vorlese-Knopf (vorleseSichtKnopfEinsetzen)
// wurde entfernt — er war funktional identisch zum Topbar-Schalter #tb-vorlesen (beide riefen
// vorleseToggle() ohne Argument, lasen dieselbe aktuelle Sicht). Vorlesen bleibt über die Topbar
// (.a11y-leiste, ARIA intakt) und über den Welcome-Knopf erreichbar.

/* ════════════════════════════════════════════════════════════════════════
   ERINNERUNGEN (Aufräumen Teil 2) + VERSIONS-HINWEIS (Teil 3)
   ────────────────────────────────────────────────────────────────────────
   Reine, testbare Logik — KEINE Krypto, KEINE Export-/Import-Mappings. Alle
   Datums-Rechnungen laufen rein lokal beim Öffnen/Anzeigen. Ehrlich: die App
   kann NICHT pushen/benachrichtigen; sie rechnet die Fälligkeit aus den im
   Depot hinterlegten Zeit-Datenpunkten, sobald sie geöffnet wird.
   ════════════════════════════════════════════════════════════════════════ */
// Tages-Stempel im selben Format wie data.mappe[].hinzugefuegtAm ("JJJJ-MM-TT", LOKAL).
// Duck-Typing statt `instanceof Date` — robust auch über Realm-Grenzen (Tests/Iframe).
// ⚠ Ohne Argument fällt die Funktion auf die Systemzeit zurück, und der Aufrufer bei
// `doc.aktualisiertAm` schreibt das Ergebnis ins Depot — sie ist also eine Schreibstelle
// und muss lokal rechnen, im Gleichklang mit hinzugefuegtAm (Posten 21).
function _erIsoVon(jetzt) {
  const d = (jetzt && typeof jetzt.getTime === 'function' && !isNaN(jetzt.getTime())) ? jetzt : new Date();
  return heuteLokal(d);
}
function _erParseIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}
// Ganze Tage von „heute" bis zum Ziel-Datum (negativ = liegt in der Vergangenheit).
function _erTageBis(zielIso, jetzt) {
  const z = _erParseIso(zielIso);
  if (z == null) return null;
  const j = _erParseIso(_erIsoVon(jetzt));
  return Math.round((z - j) / 86400000);
}
// Datum + N Monate (Überlauf normalisiert die Date-Mechanik selbst).
function _erDatumPlusMonate(iso, monate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], (+m[2] - 1) + (parseInt(monate, 10) || 0), +m[3]));
  return d.toISOString().slice(0, 10);
}

/* ── Versions-Hinweis (rein lokal aus BUILD_DATUM) ──────────────────────── */
// Alter der App in Tagen (null, wenn kein gültiges Build-Datum gesetzt ist).
function versionAlterTage(jetzt, buildDatum) {
  const b = buildDatum || BUILD_DATUM;
  const t = _erTageBis(b, jetzt);
  return (t == null) ? null : (t === 0 ? 0 : -t);
}
/* Die Fassung im Öffnen-Schirm, nur als Datei geöffnet (Befund ALTE-FASSUNG-OHNE-HINWEIS, 18.11.2026): dort gibt es keinen Service Worker,
   die Anwendung bleibt auf ihrem Stand. Der Satz nennt das Datum der Fassung (Jahr vierstellig) und dass die Daten bei einer
   Aktualisierung unverändert bleiben; der Link sagt, was er tut: die Aktualisierungs-Adresse der Marke ansehen, benannt nach
   ihrem Host. Rein lokal aus BUILD_DATUM, kein Abruf; ein Abruf auf Klick ist ein eigener Posten (OEFFNEN-SCHIRM-NEUE-VERSION-ABRUF).
   Ab VERSION_HINWEIS_DATEI_TAGE steht derselbe Satz in der Hinweisform. Ohne Aktualisierungs-Adresse der Marke keine Zeile. */
// Knopf zur Aktualisierungs-Adresse der Marke, benannt nach ihrem Host ({adresse}); ohne gültige Adresse kein Knopf (14.12.2026,
// gemeinsam für den Fassungs-Hinweis und den Hinweis vor dem Depot bei einer Sprache ohne volles Modul).
// Das ID-Attribut kommt wörtlich (' id="…"'), damit die ID im Quelltext steht (Probe-Hülle und Suche finden sie).
function _aktualisierungsKnopfHTML(idAttr, schluessel) {
  let host = '';
  try { host = new URL(_markeAktualisierungen()).host; } catch (_) { return ''; }
  return textElement('button', 'type="button" class="btn-dezent"' + idAttr, vorDepotText(schluessel).replace('{adresse}', host));
}
function _dateiFassungZeileHTML(jetzt) {
  const knopf = _aktualisierungsKnopfHTML(' id="co-fassung-suchen"', 'oeffnenFassungLink');
  if (!_istDateiHerkunft() || !knopf) return '';
  const datum = datumKurzAnzeige(BUILD_DATUM);
  const alt = versionHinweisFaellig(jetzt || new Date(), BUILD_DATUM, VERSION_HINWEIS_DATEI_TAGE);
  return '<div id="co-fassung">'
    + (alt ? '<p class="einst-version-hinweis">' : '<p class="einst-hint">') + escapeHTML(vorDepotText('oeffnenFassungSatz').replace('{version}', fassungAnzeige()).replace('{datum}', datum)) + '</p>'
    + '<p class="welcome-sek-hint">' + knopf + '</p></div>';
}
// Die Aktualisierungs-Adresse der Marke in einem neuen Tab: der eine bewusste Netz-Schritt, aus den Einstellungen und aus dem Öffnen-Schirm.
function _aktualisierungsSeiteOeffnen() {
  const ziel = _markeAktualisierungen();
  if (ziel && typeof window !== 'undefined' && typeof window.open === 'function') window.open(ziel, '_blank', 'noopener,noreferrer');
}
// Soll der „schau, ob es eine neuere gibt"-Hinweis erscheinen? (Schwelle ~6 Monate.)
function versionHinweisFaellig(jetzt, buildDatum, schwelleTage) {
  const alter = versionAlterTage(jetzt, buildDatum);
  if (alter == null) return false;
  const s = (schwelleTage == null) ? VERSION_HINWEIS_SCHWELLE_TAGE : schwelleTage;
  return alter > s;
}

/* ── Erinnerungs-Datenmodell (zielId → Zeit-Datenpunkte) ────────────────── */
const ERINNERUNG_TERMIN_FENSTER_TAGE = productInterval('upcomingAppointmentsDays');   // „Anstehende Termine": Fenster in Tagen

/* ── Ampel-Status (grün/gelb/rot) — übernommen aus beta.16 ──────────────────
   Skaliert am Intervall, das die Bürgerin gesetzt hat:

     basis      = aktualisiertAm || erstelltAm
     intervall  = pruefIntervallMonate (nur wenn > 0; sonst KEINE Intervall-Stufe)

   KEIN stiller Default mehr (Block Prüftermine, 23.07.2026): Ohne gesetztes Intervall
   entsteht keine Intervall-Stufe. Eine Patientenverfügung gilt nach § 1827 BGB lebenslang;
   die früheren 12 Monate waren keine Regel, die Vivodepot wiedergab, sondern eine, die es
   AUFSTELLTE — und noch dazu aus einer unsichtbaren Zahl. Kein Intervall = keine Aussage.
     grün  wenn  jetzt <  basis + (intervall − 1) Monate   → „Aktuell"
     gelb  wenn  jetzt <  basis + (intervall + 2) Monate   → „Bald fällig"
     rot   sonst (jetzt ≥ basis + (intervall + 2) Monate)  → „Überfällig"

   Für intervall = 12 ist das byte-genau die b16-Logik (< 11 / 11..<14 / ≥ 14).

   Ein zusätzliches hartes ablaufDatum (Ausweis/Pass) ÜBERSTEUERT nur nach oben
   (eskaliert, deeskaliert nie): in den nächsten 30 Tagen → mindestens GELB,
   überschritten → ROT. Endstufe = die schärfere von Intervall- und Ablauf-Stufe. */
const ERINNERUNG_AMPEL_GELB_PUFFER_MONATE = Number.isFinite(productInterval('overdueBufferMonths')) ? productInterval('overdueBufferMonths') : 0;   // Gelb-Fenster nach Intervall-Ende
const _AMPEL_RANG = { gruen: 0, gelb: 1, rot: 2 };
// Liefert für einen Eintrag { stufe:'gruen'|'gelb'|'rot', text, basisDatum, ablaufDatum, tageBis }
// oder null, wenn der Eintrag KEIN Datum trägt (dann keine Ampelzeile).
function dokumentAmpelStatus(e, jetzt) {
  if (!e || typeof e !== 'object') return null;
  const basis = e.aktualisiertAm || e.erstelltAm || null;
  const hatAblauf = !!e.ablaufDatum;
  if (!basis && !hatAblauf) return null;   // Eintrag ohne Datum → keine Ampel

  let stufe = null;   // Intervall-Stufe: nur bei Basis-Datum UND gesetztem Intervall
  const ivGesetzt = parseInt(e.pruefIntervallMonate, 10);
  if (basis && ivGesetzt > 0) {
    const iv = ivGesetzt;
    const gruenBis = _erDatumPlusMonate(basis, iv - 1);
    const gelbBis  = _erDatumPlusMonate(basis, iv + ERINNERUNG_AMPEL_GELB_PUFFER_MONATE);
    if (gruenBis != null && _erTageBis(gruenBis, jetzt) > 0) stufe = 'gruen';
    else if (gelbBis != null && _erTageBis(gelbBis, jetzt) > 0) stufe = 'gelb';
    else stufe = 'rot';
  }

  // Ablauf-Übersteuerung — eskaliert nur.
  let tageBis = null;
  if (hatAblauf) {
    tageBis = _erTageBis(e.ablaufDatum, jetzt);
    let ablaufStufe = 'gruen';
    // A463 (22.08.2026): das feste 30-Tage-Fenster war der Ablauftag selbst, kein Vorlauf —
    // ein Aufenthaltstitel, der drei Monate vor Ablauf verlängert werden muss, sah das ELF
    // Wochen zu spät gelb. `vorlaufTage` ist optional, pro Katalog-Eintrag (Standarddokument
    // ODER Feld-Pseudo-Eintrag, s. dokumentAusStandard/prueftermineFelder) live nachgeschlagen
    // — kein Depotwert, keine Migration. Ohne Angabe unverändert das globale Fenster.
    const vorlaufTage = (parseInt(e.vorlaufTage, 10) > 0) ? parseInt(e.vorlaufTage, 10) : ERINNERUNG_TERMIN_FENSTER_TAGE;
    if (tageBis != null) {
      if (tageBis < 0) ablaufStufe = 'rot';
      else if (tageBis <= vorlaufTage) ablaufStufe = 'gelb';
    }
    if (stufe == null || _AMPEL_RANG[ablaufStufe] > _AMPEL_RANG[stufe]) stufe = ablaufStufe;
  }
  if (stufe == null) return null;
  const text = (stufe === 'rot') ? STRINGS.ampelStatusRot
             : (stufe === 'gelb') ? STRINGS.ampelStatusGelb : STRINGS.ampelStatusGruen;
  return { stufe, text, basisDatum: basis, ablaufDatum: e.ablaufDatum || null, tageBis };
}

/* ════════════════════════════════════════════════════════════════════════
   DOKUMENT-EBENE (U2-ADR-014) — Datenmodell + Migration (Stufe 2, Einheit 1)
   ────────────────────────────────────────────────────────────────────────
   Ein Dokument ist ein DÜNNER, benannter Datensatz, der auf bestehende Felder
   (data.sektoren) und optional eine Mappe-Datei (mappeRef = ref:mappe) VERWEIST
   und eigene Metadaten trägt — KEIN zweiter Werte-Speicher (ADR-014 Entscheidung;
   U2-ADR-010). Liegt als eigener Top-Level-Schlüssel data.dokumente[] im
   verschlüsselten Depot-Teil. Hält KEINE Datei-Bytes (Krypto-Agnostik,
   Konsequenz 10). Die Zeit-Feldnamen (aktualisiertAm/erstelltAm/
   pruefIntervallMonate/ablaufDatum) tragen die Zeit-Datenpunkte direkt,
   auf denen die Ampel-Logik (dokumentAmpelStatus) rechnet
   (Konsequenz 1). Reine, testbare Logik — KEINE Krypto, KEINE Render-/UI-Änderung.
   Stufe 2, Einheit 1: NUR Datenmodell + Migration. KEIN Eingabe-Panel, KEINE
   Standard-Listen in SEKTOREN, KEINE Wizard-/Prüfblatt-Anbindung (spätere Einheiten).
   ════════════════════════════════════════════════════════════════════════ */
// 'modul' (U2-ADR-370, 08.09.2026, Produktentscheidung "modul prüftermin ja"): ein
// logikModul kann eine periodische Prüfpflicht MITBRINGEN (pruefIntervallMonate am Modul-
// Schema) — der Datensatz trägt dieselbe Zeit-Mechanik wie jede andere Quelle, keine Sonderrolle.
const DOKUMENT_QUELLEN = ['standard', 'eigen', 'migration', 'erkannt', 'erkannt-abgelehnt', 'modul', 'import'];   // quelle-Domäne (U2-ADR-014: 'erkannt'/'erkannt-abgelehnt' = Erkennungs-Stufe, analog 'migration')
// Setzbare Felder über dokumentSetzen (id/erstelltAm/migriertAus sind unveränderlich).
// 'adresse'/'partei' („Drei Reste an der Listen- und Eintragsmechanik", 12.08.2026,
// Befund 2, M3-Nachlese): zwei additive Freitextfelder — „Bezug" wird ausdrücklich NICHT als
// eigenes Feld nachgebaut, das ist die Eintrag-Referenz aus M3 Zug 1 und existiert bereits.
const DOKUMENT_FELDER_SETZBAR = ['typ', 'name', 'sektorId', 'gueltigAb',
  'pruefIntervallMonate', 'ablaufDatum', 'aktualisiertAm', 'mappeRef',
  'istStandard', 'quelle', 'sensibel', 'felder', 'adresse', 'partei'];

/* Schema 84 (20.09.2026, „Englisch vor v1"): NUR die sieben Dokumenttyp-Codes ohne
   eigenen Generator/Wizard. Die sechs komplexen (enduring-power-of-attorney u.a.) folgen erst in einer
   eigenen L4-Stufe, Daten und Kern-Code zusammen — s. Kommentar an depotNormalisieren(). Ratsche
   gegen ihr versehentliches Anwachsen: eine Ratsche. */
const _DOKUMENTTYPEN_FRUEHER = inhaltAusModul('dokumenttypen-frueher', 'objekt');
const DOKUMENTTYP_ALT_ZU_NEU_84 = _DOKUMENTTYPEN_FRUEHER.schema84 || Object.freeze({});

/* Schema 84 -> 85 (L4, Entscheidung 20.09.2026, amtliche Terminologie-Recherche
   20.09.2026 — Quelle je Code im internen Migrationsplan-Bericht, Abschnitt „Amtliche
   Terminologie-Recherche"). Wächst Code für Code, s. Kommentar an der Migrationsstufe
   selbst (depotNormalisieren) — nur zusammen mit der zugehörigen Kern-Code-Umbenennung
   im selben Commit.
     bankvollmacht -> neuer Code im Modul dokumenttypen-frueher (kein Rechtsinstitut, gebräuchliche Bezeichnung,
     BMJ-Formular „Konto-/Depot-/Schrankfachvollmacht" als Beleg — keine amtliche engl. Fassung
     gefunden, Vorschlag ungeprüft/wie erwartet).
     testament -> will (BGB § 1937, amtliche Übersetzung — sicher, trivial, kein Konflikt
     zwischen Gesetzestext und BMJ-Formular). Zweiter Code, ZWEITER echter Datenort
     (provisionInstruments[].instrument, s. Kommentar an der Migrationsstufe). */
const DOKUMENTTYP_ALT_ZU_NEU_L4 = _DOKUMENTTYPEN_FRUEHER.schema86 || Object.freeze({});

// Frühere Felder von Situationen, die in einen Bereich gezogen sind (Stufen 85 und 89). Die Lese-App liest dasselbe Modul.
const _SITUATIONSFELDER_FRUEHER = inhaltAusModul('situationsfelder-frueher', 'objekt');
/* Der Freitext eines früheren Situationsfelds wird EIN Eintrag einer Liste (Stufe 84 -> 85). Der alte Wert bleibt stehen; steht der Text
   schon in der Liste, kommt er nicht noch einmal dazu. Kern und Lese-App tragen dieselbe Funktion. */
function _situationstextInListe(ziel, u) {
  const sit = ziel.situationen && ziel.situationen[u.situationId];
  const alt = sit && sit[u.feldId];
  if (typeof alt !== 'string' || !alt.trim()) return;
  const text = alt.trim();
  if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
  if (!ziel.sektoren[u.sektorId] || typeof ziel.sektoren[u.sektorId] !== 'object') ziel.sektoren[u.sektorId] = {};
  const sek = ziel.sektoren[u.sektorId];
  const liste = Array.isArray(sek[u.liste]) ? sek[u.liste] : [];
  if (!liste.some((e) => e && e[u.unterfeld] === text)) liste.push({ [u.unterfeld]: text });
  sek[u.liste] = liste;
}
function _altbestandVollstaendig() {
  return KENNUNG_MAPPING.length > 0 && (_BEREICH_ABLAUF.subfieldsKeptUnderFormerKey || []).length > 0 && PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88.length > 0 && B16_INSTRUMENT_IMPORT.length > 0 && Object.keys(DOKUMENTTYP_ALT_ZU_NEU_84).length > 0 && Object.keys(DOKUMENTTYP_ALT_ZU_NEU_L4).length > 0 && !!_PRO_IDENTITAET_FRUEHER.von && !!_PRO_IDENTITAET_FRUEHER.felder
    && ['kinder', 'listeAusFeldern', 'instrument', 'umfangAusArt', 'auswahlZuFeldern', 'bereichUmzug', 'kiVerfuegung', 'kataloge', 'modulAbgeloest',
      'anschrift', 'annahmeRechtsraum', 'nurMitWert', 'umschlagFelderFrueher', 'textVorsaetze'].every((n) => !!_eigenerWert(_ALTBESTAND_STUFEN, n))
    && _upgradeTablesComplete() && !!_upgradeNotePlace()
    && ['versicherungen', 'personenstand'].every((n) => !!_eigenerWert(_SITUATIONSFELDER_FRUEHER, n));
}

// Lazy-init des Registers (rückwärtskompatibel: alte Depots ohne data.dokumente
// brechen nicht — das Array wird beim ersten Zugriff additiv angelegt). Das optionale
// d-Argument erlaubt das Arbeiten auf einem übergebenen Daten-Objekt (Migration);
// ohne Argument das globale `data` (Lazy-Root-Muster).
function _dokumenteRoot(d) {
  const ziel = d || data;
  if (!ziel || typeof ziel !== 'object') return null;
  if (!Array.isArray(ziel.dokumente)) ziel.dokumente = [];
  return ziel.dokumente;
}

// Feld-Adressierung als Objekt-Array [{sektorId, feldId}] (Konsequenz 7) — defensiv
// normalisiert; nur wohlgeformte Einträge bleiben erhalten.
function _dokumentFelderNormalisieren(felder) {
  if (!Array.isArray(felder)) return [];
  const out = [];
  for (const f of felder) {
    if (f && typeof f === 'object' &&
        typeof f.sektorId === 'string' && typeof f.feldId === 'string') {
      const ref = { sektorId: f.sektorId, feldId: f.feldId };
      // Eintrag-Bezug (M3, 11.08.2026): optionale Zeilen-id (U2-ADR-071-Nachtrag),
      // WO eindeutig auflösbar — s. _standardDokumentFelderMitZeile/Migration Schema 58→59.
      // Fehlt sie, bleibt die Referenz wie bisher feld-basiert (Rettungsfeld, U2-ADR-050-Muster).
      if (typeof f.zeilenId === 'string' && f.zeilenId) ref.zeilenId = f.zeilenId;
      out.push(ref);
    }
  }
  return out;
}

function dokumentLesen(id) {
  const r = (data && Array.isArray(data.dokumente)) ? data.dokumente : null;
  if (!r) return null;
  return r.find(d => d && d.id === id) || null;
}

// Dedup-Guard BY TYP über ALLE Herkünfte (migration/eigen/standard/erkannt/…) — Entscheidung
// (U2-ADR-014, Einheit 4): existiert irgendein Dokument-Datensatz dieses typ,
// wird kein zweiter angelegt. Wiederverwendbar — die spätere Erkennung baut darauf auf.
// Liefert den ERSTEN Treffer (Anlege-Reihenfolge); null/'' typ → kein Treffer.
function dokumentFuerTyp(typ) {
  const r = (data && Array.isArray(data.dokumente)) ? data.dokumente : null;
  if (!r || typeof typ !== 'string' || !typ) return null;
  return r.find(d => d && d.typ === typ) || null;
}
function dokumentTypExistiert(typ) {
  return dokumentFuerTyp(typ) != null;
}

// Legt einen Dokument-Datensatz an: vergibt id (falls fehlt), setzt erstelltAm/
// aktualisiertAm, koppelt aktualisiertAm := gueltigAb beim Anlegen (falls gueltigAb
// gesetzt und aktualisiertAm nicht ausdrücklich übergeben; danach entkoppelt —
// Produktentscheidung), Defaults sensibel:false, quelle:'eigen', istStandard:false,
// felder:[]. Schreibt KEINE Feld-Werte (nur Referenzen).
// U2-ADR-373 (08.09.2026): optionales drittes Argument `d` — dieselbe Migrations-Sicherheit
// wie überall sonst (`_dokumenteRoot(d)`): ein Aufrufer, der auf
// einem noch nicht globalen Depot-Objekt arbeitet (Migration, `modulEinlassen(text, ziel, …)`
// mit fremdem `ziel`), darf das Ziel nennen, statt still am globalen `data` vorbeizuschreiben.
// Ohne drittes Argument geht der Datensatz ins offene Depot und wird als Änderung markiert. Mit ausdrücklichem Ziel (Migration,
// Einlassen, ein Schreibweg, der selbst schon markiert) markiert der Aufrufer. Dieselbe Regel gilt für dokumentOrtSetzen.
function dokumentAnlegen(obj, jetzt, d) {
  const r = _dokumenteRoot(d);
  if (!r) return null;
  const heute = _erIsoVon(jetzt);
  const src = (obj && typeof obj === 'object') ? obj : {};
  const iv = parseInt(src.pruefIntervallMonate, 10);
  const doc = {
    id: src.id || uuidV4(),
    typ: (typeof src.typ === 'string') ? src.typ : '',
    name: (typeof src.name === 'string') ? src.name : '',
    sektorId: (typeof src.sektorId === 'string') ? src.sektorId : '',
    gueltigAb: src.gueltigAb || null,
    ablaufDatum: src.ablaufDatum || null,
    aktualisiertAm: src.aktualisiertAm || null,
    erstelltAm: src.erstelltAm || heute,
    felder: _dokumentFelderNormalisieren(src.felder),
    mappeRef: (src.mappeRef && typeof src.mappeRef === 'object') ? src.mappeRef : null,
    istStandard: (src.istStandard === true),
    quelle: (DOKUMENT_QUELLEN.indexOf(src.quelle) >= 0) ? src.quelle : 'eigen',
    sensibel: (src.sensibel === true),
    // Befund 2 (s. Kommentar bei DOKUMENT_FELDER_SETZBAR) — additiv, leer bei jedem
    // Bestandsdokument, das sie nie gesetzt hat.
    adresse: (typeof src.adresse === 'string') ? src.adresse : '',
    partei: (typeof src.partei === 'string') ? src.partei : '',
  };
  if (iv > 0) doc.pruefIntervallMonate = iv;
  // aktualisiertAm := gueltigAb beim Anlegen (falls nicht ausdrücklich übergeben);
  // sonst heute. Danach sind gueltigAb (fachlich) und aktualisiertAm (Prüf-Basis) entkoppelt.
  if (!doc.aktualisiertAm) doc.aktualisiertAm = doc.gueltigAb || heute;
  r.push(doc);
  if (!d) markiereUngespeichert(1);
  return doc;
}

/* ── DAS DOKUMENT ALS GEGENSTAND (Bauplan Dokumente einfach, Wagen L1, 07.11.2026) ─────────────────────────────────
   Ein Dokument ist der Datensatz in data.dokumente[]. Die Datei liegt weiter in data.mappe[] (mappeRef), ein Ablageort im
   eigenen Register data.dokumentOrte { <dokumentId>: Text }. Die Art wird abgeleitet, nicht gespeichert: Datei, Foto
   (Datei mit Bild-Typ), Ablageort, oder Datei und Ort zugleich.
   WARUM EIN EIGENES REGISTER UND KEIN FELD `ort` AM DATENSATZ: Ein Ablageort ist sensibel (Entscheidung 24.08.2026). Der
   enge Empfänger-Zuschnitt kopiert einen Dokument-Datensatz ganz (empfaengerBereichsDokumente). Ein älterer Kern kennt
   ein neues Feld nicht und gäbe es dort mit hinaus, auch hinter dem Versionstor, das nur das Schreiben sperrt. Ein eigenes
   Register kennt er nicht und gibt es nie heraus; dieser Kern gibt es nur mit dem weiten Baustein.
   Probe: tests/dokument-gegenstand.test.js. */
function dokumentOrteRoot(d) {
  const ziel = d || data;
  if (!ziel || typeof ziel !== 'object') return null;
  if (!ziel.dokumentOrte || typeof ziel.dokumentOrte !== 'object' || Array.isArray(ziel.dokumentOrte)) ziel.dokumentOrte = {};
  return ziel.dokumentOrte;
}
function dokumentOrt(id, d) {
  const q = d || data;
  const r = (q && q.dokumentOrte && typeof q.dokumentOrte === 'object') ? q.dokumentOrte : null;
  const w = r && Object.prototype.hasOwnProperty.call(r, id) ? r[id] : '';
  return (typeof w === 'string') ? w : '';
}
// Leerer Text entfernt den Ort. Ein unbekanntes Dokument bekommt keinen Ort (kein verwaister Eintrag im Register).
function dokumentOrtSetzen(id, text, d) {
  const q = d || data;
  if (!q || !Array.isArray(q.dokumente) || !q.dokumente.some((x) => x && x.id === id)) return false;
  const r = dokumentOrteRoot(q);
  const s = (typeof text === 'string') ? text.trim() : '';
  if (s) r[id] = s; else delete r[id];
  if (!d) markiereUngespeichert(1);
  return true;
}
function _dokumentDatei(doc, d) {
  const q = d || data;
  const ref = doc && doc.mappeRef && typeof doc.mappeRef.ref === 'string' ? doc.mappeRef.ref : '';
  if (!ref || !q || !Array.isArray(q.mappe)) return null;
  return q.mappe.find((m) => m && m.id === ref) || null;
}
function dokumentArt(doc, d) {
  const datei = _dokumentDatei(doc, d);
  const foto = !!(datei && /^image\//.test(String(datei.mime || '')));
  return { datei: !!datei && !foto, foto, ort: !!(doc && dokumentOrt(doc.id, d)) };
}
// Alle Verweise { ref: id } in Bereichen und Situationen — ein Profilfoto ist so eine Mappe-Datei, aber kein Dokument.
function _mappeVerweiseInFeldern(q) {
  const ids = new Set();
  (function lauf(x) {
    if (Array.isArray(x)) { x.forEach(lauf); return; }
    if (!x || typeof x !== 'object') return;
    if (typeof x.ref === 'string' && x.ref !== '') ids.add(x.ref);
    for (const k of Object.keys(x)) lauf(x[k]);
  })([q.sektoren, q.situationen]);
  return ids;
}
