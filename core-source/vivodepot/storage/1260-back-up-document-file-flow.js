// Als Datei sichern — PDF, über denselben Weg wie jeder andere Export (dateiAusgeben). Bis zum
// „Nur PDF" (10.08.2026) trug diese Funktion einen dritten Parameter `format`
// ('pdf'/'html') — der HTML-Zweig ist entfernt, s. Vermerk bei `drawDocumentSheet` oben.
async function flowDokumentDateiSichern(modulId, zeilenId, zweckVorgabe) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info');
    return 'kein-jspdf';
  }
  let sheet;
  try { sheet = _dokumentPdfMitPruefung(modulId, zeilenId); } catch (e) { return _documentBoxesMissing(e); }
  const { doc, funde } = sheet;   // U2-ADR-263
  if (funde.length) { _pdfSchriftlueckeWarnen(funde); return 'schrift-luecke'; }
  const blob = await pdfAusgabeBlob(doc, zweckVorgabe);
  if (!blob) return 'abgebrochen';
  const weg = await dateiAusgeben(blob, _dokumentDateiname(modulId, 'pdf'), 'application/pdf');
  if (weg !== 'abgebrochen' && weg !== 'vorschau' && typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.exportFertig, 'ok');
  return weg;
}
