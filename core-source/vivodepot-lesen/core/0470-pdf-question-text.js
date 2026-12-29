/* DIE FRAGE NACH DEM EINBETTEN IN DER LESE-APP (U2-ADR-476, seit 30.11.2026: jede PDF-Ausgabe, auch das Antwort-PDF). Frage, Aufklapper
   und Entscheidung kommen zeichengleich aus dem Kern (Region oben); hier steht nur, was die Lese-App hineingibt: die Texte (ein
   angedocktes Sprachmodul oder der Textsatz der Datei zuerst, sonst Deutsch aus der Region), die Stelle, an der die Frage erscheint,
   und die Bytes. Ohne Stelle (#antwort-pdf-frage) gilt wie im Kern ohne ui.modal „Ja“. */
function _pdfFrageText(k) {
  const kennung = 'strings:' + k + '.text';
  const aus = textLesen(kennung);
  if (aus !== null) return aus;
  /* Ohne Text im Fach dieselbe Rückfall-Reihenfolge wie STRINGS: Englisch aus den App-eigenen Quellen (englischer Ab-Werk-Satz), dann die
     Basissprache ab Werk, sonst die Kennung. */
  let sprache = null;
  try { sprache = textsatzSpracheAktiv(); } catch (_) { sprache = null; }
  if (sprache && sprache !== _textsatzSpracheEingebaut()) {
    const en = _textsatzEnglischLesen(kennung, k);
    if (en !== null) return sprache === _textsatzRueckfallspracheLesen() ? en : _textsatzRueckfallMarkieren(kennung, en, _textsatzRueckfallspracheLesen());
  }
  const original = _abWerkTextLesen(_textsatzSpracheEingebaut(), k);
  return original !== null ? original : k;
}
function _pdfFrageStelle() {
  return typeof document !== 'undefined' && document.getElementById ? document.getElementById('antwort-pdf-frage') : null;
}
/* Die Frage erscheint unter den Knöpfen des Blatts, nicht als Fenster: die Lese-App kennt kein Fenster. Die Knöpfe tragen ihre Wahl
   als Datenattribut; ein Klick wird an der Stelle gefangen (kein Inline-Handler, CSP). */
function lesePdfFrageZeigen(o, stelle) {
  const host = stelle || _pdfFrageStelle();
  host.innerHTML = '<p class="pdf-frage-titel" id="antwort-pdf-frage-titel"><strong>' + escapeHTML(o.titel) + '</strong></p>' + o.koerperHTML
    + '<div class="sheet-aktionen">'
    + '<button type="button" class="btn btn-sek vd-knopf--neben" data-pdf-frage-wahl="abbrechen">' + escapeHTML(_pdfFrageText('btnAbbrechen')) + '</button>'
    + '<button type="button" class="btn btn-sek vd-knopf--neben" data-pdf-frage-wahl="zweit">' + escapeHTML(o.zweitAktion.label) + '</button>'
    + '<button type="button" class="btn vd-knopf--haupt" data-pdf-frage-wahl="primaer">' + escapeHTML(o.primaerLabel) + '</button></div>';
  host.hidden = false;
  const schliessen = () => { host.onclick = null; host.innerHTML = ''; host.hidden = true; };
  host.onclick = (e) => {
    const knopf = e && e.target && e.target.closest ? e.target.closest('[data-pdf-frage-wahl]') : null;
    const wahl = knopf ? knopf.getAttribute('data-pdf-frage-wahl') : null;
    if (wahl === 'primaer') o.onPrimaer(schliessen);
    else if (wahl === 'zweit') o.zweitAktion.handler(schliessen);
    else if (wahl === 'abbrechen') { schliessen(); o.onAbbrechen(); }
  };
}
const PDF_FRAGE_LESEN = PDF_EINBETTEN_FRAGE_LESEN(
  new Proxy({}, { get: (_, k) => (typeof k === 'string' ? _pdfFrageText(k) : undefined) }),
  {
    get modal() { return _pdfFrageStelle() ? lesePdfFrageZeigen : undefined; },
    toast(text) { const f = typeof document !== 'undefined' && document.getElementById ? document.getElementById('antwort-pdf-fehler') : null; if (f) { f.textContent = text; f.hidden = false; } },
  },
  (doc) => new Blob([doc.output('arraybuffer')], { type: 'application/pdf' }));
/* DAS PDF DER LESE-APP (28.11.2026): ein Blatt aus Abschnitten mit Zeilen [Bezeichnung, Wert], dazu Anhänge. Allgemein gehalten,
   damit ein weiterer Weg (etwa der Druck einer Ansicht) nur Abschnitte und Anhänge liefert. Gibt Bytes zurück; mit `ausgabe` gibt
   es das Dokument dorthin und liefert, was `ausgabe` liefert (im Download-Pfad die Frage nach dem Einbetten, PDF_FRAGE_LESEN).
   Gespeichert wird allein über den einen Download-Pfad in antwortWeitergeben. jsPDF kommt als zeichengleiche Kopie des Kern-Blocks. */
/* Die Maße des PDFs in mm (`pdf.masse.leseblatt` des Erscheinungsbilds, dieselbe Quelle wie im Kern und im Studio). Ohne Angabe gilt, was
   Blatt und PDF-Bibliothek selbst mitbringen: ein Schriftgrad für alles, eine Schriftzeile als Rand, der Rest des Blatts als Satzspiegel,
   keine Zusatzabstände, schwarze Schrift. `grad` in pt, `grau` von 0 (schwarz) bis 255 (weiß). */
function lesePdfMasse(doc) {
  const m = ERSCHEINUNGSBILD.pdf && ERSCHEINUNGSBILD.pdf.masse ? ERSCHEINUNGSBILD.pdf.masse.leseblatt : null;
  const blatt = (name, sonst) => (m && typeof m === 'object' && typeof m[name] === 'number' && m[name] >= 0 ? m[name] : sonst);
  const grad = doc.getFontSize();
  const zeile = blatt('zeile', doc.getLineHeightFactor() / doc.internal.scaleFactor);   // mm je pt Schriftgrad
  const rand = blatt('rand', grad * zeile);
  return { zeile, rand, breite: blatt('breite', doc.internal.pageSize.getWidth() - 2 * rand), unten: blatt('unten', doc.internal.pageSize.getHeight() - rand),
    grundlinie: blatt('grundlinie', 1), luft: (name) => blatt(name, 0), grad: (name) => blatt(name, grad), grau: (name) => blatt(name, 0) };
}
// Page and signs of the sheet, as in the core: `pdf.blatt` and `pdf.satzzeichen`. Without an entry the PDF library uses its own format.
// The measures of the drawing are written for one unit, so the call names it; the build holds the module (`pdf.blatt`) to it.
function _pdfPage(name, unit) {
  if (unit !== 'pt' && unit !== 'mm') throw new Error('pdf-page-unit');
  const p = ERSCHEINUNGSBILD.pdf, b = (p && p.blatt && p.blatt[name]) || {};
  return Object.assign({ unit }, b.format ? { format: b.format } : {});
}
function _pdfSign(name) { const p = ERSCHEINUNGSBILD.pdf, z = p && p.satzzeichen ? p.satzzeichen[name] : null; return typeof z === 'string' && [...z].length === 1 && PDF_SIGNS.includes(z) ? z : ''; }
/* What stands where on the sheet comes from the content module `sheet-reader`, as in the core; the drawing is that of the core (region
   below). Here only what belongs to the reading app: what must appear, the measures and the type. Tests: tests/lese-antwort-pdf.test.js. */
const SHEET_MANDATORY = _tiefEingefroren({
  "reader": {
    "additions": "end",
    "parts": { "header": ["titel", "kopf"], "each": ["abschnitte"] },
    "inner": { "abschnitte": { "paragraph": ["text"], "entries": ["zeilen"] } }
  }
});
const _SHEETS = _tiefEingefroren({ reader: inhaltAusModul('sheet-reader', 'objekt') });
const _SHEET_TEXTS = Object.freeze({ withoutEntries: () => STRINGS.leerZustand });
