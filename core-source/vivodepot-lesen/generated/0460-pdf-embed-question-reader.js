/* PDF-EINBETTEN-FRAGE-LESEN:BEGIN — generierter Bereich (tools/build-pdf-schrift-lesen.js); Quellen: vivodepot.html, Textsatz-Modul de */
function PDF_EINBETTEN_FRAGE_LESEN(STRINGS, ui, pdfBlobGeprueft) {
/* DIE FRAGE NACH DEM EINBETTEN (U2-ADR-476, 18.10.2026; seit 30.11.2026 an der
   einen Stelle für alle PDF-Erzeuger). Vor jeder PDF-Ausgabe fragt die App, ob die Angaben zusätzlich als lesbare Datei im PDF
   liegen sollen. „Ja“ (PDF_ZWECK_AUFBEWAHREN) behält die Anhänge (PDF/A-3b), „Nein“ (PDF_ZWECK_HOCHLADEN) nimmt alle heraus, auch
   die Bedingung (PDF/A-2b; _pdfArchivfassungInstallieren wählt den Teil selbst). Die Namen der Konstanten und Textschlüssel stammen
   aus der früheren Zweckfrage (01.10.2026) und bleiben, damit Module und Proben gleich bleiben.
   10 MB ist der Zielwert der Datei ohne Anhänge, keine Zusicherung gegenüber einer Stelle: darüber steht ein sichtbarer Hinweis.
   Eine Vorgabe beantwortet die Frage nur, wo die Person schon gefragt wurde oder ein Werkzeug oder eine Probe aufruft; ohne
   ui.modal gilt „Ja“. Abbrechen löst mit null auf, dann entsteht keine Datei. */
const PDF_ZWECK_AUFBEWAHREN = 'aufbewahren';
const PDF_ZWECK_HOCHLADEN = 'hochladen';
const PDF_HOCHLADEN_ZIEL_BYTES = 10 * 1024 * 1024;
function _pdfZweckErfragen(vorgabe) {
  if (vorgabe === PDF_ZWECK_AUFBEWAHREN || vorgabe === PDF_ZWECK_HOCHLADEN) return Promise.resolve(vorgabe);
  if (typeof ui === 'undefined' || !ui.modal) return Promise.resolve(PDF_ZWECK_AUFBEWAHREN);
  return new Promise((resolve) => {
    ui.modal({
      titel: STRINGS.pdfZweckTitel,
      // Der Nutzen als Aufklapper (18.10.2026: wer nur ausdruckt, braucht es nicht; Muster statt Erklärtext).
      koerperHTML: '<p data-pdf-zweck>' + escapeHTML(STRINGS.pdfZweckText) + '</p>'
        + '<details data-pdf-zweck-nutzen><summary class="vd-aufklapper">' + escapeHTML(STRINGS.pdfZweckNutzenTitel) + '</summary><p>'
        + escapeHTML(STRINGS.pdfZweckNutzenText) + '</p></details>',
      primaerLabel: STRINGS.pdfZweckAufbewahren,
      onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); resolve(PDF_ZWECK_AUFBEWAHREN); },
      zweitAktion: { label: STRINGS.pdfZweckHochladen, handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); resolve(PDF_ZWECK_HOCHLADEN); } },
      onAbbrechen: () => resolve(null),
    });
  });
}
function _pdfMitDatenfassung(zweck) { return zweck !== PDF_ZWECK_HOCHLADEN; }
/* Jeder PDF-Erzeuger holt die Bytes seiner Ausgabe HIER, nie direkt über pdfBlobGeprueft (Probe tests/pdf-einbetten-frage.test.js).
   Gefragt wird nur, wenn das PDF etwas eingebettet trägt; sonst gäbe es nichts zu entscheiden.
   EINE FRAGE JE AUSGABEVORGANG (30.11.2026): Entstehen in einem Vorgang mehrere PDF (die KBV-PKA-Kette, im Anlass das Blob zum
   Öffnen und das zum Speichern), gibt der Vorgang statt einer Vorgabe einen pdfAusgabeVorgang() mit. Das erste PDF fragt, jedes
   weitere nimmt dieselbe Antwort, auch ein Abbrechen. */
function pdfAusgabeVorgang(vorgabe) { return { vorgabe, antwort: null }; }
async function pdfAusgabeBlob(doc, vorgabe) {
  const anhaenge = doc && Array.isArray(doc.__vdAnhaenge) ? doc.__vdAnhaenge : [];
  const vorgang = vorgabe && typeof vorgabe === 'object' ? vorgabe : null;
  if (vorgang && !vorgang.antwort && anhaenge.length) vorgang.antwort = _pdfZweckErfragen(vorgang.vorgabe);
  const zweck = !anhaenge.length ? PDF_ZWECK_AUFBEWAHREN : await (vorgang ? vorgang.antwort : _pdfZweckErfragen(vorgabe));
  if (!zweck) return null;
  if (!_pdfMitDatenfassung(zweck)) anhaenge.length = 0;
  if (doc && !_pdfSpaetZeichnen(doc, _pdfMitDatenfassung(zweck))) return null;
  return _pdfHochladenGroessePruefen(pdfBlobGeprueft(doc), zweck);
}
/* Was ein PDF erst nach der Einbett-Frage zeichnet: der QR eines Blatts (pdfQrBlockZeichnen) nur mit der Datenfassung (sagt die
   Person Nein, trägt auch der QR keine Daten), danach ein wartender Fuß. Dasselbe prüft die Schriftprüfung wie vor der Frage
   (PDF/A, U2-ADR-263): bei einer Lücke im spät Gezeichneten false, und es entsteht keine Datei. */
function _pdfSpaetZeichnen(doc, mitDaten) {
  const luecken = (doc._pdfSchriftLuecken || []).length;
  if (mitDaten && Array.isArray(doc.__vdQrSpaeter)) { const letzte = _pdfSeitenZahl(doc); for (const schritt of doc.__vdQrSpaeter) schritt(); doc.setPage(letzte); }
  if (typeof doc.__vdFussSpaeter === 'function') doc.__vdFussSpaeter();
  if (Array.isArray(doc._pdfSchriftLuecken) && doc._pdfSchriftLuecken.length > luecken) { _pdfSchriftlueckeWarnen(_pdfSchriftLueckenBuendeln(doc)); return false; }
  return true;
}
// Der Hinweis über dem Zielwert, nur für die Fassung zum Hochladen; gibt den Blob unverändert zurück.
function _pdfHochladenGroessePruefen(blob, zweck) {
  if (zweck === PDF_ZWECK_HOCHLADEN && blob && blob.size > PDF_HOCHLADEN_ZIEL_BYTES && typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.pdfZweckGross, 'info');
  return blob;
}
return { pdfAusgabeBlob, pdfAusgabeVorgang, PDF_ZWECK_AUFBEWAHREN, PDF_ZWECK_HOCHLADEN };
}
/* PDF-EINBETTEN-FRAGE-LESEN:END */
