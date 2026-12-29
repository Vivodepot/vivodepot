/* Die englische Fassung der Zusicherungs-Sätze und der Lese-App-eigenen Oberfläche (vormals zwei Tabellen im Kern und die Region
   LESE-TEXTSATZ) steht seit 23.12.2026 im englischen Ab-Werk-Textsatz-Modul der Lese-App, nicht im Kern. VERTRAUENSWÜRDIG bleibt
   sie aus demselben Grund wie vorher: sie kommt ab Werk (vom Bau in die Datei gesetzt), nie aus einer geladenen Datei. Ein Depot- oder Fremdmodul
   überschreibt ihre Zusicherungs- und Schutzsätze nicht (textsatzModulPruefen, unverändert); nur die Quelle des Originals wechselt.
   Jeder Schlüssel aus ZUSICHERUNGS_SCHLUESSEL_LESEN hat dort genau einen Eintrag: tests/zusicherungen-de-en-ratsche.test.js. */
/* U2-ADR-334 — die Beschriftung eines ANGEDOCKTEN Bereichs erreicht den Empfänger in seiner
   Sprache. Wörtlicher Spiegel von `_istBereichLabelKennung` im Kern, mit derselben Sperre.

   WARUM DAS NÖTIG IST, und es ist kein Randfall: seit U2-ADR-323 erscheinen angedockte Bereiche
   beim Empfänger — mit der Beschriftung aus dem Modul. Die Sprachachse ist offen: Englisch,
   Arabisch, Georgisch, Chinesisch, afrikanische Sprachen. Für keine davon ist ein deutscher
   Bereichsname „die falsche Sprache" — er ist für die Empfängerin UNLESBAR. Die Schreibrichtung
   wendet die Lese-App längst an (`textsatzSchreibrichtungAnwenden`); nur der Name blieb deutsch.

   DER RIEGEL IST DIE LETZTE ZEILE, und sie ist der Kern der Sache: die Kennung darf KEINE
   eingebaute Bereichs-ID sein. Ein Modul beschriftet den Bereich, den es selbst mitgebracht hat —
   niemals einen eingebauten wie identity, health oder advanceCare. `BEREICH_IDS_EINGEBAUT_LESEN` ist aus `SEKTOREN`
   abgeleitet und nicht danebengepflegt (U2-ADR-323): weicht der native Bestand, weicht die Sperre
   mit, statt Module aus ihrem eigenen Bereich auszusperren.

   WARUM DIESE WEITUNG ERST JETZT VERANTWORTBAR IST: bis U2-ADR-331 konnte ein fremdes Modul in
   einer nicht eingebauten Sprache die Sätze überschreiben, mit denen die Anwendung über ihren
   eigenen Zustand spricht. Den Kennungsraum in diesem Zustand zu öffnen, hätte die schärfere
   Lücke geweitet statt die harmlosere zu schließen. Erst schließen, dann weiten. */
/* B3 (16.09.2026, U2-ADR-398) — Spiegel der vier Kennungsformen, die der Kern für angedockte,
   nicht eingebaute Bereiche annimmt (`_istSektionLabelKennung`, `_istBereichsErsatzFeldKennung`,
   `_istModulfeldKennung`, `_istModuloptionKennung` in vivodepot.html). Ohne sie verwarf die
   Lese-App aus einem englischen Sprachmodul jede Feld-, Sektions- und Optionsbeschriftung eines
   Pro-Bereichs als `unbekannt`, und die Empfängerin las sie deutsch. Dieselbe Grenze: keine
   dieser Formen trifft einen eingebauten Bereich; Arten nur `label` und `hint`. */
const _SEKTION_ID_FORM_LESEN = /^[a-z][a-z0-9-]{0,39}$/;
const _BEREICHSERSATZ_FELD_ID_FORM_LESEN = /^[a-z][a-z0-9_]{0,39}$/;
const _MODULFELD_KENNUNG_LESEN = /^[a-z][a-zA-Z0-9_-]*\.tpl_[a-z0-9_]+(\/tpl_[a-z0-9_]+)?\.([a-zA-Z]+)$/;
const _MODULOPTION_KENNUNG_LESEN = /^([a-z][a-zA-Z0-9_-]*)\.tpl_[a-z0-9_]+\/[a-z][a-zA-Z0-9_]*\.([a-zA-Z]+)$/;
function _istAngedocktTextKennungLesen(kennung) {
  if (typeof kennung !== 'string') return false;
  /* Die Identität trägt in Pro eine eigene Fassung mit der Gruppe „Die Firma“ aus der Datei: auch ihre Zusatzfelder sind Texte eines Bereichs aus der Datei. */
  const fremd = (id) => _BEREICH_ID_FORM_LESEN.test(id) && (BEREICH_IDS_EINGEBAUT_LESEN.indexOf(id) < 0 || id === _identitaetIdLesen());
  const art = (a) => a === 'label' || a === 'hint';
  const mf = _MODULFELD_KENNUNG_LESEN.exec(kennung);
  if (mf && art(mf[2]) && (!mf[1] || fremd(kennung.slice(0, kennung.indexOf('.'))))) return true;
  const mo = _MODULOPTION_KENNUNG_LESEN.exec(kennung);
  if (mo && art(mo[2]) && fremd(mo[1])) return true;
  if (kennung.endsWith('.einfuehrungstext')) return fremd(kennung.slice(0, -'.einfuehrungstext'.length));   // die Einführung eines Bereichs aus der Datei
  if (!kennung.endsWith('.label')) return false;
  const kopf = kennung.slice(0, -'.label'.length);
  const raute = kopf.indexOf('#');
  if (raute >= 0) return fremd(kopf.slice(0, raute)) && _SEKTION_ID_FORM_LESEN.test(kopf.slice(raute + 1));
  const punkt = kopf.indexOf('.');
  if (punkt >= 0) return fremd(kopf.slice(0, punkt)) && _BEREICHSERSATZ_FELD_ID_FORM_LESEN.test(kopf.slice(punkt + 1));
  return false;
}
function _istBereichLabelKennungLesen(kennung) {
  if (typeof kennung !== 'string') return false;
  if (!kennung.endsWith('.label')) return false;
  const id = kennung.slice(0, -'.label'.length);
  return _BEREICH_ID_FORM_LESEN.test(id) && BEREICH_IDS_EINGEBAUT_LESEN.indexOf(id) < 0;
}
/* INHALTE KOMMEN AUS MODULEN (23.12.2026, Entscheidung 19.12.2026 „Alles raus aus dem Kern“), wie im Kern: modulTyp `inhalt`, `inhalt` =
   Kennung der Tabelle, `eintraege` = die Daten. Der Bau setzt sie aus dem Rezept in den Steckplatz (tools/lib/lese-fertigen.js, je Produkt
   tools/produkt-konfektionieren.js) und bricht ab, wenn eine hier gelesene Tabelle fehlt; aus einer geöffneten Datei führt kein Weg hierher.
     lese-bereiche     Bereiche, Abschnitte und Felder, erzeugt aus dem Kern (tools/build-sektoren-lesen.js)
     lese-kennungen    der Kennungsraum der Beschriftungen, erzeugt aus dem Kern (tools/build-textsatz-eingebaut-lesen.js)
     lese-altbestand   welche Angaben älterer Dateien wohin gehören, nur für die Lese-App
   Die übrigen Tabellen sind die Module des Kerns (tools/inhalt-module/). Ohne Module zeigt die Lese-App die Bereiche einer Datei mit
   Kennung und Inhalt (_bereicheNichtAngewandtLesen) und stellt eine ältere Datei nicht um (_umzugsModuleDa).
   Probe: tests/lese-app-inhalte-nur-aus-modul.test.js. */
