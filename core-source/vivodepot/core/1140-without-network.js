// Ohne Netzverbindung? Nur ein ausdrückliches `navigator.onLine === false` zählt; fehlt die Angabe, gilt die Verbindung.
function _ohneNetz() {
  return typeof navigator !== 'undefined' && !!navigator && navigator.onLine === false;
}
// Schaltet den Eintrag „… als Datei erhalten“ zwischen Link und deaktiviertem Knopf um, ohne neu zu zeichnen.
function _anwendungAlsDateiNetzSetzen() {
  if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return;
  const link = document.getElementById('einst-anwendung-als-datei');
  const aus = document.getElementById('einst-anwendung-als-datei-aus');
  if (!link || !aus) return;
  const ohne = _ohneNetz();
  link.hidden = ohne;
  aus.hidden = !ohne;
}
if (typeof window !== 'undefined' && window && typeof window.addEventListener === 'function') {
  window.addEventListener('online', _anwendungAlsDateiNetzSetzen);
  window.addEventListener('offline', _anwendungAlsDateiNetzSetzen);
}

/* Welches Zertifikat einer Erweiterung heute nicht mehr gilt (U2-ADR-499): abgelaufen mit Datum oder widerrufen. Steht auch an einer
   Erweiterung, die weiter wirkt (`wirkt`, U2-ADR-186). Leer ohne Verlust. */
// `stufeText`: der Zusatz zur Prüfstufe davor (extern geprüft), maskiert wie der Satz zum Verlust.
function _erweiterungVerlustHTML(verlust, stufeText) {
  const teil = (text) => text ? ' <span class="modul-pruefstufe">· ' + escapeHTML(text) + '</span>' : '';
  if (!verlust) return teil(stufeText);
  const satz = verlust.kaufbeleg === 'erneuern' ? STRINGS.erweiterungKaufbelegErneuern
    : verlust.widerrufen ? (verlust.wirkt ? STRINGS.erweiterungHerausgeberWiderrufen : STRINGS.erweiterungPruefungWiderrufen)
    : verlust.abgelaufen ? String(STRINGS.erweiterungPruefungAbgelaufen).replace('{datum}', verlust.bis ? datumKurz(verlust.bis) : '—') : '';
  return teil(stufeText) + teil(satz);
}
function einstellungenHTML() {
  _schaleFingerabdruckEintragen();   // asynchron: trägt den Fingerabdruck ein, sobald der Abschnitt im DOM steht (Befund SCHALE-OHNE-INTEGRITAETSNACHWEIS)
  const html = document.documentElement;
  const skala = aktuelleSchriftSkala(html);
  const kontrastAn = htmlKlasseAktiv('high-contrast');
  const nachtAn = htmlKlasseAktiv('dark-mode');
  const aktiv = (b) => b ? ' aktiv' : '';
  // W-8, Zug 5 (09.08.2026): zweiter, fester Platz neben der Startseite — dieselbe
  // Quelle (_installBlockHTML), derselbe Knopf, dieselbe Verschwinde-Bedingung. Ist nichts zu
  // zeigen (schon installiert/standalone), entfällt der GANZE Abschnitt inkl. Überschrift, statt
  // eine leere Überschrift ohne Inhalt stehen zu lassen — die Startseite selbst bleibt unverändert.
  /* Glied 5: eingelassene Module bekommen einen sichtbaren Hinweis — hier und nicht in einer
     eigenen Sicht, weil die Einstellungen der Ort sind, an dem steht, woraus dieses Depot
     besteht. Sind keine da, entfällt der GANZE Abschnitt (dieselbe Verschwinde-Regel wie beim
     Installations-Block darunter): eine leere Überschrift ohne Inhalt sagt nichts. */
  const _eingelasseneAlle = (typeof eingelasseneModule === 'function') ? eingelasseneModule() : [];
  // U2-ADR-516: ein gültiger, gewählter Modellverweis steht unten in seiner eigenen Liste, nicht doppelt.
  const _eingelassen = _eingelasseneAlle.filter((m) => !(m.typ === 'lokalesModell' && !m.ausgefallen && !m.nichtGewaehlt));
  const _lokaleModelle = (typeof lokaleModelleUebersicht === 'function') ? lokaleModelleUebersicht() : [];
  // D.4 (Rest-Sichten, 26.08.2026): dieser Abschnitt bleibt IMMER sichtbar (anders als Vorlagen/
  // PWA unten) — der Einlass-Weg selbst muss immer da sein, auch ohne ein einziges eingelassenes
  // Modul. Der Kurzstatus in der <summary> trägt darum BEIDE Zustände (Leer inklusive).
  const _moduleKurzstatus = (_eingelassen.length + _lokaleModelle.length)
    ? STRINGS.einstModuleKurzstatus.replace('{n}', String(_eingelassen.length + _lokaleModelle.length))
    : STRINGS.einstModuleKurzstatusLeer;
  // Nachtrag (27.08.2026, U2-ADR-181-Anzeige): die Liste trägt jetzt auch geprüfte Fremdmodule
  // (pruefstufe gesetzt), nicht mehr nur unsignierte. Der "niemand hat geprüft"-Hinweis darf dann
  // nur noch stehen, wenn WENIGSTENS EIN Eintrag wirklich unsigniert ist (kein pruefstufe-Feld) —
  // sonst behauptet er das Gegenteil von dem, was die eigene Zeile direkt darunter zeigt.
  // U2-ADR-186: ein ausgefallenes Modul trägt ebenfalls kein `pruefstufe` (die Prüfung kam gar
  // nicht bis dahin) — darum hier ausdrücklich ausgenommen, sonst zählte ein Ausfall fälschlich
  // als "unsigniert selbst eingelassen".
  /* U2-ADR-258: der Satz „Diese Erweiterungen haben Sie selbst hineingelassen" gilt nur für die,
     die WIRKLICH selbst hereingelassen wurden. Ein Modul mit unbekannter Herkunft trägt ebenfalls
     kein `pruefstufe` — es fiel vorher unter dieselbe Bedingung und hätte den Satz mit ausgelöst.
     Über ein Bestandsmodul „das haben Sie selbst hineingelassen" zu sagen, wäre eine Behauptung
     über etwas, das dieses Depot gerade nicht weiß. */
  // Einlass nur geprüft (29.11.2026): ein nicht wirksames Modul trägt „nicht verwendet“, nicht den Satz über selbst Eingelassenes.
  const _hatUngeprueftes = _eingelassen.some((m) => !m.ausgefallen && !m.abWerk && !m.nichtGewaehlt && m.herkunft === 'ungeprueft' && !m.pruefstufe);
  const _hatUnbekannte = _eingelassen.some((m) => !m.ausgefallen && m.herkunft === 'unbekannt');
  const _hatAusgefallene = _eingelassen.some((m) => m.ausgefallen);
  // Die Rolle der prüfenden Stelle aus dem Sprachmodul (29.11.2026), nicht als deutsches Wort im Kern; die Signierstelle heißt nach
  // U2-ADR-498 Signierstelle, nicht Herausgeber. Jede andere Rolle bleibt Herausgeber, wie bisher.
  const _rolleLabel = (rolle) => (rolle === 'pruefer' ? STRINGS.modulRollePruefstelle
    : rolle === 'signierstelle' ? STRINGS.modulRolleSignierstelle : STRINGS.modulRolleHerausgeber);
  /* U2-ADR-499 Punkt 3: die Stufen `herausgeber` und `signierstelle` erreichen die Anzeige seit dem 29.11.2026 nur mit der Signatur
     der Signierstelle (_einlassNurGeprueft). Sie zeigen „von Vivodepot geprüft“ und den Namen der Herausgeberin aus dem geprüften
     Zertifikat. Der Name der Signierstelle ist {urheberin}, nicht {marke}: die Signierstelle ist der Dienst der Urheberin
     (U2-ADR-498), auch unter einer anderen Marke; beide Sätze sind darum Schlüssel des Herkunftsorts (tools/herkunftsort-angaben.json,
     wie standardVorlageSigniertVon), aufgelöst aus HERKUNFTSORT_ANGABEN, nie aus dem Branding. Die Prüfstelle bleibt, wie sie ist (Punkt 5). */
  const _externStufeZusatz = (stufe, name) => {
    const rolle = stufe.slice('extern-geprueft:'.length);
    if (rolle !== 'herausgeber' && rolle !== 'signierstelle') return String(STRINGS.modulPruefstufeGeprueftZusatz).replace('{rolle}', _rolleLabel(rolle));
    return name ? String(STRINGS.modulSignierstelleGeprueftZusatz).replace('{herausgeberin}', () => name) : STRINGS.modulSignierstelleGeprueftOhneNamen;
  };
  // Auffindbarkeits-Fund (27.08.2026): der Modul-Abschnitt hieß bislang, zugeklappt wie
  // aufgeklappt, nur „Erweiterung" — kein Wort, kein Icon verriet, dass hier ein SPRACHMODUL
  // andockt. Wer kein Deutsch liest, hatte keinen Anhaltspunkt. Globus-Icon im Titel (sichtbar
  // schon zugeklappt, s. `_einstAbschnittHTML`-Aufruf unten) + fester, NIE über den Textsatz
  // laufender Anker „Language / Sprache" am Knopf selbst — beide sprachneutral, unabhängig davon,
  // ob überhaupt ein Modul angedockt ist. Der Rest der Abschnitt-Texte bleibt STRINGS-gesteuert.
  const moduleAbschnitt = _einstAbschnittHTML('modul', STRINGS.einstAbschnittModule, _moduleKurzstatus,
      textElement('p', 'class="einst-hint"', STRINGS.moduleEinlassenErklaerung) +
      // Der WEG steht immer da — ein Register, in das niemand etwas geben kann, ist kein Register.
      _sprachWahlHTML() +
      /* Wahl statt Schalter: Knopf und Dateiwähler stehen nur, wenn Ladeprüfung und Schutzliste stehen
         (_erweiterungWahlMoeglich); das Einlesen fragt vorher (erweiterungHinzufuegenFrage). */
      (_erweiterungWahlMoeglich()
        ? '<div class="einst-zeile"><button type="button" class="btn-sek" id="einst-modul-einlassen">' +
          svgIcon(ICONS.globe, 'iconText') + ' <span class="einst-modul-sprachanker">' + escapeHTML(_spracheAnker()) + '</span> — ' +
          escapeHTML(STRINGS.moduleEinlassenKnopf) + '</button></div>' +
          '<input id="einst-modul-datei" type="file" accept="application/json,.json" hidden>'
        : '') +
      // Der HINWEIS nur, wenn es etwas zu sagen gibt.
      // U2-ADR-258: der Herkunfts-Satz steht IMMER, auch wenn gar keine Erweiterung da ist —
      // dann sagt er genau das („stammt ganz aus Vivodepot selbst"). Eine Angabe, die nur
      // erscheint, wenn es etwas zu melden gibt, lehrt die Nutzerin, ihre Abwesenheit für
      // Entwarnung zu halten; hier ist die Abwesenheit selbst eine Aussage.
      '<p class="einst-hint modul-herkunft-satz">' + escapeHTML(modulHerkunftSatz(modulHerkunftBerechnen())) + '</p>' +
      // U2-ADR-259 — dieselbe Stelle, zweite Angabe: der Stand (moduleVersion), zuletzt der vier
      // Stationen (Auflage 1 — der Empfangspunkt bewertet Dokumente, diese Anzeige verlässt das
      // Gerät nie).
      '<p class="einst-hint modul-stand-satz">' + escapeHTML(moduleStandSatz(moduleStandBerechnen())) + '</p>' +
      // E4: beim letzten Öffnen ersetzte alte Ab-Werk-Kopien, sichtbar bis zum nächsten Öffnen.
      ((Array.isArray(_abWerkErsetztNamen) && _abWerkErsetztNamen.length) ? '<p class="einst-hint abwerk-fassung-ersetzt" id="einst-abwerk-fassung-ersetzt">' + escapeHTML(String(STRINGS.abWerkFassungErsetztText).replace('{namen}', listed(_abWerkErsetztNamen))) + '</p>' : '') +
      // Amtliche Codeliste selbst laden (U2-ADR-480): die Person bringt die Datei selbst mit, wie den OPS.
      (!officialList() ? '' : '<p class="einst-hint official-list-state">' + escapeHTML(officialListStateText()) + '</p>' +
      '<div class="einst-zeile"><button type="button" class="btn-sek" id="einst-official-list-load">' + escapeHTML(_officialListText('LadenKnopf')) + '</button></div>') +
      (_eingelassen.length ? (
        (_hatAusgefallene ? textElement('p', 'class="einst-hint"', STRINGS.modulAusgefallenHinweis) : '') +
        (_hatUngeprueftes ? textElement('p', 'class="einst-hint"', STRINGS.moduleUngeprueftHinweis) : '') +
        (_hatUnbekannte ? textElement('p', 'class="einst-hint"', STRINGS.modulHerkunftUnbekanntHinweis) : '') +
        '<ul class="einst-modulliste">' + _eingelassen.map((m) => {
          if (!m.ausgefallen && m.abWerk && m.titel) {
            return '<li>' + escapeHTML(STRINGS.modulZeileEingebaut.replace('{titel}', m.titel)) + '</li>';
          }
          const zusatz = m.nichtGewaehlt
            ? ' <span class="modul-nicht-gewaehlt">· ' + escapeHTML(STRINGS.erweiterungNichtVerwendetVermerk) + '</span>'
              + ' <span class="erweiterung-wirkung">· ' + escapeHTML(_modulWirkung(m.typ)) + '</span>'
              + (m.verlust && m.verlust.kaufbeleg ? _erweiterungVerlustHTML(m.verlust) : '')
              + (_erweiterungWahlMoeglich() && !EINLASS_NUR_GEPRUEFT ? ' <button type="button" class="btn-sek modul-verwenden" data-erweiterung-verwenden="'
                + escapeHTML(String(m.typ) + '|' + String(m.kennung == null ? '' : m.kennung)) + '">' + escapeHTML(STRINGS.erweiterungVerwendenKnopf) + '</button>' : '')
            : m.ausgefallen
            ? ' <span class="modul-ausgefallen">· ' + escapeHTML(STRINGS.modulAusgefallenZusatz) + '</span>'
              + ' <span class="modul-pruefstufe">· ' + escapeHTML(ablehnungsgrundSatz(m.typ, m.grund)) + '</span>'
            : m.herkunft === 'unbekannt'
              ? ' <span class="modul-pruefstufe">· ' + escapeHTML(STRINGS.modulPruefstufeUnbekanntZusatz) + '</span>'
            : !m.pruefstufe
              ? (m.verlust ? _erweiterungVerlustHTML(m.verlust)
                : ' <span class="modul-pruefstufe">· ' + escapeHTML(STRINGS.modulPruefstufeUnsigniertZusatz) + '</span>')
              : m.pruefstufe.indexOf('extern-geprueft:') === 0
                ? _erweiterungVerlustHTML(m.verlust, _externStufeZusatz(m.pruefstufe, m.herausgeberName))
                : ' <span class="modul-pruefstufe">· ' + escapeHTML(STRINGS.modulPruefstufeUngeprueftZusatz) + '</span>';
          // U2-ADR-267: dauerhaft, nicht nur im Bestätigungs-Dialog beim Einlassen — deckt auch
          // den signierten Weg ab, der dort keinen Dialog durchläuft (s. _modulTypUnwiederbringlichHinweis).
          const unwiederbringlich = _modulTypUnwiederbringlichHinweis(m.typ);
          const unwiederbringlichZeile = unwiederbringlich
            ? '<p class="einst-hint modul-unwiederbringlich">' + escapeHTML(unwiederbringlich) + '</p>' : '';
          const _datum = m.eingelassenAm ? datumKurz(m.eingelassenAm) : '—';
          const _zeile = m.titel
            ? STRINGS.modulZeileMitTitel.replace('{titel}', m.titel).replace('{datum}', _datum)
            : STRINGS.moduleUngeprueftZeile.replace('{name}', m.name).replace('{datum}', _datum);
          const teilweiseZeile = m.teilweiseErsetzt ? textElement('p', 'class="einst-hint modul-teilweise-ersetzt"', STRINGS.erweiterungTeilweiseErsetzt) : '';
          return '<li>' + escapeHTML(_zeile) + zusatz + _erweiterungEntfernenKnopfHTML(m, _eingelasseneAlle.indexOf(m)) + unwiederbringlichZeile + teilweiseZeile + '</li>';
        }).join('') +
        '</ul>') : '') +
      // Stufe C (14.12.2026): Angaben aus entfernten Erweiterungen, mit Herkunft, an derselben Stelle wie die Erweiterungen.
      _verwaisteAngabenHTML() +
      // Anzeigeregeln (U2-ADR-496 Nr. 4): nicht übernommene Vorlagen mit ihrem Grund, offen statt still.
      _angVorlagenNichtUebernommenHTML() +
      // U2-ADR-516: lokale Modelle stehen in einer eigenen Liste, schreibgeschützt und ohne Knopf.
      (_lokaleModelle.length ? '<ul class="einst-modulliste" id="einst-lokale-modelle">' + _lokaleModelle.map((lm) => {
        const stufe = !lm.stufe ? STRINGS.modulPruefstufeUnbekanntZusatz
          : lm.stufe === 'intern' ? String(STRINGS.modulPruefstufeGeprueftZusatz).replace('{rolle}', 'intern')
          : lm.stufe.indexOf('extern-geprueft:') === 0 ? _externStufeZusatz(lm.stufe, lm.herausgeberName)
          : STRINGS.modulPruefstufeUngeprueftZusatz;
        return '<li>' + escapeHTML(lm.name) + ' <span class="modul-pruefstufe">· ' + escapeHTML(stufe) + '</span>'
          + (lm.angabe ? ' <span class="erweiterung-wirkung">· ' + escapeHTML(String(STRINGS.lokalesModellHerkunftZusatz).replace('{herkunft}', lm.angabe)) + '</span>' : '')
          + '<p class="einst-hint">' + escapeHTML(STRINGS.modulWirkungLokalesModell) + '</p></li>';
      }).join('') + '</ul>' : ''),
      svgIcon(ICONS.globe, 'iconLanguage') + ' ');
  /* Rücknahme Stufe A (23.08.2026) — dieselbe Verschwinde-Regel wie beim Modul-Abschnitt darüber:
     kein Depot mit importierten Vorlagen, kein Abschnitt. Kein Leer-Kurzstatus nötig (D.4) — ist
     der Abschnitt da, ist er auch "vorhanden": der Leer-Fall zeigt gar keinen Abschnitt. */
  const _vorlagen = (typeof importierteVorlagenUebersicht === 'function') ? importierteVorlagenUebersicht() : [];
  const vorlagenAbschnitt = _vorlagen.length ? _einstAbschnittHTML('vorlagen', STRINGS.einstAbschnittVorlagen, STRINGS.einstAbschnittVorhanden,
      textElement('p', 'class="einst-hint"', STRINGS.vorlagenErklaerung) +
      /* Anzeigeregeln (anzeige.nach-anlass): die Liste ist nach Anlass geordnet, darum steht jeder Anlass als Zwischenüberschrift
         über seinen Vorlagen. Die Bezeichnung kommt aus dem Bereich, den die Vorlage trägt, kein fester Text im Kern. */
      _vorlagen.map((v) => {
        const i = _vorlagen.indexOf(v);
        const neuerAnlass = i === 0 || v.anlass !== _vorlagen[i - 1].anlass;
        const kopf = !neuerAnlass ? '' : (i === 0 ? '' : '</ul>')
          + (v.anlass ? '<p class="einst-label">' + escapeHTML(v.anlass) + '</p>' : '')
          + '<ul class="einst-vorlagenliste">';
        const zeile = STRINGS.vorlagenZeile
          .replace('{titel}', v.titel).replace('{anbieter}', v.anbieterName || '—')
          .replace('{datum}', v.angelegtAm ? datumKurz(v.angelegtAm) : '—')
          .replace('{n}', String(v.feldAnzahl));
        const widerrufHinweis = v.widerrufen
          ? ' <span class="vorlagen-widerrufen">' + escapeHTML(satzMit(STRINGS.vorlagenWiderrufenZusatz, { grund: v.widerrufen.grund || '—' })) + '</span>'
          // Ablauf nur zeigen, wenn kein Widerruf da ist — derselbe Vorrang wie am Dokument
          // selbst (Zeile ~37469), ein Zustand, keine zwei widersprüchlichen Hinweise.
          : (v.abgelaufen
            ? ' <span class="vorlagen-abgelaufen">' + escapeHTML(satzMit(STRINGS.vorlagenAbgelaufenZusatz, { datum: v.abgelaufen.gueltigBis ? datumKurz(v.abgelaufen.gueltigBis) : '—' })) + '</span>'
            : '');
        return kopf + '<li>' + escapeHTML(zeile) + widerrufHinweis +
          ' <button type="button" class="btn-mini btn-mini-warnung" data-vorlage-leeren="' + escapeHTML(v.id) + '">' +
          escapeHTML(STRINGS.vorlagenLeerenKnopf) + '</button></li>';
      }).join('') +
      '</ul>'
  ) : '';
  const pwaBlockHtml = _installBlockHTML();
  const pwaAbschnitt = pwaBlockHtml ? _einstAbschnittHTML('pwa', STRINGS.einstAbschnittPwa, STRINGS.einstAbschnittVorhanden,
      '<div class="vd-install-block-host" id="einst-install-block">' + pwaBlockHtml + '</div>'
  ) : '';
  // D.4: dieselbe Fälligkeit steuert BEIDE Stellen — die <summary> (Kurzstatus, sofort sichtbar,
  // ohne Aufklappen) und den bestehenden Absatz im Körper (unverändert). Einmal berechnet statt
  // zweimal aufgerufen.
  const _ueberFaellig = versionHinweisFaellig(new Date());
  const _ueberKurzstatus = _ueberFaellig ? STRINGS.einstUeberVersionAltKurz : fassungAnzeige();   // volle Nummer; vorher nur der Name (VERSION-OHNE-FASSUNGSNUMMER)
  return '<div class="einst">' +
    // Barrierefreiheit (Schrift, Kontrast, Nacht; Vorlesen bleibt in der Leiste im Kopf) steht als erster Abschnitt, ein einfaches <section> OHNE <details> — Abnahme: dieser
    // Abschnitt bleibt immer offen sichtbar, kein zusätzlicher Klick vor den Schaltern.
    '<section class="einst-abschnitt"><h4 title="' + escapeHTML(STRINGS.a11yLeisteLabel) + '">' + STRINGS.einstAbschnittBf + '</h4>' +
      '<div class="einst-zeile"><span class="einst-label">' + STRINGS.einstSchriftgroesse + '</span>' +
        '<div class="einst-knopfreihe" id="einst-schrift" role="group" aria-label="' + escapeHTML(STRINGS.a11ySchrift) + '">' +
          '<button type="button" class="einst-opt' + aktiv(skala === '') + '" data-fs="">' + STRINGS.einstSchriftStandard + '</button>' +
          '<button type="button" class="einst-opt' + aktiv(skala === 'fs-medium') + '" data-fs="fs-medium">' + STRINGS.einstSchriftMittel + '</button>' +
          '<button type="button" class="einst-opt' + aktiv(skala === 'fs-large') + '" data-fs="fs-large">' + STRINGS.einstSchriftGross + '</button>' +
        '</div></div>' +
      '<div class="einst-zeile"><span class="einst-label">' + STRINGS.einstKontrast + '</span>' +
        '<button type="button" class="einst-schalter" id="einst-kontrast" aria-pressed="' + (kontrastAn ? 'true' : 'false') + '" aria-label="' + escapeHTML(STRINGS.einstKontrast) + '" title="' + escapeHTML(STRINGS.a11yKontrast) + '">' +
          '<span class="einst-schalter-spur"><span class="einst-schalter-knopf"></span></span></button></div>' +
      '<div class="einst-zeile"><span class="einst-label">' + STRINGS.einstNacht + '</span>' +
        '<button type="button" class="einst-schalter" id="einst-nacht" aria-pressed="' + (nachtAn ? 'true' : 'false') + '" aria-label="' + escapeHTML(STRINGS.einstNacht) + '" title="' + escapeHTML(STRINGS.a11yNacht) + '">' +
          '<span class="einst-schalter-spur"><span class="einst-schalter-knopf"></span></span></button></div>' +
    '</section>' +
    moduleAbschnitt +
    vorlagenAbschnitt +
    // Wartung: Wiederherstellen (U2-ADR-058, 4a §4; U2-ADR-508 17.09.2026). Der offene JSON-
    // Vollexport-Knopf ist entfernt — eine unverschlüsselte Volldatei war von einer Weitergabe
    // nicht zu unterscheiden (Fund am U2-ADR-102-Untersagungs-Gate). Umzug/Sicherung läuft über
    // den verschlüsselten Depot-Download („Sicherungskopie erstellen"); Wiederherstellen (Import
    // einer bereits vorhandenen offenen Datei) bleibt, s. docs/adr/…-offener-json-vollexport-entfernt.
    _einstAbschnittHTML('export', STRINGS.einstAbschnittExport, null,
      // Abnahme 28.09.2026: warum der Browser fragen kann und was „Erlauben“ bewirkt — dauerhaft, für jeden Browser.
      (internerSpeicherModus() ? '<p class="einst-hint" id="einst-dauerspeicher">' + escapeHTML(STRINGS.speicherDauerHinweis) + '</p>' : '') +
      // B-01 (U2-ADR-474): der Handgriff, den die Speicher-Sätze nennen, in beiden Speicher-Modi (vorher nur im internen) — EIN Knopf,
      // gleiche Beschriftung, gleiche Funktion wie der Menüpunkt. Im internen Modus wie bisher immer, im Datei-Modus mit offenem Depot.
      (!internerSpeicherModus() && !data ? '' : '<button type="button" class="btn btn-sek" id="einst-sicherungskopie">' + svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS[SPEICHERMODELL_HANDGRIFF]) + '</button> ') +
      (!data ? '' : '<button type="button" class="btn btn-sek" id="einst-sicherung-pruefen">' + escapeHTML(STRINGS.sicherungPruefenMenuepunkt) + '</button> ') +
      (!data || imSubKontext() || imVorschau() ? '' : '<button type="button" class="btn btn-sek" id="einst-pod-sicherung">' + escapeHTML(STRINGS.podSicherungKnopf) + '</button> ') +
      textElement('p', 'class="einst-hint"', STRINGS.einlesenHinweis) +
      '<button type="button" class="btn btn-sek" id="einst-import">' + svgIcon(ICONS.fileText) + ' ' + escapeHTML(STRINGS.einlesenKnopf) + '</button>' +
      // Die Übernahme aus der alten App ist eine Zeile in den Einstellungen, nicht ein Weg der Seite „Einlesen“ (Konzept 31.10.2026, Umbau U-3).
      (!data || !importFormatWithRole('earlier-app') ? '' : '<div class="einst-zeile"><button type="button" class="btn btn-sek" id="einst-beta-uebernehmen" data-iz-beta="1">' + svgIcon(ICONS.fileText) + ' ' + escapeHTML(importFormatWithRole('earlier-app').label) + '</button></div>') +
      // Wegweiser: der Gesamt-Export (PDF/Karte/QR) lebt jetzt in „Daten herausgeben".
      textElement('p', 'class="einst-hint vd-abstand-3"', STRINGS.einstGesamtExportWegweiser) +
      '<div id="einst-ablageort"></div>'   // U2-ADR-031 Nachtrag: gemerkter Speicherort, nachgeladen
    ) +
    // Passwort ändern (U2-ADR-095, Beschluss A). Bewusst hier und nicht in einem eigenen
    // Menü: der Wechsel ist eine ruhige Einstellung, kein Notfall-Weg. Im Sub-Kontext und in
    // der Vorschau nicht angeboten — dort trägt der Knopf keine Bedeutung (Auflage 2).
    // D.4: kein Kurzstatus — "gesetzt/nicht gesetzt" wäre hier keine hilfreiche Aussage.
    ((imVorschau() || imSubKontext()) ? '' :
      _einstAbschnittHTML('passwort', STRINGS.pwWechselAbschnitt, null,
        '<button type="button" class="btn btn-sek" id="einst-pw-wechseln">' + svgIcon(ICONS.shield) + ' ' +
          escapeHTML(STRINGS.pwWechselKnopf) + '</button>' +
          // Anlegen: Schreibweise (24.11.2026): das leere Passwort-Blatt jederzeit; das Passwort selbst wird nie wieder angezeigt.
          ((at) => (at ? ' <button type="button" class="btn btn-sek" id="einst-pw-blatt">' + escapeHTML(at.button) + '</button>' : ''))(handSheetAt('settings-password'))
      )) +
    // U2-ADR-430 Ziffer 6 und 7: einrichten, neu einrichten, entfernen — und der Zustand in einem Satz.
    ((imVorschau() || imSubKontext()) ? '' : whcAbschnittHTML()) +
    /* F5 Zug 2 (21.08.2026): der Abschnitt „Vertrauensperson" ist entfallen. Die Frage, die er
       beantwortete — wer darf etwas sehen —, beantworten jetzt allein die Empfängerkreise; er
       stand ohnehin direkt über ihnen. Der Ort-Hinweis, den er anzeigte, wird im Fach-Dialog
       geschrieben und am Anmeldeschirm gelesen.
       Empfängerkreise (U2-ADR-156): im Sub-Kontext und in der Vorschau nicht angeboten; dort
       gehört das Depot nicht der Bedienenden. Details+Kurzstatus jetzt in
       empfaengerkreiseAbschnittHTML() selbst (D.4). */
    // Ausnahme Demo (26.09.2026): in der Vorführung gehört das Beispiel niemandem — die Demo „Sub-Depot“ zeigt gerade, wer welchen
    // Teil bekommt. Ausgaben bleiben dort gesperrt (ansehen statt herunterladen), wie jede Ausgabe der Vorführung.
    (((imVorschau() && !imVorfuehrung()) || imSubKontext()) ? '' : empfaengerkreiseAbschnittHTML()) +
    ((imVorschau() || imSubKontext() || !data) ? '' : bedingungAbschnittHTML()) +
    // Der Schnellstart (U2-ADR-124 Zug 3) stand hier bis 21.11.2026; er ist eine Anleitung, keine Einstellung, und steht
    // seitdem in der Hilfe-Übersicht (schnellstartHTML(), Probe tests/adr124-zug3-schnellstart.test.js).
    pwaAbschnitt +
    // D.4: Kurzstatus zeigt die Version SOFORT (ohne Aufklappen); ist ein Versions-Hinweis fällig
    // (versionHinweisFaellig, unverändert), sagt der Kurzstatus das statt der reinen Versionsnummer.
    _einstAbschnittHTML('ueber', STRINGS.einstAbschnittUeber, _ueberKurzstatus,
      '<div class="einst-zeile"><span class="einst-label">' + STRINGS.einstVersion + '</span><span class="einst-wert">' + escapeHTML(fassungAnzeige()) + '</span></div>' +
      '<div class="einst-zeile"><span class="einst-label">' + STRINGS.einstBuildDatum + '</span><span class="einst-wert">' + escapeHTML(datumKurz(BUILD_DATUM)) + '</span></div>' +
      // Fingerabdruck der laufenden Schale (Befund SCHALE-OHNE-INTEGRITAETSNACHWEIS): nach dem Zeichnen eingetragen, s. Anfang von einstellungenHTML.
      '<div class="einst-zeile"><span class="einst-label">' + escapeHTML(STRINGS.einstFingerabdruck) + '</span><span class="einst-wert" data-schale-fingerabdruck="1">' + escapeHTML(STRINGS.einstFingerabdruckNurGehostet) + '</span></div>' +
      // Befund BUILD-SHA256-LEERVERSPRECHEN (10.10.2026): der Ort der Prüfsumme, nicht ein Wert in der Datei. Nur unter der eigenen
      // Marke — das Register der Fassungen kennt die vier Vivodepot-Produkte; ein Partnerprodukt hat andere Bytes (wie der Quellcode-Link).
      (_markeIstEingebaut(_markeName())
        // EINSTELLUNGEN-PRUEFSUMME-SATZSTUECK (23.11.2026): ein ganzer Satz im Fließtext statt eines Satzstücks in der Festbreiten-Spalte
        // (dort brach word-break mitten im Wort, „D atei“). Probe: tests/einstellungen-pruefsumme-satz.test.js.
        ? '<p class="einst-hint" data-einst-pruefsumme="1">' + escapeHTML(STRINGS.einstPruefsummeSatz) + '</p>'
        : '') +
      '<div class="einst-zeile"><span class="einst-label">' + STRINGS.einstLizenz + '</span><span class="einst-wert">' + escapeHTML(STRINGS.einstLizenzWert) + '</span></div>' +
      // Ehrlicher Stand-Satz (Versionsanzeige, 16.07.2026) — host-unabhängig,
      // rein lokal aus BUILD_VERSION/BUILD_DATUM gerendert, funktioniert auch aus file://.
      '<p class="einst-hint">' + escapeHTML(STRINGS.einstVersionStandSatz.replace('{version}', fassungAnzeige()).replace('{datum}', datumKurz(BUILD_DATUM))) + ' ' +
        // Als Datei aktualisiert sich die Anwendung nicht; gehostet übernimmt sie neue Fassungen von selbst (Service Worker, U2-ADR-190).
        escapeHTML(_istDateiHerkunft() ? STRINGS.einstVersionNichtVonSelbst : STRINGS.einstVersionVonSelbst) + '</p>' +
      // Versions-Hinweis (Aufräumen Teil 3) — rein lokal aus BUILD_DATUM gerechnet. Ist die App
      // älter als ~6 Monate, ein ruhiger Hinweis; sonst nur die Aktuell-Zeile. „Nach neuer Version
      // suchen" ist der EINZIGE bewusste Netz-Schritt (öffnet die Website in neuem Tab).
      (_ueberFaellig
        ? '<p class="einst-version-hinweis">' + svgIcon(ICONS.alertTriangle, 'iconText') + ' ' + escapeHTML(STRINGS.einstVersionAltHinweis.replace('{datum}', datumKurz(BUILD_DATUM))) + '</p>'
        : textElement('p', 'class="einst-hint"', STRINGS.einstVersionAktuell)) +
      // White Label ohne Aktualisierungs-Adresse (16.09.2026): kein Knopf, der nach außen führt.
      (_markeAktualisierungen()
        ? '<button type="button" class="btn btn-sek" id="einst-version-suchen">' + svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.einstVersionSuchenKnopf) + '</button>' +
          textElement('p', 'class="einst-hint"', STRINGS.einstVersionSuchenHinweis)
        : '') +
      // Service-Worker-Update-Sackgasse (31.08.2026) — eigener, sofortiger Weg für die
      // installierte/gehostete Schale (Geräte-Befund: eine sehr alte Installation ohne diesen
      // Mechanismus bleibt für IMMER auf ihrem Stand; ab hier — der Version mit diesem Knopf —
      // hat jede Installation wenigstens einen aktiven, bewussten Sofort-Check statt nur auf den
      // nächsten Fokus-Wechsel zu warten). Nur sichtbar, wenn _swRegistrierenErlaubt() true ist
      // (gehostet, kein file://) — auf der offenen Datei ohne Installation gäbe es nichts zu prüfen.
      (_swRegistrierenErlaubt()
        ? '<button type="button" class="btn btn-sek" id="einst-sw-pruefen">' + svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.einstSwPruefenKnopf) + '</button>' +
          textElement('p', 'class="einst-hint"', STRINGS.einstSwPruefenHinweis)
        : '') +
      // Versions-Check (U2-ADR-097 §1, 09.12.2026): nur gehostet (der Abruf läuft im Service Worker, die Datei-Fassung hat
      // keinen) und nur, wenn die Marke eine Fassungsquelle nennt. Das Ergebnis meldet ein Hinweis, s. _fassungPruefen.
      (_swRegistrierenErlaubt() && _markeFassungsquelle()
        ? '<button type="button" class="btn btn-sek" id="einst-fassung-pruefen">' + svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.einstFassungPruefenKnopf) + '</button>' +
          textElement('p', 'class="einst-hint"', STRINGS.einstFassungPruefenHinweis)
        : '') +
      // „Anwendung als Datei erhalten“ (12.10.2026, Befund ANWENDUNG-ALS-DATEI-OHNE-WEG): der eine Weg von der gehosteten Fassung
      // zur Anwendung als Datei. Ein Link, dem die Person folgt, kein eigener Abruf: der Dienst beantwortet den Schalter mit der
      // geltenden Fassung als Anhang und nennt die Fassung im Dateinamen; sw.js lässt ihn durch (istAnwendungAlsDatei). Relativ,
      // nur der Abfrageteil — der Kern kennt keine Adresse des Dienstes. Als Datei geöffnet entfällt der Eintrag.
      // Ohne Netz (Teil C Nr. 28, 07.11.2026): der Abruf braucht den Dienst. Statt des Links steht dann derselbe Eintrag als
      // deaktivierter Knopf mit dem Zeichen „ohne Verbindung“; kommt die Verbindung zurück, steht wieder der Link
      // (_anwendungAlsDateiNetzSetzen). Kein zusätzlicher Satz, und offline entsteht keine Datei.
      (_swRegistrierenErlaubt() ? '<a' + (_ohneNetz() ? ' hidden=""' : '') + ' class="btn btn-sek" id="einst-anwendung-als-datei" href="?datei=1" download="">' + svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.anwendungAlsDateiKnopf) + '</a>' +
          '<button type="button" class="btn btn-sek" id="einst-anwendung-als-datei-aus" disabled="" aria-disabled="true"' + (_ohneNetz() ? '' : ' hidden=""') + '>' + svgIcon(ICONS.wifiOff) + ' ' + escapeHTML(STRINGS.anwendungAlsDateiKnopf) + '</button>' +
          textElement('p', 'class="einst-hint"', STRINGS.anwendungAlsDateiHinweis)
        : '') +
      '<div class="einst-update-anleitung"><div class="einst-update-titel">' + escapeHTML(STRINGS.einstUpdateAnleitungTitel) + '</div>' +
        '<ol class="einst-update-schritte"><li>' + escapeHTML(STRINGS.einstUpdateSchritt1) + '</li>' +
          '<li>' + escapeHTML(STRINGS.einstUpdateSchritt2) + '</li>' +
          '<li>' + escapeHTML(STRINGS.einstUpdateSchritt3) + '</li></ol></div>'
    ) +
    // D.4: kein Kurzstatus — Anbieter/Kontakt/Haftungshinweis ändern sich nie je Depot. Der Herkunftsort selbst (data-herkunftsort) steht seit dem
    // Umzug auf der Seite „Über und Hinweise“ (U2-ADR-400, Nachtrag 30.10.2026); dieser Abschnitt weist nur dorthin.
    _einstAbschnittHTML('recht', STRINGS.einstAbschnittRecht, null,
      '<p class="einst-zeile"><button type="button" class="btn btn-sek" id="einst-ueber-hinweise">' + escapeHTML(STRINGS.ueberHinweiseTitel) + '</button></p>'
    ) +
  '</div>';
}

// Markiert in einer Knopfreihe genau einen Knopf als aktiv (Schrift).
function markiereAktiv(reihe, knopf) {
  reihe.querySelectorAll('button').forEach(b => b.classList.remove('aktiv'));
  knopf.classList.add('aktiv');
}

function verdrahteEinstellungen() {
  // D.4 (Rest-Sichten, 26.08.2026): auf/zu jedes <details>-Abschnitts im _einstOffenSchluessel-
  // Gedächtnis festhalten — flowEinstellungen() rendert nach jeder Empfängerkreis-Handlung und
  // nach jedem Modul-Einlass den ganzen Modal-Körper neu (s. Kommentar bei _einstOffenSchluessel);
  // ohne diese Verdrahtung fiele der gerade benutzte Abschnitt dabei immer auf "zu" zurück.
  for (const det of Array.from(document.querySelectorAll('.einst-abschnitt[data-einst-key]') || [])) {
    det.addEventListener('toggle', () => {
      const schluessel = det.getAttribute('data-einst-key');
      if (det.open) _einstOffenSchluessel.add(schluessel);
      else _einstOffenSchluessel.delete(schluessel);
    });
  }
  const schrift = document.getElementById('einst-schrift');
  if (schrift) schrift.querySelectorAll('[data-fs]').forEach(b => {
    b.onclick = () => { setzeSchriftSkala(b.getAttribute('data-fs')); markiereAktiv(schrift, b); };
  });
  const kontrast = document.getElementById('einst-kontrast');
  if (kontrast) kontrast.onclick = () => { toggleHtmlKlasse('high-contrast'); a11ySchalterSpiegeln(); };
  const nacht = document.getElementById('einst-nacht');
  if (nacht) nacht.onclick = () => { toggleHtmlKlasse('dark-mode'); a11ySchalterSpiegeln(); };
  // Der Abschnitt „Anbieter“ weist auf die Seite „Über und Hinweise“: Dialog schließen, Seite öffnen (nur mit offener Anwendung).
  const ueberHinweise = document.getElementById('einst-ueber-hinweise');
  if (ueberHinweise) ueberHinweise.onclick = () => { const ok = document.getElementById('m-ok'); if (ok) ok.click(); oeffneUeberHinweise(); };
  /* Glied 5 — die Tür zum Einlassweg. Die Datei wird HIER gelesen und geht direkt in
     `modulEinlassen`; sie verlässt das Gerät nicht und wird nirgends zwischengelagert. */
  const officialListButton = document.getElementById('einst-official-list-load');
  if (officialListButton) officialListButton.onclick = () => _officialListLoadDialog();
  const sprachWahl = document.getElementById('einst-sprache');
  if (sprachWahl) sprachWahl.onchange = () => { if (textsatzSpracheWaehlen(sprachWahl.value)) flowEinstellungen(); };
  const modKnopf = document.getElementById('einst-modul-einlassen');
  const modDatei = document.getElementById('einst-modul-datei');
  if (_erweiterungWahlMoeglich() && modKnopf && modDatei) {
    modKnopf.onclick = () => modDatei.click();
    modDatei.onchange = () => {
      const f = modDatei.files && modDatei.files[0];
      if (!f) return;
      if (eingangDateiZuGross(f)) { modDatei.value = ''; ui.toast(STRINGS.importDateiZuGross, 'fehler'); return; }
      const leser = new FileReader();
      leser.onload = async () => {
        const roh = String(leser.result || '');
        /* Zug 4 ("Zertifikatsbetrieb", 23.08.2026): additiv-tolerant, wie beim
           Vorlagen-Import (_importEingabeAufteilen) — trägt die Datei ein signiertes Bundle
           (providerCredentialJws + modulSignaturJws), geht sie über den geprüften Weg und
           bekommt eine kryptografisch belegte Anbieterkennung; sonst bleibt der bisherige,
           unveränderte Selbst-Einlass. Kein zweiter Datei-Dialog, keine zweite Tür. */
        let signiertesBundle = null;
        let signierteListe = null;   // eine Vorlage aus mehreren signierten Bündeln, s. modulBuendelListeEinlassenGeprueft
        const getrimmt = roh.trim();
        if (getrimmt.charAt(0) === '[') {
          try {
            const geparst = JSON.parse(getrimmt);
            if (Array.isArray(geparst)) signierteListe = geparst;
          } catch (e) { /* kein JSON — bleibt der bisherige Weg */ }
        }
        if (getrimmt.charAt(0) === '{') {
          try {
            const geparst = JSON.parse(getrimmt);
            if (geparst && typeof geparst.providerCredentialJws === 'string' && typeof geparst.modulSignaturJws === 'string') {
              signiertesBundle = geparst;
            }
          } catch (e) { /* kein JSON — bleibt der bisherige Weg */ }
        }
        if (signierteListe) { modDatei.value = ''; _moduleEinlassWirken(await modulBuendelListeEinlassenGeprueft(signierteListe)); return; }
        modDatei.value = '';
        if (signiertesBundle) { _moduleEinlassWirken(await modulEinlassenGeprueft(roh)); return; }
        /* Einlass nur geprüft (29.11.2026): ohne Bündel geht der Inhalt ohne Rückfrage an die Prüfstelle. Sie lässt nur ein
           inhaltsgleiches Ab-Werk- oder Vor-Depot-Modul ein und weist alles andere ab. */
        _moduleEinlassWirken(modulEinlassen(roh));
      };
      leser.readAsText(f);
    };
  }
  // Stufe C: ein Knopf entfernt eine Erweiterung (Wert „typ|kennung“), der andere löscht Angaben (Wert: Bereich).
  for (const el of Array.from(document.querySelectorAll('[data-sc]') || [])) {
    const [art, stelle] = el.dataset.sc.split('|');
    el.onclick = () => (art === _TERMS_SECTION ? _termsLift() : art ? flowErweiterungEntfernen(+stelle) : flowVerwaisteAngabenLoeschen(+stelle));
  }
  for (const el of Array.from(document.querySelectorAll('[data-erweiterung-verwenden]') || [])) {
    el.onclick = () => {
      const [typ, kennung] = String(el.getAttribute('data-erweiterung-verwenden') || '').split('|');
      const module = nichtGewaehlteDepotModule().filter((g) => g.typ === typ && String(g.kennung == null ? '' : g.kennung) === kennung).map((g) => g.modul);
      if (depotModuleWaehlen(module)) flowEinstellungen();
    };
  }
  // Wartung — Wiederherstellen (U2-ADR-058). Der Sichern(JSON)-Knopf ist entfernt (U2-ADR-508,
  // 17.09.2026). Die depot-weiten Gesamt-Exporte (Gesamt-PDF/Karte/QR) sind in die
  // Herausgeben-Tür gewandert → Handler dort.
  const eimp = document.getElementById('einst-import');
  if (eimp) eimp.onclick = () => flowEinlesen();
  const ebeta = document.getElementById('einst-beta-uebernehmen');
  if (ebeta) ebeta.onclick = () => flowImportDatei(importFormatWithRole('earlier-app').id);
  try { _ablageortEinstellungZeigen(); } catch (_) {}   // U2-ADR-031 Nachtrag
  const esk = document.getElementById('einst-sicherungskopie');
  if (esk) esk.onclick = () => sicherungskopieErstellen();
  const esp = document.getElementById('einst-sicherung-pruefen');   // die Sicherung zur Probe öffnen, neben dem Sichern
  if (esp) esp.onclick = () => { flowSicherungPruefen().catch(() => {}); };
  const epod = document.getElementById('einst-pod-sicherung');
  if (epod) epod.onclick = () => { podSicherungAblegen().catch(() => {}); };
  // Passwort ändern (U2-ADR-095) — der Knopf existiert nur im Anker-Kontext (s. einstellungenHTML).
  const pwW = document.getElementById('einst-pw-wechseln');
  if (pwW) pwW.onclick = () => flowPasswortWechseln();
  const whcE = document.getElementById('einst-whc-einrichten');
  if (whcE) whcE.onclick = () => whcCodeZeigen(null);
  const whcX = document.getElementById('einst-whc-entfernen');
  if (whcX) whcX.onclick = () => _whcEntfernenFragen();
  _handSheetButtonWire('einst-pw-blatt', 'settings-password');
  _handSheetButtonWire('einst-whc-blatt', 'settings-code');
  // Vertrauensperson einrichten (U2-ADR-062) — Stufe-2-Angehörigen-Cache anlegen/aktualisieren/entfernen.
  // Empfängerkreise (U2-ADR-156) — ein Knopf zum Anlegen, drei je Zeile.
  _bedingungAuswahlVerdrahten();
  const kreisNeu = document.getElementById('einst-kreis-anlegen');
  if (kreisNeu) kreisNeu.onclick = () => flowEmpfaengerkreisBearbeiten(null);
  for (const el of Array.from(document.querySelectorAll('[data-kreis-datei]') || [])) {
    el.onclick = () => flowEmpfaengerkreisDatei(el.getAttribute('data-kreis-datei'));
  }
  for (const el of Array.from(document.querySelectorAll('[data-kreis-qr]') || [])) {
    el.onclick = () => flowEmpfaengerkreisQr(el.getAttribute('data-kreis-qr'));
  }
  for (const el of Array.from(document.querySelectorAll('[data-kreis-verengt-gesehen]') || [])) {
    el.onclick = async () => { await empfaengerkreisVerengtGesehen(el.getAttribute('data-kreis-verengt-gesehen')); flowEinstellungen(); };
  }
  for (const el of Array.from(document.querySelectorAll('[data-kreis-identitaet-freigeben]') || [])) {
    el.onclick = () => flowEmpfaengerkreisBearbeiten(el.getAttribute('data-kreis-identitaet-freigeben'), ['bereich:' + _BEREICH_ORTE.person]);
  }
  for (const el of Array.from(document.querySelectorAll('[data-kreis-aendern]') || [])) {
    el.onclick = () => flowEmpfaengerkreisBearbeiten(el.getAttribute('data-kreis-aendern'));
  }
  for (const el of Array.from(document.querySelectorAll('[data-kreis-entfernen]') || [])) {
    el.onclick = () => flowEmpfaengerkreisEntfernen(el.getAttribute('data-kreis-entfernen'));
  }
  // Rücknahme Stufe B — dieselbe Verdrahtungsstelle wie die Empfängerkreise daneben.
  for (const el of Array.from(document.querySelectorAll('[data-vorlage-leeren]') || [])) {
    el.onclick = () => flowVorlageWerteLeeren(el.getAttribute('data-vorlage-leeren'));
  }
  for (const el of Array.from(document.querySelectorAll('[data-kreis-fach]') || [])) {
    el.onclick = () => flowEmpfaengerkreisFach(el.getAttribute('data-kreis-fach'));
  }
  for (const el of Array.from(document.querySelectorAll('[data-kreis-fach-weg]') || [])) {
    el.onclick = () => flowEmpfaengerkreisFachEntfernen(el.getAttribute('data-kreis-fach-weg'));
  }
  // Aufräumen Teil 3 — „Nach neuer Version suchen": der EINZIGE, bewusste Netz-Schritt. Öffnet
  // die Website in einem NEUEN Tab. Kein automatischer Fetch, kein Hintergrund-Netz. Wir sagen
  // dem Menschen vorher klar, dass er jetzt online geht.
  const evs = document.getElementById('einst-version-suchen');
  if (evs) evs.onclick = () => {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.einstVersionOnlineHinweis, 'info');
    _aktualisierungsSeiteOeffnen();
  };
  // Service-Worker-Update-Sackgasse (31.08.2026) — der Sofort-Check-Knopf. Die Logik
  // selbst steckt in _swSofortPruefen() (bei den anderen SW-Funktionen weiter unten), NICHT hier
  // inline — jeder navigator.serviceWorker-Zugriff bleibt so innerhalb der bekannten, benannten
  // SW-Funktionen (U2-ADR-097 §10, mit Isolations-Probe).
  const swp = document.getElementById('einst-sw-pruefen');
  if (swp) swp.onclick = _swSofortPruefen;
  const fsp = document.getElementById('einst-fassung-pruefen');
  if (fsp) fsp.onclick = _fassungPruefen;
  _installKnopfVerdrahten();   // PWA-Install-Knopf im Einstellungen-Abschnitt (W-8, Zug 5) — nur vorhanden, wenn gehalten
}

/* U2-ADR-267 (04.09.2026) — DIE EINE STELLE, die entscheidet, ob ein Register-Typ den
   Unerreichbar-Hinweis bekommt. Gemessen, nicht angenommen: von den zehn EINLASS_REGISTER-
   Typen halten nur `bereich`, `situation`, `wizard`(über sein Ziel) und `institutionsArt`
   (indirekt) je Bürger-Werte; von diesen hat NUR `situation` keine Rettung — `bereich` rettet
   verwaiste Werte nach `bereicheVerwaist` (`_bereicheVerwaisteRetten`), `wizard` erbt das
   Schicksal seines Ziel-Sektors/seiner Ziel-Situation (kein eigenes Risiko), `institutionsArt`
   verliert nur ein Label, der Rohwert bleibt immer sichtbar/exportfähig. Ein Warnsatz bei
   `bereich` wäre der Fehlalarm, der die Aussage bei `situation` entwertet — deshalb NICHT
   „alle wertehaltenden Register", sondern genau eins.
   ÄNDERT SICH DAS (kommt die situation-Rettung, wörtlicher Spiegel von
   `_bereicheVerwaisteRetten` — s. ADR): hier auf `null` setzen, nirgends sonst im Code. Zwei
   Aufrufstellen lesen diese eine Funktion: der Bestätigungs-Dialog auf dem unsignierten
   Einlassweg (`verdrahteEinstellungen`, Typ ist dort vor dem Schreiben bekannt) und die
   dauerhafte Modul-Zeile in den Einstellungen (`einstellungenHTML`, deckt zusätzlich den
   signierten Weg ab, der den Typ erst nach dem Schreiben kennt). */
function _modulTypUnwiederbringlichHinweis(typ) {
  return typ === 'situation' ? STRINGS.modulEinlassenUnwiederbringlichSituation : null;
}
