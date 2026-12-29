/* LESE-FASSUNG:END */
function herkunftsortHTML() {
  const datenschutz = DATENSCHUTZ_LINK && (DATENSCHUTZ_LINK[textsatzSpracheAktiv()] || DATENSCHUTZ_LINK[_textsatzSpracheEingebaut()]);
  return '<div class="herkunftsort" data-herkunftsort="1">' +
    '<p class="herkunft-urheberin">' + escapeHTML(labelled(STRINGS.herkunftUrheberin, URHEBER_LESEN.name + ' · ' + URHEBER_LESEN.ort)) + '</p>' +
    '<p class="herkunft-lizenz">' + escapeHTML(labelled(STRINGS.herkunftLizenzLabel, URHEBER_LESEN.lizenz)) + '</p>' +
    (HERKUNFT_LINK ? '<p><a class="herkunft-impressum-link" href="' + escapeHTML(HERKUNFT_LINK) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(STRINGS.herkunftImpressumLink) + '</a></p>' : '') +
    (DATENSCHUTZ_LINK ? '<p><a class="herkunft-datenschutz-link" href="' + escapeHTML(datenschutz) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(STRINGS.herkunftDatenschutzLink) + '</a></p>' : '') +
  '</div>';
}
/* M-2 (22.11.2026): die Fassung, nach der eine Rückfrage fragt; aus dem Kern (Region LESE-FASSUNG, tools/lese-fassung-schreiben.js).
   Sie steht unter dem Herkunftsort, nicht darin: der Herkunftsort trägt nur seine festen Angaben (Invariante 34.7). */
function leseFassungHTML() {
  return '<p class="lese-fassung" data-lese-fassung="1">' + escapeHTML(STRINGS.herkunftFassung.replace('{fassung}', LESE_FASSUNG.name).replace('{datum}', datumKurz(LESE_FASSUNG.datum))) + '</p>';
}
function hilfeEmpfaengerinHTML() {
  const fragen = hilfeEmpfaengerinModell();
  return '<div class="bereich-kopf"><h1 class="vd-h1">' + escapeHTML(STRINGS.hilfeEmpfaengerinTitel) + '</h1></div>' +
    fragen.map((f) => '<div class="hilfe-frage"><h2 class="vd-h2">' + escapeHTML(f.frage) + '</h2><p>' + escapeHTML(f.antwort) + '</p></div>').join('') +
    herkunftsortHTML();
}

/* Einheitlicher Produktkopf (v847, wie Studio, Schlüssel teilen und VC-Issuer): neben dem Produktnamen ein Link zur Seite der
   Marke. Die Adresse kommt aus der Domain der Marke (_markeDomain: angedocktes Branding, sonst die eingebaute), nie als festes
   Literal (tools/marken-adressen-pruefen.js). Eine Domain aus einer fremden Datei ist Eingabe: nur ein reiner Hostname wird ein
   Link, sonst gibt es keinen. */
const _MARKE_HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
function topbarMarkeLinkHTML() {
  const domain = _markeDomain();
  if (!_MARKE_HOST.test(domain)) return '';
  return '<a class="tb-marke-link" href="' + escapeHTML('https://' + domain + '/') + '" target="_blank" rel="noopener noreferrer">'
    + escapeHTML(domain) + ' ' + escapeHTML(uiGlyph('external')) + '</a>';
}
function topbarHTML(titel, mitSchliessen) {
  // Sprunglink (WCAG 2.4.1) vor der Topbar; jede Sicht mit Topbar trägt <main id="content" tabindex="-1"> (wireTopbar).
  return '<a class="sprunglink" id="sprunglink" href="#content">' + escapeHTML(STRINGS.sprunglinkText) + '</a>' +
    '<header class="topbar vd-kopfleiste">' +
    // Geschütztes Leerzeichen vor dem Punkt: bricht der Titel um, bleibt der Punkt hinter der Marke (GL 03.11.2026).
    '<div class="tb-titel">' + escapeHTML(_markeName() + '\u00a0· ' + STRINGS.topbarLesen) + '</div>' + topbarMarkeLinkHTML() +
    '<div class="tb-mitte">' + escapeHTML(titel || '') + '</div>' +
    '<div class="tb-aktionen">' +
      (hilfeEmpfaengerinModell().length ? '<button class="btn btn-sek tb-hilfe vd-knopf--neben" id="btn-hilfe"><span class="tb-knopf-text">' + escapeHTML(STRINGS.hilfeEmpfaengerinTitel) +
        '</span><span class="tb-knopf-zeichen" aria-hidden="true">' + escapeHTML(uiGlyph('help')) + '</span></button>' : '') +
      // Unter 600 px trägt Schließen sein Zeichen, unter 380 px auch Hilfe; der Text bleibt für den Vorleser stehen (LESE-KOPF-390).
      // M-1 (22.11.2026): Drucken, auch als PDF über den Druckdialog; nur in Sichten mit Angaben. Unter 600 px nur das Zeichen.
      (mitSchliessen ? '<button class="btn btn-sek tb-drucken vd-knopf--neben" id="btn-drucken" aria-label="' + escapeHTML(STRINGS.drucken) + '" title="' + escapeHTML(STRINGS.druckenTitel) + '"><span class="tb-knopf-text">' + escapeHTML(STRINGS.drucken) +
        '</span><span class="tb-knopf-zeichen" aria-hidden="true">' + uiSymbolHTML('print', uiMeasure('iconButton')) + '</span></button>' : '') +
      (mitSchliessen ? ausgabeKnoepfeHTML() : '') +
      (mitSchliessen ? '<button class="btn btn-sek tb-schliessen vd-knopf--neben" id="btn-schliessen"><span class="tb-knopf-text">' + escapeHTML(STRINGS.schliessen) +
        '</span><span class="tb-knopf-zeichen" aria-hidden="true">' + escapeHTML(uiGlyph('close')) + '</span></button>' : '') +
    '</div></header>' + sprachfassungHinweisHTML();
}

function subBannerHTML() {
  /* Ein EMPFÄNGER-AUSSCHNITT sagt zuerst, dass er einer ist (U2-ADR-156, 21.08.2026). Ohne
     diesen Satz sähe die Datei aus wie ein sehr leeres Depot, und der Empfänger hielte für
     „alles, was sie hat", was in Wahrheit sein Ausschnitt ist. Die Marke steht IM
     verschlüsselten Teil — ohne Passwort ist sie nicht zu sehen, und das ist richtig so. */
  const marke = data && data.empfaengerAusschnitt;
  if (marke && typeof marke === 'object') {
    // Fund 19.09.2026: hier stand `.identitaet` (die alte Schlüsselform) — der Banner bekam den
    // Namen der Inhaberin nie zu sehen, unabhängig davon, ob einer gesetzt war. Wächter:
    // die Probe zu den alten Sektorkennungen.
    const von = identitaetAnzeigename((data.sektoren || {})[_VORSORGE_ORTE_LESEN.person] || {});
    const txt = von ? STRINGS.ausschnittBannerVon.replace('{name}', von) : STRINGS.ausschnittBannerOhneName;
    return '<div class="sub-banner">' + escapeHTML(txt) + '</div>';
  }
  if (leseModus !== 'sub' || !subInfo) return '';
  const inhaber = subInfo.inhaberin || subInfo.bezeichnung || '';
  const txt = subInfo.verwaltetVon ? satzMit(STRINGS.subBannerMitVerwaltung, { name: inhaber, verwalter: subInfo.verwaltetVon })
    : satzMit(STRINGS.subBannerVor, { name: inhaber });
  return '<div class="sub-banner">' + escapeHTML(txt) + '</div>';
}

/* ── F-1 Begrüßung + zwei Eingangswege (U2-ADR-085 §5: Kamera-Tür entfernt) ─── */
// Weg 1 (Eingangsschirm, 20.07.2026 — Grundsatz „Wer den Eingangsschirm zeigt,
// räumt vorher auf", analog zur Bürger-App): zentral hier statt bei den Aufrufern — der
// QR-Zurück-Knopf und der generische Hinweis-Helfer (renderHinweisMitZurueck) taten das
// bislang NICHT. Die Lese-App hat kein Vorschau-Konzept zu schützen (anders als die
// Bürger-App): jede vorhandene `data` ist ein bereits entschlüsselter, echter Depot-Auszug,
// daher genügt eine einfache Prüfung ohne Ausnahme.
function renderWelcome() {
  if (data) entladen();
  geoeffneteDateiSetzen(null);   // U2-ADR-535 K5: Abbrechen oder Zurück, auch ohne geöffnetes Depot
  _leseHinweisEntfernen();
  try { kameraStoppen(); } catch (e) { /* vor der Definition beim ersten Aufruf */ }
  const wrap = el('app');
  setModusFarbe('anker');
  // Eine Liste von Absätzen; ohne Ab-Werk-Satz (die Kennung) oder als einzelner Satz geliefert: ebenso gerendert.
  const einfuehrung = STRINGS.welcomeEinfuehrung;
  const absaetze = (Array.isArray(einfuehrung) ? einfuehrung : (einfuehrung ? [einfuehrung] : []))
    .map(p => '<p>' + escapeHTML(p) + '</p>').join('');
  wrap.className = 'welcome-screen';
  wrap.innerHTML =
    // Befund 1: role="main" statt eines echten <main>-Tags — geringster Eingriff, dieselbe
    // Lösung wie an Vorlage-Stellen im Kern (ARIA-Rolle statt Struktur-Umbau). Ohne sie fehlte
    // JEDE Landmark auf dem Eingangsschirm (axe landmark-one-main + region).
    '<div class="welcome vd-karte" role="main">' +
      sprachUmschalterHTML() +
      '<h1 class="vd-h1">' + escapeHTML(STRINGS.welcomeTitel) + '</h1>' +
      '<div class="welcome-text">' + absaetze + '</div>' +
      '<div class="wege">' +
        wegKarteHTML('weg-datei', STRINGS.wegDatei, STRINGS.wegDateiHint) +
        wegKarteHTML('weg-einfuegen', STRINGS.wegEinfuegen, STRINGS.wegEinfuegenHint) +
        wegKarteHTML('weg-kamera', STRINGS.wegKamera, STRINGS.wegKameraHint) +
      '</div>' +
      '<input type="file" id="datei-input" accept=".vivodepot,.json,application/json,.jwe,application/jose" hidden>' +
      herkunftsortHTML() +   // Impressum am ersten Schirm, den jede Person sieht (§ 5 Abs. 1 DDG)
      leseFassungHTML() +
    '</div>';
  sprachUmschalterVerdrahten(renderWelcome);
  el('weg-datei').addEventListener('click', () => el('datei-input').click());
  el('datei-input').accept += ',.pdf,application/pdf';   // PDF mit eingebetteter Datenfassung (Einlesen aus PDF)
  el('datei-input').addEventListener('change', onDateiGewaehlt);
  el('weg-einfuegen').addEventListener('click', renderEinfuegen);
  el('weg-kamera').addEventListener('click', renderKamera);
}
function wegKarteHTML(id, titel, hint) {
  return '<button class="weg-karte" id="' + id + '">' +
    '<span class="weg-titel">' + escapeHTML(titel) + '</span>' +
    '<span class="weg-hint vd-hinweis">' + escapeHTML(hint) + '</span>' +
  '</button>';
}

/* ── F-2 Datei öffnen ─────────────────────────────────────────────────────── */
/* Der Text einer Datei geht hier hinein, ob er aus der Datei selbst oder aus dem Anhang einer PDF kommt. false: weder Antwort-Umschlag noch
   Depot-Datei, es ist nichts geschehen. */
function _leseDateiArt(text) {
  // L9: eine Empfängerdatei als JWE erkennt die Form (EMPFÄNGER-JWE-BLOCK); sie geht nie zusätzlich den alten Weg.
  if (empfaengerJweKopf(text)) return { empfaengerJwe: String(text).trim() };
  // U2-ADR-449: eine Antwort als JWE ist kein JSON, sondern ein Text aus fünf Teilen — vor dem Parsen erkannt.
  const jwe = antwortJweAlsUmschlag(text);
  if (jwe) return { jwe };
  try { return { obj: JSON.parse(magicStrippen(text).json) }; } catch (e) { return null; }
}
function _leseDateiText(text) {
  const art = _leseDateiArt(text);
  if (!art) return false;
  if (art.empfaengerJwe) renderPasswort('sub', { empfaengerJwe: art.empfaengerJwe });
  else if (art.jwe) renderAntwortOeffnen(art.jwe); else verarbeiteDatei(art.obj);
  return true;
}
/* L9: die Schreibweisen eines Passworts für die Empfängerdatei, wie der Kern sie versucht (_empfaengerPasswortFormen): die
   Kanonform der sechs Wörter und NFC wie getippt. Jede kostet eine Ableitung. */
function _empfaengerPasswortFormenLesen(passwort) {
  const nfc = normalizePassword(passwort);
  let kanon = null;
  try { kanon = pwWoerterKanon(nfc); } catch (_) { kanon = null; }
  return [kanon, nfc].filter((f, i, a) => typeof f === 'string' && f && a.indexOf(f) === i);
}
/* Ein Satz über der Ansicht, der stehen bleibt, während die Ansicht neu zeichnet (sie schreibt nur in #app); der Eingangsschirm räumt ihn weg. */
function _leseHinweisZeigen(text) {
  if (typeof document === 'undefined' || !el('app')) return;
  let n = document.getElementById('lese-hinweis');
  if (!n) {
    n = document.createElement('div');
    n.id = 'lese-hinweis';
    n.className = 'hinweis-box';
    n.setAttribute('role', 'status');
    el('app').parentNode.insertBefore(n, el('app'));
  }
  n.textContent = text;
}
function _leseHinweisEntfernen() {
  const n = typeof document !== 'undefined' ? document.getElementById('lese-hinweis') : null;
  if (n && n.parentNode) n.parentNode.removeChild(n);
}
// Eine PDF an ihren ersten Bytes, nicht am Dateinamen (wie im Kern).
function _istPdfBytes(bytes) {
  return !!bytes && bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2D;
}
/* Einlesen aus PDF (Launch-Posten v1075, 27.11.2026): trägt die gewählte PDF eine Datei als Anhang, die die Lese-App als Datei liest, geht
   der erste solche Anhang (/Source vor /Data vor den übrigen) denselben Weg wie die Datei. Die Signatur der PDF selbst wird nicht geprüft.
   Probe: tests/pdf-einlesen-datenfassung.test.js. */
function onDateiGewaehlt(ev) {
  const datei = ev && ev.target && ev.target.files && ev.target.files[0];
  if (!datei) return;
  geoeffneteDateiSetzen(null);
  if (datei.size > EINGANG_DATEI_MAX_BYTES) { renderFehler(STRINGS.dateiUnlesbar); return; }   // vor dem Lesen: dieselbe Obergrenze wie der Anhang-Leser
  const reader = new FileReader();
  reader.onload = async () => {
    const bytes = new Uint8Array(reader.result);
    geoeffneteDateiSetzen(bytes, datei.name, datei.type);   // U2-ADR-535: die Bytes, wie sie kamen; entladen() verwirft sie
    if (_istPdfBytes(bytes)) {
      const anhaenge = await pdfAnhaengeLesen(bytes);
      const rang = (a) => ({ source: 0, data: 1 }[String(a.beziehung || '').toLowerCase()] ?? 2);   // /AFRelationship: Source vor Data vor den übrigen
      const reihe = anhaenge.map((a, i) => ({ a, i })).sort((x, y) => rang(x.a) - rang(y.a) || x.i - y.i).map((x) => x.a);
      const passend = reihe.map((a) => _leseDateiArt(new TextDecoder().decode(a.bytes))).filter(Boolean);
      if (!passend.length) { renderFehler(STRINGS.pdfOhneLesbarenAnhang); return; }
      const erster = reihe.find((a) => _leseDateiArt(new TextDecoder().decode(a.bytes)));
      geoeffneteDateiSetzen(bytes, datei.name, datei.type, erster ? { bytes: erster.bytes, name: erster.dateiname } : null);
      if (passend[0].empfaengerJwe) renderPasswort('sub', { empfaengerJwe: passend[0].empfaengerJwe });
      else if (passend[0].jwe) renderAntwortOeffnen(passend[0].jwe); else verarbeiteDatei(passend[0].obj);
      if (passend.length > 1) _leseHinweisZeigen(STRINGS.importPdfWeitereAnhaenge);   // derselbe Satz wie im Kern (Kennung strings:importPdfWeitereAnhaenge.text)
      return;
    }
    if (!_leseDateiText(new TextDecoder().decode(bytes))) renderFehler(STRINGS.dateiUnlesbar);
  };
  reader.onerror = () => renderFehler(STRINGS.dateiUnlesbar);
  reader.readAsArrayBuffer(datei);
}

/* DER EINE EINSTIEG für jedes Depot, das in `data` landet (Voll, Sub, Klartext, Klartext-roh, Empfänger-QR): erst die Signaturketten der Sprachmodule
   prüfen (offline, Ergebnis nur im Speicher), dann anmelden und umstellen. Eine Zuweisung `data = _upgradeOpenedDepot(` außerhalb dieser Funktion
   überspränge die Prüfung — tests/lese-app-depot-einstieg-geprueft.test.js hält das fest. Die Prüfung darf das Öffnen nie brechen. */
async function _depotUebernehmenGeprueft(obj, opts) {
  try { await _textsatzModuleBelegPruefen(obj, opts); } catch (e) { /* ohne Beleg gilt das Modul als unsigniert */ }
  try { await _depotModuleBelegPruefenLesen(obj, opts); } catch (e) { /* ohne nachgeprüften Beleg gilt kein Modul als signiert */ }
  try { await _depotModuleAbWerkPruefenLesen(obj, opts); } catch (e) { /* ohne Fingerabdruck gilt kein Modul als ab Werk */ }
  /* Befund LESE-APP-MODULE-OHNE-WAHL (17.10.2026): vor dem Falten, damit kein Register ein Modul anmeldet, das nicht wirkt. */
  _depotModuleNichtAngewandtMarkierenLesen(obj);
  return _upgradeOpenedDepot(obj);
}

function verarbeiteDatei(obj) {
  const format = erkenneFormat(obj);
  if (format === 'voll') {
    // U2-ADR-078: kein passwortloser Notfall-Cache mehr — ein Voll-Depot wird nur mit dem
    // Übergabe-Passwort geöffnet.
    renderPasswort('voll', obj);
  } else if (format === 'blackbox') {
    renderPasswort('sub', obj.dateiTyp === 'vivodepot-blackbox-export' ? obj.umschlag : obj, obj);
  } else if (format === 'klartext') {
    klartextWarnung = true;
    leseModus = 'anker'; subInfo = null;
    _depotUebernehmenGeprueft(obj.depot).then((d) => { data = d; renderVollExport(); }).catch(() => renderFehler(STRINGS.dateiUnlesbar));
  } else if (format === 'klartext-roh') {
    klartextWarnung = true;
    leseModus = 'anker'; subInfo = null;
    _depotUebernehmenGeprueft(obj).then((d) => { data = d; renderVollExport(); }).catch(() => renderFehler(STRINGS.dateiUnlesbar));
  } else if (format === 'qr-pdf') {
    renderQrPdf(obj);
  } else if (format === 'qr-bereich') {
    renderQrBereich(obj);
  } else if (format === 'antwort') {
    renderAntwortOeffnen(obj);
  } else if (format === 'anlass') {
    renderAnlass(obj);
  } else {
    renderFehler(STRINGS.formatUnbekannt);
  }
}

// U2-ADR-082: QR-Selbstauskunft-Sichten — kein Depot-Umschlag, kein Passwort-Gate. Beide
// Nutzlasten sind unverschlüsselte, von der Bürgerin bewusst als QR freigegebene Selbstauskunft
// (PDF-Selbstverifikation bzw. Bereich-Export), im Stil der Notfall-Sicht dargestellt.
function renderQrPdf(obj) {
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'app-shell modus-quick';
  const titel = obj.titel || STRINGS.qrPdfTitel;
  let html = topbarHTML(titel, true) +
    '<div class="shell-body shell-einzel"><main class="content" id="content" tabindex="-1"><div class="bereich quick-frame">' +
    '<div class="bereich-kopf"><h1 class="vd-h1">' + escapeHTML(titel) + '</h1></div>' +
    '<p class="gesperrt">' + escapeHTML(STRINGS.qrSelbstauskunftHinweis) + '</p>';
  // meta.datum (Schreibseite) ist bereits TT.MM.JJJJ formatiert, kein ISO — direkt anzeigen.
  if (obj.stand) html += '<p class="quick-as-of">' + escapeHTML(labelled(_quickText('readerAsOf'), String(obj.stand))) + '</p>';
  const bereiche = (Array.isArray(obj.bereiche) ? obj.bereiche : []).filter((b) => b && !b.leer);
  if (!bereiche.length) {
    html += '<div class="hinweis-box vd-hinweisbox">' + escapeHTML(_quickText('readerEmpty')) + '</div>';
  } else {
    for (const b of bereiche) {
      for (const sek of (b.sektionen || [])) {
        // Befund 1: <h2> statt <h3> — nach der h1-Promotion des bereich-kopf (oben) wäre <h3>
        // ein übersprungenes Niveau (axe heading-order).
        html += '<div class="sektion"><h2 class="vd-h2">' + escapeHTML(sek.titel || '') + '</h2>';
        for (const z of (sek.zeilen || [])) {
          html += '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(String(z.label || '')) + '</div>' +
            '<div class="feld-wert">' + escapeHTML(String(z.wert == null ? '' : z.wert)) + '</div></div>';
        }
        html += '</div>';
      }
    }
  }
  html += '</div></main></div>';
  wrap.innerHTML = html;
  wireTopbar();
}
function renderQrBereich(obj) {
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'app-shell modus-quick';
  const titel = obj.bereichLabel || STRINGS.qrBereichTitel;
  let html = topbarHTML(titel, true) +
    '<div class="shell-body shell-einzel"><main class="content" id="content" tabindex="-1"><div class="bereich quick-frame">' +
    '<div class="bereich-kopf"><h1 class="vd-h1">' + escapeHTML(titel) + '</h1></div>' +
    '<p class="gesperrt">' + escapeHTML(STRINGS.qrSelbstauskunftHinweis) + '</p>';
  // obj.stand traegt einen VOLLEN ISO-Zeitstempel (Schreibseite vivodepot.html: `new Date().toISOString()`,
  // NICHT geschnitten — der frueher hier behauptete `.slice(0,10)` stand dort nie). standKurz liest ihn
  // lokal und zeigt Datum UND Uhrzeit; geschnitten waere er nachts 0–2 Uhr einen Tag alt.
  if (obj.stand) html += '<p class="quick-as-of">' + escapeHTML(labelled(_quickText('readerAsOf'), standKurz(obj.stand))) + '</p>';
  const felder = Array.isArray(obj.felder) ? obj.felder : [];
  if (!felder.length) {
    html += '<div class="hinweis-box vd-hinweisbox">' + escapeHTML(_quickText('readerEmpty')) + '</div>';
  } else {
    html += '<div class="sektion">';
    for (const f of felder) {
      html += '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(String(f.label || '')) + '</div>' +
        '<div class="feld-wert">' + escapeHTML(String(f.wert == null ? '' : f.wert)) + '</div></div>';
    }
    html += '</div>';
  }
  html += '</div></main></div>';
  wrap.innerHTML = html;
  wireTopbar();
}

// U2-ADR-078: der passwortlose Notfall-Cache-Knopf ist entfernt — ein zugesandtes Depot wird
// NUR mit dem Übergabe-Passwort geöffnet. Ein alter Umschlag mit `notfallCache`-Klartext-Geschwister
// wird hier NICHT mehr passwortlos angezeigt (das war das Art-9-Leck aus ADR-099/109).
/* ── Passwortfeld der beiden Passwort-Schirme (Datei und Freigabe-Link) ──────────────────────────────────────────────
   M-5 (22.11.2026): das Feld trägt eine sichtbare Beschriftung, einen Schalter zum Anzeigen, und eine Fehlermeldung, die der
   Vorleser ansagt (role="alert"). Nach einem Fehlversuch bleibt die Eingabe stehen und ist markiert: wer sich vertippt hat,
   korrigiert, statt ein langes Passwort am Handy neu zu tippen. Geräumt wird das Feld nach dem Öffnen (s. Aufrufer).
   H-3 (22.11.2026): _pwFehlerText trennt die Fehlerarten. Nur ein Fehlschlag der Entschlüsselung selbst (WebCrypto wirft
   `OperationError`, wenn Schlüssel und Daten nicht zusammenpassen) heißt „Passwort passt nicht". Alles andere — kaputtes Base64,
   fehlende Felder, ein Strukturfehler des Zerfall-Lesers, ein Fehler nach dem Entschlüsseln — liegt an der Datei. Am
   Entschlüsseln ändert sich nichts; gewählt wird nur die Meldung. Ab dem dritten Fehlversuch nennt die Meldung auch die
   beschädigte Datei, denn ein verändertes Byte im Geheimtext sieht für WebCrypto aus wie ein falscher Schlüssel. */
function _pwFeldHTML() {
  return '<label class="pw-label vd-beschriftung" for="pw-feld">' + escapeHTML(STRINGS.pwFeldLabel) + '</label>' +
    '<input type="password" id="pw-feld" class="pw-feld vd-feld" placeholder="' + escapeHTML(STRINGS.pwPlaceholder) + '" autocomplete="off" aria-describedby="pw-fehler">' +
    '<label class="pw-anzeigen"><input type="checkbox" id="pw-anzeigen"> ' + escapeHTML(STRINGS.pwAnzeigen) + '</label>' +
    '<div class="pw-fehler vd-fehler" id="pw-fehler" role="alert" hidden></div>';
}
function _pwFeldVerdrahten() {
  const a = el('pw-anzeigen');
  if (a) a.addEventListener('change', () => { const f = el('pw-feld'); if (f) f.type = a.checked ? 'text' : 'password'; });
}
function _pwFehlerText(err, versuche) {
  if (err && err.name === 'OperationError') return versuche >= 3 ? STRINGS.pwFalschWiederholt : STRINGS.pwFalsch;
  return STRINGS.dateiBeschaedigt;
}
function _pwFehlerZeigen(text, fokus) {
  const f = el('pw-fehler');
  f.textContent = text;
  f.hidden = false;
  const feld = el('pw-feld');
  if (fokus && feld) { feld.focus(); if (feld.select) feld.select(); }
}

function renderPasswort(art, umschlag, blackboxDatei) {
  const wrap = el('app');
  setModusFarbe(art === 'sub' ? 'sub' : 'anker');
  wrap.className = 'sheet-screen';
  const hint = art === 'sub' ? STRINGS.pwHintSub : STRINGS.pwHintVoll;
  wrap.innerHTML =
    // Befund 1: role="main" + <h1> — eigenständiger Vollbild-Schirm, kein anderer h1 auf dieser
    // Sicht (dieselbe „ein h1 je Sicht"-Regel wie im Kern, vivodepot.html:27382).
    '<div class="sheet vd-karte" role="main">' +
      sprachUmschalterHTML() +
      '<h1 class="vd-h1">' + escapeHTML(STRINGS.pwTitel) + '</h1>' +
      '<p class="hint vd-hinweis">' + escapeHTML(hint) + '</p>' +
      '<form id="pw-form" autocomplete="off">' +
        _pwFeldHTML() +
        '<div class="sheet-aktionen">' +
          '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
          '<button type="submit" class="btn vd-knopf--haupt">' + escapeHTML(STRINGS.pwOeffnen) + '</button>' +
        '</div>' +
      '</form>' +
    '</div>';
  el('btn-zurueck').addEventListener('click', renderWelcome);   // Aufräumung sitzt jetzt zentral in renderWelcome()
  sprachUmschalterVerdrahten(() => renderPasswort(art, umschlag, blackboxDatei));
  _pwFeldVerdrahten();
  let versuche = 0;
  const form = el('pw-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = el('pw-feld').value;       // nie loggen, nie in URL
    try {
      // Ein Sub-Depot ist ein Depot wie jedes andere (U2-ADR-002): derselbe Leser, dieselbe Sitzung, die in renderWelcome
      // endet. `art` steuert nur die Anzeige danach, nie eine Schutzentscheidung (S9 abgebaut, SUB-SONDERLOCKEN, 30.10.2026).
      // L9: eine Empfängerdatei als JWE öffnet nur über den EMPFÄNGER-JWE-BLOCK, polster ist dort schon verworfen.
      const obj = (umschlag && umschlag.empfaengerJwe)
        ? (await empfaengerJweOeffnen(umschlag.empfaengerJwe, _empfaengerPasswortFormenLesen(pw))).inhalt
        : await leseDepotUmschlag(umschlag, pw);
      el('pw-feld').value = '';            // Klartext-Passwort sofort aus dem Feld räumen
      data = await _depotUebernehmenGeprueft(obj);
      // Ein Teil-Depot, versiegelt vor dem Kennzeichen (S8), zeigt sich erst am Inhalt: dort trägt es seinen Verwaltungstyp.
      if (art === 'sub' || obj.verwaltungsTyp === 'verwaltet' || obj.verwaltungsTyp === 'delegiert') {
        leseModus = 'sub';
        subInfo = { inhaberin: (blackboxDatei && blackboxDatei.inhaberin) || '', bezeichnung: (blackboxDatei && blackboxDatei.bezeichnung) || '' };
      } else { leseModus = 'anker'; subInfo = null; }
      renderVollExport();
    } catch (err) {
      // B3: Versions-Ablehnung ist KEIN Passwort-Fehler — sonst versucht die Nutzerin ein
      // korrektes Passwort endlos erneut. Unterscheidung über den Marker, nicht über Fehlertexte.
      const istVersion = !!(err && err.vivodepotGrund === 'version');
      // U2-ADR-452: ein abgelaufenes Fach ist kein falsches Passwort — die Tür passte, das Fach gilt nicht mehr.
      const istAbgelaufen = !!(err && err.code === 'fach-abgelaufen');
      versuche += 1;
      _pwFehlerZeigen(istVersion ? STRINGS.versionNichtLesbar
        : istAbgelaufen ? STRINGS.fachAbgelaufen.replace('{datum}', datumKurz(err.giltBis || ''))
        : _pwFehlerText(err, versuche),
        !istVersion);   // bei Versions-Ablehnung hilft kein zweiter Versuch
    }
  });
  const pf = el('pw-feld'); if (pf && pf.focus) pf.focus();
}

/* ── F-4 Vollexport-Lese-Sicht (alle Bereiche, read-only) ───────── */
let aktiverSektorId = null;
function renderVollExport() {
  spracheAttributSetzen();
  _markeAnzeigeAnwenden();
  _markeFarbeAnwenden();
  _markeErscheinungRaeumen();
  _markePaletteAnwenden();
  _markeErscheinungAnwenden();   // U2-ADR-473 W2: nach der Palette, damit das Profil gewinnt
  const wrap = el('app');
  setModusFarbe(leseModus === 'sub' ? 'sub' : 'anker');
  wrap.className = 'app-shell';
  /* U2-ADR-323: erster Bereich aus derselben Quelle wie die Navigation. Die Wache auf die leere
     Liste ist kein Vorratsbau: `SEKTOREN` traegt heute 1484 native Zeilen, die derselbe
     DoD-Posten wie im Kern spaeter herausschneidet. Steht dort nichts mehr und bringt die Datei
     kein Modul mit, gaebe `[0].id` sonst einen Absturz statt einer leeren Sicht. */
  const _ersterBereich = bereicheSichtbarLesen()[0] || bereicheAlleLesen()[0] || _bereicheNichtAngewandtLesen(data)[0];
  if (!aktiverSektorId && _ersterBereich) aktiverSektorId = _ersterBereich.id;
  wrap.innerHTML =
    topbarHTML(STRINGS.sichtVoll, true) +
    subBannerHTML() +
    // U2-ADR-258: der erste Satz nach dem Banner sagt, WORAUS der Inhalt besteht. Unbedingt,
    // ohne Bedingung, ohne Schalter — auch im Fall „keine Erweiterung" (dann sagt er genau das).
    herkunftBlockHTML(modulHerkunftBerechnen(data)) +
    moduleNichtAngewandtZeileHTML(data) +   // LESE-APP-MODULE-OHNE-WAHL: nur, wenn etwas nicht angewandt wird
    standBlockHTML(moduleStandBerechnen(data)) +
    (klartextWarnung ? '<div class="klartext-warn">' + escapeHTML(STRINGS.klartextHinweis) + '</div>' : '') +
    '<div class="shell-body">' +
      navMenueKnopfHTML() +
      '<nav class="sidebar" id="sidebar">' + sidebarHTML() + '</nav>' +
      '<main class="content" id="content" tabindex="-1">' + sektorHTML(aktiverSektorId) + '</main>' +
    '</div>';
  wireTopbar();
  wireSidebar();
  /* A318 Zug 2b: die Prüfung läuft NACH dem ersten Zeichnen und zeichnet dann neu.
     Sie ist asynchron (WebCrypto), das Zeichnen ist es nicht — und ein Empfänger soll
     sein Depot sofort sehen, nicht erst nach der Krypto. Beim zweiten Aufruf ist der
     Stand da und die Bedingung greift nicht mehr. */
  if (!_vorlagenStand || _vorlagenStandFuer !== data) vorlagenStandRechnen(renderVollExport);
  // C1 (06.09.2026): derselbe Zug für logikModule, eigener Cache, dieselbe Begründung.
  if (!_logikModulStand || _logikModulStandFuer !== data) logikModulStandRechnen(renderVollExport);
}
