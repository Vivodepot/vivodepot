/* Die Person löscht die Angaben eines verwaisten Bereichs selbst (Entscheidung 23.08.2026: sie entscheidet den Umgang; die
   Anwendung zeigt den Stand und stellt die Wege bereit, ohne Vorauswahl). Nur über die Rückfrage, nie von selbst. */
function verwaisteAngabenLoeschen(id) {
  if (!data || !data.bereicheVerwaist || !data.bereicheVerwaist[id]) return false;
  delete data.bereicheVerwaist[id];
  if (data.bereicheVerwaistIdentitaet) delete data.bereicheVerwaistIdentitaet[id];
  return true;
}
/* ── EINE Ausgabeschicht statt vier (K8, K8/S9, 09.08.2026) ────────────────────────
   Vorher: je Dokument eine eigene Ausgabefunktion +
   die vier *DokumentOeffnen()-Overlays waren fast identische Kopien (Zug-0-Messung:
   10 von 19/17/17/16 Zeilen wortgleich in *HTML, ~12 von 20/15/20/20 in *Oeffnen — der Rest
   war die eigentliche, legitime Varianz). Diese eine Schicht liest die Varianz deklarativ aus
   `VORSORGE_MODUL_BY_ID[modulId].dokAusgabe`, die Engine (`modulDokumentAbschnitte`) blieb
   unverändert. Byte-Nachweis gegen die alten vier: die K8-Probe der Byte-Gleichheit. */
// Erbschein-Vorbereitungsauszug (27.08.2026): eigener Baustein, damit dokumentHTML()
// testbar bleibt, ohne die ganze Registry-Auflösung zu durchlaufen. `da.unterschrift:false` +
// `da.unterschriftErsatzHinweis` ersetzen den sonst immer gerenderten Signatur-Block — für Module,
// die nicht eigenhändig unterschrieben werden (der Erbschein-Auszug ersetzt die eidesstattliche
// Versicherung nicht, § 2356 BGB verlangt sie persönlich vor Gericht/Notar). OHNE das Flag
// (alle sechs Bestandsmodule) bleibt das Verhalten byte-identisch zu vorher — s. K8-Byte-Gleichheit.
function dokSignaturHTML(da) {
  if (da.unterschrift === false) {
    return '<section class="pv-dok-abschnitt pv-dok-sig-ersatz"><p>' + escapeHTML(da.unterschriftErsatzHinweis) + '</p></section>';
  }
  // `unterschriftZeilen` ist KEIN Schlüssel von LOGIK_DOK_AUSGABE_SCHLUESSEL — ein eingelassenes
  // logikModul-Bundle (unterschrift:true, der Normalfall) trägt es nie, nur die alten eingebauten
  // Module (documentEngine('pv') & Co., feste JS-Literale). Ohne Rückfall wirft `.map` auf `undefined` für
  // JEDES logikModul ohne unterschrift:false — dieselbe Fehlerklasse wie Bug 1 (PDF-Pfad),
  // hier am HTML-Pfad. Ein Bestandsmodul mit echten `unterschriftZeilen` bleibt unverändert
  // (K8-Byte-Gleichheit).
  const zeilen = (Array.isArray(da.unterschriftZeilen) && da.unterschriftZeilen.length) ? da.unterschriftZeilen : [STRINGS.unterschriftLabel];
  return '<section class="pv-dok-abschnitt pv-dok-sig"><h2>' + escapeHTML(STRINGS.dokSigAbschnittTitel) + '</h2>'
     + '<p class="pv-line">' + escapeHTML(labelAlone(STRINGS.dokOrtDatumLabel)) + '&nbsp; ' + escapeHTML(uiWritingLine('writingLinePlace')) + '</p>'
     + zeilen.map(label => '<p class="pv-line">' + escapeHTML(labelAlone(label)) + '&nbsp; ' + escapeHTML(uiWritingLine('writingLineName')) + '</p>').join('')
     + '</section>';
}
