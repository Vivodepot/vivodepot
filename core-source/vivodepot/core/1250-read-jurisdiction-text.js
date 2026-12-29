/* DER DOKUMENT-FUSS, BENANNT (Befund HAFTUNG-C-FEHLT-IM-DOKUMENT-PDF, 06.10.2026; Abnahme der Gegenlesung, Entscheidung vom 03.10.2026):
   U2-ADR-025 verspricht Fassung C in JEDEM erzeugten Dokument. Die Dokument-Erzeuger (PV, VV, BV, KI und jedes Logik-Dokument-Modul)
   zeichneten nur `da.fussText` (die Quelle) und umgingen pdfFussText. Jetzt lesen HTML-Fassung und PDF nur diese Segmente, in fester
   Reihenfolge: [Rechtsraum-Satz, Quelle, Haftung C]. Der Rechtsraum-Platz bleibt leer, bis sein Wortlaut entschieden ist (Strang
   DEUTSCHES-RECHT); C kommt aus dem Textsatz (`strings:dokFussHaftung.text`, Schutzliste), mit Marke, nie aus dem Gerüst. Leere
   Segmente fallen weg. Probe: die Klassenprobe „Haftung C“ (jeder PDF- und DOCX-Erzeuger). */
/* Der Rechtsraum-Satz des Dokument-Fußes (Befund DEUTSCHES-RECHT-UNSICHTBAR, R1 09.10.2026). Er kommt aus dem Rechtsraum-Modul
   der Zusammenstellung, nie aus dem Gerüst: `hinweise.<sprache>.fuss`, je Dokumenttyp überschreibbar durch
   `typen.<typ>.hinweise.<sprache>.fuss` (KI: der Formhinweis „Ein ausgedrucktes Blatt, das Sie nur unterschreiben und beilegen, wird nicht Teil Ihres Testaments …“). Nur für einen Dokumenttyp, den das Modul
   führt. Ohne Rechtsraum der Zusammenstellung, ohne Satz in der Sprache des Dokuments oder bei einem Satz mit `vorschlag: true`
   (noch nicht freigegeben, z. B. EN bis zum Ja) fällt das Segment weg — kein Rückfall auf eine andere Sprache. */
/* Ein Text eines Rechtsraums aus dem Textsatz (03.12.2026): Schlüssel `rechtsraum:<CODE><rest>` in der Sprache `sprache` (sonst der
   aktiven), aus dem Fach des Rechtsraums, sonst aus dem Sprachfach, in das _rechtsraumTexteErgaenzen die Rechtsraum-Texte einträgt.
   Kein Rückfall auf eine andere Sprache. Null, wenn kein Text da ist; dann liest der Aufrufer die alten Felder eines Moduls im alten
   Format (Rückweg für schon signierte Module, bis moduleVersion 2). */
function _rechtsraumTextLesen(code, rest, sprache, registry) {
  const sp = sprache || textsatzSpracheAktiv();
  const reg = registry || _TEXTSATZ_MODUL_REGISTRY;   // `registry`: eine andere Registry (Probe)
  const nach = sp && reg ? reg[sp] : null;
  const kennung = rechtsraumKennung(code);
  if (!nach || !kennung) return null;
  const k = 'rechtsraum:' + kennung + rest;
  for (const fach of [nach[kennung], nach['']]) {
    if (fach && typeof fach[k] === 'string' && fach[k].trim()) return _textsatzAufgeloest(fach[k], k, false).trim();
  }
  return null;
}
function _dokFussRechtsraum(da, reg) {   // eslint-disable-line no-unused-vars
  const m = _rechtsraumModulDerZusammenstellung();
  const typ = reg && typeof reg.instrumentTyp === 'string' ? reg.instrumentTyp : '';
  if (!m || !typ || !m.typen || !Object.prototype.hasOwnProperty.call(m.typen, typ)) return null;
  const sp = textsatzSpracheAktiv() || '';
  const satz = (h) => {
    const e = (h && typeof h === 'object' && Object.prototype.hasOwnProperty.call(h, sp)) ? h[sp] : null;
    return (e && typeof e.fuss === 'string' && e.fuss.trim() && e.vorschlag !== true) ? e.fuss.trim() : null;
  };
  const neu = _rechtsraumTextLesen(m.rechtsraum, '/typ/' + typ + '.hinweis.fuss') || _rechtsraumTextLesen(m.rechtsraum, '.hinweis.fuss');
  if (neu) return neu;
  const t = m.typen[typ];
  return satz(t && t.hinweise) || satz(m.hinweise);   // Rückweg: Modul im alten Format
}
/* Der Rechtsraum-Satz am Anlege-Ort (Befund DEUTSCHES-RECHT-UNSICHTBAR, 17.10.2026): `hinweise.<sprache>.anlegen` aus dem
   Rechtsraum-Modul der Zusammenstellung, nie aus dem Gerüst. Gezeigt am Kopf der Liste mit der Rolle instrumenteListe (dort legt die
   Person die Instrumente eines Rechtsraums an). Ohne Rechtsraum der Zusammenstellung, ohne Satz in der aktiven Sprache oder bei
   `vorschlag: true` (noch nicht freigegeben) null — kein Rückfall auf eine andere Sprache. Dieselbe Regel wie _dokFussRechtsraum. */
function _rechtsraumAnlegeHinweis() {
  const m = _rechtsraumModulDerZusammenstellung();
  const neu = m ? _rechtsraumTextLesen(m.rechtsraum, '.hinweis.anlegen') : null;
  if (neu) return neu;
  const sp = textsatzSpracheAktiv() || '';   // Rückweg: Modul im alten Format
  const h = (m && m.hinweise && typeof m.hinweise === 'object' && Object.prototype.hasOwnProperty.call(m.hinweise, sp)) ? m.hinweise[sp] : null;
  return (h && typeof h.anlegen === 'string' && h.anlegen.trim() && h.vorschlag !== true) ? h.anlegen.trim() : null;
}
function _dokFussSegmente(da, reg) {
  const quelle = ((da && da.fussText) || '').replace(/^\s*·\s*/, '');
  const rechtsraum = _dokFussRechtsraum(da, reg);
  const haftung = _dokFussHaftungMitMarke();
  return [rechtsraum, quelle, haftung].filter((t) => typeof t === 'string' && t.trim());
}
function dokumentHTML(modulId, zeilenId) {
  const reg = _modulOderVorlage(modulId);
  const da = reg.dokAusgabe;
  // K9: eine importierte Vorlage trägt keinen `steps[]`-Generator — ihr Inhalt kommt direkt aus
  // da.abschnitte (bereits fertig geformt, s. _vorlageDokAusgabe), nicht aus modulDokumentAbschnitte
  // (das BMJ-Bausteinsystem, das nur die vier eingebauten Korpora haben).
  const abschnitte = reg.generator ? modulDokumentAbschnitte(reg.generator, zeilenId) : (da.abschnitte || []);
  // v842 (D5): klasse und fussText kommen auch aus eingelassenen Modulen und fremden Vorlagen — beide maskiert.
  let h = '<article class="pv-dok' + (da.klasse ? ' ' + escapeAttr(da.klasse) : '') + '"><h1>' + escapeHTML(da.h1) + '</h1>';
  if (da.herkunftText) h += '<p class="ki-dok-herkunft">' + escapeHTML(da.herkunftText) + '</p>';
  for (const a of abschnitte) {
    h += '<section class="pv-dok-abschnitt">';
    if (a.titel) h += '<h2>' + escapeHTML(a.titel) + '</h2>';
    for (const z of a.zeilen) h += '<p>' + escapeHTML(z) + '</p>';
    h += '</section>';
  }
  h += dokSignaturHTML(da);
  if (da.extraHTML) h += da.extraHTML();
  // „White Label bis ins PDF" (10.09.2026): STRINGS.fussFirma entfällt — s.
  // Kommentar in handSheetHTML. da.fussText trägt selbst ein führendes " · " (Bauform
  // für die Verkettung mit fussFirma); ohne fussFirma davor bliebe eine hängende Trennlinie am
  // Zeilenanfang — hier weggeschnitten, statt jeden fussText-Literal-Ort anzufassen.
  // Der benannte Dokument-Fuß (_dokFussSegmente): ein Segment je Zeile, Haftung C zuletzt.
  h += '<footer class="pv-dok-fuss">';
  for (const t of _dokFussSegmente(da, reg)) h += '<div>' + escapeHTML(t) + '</div>';
  h += '</footer>';
  return h + '</article>';
}
// Zeigt das Dokument als Vollbild-Overlay (Druck-Knopf + Wirksamkeits-Hinweis + optionales
// Kern-Gate/Lücken-Hinweis je Modul, s. dokAusgabe).
function dokumentOeffnen(modulId, zeilenId) {
  const reg = _modulOderVorlage(modulId);
  // The end of an assistant leads here too: a document this product does not carry stays closed, the answers stay in the area.
  if (reg.generator && _eigenerWert(VORSORGE_MODUL_BY_ID, modulId) && !dokumentModulImRezept(modulId)) return 'dokument-nicht-im-produkt';
  const da = reg.dokAusgabe;
  if (da.kernGate && !_identitaetKernVollstaendig(da.kernGate)) {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.identitaetKernFehltHinweis, 'info');
    return 'identitaet-unvollstaendig';
  }
  const ov = document.createElement('div');
  ov.id = 'pv-dok-overlay';
  ov.setAttribute('data-druckbar', '');
  // S9 (K8/S9, 09.08.2026): drei Wege statt einem. Drucken bleibt der Hauptweg (eigen-
  // händig zu unterschreiben); dazu „als Datei sichern" und „ins eigene Depot legen".
  // „Nur PDF" (10.08.2026): der HTML-Weg („Als HTML sichern") ist entfallen — erzeugte
  // Dokumente gehen ausschließlich als PDF hinaus (Empfangsseite Behörde/Klinik/Notariat erwartet
  // PDF, ein zweites Format war für die Zielgruppe eine Frage, die niemand beantworten wollte).
  // „Als PDF sichern" bleibt unverändert beschriftet — der Weg wird kürzer, nicht umbenannt.
  // Fehlen dem Dokument seine Kästchen, bleibt stehen, was offen ist, und die Person liest den Grund.
  try {
    ov.innerHTML =
    '<div class="pv-dok-toolbar">'
    + da.toolbarHinweisHTML
    + (da.lueckenFelder ? _identitaetLueckenHinweisHTML(da.lueckenFelder) : '')
    + '<div class="pv-dok-knoepfe"><button class="btn" id="pv-dok-drucken">' + escapeHTML(STRINGS.pvDokDrucken) + '</button>'
    + ' <button class="btn btn-sek" id="pv-dok-als-pdf">' + escapeHTML(STRINGS.pvDokAlsPdf) + '</button>'
    + ' <button class="btn btn-sek" id="pv-dok-in-mappe">' + escapeHTML(STRINGS.pvDokInMappeAblegen) + '</button>'
    + ' <button class="btn btn-sek" id="pv-dok-schliessen">' + escapeHTML(STRINGS.btnSchliessen) + '</button></div>'
    + '</div>'
    + '<div class="pv-dok-blatt">' + dokumentHTML(modulId, zeilenId) + '</div>';
  } catch (e) { return _documentBoxesMissing(e); }
  const vorher = document.getElementById('pv-dok-overlay');
  if (vorher) vorher.remove();
  document.body.appendChild(ov);
  const dr = document.getElementById('pv-dok-drucken'); if (dr) dr.onclick = () => { try { window.print(); } catch (_) {} };
  // Befund 2 („Die Ausgabewege, an denen die Prüfung vorbeiläuft", 12.08.2026) — PV/
  // KI/Vollmacht/Betreuung/K9-Fremdvorlagen liefen bisher direkt vom Klick zur Datei/Mappe, ohne
  // je eine Unstimmigkeits-Ansage zu sehen. Alle hängen an denselben Identitäts-Kerndaten
  // (kernGate/lueckenFelder) — ganzer Sektor-Scan (exportUnstimmigeFelder), nicht die engere
  // Paar-Liste: hier ist der ganze Bereich der richtige Maßstab, nicht nur eine feste Teilmenge.
  const bp = document.getElementById('pv-dok-als-pdf');
  if (bp) bp.onclick = () => _unstimmigWarnenMitFundenDannFortfahren(exportUnstimmigeFelder(_VORSORGE_ORTE.person),
    () => flowDokumentDateiSichern(modulId, zeilenId));
  const bm = document.getElementById('pv-dok-in-mappe');
  if (bm) bm.onclick = () => _unstimmigWarnenMitFundenDannFortfahren(exportUnstimmigeFelder(_VORSORGE_ORTE.person),
    () => flowDokumentInMappeAblegen(modulId, zeilenId));
  const sc = document.getElementById('pv-dok-schliessen'); if (sc) sc.onclick = () => ov.remove();
}
// Die Instrumente, die heute schon ein Dokument erzeugen (Generator vorhanden).
// Siebtes-Register-Auftrag, Zug 1 (27.08.2026): eingelassene logikModule sind KEIN
// VORSORGE_MODULE-Eintrag mehr (Erbschein ist das erste Beispiel) — ohne diesen Zusatz faende
// die K8-Klickschleife unten den Öffnen-Knopf nie, ganz gleich, was dokAusgabe.knopfAttr trägt.
// _modulOderVorlage() ist derselbe Auflösungsweg wie dokumentHTML/dokumentOeffnen — kein
// zweiter "ist es da"-Mechanismus daneben.
function moduleMitGenerator() {
  const statisch = VORSORGE_MODULE.filter(m => !modulIstLeer(m));
  const dynamisch = _logikModuleAlle(data)
    .map(m => m && m.id ? _modulOderVorlage(m.id) : null)
    .filter(m => m && !modulIstLeer(m));
  return statisch.concat(dynamisch);
}

/* ── S9: Das Dokument wird eine Datei (K8/S9, 09.08.2026, Zug 2) ────────────────────
   Bisher: Bildschirmansicht + window.print() — das erzeugte Dokument ließ sich nicht ablegen,
   nicht weitergeben, nicht ins eigene Depot legen. Drei Wege statt einem: Drucken (unverändert,
   Hauptweg für ein eigenhändig zu unterschreibendes Dokument), als Datei sichern (PDF ODER HTML,
   über denselben dateiAusgeben-Weg wie jeder andere Export), ins eigene Depot legen (Mappe).
   Formatentscheidung (Bericht): beide Wege tragen — PDF fürs Vorzeigen/Archivieren bei Behörde,
   Klinik, Notarin; HTML als verlustfreies, in zehn Jahren noch ohne Zusatzsoftware öffnbares
   Rohformat. Die Wirksamkeits-Zusage steht an JEDER erzeugten Datei, nicht nur im App-Overlay —
   eine gesicherte Datei ist eine Kopie des Entwurfs, keine wirksame Verfügung. */
function _dokumentWirksamkeitPlain(modulId) {
  const da = _modulOderVorlage(modulId).dokAusgabe;
  return da.toolbarHinweisHTML.replace(/<[^>]+>/g, '').trim()
    + (_VORSORGE_TEXTE.kopieHinweis ? ' ' + _VORSORGE_TEXTE.kopieHinweis : '');
}
/* Die Dateibasis eines Dokumentmoduls: 'Vorlage_<kennung>' trägt das Wort „Vorlage“ aus dem Sprachmodul, jede andere Basis
   geht durch _dateinameWort (ein Modul mit eigener Basis ohne Schlüssel im Textsatz behält sie). Ein Modul des Kerns nennt den
   Schlüssel seines Worts in `dokAusgabe.dateiname`; er geht vor der Basis. */
function _dokumentDateibasisWort(basis, zusatz) { return _dateinameWort(basis) + (zusatz ? '_' + zusatz : ''); }
function _dokumentDateiname(modulId, ext) {
  const da = _modulOderVorlage(modulId).dokAusgabe;
  return _dateiNamePraefix() + '_' + _dokumentDateibasisWort(da.dateiname || da.dateiBasis, da.dateiZusatz) + '_' + heuteLokal() + '.' + ext;
}
// Blob → Data-URL ohne FileReader (Zug 4b-Muster, s. dataUrlZuBlob): Blob#arrayBuffer() ist in
// Browser UND Node identisch verfügbar, FileReader nur im Browser. bytesToBase64 bereits vorhanden.
async function _blobZuDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return 'data:' + (blob.type || 'application/octet-stream') + ';base64,' + bytesToBase64(bytes);
}
// „Nur PDF" (10.08.2026): dokumentHTMLDatei() (eigenständiges HTML-Blatt fürs
// „Als HTML sichern") ist ENTFERNT — erzeugte Dokumente gehen ausschließlich als PDF hinaus
// (Empfangsseite Behörde/Klinik/Notariat erwartet PDF, ein zweites Format war für die
// Zielgruppe eine Frage, die niemand beantworten wollte). War: `<!doctype html>`-Blatt mit
// eigenem CSS + Wirksamkeits-Hinweis, ohne App-Chrome, lauffähig für sich. Falls diese Zeile
// jemand über einen alten Bericht sucht: der Weg dorthin ist zu, `drawDocumentSheet` unten
// deckt denselben Zweck ab.
/* The sheet of a document: everything it shows, finished. The wording and its order come from the generator or the module and are only passed
   on; what stands where says the content module `sheet-document`, or the description the document module brings (`dokAusgabe.sheet`). */
function documentSheetModel(modulId, zeilenId) {
  const reg = _modulOderVorlage(modulId), da = reg.dokAusgabe;
  const section = (s, more) => Object.assign({ titel: s.titel, zeilen: (s.zeilen || []).map((z) => String(z == null ? '' : z)) }, more);
  const abschnitte = reg.generator ? modulDokumentAbschnitte(reg.generator, zeilenId) : (da.abschnitte || []);
  // Derselbe Rückfall wie dokSignaturHTML (HTML-Pfad) — `unterschriftZeilen` ist kein
  // LOGIK_DOK_AUSGABE_SCHLUESSEL-Schlüssel, ein eingelassenes logikModul trägt es nie.
  const lines = (Array.isArray(da.unterschriftZeilen) && da.unterschriftZeilen.length) ? da.unterschriftZeilen : [STRINGS.unterschriftLabel];
  // „Die Ausgabewege, an denen die Prüfung vorbeiläuft" (12.08.2026), Befund 1: die strukturierte Zwillingsform zu `da.extraHTML`.
  const extra = da.extraAbschnitt ? da.extraAbschnitt() : null;
  return {
    titel: da.h1,
    hinweis: _dokumentWirksamkeitPlain(modulId),
    herkunftText: da.herkunftText,
    abschnitte: abschnitte.map((s) => section(s)),
    signatures: da.unterschrift === false ? { lines: [], note: da.unterschriftErsatzHinweis } : { lines: [STRINGS.dokOrtDatumLabel].concat(lines) },
    zusatz: extra ? [section(extra, { signatures: { lines: extra.unterschriftslinie ? [STRINGS.unterschriftLabel] : [] } })] : [],
  };
}
function drawDocumentSheet(doc, modulId, zeilenId) {
  const reg = _modulOderVorlage(modulId), da = reg.dokAusgabe;
  // Eine Vorbereitung (Logikmodul) nennt im Kopf keinen zurückgehaltenen Namensteil; die eigene Erklärung behält den Namen.
  const person = inhaberNameFreigegeben(data, !(reg.generator && reg.generator.datenSchema && !reg.generator.signed));
  drawFlowSheet(doc, 'document', documentSheetModel(modulId, zeilenId), { person, sheet: _sheetDescription(da.sheet), segments: _dokFussSegmente(da, reg) });
}
/* Befund PV-PDF-EINBETTUNG-GANZER-SEKTOR (HOCH, 30.11.2026): Die Einbettung eines Dokuments trägt nur, was das Dokument
   zeichnet. Bis heute bettete das PDF der Patientenverfügung die ganze Vorsorge ein (datenLesen = der Bereich), samt Vollmachten,
   KI-Verfügung und Betreuungsverfügung mit Personen. Jetzt entsteht die Einbettung aus den Abschnitten des Moduls, an einer Stelle für
   jedes Dokumentmodul: genau die Felder, die ein Block liest (feldId, feldId2, Freitext-, Anderes-, Besprochen-Feld, Füllungen, Punkte,
   Bedingungen), und aus einer Liste nur die Zeilen des Typs, den ein Block nennt, mit den Feldern, die er liest. Dasselbe Dokument
   entsteht aus der Einbettung wie aus den vollen Daten. Probe: tests/dokument-einbettung-nur-was-das-dokument-zeigt.test.js. */
/* Die Felder, die die Abschnitte eines Moduls lesen: { felder: Set der Feld-Ids, listen: [{ feld, wertFeld, wert, felder, personen }],
   personen: Map Feld-Id → gezeigte Angaben }. Eine Quelle für die Einbettung (hier) und für die Umkehrung beim Einlesen ins Dokumentmodul,
   keine zweite Ableitung. Gezeigte Angaben einer Person: 'name' (refMehrfach, refByWert), 'voll' (refMehrfachVoll, Verweis ohne
   angabenAus: die volle Personalie) oder die Liste aus angabenAus (Ziffer 2.7). */
function _dokumentPersonAngabenVereinen(a, b) {
  if (!a) return b;
  if (a === 'voll' || b === 'voll') return 'voll';
  return [...new Set([].concat(a === 'name' ? ['name'] : a, b === 'name' ? ['name'] : b))];
}
function _dokumentGelesenFelder(modul) {
  const felder = new Set();
  const listen = [];   // { feld, wertFeld, wert, felder, personen }
  const personen = new Map();
  const person = (feld, angaben) => { if (typeof feld === 'string') personen.set(feld, _dokumentPersonAngabenVereinen(personen.get(feld), angaben)); };
  const bedingung = (b) => {
    if (!b || typeof b !== 'object') return;
    if (b.typ === 'listeEnthaeltTyp' && typeof b.feld === 'string') listen.push({ feld: b.feld, wertFeld: b.wertFeld, wert: b.wert, felder: [] });
    else if (typeof b.feld === 'string') felder.add(b.feld);
    if (Array.isArray(b.bedingungen)) b.bedingungen.forEach(bedingung);
    bedingung(b.bedingung);
  };
  for (const ab of (Array.isArray(modul.abschnitte) ? modul.abschnitte : [])) {
    for (const blk of (ab && Array.isArray(ab.bloecke) ? ab.bloecke : [])) {
      if (!blk || typeof blk !== 'object') continue;
      bedingung(blk.sichtbarWenn);
      bedingung(blk.bedingung);
      if (typeof blk.besprochenFeldId === 'string') felder.add(blk.besprochenFeldId);
      if (blk.typ === 'instrumentPersonVerweis') {
        const angaben = Array.isArray(blk.angabenAus) ? [...new Set([].concat(...blk.angabenAus.map((a) => (Array.isArray(a) ? a : [a]))))] : 'voll';
        listen.push({ feld: _VORSORGE_ORTE.liste, wertFeld: instrumentTypeField(), wert: blk.instrumentTyp, felder: [blk.feldId],
          personen: new Map([[blk.feldId, angaben]]) });
        continue;
      }
      if (blk.typ === 'refMehrfach') person(blk.feldId, 'name');
      if (blk.typ === 'refMehrfachVoll') person(blk.feldId, 'voll');
      if (blk.refByWert && typeof blk.refByWert === 'object') for (const v of Object.values(blk.refByWert)) if (v) person(v.feld, 'name');
      for (const k of ['feldId', 'feldId2', 'freitextFeld', 'andereFeld']) if (typeof blk[k] === 'string') felder.add(blk[k]);
      for (const m of [blk.fuellByWert, blk.refByWert]) {
        if (m && typeof m === 'object') for (const v of Object.values(m)) if (v && typeof v.feld === 'string') felder.add(v.feld);
      }
      if (Array.isArray(blk.punkte)) for (const pkt of blk.punkte) if (pkt && typeof pkt.feldId === 'string') felder.add(pkt.feldId);
    }
  }
  return { felder, listen, personen };
}
/* 30.11.2026: zu jeder Person, die das Dokument zeigt, genau die gezeigten Angaben neben dem ref, nichts darüber
   hinaus. Ein Verweis ohne ref (Text, override) bleibt, wie er ist: er ist selbst die gezeigte Angabe. */
const DOCUMENT_PERSON = _VORSORGE_ABLAUF.documentPerson || Object.freeze({ full: [] });   // which particulars of a person a document carries
function _dokumentPersonEinbetten(e, angaben) {
  if (!e || typeof e !== 'object' || Array.isArray(e) || typeof e.ref !== 'string') return e;
  const raus = { ref: e.ref };
  if (typeof e.override === 'string' && e.override.trim()) { raus.override = e.override; return raus; }
  const eintrag = (data && Array.isArray(data.menschen) ? data.menschen : []).find((m) => m && m.id === e.ref);
  // Wo das Dokument nur den Namen zeigt, zeigt es ihn über `personName`, also gefiltert; die volle Personalie trägt den eingetragenen.
  const p = angaben === 'name' ? personZurAusgabe(eintrag) : eintrag;
  if (!p) return raus;
  const nimm = (k) => { if (p[k] !== undefined && p[k] !== null && p[k] !== '') raus[k] = p[k]; };
  if (angaben === 'voll') {
    DOCUMENT_PERSON.full.forEach(nimm);
    // wie _personalienSatz: das Geburtsdatum, sonst das Geburtsjahr (vierstellig) — nie beide
    const roh = (v) => (typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()));
    if (roh(p[DOCUMENT_PERSON.date])) nimm(DOCUMENT_PERSON.date);
    else if (/^\d{4}$/.test(roh(p[DOCUMENT_PERSON.year]))) nimm(DOCUMENT_PERSON.year);
    const a = anschriftFuerAusgabe(p);   // dieselbe Anschrift, die personVollzeile zeigt: die Teile oder die bisherige Zeile
    if (a.getrennt) Object.keys(a.teile).forEach(nimm); else nimm('adresse');
  } else {
    (angaben === 'name' ? ['name'] : angaben).forEach(nimm);
  }
  return raus;
}
const _dokumentPersonenEinbetten = (wert, angaben) => (Array.isArray(wert) ? wert.map((e) => _dokumentPersonEinbetten(e, angaben))
  : _dokumentPersonEinbetten(wert, angaben));
/* 30.11.2026: listenfeldAlle und listenfeldAlleVerbunden tragen im Dokument nur den zusammengesetzten
   Text; damit sich die Zeilen zurücklegen lassen, kommen sie unter _zeilen[<Schlüssel>] mit (ein Unterstrich: formatSerialisieren lässt Schlüssel mit „__“ weg), je Zeile genau die Unterfelder, die
   der Schlüssel nennt, und nur die Zeilen, die das Dokument zeigt (dieselben Filter wie _datenPrimitivLesen). */
function _dokumentListenZeilen(def, source) {
  const nachTor = _wertNachTor(def.sektor, def.feld, (source.sektoren[def.sektor] || {})[def.feld], source);   // wie _datenPrimitivLesen
  const liste = Array.isArray(nachTor) ? nachTor : [];
  const da = (r, u) => r[u] !== undefined && r[u] !== null && r[u] !== '' && _wertInZeileVorgesehen(def.sektor, def.feld, u, r, r[u]);
  if (def.typ === 'listenfeldAlle') return liste.filter((r) => r && da(r, def.unterfeld)).map((r) => ({ [def.unterfeld]: r[def.unterfeld] }));
  if (def.typ !== 'listenfeldAlleVerbunden' || !_unterfelderGueltig(def.unterfelder)) return [];
  return liste.filter((r) => _zeileVerbinden(def, r, () => false)).map((r) => {
    const z = {};
    for (const u of def.unterfelder) if (da(r, u)) z[u] = r[u];
    return z;
  });
}
function _dokumentDatenfassung(modul, zeilenId) {
  const d = modul.datenLesen(zeilenId) || {};
  const { felder, listen, personen } = _dokumentGelesenFelder(modul);
  const raus = {};
  for (const k of felder) if (d[k] !== undefined) raus[k] = personen.has(k) ? _dokumentPersonenEinbetten(d[k], personen.get(k)) : d[k];
  const zeilenJeListe = new Map();
  for (const l of listen) {
    if (felder.has(l.feld)) continue;   // die ganze Liste steht schon im Dokument
    const quelle = Array.isArray(d[l.feld]) ? d[l.feld] : [];
    const gewaehlt = zeilenJeListe.get(l.feld) || new Map();
    quelle.forEach((r, i) => {
      if (!r || r[l.wertFeld] !== l.wert) return;
      const z = gewaehlt.get(i) || { [l.wertFeld]: r[l.wertFeld] };
      for (const f of l.felder) {
        if (typeof f !== 'string' || r[f] === undefined) continue;
        z[f] = (l.personen && l.personen.has(f)) ? _dokumentPersonenEinbetten(r[f], l.personen.get(f)) : r[f];
      }
      gewaehlt.set(i, z);
    });
    zeilenJeListe.set(l.feld, gewaehlt);
  }
  for (const [feld, gewaehlt] of zeilenJeListe) {
    if (gewaehlt.size) raus[feld] = [...gewaehlt.keys()].sort((x, y) => x - y).map((i) => gewaehlt.get(i));
  }
  const schema = modul.datenSchema;
  if (schema && typeof schema === 'object') {
    const zeilen = {}, source = modul.source();
    for (const [key, def] of Object.entries(schema)) {
      if (!def || raus[key] === undefined || (def.typ !== 'listenfeldAlle' && def.typ !== 'listenfeldAlleVerbunden')) continue;
      const z = _dokumentListenZeilen(def, source);
      if (z.length) zeilen[key] = z;
    }
    if (Object.keys(zeilen).length) raus._zeilen = zeilen;
  }
  return raus;
}
/* Rückfall der Registry für Dokumentmodule (30.11.2026, „EINBETTUNG DOKUMENTMODULE, Formatentscheid“): am PDF hängt der
   Datensatz des Dokuments in derselben Hülle wie Anlass, Bereich und Karte (`vivodepot-anlass@1`, ein Leser für alle), mit
   dem Schlüssel `dokument: { art, modulId, typ, zeilenId, daten }` für die Umkehrung in das Dokumentmodul. `daten` ist
   _dokumentDatenfassung (nur was das Dokument zeigt, zu jeder Person die gezeigten Angaben neben `ref`). Probe:
   tests/pdf-einbettung-standard-bereich.test.js. */
function dokumentDatensatz(modulId, zeilenId, reg) {
  const r = reg || _modulOderVorlage(modulId);
  if (!r || !r.generator || typeof r.generator.datenLesen !== 'function') return null;
  const titel = String(anzeigeName((r.dokAusgabe && r.dokAusgabe.h1) || r.titel, STRINGS.anzeigeSammelVorlage));   // ohne Titel der Sammelname, nie die Kennung
  const ds = _datensatzAusEintraegen([], { id: 'dokument:' + modulId, titel }, { sensibel: true });
  ds.dokument = {
    art: 'dokument', modulId, typ: (r.generator && r.generator.id) || r.dokumentTyp || null, zeilenId: zeilenId == null ? null : zeilenId,
    daten: _dokumentDatenfassung(r.generator, zeilenId),
  };
  return ds;
}
// U2-ADR-263: EINMAL zeichnen, sowohl den Blob als auch die Schriftlücken-Funde daraus lesen —
// die beiden Ausgabewege unten (Datei sichern, in die Mappe legen) nutzen diese Fassung, weil
// sie VOR dem Ausgeben wissen müssen, ob eine Lücke vorliegt. Ersetzt das vormalige
// dokumentPdfBlob() (reiner Blob ohne Prüfung) — dessen einzige zwei Aufrufer waren genau diese
// beiden Ausgabewege; mit dem Umbau hierher gelöscht statt daneben stehen gelassen, s.
// tests/nur-pdf-einziges-format.test.js (liest jetzt `.doc.output('blob')` von hier).
function _dokumentPdfMitPruefung(modulId, zeilenId) {
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  // Dokumenttitel (18.09.2026): dieselbe Quelle, die drawDocumentSheet für die H1 selbst liest —
  // kein zweiter Weg, der von ihr abweichen könnte.
  const _titelReg = _modulOderVorlage(modulId);
  doc.setProperties({ title: String((_titelReg && _titelReg.dokAusgabe && _titelReg.dokAusgabe.h1) || _markeName()) });
  _pdfSchriftPruefungInstallieren(doc);
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  drawDocumentSheet(doc, modulId, zeilenId);
  // Datenfassung: die ROHEN Feldwerte hinter dem Dokument (datenLesen), nicht der erzeugte
  // Fließtext — wer Daten mitgibt, gibt Daten mit, nicht deren Übersetzung. Nicht jede
  // Registry-Eintragung hat einen `generator` (Alt-/Fremdvorlagen ohne Modul-Vertrag, s.
  // drawDocumentSheet oben, `da.abschnitte`-Zweig) — dann bleibt der Anhang aus, statt eine
  // Ersatzdatenlage zu erfinden.
  const reg = _modulOderVorlage(modulId);
  if (reg && reg.generator && typeof reg.generator.datenLesen === 'function') {
    pdfDatenfassungEinbetten(doc, dokumentDatensatz(modulId, zeilenId, reg), _dokumentDateiname(modulId, 'json'));
  }
  return { doc, funde: _pdfSchriftLueckenBuendeln(doc) };
}
