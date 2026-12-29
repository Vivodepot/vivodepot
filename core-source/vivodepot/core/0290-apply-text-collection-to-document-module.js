
function _textsatzAufDokumentModulAnwenden(modul, tun) {
  if (!modul || !modul.id || !Array.isArray(modul.abschnitte)) return modul;
  const lauf = _textsatzTunDokument(tun);
  const wurzel = 'dok:' + modul.id;

  /* `eingangsformel` sitzt am MODUL und noch einmal an `abschnitte[0]` — dieser
     erste Abschnitt traegt NUR sie, keinen `titel` und keine `bloecke`. Ein
     Laeufer, der stur `a.titel` und `a.bloecke` liest, uebergeht ihn
     stillschweigend; darum steht er hier ausdruecklich und hat seine eigene Probe. */
  lauf(modul, wurzel);

  for (let i = 0; i < modul.abschnitte.length; i++) {
    const abschnitt = modul.abschnitte[i];
    if (!abschnitt || typeof abschnitt !== 'object') continue;
    const aK = wurzel + '#' + i;
    lauf(abschnitt, aK);
    _textsatzListeFuellen(abschnitt, aK, tun);
    for (let j = 0; j < (Array.isArray(abschnitt.bloecke) ? abschnitt.bloecke.length : 0); j++) {
      const block = abschnitt.bloecke[j];
      if (!block || typeof block !== 'object') continue;
      const bK = aK + '/' + _textsatzBlockAnker(block, j);
      lauf(block, bK);
      _textsatzListeFuellen(block, bK, tun);
    }
  }
  return modul;
}

/* Die Schrittsätze sind KEINE Kontrakt-Module — sie tragen `steps` statt
   `abschnitte` und eigene Kopftexte. Eigener Laeufer, eigener Kennungsraum, wie
   bei `vollmacht:`: dieselbe (Schritt, Wert)-Kombination traegt in einem anderen
   Raum einen anderen Text. Eine geteilte Kennung lieferte den falschen. */
function _textsatzAufSchrittsatzAnwenden(korpus, wurzel, tun) {
  if (!korpus || typeof korpus !== 'object') return korpus;
  const lauf = _textsatzTunDokument(tun);
  lauf(korpus, wurzel);
  _textsatzListeFuellen(korpus, wurzel, tun);
  const steps = Array.isArray(korpus.steps) ? korpus.steps : [];
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (!st || typeof st !== 'object') continue;
    const k = wurzel + '#' + ((st.feld && st.feld.id) || String(i));
    lauf(st, k);
    _textsatzListeFuellen(st, k, tun);
  }
  return korpus;
}

// The labels of the fields of a step set that no assistant shows; `root` is their own name space in the text set.
function _textsatzOnStepFields(steps, root, tun) {
  for (const st of steps) {
    if (st && st.feld && st.feld.id) _textsatzFeldFuellen(st.feld, root + ':' + st.feld.id, tun);
  }
  return steps;
}

/* Nach dem Anmelden angedockter Sätze: die aus dem Satz stammenden Werte zurücknehmen und
   neu auflösen.

   WORAN SIE ERKANNT WERDEN: daran, dass der EINGEBAUTE Satz die Kennung überhaupt kennt —
   nicht daran, dass der Wert mit ihm übereinstimmt. Das ist der Unterschied, an dem der
   erste Bau gescheitert ist (gemessen, nicht überlegt: die Probe „zurück auf Deutsch" blieb
   französisch stehen). Ein bereits durch ein Modul ersetzter Text stimmt eben NICHT mehr
   mit dem eingebauten überein und wäre nie wieder freigegeben worden.

   Die Regel trägt, weil sie eine Invariante ist: eine Kennung steht genau dann im
   eingebauten Satz, wenn der Knoten umgestellt ist — ein noch inline stehender Text hat
   keinen Eintrag, und ein Eintrag ohne Knoten fällt als tote Kennung in der Probe auf. */
/* DIE EINE LISTE DER UMGESTELLTEN ORTE. Wer einen Ort hebt, traegt ihn hier ein — und
   damit gilt er in beiden Laeufen. `_institutionFelder` fehlt mit Absicht: die Funktion
   baut ihre Felder bei jedem Aufruf neu und fuellt dabei selbst aus dem Satz; es gibt
   dort keinen Bestand, der zurueckzunehmen waere. */
function _textsatzOrteBegehen(tun) {
  // U2-ADR-253 (Paket 3, Commit A): SEKTOREN/SITUATIONEN/WIZARDS durch bereicheAlle()/
  // situationenAlle()/wizardsAlle() ersetzt — sonst würde ein Sprachmodul nach Paket 3
  // (SEKTOREN etc. leer, Inhalt im Modul `buergerdepot`) keinen einzigen nativen Bürgertext
  // mehr umschalten. Schließt zugleich die bereits dokumentierte, kleinere Lücke bei
  // angedockten Modulfeldern (Messung des Mitschalt-Belegs, „Stelle 3") — ein Aufruf,
  // ein Fund, zwei Wirkungen. `ANLAESSE` unverändert, außerhalb des
  // Migrationsumfangs von Paket 3. (Die Angehörigen-Blätter tragen ihren Wortlaut inline in ihrer
  // Vorlage — kein Textsatz-Lauf nötig, s. `AB_WERK_ANGEHOERIGEN_QUELLEN`.)
  // KATALOG, NICHT ANZEIGE (16.09.2026, Code-Review Schranke 2, S1) — `bereicheAlle()` ließ in Pro
  // die ruhenden Bürger-Bereiche aus. Nahm ein Depot seinen Textsatz zurück und füllte neu, blieb
  // ein ruhender Bereich außen vor und trug nach dem Wecken den falschen Stand. Die Beschriftung
  // gehört zur Definition, nicht zur Sichtbarkeit.
  _textsatzAufSektorenAnwenden(_bereicheImKatalog(), tun);
  _textsatzAufSituationenAnwenden(situationenAlle(), tun);
  _textsatzAufWizardsAnwenden(wizardsAlle(), tun);
  _textsatzAufAnlaessenAnwenden(ANLAESSE, tun);
  _textsatzFeldFuellen(MENSCHEN_REGISTER_FELD, PERSON_ENTRIES.textKey, tun);
  for (const engine of Object.keys(STEP_SETS)) if (_vorsorgeMotor(engine).fieldTexts) _textsatzOnStepFields(STEP_SETS[engine].steps, _vorsorgeMotor(engine).fieldTexts, tun);
  /* U2-ADR-333: die Dokument-Module und die zwei Schritt-Kataloge. Sie standen
     bis hierher ausserhalb JEDES Laufs — ihre Wortlaute waren durch kein
     Sprachmodul erreichbar, auch die in Dokumenten, die eine Buergerin einer
     Behoerde vorlegt. Zwei Schrittsätze standen in keiner Ortsliste, die
     diesen Zug beauftragt hat; der Gang ohne Ortsliste (U2-ADR-322) hat sie
     gefunden. */
  for (const modul of Object.values(DOCUMENT_ENGINES)) {
    _textsatzAufDokumentModulAnwenden(modul, tun);
  }
  // Unter welcher Wurzel die Texte eines Schrittsatzes im Textsatz stehen, sagt das Inhalts-Modul `vorsorge-ablauf` (motoren.<motor>.schrittsatz);
  // die Schutz-Schlüssel werden aus derselben Angabe erhoben (tools/schutz-schluessel-erheben.js).
  for (const [motor, satz] of Object.entries(STEP_SETS)) {
    const wurzel = _vorsorgeMotor(motor).schrittsatz;
    if (wurzel) _textsatzAufSchrittsatzAnwenden(satz, wurzel, tun);
  }
}

function textsatzNeuAnwenden() {
  _textsatzOrteBegehen(_TEXTSATZ_ZURUECK);
  TEXTSATZ_FEHLSTELLEN.length = 0;
  TEXTSATZ_RUECKFAELLE.length = 0;
  for (const k of Object.keys(TEXTSATZ_RUECKFALL_SPRACHE)) delete TEXTSATZ_RUECKFALL_SPRACHE[k];
  _textsatzOrteBegehen(_TEXTSATZ_FUELLEN);
  return bereicheAlle().length;
}

// sektionen ist bei allen Sektoren bewusst LEER: die innere Feldstruktur ist in
// der Spezifikation als „noch zu lesen" (4.4) markiert und wird NICHT geraten. Sektoren
// werden im Re-Build einer nach dem anderen mit Inhalt gefüllt; das Fundament selbst
// kennt keinen Sektor-Inhalt.
/* `let`, nicht `const` (U2-ADR-319, 06.09.2026) — dieselbe Bauart wie `SEKTOR_BY_ID`
   darunter: JEDE EINZELNE Fassung bleibt eingefroren, geaendert wird die BINDUNG, nie ein
   Objekt in der Hand eines Lesers. Noetig, weil ein Bereich, den das eingebettete Buendel
   mitbringt, den es hier aber nicht gibt, angehaengt werden muss — `Object.freeze` sperrt
   die aeussere Array-Ebene und macht `push` unmoeglich. */
let SEKTOREN = Object.freeze(_textsatzAufSektorenAnwenden([]));
/* Der EINE Nachschlage-Index über die Bereiche — 70 Lesestellen im Kern hängen daran.
   Er war bis A389 `const` und eingefroren; seit dem fünften Einlass-Register kann die
   Bereichsliste wachsen, und dann muss er nachgezogen werden. DARUM `let` und ein
   Neubau statt eines zweiten Index daneben: ein zweiter Index wäre die 71. Lesestelle
   gewesen, an der jemand die angedockten Bereiche vergisst. Jede EINZELNE Fassung
   bleibt eingefroren — geändert wird die Bindung, nicht ein Objekt in der Hand eines
   Lesers. */
let SEKTOR_BY_ID = Object.freeze(Object.fromEntries(SEKTOREN.map(s => [s.id, s])));
/* U2-ADR-187 (01.09.2026) — Bereichs-Identität überlebt ihren Bereich, wie Feld-Beschriftungen es
   schon tun. Vorher lebten `label`/`icon` eines angedockten Bereichs AUSSCHLIESSLICH als Getter
   am Registry-Objekt (`bereichsModulPruefen`) — verschwindet das Modul, verschwindet der Getter
   mit, und es gibt KEINE Kopie in `data`. Anders als bei `feldDefinitionenVerwaist` lässt sich das
   nicht im Moment des Verwaisens nachholen: die Quelle (das Modul) ist dann schon weg. Der
   Schnappschuss muss darum LAUFEND stehen, solange der Bereich noch bekannt ist — hier, beim
   einzigen Ort, der bei jedem Andocken UND bei jedem Laden neu aufgebaut wird.
   Nur `angedockt`e Bereiche: die eingebauten zwölf können nie verwaisen (reservierte IDs,
   `BEREICH_IDS_EINGEBAUT`), ihre Beschriftung kommt ohnehin über den Textsatz, kein Schnappschuss
   nötig. Eigener Namensraum, additiv, keine Schema-Anhebung — dieselbe Bauart wie
   `feldGueltigkeit`/`bereichsModule` (Existenz-Zusicherung in `depotNormalisieren`).
   Rot-Beleg in der Suite. */
/* U2-ADR-440: ein in Pro nachgereichter nativer Vorsorge-Bereich (B12) bekommt dieselbe abgeleitete Sektion der Festlegungen
   wie der native beim Start. `_sektorIndexNeuBauen` läuft auch früh im Start, bevor die Schrittsätze stehen — darum fragt
   dieser Weg ein Merkmal an der hochgezogenen Funktion selbst (kein TDZ), das die Start-Ableitung setzt, sobald sie gelaufen ist.
   Vorher gibt es nichts nachzureichen: die Start-Ableitung fasst dann den Bereich selbst an. */
function _pvFestlegungenNachreichen(bereich) {
  if (_pvFestlegungenNachreichen.bereit !== true || !bereich || bereich.id !== _VORSORGE_ORTE.bereich) return;
  _pvFestlegungenSektionAbleiten(bereich);
}
function _sektorIndexNeuBauen() {
  _BEREICH_IDS_RUHEND = Object.freeze([...new Set(_ruhendeBereichIds(data).concat(_BEREICH_IDS_RUHEND_IMPORT, _BEREICH_IDS_RUHEND_SITZUNG))]);   // vor bereicheAlle(), s. Kopf dort
  /* B12-Reparatur (19.09.2026) — s. ausführlichen Kommentar an `_BEREICH_IDS_RUHEND` weiter
     oben. Eine geweckte ID (`_BEREICH_IDS_RUHEND`) braucht ein Definitionsobjekt, das
     `bereicheAlle()`s Filter ein-/ausblenden kann; ein Produkt wie Pro bäckt es für zwölf der
     dreizehn nativen IDs gar nicht erst ein. Hier, VOR `bereicheAlle()`, aus dem
     produktunabhängigen `BEREICHE_NATIV_KATALOG` nachgereicht — NUR wenn weder `SEKTOREN` noch
     die Registry schon ein Objekt mit dieser ID tragen (Privat: nie, s. dort), und NUR für
     tatsächlich geweckte IDs, nicht für jede ersetzte: eine schlafende, werteleere ID bleibt
     ohne Objekt, genau wie vorher ohne Definition unsichtbar. Idempotent (Existenzprüfung),
     daher gefahrlos bei jedem der mehrfachen Aufrufe je depotLaden. */
  let _b12NeuGeweckt = null;
  /* KATALOG STATT ANZEIGE (Fund 19.09.2026, eine nicht öffentliche Messung): nachgereicht wird für JEDE
     ersetzte native ID, nicht nur für die geweckten. Die Anzeige bleibt gefiltert (`bereicheAlle()` blendet
     `_BEREICH_IDS_ERSETZT` aus, außer `_BEREICH_IDS_RUHEND`), aber der KATALOG (`_bereicheImKatalog()` =
     SEKTOREN + Registry) kannte in Pro sonst nur `identity` und die sechs eigenen — Schlüssel und Unterfelder der
     zwölf ruhenden Bereiche waren für alles unsichtbar, was den Katalog fragt (Waisen-Messung, Modul-Schnittstelle),
     obwohl vor dem Schnitt alle dreizehn in `SEKTOREN` standen. Die frühere Beschränkung auf geweckte IDs ist damit
     aufgehoben; „schlafend ohne Objekt" gilt nicht mehr. */
  if (_BEREICH_IDS_ERSETZT.length) {
    const bekannt = (id) => (Array.isArray(SEKTOREN) && SEKTOREN.some((s) => s && s.id === id))
      || _BEREICHS_MODUL_REGISTRY.some((s) => s && s.id === id);
    const nachzureichen = _BEREICH_IDS_ERSETZT.filter((id) => !bekannt(id) && _BEREICHE_NATIV_DEFINITIONEN[id]);
    /* NICHT DAS ROHOBJEKT AUS DEM KATALOG DIREKT EINREIHEN (gefunden im echten Browser, nicht
       in der Node-Suite — `label` stand nirgends: ein natives Bereichsobjekt trägt gar kein
       eigenes Label, s. Kopf-Kommentar an `_bereichLabelText`). Derselbe Weg wie jeder andere
       Ab-Werk-Bereich: durch `bereichsModulPruefen` mit `abWerk: true` (umgeht den
       `reserviert`-Riegel, der einer eingebauten ID sonst gälte), damit der lebendige
       `label`/`einfuehrungstext`/`navUnterzeile`-Getter entsteht statt eines toten Feldes. */
    for (const id of nachzureichen) {
      const modul = { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'ab-werk', sprache: TEXTSATZ_SPRACHE_EINGEBAUT, bereiche: { [id]: _BEREICHE_NATIV_DEFINITIONEN[id] } };
      const geprueft = bereichsModulPruefen(modul, { abWerk: true });
      if (geprueft.gueltig && geprueft.bereiche[0]) {
        _pvFestlegungenNachreichen(geprueft.bereiche[0]);
        _BEREICHS_MODUL_REGISTRY = _BEREICHS_MODUL_REGISTRY.concat([geprueft.bereiche[0]]);
        (_b12NeuGeweckt || (_b12NeuGeweckt = [])).push(id);
      }
    }
  }
  /* GEFUNDEN 17.09.2026 (Bereich-Umzug-Rundlauf, an `identity` gemessen): `_exportBeschriftungenAnhaengen`
     löste `exporte[].labelSchluessel` bislang NUR auf dem Bündel-/bereichsErsatz-Erzeugungsweg auf
     (`_bereichAusBuendelErzeugen`) — nicht für Bereiche, die über die Bereichs-Modul-Registry kommen
     (`AB_WERK_BEREICH_QUELLEN`/`BEREICH_QUELLEN_EINGEBAUT`/Depot-Module, s. `_templateExportePruefen`,
     das `.exporte` unverändert durchreicht). Ein Bereich mit `.exporte` verlor auf diesem Weg seine
     Export-Beschriftung — `undefined` statt „Als Kontaktkarte …" im Export-Auswahlfenster.
     Hier, am einzigen Ort, durch den JEDER Sektor läuft (Bündel- UND Registry-Herkunft), einmal
     aufgelöst statt an zwei Erzeugungswegen einzeln: idempotent (überspringt Einträge ohne
     `labelSchluessel`), verändert den Bündel-Weg darum um kein Zeichen. */
  SEKTOR_BY_ID = Object.freeze(Object.fromEntries(bereicheAlle().map(s => [s.id, _exportBeschriftungenAnhaengen(s)])));
  /* Pro P2 (24.10.2026, U2-ADR-243 §9): ein in Pro geweckter Bereich advanceCare kommt aus der Mitschrift der Datei, und deren
     Bereichsdefinition trägt die abgeleitete Sektion der Festlegungen nie (s. `_pvFestlegungenSektionAbleiten`). Hier, wo jeder
     angezeigte Bereich durchläuft, wird sie nachgereicht; steht sie schon (Privat), ändert sich nichts. Eine nicht öffentliche
     Probe hält es fest (frisches Pro ohne Gesundheit). */
  _pvFestlegungenNachreichen(_eigenerWert(SEKTOR_BY_ID, _VORSORGE_ORTE.bereich));
  /* B12-Reparatur (19.09.2026) — NACH SEKTOR_BY_ID, nicht davor: `_bereichsErsatzFelderLebendigMachen`
     liest den Sektor über `SEKTOR_BY_ID[sektorId]` (s. dort). Ohne diesen Schritt trägt ein hier
     nachgereichter Bereich zwar ein lebendiges `label` (aus `bereichsModulPruefen` oben), aber
     TOTE Sektions-/Feld-/UnterFeld-/Options-Label — im echten Browser, nicht im Node-Testlauf
     gefangen: `escapeHTML(undefined)` beim Rendern eines Feldes, weil ein natives Feld ebenso
     wenig ein eigenes Label trägt wie der Bereich selbst. Derselbe Aufruf, den jeder andere
     Ab-Werk-/Registry-Bereich schon bei seiner Aufnahme bekommt (s. `_bereichsModuleAusDepotAnmelden`). */
  if (_b12NeuGeweckt) { for (const id of _b12NeuGeweckt) _bereichsErsatzFelderLebendigMachen(id); }
  try {
    if (data && typeof data === 'object') {
      if (!data.bereichsIdentitaeten || typeof data.bereichsIdentitaeten !== 'object') data.bereichsIdentitaeten = {};
      for (const s of bereicheAlle()) {
        /* STUFE 2 (09.09.2026) — `angedockt` ALLEIN REICHT NICHT MEHR, und der Kanon hat
           diesen Tag vorhergesagt. Der Kommentar an `_bereichHerkunftLesen` (U2-ADR-296)
           schrieb: „Sobald die dreizehn eingebauten Sektoren selbst über ein Vivodepot-eigenes
           Modul andocken, muss diese Funktion die herkunft GEGEN die aktuell aktive
           Branding-Herkunft prüfen, nicht nur auf Anwesenheit." Genau das ist jetzt der Fall,
           eine Stelle weiter.

           WAS DER SCHNAPPSCHUSS IST: die Identität eines ANGEDOCKTEN Bereichs, aufgehoben für
           den Fall, dass sein Modul abgemeldet wird — dann wandert sie nach
           `bereicheVerwaistIdentitaet`, damit die Werte der Bürgerin nicht namenlos
           zurückbleiben. Ein EINGEBAUTER Bereich kann nicht verwaisen: sein Modul ist das
           Gerüst selbst.

           SEIT STUFE 2 TRÄGT `wohnen` ABER `angedockt: true` — der Träger setzt es auf jeden
           Bereich, den er erzeugt, und für einen gesäten eingebauten Bereich stimmt es
           technisch und ist als KRITERIUM falsch. Gemessen ergab ein frisches Depot
           `bereichsIdentitaeten: {"wohnen": …}`, wo es leer sein muss. Wäre die Registry je
           leer, fiele `wohnen` in den Verwaisungs-Weg — als hätte die Bürgerin ein Fremdmodul
           abgemeldet.

           Das Kriterium ist darum FREMDHEIT, nicht der Weg: „Rand, nicht Fläche" (U2-ADR-236).
           `BEREICH_IDS_EINGEBAUT` ist die Menge, die es beantwortet. */
        if (s && s.angedockt && !BEREICH_IDS_EINGEBAUT.includes(s.id)) {
          data.bereichsIdentitaeten[s.id] = { label: s.label, icon: s.icon };
        }
      }
    }
  } catch (_) { /* defensiv, wie die Rettung selbst — darf den Index-Aufbau nie brechen */ }
  return SEKTOR_BY_ID;
}

/* ════════════════════════════════════════════════════════════════════════
   Was ein Bereich KANN — als Eigenschaft, nicht als Name im Code
   ────────────────────────────────────────────────────────────────────────
   Nachtrag „Die vier Häufungen" (17.08.2026), Teil A. Glied 4 hatte gemessen:
   31 echte Verzweigungen hängen an einer bestimmten Bereichs-ID, geballt in
   vier Häufungen. Solange sie stehen, sitzen sechs erweiterbare Register auf
   einer festen Bereichsliste: ein von außen eingebrachter Bereich nimmt Felder
   auf und speichert Werte, kann aber nichts.

   Statt „wenn der Bereich `vorsorge` ist, zeige die Instrumentenliste" steht
   künftig „wenn dieser Bereich eine Instrumentenliste führt".

   ZWEI FORMEN, und der Unterschied ist keine Geschmacksfrage:
   · MERKMALE sind Ja/Nein — „dieser Bereich führt eine Bedarfsrechnung".
   · ROLLEN zeigen auf ein konkretes Feld oder eine Sektion DIESES Bereichs —
     „das Feld, das den Ankernamen speist, heißt hier `vorname`". Ein Merkmal
     allein trüge das nicht: die Verzweigung braucht nicht nur zu wissen, DASS
     der Bereich etwas kann, sondern WORAN.

   DIE WERTELISTEN SIND GESCHLOSSEN — dieselbe Regel wie bei den
   Textsatz-Regeln (A281): eine unbekannte Eigenschaft wird NAMENTLICH
   verworfen und verwirft nicht den ganzen Bereich. Ein Modul brächte sonst
   heimlich Verhalten mit, das niemand gelesen hat.

   DIE 566 DATEN-STELLEN BLEIBEN. Sie waren nie Gegenstand.
   ════════════════════════════════════════════════════════════════════════ */
const BEREICH_MERKMALE_ERLAUBT = Object.freeze([
  'vorsorgeRegal',      // eigenes Regal mit Instrument-Kacheln statt der normalen Sektionsliste
  'bedarfsrechnung',    // Vorratsrechnung über der Sektion (Personenzahl × Tage)
  'ankerIdentitaet',    // speist Ankernamen und Familienstand des Depots
  'personenRegister',   // führt Menschen und Schutzbefohlene statt gewöhnlicher Feldzeilen
  /* Kette „Drei Bereichs-Eigenschaften" (18.08.2026), Glied 2 — das FÜNFTE Merkmal.
     Ein Bereich kann ein Register von STELLEN führen (Organisationen mit Ansprechpartner,
     Vertrags-/Kundennummer, Kündigungsfrist), so wie `personenRegister` Menschen führt.
     Der Speicher dafür existiert seit U2-ADR-008: `data.institutionen[]`.

     GEBAUT IST DIE FÄHIGKEIT, NICHT IHR ERSTER INHALT. Kein eingebauter Bereich trägt dieses
     Merkmal — ob und wo das Bürgerdepot davon Gebrauch macht, ist eine offene inhaltliche
     Entscheidung mit eigener Migrations- und Pflegefolge. Ein Merkmal ohne Träger ist hier
     kein toter Code, sondern genau der Gegenstand: der angedockte Bereich, den es noch nicht
     gibt, findet die Stelle vor, statt sie zu brauchen. */
  'stellenRegister',
]);
/* The view to read quickly (module `quick-view`, 2026-12-23): it names the mode and its colour, the texts, the groups and their order, the place where
   a change begins, the role of the lists of a business and the station of a demo. That the view is read only, that it can always be left and that
   leaving never opens a depot are rules of the core. Without the module the view still opens and closes, shows every row and says it is incomplete.
   Test: tests/quick-view-module.test.js. */
const _QUICK_VIEW = _tiefEingefroren(inhaltAusModul('quick-view', 'objekt'));
const QUICK_VIEW_MODE = typeof _QUICK_VIEW.mode === 'string' && _QUICK_VIEW.mode ? _QUICK_VIEW.mode : 'quick-view';
function _quickText(name) { const s = STRINGS[_eigenerWert(_QUICK_VIEW.texts || {}, name)]; return typeof s === 'string' ? s : ''; }
function quickViewOpen() { return Modus.aktuell() === QUICK_VIEW_MODE; }
const BEREICH_ROLLEN_ERLAUBT = Object.freeze([
  'ankerNameFelder',        // string[] — Felder, die den Ankernamen speisen
  'familienstandFeld',      // string   — das Feld, an dem ein Familienstandswechsel hängt
  'personenListe',          // string   — Listenfeld der Personen
  'schutzbefohleneListe',   // string   — Listenfeld der Schutzbefohlenen
  'personenSektion',        // string   — Sektion, an deren Stelle das Personenregister rendert
  'schutzbefohleneSektion', // string   — Sektion, an deren Stelle das Schutzbefohlenen-Rollup rendert
  'instrumenteListe',       // string   — Listenfeld der Vorsorge-Instrumente
  /* Glied 2 (18.08.2026), parallel zu `personenListe`/`personenSektion`. `stellenListe` nennt
     den Speicher (heute genau einer: `institutionen`), `stellenSektion` die Sektion, an deren
     Stelle das Register rendert. Zwei Rollen statt einer, aus demselben Grund wie bei den
     Personen: WO gerendert wird und WORAUS sind zwei Fragen, und ein Bereich kann die eine
     beantworten wollen, ohne die andere festzulegen. */
  'stellenListe',           // string   — Register der Stellen (heute: 'institutionen')
  'stellenSektion',         // string   — Sektion, an deren Stelle das Stellen-Register rendert
  /* Erbschein-Vorbereitungsmodul (27.08.2026), parallel zu personenSektion/
     stellenSektion: die Sektion, an deren Stelle Auszugs-Kaertchen rendern.
     U2-ADR-326 (06.09.2026): frueher `erbscheinAuszugSektion`. Die Rolle war immer schon Daten —
     nur die Modul-KENNUNG daneben stand im Code, und damit konnte der Kern genau EIN Template
     zeigen. Der Name folgt jetzt der Sache: es ist die Auszugs-Sektion eines Bereichs, nicht die
     eines bestimmten Moduls. */
  'auszugSektion',          // string   — Sektion, an deren Stelle Auszugs-Kaertchen rendern
  /* Befund P25 (01.11.2026): die Knöpfe zur Patientenverfügung und zur Betreuungsverfügung stehen bei den weiteren Aktionen am Ende des Bereichs.
     Trägt ein Bereich diese Rolle, stehen sie stattdessen in der genannten Sektion (Pro: „Ihre persönliche Vorsorge“ in „Vollmachten“). Ohne die
     Rolle bleibt alles wie bisher. */
  'vorsorgeDokumenteSektion', // string   — Sektion, an deren Stelle die Dokument-Knöpfe zu Patienten- und Betreuungsverfügung rendern
  /* U2-ADR-269 (Rollen-Vokabular-Erhebung vor dem Einfrieren, 04.09.2026), drei gewöhnliche
     Feld-Rollen: dieselbe Form wie ankerNameFelder, nur bisher unbenannt. Es sind KONTAKTKANÄLE
     — rechtsformneutral: eine Institution, ein Verein, eine Praxis haben Telefon, E-Mail und
     Anschrift so gut wie ein Mensch.
     NICHT AUFGENOMMEN (Produktentscheidung, 04.09.2026): `geburtsdatumFeld` und
     `ehepartnerFeld`. Beide setzen stillschweigend eine natürliche Person voraus — ein Verein
     hat ein Gründungs-, kein Geburtsdatum; eine GbR hat Träger, keinen Ehepartner. In ein
     Gerüst, das eingefroren werden und jede Rechtsform tragen soll, gehören sie nicht. Beide
     hatten null Leser — es geht kein Verhalten verloren. Nachtragen bleibt möglich und ist der
     vorgesehene Weg, sobald eine Kern-Tätigkeit sie wirklich braucht. */
  'telefonFeld',            // string   — das Feld, das die Telefonnummer des Gegenübers hält
  'emailFeld',              // string   — das Feld, das die E-Mail-Adresse des Gegenübers hält
  'adresseFelder',          // string[] — Felder, die Straße und PLZ/Ort des Gegenübers halten
  /* U2-ADR-269, LISTENZEILEN-FORM: zeigt nicht auf ein Feld DIESES Bereichs, sondern auf ein
     Unterfeld INNERHALB der Zeilen einer bereits über eine andere Rolle (hier: instrumenteListe)
     benannten Liste. Gelesen über bereichListenUnterfeldHatRolle, nicht über bereichFeldHatRolle
     — die Namensräume (Bereichs-Feld-Id, Listenzeilen-Unterfeld-Id) sind verschiedene Räume,
     auch wenn sie sich heute nirgends überschneiden. */
  'instrumentTypUnterfeld', // string   — Unterfeld INNERHALB instrumenteListe, das den Typ hält
  /* Die Betriebs-Seite der Notfall-Sicht (18.12.2026): welche Listen eines Bereichs sie zeigt. Je Eintrag
     { titel: Textsatz-Schlüssel, feld: Listenfeld dieses Bereichs, label: Unterfelder der Beschriftung, wert: Unterfelder des Werts,
     rang: Reihenfolge über alle Bereiche }. Der Kern nennt keinen Bereich und kein Feld; die Vorlagen des Rezepts tragen die Rolle. */
  ...(_QUICK_VIEW.operationsRole ? [_QUICK_VIEW.operationsRole] : []),   // object[] — Abschnitte der Betriebs-Seite aus Listen dieses Bereichs
  ...(inhaltAusModul('card', 'objekt').role ? [inhaltAusModul('card', 'objekt').role] : []),   // { feld, schalter } — Feld der Kontakte und ihr Schalter „Was auf der Karte steht“; trägt die Notkarte
]);

/* Verworfenes wird BENANNT, nicht verschluckt — sonst sähe ein Modul mit einem Tippfehler
   im Merkmal aus wie eines, das die Eigenschaft nicht wollte. Rein und ohne UI. */
function bereichMerkmalePruefen(roh) {
  const raus = [], verworfen = [];
  for (const m of (Array.isArray(roh) ? roh : [])) {
    if (typeof m === 'string' && BEREICH_MERKMALE_ERLAUBT.includes(m)) raus.push(m);
    else verworfen.push(String(m));
  }
  return { merkmale: raus, verworfen };
}
function bereichRollenPruefen(roh) {
  const raus = {}, verworfen = [];
  if (roh && typeof roh === 'object' && !Array.isArray(roh)) {
    for (const k of Object.keys(roh)) {
      if (BEREICH_ROLLEN_ERLAUBT.includes(k)) raus[k] = roh[k];
      else verworfen.push(k);
    }
  }
  return { rollen: raus, verworfen };
}
/* Die Leseregel — EINE Stelle, an der gefragt wird, ob ein Bereich etwas kann.
   Defensiv: unbekannter Bereich, fehlendes Merkmal, kaputte Definition → false/null,
   wirft nie. Ein angedockter Bereich läuft durch dieselbe Prüfung wie ein eingebauter,
   darum steht die Prüfung HIER und nicht an den Aufrufstellen.

   KATALOG, NICHT ANZEIGE-INDEX (16.09.2026, Code-Review Schranke 2) — was ein Bereich KANN und
   welches Feld welche ROLLE trägt, ist eine Eigenschaft seiner Definition. Beide Funktionen
   fragten den Anzeige-Index; in Pro, wo die Bürger-Bereiche ruhen, antworteten sie an 17 Stellen
   anders als in Privat (gemessen: frisches Depot, alle Merkmale und Rollen der damals dreizehn Bereiche).
   Sichtbare Folgen: Instrument-Namen als Rohschlüssel („enduring-power-of-attorney"), virtuelle
   Instrument-Zeilen leer. Die Aufrufstellen brauchen die Antwort „nein, weil nicht sichtbar"
   nirgends — wer nach der Anzeige fragt, ruft `bereicheAlle()`. Hier genügte darum der Tausch
   an der EINEN Stelle, die die Leseregel ist; die 42 Aufrufer bleiben unberührt. */
function bereichKann(sektorId, merkmal) {
  try {
    const s = _sektorAusKatalog(sektorId);
    if (!s) return false;
    return bereichMerkmalePruefen(s.merkmale).merkmale.includes(merkmal);
  } catch (e) { return false; }
}
function bereichRolle(sektorId, rolle) {
  try {
    const s = _sektorAusKatalog(sektorId);   // Katalog, nicht Anzeige — Begründung an `bereichKann`
    if (!s) return null;
    const r = bereichRollenPruefen(s.rollen).rollen;
    return Object.prototype.hasOwnProperty.call(r, rolle) ? r[rolle] : null;
  } catch (e) { return null; }
}
/* „Ist DIESES Feld die Rolle X in DIESEM Bereich?" — die Form, die die meisten der 31
   Verzweigungen brauchen, weil sie Bereich UND Feld zugleich prüften. Trägt sowohl eine
   einzelne Feld-Id als auch eine Liste (ankerNameFelder). */
/* Der Bereich, der eine Rolle trägt — für Stellen, die den Bereich nicht von außen bekommen, sondern ihn über seine Rolle
   finden (so steht keine Bereichskennung als Literal im Kern). `null`, wenn kein Bereich des Katalogs die Rolle trägt.
   Gesucht wird in denselben Quellen wie `_sektorAusKatalog`: ein ruhender Bürger-Bereich in Pro steht nicht in SEKTOREN,
   trägt seine Rolle aber weiter (dieselbe Datei gibt in Privat und Pro dieselbe Antwort). */
function bereichMitRolle(rolle) {
  const ids = [];
  for (const s of (Array.isArray(SEKTOREN) ? SEKTOREN : [])) if (s && s.id) ids.push(s.id);
  for (const r of (Array.isArray(_BEREICHS_MODUL_REGISTRY) ? _BEREICHS_MODUL_REGISTRY : [])) if (r && r.id) ids.push(r.id);
  for (const id of Object.keys(_BEREICHE_NATIV_DEFINITIONEN)) ids.push(id);
  for (const id of ids) if (bereichRolle(id, rolle) != null) return id;
  return null;
}
function bereichFeldHatRolle(sektorId, feldId, rolle) {
  const r = bereichRolle(sektorId, rolle);
  if (r == null) return false;
  return Array.isArray(r) ? r.includes(feldId) : r === feldId;
}
/* U2-ADR-269 — die LISTENZEILEN-FORM: "Ist DIESES Unterfeld die Rolle X in DIESEM Bereich?",
   für Rollen, die nicht auf ein Feld des Bereichs zeigen, sondern auf ein Unterfeld innerhalb
   der Zeilen einer bereits benannten Liste (z. B. instrumentTypUnterfeld → 'typ' in
   instrumenteListe → 'provisionInstruments'). Bewusst eine eigene Funktion statt Wieder-
   verwendung von bereichFeldHatRolle: Bereichs-Feld-Ids und Listenzeilen-Unterfeld-Ids sind
   verschiedene Namensräume, auch wenn sie sich heute nirgends überschneiden. */
function bereichListenUnterfeldHatRolle(sektorId, unterfeldId, rolle) {
  const r = bereichRolle(sektorId, rolle);
  if (r == null) return false;
  return Array.isArray(r) ? r.includes(unterfeldId) : r === unterfeldId;
}

/* ════════════════════════════════════════════════════════════════════════════
   DAS FÜNFTE REGISTER — ein Bündel bringt EIGENE BEREICHE mit (A389, Zug 2)
   ────────────────────────────────────────────────────────────────────────────
   WAS AM 17./18.08. SCHON GEBAUT WURDE, und warum hier trotzdem etwas fehlt:
   die Bereichsliste hat EINE Quelle und den Schlüsselraum ID (U2-ADR-143), die
   Migrationsstufe 63→64 rettet unbekannte Bereichsschlüssel samt Definitionen
   nach `bereicheVerwaist`/`feldDefinitionenVerwaist` (U2-ADR-144), und was ein
   Bereich KANN, steht als Eigenschaft an ihm statt als Name im Code
   (`bereichKann`/`bereichRolle`, oben).

   ALLE DREI SETZEN EINEN BEREICH VORAUS, DEN ES NICHT GEBEN KANN. Der
   Einlassweg (`EINLASS_REGISTER`, U2-ADR-145) führte vier Register — Textsatz,
   Rechtsraum, Institutions-Arten, Format-Kanäle. **Kein Register für Bereiche.**
   Ein berufliches Bündel konnte Beschriftungen, Rechtsräume, Arten und Formate
   mitbringen, aber nicht den einen Gegenstand, um den es geht: seine eigenen
   Bereiche. Der Rettungsslot bewachte einen Fall, der nie eintreten konnte.

   DIE SCHICHT, NICHT IHR ERSTER INHALT. Ein angedockter Bereich bringt KEINE
   Sektionen und keine Felder mit. Seine Felder kommen auf demselben Weg wie
   alle angedockten Felder — `data.feldDefinitionen[]` mit `sektorId` (der
   Fremdschlüssel, den A293 bewacht). Zwei Wege für Felder wären zwei Stellen,
   an denen die Sensibel-Prüfung verschieden ausfallen kann.

   DIE DREIZEHN EINGEBAUTEN SIND RESERVIERT — dieselbe Regel wie `'de'` beim
   Textsatz, `'DE'` beim Rechtsraum und den zwölf Institutions-Arten: ein Modul
   ERGÄNZT, es ersetzt nicht. Ein Bündel, das `gesundheit` neu definieren dürfte,
   könnte einem Bestandsdepot seine Bedeutung unter den Werten wegziehen.
   ════════════════════════════════════════════════════════════════════════════
   U2-ADR-253 (Paket 3, Commit A): nicht mehr `SEKTOREN.map(s => s.id)` — Paket 3
   verschiebt die dreizehn nativen Sektoren ins Modul `buergerdepot`, `SEKTOREN`
   selbst leert sich dabei. Die Liste hier bliebe sonst leer und die Sperre
   wirkungslos, genau in dem Moment, in dem sie am wichtigsten ist. Seit 23.12.2026
   kommt sie aus dem gebackenen Bereichs-Katalog, der in jedem Produkt gleich ist, s.
   tests/paket3-commitA-entkopplung.test.js.

   BEREICH_IDS_EINGEBAUT SELBST STEHT SEIT DEM 08.09.2026 WEITER OBEN (vor
   _textsatzAbWerkRegistrySeed(), s. Kommentar dort) — Befund "Pro-Achse
   englisch": ein gebackenes Sprachmodul mit einer `<bereichId>.label`-Kennung
   lässt den Boot-Seed `_istBereichLabelKennung` aufrufen, und der griff hier
   auf eine `const`, die an dieser Stelle im Quelltext noch nicht ausgewertet
   war — ReferenceError bei jedem Depot, das eine solche Kennung bäckt. Reiner
   Ortswechsel zweier literaler, seiteneffektfreier Konstanten, keine
   Verhaltensänderung für jeden bestehenden Aufrufer. */
// Angedockte Bereiche, in Registrierungs-Reihenfolge. Gelesen wird NUR hieraus, nie direkt
// aus `data` (Muster wie `_INSTITUTION_ART_MODUL_REGISTRY`).
let _BEREICHS_MODUL_REGISTRY = [];
