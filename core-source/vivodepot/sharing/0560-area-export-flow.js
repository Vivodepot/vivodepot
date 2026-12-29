// Dispatcher für sektor-deklarierte Export-Knöpfe (s.exporte).
function flowSektorExport(format, vorab) {
  if (!_exportFormatImProdukt(exportFormatFuerId(format))) return;
  if (_bundleRow(format)) return flowFormatBundleExport(format, undefined, vorab);   // U2-ADR-468: what holds it shut comes first
  if (_eigenerWert(EXPORT_FORMAT_BY_ID, format) && _formatReleaseReason(format)) { if (ui && ui.toast) ui.toast(STRINGS.modulFolgt, 'info'); return 'tor'; }
  if (formatAngaben(format).exportDialog === true) return flowSummaryExport(format, undefined, vorab);   // a format with a dialog of its own (its module says so)
  if (_documentsRow(format)) return flowDocumentSeriesExport(format, undefined, vorab);   // U2-ADR-471: release, then the reasons
  if (exportFormatFuerId(format)) return flowFormatExport(format, undefined, vorab);   // Teil 3 — Registry-Formate
}

/* ════════════════════════════════════════════════════════════════════════
   Format-Export-Modul (Teil 3) — deklarative formatListe('export')-Registry
   ────────────────────────────────────────────────────────────────────────
   „Herausholen" in offene/maschinenlesbare Formate. Andockt an
   kernAPI.exportiere(format, optionen). Liest AUSSCHLIESSLICH read-only über die
   Datenpfade (tiefKopie / data.sektoren[...]), fasst die Krypto NIE an. Jeder Eintrag
   ist reine Daten: { id, label (Bürger-Wort), mime, endung, dateibasis, baue(opt) }.
   Der Bürger sieht nie „Bundle"/„Claim"/„SD-JWT" — nur das Label. Neue Formate = neuer
   Registry-Eintrag, kein neuer Maschinen-Code. ════════════════════════════════════ */

// 3.1 — Voll-Export: das ganze (bereits entschlüsselte) Depot als Klartext-JSON. Read-only Kopie.
// optionen.sensibel === true schließt als sensibel markierte (Schema 21) bzw. schema-sensible
// Sektor-Felder ein; Standard: sie werden aus der Kopie entfernt (Zurückhaltung, wie die übrigen
// Export-Wege). Die Markierungs-Tabelle selbst (sensibelFelder) bleibt erhalten — sie trägt nur
// Marker, keine Werte; so überlebt die Markierung einen Re-Import.
// „Herausgabe ohne Auswahl" (13.08.2026), Zug 2 — Befund 2: der Sensibel-Filter erfasste
// bislang NUR `data.sektoren`. Jeder Schlüssel hier trägt Inhalte OHNE Feld-Ebene-Sensibel-Mechanik
// (anders als sektoren) — „vorsichtige Annahme, nicht die bequeme" heißt: ganz zurückhalten, nicht
// ungefiltert mitgeben.
// NACHTRAG („Die Mappe bleibt drin — und der Kontakt bekommt eine Markierung",
// 13.08.2026), Posten 1: die Produktentscheidung — Fassung A. `mappe` (Dateiinhalte, U2-ADR-013)
// steht jetzt HIER wie die anderen zwölf Schlüssel, keine Ausnahme mehr. Der Umzugsfall bleibt
// möglich: `{sensibel: true}` gibt weiterhin alles vollständig mit, kostet nur einen bewussten Griff.
const VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL = Object.freeze([
  'menschen', 'institutionen', 'situationen', 'bevollmaechtigte', 'todUebergangsWege',
  'ankerWechselEmpfehlung', 'schwangerschaften', 'delegationsGeschichte', 'verwalteteDepots',
  'uebergabeProtokoll', 'urheberschaft', 'dokumente', 'angehoerigen_passwort_ort', 'mappe',
  /* `eigeneWidersprueche` (Widerspruch-Selbstweg, additiv ohne Schemastufe): zurückgehalten wie die Delegationsgeschichte —
     ein Widerspruch sagt, wem die Person die Vertretung bestreitet; das ist eine Aussage über Dritte und eine Lebenslage. Beim
     Umzug geht er mit (`{sensibel: true}`), nicht in einer beiläufigen Ausgabe. */
  'eigeneWidersprueche',
  /* `zusammenstellungen` (Schema 67, Kette Auftrag 2 Zug 4): zurückgehalten wie das
     Übergabe-Protokoll daneben — sie trägt zwar keine Feldwerte, aber ihre Namen und ihr
     Zuschnitt sagen, WOFÜR jemand seine Daten bündelt („Heimaufnahme", „Anwalt"). Das ist
     eine Aussage über eine Lebenslage; sie geht beim Umzug mit (`{sensibel: true}`), nicht
     in einer beiläufigen Ausgabe. */
  'zusammenstellungen',
  /* `anfragen` (Schema 68, Kette Auftrag 7 Zug 6): zurückgehalten aus DEMSELBEN Grund wie
     die Zusammenstellungen daneben — sie tragen keine Feldwerte, aber WER Sie wonach gefragt
     hat, ist eine Aussage über eine Lebenslage (ein Pflegeheim, ein Anwalt, ein Arbeitgeber).
     Beim Umzug gehen sie mit (`{sensibel: true}`), nicht in einer beiläufigen Ausgabe. */
  'anfragen',
  /* `fragen` (Schema 95, U2-ADR-523, 06.11.2026): zurückgehalten wie die Anfragen — welche Frage jemand an seine Bank oder
     seine Apotheke stellen will, ist eine Aussage über eine Lebenslage. Beim Umzug gehen sie mit, nicht beiläufig. */
  'fragen',
  /* `posteingang` (Schema 103, U2-ADR-529, 17.11.2026): zurückgehalten wie die Mappe — es sind Dateien der Person (Befunde, Urkunden),
     nur noch ohne Bereich. Beim Umzug gehen sie mit, nicht beiläufig. */
  'posteingang',
  /* `messwerte` (Schema 110, Bauplan Geräte-Import M1): zurückgehalten wie die Angaben zur Gesundheit — eine Messreihe sagt über einen
     Körper mehr als jedes einzelne Feld. Beim Umzug geht sie mit, nicht beiläufig. */
  'messwerte',
  /* `dokumentOrte` (Schema 105, Bauplan Dokumente L1): zurückgehalten — ein Ablageort ist sensibel (Entscheidung 24.08.2026). */
  'dokumentOrte',
  /* `empfaengerkreise` (Schema 71, U2-ADR-156, 21.08.2026): zurückgehalten, und zwar aus dem
     schärfsten Grund dieser Liste. Der Schlüssel trägt keine Feldwerte, sondern die NAMEN der
     Menschen, die etwas bekommen, und den Zuschnitt je Mensch. In einer beiläufigen Ausgabe
     stünde damit die ganze Nachlassplanung: wer bedacht ist, wer nicht, und wer wieviel sieht.
     Dieselbe Sperre führt `EMPFAENGER_NIE` für den Empfänger-Ausschnitt — dort ist sie der
     erste Eintrag. Beim Umzug (`{sensibel: true}`) geht die Liste mit; sie gehört der Bürgerin. */
  'empfaengerkreise',
  /* `blattFelder` (Schema 72, U2-ADR-157): was die Bürgerin auf ein Angehörigen-Blatt gehoben
     hat. Zurückgehalten aus demselben Grund wie die Kreise darüber — die Tafel trägt keine
     Werte, aber sie sagt, WELCHE Angaben im Ernstfall für Fremde sichtbar sein sollen. Das ist
     eine Aussage über eine Vorsorge-Absicht und gehört nicht in eine beiläufige Ausgabe. Beim
     Umzug (`{sensibel: true}`) geht sie mit; sie gehört der Bürgerin. */
  'blattFelder',
  /* Die Schlüssel, die ein Thema anmeldet (Schema 101, U-7: welche Angaben die Person für Fremde auf ein Blatt lässt) — dieselbe Art
     Aussage wie `blattFelder`, darum dieselbe Sperre. Beim Umzug gehen sie mit. */
  ..._DEPOT_SCHLUESSEL_THEMEN.keys(),
  /* Zug 3 (17.08.2026): `bereicheVerwaist` trägt echte Feldwerte — und weil ihr Bereich der
     laufenden Liste unbekannt ist, kann `feldIstSensibel` sie GAR NICHT klassifizieren; genau
     darum gehören sie hierher und nicht in die strukturelle Liste.
     Der Umzugsfall bleibt möglich: `{sensibel: true}` gibt sie vollständig mit. */
  'bereicheVerwaist', 'feldDefinitionenVerwaist', 'bereicheVerwaistIdentitaet', // U2-ADR-187: dieselbe Sperre wie die Werte, die sie benennt
  /* M1 Zug 5/Zug 2 (18.08.2026): dasselbe Material wie `feldGueltigkeit`, nur der beim Umzug
     überstimmte Bereichswert. Er wird nirgends gelesen und nirgends angezeigt; ihn mitzugeben
     hiesse, einen überholten Wert in eine Übergabe zu schreiben, die niemand erwartet. */
  'feldGueltigkeitGerettet',
  /* U2-ADR-398 (08.09.2026, „das gekündigte Zimmer") — ANDERS als die übrigen
     Einträge dieser Klasse trägt `abWerkMitschrift` KEINEN Wert über die Bürgerin (reiner
     Produkt-Spiegel: Bereich/Logikmodul/Sprache, wie sie das anlegende Produkt ab Werk trug).
     Sie steht trotzdem hier, nicht in der strukturellen Klasse, weil sie NIE in eine Ausgabe
     gehört — nicht einmal beim Umzug (`{sensibel:true}`): die Bürgerin bekäme ihre eigene
     Struktur beim echten Umzug ohnehin über die Datei selbst (depotSerialisierenV4 schreibt
     `data` als Ganzes) oder ab Werk vom ZIEL-Produkt, ein zusätzlicher ~322 KB-Spiegel in einer
     Übergabe nützt niemandem. Darum die EINZIGE Ausnahme von der `!inklSensibel`-Bedingung
     unten — s. Kommentar an der Strip-Zeile in vollExportJSON. */
  'abWerkMitschrift',
  /* U2-ADR-467: die vorgeschlagenen Anschrift-Teile sind Werte über die Bürgerin und ihre Personen — zurückgehalten
     wie `menschen`; beim Umzug (`{sensibel: true}`) gehen sie mit, sonst stünde die Prüfung nach dem Umzug nicht mehr an. */
  'anschriftVorschlaege',
]);
/* ── DIE DRITTE KLASSE: „wird JE EINTRAG entschieden" ────────────────────────────────
   M1 Zug 5 / Zug 5 (18.08.2026), Produktentscheidung vom 18.08.2026 (Weg 3).

   WARUM `feldGueltigkeit` HIERHER WANDERT UND NICHT OBEN BLEIBT. Die Einstufung vom 17.08.
   war richtig für eine Tabelle, in der nur Modul-Einträge lagen: „gültig bis" IST eine Angabe
   über die Bürgerin, und bei einem Aufenthaltstitel verrät sie mehr als der Wert daneben.
   Der Umzug (Zug 1/Zug 2) schiebt aber vierzehn FELDWERTE hinein — sechs davon gehen heute im
   Klartext-Export mit. Als GANZER Schlüssel eingestuft, verschwänden sie ohne Entscheidung.

   `feldGueltigkeit[sektorId][feldId]` trägt DIESELBEN Schlüssel wie ein Bereichsfeld. Also
   wird jeder Eintrag genau so klassifiziert wie der Feldwert daneben — über `feldIstSensibel`,
   den einen Prüfpfad, der auch die Überschreibung der Bürgerin (`feldSensibelUeberschreibung`)
   bereits berücksichtigt. **Damit ändert der Umzug an der Herausgabe nichts:** es geht mit,
   was heute mitgeht, und zurück bleibt, was heute zurückbleibt.

   Der ausdrücklich genannte Fall bleibt zurückgehalten: `aufenthaltstitel_gueltig` trägt
   `sensibel: true`. Die Begründung vom 17.08. wird also nicht verworfen, sondern feldgenau
   erfüllt.

   EIN EINTRAG, DEN DER KATALOG NICHT KENNT, BLEIBT ZURÜCK. Wer nicht klassifizieren kann,
   darf nicht freigeben — dieselbe vorsichtige Annahme wie bei `bereicheVerwaist`. */
/* A363 (19.08.2026, Strang 10): `ausdruecklichKeine` ist dazugekommen, und der Grund ist ein
   gemessener Fund, keine Aufräumarbeit. Der Schlüssel stand als STRUKTURELL eingestuft und ging
   damit auch „ohne sensible Daten" vollständig mit — obwohl ALLE fünf Felder, die diesen Zustand
   überhaupt kennen (`KEINE_ANGABE_FELDER`: Allergien, Medikamente, Krankheiten,
   Voroperationen, Implantate), `sensibel: true` tragen. Die Empfängerin einer Ausgabe ohne
   sensible Daten las also „ausdrücklich keine Allergien, erklärt am …", während das Feld selbst
   zurückgehalten war. Eine Aussage ÜBER ein zurückgehaltenes Gesundheitsfeld ist selbst eine
   Gesundheitsaussage. Je Eintrag entschieden wie `feldGueltigkeit`: trägt das Feld `sensibel`,
   bleibt der Eintrag zurück und wird gezählt; mit sensiblen Daten reist er mit.
   UMKEHRBAR, falls die Produktentscheidung anders ausfällt — dann gehört
   der Schlüssel zurück in die strukturelle Klasse, und dieser Kommentar sagt, was das bedeutet. */
const VOLLEXPORT_FELDWEISE_SCHLUESSEL = Object.freeze(['feldGueltigkeit', 'ausdruecklichKeine']);
// Zug 3 desselben Auftrags — die Gegenprobe zu oben: JEDER Schlüssel aus `leeresDepot()` muss HIER
// benannt sein, sonst reißt der Wächter (`vollexport-schluessel-abdeckung.test.js`). Ein neuer
// Schlüssel im Grundgerüst zwingt so zu einer bewussten Klassifikation, statt sie zu vergessen —
// genau der Fehler, der Befund 2 erst entstehen ließ (menschen/institutionen/… wurden nie erwähnt).
const VOLLEXPORT_STRUKTURELL_SCHLUESSEL = Object.freeze([
  /* `angehoerigenCache` stand hier bis zum 21.08.2026 und ist mit dem Feld selbst entfallen
     (F5 Zug 2). Der Wächter `vollexport-schluessel-abdeckung` verlangt einen Eintrag für JEDEN
     Schlüssel aus `leeresDepot()` — ein Eintrag für einen Schlüssel, den es nicht mehr gibt,
     benennt nichts und wäre die Umkehrung desselben Fehlers. */
  'schemaVersion', 'kryptoVersion', 'sektoren', 'codes', 'sensibelFelder',
  /* `ausdruecklichKeine` stand hier bis zum 19.08.2026 und ist in die FELDWEISE Klasse gezogen
     (A363) — die Klassen sind ausschliesslich, ein Schlüssel steht in genau einer. */
  'feldDefinitionen', 'codeListen', 'rechtsraumModule', 'verwaltungsTyp',
  /* Glied 5: dieselbe Einordnung wie `rechtsraumModule` daneben — angedockte Module sind
     STRUKTUR, keine Bürgerdaten. Sie tragen Beschriftungen und Katalogeinträge, keine Werte
     über die Bürgerin; ein Umzug ohne sie käme in einem Depot an, das plötzlich anders spricht. */
  'textsatzModule', 'institutionsArten',
  /* Glied 7: dieselbe Einordnung, aus demselben Grund — ein Format-Kanal ist eine
     Beschreibung, kein Wert über die Bürgerin. Ein Umzug ohne ihn käme in einem Depot an,
     das eine Datei plötzlich nicht mehr lesen kann, die es gestern gelesen hat. */
  'formatModule',
  /* A389: dieselbe Einordnung, aus demselben Grund — ein angedockter Bereich ist eine
     Beschreibung (Kennung, Beschriftung, Fähigkeiten), kein Wert über die Bürgerin. Ein Umzug
     ohne ihn käme in einem Depot an, in dem die Hälfte der eigenen Einträge im Rettungsslot
     läge, weil ihr Bereich fehlt. */
  'bereichsModule',
  /* U2-ADR-187 (01.09.2026): dieselbe Einordnung wie `bereichsModule` direkt darüber, aus
     demselben Grund — Name/Icon eines angedockten Bereichs sind eine Beschreibung, kein Wert
     über die Bürgerin (so wenig sensibel wie der Rubrikname in der Seitenleiste selbst). Das
     verwaiste Gegenstück `bereicheVerwaistIdentitaet` steht dagegen in
     VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL — es benennt Werte, die diese Liste bereits zurückhält. */
  'bereichsIdentitaeten',
  /* Welche Module die Person aus diesem Depot herausgenommen hat (Befund VORDEPOT-RUECKWEG): Registertyp und Kennung, eine Beschreibung
     der Datei wie `bereichsModule`, kein Wert über die Person. Ohne ihn käme ein herausgenommenes Modul nach dem Umzug zurück. */
  'herausgenommeneModule',
  /* Die Zutatenliste (Spezifikation 9.8): beschreibt, woraus die Datei gebaut ist, kein Wert über die Person. */
  'zutatenliste',
  // Release-Manifeste: öffentliche Prüfsummen der Auslieferung, kein Wert über die Person.
  'releaseManifeste',
  /* Etappe 2g (U2-ADR-160): dieselbe Einordnung, aus demselben Grund wie `bereichsModule` direkt
     darüber — welche eingebauten Bereiche dieses Depot führt, ist eine Beschreibung der Datei,
     kein Wert über die Bürgerin. Ein Umzug ohne ihn käme in einem Depot an, das plötzlich wieder
     alle zwölf zeigt, obwohl es mit weniger angelegt wurde — Umbelegen statt Weglassen, genau
     das, was diese ADR ausschließt. */
  'bereichssatz',
  /* U2-ADR-246 (04.09.2026): dieselbe Einordnung wie `bereichsModule` weiter oben, aus demselben
     Grund — eine angedockte Situation (samt ihrer situationseigenen Feld-Definitionen) ist eine
     Beschreibung (Kennung, Beschriftung, Feld-Katalog), kein Wert über die Bürgerin. Die
     Bürgerin-eigenen WERTE (data.situationen[…]) liegen unverändert in der feldweisen Klasse
     (dieselbe Stelle, an der `data.sektoren[…]` liegt) — hier stehen nur die zwei neuen Register
     selbst, nicht ihr Inhalt beim Nachbarn. */
  'situationsModule', 'situationFeldDefinitionen',
  /* U2-ADR-250 (04.09.2026): dieselbe Einordnung wie `situationsModule` direkt darüber, aus
     demselben Grund — ein angedockter Assistent ist eine Beschreibung (Kennung, Beschriftung,
     Frage-Ablauf), kein Wert über die Bürgerin. Kein zweites Register für eigene Feld-
     Definitionen (anders als bei Situationen) — ein Assistenten-Schritt trägt sein Feld immer
     inline, es gibt keinen externen Katalog, der hier zusätzlich klassifiziert werden müsste. */
  'wizardsModule',
  /* U2-ADR-251 (04.09.2026): dieselbe Einordnung wie `wizardsModule` direkt darüber, aus
     demselben Grund — ein angedockter Ereignis-Achse-Eintrag ist eine Beschreibung (welche
     Sektor-/Situationsfelder auf welche Ereignisse reagieren), kein Wert über die Bürgerin. */
  'ereignisAchseModule',
  /* U2-ADR-435 (19.09.2026, ANG1): dieselbe Einordnung wie `situationsModule` — eine von der Datei
     mitgebrachte Angehörigen-Vorlage beschreibt Blätter (Kennung, Titel, Feld-Verweise), sie ist
     kein Wert über die Bürgerin. */
  'angehoerigenVorlagenModule',
  'inhaberPersonId', '_letzterAnlass', '_wiedereinstiegHinweisGezeigt',
  /* 23.12.2026: Diese Schlüssel entstehen erst im Gebrauch und stehen nicht im leeren Depot. Bis dahin gingen sie mit, ohne eingeordnet zu
     sein; seit ein unbekannter Schlüssel zurückgehalten wird, stehen sie hier namentlich, und der Export bleibt, wie er war: angedockte
     Module der übrigen Register, Sprache und Rechtsraum, übernommene Definitionen und Vorlagen, Stände und Hinweise der Anwendung. */
  'stellensatzModule', 'blattformatModule', 'bedingungskatalogModule', 'brandingModule', 'logikModule', 'erscheinungsModule', 'lokaleModelle',
  'gegenstellenModule', 'textsprache', 'rechtsraum', 'feldDefinitionenUebernommen', 'importierteVorlagen', 'sicherungsStand',
  'bedingungFestlegung', 'vorgeschlageneLage', 'erinnerungen', '_beispiel', '_vorfuehrung', '_vorschau', '_migrationHinweisNoetig',
  '_akteurBootstrapFehlerNoetig', ...LOADED_TERMS_KEYS,
]);
/* ══ Posten 4/1.1c (22.08.2026) — der Voll-Export gibt BEIDES mit ═══════════════════════════
   Entschieden: „wenn beides mitgeben nicht zu teuer ist, dann bauen. Remember:
   es soll 20 Jahre halten." Gemessen im Laufzettel: Median 14 Zeichen je Beschriftung, längste
   80 — ein Depot mit fünfzig angedockten Feldern wächst um rund zwei Kilobyte. Additiv, keine
   Migrationsstufe: alte Leser überspringen den neuen Schlüssel.

   DREI AUFLAGEN, und sie sind der ganze Grund für Sprache+Zeitpunkt:
   (1) BEIWERK, NIE SCHLÜSSEL — `rohSchluessel`/`rohesLabel` bleiben unverändert das, was im
       `depot`-Zweig ohnehin steht; kein Importpfad liest diesen Block (siehe Probe dazu).
   (2) SIE VERALTET, UND DAS MUSS MAN IHR ANSEHEN — ohne Sprache und Zeitpunkt wüsste niemand,
       ob eine mitgelieferte Beschriftung nach zwanzig Jahren noch gilt. Mit ihnen ist es eine
       Momentaufnahme mit Datum, keine Behauptung über heute.
   (3) ZWEI SICHERUNGEN DESSELBEN DEPOTS MÜSSEN GLEICH SEIN, WENN SICH NICHTS GEÄNDERT HAT —
       das gilt für `depot` (unverändert, der rohe Name trägt das), NICHT für diesen Block: er
       darf zwischen zwei Exporten unterschiedlich ausfallen, je nachdem, welcher Textsatz beim
       Klicken aktiv war. Das ist der Grund, aus dem „nur übersetzt, ohne den rohen Namen"
       verworfen wurde (Laufzettel 1.1c).

   SCHNITT GLIED 6 (23.08.2026, 1.4b): ein angedocktes FELD kann jetzt selbst Sprachvarianten
   mitbringen (`def.beschriftungen`) — fehlt ein externer Textsatz-Treffer, wird zuerst die zur
   aktiven Sprache passende Variante gezeigt, erst danach der rohe Standardwert `def.label`.
   `sprache` am Export-Eintrag bleibt ehrlich: `null`, wenn weder ein Textsatz noch eine passende
   Variante griff und auch keine Modul-Herkunftssprache (`def.sprache`) bekannt ist. */
function _angedockteBeschriftungenFuerExport(kopie) {
  const out = [];
  const aktiveSprache = (kopie && typeof kopie.textsprache === 'string' && kopie.textsprache.trim()) || null;
  const eintrag = (rohSchluessel, roh, kennung, herkunftSprache, beschriftungen) => {
    let ausSatz = null;
    try { ausSatz = textLesen(kennung); } catch (e) { ausSatz = null; }
    // Ein Textsatz-Modul kann `<sektorId>.<feldId>.label`/`<bereichId>.label` NIE über
    // AB_WERK_TEXTSATZ_DE liefern (der Satz kennt keine dieser Kennungen eingebaut, s.
    // `_istModulfeldKennung`/`_istBereichLabelKennung`) — ein Treffer heisst also immer:
    // ein zulaessig angedockter Textsatz hat sie geliefert, nichts Zufälliges.
    const kamAusSatz = typeof ausSatz === 'string' && ausSatz.trim() !== '';
    // Schnitt Glied 6 (1.4b): fehlt ein EXTERNER Textsatz-Treffer, kann das Modul selbst eine
    // zur aktiven Sprache passende Variante mitbringen (`beschriftungen`) — dieselbe Reihenfolge
    // wie am Bildschirm (`_templateLabelAktiv`): Textsatz zuerst, dann die eigene Variante.
    const ausVariante = (!kamAusSatz && aktiveSprache && _istSprachvariantenObjekt(beschriftungen)
      && typeof beschriftungen[aktiveSprache] === 'string' && beschriftungen[aktiveSprache].trim())
      ? beschriftungen[aktiveSprache] : null;
    out.push({
      rohSchluessel, rohesLabel: roh,
      uebersetzteBeschriftung: kamAusSatz ? ausSatz : (ausVariante || roh),
      sprache: kamAusSatz || ausVariante ? aktiveSprache : ((typeof herkunftSprache === 'string' && herkunftSprache.trim()) || null),
    });
  };
  for (const def of ((kopie && Array.isArray(kopie.feldDefinitionen)) ? kopie.feldDefinitionen : [])) {
    if (!def || typeof def.sektorId !== 'string' || !def.sektorId || typeof def.feldId !== 'string' || !def.feldId) continue;
    const roh = (typeof def.label === 'string' && def.label.trim()) || def.feldId;
    eintrag(def.sektorId + '.' + def.feldId, roh, def.sektorId + '.' + def.feldId + '.label', def.sprache, def.beschriftungen);
  }
  // Schnitt Glied 5 (23.08.2026, A484): `bereiche` ist seither ein Objekt (Schlüssel = ID),
  // wie `arten`/`typen` — dieselbe Umstellung wie bei `bereichsModulPruefen`.
  for (const modul of ((kopie && Array.isArray(kopie.bereichsModule)) ? kopie.bereichsModule : [])) {
    const bereiche = (modul && modul.bereiche && typeof modul.bereiche === 'object' && !Array.isArray(modul.bereiche))
      ? modul.bereiche : {};
    for (const id of Object.keys(bereiche)) {
      const b = bereiche[id];
      if (!b || typeof id !== 'string' || !id) continue;
      const roh = (typeof b.label === 'string' && b.label.trim()) || id;
      eintrag(id, roh, id + '.label', modul && modul.sprache);
    }
  }
  return out;
}
// U2-ADR-508 (17.09.2026): kein Bürgerweg mehr, nur internes Meßinstrument — der einzige Aufrufer
// (Einstellungen → Sichern & Wiederherstellen) ist entfernt, weil eine unverschlüsselte Volldatei
// von einer Weitergabe nicht zu unterscheiden war (Fund am U2-ADR-102-Untersagungs-Gate). Lesen
// läuft über die Lese-App, Umzug/Sicherung über den verschlüsselten Depot-Download
// ("Sicherungskopie erstellen"). Wer diese Funktion wieder an eine Oberfläche hängt, hebt genau
// diese Entscheidung auf — s. docs/adr/…-offener-json-vollexport-entfernt-2026-09-17.md.
function vollExportJSON(optionen) {
  const inklSensibel = !!(optionen && optionen.sensibel);
  const kopie = tiefKopie(data);
  /* FORMATFELD, NIE GELESEN (28.09.2026): `verselbststaendigungMoeglich` ist als totes Feld aus dem Depot entfernt
     (Entscheidung vom 20.09.2026, d38efd3d9 — es wurde nie gelesen). Das Exportformat verliert aber nie einen Schlüssel
     (der Migrationsbeleg des Referenzdepots: ein verschwundener Schlüssel ist ausnahmslos ein Bruch). Darum
     steht er hier, an dieser EINEN Stelle, als festes false; der Import nimmt ihn nicht mit (nicht in VOLLIMPORT_MITNEHMEN_SCHLUESSEL).
     Jedes andere Vorkommen im Code hält tests/verselbststaendigung-feld-entfernt.test.js an. */
  if (kopie) kopie.verselbststaendigungMoeglich = false;
  /* Code-Review K1 (15.09.2026): die Sicherungskopie der Stufe 81 trägt ALLE Bereichswerte unter den
     alten Schlüsseln — ungefiltert, auch die sensiblen. Sie gehört in KEINE Ausgabe, auch nicht in den
     Umzug (`{sensibel: true}`): der Import nimmt sie nicht mit (VOLLIMPORT_MITNEHMEN_SCHLUESSEL), sie
     bleibt allein in der verschlüsselten Depot-Datei. Unbedingt, wie abWerkMitschrift. */
  if (kopie && Object.prototype.hasOwnProperty.call(kopie, '_migrationSicherung81')) delete kopie._migrationSicherung81;
  if (kopie && Object.prototype.hasOwnProperty.call(kopie, '_migrationSicherung88')) delete kopie._migrationSicherung88;
  if (kopie && Object.prototype.hasOwnProperty.call(kopie, '_migrationSicherung90')) delete kopie._migrationSicherung90;
  /* Antwort-Seed (Wagen V2a): Material für die Schlüssel je Stelle, kein Wert über die Bürgerin. Unbedingt gelöscht, auch beim
     Umzug (`{sensibel: true}`) — er reist allein in der verschlüsselten Datei. Ein Umzug in ein anderes Depot bekommt dort
     beim ersten Bedarf einen eigenen. */
  if (kopie && Object.prototype.hasOwnProperty.call(kopie, ANTWORT_SEED_FELD)) delete kopie[ANTWORT_SEED_FELD];
  if (!inklSensibel && kopie && kopie.sektoren) {
    /* Einlass nur geprüft (29.11.2026): ein Bereich, dessen Modul nicht wirkt, gibt keinen sensiblen Wert heraus — weder ein Feld,
       das das Modul als sensibel führt, noch eines, das die Person als sensibel markiert hat. Ein Modul kann damit nur verbergen. */
    for (const b of _bereicheNichtWirksam(data)) {
      const sd = kopie.sektoren[b.id];
      if (!sd || typeof sd !== 'object') continue;
      for (const k of Object.keys(sd)) if (feldIstSensibel({ id: k, sensibel: b.sensibelAusModul.has(k) }, b.id)) delete sd[k];
    }
    const listeOhneSensibles = (sektorId, f, zeilen) => {
      for (const zeile of zeilen) {
        if (!zeile || typeof zeile !== 'object') continue;
        // Erst entscheiden, dann streichen (19.10.2026, Klasse FHIR-IPS-UNTERFELD-RUECKNAHME-IGNORIERT): die Entscheidung am
        // Unterfeld hängt an der Instrument-Art der Zeile — wer `instrument` zuerst strich, ließ jede spätere Rücknahme ins Leere laufen.
        // Die Freigabe des Felds trägt die Unterfelder (AUSGABE-LISTE-UNTERFELDER, 08.11.2026), wie in jedem Ausgabeweg.
        const freigabeTraegt = feldFreigabeTraegtUnterfelder(f, sektorId), whole = Object.assign({}, zeile);
        for (const uf of f.unterFelder.filter((u) => unterfeldAusgabeSensibel(sektorId, f.id, zeile, u, freigabeTraegt) && Object.prototype.hasOwnProperty.call(zeile, u.id))) {
          delete zeile[uf.id];
        }
        _cutOpensNoFilter(whole, zeile);
      }
    };
    // Eine stehengebliebene Umzugsquelle steht in keinem Template mehr (Befund KREIS-KONFLIKT-SENSIBEL): geschützt wie ihr Ziel.
    for (const u of FELD_UMZUEGE) {
      const [b, feldId] = u.von.split('.');
      const sd = kopie.sektoren[b];
      if (!sd || typeof sd !== 'object' || !Object.prototype.hasOwnProperty.call(sd, feldId) || feldDefFuer(b, feldId)) continue;
      const f = umzugQuelleDef(b, feldId);
      if (feldIstSensibel(f, b)) delete sd[feldId];
      else if (f.typ === 'liste' && Array.isArray(f.unterFelder) && Array.isArray(sd[feldId])) listeOhneSensibles(b, f, sd[feldId]);
    }
    for (const s of bereicheAlle()) {   // A389: vollExportJSON — sensible Werte auch in einem angedockten Bereich zurückhalten
      const sd = kopie.sektoren[s.id];
      if (!sd) continue;
      for (const sek of (s.sektionen || [])) {
        for (const f of (sek.felder || [])) {
          if (feldIstSensibel(f, s.id) && Object.prototype.hasOwnProperty.call(sd, f.id)) { delete sd[f.id]; continue; }
          // Zug 1 (Sensibel-Architektur, 09.08.2026): die Liste selbst ist nicht zurückgehalten —
          // trotzdem können einzelne Unterfelder ihrer Zeilen sensibel sein (z. B. konten.iban).
          if (f.typ === 'liste' && Array.isArray(f.unterFelder) && f.unterFelder.length && Array.isArray(sd[f.id])) {
            listeOhneSensibles(s.id, f, sd[f.id]);
          }
        }
      }
      /* ══ DIE ANGEDOCKTEN FELDER DESSELBEN BEREICHS (A359, Fund 1 — 20.08.2026) ═════════
         DER BEFUND, seit A350 offen und der einzige der fünf, bei dem Daten HINAUSGEHEN
         statt auszubleiben: Die Bürgerin markiert ein angedocktes Feld als sensibel. Beim
         Export „ohne sensible Daten" wird das Kern-Feld zurückgehalten — **das angedockte
         geht mit.** Die Schleife oben läuft über `s.sektionen[].felder`, und dort steht ein
         angedocktes Feld nicht.

         Die Markierung ist ein ausdrücklicher Wille, und sie wurde übergangen. Das wiegt
         schwerer als eine Anzeigelücke: eine fehlende Angabe kann man nachreichen, eine
         herausgegebene nicht zurückholen.

         ÜBER DIESELBE EINE PRÜFUNG (`feldIstSensibel`), nicht über eine zweite Regel — sie
         liest die Bürgerin-Markierung (`data.sensibelFelder`) und das Schema-Flag, und
         `_templateDefAlsFeld` reicht `sensibel` seit dem 20.08. durch. Zwei Prüfungen wären
         zwei Gelegenheiten, verschieden zu entscheiden. */
      const _angDefs = (kopie && Array.isArray(kopie.feldDefinitionen)) ? kopie.feldDefinitionen : [];
      for (const def of _angDefs) {
        if (!def || def.sektorId !== s.id || typeof def.feldId !== 'string') continue;
        if (!Object.prototype.hasOwnProperty.call(sd, def.feldId)) continue;
        let feld;
        try { feld = _templateDefAlsFeld(def); } catch (e) { continue; }
        if (feldIstSensibel(feld, s.id)) delete sd[def.feldId];
      }
    }
  }
  let zurueckgehalten;
  /* M1 Zug 5 / Zug 5 — die feldweise Einstufung, VOR der Ganz-Schlüssel-Runde: sie entscheidet
     je Eintrag, statt den Schlüssel als Ganzes zu leeren. Was sie zurückhält, wird unter
     demselben Namen gezählt wie ein ganz zurückgehaltener Schlüssel — die Bürgerin sieht eine
     Zahl, nicht zwei getrennte Klassen. */
  if (!inklSensibel && kopie) {
    for (const k of VOLLEXPORT_FELDWEISE_SCHLUESSEL) {
      const tabelle = kopie[k];
      if (!tabelle || typeof tabelle !== 'object') continue;
      let raus = 0;
      for (const sektorId of Object.keys(tabelle)) {
        const proBereich = tabelle[sektorId];
        if (!proBereich || typeof proBereich !== 'object') continue;
        for (const feldId of Object.keys(proBereich)) {
          const def = (typeof feldDefFuer === 'function') ? feldDefFuer(sektorId, feldId) : null;
          // Kein bekanntes Feld → keine Klassifikation möglich → zurückhalten.
          const zurueck = def ? feldIstSensibel(def, sektorId) : true;
          if (zurueck) { delete proBereich[feldId]; raus++; }
        }
        if (!Object.keys(proBereich).length) delete tabelle[sektorId];
      }
      if (raus) (zurueckgehalten || (zurueckgehalten = {}))[k] = raus;
    }
    // Ein Schlüssel, den keine der drei Listen kennt, wird ebenso zurückgehalten: Was nicht eingeordnet ist, geht nicht hinaus.
    const eingeordnet = new Set([...VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL, ...VOLLEXPORT_STRUKTURELL_SCHLUESSEL, ...VOLLEXPORT_FELDWEISE_SCHLUESSEL]);
    for (const k of [...VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL, ...Object.keys(kopie).filter((s) => !eingeordnet.has(s))]) {
      // U2-ADR-398: abWerkMitschrift zählt hier NICHT mit — sie trägt IMMER drei Schlüssel
      // (bereich/sprache/logikModul), auch leer im nativen Gerüst, das generische
      // Objekt-Schlüssel-Zählen dieser Schleife wäre irreführend („3" für ein leeres Depot).
      // Eigene, bedeutungsvolle Zählung + unbedingtes Zurückhalten direkt unten.
      if (k === 'abWerkMitschrift') continue;
      const wert = kopie[k];
      const anzahl = Array.isArray(wert) ? wert.length : (wert && typeof wert === 'object' ? Object.keys(wert).length : (wert ? 1 : 0));
      if (!anzahl) continue;
      (zurueckgehalten || (zurueckgehalten = {}))[k] = anzahl;
      kopie[k] = Array.isArray(wert) ? [] : (typeof wert === 'object' ? {} : (typeof wert === 'string' ? '' : null));
    }
  }
  /* U2-ADR-398 (08.09.2026) — abWerkMitschrift wird UNBEDINGT zurückgehalten, ANDERS als die
     übrige VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL-Klasse: nicht nur `if (!inklSensibel)`, sondern
     immer, auch beim Umzug (`{sensibel:true}`) — s. Begründung am Listeneintrag oben. Reiner
     Produkt-Spiegel, kein Wert über die Bürgerin, gehört in KEINE Ausgabe. */
  if (kopie && kopie.abWerkMitschrift) {
    const m = kopie.abWerkMitschrift;
    /* Seit 17.09.2026: drei weitere Fächer (rechtsraumKatalogQuelle/dokumente/
       basistemplate; Basistemplate: U2-ADR-505) zählen hier mit, genau wie bereichsErsatz — auch sie tragen echten
       Inhalt der Bürgerin und dürfen im „zurueckgehalten"-Beleg nicht verschwinden.
       Nachtrag (18.09.2026, Schnitt-Nachtrag, Fund `-d2`): dieselbe Zählung + Rückhaltung jetzt
       auch für Fach 8/9 (situationen/dokumentModule) — beim Nachziehen der zwei neuen Fächer
       gemessen, dass diese Stelle (nicht nur `_abWerkMitschriftErzeugen`/`_abWerkStrukturInsDepot`)
       dieselbe Erweiterung braucht: sonst würde ein neues Fach beim Vollexport zwar unbedingt
       mit-zurückgehalten (die volle Objekt-Ersetzung darunter trifft ohnehin jeden Schlüssel),
       aber NICHT im Beleg gezählt — ein still zu klein ausgewiesener „zurueckgehalten"-Wert. */
    const anzahl = (Array.isArray(m.bereich) ? m.bereich.length : 0)
      + (Array.isArray(m.logikModul) ? m.logikModul.length : 0)
      + (m.sprache ? 1 : 0)
      + (m.bereichsErsatz ? 1 : 0)
      + (m.rechtsraumKatalogQuelle ? 1 : 0)
      + (m.dokumente ? 1 : 0)
      + (m.basistemplate ? 1 : 0)
      + (Array.isArray(m.situationen) ? m.situationen.length : 0)
      + (Array.isArray(m.dokumentModule) ? m.dokumentModule.length : 0)
      + (Array.isArray(m.wizards) ? m.wizards.length : 0)
      + (Array.isArray(m.angehoerigen) ? m.angehoerigen.length : 0)
      + (Array.isArray(m.rechtsraumModule) ? m.rechtsraumModule.length : 0)
      + (Array.isArray(m.standardVorlagen) ? m.standardVorlagen.length : 0);
    if (anzahl) (zurueckgehalten || (zurueckgehalten = {}))['abWerkMitschrift'] = anzahl;
    kopie.abWerkMitschrift = { bereich: [], sprache: null, logikModul: [], bereichsErsatz: null, rechtsraumKatalogQuelle: null, dokumente: null, basistemplate: null, situationen: [], dokumentModule: [], wizards: [], angehoerigen: [], rechtsraumModule: [], standardVorlagen: [] };
  }
  if (!inklSensibel && kopie && kopie.codes) kopie.codes = _codesFuerAusgabe(kopie.codes, kopie);   // auch hier keine Namen zurückgehaltener Angaben
  const out = {
    _typ: 'vivodepot-klartext-export',
    _hinweis: formatAngaben('json').hinweis,
    _version: fassungAnzeige(),
    _exportiertAm: new Date().toISOString(),
    depot: kopie,
  };
  if (zurueckgehalten) out._zurueckgehalten = zurueckgehalten;
  // Posten 4/1.1c — NACH allen Rückhalte-Schritten: `feldDefinitionen`/`bereichsModule` selbst
  // sind Beschreibungen (s. VOLLEXPORT_STRUKTURELL_SCHLUESSEL oben, führt `bereichsModule`) und
  // von der sensiblen/feldweisen Rückhaltung nicht berührt — `kopie` trägt sie hier unverändert.
  const beschriftungen = _angedockteBeschriftungenFuerExport(kopie);
  if (beschriftungen.length) {
    out._angedockteBeschriftungen = { erzeugtAm: out._exportiertAm, eintraege: beschriftungen };
  }
  return out;
}

// Sprechender Dateiname eines Format-Exports (analog depotDateiname): Basis + optional Vorname.
// „White Label bis ins PDF" (10.09.2026): jede Registry-`dateibasis` beginnt mit
// dem Literal 'Vivodepot_' (s. formatListe('export') unten) — hier, am EINEN Leseort, durch die aktive
// Marke ersetzt (Funktions-Replacer, damit ein '$' im Markennamen nicht als Ersetzungsmuster
// missverstanden wird). Der Registry-Eintrag selbst bleibt unverändert lesbar/unverändert
// dokumentiert — kein zweiter Ort, an dem 'Vivodepot_' zehnfach editiert werden müsste.
// Ohne Vornamen (28.09.2026, DATEINAME-PERSON): ein Dateiname liegt außerhalb jeder Verschlüsselung.
/* Die Basis eines Format-Exports: Marke und das Wort aus dem Sprachmodul (_dateinameWort). Ein Registry-Eintrag nennt den Schlüssel
   seines Worts in `dateiname`; `dateinameStandard` hängt den Namen eines Standards an ('FIM'), der kein Wort einer Sprache ist.
   Ohne `dateiname` (ein Formatmodul) gilt die `dateibasis`: beginnt sie mit dem Namen der Urheberin, steht dort die Marke und das Wort dahinter. */
const _fileBasePrefix = () => HERKUNFTSORT_ANGABEN.urheberin.marke + '_';   // read on call: the kernel without modules has to load too
function _exportDateinameBasis(def) {
  const d = def || {};
  if (d.dateiname) return _dateiNamePraefix() + '_' + _dateinameWort(d.dateiname) + (d.dateinameStandard ? '_' + d.dateinameStandard : '');
  const prefix = _fileBasePrefix(), roh = String(d.dateibasis || (prefix + d.id));
  return roh.startsWith(prefix) ? _dateiNamePraefix() + '_' + _dateinameWort(roh.slice(prefix.length)) : _dateinameWort(roh);
}
function exportDateiname(def, endung) {
  const basis = _exportDateinameBasis(def);
  const vorgabe = def.endung || 'json';   // die Endung des Eintrags; ein Aufrufer kann sie für eine Ausgabeform ersetzen
  return basis + '.' + (endung || vorgabe);
}

// Serialisiert ein Builder-Ergebnis. UI-Meta-Schlüssel (`__`-Präfix, z. B. __zurueckgehalten) sind
// NICHT für die Datei/den Empfänger gedacht und werden hier verworfen; Credential-Meta (`_`-Präfix wie
// _hinweis/_sd_felder/_eingabe) bleibt erhalten.
function formatSerialisieren(roh) {
  return (typeof roh === 'string') ? roh : JSON.stringify(roh, (k, v) => (k.slice(0, 2) === '__' ? undefined : v), 2);
}
// Reiner, testbarer Inhalts-Erzeuger: ruft den Builder und serialisiert (Objekt → JSON-Text). Ein `kompakt`-Format
// (die sd-jwt-vc-*-Exporte, U2-ADR-457) gibt die selbst signierte SD-JWT-Form aus — dann ein Promise auf den Text.
function formatExportInhalt(def, optionen) {
  const roh = def.baue(optionen || {});
  return def.kompakt ? formatAusgabeErzeugen(def, roh).then((a) => a.inhalt) : formatSerialisieren(roh);
}
// Text, MIME-Typ und Endung der Datei. Für `kompakt`-Formate die SD-JWT-Serialisierung; kann der Browser kein Ed25519,
// die unsignierte Selbstauskunft unter eigenem typ (application/jwt, .jwt) — nie ein unsigniertes „SD-JWT".
async function formatAusgabeErzeugen(def, roh) {
  // Vorgabewerte des Eintrags, keine Entscheidung
  const endung = def.endung || 'json';
  const mime = def.mime || 'application/json';
  if (!def.kompakt) return { inhalt: formatSerialisieren(roh), mime, endung, signiert: false };
  const r = await _calledFormat('signedClaims', 'serialize')(roh);
  return r.signiert
    ? { inhalt: r.serialisierung, mime, endung, signiert: true }
    : { inhalt: r.serialisierung, mime: _calledFormat('signedClaims', 'mime')(false), endung: 'jwt', signiert: false };
}

// Datei-Download eines Registry-Formats. Spiegelt den Download-Pfad der übrigen Exporte.
/* Ein Credential (SD-JWT-VC-Form) ohne einen einzigen Claim. */
function _credentialOhneClaims(roh) {
  return !!(roh && typeof roh === 'object' && roh.claims && typeof roh.claims === 'object'
    && !Array.isArray(roh.claims) && Object.keys(roh.claims).length === 0);
}
/* U2-ADR-465 Nachtrag: Wortlaut je Rolle und je Grund. Welcher Text gilt, steht im Format-Modul (`format-angaben`, Zeile `anhang`). */
function _formatAnhangRolleText(rolle) {
  const kennung = _eigenerWert(formatAngaben('anhang').texte || {}, rolle);   // Rolle → Textkennung, aus dem Format-Modul
  return (kennung && STRINGS[kennung]) || rolle;
}
function _formatAnhangGrundText(grund) {
  const kennung = _eigenerWert(formatAngaben('anhang').gruende || {}, grund);   // Grund → Textkennung, aus dem Format-Modul
  return (kennung && STRINGS[kennung]) || grund;
}
function _formatAnhangGruendeSagen(def, gruende) {
  const satz = (g) => String(_formatAnhangGrundText(g.grund))
    .replace('{rolle}', () => _formatAnhangRolleText(g.rolle)).replace('{mappe}', () => STRINGS.navMappe);
  if (typeof ui !== 'undefined' && ui.modal) {
    ui.modal({ titel: def.label, koerperHTML: textElement('p', 'class="einst-hint"', STRINGS.formatAnhangKeineDatei)
      + _gruendeAlsListeHTML(gruende, satz),
      primaerLabel: STRINGS.btnSchliessen, onPrimaer: (sch) => sch(), ohneAbbrechen: true });
  }
}
/* Die Kandidaten je Rolle aus „Meine Dokumente“: nie eine von Vivodepot erzeugte Datei; für den Nachweis der Vollmacht nur die
   Urschrift, auf die das Dokument der Vorsorgevollmacht zeigt (`_heldOriginal`); für das Lichtbild nur JPEG oder PNG. */
function formatAnhangKandidaten(rolle) {
  const r = anhangRolle(rolle);
  if (!r) return [];
  if (r.urschrift) { const u = _heldOriginal({}); return (u.datei && u.grund === 'urschrift-unbestaetigt') ? [u.datei] : []; }
  return (data && Array.isArray(data.mappe) ? data.mappe : [])
    .filter((m) => m && !_madeByVivodepot(m) && (!r.mime || r.mime.indexOf(String(m.mime || '')) >= 0));
}
/* Die Wahl beim Export: je Rolle eine Datei oder keine. Der Knopf ist die Bestätigung, dass es die Nachweise sind. */
const _DIALOG_OPEN = 'frage';   // a step before the export waits for the person
function _formatAnhangWahl(def, exportOpt, weiter, beiAbbruch) {
  if (!(typeof ui !== 'undefined' && ui.modal) || !def.anhaenge || !def.anhaenge.length) return weiter(exportOpt);
  const zeilen = def.anhaenge.map((a) => {
    const kand = formatAnhangKandidaten(a.rolle);
    const optionen = '<option value="">' + escapeHTML(STRINGS.formatAnhangKeiner) + '</option>'
      + kand.map((m) => '<option value="' + escapeAttr(m.id) + '">' + escapeHTML(m.beschriftung || m.dateiname || m.id) + '</option>').join('');
    return '<label class="einst-hint" for="fa-' + escapeAttr(a.rolle) + '">' + escapeHTML(_formatAnhangRolleText(a.rolle))
      + escapeHTML(a.pflicht ? ' ' + STRINGS.formatAnhangPflicht : '') + '</label>'
      + '<select id="fa-' + escapeAttr(a.rolle) + '" data-anhang-rolle="' + escapeAttr(a.rolle) + '">' + optionen + '</select>';
  }).join('');
  ui.modal({
    titel: STRINGS.formatAnhangTitel,
    koerperHTML: '<p class="einst-hint">' + escapeHTML(STRINGS.formatAnhangText.replace('{mappe}', () => STRINGS.navMappe)) + '</p>' + zeilen,
    primaerLabel: STRINGS.formatAnhangBestaetigen,
    onPrimaer: (schliessen) => {
      const anhaenge = {};
      for (const a of def.anhaenge) {
        const el = document.getElementById('fa-' + a.rolle);
        if (el && el.value) anhaenge[a.rolle] = String(el.value);
      }
      schliessen();
      return weiter(Object.assign({}, exportOpt || {}, { anhaenge }));
    },
    onAbbrechen: typeof beiAbbruch === 'function' ? beiAbbruch : undefined,
  });
  return _DIALOG_OPEN;
}
/* U2-ADR-465 Nachtrag (W6): drei Sätze für neun Gründe — die Person braucht das Feld und ob es fehlt, falsch steht oder nicht passt. */
const _FORMAT_VORPRUEFUNG_SATZ = Object.freeze({
  pflicht: () => STRINGS.formatVorpruefungFehlt,
  anzahl: () => STRINGS.formatVorpruefungStelle, reihenfolge: () => STRINGS.formatVorpruefungStelle, unbekannt: () => STRINGS.formatVorpruefungStelle,
});
/* U2-ADR-465 Nachtrag (W6b): „Was diese Datei enthält“ — zugeklappt; in der Kopfzeile die Zahl je Herkunft als Text-Chip, aufgeklappt je
   geschriebenem Wert Name, Wert und Herkunft. Eine Zeile, deren Ziel die Vorprüfung beanstandet, trägt nur ein Warnzeichen am Wert.
   Eine Depot-Zeile führt zum Feld. Kein Erklärsatz (Gestaltungsleitung 05.11.2026, Muster statt Hinweissatz). */
const _FORMAT_HERKUNFT_FOLGE = Object.freeze(['depot', 'antrag', 'uebergabe', 'abgeleitet', 'fest', 'anhang', 'vertreter']);
const _FORMAT_HERKUNFT_TEXT = Object.freeze({
  depot: () => STRINGS.formatHerkunftDepot, antrag: () => STRINGS.formatHerkunftAntrag, abgeleitet: () => STRINGS.formatHerkunftAbgeleitet,
  uebergabe: () => STRINGS.formatHerkunftUebergabe,
  fest: () => STRINGS.formatHerkunftFest, anhang: () => STRINGS.formatHerkunftAnhang, vertreter: () => STRINGS.formatHerkunftVertreter,
});
/* Gebaut aus Elementen, nicht als HTML-Zeichenkette (Wort 08.11.2026): Name, Wert, Herkunft und Ziel jeder Zeile kommen nur über
   textContent und Attribute in die Seite. HTML-Senken gibt es hier genau zwei, je ein festes SVG aus ICONS (Vertreter-Zeichen am
   Chip, Warnzeichen am Wert); ihr Argument ist immer ein ICONS-Ausdruck, nie ein Wert aus der Datei oder dem Depot
   (Probe: tests/format-herkunft.test.js [Senken]). `doc` ist für die Probe ersetzbar. */
function _formatHerkunftChip(doc, art, vorne) {
  const text = (_eigenerWert(_FORMAT_HERKUNFT_TEXT, art) || (() => art))();
  const chip = doc.createElement('span');
  chip.className = 'format-herkunft-chip';
  chip.setAttribute('data-herkunft', String(art));
  if (art === 'vertreter') {
    const zeichen = doc.createElement('span');
    zeichen.setAttribute('aria-hidden', 'true');
    zeichen.innerHTML = svgIcon(ICONS.users, 'iconNote');
    chip.appendChild(zeichen);
  }
  chip.appendChild(doc.createTextNode((art === 'vertreter' ? ' ' : '') + (vorne ? vorne + ' ' : '') + text));
  return chip;
}
function _formatInhaltKnoten(zeilen, fehler, doc = document) {
  if (!Array.isArray(zeilen) || !zeilen.length) return null;
  const beanstandet = new Set((fehler || []).map((f) => f.ziel));
  const zahl = (art) => zeilen.filter((z) => z.art === art).length;
  const wertText = (w) => (Array.isArray(w) ? listed(w) : String(w));
  const el = (tag, klasse, text) => {
    const e = doc.createElement(tag);
    if (klasse) e.className = klasse;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const details = el('details', 'format-inhalt');
  const summary = el('summary');
  summary.appendChild(el('span', '', STRINGS.formatInhaltTitel));
  const pfeil = el('span', 'format-inhalt-pfeil', uiGlyph('disclosure'));
  pfeil.setAttribute('aria-hidden', 'true');
  summary.appendChild(pfeil);
  for (const art of _FORMAT_HERKUNFT_FOLGE) if (zahl(art)) summary.appendChild(_formatHerkunftChip(doc, art, String(zahl(art))));
  details.appendChild(summary);
  const liste = el('ul', 'format-inhalt-liste');
  for (const z of zeilen) {
    const li = el('li');
    li.setAttribute('data-ziel', String(z.ziel));
    const [bereich, feld] = z.art === 'depot' ? String(z.quelle).split('.') : [];
    const name = el('span', 'format-inhalt-name');
    if (feld) {
      // Eine Depot-Zeile führt zum Feld (derselbe Sprung wie bei den Prüfterminen); der Export ist damit beendet, nichts gespeichert.
      const knopf = el('button', 'btn-text format-inhalt-sprung', String(z.name));
      knopf.type = 'button';
      knopf.setAttribute('data-sektor', bereich);
      knopf.setAttribute('data-feld', feld);
      knopf.onclick = () => prueftermineSpringeZuFeld(bereich, feld);
      name.appendChild(knopf);
    } else name.textContent = String(z.name);
    li.appendChild(name);
    const wert = el('span', 'format-inhalt-wert', wertText(z.wert));
    if (beanstandet.has(z.ziel)) {
      const warn = el('span');
      warn.setAttribute('role', 'img');
      warn.setAttribute('aria-label', STRINGS.formatInhaltWarnungAria);
      warn.innerHTML = svgIcon(ICONS.alertTriangle, 'iconNote');
      wert.appendChild(doc.createTextNode(' '));
      wert.appendChild(warn);
    }
    li.appendChild(wert);
    li.appendChild(_formatHerkunftChip(doc, z.art));
    liste.appendChild(li);
  }
  details.appendChild(liste);
  return details;
}
// Der Ort der Inhaltsliste im Dialog; der Dialog trägt nur diesen leeren Platzhalter als HTML, die Liste kommt als Element hinein.
const _FORMAT_INHALT_ORT = '<div class="format-inhalt-ort"></div>';
function _formatInhaltEinsetzen(zeilen, fehler) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  const ort = document.querySelector('#modal-inhalt .format-inhalt-ort');
  const knoten = ort ? _formatInhaltKnoten(zeilen, fehler) : null;
  if (knoten) ort.appendChild(knoten);
}
function _formatVorpruefungSagen(def, fehler, herkunft) {
  const satz = (f) => String(((_eigenerWert(_FORMAT_VORPRUEFUNG_SATZ, f.grund)) || (() => STRINGS.formatVorpruefungWert))() || f.grund)
    .replace('{name}', () => f.name);
  if (typeof ui !== 'undefined' && ui.modal) {
    // Die Fehler stehen als eigener offener Block über der Inhaltsliste (Gestaltungsleitung (c), 05.11.2026).
    ui.modal({ titel: def.label, koerperHTML: textElement('p', 'class="einst-hint"', STRINGS.formatVorpruefungKeineDatei)
      + _gruendeAlsListeHTML(fehler, satz) + _FORMAT_INHALT_ORT,
      primaerLabel: STRINGS.btnSchliessen, onPrimaer: (sch) => sch(), ohneAbbrechen: true });
    _formatInhaltEinsetzen(herkunft, fehler);
  }
}
/* Nachtrag 02.12.2026: PDF und Link ohne die Datei im Standard. Der Link trägt die Angaben als JSON (Name, Wert, Herkunft), dieselben
   Zeilen wie das PDF; der QR-Code führt zur Abholseite. */
function _formatOhneStandardDatei(def, optionen, zeilen, gruende) {
  const name = (g) => {
    const u = g.uebergabe && (def.uebergabeFelder || []).find((x) => x.id === g.uebergabe);
    const a = g.antrag && (def.antragsfragen || []).find((x) => x.id === g.antrag);
    return u ? u.beschriftung : a ? a.frage : (g.leer || g.beschriftung || '');
  };
  /* 22.12.2026: zwei Sätze. Werte der Stelle: „… sobald die Stelle … übergibt“. Offene Angaben der Person, ein ungesehenes leeres Feld oder
     eine Pflichtangabe, die diese Fassung nicht abbildet: „Für die Datei fehlen noch Angaben: …“ (Schlüssel formatOhneStandardDateiAngaben).
     Solange kein Textsatz den neuen Schlüssel trägt, gilt für alles der bisherige Satz. Probe: tests/format-modul-beschriftung-und-pflicht.test.js. */
  const angabenSatz = textLesen('strings:formatOhneStandardDateiAngaben.text');
  const vonStelle = gruende.filter((g) => g.uebergabe || !angabenSatz);
  const vonPerson = angabenSatz ? gruende.filter((g) => !g.uebergabe) : [];
  const liste = (gs) => listed(gs.map(name).filter(Boolean));
  const satz = [vonStelle.length ? STRINGS.formatOhneStandardDatei.replace('{felder}', () => liste(vonStelle)) : '',
    vonPerson.length ? angabenSatz.replace('{felder}', () => liste(vonPerson)) : ''].filter(Boolean).join(' ');
  /* Fehlt eine Antwort der Person, führt der Weg zurück zur Frage: derselbe Schritt „Angaben für diesen Antrag“, danach wieder dieselbe Ausgabe.
     Die Antworten gehen nie ins Depot (U2-ADR-465 Nr. 25). The overview is closed by then, so the suggested answers and the file are both built
     under its selection. */
  const offenBeiPerson = gruende.some((g) => g.antrag) && (def.antragsfragen || []).length > 0;
  const zurueck = offenBeiPerson ? () => {
    const o = Object.assign({}, optionen, { antrag: undefined, uebergabe: undefined, _antragGruende: undefined, _herkunft: undefined, _ausgabeWahl: true });
    delete o._antragPdf;   // the PDF of the application is built again, with the later answer
    mitAuswahl(o._auswahl, () => _formatAngabenSchritt(def, o, (o3) => mitAuswahl(o._auswahl, () => _formatExportDownload(def, o3))));
  } : null;
  const pdf = () => flowBereichPdf(def.sektor, Object.assign({}, optionen, { _ausgabeWahl: undefined, _antragGruende: undefined, _herkunft: undefined,
    _formatInhalt: { titel: def.label, zeilen } }));
  const inhalt = JSON.stringify({ format: def.id, titel: def.label, angaben: zeilen.map((z) => ({ name: String(z.name), wert: z.wert, herkunft: z.art })) }, null, 2);
  const blob = new Blob([inhalt], { type: 'application/json' });
  const link = LINK_SENDEN_FUER_AUSZUEGE ? () => flowLinkSenden((o) => _calledFormat('keyedLink', 'from-file')(blob, Object.assign({ mime: 'application/json' }, o)), def.label,
    { nachfrage: { weg: def.id, vorbelegung: { umfang: def.label } } }) : null;
  if (typeof ui === 'undefined' || !ui.modal) return pdf();
  ui.modal({ titel: def.label, koerperHTML: textElement('p', 'class="einst-hint" id="format-ohne-standard"', satz) + _FORMAT_INHALT_ORT,
    primaerLabel: STRINGS.antwortPdfKnopf, onPrimaer: (sch) => { sch(); pdf(); },
    zweitAktion: link ? { label: STRINGS.linkSendenKnopf, handler: (sch) => { sch(); link(); } } : undefined,
    drittAktion: zurueck ? { label: STRINGS.btnZurueck, handler: (sch) => { sch(); zurueck(); } } : undefined });
  _formatInhaltEinsetzen(zeilen, []);
}
/* PDF-Modell aus den Zeilen einer Format-Datei (Nachtrag 02.12.2026, K4): dieselbe Form wie bereichVollModell, eine Sektion. */
function _formatInhaltPdfModell(inhalt) {
  const text = (w) => (typeof w === 'boolean' ? (w ? STRINGS.formatAngabenJa : STRINGS.formatAngabenNein) : Array.isArray(w) ? listed(w) : String(w));
  const zeilen = (inhalt.zeilen || []).map((z) => ({ label: String(z.name), wert: text(z.wert) }));
  return { titel: String(inhalt.titel || ''), untertitel: STRINGS.exportBereichPdfUntertitel,
    bereiche: [{ id: 'format', titel: String(inhalt.titel || ''), leer: zeilen.length === 0, sektionen: zeilen.length ? [{ titel: '', zeilen }] : [] }],
    absenzZurueckgehalten: 0 };
}
/* Ein Feld des Schritts „Angaben für diesen Antrag“ in seinem Label (wie im Fragen-Dialog): das Label umschließt das Feld, keine erzeugte ID.
   Gelesen wird über data-format-angabe mit der Stelle der Angabe. `gewaehlt`: der vorgeschlagene Wert einer Einfachauswahl oder null.
   Die Einträge von ja/nein kommen aus dem Textsatz (Teil D in tools/sprachluecken-messen.js als „formatAngabe“). */
function _formatAngabeFeldHTML(f, i, gewaehlt) {
  const merk = 'data-format-angabe="' + escapeAttr(String(i)) + '"';
  const kopf = '<div class="format-angabe"><label>' + escapeHTML(f.beschriftung);
  if (f.typ === 'mehrfachauswahl' || f.typ === 'janein' || f.typ === 'auswahl') {
    const mehrfach = f.typ === 'mehrfachauswahl';
    const werte = f.typ === 'janein' ? [['ja', STRINGS.formatAngabenJa], ['nein', STRINGS.formatAngabenNein]] : Object.keys(f.werte || {}).map((c) => [c, f.werte[c]]);
    const wahl = mehrfach ? null : gewaehlt;
    // Jeder Wert und jede Bezeichnung einzeln maskiert; als HTML-Bauer in tools/textknoten-verkettung-grundlinie.json gezählt (Wort der Gegenlesung 17.12.2026).
    const auswahlOptionen = (mehrfach ? '' : '<option value=""></option>') + werte.map(([w, l]) => '<option value="' + escapeAttr(w) + '"' + (w === wahl ? ' selected=""' : '') + '>' + escapeHTML(l) + '</option>').join('');
    return kopf + '<select ' + merk + (mehrfach ? ' multiple=""' : '') + '>' + auswahlOptionen + '</select></label></div>';
  }
  return kopf + '<input ' + merk + ' type="' + escapeAttr(_eigenerWert(_FORMAT_ANGABEN_EINGABE, f.typ) || 'text') + '"' + (f.typ === 'zeitpunkt' ? ' step="1"' : '') + '></label></div>';
}
/* Nachtrag 02.12.2026 (K2): der Schritt „Angaben für diesen Antrag“. Er fragt die Fragen des Antrags (`antragsfragen`) und die Werte der
   Stelle (`uebergabeFelder`) ab, in der Folge der Zuordnung; ohne beides geht es direkt weiter. Nichts davon geht ins Depot. */
const _FORMAT_ANGABEN_EINGABE = Object.freeze({ text: 'text', datum: 'date', zeitpunkt: 'datetime-local' });
function _formatAngabenSchritt(def, exportOpt, weiter, beiAbbruch) {
  const fragen = (def.antragsfragen || []).map((f) => Object.assign({ art: 'antrag', beschriftung: f.frage }, f));
  const stelle = (def.uebergabeFelder || []).map((u) => Object.assign({ art: 'uebergabe' }, u));
  const alle = fragen.concat(stelle);
  if (!alle.length || typeof ui === 'undefined' || !ui.modal) return weiter(exportOpt);
  // Nachtrag 02.12.2026 (K10): Vorschläge und Vorbelegungen aus dem Depot stehen schon gewählt da; die Person kann sie ändern.
  const vorab = typeof def.antragVorschlaege === 'function' ? def.antragVorschlaege(exportOpt) : {};
  const vorgewaehlt = (f) => (f.art !== 'antrag' || !Object.prototype.hasOwnProperty.call(vorab, f.id) || vorab[f.id] === undefined) ? null
    : (f.typ === 'janein' ? (vorab[f.id] ? 'ja' : 'nein') : String(vorab[f.id]));
  const feldHTML = (f, i) => _formatAngabeFeldHTML(f, i, vorgewaehlt(f));
  const html = alle.map((f, i) => (i === fragen.length && stelle.length ? textElement('p', 'class="einst-hint"', STRINGS.formatAngabenUebergabeHinweis) : '') + feldHTML(f, i)).join('');
  ui.modal({ titel: STRINGS.formatAngabenTitel, koerperHTML: html, primaerLabel: STRINGS.wizWeiter,
    onPrimaer: (sch) => {
      const antrag = {}, uebergabe = {};
      alle.forEach((f, i) => {
        const e = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('[data-format-angabe="' + i + '"]') : null;
        if (f.typ === 'mehrfachauswahl') {
          const gew = (e && e.selectedOptions) ? Array.from(e.selectedOptions).map((o) => o.value).filter(Boolean) : [];
          if (gew.length) antrag[f.id] = gew;
          return;
        }
        const w = e ? String(e.value || '').trim() : '';
        if (!w) return;
        if (f.art === 'antrag') antrag[f.id] = f.typ === 'janein' ? (w === 'ja') : w;
        else uebergabe[f.id] = (f.typ === 'zeitpunkt' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(w)) ? w + ':00' : w;
      });
      sch();
      weiter(Object.assign({}, exportOpt, { antrag, uebergabe }));
    },
    onAbbrechen: () => { if (typeof beiAbbruch === 'function') beiAbbruch(); } });
  return _DIALOG_OPEN;   // the caller keeps the selection of the overview until the answers are in
}
function _formatExportDownload(def, optionen) {
  if (typeof def.planAusgeben === 'function') return def.planAusgeben(optionen || {});
  /* Nachtrag 02.12.2026 (K9): trägt der Antrag sein eigenes PDF als Anlage, entsteht es zuerst, aus den Zeilen eines Vorlaufs (dieselben
     Angaben wie die Datei, ohne die Anlage selbst). Der Vorlauf gibt seine Kennungen weiter, damit PDF und Datei dieselben tragen. */
  if (def.antragPdf && !(optionen && Object.prototype.hasOwnProperty.call(optionen, '_antragPdf'))) {
    const vor = Object.assign({}, optionen || {}, { _antragPdfVorlauf: true, _herkunft: [], _antragGruende: [], _anhangGruende: [], _unabgebildet: [], _vorpruefung: null });
    def.baue(vor);
    const weiter = (pdf) => mitAuswahl(vor._auswahl, () => _formatExportDownload(def, Object.assign({}, optionen || {}, { _antragPdf: pdf || null, _uuids: vor._uuids })));
    return _formatInhaltPdfBytes({ titel: def.label, zeilen: vor._herkunft }).then(weiter, () => weiter(null));
  }
  // U2-ADR-465 Nachtrag: ein Kanal mit Anhängen sammelt die Gründe, aus denen keine Datei entsteht.
  if (def.anhaenge && def.anhaenge.length) optionen = Object.assign({}, optionen || {}, { _anhangGruende: [] });
  if ((def.antragsfragen && def.antragsfragen.length) || (def.uebergabeFelder && def.uebergabeFelder.length) || (def.leerFelder && def.leerFelder.length)) optionen = Object.assign({}, optionen || {}, { _antragGruende: [] });
  if (def.vorpruefung) optionen = Object.assign({}, optionen || {}, { _vorpruefung: null });
  if (def.inhaltAnsicht) optionen = Object.assign({}, optionen || {}, { _herkunft: [] });
  if (def.kennungAngebote) optionen = Object.assign({}, optionen || {}, { _ausgabeGruende: [] });
  if (def.beilagen) optionen = Object.assign({}, optionen || {}, { _beilagen: [] });
  const roh = def.baue(optionen || {});
  const herkunft = (roh !== null && optionen && Array.isArray(optionen._herkunft)) ? optionen._herkunft : [];
  /* Nachtrag 02.12.2026 (PDF und QR auch ohne die Datei im Standard): fehlt eine Angabe der Person oder ein Wert der Stelle, entsteht
     die Datei im Standard nicht. Kommt die Person über die Oberfläche, bekommt sie ihre Angaben trotzdem als PDF und als Link mit
     QR-Code; ein Satz sagt, was fehlt. Nichts wird erfunden, die fehlenden Werte stehen auch im PDF nicht. */
  if (roh === null && optionen && optionen._ausgabeWahl && !imVorfuehrung() && Array.isArray(optionen._antragGruende) && optionen._antragGruende.length
    && Array.isArray(optionen._herkunft) && optionen._herkunft.length && def.sektor) {
    return _formatOhneStandardDatei(def, optionen, optionen._herkunft, optionen._antragGruende);
  }
  // U2-ADR-465 Nachtrag (W6, 04.11.2026): verletzt die Datei eine Regel des Antrags, wird nichts gespeichert; die Liste nennt die Felder.
  const vp = (roh !== null && optionen && optionen._vorpruefung) || null;
  if (vp && vp.fehler.length) { _formatVorpruefungSagen(def, vp.fehler, herkunft); return; }
  if (vp && vp.nichtVorgeprueft.length && typeof ui !== 'undefined' && ui.toast) {
    ui.toast(STRINGS.formatVorpruefungTeilweise.replace('{felder}', () => listed(vp.nichtVorgeprueft.map((u) => u.name))), 'info');
  }
  // U2-ADR-465 Nachtrag (04.11.2026): ohne die Antworten des Antrags entsteht keine Datei, und die Person erfährt es.
  if (roh === null && optionen && Array.isArray(optionen._antragGruende) && optionen._antragGruende.length) {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.formatAnhangKeineDatei, 'info');
    return;
  }
  if (roh === null && optionen && Array.isArray(optionen._anhangGruende) && optionen._anhangGruende.length) {
    _formatAnhangGruendeSagen(def, optionen._anhangGruende);
    return;
  }
  /* Keine Datei aus nichts (15.12.2026, Befund AUSGABE-NULL-ALS-DATEI). Gibt der Erzeuger nichts zurück (ein Bereich ohne Angabe, die das
     Format trägt, oder nur sensible Angaben ohne Freigabe), entstand bisher eine Datei mit dem Inhalt „null“ und die Meldung „fertig“.
     Jetzt entsteht keine Datei, und die Person erfährt den Grund: mit Freigabe gäbe es Inhalt (sensibel), oder es gibt keinen (leer).
     Probe: tests/ausgabe-bereich.test.js [Ausgabe·Nichts·Keine Datei]. */
  /* Fehlt die Freigabe einer Kennung, die das Format verlangt (freigabePflicht, U2-ADR-534 Punkt 6), nennt die Meldung die Kennung:
     eingetragen, aber nicht freigegeben, oder nicht (gültig) eingetragen (16.12.2026). Probe: tests/ausgabe-bereich.test.js
     [Ausgabe·Kennung·Grund sagen]. */
  const kennungGrund = (roh === null && optionen && Array.isArray(optionen._ausgabeGruende))
    ? optionen._ausgabeGruende.find(_isMissingRelease) : null;
  if (kennungGrund) return _sayMissingRelease(kennungGrund.fehlend, kennungGrund.elsewhere);
  if (roh === null || roh === undefined) {
    let mitFreigabe = null;
    if (!(optionen && optionen.sensibel)) { try { mitFreigabe = def.baue(Object.assign({}, optionen || {}, { sensibel: true })); } catch (_) { mitFreigabe = null; } }
    const grund = (mitFreigabe === null || mitFreigabe === undefined) ? STRINGS.exportNichtsHerausgegebenLeer : STRINGS.exportNichtsHerausgegebenSensibel;
    if (typeof ui !== 'undefined' && ui && ui.toast) ui.toast(grund, 'info');
    return;
  }
  /* Kein stilles leeres Credential (17.09.2026, v1-Blocker). Ein Credential-Format, dessen Claims leer
     bleiben, gab bisher eine gültig aussehende Datei ohne Inhalt heraus, mit „fertig". Gemessen an der
     Sozialversicherung: 15 der 19 Angaben sind sensibel (Pflegegrad, GdB, Pflegekasse …); ohne
     Freigabe im Dialog bleibt nichts übrig. Jetzt wird nichts ausgegeben, und die Bürgerin erfährt,
     woran es liegt — zurückgehalten, weil sensibel, oder gar nichts eingetragen. */
  if (_credentialOhneClaims(roh)) {
    const mitFreigabe = (optionen && optionen.sensibel) ? roh : def.baue(Object.assign({}, optionen || {}, { sensibel: true }));
    const grund = _credentialOhneClaims(mitFreigabe) ? STRINGS.exportNichtsHerausgegebenLeer : STRINGS.exportNichtsHerausgegebenSensibel;
    if (ui && ui.toast) ui.toast(grund, 'info');
    return;
  }
  /* U2-ADR-465 Nachtrag (W6b): vor dem Speichern sieht die Person, was die Datei enthält; erst „Speichern“ schreibt sie. Das Versprechen
     löst erst nach dieser Wahl auf, damit der Aufrufer den Dialog nicht vorher schließt (Befund EXPORT-AUSWAHL-VERFAELLT-IM-MODAL). */
  const speichern = () => mitVereinbarung(def.id, async (vb) => {   // MyTerms Teil D
  const aus = await formatAusgabeErzeugen(def, roh);
  if (!aus.signiert && def.kompakt && ui && ui.toast) ui.toast(_handoverText('nichtSigniert'), 'info');
  const blob = new Blob([aus.inhalt], { type: aus.mime });
  /* Nachtrag 02.12.2026: trägt die Datei Beilagen, gibt „Datei“ ein Bündel aus (ZIP ohne Kompression): die Datei und je Beilage eine
     Datei mit ihrer Kennung als Name. PDF und Link mit QR-Code bleiben einzeln, wie bei jedem Format. */
  const beilagen = (optionen && Array.isArray(optionen._beilagen)) ? optionen._beilagen : [];
  // „Die Mappe bleibt drin — und der Kontakt bekommt eine Markierung" (13.08.2026),
  // Zug 3: für `ohneAuswahl`-Formate mit `zurueckgehaltenFn` (bislang nur vcard-menschen) VOR dem
  // Download ermitteln, wer nicht mitgeht. Toast statt Modal — bewusst: `ui.modal` hat EINEN
  // Host und stapelt nicht; `uebergabeProtokollNachExportErfassen` (unten) öffnet nach JEDEM
  // erfolgreichen Export unbedingt sein eigenes Modal und hätte ein Box-Modal sofort überschrieben,
  // bevor die Bürgerin es sähe. Toasts stapeln (derselbe Weg wie `exportZurueckgehaltenVerifiziert`
  // direkt darunter) — kein neuer Mechanismus, derselbe Wortlaut (STRINGS.exportNichtMitgeschickt*).
  const zurueckgehaltenNamen = (typeof def.zurueckgehaltenFn === 'function') ? def.zurueckgehaltenFn() : null;
  const dateiname = exportDateiname(def, aus.endung);
  const buendel = beilagen.length ? _zipOhneKompression([{ name: dateiname, bytes: typeof aus.inhalt === 'string' ? new TextEncoder().encode(aus.inhalt) : new Uint8Array(aus.inhalt) }]
    .concat(beilagen.map((b) => ({ name: b.id + ((/\.[A-Za-z0-9]{1,8}$/.exec(String(b.dateiname || '')) || [''])[0]), bytes: base64ToBytes(b.b64) })))) : null;
  /* Alle drei Wege für jedes Format der Registry (Regel Maschine, PDF, QR; 28.11.2026): kommt die Person über die Oberfläche
     (`_ausgabeWahl`), öffnet nach dem Bau dieselbe Wahl wie bei der Gesundheitsausgabe — die Datei, das PDF des Bereichs mit derselben
     Auswahl (flowBereichPdf, kein zweiter PDF-Bau) und der Link mit QR-Code, der genau die Bytes dieser Datei verschlüsselt. Ein direkter
     Aufruf ohne die Marke gibt wie bisher nur die Datei aus. Probe: tests/format-export-drei-wege.test.js. */
  const wahl = !!(optionen && optionen._ausgabeWahl) && !imVorfuehrung();
  // Ein Format, das andere Daten liest als sein Bereich (ohneAuswahl: vCard der Menschen, ICS), nennt sein PDF selbst: `pdf(optionen, aus, dateiname)`
  // an der Format-Definition gibt das PDF genau dieser Daten aus (Promise); `aus` ist die fertige Ausgabe (inhalt, mime, endung), damit der
  // Anhang byte-gleich mit der Datei ist. Ohne `pdf` steht dort kein PDF-Weg.
  const pdfWeg = !wahl ? undefined
    : typeof def.pdf === 'function' ? () => def.pdf(Object.assign({}, optionen, { _ausgabeWahl: undefined }), aus, dateiname)
    : (!def.ohneAuswahl && def.sektor)
      ? () => flowBereichPdf(def.sektor, Object.assign({}, optionen, { _ausgabeWahl: undefined, _anhang: { inhalt: aus.inhalt, name: dateiname, mime: aus.mime },
        // Nachtrag 02.12.2026: das PDF zeigt die Angaben der Datei, auch aus anderen Bereichen (nicht nur den Bereich des Moduls).
        _formatInhalt: herkunft.length ? { titel: def.label, zeilen: herkunft } : undefined })) : undefined;
  // Mit Beilagen geht EIN Bündel (zip) hinaus, derselbe Ausgabeweg wie die einzelne Datei (B16-113: ein Aufrufer).
  const ausgabeName = buendel ? dateiname.replace(/\.[^.]+$/, '') + '.zip' : dateiname;
  const ausgabeInhalt = buendel ? new Blob([buendel], { type: 'application/zip' }) : blob;
  const herunterladen = () => dateiAusgeben(ausgabeInhalt, ausgabeName, buendel ? 'application/zip' : aus.mime).then((weg) => {
    if (weg === 'abgebrochen' || weg === 'vorschau') return;
    if (ui && ui.toast) {
      const leer = typeof def.toastLeerFn === 'function' && def.toastLeerFn(optionen) && def.toastLeer;
      ui.toast(leer || def.toast || STRINGS.exportFertig, 'ok');
      // U2-ADR-030 (Nachtrag): zurückgehaltene verifiziert-stämmige Felder der Nutzerin ehrlich zeigen —
      // nicht still weglassen. Die Werte selbst bleiben im Depot; sie gehören nur nicht in die Selbstauskunft.
      const zurueck = roh && roh.__zurueckgehalten;
      if (Array.isArray(zurueck) && zurueck.length && STRINGS.exportZurueckgehaltenVerifiziert) {
        ui.toast(STRINGS.exportZurueckgehaltenVerifiziert, 'info');
      }
      // Was das Format nicht aufnehmen konnte, wird gesagt, nie still; die Sätze nennt das Modul des Formats (`notIncluded…`).
      const nichtUeb = roh && roh.__nichtUebernommen;
      if (Array.isArray(nichtUeb) && nichtUeb.length) {
        ui.toast((def.notIncluded || '%s').replace('%s', listed(nichtUeb.map((n) => satzMit((n.grund === 'altwert' ? def.notIncludedFormer : def.notIncludedNoCode) || '{name}', { name: n.bezeichnung })))), 'info');
      }
      if (Array.isArray(zurueckgehaltenNamen) && zurueckgehaltenNamen.length) {
        ui.toast(labelled(STRINGS.exportNichtMitgeschicktLabel, nichtMitgeschicktSchutzSatz(zurueckgehaltenNamen)), 'info');
      }
    }
    // U2-ADR-120 — deckt Voll-Export-JSON UND jedes Format-Registry-Format (dieselbe Funktion,
    // s. B20-Messung); additiv, kein Eingriff in def.baue/Serialisierung.
    _nachWeitergabeNachfragen(def.id, weg, vb, { umfang: def.label });   // mit Vereinbarung steht der Eintrag schon
  });
  if (wahl) { _herausgabeDreiWege({ titel: def.label, dateiname, blob, mime: aus.mime, weg: def.id, herunterladen, pdf: pdfWeg }); return; }
  return herunterladen();
  });
  if (def.inhaltAnsicht && herkunft.length && typeof ui !== 'undefined' && ui.modal) {
    return new Promise((fertig) => {
      ui.modal({ titel: def.label, koerperHTML: _FORMAT_INHALT_ORT, primaerLabel: STRINGS.btnSpeichern,
        onPrimaer: (sch) => { sch(); fertig(speichern()); }, onAbbrechen: () => fertig() });
      _formatInhaltEinsetzen(herkunft, []);
    });
  }
  return speichern();
}
// A format that writes the list of people instead of the fields of its area.
function _carriesPeople(def) { return !!def && def.ohneAuswahl === true && bereichKann(def.sektor, 'personenRegister'); }
function flowFormatExport(formatId, optionen, vorab) {
  const def = exportFormatFuerId(formatId);
  if (!def) { if (ui && ui.toast) ui.toast(STRINGS.modulFolgt, 'info'); return; }
  /* An output that needs the identity asks the gate of the summary first (U2-ADR-107), before the person chooses anything. A release that the window
     cannot give is said here too; what the window does offer is decided there, and the build checks it again. */
  if (def.needsIdentity) {
    if (_identityLacking(_outputPersonWay().texte)) return;
    const held = _identityElsewhere(def.sektor) ? _identityMissing(_ausgabePerson(optionen)) : [];
    if (held.length) return _sayMissingRelease(held, true);
  }
  // Transparenz vor JEDEM Export (Export-Durchgang): die „Das wird herausgegeben"-Übersicht
  // zeigt die enthaltenen Felder und hält als sensibel markierte standardmäßig zurück (Opt-in).
  // Sie löst die frühere format-spezifische Sensibel-Abfrage ab — Builder, die optionen.sensibel
  // verstehen (z. B. Finanzen, Mapping-Profile), honorieren das Häkchen weiter. Wird `optionen`
  // direkt übergeben (Test/Direktaufruf), überspringen wir den Dialog.
  // „Herausgabe ohne Auswahl" (13.08.2026), Zug 1: `ohneAuswahl` markiert Formate, deren
  // Erzeuger eine andere Datenquelle liest als der Dialog anzeigt (vcard-menschen: data.menschen[]
  // statt Sektor-Felder; ics-vorsorge: data.dokumente statt Sektor-Felder) — der Dialog zeigte dort
  // sogar „nichts hinterlegt", während der Erzeuger echte Daten exportierte. Eine Auswahl zu zeigen,
  // die den Erzeuger nicht erreicht, ist die unehrlichere Lösung als sie für dieses Format zu lassen.
  if (optionen === undefined && def.ohneAuswahl && !_carriesDueDates(def)) {   // der Kalender fragt: seine Titel nennen Dokumente
    const o = { _ausgabeWahl: true };
    // Kam die Person über die Übersicht des Bereichs, gilt ihre Wahl auch hier (GESAMT-PDF-OHNE-PERSONEN).
    if (_carriesPeople(def) && vorab && vorab.gewaehlt instanceof Set) {
      o.personenAus = new Set(personenFuerAusgabe(def.sektor).map((p) => p.person.id).filter((id) => !vorab.gewaehlt.has(def.sektor + '/' + PERSON_AUSWAHL_PRAEFIX + id)));
    }
    _formatExportDownload(def, o); return;
  }
  if (optionen === undefined) {
    flowExportUebersicht({
      vorab,
      sektorId: def.sektor || null,
      titel: def.label,
      formatId,   // „Export-Lücken in drei Töpfe" (12.08.2026): markiert Topf-B-Felder dieses Formats
      kennungAngebote: (typeof def.kennungAngebote === 'function') ? def.kennungAngebote() : null,   // Freigabe einer Kennung je Ausgabe
      // Befund EXPORT-AUSWAHL-VERFAELLT-IM-MODAL: bei offener Anhang-Frage löst das Versprechen erst nach dem Bau (oder Abbruch) auf.
      aufFortfahren: (o) => new Promise((fertig, scheitern) => {   // U2-ADR-465 Nachtrag
        const r = _formatAnhangWahl(def, Object.assign({}, o, { _ausgabeWahl: true }), (o2) => _formatAngabenSchritt(def, o2, (o3) => { try { fertig(_formatExportDownload(def, o3)); } catch (e) { scheitern(e); } }, () => fertig()), () => fertig());
        if (r !== _DIALOG_OPEN) fertig(r);
      }),
    });
    return;
  }
  _formatExportDownload(def, optionen);
}


/* Der Bedienweg (Kette, Auftrag 3, Züge 1 und 3). Der Einstieg an der Anlass-Kachel gehört zu
   Auftrag 4; hier steht der Weg, den er ruft. Er fährt DENSELBEN Opt-out-Dialog wie ein
   Bereichs-Export — über die Kennungs-Liste, nicht über einen Bereich. */
/* Ausgabe im anwendbaren Standard (D2, Regel vom 10.11.2026): ein Anlass, der hier steht, gibt seine Datei im genannten Standard
   aus; das PDF bleibt. Ein Anlass ohne anwendbaren Standard gibt sein eigenes maschinenlesbares Format aus und steht als Lücke in
   tools/ausgabe-grundsatz-grundlinie.json (nur sinkend). Eingelesen wird weiter beides. Der Standard ist eine Eigenschaft des
   Anlasses im Katalog (`anlass.ausgabe` der Situation im Bürgermodul), keine feste Liste im Kern. */
function anlassAusgabeStandard(def) {
  const a = def && def.anlass;
  return (a && typeof a.ausgabe === 'string') ? a.ausgabe : '';
}
/* B3 (Abnahme v1053, 11.11.2026): der Dateiname spricht. Er nennt den Anlass mit seinem Titel in der Exportsprache und, wo der
   Anlass im anwendbaren Standard ausgibt, an der Datei dessen Kürzel (anlassAusgabeStandard). Das PDF trägt kein Kürzel: es ist
   das Anlass-PDF, kein Dokument im Standard (D2, 13.11.2026). Vorher hieß die Datei nach der Kennung (Präfix, Unterstrich, Kennung).
   Probe: tests/anlass-ergebnis-fuer-die-praxis.test.js [B3·Name] */
function _anlassDateinameBasis(def) {
  const name = String(anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass)).trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
  return _dateiNamePraefix() + '_' + (name || String(def.id));
}
/* Der Stamm der Datei: der Stamm des PDFs, dazu das Kürzel des Standards, in dem die Datei hinausgeht (`fileMark` in format-angaben). */
function _anlassDateiStamm(def) {
  const std = anlassAusgabeStandard(def);
  const mark = std && formatAngaben(std).fileMark, kuerzel = typeof mark === 'string' && /^[A-Za-z0-9-]{1,20}$/.test(mark) ? mark : '';
  return _anlassDateinameBasis(def) + (kuerzel ? '_' + kuerzel : '');
}
/* B3: die zwei Wege nach dem Herausgeben, gleichrangig, je mit ihrem Dateinamen in der zweiten Zeile. */
function _anlassErgebnisWege(dateiBasis, dateiStamm) {
  return [
    { art: 'pdf', label: STRINGS.anlassErgebnisPdfWeg, datei: dateiBasis + '.pdf' },
    { art: 'datei', label: STRINGS.anlassErgebnisDateiWeg, datei: (dateiStamm || dateiBasis) + '.json' },
  ];
}
/* U-5 Rest (17.11.2026, Dummy 13.11. „Herausgeben“ und „Fertig“, D60–D62, D90, M23).
   „An“ steht im Fenster über der Wahl: die Stelle der letzten Herausgabe dieses Anlasses als Vorschlag, mit „Ändern“; ohne
   Vorschlag gleich das Eingabefeld. Nach dem Herausgeben steht auf der Seite „Fertig“: der grüne Hinweis, je Datei eine Zeile
   (PDF mit Öffnen und Speichern, Datei mit Speichern, QR mit Zeigen), „Link senden“, „Alle Herausgaben“ und „Zur Übersicht“.
   Das ersetzt den Dialog mit den zwei Wegen. */
function _herausgabeInitialen(name) {
  // Nur das Zeichen im Avatar: die ersten zwei Wortanfänge der Bezeichnung; die Bezeichnung selbst bleibt ganz (U2-ADR-467).
  return (String(name || '').match(/[\p{L}\p{N}]+/gu) || []).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
}
function herausgabeAnHTML(an) {
  const name = String((an && an.name) || '');
  let h = '<div class="herausgabe-an" data-herausgabe-an><h3 class="sektion-titel anlass-teil-titel">' + escapeHTML(STRINGS.anlassAnLabel) + '</h3>';
  if (!name || (an && an.aendern)) {
    h += '<input id="herausgabe-an-eingabe" class="eingabe" type="text" autocomplete="off" aria-label="' + escapeAttr(STRINGS.anlassAnLabel) + '" value="' + escapeAttr(name) + '">';
  } else {
    h += '<div class="herausgabe-an-zeile"><span class="herausgabe-an-av" aria-hidden="true">' + escapeHTML(_herausgabeInitialen(name)) + '</span>' +
      '<div class="herausgabe-an-name"><strong>' + escapeHTML(name) + '</strong>' +
      '<div class="anlass-fertig-unter">' + escapeHTML(an.vorgeschlagen ? STRINGS.herausgabeAnVorgeschlagen : '') + '</div></div>' +
      '<button type="button" class="btn-mini" data-herausgabe-an-aendern>' + escapeHTML(STRINGS.herausgabeAnAendern) + '</button></div>';
  }
  /* Ein Format mit eigenem Dialog (`exportDialog` in format-angaben) verlangt Name und Geburtsdatum (U2-ADR-107: geprüft wird am Export, nicht am Eintritt).
     Fehlt eines, stehen die Felder der Identität hier vorab zum direkten Ergänzen; der Hinweis nach dem Klick bleibt als Netz.
     Die Identität kommt über ihre Rolle (ankerNameFelder), die Beschriftungen aus ihrem Template; Vor- und Nachname in ihren eigenen
     Feldern (U2-ADR-467, nie aus einer Zeile zerlegt), das Geburtsdatum in drei Feldern wie jedes Datum des Kerns. */
  if (an && an.needsIdentity) h += herausgabeIdentitaetHTML();
  h += '<h3 class="sektion-titel anlass-teil-titel">' + escapeHTML(STRINGS.anlassFormatLabel) + '</h3><p>' + escapeHTML(STRINGS.anlassFormatZeile) + '</p></div>';
  return h;
}
function herausgabeIdentitaetHTML() {
  const idB = bereichMitRolle('ankerNameFelder');
  if (!idB) return '';
  const fehltName = !depotHatNamen(), fehltGeb = !depotHatGeburtsdatum();
  if (!fehltName && !fehltGeb) return '';
  const label = (feldId) => anzeigeName((feldDefFuer(idB, feldId) || {}).label, STRINGS.anzeigeSammelFeld);
  let h = '<div class="herausgabe-identitaet" data-herausgabe-identitaet><p class="einst-hint">' + escapeHTML(STRINGS.herausgabeIdentitaetHinweis) + '</p>';
  if (fehltName) {
    h += '<label for="herausgabe-id-vorname">' + escapeHTML(label(personField('first'))) + '</label><input id="herausgabe-id-vorname" class="eingabe" type="text"' + _vorbefuellenAttr({ vorbefuellen: 'given-name' }) + ' data-herausgabe-id="' + escapeAttr(personField('first')) + '">';
    h += '<label for="herausgabe-id-nachname">' + escapeHTML(label(personField('last'))) + '</label><input id="herausgabe-id-nachname" class="eingabe" type="text"' + _vorbefuellenAttr({ vorbefuellen: 'family-name' }) + ' data-herausgabe-id="' + escapeAttr(personField('last')) + '">';
  }
  if (fehltGeb) {
    h += '<span class="einst-label" id="herausgabe-id-geburt-label">' + escapeHTML(label(personField('born'))) + '</span>' +
      _datumDreifeldHTML('data-herausgabe-id="' + escapeAttr(personField('born')) + '"', ' aria-labelledby="herausgabe-id-geburt-label"', DATUM_JAHR_MIN_GEBURT + '-01-01', _datumHeuteIso(), '', _angabeDerTippenden());
  }
  return h + '</div>';
}
// Name und Geburtsdatum aus den Feldern vorab ins Depot (Identität, über ihre Rolle); danach zeichnet sich die Zeile neu, ohne das Erledigte.
function herausgabeIdentitaetSpeichern(box, neuZeichnen) {
  const idB = bereichMitRolle('ankerNameFelder');
  if (!idB) return;
  const wert = (k) => { const e = box.querySelector && box.querySelector('[data-herausgabe-id="' + k + '"]'); return e ? String(e.value || '').trim() : ''; };
  const gespeichert = (k) => { const v = data && data.sektoren && data.sektoren[idB] && data.sektoren[idB][k]; return typeof v === 'string' ? v.trim() : ''; };
  let geaendert = false;
  try {
    // Jedes Namensfeld für sich, so wie es getippt ist; das zweite wird auch gespeichert, wenn das erste schon steht.
    for (const k of [personField('first'), personField('last')]) { const w = wert(k); if (w && w !== gespeichert(k)) { sektorFeldSetzen(idB, k, w); geaendert = true; } }
    const geb = wert(personField('born'));
    if (geb && !depotHatGeburtsdatum() && _datumPlausibel(geb, true, DATUM_JAHR_MIN_GEBURT)) { sektorFeldSetzen(idB, personField('born'), geb); geaendert = true; }
  } catch (_) { return; }
  // Neu gezeichnet wird erst, wenn kein Feld der Zeile mehr leer ist; sonst verschwände das zweite Namensfeld beim Tippen.
  const leer = box.querySelectorAll ? Array.from(box.querySelectorAll('[data-herausgabe-id]')).some((e) => !String(e.value || '').trim()) : false;
  if (geaendert && !leer) neuZeichnen();
}
function herausgabeAnVerdrahten(an, box, neuZeichnen) {
  const aendern = box.querySelector && box.querySelector('[data-herausgabe-an-aendern]');
  if (aendern) aendern.onclick = () => { an.aendern = true; neuZeichnen(); const e = document.getElementById('herausgabe-an-eingabe'); if (e && e.focus) e.focus(); };
  const eingabe = box.querySelector && box.querySelector('#herausgabe-an-eingabe');
  if (eingabe) eingabe.oninput = () => { an.name = eingabe.value; an.vorgeschlagen = false; };
  if (box.querySelectorAll) box.querySelectorAll('[data-herausgabe-id]').forEach((e) => { e.onchange = () => herausgabeIdentitaetSpeichern(box, neuZeichnen); });
}
function _anlassFertigZeit(d) {
  return STRINGS.anlassFertigZeit.replace('{zeit}', () => _uhrzeitNachRegel(d));
}
function anlassFertigHTML(f) {
  const titel = f.stelle ? STRINGS.anlassFertigTitel.replace('{stelle}', () => f.stelle) : STRINGS.navUebergabeProtokoll;
  const knopf = (attr, label) => '<button type="button" class="btn-mini" ' + attr + '>' + escapeHTML(label) + '</button>';
  let h = '<div class="content-narrow anlass-fertig" data-anlass-fertig data-anlass-ergebnis>' +
    '<div class="anlass-fertig-hinweis" role="status"><span class="anlass-fertig-haken" aria-hidden="true">' + escapeHTML(uiGlyph('check')) + '</span><div><strong>' + escapeHTML(titel) + '</strong>' +
    '<div class="anlass-fertig-unter">' + escapeHTML(f.zeit) + '</div></div></div><div class="anlass-fertig-dateien">';
  for (const w of f.wege) {
    const unter = w.art === 'pdf' ? STRINGS.anlassFertigPdfUnter : STRINGS.anlassFertigDateiUnter;
    h += '<div class="anlass-fertig-datei" data-fertig-datei="' + escapeAttr(w.art) + '"><div class="anlass-fertig-name"><strong>' + escapeHTML(w.datei) + '</strong>' +
      '<div class="anlass-fertig-unter">' + escapeHTML(unter) + '</div></div><div class="anlass-fertig-knoepfe">' +
      (w.art === 'pdf' ? knopf('data-fertig-oeffnen="pdf"', STRINGS.btnOeffnen) : '') +
      '<button type="button" class="btn-mini" data-ergebnis-weg="' + escapeAttr(w.art) + '">' + escapeHTML(STRINGS.btnSpeichern) + '</button></div></div>';
  }
  if (f.qr) {
    h += '<div class="anlass-fertig-datei" data-fertig-datei="qr"><div class="anlass-fertig-name"><strong>' + escapeHTML(STRINGS.anlassFertigQr) + '</strong></div>' +
      '<div class="anlass-fertig-knoepfe"><button type="button" class="btn-mini" data-fertig-qr>' + escapeHTML(STRINGS.anlassFertigZeigen) + '</button></div></div>';
  }
  h += '</div><div class="anlass-fertig-knoepfe anlass-fertig-wege">' +
    (f.senden ? '<button type="button" class="btn btn-sek" data-fertig-senden>' + escapeHTML(STRINGS.austauschSendenKnopf) + '</button>' : '') +
    (f.link ? '<button type="button" class="btn btn-sek" data-fertig-link>' + escapeHTML(STRINGS.linkSendenKnopf) + '</button>' : '') +
    '<button type="button" class="btn btn-sek" data-fertig-alle>' + escapeHTML(STRINGS.anlassFertigAlle) + '</button>' +
    '<button type="button" class="btn btn-sek" data-fertig-uebersicht>' + escapeHTML(STRINGS.anlassFertigUebersicht) + '</button></div></div>';
  return h;
}
function anlassFertigZeigen(f, handler) {
  const c = document.getElementById('content');
  if (!c) return;
  c.innerHTML = anlassFertigHTML(f);   // jedes Datenstück maskiert anlassFertigHTML
  if (!c.querySelector) return;
  const an = (sel, fn) => { const b = c.querySelector(sel); if (b && typeof fn === 'function') b.onclick = fn; };
  an('[data-fertig-oeffnen="pdf"]', handler.pdfOeffnen);
  an('[data-ergebnis-weg="pdf"]', handler.pdf);
  an('[data-ergebnis-weg="datei"]', handler.datei);
  an('[data-fertig-qr]', handler.qr);
  an('[data-fertig-link]', handler.link);
  an('[data-fertig-senden]', handler.senden);
  an('[data-fertig-alle]', oeffneUebergabeProtokoll);
  an('[data-fertig-uebersicht]', oeffneEintragenUebersicht);
}
function flowAnlassExport(anlassId, optionen) {
  const def = anlassDef(anlassId);
  if (!def) { if (ui && ui.toast) ui.toast(STRINGS.modulFolgt, 'info'); return; }
  const an = { name: anlassLetzteStelle(def), aendern: false, needsIdentity: formatAngaben(anlassAusgabeStandard(def)).exportDialog === true };   // U-5 Rest (D90): der Vorschlag aus der letzten Herausgabe
  an.vorgeschlagen = !!an.name;
  // Eine Vorgabe `optionen.zweck` beantwortet die Einbetten-Frage (Werkzeug, Probe); ohne sie fragt pdfAusgabeBlob (30.11.2026).
  const zweckVorgabe = optionen && optionen.zweck;
  const bauen = (opt) => mitVereinbarung('anlass:' + def.id, (vb) => {   // MyTerms Teil D
    const pdfVorgang = pdfAusgabeVorgang(zweckVorgabe);   // Öffnen und Speichern folgen derselben einen Antwort (30.11.2026)
    const a = anlassAusgaben(anlassId, opt);
    if (!a) return;
    const dateiBasis = _anlassDateinameBasis(def), dateiStamm = _anlassDateiStamm(def);
    // Gibt der Anlass eine Kurzakte aus: dasselbe Bündel geht als Datei, als Anhang im PDF und hinter dem Link hinaus.
    const standard = anlassAusgabeStandard(def);
    const summary = formatAngaben(standard).exportDialog === true
      ? _formatFunction(standard + '.baue@1')({ sensibel: !!(opt && opt.sensibel), sprache: textsatzSpracheAktiv(), anlass: a.datensatz, anker: opt && opt.anker })
      : null;
    const mime = summary ? exportFormatFuerId(standard).mime : 'application/json';
    // Die drei Ausgaben stammen aus EINEM Lauf (`anlassAusgaben`) — die Datei ist die erste,
    // PDF und QR hängen am selben Datensatz und können nichts anderes tragen.
    const blob = (typeof Blob === 'function')
      ? new Blob([JSON.stringify(summary || a.datensatz, null, 2)], { type: mime })
      : null;
    /* B3 (Abnahme v1053, 11.11.2026): nach „Herausgeben“ zwei gleichrangige Wege, PDF zum Ausdrucken oder Zeigen und die Datei
       zum Einlesen, je mit ihrem Dateinamen; „Link senden“ bleibt der Zweitweg der Datei. Die Wahl öffnet erst nach dem Schließen
       der Übersicht (sonst schlösse deren Schließen sie gleich wieder). Ohne Wahl (Vorführung, Aufruf mit Optionen) gehen beide. */
    const datei = () => {
    let jsonFertig = Promise.resolve(null);
    if (blob && typeof dateiAusgeben === 'function') {
      jsonFertig = dateiAusgeben(blob, dateiStamm + '.json', mime).then((weg) => {
        if (weg !== 'abgebrochen' && weg !== 'vorschau' && ui && ui.toast) {
          // Was zurückgehalten wurde und was fehlt, wird GESAGT — nicht nur im Datensatz vermerkt.
          const teile = [];
          if (a.datensatz.zurueckgehalten.sensibel) teile.push(String(a.datensatz.zurueckgehalten.sensibel));
          ui.toast(teile.length
            ? nachZahl(teile[0], STRINGS.anlassAusgabeFertigMitZurueckEinzahl, STRINGS.anlassAusgabeFertigMitZurueck).replace('{n}', teile[0])
            : STRINGS.anlassAusgabeFertig, 'ok');
        }
        return weg;
      });
    }
    return jsonFertig;
    };
    // Auftrag 14.09.2026 (Herausgabe-Vollständigkeit): jede Herausgabe bekommt AUCH ein PDF, aus demselben Datensatz.
    /* Am PDF hängt die Datei des Datei-Wegs, nie das Zeichen-Modell (30.11.2026, Einbettung im Standard): mit Standard das
       Bündel der Kurzakte, ohne Standard der Datensatz des Anlasses — derselbe Inhalt und derselbe Name wie `datei()` oben. */
    const anhang = { inhalt: summary || a.datensatz, name: dateiStamm + '.json', mime };
    const pdf = () => anlassPdfAusgeben(a.datensatz, dateiBasis, Object.assign({ zweck: pdfVorgang, _auswahl: opt && opt._auswahl }, { anhang }));
    // Herausgegeben (25.10.2026): EINE Nachfrage je Wahl, wenn etwas hinausging.
    const nachfragen = (fertig) => _nachAuszugNachfragen('anlass:' + def.id, fertig, vb, { umfang: anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass) });
    const beide = () => nachfragen([datei(), pdf()]);
    /* U-5 Rest (17.11.2026): nach dem Herausgeben „Fertig“ auf der Seite statt des Dialogs mit zwei Wegen. Ist „An“ gesetzt, entsteht
       der Eintrag unter „Herausgegeben“ aus dieser Wahl, und die Nachfrage entfällt. Ohne „An“
       bleibt die Nachfrage, einmal, beim ersten Weg hinaus. Ohne Seite (Vorführung, Aufruf mit Optionen) gehen beide wie bisher. */
    if (blob && optionen === undefined && !imVorfuehrung()) {
      const stelle = String(an.name || '').trim();
      if (stelle && !vb && !imVorschau()) {
        uebergabeProtokollEintragen({ empfaenger: stelle, zweck: herausgabeZweckVorschlag('anlass:' + def.id), umfang: anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass), herkunft: formatHerkunftKennung('anlass:' + def.id) });
      }
      let gefragt = !!stelle;
      const einmal = (p) => { _weitergabeHinausWenn(vb, p); if (!gefragt) { gefragt = true; nachfragen([p]); } return p; };
      const wege = _anlassErgebnisWege(dateiBasis, dateiStamm);
      // Das vorab gezeichnete Blob zum Öffnen ist eine Ausgabe (es lässt sich aus dem Tab sichern): es stellt die eine Einbetten-Frage
      // dieses Vorgangs, „Speichern“ (pdf()) nimmt dieselbe Antwort (30.11.2026).
      Promise.resolve(anlassPdfAusgeben(a.datensatz, dateiBasis, Object.assign({ nurBlob: true, zweck: pdfVorgang, _auswahl: opt && opt._auswahl }, { anhang }))).catch(() => null).then((pdfBlob) => {
        const pdfDa = !!pdfBlob && typeof pdfBlob !== 'string';
        const pdfSpeichern = () => einmal(pdf());
        const pdfOeffnen = () => {
          if (!pdfDa) return pdfSpeichern();
          if (imVorschau()) { flowDepotAnlegen(); return 'vorschau'; }
          const url = URL.createObjectURL(pdfBlob);
          const fenster = window.open(url, '_blank');
          if (fenster) { try { fenster.opener = null; } catch (_) { /* fremdes Fenster */ } }
          _ohneProzessHalt(setTimeout(() => URL.revokeObjectURL(url), 60000));
          return fenster ? _weitergabeHinausWenn(vb, 'geoeffnet') : pdfSpeichern();
        };
        const qrDa = !!(a.qr && a.qr.anzahl > 0 && !a.qr.ueberGrenze && typeof window !== 'undefined' && typeof window.qrcode === 'function');
        const qr = () => _weitergabeHinausWenn(vb, 'gezeigt') && ui.modal({
          titel: STRINGS.anlassFertigQr, koerperHTML: qrTeileBilderHTML(a.qr.teile, ''),
          primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => { s(); einmal('qr'); }, ohneAbbrechen: true,
        });
        const link = () => flowLinkSenden((o) => _calledFormat('keyedLink', 'from-file')(blob, Object.assign({ mime }, o)), anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass),
          stelle ? {} : { nachfrage: { weg: 'anlass:' + def.id, vorbelegung: { umfang: anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass) } } });
        /* An eine Stelle senden (Nachtrag zu U2-ADR-512): dasselbe Bündel wie die Datei, nur an eine signiert eingelassene
           Gegenstelle; derselbe Weg wie aus flowSummaryExport. Ohne Brücke in der Marke oder ohne passende Stelle kein Knopf. */
        const summaryText = summary ? JSON.stringify(summary, null, 2) : '';
        const sendenStellen = (summaryText && _austauschBrueckeUrl()) ? gegenstellenFuer(summaryText) : [];
        const senden = sendenStellen.length ? () => _gegenstelleWaehlen(sendenStellen,
          (g) => austauschSendenMitHinweis(g, summaryText, gegenstelleArt(g, summaryText), anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass), vb)) : null;
        anlassFertigZeigen({ stelle, zeit: _anlassFertigZeit(new Date()), wege, qr: qrDa, link: LINK_SENDEN_FUER_AUSZUEGE, senden: !!senden },
          { pdf: pdfSpeichern, pdfOeffnen, datei: () => einmal(datei()), qr, link, senden });
      });
    } else beide();
    return a;
  });
  if (optionen !== undefined) return bauen(optionen);
  /* U2-ADR-079 im Anlass-Weg: aus einem Sub-Depot fragt derselbe Dialog wie im Bereichs-Weg, wie die vertretende Person
     erscheint; die Antwort (`anker`) geht in das Bündel (RelatedPerson) und in den Datensatz (vertretung.handelnd). */
  const uebersicht = (anker) => flowExportUebersicht({
    kopfHTML: () => herausgabeAnHTML(an),   // U-5 Rest (D90): „An“ und „Format“ über der Wahl
    kopfVerdrahten: (box, neuZeichnen) => herausgabeAnVerdrahten(an, box, neuZeichnen),
    kennungen: anlassKennungen(anlassId),   // KEIN sektorId — s. „DIE FALLE" in flowExportUebersicht
    vorauswahl: anlassZweckFelder(anlassId),   // A1: die Felder, für die der Anlass da ist, starten unter „geht mit“
    vorauswahlAnlass: anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass),   // A1-Auflage: die Vorauswahl nennt ihren Anlass
    vorauswahlAnlassId: anlassId,   // F3 (17.11.2026): beim Arzttermin auch Sensibles angehakt, s. herausgabeVorausgewaehlt
    stelle: anlassLetzteStelle(def),   // Häkchen P1: „Markierte Angaben werden an {stelle} gesendet.“
    // Häkchen P3 / D91 „Was mitgeht“: die Gruppen sind die Blöcke des Anlasses; ein Block ohne Angabe steht mit „fehlt noch“.
    gruppen: (def.bloecke || []).map((b) => ({ titel: b.titel || '',
      schluessel: anlassEintraege(anlassId).filter((e) => e.block === b.id && e.quelle && e.feld).map((e) => e.quelle + '/' + e.feld) })),
    // D89 (Desktop-Dummy, Kopf des Fensters): Titel „Herausgeben“, der Anlass darunter als Untertext; das Kreuz bleibt links (I02).
    titel: STRINGS.herausgebenTitel,
    untertitel: anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass),
    nichtDabeiMitgeben: true,   // Weg zur Patientenkurzakte: „nicht dabei: …“ mit „doch mitgeben“
    // U-5 Rest (D94): der Fuß trägt „Abbrechen“ neben „Herausgeben“; er geht den Schließweg des Kreuzes (dieselbe Rückfrage), keinen zweiten.
    abbrechenBleibt: true,
    aufFortfahren: anker ? (o) => bauen(Object.assign({}, o, { anker })) : bauen,
  });
  mitVertretungsFrage(uebersicht);
}

// Woher ein Messwert kommt, als Anzeige: Gerät und App, Name der Datei. Nur gelesen, nie bewertet (U2-ADR-530).
function _messwertQuelle(m) {
  const h = (m && m.herkunft) || {};
  const geraet = [h.geraet, h.app].filter((x) => typeof x === 'string' && x).join(' · ');
  const datei = (h.datei && typeof h.datei.name === 'string') ? h.datei.name : '';
  return { geraet, datei };
}
// Die Überschrift eines Messwerts im PDF: das `label` seiner Regel im Format-Modul, sonst System und Code als FHIR-Token (system|code).
function _messwertTitel(code, kanaele) {
  for (const k of kanaele) for (const r of k.regeln) if (r.label && r.code.system === code.system && r.code.code === code.code) return r.label;
  return code.system + '|' + code.code;
}
function _messwertText(m) {
  const einheit = String(m.einheit || '').replace(/[{}]/g, '');
  const wert = Array.isArray(m.komponenten) ? m.komponenten.map((k) => String(k.wert)).join('/') : String(m.wert);
  const s = m.statistik || {};
  if (m.art === 'tag' && s.anzahl != null) {
    const satz = s.mittel != null ? STRINGS.messwertTagMittel : STRINGS.messwertTagSumme;
    return satz.replace('{wert}', wert).replace('{einheit}', einheit).replace('{min}', String(s.min)).replace('{max}', String(s.max))
      .replace('{anzahl}', String(s.anzahl));
  }
  return (wert + ' ' + einheit).trim();
}
// What the file of the measurements carries, one heading per code, as in its PDF; [] when there is no file to hand out.
const _codedMeasurements = () => messwerteListe().filter((m) => m && _messwertCode(m.code));
const _noMeasurements = () => !messwerteListe().length || !ausgabeKanal('messwerte');
function _measurementHeadings() {
  const channels = messreiheKanaele();
  return _noMeasurements() ? [] : [...new Set(_codedMeasurements().map((m) => _messwertTitel(m.code, channels)))];
}
// Das PDF der Messwerte: je Code ein Abschnitt, die Werte in zeitlicher Folge, darunter eine Zeile zur Herkunft.
function _messwertePdfModell(sektor) {
  // Nur Einträge mit gültigem Code (system und code): das Register nimmt keinen anderen auf (_messwertBereinigt, messwert-form).
  const liste = _codedMeasurements();
  if (!liste.length) return null;
  const kanaele = messreiheKanaele();
  const gruppen = new Map();
  for (const m of liste) { const s = m.code.system + '|' + m.code.code; if (!gruppen.has(s)) gruppen.set(s, []); gruppen.get(s).push(m); }
  const sektionen = [...gruppen.values()].map((g) => {
    g.sort((a, b) => Date.parse(a.beginn) - Date.parse(b.beginn));
    return { titel: _messwertTitel(g[0].code, kanaele),
      zeilen: g.map((m) => ({ label: datumKurzAnzeige(m.beginn, { jahrVoll: true }), wert: _messwertText(m) })) };
  });
  const dateien = [...new Set(liste.map((m) => _messwertQuelle(m).datei).filter(Boolean))];
  const herkunft = dateien.length ? STRINGS.messwerteHerkunft.replace('{dateien}', listed(dateien)) : '';
  return { titel: STRINGS.exportMesswerteLabel, untertitel: herkunft, absenzZurueckgehalten: 0,
    bereiche: [{ id: sektor, titel: STRINGS.exportMesswerteLabel, leer: false, sektionen }] };
}

/* Die Ausgabe-Formate kommen aus den Format-Modulen (formatListe). Der Kern hält nur die Mechanik (FORMAT_MECHANIK, FORMAT_BAUSTEINE); ein
   Gerüst ohne Format-Module bietet kein Format an. Probe: tests/kern-raus-format-modul-probe.test.js. */
const EXPORT_FORMAT_BY_ID = Object.freeze(Object.fromEntries(formatListe('export').map(f => [f.id, f])));
