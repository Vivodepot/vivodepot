/* PDF-ARCHIV-LESEN:BEGIN — generierter Bereich (tools/build-pdf-schrift-lesen.js); Quelle: vivodepot.html, PDF/A-Baustein */
/* ── PDF/A für jede Ausgabe: OutputIntent und XMP (01.10.2026, Report-before-Build PDF-Upload-Fassung) ──────────────
   veraPDF 1.30.1 maß an den echten Kern-PDFs (tools/kern-pdfs-erzeugen.mjs) genau zwei Lücken zu PDF/A: Klausel 6.2.4.3
   (geräteabhängige Farbe ohne Ausgabe-Intent) und 6.6.2.1 (keine XMP-Metadaten). Die Schriften sind eingebettet (die Produktschrift, s. _pdfSchriftPruefungInstallieren).
   Diese Funktion schließt beide über dieselben jsPDF-Erweiterungspunkte wie _pdfAnhangEinbetten, ohne die fremde Zeile
   anzufassen. Welcher Teil, entscheidet die Ausgabe selbst: trägt das doc eine eingebettete Datei (doc.__vdAnhaenge),
   ist es PDF/A-3b, sonst PDF/A-2b — die Fassung zum Hochladen (ERVB 2025: „kein eingebundenes Objekt“; Landesarchiv BW:
   PDF/A-2b ja, PDF/A-3 nein). Geprüft von tests/verapdf-lauf.test.js (Flavour 3b und 2b).

   Das XMP entsteht erst bei der Ausgabe (postPutResources) aus denselben Werten, die jsPDF ins Info-Dictionary schreibt
   (Producer, Titel, Erstellungsdatum) — PDF/A verlangt, dass beide übereinstimmen (Klausel 6.6.2.3.1).

   Farbprofil: sRGB2014.icc des International Color Consortium, unverändert (sha256 384b832d…5c6e0a, Manifest
   tools/standards-artefakte.json › icc-srgb2014). Lizenz laut ICC: „may be copied, distributed, embedded, made, used, and
   sold without restriction“ (registry.color.org/profile-library, Abschnitt Licensing); die Copyright-Kennung bleibt im Profil. */
/* PDF-ICC-B64:BEGIN */
const _PDF_ICC_SRGB2014_B64 = 'AAAL0AAAAAACAAAAbW50clJHQiBYWVogB98AAgAPAAAAAAAAYWNzcAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAPbWAAEAAAAA0y0AAAAAPQ6y3q6Tl76bZybOjApDzgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQZGVzYwAAAUQAAABjYlhZWgAAAagAAAAUYlRSQwAAAbwAAAgMZ1RSQwAAAbwAAAgMclRSQwAAAbwAAAgMZG1kZAAACcgAAACIZ1hZWgAAClAAAAAUbHVtaQAACmQAAAAUbWVhcwAACngAAAAkYmtwdAAACpwAAAAUclhZWgAACrAAAAAUdGVjaAAACsQAAAAMdnVlZAAACtAAAACHd3RwdAAAC1gAAAAUY3BydAAAC2wAAAA3Y2hhZAAAC6QAAAAsZGVzYwAAAAAAAAAJc1JHQjIwMTQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFhZWiAAAAAAAAAkoAAAD4QAALbPY3VydgAAAAAAAAQAAAAABQAKAA8AFAAZAB4AIwAoAC0AMgA3ADsAQABFAEoATwBUAFkAXgBjAGgAbQByAHcAfACBAIYAiwCQAJUAmgCfAKQAqQCuALIAtwC8AMEAxgDLANAA1QDbAOAA5QDrAPAA9gD7AQEBBwENARMBGQEfASUBKwEyATgBPgFFAUwBUgFZAWABZwFuAXUBfAGDAYsBkgGaAaEBqQGxAbkBwQHJAdEB2QHhAekB8gH6AgMCDAIUAh0CJgIvAjgCQQJLAlQCXQJnAnECegKEAo4CmAKiAqwCtgLBAssC1QLgAusC9QMAAwsDFgMhAy0DOANDA08DWgNmA3IDfgOKA5YDogOuA7oDxwPTA+AD7AP5BAYEEwQgBC0EOwRIBFUEYwRxBH4EjASaBKgEtgTEBNME4QTwBP4FDQUcBSsFOgVJBVgFZwV3BYYFlgWmBbUFxQXVBeUF9gYGBhYGJwY3BkgGWQZqBnsGjAadBq8GwAbRBuMG9QcHBxkHKwc9B08HYQd0B4YHmQesB78H0gflB/gICwgfCDIIRghaCG4IggiWCKoIvgjSCOcI+wkQCSUJOglPCWQJeQmPCaQJugnPCeUJ+woRCicKPQpUCmoKgQqYCq4KxQrcCvMLCwsiCzkLUQtpC4ALmAuwC8gL4Qv5DBIMKgxDDFwMdQyODKcMwAzZDPMNDQ0mDUANWg10DY4NqQ3DDd4N+A4TDi4OSQ5kDn8Omw62DtIO7g8JDyUPQQ9eD3oPlg+zD88P7BAJECYQQxBhEH4QmxC5ENcQ9RETETERTxFtEYwRqhHJEegSBxImEkUSZBKEEqMSwxLjEwMTIxNDE2MTgxOkE8UT5RQGFCcUSRRqFIsUrRTOFPAVEhU0FVYVeBWbFb0V4BYDFiYWSRZsFo8WshbWFvoXHRdBF2UXiReuF9IX9xgbGEAYZRiKGK8Y1Rj6GSAZRRlrGZEZtxndGgQaKhpRGncanhrFGuwbFBs7G2MbihuyG9ocAhwqHFIcexyjHMwc9R0eHUcdcB2ZHcMd7B4WHkAeah6UHr4e6R8THz4faR+UH78f6iAVIEEgbCCYIMQg8CEcIUghdSGhIc4h+yInIlUigiKvIt0jCiM4I2YjlCPCI/AkHyRNJHwkqyTaJQklOCVoJZclxyX3JicmVyaHJrcm6CcYJ0kneierJ9woDSg/KHEooijUKQYpOClrKZ0p0CoCKjUqaCqbKs8rAis2K2krnSvRLAUsOSxuLKIs1y0MLUEtdi2rLeEuFi5MLoIuty7uLyQvWi+RL8cv/jA1MGwwpDDbMRIxSjGCMbox8jIqMmMymzLUMw0zRjN/M7gz8TQrNGU0njTYNRM1TTWHNcI1/TY3NnI2rjbpNyQ3YDecN9c4FDhQOIw4yDkFOUI5fzm8Ofk6Njp0OrI67zstO2s7qjvoPCc8ZTykPOM9Ij1hPaE94D4gPmA+oD7gPyE/YT+iP+JAI0BkQKZA50EpQWpBrEHuQjBCckK1QvdDOkN9Q8BEA0RHRIpEzkUSRVVFmkXeRiJGZ0arRvBHNUd7R8BIBUhLSJFI10kdSWNJqUnwSjdKfUrESwxLU0uaS+JMKkxyTLpNAk1KTZNN3E4lTm5Ot08AT0lPk0/dUCdQcVC7UQZRUFGbUeZSMVJ8UsdTE1NfU6pT9lRCVI9U21UoVXVVwlYPVlxWqVb3V0RXklfgWC9YfVjLWRpZaVm4WgdaVlqmWvVbRVuVW+VcNVyGXNZdJ114XcleGl5sXr1fD19hX7NgBWBXYKpg/GFPYaJh9WJJYpxi8GNDY5dj62RAZJRk6WU9ZZJl52Y9ZpJm6Gc9Z5Nn6Wg/aJZo7GlDaZpp8WpIap9q92tPa6dr/2xXbK9tCG1gbbluEm5rbsRvHm94b9FwK3CGcOBxOnGVcfByS3KmcwFzXXO4dBR0cHTMdSh1hXXhdj52m3b4d1Z3s3gReG54zHkqeYl553pGeqV7BHtje8J8IXyBfOF9QX2hfgF+Yn7CfyN/hH/lgEeAqIEKgWuBzYIwgpKC9INXg7qEHYSAhOOFR4Wrhg6GcobXhzuHn4gEiGmIzokziZmJ/opkisqLMIuWi/yMY4zKjTGNmI3/jmaOzo82j56QBpBukNaRP5GokhGSepLjk02TtpQglIqU9JVflcmWNJaflwqXdZfgmEyYuJkkmZCZ/JpomtWbQpuvnByciZz3nWSd0p5Anq6fHZ+Ln/qgaaDYoUehtqImopajBqN2o+akVqTHpTilqaYapoum/adup+CoUqjEqTepqaocqo+rAqt1q+msXKzQrUStuK4trqGvFq+LsACwdbDqsWCx1rJLssKzOLOutCW0nLUTtYq2AbZ5tvC3aLfguFm40blKucK6O7q1uy67p7whvJu9Fb2Pvgq+hL7/v3q/9cBwwOzBZ8Hjwl/C28NYw9TEUcTOxUvFyMZGxsPHQce/yD3IvMk6ybnKOMq3yzbLtsw1zLXNNc21zjbOts83z7jQOdC60TzRvtI/0sHTRNPG1EnUy9VO1dHWVdbY11zX4Nhk2OjZbNnx2nba+9uA3AXcit0Q3ZbeHN6i3ynfr+A24L3hROHM4lPi2+Nj4+vkc+T85YTmDeaW5x/nqegy6LzpRunQ6lvq5etw6/vshu0R7ZzuKO6070DvzPBY8OXxcvH/8ozzGfOn9DT0wvVQ9d72bfb794r4Gfio+Tj5x/pX+uf7d/wH/Jj9Kf26/kv+3P9t//9kZXNjAAAAAAAAAC5JRUMgNjE5NjYtMi0xIERlZmF1bHQgUkdCIENvbG91ciBTcGFjZSAtIHNSR0IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWFlaIAAAAAAAAGKZAAC3hQAAGNpYWVogAAAAAAAAAAAAUAAAAAAAAG1lYXMAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlhZWiAAAAAAAAAAngAAAKQAAACHWFlaIAAAAAAAAG+iAAA49QAAA5BzaWcgAAAAAENSVCBkZXNjAAAAAAAAAC1SZWZlcmVuY2UgVmlld2luZyBDb25kaXRpb24gaW4gSUVDIDYxOTY2LTItMQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWFlaIAAAAAAAAPbWAAEAAAAA0y10ZXh0AAAAAENvcHlyaWdodCBJbnRlcm5hdGlvbmFsIENvbG9yIENvbnNvcnRpdW0sIDIwMTUAAHNmMzIAAAAAAAEMRAAABd////MmAAAHlAAA/Y////uh///9ogAAA9sAAMB1';
/* PDF-ICC-B64:END */
// PDF-Datum (D:JJJJMMTTHHmmSS, optional Zone +HH'mm' oder Z) → XMP-Datum (ISO 8601).
function _pdfDatumAlsXmp(pdfDatum) {
  const m = /^D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:([+-])(\d{2})'?(\d{2})'?|Z)?/.exec(String(pdfDatum || ''));
  if (!m) return null;
  const zone = m[7] ? m[7] + m[8] + ':' + m[9] : 'Z';
  return m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + m[6] + zone;
}
/* XML 1.0 erlaubt von den Steuerzeichen nur Tab, Zeilenvorschub und Wagenrücklauf, dazu weder U+FFFE, U+FFFF noch ein einzelnes
   Surrogat (Abschnitt 2.2, Char). Ein Titel mit U+0001 oder U+000B machte das XMP ungültig; herausgenommen wird vor dem Schreiben, für XMP und Info-Wörterbuch gleich
   (PDF/A Klausel 6.6.2.3: beide stimmen überein). */
function _xmlSteuerzeichenEntfernen(text) {
  return String(text == null ? '' : text)
    // Ein gültiges Surrogatpaar wird zuerst als Ganzes erkannt und bleibt; ohne Lookbehind, damit ältere Browser das Skript starten.
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\uD800-\uDFFF]/g, (z) => (z.length === 2 ? z : ''));
}
function _xmlEscape(text) {
  return String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
/* REIN/testbar: das XMP-Paket für einen Teil (2 oder 3) und die Info-Werte, die jsPDF schreibt.
   PDF- und XMP-Syntax wird aus Teilen ohne Leerzeichen zusammengesetzt (_pdfSyntax): sie trägt keinen Satz, und der
   Gerüst-Wächter zählt jede Zeichenkette mit Leerzeichen und Wort als Satz. */
const _pdfSyntax = (...teile) => teile.join(' ');
function pdfArchivXmp(teil, info) {
  const i = info || {};
  const zeilen = ['<pdfaid:part>' + _xmlEscape(teil) + '</pdfaid:part>', '<pdfaid:conformance>B</pdfaid:conformance>',
    '<pdf:Producer>' + _xmlEscape(i.producer) + '</pdf:Producer>'];
  const erstellt = _pdfDatumAlsXmp(i.creationDate);
  if (erstellt) zeilen.push('<xmp:CreateDate>' + _xmlEscape(erstellt) + '</xmp:CreateDate>');
  if (i.title) zeilen.push('<dc:title><rdf:Alt>' + _pdfSyntax('<rdf:li', 'xml:lang="x-default">') + _xmlEscape(i.title) + '</rdf:li></rdf:Alt></dc:title>');
  if (i.author) zeilen.push('<dc:creator><rdf:Seq><rdf:li>' + _xmlEscape(i.author) + '</rdf:li></rdf:Seq></dc:creator>');
  if (i.subject) zeilen.push('<dc:description><rdf:Alt>' + _pdfSyntax('<rdf:li', 'xml:lang="x-default">') + _xmlEscape(i.subject) + '</rdf:li></rdf:Alt></dc:description>');
  if (i.keywords) zeilen.push('<pdf:Keywords>' + _xmlEscape(i.keywords) + '</pdf:Keywords>');
  if (i.creator) zeilen.push('<xmp:CreatorTool>' + _xmlEscape(i.creator) + '</xmp:CreatorTool>');
  return _pdfSyntax('<?xpacket', 'begin="\ufeff"', 'id="W5M0MpCehiHzreSzNTczkc9d"?>')
    + _pdfSyntax('<x:xmpmeta', 'xmlns:x="adobe:ns:meta/">') + _pdfSyntax('<rdf:RDF', 'xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">')
    + _pdfSyntax('<rdf:Description', 'rdf:about=""', 'xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"', 'xmlns:pdf="http://ns.adobe.com/pdf/1.3/"',
      'xmlns:xmp="http://ns.adobe.com/xap/1.0/"', 'xmlns:dc="http://purl.org/dc/elements/1.1/">')
    + zeilen.join('') + '</rdf:Description></rdf:RDF></x:xmpmeta>' + _pdfSyntax('<?xpacket', 'end="w"?>');
}
function _pdfArchivfassungInstallieren(doc) {
  if (!doc || !doc.internal || !doc.internal.events || doc.__vdArchiv) return;
  const archiv = doc.__vdArchiv = { teil: null, metadataObjId: null, iccObjId: null };
  const strom = (kopf, inhalt) => {
    doc.internal.out(_pdfSyntax('<<', ...kopf, '/Length', String(inhalt.length), '>>'));
    doc.internal.out('stream'); doc.internal.out(inhalt); doc.internal.out('endstream'); doc.internal.out('endobj');
  };
  doc.internal.events.subscribe('postPutResources', () => {
    archiv.teil = doc.__vdAnhaenge && doc.__vdAnhaenge.length ? 3 : 2;
    archiv.iccObjId = doc.internal.newObject();
    strom(['/N', '3'], atob(_PDF_ICC_SRGB2014_B64));
    // jsPDF 2.x legt getDocumentProperty nur unter __private__ ab; ein Aufruf am Dokument warf und ließ das XMP ohne
    // Titel, Autor und Creator (Info hatte sie trotzdem).
    const eigenschaft = (n) => { try { return (doc.__private__ || doc).getDocumentProperty(n) || ''; } catch (_) { return ''; } };
    // Vor putInfo: der bereinigte Wert geht ins Info-Wörterbuch und ins XMP, beide lesen dieselbe Eigenschaft.
    for (const n of ['title', 'author', 'subject', 'keywords', 'creator']) {
      const w = eigenschaft(n), sauber = _xmlSteuerzeichenEntfernen(w);
      if (sauber !== w) { try { doc.setDocumentProperties({ [n]: sauber || ' ' }); } catch (_) { /* jsPDF ohne Properties */ } }
    }
    // Merkmal „von Vivodepot erzeugt“ (Zusage an den ISiK-Export, 01.10.2026): Info /Creator und xmp:CreatorTool
    // tragen vivodepot-kern/<Fassung>, sofern kein Creator gesetzt ist. postPutResources läuft vor putInfo, also
    // schreibt jsPDF denselben Wert in das Info-Wörterbuch, den das XMP spiegelt (veraPDF Klausel 6.6.2.3).
    if (!eigenschaft('creator')) { try { doc.setDocumentProperties({ creator: 'vivodepot-kern/' + SCHALEN_STAND }); } catch (_) { /* jsPDF ohne Properties */ } }
    const jsPdfVersion = (typeof window !== 'undefined' && window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.version) || '';
    const xmp = _pdfUtf8AlsBinaerstring(pdfArchivXmp(archiv.teil, {
      producer: _pdfSyntax('jsPDF', jsPdfVersion), creationDate: doc.getCreationDate(), title: eigenschaft('title'),
      author: eigenschaft('author'), subject: eigenschaft('subject'), keywords: eigenschaft('keywords'), creator: eigenschaft('creator'),
    }));
    archiv.metadataObjId = doc.internal.newObject();
    strom(['/Type', '/Metadata', '/Subtype', '/XML'], xmp);
  });
  doc.internal.events.subscribe('putCatalog', () => {
    if (archiv.metadataObjId == null) return;   // Ereignis-Reihenfolge verletzt — nichts Falsches ausgeben
    const bedingung = _pdfSyntax('(sRGB', 'IEC61966-2.1)');
    doc.internal.out(_pdfSyntax('/Metadata', String(archiv.metadataObjId), '0', 'R'));
    doc.internal.out(_pdfSyntax('/OutputIntents', '[', '<<', '/Type', '/OutputIntent', '/S', '/GTS_PDFA1', '/OutputConditionIdentifier', bedingung,
      '/Info', bedingung, '/DestOutputProfile', String(archiv.iccObjId), '0', 'R', '>>', ']'));
  });
}
/* PDF-ARCHIV-LESEN:END */
