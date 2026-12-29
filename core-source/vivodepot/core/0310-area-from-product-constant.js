/* Befund PRO-AB-WERK-ALS-FREMD-GERAHMT (07.10.2026): welche Bereiche aus der Back-Region AB_WERK_BEREICH_QUELLEN des PRODUKTS
   stammen — gefüllt allein vom Konfektionierer, nie aus einer Datei; der Fingerabdruck der Rezepte deckt die Region ab. Die
   Menge hält die Objekte selbst (die QUELLE, nicht die Kennung): ein Fremdmodul oder eine Mitschrift mit derselben Kennung ist
   ein anderes Objekt und bleibt fremd. Je Kennung gilt nur der Bereich, der bei der Anmeldung gewonnen hat. */
const _BEREICH_AUS_PRODUKT_KONSTANTE = new WeakSet();
let _BEREICH_AB_WERK_DES_PRODUKTS = Object.create(null);
// Verworfene Einträge des letzten Anmelde-Laufs — benannt, nicht verschwiegen.
const BEREICHS_MODUL_VERWORFEN = [];

/* U2-ADR-348 (vorläufig, 07.09.2026) — Struktur-Achse, Tausch statt Ergänzung. Native
   Bereichs-IDs, die ein `bereichsErsatz`-Block im EINGEBETTETEN Bündel wirksam herausgenommen
   hat (`buergermodulBuendelAnwenden`, s. dort). GERÜST-Feld, kein `data`-Feld: die Konfektio-
   nierung ist beim Booten entschieden, nicht am Depot — s. B2-Bauplan, Frage 4. `bereicheAlle()`
   filtert `SEKTOREN` zusätzlich zu `data.bereichssatz` gegen diese Liste; leer heißt „nichts
   ersetzt", der heutige Bestand bleibt unverändert (Rückwärtskompatibilität ohne eigenen Fall). */
let _BEREICH_IDS_ERSETZT = Object.freeze([]);
/* RUHENDE BEREICHE (15.09.2026, DoD 07.09. „das v515-Testdepot öffnet in jedem der vier"):
   Der Tausch gilt für das ANGEBOT, nicht für die Lesbarkeit eines Depots. Eine ersetzte ID
   erscheint wieder, sobald das offene Depot (oder die gerade eingelesene Datei) für sie Werte
   trägt — ein frisches Pro-Depot trägt keine, dort bleibt U2-ADR-348 unverändert. Die
   Definitionen liegen ohnehin in `SEKTOREN` (nur gefiltert, nie entfernt). `_IMPORT` hält die
   Bereiche einer eingelesenen Datei bis zum nächsten Depot-Übergang, damit Vorschau und
   `importAnwenden` sie über `SEKTOR_BY_ID` finden, bevor `data` sie trägt. */
let _BEREICH_IDS_RUHEND = Object.freeze([]);
/* VORLAGEN ERGÄNZEN (26.10.2026, Befund PRO-VORLAGEN-UNERREICHBAR): ein ruhender Bereich, den „ergänzen“ an der Karte einer Vorlage
   geöffnet hat, bleibt bis zum nächsten Depot-Übergang da, auch bevor er einen Wert trägt (s. `vorlageAngabenErgaenzen`). */
let _BEREICH_IDS_RUHEND_SITZUNG = Object.freeze([]);
/* Dasselbe eine Ebene tiefer (29.10.2026, Befund REZEPT-SICHT-LESEN-OHNE-EINGABEWEG): die privaten Felder eines geführten Bereichs,
   die „ergänzen“ für eine Vorlage geöffnet hat (`feldNichtAngeboten`), bis zum nächsten Depot-Übergang. */
let _FELDER_GEOEFFNET_SITZUNG = Object.freeze([]);
let _BEREICH_IDS_RUHEND_IMPORT = Object.freeze([]);
/* B12-Reparatur (Auftrag, 19.09.2026) — DIE ANNAHME OBEN STIMMT SEIT DEM
   ADDITIVEN MODELL (Nachtrag 18.09.2026 an `_BEREICH_IDS_ERSETZT` weiter unten) NICHT MEHR
   UNEINGESCHRÄNKT: „die Definitionen liegen ohnehin in SEKTOREN" galt für die alte, tote
   `bereichsErsatz`-Bündel-Route, in der ein natives Bereichsobjekt immer eingebacken war und
   nur ANGEZEIGT gefiltert wurde. Seit `_BEREICH_IDS_ERSETZT` aus der ZUSAMMENSETZUNG folgt
   (welche der dreizehn nativen IDs dieses Produkt NICHT selbst einbäckt), fehlt einem Produkt
   wie Pro (nur `identity` + sechs eigene Bereiche) das Definitionsobjekt für die übrigen zwölf
   GANZ — `bereicheAlle()`s Filter kann ein fehlendes Element nicht ein-/ausblenden, nur ein
   vorhandenes. Gemessen an der Probe „Pro-Datei öffnen verliert nichts" (B12): die
   Weck-Liste selbst (`_BEREICH_IDS_RUHEND`) war schon richtig, sie traf nur ins Leere.

   DIESER NACHTRAG SCHLIESST DIE LÜCKE, OHNE DIE ZUSAMMENSETZUNG ANZUFASSEN: `_sektorIndexNeuBauen`
   reicht für jede geweckte ID ohne eigenes Definitionsobjekt die native Definition aus
   `BEREICHE_NATIV_KATALOG` (s. dort) in die Registry nach — NUR wenn weder `SEKTOREN` noch die
   Registry sie schon tragen, also ohne ein Produkt zu ändern, das seine eigene Definition hat
   (Privat: nie, die trägt alle dreizehn bereits ab Werk). */
/* Code-Review B1 (15.09.2026): nicht nur `sektoren` trägt Werte eines Bereichs. Die Ablauf-Felder
   (Marke `laeuftAb`) liegen seit M1 Zug 5 in `feldGueltigkeit[bereich][feld]`, ein „ausdrücklich
   keine" in `ausdruecklichKeine[bereich]` — ein Bereich mit NUR solchen Angaben blieb in Pro
   unsichtbar, obwohl die Bürgerin dort etwas eingetragen hat. */
const _RUHEND_WECKENDE_NEBENABLAGEN = Object.freeze(['feldGueltigkeit', 'ausdruecklichKeine']);
function _ruhendeBereichIds(quelle) {
  if (!_BEREICH_IDS_ERSETZT.length || !quelle || typeof quelle !== 'object') return [];
  const leer = (w) => w == null || w === '' || (Array.isArray(w) && !w.length) || (typeof w === 'object' && !Array.isArray(w) && !Object.keys(w).length);
  /* M5 (Code-Review, 16.09.2026; Entscheidung für v1): der NAME weckt keinen ersetzten Bereich.
     `depotAnlegen` schreibt Vor- und Nachname in den Bereich mit der Namensrolle — in Pro ist das
     der ersetzte Bürger-Bereich, weil kein Pro-Bereich die Rolle trägt. Gemessen öffnete pro-de
     seine eigene Datei darum mit einem Bereich zu viel. Werte, die NUR in den Feldern der
     Namensrolle stehen, wecken nicht; jeder weitere echte Wert weckt wie bisher. Die Regel hängt
     an der Rolle (`ankerNameFelder`), nicht an einer Bereichs-Kennung. */
  const namensFelder = (id) => {
    try { const r = bereichRolle(id, 'ankerNameFelder'); return Array.isArray(r) ? r : (r ? [r] : []); } catch (_) { return []; }
  };
  const traegt = (ablage, id) => {
    const sd = ablage && typeof ablage === 'object' ? ablage[id] : null;
    if (!sd || typeof sd !== 'object') return false;
    const name = namensFelder(id);
    return Object.keys(sd).some((k) => name.indexOf(k) < 0 && !leer(sd[k]));
  };
  return _BEREICH_IDS_ERSETZT.filter((id) => traegt(quelle.sektoren, id)
    || _RUHEND_WECKENDE_NEBENABLAGEN.some((name) => traegt(quelle[name], id)));
}
/* WECKUNG BEIM SCHREIBEN (09.11.2026, U2-ADR-160-Nachtrag): ein ruhender Bereich steht im Katalog, er fehlt nicht. Schreibt ein
   Weg hinein, steht der Bereich in derselben Sitzung da. Zwei Eingänge, ein Index:
   - `_ruhendeZieleWecken`: beim Plan eines Einlesens, damit die Vorschau die Felder zeigt. Ein Abbruch nimmt es zurück.
   - `_nachSchreibenWecken`: nach einem Wert oder einem neuen Listeneintrag. Geweckt wird über die Daten (`_ruhendeBereichIds`),
     Name allein und Leeres wecken nicht. `_listeOder` weckt nicht: auch lesende Wege rufen es.
   Ein Bereich außerhalb des Katalogs bleibt draußen: „Weglassen, nicht Umbelegen“ (U2-ADR-160).
   Die Schreibstellen hält tests/weckung-beim-schreiben.test.js fest. */
function _bereichGezeigt(id) {
  return bereicheAlle().some((s) => s.id === id);
}
/* Das Depot führt den Bereich: er steht da, oder er ruht. Ein über den Bereichssatz abgewählter Bereich steht zwar im Katalog,
   wird aber nicht geführt: Dort gilt weiter das Weglassen. */
function _bereichGefuehrt(id) {
  return _bereichGezeigt(id) || (_BEREICH_IDS_ERSETZT.includes(id) && !!_sektorAusKatalog(id));
}
function _seitenleisteNachWecken() {
  try { if (typeof renderSidebar === 'function') renderSidebar(); } catch (_) { /* die Seitenleiste darf das Schreiben nie brechen */ }
}
function _ruhendeZieleWecken(eintraege) {
  const neu = [...new Set((eintraege || []).map((e) => e && e.sektorId).filter((id) => id && !_bereichGezeigt(id) && _bereichGefuehrt(id)))];
  if (!neu.length) return false;
  _BEREICH_IDS_RUHEND_IMPORT = Object.freeze([...new Set(_BEREICH_IDS_RUHEND_IMPORT.concat(neu))]);
  _sektorIndexNeuBauen();
  _seitenleisteNachWecken();
  return true;
}
function _nachSchreibenWecken(sektorId) {
  if (_bereichGezeigt(sektorId) || !_bereichGefuehrt(sektorId)) return false;
  _sektorIndexNeuBauen();
  if (!_bereichGezeigt(sektorId)) return false;
  _seitenleisteNachWecken();
  return true;
}
/* Code-Review B2 (15.09.2026): `_BEREICH_IDS_RUHEND_IMPORT` wird schon beim PLAN gesetzt (die
   Vorschau braucht die Bereiche in SEKTOR_BY_ID). Bricht die Bürgerin die Vorschau ab, bleiben sie
   sonst bis zum Depot-Übergang in `bereicheAlle()` — leere Privat-Bereiche im Pro-Depot. */
function _ruhendImportZuruecksetzen() {
  if (!_BEREICH_IDS_RUHEND_IMPORT.length) return false;
  _BEREICH_IDS_RUHEND_IMPORT = Object.freeze([]);
  _sektorIndexNeuBauen();
  return true;
}
/* U2-ADR-348-Nachtrag (07.09.2026) — die IDs der über `bereichsErsatz.neu` erzeugten
   Sektoren, GETRENNT von `_BEREICH_IDS_ERSETZT` geführt. Grund: diese Sektoren leben in
   `SEKTOREN` (nicht in `_BEREICHS_MODUL_REGISTRY`, s. `_bereichAusBuendelErzeugen`) und wären
   damit ohne diese Liste dem `data.bereichssatz`-Filter unterworfen — anders als ein über den
   Einlassweg angedockter Bereich, der laut Kommentar an `bereicheAlle()` „nie in bereichssatz
   stehen" kann. GEMESSEN (B2), dann von ENTSCHIEDEN: dieselbe Ausnahme gilt hier.
   Begründung wörtlich: „sie sind nicht eine Auswahl innerhalb des Produkts, sie SIND das
   Produkt — ein Depot-Feld, das älter ist als das Modul, darf nicht darüber entscheiden, ob
   das Modul erscheint." Ohne diese Liste verlöre eine Kanzlei mit altem `bereichssatz` ihr
   eigenes Pro-Modul aus der eigenen Auswahl, ohne dass irgendetwas rot würde. */
let _BEREICH_IDS_AUS_ERSATZ = Object.freeze([]);

// U2-ADR-246 (04.09.2026) — angedockte Situationen, wörtlicher Spiegel der drei Zeilen oben.
// Gelesen wird NUR hieraus, nie direkt aus `data` (dasselbe Muster wie bei Bereichen).
let _SITUATIONEN_MODUL_REGISTRY = [];
const SITUATIONEN_MODUL_VERWORFEN = [];

/* Prüft ein Bereichs-Modul. Form:
     { moduleVersion: 1, herkunft: 'kanzlei-nrw',
       bereiche: [ { id: 'kanzlei', label: 'Kanzlei und Zulassung', icon: 'briefcase',
                     merkmale: [...], rollen: {...} }, … ] }
   Die Regeln sind aus `institutionsArtModulPruefen` übernommen, nicht neu erfunden:
   `moduleVersion` ganzzahlig ≥ 1; ein Eintrag zählt nur mit brauchbarer ID UND
   Beschriftung; eine reservierte ID wird verworfen; ein verworfener Eintrag
   verwirft nicht das Modul. Merkmale und Rollen laufen durch DIESELBE Prüfung wie
   die eingebauten (`bereichMerkmalePruefen`/`bereichRollenPruefen`) — ein Modul
   bekommt hier keine Fähigkeit, die ein eingebauter Bereich nicht auch hätte.
   `_BEREICH_ID_FORM` selbst steht seit dem 08.09.2026 weiter oben, direkt bei
   BEREICH_IDS_EINGEBAUT (s. Kommentar dort — derselbe Boot-Reihenfolge-Fund). */
/* ══ DIE HERKUNFTSSPRACHE EINER MODUL-BESCHRIFTUNG — 1.0a, 22.08.2026 ══════════
   Entschieden am 22.08. („1a", Entscheidungsvorlage „Vier Fragen
   zum Bau"): eine Modul-Beschriftung muss sagen, in welcher Sprache sie
   geschrieben ist — für NEUE Module und für den BESTAND. Ohne Angabe wird das
   Modul abgewiesen, BENANNT und nicht stillschweigend.

   ── WARUM JETZT UND NIE WIEDER SO BILLIG ──────────────────────────────────
   Gemessen: es gibt NULL ausgelieferte Module. Betroffen ist allein eigener
   Prüfstoff. Ab dem ersten fremden Modul ist die strenge Form nicht mehr zu
   haben — dann trägt jede Bestandsdatei die Lücke für immer.

   ── WARUM SIE ÜBERHAUPT GEBRAUCHT WIRD ────────────────────────────────────
   Ohne sie weiss die Migration nach 1.4b nicht, unter welcher Sprache sie ein
   Bestands-Label ablegen soll. Aus `data.textsprache` darf sie es NICHT nehmen:
   das ist die Sprache der BÜRGERIN, die Beschriftung gehört dem ANBIETER. Ein
   deutsches Label in einem spanisch eingestellten Depot trüge sonst für immer
   die Marke „spanisch". Gemessen in `tools/schnitt-migration-messen.js` (A492)
   als die einzige Reihenfolge, die dieser Schnitt erzwingt.

   ── SIE GILT NUR, WO ES EINE BESCHRIFTUNG GIBT ────────────────────────────
   Ein Modul ohne jede menschenlesbare Beschriftung braucht keine Sprachangabe —
   die Pflicht hätte dort keinen Gegenstand und zöge Bestand um, ohne etwas zu
   sichern. Das ist derselbe Massstab, den der Laufzettel für 1.3 setzt: es
   gewinnt die Form, die den wenigsten Bestand umzieht.

   Der Textsatz führt seine `sprache` seit jeher und läuft NICHT hier durch —
   dort ist sie der Registry-Schlüssel und wird schon vorher geprüft. */
const _MODUL_SPRACHE_FORM = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/* ══ SPRACHVARIANTEN AN EINEM MODULFELD-NAMEN — Schnitt Glied 6 (23.08.2026, 1.4b) ═══════════
   Produktentscheidung (22.08.2026, Ergebnisblatt „Fünfundzwanzig v1-Einstufungen",
   Bündel 3): „Ein Modul bringt seine Beschriftungen je Sprache mit — Textsätze stapeln NICHT."
   Die Fach-Achse (z. B. „ungarische Hebammen-Begriffe") lebt IM MODUL, nicht in einem zweiten,
   gestapelten Textsatz — eine Kammer liefert ihr Feld mit ungarischen UND deutschen
   Beschriftungen, der Kern zeigt die, die zur aktiven Sprache passt.

   FORM: `{ <BCP-47-Sprachcode>: <Text>,... }`, mindestens ein Eintrag, jeder Wert ein
   nicht-leerer String — dieselbe Form-Probe wie bei `sprachkennung` (Textsatz-Regeln): frei,
   keine geschlossene Sprachliste, nur die Form wird geprüft.

   WARUM `def.label` SELBST EIN STRING BLEIBT (kein Umbau auf „String oder Objekt" quer durchs
   ganze Feld): über zwanzig Stellen im Kern lesen `def.label` direkt als String (Export-Titel,
   VC-Claims, DOCX-Titel, EUDIW-Offenlegung, Kollisions-Meldungen …). Sie alle auf Sprachvarianten
   vorzubereiten wäre der Umbau, den man ausdrücklich NICHT wollte („Textsätze stapeln
   nicht" — dieselbe Zurückhaltung gilt für eine zweite Form an derselben Stelle). Sprachvarianten
   liegen darum an einer EIGENEN, additiven Eigenschaft (`beschriftungen`); `label` bleibt der
   stabile, immer vorhandene Standardwert — genau das „Label ohne Herkunftsangabe wird nicht
   übersetzt, sondern roh gezeigt" aus dem Laufzettel, nur an der richtigen Stelle: KEINE der
   zwanzig Stellen muss wissen, dass es Sprachvarianten überhaupt gibt. */
function _istSprachvariantenObjekt(wert) {
  if (!wert || typeof wert !== 'object' || Array.isArray(wert)) return false;
  const schluessel = Object.keys(wert);
  if (!schluessel.length) return false;
  return schluessel.every((k) => _MODUL_SPRACHE_FORM.test(k) && typeof wert[k] === 'string' && wert[k].trim());
}
// Eine repräsentative Zeichenkette — für `label` (der stabile Standardwert) und für Stellen, die
// ID/Abschnittsnamen aus dem rohen Feldnamen bilden, unabhängig davon, welche Sprache am Ende
// gezeigt wird. Erste angegebene Variante in Schlüssel-Reihenfolge (deterministisch: JS erhält
// die Einfügereihenfolge von String-Schlüsseln).
function _sprachvarianteRepraesentativ(wert) {
  if (typeof wert === 'string') return wert;
  if (_istSprachvariantenObjekt(wert)) {
    const erste = Object.values(wert).find((v) => typeof v === 'string' && v.trim());
    return erste || '';
  }
  return '';
}

/* Wahr, wenn dieses Modul mindestens eine menschenlesbare Beschriftung trägt.
   Die Stellen sind je Register benannt und nicht geraten — ein Register, das
   künftig eine Beschriftung dazubekommt, muss hier eingetragen werden, und
   `tests/modul-herkunftssprache.test.js` hält fest, dass keines vergessen ist. */
function _modulTraegtBeschriftung(modul) {
  if (!modul || typeof modul !== 'object') return false;
  if (typeof modul.label === 'string' && modul.label.trim()) return true;            // format
  // Schnitt Glied 5 (23.08.2026, A484): `bereiche` ist seither ein Objekt (Schlüssel = Bereichs-ID),
  // wie `arten`/`typen` — nicht mehr die einzige Liste unter den fünf Einlass-Registern.
  if (modul.bereiche && typeof modul.bereiche === 'object' && !Array.isArray(modul.bereiche)) {   // bereich
    if (Object.values(modul.bereiche).some((b) => b && typeof b.label === 'string' && b.label.trim())) return true;
  }
  if (modul.arten && typeof modul.arten === 'object') {                               // institutionsArt
    if (Object.values(modul.arten).some((v) => typeof v === 'string' && v.trim())) return true;
  }
  // U2-ADR-246: wörtlicher Spiegel des `bereiche`-Zweigs oben — eine Situation trägt `titel`
  // statt `label`, sonst dieselbe Prüfung (Objekt, kein Array, mindestens ein beschrifteter Eintrag).
  if (modul.situationen && typeof modul.situationen === 'object' && !Array.isArray(modul.situationen)) {   // situation
    if (Object.values(modul.situationen).some((s) => s && typeof s.titel === 'string' && s.titel.trim())) return true;
  }
  // U2-ADR-250: wörtlicher Spiegel des `situationen`-Zweigs direkt oberhalb — ein Assistent
  // trägt ebenfalls `titel` statt `label`, dieselbe Prüfung (Objekt, kein Array, mindestens
  // ein beschrifteter Eintrag).
  if (modul.wizards && typeof modul.wizards === 'object' && !Array.isArray(modul.wizards)) {   // wizard
    if (Object.values(modul.wizards).some((w) => w && typeof w.titel === 'string' && w.titel.trim())) return true;
  }
  if (modul.typen && typeof modul.typen === 'object') {                               // rechtsraum
    if (Object.values(modul.typen).some((t) => t && typeof t.wortlaut === 'string' && t.wortlaut.trim())) return true;
  }
  // logikModul (Code-Review 28.08.2026): `titel` ist der Namens-Marker dieses Registers
  // (kein anderes benutzt ihn) — trägt selbst schon menschenlesbaren Text, unabhängig von
  // den tiefer verschachtelten abschnitte[]/dokAusgabe-Texten.
  if (typeof modul.titel === 'string' && modul.titel.trim() && Array.isArray(modul.abschnitte)) return true;
  return false;
}

/* Gibt `null` zurück, wenn alles in Ordnung ist — sonst den Grund, den der
   Aufrufer unverändert in seine bestehende `{gueltig,grund}`-Form legt. Kein
   neues Ergebnis-Vokabular: `grund: 'sprache'` führt `textsatzModulPruefen`
   bereits. */
function _modulSpracheGrund(modul) {
  if (!_modulTraegtBeschriftung(modul)) return null;
  const s = (modul && typeof modul.sprache === 'string') ? modul.sprache.trim() : '';
  if (!s) return 'sprache';
  if (!_MODUL_SPRACHE_FORM.test(s)) return 'sprache-form';
  return null;
}

/* Posten 3/1.1b (22.08.2026) — dieselbe Reihenfolge wie `_templateFeldText` (1.1/A491): ein
   angedockter Satz der aktiven Sprache zuerst, sonst das, was das Modul selbst als Rubrik-Namen
   mitbringt. Ein Textsatz übersetzt, er erfindet nicht — fehlt der Schlüssel, bleibt der vom
   Modul gelieferte Rückfall stehen, kein leerer Titel. */
function _bereichLabelText(bereichId, rueckfall) {
  let t = null;
  try { t = textLesen(bereichId + '.label'); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : rueckfall;
}
/* Texte der bekannten Bereiche (U2-ADR-398): trägt der Textsatz eine Kennung eines angedockten Bereichs nicht, liest der Kern sie aus der
   eingebackenen Region AB_WERK_BEREICHE_BEKANNT (`texte[<Sprache>]`), erst danach den Wortlaut der Definition. Der Textsatz geht immer vor;
   die Region ist ab Werk des Produkts; ohne sie (null im Gerüst) bleibt es beim Textsatz. */
function _bereicheBekanntText(kennung) {
  try {
    const q = (typeof AB_WERK_BEREICHE_BEKANNT !== 'undefined') ? AB_WERK_BEREICHE_BEKANNT : null;
    const je = q && q.texte && q.texte[textsatzSpracheAktiv()];
    const t = je && Object.prototype.hasOwnProperty.call(je, kennung) ? je[kennung] : null;
    return (typeof t === 'string' && t.trim()) ? t : null;
  } catch (_) { return null; }
}

/* Phase 2 (28.08.2026, "Laufzeit-Audit Sprachmodule") — dieselbe Reihenfolge wie
   _bereichLabelText direkt darüber: Textsatz zuerst, sonst der Rückfall. `id` ist eine STABILE,
   selbst vergebene Kennung — seit 29.08.2026 tragen ALLE Einträge in SEKTION_STATUSKARTEN_CLUSTER
   eine `id` (s. Kommentar dort); ein Eintrag ohne `id` liefert weiterhin einfach den Rückfall. */
function _feldgruppeLabelText(id, rueckfall) {
  if (!id) return rueckfall;
  let t = null;
  try { t = textLesen('feldgruppe.' + id + '.label'); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : rueckfall;
}

/* Phase 2 (28.08.2026) — der Dokument-Katalog (standardDokumente[]/VORSORGE_MODULE[]) trug
   Namen UND Ablauf-Hinweise als rohe Literale, an DREI Stellen dieselbe Zeichenkette dupliziert
   (Dokument-Panel, Regal-Karte, teils die PDF-Ausgabe selbst). `typ` ist die bereits bestehende,
   stabile Kennung (z. B. 'living-will') — dieselbe, die _dokumentTypRegistrieren/
   modulKarteHerkunft schon heute verwenden, kein neuer Bezeichner nötig. EINE Kennung pro
   Dokumentname (`art:'name'`) bedient beide Rendering-Stellen zugleich. */
// Modul-Id -> Typ-Code (L4, 20.09.2026): die Modul-Id bleibt (signierte Buendel-Kennung), der Typ-Code
// der Textsatz-Schluessel `dokument.<typ>.*` ist umbenannt. Ein Modul ohne VORSORGE_MODULE-Eintrag
// (Fremd-/logikModul) traegt seine Id unveraendert als Schluessel.
function _typFuerModulId(id) {
  let m = null;
  try { m = VORSORGE_MODUL_BY_ID[id]; } catch (_) { m = null; }   // vor der Initialisierung der Tabelle: die Id selbst
  return (m && (m.dokumentTyp || m.instrumentTyp)) ? (m.dokumentTyp || m.instrumentTyp) : id;
}
function _dokumentTextsatzText(typ, art, rueckfall) {
  if (!typ || !art) return rueckfall;
  let t = null;
  try { t = textLesen('dokument.' + typ + '.' + art); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : rueckfall;
}

/* ══ HILFE-KAPITEL (20.09.2026, Auftrag „Hilfe in der Datei") ═══════════════════════
   Bedienungsanleitung als Kern-Inhalt, kein PDF daneben: dieselben Texte, die die Bildschirm-
   Sicht zeigt, drucken über `window.print()` (dieselbe Overlay-Mechanik wie die Blätter von Hand/PV-
   Dokument, s. CSS) und speisen den Website-Export (Werkzeug im Repo,
   `node … --check`). Kennungsraum `hilfe:<themaId>.<feld>` — jede Kennung, die hier im
   deutschen Original steht, ist automatisch eine bekannte Kennung
   (`_textsatzKennungBekannt`s erster Zweig, `hasOwnProperty` auf `AB_WERK_TEXTSATZ_DE.texte`),
   ein Sprachmodul kann sie darum ohne weiteres Register übersetzen — kein dritter Weg.

   WELCHE THEMEN ES GIBT, STEHT IM MODUL (19.12.2026, Kern ohne Inhalte): Reihenfolge, Abschnittszahl und die Bedingung
   `nurMitLogikModul` trägt das Themen-Modul des Rezepts (modulTyp `hilfeThemen`), einmal und sprachfrei; ein Pro-Rezept trägt
   dazu sein eigenes. Der Bau setzt die Module in den Platz unten. Die Wortlaute kommen aus dem Textsatz. Ein neues Thema
   braucht einen Eintrag im Themen-Modul und seine Texte, keine Änderung am Kern. Ein doppelter Eintrag zählt einmal, der
   erste gilt. Das nackte Gerüst zeigt in der Hilfe nur den Schnellstart.

   `datei-ist-das-depot` ersetzt das ursprünglich genannte Thema „Umzug auf ein neues Gerät"
   (Entscheidung 20.09.2026): es gibt keine Geräte-Kopplung, keinen Assistenten —
   der echte Ablauf ist, die Datei zu kopieren und mit demselben Passwort zu öffnen. Kein
   fehlender Ablauf wird beschrieben, s. Bericht `hilfe-in-der-datei-report-before-build-
   2026-09-20.md`.

   VERDRAHTET (20.09.2026, nachdem die Redaktion die Wortlaute für alle zehn Themen geliefert hat —
   ein zehntes Thema „sub-depot" kam als Nachtrag dazu, gegen `subDepotEinhaengen`/`btnAushaengen`
   gemessen):
   Sidebar-Eintrag `data-hilfe="1"` (analog `data-quick`), `hilfeOeffnen()` als eigene
   Overlay-Öffnungsfunktion (dieselbe DOM-Injektions-Mechanik wie `openHandSheet()`,
   kein `aktiveAnsicht`-Dispatchzweig nötig — das Overlay legt sich unabhängig davon über die
   Seite). Ein leeres „Hilfe"-Kapitel wäre schlimmer als keins gewesen — darum erst jetzt. */
/* AB_WERK_HILFE_THEMEN:BEGIN */
const AB_WERK_HILFE_THEMEN = [];
/* AB_WERK_HILFE_THEMEN:END */
const HILFE_THEMEN = Object.freeze((Array.isArray(AB_WERK_HILFE_THEMEN) ? AB_WERK_HILFE_THEMEN : [])
  .flatMap((m) => (m && Array.isArray(m.themen) ? m.themen : []))
  .filter((t, i, alle) => t && typeof t.id === 'string' && /^[a-z0-9-]+$/.test(t.id) && Number.isInteger(t.anzahlAbschnitte) && t.anzahlAbschnitte >= 0
    && alle.findIndex((x) => x && x.id === t.id) === i)
  .map((t) => Object.freeze(Object.assign({}, t))));
/* Ein Thema mit `nurMitLogikModul` gilt nur, wenn das Depot dieses Logikmodul trägt (ab Werk oder eingelassen). */
function _hilfeThemaGilt(def) {
  if (!def.nurMitLogikModul) return true;
  try { return _logikModuleAlle(data).some((m) => m && m.id === def.nurMitLogikModul); } catch (_) { return false; }
}
function _hilfeText(themaId, feld, rueckfall) {
  let t = null;
  try { t = textLesen('hilfe:' + themaId + '.' + feld); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : (rueckfall || '');
}
/* Ein Thema als Modell — Titel, Einleitung, Abschnitte (nur die tatsächlich befüllten, keine
   leeren Absätze). `null` bei unbekannter ID, wie `situationModell`. */
function hilfeThemaModell(themaId) {
  const def = HILFE_THEMEN.find((t) => t.id === themaId);
  if (!def || !_hilfeThemaGilt(def)) return null;
  const abschnitte = [];
  for (let i = 0; i < def.anzahlAbschnitte; i++) {
    const text = _hilfeText(themaId, 'abschnitt' + i, '');
    if (text) abschnitte.push(text);
  }
  return { id: themaId, titel: _hilfeText(themaId, 'titel', themaId), einleitung: _hilfeText(themaId, 'einleitung', ''), abschnitte };
}
/* Ein Thema ohne Titel in der Sprache der Anwendung steht nicht in der Übersicht (vorher ein Knopf mit der rohen Kennung). */
function hilfeUebersichtModell() {
  return HILFE_THEMEN.filter(_hilfeThemaGilt).map((t) => ({ id: t.id, titel: _hilfeText(t.id, 'titel', '') })).filter((t) => t.titel);
}
function hilfeThemaHTML(themaId) {
  const modell = hilfeThemaModell(themaId);
  if (!modell) return '';
  let html = '<div class="bereich-kopf"><h1>' + escapeHTML(modell.titel) + '</h1></div>';
  if (modell.einleitung) html += '<p class="hilfe-einleitung">' + escapeHTML(modell.einleitung) + '</p>';
  for (const abschnitt of modell.abschnitte) html += '<p class="hilfe-abschnitt">' + escapeHTML(abschnitt) + '</p>';
  return html;
}
/* Schnellstart (U2-ADR-124 Zug 3, 04.08.2026): fünf Schritte vom Öffnen zum ersten ausgefüllten Anlass, keine Vollständigkeit.
   Bis 21.11.2026 ein Abschnitt der Einstellungen; dort geht es um Einstellungen, nicht um Anleitungen. Er war
   nur dort erreichbar und steht seitdem in der Hilfe-Übersicht über den Themen, er fällt nicht weg. Schritt 4 und 5 kommen
   aus dem Speichermodell (speicherSatz), je nach Modus. */
function schnellstartHTML() {
  return '<section><h2>' + escapeHTML(STRINGS.einstAbschnittSchnellstart) + '</h2>' +
    textElement('p', 'class="hilfe-einleitung"', STRINGS.einstSchnellstartIntro) +
    '<ol class="einst-schnellstart-schritte">' +
      '<li>' + escapeHTML(STRINGS.schnellstartSchritt1) + '</li>' +
      '<li>' + escapeHTML(STRINGS.schnellstartSchritt2) + '</li>' +
      '<li>' + escapeHTML(STRINGS.schnellstartSchritt3) + '</li>' +
      '<li>' + escapeHTML(speicherSatz('schnellstartEintragen')) + '</li>' +
      '<li>' + escapeHTML(speicherSatz('schnellstartSichern')) + '</li>' +
    '</ol></section>';
}
function hilfeUebersichtHTML() {
  const themen = hilfeUebersichtModell();
  return '<div class="bereich-kopf"><h1>' + escapeHTML(STRINGS.hilfeUebersichtTitel) + '</h1></div>' +
    schnellstartHTML() +
    '<ul class="hilfe-themen-liste">' + themen.map((t) =>
      '<li><button type="button" class="btn btn-sek hilfe-thema-knopf" data-hilfe-thema="' + escapeAttr(t.id) + '">' + escapeHTML(t.titel) + '</button></li>'
    ).join('') + '</ul>';
}
/* Overlay-Rahmen — wörtlicher Spiegel von `renderBlattOverlay`/dem PV-Dokument-Overlay (Toolbar
   + `.hilfe-blatt`), `themaId` optional (fehlt sie, zeigt das Overlay die Themenübersicht). */
function hilfeOverlayHTML(themaId) {
  if (themaId && !hilfeUebersichtModell().some((t) => t.id === themaId)) themaId = undefined;   // ein Thema, das es hier nicht gibt: die Übersicht
  const inhalt = themaId ? hilfeThemaHTML(themaId) : hilfeUebersichtHTML();
  return '<div id="hilfe-overlay" data-druckbar>' +
    '<div class="hilfe-toolbar no-print">' +
      (themaId ? '<button type="button" class="btn btn-sek" id="hilfe-zurueck">' + escapeHTML(STRINGS.btnZurueck) + '</button>'
        : '<button type="button" class="btn btn-sek" id="hilfe-schliessen">' + escapeHTML(STRINGS.nfbSchliessen) + '</button>') +
      '<button type="button" class="btn" id="hilfe-drucken">' + escapeHTML(STRINGS.hilfeDrucken) + '</button>' +
    '</div>' +
    '<div class="hilfe-blatt">' + inhalt + '</div>' +
  '</div>';
}
// Vollbild-Overlay + Druck — dieselbe Mechanik wie renderBlattOverlay/PV-Dokument. `themaId` fehlt:
// zeigt die Themenübersicht; ein Klick auf ein Thema baut das Overlay mit `themaId` neu, „Zurück"
// baut es ohne — kein Navigations-Stack nötig, das Overlay hat nur zwei Tiefen.
function hilfeOeffnen(themaId) {
  let ov = document.getElementById('hilfe-overlay');
  if (ov && ov.remove) ov.remove();
  const wrapper = document.createElement('div');
  wrapper.innerHTML = hilfeOverlayHTML(themaId);
  ov = wrapper.firstElementChild;
  document.body.appendChild(ov);
  const dr = document.getElementById('hilfe-drucken'); if (dr) dr.onclick = () => { try { window.print(); } catch (_) {} };
  const sc = document.getElementById('hilfe-schliessen'); if (sc) sc.onclick = () => { if (ov.remove) ov.remove(); };
  const zk = document.getElementById('hilfe-zurueck'); if (zk) zk.onclick = () => hilfeOeffnen();
  ov.querySelectorAll('[data-hilfe-thema]').forEach((b) => { b.onclick = () => hilfeOeffnen(b.getAttribute('data-hilfe-thema')); });
}

/* Phase 2 (28.08.2026) — feld.vorschlaege (Datalist-Freitext-Vorschläge) lief bislang NIE durch
   den Textsatz, anders als feld.beispiel (schon länger über <sektorId>.<feldId>.beispiel
   angebunden). `feldId` allein als Kennung (kein sektorId), weil ein Situations-Feld (z. B.
   `vj_versicherungen`, Situation „volljaehrig") ohnehin keine feste sektorId hat.

   ⚠ KORREKTUR 05.09.2026 (U2-ADR-291) — hier stand: „Feld-IDs sind im ganzen 258-Felder-
   Katalog bereits eindeutig". DAS GILT NUR FÜR DIE OBERE EBENE. Nachgemessen am Bestand:

     Top-Level-Felder   266   doppelte IDs:  0   ← die Zusage stimmt hier
     UnterFelder        182   doppelte IDs: 17   ← und ist hier falsch

     system(9) · nr(6) · gueltig(5) · ort(5) · person(4) · art(4) · aktenzeichen(3)
     anmerkung(3) · ausgestellt(2) · behoerde(2) · name(2) · betrag(2) · richtung(2)
     notiz(2) · typ(2) · datum(2) · gueltig_bis(2)

   Diese Funktion wird AUCH für UnterFelder aufgerufen. Für die siebzehn war die Kennung
   darum mehrdeutig: `feld.art.vorschlaege` träfe `meine-menschen/unterhalt/art`
   (Unterhaltsarten) und `finanzen/konten/art` (Kontoarten) zugleich — eine der beiden Listen
   bekäme die Vorschläge der anderen.

   U2-ADR-399 (06.09.2026) — DIE TRÄGERKETTE, GEBAUT. Ob die Form sie aufnimmt, stand hier
   ausdrücklich offen; gemessen wurde: Situationen brauchen KEINE eigene Form (`vj_versicherungen`
   ist ein Top-Level-Feld ohne Träger, keine Kollision — die `situation:`-Form aus U2-ADR-307
   wäre hier ungebraucht gewesen). UnterFelder brauchen sie, und Träger-IDs sind selbst
   Top-Level-Feld-IDs, also katalogweit eindeutig (dieselbe Messung wie oben) — die Kette allein
   reicht, keine sektorId nötig. `feld.art.vorschlaege` ist damit AUFGELÖST, nicht mehr die
   benannte Lücke in tests/buergermodul-schnitt.test.js: `feld.unterhalt/art.vorschlaege` und
   `feld.konten/art.vorschlaege` stehen jetzt einzeln in TEXTSATZ_EINGEBAUT.

   RÜCKWÄRTS UNVERÄNDERT: ein Feld ohne Träger nutzt weiterhin genau die alte, sektorId-lose
   Form — kein bestehender Schlüssel (auch keiner der 3196 im EN-Modul) wird ungültig, keiner
   wird umbenannt. „ · "-getrennt wie .beispiel — dieselbe Konvention, kein neues Trennzeichen.
   Rückfall ist das UNVERÄNDERTE Array, falls kein Schlüssel greift — mit ODER ohne Träger. */
function _vorschlaegeTextsatz(feldId, rueckfall, traeger) {
  if (!feldId) return rueckfall;
  let t = null;
  if (traeger) {
    try { t = textLesen('feld.' + traeger + '/' + feldId + '.vorschlaege'); } catch (_) { t = null; }
  }
  if (!(typeof t === 'string' && t.trim())) {
    try { t = textLesen('feld.' + feldId + '.vorschlaege'); } catch (_) { t = null; }
  }
  if (typeof t === 'string' && t.trim()) return t.split('·').map((s) => s.trim()).filter(Boolean);
  return rueckfall;
}

/* A476 (23.08.2026) — dieselbe Ausweitung wie A466 (dort nur am Textsatz), jetzt an den drei
   übrigen stummen Registern: `bereich` bekommt seine eigene Schlüssel-Allowlist, wörtlicher
   Spiegel von `FORMAT_MODUL_SCHLUESSEL`/`TEXTSATZ_MODUL_SCHLUESSEL`, inklusive der Marken, die
   `modulEinlassen` selbst nachträglich anfügt. */
/* STUFE 1 DES TRAEGERS (08.09.2026, Entscheidung „Templates konstituieren das Modul"):
   `kennung` und `fassung` kommen dazu. Beide sind OPTIONAL — ein Bestands-Modul ohne sie
   bleibt gueltig und verhaelt sich unveraendert (s. `_bereichsModulKennung` unten). */
const BEREICH_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'herkunft', 'bereiche',
  'sprache', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft',
  'kennung', 'fassung']);

/* ── DIE KENNUNG EINES BEREICHS-TEMPLATES, mit Rueckfall ────────────────────
   GEMESSEN AM 08.09.2026, und es ist ein BESTANDSFEHLER, nicht nur eine Unvertraeglichkeit
   mit der neuen Richtung: das `bereich`-Register schluesselt nach `herkunft`, und
   `bereichsModulEinbetten` ersetzt nach derselben Bedingung. **Ein Anbieter kann damit genau
   EIN Bereichs-Modul haben — ein zweites verdraengt das erste, still und vollstaendig.** Eine
   Kammer mit mehreren Templates verliert heute alle bis auf eines, und zwar lautlos.

   `logikModul` macht es bereits richtig: es schluesselt nach `id`. Die Bauform ist im Haus
   belegt, nicht erfunden.

   DER RUECKFALL IST PFLICHT, NICHT BEQUEMLICHKEIT: jedes bestehende Modul und jede Fixture
   traegt heute nur `herkunft`. Ohne Rueckfall waeren sie schlagartig kennungslos, und ein
   erneuter Einlass wuerde ERGAENZEN statt zu ersetzen — aus einem stillen Verdraengen wuerde
   ein stilles Verdoppeln. Additiv heisst hier: die Kennung praezisiert, wo es eine gibt. */
function _bereichsModulKennung(modul) {
  const k = (modul && typeof modul.kennung === 'string') ? modul.kennung.trim() : '';
  if (k) return k;
  const h = (modul && typeof modul.herkunft === 'string') ? modul.herkunft.trim() : '';
  return h || null;
}
/* NGO-Härtetest (04.09.2026): fünf unabhängige Testdateien griffen alle zum selben
   nicht-existenten Icon-Namen ('briefcase') — kein Tippfehler, ein fehlender Rückkanal. Bislang
   fiel ein unbekannter Name STILL auf den Register-Default zurück (kein Absturz, aber auch keine
   Meldung — der Herausgeber erfährt nie, dass seine Angabe verworfen wurde). Dieselbe Bauart wie
   bei unbekannten Top-Level-Schlüsseln und ungültigen Merkmalen/Rollen: die Angabe wird benannt
   VERWORFEN, nicht schweigend ignoriert — der Bestand bleibt unverändert lauffähig (derselbe
   Default wie bisher), nur nicht mehr stumm. Eine Funktion für alle drei Register mit optionalem
   Icon (Bereich/Situation/Assistent) — kein zweiter Vergleichsweg nötig. */
function _modulIconPruefen(roh, id, verworfene, fallback) {
  const iconRoh = (roh && typeof roh.icon === 'string') ? roh.icon.trim() : '';
  if (!iconRoh) return fallback;
  if (Object.prototype.hasOwnProperty.call(ICONS, iconRoh)) return iconRoh;
  if (!Object.keys(ICONS).length && /^[a-z][A-Za-z0-9]{0,40}$/.test(iconRoh)) return iconRoh;   // no symbols built in: nothing to compare with, the name stays
  verworfene.push({ id, grund: 'icon-unbekannt', was: iconRoh });
  return fallback;
}
/* ── DIE SEKTIONEN EINES BEREICHS-TEMPLATES ────────────────────────────────
   Prueft und uebernimmt, was ein Template an Struktur mitbringt. Zwei Dinge sind hier
   entschieden, und beide kommen aus Funden dieses Tages:

   ERSTENS: DIE SEKTIONS-BESCHRIFTUNG LAEUFT UEBER DENSELBEN LEBENDIGEN GETTER wie die
   Bereichs-Rubrik. Am 08.09.2026 ist gemessen worden, was passiert, wenn sie das nicht tut:
   `_bereichAusBuendelErzeugen` macht einen `JSON.parse(JSON.stringify(...))`-Schnappschuss,
   den kein Getter ueberlebt — und die englischen Pro-Rubriken fielen STILL auf Deutsch
   zurueck, 6 von 6, waehrend jede einzelne Zusicherung gruen blieb. Ein zweiter
   Beschriftungsweg ist die Fehlerquelle, nicht ein Umsetzungsfehler. Hier gibt es nur einen.

   ZWEITENS: EINE SEKTION OHNE LABEL FAELLT AUF IHRE ID ZURUECK, NICHT AUF `undefined`.
   Auch das ist ein gemessener Fund (v639, 07.09.2026, aus dem echten Browser): eine
   Sektions-Huelle ohne Label brach `renderSektor()` an `escapeHTML(sek.label)`. Der Rueckfall
   steht darum hier, im Getter — und NICHT als Vorab-Zuweisung, denn ein vorab gesetztes Label
   liest `_textsatzKnotenFuellen` als „schon da" und ueberspringt die echte Uebersetzung
   (derselbe Fund, Korrektur v640). Reihenfolge ist hier alles: Textsatz zuerst, ID zuletzt.

   Die Felder selbst werden hier NICHT geprueft — sie gehen denselben Weg wie die Felder des
   eingebetteten Buendels (`_buendelBereichZuFeldDefs` -> `buergermodulSektorErsetzen`), durch
   dieselbe `erstePartieFeldDefsPruefen`. Ein zweiter Pruefweg fuer dieselbe Sache waere genau
   die Naht, die dieser Zug schliesst. */
/* EINGEBAUTE BEREICHE: AUCH IHRE SEKTIONEN BLEIBEN OFFEN (Stufe 2, 09.09.2026).

   Die Bereichs-Ebene wurde weiter oben schon aufgetaut; DIESE Ebene blieb gefroren, und der
   Unterschied kostete den Boot. Gefunden hat ihn kein Unit-Test, sondern ein Blick in die
   BROWSER-Konsole:

       _alleModulRegisterAusDepotAnmelden: Fehler im Textsatz-Lauf
       TypeError: Cannot delete property …
       bereiche-umschalter im DOM: 0

   Die Sidebar rendert nicht mehr. Und die vm-Sandbox zeigte es NICHT: dort läuft beim Booten
   nur der FÜLL-Lauf (`_textsatzAufSektorenAnwenden`), der schreibt. Im Browser läuft beim
   Depot-Übergang `textsatzNeuAnwenden` — und das nimmt zuerst ZURÜCK, mit `delete`. Ein
   `delete` auf einer gefrorenen Sektion wirft, der Lauf bricht ab, die Navigation bleibt leer.

   Für ein ANGEDOCKTES Modul bleibt das Einfrieren: dort ist der Textsatz-Weg ein anderer und
   die Härtung gegen fremde Mutation gilt unverändert. */
/* B3 (16.09.2026, U2-ADR-398): die Feld-Beschriftungen eines angedockten, nicht eingebauten
   Bereichs lesen den Textsatz, wie die Sektion darüber es schon tat. Bis hierher kam nur der
   Bereichs- und Sektionsname über `textLesen`; Feld, Unterfeld und Option blieben die Fassung aus
   der Datei. Gemessen: privat-en zeigte die sieben Pro-Bereiche einer pro-en-Datei deutsch,
   obwohl sein Sprachmodul die englischen Texte trägt — pro-en selbst liest sie über
   `_bereichsErsatzFelderLebendigMachen`. Dieselben Kennungen wie dort.

   KOPIEN, NICHT DIE OBJEKTE AUS DER DATEI: die Felder kommen oft direkt aus `data` (Mitschrift);
   ein Getter dort schriebe beim Sichern die aufgelöste Sprache in die Datei zurück. */
function _templateFeldMitTexten(bereichId, feld) {
  if (!feld || typeof feld !== 'object' || typeof feld.id !== 'string') return feld;
  const kennung = bereichId + '.' + feld.id;
  const kopie = Object.assign({}, feld);
  _textGetterAnhaengen(kopie, 'label', kennung + '.label');
  if (typeof feld.hint === 'string' && feld.hint.trim()) _textGetterAnhaengen(kopie, 'hint', kennung + '.hint');
  if (Array.isArray(feld.unterFelder)) {
    kopie.unterFelder = feld.unterFelder.map((uf) => {
      if (!uf || typeof uf !== 'object' || typeof uf.id !== 'string') return uf;
      const u = Object.assign({}, uf);
      _textGetterAnhaengen(u, 'label', kennung + '/' + uf.id + '.label');
      return u;
    });
  }
  if (Array.isArray(feld.optionen)) {
    kopie.optionen = feld.optionen.map((o) => {
      if (!o || typeof o !== 'object' || typeof o.wert !== 'string') return o;
      const k = Object.assign({}, o);
      _textGetterAnhaengen(k, 'label', kennung + '/' + o.wert + '.label');
      return k;
    });
  }
  return kopie;
}

/* RUBRIKEN KOMMEN AUS DEM TEMPLATE (02.12.2026). Ein Abschnitt kann seine Karten selbst tragen: `karten: [{ id, felder, verweise? }]`.
   Sie gehen der Tabelle des Kerns (SEKTION_STATUSKARTEN_CLUSTER) vor; so legt ein Template neue Rubriken an, ohne Eingriff in den Kern.
   Der Titel einer Karte steht im Textsatz (`feldgruppe.<id>.label`), nie im Template oder im Kern. `felder` und `verweise` nennen nur
   Felder DESSELBEN Abschnitts; eine Kurzzeile (`verweise`) zeigt ein Feld einer anderen Karte mit Sprung dorthin. Was nicht passt, fällt
   und steht in `verworfene`. Ein Bereich „aus der Datei“ behält die Karten nicht (_BEREICH_AUS_DATEI_ABSCHNITT); er zeigt eine Karte je
   Abschnitt. Probe: tests/rubrik-medikation.test.js [Rubrik·Template]. */
const _KARTEN_ID_FORM = /^[a-z][a-z0-9-]{0,63}$/;
function _templateKartenPruefen(kennung, roh, felder, verworfene, frieren) {
  if (roh === undefined || roh === null) return null;
  if (!Array.isArray(roh)) { verworfene.push({ id: kennung, grund: 'karten-keine-liste' }); return null; }
  const vorhanden = new Set(felder.filter((f) => f && typeof f.id === 'string').map((f) => f.id));
  const raus = [];
  const gesehen = new Set();
  for (const k of roh) {
    const kid = (k && typeof k.id === 'string') ? k.id : '';
    if (!_KARTEN_ID_FORM.test(kid) || gesehen.has(kid)) { verworfene.push({ id: kennung, grund: 'karte-id', was: kid }); continue; }
    const eigene = (Array.isArray(k.felder) ? k.felder : []).filter((f) => typeof f === 'string' && vorhanden.has(f));
    if (!eigene.length) { verworfene.push({ id: kennung, grund: 'karte-ohne-feld', was: kid }); continue; }
    const verweise = (Array.isArray(k.verweise) ? k.verweise : []).filter((f) => typeof f === 'string' && vorhanden.has(f) && !eigene.includes(f));
    gesehen.add(kid);
    raus.push(frieren({ id: kid, felder: frieren(eigene), ...(verweise.length ? { verweise: frieren(verweise) } : {}) }));
  }
  return raus.length ? raus : null;
}
function _templateSektionenPruefen(bereichId, roh, verworfene) {
  const _eingebaut = BEREICH_IDS_EINGEBAUT.includes(bereichId);
  const _vielleichtFrieren = (o) => (_eingebaut ? o : Object.freeze(o));
  if (roh === undefined || roh === null) return _vielleichtFrieren([]);
  if (!Array.isArray(roh)) { verworfene.push({ id: bereichId, grund: 'sektionen-keine-liste' }); return _vielleichtFrieren([]); }
  const raus = [];
  const gesehen = new Set();
  for (const sek of roh) {
    if (!sek || typeof sek !== 'object') { verworfene.push({ id: bereichId, grund: 'sektion-kein-objekt' }); continue; }
    const sid = (typeof sek.id === 'string') ? sek.id.trim() : '';
    if (!sid) { verworfene.push({ id: bereichId, grund: 'sektion-ohne-id' }); continue; }
    if (gesehen.has(sid)) { verworfene.push({ id: bereichId, grund: 'sektion-doppelt', was: sid }); continue; }
    gesehen.add(sid);
    const inline = (typeof sek.label === 'string' && sek.label.trim()) ? sek.label.trim() : null;
    const kennung = bereichId + '#' + sid;
    /* `hint` REIST ÜBER DENSELBEN LEBENDIGEN GETTER wie das Label (08.09.2026), und das ist
       kein Zufall: `hint` ist eine TEXTSATZ-ART (`TEXTSATZ_ARTEN`), genau wie `label`,
       `beispiel` und `platzhalter`. Er steht darum GAR NICHT im Bündel-Eintrag — er kommt aus
       dem Satz, unter der Kennung `<bereich>#<sektion>.hint`. Sechs der damals dreizehn Bereiche
       tragen ihn; ohne ihn verliert ein migrierter Bereich sichtbaren Bürgertext, und keine
       Feld-Messung zeigt das.

       Ein zweiter Weg dafür wäre genau die Naht, gegen die dieser ganze Umbau gebaut ist. */
    const hintInline = (typeof sek.hint === 'string' && sek.hint.trim()) ? sek.hint : null;
    const _karten = _templateKartenPruefen(kennung, sek.karten, Array.isArray(sek.felder) ? sek.felder : [], verworfene, _vielleichtFrieren);
    raus.push(_vielleichtFrieren({
      id: sid,
      get hint() {
        let t = null;
        try { t = textLesen(kennung + '.hint'); } catch (_) { t = null; }
        if (typeof t === 'string' && t.trim()) return t;
        return hintInline === null ? undefined : hintInline;
      },
      felder: _vielleichtFrieren(Array.isArray(sek.felder)
        ? (_eingebaut ? sek.felder.slice() : sek.felder.map((f) => _templateFeldMitTexten(bereichId, f))) : []),
      ...(_karten ? { karten: _vielleichtFrieren(_karten) } : {}),
      /* Textsatz zuerst, dann das mitgelieferte Label, dann die ID. Wortgleich die
         Reihenfolge von `_bereichLabelText`, nur eine Ebene tiefer. */
      get label() {
        let t = null;
        try { t = textLesen(kennung + '.label'); } catch (_) { t = null; }
        if (typeof t === 'string' && t.trim()) return t;
        return inline || sid;
      },
    }));
  }
  return _vielleichtFrieren(raus);
}
