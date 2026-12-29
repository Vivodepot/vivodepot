
/* ── Lage B — crypto-overlay (Wieder-Eintritt mit vorhandener verschlüsselter Datei) ──
   Strang 2 / Commit A. Eigene Eingangssicht im selben #overlay-inhalt-Container: Logo +
   Untertitel, Passwort-Eingabe für eine vorhandene .vivodepot-Datei, Öffnen-Knopf,
   „Als Angehörige öffnen →"-Link, Notfall-Knopf, Rückweg „Doch neu anfangen" → Lage A.
   Die Datei kommt entweder vorbelegt (File-Handling-API/Drag-Drop) oder per Datei-Auswahl
   im Overlay. KEINE neue Krypto/Persistenz — der Öffnen-Weg ruft das bestehende depotLaden(). */
let _cryptoDatei = null;   // vorbelegte Datei (launchQueue / Drag-Drop); sonst Datei-Auswahl im Overlay
let _internEintritt = false;   // D43 Etappe 5: Passwort-Eintritt zum Laden des INTERNEN Stands (gehostet, keine Datei)
/* F5 Zug 2 (21.08.2026): der dritte Parameter `angModus` IST ENTFALLEN. Er schaltete das Overlay
   auf den Vertrauenspersonen-Eintritt um; den gibt es nicht mehr. Alte Aufrufe mit drittem
   Argument bleiben harmlos — es wird schlicht nicht mehr gelesen. Damit fällt auch der Merker
   `_angModus` aus Zug 1 und mit ihm die Notwendigkeit zweier Wortlaute für den Ort-Hinweis. */
function renderCryptoOverlay(vorbelegteDatei, internModus) {
  if (vorfuehrungGebacken()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Depot öffnen
  _cryptoDatei = vorbelegteDatei || null;
  _cryptoHandle = null;                           // ein Aufrufer mit Handle setzt ihn NACH diesem Aufruf
  _internEintritt = !!internModus;                // interner Stand laden (kein Datei-Picker)
  const el = document.getElementById('overlay-inhalt');
  if (!el) return;
  // Datei-Zeile: vorbelegt → Name anzeigen; sonst Datei-Auswahl. KEIN accept-Filter (B1/iOS):
  // iOS Safari graut .vivodepot sonst aus — die system-unbekannte Endung hat keine UTI und matcht
  // weder application/json noch .json, sodass die gespeicherte Datei im Files-Picker nicht
  // antippbar ist. Der echte Schutz ist JSON.parse + VdCrypto beim Laden, nicht die Endung.
  // Gilt gleich für den Import-Datei-Input (flowImportDatei).
  // Interner Eintritt (Etappe 5): kein Datei-Picker — der Stand liegt auf dem Gerät.
  const dateiZeile = internModus ? '' : (_cryptoDatei
    ? '<p class="crypto-datei-name">' + svgIcon(ICONS.lock, 'iconText') + ' ' +
        escapeHTML(_cryptoDatei.name || vorDepotText('cryptoDateiGewaehlt')) + '</p>'
    : '<label id="co-datei-label" for="co-datei">' + escapeHTML(vorDepotText('dateiLabel')) + '</label>' +
      /* Sprachschalter-Fund (27.08.2026): der native Datei-Knopf ("Durchsuchen…"/"Choose File")
         richtet sich nach der Browser-/Systemsprache, nicht nach `vorDepotText` — reine STRINGS-
         Abdeckung kann das nicht lösen. Der echte, funktionsfähige <input> bleibt bestehen (alle
         drei Leser unten — _dateiErkennungAuffrischen/_angOrtHinweisAuffrischen/cryptoOverlayOeffnen
         — greifen unverändert über seine .files zu), rückt aber nur noch unsichtbar-aber-bedienbar
         (.sr-only, kein display:none) hinter einen eigenen, übersetzten Knopf. */
      '<div class="datei-waehler">' +
        '<input id="co-datei" type="file" class="sr-only" aria-labelledby="co-datei-label">' +
        '<button type="button" class="btn btn-sek" id="co-datei-knopf">' + escapeHTML(vorDepotText('dateiAuswaehlenKnopf')) + '</button>' +
        '<span id="co-datei-name" class="datei-waehler-name">' + escapeHTML(vorDepotText('dateiKeineGewaehlt')) + '</span>' +
      '</div>');
  /* Zielbild 03 (Entsperren): eine Karte mit Marke links und Sprache rechts, „Willkommen zurück.“ als Überschrift, darunter wo
     das Depot liegt, ein Feld, „Öffnen“ und zwei leise Wege. Der Haftungshinweis (U2-ADR-025, Kurzform B) steht leise unter
     der Karte, nicht in ihr. */
  el.innerHTML =
    '<div class="karte entsperren-karte">' +
    '<div class="entsperren-kopf">' +
      '<p class="welcome-brand">' + _vdBildmarkeHTML('welcome-logo-mark') +
      '<span class="welcome-wort">' + _wortmarkeHTML('-d') + '</span></p>' +
      vorDepotSprachKnopfHTML() +
    '</div>' +
    '<h1 class="entsperren-titel" id="overlay-titel">' + escapeHTML(vorDepotText('entsperrWillkommen')) + '</h1>' +
    /* U2-ADR-185 — der Sperrschirm erklärt sich. Genau EINE zusätzliche Zeile, ÜBER der
       Aufforderung, und NUR nach einem Hintergrund-Wipe (`_wipeErklaerungZeigen`); beim
       regulären Öffnen über denselben Schirm bleibt sie weg. Kein Name, kein Foto, kein
       Feldwert, kein Depot-Name — der Schirm existiert, WEIL alles geräumt wurde. Über
       `vorDepotText`, wie jeder andere Text hier: die englische Fassung steht in
       PRE_DEPOT_EN, nichts ist verdrahtet. */
    (_wipeErklaerungZeigen ? '<p class="crypto-auff wipe-hinweis" id="co-wipe-hinweis">'
      + escapeHTML(vorDepotText('wipeSperrschirmHinweis')) + '</p>' : '') +
    '<p class="crypto-auff">' + escapeHTML(internModus ? vorDepotText('cryptoInternAufforderung') : vorDepotText('cryptoPwAufforderung')) + '</p>' +
    dateiZeile +
    // „Startseite und Oberfläche" (12.08.2026, Zug 1) — sagt VOR der Passwortabfrage,
    // was erkannt wurde (eigene Datei / übergebene Datei). Leer gerendert und versteckt, wie der
    // Ort-Hinweis darunter; gefüllt erst, sobald eine Datei greifbar ist. Nicht bei internModus
    // (kein Datei-Picker, nichts zu erkennen).
    (internModus ? '' : '<p class="einst-hint" id="co-datei-erkennung" hidden></p>') +
    // U2-ADR-062-Nachtrag: Ort-Hinweis ÜBER dem Passwort-Feld — er soll gelesen werden, bevor
    // getippt wird. Leer gerendert und versteckt; gefüllt wird er erst, wenn ein Umschlag
    // vorliegt (vorbelegte Datei, Datei-Auswahl oder interner Stand). Ohne Ortstext bleibt er
    // versteckt: kein leerer Rahmen, kein Ersatztext.
    /* F5 Zug 1 (21.08.2026): AUCH ausserhalb des Angehörigen-Overlays. Wer ein Fach eines
       Empfängerkreises öffnet, tippt sein Passwort HIER ein — `_zerfallLesen` probiert nach dem
       Anker die Fächer. Ohne diese Zeile trüge die Datei den Hinweis und niemand sähe ihn. */
    '<p class="einst-hint ang-ort-hinweis" id="co-ang-ort" hidden></p>' +
    '<label for="co-pw">' + escapeHTML(vorDepotText('modalOeffnenPwLabel')) + '</label>' +
    // Anlegen: Schreibweise (24.11.2026): wie die sechs Wörter getippt werden dürfen, am Feld selbst.
    '<input id="co-pw" type="password" autocomplete="current-password" aria-describedby="co-pw-hinweis">' +
    '<p class="einst-hint" id="co-pw-hinweis">' + escapeHTML(vorDepotText('oeffnenPwHinweis')) + '</p>' +
    '<div id="crypto-fehler" class="modal-fehler" role="alert" hidden></div>' +
    /* Zweitknöpfe nach einer Abweisung: je einer über die volle Breite, untereinander, wie „Schon ein Depot? Datei öffnen“ auf
       dem Startschirm (welcome-sekundaer) — bei jeder Breite und in jeder Sprache gleich. Kein zweiter dunkler Hauptknopf: das
       Öffnen darunter ist der einzige. */
    /* IDB-FALSCHES-PASSWORT: ein Depot auf dem Gerät beschädigt, zu den übrigen passt das Passwort nicht. „Erneut versuchen“ ist
       entfallen; das markierte Passwortfeld und „Mein Depot öffnen“ darunter tun genau das. */
    '<div id="crypto-fehler-misch" hidden>' +
      '<div class="welcome-sekundaer"><button type="button" class="btn btn-sek" id="co-sicherungsdatei">' + escapeHTML(vorDepotText('sicherungsdateiOeffnen')) + '</button></div>' +
    '</div>' +
    '<div class="welcome-aktionen">' +
      /* F5 Zug 2 (21.08.2026): der Angehörigen-Zweig dieses Overlays ist entfallen — sein
         Eintritt existiert nicht mehr. Es bleibt der eine Öffnen-Weg; er trägt seit dem Zerfall
         beide Fälle: die Inhaberin mit ihrem Anker-Passwort und den Empfänger mit dem Passwort
         seines Fachs (`_zerfallLesen` probiert nach dem Anker die Fächer). */
      '<div class="welcome-primaer"><button class="btn" id="w-oeffnen">' + escapeHTML(vorDepotText('btnOeffnen')) + '</button></div>' +
    '</div>' +
    _dateiFassungZeileHTML() +
    // U2-ADR-078: passwortlose Sanitäter-Tür im crypto-overlay entfernt.
    // U2-ADR-430: der zweite Weg hinein — nur für eine Datei, deren Inhaberin ihn eingerichtet hat (der Schirm sagt es sonst).
    '<p class="entsperren-wege"><button type="button" class="btn-dezent" id="co-code">' +
      escapeHTML(vorDepotText('whcOeffnenLink')) + '</button><button type="button" class="btn-dezent" id="co-neu">' +
      escapeHTML(vorDepotText('cryptoNeuAnfangen')) + '</button><button type="button" class="btn-dezent" id="co-anlegen">' +
      escapeHTML(vorDepotText('cryptoNeuesDepotAnlegen')) + '</button></p>' +
    '</div>' +
    ueberHinweiseVorDepotZeileHTML();
  // Verdrahtung — jeder Handler null-gesichert.
  const w = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  w('vor-depot-sprache', () => { vorDepotSpracheUmschalten(); renderCryptoOverlay(_cryptoDatei, internModus); });
  w('co-sicherungsdatei', () => {
    overlayModalOeffnen(); renderCryptoOverlay(null, false);
    const inp = document.getElementById('co-datei'); if (inp) inp.click();
  });
  w('w-oeffnen', () => cryptoOverlayOeffnen());
  w('co-fassung-suchen', () => _aktualisierungsSeiteOeffnen());
  _enterLoestAus(document.getElementById('co-pw'), () => cryptoOverlayOeffnen());   // Enter im Passwortfeld öffnet
  w('co-code', () => {
    const inp = document.getElementById('co-datei');
    renderCodeOeffnen(_cryptoDatei || (inp && inp.files && inp.files[0]) || null, internModus);
  });
  // U2-ADR-062-Nachtrag: Ort-Hinweis füllen, sobald ein Umschlag greifbar ist. Drei Quellen,
  // dieselbe wie beim Eintritt selbst: vorbelegte Datei, interner Stand, oder die gerade
  // gewählte Datei. Best-effort — ein fehlender Hinweis darf den Eintritt nie stören.
  _angOrtHinweisAuffrischen();   // F5 Zug 1: beide Overlays, s. oben
  // Zug 1 (Startseite und Oberfläche, 12.08.2026): dieselbe Auffrisch-Logik, unabhängig vom
  // Angehörigen-Modus — beide Hinweise best-effort, keiner blockiert den anderen oder den Eintritt.
  if (!internModus) {
    _dateiErkennungAuffrischen();
    w('co-datei-knopf', () => { const f = document.getElementById('co-datei'); if (f) f.click(); });
    const dateiEl = document.getElementById('co-datei');
    if (dateiEl) dateiEl.onchange = () => {
      const nameEl = document.getElementById('co-datei-name');
      if (nameEl) {
        const gewaehlt = dateiEl.files && dateiEl.files[0];
        nameEl.textContent = gewaehlt ? gewaehlt.name : vorDepotText('dateiKeineGewaehlt');
      }
      _dateiErkennungAuffrischen(); _angOrtHinweisAuffrischen();
    };
  }
  // U2-ADR-078: kein 'co-notfall' mehr (passwortlose Sanitäter-Tür entfernt).
  /* U2-ADR-185 — der Rückweg MUSS erreichbar bleiben: wer nicht sein eigenes Gerät vor sich
     hat oder aufhören will, kommt hier vom Sperrschirm weg. Und er VERWIRFT dabei, was für den
     Wiedereintritt gehalten wurde (Umschlag + Stelle + Erklärungs-Merker) — „doch neu anfangen"
     heisst genau das; einen gehaltenen Umschlag über diesen Klick hinweg stehen zu lassen wäre
     eine Rest-Exposition, die niemand erwartet. */
  w('co-neu', () => { _wiedereintrittVerwerfen(); renderWelcome(); });      // Lage B → Lage A
  /* Ein neues Depot direkt vom Öffnen-Schirm (19.11.2026): derselbe Weg wie „Anderes Depot öffnen“ und dort „Depot anlegen“, in einem
     Schritt. Der gehaltene Umschlag wird verworfen, wie beim Weg über den Startschirm; Fehler sagt derselbe Hinweis wie dort. Kein
     Umweg über renderWelcome(): betreteApp() in flowVorschauBetreten() schließt das Overlay selbst. */
  w('co-anlegen', () => {
    _wiedereintrittVerwerfen();
    try { flowVorschauBetreten(); flowDepotAnlegen(); }
    catch (e) { try { ui.toast(anlegenAbweisungText(e), 'fehler'); } catch (_) {} }
  });
  ueberHinweiseVorDepotVerdrahten();
  overlayNachObenScrollen();
}

/* Reine Erkennung, kein Entschlüsseln: unterscheidet Anker-Datei (reguläre depotSerialisieren-
   Hülle, kryptoVersion auf oberster Ebene) von einer Blackbox-Übergabe-Datei (dateiTyp-Marker,
   Umschlag unter .umschlag verschachtelt, bis v969) oder dem Kennzeichen art (S8), s. depotDateiAusUmschlag/umschlagEntpacken).
   Liefert null, wenn die Datei nicht lesbar/kein gültiger Umschlag ist — bewusst still, das ist
   nicht die Aufgabe dieser Funktion (die eigentliche Fehlermeldung kommt beim Öffnen). */
function _dateiTypErkennen(roh) {
  if (!roh || typeof roh !== 'object') return null;
  const istHuelle = roh.dateiTyp === UMSCHLAG_HUELLE_ALT;
  const umschlag = istHuelle ? roh.umschlag : roh;
  if (!istGueltigerUmschlag(umschlag)) return null;
  return (istHuelle || umschlag[UMSCHLAG_ART_FELD] === UMSCHLAG_ART_SUB) ? 'blackbox' : 'anker';   // nur die Anzeige (S8)
}

// „Startseite und Oberfläche" (12.08.2026, Zug 1, Posten 2 Entscheidung B) — sagt der
// Bürgerin, was erkannt wurde, BEVOR sie ihr Passwort eingibt. Liest nur das Klartext-JSON, keine
// Entschlüsselung — dieselbe Best-effort-Haltung wie der Ort-Hinweis daneben.
async function _dateiErkennungAuffrischen() {
  const ziel = document.getElementById('co-datei-erkennung');
  if (!ziel) return;
  const verstecken = () => { ziel.textContent = ''; ziel.hidden = true; };
  try {
    const inp = document.getElementById('co-datei');
    const datei = _cryptoDatei || (inp && inp.files && inp.files[0]);
    let roh = null;
    if (datei) {
      if (eingangDateiZuGross(datei, true)) { verstecken(); return; }
      const text = await datei.text();
      if (empfaengerJweKopf(text)) {   // L9: eine Empfängerdatei ist ein Ausschnitt wie die Blackbox-Datei
        ziel.textContent = vorDepotText('dateiErkennungBlackbox'); ziel.hidden = false; return;
      }
      try { roh = JSON.parse(magicStrippen(text).json); } catch (_) { verstecken(); return; }
    } else if (_internEintritt) {
      roh = await _internerUmschlagRoh();
    }
    const typ = roh ? _dateiTypErkennen(roh) : null;
    if (!typ) { verstecken(); return; }
    ziel.textContent = typ === 'blackbox' ? vorDepotText('dateiErkennungBlackbox') : vorDepotText('dateiErkennungAnker');
    ziel.hidden = false;
  } catch (_) { verstecken(); }   // ein Hinweis darf den Eintritt nie blockieren
}

/* U2-ADR-062-Nachtrag — Ort-Hinweis im Angehörigen-Anmeldeschirm.
   Liest AUSSCHLIESSLICH das Klartext-Geschwister `angehoerigenOrt`; es wird nichts entschlüsselt
   und kein Schlüssel abgeleitet (der Sinn ist ja, dass er VOR dem Passwort lesbar ist).
   Ohne Umschlag, ohne Ortstext oder bei einer fremden Datei bleibt die Zeile versteckt. */
async function _angOrtHinweisAuffrischen() {
  const ziel = document.getElementById('co-ang-ort');
  if (!ziel) return;
  const verstecken = () => { ziel.textContent = ''; ziel.hidden = true; };
  try {
    const inp = document.getElementById('co-datei');
    const datei = _cryptoDatei || (inp && inp.files && inp.files[0]);
    let umschlag = null;
    if (datei) {
      if (eingangDateiZuGross(datei, true)) { verstecken(); return; }
      try { umschlag = JSON.parse(magicStrippen(await datei.text()).json); } catch (_) { verstecken(); return; }
    } else if (_internEintritt) {
      umschlag = await _internerUmschlagRoh();
    }
    const ort = umschlag ? angehoerigenOrtAusUmschlag(umschlag) : null;
    if (!ort) { verstecken(); return; }
    /* Ein Wortlaut seit F5 Zug 2: es gibt nur noch einen Anmeldeschirm, und das zweite Passwort
       ist dort immer das eines Empfängerkreis-Fachs. */
    ziel.textContent = vorDepotText('ortHinweisAllgemein').replace('{ort}', ort);
    ziel.hidden = false;
  } catch (_) { verstecken(); }   // ein Hinweis darf den Anmeldeweg nie blockieren
}

/* KRYPTO-FASSUNG-HEISST-FALSCHES-PASSWORT (13.10.2026) — EINE Stelle, die eine Abweisung beim Öffnen in Worte fasst.
   Jede Abweisung nennt ihren echten Grund: eine Datei einer anderen Fassung, ein beschädigter Stand und ein abgelaufenes
   Fach sind kein falsches Passwort. Nur was ohne Code bleibt — der GCM-Fehler nach NFC und NFD —, heißt „Das Passwort
   stimmt nicht.“ Ein Klassenwächter (tests/oeffnen-abweisung-nennt-grund.test.js) hält, dass die Meldung zum falschen
   Passwort nur hier steht. */
function _mischWeiterZeigen(e) {
  const misch = document.getElementById('crypto-fehler-misch');
  if (misch) misch.hidden = !(e && e.code === 'passwort-oder-beschaedigt');
  // Bei der Mischmeldung ist das markierte Passwortfeld die Aufforderung, es noch einmal zu versuchen.
  if (misch && !misch.hidden) { const pw = document.getElementById('co-pw'); if (pw) { pw.focus(); pw.select(); } }
}

// Was vor dem Depot zu einem gescheiterten Anlegen oder Umsehen gesagt wird.
function anlegenAbweisungText(e) {
  return e && e.code === 'bereichs-katalog-fehlt' ? vorDepotText('applicationIncompleteNothingCreated') : vorDepotText('anlegenFehler');
}
function oeffnenAbweisungText(e) {
  const code = e && e.code;
  if (code === 'fach-abgelaufen') return _fachAbgelaufenText(e);
  if (code === 'krypto-fassung') return vorDepotText('dateiFassungUnbekannt');
  if (code === 'bereichs-katalog-fehlt') return vorDepotText('anwendungUnvollstaendig');
  if (code === 'datei-defekt') return vorDepotText('dateiNichtLesbar');
  if (code === 'kein-stand') return vorDepotText('oeffnenKeinStand');
  if (code === 'passwort-oder-beschaedigt') return vorDepotText('idbPasswortUndBeschaedigt');   // IDB-FALSCHES-PASSWORT
  return vorDepotText('entsperrPasswortFalsch');
}

// Öffnen aus dem crypto-overlay (Eigentümerin): vorbelegte ODER ausgewählte Datei + Depot-Passwort
// → depotLaden() → App betreten. Der Angehörigen-Weg ist NICHT hier — er läuft cache-only über
// angehoerigenEintritt() mit dem Vertrauens-Passwort (U2-ADR-062; die schwache Option-B-Tür ist zu).
async function cryptoOverlayOeffnen() {
  const inp = document.getElementById('co-datei');
  const datei = _cryptoDatei || (inp && inp.files && inp.files[0]);
  const pwEl = document.getElementById('co-pw');
  const pw = pwEl ? pwEl.value : '';
  const fehlerEl = document.getElementById('crypto-fehler');
  const zeigeFehler = (txt) => {
    if (fehlerEl) { fehlerEl.textContent = txt; fehlerEl.hidden = false; }
    else { try { ui.toast(txt, 'fehler'); } catch (_) {} }
  };
  // Durchgang 24.11.2026 (O2, O3): eine Meldung vom letzten Versuch bleibt nicht stehen, und was fehlt, wird zuerst genannt —
  // ohne Datei oder ohne Passwort ist nichts entschlüsselt worden, also auch nichts „fehlgeschlagen“.
  if (fehlerEl) { fehlerEl.textContent = ''; fehlerEl.hidden = true; }
  // D43 Etappe 5 — interner Eintritt (gehostet, kein Datei): Passwort → internen Stand laden.
  // Keine Datei im Spiel → kein Konflikt; direkt laden (Boot-Regel „nur interner Stand").
  if (_internEintritt && !datei) {
    if (!pw) { zeigeFehler(vorDepotText('oeffnenPwFehlt')); return; }
    try {
      /* U2-ADR-185 — ZWEI Quellen, EIN Schirm; beide brauchen nur das Passwort, keine Datei:
         (1) der interne Stand auf dem Gerät (D43 Etappe 5, der Boot-Weg). Er hat Vorrang, denn
             nur `depotAusIdbLaden` setzt die Zeitmarke des Records und die Einstiegsmarke —
             beides speist die Konflikterkennung beim nächsten Sichern.
         (2) der im RAM gehaltene Umschlag. Er ist der Rückweg für ein aus einer DATEI
             geöffnetes Depot: dort gibt es keinen internen Stand, und ohne ihn müsste die
             Bürgerin nach dem Wipe ihre Datei erneut suchen. Kein zweiter Lade-Weg —
             `depotLaden` ist derselbe, den auch die Datei nimmt. */
      let geladen = null;
      if (internerSpeicherModus()) geladen = await depotAusIdbLaden(pw);   // null = gar kein interner Stand
      if (!geladen && _gehaltenerUmschlag) { await depotLaden(_gehaltenerUmschlag, pw); geladen = _gehaltenerUmschlag; }
      // Ohne beides gibt es nichts aufzuschliessen. Vorher fiel dieser Fall durch bis
      // betreteApp() — mit `data === null`, also einer sichtbar leeren App statt einer Meldung.
      if (!geladen) { zeigeFehler(importAnzeigeText(importAnzeigeModell('interner-stand', { ok: false, grund: 'kein-stand' }))); return; }   // nichts da, kein falsches Passwort
      _internEintritt = false; betreteApp();
      try { _ablageortGemerktUebernehmen(); } catch (_) {}   // U2-ADR-031 Nachtrag: gemerkter Ort wird das Ziel
      _startNachOeffnen();   // Umbau U-3: Start auf der Übersicht
      _stelleNachWiedereintrittAnfahren();   // U2-ADR-185 Stück 2 — dieselbe Stelle wie vorher
      // NICHT vorDepotText(): ab hier ist ein ECHTES Depot mit seiner EIGENEN Sprache aktiv
      // (depotAusIdbLaden hat sie geladen) — der Vor-Depot-Schalter darf sie nicht überschreiben.
      ui.toast(idbGeoeffnetText(), 'ok', null, _idbGeoeffnetStand ? { dauer: 6000 } : null); _anfrageAbsichernNachholen();
    } catch (e) {
      zeigeFehler(importAnzeigeText(importAnzeigeModell('interner-stand', { ok: false, grund: (e && e.code) || 'passwort' }), e)); _mischWeiterZeigen(e);
    }
    return;
  }
  if (!datei) { zeigeFehler(vorDepotText('oeffnenDateiFehlt')); return; }
  if (!pw) { zeigeFehler(vorDepotText('oeffnenPwFehlt')); return; }
  // D34 — Schritt 1: Datei lesen + JSON parsen + Struktur prüfen. Schlägt das fehl → die Datei ist
  // kaputt/kein Vivodepot (NICHT „falsches Passwort"). Läuft VOR der Entschlüsselung, daher von B1
  // (NFC/NFD-Fallback) unberührt — der GCM-Fehler kommt erst in Schritt 2.
  let umschlag, jweText = null, pwLaden = pw;
  if (eingangDateiZuGross(datei, true)) { zeigeFehler(vorDepotText('importDateiZuGross')); return; }
  try {
    const text = await datei.text();
    // L9: eine Empfängerdatei als JWE erkennt die Form, nicht ein Versuch (Krypto-Durchsicht 18.12.2026, Punkt 3).
    if (empfaengerJweKopf(text)) jweText = text;
    else umschlag = JSON.parse(magicStrippen(text).json);
  } catch (e) { zeigeFehler(vorDepotText('dateiNichtLesbar')); return; }
  if (!jweText) {
    // U2-ADR-124 Zug 2 — eine Blackbox-Export-Datei (Sub-Depot) entpackt sich hier auf die
    // reguläre Hülle; jede andere Form kommt unverändert durch. Kein Re-Encrypt.
    umschlag = umschlagEntpacken(umschlag);
    if (!istGueltigerUmschlag(umschlag)) { zeigeFehler(vorDepotText('dateiNichtLesbar')); return; }
  }
  // D34 — Schritt 2: entschlüsseln. Ein Fehler hier ist (nach NFC- UND NFD-Versuch aus B1) ein
  // echter GCM-/AAD-Fehler → das Passwort stimmt nicht.
  // A475 — die Fassung, die VOR diesem Öffnen bereits lief (oder null, der Normalfall: noch
  // kein Depot offen). Muss VOR depotLaden() gemerkt werden, da dessen `data = obj` sie sofort
  // ersetzt; die Referenz selbst bleibt unverändert, solange nichts dazwischen an ihr schreibt.
  const _fassungVorher = data;
  const _uuidVorher = aktuelleDepotUUID;   // die Kennung lebt neben `data`, nicht darin
  try {
    // L9: aus JWE und Passwort ein gewöhnlicher Umschlag; ab hier derselbe Weg wie jede Datei (Konfliktfrage eingeschlossen).
    if (jweText) ({ umschlag, passwort: pwLaden } = await empfaengerJweAnnehmen(jweText, pw));
    await depotLaden(umschlag, pwLaden);            // Passwort gegen die Datei geprüft; data = Datei
    // U2-ADR-463: kam die Datei mit Handle (gemerkter Ort, Doppelklick), sichert das Depot künftig dorthin.
    if (_cryptoHandle && _cryptoDatei === datei) { _dateiHandle = _cryptoHandle; _dateiName = _cryptoHandle.name || _dateiName; }
    _cryptoHandle = null;
    // D43 Etappe 5 — Konflikt mit einem internen Stand? Nur im internen Speicher-Modus.
    // Vergleich über die Klartext-Zeitmarke (kein Entschlüsseln nötig).
    if (internerSpeicherModus()) {
      const internMeta = await internerStandMeta(aktuelleDepotUUID);
      const km = standKonfliktModell(internMeta, umschlag, await standMarkeFuer(internMeta && internMeta.gespeichert_am));
      if (km.konflikt) {
        _cryptoDatei = null;
        flowStandKonfliktDialog(umschlag, pwLaden, km);  // Dialog: Gerät/Datei → betritt im Handler
        return;
      }
    }
    _einstiegsmarke = 'anker-datei-geoeffnet';   // Nachtrag 08.08.2026 — s. Definition bei fehlermeldungFuer()
    // „Das Datei-Signal" (10.08.2026) — an genau dieser Stelle ist `data` NACHWEISLICH
    // deckungsgleich mit der Datei (gerade erst daraus entschlüsselt, kein Schreibvorgang dazwischen).
    // VOR betreteApp(), dessen markiereGespeichert() das Signal bewusst UNBERÜHRT lässt — ohne
    // diesen Aufruf bliebe es fälschlich `false` und die Kopfzeile behauptete „nicht aktuell",
    // wo die gerade geöffnete Datei der aktuelle Stand selbst ist.
    markiereAlsDateiGesichert();
    betreteApp();
    _startNachOeffnen();   // Umbau U-3: Start auf der Übersicht
    /* U2-ADR-185 Stück 2 — auch hier: wer nach einem Wipe DIESELBE Datei wieder öffnet, landet
       an der Stelle, an der sie unterbrochen wurde. Ohne gemerkte Stelle (regulärer Erst-Eintritt
       oder eine ANDERE Datei) tut die Funktion nichts, s. dort. */
    _stelleNachWiedereintrittAnfahren();
    // A475 — ERST nach betreteApp() (Sitzungs-Akteur steht, s. Kommentar an der Funktion):
    // war schon eine Fassung DESSELBEN Depots offen und ist sie abgewichen, fragt/mergt hier.
    if (_fassungVorher && _uuidVorher === aktuelleDepotUUID) await _checkStoredProofs(_fassungVorher);   // opening dropped what was known about it
    try { _fassungenNachOeffnenPruefen(_fassungVorher, _uuidVorher); } catch (_) { /* darf das Öffnen nie brechen */ }
    _cryptoDatei = null;
    // NICHT vorDepotText(): ab hier ist das ECHTE, gerade entschlüsselte Depot mit seiner
    // EIGENEN Sprache aktiv — der Vor-Depot-Schalter darf sie nicht überschreiben.
    ui.toast(STRINGS.geoeffnet, 'ok'); _anfrageAbsichernNachholen();
  } catch (e) {
    // U2-ADR-452: die Tür passte, aber das Fach ist abgelaufen — das ist kein falsches Passwort. Ebenso eine Datei
    // einer anderen Fassung. Ohne Code bleibt nur der GCM/AAD-Fehler nach NFC+NFD: das falsche Passwort.
    zeigeFehler(importAnzeigeText(importAnzeigeModell('depot-datei', { ok: false, grund: (e && e.code) || 'passwort' }), e)); _mischWeiterZeigen(e);
  }
}

/* U2-ADR-430 — Öffnen mit dem Wiederherstellungs-Code. Derselbe Schirm wie das Öffnen mit dem Passwort, mit drei
   Feldern: der Code und ein neues Passwort, zweimal. Die Sitzung entsteht wie immer aus einem Passwort (A1, kein
   Pin-Wechsel); die Datei wird sofort mit dem neuen Passwort gespeichert, die Hülle mit demselben Code neu gewickelt. */
// `vomGeraet` (Startfrage): { id, weiter, zurueck } — geöffnet wird der Stand dieses Depots auf dem Gerät, danach geht die Startfrage weiter.
function renderCodeOeffnen(datei, internModus, vomGeraet) {
  const el = document.getElementById('overlay-inhalt');
  if (!el) return;
  _cryptoDatei = datei || null;
  const dateiZeile = (internModus || _cryptoDatei)
    ? (_cryptoDatei ? '<p class="crypto-datei-name">' + svgIcon(ICONS.lock, 'iconText') + ' ' + escapeHTML(_cryptoDatei.name || vorDepotText('cryptoDateiGewaehlt')) + '</p>' : '')
    : '<label for="whc-datei">' + escapeHTML(vorDepotText('dateiLabel')) + '</label><input id="whc-datei" type="file">';
  el.innerHTML =
    '<div class="welcome-kopf"><h1 class="welcome-brand" id="overlay-titel">' + escapeHTML(vorDepotText('whcOeffnenCodeLabel')) + '</h1></div>' +
    '<p class="crypto-auff" id="whc-oeffnen-auff">' + escapeHTML(vorDepotText('whcOeffnenAufforderung')) + '</p>' +
    dateiZeile +
    _whcCodeFeld('whc-code-ein', vorDepotText('whcOeffnenCodeLabel'), vorDepotText) +
    '<label for="whc-pw-neu">' + escapeHTML(vorDepotText('whcOeffnenPwLabel')) + '</label>' +
    '<input id="whc-pw-neu" type="password" autocomplete="new-password">' +
    pwVorschlagHTML('whc-pw-neu', vorDepotText) +
    '<p class="vd-hinweis">' + escapeHTML(vorDepotText('pwMinHinweis')) + '</p>' +
    '<label for="whc-pw-neu2">' + escapeHTML(vorDepotText('whcOeffnenPw2Label')) + '</label>' +
    '<input id="whc-pw-neu2" type="password" autocomplete="new-password">' +
    '<div id="whc-oeffnen-fehler" class="modal-fehler" role="alert" hidden></div>' +
    '<div class="welcome-aktionen"><div class="welcome-primaer"><button class="btn" id="whc-oeffnen">' +
      escapeHTML(vorDepotText('whcOeffnenKnopf')) + '</button></div></div>' +
    '<p class="welcome-sek-hint"><button type="button" class="btn-dezent" id="whc-zurueck">' +
      escapeHTML(vorDepotText('whcOeffnenZurueck')) + '</button></p>';
  const z = document.getElementById('whc-zurueck'); if (z) z.onclick = () => (vomGeraet ? vomGeraet.zurueck() : renderCryptoOverlay(_cryptoDatei, internModus));
  const o = document.getElementById('whc-oeffnen'); if (o) o.onclick = () => codeOverlayOeffnen(internModus, vomGeraet);
  _enterLoestAus(document.getElementById('whc-pw-neu2'), () => codeOverlayOeffnen(internModus, vomGeraet));   // Enter im letzten Feld öffnet
  pwVorschlagVerdrahten('whc-pw-neu', vorDepotText);
  overlayNachObenScrollen();
}

async function codeOverlayOeffnen(internModus, vomGeraet) {
  const fehlerEl = document.getElementById('whc-oeffnen-fehler');
  const zeigeFehler = (t) => { if (fehlerEl) { fehlerEl.textContent = t; fehlerEl.hidden = false; } };
  const wert = (id) => ((document.getElementById(id) || {}).value || '');
  if (fehlerEl) { fehlerEl.textContent = ''; fehlerEl.hidden = true; }
  // Durchgang 24.11.2026 (C2): der Code zuerst — fehlt er oder hat er nicht die Länge, sagt die Meldung das, nicht das Passwort.
  const codeEin = wert('whc-code-ein');
  if (!whcCodeNormalisieren(codeEin)) { zeigeFehler(vorDepotText('whcCodeFehlt')); return; }
  const laengeVorab = whcLaengeMeldung(codeEin, vorDepotText);
  if (laengeVorab) { zeigeFehler(laengeVorab); return; }
  const pw = wert('whc-pw-neu');
  const pwGk = pwGrundFehler(pw);
  if (pwGk) { zeigeFehler(vorDepotText(pwGk)); return; }
  // C3 (PASSWORT-OHNE-TRENNER, dritte Stelle): die Probe des neuen Passworts nimmt dieselben Schreibweisen an wie beim Anlegen
  // (pwProbeVergleich); gesetzt wird die Kanonform aus dem Feld.
  if (pwProbeVergleich(pw, wert('whc-pw-neu2')).art !== 'gleich') { zeigeFehler(_pwIstVorschlagForm(pw) ? pwProbeMeldung(pw, wert('whc-pw-neu2')) : vorDepotText('pwSetzenUngleich')); return; }
  const inp = document.getElementById('whc-datei');
  const datei = _cryptoDatei || (inp && inp.files && inp.files[0]);
  let umschlag = null;
  try {
    if (datei && eingangDateiZuGross(datei, true)) { zeigeFehler(vorDepotText('importDateiZuGross')); return; }
    if (datei) umschlag = umschlagEntpacken(JSON.parse(magicStrippen(await datei.text()).json));
    else if (vomGeraet) umschlag = await _konfliktGeraetUmschlag(vomGeraet.id);
    else if (internModus) umschlag = (await _internerUmschlagRoh()) || _gehaltenerUmschlag;
  } catch (e) { zeigeFehler(vorDepotText('dateiNichtLesbar')); return; }
  if (!umschlag || !istGueltigerUmschlag(umschlag)) { zeigeFehler(vorDepotText('dateiNichtLesbar')); return; }
  // KRYPTO-FASSUNG-HEISST-FALSCHES-PASSWORT: eine Datei einer anderen Fassung hat nicht „keinen Code“ — sie ist aus einer
  // Fassung, die diese Anwendung nicht öffnet. Derselbe Grund wie beim Öffnen mit dem Passwort.
  if (!KRYPTO_VERSION_ALLOWLIST.includes(umschlag.kryptoVersion)) { zeigeFehler(vorDepotText('dateiFassungUnbekannt')); return; }
  const knopf = document.getElementById('whc-oeffnen');
  if (knopf) knopf.disabled = true;
  try {
    await depotMitCodeLaden(umschlag, codeEin, pw);
  } catch (e) {
    if (knopf) knopf.disabled = false;
    if (e && e.code === 'bereichs-katalog-fehlt') { zeigeFehler(importAnzeigeText(importAnzeigeModell('depot-datei', { ok: false, grund: e.code }), e)); return; }   // der Code ist nicht der Grund
    const grund = (e && e.whc) || 'passt-nicht';
    zeigeFehler(importAnzeigeText(importAnzeigeModell('wiederherstellungs-code', { ok: false, grund })));
    return;
  }
  _internEintritt = false;
  _cryptoDatei = null;
  _einstiegsmarke = vomGeraet ? 'interner-wiedereinstieg' : 'anker-datei-geoeffnet';
  // Betritt die App und führt gegebenenfalls zusammen, samt den Fragen dazu. Endet die Sitzung vorher, folgt hier nichts mehr.
  if (vomGeraet) { if ((await vomGeraet.weiter(umschlag, () => {}, true)) === false) { if (knopf) knopf.disabled = false; return; } }
  else betreteApp();
  // Sofort speichern: erst dann trägt die Datei das neue Passwort. Bricht die Nutzerin den Speicherdialog ab, bleibt
  // die alte Datei, wie sie war — sie öffnet weiter mit dem Code; ungespeichert zeigt es die Kopfzeile.
  const ergebnis = await speichernErgebnis({ nurDateiText: STRINGS.zugangNurInDatei, unbestaetigtText: STRINGS.zugangDateiUnbestaetigt });
  if (ergebnis === 'nicht') return;   // das neue Passwort steht nirgends: kein Satz zum Passwort-Blatt, die Meldung steht schon da
  ui.toast(STRINGS.whcOeffnenFertig, ergebnis === 'gespeichert' ? 'ok' : 'info');
  const blattAnbieten = () => offerHandSheet('access-secured');
  if (ergebnis === 'gespeichert') zugangGeaendertDateiFuehren(blattAnbieten);   // die geöffnete Datei trägt noch das bisherige Passwort
  else blattAnbieten();
}

// Roh-Umschlag des neuesten internen Stands (OHNE Entschlüsselung). null, wenn keiner da ist.
async function _internerUmschlagRoh() {
  try {
    const liste = await _eigeneInterneListe();
    if (!liste || !liste.length) return null;
    return JSON.parse(liste[0].cipherBlob);
  } catch (e) { return null; }
}

/* F5 Zug 2 (21.08.2026): `angehoerigenAusUmschlag` und `angehoerigenEintritt` SIND HIER
   ENTFALLEN. Sie lasen die Abschrift aus dem Umschlag und entschlüsselten sie mit einem zweiten
   Passwort — ohne das Feld haben sie keinen Gegenstand.

   ERSETZT, NICHT GESTRICHEN: Wer heute mit einem zweiten Passwort in eine fremde Datei kommt,
   geht durch `depotLaden` und öffnet sein FACH eines Empfängerkreises (`_zerfallLesen` probiert
   nach dem Anker jeden Eintrag der Umschlagstabelle). Das ist kein Schnappschuss mehr, sondern
   ein Schlüssel auf den lebenden Bestand — der Grund, aus dem die Abschrift fiel.

   WAS DAMIT UNERREICHBAR WURDE: der Modus `angehoerigen` samt `renderAngehoerigen()` — die
   read-only Fünf-Blätter-Sicht hatte genau diesen einen Eintritt. Entschieden und ENTFERNT am
   19.09.2026 (ANG1): die Blätter sind ein Template, kein Gerüst; der Modus und das Übergaben-Modul
   (`setzeModus`) sind weg, die Blätter erscheinen als gewöhnliche Ansicht `angehoerigen-blatt`
   (Suche) und in der Lese-App. */

/* Eine Anlass-Kachel führt in das Situationsblatt gleicher Kennung; sie verschwindet mit ihm, nie ohne es. */
function _anlassSichtbar(a) { return !SITUATION_BY_ID[a.id] || _situationSichtbarInAuswahl(a.id); }
/* Die Anlass-Kacheln je Klasse für die Seite „Erledigen“ im App-Rahmen (renderErledigen, Zielbild 04): Kachel als Fläche ohne
   Rand und ohne Icon, mit einer Zeile Untertitel (Art `hint` der Anlass-Kennung). Die Anlässe ohne konkreten Anlass (klasse 0,
   mehrere möglich, darum `.filter()`) stehen als ruhige Kacheln am Ende der letzten Rubrik. „Ich schaue mich erst einmal um“
   (umsehen) steht nur ohne Depot; im geöffneten Depot und in der Umschau ist man schon drin (13.10.2026). Versteckte Anlässe
   (CW-1, 24.08.2026: hinter einer Zwischenfrage zusammengefasst) bleiben über waehleAnlass(id) erreichbar. */
function _anlassKachelnHTML() {
  const alle = anlaesseAlle().concat(_dynamischeAnlaesse);
  const klassen = [
    { n: 1, titel: STRINGS.klasse1 },
    { n: 2, titel: STRINGS.klasse2 },
    { n: 3, titel: STRINGS.klasse3 },
  ];
  // Eine Klasse ohne Kachel bekommt keine Überschrift, und steht nur eine Klasse da, braucht sie keine (Befund
  // PRO-ANLASS-OHNE-BESCHRIFTUNG, 05.10.2026: Pro zeigte „Lebensereignisse“ über seinen vier Kacheln und zwei leere Privat-Überschriften).
  const _kachelnDer = (n) => alle.filter(x => x.klasse === n && !x.versteckt && _anlassSichtbar(x));
  const _belegt = klassen.filter((k) => _kachelnDer(k.n).length);
  const _kachel = (a, ruhig) => '<button class="' + escapeAttr(['anlass', 'anlass-seite'].concat(ruhig ? ['anlass-ruhig'] : []).join(' ')) + '" data-anlass="' + escapeAttr(a.id) + '">' +
    '<strong>' + escapeTextknoten(a.label) + '</strong>' + (a.hint ? '<span class="anlass-unter">' + escapeTextknoten(a.hint) + '</span>' : '') + '</button>';
  const ohneAnlass = _kachelnDer(0).filter((x) => !(x.id === 'umsehen' && data));
  if (!_belegt.length) return ohneAnlass.length ? '<div class="anlass-grid">' + ohneAnlass.map((a) => _kachel(a, true)).join('') + '</div>' : '';
  let html = '';
  for (const k of _belegt) {
    html += (_belegt.length > 1 ? '<h3 class="klasse-titel">' + k.titel + '</h3>' : '') + '<div class="anlass-grid">' +
      _kachelnDer(k.n).map((a) => _kachel(a, false)).join('') +
      (k === _belegt[_belegt.length - 1] ? ohneAnlass.map((a) => _kachel(a, true)).join('') : '') + '</div>';
  }
  return html;
}

/* Die Seite „Erledigen“ im App-Rahmen (Zielbild S3/S4, Abnahme v979 Nr. 4): die Seite steht in #content neben der
   Seitenleiste, nicht als eigener Schirm. Fehlt der Wiederherstellungs-Code, steht darüber der Hinweis mit dem Knopf, der ihn
   einrichtet (derselbe Weg wie in den Einstellungen). Nach dem ersten Anlegen ohne eigenes Ziel öffnet die App hier
   (flowDepotAnlegen). Probe: die Probe der Startseite im App-Rahmen, die Hinweis, Knopf und den Weg nach dem Anlegen prüft. */
function renderErledigen() {
  const c = document.getElementById('content');
  if (!c) return;
  let html = '<div class="content-narrow erledigen" data-ansicht="erledigen">' +
    '<div class="bereich-kopf"><h2>' + escapeHTML(STRINGS.anlassFrageHerausholen) + '</h2></div>' +
    '<p class="einst-hint">' + escapeHTML(STRINGS.anlassEigeneAngabenSatz) + '</p>' +
    '<p class="sektor-intro">' + escapeHTML(STRINGS.erledigenEinleitung) + '</p>';
  if (data && !imVorschau() && !whcHuelleVorhanden()) {
    html += '<div class="erledigen-whc" data-erledigen-whc="1" role="note"><p>' + escapeHTML(STRINGS.whcStatusFehlt) + '</p>' +
      '<button type="button" class="btn btn-sek" id="erledigen-whc-einrichten">' + escapeHTML(STRINGS.whcEinrichtenKnopf) + '</button></div>';
  }
  // Nachtrag U2-ADR-211 (12.11.2026): der unbedingte Hinweis ohne bekannten Stand als ruhige Zeile mit Knopf, sobald das Depot
  // Angaben trägt (vorschauHatDaten, derselbe Helfer wie die Schließen-Warnung; der Name aus dem Anlegen zählt, darum steht die
  // Zeile gleich nach dem Anlegen), mit Schreibrecht, nicht in Vorschau oder Umschau. Derselbe Baustein
  // wie der Code-Hinweis darüber. Probe: tests/meldungen-zustand-naechster-schritt.test.js.
  if (data && !imVorschau() && Modus.darfBearbeiten() && exportErinnerungModell().ohneSicherungskopie && vorschauHatDaten(data)) {
    html += '<div class="erledigen-whc" data-erledigen-sicherung="1" role="note"><p>' + escapeHTML(sicherungskopieStandSatz(STRINGS.sicherungskopieNochKeine)) + '</p>' +
      '<button type="button" class="btn btn-sek" id="erledigen-sicherungskopie">' + escapeHTML(STRINGS[SPEICHERMODELL_HANDGRIFF]) + '</button></div>';
  }
  html += _anlassKachelnHTML() + '</div>';
  c.innerHTML = html;
  c.querySelectorAll('[data-anlass]').forEach((b) => { b.onclick = () => waehleAnlass(b.getAttribute('data-anlass')); });
  const whc = document.getElementById('erledigen-whc-einrichten');
  if (whc) whc.onclick = () => whcCodeZeigen(null);
  const sk = document.getElementById('erledigen-sicherungskopie');
  if (sk) sk.onclick = () => Promise.resolve(sicherungskopieErstellen()).then(() => { if (aktiveAnsicht === 'erledigen') renderErledigen(); });
}

// Anlass gewählt: braucht ein offenes Depot. Entscheidung 30.05.: JEDE Anlass-Kachel öffnet
// ihr Situationsblatt. Ist das Blatt schon gebaut (SITUATION_BY_ID[anlassId]), öffnet der Kern
// es nach dem Betreten der App; noch ungebaute Anlässe toasten weiter „Modul folgt".
function waehleAnlass(anlassId) {
  const alle = anlaesseAlle().concat(_dynamischeAnlaesse);
  const a = alle.find(x => x.id === anlassId);
  // CW-1 (24.08.2026) — Anlass-Ziel { zwischenfrage: [id, id,...] }: reine Oberfläche,
  // kein Depot-Zugriff hier. Zeigt eine kurze Auswahl der zusammengefassten Anlässe; die
  // Auswahl selbst durchläuft danach waehleAnlass(realId) unverändert, inkl. dessen eigenem
  // Depot-Check. Muss VOR jeder Depot-Prüfung greifen — sonst fragte der Anlege-Dialog nach
  // einem Passwort, bevor überhaupt klar ist, wohin die Bürgerin will.
  if (a && a.ziel && Array.isArray(a.ziel.zwischenfrage)) {
    const optionen = a.ziel.zwischenfrage.map(id => alle.find(x => x.id === id)).filter(Boolean);
    const koerperHTML = '<div class="anlass-grid anlass-grid--zwischenfrage">' +
      optionen.map(o => '<button type="button" class="btn btn-sek anlass-zwischenfrage-opt" data-zwischenfrage-anlass="' + escapeHTML(o.id) + '">' +
        escapeHTML(_textLesenOderRueckfall('anlass:' + a.id + '.zwischenfrage.' + o.id, o.label)) + '</button>').join('') + '</div>';
    const schliessen = ui.modal({
      titel: _textLesenOderRueckfall('anlass:' + a.id + '.zwischenfrage.titel', a.label),
      koerperHTML, primaerLabel: STRINGS.btnZurueck, onPrimaer: (s) => s(), ohneAbbrechen: true,
    });
    const box = document.getElementById('modal-inhalt');
    if (box && box.querySelectorAll) {
      box.querySelectorAll('[data-zwischenfrage-anlass]').forEach(btn => {
        btn.onclick = () => { schliessen(); waehleAnlass(btn.getAttribute('data-zwischenfrage-anlass')); };
      });
    }
    return;
  }
  const weiter = () => {
    data._letzterAnlass = anlassId;
    betreteApp();
    if (a.ziel && a.ziel.demo) return;                       // Demo-Modus: nur umsehen
    // Schnitt 2.2 — Anlass-Ziel { wizard }: führt geführt statt nur das Blatt zu öffnen.
    // Nur, wenn die Definition existiert; sonst weiter über Situationsblatt/Toast.
    if (a.ziel && a.ziel.wizard && WIZARD_BY_ID[a.ziel.wizard]) {
      wizardLauf(a.ziel.wizard);                             // geführte Eingabe; Abschluss öffnet das Ziel
      return;
    }
    // A50/U2-ADR-117 — Anlass-Ziel { lage }: öffnet das Lage-Blatt (Ausführer), kein Assistent.
    // Nur, wenn die Lage im Katalog existiert; sonst weiter über Situationsblatt/Toast (dieselbe
    // „nur wenn es die Definition gibt"-Disziplin wie beim Wizard-Ziel, kein toter Einstieg).
    if (a.ziel && a.ziel.lage && BAUSTEIN_BY_ID[a.ziel.lage]) {
      oeffneLebenslage(a.ziel.lage);
      return;
    }
    if (SITUATION_BY_ID[anlassId]) {
      oeffneSituation(anlassId);                             // jede Anlass-Kachel öffnet ihr Blatt
    } else {
      ui.toast(a.label + ' — ' + STRINGS.modulFolgt, 'info'); // Blatt noch nicht gebaut
    }
  };
  // „Ich schaue mich erst einmal um" (ziel.demo): passwortloser Vorschau-Eintritt mit
  // flüchtigem In-Memory-Depot — KEINE Depot-Anlage erzwingen. Andere Anlässe brauchen
  // weiterhin ein offenes Depot (sonst Anlege-Dialog).
  if (a && a.ziel && a.ziel.demo) {
    if (!data) vorschauDepotErzeugen();
    weiter();                                  // setzt _letzterAnlass, betritt App, kehrt zurück (Demo: nur umsehen)
    return;
  }
  if (!data) {
    flowDepotAnlegen(weiter);
  } else {
    weiter();
  }
}

/* ── A61 — zweiter Einstieg, Achse „Bestand" (ARBEITSLISTE A61, Produktentscheidung, 29.07. — keine eigene ADR) ──
   Zwei Einstiege, nach Achse getrennt: „Was bringt Sie heute hierher?" (Anlass, obige Kacheln)
   bleibt unverändert. „Was möchten Sie hinterlegen?" ist NEU — die zwanzig Zustands- und
   Ausstattungslagen aus BAUSTEINE, die bisher NUR über die Sektoren erreichbar waren (A61-Messung:
   nirgends ein eigener Einstieg). Die drei Ereignis-Lagen (`sorte:'ereignis'`) bleiben bei den
   Kacheln — hier ausdrücklich NICHT gedoppelt, sonst zwei Wege zum selben Ziel ohne Unterschied.
   KEIN Filter der Zustände über die Ausstattungen: beide Gruppen stehen nebeneinander, reine
   Anzeige-Gliederung, keine Logik zwischen ihnen (bindende Vorgabe der Zeile). */
// Umgezogen 04.08.2026 (wBestand_Entfernen_Ansicht_Umziehen) von der Welcome-
// Overlay-Sicht (#overlay-inhalt) ins Depot (#content) — gleiches Muster wie
// renderSubDepotKonzept: Nachschlagsicht unter FINDEN, kein Filter zwischen den Gruppen,
// keine eigene Rueckweg-Tür mehr (die Sidebar-Navigation trägt das jetzt).
// K2 (K1/K2/K6, 09.08.2026) — reine Prüfung, wiederverwendet dieselbe
// lebenslageFelder()-Auflösung wie lebenslageAlsBlatt (kein zweiter Parser): trägt einer der
// deklarierten Baustein-Felder bereits einen Wert? Meldet nur, ändert nichts.
function _bausteinHatEintraege(lageId) {
  const erg = lebenslageFelder(lageId);
  if (!erg) return false;
  for (const f of erg.felder) {
    if (f.fehlt || !f.def) continue;
    const sektorDaten = (data && data.sektoren && data.sektoren[f.sektorId]) || {};
    if (feldEingetragen(f.def, feldRohwert(f.sektorId, f.feldId, sektorDaten))) return true;   // M1 Zug 5/Zug 1
  }
  return false;
}
// Titel und Inhalt von „Was hier hineingehört“: die Frage und die Lebenslagen der Achse „Bestand“, gruppiert.
// Seit 30.10.2026 der Inhalt des Dialogs aus „Meine Dokumente“, vorher eine eigene Sicht.
// Liefert Titel und Inhalt des Dialogs flowBestandDialog; zeichnet selbst keine Sicht (darum kein render…-Name).
/* Befund BESTAND-AUSWAHL-PRO-LEER (HOCH, 04.11.2026): Pro bekommt den Lebenslagen-Katalog nicht; der Dialog zeigte dort nur die
   Frage, ohne eine Gruppe — der Weg brach ab. Die Gruppen stehen darum hier EINMAL, und der Link in „Meine Dokumente“ erscheint
   nur, wenn mindestens eine davon Lagen hat (bestandsAuswahlHatLagen). */
const BESTAND_GRUPPEN_SORTEN = Object.freeze(['zustand', 'ausstattung']);
function bestandsAuswahlHatLagen() {
  return BAUSTEINE.some(b => BESTAND_GRUPPEN_SORTEN.includes(b.sorte));
}
function bestandsAuswahlInhalt() {
  const esc = escapeHTML;
  const gruppen = [
    { sorte: BESTAND_GRUPPEN_SORTEN[0], titel: STRINGS.bestandZustaende },
    { sorte: BESTAND_GRUPPEN_SORTEN[1], titel: STRINGS.bestandAusstattung },
  ];
  // Die Frage steht vorn, alles danach wird angehängt: kein fertiges HTML neben einem Literal (Textknoten-Wächter).
  let html = textElement('p', 'class="sektor-intro"', STRINGS.bestandFrage);
  for (const g of gruppen) {
    const lagen = BAUSTEINE.filter(b => b.sorte === g.sorte);
    if (!lagen.length) continue;
    html += '<div class="klasse-titel">' + esc(g.titel) + '</div><div class="lage-grid">';
    for (const b of lagen) {
      // K2: "Was hier hineingehört" liest jetzt data — ein Baustein mit mindestens einem
      // eingetragenen Feld trägt einen dezenten Zusatz-Hinweis, wird aber nicht herausgefiltert
      // (Auftrags-Grenze: reine Darstellung, keine Filterung).
      const erfasst = data && _bausteinHatEintraege(b.id);
      html += '<button class="anlass" data-lage="' + esc(b.id) + '"><span class="lage-eintrag-text">' +
        '<span class="lage-name">' + esc(b.name) + '</span>' +
        (erfasst ? textElement('span', 'class="lage-erfasst-marker"', STRINGS.bestandBereitsBegonnen) : '') +
        (b.unterlagen ? '<span class="lage-unterlagen">' + esc(b.unterlagen) + '</span>' : '') +
        '</span></button>';
    }
    html += '</div>';
  }
  return { titel: STRINGS.navBestand, html };
}
/* Befund UX-DOKUMENT-ABLEGEN (30.10.2026): „Was hier hineingehört“ aus „Meine Dokumente“ öffnet als Dialog mit „Schließen“;
   bisher wechselte es in eine eigene Sicht ohne Rückweg; die Sicht ist entfallen. Eine gewählte Lebenslage schließt den Dialog und öffnet sie. */
function flowBestandDialog() {
  if (!bestandsAuswahlHatLagen()) return;   // BESTAND-AUSWAHL-PRO-LEER: nie ein Dialog ohne Auswahl
  const inhalt = bestandsAuswahlInhalt();
  const zu = ui.modal({
    titel: inhalt.titel,
    koerperHTML: inhalt.html,
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => s(), ohneAbbrechen: true,
  });
  const box = document.getElementById('modal-inhalt');
  if (box && box.querySelectorAll) box.querySelectorAll('[data-lage]').forEach(b => { b.onclick = () => { zu(); waehleLage(b.getAttribute('data-lage')); }; });
}

// Eine Lebenslage der Achse „Bestand" gewählt. Braucht wie waehleAnlass ein offenes Depot;
// KEIN `_letzterAnlass`-Eintrag — das ist die Spur der ANDEREN Achse (Anlass), und die beiden
// Achsen bleiben getrennt gezählt, dieselbe Trennung wie bei der Anzeige selbst.
function waehleLage(lageId) {
  if (!BAUSTEIN_BY_ID[lageId]) return;
  const weiter = () => { betreteApp(); oeffneLebenslage(lageId); };
  if (!data) {
    flowDepotAnlegen(weiter);
  } else {
    weiter();
  }
}

// Kontextabhängige Beschriftung des EINEN Anlege-/Sichern-Dialogs: aus der Vorschau heraus
// (data._vorschau noch gesetzt) trägt er den Sichern-Ton, beim echten Erst-Anlegen den Anlege-Ton.
// Eine imVorschau()-Weiche zur Aufrufzeit — kein Eingriff bei den Aufrufern.
// Setup-first (Erstnutzer): die alte Vorschau→„Sichern"-Weiche entfällt — in der Vorschau gibt es nichts
// zu sichern (kein Eintrag vor dem Akteur). Der Anlege-Dialog heißt IMMER „Depot anlegen" / „Anlegen".
function anlegenDialogTitel() { return STRINGS.modalAnlegenTitel; }
function anlegenPrimaerLabel() { return STRINGS.btnAnlegen; }
// U2-ADR-244 — der Hinweis unter dem Anlege-Formular, fähigkeitsabhängig statt browserabhängig.
// Läuft der interne Weg gar nicht (file://, kaputtes IndexedDB), bleibt der alte Datei-Ziel-
// Hinweis gültig — das Anlegen braucht dann tatsächlich weiterhin eine Datei (s.
// _depotAusPasswortFinalisieren). Sonst eine von zwei Fassungen, je nach erhoehtesVerlustRisiko()
// (dieselbe Fähigkeitsprüfung wie die Eviction-Härtung: FSA-Fähigkeit/Standalone-App/persist()).
function anlegenSpeicherHinweis() { return speicherSatz('anlegen'); }

/* Das Speichermodell, eine Quelle für jede Aussage darüber (U2-ADR-474, Befund B-01 der heuristischen Evaluation vom 02.10.2026).
   Vier Stellen sagten Verschiedenes: Schnellstart 4 „speichert sich von selbst", Schnellstart 5 „Sichern Sie die Datei", das Bereichsende „gesichert erst,
   wenn Sie gesichert haben", die Hilfe ein drittes. Schnellstart 5 und das Bereichsende waren der Stand vor U2-ADR-237. Das Modell selbst:
     interner Modus (internerSpeicherModus()): jede Änderung schreibt still in die Ablage dieses Browsers auf diesem Gerät; die Sicherungskopie als Datei
       ist ein eigener, seltener Vorgang („Sicherungskopie erstellen", Menü „Mein Depot" und Einstellungen → „Sichern & Wiederherstellen").
     Datei-Modus (die Funktionsprobe scheiterte): nichts speichert sich selbst; die Datei ist das Depot.
   Jede Stelle, die über das Speichern spricht, holt ihren Satz hier — nicht als STRINGS.<schlüssel> direkt. tests/speichermodell-ein-wortlaut.test.js hält
   das für beide Modi und lässt keinen Satz mit einer Speicher-Zusage außerhalb dieser Tabelle zu. `modus` ('intern'/'datei') nur für Proben. */
// Ein Schlüssel für beide Modi (die Hilfe beschreibt beide Fälle in einem Text; die Pille zeigt in beiden denselben Satz).
const _speicherSatzBeide = (k) => Object.freeze({ intern: k, datei: k });
const _speicherSatzHilfe = (teil) => _speicherSatzBeide(_HELP_TOPICS.storage ? 'hilfe:' + _HELP_TOPICS.storage + '.' + teil : '');   // a text of the help topic about saving
const SPEICHERMODELL_SAETZE = Object.freeze({
  schnellstartEintragen: Object.freeze({ intern: 'schnellstartSchritt4', datei: 'schnellstartSchritt4Datei' }),
  schnellstartSichern:   Object.freeze({ intern: 'schnellstartSchritt5', datei: 'schnellstartSchritt5Datei' }),
  bereichsende:          Object.freeze({ intern: 'pausenErlaubnis',      datei: 'pausenErlaubnisDatei' }),
  assistentPause:        Object.freeze({ intern: 'wizPauseHinweis',      datei: 'wizPauseHinweisDatei' }),
  anlegen:               Object.freeze({ intern: 'anlegenSpeicherHinweisRuhig', internRisiko: 'anlegenSpeicherHinweisRisiko', datei: 'anlegenDateizielHinweis' }),
  // Die Hilfe beschreibt beide Fälle in einem Text (Abschnitt 2 nennt den Datei-Modus), darum je Modus derselbe Schlüssel.
  hilfeEinleitung:       _speicherSatzHilfe('einleitung'),
  hilfeKopie:            _speicherSatzHilfe('abschnitt0'),
  hilfeWarum:            _speicherSatzHilfe('abschnitt1'),
  hilfeAusweichfall:     _speicherSatzHilfe('abschnitt2'),
  fehlschlagWiederholt:  _speicherSatzBeide('saveStatusFehlgeschlagenWiederholt'),
});
// Der eine Handgriff, auf den die Sätze zeigen ({beschriftung:sicherungskopieMenuepunkt}), und die Funktion dahinter.
const SPEICHERMODELL_HANDGRIFF = 'sicherungskopieMenuepunkt';
function speicherModellSicht(modus) {
  const intern = (modus === 'intern') ? true : (modus === 'datei') ? false : internerSpeicherModus();
  const risiko = intern && modus === undefined ? erhoehtesVerlustRisiko() : false;
  const saetze = {};
  for (const stelle of Object.keys(SPEICHERMODELL_SAETZE)) {
    const s = _eigenerWert(SPEICHERMODELL_SAETZE, stelle);
    saetze[stelle] = !intern ? s.datei : (risiko && s.internRisiko) ? s.internRisiko : s.intern;
  }
  return { automatisch: intern, ort: intern ? 'geraet' : 'datei', handgriff: SPEICHERMODELL_HANDGRIFF, saetze };
}
function speicherSatz(stelle, modus) {
  const schluessel = speicherModellSicht(modus).saetze[stelle];
  if (!schluessel) throw new Error('speichermodell-stelle-unbekannt:' + stelle);
  return schluessel.indexOf(':') >= 0 ? textLesen(schluessel) : STRINGS[schluessel];
}

// Zug 1 (Auftrag „Depot ist Datei", 08.08.2026) — Signal-Fehler für den `onFertig`-Wurf, wenn das
// Dateiziel abgebrochen wurde. `_depotIdentitaetUndPasswortAbfragen`s onPrimaer unterscheidet
// daran den ruhigen Abbruch-Wortlaut vom generischen Fehler-Wortlaut.
function _anlegenAbgebrochenFehler() {
  const e = _kennungsFehler('anlegen-abgebrochen');
  e.vdAnlegenAbgebrochen = true;
  return e;
}

// Gemeinsamer Abschluss von „Passwort setzen" (Anlege-Dialog UND Passwort-Setzungs-Modal,
// Strang 2 / Commit E): KRITISCH — vor depotAnlegen() (das `data = leeresDepot()` setzt und
// damit alle Vorschau-Eingaben überschriebe) eine lokale Referenz auf das Vorschau-`data`
// festhalten und die Inhalte NACH depotAnlegen verlustfrei übernehmen. So bleibt nach der
// Passwort-Setzung KEIN leeres Depot zurück. Gibt zurück, ob Vorschau-Inhalte übernommen wurden.
// Wirft bei Krypto-Fehler (Aufrufer fängt + zeigt eine Meldung). EINE Quelle — nicht doppeln.
async function _depotAusPasswortFinalisieren(pw, name, vorname, nachname, bereichssatz) {
  _bereichsKatalogPflicht();   // before the file dialog: an incomplete application never touches a chosen file
  const altVorschau = imVorschau() ? data : null;   // Referenz VOR dem Überschreiben sichern
  // U2-ADR-244 — das Dateiziel VOR depotAnlegen() holen ist nur noch nötig, wenn der interne Weg
  // gar nicht zur Verfügung steht (file://, kaputtes IndexedDB): dann bleibt „keine Datei, kein
  // Depot" die einzig ehrliche Wahl, es gibt keine andere Senke. Im Regelfall (internerSpeicherModus()
  // true — jedes echte Gerät: gehostet, IndexedDB vorhanden) entfällt der Zwang ganz; das Depot
  // entsteht aus Name + Passwort, die Datei wird eine spätere, bewusste Handlung (s. U2-ADR-237).
  let dateiziel = null;
  if (!internerSpeicherModus()) {
    dateiziel = await _dateizielFuerAnlegenSichern();
    if (!dateiziel) return null;   // Abbruch durchreichen — NICHT `false` (das heißt „kein Vorschau-Inhalt")
  }
  await depotAnlegen(pw, bereichssatz ? { bereichssatz } : undefined);   // setzt sessionHkdfKey + data = leeresDepot()
  // depotAnlegen() ruft dateiBindungZuruecksetzen() und nullt _dateiHandle/_dateiName — ein schon
  // gewähltes Ziel (Fallback-Zweig) jetzt erneut setzen, NACH dem Reset.
  if (dateiziel) {
    if (dateiziel.art === 'fsa') {
      _dateiHandle = dateiziel.handle; _dateiName = (dateiziel.handle && dateiziel.handle.name) || _dateiName;
      setTimeout(() => { _ablageortMerkenAnbieten(dateiziel.handle); }, 0);   // U2-ADR-031 Nachtrag: das erste Ziel dieses Depots
    }
    else { _dateiName = dateiziel.dateiName; }
  }
  // VORSCHAU-UEBERNAHME-INHABERIN (31.10.2026, HOCH): die Vorschau-Inhalte kommen ZUERST ins frische Depot. Danach erst Akteur
  // und Namen — vorher ersetzte die Übernahme `sektoren`, `menschen` und `urheberschaft` als Ganzes und nahm den Namen aus dem
  // Dialog und die Inhaberin aus dem Register mit; inhaberPersonId und der Sitzungs-Akteur zeigten ins Leere. So steht auch die
  // Vorschau im ersten gesicherten Stand. Probe: tests/vorschau-uebernahme-inhaberin.test.js.
  let vorschauUebernommen = false;
  if (altVorschau) {
    vorschauUebernommen = vorschauHatDaten(altVorschau);
    if (vorschauUebernommen) vorschauDatenUebernehmen(altVorschau);   // Eingaben ins frische Depot
  }
  // Selbst-erklärter Akteur (U2-ADR-005) UND die Namensfelder (falls der Anlege-Dialog sie abfragt)
  // VOR dem ersten Schreiben, nicht danach — „Das Datei-Signal" (10.08.2026): Stück 12
  // wollte „die Datei steht am Anfang", nicht „die Datei bleibt hinter dem Anfangszustand zurück".
  // U2-ADR-244: „die Datei" ist hier der interne Stand im Regelfall — dieselbe Anforderung, andere
  // Senke. Beide (Akteur/Namen) gehören zur selben, bereits bestätigten Anlege-Geste (ein Modal,
  // ein Absenden) — das schützt nicht das, wovor Stück 12 schützt (Dateneingabe ohne gesicherten
  // Stand zwischen zwei Nutzer-Interaktionen); hier liegt zwischen Schreiben und Namenssetzen keine.
  // Name kann leer sein (Passwort-Modal ohne Namensfeld) — personSicherstellen('') ist erlaubt, der
  // Name lässt sich später im Bereich Identität ergänzen.
  const akteur = akteurSelbstErklaeren(name || '');
  // Inhaber-Person explizit merken (eindeutige Quelle für den Wiedereintritts-Akteur, kein Raten/Dublette).
  if (akteur && akteur.personId) data.inhaberPersonId = akteur.personId;
  if (vorname) { try { sektorFeldSetzen(_BEREICH_ORTE.person, _BEREICH_ORTE.vorname, vorname); } catch (_) {} }
  if (nachname) { try { sektorFeldSetzen(_BEREICH_ORTE.person, _BEREICH_ORTE.nachname, nachname); } catch (_) {} }
  // Leeres (bis auf Akteur/Namen), aber echtes verschlüsseltes Depot sofort schreiben — der
  // gesicherte Stand existiert, bevor die Bürgerin auch nur einen Bereich zu sehen bekommt.
  // Scheitert der Schreibversuch NACH erteiltem Einverständnis (nicht der Abbruch von oben), bleibt
  // das bestehende Fehlschlags-Signal der einzig ehrliche Weg — dieselbe Regel wie an jeder anderen
  // Schreibstelle (Auftrag „Erfolg ohne Wirkung", 08.08.2026). U2-ADR-244: im Regelfall (kein
  // dateiziel) still intern (depotInternSichern, keine Konflikt-Dialoge — ein frisch angelegtes
  // Depot kann keinen bestehenden Stand überschreiben); im Fallback-Zweig unverändert die Datei,
  // MIT istAnlegen:true (U2-ADR-222: dieser eine Schreibversuch zählt dort nicht als bestätigter
  // Sicherungsstand, s. Begründung an depotHerunterladen()).
  try {
    if (dateiziel) await depotHerunterladen({ istAnlegen: true });
    else await depotInternSichern({ still: true });
  } catch (e) { markiereSpeichernFehlgeschlagen(e); }
  return vorschauUebernommen;
}

/* Vorschlag oder Häkchen neben einem Eingabefeld (WCAG 2.5.2, 19.12.2026): Das Drücken hält nur den Fokus im Feld (sonst liefe dessen
   blur vor der Auswahl), ausgeführt wird beim Loslassen auf demselben Element. Wer vorher wegzieht, löst nichts aus. */
function beimLoslassenAusfuehren(el, tun) {
  el.onmousedown = (ev) => { try { ev.preventDefault(); } catch (_) {} };
  el.onclick = () => tun();
}

/* FELD-FEHLER-NICHT-ZUGEORDNET (Barrierefreiheits-Audit 06.09.2026, Befund 3; WCAG 3.3.1 und 4.1.2, Stufe A): die Klasse
   feld-fehler entsteht nur in diesen Helfern. Wer ein Feld als fehlerhaft markiert, setzt zugleich aria-invalid="true" und
   aria-describedby auf einen sichtbaren Fehlertext; Lösen nimmt alle drei zurück. role="alert" an der Meldung sagt sie an,
   ersetzt aber aria-invalid nicht. Die Meldung: ein vorhandenes Element (`opt.meldung`, die Dialoge), ein neues in einem
   Behälter (`opt.in`) oder ein neues direkt nach dem Feld. Wächter: tests/feld-fehler-gemeinsamer-helfer.test.js,
   tests/e2e/feld-fehler-zugeordnet.spec.js. */
let _feldFehlerZaehler = 0;
function _feldFehlerVerweis(feld, id, an) {
  const ids = (String(feld.getAttribute('aria-describedby') || '').match(/\S+/g) || []).filter((x) => x !== id);
  if (an) ids.push(id);
  if (ids.length) feld.setAttribute('aria-describedby', ids.join(' ')); else feld.removeAttribute('aria-describedby');
}
function feldFehlerSetzen(feld, text, opt) {
  if (!feld || !feld.setAttribute) return null;
  const o = opt || {};
  const vorhId = feld.getAttribute('data-feld-fehler-meldung');
  let m = o.meldung || (vorhId && document.getElementById(vorhId)) || null;
  if (!m) {
    m = document.createElement('p');
    m.className = 'feld-fehler';
    m.setAttribute('role', 'alert');
    m.setAttribute('data-feld-fehler-eigen', '1');
    if (o.in) o.in.appendChild(m);
    else ((feld.closest && feld.closest('.feld-wert')) || feld).insertAdjacentElement('afterend', m);
  }
  if (!m.id) m.id = 'ff-' + (++_feldFehlerZaehler);
  if (text != null) m.textContent = text;
  m.hidden = false;
  feld.setAttribute('data-feld-fehler-meldung', m.id);
  for (const z of _feldSichtbareTeile(feld)) {
    if (z.classList) z.classList.add('feld-fehler');
    z.setAttribute('aria-invalid', 'true');
    _feldFehlerVerweis(z, m.id, true);
  }
  return m;
}
function feldFehlerLoesen(feld) {
  if (!feld || !feld.setAttribute) return;
  const id = feld.getAttribute('data-feld-fehler-meldung');
  const m = id ? document.getElementById(id) : null;
  feld.removeAttribute('data-feld-fehler-meldung');
  for (const z of _feldSichtbareTeile(feld)) {
    if (z.classList) z.classList.remove('feld-fehler');
    z.removeAttribute('aria-invalid');
    if (id) _feldFehlerVerweis(z, id, false);
  }
  if (!id) return;
  if (!m) return;
  if (m.getAttribute('data-feld-fehler-eigen') === '1') { if (m.remove) m.remove(); }
  else if (!document.querySelector('[data-feld-fehler-meldung="' + id + '"]')) { m.hidden = true; m.textContent = ''; }
}
/* Dasselbe für Oberflächen, die als HTML-Text entstehen (Wizard): die Meldung mit id und das Eingabe-HTML mit aria-invalid und
   Verweis. `eingabeHTML` ist das HTML des Felds; zurück kommen beide Teile. */
function feldFehlerMeldungHTML(eingabeHTML, text) {
  const id = 'ff-' + (++_feldFehlerZaehler);
  return {
    eingabe: _eingabenBeschreiben(eingabeHTML, id, true),
    meldung: '<p class="feld-fehler" role="alert" id="' + escapeAttr(id) + '">' + escapeHTML(text) + '</p>',
  };
}

/* D48/D49 (2026-06-10): GETEILTE Inline-Feldvalidierung für die Modal-Eingaben (Anker- und
   Sub-Anlegen _depotIdentitaetUndPasswortAbfragen, Passwort-Wechsel). EINE Quelle,
   kein Duplikat. Meldung INLINE unter dem Feld (nicht im Modal-Fuß, den die iOS-Tastatur
   verdeckt), Feld rot (bestehendes --error-Token), scrollIntoView bei offener Tastatur. */
function modalFeldFehlerZeigen(feldId, fehlerId, text, scrollHin) {
  const feld = document.getElementById(feldId);
  const inl = document.getElementById(fehlerId);
  if (feld) feldFehlerSetzen(feld, text, inl ? { meldung: inl } : undefined);
  else if (inl) { inl.textContent = text; inl.hidden = false; }
  if (scrollHin && feld && feld.scrollIntoView) { try { feld.scrollIntoView({ block: 'center' }); } catch (_) {} }
}
function modalFeldFehlerLoeschen(feldId, fehlerId) {
  const feld = document.getElementById(feldId);
  const inl = document.getElementById(fehlerId);
  if (feld) feldFehlerLoesen(feld);
  if (inl) { inl.hidden = true; inl.textContent = ''; }
}
// Passwort == Bestätigung inline prüfen (beide Felder markiert, Meldung unter Feld 2). Liefert
// true bei Ungleichheit (beide befüllt). GLEICHE Logik + Meldungs-Form für Anker- und Sub-Modal.
/* Die Meldung zur Probe: beim Wörter-Vorschlag spricht sie von den Wörtern (welches abweicht, nur die Schreibung, oder dass sie
   nicht zu den angezeigten passen), sonst vom Passwort. */
function pwProbeMeldung(soll, eingabe) {
  if (!_pwIstVorschlagForm(soll)) return STRINGS.pwSetzenUngleich;
  const p = pwProbeVergleich(soll, eingabe);
  if (p.art === 'wort') return STRINGS.pwProbeWortWeichtAb.replace('{n}', String(p.wort + 1));
  // Anlegen: Schreibweise (24.11.2026): sind gar keine sechs Listenwörter zu erkennen, sagt die Meldung das, statt „passen nicht“.
  return pwWoerterKanon(eingabe) === null ? STRINGS.pwProbeKeineWoerter : STRINGS.pwProbeWoerterUngleich;
}
/* ANLEGEN-OHNE-PASSWORTBESTAETIGUNG (HOCH, 08.11.2026): beim Absenden zählt ein leeres Bestätigungsfeld als Fehler —
   sonst entstand ein Depot mit einem Passwort, das die Person nie abgetippt hatte. Nur beim Verlassen des Felds (blur,
   `o.leerStill`) bleibt ein noch leeres Feld still. Die Probe trägt den Namen des Befunds. */
function modalPwMismatch(pw1Id, pw2Id, fehlerId, scrollHin, o) {
  const f1 = document.getElementById(pw1Id);
  const f2 = document.getElementById(pw2Id);
  const inl = document.getElementById(fehlerId);
  if (!f1 || !f2 || !inl) return false;
  const leer = f2.value.length === 0;
  // PASSWORT-TRENNZEICHEN: beim Vorschlag zählt die Probe wie pwProbeVergleich (Trenner und Schreibung frei), sonst zeichengenau.
  const ungleich = f1.value.length > 0 && (leer ? !(o && o.leerStill) : pwProbeVergleich(f1.value, f2.value).art !== 'gleich');
  if (ungleich) {
    feldFehlerSetzen(f2, pwProbeMeldung(f1.value, f2.value), { meldung: inl });
    feldFehlerSetzen(f1, null, { meldung: inl });
  } else {
    feldFehlerLoesen(f1);
    feldFehlerLoesen(f2);
    inl.textContent = '';
    inl.hidden = true;
  }
  if (ungleich && scrollHin && f2.scrollIntoView) { try { f2.scrollIntoView({ block: 'center' }); } catch (_) {} }
  return ungleich;
}
// Fokus bringt das Feld in den sichtbaren Bereich (Telefon, 390 px: die Bildschirmtastatur schiebt „Passwort bestätigen“ unter den
// Rand; Befund Browserlauf 13.10.2026). Nur wenn das Feld nicht ganz sichtbar ist, damit der Schirm am Rechner nicht springt.
// Zwei Versuche, weil die Tastatur erst nach dem Fokus einfährt und die sichtbare Höhe (visualViewport) sich dann ändert.
function feldFokusInSichtVerdrahten(feld) {
  if (!feld || !feld.addEventListener) return;
  const sichtbarHoehe = () => (typeof window !== 'undefined' && window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
  const inSicht = () => {
    if (!feld.getBoundingClientRect) return true;
    const r = feld.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= sichtbarHoehe();
  };
  const holen = () => {
    if (inSicht()) return;
    try { feld.scrollIntoView({ block: 'center' }); } catch (_) { try { feld.scrollIntoView(); } catch (__) {} }
  };
  feld.addEventListener('focus', () => { setTimeout(holen, 120); setTimeout(holen, 400); });
}
// Verdrahtet das Bestätigungs-Passwortfeld: Live-Mismatch NACH blur (nicht pro Tastendruck);
// beim Korrigieren (input) löst sich die Markierung, sobald gleich. Für beide Modale identisch.
function modalPwFelderVerdrahten(pw1Id, pw2Id, fehlerId, o) {
  const f1 = document.getElementById(pw1Id);
  const f2 = document.getElementById(pw2Id);
  feldFokusInSichtVerdrahten(f1);
  feldFokusInSichtVerdrahten(f2);
  const loesen = () => {
    if (f1 && f2 && f1.value === f2.value) {
      modalFeldFehlerLoeschen(pw2Id, fehlerId);
      feldFehlerLoesen(f1);
    }
  };
  if (f2 && f2.addEventListener) {
    if (!(o && o.ohneBlur)) f2.addEventListener('blur', () => modalPwMismatch(pw1Id, pw2Id, fehlerId, false, { leerStill: true }));   // beim Verlassen nicht rollen: der Klick, der das Feld verlässt, träfe sonst daneben
    f2.addEventListener('input', loesen);
  }
  if (f1 && f1.addEventListener) f1.addEventListener('input', loesen);
}

/* ── Passphrase-Stärke (Krypto-Gutachten-Befund 1.7) ──────────────────────────
   Heuristische, rein hinweisende Einschätzung — KEINE externe Bibliothek, kein Netz.
   Bewertet Länge + Zeichenklassen-Vielfalt und prüft gegen eine eingebettete Liste der
   verbreitetsten DE/EN-Passwörter. Zwei harte Untergrenzen drücken IMMER auf „schwach":
   unter der Mindestlänge (PW_MIN_EIGEN) und ein in der Blockliste/Trivialmuster bekanntes Passwort —
   der Balken belohnt so etwas nie. Die Funktion blockiert nichts; die Mindestlänge bleibt
   die getrennte, harte Schranke (pwGrundFehler). Setzen/Empfehlen ist B2-Produktentscheidung. */
// The words come from the module `common-passwords`, in lower case; runs of digits are caught by the rules below.
const PW_BLOCKLISTE = inhaltAusModul('common-passwords', 'liste');
/* Mindestlänge des EIGENEN Passworts (08.10.2026, Entscheidung Geschäftsführung): 12 Zeichen, nur beim Setzen
   und Ändern (pwGrundFehler). Das Öffnen prüft keine Länge — ein Depot mit kürzerem Passwort aus einer früheren
   Fassung öffnet weiter (tests/passwort-min12.test.js). Dieselbe Untergrenze gilt für das Fach-Passwort (ein
   Schlüssel in der eigenen Datei); Empfänger-Passwörter für Datei und QR: EMPFAENGER_PW_MIN. */
const PW_MIN_EIGEN = 12;
// Reine Einschätzung — gibt { stufe: 'schwach'|'mittel'|'stark', bekannt:boolean } zurück.
function passwortStaerke(pw) {
  pw = String(pw == null ? '' : pw);
  if (!pw) return { stufe: 'schwach', bekannt: false };
  if (_pwIstVorschlagForm(pw)) return { stufe: 'stark', bekannt: false };   // U2-ADR-463: sechs Listenwörter
  const klein = pw.toLowerCase();
  const bekannt = PW_BLOCKLISTE.indexOf(klein) !== -1   // verbreitetes Passwort
    || /^[0-9]+$/.test(pw)                              // reine Ziffernfolge (z. B. 12345678)
    || /^(.)\1+$/.test(pw);                             // ein einziges Zeichen wiederholt
  // Zeichenarten nach Unicode, für jede Schrift gleich: Kleinbuchstabe, Großbuchstabe, Ziffer, alles Übrige. NFC davor, damit ein zerlegter
  // Akzent als sein Buchstabe zählt und nicht als eigenes Zeichen.
  const zeichen = pw.normalize('NFC');
  let klassen = 0;
  if (/\p{Ll}/u.test(zeichen)) klassen++;
  if (/\p{Lu}/u.test(zeichen)) klassen++;
  if (/[0-9]/.test(zeichen)) klassen++;
  if (/[^\p{Ll}\p{Lu}0-9]/u.test(zeichen)) klassen++;
  // Harte Untergrenzen: zu kurz ODER bekannt → immer schwach (der Balken belohnt das nie).
  if (pw.length < PW_MIN_EIGEN || bekannt) return { stufe: 'schwach', bekannt };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (klassen >= 2) score++;
  if (klassen >= 3) score++;
  /* „stark“ nur, wo es offline trägt (18.10.2026, Entscheidung „Passwortregeln offline nach BSI“): eine Datei wird ohne
     Fehlversuchs-Sperre geraten, also zählt allein die Entropie mit PBKDF2 600 000. Das sind der Wortvorschlag (oben) oder
     ein eigenes Passwort ab 16 Zeichen mit mindestens drei Zeichenarten — score 5 verlangt genau beides (drei Punkte nur mit
     16+ Zeichen, zwei nur mit 3+ Arten). 12 bis 15 Zeichen bleiben „mittel“, wie viele Arten sie auch mischen. Probe:
     tests/passwort-nfc-klasse.test.js „[Passwort·Stärke offline]“. */
  let stufe = 'schwach';
  if (score >= 5 && PW_BLOCKLISTE.length) stufe = 'stark';   // without the list nobody can say that the password is not a common one
  else if (score >= 3) stufe = 'mittel';
  return { stufe, bekannt: false };
}
/* BSI-Hinweis (18.10.2026): Umlaute, ß und € meiden, weil Tastatur und Kodierung von Gerät zu Gerät wechseln. Die Anzeige nennt
   ihn, sobald das Passwort ein Zeichen außerhalb des druckbaren ASCII trägt; sie sperrt nichts. Der Wortvorschlag trägt nur
   ASCII und löst ihn darum nie aus. */
function pwHatWechselndeZeichen(pw) {
  return /[^\x20-\x7E]/.test(String(pw == null ? '' : pw));
}
// Harte Grund-Schranke fürs Setzen und Ändern des EIGENEN Passworts — GETRENNT von der Stärke-Anzeige, damit
// die hinweisende Rückmeldung die Pflichtprüfung nie ersetzt. Liefert einen STRINGS-Schlüssel
// oder null. Beide Passwort-Modale rufen sie (kein Duplikat der Schranke).
function pwGrundFehler(pw) {
  if (!pw) return 'pwSetzenLeer';
  if (String(pw).length < PW_MIN_EIGEN) return 'pwMinFehler';
  return null;
}
/* Weitergabe-Passwörter (14.12.2026, Entscheidung Geschäftsführung „schwache Passwörter für Fächer und Weitergaben ablehnen“,
   Kryptogutachten K-05): Fach, Empfänger-Datei und QR-Weitergabe werden offline geraten, ohne Fehlversuchs-Sperre, und das
   schwächste Passwort öffnet seinen Ausschnitt. Beim Setzen gilt darum nur „stark“ nach passwortStaerke (Regel vom 18.10.2026):
   der Wortvorschlag oder mindestens 16 Zeichen mit drei Zeichenarten. Liefert 'kurz', 'schwach' oder null. Das Öffnen prüft
   nichts; ein bestehendes Fach und eine bestehende Datei öffnen weiter. Das eigene Passwort bleibt bei pwGrundFehler.
   Die Antwort an eine Institution ist ein anderer Fall: deren Einmalpasswort legt die Stelle fest (EINMALPASSWORT_MIN_ZEICHEN).
   Probe: tests/passwort-weitergabe-stark.test.js. */
function pwWeitergabeFehler(pw) {
  pw = String(pw == null ? '' : pw);
  if (pw.length < EMPFAENGER_PW_MIN) return 'kurz';
  return passwortStaerke(pw).stufe === 'stark' ? null : 'schwach';
}
// DOM-Verdrahtung: spiegelt die Stärke live unter dem Passwort-Feld (aria-live=polite).
// Rein hinweisend, blockiert nichts.
function pwStaerkeAnzeigeVerdrahten(pwId, anzeigeId) {
  const f = document.getElementById(pwId);
  const a = document.getElementById(anzeigeId);
  if (!f || !a) return;
  const malen = () => {
    const pw = f.value || '';
    // K4 (30.10.2026): beim Vorschlag keine Stärke, er ist immer stark und nie kürzer als PW_MIN_EIGEN.
    if (!pw || _pwIstVorschlagForm(pw)) { a.hidden = true; a.className = 'pw-staerke'; a.innerHTML = ''; return; }
    const s = passwortStaerke(pw);
    const wort = s.stufe === 'stark' ? STRINGS.pwStaerkeStark
      : s.stufe === 'mittel' ? STRINGS.pwStaerkeMittel : STRINGS.pwStaerkeSchwach;
    // Der BSI-Hinweis zu Umlauten (unabhängig von der Stufe) reist im selben Textsatz-Wert wie der Tipp: eine Senke, ein Textknoten.
    // Kein Ratschlag zur Stärke (Nachtrag 26.11.2026, U2-ADR-027): es bleibt die Stufe; Warnungen nur zu verbreiteten Passwörtern und Umlauten.
    const tipp = [s.bekannt ? STRINGS.pwStaerkeBekannt : '',
      pwHatWechselndeZeichen(pw) ? STRINGS.pwStaerkeUmlaute : ''].filter(Boolean).join(' · ');
    a.hidden = false;
    a.className = 'pw-staerke pw-staerke-' + s.stufe;
    a.innerHTML = '<span class="pw-staerke-balken" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="pw-staerke-text">' + escapeHTML(satzMit(STRINGS.pwStaerkeLabel, { stufe: wort })) +
      (tipp ? (' · ' + escapeHTML(tipp)) : '') + '</span>';
  };
  if (f.addEventListener) f.addEventListener('input', malen);
  malen();
}

/* U2-ADR-463 (1) — Passwort-Vorschlag aus sechs zufälligen Wörtern. Ein selbst gewähltes Passwort hält einer
   Kopie der Datei wenig stand (Teil 9 §6a: ≈ 20 Bit, Bonneau 2012); sechs Wörter aus der Liste der Produktsprache
   tragen gut 61 Bit. Die Liste steht im Sprachmodul (`passwortWortliste`, durch Leerzeichen getrennt), nicht im
   Gerüst. Zufall nur aus crypto.getRandomValues, mit Verwerfen statt Modulo, damit jedes Wort gleich wahrscheinlich
   ist. Der Vorschlag geht ins Feld; die Bestätigung tippt man selbst. Wer ein eigenes Passwort tippt, sieht einen
   Hinweis, der nichts sperrt. EIN Baustein für jedes Feld mit autocomplete="new-password" (Wächter:
   tests/passwort-vorschlag.test.js).
   VORBELEGT (07.10.2026): Beim Öffnen steht der Vorschlag schon im Feld und sichtbar darüber; wer selbst tippt,
   holt ihn mit „Passwort vorschlagen“ zurück. Der Vorschlag lebt nur im Feld und in der
   Anzeige, je Öffnen neu; die Bestätigung bleibt leer. Zufall, Liste und Länge unverändert. */
const PW_VORSCHLAG_WOERTER = 6;
// Die Wortliste trennt Wörter einer Liste, keine Namen (U2-ADR-467: Namen werden nie an Leerzeichen zerlegt) — darum benannt.
const PW_WORTLISTE_TRENNER = /\s+/;
function passwortWortliste(text) {
  const roh = String((text || STRINGS.passwortWortliste) || '').trim();
  return roh ? roh.split(PW_WORTLISTE_TRENNER) : [];
}
// Gleich verteilter Index in [0, n): Werte oberhalb des größten Vielfachen von n werden verworfen.
function _pwZufallsIndex(n, fuellen) {
  const grenze = Math.floor(0x100000000 / n) * n;
  const puffer = new Uint32Array(1);
  for (;;) {
    fuellen(puffer);
    if (puffer[0] < grenze) return puffer[0] % n;
  }
}
/* PW-VORSCHLAG-OHNE-DOPPEL (N1, 27.11.2026): kein Wort zweimal im Vorschlag — ein doppeltes Wort liest man als Fehler und
   verzählt sich beim Abschreiben. Ein Vorschlag mit Doppel wird GANZ verworfen und neu gezogen; so bleibt die Wahl gleich
   verteilt über alle Vorschläge aus sechs verschiedenen Wörtern (bei 1251 Wörtern 61,72 statt 61,73 Bit). Die Liste braucht
   darum mindestens sechs Wörter. Öffnen, Kanonform und Ableitung prüfen keine Doppel: ältere Passwörter mit Doppel öffnen weiter. */
function passwortVorschlag(liste, fuellen) {
  liste = liste || passwortWortliste();
  if (new Set(liste).size < PW_VORSCHLAG_WOERTER) return '';
  fuellen = fuellen || ((a) => crypto.getRandomValues(a));
  for (;;) {
    const idx = [];
    for (let i = 0; i < PW_VORSCHLAG_WOERTER; i++) idx.push(_pwZufallsIndex(liste.length, fuellen));
    const woerter = idx.map((i) => liste[i]);
    if (new Set(woerter).size === PW_VORSCHLAG_WOERTER) return woerter.join('-');
  }
}
// Ein Vorschlag erkennt sich an seiner Form: genau sechs Listenwörter mit Bindestrich.
function _pwIstVorschlagForm(pw, liste) {
  const teile = String(pw || '').split('-');
  liste = liste || passwortWortliste();
  return teile.length === PW_VORSCHLAG_WOERTER && teile.every((w) => liste.indexOf(w) !== -1);
}
/* PASSWORT-TRENNZEICHEN (HOCH, 11.11.2026; K9 Variante B): die sechs Wörter öffnen so, wie sie angezeigt sind. Das Raster zeigt sie
   ohne Bindestrich, die Ableitung nimmt die Kanonform (klein, mit Bindestrichen). Diese Funktion ist die EINE Quelle dafür: sechs
   Teile nur aus Buchstaben a–z (beide Wortlisten bestehen nur daraus), getrennt durch Leerraum oder Satzzeichen, in beliebiger
   Schreibung → die Kanonform; sonst null. Mit Trennern hängt sie an keiner Sprache, denn beim Öffnen steht noch nicht fest, in welcher
   Sprache das Depot angelegt wurde. Ohne Trenner (PASSWORT-OHNE-TRENNER, 24.11.2026) zerlegt sie über die Wortliste der Produktsprache
   (`liste`, sonst passwortWortliste()). Sechs a–z-Wörter sind in NFC und NFD gleich: der Rückfall hier und der NFD-Rückfall schließen
   sich aus. */
function pwWoerterKanon(eingabe, liste) {
  const teile = String(eingabe == null ? '' : eingabe).trim().split(/[\s\-_.,;/]+/).filter(Boolean);
  if (teile.length === 1) return _pwWoerterZerlegen(teile[0], liste);   // PASSWORT-OHNE-TRENNER: aneinander getippt
  if (teile.length !== PW_VORSCHLAG_WOERTER || !teile.every((w) => /^[A-Za-z]+$/.test(w))) return null;
  return teile.map((w) => w.toLowerCase()).join('-');
}
/* PASSWORT-OHNE-TRENNER (HOCH, 24.11.2026): die sechs Wörter ohne Trenner („zebrafingerwurm…“). Ohne Trenner hilft nur die Wortliste
   der Produktsprache: zerlegt wird in genau sechs Listenwörter, und nur, wenn es GENAU EINE solche Zerlegung gibt, kommt die Kanonform.
   Jede Liste ist eindeutig zerlegbar (Sardinas-Patterson); das hält der Wächter in tests/passwort-trennzeichen-kanon.test.js für alle
   Sprachmodule fest. Zwei Zerlegungen kommen darum nicht vor; geschähe es doch, gilt die Eingabe nicht als Wörter (null). Ein Depot
   aus einer anderen Sprache öffnet ohne Trenner nicht (die Liste fehlt), mit Trennern weiter wie bisher. */
function _pwWoerterZerlegen(roh, liste) {
  const s = String(roh || '').toLowerCase();
  if (!/^[a-z]+$/.test(s)) return null;
  const woerter = new Set(liste || passwortWortliste());
  if (!woerter.size) return null;
  let laengste = 0;
  for (const w of woerter) if (w.length > laengste) laengste = w.length;
  // wege[i][k]: Zahl der Zerlegungen von s ab i in genau k Wörter, gedeckelt bei 2 (mehr als eine reicht für „nicht eindeutig“).
  const n = s.length, K = PW_VORSCHLAG_WOERTER;
  const wege = Array.from({ length: n + 1 }, () => new Array(K + 1).fill(0));
  wege[n][0] = 1;
  for (let i = n - 1; i >= 0; i--) {
    for (let l = 1; l <= laengste && i + l <= n; l++) {
      if (!woerter.has(s.slice(i, i + l))) continue;
      for (let k = 1; k <= K; k++) wege[i][k] = Math.min(2, wege[i][k] + wege[i + l][k - 1]);
    }
  }
  if (wege[0][K] !== 1) return null;
  const teile = [];
  for (let i = 0, k = K; k > 0; k--) {
    for (let l = 1; l <= laengste && i + l <= n; l++) {
      if (woerter.has(s.slice(i, i + l)) && wege[i + l][k - 1] === 1) { teile.push(s.slice(i, i + l)); i += l; break; }
    }
  }
  return teile.join('-');
}
/* Die Form eines NEUEN Passworts (PW-WECHSEL-GLEICH, 12.11.2026): sechs Wörter mit Trennern, in jeder Schreibung, werden in der
   Kanonform abgeleitet, damit jede spätere Schreibweise öffnet (direkt oder über den Rückfall); alles andere NFC, wie getippt.
   Nur MIT Trennern (05.12.2026): die Zerlegung ohne Trenner hängt an der Wortliste der Produktsprache; ein so abgeleitetes Depot
   öffnete unter einer anderen Sprache nicht mehr. Ohne Trenner bleibt die Eingabe, wie getippt, und öffnet so in jeder Sprache.
   Gilt an jeder Stelle, die ein neues Passwort ableitet: Anlegen, Wechsel, Wiederherstellen mit Code, Sub, Empfängerdatei, Hülle. */
function pwNeuForm(eingabe) {
  const nfc = normalizePassword(eingabe);
  const teile = nfc.trim().split(/[\s\-_.,;/]+/).filter(Boolean);
  return (teile.length > 1 && pwWoerterKanon(nfc)) || nfc;
}
/* Kein neues Passwort aus nichts (07.12.2026): Anlegen, Sub, Öffnen mit dem Code und die Hülle um ein neues Passwort leiten nie
   unter einem fehlenden, leeren oder nur aus Leerraum bestehenden Passwort ab. Vorher brach ein fehlendes in pwNeuForm mit einem
   rohen TypeError ab, ein leeres "" lief durch und versiegelte unter dem leeren Passwort. Wirft mit e.code = code, bevor etwas
   abgeleitet oder ausgepackt wird.
   Probe: tests/sub-depot-passwort-pflicht.test.js. */
function _neuesPasswortPflicht(pw, code) {
  if (typeof pw === 'string' && pw.trim() !== '') return;
  const e = new Error(code); e.code = code; throw e;
}
/* Der Rückfall an jedem Einlass des Depot-Passworts (depotLaden, subDepotEntsiegeln, _passwortProbeMitKanon): scheitert die
   Eingabe, wie getippt, und hat sie eine andere Kanonform, GENAU EIN weiterer Versuch mit ihr. Keine neue Ableitung: ein Depot
   aus einem Vorschlag liegt unter der Kanonform, jedes andere öffnet weiter mit Versuch 1. Eine abgelaufene Fach-Tür passte schon —
   kein weiterer Versuch (U2-ADR-452). Probe: tests/passwort-trennzeichen-kanon.test.js. */
async function _pwKanonRueckfall(nfc, fehler, versuch) {
  const kanon = pwWoerterKanon(nfc);
  if (!kanon || kanon === nfc || (fehler && fehler.code === 'fach-abgelaufen')) throw fehler;
  return versuch(kanon);
}
/* S2 Passwort, technische Vorbereitung (Antworten K1, K9 Variante A, K10 vom 30.10.2026). Die Probe beim Anlegen
   vergleicht die abgetippten Wörter mit dem Vorschlag und sagt, WAS abweicht; den Wortlaut dazu wählt die Oberfläche.
   - 'gleich': genau die Zeichenfolge, die das Depot verschlüsselt.
   - 'wort': sechs Wörter, eines weicht ab; `wort` ist seine Nummer ab 0. Nur beim Vorschlag, denn der steht ohnehin
     auf dem Bildschirm (K10). Ein eigenes Passwort bekommt nie eine Stelle.
   - Seit PASSWORT-TRENNZEICHEN (11.11.2026, K9 Variante B) sind dieselben sechs Wörter mit anderem Trenner oder anderer
     Schreibung 'gleich': das Depot öffnet auch so (pwWoerterKanon, _pwKanonRueckfall). Die frühere Art 'form' gibt es nicht mehr.
   - 'ungleich' / 'leer': sonst. */
function pwProbeVergleich(soll, eingabe, liste) {
  soll = String(soll || '');
  eingabe = String(eingabe || '');
  if (!eingabe) return { art: 'leer', wort: -1 };
  if (eingabe === soll) return { art: 'gleich', wort: -1 };
  if (!_pwIstVorschlagForm(soll, liste)) return { art: 'ungleich', wort: -1 };
  if (pwWoerterKanon(eingabe, liste) === soll) return { art: 'gleich', wort: -1 };
  const sollW = soll.split('-');
  const roh = eingabe.trim().split(/[\s\-_.,;/]+/).filter(Boolean);
  /* PASSWORT-OHNE-TRENNER (24.11.2026): aneinander getippt. Gleich ist es oben schon (Zerlegung über die Liste); sonst steht die
     Soll-Reihe auf dem Bildschirm, also lässt sich das erste abweichende Wort von vorn ablesen. Bleibt nach sechs passenden Wörtern
     ein Rest, ist es 'ungleich'. */
  if (roh.length === 1 && /^[A-Za-z]+$/.test(roh[0])) {
    const s = roh[0].toLowerCase();
    let pos = 0;
    for (let k = 0; k < sollW.length; k++) {
      if (!s.startsWith(sollW[k], pos)) return { art: 'wort', wort: k };
      pos += sollW[k].length;
    }
    return { art: pos === s.length ? 'gleich' : 'ungleich', wort: -1 };
  }
  if (roh.length !== sollW.length) return { art: 'ungleich', wort: -1 };
  const i = roh.findIndex((w, k) => w.toLowerCase() !== sollW[k]);
  return i === -1 ? { art: 'gleich', wort: -1 } : { art: 'wort', wort: i };
}
/* S2 Passwort in zwei Schritten (31.10.2026, Entscheid der Gestaltungsleitung): `o.schlicht` ist die Form des Anlege-Dialogs.
   Zustand A zeigt die Wörter und darunter „Andere Wörter · Vorlesen“ als Textknöpfe; tippt die Person selbst (Zustand B),
   verschwinden sie, und „Wieder sechs Wörter nehmen“ holt A zurück. Kein Erklärsatz und kein Warnkasten am Baustein: der
   Satz zum eigenen Passwort steht in der Hilfe (U2-ADR-463 Nachtrag 31.10.2026). Die übrigen Felder behalten die alte Form. */
function pwVorschlagHTML(feldId, text, o) {
  text = text || ((k) => STRINGS[k]);
  const id = (endung) => ' id="' + escapeAttr(feldId + endung) + '"';
  const knopf = (endung, kennung) => '<button type="button" class="btn btn-sek"' + id(endung) + '>' + escapeHTML(text(kennung)) + '</button>';
  if (o && o.schlicht) {
    // Zielbild 01: die sechs Wörter als nummeriertes Raster (Liste, die Nummer kommt aus der Liste); „Wieder sechs Wörter nehmen“
    // steht als Nebenweg in der Fußleiste des Fensters.
    return '<div class="pw-vorschlag pw-vorschlag-schlicht"' + id('-vorschlag') + '>' +
      '<div class="pw-vorschlag-anzeige"' + id('-vorschlag-anzeige') + ' hidden="">' +
        '<ol class="pw-vorschlag-woerter pw-woerter-raster"' + id('-vorschlag-woerter') + ' aria-live="polite"></ol>' +
        '<p class="pw-vorschlag-aktionen"><button type="button" class="btn-text"' + id('-vorschlag-anderer') + '>' + escapeHTML(text('pwVorschlagAndere')) +
          '</button><span class="pw-trenner" aria-hidden="true">·</span><button type="button" class="btn-text"' + id('-vorschlag-vorlesen') + '>' +
          escapeHTML(text('pwVorschlagVorlesen')) + '</button></p>' +
      '</div>' +
      '</div>';
  }
  return '<div class="pw-vorschlag"' + id('-vorschlag') + '>' +
    knopf('-vorschlag-knopf', 'pwVorschlagKnopf') +
    '<div class="pw-vorschlag-anzeige"' + id('-vorschlag-anzeige') + ' hidden="">' +
      '<p class="pw-vorschlag-woerter"' + id('-vorschlag-woerter') + ' aria-live="polite"></p>' +
      '<p class="einst-hint">' + escapeHTML(text('pwVorschlagErklaerung')) + '</p>' +
      knopf('-vorschlag-anderer', 'pwVorschlagAnderer') + ' ' + knopf('-vorschlag-vorlesen', 'pwVorschlagVorlesen') +
    '</div>' +
    '<div class="modal-warnung pw-eigen-hinweis"' + id('-eigen') + ' role="note" hidden="">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
      '<div>' + escapeHTML(text('pwEigenesHinweis')) + '</div></div>' +
    '</div>';
}
function pwVorschlagVerdrahten(feldId, text, o) {
  text = text || ((k) => STRINGS[k]);
  o = o || {};
  const feld = document.getElementById(feldId);
  const knopf = document.getElementById(feldId + '-vorschlag-knopf');
  if (!feld || !knopf) return;
  const anzeige = document.getElementById(feldId + '-vorschlag-anzeige');
  const woerterEl = document.getElementById(feldId + '-vorschlag-woerter');
  const anderer = document.getElementById(feldId + '-vorschlag-anderer');
  const vorlesen = document.getElementById(feldId + '-vorschlag-vorlesen');
  if (!anzeige || !woerterEl || !anderer || !vorlesen) return;   // ohne Anzeige kein Vorschlag (kein halber Baustein)
  const eigen = document.getElementById(feldId + '-eigen');
  const liste = passwortWortliste(text('passwortWortliste'));
  let letzter = '';
  // Tippt die Bürgerin danach selbst, gilt der Vorschlag nicht mehr: er verschwindet, der Hinweis erscheint.
  const hinweisMalen = () => {
    if (eigen) eigen.hidden = !feld.value || feld.value === letzter;
    if (anzeige && letzter && feld.value !== letzter) anzeige.hidden = true;
    if (o.schlicht) {
      const vorschlag = !!letzter && feld.value === letzter;   // Zustand A
      knopf.hidden = vorschlag;
      if (typeof o.onZustand === 'function') o.onZustand(vorschlag);
    }
  };
  const neu = () => {
    letzter = passwortVorschlag(liste);
    if (!letzter) return;
    // Umbruch nur NACH einem Bindestrich (Gestaltungsleitung 01.11.2026): eine Zeile, die mit „-“ beginnt, liest sich wie ein
    // abgetrenntes Zeichen. Vor dem Bindestrich bricht der Browser nicht (Unicode-Zeilenumbruch, LB21), <wbr> erlaubt es danach.
    // Aufgebaut per DOM, nicht als HTML-Zeichenkette: die Wörter gehen als Text hinein, keine neue HTML-Senke.
    woerterEl.textContent = '';
    // Im Raster (o.schlicht) steht jedes Wort als Listeneintrag; die Nummer kommt aus der Liste, kein Bindestrich dazwischen.
    letzter.split('-').forEach((w, i) => {
      if (i && !o.schlicht) { woerterEl.appendChild(document.createTextNode('-')); woerterEl.appendChild(document.createElement('wbr')); }
      const el = document.createElement(o.schlicht ? 'li' : 'span');
      el.textContent = w;
      woerterEl.appendChild(el);
    });
    anzeige.hidden = false;
    feld.value = letzter;
    feld.dispatchEvent(new Event('input', { bubbles: true }));
  };
  // o.onNeu (S2): läuft nach einem Klick auf neue Wörter, nicht beim Vorbelegen.
  // o.probeId (S2, Muster statt Satz, 31.10.2026): je richtig abgetipptem Wort eine Markierung am Wort oben (Salbei, unterstrichen). Nur beim Vorschlag, der
  // ohnehin auf dem Bildschirm steht (K10); ein eigenes Passwort bekommt keine Stelle. Wortgenau wie die Kanonform (K9 Variante A):
  // „Freund“ statt „freund“ bleibt unmarkiert. Maßgeblich bleibt pwProbeVergleich beim Weiter. Es wechselt nur die Klasse,
  // nicht der Text der Live-Region, damit ein Bildschirmleser nicht bei jedem Tastendruck neu vorliest.
  // C03 (Gestaltungsleitung, wie C02): auch im Vorschlagsweg der übrigen Passwort-Dialoge ist das zweite Feld die Probe. Es heißt dort
  // `<feld>2`; beim Vorschlag lautet seine Beschriftung „Wörter zur Probe abtippen“, bei einem eigenen Passwort wieder wie vorher,
  // und jedes richtig getippte Wort wird oben markiert.
  const probe = document.getElementById(o.probeId || (o.schlicht ? '' : feldId + '2')) || null;
  const probeLabel = (!o.schlicht && probe && document.querySelector) ? document.querySelector('label[for="' + feldId + '2"]') : null;
  const probeLabelEigen = probeLabel ? probeLabel.textContent : '';
  const probeLabelMalen = () => {
    if (!probeLabel) return;
    const t = (!!letzter && feld.value === letzter) ? text('anlegenPwProbeLabel') : probeLabelEigen;
    if (probeLabel.textContent !== t) probeLabel.textContent = t;
  };
  const hakenMalen = () => {
    if (!probe || !woerterEl.querySelectorAll) return;
    // Wortweise wie pwProbeVergleich: Trenner und Schreibung frei (PASSWORT-TRENNZEICHEN).
    const getippt = feld.value === letzter ? probe.value.trim().split(/[\s\-_.,;/]+/).map((w) => w.toLowerCase()) : [];
    const sollW = letzter ? letzter.split('-') : [];
    Array.prototype.forEach.call(woerterEl.querySelectorAll(o.schlicht ? 'li' : 'span'), (s, i) => {
      s.classList.toggle('pw-wort-ok', !!sollW[i] && getippt[i] === sollW[i]);
    });
  };
  if (probe) probe.addEventListener('input', hakenMalen);
  const neuGeklickt = () => { neu(); if (typeof o.onNeu === 'function') o.onNeu(); hakenMalen(); };
  knopf.addEventListener('click', neuGeklickt);
  anderer.addEventListener('click', neuGeklickt);
  vorlesen.addEventListener('click', () => {
    if (!letzter) return;
    vorleseSprechen(listed(letzter.split('-')), { rate: 0.8 });   // nur mit einer Stimme auf dem Gerät (VORLESEN-OHNE-LOKALE-STIMME)
  });
  feld.addEventListener('input', hinweisMalen);
  feld.addEventListener('input', probeLabelMalen);
  // o.ohneVorbelegung (Anlegen, 24.11.2026): das eigene Passwort ist der Standard; die Wörter kommen erst auf Wunsch.
  if (!feld.value && !o.ohneVorbelegung) neu();   // vorbelegt; ein schon gefülltes Feld wird nie überschrieben
  hinweisMalen();
  probeLabelMalen();
}

// D36 (Strang 6) — EINE gemeinsame Identitäts-+-Passwort-Eingabe für die zwei ausdrücklichen
// „Depot anlegen"-Eintritte (Anker: flowDepotAnlegen; Sub: flowSubDepotAnlegen). Felder
// Vorname → Nachname → (nur Sub) Grundlage + Farbe → Passwort → Bestätigung. Pflicht: Vorname,
// Nachname, Passwort, Bestätigung; Passwort-Mindestlänge 12 (PW_MIN_EIGEN); Passwort == Bestätigung. Die
// Ablage (Anker verschlüsselt in data.sektoren.identity vs. Sub als Klartext-Metadaten)
// erledigt der jeweilige onFertig-Callback — die Eingabe ist gemeinsam, die Ablage getrennt.
// Seit dem Rückbau des Vorschau-Passwortwegs (07.11.2026) führt jeder Erstellungs-Eintritt aus der Umschau hierher.
/* U2-ADR-169 (23.08.2026) — die Bereichssatz-Auswahl im Anlage-Weg (U2-ADR-160 bekam nie einen
   Aufrufer, das ist der erste). Gemessen vor dem Bau: der einzige Anlege-Ort, an dem eine
   Auswahl VOR jeder Dateneingabe sicher sitzt, ist der ausdrückliche Anlege-Dialog
   (`flowDepotAnlegen`/`_depotIdentitaetUndPasswortAbfragen`, `sub:false`) — NICHT Sub-Depots (eigener Mechanismus, `subDepotAnlegen`, läuft nie über `depotAnlegen`).

   NIEDRIGSCHWELLIGKEIT: alle zwölf sind vorausgewählt — wer nichts abwählt, bekommt alle zwölf,
   wortgleich zum heutigen Verhalten ohne Bereichssatz.

   DIE AUFLAGE „DARF EIN BESTEHENDES DEPOT NICHT VERÄNDERN": in Weg A (Startseite → Vorschau,
   `vorschauDepotErzeugen`) kann die Bürgerin schon VOR diesem Dialog Daten in einen Bereich
   eingetragen haben. Ein Bereich, der bereits Daten trägt (`sektorHatDaten` gegen die laufende
   Vorschau), wird darum vorausgewählt UND GESPERRT — abwählbar ist nur, was noch leer ist. Das
   macht eine Rückfrage bei „abgewählt, aber schon befüllt" unnötig, statt sich auf einen Rückweg
   zu verlassen, der für DIESEN Anlass (frisches Depot, noch nicht neu geladen) nie geprüft war
   (`_bereicheVerwaisteRetten` läuft bei jedem ÖFFNEN einer Datei, nicht beim ersten Anlegen). */
/* DIE EINGEBAUTEN BEREICHE, ÜBER BEIDE WEGE (Stufe 2, 09.09.2026).

   `SEKTOREN` war bis hierher gleichbedeutend mit „die eingebauten dreizehn" — sie standen
   alle im Bündel. Seit `wohnen` ab Werk gesät wird, führt `SEKTOREN` zwölf, und die
   Bereichssatz-Auswahl hätte `wohnen` nicht mehr angeboten: die Bürgerin könnte ihn weder
   ab- noch wieder anwählen, ohne Fehlermeldung, ohne Hinweis.

   `bereicheAlle()` allein wäre die falsche Antwort — sie führt auch angedockte Dritt-Module,
   und der Kommentar an `bereicheAlle` hält fest, warum die nie in einen `bereichssatz`
   gehören: „die Auswahl-Checkboxen kamen nie aus etwas anderem als den nativen dreizehn."
   Die Menge ist darum der SCHNITT — alles aus `bereicheAlle()`, dessen ID eingebaut ist.

   Eine Stelle für beide Aufrufer (`…AuswahlHTML` zum Anzeigen, `…AuswahlLesen` zum Zählen):
   zwei Kopien derselben Menge wären genau die Drift, an der dieser Umbau entlanglief. */
function _bereichssatzAuswahlMenge() {
  return bereicheAlle().filter((s) => BEREICH_IDS_EINGEBAUT.includes(s.id));
}

function _bereichssatzAuswahlHTML() {
  const vorschau = imVorschau() ? data : null;
  const zeilen = _bereichssatzAuswahlMenge().map((s) => {
    const belegt = !!(vorschau && sektorHatDaten(s, vorschau.sektoren && vorschau.sektoren[s.id]));
    return '<label class="bereichssatz-zeile"><input type="checkbox" data-bereichssatz="' + escapeHTML(s.id) + '" checked'
      + (belegt ? ' disabled' : '') + '> ' + escapeHTML(s.label)
      + (belegt ? ' <span class="einst-hint">(' + escapeHTML(STRINGS.bereichssatzBelegtHinweis) + ')</span>' : '')
      + '</label>';
  }).join('');
  return '<details class="bereichssatz-auswahl"><summary>' + escapeHTML(STRINGS.bereichssatzAufklappen) + '</summary>'
    + textElement('p', 'class="einst-hint"', STRINGS.bereichssatzErklaerung) + zeilen + '</details>';
}
// Liest die angekreuzten Bereiche aus dem offenen Modal. Sind alle zwölf angekreuzt (der
// unveränderte Normalfall), liefert sie `null` — dieselbe Bedeutung, die `depotAnlegen`/
// `bereicheAlle` für „kein Bereichssatz gesetzt" ohnehin schon kennen, statt eine zweite,
// gleichwertige Form (Liste aller zwölf) einzuführen.
function _bereichssatzAuswahlLesen() {
  const boxen = document.querySelectorAll('[data-bereichssatz]');
  if (!boxen.length) return null;   // Auswahl gar nicht angeboten (Sub, oder ohne Vorschau-Aufruf)
  const gewaehlt = Array.from(boxen).filter((b) => b.checked).map((b) => b.getAttribute('data-bereichssatz'));
  return (gewaehlt.length === _bereichssatzAuswahlMenge().length) ? null : gewaehlt;
}

/* Beziehungscode beim Anlegen (05.11.2026): die Auswahl wird über das DOM gefüllt, nicht als HTML-Kette — die Texte gehen als
   textContent hinein. Erste Option leer („bitte wählen“), dann jeder Code außer OTH (der „ohne"-Weg). */
function _beziehungsAuswahlFuellen(sel, gewaehlt) {
  if (!sel || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
  const opt = (wert, text) => { const o = document.createElement('option'); o.value = wert; o.textContent = text; if (wert === gewaehlt) o.selected = true; sel.appendChild(o); };
  opt('', STRINGS.subGrundlageLeer);
  Object.keys(BEZIEHUNGS_CODES).filter(_beziehungsCodeGueltig).forEach((c) => opt(c, _beziehungsText(c)));
}
// Eine leise Zeile mit fettem Vorsatz („Empfehlung: …“): der Teil bis zum ersten Doppelpunkt steht fett, beides als Text.
function _fettVorDoppelpunkt(t) {
  t = String(t || '');
  const i = t.indexOf(': ');
  return i > 0 ? '<strong>' + escapeHTML(t.slice(0, i + 1)) + '</strong> ' + escapeHTML(t.slice(i + 2)) : escapeHTML(t);
}
function _depotIdentitaetUndPasswortAbfragen(opts) {
  opts = opts || {};
  const sub = !!opts.sub;
  // S2 (31.10.2026): Schritt 1 des Anlegens. Zwei Sätze statt des Warnkastens, „Warum?“ öffnet die Hilfe; „kein Zurückholen“
  // bleibt sichtbar, wo das Passwort entsteht (U2-ADR-035 Nachtrag 31.10.2026).
  const zs = !!opts.zweiSchritte;
  let gewaehlterAkzent = subDepotAkzentToken(opts.akzentDefault);
  const passwordSheet = handSheetAt('create-password');
  ui.modal({
    titel: opts.titel, titelHTML: opts.titelHTML,
    koerperHTML:
      // Umschau (06.10.2026): steht ein Grund dabei, sagt der erste Satz, warum dieser Dialog jetzt kommt.
      (opts.grund ? ('<p class="anlegen-grund" data-anlegen-grund role="note">' + escapeHTML(opts.grund) + '</p>') : '') +
      // Muster H (15.07.2026): Vorbefüllung, wenn der Aufruf vom Kind-Zeilen-Link kam (vorausgefüllt,
      // nicht gesperrt — die Bürgerin sieht/korrigiert den Namen vor dem Anlegen).
      // Befund der Produktverantwortung 01.11.2026: beim Anker stehen Vor- und Nachname unter „Ihr Name“, darunter die eine Zeile, wozu
      // der Name dient. Beim Sub ist es der Name der vertretenen Person, dort bleibt es bei den zwei Feldern untereinander.
      // Nebeneinander, damit „Passwort bestätigen“ beim Öffnen über der Knopfleiste steht (bei 390 wie bei 1440 px gemessen, sonst
      // stand nur seine Beschriftung über den Knöpfen und das Feld darunter).
      (!sub ? ('<fieldset class="anlegen-name"><legend>' + escapeHTML(STRINGS.anlegenNameTitel) + '</legend>' +
        '<div class="anlegen-name-felder"><div>') : '') +
      '<label for="id-vorname">' + STRINGS.idVornameLabel + '</label><input id="id-vorname" type="text"' + _vorbefuellenAttr({ vorbefuellen: 'given-name' }, sub) + ' value="' + escapeHTML(opts.vornameDefault || '') + '">' +
      '<div id="id-vorname-fehler" class="feld-inline-fehler" role="alert" hidden></div>' +
      (!sub ? '</div><div>' : '') +
      '<label for="id-nachname">' + STRINGS.idNachnameLabel + (sub ? ' <span class="vd-stand">' + escapeHTML(STRINGS.optionalKlammer) + '</span></label>' : '</label>') + '<input id="id-nachname" type="text"' + _vorbefuellenAttr({ vorbefuellen: 'family-name' }, sub) + ' value="' + escapeHTML(opts.nachnameDefault || '') + '">' +
      '<div id="id-nachname-fehler" class="feld-inline-fehler" role="alert" hidden></div>' +
      // Nur beim Anker (!sub): die Bürgerin trägt hier IHREN eigenen Namen als handelnde Person ein; der Hinweis steht oben in der
      // Gruppe (Wortlaute-und-B16-Auftrag, 14.08.2026, Zug 1; Ort seit 01.11.2026).
      (!sub ? '</div></div></fieldset>' : '') +
      (!sub && opts.bereichssatzAuswahl ? _bereichssatzAuswahlHTML() : '') +
      // Rundgang Vorschau (31.10.2026), Frage „kann ich je nach Vollmachtsart unterschiedliche Dinge?“: die Wahl wird festgehalten und weitergegeben, sie schränkt nichts ein.
      (sub ? ('<label for="sub-grundlage">' + STRINGS.subGrundlageLabel + '</label><select id="sub-grundlage" aria-describedby="sub-grundlage-hint">' + vertretungsGrundlageOptionenHTML(opts.grundlageDefault || '') + '</select>' +
        '<p class="einst-hint" id="sub-grundlage-hint">' + escapeHTML(STRINGS.subGrundlageHint) + '</p>') : '') +
      // Beziehungscode (05.11.2026): die Optionen setzt _beziehungsAuswahlFuellen nach dem Öffnen, aus BEZIEHUNGS_CODES.
      (sub ? ('<label for="sub-beziehung">' + escapeHTML(STRINGS.delExportBeziehungLabel) + '</label><select id="sub-beziehung" class="eingabe"></select>') : '') +
      (sub ? farbwahlAuswahlHTML(gewaehlterAkzent) : '') +
      (sub ? _vorsorgeAnweisungFelderHTML(null) : '') +
      // Passwort festlegen (Entscheidung 24.11.2026, eigenes Passwort als Standard): zuerst ein gewöhnliches Feld mit Wiederholung,
      // darunter das Angebot „Oder lassen Sie sich eines vorschlagen“. Wer es nimmt, sieht die Wörter als nummeriertes Raster, die
      // Probe direkt darunter (Zielbild 01); das Passwort-Feld trägt sie dann verdeckt. „Lieber ein eigenes Passwort“ führt als
      // Nebenweg in der Fußleiste zurück. Die Überschrift nennt den Schritt nach der Sache, beim Vorschlag die Wörter.
      (zs ? ('<h4 class="anlegen-woerter-titel" id="id-pw-woerter-titel">' + escapeHTML(STRINGS.anlegenPwFestlegenTitel) + '</h4>' +
        '<p class="pw-satz" data-schutz data-zwei-schritte id="id-pw-satz"><span id="id-pw-satz-text">' + escapeHTML(STRINGS.anlegenPwSatzVorschlag) +
        '</span> <button type="button" class="btn-text" id="id-pw-warum" aria-expanded="false" aria-controls="id-pw-warum-mehr">' + escapeHTML(STRINGS.anlegenPwWarum) + '</button></p>' +
        // Hinter „Warum?“ aufgeklappt: der Speicherort-Hinweis (U2-ADR-244) und der Weg in die Hilfe — kein Dauertext im Fenster.
        '<div class="anlegen-warum-mehr" id="id-pw-warum-mehr" hidden>' +
        (opts.unterHinweis && opts.unterHinweis !== STRINGS.anlegenDateizielHinweis ? ('<p class="anlegen-unterhinweis">' + escapeHTML(opts.unterHinweis) + '</p>') : '') +
        '<button type="button" class="btn-text" id="id-pw-warum-hilfe">' + escapeHTML(STRINGS.ueberHilfeLink) + '</button></div>')
      : opts.warnung ? ('<div class="modal-warnung" data-schutz role="note">' + svgIcon(ICONS.alertTriangle, 'iconButton') +
        '<div><strong>' + escapeHTML(STRINGS.modalAnlegenPwWarnungTitel) + '</strong> ' + escapeHTML(STRINGS.modalAnlegenPwWarnung) + '</div></div>') : '') +
      (zs ? pwVorschlagHTML('id-pw', null, { schlicht: true }) : '') +
      (zs ? '<div class="anlegen-pw-eigen" id="id-pw-feld" hidden>' : '') +
      '<label for="id-pw">' + (sub ? STRINGS.subPwLabel : STRINGS.modalAnlegenPwLabel) + '</label><input id="id-pw" type="password" autocomplete="new-password"' +
        (zs ? ' aria-describedby="id-pw-min"' : '') + '>' +
      (zs ? '' : pwVorschlagHTML('id-pw')) +
      '<div id="id-pw-fehler" class="feld-inline-fehler" role="alert" hidden></div>' +
      '<div id="id-pw-staerke" class="pw-staerke" aria-live="polite" hidden></div>' +   // Befund 1.7: hinweisende Stärke
      // Passwort festlegen: die Mindestlänge steht beim eigenen Passwort am Feld (pwGrundFehler bleibt die Schranke).
      (zs ? ('<p class="einst-hint" id="id-pw-min">' + escapeHTML(STRINGS.pwMinHinweis) + '</p></div>') : '') +
      '<label for="id-pw2" id="id-pw2-label">' + escapeHTML(zs ? STRINGS.anlegenPwProbeLabel : STRINGS.pwSetzenPw2Label) + '</label><input id="id-pw2" type="password" autocomplete="new-password"' +
        (zs ? ' autocapitalize="none" spellcheck="false" aria-describedby="id-pw2-hinweis"' : '') + '>' +
      '<div id="id-pw2-fehler" class="feld-inline-fehler" role="alert" hidden></div>' +
      // Anlegen: Schreibweise (24.11.2026): der Hinweis zur Schreibweise steht nur beim Vorschlag am Probe-Feld (ein Ort, ein Satz), unter einer Meldung zur Probe;
      // das leere Passwort-Blatt lässt sich schon hier drucken, nicht erst in Schritt 2. Es trägt nie die Wörter (handSheetHTML).
      (zs ? ('<p class="einst-hint" id="id-pw2-hinweis">' + escapeHTML(STRINGS.anlegenPwProbeHinweis) + '</p>' +
        (passwordSheet ? '<p class="anlegen-pw-druck"><button type="button" class="btn btn-sek btn-klein" id="id-pw-blatt">' + escapeHTML(passwordSheet.button) + '</button></p>' : '') +
        // Passwort festlegen: das Angebot der sechs Wörter unter dem eigenen Passwort; beim Vorschlag ausgeblendet (pwVorschlagVerdrahten).
        '<p class="anlegen-pw-angebot"><button type="button" class="btn-text" id="id-pw-vorschlag-knopf">' + escapeHTML(STRINGS.anlegenPwVorschlagAngebot) + '</button></p>') : '') +
      // Zielbild 01: die Empfehlung zum Code als eine leise Zeile, nur wo Schritt 2 folgt.
      (zs && opts.empfehlung ? ('<p class="anlegen-empfehlung" id="id-pw-empfehlung">' + _fettVorDoppelpunkt(opts.empfehlung) + '</p>') : '') +
      // S2: die Mindestlänge zeigt sich als Fehler beim Weiter, nicht als Dauertext (pwGrundFehler bleibt die Schranke).
      (zs ? '' : textElement('p', 'class="vd-hinweis"', STRINGS.pwMinHinweis)) +
      (opts.unterHinweis && !(zs && opts.unterHinweis !== STRINGS.anlegenDateizielHinweis) ? ('<p class="anlegen-unterhinweis">' + escapeHTML(opts.unterHinweis) + '</p>') : '') +
      '<div id="id-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: opts.primaerLabel,
    // Zielbild 01: Fenster mit Schritten — Nebenweg links, „Abbrechen“ und der Hauptknopf rechts.
    nebenwegHTML: zs ? ('<button type="button" class="btn-text" id="id-pw-eigen-weg" hidden="">' + escapeHTML(STRINGS.anlegenPwEigenKnopf) + '</button>') : undefined,
    abbrechenBleibt: zs,
    onAbbrechen: opts.onAbbrechen,
    onPrimaer: async (schliessen) => {
      const vorname = (document.getElementById('id-vorname').value || '').trim();
      const nachname = (document.getElementById('id-nachname').value || '').trim();
      const grundlage = sub ? (document.getElementById('sub-grundlage').value || '') : '';
      const beziehungEl = sub ? document.getElementById('sub-beziehung') : null;
      const beziehung = (beziehungEl && _beziehungsCodeGueltig(beziehungEl.value)) ? beziehungEl.value : '';
      const vorsorgeAnweisung = sub ? _vorsorgeAnweisungFelderLesen() : null;
      const pw = document.getElementById('id-pw').value;
      const pw2 = document.getElementById('id-pw2').value;
      const fehlerEl = document.getElementById('id-fehler');
      const zeigeFehler = (t) => { if (fehlerEl) { fehlerEl.textContent = t; fehlerEl.hidden = false; if (fehlerEl.scrollIntoView) { try { fehlerEl.scrollIntoView({ block: 'center' }); } catch (_) {} } } else { try { ui.toast(t, 'fehler'); } catch (_) {} } };
      // D49: Inline-Validierung MIT Rückmeldung — NIEMALS stilles Blockieren (toter Knopf).
      ['id-vorname', 'id-nachname', 'id-pw', 'id-pw2'].forEach((fid) => modalFeldFehlerLoeschen(fid, fid + '-fehler'));
      if (fehlerEl) { fehlerEl.textContent = ''; fehlerEl.hidden = true; }
      // Pflicht: Vorname IMMER; Nachname nur im Anker (Sub erlaubt Vorname-only, z. B. „Sophie" —
      // das Datenmodell speichert nachname:null; bezeichnung/inhaberin fallen auf den Vornamen zurück).
      // Alle fehlenden Namen zugleich (Durchgang als fremde Nutzerin, 24.11.2026, A3): vorher erschien erst der Vorname, beim
      // zweiten Versuch der Nachname. Der Bildlauf geht zum ersten.
      const _namenFehlen = [];
      if (!vorname) _namenFehlen.push(['id-vorname', STRINGS.idVornamePflicht]);
      if (!sub && !nachname) _namenFehlen.push(['id-nachname', STRINGS.idNachnamePflicht]);
      if (_namenFehlen.length) { _namenFehlen.forEach(([fid, text], i) => modalFeldFehlerZeigen(fid, fid + '-fehler', text, i === 0)); return; }
      const pwGk = pwGrundFehler(pw);   // harte Schranke (leer / PW_MIN_EIGEN) — getrennt von der Stärke-Anzeige
      if (pwGk) { modalFeldFehlerZeigen('id-pw', 'id-pw-fehler', STRINGS[pwGk], true); return; }
      // K1 (30.10.2026): beim Vorschlag sagt die Probe, welches Wort abweicht. Trenner und Schreibung sind frei
      // (PASSWORT-TRENNZEICHEN, K9 Variante B); abgeleitet wird aus `pw`, der Kanonform.
      const probe = _pwIstVorschlagForm(pw) ? pwProbeVergleich(pw, pw2) : null;
      if (probe && probe.art === 'wort') {
        modalFeldFehlerZeigen('id-pw2', 'id-pw2-fehler', STRINGS.pwProbeWortWeichtAb.replace('{n}', String(probe.wort + 1)), true);
        return;
      }
      if (modalPwMismatch('id-pw', 'id-pw2', 'id-pw2-fehler', true)) return;
      // Warte-/Busy-Zustand (depotAnlegen leitet 600k PBKDF2 ab).
      const okBtn = document.getElementById('m-ok');
      const abbrBtn = document.getElementById('m-abbr');
      const okText = okBtn ? okBtn.textContent : '';
      if (okBtn) { okBtn.disabled = true; if (okBtn.setAttribute) okBtn.setAttribute('aria-busy', 'true'); if (okBtn.classList) okBtn.classList.add('btn-laeuft'); okBtn.textContent = STRINGS.btnAnlegenLaeuft; }
      if (abbrBtn) abbrBtn.disabled = true;
      try {
        const bereichssatz = (!sub && opts.bereichssatzAuswahl) ? _bereichssatzAuswahlLesen() : null;
        await opts.onFertig({ vorname, nachname, grundlage, beziehung, akzent: gewaehlterAkzent, passwort: pw, bereichssatz, vorsorgeAnweisung });
      } catch (e) {
        if (okBtn) { okBtn.disabled = false; if (okBtn.removeAttribute) okBtn.removeAttribute('aria-busy'); if (okBtn.classList) okBtn.classList.remove('btn-laeuft'); okBtn.textContent = okText || opts.primaerLabel; }
        if (abbrBtn) abbrBtn.disabled = false;
        // Zug 1 (Auftrag „Depot ist Datei", 08.08.2026): ein abgebrochenes Dateiziel ist kein
        // Fehler, sondern eine bewusste Entscheidung — eigener, ruhigerer Wortlaut (Vorlage).
        zeigeFehler(e && e.vdAnlegenAbgebrochen ? STRINGS.anlegenAbgebrochenHinweis
          : e && e.code === 'bereichs-katalog-fehlt' ? STRINGS.applicationIncompleteNothingCreated : STRINGS.anlegenFehler);
        return;   // Modal bleibt offen + bedienbar — kein toter Zustand
      }
      schliessen();
      if (typeof opts.nachher === 'function') { try { opts.nachher(); } catch (_) {} }
    },
  });
  if (sub) _beziehungsAuswahlFuellen(document.getElementById('sub-beziehung'), opts.beziehungDefault || '');
  // Farb-Kreise verdrahten (nur Sub; DOM steht nach ui.modal).
  if (sub) {
    const kreise = document.querySelectorAll('.farb-kreis');
    subDepotHexAnwenden(document.querySelector('.farbwahl'));
    kreise.forEach(k => {
      k.onclick = () => {
        gewaehlterAkzent = subDepotAkzentToken(k.getAttribute('data-akzent'));
        kreise.forEach(x => x.setAttribute('aria-checked', x === k ? 'true' : 'false'));
      };
    });
  }
  // D48/D49: Passwort-Mismatch (Live nach blur) + Pflichtfeld-Markierung lösen beim Tippen.
  modalPwFelderVerdrahten('id-pw', 'id-pw2', 'id-pw2-fehler', { ohneBlur: zs });   // Zielbild 01: im Fenster mit Schritten meldet die Probe erst bei „Weiter“
  pwStaerkeAnzeigeVerdrahten('id-pw', 'id-pw-staerke');   // Befund 1.7: hinweisende Stärke-Rückmeldung
  if (zs) {
    const satzText = document.getElementById('id-pw-satz-text');
    const eigenWeg = document.getElementById('id-pw-eigen-weg');
    const warum = document.getElementById('id-pw-warum');
    const warumMehr = document.getElementById('id-pw-warum-mehr');
    if (warum) warum.onclick = () => {
      if (!warumMehr) { hilfeOeffnen(_HELP_TOPICS.password); return; }
      warumMehr.hidden = !warumMehr.hidden;
      warum.setAttribute('aria-expanded', String(!warumMehr.hidden));
    };
    const warumHilfe = document.getElementById('id-pw-warum-hilfe');
    if (warumHilfe) warumHilfe.onclick = () => hilfeOeffnen(_HELP_TOPICS.password);
    if (eigenWeg) eigenWeg.onclick = () => {
      const f = document.getElementById('id-pw');
      if (!f) return;
      f.value = '';
      f.dispatchEvent(new Event('input', { bubbles: true }));
      const p2 = document.getElementById('id-pw2');
      if (p2) p2.value = '';
      if (f.focus) f.focus();
    };
    // Befund der Produktverantwortung 31.10.2026 („dann muss ich unten alles eintippen. das ist selbst für mich unklar“): beim Vorschlag steht die
    // Probe direkt unter den Wörtern (der Stärke-Balken entfällt dort, sechs zufällige Wörter sind stark), ihre Beschriftung
    // nennt die Aufgabe, und nach „Andere Wörter“ oder „Wieder sechs Wörter nehmen“ springt der Fokus in dieses Feld.
    const staerke = document.getElementById('id-pw-staerke');
    const probeLabel = document.getElementById('id-pw2-label');
    const probe = document.getElementById('id-pw2');
    const pwFeld = document.getElementById('id-pw-feld');
    const woerterTitel = document.getElementById('id-pw-woerter-titel');
    const probeHinweis = document.getElementById('id-pw2-hinweis');
    _handSheetButtonWire('id-pw-blatt', 'create-password');
    pwVorschlagVerdrahten('id-pw', null, { schlicht: true, ohneVorbelegung: true, probeId: 'id-pw2', onZustand: (vorschlag) => {
      if (satzText) satzText.textContent = vorschlag ? STRINGS.anlegenPwSatzVorschlag : STRINGS.anlegenPwSatzEigen;
      if (eigenWeg) eigenWeg.hidden = !vorschlag;
      if (staerke && vorschlag) staerke.hidden = true;
      if (probeLabel) probeLabel.textContent = vorschlag ? STRINGS.anlegenPwProbeLabel : STRINGS.anlegenPwProbeLabelEigen;
      if (probeHinweis) probeHinweis.hidden = !vorschlag;
      // Beim Vorschlag stehen die Wörter offen im Raster; die Probe zeigt darum, was getippt wird. Ein eigenes Passwort bleibt verdeckt.
      if (pwFeld) pwFeld.hidden = vorschlag;
      if (woerterTitel) woerterTitel.textContent = vorschlag ? STRINGS.anlegenWoerterTitel : STRINGS.anlegenPwFestlegenTitel;
      if (probe) probe.type = vorschlag ? 'text' : 'password';
      // Beim Vorschlag steht der Satz über den Wörtern (Zielbild 01); beim eigenen Passwort unter der Probe, nicht über dem noch leeren
      // Feld (GL C02, 03.11.2026).
      const satz = document.getElementById('id-pw-satz');
      const anker = vorschlag ? woerterTitel : document.getElementById('id-pw2-fehler');
      if (satz && anker && typeof anker.after === 'function' && anker.nextElementSibling !== satz) anker.after(satz);
      const warumMehrEl = document.getElementById('id-pw-warum-mehr');
      if (satz && warumMehrEl && typeof satz.after === 'function' && satz.nextElementSibling !== warumMehrEl) satz.after(warumMehrEl);
    }, onNeu: () => {
      if (!probe) return;
      probe.value = '';
      if (probe.focus) probe.focus();
    } });
  } else pwVorschlagVerdrahten('id-pw');   // U2-ADR-463: Vorschlag aus sechs Wörtern, Hinweis bei eigenem Passwort
  ['id-vorname', 'id-nachname'].forEach((fid) => {
    const f = document.getElementById(fid);
    if (f && f.addEventListener) f.addEventListener('input', () => { if (f.value.trim()) modalFeldFehlerLoeschen(fid, fid + '-fehler'); });
  });
}

// D36/D38 — geteilter Abschluss „Anker aus Identitäts-Eingabe": legt das Depot an, übernimmt
// Vorschau-Inhalte (Akteur = Selbst-Erklärung, ADR-005, GETRENNTER Datenpunkt) und schreibt
// Vorname/Nachname als eigenen, VERSCHLÜSSELTEN Identitäts-Datenpunkt (Quelle u. a. für
// depotDateiname). Gibt zurück, ob Vorschau-Inhalte übernommen wurden.
async function _ankerAusIdentitaetFinalisieren(vorname, nachname, passwort, bereichssatz) {
  // „Das Datei-Signal" (10.08.2026): vorname/nachname wandern jetzt IN
  // _depotAusPasswortFinalisieren (vor dem ersten Schreiben gesetzt) statt hier danach —
  // dieselbe Funktion, ein Aufruf, kein zweiter Satz sektorFeldSetzen mehr an dieser Stelle.
  const vorschauUebernommen = await _depotAusPasswortFinalisieren(passwort, composeName({ first: vorname, last: nachname }), vorname, nachname, bereichssatz);
  if (vorschauUebernommen === null) return null;   // Zug 1: Datei-Ziel abgebrochen — kein Depot, nichts zu stempeln
  return vorschauUebernommen;
}

var _anlegenImTabGewaehlt = false;
/* Safari-Lücke B (06.10.2026): auf dem iOS-Tab ist der Regelweg das Anlegen in der App vom Home-Bildschirm — der Speicher des
   Tabs wandert beim Hinzufügen nicht mit (webkit.org/blog/14445: „Safari does not copy over any other kind of local storage“),
   und nur die App ist von der Sieben-Tage-Räumung ausgenommen. Wer im Tab bleibt, legt mit Datei an (A). */
function _appAnlegenAnbieten(weiter, zurueck) {
  if (typeof ui === 'undefined' || !ui.modal) { weiter(); return; }
  ui.modal({
    titel: STRINGS.safariAppAnlegenTitel,
    koerperHTML: '<p class="modal-text" id="safari-app-anlegen">' + escapeHTML(STRINGS.safariAppAnlegenText) + '</p>',
    primaerLabel: STRINGS.safariAppAnlegenSchliessen,
    onPrimaer: (schliessen) => { schliessen(); if (zurueck) zurueck(); },
    onAbbrechen: zurueck,
    zweitAktion: { label: STRINGS.safariAppAnlegenImBrowser, handler: (schliessen) => { schliessen(); _anlegenImTabGewaehlt = true; weiter(); } },
    ohneAbbrechen: true, beimSchliessen: 'schliessen',
  });
}
/* Safari-Lücke A (06.10.2026): im WebKit-Tab gehört die erste Datei zum Anlegen. Dieselbe verschlüsselte Sicherungskopie wie aus dem
   Menü (sicherungskopieErstellen → depotInDateiSichern), nie ein Klartext-Export. „Später“ bleibt, die Erinnerung kommt dann beim
   nächsten Besuch mit Änderungen (exportErinnerungModell). */
function _dateiNachAnlegenAnbieten(weiter, text) {
  if (typeof ui === 'undefined' || !ui.modal) { weiter(); return; }
  _dateiOhneCodeGezeigt = true;   // der Datei-Schritt sagt es in dieser Sitzung schon; kein zweiter Dialog dazu, der Zustand im Kopf bleibt
  ui.modal({
    titel: STRINGS.safariDateiTitel,
    koerperHTML: '<p class="modal-text" id="safari-datei-nach-anlegen">' + escapeHTML(text || STRINGS.safariDateiText) + '</p>',
    primaerLabel: STRINGS.safariDateiSichern,
    onPrimaer: (schliessen) => { schliessen(); try { sicherungskopieErstellen(); } catch (_) {} weiter(); },
    zweitAktion: { label: STRINGS.nfbSpaeter, handler: (schliessen) => { schliessen(); weiter(); } },
    ohneAbbrechen: true, beimSchliessen: 'zweit',
  });
}
/* ZUGANG-GEAENDERT (27.11.2026, Klasse zu WHC-ANLEGEN-DATEI-OHNE-CODE): ändert sich der Zugang zur Datei (Wiederherstellungs-Code
   eingerichtet, erneuert oder entfernt, Fach eingerichtet oder entfernt) und wird im WebKit-Tab nur intern gespeichert, trägt die
   bisherige Datei den Stand nicht: sie öffnet weiter mit dem alten Zugang. Dort führt EIN Weg zur neuen Datei, derselbe Datei-Schritt
   wie beim Anlegen, mit dem Satz zur Änderung. Der Passwortwechsel schreibt die Datei selbst (passwortWechselDurchfuehren). */
function zugangGeaendertDateiFuehren(weiter) {
  const w = () => { if (typeof weiter === 'function') { try { weiter(); } catch (_) {} } };
  if (!(internerSpeicherModus() && webkitTabMitFrist())) { w(); return; }
  _dateiNachAnlegenAnbieten(w, STRINGS.zugangNeueDateiText);
}
// Die Meldung nach dem Einrichten des Codes nennt die Datei nur, wenn in eine Datei geschrieben wurde (Datei-Modus).
function whcEingerichtetMeldung() {
  return internerSpeicherModus() ? STRINGS.whcEingerichtetGeraet : STRINGS.whcEingerichtet;
}
// `zurueck` (nur der Anfrage-Weg): wohin „Verstanden“ im Hinweis zur App und „Abbrechen“ im Anlegen führen. Ohne ihn schließt der Dialog nur.
function flowDepotAnlegen(nach, grund, zurueck) {
  if (imVorfuehrung()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Übergang
  if (!_anlegenImTabGewaehlt && iosNichtInstalliert() && !_istDateiHerkunft() && internerSpeicherModus()) { _appAnlegenAnbieten(() => flowDepotAnlegen(nach, grund, zurueck), zurueck); return; }
  let pwFuerCode = null;   // U2-ADR-430: das eben gesetzte Passwort, nur bis zum Angebot des Codes
  // D36 (Strang 6): ausdrücklicher Anker-Anlege-Eintritt → gemeinsame Identitäts-Eingabe.
  // Vorname/Nachname (Pflicht) werden VERSCHLÜSSELT in data.sektoren.identity geschrieben;
  // der Akteur (ADR-005, Selbstauskunft) bleibt ein GETRENNTER Datenpunkt — nicht umgewidmet.
  _depotIdentitaetUndPasswortAbfragen({
    sub: false,
    // S2 (31.10.2026): „Schritt 1 von 2“ steht nur, wo Schritt 2 folgt; auf dem Anfrage-Weg kommt der Code später.
    // Zielbild 01: Titel links, die Schritt-Leiste rechts daneben; „Weiter“ führt zu Schritt 2, ohne Schritt 2 heißt der Knopf „Anlegen“.
    titelHTML: (grund === 'anfrage' ? '' : '<span class="modal-schritt" data-schritt="1">' + escapeHTML(STRINGS.anlegenSchritt1) + '</span>') +
      escapeHTML(anlegenDialogTitel()),
    primaerLabel: grund === 'anfrage' ? anlegenPrimaerLabel() : STRINGS.anlegenWeiterKnopf,
    empfehlung: grund === 'anfrage' ? '' : STRINGS.anlegenEmpfehlungCode,
    grund: grund === 'eintragen' ? STRINGS.anlegenGrundEintragen : '',
    onAbbrechen: zurueck,
    warnung: true,
    zweiSchritte: true,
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
      exportErinnerungAufschieben();   // GL C02: der Speicher-Hinweis kommt erst nach Schritt 2
      let vorschauUebernommen;
      try { vorschauUebernommen = await _ankerAusIdentitaetFinalisieren(vorname, nachname, passwort, bereichssatz); }
      catch (e) { exportErinnerungFreigeben(); throw e; }
      if (vorschauUebernommen === null) { exportErinnerungFreigeben(); throw _anlegenAbgebrochenFehler(); }   // Zug 1: kein Dateiziel → kein Depot
      if (vorschauUebernommen) ui.toast(STRINGS.vorschauUebernahmeHinweis, 'ok');
      pwFuerCode = passwort;
    },
    nachher: () => {
      // Ohne eigenes Ziel öffnet das erste Anlegen die Seite „Erledigen“ (Zielbild S3/S4 Nr. 4.8), nicht „Identität“.
      if (typeof nach === 'function') nach(); else { betreteApp(); aktiveAnsicht = 'erledigen'; renderSidebar(); renderContent(); }
      // U2-ADR-430: Schritt 2 des Anlegens ist der Wiederherstellungs-Code (Voreinstellung „einrichten"). Das Passwort-Blatt
      // (U2-ADR-095 B, Blatt bleibt leer) wird dort angeboten, kein eigener Dialog danach (S2, 31.10.2026).
      let pw = pwFuerCode; pwFuerCode = null;
      // Eine Aufrufstelle der Wiederherstellungs-Hülle (U2-ADR-430), höchstens einmal je Anlegen.
      /* WHC-ANLEGEN-DATEI-OHNE-CODE (HOCH, 27.11.2026): auf WebKit im Tab kommt der Datei-Schritt (Safari-Lücke) NACH dem Code,
         damit die erste Datei die Hülle des Codes trägt. Vorher lag die Datei vor dem Code: der Code ging nur in den Speicher
         des Browsers, die Datei öffnete nicht mit ihm, und solange der Datei- oder Teilen-Dialog belegt war, entfiel der
         Code-Schritt ganz (_whcWennDialogFrei). Der Datei-Schritt folgt auf jeden Ausgang von Schritt 2, auch auf „Später“. */
      const nachCode = () => { if (webkitTabMitFrist()) _dateiNachAnlegenAnbieten(exportErinnerungFreigeben); else exportErinnerungFreigeben(); };
      let fortgesetzt = false;
      // Das Passwort ist ein String und lässt sich nicht überschreiben; wie bei pwFuerCode wird nur die Referenz fallen gelassen,
      // sobald es übergeben ist — die Fortsetzung hält es danach nicht mehr.
      /* Studio W3 (Ankunft über eine Anfrage): auf dem Anfrage-Weg kommen Wiederherstellungs-Code und Passwort-Blatt NACH der
         Antwort. Der Endbildschirm bietet „Depot absichern“ an (whcCodeZeigen ohne Passwort fragt es neu ab), und beim nächsten
         Öffnen holt _anfrageAbsichernNachholen das Angebot einmal nach. Das Passwort wird dafür NICHT gehalten: auf dem
         Anfrage-Weg fällt die Referenz sofort, vor dem Datei-Schritt, und geht an niemanden. */
      const fortsetzen = () => { if (fortgesetzt) return; fortgesetzt = true; const p = pw; pw = null; anlegenCodeSchritt(p, nachCode); };
      const ohneAngebot = () => { if (fortgesetzt) return; fortgesetzt = true; pw = null; exportErinnerungFreigeben(); };
      if (grund === 'anfrage') { pw = null; if (webkitTabMitFrist()) _dateiNachAnlegenAnbieten(ohneAngebot); else ohneAngebot(); return; }
      fortsetzen();
    },
  });
}

/* Umschau → Eintragen (06.10.2026, Rückmeldung einer Nutzerin: „gar nichts eintragen“, sie glaubte an eine Freischaltung).
   In der Umschau gibt es kein Schreibrecht; jeder Versuch einzutragen öffnet darum sofort „Depot anlegen“ mit einem Satz,
   warum, und führt danach an den Bereich und das Feld zurück. EIN Weg für Feld, Karte und Einlesen; die Schaltflächen
   tragen data-umschau-eintragen, der Delegat unten fängt sie. */
/* Nach dem Anlegen folgen Dialoge (Wiederherstellungs-Code, Passwort-Blatt; Befund ANLEGEN-DIALOGKETTE). Sie öffnen erst NACH
   diesem Rückweg und nehmen den Fokus mit. Darum bleibt die Rückgabe wach: jedes Mal, wenn Dialog-Host und Blatt frei sind,
   geht der Fokus ins angeklickte Feld (neu gesucht, der Inhalt kann neu gezeichnet sein). Sie endet bei der ersten eigenen Eingabe
   der Person außerhalb dieser Dialoge (Zeiger oder Taste), spätestens nach zehn Minuten. */
function _umschauFokusWennFrei(feldId) {
  const DIALOGE = ['modal-rueck', 'sheet-overlay'];
  const offen = (id) => { const el = document.getElementById(id); return !!el && (id === 'modal-rueck' ? el.classList.contains('an') : getComputedStyle(el).display !== 'none'); };
  // Jedes Bedienelement im eigenen Feld (auch Chips, Mehrfach-Pillen, Personen-Auswahl: die tragen kein data-edit). Der Selektor
  // steht bewusst OHNE Leerzeichen: mit „, “ läse der Gerüst-Wächter ihn als Satz (Eimer satz, ohne Ausnahme). Ein Selektor ist kein
  // Satz; wer hier Leerzeichen einzieht, macht den Wächter rot.
  const feld = () => { const z = document.querySelector('[data-feld="' + feldId + '"]'); return z && z.querySelector('input,select,textarea,button'); };
  let mo = null;
  const pruefen = () => {
    if (DIALOGE.some(offen)) return;
    const ziel = feld();
    if (!ziel || document.activeElement === ziel) return;
    // Steht das Feld in einem zugeklappten Abschnitt (details), nimmt es keinen Fokus: erst aufklappen (Familienstand, 07.10.2026).
    for (let x = ziel.parentElement; x; x = x.parentElement) if (globalThis.HTMLDetailsElement && x instanceof globalThis.HTMLDetailsElement && !x.open) x.open = true;
    ziel.focus();
  };
  const eingabe = (e) => { if (!DIALOGE.some((id) => { const el = document.getElementById(id); return !!el && el.contains(e.target); })) ende(); };
  const ende = () => {
    if (mo) mo.disconnect(); mo = null;
    document.removeEventListener('pointerdown', eingabe, true); document.removeEventListener('keydown', eingabe, true);
  };
  document.addEventListener('pointerdown', eingabe, true); document.addEventListener('keydown', eingabe, true);
  if (typeof MutationObserver !== 'undefined') {
    mo = new MutationObserver(pruefen);
    mo.observe(document.body, { attributes: true, childList: true, subtree: true, attributeFilter: ['class', 'hidden', 'style'] });
  }
  setTimeout(pruefen, 0);
  setTimeout(ende, 600000);
}
function umschauEinrichten(sektorId, feldId) {
  if (!imVorschau()) return false;
  flowDepotAnlegen(() => {
    betreteApp();
    try {
      if (sektorId) {
        if (feldId) oeffneSektorFeld(sektorId, feldId); else oeffneSektor(sektorId);
        if (feldId) _umschauFokusWennFrei(feldId);
      }
    } catch (_) { /* der Rückweg ist Komfort; das Depot ist angelegt */ }
  }, 'eintragen');
  return true;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', (e) => {
    const z = e.target && e.target.closest && e.target.closest('[data-umschau-eintragen]');
    if (!z || !imVorschau()) return;
    e.preventDefault();
    umschauEinrichten(z.getAttribute('data-umschau-sektor') || null, z.getAttribute('data-umschau-feld') || null);
  });
}
