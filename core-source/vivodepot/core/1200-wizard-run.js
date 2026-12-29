
// Einstieg: startet einen Wizard am ersten Schritt. Braucht offenes Depot + Bearbeitbarkeit.
function wizardLauf(wizardId) {
  const def = WIZARD_BY_ID[wizardId];
  if (!def || !_wizardZielImProdukt(def)) { ui.toast(STRINGS.modulFolgt, 'info'); return false; }   // unbekannte/ungebaute id oder Ziel fehlt im Produkt
  if (!data) return false;
  // Setup-first (Erstnutzer): in der passwortlosen Vorschau führt ein Wizard-Start nicht ins Leere
  // (kein Akteur → Stempel würfe), sondern zum Einrichten (Name + Passwort). Danach kann geführt werden.
  if (imVorschau()) { flowDepotAnlegen(); return false; }
  if (!Modus.darfBearbeiten()) { ui.toast(_quickText('readOnlyHint'), 'info'); return false; }
  bearbeitungSpeichern();          // offene Sektor-Edits zuerst sichern
  // Bug 1 (iOS-Test 05.07., robust): Rückkehr-Kontext JETZT festhalten — solange die aktuelle Sicht
  // noch die Startsicht ist (Sektor ODER Situationsblatt/Anlass). Beim Abbrechen wird genau hierher
  // zurückgekehrt, statt aktiverSektorId erst beim Abbrechen zu lesen (der kann sich über den Lauf
  // ändern; vom Anlass-Weg ist er ohnehin nicht der Ausgangsbereich).
  wizardRueckkehr = { ansicht: aktiveAnsicht, sektorId: aktiverSektorId, situationId: aktiveSituationId };
  aktiverWizardId = wizardId;
  wizardSchrittIndex = 0;
  wizardFehlerGrund = null;
  wizardZeilenFehler = {};
  wizardZeilenEingabe = {};
  aktiveAnsicht = 'wizard';
  renderSidebar();
  renderContent();
  return true;
}

function wizardWeiter() {
  chipEingabenUebernehmen(document.getElementById('content'));   // offener Chip-Text zählt: erst übernehmen, dann lesen
  const r = wizardSchrittSpeichern();
  if (r && r.ok === false) { wizardFehlerGrund = r.grund; renderContent(); return; }  // blockt am Schritt
  wizardFehlerGrund = null;
  const def = wizardDefAktiv(); if (!def) return;
  // U2-ADR-102: zum nächsten SICHTBAREN Schritt, nicht zum nächsten in der Reihe. Die
  // Sichtbarkeit wird HIER neu gelesen, nach dem Speichern des eben beantworteten Schritts —
  // wer gerade „untersagt" gewählt hat, überspringt die Bedingungen sofort.
  const naechster = wizardSichtbareIndizes(def).find(i => i > wizardSchrittIndex);
  if (naechster !== undefined) {
    wizardSchrittIndex = naechster;
    renderContent();
  } else {
    wizardAbschluss();
  }
}

function wizardZurueck() {
  wizardSchrittSpeichern();         // auch beim Zurück sichern (pausieren-Zusage)
  wizardFehlerGrund = null;
  const def = wizardDefAktiv(); if (!def) return;
  // BEIDE Richtungen, sonst landete „Zurück" in einem übersprungenen Schritt: der Bürger
  // stünde vor einer Frage, die er nie gestellt bekommen hat, und deren Hilfetext ihm sagt,
  // dass sie nicht gilt.
  const sichtbar = wizardSichtbareIndizes(def);
  let vorher;
  for (const i of sichtbar) if (i < wizardSchrittIndex) vorher = i;
  if (vorher !== undefined) { wizardSchrittIndex = vorher; renderContent(); }
}

// Abbrechen = Pause + Ausstieg: aktuellen Schritt sichern, Wizard schließen, zum Zuhause.
function wizardAbbrechen() {
  wizardSchrittSpeichern();
  /* Reihenfolge wie in wizardAbschluss und aus denselben zwei Gründen tragend (s. dortigen Kommentar):
     erst sichern, dann `aktiverWizardId` löschen (macht die Delegation unten zum No-op — hier wurde
     eine Zeile vorher gesichert), `aktiveAnsicht` aber bis in oeffneSektor hinein auf 'wizard' lassen
     (das ist der 1b-Guard). Test 09 sichert den Abschluss-Zweig ab. */
  aktiverWizardId = null;
  wizardSchrittIndex = 0;
  wizardFehlerGrund = null;
  wizardZeilenFehler = {};
  wizardZeilenEingabe = {};
  // Bug 1 (iOS-Test 05.07., robust): zurück GENAU dorthin, wo der Wizard gestartet wurde — der
  // Kontext wurde beim Start (wizardLauf) gesnapshottet. Situationsblatt/Anlass, falls von dort
  // gestartet; sonst der Ausgangs-Sektor. Fallback: aktiverSektorId bzw. Zuhause. Früher führte
  // geheZuZuhause auf die Welcome-Page (renderWelcome = „aus der App heraus"), was Nutzer aus dem
  // Kontext riss.
  const r = wizardRueckkehr; wizardRueckkehr = null;
  if (r && r.ansicht === 'situation' && r.situationId && SITUATION_BY_ID[r.situationId]) oeffneSituation(r.situationId);
  else if (r && r.sektorId && SEKTOR_BY_ID[r.sektorId]) oeffneSektor(r.sektorId);
  else if (aktiverSektorId && SEKTOR_BY_ID[aktiverSektorId]) oeffneSektor(aktiverSektorId);
  else geheZuZuhause();
}

/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-014 · Stufe 2, Einheit 4 — Wizards registrieren beim Abschluss einen
   Dokument-Datensatz (Konsequenz 4). GENAU VIER Wizards entsprechen 1:1 einem
   Standard-Dokument (cc-wizard-dokument-zuordnung-antwort, Frage 2; bwwiz ergänzt
   per U2-ADR-033 — die beschlossene Basis-Vorlage erzeugte vorher keinen Eintrag):
     vvwiz  → enduring-power-of-attorney    (gueltigAb leer — kein Datumsschritt)
     pvwiz  → living-will  (gueltigAb leer)
     bwwiz  → custodianship-declaration (gueltigAb leer — kein Datumsschritt)
     erbwiz → testament            (gueltigAb aus testament_datum, falls gesetzt)
   Alle anderen Wizards (gebwiz/srwiz/anamwiz/pflwiz/heirwiz/umzwiz)
   registrieren NICHTS — die ID fehlt schlicht in der Map.
   Der Datensatz nutzt die Standard-Doku-Definition (Default-Name, Rhythmus,
   Feld-Vorverknüpfung) via dokumentAusStandard → istStandard:true, quelle:'standard'.
   KEIN neuer Enum-Wert: ein wizard-instanziiertes Standard-Dokument IST ein
   Standard-Dokument (quelle 'standard' deckt das ab — die Herkunft „über welchen
   Eingang instanziiert" ist keine fachliche Quell-Kategorie). Dedup BY TYP über
   alle Herkünfte (dokumentFuerTyp) → idempotent, kein zweiter bei erneutem Lauf
   oder vorhandenem migration/panel-Datensatz. Verwaiste Verweise/fehlende Felder
   brechen die Registrierung nicht (ADR-014 Konsequenz 8). ════════════════════ */
// Die Zuordnung Assistent → Instrument-Typ und Bereich steht im Inhalts-Modul `vorsorge-ablauf` (assistenten).
// U2-ADR-100: vvwiz/bwwiz/erbwiz entfernt — ein Instrument entsteht durch den Listen-Eintrag selbst, nicht durch einen Wizard.
// Die KI-Verfügung ist seit U2-ADR-096 ein Standard-Dokument in vorsorge, kiwiz kann also registrieren (Produktentscheidung 22.07.).
const WIZARD_DOKUMENT_MAP = _VORSORGE_ABLAUF.assistenten || Object.freeze({});

// Liest das gueltigAb für einen dokument-erzeugenden Wizard. Frueher kam es aus dem Flachfeld
// `testament_datum`; das ist mit U2-ADR-096 entfallen. Jetzt: das `datum` der NEUESTEN Zeile des
// zugehoerigen Typs — der Selektor liefert es, keine eigene Regel noetig. Beide verbleibenden
// Wizards (pvwiz, kiwiz) stehen an Typen mit Form „neueste"; der mehrdeutige Fall tritt nicht auf.
// UNDATIERT → leer. Kein Ersatzdatum, kein Ausweichen auf die Anlagereihenfolge: ein Dokument mit
// erfundenem Gueltigkeitsdatum ist schlechter als eines ohne. Defensiv, wirft nie.
function _wizardDokumentGueltigAb(wizardId) {
  try {
    const e = _eigenerWert(WIZARD_DOKUMENT_MAP, wizardId);
    if (!e) return null;
    const roh = listenUnterfeldRoh(e.sektorId, _VORSORGE_ORTE.liste, e.typ, _VORSORGE_ORTE.standFeld)[0];
    if (roh && _erParseIso(roh) != null) return String(roh).slice(0, 10);
  } catch (err) { /* defensiv: fehlendes Feld darf nicht werfen */ }
  return null;
}

// Registriert beim Wizard-Abschluss GENAU EINEN Standard-Dokument-Datensatz für die
// drei dokument-erzeugenden Wizards. Idempotent + Dedup-by-typ: existiert bereits ein
// Datensatz dieses typ (egal welche Herkunft), wird KEIN zweiter angelegt — bei erbwiz
// darf ein leeres gueltigAb defensiv aus testament_datum nachgezogen werden. Darf nie
// werfen (am Abschluss still). Gibt den (neuen oder bestehenden) Datensatz zurück / null.
/* Der KERN der Standard-Dokument-Registrierung, keyed by TYP (nicht Wizard). Idempotent +
   Dedup-by-typ: existiert bereits ein Datensatz dieses typ (egal welche Herkunft), kein zweiter;
   ein vorhandener ohne gueltigAb bekommt es defensiv nachgezogen. Fehlt die Standard-Def → still
   nichts. Darf nie werfen. ZWEI Aufrufer, EINE Regel: der Wizard-Abschluss (über die Wizard-Map)
   und — seit C7/U2-ADR-118, Weg 3 — das Eintragen eines Instruments mit Datum (über den
   Instrument-typ). Keine zweite Regel, dieselbe Registrierung. */
function _dokumentTypRegistrieren(typ, sektorId, gueltigAb, jetzt) {
  try {
    const vorhanden = dokumentFuerTyp(typ);               // Dedup BY TYP, alle Herkünfte
    if (vorhanden) {
      if (gueltigAb && !vorhanden.gueltigAb) dokumentSetzen(vorhanden.id, 'gueltigAb', gueltigAb);
      return vorhanden;                                    // Idempotent: kein zweiter Datensatz
    }
    const doc = dokumentAusStandard(typ, sektorId, jetzt); // Default-Name/Rhythmus/Feld
    if (!doc) return null;                                  // Standard-Def fehlt → still nichts
    if (gueltigAb) dokumentSetzen(doc.id, 'gueltigAb', gueltigAb);
    return doc;
  } catch (e) { return null; }                             // Registrierung bricht nie einen Abschluss
}
function wizardDokumentRegistrieren(wizardId, jetzt) {
  const map = _eigenerWert(WIZARD_DOKUMENT_MAP, wizardId);
  if (!map) return null;                                  // nur pvwiz/kiwiz (WIZARD_DOKUMENT_MAP)
  return _dokumentTypRegistrieren(map.typ, map.sektorId, _wizardDokumentGueltigAb(wizardId), jetzt);
}
/* C7/U2-ADR-118, Weg 3 — das Eintragen einer `vorsorge_instrumente`-Zeile mit Datum registriert das
   zugehörige Standard-Dokument über DIESELBE Registrierung wie der Wizard-Abschluss. Ohne Typ oder
   ohne (plausibles) Datum entsteht NICHTS; ein Instrument-Typ ohne Standard-Definition (z. B.
   `guardian-nomination` bis B19) ergibt still ebenfalls nichts. Idempotent, Dedup-by-typ. */
function instrumentDokumentNachtragen(eintrag, jetzt) {
  // Welches Feld den Stand trägt, nennt das Modul `vorsorge-ablauf` (orte.standFeld).
  if (!eintrag || !instrumentTypeOf(eintrag)) return null;
  const datum = _eigenerWert(eintrag, _VORSORGE_ORTE.standFeld);
  if (!datum || _erParseIso(datum) == null) return null;
  return _dokumentTypRegistrieren(instrumentTypeOf(eintrag), _VORSORGE_ORTE.bereich, String(datum).slice(0, 10), jetzt || new Date());
}

/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-014 · Stufe 2 — ERKENNUNG bestehender Standard-Dokumente.
   Häufiger Fall: jemand HAT z. B. eine Vorsorgevollmacht (Bereichs-Feld
   vollmacht_vorhanden = 'ja'), aber es gibt KEINEN Dokument-Datensatz → das
   Dokument taucht im Prüfblatt nicht auf. Vivodepot erkennt das aus EINEM sauberen
   Leitfeld pro Typ und SCHLÄGT VOR (nie Auto-Anlegen). Die Freigabe: NUR vier
   Typen mit sauberem Leitfeld; bankvollmacht (single-select, unzuverlässig) und
   vivodepot (Sonderfall „immer vorhanden") sind NICHT dabei; gesundheitsvollmacht
   wurde in E4 aus den Standard-Listen gestrichen.
   Dedup BY TYP über ALLE Herkünfte (dokumentTypExistiert) — existiert irgendein
   Datensatz dieses typ (auch 'erkannt-abgelehnt'), kommt KEIN Vorschlag mehr.
   Defensiv (Konsequenz 8): fehlendes Leitfeld/Feld → kein Vorschlag, wirft nie.
   ════════════════════════════════════════════════════════════════════════ */
/* Je Dokumenttyp ein SAUBERES Leitfeld: ein Wert, der ohne Auslegung sagt, dass es das Dokument gibt (Zeile vorhanden, „gültig bis“).
   Fünf mehrwertige Ausweis-Typen tragen bewusst keines (U2-ADR-161): die Erkennung kennt einen Datensatz je Typ, nicht je Eintrag.
   Die Tabelle steht im Inhalts-Modul `erkennung-leitfelder`. */
const ERKENNUNG_LEITFELDER = inhaltAusModul('erkennung-leitfelder', 'objekt');

// Liest einen Bereichs-Feldwert read-only + defensiv (verwaister/fehlender Verweis → null,
// wirft nie). data.sektoren[sektorId] hält die Werte direkt nach feldId (vgl. dokumentFelder).
function _erkennungFeldWert(sektorId, feldId) {
  try {
    // U2-ADR-096: Leitfelder duerfen auf die Instrument-Zeile zeigen. Zwei Formen:
    //   instrument:<typ>                        → Existenz ('ja', wenn eine Zeile da ist)
    //   liste:<listeId>:<typ>:<unterfeldId>     → Unterfeld der gewaehlten Zeile
    // Die Gates, an denen diese Leitfelder frueher hingen, sind mit dem Umbau entfallen.
    if (typeof feldId === 'string' && feldId.startsWith(INSTRUMENT_ZEILE_PRAEFIX)) {
      return _instrumentVorhanden(feldId.slice(INSTRUMENT_ZEILE_PRAEFIX.length)) ? 'ja' : null;
    }
    const sel = _listenSelektorZerlegen(feldId);
    if (sel) {
      const w = listenUnterfeldRoh(sektorId, sel.listeId, sel.typWert, sel.unterfeldId)[0];
      return (w == null || w === '') ? null : w;
    }
    // M1 Zug 5 (18.08.2026): über die EINE Auflösung. `hasOwnProperty` allein reichte nicht mehr —
    // liegt der Wert eines markierten Feldes am Zielort, hat der Bereich den Schlüssel gar nicht,
    // und das Leitfeld der Erkennungstabelle wäre still blind geworden.
    const roh = feldRohwert(sektorId, feldId);
    return (roh == null || roh === '') ? null : roh;
  } catch (e) { return null; }
}

// Berechnet die gueltigAb/ablaufDatum-Vorbelegung beim Annehmen (Tabelle):
// schwerbehindertenausweis → beides aus dem Leitfeld-Datum; testament → gueltigAb aus
// testament_datum, falls gesetzt; sonst nichts. Defensiv (ungültig/fehlend → null).
function _erkennungVorbelegung(def) {
  const out = { gueltigAb: null, ablaufDatum: null };
  try {
    if (def && def.gueltigAbVomLeitfeld) {
      const w = _erkennungFeldWert(def.leitfeld.sektorId, def.leitfeld.feldId);
      const iso = (w && _erParseIso(w) != null) ? String(w).slice(0, 10) : null;
      out.gueltigAb = iso; out.ablaufDatum = iso;
    } else if (def && def.gueltigAbFeld) {
      const w = _erkennungFeldWert(def.gueltigAbFeld.sektorId, def.gueltigAbFeld.feldId);
      const iso = (w && _erParseIso(w) != null) ? String(w).slice(0, 10) : null;
      out.gueltigAb = iso;
    }
  } catch (e) { /* defensiv */ }
  return out;
}

// REIN/testbar: ist für genau diesen typ ein Erkennungs-Vorschlag OFFEN? — Leitfeld-Bedingung
// erfüllt UND noch KEIN Dokument-Datensatz dieses typ (Dedup by typ, alle Herkünfte inkl.
// 'erkannt-abgelehnt'). Unbekannter typ/fehlendes Feld → false, wirft nie.
function erkennungsVorschlagFuer(typ) {
  try {
    const def = _eigenerWert(ERKENNUNG_LEITFELDER, typ);
    if (!def) return false;
    if (dokumentTypExistiert(typ)) return false;        // schon ein Datensatz → kein Vorschlag
    const wert = _erkennungFeldWert(def.leitfeld.sektorId, def.leitfeld.feldId);
    if (wert == null) return false;
    return def.erfuellt(wert) === true;
  } catch (e) { return false; }
}

// REIN/testbar: alle offenen Erkennungs-Vorschläge eines Bereichs (Heimat-sektorId der Typen).
// Liefert die Leitfeld-Definitionen, deren Bedingung erfüllt ist und für die noch kein
// Datensatz existiert. Reihenfolge stabil (Map-Schlüssel-Reihenfolge).
function erkennungsVorschlaege(sektorId) {
  const out = [];
  try {
    for (const typ of Object.keys(ERKENNUNG_LEITFELDER)) {
      const def = _eigenerWert(ERKENNUNG_LEITFELDER, typ);
      if (def.sektorId !== sektorId) continue;
      if (erkennungsVorschlagFuer(typ)) out.push(def);
    }
  } catch (e) { /* defensiv */ }
  return out;
}

// ANNEHMEN: legt einen Datensatz mit quelle:'erkannt', istStandard:true an — bekannte Felder
// vorverknüpft (Standard-Doku-Vorverknüpfung + Leitfeld, dedupliziert), gueltigAb/ablaufDatum
// wie in der Tabelle vorbelegt. Danach führt das Panel ins Eingabe-Feld (Gültig-ab/
// Rhythmus ergänzen). Kein Auto-Anlegen — nur auf Klick. Wirft nie (→ null bei Problem).
function dokumentAusErkennung(typ, jetzt) {
  try {
    const def = _eigenerWert(ERKENNUNG_LEITFELDER, typ);
    if (!def) return null;
    if (dokumentTypExistiert(typ)) return null;         // Dedup by typ — kein zweiter
    const kat = standardDokumenteFuer(def.sektorId).find(s => s && s.typ === typ);
    if (!kat) return null;
    // Felder: Standard-Vorverknüpfung (Eintrag-Bezug wo auflösbar, M3) + Leitfeld (dedup nach sektorId|feldId).
    const felder = _standardDokumentFelderMitZeile(kat.felder, kat.typ);
    const schon = new Set(felder.map(f => f.sektorId + '|' + f.feldId));
    const ls = def.leitfeld.sektorId + '|' + def.leitfeld.feldId;
    if (!schon.has(ls)) felder.push({ sektorId: def.leitfeld.sektorId, feldId: def.leitfeld.feldId });
    const vb = _erkennungVorbelegung(def);
    return dokumentAnlegen({
      typ: kat.typ, name: kat.name, sektorId: def.sektorId,
      pruefIntervallMonate: (parseInt(kat.empfRhythmusMonate, 10) > 0) ? kat.empfRhythmusMonate : undefined,
      felder: felder, istStandard: true, quelle: 'erkannt',
      gueltigAb: vb.gueltigAb, ablaufDatum: vb.ablaufDatum,
    }, jetzt);
  } catch (e) { return null; }
}

// ABLEHNEN: legt einen DÜNNEN Datensatz mit quelle:'erkannt-abgelehnt' an (kein neues Array,
// kein neues Flag — nur ein weiterer Enum-Wert). Wirkung: Dedup-by-typ greift → kein zweiter
// Vorschlag; OHNE gueltigAb im Prüfblatt unsichtbar; in der Panel-Liste über die Filter-Zeile
// ausgeblendet; durch „doch anlegen" (erkennungReaktivieren) reversibel. Wirft nie.
function erkennungAblehnen(typ, jetzt) {
  try {
    const def = _eigenerWert(ERKENNUNG_LEITFELDER, typ);
    if (!def) return null;
    if (dokumentTypExistiert(typ)) return null;         // schon ein Datensatz (auch abgelehnt) → nichts
    const kat = standardDokumenteFuer(def.sektorId).find(s => s && s.typ === typ);
    const name = kat ? kat.name : typ;
    const felder = kat ? _standardDokumentFelderMitZeile(kat.felder, kat.typ) : [];
    return dokumentAnlegen({
      typ: typ, name: name, sektorId: def.sektorId,
      felder: felder, istStandard: true, quelle: 'erkannt-abgelehnt',
      // KEIN gueltigAb → im (künftigen) Prüfblatt unsichtbar (ADR-014 Konsequenz 1).
    }, jetzt);
  } catch (e) { return null; }
}

// REAKTIVIEREN („doch anlegen"): hebt einen abgelehnten Datensatz zurück auf quelle:'erkannt'
// und belegt gueltigAb/ablaufDatum vor (wie beim Annehmen, ohne bereits gesetzte Werte zu
// überschreiben). Reversibel, kein Datenverlust. Nur 'erkannt-abgelehnt'-Datensätze; sonst null.
function erkennungReaktivieren(typ, jetzt) {
  try {
    const doc = dokumentFuerTyp(typ);
    if (!doc || doc.quelle !== 'erkannt-abgelehnt') return null;
    const def = _eigenerWert(ERKENNUNG_LEITFELDER, typ);
    dokumentSetzen(doc.id, 'quelle', 'erkannt');
    if (def) {
      const vb = _erkennungVorbelegung(def);
      if (vb.gueltigAb && !doc.gueltigAb) dokumentSetzen(doc.id, 'gueltigAb', vb.gueltigAb);
      if (vb.ablaufDatum && !doc.ablaufDatum) dokumentSetzen(doc.id, 'ablaufDatum', vb.ablaufDatum);
    }
    return doc;
  } catch (e) { return null; }
}

/* ── „Gebwiz Kind und Sub-Depot" (11.08.2026) — amendiert U2-ADR-089 an der Stelle,
   an der record-anlegende Assistenten verworfen wurden (s. neues ADR). NUR gebwiz, kein
   genereller Mechanismus: ein Mensch in „Kinder und Schutzbefohlene" ist kein Instrument, es
   gibt keinen zweiten Schreibpfad, der dadurch doppelt würde (anders als bei Vollmacht/
   Verfügung, wo U2-ADR-089 die Zurückhaltung ursprünglich begründete).
   Legt bei genanntem Namen einen Eintrag in `people.childrenAndDependants` an — sonst KEINEN (keine
   leere Zeile, U2-ADR-109s negative Gate-Form bliebe sonst zur Sackgasse). Dedup über
   `personFindenOderAnlegen` (dieselbe Auflösung wie an jeder anderen Ref-Stelle im Haus, KEIN
   M6-Angebots-Weg — M6 begründete „anbieten statt verschmelzen" mit legitim mehrfachen
   Institutionen, gleicher Name+zwei Filialen; ein Mensch im Register ist nicht auf dieselbe
   Art legitim doppelt, die App löst Personen-Referenzen überall sonst schon per Name auf). Die
   drei Staging-Felder werden nach dem Übernehmen geräumt (verbraucht, kein Karteileichen-Risiko
   wie bei den nie-gebauten Instrument-Assistenten). */
function _gebwizKindEintragErstellen() {
  const g = _BEREICH_ABLAUF.geburt, bereich = _BEREICH_ORTE.menschen;
  if (!g || !bereich) return null;
  const md = _bereichOrtDaten('menschen');
  const name = String(md[g.name] || '').trim();
  if (!name) return null;
  const personId = personFindenOderAnlegen(name);
  const geburtsdatum = String(md[g.geburtsdatum] || '').trim();
  if (geburtsdatum && g.personGeburtsdatum) personAktualisieren(personId, { [g.personGeburtsdatum]: geburtsdatum });
  const art = md[g.beziehung] || g.beziehungVorgabe;
  for (const feld of [g.name, g.geburtsdatum, g.beziehung]) sektorFeldSetzen(bereich, feld, '');
  const stelle = () => _bereichOrtKinder().findIndex(r => r && r.person && r.person.ref === personId);
  const bestehenderIdx = stelle();
  if (bestehenderIdx >= 0) return { idx: bestehenderIdx };   // keine Dublette — derselbe Mensch
  listenEintragHinzufuegen(bereich, _BEREICH_ORTE.kinder, { person: { ref: personId }, type: art },
    { eingabeArt: 'wizard', wizardId: g.assistent });
  const neuerIdx = stelle();
  return neuerIdx >= 0 ? { idx: neuerIdx } : null;
}
