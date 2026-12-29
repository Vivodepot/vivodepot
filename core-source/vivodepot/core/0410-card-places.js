// Ohne Module: kein Name fürs Banner, keine Ziele für Personen und Instrumente (nachgezogen wird dann nichts).
const _CARD_PLACES = CARD_COMPLETE ? _CARD_MODULES.places : Object.freeze({ empfaengerName: [], angehoerigenName: [], menschen: null, instrumente: null });

/* VORSORGE UND DOKUMENTE AUS MODULEN (22.12.2026, Entscheidung 19.12.2026). Welche Instrumente es gibt, wie ihr Dokument aussieht und wo
   die Angaben wohnen, steht in vier Inhalts-Modulen; der Wortlaut der Dokumente in den Dokument-Modulen (`texte`). Der Kern behält den Ablauf.
     vorsorge-dokumente  die Instrumente des Regals, in ihrer Reihenfolge, mit der Beschreibung ihres Dokuments (VORSORGE_MODULE)
     vorsorge-ablauf     Bereich und Liste, je Motor das Dokument-Modul und der Instrument-Typ, Bankvollmacht, Organspende, Notvertretung,
                         Assistenten
     vorsorge-regeln     was ein Rechtsraum festlegt: Einzigartigkeit, Auswahlform, Vollmachten der Vertretung, Feststellungen
     vorsorge-texte      Beschriftungen und Sätze, die kein Sprachmodul trägt
   Der Ort kommt aus dem Modul des Produktbaus und nicht über die Rolle `instrumenteListe`: eine Rolle kann auch ein Bereich tragen, der
   erst mit einem Depot ins Haus kommt, und der soll nicht bestimmen, woraus Dokumente gelesen werden.
   Fehlt ein Modul, baut der Produktbau nicht. Im Gerüst ohne Modul gibt es keinen Ort: Leser finden nichts, Schreiber schreiben nichts,
   das Depot bleibt, wie es ist; ein Dokument-Datensatz wird mit `modul-unbekannt` abgewiesen.
   Probe: tests/kern-leeren-vorsorge-module.test.js. */
// _VORSORGE_ABLAUF and _VORSORGE_ORTE stand further up, next to inhaltAusModul: the index of the areas reads them.
const _VORSORGE_DOKUMENTE = _tiefEingefroren(inhaltAusModul('vorsorge-dokumente', 'liste'));
const _VORSORGE_REGELN = _tiefEingefroren(inhaltAusModul('vorsorge-regeln', 'objekt'));
const _VORSORGE_TEXTE = _tiefEingefroren(inhaltAusModul('vorsorge-texte', 'objekt'));
/* Which fields of a representation the kernel reads is named by the module `representation-rules` (23.12.2026): `document` the persons and the
   end date of a document, `overview` the field shown per kind of dependant, `proof` the stored reference and its text. A gap names nobody. */
const REPRESENTATION_RULES = _tiefEingefroren(inhaltAusModul('representation-rules', 'objekt'));
function _representedBy(row) {
  const persons = row && row[(REPRESENTATION_RULES.document || {}).persons];
  return Array.isArray(persons) ? persons : [];
}
// Die Vertretung kraft Gesetzes durch den Ehegatten: ein Eintrag des Rechtsraum-Katalogs ohne eigenes Dokument.
const _VORSORGE_NOTVERTRETUNG = (_VORSORGE_ABLAUF.notvertretung || {}).typ || '';
// Die Angaben zu einem Dokument-Motor (pv, ki, vm, bv): Dokument-Modul, Instrument-Typ, Wurzel seiner Schritte im Textsatz.
function _vorsorgeMotor(motor) { return _eigenerWert(_VORSORGE_ABLAUF.motoren || {}, motor) || {}; }
/* WHICH ENGINE IS MEANT (24.12.2026). The kernel names no engine, no assistant and no row filter: it asks for a feature the module states.
     source, opening   where the engine reads and how its document opens (see _engineRow)
     represents        the document names persons who decide for the person; its value is the row filter that says which rows count
     condition         the name under which a situation asks whether this document has answers
     decisionsSection  the section of the area that lists the answers of an engine reading the area
     button            text and place of its button: `section`, `row`, or below the area
     assistenten.<id>.typ   the kind of document an assistant fills; the engine of the same kind is its engine
   No engine with the feature, or two of them: none is meant, and nothing is shown or released. */
const _ENGINE_NAMES = Object.freeze(Object.keys(_VORSORGE_ABLAUF.motoren || {}));
function _engineWhere(feature, value) {
  const hits = _ENGINE_NAMES.filter((n) => { const w = _eigenerWert(_vorsorgeMotor(n), feature); return value === undefined ? !!w : w === value; });
  return hits.length === 1 ? hits[0] : null;
}
function _engineOfAssistant(id) {
  const typ = (_eigenerWert(_VORSORGE_ABLAUF.assistenten || {}, id) || {}).typ;
  return typ ? _engineWhere('typ', typ) : null;
}
// The document that names a representative. It counts only when its row filter names this kind too; otherwise a power of attorney for the bank could pass.
function _representation() {
  const def = _vorsorgeMotor(_engineWhere('represents')), filter = _eigenerWert(LIST_ROW_FILTERS, def.represents) || {};
  return (def.typ && Array.isArray(filter.instrument) && filter.instrument.includes(def.typ)) ? def : {};
}
function _decidesOnTreatment(row) { return _rowFilterPasses(_representation().represents, row); }
/* RESERVED NAMES (24.12.2026, U2-ADR-253 addendum). A module from outside never takes over a name the product owns: every situation and assistant of
   the modules loaded ab Werk, and the names the module `reserved-names` adds (what other products deliver or an earlier version did).
   Nothing here is read from a depot. Without that module every name counts as taken. */
const _RESERVED_NAMES = _tiefEingefroren(inhaltAusModul('reserved-names', 'objekt'));
function _reservedNames(kind, sources, more) {
  const added = _eigenerWert(_RESERVED_NAMES, kind);
  if (!Array.isArray(added) || !added.length) return Object.freeze([]);
  const loaded = (Array.isArray(sources) ? sources : []).flatMap((m) => Object.keys((m && m[kind]) || {}));
  return Object.freeze([...new Set(added.concat(loaded, more || []))]);
}
function _nameReserved(names, id) { return !names.length || names.indexOf(id) >= 0; }
// Die Zeilen der Instrument-Liste; `sektoren` ohne Angabe: das offene Depot.
function _vorsorgeZeilen(sektoren) {
  const alle = sektoren || (data && data.sektoren) || {};
  const zeilen = (alle[_VORSORGE_ORTE.bereich] || {})[_VORSORGE_ORTE.liste];
  return Array.isArray(zeilen) ? zeilen : [];
}
/* The subfield that says which instrument a row is, over the role `instrumentTypUnterfeld` of the area (U2-ADR-269, U2-ADR-279). The stored key is the
   id that the module gives it. Without the role no row has a kind, and none can be written; the build refuses such a recipe.
   Test: one that is not public. */
function instrumentTypeField() { return bereichRolle(_VORSORGE_ORTE.bereich, 'instrumentTypUnterfeld') || ''; }
function instrumentTypeOf(row) { const f = instrumentTypeField(); return f && row ? row[f] : undefined; }
/* Without the role the kind of a row is unknown, and an address of protection cannot name it. `*` would then miss what the person decided for one kind.
   So the stricter side holds: no release is written or read, a withdrawal for any kind holds for every row, and a sensitive subfield stays back.
   If the module does not name the list either, this holds for every list. */
function instrumentKindUnknown(listId) { return !instrumentTypeField() && (!_VORSORGE_ORTE.liste || listId === _VORSORGE_ORTE.liste); }
function _withdrawnForAnyKind(areaId, listId, subfieldId, source) {
  const own = _eigenerWert(((source || data) || {}).sensibelFelder || {}, areaId) || {};
  return Object.keys(own).some((k) => { const s = own[k] ? _listenSelektorZerlegen(k) : null; return !!s && s.listeId === listId && s.unterfeldId === subfieldId; });
}
function newInstrumentRow(type, rest) {
  const f = instrumentTypeField();
  if (!f) throw _kennungsFehler('instrument-type-role-missing', '', type);
  return Object.assign({ [f]: type }, rest);
}
/* WO DER KERN DIE ANGABEN ZUR PERSON FINDET (22.12.2026, Entscheidung 19.12.2026). Das Inhalts-Modul `bereich-ablauf` nennt Bereiche und
   Felder; der Kern behält den Ablauf:
     orte         Bereich der Person mit Vorname, Nachname, Geburtsdatum und den bisherigen Anschriftzeilen; Bereich der Menschen mit Kindern und Partner;
                  Bereich der Messwerte
     cluster      welcher Bereich in welcher Gruppe der Navigation steht
     geburt       die drei Felder des Geburts-Assistenten, die Vorgabe der Beziehung, sein Kennzeichen im Stempel
     feldWarnung  die Felder, vor denen eine Warnung steht, mit dem Schlüssel ihres Textes
   Die Orte kommen aus dem Modul des Produktbaus, nicht über eine Rolle: geschrieben wird nur, wohin das Produkt es legt. Ohne Modul gibt es
   keinen Ort, und das Depot bleibt, wie es ist. Probe: tests/kern-leeren-bereich-ablauf.test.js. */
const _BEREICH_ORTE = _BEREICH_ABLAUF.orte || Object.freeze({});
/* Roles that a module fills with its own ids, never the core (24.12.2026). A missing one leaves its place empty: nothing is suggested,
   preselected or marked. The build stops for a product without them. Tests: tests/occasion-and-help-roles-from-module.test.js.
     occasions   start: suggested in a new depot, in this order · neverSuggested · sensitivePreselected: sensitive fields of the purpose are ticked
     events      what the event axis calls a changed marital status, a death, and the events of an attached person field without its own declaration
     lifeSituationByCivilStatus   value of the field → life situation to suggest
     helpTopics  the topics about the password and about saving */
const _OCCASIONS = _BEREICH_ABLAUF.occasions || Object.freeze({});
const _EVENT_ROLES = _BEREICH_ABLAUF.events || Object.freeze({});
const _HELP_TOPICS = _BEREICH_ABLAUF.helpTopics || Object.freeze({});
// Die Angaben eines Bereichs (`ort`: 'person' oder 'menschen') im offenen oder im genannten Depot; ohne Ort oder ohne Angaben leer.
function _bereichOrtDaten(ort, depot) { const d = depot === undefined ? data : depot; return (d && d.sektoren && d.sektoren[_BEREICH_ORTE[ort]]) || {}; }
function _personDaten(depot) { return _bereichOrtDaten('person', depot); }
/* The fields of the person by what they mean (section `personFields` of the same module): `first` and `last` name, `second` surname, `lastFirst`
   (the person wants the family name first), `bornAs`, `born`, `bornYear`, `bornIn`, `sex`, `citizenship`, `civilStatus`, `reachPhone`, `reachMail`
   and the places of the civil status records. The stored keys are the field ids of the product; the core only knows the meaning.
   Test: tests/person-fields-from-module.test.js. */
const PERSON_FIELDS = _BEREICH_ABLAUF.personFields || Object.freeze({});
function personField(meaning) { return _eigenerWert(PERSON_FIELDS, meaning); }
function personValue(source, meaning) { const id = personField(meaning); return id && source ? source[id] : undefined; }
/* The same for the entries of data.menschen[] (section `personEntries`) and for the parts of an address, which the person and the entries name
   alike (section `addressFields`: `street`, `number`, `postcode`, `town`). `personEntries.fields` names the fields by meaning,
   `personEntries.registerNames` says how a stored field is called in the field register and in the block `personen` of a record. */
const PERSON_ENTRIES = _BEREICH_ABLAUF.personEntries || Object.freeze({});
function entryField(meaning) { return _eigenerWert(PERSON_ENTRIES.fields || {}, meaning); }
function entryValue(entry, meaning) { const id = entryField(meaning); return id && entry ? entry[id] : undefined; }
function recordPersonValue(entry, meaning) { const name = _eigenerWert(PERSON_ENTRIES.registerNames || {}, entryField(meaning)); return name && entry ? entry[name] : undefined; }
const ADDRESS_FIELDS = _BEREICH_ABLAUF.addressFields || Object.freeze({});
/* The field of an entry that carries a mark (`mark` in personEntries.formFields): `withhold` (the person stays out of what is handed on) and
   `deceased`. A module without the mark `withhold` gives nobody away: then every entry counts as withheld. The build stops before that. */
function recordMarkField(mark) { const f = (PERSON_ENTRIES.formFields || []).find((x) => x.mark === mark); return f ? f.id : undefined; }
function personWithheld(entry) { const id = recordMarkField('withhold'); return !id || !!(entry && entry[id]); }
// Die Kinder-Liste und der Verweis auf die Partnerin oder den Partner.
function _bereichOrtKinder() { const l = _bereichOrtDaten('menschen')[_BEREICH_ORTE.kinder]; return Array.isArray(l) ? l : []; }
function _bereichOrtPartnerId() {
  const p = _BEREICH_ORTE.menschen ? feldRohwert(_BEREICH_ORTE.menschen, _BEREICH_ORTE.partner) : null;
  return (p && typeof p === 'object') ? p.ref : null;
}
function _vorsorgePerson() { return (data && data.sektoren && data.sektoren[_VORSORGE_ORTE.person]) || {}; }

// Cross-Sektor-Sichtbarkeit (Produktiv-ADR-075 verallgemeinert): deklarative Liste.
// Eintragsform: { quelle: '<sektorId>', feld: '<feldId>', ziel: '<sektorId>' }. Daten leben
// am Original-Ort (quelle); im ziel-Sektor wird das Feld als reine Lese-Sicht mit angezeigt.
// Befüllt EINMAL beim Skript-Laden aus dem Inhalts-Modul `lese-sichten` (crossSektorAnmelden je Eintrag) —
// kein Sektor-Re-Build-Hook ruft sie erneut auf (Etappe 2e richtiggestellt, war hier bislang
// falsch benannt). Die Liste selbst ist veränderlich, jeder Eintrag wird beim Anmelden
// eingefroren (append-only, unveränderlich).
const CROSS_SEKTOR_FELDER = [];

// Cross-Sektor-Anmeldung — einzige Schreibsicht auf CROSS_SEKTOR_FELDER. Jeder Eintrag wird
// vor dem Anhängen gefroren (Konsistenz mit Urheberschafts-Stempel). Duplikate (gleicher
// quelle+feld+ziel) werden NICHT erneut aufgenommen — idempotent.
function crossSektorAnmelden(eintrag) {
  if (!eintrag || typeof eintrag !== 'object') throw _kennungsFehler('cross-sektor-angabe-fehlt', '', 'eintrag');
  const { quelle, feld, ziel } = eintrag;
  if (typeof quelle !== 'string' || !quelle) throw _kennungsFehler('cross-sektor-angabe-fehlt', '', 'quelle');
  if (typeof feld   !== 'string' || !feld)   throw _kennungsFehler('cross-sektor-angabe-fehlt', '', 'feld');
  if (typeof ziel   !== 'string' || !ziel)   throw _kennungsFehler('cross-sektor-angabe-fehlt', '', 'ziel');
  for (const e of CROSS_SEKTOR_FELDER) {
    if (e.quelle === quelle && e.feld === feld && e.ziel === ziel) return e;   // idempotent
  }
  const frozen = Object.freeze({ quelle, feld, ziel });
  CROSS_SEKTOR_FELDER.push(frozen);
  return frozen;
}

// Cross-Sektor-Sichtbarkeit (Spec 30.05.): Felder leben in einem Heimat-Sektor und werden in weiteren Sektoren als Lese-Sicht mit
// angezeigt. Welche das sind, sagt das Inhalts-Modul `lese-sichten`; der Kern nennt kein Feld.
for (const eintrag of inhaltAusModul('lese-sichten', 'liste')) crossSektorAnmelden(eintrag);

/* ── Anlässe-Katalog (4.7) — neun primäre Anlässe in drei Klassen + Demo ── */
/* ── Situationsblätter (U2-ADR-012) ─────────────────────────────────────────
   Situationen sind dieselben acht Anlässe wie auf der Website — eine Wahrheit.
   Eine Situation BÜNDELT Felder über die Bereiche und trägt eigene Felder. Die
   Sektor-Felder werden zur LAUFZEIT gezogen (keine Kopie); eigene Felder leben in
   data.situationen[id] mit Urheberschaft/Code-Slots im Namespace 'sit:<id>'.

   Form einer Situation:
   {
     id:    'geburt',
     titel: 'Bei der Geburt eines Kindes',
     icon:  'baby',
     modus: 'eigen',           // 'eigen' (Eigener-Modus) | 'akut' (Angehörigen-Modus, Schritt 3)
     einfuehrung: '…',         // optionale Bürger-Stimme
     bloecke: [
       { titel: 'Aus Ihren Bereichen', eintraege: [
           { quelle: 'identity', feld: 'vorname' },           // sektor-gezogen: Lese-Sicht + Click-Through
       ]},
       { titel: 'Für diese Situation', eintraege: [
           { feld: { id: 'geburt_klinik', label: 'Geburtsklinik', typ: 'text' } },  // eigenes Feld (editierbar, Auto-Save)
           { feld: { id: 'geburt_geheim', label: '…', typ: 'text', sensibel: true } }, // sensibel: Bildschirm ja, Druck/Akut nein
       ]},
     ],
   }

   Die acht Situationen kommen je in EINEM Commit nach diesem Maschinen-Schritt
   („Einfach so" erst nach kurzem Vorschlag). Bis dahin ist die Registry leer; die
   Maschine ist über synthetische Definitionen (renderSituation(def)) prüfbar. */
let SITUATIONEN = Object.freeze(_textsatzAufSituationenAnwenden([]));
// U2-ADR-246: `let` statt `const` — angedockte Situationen (`_situationIndexNeuBauen()`) bauen
// diesen Index neu, wörtlicher Spiegel von `SEKTOR_BY_ID`.
let SITUATION_BY_ID = Object.freeze(Object.fromEntries(SITUATIONEN.map(s => [s.id, s])));
// Steht erst HIER, nicht neben den übrigen U2-ADR-246-Funktionen weiter oben — `SITUATIONEN`
// existiert an dieser Stelle im Skript, dort noch nicht (s. Kommentar dort).
// U2-ADR-253 (Paket 3, Commit A): nicht mehr `SITUATIONEN.map(s => s.id)`, aus demselben
// Grund wie bei `BEREICH_IDS_EINGEBAUT` (s. Kommentar dort). Since 24.12.2026 from the modules ab Werk (_reservedNames).
const SITUATION_IDS_EINGEBAUT = _reservedNames('situationen', AB_WERK_SITUATIONEN_QUELLEN);

/* ══════════════════════════════════════════════════════════════════════════════
   LEBENSLAGEN-KATALOG — die Zuordnung Baustein → Feld, als Kerndaten
   ──────────────────────────────────────────────────────────────────────────────
   HIERHER GEZOGEN AM 29.07.2026 (A58/T5, Produktentscheidung). Bis dahin lag
   diese Zuordnung als eigene Datei in der Prüfschicht (`tools/`) —
   während das Produkt sie nicht kannte. Mit dem generischen Ausfüller liest sie
   der Kern, und damit gehört sie in den Kern.

   EINE QUELLE, KEINE ZWEITE FASSUNG. Die alte Datei ist ersatzlos entfallen,
   auch nicht als dünner Re-Export: eine Datei, die „nur noch die Prüfgrundlage"
   trägt, ist die Doppelung unter anderem Namen. Zwei Kopien, die dasselbe wissen
   müssen, sind die Bauart, aus der A49 kam — dort kannte ein Leser vier
   Wizard-Zielformen und der andere eine, und beide waren grün.

   Die sechs Leser (drei Prüfungen, drei Werkzeuge) ziehen den Katalog seither
   über denselben Weg, auf dem sie `SEKTOREN` lesen.

   ── WAS GEMESSEN IST UND WAS NICHT ────────────────────────────────────────
   Welche Felder es gibt und welche leer sind, ist Werkzeugausgabe. **Die
   Zuordnung eines Feldes zu einer Lebenslage ist ein Fachurteil** — das
   Datenmodell kennt keine Lebenslagen, und aus dem Quelltext ist sie nicht
   abzuleiten. Sie steht hier, damit sie prüfbar ist, nicht weil sie belegt wäre.
   Wer sie ändert, ändert eine Meinung, keine Messung.

   ── DREI SORTEN ───────────────────────────────────────────────────────────
     zustand dauerhaft, solange die Lage besteht — braucht kein Datum
     ereignis einmalig, danach altern die Angaben — braucht ein Datum
     ausstattung was jemand an Zugängen und Beziehungen HAT

   Ausstattung ist keine dritte Spalte neben den beiden, sondern eine ANDERE
   ACHSE: Sie überlappt mit Zuständen, statt sie zu teilen. Wer zur Miete wohnt
   (Zustand), hat einen Vermieter (Ausstattung). Darum darf ein Feld hier in
   MEHREREN Bausteinen stehen; die Werkzeuge vereinigen, sie summieren nicht.

   ── GRANULARITÄT ──────────────────────────────────────────────────────────
   Felder stehen als `sektor.feld`. Listenfelder (`typ: liste`) dürfen genannt
   werden; Unterfelder einer Liste stehen NICHT einzeln — sie sind über ihre
   Liste erfasst. Der Ausfüller löst sie über `feldDefFuer` auf: zehn Listen mit
   78 Unterfeldern, die größte `vorsorge_instrumente` mit 36 ⟦M⟧.

   ── VOLLSTÄNDIGKEIT ───────────────────────────────────────────────────────
   Der Katalog ist NICHT vollständig und behauptet es nicht. `tests/lebenslagen-
   katalog.test.js` hält beide Richtungen: jedes zugeordnete Feld gibt es im
   Modell, und jedes LEERE Feld steht in mindestens einem Baustein.
   ══════════════════════════════════════════════════════════════════════════════ */

/* S9-Gerüst-Schnitt (22.09.2026, Zielkonflikt-Fund Paragraphen-Schnitt/Gerüst-Wächter, s. Bericht): der Lebenslagen-Katalog
   (29 Lagen) trug seit T5 Bürgertext direkt im Kern und wuchs beim Paragraphen-Schnitt über den satz-Deckel. Quelle jetzt
   tools/lebenslagen-katalog-modul.json (modulTyp 'lebenslagen', EIN Objekt wie BEREICHE_NATIV_KATALOG, kein Listen-Typ —
   ein gemeinsamer Katalog, keine mehreren nebeneinander bestehenden Quellen), byte-gleich in allen vier Produkten
   (S7-Vorbild). LEBENSLAGEN_KATALOG ist die rohe Region (nativer Wert null, Kern liest `.bausteine`, dieselbe
   Bauart wie `_BEREICHE_NATIV_DEFINITIONEN`); BAUSTEINE bleibt der Name, den alle sieben bestehenden Lesestellen
   (BAUSTEIN_BY_ID direkt darunter und die Funktionsrümpfe, die beide lesen) weiter verwenden — nur EINE Ableitungszeile
   entkoppelt sie vom rohen Marker, keine der sieben Stellen selbst ändert sich. */
/* LEBENSLAGEN_KATALOG:BEGIN */
const LEBENSLAGEN_KATALOG = null;
/* LEBENSLAGEN_KATALOG:END */
/* LEBENSLAGEN-EN-DEUTSCH-LECK (26.09.2026): der Katalog ist deutsch, und jede Lesestelle las `name`, `unterlagen` und
   `hinweise` roh — die englische Ausgabe zeigte alle Lebenslagen deutsch. Jetzt tragen die Einträge diese drei Felder als
   Getter, die über den Sprachsatz lesen (Kennungen `lebenslage:<id>.label`, `.unterlagen`, `.hinweis.<n>`); fehlt eine
   Kennung, bleibt der Katalogtext der Rückfall, wie bei _bereichLabelText. So übersetzt JEDE Lesestelle, auch eine künftige:
   am rohen Katalog vorbei liest nur noch diese Zeile (tests/lebenslagen-sprachsatz.test.js hält das fest). */
function _lebenslageText(id, feld, rueckfall) {
  let t = null;
  try { t = textLesen('lebenslage:' + id + '.' + feld); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : rueckfall;
}
const BAUSTEINE = Object.freeze(((LEBENSLAGEN_KATALOG && LEBENSLAGEN_KATALOG.bausteine) || []).map((roh) => Object.freeze(
  Object.defineProperties({ ...roh }, {
    name: { enumerable: true, get() { return _lebenslageText(roh.id, 'label', roh.name); } },
    unterlagen: { enumerable: true, get() { return roh.unterlagen ? _lebenslageText(roh.id, 'unterlagen', roh.unterlagen) : roh.unterlagen; } },
    hinweise: { enumerable: true, get() { return roh.hinweise ? Object.freeze(roh.hinweise.map((h, i) => _lebenslageText(roh.id, 'hinweis.' + i, h))) : roh.hinweise; } },
  }))));
/* Nachschlag nach id — dieselbe Bauart wie `SITUATION_BY_ID` eine Ebene höher (A58).
   Der generische Ausführer liest den Katalog über DIESEN Weg; eine zweite Liste neben
   `BAUSTEINE` wäre genau das, was T5 gerade beseitigt hat. */
const BAUSTEIN_BY_ID = Object.freeze(Object.fromEntries(BAUSTEINE.map(b => [b.id, b])));


/* ANGEHÖRIGEN-BLÄTTER — KEIN GERÜST-INHALT MEHR (19.09.2026, ANG1). Die fünf Blätter (Krankenhaus,
   Pflegeheim-Aufnahme, Beerdigung und Nachlass, Behörden und Nachlass, Meine Menschen) waren bis hierher
   die Konstante `_ANG_SITUATIONEN` mit ihren Titeln unter `angSituation:*` im Textsatz. Sie sind ein
   TEMPLATE: tools/angehoerigen-vorlagen/*.json, ab Werk eingebacken (`AB_WERK_ANGEHOERIGEN_QUELLEN`),
   von der Datei mitgebracht (`abWerkMitschrift.angehoerigen`, `data.angehoerigenVorlagenModule`).
   Der Kern hält nur den MECHANISMUS: `_angSituationen()`/`_angSituationById()` weiter oben. Der Feldbestand
   von damals steht als eingefrorene Grundlinie in einer Fixture, die nicht im öffentlichen Repository liegt. */

// EINE Naht für alle Verbraucher der Angehörigen-Blätter (Cache, Empfängerkreise, Blatt-Vorschlag,
// Anlass-Export, Kennungsumbau). Quelle: die Angehörigen-Vorlagen-Registry (ab-Werk-Vorlage des Produkts plus
// die von der Datei mitgebrachten).
function _angSituationen() { return angehoerigenSituationenAlle(); }
/* Anzeigeregeln (U2-ADR-496 Nr. 4): für Listen, die Blätter nebeneinander zeigen, nach Anlass (Titel des Blatts) und Herausgeber
   (herkunft) geordnet; „ab Werk zuerst“ gilt nur in der Registry (Ersetzungsregel bei gleicher id), nicht in der Anzeige. */
/* Anzeigeregeln (U2-ADR-496 Nr. 4, offene Ablehnungsgründe): der Grund des Kerns steht mit seiner Art; unter beiden findet man
   die Regel und ihren Satz in jeder Sprache in den veröffentlichten Prüfregeln (docs/pruefregeln/pruefregeln.json; die Regel der
   Art geht vor der allgemeinen). */
/* Der Satz zu einem Grund der Signatur- und Zertifikatsprüfung. Die Prüfung liefert Kennungen, hinter dem ersten Doppelpunkt steht ein Wert
   oder der Grund darunter; der Satz steht im Sprachmodul (strings:pruefGrund_<kennung>.text). Ein Grund ohne eigenen Satz bleibt stehen. */
function pruefGrundText(grund) {
  const g = String(grund == null ? '' : grund), i = g.indexOf(':');
  const art = i < 0 ? g : g.slice(0, i), wert = i < 0 ? '' : g.slice(i + 1), j = wert.indexOf(':');
  const satz = _eigenerWert(STRINGS, 'pruefGrund_' + art.replace(/-/g, '_'));
  if (typeof satz !== 'string' || !satz) return g;
  const teile = { wert, kopf: j < 0 ? wert : wert.slice(0, j), schluessel: j < 0 ? '' : wert.slice(j + 1) };
  return satz.replace(/\{(wert|kopf|schluessel|grund)\}/g, (_, n) => (n === 'grund' ? pruefGrundText(wert) : teile[n]));
}
function ablehnungsgrundSatz(art, grund) {
  return String(STRINGS.ablehnungsgrundZusatz).replace('{grund}', String(grund || 'ungueltig')).replace('{art}', String(art || ''));
}
function _angVorlagenNichtUebernommenHTML() {
  const liste = ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN.filter((v) => v && v.grund && (v.herkunft || v.id));
  if (!liste.length) return '';
  const zeile = (v) => '<li>' + escapeHTML(String(STRINGS.angVorlageNichtUebernommenZeile).replace('{name}', String(v.herkunft || v.id)))
    + ' <span class="modul-ausgefallen">· ' + escapeHTML(ablehnungsgrundSatz('angehoerigenVorlage', v.grund)) + '</span></li>';
  return '<ul class="einst-modulliste" id="einst-ang-nicht-uebernommen">' + liste.map(zeile).join('') + '</ul>';
}
function _angSituationenFuerAnzeige() { return vorlagenAnzeigeOrdnen(angehoerigenSituationenAlle(), (s) => s && s.titel, (s) => s && s.herkunft); }
function _angSituationById(id) {
  const alle = angehoerigenSituationenAlle();
  for (const s of alle) if (s.id === id) return s;
  return undefined;
}
