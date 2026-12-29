// Schreibt die Zeilen in die AKTUELL geladene Fassung (`neu`). Listen über den gestempelten Weg (der Stempel nennt
// den Eintrag, eingabeArt 'fassungs-merge'), Register unmittelbar (sie tragen keine Kette). Wie
// fassungenZusammenfuehren: erst NACH betreteApp(), der Stempel braucht den Sitzungs-Akteur.
function eintraegeZusammenfuehren(zeilen, wahl) {
  let geschrieben = 0, module = false;
  for (const z of zeilen || []) {
    if (!z.art) continue;
    const schluessel = z.folgt || z.key;   // die Datei folgt der Antwort zu ihrem Dokument
    const w = schluessel in (wahl || {}) ? wahl[schluessel] : z.uebernehmen;
    let ziel;   // 'alt' = Fassung aus alt setzen, 'weg' = aus neu entfernen, sonst nichts
    if (z.art === 'alt') ziel = 'alt';
    else if (z.art === 'weg') ziel = 'weg';
    else if (z.alt && z.neu) ziel = w === 'alt' ? 'alt' : null;
    else if (z.alt) ziel = w === 'entfernen' ? null : 'alt';
    else ziel = w === 'entfernen' ? 'weg' : null;
    if (!ziel && !z.supplement) continue;
    const eintrag = ziel === 'weg' ? null : tiefKopie(ziel ? z.alt : z.supplement);   // what does not contradict stays with either answer
    if (eintrag) _carryModuleState(z.alt, eintrag, z.ort.register);
    if (z.ort.pfad) {
      _angabeSchreiben(z, ziel === 'weg' ? undefined : eintrag.w);
      markiereUngespeichert(1);
    } else if (z.ort.register) {
      if (!Array.isArray(data[z.ort.register])) data[z.ort.register] = [];
      const liste = data[z.ort.register];
      const regel = z.ort.modul ? null : _registerRegel(z.ort.register);
      let i = (z.ort.modul && !z.neu) ? -1 : liste.findIndex((e) => _registerSchluessel(regel, e) === z.schluessel);
      if (z.ort.modul) module = true;
      // A module that has no effect never replaces one that has: both stay in the depot.
      if (z.ort.modul && i >= 0 && !_depotModulNichtGewaehlt(z.ort.register, liste[i]) && _depotModulNichtGewaehlt(z.ort.register, eintrag)) i = -1;
      let markiert = false;   // die beiden eigenen Wege markieren selbst
      // Ein Dokument geht über seinen eigenen Weg: mit ihm fallen Verweis und Ablageort.
      if (ziel === 'weg' && i >= 0 && z.ort.register === 'mappe' && liste[i].id) markiert = mappeEntfernen(liste[i].id);
      else if (ziel === 'weg' && i >= 0 && z.ort.register === 'dokumente' && liste[i].id) markiert = dokumentLoeschen(liste[i].id);
      else if (ziel === 'weg') { if (i >= 0) liste.splice(i, 1); }
      else if (i >= 0) liste[i] = eintrag; else liste.push(eintrag);
      if (ziel === 'alt' && z.ablageort) dokumentOrteRoot()[eintrag.id] = z.ablageort;
      if (!markiert) markiereUngespeichert(1);
    } else {
      const { sektorId, feldId } = z.ort;
      const liste = _listeOder(sektorId, feldId);
      const i = liste.findIndex((e) => _eintragSchluessel(e) === z.schluessel);
      const art = ziel === 'weg' ? 'entfernt' : (i >= 0 ? 'geaendert' : 'neu');
      if (ziel === 'weg' && i < 0) continue;
      urheberschaftAnhaengen(sektorId, feldId, Object.assign({ eingabeArt: 'fassungs-merge' }, _listenStempelExtra(ziel === 'weg' ? liste[i] : eintrag, art)));
      if (ziel === 'weg') liste.splice(i, 1);
      else if (i >= 0) liste[i] = eintrag; else liste.push(eintrag);
      codeSlotSicherstellen(sektorId, feldId);
      _nachSchreibenWecken(sektorId);
      markiereUngespeichert(1);
    }
    geschrieben++;
  }
  if (module) _alleModulRegisterAusDepotAnmelden(data);
  return geschrieben;
}
// Schreibt eine Angabe einer Tafel (`undefined` nimmt sie weg). Ein Feld geht über seinen gestempelten Weg; was der nicht annimmt
// (Altform, unbekanntes Feld), steht danach unverändert am selben Ort.
function _angabeSchreiben(z, w) {
  const pfad = z.ort.pfad, [k, s, f] = pfad;
  const extra = { eingabeArt: 'fassungs-merge' }, ofArea = w !== undefined && k === 'sektoren';
  if (k === 'blattFelder' && z.offen) {
    if (!_istTafel(data.blattFelder)) data.blattFelder = {};
    const l = Array.isArray(data.blattFelder[s]) ? data.blattFelder[s] : [];
    data.blattFelder[s] = w ? (l.includes(f) ? l : l.concat([f])) : l.filter((x) => String(x) !== f);
    return;
  }
  if (ofArea && feldDefFuer(s, f)) { try { sektorFeldSetzen(s, f, w, extra); return; } catch (_) { /* Altform: unten */ } }
  if (w !== undefined && k === 'situationen' && pfad.length === 3) { situationFeldSetzen(s, f, w, extra); return; }
  if (!pfad.every(_datenSchluesselErlaubt)) return;
  let ziel = data;
  for (const t of pfad.slice(0, -1)) { if (!_istTafel(ziel[t])) { if (w === undefined) return; ziel[t] = {}; } ziel = ziel[t]; }
  const letzter = pfad[pfad.length - 1];
  if (w === undefined) delete ziel[letzter]; else ziel[letzter] = w;
  if (k === 'feldGueltigkeit' && pfad.length === 3) urheberschaftAnhaengen(s, _gueltigkeitStempelSchluessel(f), extra);
  // A field that a template docked, or an old form: the new content gets its own mark, the one of the former content does not cover it.
  if (ofArea && _angabeDef(z)) urheberschaftAnhaengen(s, f, extra);
}
// „Ausdrücklich keine“ und ein eingetragenes Feld können nicht beide gelten (s. ausdruecklichKeineSetzen); nach dem Zusammenführen gilt das Feld.
function _ausdruecklichKeineNachZusammenfuehren() {
  for (const s of Object.keys((data && data.ausdruecklichKeine) || {})) {
    for (const f of Object.keys(data.ausdruecklichKeine[s] || {})) {
      if (_wertGiltAlsBefuellt(feldRohwert(s, f))) _ausdruecklichKeineAutoLoeschen(s, f);
    }
  }
}

// Stammt der AKTUELLE Wert aus einem signiert-verifizierten Credential (Weg 2)? Strukturell am
// `verifiziert:true`-Stempel erkannt — NICHT am eingabeArt-String. Selbst-Round-Trip (Weg 1,
// eingabeArt:'import' OHNE verifiziert) ist NICHT verifiziert-stämmig und liefert false.
// `wahl` (05.12.2026) wählt den Stempel, ohne die Lesestelle zu vervielfachen: { eintragId } den Stempel genau dieses Eintrags
// (Herkunft je Zeile), { liste: true } den jüngsten Stempel der ganzen Liste ohne Eintrags-Stempel und ohne Überführungsmarke.
// Ohne `wahl` gilt wie bisher der letzte Stempel des Felds.
function _feldVerifiziertStaemmig(sektorId, feldId, wahl) {
  const st = (wahl && wahl.eintragId) ? _eintragStempel(sektorId, feldId, wahl.eintragId)
    : (wahl && wahl.liste) ? _listenStempelOhneEintrag(sektorId, feldId) : _letzterStempel(sektorId, feldId);
  return !!(st && st.verifiziert === true);
}
/* Der jüngste Stempel einer Liste als Ganzes: ohne Stempel einzelner Einträge (`eintragId`) und ohne Überführungsmarke
   ({ ueberfuehrung, unterfeld }), die kein Stempel einer Angabe ist. */
function _listenStempelOhneEintrag(sektorId, feldId) {
  const l = data && data.urheberschaft && data.urheberschaft[sektorId] && data.urheberschaft[sektorId][feldId];
  if (!Array.isArray(l)) return null;
  for (let i = l.length - 1; i >= 0; i--) if (l[i] && !l[i].eintragId && !l[i].ueberfuehrung) return l[i];
  return null;
}

// U2-ADR-006 Andock-Vorkehrung: optionaler, LEERER Code-Slot pro skalarem Eintrag.
// Liegt PARALLEL zur Nutzlast (wie urheberschaft) in data.codes[sektorId][feldId],
// bleibt null, bis ein angedocktes, zertifiziertes Template den Code setzt. KEINE Code-
// Tabelle im Kern, KEINE Zuordnungs-Logik — nur die Vorrichtung. Idempotent: legt einmal an.
function codeSlotSicherstellen(sektorId, feldId) {
  if (!data) throw _keinDepotFehler();
  if (!data.codes || typeof data.codes !== 'object') data.codes = {};
  if (!data.codes[sektorId]) data.codes[sektorId] = {};
  if (!(feldId in data.codes[sektorId])) data.codes[sektorId][feldId] = null;   // leerer Andockpunkt
  return data.codes[sektorId][feldId];
}

// Liest den Code-Slot eines skalaren Eintrags; null, solange kein Template ihn setzt.
function liesCode(sektorId, feldId) {
  const s = data && data.codes && data.codes[sektorId];
  return (s && feldId in s) ? s[feldId] : null;
}

// Sektor-agnostisches Setzen eines Feldwerts MIT Stempelung durch den Sitzungs-Akteur
// (U2-ADR-005) UND Anlage des leeren Code-Slots (U2-ADR-006). EIN Pfad für alle Sektoren,
// kein Sektor-Name im Code. Der Wert bleibt ein schlichter String; wirft ohne Akteur VOR
// jeder Mutation.
function sektorFeldSetzen(sektorId, feldId, wert, extra) {
  if (!data) throw _keinDepotFehler();
  if (!_datenSchluesselErlaubt(sektorId) || !_datenSchluesselErlaubt(feldId)) {
    throw new Error('LOGIKMODUL-ZIELBEREICH-PROTOTYP');
  }
  /* U2-ADR-104 — TYP-WÄCHTER. Bis 26.07.2026 lief ein Skalar-Schreibweg auf ein Listenfeld
     GERÄUSCHLOS durch: der String überschrieb die Liste, und `_listeOder` ersetzte ihn beim
     nächsten Listen-Zugriff wortlos durch `[]` — der Wert war weg, ohne Wurf, ohne Hinweis.
     Gemessen am 26.07.: `sektorFeldSetzen('advanceCare','provisionInstruments','Text')` warf nicht.
     Der Wächter schützt die KLASSE, nicht die fünf Felder dieses Umbaus: jedes künftige
     Skalar→Liste hätte sonst dieselbe Grube. Listen werden über listenEintragHinzufuegen /
     -Aktualisieren / -Entfernen geschrieben, nie über diesen Setter. */
  const _def = feldDefFuer(sektorId, feldId);
  if (_def && _def.typ === 'liste') {
    throw new Error('liste-nur-ueber-listeneintrag: ' + sektorId + '.' + feldId);   // U2-ADR-104
  }
  /* A44 — TYP-WÄCHTER FÜR `codeListe`, scharf seit 29.07.2026.
     Ein Feld mit `codeListe` wird als Chip-Array `[{text, code}]` gelesen (`_codeEintraege`).
     Ein roher String ergibt dort `[]` — der Wert steht im Depot, ist am Bildschirm sichtbar,
     und das FHIR-Dokument behauptet „Keine Allergien hinterlegt". Das war A43, dreifach, auf
     dem B16-Umstiegsweg; der Schreibweg ist mit dem `codeListe`-Zweig in `_wertAusText`
     geschlossen, dieser Wächter schützt die KLASSE dahinter.

     WARUM ER ERST JETZT KOMMT, und das ist der eigentliche Vorgang: Er war früher schon gebaut
     und liess 14 Prüfungen fallen ⟦M⟧ — verteilt über ELF Dateien, nicht drei, und alle an
     EINEM Feld (`health.allergiesMedicationFoodOther`). Kein einziger Produktivpfad war darunter. Die
     Prüfungen stellten ihren Ausgangszustand also auf einem Weg her, den das Produkt nicht
     geht; das ist Regel 13, erste Hälfte, im Altbestand. Sie sind auf Chips umgestellt, danach
     ist die Suite mit Wächter grün — und erst danach steht er hier.

     Die Migrations-Fixture (Schema 38, Skalar → Chip-Array) bleibt unberührt: Sie schreibt
     direkt ins Datenobjekt, nicht über diesen Setter — dort IST der String der echte
     Ausgangszustand, und ein Wächter an dieser Stelle darf ihn nicht verbieten. */
  if (_def && _def.codeListe && typeof wert === 'string') {
    throw new Error('setzen-codefeld-roh:' + sektorId + '.' + feldId);
  }
  /* A43, ZWEITE HÄLFTE — TYP-WÄCHTER FÜR `ref`, scharf seit 29.07.2026 (C10, U2-ADR-116).
     A43 hatte zwei Hälften, und nur die erste war gebaut. Ein `ref`-Feld wird über
     `institutionName`/`refAnzeigeName` gelesen — {ref:<Register-id>} oder {override:<Freitext>}.
     Ein roher String ist dieselbe Grube wie bei `codeListe`, eine Ebene weiter: der Wert steht im
     Depot, ist am Bildschirm sichtbar, und der Verbraucher meldet Abwesenheit.

     `''` BLEIBT ERLAUBT — das ist Leeren, kein Schreiben, und ein Wächter, der das verbietet,
     macht das Feld unlöschbar.

     DER SCHREIBWEG IST BEREITS GESCHLOSSEN: `_wertAusText` gibt für `typ:'ref'` {override} zurück.
     Dieser Wächter schützt die KLASSE dahinter, nicht die vier Felder dieses Umbaus.

     VORAB GEMESSEN, in der Reihenfolge, die A44 gelehrt hat — erst die Aufrufstellen, dann der
     Wächter ⟦M⟧. Und mit der Lehre aus A44 gemessen: ein WERFENDER Wächter bricht beim ersten
     Fund ab und verdeckt alle folgenden. Der erste Lauf meldete deshalb genau EINE Stelle
     (`ehepartner`); umhüllt und RECORDIEREND gemessen waren es SIEBEN — vier davon schrieben eine
     rohe Register-id, die `refAnzeigeName` als `override` liest, sodass die Persona dort ihre
     UUID zeigte statt des Namens. Ein stiller Anzeigefehler, den erst diese Messung sichtbar
     gemacht hat. Alle sieben sind umgestellt, danach ist die Suite grün — und erst danach steht
     der Wächter hier.

     DER ZWEITE WEG IST SEIT A56 (30.07.2026) EBENFALLS GESCHLOSSEN: Listen-UNTERfelder vom Typ
     `ref` laufen über `listenEintragHinzufuegen`/`-Aktualisieren`, nicht über diesen Setter. Dort
     sitzt jetzt `_listenEintragRefPruefen`, das Listen-Pendant dieses Wächters; der IMPORT-Weg
     liefert über `_importEintragRefNorm` {override} statt eines rohen Strings (A55). Bis dahin
     trugen fünf Unterfelder dort eine rohe Register-id — die Grenze war in
     `fix-c10-institutionen-referenzen.test.js` als eigene Zeile gepinnt und ist beim Schliessen
     rot geworden.

     Migrations-Fixtures bleiben unberührt: sie schreiben direkt ins Datenobjekt, nicht über diesen
     Setter — dort IST der String der echte Ausgangszustand (dieselbe Überlegung wie oben). */
  if (_def && _def.typ === 'ref' && typeof wert === 'string' && wert !== '') {
    throw new Error('setzen-verweis-roh:' + sektorId + '.' + feldId);
  }
  // Ereignis-Achse („Die Ereignis-Achse", 13.08.2026), Zug 3, Auslöser 1: der VORHER-
  // Wert muss VOR der Zuweisung unten gesichert werden — sonst ist er beim Vergleich schon der
  // neue. Echter Fund (Render-Charakterisierung schlug an): ohne den Vergleich feuerte dieser
  // Auslöser auch bei der ERSTBEFÜLLUNG (undefined → „verh") — das ist kein Wechsel, sondern das
  // erste Eintragen, dieselbe Unterscheidung, die überall sonst in dieser App gilt (kein Ereignis
  // aus Leere).
  const _familienstandVorher = (bereichFeldHatRolle(sektorId, feldId, 'familienstandFeld')
    && data.sektoren[sektorId]) ? data.sektoren[sektorId][feldId] : undefined;
  /* M1 Zug 5 / Zug 1 (18.08.2026) — DER UMZUG, an dem Ort, der ALLE Bereichs-Schreibungen
     bündelt (Wizard, Import, Assistenten). Ein Feld mit der Marke `laeuftAb` liegt nicht mehr
     im Bereich; es geht über `feldRohwertSetzen` nach `data.feldGueltigkeit[…].bis`.
     Der Stempel kommt von dort (`gueltigkeit:<feldId>`, U2-ADR-144) — ein zweiter Stempel unter
     der blossen `feldId` würde `_feldVerifiziertStaemmig` kippen, und genau davor warnt der
     Kommentar an `_gueltigkeitStempelSchluessel`. */
  // Schnitt Glied 1 (22.08.2026): DER ZWILLING FEHLTE HIER — dieses Tor prüfte bisher nur
  // `laeuftAb`, nie seinen Zwilling `giltAb`. Zug 1 hatte `feldRohwertSetzen` selbst für beide
  // Marken gebaut, aber der einzige Aufrufer aus dem echten Schreibweg (dieser hier) rief ihn
  // nur für `laeuftAb` — ein `giltAb`-Feld schrieb also weiter in den Bereich, unsichtbar für
  // `feldGueltigkeit`/`feldGiltAm`. Zug 1s eigene Proben haben es nicht gefangen, weil sie
  // `feldRohwertSetzen` direkt riefen, nicht über diesen Setter (den echten Eingabeweg).
  if (feldHatMarke(sektorId, feldId, 'laeuftAb') || feldHatMarke(sektorId, feldId, 'giltAb')) {
    feldRohwertSetzen(sektorId, feldId, wert);
    markiereUngespeichert(1);
    return null;
  }
  /* Herkunft je Chip (14.11.2026, Schema 104): ein codeListe-Feld stempelt je Chip, im Format der Listen (eintragId,
     listenAenderung). Bis dahin trug das Feld EINEN Stempel für alle Chips: tippte die Person nach einem Import einen Chip dazu,
     ging das ganze Feld als ihre Angabe hinaus. Die Chip-Stempel kommen vor dem Feldstempel, damit _letzterStempel weiter den
     Stempel dieses Schreibens liest. Wächter: tests/herkunft-je-chip.test.js [Wächter·Klasse]. */
  let chipStempel = [];
  if (_def && _def.codeListe && Array.isArray(wert)) {
    const altChips = (data.sektoren && data.sektoren[sektorId]) ? data.sektoren[sektorId][feldId] : undefined;
    wert = _chipsMitKennung(wert);
    chipStempel = _chipAenderungen(altChips, wert);
  }
  if (chipStempel.length) provenancEintrag(extra);   // wirft ohne Akteur — VOR jedem Anhängen
  for (const c of chipStempel) urheberschaftAnhaengen(sektorId, feldId, Object.assign({}, extra || {}, c));
  const stempel = urheberschaftAnhaengen(sektorId, feldId, extra);   // wirft ohne Akteur — VOR der Feld-Mutation
  if (!data.sektoren[sektorId]) data.sektoren[sektorId] = {};
  data.sektoren[sektorId][feldId] = wert;
  _nachSchreibenWecken(sektorId);
  /* U2-ADR-467: ein Anschriftsteil, den die Person selbst schreibt, ist entschieden — sein Vorschlag entfällt; wer die
     alte Zeile ändert, aus der der Vorschlag stammt, verwirft ihn ganz. */
  // Am Merkmal und an der Rolle, nicht am Bereichsnamen (tests/bereich-merkmale-vier-haeufungen.test.js).
  if (bereichKann(sektorId, 'ankerIdentitaet')) {
    if (bereichFeldHatRolle(sektorId, feldId, 'adresseFelder')) anschriftVorschlagErledigen(sektorId, [feldId]);
    else if ((_BEREICH_ORTE.anschriftAlt || []).includes(feldId)) anschriftVorschlagErledigen(sektorId);
  }
  codeSlotSicherstellen(sektorId, feldId);                    // U2-ADR-006: leerer Code-Slot
  if (_wertGiltAlsBefuellt(wert)) _ausdruecklichKeineAutoLoeschen(sektorId, feldId);   // s. Kommentar dort
  if (bereichFeldHatRolle(sektorId, feldId, 'ankerNameFelder')) ankerNameAusIdentitaetSpeisen();   // U2-ADR-017
  // JEDER echte Familienstandswechsel (nicht nur die drei Trennungswerte) markiert die Vorsorge-
  // Instrumente, die den referenzierten Ehepartner betreffen. Ohne referenzierten ehepartner
  // (kein `.ref`, z. B. nur Freitext-`.override` oder unverheiratet) passiert nichts —
  // ereignisMarkieren ist leer-tolerant.
  if (bereichFeldHatRolle(sektorId, feldId, 'familienstandFeld')
      && _familienstandVorher && _familienstandVorher !== wert) {
    const ehePersonId = _bereichOrtPartnerId();
    if (ehePersonId) ereignisMarkieren(_EVENT_ROLES.civilStatus, ehePersonId, new Date());
    // Auftragskette 14.08.2026, Glied 3, Zug 5: derselbe echte-Wechsel-Schutz wie oben (keine
    // Erstbefüllung) — getrennt/geschieden/verwitwet lösen den Weg zur passenden Lebenslage aus.
    const lageId = familienstandLageVorschlag(wert);
    if (lageId) data.vorgeschlageneLage = { lageId, seit: new Date().toISOString() };
  }
  /* U2-ADR-103 A1 — der Zähler saß bis 26.07.2026 NUR in bearbeitungSpeichern (:16440), und die
     kehrt im Wizard vorher um (`if (aktiveAnsicht === 'wizard') return _wizardSchrittFalten()`).
     Drei Glieder ohne Markierung: _wizardSchrittFalten → wizardSchrittSetzen → dieser Setter.
     Folge war ein LIVE-Fehler, unabhängig vom Wipe: während einer Wizard-Eingabe zeigte der
     Save-Status „nichts zu sichern", obwohl RAM-Änderungen offen standen. Politik A hätte daraus
     Datenverlust gemacht — sie wipt bei Zähler 0, und `data` ist die einzige Kopie.
     Hier ist der Ort, weil er ALLE Sektor-Schreibungen bündelt (8 Aufrufer, u. a. Wizard und
     Import). Kein Über-Markieren: `urheberschaftAnhaengen` oben wirft ohne Akteur — dies ist ein
     reiner Nutzer-Edit-Pfad, kein stiller Lade- oder Migrationsweg. Doppelzählung mit :16440 ist
     harmlos, der Zähler wird nur gegen „> 0" geprüft. */
  markiereUngespeichert(1);
  return stempel;
}

/* ── Nutzer-gewählte Sensibilität (Schema 21) ──────────────────────────────────
   Jedes Feld kann von der Nutzerin als sensibel/privat markiert werden — frei für
   JEDES Feld (die Begründung: was sensibel ist, ist individuell, z. B. Beerdigungs-
   wünsche). Die Markierung lebt in `data.sensibelFelder` — einem EIGENEN Datenpunkt,
   NICHT mit den Werten (data.sektoren) vermischt, und liegt mit im verschlüsselten
   Depot. Form: { sektorId: { feldId: true } }. Beim Herausgeben werden so markierte
   Felder standardmäßig zurückgehalten; die „Das wird exportiert"-Übersicht bietet ein
   Opt-in. Die hartcodierte Schema-Sensibilität (feld.sensibel) bleibt zusätzlich gültig. */
function _sensibelMap() {
  if (!data) return {};
  if (!data.sensibelFelder || typeof data.sensibelFelder !== 'object') data.sensibelFelder = {};
  return data.sensibelFelder;
}
// „Sensibel ist eine Voreinstellung, keine Sperre" (11.08.2026), Zug 1: das
// Schema-Flag (feld.sensibel) ist der VORGABE-Wert, keine Sperre — die Bürgerin kann ihn in
// BEIDE Richtungen überschreiben. `data.sensibelFelder[sektorId][feldId]` trägt darum jetzt
// explizit `true` (zusätzlich als sensibel markiert) ODER `false` (ausdrücklich freigegeben,
// überschreibt ein Schema-Flag) — Abwesenheit des Schlüssels heißt „keine eigene Entscheidung,
// Schema-Vorgabe gilt". Rückwärtskompatibel: ein Bestandsdepot, das unter dem alten additiv-
// only-Modell nur `true`-Einträge kennt, verhält sich unverändert (kein Migrationsbedarf).
function feldSensibelUeberschreibung(sektorId, feldId, quelle) {
  // `quelle` (07.10.2026): der Inhalt, der gerade geschrieben wird — beim eingehängten Sub-Depot nicht `data`.
  const q = quelle || data;
  const eigene = (m) => {
    const sekt = m && m[sektorId];
    return (sekt && Object.prototype.hasOwnProperty.call(sekt, feldId)) ? !!sekt[feldId] : undefined;
  };
  const gespeichert = eigene(q && q.sensibelFelder);
  // Die jüngste Übersicht zu diesem Feld entscheidet; was sie nicht zeigte, entscheidet eine noch laufende darunter.
  for (let i = _auswahlSchichten.length - 1; i >= 0; i--) {
    const schicht = _auswahlSchichten[i];
    const gewaehlt = schicht.depot === q ? eigene(schicht.marken) : undefined;
    if (gewaehlt === undefined) continue;
    // Was die Person erst nach der Übersicht zurückhält, bleibt auch in dieser Ausgabe draußen.
    return (gespeichert === true && eigene(schicht.vorher) !== true) ? true : gewaehlt;
  }
  return gespeichert;
}
/* DIE AUSWAHL EINER HERAUSGABE LIEGT ÜBER DEM DEPOT, NIE DARIN (22.12.2026, HOCH). Bis dahin stand sie für die Dauer des Exports in
   `data.sensibelFelder`; ein stilles Speichern in dieser Zeit schrieb sie dauerhaft fest, und eine angehakte sensible Angabe blieb danach
   freigegeben. Jetzt ist sie eine Schicht { depot, marken, vorher }, die allein `feldSensibelUeberschreibung` liest. Was fürs Speichern
   gebaut wird (Zuschnitt eines Kreises, Angehörigen-Blätter), läuft in `ohneAuswahl`. Probe: tests/auswahl-gilt-bis-zum-pdf.test.js. */
let _auswahlSchichten = [];
function _unterSchichten(schichten, fn) {
  const davor = _auswahlSchichten;
  _auswahlSchichten = schichten;
  try { return fn(); } finally { _auswahlSchichten = davor; }
}
function ohneAuswahl(fn) { return _unterSchichten([], fn); }
// Läuft eine Auswahl über diesem Depot, die dieses Feld gar nicht zur Wahl gestellt hat? Dann hat die Person es für diese Ausgabe nicht freigegeben.
function auswahlBotNichtAn(sektorId, feldId) {
  const schichten = _auswahlSchichten.filter((s) => s.depot === data);
  return schichten.length > 0 && !schichten.some((s) => s.marken[sektorId] && Object.prototype.hasOwnProperty.call(s.marken[sektorId], feldId));
}
// Hat die Nutzerin dieses Feld ZUSÄTZLICH als sensibel markiert? (explizite Überschreibung
// auf `true` — reine Lese-Abfrage, ohne Mutation. Unverändertes Verhalten für Bestandsaufrufer.)
function feldSensibelMarkiert(sektorId, feldId) {
  return feldSensibelUeberschreibung(sektorId, feldId) === true;
}
/* Street and house number of the person are one line of the address: is one of them held back, the other is too (U2-ADR-467, addendum to no. 7). A house
   number without its street would be a wrong detail. The other field of the line, or ''. Read by feldIstSensibel and angabeZurueckgenommen, so that every
   output and its overview follow the same rule. A tick in the overview before an output is an explicit choice for that field and goes before the rule:
   the youngest overview over this depot that offered the field decides (_auswahlSchichten). */
function _addressLinePartner(area, field, quelle) {
  const { street, number } = ADDRESS_FIELDS;
  if (!area || !street || !number || area !== _BEREICH_ORTE.person) return '';
  const offered = _auswahlSchichten.filter((s) => s.depot === (quelle || data)).map((s) => _eigenerWert(s.marken[area] || {}, field)).filter((held) => held !== undefined);
  if (offered.length && offered[offered.length - 1] === false) return '';
  return field === street ? number : field === number ? street : '';
}
// Gilt dieses Feld als sensibel? Eine explizite Bürger-Entscheidung (in beide Richtungen)
// gewinnt IMMER; ohne eigene Entscheidung gilt die Schema-Vorgabe (feld.sensibel). Der EINE
// Prüf-Pfad für alle Export-Modelle.
function feldIstSensibel(feld, sektorId, quelle, alone) {
  if (!feld) return false;
  const other = alone ? '' : _addressLinePartner(sektorId, feld.id, quelle);
  if (other && feldIstSensibel(_feldDef(sektorId, other) || { id: other }, sektorId, quelle, true)) return true;
  /* Befund ANFRAGE-BISHERIGE-ZEILE-STILL, Bedingung der Gegenlesung (05.11.2026): eine bisherige Zeile mit `ersetztDurch` trägt
     dieselbe Angabe wie ihre Teile. Ist einer der Teile sensibel (Vorgabe oder Entscheidung der Person), ist es die Zeile auch —
     sonst ginge über die Frage nach der Zeile hinaus, was die Person an einem Teil zurückhält. */
  if (sektorId && Array.isArray(feld.ersetztDurch)
    && feld.ersetztDurch.some((k) => k !== feld.id && feldIstSensibel(_feldDef(sektorId, k) || { id: k }, sektorId, quelle))) return true;
  const ueberschreibung = sektorId ? feldSensibelUeberschreibung(sektorId, feld.id, quelle) : undefined;
  if (typeof ueberschreibung === 'boolean') return ueberschreibung;
  const quellDef = sektorId ? umzugQuelleDef(sektorId, feld.id, quelle) : undefined;   // eine stehengebliebene Umzugsquelle ist geschützt wie ihr Ziel
  if (quellDef && feldIstSensibel(quellDef)) return true;
  return !!feld.sensibel;
}
// Die Definition einer stehengebliebenen Umzugsquelle (`_umzugQuelleDef`) aus dem Katalog dieses Produkts; sonst undefined.
function umzugQuelleDef(sektorId, feldId, quelle) {
  return _umzugQuelleDef(sektorId, feldId, feldDefFuer, (d, b, f) => feldIstSensibel(d) || feldSensibelUeberschreibung(b, f, quelle) === true);
}
/* „Die Sensibel-Architektur", 09.08.2026, Zug 1 — dritte Adressierungsebene:
   sektorId × listeId × unterfeldId. Vorher hatte `sensibel: true` an einem Listen-
   Unterfeld (z. B. konten.iban) keine Wirkung — kein Export-Weg prüfte je einzelnes
   Unterfeld einer Listen-Zeile, nur das TOP-LEVEL-Listenfeld selbst (das Trägerfeld
   ganz zurückzuhalten wäre bei `vorsorge_instrumente` die komplette Vorsorge gewesen).
   Adressierung: DIESELBE Selektor-Schreibweise wie beim Lesen (U2-ADR-096,
   `liste:<listeId>:<typwert>:<unterfeldId>`, siehe `feldDefFuer`/`_listenSelektorZerlegen`
   weiter unten) — keine zweite erfunden. `typWert` kommt aus `eintrag.typ`, wenn die Zeile
   eine trägt (nur `vorsorge_instrumente` heute); sonst Platzhalter `*` — die meisten Listen
   (konten, haustiere, fahrzeuge,...) haben keine Diskriminante, ihre `unterFelder` sind
   EIN geteiltes Set über alle Zeilen. `feldIstSensibel` selbst bleibt unverändert: der
   Selektor-String wird nur als `feld.id` hinein gereicht, kein zweiter Prüfpfad. */
function unterfeldIstSensibel(sektorId, listeId, eintrag, unterfeldDef, quelle) {
  if (!unterfeldDef) return false;
  if (instrumentKindUnknown(listeId)) return feldIstSensibel(unterfeldDef) || _withdrawnForAnyKind(sektorId, listeId, unterfeldDef.id, quelle);
  const type = instrumentTypeOf(eintrag), typWert = (typeof type === 'string' && type) || '*';
  const alsFeld = { id: LISTEN_UNTERFELD_PRAEFIX + listeId + ':' + typWert + ':' + unterfeldDef.id, sensibel: unterfeldDef.sensibel };
  return feldIstSensibel(alsFeld, sektorId, quelle);
}
/* Befund KERN-EINZELKENNUNG-LIEST-GESCHUETZTE-LISTE (23.12.2026, HOCH): nennt eine Ausgabe eine einzelne Spalte (`liste:<liste>:<art>:<spalte>`),
   gilt vor der Entscheidung an der Spalte die an der Liste. Die eine Prüfung für jede Ausgabe nach Kennung. Hakt die Person genau diese Spalte in
   der Übersicht vor dem Senden an, geht sie für diese eine Ausgabe mit, wenn die Liste beim Öffnen der Übersicht schon geschützt war: Das Häkchen
   ist dann die jüngere Entscheidung. Gelesen wird es aus der Auswahl-Schicht, darum gilt es auch für ein PDF, das erst nach dem Dialog entsteht.
   Probe: tests/einzelkennung-geschuetzte-liste.test.js. */
function _spalteEinzelnGewaehlt(sektorId, listeId, feldId) {
  for (let i = _auswahlSchichten.length - 1; i >= 0; i--) {
    const x = _auswahlSchichten[i], m = x.depot === data ? x.marken[sektorId] : null;
    if (!m || !Object.prototype.hasOwnProperty.call(m, feldId)) continue;
    const v = x.vorher && x.vorher[sektorId];
    return m[feldId] === false && !!(v && v[listeId] === true);
  }
  return false;
}
function listeDerSpalteGeschuetzt(sektorId, feldId) {
  const sel = _listenSelektorZerlegen(feldId);
  return !!sel && feldSensibelMarkiert(sektorId, sel.listeId) && !_spalteEinzelnGewaehlt(sektorId, sel.listeId, feldId);
}
function angabeNachKennungSensibel(def, sektorId, feldId) {
  if (!_listenSelektorZerlegen(feldId)) return feldIstSensibel(def, sektorId);
  return !!def && (listeDerSpalteGeschuetzt(sektorId, feldId) || feldIstSensibel(Object.assign({}, def, { id: feldId }), sektorId));
}
function _kennungSensibel(kennung, bereich) {
  const def = kennungFeldDef(kennung), sel = kennungZuSelektor(kennung);
  return !!def && angabeNachKennungSensibel(def, bereich, sel ? sel.feldId : def.id);
}
/* RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE (20.10.2026, Entscheidung: die Rücknahme einer Angabe gilt auch für die
   Angehörigen-Blätter und die Karte). Diese Wege prüfen das Flag der Definition bewusst nicht (U2-ADR-128/U2-ADR-435: die Aufnahme
   ins Blatt ist die Vertrauensgrenze, auch die Blutgruppe steht dort). Die eigene Entscheidung der Person ist etwas anderes:
   hat sie eine Angabe ausdrücklich zurückgenommen (`sensibelFeldSetzen(…, true)`), geht sie auch dort nicht hin — das ganze
   Feld, oder ein Unterfeld je Zeile, über dieselbe Adresse wie jeder Ausgabeweg (Selektor mit der Instrument-Art der Zeile).
   Probe: die Ausgabe-Unterfeld-Probe ([Rücknahme·Angehörige·Karte]). */
function angabeZurueckgenommen(sektorId, feldId, quelle) {
  const other = _addressLinePartner(sektorId, feldId, quelle);
  return feldSensibelUeberschreibung(sektorId, feldId, quelle) === true || (!!other && feldSensibelUeberschreibung(sektorId, other, quelle) === true);
}
function unterfeldZurueckgenommen(sektorId, listeId, zeile, unterfeldId, quelle) {
  if (instrumentKindUnknown(listeId)) return _withdrawnForAnyKind(sektorId, listeId, unterfeldId, quelle);
  const type = instrumentTypeOf(zeile), art = (typeof type === 'string' && type) || '*';
  return angabeZurueckgenommen(sektorId, LISTEN_UNTERFELD_PRAEFIX + listeId + ':' + art + ':' + unterfeldId, quelle);
}
// Ein Sektorwert ohne das, was die Person zurückgenommen hat: undefined für ein zurückgenommenes Feld, bei einer Liste jede
// Zeile ohne ihre zurückgenommenen Unterfelder. Sonst eine Kopie des Werts, unverändert.
function _wertOhneZurueckgenommene(sektorId, feldId, roh, quelle) {
  if (angabeZurueckgenommen(sektorId, feldId, quelle)) return undefined;
  if (!Array.isArray(roh)) return tiefKopie(roh);
  return roh.map((z) => {
    if (!z || typeof z !== 'object' || Array.isArray(z)) return tiefKopie(z);
    const neu = {};
    for (const k of Object.keys(z)) if (!unterfeldZurueckgenommen(sektorId, feldId, z, k, quelle)) neu[k] = tiefKopie(z[k]);
    return _cutOpensNoFilter(z, neu);
  });
}
/* AUSGABE-LISTE-UNTERFELDER (19.10.2026, HOCH): die Freigabe eines Listenfelds erreichte seine Unterfelder nicht. Ein von sich
   aus geschütztes Listenfeld (Operationen, Familienanamnese, Fachärzte, ...) trägt `sensibel: true` an jedem Unterfeld; gab die
   Person das Feld frei (`sensibelFeldSetzen(bereich, feld, false)`), ging die Liste mit leeren Zeilen hinaus. Jetzt trägt die
   Freigabe des Felds die Unterfelder — aber nur bei einem Feld, das von sich aus geschützt ist. Bei einem offenen Listenfeld
   (Konten mit IBAN) ist ein `false` am Feld keine Freigabe der geschützten Unterfelder: der Herausgabe-Dialog setzt es für jedes
   mitgegebene Feld (`exportAuswahlEphemerAnwenden`); dort gibt allein die Entscheidung am Unterfeld frei.
   Eine eigene Entscheidung am Unterfeld (Selektor, je Instrument-Art der Zeile) gilt immer: die engere Rücknahme bleibt wirksam.
   Was zurückbleibt, sieht die PERSON vor dem Senden (Herausgabe-Übersicht, `listenUnterfelderZurueck`). Der Datensatz an die
   Stelle nennt und zählt es nicht — schon die Zahl verriete, dass es die Angabe gibt (s. Anfrage-Weg, „BENANNT WIRD SIE NICHT“).
   Probe: die Ausgabe-Unterfeld-Probe ([Ausgabe-Unterfelder], [IPS·Unterfeld-Rücknahme]). */
// `feldIstSensibel(fdef)` ohne Bereich ist die Vorgabe der Definition (keine Überschreibung), über das eine Prädikat.
// `quelle`: der Inhalt, der gerade geschrieben wird (der Kreis-Zuschnitt eines eingehängten Sub-Depots), sonst `data`.
function feldFreigabeTraegtUnterfelder(fdef, sektorId, quelle) {
  return !!fdef && feldIstSensibel(fdef) && feldSensibelUeberschreibung(sektorId, fdef.id, quelle) === false;
}
// Wie `unterfeldIstSensibel`; mit `feldFreigabe` (aus `feldFreigabeTraegtUnterfelder`) ersetzt die Freigabe des Felds die Vorgabe
// des Unterfelds — dieselbe Prüfung, dieselbe Adresse: eine eigene Entscheidung am Unterfeld gilt weiter.
function unterfeldAusgabeSensibel(sektorId, listeId, eintrag, unterfeldDef, feldFreigabe, quelle) {
  const def = (feldFreigabe && unterfeldDef && !instrumentKindUnknown(listeId)) ? Object.assign({}, unterfeldDef, { sensibel: false }) : unterfeldDef;
  return unterfeldIstSensibel(sektorId, listeId, eintrag, def, quelle);
}
// Welche eingetragenen Unterfelder einer Liste bleiben zurück, wenn das Feld mitgeht? Für die Person in der Herausgabe-Übersicht,
// nie für die Stelle. `feldFreigabe`: geht das Feld mit, ist es freigegeben (der Dialog setzt `false`) — im Datensatz-Weg trägt das
// bei einem von sich aus geschützten Feld die Unterfelder (`feldIstSensibel(f)`), im Bereich über `feldFreigabeTraegtUnterfelder`.
function listenUnterfelderZurueck(sektorId, f, roh, feldFreigabe) {
  const raus = [];
  if (!f || !Array.isArray(f.unterFelder) || !Array.isArray(roh)) return raus;
  for (const uf of f.unterFelder) {
    if (roh.some((zeile) => { const z = zeile || {};
      return feldEingetragen(uf, z[uf.id]) && feldSichtbar(uf, z, f.unterFelder) && unterfeldAusgabeSensibel(sektorId, f.id, z, uf, feldFreigabe); })) raus.push(uf);
  }
  return raus;
}
/* The entries of a list that this way out may show: an entry of which an entered detail stays back and nothing else is left does not stand there as an
   empty line, because its presence and the number of lines would tell of it. An entry that holds nothing back stays, also an empty one of the person.
   Shortened are the entered lines, before anything is read from them: whoever pairs lines by their number pairs the shortened ones. Never inside
   `_rohFuerAusgabe`, whose callers pair its result with the entered lines. */
function _withoutEmptiedEntries(def, rows, area, sensitive, released) {
  if (sensitive || !def || !_isListField(def) || !Array.isArray(rows)) return rows;
  const emptied = (row) => {
    if (!row || !listenUnterfelderZurueck(area, def, [row], released).length) return false;
    const out = _rohFuerAusgabe(def, [row], area, sensitive, released)[0];
    return !(def.unterFelder || []).some((u) => out[u.id] != null && feldEingetragen(u, out[u.id]));
  };
  return rows.some(emptied) ? rows.filter((row) => !emptied(row)) : rows;
}
// Setzt die explizite Bürger-Entscheidung für ein Feld (Zug 1: in BEIDE Richtungen, `an` ist
// jetzt eine echte Überschreibung, kein additives Nur-Hinzufügen mehr). Schreibt NUR den
// eigenen Datenpunkt, fasst Werte/Krypto NIE an. Kein Warnton, keine Rückfrage — wirft nie bei
// einer reinen Abwahl.
function sensibelFeldSetzen(sektorId, feldId, an) {
  if (!data) throw _keinDepotFehler();
  const m = _sensibelMap();
  if (!m[sektorId]) m[sektorId] = {};
  m[sektorId][feldId] = !!an;
  return !!an;
}
// U2-ADR-012: Setzen eines situations-EIGENEN Feldwerts. Identische Disziplin wie sektorFeldSetzen —
// Stempel (U2-ADR-005) + Code-Slot (U2-ADR-006) — aber im Situations-Namespace 'sit:<id>', getrennt
// vom Sektor-Namespace. Sektor-gezogene Felder werden NIE hier geschrieben (sie bleiben am Original-Ort).
function _sitNs(situationId) { return 'sit:' + situationId; }
// Die Umkehrung: die Kennung eines bekannten Blatts aus 'sit:<id>', sonst ''. Ein Datensatz trägt blatt-eigene Felder unter diesem
// Namensraum; Leser, Planzeile und Übernahme schreiben sie damit in ihr Blatt zurück (Rundweg Blatt-PDF, 30.11.2026).
function _sitAusNs(ns) {
  const s = typeof ns === 'string' ? ns : '';
  const id = s.startsWith('sit:') ? s.slice(4) : '';
  return id && Object.prototype.hasOwnProperty.call(SITUATION_BY_ID, id) ? id : '';
}
// M2 (M2/S4, 09.08.2026): `extra` additiv ergänzt — bisher konnte dieser Pfad,
// anders als sektorFeldSetzen/listenEintragHinzufuegen, keine Herkunft (z. B. eingabeArt:
// 'wizard') durchreichen. Ohne Argument unverändertes Verhalten.
function situationFeldSetzen(situationId, feldId, wert, extra) {
  if (!data) throw _keinDepotFehler();
  if (!_datenSchluesselErlaubt(situationId) || !_datenSchluesselErlaubt(feldId)) {
    throw new Error('LOGIKMODUL-ZIELBEREICH-PROTOTYP');
  }
  const ns = _sitNs(situationId);
  const stempel = urheberschaftAnhaengen(ns, feldId, extra);   // wirft ohne Akteur — VOR der Mutation
  if (!data.situationen[situationId]) data.situationen[situationId] = {};
  data.situationen[situationId][feldId] = wert;
  codeSlotSicherstellen(ns, feldId);
  markiereUngespeichert(1);   // U2-ADR-103 A1 — Begründung siehe sektorFeldSetzen; derselbe Grund,
                              // anderer Namespace: Situationen schrieben ebenfalls ungezählt.
  return stempel;
}

// Liest die eigenen Feldwerte einer Situation (read-only Kopie).
function liesSituation(situationId) {
  return tiefKopie((data && data.situationen && data.situationen[situationId]) || {});
}

/* ── Listen-Mutationen (U2-ADR-010 Render-Schicht) ──────────────────────────
   Jede Listen-Mutation hängt einen Stempel an `data.urheberschaft[sektorId][feldId]`
   und legt den Code-Slot an (wie sektorFeldSetzen). Sektor-agnostisch. Wirft ohne
   Sitzungs-Akteur VOR jeder Mutation. Liefert den Stempel zurück. */
function _listeOder(sektorId, feldId) {
  if (!_datenSchluesselErlaubt(sektorId) || !_datenSchluesselErlaubt(feldId)) {
    throw new Error('LOGIKMODUL-ZIELBEREICH-PROTOTYP');
  }
  if (!data.sektoren[sektorId]) data.sektoren[sektorId] = {};
  if (!Array.isArray(data.sektoren[sektorId][feldId])) data.sektoren[sektorId][feldId] = [];
  return data.sektoren[sektorId][feldId];
}
/* ══ A55 / A56 — ref-UNTERfelder einer Liste, und die zwei Operationen darauf ══════════
   Ein ref-Unterfeld hält {ref:<Register-id>} oder {override:<Freitext>} (refMehrfach: ein
   Array davon). Ein roher String ist dieselbe Grube wie beim Skalar-`ref` (A43/C10), eine
   Ebene tiefer: der Wert steht im Depot, `entitaetAnzeige`/`personName` liest ihn als `override`
   — und bei einer rohen Register-id zeigt die Persona ihre UUID statt des Namens (der stille
   Anzeigefehler, den A54 sichtbar gemacht hat). Bis 30.07.2026 lief das Listen-Unterfeld an
   `sektorFeldSetzen`s Typ-Wächter vorbei, weil Listen über `listenEintrag*()` geschrieben
   werden; die Grenze war in `fix-c10-institutionen-referenzen.test.js` als eigene Zeile
   gepinnt (A56). */
function _listenRefUnterfelder(sektorId, feldId) {
  const def = feldDefFuer(sektorId, feldId);
  if (!def || def.typ !== 'liste') return [];
  return (def.unterFelder || []).filter(_isRefField);
}
/* A55 — der IMPORT-Weg macht aus einem rohen ref-String ein {override}, symmetrisch zu
   `_wertAusText` beim Skalar (das für `typ:'ref'` {override} liefert, :9415). Ohne das schrieb
   der B16-/CAMT-Listen-Zweig `konten[].bank` als rohen String, WÄHREND der Skalar-Weg (kv_art
   u. a.) längst {override} lieferte — dieselbe Asymmetrie, und sie betrifft JEDES ref-Unterfeld,
   nicht nur `bank`. Darum def-getrieben über `_listenRefUnterfelder`, kein hartcodiertes Feld.
   Konvertiert NUR einen rohen, nach `trim` nicht-leeren String; {ref}/{override} und Arrays
   bleiben unberührt (Voll-Depot-Restore trägt schon die richtige Form). */
function _importEintragRefNorm(refUf, eintrag) {
  if (!eintrag || typeof eintrag !== 'object' || Array.isArray(eintrag)) return eintrag;
  let kopie = null;
  for (const u of refUf) {
    const w = eintrag[u.id];
    if (typeof w !== 'string' || w.trim() === '') continue;
    if (!kopie) kopie = Object.assign({}, eintrag);
    kopie[u.id] = u.typ === 'refMehrfach' ? [{ override: w.trim() }] : { override: w.trim() };
  }
  return kopie || eintrag;
}
/* A56 — der Typ-Wächter für ref-UNTERfelder, das Listen-Pendant zu A43/C10 in `sektorFeldSetzen`.
   Ein roher, nach `trim` nicht-leerer String in einem ref-Unterfeld wirft. `''` (und reiner
   Leerraum) bleibt erlaubt — das ist Leeren, kein Schreiben, und ein Wächter, der es verbietet,
   macht das Unterfeld unlöschbar. {ref}/{override}/Array gehen durch. Migrations-Fixtures bleiben
   unberührt: sie schreiben direkt ins Datenobjekt, nicht über diesen Pfad (dieselbe Überlegung
   wie beim Skalar-Wächter). */
function _listenEintragRefPruefen(sektorId, feldId, eintrag) {
  if (!eintrag || typeof eintrag !== 'object') return;
  for (const u of _listenRefUnterfelder(sektorId, feldId)) {
    const w = eintrag[u.id];
    if (typeof w === 'string' && w.trim() !== '') {
      throw new Error('liste-verweis-roh:' + sektorId + '.' + feldId + '.' + u.id);
    }
  }
}
function listenEintragHinzufuegen(sektorId, feldId, eintrag, extra) {
  if (!data) throw _keinDepotFehler();
  _listenEintragRefPruefen(sektorId, feldId, eintrag);   // A56 — roher String in ref-Unterfeld wirft
  // Jeder Listen-Eintrag bekommt eine STABILE id (U2-ADR-071-Nachtrag) — Grundlage für Cross-Sektor-
  // Verweise, die ein Umsortieren der Liste überleben (statt positionsbasiert). Vorhandene id bleibt.
  const neu = eintrag && typeof eintrag === 'object' ? Object.assign({}, eintrag) : {};
  if (!neu.id) neu.id = uuidV4();
  // U2-ADR-463 (2): der Stempel nennt den Eintrag — daran erkennt das Zusammenführen, was seit der Gabelung neu ist.
  const stempel = urheberschaftAnhaengen(sektorId, feldId, Object.assign({}, extra || {}, { eintragId: neu.id, listenAenderung: 'neu' }));
  const liste = _listeOder(sektorId, feldId);
  // U2-ADR-121 Punkte 2/5 (Zug 4): jedes NEU erzeugte Vorsorge-Instrument bekommt seinen
  // Rechtsraum + Katalog-Stand silently gestempelt — KEIN bürgersichtbares Feld (ein
  // Rechtsraum-Auswahlfeld ist laut ADR „Ausdrücklich offen"). anders als der Backfill (Schema
  // 45→46) ist das hier kein Rückschluss auf fehlende Alt-Daten, sondern der einzig mögliche
  // aktuelle Wert — darum bleibt `rechtsraumAngenommen: false`, auch mit Vorschlagswert (die
  // Bürgerin hat nichts bestätigt, nur ein Modul wurde provisioniert). katalogStand liest über
  // den geschützten Zugriff aus Zug 1 (Kellerwand 3): kennt der Katalog den Typ nicht (z. B.
  // `guardian-nomination`, das (noch) keinen Katalog-Eintrag hat), bleibt er `null` statt erfunden.
  // U2-ADR-254 (04.09.2026): der Rechtsraum kommt jetzt über
  // `_rechtsraumVorschlagswert()` (s. dort) — bei genau einem angedockten Nicht-DE-Rechtsraum
  // dieser, sonst unverändert 'DE'. katalogStand fragt konsequent DENSELBEN Rechtsraum ab, nicht
  // mehr hart 'DE' — sonst trüge ein FR-gestempeltes Instrument einen DE-Katalogstand.
  if (bereichFeldHatRolle(sektorId, feldId, 'instrumenteListe') && neu.rechtsraum == null && _rechtsraumVorschlagswert()) {
    neu.rechtsraum = _rechtsraumVorschlagswert();
    neu.rechtsraumAngenommen = false;
    const _stand = (typeof instrumentTypeOf(neu) === 'string') ? _rechtsraumKatalogLesen(instrumentTypeOf(neu), neu.rechtsraum, 'katalogVersion') : undefined;
    neu.katalogStand = (typeof _stand === 'number') ? _stand : null;
  }
  liste.push(neu);
  _nachSchreibenWecken(sektorId);
  codeSlotSicherstellen(sektorId, feldId);
  _ausdruecklichKeineAutoLoeschen(sektorId, feldId);   // ein neuer Eintrag widerspricht „ausdrücklich keine"
  // Ereignis-Achse („Die Ereignis-Achse", 13.08.2026), Zug 3, Auslöser 3: ein NEUES
  // Instrument, das ein Ereignis auslöst, markiert die vorhandenen zur Prüfung (ereignisNeuesInstrumentMarkieren).
  if (bereichFeldHatRolle(sektorId, feldId, 'instrumenteListe')) ereignisNeuesInstrumentMarkieren(instrumentTypeOf(neu), neu.id, new Date());
  // U2-ADR-103 (A1): der Zähler trägt Politik A — beim Hintergrundwechsel wird nur gewipt, wenn er
  // auf 0 steht. Listen-Ziele sind KEIN Sonderfall: `wizardSchrittSetzen` schreibt je nach Wizard-Ziel
  // über `sektorFeldSetzen`, `situationFeldSetzen` ODER hier durch. kiwiz ist ein Listen-Ziel; ohne
  // diese Zeile bliebe der Zähler nach drei ausgefüllten Schritten auf 0, der Wipe liefe, und die
  // Eingabe wäre weg — `data` ist die einzige Kopie, der Autosave schreibt nur RAM.
  // Sicher gegen Über-Markieren: `urheberschaftAnhaengen` oben wirft ohne Akteur; dies ist ein reiner
  // Nutzer-Edit-Pfad, kein stiller Lade- oder Migrationsweg.
  markiereUngespeichert(1);
  return stempel;
}
function _listenStempelExtra(eintrag, aenderung) {
  return (eintrag && eintrag.id) ? { eintragId: eintrag.id, listenAenderung: aenderung } : undefined;
}
// `extra` (optional, 30.11.2026): Herkunft wie bei -Hinzufuegen, z. B. { eingabeArt: 'import', quelle } aus dokumentModulDatensatzUebernehmen.
function listenEintragAktualisieren(sektorId, feldId, index, eintrag, extra) {
  if (!data) throw _keinDepotFehler();
  _listenEintragRefPruefen(sektorId, feldId, eintrag);   // A56 — wie bei -Hinzufuegen
  const liste = _listeOder(sektorId, feldId);
  if (typeof index !== 'number' || index < 0 || index >= liste.length) {
    throw _kennungsFehler('listen-index-ausserhalb', '', index);
  }
  const stempel = urheberschaftAnhaengen(sektorId, feldId, Object.assign({}, extra || {}, _listenStempelExtra(liste[index], 'geaendert') || {}));
  liste[index] = eintrag && typeof eintrag === 'object' ? Object.assign({}, eintrag) : {};
  codeSlotSicherstellen(sektorId, feldId);
  markiereUngespeichert(1);   // U2-ADR-103 (A1) — Begründung bei `listenEintragHinzufuegen`
  return stempel;
}
function listenEintragEntfernen(sektorId, feldId, index) {
  if (!data) throw _keinDepotFehler();
  const liste = _listeOder(sektorId, feldId);
  if (typeof index !== 'number' || index < 0 || index >= liste.length) {
    throw _kennungsFehler('listen-index-ausserhalb', '', index);
  }
  // Der Entfernt-Stempel trägt nur die Kennung, nie Inhalt: Gelöschtes bleibt nicht im Depot stehen.
  const stempel = urheberschaftAnhaengen(sektorId, feldId, _listenStempelExtra(liste[index], 'entfernt'));
  liste.splice(index, 1);
  codeSlotSicherstellen(sektorId, feldId);
  markiereUngespeichert(1);   // U2-ADR-103 (A1) — Begründung bei `listenEintragHinzufuegen`
  return stempel;
}
// U2-ADR-065: einen Listen-Eintrag um eine Position verschieben (richtung -1 = hoch, +1 = runter).
// Reihenfolge ist ein Bürger-Willen (z. B. Ersatz-Reihenfolge bei „nacheinander"); kein Stempel, da
// keine Werte geändert werden. Ränder ohne Wrap; ungültiger Index → false.
function listenEintragVerschieben(sektorId, feldId, index, richtung) {
  if (!data) throw _keinDepotFehler();
  const liste = _listeOder(sektorId, feldId);
  const ziel = index + richtung;
  if (typeof index !== 'number' || index < 0 || index >= liste.length) return false;
  if (ziel < 0 || ziel >= liste.length) return false;
  const tmp = liste[index]; liste[index] = liste[ziel]; liste[ziel] = tmp;
  markiereUngespeichert(1);
  return true;
}

// Anzeige-Name eines Akteurs (Person aus data.menschen[]); '' wenn unbekannt.
/* DER NAME DER PERSON IN EINER AUSGABE (Befund NAME-ZURUECKGEHALTEN, 20.12.2026). Zurückhalten gilt für die Weitergabe, auch für den
   zusammengesetzten und den gespeicherten Namen: hinaus geht nur, was freigegeben ist, ohne Rest kein Name. Festgemacht an der
   Kennung der Person, nicht am Text: für die Inhaberin (im Sub-Depot auch für die handelnde Person aus dem Anker) wird der Name aus
   der Identität gerechnet, sobald sie einen Namensbestandteil zurückhält; jeder andere Name bleibt, wie er steht. Bildschirm und
   Speicherung sind davon nicht berührt. */
function _identitaetDes(depot) { const b = bereichMitRolle('ankerNameFelder'); return (b && depot && depot.sektoren && depot.sektoren[b]) || {}; }
// Welche Felder den Namen tragen, sagt die Vorlage (Rolle `ankerNameFelder`); dieselbe Rolle speist den gespeicherten Namen.
function _namensfelder() { const b = bereichMitRolle('ankerNameFelder'); return (b && bereichRolle(b, 'ankerNameFelder')) || []; }
function _nameArea() { return bereichMitRolle('ankerNameFelder') || ''; }
/* The second family name is part of the family name: is that one held back, the second is too, wherever a name is built (2026-12-25). An overview may offer
   only the family name; the second one alone would otherwise remain as the name. Probe: tests/name-zurueckgehalten.test.js. */
function _namensfeldZurueck(feld, depot) {
  const b = _nameArea(), [, last, second] = PERSON_NAME_PARTS, held = (f) => feldIstSensibel(feldDefFuer(b, f) || { id: f }, b, depot);
  return held(feld) || (feld === personField(second) && held(personField(last)));
}
// For a reader of the fields of an area: a part of the name by the rule above, every other field by its own release.
function _personFieldWithheld(area, field) {
  return area === _nameArea() && _namensfelder().includes(field) ? _namensfeldZurueck(field, data) : feldIstSensibel(feldDefFuer(area, field) || { id: field }, area);
}
function nameZurueckgehalten(depot) {
  const id = _identitaetDes(depot);
  return _namensfelder().some((f) => !!id[f] && _namensfeldZurueck(f, depot));
}
function identitaetOhneZurueckgehaltenenNamen(depot) {
  const aus = Object.assign({}, _identitaetDes(depot));
  for (const f of _namensfelder()) if (aus[f] && _namensfeldZurueck(f, depot)) delete aus[f];
  return aus;
}
