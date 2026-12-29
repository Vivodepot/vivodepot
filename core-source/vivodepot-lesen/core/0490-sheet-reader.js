function _sheetReader(doc, font) {
  const M = lesePdfMasse(doc);
  const types = {
    title: () => [M.grad('gradTitel'), M.grau('grauText'), M.luft('nachTitel'), 'bold'],
    lead: () => [M.grad('gradKopf'), M.grau('grauKopf'), M.luft('nachKopf')],
    section: () => [M.grad('gradAbschnitt'), M.grau('grauText'), M.luft('nachAbschnitt'), 'bold'],
    sentence: () => [M.grad('gradText'), M.grau('grauNeben'), M.luft('nachText')],
    label: () => [M.grad('gradBeschriftung'), M.grau('grauText'), M.luft('nachBeschriftung'), 'bold'],
    value: () => [M.grad('gradWert'), M.grau('grauNeben'), M.luft('nachWert')],
  };
  return {
    bullet: _pdfSign('listenpunkt'), left: M.rand, top: M.rand, width: M.breite, headerParts: ['title', 'extra'], footerParts: [], bottom: () => M.unten,
    type(role) {
      const [size, grey, after, weight] = (types[role] || types.sentence)(), pt = Math.max(size, doc._pdfMinPt), height = pt * M.zeile;
      doc.setFont(font ? font.familie : 'helvetica', weight === 'bold' && (!font || font.fett) ? 'bold' : 'normal');
      doc.setFontSize(pt); doc.setTextColor(grey);
      return { height, base: height * M.grundlinie, after };
    },
    header(sheet, k) { _sheetWrite(sheet, 'title', k.title); if (k.extra) _sheetWrite(sheet, 'lead', k.extra); },
    heading: () => ({ role: 'section' }),
    afterEntry: M.luft('nachAngabe'), afterEntries: 0, afterGroup: M.luft('nachBlock'),
  };
}
function readerSheetPdf(o, ausgabe) {
  const lib = typeof window !== 'undefined' && window.jspdf;
  if (!lib || typeof lib.jsPDF !== 'function') throw new Error('jsPDF');
  const doc = new lib.jsPDF(Object.assign(_pdfPage('leseblatt', 'mm'), { compress: true }));
  doc.setProperties({ title: String(o.titel || '') });
  // PDF/A nur mit eingebetteter Schrift (ISO 19005-2, 6.2.11.4): ohne sie keine Kennung, die das PDF nicht hält (30.11.2026).
  const schrift = lesePdfSchrift();
  if (schrift) _pdfArchivfassungInstallieren(doc);
  const abschnitte = (Array.isArray(o.abschnitte) ? o.abschnitte : []).map((a) => Object.assign({}, a, { zeilen: (Array.isArray(a.zeilen) ? a.zeilen : []).map((z) => ({ label: z[0], wert: z[1] })) }));
  _sheetMinimum(doc, 'reader');
  _sheetDraw(doc, 'reader', { titel: o.titel, kopf: o.kopf, abschnitte }, {}, _sheetReader(doc, schrift));
  for (const an of (Array.isArray(o.anhaenge) ? o.anhaenge : [])) _pdfAnhangEinbetten(doc, an.inhalt, an.dateiname, an.beziehung, an.beschreibung, an.mime);
  return typeof ausgabe === 'function' ? ausgabe(doc) : new Uint8Array(doc.output('arraybuffer'));
}
/* Die Sätze eines Stücks Blatt ohne Markup: je Absatz ein Satz, Zeichen wie escapeHTML sie setzt zurückgewandelt. So trägt das PDF
   genau die Aussagen der Bausteine von renderAntwort (Absender, Herkunft, Stand, Signatur), ohne sie ein zweites Mal zu formulieren. */
function _antwortSaetzeOhneMarkup(html) {
  return String(html || '').split(/<\/(?:p|div|h1)>/).map((t) => t.replace(/<[^>]*>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim()).filter(Boolean);
}
/* Die Zeilen des Antwort-Blatts als Abschnitte (dieselben Aussagen wie renderAntwort, ohne Markup): zuerst wer antwortet und woher
   die Angaben stammen (U2-ADR-258, U2-ADR-259, U2-ADR-437, U2-ADR-501), dann die Angaben, dann was fehlt, zuletzt die Anfrage. */
function antwortPdfModell(ds) {
  const m = antwortAnzeigeModell(ds, antwortUmschlag);
  /* Der Kopf: der Absender-Satz, dahinter abgesetzt der Herkunfts-Vermerk aus der Überschrift des offenen Blatts (renderAntwort);
     ohne Blatt der Absender-Satz allein. Der Vermerk steht auf dem Blatt in eigener Zeile, im PDF nach „ · “, damit er nicht wie ein
     Teil des Namens der Stelle gelesen wird. */
  const vermerk = typeof document !== 'undefined' && document.querySelector ? document.querySelector('#antwort-absender .antwort-herkunft') : null;
  const vermerkText = vermerk ? String(vermerk.textContent || '').replace(/\s+/g, ' ').trim() : '';
  const kopf = antwortAbsenderSatz(m) + (vermerkText ? ' · ' + vermerkText : '');
  const person = m.person ? _answerPersonText(m.person) : '';
  const herkunft = _antwortSaetzeOhneMarkup('<p>' + escapeHTML(satzMit(STRINGS.antwortVorgang, { vorgang: m.vorgang || '—' })) + '</p>'
    + antwortSignaturHTML(antwortSignatur) + herkunftBlockHTML(m.modulHerkunft) + standBlockHTML(m.moduleStand));
  const herkunftZeile = _antwortSaetzeOhneMarkup(antwortHerkunftZeileHTML(m.felder, 'x')).join(' ');
  const zeilen = m.felder.map((f) => [f.label, String(f.wert) + (f.gueltigBis ? ' · ' + satzMit(STRINGS.antwortGueltigBis, { datum: antwortDatumText(m.regeln, String(f.gueltigBis).slice(0, 10)) }) : '')]);
  const hinweise = [];
  if (!m.vollstaendig) hinweise.push([STRINGS.antwortTeilantwort, '']);
  if (m.fehlend.length) hinweise.push([STRINGS.antwortFehlend, listed(m.fehlend.map((f) => f.label + (f.pflicht ? '' : ' (' + STRINGS.antwortFreigestellt + ')')))]);
  if (m.unbekannt.length) hinweise.push([STRINGS.antwortUnbekannt, listed(m.unbekannt)]);
  if (m.zurueckgehalten) hinweise.push([STRINGS.antwortZurueckgehalten.replace('{n}', String(m.zurueckgehalten)), '']);
  const abschnitte = [{ titel: person, text: herkunft.join('\n\n') }, { text: herkunftZeile, zeilen }];
  if (hinweise.length) abschnitte.push({ zeilen: hinweise });
  if (m.zweck || m.grundlage) abschnitte.push({ titel: STRINGS.antwortIhreAnfrage, zeilen: [[STRINGS.antwortZweck, m.zweck || '—'], [STRINGS.antwortGrundlage, m.grundlage || '—']] });
  return { titel: STRINGS.antwortPdfTitel + (m.vorgang ? ' · ' + m.vorgang : ''), kopf, abschnitte };
}
/* WEITERGEBEN als Datensatz — die Fachanwendung der Institution liest JSON, keinen Bildschirm.
   Kein Netz, kein Upload: eine Datei, die der Mensch selbst weiterreicht. */
async function antwortWeitergeben(art, vorgabe) {
  if (!antwortDatensatz || typeof Blob !== 'function') return;
  /* Der eine Download-Weg der Lese-App (Klasse A, T-A-03): er sichert die Antwort selbst — als Datensatz, mit art 'zieldatei' die
     Datei, die sie trägt (W2), mit art 'pdf' das Blatt als PDF mit dem Datensatz zeichengleich als Anhang (Beziehung aus den Format-Angaben). Alles
     kommt aus `antwortDatensatz`, nie aus einem Depot. Vor dem PDF steht die Frage nach dem Einbetten; „Nein“ nimmt den Anhang heraus,
     Abbrechen gibt keine Datei. `vorgabe` beantwortet sie nur für ein Werkzeug oder eine Probe. */
  const zd = art === 'zieldatei' ? antwortZieldateiModell(antwortDatensatz) : null;
  if (art === 'zieldatei' && !zd) return;
  const reinName = (t) => String(t).replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');   // wie _dateiNamePraefix im Kern: Marke und Wort ohne Pfadtrenner
  const stamm = (reinName(_markeName()) || HERKUNFTSORT_ANGABEN.urheberin.marke) + '_' + reinName(STRINGS.dateinameAntwortKlartext) + '_'
    + _boundedName(String((antwortDatensatz.anfrage && antwortDatensatz.anfrage.vorgang) || (antwortUmschlag && antwortUmschlag.vorgang) || STRINGS.ersatzVorgang).replace(/[^\p{L}\p{N}_-]+/gu, '-'));
  let name = stamm + '.json', blob;
  if (zd) { name = zd.dateiname; blob = new Blob([zd.inhalt], { type: zd.mime }); }
  else if (art === 'pdf') {
    const pdf = antwortPdfModell(antwortDatensatz);
    pdf.anhaenge = [{ inhalt: antwortDatensatzText(antwortDatensatz), dateiname: stamm + '.json', beziehung: pdfAnhangBeziehung(), beschreibung: STRINGS.antwortPdfAnhang, mime: 'application/json' }];
    name = stamm + '.pdf'; blob = await readerSheetPdf(pdf, (doc) => PDF_FRAGE_LESEN.pdfAusgabeBlob(doc, vorgabe));
    if (!blob) return;
  } else blob = new Blob([antwortDatensatzText(antwortDatensatz)], { type: 'application/json' });
  _dateiHerunterladen(blob, name);
}
/* DER EINE DOWNLOAD-PFAD der Lese-App (Klasse A, T-A-03; U2-ADR-535): die einzige Stelle, die das Download-Attribut setzt. Aufrufer sind nur
   antwortWeitergeben (die Antwort auf eine Anfrage) und geoeffneteDateiAusgeben (die geöffnete Datei, unverändert). */
function _dateiHerunterladen(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/* ══ DIE GEÖFFNETE DATEI WIEDER AUSGEBEN (U2-ADR-535, Entscheidung vom 18.12.2026, löst „keine Re-Export-API“ zu B16-ADR-098 ab) ══
   Die Lese-App gibt die eingelesene Datei Byte für Byte aus, wie sie kam: als Datei, als PDF mit der Datei als Anhang (/Source) und als
   QR-Serie. Sie baut nichts um und serialisiert nichts neu; ein geöffnetes Depot (`data`) geht nie in eine Datei. Welche Wege es gibt,
   sagt das Format-Modul aus dem Vor-Depot-Bündel (leseAusgabeWege). Die Bytes leben nur im Speicher; entladen() verwirft sie.
   Probe: tests/lese-app-druck.test.js. */
let _geoeffneteDatei = null;   // { bytes: Uint8Array, name, mime } — nur aus onDateiGewaehlt
/* `anhang` (nur bei einem eingelesenen PDF): der Anhang, den die Lese-App geöffnet hat — er geht ins PDF der Ausgabe, kein PDF im PDF. */
function geoeffneteDateiSetzen(bytes, name, mime, anhang) {
  _geoeffneteDatei = (bytes && typeof bytes.length === 'number') ? { bytes, name: String(name || ''), mime: String(mime || ''),
    anhang: (anhang && anhang.bytes && typeof anhang.bytes.length === 'number') ? { bytes: anhang.bytes, name: String(anhang.name || '') } : null } : null;
}
function ausgabeMoeglich() { return !!_geoeffneteDatei && leseAusgabeWege().length > 0; }
// A part of a file name with at most 80 characters; a character pair stays whole.
function _boundedName(text) { return Array.from(text).slice(0, 80).join(''); }
// Der Name aus der Datei, auf sichere Zeichen gekürzt; die Endung bleibt. Ohne Namen ein Ersatz ohne Marke.
function _ausgabeDateiname(name) {
  const m = /^(.*?)(\.[A-Za-z0-9]{1,12})?$/.exec(String(name || ''));
  const stamm = _boundedName(String((m && m[1]) || '').replace(/[^\p{L}\p{N}_.-]+/gu, '-').replace(/^[.-]+/, '')) || STRINGS.ersatzDateiname;
  return stamm + ((m && m[2]) || '');
}
// Das Blatt zum PDF: was die Lese-App gerade zeigt (Antwort-Blatt oder alle Bereiche wie im Druck), dazu die Datei als Anhang.
function ausgabePdfModell(d) {
  const quelle = d.anhang || d;   // ein eingelesenes PDF gibt seinen geöffneten Anhang weiter, nicht sich selbst
  const name = _ausgabeDateiname(quelle.name || d.name);
  let abschnitte = [];
  if (antwortDatensatz) abschnitte = antwortPdfModell(antwortDatensatz).abschnitte;
  else if (data && typeof sektorHTML === 'function') {
    abschnitte = druckBereiche().map((b) => ({ titel: b.name, text: _antwortSaetzeOhneMarkup(b.html).join('\n') }));
  }
  abschnitte.push({ zeilen: [[STRINGS.ausgabePdfAnhang, name]] });
  return { titel: STRINGS.ausgabePdfKopf, kopf: name, abschnitte,
    anhaenge: [{ inhalt: quelle.bytes, dateiname: name, beziehung: 'quelle', beschreibung: STRINGS.ausgabePdfAnhang,
      mime: d.anhang ? 'application/octet-stream' : (d.mime || 'application/octet-stream') }] };
}
// Die QR-Serie über die Bytes, nur wenn sie Text sind (UTF-8) und in die Grenze des Kerns passen; sonst zuGross.
function ausgabeQrModell(d) {
  let text = null;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(d && d.bytes); } catch (e) { text = null; }
  const teile = text ? KERN_QR_TEILE.qrTeilePacken(text) : [];
  const bilder = (teile.length && teile.length <= KERN_QR_TEILE.TEILE_MAX) ? teile.map((x) => _antwortQrBildAdresse(x.rahmen)) : null;
  if (!bilder || bilder.some((b) => !b)) return { zuGross: true, teile: [] };
  const fuell = (vorlage, x) => vorlage.replace('{i}', String(x.index)).replace('{n}', String(x.gesamt));
  return { zuGross: false, teile: teile.map((x, i) => ({ index: x.index, rahmen: x.rahmen, bild: bilder[i], unterschrift: fuell(STRINGS.antwortQrTeil, x), alt: fuell(STRINGS.antwortQrBild, x) })) };
}
function _ausgabeQrZeigen(d) {
  const c = el('content');
  if (!c) return;
  const alt = el('ausgabe-qr');
  if (alt) alt.remove();
  const ziel = document.createElement('section');
  ziel.id = 'ausgabe-qr';
  const m = ausgabeQrModell(d);
  const p = document.createElement('p');
  if (m.zuGross) { p.className = 'klartext-warn'; p.textContent = STRINGS.ausgabeQrZuGross; ziel.appendChild(p); }
  else {
    p.className = 'hint'; p.textContent = STRINGS.ausgabeQrHilfe; ziel.appendChild(p);
    const raster = document.createElement('div');
    raster.className = 'qr-serie';
    for (const x of m.teile) {
      const fig = document.createElement('figure');
      fig.className = 'qr-serie-teil'; fig.setAttribute('data-qr-teil', String(x.index));
      const img = document.createElement('img');
      img.className = 'qr-serie-bild'; img.src = x.bild; img.alt = x.alt;
      const cap = document.createElement('figcaption');
      cap.textContent = x.unterschrift;
      fig.appendChild(img); fig.appendChild(cap); raster.appendChild(fig);
    }
    ziel.appendChild(raster);
  }
  c.insertBefore(ziel, c.firstChild);
  if (ziel.scrollIntoView) ziel.scrollIntoView({ block: 'start' });
}
/* Die Ausgabe-Funktionen der Lese-App, je Weg eine. `vorgabe` beantwortet die Frage nach dem Einbetten nur für eine Probe (wie in antwortWeitergeben). */
function _leseAusgaben() {
  return {
    datei: (d) => { _dateiHerunterladen(new Blob([d.bytes], { type: d.mime || 'application/octet-stream' }), _ausgabeDateiname(d.name)); },
    pdf: async (d, vorgabe) => {
      const blob = await readerSheetPdf(ausgabePdfModell(d), (doc) => PDF_FRAGE_LESEN.pdfAusgabeBlob(doc, vorgabe));
      if (!blob) return;
      _dateiHerunterladen(blob, _ausgabeDateiname((d.anhang && d.anhang.name) || d.name).replace(/\.[A-Za-z0-9]{1,12}$/, '') + '.pdf');
    },
    qr: (d) => _ausgabeQrZeigen(d),
  };
}
async function geoeffneteDateiAusgeben(weg, vorgabe) {
  const d = _geoeffneteDatei;
  if (!d || leseAusgabeWege().indexOf(weg) < 0 || typeof Blob !== 'function') return;
  const ausgabe = _leseAusgaben()[weg];
  if (ausgabe) await ausgabe(d, vorgabe);
}
function ausgabeKnoepfeHTML() {
  if (!ausgabeMoeglich()) return '';
  const text = { datei: ['ausgabeDatei', 'ausgabeDateiTitel'], pdf: ['ausgabePdf', 'ausgabePdfTitel'], qr: ['ausgabeQr', 'ausgabeQrTitel'] };
  /* K3: das PDF ist nicht verschlüsselt (kein PDF-Passwort; der Baustein kennt nur RC4-40). Der Knopf trägt das offene Schloss und den
     Satz wie im Kern (antwortPdfUnverschluesselt); den Satz zeigt dazu ausgabePdfHinweisZeigen sichtbar über der Ansicht. */
  const schloss = uiSymbolHTML('lockOpen', uiMeasure('iconNote'), ' aria-hidden="true"') + ' ';
  return leseAusgabeWege().map((w) => '<button type="button" class="btn btn-sek tb-ausgabe vd-knopf--neben" id="btn-ausgabe-' + escapeHTML(w)
    + '" data-ausgabe-weg="' + escapeHTML(w) + '" title="' + escapeHTML(STRINGS[text[w][1]] + (w === 'pdf' ? ' ' + STRINGS.antwortPdfUnverschluesselt : '')) + '">'
    + (w === 'pdf' ? schloss : '') + escapeHTML(STRINGS[text[w][0]]) + '</button>').join('');
}
function ausgabePdfHinweisZeigen() {
  const c = el('content');
  const alt = el('ausgabe-pdf-hinweis');
  if (alt) alt.remove();
  if (!c || !ausgabeMoeglich() || leseAusgabeWege().indexOf('pdf') < 0) return;
  const p = document.createElement('p');
  p.className = 'hint vd-hinweis'; p.id = 'ausgabe-pdf-hinweis'; p.textContent = STRINGS.antwortPdfUnverschluesselt;
  c.insertBefore(p, c.firstChild);
}
/* ÜBERNAHME OHNE ABTIPPEN (W2): die Zieldatei, die der Kern nach `antwort.format` gebaut und eingebettet hat. Die Lese-App
   packt sie nur aus, sie baut und prüft nichts nach — Schreiber und Signaturprüfung des Moduls liegen im Kern. Angeboten wird
   sie nur mit Inhalt und einem bekannten Dateityp; der Name kommt aus der Datei und wird darum auf sichere Zeichen gekürzt. */
/* Which types of file are offered, and with which ending, says the row `answer` of format-angaben (`fileTypes`). Without the entry none is offered. */
const ANTWORT_ZIELDATEI_TYPEN = Object.freeze(Object.assign({}, formatAngaben('answer').fileTypes));
function antwortZieldateiModell(ds) {
  const z = ds && ds.zieldatei;
  if (!z || typeof z !== 'object' || typeof z.inhalt !== 'string' || !z.inhalt) return null;
  const endung = Object.prototype.hasOwnProperty.call(ANTWORT_ZIELDATEI_TYPEN, z.mime) ? ANTWORT_ZIELDATEI_TYPEN[z.mime] : null;
  if (!endung) return null;
  // Der Ersatzname trägt keine Marke: die Marke steht nur am Herkunftsort.
  const stamm = String(z.dateiname || z.format || STRINGS.antwortPdfTitel).replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 80) || STRINGS.antwortPdfTitel;
  return { dateiname: stamm + '.' + endung, mime: z.mime, inhalt: z.inhalt };
}

/* ══ DER KAMERA-PFAD, WIEDERAUFGENOMMEN (Kette, Auftrag 8 — U2-ADR-085 §5 Entscheidung 3) ══
   Er wurde am 14.07.2026 entfernt, weil seine einzige Begründung (zwei QR-Nutzlastformen)
   entfallen war — „toter Code MIT GERÄTE-BERECHTIGUNG, eine eigene Klasse". Er kommt mit
   diesem Auftrag zurück, und der Grund ist eine Auflage, keine Bequemlichkeit: die
   Geräte-Probe verlangt, dass ein QR mit einer GEWÖHNLICHEN Handykamera gelesen wird — am
   Bildschirm, auf Papier, bei Tageslicht. Was am Rechner grün ist und am Tresen nicht
   funktioniert, ist nicht fertig.

   DREI GRENZEN, damit die Geräte-Berechtigung nicht mehr kostet, als sie trägt:
     · Die Kamera wird NUR auf ausdrücklichen Klick geöffnet, nie beim Laden der Seite.
     · Sie wird beim ersten vollständigen Fund und bei jedem Verlassen SOFORT geschlossen —
       eine Kamera, die weiterläuft, ist ein offenes Mikroskop auf dem Schreibtisch.
     · Fehlt der Browser-Leser (`BarcodeDetector`) oder verweigert der Mensch den Zugriff,
       wird das GESAGT und der Einfüge-Weg bleibt — kein Nachladen aus dem Netz, nie. */
let kameraStrom = null;
let kameraLaeuft = false;
function kameraStoppen() {
  kameraLaeuft = false;
  try { if (kameraStrom) kameraStrom.getTracks().forEach((t) => t.stop()); } catch (e) { /* egal */ }
  kameraStrom = null;
}
function kameraMoeglich() {
  return !!(typeof navigator !== 'undefined' && navigator.mediaDevices
    && typeof navigator.mediaDevices.getUserMedia === 'function');
}
function kameraLeserMoeglich() { return typeof BarcodeDetector !== 'undefined'; }
function renderKamera() {
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'sheet-screen';
  wrap.innerHTML =
    '<div class="sheet vd-karte" role="main">' +
      '<h1 class="vd-h1">' + escapeHTML(STRINGS.kameraTitel) + '</h1>' +
      '<p class="hint vd-hinweis" id="kamera-hint">' + escapeHTML(STRINGS.kameraSucht) + '</p>' +
      '<video id="kamera-video" playsinline muted></video>' +
      '<div class="pw-fehler vd-fehler" id="kamera-fehler" hidden></div>' +
      '<div id="kamera-fortschritt" class="qr-fortschritt" hidden></div>' +
      '<div class="sheet-aktionen">' +
        '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
        '<button type="button" class="btn vd-knopf--haupt" id="btn-kamera-start">' + escapeHTML(STRINGS.kameraStarten) + '</button>' +
      '</div>' +
    '</div>';
  el('btn-zurueck').addEventListener('click', () => { kameraStoppen(); qrTeile.clear(); renderWelcome(); });
  const fehler = (t) => { const f = el('kamera-fehler'); f.textContent = t; f.hidden = false; };
  el('btn-kamera-start').addEventListener('click', async () => {
    if (!kameraMoeglich()) { fehler(STRINGS.kameraFehlt); return; }
    if (!kameraLeserMoeglich()) { fehler(STRINGS.kameraKeinLeser); return; }
    let strom;
    try { strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (e) { fehler(STRINGS.kameraAbgelehnt); return; }
    kameraStrom = strom; kameraLaeuft = true;
    const video = el('kamera-video');
    video.srcObject = strom;
    try { await video.play(); } catch (e) { /* Autoplay-Politik — der Rahmen bleibt trotzdem stehen */ }
    const leser = new BarcodeDetector({ formats: ['qr_code'] });
    const schleife = async () => {
      if (!kameraLaeuft) return;
      try {
        const treffer = await leser.detect(video);
        for (const t of treffer) {
          verarbeiteQrText(String(t.rawValue || ''),
            (msg) => { const f = el('kamera-fortschritt'); if (f) { f.textContent = msg; f.hidden = false; } },
            (msg) => fehler(msg),
            () => kameraStoppen());          // Fund komplett → Kamera SOFORT zu
          if (!kameraLaeuft) return;
        }
      } catch (e) { /* ein einzelner Bildfehler beendet den Scan nicht */ }
      if (kameraLaeuft) setTimeout(schleife, 250);
    };
    schleife();
  });
}

/* ── Hinweis / Fehler / Schließen ─────────────────────────────────────────── */
function renderHinweisMitZurueck(text) {
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'sheet-screen';
  // M-4 (22.11.2026): der Satz wird angesagt (role="alert"), der Fokus steht auf dem einzigen Ausweg.
  wrap.innerHTML = '<div class="sheet vd-karte" role="main"><p class="hint vd-hinweis" role="alert">' + escapeHTML(text) + '</p>' +
    '<div class="sheet-aktionen"><button class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button></div></div>';
  el('btn-zurueck').addEventListener('click', renderWelcome);
  el('btn-zurueck').focus();
}
function renderFehler(text) { renderHinweisMitZurueck(text); }

function onSchliessen() {
  // entladen() nimmt keine Parameter — frühere Aufrufe hier und beim Zurück-Knopf übergaben
  // entladen(true)/entladen(false), die die Funktion nie las (Eingangsschirm,
  // 20.07.2026). Sofortiges Abräumen bleibt hier bewusst zusätzlich zur zentralen Prüfung in
  // renderWelcome() stehen — früher als das erst beim Klick auf „Neu".
  entladen();
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'sheet-screen';
  wrap.innerHTML = '<div class="sheet vd-karte"><p class="hint vd-hinweis">' + escapeHTML(STRINGS.schliessenHinweis) + '</p>' +
    '<div class="sheet-aktionen"><button class="btn vd-knopf--haupt" id="btn-neu">' + escapeHTML(STRINGS.neuOeffnen) + '</button></div></div>';
  el('btn-neu').addEventListener('click', renderWelcome);
}

// F-6 — alles aus dem RAM entladen. Es gibt nichts zu persistieren (kein Storage),
// daher genügt das Nullen der Modul-Referenzen; GC räumt den Rest.
function entladen() {
  data = null;
  _geoeffneteDatei = null;   // U2-ADR-535: die gehaltenen Bytes gehen mit
  _markeAnzeigeAnwenden();   // Tab-Titel sofort zurück auf nativ — kein Marken-Leck übers Schliessen hinaus
  _markeFarbeAnwenden();     // dasselbe für die Topbar-Farbe — sonst bliebe sie am nächsten Depot hängen
  _markeErscheinungRaeumen(); // U2-ADR-473 W2: das Token-Profil geht mit dem Depot
  _markePaletteAnwenden();   // und dasselbe für die fünf Palette-Tokens
  /* Glied 8: die angedockten Register gehen MIT dem Depot. Ein Satz, der nach dem Schliessen
     stehen bliebe, spräche auf der Startseite weiter — und beim nächsten Depot bis zum ersten
     Öffnen. Die Anmeldung ist an das offene Depot gebunden, nicht an die Sitzung. */
  _TEXTSATZ_MODUL_REGISTRY = Object.create(null);
  _TEXTSATZ_MODUL_SPRACHE = null;
  _RECHTSRAUM_MODUL_REGISTRY = Object.create(null);
  _DEPOT_NICHT_ANGEWANDT_LESEN = new WeakSet();   // LESE-APP-MODULE-OHNE-WAHL: keine Markierung übers Schliessen hinaus
  /* A318 Zug 2: derselbe Grund wie eine Zeile darüber — ein Prüfstand, der nach dem
     Schliessen stehen bliebe, markierte die Felder des NÄCHSTEN Depots mit dem Urteil
     über das vorige. */
  vorlagenStandZuruecksetzen();
  logikModulStandZuruecksetzen();   // C1 (06.09.2026): derselbe Grund — kein Urteil übers vorige Depot
  leseModus = 'anker';
  subInfo = null;
  klartextWarnung = false;
  scannedCard = null;
  qrTeile.clear();
  aktiverSektorId = null;
  // Sitzungsschlüssel des VdCrypto-Blocks beenden (Krypto-Kapselung Weg A, 18.09.2026) —
  // vorher ein "best effort"-Nullen eines Globals, das seit der Kapselung nicht mehr
  // erreichbar ist und darum lautlos zu einem Nichts-Tun geworden wäre.
  VdCrypto.sitzungBeenden();
}
