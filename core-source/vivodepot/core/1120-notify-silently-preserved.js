/* Eine Erfolgsmeldung, die nur auf dem stillen Sichern beruht: erst das Ende der Kette, dann der Satz. */
async function stillGesichertMelden(text, art, knopf) {
  const generation = _dialogGeneration;
  await _internAutoSpeichernAbschluss();
  if (generation !== _dialogGeneration) return;   // inzwischen gesperrt
  try { if (_letzterSpeicherFehlgeschlagen) ui.toast(STRINGS.saveStatusFehlgeschlagen, 'fehler'); else ui.toast(text, art, knopf); } catch (_) {}
}
/* Der Wortlaut des Zustands „keine aktuelle Datei“ nach dem, was wahr ist (Entscheidung 19.11.2026): wurde das Depot noch nie als Datei
   gesichert, heißt er „Noch nicht als Datei gesichert“; gibt es eine frühere Sicherung, „Änderungen noch nicht gesichert“ und darunter, wann
   sie war. Ob es sie gibt, sagt dieselbe Bedingung wie die Sicherungs-Erinnerung (exportErinnerungModell().jeExportiert, U2-ADR-211). „Änderungen“
   steht nur, wenn seither etwas geändert wurde (aenderungenSeither > 0); sonst ist die Datei nicht veraltet, und die Überschrift nennt nur,
   wann sie gesichert wurde. Gilt
   für die rote Zeile im Kopf und für das Blatt am gekappten Zeichen. */
function saveStatusKeineDateiTexte() {
  let iso = null, geaendert = false;
  try { const m = exportErinnerungModell(); if (m.jeExportiert) { iso = _sicherungsStandDesDepots().letzteDateiIso; geaendert = m.aenderungenSeither !== 0; } } catch (_) { iso = null; }
  const d = iso ? new Date(iso) : null;
  if (!d || isNaN(d.getTime())) return { titel: STRINGS.saveStatusKeineDatei, satz: '' };
  const satz = String(STRINGS.saveStatusZuletztAlsDatei)
    .replace('{datum}', () => datumKurzAnzeige(iso, { jahrVoll: true }))
    .replace('{uhrzeit}', () => _uhrzeitNachRegel(d));
  return geaendert ? { titel: STRINGS.saveStatusAenderungenNichtGesichert, satz } : { titel: satz, satz: '' };
}
/* Der volle Titel des Zustands „keine aktuelle Datei“: für die Pille, für den Namen des Info-Zeichens daneben und für sein Blatt, damit alle drei
   dasselbe sagen. */
function saveStatusKeineDateiTitel(m) {
  return m.ohneCode ? STRINGS.dateiOhneCodeTitel : saveStatusKeineDateiTexte().titel;
}
// Reines, testbares Status-Modell (jetzt VIER Zustände): kein Sektor-/DOM-Bezug.
//   'fehlgeschlagen' — letzter Schreibversuch scheiterte (Vorrang vor allen anderen)
//   'ungespeichert' — offene Edits (Knopf aktiv)   · 'keine-datei' — gespeichert, keine aktuelle Datei (Knopf aktiv)
//   'als-datei'     — aktuelle Sicherungsdatei liegt vor (Knopf ruhig)
function saveStatusModell() {
  // Vorführung (v872, 02.10.2026): ein eigener Zustand vor allen anderen. Die Vorführung zeigt erfundene
  // Daten und speichert nichts; jeder der übrigen Zustände behauptete dort etwas Falsches („aktuell ✓“
  // ebenso wie „1 Änderung“). Kein Knopf, denn es gibt nichts zu sichern.
  if (typeof imVorfuehrung === 'function' && imVorfuehrung()) return { zustand: 'vorfuehrung', anzahl: 0, knopfAktiv: false };
  // Nachtrag (Gesamtumbau 08.08.2026, Zug 1): `wiederholt` unterscheidet den ERSTEN Fehlschlag
  // (kann ein selbstheilender Aussetzer sein) vom ZWEITEN in Folge (rechtfertigt den Ausweg-Hinweis).
  if (_letzterSpeicherFehlgeschlagen) return { zustand: 'fehlgeschlagen', anzahl: _ungespeicherteAenderungen, knopfAktiv: true, wiederholt: _speicherFehlschlagAnzahlInFolge >= SPEICHER_FEHLSCHLAG_SCHWELLE_WIEDERHOLT, grund: _letzterSpeicherFehlschlagGrund };
  // Zug 1 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026) — VOR dem anzahl>0-Zweig: ein
  // Anker-Download markiert diesen Zustand, OHNE den Zähler zu nullen (S14, ehrlich — Vivodepot
  // weiß nicht, ob die Datei ankam). Stünde die anzahl-Prüfung zuerst, verdeckte sie diesen
  // Zustand IMMER, sobald vor dem Sichern etwas offen war — dem Regelfall. markiereUngespeichert()
  // löscht das Flag bei jeder neuen Änderung (die offene Frage von vorhin ist dann überholt).
  if (_letzteDateiSicherungUnbestaetigt) return { zustand: 'unbestaetigt', anzahl: _ungespeicherteAenderungen, knopfAktiv: true };
  if (_ungespeicherteAenderungen > 0) return { zustand: 'ungespeichert', anzahl: _ungespeicherteAenderungen, knopfAktiv: true };
  if (_aktuelleDateiSicherung)        return { zustand: 'als-datei',     anzahl: 0, knopfAktiv: false };
  /* SPEICHERANZEIGE ROT OHNE SICHERUNGSKOPIE (Entscheidung 17.11.2026): „Ist noch keine Sicherungskopie gemacht oder ist die Sicherung
     fällig, droht Datenverlust. Das ist kritisch und wird rot, mit dem Knopf ‚Sicherungskopie erstellen‘. Ein grüner Haken ohne
     Sicherungskopie entfällt.“ Das gilt auf jedem Browser. Ob es so weit ist, sagt allein exportErinnerungModell().faellig, dieselbe
     Bedingung wie die Erinnerung. „Auf diesem Gerät aktuell“ (U2-ADR-237) steht nur, wenn eine Sicherungskopie besteht und nicht fällig ist.
     Kein Dialog (12.11.2026): nur der Zustand im Kopf. `kopieFehlt` heißt: das Gerät hat den Stand, was fehlt, ist die Datei.
     Probe: tests/speicherstatus-rot-ohne-sicherungskopie.test.js. */
  /* SPEICHERSTATUS-WEBKIT-AKTUELL-OHNE-DATEI (HOCH, 27.11.2026): auf WebKit im Tab ist die Datei der dauerhafte Ort (der Browser
     räumt seinen Speicher nach sieben Tagen ohne Besuch). Dort heißt „aktuell“ nur, was in einer Datei steht: ist seit der letzten
     Datei etwas geändert oder gibt es noch keine, gilt „Ihre Datei ist nicht aktuell“ mit aktivem Knopf, nicht „Auf diesem Gerät
     aktuell ✓“. Beides steckt in `faellig` (webkitFrist, s. exportErinnerungModell); dazu kommt dort die Datei ohne Code. */
  const intern = internerSpeicherModus();
  const ohneCode = dateiOhneCodeFaellig();
  if (intern && !ohneCode && !exportErinnerungModell().faellig) return { zustand: 'intern-aktuell', anzahl: 0, knopfAktiv: false };
  return { zustand: 'keine-datei', anzahl: 0, knopfAktiv: true, ohneCode: ohneCode, kopieFehlt: intern };
}
// U2-ADR-212 (02.09.2026) liess den Sichern-Pillen-Klick im internen Modus bei offenen Edits nach
// innen falten. Der Nachtrag vom 03.09. (Stück 3) drehte das kurzzeitig zurück — „der Klick geht
// IMMER über die Datei" —, WEIL an diesem Tag noch jedes Feld einen Klick verlangte (das
// Firefox/Safari-Dateiflut-Risiko war also real). U2-ADR-237 (03.09.2026, spätabends, 
// Entscheidung) nimmt DIESE Prämisse weg: seither speichert JEDE Änderung still intern, ohne
// Klick. Zum Sichern auf dem Gerät braucht es den Pillen-Knopf nur nach einem Fehlschlag. Fehlt die Sicherungskopie, geht er seit der
// Entscheidung vom 17.11.2026 einen eigenen Weg (kopieFehlt, s. renderSaveStatus) — und ein Fehlschlag-Retry soll den INTERNEN Weg erneut versuchen, nicht
// eine Datei-Flut auslösen. Datei-Sicherung ist seit U2-ADR-237 ein eigener, seltener Vorgang
// („Sicherungskopie erstellen“ im Menü und an der roten Anzeige) — daher zurück zur Weiche
// (intern, wenn möglich; Datei nur, wo IndexedDB fehlt — file://, s. _istDateiHerkunft).
function saveKnopfDateiWeg(m) {
  return !internerSpeicherModus();
}
// Persistenz Stück 2 (U2-ADR-031, Verlust laut machen) — soll das Schließen warnen? Variante B:
// ungespeicherte Edits IMMER; sonst (echte Sitzung mit Inhalt) wenn KEINE aktuelle Sicherungsdatei
// vorliegt und die Nutzerin den Verlust noch nicht quittiert hat. Reines, testbares Modell.
function schliessenWarnungNoetig() {
  if (typeof imVorschau === 'function' && imVorschau()) return vorschauHatDaten(data);   // Vorschau wie bisher
  if (!data || !VdCrypto.sitzungOffen()) return false;
  // Nachtrag 08.08.2026 (Zug 2): VOR den beiden bestehenden Prüfungen — ein gescheiterter
  // Schreibversuch warnt immer, auch im (seltenen) Fall Zähler=0 + bereits quittierter Verlust
  // (z. B. ein reiner IDB-Mirror-Fehlschlag ohne eigene offene Edits). Sonst schlösse die Anwendung
  // schweigend, obwohl der letzte Schreibversuch misslang.
  if (_letzterSpeicherFehlgeschlagen) return true;
  if (_ungespeicherteAenderungen > 0) return true;                                       // offene Edits → immer
  return !_aktuelleDateiSicherung && !_dateiVerlustQuittiert && vorschauHatDaten(data);  // Inhalt ohne aktuelle Datei
}
// Topbar-Status: NUR in der echten, bearbeitbaren Sitzung (kein Vorschau, Session offen,
// Bearbeiten erlaubt). In Vorschau zeigt stattdessen der D1-Hinweis. AA pro Theme belegt.
function renderSaveStatus() {
  const el = document.getElementById('tb-save-status');
  if (!el) return;
  const echteSitzung = !!(data && !imVorschau() && VdCrypto.sitzungOffen() && Modus.darfBearbeiten());
  // Vorführung (v872): Die Pille steht auch dort, mit dem eigenen Zustand aus saveStatusModell. Sonst
  // fehlte der Vorführung die Anzeige, die das Produkt hat, und wer sie ansieht, hielte sie für fehlend.
  const vorfuehrung = !!(data && imVorfuehrung());
  el.hidden = !(echteSitzung || vorfuehrung);
  el.classList.toggle('ist-vorfuehrung', vorfuehrung);
  if (vorfuehrung) {
    for (const k of ['ist-fehlgeschlagen', 'ist-ungespeichert', 'ist-unbestaetigt', 'ist-keine-datei', 'ist-gespeichert']) el.classList.remove(k);
    const vIco = el.querySelector('.ico'), vTxt = el.querySelector('.tb-save-text'), vKnopf = el.querySelector('.tb-save-knopf');
    if (vIco) vIco.innerHTML = '';
    if (vTxt) vTxt.textContent = STRINGS.saveStatusVorfuehrung;
    el.title = STRINGS.saveStatusVorfuehrung;
    if (vKnopf) vKnopf.hidden = true;
    el.onclick = null;
    return;
  }
  if (el.title === STRINGS.saveStatusVorfuehrung) el.removeAttribute('title');
  if (!echteSitzung) return;
  // Persistenz Stück 1 (U2-ADR-031) + Stück 5 (Nachtrag 08.08.2026, vierter Zustand): Status ≠ Aktion.
  // Vier Zustände aus dem reinen Modell; der Knopf führt IMMER zur Datei-Sicherung (nie wieder
  // „gesichert" für reinen Cache). Häkchen nur bei aktueller Datei.
  const m = saveStatusModell();
  el.classList.toggle('ist-fehlgeschlagen', m.zustand === 'fehlgeschlagen');
  el.classList.toggle('ist-ungespeichert', m.zustand === 'ungespeichert');
  // Zug 1 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026) — eigene Klasse für den vierten
  // Zustand, keine Wiederverwendung von ist-ungespeichert (der Wortlaut behauptet dort etwas anderes).
  el.classList.toggle('ist-unbestaetigt', m.zustand === 'unbestaetigt');
  el.classList.toggle('ist-keine-datei',   m.zustand === 'keine-datei');
  el.classList.toggle('ist-gespeichert',   m.zustand === 'als-datei' || m.zustand === 'intern-aktuell');
  const ico = el.querySelector('.ico');
  const txt = el.querySelector('.tb-save-text');
  const knopf = el.querySelector('.tb-save-knopf');
  // Im roten Zustand steht ein Warnzeichen, kein Info-Zeichen daneben: der ganze Satz der Erinnerung liegt im Blatt der Anzeige.
  // Es öffnet sich am Warndreieck oder am Text der Anzeige; der Knopf trägt den Satz für Vorleseprogramme als Beschreibung.
  if (!m.knopfAktiv && speicherWarnBlatt) speicherWarnBlatt.hidden = true;   // nichts mehr zu tun: kein offenes Blatt
  // Zug 1 (Nachtrag 08.08.2026): ab der Schwelle nennt die Pille den Ausweg (Datei), statt nur
  // denselben Weg noch einmal nahezulegen — ein einzelner Fehlschlag bleibt die schlichtere Meldung.
  // U2-ADR-237: 'intern-aktuell' ist der neue Normal-Ruhezustand (kein Datei-Bezug im Wortlaut,
  // sonst würde die ehrliche Trennung aus U2-ADR-031 wieder verwischt — s. saveStatusInternAktuell).
  const text = (m.zustand === 'fehlgeschlagen') ? (m.grund === 'quota' ? STRINGS.saveStatusQuotaFehlgeschlagen
      : m.wiederholt ? speicherSatz('fehlschlagWiederholt') : STRINGS.saveStatusFehlgeschlagen)
    : (m.zustand === 'unbestaetigt') ? STRINGS.saveStatusUnbestaetigt
    : (m.zustand === 'ungespeichert')
    ? satzMit(nachZahl(m.anzahl, STRINGS.saveStatusAenderungEinzahl, STRINGS.saveStatusAenderungMehrzahl), { n: m.anzahl })
    : (m.zustand === 'als-datei') ? STRINGS.saveStatusAlsDatei
    : (m.zustand === 'intern-aktuell') ? STRINGS.saveStatusInternAktuell
    : saveStatusKeineDateiTitel(m);
  // Warndreieck bei „ungespeichert", „unbestätigt" UND „fehlgeschlagen" — alle drei brauchen
  // Aufmerksamkeit; ✓ steckt im Text der anderen zwei.
  // „keine aktuelle Datei“ ist ebenso eine Warnung und trägt dasselbe Dreieck (Befund SPEICHERSTATUS-WARNUNG-ROT, 18.11.2026; vorher die Datei).
  const warnZustand = (m.zustand === 'ungespeichert' || m.zustand === 'unbestaetigt' || m.zustand === 'fehlgeschlagen' || m.zustand === 'keine-datei');
  if (ico) ico.innerHTML = warnZustand ? svgIcon(ICONS.alertTriangle, 'iconText') : '';
  // KOPF-WARNUNG-LANGE-SAETZE (Teil B, Entscheid 20.11.2026): in den Warnzuständen steht im Kopf nur ein Kurztitel; der volle Satz bleibt im
  // zugänglichen Namen der Pille (aria-label, unten), als Hinweistext und im Blatt (speicherWarnBlattOeffnen, dort als Titel). Probe: tests/kopf-warnung-kurztitel.test.js.
  // Dazu „noch nie als Datei gesichert“ (Entscheid 02.12.2026): bei 1280 nahm der lange Satz dem Kopf die Suche. Nur dieser Fall von „keine-datei“ bekommt den
  // Kurztitel; gibt es eine frühere Sicherung oder fehlt nur der Code in der Datei, träfe er nicht zu, dort bleibt der volle Titel.
  const kurzText = (m.zustand === 'fehlgeschlagen') ? (m.grund === 'quota' ? STRINGS.saveStatusQuotaKurz : STRINGS.saveStatusFehlgeschlagenKurz)
    : (m.zustand === 'unbestaetigt') ? STRINGS.saveStatusUnbestaetigtKurz
    : (m.zustand === 'keine-datei' && !m.ohneCode && text === STRINGS.saveStatusKeineDatei) ? STRINGS.saveStatusKeineDateiKurz : '';
  const _vorherText = txt ? txt.textContent : null;
  if (txt) txt.textContent = kurzText || text;
  if (kurzText) { el.title = text; el.dataset.kurzTitel = '1'; } else if (el.dataset.kurzTitel) { el.removeAttribute('title'); delete el.dataset.kurzTitel; }
  // Am Handy steht der Satz nicht in der Kopfleiste; die Frage steht dann kurz beim Knopf, damit „Ja, angekommen“ eine Antwort ist
  // (Durchgang v1073, 25.11.2026). Am breiten Bildschirm steht der ganze Satz, die Frage bleibt per Stil verborgen.
  // Das Element entsteht hier, nicht im festen Kopf-Markup (Ratsche „Anordnung im Gerüst“: kein neues festes Element im Kopf).
  let frage = el.querySelector('.tb-save-frage');
  const vorKnopf = el.querySelector('.tb-save-knopf');
  if (!frage && vorKnopf) {
    frage = document.createElement('span');
    frage.className = 'tb-save-frage';
    frage.hidden = true;
    el.insertBefore(frage, vorKnopf);
  }
  if (frage) {
    frage.hidden = !(m.zustand === 'unbestaetigt' && m.knopfAktiv);
    frage.textContent = frage.hidden ? '' : STRINGS.saveStatusUnbestaetigtFrage;
  }
  // Zug 1 — im vierten Zustand fragt der Knopf NICHT erneut „jetzt sichern" (das stieße einen
  // weiteren unbestätigten Download an, ohne die offene Frage zu lösen), sondern lässt die
  // Bürgerin die Frage selbst auflösen: die Datei ist angekommen.
  // Fehlt nur die Sicherungskopie (kopieFehlt), heißt der Knopf wie der Menüpunkt und geht denselben Weg: auf dem Gerät liegt der Stand schon.
  const dateiWeg = saveKnopfDateiWeg(m);
  const knopfLabel = (m.zustand === 'unbestaetigt') ? STRINGS.saveStatusUnbestaetigtBestaetigen
    : m.kopieFehlt ? STRINGS[SPEICHERMODELL_HANDGRIFF]
    : dateiWeg ? STRINGS.saveStatusJetztSichern : STRINGS.saveStatusJetztSichernIntern;
  if (knopf) {
    knopf.hidden = !m.knopfAktiv;
    // A2 (2026-06-10): Icon IM Knopf, damit die Pille bei Enge (tb-eng-1) auf ein tappbares Icon kollabieren kann.
    // Kette „Anzeige erfährt Zustandsänderung" (01.09.2026, U2-ADR-186): NUR schreiben, wenn sich
    // das Label wirklich ändert. renderSaveStatus() läuft bei JEDEM markiereUngespeichert() (auch
    // wenn nur der Zähler weiterzählt, das Label aber gleich bleibt) — ein bedingungsloses innerHTML
    // ersetzt dann den Knoten, auf dem gerade ein Mausklick unterwegs ist (mousedown geschehen,
    // mouseup noch nicht), und der Klick verliert sein Ziel, ohne dass ein Fehler sichtbar wird
    // (Bericht „Sichern-Knopf erster Klick", 01.09.2026; Probe: tests/e2e/anzeige-zustandssync-autosave.spec.js).
    if (knopf.dataset.knopfLabel !== knopfLabel) {
      // Zwei Zeichen, sichtbar ist eines: das erste (Sichern), im gekappten Warnzustand das zweite, das Warndreieck (Schutz-Block).
      knopf.innerHTML = svgIcon(ICONS.save, 'iconText') + svgIcon(ICONS.alertTriangle, 'iconText') + '<span class="tb-save-knopf-text">' + escapeHTML(knopfLabel) + '</span>';
      knopf.dataset.knopfLabel = knopfLabel;
    }
    knopf.setAttribute('aria-label', knopfLabel);
    // Persistenz Stück 5 — Regel: kein bare catch(_){} auf einem Schreibpfad. Erfolg und Fehlschlag
    // laufen beide auf ein sichtbares Signal hinaus, nie auf stillschweigendes Nichts.
    const knopfAktion = (m.zustand === 'unbestaetigt') ? () => {
      bestaetigeDateiAngekommen();
      try { renderSaveStatus(); } catch (_) {}
    } : m.kopieFehlt ? async () => {
      await sicherungskopieErstellen();
      try { renderSaveStatus(); } catch (_) {}
    } : async () => {
      bearbeitungSpeichern();
      if (dateiWeg) {
        if (!(await _dateiNameSicherstellen())) return;   // Nicht-FSA: Name erfragt; Abbruch → nicht speichern
        try { await depotInDateiSichern(); } catch (_) { markiereSpeichernFehlgeschlagen(_); }
      } else {
        await speichernOderFehlschlagMarkieren();          // depotPersistieren() → intern (U2-ADR-212)
      }
      try { renderSaveStatus(); } catch (_) {}
    };
    // Gekappter Warnzustand (768 px, Handy): dort steht nur das Dreieck. Antippen nennt erst den Text in einem Blatt, der Knopf darin
    // führt die Aktion aus — ein Zeichen ohne Text speichert nicht ungefragt. In voller Breite steht der Text, der Knopf handelt direkt.
    const blattOeffnen = () => speicherWarnBlattOeffnen(knopf, text, knopfLabel, knopfAktion, speicherWarnBlattTexte(m));
    knopf.ariaDescription = m.kopieFehlt ? exportErinnerungHinweisText() : null;
    el.onclick = m.kopieFehlt ? (e) => { if (!knopf.contains(e.target)) blattOeffnen(); } : null;
    knopf.onclick = () => {
      // Gekappt heißt: der Schutz-Block zeigt im Knopf das Warndreieck statt des Sichern-Zeichens (tb-status-zeichen ab 761 px, bis 760 px immer).
      const warnZeichen = knopf.querySelector('svg:nth-of-type(2)');
      const gekappt = !!(warnZeichen && getComputedStyle(warnZeichen).display !== 'none');
      if (warnZustand && gekappt) blattOeffnen();
      else return knopfAktion();
    };
  }
  el.setAttribute('aria-label', m.knopfAktiv ? (text + ' — ' + knopfLabel) : text);
  // Ändert sich der Text des Status, misst der Kopf neu: sonst blieb nach „Noch nicht als Datei gesichert“ die Suche als Lupe stehen,
  // obwohl der kurze Titel Platz lässt (Bild KOPF-WARNUNG-LANGE-SAETZE, 02.12.2026).
  // Diese Messung lockert nur (Entscheid 03.12.2026): Jede Eingabe zeigt für einen Augenblick „1 Änderung noch nicht gesichert“, bis das
  // Speichern fertig ist. Bei 1280 px schob dieser Satz die Suche jedes Mal auf die Lupe und gleich wieder zurück; ein Klick auf Lupe
  // oder Feld ging in dem Moment ins Leere. Braucht der neue Text mehr Platz, bleibt der Kopf, wie er ist; enger stellt ihn erst die
  // nächste Messung aus Fenstergröße oder Neuaufbau. Probe: tests/e2e/kopf-suche-bleibt-beim-tippen.spec.js.
  // Am Handy gilt das nicht: dort steht immer die Lupe, und eine rot gewordene Anzeige schöbe sonst die Depot-Pille über sie.
  // Probe: tests/e2e/weg-patientenkurzakte.spec.js (Breite 375, Suche).
  if (txt && txt.textContent !== _vorherText && typeof topbarPlatzAnpassen === 'function') {
    try {
      const tb = document.querySelector('.topbar');
      const stufen = () => (tb ? [...tb.classList].filter((c) => /^tb-(eng-|status-zeichen|suche-lupe)/.test(c)).length : 0);
      const vorher = tb ? tb.className : null, vorherStufen = stufen();
      topbarPlatzAnpassen();
      if (tb && stufen() > vorherStufen && !_kopfSchmal()) { tb.className = vorher; if (typeof _kopfSucheOrdnen === 'function') _kopfSucheOrdnen(); }
    } catch (_) {}
  }
}

// Task 5 (U2-ADR-174 Teilprojekt 2, 25.08.2026): aktiv-Hervorhebung der Bottom-Tab-Leiste
// spiegeln — CSS-Regel `.bt-tab.aktiv` existiert bereits seit Task 3, blieb bisher ungesetzt.
// GEMESSEN, NICHT ANGENOMMEN (Auftragsprämisse gegen Code geprüft): der Auftragstext behauptete,
// renderTopbar() liefe „bereits nach jeder aktiveAnsicht-Änderung erneut" — das stimmt nicht.
// oeffneSektor()/oeffneVerwaltung()/oeffneEintragenUebersicht() (und alle Geschwister:
// oeffneSituation, oeffneMappe, oeffnePrueftermine, oeffneLebenslage) rufen nach einer
// aktiveAnsicht-Änderung nur renderSidebar()+renderContent(true), NIE renderTopbar() — beleg-
// bar an prueftermineSpringeZuFeld/-Dokument (oben), die genau DESHALB renderTopbar() von Hand
// ein zweites Mal aufrufen. Ein reiner Aufruf hier allein hätte die Hervorhebung nur beim
// initialen App-Betreten korrekt gesetzt, nie bei einer Tab-Navigation danach — also dem Fall,
// den der neue E2E-Test prüft. Statt renderTopbar() (schwer: Depot-Pille, Sub-Kontext-Banner,
// a11y-Schalter …) an jeder der ~10 aktiveAnsicht-Stellen zu wiederholen, sitzt diese schlanke
// Funktion an EINEM Punkt, den JEDE Navigation ohnehin durchläuft: renderContent() (s. dortiger
// zweiter Aufruf, direkt neben _dokumentTitelNachziehen()). Zusätzlich hier in renderTopbar()
// aufgerufen, damit ein direkter renderTopbar()-Aufruf (z. B. Modus-Wechsel) sie nicht vergisst.
function bottomTabsAktivSpiegeln() {
  const btUebersicht = document.getElementById('bt-uebersicht');
  const btBereiche = document.getElementById('bt-bereiche');
  if (btUebersicht) btUebersicht.classList.toggle('aktiv', aktiveAnsicht === 'kartenraster');
  if (btBereiche) btBereiche.classList.toggle('aktiv', aktiveAnsicht === 'sektor');
}

function renderTopbar() {
  // Sprunglink (WCAG 2.4.1): setzt den Fokus selbst in <main>, ohne location.hash zu ändern — der Kern liest den Hash als
  // Einstieg (Anfrage-Link), ein „#content“ darin hätte beim Neuladen eine Bedeutung, die er nicht hat.
  const sprung = document.getElementById('sprunglink');
  if (sprung) {
    sprung.textContent = STRINGS.sprunglinkText;
    sprung.onclick = (e) => { e.preventDefault(); const z = document.getElementById('content'); if (z) z.focus(); };
  }
  // Mobil-Menü-Knopf (Hamburger): nur unter dem Breakpoint sichtbar (CSS), schaltet die
  // Sidebar als Off-canvas-Drawer auf/zu. Idempotent verdrahtet; auf Desktop unsichtbar.
  const menue = document.getElementById('tb-menue');
  if (menue) {
    const ico = menue.querySelector('.ico');
    if (ico && !ico.innerHTML) ico.innerHTML = svgIcon(ICONS.menu);
    const wort = menue.querySelector('.tb-menue-wort');   // Zielbild 04 (Telefon): neben dem Zeichen steht das Wort
    if (wort) wort.textContent = STRINGS.menueKnopfWort;
    menue.onclick = toggleMenue;
  }
  const backdrop = document.getElementById('menue-backdrop');
  if (backdrop) backdrop.onclick = schliesseMenue;          // Tippen daneben schließt den Drawer
  menueSchliesswegeVerdrahten();
  // Bottom-Tab-Leiste (U2-ADR-174 Teilprojekt 2, Task 3+4): vier bereich-neutrale Hauptaktionen,
  // nur mobil sichtbar (CSS). Eintragen öffnet jetzt die Übersicht (Karten-Raster, Task 2+4)
  // statt direkt den ersten Bereich. Icon+Label idempotent aus ICONS/STRINGS gefüllt, wie
  // tb-menue/tb-kontrast oben.
  const bottomTabs = document.getElementById('bottom-tabs');
  // Nachtrag Code-Quality-Review (24.08.2026): eigener aria-label statt des Sidebar-Namens
  // (navHauptLabel) — zwei nav-Landmarks mit demselben Namen sind für eine Vorleserin nicht
  // unterscheidbar (tests/e2e/glied9-titel-und-navname.spec.js). Wie marke/sidebar: rein aus
  // STRINGS gesetzt, kein statischer Wert im Markup.
  if (bottomTabs) bottomTabs.setAttribute('aria-label', STRINGS.navSchnellzugriffLabel);
  // Vier-Tab-Leiste: Übersicht · Bereiche · Einlesen · Herausgeben. „Verwaltet“ steht im Depot-Menü (tb-depot-menue-verwaltung).
  const btUebersicht = document.getElementById('bt-uebersicht');
  if (btUebersicht) {
    btUebersicht.querySelector('.ico').innerHTML = svgIcon(ICONS.home);
    btUebersicht.querySelector('.bt-label').textContent = STRINGS.navUebersicht;
    btUebersicht.onclick = oeffneEintragenUebersicht;
  }
  const btBereiche = document.getElementById('bt-bereiche');
  if (btBereiche) {
    btBereiche.querySelector('.ico').innerHTML = svgIcon(ICONS.folder);
    btBereiche.querySelector('.bt-label').textContent = STRINGS.gruppeBereiche;
    btBereiche.onclick = () => { if (!menueOffen()) oeffneMenue(); };   // die Bereichsliste liegt im Menü: ein Tipp
  }
  const btEinlesen = document.getElementById('bt-einlesen');
  if (btEinlesen) {
    btEinlesen.querySelector('.ico').innerHTML = svgIcon(ICONS.fileText);
    btEinlesen.querySelector('.bt-label').textContent = STRINGS.kopfEinlesen;
    btEinlesen.onclick = () => oeffneEinlesen();   // Umbau U-6: dieselbe Seite wie in der Seitenleiste (Handy-Dummy „Einlesen“)
  }
  const btHerausgeben = document.getElementById('bt-herausgeben');
  if (btHerausgeben) {
    btHerausgeben.querySelector('.ico').innerHTML = svgIcon(ICONS.fileDown);
    btHerausgeben.querySelector('.bt-label').textContent = STRINGS.kopfHerausgeben;
    btHerausgeben.onclick = () => flowHerausgebenZentral();
  }
  // Task 5 (U2-ADR-174 Teilprojekt 2): aktiv-Hervorhebung der beiden Orts-Tabs (Eintragen zählt
  // in BEIDEN Unter-Sichten 'kartenraster' UND 'sektor' als „im Eintragen-Bereich"; Herausgeben/
  // Einlesen bleiben bewusst ohne .aktiv — reine Modal-Flows ohne aktiveAnsicht-Änderung, s.
  // Auftragstext). Eigene Funktion (bottomTabsAktivSpiegeln, s. u.) statt Inline-Toggle hier: sie
  // wird UNTEN in renderContent() ein zweites Mal gebraucht (s. dortiger Kommentar) — ein Name,
  // eine Definition, zwei Aufrufer, wie a11ySchalterSpiegeln().
  bottomTabsAktivSpiegeln();
  const marke = document.getElementById('tb-marke');
  // Logo verlässt das Depot — bewusst identisch zum Sidebar-Knopf, keine zweite Verhaltensweise
  // (Eingangsschirm 20.07.2026). aria-label/title am Element selbst kündigen das an,
  // weil ein Logo sonst als beiläufigste Geste überhaupt eine Sitzung ohne Ansage beenden würde.
  // WCAG 2.5.3 (Label in Name): der Name beginnt mit dem sichtbaren Text der Marke, danach die Aufgabe (_markeKnopfName).
  marke.setAttribute('aria-label', _markeKnopfName(marke));   // A2/U2-ADR-112: Wortlaut aus STRINGS
  marke.title = marke.getAttribute('aria-label');
  marke.onclick = geheZuZuhause;                           // Struktur-Spec §3/§9
  // Nutzer-Rückmeldung v1.0-rc.501 (12.09.2026): ein Home-Icon-Abzeichen auf der Marke stand hier
  // kurz (Weg A freigegeben, dann zurückgenommen) — es machte denselben Knopf harmlos
  // aussehend, während aria-label/title/onclick oben ausdrücklich ansagen, dass er das Depot
  // VERLÄSST (20.07.2026-Entscheidung, Grund direkt darüber im Kommentar). Zwei Versprechen auf
  // einem Bedienelement. Ersatz folgt als sichtbares Wort, Wortlaut noch nicht bestätigt.
  // Depot-Wechsler (Umbau, Kopfleiste): im eigenen Depot „Mein Depot", im Sub-Kontext der Name der Person; die Kontextzeile
  // darunter sagt, wessen Depot offen ist. Die Zeile „Geöffnet: <Name>“ neben dem Wechsler gibt es nicht mehr.
  // Vorschau v998, M15: in der Umschau gibt es kein Depot — die Pille sagt „Beispielansicht“ und zeigt keinen grünen Punkt
  // (tests/vorschau-v998-nachbesserung.test.js). Der Punkt wird über `hidden` verborgen, ohne eigene Klasse.
  const _umschauPille = imVorschau() && !imVorfuehrung();
  document.getElementById('tb-depot-name').textContent = _umschauPille ? STRINGS.depotPilleBeispiel : ((imSubKontext() && aktiverSubName()) || STRINGS.depotPilleEigen);
  // T-CROSS-11 (17.11.2026): kappt der Name am Handy mit Ellipse oder weicht er (Stufe 3), steht er voll im Titel der Pille.
  { const _p = document.getElementById('tb-depot-pille'); if (_p && _p.setAttribute) _p.setAttribute('title', document.getElementById('tb-depot-name').textContent); }
  const _dpPunkt = document.querySelector('#tb-depot-pille .dp-punkt');
  // D04 (Desktop-Dummy): der Initialen-Kreis des offenen Depots ersetzt den Punkt, sobald ein Name bekannt ist.
  // Der Kreis entsteht hier beim ersten Aufbau (kein neues statisches Markup im Kopf).
  let _dpAv = document.getElementById('tb-depot-av');
  if (!_dpAv && _dpPunkt) {
    _dpAv = document.createElement('span');
    _dpAv.className = 'sub-kontext-kreis';
    _dpAv.id = 'tb-depot-av';
    _dpAv.setAttribute('aria-hidden', 'true');
    _dpPunkt.after(_dpAv);
  }
  const _dpIni = _umschauPille ? '' : (imSubKontext() ? _depotInitialen(aktiverSubName()) : _depotInitialen(_eigenerDepotName(), _eigeneIdentitaet()));
  if (_dpAv) { _dpAv.textContent = _dpIni; _dpAv.hidden = !_dpIni; }
  if (_dpPunkt) _dpPunkt.hidden = _umschauPille || !!_dpIni;
  // U2-ADR-181-Nachtrag/Modul-Vollständigkeit (27.08.2026, Zug 1a): drei statische Hüllen-Texte,
  // die nie von JS berührt wurden — aus STRINGS statt statischem Markup, wie navDepotVerlassen oben.
  setzeMenueKnopf(menueOffen());
  const a11yLeiste = document.getElementById('tb-a11y');
  if (a11yLeiste) a11yLeiste.setAttribute('aria-label', STRINGS.a11yLeisteLabel);
  const swUpdateNeu = document.getElementById('sw-update-neu');
  if (swUpdateNeu) swUpdateNeu.textContent = STRINGS.swUpdateNeuLadenCta;
  depotMenueVerdrahten();   // Zug 5 — Klick auf die Pille öffnet jetzt das Zwei-Punkte-Menü, kein Direktsprung mehr
  const kontextzeile = document.getElementById('sub-kontextzeile');
  kontextzeile.hidden = !imSubKontext();
  const kontextVor = document.getElementById('sub-kontext-vor');
  const kontextName = document.getElementById('sub-kontext-name');
  const kontextRolle = document.getElementById('sub-kontext-rolle');
  const kontextKreis = document.getElementById('sub-kontext-kreis');
  const zurueckKnopf = document.getElementById('vm-zurueck');
  if (imSubKontext()) {
    const subName = aktiverSubName();
    // Wortlaut nach dem Desktop-Dummy: „Sie sind im Depot von <Name> · Sie verwalten es als <Rolle>“. Der Name steht fett;
    // die Rolle folgt nur, wenn eine Beziehung gespeichert ist (subKontextRolle).
    const rolle = subKontextRolle();
    const [vor, danach] = String(rolle ? satzMit(STRINGS.vmBannerMitRolle, { rolle }) : STRINGS.vmBannerVor).split(/\{name\}/);
    kontextVor.textContent = vor;
    kontextName.textContent = subName;
    kontextRolle.textContent = danach || '';
    kontextKreis.textContent = (subName.trim().charAt(0) || '').toUpperCase();
    zurueckKnopf.textContent = STRINGS.btnZurueckMeinDepot;
    zurueckKnopf.onclick = () => flowSubKontextVerlassen();
  } else {
    // U2-ADR-184: nach dem Verlassen bleibt kein Name als Klartext-Spur im DOM stehen.
    kontextVor.textContent = '';
    kontextName.textContent = '';
    kontextRolle.textContent = '';
    kontextKreis.textContent = '';
    zurueckKnopf.textContent = '';
    zurueckKnopf.onclick = null;
  }
  // A1/D46: #tb-speichern entfernt — Label/Icon-Set entfällt; das „Sichern" lebt in der
  // Status-Pille (renderSaveStatus). STRINGS.btnSpeichern bleibt für andere Save-Stellen.
  /* ENTWICKLERLEISTE:BEGIN */
  const sel = document.getElementById('tb-modus-select');
  if (sel.value !== Modus.aktuell()) sel.value = Modus.aktuell();
  /* ENTWICKLERLEISTE:END */
  // Barrierefreiheits-Schalter verdrahten (idempotent).
  const schrift = document.getElementById('tb-schrift');
  schrift.setAttribute('aria-label', nameMitSichtbaremText(schrift.textContent.trim(), STRINGS.a11ySchrift));
  schrift.title = STRINGS.a11ySchrift;
  schrift.onclick = schriftSkalaWeiterschalten;
  a11ySchalterSpiegeln();          // der Zustand steht in der Klasse, nicht im Attribut
  const kontrast = document.getElementById('tb-kontrast');
  kontrast.setAttribute('aria-label', STRINGS.a11yKontrast);
  kontrast.title = STRINGS.a11yKontrast;
  kontrast.querySelector('.ico').innerHTML = svgIcon(ICONS.contrast);
  kontrast.onclick = () => { toggleHtmlKlasse('high-contrast'); a11ySchalterSpiegeln(); };
  const nacht = document.getElementById('tb-nacht');
  nacht.setAttribute('aria-label', STRINGS.a11yNacht);
  nacht.title = STRINGS.a11yNacht;
  nacht.querySelector('.ico').innerHTML = svgIcon(ICONS.moon);
  nacht.onclick = () => { toggleHtmlKlasse('dark-mode'); a11ySchalterSpiegeln(); };
  // Vorlesen-Schalter (Sprachausgabe) — nur zeigen, wenn die Web Speech API da ist (sonst sauber
  // ausblenden, graceful degradation). Idempotent verdrahtet; liest die jeweils aktuelle Sicht.
  const vorlesen = document.getElementById('tb-vorlesen');
  if (vorlesen) {
    if (vorleseVerfuegbar()) {
      vorlesen.hidden = false;
      if (vorlesen.style) vorlesen.style.display = '';
      const lbl = vorleseLaeuft() ? STRINGS.a11yVorlesenStop : STRINGS.a11yVorlesen;
      vorlesen.setAttribute('aria-label', lbl);
      vorlesen.title = lbl;
      vorlesen.setAttribute('aria-pressed', vorleseLaeuft() ? 'true' : 'false');
      const ico = vorlesen.querySelector('.ico');
      if (ico) ico.innerHTML = svgIcon(ICONS.volume2);
      vorlesen.onclick = () => vorleseToggle();
    } else {
      vorlesen.hidden = true;
      if (vorlesen.style) vorlesen.style.display = 'none';
    }
  }
  // Einstellungen-Zahnrad (Bruch B).
  const einst = document.getElementById('tb-einstellungen');
  if (einst) {
    einst.setAttribute('aria-label', STRINGS.a11yEinstellungen);
    einst.title = STRINGS.a11yEinstellungen;
    einst.querySelector('.ico').innerHTML = svgIcon(ICONS.settings);
    einst.onclick = flowEinstellungen;
  }
  // D2 (Strang 2 / Commit C): App-interner Schließen-Knopf (neben dem Einstellungs-Zahnrad).
  const schliessenBtn = document.getElementById('tb-schliessen');
  if (schliessenBtn) {
    schliessenBtn.setAttribute('aria-label', STRINGS.a11yTbSchliessen);
    schliessenBtn.title = STRINGS.a11yTbSchliessen;
    const ico = schliessenBtn.querySelector('.ico'); if (ico) ico.innerHTML = svgIcon(ICONS.x);
    schliessenBtn.onclick = flowAppSchliessen;
  }
  // D1 (Strang 2 / Commit B): persistenter Hinweis „… noch nicht dauerhaft gespeichert. [Passwort
  // setzen →]". Sichtbar GENAU im passwortlosen Vorschau-Zustand — imVorschau() (≙ data._vorschau
  // gesetzt UND kein sessionHkdfKey). Nach erfolgreicher Setzung entfällt _vorschau → Hinweis weg.
  // Bewusst NICHT bloß !sessionHkdfKey: das wäre auch in Notfall-/Angehörigen-Modus wahr (data null /
  // fremdes Depot) und würde dort falsch erscheinen. Persistent = kein Schließen-Handler.
  const pwHinweis = _pwHinweisStellen();   // hidden setzt nur sie (in der Vorführung nie sichtbar)
  if (pwHinweis) {
    if (imVorschau() && !_vorfuehrungSchalter) {   // befüllen auch, wenn die Karte ihn gerade verbirgt — renderContent blendet ihn ohne renderTopbar wieder ein
      const ico = pwHinweis.querySelector('.ico'); if (ico && !ico.innerHTML) ico.innerHTML = svgIcon(ICONS.alertTriangle, 'iconText');
      const txt = pwHinweis.querySelector('.tb-pw-text'); if (txt) txt.textContent = STRINGS.d1TopbarHinweis;
      const cta = pwHinweis.querySelector('.tb-pw-cta'); if (cta) cta.textContent = STRINGS.d1TopbarCta;
      const ctaKurz = pwHinweis.querySelector('.tb-pw-cta-kurz'); if (ctaKurz) ctaKurz.textContent = STRINGS.d1TopbarCtaKurz;
      if (pwHinweis.setAttribute) pwHinweis.setAttribute('aria-label', textFolge(STRINGS.d1TopbarHinweis, STRINGS.d1TopbarCta));
      pwHinweis.onclick = () => flowDepotAnlegen();   // Setup-first: Name + Passwort
    }
  }
  renderSaveStatus();   // D40/D41: Speicher-Status in der echten Sitzung
  topbarPlatzAnpassen();   // A2-Lesbarkeit: misst echten Platz, schaltet Pillen stufenweise auf Icon
}

/* A2-Lesbarkeit (2026-06-10, UMKEHR): breiten-UNABHÄNGIGE, graceful Degradation per Messung.
   Reihenfolge nach „Tap-Anker schlägt reine Aktion": läuft die Topbar über, kollabiert ZUERST
   die jeweils aktive AKTIONS-Pille auf ihr tappbares Icon (tb-eng-1) — modus-übergreifend
   symmetrisch: Anker-Vorschau = pw-hinweis (Warn-Icon), echte-Sitzung-dirty/Sub = Sichern-Pille
   (Save-Icon, Text weicht). Erst wenn das immer noch nicht reicht (320 + langer Name), gibt die
   STATUS-Pille (Depot-Name, Tap-Anker für die Modus-Wahl) nach — auf ein Fragment am Lesbarkeits-
   Floor (tb-eng-2), NIE auf „0 D…". Status hat also Vorrang (schrumpft zuletzt). */
/* Suchfeld im Kopf gekappt (02.12.2026, Bild bei 1280 im Zustand „Nicht gespeichert“: „Such“ unter dem Tastenhinweis): Der Platzhalter eines Eingabefelds
   zählt nicht in scrollWidth, und der Tastenhinweis liegt absolut über dem rechten Rand. Darum wird der Platzhalter mit der Schrift des Felds
   gemessen. Passen Einzug, Platzhalter und Tastenhinweis nicht ins Feld, zählt der Kopf als eng, und die Suche weicht auf die Lupe.
   Probe: tests/e2e/kopf-suchfeld-gekappt.spec.js. */
let _sucheMessLeinwand = null;
function _sucheFeldGekappt(tb) {
  const i = tb && tb.querySelector('.tb-suche-platz #suche-eingabe');
  if (!i || !i.getClientRects().length || i.value || !i.placeholder || typeof getComputedStyle !== 'function') return false;
  if (!_sucheMessLeinwand) { try { _sucheMessLeinwand = document.createElement('canvas').getContext('2d'); } catch (_) { _sucheMessLeinwand = null; } }
  const ctx = _sucheMessLeinwand;
  if (!ctx || typeof ctx.measureText !== 'function') return false;
  const cs = getComputedStyle(i);
  ctx.font = cs.font || (cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily);
  const ir = i.getBoundingClientRect();
  const k = i.parentElement && i.parentElement.querySelector('.suche-kurz');
  const kr = (k && k.getClientRects().length) ? k.getBoundingClientRect() : null;
  const textEnde = ir.left + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.paddingLeft) || 0) + ctx.measureText(i.placeholder).width;
  const rechteGrenze = kr ? kr.left : ir.right - (parseFloat(cs.borderRightWidth) || 0) - (parseFloat(cs.paddingRight) || 0);
  return textEnde > rechteGrenze - 1;
}
function topbarPlatzAnpassen() {
  const tb = document.querySelector('.topbar');
  if (!tb || typeof tb.scrollWidth !== 'number') return;   // Test-Stub/kein Layout → no-op
  /* Während jemand sucht, ordnet sich der Kopf nicht um (Entscheid 03.12.2026): Ein Speichern mitten im Tippen ändert den Status-Text und
     löste eine neue Messung aus. Die sah ein Feld mit Wert statt des gekappten Platzhalters und zog die Suche zwischen Kopf und Seitenleiste
     um; das Feld verlor den Fokus, die Vorschläge schlossen sich, ein Klick auf den Treffer ging ins Leere. Gemessen wird nach dem Verlassen
     des Felds. Probe: tests/e2e/kopf-suche-bleibt-beim-tippen.spec.js. */
  const _suche = document.querySelector('.suche-feld');
  if (_suche && document.activeElement && _suche.contains(document.activeElement)) {
    if (!_suche.dataset.kopfMisstNach) {
      _suche.dataset.kopfMisstNach = '1';
      _suche.addEventListener('focusout', () => { delete _suche.dataset.kopfMisstNach; setTimeout(topbarPlatzAnpassen, 0); }, { once: true });
    }
    return;
  }
  tb.classList.remove('tb-eng-s', 'tb-eng-k', 'tb-eng-h', 'tb-eng-0', 'tb-eng-1', 'tb-eng-2', 'tb-eng-3', 'tb-status-zeichen');
  { const _p = tb.querySelector('#tb-depot-pille'); if (_p && _p.removeAttribute) _p.removeAttribute('aria-label'); }   // Stufe 3 setzt ihn unten neu
  _kopfUnterzeileOrdnen();                                                // am Handy: Anlege-Hinweis und Speicher-Status unter den Kopf
  _kopfSucheOrdnen();                                                     // erst mit der Suche in der Leiste messen
  /* Befund Banner iPad hoch (11.11.2026, 768 × 1024, Notfall-Ansicht der Beispielansicht): der Hinweis „Create depot“ schrumpfte (flex-shrink)
     und kappte seinen Text zu „Crea“, ohne dass die Leiste überlief — die Enge-Stufe sah ihn nicht. Jetzt zählt auch ein gekappter Hinweis. */
  const gekappt = () => { const c = tb.querySelector('#tb-pw-hinweis:not([hidden]) .tb-pw-cta, #tb-pw-hinweis:not([hidden]) .tb-pw-cta-kurz'); return !!(c && c.getClientRects().length && c.scrollWidth > c.clientWidth + 1); };
  /* Umbau U-3 Schritt 3 (15.11.2026): Suche, Einlesen und Herausgeben nehmen Platz in der Kopfleiste; der Speicher-Status schrumpft dabei (flex-shrink) und
     kappt seinen Text, ohne dass die Leiste überläuft. Ein gekappter Status zählt wie ein gekappter Hinweis. */
  const statusGekappt = () => { if (tb.classList.contains('tb-eng-s') && tb.querySelector('#tb-save-status.ist-gespeichert:not(.ist-vorfuehrung)')) return false; const t = tb.querySelector('#tb-save-status:not([hidden]) .tb-save-text'); return !!(t && t.getClientRects().length && t.scrollWidth > t.clientWidth + 1); };
  /* Kopfleiste am Handy (18.11.2026): mit flex:1 schrumpft die Depot-Pille, statt die Leiste überlaufen zu lassen; im Zustand „ungespeichert“
     drückte der Sichern-Knopf sie bei 375 px auf 19 px, ihr Inhalt lag über der Lupe. Ragt der Inhalt über den Rahmen der Pille, zählt das als eng. */
  const pilleGekappt = () => { const p = tb.querySelector('#tb-depot-pille'); return !!(p && p.getClientRects().length && p.scrollWidth > p.clientWidth + 1); };
  const eng = () => tb.scrollWidth > tb.clientWidth + 1 || gekappt() || statusGekappt() || pilleGekappt() || _sucheFeldGekappt(tb);
  if (eng()) {
    // D87 (Desktop-Dummy, Kopf bei 1280 mit Suchfeld): zuerst weicht der Ruhetext des Speicher-Status (der Dummy zeigt keinen; Regel im
    // Schutz-Block, nur im Zustand ist-gespeichert); er bleibt für Vorleseprogramme lesbar. Warnzustände behalten ihren Text. Probe: tests/e2e/kopf-suchfeld-1280.spec.js.
    tb.classList.add('tb-eng-s');
    if (eng()) tb.classList.add('tb-eng-k');                              // Text des Sichern-Knopfs weicht (KOPF-WARNUNG-1280 Teil A)
    if (eng()) tb.classList.add('tb-eng-h');                              // Tastenhinweis im Suchfeld weicht, der Platzhalter passt wieder (Entscheid 02.12.2026)
    if (eng()) tb.classList.add('tb-eng-0');                              // SUCHE → Seitenleiste
    if (eng()) tb.classList.add('tb-eng-1');                              // AKTION → Icon, Einlesen/Herausgeben unter „Mehr“
    if (eng()) tb.classList.add('tb-eng-2');                              // STATUS → Fragment (zuletzt)
    _kopfSucheOrdnen();
    /* Befund Reise 5 (17.11.2026, 390 px): mit tb-eng-0 kommt die Lupe (U-8a, 44 px) erst hier in den Kopf; gemessen war ohne sie.
       Darum noch einmal messen. Probe: tests/e2e/leiste-unten-verdeckt-kein-ziel.spec.js. */
    if (eng()) tb.classList.add('tb-eng-1');
    if (eng()) tb.classList.add('tb-eng-2');
    /* T-CROSS-11 (17.11.2026): passt die Pille mit vier Zeichen des Namens nicht mehr (320 px mit Lupe), weicht der Name ganz (Stufe 3). */
    const pille = tb.querySelector('#tb-depot-pille');
    // Nicht im Sub-Modus: dort hält der Name seinen Lesbarkeits-Floor (T-CROSS-09); die Enge dort gehört zum Posten Kopfleiste am Handy.
    // Der Sub-Modus kommt aus imSubKontext(): die Klasse #app.modus-vollmacht setzt seit dem Umbau vom 13.11.2026 niemand mehr
    // (modusFlaechenKlasse), der alte Prüfpunkt war darum stets falsch. Probe: tests/kopf-name-sub-modus-quelle.test.js.
    const _sub = imSubKontext();
    if (!_sub && tb.classList.contains('tb-eng-2') && pille && pille.scrollWidth > pille.clientWidth + 1) tb.classList.add('tb-eng-3');
    // Ohne sichtbaren Namen bliebe als zugänglicher Name nur „▾“: in Stufe 3 trägt die Pille den vollen Namen als aria-label.
    if (pille && pille.setAttribute && tb.classList.contains('tb-eng-3')) pille.setAttribute('aria-label', (document.getElementById('tb-depot-name') || {}).textContent || '');
    /* Bleibt der Status-Text nach allen Stufen gekappt (768 px nach dem Anlegen: nur „I“), steht statt seiner ein Zeichen; der Text bleibt
       für Vorleseprogramme (Schutz-Block, KOPF-STATUS-TEXT-ABGESCHNITTEN-768). Wo er passt, bleibt er sichtbar (D87). */
    if (statusGekappt()) tb.classList.add('tb-status-zeichen');
  }
}

// Mobil-Navigation (responsiver Durchgang) — die Sidebar ist auf schmalen Screens ein
// Off-canvas-Drawer; eine Klasse `menue-auf` am #app öffnet ihn (CSS schiebt ihn ein und
// zeigt den Backdrop). Reine Klassen-Umschaltung, kein Framework, kein confirm/prompt.
// Auf Desktop ist der Hamburger ausgeblendet und die Klasse ohne Wirkung.
// Die Klasse steht zugleich an <html>: die Laufzeitprobe des Erscheinungsbilds lässt Seitenleiste und Hintergrund nur
// überdecken, solange html.menue-auf gilt (ueberdeckenErlaubt). Setzen und Entfernen geschehen nur in menueZustand; jeder
// Schließweg (×, Hintergrund, Escape, Navigation, Wechsel zur breiten Ansicht) geht über schliesseMenue.
function menueOffen() {
  const app = document.getElementById('app');
  return !!(app && app.classList && app.classList.contains('menue-auf'));
}
function setzeMenueKnopf(offen) {
  const menue = document.getElementById('tb-menue');
  if (!menue || !menue.setAttribute) return;
  menue.setAttribute('aria-expanded', offen ? 'true' : 'false');
  menue.setAttribute('aria-label', offen ? STRINGS.menueSchliessenLabel : STRINGS.menueOeffnenLabel);
}
function menueZustand(offen) {
  for (const el of [document.getElementById('app'), document.documentElement]) {
    if (el && el.classList) el.classList.toggle('menue-auf', offen);
  }
  setzeMenueKnopf(offen);
}
function oeffneMenue() { menueZustand(true); }
function schliesseMenue() { menueZustand(false); }
// Escape und der Wechsel zur breiten Ansicht schließen das Menü; einmal verdrahtet, weil renderTopbar öfter läuft. Gemessen wird
// die Breite, nicht der Menü-Knopf: am Handy steht er seit der Kopfleiste nach dem Dummy (17.11.2026) nicht mehr im Kopf, die Leiste
// öffnet der Tab „Bereiche“, und ein resize (Tastatur, Adresszeile, Drehen) darf sie nicht schließen.
let _menueSchliesswegeVerdrahtet = false;
function menueSchliesswegeVerdrahten() {
  if (_menueSchliesswegeVerdrahtet) return;
  _menueSchliesswegeVerdrahtet = true;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menueOffen()) schliesseMenue(); });
  window.addEventListener('resize', () => {
    if (menueOffen() && !uiWidthUpTo('narrowTo')) schliesseMenue();
  });
}
function toggleMenue() {
  if (menueOffen()) schliesseMenue(); else oeffneMenue();
}

/* ── Zug 5 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026, Produktentscheidung für A+C) ──────
   Die Depot-Pille wird ein echtes Menü (role="menu"/"menuitem" — kein Vorbild dafür im Haus, der
   Hamburger oben ist ein reiner Off-canvas-Drawer ohne Menü-Semantik). Sichtbarkeit + aria-expanded
   sind reine, testbare Funktionen (wie oeffneMenue/schliesseMenue); die Tastatur-/Fokusführung
   sitzt in depotMenueVerdrahten(), weil sie echte DOM-Events braucht (Node-Testkernel: Event-
   Blindzone, U2-ADR-091) — Browser-Abnahme dafür in Zug 7. */
function depotMenueOffen() {
  const m = document.getElementById('tb-depot-menue');
  return !!(m && !m.hidden);
}
function depotMenueOeffnen() {
  const btn = document.getElementById('tb-depot-pille');
  const m = document.getElementById('tb-depot-menue');
  if (!btn || !m) return;
  m.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  const erster = m.querySelector('[role="menuitem"]');
  if (erster && erster.focus) erster.focus();   // WAI-ARIA Menu Button: Öffnen fokussiert den ersten Eintrag
}
function depotMenueSchliessen(fokusZurueck) {
  const btn = document.getElementById('tb-depot-pille');
  const m = document.getElementById('tb-depot-menue');
  if (!btn || !m) return;
  m.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  if (fokusZurueck && btn.focus) btn.focus();
}
function depotMenueToggle() {
  if (depotMenueOffen()) depotMenueSchliessen(true); else depotMenueOeffnen();
}
// Tastatur + Fokus-Verlassen (idempotent, wie renderTopbar()s übrige Verdrahtung — jede Zuweisung
// überschreibt, keine addEventListener-Dopplung bei wiederholtem renderTopbar()-Aufruf).
/* Depot-Wechsler nach dem Desktop-Dummy (D04–D07): Initialen, Überschrift „Depot wechseln“, das eigene Depot und jedes aktive verwaltete
   Depot mit Rolle, darunter „Sub-Depot anlegen“ (Produktentscheidung 17.11.2026: die Beschriftung bleibt „Sub-Depot“). Die bisherigen Einträge (Datei, Sub-Depots, Sicherungskopie) bleiben
   darunter erreichbar. Die Einträge entstehen bei jedem renderTopbar() neu (kein Markup im statischen Kopf). Probe: tests/depot-wechsler.test.js. */
function _eigenerDepotName() {
  const a = (typeof ankerDaten === 'function') ? ankerDaten() : null;
  return identitaetAnzeigename(_personDaten(a || null));
}
function _eigeneIdentitaet() {
  const a = (typeof ankerDaten === 'function') ? ankerDaten() : null;
  return (a && a.sektoren && a.sektoren[_BEREICH_ORTE.person]) || null;
}
/* Initialen ohne Zerlegen des Namens (U2-ADR-467): zwei Buchstaben nur aus den Feldern, die die Person getrennt einträgt (Vornamen,
   Familienname, in ihrer Anzeigefolge); sonst der erste Buchstabe des ganzen Namens, wie der Kreis der Kontextzeile. */
function _depotInitialen(name, ident) {
  const erst = (x) => Array.from(String(x == null ? '' : x).trim())[0] || '';
  const t = ident ? identitaetNamensteile(ident) : null;
  const vn = t ? erst(t.vn) : '', nn = t ? erst(t.nn) : '';
  const zwei = (vn && nn) ? (t.familieZuerst ? nn + vn : vn + nn) : '';
  return (zwei || erst(name)).toUpperCase();
}
function _depotWechslerEintrag(id, kreis, name, zeile) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'depot-menue-eintrag';
  b.setAttribute('role', 'menuitem');
  if (id) b.id = id;
  const k = document.createElement('span');
  k.className = 'sub-kontext-kreis';
  k.setAttribute('aria-hidden', 'true');
  k.textContent = kreis;
  const t = document.createElement('span');
  t.textContent = name;
  if (zeile) { const z = document.createElement('small'); z.textContent = zeile; t.appendChild(z); }
  b.appendChild(k);
  b.appendChild(t);
  return b;
}
function _depotWechslerAufbauen(menue, vor) {
  menue.querySelectorAll('[data-depot-wechsler]').forEach((el) => el.remove());
  const neu = [];
  const setze = (el) => { el.setAttribute('data-depot-wechsler', '1'); menue.insertBefore(el, vor); return el; };
  const titel = document.createElement('div');
  titel.id = 'tb-depot-menue-titel';
  titel.setAttribute('role', 'presentation');
  titel.textContent = STRINGS.depotMenueTitel;
  setze(titel);
  const eigenName = _eigenerDepotName() || STRINGS.depotPilleEigen;
  const eigen = setze(_depotWechslerEintrag('tb-depot-menue-eigen', _depotInitialen(eigenName, _eigeneIdentitaet()), eigenName, STRINGS.depotMenueIhrDepot));
  if (!imSubKontext()) eigen.setAttribute('aria-current', 'true');
  eigen.onclick = () => { depotMenueSchliessen(false); if (imSubKontext()) flowSubKontextVerlassen(); };
  neu.push(eigen);
  const a = (typeof ankerDaten === 'function') ? ankerDaten() : null;
  for (const d of ((a && a.verwalteteDepots) || [])) {
    if (!d || d.status !== 'aktiv' || !d.depotUUID) continue;
    const name = d.bezeichnung || d.inhaberin || '';
    const rolle = _roleText(_beziehungZuLesen(d));
    const b = setze(_depotWechslerEintrag(null, _depotInitialen(name), name, STRINGS.depotMenueSubDepot + ' · ' + listed([rolle, STRINGS.depotMenueSieVertreten].filter(Boolean))));
    b.setAttribute('data-depot-wechsel', d.depotUUID);
    if (imSubKontext() && aktiverSubKontext === d.depotUUID) b.setAttribute('aria-current', 'true');
    b.onclick = () => { depotMenueSchliessen(false); if (aktiverSubKontext !== d.depotUUID) flowSubKontextBetreten(d.depotUUID); };
    neu.push(b);
  }
  const anlegen = setze(_depotWechslerEintrag('tb-depot-menue-anlegen', '+', STRINGS.depotMenueAnlegen, ''));
  anlegen.onclick = () => { depotMenueSchliessen(false); flowSubDepotAnlegen(); };
  neu.push(anlegen);
  const trenner = document.createElement('hr');
  trenner.setAttribute('role', 'separator');
  setze(trenner);
  return neu;
}
function depotMenueVerdrahten() {
  const wrap = document.querySelector('.depot-pille-wrap');
  const btn = document.getElementById('tb-depot-pille');
  const menue = document.getElementById('tb-depot-menue');
  const liste = document.getElementById('tb-depot-menue-liste');
  const verwaltung = document.getElementById('tb-depot-menue-verwaltung');
  const sicherungskopie = document.getElementById('tb-depot-menue-sicherungskopie');
  if (!wrap || !btn || !menue || !liste || !verwaltung || !sicherungskopie) return;
  // Bewusst hier, nicht nur im Markup: renderTopbar() kann mehrfach laufen, ein noch offenes Menü
  // aus einem vorherigen Stand darf nicht stehen bleiben — dieselbe Idempotenz-Erwartung wie der
  // Rest von renderTopbar()s Verdrahtung.
  menue.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  // Im Sub-Kontext steht der Rückweg als erster Eintrag; am eigenen Depot gibt es ihn nicht (Umbau, Kopfleiste).
  // Der Eintrag entsteht nur im Sub-Kontext und wird sonst entfernt (kein Markup im statischen Kopf, Ratsche „Anordnung im Gerüst“).
  const altZurueck = document.getElementById('tb-depot-menue-zurueck');
  if (altZurueck) altZurueck.remove();
  let zurueck = null;
  if (imSubKontext()) {
    zurueck = document.createElement('button');
    zurueck.type = 'button';
    zurueck.className = 'depot-menue-eintrag';
    zurueck.id = 'tb-depot-menue-zurueck';
    zurueck.setAttribute('role', 'menuitem');
    zurueck.textContent = STRINGS.btnZurueckMeinDepot;
    menue.insertBefore(zurueck, liste);
  }
  // Im Depot einer anderen Person bleibt der Rückweg der erste Eintrag (Umbau U-2, UX-SUBDEPOT-RUECKWEG); der Wechsler folgt darunter.
  const wechsler = _depotWechslerAufbauen(menue, liste);
  liste.textContent = STRINGS.depotPilleEigen;
  liste.setAttribute('aria-label', STRINGS.depotPilleEigen);
  verwaltung.textContent = STRINGS.depotMenueVerwaltung;
  sicherungskopie.textContent = STRINGS.sicherungskopieMenuepunkt;
  sicherungskopie.setAttribute('aria-label', STRINGS.sicherungskopieMenuepunkt);
  btn.onclick = (e) => { try { e.stopPropagation(); } catch (_) {} depotMenueToggle(); };
  // Enter/Leertaste UND ArrowDown öffnen. e.preventDefault() auf Enter/Leertaste unterdrückt den
  // synthetischen Klick, den ein <button> für diese beiden Tasten sonst selbst auslöst (WHATWG-
  // Standardverhalten) — ohne das preventDefault liefe depotMenueOeffnen() UND danach der native
  // Klick (→ depotMenueToggle() → sofort wieder zu). Dieselbe Reihenfolge wie die WAI-ARIA-
  // Menu-Button-Referenz (Authoring Practices Guide).
  btn.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); depotMenueOeffnen(); }
  };
  if (zurueck) zurueck.onclick = () => { depotMenueSchliessen(false); flowSubKontextVerlassen(); };
  liste.onclick = () => { depotMenueSchliessen(false); flowDepotListe(); };
  verwaltung.onclick = () => { depotMenueSchliessen(false); oeffneVerwaltung(); };
  // U2-ADR-237: eigener, seltener Vorgang — bewusst depotInDateiSichern() direkt, NICHT
  // depotPersistieren() (das würde im internen Modus wieder nur intern schreiben, was hier schon
  // längst geschehen ist). Der ganze Sinn dieses Menüpunkts ist die DATEI.
  sicherungskopie.onclick = () => { depotMenueSchliessen(false); sicherungskopieErstellen(); };
  const eintraege = (zurueck ? [zurueck] : []).concat(wechsler, [liste, verwaltung, sicherungskopie]);
  eintraege.forEach((el, i) => {
    el.onkeydown = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); depotMenueSchliessen(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); eintraege[(i + 1) % eintraege.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); eintraege[(i - 1 + eintraege.length) % eintraege.length].focus(); }
    };
  });
  // U2-ADR-238 (03.09.2026) — Meldung: in Safari auf dem Mac reagierte der ZWEITE
  // Eintrag nicht auf einen Klick, der erste ging. Ursache: macOS Safari gibt einem <button> beim
  // Klick standardmässig KEINEN Fokus (Systemvoreinstellung „Tastaturnavigation", anders als
  // Chrome/Firefox). Der vorige Weg (focusout auf .depot-pille-wrap + requestAnimationFrame, der
  // prüfte, ob der NEUE Fokus noch im Wrapper liegt) nahm Fokus als Stellvertreter für „wurde
  // geklickt" — verlor der erste Eintrag (programmatisch beim Öffnen fokussiert) seinen Fokus beim
  // Klick auf den zweiten, OHNE dass der zweite dafür einen bekam (genau das macOS-Verhalten),
  // schloss das Menü schon per requestAnimationFrame, BEVOR der eigentliche click (der erst nach
  // mouseup kommt) den zweiten Eintrag erreichte. Der erste ging nur, weil er den Fokus bereits VOR
  // dem Klick hatte — kein Fokuswechsel nötig, kein Wettlauf.
  // Jetzt zwei eigenständig richtige Wege statt eines Fokus-Stellvertreters, je nach Auslöser:
  // „pointerdown" ausserhalb schliesst (Maus/Touch — unabhängig vom Fokus-Verhalten des Browsers),
  // „focusin" ausserhalb schliesst (Tastatur/Tab — Tab verschiebt den Fokus in JEDEM Browser echt,
  // die macOS-Eigenart betrifft nur den Klick). Beide auf `document`, nicht `wrap`: ein `focusin`
  // AUF `wrap` selbst würde nie ausserhalb feuern; erst `document` sieht das neue Ziel.
  // REPRODUZIERT WURDE DER MECHANISMUS, NICHT DER BROWSER — kein Zugriff auf echtes Safari.app in
  // dieser Kette (s. docs/adr/vivodepot-U2-ADR-238-…), die Abnahme dort steht aus.
  if (!document.__zug5DepotMenueAussenVerdrahtet) {
    document.__zug5DepotMenueAussenVerdrahtet = true;
    document.addEventListener('pointerdown', (e) => {
      const w = document.querySelector('.depot-pille-wrap');
      const m = document.getElementById('tb-depot-menue');
      if (!w || !m || m.hidden) return;
      if (!w.contains(e.target)) depotMenueSchliessen(false);
    });
    document.addEventListener('focusin', (e) => {
      const w = document.querySelector('.depot-pille-wrap');
      const m = document.getElementById('tb-depot-menue');
      if (!w || !m || m.hidden) return;
      if (!w.contains(e.target)) depotMenueSchliessen(false);
    });
  }
}

/* Über und Hinweise (Entscheidung 07.10.2026; Nachträge 30.10.2026 zu U2-ADR-025, U2-ADR-260, U2-ADR-400, U2-ADR-496): die App-Fußzeile entfällt,
   ihre Angaben stehen auf dieser Seite. Reihenfolge: Haftung (Fassung B) als erster Satz, Herausgeberin und Impressum (der Herkunftsort, Anker
   `data-herkunftsort`), Kontakt, Lizenz, Quellcode, Fassung und Aktualisierungen (Version, Stand, Ort der Prüfsumme), Standards und Vereinbarungen,
   Hilfe. Die Seite ist ein Eintrag unten in der Seitenleiste (am Handy im Menü) und vor dem Depot ein Textlink auf Start- und Entsperrschirm; im
   Notfall-Modus gibt es sie nicht, wie schon die Fußzeile. Der Dokument-Fuß der Ausgaben (Fassung C) ist davon unberührt. Probe:
   tests/ueber-und-hinweise-erreichbar.test.js. */
function _ueberAbschnittHTML(id, titel, koerper) {
  return '<section class="ueber-abschnitt" aria-labelledby="' + escapeAttr(id) + '"><h2 id="' + escapeAttr(id) + '">' + escapeHTML(titel) + '</h2>' + koerper + '</section>';
}
