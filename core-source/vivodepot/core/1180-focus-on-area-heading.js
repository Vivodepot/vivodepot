
// Posten 52, Teil 2 (02.08.2026): der Bereichswechsel ist eine SPA-Navigation, kein echter
// Seitenwechsel — ohne eigenes Zutun bemerkt eine Screenreader-Nutzerin ihn nicht, die neue
// <h1> allein hilft nicht. Fokus auf die frische Überschrift verschieben macht den Wechsel
// hörbar (Screenreader kündigen ein fokussiertes Element an) — dasselbe Muster wie „focus
// management" bei jeder SPA-Routenänderung. `tabindex="-1"`, weil eine Überschrift von sich
// aus nicht fokussierbar ist; `preventScroll`, weil renderContent() den Scroll bereits selbst
// zurücksetzt (inhaltNachObenScrollen) und ein zweiter, hier ausgelöster Sprung ihn nur stören
// würde. NUR bei echter Sektor-Navigation aufgerufen (oeffneSektor), nicht bei jedem
// renderContent()-Re-Render — sonst risse ein Feld-Speichern mitten in der Eingabe den Fokus weg.
function fokusAufBereichsUeberschrift() {
  const h1 = document.querySelector('#content .bereich-kopf h1');
  if (!h1) return;
  if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
  try { h1.focus({ preventScroll: true }); } catch (_) { try { h1.focus(); } catch (__) {} }
}

function oeffneSektor(sektorId) {
  leaveQuickViewIfOpen();   // T13: sonst bleibt die Lesesicht stehen
  bearbeitungSpeichern();   // offene Edits vor dem Wechsel sichern
  aktiverSektorId = sektorId;
  aktiveAnsicht = 'sektor';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
  fokusAufBereichsUeberschrift();
}

function oeffneVerwaltung() {
  bearbeitungSpeichern();
  aktiveAnsicht = 'verwaltung';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}

// U2-ADR-174 Teilprojekt 2, Task 4: die Eintragen-Übersicht (Karten-Raster, Task 2) als eigene
// Ansicht öffnen — Vorbild oeffneVerwaltung() direkt darüber. Der Bottom-Tab „Eintragen" rief
// bisher oeffneSektor(bereicheAlle()[0].id) direkt auf (Task 3); dieser Umweg über einen ersten
// Bereich entfällt jetzt zugunsten der Übersicht.
function oeffneEintragenUebersicht() {
  bearbeitungSpeichern();
  aktiveAnsicht = 'kartenraster';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}

// U2-ADR-012: ein Situationsblatt öffnen.
function oeffneSituation(situationId) {
  bearbeitungSpeichern();   // offene Edits vor dem Wechsel sichern
  aktiveSituationId = situationId;
  aktiveAnsicht = 'situation';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}

/* ── Wizard-Maschine (Teil 2) — EINE generische Maschine, getragen von der WIZARDS-
   Registry ───────────────────────────────────────────────────────────────────────
   Keine vier copy-paste-Wizards: wizardLauf(wizardId) lädt eine deklarative Definition
   und führt sie Schritt für Schritt. Ziel ist generisch ({ sektor } ODER { situation });
   der Setter dispatcht auf sektorFeldSetzen bzw. situationFeldSetzen — exakt die Pfade
   der manuellen Eingabe, KEIN paralleles Datenmodell. Auto-Save pro Schritt (Zurück/
   Weiter/Abbrechen/Fertig sichern den aktuellen Schritt), Abbrechen führt über
   geheZuZuhause zurück (der im Cognitive Walkthrough vermisste Ausstieg), Wiedereintritt
   liest vorhandene Werte vor. Reiner, testbarer Kern (wizardSchrittSetzen / wizardHatDaten
   / wizardFortschritt) getrennt von der DOM-Verdrahtung. */

// Effektives Ziel EINES Schritts: ein schritt-eigenes `ziel` überschreibt das Wizard-Standardziel
// (`def.ziel`). So kann EIN Wizard in MEHRERE Bereiche schreiben (z. B. srwiz: B8 + B2; erbwiz:
// B8 + B4), ohne paralleles Datenmodell — jeder Schritt nutzt weiterhin denselben gestempelten
// Pfad (sektorFeldSetzen/situationFeldSetzen). Schritte ohne eigenes `ziel` erben das Standardziel,
// daher sind bestehende Wizards (gebwiz/vvwiz/pvwiz) unberührt.
function wizardSchrittZiel(def, schritt) {
  return (schritt && schritt.ziel) ? schritt.ziel : (def && def.ziel);
}
// Finding 13 (Transparenz): die DISTINKTEN Zielbereiche eines Wizards, in Schritt-Reihenfolge — die
// Bürger-Labels, in die der Wizard einträgt (bereichsübergreifend, feste Ziele je Schritt). Reine
// Lese-Ableitung aus den Schritt-Zielen; Situations-Ziele tragen ihren Situations-Titel.
function wizardZielBereichNamen(def) {
  const namen = [], gesehen = new Set();
  for (const s of (def && Array.isArray(def.schritte) ? def.schritte : [])) {
    const ziel = wizardSchrittZiel(def, s);
    let label = null;
    if (ziel && ziel.sektor && SEKTOR_BY_ID[ziel.sektor]) label = SEKTOR_BY_ID[ziel.sektor].label;
    else if (ziel && ziel.situation && typeof SITUATION_BY_ID !== 'undefined' && SITUATION_BY_ID[ziel.situation]) label = SITUATION_BY_ID[ziel.situation].titel;
    if (label && !gesehen.has(label)) { gesehen.add(label); namen.push(label); }
  }
  return namen;
}
// Liest die Daten-Tasche EINES Ziels (read-only) — Sektor- oder Situations-Namespace.
function wizardTascheLesen(ziel) {
  if (!ziel) return {};
  // Listen-Ziel: die Zeile SELBST ist die Tasche. Damit lesen Vorbelegung und Wiedereintritt
  // (wizardHatDaten → „bearbeiten" statt „erstellen") aus genau dem Ort, in den geschrieben wird.
  // Liefe das auseinander, begaenne die Buergerin nach dem Schliessen wieder bei Schritt 1.
  if (ziel.liste) {
    const liste = (data && data.sektoren && data.sektoren[ziel.sektor] && data.sektoren[ziel.sektor][ziel.liste]) || [];
    return liste.find(r => r && instrumentTypeOf(r) === ziel.instrument) || {};
  }
  if (ziel.sektor)    return (data && data.sektoren    && data.sektoren[ziel.sektor])       || {};
  if (ziel.situation) return (data && data.situationen && data.situationen[ziel.situation]) || {};
  return {};
}
// Welche Daten-Tasche füllt dieser Wizard standardmäßig? Read-only für Vorbelegung/Wiedereintritt.
function wizardZielLesen(def) {
  return wizardTascheLesen(def && def.ziel);
}
// Schreibt EIN Feld an das (ggf. schritt-eigene) Ziel — derselbe gestempelte Pfad wie die manuelle
// Eingabe. `schritt` ist optional; ohne ihn gilt das Wizard-Standardziel (Rückwärtskompatibilität).
// M2 (M2/S4, 09.08.2026): der Stempel trägt jetzt, WOHER ein Eintrag kam — additiv
// am bestehenden Provenance-Mechanismus (U2-ADR-005), der bisher nur 'import' markierte
// (importAnwenden) und Wizard-Einträge von manuellen nicht unterschied. Kein Schema-Bump: die
// Kernfelder (akteur/eigenschaft/zeitpunkt) bleiben unverändert, `eingabeArt`/`wizardId` sind
// zusätzliche, additive Stempel-Felder über den bereits vorhandenen `extra`-Mechanismus
// (provenancEintrag Zeile ~16405). Ein rein manueller Eintrag trägt weiterhin KEIN eingabeArt —
// „manuell" bleibt implizit über Abwesenheit, wie 'import' es vorher schon war.
function wizardZielSetzen(def, feldId, wert, schritt) {
  const ziel = wizardSchrittZiel(def, schritt);
  if (!ziel) throw _kennungsFehler('wizard-ohne-ziel', '', def && def.id);
  const _extra = { eingabeArt: 'wizard', wizardId: def && def.id };
  // U2-ADR-096 Block E: DRITTES Ziel neben sektor und situation — eine LISTEN-ZEILE, adressiert
  // ueber { sektor, liste, typ }. Das ist die Schreibseite der Adressierung, deren Leseseite der
  // Selektor `liste:<listeId>:<typwert>:<unterfeldId>` schon war. Vorher konnte ein Wizard nur
  // flach in einen Sektor schreiben — deshalb schrieb kiwiz seine ki_*-Werte nach `verwaltung`,
  // waehrend dieselben ids als Unterfelder in `vorsorge` lebten: gespeichert, aber nirgends
  // darstellbar oder korrigierbar. Ein Ort, nicht zwei.
  // U2-ADR-104: VIERTE Zielform — { sektor, liste, unterfeld } — fuer Listen OHNE typ-Diskriminante.
  // Die dritte Form oben adressiert „DIE Zeile des Typs" (Instrumente: je Typ genau eine). Listen wie
  // `voroperationen` haben keinen Typ; dort ist „die Zeile" die ERSTE, und der Wizard legt sie an.
  // WARUM ueberhaupt: `voroperationen`/`familienanamnese` sind mit U2-ADR-104 Listen. Der anamwiz
  // schrieb sie ueber `sektorFeldSetzen` — nach der Konvertierung haette der String die Liste
  // ueberschrieben und `_listeOder` ihn beim naechsten Listen-Klick wortlos verworfen.
  if (ziel.liste && ziel.unterfeld) return wizardListenErsteZeileSetzen(ziel, wert, _extra);
  if (ziel.liste)     return wizardListenZeileSetzen(ziel, feldId, wert, _extra);
  if (ziel.sektor)    return sektorFeldSetzen(ziel.sektor, feldId, wert, _extra);
  if (ziel.situation) return situationFeldSetzen(ziel.situation, feldId, wert, _extra);
  throw _kennungsFehler('wizard-ziel-unbekannt', '', def && def.id);
}
/* Schreibt EIN Unterfeld in DIE Zeile des Typs — und legt sie beim ersten Wert an.
   „DIE Zeile" ist nur dann wohldefiniert, wenn der Typ einzigartig ist; fuer mehrfache Typen
   (z. B. Vollmacht: es kann mehrere geben) waere „welche denn?" unbeantwortbar. Der Aufruf
   verlangt das deshalb ausdruecklich, statt still die erste zu nehmen — stilles Raten an dieser
   Stelle waere genau die Klasse Fehler, die dieser Umbau beseitigt. */
// M2: `extra` additiv durchgereicht — nur an den ANLAGE-Zweig (listenEintragHinzufuegen kennt
// extra bereits). Der Aktualisieren-Zweig stempelt schon vor diesem Auftrag gar nicht (bestehende
// Asymmetrie, hier nicht angefasst — s. Bericht).
// „pvwiz und die ADR-Kollision" (10.08.2026), Zug 1 — legt bei wizardAbschluss()
// GENERISCH die Zeile eines Listen-Ziels an, ohne ein Unterfeld zu setzen. Ersetzt die vorherige
// pvwiz-Sonderlösung, die NUR griff, wenn zufällig der Organspende-Schritt beantwortet wurde
// (W-8 Zug 3) — jeder BMJ-Schritt, nicht nur einer, soll die Zeile auslösen können. Idempotent
// (Dedup-by-typ wie wizardListenZeileSetzen); no-op ohne liste/typ (z. B. kiwiz braucht das nicht,
// dessen Schritte legen die Zeile ohnehin beim ersten Wert an).
function _wizardZielZeileSicherstellen(ziel, extra) {
  if (!ziel || !ziel.liste || !ziel.instrument) return;
  const liste = _listeOder(ziel.sektor, ziel.liste);
  if (liste.some(r => r && instrumentTypeOf(r) === ziel.instrument)) return;
  listenEintragHinzufuegen(ziel.sektor, ziel.liste, newInstrumentRow(ziel.instrument), extra);
}
function wizardListenZeileSetzen(ziel, feldId, wert, extra) {
  return instrumentRowSet(ziel.sektor, ziel.liste, ziel.instrument, feldId, wert, extra);
}
// The one row of a kind that a person can have only once: made with the first value, completed afterwards.
function instrumentRowSet(sektorId, listeId, type, feldId, wert, extra) {
  if (!_instrumentEinzigartig(type)) {
    throw _kennungsFehler('wizard-listentyp-nicht-einzigartig', '', type);
  }
  const liste = _listeOder(sektorId, listeId);
  const i = liste.findIndex(r => r && instrumentTypeOf(r) === type);
  if (i < 0) return listenEintragHinzufuegen(sektorId, listeId, newInstrumentRow(type, { [feldId]: wert }), extra);
  const neu = Object.assign({}, liste[i], { [feldId]: wert });
  return listenEintragAktualisieren(sektorId, listeId, i, neu);
}
/* U2-ADR-104 — dieselbe Idee ohne Typ-Diskriminante: die ERSTE Zeile, angelegt beim ersten Wert.
   BENANNTE GRENZE, damit sie niemand fuer eine geloeste Frage haelt: der Wizard stellt EINE Frage
   („Welche Operationen hatten Sie?") und bekommt EINE Antwort — er fuellt also die erste Zeile, nicht
   N Zeilen. Wer mehrere Eingriffe hat, traegt die weiteren im Listen-Editor des Bereichs nach.
   Das ist kein Datenverlust (der Wert steht vollstaendig in der ersten Zeile) und keine Verschlechterung
   gegenueber vorher (da stand alles in EINEM Freitextfeld) — aber es ist auch nicht die Endform.
   Ein wiederholbarer Wizard-Schritt („noch einer?") waere sie; den gibt es im Rahmen heute nicht. */
// M2: `extra` additiv durchgereicht, dieselbe Einschränkung wie wizardListenZeileSetzen.
function wizardListenErsteZeileSetzen(ziel, wert, extra) {
  const liste = _listeOder(ziel.sektor, ziel.liste);
  if (!liste.length) return listenEintragHinzufuegen(ziel.sektor, ziel.liste, { [ziel.unterfeld]: wert }, extra);
  const neu = Object.assign({}, liste[0], { [ziel.unterfeld]: wert });
  return listenEintragAktualisieren(ziel.sektor, ziel.liste, 0, neu);
}
/* U2-ADR-102 — ein Schritt, dessen Antwort durch eine Untersagung gegenstandslos ist, wird
   nicht gestellt. Die Bedingung liest aus DERSELBEN Tasche, in die der Schritt schreibt
   (wizardSchrittZiel → wizardTascheLesen), also aus dem Wert, den der vorige Schritt gerade
   gesetzt hat — kein zweiter Wahrheitspunkt. Negativ-Form wie überall: unterdrückt wird nur,
   was der Datensatz aktiv zurückgenommen hat, nie was bloß unbeantwortet ist. */
/* TOR-IN-DER-DEFINITION (26.09.2026): das Tor eines Schritts ist das `verborgenWenn` der DEFINITION des Felds, in das er schreibt —
   das Bereichsfeld (bzw. das Unterfeld der Ziel-Liste), und nur wo es keins gibt (die PV-Felder, deren Definition das Dokumentmodul
   ist), das Feld des Schritts selbst. Ein Schritt trägt kein eigenes Tor mehr: stand es nur hier, kannten Listen-Editor, Datensatz,
   Export und Sub-Depot es nicht (Befund DATENSATZ-ROH, 25.09.). Wächter: tests/tor-in-der-definition.test.js (G4). */
function wizardSchrittTor(def, schritt) {
  const feld = schritt && schritt.feld;
  if (!feld || !feld.id) return null;
  const ziel = wizardSchrittZiel(def, schritt) || {};
  let quelle = null;
  if (ziel.sektor) {
    if (ziel.liste) {
      const liste = _feldDef(ziel.sektor, ziel.liste);
      quelle = ((liste && liste.unterFelder) || []).find((u) => u && u.id === feld.id) || null;
    } else quelle = _feldDef(ziel.sektor, feld.id) || null;
  }
  const tor = quelle ? quelle.verborgenWenn : feld.verborgenWenn;
  return (tor && typeof tor === 'object') ? tor : null;
}
function wizardSchrittVerborgen(def, schritt) {
  if (wizardSchrittOhneVerweis(def, schritt)) return true;
  const b = wizardSchrittTor(def, schritt);
  if (!b) return false;
  const tasche = wizardTascheLesen(wizardSchrittZiel(def, schritt)) || {};
  return verborgenWennTrifft(b, tasche);
}
/* DATENSATZ-ROH (25.09.2026): die Auswertung eines Assistenten-Tors (`daten` ist die Tasche des Schritts). Ausgaben prüfen nicht
   hiermit, sondern mit `feldSichtbar` samt Geltungsbereich (Befund DATENSATZ-VERBORGENE-WERTE, 03.11.2026): dieses halbe Tor kennt
   weder `sichtbarWenn` noch verborgene Torfelder. Wo es noch gerufen wird, steht auf einer Positivliste eines Wächters der Suite. */
function verborgenWennTrifft(b, daten) {
  if (!b || typeof b !== 'object') return false;
  const ist = daten ? daten[b.feld] : undefined;
  const liste = Array.isArray(b.wert);
  if (liste ? b.wert.includes(ist) : ist === b.wert) return true;
  return !verborgenWennWertBelegt(ist) && (liste ? b.wert.includes('') : b.wert === '');   // fehlend und leer treffen den Wert ''
}
// Trägt die Diskriminante einen Wert? (Abnahme v998, Fund 7: das Tor kennt „verborgen solange leer“ als den Wert '')
function verborgenWennWertBelegt(roh) { return !(roh === undefined || roh === null || roh === ''); }
/* ── `verborgenWennKeinVerweis` (A247, Glied 1 der Abwesenheitskette, 15.08.2026) ──
   Der Nachbar oben unterdrückt, was eine VORHERIGE ANTWORT gegenstandslos gemacht
   hat — Negativ-Form, aus gutem Grund: „noch nicht beantwortet" ist kein Anlass,
   eine Frage wegzulassen.

   Hier liegt der Fall anders, und die Abweichung gehört benannt statt versteckt.
   Die Frage „Haben Sie den Inhalt mit der bevollmächtigten Person besprochen?"
   setzt voraus, dass es eine solche Person GIBT. Ohne Verweis ist sie nicht
   unbeantwortet, sondern sinnlos — sie fragt nach einer Beziehung zu niemandem.
   Das ist eine Produktentscheidung vom 15.08. („Der Schritt erscheint nur, wenn es
   überhaupt einen Verweis gibt … Ohne Verweis ist die Frage sinnlos").

   WARUM EIN ZWEITER MECHANISMUS UND NICHT `verborgenWenn`: der liest ein FLACHES
   Feld aus derselben Tasche, in die der Schritt schreibt. Die beiden Verweise
   (`authorizedPersons`, `proposedPerson`) sind aber UNTERFELDER der Liste
   `provisionInstruments` — gemessen, nicht angenommen. Kein Wert von
   `verborgenWenn` kann sie erreichen. Der Zusatz ist darum die kleinste Form,
   die die Frage beantwortet (U2-ADR-025), und er bleibt bewusst eng: EINE Liste,
   EIN Unterfeld, gesucht wird nur „trägt irgendeine Zeile hier etwas".

   Keine Typ-Diskriminante: eine Vorsorgevollmacht-Zeile ohne Bevollmächtigte und
   eine Betreuungsverfügungs-Zeile mit vorgeschlagener Person unterscheiden sich
   bereits durch das Unterfeld selbst — `authorizedPersons` steht nur an der
   einen, `proposedPerson` nur an der anderen Zeilenart. */
function wizardSchrittOhneVerweis(def, schritt) {
  const v = schritt && schritt.verborgenWennKeinVerweis;
  if (!v || typeof v !== 'object') return false;
  const ziel = wizardSchrittZiel(def, schritt) || {};
  const liste = _listeOder(ziel.sektor, v.liste);
  return !liste.some((zeile) => {
    const wert = zeile && zeile[v.unterfeld];
    if (Array.isArray(wert)) return wert.length > 0;
    return wert !== undefined && wert !== null && String(wert).trim() !== '';
  });
}
// Indizes der Schritte, die gerade GESTELLT werden. Der Schrittzähler, die Navigation und
// der Balken lesen alle hieraus — sonst behauptete „von 12" wieder mehr, als geschieht.
function wizardSichtbareIndizes(def) {
  const alle = (def && Array.isArray(def.schritte)) ? def.schritte : [];
  const raus = [];
  for (let i = 0; i < alle.length; i++) if (!wizardSchrittVerborgen(def, alle[i])) raus.push(i);
  // Sicherheitsnetz: verbärge eine Fehlkonfiguration ALLE Schritte, bliebe der erste stehen.
  // Ein Wizard ohne einen einzigen Schritt hätte keinen Ort, an dem man ihn korrigieren kann.
  return raus.length ? raus : (alle.length ? [0] : []);
}
// Fortschritts-Mathematik (reine Funktion): „Schritt X von Y" + Prozent für den Balken.
// Gezählt werden NUR die sichtbaren Schritte, und `index` wird unter ihnen verortet.
function wizardFortschritt(def, index) {
  const sichtbar = wizardSichtbareIndizes(def);
  const gesamt = sichtbar.length;
  if (!gesamt) return { schritt: 0, gesamt: 0 };
  const i = Math.min(Math.max(index | 0, 0), Math.max(((def.schritte || []).length) - 1, 0));
  let pos = sichtbar.indexOf(i);
  // Steht der Zeiger auf einem verborgenen Schritt (Umschalten mitten im Lauf), zählt der
  // nächste sichtbare — nicht 0, das läse sich wie „noch nicht begonnen".
  if (pos < 0) { pos = sichtbar.findIndex(x => x >= i); if (pos < 0) pos = gesamt - 1; }
  return { schritt: pos + 1, gesamt };
}
// Wiedereintritt-Erkennung: trägt das Ziel schon einen der Schritt-Werte? → Startknopf „bearbeiten".
function wizardHatDaten(wizardId) {
  const def = WIZARD_BY_ID[wizardId];
  if (!def) return false;
  // Jeder Schritt liest aus SEINEM effektiven Ziel (Standard- oder Schritt-Ziel) — so erkennt der
  // Startknopf auch Daten, die ein Mehr-Bereich-Wizard in einen anderen Bereich geschrieben hat.
  return (def.schritte || []).some(s =>
    feldEingetragen(s.feld, wizardTascheLesen(wizardSchrittZiel(def, s))[s.feld.id]));
}
// Testbarer Kern: einen Schritt-Wert prüfen und schreiben. Leere optionale Eingabe wird
// NICHT geschrieben (kein Stempel auf Leeres); leere Pflicht-Eingabe blockt (→ {ok:false}).
// Liefert { ok:true, stempel } | { ok:false, grund } | null (optional + leer, nichts getan).
// `fromEditor`: the value comes from the field of the browser, which gives a number in the stored form already.
function wizardSchrittSetzen(wizardId, index, wert, fromEditor) {
  const def = WIZARD_BY_ID[wizardId];
  if (!def) throw _kennungsFehler('wizard-unbekannt', '', wizardId);
  const schritt = (def.schritte || [])[index];
  if (!schritt) throw _kennungsFehler('wizard-schritt-ausserhalb', '', index);
  const feld = schritt.feld;
  const istLeer = wert == null
    || (typeof wert === 'string' && wert.trim() === '')
    || (Array.isArray(wert) && wert.length === 0)                  // mehrfachauswahl: leeres Array = nichts gewählt
    // Objekt-Werte sind eingetragen, wenn sie ein ref/override tragen ODER ein codierter Eintrag
    // (Paket 3) sind — sonst (leeres Ref-Objekt) gelten sie als leer.
    || (typeof wert === 'object' && !Array.isArray(wert) && !istCodierterWert(wert) && !wert.ref && !(wert.override && String(wert.override).trim()));
  if (istLeer) {
    if (feld.pflicht) return { ok: false, grund: 'pflicht' };
    return null;
  }
  let norm = (typeof wert === 'string') ? wert.trim() : wert;
  // mehrfachauswahl: kanonische Form ist ein Array; ein Skalar (Test/Import) wird gewrappt.
  if (feld.typ === 'mehrfachauswahl') norm = Array.isArray(norm) ? norm : [norm];
  if (!fromEditor) norm = _numberAsStored(feld, norm);
  const pruef = _auswahlPruefen(feld, norm, (wizardTascheLesen(wizardSchrittZiel(def, schritt)) || {})[feld.id]);
  if (!pruef.ok) return { ok: false, grund: pruef.grund };
  const stempel = wizardZielSetzen(def, feld.id, norm, schritt);
  _pvOrganspendeInInstrumentUebernehmen(wizardId, feld.id, norm);
  return { ok: true, stempel };
}
// W-8 Zug 3 („W-8 Doppelerfassung", 09.08.2026) — GEZIELTER Seiteneffekt, keine
// generelle Wizard-Mechanik: pvwiz.ziel bleibt FLACH (`{sektor:'vorsorge'}`, unverändert für die
// übrigen 27 amtlichen BMJ-Felder UND für den Dokument-Generator, der pv_organspende unverändert
// als Quelle liest — „Der Dokument-Generator bleibt unangetastet", golden-fixture-abgesichert).
// NUR der Organspende-Schritt schreibt zusätzlich — nicht ersatzweise — in die Instrument-Zeile,
// mit der auf vier Werte abgebildeten Antwort (zustimmung→ja, ablehnung→nein; „teil"/„familie"
// haben keine BMJ-Entsprechung und bleiben dem manuellen Bearbeiten der Zeile vorbehalten — „die
// zwei bilden sich in die vier ab, nicht umgekehrt"). `wizardListenZeileSetzen` legt die Zeile
// beim ersten Wert an (W-5: pvwiz hatte bislang KEINE) und aktualisiert sie sonst, ohne andere
// Unterfelder (z. B. `ort`, manuell eingetragen) anzurühren.
function _pvOrganspendeInInstrumentUebernehmen(wizardId, feldId, wert) {
  const o = _VORSORGE_ABLAUF.organspende;
  if (!o || wizardId !== o.assistent || feldId !== o.frage) return;
  const vier = _eigenerWert(o.antworten, wert);
  if (!vier) return;
  instrumentRowSet(_VORSORGE_ORTE.bereich, _VORSORGE_ORTE.liste, _vorsorgeMotor(_engineOfAssistant(wizardId)).typ, o.unterfeld, vier);
}

function wizardDefAktiv() { return aktiverWizardId ? WIZARD_BY_ID[aktiverWizardId] : null; }

// Eine Klartext-Fehlermeldung pro Validierungs-Grund (wiederverwendete STRINGS).
function wizardFehlerText(grund) {
  switch (grund) {
    case 'datum':   return STRINGS.feldFehlerDatumTeile;   // jede Datumseingabe aus feldInputHTML ist das Datum in drei Feldern
    case 'zahl':    return STRINGS.feldFehlerZahl;
    case 'auswahl': return STRINGS.feldFehlerAuswahl;
    case 'laenge':  return STRINGS.feldFehlerLaenge;
    case 'min':     return STRINGS.feldFehlerMin;
    case 'max':     return STRINGS.feldFehlerMax;
    case 'pflicht':
    default:        return STRINGS.feldFehlerPflicht;
  }
}

// Liest den Wert des aktuell gerenderten Schritts aus dem DOM (Browser-Pfad). Liefert
// undefined, wenn kein Input gefunden wird. Skalar → String; ref → { ref, override }.
function _wizardAktuellerWert() {
  const def = wizardDefAktiv(); if (!def) return undefined;
  const inhalt = document.getElementById('content');
  if (!inhalt || !inhalt.querySelector) return undefined;
  // U-AS: auf der Assistenten-Seite liest jede Frage aus IHRER Zeile; ohne Zeile (Schrittform, Kabelbaum) aus dem Inhalt.
  const c = inhalt.querySelector('[data-wiz-idx="' + wizardSchrittIndex + '"]') || inhalt;
  return _feldWertAusEditor(c, def.schritte[wizardSchrittIndex].feld);
}
/* Der Wert aus dem Editor eines Felds (`feldInputHTML`), gelesen innerhalb von `c`. EIN Leser für den Assistenten und das
   Nachtragen in Anfrage und Zusammenstellen (Befund ANFRAGE-NACHTRAGEN-CODELISTE, 19.10.2026) — vorher stand er nur hier, und
   die beiden Nachtrage-Ansichten lasen statt dessen den rohen Text eines eigenen Textfelds. Kästchen: der Wahrheitswert
   (`value` wäre „on“); kein Assistent trägt heute ein Kästchen, die Zeile ändert für ihn nichts. */
function _feldWertAusEditor(c, feld) {
  if (!c || !c.querySelector || !feld) return undefined;
  if (feld.typ === 'checkbox') {
    const cb = c.querySelector('[data-edit="' + feld.id + '"]');
    return cb ? !!cb.checked : undefined;
  }
  if (feld.typ === 'ref') {
    const sel = c.querySelector('[data-edit-ref="' + feld.id + '"]');
    const ref = (sel && sel.value && sel.value !== '__neu__' && sel.value !== '__upload__') ? sel.value : '';
    const ovInp = c.querySelector('[data-edit-override="' + feld.id + '"]');
    const ov = ovInp ? (ovInp.value || '').trim() : '';
    if (ref || ov) return { ref, override: ov };
    return undefined;
  }
  if (feld.codeListe) {
    // Chip-Mechanik: die bestätigten Chips liegen im DOM (data-chip je .chip-Element).
    const feldEl = c.querySelector('[data-chip-liste="' + feld.id + '"]');
    if (!feldEl) return undefined;
    const chips = Array.prototype.map.call(feldEl.querySelectorAll('.chip[data-chip]'), (el) => chipDaten(el)).filter(Boolean);
    return chips.length ? chips : undefined;
  }
  if (feld.typ === 'mehrfachauswahl') {
    // Pillen-Knöpfe statt Checkboxen (27.08.2026) — dieselbe aria-pressed-Quelle wie in
    // bearbeitungSpeichern Abschnitt „d".
    const werte = [];
    c.querySelectorAll('[data-edit-multi="' + feld.id + '"]').forEach(cb => { if (cb.getAttribute('aria-pressed') === 'true') werte.push(cb.value); });
    return werte.length ? werte : undefined;
  }
  if (feld.typ === 'refMehrfach') {
    // PV-Wizard (Beistand/Schweigepflicht): Personen-Zeilen wie im Sektor-Edit ins Register auflösen
    // (dieselben Helfer _refmSammeln/_refmInsRegister — keine stille Anlage, Chip-Input-Konvention).
    const werte = _refmInsRegister(_refmSammeln(c, feld.id));
    return werte.length ? werte : undefined;
  }
  const inp = c.querySelector('[data-edit="' + feld.id + '"]');
  if (!inp) return undefined;
  return inp.value != null ? String(inp.value) : '';
}
