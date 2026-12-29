// Datei wählen → Format am INHALT erkennen → Plan → Vorschau. Akzeptiert auch die Welle-2-Formate
// (CAMT.053, XMeld, ELSTER) unabhängig von der Dateiendung.
// 1B Bürger-App-Import-UI: Eingabe-Text in (Cert-Text, opts) aufteilen. Ein 2b-Ausliefer-Bundle ist
// JSON mit dem String-Feld `providerCredentialJws` (+ optional `templateJws`) -> daraus wird der
// Cert-Text fuer das bestehende Format-Erkennen/-Pruefen und das templateJws als opts.templateJws.
// STRIKT auf providerCredentialJws pruefen (eine .vivodepot-Depotdatei ist auch JSON, hat das Feld
// aber nicht). Alles andere (roher JWS-Compact, Depot-JSON, ...) laeuft unveraendert durch -> additiv.
// `unveraendert` (U2-ADR-233): true, wenn `text` die Eingabe UNVERÄNDERT ist (roh durchgereicht) —
// dann entsprechen etwaige rohe Einlese-Bytes (datei.arrayBuffer()) noch genau diesem Text, und der
// autoritative Ablage-Zweig darf sie für eine bytegenaue Ablage verwenden. false beim 2b-Bundle-Fall:
// `text` ist dann der HERAUSGESCHÄLTE providerCredentialJws-Teilstring, nicht die Rohdatei — die
// vollen Datei-Bytes sind an dieser Stelle NICHT mehr „das Original" dessen, was importiert wird.
function _importEingabeAufteilen(text) {
  const roh = (text == null) ? '' : String(text);
  const t = roh.trim();
  if (t.charAt(0) === '{') {
    let obj = null;
    try { obj = JSON.parse(t); } catch (e) { obj = null; }
    if (obj && typeof obj.providerCredentialJws === 'string') {
      const opts = {};
      if (typeof obj.templateJws === 'string') opts.templateJws = obj.templateJws;
      return { text: obj.providerCredentialJws, opts: opts, unveraendert: false };
    }
  }
  return { text: roh, opts: {}, unveraendert: true };
}
/* Befund UX-DOKUMENT-ABLEGEN (30.10.2026): eine PDF liest Vivodepot nicht ein. Statt „nicht erkannt“ ohne Weg weiter sagt die
   Meldung das und bietet an, sie als Dokument abzulegen, im Ablage-Dialog aus „Meine Dokumente“ mit dem Bereich vorgewählt. Die
   Bytes gehen unverändert in die Ablage. Erkannt wird die PDF an ihren ersten Bytes, nicht am Dateinamen.
   Wächter: tests/dokument-ablegen-jeder-bereich.test.js. */
function _istPdfBytes(bytes) {
  return !!bytes && bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2D;
}
function _pdfAblegenAnbieten(datei, rohBytes, sektorId, schliessen) {
  if (!_istPdfBytes(rohBytes)) return false;
  schliessen();
  const ziel = sektorId || null;   // der Knopf steht in der Sicht eines Bereichs (data-i-auto) oder ohne Bereich
  ui.modal({
    titel: STRINGS.importPdfOhneDatenTitel,
    koerperHTML: textElement('p', '', STRINGS.importPdfAblegenHinweis),
    primaerLabel: STRINGS.importPdfAblegenKnopf,
    onPrimaer: (zu) => {
      const inhalt = _bytesZuDataUrl(rohBytes, 'application/pdf');
      const groesse = dataUrlGroesse(inhalt);
      if (groesse > mappeFreierPlatzBytes()) { ui.toast(mappeAbweisungText({ grund: 'platz', rest: mappeFreierPlatzBytes() }), 'fehler'); return; }
      zu();
      const name = (datei && datei.name) || '';
      flowMappeMetadaten({ beschriftung: name, dateiname: name, mime: 'application/pdf', groesse, inhalt }, ziel,
        ziel ? () => oeffneSektor(ziel) : undefined);
    },
  });
  return true;
}
/* EINLESEN AUS PDF (Launch-Posten v1075, 27.11.2026; Regel „Maschinenformat und PDF, beim Einlesen wie beim Herausgeben“): der EINE
   Eingang für eine gewählte PDF, vor dem Ablegen. Er liest die eingebetteten Dateien (pdfAnhaengeLesen, derselbe Leser wie in der Lese-App)
   und sucht den ersten Anhang, den der bestehende Einlese-Weg erkennt: mit `formatId` (Knopf eines Formats) nur einen Anhang dieses Formats,
   sonst über importFormatErkennen. Reihenfolge: /AFRelationship /Source, dann /Data, dann die übrigen, je in Dateireihenfolge. Kein neuer
   Leser, keine neue Prüfung: der Treffer geht als Text und Bytes in denselben Weg wie die Datei selbst (dieselbe Erkennung, Prüfung,
   Vorschau). Die Signatur der PDF selbst wird nicht geprüft und nicht behauptet. Rückgabe: null für Bytes, die keine PDF sind, sonst
   { treffer: { text, bytes, dateiname } | null, weitere: Zahl der übrigen passenden Anhänge }.
   Probe: tests/pdf-einlesen-datenfassung.test.js. */
function _pdfAnhangPasstZuFormat(def, anhang, text) {
  if (typeof def.erkennen === 'function') { try { return !!def.erkennen(text); } catch (e) { return false; } }
  // Ein Format ohne Erkenner (etwa die Kontaktkarte für die eigene Identität) nimmt den Anhang an seiner Endung oder seinem Medientyp.
  const name = String(anhang.dateiname || '').toLowerCase();
  const typ = String(anhang.subtype || '').toLowerCase();
  return String(def.akzeptiert || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    .some((a) => (a.charAt(0) === '.' ? name.endsWith(a) : typ === a));
}
async function _pdfEingangAufloesen(rohBytes, ziel) {
  if (!_istPdfBytes(rohBytes)) return null;
  const z = ziel || {};
  const def = z.formatId ? importFormatFuerId(z.formatId) : null;
  const anhaenge = await pdfAnhaengeLesen(rohBytes, z.grenzen);   // `grenzen` kann der Leser nur senken (Probe: Anhang über der Grenze)
  const rang = (a) => ({ source: 0, data: 1 }[String(a.beziehung || '').toLowerCase()] ?? 2);   // /AFRelationship: Source vor Data vor den übrigen
  const reihe = anhaenge.map((a, i) => ({ a, i })).sort((x, y) => rang(x.a) - rang(y.a) || x.i - y.i).map((x) => x.a);
  const passend = [];
  for (const a of reihe) {
    const text = new TextDecoder().decode(a.bytes);
    const teil = _importEingabeAufteilen(text);
    const ok = def ? _pdfAnhangPasstZuFormat(def, a, teil.text) : !!importFormatErkennen(teil.text, z.sektorId);
    if (ok) passend.push({ text, bytes: a.bytes, dateiname: a.dateiname || '' });
  }
  return { treffer: passend[0] || null, weitere: Math.max(0, passend.length - 1) };
}
/* Die gewählte PDF bleibt liegen, wenn ihre Daten eingelesen sind (Entscheidung 27.11.2026: Daten einlesen und PDF ablegen). Ohne Rückfrage, im
   Bereich des Einlesens; ohne Bezug zum eingelesenen Eintrag, weil das Mappen-Modell keinen trägt. Über der Gesamtgrenze bleibt es beim
   Einlesen, die Meldung sagt es. */
function _pdfNachEinlesenAblegen(datei, rohBytes, bereich, anhangBytes, plan) {
  const inhalt = _bytesZuDataUrl(rohBytes, 'application/pdf');
  const name = (datei && datei.name) || '';
  // Derselbe Ablageweg wie der Ablage-Dialog (eine Prüfung der Gesamtgrenze, eine Meldung).
  if (!_mappeVorschlagAblegen({ beschriftung: name, dateiname: name, mime: 'application/pdf', groesse: dataUrlGroesse(inhalt), inhalt },
    { bereich: bereich || null, sensibel: _pdfTraegtSensibles(anhangBytes, plan), markierungGeerbt: true })) return;
  if (typeof renderContent === 'function') renderContent();   // die Ansicht (etwa die gerade geöffnete Mappe) zeigt die PDF gleich mit
  stillGesichertMelden(STRINGS.importPdfAuchAbgelegt, 'info');
}
/* PDF-NEBEN-ORIGINAL-OHNE-MARKIERUNG (22.12.2026, HOCH): Die PDF trägt dieselben Angaben wie ihr Anhang. Liegt der Anhang als Original in der
   Mappe und ist es als sensibel markiert, ist es die PDF auch; ebenso, wenn aus dem Anhang eine sensible Angabe eingelesen wurde. Sonst hielte
   ein Kreis das Original zurück und gäbe die PDF mit. Verglichen werden die Bytes, nie Name oder Format: das gilt für jedes Original, auch aus
   einem Modul. Probe: tests/pdf-erbt-markierung-des-originals.test.js. */
function _bytesGleich(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function _mappeMarkiert(m) { return !!(m && m.sensibel === true); }   // die eine Lesestelle: sie vererbt die Markierung und entscheidet keine Ausgabe
function _istMarkiertesOriginal(m) { return _mappeMarkiert(m) && m.autoritativ === true; }
function _pdfTraegtSensibles(anhangBytes, plan) {
  const mappe = (data && Array.isArray(data.mappe)) ? data.mappe : [];
  if (anhangBytes && mappe.some((m) => _istMarkiertesOriginal(m) && _bytesGleich(_autoritativRohBytes(m), anhangBytes))) return true;
  return !!plan && (plan.zeilen || []).concat(plan.listen || []).some((z) => {
    const f = z && z.sektorId && z.feldId ? feldDefFuer(z.sektorId, z.feldId) : null;
    return !!f && (feldIstSensibel(f, z.sektorId) || (Array.isArray(f.unterFelder) && f.unterFelder.some((uf) => feldIstSensibel(uf))));
  });
}
/* Altbestand: Eine PDF, die eine frühere Fassung beim Einlesen neben ein markiertes Original gelegt hat, bekommt die Markierung beim Öffnen
   nach, samt dem Dokument, das zu ihr angelegt wurde. Nur wenn beides gilt: sie liegt unmittelbar hinter dem Original, vom selben Tag und mit
   dem Dateinamen als Beschriftung, wie der Einlese-Weg sie ablegt; und ihr Anhang gleicht dem Original Byte für Byte. In jedem anderen Fall kann
   die Person sie selbst abgelegt haben, dann bleibt ihre Angabe. Einmal je Eintrag: `markierungGeerbt` hält fest, dass die Frage beantwortet
   ist; nimmt die Person die Markierung danach zurück, bleibt sie zurückgenommen.
   Zwei Schritte: Das Lesen der PDF wartet, das Markieren nicht. So ist auch ein Sub-Depot markiert, bevor etwas aus ihm hinausgehen kann. */
async function _pdfNebenOriginalFinden(d) {
  const gefunden = new Set();
  const mappe = (d && Array.isArray(d.mappe)) ? d.mappe : [];
  for (let i = 1; i < mappe.length; i++) {
    try {
      const m = mappe[i], original = mappe[i - 1];
      if (!m || m.markierungGeerbt === true || m.autoritativ === true || m.mime !== 'application/pdf' || !original || original.autoritativ !== true) continue;
      if (!m.hinzugefuegtAm || m.hinzugefuegtAm !== original.hinzugefuegtAm || !m.dateiname || m.beschriftung !== String(m.dateiname).trim()) continue;
      const bytes = _autoritativRohBytes(original);
      if (bytes && (await pdfAnhaengeLesen(_autoritativRohBytes(m))).some((a) => _bytesGleich(a.bytes, bytes))) gefunden.add(m.id);
    } catch (e) { /* ein unlesbarer Eintrag bleibt, wie er ist; das Öffnen geht weiter */ }
  }
  return gefunden;
}
function _pdfMarkierungNachtragen(d, gefunden) {
  const mappe = (d && Array.isArray(d.mappe)) ? d.mappe : [];
  mappe.forEach((m, i) => {
    if (!m || !gefunden || !gefunden.has(m.id) || m.markierungGeerbt === true || !_istMarkiertesOriginal(mappe[i - 1])) return;
    m.sensibel = true;
    m.markierungGeerbt = true;
    for (const doc of (Array.isArray(d.dokumente) ? d.dokumente : [])) {
      if (doc && doc.quelle === 'migration' && doc.mappeRef && doc.mappeRef.ref === m.id) doc.sensibel = true;
    }
  });
}
/* Beide Datei-Wege (Automatisch erkennen, Knopf eines Formats) rufen hier, bevor eine PDF abgelegt wird. Rückgabe: null, wenn der Weg
   endet (keine Datenfassung: Ablegen wie bisher), sonst { text, rohBytes, nachEinlesen } — der Weg läuft mit dem Anhang weiter, und
   `nachEinlesen` legt die PDF ab, sobald die Daten eingelesen sind. Für eine Datei, die keine PDF ist, gibt sie die Eingabe unverändert zurück. */
async function _pdfEinlesenOderAblegen(datei, text, rohBytes, ziel, schliessen) {
  const pdf = await _pdfEingangAufloesen(rohBytes, ziel);
  if (!pdf) return { text, rohBytes, nachEinlesen: null, ohneDaten: null };
  if (!pdf.treffer) { _pdfAblegenAnbieten(datei, rohBytes, ziel && ziel.sektorId, schliessen); return null; }
  if (pdf.weitere > 0) ui.toast(STRINGS.importPdfWeitereAnhaenge, 'info');
  const bereich = (ziel && ziel.sektorId) || ((ziel && ziel.formatId && importFormatFuerId(ziel.formatId)) || {}).sektor || null;
  // `ohneDaten`: der Anhang wurde erkannt, aber abgewiesen oder brachte nichts (beschädigt, Signatur falsch, keine Angaben). Ins Depot gelangt
  // nichts; die PDF bleibt der Person wie ohne Datenfassung: der Ablage-Dialog mit dem Satz, neben der Meldung, warum nichts eingelesen wurde.
  return { text: pdf.treffer.text, rohBytes: pdf.treffer.bytes,
    nachEinlesen: Object.assign((plan) => _pdfNachEinlesenAblegen(datei, rohBytes, bereich, pdf.treffer.bytes, plan), { hinweis: STRINGS.importPdfWirdAbgelegt }),
    ohneDaten: () => _pdfAblegenAnbieten(datei, rohBytes, bereich, () => {}) };
}
// Endet die Vorschau ohne Übernahme (ungültig, ohne Angaben, nichts Neues), meldet sie es dem Plan.
function _planOhneUebernahmeMelden(plan) {
  if (plan && typeof plan._ohneUebernahme === 'function') plan._ohneUebernahme();
}
/* QR-EINGANG (30.11.2026, Lücke „rein und raus“): Ein Daten-QR, den Vivodepot druckt (anlassQrTeile → qrTeilePacken, Serie VDQR|), wird
   hier gelesen. Die Teile setzt qrTeileZusammensetzen zusammen, in beliebiger Reihenfolge; ein fehlender Teil wird benannt, nicht stumm
   ein Rest gelesen. Ein QR ohne Serie wird als ganzer Text genommen. Fertig ist ein Fund nur, wenn die Einlesestelle sein Format
   erkennt (importFormatErkennen); sonst liest die Kamera weiter und sagt „kein Daten-QR“, statt zu stoppen. Ohne Kamera prüfbar. */
async function einlesenKameraFund(gesammelt, roh, sektorId) {
  const t = String(roh == null ? '' : roh).trim();
  if (!t) return { fertig: false, text: null, gesammelt, grund: null };
  const erkannt = (text) => !!importFormatErkennen(_importEingabeAufteilen(text).text, sektorId);
  if (!t.startsWith('VDQR|')) {
    return erkannt(t) ? { fertig: true, text: t, gesammelt, grund: null } : { fertig: false, text: null, gesammelt, grund: 'kein-datensatz' };
  }
  const neu = gesammelt.indexOf(t) < 0 ? gesammelt.concat([t]) : gesammelt;
  const z = qrTeileZusammensetzen(neu);
  if (z.fertig && erkannt(z.text)) return { fertig: true, text: z.text, gesammelt: neu, grund: null };
  if (z.fertig) return { fertig: false, text: null, gesammelt: [], grund: 'kein-datensatz' };
  if (z.grund === 'fremde-gruppe' || z.grund === 'kein-rahmen' || z.grund === 'index') return { fertig: false, text: null, gesammelt: [t], grund: 'kein-datensatz' };
  const gesamt = (_qrRahmenParsen(t) || {}).gesamt || 0;
  return { fertig: false, text: null, gesammelt: neu, grund: 'unvollstaendig', empfangen: gesamt - (z.fehlend || []).length, gesamt };
}
/* Der vollständige Fund geht als Datei in die EINE Einlesestelle (importAutoDatei): dieselbe Größengrenze, dieselbe Erkennung, dieselbe
   Prüfung (importPlanGeprueft) und dieselbe Vorschau mit Bestätigung. Am Einlesen vorbei wird nichts geschrieben. */
function einlesenKameraDatei(text) {
  return new File([String(text)], STRINGS.einlesenKameraDateiname, { type: 'application/json' });
}
function einlesenKameraArt(sektorId) {
  return {
    praefix: 'einlesen',
    kennung: { start: 'id="einlesen-kamera-start"', video: 'id="einlesen-kamera-video"', meldung: 'id="einlesen-kamera-meldung"' },   // feste Kennungen, s. KAMERA_ANFRAGE
    fund: (gesammelt, roh) => einlesenKameraFund(gesammelt, roh, sektorId),
    schliessen: () => {},   // flowImportAuto setzt hier die Schließfunktion seines Dialogs ein (Rückgabe von ui.modal)
    fertig(text) { return importAutoDatei(einlesenKameraDatei(text), sektorId, this.schliessen); },
    texte: () => ({ sucht: STRINGS.einlesenKameraSucht, keinTreffer: STRINGS.einlesenKameraKeinDatensatz }),
  };
}
function flowImportAuto(sektorId) {
  if (imVorfuehrung()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Übergang
  const kamera = einlesenKameraArt(sektorId);
  kamera.schliessen = ui.modal({
    titel: STRINGS.einlesenAutoTitel,
    koerperHTML:
      textElement('p', 'class="einst-hint"', STRINGS.einlesenAutoHinweis) +
      '<label for="i-datei-auto">' + escapeHTML(STRINGS.importDateiLabel) + '</label>' +
      '<input id="i-datei-auto" type="file">' +
      anfrageKameraHTML(kamera),
    primaerLabel: STRINGS.importDateiWeiter,
    onPrimaer: async (schliessen) => {
      anfrageKameraStoppen();
      const datei = document.getElementById('i-datei-auto').files[0];
      if (!datei) return;
      await importAutoDatei(datei, sektorId, schliessen);
    },
  });
  _anfrageKameraVerdrahten(kamera);
}
/* Eine gewählte oder abgelegte Datei am Inhalt erkennen und in die Vorschau führen (Umbau U-6, 16.11.2026: derselbe Weg für den Dialog
   „Automatisch erkennen“ und die Ablagefläche der Seite „Einlesen“). `schliessen` schließt den Dialog, aus dem die Datei kam; die Seite gibt
   eine leere Funktion. Gelesen wird ins geöffnete Depot, wie jeder Einlese-Weg. */
/* Die EINE Lesestelle beider Kern-Einlesewege (importAutoDatei, flowImportDatei): erst die Größe, dann die Bytes. Eine gewählte Datei
   ist fremde Eingabe; über EINGANG_DATEI_MAX_BYTES (dieselbe Grenze wie in der Lese-App, eine Quelle) wird sie nicht gelesen, sonst hielte
   der Speicher sie ganz und der Tab mit ungespeicherten Angaben könnte enden (Befund EINLESEN-OHNE-GROESSENGRENZE, 27.11.2026).
   Probe: tests/einlesen-stoerfall.test.js. Rückgabe { text, rohBytes } oder null nach einer Meldung. */
async function _einlesenDateiLesen(datei) {
  if (!datei || !(datei.size <= EINGANG_DATEI_MAX_BYTES)) { ui.toast(STRINGS.importDateiZuGross, 'fehler'); return null; }
  try {
    const buf = await datei.arrayBuffer();
    return { rohBytes: new Uint8Array(buf), text: new TextDecoder().decode(buf) };
  } catch (e) { ui.toast(STRINGS.importUngueltig, 'fehler'); return null; }
}
/* U2-ADR-530: der Weg einer Messreihe (Export eines Geräts oder einer App) an der Einlesestelle. Er kommt VOR der Größengrenze der
   Einlesestelle, denn ein solcher Export ist oft viel größer als ein Dokument; gelesen wird im Strom (messreiheLesen), ins Depot kommen
   nur Tages- und Einzelwerte im Register messwerte (messwerteAufnehmen). Ob eine Datei eine Messreihe ist, sagt allein ein Format-Modul
   mit `messreihe` (messreiheKanaele); die Lesestelle kennt kein Gerät und keine App. Ohne passendes Modul gibt sie false zurück, und die
   Datei geht unverändert den bisherigen Weg. Probe: tests/geraete-import-messreihe.test.js [Lesestelle]. */
const MESSREIHE_DATEI_MAX_BYTES = 1024 * 1024 * 1024;
const _MESSREIHE_NICHT_UNSER = new Set(['kein-zip', 'messreihe-eintrag-fehlt', 'messreihe-nicht-erkannt']);
async function _einlesenStromWeg(datei, schliessen) {
  if (!datei || typeof datei.slice !== 'function' || !(datei.size <= MESSREIHE_DATEI_MAX_BYTES)) return false;
  let kanaele = [];
  try { kanaele = messreiheKanaele(); } catch (e) { return false; }
  if (!kanaele.length) return false;
  let kopf;
  try { kopf = new Uint8Array(await datei.slice(0, 4).arrayBuffer()); } catch (e) { return false; }
  const istZip = kopf.length === 4 && kopf[0] === 0x50 && kopf[1] === 0x4b && kopf[2] === 0x03 && kopf[3] === 0x04;
  // Ein Behälter-Modul nur für ein ZIP; ein Modul ohne Behälter nur, wenn es die Datei an ihrer Wurzel erkennen kann.
  const passend = kanaele.filter((k) => (_eigenerWert(STROM_LESER, k.leser) || {}).behaelter ? istZip : (!istZip && k.erkennen.length > 0));
  if (!passend.length) return false;
  let bytes;
  try { bytes = new Uint8Array(await datei.arrayBuffer()); } catch (e) { return false; }
  const quelle = { name: String(datei.name || '') };
  // Der SHA-256 der Datei: die Spur eines ersetzten Tageswerts nennt, aus welcher Datei der frühere Stand kam.
  try { quelle.sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map((b) => b.toString(16).padStart(2, '0')).join(''); } catch (e) { /* ohne SHA bleibt der Name */ }
  const herkunft = { importiert: new Date().toISOString(), datei: quelle };
  for (const kanal of passend) {
    let r;
    try { r = await messreiheLesen(kanal, bytes, herkunft); } catch (e) { r = { grund: 'messreihe-fehler' }; }
    if (r.grund && _MESSREIHE_NICHT_UNSER.has(r.grund)) continue;
    schliessen();
    if (r.grund) { ui.toast(STRINGS.messreiheFehler, 'fehler'); return true; }
    // Der Abdruck der Datei steht in der Herkunft jedes Werts; die Werte teilen sich dasselbe Objekt `quelle`.
    try {
      quelle.sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) { /* ohne Abdruck bleibt der Name */ }
    _messreiheVorschau(kanal, r, datei);
    return true;
  }
  return false;
}
// Die Vorschau einer gelesenen Messreihe: Umfang, Zeitraum, Datei, nicht zugeordnete Arten; erst „Übernehmen“ schreibt ins Depot.
function _messreiheVorschau(kanal, r, datei) {
  const n = r.eintraege.length;
  if (!n) { ui.toast(STRINGS.messreiheLeer, 'fehler'); return; }
  let von = null, bis = null;
  for (const e of r.eintraege) {
    const b = Date.parse(e.beginn), z = Date.parse(e.ende || e.beginn);
    if (von == null || b < Date.parse(von)) von = e.beginn;
    if (bis == null || z > Date.parse(bis)) bis = e.ende || e.beginn;
  }
  const zeilen = [
    STRINGS.messreiheUmfang.replace('{anzahl}', String(n)).replace('{einzel}', String(r.rohwerte)),
    STRINGS.messreiheZeitraum.replace('{von}', datumKurz(von)).replace('{bis}', datumKurz(bis)),
    STRINGS.messreiheDatei.replace('{datei}', () => String(datei.name || '')).replace('{umfang}', groesseLesbar(datei.size)),
  ];
  if (r.unbekannt.length) zeilen.push(STRINGS.messreiheUnbekannt.replace('{arten}', listed(r.unbekannt.slice(0, 5).map(([art, anzahl]) => art + ' (' + anzahl + ')'))));
  ui.modal({
    titel: STRINGS.messreiheTitel.replace('{quelle}', String(kanal.label || '')),
    koerperHTML: zeilen.map((z) => textElement('p', '', z)).join('') + textElement('p', 'class="einst-hint"', STRINGS.messreiheHinweis),
    primaerLabel: STRINGS.messreiheUebernehmen,
    onPrimaer: (schliessen) => {
      const a = messwerteAufnehmen(r.eintraege);
      if (a.grund) { ui.toast(STRINGS.messreiheZuViele, 'fehler'); return; }
      schliessen();
      if (a.neu || a.ersetzt) markiereUngespeichert(a.neu + a.ersetzt);
      stillGesichertMelden(STRINGS.messreiheAufgenommen.replace('{neu}', String(a.neu)).replace('{schonDa}', String(a.schonDa)));
      if (typeof renderContent === 'function') renderContent();
    },
  });
}
async function importAutoDatei(datei, sektorId, schliessen, opt) {
  // U2-ADR-233: EINMAL die rohen Bytes lesen (arrayBuffer), `text` daraus ableiten — dasselbe
  // Decoder-Standardverhalten wie das bisherige datei.text() (führendes BOM wird für die
  // ERKENNUNG weiterhin entfernt, unverändert). Die rohen Bytes bleiben zusätzlich erhalten,
  // für die maßgebliche Ablage weiter unten (nur dort, nicht für Erkennung/Parsen).
  if (await _einlesenStromWeg(datei, schliessen)) return;   // U2-ADR-530: eine Messreihe nach Format-Modul, vor der Größengrenze
  const gelesen = await _einlesenDateiLesen(datei);
  if (!gelesen) return;
  let { text, rohBytes } = gelesen;
  // Einlesen aus PDF: die Datenfassung zuerst; ohne sie das Ablegen wie bisher (Befund UX-DOKUMENT-ABLEGEN, in _pdfEinlesenOderAblegen).
  const eingang = await _pdfEinlesenOderAblegen(datei, text, rohBytes, { sektorId }, schliessen);
  if (!eingang) return;
  text = eingang.text; rohBytes = eingang.rohBytes;
  const teil = _importEingabeAufteilen(text);   // 1B: 2b-Bundle aufteilen (sonst unverändert)
  const fid = importFormatErkennen(teil.text, sektorId);
  if (!fid) {
    // U-3b: auf der Seite Einlesen bleibt eine nicht erkannte Datei im Posteingang liegen, statt verloren zu gehen.
    if (opt && opt.posteingang) {
      try { await _posteingangAusDatei(datei, rohBytes); } catch (e) { _posteingangFehlerZeigen(e); return; }
      schliessen();
      markiereUngespeichert(1);
      _posteingangHinweisZeigen(STRINGS.posteingangNichtErkannt);
      if (typeof renderContent === 'function') renderContent();
      return;
    }
    ui.toast(STRINGS.importNichtErkannt, 'fehler');
    return;
  }
  const _defA = importFormatFuerId(fid);   // U2-ADR-045: autoritatives Dokument → Ablage-Zweig (keine Feld-Vorschau)
  // U2-ADR-233: rohe Bytes NUR weiterreichen, wenn `teil.text` noch die unveränderte Datei ist —
  // beim 2b-Bundle-Sonderfall (Extraktion) sind die vollen Datei-Bytes nicht mehr „das Original".
  if (await _einlesenUeberEintrag(_defA, fid, teil, rohBytes, eingang, schliessen)) return;   // ein Eintrag mit eigenem Einlese-Weg (Ablage, Abgleich)
  let plan;
  // Ebene 3a: signierte Anbieter-Zertifikate werden hier kryptografisch geprüft (importPlanGeprueft);
  // unsignierte Formate laufen unverändert durch. Claims kommen nie ungeprüft herein.
  try { plan = await importPlanGeprueft(fid, teil.text, teil.opts); } catch (e) { ui.toast(importPlanAbweisungText({ ungueltig: true, formatId: fid }), 'fehler'); if (eingang.ohneDaten) { schliessen(); eingang.ohneDaten(); } return; }
  schliessen();
  if (plan) plan.dateiname = (datei && datei.name) || '';
  if (plan && opt && typeof opt.nachUebernahme === 'function') plan._nachUebernahme = opt.nachUebernahme;
  _pdfAnPlanHaengen(plan, eingang);
  flowImportVorschau(plan);
}
// Einlesen aus PDF: die PDF liegt nach der Übernahme bei den Dokumenten; endet die Vorschau ohne Übernahme, wird sie zum Ablegen angeboten.
function _pdfAnPlanHaengen(plan, eingang) {
  if (!eingang) return;
  if (!plan) { if (eingang.ohneDaten) setTimeout(eingang.ohneDaten, 0); return; }   // nach der Meldung der Vorschau
  _nachUebernahmeAnhaengen(plan, eingang.nachEinlesen);   // der Schritt bekommt den Plan: aus ihm folgt, ob die PDF sensible Angaben trägt
  if (eingang.ohneDaten) plan._ohneUebernahme = eingang.ohneDaten;
}
function _nachAutoritativ(id, eingang) {
  if (id) { if (eingang.nachEinlesen) eingang.nachEinlesen(); } else if (eingang.ohneDaten) eingang.ohneDaten();
}
/* ERKENNER-REGISTRY AN DER EINEN EINLESESTELLE (30.11.2026, Auftrag „Einbettung Leseseite“). Jedes Format, das eine Datei oder ein in eine PDF
   eingebetteter Anhang tragen kann, ist EIN Eintrag der Format-Registry (formatListe('import'), alleImportFormate): `erkennen(text)` am Inhalt, dazu
   entweder `parse(text)` → Plan (Feld-Umkehrung mit Vorschau) oder `einlesen(kontext)`, wenn das Format seinen Weg selbst geht (Ablage als
   Original oder Nachweis, Abgleich mit dem geöffneten Depot). Die Einlesestelle (importAutoDatei, flowImportDatei, der PDF-Eingang über
   importFormatErkennen) kennt kein einzelnes Format: ein neues Format ist ein neuer Eintrag, ohne Eingriff hier.
   Mit `einlesenWenn(text)` nimmt ein Eintrag den eigenen Weg nur für einen Teil seiner Dateien (der Datensatz: nur ein Dokument).
   kontext = { formatId, text, rohBytes, opts, nachEinlesen, ohneDaten }: `rohBytes` nur, wenn `text` noch die unveränderte Datei ist
   (U2-ADR-233); `nachEinlesen` ruft der Eintrag, wenn Daten angekommen sind (die PDF wird dann abgelegt), `ohneDaten`, wenn nichts ankam.
   Probe: tests/einlesen-erkenner-registry.test.js. */
async function _einlesenUeberEintrag(def, formatId, teil, rohBytes, eingang, schliessen) {
  if (!def || typeof def.einlesen !== 'function') return false;
  // `einlesenWenn(text)`: ein Eintrag, der nur für einen Teil seiner Dateien einen eigenen Weg geht; für die übrigen die Feld-Vorschau.
  if (typeof def.einlesenWenn === 'function') { let ja = false; try { ja = !!def.einlesenWenn(teil.text); } catch (e) { ja = false; } if (!ja) return false; }
  schliessen();
  const e = eingang || {};
  await def.einlesen({ formatId, text: teil.text, rohBytes: teil.unveraendert ? rohBytes : null, opts: teil.opts,
    nachEinlesen: e.nachEinlesen || null, ohneDaten: e.ohneDaten || null });
  return true;
}
// Einlese-Wege der Einträge, die nicht über die Feld-Vorschau gehen. Ein autoritatives Dokument (U2-ADR-045) wird verbatim abgelegt.
function _einlesenAutoritativ(k) { _nachAutoritativ(flowImportAutoritativ(k.formatId, k.text, k.rohBytes), k); }
// Eine XPersonenstand-Nachricht wird mit dem geöffneten Depot abgeglichen, ohne Frage nach der Person.
/* The answers of a file to questions of the depot, read by the format file: { answers: [{ id, text, answer }], date }. null when the product does not
   carry the format. An answer without an id (older sheets) is found by the text of its question. */
function _questionAnswers(text) {
  const read = FORMAT_FUNCTIONS.internal['question-answers.read'];
  return read ? read(String(text == null ? '' : text)) : null;
}
// Sortiert die Antworten gegen das Depot: neu, gleich, konflikt (beantwortet, anders), unbekannt (keine Frage mit dieser id).
function fragenAntwortenAbgleich(text) {
  const { answers, date } = _questionAnswers(text) || { answers: [], date: '' };
  const am = _FRAGE_DATUM.test(date) ? date : heuteLokal();
  const fragen = data ? _fragenRegister() : [];
  const aus = { am, neu: [], gleich: [], konflikt: [], unbekannt: [] };
  for (const a of answers.map((x) => ({ id: x.id, text: x.text, antwort: x.answer }))) {
    const passend = a.id ? fragen.filter((x) => x && typeof x.id === 'string' && x.id.toLowerCase() === a.id)
      : (a.text ? fragen.filter((x) => x && typeof x.frage === 'string' && x.frage.trim() === a.text) : []);
    const f = passend.length === 1 ? passend[0] : null;
    if (!f) { aus.unbekannt.push(a); continue; }
    const bisher = typeof f.antwort === 'string' ? f.antwort.trim() : '';
    if (!bisher) aus.neu.push({ ...a, frage: f.frage, f });
    else if (bisher === a.antwort) aus.gleich.push({ ...a, frage: f.frage });
    else aus.konflikt.push({ ...a, frage: f.frage, bisher });
  }
  return aus;
}
function _einlesenFragenAntworten(k) {
  const ab = fragenAntwortenAbgleich(k.text);
  const satz = (s, w) => String(s).replace(/\{(frage|antwort|bisher|n)\}/g, (_, x) => String(w[x] == null ? '' : w[x]));
  const liste = (titel, zeilen) => zeilen.length ? textElement('h4', '', titel) + '<ul>' + zeilen.map((z) => '<li>' + escapeHTML(z) + '</li>').join('') + '</ul>' : '';
  const koerper = liste(STRINGS.importFragenNeuTitel, ab.neu.map((a) => satz(STRINGS.importFragenZeile, a)))
    + liste(STRINGS.importFragenKonfliktTitel, ab.konflikt.map((a) => satz(STRINGS.importFragenKonfliktZeile, a)))
    + liste(STRINGS.importFragenUnbekanntTitel, ab.unbekannt.map((a) => satz(STRINGS.importFragenUnbekanntZeile, a)))
    + (ab.gleich.length ? textElement('p', '', satz(nachZahl(ab.gleich.length, STRINGS.importFragenGleichEinzahl, STRINGS.importFragenGleich), { n: ab.gleich.length })) : '');
  if (!ab.neu.length) {
    ui.modal({ titel: STRINGS.importFragenTitel, koerperHTML: textElement('p', '', STRINGS.importFragenNichtsNeu) + koerper,
      primaerLabel: STRINGS.btnSchliessen, ohneAbbrechen: true, onPrimaer: (schliessen) => { schliessen(); if (k.ohneDaten) k.ohneDaten(); } });
    return;
  }
  ui.modal({ titel: STRINGS.importFragenTitel, koerperHTML: koerper, primaerLabel: STRINGS.dokumentUebernehmen,
    onAbbrechen: () => { if (k.ohneDaten) k.ohneDaten(); },
    onPrimaer: (schliessen) => {
      let n = 0;
      for (const a of ab.neu) {
        try { frageBeantworten(a.f.id, { antwort: a.antwort, antwortVon: a.f.an, antwortAm: ab.am }); n++; } catch (e) { /* die Frage bleibt offen */ }
      }
      schliessen();
      if (typeof renderContent === 'function') renderContent();
      if (k.nachEinlesen) k.nachEinlesen();
      stillGesichertMelden(satz(STRINGS.importFragenFertig, { n }), 'ok');
    } });
}
function _importPersonDetails(k) { flowPersonImport(k.formatId, k.text, k.nachEinlesen, k.ohneDaten); }
/* EIGENE AUSGABEN ZURÜCK (30.11.2026, Einbettung Leseseite). Was Vivodepot selbst in eine PDF einbettet, liest es wieder ein: die
   signierte Antwort an eine Stelle (`vivodepot-antwort+jwt`), der Widerruf einer Herausgabe (DPV-JSON-LD) und die Bedingung einer
   Vereinbarung (`bedingung.json`). Je Format ein Eintrag der Format-Registry; abgelegt wird die Datei unverändert in der Mappe als
   eigenes Dokument (`erzeugtVonVivodepot`), keine Feldumkehr. Die Antwort wird nur abgelegt, wenn ihre Signatur mit dem Schlüssel
   prüft, den das offene Depot für diese Stelle selbst ableitet (eigeneAntwortPruefen); der Schlüssel im Kopf zählt dafür nicht.
   Probe: tests/einlesen-eigene-ausgaben.test.js. */
async function eigeneAntwortPruefen(jws, ziel) {
  const nein = (grund) => ({ eigen: false, grund, nutzlast: null, aud: null });
  const text = typeof jws === 'string' ? jws.trim() : '';
  const teile = text.split('.');
  if (teile.length !== 3) return nein('form');
  let kopf, n;
  try { kopf = JSON.parse(_jwsB64uToString(teile[0])); } catch (e) { return nein('kopf'); }
  if (!kopf || typeof kopf !== 'object' || typeof kopf.typ !== 'string' || kopf.typ.toLowerCase() !== ANTWORT_JWS_TYP_SCHREIBEN) return nein('typ');
  if (kopf.crit !== undefined) return nein('crit');
  try { n = JSON.parse(_jwsB64uToString(teile[1])); } catch (e) { return nein('nutzlast'); }
  if (!n || typeof n !== 'object' || Array.isArray(n) || !stellenKennungTeile(n.aud)) return nein('aud');
  if (!(await ed25519Verfuegbar())) return nein('ohne-ed25519');
  // Unsigniert: Teil der Ableitung ist der Abdruck der Anfrage (antwortSignieren); er steht in der Nutzlast und ist mitsigniert.
  let zusatz;
  if (n.aud.startsWith('unsigniert:')) {
    try { zusatz = _jwsB64uToBytes(String(n.anfrageAbdruck)); } catch (e) { return nein('abdruck'); }
    if (zusatz.length !== 32) return nein('abdruck');
  }
  let s;
  try { s = await antwortSchluesselJeStelle(n.aud, ziel, undefined, zusatz); } catch (e) { return nein('schluessel'); }
  if (kopf.kid !== s.kid) return nein('fremd');
  let r;
  try { r = await _verifyJWS(text, await _jwsImportVerifyKey(s.jwk)); } catch (e) { return nein('signatur'); }
  if (!r || !r.gueltig) return nein('signatur');
  return { eigen: true, grund: null, nutzlast: r.nutzlast, aud: n.aud };
}
function _istEigeneAntwortJws(t) {
  const teile = String(t == null ? '' : t).trim().split('.');
  if (teile.length !== 3 || !teile.every((x) => /^[A-Za-z0-9_-]+$/.test(x))) return false;
  try { const k = JSON.parse(_jwsB64uToString(teile[0])); return !!k && typeof k.typ === 'string' && k.typ.toLowerCase() === ANTWORT_JWS_TYP_SCHREIBEN; }
  catch (e) { return false; }
}
// Ein eigener Widerruf in dem Format, das das Modul nennt (Zeile widerruf): { recipient }, sonst null.
function _eigenerWiderrufLesen(t) {
  const row = formatAngaben('widerruf'), read = _eigenerWert(FORMAT_CALLS, row.format + '.read');
  return read ? read(t, row.leitfaden) : null;
}
function _vereinbarungBedingungLesen(t) {
  const o = vereinbarungAusText(t);
  const own = importFormatWithRole('agreement-condition');
  return (o && own && o.art === own.id && typeof o.agreementId === 'string') ? o : null;
}
function _eigeneAusgabeMelden(text, art) { if (typeof ui !== 'undefined' && ui && ui.toast) ui.toast(text, art); }
function _eigeneAusgabeAblegen(k, titel, mime, endung) {
  const dataUrl = _textZuDataUrl(k.text, mime);
  let id = null, zuGross = false;
  try {
    id = mappeEintragHinzufuegen({ beschriftung: titel, mime, groesse: dataUrlGroesse(dataUrl), inhalt: dataUrl, erzeugtVonVivodepot: true,
      dateiname: String(titel).replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') + endung, importDatum: heuteLokal() });
  } catch (e) { id = null; zuGross = !!(e && e.vdDepotZuGross); }
  if (!id) {
    _eigeneAusgabeMelden(importAnzeigeText(importAnzeigeModell('autoritatives-dokument', zuGross ? { ok: false, grund: 'depot-zu-gross' } : null)), 'fehler');
    if (k.ohneDaten) k.ohneDaten();
    return null;
  }
  stillGesichertMelden(String(STRINGS.importEigeneAusgabeFertig).replace('{art}', () => titel), 'ok');
  if (k.nachEinlesen) k.nachEinlesen();
  return id;
}
async function _einlesenEigeneAntwort(k) {
  const p = await eigeneAntwortPruefen(k.text);
  if (!p.eigen) { _eigeneAusgabeMelden(STRINGS.importEigeneAntwortNichtEigen, 'fehler'); if (k.ohneDaten) k.ohneDaten(); return null; }
  const st = stellenKennungTeile(p.aud);
  return _eigeneAusgabeAblegen(k, String(STRINGS.antwortPdfTitel).replace('{von}', () => st.kennung), 'application/jose', '.jws');
}
// Der Titel ist die Bezeichnung des Eintrags (die Art des Dokuments), beim Widerruf mit der Stelle, an die er ging.
function _eigeneAusgabeArt(k) { const def = importFormatFuerId(k.formatId); return def ? String(def.label) : ''; }
function _einlesenEigenerWiderruf(k) {
  const o = _eigenerWiderrufLesen(k.text), an = (o && o.recipient) || '', row = formatAngaben('widerruf');
  return _eigeneAusgabeAblegen(k, _eigeneAusgabeArt(k) + (an ? ' – ' + an : ''), row.mime, row.ending);
}
function _einlesenVereinbarungBedingung(k) {
  return _eigeneAusgabeAblegen(k, _eigeneAusgabeArt(k), 'application/json', '.json');
}
// Hängt einen weiteren Schritt an `plan._nachUebernahme` an (Posteingang und PDF-Ablage können beide da sein).
function _nachUebernahmeAnhaengen(plan, schritt) {
  if (!plan || typeof schritt !== 'function') return;
  const vorher = plan._nachUebernahme;
  plan._nachUebernahme = typeof vorher === 'function' ? () => { vorher(); schritt(plan); } : () => schritt(plan);
  if (schritt.hinweis) plan._zusatzHinweis = schritt.hinweis;   // die Vorschau sagt, was nach dem Übernehmen zusätzlich geschieht
}
/* IMPORT OF DETAILS ABOUT A PERSON, depots are self-contained (13.11.2026, U2-ADR-129 addendum 2026-12-23). A file about one person goes only
   into the OPEN depot. Whose file it is, is neither asked nor guessed: name and date of birth in the file are compared with the identity of
   the open depot (without upper and lower case).
     same   → the details go into the identity; the preview names the person.
     other  → the preview says that the file names somebody else. Ways: keep it as a document (file in the folder, entry in the list, both with
              provenance), or change into the depot of that person if there is one; there the person imports again.
     open   → the depot has no name yet: the preview shows the name in the file, the person chooses document or own details.
   Which formats these are, which fields hold the name, the file name and all sentences come from the format module (`personImport` in
   `format-angaben`): `own` and `other` are the two formats of the same file. Without that line the file is refused.
   Held by the probe for the import of a birth certificate and the class probe "only into the open depot". */
function personImportOf(formatId) {
  return Object.values(formatZuordnung('format-angaben')).map((line) => line && line.personImport).find((s) => s && (s.own === formatId || s.other === formatId)) || null;
}
/* Genitiv des Vornamens für den Platzhalter {vornameGen} („Mias Depot“, „Lina Marie’s depot“), nach der Regel `namensgenitiv` der aktiven
   Sprache. Es gilt das längste passende Wortende aus `nach`, sonst `endung`. Eine Sprache ohne Regel bekommt den Namen, wie er ist. */
function _genitiveOfName(v) {
  const n = String(v == null ? '' : v).trim();
  let regel = null;
  try { regel = textsatzRegeln().namensgenitiv; } catch (_) { regel = null; }
  if (!n || !regel) return n;
  const klein = n.toLowerCase();
  const ende = Object.keys(regel.nach || {}).filter((e) => klein.endsWith(e)).sort((a, b) => b.length - a.length)[0];
  return n + (ende === undefined ? regel.endung : regel.nach[ende]);
}
function _nameFolded(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase(); }
// What the file says about the person, read by the format module: { given, family, birth, source, name }; null if it is not such a file.
function _personImportData(spec, text) {
  const f = spec ? importFormatFuerId(spec.own) : null, r = f ? f.parse(text) : null;
  if (!r || !r.angaben) return null;
  const { given, family } = r.angaben;
  return { ...r.angaben, source: r.quelle, name: composeName({ first: given, last: family }) };
}
function _personImportText(spec, name, p) {
  const first = String(p.given || '').trim();
  return String(STRINGS[spec.texts[name]]).replaceAll('{name}', () => p.name).replaceAll('{vornameGen}', () => _genitiveOfName(first)).replaceAll('{vorname}', () => first);
}
function personImportModel(formatId, text) {
  const spec = personImportOf(formatId), p = _personImportData(spec, text);
  if (!p) return { ungueltig: true, plan: importPlan(spec ? spec.own : formatId, text) };
  const area = bereichMitRolle('ankerNameFelder');
  const own = (f) => { const v = feldRohwert(area, f); return typeof v === 'string' ? v : ''; };
  const given = own(spec.nameFields.given), family = spec.nameFields.family.map(own).filter(Boolean), birth = own(spec.nameFields.birth);
  let kind = 'open';
  if (given || family.length) {
    const sameName = _nameFolded(given) === _nameFolded(p.given) && family.some((n) => _nameFolded(n) === _nameFolded(p.family));
    kind = sameName && (!birth || !p.birth || birth === p.birth) ? 'same' : 'other';
  }
  const depot = kind === 'other' ? _managedDepotOf(p.name) : null, say = (name) => _personImportText(spec, name, p);
  return {
    kind, name: p.name, depotUUID: depot ? depot.depotUUID : null,
    ways: kind === 'same' ? [] : kind === 'open' ? ['document', 'mine'] : depot ? ['document', 'depot'] : ['document'],
    // The sentence about the depot of the person stands only when one is managed (finding EINLESEN-HINWEIS-NENNT-DEPOT-DAS-ES-NICHT-GIBT).
    hint: kind === 'other' && depot ? textFolge(say('other'), say('otherDepot')) : say(kind),
    formatId: kind === 'same' ? spec.own : spec.other,
    labels: { document: say('asDocument'), mine: say('asMine'), depot: say('inDepot') }, afterChange: say('inDepotNext'),
  };
}
// A depot that the open person manages for the named person (only read, never written).
function _managedDepotOf(name) {
  const n = _nameFolded(name);
  const list = (typeof ankerDaten === 'function' && ankerDaten() && Array.isArray(ankerDaten().verwalteteDepots)) ? ankerDaten().verwalteteDepots : [];
  return (n && list.find((e) => e && _nameFolded(e.inhaberin || e.bezeichnung) === n)) || null;
}
// As a document: the unchanged file into the folder (original, with its issuer) and the entry into the list, both in the open depot. An entry for
// the same person is completed (importAnwenden, _gleichesKind).
function personImportAsDocument(formatId, text) {
  const spec = personImportOf(formatId), p = _personImportData(spec, text);
  if (!p) return null;
  const plan = importPlan(spec.other, text);
  if (!plan || plan.ungueltig) return null;
  const ergebnis = importAnwenden(plan);
  const { mime, ending } = spec.document, dataUrl = _textZuDataUrl(String(text), mime), title = _personImportText(spec, 'documentName', p);
  const mappeId = mappeEintragHinzufuegen({
    beschriftung: title,
    bereich: bereichMitRolle('schutzbefohleneListe'),
    dateiname: title.replace(/[^\p{L}\p{N}]+/gu, '_') + ending,
    mime, groesse: dataUrlGroesse(dataUrl), inhalt: dataUrl,
    autoritativ: true, aussteller: p.source || '', importDatum: heuteLokal(),
  });
  return { ergebnis, mappeId };
}
// The way "import in the depot of the person": only the change. Nothing is written here; in the other depot the person imports again.
function _personImportChangeDepot(depotUUID, message) {
  flowSubKontextBetreten(depotUUID);
  if (typeof ui !== 'undefined' && ui.toast) ui.toast(message, 'info');
}
// `afterImport` (import from a PDF) keeps the PDF as soon as something was taken, on every way that writes; `withoutData` offers to keep it
// when the file is refused.
function flowPersonImport(formatId, text, afterImport, withoutData) {
  const m = personImportModel(formatId, text);
  if (m.ungueltig) { ui.toast(importPlanAbweisungText(m.plan), 'fehler'); if (typeof withoutData === 'function') withoutData(); return; }
  const plan = importPlan(m.formatId, text);
  _nachUebernahmeAnhaengen(plan, afterImport);
  if (m.kind === 'same') { flowImportVorschau(plan, { hinweis: m.hint }); return; }
  const opt = { hinweis: m.hint, primaerLabel: m.labels.document, uebernehmen: () => personImportAsDocument(formatId, text) };
  if (m.ways.includes('depot')) opt.zweitAktion = { label: m.labels.depot, handler: (close) => { close(); _personImportChangeDepot(m.depotUUID, m.afterChange); } };
  if (m.ways.includes('mine')) opt.zweitAktion = { label: m.labels.mine, handler: (close) => { close(); const own = importPlan(personImportOf(formatId).own, text); _nachUebernahmeAnhaengen(own, afterImport); flowImportVorschau(own); } };
  flowImportVorschau(plan, opt);
}
// Datei wählen → Text lesen → Plan bauen → Vorschau.
function flowImportDatei(formatId) {
  if (imVorfuehrung()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Übergang
  const def = importFormatFuerId(formatId);
  if (!def) return;
  ui.modal({
    titel: def.label,
    koerperHTML:
      (def.autoritativDoc && ybGesundheitStandard(def) ? '<p>' + ybZeichenFuerQuelle('upload', def) + '</p>' : '') +   // Yellow Button Upload (Nachtrag U2-ADR-400)
      '<label for="i-datei">' + escapeHTML(STRINGS.importDateiLabel) + '</label>' +
      '<input id="i-datei" type="file"' + (def.akzeptiert ? ' accept="' + escapeHTML(def.akzeptiert) + '"' : '') + '>',   // B1/iOS: accept nur bei nicht-leerem Filter (leer = .vivodepot/Voll-Depot, nicht ausgrauen)
    primaerLabel: STRINGS.importDateiWeiter,
    onPrimaer: async (schliessen) => {
      const datei = document.getElementById('i-datei').files[0];
      if (!datei) return;
      // U2-ADR-233 — s. Kommentar an derselben Stelle in flowImportAuto.
      const gelesen = await _einlesenDateiLesen(datei);
      if (!gelesen) return;
      let { text, rohBytes } = gelesen;
      // Einlesen aus PDF: nur ein Anhang dieses Formats; ohne ihn das Ablegen wie bisher (Befund UX-DOKUMENT-ABLEGEN).
      const eingang = await _pdfEinlesenOderAblegen(datei, text, rohBytes, { sektorId: def.sektor, formatId }, schliessen);
      if (!eingang) return;
      text = eingang.text; rohBytes = eingang.rohBytes;
      const teil = _importEingabeAufteilen(text);   // 1B: 2b-Bundle aufteilen (sonst unverändert)
      const _defD = importFormatFuerId(formatId);   // U2-ADR-045: autoritatives Dokument → Ablage-Zweig (keine Feld-Vorschau)
      if (await _einlesenUeberEintrag(_defD, formatId, teil, rohBytes, eingang, schliessen)) return;   // ein Eintrag mit eigenem Einlese-Weg (Ablage, Abgleich)
      let plan;
      // Ebene 3a: signierte Anbieter-Zertifikate werden hier kryptografisch geprüft (importPlanGeprueft);
      // unsignierte Formate laufen unverändert durch. Claims kommen nie ungeprüft herein.
      try { plan = await importPlanGeprueft(formatId, teil.text, teil.opts); } catch (e) { ui.toast(importPlanAbweisungText({ ungueltig: true, formatId }), 'fehler'); if (eingang.ohneDaten) { schliessen(); eingang.ohneDaten(); } return; }
      schliessen();
      if (plan) plan.dateiname = datei.name || '';
      _pdfAnPlanHaengen(plan, eingang);
      flowImportVorschau(plan);
    },
  });
}
// „Das wird eingelesen"-Vorschau VOR dem Anwenden. Zeigt neu/gleich/konflikt + Listen; Konflikte
// bekommen ein Häkchen („vorhandenen Wert ersetzen"). Erst auf „Einlesen" wird angewendet.
/* U2-ADR-111 — welche Zeilen des Import-PLANS tragen Angaben, die nach dem Einlesen nicht
   erscheinen? Dasselbe Prädikat wie der Wechselmoment, nur auf den Plan statt auf eine Änderung
   angewandt. Reine Lese-Ableitung: der Plan wird nicht verändert, nichts wird entfernt. */
/* A45 (Produktentscheidung, 29.07.) — ein Freitextfeld brachte mehrere Angaben in einem Eintrag mit.
   NICHT GETEILT, entschieden wie U2-ADR-104 für `voroperationen`: ein Split erfände Struktur,
   die die Bürgerin nie angelegt hat („Ramipril 5 mg, morgens"). Aber der Feld-Hinweis sagt
   „Ein Eintrag pro Chip", und der Import legt zwei Sachverhalte in einen — dieselbe Klasse wie
   A43: die Anwendung sagt etwas, das für den importierten Fall nicht stimmt.
   Also wird es gesagt, in der Vorschau, wo ein Mensch anwesend ist. Sichtbar und korrigierbar
   statt versteckt — und rein lesend: es wird nichts verändert, nichts vorgeschlagen. */
function importMehrteiligeChipHinweise(plan) {
  const raus = [];
  for (const z of ((plan && plan.zeilen) || [])) {
    const feld = feldDefFuer(z.sektorId, z.feldId);
    if (!feld || !feld.codeListe || !Array.isArray(z.neuWert)) continue;
    for (const chip of z.neuWert) {
      const t = chip && typeof chip.text === 'string' ? chip.text : '';
      // Ein Trennzeichen MIT Text auf beiden Seiten — „5 mg, morgens" trifft das ebenso, und
      // genau deshalb wird nur gemeldet und nicht geteilt. Die Entscheidung bleibt beim Menschen.
      if (!/\S\s*[,;]\s*\S/.test(t)) continue;
      raus.push(STRINGS.importMehrteiligerChip
        .replace('{feld}', feld.label).replace('{wert}', () => { const [auf, zu] = anfuehrungszeichen(textsatzSpracheAktiv() || _sprachBasisSprache()); return auf + t + zu; }));
    }
  }
  return raus;
}

// U2-ADR-102 — `opts.ohneWechselmoment` lässt den Wechselmoment-Satz aus (Default: unverändert,
// U2-ADR-111 bleibt gedeckt). Genutzt von `flowImportVorschau`, das die verwaisten Zeilen jetzt
// über `importVerwaisteEintraege` mit einer Bereinigen-Option zeigt statt als reinen Text —
// sonst erschiene derselbe Fund zweimal.
function importSichtbarkeitsHinweise(plan, opts) {
  const ohneWechselmoment = !!(opts && opts.ohneWechselmoment);
  const raus = importMehrteiligeChipHinweise(plan);
  for (const l of ((plan && plan.listen) || [])) {
    const feld = feldDefFuer(l.sektorId, l.feldId);
    if (!feld || !Array.isArray(feld.unterFelder)) continue;
    for (const zeile of (Array.isArray(l.eintraege) ? l.eintraege : [])) {
      /* Bilanz Nr. 5 — die unbekannte Art ERSETZT den Wechselmoment-Satz für dieselbe Zeile,
         sie tritt nicht daneben. Beides zu zeigen ergäbe zwei Sätze, die einander
         widersprechen: „bei der gewählten Art" neben „eine Art, die Vivodepot nicht kennt".
         Der genauere Satz gewinnt — und er ist auch der folgenreichere, weil hier der GANZE
         Eintrag aus den Übersichten fällt und nicht nur einzelne Angaben. */
      const unbekannt = zeileUnbekannterLeitwert(feld, zeile);
      if (unbekannt.length) { raus.push(unbekannteArtText(unbekannt)); continue; }
      if (ohneWechselmoment) continue;
      const verwaist = zeileVerwaisteFelder(feld, zeile);
      if (verwaist.length) raus.push(wechselmomentText(feld, zeile, verwaist));
    }
  }
  return raus;
}

/* U2-ADR-102 — der Import hat keinen Wechselmoment (eine neu ankommende Zeile hat kein
   „Vorher"), braucht aber eine EIGENE Antwort: nicht abweisen, nicht stillschweigend
   übernehmen. Die Produktentscheidung (04.08.2026): sagen UND anbieten zu bereinigen. Diese
   Funktion sammelt strukturiert (nicht nur als Text), welche Zeilen betroffen sind — mit
   einem stabilen `key` je Zeile, an dem die Oberfläche ein Häkchen verdrahtet. Dieselbe
   Vorrangregel wie in `importSichtbarkeitsHinweise`: eine Zeile mit unbekannter Art
   bekommt HIER keinen Fund (der genauere Satz gewinnt, kein Bereinigen-Angebot für eine
   Art, die es gar nicht gibt). */
function importVerwaisteEintraege(plan) {
  const raus = [];
  for (const l of ((plan && plan.listen) || [])) {
    const feld = feldDefFuer(l.sektorId, l.feldId);
    if (!feld || !Array.isArray(feld.unterFelder)) continue;
    const eintraege = Array.isArray(l.eintraege) ? l.eintraege : [];
    eintraege.forEach((zeile, i) => {
      if (zeileUnbekannterLeitwert(feld, zeile).length) return;
      const verwaist = zeileVerwaisteFelder(feld, zeile);
      if (!verwaist.length) return;
      raus.push({
        sektorId: l.sektorId, feldId: l.feldId, index: i,
        key: _importKey(l.sektorId, l.feldId, i),
        verwaist,
        text: wechselmomentText(feld, zeile, verwaist),
      });
    });
  }
  return raus;
}

// Reine Funktion: eine NEUE Zeile mit genau den angekündigten Feldern geleert (null — dieselbe
// „leer"-Form wie überall, `feldEingetragen` erkennt sie als nicht eingetragen). Das Original
// bleibt unangetastet. Nur aufgerufen, wenn die Bürgerin das Häkchen aktiv gesetzt hat —
// ungefragt bereinigt `importAnwenden` nichts (U2-ADR-111 gilt für den Default unverändert).
function importZeileBereinigt(zeile, verwaist) {
  const raus = Object.assign({}, zeile);
  for (const v of verwaist) raus[v.id] = null;
  return raus;
}

/* Ein Plan ohne jede uebernehmbare Angabe (27.07.2026, Posten 19).
   DER ANLASS: `elster` beanspruchte per Wortsuche fremde Dateien. Der Plan kam
   mit `ungueltig:false` und NULL Zeilen zurueck — die Vorschau ging auf, zeigte
   nichts, und das Depot blieb unveraendert, ohne dass das jemand sagte.
   Die Schaerfung der Erkenner repariert die zwei bekannten Faelle. DIESE Pruefung
   faengt jeden kuenftigen: greift eine Erkennung und findet der Mapper nichts,
   sagt die App es — statt eine leere Vorschau zu oeffnen.
   Eigener Zustand, NICHT `ungueltig`: „nicht lesbar" und „gelesen, nichts drin"
   sind zwei verschiedene Auskuenfte an die Buergerin. */
/* Auftrag „Drei Entscheidungsfreie" Zug 1 (17.08.2026): ein widerrufener Anbieter ist von einer
   schlicht kaputten Datei zu unterscheiden — dieselbe Meldung fuer beide waere falsch ab dem
   ersten Sperrlisten-Eintrag (Befund A284 Zug 1). Eigene, kleine Lese-Stelle statt Inline-Ternary
   an jedem Aufrufer, damit beide Aufrufer (flowImportVorschau, flowMappeWerteUebernehmen)
   garantiert dieselbe Wahl treffen. */
/* ══ ANZEIGE-MODELL FÜR IMPORTE (v929, 12.10.2026; Befund IMPORT-VERWIRFT-OHNE-ANZEIGE) ═════════════════════════════════
   Die Einleser sagen in ihrem ERGEBNIS, was sie verworfen haben (`verworfene`, `defVerworfen`, `codeListenVerworfen`,
   `vorlageAbgewiesen`, `grund`); die Oberfläche zeigte davon nur einen Teil und sagte daneben „eingelesen“. Hier entsteht aus
   dem Ergebnis EIN Modell, und aus dem Modell der Satz. Rein, ohne DOM, damit eine Probe über alle Importarten es prüft.
     importAnzeigeModell(art, ergebnis) → { art, angenommen, verworfen: [{ was, grund }], abgewiesen, zuNeu }
   Eine Art, die hier nicht steht, ist kein leeres Ergebnis, sondern `abgewiesen: 'art-unbekannt'`. Die Liste ist die der
   Importwege der Anwendung; verdrahtet sind in dieser Fassung `modul`, `vorlage` und `anfrage`, die übrigen folgen. */
const IMPORT_ANZEIGE_ARTEN = Object.freeze(['depot-datei', 'interner-stand', 'datei-oeffnen-mit', 'wiederherstellungs-code',
  'sub-depot-einhaengen', 'sub-depot-selbst', 'voll-depot-json', 'bereichs-format', 'autoritatives-dokument', 'b16-migration',
  'vorlage', 'modul', 'vor-depot-konfiguration', 'anfrage', 'vereinbarung-antwort', 'terms', 'mappe-datei']);
const IMPORT_GRUENDE_ZU_NEU = Object.freeze(['anfrage-zu-neu', 'vorlage-zu-neu', 'app-zu-alt', 'neuere-fassung-nur-lesen']);
function _importVerworfenZeilen(liste) {
  return (Array.isArray(liste) ? liste : []).filter((v) => v && typeof v === 'object').map((v) => ({
    was: String(v.name || v.label || v.kennung || v.schluessel || v.id || '').trim() || null,   // der Name, den der Einleser gibt; ohne Namen null
    grund: (typeof v.grund === 'string' && v.grund) ? v.grund : 'ohne-grund',
  }));
}
function importAnzeigeModell(art, ergebnis) {
  const leer = { art: String(art), angenommen: 0, verworfen: [], abgewiesen: null, zuNeu: false };
  if (IMPORT_ANZEIGE_ARTEN.indexOf(art) < 0) return Object.assign(leer, { abgewiesen: 'art-unbekannt' });
  /* Autoritatives Dokument (IMPORT-VERWIRFT-OHNE-ANZEIGE, 04.11.2026): importAutoritativDokument liefert die Kennung des
     Mappe-Eintrags oder null, wenn die Datei kein erkanntes Original ist (auch: kein JSON). Kein offenes Depot und ein
     volles Depot werfen. Ohne diese Lesart hieße ein abgelegtes Dokument „kein Ergebnis“. */
  if (art === 'autoritatives-dokument' && (typeof ergebnis === 'string' || ergebnis === null)) {
    return (typeof ergebnis === 'string' && ergebnis) ? Object.assign(leer, { angenommen: 1 }) : Object.assign(leer, { abgewiesen: 'nicht-erkannt' });
  }
  const e = (ergebnis && typeof ergebnis === 'object') ? ergebnis : null;
  if (!e) return Object.assign(leer, { abgewiesen: 'kein-ergebnis' });
  const m = leer;
  if (art === 'vorlage') {
    /* Rückgabe von importAnwenden: was beim Anwenden erst fällt (Kern-Kollision, reservierter Name, doppelt, ältere Fassung),
       steht in keiner Vorschau. */
    m.verworfen = _importVerworfenZeilen(e.defVerworfen).concat(_importVerworfenZeilen(e.codeListenVerworfen));
    m.angenommen = (Array.isArray(e.defGesetzt) ? e.defGesetzt.length : (Number(e.defGesetzt) || 0))
      + (Array.isArray(e.defAktualisiert) ? e.defAktualisiert.length : (Number(e.defAktualisiert) || 0));
    if (e.vorlageAbgewiesen && typeof e.vorlageAbgewiesen === 'object') m.abgewiesen = e.vorlageAbgewiesen.grund || 'abgewiesen';
    if (e.templateVerworfen && typeof e.templateVerworfen === 'object') m.abgewiesen = e.templateVerworfen.grund || 'abgewiesen';
    // Dieselbe allgemeine Form wie unten, wo der Einleser sie liefert (ein ungültiger Plan, eine abgewiesene Datei).
    m.verworfen = m.verworfen.concat(_importVerworfenZeilen(e.verworfene));
    if (m.abgewiesen === null && (e.ungueltig === true || e.ok === false || e.gueltig === false || e.angenommen === false)) {
      m.abgewiesen = (typeof e.grund === 'string' && e.grund) ? e.grund : 'abgewiesen';
    }
  } else if (art === 'mappe-datei' && typeof e.inhalt === 'string' && typeof e.groesse === 'number') {
    /* mappeDateiAufnehmen liefert den Eintrag selbst (Inhalt, Größe), ohne ok; eine zu große Datei wirft mit e.code. */
    m.angenommen = 1;
  } else if (art === 'b16-migration' && (typeof e.gesetzt === 'number' || (Array.isArray(e.zeilen) && typeof e.ungueltig === 'boolean'))) {
    /* Übernahme aus Beta 16 (IMPORT-VERWIRFT-OHNE-ANZEIGE, 04.11.2026): der Plan aus importPlan trägt ungueltig und zeilen,
       das Ergebnis von importAnwenden die Zähler des Übernommenen. Keins trägt ok oder grund. Eine unlesbare Datei liefert
       einen ungültigen Plan ohne Grund; sie heißt datei-defekt. */
    if (typeof e.gesetzt === 'number') {
      m.angenommen = e.gesetzt + (Number(e.listen) || 0) + (Number(e.restGesetzt) || 0);
    } else if (e.ungueltig) {
      m.abgewiesen = (typeof e.grund === 'string' && e.grund) ? e.grund : 'datei-defekt';
    } else {
      m.angenommen = e.zeilen.length + (Array.isArray(e.listen) ? e.listen.length : 0);
    }
    m.verworfen = _importVerworfenZeilen(e.verworfene);
  } else {
    /* Modul-Einlass, Anfrage und jeder Einleser mit derselben Form: { angenommen | gueltig | ok, grund, verworfene }. */
    const gut = e.angenommen === true || e.gueltig === true || e.ok === true || e.ergebnis === 'angenommen';
    m.angenommen = gut ? 1 : 0;
    m.verworfen = _importVerworfenZeilen(e.verworfene);
    if (!gut) m.abgewiesen = (typeof e.grund === 'string' && e.grund) ? e.grund : 'abgewiesen';
  }
  m.zuNeu = IMPORT_GRUENDE_ZU_NEU.indexOf(m.abgewiesen) >= 0 || /-zu-neu$/.test(String(m.abgewiesen || ''));
  return m;
}
/* Der Satz zum Modell. Jeder Grund hat einen Wortlaut im Textsatz (`importGrund<Name>`); ein Grund ohne Wortlaut zeigt den
   Namen ohne Klammer, nie das rohe Kürzel. Leere Zeichenkette heißt: nichts zu sagen. */
/* Je Grund ein Leser, der den Text mit Punktzugriff holt: so sieht der Wächter gegen unbenutzte Texte jeden dieser Schlüssel. */
const IMPORT_GRUND_TEXT = Object.freeze({
  'kern-kollision': () => STRINGS.importGrundKernKollision, 'praefix': () => STRINGS.importGrundPraefix,
  'doppelt': () => STRINGS.importGrundDoppelt, 'aeltere-fassung': () => STRINGS.importGrundAeltereFassung,
  [_FIELD_ID_TOO_LONG]: () => STRINGS.importReasonFieldIdTooLong,
  'feld-zweck': () => STRINGS.importGrundFeldZweck, 'feld-kennung': () => STRINGS.importGrundFeldKennung,
  'feld-doppelt': () => STRINGS.importGrundFeldDoppelt, 'unbekannt': () => STRINGS.importGrundUnbekannt,
  'feld-schluessel': () => STRINGS.importGrundUnbekannt, 'antwort-schluessel': () => STRINGS.importGrundUnbekannt,
  'endung-unbekannt': () => STRINGS.importGrundEndungUnbekannt, 'datei-nicht-lesbar': () => STRINGS.importGrundDateiNichtLesbar,
  'person-nicht-zuordenbar': () => STRINGS.importGrundPersonNichtZuordenbar,
  // Gründe des FHIR-Einlesens aus zuordnung.ausschluss (16.12.2026): der Eintrag steht mit Namen und Grund da, nie still weg.
  'als-irrtum-erfasst': () => STRINGS.importGrundAlsIrrtumErfasst, 'nicht-erfolgt': () => STRINGS.importGrundNichtErfolgt,
  'bedeutung-erweitert': () => STRINGS.importGrundBedeutungErweitert, 'status-ungueltig': () => STRINGS.importGrundStatusUngueltig,
});
/* Je Art der Satz, den die Oberfläche für eine Abweisung schon zeigt (IMPORT-VERWIRFT-OHNE-ANZEIGE, Anschluss 04.11.2026):
   die Stelle bildet das Modell, der Satz bleibt derselbe. `kontext` ist, was die Stelle sonst selbst gelesen hätte (etwa der
   Wurf mit seinen Feldern für das abgelaufene Fach). Arten ohne Eintrag nehmen die allgemeinen Sätze unten. */
const IMPORT_ABWEISUNG_SATZ = Object.freeze({
  'depot-datei': (g, k) => oeffnenAbweisungText(k && typeof k === 'object' ? k : { code: g }),
  'interner-stand': (g, k) => oeffnenAbweisungText(k && typeof k === 'object' ? k : { code: g }),
  'wiederherstellungs-code': (g) => vorDepotText(g === 'abgeschrieben' ? 'whcFehlerAbgeschrieben' : g === 'keine-huelle' ? 'whcFehlerKeineHuelle' : 'whcFehlerPasstNicht'),
  'mappe-datei': (g) => (g === 'depot-zu-gross') ? STRINGS.depotGesamtZuGross : (g === 'datei-zu-gross') ? STRINGS.mappeDateiZuGross : STRINGS.mappeFehler,
  // Terms that the person loads: the row of the source (`kontext`) names the sentence of each reason.
  'terms': (g, k) => _eigenerWert(STRINGS, _eigenerWert((k && k.texte) || {}, g)) || STRINGS.importUngueltig,
  'voll-depot-json': (g, k) => importUngueltigNachricht(k && typeof k === 'object' ? k : { grund: g }),
  'b16-migration': (g, k) => importUngueltigNachricht(k && typeof k === 'object' ? k : { grund: g }),
  'bereichs-format': (g, k) => importUngueltigNachricht(k && typeof k === 'object' ? k : { grund: g }),
  'autoritatives-dokument': (g) => (g === 'depot-zu-gross') ? STRINGS.depotGesamtZuGross : STRINGS.importUngueltig,
  'vereinbarung-antwort': () => STRINGS.vereinbarungAntwortAbgewiesen,
  /* Betreten eines Sub-Depots (18.11.2026): sein einziger Abweisungsgrund ist die gescheiterte Migration; der Satz bleibt der
     des Nur-lesend-Hinweises. */
  'sub-depot-selbst': (g) => (g === 'migration-fehler') ? STRINGS.migrationFehlerNurLesenText : STRINGS.importUngueltig,
  /* Einhängen einer übergebenen Depot-Datei (18.11.2026): jede Kennung aus _einhaengenFehler bekommt einen Satz ohne technische
     Begriffe; vorher stand der rohe Fehlertext im Hinweis, etwa „Einhängen: kein gültiger Umschlag.“ */
  'sub-depot-einhaengen': (g) => (g === 'krypto-fassung') ? vorDepotText('dateiFassungUnbekannt')
    : (g === 'nur-anker') ? STRINGS.subAnlegenNurAnker
    : (g === 'bereits-verwaltet') ? STRINGS.einhaengenBereitsVerwaltet
    : (g === 'keine-datei' || g === 'kein-umschlag' || g === 'keine-depot-datei' || g === 'umschlag-form' || g === 'datei-defekt') ? STRINGS.einhaengenUngueltig
    : STRINGS.importUngueltig,
});
/* Die Art des Anzeige-Modells zu einem Import-Format: das Voll-Depot, die Übernahme aus Beta 16, sonst ein Bereichsformat. */
function _importAnzeigeArtFuerFormat(formatId) {
  return _planWholeDepot({ formatId }) ? 'voll-depot-json' : _importFormatHasRole(formatId, 'earlier-app') ? 'b16-migration' : 'bereichs-format';
}
/* Der Satz für einen Plan, der nicht übernommen werden kann (vorher importUngueltigNachricht an jeder Stelle). */
function importPlanAbweisungText(plan, formatId) {
  const art = _importAnzeigeArtFuerFormat((plan && plan.formatId) || formatId);
  const p = plan || { ok: false, grund: 'kein-plan' };
  // Je Art ein ausgeschriebener Aufruf: so sieht die Probe der angeschlossenen Arten jede Art an ihrer Stelle.
  const modell = art === 'voll-depot-json' ? importAnzeigeModell('voll-depot-json', p)
    : art === 'b16-migration' ? importAnzeigeModell('b16-migration', p) : importAnzeigeModell('bereichs-format', p);
  return importAnzeigeText(modell, plan || undefined);
}
function importAnzeigeText(modell, kontext) {
  const m = (modell && typeof modell === 'object') ? modell : null;
  if (!m) return '';
  const saetze = [];
  const eigenerSatz = (m.abgewiesen && !m.zuNeu) ? _eigenerWert(IMPORT_ABWEISUNG_SATZ, m.art) : null;   // „zu neu“ behält seinen eigenen Satz
  if (typeof eigenerSatz === 'function') saetze.push(String(eigenerSatz(m.abgewiesen, kontext) || ''));
  else if (m.abgewiesen === 'anfrage-zu-neu') saetze.push(String(STRINGS.anfrageZuNeu || ''));
  else if (m.abgewiesen === 'vorlage-zu-neu') saetze.push(String(STRINGS.vorlageZuNeu || ''));
  else if (m.abgewiesen === 'aeltere-fassung' && m.art === 'vorlage') saetze.push(String(STRINGS.vorlageAeltereFassung || ''));
  else if (m.zuNeu) saetze.push(String(STRINGS.importZuNeu || ''));                 // jede andere Art: „zu neu“ hat immer einen eigenen Satz
  else if (m.abgewiesen) saetze.push(String(STRINGS.importUngueltig || ''));        // gewöhnliche Abweisung: der vorhandene Satz
  const teile = (Array.isArray(m.verworfen) ? m.verworfen : []).map((v) => {
    const leser = _eigenerWert(IMPORT_GRUND_TEXT, v.grund);
    const vorlage = (typeof leser === 'function') ? String(leser() || '') : '';
    /* Die Endung steht im Code, nicht im Text: der Text bleibt ohne Wortmarke, auch unter einer fremden Marke (White Label). */
    if (vorlage) return vorlage.replace('{name}', v.was || '').replace('{endung}', DATEI_ENDUNG_DEPOT).replace(/\s+/g, ' ').trim();
    return v.was || '';
  }).filter(Boolean);
  if (teile.length && STRINGS.importVerworfenZeile) saetze.push(String(STRINGS.importVerworfenZeile).replace('{liste}', listed(teile)));
  return saetze.filter(Boolean).join(' ');
}
// v929: was nicht übernommen wurde, bleibt stehen, bis die Person schließt — eine Liste mit mehreren Namen ist in 3,2 s nicht zu lesen.
function importAnzeigeZeigen(text) {
  if (!text || typeof ui === 'undefined' || !ui || !ui.toast) return;
  ui.toast(text, 'warn', { label: STRINGS.btnSchliessen, handler: () => {}, bleibt: true });
}

/* A8 · „Öffnen mit“ und Ziehen auf den Öffnen-Schirm: die Datei wird geprüft, bevor der Schirm sie vorbelegt. Eine Datei mit
   anderer Endung oder eine, die sich nicht lesen ließ, ergibt ein Ergebnis mit Grund, und die Anzeige nennt sie; vorher endete
   beides ohne Meldung (der Drop-Weg prüfte die Endung still, der launchQueue-Weg hatte einen leeren catch). */
const DATEI_ENDUNG_DEPOT = '.vivodepot';   // die Endung einer Depot-Datei; der Text zur fremden Endung setzt sie als {endung} ein
const DATEI_OEFFNEN_MIT_ENDUNG = /\.(vivodepot|json|jwe)$/i;   // L9: die Empfängerdatei (JWE) öffnet über denselben Schirm
function dateiOeffnenMitPruefen(datei, fehler) {
  const name = String((datei && datei.name) || '');
  if (fehler) return { ok: false, grund: 'datei-nicht-lesbar', verworfene: name ? [{ name, grund: 'datei-nicht-lesbar' }] : [] };
  if (!datei) return { ok: false, grund: 'keine-datei', verworfene: [] };
  if (!DATEI_OEFFNEN_MIT_ENDUNG.test(name)) return { ok: false, grund: 'endung-unbekannt', verworfene: [{ name, grund: 'endung-unbekannt' }] };
  return { ok: true, grund: null, verworfene: [] };
}
function dateiOeffnenMitUebergeben(ergebnis, zeigen) {
  if (ergebnis && ergebnis.ok === true) { zeigen(); return ergebnis; }
  importAnzeigeZeigen(importAnzeigeText(importAnzeigeModell('datei-oeffnen-mit', ergebnis)));
  return ergebnis;
}

// The sentence that a format names for a reason of the check before the import (`checkRejections` in format-angaben), whichever format it is.
function _rejectionSentence(reason) {
  for (const line of Object.values(formatZuordnung('format-angaben'))) { const key = _eigenerWert((line && line.checkRejections) || {}, reason); if (key) return STRINGS[key]; }
  return null;
}
function importUngueltigNachricht(plan) {
  const named = plan && typeof plan.grund === 'string' ? _rejectionSentence(plan.grund) : null;
  if (named) return named;
  if (plan && plan.grund === 'depot-zu-neu') return STRINGS.importZuNeu;   // A4: ein Depot aus einer neueren Fassung
  if (plan && typeof plan.ablehnungText === 'string' && plan.ablehnungText) return plan.ablehnungText;
  return (plan && plan.widerrufen) ? STRINGS.importWiderrufen : STRINGS.importUngueltig;
}

function planOhneUebernahme(plan) {
  if (!plan || plan.ungueltig) return false;   // das ist der ANDERE Fall
  const leer = (x) => !Array.isArray(x) || x.length === 0;
  return leer(plan.zeilen) && leer(plan.listen) && leer(plan.register);
}

/* Erkannt-Zeile (Umbau U-6, Desktop-Dummy „Erkannt“, Handy-Dummy „Erkannt“): über der Vorschau steht, was erkannt wurde, aus welcher Datei,
   von wem, und in welchen Bereich es kommt; daneben „Anderen Bereich wählen“ (führt zu „Wohin einlesen?“). Nur Darstellung: was
   übernommen wird, entscheidet weiter die Vorschau darunter. Die Bereiche kommen aus den Zeilen und Listen des Plans, das Ziel ist
   immer das geöffnete Depot. Probe: tests/umbau-einlesen-seite.test.js [U-6·Erkannt]. */
function einlesenErkanntZeileHTML(plan) {
  const esc = escapeHTML;
  const was = importKlartextFuer(plan.formatId) || plan.quelleLabel || '';
  // Herkunft ist eine Stelle (Aussteller oder die im Dokument gelesene Quelle), nie der Name des Einlesewegs (M26).
  const herkunft = String(plan.aussteller || '').trim() || einleseStelleAusQuelle(plan.quelleLabel);
  const teile = [plan.dateiname, herkunft].filter(Boolean);
  const bereiche = [];
  for (const z of (plan.zeilen || []).concat(plan.listen || [])) {
    const b = z && z.sektorId ? (_sektorAusKatalog(z.sektorId) || SEKTOR_BY_ID[z.sektorId] || {}).label : '';
    if (b && bereiche.indexOf(b) < 0) bereiche.push(b);
  }
  return '<div class="einlesen-erkannt" data-einlesen-erkannt="1"><p><strong>' + esc(was) + '</strong>' +
    '<span class="einst-hint">' + esc(teile.length ? ' · ' + teile.join(' · ') : '') + '</span></p>' +
    (bereiche.length ? '<p class="einst-hint">' + esc(STRINGS.einlesenErkanntAblage) + ' ' + esc(listed(bereiche)) + '</p>' : '') +
    '<p><button type="button" class="btn-dezent" data-i-anderer-bereich="1">' + esc(STRINGS.einlesenAndererBereich) + '</button></p></div>';
}
function flowImportVorschau(plan, opt) {
  const _o = opt || {};   // hinweis: ein Satz oben; primaerLabel/uebernehmen/zweitAktion: eigener Hauptweg (Geburtsurkunde, Depots autark)
  if (!plan || plan.ungueltig) { ui.toast(importPlanAbweisungText(plan), 'fehler'); _planOhneUebernahmeMelden(plan); return; }
  if (planOhneUebernahme(plan)) {
    const _klar = importKlartextFuer(plan.formatId) || plan.quelleLabel || '—';
    ui.toast(STRINGS.importOhneAngaben.replaceAll('{quelle}', _klar), 'info');
    _planOhneUebernahmeMelden(plan);
    return;
  }
  const neu = plan.zeilen.filter(z => z.status === 'neu');
  const _matches = plan.listen.map(_importListMatch);   // per list: what is added, what stands here already, what says something else
  const listenNeu = plan.listen.map((l, i) => Object.assign({}, l, { eintraege: _matches[i].added, anzahl: _matches[i].added.length })).filter((l) => l.anzahl);
  const konflikt = plan.zeilen.filter(_isConflict).concat(..._matches.map((m) => m.differing));
  const gleich = plan.zeilen.filter(z => z.status === 'gleich').concat(..._matches.map((m) => m.same));
  const _tplD = Array.isArray(plan.feldDefinitionen) ? plan.feldDefinitionen : [];
  const _tplV = Array.isArray(plan.verworfeneFelder) ? plan.verworfeneFelder : [];
  if (!neu.length && !konflikt.length && !gleich.length && !plan.listen.length && !_tplD.length && !_tplV.length) { ui.toast(STRINGS.importNichts, 'info'); _planOhneUebernahmeMelden(plan); return; }
  const esc = escapeHTML;
  let koerper = (_o.hinweis ? '<div class="hinweis-box" id="import-person-hinweis">' + esc(_o.hinweis) + '</div>' : '') + einlesenErkanntZeileHTML(plan) + '<div class="export-uebersicht-block"><p class="einst-hint">' + esc(STRINGS.importVorschauHinweis) + escapeHTML(plan._zusatzHinweis ? ' ' + plan._zusatzHinweis : '') + '</p>';   // z. B. „Das PDF wird zusätzlich als Dokument abgelegt.“
  if (!neu.length && !listenNeu.length && konflikt.length) {
    koerper += textElement('p', 'class="einst-hint"', STRINGS.importNurKonflikte);
  }
  if (neu.length) {
    koerper += '<h4>' + esc(STRINGS.importNeuTitel) + ' (' + neu.length + ')</h4><ul class="export-uebersicht-liste">';
    for (const z of neu) koerper += '<li>' + labelledHTML(esc(z.label), '<strong>' + esc(z.neuText) + '</strong>') + '</li>';
    koerper += '</ul>';
  }
  if (listenNeu.length) {
    koerper += '<h4>' + esc(STRINGS.importListenTitel) + '</h4><ul class="export-uebersicht-liste">';
    for (const l of listenNeu) {
      // Kontaktkarten nach Meine Menschen (30.10.2026): je neue Person EINE Zeile mit Ziel, Namen, Telefon
      // und E-Mail, damit vor dem Übernehmen sichtbar ist, dass die Karte nicht in die eigenen Angaben geht.
      if (bereichKann(l.sektorId, 'personenRegister') && l.feldId === bereichRolle(l.sektorId, 'personenListe')) {
        for (const e of l.eintraege) {
          const teile = [e.name || composeName({ first: entryValue(e, 'first'), last: entryValue(e, 'last') })];   // U2-ADR-256: eine Namens-Komposition, keine eigene Lesestelle
          if (e.tel) teile.push(satzMit(STRINGS.importNeuePersonTelefon, { telefon: e.tel }));
          if (e.email) teile.push(satzMit(STRINGS.importNeuePersonEmail, { email: e.email }));
          koerper += '<li>' + esc(labelled(STRINGS.importNeuePersonZeile.replace('{ziel}', (_sektorAusKatalog(l.sektorId) || {}).label || ''), listed(teile.filter(Boolean)))) + '</li>';
        }
        continue;
      }
      koerper += '<li>' + esc(labelled(l.label, satzMit(nachZahl(l.anzahl, STRINGS.importEintraegeNeuEinzahl, STRINGS.importEintraegeNeu), { n: l.anzahl }))) + '</li>';
    }
    koerper += '</ul>';
  }
  const _notizZeile = (plan.zeilen || []).find((z) => _importNotizWirdSensibel(plan, z));
  if (_notizZeile && STRINGS.importNotizSensibel) koerper += textElement('p', 'class="einst-hint" id="import-notiz-sensibel"', STRINGS.importNotizSensibel.replace('{feld}', () => _notizZeile.label));
  // Dokumente, die ein Format mitbringt (die Urschrift der Vollmacht aus einem ISiK-Bündel): je Dokument eine Zeile, damit die Ablage
  // nicht still geschieht; ebenso die, deren Dateiart nicht abgelegt wird (_planAusRoh).
  const _dokZeilen = (Array.isArray(plan.dokumente) ? plan.dokumente : []).map((d) => (d.titel ? labelled(STRINGS.importDokumentWirdAbgelegt, d.titel) : STRINGS.importDokumentWirdAbgelegt))
    .concat((Array.isArray(plan.dokumenteNichtAbgelegt) ? plan.dokumenteNichtAbgelegt : []).map((d) => (d.titel ? labelled(STRINGS.importDokumentNichtAbgelegt, d.titel) : STRINGS.importDokumentNichtAbgelegt)));
  if (_dokZeilen.length) {
    koerper += '<ul class="export-uebersicht-liste" id="import-dokumente">';
    for (const t of _dokZeilen) koerper += '<li>' + esc(t) + '</li>';
    koerper += '</ul>';
  }
  /* U2-ADR-111 — ZWEITER Aufrufer desselben Prädikats, und der Grund, warum Handler und
     Import-Grenze in einem Zug gebaut wurden: getrennt hätte der Handler eine Tür im Rücken.
     Hier, VOR dem Schreiben, sieht die Vorschau denselben Zustand, den ein Wechselmoment
     hinterlässt — nur eben aus einer fremden Datei statt aus einer Änderung.
     ES WIRD NICHTS NORMALISIERT UND NICHTS ABGEWIESEN: die Zeile kommt VOLLSTÄNDIG herein,
     die unpassenden Werte bleiben gespeichert. Das ist keine Nachlässigkeit, sondern die
     Verwaisungsregel des Datenmodell-Konzepts — Bürgerdaten werden nie gelöscht. Die Vorschau
     ist darum eine Sichtbarkeits-Ankündigung, keine Verlust-Ankündigung. */
  const _sicht = importSichtbarkeitsHinweise(plan, { ohneWechselmoment: true });
  if (_sicht.length) {
    koerper += '<h4>' + esc(STRINGS.importSichtbarkeitTitel) + '</h4><ul class="export-uebersicht-liste">';
    for (const t of _sicht) koerper += '<li>' + esc(t) + '</li>';
    koerper += '</ul>';
  }
  /* U2-ADR-102 — DRITTER Weg für den Import-Wechselmoment: nicht abweisen, nicht still
     übernehmen. Ein Häkchen je verwaister Zeile, standardmäßig AUS — ohne Klick ändert sich
     an der Zeile nichts (dieselbe Verwaisungsregel wie oben, jetzt mit einer echten Option
     statt nur einer Ankündigung). */
  const _verwaist = importVerwaisteEintraege(plan);
  if (_verwaist.length) {
    koerper += '<h4>' + esc(STRINGS.importBereinigenTitel) + '</h4><ul class="export-uebersicht-liste zurueck">';
    for (const v of _verwaist) {
      koerper += '<li><label class="export-uebersicht-zeile"><input type="checkbox" class="i-bereinigen" data-b="' + esc(v.key) + '"> ' +
        esc(textFolge(v.text, STRINGS.importBereinigenAngebot)) + '</label></li>';
    }
    koerper += '</ul>';
  }
  if (konflikt.length) {
    koerper += '<h4>' + esc(STRINGS.importKonfliktTitel) + ' (' + konflikt.length + ')</h4><ul class="export-uebersicht-liste zurueck">';
    for (const z of konflikt) {
      const [held, comes] = _importSidesText(z);
      koerper += '<li><label class="export-uebersicht-zeile"><input type="checkbox" class="i-konflikt" data-k="' + escapeAttr(z.key || _importKey(z.sektorId, z.feldId)) + '"> ' +
        esc(z.label) + ' — ' + esc(labelled(STRINGS.importVorhanden, held)) + ' ' + esc(uiGlyph('to')) + ' ' + esc(labelled(STRINGS.importNeu, comes)) + '</label></li>';
    }
    koerper += '</ul>';
  }
  // IMPORT-GATE-INSTRUMENT-SCHLUCKT / IMPORT-REGISTER-SCHLUCKT: was abweicht und nicht übernommen wird, steht vor dem Übernehmen da.
  const _abweichend = importAbweichungenNichtUebernommen(plan);
  if (_abweichend.length) {
    koerper += '<h4>' + esc(STRINGS.importAbweichendTitel) + ' (' + _abweichend.length + ')</h4><ul class="export-uebersicht-liste zurueck">';
    for (const a of _abweichend) koerper += '<li>' + esc(importAbweichungZeile(a)) + '</li>';
    koerper += '</ul>';
  }
  if (gleich.length) {
    koerper += '<h4>' + esc(STRINGS.importGleichTitel) + ' (' + gleich.length + ')</h4>';
  }
  // U2-ADR-037 Stufe 2 — neue Template-Felder (Definitionen) + namentlich Verworfene (Bereich-Label-Fehler).
  if (_tplD.length) {
    koerper += '<h4>' + esc(STRINGS.importTemplateTitel) + ' (' + _tplD.length + ')</h4><ul class="export-uebersicht-liste">';
    for (const d of _tplD) koerper += '<li>' + esc(d.label) + (d.abschnitt ? ' <span class="quelle-tag">(' + esc(d.abschnitt) + ')</span>' : '') + '</li>';
    koerper += '</ul>';
  }
  // Abgewiesene Felder werden gezählt, nicht benannt (07.10.2026): ein abgewiesenes Feld hat oft keinen brauchbaren Namen, und der
  // Grund ist eine technische Angabe für den Anbieter. Nichts wird verschluckt, der Umfang bleibt sichtbar.
  const _tplVVorlage = _tplV.filter((v) => !v.ausDatei), _tplVDatei = _tplV.filter((v) => v.ausDatei);
  if (_tplVVorlage.length) koerper += '<p class="export-uebersicht-zurueck">' + esc(nachZahl(_tplVVorlage.length, STRINGS.importTemplateVerworfenAnzahlEinzahl, STRINGS.importTemplateVerworfenAnzahl).replace('{n}', String(_tplVVorlage.length))) + '</p>';
  if (_tplVDatei.length) koerper += '<p class="export-uebersicht-zurueck">' + esc(importAnzeigeText(importAnzeigeModell('vorlage', { defVerworfen: _tplVDatei }))) + '</p>';
  // U2-ADR-514: die Lizenz der Vorlage; fehlt sie oder ist sie unbekannt, steht das sichtbar da.
  if (plan.vorlageLizenz) {
    koerper += plan.vorlageLizenz.erkannt
      ? '<p id="import-vorlage-lizenz">' + esc(STRINGS.vorlageLizenz.replace('{kennung}', plan.vorlageLizenz.spdx).replace('{rechteinhaber}', plan.vorlageLizenz.rechteinhaber)) + '</p>'
      : '<p class="export-uebersicht-zurueck" id="import-vorlage-lizenz">' + esc(STRINGS.vorlageLizenzNichtErkannt) + '</p>';
  }
  // v929: eine Vorlage aus einer neueren Formatfassung wird als Ganzes nicht eingelassen und so benannt.
  if (plan.templateVerworfen && plan.templateVerworfen.grund === VORLAGE_GRUND_ZU_NEU && STRINGS.vorlageZuNeu) {
    koerper += '<p class="export-uebersicht-zurueck" id="import-vorlage-zu-neu">' + esc(STRINGS.vorlageZuNeu) + '</p>';
  }
  koerper += '</div>';
  const _vorschauZu = ui.modal({
    titel: STRINGS.importVorschauTitel,
    koerperHTML: koerper,
    primaerLabel: _o.primaerLabel || STRINGS.importUebernehmen,
    zweitAktion: _o.zweitAktion,
    onPrimaer: (schliessen) => {
      const auswahl = [];
      const bereinigen = [];
      const box = document.getElementById('modal-inhalt');
      if (box && box.querySelectorAll) {
        box.querySelectorAll('.i-konflikt').forEach(cb => { if (cb.checked) auswahl.push(cb.getAttribute('data-k')); });
        // U2-ADR-102 — nur AKTIV angehakte Zeilen werden bereinigt; ohne Häkchen bleibt jede
        // Zeile exakt, wie sie ankam (Default = Ablehnen).
        box.querySelectorAll('.i-bereinigen').forEach(cb => { if (cb.checked) bereinigen.push(cb.getAttribute('data-b')); });
      }
      const ergebnis = _o.uebernehmen ? ((_o.uebernehmen() || {}).ergebnis || {}) : importAnwenden(plan, { auswahl, bereinigen });
      schliessen();
      if (typeof plan._nachUebernahme === 'function') plan._nachUebernahme();   // U-3b: aus dem Posteingang übernommen
      if (ui && ui.toast) {
        stillGesichertMelden(STRINGS.importFertig, 'ok');
        // v929: was erst beim Anwenden verworfen wurde (Felder und Codelisten einer Vorlage, eine ältere Vorlagenfassung),
        // stand in keiner Vorschau. Es wird nach dem Übernehmen namentlich gesagt.
        const _vorlageText = importAnzeigeText(importAnzeigeModell('vorlage', ergebnis));
        importAnzeigeZeigen(_vorlageText);
        // Posten „Vollimport ist kein Vollimport" (11.09.2026), Teil 2 — kein stiller Verlust,
        // auch nicht für absichtlich draußen bleibende Schlüssel. Zweites Toast, stapelt.
        const _nichtUebernommen = vollimportNichtUebernommenNamen(plan, ergebnis);
        if (_nichtUebernommen.length && STRINGS.importVollNichtUebernommenLabel) {
          ui.toast(labelled(STRINGS.importVollNichtUebernommenLabel,
            satzMit(STRINGS.importVollNichtUebernommenSuffix, { namen: listed(_nichtUebernommen) })), 'info');
        }
        if (ergebnis && Array.isArray(ergebnis.faecherNeuEinrichten) && ergebnis.faecherNeuEinrichten.length && STRINGS.importFaecherNeuEinrichten) {
          ui.toast(String(STRINGS.importFaecherNeuEinrichten).replace('{namen}', listed(ergebnis.faecherNeuEinrichten)), 'info');
        }
      }
      if (typeof renderContent === 'function') renderContent();
      /* RUHENDE BEREICHE (15.09.2026): Ein Einlesen konnte die Bereichsliste bisher nicht ändern,
         die Seitenleiste blieb darum stehen. Trägt die eingelesene Datei Werte für einen ersetzten
         Bereich, kommt er jetzt dazu — ohne diese Zeile stünde er in `bereicheAlle()`, aber nicht
         in der Navigation (gemessen, pro-de: der Bereich war da, der Knopf fehlte). */
      if (typeof renderSidebar === 'function') renderSidebar();
      return ergebnis;
    },
    // Code-Review B2: Abbruch nimmt die nur fürs Einlesen geweckten Bereiche wieder heraus.
    onAbbrechen: () => {
      if (_ruhendImportZuruecksetzen() && typeof renderSidebar === 'function') renderSidebar();
    },
  });
  // „Anderen Bereich wählen“ (Erkannt-Zeile): nichts wird übernommen; wie Abbrechen, dann „Wohin einlesen?“.
  const _vorschauBox = document.getElementById('modal-inhalt');
  const _anders = _vorschauBox && _vorschauBox.querySelector ? _vorschauBox.querySelector('[data-i-anderer-bereich]') : null;
  if (_anders) _anders.onclick = () => {
    if (_ruhendImportZuruecksetzen() && typeof renderSidebar === 'function') renderSidebar();
    if (typeof _vorschauZu === 'function') _vorschauZu();
    flowEinlesenZentral();
  };
}

/* ── Sub-Depot-Krypto (ADR-068 v2 / U2-ADR-002) — EXAKT derselbe Pfad wie der Anker ──
   Ein Sub-Depot ist strukturell ein Depot wie der Anker: PBKDF2-600k → HKDF-pro-Depot
   (deriveDepotKeyV2) → AES-256-GCM mit _AAD_DEPOT_V2, gleicher Sechs-Felder-Umschlag.
   Einziger Unterschied: abgeleitet aus dem EIGENEN Passwort der Inhaberin, nicht aus
   dem Master der verwaltenden Person. Es entsteht KEIN zweiter Krypto-Pfad.
   Die Ableitung läuft über die verbatim Krypto-Funktionen (deriveMasterBits +
   importMasterHkdfKey) und berührt den closure-privaten Sitzungsschlüssel in
   VdCrypto NICHT — die offene Anker-Session bleibt unangetastet. */

// PBKDF2-600k → HKDF-Master-Key für EIN Depot-Passwort, ohne die Anker-Session zu
// überschreiben. Nutzt ausschließlich die verbatim Krypto-Funktionen (kein Block-Eingriff).
async function depotMasterHkdfKey(passwort, pbkdf2Salt) {
  const bits = await deriveMasterBits(passwort, pbkdf2Salt);   // identisch zur Anker-Ableitung (600k)
  const key = await importMasterHkdfKey(bits);                 // HKDF-CryptoKey, nicht extrahierbar
  new Uint8Array(bits).fill(0);                                // defensiv überschreiben (wie setupMasterSession)
  return key;
}

// Versiegelt einen Inhalt unter einem eigenen Passwort — als Depot wie jedes andere (S1, 23.09.2026, U2-ADR-002:
// „Ein Mechanismus für alle Depots"): V4 über denselben Speicherweg wie der Anker (_depotV4Schreiben), mit Einheiten und
// Fächern. Bis heute entstand ein Sub-Depot als eigenes V3 mit einem Schlüssel für alles — eine Sonderlocke (SUB-SONDERLOCKEN S1).
async function subDepotVersiegeln(inhalt, subPasswort) {
  _neuesPasswortPflicht(subPasswort, 'subdepot-passwort-fehlt');   // nie unter fehlendem oder leerem Passwort versiegeln
  subPasswort = pwNeuForm(subPasswort);                            // B1 L3: Neuanlage Sub NFC, kein Fallback; sechs Wörter in Kanonform
  const pbkdf2Salt = crypto.getRandomValues(new Uint8Array(16));   // 16 Byte
  const depotUUID  = uuidV4();                                     // eigene uuid-v4
  const depotSalt  = crypto.getRandomValues(new Uint8Array(32));   // 32 Byte HKDF-Salt
  const masterKey  = await depotMasterHkdfKey(subPasswort, pbkdf2Salt);
  const fremd = { [UMSCHLAG_ART_FELD]: UMSCHLAG_ART_SUB };   // S8: gebunden im Geheimteil, wie jedes Feld außerhalb der Basis
  return Object.assign(fremd, await _depotV4Schreiben(inhalt, { hkdfKey: masterKey, pbkdf2Salt, depotSalt, depotUUID }, fremd));
}

// Öffnet einen versiegelten Umschlag mit dem eigenen Passwort. Liefert Inhalt + Sub-Key
// (Letzterer NUR für die RAM-Session). Falsches Passwort → GCM/AAD-Fehler (wirft).
//
// U2-ADR-235 (03.09.2026) — versionsfest gemacht, fünfte und gefährlichste der fünf
// Stellen. Bis hierher las diese Funktion unbedingt `umschlag.iv`/`umschlag.ct` (V3) — ein
// über `subDepotEinhaengen` eingehängtes V4-Sub-Depot hätte sich nach dem Mount-Fix an den
// anderen vier Stellen zwar einhängen, aber NIE MEHR öffnen lassen: ein roher WebCrypto-
// Fehler ohne die `_b64Bytes`-Schutzschichten, an einer Stelle, an der niemand die Ursache
// vermutet (: „ein Fix, der einen Fehlschlag nur nach hinten verschiebt, ist keiner").
//
// DER RÜCKVERSCHLÜSSELUNGS-PFAD (NFD-Fallback-Erfolg, unten) IST DIE EIGENTLICHE GEFAHR: er
// SCHREIBT. Vor dieser Korrektur baute er unbedingt einen V3-Umschlag zurück — bei einem
// V4-Sub-Depot wäre das kein Fehlschlag, sondern stiller Datenverlust gewesen (ein
// V4-Inhalt, auf V3-Form heruntergeschrieben, ohne dass irgendetwas das meldet). Die Regel
// jetzt: der Rückverschlüsselungs-Pfad schreibt IMMER die Version zurück, die er GELESEN
// hat — nie eine feste.
async function subDepotEntsiegeln(umschlag, subPasswort) {
  const pbkdf2Salt = base64ToBytes(umschlag.pbkdf2.salt);
  const depotSalt  = base64ToBytes(umschlag.depotSalt);
  const istZerfall = umschlag.kryptoVersion === CRYPTO_VERSION_ZERFALL;
  const entsiegleMit = async (pw) => {
    const masterKey = await depotMasterHkdfKey(pw, pbkdf2Salt);
    const subKey    = await deriveDepotKeyV2(masterKey, depotSalt, umschlag.depotUUID);
    // Derselbe Weg wie depotLaden: die Kryptoversion des UMSCHLAGS entscheidet den Lesepfad.
    let platz = 0, giltBis = null, vertretung = null, geheim = null;
    const inhalt = istZerfall
      ? await _zerfallLesenFassung(umschlag, subKey, { passwort: pw, bindungGelesen: (g) => { geheim = g; },
        geoeffnetUeber: (i, info) => { platz = i; giltBis = (info && info.giltBis) || null; vertretung = (info && info.vertretung) || null; } })
      : await VdCrypto.decryptDepot({ iv: umschlag.iv, ct: umschlag.ct }, subKey, _AAD_DEPOT_V2);
    // Klartext-Bindung (U2-ADR-156-Nachtrag): dieselbe Prüfung wie beim Anker. Weichen die Fremdfelder ab, werden sie beim
    // Neuversiegeln nicht mitgebunden.
    const bindungBefund = await _klartextBindungPruefen(umschlag, geheim);
    // Der Master bleibt (RAM, nicht extrahierbar), weil das Neuversiegeln denselben Speicherweg nimmt wie jedes Depot
    // (_depotV4Schreiben, Adress-Schlüssel aus dem Master) — auch ein V3-Bestand wird so beim nächsten Speichern V4.
    // `platz` ≠ 0: über das Fach eines Empfängerkreises geöffnet — nur ein Ausschnitt, darf NIE zurückgeschrieben werden.
    return { inhalt, subKey, masterKey, platz, giltBis, vertretung, bindungBefund };
  };
  // B1 L4 (NFC, Variante B): erst NFC; bei GCM-Fehler GENAU EIN NFD-Fallback, wenn NFD ≠ NFC — gleich, in welcher Form getippt
  // wurde (Entscheid 18.10.2026, Kryptografie; s. depotLaden).
  const nfc = normalizePassword(subPasswort);
  try {
    return await entsiegleMit(nfc);                              // Versuch 1 (NFC)
  } catch (e1) {
    if (e1 && e1.code === 'fach-abgelaufen') throw e1;            // die Tür passte — kein zweiter Versuch (U2-ADR-452)
    if (typeof subPasswort !== 'string') throw e1;
    const nfd = subPasswort.normalize('NFD');
    if (nfd === nfc) return await _pwKanonRueckfall(nfc, e1, entsiegleMit);   // PASSWORT-TRENNZEICHEN, wie depotLaden
    const r = await entsiegleMit(nfd);                          // Versuch 2 (NFD) — wirft bei echtem Falschpasswort
    // Versionstor: ein Sub aus einer neueren Fassung wird zum Lesen geöffnet, aber nicht neu versiegelt — ein älterer
    // Kern schriebe es in SEINEM Umschlagformat und verlöre, was die neuere Fassung im Umschlag trägt.
    if (_istNeuereFassung(r.inhalt)) return { inhalt: r.inhalt, subKey: r.subKey, reEncryptUmschlag: null, platz: r.platz, giltBis: r.giltBis, vertretung: r.vertretung, bindungBefund: r.bindungBefund };
    // Erfolg über Fallback: unter NFC neu versiegeln — GLEICHE depotUUID + Salts (nur frischer iv/ct
    // unter dem NFC-Schlüssel), damit die Eintrags-Identität stabil bleibt. Der NFC-Sub-Key geht in
    // die RAM-Session (auch In-Sub-Saves schreiben dann NFC); der neue Umschlag ersetzt e.umschlag
    // und persistiert beim nächsten Anker-Save.
    const masterNfc = await depotMasterHkdfKey(nfc, pbkdf2Salt);
    const subKeyNfc = await deriveDepotKeyV2(masterNfc, depotSalt, umschlag.depotUUID);
    let reEncryptUmschlag;
    if (r.platz !== 0) {
      reEncryptUmschlag = null;   // über ein Fach geöffnet: nur ein Ausschnitt — nichts neu schreiben
    } else {
      // 23.09.2026: derselbe Speicherweg wie jedes Depot — MIT den Fächern aus dem Inhalt (vorher `faecher: []`,
      // die Fächer gingen hier verloren; U2-ADR-235 hatte das als „dokumentiert, nicht gebaut" stehen lassen).
      const fremd = _subFremdfelderGeprueft(umschlag, r.bindungBefund);
      const neu = await _depotV4Schreiben(r.inhalt, { hkdfKey: masterNfc, pbkdf2Salt, depotSalt, depotUUID: umschlag.depotUUID }, fremd);
      reEncryptUmschlag = Object.assign(fremd, neu);
    }
    return { inhalt: r.inhalt, subKey: subKeyNfc, reEncryptUmschlag, masterKey: masterNfc, platz: r.platz, giltBis: r.giltBis, vertretung: r.vertretung, bindungBefund: r.bindungBefund };
  }
}
/* Klartext-Bindung beim Neuversiegeln eines Sub-Depots: es gilt der ALTE fremdHash. Weichen die Fremdfelder ab, werden sie NICHT
   neu gebunden — sonst würde ein eingeschleustes Feld beim Neuversiegeln „gewaschen“ und wäre danach gültig gebunden. */
function _subFremdfelderGeprueft(umschlag, befund) {
  const fremd = (befund && befund.fremdAbweichung) ? {} : _umschlagUnbekannteFelder(umschlag);
  // S8 (30.10.2026): jedes neu versiegelte Sub-Depot trägt das Kennzeichen, auch eines, das es noch nicht hatte. Das ist kein
  // Waschen — der Kern setzt hier seinen eigenen Wert, keinen aus der Datei.
  fremd[UMSCHLAG_ART_FELD] = UMSCHLAG_ART_SUB;
  return fremd;
}
