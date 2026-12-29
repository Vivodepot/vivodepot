
function zurueckgehaltenLabelZeileHTML(feldLabel, quelle) {
  return '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(feldLabel) +
    (quelle ? '<span class="feld-quelle"> · ' + escapeHTML(quelle) + '</span>' : '') +
    '</div><div class="zurueckgehalten-marke feld-wert">' + escapeHTML(STRINGS.zurueckgehaltenVorhanden) + '</div></div>';
}
function zurueckgehaltenZeileHTML(sektorId, feld) {
  return zurueckgehaltenLabelZeileHTML(_textLesenBekannt(_feldKennungStammLesen(sektorId, feld.id) + '.label') || feld.label, '');
}
// Eine abgewählte Angabe: wer sie nicht freigegeben hat. Im gepflegten Depot einer anderen Person ohne Namen — die Person in
// `identity` hat dort nicht entschieden (Antwort Rechtsraum vom 30.10.2026).
function _nichtFreigegebenSatzLesen() {
  const marke = (data && data.empfaengerAusschnitt) || {};
  const von = marke.freigabeDurchInhaberin === true ? identitaetAnzeigename((data.sektoren || {})[_VORSORGE_ORTE_LESEN.person] || {}) : '';
  return von ? STRINGS.freigabeNichtVon.replace('{name}', von) : STRINGS.freigabeNicht;
}
function nichtFreigegebenZeileHTML(sektorId, feld) {
  return '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(_textLesenBekannt(_feldKennungStammLesen(sektorId, feld.id) + '.label') || feld.label) +
    '</div><div class="zurueckgehalten-marke feld-wert">' + escapeHTML(_nichtFreigegebenSatzLesen()) + '</div></div>';
}
function feldZeileHTML(sektorId, feld, roh) {
  // Wörtlicher Spiegel von sektorHTML() darüber: dieselbe Kennung-Form <sektorId>.<feldId>.label,
  // die tools/build-textsatz-eingebaut-lesen.js aus V.kennungAusSelektor() erzeugt (55s Fund).
  const feldLabel = _textLesenBekannt(_feldKennungStammLesen(sektorId, feld.id) + '.label') || feld.label;
  // Listen-Felder ausführlicher zeigen (jeder Eintrag eine Unterzeile)
  if (feld.typ === 'liste' && Array.isArray(roh) && roh.length && Array.isArray(feld.unterFelder) && feld.unterFelder.length) {
    let inner = '<div class="feld-zeile feld-liste"><div class="feld-label vd-beschriftung">' + escapeHTML(feldLabel) + '</div><div class="feld-wert">';
    inner += '<ul class="liste-eintraege">';
    for (const e of roh) {
      // Beschriftung über Wert wie im Kern (Nachtrag U2-ADR-497, 01.11.2026); maskiert in listenEintragZeileHTML.
      const z = listenEintragZeileHTML(feld, e, sektorId);
      if (z) inner += '<li><span class="liste-eintrag-zusammenfassung">' + z + '</span></li>';
    }
    inner += '</ul></div></div>';
    return inner + urheberschaftZeileHTML(sektorId, feld.id);
  }
  // ref:mappe mit Bild → Thumbnail
  let wertHTML;
  if (feld.typ === 'ref' && (feld.entitaet === 'mappe') && roh && roh.ref) {
    const m = mappeEintrag(roh.ref);
    const _q = (m && /^image\//.test(m.mime || '')) ? _mappeInhaltAlsQuelleLesen(m.inhalt) : null;
    if (_q) {
      wertHTML = '<img class="mappe-thumb" alt="' + escapeHTML(m.beschriftung || m.dateiname || '') + '" src="' + escapeHTML(_q) + '">';
    } else {
      wertHTML = escapeHTML(_wertTextMenschlich(feld, roh, sektorId));
    }
  } else {
    wertHTML = escapeHTML(_wertTextMenschlich(feld, roh, sektorId)).replace(/\n/g, '<br>');
  }
  /* S-7c (16.11.2026): ein Verweis auf eine Datei der Mappe trägt seinen Hinweis auch beim Lesen — er sagt, welche Datei
     gemeint ist (etwa „Ein Foto oder PDF der Meldebescheinigung …“). Der Text kommt über die Anfrage aus dem Sprachmodul
     (<sektor>.<feld>.hint), sonst wie beim Namen des Felds der eingebaute Text am Feld; fehlt beides, steht nichts. */
  if (feld.typ === 'ref' && feld.entitaet === 'mappe') {
    const _hinweis = _textLesenBekannt(_feldKennungStammLesen(sektorId, feld.id) + '.hint') || feld.hint;
    if (typeof _hinweis === 'string' && _hinweis.trim()) wertHTML += '<p class="feld-wert-hinweis">' + escapeHTML(_hinweis) + '</p>';
  }
  return '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(feldLabel) + '</div>' +
    '<div class="feld-wert">' + wertHTML + '</div></div>' +
    urheberschaftZeileHTML(sektorId, feld.id);
}

/* ── F-4 Situationsblatt-Lese-Sicht ───────────────────────────────────────── */
function situationContentHTML(sitId, kopfZusatzHTML) {
  const modell = situationModell(sitId);
  if (!modell) return '<p class="leer-bereich">' + escapeHTML(STRINGS.leerZustand) + '</p>';
  // SIT2a: eine Situation aus einem Modul der Datei ohne belegte Signatur sagt es (dieselbe Marke wie ein Angehörigen-Blatt).
  const si0 = (typeof sitId === 'string') ? situationByIdLesen(sitId) : null;
  const ungeprueftMarke = (si0 && si0.ungeprueft === true) ? '<p class="bereich-intro angehoerigen-ungeprueft">' + escapeHTML(STRINGS.angehoerigenUngeprueft) + '</p>' : '';
  let html = '<div class="bereich situationsblatt">' +
    '<div class="bereich-kopf"><h1 class="vd-h1">' + escapeHTML(modell.titel) + '</h1></div>' + (kopfZusatzHTML || '') + ungeprueftMarke;
  if (modell.einfuehrung) html += '<p class="bereich-intro">' + escapeHTML(modell.einfuehrung) + '</p>';
  if (!modell.bloecke.length) { html += '<p class="leer-bereich">' + escapeHTML(STRINGS.leerZustand) + '</p></div>'; return html; }
  for (const block of modell.bloecke) {
    html += '<div class="sektion"><h2 class="vd-h2 sektion-titel">' + escapeHTML(block.titel || '') + '</h2>';
    if (block.hint) html += '<p class="sektion-hint vd-hinweis">' + escapeHTML(_markePlatzhalterAufloesen(block.hint)) + '</p>';
    for (const z of block.zeilen) {
      if (z.zurueckgehalten === true) { html += zurueckgehaltenLabelZeileHTML(z.label, z.quelle); continue; }
      html += '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(z.label) +
        (z.quelle ? '<span class="feld-quelle"> · ' + escapeHTML(z.quelle) + '</span>' : '') +
        '</div><div class="feld-wert">' + escapeHTML(z.wert).replace(/\n/g, '<br>') + '</div></div>';
    }
    html += '</div>';
  }
  html += '</div>';
  return html;
}
/* ANG1: ein Angehörigen-Blatt aus einer Vorlage der Datei. Dieselbe Sicht wie ein Situationsblatt
   (`situationModell` nimmt auch ein Blatt-Objekt), mit der Herkunft der Vorlage unter dem Titel —
   liegen mehrere Rechtsraum-Vorlagen und eine Berufs-Vorlage in einer Datei, sagt jedes Blatt,
   aus welcher es stammt. */
function angehoerigenBlattHTML(blattId) {
  const blatt = angehoerigenSituationenAlleLesen().find((s) => s.id === blattId);
  if (!blatt) return '<p class="leer-bereich">' + escapeHTML(STRINGS.leerZustand) + '</p>';
  /* „Gilt für: Deutschland" (Wortlaut: Entscheidung vom 19.09.2026 — Bürgersprache, kein Fachwort). Der
     Name kommt aus der VORLAGE (`rechtsraumName`/`berufsstandName`, in ihrer Sprache), nicht aus dem
     Code; fehlt er, steht der Wert der Vorlage unverändert da. tests/lese-app-andockschluessel hält
     fest, dass keine Lese-App-Zeichenkette das Wort „Rechtsraum" trägt — dieser Text tut es nicht. */
  const teile = [];
  if (blatt.rechtsraumName || blatt.rechtsraum) teile.push(blatt.rechtsraumName || blatt.rechtsraum);
  if (blatt.berufsstandName || blatt.berufsstand) teile.push(blatt.berufsstandName || blatt.berufsstand);
  const kopf = teile.length ? '<p class="bereich-intro angehoerigen-herkunft">' + escapeHTML(STRINGS.angehoerigenGiltFuer.replace('%s', teile.join(' · '))) + '</p>' : '';
  const marke = blatt.ungeprueft === true ? '<p class="bereich-intro angehoerigen-ungeprueft">' + escapeHTML(STRINGS.angehoerigenUngeprueft) + '</p>' : '';
  return situationContentHTML(blatt, kopf + marke);
}
// Eigenständige Situationsblatt-Sicht (Übergabe war ein einzelnes Blatt)
function renderSituationOnly(sitId) {
  spracheAttributSetzen();
  const wrap = el('app');
  setModusFarbe(leseModus === 'sub' ? 'sub' : 'anker');
  wrap.className = 'app-shell';
  // U2-ADR-258: dieselbe Marke wie in der Depot-Ansicht. Ein Situationsblatt ist ebenso ein
  // Blatt mit Depot-Inhalt — dass die Angabe hier fehlte, wäre eine Lücke, durch die genau der
  // Fall schlüpft, den sie sichtbar machen soll.
  wrap.innerHTML = topbarHTML(STRINGS.sichtSituation, true) + subBannerHTML() +
    herkunftBlockHTML(modulHerkunftBerechnen(data)) +
    moduleNichtAngewandtZeileHTML(data) +   // LESE-APP-MODULE-OHNE-WAHL: nur, wenn etwas nicht angewandt wird
    standBlockHTML(moduleStandBerechnen(data)) +
    '<div class="shell-body shell-einzel"><main class="content" id="content" tabindex="-1">' + situationContentHTML(sitId) + '</main></div>';
  wireTopbar();
}

/* ── F-4 Notfall-Lese-Sicht (kompakt) ─────────────────────────────────────── */
function renderQuickView() {
  const wrap = el('app');
  setModusFarbe(QUICK_VIEW_MODE);
  wrap.className = 'app-shell modus-quick';
  const cache = scannedCard || { stand: null, zeilen: cardModel() };
  const zeilen = (cache && Array.isArray(cache.zeilen)) ? cache.zeilen : [];
  /* U2-ADR-258: auch hier, und die Abwägung ist bewusst so gefallen. Die Notfall-Sicht ist die
     knappste der Lese-App, und jede Zeile darin kostet Aufmerksamkeit in einer Lage, in der
     Aufmerksamkeit knapp ist. Sie steht trotzdem: sie zeigt Depot-Inhalt, und eine Marke, die
     genau in der wichtigsten Sicht fehlt, ist die Lücke, durch die der Fall schlüpft, den sie
     sichtbar machen soll. „Nicht abschaltbar" heißt auch: nicht dort weglassen, wo es unbequem ist. */
  let html = topbarHTML(_quickText('readerTitle'), true) +
    herkunftBlockHTML(modulHerkunftBerechnen(data)) +
    moduleNichtAngewandtZeileHTML(data) +   // LESE-APP-MODULE-OHNE-WAHL: nur, wenn etwas nicht angewandt wird
    standBlockHTML(moduleStandBerechnen(data)) +
    '<div class="shell-body shell-einzel"><main class="content" id="content" tabindex="-1"><div class="bereich quick-frame">' +
    '<div class="bereich-kopf"><h1 class="vd-h1">' + escapeHTML(_quickText('readerTitle')) + '</h1></div>' +
    '<p class="gesperrt">' + escapeHTML(_quickText('readerHint')) + '</p>' +
    '<p class="bereich-intro">' + escapeHTML(_quickText('intro')) + '</p>';
  if (cache && cache.stand) html += '<p class="quick-as-of">' + escapeHTML(labelled(_quickText('readerAsOf'), standKurz(cache.stand))) + '</p>';
  if (!CARD_COMPLETE || !_QUICK_VIEW.mode) {
    const name = scannedCard ? '' : aktuellerAnkerName();
    if (name) html += '<p class="quick-as-of">' + escapeHTML(name) + '</p>';
    html += '<div class="hinweis-box vd-hinweisbox" data-quick-incomplete>' + escapeHTML(_cardText('incomplete') || STRINGS.earlierFileNotConverted || '') + '</div>';
  }
  if (!zeilen.length) {
    html += '<div class="hinweis-box vd-hinweisbox">' + escapeHTML(_quickText('readerEmpty')) + '</div>';
  } else {
    // Die Gruppen stehen als eigene Abschnitte in der Reihenfolge der Karte: Kopf, Behandlung, Verwaltung, übrige.
    const geordnet = cardRowsInOrder(zeilen);
    // Named by the module quick-view; a group it does not name follows at the end, so that no detail is missing.
    const named = Array.isArray(_QUICK_VIEW.cardGroups) ? _QUICK_VIEW.cardGroups : [];
    for (const g of new Set(named.concat(geordnet.map(cardRowGroup)))) {
      const gz = geordnet.filter((z) => cardRowGroup(z) === g);
      if (!gz.length) continue;
      html += '<div class="sektion" data-quick-group="' + escapeHTML(g) + '">';
      for (const z of gz) {
        html += '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(cardRowLabel(z)) + '</div>' +
          '<div class="feld-wert">' + escapeHTML(pdfWertEinheitGeschuetzt(z.wert)) + '</div></div>';
      }
      html += '</div>';
    }
  }
  html += '</div></main></div>';
  wrap.innerHTML = html;
  wireTopbar();
}

/* ── F-3 QR-Wege ──────────────────────────────────────────────────────────── */
// U2-ADR-085 §5: Kamera-Erfassung entfernt. Stufe 1 (Scannen) hat keinen Erzeuger mehr
// (CC-01/CC-08); der Kamera-Bau war eine Geräte-Berechtigung ohne Zweck. Text-Einfüge-Weg
// (unten) bleibt unverändert — er teilt sich verarbeiteQrText/qrTeilAufnehmen, nie die Kamera.
// QR-Text aus Zwischenablage einfügen.
function renderEinfuegen() {
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'sheet-screen';
  wrap.innerHTML =
    // Befund 1: role="main" + <h1> — eigenständiger Vollbild-Schirm, s. renderPasswort() oben.
    '<div class="sheet vd-karte" role="main">' +
      sprachUmschalterHTML() +
      '<h1 class="vd-h1"><label for="qr-text">' + escapeHTML(STRINGS.wegEinfuegen) + '</label></h1>' +
      '<p class="hint vd-hinweis" id="qr-text-hinweis">' + escapeHTML(STRINGS.wegEinfuegenHint) + '</p>' +
      '<textarea id="qr-text" aria-describedby="qr-text-hinweis" class="qr-text vd-feld--mehrzeilig" placeholder="' + escapeHTML(STRINGS.qrEinfuegenPlaceholder) + '" rows="6"></textarea>' +
      '<div class="pw-fehler vd-fehler" id="qr-fehler" role="alert" hidden></div>' +
      '<div id="qr-fortschritt" class="qr-fortschritt" hidden></div>' +
      '<div class="sheet-aktionen">' +
        '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
        '<button type="button" class="btn vd-knopf--haupt" id="btn-qr-lesen">' + escapeHTML(STRINGS.pwOeffnen) + '</button>' +
      '</div>' +
    '</div>';
  sprachUmschalterVerdrahten(renderEinfuegen);
  el('btn-zurueck').addEventListener('click', () => { qrTeile.clear(); renderWelcome(); });
  el('btn-qr-lesen').addEventListener('click', () => {
    const text = el('qr-text').value || '';
    // M-6 (22.11.2026): geleert wird nur, wenn ein Teil angenommen ist; nach einem Fehler bleibt der Text zum Korrigieren stehen.
    el('qr-fehler').hidden = true;
    verarbeiteQrText(text, (msg) => { const f = el('qr-fortschritt'); f.textContent = msg; f.hidden = false; el('qr-text').value = ''; },
      (msg) => { const f = el('qr-fehler'); f.textContent = msg; f.hidden = false; });
  });
}
// Verarbeitet einen QR-Inhalt: Mehr-Teile sammeln, sonst direkt Notfall-Klartext.
// onFund (optional, U2-ADR-082-Nachtrag): feuert GENAU dann, wenn die Sicht gleich wechselt
// (Fund komplett) — explizites Signal für Aufrufer, die währenddessen eine Ressource offen
// halten (z. B. die Kamera), statt das per DOM-Abfrage zu erraten.
function verarbeiteQrText(text, onFortschritt, onFehler, onFund) {
  geoeffneteDateiSetzen(null);   // U2-ADR-535 K4: ein Eingang ohne Datei hat keinen Datei-Weg
  /* M-6 (22.11.2026): ein Freigabe-Link (…#eqr=…), eingefügt oder als QR-Code gescannt, führt zur selben Passwortabfrage wie
     der geöffnete Link. Vorher las nur der Start der Seite den Link aus der Adresse; als Text kam „nicht lesbar". */
  const link = /#eqr=([A-Za-z0-9_\-+/=]+)\s*$/.exec(String(text || '').trim());
  if (link) { onFund && onFund(); renderEmpfaengerQrPasswort(link[1]); return; }
  const teil = qrTeilAufnehmen(text);
  if (teil && !teil.fertig) {
    const msg = STRINGS.qrTeilFortschritt
      .replace('{i}', teil.i).replace(/\{n\}/g, teil.n)
      .replace('{empfangen}', teil.empfangen).replace('{liste}', listed(teil.fehlend));
    onFortschritt && onFortschritt(msg);
    return;
  }
  const ganzText = teil && teil.fertig ? teil.text : text;
  const jwe = antwortJweAlsUmschlag(ganzText);   // U2-ADR-449: die Antwort als JWE, auch über die QR-Serie
  if (jwe) { onFund && onFund(); renderAntwortOeffnen(jwe); return; }
  const card = parseCardText(ganzText);
  if (card && card.zeilen.length) {
    onFund && onFund();
    scannedCard = card; leseModus = QUICK_VIEW_MODE; renderQuickView(); return;
  }
  // evtl. ein eingefügtes JSON (Datei-Inhalt als Text)
  try {
    const obj = JSON.parse(ganzText);
    onFund && onFund();
    verarbeiteDatei(obj); return;
  } catch (e) { /* kein JSON */ }
  onFehler && onFehler(STRINGS.qrUnlesbar);
}

/* ══ DIE ANTWORT ÖFFNEN UND ZEIGEN (Kette, Auftrag 8, Zug 2 und 3) ═════════════════════════
   Zwei Verfahren, EIN Schirm: das Verfahren steht im Umschlag, nicht in der Wahl des
   Empfängers. Wer hier wählen liesse, liesse falsch wählen. */
let antwortUmschlag = null;
/* U2-ADR-449: eine Antwort-JWE als Umschlag für denselben Schirm. Das Verfahren steht im geschützten Kopf; Vorgang und
   Anbieter nur in der Form älterer Kerne (seit U2-ADR-520 Nr. 3 stehen beide nur im Chiffrat). `jwe` trägt den ganzen Text,
   geöffnet wird er nur über antwortJweOeffnen. */
function antwortJweAlsUmschlag(text) {
  const kopf = antwortJweKopf(text);
  if (!kopf) return null;
  return { jwe: String(text).trim(), verfahren: kopf.alg === 'ECDH-ES' ? 'schluesselpaar' : 'einmalpasswort',
    vorgang: kopf.vorgang || '', anbieterId: kopf.anbieter || '' };
}
/* ══ HÜLLENSCHICHT .vdkey (wortgleich mit VC-Issuer und Schlüssel-Teilen; bewacht von
   tools/krypto-block-propagation-pruefen.js, Soll-Liste je Stück). Ein privater Schlüssel verlässt diese
   Anwendung nur in dieser Hülle: PBKDF2-SHA256 (PBKDF2_ITERATIONS aus dem VdCrypto-Block) + AES-GCM mit AAD. ══ */
const PROTECTED_KEY_MARKER_VERSION = 1;
const PROTECTED_KEY_VERSION_ALLOWLIST = [1];
function _aadFuerSchluesselhuelle(w) {
  return { kryptoVersion: _AAD_UEBERGABE_V2.kryptoVersion, iterationen: w.iterationen, kdfTyp: w.kdf };
}
async function schuetzeSchluesselJwk(jwk, passphrase) {
  if (!passphrase) throw new Error('schluesseldatei-ohne-passwort');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(String(passphrase).normalize('NFC'), salt);   // NFC wie jedes Passwort vor einer Ableitung
  const kopfdaten = { kdf: 'pbkdf2-sha256', iterationen: PBKDF2_ITERATIONS };
  const { iv, ct } = await encryptData(jwk, key, _aadFuerSchluesselhuelle(kopfdaten));
  return {
    vivodepotProtectedKey: PROTECTED_KEY_MARKER_VERSION,
    kdf: kopfdaten.kdf,
    iterationen: kopfdaten.iterationen,
    salt: bytesToBase64(salt),
    iv, ct,
  };
}
async function entschluesseleSchluesselJwk(wrapper, passphrase) {
  // Versionsweiche VOR jedem Feldzugriff (U2-ADR-249, spiegelt das Depot-Muster aus U2-ADR-235):
  // zwei getrennte Gründe brauchen zwei getrennte Meldungen. Kein Kennfeld heißt „das ist gar
  // keine Hülle" — eine Fassung außerhalb der Allowlist heißt „das ist eine Hülle, aber eine, die
  // diese Anwendung nicht kennt", und genau DAS soll die Meldung sagen, nicht der erste Fall.
  const traegtKennfeld = !!(wrapper && typeof wrapper === 'object' && 'vivodepotProtectedKey' in wrapper);
  if (!traegtKennfeld) throw new Error('schluesseldatei-form');
  if (!PROTECTED_KEY_VERSION_ALLOWLIST.includes(wrapper.vivodepotProtectedKey)) {
    throw new Error('schluesseldatei-fassung:' + wrapper.vivodepotProtectedKey + ':' + PROTECTED_KEY_VERSION_ALLOWLIST.join('/'));
  }
  // Ab hier: Fassung 1 (heute die einzige in der Allowlist) — Ableitung und AAD unverändert.
  let salt;
  try { salt = base64ToBytes(wrapper.salt); } catch (e) { throw new Error('schluesseldatei-salt'); }
  // Erst NFC, wie beim Schützen. Eine Hülle von vor der Normalisierung (18.10.2026) trägt die Passphrase so, wie sie getippt
  // war; darum genau ein zweiter Versuch mit der rohen Eingabe, wenn sie sich von NFC unterscheidet. Ausnahme im Klassenwächter
  // tests/passwort-nfc-klasse.test.js. Die Meldung bleibt dieselbe, ob ein oder zwei Versuche liefen.
  const nfc = String(passphrase).normalize('NFC');
  for (const p of (nfc === passphrase ? [nfc] : [nfc, passphrase])) {
    const key = await deriveKey(p, salt);
    try {
      return await decryptData({ iv: wrapper.iv, ct: wrapper.ct }, key, _aadFuerSchluesselhuelle(wrapper));
    } catch (e) { /* nächster Versuch oder die Meldung unten */ }
  }
  throw new Error('schluesseldatei-nicht-geoeffnet');
}
function istGeschuetzteSchluesseldatei(geparst) {
  return !!(geparst && typeof geparst === 'object' && PROTECTED_KEY_VERSION_ALLOWLIST.includes(geparst.vivodepotProtectedKey));
}
/* ══ ENDE HÜLLENSCHICHT ══ */

async function _antwortOeffnenJeFassung(umschlag, schluessel) {
  if (umschlag && umschlag.jwe) return JSON.parse((await antwortJweOeffnen(umschlag.jwe, schluessel)).klartext);
  return schluessel.passwort != null
    ? antwortEntschluesselnPasswort(umschlag, schluessel.passwort)
    : antwortEntschluesselnSchluessel(umschlag, schluessel.privateJwk);
}
function renderAntwortOeffnen(umschlag) {
  antwortUmschlag = umschlag;
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'sheet-screen';
  const perPasswort = umschlag.verfahren === 'einmalpasswort';
  wrap.innerHTML =
    '<div class="sheet vd-karte" role="main">' +
      '<h1 class="vd-h1">' + escapeHTML(STRINGS.antwortTitel) + '</h1>' +
      '<p class="hint vd-hinweis" id="antwort-kopf"><span id="antwort-vorgang"></span></p>' +
      '<p class="hint vd-hinweis">' + escapeHTML(perPasswort ? STRINGS.antwortHintPasswort : STRINGS.antwortHintSchluessel) + '</p>' +
      (perPasswort
        ? '<form id="antwort-form" autocomplete="off">' +
            '<input type="password" id="antwort-pw" class="pw-feld vd-feld" placeholder="' + escapeHTML(STRINGS.antwortPwPlaceholder) + '" autocomplete="off">' +
            '<div class="pw-fehler vd-fehler" id="antwort-fehler" hidden></div>' +
            '<div class="sheet-aktionen">' +
              '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
              '<button type="submit" class="btn vd-knopf--haupt">' + escapeHTML(STRINGS.pwOeffnen) + '</button>' +
            '</div>' +
          '</form>'
        : '<form id="antwort-key-form" autocomplete="off">' +
            '<input type="file" id="antwort-key" accept=".vdkey,.json,.jwk,application/json">' +
            '<input type="password" id="antwort-key-pw" class="pw-feld vd-feld" placeholder="' + escapeHTML(STRINGS.antwortKeyPw) + '" aria-label="' + escapeHTML(STRINGS.antwortKeyPw) + '" autocomplete="off">' +
            '<div class="pw-fehler vd-fehler" id="antwort-fehler" hidden></div>' +
            '<div class="sheet-aktionen">' +
              '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
              '<button type="submit" class="btn vd-knopf--haupt">' + escapeHTML(STRINGS.pwOeffnen) + '</button>' +
            '</div>' +
          '</form>') +
    '</div>';
  // Der Vorgang steht in der fremden Datei: er kommt als Text in die Seite, nie ins Markup.
  const vorgangFeld = el('antwort-vorgang');
  if (vorgangFeld) vorgangFeld.textContent = satzMit(STRINGS.antwortVorgang, { vorgang: umschlag.vorgang || '—' });
  // Neue Form (U2-ADR-520 Nr. 3): der Kopf trägt kein Aktenzeichen; der Vorgang steht nach dem Öffnen auf dem Blatt.
  if (!umschlag.vorgang && el('antwort-kopf')) el('antwort-kopf').hidden = true;
  el('btn-zurueck').addEventListener('click', () => { antwortUmschlag = null; renderWelcome(); });
  const fehler = (text) => { const f = el('antwort-fehler'); f.textContent = text; f.hidden = false; };
  if (perPasswort) {
    el('antwort-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = el('antwort-pw').value;
      try {
        const offen = await antwortOeffnenMitSignatur(umschlag, { passwort: pw });
        el('antwort-pw').value = '';
        renderAntwort(offen.datensatz, umschlag, offen.signatur);
      } catch (err) { el('antwort-pw').value = ''; fehler(antwortOeffnenFehlerText(err)); el('antwort-pw').focus(); }
    });
    const pf = el('antwort-pw'); if (pf && pf.focus) pf.focus();
  } else {
    el('antwort-key-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const feld = el('antwort-key');
      const datei = feld && feld.files && feld.files[0];
      const pwFeld = el('antwort-key-pw');
      let passwort = pwFeld.value;
      pwFeld.value = '';
      if (!datei) return;
      await antwortMitSchluesseldateiOeffnen(umschlag, datei, passwort, fehler);
      passwort = null;
    });
  }
}
/* Die Antwort mit der Schlüsseldatei öffnen: eine verschlüsselte Datei (.vdkey) mit ihrem Passwort, eine ältere
   Klartext-Datei weiterhin, mit Hinweis auf das Neu-Speichern im Studio. Das JWK lebt nur in diesem Aufruf; das
   Passwort hält niemand über ihn hinaus (JavaScript kann einen String nicht nullen, nur den Verweis fallen lassen). */
function _schluesseldateiText(datei) {
  return new Promise((ok, nein) => {
    const reader = new FileReader();
    reader.onload = () => ok(String(reader.result));
    reader.onerror = () => nein(new Error('unlesbar'));
    reader.readAsText(datei);
  });
}
async function antwortMitSchluesseldateiOeffnen(umschlag, datei, passwort, fehler) {
  let inhalt = null, jwk = null, klartext = false;
  try {
    try { inhalt = JSON.parse(await _schluesseldateiText(datei)); }
    catch (e) { fehler(STRINGS.antwortKeyUnlesbar); return false; }
    if (istGeschuetzteSchluesseldatei(inhalt)) {
      if (!passwort) { fehler(STRINGS.antwortKeyPw); return false; }
      try { jwk = await entschluesseleSchluesselJwk(inhalt, passwort); }
      catch (e) { fehler(STRINGS.antwortKeyFalsch); return false; }
    } else {
      jwk = inhalt;
      klartext = !!(jwk && typeof jwk === 'object' && jwk.d);
    }
    // Seit V3b trägt die Schlüsseldatei ihre Anfrage (ungeschützt, Abdruck im JWK); eine ältere Datei hat kein solches Feld.
    const anfrageText = (istGeschuetzteSchluesseldatei(inhalt) && typeof inhalt.anfrage === 'string') ? inhalt.anfrage : undefined;
    let offen;
    try { offen = await antwortOeffnenMitSignatur(umschlag, anfrageText === undefined ? { privateJwk: jwk } : { privateJwk: jwk, anfrageText }); }
    catch (e) { fehler(antwortOeffnenFehlerText(e)); return false; }
    jwk = null; inhalt = null;
    renderAntwort(offen.datensatz, umschlag, offen.signatur);
    const blatt = klartext && el('antwort-blatt');
    if (blatt) {
      // Über das DOM statt über eine HTML-Senke: der Hinweis ist reiner Text.
      const hinweis = document.createElement('p');
      hinweis.className = 'hint vd-hinweis'; hinweis.id = 'antwort-klartext-hinweis'; hinweis.textContent = STRINGS.antwortKeyKlartext;
      blatt.insertBefore(hinweis, blatt.firstChild);
    }
    return true;
  } finally {
    inhalt = null; jwk = null; passwort = null;
  }
}
/* Das Blatt. Es zeigt GENAU, was `antwortAnzeigeModell` hergibt — nicht mehr (es gibt kein
   Depot dahinter) und nicht weniger (die Aussagen über die Teilantwort sind das Wertvollste
   daran). Weitergeben als Datensatz: der Klartext, den die Bürgerin herausgegeben hat, als
   Datei — für die Fachanwendung der Institution. */
let antwortDatensatz = null;
let antwortSignatur = null;
/* Herkunft je Angabe (Custody-Bauplan Punkt 1, 26.09.2026): das Modell rechnet `herkunft` je Angabe schon aus
   ('geprueft' erst mit einem selbst nachgeprüften Nachweis, antwortAngabeHerkunft) — gezeigt wurde es nicht.
   Die Klinik soll sehen, welche Angabe die Person selbst gemacht hat und welche aus einem geprüften Nachweis stammt.
   Probe: tests/lese-app-antwort-herkunft.test.js. */
function antwortHerkunftHTML(f, statt) {
  const geprueft = f.herkunft === 'geprueft';
  return ' <span class="weg-hint antwort-herkunft vd-hinweis" data-herkunft="' + (geprueft ? 'geprueft' : 'eingetragen') + '">' +
    escapeHTML(statt || (geprueft ? STRINGS.antwortHerkunftGeprueft : STRINGS.antwortHerkunftEingetragen)) + '</span>';
}
/* Der Kopf der Antwort: wer antwortet, in welcher Rolle, auf wessen Anfrage (U2-ADR-437). „für …" nur, wenn die
   Zeile darunter („Angaben zu …") die vertretene Person nicht ohnehin nennt. */
function _answerPersonText(person) {
  return listed([STRINGS.antwortAngabenZu.replace('{name}', person.name)].concat(person.geboren ? STRINGS.antwortGeboren.replace('{datum}', person.geboren) : []));
}
function antwortAbsenderSatz(m) {
  const stelle = m.von || '—';
  const a = m.absender;
  const setze = (t, w) => t.replace('{name}', w.name || '').replace('{rolle}', w.rolle || '').replace('{fuer}', w.fuer || '').replace('{stelle}', stelle);
  if (!a) return setze(STRINGS.antwortAbsenderOhne, {});
  if (a.rolle === 'kreis' && a.fuer) return setze(STRINGS.antwortAbsenderAusTeil, a);
  const fuerGenannt = !a.fuer || (m.person && m.person.name === a.fuer);
  const rolle = a.rolle === 'selbst' ? STRINGS.antwortRolleSelbst
    : a.rolle === 'bevollmaechtigt' ? (fuerGenannt ? STRINGS.antwortRolleBevollmaechtigt : setze(STRINGS.antwortRolleBevollmaechtigtFuer, a))
    : (a.rolle === 'teil' && a.fuer) ? setze(STRINGS.antwortRolleTeil, a) : '';
  return rolle ? setze(STRINGS.antwortAbsenderVon, { name: a.name, rolle }) : setze(STRINGS.antwortAbsenderVonOhneRolle, a);
}
/* EINE Aussage über der Liste statt eines Vermerks an jeder Zeile (Kalt-Lesetest 26.09.2026): zehnmal „von der Person angegeben"
   liest niemand, eine Zeile schon. Einen Vermerk trägt nur die Angabe, die von der Mehrheit abweicht — sind alle gleich, keine.
   Die Aussage selbst bleibt dieselbe (geprüft erst mit nachgeprüftem Nachweis, antwortAngabeHerkunft), nur ihr Ort ändert sich. */
function antwortHerkunftAbweichung(felder) {
  const n = felder.filter((f) => f.herkunft === 'geprueft').length;
  if (!n || n === felder.length) return null;
  return n * 2 <= felder.length ? 'geprueft' : 'eingetragen';
}
function antwortHerkunftZeileHTML(felder, id) {
  if (!felder.length) return '';
  const n = felder.filter((f) => f.herkunft === 'geprueft').length;
  const satz = !n ? STRINGS.antwortHerkunftAlleEingetragen
    : n === felder.length ? STRINGS.antwortHerkunftAlleGeprueft
      : STRINGS.antwortHerkunftZaehlung.replace('{n}', String(n)).replace('{m}', String(felder.length));
  return '<p class="antwort-herkunft-zeile" id="' + id + '" data-herkunft="' + (n === felder.length ? 'geprueft' : n ? 'gemischt' : 'eingetragen') + '">'
    + escapeHTML(satz) + '</p>';
}
