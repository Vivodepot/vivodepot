
// Szenario-Brief-Anbindung (U2-ADR-012) — analog CROSS_SEKTOR_FELDER, nur ist das ZIEL eine
// Situation. Ein Sektor-Feld (z. B. ein Szenario-Brief aus Persönliches) wird als Muster in einer
// Situation mit angezeigt. Form: { quelle: '<sektorId>', feld: '<feldId>', ziel: '<situationId>' }.
const SITUATION_FELD_EXPORT = [];

function situationFeldExportAnmelden(eintrag) {
  if (!eintrag || typeof eintrag !== 'object') throw _kennungsFehler('situation-feld-export-angabe-fehlt', '', 'eintrag');
  const { quelle, feld, ziel } = eintrag;
  if (typeof quelle !== 'string' || !quelle) throw _kennungsFehler('situation-feld-export-angabe-fehlt', '', 'quelle');
  if (typeof feld   !== 'string' || !feld)   throw _kennungsFehler('situation-feld-export-angabe-fehlt', '', 'feld');
  if (typeof ziel   !== 'string' || !ziel)   throw _kennungsFehler('situation-feld-export-angabe-fehlt', '', 'ziel');
  for (const e of SITUATION_FELD_EXPORT) {
    if (e.quelle === quelle && e.feld === feld && e.ziel === ziel) return e;   // idempotent
  }
  const frozen = Object.freeze({ quelle, feld, ziel });
  SITUATION_FELD_EXPORT.push(frozen);
  return frozen;
}

/* SIT2b (19.09.2026): die Anlass-Kachel einer Situation steht in der Situation (Template), nicht hier. Ein Eintrag
   `anlass: { klasse, icon, ziel, versteckt?, position }` macht aus der Situation eine Kachel mit derselben ID; `position`
   ist der Platz in der fertigen Liste (die Reihenfolge der Kacheln ist sichtbar). Der Kern hält nur den Mechanismus und
   die Kacheln, die zu keiner Situation gehören. Nur eine Situation aus dem Ab-Werk-Bündel trägt `anlass` — ein Modul
   der Datei meldet Kacheln über kernAPI.registriereAnlass. Ein ungültiger Eintrag ergibt keine Kachel. */
function _anlassAusSituation(si) {
  const a = si && si.anlass;
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  const z = a.ziel;
  if (!Number.isInteger(a.klasse) || a.klasse < 0 || a.klasse > 3 || typeof a.icon !== 'string' || !a.icon) return null;
  if (!z || typeof z !== 'object' || Array.isArray(z) || !Object.keys(z).length) return null;
  if (_nichtReineTextStellen(a, '').length) return null;
  const kachel = { id: si.id, klasse: a.klasse, icon: a.icon, ziel: JSON.parse(JSON.stringify(z)) };
  if (a.versteckt === true) kachel.versteckt = true;
  _TEXTSATZ_FUELLEN(kachel, 'anlass:' + si.id, true);
  // Ohne eigene Kennung trägt die Kachel den Titel ihrer Situation (Befund PRO-ANLASS-OHNE-BESCHRIFTUNG, 05.10.2026): die Situation
  // bringt ihren Titel in der Sprache des Produkts schon mit, eine zweite Kennung dafür wäre derselbe Text an zweiter Stelle.
  if (typeof kachel.label !== 'string' || !kachel.label) kachel.label = (typeof si.titel === 'string' && si.titel) ? si.titel : si.id;
  return kachel;
}
function anlaesseAlle() {
  const liste = ANLAESSE.slice();
  const ausSituationen = situationenAlle().map((s) => ({ s, k: _anlassAusSituation(s) })).filter((x) => x.k)
    .sort((x, y) => (Number.isInteger(x.s.anlass.position) ? x.s.anlass.position : 1e9) - (Number.isInteger(y.s.anlass.position) ? y.s.anlass.position : 1e9));
  for (const { s, k } of ausSituationen) {
    const p = Number.isInteger(s.anlass.position) ? Math.min(Math.max(s.anlass.position, 0), liste.length) : liste.length;
    liste.splice(p, 0, k);
  }
  return liste;
}


/* KACHEL-SCHNITT (02.10.2026, U2-ADR-243 Teil 2) — die Anlass-Kacheln, die zu keiner Situation gehören, sind Rezept-Inhalt: sie
   stehen im Lebenslagen-Katalog (tools/lebenslagen-katalog-modul.json, Schlüssel `anlaesse`, Region LEBENSLAGEN_KATALOG), den nur die
   Privat-Rezepte tragen. Vorher standen die acht hier als Konstante und erschienen in jedem Produkt, auch in Pro. Sechs von ihnen
   öffnen eine Lebenslage; Umzug öffnet einen Assistenten, Todesfall eine Zwischenfrage. Ihre Begründungen stehen in der
   git-Geschichte dieser Stelle (U2-ADR-115 Umzug, Reihenfolge-VI Krisenvorsorge, U2-ADR-140 Trennung/Arbeitslosigkeit/Betreuung/
   Verwitwung, CW-1 Todesfall-Zwischenfrage, U2-ADR-117 eigene Vorsorge). Reihenfolge, Klasse, Symbol, Ziel und Wortlaut sind
   unverändert: tests/anlass-kacheln-rezept.test.js vergleicht die Privat-Startseite DE/EN mit dem Stand davor. Im Kern bleibt nur
   die produktneutrale Vorschau-Kachel. */
const ANLAESSE = Object.freeze(_textsatzAufAnlaessenAnwenden(((LEBENSLAGEN_KATALOG && Array.isArray(LEBENSLAGEN_KATALOG.anlaesse)) ? LEBENSLAGEN_KATALOG.anlaesse : [])
  .map((roh) => JSON.parse(JSON.stringify(roh))).concat([
  // Nachtrag (27.08.2026, Screenshot-Befund): klasse:3 war falsch — "Einfach so" hat
  // nichts mit Tod/Erbe/Offenem zu tun, sondern ist wie 'umsehen' der Ohne-konkreten-Anlass-Fall.
  // Beide teilen jetzt klasse:0 ("Oder erst einmal umsehen") — _anlassKachelnHTML liest diesen
  // Slot seither über `.filter()` statt `.find()`, damit zwei Einträge nebeneinander stehen,
  // statt sich stumm zu verdrängen.
  { id: 'umsehen',     klasse: 0, icon: 'chevronRight',  ziel: { demo: true } },
])));

/* ── Wizards (Teil 2) — DEKLARATIVE Registry, analog SITUATIONEN ──────────────────
   Ein Wizard ist reine Daten: Titel, Einleitung, ein Ziel ({ sektor } ODER
   { situation }) und Schritte. Jeder Schritt trägt EINE Frage (Sie-Form, Bürger-
   Sprache), eine vollständige Felddefinition `feld` (deren `id` das Ziel-Feld im
   Sektor/der Situation ist) und optionalen Hilfetext (z. B. BGB-Vokabel als Tooltip).
   Die generische Maschine wizardLauf(wizardId) rendert das — neue Wizards = neue
   Definition, KEIN neuer Maschinen-Code. Ein Wizard schreibt in DIESELBEN Felder, die
   auch manuell ausfüllbar sind (sektorFeldSetzen/situationFeldSetzen) — kein paralleles
   Datenmodell. Abschluss-Aktion: Ziel-Sicht öffnen + Bestätigung.

   gebwiz (Geburt) ist die Inaugural-Definition (Plan F): füllt das bereits
   existierende Situationsblatt 'geburt'. Sie belegt die Maschine end-to-end und ist
   reine Registry-Arbeit — kein Maschinen-Code. vvwiz/pvwiz (Sektor-Ziel) folgen. */
/* STEP SETS of the document engines (24.12.2026). One source for both: the questions of an assistant and the document it leads to, so that what was
   asked and what is printed carry the same wording. Which engines exist, which text root they use (`schrittsatz`), how their document opens and
   where its fixed sentences stand is said by the module `vorsorge-ablauf`; the wording itself comes from the document modules and the plan of the legal area.
   Every set starts empty and is filled IN PLACE (`_dokumenteAusBuendelMaterialisieren`): readers hold on to the same array (U2-ADR-344 §3).
   The generator only puts together what was chosen, in the order of the document module: no free text, no connecting sentences of its own. */
const STEP_SETS = Object.freeze(Object.fromEntries(Object.entries(_VORSORGE_ABLAUF.motoren || {}).filter(([, def]) => def.schrittsatz)
  .map(([name]) => [name, Object.freeze({ steps: [] })])));
// The engines of this product, filled once their document modules are read. Without a description or a document module an engine stays empty.
const DOCUMENT_ENGINES = {};
const _EMPTY_ENGINE = Object.freeze({ id: null, motor: null, abschnitte: Object.freeze([]), texte: Object.freeze({}), datenLesen: () => ({}), optLabel: () => '',
  istSentinel: () => false, refmNamen: () => [], rolleLabel: () => '', eingangsformel: () => '' });
function documentEngine(name) { return _eigenerWert(DOCUMENT_ENGINES, name) || _EMPTY_ENGINE; }

// A question that only makes sense after a certain answer carries its gate itself (`verborgenWenn` at the field, 26.09.2026): the assistant reads it
// there (`wizardSchrittTor`), every other way through `feldSichtbar`.

/* U2-ADR-344: ONE transform from a step of the plan to a step of the assistant, for the first build and for the fill after the modules are read.
   `area`: the engine reads a whole area, so every step names it as its target; otherwise the envelope of the assistant names the target. */
function _assistantStep(s, area) {
  const step = { frage: s.frage, hilfetext: s.hilfetext, feld: s.feld };
  if (area) step.ziel = { sektor: area };
  // Die Gliederungsziffer des amtlichen Bausteins steht im Bauplan des Rechtsraum-Moduls, nicht im Fragetext (31.10.2026).
  if (typeof s.bmjBaustein === 'string' && s.bmjBaustein.trim()) step.bmjBaustein = s.bmjBaustein.trim();
  return step;
}

/* U2-ADR-344: extrahiert aus dem `pvwiz`-Literal, damit der Materialisierungs-Durchlauf
   `pvwiz.schritte` NEU aufbauen kann, ohne diese zwei eigenen (nicht-amtlichen) Schritte zu
   verlieren oder nachzubauen — dieselbe Funktion liefert sie beim nativen Bau UND danach. Rein
   lesend (Getter), unabhängig vom Schrittsatz. */
function _pvwizEigeneSchritte() {
  const bereich = _VORSORGE_ORTE.bereich;
  return (_VORSORGE_ABLAUF.eigeneSchritte || []).map(({ frage: feldId, verweis }) => {
    // U2-ADR-31x: dieselbe Unterscheidung wie _katalogOptionen, nicht auf `.map()`-Zeit
    // ausgewertet, sondern je Lesezugriff — vor jedem Bündel-Laden gibt es den Bereich
    // `vorsorge` noch gar nicht, und das ist ein Betriebszustand, kein Tippfehler. Fehlt das
    // Feld dagegen in einem BEFÜLLTEN Bereich, bleibt es der echte Fund, den der Wurf war.
    function feldOderWurf() {
      if (!SEKTOR_BY_ID[bereich]) return null;
      const f = _feldDef(bereich, feldId);
      if (!f) throw _kennungsFehler('pvwiz-feld-unbekannt', '', feldId);
      return f;
    }
    return {
      get frage() { const f = feldOderWurf(); return f ? f.label : null; },
      get hilfetext() { const f = feldOderWurf(); return f ? f.hint : null; },
      get feld() { return feldOderWurf(); },
      ziel: { sektor: bereich },
      verborgenWennKeinVerweis: { liste: _VORSORGE_ORTE.liste, unterfeld: verweis }
    };
  });
}

// Bereichs-Katalog statt Kopie („Eine Quelle statt Kopien", Zug 2, 12.08.2026): ein
// Assistenten-Schritt verweist auf die echten Optionen eines Bereichsfelds, statt sie hand-
// abzuschreiben — ein Katalog wird nur noch an einer Stelle gepflegt. `erlaubteWerte` schränkt
// NUR die Auswahl in DIESEM Schritt ein (z. B. sind nach einer Heirat nur zwei der sechs
// Familienstand-Werte möglich, A160) — das Sektorfeld selbst bleibt vollständig, Label-Text
// kommt IMMER aus dem Katalog. Ohne `erlaubteWerte`: die volle Katalog-Liste, unverändert.
// Vorwärtsreferenz auf `_feldDef` (definiert weiter unten) ist unproblematisch — Funktions-
// deklarationen sind gehoistet, `SEKTOR_BY_ID` (oben) ist zum Aufrufzeitpunkt längst gesetzt.
function _katalogOptionen(sektorId, feldId, erlaubteWerte) {
  // U2-ADR-31x (05.09.2026, SEKTOREN ab Werk aus dem Bündel statt aus dem Quelltext): KEIN
  // Kennzeichen, KEIN Modus-Parameter — der Zustand selbst trägt die Antwort. Fehlt der
  // BEREICH ganz (noch kein Struktur-Bündel geladen), ist das ein BETRIEBSZUSTAND: leere Liste,
  // kein Wurf — „leer, aber funktionsfähig". Ist der Bereich BEFÜLLT, aber GENAU DIESES Feld
  // fehlt, ist das ein Loch in einem vollen Katalog, kein Betriebszustand — ein echter
  // Tippfehler, der weiterhin werfen muss, sonst verschwindet er lautlos statt aufzufallen.
  // `_feldDef` selbst unterscheidet das NICHT (liefert in beiden Fällen `undefined`) — die
  // Prüfung steht darum hier.
  // KATALOG-SCHNITT K3 (16.09.2026): gefragt wird der KATALOG, nicht der Anzeige-Index. Der Name
  // dieser Funktion sagt „Katalog", die Prüfung sagte bis heute „Anzeige" — in Pro war darum die
  // Optionsliste jedes Feldes eines ruhenden Bürger-Bereichs leer, und ein Wert aus der geöffneten
  // Datei fand sein Label nicht. Der Betriebszustand „noch nichts geladen" bleibt derselbe: dann
  // ist auch der Katalog leer.
  if (!_sektorAusKatalog(sektorId)) return [];
  const def = _feldDef(sektorId, feldId);
  if (!def || !def.optionen) throw _kennungsFehler('katalogfeld-ohne-optionen', '', sektorId + '.' + feldId);
  return erlaubteWerte ? def.optionen.filter((o) => erlaubteWerte.includes(o.wert)) : def.optionen;
}

// Dieselbe Idee für ein Feld, dessen Katalog nicht in SEKTOREN, sondern in einem Situationsblatt
// lebt — `geburt_kind_kv` ist ein situationslokales Feld, kein Sektorfeld (gemessen, nicht
// angenommen: es hat keine SEKTOREN-Entsprechung, anders als die Auftragsrahmung nahelegte).
function _situationFeldOptionen(situationId, feldId) {
  const sit = SITUATIONEN.find((s) => s.id === situationId);
  if (!sit) throw _kennungsFehler('situation-unbekannt', '', situationId);
  for (const block of sit.bloecke) {
    for (const eintrag of block.eintraege) {
      if (eintrag.feld && eintrag.feld.id === feldId) return eintrag.feld.optionen;
    }
  }
  throw _kennungsFehler('situationsfeld-ohne-optionen', '', situationId + '.' + feldId);
}

/* Der UMSCHLAG von pvwiz/kiwiz (id/icon/ziel/abschluss) ist Inhalt und steht nicht im Gerüst: er kommt aus der
   Moduldatei `dokumente` (AB_WERK_DOKUMENTE, Schlüssel korpusWizard),
   die jedes Produkt im Rezept führt. Ein Gerüst ohne diese Datei hat keinen pvwiz und keinen kiwiz. Nur die
   Schritte-HERLEITUNG (Code, kein Inhalt) bleibt hier, weil sie die Array-Identität der Schrittsätze
   braucht (U2-ADR-344 §3/§4.1); ein JSON-Schnappschuss des Bündelwegs würde sie brechen, darum bleibt
   WIZARD_BUENDEL_VERBOTENE_IDS unverändert scharf und dieser Weg läuft nie durch `buergermodulBuendelAnwenden()`. */
/* Builds ONE assistant with a document from its envelope ab Werk. Which engine it feeds is said by the module `vorsorge-ablauf` (_engineOfAssistant);
   the steps follow from the engine, not from the id of the assistant (24.12.2026):
     an engine that reads the area    every step writes into the area; the module's own steps follow. U2-ADR-096: no question whether the
                                      document already exists, finishing the assistant is that statement. Answers that no longer apply are left
                                      out by `verborgenWenn` at the field, the official wording stays as it is. The own steps ("content discussed")
                                      write into the same fields as the area itself: no third field, no copy of a label.
     an engine that reads its row     the steps write where the envelope says. */
function _assistantSteps(id) {
  const name = _engineOfAssistant(id), set = name && _eigenerWert(STEP_SETS, name);
  if (!set) return null;
  if (_vorsorgeMotor(name).source !== 'area') return set.steps.map((s) => _assistantStep(s));
  return [...set.steps.map((s) => _assistantStep(s, _VORSORGE_ORTE.bereich)), ..._pvwizEigeneSchritte()];
}
function _korpusWizardAusAbWerkErzeugen(eintrag) {
  const schritte = _assistantSteps(eintrag.id);
  if (!schritte) throw new Error('korpus-wizard-unbekannt:' + eintrag.id);
  return Object.assign({}, eintrag, { schritte });
}
// U2-ADR-346 (A2): `let` statt `const` — angedockte Wizards (`_wizardAusBuendelErzeugen`) bauen
// diesen Bestand fort, wörtlicher Spiegel von `SITUATIONEN` (U2-ADR-246).
let WIZARDS = Object.freeze(_textsatzAufWizardsAnwenden([]));
// U2-ADR-250: `let` statt `const` — angedockte Assistenten (`_wizardIndexNeuBauen()`) bauen
// diesen Index neu, wörtlicher Spiegel von `SITUATION_BY_ID`.
let WIZARD_BY_ID = Object.freeze(Object.fromEntries(WIZARDS.map(w => [w.id, w])));
// Steht erst HIER, nicht neben den übrigen U2-ADR-250-Funktionen weiter oben — `WIZARDS`
// existiert an dieser Stelle im Skript, dort noch nicht (derselbe Grund wie bei
// `SITUATION_IDS_EINGEBAUT`, s. Kommentar dort).
// U2-ADR-253 (Paket 3, Commit A): nicht mehr `WIZARDS.map(w => w.id)`, aus demselben
// Grund wie bei `BEREICH_IDS_EINGEBAUT` (s. Kommentar dort). Since 24.12.2026 from the modules ab Werk (_reservedNames).
const WIZARD_IDS_EINGEBAUT = _reservedNames('wizards', AB_WERK_WIZARD_QUELLEN, Object.keys(_VORSORGE_ABLAUF.assistenten || {}));

/* ── Modus-System (4.5) — EINQUELLIGER Zustand ──────────────────────────── */
// Eine einzige Variable hält den Modus. Alle anderen Werte (Akzentfarbe,
// Bearbeitbarkeit, Label) werden aus dieser einen Quelle ABGELEITET, nie
// parallel gehalten. Kein location.reload() beim Wechsel.
// Ein Sub-Depot, das über das Fach eines Empfängerkreises geöffnet wurde, trägt nur einen Ausschnitt: nur lesen.
// `var`: darfBearbeiten() läuft ggf. vor jeder `let`-Zeile weiter unten. Gesetzt in subKontextBetreten/-Verlassen.
var _subNurLesendAktiv = false;
/* Über ein Fach am Anker geöffnet (23.11.2026, Befund FACH-SITZUNG-SCHREIBT-INHABER-DATEI): U2-ADR-432 sagt zu, über ein Fach
   geöffnet ist jedes Depot nur lesend. Bis hierher galt das nur im Sub-Pfad; wer die Datei der Inhaberin direkt mit seinem
   Fach-Passwort öffnete (depotLaden, auch aus dem Gerätespeicher), konnte bearbeiten, und Autosave oder Sicherung schrieben
   seinen Ausschnitt über ihren Stand. Gesetzt in depotLaden aus dem Platz des Eintrags, der öffnete; wirkt über _ankerNurLesen
   (Bearbeitungstor, markiereUngespeichert, Serialisieren) und darfBearbeiten. `var` aus demselben Grund wie oben.
   Probe: tests/fach-sitzung-schreibt-inhaber-datei.test.js. */
var _ankerUeberFach = false;
function _ankerUeberFachAktiv() { return _ankerUeberFach && !aktiverSubKontext; }
/* ACTING FOR ANOTHER PERSON (23.12.2026): whoever acts either acts for themselves or for another person. The stored word for the second case
   (`storedValue`) and the texts per kind of representation come from the module `acting-person`; every reader asks actsForOther(). Without the
   word everybody who does not act for themselves counts as acting for another person, and nobody new can be entered that way. A kind the module
   does not name gets the neutral text. */
const ACTING_PERSON = _tiefEingefroren(inhaltAusModul('acting-person', 'objekt'));
const MODUS_DEF = Object.freeze({
  anker:        { label: STRINGS.modusAnker,        akzent: 'var(--modus-anker)',        bearbeitung: 'voll' },
  // S7 (28.09.2026): kein eigenes 'nach-umfang' mehr — es wurde nie gelesen. Der Umfang ist das Fach: mit eigenem Schlüssel
  // voll, über ein Fach nur lesend (_subNurLesendAktiv, durchgesetzt in _bearbeitenErlaubtPruefen).
  // Umbau 13.11.2026: auch im Sub-Kontext bleibt die Oberfläche Salbei — der Akzent des Modus ist der des Ankers, die Person zeigt --person.
  // Name und Beschriftung nennt das Modul acting-person.
  [ACTING_PERSON.mode]: { label: _actingText('modeLabel'), akzent: 'var(--modus-anker)', bearbeitung: 'voll' },
  // Die Lesesicht: Name, Beschriftung und Farbe nennt das Modul quick-view; gesperrt ist sie immer. Zuletzt: Gleiche Namen weist der Bau ab,
  // ohne ihn gewinnt die Sperre.
  [QUICK_VIEW_MODE]: { label: _quickText('mode'), akzent: _QUICK_VIEW.colour || 'var(--modus-anker)', bearbeitung: 'gesperrt' },
});
// Bruch C: Welche Flächen-Klasse trägt #app im gegebenen Modus? Nur Vollmacht
// färbt die Fläche mit dem Sub-Depot-Akzent (dort werden Daten eingetragen);
// Angehörigen/Notfall liefern '' und markieren sich allein über --akzent.
function modusFlaechenKlasse(modus) {
  return '';   // Umbau 13.11.2026: keine Flächenfärbung mehr, auch nicht im Sub-Kontext
}
const Modus = (() => {
  let _aktiv = 'anker';                         // ← die einzige Quelle
  const erlaubt = (m) => Object.prototype.hasOwnProperty.call(MODUS_DEF, m);
  return Object.freeze({
    aktuell: () => _aktiv,
    def: () => _eigenerWert(MODUS_DEF, _aktiv),
    // Setup-first (Erstnutzer-Befund 22.06.): Bearbeiten setzt einen Sitzungs-Akteur voraus. In der
    // passwortlosen Vorschau (kein Akteur) ist das false → ALLE Eintrags-Affordanzen (Inline-Felder,
    // Listen-„+", Wizard-Startknöpfe, Situations-Eintrag) rendern read-only; kein Stempel-Pfad ist
    // erreichbar, bevor der Inhaber via Name+Passwort angelegt ist. EIN Hebel, deckt alle vier Pfade.
    darfBearbeiten: () => _eigenerWert(MODUS_DEF, _aktiv).bearbeitung !== 'gesperrt' && !!aktuellerSitzungsAkteur() && !_subNurLesendAktiv && !_ankerUeberFachAktiv(),
    // Privilegierter Setter. Aufgerufen vom Kern selbst (Anker/Sub-Depot/Notfall-Wechsel) und
    // von der Experiment-Affordance (Demo-Select); kein Modul kann ihn erreichen (kernAPI kennt
    // nur `aktuellerModus()`).
    _setzeIntern: (modus) => {
      if (!erlaubt(modus)) throw _kennungsFehler('modus-unbekannt', '', modus);
      _aktiv = modus;
      document.documentElement.style.setProperty('--akzent', _eigenerWert(MODUS_DEF, modus).akzent);
      // §2 (U2-ADR-024): Ist ein Sub-Depot-Akzent aktiv, zieht der generische --akzent wieder auf ihn —
      // sonst überschriebe dieser Modus-Setter (der nach setzeSubDepotAkzent läuft) den Sub-Akzent.
      if (_subAkzentBasis) document.documentElement.style.setProperty('--akzent', _subAkzentBasis);
      // Bruch C: nur Vollmacht färbt die Fläche (Schieferblau) — einquellig aus dem Modus.
      const app = document.getElementById('app');
      const flKlasse = modusFlaechenKlasse(modus);
      if (flKlasse) app.classList.add(flKlasse);
      // Fund 12.09.2026 (Sub-Farbe-Erhebung): dieser Setter rief Topbar, Content und Fuß
      // neu, die Seitenleiste nie — unabhängig davon, ob die Streifenfarbe (reine CSS-Variable)
      // per Kaskade live nachzieht. Ohne renderSidebar() blieb der Bereichs-Bestand UND die aktive
      // Markierung nach einem Moduswechsel auf dem Stand vor dem Wechsel stehen.
      renderSidebar();
      renderTopbar();
      renderContent(true);   // N5: Navigation — Moduswechsel, Sicht beginnt oben
      staleBandAktualisieren();   // das Band „veraltete Fassung“ folgt dem Modus (im Notfall weg)
    },
  });
})();

/* ── Laufzeit-Daten (4.4) — zentraler Kontakt-Speicher + Sektor-Daten ───── */
let data = null;
let aktuelleSalt = null;          // 16-Byte PBKDF2-Salt der laufenden Session (nie das Passwort halten)
/* U2-ADR-430: die Wiederherstellungs-Hülle dieses Depots, wie sie beim nächsten Speichern in den Umschlag
   geht — an die Depot-UUID gebunden wie die Fremdfelder. Kein Geheimnis: dasselbe Chiffrat steht in der Datei. */
let _whcHuelle = null;
let aktuelleDepotSalt = null;     // 32-Byte HKDF-Salt dieses Depots (ADR-068 v2)
let aktuelleDepotUUID = null;     // uuid-v4, einmal beim Anlegen, unveränderlich
/* Die Felder auf oberster Ebene des Umschlags, die der Kern SELBST schreibt (V3 und V4). Jedes andere Feld ist dieser Fassung
   unbekannt: `depotLaden` merkt es, `depotSerialisieren` schreibt es unverändert zurück, statt es beim Speichern still zu
   verlieren (Befund 22.09.2026, U2-ADR-430 Ziffer 5: das Geschwisterfeld der Wiederherstellungs-Hülle). Schreibt der Kern
   künftig ein neues Feld, gehört es HIER hinein — sonst brächte eine gemerkte, veraltete Kopie es zurück (Wächter:
   tests/umschlag-unbekanntes-geschwisterfeld.test.js). NICHT im VdCrypto-Block oben (Script 1, byte-identisch über alle
   Träger propagiert) — dieses Feldregister ist Kern-eigen, kein Krypto-Primitiv, und lag hier ursprünglich falsch (Fund
   22.09.2026: W-krypto-propagation riss, weil die Konstante versehentlich in Script 1 stand). */
/* Die Form des Umschlags je Krypto-Fassung: beide Schreibwege bauen ihre Hülle durch `_umschlagNachForm`, das jedes Feld außerhalb
   seiner Form abweist. Die Liste der bekannten Felder ist daraus abgeleitet und kann nicht hinter dem Schreiben zurückbleiben.
   Eine Fassung, die nur noch gelesen wird, bleibt hier stehen: ohne ihre Felder gälten sie beim Öffnen als fremd. */
const UMSCHLAG_FORM = Object.freeze({
  3: Object.freeze(['kryptoVersion', 'depotUUID', 'pbkdf2', 'depotSalt', 'iv', 'ct', 'angehoerigenOrt', 'wiederherstellung']),
  4: Object.freeze(['kryptoVersion', 'depotUUID', 'pbkdf2', 'depotSalt', 'einheiten', 'umschlagTabelle', 'angehoerigenOrt', 'wiederherstellung']),
});
function _umschlagNachForm(umschlag) {
  const form = _eigenerWert(UMSCHLAG_FORM, umschlag.kryptoVersion);
  const fremd = form ? Object.keys(umschlag).filter((k) => !form.includes(k)) : ['kryptoVersion'];
  if (fremd.length) throw new Error('umschlag-schreibform:' + fremd.join(','));
  return umschlag;
}
const UMSCHLAG_FELDER_BEKANNT = [...new Set(Object.values(UMSCHLAG_FORM).flat())];
/* DIE EINGEFRORENE BASISMENGE der Klartext-Bindung (U2-ADR-156-Nachtrag Klartext-Bindung, 05.10.2026). Jedes Umschlagfeld
   AUSSERHALB dieser Liste geht in `fremdHash` im Geheimteil jedes Tabelleneintrags ein. Sie ist der Stand von
   UMSCHLAG_FELDER_BEKANNT am 05.10.2026 und wird NIE erweitert, auch wenn BEKANNT wächst: Eine spätere Fassung nimmt ihre neuen
   Felder in den Hash auf, und eine ältere rechnet über dieselben Felder (sie kennt sie nur nicht). Eine erweiterte Liste ließe
   eine ältere Fassung das neue Feld als Fälschung verwerfen (Wächter: tests/umschlag-klartext-bindung.test.js).
   Dazu die zwei Hüllfelder, die der Kern beim Herunterladen NACH dem Serialisieren an die Datei hängt (`depotHerunterladen`:
   `stand_marke`, in älteren Dateien `gespeichert_am`). Sie stehen außerhalb der Bindung, weil sie erst nach dem Geheimteil entstehen;
   ohne sie warnte jede heruntergeladene Datei. */
/* S8 (SUB-SONDERLOCKEN, 30.10.2026, U2-ADR-124-Nachtrag): ein Teil-Depot trägt neben dem Umschlag `art: "sub"`. Das Feld steht
   AUSSERHALB der Basismenge und ist damit über fremdHash im Geheimteil gebunden; der Kern setzt es beim Versiegeln selbst
   (_subFremdfelderGeprueft, subDepotVersiegeln). Es steuert nur die Anzeige (Hinweis vor dem Passwort, Banner der Lese-App),
   nie eine Ableitung, AAD oder Schutzentscheidung (Wort Krypto 30.10.2026). Eine Anker-Datei trägt es nie. */
const UMSCHLAG_ART_FELD = 'art';
const UMSCHLAG_ART_SUB = 'sub';
/* Die Hülle bis v969 — wird nicht mehr geschrieben, nur noch gelesen (umschlagEntpacken, umschlagAusDatei, die Lese-App). */
const UMSCHLAG_HUELLE_ALT = 'vivodepot-blackbox-export';
const UMSCHLAG_FELDER_BASIS = Object.freeze(['kryptoVersion', 'depotUUID', 'pbkdf2', 'depotSalt', 'iv', 'ct', 'einheiten', 'umschlagTabelle', 'angehoerigenOrt', 'wiederherstellung', 'stand_marke', 'gespeichert_am']);
