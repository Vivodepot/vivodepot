/* Die Liste „Dokumente“ (Tafel 4) als reines Modell: Suche über Name, Bereich und Ablageort, Filter nach Bereich und
   nach gesetzter Erinnerung. Gruppen: „Bald fällig“ (Ampel gelb oder rot), danach „Zuletzt hinzugefügt“ (jüngste zuerst).
   Abgelehnte Erkennungs-Vorschläge sind keine Dokumente. */
function dokumenteListe(opt, jetzt) {
  const o = opt || {};
  const q = _suchForm(o.suche || '').trim();
  const reg = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
  const zeilen = [];
  for (const doc of reg) {
    if (!doc || doc.quelle === 'erkannt-abgelehnt') continue;
    if (o.bereich && doc.sektorId !== o.bereich) continue;
    const st = dokumentAmpel(doc, jetzt);
    const erinnerung = !!(doc.ablaufDatum || parseInt(doc.pruefIntervallMonate, 10) > 0);
    if (o.mitErinnerung && !erinnerung) continue;
    const sek = SEKTOR_BY_ID[doc.sektorId];
    const bereichLabel = (sek && sek.label) || '';
    const ort = dokumentOrt(doc.id);
    if (q && ![doc.name, bereichLabel, ort].some((f) => _suchForm(f).indexOf(q) >= 0)) continue;
    zeilen.push({ id: doc.id, name: doc.name || '', sektorId: doc.sektorId || '', bereichLabel, ort,
      art: dokumentArt(doc), stufe: st ? st.stufe : null, faelligAm: _prueftermineFaelligAm(doc, st),
      erstelltAm: doc.erstelltAm || '', erinnerung });
  }
  const bald = zeilen.filter((z) => z.stufe === 'rot' || z.stufe === 'gelb')
    .sort((a, b) => String(a.faelligAm || '').localeCompare(String(b.faelligAm || '')));
  const rest = zeilen.filter((z) => !bald.includes(z))
    .sort((a, b) => String(b.erstelltAm).localeCompare(String(a.erstelltAm)));
  return { baldFaellig: bald, zuletzt: rest, anzahl: zeilen.length };
}
// Die Orte, die schon benutzt sind, für die Chips beim Ablageort (Tafel 7): je Text einmal, häufigste zuerst.
function ablageorteBenutzt(d) {
  const q = d || data;
  const r = (q && q.dokumentOrte && typeof q.dokumentOrte === 'object') ? q.dokumentOrte : {};
  const zahl = new Map();
  for (const w of Object.values(r)) if (typeof w === 'string' && w.trim()) zahl.set(w.trim(), (zahl.get(w.trim()) || 0) + 1);
  return Array.from(zahl.entries()).sort((a, b) => (b[1] - a[1]) || compareTexts(a[0], b[0])).map(([ort]) => ort);
}

// Setzt ein einzelnes Metadaten-Feld. id/erstelltAm/migriertAus sind unveränderlich.
// Datums-Felder werden ISO-validiert; pruefIntervallMonate ≤0/leer entfernt den Rhythmus.
function dokumentSetzen(id, feld, wert) {
  const doc = dokumentLesen(id);
  if (!doc) return null;
  if (DOKUMENT_FELDER_SETZBAR.indexOf(feld) < 0) return doc;
  const vorher = JSON.stringify(doc[feld]);
  if (feld === 'pruefIntervallMonate') {
    const n = parseInt(wert, 10);
    if (n > 0) doc.pruefIntervallMonate = n; else delete doc.pruefIntervallMonate;
  } else if (feld === 'sensibel' || feld === 'istStandard') {
    doc[feld] = (wert === true);
  } else if (feld === 'felder') {
    doc.felder = _dokumentFelderNormalisieren(wert);
  } else if (feld === 'quelle') {
    if (DOKUMENT_QUELLEN.indexOf(wert) >= 0) doc.quelle = wert;
  } else if (feld === 'mappeRef') {
    doc.mappeRef = (wert && typeof wert === 'object') ? wert : null;
  } else if (feld === 'gueltigAb' || feld === 'ablaufDatum' || feld === 'aktualisiertAm') {
    const iso = (wert && _erParseIso(wert) != null) ? String(wert).slice(0, 10) : '';
    // CC-02: ein unplausibles Datum (Jahresbereich, Befund 13.07.: "0111-01-01") kommt NICHT
    // ins Depot — bereits vorhandener Altbestand bleibt unverändert stehen (keine Löschung).
    if (iso && !_datumPlausibel(iso, false)) return doc;
    doc[feld] = iso || null;
  } else {
    doc[feld] = (typeof wert === 'string') ? wert : (wert == null ? '' : String(wert));
  }
  if (JSON.stringify(doc[feld]) !== vorher) markiereUngespeichert(1);
  return doc;
}

// „Als geprüft markieren": setzt aktualisiertAm auf heute → Ampel deeskaliert,
// gueltigAb (fachliches Ausstelldatum) bleibt unberührt.
function dokumentAlsGeprueft(id, jetzt) {
  const doc = dokumentLesen(id);
  if (!doc) return null;
  doc.aktualisiertAm = _erIsoVon(jetzt);
  markiereUngespeichert(1);
  return doc;
}

function dokumentLoeschen(id) {
  const r = (data && Array.isArray(data.dokumente)) ? data.dokumente : null;
  if (!r) return false;
  const i = r.findIndex(d => d && d.id === id);
  if (i < 0) return false;
  r.splice(i, 1);
  // Der Ablageort gehört zum Dokument (Register data.dokumentOrte, Schema 105): er geht mit ihm (Gegenlesung 30.11.2026).
  if (data.dokumentOrte && Object.prototype.hasOwnProperty.call(data.dokumentOrte, id)) delete data.dokumentOrte[id];
  markiereUngespeichert(1);
  return true;
}

// Löst die Feld-Referenzen eines Dokuments defensiv auf. Verwaiste Verweise
// (gelöschtes/leeres Feld) brechen den Datensatz NICHT (Konsequenz 8): der Verweis
// wird als leer behandelt (vorhanden:false, wert:null), die Metadaten bleiben gültig.
// Liest read-only über data.sektoren[sektorId]?.[feldId] (defensiv, ohne liesBereich-
// Throw bei unbekanntem Sektor).
function dokumentFelder(doc) {
  if (!doc || !Array.isArray(doc.felder)) return [];
  const out = [];
  for (const ref of doc.felder) {
    if (!ref || typeof ref !== 'object') continue;
    const sektorId = ref.sektorId, feldId = ref.feldId, zeilenId = ref.zeilenId;
    let wert = null, vorhanden = false;
    try {
      /* M1 Zug 5/Zug 1 (der Umzug): über die EINE Auflösung. Ein Dokument, das auf
         `ausweis_gueltig` zeigt, fände den Wert sonst nicht mehr — er liegt seit dem Umzug in
         `data.feldGueltigkeit`. Der `hasOwnProperty`-Gate bleibt für alle anderen Felder: er
         unterscheidet „Schlüssel fehlt" von „Schlüssel leer". */
      const bereich = (data && data.sektoren && data.sektoren[sektorId]) ? data.sektoren[sektorId] : null;
      const _roh0 = feldRohwert(sektorId, feldId, bereich || {});
      if (_roh0 !== undefined || (bereich && Object.prototype.hasOwnProperty.call(bereich, feldId))) {
        const roh = _roh0;
        // Eintrag-Bezug (M3): trägt die Referenz eine zeilenId, löst sie auf die EINE Zeile auf
        // (nicht die ganze Liste) — eine gelöschte Zeile bricht nicht (Konsequenz 8, wie oben).
        if (typeof zeilenId === 'string' && zeilenId) {
          const zeile = Array.isArray(roh) ? roh.find(z => z && z.id === zeilenId) : null;
          if (zeile) { wert = zeile; vorhanden = true; }
        } else if (roh != null && roh !== '') { wert = roh; vorhanden = true; }
      }
    } catch (e) { /* defensiv: verwaister Verweis darf nicht brechen */ }
    const eintrag = { sektorId, feldId, wert, vorhanden };
    if (typeof zeilenId === 'string' && zeilenId) eintrag.zeilenId = zeilenId;
    out.push(eintrag);
  }
  return out;
}

// Rückrichtung des Eintrag-Bezugs (Zeile → Dokumente) — BERECHNET, NICHT gespeichert
// (M3, 11.08.2026: „zwei gespeicherte Richtungen sind zwei Stände, die
// auseinanderlaufen können" — dasselbe Prinzip wie personReferenzStellen). Scannt
// data.dokumente[] nach felder[]-Referenzen mit genau dieser sektorId/feldId/zeilenId.
// Rein, defensiv, wirft nie.
function dokumenteFuerEintrag(sektorId, feldId, zeilenId) {
  const treffer = [];
  if (!data || !Array.isArray(data.dokumente) || !zeilenId) return treffer;
  for (const doc of data.dokumente) {
    if (!doc || !Array.isArray(doc.felder)) continue;
    const passt = doc.felder.some(f => f && f.sektorId === sektorId && f.feldId === feldId && f.zeilenId === zeilenId);
    if (passt) treffer.push(doc);
  }
  return treffer;
}

/* ════════════════════════════════════════════════════════════════════════
   EREIGNIS-ACHSE („Die Ereignis-Achse — Einträge, die veralten,
   sagen es", 13.08.2026; C14/C15, 30.07.2026) — U2-ADR-025-Grenze: Vivodepot
   SAGT, was in den eigenen Unterlagen steht und was sich geändert hat. Es
   sagt NICHT, was daraus folgt und was zu tun ist (keine Rechtsberatung).
   ────────────────────────────────────────────────────────────────────────
   Ein Prüfanlass kann aus einem EREIGNIS kommen statt aus der Zeit (Zug 1
   ergänzt ablaufDatum/pruefIntervallMonate, ersetzt sie nicht). Drei
   Ereignisse, abschließend für diesen Auftrag: Familienstandswechsel, eine
   referenzierte Person gilt als verstorben, eine Betreuung beginnt/endet.

   EREIGNIS_ACHSE_FELDER ist die eine, zentrale Zuordnung — dieselbe Lehre
   wie bei den Sektorenlisten/Assistenten-Katalogen (zweimal Drift durch
   verstreute statt zentrale Listen, s. „Eine Quelle statt Kopien",
   12.08.2026): JEDES Feld, das eine Person referenziert (entitaet:'person',
   typ ref/refMehrfach — über SEKTOREN, SITUATIONEN/Angehörigen-Blättern und
   Schrittsätze hinweg, alle drei tragen eigene Feld-Definitionen), steht
   hier — entweder mit den Ereignissen, auf die es reagiert, oder mit einer
   ausdrücklichen `ausgenommen`-Begründung. Der Wächter (Zug 4,
   ereignisAchseWaechterFunde) erzwingt das gegen die LIVE-Struktur, nicht
   gegen eine gepflegte Kopie — ein neues Feld ohne Eintrag hier schlägt an.

   Nur Felder INNERHALB von vorsorge_instrumente (zeilenId-adressierbar über
   die bestehende M3-Eintrag-Bezug-Maschinerie, dokumenteFuerEintrag) tragen
   heute Ereignisse — das sind die Vorsorge-Instrumente selbst (Vollmacht,
   Betreuungsverfügung, Sorgerechtsverfügung, digitaler Nachlass, Testament-
   Betreuerbestellung). Alles andere ist entweder ein reiner Kontakt ohne
   Vorsorge-/Vertretungscharakter (Ärztin, Vermieter, Steuerberater, …),
   die Auslöser-Referenz selbst (ehepartner), oder — gemeldet, nicht gebaut,
   Zug 0 dieses Auftrags — ein flaches Feld ohne Zeilen-Bezug, für das die
   heutige Architektur keinen Dokument-Träger kennt (erben: bewusst nicht
   ans Testament gekoppelt, U2-ADR-067 §3).

   Patientenverfügung/supportFromThesePersons/confidentialityWaiverFor — NACHGETRAGEN
   22.08.2026 (Laufzettel „Die Vierunddreissig", Posten 1/1.0b): die PV bleibt EINE flache
   Instanz pro Depot (der BMJ-Vordruck ist keine Liste, ~40 pv_*-Felder gehören zusammen —
   sie in vorsorge_instrumente-Unterfelder zu ziehen wäre der Umbau eines ganzen
   Rechtsdokuments für zwei Personenfelder). DIE EIGENTLICHE LÜCKE war schmaler: die PV hatte
   keine `Kennung`, an der ein Anlass haengen konnte — anders als eine Liste braucht sie dafuer
   aber keine zeilenId. `dokumentFuerTyp('living-will')` dedupliziert bereits JE TYP auf
   GENAU einen Datensatz (U2-ADR-014 Einheit 4) — diese eine `doc.id` IST ihre Kennung.
   `instrumentTyp` unten adressiert genau diesen Datensatz, ohne zeilenId — ein zweiter,
   schmalerer Pfad neben dem Listen-Pfad, für Instrumente ohne Liste. */
/* `geburt` kam am 16.08.2026 dazu (A255, Glied 3 — C15s vierter Anlass).
   DER AUSLÖSER IST GEMESSEN, NICHT ERFUNDEN: der Geburts-Assistent legt bei
   genanntem Kindesnamen einen Eintrag im Menschen-Register an
   (`_gebwizKindEintragErstellen`, seit 11.08.). Das ist der eine Moment, in dem
   das Depot von einer Geburt erfährt — er feuert genau einmal und braucht kein
   neues Feld.

   NICHT PERSONENSCHARF, und der Grund ist der Kern der Sache: bei
   `familienstand` und `tod` markiert das Ereignis die Zeilen, die GENAU DIESE
   Person nennen. Ein neugeborenes Kind steht in keinem Testament — das ist
   ja der Anlass. Die Geburt folgt darum dem Muster von `betreuung`
   (`ereignisNeuesInstrumentMarkieren`): sie markiert die vorhandenen Zeilen
   eines Typs, unabhängig davon, wer darin genannt ist. */
// Die Zuordnung Feld → Ereignisse steht im Inhalts-Modul `ereignis-achse`; der Kern hält die Mechanik.
const EREIGNIS_ACHSE_FELDER = inhaltAusModul('ereignis-achse', 'liste');
// Die Ereignisse, die es gibt, sind die, die das Modul an einem Feld nennt.
const EREIGNIS_ARTEN = Object.freeze([...new Set(EREIGNIS_ACHSE_FELDER.flatMap((e) => e.ereignisse || []))]);
// U2-ADR-253 (Paket 3, Commit A): reservierter Namensraum, analog BEREICH_IDS_EINGEBAUT/
// SITUATION_IDS_EINGEBAUT/WIZARD_IDS_EINGEBAUT — dort fehlte bislang ein Gegenstück (ADR-251
// §4 nennt das ausdrücklich als NICHT Teil von Paket 2b). Ein Tripel-String statt einer
// ID-Liste, weil ein Ereignis-Achse-Eintrag keine eigene ID hat — seine Identität IST das
// Tripel `sektorId.feldId.unterFeldId` (s. Kommentar oben, „ZWEI STÜCKE OHNE VORBILD").
// Reserviert ist, was die Module ab Werk belegen: abgeleitet, keine zweite Liste (Nachtrag 22.12.2026 zu U2-ADR-253).
const EREIGNIS_ACHSE_TRIPEL_EINGEBAUT = Object.freeze(EREIGNIS_ACHSE_FELDER.map((e) => e.sektorId + '.' + e.feldId + '.' + (e.unterFeldId || '')));

/* ════ U2-ADR-251 (04.09.2026) — Ereignis-Achse wird andockbar ═══════════════════════════
   Paket 2b des Gerüst-Umbaus: dritter Spiegel derselben Fähigkeit (nach U2-ADR-246 Situation,
   U2-ADR-250 Assistent). Vor diesem ADR konnte ein angedocktes Modul keinen eigenen
   Ereignis-Achse-Eintrag mitbringen — ein Feld, das ein Modul selbst einführt, würde bei
   familienstand/tod/betreuung/geburt nie mitgezogen, obwohl die vier realen Aufrufstellen
   (`_ereignisArtenFuerUnterfeld`, `ereignisNeuesInstrumentMarkieren`, `ereignisGeburtMarkieren`,
   `_ereignisAchseEintragFuer`) bei ECHTER Bürger-Nutzung laufen, nicht nur beim Laden.

   ZWEI STÜCKE OHNE VORBILD BEI BEREICH/SITUATION/ASSISTENT:
   1. KEIN natürliches Einzel-Schlüssel-Feld. Ein Eintrag ist über das Tripel
      `sektorId.feldId.unterFeldId` identifiziert, nie über eine einzelne ID — dieselbe Form,
      die `EREIGNIS_ACHSE_FELDER` selbst nativ trägt (eine Liste, kein Objekt). Ein Modul liefert
      darum `eintraege: [...]` als ARRAY, nicht `{<id>: {...}}` wie bei den anderen drei
      Registern. Weil ein Array — anders als ein Objektliteral — doppelte Tripel nicht
      strukturell ausschließt (dieselbe Lücke, die A484 für Bereiche mit dem Wechsel auf ein
      Objekt schloss), prüft `ereignisAchseModulPruefen` Duplikate INNERHALB eines Moduls
      ausdrücklich selbst (`grund:'doppelt-im-modul'`) — die Registry-Ebene bleibt zusätzlich
      zuständig für Duplikate ZWISCHEN Modulen (`grund:'doppelt'`, wörtlich wie bei den anderen
      drei Registern: der erste gewinnt, der zweite wird benannt).
   2. KEINE Sprachpflicht. Ein Eintrag trägt nie menschenlesbaren Text — `sektorId`/`feldId`/
      `unterFeldId` sind interne Schlüssel, `ereignisse` kommt aus dem geschlossenen Katalog
      `EREIGNIS_ARTEN`, `ausgenommen` ist eine interne Begründung, nie eine Bürgerin-Anzeige.
      `_modulTraegtBeschriftung` braucht darum KEINEN neuen Zweig — geprüft, nicht angenommen
      (Rot-Beweis: `tests/ereignis-achse-modul-andockbar.test.js`, Probe „Sprache").

   `sektorId` referenziert nicht nur Sektoren, sondern auch zwei Situationen (`geburt`,
   `erbfall`) — nativ schon so (gemessen: 33 Einträge, elf verschiedene `sektorId`-Werte,
   zwei davon Situations-IDs). `_ereignisAchseZielAufloesbar` prüft darum gegen BEIDE Indizes
   (`SEKTOR_BY_ID` UND `SITUATION_BY_ID`), wörtlicher Spiegel der `ziel`-Auflösung bei
   Assistenten (U2-ADR-250 §3).

   BEWUSST NICHT REPLIZIERT: zwei native Zusatzfelder ohne allgemeinen Vertrag —
   `instrumentTyp` (ein einzelner Eintrag) und `situationsfeld` (ein reiner Lese-Marker, von
   keinem der vier Aufrufer ausgewertet, gemessen). Ein angedockter Eintrag trägt sie nicht;
   das schränkt keine reale Fähigkeit ein, weil kein Aufrufer sie heute braucht.

   NACHTRAG (Paket 3, Commit A, U2-ADR-253): die tatsächliche Zahl war sechs echte Aufrufer,
   nicht vier — hier korrigiert (04.09.2026), ohne dass sich an der
   Korrektheit von Paket 2b etwas ändert. Alle sechs lesen jetzt `ereignisAchseFelderAlle()`
   statt des rohen Arrays. Der Browser-Beweis unten (Auflage 3, Paket 2b) prüfte zum
   Landungszeitpunkt bewusst NICHT die neue Docking-Fähigkeit, sondern dass die damals VIER
   BEKANNTEN Aufrufstellen die native Kette unverändert überleben — die eigentliche Sorge
   war ein stiller Ausfall bei echter Nutzung, nicht eine fehlende neue Fähigkeit. Dieser
   Befund bleibt richtig, nur die Aufrufer-Zahl war zu niedrig gezählt. */
let _EREIGNIS_ACHSE_MODUL_REGISTRY = [];
const EREIGNIS_ACHSE_MODUL_VERWORFEN = [];
const EREIGNIS_ACHSE_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'herkunft', 'eintraege',
  'sprache', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
function _ereignisAchseZielAufloesbar(sektorId) {
  // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
  return !!(_sektorAusKatalog(sektorId) || SITUATION_BY_ID[sektorId]);
}
function ereignisAchseModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', eintraege: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (EREIGNIS_ACHSE_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', eintraege: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', eintraege: null, verworfene };
  }
  if (!Array.isArray(modul.eintraege)) {
    return { gueltig: false, grund: 'eintraege', eintraege: null, verworfene };
  }
  const eintraege = [];
  const gesehenImModul = Object.create(null);
  for (const roh of modul.eintraege) {
    if (!roh || typeof roh !== 'object') { verworfene.push({ grund: 'kein-objekt' }); continue; }
    const sektorId = roh.sektorId, feldId = roh.feldId, unterFeldId = roh.unterFeldId;
    if (typeof sektorId !== 'string' || !sektorId.trim()) { verworfene.push({ grund: 'sektorId' }); continue; }
    if (typeof feldId !== 'string' || !feldId.trim()) { verworfene.push({ sektorId, grund: 'feldId' }); continue; }
    if (!_ereignisAchseZielAufloesbar(sektorId)) { verworfene.push({ sektorId, feldId, grund: 'ziel' }); continue; }
    const kennung = sektorId + '.' + feldId + '.' + (unterFeldId || '');
    // U2-ADR-253 (Paket 3, Commit A): wörtlicher Spiegel der `reserviert`-Prüfung bei
    // Bereich/Situation/Assistent — fehlte hier bislang (ADR-251 §4, bewusste Lücke, jetzt
    // geschlossen). Vor dem Modul-internen Duplikat geprüft, dieselbe Reihenfolge wie dort.
    if (EREIGNIS_ACHSE_TRIPEL_EINGEBAUT.indexOf(kennung) >= 0) {
      verworfene.push({ sektorId, feldId, unterFeldId, grund: 'reserviert' }); continue;
    }
    if (gesehenImModul[kennung]) {
      verworfene.push({ sektorId, feldId, unterFeldId, grund: 'doppelt-im-modul' }); continue;
    }
    let eintrag;
    if (roh.ausgenommen !== undefined) {
      if (typeof roh.ausgenommen !== 'string' || !roh.ausgenommen.trim()) {
        verworfene.push({ sektorId, feldId, grund: 'ausgenommen' }); continue;
      }
      eintrag = { sektorId, feldId, ausgenommen: roh.ausgenommen, angedockt: true, herkunft: modul.herkunft };
    } else {
      const ereignisse = roh.ereignisse;
      if (!Array.isArray(ereignisse) || !ereignisse.length || ereignisse.some((e) => EREIGNIS_ARTEN.indexOf(e) < 0)) {
        verworfene.push({ sektorId, feldId, grund: 'ereignisse' }); continue;
      }
      eintrag = { sektorId, feldId, ereignisse: Object.freeze(ereignisse.slice()), angedockt: true, herkunft: modul.herkunft };
    }
    if (typeof unterFeldId === 'string' && unterFeldId.trim()) eintrag.unterFeldId = unterFeldId;
    gesehenImModul[kennung] = true;
    eintraege.push(Object.freeze(eintrag));
  }
  if (!eintraege.length) return { gueltig: false, grund: 'leer', hinweis: _einlassHinweisFuerLeer(verworfene), eintraege: null, verworfene };
  return { gueltig: true, grund: null, eintraege, verworfene };
}
// Aktualisieren-statt-Einfrieren, wörtlicher Spiegel der drei anderen *ModulEinbetten-Funktionen.
function ereignisAchseModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}
function _ereignisAchseModuleAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.ereignisAchseModule)) ? ziel.ereignisAchseModule : [], 'ereignisAchseModule');
  const registry = [];
  const gesehen = Object.create(null);
  EREIGNIS_ACHSE_MODUL_VERWORFEN.length = 0;
  let n = 0;
  for (const m of liste) {
    const geprueft = ereignisAchseModulPruefen(m);
    if (!geprueft.gueltig) {
      EREIGNIS_ACHSE_MODUL_VERWORFEN.push({ herkunft: (m && m.herkunft) || null, grund: geprueft.grund || 'ungueltig' });
      continue;
    }
    for (const v of geprueft.verworfene) EREIGNIS_ACHSE_MODUL_VERWORFEN.push(v);
    for (const e of geprueft.eintraege) {
      const kennung = e.sektorId + '.' + e.feldId + '.' + (e.unterFeldId || '');
      // Zwei Module, dasselbe Tripel: der erste gewinnt, der zweite wird BENANNT — exakter
      // Spiegel des Bereichs-/Situations-/Assistenten-Verhaltens, keine strengere Regel erfunden.
      if (gesehen[kennung]) {
        EREIGNIS_ACHSE_MODUL_VERWORFEN.push({ sektorId: e.sektorId, feldId: e.feldId, unterFeldId: e.unterFeldId, grund: 'doppelt' });
        continue;
      }
      gesehen[kennung] = true;
      registry.push(e);
    }
    n++;
  }
  _EREIGNIS_ACHSE_MODUL_REGISTRY = registry;
  return n;
}
// Alle Ereignis-Achse-Einträge: die eingebauten, danach die angedockten in
// Registrierungs-Reihenfolge — wörtlicher Spiegel von wizardsAlle()/situationenAlle().
function ereignisAchseFelderAlle() {
  return _EREIGNIS_ACHSE_MODUL_REGISTRY.length
    ? EREIGNIS_ACHSE_FELDER.concat(_EREIGNIS_ACHSE_MODUL_REGISTRY) : EREIGNIS_ACHSE_FELDER;
}

// Löst die Ereignisse für ein REGISTRIERTES vorsorge_instrumente-Unterfeld auf ([] wenn
// ausgenommen oder unbekannt). Einziger Lese-Zugriff auf die Registry außerhalb des Wächters.
function _ereignisArtenFuerUnterfeld(unterFeldId) {
  const e = ereignisAchseFelderAlle().find(x => x.feldId === _VORSORGE_ORTE.liste && x.unterFeldId === unterFeldId);
  return (e && Array.isArray(e.ereignisse)) ? e.ereignisse : [];
}
function _ereignisWertReferenziertPerson(wert, personId) {
  if (!wert || !personId) return false;
  if (Array.isArray(wert)) return wert.some(e => e && e.ref === personId);
  if (typeof wert === 'object') return wert.ref === personId;
  return false;
}
// Alle vorsorge_instrumente-Zeilen-IDs, in denen mindestens EIN für `ereignisTyp`
// registriertes Unterfeld die gegebene personId referenziert (ref ODER refMehrfach).
function _ereignisBetroffeneZeilenIds(personId, ereignisTyp) {
  const treffer = [];
  if (!personId || EREIGNIS_ARTEN.indexOf(ereignisTyp) < 0) return treffer;
  for (const l of _ereignisAchseListen(ereignisTyp)) {
    const liste = (data && data.sektoren && data.sektoren[l.sektorId] && data.sektoren[l.sektorId][l.feldId]) || [];
    if (!Array.isArray(liste)) continue;
    for (const zeile of liste) {
      if (!zeile || !zeile.id) continue;
      const trifft = l.unterFeldIds.some(uf => _ereignisWertReferenziertPerson(zeile[uf], personId));
      if (trifft) treffer.push({ sektorId: l.sektorId, feldId: l.feldId, zeilenId: zeile.id });
    }
  }
  return treffer;
}
// Trägt einen Ereignis-Anlass in doc.ereignisAnlaesse[] ein (idempotent — derselbe Typ wird
// nicht doppelt eingetragen, ein zweiter Lauf desselben Ereignisses ändert nichts).
function _dokumentEreignisEintragen(doc, ereignisTyp, jetzt) {
  if (!doc) return;
  if (!Array.isArray(doc.ereignisAnlaesse)) doc.ereignisAnlaesse = [];
  if (doc.ereignisAnlaesse.some(a => a && a.typ === ereignisTyp)) return;
  doc.ereignisAnlaesse.push({ typ: ereignisTyp, seit: _erIsoVon(jetzt) });
}
// Kern: trägt EINEN Ereignis-Anlass an ALLEN Dokumenten einer vorsorge_instrumente-Zeile ein.
// Existiert für die Zeile noch KEIN Dokument (Weg 3/instrumentDokumentNachtragen legt eines erst
// mit gesetztem Datum an — viele Instrumente haben nie eines), wird eines minimal, undatiert
// angelegt (erscheint in der „ohne Prüftermin"-Gruppe, Zug 2) — sonst hätte der Anlass keinen
// Träger. Rein additiv, wirft nie, liefert die Liste der markierten Dokument-IDs.
function _ereignisZeileMarkieren(ziel, ereignisTyp, jetzt) {
  /* A436: `ziel` ist {sektorId, feldId, zeilenId}. Eine blosse Zeilen-ID sagt nicht, in WELCHER Liste
     die Zeile steht; der Kern nimmt keine an (22.12.2026). */
  const z = ziel || {};
  const markiert = [];
  if (!z.zeilenId) return markiert;
  const liste = (data.sektoren[z.sektorId] && data.sektoren[z.sektorId][z.feldId]) || [];
  let docs = dokumenteFuerEintrag(z.sektorId, z.feldId, z.zeilenId);
  if (!docs.length) {
    const zeile = Array.isArray(liste) ? liste.find(x => x && x.id === z.zeilenId) : null;
    const neu = dokumentAnlegen({
      typ: (zeile && instrumentTypeOf(zeile)) || '', sektorId: z.sektorId,
      felder: [{ sektorId: z.sektorId, feldId: z.feldId, zeilenId: z.zeilenId }],
    }, jetzt, data);   // der auslösende Schreibweg markiert
    if (neu) docs = [neu];
  }
  for (const doc of docs) { _dokumentEreignisEintragen(doc, ereignisTyp, jetzt); markiert.push(doc.id); }
  return markiert;
}
// Posten 1/1.0b (22.08.2026) — Gegenstück zu `_ereignisZeileMarkieren` für ein flaches,
// EINMALIGES Instrument (heute nur die Patientenverfügung): kein zeilenId, weil es keine
// Liste gibt — die Kennung ist stattdessen `typ` selbst, dedupliziert über `dokumentFuerTyp`
// (U2-ADR-014 Einheit 4: höchstens EIN Datensatz je typ). Existiert noch keiner, entsteht ein
// minimaler, undatierter (erscheint in „ohne Prüftermin", wie beim Zeilen-Pfad). Additiv,
// wirft nie, liefert die markierte Dokument-id (oder []).
function _ereignisFlachesFeldMarkieren(typ, sektorId, ereignisTyp, jetzt) {
  const markiert = [];
  if (!typ) return markiert;
  let doc = dokumentFuerTyp(typ);
  if (!doc) doc = dokumentAnlegen({ typ, sektorId: sektorId || '' }, jetzt, data);
  if (!doc) return markiert;
  _dokumentEreignisEintragen(doc, ereignisTyp, jetzt);
  markiert.push(doc.id);
  return markiert;
}
// Welche flachen instrumentTyp-Felder (Posten 1/1.0b) referenzieren personId für ereignisTyp —
// das Gegenstück zu `_ereignisBetroffeneZeilenIds` für Instrumente ohne Liste.
function _ereignisBetroffeneFlacheFelder(personId, ereignisTyp) {
  const treffer = [];
  if (!data || !personId) return treffer;
  for (const e of ereignisAchseFelderAlle()) {
    if (!e || !e.instrumentTyp || !Array.isArray(e.ereignisse) || e.ereignisse.indexOf(ereignisTyp) < 0) continue;
    const bereich = (data.sektoren && data.sektoren[e.sektorId]) || {};
    if (_ereignisWertReferenziertPerson(bereich[e.feldId], personId)) {
      treffer.push({ sektorId: e.sektorId, feldId: e.feldId, instrumentTyp: e.instrumentTyp });
    }
  }
  // Die flachen Felder, die ihre Ereignisse samt `dokumentTyp` im Template erklären (16.12.2026).
  for (const feld of _ereignisAlleEntitaetPersonFelder()) {
    if (feld.unterFeldId) continue;
    const e = _ereignisAchseEintragFuer(feld);
    if (!e || !e.ausTemplate || !e.instrumentTyp || e.ereignisse.indexOf(ereignisTyp) < 0) continue;
    const bereich = (data.sektoren && data.sektoren[e.sektorId]) || {};
    if (_ereignisWertReferenziertPerson(bereich[e.feldId], personId)) {
      treffer.push({ sektorId: e.sektorId, feldId: e.feldId, instrumentTyp: e.instrumentTyp });
    }
  }
  return treffer;
}
// Auftragskette 14.08.2026, Glied 3, Zug 5 — der Familienstand löst den Weg zur passenden
// Lebenslage aus (nicht nur die Vorsorge-Instrumente-Markierung oben). Pure Funktion: Wert →
// BAUSTEIN-id oder null. Die Zuordnung steht im Modul `bereich-ablauf` (lifeSituationByCivilStatus), nur für Werte,
// für die es eine Lage gibt.
function familienstandLageVorschlag(wert) {
  return _eigenerWert(_BEREICH_ABLAUF.lifeSituationByCivilStatus || {}, wert) || null;
}
function vorgeschlageneLageSchliessen() {
  if (!data || !data.vorgeschlageneLage) return;
  delete data.vorgeschlageneLage;
  markiereUngespeichert(1);
}
// Zug 3, Auslöser 1 — Familienstandswechsel/Tod: markiert alle vorsorge_instrumente-Zeilen, in
// denen ein für `ereignisTyp` registriertes Unterfeld GENAU DIESE Person referenziert.
function ereignisMarkieren(ereignisTyp, personId, jetzt) {
  const markiert = [];
  if (!data) return markiert;
  for (const ziel of _ereignisBetroffeneZeilenIds(personId, ereignisTyp)) {
    markiert.push(..._ereignisZeileMarkieren(ziel, ereignisTyp, jetzt));
  }
  // Posten 1/1.0b — derselbe Auslöser erreicht jetzt auch die Patientenverfügung (flach, ohne Liste).
  for (const ziel of _ereignisBetroffeneFlacheFelder(personId, ereignisTyp)) {
    markiert.push(..._ereignisFlachesFeldMarkieren(ziel.instrumentTyp, ziel.sektorId, ereignisTyp, jetzt));
  }
  return markiert;
}
// Zug 3, Auslöser 3 — ein neues Instrument, das selbst ein Ereignis ist (in Deutschland die Betreuerbestellung, § 1820 Abs. 1 BGB): markiert
// werden die vorhandenen Instrumente (außer dem neuen), deren Unterfelder für das Ereignis erklärt und befüllt sind, nicht personenscharf.
// Welches Instrument welches Ereignis auslöst, nennt das Inhalts-Modul `vorsorge-ablauf` (`ereignisBeiNeuemInstrument`).
function ereignisNeuesInstrumentMarkieren(instrument, neueZeilenId, jetzt) {
  const ereignis = _eigenerWert(_VORSORGE_ABLAUF.ereignisBeiNeuemInstrument || {}, instrument);
  return ereignis ? _ereignisBefuellteZeilenMarkieren(ereignis, neueZeilenId, jetzt) : [];
}
// Markiert jede Zeile, in der ein für `ereignisTyp` erklärtes Unterfeld befüllt ist, in jeder Liste, die die Achse dafür nennt.
function _ereignisBefuellteZeilenMarkieren(ereignisTyp, ausserZeilenId, jetzt) {
  const markiert = [];
  if (!data) return markiert;
  for (const l of _ereignisAchseListen(ereignisTyp)) {
    const liste = data.sektoren[l.sektorId] && data.sektoren[l.sektorId][l.feldId];
    if (!Array.isArray(liste)) continue;
    for (const zeile of liste) {
      if (!zeile || !zeile.id || zeile.id === ausserZeilenId) continue;
      const befuellt = l.unterFeldIds.some((uf) => {
        const w = zeile[uf];
        if (Array.isArray(w)) return w.length > 0;
        return !!(w && typeof w === 'object' && (w.ref || w.override));
      });
      if (befuellt) markiert.push(..._ereignisZeileMarkieren({ sektorId: l.sektorId, feldId: l.feldId, zeilenId: zeile.id }, ereignisTyp, jetzt));
    }
  }
  return markiert;
}
/* Auslöser 4 — Geburt (A255, 16.08.2026): ein neuer Eintrag im Menschen-Register
   über den Geburts-Assistenten markiert die vorhandenen Testament-Zeilen, deren
   Bedachten-Referenz befüllt ist.

   WARUM NUR BEFÜLLTE: wer keine Bedachten eingetragen hat, hat auch nichts
   nachzusehen — der Anlass wäre ein Hinweis auf eine Liste, die es nicht gibt.
   Dieselbe Bedingung wie beim Betreuungsbeginn.

   WARUM NICHT PERSONENSCHARF: siehe Kommentar bei EREIGNIS_ARTEN. Das Kind ist
   neu, es steht in keinem Testament — genau darum ist die Geburt ein Anlass,
   eines anzusehen.

   WARUM NUR DAS TESTAMENT: die Ereignis-Achse führt neun weitere Unterfelder,
   aber keines davon wird durch eine Geburt fraglich. Eine Vollmacht gilt
   unverändert weiter, eine Patientenverfügung auch. Ein Testament ist der eine
   Fall, in dem ein neuer Mensch die bestehende Regelung berührt — und C15 fragt
   genau danach. Der Zuschnitt kommt aus EREIGNIS_ACHSE_FELDER, nicht aus einer
   zweiten Liste hier. */
function ereignisGeburtMarkieren(jetzt) {
  return _ereignisBefuellteZeilenMarkieren((_BEREICH_ABLAUF.geburt || {}).ereignis, null, jetzt);
}
// „Geprüft, bleibt wie es ist": nimmt EINEN Anlass (oder alle, ohne ereignisTyp) von einem
// Dokument — OHNE es zu bearbeiten (Zug 2: der Bürger muss den Eintrag nicht ändern, um den
// Anlass loszuwerden). Andere Metadaten (ablaufDatum/pruefIntervallMonate/aktualisiertAm)
// bleiben unberührt.
function dokumentEreignisSchliessen(id, ereignisTyp) {
  const doc = dokumentLesen(id);
  if (!doc || !Array.isArray(doc.ereignisAnlaesse)) return doc;
  doc.ereignisAnlaesse = ereignisTyp
    ? doc.ereignisAnlaesse.filter(a => a && a.typ !== ereignisTyp)
    : [];
  markiereUngespeichert(1);
  return doc;
}
/* Ereignis-Typ → Bürgertext (U2-ADR-025: sagt, was sich geändert hat — nicht, was zu tun ist).

   A435 (21.08.2026, entschieden: die LANGE Fassung wird ausgeliefert). Der dritte Satz hängt
   NICHT pauschal am Anlass, und der Grund ist gemessen, nicht vorsichtshalber: `familienstand`
   markiert auch Testament-, Sorgerechts- und Betreuungs-Zeilen (`EREIGNIS_ACHSE_FELDER` führt
   `testament_bedachte`, `sorgerechtsverfuegung_person` und drei Betreuungs-Unterfelder dafür).
   Ein Satz über Vollmachten stünde dort als falsche Aussage — genau das, was U2-ADR-025 verbietet.

   Er hängt darum am INSTRUMENT. Nur `enduring-power-of-attorney` ist eine Vollmacht: die sechs übrigen
   Typen (`living-will`, `testament`, `custodianship-declaration`, `guardian-nomination`,
   `ki-verfuegung`, `custodian-appointment`) sind Verfügungen oder ein Gerichtsbeschluss.
   Die Prüfung liest den Typ des DOKUMENTS, der aus der Zeile stammt (`_ereignisZeileMarkieren`
   legt ihn mit an) — kein zweiter Weg zur Zeile, keine zweite Wahrheit. */
// The module `event-notices` names the text per event, and an addition for certain documents only (23.12.2026).
const EVENT_NOTICES = _tiefEingefroren(inhaltAusModul('event-notices', 'objekt'));
function _eventNoticeText(event, doc) {
  const notice = _eigenerWert(EVENT_NOTICES, event);
  if (!notice) return null;
  const more = notice.addition;
  return STRINGS[notice.satz] + (more && more.documentTypes.indexOf(doc && doc.typ) >= 0 ? ' ' + STRINGS[more.satz] : '');
}
// Zug 2 (Prüftermine-Sicht): die aktiven Ereignis-Anlässe eines Dokuments, als {typ, text}.
// [] bei keinem oder unbekanntem Typ (STRINGS-Lücke bricht die Sicht nicht).
function _ereignisAnlaesseFuerZeile(doc) {
  if (!doc || !Array.isArray(doc.ereignisAnlaesse)) return [];
  const out = [];
  for (const a of doc.ereignisAnlaesse) {
    const text = a ? _eventNoticeText(a.typ, doc) : null;
    if (text !== null) out.push({ typ: a.typ, text });   // A435: der Text kennt das Instrument
  }
  return out;
}
// ── Zug 4: der Wächter selbst — läuft gegen die LIVE-Struktur (SEKTOREN rekursiv,
//    SITUATIONEN/Angehörigen-Blätter .bloecke[].eintraege[].feld, Schrittsätze[].feld), nicht
//    gegen eine gepflegte Kopie. Liefert die Liste unregistrierter Personen-Referenzfelder
//    ([] = alles zugeordnet oder ausgenommen). */
/* A436 (21.08.2026): DER SAMMLER BETRITT JETZT AUCH DEN ANGEDOCKTEN WEG.

   Gemessen am 21.08. (`tools/modul-feld-ereignis-messen.js`, mit Positivkontrolle): dasselbe
   Feld — `typ:'ref'`, `entitaet:'person'` — schlug im eingebauten Katalog an und blieb als
   angedocktes Modul-Feld unsichtbar. Der Wächter meldete `[]` und sagte damit „sauber" über eine
   Klasse, die er nie angesehen hatte.

   DER BLINDE FLECK LAG HIER, NICHT IN DER REGISTRY: die Registry ist eine Liste eingebauter
   Felder und kann ein Modul-Feld gar nicht kennen — es entsteht erst beim Andocken. Der Sammler
   dagegen lief über `SEKTOREN`, `SITUATIONEN`, die Angehörigen-Blätter und die Schrittsätze und liess
   `data.feldDefinitionen[]` aus.

   WARUM PARITÄT UND NICHT EINE MELDUNG (Produktentscheidung, 21.08.2026): Die Bürgerin
   sieht ihrem Depot nicht an, welches Feld aus einem Modul kam. Zwei Klassen von Daten mit
   verschiedenen Zusagen, und keine davon erkennbar, ist der schlechtere Zustand als der Bau. Im
   Todesfall trägt eine Meldung am wenigsten. */
function _ereignisAngedockteFeldDefs(d) {
  const quelle = (d || (typeof data !== 'undefined' ? data : null));
  return (quelle && Array.isArray(quelle.feldDefinitionen)) ? quelle.feldDefinitionen : [];
}
function _ereignisAlleEntitaetPersonFelder() {
  const out = [];
  const scanFeld = (sektorId, feld, listFeldId, angedockt) => {
    if (!feld || typeof feld !== 'object') return;
    if (_isRefField(feld) && feld.entitaet === 'person') {
      const eintragFeld = { sektorId, feldId: listFeldId || feld.id, unterFeldId: listFeldId ? feld.id : null,
        angedockt: !!angedockt };
      if (feld.ereignisAchse !== undefined) eintragFeld.ereignisAchse = feld.ereignisAchse;
      out.push(eintragFeld);
    } else if (feld.typ === 'liste' && Array.isArray(feld.unterFelder)) {
      for (const uf of feld.unterFelder) scanFeld(sektorId, uf, feld.id, angedockt);
    }
  };
  for (const s of bereicheAlle()) for (const sek of (s.sektionen || [])) for (const f of (sek.felder || [])) scanFeld(s.id, f, null, false);
  /* Die angedockten Felder. `_templateDefAlsFeld` ist die eine Stelle, die eine Modul-Definition
     in die Feld-Form des Kerns übersetzt — sie hier zu benutzen statt die Rohform zu lesen ist
     kein Umweg, sondern die Zusage, dass Sammler und Renderer dasselbe Feld sehen. */
  for (const def of _ereignisAngedockteFeldDefs()) {
    if (!def || !def.sektorId || !def.feldId) continue;
    let feld = null;
    try { feld = _templateDefAlsFeld(def); } catch (e) { feld = null; }
    if (feld) scanFeld(def.sektorId, feld, null, true);
  }
  const scanFlacheSituationen = (liste) => {
    for (const sit of (liste || [])) {
      for (const blk of (sit.bloecke || [])) {
        for (const e of (blk.eintraege || [])) {
          const f = e && e.feld;
          if (f && typeof f === 'object' && _isRefField(f) && f.entitaet === 'person') {
            out.push({ sektorId: sit.id, feldId: f.id, unterFeldId: null });
          }
        }
      }
    }
  };
  scanFlacheSituationen(situationenAlle());
  scanFlacheSituationen(_angSituationen());
  for (const st of _engineSteps(_engineWhere('source', 'area'))) {
    const f = st.feld;
    if (f && typeof f === 'object' && _isRefField(f) && f.entitaet === 'person') {
      out.push({ sektorId: _VORSORGE_ORTE.bereich, feldId: f.id, unterFeldId: null });   // der Bereich, in den der Schritt schreibt
    }
  }
  return out;
}
/* A436 (21.08.2026) — WAS EIN ANGEDOCKTES PERSONEN-FELD AN DER ACHSE BEKOMMT.

   Ein Modul-Feld kann in `EREIGNIS_ACHSE_FELDER` nicht stehen: die Liste ist eingefroren und
   beschreibt den eingebauten Katalog, das Feld entsteht erst beim Andocken. „Parität" heisst
   darum nicht „auch eintragen", sondern: dieselbe REGEL anwenden.

   DIE STANDARDMENGE nennt das Modul `bereich-ablauf` (events.attachedField), und sie ist nicht geraten. Das sind die zwei
   Ereignisse, die PERSONENSCHARF wirken: sie markieren die Zeilen, die genau diese Person nennen.
   `betreuung` und `geburt` markieren dagegen Zeilen eines TYPS unabhängig davon, wer darin steht
   (§ 1820 Abs. 1 BGB bzw. „ein Neugeborenes steht in keinem Testament") — beide setzen Wissen
   über die Bedeutung des Feldes voraus, das ein Modul heute nirgends erklären kann.

   SEIT DEM 16.12.2026 ERKLÄRT EIN FELD SEINE EREIGNISSE IM TEMPLATE SELBST (`ereignisAchse`, U2-ADR-251
   Nachtrag, U2-ADR-534 Punkt 7). Die Erklärung geht dieser Standardmenge vor; die Standardmenge gilt nur
   für ein angedocktes Listen-Unterfeld ohne Erklärung. */
const EREIGNIS_ACHSE_ANGEDOCKT_STANDARD = _EVENT_ROLES.attachedField || Object.freeze([]);
/* `flach`: das Feld hat keine Zeile. Ein flaches Feld mit `ereignisse` braucht `dokumentTyp` als Träger (ein Datensatz je
   Typ, `dokumentFuerTyp`, wie die Patientenverfügung); ein Listen-Unterfeld markiert seine Zeile und trägt keinen. Intern
   läuft `dokumentTyp` über den flachen Pfad, den die Registry `instrumentTyp` nennt. */
function _ereignisAchseErklaerung(e, flach) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
  const hatAus = e.ausgenommen !== undefined, hatEr = e.ereignisse !== undefined;
  if (hatAus === hatEr) return null;
  if (hatAus) return (typeof e.ausgenommen === 'string' && e.ausgenommen.trim() && e.dokumentTyp === undefined) ? { ausgenommen: e.ausgenommen } : null;
  if (!Array.isArray(e.ereignisse) || !e.ereignisse.length || e.ereignisse.some((x) => EREIGNIS_ARTEN.indexOf(x) < 0)) return null;
  const hatTyp = typeof e.dokumentTyp === 'string' && !!e.dokumentTyp.trim();
  if (flach ? !hatTyp : e.dokumentTyp !== undefined) return null;
  return flach ? { ereignisse: e.ereignisse.slice(), instrumentTyp: e.dokumentTyp.trim() } : { ereignisse: e.ereignisse.slice() };
}
function _ereignisAchseEintragFuer(feld) {
  const treffer = ereignisAchseFelderAlle().find(e =>
    e.sektorId === feld.sektorId && e.feldId === feld.feldId && (e.unterFeldId || null) === (feld.unterFeldId || null));
  if (treffer) return treffer;
  /* Ein Feld erklärt seine Ereignis-Achse im Template (16.12.2026, U2-ADR-534): `ereignisAchse` mit genau einem von
     `ausgenommen` (Grund, nicht leer) oder `ereignisse` (aus EREIGNIS_ARTEN, flach dazu `dokumentTyp`). Der Kern nennt dafür
     keinen Feldnamen; eine ungültige Erklärung zählt wie keine. Probe: tests/ereignis-achse-zug1.test.js
     [Ereignis·Template-Erklärung], die Wirkung beim Ereignis [Ereignis·Template-Wirkung]. */
  const erkl = _ereignisAchseErklaerung(feld.ereignisAchse, !feld.unterFeldId);
  if (erkl) return Object.assign({ sektorId: feld.sektorId, feldId: feld.feldId, unterFeldId: feld.unterFeldId || null, ausTemplate: true }, erkl);
  if (!feld.angedockt) return null;
  /* Ein angedocktes Feld OHNE Zeilen-Bezug trifft dieselbe strukturelle Grenze wie seine
     eingebauten Geschwister `erben`, `supportFromThesePersons` und `confidentialityWaiverFor`:
     ohne Zeile gibt es keinen Dokument-Träger, an dem ein Anlass hängen könnte. Das ist Parität —
     dieselbe Grenze, nicht eine zweite. */
  if (!feld.unterFeldId) {
    return { sektorId: feld.sektorId, feldId: feld.feldId, unterFeldId: null, angedockt: true,
      ausgenommen: 'ohne-zeilen-bezug' };
  }
  return { sektorId: feld.sektorId, feldId: feld.feldId, unterFeldId: feld.unterFeldId,
    angedockt: true, ereignisse: EREIGNIS_ACHSE_ANGEDOCKT_STANDARD };
}
function ereignisAchseWaechterFunde() {
  const funde = [];
  for (const feld of _ereignisAlleEntitaetPersonFelder()) {
    if (!_ereignisAchseEintragFuer(feld)) funde.push(feld);
  }
  return funde;
}
/* Die Listen, in denen für `ereignisTyp` etwas zu markieren ist — eingebaute wie angedockte.
   Vor A436 stand hier `vorsorge/vorsorge_instrumente` fest verdrahtet an vier Stellen; das war
   richtig, solange nur eingebaute Felder Ereignisse trugen, und ist es nicht mehr, sobald ein
   Modul ein Personen-Feld mitbringt. */
function _ereignisAchseListen(ereignisTyp) {
  const proListe = new Map();
  const nimm = (e) => {
    if (!e || !e.unterFeldId || !Array.isArray(e.ereignisse)) return;
    if (e.ereignisse.indexOf(ereignisTyp) < 0) return;
    const schluessel = e.sektorId + '|' + e.feldId;
    if (!proListe.has(schluessel)) proListe.set(schluessel, { sektorId: e.sektorId, feldId: e.feldId, unterFeldIds: [] });
    const eintrag = proListe.get(schluessel);
    if (eintrag.unterFeldIds.indexOf(e.unterFeldId) < 0) eintrag.unterFeldIds.push(e.unterFeldId);
  };
  for (const e of ereignisAchseFelderAlle()) nimm(e);
  for (const feld of _ereignisAlleEntitaetPersonFelder()) {
    const e = _ereignisAchseEintragFuer(feld);
    if (feld.angedockt || (e && e.ausTemplate)) nimm(e);
  }
  return [...proListe.values()];
}

// Ampel-Brücke (Konsequenz 1): die Zeit-Feldnamen eines Dokument-Datensatzes sind
// bewusst gleich zum Erinnerungs-Modell, daher rechnet die bestehende Ampel-Logik
// direkt auf einem Dokument. Diese dünne Brücke macht das explizit und gibt der
// Dokument-Ebene einen eigenen, benannten Einstieg (rein Daten, KEINE UI).
function dokumentAmpel(doc, jetzt) {
  return dokumentAmpelStatus(doc, jetzt);
}

/* ── Prüfblatt: Dokument-Liste über alle Bereiche (U2-ADR-014, Stufe 3) ──────
   EINSAMMELN: sammelt ALLE Dokument-Datensätze mit gesetztem gueltigAb über
   data.dokumente[] (alle Bereiche), wendet die Ampel-Brücke (dokumentAmpel)
   an und sortiert rot→gelb→grün (innerhalb der Stufe das Dringlichste/Älteste
   zuerst). AUSGESCHLOSSEN: Datensätze OHNE gueltigAb (z. B. noch undatierte
   vvwiz/pvwiz-Dokumente) und quelle:'erkannt-abgelehnt' (dünne Ablehnungen,
   ohnehin ohne gueltigAb). Dies ist die EINZIGE Quelle des Prüfblatts —
   data.erinnerungen wird hier NICHT mehr gelesen; migrierte Alt-Einträge
   erscheinen über ihren Dokument-Datensatz (quelle:'migration') GENAU EINMAL
   (keine Doppelzählung). Rein, testbar, defensiv — KEINE UI, KEINE Krypto. */
function _prueftermineFaelligAm(doc, status) {
  // „Wieder fällig" aus Rhythmus/Ablauf: ein hartes ablaufDatum übersteuert,
  // sonst Basis (aktualisiertAm/erstelltAm) + Prüf-Intervall (Default 12 Monate).
  // null, wenn weder Ablauf noch Basis vorliegen.
  if (doc.ablaufDatum) return doc.ablaufDatum;
  const basis = status && status.basisDatum;
  const iv = parseInt(doc.pruefIntervallMonate, 10);
  if (!basis || !(iv > 0)) return null;   // ohne gesetztes Intervall keine berechnete Fälligkeit
  return _erDatumPlusMonate(basis, iv);
}
/* B03: ein Standarddokument zeigt seinen Namen in der Anzeigesprache (`dokument.<typ>.name`), solange der gespeicherte Name
   der Katalogname ist, unter dem „Übernehmen“ es angelegt hat (`dokumentAusStandard`). Ein umbenanntes Dokument bleibt, wie
   die Person es genannt hat. `kat` ist der Katalogeintrag des Typs im Bereich des Dokuments (oder undefined). */
function _pruefterminDokumentName(doc, kat) {
  if (kat && doc.name && doc.name === kat.name) return _dokumentTextsatzText(doc.typ, 'name', doc.name);
  // Ohne eigenen Namen nennt die Zeile das Dokument aus dem Katalog, nicht den Bereich (B02-Nachtrag, 05.11.2026).
  if (kat && !doc.name && kat.name) return _dokumentTextsatzText(doc.typ, 'name', kat.name);
  return doc.name;
}
function prueftermineDokumente(jetzt) {
  const reg = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
  const liste = [];
  for (const doc of reg) {
    if (!doc || typeof doc !== 'object') continue;
    if (!doc.gueltigAb) continue;                       // nur datierte Dokumente
    if (doc.quelle === 'erkannt-abgelehnt') continue;   // dünne Ablehnungen nie
    // A463: der Vorlauf ist eine Katalog-Eigenschaft (SEKTOREN), live nachgeschlagen — kein
    // Depotwert, gilt darum auch für Dokumente, die vor diesem Bau angelegt wurden.
    const _kat463 = standardDokumenteFuer(doc.sektorId).find((k) => k && k.typ === doc.typ);
    const st = dokumentAmpel((_kat463 && _kat463.vorlaufTage) ? Object.assign({}, doc, { vorlaufTage: _kat463.vorlaufTage }) : doc, jetzt);
    const sek = SEKTOR_BY_ID[doc.sektorId];
    const name = _pruefterminDokumentName(doc, _kat463) || (sek && sek.label) || STRINGS.prueftermineNamenlos;
    const ereignisAnlaesse = _ereignisAnlaesseFuerZeile(doc);
    if (!st) {
      // Datiert, aber KEIN Rhythmus (und kein Ablauf): erscheint OHNE Ampelstatus (Nachtrag
      // 24.07.). Der Bereich ist das einzige Fenster, durch das jemand von der Funktion erfaehrt;
      // ausgeblendet liesse sie sich nicht kennenlernen. Vivodepot behauptet keine Fälligkeit —
      // es SAGT, dass keine festgelegt ist, statt zu schweigen.
      liste.push({ id: doc.id, name: name, sektorId: doc.sektorId || '', ohneRhythmus: true, ereignisAnlaesse });
      continue;
    }
    liste.push({
      id: doc.id, name: name, sektorId: doc.sektorId || '',
      stufe: st.stufe, text: st.text,
      aktualisiertAm: st.basisDatum, faelligAm: _prueftermineFaelligAm(doc, st),
      ablaufDatum: st.ablaufDatum, tageBis: st.tageBis, ereignisAnlaesse,
    });
  }
  liste.sort(_prueftermineSortierung);
  return liste;
}
/* Die Sortierung steht EINMAL — seit Teil B (17.08.2026) speist nicht mehr nur die
   Dokument-Liste das Prüfblatt, sondern auch die Feld-Liste, und beide gehen durch
   dieselbe Ordnung. Zwei Kopien dieser Regel liefen unweigerlich auseinander. */
function _prueftermineSortierung(a, b) {
  // Zeilen ohne Rhythmus stehen HINTER allen bewerteten (Nachtrag 24.07.).
  if (!!a.ohneRhythmus !== !!b.ohneRhythmus) return a.ohneRhythmus ? 1 : -1;
  if (a.ohneRhythmus) return compareTexts(a.name, b.name);
  const d = _AMPEL_RANG[b.stufe] - _AMPEL_RANG[a.stufe];
  if (d !== 0) return d;
  // gleiche Stufe: ältere Basis (länger her) zuerst; sonst Name alphabetisch
  const ba = a.aktualisiertAm || '9999-12-31', bb = b.aktualisiertAm || '9999-12-31';
  if (ba !== bb) return ba < bb ? -1 : 1;
  return compareTexts(a.name, b.name);
}

/* ════════════════════════════════════════════════════════════════════════
   Teil B — ein Feld mit Gültigkeit erscheint im Prüfblatt
   ────────────────────────────────────────────────────────────────────────
   Glied 1 hatte gemessen: ein angedocktes Datumsfeld schweigt, weil
   `data.dokumente[]` die EINZIGE Quelle des Prüfblatts war. Seit M1
   generisch (U2-ADR-144) weiß ein Feldwert, von wann bis wann er gilt —
   was fehlte, war der zweite Einspeisepunkt.

   DIE ZEILE IST DIESELBE. Ein Feld-Termin trägt dieselbe Form wie ein
   Dokument-Termin (`id`, `name`, `sektorId`, `stufe`, `faelligAm` …) und
   geht durch dieselbe Ampel und dieselbe Sortierung. Eine zweite Zeilenart
   neben der ersten wäre ein zweites Prüfblatt im ersten.

   DIE KENNUNG TRÄGT IHRE HERKUNFT: `feld:<sektorId>:<feldId>`. Ein Feld hat
   keine Dokument-`id`; der Anker musste eine eigene Form bekommen, und die
   Sprung- und Haken-Wege unterscheiden daran, womit sie es zu tun haben.

   DER HAKEN VERLÄNGERT DIE GÜLTIGKEIT NICHT (Produktentscheidung,
   17.08.). Er hält fest, wann zuletzt hingesehen wurde. Damit „einmal
   abgehakt" nicht „für immer still" heißt, merkt er sich AUCH, für welches
   `bis` er galt: ändert sich die Gültigkeit, ist die Bestätigung von
   gestern und die Zeile kommt zurück.
   ════════════════════════════════════════════════════════════════════════ */
const _FELD_TERMIN_PRAEFIX = 'feld:';
function _feldTerminId(sektorId, feldId) { return _FELD_TERMIN_PRAEFIX + sektorId + ':' + feldId; }
function _feldTerminZerlegen(id) {
  const s = String(id || '');
  if (!s.startsWith(_FELD_TERMIN_PRAEFIX)) return null;
  const rest = s.slice(_FELD_TERMIN_PRAEFIX.length);
  const i = rest.indexOf(':');
  if (i < 0) return null;
  return { sektorId: rest.slice(0, i), feldId: rest.slice(i + 1) };
}
/* Die Beschriftung eines Feldes — aus der eingebauten Definition ODER aus einer
   angedockten (`data.feldDefinitionen`). Ohne beides steht seit 07.10.2026 der Name des Bereichs da, nie die Feld-Id
   (Entscheidung „keine technischen Markierungen in der Benutzersicht“): die Zeile bleibt, ihr Termin geht nicht verloren. */
function _bereichNameFuerFeld(sektorId) {
  const s = _sektorAusKatalog(sektorId);   // Katalog, nicht Anzeige: der Name gilt auch für einen ruhenden Bereich
  return (s && s.label) ? String(s.label) : STRINGS.templateAbschnittDefault;   // nie leer, nie die Kennung
}
function _feldTerminName(sektorId, feldId) {
  try {
    // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
    const sek = _sektorAusKatalog(sektorId);
    if (sek && Array.isArray(sek.sektionen)) {
      for (const abschnitt of sek.sektionen) {
        for (const f of (abschnitt.felder || [])) {
          // Ausgabe-Beschriftung vor Eingabe-Beschriftung (U2-ADR-497): „Bescheid vom“ ist nur vor dem Datumsfeld verständlich, als Titel der Zeile nicht.
          if (f && f.id === feldId && f.label) return String(feldAusgabeBeschriftung(f));
        }
      }
    }
    const tpl = (data && Array.isArray(data.feldDefinitionen))
      ? data.feldDefinitionen.find(d => d && d.sektorId === sektorId && d.feldId === feldId) : null;
    if (tpl && tpl.label) return String(tpl.label);
  } catch (e) { /* defensiv */ }
  return _bereichNameFuerFeld(sektorId);
}
/* REIN/testbar: alle Feldwerte mit Gültigkeit als Prüfblatt-Zeilen.
   Ein Feld ohne Gültigkeitsangabe erscheint NICHT — das ist die Zusicherung aus Zug 3
   („wer nie eine Gültigkeit setzt, merkt von diesem Umbau nichts") an ihrer sichtbarsten
   Stelle. Defensiv, wirft nie, keine UI, keine Krypto. */
function prueftermineFelder(jetzt) {
  const liste = [];
  try {
    const g = (data && data.feldGueltigkeit && typeof data.feldGueltigkeit === 'object') ? data.feldGueltigkeit : null;
    if (!g) return liste;
    for (const sektorId of Object.keys(g)) {
      const proBereich = g[sektorId];
      if (!proBereich || typeof proBereich !== 'object') continue;
      for (const feldId of Object.keys(proBereich)) {
        const e = proBereich[feldId];
        if (!e || typeof e !== 'object') continue;
        const gueltig = feldGueltigkeitLesen(sektorId, feldId);
        if (!gueltig) continue;                              // keine brauchbare Angabe → keine Zeile
        // Abgehakt UND die Gültigkeit ist seither unverändert → still. Ändert sie sich,
        // gilt die Bestätigung nicht mehr (sonst hiesse „einmal abgehakt" „für immer still").
        if (e.geprueftAm && String(e.geprueftFuer || '') === String(gueltig.bis || '')) continue;
        // DIESELBE Ampel wie beim Dokument, nicht eine zweite daneben: das „gültig ab" ist die
        // Basis, das „gültig bis" das harte Ablaufdatum.
        // A463: derselbe live nachgeschlagene Vorlauf wie bei prueftermineDokumente — ein Feld,
        // das über standardDokumente[].felder an einen Katalog-Eintrag hängt, erbt dessen Vorlauf.
        const _kat463f = (standardDokumenteFuer(sektorId) || [])
          .find((k) => k && Array.isArray(k.felder) && k.felder.some((f) => f && f.feldId === feldId));
        const pseudo = { gueltigAb: gueltig.von || gueltig.bis, ablaufDatum: gueltig.bis || null,
          vorlaufTage: (_kat463f && _kat463f.vorlaufTage) || undefined };
        const st = dokumentAmpel(pseudo, jetzt);
        const name = _feldTerminName(sektorId, feldId);
        const id = _feldTerminId(sektorId, feldId);
        const _selbst = !!(feldGueltigkeitHerkunft(sektorId, feldId) || {}).selbst;
        const _stelle = _gueltigkeitHerkunftStelle(sektorId, feldId);
        if (!st) { liste.push({ id, name, sektorId, ohneRhythmus: true, ereignisAnlaesse: [], ausFeld: true, selbstEingetragen: _selbst, herkunftStelle: _stelle }); continue; }
        liste.push({
          id, name, sektorId, ausFeld: true,
          // M1 Zug 6: die Zeile SAGT, woher die Frist kommt. Der Wortlaut dafür ist Vorschlag
          // und steht im Satz; das Modell trägt nur die Tatsache.
          selbstEingetragen: !!(feldGueltigkeitHerkunft(sektorId, feldId) || {}).selbst, herkunftStelle: _stelle,
          stufe: st.stufe, text: st.text,
          aktualisiertAm: e.geprueftAm || null, faelligAm: _prueftermineFaelligAm(pseudo, st),
          ablaufDatum: st.ablaufDatum, tageBis: st.tageBis, ereignisAnlaesse: [],
        });
      }
    }
    /* Schnitt Glied 3 (22.08.2026, A448, U2-ADR-161) — fünf vormals skalare Felder
       (ausweis/aufenthaltstitel/krankenkassenkarte/schwerbehindertenausweis/elefand) sind
       mehrwertig geworden; `feldGueltigkeit` kennt nur EINEN Wert je (sektorId,feldId) und kann
       das nicht mehr tragen. EIN Prüftermin je Eintrag, der ein `gueltig` trägt — Prüfstein 3
       verlangt zwei Nummern nebeneinander, also auch zwei Termine nebeneinander, nicht einen.
       Die „abgehakt"-Markierung liegt direkt am Eintrag (`geprueftAm`/`geprueftFuer`), es gibt
       keine zweite Ablage dafür wie bei `feldGueltigkeit`.
       Nur Gruppen, deren Liste das Produkt anbietet (29.10.2026, U2-ADR-421 §9): ein Bereich, den es nicht führt, kann keinen
       Eintrag tragen. Sonst gilt, was die Bereichsansicht zeigt (30.10.2026, Befund PRUEFTERMINE-EINTRAG-OHNE-TERMIN): ein Feld,
       das es nicht anbietet, erscheint mit Einträgen ruhend (`feldSichtbar`) und erinnert dann auch an deren Ablauf; ohne Einträge
       ist es nicht zu sehen und wird nicht gelesen. */
    const _angeboteneBereiche = new Set(bereicheAlle().map((b) => b.id));
    for (const kat of _KORB1_GRUPPEN) {
      if (!kat.gueltigUnterfeld) continue;               // nur Gruppen mit Gültigkeits-Unterfeld
      if (!_angeboteneBereiche.has(kat.sektor)) continue;
      const sd = data && data.sektoren && data.sektoren[kat.sektor];
      if (!feldSichtbar(feldDefFuer(kat.sektor, kat.neu), sd || {}, bereichFelder(kat.sektor))) continue;
      const eintraege = sd && Array.isArray(sd[kat.neu]) ? sd[kat.neu] : [];
      const _katVorlauf = (standardDokumenteFuer(kat.sektor) || [])
        .find((k) => k && Array.isArray(k.felder) && k.felder.some((f) => f && f.feldId === kat.neu && f.unterfeldId === kat.gueltigUnterfeld));
      eintraege.forEach((eintrag, idx) => {
        if (!eintrag || typeof eintrag !== 'object') return;
        const bis = (typeof eintrag[kat.gueltigUnterfeld] === 'string' && eintrag[kat.gueltigUnterfeld]) ? eintrag[kat.gueltigUnterfeld] : null;
        if (!bis) return;                                  // kein Wert -> keine Zeile (dieselbe Zusicherung)
        if (eintrag.geprueftAm && String(eintrag.geprueftFuer || '') === bis) return;
        const pseudo = { gueltigAb: _eigenerWert(eintrag, kat.abUnterfeld) || bis, ablaufDatum: bis,
          vorlaufTage: (_katVorlauf && _katVorlauf.vorlaufTage) || undefined };
        const st = dokumentAmpel(pseudo, jetzt);
        const basisName = _feldTerminName(kat.sektor, kat.neu);
        const name = (typeof eintrag.system === 'string' && eintrag.system.trim())
          ? basisName + ' — ' + eintrag.system.trim() : basisName;
        const id = _feldTerminId(kat.sektor, kat.neu) + ':' + idx;
        if (!st) { liste.push({ id, name, sektorId: kat.sektor, ohneRhythmus: true, ereignisAnlaesse: [], ausFeld: true, selbstEingetragen: true }); return; }
        liste.push({
          id, name, sektorId: kat.sektor, ausFeld: true, selbstEingetragen: true,
          stufe: st.stufe, text: st.text,
          aktualisiertAm: eintrag.geprueftAm || null, faelligAm: _prueftermineFaelligAm(pseudo, st),
          ablaufDatum: st.ablaufDatum, tageBis: st.tageBis, ereignisAnlaesse: [],
        });
      });
    }
  } catch (e) { /* defensiv */ }
  liste.sort(_prueftermineSortierung);
  return liste;
}
/* ══ FRISTEN IM PRÜFBLATT (Kreise-Laufzettel Posten 3, 21.08.2026) ════════════════════
   Eine Frist, die nirgends erscheint, ist keine. Sie gehört an die Stelle, an der die
   Bürgerin nachsieht, worauf sie achten muss — dieselbe Liste wie die Prüftermine.

   SIE IST ABER KEIN PRÜFTERMIN, und die Zeile sagt das: `istFrist` trägt die Unterscheidung
   ins Modell, damit die Anzeige „Frist abgelaufen seit" sagen kann statt „erneuern". Der
   Wortlaut ist NICHT neu erfunden — er steht seit dem Erbfall-Blatt im Haus
   (`STRINGS.fristAbgelaufen` / `fristFaelligAm`).

   KEIN HAKEN „GEPRÜFT". Ein Prüftermin wird abgehakt und kommt wieder; eine Frist verstreicht
   ein einziges Mal. Ein Haken daran wäre ein Bedienelement, das etwas verspricht, was es nicht
   halten kann. */
function prueftermineFristen(jetzt) {
  const liste = [];
  try {
    const d = (data && data.sektoren && typeof data.sektoren === 'object') ? data.sektoren : null;
    if (!d) return liste;
    for (const sektorId of Object.keys(d)) {
      const proBereich = d[sektorId];
      if (!proBereich || typeof proBereich !== 'object') continue;
      for (const feldId of Object.keys(proBereich)) {
        if (!feldHatMarke(sektorId, feldId, 'frist')) continue;
        const wert = proBereich[feldId];
        if (typeof wert !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(wert)) continue;   // ohne Datum keine Frist
        /* A419 Weg 2 (21.08.2026): DIE MARKE ALLEIN REICHT HIER NICHT. Trägt das Feld das Ende
           der Frist (Weg 1, A420), ist sein Wert die Fälligkeit. Trägt es ihren ANFANG, wäre
           genau das falsch — das Bescheid-Datum stünde als „Frist fällig am“ im Prüfblatt. Die
           deklarative Regel am Feld rechnet um; ohne Regel bleibt es beim Wert. */
        const _fristDef = feldDefFuer(sektorId, feldId);
        /* Die Rechtsraum-Überlagerung geht vor die Feldregel, wie im Feldhinweis (_fristHinweisFuerFeld), Nachtrag 13.12.2026. */
        const _fristRegel = _rechtsraumFristRegel(sektorId + '.' + feldId) || feldFristRegelPruefen(_fristDef && _fristDef.fristRegel).regel;
        const faellig = _fristRegel
          ? _fristDauerRechner(_fristRegel.dauer)(_fristRegel.abFeld ? proBereich[_fristRegel.abFeld] : wert)
          : wert;
        if (!faellig) continue;
        const st = dokumentAmpel({ ablaufDatum: faellig }, jetzt);
        if (!st) continue;
        liste.push({
          id: _feldTerminId(sektorId, feldId), name: _feldTerminName(sektorId, feldId),
          sektorId, ausFeld: true, istFrist: true, ereignisAnlaesse: [],
          stufe: st.stufe, text: st.text,
          faelligAm: faellig, ablaufDatum: faellig, tageBis: st.tageBis,
          aktualisiertAm: null, selbstEingetragen: true,
        });
      }
    }
  } catch (e) { /* defensiv — eine Frist darf das Prüfblatt nie brechen */ }
  liste.sort(_prueftermineSortierung);
  return liste;
}

/* ══ ABLAUFDATEN IN LISTENZEILEN (Kreise-Laufzettel Posten 5, 21.08.2026) ═════════════
   `kreditkarten[].karte_gueltig` und `weitere_wohnungen[].mietvertrag_befristet_bis` tragen
   ihre Marke wieder — und sie wirkt hier, ohne `data.feldGueltigkeit` anzufassen.

   DER SCHLÜSSELRAUM WIRD NICHT BETRETEN, und das ist der ganze Unterschied zu A320: die Zeile
   TRÄGT ihr Datum, und sie trägt seit A319 eine stabile `id`. Der Prüftermin wird daraus
   gelesen statt den Wert an einen zweiten Ort umzuziehen. Kein neuer Schlüssel, keine
   Migrationsstufe, kein Datenverlust — und die Namensgleichheit zweier Wohnungen, die den
   flachen Schlüsselraum unbrauchbar machte, ist gegenstandslos.

   GENERISCH ÜBER DIE MARKE, nicht über die zwei Feldnamen: ein drittes Listen-Unterfeld mit
   `laeuftAb` erscheint hier von selbst. Namenswissen im Kern ist genau die Häufung, die A294
   aufgelöst hat. */
function _zeilenBezeichnung(zeile, feldDef) {
  /* Woran die Bürgerin ihre Zeile erkennt: das erste Text-Unterfeld mit Wert. Für Karten ist
     das der Kartenname, für Wohnungen die Strasse. Kein Namenswissen, keine Sonderliste. */
  for (const uf of (feldDef.unterFelder || [])) {
    if (uf.typ !== 'text' || uf.marken) continue;
    const w = zeile && zeile[uf.id];
    if (typeof w === 'string' && w.trim()) return w.trim().slice(0, 60);
  }
  return null;
}

function prueftermineZeilen(jetzt) {
  const liste = [];
  try {
    if (!data || !data.sektoren) return liste;
    for (const sek of bereicheAlle()) {
      const sektorDaten = data.sektoren[sek.id];
      if (!sektorDaten || typeof sektorDaten !== 'object') continue;
      for (const feldDef of sek.sektionen.flatMap((s2) => s2.felder || [])) {
        if (feldDef.typ !== 'liste') continue;
        const marken = (feldDef.unterFelder || []).filter((uf) => Array.isArray(uf.marken) && uf.marken.includes('laeuftAb'));
        if (!marken.length) continue;
        const zeilen = Array.isArray(sektorDaten[feldDef.id]) ? sektorDaten[feldDef.id] : [];
        for (const zeile of zeilen) {
          if (!zeile || typeof zeile !== 'object') continue;
          for (const uf of marken) {
            const wert = zeile[uf.id];
            if (typeof wert !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(wert)) continue;
            const st = dokumentAmpel({ ablaufDatum: wert }, jetzt);
            if (!st) continue;
            const bezeichnung = _zeilenBezeichnung(zeile, feldDef);
            const name = feldDef.label
              + (bezeichnung ? ' · ' + bezeichnung : '')
              + ' — ' + feldAusgabeBeschriftung(uf);
            liste.push({
              /* Die Kennung trägt die ZEILEN-id, nicht ihre Position: eine umsortierte Liste
                 darf den Termin nicht auf eine andere Karte zeigen lassen. */
              id: 'zeile:' + sek.id + ':' + feldDef.id + ':' + (zeile.id || '?') + ':' + uf.id,
              name, sektorId: sek.id, ausFeld: true, ausZeile: true, ereignisAnlaesse: [],
              stufe: st.stufe, text: st.text,
              faelligAm: wert, ablaufDatum: wert, tageBis: st.tageBis,
              aktualisiertAm: null, selbstEingetragen: true,
            });
          }
        }
      }
    }
  } catch (e) { /* defensiv — eine Zeile darf das Prüfblatt nie brechen */ }
  liste.sort(_prueftermineSortierung);
  return liste;
}

/* ══ ÜBERGABE ZUR VOLLJÄHRIGKEIT (27.09.2026, Verwahrung) ═══════════════════════════════
   Der einzige Termin für die Übergabe eines verwalteten Sub-Depots: der Geburtstag, an dem die
   vertretene Person volljährig wird, genau aus ihrem Geburtsdatum — der erste Tag, an dem personAlter `volljaehrigAb` ergibt
   (am 29.02. Geborene in Nichtschaltjahren am 01.03., wie die Kinder-Liste rechnet). Kein anderer
   Stichtag, kein Termin ohne volles Geburtsdatum. Er steht, bis das Sub-Depot abgegeben ist.
   Gehalten von tests/uebergabe-volljaehrigkeit-termin.test.js. */
function _volljaehrigAm(birthDate) {
  const g = _datumTeile(birthDate), ab = _volljaehrigAb();
  if (!g || ab == null) return null;   // ohne Altersgrenze im Rechtsraum kein Termin
  const y = g.y + ab;
  const schalt = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const mo = (g.mo === 2 && g.d === 29 && !schalt) ? 3 : g.mo;
  const d = (g.mo === 2 && g.d === 29 && !schalt) ? 1 : g.d;
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
