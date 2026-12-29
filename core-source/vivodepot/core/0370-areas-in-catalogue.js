
/* DER KATALOG DER BEREICHE — alles, was dieses Produkt als Bereich KENNT, gleich ob es ihn zeigt.
   `SEKTOREN` und die Bereichs-Registry, ungefiltert. `bereicheAlle()` darunter ist die ANZEIGE:
   es filtert `bereichssatz` und `bereichsErsatz` heraus (U2-ADR-160, U2-ADR-348), und in Pro fehlen
   dort die ruhenden Bürger-Bereiche. Wer eine Eigenschaft der DEFINITION pflegt — die Beschriftung
   eines Feldes gehört dazu —, braucht diese Liste, sonst trägt ein Bereich, der später geweckt
   wird, seine Definition unvollständig. Reihenfolge ohne Bedeutung; kein Bereich doppelt. */
function _bereicheImKatalog() {
  const raus = Array.isArray(SEKTOREN) ? SEKTOREN.slice() : [];
  const ids = new Set(raus.map((s) => s && s.id));
  for (const r of (Array.isArray(_BEREICHS_MODUL_REGISTRY) ? _BEREICHS_MODUL_REGISTRY : [])) {
    if (r && !ids.has(r.id)) { raus.push(r); ids.add(r.id); }
  }
  return raus;
}

/* Alle Bereiche: die dreizehn eingebauten, danach die angedockten in Registrierungs-
   Reihenfolge — dieselbe Bauart wie `alleImportFormate`/`institutionsArtenAlle`.
   `SEKTOREN` bleibt eingefroren und unangetastet; die 705 Datenstellen, die eine
   bestimmte Bereichs-ID nennen, sind von diesem Umbau nicht berührt. */
function bereicheAlle() {
  // Etappe 2g (U2-ADR-160) — ein gesetzter Bereichssatz filtert die eingebauten dreizehn.
  // U2-ADR-253-Nachtrag (04.09.2026): ECHTE Dritt-Module bleiben davon
  // unberührt — eine angedockte ID kann nie in bereichssatz stehen, die Auswahl-Checkboxen
  // kamen nie aus etwas anderem als den nativen dreizehn. Nur ein Registry-Eintrag, dessen
  // ID in BEREICH_IDS_EINGEBAUT steht, wird bereichssatz-gefiltert (heute strukturell
  // unerreichbar — bereichsModulPruefen weist genau diese IDs als 'reserviert' zurück —,
  // vorgesehen für das erste-Partei-Modul `buergerdepot`, dessen Andock-Weg noch offen ist).
  // Ohne diese Unterscheidung würde ein naiver „Registry auch filtern"-Fix JEDES Dritt-Modul
  // unsichtbar machen, sobald irgendein bereichssatz gesetzt ist — ein neuer, schlimmerer
  // Fehler statt der behobenen Lücke.
  const bereichssatz = (data && Array.isArray(data.bereichssatz)) ? data.bereichssatz : null;
  // U2-ADR-348 (vorläufig) — zweiter, von `bereichssatz` UNABHÄNGIGER Filter: `_BEREICH_IDS_ERSETZT`
  // ist ein GERÜST-Feld (keine Depot-Eigenschaft), das ein `bereichsErsatz`-Block im eingebetteten
  // Bündel beim Booten setzt. Leer im Regelbetrieb (kein Bündel nutzt den Block) — dann ändert
  // dieser Schritt nichts, derselbe Rückgabewert wie vor U2-ADR-348.
  const nachErsatz = _BEREICH_IDS_ERSETZT.length
    ? SEKTOREN.filter((s) => !_BEREICH_IDS_ERSETZT.includes(s.id) || _BEREICH_IDS_RUHEND.includes(s.id))
    : SEKTOREN;
  // U2-ADR-348-Nachtrag — ein `bereichsErsatz`-erzeugter Sektor lebt zwar in SEKTOREN
  // (wie die nativen), ist aber vom bereichssatz-Filter AUSGENOMMEN, wörtlicher Spiegel der
  // Registry-Ausnahme drei Zeilen weiter unten: er ist keine Auswahl innerhalb des Produkts,
  // er IST das Produkt. `_BEREICH_IDS_AUS_ERSATZ` leer im Regelbetrieb — kein Effekt.
  const basis = bereichssatz
    ? nachErsatz.filter((s) => _BEREICH_IDS_AUS_ERSATZ.includes(s.id) || bereichssatz.includes(s.id))
    : nachErsatz;
  /* Stufe 2 (09.09.2026) — DERSELBE Ersatz-Filter auch auf der Registry, und das ist NICHT
     der naive „Registry auch filtern"-Fix, vor dem der Kommentar oben warnt. Jener galt dem
     `bereichssatz`-Filter, dessen Liste BELIEBIGE IDs tragen kann; er hätte jedes
     Dritt-Modul unsichtbar gemacht. `_BEREICH_IDS_ERSETZT` ist etwas anderes: die Liste ist
     über die EINGEBAUTE Menge geschlossen (sie entsteht als `BEREICH_IDS_EINGEBAUT.filter(…)`, s. „Nachtrag
     18.09.2026 (B12-Reparatur)“) und kann darum gar kein Dritt-Modul treffen.

     Warum es sie braucht: seit Stufe 2 lebt ein eingebauter Bereich in der REGISTRY (ab Werk
     gesät), nicht mehr nur in SEKTOREN. Ohne diesen Filter tauchte `wohnen` in einem
     Pro-Zuschnitt wieder auf, obwohl Pro es ersetzt. */
  const registryNachErsatz = _BEREICH_IDS_ERSETZT.length
    ? _BEREICHS_MODUL_REGISTRY.filter((s) => !_BEREICH_IDS_ERSETZT.includes(s.id) || _BEREICH_IDS_RUHEND.includes(s.id))
    : _BEREICHS_MODUL_REGISTRY;
  const registry = bereichssatz
    ? registryNachErsatz.filter((s) => !BEREICH_IDS_EINGEBAUT.includes(s.id) || bereichssatz.includes(s.id))
    : registryNachErsatz;
  return registry.length ? _bereicheKanonischOrdnen(basis, registry) : basis;
}

/* DIE REIHENFOLGE, UND SIE IST FÜR DIE BÜRGERIN SICHTBAR (Stufe 2, 09.09.2026).

   Die Registry wurde bis hierher hinten angehängt. Solange sie nur Dritt-Module trug, war
   das richtig. Seit ein EINGEBAUTER Bereich ab Werk gesät wird, stünde `wohnen` nach
   `persoenliches` — dem laut U2-ADR-041 letzten Bereich.

   `BEREICH_IDS_EINGEBAUT` trägt damit eine zweite Bedeutung: Menge UND Folge. Ein
   eingebauter Bereich bekommt seinen kanonischen Platz; ein FREMDER wird weiter angehängt,
   denn er hat dort keinen.

   ES WIRD NUR EINGEFÜGT, NIE UMSORTIERT. Das ist wichtig für Produkte mit `bereichsErsatz`:
   deren Sektoren stehen in SEKTOREN und haben keinen Rang in `BEREICH_IDS_EINGEBAUT`; ein
   Sortieren würde sie verschieben.

   NICHT AN DER ANZEIGE MESSEN: `bereicheNachCluster()` schlüsselt über die ID, nicht über
   die Position. Gemessen am 09.09.2026 über alle dreizehn ändert ein hinten angehängter
   Bereich die Gruppierung bei FÜNF von ihnen gar nicht — den Cluster-Schlusslichtern, und
   `wohnen` ist eines davon. Eine Reihenfolge-Probe gegen die Seitenleiste wäre hier grün,
   während diese Folge falsch ist. */
function _bereicheKanonischOrdnen(basis, registry) {
  const rang = (id) => {
    const i = BEREICH_IDS_EINGEBAUT.indexOf(id);
    return i === -1 ? Infinity : i;
  };
  const liste = basis.slice();
  const fremd = [];
  for (const s of registry) {
    /* Dublettensperre (18.09.2026, Fund an Pro: bereicheAlle() zeigte die Pro-Bereiche doppelt,
       weil sowohl `basis` als auch `registry` dieselbe fremde ID einspeisten —
       dieselbe SEKTOREN/Registry-Überschneidung wie unten bei den eingebauten, nur ungeschützt,
       weil `fremd` bis hierher nie geprüft wurde: eine fremde ID hing entweder in `basis`
       (SEKTOREN trägt seit dem Boot-Schnappschuss auch fremde Bereiche, s. dort) oder in
       `registry` — nie als Annahme geprüft, dass sie nur einmal von beiden kommt. Prüft gegen
       BEIDE bisherigen Ziele (`liste`, das schon `basis` enthält, und `fremd` selbst gegen eine
       intern doppelte Registry), Wächter statt Umbau, wie beim eingebauten Zweig unten. */
    if (rang(s.id) === Infinity) {
      if (liste.some((x) => x.id === s.id) || fremd.some((x) => x.id === s.id)) continue;
      fremd.push(s);
      continue;
    }
    /* BLEIBT, KEIN WEGWERF-WÄCHTER — basis (SEKTOREN) und registry (_BEREICHS_MODUL_REGISTRY)
       galten früher als disjunkt für eingebaute IDs: eine native ID stand entweder hier oder
       dort, nie in beiden. Seit SEKTOREN einen Spiegel der Registry trägt (Boot-Schnappschuss,
       s. dort), würde dieselbe ID sonst doppelt eingefügt — gemessen, reproduziert: bereicheAlle()
       lieferte 26 statt 13. Ein Wächter genügt hier statt eines Umbaus: bereits vorhanden
       überspringen, kein zweiter Eintrag derselben ID — derselbe Dublettenwächter, den der
       `fremd`-Zweig oben seit dem 18.09.2026 ebenfalls trägt. */
    if (liste.some((x) => x.id === s.id)) continue;
    const r = rang(s.id);
    let pos = liste.findIndex((x) => rang(x.id) > r);
    if (pos === -1) pos = liste.length;
    liste.splice(pos, 0, s);
  }
  return fremd.length ? liste.concat(fremd) : liste;
}

/* ════ U2-ADR-246 (04.09.2026) — Situationen werden andockbar ════════════════════════════
   Vor diesem ADR konnte ein angedocktes Modul Bereiche mitbringen, aber nie eine Situation
   anlegen oder ihr ein eigenes Feld geben — beim Bau des Pro-Moduls gefunden, entschieden: „das ist eine Gerüst-Fähigkeit, nach dem Einfrieren nicht ohne den
   Kern anzufassen nachrüstbar" UND der Bürgerdepot-Umbau (die damals dreizehn Bereiche werden ein Modul)
   braucht sie für seine eigenen Situationen. KEINE neue Bauform — „Situation" bleibt derselbe
   Baustein, der bestehende Weg (Registry → Index → Vorlage-Übersetzung → Wert-Speicher →
   Render) wird an jeder Station für Module geöffnet, genau wie er es für Bereiche schon ist.
   Jede Funktion unten ist ein wörtlicher Spiegel ihres Bereichs-Gegenstücks — wo eine
   Entscheidung abweicht, steht der Grund daneben, nicht stillschweigend. */
/* U2-ADR-246: `SITUATION_IDS_EINGEBAUT` selbst steht NICHT hier — `SITUATIONEN` ist an dieser
   Stelle im Skript noch nicht deklariert (das Array folgt erst weiter unten). Die Konstante
   steht stattdessen direkt neben `SITUATION_BY_ID`, im selben Halt wie bei Bereichen
   (`BEREICH_IDS_EINGEBAUT` steht neben `SEKTOR_BY_ID` — dort existiert `SEKTOREN` bereits
   früher im Skript, bei Situationen ist die Reihenfolge umgekehrt). Alle Funktionen unten
   lesen `SITUATION_IDS_EINGEBAUT` nur zur AUFRUFZEIT (Funktionskörper, nicht Modulebene) —
   das ist unproblematisch, weil das ganze Skript längst einmal durchgelaufen ist, bevor
   irgendein Aufrufer eine dieser Funktionen tatsächlich ruft. */
/* Prüft ein Situations-Modul. Form:
     { modulTyp: 'situation', moduleVersion: 1, herkunft: '...', sprache: 'de',
       situationen: { 'pro-notfall': { icon: 'alertTriangle', titel: 'Notfall',
                       bloecke: [ { id: 'aus-ihren-bereichen',
                                    eintraege: [ {quelle:'pro-vertretung-vollmachten', feld:'x'} ] } ] } } }
   `bloecke` darf bei der Registrierung bereits `{quelle, feld}`-Züge auf BESTEHENDE Felder
   (nativ oder angedockt) enthalten — die lösen über `_bereichZuSektorId`/`SEKTOR_BY_ID` schon
   heute identisch auf, unabhängig davon, ob die Quelle nativ oder angedockt ist (keine neue
   Auflösung nötig). Situationseigene Felder (`{feld:{...}}`) kommen NICHT über diesen Weg,
   sondern über die signierte Vorlage (s. `_situationZuSituationId`/`_TEMPLATE_FELD_BEKANNTE_
   SCHLUESSEL` weiter unten) — derselbe Schnitt wie bei Bereichen (Container vs. Feld-Inhalt). */
const _SITUATION_ID_FORM = _kennungsForm(/^[a-z][a-z0-9-]{1,39}$/);
const SITUATION_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'herkunft', 'situationen',
  'sprache', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
function situationsModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', situationen: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (SITUATION_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', situationen: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', situationen: null, verworfene };
  }
  if (!modul.situationen || typeof modul.situationen !== 'object' || Array.isArray(modul.situationen)) {
    return { gueltig: false, grund: 'situationen', situationen: null, verworfene };
  }
  const _sprGrund = _modulSpracheGrund(modul);
  if (_sprGrund) return { gueltig: false, grund: _sprGrund, situationen: null, verworfene };
  const situationen = [];
  for (const id of Object.keys(modul.situationen)) {
    const roh = modul.situationen[id];
    if (!roh || typeof roh !== 'object') { verworfene.push({ id, grund: 'kein-objekt' }); continue; }
    if (!_SITUATION_ID_FORM.test(id)) { verworfene.push({ id, grund: 'id' }); continue; }
    if (_nameReserved(SITUATION_IDS_EINGEBAUT, id)) { verworfene.push({ id, grund: 'reserviert' }); continue; }
    const titel = typeof roh.titel === 'string' ? roh.titel.trim() : '';
    if (!titel) { verworfene.push({ id, grund: 'kein-titel' }); continue; }
    let bloecke = [];
    if (roh.bloecke !== undefined) {
      if (!Array.isArray(roh.bloecke)) { verworfene.push({ id, grund: 'bloecke', hinweis: STRINGS.einlassHinweisSituationBloecke }); continue; }
      let blockFehler = false;
      for (const blk of roh.bloecke) {
        if (!blk || typeof blk !== 'object' || !Array.isArray(blk.eintraege)) { blockFehler = true; break; }
        for (const e of blk.eintraege) {
          // NUR {quelle, feld}-Züge sind hier erlaubt — ein eigenes Feld ({feld:{...}}) kommt
          // ausschließlich über die signierte Vorlage, s. Kopfkommentar oben. Ein Modul, das hier
          // ein Feld-Objekt einschmuggeln wollte, wird komplett verworfen (Name statt Stille).
          if (!e || typeof e.quelle !== 'string' || typeof e.feld !== 'string') { blockFehler = true; break; }
        }
        if (blockFehler) break;
      }
      if (blockFehler) { verworfene.push({ id, grund: 'bloecke', hinweis: STRINGS.einlassHinweisSituationBloecke }); continue; }
      // Feld-Umzüge (U2-ADR-479, Z04): eine Depot-Kopie aus einer früheren Fassung verweist noch auf den alten Ort
      // (`assets`/`homeSize`); angemeldet wird sie mit dem heutigen. Das Modul selbst bleibt, wie es kam.
      bloecke = roh.bloecke.map((blk) => Object.assign({}, blk, { eintraege: blk.eintraege.map((e) => {
        const neu = _kennungUmgezogen(e.quelle + '.' + e.feld);
        const i = neu.indexOf('.');
        return neu === e.quelle + '.' + e.feld ? e : Object.assign({}, e, { quelle: neu.slice(0, i), feld: neu.slice(i + 1) });
      }) }));
    }
    situationen.push(Object.freeze({
      id, icon: _modulIconPruefen(roh, id, verworfene, 'star'),
      bloecke: Object.freeze(bloecke), angedockt: true, herkunft: modul.herkunft,
      // Spiegel des Bereichs-Getters (Zeile ~13190): die Rubrik schaltet mit der aktiven
      // Sprache mit, ohne dass das Modul neu registriert werden muss.
      get titel() { return _bereichLabelText(id, titel); },
    }));
  }
  if (!situationen.length) return { gueltig: false, grund: 'leer', hinweis: _einlassHinweisFuerLeer(verworfene), situationen: null, verworfene };
  return { gueltig: true, grund: null, situationen, verworfene };
}
function _situationsModuleAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.situationsModule)) ? ziel.situationsModule : [], 'situationsModule');
  const registry = [];
  const gesehen = Object.create(null);
  SITUATIONEN_MODUL_VERWORFEN.length = 0;
  let n = 0;
  for (const m of liste) {
    const geprueft = situationsModulPruefen(m);
    if (!geprueft.gueltig) {
      SITUATIONEN_MODUL_VERWORFEN.push({ herkunft: (m && m.herkunft) || null, grund: geprueft.grund || 'ungueltig' });
      continue;
    }
    for (const v of geprueft.verworfene) SITUATIONEN_MODUL_VERWORFEN.push(v);
    for (const s of geprueft.situationen) {
      // Zwei Module, dieselbe ID: der erste gewinnt, der zweite wird BENANNT (Spiegel der
      // Bereichs-Regel, Zeile ~13225) — kein strengeres Verhalten für Situationen erfunden.
      if (gesehen[s.id]) { SITUATIONEN_MODUL_VERWORFEN.push({ id: s.id, grund: 'doppelt' }); continue; }
      gesehen[s.id] = true;
      registry.push(s);
    }
    n++;
  }
  _SITUATIONEN_MODUL_REGISTRY = registry;
  _situationIndexNeuBauen();
  return n;
}
// Alle Situationen: die eingebauten, danach die angedockten in Registrierungs-Reihenfolge —
// wörtlicher Spiegel von `bereicheAlle()`. Kein `bereichssatz`-Analog: Situationen werden nie
// je Depot gefiltert (anders als Bereiche seit U2-ADR-160).
function situationenAlle() {
  return _SITUATIONEN_MODUL_REGISTRY.length ? SITUATIONEN.concat(_SITUATIONEN_MODUL_REGISTRY) : SITUATIONEN;
}
function _situationIndexNeuBauen() {
  SITUATION_BY_ID = Object.freeze(Object.fromEntries(situationenAlle().map(s => [s.id, s])));
}

/* ════ U2-ADR-435 (19.09.2026) — Angehörigen-Vorlagen: Inhalt, kein Gerüst ═══════════════
   Wörtlicher Spiegel von `situationsModulPruefen`/`_situationsModuleAusDepotAnmelden` direkt
   oberhalb — GLEICHE Form, GLEICHER Einlassweg-Aufbau, aber bewusst ein EIGENES, PARALLELES
   Register: eine Angehörigen-Vorlage ist kein Anlass der Eigentümerin und darf nie in
   `situationenAlle()`/der Anlass-Auswahl auftauchen (kein `angedockt`-Riegel, kein
   `SITUATION_IDS_EINGEBAUT`-Vorbehalt nötig — ALLE Angehörigen-Vorlagen sind gleichrangig
   Inhalt, ob ab Werk gesät oder von der Datei mitgebracht, s. U2-ADR-435 „Angehörigen-Blätter
   sind Template, kein Gerüst").

   KEIN LEBENDIGER TITEL-GETTER (Unterschied zu `situationsModulPruefen`s `get titel()`): eine
   Vorlage ist bereits auf EINE Sprache/EINEN Rechtsraum festgelegt (Schlüssel `sprache` +
   optional `rechtsraum`/`berufsstand`/`bereich`) — sie muss nicht mit einem Sprachwechsel der
   Eigentümerin mitschalten, sie IST die Sprache dieses Rechtsraums. Titel/Einführung bleiben
   darum reine, inline mitgelieferte Werte. */
const ANGEHOERIGEN_VORLAGE_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'herkunft',
  'sprache', 'rechtsraum', 'rechtsraumName', 'berufsstand', 'berufsstandName', 'bereich', 'situationen', 'appVersion',
  // Marken, die der Einlassweg selbst setzt (modulEinlassen/-Geprueft) — wie bei den übrigen Registern.
  'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft', 'pruefstufe', 'beleg']);
// Unterstrich erlaubt: zwei der fünf ab-Werk-Blatt-IDs (behoerden_nachlass, meine_menschen) stehen
// so in bestehenden Depots (Empfängerkreise `blatt`, Anlass-Export) — umbenennen bräche sie.
const _ANGEHOERIGEN_VORLAGE_ID_FORM = /^[a-z][a-z0-9_-]{1,39}$/;

/* `arten` at an entry of a sheet: which kinds of row of the list the sheet needs (kinds of provision documents). A sheet that names a list without
   `arten` carries every row. A wrong value drops the sheet; it never widens it. */
function _sheetKindsValid(kinds) { return kinds === undefined || (_sheetTypesValid(kinds) && kinds.length > 0); }
// A list of types at a sheet, of documents or of rows.
function _sheetTypesValid(list) {
  return Array.isArray(list) && list.length <= 40 && list.every((t) => typeof t === 'string' && /^[a-z][a-z0-9_-]{1,39}$/.test(t));
}
function angehoerigenVorlagePruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', situationen: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (ANGEHOERIGEN_VORLAGE_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  // Der Einlass routet über modul.modulTyp — der Wert ist der Schlüssel des Registers (wie in der Lese-App).
  if (modul.modulTyp !== undefined && modul.modulTyp !== 'angehoerigenVorlage') {
    return { gueltig: false, grund: 'modulTyp', situationen: null, verworfene };
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', situationen: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', situationen: null, verworfene };
  }
  if (typeof modul.sprache !== 'string' || !modul.sprache.trim()) {
    return { gueltig: false, grund: 'sprache', situationen: null, verworfene };
  }
  // `rechtsraumName`/`berufsstandName`: der Name, den die Bürgerin liest („Deutschland", „Hebammen"), in der
  // Sprache der Vorlage — er steht in der Vorlage, nicht im Code („Gilt für: …").
  for (const k of ['rechtsraum', 'rechtsraumName', 'berufsstand', 'berufsstandName', 'bereich']) {
    if (modul[k] !== undefined && (typeof modul[k] !== 'string' || !modul[k].trim())) {
      return { gueltig: false, grund: k, situationen: null, verworfene };
    }
  }
  if (!modul.situationen || typeof modul.situationen !== 'object' || Array.isArray(modul.situationen)) {
    return { gueltig: false, grund: 'situationen', situationen: null, verworfene };
  }
  // Reiner Text (dieselbe Grenze wie bereichsModulPruefen/situationsModulPruefen): jede
  // Zeichenkette einer Vorlage ist reiner Text, sonst fällt die gesamte Vorlage, benannt.
  const _html = _nichtReineTextStellen(modul.situationen, '');
  if (_html.length) return { gueltig: false, grund: 'kein-reiner-text', situationen: null, verworfene, stellen: _html };
  const situationen = [];
  for (const id of Object.keys(modul.situationen)) {
    const roh = modul.situationen[id];
    if (!roh || typeof roh !== 'object') { verworfene.push({ id, grund: 'kein-objekt' }); continue; }
    if (!_ANGEHOERIGEN_VORLAGE_ID_FORM.test(id)) { verworfene.push({ id, grund: 'id' }); continue; }
    const titel = typeof roh.titel === 'string' ? roh.titel.trim() : '';
    if (!titel) { verworfene.push({ id, grund: 'kein-titel' }); continue; }
    let bloecke = [];
    if (roh.bloecke !== undefined) {
      if (!Array.isArray(roh.bloecke)) { verworfene.push({ id, grund: 'bloecke' }); continue; }
      let blockFehler = false;
      for (const blk of roh.bloecke) {
        if (!blk || typeof blk !== 'object' || !Array.isArray(blk.eintraege)) { blockFehler = true; break; }
        for (const e of blk.eintraege) {
          if (!e || typeof e.quelle !== 'string' || typeof e.feld !== 'string' || !_sheetKindsValid(e.arten)) { blockFehler = true; break; }
        }
        if (blockFehler) break;
      }
      if (blockFehler) { verworfene.push({ id, grund: 'bloecke' }); continue; }
      bloecke = roh.bloecke;
    }
    // Empfänger-Baustein (optional): das Blatt erklärt seinen Empfängerkreis selbst — { id, label, hint?, weit? }.
    let baustein;
    if (roh.baustein !== undefined) {
      const bz = roh.baustein;
      const ok = bz && typeof bz === 'object' && !Array.isArray(bz) && typeof bz.id === 'string' && /^[a-z][a-z0-9-]{1,39}$/.test(bz.id)
        && typeof bz.label === 'string' && bz.label.trim() && (bz.hint === undefined || typeof bz.hint === 'string')
        && (bz.weit === undefined || typeof bz.weit === 'boolean');
      if (!ok) { verworfene.push({ id, grund: 'baustein' }); continue; }
      baustein = Object.freeze({ id: bz.id, label: bz.label, hint: bz.hint || '', weit: bz.weit === true });
    }
    // Dokumenttypen (optional): welche Dokumente dieses Blatt zeigt — das Blatt legt es fest, nicht der Kern.
    // `dokumenttypenVorschlag: true` markiert die Auswahl als Ausgangsbelegung („Vorschlag").
    let dokumenttypen;
    if (roh.dokumenttypen !== undefined) {
      const dt = roh.dokumenttypen;
      const ok = _sheetTypesValid(dt)
        && (roh.dokumenttypenVorschlag === undefined || typeof roh.dokumenttypenVorschlag === 'boolean');
      if (!ok) { verworfene.push({ id, grund: 'dokumenttypen' }); continue; }
      dokumenttypen = Object.freeze(dt.slice());
    }
    situationen.push(Object.freeze({
      id, icon: _modulIconPruefen(roh, id, verworfene, 'users'), titel, baustein,
      dokumenttypen, dokumenttypenVorschlag: dokumenttypen ? roh.dokumenttypenVorschlag === true : undefined,
      einfuehrung: (typeof roh.einfuehrung === 'string' && roh.einfuehrung.trim()) ? roh.einfuehrung : undefined,
      bloecke: Object.freeze(bloecke),
      herkunft: modul.herkunft, sprache: modul.sprache,
      rechtsraum: modul.rechtsraum, rechtsraumName: modul.rechtsraumName,
      berufsstand: modul.berufsstand, berufsstandName: modul.berufsstandName, bereich: modul.bereich,
    }));
  }
  if (!situationen.length) return { gueltig: false, grund: 'leer', hinweis: _einlassHinweisFuerLeer(verworfene), situationen: null, verworfene };
  return { gueltig: true, grund: null, situationen, verworfene };
}

let _ANGEHOERIGEN_VORLAGEN_MODUL_REGISTRY = null;   // null = noch nie aufgebaut, s. angehoerigenSituationenAlle()
const ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN = [];

function _angehoerigenVorlagenAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  // Rangfolge wie bei Bereich/Situation/Logikmodul (U2-ADR-387/398): die lebendige
  // Ab-Werk-Konstante DIESES Produkts zuerst, danach die von der Datei mitgebrachten Vorlagen.
  let abWerk = (Array.isArray(AB_WERK_ANGEHOERIGEN_QUELLEN) ? AB_WERK_ANGEHOERIGEN_QUELLEN : []);
  const mitschriftVerworfen = [];
  // Kein lebendes Ab-Werk in diesem Programm (nacktes Gerüst): die Datei bringt die Vorlagen des
  // Produkts, das sie angelegt hat, in `abWerkMitschrift.angehoerigen` mit (Mitschrift nur ohne).
  if (!abWerk.length) {
    try { if (ziel && ziel.abWerkMitschrift && Array.isArray(ziel.abWerkMitschrift.angehoerigen)) abWerk = _mitschriftNachInhalt(ziel.abWerkMitschrift.angehoerigen, mitschriftVerworfen); } catch (_) { /* nicht lesbar: bleibt leer */ }
  }
  const vonDatei = _depotModuleWirksam((ziel && Array.isArray(ziel.angehoerigenVorlagenModule)) ? ziel.angehoerigenVorlagenModule : [], 'angehoerigenVorlagenModule');
  const liste = abWerk.concat(vonDatei);
  const registry = [];
  const gesehen = Object.create(null);
  const abWerkBlaetter = Object.create(null);
  ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN.length = 0;
  for (const v of mitschriftVerworfen) ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN.push(v);
  let n = 0;
  for (let i = 0; i < liste.length; i++) {
    const m = liste[i];
    const istAbWerk = i < abWerk.length;
    const geprueft = angehoerigenVorlagePruefen(m);
    if (!geprueft.gueltig) {
      ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN.push({ herkunft: (m && m.herkunft) || null, grund: geprueft.grund || 'ungueltig' });
      continue;
    }
    for (const v of geprueft.verworfene) ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN.push(v);
    for (const s0 of geprueft.situationen) {
      // Vertrauensmarke: ab Werk und Mitschrift gelten als vom Produkt; eine Vorlage aus der Datei ist
      // `ungeprueft`, solange der Einlass keine verifizierte Signatur belegt hat (`ungeprueft === false`).
      // Schutz-Wagen S2: verifiziert nur aus der Ladeprüfung (modulBelegGeprueft), nie aus dem Feld `ungeprueft`.
      const istUngeprueft = istAbWerk ? false : !modulBelegGeprueft(m);
      /* Ein ‚weiter' Baustein gibt auch als sensibel markierte Felder frei. Das darf nur ein Blatt vom Produkt
         oder mit verifizierter Signatur erklären — bei einer ungeprüften Vorlage wird `weit` auf falsch gesetzt. */
      const baustein = (s0.baustein && istUngeprueft && s0.baustein.weit) ? Object.freeze(Object.assign({}, s0.baustein, { weit: false })) : s0.baustein;
      // `abWerk` ist die eigene Angabe des Registers: `ungeprueft === false` tragen auch signierte fremde Blätter.
      const s = Object.freeze(Object.assign({}, s0, { baustein, ungeprueft: istUngeprueft, abWerk: istAbWerk }));
      if (gesehen[s.id]) {
        /* Wie bei der Beschriftung eines eingebauten Bereichs (U2-ADR-331): ein ab Werk gelieferter Blatt-
           Text gehört dem Produkt, nicht einem unverifizierten Modul aus einer Datei — ein Modul, dessen
           Signaturkette verifiziert wurde, darf ihn ersetzen. Ohne diese Ersatzregel wäre ein signiertes
           Update eines ab-Werk-Blatts nie möglich; ohne die Verifikation wäre jede Datei ein Überschreiber. */
        if (!istAbWerk && !!modulBelegGeprueft(m) && abWerkBlaetter[s.id]) {
          const idx = registry.findIndex((x) => x.id === s.id);
          if (idx >= 0) { registry[idx] = s; abWerkBlaetter[s.id] = false; continue; }
        }
        ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN.push({ id: s.id, grund: 'doppelt' });
        continue;
      }
      gesehen[s.id] = true;
      if (istAbWerk) abWerkBlaetter[s.id] = true;
      registry.push(s);
    }
    n++;
  }
  _ANGEHOERIGEN_VORLAGEN_MODUL_REGISTRY = registry;
  return n;
}
function angehoerigenVorlageEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}
// Alle Angehörigen-Situationen, gleich aus welcher Vorlage — additiv, wörtlich der
// Beispielfall der Entscheidung (mehrere Rechtsraum-Vorlagen + eine Berufs-Vorlage in einem Depot, keine
// schließt die andere aus): jede geladene Vorlage trägt ihre Situationen unverändert bei,
// nichts wird zusammengeführt oder gefiltert. Der Renderer (Kern-Vorschau/Lese-App) zeigt
// jede Situation mit ihrer eigenen `herkunft`/`rechtsraum`/`berufsstand`-Kennzeichnung.
function angehoerigenSituationenAlle() {
  // Vor dem ersten Depot-Laden ist die Registry noch nie gebaut worden; die Ab-Werk-Blätter
  // dieses Produkts gehören trotzdem schon dazu (sie kommen aus dem Gerüst-Bau, nicht aus dem Depot).
  if (_ANGEHOERIGEN_VORLAGEN_MODUL_REGISTRY === null) {
    try { _angehoerigenVorlagenAusDepotAnmelden(null); } catch (_) { _ANGEHOERIGEN_VORLAGEN_MODUL_REGISTRY = []; }
  }
  return _ANGEHOERIGEN_VORLAGEN_MODUL_REGISTRY.slice();
}

/* ════ U2-ADR-250 (04.09.2026) — Assistenten werden andockbar ═══════════════════════════
   Zweiter Teil derselben Lücke wie Situationen (U2-ADR-246, direkt oberhalb): vor diesem ADR
   konnte ein angedocktes Modul keinen eigenen Assistenten mitbringen. Wörtlicher Spiegel der
   Situationen-Fähigkeit — Registry → Index → Merge, dieselbe Reihenfolge, dasselbe
   Kollisionsverhalten (erster gewinnt, zweiter wird benannt, nicht stillschweigend übergangen).

   EIN STÜCK OHNE SITUATIONS-VORBILD: `ziel` (Sektor- oder Situations-Referenz) wird bei der
   Prüfung aufgelöst — ein Assistent, dessen Ziel nirgends existiert (weder nativ noch
   angedockt), wird benannt verworfen (`grund:'ziel'`), nicht durchgelassen.
   `SEKTOR_BY_ID`/`SITUATION_BY_ID` lösen bereits heute identisch auf, ob nativ oder angedockt
   (Gegenbefund `-67`, 03.09.2026) — keine neue Auflösungs-Logik, nur genutzt. Beide Indizes
   werden erst weiter unten im Skript deklariert; unproblematisch, weil `_wizardZielAufloesbar`
   sie nur zur AUFRUFZEIT liest, nie beim Parsen (dieselbe Begründung wie bei
   `SITUATION_IDS_EINGEBAUT`, s. Kommentar dort).

   EIN STÜCK BEWUSST ANDERS ALS BEI SITUATIONEN, Grund daneben, nicht stillschweigend: ein
   Assistenten-Schritt trägt sein Feld immer INLINE (`schritte[].feld = {id,typ,label,…}`) —
   nativ wie angedockt dieselbe Form (gemessen: alle sieben eingebauten Assistenten tragen
   ausschließlich inline Felder, keine `{quelle,feld}`-Referenz-Schritte). Anders als ein
   Situations-Block ist ein Assistenten-Schritt NIE eine dauerhafte, GETEILTE Katalog-Angabe —
   er ist ausschließlich die Frage-Vorschau DIESES EINEN Assistenten; der geschriebene Wert
   landet unbedingt unter `ziel.sektor`/`ziel.situation` (A317 „der Namensraum ist weiter als
   der Katalog", dieselbe Charakteristik wie bei Situationen, dort dokumentiert statt gesperrt).
   Die Situationen-Beschränkung „ein eigenes Feld kommt nur über die signierte Vorlage" schützt
   einen geteilten Katalog (jede Betrachterin einer Situation sieht dieselben Blöcke) — den gibt
   es bei einem Assistenten-Schritt nicht, darum gilt die Beschränkung hier nicht.

   NICHT TEIL DIESES PAKETS: kein bestehender Aufrufer (`wizardStartHTML` u.a.) liest bereits
   `wizardsAlle()` statt des rohen `WIZARDS`-Arrays — dieselbe Zurückhaltung wie bei Paket 1
   (Situationen): bewiesen an einem künstlichen Test-Modul, die sieben eingebauten Assistenten
   bleiben zu diesem Zeitpunkt vollständig nativ und unangetastet. Das Umstellen der echten
   Aufrufer ist Teil des großen Umzugs (Gerüst-Umbau Paket 3), nicht dieser Fähigkeits-Probe. */
let _WIZARDS_MODUL_REGISTRY = [];
const WIZARDS_MODUL_VERWORFEN = [];
const _WIZARD_ID_FORM = _kennungsForm(/^[a-z][a-z0-9-]{1,39}$/);
const WIZARD_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'herkunft', 'wizards',
  'sprache', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
function _wizardZielAufloesbar(ziel) {
  if (!ziel || typeof ziel !== 'object') return false;
  // Nur eigene Einträge: SEKTOR_BY_ID/SITUATION_BY_ID entstehen aus Object.fromEntries, '__proto__' oder 'constructor' träfen sonst das Prototyp-Objekt.
  const gibtEs = (tabelle, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(tabelle, id);
  return gibtEs(SITUATION_BY_ID, ziel.situation) || gibtEs(SEKTOR_BY_ID, ziel.sektor);
}
/* C2-Nachtrag „Lücke 2" (07.09.2026) — GEMESSEN, nicht angenommen: ein Dritt-Modul-Wizard mit
   `ziel:{situation:…}` konnte bislang ein beliebiges EIGENES Feld in JEDE Situation schreiben,
   nativ oder angedockt, ungeprüft — `situationsModulPruefen` erlaubt einem Dritt-Modul-SITUATIONS-
   Upload nur {quelle,feld}-Zeiger (s. Kommentar dort), aber kein Riegel verband das mit dem
   unabhängig geprüften Wizard-Weg. `wizardsModulPruefen` prüfte nur Form (`feld`-Objekt, `frage`-
   String) und ob `ziel.situation` existiert — nie, ob die mitgebrachte `feld.id` zu den Feldern
   gehört, die die Zielsituation selbst führt. Der Schreibweg (`situationFeldSetzen`) prüft
   ebenfalls nichts — zwei für sich korrekte Zuständigkeiten, die nie miteinander sprachen.

   Zwei Ränder vorab gemessen, bevor dieser Riegel entstand: `sektorFeldSetzen` hat dieselbe
   Offenheit, ist dort aber ABSICHT — ein Wizard darf einem Sektor Fehlendes hinzufügen
   (Baukasten-Konzept Abschnitt III, „ergänzt Fehlendes dort, wo es hingehört"); die Asymmetrie
   Situation-restriktiv/Sektor-offen ist gewollt, hier bewusst NICHT angefasst. Und es gibt keinen
   wizardfreien Weg zur selben Lücke: `situationFeldSetzen` hat im ganzen Kern genau zwei Aufrufer
   — diesen Wizard-Pfad, und einen UI-Ref-Picker, dessen `feldId` über `findeEigenesFeld` aus der
   Situation EIGENEN `bloecke` gezogen wird (kann also nie ein neues, unbekanntes Feld einschleusen).

   Erlaubt ist ein Wizard-eigenes Feld auf eine Situation darum nur, wenn die Situation dieses
   Feld bereits selbst führt (`erlaubteIds`, derselbe Maßstab wie bei einem Dritt-Situations-
   Modul-Update) — ODER Situation und Wizard vom SELBEN Anbieter stammen (`herkunft`-Gleichheit):
   ein Modul erfindet keine Felder in einer Situation, die ihm nicht gehört, darf aber seine eigene
   weiterhin so ausstatten, wie das eingebettete Bündel es für native Situationen längst tut
   (`ziel:{situation:'geburt'}`, s. Lücke-1-Befund) — jener Weg läuft nie durch diese Funktion,
   bleibt unberührt. `SITUATION_BY_ID[situationId].herkunft` ist bei einer nativen Situation
   `undefined` und kann darum nie mit einer Modul-`herkunft` übereinstimmen — ein Dritt-Wizard
   bekommt auf eine native Situation ausschließlich bereits geführte Felder durch. */
function _wizardZielSituationFeldErlaubt(situationId, feldId, modulHerkunft) {
  const situation = SITUATION_BY_ID[situationId];
  if (!situation) return false;
  const erlaubt = _erstePartieErlaubteIdsFuerSituation(situationId);
  if (erlaubt.includes(situationId + '.' + feldId)) return true;
  return typeof situation.herkunft === 'string' && situation.herkunft === modulHerkunft;
}
function wizardsModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', wizards: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (WIZARD_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', wizards: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', wizards: null, verworfene };
  }
  if (!modul.wizards || typeof modul.wizards !== 'object' || Array.isArray(modul.wizards)) {
    return { gueltig: false, grund: 'wizards', wizards: null, verworfene };
  }
  const _sprGrund = _modulSpracheGrund(modul);
  if (_sprGrund) return { gueltig: false, grund: _sprGrund, wizards: null, verworfene };
  const wizards = [];
  for (const id of Object.keys(modul.wizards)) {
    const roh = modul.wizards[id];
    if (!roh || typeof roh !== 'object') { verworfene.push({ id, grund: 'kein-objekt' }); continue; }
    if (!_WIZARD_ID_FORM.test(id)) { verworfene.push({ id, grund: 'id' }); continue; }
    if (_nameReserved(WIZARD_IDS_EINGEBAUT, id)) { verworfene.push({ id, grund: 'reserviert' }); continue; }
    const titel = typeof roh.titel === 'string' ? roh.titel.trim() : '';
    if (!titel) { verworfene.push({ id, grund: 'kein-titel' }); continue; }
    if (!_wizardZielAufloesbar(roh.ziel)) { verworfene.push({ id, grund: 'ziel' }); continue; }
    if (!Array.isArray(roh.schritte) || !roh.schritte.length) { verworfene.push({ id, grund: 'schritte' }); continue; }
    let schrittFehler = false;
    let schrittFehlerGrund = 'schritte';
    for (const s of roh.schritte) {
      if (!s || typeof s !== 'object' || !s.feld || typeof s.feld !== 'object'
        || typeof s.frage !== 'string' || !s.frage.trim()) { schrittFehler = true; break; }
      // Lücke 2 (s. Kommentar an _wizardZielSituationFeldErlaubt oben): nur bei ziel.situation
      // relevant — ziel.sektor bleibt bewusst offen (Baukasten III, s. dort).
      if (roh.ziel.situation && !_wizardZielSituationFeldErlaubt(roh.ziel.situation, s.feld.id, modul.herkunft)) {
        schrittFehler = true; schrittFehlerGrund = 'ziel-feld'; break;
      }
      /* U2-ADR-482 (06.10.2026): ein Rechtsraum-Codefeld (identity.nationality) wird nur als Auswahl aus der Liste des Templates
         gezeichnet (rechtsraumCodefeldHTML). Der Assistent zeichnet jeden Schritt mit feldInputHTML, also als Freitext — ein
         eingelassener Assistent, der das Feld abfragt, wäre ein Freitext-Weg daran vorbei. Darum benannt verworfen. */
      const _sz = s.ziel || roh.ziel;
      if (_sz && typeof _sz.sektor === 'string' && !_sz.liste && rechtsraumCodefeld(_sz.sektor, s.feld.id)) {
        schrittFehler = true; schrittFehlerGrund = 'codefeld'; break;
      }
    }
    if (schrittFehler) { verworfene.push({ id, grund: schrittFehlerGrund }); continue; }
    wizards.push(Object.freeze({
      id, icon: _modulIconPruefen(roh, id, verworfene, 'star'),
      ziel: Object.freeze(Object.assign({}, roh.ziel)),
      schritte: Object.freeze(roh.schritte),
      abschluss: roh.abschluss || null,
      einleitung: (typeof roh.einleitung === 'string' && roh.einleitung.trim()) || '',
      angedockt: true, herkunft: modul.herkunft,
      // Spiegel des Situations-/Bereichs-Getters: die Rubrik schaltet mit der aktiven Sprache
      // mit, ohne dass das Modul neu registriert werden muss.
      get titel() { return _bereichLabelText(id, titel); },
    }));
  }
  if (!wizards.length) return { gueltig: false, grund: 'leer', hinweis: _einlassHinweisFuerLeer(verworfene), wizards: null, verworfene };
  return { gueltig: true, grund: null, wizards, verworfene };
}
// Aktualisieren-statt-Einfrieren, wörtlicher Spiegel von bereichsModulEinbetten/situationsModulEinbetten.
function wizardsModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}
function _wizardsModuleAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.wizardsModule)) ? ziel.wizardsModule : [], 'wizardsModule');
  const registry = [];
  const gesehen = Object.create(null);
  WIZARDS_MODUL_VERWORFEN.length = 0;
  let n = 0;
  for (const m of liste) {
    const geprueft = wizardsModulPruefen(m);
    if (!geprueft.gueltig) {
      WIZARDS_MODUL_VERWORFEN.push({ herkunft: (m && m.herkunft) || null, grund: geprueft.grund || 'ungueltig' });
      continue;
    }
    for (const v of geprueft.verworfene) WIZARDS_MODUL_VERWORFEN.push(v);
    for (const w of geprueft.wizards) {
      // Zwei Module, dieselbe ID: der erste gewinnt, der zweite wird BENANNT — exakter Spiegel
      // des Bereichs-/Situations-Verhaltens, keine strengere Regel erfunden.
      if (gesehen[w.id]) { WIZARDS_MODUL_VERWORFEN.push({ id: w.id, grund: 'doppelt' }); continue; }
      gesehen[w.id] = true;
      registry.push(w);
    }
    n++;
  }
  _WIZARDS_MODUL_REGISTRY = registry;
  _wizardIndexNeuBauen();
  return n;
}
// Alle Assistenten: die eingebauten, danach die angedockten in Registrierungs-Reihenfolge —
// wörtlicher Spiegel von situationenAlle()/bereicheAlle().
function wizardsAlle() {
  return _WIZARDS_MODUL_REGISTRY.length ? WIZARDS.concat(_WIZARDS_MODUL_REGISTRY) : WIZARDS;
}
function _wizardIndexNeuBauen() {
  WIZARD_BY_ID = Object.freeze(Object.fromEntries(wizardsAlle().map(w => [w.id, w])));
}

/* ════════════════════════════════════════════════════════════════════════════
   INSTITUTIONS-ARTEN VON AUSSEN ERWEITERBAR (U2-ADR-142, 17.08.2026)
   ────────────────────────────────────────────────────────────────────────────
   DER BEFUND, DER DAZU FÜHRT: Die zwölf Arten oben sind eine geschlossene Liste
   mit Nachreich-Politik („was fehlt, kommt, wenn jemand es vermisst"). **Und sie
   ist deutsch, nicht allgemein** — Standesamt, Meldebehörde, Pflegekasse sind
   deutsche Institutionen. Wer für ein anderes Land anpasst, ergänzt nicht eine
   Art, sondern ersetzt die Hälfte. Die Andockbarkeits-Erhebung vom 17.08. hat das
   als die eine Lücke benannt, die nach v1 teurer wird, weil `data.institutionen[]
   .art` die Kennung SPEICHERT.

   ZWEI MESSUNGEN VOR DEM BAU (Zug 0a), beide mit demselben Ergebnis: das bekannte
   Muster reicht.

     (1) EIN UNBEKANNTER WERT BRICHT HEUTE NICHTS. Empirisch geprüft mit
         `art: 'notaire'` ohne jedes Modul: `institutionenVorschlag('notaire')`
         findet den Eintrag, `verweisExportFelder` gibt ihn wörtlich heraus
         (`{name:'Étude Dupont', art:'notaire'}`). Nicht abgelehnt, nicht geleert
         — durchgereicht. Dasselbe Verhalten, das `_rechtsraumKatalogLesen` für
         einen unbekannten Schlüssel zeigt (`undefined` statt Wurf).
     (2) KEINE GESCHLOSSENE MENGE WIRD VORAUSGESETZT. `INSTITUTION_ART_EINGEBAUT` wird an
         GENAU EINER Stelle gelesen: den Auswahl-Optionen in `_institutionFelder`.
         `VERWEIS_ZWECKE` führt `art` als FELDNAMEN,
         nicht als Wertebereich; kein Export, keine FHIR-/Verwaltungs-Zuordnung prüft
         gegen die zwölf.

   **Damit war genau eine Sache zu bauen: die Auswahlmaske muss angedockte Arten
   anbieten.** Alles andere trug schon.

   DAS MUSTER IST DAS JÜNGSTE DER FÜNF WEGE (U2-ADR-141, Textsatz): Registrierung
   aus dem Depot beim Öffnen, Strukturprüfung ohne Signatur, reservierter
   Namensraum. **Warum nicht der signierte Import-Weg** (`data.codeListen[]`,
   `feldDefinitionen[]`, `importierteVorlagen[]`): der setzt einen Import-Kanal
   voraus, den es für Register dieser Art nicht gibt — dieselbe Lage wie bei
   Rechtsraum-Modulen und Textsätzen. Der Depot-Umschlag ist AEAD-authentifiziert
   und passwortgeschützt; was darin steht, hat die Bürgerin hineingelassen.

   DIE BESCHRIFTUNGEN LIEGEN IM TEXTSATZ, nicht in einem zweiten eingefrorenen
   Objekt. `INSTITUTION_ART_LABEL` war beim Umbau der Nacht durchgerutscht (sie
   steht nicht im `SEKTOREN`-Baum, den das Werkzeug abläuft) — hier nachgeholt.
   ════════════════════════════════════════════════════════════════════════════ */

// Die Arten ab Werk (Inhalts-Modul `institutions-arten`) sind reserviert: ein eingelassenes Modul, das eine davon beansprucht, wird
// abgelehnt. Ein Modul ERGÄNZT, es ersetzt nicht. Reserviert ist, was ab Werk da ist: abgeleitet, keine zweite Liste.
const INSTITUTION_ART_EINGEBAUT = inhaltAusModul('institutions-arten', 'liste');

// Angedockte Arten: kennung -> label. Gelesen wird NUR aus dieser Registry, nie
// direkt aus `data` (Muster wie `_TEXTSATZ_MODUL_REGISTRY`).
let _INSTITUTION_ART_MODUL_REGISTRY = Object.create(null);
// Verworfene Einträge des letzten Anmelde-Laufs — benannt, nicht verschwiegen.
const INSTITUTION_ART_VERWORFEN = [];

/* Prüft ein Institutions-Arten-Modul. Form:
     { moduleVersion: 1, arten: { 'notaire': 'Notariat', … } }
   Vier Regeln, aus `textsatzModulPruefen` übernommen statt neu erfunden:
     · `moduleVersion` ganzzahlig ≥ 1,
     · ein Eintrag zählt nur mit nicht-leerer Kennung UND nicht-leerem Label,
     · eine RESERVIERTE Kennung (eine der zwölf) wird verworfen,
     · ein verworfener Eintrag verwirft nicht das Modul. */
/* A476 (23.08.2026) — dieselbe Ausweitung wie bei `bereich` (s. dort): `herkunft` ist hier
   kein Pflichtfeld (anders als bei `bereich`), aber ein legitimer Schlüssel — er dient als
   `kennung` in `EINLASS_REGISTER` (Fassungs-Vergleich bei erneutem Andocken). */
const INSTITUTIONSART_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'arten',
  'sprache', 'herkunft', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
function institutionsArtModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', arten: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (INSTITUTIONSART_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', arten: null, verworfene };
  }
  if (!modul.arten || typeof modul.arten !== 'object') return { gueltig: false, grund: 'arten', arten: null, verworfene };
  const _sprGrund = _modulSpracheGrund(modul);   // 1.0a
  if (_sprGrund) return { gueltig: false, grund: _sprGrund, arten: null, verworfene };
  const arten = Object.create(null);
  for (const kennung of Object.keys(modul.arten)) {
    const label = modul.arten[kennung];
    if (typeof kennung !== 'string' || !kennung.trim()) { verworfene.push({ kennung, grund: 'kennung' }); continue; }
    if (typeof label !== 'string' || !label.trim()) { verworfene.push({ kennung, grund: 'kein-label' }); continue; }
    if (INSTITUTION_ART_EINGEBAUT.indexOf(kennung) >= 0) { verworfene.push({ kennung, grund: 'reserviert' }); continue; }
    arten[kennung] = label;
  }
  return { gueltig: true, grund: null, arten, verworfene };
}

// Aktualisieren-statt-Einfrieren, wörtlich wie bei Rechtsraum und Textsatz: ein Modul
// ersetzt den Bestand NUR bei höherer `moduleVersion`. Rein.
function institutionsArtModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}

/* ══ BLATTFORMAT (07.09.2026) ══════════════════════════════════════════
   Die Zeichenfunktionen (drawDocumentSheet, drawFlowSheet) erzeugten ihr jsPDF-Dokument bislang mit fest
   `format:'a4'` — eine GERÜST-Annahme, kein Modul-Wert. Gemessen (nicht angenommen): alle
   fünf lesen Breite/Höhe bereits LAUFEND über `doc.internal.pageSize`, keine einzige zeichnet
   gegen einen hartkodierten mm/pt-Wert — s. die Maße in `_sheetNotice`
   (QR-Position/Textbreiten jetzt relativ zu `SB`). Der Kanal muss darum nur den EINEN
   Erzeugungs-Parameter tragen, nicht die Zeichenfunktionen selbst ändern.

   ABGRENZUNG ZUR NOTFALLKARTE (dieselbe Sitzung): `flowCardPdf()`
   erzeugt ihr Dokument in ihrem eigenen Format (`pdf.blatt.notfallkarte` des Erscheinungsbilds) — eine KARTE, kein BLATT. Eine Notfallkarte
   ist überall eine Karte, unabhängig vom Rechtsraum; sie hängt NICHT an diesem Kanal und wird
   hier bewusst nicht angefasst. Nur die fünf „Blatt"-Zeichenfunktionen lesen `blattformat()`.

   BAUFORM 1:1 WIE INSTITUTIONSART (oben) — kein Sonderweg: `herkunft` als Kennung,
   Aktualisieren-statt-Einfrieren über `_einbettenMitFassung`, ein Modul pro Herkunft. */
/* A closed list, no free text: a name that the PDF library does not know would only fail while drawing, with a message that looks like a fault of the
   application. The names stand in the module of the formats (format-angaben, `pdf`, `sheetNames`). */
function _sheetNameKnown(name) { const names = formatAngaben('pdf').sheetNames; return Array.isArray(names) && names.indexOf(name) >= 0; }
const BLATTFORMAT_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'format', 'rechtsraum',
  'herkunft', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
/* A sheet by its measures: [width, height] in millimetres, 100 to 500. */
function _sheetMeasures(f) { return Array.isArray(f) && f.length === 2 && f.every((mm) => typeof mm === 'number' && mm >= 100 && mm <= 500) ? Object.freeze(f.slice()) : null; }
function blattformatModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', blattformat: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (BLATTFORMAT_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', blattformat: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', blattformat: null, verworfene };
  }
  const measures = _sheetMeasures(modul.format);
  if (!measures && (typeof modul.format !== 'string' || !_sheetNameKnown(modul.format.trim().toLowerCase()))) {
    return { gueltig: false, grund: 'format', blattformat: null, verworfene };
  }
  const blattformat = Object.freeze({
    format: measures || modul.format.trim().toLowerCase(), herkunft: modul.herkunft.trim(),
    rechtsraum: rechtsraumKennung(modul.rechtsraum) || null,   // U2-ADR-477
  });
  return { gueltig: true, grund: null, blattformat, verworfene };
}
function blattformatModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}
// Registry-Aufbau — wörtlicher Spiegel von `_institutionsArtenAusDepotAnmelden`. `_BLATTFORMAT_
// AKTIV` ist die vom Depot her aktive Wahl (erste gültige Anmeldung gewinnt; mehr als ein
// Blattformat-Modul gleichzeitig ist ein Konflikt, kein Mehrwert — dieselbe Rangfolge wie
// `situationenAlle()`s „der erste gewinnt, der zweite wird BENANNT").
let _BLATTFORMAT_AKTIV = null;
function _blattformatModuleAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.blattformatModule)) ? ziel.blattformatModule : [], 'blattformatModule');
  _BLATTFORMAT_AKTIV = null;
  let n = 0;
  for (const m of liste) {
    const geprueft = blattformatModulPruefen(m);
    if (!geprueft.gueltig) continue;
    if (!_BLATTFORMAT_AKTIV) _BLATTFORMAT_AKTIV = geprueft.blattformat;
    n++;
  }
  return n;
}
// Die eine Leseregel: aktives Modul, sonst das Format des Erscheinungsbilds (`pdf.blatt`) — nie ein erfundener Wert. Von den
// „Blatt"-Erzeugern aufgerufen, NICHT von der Notfallkarte (s. Kopfkommentar).
function blattformat(sheet) { return (_BLATTFORMAT_AKTIV && _BLATTFORMAT_AKTIV.format) || (_pdfGestaltung('blatt', sheet || 'seite') || {}).format; }

/* ══ BEDINGUNGSKATALOG (MyTerms v1-Schnitt, Teil B, 16.09.2026) ══════════════════════════════
   Die Bedingungen, unter denen die Person etwas herausgeben kann (Übergabe-Eintrag, Schema 82,
   `vereinbarung.angebot`). Ein VOKABULAR, darum ein Modul: austauschbar gegen den Katalog einer Kammer
   oder eines Verbands, ohne Umbau.

   INHALT AB WERK (Entscheidung 16.09., „Weg 3"): nur die öffentlich genannten Kennungen mit Quellenverweis,
   als Beispiele gekennzeichnet. KEIN Wortlaut, KEIN selbst geschriebener Ersatztext — ein Eintrag trägt
   darum nur `kennung`, `quelle` (https) und `beispiel`. Ein Modul, das Wortlaut mitbringen will (`text`,
   `wortlaut`, `titel` …), bekommt diese Schlüssel verworfen und benannt, nicht still übernommen.

   BAUFORM wie Rechtsraum (Ab-Werk-Wert aus dem Rezept, Modul über EINLASS_REGISTER) und im Einzelnen wie
   Blattformat (`herkunft` als Kennung, erstes gültiges Modul gewinnt): ein eingelassener Katalog ERSETZT
   den Ab-Werk-Katalog, er ergänzt ihn nicht — zwei Kataloge nebeneinander hätten zwei Lesarten derselben
   Kennung. */
const _BEDINGUNGSKATALOG_KENNUNG_MUSTER = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const BEDINGUNGSKATALOG_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'herkunft', 'eintraege',
  'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
const _BEDINGUNGSKATALOG_EINTRAG_SCHLUESSEL = Object.freeze(['kennung', 'quelle', 'beispiel']);
/* Entscheidung 19.12.2026 („Alles raus aus dem Kern“): der Ab-Werk-Katalog ist ein Modul des Rezepts (tools/bedingungskatalog/vivodepot-bedingungskatalog.json),
   nur der Produktbau füllt diese Region. Im Kern ohne Rezept bleibt sie null: kein Katalog, keine Bedingung, keine Ausnahme (geschlossen). */
/* AB_WERK_BEDINGUNGSKATALOG:BEGIN */
const AB_WERK_BEDINGUNGSKATALOG = null;
/* AB_WERK_BEDINGUNGSKATALOG:END */
function bedingungskatalogModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object' || Array.isArray(modul)) return { gueltig: false, grund: 'kein-objekt', katalog: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (BEDINGUNGSKATALOG_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', katalog: null, verworfene };
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) return { gueltig: false, grund: 'herkunft', katalog: null, verworfene };
  if (!Array.isArray(modul.eintraege)) return { gueltig: false, grund: 'eintraege', katalog: null, verworfene };
  const eintraege = [];
  const gesehen = new Set();
  modul.eintraege.forEach((e, i) => {
    if (!e || typeof e !== 'object' || Array.isArray(e)) { verworfene.push({ eintrag: i, grund: 'kein-objekt' }); return; }
    for (const k of Object.keys(e)) {
      if (_BEDINGUNGSKATALOG_EINTRAG_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ eintrag: i, schluessel: k, grund: 'unbekannt' });
    }
    const kennung = typeof e.kennung === 'string' ? e.kennung.trim() : '';
    if (!_BEDINGUNGSKATALOG_KENNUNG_MUSTER.test(kennung)) { verworfene.push({ eintrag: i, grund: 'kennung' }); return; }
    let quelle = null;
    try { const u = new URL(String(e.quelle)); if (u.protocol === 'https:') quelle = u.href; } catch (_) { /* keine URL */ }
    if (!quelle) { verworfene.push({ eintrag: i, grund: 'quelle' }); return; }
    if (gesehen.has(kennung)) { verworfene.push({ eintrag: i, grund: 'doppelt' }); return; }
    gesehen.add(kennung);
    eintraege.push(Object.freeze({ kennung, quelle, beispiel: e.beispiel === true }));
  });
  if (!eintraege.length) return { gueltig: false, grund: 'eintraege', katalog: null, verworfene };
  const katalog = Object.freeze({ herkunft: modul.herkunft.trim(), eintraege: Object.freeze(eintraege) });
  return { gueltig: true, grund: null, katalog, verworfene };
}
function bedingungskatalogModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}
let _BEDINGUNGSKATALOG_AKTIV = null;
function _bedingungskatalogModuleAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.bedingungskatalogModule)) ? ziel.bedingungskatalogModule : [], 'bedingungskatalogModule');
  _BEDINGUNGSKATALOG_AKTIV = null;
  let n = 0;
  for (const m of liste) {
    const geprueft = bedingungskatalogModulPruefen(m);
    if (!geprueft.gueltig) continue;
    if (!_BEDINGUNGSKATALOG_AKTIV) _BEDINGUNGSKATALOG_AKTIV = geprueft.katalog;
    n++;
  }
  return n;
}
/* Die eine Leseregel: das aktive Modul, sonst der Ab-Werk-Katalog — der durch DIESELBE Prüfung geht wie ein
   fremder, damit er nicht still etwas trägt, das ein Modul nicht tragen dürfte. */
function bedingungskatalog() {
  if (_BEDINGUNGSKATALOG_AKTIV) return _BEDINGUNGSKATALOG_AKTIV;
  const abWerk = bedingungskatalogModulPruefen(AB_WERK_BEDINGUNGSKATALOG);
  return abWerk.gueltig ? abWerk.katalog : Object.freeze({ herkunft: null, eintraege: Object.freeze([]) });
}

/* ══ INSTITUTIONS-BRANDING (A523, Zug 1 — 24.08.2026, Nachtrag „Zug 0 wird geteilt") ══════
   Sechstes Einlass-Register.

   ENTSCHIEDEN (U2-ADR-296, 05.09.2026): Logo/Name an ihrem heutigen Ort, Schriftart global
   (var(--vd-branding-schriftart, var(--font-inter)) an der Basis, s. body-Regel), ein
   Akzent-RAND begrenzt auf die Sektoren, die aus einem fremden Marken-Modul stammen (Klasse
   marke-fremd, s. _bereichFremdeMarkeHerkunft) — nicht als Rahmen um das ganze Depot. „Was nur
   eine der beiden Türen braucht, gehört an die Tür, nicht in den Korpus." --akzent/--vm-*
   (Sub-Depot, Tag/Nacht) bleiben unberührt, eigener Bedeutungsträger.

   NACHTRAG U2-ADR-297 (05.09.2026): U2-ADR-294 §3 hatte, unabhängig von U2-ADR-296 auf
   denselben Fund gestoßen, die Kopfzeile als „für immer Salbei, für jedes künftige Modul"
   festgeschrieben — beide Sätze standen unaufgelöst nebeneinander im selben Absatz, bis man die Frage entschied: „die sparkasse zb färbt rot". Aufgelöst als ZWEI FÄLLE, nicht
   als Widerspruch: Fall 1 (ein fremder BEITRAG in der eigenen Bürger-Akte, Träger `bereich` —
   dieser Absatz oben) bleibt bei Salbei, Rand statt Fläche. Fall 2 (das PRODUKT selbst ist das
   einer Institution, Träger die Vor-Depot-Konfiguration — vor jedem Bürgerdepot geladen) füllt
   die Kopfzeile durchgehend, s. .topbar-Regel und _brandingProduktTopbarAnwenden weiter unten.
   Der Träger entscheidet, nicht die Anzahl der Module: beide laufen durch denselben
   `modulEinlassenGeprueft` (s. dort), nur der AUFRUFORT von brandingAnwenden trennt die Fälle —
   `vorDepotKonfigurationAnwenden` (Fall 2, Zeile s. dort) ruft zusätzlich
   _brandingProduktTopbarAnwenden, der spätere In-Depot-Andock-Pfad (Fall 1, _moduleEinlassWirken) ruft sie
   nicht. Kein Herkunfts-Feld nötig, weil Vor-Depot-Konfiguration und In-Depot-Andocken bereits
   zwei verschiedene, nie verwechselbare Code-Pfade sind (ADR-296 hatte diese Trennung selbst
   als „ungemessen" offengelassen — gemessen: sie bestand schon, am Aufrufort). U2-ADR-294 §3
   ist mit diesem Nachtrag entsprechend präzisiert, nicht zurückgenommen.

   NUR DER SIGNIERTE WEG (Zug 1, wörtlich): anders als die fünf bestehenden Register ist der
   unsignierte `modulEinlassen`-Pfad für `branding` VERSPERRT, nicht nur ehrlich als
   „ungeprüft" markiert. Grund: bei den übrigen fünf bleibt eine Selbstauskunft eine
   Selbstauskunft — sichtbar als solche. Ein Erscheinungsbild dagegen IST die sichtbare
   Aussage; würde es unsigniert angenommen, könnte sich jede Institution behaupten, ohne dass
   die Bürgerin je etwas Anderes zu sehen bekäme als Farbe/Logo/Name selbst. Durchgesetzt in
   `modulEinlassen` über `reg.nurGeprueft` (s. dort) — am Register benannt, kein Sonderfall
   verstreut im Ablauf.

   FELDER, ALLE FÜNF EINZELN OPTIONAL (Auftrag, wörtlich: „eine Institution, die nur die Farbe
   ändern will, muss kein Logo mitliefern"): `farbePrimaer`/`farbeSekundaer` (Hex, sechsstellig),
   `schriftart` (Google-Font-Kennung, Text — kein Upload, kein Lizenzrisiko, keine neue
   Größenprüfung nötig), `logo` (Data-URI, PNG/JPEG — SVG ausgeschlossen, Skript-Risiko im
   eingebetteten SVG, dieselbe Kategorie wie XSS-Vermeidung anderswo im Kern), `name`
   (Institutionsname, Text).

   NACHTRAG 27.08.2026 (Whitelabel-Schema-Erweiterung): wörtlich — „um zukunftssicher zu
   sein, am besten primär, sekundär und schrift plus logo vorsehen - weniger geht immer".
   `farbe` → `farbePrimaer` umbenannt (KEINE Migration nötig: Register ist erst seit A523/
   24.08. neu, kein produktives Modul im Umlauf), `farbeSekundaer`/`schriftart` neu dazu.

   GRÖSSE (Zug 0.1, gemessen 24.08.2026): `_MODUL_EINLASS_MAX_BYTES` (512 KB) gilt bereits
   generisch für das GANZE Modul — für ein einzelnes Logo grosszügig. `_BRANDING_LOGO_MAX_BYTES`
   (200 KB) ist eine ZUSÄTZLICHE, engere Grenze allein für das Logo-Feld: reicht für ein
   vernünftig komprimiertes Icon/Logo, lässt innerhalb der 512-KB-Modulgrenze noch Raum für
   Farbe/Name, und weist ein unkomprimiertes Bild benannt ab statt es stillschweigend zu
   kürzen. Über den Auftrag hinaus als konkrete Zahl gesetzt (der Auftrag selbst überliess sie
   der Messung) — begründet hier, nicht im Auftrag nachzulesen.

   KEIN `sprache`-Zwang wie bei institutionsArt/textsatz (1.0a): `name` ist der Eigenname einer
   Institution (z. B. „Sparkasse Musterstadt"), kein übersetzbarer Fließtext — die Regel gilt
   für Inhalte, die in einer Sprache VERFASST sind, nicht für Eigennamen. */
const BRANDING_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'farbePrimaer', 'farbeSekundaer', 'modell', 'erscheinung', 'poweredByAus', 'ablageBetreiberin', 'ablageHost', 'adressen', 'logoSvg', 'adressenJeSprache',
  'schriftart', 'logo', 'name', 'domain', 'kontakt', 'aktualisierungen', 'fassungsquelle', 'herkunft', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
/* Zwei Modelle für Fall 2 (05.10.2026, U2-ADR-297-Nachtrag): 'branding' (Vorgabe) — Partnerfarbe und -logo, die
   Vivodepot-Bildmarke bleibt daneben; 'white-label' — keine Vivodepot-Bildmarke, Vivodepot nur am Herkunftsort.
   Das Feld wirkt NUR aus der Bau-Region oder einem signierten Vor-Depot-Bündel (`_brandingModellAus` hat genau einen
   Aufrufer, `vorDepotKonfigurationAnwenden`); aus einer Depot-Datei oder einem unsignierten Einlass liest es niemand. */
const _BRANDING_MODELLE = Object.freeze(['branding', 'white-label']);
const _BRANDING_LOGO_MAX_BYTES = 200 * 1024;
const _BRANDING_LOGO_MUSTER = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
/* Eine Prüfung für jedes Logo, das als <img src> erscheint (Modulprüfer, Kopfzeile, Bildmarke): nur PNG/JPEG als
   data:-URL, Base64 ohne andere Zeichen, höchstens _BRANDING_LOGO_MAX_BYTES. */
function _brandingLogoZulaessig(logo) {
  return typeof logo === 'string' && _BRANDING_LOGO_MUSTER.test(logo) && logo.length <= _BRANDING_LOGO_MAX_BYTES * 4 / 3;
}
const _BRANDING_HEX_MUSTER = /^#[0-9a-fA-F]{6}$/;
// Google-Font-Kennung: keine feste Zeichenmenge (Namen wie „Source Sans Pro" tragen
// Leerzeichen) — nur nicht-leer nach Trim und eine großzügige Obergrenze, dieselbe Kategorie
// Schutz wie bei `name` (kein Upload, kein Format zu prüfen, nur ein vernünftiges Limit).
const _BRANDING_SCHRIFTART_MAX_LAENGE = 100;
// „Branding anschließen" (07.09.2026) — `name`/`logo` wurden schon geprüft, aber
// nie angewendet (gemessen: kein Leseweg im Kern), und die Bezugsquelle der App
// (`vivodepot.de`, `strings:nfbAngehoerigeText.text`) war fest verdrahtet, kein eigenes Feld.
// `domain` ist reine Anzeige-Text (geht über {marke_domain} in den Textsatz, wie `name` über
// {marke}) — kein Link-Ziel, kein Navigations-Aufruf im Kern, darum reicht ein Formmuster, das
// grobe Zeichenmüll-Eingaben abweist, ohne eine echte URL-Validierung zu behaupten.
const _BRANDING_DOMAIN_MUSTER = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const _BRANDING_DOMAIN_MAX_LAENGE = 100;
// White Label, Kontakt im App-Fuß (Entscheidung 16.09.2026, U2-ADR-400 §5): das Markenbündel
// trägt die Kontaktadresse des Partners. Reine Anzeige plus mailto — ein Formmuster, das
// Zeichenmüll abweist, keine Zustellbarkeits-Behauptung.
const _BRANDING_KONTAKT_MUSTER = /^[^\s@<>"']+@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const _BRANDING_KONTAKT_MAX_LAENGE = 200;
// Aktualisierungs-Adresse des Partners (Entscheidung 16.09.2026, dieselbe Regel wie `kontakt`):
// nur https, ein Formmuster gegen Zeichenmüll, keine Erreichbarkeits-Behauptung.
const _BRANDING_AKTUALISIERUNGEN_MUSTER = /^https:\/\/[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+(\/[^\s"'<>]*)?$/i;
const _BRANDING_AKTUALISIERUNGEN_MAX_LAENGE = 300;
/* SOURCE-FILE:BEGIN transfers/link-address.js — filled by the build. */
const LINK_ADDRESS = null;
/* SOURCE-FILE:END */
/* Die Adressen der Marke (13.12.2026, Kern ohne Inhalte): Der Kern kennt nur die Namen der Wege, die Adressen bringt das
   Marken-Modul (Feld `adressen`). Jeder Wert wird geprüft wie `aktualisierungen`; ein unbekannter Name wird verworfen.
   Der Herkunftsort (Datenschutz, Impressum) gehört nicht dazu: er bleibt bei der Urheberin (HERKUNFTSORT_ANGABEN). */
const MARKEN_ADRESS_NAMEN = Object.freeze(['empfaengerQrLesen', 'podBruecke', 'austauschBruecke', ...(LINK_ADDRESS ? LINK_ADDRESS.addressNames() : [])]);
/* Adressen je Sprache und Bildmarke als SVG (K-S2, 19.12.2026). `adressenJeSprache` trägt die Wege, die
   je Sprache auf eine eigene Seite führen (Name aus MARKEN_ADRESS_NAMEN_JE_SPRACHE → { de, en, … }); `adressen` bleibt, wie es ist.
   Jede Adresse: höchstens _BRANDING_AKTUALISIERUNGEN_MAX_LAENGE Zeichen, das Formmuster von `aktualisierungen`, und new URL() muss sie
   als https ohne Nutzer und Passwort lesen. Ganz oder gar nicht wie `adressen`. Wirft nie.
   `logoSvg` prüft hier nur die Form (Zeichenkette, Wurzel <svg, höchstens _BRANDING_LOGO_SVG_MAX_BYTES); den Inhalt prüft die eine
   Prüfstelle der Bildmarke beim Anzeigen (_bildmarkeSvgGeprueft, nur für Ab-Werk-Module), angezeigt nur als <img> mit data:-URL.
   Wortgleich im Studio (Bereich EINLASS-REGELN, vom Bau erzeugt). */
const MARKEN_ADRESS_NAMEN_JE_SPRACHE = Object.freeze(['website', 'register', 'impressum', 'datenschutz', 'anfrageZiel', 'anfrageAblage']);
const _BRANDING_ADRESS_SPRACHE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
const _BRANDING_ADRESS_SPRACHEN_MAX = 32;
const _BRANDING_LOGO_SVG_MAX_BYTES = 64 * 1024;
function _brandingAdresseGeprueft(roh) {
  if (typeof roh !== 'string') return null;
  const a = roh.trim();
  if (!a || a.length > _BRANDING_AKTUALISIERUNGEN_MAX_LAENGE || !_BRANDING_AKTUALISIERUNGEN_MUSTER.test(a)) return null;
  try {
    const u = new URL(a);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
  } catch (e) { return null; }
  return a;
}
function _brandingAdresseJeSpracheGeprueft(roh) {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const sprachen = Object.keys(roh);
  if (!sprachen.length || sprachen.length > _BRANDING_ADRESS_SPRACHEN_MAX) return null;
  const gut = {};
  for (const sp of sprachen) {
    const a = _BRANDING_ADRESS_SPRACHE.test(sp) ? _brandingAdresseGeprueft(roh[sp]) : null;
    if (!a) return null;
    gut[sp] = a;
  }
  return Object.freeze(gut);
}
function _brandingLogoSvgForm(roh) {
  // Länge in UTF-8-Bytes (Krypto 19.12.2026), nicht in UTF-16-Einheiten.
  return typeof roh === 'string' && /^<svg[\s>]/.test(roh) && new TextEncoder().encode(roh).length <= _BRANDING_LOGO_SVG_MAX_BYTES ? roh : null;
}
/* SCHRIFTART NUR MIT DATEI (Befund vom 05.10.2026). Gemessen: `schriftart: "Barlow"` ohne Schriftdatei landete als
   `--vd-branding-schriftart: Barlow`; der Browser kannte die Familie nicht, der Stapel endete auf keiner generischen
   Familie, und die Seite fiel auf seine Standardschrift zurück, eine Serifenschrift. Produktentscheidung: keine Serifen.
   Darum zweierlei:
     · Angenommen wird eine `schriftart` nur, wenn es für sie eine Datei gibt: ein Bildschirm-Schnitt (woff2) in `schriften[]`
       des geprüften Erscheinungsbilds, oder eine Familie aus dem Stapel, den der Kern ohne Marke ohnehin anwendet
       (`--font-inter` der Basis, etwa die Systemschriften). Die Marke wählt dann nur aus, was schon da ist. Geschrieben wird
       die Schreibweise der Datei bzw. des Stapels, nie der Text des Moduls — damit gelangt auch kein CSS in den Wert.
     · Der angewandte Stapel endet immer auf der generischen Familie des Erscheinungsbilds (`sans-serif`): die gewählte Familie, danach der Kern-Stapel.
   Rein (nur Parameter, kein globaler Zustand): tools/serifen-pruefen.js schneidet diesen Block von
   `const _BRANDING_SCHRIFT_GENERISCH` bis vor `function brandingModulPruefen(` aus dem Kerntext und löst damit eine
   Modul-Schriftart zu genau dem Stapel auf, den der Kern anwenden würde. `eb` ist { schriften, basis } eines Erscheinungsbilds. */
// Generische Familien und CSS-weite Schlüsselwörter: keine Schriftart, und unquotiert nie als Familienname zu schreiben.
const _BRANDING_SCHRIFT_GENERISCH = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-(?:serif|sans-serif|monospace|rounded)|emoji|math|fangsong|inherit|initial|unset|revert(?:-layer)?|default)$/i;
// Anführungszeichen stehen hier in Zeichenketten, nicht in Regex-Literalen: der Zerleger der Rahmen-Wächter kennt keine Regex-Literale
// und läse sie als Zeichenkettenanfang (Befund ZERLEGER-OHNE-REGEX-LITERALE).
function _brandingStapelTeile(stapel) {
  const rand = (z) => z === '"' || z === "'";
  return String(stapel || '').split(',').map((roh) => { const t = roh.trim(); return t.slice(rand(t[0]) ? 1 : 0, rand(t[t.length - 1]) ? -1 : t.length).trim(); })
    .filter((t) => t && !/^var\(/i.test(t) && !_BRANDING_SCHRIFT_GENERISCH.test(t));
}
function _brandingKernStapelFamilien(eb) {
  const basis = eb && eb.basis && typeof eb.basis === 'object' ? eb.basis : {};
  return _brandingStapelTeile(typeof basis['--font-inter'] === 'string' ? basis['--font-inter'] : '');
}
function _brandingSchriftFamilien(eb) {
  const raus = [];
  const dazu = (n) => { if (typeof n === 'string' && n.trim() && !_BRANDING_SCHRIFT_GENERISCH.test(n.trim()) && !raus.some((r) => r.toLowerCase() === n.trim().toLowerCase())) raus.push(n.trim()); };
  if (!eb || typeof eb !== 'object') return raus;
  for (const s of (Array.isArray(eb.schriften) ? eb.schriften : [])) if (s && typeof s.woff2 === 'string' && s.woff2) dazu(s.familie);
  for (const f of _brandingKernStapelFamilien(eb)) dazu(f);
  return raus;
}
/* Die Familie in der Schreibweise der Datei bzw. des Kern-Stapels, oder null (keine Datei). */
function _brandingSchriftFamilie(schriftart, eb) {
  if (typeof schriftart !== 'string' || !schriftart.trim()) return null;
  const gesucht = schriftart.trim().toLowerCase();
  return _brandingSchriftFamilien(eb).find((f) => f.toLowerCase() === gesucht) || null;
}
function _brandingCssFamilie(n) {
  return /^-?[A-Za-z_][A-Za-z0-9_-]*$/.test(n) && !_BRANDING_SCHRIFT_GENERISCH.test(n) ? n : '"' + Array.from(n).filter((z) => z !== '"' && z !== '\\').join('') + '"';
}
/* Die generische Familie am Ende des Stapels aus dem Erscheinungsbild; endet er nicht auf einer, leer. */
function _brandingStapelEnde(eb) {
  const basis = eb && eb.basis && typeof eb.basis === 'object' ? eb.basis : {};
  const ende = String(typeof basis['--font-inter'] === 'string' ? basis['--font-inter'] : '').split(',').pop().trim();
  return _BRANDING_SCHRIFT_GENERISCH.test(ende) ? ende : '';
}
/* Der Stapel, den brandingAnwenden setzt: Familie, Kern-Stapel und dessen generische Familie. Ohne Datei oder ohne sie null — dann gilt der
   Kern-Stapel, und keine Schrift fällt auf die Vorgabe des Browsers zurück. */
function _brandingSchriftStapel(schriftart, eb) {
  const familie = _brandingSchriftFamilie(schriftart, eb);
  if (!familie) return null;
  const generisch = _brandingStapelEnde(eb);
  if (!generisch) return null;
  const teile = [familie].concat(_brandingKernStapelFamilien(eb).filter((f) => f.toLowerCase() !== familie.toLowerCase()));
  return teile.map(_brandingCssFamilie).concat([generisch]).join(',');
}
/* Das geprüfte Erscheinungsbild dieses Kerns (Kopf-Skript) in der Form, die die Funktionen oben lesen; ohne eines null. */
function _brandingSchriftEb() {
  const e = (typeof ERSCHEINUNGSBILD !== 'undefined') ? ERSCHEINUNGSBILD : null;
  return (e && e.gueltig) ? { schriften: e.schriften, basis: e.ebenen && e.ebenen.basis } : null;
}
function brandingModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', branding: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (BRANDING_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', branding: null, verworfene };
  }
  let farbePrimaer = null;
  if (modul.farbePrimaer != null) {
    if (typeof modul.farbePrimaer === 'string' && _BRANDING_HEX_MUSTER.test(modul.farbePrimaer)) farbePrimaer = modul.farbePrimaer;
    else verworfene.push({ schluessel: 'farbePrimaer', grund: 'ungueltiges-hex' });
  }
  let farbeSekundaer = null;
  if (modul.farbeSekundaer != null) {
    if (typeof modul.farbeSekundaer === 'string' && _BRANDING_HEX_MUSTER.test(modul.farbeSekundaer)) farbeSekundaer = modul.farbeSekundaer;
    else verworfene.push({ schluessel: 'farbeSekundaer', grund: 'ungueltiges-hex' });
  }
  let schriftart = null;
  if (modul.schriftart != null) {
    if (typeof modul.schriftart === 'string' && modul.schriftart.trim() && modul.schriftart.trim().length <= _BRANDING_SCHRIFTART_MAX_LAENGE) {
      // Nur mit Datei (s. _brandingSchriftFamilie): eine Familie, die der Browser nicht kennt, fiele auf Serifen.
      schriftart = _brandingSchriftFamilie(modul.schriftart, _brandingSchriftEb());
      if (!schriftart) verworfene.push({ schluessel: 'schriftart', grund: 'schriftart-ohne-datei' });
    } else verworfene.push({ schluessel: 'schriftart', grund: 'ungueltige-schriftart' });
  }
  let logo = null;
  if (modul.logo != null) {
    if (_brandingLogoZulaessig(modul.logo)) {
      logo = modul.logo;
    } else verworfene.push({ schluessel: 'logo', grund: 'ungueltiges-format-oder-zu-gross' });
  }
  let name = null;
  if (modul.name != null) {
    /* Reiner Text (16.09.2026): der Name erscheint als {marke} in Beschriftungen, auch in HTML-Hinweisen. */
    if (typeof modul.name === 'string' && modul.name.trim() && !_istReinerText(modul.name)) verworfene.push({ schluessel: 'name', grund: 'kein-reiner-text' });
    else if (typeof modul.name === 'string' && modul.name.trim() && modul.name.trim().length <= 200) name = modul.name.trim();
    else verworfene.push({ schluessel: 'name', grund: 'ungueltiger-name' });
  }
  let domain = null;
  if (modul.domain != null) {
    const d = typeof modul.domain === 'string' ? modul.domain.trim() : '';
    if (d && d.length <= _BRANDING_DOMAIN_MAX_LAENGE && _BRANDING_DOMAIN_MUSTER.test(d)) domain = d;
    else verworfene.push({ schluessel: 'domain', grund: 'ungueltige-domain' });
  }
  let kontakt = null;
  if (modul.kontakt != null) {
    const k = typeof modul.kontakt === 'string' ? modul.kontakt.trim() : '';
    if (k && k.length <= _BRANDING_KONTAKT_MAX_LAENGE && _BRANDING_KONTAKT_MUSTER.test(k)) kontakt = k;
    else verworfene.push({ schluessel: 'kontakt', grund: 'ungueltiger-kontakt' });
  }
  if (modul.modell != null && _BRANDING_MODELLE.indexOf(modul.modell) < 0) verworfene.push({ schluessel: 'modell', grund: 'unbekanntes-modell' });
  /* Ablage zum Teilen (04.12.2026): wer die Ablage betreibt und unter welchem Host sie liegt, sind Angaben des Branding-Moduls,
     nicht des Kerns. Eine Fassung mit eigener Ablage setzt beide hier; die Sätze lesen sie über {ablageBetreiberin}/{ablageHost}. */
  let ablageBetreiberin = null;
  if (modul.ablageBetreiberin != null) {
    const b = typeof modul.ablageBetreiberin === 'string' ? modul.ablageBetreiberin.trim() : '';
    if (b && b.length <= 200 && !_istReinerText(b)) verworfene.push({ schluessel: 'ablageBetreiberin', grund: 'kein-reiner-text' });
    else if (b && b.length <= 200) ablageBetreiberin = b;
    else verworfene.push({ schluessel: 'ablageBetreiberin', grund: 'ungueltige-ablage-betreiberin' });
  }
  let ablageHost = null;
  if (modul.ablageHost != null) {
    const h = typeof modul.ablageHost === 'string' ? modul.ablageHost.trim() : '';
    if (h && h.length <= _BRANDING_DOMAIN_MAX_LAENGE && _BRANDING_DOMAIN_MUSTER.test(h)) ablageHost = h;
    else verworfene.push({ schluessel: 'ablageHost', grund: 'ungueltiger-ablage-host' });
  }
  let aktualisierungen = null;
  if (modul.aktualisierungen != null) {
    const a = typeof modul.aktualisierungen === 'string' ? modul.aktualisierungen.trim() : '';
    if (a && a.length <= _BRANDING_AKTUALISIERUNGEN_MAX_LAENGE && _BRANDING_AKTUALISIERUNGEN_MUSTER.test(a)) aktualisierungen = a;
    else verworfene.push({ schluessel: 'aktualisierungen', grund: 'ungueltige-aktualisierungen' });
  }
  /* Versions-Check (U2-ADR-097 §1, 09.12.2026): die Adresse der signierten Fassungsdatei gehört zur Marke, nicht zum Kern.
     Dieselbe Regel wie `aktualisierungen` (nur https, höchstens 300 Zeichen). Ohne sie gibt es keinen Knopf. */
  let fassungsquelle = null;
  if (modul.fassungsquelle != null) {
    const a = typeof modul.fassungsquelle === 'string' ? _fassungsquelleForm(modul.fassungsquelle) : null;
    if (a) fassungsquelle = a;
    else verworfene.push({ schluessel: 'fassungsquelle', grund: 'ungueltige-fassungsquelle' });
  }
  let adressen = null;
  if (modul.adressen != null) {
    // Ganz oder gar nicht (wie erscheinung): ein unbekannter Name oder eine ungültige Adresse verwirft das ganze Feld, eine Marke
    // bringt ihre Wege vollständig richtig mit oder keinen.
    const roh = modul.adressen;
    const gut = {};
    const namen = (typeof roh === 'object' && !Array.isArray(roh)) ? Object.keys(roh) : null;
    if (namen && namen.every((n) => { const a = String(roh[n]).trim(); gut[n] = a;
      return MARKEN_ADRESS_NAMEN.indexOf(n) >= 0 && a.length <= _BRANDING_AKTUALISIERUNGEN_MAX_LAENGE && _BRANDING_AKTUALISIERUNGEN_MUSTER.test(a); })) {
      if (namen.length) adressen = Object.freeze(gut);
    } else verworfene.push({ schluessel: 'adressen', grund: 'ungueltige-adressen' });
  }
  let adressenJeSprache = null;
  if (modul.adressenJeSprache != null) {
    const roh = modul.adressenJeSprache;
    const gut = {};
    const namen = (roh && typeof roh === 'object' && !Array.isArray(roh)) ? Object.keys(roh) : null;
    if (namen && namen.length && namen.every((n) => MARKEN_ADRESS_NAMEN_JE_SPRACHE.indexOf(n) >= 0 && (gut[n] = _brandingAdresseJeSpracheGeprueft(roh[n])) !== null)) {
      adressenJeSprache = Object.freeze(gut);
    } else verworfene.push({ schluessel: 'adressenJeSprache', grund: 'ungueltige-adressen' });
  }
  let logoSvg = null;
  if (modul.logoSvg != null) {
    logoSvg = _brandingLogoSvgForm(modul.logoSvg);
    if (!logoSvg) verworfene.push({ schluessel: 'logoSvg', grund: 'ungueltiges-svg' });
  }
  /* U2-ADR-473 W2: `erscheinung` erst ab Fassung 2, und ein Verstoß lehnt das GANZE Modul ab — ein halb angewandtes Profil
     risse Kontrastpaare auseinander (s. brandingErscheinungPruefen). Das Feld steht in der signierten Nutzlast: das Register
     ist `nurGeprueft`, ein unsigniertes Modul erreicht diese Prüfung im Einlass nie. */
  let erscheinung = null;
  if (modul.erscheinung != null) {
    if (modul.moduleVersion < 2) return { gueltig: false, grund: 'erscheinung-erst-ab-fassung-2', branding: null, verworfene };
    const e = brandingErscheinungPruefen(modul.erscheinung);
    if (!e.gueltig) return { gueltig: false, grund: e.grund, branding: null, verworfene, verstoesse: e.verstoesse };
    erscheinung = e.erscheinung;
  }
  /* Schalter „powered by aus“ (U2-ADR-473 W2, U2-ADR-400 §1): nur `true` ab Fassung 2 schaltet; `false` heißt nicht gesetzt.
     Er trägt kein Gewicht für „nichts gültiges gesetzt“ und wirkt allein über `_herkunftHinweisAppAus` (geprüfte Signatur). */
  let poweredByAus = null;
  if (modul.poweredByAus === true && modul.moduleVersion >= 2) poweredByAus = true;
  else if (modul.poweredByAus != null && modul.poweredByAus !== false) verworfene.push({ schluessel: 'poweredByAus', grund: 'powered-by-aus-ungueltig' });
  if (farbePrimaer == null && farbeSekundaer == null && schriftart == null && logo == null && logoSvg == null && adressenJeSprache == null && name == null && domain == null && kontakt == null && aktualisierungen == null && adressen == null && fassungsquelle == null && ablageBetreiberin == null && ablageHost == null && erscheinung == null) {
    return { gueltig: false, grund: 'nichts-gueltiges-gesetzt', branding: null, verworfene };
  }
  return { gueltig: true, grund: null, branding: { farbePrimaer, farbeSekundaer, schriftart, logo, logoSvg, adressenJeSprache, name, domain, kontakt, aktualisierungen, adressen, fassungsquelle, ablageBetreiberin, ablageHost, erscheinung, poweredByAus }, verworfene };
}
function brandingModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}

/* ══ U2-ADR-473 W2 — BRANDING-MODUL v2: `erscheinung` ═══════════════════════════════════════════════════════════════
   Eine Einrichtung passt das Erscheinungsbild über das Branding-Modul an, nicht über einen neuen Einlass-Typ. Ein Modul mit
   `moduleVersion: 2` darf `erscheinung` tragen; Fassung-1-Module bleiben gültig. `erscheinung.tokens` hat die Ebenen des
   Erscheinungsbild-Moduls (`basis`, `hochkontrast`, `dunkel`); `schriften` folgt mit W4 (bis dahin benannt abgelehnt), `layout`
   und `stil` reisen nur gebacken im Erscheinungsbild-Modul.
   DIESELBE PRÜFUNG WIE AB WERK: das Profil wird über das Erscheinungsbild des Hauses (`ERSCHEINUNGSBILD`) gelegt und das Ergebnis
   geht durch `erscheinungsbildPruefen` — Namen, Grammatik, Kontrast je Ebene, Mindestgrößen. Ohne Haus (nacktes Gerüst): abgelehnt.
   BEDEUTUNG IST KEINE MARKE: Warnungen, Notfall, Modusfarben, Ampel und der Herkunftsort setzt nur das Haus. Die Lese-App trägt
   eine byte-gleiche Kopie dieser Liste (`_LESEN_ERSCHEINUNG_GESPERRT`, tests/lese-app-branding-v2-erscheinung.test.js).
   ABLEHNUNG ALS GANZES: ein Profil ist ein Satz gemeinsam gerechneter Werte. */
/* ERSCHEINUNG-GESPERRT-KERN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (erscheinungGesperrt) */
const ERSCHEINUNG_PROFIL_GESPERRT = Object.freeze([
]);
/* ERSCHEINUNG-GESPERRT-KERN:END */
const _BRANDING_ERSCHEINUNG_FELDER = Object.freeze({
  tokens: (roh, haus) => _erscheinungTokensPruefen(roh, haus),
  schriften: null,   // W4
});
function _erscheinungTokensPruefen(roh, haus) {
  const nein = (grund, verstoesse) => ({ gueltig: false, grund, wert: null, verstoesse: verstoesse || [] });
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return nein('erscheinung-tokens-kein-objekt');
  if (!ERSCHEINUNGSBILD_REGELN.ebenen || !ERSCHEINUNG_PROFIL_GESPERRT.length) return nein('erscheinung-ohne-haus');
  const ebenenNamen = Object.keys(ERSCHEINUNGSBILD_REGELN.ebenen);
  const fremd = Object.keys(roh).filter((e) => ebenenNamen.indexOf(e) < 0);
  if (fremd.length) return nein('erscheinung-ebene-unbekannt', fremd.map((e) => ({ schluessel: e })));
  const gesperrt = [];
  let anzahl = 0;
  for (const ebene of Object.keys(roh)) {
    const t = roh[ebene];
    if (!t || typeof t !== 'object' || Array.isArray(t)) return nein('erscheinung-ebene-kein-objekt', [{ schluessel: ebene }]);
    for (const name of Object.keys(t)) { anzahl++; if (ERSCHEINUNG_PROFIL_GESPERRT.indexOf(name) >= 0) gesperrt.push({ ebene, schluessel: name }); }
  }
  if (!anzahl) return nein('erscheinung-tokens-leer');
  if (gesperrt.length) return nein('erscheinung-token-gesperrt', gesperrt);
  if (!haus || !haus.gueltig || !haus.ebenen) return nein('erscheinung-ohne-haus');
  const gelegt = { modulTyp: 'erscheinungsbild' };
  for (const ebene of ebenenNamen) gelegt[ebene] = Object.assign({}, haus.ebenen[ebene] || {}, roh[ebene] || {});
  const r = erscheinungsbildPruefen(gelegt);
  // Der Grund benennt die Art, die Liste jeden Einzelfall: Form vor Kontrast vor Größe.
  if (r.verworfene.length) return nein('erscheinung-token-verworfen', r.verworfene);
  if (r.verstoesse.some((v) => /^kontrast/.test(v.regel))) return nein('erscheinung-kontrast', r.verstoesse);
  if (r.verstoesse.length) return nein('erscheinung-mindestgroesse', r.verstoesse);
  const wert = {};
  for (const ebene of Object.keys(roh)) wert[ebene] = Object.assign({}, roh[ebene]);
  return { gueltig: true, grund: null, wert, verstoesse: [] };
}
/* Prüft das ganze `erscheinung`-Objekt gegen `haus` (ab Werk `ERSCHEINUNGSBILD`; die Proben reichen es herein). */
function brandingErscheinungPruefen(erscheinung, haus) {
  const h = haus !== undefined ? haus : (typeof ERSCHEINUNGSBILD !== 'undefined' ? ERSCHEINUNGSBILD : null);
  const nein = (grund, verstoesse) => ({ gueltig: false, grund, erscheinung: null, verstoesse: verstoesse || [] });
  if (!erscheinung || typeof erscheinung !== 'object' || Array.isArray(erscheinung)) return nein('erscheinung-kein-objekt');
  const felder = Object.keys(erscheinung);
  if (!felder.length) return nein('erscheinung-leer');
  const aus = {};
  for (const feld of felder) {
    if (!Object.prototype.hasOwnProperty.call(_BRANDING_ERSCHEINUNG_FELDER, feld)) return nein('erscheinung-feld-unbekannt', [{ schluessel: feld }]);
    const pruefer = _BRANDING_ERSCHEINUNG_FELDER[feld];
    if (!pruefer) return nein('erscheinung-feld-noch-nicht-unterstuetzt', [{ schluessel: feld }]);
    const r = pruefer(erscheinung[feld], h);
    if (!r.gueltig) return nein(r.grund, r.verstoesse);
    aus[feld] = r.wert;
  }
  return { gueltig: true, grund: null, erscheinung: aus, verstoesse: [] };
}
/* ANWENDEN: ein eigenes konstruiertes Blatt, eingereiht VOR dem letzten Blatt (dem Schutz-CSS, das immer zuletzt steht) und damit
   hinter dem Erscheinungsbild des Hauses. Der Text kommt aus `erscheinungsbildCss`, also nur aus geprüften Werten; kein style-Element.
   Das Profil wird HIER noch einmal geprüft, nicht nur beim Einlass. Danach läuft die Laufzeitprobe einmal: verdrängt das Profil eine
   geschützte Anzeige, geht das Profil — nicht das Haus. Ohne konstruierte Stylesheets bleibt das Profil ungesetzt; das Haus gilt. */
let _ebProfilBlatt = null;
let ERSCHEINUNG_PROFIL_RUECKFALL = null;
function _erscheinungProfilRaeumen(doc) {
  if (_ebProfilBlatt && doc && 'adoptedStyleSheets' in doc) doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((b) => b !== _ebProfilBlatt);
  _ebProfilBlatt = null;
}
/* Der eine Anwendeort, am Vor-Depot-Weg nach der Palette. `branding` ist ein rohes Modul oder das geprüfte `branding` (dieselbe
   Form); null oder ohne `erscheinung` räumt. Der In-Depot-Weg ruft ihn nicht: eine Depot-Datei färbt die Anwendung nicht um. */
function _brandingErscheinungAnwenden(branding, doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  try {
    if (!d) return null;
    _erscheinungProfilRaeumen(d);
    ERSCHEINUNG_PROFIL_RUECKFALL = null;
    const e = branding && typeof branding === 'object' ? branding.erscheinung : null;
    if (e == null) return null;
    const r = brandingErscheinungPruefen(e);
    if (!r.gueltig) { if (typeof console !== 'undefined') console.warn('erscheinung-abgelehnt', r.grund, r.verstoesse); return r; }
    if (!r.erscheinung.tokens || typeof CSSStyleSheet !== 'function' || !('adoptedStyleSheets' in d)) return r;
    const ebenen = {};
    for (const ebene of Object.keys(ERSCHEINUNGSBILD_REGELN.ebenen)) ebenen[ebene] = r.erscheinung.tokens[ebene] || {};
    _ebProfilBlatt = new CSSStyleSheet();
    _ebProfilBlatt.replaceSync(erscheinungsbildCss({ gueltig: true, ebenen, stil: {} }));
    const blaetter = d.adoptedStyleSheets.slice();
    blaetter.splice(Math.max(0, blaetter.length - 1), 0, _ebProfilBlatt);
    d.adoptedStyleSheets = blaetter;
    const v = erscheinungsbildSchutzProbe(d);
    if (v.length) { _erscheinungProfilRaeumen(d); ERSCHEINUNG_PROFIL_RUECKFALL = v; if (typeof console !== 'undefined') console.warn('erscheinung-rueckfall', v); }
    return r;
  } catch (err) { _erscheinungProfilRaeumen(d); return null; }
}
