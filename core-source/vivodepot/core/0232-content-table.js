/* Eine Inhaltstabelle aus ihren Modulen (`art`: 'liste' oder 'objekt'); ohne Modul leer. */
function inhaltAusModul(kennung, art) {
  const istListe = art !== 'objekt';
  const ziel = istListe ? [] : {};
  const verwerfen = (grund, mehr) => INHALT_MODUL_VERWORFEN.push(Object.assign({ inhalt: kennung, grund }, mehr));
  for (const m of AB_WERK_INHALT_QUELLEN) {
    if (!m || m.modulTyp !== 'inhalt' || m.inhalt !== kennung) continue;
    const e = m.eintraege;
    if (istListe ? !Array.isArray(e) : !(e && typeof e === 'object' && !Array.isArray(e))) { verwerfen('art'); continue; }
    const fehlt = [];
    const wert = _inhaltDatenWert(e, fehlt);
    if (fehlt.length) { verwerfen('mechanik', { fehlt }); continue; }
    if (istListe) { ziel.push(...wert); continue; }
    const doppelt = Object.keys(wert).filter((k) => Object.prototype.hasOwnProperty.call(ziel, k));
    if (doppelt.length) { verwerfen('doppelt', { schluessel: doppelt }); continue; }
    Object.assign(ziel, wert);
  }
  return Object.freeze(ziel);
}
/* ANGABEN DER SCHEMASTUFEN (22.12.2026): was eine Stufe in depotNormalisieren über Bereiche, Felder und Vorlagen von damals wissen muss, steht im
   Inhalts-Modul `altbestand-stufen`; der Kern behält die Stufen. Fehlt davon etwas, hält der Riegel am Anfang von depotNormalisieren an
   (_altbestandVollstaendig). Hier oben, weil auch Beschriftungen und die Sichtbarkeit eines Felds daraus lesen. */
const _ALTBESTAND_STUFEN = inhaltAusModul('altbestand-stufen', 'objekt');
// Read here, before the first reader at boot (texts, groups of areas); what stands in it is described at _BEREICH_ORTE.
const _BEREICH_ABLAUF = _tiefEingefroren(inhaltAusModul('bereich-ablauf', 'objekt'));
/* Der Sprachrahmen (Inhalts-Modul `sprach-rahmen`): die Quellsprache der Texte, die Rückfall-Reihenfolge, wenn ein Text in der aktiven
   Sprache fehlt, und die Anführungszeichen für Sprachmodule ohne eigene Regel. Die Sprachen der Rückfall-Reihe trägt die Anwendung selbst. */
const _SPRACH_RAHMEN = inhaltAusModul('sprach-rahmen', 'objekt');
const TEXTSATZ_SPRACHE_EINGEBAUT = typeof _SPRACH_RAHMEN.quellsprache === 'string' ? sprachCodeNormalisieren(_SPRACH_RAHMEN.quellsprache) : '';
const _SPRACH_RUECKFALL = Object.freeze(Array.isArray(_SPRACH_RAHMEN.rueckfall) ? _SPRACH_RAHMEN.rueckfall.map(sprachCodeNormalisieren) : []);
/* Umschrift von Buchstaben in lateinische Grundbuchstaben (`sprach-rahmen`, `umschrift`), für Kennungen, Dateinamen und die Suche. Sie hängt
   nicht an der Sprache der Oberfläche: aus demselben Namen entsteht überall dieselbe Kennung. `umschriftKlein` liefert Kleinschreibung. */
const _UMSCHRIFT = _SPRACH_RAHMEN.umschrift || {};
function umschriftKlein(text) {
  return Array.from(String(text == null ? '' : text).toLowerCase(), (z) => _eigenerWert(_UMSCHRIFT, z) || z).join('');
}
/* Identifiers from names in any script (checks/name-id.js). Without the file the short form alone counts and nothing is separated. */
/* SOURCE-FILE:BEGIN checks/name-id.js — filled by the build. */
const NAME_ID = null;
/* SOURCE-FILE:END */
function _spracheMitgeliefert(sprache) { return sprache === TEXTSATZ_SPRACHE_EINGEBAUT || _SPRACH_RUECKFALL.indexOf(sprache) >= 0; }

// Where the provision instruments live (content module `vorsorge-ablauf`, described at _VORSORGE_DOKUMENTE).
const _VORSORGE_ABLAUF = _tiefEingefroren(inhaltAusModul('vorsorge-ablauf', 'objekt'));
const _VORSORGE_ORTE = _VORSORGE_ABLAUF.orte || Object.freeze({});

/* INTERVALS OF THE PRODUCT in days or months (content module `product-intervals`): when it reminds of a backup, when it points to an older version, how
   early it warns of expiry. The core only compares. No product is built without them (tools/lib/produkt-text-erzeugen.js); an unbuilt core
   has no interval and never reaches one. Test: tests/product-intervals-from-module.test.js. */
const PRODUCT_INTERVALS = inhaltAusModul('product-intervals', 'objekt');
function productInterval(name) { const n = _eigenerWert(PRODUCT_INTERVALS, name); return Number.isInteger(n) && n > 0 ? n : Infinity; }
/* LIMITS that protect (same module): how long a link and a code for a recipient are valid, how long a signed statement about the version and a
   registration may be valid at most. A missing limit is 0, so nothing is valid; the build knows the highest value of each and refuses more. Only the
   modules of the build count, never a loaded one. */
function productLimit(name) { const n = productInterval(name); return Number.isFinite(n) ? n : 0; }
const VERSION_HINWEIS_SCHWELLE_TAGE = productInterval('versionNoticeDays');
// Als Datei geöffnet (file://) aktualisiert sich die Anwendung nie; der Öffnen-Schirm nennt die Fassung, ab dieser Schwelle als Hinweis.
const VERSION_HINWEIS_DATEI_TAGE = productInterval('versionNoticeFileDays');

/* Codes, die als ein anderer gelesen werden (U2-ADR-477: „UK“ als „GB“, ISO 3166-1, RFC 5646), aus dem Modul `rechtsraum-alias`. */
const RECHTSRAUM_ALIAS = inhaltAusModul('rechtsraum-alias', 'objekt');

/* U2-ADR-477 (03.10.2026) — der Geltungsbereich eines Moduls darf eine LISTE sein. Ein Rechtsraum
   kann aus mehreren Unterteilungen bestehen: das Recht der Lasting Power of Attorney gilt für England
   und Wales (Mental Capacity Act 2005 s. 68(4)), nicht für das ganze Vereinigte Königreich. Einen
   gemeinsamen Code dafür gibt es nicht, und es wird keiner erfunden; das Modul nennt beide.

   `rechtsraumKennung(wert)` ist die EINE Normalform für den Registry-Schlüssel:
     · ein String bleibt, was `rechtsraumCodeNormalisieren` aus ihm macht — mit einer Ausnahme:
       „UK" wird als „GB" gelesen (ISO 3166-1 kennt UK nicht als Code, RFC 5646 nimmt GB).
       Gelesen, nie geschrieben: der gespeicherte oder signierte Wert bleibt, wie er ist.
     · eine Liste wird je Eintrag normalisiert, sortiert und mit Komma verbunden: ["GB-WLS","gb-eng"]
       ergibt "GB-ENG,GB-WLS". Das ist die abgeleitete Schreibweise der Liste, kein neuer Code;
       angezeigt wird sie nie.
     · eine leere Liste, ein Eintrag, der kein String ist, ein doppelter Eintrag und ein Eintrag außerhalb
       der Form „zwei Buchstaben, wahlweise Bindestrich und bis zu drei Zeichen" (ISO 3166-1/-2) machen die ganze
       Liste ungültig ('').
   Diese Funktion kennt keinen Code mit Vorrang (kein fester Rechtsraum im Gerüst, U2-ADR-504 § 3). Reserviert wird am
   Einlass über `_rechtsraumCodeAbWerk`: ein Ab-Werk-Code bleibt reserviert, auch als Eintrag einer Liste; eine Liste kann
   ihn nicht über den Umweg einer Aufzählung belegen.
   Nur die Eingangsstellen rufen diese Funktion; alle übrigen Leser arbeiten mit dem Schlüssel. Proben:
   tests/rechtsraum-kennung-liste.test.js. */
const RECHTSRAUM_TEIL_FORM = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
function _rechtsraumAliasLesen(code) { return _eigenerWert(RECHTSRAUM_ALIAS, code) || code; }
function rechtsraumKennung(wert) {
  if (typeof wert === 'string') return _rechtsraumAliasLesen(rechtsraumCodeNormalisieren(wert));
  if (!Array.isArray(wert) || !wert.length) return '';
  const teile = [];
  for (const roh of wert) {
    if (typeof roh !== 'string') return '';
    const teil = _rechtsraumAliasLesen(rechtsraumCodeNormalisieren(roh));
    if (!RECHTSRAUM_TEIL_FORM.test(teil) || teile.indexOf(teil) >= 0) return '';
    teile.push(teil);
  }
  return teile.sort().join(',');
}
function sprachCodeNormalisieren(s) { return (typeof s === 'string') ? s.trim().toLowerCase() : ''; }
const STELLENSATZ_EINGEBAUT = Object.freeze({});
// Angedockte Sätze: rechtsraum -> { kennung -> stelle }. Muster wie
// `_TEXTSATZ_MODUL_REGISTRY`, aber ohne Sprache-Ebene (s. Kommentar oben).
let _STELLENSATZ_MODUL_REGISTRY = Object.create(null);

/* Prüft ein angedocktes Stellensatz-Modul. Form: {rechtsraum, moduleVersion,
   stellen:{kennung:stelle}}. Regeln nah an `textsatzModulPruefen` (Textsatz→
   Sprache wird hier Stellensatz→Rechtsraum), mit EINER bewussten Abweichung:
     · `rechtsraum` nicht-leerer String, NICHT der eingebaute Code (`'DE'`
       ist reserviert),
     · `moduleVersion` ganzzahlig ≥ 1,
     · ein Eintrag zählt nur mit nicht-leerem String-Wert,
     · eine Kennung gilt als bekannt, wenn ENTWEDER `STELLENSATZ_EINGEBAUT` sie
       bereits führt (angedockte Aktualisierung eines Rechtsraums, der schon
       eine Stelle für diese Kennung nennt) ODER sie ein `.label`/`.hint` in
       `AB_WERK_TEXTSATZ_DE` hat (ein natives Feld/Bereich — die Stelle teilt
       sich die Kennung mit dem Label, kein eigener Namensraum) ODER sie eine
       DOCKED Feld-/Bereichs-Kennung ist (`_istModulfeldKennung`/
       `_istBereichLabelKennung`, wörtlich aus Textsatz übernommen).
     ABWEICHUNG VON TEXTSATZ, BEGRÜNDET: Textsatz braucht die dritte Prüfung
     (`.label` in AB_WERK_TEXTSATZ_DE.texte) NICHT, weil sein „eingebaut"-Satz JEDES
     reale Feld bereits führt (jedes Feld hat ein Label). `STELLENSATZ_EINGEBAUT`
     ist dagegen bewusst LEER (Struktur vor Inhalt, s. Kommentar an der
     Konstante) — `fristRegel.stelle` ist zudem OPTIONAL, die meisten Felder
     haben keine. Ohne diese dritte Prüfung könnte KEIN natives Feld je eine
     Stelle bekommen, solange niemand deutschen Inhalt dafür geschrieben hat —
     genau das Henne-Ei-Problem, das ein leerer Start sonst erzeugen würde. Ein
     verworfener Eintrag verwirft nicht das Modul. */
function stellensatzModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', stellen: null, verworfene };
  const rechtsraum = rechtsraumKennung(modul.rechtsraum);   // U2-ADR-477: String oder Liste
  if (!rechtsraum) return { gueltig: false, grund: 'rechtsraum', stellen: null, verworfene };
  if (_rechtsraumCodeAbWerk(rechtsraum)) return { gueltig: false, grund: 'reserviert', stellen: null, verworfene };
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', stellen: null, verworfene };
  if (!modul.stellen || typeof modul.stellen !== 'object') return { gueltig: false, grund: 'stellen', stellen: null, verworfene };
  const stellen = Object.create(null);
  for (const kennung of Object.keys(modul.stellen)) {
    const wert = modul.stellen[kennung];
    if (typeof wert !== 'string' || !wert.trim()) { verworfene.push({ kennung, grund: 'keine-stelle' }); continue; }
    const nativesFeld = Object.prototype.hasOwnProperty.call(_sprachBasis(), kennung + '.label')
      || Object.prototype.hasOwnProperty.call(_sprachBasis(), kennung + '.hint');
    if (!Object.prototype.hasOwnProperty.call(STELLENSATZ_EINGEBAUT, kennung)
        && !nativesFeld
        && !_istModulfeldKennung(kennung)
        && !_istBereichLabelKennung(kennung)) { verworfene.push({ kennung, grund: 'unbekannt' }); continue; }
    stellen[kennung] = wert;
  }
  return { gueltig: true, grund: null, rechtsraum, stellen, verworfene };
}

/* Verwaltet die ROHE Modul-LISTE (Speicherform in `data.stellensatzModule[]`),
   NICHT die Laufzeit-Registry — dieselbe Zweiteilung wie bei Textsatz/
   Rechtsraum: `einbetten` entscheidet, welches rohe Modul je Rechtsraum
   gewinnt (Muster `_einbettenMitFassung`, „gleich" = derselbe Rechtsraum);
   `_stellensatzModuleAusDepotAnmelden` baut daraus BEIM ÖFFNEN die
   Laufzeit-Registry `_STELLENSATZ_MODUL_REGISTRY`. Eine frühere Fassung
   dieser Funktion baute die Registry direkt hier — das lieferte in
   `data.stellensatzModule` ein Objekt statt der vom Einlassweg erwarteten
   Liste und wurde durch `modulEinlassen` selbst rot (s. ADR, Abschnitt
   „Wie es beim Bauen selbst rot wurde"). Aktualisieren-statt-Einfrieren
   bleibt wörtlich wie beim Rechtsraum-Modul: höhere `moduleVersion` gewinnt. */
function stellensatzModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && rechtsraumKennung(m.rechtsraum) === rechtsraumKennung(neu.rechtsraum));
}

/* Die eine Leseregel, Spiegel von `textLesen`: angedockter Satz des AKTIVEN
   Rechtsraums zuerst (`textsatzRechtsraumAktiv()` — derselbe Leser, den
   Textsatz für seine eigene Rechtsraum-Verschachtelung schon benutzt, hier
   aber als alleinige Achse statt als zweite Ebene unter Sprache), sonst der
   eingebaute Satz. Kennt keiner die Kennung, ist das Ergebnis `null` — nie
   eine erfundene Stelle. KEIN Depot-Attribut, KEIN globaler Umschalter über
   diese Funktion hinaus — sie liest denselben Wert, den Textsatz längst
   liest, sie fügt keinen neuen hinzu. */
function stelleLesen(kennung) {
  const rechtsraum = textsatzRechtsraumAktiv();
  const angedockt = rechtsraum ? _STELLENSATZ_MODUL_REGISTRY[rechtsraum] : null;
  if (angedockt && angedockt.stellen && typeof angedockt.stellen[kennung] === 'string') return angedockt.stellen[kennung];
  const eingebaut = _eigenerWert(STELLENSATZ_EINGEBAUT, kennung);
  return (typeof eingebaut === 'string') ? eingebaut : null;
}

/* Hebt mitgereiste Stellensatz-Module (`data.stellensatzModule[]`, roh und ungefiltert, s.
   `modulEinlassen`) in die Laufzeit-Registry — Spiegel von `_rechtsraumModuleAusDepotAnmelden`,
   NICHT von `_textsatzModuleAusDepotAnmelden` (keine Vor-Depot-Sonderrolle: eine Stelle ist wie
   ein Rechtsraum-Modul Bürgerinnen-Kontext, keine App-Beschriftung, die eine Sitzung überlebt).
   Reine Zuweisung aus `data` — Registry-Aufbau darf das Laden nie brechen, darum immer in
   try/catch am Aufrufort, wie bei den Geschwistern. */
function _stellensatzModuleAusDepotAnmelden(d) {
  const ziel = d || (typeof data !== 'undefined' ? data : null);
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.stellensatzModule)) ? ziel.stellensatzModule : [], 'stellensatzModule');
  const registry = Object.create(null);
  let n = 0;
  for (const m of liste) {
    const geprueft = stellensatzModulPruefen(m);
    if (!geprueft.gueltig) continue;
    // Letztes Depot-eigenes Modul desselben Rechtsraums gewinnt (Normalfall: eins je Rechtsraum).
    registry[geprueft.rechtsraum] = { moduleVersion: m.moduleVersion, stellen: geprueft.stellen };
    n++;
  }
  _STELLENSATZ_MODUL_REGISTRY = registry;
  return n;
}

const TEXTSATZ_ARTEN = Object.freeze(['label', 'hint', 'beispiel', 'platzhalter', 'einfuehrungstext',
  // `titel`/`einfuehrung` kommen aus `SITUATIONEN` (Glied 3) — die Sektoren kennen sie nicht,
  // was unschädlich ist: gefüllt wird nur, was der Satz auch trägt.
  'titel', 'einfuehrung',
  // NACHTRAG 17.08.2026 — die Assistenten-Texte. Regel: „alles modular und
  // anpassbar, keine Ausnahmen". Vorher waren sie ausdrücklich NICHT im Satz führbar
  // und wurden vom Erhebungswerkzeug als eigener Posten gezählt (149).
  //
  //   `frage`      78 — die Frage eines Assistenten-Schritts
  //   `hilfetext`  57 — der Hilfetext desselben Schritts
  //   `einleitung`  7 — die Einleitung des Assistenten
  //   `toast`       7 — der Abschluss-Zuruf (`wizard.abschluss.toast`)
  //
  // BEIM BAU GEMESSEN, NICHT ANGENOMMEN: `einleitung` fehlte hier. Die Liste
  // führte `einfuehrung` — das ist die Art der SITUATIONEN, nicht die der
  // Assistenten. Die beiden Wörter sehen einander ähnlich genug, dass der erste
  // Lauf sie für dasselbe hielt; gefallen ist es erst daran, dass die gehobene
  // Einleitung `undefined` blieb.
  //
  // ES BRAUCHT KEINE NEUE FORM, nur zwei weitere Arten: `frage` und `hilfetext`
  // sitzen am SCHRITT, und jeder Schritt hat genau ein Feld mit einer innerhalb
  // seines Assistenten eindeutigen `id` (gemessen: 78 Schritte, 0 Kollisionen).
  // Die Kennung ist damit derselbe Baumweg wie beim Feld selbst —
  // `wizard:gebwiz.geburt_klinik.frage` neben `…​.label`. Verschiedene Arten am
  // selben Knoten sind der Normalfall, kein Sonderweg.
  'frage', 'hilfetext', 'einleitung', 'toast',
  // „Bereichsschnitt und Unterzeilen" (09.09.2026): die Sidebar-Unterzeile
  // je Bereich (`renderSidebar()`, `.nav-item-sub`) — ein Sektor-Knoten trägt sie wie
  // `label`/`einfuehrungstext`, kein eigener Mechanismus, ein zwölfter Art-Slot.
  'navUnterzeile',
  // Konvention „Hinzufügen“ (Produktentscheidung 07.10.2026): der Zweitknopf unter einer Listenzeile, „Weitere(s) <Einzelname>
  // hinzufügen“ — der ganze Satz je Liste, weil das Deutsche das Beiwort nach dem Geschlecht beugt. Gelesen in feldInputHTML (liste).
  'weitererEintrag',
  // Vorschläge ab Werk (Pro E14, 25.10.2026): an einem Unterfeld einer Liste mit `vorschlaegeAbWerk` je vorgeschlagenem Eintrag eine Zeile,
  // in der Reihenfolge der Vorschläge. Gelesen von listenVorschlaegeAbWerk(); nie als Eigenschaft auf den Knoten gefüllt.
  'vorschlag',
  // Beschriftung in Ausgaben (09.10.2026): wo die Eingabe-Beschriftung ein Hinweis zur Eingabe ist („Name im Depot“), trägt ein Feld
  // für Notfallblatt, PDF und Lese-App eine eigene. Gelesen über feldAusgabeBeschriftung(); fehlt sie, gilt `label`.
  'ausgabeLabel',
  // Sub-Fassung der Einführung (31.10.2026, Befund SUBKONTEXT-ANREDE): im geöffneten Sub-Depot ist es nicht das Depot der Person,
  // die liest — der Bereich spricht dort in der dritten Person. Gelesen von bereichEinfuehrungImKontext() nur bei imSubKontext().
  'einfuehrungstextSub']);

/* S8 (U2-ADR-428): der deutsche Satz steht nicht mehr im Kern. Deutsch ist ein Sprachmodul wie Englisch — das Modul des Produkts (AB_WERK_SPRACHE_PRODUKT, Quelle:
   tools/textsatz-de-modul.json); alle Lesestellen gehen über _sprachBasis().
 */

/* ══ AB-WERK-SPRACHMODULE (U2-ADR-363, Zug 2, 07.09.2026) ═══════════════════════════════════════
   textLesen() faellt ab jetzt auf NICHTS mehr zurueck, das nicht ueber ein Sprachmodul lief —
   auch nicht auf AB_WERK_TEXTSATZ_DE. Damit eine deutsche Buergerin sich um NICHTS aendert, muss
   ein deutsches Modul AB WERK aktiv sein, BEVOR die erste Zeile rendert (Vor-Depot-Schirm laeuft
   vor jedem Depot und jedem regulaeren Modul-Einlass) — dasselbe gilt fuer die Handvoll
   englischen Kennungen, die derselbe Vor-Depot-Schirm heute noch als PRE_DEPOT_EN kannte (jetzt
   entfernt, s. dort).

   `AB_WERK_TEXTSATZ_DE` IST das DE-Modul (U2-ADR-367, Zug 3, Besitz-Zug) — keine Ableitung
   mehr zur Laufzeit. Ein erster Bau (Zug 2) bettete `tools/textsatz-de-modul.json` wörtlich als
   JSON.parse('…') ein (Stil `BUERGERMODUL_BUENDEL`) — das verdoppelte jeden deutschen Wortlaut
   im Kern (einmal in der Tabelle, einmal in der Kopie) und brach vierzig bestehende Wächter, die
   "dieser String kommt genau einmal vor" prüfen (ADR-Referenzen, BGB-Verweise,
   reisen-registry-Mutationsanker, u.a. — gemessen, nicht vermutet, volle Suite vor dieser
   Korrektur). Zug 2 vermied die Verdopplung über eine Laufzeit-Ableitungsfunktion
   (`_abWerkTextsatzDeAbleiten()`); Zug 3 macht die Ableitung selbst überflüssig, indem die
   Tabelle direkt die Modul-Form (`modulTyp`/`sprache`/`moduleVersion`/`anbieterId`/`regeln`/
   `texte`) trägt — dieselbe Nullduplikation, ein Schritt weniger.

   ERLEDIGT (07.09.2026, U2-ADR-367): `AB_WERK_TEXTSATZ_DE` war in Zug 2 noch eine
   GERÜST-TABELLE, aus der ein Modul abgeleitet wurde — nicht selbst ein Modul. Das widersprach
   im Namen der Entscheidung "Deutsch ist ein Modul, keine Eigenschaft des Gerüsts". Das
   Umhängen ist jetzt vollzogen: `AB_WERK_TEXTSATZ_DE` ist das Modul, der Kern liest Werte
   ausschließlich über `.texte`.

   Das Vor-Depot-Sprachangebot (der „English“-Knopf auf dem Schirm vor dem Depot) ist Sache des Rezepts (U2-ADR-428, 21.09.2026): ein Produkt, das vor dem
   Depot eine zweite Sprache anbietet, trägt sie als Moduldatei (`modulTyp: "sprachangebot"`, die Kennungen der Schirme vor dem Depot) in der Region
   unten; das Gerüst trägt keinen englischen Satz. Ein Produkt ohne zweite Sprache zeigt den Knopf nicht (`vorDepotSprachangebotVorhanden`). Die Vor-Depot-
   Teilmenge ist kein volles Sprachfach und kein Angebot in den Einstellungen (U2-ADR-429). Wo ein Produkt selbst Englisch ist, steht es im Sprachmodul,
   das das Rezept in AB_WERK_SPRACHE_PRODUKT einsetzt. */
/* AB_WERK_SPRACHANGEBOT_QUELLEN:BEGIN */
const AB_WERK_SPRACHANGEBOT_QUELLEN = Object.freeze([]);
/* AB_WERK_SPRACHANGEBOT_QUELLEN:END */
/* Die Texte eines Moduls je Sprache (03.12.2026, Rechtsraum ohne Sprachfelder; seit 14.12.2026 auch die Beschriftungen eines
   Format-Moduls, Feld `formatModul`): Die Region trägt heute die Texte der Rechtsraum- und der Format-Module. Ihr Name und der modulTyp
   `rechtsraumTextsatz` bleiben, weil der Produktbau sie in einem Abschnitt führt, den das Download-Gateway festhält; die Umbenennung
   kommt mit dem nächsten Nachzug dort. Das Rechtsraum-Modul trägt Kennungen, Regeln,
   Normen und Quellen, seine Texte stehen in diesen Modulen, je Rechtsraum und Sprache eines (modulTyp `rechtsraumTextsatz`). Eine neue
   Sprache für einen Rechtsraum ist damit ein neues Modul, ohne Eingriff in den Kern oder ins Rechtsraum-Modul. Eingetragen werden sie
   als Ergänzung in das Fach ihrer Sprache (_rechtsraumTexteErgaenzen), nie als eigenes Fach: ein Fach je Rechtsraum ersetzt das ganze
   Sprachfach (textLesen), und alle übrigen Texte fehlten. */
/* AB_WERK_RECHTSRAUM_TEXTSATZ:BEGIN */
const AB_WERK_RECHTSRAUM_TEXTSATZ = Object.freeze([]);
/* AB_WERK_RECHTSRAUM_TEXTSATZ:END */
/* Die Zutatenliste (Spezifikation 9.8 bis 9.11, Entscheidung „Fassungs-Spur“ vom 21.09.2026): woraus diese Datei gebaut ist, Stand und Prüfsumme
   des Gerüsts und je Zutat Art, Pfad und Prüfsumme, aus dem signierten Rezept. Der Bau setzt sie ein (tools/lib/produkt-text-erzeugen.js, Option
   `zutatenliste`, dort auf ihre Form geprüft); ein Kern ohne Rezept trägt null. Beim Anlegen geht sie unverändert ins Depot (zutatenlisteGeprueft). */
/* AB_WERK_ZUTATENLISTE:BEGIN */
const AB_WERK_ZUTATENLISTE = null;
/* AB_WERK_ZUTATENLISTE:END */

// Angedockte Sätze: sprache -> { kennung -> text }. Muster wie `_RECHTSRAUM_MODUL_REGISTRY`
// (und wie `_codeListenAusDepotAnmelden`): gelesen wird NUR aus dieser Registry, nie direkt
// aus `data`. Ein defekter Eintrag blockiert das Laden nie.
let _TEXTSATZ_MODUL_REGISTRY = Object.create(null);
// Kennungen, die ein Knoten braucht und die nirgends stehen. Kein Wurf zur Laufzeit — eine
// leere Beschriftung darf keine Sitzung zerstören —, aber auch kein Schweigen: die Liste ist
// der Gegenstand der Probe.
const TEXTSATZ_FEHLSTELLEN = [];
/* DER RÜCKFALL IN DERSELBEN SPRACHE (16.09.2026, U2-ADR-416 Entscheidung 4, U2-ADR-363 §1). Fehlt dem aktiven Sprachmodul eine Kennung, zeigte die Anzeige die Kennung.
   Gemessen: eine englische Datei aus einer Modul-App trägt ihr Modul vom Sichern-Zeitpunkt; ein
   neuerer Kern, der Texte hinzufügt, zeigte dort rohe Kennungen, obwohl das öffnende Produkt den
   Text in DERSELBEN Sprache trug.
   JETZT: `textLesen` bleibt bei `null` (ihr Vertrag und jede Probe, die „fehlt" zählt, bleiben).
   Nur an der Anzeigestelle fragt `_textsatzRueckfall` die Quellen derselben Sprache — die Ab-Werk-
   Saat des Produkts, die Mitschrift der Datei (beide über `_textsatzAbWerkRegistrySeed`) und das
   Vor-Depot-Modul einer Modul-App. Findet sich dort nichts, bleibt die Kennung. NIE eine andere
   Sprache: das Ziel von U2-ADR-363, kein stilles Deutsch im englischen Produkt, bleibt.
   Jeder Treffer landet in TEXTSATZ_RUECKFAELLE — die Suite verlangt sie in den vier Produkten leer,
   damit eine Lücke in den Tests sichtbar bleibt. Probe: tests/textsatz-rueckfall-eigene-sprache.test.js. */
const TEXTSATZ_RUECKFAELLE = [];
let _TEXTSATZ_RUECKFALL_REGISTRY = null;

/* Prüft ein angedocktes Textsatz-Modul. Form: {sprache, moduleVersion, texte:{kennung:text}}.
   Die vier Regeln sind aus `_rechtsraumModulPruefen` übernommen, nicht neu erfunden:
     · `sprache` muss ein nicht-leerer String sein und darf NICHT der eingebaute Code sein
       (`'de'` ist reserviert — ein Modul kann den eingebauten Satz nie überschreiben),
     · `moduleVersion` ist eine ganze Zahl ≥ 1,
     · ein Eintrag zählt nur, wenn sein Wert ein nicht-leerer String ist,
     · eine Kennung, die der eingebaute Satz nicht kennt, wird VERWORFEN statt angenommen —
       sie könnte nur ein Tippfehler oder ein Feld sein, das es hier nicht gibt. Ein
       verworfener Eintrag verwirft nicht das Modul. */
/* ══ DER KOPF EINES MODULS: REGELN, KEINE TEXTE ══════════════════════════════
   Produktentscheidung vom 17.08.2026: alles lokalisierbar und anpassbar, Versionen
   fuer andere Laender, Sprachen und Kulturen. Ein Satz aus Texten allein leistet das
   nicht — und der Befund aus Zug 1 sagt, wie weit es fehlt:

     kein `Intl.DateTimeFormat`, kein `Intl.NumberFormat`, kein `Intl.PluralRules`,
     kein `dir="rtl"` — je NULL Vorkommen in der ganzen Datei.

   Ein Modul koennte damit eine arabische Oberflaeche vollstaendig beschreiben, und die
   Anwendung setzte sie von links nach rechts. Fuer diese Sprachen ist ein Satz ohne
   Schreibrichtung kein halber Weg, sondern keiner.

   DARUM STEHEN DIE REGELN IM KOPF UND NICHT IN DER TEXTLISTE: sie sind keine Texte.
   Ein Datumsformat ist eine Regel ueber alle Datumsausgaben; als Text getarnt muesste
   es an jeder Ausgabestelle einzeln stehen und liefe sofort auseinander.

   WAS DER KOPF HEUTE TRAEGT — und die Liste ist bewusst geschlossen, damit ein Modul
   nicht heimlich Verhalten mitbringt: Schreibrichtung, Datumsformat, Dezimal- und
   Tausendertrenner, Waehrung, Sprachkennung. Alles Beschreibung, nirgends Code
   (dieselbe Grenze wie beim Format-Kanal: ein Modul ist Beschreibung, niemals
   ausfuehrbarer Code).

   ── DIE SPRACHKENNUNG, NACHTRAG VOM 17.08.2026 ───────────────────────────────
   Der Nachtrag zum Lokalisierbarkeits-Auftrag hat zwei Festlegungen benannt, die
   im Quelltext festlagen und fuer einen anderen Sprachraum anders sein muessten:

     · die Vorlesestimme `u.lang = 'de-DE'` (eine Fundstelle, `:22569`),
     · das `lang="de"` am Dokument-Element (eine Fundstelle, `:2`).

   SIE HAENGEN AN EINER REGEL, NICHT AN ZWEIEN. Es ist dieselbe Angabe in zwei
   Granularitaeten, und zwei Regeln koennten auseinanderlaufen — eine Oberflaeche,
   die sich dem Vorleseprogramm als deutsch ausgibt, waehrend das Dokument
   arabisch sagt, waere schlechter dran als eine, die durchgehend deutsch bleibt.

   WARUM DAS EINE REGEL IST UND KEIN TEXT: ein Sprach-Tag ist keine Beschriftung,
   die jemand liest. Es steuert, welche Stimme spricht und welches Woerterbuch die
   Silbentrennung nimmt — Verhalten, genau wie Schreibrichtung und Datumsformat.

   DAS STATISCHE `lang="de"` IM MARKUP BLEIBT und ist kein Widerspruch: es ist der
   Wert, der VOR dem ersten Skript gilt. Die Regel ueberschreibt ihn beim Laden des
   Depots, dieselbe Bauform wie beim `dir`.

   WAS DIESE REGEL NICHT TUT: sie uebersetzt nichts. Ein Modul, das nur die
   Sprachkennung setzt, aendert kein einziges deutsches Wort — es aendert, was die
   Anwendung UEBER ihre Sprache aussagt. Beides zusammen zu setzen ist Sache des
   Moduls, nicht dieser Stelle.

   ── NEUTRAL, NICHT DEUTSCH (05.10.2026, Befund SPRACHREGELN-NICHT-ANGEWENDET) ──
   Datumsformat und Trenner standen hier deutsch. Solange sie niemand las, fiel das nicht auf;
   seit die Formatstelle sie liest (`datumAnzeigen`/`zahlAnzeigen`), wäre jedes Produkt ohne
   eigene Regel still deutsch formatiert. Ohne Modul gilt darum das neutrale Format: ISO-Datum,
   Punkt als Dezimaltrenner, kein Tausendertrenner. Die deutschen Werte trägt das deutsche
   Sprachmodul (tools/textsatz-de-modul.json). Die Währung bleibt hier unangetastet und
   ungelesen: sie gehört der Nachfolge-ADR zu U2-ADR-337 (Währung aus dem Rechtsraum-Template). */
const TEXTSATZ_REGELN_EINGEBAUT = Object.freeze({
  schreibrichtung: 'ltr',
  datumsformat: 'yyyy-MM-dd',
  dezimaltrenner: '.',
  tausendertrenner: '',
  // `waehrung` steht hier nicht mehr (U2-ADR-480): die Währung ist keine Eigenschaft des Gerüsts, sondern des
  // Templates — Sprachmodul oder Rechtsraum-Template. Die einzige Lesestelle ist `textsatzWaehrung()`.
  // Nur der Sprachcode: die Kennung mit Land (Sprache und Region) sagt das Sprachmodul des Produkts (`regeln.sprachkennung`).
  sprachkennung: TEXTSATZ_SPRACHE_EINGEBAUT,
});

/* Erlaubte Werte je Regel. Ein Modul, das etwas anderes sagt, verliert GENAU DIESE
   Regel — nicht das ganze Modul, und nicht stillschweigend: der verworfene Eintrag
   wird namentlich benannt, wie bei den Texten und den Institutions-Arten. */
const _DATUMSPLATZHALTER_FRUEHER = _SPRACH_RAHMEN.datumsplatzhalterFrueher || {};
/* Datumsmuster nach Unicode CLDR (UTS 35): je genau einmal Tag (d, dd), Monat (M, MM) und Jahr (y, yyyy), in beliebiger Reihenfolge,
   dazwischen freie Trennzeichen; Buchstaben als Text stehen in einfachen Anführungszeichen (d 'de' M 'de' y). Eine Sprache oder ein
   Rechtsraum bringt so die eigene Form mit, der Kern führt keine Liste. Die frühere Schreibweise älterer Module übersetzt das
   Inhalts-Modul `sprach-rahmen` (`datumsplatzhalterFrueher`). Ziffern, Anführungszeichen (") und < > & sind im Text nicht erlaubt: das
   Muster soll kein anderes Datum vortäuschen und kein Markup tragen.
   Dasselbe Muster darf die Uhrzeit nennen, vor oder nach dem Datum: H oder HH (24 Stunden) oder h oder hh mit a (Tageshälfte), dazu mm
   (`M/d/yyyy, h:mm a`). Nennt es keine, gilt die neutrale nach ISO 8601. Liefert { datum, zeit, fuge, zeitVorn } oder null. */
const _DATUMSMUSTER_TEIL = /'([^']*)'|(d{1,2}|M{1,2}|yyyy|y|H{1,2}|h{1,2}|mm|a)|([^'A-Za-z])/gu;
const _DATUMSMUSTER_TEXT = /^[\p{L}\p{M}\p{P}\p{Zs}\u061C\u200E\u200F]*$/u;
function _datumsmusterLesen(muster) {
  if (typeof muster !== 'string' || !muster || muster.length > 60) return null;
  let m = muster;
  if (m.indexOf('y') < 0) for (const [alt, neu] of Object.entries(_DATUMSPLATZHALTER_FRUEHER)) m = m.split(alt).join(neu);
  const teile = [], gesehen = {};
  let ende = 0;
  for (const t of m.matchAll(_DATUMSMUSTER_TEIL)) {
    if (t.index !== ende) return null;
    ende = t.index + t[0].length;
    const letzter = teile[teile.length - 1];
    if (t[2]) {
      const feld = t[2].charAt(0);
      if (gesehen[feld] || (letzter && letzter.feld && feld !== 'a' && letzter.feld !== 'a')) return null;   // jedes Feld einmal, nie zwei Zahlen ohne Trennung
      gesehen[feld] = true;
      teile.push({ feld, kurz: t[2].length === 1 });
      continue;
    }
    const text = t[1] !== undefined ? (t[1] || "'") : t[3];
    if (!_DATUMSMUSTER_TEXT.test(text) || /["&]/.test(text)) return null;
    if (letzter && letzter.text !== undefined) letzter.text += text; else teile.push({ text });
  }
  if (ende !== m.length || !gesehen.d || !gesehen.M || !gesehen.y) return null;
  if (!gesehen.H && !gesehen.h && !gesehen.m && !gesehen.a) return { datum: teile, zeit: null };
  if (!gesehen.m || !!gesehen.H === !!gesehen.h || !!gesehen.a !== !!gesehen.h) return null;
  // Datum und Uhrzeit stehen je am Stück; der Text dazwischen fügt sie.
  const istDatum = (t) => 'dMy'.indexOf(t.feld) >= 0, zeitVorn = !istDatum(teile.find((t) => t.feld));
  const grenze = teile.findIndex((t) => t.feld && istDatum(t) === zeitVorn);
  if (teile.some((t, i) => i > grenze && t.feld && istDatum(t) !== zeitVorn) || teile[grenze - 1].text === undefined) return null;
  const vorn = teile.slice(0, grenze - 1), hinten = teile.slice(grenze);
  return { datum: zeitVorn ? hinten : vorn, zeit: zeitVorn ? vorn : hinten, fuge: teile[grenze - 1].text, zeitVorn };
}
function _datumsmusterTeile(muster) {
  const gelesen = _datumsmusterLesen(muster);
  return gelesen && gelesen.datum;
}
// Setzt Jahr, Monat und Tag in ein gelesenes Muster. `kurz`: zweistelliges Jahr, außer es steht vorn (`26-10-05` läse niemand als Datum).
function _datumsmusterSetzen(teile, tag, kurz) {
  const jahrVorn = (teile.find((t) => t.feld) || {}).feld === 'y';
  const ohneNull = (s, ja) => (ja ? s.replace(/^0/, '') : s);
  return teile.map((t) => (t.text !== undefined ? t.text
    : t.feld === 'y' ? ((kurz && !jahrVorn) ? tag.j.slice(-2) : tag.j)
      : ohneNull(t.feld === 'M' ? tag.m : tag.t, t.kurz))).join('');
}
const TEXTSATZ_REGELN_ERLAUBT = Object.freeze({
  schreibrichtung: ['ltr', 'rtl'],
  datumsformat: null,   // freies Datumsmuster, s. _datumsmusterTeile
  dezimaltrenner: null, tausendertrenner: null,   // je ein freies Zeichen; leer heißt beim Tausendertrenner: keine Gruppen
  anfuehrungszeichen: null,   // freies Paar um „…“
  namensgenitiv: null, einheitenwoerter: null,   // TEXTSATZ_REGELN_GEFUEGT
  waehrung: null,   // freier ISO-4217-Code, drei Grossbuchstaben
  // Freies BCP-47-Sprach-Tag. KEINE geschlossene Liste, und das ist begruendet:
  // eine Liste erlaubter Sprachen waere eine Aussage darueber, in welchen Sprachen
  // Vivodepot benutzt werden darf — genau die Sorte Grenze, die dieser Nachtrag
  // aufhebt. Die Form wird geprueft, die Sprache nicht bewertet.
  sprachkennung: null,
});
// Die zwei freien Regeln brauchen je eine Formprobe. Sie stehen hier und nicht als
// Literal im Pruefer, damit ein Leser beide nebeneinander sieht.
const TEXTSATZ_REGEL_FORM = Object.freeze({
  // Ein Satzzeichen, das keine Ziffer, kein Vorzeichen und kein Markup ist; zwischen Tausendern auch ein Leerzeichen oder nichts.
  dezimaltrenner: /^(?!["#%&*\/:;?@\\!])\p{Po}$/u,
  tausendertrenner: /^(?:(?!["#%&*\/:;?@\\!])[\p{Po}\p{Pf}\p{Zs}])?$/u,
  // Öffnendes und schließendes Zeichen um „…“, je Unicode-Klasse Klammer oder Anführung, wahlweise mit geschütztem Leerzeichen.
  anfuehrungszeichen: /^[\p{Pi}\p{Pf}\p{Ps}\p{Pe}][\u00A0\u202F]?…[\u00A0\u202F]?[\p{Pi}\p{Pf}\p{Ps}\p{Pe}]$/u,
  waehrung: /^[A-Z]{3}$/,                                   // ISO 4217
  sprachkennung: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/,        // BCP 47, konservativ
});

// Zwei Regeln sind keine Texte: der Genitiv eines Vornamens und die ausgeschriebenen Einheiten einer Sprache.
const TEXTSATZ_REGELN_GEFUEGT = Object.freeze(['namensgenitiv', 'einheitenwoerter']);
/* `namensgenitiv`: { endung, nach } — was an einen Vornamen tritt („Mias“); `nach` nennt je Wortende eine andere Endung („Jonas’“). */
function _namensgenitivGueltig(g) {
  const endung = (e) => typeof e === 'string' && /^[\p{L}\p{M}'’-]{0,6}$/u.test(e);
  if (!g || typeof g !== 'object' || Array.isArray(g) || Object.keys(g).some((k) => k !== 'endung' && k !== 'nach') || !endung(g.endung)) return false;
  if (g.nach === undefined) return true;
  if (!g.nach || typeof g.nach !== 'object' || Array.isArray(g.nach) || Object.keys(g.nach).length > 40) return false;
  return Object.keys(g.nach).every((k) => /^[\p{Ll}\p{Lo}\p{M}]{1,6}$/u.test(k) && endung(g.nach[k]));
}
// `einheitenwoerter`: Wörter, die eine Zahl als Einheit begleiten („Tropfen“, „Std.“); das Leerzeichen davor bricht nicht um.
function _einheitenwoerterGueltig(w) {
  return Array.isArray(w) && w.length > 0 && w.length <= 100 && new Set(w).size === w.length
    && w.every((x) => typeof x === 'string' && /^\p{L}[\p{L}\p{M}.]{0,23}$/u.test(x));
}
// Drei Regeln prüft eine Funktion, kein Muster.
const _TEXTSATZ_REGEL_PRUEFER = Object.freeze({ datumsformat: (muster) => !!_datumsmusterTeile(muster), namensgenitiv: _namensgenitivGueltig, einheitenwoerter: _einheitenwoerterGueltig });
// Trägt der Wert die Regel? Aus der geschlossenen Liste, wo es eine gibt, sonst nach der Formprobe.
function _textsatzRegelWertGut(schluessel, wert) {
  if (typeof wert !== 'string' && TEXTSATZ_REGELN_GEFUEGT.indexOf(schluessel) < 0) return false;
  const erlaubt = _eigenerWert(TEXTSATZ_REGELN_ERLAUBT, schluessel);
  const pruefer = _eigenerWert(_TEXTSATZ_REGEL_PRUEFER, schluessel), form = _eigenerWert(TEXTSATZ_REGEL_FORM, schluessel);
  if (pruefer) return pruefer(wert);
  return erlaubt ? erlaubt.indexOf(wert) >= 0 : !!form && form.test(wert);
}
function _textsatzRegelnPruefen(roh, verworfene) {
  const raus = {};
  if (!roh || typeof roh !== 'object') return raus;
  for (const schluessel of Object.keys(roh)) {
    // Gegen die ERLAUBTEN Schlüssel, nicht gegen die eingebauten: `waehrung` hat keinen eingebauten Wert mehr, bleibt aber
    // eine Regel, die ein Modul setzen darf (U2-ADR-480; es/Ecuador → USD).
    if (!Object.prototype.hasOwnProperty.call(TEXTSATZ_REGELN_ERLAUBT, schluessel)) {
      verworfene.push({ kennung: 'regeln.' + schluessel, grund: 'unbekannte-regel' });
      continue;
    }
    const wert = roh[schluessel];
    // Ein Leerzeichen oder leer ist ein Text, wenn die Regel ihn zulässt (Tausendertrenner, z. B. Französisch).
    if (TEXTSATZ_REGELN_GEFUEGT.indexOf(schluessel) < 0 && (typeof wert !== 'string' || (!wert.trim() && !_textsatzRegelWertGut(schluessel, wert)))) {
      verworfene.push({ kennung: 'regeln.' + schluessel, grund: 'kein-text' });
      continue;
    }
    // Geschlossene Liste, wo es eine gibt; sonst die Formprobe der freien Regel.
    // Ohne Form waere `sprachkennung` ein Feld, in das jede Zeichenkette liefe —
    // und `lang="<script>"` ist eine Zeichenkette.
    if (!_textsatzRegelWertGut(schluessel, wert)) { verworfene.push({ kennung: 'regeln.' + schluessel, grund: 'unerlaubter-wert' }); continue; }
    raus[schluessel] = wert;
  }
  return raus;
}

/* Die geltenden Regeln: der eingebaute Satz, darueber die des aktiven Moduls.
   Wie `textsatzSpracheAktiv` mit try/catch, weil `data` ein `let` in der TDZ ist. */
function textsatzRegeln(spracheFest) {
  const raus = Object.assign({}, TEXTSATZ_REGELN_EINGEBAUT);
  // `spracheFest` (02.12.2026): die Regeln einer bestimmten Sprache statt der aktiven — der Sprachschalter vor dem Depot liest
  // darüber die Sprachkennung seines Moduls (vorDepotSprachkennung), dieselbe Auflösung, eine Quelle.
  const sprache = spracheFest || textsatzSpracheAktiv();
  if (!sprache) return raus;
  // Schnitt Glied 4 (A469): dieselbe (Sprache, Rechtsraum)-Auflösung wie `textLesen` — sonst
  // triege die Währungsregel weiterhin den zuletzt angemeldeten Satz, selbst wenn die Texte
  // schon richtig aufgelöst würden (genau die zweite Hälfte von Prüfstein 5).
  const nachSprache = _TEXTSATZ_MODUL_REGISTRY[sprache];
  if (!nachSprache) return raus;
  const rechtsraum = textsatzRechtsraumAktiv();
  const modul = (rechtsraum && nachSprache[rechtsraum]) || nachSprache[''];
  // U2-ADR-208 (02.09.2026, gemessen am ausgelieferten Englisch-Modul, v495): ein aktives
  // Sprachmodul ohne eigene `sprachkennung`-Regel behielt bis hier den eingebauten Rückfall —
  // IMMER Deutsch, unabhängig von der tatsächlich aktiven Sprache (`sprachkennung` steht in
  // `TEXTSATZ_REGELN_EINGEBAUT`, keine sprachabhängige Fallback-Stufe dazwischen). Betraf JEDES
  // Modul mit leerem oder unvollständigem `_regeln` — nicht nur das englische; das englische ist
  // nur der Fund, an dem es gemessen wurde. Die bloße Sprachkennung ist der bessere Grundwert,
  // bevor die Modul-Regeln (falls vorhanden) sie genauer überschreiben — `textsatzSprachkennungAnwenden()`
  // setzt darüber `document.documentElement.lang` (WCAG 3.1.1: die Aussprache eines Vorlese-
  // programms folgt `lang`, nicht dem sichtbaren Text).
  //
  // U2-ADR-278 (05.09.2026): derselbe Fehler in einer zweiten Auslöseform, die U2-ADR-208 nicht
  // sah. Bis hierhin stand `raus.sprachkennung = sprache;` VOR dieser Zeile, unbedingt — auch
  // wenn `modul` (oben) leer blieb, weil ein Modul für die aktive Sprache zwar EXISTIERT, aber
  // nur unter einem ANDEREN Rechtsraum registriert ist (kein `''`-Fach). `document.lang` und die
  // Vorlese-Stimme behaupteten dann die neue Sprache, während `textLesen()` für jede Kennung
  // ausnahmslos auf `AB_WERK_TEXTSATZ_DE` zurückfällt — den eingebauten DEUTSCHEN Satz (Zeile
  // 6413: „Der eingebaute deutsche Satz", `const` + `Object.freeze`, von keinem Modul je ersetzt,
  // der einzige Rückfallzweig unter `satz` in `textLesen`). Der sichtbare Text ist in diesem Fall
  // also STRUKTURELL, nicht zufällig, immer Deutsch — kein Modul kann `AB_WERK_TEXTSATZ_DE` selbst
  // überschreiben, `nachSprache['']` in `textLesen` bezieht sich immer auf dieselbe, bereits
  // aktive Sprache, nie auf eine andere. `raus.sprachkennung` bleibt darum jetzt genau dann beim
  // eingebauten `'de-DE'` stehen (Zeile 9956/9903), wenn auch der sichtbare Text dorthin
  // zurückfällt — Sprachkennung und tatsächlich gerenderter Text weichen nie mehr auseinander.
  // Der funktionierende Zweig bleibt unberührt: ist `modul` truthy (Sprache UND — falls erklärt —
  // Rechtsraum passen, oder das rechtsraumlose `''`-Fach trägt das Modul), war die Bedingung schon
  // vorher wahr, nichts ändert sich (s. `tests/u2-adr-260-sprachkennung-folgt-modul.test.js`).
  if (modul) {
    raus.sprachkennung = sprache;
    if (modul._regeln) Object.assign(raus, modul._regeln);
  }
  return raus;
}

/* Die Wirkungen, die nicht ueber einen Text laufen: das Dokument bekommt seine
   Schreibrichtung und seine Sprachkennung. Ohne sie bliebe der Kopf eine Angabe,
   die niemand liest.

   Zwei Funktionen und nicht eine, obwohl beide am selben Element haengen und
   beide an derselben Stelle gerufen werden: `dir` und `lang` sind getrennt
   pruefbar, und eine gemeinsame Funktion haette einen Rueckgabewert, der zwei
   Dinge zugleich behauptet. Der gemeinsame Aufrufer ist die eine Stelle beim
   Laden des Depots (`:11578`), nicht eine Klammer um beide. */
function textsatzSchreibrichtungAnwenden(dok, language) {   // language: before a depot is open, the one that was switched to
  const d = dok || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.documentElement) return null;
  const richtung = textsatzRegeln(language).schreibrichtung;
  d.documentElement.setAttribute('dir', richtung);
  return richtung;
}

/* Die Sprachkennung ans Dokument. Sie ueberschreibt das statische `lang="de"` aus
   dem Markup — das bleibt der Wert vor dem ersten Skript und ist damit kein
   Widerspruch, sondern der Ausgangswert. */
function textsatzSprachkennungAnwenden(dok) {
  const d = dok || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.documentElement) return null;
  const kennung = textsatzRegeln().sprachkennung;
  d.documentElement.setAttribute('lang', kennung);
  return kennung;
}

/* ══ DIE FORMATSTELLE: DATUM, UHRZEIT, ZAHL NACH DER REGEL (05.10.2026) ══════
   Befund SPRACHREGELN-NICHT-ANGEWENDET: `datumsformat`, `dezimaltrenner` und
   `tausendertrenner` wurden geprüft und gespeichert, aber nirgends gelesen. privat-en
   zeigte `05.10.2026`, obwohl sein Modul `TT/MM/JJJJ` sagt.

   JEDE ANZEIGE EINES DATUMS ODER EINER ZAHL LÄUFT HIER DURCH. Wer ein Datum für Menschen
   baut, ruft `datumAnzeigen`; wer eines für Maschinen baut (Dateiname, FHIR, PDF-Stempel,
   ISO-Feld), baut ISO (Probe der angewendeten Sprachregeln, Punkt 4).

   OHNE `Intl`: die Regel des Produkts entscheidet, nicht das Gebietsschema des Browsers.
   OHNE DEUTSCHEN RÜCKFALL: ohne Sprachmodul gilt `TEXTSATZ_REGELN_EINGEBAUT`, und der ist
   neutral (ISO-Datum, Punkt, kein Tausendertrenner). Deutsch kommt allein aus dem
   deutschen Sprachmodul.

   `regeln` ist optional. Ein Rechtstext reicht die Regel seines Rechtsraums durch
   (`rechtsraumRegeln`), damit eine Vollmacht nicht der Sprache der Oberfläche folgt. */
const _DATUMSFORMAT_NEUTRAL = 'yyyy-MM-dd, HH:mm';
// Der Kalendertag einer Angabe: ein gespeicherter Tag unverändert (durch new Date() geschickt
// rückte er westlich von Greenwich einen Tag zurück), ein voller Zeitstempel lokal. Unfug wie
// '19990-07-20' liefert null — JS läse daraus das Jahr 19990.
function _kalenderTag(iso) {
  const s = String(iso == null ? '' : iso);
  const nurTag = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (nurTag) return { j: nurTag[1], m: nurTag[2], t: nurTag[3] };
  if (!/^\d{4}-\d{2}-\d{2}[T ]/.test(s)) return null;
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return _kalenderTagAusDate(d);
}
function _kalenderTagAusDate(d) {
  const zwei = (n) => String(n).padStart(2, '0');
  return { j: String(d.getFullYear()), m: zwei(d.getMonth() + 1), t: zwei(d.getDate()) };
}
// Die eine Lesestelle von `datumsformat`; ohne lesbares Muster das neutrale, ohne Uhrzeit im Muster dessen Uhrzeit.
function _datumsregel(regeln) {
  const eigen = _datumsmusterLesen(regeln && regeln.datumsformat), neutral = _datumsmusterLesen(_DATUMSFORMAT_NEUTRAL);
  return !eigen || eigen.zeit ? eigen || neutral : Object.assign({}, neutral, { datum: eigen.datum });
}
function _datumNachRegel(tag, regeln, kurz) {
  return _datumsmusterSetzen(_datumsregel(regeln).datum, tag, kurz);
}
// Stunde und Minute nach derselben Regel. Die Wörter zur Tageshälfte sind Text; fehlt eines, steht die Uhrzeit mit 24 Stunden, nie zweideutig.
function _uhrzeitNachRegel(d, regeln) {
  const stunde = d.getHours(), zwei = (n) => String(n).padStart(2, '0');
  let teile = _datumsregel(regeln || textsatzRegeln()).zeit, haelfte = '';
  if (teile.some((t) => t.feld === 'a')) {
    try { haelfte = (stunde < 12 ? STRINGS.uhrzeitVormittag : STRINGS.uhrzeitNachmittag) || ''; } catch (_) { haelfte = ''; }
    if (!haelfte) teile = _datumsregel(null).zeit;
  }
  const zahl = { H: stunde, h: stunde % 12 || 12, m: d.getMinutes() };
  return teile.map((t) => (t.text !== undefined ? t.text : t.feld === 'a' ? haelfte : t.kurz ? String(zahl[t.feld]) : zwei(zahl[t.feld]))).join('');
}
// Ein gesetztes Datum und die Uhrzeit dazu, in Folge und Fuge der Regel.
function _datumMitUhrzeit(datum, d, opt) {
  const regel = _datumsregel((opt && opt.regeln) || textsatzRegeln()), zeit = uhrzeitAnzeigen(d, opt);
  return regel.zeitVorn ? zeit + regel.fuge + datum : datum + regel.fuge + zeit;
}
// Anzeige eines Datums. null, wenn die Angabe kein Datum ist — der Aufrufer entscheidet, ob er
// dann den Rohwert zeigt (Feldwerte: nie stumm leer) oder nichts (Kurzzeilen).
function datumAnzeigen(iso, opt) {
  const tag = _kalenderTag(iso);
  if (!tag) return null;
  return _datumNachRegel(tag, (opt && opt.regeln) || textsatzRegeln(), !!(opt && opt.kurz));
}
// Dasselbe für einen Zeitpunkt, der als Date vorliegt („heute", ein Ablauf).
function datumAnzeigenAusDate(d, opt) {
  if (!d || typeof d.getTime !== 'function' || isNaN(d.getTime())) return null;
  return _datumNachRegel(_kalenderTagAusDate(d), (opt && opt.regeln) || textsatzRegeln(), !!(opt && opt.kurz));
}
// Uhrzeit nach der Regel, lokal. Das Wort dahinter („Uhr") ist Text, keine Regel: es steht im Sprachmodul
// (`uhrzeitAnzeige`, Platzhalter {zeit}). Fehlt der Text, steht die Uhrzeit allein.
function uhrzeitAnzeigen(d, opt) {
  if (!d || typeof d.getTime !== 'function' || isNaN(d.getTime())) return null;
  const zeit = _uhrzeitNachRegel(d, opt && opt.regeln);
  let muster = null;
  try { muster = STRINGS.uhrzeitAnzeige; } catch (_) { muster = null; }
  return (typeof muster === 'string' && muster.indexOf('{zeit}') >= 0) ? muster.replace('{zeit}', zeit) : zeit;
}
// Datum und Uhrzeit eines Zeitstempels, gefügt nach der Regel.
function zeitpunktAnzeigen(iso, opt) {
  const d = new Date(String(iso == null ? '' : iso));
  if (isNaN(d.getTime())) return null;
  return _datumMitUhrzeit(datumAnzeigenAusDate(d, opt), d, opt);
}
// Digits in the groups of the language of the rules (outputs/text-for-number.js); rules without a language count as the built-in one. Without the file no groups.
function _integerParts(languages, count) {
  return new Intl.NumberFormat(languages, { useGrouping: 'always' }).formatToParts(BigInt(10) ** BigInt(count - 1)).filter((part) => part.type === 'integer');
}
function _digitGroups(digits, rules) {
  return TEXT_FOR_NUMBER ? TEXT_FOR_NUMBER.groups(digits, [rules && rules.sprachkennung, TEXTSATZ_SPRACHE_EINGEBAUT].filter(Boolean), _integerParts) : [digits];
}
// A number as text in the stored form ('1234.5'), its digits untouched. It reads the stored form and the written form of the language, with its separators
// ('1.234,5'); a single separator that groups nothing counts as the decimal one. Where both read a text ('1.234'), the stored form goes first, because the
// number field of the browser gives it back; with `written` the language does, because a person wrote the text. A zero in
// front groups nothing: '0.500' is a half in every language. No number → null.
function numberToStored(value, rules, written) {
  const s = String(value == null ? '' : value).trim(), stored = /^-?\d+(\.\d+)?$/.test(s) ? s : null;
  if (stored && !written) return stored;
  const r = rules || textsatzRegeln() || {}, minus = /^-?/.exec(s)[0];
  const number = (whole, part) => minus + [whole].concat(part || []).join('.');
  const [whole, fraction, more] = s.slice(minus.length).split(r.dezimaltrenner || /\./);
  const digits = r.tausendertrenner ? whole.split(r.tausendertrenner).join('') : whole;
  if (more === undefined && (fraction === undefined || /^\d+$/.test(fraction)) && /^\d+$/.test(digits) && (digits === whole || Number(digits[0]) && _digitGroups(digits, r).join(r.tausendertrenner) === whole)) {
    return number(digits, fraction);
  }
  const pieces = /^-?(\d+)[.,](\d+)$/.exec(s);
  return pieces ? number(pieces[1], pieces[2]) : null;
}
function readNumber(value, rules) {
  if (Number.isFinite(value)) return value;
  const form = numberToStored(value, rules);
  return form === null ? null : Number(form);
}
// What a person wrote into a field for a number is stored as a number is stored. What nobody can read stays as it is; the check names it then.
function _numberAsStored(field, value) {
  const form = field && field.typ === 'zahl' && typeof value === 'string' ? numberToStored(value, null, true) : null;
  return form === null ? value : form;
}
// Two names in the order of the language of the application, not of the browser.
function compareTexts(a, b, opt) {
  let language;
  try { language = textsatzSpracheAktiv() || undefined; } catch (_) { language = undefined; }
  return String(a == null ? '' : a).localeCompare(String(b == null ? '' : b), language, opt);
}
// Anzeige einer Zahl. `n` als Zahl oder als gespeicherte Zeichenkette in Maschinenform ('1234.5').
// `stellen` rundet auf so viele Nachkommastellen; ohne `stellen` bleiben die Ziffern, wie sie
// gespeichert sind. Keine Zahl → null.
function zahlAnzeigen(n, opt) {
  const regeln = (opt && opt.regeln) || textsatzRegeln();
  const stellen = (opt && Number.isInteger(opt.stellen) && opt.stellen >= 0) ? opt.stellen : null;
  let s;
  if (typeof n === 'number') {
    if (!Number.isFinite(n)) return null;
    s = (stellen != null) ? n.toFixed(stellen) : String(n);
  } else {
    s = String(n == null ? '' : n).trim();
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    if (stellen != null) s = Number(s).toFixed(stellen);
  }
  if (/e/i.test(s)) return s;   // Exponentialform (sehr groß/klein): nicht umbauen, nichts erfinden
  const minus = s.charAt(0) === '-' ? '-' : '';
  const [ganz, bruch] = s.replace(/^-/, '').split('.');
  const tausender = (regeln && typeof regeln.tausendertrenner === 'string') ? regeln.tausendertrenner : '';
  const dezimal = (regeln && typeof regeln.dezimaltrenner === 'string' && regeln.dezimaltrenner) ? regeln.dezimaltrenner : '.';
  const gruppiert = tausender && tausender !== dezimal ? _digitGroups(ganz, regeln).join(tausender) : ganz;
  return minus + gruppiert + (bruch != null ? dezimal + bruch : '');
}

/* ══ DER SCHLÜSSELRAUM IST NICHT MEHR GESCHLOSSEN — A478, 22.08.2026 ═══════════
   Bis heute verwarf `textsatzModulPruefen` JEDE Kennung, die `AB_WERK_TEXTSATZ_DE`
   nicht führt. Das war die HÄRTERE der zwei Sperren aus Strang G: ein Modulfeld-
   Schlüssel steht dort NIE, weil das Feld erst im Depot der Bürgerin entsteht.
   Ein Textsatz konnte die Beschriftung eines angedockten Feldes darum gar nicht
   tragen — selbst wenn die Übersetzung sie aufgelöst hätte.

   DIE PRODUKTENTSCHEIDUNG (22.08.2026, Bündel 6): *„Das Gerüst muss die
   nächsten 20 Jahre fest bleiben. Also jetzt anfassen."* Damit ist auch das
   Bestehenskriterium „NULL Kern-Zeilen geändert" aus der SP-Pro-Anforderung
   ausdrücklich AUFGEHOBEN — es war das Maß dafür, ob die Schicht andockfähig IST;
   die Messung hat geantwortet, und jetzt wird sie andockfähig GEMACHT.

   DER RAUM ÖFFNET SICH NICHT GANZ, sondern um Kennungen DERSELBEN FORM, die der
   Satz für eingebaute Felder ohnehin führt:

       <sektorId>.<feldId>.label <sektorId>.<feldId>.hint

   Ein eingebautes Feld heißt dort `mobilitaet.fahrzeuge.label`; ein angedocktes
   heißt `identitaet.tpl_pruefstoff_frist.label`. **Kein zweites Vokabular** — ein
   eigener `modulfeld:`-Namensraum war der erste Entwurf und wurde verworfen: er
   hätte für dieselbe Sache zwei Schreibweisen erzeugt, und ein Anbieter hätte
   raten müssen, welche gilt. Die Unterscheidung trägt das `tpl_`-Präfix der
   Feld-Kennung, das ohnehin nur angedockte Felder führen (`_tplFeldId`).

   Alles andere fällt weiter durch — ein Modul, das `strings:speichern.text`
   erfinden will, bekommt dieselbe Antwort wie bisher.

   WARUM EINE FORM UND KEINE FREIGABE: ohne Form wäre jeder Tippfehler ein
   gültiger Schlüssel, und `verworfene` — die Liste, an der ein Anbieter merkt,
   dass er etwas erklärt hat, das nicht ankam — wäre für immer leer. Die Klasse
   „angenommen und wirkungslos" ist genau die, gegen die A476 geschrieben ist. */
/* `tpl_` steht hier LITERAL und nicht als `_TEMPLATE_FELDID_PRAEFIX`: die
   Konstante entsteht rund 11 500 Zeilen weiter unten, und ein `const` in der
   temporalen Totzone wirft schon beim Lesen — gemessen beim Bau, nicht vermutet
   (der Kern lud nicht). Die Kopplung ist darum BEWACHT statt verdrahtet:
   `tests/modulfeld-textsatz.test.js` hält beide gegeneinander und wird rot,
   sobald das Präfix sich ändert. */
/* U2-ADR-290 (05.09.2026) — die ROLLE steht nicht mehr in dieser Form, sondern wird beim
   AUFRUF gegen `TEXTSATZ_ARTEN_FELD` geprueft. Vorher stand hier `(label|hint)` fest
   verdrahtet: ein Modul konnte sein eigenes Feld benennen, aber nicht erklaeren — kein
   `beispiel`, kein `platzhalter`. Genau das sind die Prompts im Feld, und sie sind nach
   `label` die haeufigste Rolle im eingebauten Bestand.

   WARUM ABGELEITET UND NICHT NEU AUFGEZAEHLT: eine zweite Liste neben `TEXTSATZ_ARTEN_FELD`
   liefe auseinander, sobald eine Rolle dazukommt — und die Abweichung waere still. Die
   Regel lautet darum: was der Kern an einem FELD abholt, darf ein Modul an seinem EIGENEN
   Feld setzen. Eine Rolle, die niemand abholt, waere angenommen und wirkungslos.

   NICHT JEDES MERKMAL IST EINE FELD-ROLLE: `hinweis` und `vorschlaege` sind sehr wohl
   uebersetzbar — aber ueber ANDERE Schluesselformen. Der Knoten-Fueller holt
   `<sektorId>.<feldId>.<art>`; `hinweis` haengt an `dokument.<typ>.hinweis` (Dokument-Weg,
   _dokumentTextsatzText) und `vorschlaege` an `feld.<feldId>.vorschlaege` (Datalist,
   _vorschlaegeTextsatz — bewusst OHNE sektorId, weil Feld-IDs im ganzen Katalog eindeutig
   sind). Ueber die Feld-Form sind beide gar nicht erreichbar. Sie fehlen hier also nicht aus
   Vorsicht, sondern weil sie woanders wohnen — an den Aufrufen gemessen, nicht angenommen.

   `TEXTSATZ_ARTEN_FELD` stand bis zum 10.09.2026 rund 500 Zeilen weiter unten, mit der
   Annahme „die Prüfung steht im Funktionskörper, nicht im const-Initialisierer, darum ist
   die spätere Deklaration harmlos — eine Funktion wird erst beim Aufruf ausgewertet". FALSCH
   für GENAU DEN AUFRUFER, der schon `_BEREICH_ID_FORM`/`BEREICH_IDS_EINGEBAUT` traf (Kommentar
   dort, Fund „Pro-Achse englisch" 08.09.2026): `_textsatzAbWerkRegistrySeed()` läuft SELBST
   während der Initialisierung, lange vor `TEXTSATZ_ARTEN_FELD`s alter Zeile — und `typeof X
   !== 'undefined'` rettet dort NICHT: `X` ist ein bereits gehobenes `const`, in seiner
   TEMPORALEN TOTZONE, kein unbekannter Bezeichner — `typeof` wirft dort GENAUSO wie ein
   direkter Zugriff (JS unterscheidet nicht zwischen „Name existiert nicht" und „Name existiert,
   ist aber in seiner Totzone"). Ein gebackenes Sprachmodul mit EIGENEN `tpl_`-Feld-/UnterFeld-/
   Options-Kennungen („Die 56 Pro-Felder", 10.09.2026 — vorher nie exercised, weil
   nie ein gebackenes Modul so eine Kennung trug) ließ genau diesen Pfad real erreichen,
   empirisch am gebauten Produkt gefunden, nicht vermutet. TEXTSATZ_ARTEN_ASSISTENT/_FELD stehen
   seither HIER, direkt vor ihren Verbraucherinnen — derselbe Umzug wie bei
   `_BEREICH_ID_FORM`/`BEREICH_IDS_EINGEBAUT`, aus demselben Grund. */
const TEXTSATZ_ARTEN_ASSISTENT = Object.freeze(['frage', 'hilfetext', 'einleitung', 'toast']);
const TEXTSATZ_ARTEN_FELD = Object.freeze(TEXTSATZ_ARTEN.filter((a) => !TEXTSATZ_ARTEN_ASSISTENT.includes(a)));
/* Textarten, die nur beim Zeichnen gelesen werden (textLesen), nie als Eigenschaft auf den Knoten gefüllt: die Felddefinition bleibt so,
   wie die Bereichs-Templates sie tragen (Umzug-Rundlauf, eingefrorener nativer Bestand U2-ADR-320). `weitererEintrag` liest feldInputHTML. */
const TEXTSATZ_ARTEN_NUR_GELESEN = Object.freeze(['weitererEintrag', 'vorschlag', 'einfuehrungstextSub']);
/* `_BEREICH_ID_FORM`/`BEREICH_IDS_EINGEBAUT` standen ursprünglich rund 2500 Zeilen weiter unten,
   mit der Annahme „eine Funktion wird erst beim Aufruf ausgewertet, und der liegt weit hinter der
   vollständigen Initialisierung des Skripts" — FALSCH für GENAU EINEN Aufrufer: der TOP-LEVEL-
   Aufruf `_TEXTSATZ_MODUL_REGISTRY = _textsatzAbWerkRegistrySeed();` läuft selbst WÄHREND der
   Initialisierung — ein gebackenes Sprachmodul mit einer `<bereichId>.label`-Kennung ließ diesen
   Pfad real erreichen (Befund „Pro-Achse englisch", 08.09.2026: ReferenceError, TDZ). Beide
   Konstanten stehen seither HIER, direkt vor ALLEN ihren Verbraucherinnen (
   10.09.2026: zwei weitere kamen dazu, `_istModulfeldKennung`/`_istModuloptionKennung` unten —
   dieselbe Vorsicht, derselbe Fund, kein zweites Mal geraten). */
// camelCase seit Umbau „Englisch vor v1" (14.09.2026): drei native Ids (socialInsurance,
// advanceCare, emergencyPreparedness) tragen Grossbuchstaben in der Mitte — die alte, rein
// kleinschreibende Form (`[a-z0-9-]`) wies genau diese drei bei JEDER Modul-Registrierung
// (auch der eigenen, eingebauten!) mit `grund:'id'` ab, real gemessen: `bereichsModulPruefen`
// lieferte nur neun von dreizehn Bereichen zurück, gueltig blieb dabei still `true`. Kein
// Absturz, kein Test hatte das bislang geprüft — gefunden über die Vollsuite (14.09.2026).
/* RIEGEL GEGEN PROTOTYP-NAMEN (Befunde BEREICH-ID-PROTOTYPNAME, SITUATION-ID-PROTOTYPNAME, 05.12.2026):
   Die Formen liessen `constructor`, `toString`, `valueOf` … durch. Ein Schreibweg, der bei fehlendem
   Bereichseintrag unter dieser Kennung ein leeres Objekt anlegt, fand dann ein GEERBTES Objekt vor und schrieb in die
   eingebaute Funktion statt ins Depot. Der Riegel sitzt an der Form selbst, einmal fuer alle drei
   Kennungsformen (Bereich, Situation, Wizard) und damit fuer jeden ihrer Leser. Probe:
   tests/kennung-prototypname.test.js. */
function _kennungsForm(muster) {
  return Object.freeze({ muster, test: (id) => typeof id === 'string' && muster.test(id) && !(id in Object.prototype) });
}
const _BEREICH_ID_FORM = _kennungsForm(/^[a-z][a-zA-Z0-9-]{1,39}$/);
/* BEREICHE_NATIV_KATALOG — B12-Reparatur (19.09.2026, Auftrag), s. ausführlichen
   Kommentar an `_BEREICH_IDS_RUHEND` weiter unten. Die vollen Definitionen der dreizehn nativen
   Bereiche: Grundlage für RUHENDE BEREICHE, wenn ein Produkt einen nativen Bereich nicht selbst
   anbietet (Pro bis auf den der eigenen Person).
   GERÜST-SCHNITT S7 (21.09.2026): das Gerüst trägt sie nicht mehr. Sie stehen in
   `tools/bereiche-nativ-katalog-modul.json` (`modulTyp: 'bereicheNativ'`, `{ …, bereiche: { <id>: <Definition> } }`),
   erzeugt von `tools/bereiche-nativ-katalog-erzeugen.js` aus `tools/bereich-templates/vivodepot-*.json`
   (`BEREICH_TEMPLATE_PFADE_PRIVAT_13`), und werden in JEDES der vier Produkte gebacken, byte-gleich.
   Der Ratsche-Test `tests/bereiche-nativ-katalog-kein-drift.test.js` fährt das Werkzeug mit `--pruefen`. */
/* BEREICHE_NATIV_KATALOG:BEGIN */
const BEREICHE_NATIV_KATALOG = null;
/* BEREICHE_NATIV_KATALOG:END */
// Die Definitionen je ID, wie die Leser sie brauchen; im nackten Gerüst leer.
const _BEREICHE_NATIV_DEFINITIONEN = Object.freeze((BEREICHE_NATIV_KATALOG && BEREICHE_NATIV_KATALOG.bereiche) || {});
/* Die eingebauten Bereichs-Kennungen, Menge UND Folge, aus dem beim Bau gebackenen Katalog. Der Kern führt keine eigene Liste. Die Liste wird
   beim Laden einmal gebildet und eingefroren: kein Depot, keine Vor-Depot-Konfiguration und kein angedocktes Modul kann sie ändern.
   Fehlt der Katalog, wäre keine Kennung reserviert. Dann baut kein Produkt (tools/lib/produkt-text-erzeugen.js), und der Kern legt kein
   Depot an und öffnet keines (_bereichsKatalogPflicht). Probe: tests/paket3-commitA-entkopplung.test.js. */
const BEREICH_IDS_EINGEBAUT = Object.freeze(Object.keys(_BEREICHE_NATIV_DEFINITIONEN));
function _bereichsKatalogPflicht() {
  if (!BEREICH_IDS_EINGEBAUT.length) throw Object.assign(new Error('bereichs-katalog-fehlt'), { code: 'bereichs-katalog-fehlt' });
}
/* (10.09.2026) — `(\/tpl_[a-z0-9_]+)?` ergänzt: ein UnterFeld (`tpl_x/tpl_y`) trägt
   denselben `<sektorId>.<feldId>`-Kopf wie das Feld selbst, nur mit einem ZWEITEN Namen nach
   dem Schrägstrich — wörtlich die Kennungsform, die `_textsatzFeldFuellen` im Kern selbst baut
   (`kennung + '/' + uf.id`). Ohne diese Öffnung verwirft `_textsatzTexteUebernehmen` jede
   UnterFeld-Übersetzung eines angedockten Moduls als „unbekannt" — der Getter im Kern (der sie
   LIEST) griffe dann ins Leere, weil die Kennung nie ins Sprachmodul kam. Der `tpl_`-Zwang
   bleibt für BEIDE Namen unverändert (kein Freifahrtschein für einen zweiten Kennungsraum).

   DIE GRENZE SITZT NUR AM NEUEN, ZWEITEN NAMEN (10.09.2026, nach den vier
   Funden der Nacht — Pro ohne Sprachachse, Ersatzweg ohne Rubriken, Modul ohne navUnterzeile,
   jetzt Sektion/UnterFeld ohne Textsatz-Weg). DIE BASISFORM OHNE SCHRÄGSTRICH
   (`<sektorId>.tpl_<feld>.<art>`) IST ABSICHTLICH UNVERÄNDERT UND GILT WEITER FÜR JEDEN
   BEREICH, EINGEBAUT EINGESCHLOSSEN — sie trägt seit Posten 3/1.1b (A491) die Beschriftung
   eines WIZARD-ANGEWANDTEN `tpl_`-Feldes, das genauso in `vorsorge` wie in einem angedockten
   Bereich landen kann (`tests/modulfeld-textsatz.test.js`, „identitaet.tpl_….label" MUSS
   durchkommen — real gebrochen und wiederhergestellt beim Bauen dieser Erweiterung). Die
   eingebaute-Bereich-Grenze gilt darum NUR für den NEUEN, zweiten Namen (`m[2]` gesetzt) — ein
   UnterFeld ist eine Form, die es vorher gar nicht gab, für KEINEN Bereich; die Basisform hat
   ihre etablierte Berechtigung nicht verloren. Rot-Beweis: tests/pro-modul-eingebaute-bereichs-grenze.test.js. */
// tests/modulfeld-textsatz.test.js liest den Quelltext dieser Zeile WÖRTLICH (Kopplungs-
// Wächter gegen `_TEMPLATE_FELDID_PRAEFIX`, s. dort) — darum KEINE einfangende Klammer um den
// Bereichs-Kopf; `_istModulfeldKennung` liest ihn stattdessen über `kennung.indexOf('.')`.
const _MODULFELD_KENNUNG = /^[a-z][a-zA-Z0-9_-]*\.tpl_[a-z0-9_]+(\/tpl_[a-z0-9_]+)?\.([a-zA-Z]+)$/;
function _istModulfeldKennung(kennung) {
  if (typeof kennung !== 'string') return false;
  const m = _MODULFELD_KENNUNG.exec(kennung);
  if (!m) return false;
  // DIE GRENZE gilt NUR für die neue UnterFeld-Form (m[1] gesetzt) — die Basisform ohne
  // Schrägstrich war immer schon für jeden Bereich offen, s. Kopf-Kommentar.
  if (m[1]) {
    const sektorId = kennung.slice(0, kennung.indexOf('.'));
    if (BEREICH_IDS_EINGEBAUT.indexOf(sektorId) >= 0) return false;
  }
  /* Fail-closed: ist die Rollenliste (noch) nicht da, gilt der alte, engere Stand — nie
     „im Zweifel erlauben". */
  const erlaubt = (typeof TEXTSATZ_ARTEN_FELD !== 'undefined' && Array.isArray(TEXTSATZ_ARTEN_FELD))
    ? TEXTSATZ_ARTEN_FELD : ['label', 'hint'];
  return erlaubt.indexOf(m[2]) >= 0;
}
/* (10.09.2026) — Options-Kennungen tragen keinen `tpl_`-Namen nach dem Schrägstrich,
   sondern den CODE-WERT selbst (`tpl_<feld>/<code>`, aus `codeWerte[].code` der
   Vorlage) — eine EIGENE Form, weil ein Options-Wert keine Feld-Kennung ist und keine sein soll
   (dieselbe Unterscheidung wie bei `_optionenArrayAngleichen`: `o.wert`, nicht `o.id`). Derselbe
   Kopf (`<sektorId>.tpl_<feld>`), derselbe `TEXTSATZ_ARTEN_FELD`-Riegel — nur der zweite Name
   ist ein freier Options-Code statt eines zweiten `tpl_`-Feldes.

   DIESELBE GRENZE WIE BEI `_istModulfeldKennung` DIREKT DARÜBER (10.09.2026):
   die Regex-Form ist absichtlich breit, die Sicherheit sitzt in der Bereichs-Prüfung — kein
   Modul darf über eine Options-Kennung einen eingebauten Bereich treffen. */
const _MODULOPTION_KENNUNG = /^([a-z][a-zA-Z0-9_-]*)\.tpl_[a-z0-9_]+\/[a-z][a-zA-Z0-9_]*\.([a-zA-Z]+)$/;
function _istModuloptionKennung(kennung) {
  if (typeof kennung !== 'string') return false;
  const m = _MODULOPTION_KENNUNG.exec(kennung);
  if (!m) return false;
  if (BEREICH_IDS_EINGEBAUT.indexOf(m[1]) >= 0) return false;
  const erlaubt = (typeof TEXTSATZ_ARTEN_FELD !== 'undefined' && Array.isArray(TEXTSATZ_ARTEN_FELD))
    ? TEXTSATZ_ARTEN_FELD : ['label', 'hint'];
  return erlaubt.indexOf(m[2]) >= 0;
}
/* Posten 3/1.1b (22.08.2026) — dieselbe Öffnung wie oben, aber für die Rubrik eines angedockten
   BEREICHS statt eines Feldes: `<bereichId>.label`. Diese Form führt der Satz für die zwölf
   eingebauten Bereiche ohnehin (`vorsorge.label` usw., in AB_WERK_TEXTSATZ_DE.texte) — darum reicht
   dort schon der erste Zweig der Prüfung unten und diese Funktion wird nie erreicht. Sie öffnet
   den Raum nur für ID-Formen, die es NOCH NICHT gibt: eine angedockte Bereichs-ID.
   `_BEREICH_ID_FORM`/`BEREICH_IDS_EINGEBAUT` stehen jetzt vor `_MODULFELD_KENNUNG` (s. dort). */
// (10.09.2026) — um `.navUnterzeile` erweitert, neben `.label`: derselbe
// lebendige Getter-Weg (`fertigerBereich`s `get navUnterzeile()`) braucht dieselbe
// Einlass-Öffnung wie `.label` schon hatte, sonst verwirft `_textsatzTexteUebernehmen`
// jede EN-Unterzeile für einen angedockten/bereichsErsatz-Bereich als „unbekannt".
// Name bleibt (auch `stellensatzModulPruefen` ruft ihn auf) — nur die Artenmenge wächst.
const _BEREICH_ARTEN_OHNE_MODUL = Object.freeze(['label', 'navUnterzeile']);
function _istBereichLabelKennung(kennung) {
  if (typeof kennung !== 'string') return false;
  const art = _BEREICH_ARTEN_OHNE_MODUL.find((a) => kennung.endsWith('.' + a));
  if (!art) return false;
  const id = kennung.slice(0, -(art.length + 1));
  return _BEREICH_ID_FORM.test(id) && BEREICH_IDS_EINGEBAUT.indexOf(id) < 0;
}
/* (10.09.2026) — wörtlicher Spiegel von `_istBereichLabelKennung`, eine Ebene
   tiefer: `<bereichId>#<sektionId>.label`, `bereichId` angedockt (nicht eingebaut). Native
   Sektionen brauchen das nicht (eigener, längst funktionierender Sprachwechsel-Weg, s.
   `_bereichAusBuendelErzeugen`); ein bereichsErsatz-Sektor hatte bis hierher GAR KEINEN
   Einlassweg für seinen Sektions-Titel — `_bereichsErsatzFelderLebendigMachen` LIEST die
   Kennung, aber ohne diese Öffnung käme sie nie in ein Sprachmodul hinein. `sektionId` folgt
   derselben Form wie eine Bereichs-ID (klein, Ziffern, Bindestrich) — dieselbe Zeichenmenge,
   aus demselben Grund: eine Sektions-ID ist ein selbst vergebener Slug, kein `tpl_`-Feld. */
const _SEKTION_ID_FORM = /^[a-z][a-z0-9-]{0,39}$/;
function _istSektionLabelKennung(kennung) {
  if (typeof kennung !== 'string' || !kennung.endsWith('.label')) return false;
  const kopf = kennung.slice(0, -'.label'.length);
  const trenn = kopf.indexOf('#');
  if (trenn < 0) return false;
  const bereichId = kopf.slice(0, trenn);
  const sektionId = kopf.slice(trenn + 1);
  return _BEREICH_ID_FORM.test(bereichId) && BEREICH_IDS_EINGEBAUT.indexOf(bereichId) < 0
    && _SEKTION_ID_FORM.test(sektionId);
}

/* „notiz bleibt Notiz" (10.09.2026, gemessen) — DRITTER WÖRTLICHER SPIEGEL
   von `_istBereichLabelKennung`/`_istSektionLabelKennung`, eine Ebene tiefer: `<bereichId>.
   <feldId>.label`, `feldId` OHNE `tpl_`-Kopf. `_istModulfeldKennung` (oben) verlangt genau
   diesen Kopf — folgerichtig für ein Vorlage-Feld (`_tplFeldId` vergibt ihn immer), aber ein
   bereichsErsatz-Bereich kann auch ein FEST BENANNTES, nicht aus einer Vorlage stammendes Feld
   mitbringen (`notiz`, `allgemein.felder[0]` in allen sieben Pro-Bereichen — dieselbe Kennungs-
   Klasse wie eine native Sektions-ID: ein selbst vergebener Slug, kein `tpl_`-Feld).
   `_bereichsErsatzFelderLebendigMachen` LIEST die Kennung `sektorId + '.' + feldId + '.label'`
   bereits (der Getter stand, gemessen — nur kein Sprachmodul konnte die Übersetzung je
   HINEINBRINGEN, jede kam mit `grund: 'unbekannt'` zurück). Dieselbe Grenze wie bei den beiden
   Geschwistern: nur für NICHT eingebaute Bereichs-IDs offen — ein Modul kann über diese Form
   keinen der dreizehn nativen Bereiche treffen. */
const _BEREICHSERSATZ_FELD_ID_FORM = /^[a-z][a-z0-9_]{0,39}$/;
/* Die Überschrift eines mitgebrachten Navigations-Clusters (17.09.2026): `cluster:<clusterId>.label`.
   Nur für Cluster, die kein eingebauter sind — die eingebauten Überschriften stehen unter
   `strings:gruppe…`. */
function _istClusterLabelKennung(kennung) {
  if (typeof kennung !== 'string' || !kennung.startsWith('cluster:') || !kennung.endsWith('.label')) return false;
  const id = kennung.slice('cluster:'.length, -'.label'.length);
  return /^[a-z][a-z0-9-]{1,39}$/.test(id)
    && id !== 'module' && !(_BEREICH_ABLAUF.groups || []).some((g) => g.id === id);
}
function _istBereichsErsatzFeldKennung(kennung) {
  if (typeof kennung !== 'string' || !kennung.endsWith('.label')) return false;
  const kopf = kennung.slice(0, -'.label'.length);
  const punkt = kopf.indexOf('.');
  if (punkt < 0) return false;
  const bereichId = kopf.slice(0, punkt);
  const feldId = kopf.slice(punkt + 1);
  return _BEREICH_ID_FORM.test(bereichId) && BEREICH_IDS_EINGEBAUT.indexOf(bereichId) < 0
    && _BEREICHSERSATZ_FELD_ID_FORM.test(feldId);
}

/* A466 (Schicht 3, „Befunde Buchführung und Schicht2", 21.08.2026) — DIE ASYMMETRIE
   IST DER BEFUND: `formatModulPruefen` benennt einen unbekannten Top-Level-Schlüssel
   (`FORMAT_MODUL_SCHLUESSEL`), `textsatzModulPruefen` prüfte bislang keinen einzigen — ein Modul,
   das `sektoren`/`personen`/irgendeinen fremden Schlüssel mitbrachte, wurde stillschweigend
   angenommen UND (über `modulEinlassen`s `Object.assign({}, modul, …)`) für immer mit dem
   Rest-Modul in der Datei gespeichert, ohne dass `verworfene` je davon wusste. WIRKUNG hatte das
   bislang keine (beide Wege speichern das rohe Modul gleichermassen, benannt oder nicht) — die
   Lücke wuchs nur lautlos mit. Dieselbe Liste wie bei `FORMAT_MODUL_SCHLUESSEL`: die eigenen
   Prüf-Schlüssel PLUS die Marken, die `modulEinlassen` selbst nachträglich anfügt (sonst würde
   ein bereits angedocktes Modul beim nächsten Laden fälschlich seine eigenen Marken als
   „unbekannt" melden). */
const TEXTSATZ_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'sprache', 'moduleVersion', 'appVersion',
  'texte', 'regeln', 'rechtsraum', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft', 'originaleSumme']);
/* ── REINER TEXT (16.09.2026, v1-Blocker Sicherheit) ─────────────────────────────────────────
   Eine fremde Depot-Datei führte beim Öffnen Script aus: ein Textsatz-Modul in `data.textsatzModule`
   wurde ohne Inhaltsprüfung wirksam, setzte sich über `data.textsprache` selbst aktiv, und seine
   Werte landen in Navigation, Bereichsüberschrift, Dialog-Titeln und Knöpfen — an vielen Stellen
   per innerHTML. Die Senken einzeln zu maskieren deckt keine künftige; darum wird die QUELLE
   geschlossen: eine Beschriftung aus einem Modul ist reiner Text.

   Reiner Text heißt: kein Tag-Beginn (kleiner-als vor Buchstabe, Schrägstrich, Ausrufe- oder
   Fragezeichen), keine Zeichenreferenz (`&#…`, `&name;`) und kein ASCII-Anführungszeichen `"`. Ein kleiner-als vor Leerzeichen oder
   Ziffer bleibt Text — gemessen: der eigene Textsatz trägt „< 1 KB" (`strings:groesseUnter1KB`).

   AUSNAHMEN, BENANNT: `strings:k9VorlageToolbarHinweis` ist im eigenen Textsatz (de und en)
   absichtlich HTML — ein Absatz mit Hervorhebungen über der Vorlagen-Werkzeugleiste. Für diese
   Kennung sind genau die Tags erlaubt, die der eigene Wert trägt (`<p class="pv-dok-hinweis">`,
   `</p>`, `<strong>`, `</strong>`), sonst nichts: kein weiteres Tag, kein Attribut, keine Referenz.
   So verwirft die Regel das eigene Modul nicht und lässt trotzdem kein Script durch.
   Durchklick-Befund P-EN-8 (17.09.2026): vier weitere Kennungen (pvToolbarHinweis/
   vollmachtToolbarHinweis/betreuungToolbarHinweis/identitaetLueckenHinweis) brauchen dieselbe,
   feste Werkzeugleisten-Absatzform — dieselben vier Tags, keine weiteren (identitaetLueckenHinweis
   trägt zusätzlich einen literalen `{felder}`-Platzhalter, der `_TAG_ODER_REFERENZ` nicht
   berührt), darum dieselbe Regex wiederverwendet statt eine fünfte fast identische geschrieben. */
/* ASCII-Anführungszeichen (16.09.2026, Review des XSS-Fixes, X2): es bricht aus einem Attribut aus, und im Kern
   stehen Beschriftungen in Attributen. Typografische Zeichen („…“, “…”, ‚…‘) bleiben Text; der Apostroph
   ' bleibt erlaubt — der englische Satz trägt ihn über zweihundertmal (can't), und jede Attribut-Stelle
   im Kern ist doppelt gequotet und über escapeAttr geschützt. Die eigenen Sätze sind umgestellt. */
const _TAG_ODER_REFERENZ = /<[A-Za-z\/!?]|&(?:#|[A-Za-z][A-Za-z0-9]*;)|"/;
const _TEXTSATZ_HINWEIS_ABSATZ_FORM =
  /^(?:[^<&"]|<(?![A-Za-z\/!?])|&(?!#|[A-Za-z][A-Za-z0-9]*;)|<p class="pv-dok-hinweis">|<\/p>|<strong>|<\/strong>)*$/;
/* TEXTSATZ-ABSATZFORM-KERN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (textsatzAbsatzform) */
const _TEXTSATZ_HTML_ERLAUBT = new Set([
]);
/* TEXTSATZ-ABSATZFORM-KERN:END */
function _istReinerText(wert) { return typeof wert === 'string' && !_TAG_ODER_REFERENZ.test(wert); }
function _textsatzWertZulaessig(kennung, wert) {
  if (_istReinerText(wert)) return true;
  const form = _TEXTSATZ_HTML_ERLAUBT.has(kennung) ? _TEXTSATZ_HINWEIS_ABSATZ_FORM : null;
  return !!form && form.test(wert);
}
/* Alle Zeichenketten in einem Modul-Teil, die kein reiner Text sind — als Pfade, für die Meldung. */
function _nichtReineTextStellen(wert, pfad, raus) {
  raus = raus || [];
  if (typeof wert === 'string') { if (!_istReinerText(wert)) raus.push(pfad || '(wert)'); }
  else if (wert && typeof wert === 'object') {
    for (const k of Object.keys(wert)) _nichtReineTextStellen(wert[k], (pfad ? pfad + '.' : '') + k, raus);
  }
  return raus;
}
// U2-ADR-285: aus textsatzModulPruefen herausgezogen, ab jetzt von ihr UND vom Gerüst-eigenen
// Prüfweg weiter unten gemeinsam aufgerufen — dasselbe „Schlüssel-Tor"
// geteilt statt kopiert ([G·Zug 1], Messung des Mitschalt-Belegs: die Kennungs-Prüfung soll im
// ganzen Kern genau einmal stehen). Mutiert `texte`/`verworfene` (Aufrufer übergibt beide), sonst
// kein Seiteneffekt — Reihenfolge und Rückgabewerte beider Aufrufer bleiben dadurch unverändert.
/* ══ ALTE KENNUNGEN IN EINEM SPRACHMODUL (16.09.2026) ═══════════════════════════════════════
   DER BEFUND (eine nicht öffentliche Messung): ein Sprachmodul von VOR dem Kennungs-Umbau
   trägt seine Texte unter den alten deutschen Kennungen (`identitaet.vorname.label`). Dieses Tor
   verwarf sie als unbekannt — die Signatur galt, die Texte kamen nie an, und das Produkt zeigte
   rohe Kennungen statt Text. Gemessen am Betriebssatz-Bündel der Modul-App (267 Beschriftungen
   roh in privat-de und privat-en) und an einer englischen Datei von vor dem Umbau, die ihr Modul
   eingebettet trägt (roh in allen vier Produkten, auch in privat-en).

   DIE ÜBERSETZUNG BENENNT NUR SCHLÜSSEL UM, über dieselbe eine Tabelle wie `depotNormalisieren`
   (KENNUNG_MAPPING, Bauart wie `_feldDefFuerAlt`). Der Text bleibt, wie er signiert wurde. Die
   Signatur wird vorher auf den UNVERÄNDERTEN Bytes geprüft (`modulEinlassenGeprueft`), und
   gespeichert wird weiter das rohe Modul — übersetzt wird bei JEDEM Durchgang durch dieses Tor,
   beim Einlassen wie beim Anmelden aus dem Depot. Eine Kennung, die weder alt noch neu bekannt
   ist, bleibt verworfen; trägt ein Modul beide Fassungen, gilt die neue.

   Die Formen, gemessen am alten englischen Bündel (1230 verworfene Kennungen, danach 13):
   `bereich[#sektion].feld[/unterfeld[/wert]].endung` · `wizard:ID.feld…` · `vollmacht:feld…` ·
   `feld.feld.vorschlaege` · `präfix:ID#bereich.titel`. Übrig bleiben Texte, die es heute nicht
   mehr gibt. U2-ADR-141 Entscheidung 4. */
let _textsatzAltIndex = null;
function _textsatzAltIndexBauen() {
  if (_textsatzAltIndex) return _textsatzAltIndex;
  let tabelle = null;
  try { tabelle = KENNUNG_MAPPING; } catch (e) { return null; }   // TDZ beim frühen Boot: dann wie bisher
  if (!Array.isArray(tabelle)) return null;
  const bereich = new Map(), kennung = new Map(), name = new Map(), feldName = new Map(), neueNamen = new Set();
  const eindeutig = (karte, a, n) => karte.set(a, karte.has(a) && karte.get(a) !== n ? null : n);
  for (const z of tabelle) {
    if (!z || typeof z.kennungAlt !== 'string' || typeof z.kennungNeu !== 'string') continue;
    if (z.bereichAlt && z.bereichNeu && z.bereichAlt !== z.bereichNeu) bereich.set(z.bereichAlt, z.bereichNeu);
    kennung.set(z.kennungAlt, z.kennungNeu);
    // Der letzte Namensteil allein — nur, wo er eindeutig ist (`strasse` z. B. ist es nicht).
    const a = z.kennungAlt.split(/[./]/).pop(), n = z.kennungNeu.split(/[./]/).pop();
    eindeutig(name, a, n);
    if (!z.istUnterfeld) eindeutig(feldName, a, n);   // Assistenten fragen Felder, nie Unterfelder
    neueNamen.add(n);
  }
  // Ein alter Name, der zugleich ein heutiger ist, wird nie übersetzt: eine heutige Kennung bliebe sonst nicht stehen.
  for (const karte of [name, feldName]) for (const a of [...karte.keys()]) if (neueNamen.has(a)) karte.set(a, null);
  _textsatzAltIndex = { tabelle, bereich, kennung, name, feldName };
  return _textsatzAltIndex;
}
// Ein Assistenten-Feld: ein eindeutiger Name, sonst über die Bereiche, in die dieser Assistent schreibt.
function _textsatzAssistentFeldNeu(ix, wizardId, feldAlt) {
  // Erst ein eindeutiges Feld, dann ein eindeutiger Name überhaupt (die KI-Verfügung fragt Unterfelder der Instrumente).
  if (ix.feldName.get(feldAlt)) return ix.feldName.get(feldAlt);
  if (ix.name.get(feldAlt)) return ix.name.get(feldAlt);
  let w = null;
  try { w = (Array.isArray(WIZARDS) ? WIZARDS : []).find((x) => x && x.id === wizardId); } catch (e) { return null; }
  const ziele = new Set(((w && w.schritte) || []).map((st) => st && st.ziel && st.ziel.sektor).filter(Boolean));
  const treffer = new Set(ix.tabelle
    .filter((z) => z && !z.istUnterfeld && ziele.has(z.bereichNeu) && z.kennungAlt === z.bereichAlt + '.' + feldAlt)
    .map((z) => z.kennungNeu.split('.')[1]));
  return treffer.size === 1 ? [...treffer][0] : null;
}
/* Feld-Umzüge (U2-ADR-479, Z04): nach der Kennungstabelle zieht eine Textkennung mit ihrem Feld um — `assets.homeSize.label`
   findet den Text von `housing.homeSize`, `vermoegen.…` geht erst über KENNUNG_MAPPING, dann über den Umzug. Vor dem Boot der
   Tabelle (TDZ) bleibt es beim Ergebnis der Kennungstabelle. */
function _kennungUmgezogen(k) {
  try { return FELD_UMZUEGE.reduce((x, u) => _feldUmzugKennung(x, u.von, u.nach), k); } catch (e) { return k; }   // TDZ beim frühen Boot
}
function _textsatzKennungAltZuNeu(kennung) {
  const umz = _kennungUmgezogen;
  const r = _textsatzKennungAltZuNeuTabelle(kennung);
  if (r) return umz(r);
  if (typeof kennung !== 'string') return null;
  const n = umz(kennung);
  return n !== kennung ? n : null;
}
function _textsatzKennungAltZuNeuTabelle(kennung) {
  const ix = _textsatzAltIndexBauen();
  if (!ix || typeof kennung !== 'string') return null;
  // Personenregister (Schema 88): die Unterfeld-Ids von `menschen[]` wurden englisch. Der Stamm der Texte steht im Modul `bereich-ablauf`.
  const registerTexts = ((_BEREICH_ABLAUF.personEntries || {}).textKey || '') + '/';
  let m = registerTexts !== '/' && kennung.startsWith(registerTexts) ? /^([^./]+)(\..*)$/.exec(kennung.slice(registerTexts.length)) : null;
  if (m) {
    let paar = null;
    try { paar = PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88.find(([alt]) => alt === m[1]); } catch (e) { return null; }
    return paar ? registerTexts + paar[1] + m[2] : null;
  }
  m = /^wizard:([^.]+)\.([^./]+)(.*)$/.exec(kennung);
  if (m) { const n = _textsatzAssistentFeldNeu(ix, m[1], m[2]); return n ? 'wizard:' + m[1] + '.' + n + m[3] : null; }
  // Kennungen, die ein Feld ohne seinen Bereich nennen; die Vorsätze stehen im Modul `altbestand-stufen` (textVorsaetze).
  const vorsatz = (_eigenerWert(_ALTBESTAND_STUFEN, 'textVorsaetze') || []).find((v) => kennung.startsWith(v));
  m = vorsatz ? /^([^./]+)(.*)$/.exec(kennung.slice(vorsatz.length)) : null;
  if (m) { const n = ix.name.get(m[1]); return n ? vorsatz + n + m[2] : null; }
  m = /^([A-Za-z]+:[^.#]+)#([^.#]+)(\..*)$/.exec(kennung);
  if (m) return ix.bereich.has(m[2]) ? m[1] + '#' + ix.bereich.get(m[2]) + m[3] : null;
  m = /^([^.#:]+)(#[^.]+)?\.(.+)$/.exec(kennung);
  if (!m) return null;
  const bereichNeu = ix.bereich.get(m[1]);
  if (!bereichNeu) return null;
  const sektion = m[2] || '', rest = m[3], i = rest.indexOf('.');
  if (i < 0 || sektion) return bereichNeu + sektion + '.' + rest;   // Bereich oder Sektion: Sektions-IDs blieben deutsch
  const pfad = rest.slice(0, i).split('/'), endung = rest.slice(i);
  const unter = pfad.length >= 2 ? ix.kennung.get(m[1] + '.' + pfad[0] + '/' + pfad[1]) : null;
  if (unter) return unter + (pfad.length > 2 ? '/' + pfad.slice(2).join('/') : '') + endung;
  const feld = ix.kennung.get(m[1] + '.' + pfad[0]) || (bereichNeu + '.' + pfad[0]);
  return feld + (pfad.length > 1 ? '/' + pfad.slice(1).join('/') : '') + endung;
}
