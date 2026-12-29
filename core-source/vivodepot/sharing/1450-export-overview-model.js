function exportUebersichtModell(sektorId, formatId, kennungen) {
  const enthalten = [], zurueckgehalten = [];
  /* Kette, Auftrag 3, Zug 1 (20.08.2026): Eine KENNUNGS-LISTE ist der dritte Fall neben
     „ein Bereich" und „das ganze Depot" — und der einzige, der über Bereichsgrenzen geht.
     Der Eintrags-Bauplan bleibt derselbe (`{sektor, feld, label, …}`), damit alles Nachfolgende
     (Opt-out-Dialog, `exportAuswahlEphemerAnwenden`, Zählzeile) unverändert trägt: die Stellen
     arbeiten seit jeher JE EINTRAG mit dessen `sektor`, nicht mit einem Bereich für alle.
     Eine LEERE Liste heißt „nichts“, nicht „das ganze Depot“ (11.11.2026, Probe [A1·Kein Kästchen]). */
  if (Array.isArray(kennungen)) {
    for (const k of kennungen) {
      const sel = kennungZuSelektor(k);
      if (!sel) continue;                       // Modul-Feld oder kaputte Form — s. kennungPruefen
      const s = SEKTOR_BY_ID[sel.sektorId];
      if (!s) continue;
      /* Über `crossRefFeldUndRoh` — die EINE Auflösung: sie trägt Listen-Selektoren
         (U2-ADR-096), abgeleitete Zeilen und Rollen-Felder. `feldRohwert` allein sähe ein
         Listen-Unterfeld nicht und ließe es lautlos aus der Übersicht fallen. */
      const aufgeloest = crossRefFeldUndRoh(sel.sektorId, sel.feldId);
      const f = aufgeloest && aufgeloest.feld;
      const roh = aufgeloest && aufgeloest.roh;
      if (!f) continue;
      const sektorDaten = (data && data.sektoren && data.sektoren[s.id]) || {};
      /* `feldSichtbar` gilt für BEREICHS-Felder — die Bedingung liest den Bereichs-Datensatz.
         Ein Listen-Unterfeld hängt an seiner ZEILE, nicht am Bereich; es hier zu prüfen hieße,
         es gegen den falschen Datensatz zu halten und lautlos auszulassen (gemessen beim Bau:
         der Ablageort der Vorsorgevollmacht fiel so aus der Übersicht). */
      if (!_listenSelektorZerlegen(sel.feldId) && !feldSichtbar(f, sektorDaten, bereichFelder(s))) continue;
      if (!feldEingetragen(f, roh)) continue;
      const eintrag = { sektor: s.id, sektorLabel: s.label, feld: sel.feldId, label: f.label,
        kennung: k, schemaSensibel: !!f.sensibel, nutzerMarkiert: !!feldSensibelMarkiert(s.id, sel.feldId),
        formatOhneZiel: _formatTraegtFeldNicht(formatId, sel.feldId) };
      if (listeDerSpalteGeschuetzt(s.id, sel.feldId)) eintrag.nutzerMarkiert = true;
      // AUSGABE-LISTE-UNTERFELDER: geht die Liste mit, nennt die Übersicht der Person je Unterfeld, was zurückbleibt — nach der
      // Regel des Datensatz-Wegs, durch den eine Kennungs-Liste hinausgeht (`_rohFuerAusgabe`).
      _unterfelderZurueckVermerken(eintrag, listenUnterfelderZurueck(s.id, f, roh, feldIstSensibel(f)), f);
      // Befund LISTEN-UNTERFELD-ABFLUSS: am Listen-Unterfeld über den Selektor, wie `nutzerMarkiert` eine Zeile höher.
      // A473, the same for a whole list: nothing left of any entry stands with what stays back, as the output gives it.
      const entries = _withoutEmptiedEntries(f, roh, s.id, false, feldIstSensibel(f)), nothingLeft = entries !== roh && !entries.length;
      if (nothingLeft || angabeNachKennungSensibel(f, s.id, sel.feldId)) zurueckgehalten.push(eintrag); else enthalten.push(eintrag);
    }
    return { enthalten, zurueckgehalten };
  }
  if (_carriesDueDates(exportFormatFuerId(formatId))) return _dueDatesOverview();
  // Trägt das Format auch Felder anderer Bereiche (_fieldsOfOtherAreas), stehen sie hinter denen des eigenen zur Wahl.
  const format = (sektorId && formatId) ? exportFormatFuerId(formatId) : null;
  const mitnahme = format ? _fieldsOfOtherAreas(format, sektorId) : new Set();
  const offerTexts = (format && formatAngaben(_summaryFormatOf(format.id)).offerTexts) || {};
  const liste = sektorId ? [SEKTOR_BY_ID[sektorId]].concat(mitnahme.size ? bereicheAlle().filter((b) => b.id !== sektorId) : []) : bereicheAlle();
  const formatDef = formatId ? exportFormatFuerId(formatId) : null, nurPersonen = _carriesPeople(formatDef);
  for (const s of liste) {
    if (!s) continue;
    const sektorDaten = (data && data.sektoren && data.sektoren[s.id]) || {};
    for (const sek of (s.sektionen || [])) {
      // Die Personenliste (GESAMT-PDF-OHNE-PERSONEN): ohne Format und bei dem Format, das sie trägt.
      if (bereichRolle(s.id, 'personenSektion') === sek.id && (!formatId || nurPersonen)) {
        for (const p of _personenUebersicht(s, formatDef)) (p.zurueck ? zurueckgehalten : enthalten).push(p.eintrag);
      }
      for (const f of (sek.felder || [])) {
        if (sektorId && s.id !== sektorId && !mitnahme.has(s.id + '.' + f.id)) continue;
        if (!feldSichtbar(f, sektorDaten, bereichFelder(s))) continue;
        // M1 Zug 5 (18.08.2026): dieselbe Auflösung wie im PDF-Modell — die Zusicherung „das wird
        // herausgegeben" darf ein Feld nicht verschweigen, nur weil sein Wert am Zielort liegt.
        const roh = feldRohwert(s.id, f.id, sektorDaten);
        if (!feldEingetragen(f, roh)) continue;
        // schemaSensibel = system-/schema-sensibel (feld.sensibel) — bleibt datenseitig wie es ist
        // und ist NICHT per Häkchen umschaltbar. nutzerMarkiert = von der Nutzerin ausgeschlossen
        // (data.sensibelFelder) — DAS steuert das „nicht herausgeben"-Häkchen der Übersicht.
        const schemaSensibel = !!f.sensibel;
        const nutzerMarkiert = !!feldSensibelMarkiert(s.id, f.id);
        const formatOhneZiel = _formatTraegtFeldNicht(formatId, f.id);
        // Trägt ein Format an einem mitgenommenen Feld mehr, als der Feldname sagt, nennt es das Sprachmodul; welcher Satz es ist, das Format-Modul (`offerTexts`).
        const zusatz = mitnahme.has(s.id + '.' + f.id) ? _eigenerWert(STRINGS, _eigenerWert(offerTexts, f.id) || '') : null;
        const eintrag = { sektor: s.id, sektorLabel: s.label, feld: f.id, label: zusatz || f.label,
          schemaSensibel, nutzerMarkiert, formatOhneZiel };
        /* AUSGABE-LISTE-UNTERFELDER, Teil C (07.11.2026): das Bereichs-PDF trägt die Feldfreigabe an die Unterfelder
           (`_bereichSektionenModell`); die Übersicht vor dem Senden zählt mit derselben Freigabe, sonst meldete sie zurückgehalten,
           was das Blatt trägt. Probe: tests/ausgabe-unterfelder-bereich-pdf.test.js. */
        const feldFreigabe = feldFreigabeTraegtUnterfelder(f, s.id);
        _unterfelderZurueckVermerken(eintrag, listenUnterfelderZurueck(s.id, f, roh, feldFreigabe), f);
        // A473 (22.08.2026): das Trägerfeld einer LISTE stand bisher immer unter „enthalten",
        // selbst wenn jedes eingetragene Unterfeld sensibel ist (fruehere_namen: alle vier,
        // K3-Muster „vollständig, nicht feldweise") — die Übersicht sagte „enthalten", das
        // Depot gab eine leere Hülle heraus. Dieselbe Sensibel-Architektur wie beim realen
        // Export (unterfeldIstSensibel, Zeile ~25098), hier nur GEZÄHLT statt gefiltert.
        if (f.typ === 'liste' && Array.isArray(f.unterFelder) && f.unterFelder.length && Array.isArray(roh)) {
          let sichtbarerInhalt = false, zurueckgehaltenerInhalt = false;
          for (const zeile of roh) {
            if (!zeile || typeof zeile !== 'object') continue;
            for (const uf of f.unterFelder) {
              if (!feldEingetragen(uf, zeile[uf.id])) continue;
              if (unterfeldAusgabeSensibel(s.id, f.id, zeile, uf, feldFreigabe)) zurueckgehaltenerInhalt = true;
              else sichtbarerInhalt = true;
            }
          }
          if (zurueckgehaltenerInhalt && !sichtbarerInhalt) {
            // Nichts Nicht-Sensibles ist eingetragen — die Liste ginge als leere Hülle heraus.
            zurueckgehalten.push(eintrag);
            continue;
          }
          if (zurueckgehaltenerInhalt) eintrag.teilweiseZurueckgehalten = true;   // konten.iban-Fall: gemischt
        }
        if (feldIstSensibel(f, s.id)) zurueckgehalten.push(eintrag);
        else enthalten.push(eintrag);
      }
    }
    if (!sektorId || s.id === sektorId) for (const w of _weitereAngabenUebersicht(s, sektorDaten, formatId)) (w.zurueck ? zurueckgehalten : enthalten).push(w.eintrag);
  }
  return { enthalten, zurueckgehalten };
}

// F7 Zug1 (F7/K7, 09.08.2026) — „Ansage vor dem Herausgeben": Zug 0 hat gemessen, dass
// KEINE Export-Funktion feldValidieren aufruft — bei einem Depot, das Daten an Institutionen
// weitergibt, die Stelle mit der größten Wirkung. Reines Modell, eigene Schleife (bewusst nicht mit
// exportUebersichtModell geteilt — anderer Zweck: hier zählt JEDES eingetragene Feld, auch
// schema-sensible, die dort in den zurückgehalten-Topf fallen). Meldet nur, sperrt nichts — die
// Bürgerin entscheidet, ob sie trotzdem fortfährt (s. flowExportUebersicht).
// _rvNummernWiderspruch („Die W-8-Klassifikation richtigstellen", 13.08.2026, Zug 3)
// ist mit der Feld-Zusammenführung („Die Rentenversicherungsnummer wird aufgelöst",
// 14.08.2026) gegenstandslos geworden: es gibt nur noch EIN Feld, also keinen Widerspruch mehr
// zu melden. Geprüft, ob dieselbe Doppel-Feld-Lage anderswo vorliegt (anderer Claim, zwei
// Quellfelder) — nein, `social_insurance_number` war der einzige doppelt gemappte Claim
// (Zug 4 desselben Auftrags). Darum ersatzlos entfernt, nicht generalisiert.
/* Ein Fund der Vollständigkeitsprüfung (22.09.2026). Bei einem Listenfeld trägt `feldValidieren` Eintrag, Unterfeld und den Grund
   des Unterfelds (`{ grund: 'liste-eintrag', eintrag, feld, sub }`); der Fund gab sie bisher nicht weiter und zeigte der Bürgerin nur
   das Label des Listenfelds: zwei Einträge stehen da, die Meldung sagt „unvollständig", und sie hält die richtige Meldung für falsch.
   `eintrag` zählt ab 0 (wie das Array), die Anzeige ab 1. */
function _unstimmigFund(sektor, feldDef, ergebnis) {
  const fund = { sektor: sektor.id, sektorLabel: sektor.label, feld: feldDef.id, label: feldDef.label, grund: ergebnis.grund };
  if (ergebnis.grund === 'liste-eintrag' && Number.isInteger(ergebnis.eintrag) && ergebnis.feld) {
    fund.eintrag = ergebnis.eintrag;
    fund.unterfeld = ergebnis.feld;
    fund.sub = ergebnis.sub;
  }
  return fund;
}
/* Der Text zu EINEM Fund: „Vorsorge-Instrumente, Eintrag 2: Art der Vollmacht fehlt" statt nur „Vorsorge-Instrumente". Ein Fund ohne
   Eintragsangabe (ein flaches Feld) bleibt beim Label: nichts wird erfunden. Fehlt der Text im aktiven Satz, gilt das Label. */
function _unstimmigFundText(e) {
  if (!e) return '';
  if (e.grund === 'liste-eintrag' && Number.isInteger(e.eintrag) && e.unterfeld) {
    let unterLabel = e.unterfeld;
    try {
      const f = feldDefFuer(e.sektor, e.feld);
      const uf = f && Array.isArray(f.unterFelder) ? f.unterFelder.find((u) => u.id === e.unterfeld) : null;
      if (uf && typeof uf.label === 'string' && uf.label) unterLabel = uf.label;
    } catch (_) { /* das Unterfeld heißt dann nach seiner Kennung */ }
    const vorlage = e.sub === 'pflicht' ? STRINGS.exportUnstimmigEintragFehlt : STRINGS.exportUnstimmigEintragUnstimmig;
    if (typeof vorlage === 'string' && vorlage.indexOf('{unterfeld}') >= 0) {
      return vorlage.replace('{feld}', e.label).replace('{n}', String(e.eintrag + 1)).replace('{unterfeld}', unterLabel);
    }
  }
  return e.label;
}
function _unstimmigFundeText(funde) {
  return listed((funde || []).map(_unstimmigFundText));
}
function exportUnstimmigeFelder(sektorId) {
  const funde = [];
  const liste = sektorId ? [SEKTOR_BY_ID[sektorId]] : bereicheAlle();
  for (const s of liste) {
    if (!s) continue;
    const sektorDaten = (data && data.sektoren && data.sektoren[s.id]) || {};
    for (const sek of (s.sektionen || [])) {
      for (const f of (sek.felder || [])) {
        if (!feldSichtbar(f, sektorDaten, bereichFelder(s))) continue;
        // M1 Zug 5 (18.08.2026): dieselbe Auflösung — eine Ansage vor dem Herausgeben, die den
        // Wert gar nicht mehr sieht, prüft nichts und sagt trotzdem „alles in Ordnung".
        const roh = feldRohwert(s.id, f.id, sektorDaten);
        if (!feldEingetragen(f, roh)) continue;
        const r = feldValidieren(f, roh);
        if (!r.ok) funde.push(_unstimmigFund(s, f, r));
      }
    }
  }
  return funde;
}
// „Die Ausgabewege, an denen die Prüfung vorbeiläuft" (12.08.2026), Befund 2 —
// dieselbe Prüfung wie `exportUnstimmigeFelder`, aber für eine EXPLIZITE Liste `{sektor, feld}`
// statt eines ganzen Bereichs. Ein voller Sektor-Scan wäre für Karte/Situationsblatt zu
// breit (sie geben nur eine feste, kleine Teilmenge heraus — eine Warnung wegen eines Feldes,
// das gar nicht mitgeht, wäre selbst eine falsche Aussage). `feldDefFuer` löst beide Formen auf
// (flaches Feld UND Listen-Unterfeld-Selektor, U2-ADR-096) — dieselbe Lese-Logik wie
// `cardModel` (dort inline, hier einmal für Wiederverwendung).
function _unstimmigeFelderAusPaaren(paare) {
  const funde = [];
  for (const p of (paare || [])) {
    if (!p || !p.sektor || !p.feld) continue;
    const s = SEKTOR_BY_ID[p.sektor];
    if (!s) continue;
    const f = feldDefFuer(p.sektor, p.feld);
    if (!f) continue;
    const sel = _listenSelektorZerlegen(p.feld);
    const roh = sel
      ? listenUnterfeldRoh(p.sektor, sel.listeId, sel.typWert, sel.unterfeldId, { genauEine: true, nur: p.nur })[0]
      : feldRohwert(p.sektor, p.feld);   // M1 Zug 5/Zug 1 — die EINE Auflösung
    if (!feldEingetragen(f, roh)) continue;
    const r = feldValidieren(f, roh);
    if (!r.ok) funde.push(_unstimmigFund(s, f, r));
  }
  return funde;
}
// Befund 2 — die schlanke Ansage für Wege OHNE die Herausgeben-Übersicht (Karte,
// Situationsblatt, Dokument-Ausgabe): still, solange nichts unstimmig ist (kein Umweg für den
// Normalfall), sonst EIN Zwischenschritt mit „Trotzdem erstellen"/„Abbrechen" — dieselbe Haltung
// wie überall: „Meldet nur, sperrt nichts — die Bürgerin entscheidet" (Kommentar bei
// exportUnstimmigeFelder). Im Headless-/Test-Lauf (kein ui.modal) wird NICHT blockiert, sonst
// bricht jeder bestehende Test an einem UI-Baustein, den er nicht stellt. Nimmt bereits
// BERECHNETE Funde entgegen (nicht die Paare/den Sektor selbst) — Aufrufer wählen frei zwischen
// `_unstimmigeFelderAusPaaren` (präzise Feldliste) und `exportUnstimmigeFelder` (ganzer Sektor).
function _unstimmigWarnenMitFundenDannFortfahren(funde, fortfahren) {
  if (!funde.length || typeof ui === 'undefined' || !ui.modal) { fortfahren(); return; }
  ui.modal({
    titel: STRINGS.exportUnstimmigEigenerTitel,
    koerperHTML: '<p class="einst-hint export-unstimmig-hinweis">' + escapeHTML(STRINGS.exportUnstimmigHinweis) +
      ' ' + escapeHTML(_unstimmigFundeText(funde)) + '</p>',
    primaerLabel: STRINGS.exportUnstimmigTrotzdem, onPrimaer: (schliessen) => { schliessen(); fortfahren(); },
    // KEIN zweitAktion — der Standard-„Abbrechen"-Knopf (ohneAbbrechen NICHT gesetzt) genügt;
    // ein zusätzlicher zweitAktion-Knopf mit demselben Label hätte ihn verdoppelt (Browser-Befund
    // bei der Abnahme, 12.08.2026 — zwei „Abbrechen"-Knöpfe nebeneinander).
  });
}

// §1 (U2-ADR-024): Export-Auswahl EPHEMER anwenden (Opt-in, datensparsam). Schnappt die persistente
// Sensibel-Markierung, setzt die NICHT-gewählten Kandidaten transient auf „zurückhalten" (sensibel),
// ruft den Export über den BESTEHENDEN Zurückhalten-Pfad (optionen.sensibel:false — von ALLEN Export-
// Wegen geehrt: PDF, maschinenlesbar, QR, EUDIW), und stellt die Markierung danach exakt wieder her.
// Persistiert NICHTS: beim nächsten Export ist wieder nichts vorgewählt. `gewaehlt` = Set von
// "sektor/feld" (angekreuzt = mitgeben). Nichts gewählt → alles zurückgehalten → es geht nichts raus.
/* Die getroffene Auswahl geht mit der Ausgabe mit (Befunde FORMAT-PDF-TRAEGT-NICHT-GEWAEHLTES und NAME-IM-FUSS-BEIM-SPEICHERN, 22.12.2026).
   Sie gilt nur, solange `exportAuswahlEphemerAnwenden` läuft. Ein PDF, das erst beim Klick auf „Als PDF“ oder „Speichern“ entsteht, las
   danach wieder die gespeicherten Markierungen und trug, was die Person nicht gewählt hatte. Diese Stelle gibt eine Funktion zurück, die
   einen Bau genau unter dieser Auswahl laufen lässt; die Übersicht reicht sie als `_auswahl` in den Optionen weiter. Der Bau liest alles,
   bevor er zum ersten Mal wartet. Ist inzwischen ein anderes Depot offen oder keines, entsteht nichts.
   Probe: tests/auswahl-gilt-bis-zum-pdf.test.js. */
function auswahlFesthalten(schicht) {
  return (bauen) => ((!schicht.depot || data !== schicht.depot) ? 'abgebrochen' : _unterSchichten([schicht], bauen));
}
// Läuft `bauen` unter der festgehaltenen Auswahl; ohne eine (Aufruf ohne Übersicht) unter den Markierungen des Depots.
function mitAuswahl(auswahl, bauen) { return typeof auswahl === 'function' ? auswahl(bauen) : bauen(); }
// Die Auswahl zu einer Antwort: ihr PDF entsteht erst nach dem Verschlüsseln.
const AUSWAHL_DER_ANTWORT = new WeakMap();
async function exportAuswahlEphemerAnwenden(kandidaten, gewaehlt, aufFortfahren) {
  // A188 Messung 1 (12.08.2026): schluckte bisher still `if (!data) return` — als einziger von
  // 27 Schreibschutz-Stellen ohne den sonst durchgehenden Wächter. Auf die Konvention der
  // anderen 26 umgestellt: wirft, statt zu schlucken, und wird vom Modal-Sicherheitsnetz
  // (`onPrimaer`-try/catch → `zeigeKernFehler`/`fehlermeldungFuer`) aufgefangen und angezeigt.
  if (!data) throw _keinDepotFehler();
  // Die Auswahl gehört diesem Depot, nicht dem globalen `data`: öffnet sich während der Wartezeit ein anderes Depot oder wird der
  // Speicher geleert (Hintergrund-Wipe), gilt sie dort nicht und der Export wirft nicht. Am Depot selbst ändert sie nichts.
  const marken = Object.create(null);
  for (const e of (kandidaten || [])) {
    const mitgeben = !!(gewaehlt && gewaehlt.has(e.sektor + '/' + e.feld));
    (marken[e.sektor] || (marken[e.sektor] = Object.create(null)))[e.feld] = !mitgeben;   // nicht angekreuzt → zurückhalten
  }
  const schicht = { depot: data, marken, vorher: JSON.parse(JSON.stringify(data.sensibelFelder || {})) };
  _auswahlSchichten = _auswahlSchichten.concat(schicht);
  try {
    // „Fünf größere Reste" (13.08.2026), Zug 1: wie viele der angebotenen Kandidaten
    // NICHT gewählt wurden — der PDF-Bauer braucht das für den Teilauszug-Vermerk. `kandidaten`
    // ist bereits genau die Menge, die der Dialog gezeigt hat (enthalten + zurückgehalten).
    const zurueckgehaltenAnzahl = (kandidaten || []).length - (gewaehlt ? gewaehlt.size : 0);
    if (typeof aufFortfahren === 'function') await Promise.resolve(aufFortfahren({ sensibel: false, _zurueckgehaltenAnzahl: zurueckgehaltenAnzahl, _auswahl: auswahlFesthalten(schicht) }));
  } finally {
    _auswahlSchichten = _auswahlSchichten.filter((s) => s !== schicht);
  }
}

// Gestylte Auswahl VOR dem Ausgeben. opt: { sektorId|null, titel, aufFortfahren(optionen) }.
// §1 (U2-ADR-024) — datensparsame OPT-IN-Logik: NICHTS ist vorausgewählt; angekreuzt wird, was
// herausgegeben werden soll (Ankreuzen = mitgeben). „Alles auswählen" als Ein-Klick-Schnellweg.
// Wer den Dialog wegklickt (Abbrechen), gibt nichts heraus (aufFortfahren wird nur bei Bestätigung
// gerufen). Die Auswahl wirkt EPHEMER über exportAuswahlEphemerAnwenden — sie persistiert NICHT als
// Sensibel-Markierung (Haltung: jeder Export beginnt bei null). Kein window.confirm — gestyltes
// ui.modal.
//
// „Sensibel ist eine Voreinstellung, keine Sperre" (11.08.2026), Zug 2: schema-
// sensible Felder (feld.sensibel) waren bisher `schemaFest` — eine eigene, NICHT ankreuzbare
// Liste unter dem Satz „Besonders geschützte Angaben bleiben grundsätzlich außen vor:". Das
// war die zweite Stelle derselben S13-Klasse wie der Feld-Schalter (Zug 1): die Bürgerin kam an
// diese Felder an KEINER der beiden Stellen heran, ohne dass eine Entscheidung das trug. Jetzt
// stehen sie bei den Kandidaten — ankreuzbar wie jedes andere zurückgehaltene Feld, nur als
// „besonders geschützt" gekennzeichnet (Sichtbarkeit bleibt, die Sperre nicht). Opt-in bleibt
// unverändert: auch ein schema-sensibles Feld startet UNANGEKREUZT.
/* Häkchen in Gruppen, Punkt 4 (Entscheidung 17.11.2026): was der Weg verlangt (Anlass, Anfrage, Bereich, Kennungen), ist
   vorausgewählt; sensible Angaben nicht. Ausnahme (Entscheidung 17.11.2026): „Beim Arzttermin soll alles angehakt sein, was für eine
   Anamnese notwendig ist.“ — bei einem Anlass, den das Modul `bereich-ablauf` in occasions.sensitivePreselected nennt, sind auch
   sensible Zweckfelder angehakt; ohne die Liste bei keinem. Die eine Stelle für die Regel. Was die Person selbst geschützt hat, ist nie
   vorausgewählt; das fragt jeder Aufrufer vorher (blattDruckFrei, flowExportUebersicht).
   Probe: die Häkchen-Probe der Herausgabe-Gruppen [Häkchen·P4]. */
function herausgabeVorausgewaehlt(sensibel, imZweck, anlassId) {
  if (!sensibel) return true;
  return !!imZweck && !!anlassId && Array.isArray(_OCCASIONS.sensitivePreselected) && _OCCASIONS.sensitivePreselected.includes(anlassId);
}

function flowExportUebersicht(opt) {
  const sektorId = opt && opt.sektorId != null ? opt.sektorId : null;
  /* Kette, Auftrag 3, Zug 1: DIE FALLE. Ein Weg ohne Bereichsbindung fiel bis heute in den
     Ganzes-Depot-Zweig unten und zeigte das ganze Depot als Kästchenliste — die am 12.08.
     ausdrücklich abgeschaffte Bedienform. Eine Kennungs-Liste fährt darum den OPT-OUT-Zweig,
     obwohl kein `sektorId` gesetzt ist: der Zweig wird UMGANGEN, nicht wiederbelebt. */
  /* Kennungs-Weg auch bei leerer Liste (11.11.2026): ein Anlass ohne Angaben (etwa nach einem Todesfall, solange nichts erfasst ist)
     fiel sonst hierher zurück in die Kästchenliste des ganzen Depots. Leer heißt jetzt: der Leer-Fall mit „Schließen“. Probe [A1·Kein Kästchen]. */
  const kennungen = (opt && Array.isArray(opt.kennungen)) ? opt.kennungen : null;

  // ── sektorId:null bleibt UNVERÄNDERT (Gesamt-PDF, volles JSON) ─────────────────────────
  // „Die Herausgabe kommt ohne Kästchen aus" (12.08.2026): ausdrücklich NICHT
  // Gegenstand — dort stehen alle Bereiche in einer Liste (hunderte Felder), und dort ist die
  // Auswahl eine echte Entscheidung, kein Fall von „fast immer alles". Alte Opt-in-Logik,
  // Kästchen, „Alles auswählen" — Zeile für Zeile unangetastet.
  if (sektorId == null && !kennungen) {
    const m = exportUebersichtModell(null, opt && opt.formatId);
    const kandidaten = m.enthalten.concat(m.zurueckgehalten);
    const zeile = (e) => {
      const id = 'exwahl_' + e.sektor + '__' + e.feld;
      const badge = e.schemaSensibel
        ? ' <span class="export-schema-badge">' + escapeHTML(STRINGS.exportSchemaFestHinweis) + '</span>'
        : (e.hinweis ? ' <span class="export-schema-badge">' + escapeHTML(e.hinweis) + '</span>' : '');
      if (e.formatOhneZiel) {
        return '<div class="export-ausschluss-zeile export-format-ohne-ziel" data-sektor="' + escapeHTML(e.sektor) + '" data-feld="' + escapeHTML(e.feld) + '">' +
          '<label><input type="checkbox" class="export-auswahl" id="' + escapeHTML(id) + '" disabled' +
          ' data-sektor="' + escapeHTML(e.sektor) + '" data-feld="' + escapeHTML(e.feld) + '"' +
          ' aria-label="' + escapeHTML(e.label + ' — ' + STRINGS.exportFormatOhneZielHinweis) + '"> ' +
          '<span class="export-ausschluss-label">' + escapeHTML(e.label) + '</span></label>' +
          '<p class="einst-hint export-format-ohne-ziel-hinweis">' + escapeHTML(STRINGS.exportFormatOhneZielHinweis) + '</p></div>';
      }
      return '<label class="export-ausschluss-zeile export-auswahl-zeile" for="' + escapeHTML(id) + '">' +
        '<input type="checkbox" class="export-auswahl" id="' + escapeHTML(id) + '"' +
        ' data-sektor="' + escapeHTML(e.sektor) + '" data-feld="' + escapeHTML(e.feld) + '"' +
        ' aria-label="' + escapeHTML(withExplanation(...[labelled(STRINGS.exportAuswahlAria, e.label), e.schemaSensibel ? STRINGS.exportSchemaFestHinweis : e.hinweis].filter(Boolean))) + '"> ' +
        '<span class="export-ausschluss-label">' + escapeHTML(e.label) + '</span>' + badge + '</label>';
    };
    const unstimmig = exportUnstimmigeFelder(null);
    let koerper = '<div class="export-uebersicht-block">';
    if (unstimmig.length) {
      koerper += '<p class="einst-hint export-unstimmig-hinweis">' + escapeHTML(STRINGS.exportUnstimmigHinweis) + ' ' +
        escapeHTML(_unstimmigFundeText(unstimmig)) + '</p>';
    }
    koerper += textElement('p', 'class="einst-hint"', STRINGS.exportAuswahlHinweis);
    if (!kandidaten.length) {
      koerper += textElement('p', 'class="einst-hint"', STRINGS.exportUebersichtNichts);
    }
    if (kandidaten.length) {
      koerper += '<div class="export-auswahl-kopf"><button type="button" class="btn btn-sek" id="export-alles">' +
        escapeHTML(STRINGS.exportAllesWaehlen) + '</button></div>';
      koerper += '<div class="export-ausschluss-liste" role="group" aria-label="' +
        escapeHTML(STRINGS.exportAuswahlTitel) + '">';
      for (const e of kandidaten) koerper += zeile(e);
      koerper += '</div>';
    }
    koerper += '</div>';
    ui.modal({
      titel: (opt && opt.titel) || STRINGS.exportAuswahlTitel,
      koerperHTML: koerper,
      blatt: true,   // D86/H06: wie „Herausgeben“ schmal als Blatt von unten
      primaerLabel: STRINGS.exportAuswahlFortfahren,
      onPrimaer: async (schliessen) => {
        const gewaehlt = new Set();
        document.querySelectorAll('.export-auswahl').forEach(b => {
          if (b.checked) gewaehlt.add(b.getAttribute('data-sektor') + '/' + b.getAttribute('data-feld'));
        });
        schliessen();
        await exportAuswahlEphemerAnwenden(kandidaten, gewaehlt, opt && opt.aufFortfahren);
      },
    });
    // „Alles auswählen" (Ein-Klick) nach dem Modal-Render verdrahten.
    const box = document.getElementById('modal-inhalt');
    const allesBtn = box && box.querySelector ? box.querySelector('#export-alles') : null;
    if (allesBtn) allesBtn.onclick = () => { box.querySelectorAll('.export-auswahl').forEach(b => { if (!b.disabled) b.checked = true; }); };
    return;
  }

  // ── sektorId gesetzt: OPT-OUT, kein Kästchen („Die Herausgabe kommt ohne
  // Kästchen aus", 12.08.2026) ─────────────────────────────────────────────────────────────
  // Zug 0 (frisch gemessen, Regel 23): am Referenzdepot sind zwei Bereiche (gesundheit,
  // sozialversicherung) praktisch VOLLSTÄNDIG schema-sensibel (28/29 bzw. 19/19 Felder) — dort
  // bleibt der Normalweg fast leer und die „Nicht mitgeschickt"-Liste lang. Das ist der Bereich
  // selbst (Gesundheits-/Sozialdaten), keine Fehlmessung; im Bericht vermerkt.
  const m = exportUebersichtModell(sektorId, opt && opt.formatId, kennungen);
  // Eine Anfrage beschriftet die Zeilen so, wie die Stelle sie liest (opt.beschriftung, s. _anfrageHerausgeben).
  if (opt && typeof opt.beschriftung === 'function') {
    for (const e of m.enthalten.concat(m.zurueckgehalten)) { const b = opt.beschriftung(e); if (b) e.label = b; }
  }
  const kandidaten = m.enthalten.concat(m.zurueckgehalten);
  const zurueckgehaltenSchluessel = new Set(m.zurueckgehalten.map((e) => e.sektor + '/' + e.feld));
  // formatOhneZiel-Felder sind NIE umschaltbar — dieselbe Fixgrenze wie zuvor (dort: disabled).
  const toggelbar = kandidaten.filter((e) => !e.formatOhneZiel);
  const formatFest = kandidaten.filter((e) => e.ohneZielImFormat || _formatTraegtFeldNicht(opt && opt.formatId, e.feld));   // B23: dieselbe Zuordnung wie vor der Wahl (herausgabeFormatTraegt)
  const schluessel = (e) => e.sektor + '/' + e.feld;

  // Anfangszustand: schema-/nutzer-sensible Felder starten ZURÜCKGEHALTEN (Opt-OUT — die
  // Umkehrung der Zusage aus U2-ADR-024 §1, s. Zug-4-Nachtrag). Rein lokaler Zustand, bis zum
  // Herausgeben-Klick — Zug 3: die Auswahl legt `exportAuswahlEphemerAnwenden` als eigene Schicht über
  // das Depot, solange die Ausgabe gebaut wird; `data.sensibelFelder` ändert sie nicht.
  /* A1 (Durchtest v1052, 11.11.2026): `opt.vorauswahl` nennt die Felder, für die die Person den Weg gewählt hat (beim Anlass
     `anlassZweckFelder`). Sie starten unter „geht mit“, auch wenn sie geschützt sind: U2-ADR-137 „Voreinstellung, keine Sperre“,
     und die Wahl des Anlasses ist die Entscheidung der Person. Zurückhalten bleibt ein Klick.
     Probe: die Probe zur nicht still leeren Anlass-Herausgabe [A1·Vorauswahl] */
  const vorauswahl = new Set((opt && Array.isArray(opt.vorauswahl)) ? opt.vorauswahl : []);
  /* U-9 (16.11.2026): `opt.abwahl` nennt Kennungen, die die Person vorher ausgeschaltet hat (Anfrage-Ansicht). Sie starten zurückgehalten;
     mitgeben bleibt ein Klick. Probe: tests/anfrage-schalter-je-angabe.test.js */
  const abwahl = new Set((opt && Array.isArray(opt.abwahl)) ? opt.abwahl : []);
  const zuwahl = new Set((opt && Array.isArray(opt.zuwahl)) ? opt.zuwahl : []);
  /* Die Wahl aus dem Bereich (`opt.vorab`) kennt die Felder anderer Bereiche nicht, die ein Format trägt (_fieldsOfOtherAreas). Dann erscheint
     die Übersicht doch, und die Wahl aus dem Bereich gilt darin weiter; still weggelassen oder still mitgegeben wird nichts (wie bei KBV-PKA). */
  const vorabWahl = (opt && opt.vorab && opt.vorab.gewaehlt instanceof Set) ? opt.vorab.gewaehlt : null;
  const vorabTeil = (vorabWahl && sektorId && kandidaten.some((e) => e.sektor !== sektorId || e.neuZurWahl)) ? vorabWahl : null;
  /* Häkchen in Gruppen, Punkt 4 (Entscheidung 17.11.2026): vorausgewählt ist, was der Weg verlangt; sensible Angaben folgen
     occasions.sensitivePreselected (eine Stelle, s. herausgabeVorausgewaehlt). */
  // Street and house number: is one held back, neither is ticked in advance; only the person's own tick gives one of them out (U2-ADR-467, addendum to no. 7).
  const lineHeld = (e) => !!_addressLinePartner(e.sektor, e.feld) && zurueckgehaltenSchluessel.has(schluessel(e));
  const gehalten = new Set(toggelbar.filter((e) => abwahl.has(e.kennung) || ((vorabTeil && e.sektor === sektorId) ? !vorabTeil.has(schluessel(e)) : !zuwahl.has(e.kennung) &&
    (lineHeld(e) || angabeZurueckgenommen(e.sektor, e.feld) || listeDerSpalteGeschuetzt(e.sektor, e.feld) || !herausgabeVorausgewaehlt(zurueckgehaltenSchluessel.has(schluessel(e)), vorauswahl.has(schluessel(e)), opt && opt.vorauswahlAnlassId)))).map(schluessel));
  /* Zusatzzeilen (Felder einer verwiesenen Person, auf ausdrückliche Anfrage), je Person unter einem Zwischentitel: je Feld
     eine Zeile, die mitgeht, bis die Person sie abwählt. Was die Person nicht führt (`fehlt`), steht ohne Wahl mit dem Chip
     „fehlt“ und zählt nicht mit. Die abgewählten gehen als `personFelderAus` an aufFortfahren; die Sensibel-Markierung
     berühren sie nicht. */
  const zusatzAlle = (opt && Array.isArray(opt.zusatzZeilen)) ? opt.zusatzZeilen : [];
  /* Freigabe einer Kennung je Ausgabe (15.12.2026, Bau-Wort PMO mit Kennung): je Angebot eine Zeile mit Art und Wert, standardmäßig aus,
     nur für diese Ausgabe; nichts davon wird gemerkt. Die Wahl geht als `kennungFreigabe` an aufFortfahren. */
  const kennungAngebote = (opt && Array.isArray(opt.kennungAngebote)) ? opt.kennungAngebote : [];
  const kennungAn = new Set();
  const zusatz = zusatzAlle.filter((z) => !z.fehlt);
  const zusatzGehalten = new Set();
  const zusatzGruppiert = (titelHTML, zeileHTML, fehltHTML) => {
    let h = '';
    let gruppe = null;
    for (const z of zusatzAlle) {
      if (z.gruppe !== gruppe) { gruppe = z.gruppe; h += titelHTML(gruppe); }
      h += z.fehlt ? fehltHTML(z.label) : zeileHTML(z);
    }
    return h;
  };
  const unstimmig = exportUnstimmigeFelder(sektorId);
  const titel = (opt && opt.titel) || STRINGS.exportAuswahlTitel;

  /* Häkchen in Gruppen, Punkt 3 (Entscheidung 17.11.2026; ersetzt „höchstens eine offen“ vom 11.11.): Gruppen sind aufklappbar,
     mehrere dürfen offen sein, jede mit eigenem Häkchen (aria-checked true/false/mixed) und „x von y“. Beim Anlass sind die Gruppen
     seine Blöcke (`opt.gruppen`, D91 „Was mitgeht“); ein Block ohne Angabe steht gesperrt mit „fehlt noch“. Sonst die Bereiche. */
  const gruppen = [];
  const vergeben = new Set();
  // Was das gewählte Format nicht trägt, ist nicht wählbar und steht nur im Kasten „Nicht mitgeschickt“ (B23, wie vorher im Normalweg).
  const formatFestSchluessel = new Set(formatFest.map(schluessel));
  const waehlbar = toggelbar.filter((e) => !formatFestSchluessel.has(schluessel(e)));
  for (const g of ((opt && Array.isArray(opt.gruppen)) ? opt.gruppen : [])) {
    const mitglieder = waehlbar.filter((e) => !vergeben.has(schluessel(e)) && (g.schluessel || []).includes(schluessel(e)));
    mitglieder.forEach((e) => vergeben.add(schluessel(e)));
    gruppen.push({ id: 'g' + gruppen.length, titel: String(g.titel || ''), mitglieder });
  }
  for (const e of waehlbar) {
    if (vergeben.has(schluessel(e))) continue;
    let g = gruppen.find((x) => x.sektor === e.sektor);
    if (!g) { const sek = _sektorAusKatalog(e.sektor) || {}; g = { id: 'g' + gruppen.length, sektor: e.sektor, titel: String(sek.label || e.sektor), mitglieder: [] }; gruppen.push(g); }
    g.mitglieder.push(e);
  }
  const gruppenOffen = new Set();
  const ersteMit = gruppen.find((g) => g.mitglieder.some((e) => !gehalten.has(schluessel(e))));
  if (ersteMit || gruppen[0]) gruppenOffen.add((ersteMit || gruppen[0]).id);
  const mitZahl = () => waehlbar.filter((e) => !gehalten.has(schluessel(e))).length + zusatz.filter((z) => !zusatzGehalten.has(z.schluessel)).length;
  const gesamtZahl = () => waehlbar.length + zusatz.length;

  const nichtMitgeschicktHTML = () => {
    // AUSGABE-LISTE-UNTERFELDER: dazu je mitgehender Liste die Unterfelder, die zurückbleiben — benannt, nicht nur angedeutet.
    // Bietet die Übersicht ein Unterfeld selbst als Zeile an (Kennungs-Weg), nennt der Listeneintrag es nicht noch einmal: angehakt geht
    // es mit, nicht angehakt steht es mit seinem eigenen Namen im Kasten (02.12.2026, Bild KBV-PKA).
    const ufAngeboten = new Set(toggelbar.filter((e) => String(e.feld).startsWith(LISTEN_UNTERFELD_PRAEFIX)).map((e) => String(e.feld).split(':').pop()));
    const teilweise = toggelbar.filter((e) => !gehalten.has(schluessel(e)) && e.zurueckUnterfelderName)
      .map((e) => (typeof e.zurueckUnterfelderOhne === 'function' ? e.zurueckUnterfelderOhne(ufAngeboten) : { anzahl: e.zurueckUnterfelder.length, name: e.zurueckUnterfelderName }))
      .filter((t) => t.anzahl > 0);
    const geschuetzt = toggelbar.filter((e) => gehalten.has(schluessel(e))).map((e) => e.label)
      .concat(teilweise.map((t) => t.name))
      .concat(zusatz.filter((z) => zusatzGehalten.has(z.schluessel)).map((z) => z.label));
    // Eine Liste mit ihren Unterfeldern ist ein Name, aber so viele Angaben, wie Unterfelder zurückbleiben (Einzahl/Mehrzahl).
    const anzahl = geschuetzt.length + teilweise.reduce((n, t) => n + t.anzahl - 1, 0);
    const formatNamen = formatFest.map((e) => e.label);
    if (!geschuetzt.length && !formatNamen.length) return '';
    let saetze = '';
    if (geschuetzt.length) saetze += '<p>' + escapeHTML(nichtMitgeschicktSchutzSatz(geschuetzt, anzahl)) + '</p>';
    if (formatNamen.length) saetze += '<p>' + escapeHTML(satzMit(STRINGS.exportNichtMitgeschicktFormatSuffix, { namen: listed(formatNamen) })) + '</p>';
    /* Weg zur Patientenkurzakte, Schritt 7: Was eingetragen ist und nicht mitgeht, steht als Zeile „nicht dabei: …“, mit „doch mitgeben“
       für alles, was dieses Format tragen kann. Der Grund einer leeren Sektion im Bündel (withheld oder notasked) kommt aus dem
       Fach des Bündels (summarySectionsEmpty) und wird hier nicht abgeleitet. */
    if (opt && opt.nichtDabeiMitgeben) {
      const frei = waehlbar.filter((e) => gehalten.has(schluessel(e)));
      if (frei.length) {
        saetze += '<p data-nicht-dabei>' + escapeHTML(labelled(STRINGS.herausgabeNichtDabei, listed(frei.map((e) => e.label)))) +
          ' <button type="button" class="btn-mini" data-doch-mitgeben>' + escapeHTML(STRINGS.herausgabeDochMitgeben) + '</button></p>';
      }
    }
    return '<div class="export-nicht-box"><b>' + escapeHTML(STRINGS.exportNichtMitgeschicktLabel) + '</b>' + saetze + '</div>';
  };

  /* Häkchen in Gruppen (Entscheidung 17.11.2026, Punkte 1–6; ersetzt für die Herausgabe die Liste zum Lesen vom 12.08.2026).
     P1 der Satz über der Liste, P2 je Angabe ein Häkchen mit Label (Häkchen = geht mit), P3 Gruppen (oben), P5 die Zusammenfassung
     über dem Knopf, P6 natives Häkchen je Angabe, Gruppen-Häkchen nach APG „Checkbox (Mixed)“, Gruppe als <details>.
     Probe: die Häkchen-Probe der Herausgabe-Gruppen */
  const stelleText = () => { const s = (opt && typeof opt.stelle === 'function') ? opt.stelle() : (opt && opt.stelle); return String(s || '').trim(); };
  const wahlHTML = () => {
    const stelle = stelleText();
    let h = '<div class="export-uebersicht-block export-haekchen" data-herausgabe-haekchen>';
    h += '<p class="export-haekchen-satz">' + escapeHTML(stelle ? STRINGS.exportHaekchenSatzStelle.replace('{stelle}', () => stelle) : STRINGS.exportHaekchenSatz) + '</p>';
    if (unstimmig.length) {
      h += '<p class="einst-hint export-unstimmig-hinweis">' + escapeHTML(STRINGS.exportUnstimmigHinweis) + ' ' +
        escapeHTML(_unstimmigFundeText(unstimmig)) + '</p>';
    }
    if (!kandidaten.length && !zusatzAlle.length) {
      h += '<p class="einst-hint">' + escapeHTML(STRINGS.exportUebersichtNichts) + '</p></div>';
      return h;
    }
    let nr = 0;
    const haken = (attr, label, an, hinweis) => {
      const id = 'exp-haken-' + (nr++);
      return '<div class="export-wahl"><input type="checkbox" class="export-haken" id="' + escapeAttr(id) + '"' + attr + (an ? ' ' + 'checked' : '') + '>' +
        '<label for="' + escapeAttr(id) + '">' + escapeHTML(label) +
        (hinweis ? ' <span class="export-teilweise-hinweis">(' + escapeHTML(hinweis) + ')</span></label></div>' : '</label></div>');
    };
    const depotHaken = (e) => haken(' data-sektor="' + escapeHTML(e.sektor) + '" data-feld="' + escapeHTML(e.feld) + '"', e.label, !gehalten.has(schluessel(e)),
      e.teilweiseZurueckgehalten && !gehalten.has(schluessel(e)) ? STRINGS.exportTeilweiseZurueckgehaltenHinweis : (e.hinweis || ''));
    for (const g of gruppen) {
      const mit = g.mitglieder.filter((e) => !gehalten.has(schluessel(e))).length;
      const n = g.mitglieder.length;
      const zahl = satzMit(STRINGS.exportZaehlzeile, { n: mit, m: n });
      if (!n) {
        h += '<div class="export-gruppe export-gruppe-fehlt" data-export-gruppe="' + escapeAttr(g.id) + '"><div class="export-gruppe-kopf">' +
          '<span class="export-gruppen-haken" role="checkbox" aria-checked="false" aria-disabled="true" aria-label="' + escapeAttr(g.titel) + '"></span>' +
          '<span class="export-gruppe-titel">' + escapeHTML(g.titel) + '</span><span class="export-gruppe-zahl">' + escapeHTML(STRINGS.exportGruppeFehltNoch) + '</span></div></div>';
        continue;
      }
      const stand = mit === 0 ? 'false' : (mit === n ? 'true' : 'mixed');
      h += '<details class="export-gruppe" data-export-gruppe="' + escapeAttr(g.id) + '"' + (gruppenOffen.has(g.id) ? ' open' : '') + '>' +
        '<summary class="export-gruppe-kopf"><span class="export-gruppen-haken" role="checkbox" tabindex="0" aria-checked="' + escapeAttr(stand) + '"' +
        ' data-gruppen-haken="' + escapeAttr(g.id) + '" aria-label="' + escapeAttr(g.titel) + '"></span>' +
        '<span class="export-gruppe-titel">' + escapeHTML(g.titel) + '</span><span class="export-gruppe-zahl">' + escapeHTML(zahl) + '</span></summary>' +
        '<div class="export-gruppe-koerper">';
      for (const e of g.mitglieder) h += depotHaken(e);
      h += '</div></details>';
    }
    h += zusatzGruppiert((t) => '<div class="export-zusatz-titel">' + escapeHTML(t) + '</div>',
      (z) => haken(' data-zusatz="' + escapeHTML(z.schluessel) + '"', z.label, !zusatzGehalten.has(z.schluessel)),
      (l) => '<div class="export-wahl export-zz-fehlt"><input type="checkbox" class="export-haken" disabled="" aria-label="' + escapeAttr(l) + '">' +
        '<span>' + escapeHTML(l) + '<span class="export-chip-fehlt">' + escapeHTML(STRINGS.anfragePersonFeldFehlt) + '</span></span></div>');
    for (const z of kennungAngebote) h += haken(' data-kennung-freigabe="' + escapeHTML(z.name) + '"', labelled(z.label, z.wert), kennungAn.has(z.name));
    h += nichtMitgeschicktHTML();
    const n = mitZahl(), m = gesamtZahl() - n;
    h += '<p class="export-zusammenfassung" id="export-zusammenfassung" aria-live="polite">' +
      escapeHTML(nachZahl(n, STRINGS.exportZusammenfassungEinzahl, STRINGS.exportZusammenfassung).replace('{n}', String(n)).replace('{m}', String(m))) + '</p>';
    h += '</div>';
    return h;
  };

  const ausgeben = async (schliessen) => {
    const gewaehlt = new Set(toggelbar.filter((e) => !gehalten.has(schluessel(e))).map(schluessel));
    schliessen();
    // Nur wählen: die Wahl geht an den nächsten Schritt, ausgegeben wird hier nichts.
    if (opt && opt.nurAuswahl) { if (typeof opt.aufFortfahren === 'function') opt.aufFortfahren({ gewaehlt }); return; }
    const weiterOhne = opt && opt.aufFortfahren;
    const weiter = (weiterOhne && kennungAngebote.length) ? (o) => weiterOhne(Object.assign({}, o, { kennungFreigabe: new Set(kennungAn) })) : weiterOhne;
    const mitZusatz = (weiter && zusatz.length)
      ? (o) => weiter(Object.assign({}, o, { personFelderAus: [...zusatzGehalten] })) : weiter;
    await exportAuswahlEphemerAnwenden(kandidaten, gewaehlt, mitZusatz);
  };

  /* Häkchen in Gruppen, Punkt 5: geht nichts mit, ist „Herausgeben“ gesperrt; die Zusammenfassung sagt „0 … gehen mit“. Das ersetzt
     die zwei Knöpfe der A1-Untergrenze (11.11.). Steht nichts zur Herausgabe, schließt der einzige Knopf (X1). */
  const _herausgabeKnoepfe = () => {
    if (toggelbar.length === 0 && zusatz.length === 0) return { primaerLabel: STRINGS.btnSchliessen, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true };
    return { primaerLabel: (opt && opt.nurAuswahl) ? STRINGS.wizWeiter : STRINGS.herausgebenKnopf,
      onPrimaer: (schliessen) => (mitZahl() > 0 ? ausgeben(schliessen) : undefined) };
  };

  /* Austausch (11.11.2026): die Angaben werden einmal gewählt, vor der Form. `opt.vorab` trägt diese Wahl; das Fenster
     erscheint dann nicht noch einmal. Mit geht nur, was die Person gewählt hat und was diese Form trägt. Die Wahl läuft
     durch dieselbe Stelle wie ein Klick auf „Herausgeben“ (`ausgeben`), nicht an ihr vorbei.
     Probe: tests/austausch-schrittfolge.test.js */
  if (vorabWahl && !vorabTeil) {
    gehalten.clear();
    for (const e of toggelbar) if (!vorabWahl.has(schluessel(e))) gehalten.add(schluessel(e));
    return ausgeben(() => {});
  }

  const oeffnen = (fokus) => {
    const knoepfe = _herausgabeKnoepfe();
    if (opt && opt.abbrechenBleibt && !knoepfe.ohneAbbrechen) knoepfe.abbrechenBleibt = true;   // U-5 Rest (D94): beim Anlass „Abbrechen“ neben „Herausgeben“
    const koerper = wahlHTML();
    // A1-Auflage (Gestaltung 11.11.): eine Vorauswahl ist als solche erkennbar, mit Anlass und Zahl der gewählten Zeilen. Probe [A1·Erkennbar].
    const vorausMit = toggelbar.filter((e) => vorauswahl.has(schluessel(e)) && !gehalten.has(schluessel(e))).length;
    const vorausChip = (opt && opt.vorauswahlAnlass && vorausMit) ? '<p class="export-vorauswahl" data-vorauswahl><span class="export-vorauswahl-chip">' +
      escapeHTML(String(STRINGS.exportVorauswahlChip).replace('{anlass}', String(opt.vorauswahlAnlass)).replace('{n}', String(vorausMit))) + '</span></p>' : '';
    ui.modal(Object.assign({
      titel,
      // D89: ein Untertext steht im Titel unter dem Namen des Fensters (der Anlass beim Herausgeben), beide als reiner Text.
      titelHTML: (opt && opt.untertitel) ? escapeHTML(String(titel)) + '<span class="modal-unterzeile" data-modal-unterzeile>' + escapeHTML(String(opt.untertitel)) + '</span>' : undefined,
      // U-5 Rest (D90): ein Weg kann über der Wahl eine eigene Zeile tragen (beim Anlass „An“), mit eigener Verdrahtung.
      koerperHTML: ((opt && typeof opt.kopfHTML === 'function') ? opt.kopfHTML() : '') + vorausChip + koerper,
      // D86/H06 (Desktop-Dummy Z. 252–255): bis 767 px steht „Herausgeben“ als Blatt von unten, breit bleibt es mittig.
      blatt: true,
    }, knoepfe));
    const ok = document.getElementById('m-ok');
    if (ok && gesamtZahl() > 0) { ok.disabled = mitZahl() === 0; if (ok.setAttribute) ok.setAttribute('aria-disabled', mitZahl() === 0 ? 'true' : 'false'); }
    const box = document.getElementById('modal-inhalt');
    if (!box) return;
    if (opt && typeof opt.kopfVerdrahten === 'function') opt.kopfVerdrahten(box, oeffnen);
    // Mehrere Gruppen dürfen offen sein; der Stand überlebt das Neuzeichnen nach einem Häkchen.
    box.querySelectorAll('details[data-export-gruppe]').forEach((d) => {
      d.ontoggle = () => { const id = d.getAttribute('data-export-gruppe'); if (d.open) gruppenOffen.add(id); else gruppenOffen.delete(id); };
    });
    box.querySelectorAll('input.export-haken[data-sektor],input.export-haken[data-zusatz],input.export-haken[data-kennung-freigabe]').forEach((b) => {
      b.onchange = () => {
        const kf = b.getAttribute('data-kennung-freigabe');
        if (kf) { if (b.checked) kennungAn.add(kf); else kennungAn.delete(kf); oeffnen(b.id); return; }
        const z = b.getAttribute('data-zusatz');
        if (z) { if (b.checked) zusatzGehalten.delete(z); else zusatzGehalten.add(z); }
        else { const key = b.getAttribute('data-sektor') + '/' + b.getAttribute('data-feld'); if (b.checked) gehalten.delete(key); else gehalten.add(key); }
        oeffnen(b.id);
      };
    });
    // „Doch mitgeben“: alles Zurückgehaltene, was das Format trägt, geht wieder mit (ein Klick, dieselbe Wahl wie die Häkchen).
    const doch = box.querySelector('[data-doch-mitgeben]');
    if (doch) doch.onclick = () => { for (const e of waehlbar) gehalten.delete(schluessel(e)); oeffnen('export-zusammenfassung'); };
    // Gruppen-Häkchen (APG Checkbox Mixed): gemischt oder leer → alle an; alle an → alle aus. Klick und Leertaste, ohne die Gruppe auf- oder zuzuklappen.
    box.querySelectorAll('[data-gruppen-haken]').forEach((h) => {
      const umschalten = (ev) => {
        if (ev && ev.preventDefault) ev.preventDefault();
        const g = gruppen.find((x) => x.id === h.getAttribute('data-gruppen-haken'));
        if (!g) return;
        const alleAn = g.mitglieder.every((e) => !gehalten.has(schluessel(e)));
        for (const e of g.mitglieder) { if (alleAn) gehalten.add(schluessel(e)); else gehalten.delete(schluessel(e)); }
        oeffnen('gruppe:' + g.id);
      };
      h.onclick = umschalten;
      h.onkeydown = (ev) => { if (ev && ev.key === ' ') umschalten(ev); };
    });
    if (fokus) {
      const ziel = fokus.startsWith('gruppe:') ? box.querySelector('[data-gruppen-haken="' + fokus.slice(7) + '"]') : document.getElementById(fokus);
      if (ziel && ziel.focus) ziel.focus();
    }
  };
  oeffnen();
}

/* ── Pro-Bereich-PDF (Export-Durchgang Teil 2a) ────────────────────────────────
   Lesbares PDF NUR dieses Bereichs — über das bereits inline eingebundene jsPDF, analog
   zum Gesamt-PDF, aber auf den Bereich beschränkt. Im Sub-Modus mit Provenienz-Fuß (teilt
   vollDepotPdfMeta/pdfFussText/drawFlowSheet — kein zweiter Zeichen-Pfad). */
function bereichVollModell(sektorId, optionen) {
  // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
  const s = _sektorAusKatalog(sektorId);
  if (!s) return null;
  const inklSensibel = !!(optionen && optionen.sensibel);
  const zaehler = { ausdruecklichKeine: 0 };   // Kette Auftrag 1, Zug 1 — derselbe Zähler wie im Gesamt-PDF
  const sektionen = _bereichSektionenModell(s, inklSensibel, zaehler);
  return {
    titel: s.label,
    untertitel: STRINGS.exportBereichPdfUntertitel,
    bereiche: [{ id: s.id, titel: s.label, leer: sektionen.length === 0, sektionen }],
    absenzZurueckgehalten: zaehler.ausdruecklichKeine, nichtAngeboten: zaehler.nichtAngeboten || 0,
  };
}
// „Drei Nachzüge" (14.08.2026), Zug 2: `bereichVollModell` setzt `bereiche[0].leer`
// bereits — der Erfolgs-Toast fragte nie danach. Weg B (gewählt): nur die Erfolgsmeldung NACH
// dem Export wechselt, dieselbe Kategorie wie `exportIcsLeer` (Toast, kein Leerzustand-Text).
// Weg A (verworfen) wäre `leerZustand` innerhalb `drawFlowSheet` ein zweites, PDF-eigenes
// Leer-Wort zur Seite zu stellen — bräche das Prinzip „leerZustand ist die einzige Leer-Phrase".
function _bereichPdfToastText(modell) {
  const leer = !!(modell && modell.bereiche && modell.bereiche[0] && modell.bereiche[0].leer);
  return leer ? STRINGS.exportBereichLeer : STRINGS.exportBereichPdfFertig;
}
/* Nachtrag 02.12.2026 (K9): das PDF der Angaben einer Format-Datei als Bytes (Base64), ohne Ausgabe und ohne eingebettete Datei — für
   die Anlage im Antrag selbst. Dasselbe Modell und dieselbe Zeichnung wie das PDF des Format-Wegs. Ohne PDF-Bibliothek: null. */
/* Nachtrag 02.12.2026: ein ZIP-Archiv ohne Kompression (Methode 0, PKWARE APPNOTE 6.3.10, Abschnitte 4.3 und 4.4), Namen in UTF-8
   (Bit 11). Genug für ein Bündel weniger Dateien; kein Zip64, keine Verzeichnisse. */
const _CRC32_TAFEL = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
function _crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = _CRC32_TAFEL[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function _zipOhneKompression(dateien) {
  const teile = [], zentral = [];
  let versatz = 0;
  const kopf = (laenge) => { const b = new Uint8Array(laenge); return { b, v: new DataView(b.buffer) }; };
  for (const d of dateien) {
    const name = new TextEncoder().encode(d.name);
    const crc = _crc32(d.bytes);
    const l = kopf(30); l.v.setUint32(0, 0x04034b50, true); l.v.setUint16(4, 20, true); l.v.setUint16(6, 0x0800, true);
    l.v.setUint32(14, crc, true); l.v.setUint32(18, d.bytes.length, true); l.v.setUint32(22, d.bytes.length, true); l.v.setUint16(26, name.length, true);
    const z = kopf(46); z.v.setUint32(0, 0x02014b50, true); z.v.setUint16(4, 20, true); z.v.setUint16(6, 20, true); z.v.setUint16(8, 0x0800, true);
    z.v.setUint32(16, crc, true); z.v.setUint32(20, d.bytes.length, true); z.v.setUint32(24, d.bytes.length, true); z.v.setUint16(28, name.length, true); z.v.setUint32(42, versatz, true);
    teile.push(l.b, name, d.bytes); zentral.push(z.b, name);
    versatz += 30 + name.length + d.bytes.length;
  }
  const groesse = zentral.reduce((n, b) => n + b.length, 0);
  const e = kopf(22); e.v.setUint32(0, 0x06054b50, true); e.v.setUint16(8, dateien.length, true); e.v.setUint16(10, dateien.length, true);
  e.v.setUint32(12, groesse, true); e.v.setUint32(16, versatz, true);
  const alle = teile.concat(zentral, [e.b]);
  const out = new Uint8Array(alle.reduce((n, b) => n + b.length, 0));
  let p = 0; for (const b of alle) { out.set(b, p); p += b.length; }
  return out;
}
function _formatInhaltPdfBytes(inhalt, zweck) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF || !inhalt || !Array.isArray(inhalt.zeilen) || !inhalt.zeilen.length) return Promise.resolve(null);
  const modell = _formatInhaltPdfModell(inhalt);
  if (!modell) return Promise.resolve(null);
  const meta = vollDepotPdfMeta();
  meta.anlass = modell.titel;
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: String(meta.anlass || _markeName()) });
  _pdfSchriftPruefungInstallieren(doc);
  _pdfArchivfassungInstallieren(doc);
  const safe = (String(modell.titel || 'antrag').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '')) || 'antrag';
  /* Die Datenfassung hängt an wie bei jedem Erzeuger. Dieses PDF geht als Anlage in der Datei im Standard an die Stelle; die Angaben trägt
     dort die Datei selbst. Darum gilt ohne `zweck` „hochladen“, ohne Frage: die Anlage bleibt schlank, und keine Frage unterbricht den Export.
     Mit `zweck` „aufbewahren“ trägt das PDF die Datenfassung und lässt sich wieder einlesen (tests/pdf-einbettung-rundweg.test.js).
     Die Datenfassung ist der Datensatz der Felder aus dem Depot (Zeilen mit `art: 'depot'`, `quelle` = Bereich.Feld), wie beim PDF eines
     Bereichs; ohne solche Zeilen das Modell der Anzeige. */
  const ausDepot = inhalt.zeilen.filter((z) => z && z.art === 'depot' && typeof z.quelle === 'string' && z.quelle.indexOf('.') > 0).map((z) => {
    const p = z.quelle.indexOf('.');
    const sektor = z.quelle.slice(0, p), feld = z.quelle.slice(p + 1);
    return { block: '', quelle: sektor, feld, abgeleitet: false, kennung: kennungAusSelektor(sektor, feld) };
  });
  const ds = ausDepot.length ? _datensatzAusEintraegen(ausDepot, { id: 'antrag:' + safe, titel: modell.titel }, {}) : null;
  pdfDatenfassungEinbetten(doc, (ds && Array.isArray(ds.felder) && ds.felder.length) ? ds : modell, _dateiNamePraefix() + '_' + safe + '.json', undefined, meta);
  drawFlowSheet(doc, 'depot', modell, meta);
  return pdfAusgabeBlob(doc, zweck || PDF_ZWECK_HOCHLADEN).then((pdf) => (pdf ? pdf.arrayBuffer() : null)).then((buf) => (buf
    ? { b64: bytesToBase64(new Uint8Array(buf)), dateiname: _dateiNamePraefix() + '_' + safe + '_' + meta.datum.replace(/\./g, '') + '.pdf' } : null));
}
function flowBereichPdf(sektorId, optionen, vorab) {
  if (!SEKTOR_BY_ID[sektorId]) return;
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    if (ui && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info'); return;
  }
  const bauen = (opt, zweckVorgabe) => mitVereinbarung('bereich-pdf:' + sektorId, (vb) => mitAuswahl(opt && opt._auswahl, () => {   // MyTerms Teil D
    // Nachtrag 02.12.2026 (K4): kommt das PDF vom Format-Weg mit den Zeilen der Datei, zeigt es genau diese Angaben.
    const modell = (opt && opt._formatInhalt) ? _formatInhaltPdfModell(opt._formatInhalt) : bereichVollModell(sektorId, opt);
    if (!modell) return;
    const meta = vollDepotPdfMeta(opt && opt.anker);    // gleiche Provenienz/Sub-Fuß-Logik wie das Gesamt-PDF
    meta.anlass = modell.titel;         // der Fuß trägt den Bereichs-Titel an erster Stelle
    if (opt && typeof opt._zurueckgehaltenAnzahl === 'number') meta.zurueckgehaltenAnzahl = opt._formatInhalt ? opt._zurueckgehaltenAnzahl : _pdfFehlendeAnzahl(opt, modell, sektorId);
    const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
    doc.setProperties({ title: String(meta.anlass || _markeName()) });   // Dokumenttitel (18.09.2026)
    _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
    _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
    drawFlowSheet(doc, 'depot', modell, meta);
    const dateiBasis = _titelDateinameBasis(modell.titel, STRINGS.bereichDateinameErsatz, meta.datum);
    /* Einbettung im Standard (30.11.2026, „Einbettseite nur mit dem Registry-Standardformat je Bereich“): kommt das PDF vom
       Format-Weg, reicht er seine fertige Datei mit (`opt._anhang`: Inhalt, Name, MIME). Eingebettet wird genau diese Datei,
       byte-gleich, aus derselben Auswahl und derselben Freigabe wie die Datei-Ausgabe. Ohne Format-Weg baut das PDF dieselbe Datei
       des Bereichs selbst (_bereichAusgabeRoh: Standard, sonst Rückfall Datensatz). Nur ein Bereich ganz ohne Angaben trägt die
       Datenfassung des Modells. Probe: tests/pdf-einbettung-standard-bereich.test.js. */
    const standard = opt && opt._anhang && opt._anhang.inhalt != null ? opt._anhang : null;
    if (standard) pdfDatenfassungEinbetten(doc, standard.inhalt, standard.name, undefined, undefined, standard.mime);
    // ohne Format-Weg: dieselbe Datei, jetzt gebaut; mit Format-Weg folgt seiner Datei der Datensatz des Bereichs als zweite Datei
    // Ohne die Datei im Standard (Format-Weg, Nachtrag 02.12.2026) trägt das PDF nur die Datenfassung seiner eigenen Zeilen.
    const bereichRoh = standard ? [_bereichDatensatzZweiteDatei(sektorId, opt)].filter(Boolean)
      : (opt && opt._formatInhalt) ? [] : _bereicheAusgabeRoh([sektorId], opt);
    _pdfSchriftDeckungPruefenUndFortfahren(doc, () => {
      _bereichDateienEinbetten(doc, bereichRoh, meta).then((mitDatei) => {
        mitDatei = mitDatei || !!standard;
        if (!mitDatei) pdfDatenfassungEinbetten(doc, modell, dateiBasis + '.json', undefined, meta);
        vereinbarungPdfAnhang(doc);   // MyTerms Teil C: die Bedingung reist mit
        return pdfAusgabeBlob(doc, zweckVorgabe);
      }).then((blob) => (blob ? dateiAusgeben(blob, dateiBasis + '.pdf', 'application/pdf') : 'abgebrochen')).then((weg) => {
        if (weg !== 'abgebrochen' && weg !== 'vorschau' && ui && ui.toast) ui.toast(_bereichPdfToastText(modell), 'ok');
        _nachWeitergabeNachfragen('bereich-pdf:' + sektorId, weg, vb, { umfang: modell.titel });   // Herausgegeben (25.10.2026)
      });
    });
  }));
  if (optionen !== undefined) { bauen(optionen, optionen && optionen.zweck); return; }
  mitVertretungsFrage((anker) => flowExportUebersicht({ vorab, sektorId, titel: STRINGS.exportBereichPdfTitel,
    aufFortfahren: anker ? (opt, zweck) => bauen(Object.assign({}, opt, { anker }), zweck) : bauen }));
}

/* ── QR-Zerlegungs-Infrastruktur (mehrteilige „verbundene QR") — geteilt mit dem EUDIW-Pfad ──
   CC-08 (14.07., Muster „Klartext-QR-Leck", Spiegel zu CC-01): der Bereichs-Modal-QR
   (`bereichQrModell`/`bereichQrText`/`flowBereichQr`) ist ERSATZLOS ENTFERNT. Er reichte einen
   rohen „VDQR|…"-Klartext-Rahmen aus — bei jedem Bereich, auch Gesundheit/Finanzen/Identität.
   Geräte-Befund: die native iOS-Kamera erkennt den Rahmen nicht als App-Format und reicht den
   Klartext an eine Websuche weiter — ein Gesundheitsdaten-Abfluss an einen Fremd-Endpunkt, in
   einer App, deren Versprechen „nichts verlässt das Gerät" lautet. Verschlüsseln löst es nicht
   ohne einen zweiten, ebenso niedrigschwelligen Kanal für den Schlüssel (offene Frage für E5).
   Der Text-Einfüge-Weg in die Lese-App bleibt unverändert (kein QR, kein Klartext-Foto-Risiko).
   Die Zerlegungs-Infrastruktur (`qrTeilePacken`/Rahmen-Parsing) bleibt — sie trägt weiterhin
   den (aktuell ausgeblendeten) EUDIW-Wallet-Übergabe-Pfad. `qrTeileZusammensetzen` (das
   Gegenstück zum Zusammensetzen) ist mit U2-ADR-085 §5 entfernt: kein Aufrufer setzt je etwas
   zusammen, die Wallet ist der einzige Empfänger und hat ihre eigene Implementierung. */
const QR_TEIL_MAX = 600;   // Zeichen Nutzlast je QR-Teil (konservativ unter der QR-Kapazität)
/* Ruhezone um jedes QR-Symbol: vier helle Module (ISO/IEC 18004). Jede QR-Ausgabe rechnet ihren Rand daraus, im Kern über
   qrRandPx, im Studio und in der Lese-App über KERN_QR_TEILE.RUHEZONE_MODULE (tools/build-qr-teile.js). Probe: tests/qr-ruhezone.test.js */
const QR_RUHEZONE_MODULE = 4;

// Kurze, deterministische Gruppen-Kennung (FNV-1a, KEIN Krypto — nur zum Zusammengehören der
// Teile EINER Ausgabe). Liegt bewusst außerhalb des VdCrypto-Blocks.
function _qrGruppenId(s) {
  let h = 0x811c9dc5;
  const str = String(s == null ? '' : s);
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
  return ('000000' + h.toString(36)).slice(-6);
}
// Zerlegt einen Text in mehrteilige „verbundene QR"-Teile. Jeder Teil trägt Gruppen-Kennung,
// Index und Gesamtzahl — sowohl strukturiert als auch im Rahmen-String „VDQR|gid|i/n|nutzlast".
function qrTeilePacken(text, maxNutzlast) {
  const max = (typeof maxNutzlast === 'number' && maxNutzlast > 0) ? maxNutzlast : QR_TEIL_MAX;
  const s = String(text == null ? '' : text);
  if (!s) return [];
  const gid = _qrGruppenId(s);
  const stuecke = [];
  for (let i = 0; i < s.length; i += max) stuecke.push(s.slice(i, i + max));
  const gesamt = stuecke.length;
  return stuecke.map((teil, idx) => ({
    gruppe: gid, index: idx + 1, gesamt,
    nutzlast: teil,
    rahmen: 'VDQR|' + gid + '|' + (idx + 1) + '/' + gesamt + '|' + teil,
  }));
}
// Parst einen Rahmen-String „VDQR|gid|i/n|nutzlast" (nutzlast darf selbst „|" enthalten).
function _qrRahmenParsen(rahmen) {
  const s = String(rahmen == null ? '' : rahmen);
  if (!s.startsWith('VDQR|')) return null;
  const p1 = s.indexOf('|');                 // nach „VDQR"
  const p2 = s.indexOf('|', p1 + 1);         // nach gid
  const p3 = s.indexOf('|', p2 + 1);         // nach „i/n"
  if (p1 < 0 || p2 < 0 || p3 < 0) return null;
  const gid = s.slice(p1 + 1, p2);
  const mm = s.slice(p2 + 1, p3).match(/^(\d+)\/(\d+)$/);
  if (!mm) return null;
  return { gruppe: gid, index: +mm[1], gesamt: +mm[2], nutzlast: s.slice(p3 + 1) };
}
// U2-ADR-085 §5: qrTeileZusammensetzen entfernt (Produktentscheidung, 14.07.2026, gegen CCs Empfehlung).
// Kein Produktiv-Aufrufer: EUDIW erzeugt (qrTeilePacken), setzt aber nie zusammen — der
// Empfänger ist eine fremde Wallet mit eigener Implementierung, nie die Lese-App (die hat
// ihre eigene, unabhängige qrTeilAufnehmen). Bei EUDIW-Reaktivierung: neu bauen, mit Begründung.

/* HANDING OVER A SIGNED STATEMENT to an application that keeps it. Whether the button stands there, its texts, its file names and the way under which it
   is recorded come from the row `credential-handover` of format-angaben. The row says `visible: false` as long as no such application takes the
   statement; without the row there is no button either. */
function _handover(name) { return _eigenerWert(formatAngaben('credential-handover'), name); }
function _handoverText(name) { return STRINGS[_eigenerWert(_handover('texts') || {}, name)] || ''; }


// Der öffentliche Schlüssel aus RFC 8037 Anhang A.2 — nur, um zu fragen, ob der Browser Ed25519 kann.
const ED25519_PROBE_JWK = { kty: 'OKP', crv: 'Ed25519', x: '11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo' };
let _ed25519VerfuegbarMerk;
async function ed25519Verfuegbar() {
  if (_ed25519VerfuegbarMerk !== undefined) return _ed25519VerfuegbarMerk;
  try { await crypto.subtle.importKey('jwk', ED25519_PROBE_JWK, { name: 'Ed25519' }, false, ['verify']); _ed25519VerfuegbarMerk = true; }
  catch (e) { _ed25519VerfuegbarMerk = false; }
  return _ed25519VerfuegbarMerk;
}
// JWK-Thumbprint nach RFC 7638 für einen OKP-Schlüssel: die Pflichtfelder in lexikographischer Folge, SHA-256, base64url.
async function jwkThumbprintOkp(jwk) {
  const kanon = JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x });
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kanon));
  return _jwsB64uFromBytes(new Uint8Array(buf));
}
// Der öffentliche Schlüssel zum Seed, aus der eingebetteten noble-ed25519 (fa14496, Skriptblock noble_ed25519_VivodepotInline,
// Fremdcode-Register). Die EINZIGE Stelle, die die Bibliothek in die Ableitung reicht (tools/krypto-aufrufer-grundlinie.json).
// Fehlt die Bibliothek, gibt es keinen Schlüssel — kein Rückfall auf einen extrahierbaren Import.
async function _ed25519OeffentlichAusSeed(seed) {
  const bibliothek = globalThis.vdNobleEd25519;
  if (!bibliothek || typeof bibliothek.getPublicKey !== 'function') throw new Error('halter-signatur-bibliothek-fehlt');
  return bibliothek.getPublicKey(seed);
}
// Der Signaturschlüssel der offenen Sitzung, oder null, wenn der Browser kein Ed25519 kann. Er wird bei jedem Aufruf neu
// abgeleitet (jede signierte Ausgabe), lokal im Browser; signiert wird mit dem nicht extrahierbaren WebCrypto-Schlüssel.
/* Ohne Ausgabeweg seit dem Nachtrag U2-ADR-457 vom 02.11.2026; bleibt bis zum Rückbau der Ableitung in der Krypto-Hülle, für
   Proben mit älteren Ausgaben. tests/holder-schluessel-unverknuepfbar.test.js verlangt, dass ihn kein Weg im Kern ruft. */
async function _halterSignaturHolen() {
  if (!(await ed25519Verfuegbar())) return null;
  return VdCrypto.halterSignatur(aktuelleDepotSalt, aktuelleDepotUUID, _ed25519OeffentlichAusSeed);
}



// Dateiname der Übergabe (analog exportDateiname): nur die Basis. Ohne Vornamen (29.09.2026, DATEINAME-PERSON wieder
// geöffnet): ein Dateiname liegt außerhalb jeder Verschlüsselung — bis hierher hing der Vorname an, als einziger Weg nach v815.
/* A fixed part of a file name from the settings of a format: letters, digits, - and _ only, never a detail of the person.
   With `kind` the setting holds one part for each kind of file, such as the endings. */
function _fileNamePart(format, name, kind) {
  const value = _eigenerWert(formatAngaben(format), name), part = String((kind ? _eigenerWert(value || {}, kind) : value) || '');
  return /^[A-Za-z0-9_-]*$/.test(part) ? part : '';
}
function _fileNameWithEnding(basis, endung) {
  return basis + '.' + endung;
}

// Findet die EUDI-fähige (SD-JWT-VC-)Registry-Definition eines Bereichs; null, wenn keine.
function handoverFormat(sektorId) {
  return formatListe('export').find((f) => f[_handover('marker')] === true && f.sektor === sektorId) || null;
}

// Auslöser: „An EUDI-Wallet übergeben". Läuft — wie die übrigen Export-Wege — zuerst durch die
// Transparenz-Übersicht (sensible Felder zurückgehalten, Opt-in), dann erzeugen + anzeigen.
function flowHandover(sektorId, vorab) {
  const def = handoverFormat(sektorId);
  if (!def) { if (ui && ui.toast) ui.toast(STRINGS.modulFolgt, 'info'); return; }
  flowExportUebersicht({
    vorab,
    sektorId,
    titel: _handoverText('titel') + ' — ' + def.label,
    aufFortfahren: (o) => _handoverOutput(sektorId, o),
  });
}

// Erzeugt die SD-JWT-VC-Serialisierung und zeigt: ehrliche Vorläufig-Warnung, QR (mehrteilig,
// gegatet) und Download-Knöpfe (Datei + optionaler Vorschau-Wrapper).
async function _handoverOutput(sektorId, optionen) {
  const def = handoverFormat(sektorId);
  const dateibasis = def ? _exportDateinameBasis(def) : '';   // das Wort aus dem Sprachmodul, ohne Personenfeld
  if (!def) return;
  const ausgabeWeg = _handover('way'), vb = await vereinbarungFreigabeHolen(ausgabeWeg);   // MyTerms Teil D; derselbe Weg für „Herausgegeben“
  if (vb === false) return;
  let vc;
  try { vc = def.baue(optionen || {}); } catch (e) { vc = null; }
  if (!vc || !vc.claims || !Object.keys(vc.claims).length) {
    if (ui && ui.toast) ui.toast(_handoverText('leer'), 'info'); return;
  }
  let res;
  try { res = await _calledFormat('signedClaims', 'serialize')(vc); }
  catch (e) { if (ui && ui.toast) ui.toast(_handoverText('fehler'), 'fehler'); return; }

  // QR-Teile (mehrteilig, vorhandene Logik). Das Zeichnen ist auf window.qrcode gegatet.
  const teile = qrTeilePacken(res.serialisierung);
  const hatLib = (typeof window !== 'undefined' && typeof window.qrcode === 'function');
  // Herausgegeben (25.10.2026): der QR im Fenster ist schon eine Weitergabe, eine Datei aus den Knöpfen auch. Gefragt wird
  // EINMAL beim Schließen — nicht nach jeder Datei, sonst deckte die Nachfrage das Fenster mit dem QR zu.
  let hinaus = null;
  let qrHTML = '';
  if (hatLib) {
    qrHTML = qrTeileBilderHTML(teile, _handoverText('qrHinweis'));
    hinaus = _weitergabeHinausWenn(vb, 'gezeigt');
  } else {
    qrHTML = textElement('p', 'class="einst-hint"', _handoverText('qrFehlt'));
  }

  const koerper =
    '<div class="' + escapeAttr(_handover('noteClass') || '') + '" role="note">' +
      '<p><strong>' + escapeHTML(_handoverText('warnung')) + '</strong></p>' +
      textElement('p', 'class="einst-hint"', _handoverText('hinweisSelbst')) +
      (res.signiert ? '' : '<p class="einst-hint">' + escapeHTML(_handoverText('nichtSigniert')) + '</p>') +
    '</div>' +
    '<div class="herausgeben-chooser">' +
      '<button type="button" class="btn btn-sek" data-handover-file="1">' +
        svgIcon(ICONS.fileDown) + ' ' + escapeHTML(_handoverText('dateiKnopf')) + '</button>' +
      '<button type="button" class="btn btn-sek" data-handover-request="1">' +
        svgIcon(ICONS.fileText) + ' ' + escapeHTML(_handoverText('wrapperKnopf')) + '</button>' +
    '</div>' +
    qrHTML;

  ui.modal({
    titel: _handoverText('titel') + ' — ' + def.label,
    koerperHTML: koerper,
    primaerLabel: STRINGS.btnSchliessen, ohneAbbrechen: true, beimSchliessen: 'primaer',
    onPrimaer: (s) => { s(); _nachWeitergabeNachfragen(ausgabeWeg, hinaus, vb, { umfang: def.label }); },
  });

  // Download-Knöpfe verdrahten (im headless Harness no-op). Datei = reine SD-JWT-VC-
  // Serialisierung; Wrapper = Vorschau-Entwurf als JSON.
  const box = (typeof document !== 'undefined') ? document.getElementById('modal-inhalt') : null;
  if (box && box.querySelector) {
    const bDatei = box.querySelector('[data-handover-file]');
    if (bDatei) bDatei.onclick = () => {
      // Unsigniert ist es kein SD-JWT: dann eigener MIME-Typ und eigene Endung (U2-ADR-457).
      const mime = _calledFormat('signedClaims', 'mime')(res.signiert);
      const blob = new Blob([res.serialisierung], { type: mime });
      // „White Label bis ins PDF" (10.09.2026): derselbe Präfix-Tausch wie in exportDateiname().
      dateiAusgeben(blob, _fileNameWithEnding(dateibasis + '_' + _fileNamePart('credential-handover', 'fileWord'), _fileNamePart('credential-handover', 'endings', res.signiert ? 'signed' : 'unsigned')), mime).then((weg) => {
        if (weg !== 'abgebrochen' && weg !== 'vorschau') { hinaus = _weitergabeHinausWenn(vb, weg); if (ui && ui.toast) ui.toast(_handoverText('dateiFertig'), 'ok'); }
      });
    };
    const bWrap = box.querySelector('[data-handover-request]');
    if (bWrap) bWrap.onclick = () => {
      const wrapper = _calledFormat('signedClaims', 'presentation')(res.serialisierung, res.jwtPayload.vct);
      const blob = new Blob([JSON.stringify(wrapper, null, 2)], { type: 'application/json' });
      dateiAusgeben(blob, _fileNameWithEnding(dateibasis + '_' + _fileNamePart('credential-handover', 'fileWord') + '_' + _dateinameWort('dateinameAbruf'), 'json'), 'application/json').then((weg) => {
        if (weg !== 'abgebrochen' && weg !== 'vorschau') { hinaus = _weitergabeHinausWenn(vb, weg); if (ui && ui.toast) ui.toast(_handoverText('wrapperFertig'), 'ok'); }
      });
    };
  }
}

// Zentrale Tür (Hauptnavigation) — BEREICH-NEUTRAL (U2-ADR-057, Spiegel zu U2-ADR-056/flowEinlesenZentral).
// Fragt „Woraus herausgeben?", statt fix aus Gesundheit zu geben. Angeboten werden die Bereiche, die
// DATEN tragen — Herausgeben ist datenlage-adaptiv: ein leerer Bereich hat nichts herzugeben. Jede Wahl
// öffnet den bestehenden Bereichs-Chooser (flowHerausgeben: PDF / maschinenlesbar / Word / QR).
/* ══ DAS FREIE ZUSAMMENSTELLEN (Kette, Auftrag 4, Zug 2 — 20.08.2026) ══════════════════════
   Ein Bildschirm aus vier Dingen: Suchfeld, Treffer, aufgenommene Liste, Knopf.

   GESUCHT WIRD ÜBER DIE BESCHRIFTUNG, nicht über die Kennung — niemand tippt `nummer.kv`.

   ANGEBOTEN WIRD ALLES, ausgefüllte Felder zuerst. Ein leeres Feld wird NICHT versteckt,
   sondern als leer gekennzeichnet und steht hinter den ausgefüllten. Der Grund steht im
   Auftrag und ist kein Geschmack: Wer für einen Anlass zusammenstellt, merkt GENAU DORT, dass
   eine Angabe fehlt. Ein Bildschirm, der leere Felder verschweigt, macht aus einem behebbaren
   Mangel eine unsichtbare Lücke — der Mensch gibt heraus und weiß nicht, dass drei Angaben
   fehlen.

   WER NICHT SUCHEN KANN, MUSS BLÄTTERN KÖNNEN: ohne Sucheingabe steht die volle Liste da,
   nach Bereichen geordnet. Ein Suchfeld ist für zitternde Hände und schlechte Augen kein
   selbstverständliches Bedienelement. */
let _zusammenstellungAuswahl = [];     // Kennungen, Reihenfolge = Aufnahme-Reihenfolge
let _zusammenstellungName = '';
let _zusammenstellungSuche = '';
let _zusammenstellungGruppeOffen = null;   // Bereich der einen offenen Gruppe im Angebot, oder null

// Vergleichsform für die Suche: Kleinschreibung, Umlaute aufgelöst — „Größe" findet „groesse"
// und umgekehrt. Ohne das scheitert die Suche an genau den Wörtern, die deutsch sind.
function _suchForm(s) {
  return umschriftKlein(s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}
/* Alle Felder des Katalogs als Treffer-Liste. Rein/testbar. `gefuellt` entscheidet die
   Reihenfolge (ausgefüllte zuerst), NICHT die Sichtbarkeit. */
function zusammenstellenTreffer(suchtext, opt) {
  const q = _suchForm(suchtext).trim();
  const raus = [];
  for (const s of bereicheAlle()) {   // A389: die Suche im Zusammenstellen findet Felder angedockter Bereiche
    const sektorDaten = (data && data.sektoren && data.sektoren[s.id]) || {};
    for (const sek of (s.sektionen || [])) {
      for (const f of (sek.felder || [])) {
        const label = f.label;
        if (q && _suchForm(label).indexOf(q) < 0 && _suchForm(s.label).indexOf(q) < 0) continue;
        const kennung = kennungAusSelektor(s.id, f.id);
        if (!kennung) continue;
        const roh = feldRohwert(s.id, f.id, sektorDaten);
        const gefuellt = feldEingetragen(f, roh);
        // Was das Produkt nicht anbietet (U2-ADR-421 §8), steht ohne Wert auch hier nicht zum Füllen da; mit Wert bleibt es wählbar.
        if (!gefuellt && feldNichtAngeboten(f)) continue;
        raus.push({ kennung, bereich: s.id, bereichLabel: s.label, feld: f.id, label,
          gefuellt, typ: f.typ || 'text',
          wert: gefuellt ? _wertTextMenschlich(f, roh, { sektorId: s.id, inklSensibel: !!(opt && opt.sensibel), feldFreigabe: feldFreigabeTraegtUnterfelder(f, s.id) }) : '' });
      }
    }
  }
  /* D1: angedockte Modul-Felder stehen mit im Angebot — sonst wäre ein Feld, das eine
     Institution mitgebracht hat, für die Bürgerin nicht herausgebbar. Sie kommen NACH dem
     Katalog, damit die gewohnte Reihenfolge bleibt. */
  const angedockt = (data && Array.isArray(data.feldDefinitionen)) ? data.feldDefinitionen : [];
  for (const def of angedockt) {
    if (!def || !def.sektorId || !def.feldId) continue;
    const s2 = SEKTOR_BY_ID[def.sektorId];
    if (!s2) continue;
    if (feldDefFuer(def.sektorId, def.feldId)) continue;             // kein fremdes Feld, sondern ein Katalog-Feld
    const label2 = def.label;
    if (q && _suchForm(label2).indexOf(q) < 0 && _suchForm(s2.label).indexOf(q) < 0) continue;
    const kennung2 = kennungAusSelektor(def.sektorId, def.feldId);
    if (!kennung2) continue;
    const fdef2 = _templateDefAlsFeld(def);
    const roh2 = ((data && data.sektoren && data.sektoren[def.sektorId]) || {})[def.feldId];
    const gefuellt2 = feldEingetragen(fdef2, roh2);
    raus.push({ kennung: kennung2, bereich: def.sektorId, bereichLabel: s2.label, feld: def.feldId,
      label: label2, gefuellt: gefuellt2, typ: def.typ || 'text', angedockt: true,
      wert: gefuellt2 ? _wertTextMenschlich(fdef2, roh2, { sektorId: def.sektorId }) : '' });
  }
  // Ausgefüllte zuerst, sonst Katalog-Reihenfolge — eine stabile Ordnung, keine wechselnde.
  return raus.map((e, i) => ({ e, i })).sort((a, b) =>
    (a.e.gefuellt === b.e.gefuellt) ? (a.i - b.i) : (a.e.gefuellt ? -1 : 1)).map(x => x.e);
}
// Die aufgenommene Liste (rein/testbar), in Aufnahme-Reihenfolge.
function zusammenstellungAuswahl() { return _zusammenstellungAuswahl.slice(); }
function zusammenstellungAufnehmen(kennung) {
  if (!kennungPruefen(kennung).ok) return false;
  if (_zusammenstellungAuswahl.indexOf(kennung) >= 0) return false;
  _zusammenstellungAuswahl.push(kennung);
  return true;
}
function zusammenstellungEntfernen(kennung) {
  const i = _zusammenstellungAuswahl.indexOf(kennung);
  if (i < 0) return false;
  _zusammenstellungAuswahl.splice(i, 1);
  return true;
}
function zusammenstellungZuruecksetzen() { _zusammenstellungAuswahl = []; _zusammenstellungName = ''; _zusammenstellungSuche = ''; _zusammenstellungGruppeOffen = null; }

/* AN ORT UND STELLE FÜLLEN — derselbe Mechanismus, den Auftrag 7 („was fehlt, wird
   nachgetragen") braucht, EINMAL gebaut. Er schreibt über den normalen Weg (`sektorFeldSetzen`),
   also mit Urheberschafts-Stempel und Typ-Wächter, und LÄSST DIE AUFGENOMMENE LISTE STEHEN:
   ein Bildschirm, der zum Füllen zwingt abzubrechen, führt dazu, dass abgebrochen wird. */
/* Befund ANFRAGE-NACHTRAGEN-CODELISTE (HOCH, 19.10.2026): bis hierher ging der rohe Text eines Textfelds an
   `sektorFeldSetzen`. Dessen Typ-Wächter warfen bei Code-Liste, Verweis und Liste (eine Klinik fragt nach Allergien,
   „Penicillin“ ließ sich nicht nachtragen), und Mehrfach-Verweis, Mehrfachauswahl, Auswahl und Listen-Unterfeld landeten mit
   ok:true in einer Form, die kein Leser als eingetragen las. Jetzt legt der Weg den Wert in der FORM DES FELDTYPS ab, wie
   der Assistent: Text über `_wertAusText` (Chip über `chipAusEingabe`, {override}, Label → Wert), Werte aus dem Editor
   (`_feldWertAusEditor`) wie sie sind, Prüfung über `feldValidieren`, Listen über die listenEintrag-Wege.
   Zwei Formen nimmt er NICHT aus Text: ein Kästchen (nur ein Wahrheitswert) und eine ganze Liste (nur Einträge aus dem
   Listen-Editor) — dort gibt es keine eindeutige Lesart eines Satzes. Probe: tests/anfrage-nachtragen-feldtyp.test.js. */
function _nachtragWertInForm(def, wert) {
  if (!def) return (typeof wert === 'string') ? wert.trim() : wert;
  if (def.typ === 'liste') {
    const eintraege = Array.isArray(wert) ? wert : [wert];
    return eintraege.every(e => e && typeof e === 'object' && !Array.isArray(e)) ? eintraege : undefined;
  }
  if (def.typ === 'checkbox') return (typeof wert === 'boolean') ? wert : undefined;
  if (typeof wert === 'string') return _wertAusText(def, wert);
  if (def.typ === 'mehrfachauswahl' && wert != null && !Array.isArray(wert)) return [wert];
  return wert;
}
/* Ein Listen-Unterfeld aus einer Anfrage (`<bereich>.<liste>[<typ>].<unterfeld>`): DIE Zeile des Typs, wie
   `wizardListenZeileSetzen` — angelegt, wenn es keine gibt, aktualisiert, wenn es genau eine gibt. Gibt es mehrere (ein Typ,
   der mehrfach vorkommen darf, etwa zwei Vorsorgevollmachten), ist „die Zeile“ nicht bestimmt: dann wird nichts geraten. */
function _nachtragListenZeilen(sektorId, lsel) {
  const liste = ((data && data.sektoren && data.sektoren[sektorId]) || {})[lsel.listeId];
  const treffer = [];
  (Array.isArray(liste) ? liste : []).forEach((r, i) => { if (r && instrumentTypeOf(r) === lsel.typWert) treffer.push(i); });
  return treffer;
}
function _nachtragListenZeileSetzen(sektorId, lsel, wert) {
  const treffer = _nachtragListenZeilen(sektorId, lsel);
  if (treffer.length > 1) return { ok: false, grund: 'mehrdeutig' };
  const liste = _listeOder(sektorId, lsel.listeId);
  if (!treffer.length) {
    listenEintragHinzufuegen(sektorId, lsel.listeId, newInstrumentRow(lsel.typWert, { [lsel.unterfeldId]: wert }));
  } else {
    listenEintragAktualisieren(sektorId, lsel.listeId, treffer[0], Object.assign({}, liste[treffer[0]], { [lsel.unterfeldId]: wert }));
  }
  return { ok: true };
}
function zusammenstellungFeldFuellen(kennung, wert, fromEditor) {   // `fromEditor` as in wizardSchrittSetzen
  const p = kennungPruefen(kennung);
  if (!p.ok) return { ok: false, grund: p.grund };
  const sel = kennungZuSelektor(kennung);
  // Das Bearbeitungstor VOR der Formprüfung: im nur lesenden Fach heißt die Antwort „fach-nur-lesen“, nicht „form“ (S7).
  try { _bearbeitenErlaubtPruefen(); }
  catch (e) { return { ok: false, grund: 'schreiben', meldung: String(e && e.message || e) }; }
  const def = kennungFeldDef(kennung);
  const inForm = _nachtragWertInForm(def, wert), norm = fromEditor ? inForm : _numberAsStored(def, inForm);
  if (norm === undefined) return { ok: false, grund: 'form' };
  if (def && !feldEingetragen(def, norm)) return { ok: false, grund: 'leer' };
  if (def) { const pr = feldValidieren(def, norm); if (!pr.ok) return { ok: false, grund: pr.grund }; }
  try {
    const lsel = _listenSelektorZerlegen(sel.feldId);
    if (lsel) {
      const r = _nachtragListenZeileSetzen(sel.sektorId, lsel, norm);
      if (!r.ok) return r;
    } else if (def && def.typ === 'liste') {
      for (const e of norm) {
        const pr = _listenEintragPruefen(sel.sektorId, sel.feldId, def, e, -1);
        if (!pr.ok) return { ok: false, grund: pr.grund };
      }
      for (const e of norm) listenEintragHinzufuegen(sel.sektorId, sel.feldId, e);
    } else {
      sektorFeldSetzen(sel.sektorId, sel.feldId, norm);
    }
  }
  catch (e) { return { ok: false, grund: 'schreiben', meldung: String(e && e.message || e) }; }
  return { ok: true, kennung, bereich: sel.sektorId, feld: sel.feldId };
}

/* Behalten (Schema 67, Auftrag 2 Zug 4): Name, Kennungen, Zeitpunkt. Nicht mehr. */
function zusammenstellungSpeichern(name, kennungen) {
  if (!data) throw _keinDepotFehler();
  const n = String(name == null ? '' : name).trim();
  if (!n) return { ok: false, grund: 'name' };
  const liste = (Array.isArray(kennungen) ? kennungen : []).filter(k => kennungPruefen(k).ok);
  if (!liste.length) return { ok: false, grund: 'leer' };
  if (!Array.isArray(data.zusammenstellungen)) data.zusammenstellungen = [];
  const vorhanden = data.zusammenstellungen.find(z => z && z.name === n);
  const eintrag = vorhanden || { id: uuidV4(), name: n, kennungen: [], erstelltAm: new Date().toISOString() };
  eintrag.kennungen = liste.slice();
  if (!vorhanden) data.zusammenstellungen.push(eintrag);
  markiereUngespeichert(1);
  return { ok: true, eintrag };
}
