
/* Wendet ein ganzes Buendel an, Bereich fuer Bereich, danach Situation fuer Situation
   (U2-ADR-308) — zwei eigenstaendige Achsen, ein gemeinsamer Aufrufer. Ein Bereich/eine
   Situation, die das Buendel nicht kennt, bleibt UNANGETASTET auf ihrem eingebauten Stand —
   ein Teil-Buendel darf nichts leeren, was es nicht ersetzt. */
/* Erzeugt einen Bereich, den es im Geruest nicht gibt, aus seinem Buendel-Eintrag
   (U2-ADR-319). Ruft NUR `buergermodulBuendelAnwenden`, und dort nur fuer die eingebettete
   Konstante — die Pruefung steht beim Aufrufer, damit sie an EINER Stelle liegt.

   NUR DAS GERUEST, NICHT DIE FELDER: die Sektionen entstehen als leere Huellen. Die Felder
   gehen danach durch `buergermodulSektorErsetzen` und damit durch `erstePartieFeldDefsPruefen`
   — derselbe Weg wie bei einem bestehenden Bereich. Wer die Felder hier gleich mitkopierte,
   umginge diese Pruefung und haette dafuer keinen Grund.

   TIEFE KOPIE, nicht die Referenz: was hier entsteht, gehoert dem Geruest und wird spaeter an
   Ort und Stelle veraendert. Bliebe es die Referenz, veraenderte der Kern das Buendel-Objekt
   mit — dieselbe Eigentumsfrage wie im Schnitt-Werkzeug (U2-ADR-317-Nachtrag). Der JSON-
   Rundlauf genuegt, weil das Buendel aus `JSON.parse` stammt und keine Funktionswerte tragen
   kann.

   BESCHRIFTUNG KOMMT NICHT AUS DEM BUENDEL: gemessen (06.09.2026) traegt das Buendel bei allen
   damals dreizehn Bereichen KEIN `label` und bei zwoelf kein `einfuehrungstext`, und auch die
   Sektionen tragen keins — die stehen im TEXTSATZ. Der Lauf unten holt sie ueber `sektor.id`
   und `sektor.id + '#' + sektion.id`, dieselben Schluessel wie beim urspruenglichen Bau. Ein
   erzeugter Bereich ohne diesen Lauf haette in der Seitenleiste „undefined" gestanden. */
/* DER RUECKWEG FUER EXPORT-BESCHRIFTUNGEN (U2-ADR-320, 06.09.2026).

   Nativ stand an jedem Export-Eintrag eine LEBENDE Referenz in den Textsatz:

     { format: 'vcard-identitaet', label: STRINGS.exportVcardLabel }
     { format: 'fhir-ips', get label() { return STRINGS.fhirExportKurz; } }

   Der Vier-Achsen-Schnitt hat den Text korrekt ins Sprach-Modul verschoben — und den Rueckweg
   nie gebaut. `tools/buergermodul-schnitt.js` hat es sogar hingeschrieben: „exporte[].label ->
   strings:exportIdentitaetLabel.text NICHT ableitbar". Die Zuordnung folgt keiner Regel
   (`vcard-identitaet` heisst `exportVcardLabel`, `fhir-ips` heisst `fhirExportKurz`), also hat
   das Werkzeug die Beschriftung fallen lassen. Solange der native Bestand die Referenz noch
   trug, fiel das nicht auf.

   WAS DIE BUERGERIN GESEHEN HAETTE: `undefined` im Export-Auswahlfenster statt „Als Kontaktkarte
   (fuer Adressbuch/Handy)". Gefunden vom Vergleich gegen den eingefrorenen nativen Bestand.

   DAS BUENDEL TRAEGT DEN SCHLUESSEL, NICHT DEN TEXT. Sonst truege das STRUKTUR-Modul Sprache,
   und die Achsen-Probe fiele hier durch: „aendere die Sprache — was sich aendert, ist
   Sprache." Aufgeloest wird zur LESEZEIT, wie beim Katalog (U2-ADR-312) und beim Bereichs-Label
   (`bereichsModulPruefen`) — ein Sprachwechsel wirkt damit sofort, ohne den Bestand anzufassen.

   `labelSchluessel` bleibt NICHT am Objekt stehen: was hier entsteht, muss dem nativen Bestand
   gleichen, und der trug `{ format, label }`. Ein zusaetzlicher Schluessel waere eine stille
   Abweichung vom eingefrorenen Massstab. */
function _exportBeschriftungenAnhaengen(sektor) {
  for (const e of (Array.isArray(sektor.exporte) ? sektor.exporte : [])) {
    if (!e || typeof e !== 'object' || typeof e.labelSchluessel !== 'string') continue;
    const schluessel = e.labelSchluessel;
    delete e.labelSchluessel;
    Object.defineProperty(e, 'label', {
      get() { return (typeof STRINGS !== 'undefined' && STRINGS) ? STRINGS[schluessel] : undefined; },
      enumerable: true, configurable: true,
    });
  }
  return sektor;
}
