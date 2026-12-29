function _anfrageAntwortAusgeben(eintrag, ds) {
  const art = (eintrag.anfrage.antwort && eintrag.anfrage.antwort.art) || 'einmalpasswort';
  if (art === 'schluesselpaar') return _anfrageAntwortSchreiben(eintrag, ds, {});
  /* In der Demo (Durchsicht 28.09.2026): wer auf „Herausgeben" klickte, stand vor einem Passwort, das er nicht kennen konnte — eine
     Sackgasse. Die Demo erzählt, wie das Passwort zu der Person kam, und trägt es sichtbar ein. Nur mit gebackenem Demo-Block und
     nur in der laufenden Vorführung; im Produkt bleibt das Feld leer und verdeckt. */
  const demo = (typeof imVorfuehrung === 'function' && imVorfuehrung()) ? _vorfuehrungText('einmalpasswortBeispiel') : '';
  ui.modal({
    titel: STRINGS.antwortPasswortTitel,
    // Studio W3, U-9: ein Absatz — woher das Passwort kommt, wozu es dient, dass es nicht das eigene Depot-Passwort ist.
    koerperHTML: '<p id="antwort-pw-getrennt">' + escapeHTML(STRINGS.antwortPasswortGetrennt.replace('{von}', String(eintrag.von || ''))) + '</p>'
      + (demo ? '<p class="einst-hint" id="antwort-pw-demo">' + escapeHTML(_vorfuehrungText('einmalpasswortSzene')) + '</p>' : '')
      + (demo ? '<input type="text" id="antwort-pw" class="feld-input" autocomplete="off"' : '<input type="password" id="antwort-pw" class="feld-input" autocomplete="off"')
      + (demo ? ' value="' + escapeHTML(demo) + '"' : '')
      + ' aria-label="' + escapeHTML(STRINGS.antwortPasswortTitel) + '">',
    primaerLabel: STRINGS.anfrageAntwortenCta,
    onPrimaer: (schliessen) => {
      const el = document.getElementById('antwort-pw');
      const pw = el ? el.value : '';
      if (!pw) return;                     // ohne Passwort gibt es nichts zu verschlüsseln
      schliessen();
      // Auch in der Vorführung: dieselbe Regel wie im Produkt (ein kurzes Beispiel-Passwort zeigt den Hinweis).
      if (_einmalpasswortKurz(pw)) return _einmalpasswortKurzHinweis(eintrag, ds, pw);
      _anfrageAntwortSchreiben(eintrag, ds, { passwort: pw });
    },
  });
}
/* Ohne Ed25519 im Browser (Schalter an): ein Satz vor dem Senden, die Person entscheidet (U2-ADR-501 Punkt 30). Kein Abbruch —
   die Person muss antworten können. */
/* Die Bilderzeile einer QR-Serie mit dem Hinweis darüber, „Teil i von n“ unter jedem Bild. EINE Stelle für die EUDIW-Übergabe
   und die Antwort als QR (RbB „Antwort als QR-Serie“, 16.11.2026). Das Zeichnen braucht window.qrcode; ein Teil, der nicht
   gezeichnet werden kann, bleibt ohne Bild, die Nummer steht trotzdem da. Kein eigener Ausgabeweg: eingeordnet sind die Aufrufer. */
/* Rand eines QR-Bilds in Pixeln: die Ruhezone (QR_RUHEZONE_MODULE) mal Zellgröße. Die Bibliothek nimmt den Rand in Pixeln, nicht in Modulen. */
function qrRandPx(zelle) { return QR_RUHEZONE_MODULE * zelle; }
/* The cell size of a QR image, px per module, is a measure of the appearance module: `qrCell`, and `qrCellCard` for the
   contacts of the emergency card on the screen. No product is built without them (tools/lib/produkt-text-erzeugen.js). Without the measure, or
   with a smaller one, QR_CELL_MIN is drawn. Tests: tests/ui-measures-breakpoints-qr.test.js, tests/mit-modul/qr-images-read-back.test.js. */
const QR_CELL_MIN = 4;   // px per module, a protective limit of the core: no module, built in or loaded, draws a smaller code
function qrCell(name) { return Math.max(QR_CELL_MIN, Math.round(uiMeasure(name || 'qrCell'))); }
function qrImageAddress(qr) { const cell = qrCell(); return qr.createDataURL(cell, qrRandPx(cell)); }
/* Ein QR-Bild als <img> für den Bildschirm: Ruhezone und eine Beschreibung für Bildschirmleser, die aus dem Textsatz kommt. */
function qrBildTag(qr, mass, beschreibung) { const zelle = qrCell(mass); return qr.createImgTag(zelle, qrRandPx(zelle), String(beschreibung || '')); }
function qrTeileBilderHTML(teile, hinweis) {
  let bilder = '';
  for (const t of (teile || [])) {
    const nummer = satzMit(STRINGS.exportBereichQrTeilVon, { n: t.index, m: t.gesamt });
    let imgTag = '';
    try { const qr = window.qrcode(0, 'M'); qr.addData(t.rahmen); qr.make();
      imgTag = qrBildTag(qr, 'qrCell', nummer); }
    catch (e) { imgTag = ''; }
    imgTag += textElement('div', 'class="qr-teil-nr"', nummer);
    bilder += '<div class="qr-teil">' + imgTag + '</div>';
  }
  return '<p class="einst-hint">' + escapeHTML(String(hinweis || '')) + '</p><div class="qr-teile">' + bilder + '</div>';
}
/* Die Antwort als QR-Serie (U2-ADR-449, Nachtrag 16.11.2026). Die Serie trägt die JWE zeichengleich, in der Rahmenform
   „VDQR|gid|i/n|…“, die die Lese-App liest (verarbeiteQrText). Die Grenze ist dieselbe wie bei der Anlass-Serie
   (ANLASS_QR_TEILE_MAX), keine zweite Zahl. Über der Grenze ist `ueberGrenze` gesetzt: das Fenster zeigt dann kein Bild und sagt
   den Wechsel zu Datei oder Link an. Probe: tests/mit-modul/antwort-qr-rundlauf.test.js. */
function antwortQrTeile(jwe, opt) {
  const teile = qrTeilePacken(String(jwe == null ? '' : jwe), (opt && opt.maxNutzlast) || undefined);
  const ueberGrenze = teile.length > ((opt && opt.maxTeile) || ANLASS_QR_TEILE_MAX);
  return { teile, anzahl: teile.length, ueberGrenze };
}
/* Das Fenster der Serie. `gezeigt` läuft, sobald die Bilder stehen (die Anfrage gilt dann als beantwortet), `geschlossen` beim
   Schließen (die freiwillige Nachfrage „Herausgegeben“). Über der Grenze bietet es die anderen Wege an: Datei und, nur für eine
   signierte Antwort, Link. */
function _antwortQrZeigen(jwe, wege) {
  const q = antwortQrTeile(jwe);
  const hatLib = (typeof window !== 'undefined' && typeof window.qrcode === 'function');
  if (q.ueberGrenze || !hatLib) {
    const satz = q.ueberGrenze
      ? STRINGS.antwortQrZuGross.replace('{n}', String(q.anzahl)).replace('{max}', String(ANLASS_QR_TEILE_MAX))
      : STRINGS.exportQrFehlt;
    ui.modal({
      titel: STRINGS.antwortQrKnopf,
      koerperHTML: '<p class="einst-hint" id="antwort-qr-anderer-weg">' + escapeHTML(satz) + '</p>',
      primaerLabel: STRINGS.herunterladenKnopf,
      onPrimaer: (s) => { s(); wege.herunterladen(); },
      zweitAktion: wege.linkSenden ? { label: STRINGS.linkSendenKnopf, handler: (s) => { s(); wege.linkSenden(); } } : undefined,
    });
    return q;
  }
  ui.modal({
    titel: STRINGS.antwortQrKnopf,
    koerperHTML: qrTeileBilderHTML(q.teile, STRINGS.antwortQrHinweis),
    primaerLabel: STRINGS.btnSchliessen, ohneAbbrechen: true, beimSchliessen: 'primaer',
    onPrimaer: (s) => { s(); if (wege.geschlossen) wege.geschlossen(); },
  });
  if (wege.gezeigt) wege.gezeigt();
  return q;
}
function _anfrageAntwortSchreiben(eintrag, ds, opt) {
  if (ANTWORT_SIGNIEREN && !(opt && opt.ohneSignaturBestaetigt)) {
    return ed25519Verfuegbar().then((kann) => {
      if (kann) return _anfrageAntwortSchreiben(eintrag, ds, Object.assign({}, opt, { ohneSignaturBestaetigt: true }));
      return new Promise((fertig) => ui.modal({
        titel: STRINGS.anfrageAntwortenCta,
        koerperHTML: '<p id="antwort-ohne-signatur-browser">' + escapeHTML(STRINGS.antwortUnsigniertBrowser) + '</p>',
        primaerLabel: STRINGS.anfrageAntwortenCta,
        onPrimaer: (schliessen) => { schliessen(); fertig(_anfrageAntwortSchreiben(eintrag, ds, Object.assign({}, opt, { ohneSignaturBestaetigt: true }))); },
        onAbbrechen: () => fertig(undefined),
      }));
    });
  }
  const o = Object.assign({ anbieterId: eintrag.anbieterId || null }, opt || {});
  delete o.ohneSignaturBestaetigt;
  /* Was nach der Ausgabe geschieht (die Übernahme einer Wahl ins Depot, ANTWORT_NACH_AUSGABE am Datensatz), läuft einmal, an
     der Stelle, an der die Anfrage als beantwortet vermerkt wird, und hält die Antwort bei einem Fehler nicht auf. */
  const beantwortet = () => {
    anfrageBeantwortetVermerken(eintrag.anfrage.vorgang, eintrag.anbieterId);
    const nach = (ds && typeof ds === 'object') ? ANTWORT_NACH_AUSGABE.get(ds) : null;
    if (typeof nach === 'function') {
      ANTWORT_NACH_AUSGABE.delete(ds);
      try { nach(); } catch (e) { try { console.warn(e); } catch (_) {} }
    }
  };
  return vereinbarungFreigabeHolen('anfrage-antwort').then((vb) => (vb === false) ? undefined   // MyTerms Teil D
    // Signiert (Schalter ANTWORT_SIGNIEREN): die Anfrage wird hier FRISCH geprüft, nicht dem Flag am Eintrag geglaubt.
    : (ANTWORT_SIGNIEREN ? anfrageSignaturPruefen(_anfrageUmschlagAusEintrag(eintrag)).catch(() => null) : Promise.resolve(null))
      .then((pruef) => {
        let klartext = null;   // TODESFALL B: der Anhang des PDFs an die Stelle, byte-gleich zum Chiffrat-Inhalt
        return antwortVerschluesseln(ds, eintrag.anfrage, Object.assign({}, o, { pruef, klartextGesehen: (k) => { klartext = k; } }))
          .then((jwe) => ({ jwe, klartext }));
      }).then(({ jwe, klartext }) => {
    /* NUR CHIFFRAT (U2-ADR-449): jeder Feldwert liegt im JWE-Chiffrat. Lesbar ist nur der geschützte Kopf — Verfahren,
       zufällige Kennung, Füllung (U2-ADR-520 Nr. 3) —, den der Empfänger VOR dem Entschlüsseln braucht; er ist als AAD gebunden. */
    const blob = (typeof Blob === 'function') ? new Blob([jwe], { type: 'application/jose' }) : null;
    if (!blob || typeof dateiAusgeben !== 'function') return;
    /* Name ohne Freitext der Anfrage (U2-ADR-520 Nr. 3): Datum und die ersten sechs Zeichen der zufälligen Kennung aus dem Kopf.
       Das Aktenzeichen und der Zweck stünden sonst lesbar im Namen, sobald die Datei weitergegeben wird. Die Kennung ist base64url,
       also in Dateinamen sicher; die Stelle ordnet nach dem Öffnen über anfrage.vorgang zu. */
    const name = _dateiNamePraefix() + '_' + _dateinameWort('dateinameAntwort') + '_' + heuteLokal() + '_' + _antwortDateinameKennung(jwe) + '.jwe';
    // Herausgegeben (25.10.2026): wer gefragt hat und wofür, kennt die Anfrage — vorbelegt, änderbar.
    const vorbelegung = { empfaenger: eintrag.von, umfang: eintrag.anfrage.zweck || eintrag.anfrage.vorgang };
    const linkSendenGeht = () => !!(LINK_SENDEN_FUER_AUSZUEGE && antwortTraegtSignatur(jwe));
    // Der Datei-Weg steht vor dem gemeinsamen Abschluss; hinaus wird erst beim Aufruf gelesen.
    const herunterladen = () => dateiAusgeben(blob, name, 'application/jose').then((weg) => hinaus(weg));
    const hinaus = (weg) => {
      if (weg !== 'abgebrochen' && weg !== 'vorschau') {
        _weitergabeHinausWenn(vb, weg);
        beantwortet();
        anfrageEndeZeigen(eintrag, name, ds,   // Studio W3: ein Bildschirm, der stehen bleibt, statt eines Toasts
          () => _nachWeitergabeNachfragen('anfrage-antwort', weg, vb, vorbelegung), klartext);   // Herausgegeben (25.10.2026), erst nach „Fertig“
      }
    };
    // TODESFALL B: die Antwort als PDF an die Stelle, unverschlüsselt und ausdrücklich gewählt; danach derselbe Abschluss wie bei der Datei.
    // Hat die Person über „Link senden“ einen Link erzeugt, trägt der QR im PDF diesen Link, wenn die Zieldatei nicht hineinpasst.
    let antwortLink = null;
    const pdfJetzt = () => antwortPdfAusgeben(eintrag, ds, klartext, name, antwortLink).then(hinaus);
    /* Passt die Zieldatei nicht in den QR und gibt es noch keinen Link (Wort der Abstimmung 20.11.2026: erst Link, dann PDF, und die
       Wahl sagt es vorher): „Als PDF“ öffnet zuerst „Link senden“; nach dem Schließen des Link-Fensters entsteht das PDF mit dem Link. */
    const zuGross = !!(ds.zieldatei && typeof ds.zieldatei.inhalt === 'string' && typeof window !== 'undefined'
      && typeof window.qrcode === 'function' && !_antwortQrBild(_pdfUtf8AlsBinaerstring(ds.zieldatei.inhalt)));
    let linkSenden = null;
    const pdfAusgeben = () => ((zuGross && !antwortLink && linkSenden) ? linkSenden({ nachDemLink: () => (antwortLink ? pdfJetzt() : undefined) }) : pdfJetzt());
    if (zuGross) pdfAusgeben.hinweis = linkSendenGeht() ? STRINGS.antwortPdfErstLink : STRINGS.antwortPdfQrOhneLink;
    /* L1b: die Wahl „Herunterladen“, „Link senden“ oder „Als QR zeigen“. Den Link gibt es nur für eine signierte Antwort (K1); beantwortet
       ist die Anfrage, sobald der Link gebaut ist. Die QR-Serie gibt es für jede Antwort (U2-ADR-449, Nachtrag 16.11.2026); beantwortet
       ist sie, sobald die Bilder stehen. */
    linkSenden = linkSendenGeht()
      ? (weiter) => flowLinkSenden((o) => antwortLinkTeile(jwe, o), eintrag.anfrage.zweck || '', Object.assign({   // nie das Aktenzeichen (U2-ADR-520 Nr. 3)
        linkGebaut: (uri) => { antwortLink = uri || null; beantwortet(); },
        nachfrage: { weg: 'anfrage-antwort', vorbelegung },
      }, (weiter && typeof weiter.nachDemLink === 'function') ? { nachDemLink: weiter.nachDemLink } : {}))
      : null;
    const qrZeigen = () => _antwortQrZeigen(jwe, {
      herunterladen, linkSenden,
      gezeigt: () => { _weitergabeHinausWenn(vb, 'gezeigt'); beantwortet(); },
      geschlossen: () => _nachWeitergabeNachfragen('anfrage-antwort', 'gezeigt', vb, vorbelegung),
    });
    /* Mit return (Befund VERTAMA-SCHRITT6-NOTIZ-UNTER-FENSTER, 29.10.2026): in der Vorführung gibt die Wahl herunterladen() zurück,
       und die Station „ausgabe“ wartet darauf, bis das Fenster steht. Ohne return löste ihr Warten vorher auf, und die Notiz blieb unter
       dem Fenster. */
    return _ausgabeWegWaehlen(STRINGS.anfrageAntwortenCta, name, herunterladen, linkSenden, qrZeigen, pdfAusgeben);
  })).catch((e) => {
    if (ui && ui.toast) ui.toast(STRINGS.antwortFehlgeschlagen, 'warn');
    try { console.error('antwort-verschluesseln-fehlgeschlagen', e); } catch (_) {}
  });
}


/* NACHTRAGEN AN ORT UND STELLE, JE FELDTYP (Befund ANFRAGE-NACHTRAGEN-CODELISTE, HOCH, 19.10.2026).
   Anfrage und Zusammenstellen boten für jedes fehlende Feld EIN Textfeld an; dessen roher Text scheiterte an Code-Liste,
   Verweis und Liste und landete bei anderen Typen in falscher Form. Jetzt steht dort der Editor des Feldtyps — derselbe
   `feldInputHTML` wie im Bereich und im Assistenten (Chips, Verweis-Auswahl, Auswahl, Pillen, Kästchen, Datum, Liste mit
   „+ Hinzufügen“) — und gelesen wird er mit demselben `_feldWertAusEditor` wie im Assistenten. Geschrieben wird über den
   gemeinsamen Weg `zusammenstellungFeldFuellen`, den `schreiben` der Ansicht ruft. Kein neues Bauteil, nur die Klammer.
   Probe: tests/anfrage-nachtragen-feldtyp.test.js. */
function _listeRechtsraumHinweisHTML(sektorId, feld) {
  const t = (sektorId && bereichFeldHatRolle(sektorId, feld.id, 'instrumenteListe')) ? _rechtsraumAnlegeHinweis() : null;
  return t ? '<p class="einst-hint" data-rr-hinweis>' + escapeHTML(t) + '</p>' : '';
}
function _nachtragEditorHTML(kennung, attr, label) {
  const sel = kennungZuSelektor(kennung);
  const def = kennungFeldDef(kennung);
  if (!sel || !def) return '';
  const k = escapeHTML(kennung);
  /* Gibt es von einem Listen-Unterfeld mehrere Zeilen des Typs, ist „die Zeile“ nicht bestimmt (s. _nachtragListenZeileSetzen).
     Statt eines Editors, der nur scheitern kann, steht der Satz, wo zu ergänzen ist, und der Weg dorthin (oeffneSektorFeld). */
  const lsel = _listenSelektorZerlegen(sel.feldId);
  if (lsel && _nachtragListenZeilen(sel.sektorId, lsel).length > 1) {
    const sek = SEKTOR_BY_ID[sel.sektorId] || _sektorAusKatalog(sel.sektorId) || {};
    const bereich = String(anzeigeName(sek.label, STRINGS.anzeigeSammelBereich));
    return '<div class="zus-fuellen" data-' + attr + '="' + k + '" data-nachtrag-mehrdeutig="' + escapeAttr(kennung) + '">' +
      '<p class="einst-hint">' + escapeHTML(STRINGS.anfrageNachtragMehrdeutig.replace('{bereich}', bereich)) + '</p>' +
      '<button type="button" class="btn-mini" data-nachtrag-bereich="' + escapeHTML(sel.sektorId) + '" data-nachtrag-liste="' + escapeHTML(lsel.listeId) + '">' +
      escapeHTML(STRINGS.anfrageNachtragBereichOeffnen.replace('{bereich}', bereich)) + '</button></div>';
  }
  const liste = def.typ === 'liste';
  return '<div class="zus-fuellen" role="group" data-' + attr + '="' + k + '" aria-label="' + escapeHTML(labelled(STRINGS.zusFuellenPlatzhalter, label)) + '">' +
    // Eine Liste ohne Bereich: der Knopf mit dem Eintrag-Fenster. Die Eingaben des ersten Eintrags schreibt nur die Bereichsansicht.
    (liste ? _listeRechtsraumHinweisHTML(sel.sektorId, def) + feldInputHTML(def) : feldInputHTML(def, undefined, undefined, sel.sektorId)) +
    (liste ? '' : '<button type="button" class="btn-mini" data-' + attr + '-ok="' + k + '" aria-label="' + escapeHTML(labelled(STRINGS.zusFuellenAria, label)) + '">' +
      escapeHTML(STRINGS.zusFuellenAria) + '</button>') + '</div>';
}
/* Neu gezeichnet wird nach einer Eingabe erst, wenn der Tipp zu Ende ist und der Cursor in keinem anderen Nachtrage-Feld steht. Vorher
   ersetzte das Zeichnen mitten im Tipp das nächste Feld, der Tipp ging verloren. Geschrieben ist die Angabe da schon.
   Steht der Fokus auf „Eintragen“ derselben Zeile (Tabulator), geht er ins nächste Nachtrage-Feld. Probe: tests/e2e/anfrage-iphone-weg.spec.js. */
let _zeigerDruck = 0, _zeigerFolge = 0, _zeigerVerfolgt = false;
function _zeigerVerfolgen() {
  if (_zeigerVerfolgt || !document.addEventListener) return;
  _zeigerVerfolgt = true;
  const an = () => { _zeigerDruck = ++_zeigerFolge; };
  const aus = (ms) => () => { const n = _zeigerFolge; _ohneProzessHalt(setTimeout(() => { if (_zeigerDruck <= n) _zeigerDruck = 0; }, ms)); };
  ['pointerdown', 'mousedown'].forEach((n) => document.addEventListener(n, an, true));
  ['mouseup', 'click', 'pointercancel', 'keydown'].forEach((n) => document.addEventListener(n, aus(0), true));
  document.addEventListener('pointerup', aus(500), true);   // eine Berührung, auf die keine Maus-Ereignisse folgen
}
function _nachtragSpaeterZeichnen(c, box, el, attr, zeichnen) {
  const klammer = '[data-' + attr + ']';
  const versuch = () => {
    if (box.isConnected === false) return;   // schon neu gezeichnet oder die Ansicht gewechselt
    if (_zeigerDruck) { _ohneProzessHalt(setTimeout(versuch, 40)); return; }
    const a = document.activeElement;
    const zeile = a && a !== el && a.closest ? a.closest(klammer) : null;
    if (zeile && !(zeile === box && a.tagName === 'BUTTON')) {
      c.addEventListener('focusout', () => _ohneProzessHalt(setTimeout(versuch, 0)), { once: true });
      return;
    }
    const alle = zeile ? Array.from(c.querySelectorAll(klammer)) : [];
    const danach = zeile ? alle.slice(alle.indexOf(box) + 1).map((b) => b.getAttribute('data-' + attr)) : [];
    zeichnen();
    if (!zeile) return;
    const ziel = Array.from(c.querySelectorAll(klammer)).find((b) => danach.includes(b.getAttribute('data-' + attr)));
    const feld = ziel && ziel.querySelector('input,select,textarea,button');
    if (feld) feld.focus();
  };
  _ohneProzessHalt(setTimeout(versuch, 0));
}
/* Was die Person eingegeben hat und noch nicht übernommen ist (abgewiesen, oder gewählt ohne „Eintragen“), übersteht jedes Neuzeichnen: die
   Zeile zieht mit Eingabe, Fehlermeldung und Verdrahtung um. Ist die Angabe schon übernommen und gerade falsch geändert, steht die Zeile zum
   Berichtigen unter der übernommenen Angabe. Nur im selben Depot und in derselben Anfrage. Vor dem Zeichnen merken, nach dem Verdrahten zurückstellen. */
const _nachtragZeilen = (c, attr) => (c && c.querySelectorAll ? Array.from(c.querySelectorAll('[data-' + attr + ']')) : []);
const _nachtragOffene = (c, attr) => _nachtragZeilen(c, attr).filter((b) => b._nachtragOffen && b._nachtragDepot === data && b._nachtragAnfrage === _anfrageAktivId);
function _nachtragZurueckstellen(c, attr, offen) {
  for (const alt of offen) {
    const k = alt.getAttribute('data-' + attr);
    const neu = _nachtragZeilen(c, attr).find((b) => b.getAttribute('data-' + attr) === k);
    if (neu) { neu.replaceWith(alt); continue; }
    const da = Array.from(c.querySelectorAll('[data-anfrage-haken],[data-zus-treffer]')).find((e) => (e.getAttribute('data-anfrage-haken') || e.getAttribute('data-zus-treffer')) === k);
    const li = da && da.closest('li');
    if (li) { const eigene = document.createElement('li'); eigene.appendChild(alt); li.after(eigene); }
    else if (da) da.appendChild(alt);
  }
}
// `sichern` schreibt die Angabe, `zeichnen` zeigt die Ansicht neu: nach „Eintragen“ und einem Listeneintrag sofort, nach einer Eingabe im Feld später.
function _nachtragVerdrahten(c, attr, sichern, zeichnen) {
  if (!c || !c.querySelectorAll) return;
  _zeigerVerfolgen();
  const schreiben = (k, wert) => { const r = sichern(k, wert); if (r && r.ok) zeichnen(k); return r; };
  c.querySelectorAll('[data-' + attr + ']').forEach((box) => {
    const k = box.getAttribute('data-' + attr);
    const sel = kennungZuSelektor(k);
    const def = kennungFeldDef(k);
    if (!sel || !def) return;
    const zumBereich = box.querySelector('[data-nachtrag-bereich]');
    if (zumBereich) {
      zumBereich.onclick = () => oeffneSektorFeld(zumBereich.getAttribute('data-nachtrag-bereich'), zumBereich.getAttribute('data-nachtrag-liste'));
      return;
    }
    box._nachtragDepot = data;
    box._nachtragAnfrage = _anfrageAktivId;
    let steht = null;   // was aus dieser Zeile schon geschrieben ist, solange sie noch steht
    if (box.addEventListener) {
      const beruehrt = () => { box._nachtragOffen = true; };
      box.addEventListener('input', beruehrt, true);
      box.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('[aria-pressed],.chip')) beruehrt(); }, true);
    }
    const uebernehmen = (wert) => {
      const w = (wert !== undefined) ? wert : _feldWertAusEditor(box, def);
      if (w === undefined) return undefined;
      const vorher = box._nachtragOffen;
      box._nachtragOffen = false;
      if (steht !== null && steht === JSON.stringify(w)) { zeichnen(k); return { ok: true }; }
      const r = schreiben(k, w);
      if (!r || !r.ok) box._nachtragOffen = vorher;
      return r;
    };
    const eingegeben = (el) => {
      const w = _feldWertAusEditor(box, def);
      if (w === undefined) return;
      if (steht !== JSON.stringify(w)) {
        const r = sichern(k, w);
        if (!r || !r.ok) return;
        steht = JSON.stringify(w);
        const marke = box.parentNode && box.parentNode.querySelector && box.parentNode.querySelector('.export-zz-zustand');
        if (marke) marke.textContent = '';   // die Zeile steht noch, „fehlt“ stimmt nicht mehr
      }
      box._nachtragOffen = false;
      _nachtragSpaeterZeichnen(c, box, el, attr, () => zeichnen(k));
    };
    if (def.typ === 'liste') {
      box.querySelectorAll('[data-eintrag-hinzufuegen]').forEach((b) => {
        b.onclick = () => flowListenEintragHinzufuegen(sel.sektorId, def, {}, (eintrag) => schreiben(k, eintrag));
      });
      return;
    }
    const ok = box.querySelector('[data-' + attr + '-ok]');
    if (ok) ok.onclick = () => uebernehmen();
    box.querySelectorAll('[data-edit]').forEach((el) => { el.onchange = () => eingegeben(el); });
    // Verweis: dieselbe Inline-Anlage wie im Assistenten (renderWizard) — „+ Neu …“ bzw. Hochladen in die Mappe.
    if (def.typ === 'ref') {
      const wahl = box.querySelector('[data-edit-ref="' + def.id + '"]');
      if (wahl) wahl.onchange = () => {
        if (wahl.value === '__upload__') {
          wahl.value = '';
          flowMappeUpload(sel.sektorId, (neuId) => uebernehmen({ ref: neuId, override: '' }), true);   // UNTERLAGE-NICHT-LOESCHBAR: Verweisfeld
          return;
        }
        if (wahl.value === '__neu__') {
          wahl.value = '';
          flowRefNeueEntitaet(def, (neuId) => uebernehmen({ ref: neuId, override: '' }));
          return;
        }
        eingegeben(wahl);
      };
      const ov = box.querySelector('[data-edit-override="' + def.id + '"]');
      if (ov) ov.onchange = () => eingegeben(ov);
    }
    if (def.typ === 'refMehrfach') _refMehrfachVerdrahten(box, (fid) => (fid === def.id ? def : null));
    if (def.codeListe) _chipFelderVerdrahten(box);
  });
}

/* Der Bildschirm selbst (Kette, Auftrag 4, Zug 2). KEIN neuer Menüpunkt: er wird aus der
   Herausgeben-Tür geöffnet, wo der Mensch ohnehin steht, wenn er etwas hinausgeben will. */
function renderZusammenstellen() {
  const c = document.getElementById('content');
  const treffer = zusammenstellenTreffer(_zusammenstellungSuche);
  const auswahl = zusammenstellungAuswahl();
  const gewaehlt = new Set(auswahl);
  let html = '<div class="content-narrow">' +
    '<div class="bereich-kopf"><span class="ico">' + svgIcon(ICONS.fileDown, 'iconHeading') + '</span>' +
    '<h2>' + escapeHTML(STRINGS.zusTitel) + '</h2></div>' +
    textElement('p', 'class="sektor-intro"', STRINGS.zusIntro) +
    // D2 (Laufzettel Nacht 21./22.08.2026, A483) — GEMESSEN: die Überschrift „Das geht mit (N)"
    // wechselt lautlos, kein Live-Bereich sagt eine Aufnahme an. Rein akustisch (sr-only) — die
    // sichtbare Liste sagt es der sehenden Bürgerin bereits, eine Ansage zusätzlich wäre dort Lärm.
    '<div id="zus-live" class="sr-only" aria-live="polite"></div>';

  // 1 · Suchfeld
  html += '<div class="sektion"><label class="feld-label" for="zus-suche">' + escapeHTML(STRINGS.zusSucheLabel) + '</label>' +
    '<input type="text" id="zus-suche" class="feld-input" value="' + escapeHTML(_zusammenstellungSuche) + '"' +
    ' placeholder="' + escapeHTML(STRINGS.zusSuchePlatzhalter) + '"></div>';

  /* Behaltene Zusammenstellungen zuerst: „Wer dreimal im Jahr dasselbe an dieselbe Stelle gibt,
     stellt es einmal zusammen." Ohne diesen Block wäre das Behalten eine Einbahnstraße. */
  const behalteneListe = zusammenstellungenLesen();
  if (behalteneListe.length) {
    html += '<div class="sektion"><h3 class="sektion-titel">' + escapeHTML(STRINGS.zusBehaltene) + '</h3><div class="herausgeben-chooser">';
    for (const z of behalteneListe) {
      html += '<button type="button" class="btn btn-sek" data-zus-laden="' + escapeHTML(z.id) + '">' +
        escapeHTML(z.name) + ' <span class="fs-sm">(' + (Array.isArray(z.kennungen) ? z.kennungen.length : 0) + ')</span></button>';   // v842 (D5): die Liste kommt ungeprüft aus dem Depot
    }
    html += '</div></div>';
  }

  // 3 · aufgenommene Liste (oben, damit sie beim Suchen nicht aus dem Blick gerät)
  html += '<div class="sektion"><h3 class="sektion-titel">' + escapeHTML(STRINGS.zusAufgenommen) + ' (' + auswahl.length + ')</h3>';
  if (!auswahl.length) {
    html += textElement('p', 'class="einst-hint"', STRINGS.zusNochNichts);
  } else {
    html += '<ul class="export-geht-liste" id="zus-liste">';
    for (const k of auswahl) {
      const def = kennungFeldDef(k);
      html += '<li data-zus-kennung="' + escapeHTML(k) + '">' + escapeHTML((def && def.label) || k) +
        ' <button type="button" class="btn-mini" data-zus-weg="' + escapeHTML(k) + '"' +
        ' aria-label="' + escapeHTML(labelled(STRINGS.zusEntfernen, (def && def.label) || k)) + '">' +
        escapeHTML(STRINGS.zusEntfernen) + '</button></li>';
    }
    html += '</ul>';
    html += '<label class="feld-label" for="zus-name">' + escapeHTML(STRINGS.zusNameLabel) + '</label>' +
      '<input type="text" id="zus-name" class="feld-input" value="' + escapeHTML(_zusammenstellungName) + '">' +
      '<div class="bereich-aktionen">' +
      '<button class="btn btn-sek" id="zus-behalten">' + escapeHTML(STRINGS.zusBehalten) + '</button>' +
      '<button class="btn" id="zus-herausgeben">' + escapeHTML(STRINGS.zusHerausgeben) + '</button>' +
      '</div>';
  }
  html += '</div>';

  // 2 · Treffer — ausgefüllte zuerst, leere gekennzeichnet UND an Ort und Stelle füllbar
  html += '<div class="sektion"><h3 class="sektion-titel">' + escapeHTML(STRINGS.zusTreffer) + ' (' + treffer.length + ')</h3>';
  /* Austausch (11.11.2026): das Angebot steht nach Bereichen gegliedert, jede Gruppe aufklappbar, höchstens eine offen.
     Vorher stand jede Angabe des Depots in einer flachen Liste (mehrere hundert Zeilen, gekappt bei 120). Bei einer Suche
     öffnet sich die erste Gruppe mit Treffern; ohne Suche ist keine offen, bis die Person eine wählt. */
  const gruppen = [];
  for (const t of treffer) {
    let g = gruppen.length && gruppen[gruppen.length - 1].bereich === t.bereich ? gruppen[gruppen.length - 1] : gruppen.find((x) => x.bereich === t.bereich);
    if (!g) { g = { bereich: t.bereich, label: t.bereichLabel, zeilen: [] }; gruppen.push(g); }
    g.zeilen.push(t);
  }
  let offen = gruppen.some((g) => g.bereich === _zusammenstellungGruppeOffen) ? _zusammenstellungGruppeOffen : null;
  if (!offen && _suchForm(_zusammenstellungSuche).trim() && gruppen.length) offen = gruppen[0].bereich;
  html += '<div class="export-rueckhalte-liste" id="zus-treffer">';
  for (const g of gruppen) {
    html += '<details class="einst-abschnitt" data-zus-gruppe="' + escapeHTML(g.bereich) + '"' + (g.bereich === offen ? ' open' : '') + '>' +
      '<summary><span class="einst-abschnitt-titel">' + escapeHTML(g.label) + '</span>' +
      '<span class="einst-abschnitt-status">' + escapeHTML(String(g.zeilen.length)) + '</span></summary>';
    for (const t of g.zeilen) {
      const drin = gewaehlt.has(t.kennung);
      html += '<div class="export-zz' + (t.gefuellt ? '' : ' export-zz-gehalten') + '" data-zus-treffer="' + escapeHTML(t.kennung) + '">' +
        '<span class="export-zz-lab">' + escapeHTML(t.label) +
        (t.gefuellt ? '' : textElement('span', 'class="export-zz-zustand"', STRINGS.zusLeer)) +
        '</span>';
      if (!t.gefuellt) html += _nachtragEditorHTML(t.kennung, 'zus-fuellen', t.label);
      html += '<button type="button" class="btn-mini export-zz-btn" data-zus-nimm="' + escapeHTML(t.kennung) + '"' +
        (drin ? ' disabled' : '') +
        ' aria-pressed="' + (drin ? 'true' : 'false') + '"' +
        ' aria-label="' + escapeHTML(labelled(drin ? STRINGS.zusSchonDrin : STRINGS.zusAufnehmen, t.label)) + '">' +
        escapeHTML(drin ? STRINGS.zusSchonDrin : STRINGS.zusAufnehmen) + '</button></div>';
    }
    html += '</details>';
  }
  html += '</div></div></div>';
  const offeneZeilen = _nachtragOffene(c, 'zus-fuellen');
  c.innerHTML = html;

  // Höchstens eine Gruppe offen: wer eine öffnet, schließt die andere; der Stand überlebt das Neuzeichnen der Ansicht.
  c.querySelectorAll('details[data-zus-gruppe]').forEach((d) => {
    d.ontoggle = () => {
      const id = d.getAttribute('data-zus-gruppe');
      if (d.open) {
        _zusammenstellungGruppeOffen = id;
        c.querySelectorAll('details[data-zus-gruppe]').forEach((x) => { if (x !== d && x.open) x.open = false; });
      } else if (_zusammenstellungGruppeOffen === id) _zusammenstellungGruppeOffen = null;
    };
  });
  const suche = document.getElementById('zus-suche');
  if (suche) {
    suche.oninput = () => { _zusammenstellungSuche = suche.value; renderZusammenstellen();
      const s2 = document.getElementById('zus-suche'); if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); } };
  }
  c.querySelectorAll('[data-zus-laden]').forEach(b => {
    b.onclick = () => {
      const z = zusammenstellungenLesen().find(x => x && x.id === b.getAttribute('data-zus-laden'));
      if (!z) return;
      _zusammenstellungAuswahl = z.kennungen.slice();
      _zusammenstellungName = z.name;
      renderZusammenstellen();
    };
  });
  // D2 (A483) — die eine Ansage-Stelle für beide Richtungen (aufnehmen/entfernen); ruft NACH
  // renderZusammenstellen() neu, weil dieses den Live-Bereich frisch ins DOM schreibt — eine
  // Ansage VOR dem Neuaufbau träfe ein Element, das gleich verworfen wird.
  const zusAnsagen = (satzVorlage, kennung) => {
    const live = document.getElementById('zus-live');
    if (!live) return;
    const def = kennungFeldDef(kennung);
    live.textContent = satzVorlage.replace('{feld}', anzeigeName(def && def.label, STRINGS.anzeigeSammelFeld));
  };
  c.querySelectorAll('[data-zus-nimm]').forEach(b => {
    b.onclick = () => {
      const k = b.getAttribute('data-zus-nimm');
      zusammenstellungAufnehmen(k); renderZusammenstellen(); zusAnsagen(STRINGS.zusAufgenommenAnsage, k);
    };
  });
  c.querySelectorAll('[data-zus-weg]').forEach(b => {
    b.onclick = () => {
      const k = b.getAttribute('data-zus-weg');
      zusammenstellungEntfernen(k); renderZusammenstellen(); zusAnsagen(STRINGS.zusEntferntAnsage, k);
    };
  });
  /* An Ort und Stelle füllen: der Wert wird geschrieben, das Feld AUFGENOMMEN, und die schon
     aufgenommene Liste bleibt stehen. Beides zusammen ist der Zug — ein Füllen, das die Liste
     verliert, wäre keins. */
  _nachtragVerdrahten(c, 'zus-fuellen', (k, wert) => {
    const r = zusammenstellungFeldFuellen(k, wert, true);
    if (!r.ok) { if (ui && ui.toast) ui.toast(STRINGS.zusFuellenFehler, 'warn'); return r; }
    zusammenstellungAufnehmen(k);
    return r;
  }, (k) => { renderZusammenstellen(); zusAnsagen(STRINGS.zusAufgenommenAnsage, k); });
  _nachtragZurueckstellen(c, 'zus-fuellen', offeneZeilen);
  const nameEl = document.getElementById('zus-name');
  if (nameEl) nameEl.oninput = () => { _zusammenstellungName = nameEl.value; };
  const behalten = document.getElementById('zus-behalten');
  if (behalten) behalten.onclick = () => {
    const r = zusammenstellungSpeichern(_zusammenstellungName, zusammenstellungAuswahl());
    if (r.ok) stillGesichertMelden(STRINGS.zusBehaltenOk.replace('{name}', () => r.eintrag.name), 'ok');
    else if (ui && ui.toast) ui.toast(r.grund === 'name' ? STRINGS.zusBehaltenOhneName : STRINGS.zusBehaltenLeer, 'warn');
  };
  const heraus = document.getElementById('zus-herausgeben');
  if (heraus) heraus.onclick = () => flowZusammenstellungHerausgeben();
}
/* Die eigene Zusammenstellung geht denselben Weg wie ein Anlass: erst die Übersicht („das wird
   herausgegeben"), dann die drei Ausgaben aus einem Lauf. */
function flowZusammenstellungHerausgeben(kennungenOpt, nameOpt) {
  const kennungen = Array.isArray(kennungenOpt) ? kennungenOpt : zusammenstellungAuswahl();
  if (!kennungen.length) { if (ui && ui.toast) ui.toast(STRINGS.zusBehaltenLeer, 'info'); return; }
  const name = nameOpt || _zusammenstellungName || STRINGS.zusTitel;
  /* U2-ADR-079 auch hier: aus einem Sub-Depot fragt derselbe Dialog wie im Bereichs- und im Anlass-Weg, wie die vertretende
     Person erscheint; die Antwort (`anker`) geht in den Datensatz (vertretung.handelnd) und damit in den Fuß des PDFs. */
  const uebersicht = (anker) => flowExportUebersicht({
    kennungen,
    titel: name,
    aufFortfahren: (o) => mitVereinbarung('zusammenstellung', (vb) => {   // MyTerms Teil D
      const ds = zusammenstellungDatensatz(kennungen, { id: 'zusammenstellung', titel: name }, anker ? Object.assign({}, o, { anker }) : o);
      const dateiBasis = _dateiNamePraefix() + '_' + _dateinameWort('dateinameZusammenstellung');
      const blob = (typeof Blob === 'function') ? new Blob([JSON.stringify(ds, null, 2)], { type: 'application/json' }) : null;
      let jsonFertig = Promise.resolve(null);
      if (blob && typeof dateiAusgeben === 'function') {
        jsonFertig = dateiAusgeben(blob, dateiBasis + '.json', 'application/json').then((weg) => {
          if (weg !== 'abgebrochen' && weg !== 'vorschau' && ui && ui.toast) ui.toast(STRINGS.anlassAusgabeFertig, 'ok');
          return weg;
        });
      }
      // Auftrag 14.09.2026 (Herausgabe-Vollständigkeit): dieselbe Regel wie beim Anlass-Export —
      // jede Herausgabe bekommt AUCH ein PDF, aus demselben Datensatz. Am PDF hängt dieselbe Datei wie oben (30.11.2026).
      const pdfFertig = anlassPdfAusgeben(ds, dateiBasis, { anhang: { inhalt: ds, name: dateiBasis + '.json', mime: 'application/json' } });
      _nachAuszugNachfragen('zusammenstellung', [jsonFertig, pdfFertig], vb, { umfang: name });   // Herausgegeben (25.10.2026)
      return ds;
    }),
  });
  mitVertretungsFrage(uebersicht);
}
function oeffneZusammenstellen() {
  zusammenstellungZuruecksetzen();
  aktiveAnsicht = 'zusammenstellen';
  renderContent(true);
}

/* Welche Anlässe tragen überhaupt etwas? Ein Blatt ohne einen einzigen ausgefüllten Eintrag
   als Ausgang anzubieten, wäre eine leere Zusage. Rein/testbar. Reihenfolge: die mit den meisten
   eigenen Angaben zuerst; bei Gleichstand die des Katalogs, damit sie sich nicht bei jedem Aufruf
   ändert (Array.prototype.sort ist stabil). Jeder Eintrag trägt `angaben`, die Zahl, nach der
   sortiert wird. */
function anlaesseMitDaten() {
  const raus = [];
  const aufnehmen = (id, titel, ic) => {
    const angaben = _anlassEigeneAngaben(id);
    if (angaben) raus.push({ id, titel: titel || id, icon: ic || 'star', angaben });
  };
  /* Die Anlass-/Übergabe-Blätter (die Angehörigen-Blätter der Vorlagen). Die 127 Situationsblätter sind
     Eingabe- und Leseblätter; sie hier mitzuführen ergäbe bei einem gut gefüllten Depot eine
     Liste von dutzenden Zeilen — genau das Gegenteil von „elf Zeilen statt 178". Sie bekommen
     ihren Ausgang AM BLATT (der zweite Knopf aus Zug 1), wo der Mensch schon steht. */
  for (const def of _angSituationenFuerAnzeige()) {
    if (!def || !def.id || raus.some(x => x.id === def.id)) continue;
    aufnehmen(def.id, def.titel, def.icon);
  }
  /* Herausgeben mit Anlass (entschieden 18.10.2026): dazu die Anlass-Kacheln aus „Was möchten Sie
     erledigen?", deren Kennung eine Situation mit Blatt ist (Arzttermin, Krankenhaus, Notar …),
     mit derselben Daten-Regel und demselben Wortlaut wie die Kachel. Wer zum Arzt geht, sucht
     „Arzttermin", nicht die Feldliste. Die Situationsblätter ohne Kachel bleiben draußen. */
  for (const k of anlaesseAlle()) {
    if (!k || !k.id || raus.some(x => x.id === k.id) || !SITUATION_BY_ID[k.id]) continue;
    aufnehmen(k.id, k.label, k.icon);
  }
  return raus.sort((x, y) => y.angaben - x.angaben);
}
/* Wie viele EIGENE Angaben trägt ein Anlass-Blatt? Gezählt wird jedes ausgefüllte Feld einmal,
   auch wenn es in zwei Blöcken steht. Zwei Sorten zählen nicht:
   · das PERSONENREGISTER: es trägt ab dem ersten Klick die Inhaberin selbst
     (`akteurSelbstErklaeren`) und machte damit jedes Blatt, das „Meine Menschen" nennt, zu einem
     Blatt „mit Daten" — auch ein völlig leeres Depot hätte fünf Anlässe angeboten;
   · Name und Geburtsdatum der Inhaberin (die Ankername-Felder und das Geburtsdatum im Bereich, der
     den Ankernamen trägt): fast jedes Blatt nennt sie, und am Beispiel-Depot hätte damit fast
     jeder Anlass „Daten" gehabt. Sie gehen mit jedem Anlass mit, sie machen keinen zum Anlass. */
const _GEBURTSFELDER_KEINE_EIGENE_ANGABE = Object.freeze(['born', 'bornYear'].map(personField));
function _anlassEigeneAngaben(anlassId) {
  const gezaehlt = new Set();
  for (const e2 of anlassEintraege(anlassId)) {
    if (bereichFeldHatRolle(e2.quelle, e2.feld, 'personenListe')) continue;
    const namen = bereichRolle(e2.quelle, 'ankerNameFelder');
    if (Array.isArray(namen) && (namen.includes(e2.feld) || _GEBURTSFELDER_KEINE_EIGENE_ANGABE.includes(e2.feld))) continue;
    const r = crossRefFeldUndRoh(e2.quelle, e2.feld);
    if (r && r.feld && !gezaehlt.has(r.feld) && feldEingetragen(r.feld, r.roh)) gezaehlt.add(r.feld);
  }
  return gezaehlt.size;
}
/* Wie viele Anlass-Knöpfe der Herausgeben-Dialog offen zeigt (entschieden 18.10.2026, Maßstab
   „übersichtlicher, nicht voller"). Der Rest steht hinter „Weitere Anlässe" im selben Dialog.
   Die Grenze wird nur in `anlaesseHerausgebenAufteilen` gelesen (Probe:
   tests/herausgeben-anlaesse.test.js). */
const HERAUSGEBEN_ANLAESSE_SICHTBAR = 4;
