/* ── Sub-Depot-Selbstbestimmung (U2-ADR „Sub-Depot-Selbstbestimmung statt Re-Key-
   Ceremony", 01.08.2026) — Zug 1 + Zug 2 ──────────────────────────────────────────
   Eigenständiger Einstieg für die Sub-Depot-Inhaberin: OHNE Anker-Session, ohne dass
   die verwaltende Person mitwirkt oder ihr eigenes Passwort preisgibt. Arbeitet
   ausschließlich auf einer Blackbox-Übergabe-Datei (Format wie subDepotBlackboxExportieren
   sie erzeugt) und dem eigenen Sub-Passwort — reine Datei+Passwort-Operation, kein `data`
   beteiligt, erreichbar von der Welcome-Seite aus.

   BEWUSST NICHT über dateiAusgeben/blackboxHerunterladen: die sind an imVorschau() gegated
   (Sentinel 'vorschau', leitet in flowDepotAnlegen() um). Diese Sicht ist von der
   Welcome-Seite aus erreichbar, wo `data`/imVorschau() zu einer fremden, zufällig noch
   offenen Sitzung gehören könnte (z. B. ein Rückweg aus einer echten Sitzung über „Zuhause").
   Ein Download hier darf sich NIE nach einem sitzungsfremden Zustand richten — darum ein
   eigener, schmaler Download-Pfad ohne Vorschau-Gate (kein Web-Share-Versuch; der
   klassische Download reicht für diese Werkzeug-Sicht). */
let _subSelbstUmschlag = null;    // aktueller, unveränderter Umschlag der geöffneten Datei
let _subSelbstPasswort = null;    // ihr aktuelles Passwort — NUR für diesen Vorgang im RAM

// Über die gemeinsame Senke (dateiAusgeben): sie meldet den Weg ('abgebrochen', 'vorschau', 'download' …), damit der Aufrufer
// erst nach einer gelungenen Ausgabe „gesichert“ sagt und den Zustand verwirft.
function _subSelbstDateiSichern(blob, dateiname) {
  return dateiAusgeben(blob, dateiname, 'application/octet-stream');
}

function _subSelbstDateiname(praefix) {
  const d = new Date();
  const datum = String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return praefix + '_' + datum + '.vivodepot';
}

function _subSelbstZuruecksetzen() { _subSelbstUmschlag = null; _subSelbstPasswort = null; }

// Einstieg: Datei + eigenes Passwort → einmal entsiegelt, um das Passwort zu prüfen (der
// entschlüsselte Inhalt wird sofort verworfen — diese Sicht ist reine Verwaltung, kein Editor).
function flowSubDepotSelbstbedienung() {
  ui.modal({
    titel: STRINGS.subSelbstTitel,
    koerperHTML:
      textElement('p', 'class="vd-hinweis"', STRINGS.subSelbstHinweis) +
      '<label for="ssb-datei">' + escapeHTML(STRINGS.dateiLabel) + '</label><input id="ssb-datei" type="file">' +
      '<label for="ssb-pw">' + escapeHTML(STRINGS.subSelbstPwLabel) + '</label>' +
      '<input id="ssb-pw" type="password" autocomplete="current-password">' +
      '<div id="ssb-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.btnOeffnen,
    onPrimaer: async (schliessen) => {
      const fehlerEl = document.getElementById('ssb-fehler');
      const zeigeFehler = (t) => { if (fehlerEl) { fehlerEl.textContent = t; fehlerEl.hidden = false; } else { try { ui.toast(t, 'fehler'); } catch (_) {} } };
      if (fehlerEl) { fehlerEl.textContent = ''; fehlerEl.hidden = true; }
      const inp = document.getElementById('ssb-datei');
      const datei = inp && inp.files && inp.files[0];
      const pw = (document.getElementById('ssb-pw') || {}).value || '';
      // Wie beim Öffnen (Durchgang 24.11.2026 O2/O3): was fehlt, wird genannt, nicht ein Entschlüsselungsfehler.
      if (!datei) { zeigeFehler(STRINGS.oeffnenDateiFehlt); return; }
      if (!pw) { zeigeFehler(STRINGS.oeffnenPwFehlt); return; }
      if (eingangDateiZuGross(datei, true)) { zeigeFehler(STRINGS.importDateiZuGross); return; }
      let roh, jweText = null, pwSub = pw;
      try { const text = await datei.text(); if (empfaengerJweKopf(text)) jweText = text; else roh = JSON.parse(magicStrippen(text).json); }
      catch (e) { zeigeFehler(STRINGS.dateiNichtLesbar); return; }
      let umschlag;
      // L9: eine Empfängerdatei als JWE wird am Eingang zum gewöhnlichen Umschlag; ein falsches Passwort ist dieselbe Meldung.
      if (jweText) {
        try { ({ umschlag, passwort: pwSub } = await empfaengerJweAnnehmen(jweText, pw)); }
        catch (e) { zeigeFehler(STRINGS.subFalsch); return; }
      }
      try { if (!jweText) umschlag = umschlagAusDatei(roh); pruefeBlackboxUmschlag(umschlag); }   // untrusted input
      catch (e) { zeigeFehler(STRINGS.subSelbstKeineBlackbox); return; }
      try { await subDepotEntsiegeln(umschlag, pwSub); }   // nur zur Passwort-Probe — Inhalt wird verworfen
      catch (e) { zeigeFehler(STRINGS.subFalsch); return; }
      _subSelbstUmschlag = umschlag;
      _subSelbstPasswort = pwSub;
      schliessen();
      _subSelbstAktionenZeigen();
    },
  });
}

// Zwischenstand: die Datei ist geprüft. Zwei gleichrangige Aktionen — Passwort ändern
// (Zug 1) oder unverändert erneut als Datei sichern (Zug 2, kein Re-Encrypt).
function _subSelbstAktionenZeigen() {
  ui.modal({
    titel: STRINGS.subSelbstAktionenTitel,
    koerperHTML: textElement('p', 'class="vd-hinweis"', STRINGS.subSelbstAktionenHinweis),
    primaerLabel: STRINGS.btnSubSelbstPasswortAendern,
    zweitAktion: {
      label: STRINGS.btnSubSelbstExport,
      // „Gesichert“ erst nach einer gelungenen Ausgabe; ein Abbruch lässt den Dialog und den Zustand stehen (wie beim Widerspruch).
      handler: async (schliessen) => {
        const datei = depotDateiAusUmschlag(_subSelbstUmschlag);   // verbatim, kein Re-Encrypt
        const blob = new Blob([dateiMitMagic(JSON.stringify(datei, null, 2))], { type: 'application/octet-stream' });   // eine Depot-Datei wie jede (S8)
        const weg = await _subSelbstDateiSichern(blob, _subSelbstDateiname(_dateiNamePraefix() + '-' + _dateinameWort('dateinameSub') + '_' + _subSelbstUmschlag.depotUUID));
        if (!weg || weg === 'abgebrochen' || weg === 'vorschau') return;
        schliessen();
        ui.toast(STRINGS.subSelbstExportiert, 'ok');
        _subSelbstZuruecksetzen();
      },
    },
    /* WIDERSPRUCH-SELBSTWEG (07.11.2026): die Person hält ihren Widerspruch in der eigenen Kopie fest; er reist versiegelt mit. */
    drittAktion: { label: STRINGS.btnWiderspruchFesthalten, handler: (schliessen) => { schliessen(); _subSelbstWiderspruchZeigen(); } },
    onAbbrechen: () => { _subSelbstZuruecksetzen(); },
    onPrimaer: async (schliessen) => { schliessen(); _subSelbstPasswortAendernZeigen(); },
  });
}

// Selbstweg: Widerspruch in die eigene Kopie, danach die Datei neu sichern (dieselbe Kopie, ein Eintrag mehr).
// Datenverlust-Klasse (30.11.2026): „festgehalten“ erst, wenn die Datei hinausging (dateiAusgeben meldet den Weg); bricht die
// Person das Sichern ab, bleibt der Dialog offen, der Zustand bleibt, und der nächste Versuch gibt dieselbe Kopie heraus,
// mit genau diesem einen Widerspruch (gebaut aus dem geprüften Umschlag, nie aus einer schon ergänzten Kopie).
// Probe: tests/sub-selbst-widerspruch-abbruch.test.js.
function _subSelbstWiderspruchZeigen() {
  let erfasst = null;   // { gegenstand, umschlag }: die ergänzte Kopie, bis sie gesichert ist
  ui.modal({
    titel: STRINGS.btnWiderspruchFesthalten,
    koerperHTML:
      '<label for="ssb-ws-gegenstand">' + escapeHTML(STRINGS.widerspruchGegenstandLabel) + '</label>' +
      '<textarea id="ssb-ws-gegenstand" rows="3"></textarea>' +
      '<div id="ssb-ws-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.btnWiderspruchFesthalten,
    onAbbrechen: () => { _subSelbstZuruecksetzen(); },
    onPrimaer: async (schliessen) => {
      const fehlerEl = document.getElementById('ssb-ws-fehler');
      const gegenstand = (document.getElementById('ssb-ws-gegenstand') || {}).value || '';
      try {
        if (!erfasst || erfasst.gegenstand !== gegenstand) {
          erfasst = { gegenstand, umschlag: await subDepotEigenenWiderspruchErfassen(_subSelbstUmschlag, _subSelbstPasswort, { gegenstand }) };
        }
        const neu = erfasst.umschlag;
        const datei = depotDateiAusUmschlag(neu);
        const blob = new Blob([dateiMitMagic(JSON.stringify(datei, null, 2))], { type: 'application/octet-stream' });
        const weg = await _subSelbstDateiSichern(blob, _subSelbstDateiname(_dateiNamePraefix() + '-' + _dateinameWort('dateinameSub') + '_' + neu.depotUUID));
        if (!weg || weg === 'abgebrochen' || weg === 'vorschau') {
          if (fehlerEl) { fehlerEl.textContent = STRINGS.saveStatusAenderungenNichtGesichert; fehlerEl.hidden = false; }
          return;
        }
        schliessen();
        ui.toast(STRINGS.widerspruchFestgehalten, 'ok');
        _subSelbstZuruecksetzen();
      } catch (err) {
        if (fehlerEl) { fehlerEl.textContent = anzeigeSatz(err); fehlerEl.hidden = false; }
      }
    },
  });
}

// Passwort-Wechsel (Zug 1): dieselbe Mechanik wie flowPasswortWechseln — geteilte Stärke-
// Anzeige, geteilte Mindestlängen-Schranke, geteilter Mismatch-Abgleich — nur auf den
// eigenständigen Umschlag angewendet statt auf die globale Anker-Sitzung.
function _subSelbstPasswortAendernZeigen() {
  ui.modal({
    titel: STRINGS.btnSubSelbstPasswortAendern,
    koerperHTML:
      // Konsequenz VOR der Handlung (wie pwWechselHint bei flowPasswortWechseln) — steht
      // ÜBER dem neuen Passwort, nicht erst nach der Eingabe oder im Abschluss-Toast.
      '<div class="modal-warnung" data-schutz role="note">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
        '<div>' + escapeHTML(STRINGS.subSelbstAltPwHinweis) + '</div></div>' +
      '<label for="ssb-neu">' + escapeHTML(STRINGS.subSelbstNeuPwLabel) + '</label>' +
      '<input id="ssb-neu" type="password" autocomplete="new-password">' +
      pwVorschlagHTML('ssb-neu') +
      '<div id="ssb-neu-staerke" class="pw-staerke" aria-live="polite" hidden></div>' +
      textElement('p', 'class="vd-hinweis"', STRINGS.pwMinHinweis) +
      '<label for="ssb-neu2">' + escapeHTML(STRINGS.subSelbstNeuPwWdhLabel) + '</label>' +
      '<input id="ssb-neu2" type="password" autocomplete="new-password">' +
      '<div id="ssb-neu2-fehler" class="feld-inline-fehler" role="alert" hidden></div>' +
      '<div id="ssb-neu-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.pwWechselPrimaer,
    onAbbrechen: () => { _subSelbstZuruecksetzen(); },
    onPrimaer: async (schliessen) => {
      const fehlerEl = document.getElementById('ssb-neu-fehler');
      const zeigeFehler = (t) => { if (fehlerEl) { fehlerEl.textContent = t; fehlerEl.hidden = false; } };
      if (fehlerEl) { fehlerEl.textContent = ''; fehlerEl.hidden = true; }
      const neu = (document.getElementById('ssb-neu') || {}).value || '';
      const pwGk = pwGrundFehler(neu);
      if (pwGk) { zeigeFehler(STRINGS[pwGk]); return; }
      if (modalPwMismatch('ssb-neu', 'ssb-neu2', 'ssb-neu2-fehler', true)) return;
      if (pwNeuForm(neu) === pwNeuForm(_subSelbstPasswort)) { zeigeFehler(STRINGS.pwWechselGleich); return; }
      let neuerUmschlag;
      try {
        // Atomarität: wirft bei falschem Alt-Passwort VOR jeder Mutation. Praktisch nie
        // erreicht (das Passwort wurde bereits beim Öffnen geprüft) — dieser Zweig steht
        // trotzdem hier, statt einen unerwarteten Fehler still zu schlucken.
        neuerUmschlag = await subDepotEigenerPasswortWechsel(_subSelbstUmschlag, _subSelbstPasswort, neu);
      } catch (e) {
        // Über ein Fach geöffnet: kein falsches Passwort, sondern nur ein Ausschnitt — das sagt der Satz (Befund SUB-PASSWORTWECHSEL-VERLIERT-FAECHER).
        zeigeFehler((e && e.fachAusschnitt) ? STRINGS.subSelbstFachAusschnitt : STRINGS.subFalsch);
        return;
      }
      // Der ALTE Umschlag/die ausgewählte Datei sind bis hier unangetastet: erst jetzt, nach
      // vollständigem Aufbau des neuen Umschlags, wird überhaupt etwas nach außen gegeben.
      const datei = depotDateiAusUmschlag(neuerUmschlag);
      const blob = new Blob([dateiMitMagic(JSON.stringify(datei, null, 2))], { type: 'application/octet-stream' });   // eine Depot-Datei wie jede (S8)
      // „Gewechselt“ erst, wenn die neue Datei hinausging: bricht die Person das Sichern ab, gilt die alte Datei mit dem alten
      // Passwort weiter; der Dialog und der geprüfte Zustand bleiben, ein neuer Versuch baut die Datei neu
      // (Probe tests/sub-selbst-passwortwechsel-abbruch.test.js).
      const weg = await _subSelbstDateiSichern(blob, _subSelbstDateiname(_dateiNamePraefix() + '-' + _dateinameWort('dateinameSub') + '_' + neuerUmschlag.depotUUID));
      if (!weg || weg === 'abgebrochen' || weg === 'vorschau') { zeigeFehler(STRINGS.saveStatusAenderungenNichtGesichert); return; }
      schliessen();
      ui.toast(STRINGS.subSelbstPwGewechselt, 'ok');
      _subSelbstZuruecksetzen();
    },
  });
  modalPwFelderVerdrahten('ssb-neu', 'ssb-neu2', 'ssb-neu2-fehler');
  pwStaerkeAnzeigeVerdrahten('ssb-neu', 'ssb-neu-staerke');
  pwVorschlagVerdrahten('ssb-neu');   // U2-ADR-463: Vorschlag aus sechs Wörtern, Hinweis bei eigenem Passwort
}

