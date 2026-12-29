/* DER DATENSATZ ALS TEXT — derselbe für „Als Datensatz sichern“ und „Als QR zeigen“, damit beide Wege zeichengleich tragen. */
function antwortDatensatzText(ds) { return JSON.stringify(ds, null, 2); }
/* ALS QR ZEIGEN (28.11.2026): der Datensatz zeichengleich als Serie „Teil i von n“, zerlegt mit dem Zerleger des Kerns (Bereich
   QR-TEILE) und mit derselben Grenze an Teilen. Nur Anzeige, kein Download: T-A-03 bleibt bei genau einem Download-Pfad. Die
   Lese-App liest die Serie selbst wieder ein (qrTeilAufnehmen → verarbeiteDatei → dasselbe Antwort-Blatt). Über der Grenze oder
   ohne QR-Bibliothek: der Hinweis auf die Datei. Probe: tests/lese-antwort-qr.test.js. */
function antwortQrSerie(ds) {
  if (!ds || typeof ds !== 'object') return null;
  const teile = KERN_QR_TEILE.qrTeilePacken(antwortDatensatzText(ds));
  if (!teile.length || teile.length > KERN_QR_TEILE.TEILE_MAX) return null;
  return teile;
}
/* The cell size of a QR image, px per module, is a measure of the appearance module (`qrCell`). Without the measure, or
   with a smaller one, QR_CELL_MIN is drawn. Tests: tests/ui-measures-breakpoints-qr.test.js, tests/mit-modul/qr-images-read-back.test.js. */
const QR_CELL_MIN = 4;   // px per module, a protective limit of the core: no module, built in or loaded, draws a smaller code
function qrCell() { return Math.max(QR_CELL_MIN, Math.round(uiMeasure('qrCell'))); }
function qrImageAddress(qr) { const cell = qrCell(); return qr.createDataURL(cell, KERN_QR_TEILE.RUHEZONE_MODULE * cell); }
function _antwortQrBildAdresse(rahmen) {
  if (typeof qrcode !== 'function') return null;
  const q = qrcode(0, 'M');
  q.addData(String(rahmen));
  q.make();
  return qrImageAddress(q);
}
/* Das Modell der Anzeige, ohne DOM prüfbar: je Teil Bild-Adresse, Unterschrift und Alternativtext, oder zuGross. */
function antwortQrModell(ds) {
  const teile = antwortQrSerie(ds);
  const bilder = teile ? teile.map((t) => _antwortQrBildAdresse(t.rahmen)) : null;
  if (!teile || bilder.some((b) => !b)) return { zuGross: true, teile: [] };
  const text = (vorlage, t) => vorlage.replace('{i}', String(t.index)).replace('{n}', String(t.gesamt));
  return { zuGross: false, teile: teile.map((t, i) => ({ index: t.index, bild: bilder[i], unterschrift: text(STRINGS.antwortQrTeil, t), alt: text(STRINGS.antwortQrBild, t) })) };
}
/* Die Anzeige mit DOM-Knoten, ohne HTML-Senke: Texte über textContent, Bilder über src (data:image/gif). */
function antwortQrZeigen(ziel, ds) {
  if (!ziel) return;
  while (ziel.firstChild) ziel.removeChild(ziel.firstChild);
  const m = antwortQrModell(ds);
  const p = document.createElement('p');
  if (m.zuGross) { p.className = 'klartext-warn'; p.id = 'antwort-qr-zu-gross'; p.textContent = STRINGS.antwortQrZuGross; ziel.appendChild(p); return; }
  p.className = 'hint'; p.id = 'antwort-qr-hilfe'; p.textContent = STRINGS.antwortQrHilfe; ziel.appendChild(p);
  const raster = document.createElement('div');
  raster.className = 'qr-serie';
  for (const t of m.teile) {
    const fig = document.createElement('figure');
    fig.className = 'qr-serie-teil'; fig.setAttribute('data-qr-teil', String(t.index));
    const img = document.createElement('img');
    img.className = 'qr-serie-bild'; img.src = t.bild; img.alt = t.alt;
    const cap = document.createElement('figcaption');
    cap.textContent = t.unterschrift;
    fig.appendChild(img); fig.appendChild(cap); raster.appendChild(fig);
  }
  ziel.appendChild(raster);
}
/* ══ PDF-ANHANG-SCHREIBER — zeichengleich aus vivodepot.html (_pdfAnhangEinbetten samt Helfern), Gleichlauf-Probe
   tests/lese-antwort-pdf.test.js. Das PDF/A-3-Anhang-Minimum des Kerns: EmbeddedFile, Filespec mit /AFRelationship, Namensbaum und
   /AF am Katalog. Ein volles PDF/A-3b wird nicht behauptet. ══ */
function _pdfUtf8AlsBinaerstring(text) {
  const bytes = ArrayBuffer.isView(text) ? text : new TextEncoder().encode(String(text == null ? '' : text));
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}
function _pdfTextString(text) {
  const s = String(text == null ? '' : text);
  let hex = 'FEFF';
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  return '<' + hex + '>';
}
function _pdfModDatum(datum) {
  const d = datum || new Date();
  const teil = (n) => String(n).padStart(2, '0');
  return 'D:' + d.getUTCFullYear() + teil(d.getUTCMonth() + 1) + teil(d.getUTCDate())
    + teil(d.getUTCHours()) + teil(d.getUTCMinutes()) + teil(d.getUTCSeconds()) + "+00'00'";
}
function _pdfAnhangEinbetten(doc, inhalt, dateiname, beziehung, beschreibung, mime) {
  if (!doc || !doc.internal || !doc.internal.events) return;
  if (!doc.__vdAnhaenge) {
    doc.__vdAnhaenge = [];
    const modDatum = _pdfModDatum();
    doc.internal.events.subscribe('putAdditionalObjects', () => {
      for (const a of doc.__vdAnhaenge) {
        a.embeddedFileObjId = doc.internal.newObject();
        doc.internal.out('<<');
        doc.internal.out('/Type /EmbeddedFile');
        doc.internal.out('/Subtype /' + String(a.mime || 'application/json').replace(/[^A-Za-z0-9.+-]/g, (z) => '#' + z.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')));   // '/' als #2F (PDF-Namensregel)
        doc.internal.out('/Length ' + a.binaer.length);
        doc.internal.out('/Params << /Size ' + a.binaer.length + ' /ModDate (' + modDatum + ') >>');
        doc.internal.out('>>');
        doc.internal.out('stream');
        doc.internal.out(a.binaer);
        doc.internal.out('endstream');
        doc.internal.out('endobj');

        a.filespecObjId = doc.internal.newObject();
        doc.internal.out('<<');
        doc.internal.out('/Type /Filespec');
        doc.internal.out('/F ' + _pdfTextString(a.dateiname));
        doc.internal.out('/UF ' + _pdfTextString(a.dateiname));
        doc.internal.out('/EF << /F ' + a.embeddedFileObjId + ' 0 R >>');
        if (a.beziehung) doc.internal.out('/AFRelationship /' + (a.beziehung === 'quelle' ? 'Source' : a.beziehung));   // 'quelle': die Datei, aus der das PDF entstand
        if (a.beschreibung) doc.internal.out('/Desc ' + _pdfTextString(a.beschreibung));
        doc.internal.out('>>');
        doc.internal.out('endobj');
      }
    });
    doc.internal.events.subscribe('putCatalog', () => {
      const fertig = doc.__vdAnhaenge.filter((a) => a.filespecObjId != null);
      if (!fertig.length) return;   // Ereignis-Reihenfolge verletzt — nichts Falsches ausgeben
      const sortiert = fertig.slice().sort((x, y) => (x.dateiname < y.dateiname ? -1 : x.dateiname > y.dateiname ? 1 : 0));
      doc.internal.out('/Names << /EmbeddedFiles << /Names [ '
        + sortiert.map((a) => _pdfTextString(a.dateiname) + ' ' + a.filespecObjId + ' 0 R').join(' ') + ' ] >> >>');
      doc.internal.out('/AF [ ' + fertig.map((a) => a.filespecObjId + ' 0 R').join(' ') + ' ]');
    });
  }
  doc.__vdAnhaenge.push({ dateiname: String(dateiname), beziehung: beziehung || null, beschreibung: beschreibung || null,
    binaer: _pdfUtf8AlsBinaerstring(inhalt), mime: mime || null, embeddedFileObjId: null, filespecObjId: null });
}
/* ══ ENDE PDF-ANHANG-SCHREIBER ══ */
/* Feste Angaben der Formate (Modul `formatZuordnung`, Tabelle `format-angaben`), dieselbe Tabelle wie im Kern. Im Quelltext ist der Platz
   leer; der Bau setzt nur die Tabellen ein, die die Lese-App liest. formatAngaben und pdfAnhangBeziehung sind zeichengleich die des Kerns.
   Ohne Modul oder ohne gültige Angabe entsteht das PDF trotzdem, der Anhang nennt dann keine Beziehung. */
/* AB_WERK_FORMAT_ZUORDNUNGEN:BEGIN */
const AB_WERK_FORMAT_ZUORDNUNGEN = Object.freeze([]);
/* AB_WERK_FORMAT_ZUORDNUNGEN:END */
function formatZuordnung(kennung) {
  const m = AB_WERK_FORMAT_ZUORDNUNGEN.find((x) => x && x.modulTyp === 'formatZuordnung' && x.zuordnung === kennung);
  return (m && m.zeilen && typeof m.zeilen === 'object') ? m.zeilen : [];
}
function formatAngaben(format) {
  const t = formatZuordnung('format-angaben');
  return (!Array.isArray(t) && _eigenerWert(t, format)) || {};
}
function pdfAnhangBeziehung() {
  const b = formatAngaben('pdf').anhangBeziehung;
  return typeof b === 'string' && /^[A-Za-z]+$/.test(b) ? b : null;
}
/* ══ ERSCHEINUNGSBILD FÜR DIE PDF-SCHRIFT — in der Quelldatei leer. Der Bau setzt die Schriften des Erscheinungsbild-Moduls aus dem Rezept
   ein (tools/lib/produkt-text-erzeugen.js, nur Typ, Kennung, Schriften und Rückfallfamilie) und hält ohne Modul an. Die Schriftregeln und die Formprüfung
   darunter erzeugt tools/build-pdf-schrift-lesen.js aus dem Kern (landung-vorbereiten); nicht von Hand ändern. ══ */
/* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:BEGIN */
const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = null;
/* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:END */
